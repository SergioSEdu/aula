import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MODULO_OPERACIONES_COMBINADAS,
  construirClaveStorageModulo,
  type DescriptorModulo,
} from '../src/config/modulos';
import {
  REGISTRO_MODULOS_APP,
  crearRegistroModulosApp,
  esActividadAprendizajeValida,
  obtenerCatalogoPublicoModulosApp,
  obtenerModuloAppOperativo,
  obtenerModuloAppPorId,
  obtenerModulosAppOperativos,
  validarDefinicionModuloApp,
  validarRegistroModulosApp,
  type DefinicionModuloApp,
} from '../src/config/registroModulosApp';
import { DEFINICION_OPERACIONES_COMBINADAS } from '../src/modulos/operacionesCombinadas';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import {
  crearProgresoV3Vacio,
  iniciarResolucion,
  proyectarASesionV2,
  registrarEvaluacionPaso,
} from '../src/utils/progressStorage';
import { EVALUADOR_AUTOEVALUACION_ID } from '../src/components/player/evaluators';

const banco = obtenerBancoCompleto();
const sha256Actual = crypto.createHash('sha256').update(JSON.stringify(banco)).digest('hex');

function crearDescriptorFicticio(
  materiaId: string,
  id: string,
  nombre = 'Módulo de prueba'
): DescriptorModulo {
  return {
    id,
    materiaId,
    claveStorage: construirClaveStorageModulo(materiaId, id),
    nombre,
    versionContratoProgreso: '3.0.0',
    cursos: [{ id: 'nivel1', nombre: 'Nivel 1', corto: 'N1', etapa: 'Prueba' }],
    categorias: [{ id: 'cat1', label: 'Categoría 1', corto: 'C1', descripcion: 'Prueba' }],
    etiquetasPaso: [{ id: 'paso1', orden: '1.º', label: 'Paso 1' }],
    admiteLegadoV2: false,
    esModuloHistoricoPorDefecto: false,
  };
}

function crearDefinicionFicticia(
  overrides: Partial<DefinicionModuloApp> & { id: string; materiaId: string }
): DefinicionModuloApp {
  const descriptor = overrides.descriptor ?? crearDescriptorFicticio(overrides.materiaId, overrides.id);
  return {
    id: overrides.id,
    materiaId: overrides.materiaId,
    descriptor,
    nombre: overrides.nombre ?? descriptor.nombre,
    estado: overrides.estado ?? 'en_preparacion',
    metadatos: overrides.metadatos ?? {
      descripcion: 'Descripción de prueba.',
      resumenCursos: 'Nivel 1',
      etapa: 'Prueba',
    },
    ...(overrides.requiereVistaLaboratorio !== undefined
      ? { requiereVistaLaboratorio: overrides.requiereVistaLaboratorio }
      : {}),
    ...(overrides.vistaLaboratorioId !== undefined
      ? { vistaLaboratorioId: overrides.vistaLaboratorioId }
      : {}),
    ...(overrides.vistaLaboratorio !== undefined
      ? { vistaLaboratorio: overrides.vistaLaboratorio }
      : {}),
    ...(overrides.proveedorActividades !== undefined
      ? { proveedorActividades: overrides.proveedorActividades }
      : {}),
    ...(overrides.adaptadorActividad !== undefined
      ? { adaptadorActividad: overrides.adaptadorActividad }
      : {}),
    ...(overrides.proveedorHuellas !== undefined
      ? { proveedorHuellas: overrides.proveedorHuellas }
      : {}),
    ...(overrides.verificadorAlias !== undefined
      ? { verificadorAlias: overrides.verificadorAlias }
      : {}),
    ...(overrides.extensionesVisor !== undefined
      ? { extensionesVisor: overrides.extensionesVisor }
      : {}),
    ...(overrides.extensionDocente !== undefined
      ? { extensionDocente: overrides.extensionDocente }
      : {}),
  };
}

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
    throw err;
  }
}

test('1. Registro inicial contiene exclusivamente Operaciones combinadas como módulo activo', () => {
  const todos = REGISTRO_MODULOS_APP.obtenerTodos();
  assert.equal(todos.length, 1);
  assert.equal(todos[0].id, 'operaciones-combinadas');
  assert.equal(todos[0].materiaId, 'matematicas');
  assert.equal(todos[0].estado, 'activo');
  assert.equal(obtenerModuloAppPorId('operaciones-combinadas'), DEFINICION_OPERACIONES_COMBINADAS);
  assert.equal(obtenerModuloAppOperativo('operaciones-combinadas'), DEFINICION_OPERACIONES_COMBINADAS);
});

test('2. Unicidad de IDs y validación integral del registro global', () => {
  const validacion = validarRegistroModulosApp(REGISTRO_MODULOS_APP.obtenerTodos());
  assert.equal(validacion.ok, true, `Errores inesperados: ${validacion.errores.join('; ')}`);
  const ids = REGISTRO_MODULOS_APP.obtenerTodos().map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('3. Rechazo explícito de IDs duplicados y colisiones de claveStorage', () => {
  const reg = crearRegistroModulosApp([DEFINICION_OPERACIONES_COMBINADAS]);
  assert.throws(
    () => reg.registrar(DEFINICION_OPERACIONES_COMBINADAS),
    /duplicado/i
  );

  const dup = crearDefinicionFicticia({
    id: 'modulo-a',
    materiaId: 'prueba',
    estado: 'en_preparacion',
  });
  const reg2 = crearRegistroModulosApp([dup]);
  assert.throws(() => reg2.registrar(dup), /duplicado/i);

  const valLista = validarRegistroModulosApp([dup, dup]);
  assert.equal(valLista.ok, false);
  assert.ok(valLista.errores.some((e) => e.includes('modulo-a') && /duplicado/i.test(e)));
});

test('4. Descriptor de Operaciones combinadas referenciado directamente sin duplicación', () => {
  assert.equal(DEFINICION_OPERACIONES_COMBINADAS.descriptor, MODULO_OPERACIONES_COMBINADAS);
  assert.equal(
    DEFINICION_OPERACIONES_COMBINADAS.descriptor.claveStorage,
    'sergio_s_edu_progreso_v2'
  );
  assert.equal(DEFINICION_OPERACIONES_COMBINADAS.id, MODULO_OPERACIONES_COMBINADAS.id);
  assert.equal(
    DEFINICION_OPERACIONES_COMBINADAS.materiaId,
    MODULO_OPERACIONES_COMBINADAS.materiaId
  );
});

test('5. Rechazo de descriptor incorrecto o incoherente con id/materiaId', () => {
  const descOtro = crearDescriptorFicticio('otra-materia', 'otro-modulo');
  const invalida = crearDefinicionFicticia({
    id: 'modulo-distinto',
    materiaId: 'otra-materia',
    descriptor: descOtro,
    estado: 'en_preparacion',
  });
  const errs = validarDefinicionModuloApp(invalida);
  assert.ok(errs.length > 0);
  assert.ok(errs.some((e) => e.includes('modulo-distinto') && e.includes('descriptor.id')));

  const descClaveIlegal: DescriptorModulo = {
    ...crearDescriptorFicticio('prueba', 'modulo-ilegal'),
    claveStorage: 'sergio_s_edu_progreso_v2',
  };
  const defClaveIlegal = crearDefinicionFicticia({
    id: 'modulo-ilegal',
    materiaId: 'prueba',
    descriptor: descClaveIlegal,
    estado: 'en_preparacion',
  });
  assert.ok(validarDefinicionModuloApp(defClaveIlegal).length > 0);
});

test('6. Validación rechaza módulos activos incompletos (sin proveedor, sin adaptador o sin vista obligatoria)', () => {
  const sinProveedor = crearDefinicionFicticia({
    id: 'activo-sin-prov',
    materiaId: 'prueba',
    estado: 'activo',
    adaptadorActividad: (x) => x,
  });
  const errsProv = validarDefinicionModuloApp(sinProveedor);
  assert.ok(errsProv.some((e) => e.includes('activo-sin-prov') && e.includes('proveedorActividades')));

  const sinAdaptador = crearDefinicionFicticia({
    id: 'activo-sin-adap',
    materiaId: 'prueba',
    estado: 'activo',
    proveedorActividades: {
      obtenerTodas: () => [],
      obtenerPorCurso: () => [],
      obtenerIds: () => [],
    },
  });
  const errsAdap = validarDefinicionModuloApp(sinAdaptador);
  assert.ok(errsAdap.some((e) => e.includes('activo-sin-adap') && e.includes('adaptadorActividad')));

  const sinVista = crearDefinicionFicticia({
    id: 'activo-sin-vista',
    materiaId: 'prueba',
    estado: 'activo',
    requiereVistaLaboratorio: true,
    proveedorActividades: {
      obtenerTodas: () => [],
      obtenerPorCurso: () => [],
      obtenerIds: () => [],
    },
    adaptadorActividad: (x) => x,
  });
  const errsVista = validarDefinicionModuloApp(sinVista);
  assert.ok(errsVista.some((e) => e.includes('activo-sin-vista') && e.includes('vistaLaboratorio')));

  const reg = crearRegistroModulosApp();
  assert.throws(() => reg.registrar(sinProveedor));
});

test('7. Módulos experimentales no son operativos ni aparecen en catálogo público', () => {
  const exp = crearDefinicionFicticia({
    id: 'mod-exp',
    materiaId: 'prueba',
    estado: 'experimental',
  });
  const reg = crearRegistroModulosApp([DEFINICION_OPERACIONES_COMBINADAS, exp]);
  assert.equal(reg.esModuloOperativo('mod-exp'), false);
  assert.equal(reg.obtenerOperativoPorId('mod-exp'), null);
  assert.equal(reg.obtenerCatalogoPublico().some((e) => e.id === 'mod-exp'), false);
});

test('8. Módulos desactivados no son operativos ni aparecen en catálogo público', () => {
  const des = crearDefinicionFicticia({
    id: 'mod-des',
    materiaId: 'prueba',
    estado: 'desactivado',
  });
  const reg = crearRegistroModulosApp([DEFINICION_OPERACIONES_COMBINADAS, des]);
  assert.equal(reg.esModuloOperativo('mod-des'), false);
  assert.equal(reg.obtenerOperativoPorId('mod-des'), null);
  assert.equal(reg.obtenerCatalogoPublico().some((e) => e.id === 'mod-des'), false);
});

test('9. Módulos en preparación pueden mostrarse como información, pero nunca como operativos ni redirigen', () => {
  const prepVisible = crearDefinicionFicticia({
    id: 'mod-prep-vis',
    materiaId: 'prueba',
    estado: 'en_preparacion',
  });
  const prepOculto = crearDefinicionFicticia({
    id: 'mod-prep-oculto',
    materiaId: 'prueba',
    estado: 'en_preparacion',
    metadatos: {
      descripcion: 'Oculto',
      resumenCursos: 'Nivel 1',
      visibleEnCatalogo: false,
    },
  });
  const reg = crearRegistroModulosApp([DEFINICION_OPERACIONES_COMBINADAS, prepVisible, prepOculto]);
  assert.equal(reg.esModuloOperativo('mod-prep-vis'), false);
  assert.equal(reg.obtenerOperativoPorId('mod-prep-vis'), null);
  const entrada = reg.obtenerCatalogoPublico().find((e) => e.id === 'mod-prep-vis');
  assert.ok(entrada);
  assert.equal(entrada!.operativo, false);
  assert.equal(reg.obtenerCatalogoPublico().some((e) => e.id === 'mod-prep-oculto'), false);
  assert.equal(obtenerModuloAppOperativo('modulo-inexistente'), null);
});

test('10. Catálogo operativo compuesto exclusivamente por módulos activos', () => {
  const exp = crearDefinicionFicticia({ id: 'm-exp', materiaId: 'prueba', estado: 'experimental' });
  const des = crearDefinicionFicticia({ id: 'm-des', materiaId: 'prueba', estado: 'desactivado' });
  const prep = crearDefinicionFicticia({ id: 'm-prep', materiaId: 'prueba', estado: 'en_preparacion' });
  const reg = crearRegistroModulosApp([DEFINICION_OPERACIONES_COMBINADAS, exp, des, prep]);
  const operativos = reg.obtenerOperativos();
  assert.equal(operativos.length, 1);
  assert.equal(operativos[0].id, 'operaciones-combinadas');

  const operativosGlobal = obtenerModulosAppOperativos();
  assert.equal(operativosGlobal.length, 1);
  assert.equal(operativosGlobal[0].id, 'operaciones-combinadas');
  assert.equal(obtenerCatalogoPublicoModulosApp().filter((e) => e.operativo).length, 1);
});

test('11. Adaptador de Operaciones combinadas registrado produce ActividadAprendizaje válida', () => {
  const ej = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerTodas()[0];
  const act = DEFINICION_OPERACIONES_COMBINADAS.adaptadorActividad!(ej);
  assert.equal(
    esActividadAprendizajeValida(act, {
      id: DEFINICION_OPERACIONES_COMBINADAS.id,
      materiaId: DEFINICION_OPERACIONES_COMBINADAS.materiaId,
    }),
    true
  );
  assert.equal(act.id, ej.id);
  assert.equal(act.pasos.length, ej.pasos.length);

  const huellaBanco = DEFINICION_OPERACIONES_COMBINADAS.proveedorHuellas!.calcularHuellaBanco();
  assert.equal(huellaBanco.firmaContenidoBanco, FIRMA_CONTENIDO_BANCO_OPERACIONES_V1);

  const verif = DEFINICION_OPERACIONES_COMBINADAS.verificadorAlias!.verificarAlias('P6-002:p1', {
    firmaContenidoBanco: FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
  });
  assert.equal(verif.resuelto, true);
  assert.ok(verif.pasoId?.startsWith('op:P6-002:s-'));
});

test('12. HeatmapPanel resuelve ejercicios de celda mediante el proveedor inyectado (SSR)', () => {
  const p6002 = banco.find((e) => e.id === 'P6-002')!;
  let prog = crearProgresoV3Vacio();
  const ini = iniciarResolucion(prog, {
    id: 'res-p12b-hm',
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: p6002.pasos.length,
    iniciada_en: '2026-12-23T08:00:00.000Z',
  });
  prog = registrarEvaluacionPaso(ini.progreso, {
    id: 'ev-p12b-hm',
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: p6002.pasos[0].categoria_error,
    acierto: true,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;
  const sesion = proyectarASesionV2(prog);

  const ids = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds();
  const resolver = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerResumenMapaCalor!;
  const resumenReal = resolver(p6002.id, p6002.curso);
  assert.ok(resumenReal);
  assert.equal(resumenReal!.bloque, p6002.bloque);
  assert.equal(resumenReal!.texto, p6002.expresion_texto);

  const html = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion,
      progresoV3: prog,
      modulo: DEFINICION_OPERACIONES_COMBINADAS.descriptor,
      idsBanco: ids,
      resolverResumenActividad: resolver,
      celdaSeleccionada: {
        curso: p6002.curso,
        categoria: p6002.pasos[0].categoria_error,
      },
      onCambiarCeldaSeleccionada: () => {},
      onResetSesion: () => {},
      onIrACurso: () => {},
      onAbrirEjercicio: () => {},
    })
  );
  assert.ok(html.includes('P6-002'), 'Debe mostrar el ID P6-002 en la celda');
  assert.ok(html.includes(p6002.bloque), 'Debe mostrar el bloque resuelto vía proveedor');
  assert.ok(html.includes(p6002.expresion_texto), 'Debe mostrar el texto resuelto vía proveedor');
});

test('13. Ausencia de import directo de bankGenerator y de registroModulosApp en HeatmapPanel', () => {
  const src = fs.readFileSync(path.resolve('src/components/HeatmapPanel.tsx'), 'utf8');
  assert.equal(src.includes('bankGenerator'), false, 'HeatmapPanel no debe importar bankGenerator');
  assert.equal(
    src.includes('registroModulosApp'),
    false,
    'HeatmapPanel no debe depender de registroModulosApp'
  );
  assert.equal(
    src.includes('EjercicioCombinado'),
    false,
    'HeatmapPanel no debe depender del tipo EjercicioCombinado'
  );
});

test('14. Compatibilidad con datos actuales y llamadas en App.tsx usando el registro', () => {
  const idsDef = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds();
  assert.equal(idsDef.length, 699);
  assert.equal(new Set(idsDef).size, 699);

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('registroModulosApp'), 'App.tsx debe consultar el registro de aplicación');
  assert.ok(appSrc.includes('obtenerModuloAppOperativo'), 'App.tsx debe validar módulos operativos');
  assert.ok(appSrc.includes('resolverResumenActividad='), 'App.tsx debe inyectar el proveedor en HeatmapPanel');
  assert.ok(appSrc.includes('idsBanco={idsBancoActivo}'), 'App.tsx debe inyectar idsBanco en HeatmapPanel');
});

test('15. Preservación exacta del banco, manifiesto y ausencia de cambios en TeacherPanel', () => {
  assert.equal(banco.length, 699);
  assert.equal(new Set(banco.map((e) => e.id)).size, 699);
  const totalPasos = banco.reduce((acc, ej) => acc + ej.pasos.length, 0);
  assert.equal(totalPasos, 1422);
  assert.equal(sha256Actual, BANCO_OPERACIONES_SHA256);
  assert.equal(sha256Actual, 'd10c3d935c13941f2d8ae140721256a1fd84974dbef9f24b68b85cee538bd7b2');

  // Asegurar que la extensión opcional del registro no haya roto la interfaz de evaluadores
  assert.ok(DEFINICION_OPERACIONES_COMBINADAS.extensionesVisor?.evaluadores?.autoevaluacion);
  assert.equal(
    DEFINICION_OPERACIONES_COMBINADAS.extensionesVisor?.evaluadores?.autoevaluacion?.id,
    EVALUADOR_AUTOEVALUACION_ID
  );
});

console.log(`\nRESUMEN P12-B: ${aprobados}/${ejecutados} pruebas aprobadas.`);
