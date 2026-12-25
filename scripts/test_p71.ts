import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CATEGORIAS_ERROR,
  CURSOS_IDS,
  type ProgresoLocalV3,
  type SesionMapaCalor,
} from '../src/types/contract';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import {
  RONDA_INICIAL_ID,
  agregarRonda,
  analizarArchivoImportacionProgreso,
  calcularEstadoEjercicio,
  calcularMatrizActualRonda,
  calcularMatrizDiagnosticoRonda,
  calcularMetricasRonda,
  compararRondas,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  exportarProgresoJSON,
  importarProgresoJSON,
  iniciarResolucion,
  migrarV2AV3,
  obtenerDetalleCeldaMapaCalor,
  obtenerUltimaResolucionValidaEjercicio,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  registrarEvaluacionSinResolucion,
  tieneDatosProgreso,
  tieneEvaluacionesProgreso,
  validarEstructuraProgresoV3,
} from '../src/utils/progressStorage';
import { calcularRecomendacion, intentarDescargarTexto } from '../src/utils/heatmapStorage';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { ProgressImportPanel } from '../src/components/ProgressImportPanel';
import { RoundsPanel } from '../src/components/RoundsPanel';
import { StepPlayer } from '../src/components/StepPlayer';

function crearV2ConRegistros(
  registros: SesionMapaCalor['ultimos_registros'],
  extraMatriz?: (m: SesionMapaCalor['matriz']) => void
): ProgresoLocalV3 {
  const matriz = crearMatrizVacia();
  let aciertos = 0;
  for (const r of registros) {
    matriz[r.categoria][r.curso][r.acierto ? 'aciertos' : 'fallos'] += 1;
    if (r.acierto) aciertos += 1;
  }
  if (extraMatriz) extraMatriz(matriz);
  const totalMatriz = CATEGORIAS_ERROR.reduce(
    (sum, cat) =>
      sum +
      CURSOS_IDS.reduce((s2, c) => s2 + matriz[cat.id][c].aciertos + matriz[cat.id][c].fallos, 0),
    0
  );
  const v2: SesionMapaCalor = {
    version: '2.0.0',
    actualizado_en: '2026-11-15T10:00:00.000Z',
    total_respuestas: Math.max(registros.length, totalMatriz),
    total_aciertos: aciertos,
    matriz,
    ultimos_registros: registros,
  };
  const mig = migrarV2AV3(v2, { ahora: '2026-12-01T08:00:00.000Z' });
  assert.equal(mig.ok, true);
  assert.ok(mig.progreso);
  return mig.progreso;
}

test('P7.1-1 (H-01): 4ESOB-01 y 4B-001 fallar paso 1 → corregir y aprobar paso 2 → diagnóstico actual 100 % sin fallo activo', () => {
  for (const ejId of ['4ESOB-01', '4B-001']) {
    let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
    p = iniciarResolucion(p, {
      id: `res-${ejId}`,
      ejercicioId: ejId,
      curso: '4eso_b',
      pasosEsperados: 2,
      iniciada_en: '2026-12-01T09:01:00.000Z',
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: `res-${ejId}`,
      pasoOrden: 1,
      categoria: 'notacion_radicales_log',
      acierto: false,
      timestamp: '2026-12-01T09:01:10.000Z',
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: `res-${ejId}`,
      pasoOrden: 1,
      categoria: 'notacion_radicales_log',
      acierto: true,
      timestamp: '2026-12-01T09:01:20.000Z',
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: `res-${ejId}`,
      pasoOrden: 2,
      categoria: 'notacion_radicales_log',
      acierto: true,
      timestamp: '2026-12-01T09:01:30.000Z',
    }).progreso;

    const est = calcularEstadoEjercicio(p, ejId, RONDA_INICIAL_ID);
    assert.equal(est.estado, 'correcto');

    const actual = calcularMatrizActualRonda(p, RONDA_INICIAL_ID);
    assert.equal(actual.total_pasos, 2);
    assert.equal(actual.total_aciertos, 2);
    assert.equal(actual.total_fallos, 0);
    assert.equal(actual.porcentaje, 100);

    const rec = calcularRecomendacion(
      {
        version: '2.0.0',
        actualizado_en: p.actualizado_en,
        total_respuestas: actual.total_pasos,
        total_aciertos: actual.total_aciertos,
        matriz: actual.matriz,
        ultimos_registros: [],
      },
      { modoActual: true }
    );
    assert.match(rec.motivo, /Sin fallos pendientes en el estado actual/);
    assert.notEqual(rec.categoria, 'notacion_radicales_log');

    const metricas = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
    assert.equal(metricas.evaluaciones_pasos, 3);
    assert.equal(metricas.correcciones_pasos, 1);
    assert.equal(metricas.porcentaje_actual_pasos, 100);
    assert.equal(metricas.porcentaje_historico_pasos, 67);

    const html = renderToStaticMarkup(
      React.createElement(HeatmapPanel, {
        sesion: proyectarASesionV2(p),
        progresoV3: p,
        onResetSesion: () => {},
        onIrACurso: () => {},
      })
    );
    assert.ok(html.includes('Pasos autoevaluados'));
    assert.ok(html.includes('Pasos autoevaluados (estado actual)'));
    assert.ok(html.includes('100 %'));
    assert.ok(html.includes('2 aciertos · 0 fallos actuales'));
    assert.ok(html.includes('Historial: 3 evaluaciones · 1 corrección'));
    assert.ok(html.includes('Historial bruto: 67 %'));
    assert.ok(html.includes('Sin fallos pendientes en el estado actual'));
  }
});

test('P7.1-2 (H-01): 1ESO-011 cambio de categoría al corregir paso 1 elimina fallo de jerarquía en diagnóstico actual', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-1eso-011',
    ejercicioId: '1ESO-011',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T09:05:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-1eso-011',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T09:05:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-1eso-011',
    pasoOrden: 1,
    categoria: 'notacion_radicales_log',
    acierto: true,
    timestamp: '2026-12-01T09:05:20.000Z',
  }).progreso;

  const actual = calcularMatrizActualRonda(p, RONDA_INICIAL_ID);
  assert.equal(actual.matriz.jerarquia['1eso'].aciertos, 0);
  assert.equal(actual.matriz.jerarquia['1eso'].fallos, 0);
  assert.equal(actual.matriz.notacion_radicales_log['1eso'].aciertos, 1);
  assert.equal(actual.matriz.notacion_radicales_log['1eso'].fallos, 0);

  const detJerarquia = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia', RONDA_INICIAL_ID);
  assert.equal(detJerarquia.total_ejercicios_v3, 0);

  const rec = calcularRecomendacion(
    {
      version: '2.0.0',
      actualizado_en: p.actualizado_en,
      total_respuestas: actual.total_pasos,
      total_aciertos: actual.total_aciertos,
      matriz: actual.matriz,
      ultimos_registros: [],
    },
    { modoActual: true }
  );
  assert.match(rec.motivo, /Sin fallos pendientes en el estado actual/);
});

test('P7.1-3 (H-02): históricos v2 en fracciones_mcm y potencias_raices permanecen visibles tras intento v3 parcial en signos', () => {
  for (const ejId of ['2ESO-01', '2ESO-001']) {
    let p = crearV2ConRegistros([
      {
        ejercicioId: ejId,
        curso: '2eso',
        pasoOrden: 1,
        categoria: 'fracciones_mcm',
        acierto: false,
        timestamp: '2026-11-10T10:00:00.000Z',
      },
      {
        ejercicioId: ejId,
        curso: '2eso',
        pasoOrden: 2,
        categoria: 'potencias_raices',
        acierto: true,
        timestamp: '2026-11-10T10:01:00.000Z',
      },
    ]);

    p = iniciarResolucion(p, {
      id: `res-v3-${ejId}`,
      ejercicioId: ejId,
      curso: '2eso',
      pasosEsperados: 3,
      iniciada_en: '2026-12-02T10:00:00.000Z',
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: `res-v3-${ejId}`,
      pasoOrden: 1,
      categoria: 'signos',
      acierto: true,
      timestamp: '2026-12-02T10:00:10.000Z',
    }).progreso;

    const detFrac = obtenerDetalleCeldaMapaCalor(p, '2eso', 'fracciones_mcm', RONDA_INICIAL_ID);
    assert.equal(detFrac.historicos_v2.length, 1);
    assert.equal(detFrac.historicos_v2[0].ejercicioId, ejId);
    assert.equal(detFrac.historicos_v2[0].tieneResolucionV3EnOtraCategoria, true);
    assert.equal(detFrac.total_ejercicios_v3, 0);

    const detPot = obtenerDetalleCeldaMapaCalor(p, '2eso', 'potencias_raices', RONDA_INICIAL_ID);
    assert.equal(detPot.historicos_v2.length, 1);
    assert.equal(detPot.historicos_v2[0].ejercicioId, ejId);
    assert.equal(detPot.historicos_v2[0].tieneResolucionV3EnOtraCategoria, true);

    const detSignos = obtenerDetalleCeldaMapaCalor(p, '2eso', 'signos', RONDA_INICIAL_ID);
    assert.equal(detSignos.en_curso.length, 1);
    assert.equal(detSignos.historicos_v2.length, 0);

    const metricas = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
    assert.equal(metricas.evaluaciones_historicas_count, 2);
    assert.equal(metricas.ejercicios_en_curso, 1);
    assert.equal(metricas.shim_legado_count, 0);

    const html = renderToStaticMarkup(
      React.createElement(HeatmapPanel, {
        sesion: proyectarASesionV2(p),
        progresoV3: p,
        onResetSesion: () => {},
        onIrACurso: () => {},
        celdaSeleccionada: { curso: '2eso', categoria: 'fracciones_mcm' },
        onCambiarCeldaSeleccionada: () => {},
      })
    );
    assert.ok(html.includes('Registros históricos migrados de v2'));
    assert.ok(html.includes('Tiene intento v3 parcial en otra categoría; dato histórico conservado.'));
  }
});

test('P7.1-4 (H-04): shim_legado se separa explícitamente de migracion_v2 en métricas, mapa, importación y SSR', () => {
  let p = crearV2ConRegistros([
    {
      ejercicioId: '1ESO-011',
      curso: '1eso',
      pasoOrden: 1,
      categoria: 'signos',
      acierto: true,
      timestamp: '2026-11-10T10:00:00.000Z',
    },
  ]);
  p = registrarEvaluacionSinResolucion(
    p,
    {
      ejercicioId: '2ESO-001',
      curso: '2eso',
      pasoOrden: 1,
      categoria: 'fracciones_mcm',
      acierto: false,
    },
    { timestamp: '2026-12-03T11:00:00.000Z' }
  ).progreso;

  const metricas = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(metricas.evaluaciones_historicas_count, 1);
  assert.equal(metricas.shim_legado_count, 1);

  const detSignos = obtenerDetalleCeldaMapaCalor(p, '1eso', 'signos', RONDA_INICIAL_ID);
  assert.equal(detSignos.historicos_v2.length, 1);
  assert.equal(detSignos.registros_shim_legado.length, 0);

  const detFrac = obtenerDetalleCeldaMapaCalor(p, '2eso', 'fracciones_mcm', RONDA_INICIAL_ID);
  assert.equal(detFrac.historicos_v2.length, 0);
  assert.equal(detFrac.registros_shim_legado.length, 1);
  assert.equal(detFrac.registros_shim_legado[0].origen, 'shim_legado');

  const json = JSON.stringify(exportarProgresoJSON(p));
  const analisis = analizarArchivoImportacionProgreso(json, crearProgresoV3Vacio(), {
    idsBancoActual: obtenerBancoCompleto().map((e) => e.id),
    nombreArchivo: 'mix.json',
  });
  assert.equal(analisis.ok, true);
  assert.equal(analisis.vistaPrevia?.totalRegistrosMigradosV2, 1);
  assert.equal(analisis.vistaPrevia?.totalRegistrosShimLegado, 1);

  const htmlHeatmap = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion: proyectarASesionV2(p),
      progresoV3: p,
      onResetSesion: () => {},
      onIrACurso: () => {},
      celdaSeleccionada: { curso: '2eso', categoria: 'fracciones_mcm' },
      onCambiarCeldaSeleccionada: () => {},
    })
  );
  assert.ok(htmlHeatmap.includes('Registros sin resolución (modo compatible)'));
  assert.ok(htmlHeatmap.includes('sin res.'));
  assert.ok(!htmlHeatmap.includes('Último paso v2: fallo'));

  const htmlImport = renderToStaticMarkup(
    React.createElement(ProgressImportPanel, {
      estado: {
        fase: 'vista_previa',
        nombreArchivo: 'mix.json',
        analisis,
      },
      tieneProgresoActual: false,
      onDescargarCopiaSeguridad: () => {},
      onToggleConfirmacion: () => {},
      onConfirmarRestauracion: () => {},
      onCancelar: () => {},
    })
  );
  assert.ok(htmlImport.includes('Registros sin resolución (modo compatible):'));
  assert.ok(htmlImport.includes('Registros históricos migrados de v2:'));
});

test('P7.1-5 (H-03A): App.tsx muestra aviso persistente de storageError en operaciones y tooltip/aria-label en contador global', () => {
  const srcApp = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const srcLab = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
    'utf8'
  );
  assert.ok(srcApp.includes('<OperacionesLab'), 'App.tsx debe montar OperacionesLab');
  assert.ok(srcApp.includes('storageError={storageError}'), 'App.tsx debe pasar storageError a OperacionesLab');
  assert.ok(srcLab.includes('storageError &&'));
  assert.ok(srcLab.includes('role="alert"'));
  assert.ok(srcLab.includes('Aviso de almacenamiento local:'));
  assert.ok(srcApp.includes('Evaluaciones históricas totales en todas las rondas'));
  assert.ok(srcApp.includes('Mi progreso (${sesion.total_respuestas})'));
});

test('P7.1-6 (H-03B): rawPreservado activa aviso explícito, botón de descarga sin procesar y bloquea confirmar sin marcar checkbox', () => {
  const p = crearProgresoV3Vacio();
  const json = JSON.stringify(exportarProgresoJSON(p));
  const analisis = analizarArchivoImportacionProgreso(json, p, {
    nombreArchivo: 'recuperar.json',
  });
  assert.equal(analisis.ok, true);

  const htmlSinConfirmar = renderToStaticMarkup(
    React.createElement(ProgressImportPanel, {
      estado: {
        fase: 'vista_previa',
        nombreArchivo: 'recuperar.json',
        analisis,
        confirmadoSustituir: false,
      },
      tieneProgresoActual: false,
      tieneRawPreservado: true,
      onDescargarCopiaSeguridad: () => {},
      onDescargarRawPreservado: () => {},
      onToggleConfirmacion: () => {},
      onConfirmarRestauracion: () => {},
      onCancelar: () => {},
    })
  );
  assert.ok(htmlSinConfirmar.includes('Se han detectado datos locales previos dañados sin procesar'));
  assert.ok(htmlSinConfirmar.includes('Descargar datos sin procesar'));
  assert.ok(htmlSinConfirmar.includes('disabled=""'));

  const resDescarga = intentarDescargarTexto('raw.txt', '{roto');
  assert.equal(resDescarga.ok, false);
});

test('P7.1-7 (H-06): compararRondas devuelve null si se pasa la misma ronda', () => {
  const p = crearProgresoV3Vacio();
  assert.equal(compararRondas(p, RONDA_INICIAL_ID, RONDA_INICIAL_ID), null);
});

test('P7.1-8 (H-07): validarEstructuraProgresoV3 detecta inconsistencias y mantiene compatibilidad con legado sin opcionales', () => {
  const base = crearProgresoV3Vacio();

  const conFechasRondaMal = structuredClone(base);
  conFechasRondaMal.rondas[0].creada_en = '2026-12-05T10:00:00.000Z';
  conFechasRondaMal.rondas[0].cerrada_en = '2026-12-01T10:00:00.000Z';
  assert.ok(validarEstructuraProgresoV3(conFechasRondaMal).errores.length > 0);

  const conResMal = iniciarResolucion(base, {
    id: 'r-mal',
    ejercicioId: '1ESO-011',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-05T10:00:00.000Z',
  }).progreso;
  const resFechasMal = structuredClone(conResMal);
  resFechasMal.rondas[0].resoluciones[0].finalizada_en = '2026-12-04T10:00:00.000Z';
  assert.ok(validarEstructuraProgresoV3(resFechasMal).errores.length > 0);

  const resPasoMal = registrarEvaluacionPaso(conResMal, {
    resolucionId: 'r-mal',
    pasoOrden: 3,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-05T10:01:00.000Z',
  }).progreso;
  assert.ok(validarEstructuraProgresoV3(resPasoMal).errores.length > 0);

  const legAciertosMal = crearV2ConRegistros([
    {
      ejercicioId: '1ESO-011',
      curso: '1eso',
      pasoOrden: 1,
      categoria: 'signos',
      acierto: true,
      timestamp: '2026-11-10T10:00:00.000Z',
    },
  ]);
  legAciertosMal.rondas[0].legado_v2_agregado!.total_aciertos = 5;
  assert.ok(validarEstructuraProgresoV3(legAciertosMal).errores.length > 0);

  const legDesgloseMal = structuredClone(
    crearV2ConRegistros([
      {
        ejercicioId: '1ESO-011',
        curso: '1eso',
        pasoOrden: 1,
        categoria: 'signos',
        acierto: true,
        timestamp: '2026-11-10T10:00:00.000Z',
      },
    ])
  );
  legDesgloseMal.rondas[0].legado_v2_agregado!.total_respuestas_sin_detalle = 2;
  assert.ok(validarEstructuraProgresoV3(legDesgloseMal).errores.length > 0);

  const legMatrizMal = structuredClone(
    crearV2ConRegistros([
      {
        ejercicioId: '1ESO-011',
        curso: '1eso',
        pasoOrden: 1,
        categoria: 'signos',
        acierto: true,
        timestamp: '2026-11-10T10:00:00.000Z',
      },
    ])
  );
  legMatrizMal.rondas[0].legado_v2_agregado!.matriz.jerarquia['1eso'].fallos = 9;
  assert.ok(validarEstructuraProgresoV3(legMatrizMal).errores.length > 0);

  // Compatibilidad: legado válido sin campos opcionales sigue siendo aceptado.
  const legAntiguo = crearV2ConRegistros([
    {
      ejercicioId: '1ESO-011',
      curso: '1eso',
      pasoOrden: 1,
      categoria: 'signos',
      acierto: true,
      timestamp: '2026-11-10T10:00:00.000Z',
    },
  ]);
  delete legAntiguo.banco_ref;
  delete legAntiguo.rondas[0].cerrada_en;
  delete legAntiguo.rondas[0].evaluaciones_historicas[0].origen;
  assert.equal(validarEstructuraProgresoV3(legAntiguo).errores.length, 0);
});

test('P7.1-9 (H-07): selección cronológica determinista aunque el array de resoluciones esté desordenado', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-antigua',
    ejercicioId: '1ESO-011',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T09:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-antigua',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T09:01:00.000Z',
  }).progreso;

  p = iniciarResolucion(p, {
    id: 'res-reciente',
    ejercicioId: '1ESO-011',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-02T09:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-reciente',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-02T09:01:00.000Z',
  }).progreso;

  // Invertimos deliberadamente el array para simular importación/reordenación.
  p.rondas[0].resoluciones.reverse();
  assert.equal(
    obtenerUltimaResolucionValidaEjercicio(p, '1ESO-011', RONDA_INICIAL_ID)?.id,
    'res-reciente'
  );
  assert.equal(calcularEstadoEjercicio(p, '1ESO-011', RONDA_INICIAL_ID).estado, 'correcto');
  assert.equal(calcularMetricasRonda(p, RONDA_INICIAL_ID)?.ejercicios_correctos, 1);
  assert.equal(calcularMatrizActualRonda(p, RONDA_INICIAL_ID).porcentaje, 100);
});

test('P7.1-10 (H-10): tieneDatosProgreso detecta rondas vacías extra o renombradas y bloquea sustitución sin autorizar', () => {
  const vacio = crearProgresoV3Vacio();
  assert.equal(tieneDatosProgreso(vacio), false);
  assert.equal(tieneEvaluacionesProgreso(vacio), false);

  const conRondaExtra = agregarRonda(vacio, 'Repaso examen').progreso;
  assert.equal(tieneDatosProgreso(conRondaExtra), true);
  assert.equal(tieneEvaluacionesProgreso(conRondaExtra), false);

  const renombrada = crearProgresoV3Vacio();
  renombrada.rondas[0].nombre = 'Evaluación 1';
  assert.equal(tieneDatosProgreso(renombrada), true);
  assert.equal(tieneEvaluacionesProgreso(renombrada), false);

  const jsonImport = JSON.stringify(exportarProgresoJSON(vacio));
  const rechazo = importarProgresoJSON(jsonImport, conRondaExtra, {
    modo: 'sustituir',
    autorizado: false,
    persistir: false,
  });
  assert.equal(rechazo.ok, false);
});

test('P7.1-11 (H-09): etiquetas y colores unificados en StepPlayer, App.tsx y paridad 36/36 de matriz', () => {
  const ej = obtenerBancoCompleto().find((e) => e.id === '1ESO-011')!;
  const htmlNoIniciado = renderToStaticMarkup(
    React.createElement(StepPlayer, {
      ejercicio: ej,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluar: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: false,
      nombreRondaActiva: 'Ronda inicial',
      estadoEjercicio: 'no_realizado',
    })
  );
  assert.ok(htmlNoIniciado.includes('Sin iniciar'));
  assert.ok(!htmlNoIniciado.includes('Sin iniciar en esta ronda'));

  const htmlIncorrecto = renderToStaticMarkup(
    React.createElement(StepPlayer, {
      ejercicio: ej,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluar: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: false,
      nombreRondaActiva: 'Ronda inicial',
      estadoEjercicio: 'incorrecto',
    })
  );
  assert.ok(htmlIncorrecto.includes('Incorrecto'));
  assert.ok(!htmlIncorrecto.includes('Con fallos'));

  const srcLab = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
    'utf8'
  );
  assert.match(srcLab, /estadoEj === 'en_curso'\s*\?\s*'bg-blue-500'/);
  assert.doesNotMatch(srcLab, /estadoEj === 'en_curso'\s*\?\s*'bg-amber-500'/);

  let p = crearProgresoV3Vacio();
  p = iniciarResolucion(p, {
    id: 'res-m1',
    ejercicioId: '1ESO-011',
    curso: '1eso',
    pasosEsperados: 2,
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-m1',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
  }).progreso;
  const matriz = calcularMatrizDiagnosticoRonda(p, RONDA_INICIAL_ID);
  let comprobadas = 0;
  for (const cat of CATEGORIAS_ERROR) {
    for (const c of CURSOS_IDS) {
      const celda = matriz[cat.id][c];
      const det = obtenerDetalleCeldaMapaCalor(p, c, cat.id, RONDA_INICIAL_ID);
      assert.equal(celda.correctos, det.correctos.length);
      assert.equal(celda.incorrectos, det.incorrectos.length);
      assert.equal(celda.en_curso, det.en_curso.length);
      assert.equal(celda.historicos_v2, det.historicos_v2.length);
      assert.equal(celda.registros_shim_legado, det.registros_shim_legado.length);
      comprobadas += 1;
    }
  }
  assert.equal(comprobadas, 36);

  const htmlRounds = renderToStaticMarkup(
    React.createElement(RoundsPanel, {
      progreso: p,
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
    })
  );
  assert.ok(htmlRounds.includes('Evolución entre rondas'));
});
