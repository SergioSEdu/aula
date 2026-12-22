import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type CategoriaErrorId,
  type CursoESO,
  type SesionMapaCalor,
} from '../src/types/contract';
import {
  PROGRESO_STORAGE_KEY,
  RONDA_INICIAL_ID,
  agregarRonda,
  calcularEstadoEjercicio,
  calcularEstadoResolucion,
  calcularMetricasRonda,
  cargarProgresoV3,
  compararRondas,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  guardarProgresoV3,
  iniciarResolucion,
  obtenerHistorialPaso,
  obtenerUltimaActividadRonda,
  obtenerUltimaResolucionEjercicio,
  registrarEvaluacionPaso,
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

test('1. Creación de la ronda inicial sin duplicados en cargas repetidas', () => {
  const storage = new MockStorage();
  const c1 = cargarProgresoV3(storage, { ahora: '2026-12-01T10:00:00.000Z' });
  assert.equal(c1.progreso.rondas.length, 1);
  assert.equal(c1.progreso.rondas[0].id, RONDA_INICIAL_ID);
  assert.equal(c1.progreso.ronda_activa_id, RONDA_INICIAL_ID);

  // Persistir y volver a cargar varias veces: nunca crea rondas extra.
  guardarProgresoV3(c1.progreso, storage);
  const c2 = cargarProgresoV3(storage);
  const c3 = cargarProgresoV3(storage);
  assert.equal(c2.progreso.rondas.length, 1);
  assert.equal(c3.progreso.rondas.length, 1);
  assert.equal(c3.progreso.rondas[0].id, RONDA_INICIAL_ID);
});

test('2 y 3. Creación de varias rondas independientes y persistencia de la ronda activa', () => {
  const storage = new MockStorage();
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const r2 = agregarRonda(p, 'Repaso parcial', {
    id: 'ronda-2',
    creada_en: '2026-12-02T10:00:00.000Z',
  });
  p = r2.progreso;
  const r3 = agregarRonda(p, 'Examen final', {
    id: 'ronda-3',
    creada_en: '2026-12-03T10:00:00.000Z',
    activar: false,
  });
  p = r3.progreso;

  assert.equal(p.rondas.length, 3);
  assert.equal(p.ronda_activa_id, 'ronda-2');

  // Seleccionar ronda-3 y persistir.
  p = seleccionarRondaActiva(p, 'ronda-3', '2026-12-03T11:00:00.000Z');
  assert.equal(guardarProgresoV3(p, storage).ok, true);

  // Recargar: se conserva exactamente la ronda activa y las 3 rondas.
  const recargado = cargarProgresoV3(storage).progreso;
  assert.equal(recargado.rondas.length, 3);
  assert.equal(recargado.ronda_activa_id, 'ronda-3');
  assert.throws(() => seleccionarRondaActiva(recargado, 'inexistente'));
});

test('4, 5 y 6. Resolución vinculada a su ronda, cambio sin alterar datos y repetición en otra ronda', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });

  // Resolución en ronda inicial: incorrecto.
  const ini1 = iniciarResolucion(p, {
    id: 'res-a1',
    ejercicioId: '1ESO-002',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  });
  p = ini1.progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a1',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:01:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a1',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:01:20.000Z',
  }).progreso;

  // Crear segunda ronda y resolver el mismo ejercicio correctamente.
  const creada = agregarRonda(p, 'Segunda vuelta', {
    id: 'ronda-segunda',
    creada_en: '2026-12-05T10:00:00.000Z',
  });
  p = creada.progreso;
  assert.equal(calcularEstadoEjercicio(p, '1ESO-002').estado, 'no_realizado');
  assert.equal(obtenerUltimaResolucionEjercicio(p, '1ESO-002'), null);

  const ini2 = iniciarResolucion(p, {
    id: 'res-b1',
    ejercicioId: '1ESO-002',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-05T10:05:00.000Z',
  });
  p = ini2.progreso;
  assert.equal(ini2.resolucion.rondaId, 'ronda-segunda');

  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-b1',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-05T10:05:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-b1',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-05T10:05:20.000Z',
  }).progreso;

  // Verificar independencia absoluta entre rondas.
  assert.equal(calcularEstadoEjercicio(p, '1ESO-002', RONDA_INICIAL_ID).estado, 'incorrecto');
  assert.equal(calcularEstadoEjercicio(p, '1ESO-002', 'ronda-segunda').estado, 'correcto');

  // Volver a la ronda inicial no altera nada de ninguna de las dos.
  p = seleccionarRondaActiva(p, RONDA_INICIAL_ID);
  assert.equal(calcularEstadoEjercicio(p, '1ESO-002').estado, 'incorrecto');
  assert.equal(p.rondas[0].resoluciones.length, 1);
  assert.equal(p.rondas[1].resoluciones.length, 1);
  assert.equal(obtenerUltimaActividadRonda(p.rondas[0]), '2026-12-01T10:01:20.000Z');
  assert.equal(obtenerUltimaActividadRonda(p.rondas[1]), '2026-12-05T10:05:20.000Z');
});

test('7, 8 y 13. Caso multipaso obligatorio con 4 categorías y corrección de radicales conservando fallo', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-10T09:00:00.000Z' });
  const ini = iniciarResolucion(p, {
    id: 'res-4pasos',
    ejercicioId: '4B-010',
    curso: '4eso_b',
    pasosEsperados: 4,
    iniciada_en: '2026-12-10T09:00:00.000Z',
  });
  p = ini.progreso;

  const pasos: Array<{ orden: number; cat: CategoriaErrorId; ok: boolean; ts: string }> = [
    { orden: 1, cat: 'fracciones_mcm', ok: true, ts: '2026-12-10T09:01:00.000Z' },
    { orden: 2, cat: 'notacion_radicales_log', ok: false, ts: '2026-12-10T09:02:00.000Z' },
    { orden: 3, cat: 'jerarquia', ok: true, ts: '2026-12-10T09:03:00.000Z' },
    { orden: 4, cat: 'potencias_raices', ok: true, ts: '2026-12-10T09:04:00.000Z' },
  ];

  for (const paso of pasos) {
    const r = registrarEvaluacionPaso(p, {
      resolucionId: 'res-4pasos',
      pasoOrden: paso.orden,
      categoria: paso.cat,
      acierto: paso.ok,
      timestamp: paso.ts,
    });
    p = r.progreso;
    if (paso.orden < 4) {
      assert.equal(r.estadoResolucion, 'en_curso');
    } else {
      assert.equal(r.estadoResolucion, 'incorrecto');
    }
  }

  // Verificar que existen 4 categorías distintas registradas y 1 sola resolución.
  const mAntes = calcularMetricasRonda(p, p.ronda_activa_id)!;
  assert.equal(mAntes.resoluciones_totales, 1);
  assert.equal(mAntes.evaluaciones_pasos, 4);
  assert.equal(mAntes.ejercicios_incorrectos, 1);
  assert.equal(mAntes.por_categoria.fracciones_mcm.aciertos, 1);
  assert.equal(mAntes.por_categoria.notacion_radicales_log.fallos, 1);
  assert.equal(mAntes.por_categoria.jerarquia.aciertos, 1);
  assert.equal(mAntes.por_categoria.potencias_raices.aciertos, 1);

  // Corregir el paso de radicales (paso 2) dentro de la misma resolución.
  const corr = registrarEvaluacionPaso(p, {
    resolucionId: 'res-4pasos',
    pasoOrden: 2,
    categoria: 'notacion_radicales_log',
    acierto: true,
    timestamp: '2026-12-10T09:05:00.000Z',
  });
  p = corr.progreso;

  assert.equal(corr.estadoResolucion, 'correcto');
  assert.equal(p.rondas[0].resoluciones.length, 1); // No creó una resolución nueva

  const historialPaso2 = obtenerHistorialPaso(p.rondas[0].resoluciones[0], 2);
  assert.equal(historialPaso2.length, 2);
  assert.equal(historialPaso2[0].acierto, false); // Fallo previo conservado
  assert.equal(historialPaso2[1].acierto, true); // Última evaluación correcta

  const mDespues = calcularMetricasRonda(p, p.ronda_activa_id)!;
  assert.equal(mDespues.ejercicios_iniciados, 1);
  assert.equal(mDespues.ejercicios_correctos, 1);
  assert.equal(mDespues.ejercicios_incorrectos, 0);
  assert.equal(mDespues.evaluaciones_pasos, 5); // 4 iniciales + 1 corrección
  assert.equal(mDespues.por_categoria.notacion_radicales_log.fallos, 1);
  assert.equal(mDespues.por_categoria.notacion_radicales_log.aciertos, 1);
});

test('9, 10, 11 y 12. Estados derivados y resultado general basado en la resolución más reciente', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-10T10:00:00.000Z' });
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'no_realizado');

  // Primera resolución: correcto.
  p = iniciarResolucion(p, {
    id: 'r1',
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-10T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r1',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-10T10:00:10.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'en_curso');
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r1',
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-10T10:00:20.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'correcto');

  // Segunda resolución más reciente del mismo ejercicio: vacía mantiene 'correcto' de r1.
  p = iniciarResolucion(p, {
    id: 'r2',
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-10T10:05:00.000Z',
  }).progreso;
  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[1]), 'no_realizado');
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'correcto');

  // Primera evaluación real en r2 -> ahora sí pasa a 'en_curso'.
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r2',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: false,
    timestamp: '2026-12-10T10:05:10.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'en_curso');
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'r2',
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-10T10:05:20.000Z',
  }).progreso;

  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[0]), 'correcto');
  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[1]), 'incorrecto');
  assert.equal(calcularEstadoEjercicio(p, '2ESO-001').estado, 'incorrecto');
});

test('14 y 15. Comparación de dos rondas con denominadores distintos y porcentajes exactos', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });

  const añadirEjercicio = (
    rondaId: string,
    ejId: string,
    curso: CursoESO,
    resultados: Array<{ cat: CategoriaErrorId; ok: boolean }>,
    pasosEsperados = resultados.length
  ) => {
    const ini = iniciarResolucion(p, {
      ejercicioId: ejId,
      curso,
      rondaId,
      pasosEsperados,
      iniciada_en: '2026-12-01T11:00:00.000Z',
    });
    p = ini.progreso;
    resultados.forEach((item, idx) => {
      p = registrarEvaluacionPaso(p, {
        resolucionId: ini.resolucion.id,
        pasoOrden: idx + 1,
        categoria: item.cat,
        acierto: item.ok,
        timestamp: new Date(Date.parse('2026-12-01T11:00:00.000Z') + idx * 1000).toISOString(),
      }).progreso;
    });
  };

  // Ronda A: 2 completados (1 correcto, 1 incorrecto => 50 %), 1 en curso.
  añadirEjercicio(RONDA_INICIAL_ID, 'E1', '1eso', [
    { cat: 'jerarquia', ok: true },
    { cat: 'signos', ok: true },
  ]);
  añadirEjercicio(RONDA_INICIAL_ID, 'E2', '1eso', [
    { cat: 'jerarquia', ok: true },
    { cat: 'signos', ok: false },
  ]);
  añadirEjercicio(
    RONDA_INICIAL_ID,
    'E3',
    '1eso',
    [{ cat: 'fracciones_mcm', ok: true }],
    2
  );

  // Ronda B: 4 completados (3 correctos, 1 incorrecto => 75 %).
  p = agregarRonda(p, 'Ronda B', { id: 'ronda-b' }).progreso;
  añadirEjercicio('ronda-b', 'E1', '1eso', [{ cat: 'jerarquia', ok: true }]);
  añadirEjercicio('ronda-b', 'E2', '1eso', [{ cat: 'signos', ok: true }]);
  añadirEjercicio('ronda-b', 'E3', '1eso', [{ cat: 'fracciones_mcm', ok: true }]);
  añadirEjercicio('ronda-b', 'E4', '1eso', [{ cat: 'signos', ok: false }]);

  const comp = compararRondas(p, RONDA_INICIAL_ID, 'ronda-b')!;
  assert.ok(comp);
  assert.equal(comp.denominadores_distintos, true);
  assert.equal(comp.rondaA.ejercicios_iniciados, 3);
  assert.equal(comp.rondaA.ejercicios_completados, 2);
  assert.equal(comp.rondaA.ejercicios_en_curso, 1);
  assert.equal(comp.rondaA.porcentaje_exito_completados, 50); // 1/2
  assert.equal(comp.rondaA.evaluaciones_pasos, 5);

  assert.equal(comp.rondaB.ejercicios_iniciados, 4);
  assert.equal(comp.rondaB.ejercicios_completados, 4);
  assert.equal(comp.rondaB.ejercicios_en_curso, 0);
  assert.equal(comp.rondaB.porcentaje_exito_completados, 75); // 3/4
  assert.equal(comp.rondaB.evaluaciones_pasos, 4);

  assert.equal(comp.delta_porcentaje_exito, 25); // 75 - 50
  assert.equal(comp.delta_evaluaciones_pasos, -1); // 4 - 5

  // Categoría signos: A = 1/2 (50 %), B = 1/2 (50 %), delta = 0.
  const catSignos = comp.por_categoria.find((c) => c.categoria === 'signos')!;
  assert.equal(catSignos.porcentaje_a, 50);
  assert.equal(catSignos.porcentaje_b, 50);
  assert.equal(catSignos.delta_porcentaje, 0);
});

test('16 y 17. Rondas vacías, datos históricos v2 sin contaminar y persistencia tras recarga', () => {
  const storage = new MockStorage();
  const matriz = crearMatrizVacia();
  matriz.jerarquia['1eso'].aciertos = 8;
  matriz.jerarquia['1eso'].fallos = 2;

  const v2: SesionMapaCalor = {
    version: '2.0.0',
    actualizado_en: '2026-11-01T10:00:00.000Z',
    total_respuestas: 10,
    total_aciertos: 8,
    matriz,
    ultimos_registros: [
      {
        ejercicioId: '1ESO-HIST',
        curso: '1eso',
        pasoOrden: 1,
        acierto: true,
        categoria: 'jerarquia',
        timestamp: '2026-11-01T10:00:00.000Z',
      },
    ],
  };

  storage.setItem(PROGRESO_STORAGE_KEY, JSON.stringify(v2));
  const carga = cargarProgresoV3(storage);
  assert.equal(carga.migrado, true);

  // Los datos históricos v2 no deben aparecer como ejercicios iniciados ni como porcentaje de ronda.
  const mIni = calcularMetricasRonda(carga.progreso, RONDA_INICIAL_ID)!;
  assert.equal(mIni.ejercicios_iniciados, 0);
  assert.equal(mIni.porcentaje_exito_completados, null);
  assert.equal(mIni.evaluaciones_pasos, 0);
  assert.equal(mIni.evaluaciones_historicas_count, 1);
  assert.equal(mIni.tiene_legado_agregado, true);
  assert.equal(mIni.legado_respuestas, 10);

  // Crear ronda nueva vacía y recargar: los históricos permanecen separados en ronda-inicial.
  const conNueva = agregarRonda(carga.progreso, 'Etapa limpia', { id: 'etapa-limpia' }).progreso;
  guardarProgresoV3(conNueva, storage);

  const recargado = cargarProgresoV3(storage).progreso;
  assert.equal(recargado.ronda_activa_id, 'etapa-limpia');

  const mLimpia = calcularMetricasRonda(recargado, 'etapa-limpia')!;
  assert.equal(mLimpia.ejercicios_iniciados, 0);
  assert.equal(mLimpia.evaluaciones_historicas_count, 0);
  assert.equal(mLimpia.tiene_legado_agregado, false);
  assert.equal(mLimpia.porcentaje_exito_completados, null);
});
