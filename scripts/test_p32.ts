import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type CategoriaErrorId,
  type SesionMapaCalor,
} from '../src/types/contract';
import {
  PROGRESO_STORAGE_KEY,
  RONDA_INICIAL_ID,
  agregarRonda,
  calcularEstadoEjercicio,
  calcularEstadoResolucion,
  calcularMatrizYTotales,
  calcularMetricasRonda,
  calcularResumenRonda,
  cargarProgresoV3,
  compararRondas,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  exportarProgresoJSON,
  guardarProgresoV3,
  importarProgresoJSON,
  iniciarResolucion,
  migrarV2AV3,
  obtenerHistorialPaso,
  obtenerUltimaActividadLegado,
  obtenerUltimaActividadRonda,
  obtenerUltimaResolucionEjercicio,
  obtenerUltimaResolucionValidaEjercicio,
  registrarEvaluacionPaso,
  registrarEvaluacionSinResolucion,
  seleccionarRondaActiva,
  type StorageAdapter,
} from '../src/utils/progressStorage';

class MockStorage implements StorageAdapter {
  public data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

test('P3.2 — 1, 2 y 3. Caso obligatorio: 3 resoluciones del mismo ejercicio (1 incorrecta, 2 correctas)', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const addRes = (id: string, ok1: boolean, ok2: boolean, tsBase: number) => {
    p = iniciarResolucion(p, {
      id,
      ejercicioId: '1ESO-001',
      curso: '1eso',
      pasosEsperados: 2,
      iniciada_en: new Date(tsBase).toISOString(),
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: id,
      pasoOrden: 1,
      categoria: 'jerarquia',
      acierto: ok1,
      timestamp: new Date(tsBase + 1000).toISOString(),
    }).progreso;
    p = registrarEvaluacionPaso(p, {
      resolucionId: id,
      pasoOrden: 2,
      categoria: 'signos',
      acierto: ok2,
      timestamp: new Date(tsBase + 2000).toISOString(),
    }).progreso;
  };

  const t0 = Date.parse('2026-12-01T10:01:00.000Z');
  addRes('r1', true, false, t0);
  addRes('r2', true, true, t0 + 10_000);
  addRes('r3', true, true, t0 + 20_000);

  const m = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  // Ejercicios únicos
  assert.equal(m.ejercicios_iniciados, 1);
  assert.equal(m.ejercicios_completados, 1);
  assert.equal(m.ejercicios_correctos, 1);
  assert.equal(m.ejercicios_incorrectos, 0);
  assert.equal(m.ejercicios_en_curso, 0);
  assert.equal(m.porcentaje_exito_completados, 100); // 1/1

  // Resoluciones
  assert.equal(m.resoluciones_totales, 3);
  assert.equal(m.resoluciones_completadas, 3);
  assert.equal(m.resoluciones_correctas, 2);
  assert.equal(m.resoluciones_incorrectas, 1);
  assert.equal(m.resoluciones_en_curso, 0);
  assert.equal(m.porcentaje_exito_resoluciones, 67); // 2/3
});

test('P3.2 — 4. Ejercicio repetido en dos rondas independientes mantiene métricas separadas', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'ra',
    ejercicioId: '2ESO-010',
    curso: '2eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T09:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'ra',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: false,
    timestamp: '2026-12-01T09:01:10.000Z',
  }).progreso;

  p = agregarRonda(p, 'Ronda 2', { id: 'ronda-2', creada_en: '2026-12-02T09:00:00.000Z' }).progreso;
  p = iniciarResolucion(p, {
    id: 'rb',
    ejercicioId: '2ESO-010',
    curso: '2eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-02T09:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'rb',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-02T09:01:10.000Z',
  }).progreso;

  const comp = compararRondas(p, RONDA_INICIAL_ID, 'ronda-2')!;
  assert.equal(comp.rondaA.ejercicios_incorrectos, 1);
  assert.equal(comp.rondaB.ejercicios_correctos, 1);
  assert.equal(comp.delta_porcentaje_exito, 100);
  assert.equal(comp.delta_porcentaje_exito_resoluciones, 100);
  assert.equal(comp.denominadores_distintos, false);
  assert.equal(comp.denominadores_resoluciones_distintos, false);
});

test('P3.2 — 5, 6, 7 y 8. Cuatro pasos con categorías distintas: rendimiento actual vs historial bruto y correcciones', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-4',
    ejercicioId: '4B-010',
    curso: '4eso_b',
    pasosEsperados: 4,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  }).progreso;

  const iniciales: Array<{ orden: number; cat: CategoriaErrorId; ok: boolean; ts: string }> = [
    { orden: 1, cat: 'fracciones_mcm', ok: true, ts: '2026-12-01T10:01:00.000Z' },
    { orden: 2, cat: 'notacion_radicales_log', ok: false, ts: '2026-12-01T10:02:00.000Z' },
    { orden: 3, cat: 'jerarquia', ok: true, ts: '2026-12-01T10:03:00.000Z' },
    { orden: 4, cat: 'potencias_raices', ok: true, ts: '2026-12-01T10:04:00.000Z' },
  ];
  for (const s of iniciales) {
    p = registrarEvaluacionPaso(p, {
      resolucionId: 'res-4',
      pasoOrden: s.orden,
      categoria: s.cat,
      acierto: s.ok,
      timestamp: s.ts,
    }).progreso;
  }

  // Corregir radicales (paso 2) a correcto.
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-4',
    pasoOrden: 2,
    categoria: 'notacion_radicales_log',
    acierto: true,
    timestamp: '2026-12-01T10:05:00.000Z',
  }).progreso;

  const m = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(m.ejercicios_correctos, 1);
  assert.equal(m.ejercicios_incorrectos, 0);
  assert.equal(m.resoluciones_totales, 1);

  // Rendimiento actual: 4/4 = 100 %
  assert.equal(m.pasos_actuales_aciertos, 4);
  assert.equal(m.pasos_actuales_fallos, 0);
  assert.equal(m.pasos_actuales_total, 4);
  assert.equal(m.porcentaje_actual_pasos, 100);
  assert.equal(m.por_categoria_actual.fracciones_mcm.aciertos, 1);
  assert.equal(m.por_categoria_actual.notacion_radicales_log.aciertos, 1);
  assert.equal(m.por_categoria_actual.notacion_radicales_log.fallos, 0);
  assert.equal(m.por_categoria_actual.jerarquia.aciertos, 1);
  assert.equal(m.por_categoria_actual.potencias_raices.aciertos, 1);

  // Historial bruto: 4 aciertos, 1 fallo, 5 eventos, 1 corrección, 80 %
  assert.equal(m.aciertos_pasos, 4);
  assert.equal(m.fallos_pasos, 1);
  assert.equal(m.evaluaciones_pasos, 5);
  assert.equal(m.correcciones_pasos, 1);
  assert.equal(m.porcentaje_historico_pasos, 80);
  assert.equal(m.por_categoria_historial.notacion_radicales_log.aciertos, 1);
  assert.equal(m.por_categoria_historial.notacion_radicales_log.fallos, 1);
  assert.equal(m.correcciones_por_categoria.notacion_radicales_log, 1);

  // Una reevaluación con el mismo resultado también cuenta como corrección/reevaluación.
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-4',
    pasoOrden: 2,
    categoria: 'notacion_radicales_log',
    acierto: true,
    timestamp: '2026-12-01T10:06:00.000Z',
  }).progreso;
  const m2 = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(m2.correcciones_pasos, 2);
  assert.equal(m2.por_categoria_actual.notacion_radicales_log.total_evaluaciones, 1);
  assert.equal(m2.por_categoria_historial.notacion_radicales_log.total_evaluaciones, 3);
  assert.equal(obtenerHistorialPaso(p.rondas[0].resoluciones[0], 2).length, 3);
});

test('P3.2 — 9, 10, 11, 12, 13 y 14. Resoluciones vacías ignoradas en métricas y flujo diferido de Nuevo intento', () => {
  const storage = new MockStorage();
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, {
    id: 'res-prev',
    ejercicioId: '1ESO-005',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-prev',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:01:10.000Z',
  }).progreso;

  // Simular una resolución vacía persistida previamente: NO debe contar como intento ni degradar métricas.
  p = iniciarResolucion(p, {
    id: 'res-vacia',
    ejercicioId: '1ESO-005',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-01T10:02:00.000Z',
  }).progreso;

  const mConVacia = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(mConVacia.resoluciones_totales, 1);
  assert.equal(mConVacia.resoluciones_en_curso, 0);
  assert.equal(mConVacia.ejercicios_correctos, 1);
  assert.equal(mConVacia.ejercicios_en_curso, 0);
  assert.equal(mConVacia.porcentaje_exito_completados, 100);
  assert.equal(mConVacia.porcentaje_exito_resoluciones, 100);

  // Flujo diferido de borrador (equivalente al manejador de App.tsx).
  let borrador: { rondaId: string; ejercicioId: string } | null = null;
  const pulsarNuevoIntento = () => {
    borrador = { rondaId: p.ronda_activa_id, ejercicioId: '1ESO-005' };
  };
  pulsarNuevoIntento();
  pulsarNuevoIntento(); // repetido: no crea resoluciones fantasma
  pulsarNuevoIntento();
  assert.equal(p.rondas[0].resoluciones.length, 2); // sin cambios en almacenamiento

  // Cambiar de ronda descarta el borrador sin alterar la ronda anterior.
  p = agregarRonda(p, 'Otra ronda', { id: 'ronda-otra' }).progreso;
  borrador = null;
  assert.equal(p.rondas[0].resoluciones.length, 2);
  assert.equal(p.rondas[1].resoluciones.length, 0);
  assert.equal(obtenerUltimaResolucionEjercicio(p, '1ESO-005'), null);

  // Volver a ronda inicial, pulsar Nuevo intento y evaluar primer paso -> crea exactamente 1 nueva resolución real.
  p = seleccionarRondaActiva(p, RONDA_INICIAL_ID);
  pulsarNuevoIntento();
  assert.ok(borrador);
  const resNueva = iniciarResolucion(p, {
    id: 'res-nueva-real',
    ejercicioId: '1ESO-005',
    curso: '1eso',
    pasosEsperados: 1,
    rondaId: p.ronda_activa_id,
  });
  p = registrarEvaluacionPaso(resNueva.progreso, {
    resolucionId: 'res-nueva-real',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T10:05:00.000Z',
  }).progreso;
  borrador = null;

  guardarProgresoV3(p, storage);
  const recargado = cargarProgresoV3(storage).progreso;
  const mFinal = calcularMetricasRonda(recargado, RONDA_INICIAL_ID)!;
  assert.equal(mFinal.resoluciones_totales, 2); // 1 previa + 1 nueva real (la vacía se ignora)
  assert.equal(mFinal.resoluciones_correctas, 1);
  assert.equal(mFinal.resoluciones_incorrectas, 1);
  assert.equal(mFinal.ejercicios_incorrectos, 1); // refleja la más reciente
  assert.equal(calcularEstadoEjercicio(recargado, '1ESO-005').estado, 'incorrecto');
});

test('P3.2 — 15, 16, 17, 18, 19 y 20. Migración v2 >60, shim heredado sin pérdida/duplicados, última actividad limpia y roundtrip JSON', () => {
  const matriz = crearMatrizVacia();
  matriz.jerarquia['1eso'] = { aciertos: 50, fallos: 15 };
  const registros = Array.from({ length: 60 }, (_, idx) => ({
    ejercicioId: `EJ-${idx + 1}`,
    curso: '1eso' as const,
    pasoOrden: 1,
    acierto: idx < 45,
    categoria: 'jerarquia' as const,
    timestamp: new Date(Date.parse('2026-11-10T10:00:00.000Z') + idx * 1000).toISOString(),
  }));

  const v2: SesionMapaCalor = {
    version: '2.0.0',
    actualizado_en: '2026-11-01T08:00:00.000Z',
    total_respuestas: 65,
    total_aciertos: 50,
    matriz,
    ultimos_registros: registros,
  };

  const mig = migrarV2AV3(v2, { ahora: '2026-12-01T00:00:00.000Z' }).progreso!;
  assert.equal(mig.rondas[0].evaluaciones_historicas.length, 60);
  assert.ok(mig.rondas[0].evaluaciones_historicas.every((e) => e.origen === 'migracion_v2'));
  assert.equal(mig.rondas[0].legado_v2_agregado?.total_respuestas_sin_detalle, 5);

  // Última actividad de ronda-inicial NO se contamina con timestamps migrados (2026-11-10).
  assert.equal(obtenerUltimaActividadRonda(mig.rondas[0]), '2026-11-01T08:00:00.000Z');
  assert.equal(
    obtenerUltimaActividadLegado(mig.rondas[0]),
    '2026-11-10T10:00:59.000Z'
  );

  // Registrar una nueva evaluación posterior mediante el shim heredado en ronda-inicial.
  const conShim = registrarEvaluacionSinResolucion(
    mig,
    {
      ejercicioId: '1ESO-SHIM',
      curso: '1eso',
      pasoOrden: 1,
      categoria: 'signos',
      acierto: true,
    },
    { timestamp: '2026-12-05T12:00:00.000Z' }
  ).progreso;

  // Matriz y totales: 65 del legado + 1 nueva del shim = 66 respuestas, 51 aciertos (sin duplicar las 60 migradas).
  const tot = calcularMatrizYTotales(conShim);
  assert.equal(tot.total_respuestas, 66);
  assert.equal(tot.total_aciertos, 51);
  assert.equal(tot.matriz.jerarquia['1eso'].aciertos, 50);
  assert.equal(tot.matriz.jerarquia['1eso'].fallos, 15);
  assert.equal(tot.matriz.signos['1eso'].aciertos, 1);

  // Exportar e importar en almacenamiento vacío conserva el campo origen y los totales exactos.
  const exported = JSON.stringify(exportarProgresoJSON(conShim));
  const storage = new MockStorage();
  storage.setItem(PROGRESO_STORAGE_KEY, '');
  const imp = importarProgresoJSON(exported, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    adapter: storage,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  const recargado = cargarProgresoV3(storage).progreso;
  const totRec = calcularMatrizYTotales(recargado);
  assert.equal(totRec.total_respuestas, 66);
  assert.equal(totRec.total_aciertos, 51);
  assert.equal(
    recargado.rondas[0].evaluaciones_historicas.filter((e) => e.origen === 'migracion_v2').length,
    60
  );
  assert.equal(
    recargado.rondas[0].evaluaciones_historicas.filter((e) => e.origen === 'shim_legado').length,
    1
  );
  assert.equal(obtenerUltimaActividadRonda(recargado.rondas[0]), '2026-12-05T12:00:00.000Z');
  assert.equal(
    obtenerUltimaActividadLegado(recargado.rondas[0]),
    '2026-11-10T10:00:59.000Z'
  );

  // La comparación sigue excluyendo los 60 registros migrados de los contadores de ejercicios y resoluciones.
  const mIni = calcularMetricasRonda(recargado, RONDA_INICIAL_ID)!;
  assert.equal(mIni.ejercicios_iniciados, 0);
  assert.equal(mIni.resoluciones_totales, 0);
  assert.equal(mIni.evaluaciones_historicas_count, 60);
  assert.equal(mIni.legado_respuestas, 65);
});

test('P3.4 — Caso 1. Incorrecta -> Correcta -> Vacía devuelve correcto y conserva los 3 registros', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p = iniciarResolucion(p, { id: 'r1', ejercicioId: 'P34-C1', curso: '1eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r1', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T10:01:10.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r1', pasoOrden: 2, categoria: 'signos', acierto: false, timestamp: '2026-12-01T10:01:20.000Z' }).progreso;

  p = iniciarResolucion(p, { id: 'r2', ejercicioId: 'P34-C1', curso: '1eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:02:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r2', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T10:02:10.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r2', pasoOrden: 2, categoria: 'signos', acierto: true, timestamp: '2026-12-01T10:02:20.000Z' }).progreso;

  p = iniciarResolucion(p, { id: 'r3-vacia', ejercicioId: 'P34-C1', curso: '1eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:05:00.000Z' }).progreso;

  assert.equal(p.rondas[0].resoluciones.length, 3);
  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[2]), 'no_realizado');
  assert.equal(obtenerUltimaResolucionValidaEjercicio(p, 'P34-C1')?.id, 'r2');
  assert.equal(obtenerUltimaResolucionEjercicio(p, 'P34-C1')?.id, 'r2');

  const est = calcularEstadoEjercicio(p, 'P34-C1');
  assert.equal(est.estado, 'correcto');
  assert.equal(est.resolucion_actual_id, 'r2');
  assert.equal(est.total_resoluciones, 2);
  assert.equal(est.pasos_evaluados, 2);
  assert.equal(est.pasos_correctos, 2);

  const sum = calcularResumenRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(sum.resoluciones_totales, 2);
  assert.equal(sum.ejercicios_intentados, 1);
  assert.equal(sum.ejercicios_correctos, 1);
  assert.equal(sum.ejercicios_incorrectos, 0);
  assert.equal(sum.ejercicios_en_curso, 0);

  const met = calcularMetricasRonda(p, RONDA_INICIAL_ID)!;
  assert.equal(met.ejercicios_correctos, 1);
  assert.equal(met.resoluciones_totales, 2);
  assert.equal(met.porcentaje_exito_completados, 100);
  assert.equal(met.porcentaje_exito_resoluciones, 50);
  assert.equal(met.ultima_actividad, '2026-12-01T10:02:20.000Z');
});

test('P3.4 — Casos 2, 3, 4 y 5. Única vacía, correcta + vacía, incompleta real + vacía y correcta + tres vacías', () => {
  // Caso 2: única resolución vacía -> no_realizado
  let p2 = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p2 = iniciarResolucion(p2, { id: 'v-unica', ejercicioId: 'P34-C2', curso: '1eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  assert.equal(p2.rondas[0].resoluciones.length, 1);
  assert.equal(obtenerUltimaResolucionValidaEjercicio(p2, 'P34-C2'), null);
  assert.equal(calcularEstadoEjercicio(p2, 'P34-C2').estado, 'no_realizado');
  assert.equal(calcularEstadoEjercicio(p2, 'P34-C2').total_resoluciones, 0);
  assert.equal(calcularResumenRonda(p2, RONDA_INICIAL_ID)?.resoluciones_totales, 0);
  assert.equal(calcularResumenRonda(p2, RONDA_INICIAL_ID)?.ejercicios_intentados, 0);
  assert.equal(calcularMetricasRonda(p2, RONDA_INICIAL_ID)?.ejercicios_iniciados, 0);

  // Caso 3: correcta -> vacía -> correcto
  let p3 = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p3 = iniciarResolucion(p3, { id: 'c3-1', ejercicioId: 'P34-C3', curso: '1eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  p3 = registrarEvaluacionPaso(p3, { resolucionId: 'c3-1', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T10:01:10.000Z' }).progreso;
  p3 = iniciarResolucion(p3, { id: 'c3-v', ejercicioId: 'P34-C3', curso: '1eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:02:00.000Z' }).progreso;
  assert.equal(calcularEstadoEjercicio(p3, 'P34-C3').estado, 'correcto');
  assert.equal(obtenerUltimaResolucionValidaEjercicio(p3, 'P34-C3')?.id, 'c3-1');
  assert.equal(calcularResumenRonda(p3, RONDA_INICIAL_ID)?.ejercicios_correctos, 1);

  // Caso 4: incompleta real (1/2) -> vacía -> en_curso conservando pasos_evaluados = 1
  let p4 = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p4 = iniciarResolucion(p4, { id: 'c4-1', ejercicioId: 'P34-C4', curso: '2eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  p4 = registrarEvaluacionPaso(p4, { resolucionId: 'c4-1', pasoOrden: 1, categoria: 'fracciones_mcm', acierto: true, timestamp: '2026-12-01T10:01:10.000Z' }).progreso;
  p4 = iniciarResolucion(p4, { id: 'c4-v', ejercicioId: 'P34-C4', curso: '2eso', pasosEsperados: 2, iniciada_en: '2026-12-01T10:02:00.000Z' }).progreso;
  const est4 = calcularEstadoEjercicio(p4, 'P34-C4');
  assert.equal(est4.estado, 'en_curso');
  assert.equal(est4.resolucion_actual_id, 'c4-1');
  assert.equal(est4.pasos_evaluados, 1);
  assert.equal(est4.pasos_correctos, 1);
  assert.equal(est4.total_resoluciones, 1);
  assert.equal(calcularResumenRonda(p4, RONDA_INICIAL_ID)?.ejercicios_en_curso, 1);
  assert.equal(calcularResumenRonda(p4, RONDA_INICIAL_ID)?.resoluciones_totales, 1);

  // Caso 5: correcta -> tres vacías consecutivas -> correcto
  let p5 = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  p5 = iniciarResolucion(p5, { id: 'c5-1', ejercicioId: 'P34-C5', curso: '3eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:01:00.000Z' }).progreso;
  p5 = registrarEvaluacionPaso(p5, { resolucionId: 'c5-1', pasoOrden: 1, categoria: 'potencias_raices', acierto: true, timestamp: '2026-12-01T10:01:10.000Z' }).progreso;
  p5 = iniciarResolucion(p5, { id: 'c5-v1', ejercicioId: 'P34-C5', curso: '3eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:02:00.000Z' }).progreso;
  p5 = iniciarResolucion(p5, { id: 'c5-v2', ejercicioId: 'P34-C5', curso: '3eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:03:00.000Z' }).progreso;
  p5 = iniciarResolucion(p5, { id: 'c5-v3', ejercicioId: 'P34-C5', curso: '3eso', pasosEsperados: 1, iniciada_en: '2026-12-01T10:04:00.000Z' }).progreso;
  assert.equal(p5.rondas[0].resoluciones.length, 4);
  assert.equal(calcularEstadoEjercicio(p5, 'P34-C5').estado, 'correcto');
  assert.equal(calcularEstadoEjercicio(p5, 'P34-C5').total_resoluciones, 1);
  assert.equal(calcularResumenRonda(p5, RONDA_INICIAL_ID)?.resoluciones_totales, 1);
  assert.equal(calcularMetricasRonda(p5, RONDA_INICIAL_ID)?.ejercicios_correctos, 1);
});

test('P3.4 — Casos 6, 7, 8 y 9. Vacía en otra ronda, evaluación nueva tras vacía, corrección y exportación/importación', () => {
  // Caso 6: resolución vacía en una ronda distinta no contamina ninguna de las dos rondas.
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  p = iniciarResolucion(p, { id: 'r6-a', ejercicioId: 'P34-C6', curso: '1eso', pasosEsperados: 1, iniciada_en: '2026-12-01T09:01:00.000Z' }).progreso;
  p = registrarEvaluacionPaso(p, { resolucionId: 'r6-a', pasoOrden: 1, categoria: 'jerarquia', acierto: true, timestamp: '2026-12-01T09:01:10.000Z' }).progreso;
  p = agregarRonda(p, 'Ronda B', { id: 'ronda-b', creada_en: '2026-12-02T09:00:00.000Z' }).progreso;
  p = iniciarResolucion(p, { id: 'r6-bv', ejercicioId: 'P34-C6', curso: '1eso', pasosEsperados: 1, rondaId: 'ronda-b', iniciada_en: '2026-12-02T09:01:00.000Z' }).progreso;

  assert.equal(calcularEstadoEjercicio(p, 'P34-C6', RONDA_INICIAL_ID).estado, 'correcto');
  assert.equal(calcularEstadoEjercicio(p, 'P34-C6', 'ronda-b').estado, 'no_realizado');
  const comp6 = compararRondas(p, RONDA_INICIAL_ID, 'ronda-b')!;
  assert.equal(comp6.rondaA.ejercicios_correctos, 1);
  assert.equal(comp6.rondaB.ejercicios_iniciados, 0);
  assert.equal(comp6.rondaB.resoluciones_totales, 0);
  assert.equal(comp6.rondaB.ultima_actividad, '2026-12-02T09:00:00.000Z');
  assert.equal(calcularResumenRonda(p, 'ronda-b')?.resoluciones_totales, 0);

  // Caso 7: evaluación nueva después de una resolución vacía heredada (equivalente a App.tsx:handleEvaluar).
  p = iniciarResolucion(p, { id: 'r7-vacia', ejercicioId: 'P34-C7', curso: '1eso', pasosEsperados: 1, rondaId: 'ronda-b', iniciada_en: '2026-12-02T09:05:00.000Z' }).progreso;
  let destino = obtenerUltimaResolucionValidaEjercicio(p, 'P34-C7', 'ronda-b');
  assert.equal(destino, null); // no reutiliza r7-vacia
  const iniciada = iniciarResolucion(p, { id: 'r7-nueva', ejercicioId: 'P34-C7', curso: '1eso', pasosEsperados: 1, rondaId: 'ronda-b', iniciada_en: '2026-12-02T09:06:00.000Z' });
  p = iniciada.progreso;
  destino = iniciada.resolucion;
  p = registrarEvaluacionPaso(p, { resolucionId: destino.id, pasoOrden: 1, categoria: 'signos', acierto: false, timestamp: '2026-12-02T09:06:10.000Z' }).progreso;

  const vaciaOriginal = p.rondas[1].resoluciones.find((r) => r.id === 'r7-vacia')!;
  const nuevaReal = p.rondas[1].resoluciones.find((r) => r.id === 'r7-nueva')!;
  assert.equal(vaciaOriginal.evaluaciones.length, 0);
  assert.equal(nuevaReal.evaluaciones.length, 1);
  assert.equal(calcularEstadoEjercicio(p, 'P34-C7', 'ronda-b').estado, 'incorrecto');
  assert.equal(calcularEstadoEjercicio(p, 'P34-C7', 'ronda-b').total_resoluciones, 1);

  // Caso 8: corrección de un paso incorrecto a correcto en r7-nueva conserva el historial y actualiza métricas.
  p = registrarEvaluacionPaso(p, { resolucionId: 'r7-nueva', pasoOrden: 1, categoria: 'signos', acierto: true, timestamp: '2026-12-02T09:07:00.000Z' }).progreso;
  assert.equal(calcularEstadoEjercicio(p, 'P34-C7', 'ronda-b').estado, 'correcto');
  const metB = calcularMetricasRonda(p, 'ronda-b')!;
  assert.equal(metB.pasos_actuales_aciertos, 1);
  assert.equal(metB.pasos_actuales_fallos, 0);
  assert.equal(metB.porcentaje_actual_pasos, 100);
  assert.equal(metB.evaluaciones_pasos, 2);
  assert.equal(metB.fallos_pasos, 1);
  assert.equal(metB.correcciones_pasos, 1);

  // Caso 9: exportación e importación preservan íntegramente las resoluciones vacías heredadas y calculan estados correctos.
  const exported = JSON.stringify(exportarProgresoJSON(p));
  const storage = new MockStorage();
  const imp = importarProgresoJSON(exported, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    adapter: storage,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  const recargado = cargarProgresoV3(storage).progreso;
  assert.equal(recargado.rondas[1].resoluciones.length, 3); // r6-bv, r7-vacia, r7-nueva
  assert.equal(recargado.rondas[1].resoluciones.find((r) => r.id === 'r7-vacia')?.evaluaciones.length, 0);
  assert.equal(calcularEstadoEjercicio(recargado, 'P34-C6', RONDA_INICIAL_ID).estado, 'correcto');
  assert.equal(calcularEstadoEjercicio(recargado, 'P34-C6', 'ronda-b').estado, 'no_realizado');
  assert.equal(calcularEstadoEjercicio(recargado, 'P34-C7', 'ronda-b').estado, 'correcto');
  assert.equal(calcularResumenRonda(recargado, 'ronda-b')?.resoluciones_totales, 1);
});
