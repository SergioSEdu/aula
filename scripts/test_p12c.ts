import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMAS_ORIGINALES_POR_EJERCICIO,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { StepPlayer } from '../src/components/StepPlayer';
import {
  MODULO_OPERACIONES_COMBINADAS,
  type DescriptorModulo,
} from '../src/config/modulos';
import {
  esActividadAprendizajeValida,
  type DefinicionModuloApp,
} from '../src/config/registroModulosApp';
import { obtenerBancoCompleto, obtenerBancoPorCurso } from '../src/data/bankGenerator';
import {
  crearControladorProgresoModulo,
  useProgresoModulo,
  type ResultadoUseProgresoModulo,
} from '../src/hooks/useProgresoModulo';
import { DEFINICION_OPERACIONES_COMBINADAS } from '../src/modulos/operacionesCombinadas';
import { OperacionesLab } from '../src/modulos/operacionesCombinadas/OperacionesLab';
import type { EjercicioCombinado, ProgresoLocalV3 } from '../src/types/contract';
import {
  RONDA_INICIAL_ID,
  calcularEstadoEjercicio,
  crearProgresoV3Vacio,
  crearVerificacionBancoInterna,
  iniciarResolucion,
  obtenerEvaluacionesClasificadasResolucion,
  registrarEvaluacionPaso,
  type StorageAdapter,
} from '../src/utils/progressStorage';

function crearStorageMemoria(inicial: Record<string, string> = {}): StorageAdapter & {
  datos: Map<string, string>;
} {
  const datos = new Map<string, string>(Object.entries(inicial));
  return {
    datos,
    getItem: (key) => datos.get(key) ?? null,
    setItem: (key, value) => {
      datos.set(key, value);
    },
    removeItem: (key) => {
      datos.delete(key);
    },
  };
}

const MODULO_FICTICIO: DescriptorModulo = {
  id: 'modulo-ficticio-p12c',
  materiaId: 'materia-ficticia',
  nombre: 'Módulo ficticio P12-C',
  claveStorage: 'aula_progreso_v3:materia-ficticia:modulo-ficticio-p12c',
  esModuloHistoricoPorDefecto: false,
  versionContratoProgreso: '3.0.0',
  admiteLegadoV2: false,
  cursos: [
    { id: 'nivel-1', nombre: 'Nivel 1', corto: 'N1', etapa: 'Prueba' },
    { id: 'nivel-2', nombre: 'Nivel 2', corto: 'N2', etapa: 'Prueba' },
  ],
  categorias: [
    {
      id: 'cat-a',
      label: 'Categoría A',
      corto: 'Cat A',
      descripcion: 'Primera categoría',
    },
    {
      id: 'cat-b',
      label: 'Categoría B',
      corto: 'Cat B',
      descripcion: 'Segunda categoría',
    },
  ],
  etiquetasPaso: [{ id: 'paso-1', orden: '1', label: 'Criterio' }],
};

let ejecutados = 0;
let aprobados = 0;

function test(nombre: string, fn: () => void): void {
  ejecutados += 1;
  try {
    fn();
    aprobados += 1;
    console.log(`PASS ${ejecutados}: ${nombre}`);
  } catch (err) {
    console.error(`FAIL ${ejecutados}: ${nombre}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const bancoCompleto = obtenerBancoCompleto();
const p6002 = bancoCompleto.find((e) => e.id === 'P6-002')!;
const firmaBanco = calcularFirmaContenidoBancoOperaciones(bancoCompleto);

test('1. Inicialización del progreso del módulo vía controlador y hook React (SSR)', () => {
  const storage = crearStorageMemoria();
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
    ahora: '2026-12-23T09:00:00.000Z',
  });
  const estado = ctrl.obtenerEstado();
  assert.equal(estado.moduloDisponible, true);
  assert.equal(estado.cargando, false);
  assert.equal(estado.storageError, null);
  assert.ok(
    estado.progresoV3?.moduloId === undefined ||
      estado.progresoV3?.moduloId === MODULO_OPERACIONES_COMBINADAS.id
  );
  assert.equal(estado.progresoV3?.materia, MODULO_OPERACIONES_COMBINADAS.materiaId);
  assert.equal(ctrl.obtenerRondaActiva()?.id, RONDA_INICIAL_ID);

  let capturado: ResultadoUseProgresoModulo | null = null;
  function SondaHook() {
    capturado = useProgresoModulo({
      modulo: MODULO_OPERACIONES_COMBINADAS,
      adapter: storage,
      ahora: '2026-12-23T09:00:00.000Z',
    });
    return React.createElement('span', null, capturado.rondaActiva?.nombre ?? 'sin-ronda');
  }
  const html = renderToStaticMarkup(React.createElement(SondaHook));
  assert.ok(html.includes('Ronda inicial'));
  assert.equal(capturado!.moduloDisponible, true);
  assert.equal(capturado!.sesion.total_respuestas, 0);
});

test('2. Aislamiento estricto de persistencia entre dos módulos simultáneos', () => {
  const storage = crearStorageMemoria();
  const ctrlOp = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const ctrlFic = crearControladorProgresoModulo({
    modulo: MODULO_FICTICIO,
    adapter: storage,
  });

  ctrlOp.evaluarPasoActividad({
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: p6002.pasos.length,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-23T09:01:00.000Z',
  });
  ctrlFic.evaluarPasoActividad({
    ejercicioId: 'FIC-001',
    curso: 'nivel-1',
    pasosEsperados: 1,
    pasoOrden: 1,
    categoria: 'cat-a',
    acierto: false,
    timestamp: '2026-12-23T09:02:00.000Z',
  });

  assert.equal(ctrlOp.obtenerSesion().total_respuestas, 1);
  assert.equal(ctrlOp.obtenerSesion().total_aciertos, 1);
  assert.equal(ctrlFic.obtenerSesion().total_respuestas, 1);
  assert.equal(ctrlFic.obtenerSesion().total_aciertos, 0);
  assert.ok(storage.datos.has('sergio_s_edu_progreso_v2'));
  assert.ok(storage.datos.has(MODULO_FICTICIO.claveStorage));
  assert.equal(
    ctrlOp.restaurarProgreso(ctrlFic.obtenerEstado().progresoV3!).ok,
    false,
    'No debe aceptar restaurar el progreso de otro módulo'
  );
});

test('3. Creación y actualización/selección de rondas', () => {
  const storage = crearStorageMemoria();
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const r2 = ctrl.crearRonda('Repaso 2', { creada_en: '2026-12-23T09:10:00.000Z' });
  assert.equal(r2.ok, true);
  assert.equal(ctrl.obtenerRondaActiva()?.id, r2.ronda?.id);
  assert.equal(ctrl.obtenerEstado().progresoV3?.rondas.length, 2);

  const sel = ctrl.seleccionarRonda(RONDA_INICIAL_ID);
  assert.equal(sel.ok, true);
  assert.equal(ctrl.obtenerRondaActiva()?.id, RONDA_INICIAL_ID);
  assert.equal(storage.datos.has('sergio_s_edu_progreso_v2'), true);
});

test('4. Registro explícito de resoluciones y rechazo de cursos ajenos al módulo', () => {
  const storage = crearStorageMemoria();
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_FICTICIO,
    adapter: storage,
  });
  const invalida = ctrl.registrarResolucion({
    ejercicioId: 'FIC-X',
    curso: '1eso',
    pasosEsperados: 1,
  });
  assert.equal(invalida.ok, false);

  const valida = ctrl.registrarResolucion({
    ejercicioId: 'FIC-002',
    curso: 'nivel-2',
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T09:15:00.000Z',
  });
  assert.equal(valida.ok, true);
  assert.equal(valida.resolucion?.curso, 'nivel-2');
});

test('5. Registro de evaluaciones por paso y cálculo correcto del estado', () => {
  const storage = crearStorageMemoria();
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const ej = obtenerBancoPorCurso('1eso').find((e) => e.id === '1ESO-011')!;
  const act = DEFINICION_OPERACIONES_COMBINADAS.adaptadorActividad!(ej);

  const ev1 = ctrl.evaluarPasoActividad({
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: act.pasos.length,
    pasoOrden: act.pasos[0].orden,
    pasoId: act.pasos[0].id,
    categoria: act.pasos[0].categoriaId,
    acierto: true,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: 'autoevaluacion-manual',
    timestamp: '2026-12-23T09:20:00.000Z',
  });
  assert.equal(ev1.ok, true);
  assert.equal(ev1.evaluacion?.pasoId, act.pasos[0].id);

  // Segundo intento forzado crea una resolución nueva sin borrar la anterior.
  const ev2 = ctrl.evaluarPasoActividad({
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: act.pasos.length,
    pasoOrden: act.pasos[0].orden,
    pasoId: act.pasos[0].id,
    categoria: act.pasos[0].categoriaId,
    acierto: false,
    forzarNuevaResolucion: true,
    timestamp: '2026-12-23T09:21:00.000Z',
  });
  assert.equal(ev2.ok, true);
  assert.notEqual(ev2.resolucion?.id, ev1.resolucion?.id);
  const resumen = calcularEstadoEjercicio(
    ctrl.obtenerEstado().progresoV3!,
    ej.id,
    RONDA_INICIAL_ID
  );
  assert.equal(resumen.total_resoluciones, 2);
});

test('6. Conservación de evaluaciones históricas al crear rondas y añadir evaluaciones nuevas', () => {
  let p = crearProgresoV3Vacio({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    ahora: '2026-12-20T08:00:00.000Z',
  });
  p.rondas[0].evaluaciones_historicas.push({
    id: 'hist-1',
    resolucionId: null,
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-20T08:05:00.000Z',
    rondaId: RONDA_INICIAL_ID,
    origen: 'migracion_v2',
  });
  const storage = crearStorageMemoria({
    sergio_s_edu_progreso_v2: JSON.stringify(p),
  });
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  ctrl.crearRonda('Nueva ronda');
  const estado = ctrl.obtenerEstado().progresoV3!;
  assert.equal(estado.rondas[0].evaluaciones_historicas.length, 1);
  assert.equal(estado.rondas[0].evaluaciones_historicas[0].id, 'hist-1');
  assert.equal(ctrl.obtenerSesion().total_respuestas, 1);
});

test('7. Resoluciones vacías: evaluarPasoActividad no crea vacías previas y las heredadas no ocultan válidas', () => {
  let p = crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS });
  p = iniciarResolucion(p, {
    id: 'res-valida',
    ejercicioId: p6002.id,
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-22T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-valida',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-22T10:01:00.000Z',
  }).progreso;
  p = iniciarResolucion(p, {
    id: 'res-vacia',
    ejercicioId: p6002.id,
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-22T10:05:00.000Z',
  }).progreso;

  const storage = crearStorageMemoria({
    sergio_s_edu_progreso_v2: JSON.stringify(p),
  });
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const estadoEj = calcularEstadoEjercicio(
    ctrl.obtenerEstado().progresoV3!,
    p6002.id,
    RONDA_INICIAL_ID
  );
  assert.equal(estadoEj.estado, 'correcto');
  assert.equal(estadoEj.resolucion_actual_id, 'res-valida');
  assert.equal(
    ctrl.obtenerEstado().progresoV3!.rondas[0].resoluciones.some((r) => r.id === 'res-vacia'),
    true
  );
});

test('8. Compatibilidad con datos heredados v2.0.0 y preservación de JSON corrupto', () => {
  const legadoV2 = {
    version: '2.0.0',
    actualizado_en: '2026-12-01T10:00:00.000Z',
    total_respuestas: 1,
    total_aciertos: 1,
    matriz: {
      jerarquia: {
        '1eso': { aciertos: 1, fallos: 0 },
      },
    },
    ultimos_registros: [
      {
        ejercicioId: p6002.id,
        curso: '1eso',
        pasoOrden: 1,
        acierto: true,
        categoria: 'jerarquia',
        timestamp: '2026-12-01T10:00:00.000Z',
      },
    ],
  };
  const storageLegado = crearStorageMemoria({
    sergio_s_edu_progreso_v2: JSON.stringify(legadoV2),
  });
  const ctrlLegado = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageLegado,
  });
  assert.equal(ctrlLegado.obtenerEstado().migrado, true);
  assert.equal(ctrlLegado.obtenerEstado().origenVersion, '2.0.0');
  assert.equal(ctrlLegado.obtenerSesion().total_respuestas, 1);

  const rawCorrupto = '{no-es-json';
  const storageCorrupto = crearStorageMemoria({
    sergio_s_edu_progreso_v2: rawCorrupto,
  });
  const ctrlCorrupto = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageCorrupto,
  });
  assert.equal(ctrlCorrupto.obtenerEstado().rawPreservado, rawCorrupto);
  ctrlCorrupto.crearRonda('En memoria');
  assert.equal(
    storageCorrupto.datos.get('sergio_s_edu_progreso_v2'),
    rawCorrupto,
    'No debe sobrescribir datos corruptos'
  );
});

test('9. Persistencia y actualización reactiva mediante notificación de cambios', () => {
  const storage = crearStorageMemoria();
  const emisiones: number[] = [];
  const ctrl = crearControladorProgresoModulo(
    {
      modulo: MODULO_OPERACIONES_COMBINADAS,
      adapter: storage,
    },
    (est) => {
      const total = est.progresoV3?.rondas.reduce(
        (acc, r) => acc + r.resoluciones.reduce((a, res) => a + res.evaluaciones.length, 0),
        0
      ) ?? -1;
      emisiones.push(total);
    }
  );
  ctrl.evaluarPasoActividad({
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: 1,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-23T09:30:00.000Z',
  });
  assert.deepEqual(emisiones, [1]);

  const ctrlRecarga = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  assert.equal(ctrlRecarga.obtenerSesion().total_respuestas, 1);
});

test('10. Exportación e importación delegando en progressStorage.ts', () => {
  const storageOrigen = crearStorageMemoria();
  const idsBanco = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds();
  const ctrlOrigen = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageOrigen,
    idsBanco,
  });
  ctrlOrigen.evaluarPasoActividad({
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: p6002.pasos.length,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-23T09:35:00.000Z',
  });
  const exp = ctrlOrigen.exportarJSON();
  assert.equal(exp.ok, true);
  assert.ok(exp.payload?.progreso.banco_ref?.firma_ids);

  const storageDestino = crearStorageMemoria();
  const ctrlDestino = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageDestino,
    idsBanco,
  });
  const imp = ctrlDestino.importarJSON(JSON.stringify(exp.payload), {
    modo: 'sustituir',
    autorizado: true,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  assert.equal(ctrlDestino.obtenerSesion().total_respuestas, 1);
});

test('11. Ausencia total de fallback a Operaciones combinadas cuando el módulo es null', () => {
  const storage = crearStorageMemoria({
    sergio_s_edu_progreso_v2: JSON.stringify(
      crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS })
    ),
  });
  const antes = storage.datos.get('sergio_s_edu_progreso_v2');
  const ctrl = crearControladorProgresoModulo({
    modulo: null,
    adapter: storage,
  });
  assert.equal(ctrl.obtenerEstado().moduloDisponible, false);
  assert.equal(ctrl.obtenerEstado().progresoV3, null);
  assert.equal(ctrl.crearRonda('No permitida').ok, false);
  assert.equal(ctrl.reiniciarProgreso().ok, false);
  assert.equal(ctrl.exportarJSON().ok, false);
  assert.equal(storage.datos.get('sergio_s_edu_progreso_v2'), antes);
});

test('12. Composición SSR de OperacionesLab con navegación, filtros y StepPlayer explícito', () => {
  const progreso = crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS });
  const html = renderToStaticMarkup(
    React.createElement(OperacionesLab, {
      modulo: DEFINICION_OPERACIONES_COMBINADAS,
      curso: p6002.curso,
      onCambiarCurso: () => {},
      origenLab: 'tema',
      ejercicioInicialId: p6002.id,
      progresoV3: progreso,
      rondaActiva: progreso.rondas[0],
      onEvaluarActividad: () => {},
      onIrAPortada: () => {},
      onIrAMatematicas: () => {},
      onIrACurso: () => {},
      onIrAProgreso: () => {},
    })
  );
  assert.ok(html.includes('Números, operaciones y cálculo'));
  assert.ok(html.includes(p6002.id));
  assert.ok(html.includes('Puentes en espiral'));
  assert.ok(html.includes('Teoría visual y trampas reales'));
  assert.ok(html.includes('Filtrar por modalidad'));
});

test('13. Inyección explícita de dependencias: OperacionesLab y App.tsx sin acoplamiento directo al banco ni a huellas', () => {
  const labSrc = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.equal(/from\s+['"][^'"]*bankGenerator['"]/.test(labSrc), false);
  assert.equal(/from\s+['"][^'"]*operacionesCombinadasPasoIds['"]/.test(labSrc), false);
  assert.equal(labSrc.includes('adaptarEjercicioCombinado'), false);
  assert.equal(labSrc.includes('actividad={actividadActual}'), true);
  assert.equal(labSrc.includes('modulo={modulo.descriptor}'), true);
  assert.equal(labSrc.includes('renderizadores={modulo.extensionesVisor?.renderizadores}'), true);
  assert.equal(labSrc.includes('evaluadores={modulo.extensionesVisor?.evaluadores}'), true);

  assert.equal(/from\s+['"][^'"]*bankGenerator['"]/.test(appSrc), false);
  assert.equal(/from\s+['"][^'"]*operacionesCombinadasPasoIds['"]/.test(appSrc), false);
  assert.equal(appSrc.includes("from './utils/progressStorage'"), false);
  assert.equal(appSrc.includes("from './components/StepPlayer'"), false);
  assert.equal(appSrc.includes('useProgresoModulo'), true);
  assert.equal(appSrc.includes('<OperacionesLab'), true);

  // OperacionesLab no hace fallback si recibe un módulo sin proveedor ni adaptador.
  const moduloIncompleto: DefinicionModuloApp<EjercicioCombinado> = {
    id: MODULO_FICTICIO.id,
    materiaId: MODULO_FICTICIO.materiaId,
    descriptor: MODULO_FICTICIO,
    nombre: 'Incompleto',
    estado: 'desactivado',
    metadatos: {
      descripcion: 'Sin proveedor',
      resumenCursos: 'N1',
    },
  };
  const html = renderToStaticMarkup(
    React.createElement(OperacionesLab, {
      modulo: moduloIncompleto,
      curso: '1eso',
      onCambiarCurso: () => {},
      origenLab: 'tema',
      progresoV3: crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS }),
      rondaActiva: crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS }).rondas[0],
      onEvaluarActividad: () => {},
      onIrAPortada: () => {},
      onIrAMatematicas: () => {},
      onIrACurso: () => {},
      onIrAProgreso: () => {},
    })
  );
  assert.ok(html.includes('Módulo no disponible'));
  assert.equal(html.includes(p6002.id), false);
});

test('14. Integración explícita de HeatmapPanel con modulo, idsBanco y resolverResumenActividad', () => {
  let p = crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS });
  p = iniciarResolucion(p, {
    id: 'r-hm',
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: 1,
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r-hm',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
  }).progreso;
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: crearStorageMemoria({ sergio_s_edu_progreso_v2: JSON.stringify(p) }),
  });
  const html = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion: ctrl.obtenerSesion(),
      progresoV3: ctrl.obtenerEstado().progresoV3!,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
      celdaSeleccionada: { curso: p6002.curso, categoria: 'jerarquia' },
      onCambiarCeldaSeleccionada: () => {},
      onAbrirEjercicio: () => {},
      modulo: DEFINICION_OPERACIONES_COMBINADAS.descriptor,
      idsBanco: DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds(),
      resolverResumenActividad: (id, cursoId) =>
        DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerResumenMapaCalor?.(
          id,
          cursoId
        ),
    })
  );
  assert.ok(html.includes(`aria-label="Abrir ejercicio ${p6002.id}`));
});

test('15. Integración explícita de StepPlayer con actividad adaptada, descriptor, renderizadores y evaluadores', () => {
  const act = DEFINICION_OPERACIONES_COMBINADAS.adaptadorActividad!(p6002);
  assert.equal(
    esActividadAprendizajeValida(act, {
      id: DEFINICION_OPERACIONES_COMBINADAS.id,
      materiaId: DEFINICION_OPERACIONES_COMBINADAS.materiaId,
    }),
    true
  );
  const html = renderToStaticMarkup(
    React.createElement(StepPlayer, {
      actividad: act,
      modulo: DEFINICION_OPERACIONES_COMBINADAS.descriptor,
      renderizadores: DEFINICION_OPERACIONES_COMBINADAS.extensionesVisor?.renderizadores,
      evaluadores: DEFINICION_OPERACIONES_COMBINADAS.extensionesVisor?.evaluadores,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: false,
      rondaActivaId: RONDA_INICIAL_ID,
      nombreRondaActiva: 'Ronda inicial',
    })
  );
  assert.ok(html.includes(p6002.id));
  assert.ok(html.includes('Ronda inicial'));
});

test('16. Conservación de huellas verificadas (runtime_local) y degradación de no verificadas (importado, P11-B.4.1)', () => {
  const storage = crearStorageMemoria();
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const firmaEj = calcularFirmaContenidoEjercicioOperaciones(p6002);
  assert.equal(firmaEj, FIRMAS_ORIGINALES_POR_EJERCICIO[p6002.id]);

  // Evaluación local con huellaBanco runtime_local.
  const evLocal = ctrl.evaluarPasoActividad({
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: p6002.pasos.length,
    pasoOrden: 1,
    pasoId: `${p6002.id}:p1`,
    categoria: 'jerarquia',
    acierto: true,
    huellaBanco: {
      firmaContenidoBanco: firmaBanco,
      firmaContenidoEjercicio: firmaEj,
      procedencia: 'runtime_local',
    },
    timestamp: '2026-12-23T09:40:00.000Z',
  });
  assert.equal(evLocal.ok, true);
  const resLocal = ctrl.obtenerEstado().progresoV3!.rondas[0].resoluciones[0];
  assert.equal(resLocal.huellaBanco?.procedencia, 'runtime_local');

  // Evaluación local verificada únicamente a partir de su huella runtime_local.
  const clasifLocal = obtenerEvaluacionesClasificadasResolucion(resLocal);
  assert.equal(clasifLocal.historicasNoVerificadas.length, 0);
  assert.equal(clasifLocal.aliasesVerificadosPorPasoId.size, 1);

  // Evidencia interna sellada sigue siendo válida cuando la aporta explícitamente el runtime confiable.
  const evidencia = crearVerificacionBancoInterna({
    firmaContenidoBanco: firmaBanco,
    firmaContenidoEjercicio: firmaEj,
    ejercicioId: p6002.id,
  });
  const clasifSellada = obtenerEvaluacionesClasificadasResolucion(resLocal, {
    verificacionBanco: evidencia,
  });
  assert.equal(clasifSellada.aliasesVerificadosPorPasoId.size, 1);

  // Al importar desde JSON externo declarando runtime_local, DEBE degradarse a 'importado' y NO verificar alias.
  const exp = ctrl.exportarJSON();
  assert.equal(exp.ok, true);
  const storageImp = crearStorageMemoria();
  const ctrlImp = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageImp,
  });
  const imp = ctrlImp.importarJSON(JSON.stringify(exp.payload), {
    modo: 'sustituir',
    autorizado: true,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  const resImp = (ctrlImp.obtenerEstado().progresoV3 as ProgresoLocalV3).rondas[0].resoluciones[0];
  assert.equal(resImp.huellaBanco?.procedencia, 'importado');

  const clasifImp = obtenerEvaluacionesClasificadasResolucion(resImp);
  assert.equal(clasifImp.aliasesVerificadosPorPasoId.size, 0);
  assert.equal(clasifImp.historicasNoVerificadas.length, 1);

  // Comprobación final del hash SHA-256 del banco intacto.
  const sha = crypto.createHash('sha256').update(JSON.stringify(bancoCompleto)).digest('hex');
  assert.equal(bancoCompleto.length, 699);
  assert.equal(sha, BANCO_OPERACIONES_SHA256);
});

console.log(`RESUMEN P12-C: ${aprobados}/${ejecutados} pruebas aprobadas.`);
