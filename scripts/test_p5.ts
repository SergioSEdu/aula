import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  type CategoriaErrorId,
  type CursoESO,
  type SesionMapaCalor,
} from '../src/types/contract';
import { obtenerBancoPorCurso } from '../src/data/bankGenerator';
import {
  RONDA_INICIAL_ID,
  agregarRonda,
  calcularMatrizDiagnosticoRonda,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  iniciarResolucion,
  migrarV2AV3,
  obtenerDetalleCeldaMapaCalor,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  seleccionarRondaActiva,
} from '../src/utils/progressStorage';
import { HeatmapPanel } from '../src/components/HeatmapPanel';

test('P5 — 1. Casilla sin actividad devuelve colecciones vacías y mensaje claro en interfaz', () => {
  const p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const det = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.deepEqual(det.correctos, []);
  assert.deepEqual(det.incorrectos, []);
  assert.deepEqual(det.en_curso, []);
  assert.deepEqual(det.historicos_v2, []);
  assert.equal(det.legado_agregado, null);
  assert.equal(det.total_ejercicios_v3, 0);
  assert.equal(det.total_completados_v3, 0);
  assert.equal(det.porcentaje_completados_v3, null);
  assert.equal(det.solo_historico, false);

  const html = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion: proyectarASesionV2(p),
      progresoV3: p,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
      celdaSeleccionada: { curso: '1eso', categoria: 'jerarquia' },
      onCambiarCeldaSeleccionada: () => {},
      onAbrirEjercicio: () => {},
    })
  );
  assert.ok(html.includes('id="detalle-casilla-mapa"'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes('No hay ejercicios registrados en esta casilla para la ronda activa.'));
  assert.ok(html.includes('1.º ESO · Jerarquía de operaciones'));
});

test('P5 — 2 y 3. Ejercicio con un paso correcto y ejercicio con un paso incorrecto', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-ok',
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-ok',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:01:10.000Z',
  }).progreso;

  p = iniciarResolucion(p, {
    id: 'res-bad',
    ejercicioId: '1ESO-002',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:02:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-bad',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T10:02:10.000Z',
  }).progreso;

  const det = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.deepEqual(
    det.correctos.map((e) => e.ejercicioId),
    ['1ESO-001']
  );
  assert.deepEqual(
    det.incorrectos.map((e) => e.ejercicioId),
    ['1ESO-002']
  );
  assert.equal(det.en_curso.length, 0);
  assert.equal(det.total_completados_v3, 2);
  assert.equal(det.porcentaje_completados_v3, 50);

  const matriz = calcularMatrizDiagnosticoRonda(p);
  assert.equal(matriz.jerarquia['1eso'].correctos, 1);
  assert.equal(matriz.jerarquia['1eso'].incorrectos, 1);
  assert.equal(matriz.jerarquia['1eso'].porcentaje_completados_v3, 50);
});

test('P5 — 4 y 5. Varios pasos de la misma categoría (todos correctos vs alguno incorrecto) sin duplicar el ejercicio', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });

  // Todos correctos (3/3 pasos en fracciones_mcm)
  p = iniciarResolucion(p, {
    id: 'res-all-ok',
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 3,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  }).progreso;
  for (const orden of [1, 2, 3]) {
    p = registrarEvaluacionPaso(p, {
      resolucionId: 'res-all-ok',
      pasoOrden: orden,
      categoria: 'fracciones_mcm',
      acierto: true,
      timestamp: `2026-12-01T10:01:0${orden}.000Z`,
    }).progreso;
  }

  // Alguno incorrecto (2 correctos, 1 incorrecto en fracciones_mcm)
  p = iniciarResolucion(p, {
    id: 'res-one-bad',
    ejercicioId: '2ESO-002',
    curso: '2eso',
    pasosEsperados: 3,
    iniciada_en: '2026-12-01T10:02:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-one-bad',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-01T10:02:01.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-one-bad',
    pasoOrden: 2,
    categoria: 'fracciones_mcm',
    acierto: false,
    timestamp: '2026-12-01T10:02:02.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-one-bad',
    pasoOrden: 3,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-01T10:02:03.000Z',
  }).progreso;

  const det = obtenerDetalleCeldaMapaCalor(p, '2eso', 'fracciones_mcm');
  assert.equal(det.correctos.length, 1);
  assert.equal(det.correctos[0].ejercicioId, '2ESO-001');
  assert.deepEqual(det.correctos[0].pasosEnCategoria, [1, 2, 3]);
  assert.equal(det.correctos[0].pasosCorrectosCategoria, 3);
  assert.equal(det.correctos[0].pasosIncorrectosCategoria, 0);

  assert.equal(det.incorrectos.length, 1);
  assert.equal(det.incorrectos[0].ejercicioId, '2ESO-002');
  assert.deepEqual(det.incorrectos[0].pasosEnCategoria, [1, 2, 3]);
  assert.equal(det.incorrectos[0].pasosCorrectosCategoria, 2);
  assert.equal(det.incorrectos[0].pasosIncorrectosCategoria, 1);
});

test('P5 — 6 y 13. Un ejercicio multipaso con distintas categorías aparece correctamente en cada una sin propagar el fallo global', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-multi',
    ejercicioId: '4B-001',
    curso: '4eso_b',
    pasosEsperados: 4,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  }).progreso;

  const pasos: Array<{ orden: number; cat: CategoriaErrorId; ok: boolean; ts: string }> = [
    { orden: 1, cat: 'fracciones_mcm', ok: true, ts: '2026-12-01T10:01:00.000Z' },
    { orden: 2, cat: 'notacion_radicales_log', ok: false, ts: '2026-12-01T10:02:00.000Z' },
    { orden: 3, cat: 'jerarquia', ok: true, ts: '2026-12-01T10:03:00.000Z' },
    { orden: 4, cat: 'potencias_raices', ok: true, ts: '2026-12-01T10:04:00.000Z' },
  ];
  for (const s of pasos) {
    p = registrarEvaluacionPaso(p, {
      resolucionId: 'res-multi',
      pasoOrden: s.orden,
      categoria: s.cat,
      acierto: s.ok,
      timestamp: s.ts,
    }).progreso;
  }

  for (const catOk of ['fracciones_mcm', 'jerarquia', 'potencias_raices'] as const) {
    const det = obtenerDetalleCeldaMapaCalor(p, '4eso_b', catOk);
    assert.deepEqual(
      det.correctos.map((e) => e.ejercicioId),
      ['4B-001'],
      `Debe aparecer como correcto en ${catOk}`
    );
    assert.equal(det.incorrectos.length, 0);
  }

  const detRad = obtenerDetalleCeldaMapaCalor(p, '4eso_b', 'notacion_radicales_log');
  assert.equal(detRad.correctos.length, 0);
  assert.deepEqual(
    detRad.incorrectos.map((e) => e.ejercicioId),
    ['4B-001']
  );

  for (const catAusente of ['signos', 'lectura_copiado'] as const) {
    const det = obtenerDetalleCeldaMapaCalor(p, '4eso_b', catAusente);
    assert.equal(det.total_ejercicios_v3, 0);
  }
});

test('P5 — 7. Paso inicialmente incorrecto y corregido posteriormente aparece como correcto (también si cambia categoría)', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-corr',
    ejercicioId: '3ESO-005',
    curso: '3eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-corr',
    pasoOrden: 1,
    categoria: 'potencias_raices',
    acierto: false,
    timestamp: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-corr',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:02:00.000Z',
  }).progreso;

  // Corrección en la misma categoría (paso 1: potencias_raices -> acierto).
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-corr',
    pasoOrden: 1,
    categoria: 'potencias_raices',
    acierto: true,
    timestamp: '2026-12-01T10:03:00.000Z',
  }).progreso;

  // Corrección cambiando categoría (paso 2: de signos/fallo a jerarquia/acierto).
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-corr',
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:04:00.000Z',
  }).progreso;

  const detPot = obtenerDetalleCeldaMapaCalor(p, '3eso', 'potencias_raices');
  assert.equal(detPot.correctos.length, 1);
  assert.equal(detPot.incorrectos.length, 0);
  assert.equal(detPot.correctos[0].tuvoFalloCorregido, true);
  assert.equal(detPot.correctos[0].totalEvaluacionesCategoria, 2);

  const detSignos = obtenerDetalleCeldaMapaCalor(p, '3eso', 'signos');
  assert.equal(detSignos.total_ejercicios_v3, 0);

  const detJer = obtenerDetalleCeldaMapaCalor(p, '3eso', 'jerarquia');
  assert.equal(detJer.correctos.length, 1);
  assert.equal(detJer.correctos[0].tuvoFalloCorregido, true);
});

test('P5 — 8. Resolución incompleta aparece únicamente en En curso y solo en categorías con pasos evaluados', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-inc',
    ejercicioId: '1ESO-010',
    curso: '1eso',
    pasosEsperados: 3,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-inc',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-inc',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:02:00.000Z',
  }).progreso;

  const detJer = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.equal(detJer.correctos.length, 0);
  assert.equal(detJer.incorrectos.length, 0);
  assert.equal(detJer.en_curso.length, 1);
  assert.equal(detJer.en_curso[0].pasosEvaluadosResolucion, 2);
  assert.equal(detJer.en_curso[0].pasosEsperadosResolucion, 3);

  const detSig = obtenerDetalleCeldaMapaCalor(p, '1eso', 'signos');
  assert.equal(detSig.correctos.length, 0);
  assert.equal(detSig.incorrectos.length, 0);
  assert.equal(detSig.en_curso.length, 1);

  const detFrac = obtenerDetalleCeldaMapaCalor(p, '1eso', 'fracciones_mcm');
  assert.equal(detFrac.total_ejercicios_v3, 0);
});

test('P5 — 9 y 10. Varias resoluciones del mismo ejercicio y resoluciones vacías heredadas', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  // r1: incorrecta
  p = iniciarResolucion(p, {
    id: 'r1',
    ejercicioId: '1ESO-003',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r1',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:01:10.000Z',
  }).progreso;

  // r2: correcta (prevalece sobre r1)
  p = iniciarResolucion(p, {
    id: 'r2',
    ejercicioId: '1ESO-003',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:02:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r2',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:02:10.000Z',
  }).progreso;

  // r3: vacía heredada (debe ignorarse sin ocultar r2 ni aparecer como en_curso)
  p = iniciarResolucion(p, {
    id: 'r3-vacia',
    ejercicioId: '1ESO-003',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:03:00.000Z',
  }).progreso;

  // Ejercicio con solo una resolución vacía heredada (no debe aparecer en ninguna parte)
  p = iniciarResolucion(p, {
    id: 'r-solo-vacia',
    ejercicioId: '1ESO-099',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:04:00.000Z',
  }).progreso;

  const det = obtenerDetalleCeldaMapaCalor(p, '1eso', 'signos');
  assert.deepEqual(
    det.correctos.map((e) => e.ejercicioId),
    ['1ESO-003']
  );
  assert.equal(det.correctos[0].resolucionId, 'r2');
  assert.equal(det.incorrectos.length, 0);
  assert.equal(det.en_curso.length, 0);
});

test('P5 — 11. Cambio de ronda aísla completamente resultados y no mezcla histórico inicial', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'r1-a',
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T09:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r1-a',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T09:01:10.000Z',
  }).progreso;

  p = agregarRonda(p, 'Ronda 2', { id: 'ronda-2', creada_en: '2026-12-02T09:00:00.000Z' }).progreso;

  // En ronda-2 (sin actividad aún), la casilla debe estar completamente vacía.
  const detR2Vacia = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.equal(detR2Vacia.rondaId, 'ronda-2');
  assert.equal(detR2Vacia.total_ejercicios_v3, 0);
  assert.equal(detR2Vacia.historicos_v2.length, 0);
  assert.equal(detR2Vacia.legado_agregado, null);

  // Añadir resolución correcta en ronda-2.
  p = iniciarResolucion(p, {
    id: 'r2-a',
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 1,
    rondaId: 'ronda-2',
    iniciada_en: '2026-12-02T09:05:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r2-a',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-02T09:05:10.000Z',
  }).progreso;

  const detR2 = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.equal(detR2.correctos.length, 1);
  assert.equal(detR2.incorrectos.length, 0);

  // Volver a ronda-inicial: conserva su resultado incorrecto original intacto.
  p = seleccionarRondaActiva(p, RONDA_INICIAL_ID);
  const detR1 = obtenerDetalleCeldaMapaCalor(p, '1eso', 'jerarquia');
  assert.equal(detR1.rondaId, RONDA_INICIAL_ID);
  assert.equal(detR1.correctos.length, 0);
  assert.equal(detR1.incorrectos.length, 1);
});

test('P5 — 12. Registros históricos migrados desde v2 se muestran por separado y no contaminan otras rondas', () => {
  const matriz = crearMatrizVacia();
  matriz.signos['2eso'] = { aciertos: 2, fallos: 2 };
  const v2: SesionMapaCalor = {
    version: '2.0.0',
    actualizado_en: '2026-11-15T10:00:00.000Z',
    total_respuestas: 4,
    total_aciertos: 2,
    matriz,
    ultimos_registros: [
      {
        ejercicioId: '2ESO-001',
        curso: '2eso',
        pasoOrden: 1,
        acierto: false,
        categoria: 'signos',
        timestamp: '2026-11-15T09:50:00.000Z',
      },
      {
        ejercicioId: '2ESO-001',
        curso: '2eso',
        pasoOrden: 1,
        acierto: true,
        categoria: 'signos',
        timestamp: '2026-11-15T09:55:00.000Z',
      },
      {
        ejercicioId: '2ESO-002',
        curso: '2eso',
        pasoOrden: 1,
        acierto: false,
        categoria: 'signos',
        timestamp: '2026-11-15T09:58:00.000Z',
      },
    ],
  };

  let p = migrarV2AV3(v2, { ahora: '2026-12-01T00:00:00.000Z' }).progreso!;
  const detIni = obtenerDetalleCeldaMapaCalor(p, '2eso', 'signos');
  assert.equal(detIni.total_ejercicios_v3, 0);
  assert.equal(detIni.solo_historico, true);
  assert.equal(detIni.historicos_v2.length, 2);
  const h1 = detIni.historicos_v2.find((h) => h.ejercicioId === '2ESO-001')!;
  const h2 = detIni.historicos_v2.find((h) => h.ejercicioId === '2ESO-002')!;
  assert.equal(h1.estado, 'correcto');
  assert.equal(h1.tuvoFalloCorregido, true);
  assert.equal(h1.resolucionId, null);
  assert.equal(h2.estado, 'incorrecto');
  assert.equal(detIni.legado_agregado?.tiene_sin_detalle, true);

  // En una ronda nueva no aparece ni el histórico ni el legado agregado.
  p = agregarRonda(p, 'Ronda nueva', { id: 'ronda-nueva' }).progreso;
  const detNueva = obtenerDetalleCeldaMapaCalor(p, '2eso', 'signos');
  assert.equal(detNueva.historicos_v2.length, 0);
  assert.equal(detNueva.legado_agregado, null);
  assert.equal(detNueva.solo_historico, false);

  // Volver a ronda-inicial y crear una resolución v3 real de 2ESO-001: no se duplica en historicos_v2.
  p = seleccionarRondaActiva(p, RONDA_INICIAL_ID);
  p = iniciarResolucion(p, {
    id: 'res-v3-real',
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-03T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-v3-real',
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-03T10:00:10.000Z',
  }).progreso;
  const detConV3 = obtenerDetalleCeldaMapaCalor(p, '2eso', 'signos');
  assert.deepEqual(
    detConV3.correctos.map((e) => e.ejercicioId),
    ['2ESO-001']
  );
  assert.deepEqual(
    detConV3.historicos_v2.map((e) => e.ejercicioId),
    ['2ESO-002']
  );
});

test('P5 — 14. Apertura de ficha desde el detalle no registra evaluaciones ni altera el progreso (y SSR muestra columnas y acciones)', () => {
  const real1 = obtenerBancoPorCurso('1eso')[0];
  const real2 = obtenerBancoPorCurso('1eso')[1];
  const real3 = obtenerBancoPorCurso('1eso')[2];

  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, { id: 'r1', ejercicioId: real1.id, curso: '1eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r1', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T10:01:10.000Z' }).progreso;

  p = iniciarResolucion(p, { id: 'r2', ejercicioId: real2.id, curso: '1eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:02:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r2', pasoOrden: 1, categoria: 'jerarquia', acierto: false, timestamp: '2026-12-01T10:02:10.000Z' }).progreso;

  p = iniciarResolucion(p, { id: 'r3', ejercicioId: real3.id, curso: '1eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:03:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r3', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T10:03:10.000Z' }).progreso;

  const snapshotAntes = JSON.stringify(p);
  const abiertos: Array<{ id: string; curso: CursoESO }> = [];
  const simularApertura = (id: string, curso: CursoESO) => {
    const lista = obtenerBancoPorCurso(curso);
    const idx = lista.findIndex((e) => e.id === id);
    assert.ok(idx >= 0, 'El ejercicio debe existir en el banco');
    abiertos.push({ id, curso });
  };

  simularApertura(real1.id, '1eso');
  simularApertura(real2.id, '1eso');
  simularApertura(real3.id, '1eso');

  assert.equal(abiertos.length, 3);
  assert.equal(JSON.stringify(p), snapshotAntes, 'Abrir ejercicios no debe modificar el progreso');

  const html = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion: proyectarASesionV2(p),
      progresoV3: p,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
      celdaSeleccionada: { curso: '1eso', categoria: 'jerarquia' },
      onCambiarCeldaSeleccionada: () => {},
      onAbrirEjercicio: simularApertura,
      resolverResumenActividad: (actividadId, cursoId) => {
        const ej = obtenerBancoPorCurso(cursoId as CursoESO).find((e) => e.id === actividadId);
        return ej ? { id: ej.id, bloque: ej.bloque, texto: ej.expresion_texto } : undefined;
      },
    })
  );

  // Orden: mapa antes que detalle, detalle antes que resumen compacto y evoluciones plegables.
  const idxMapa = html.indexOf('<table');
  const idxDetalle = html.indexOf('id="detalle-casilla-mapa"');
  const idxResumen = html.indexOf('Pasos autoevaluados');
  const idxRondas = html.indexOf('Evolución entre rondas');
  assert.ok(idxMapa > 0 && idxDetalle > idxMapa && idxResumen > idxDetalle && idxRondas > idxResumen);

  // Columnas Correctos, Incorrectos y sección En curso presentes con los IDs exactos.
  assert.ok(html.includes('Correctos'));
  assert.ok(html.includes('Incorrectos'));
  assert.ok(html.includes('En curso'));
  assert.ok(html.includes(real1.id));
  assert.ok(html.includes(real2.id));
  assert.ok(html.includes(real3.id));
  assert.ok(html.includes(`aria-label="Abrir ejercicio ${real1.id}`));
  assert.ok(html.includes(`aria-label="Abrir ejercicio ${real2.id}`));
  assert.ok(html.includes(`aria-label="Abrir ejercicio ${real3.id}`));
  assert.ok(html.includes('1/2 pasos evaluados'));
});
