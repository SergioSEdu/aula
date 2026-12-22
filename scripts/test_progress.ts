import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIAS_ERROR,
  CURSOS_IDS,
  type CategoriaErrorId,
  type CursoESO,
  type RegistroAutoevaluacion,
  type SesionMapaCalor,
} from '../src/types/contract';
import {
  EXPORTACION_TIPO,
  PRIVACIDAD_PROGRESO,
  PROGRESO_SCHEMA_VERSION,
  PROGRESO_STORAGE_KEY,
  agregarRonda,
  calcularEstadoEjercicio,
  calcularEstadoResolucion,
  calcularFirmaIdsBanco,
  calcularMatrizYTotales,
  calcularResumenRonda,
  cargarProgresoV3,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  exportarProgresoCSV,
  exportarProgresoJSON,
  guardarProgresoV3,
  importarProgresoJSON,
  iniciarResolucion,
  migrarV2AV3,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  type StorageAdapter,
} from '../src/utils/progressStorage';

class MockStorage implements StorageAdapter {
  public data = new Map<string, string>();
  public throwOnSet: Error | null = null;

  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw this.throwOnSet;
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function crearSesionV2ConRegistros(
  cantidadRegistros: number,
  totalForzado?: number
): SesionMapaCalor {
  const matriz = crearMatrizVacia();
  const registros: RegistroAutoevaluacion[] = [];
  const baseMs = Date.parse('2026-10-01T10:00:00.000Z');
  let aciertos = 0;

  for (let i = 0; i < cantidadRegistros; i++) {
    const curso: CursoESO = CURSOS_IDS[i % CURSOS_IDS.length];
    const categoria: CategoriaErrorId = CATEGORIAS_ERROR[i % CATEGORIAS_ERROR.length].id;
    const acierto = i % 3 !== 0;
    if (acierto) {
      matriz[categoria][curso].aciertos += 1;
      aciertos += 1;
    } else {
      matriz[categoria][curso].fallos += 1;
    }
    registros.push({
      ejercicioId: `EJ-${String(i + 1).padStart(3, '0')}`,
      curso,
      pasoOrden: (i % 4) + 1,
      acierto,
      categoria,
      timestamp: new Date(baseMs + i * 1000).toISOString(),
    });
  }

  // Simular respuestas anteriores truncadas por v2.0.0 si totalForzado > cantidadRegistros.
  const extra = totalForzado && totalForzado > cantidadRegistros ? totalForzado - cantidadRegistros : 0;
  for (let j = 0; j < extra; j++) {
    const ac = j % 2 === 0;
    if (ac) {
      matriz.jerarquia['1eso'].aciertos += 1;
      aciertos += 1;
    } else {
      matriz.jerarquia['1eso'].fallos += 1;
    }
  }

  return {
    version: '2.0.0',
    actualizado_en: new Date(baseMs + cantidadRegistros * 1000).toISOString(),
    total_respuestas: cantidadRegistros + extra,
    total_aciertos: aciertos,
    matriz,
    ultimos_registros: registros.reverse(), // v2 guarda primero los más recientes
  };
}

test('1. Migración v2.0.0 con 0 registros', () => {
  const v2 = crearSesionV2ConRegistros(0);
  const res = migrarV2AV3(v2, { ahora: '2026-12-01T00:00:00.000Z' });
  assert.equal(res.ok, true);
  assert.ok(res.progreso);
  assert.equal(res.progreso.version, PROGRESO_SCHEMA_VERSION);
  assert.equal(res.progreso.rondas.length, 1);
  assert.equal(res.progreso.rondas[0].evaluaciones_historicas.length, 0);
  assert.equal(res.progreso.rondas[0].resoluciones.length, 0);
  assert.equal(res.progreso.rondas[0].legado_v2_agregado, undefined);
  const tot = calcularMatrizYTotales(res.progreso);
  assert.equal(tot.total_respuestas, 0);
  assert.equal(tot.total_aciertos, 0);
});

test('2. Migración v2.0.0 con 15 registros sin fabricar resoluciones', () => {
  const v2 = crearSesionV2ConRegistros(15);
  const res = migrarV2AV3(v2, { ahora: '2026-12-01T00:00:00.000Z' });
  assert.equal(res.ok, true);
  const p = res.progreso!;
  const ronda = p.rondas[0];
  assert.equal(ronda.resoluciones.length, 0);
  assert.equal(ronda.evaluaciones_historicas.length, 15);
  assert.ok(ronda.evaluaciones_historicas.every((e) => e.resolucionId === null));
  assert.equal(ronda.legado_v2_agregado?.total_respuestas, 15);
  assert.equal(ronda.legado_v2_agregado?.registros_migrados_con_detalle, 15);
  assert.equal(ronda.legado_v2_agregado?.total_respuestas_sin_detalle, 0);
  const tot = calcularMatrizYTotales(p);
  assert.equal(tot.total_respuestas, v2.total_respuestas);
  assert.equal(tot.total_aciertos, v2.total_aciertos);
});

test('3. Migración v2.0.0 con 60 registros completos', () => {
  const v2 = crearSesionV2ConRegistros(60);
  const res = migrarV2AV3(v2);
  assert.equal(res.ok, true);
  const p = res.progreso!;
  assert.equal(p.rondas[0].evaluaciones_historicas.length, 60);
  assert.equal(p.rondas[0].legado_v2_agregado?.total_respuestas_sin_detalle, 0);
  const tot = calcularMatrizYTotales(p);
  assert.equal(tot.total_respuestas, 60);
  assert.equal(tot.total_aciertos, v2.total_aciertos);
});

test('4. Migración v2.0.0 con >60 respuestas preserva contadores agregados y los etiqueta claramente', () => {
  const v2 = crearSesionV2ConRegistros(60, 95);
  const res = migrarV2AV3(v2);
  assert.equal(res.ok, true);
  const p = res.progreso!;
  const leg = p.rondas[0].legado_v2_agregado!;
  assert.equal(p.rondas[0].evaluaciones_historicas.length, 60);
  assert.equal(leg.total_respuestas, 95);
  assert.equal(leg.total_aciertos, v2.total_aciertos);
  assert.equal(leg.registros_migrados_con_detalle, 60);
  assert.equal(leg.total_respuestas_sin_detalle, 35);
  assert.match(leg.etiqueta, /no constituyen historial individual completo/i);

  const tot = calcularMatrizYTotales(p);
  assert.equal(tot.total_respuestas, 95);
  assert.equal(tot.total_aciertos, v2.total_aciertos);
});

test('5. Migración idempotente: no duplica registros ni altera contadores al repetirse', () => {
  const v2 = crearSesionV2ConRegistros(15, 25);
  const primera = migrarV2AV3(v2, { ahora: '2026-12-01T00:00:00.000Z' });
  assert.equal(primera.ok, true);
  const segunda = migrarV2AV3(primera.progreso!, { ahora: '2026-12-02T00:00:00.000Z' });
  assert.equal(segunda.ok, true);
  assert.deepEqual(segunda.progreso, primera.progreso);

  // Almacenamiento con clave exacta v2 -> se migra una sola vez y recarga igual.
  const storage = new MockStorage();
  storage.setItem(PROGRESO_STORAGE_KEY, JSON.stringify(v2));
  const carga1 = cargarProgresoV3(storage, { ahora: '2026-12-01T00:00:00.000Z' });
  assert.equal(carga1.migrado, true);
  const carga2 = cargarProgresoV3(storage, { ahora: '2026-12-02T00:00:00.000Z' });
  assert.equal(carga2.migrado, false);
  assert.equal(carga2.origenVersion, '3.0.0');
  assert.deepEqual(carga2.progreso, carga1.progreso);
});

test('6. Si el almacenamiento está corrupto, se conserva intacto sin sobrescribirlo', () => {
  const storage = new MockStorage();
  const rawCorrupto = '{invalid-json';
  storage.setItem(PROGRESO_STORAGE_KEY, rawCorrupto);
  const carga = cargarProgresoV3(storage);
  assert.ok(carga.error);
  assert.equal(carga.rawPreservado, rawCorrupto);
  assert.equal(storage.getItem(PROGRESO_STORAGE_KEY), rawCorrupto);
});

test('7. Sin truncamiento a 60 registros en evaluaciones v3', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T08:00:00.000Z' });
  const ini = iniciarResolucion(p, {
    ejercicioId: 'EJ-LARGO',
    curso: '2eso',
    pasosEsperados: 75,
    iniciada_en: '2026-12-01T08:00:00.000Z',
  });
  p = ini.progreso;
  for (let i = 1; i <= 75; i++) {
    const r = registrarEvaluacionPaso(p, {
      resolucionId: ini.resolucion.id,
      pasoOrden: i,
      categoria: 'jerarquia',
      acierto: true,
      timestamp: new Date(Date.parse('2026-12-01T08:00:00.000Z') + i * 1000).toISOString(),
    });
    p = r.progreso;
  }
  const proy = proyectarASesionV2(p);
  assert.equal(proy.ultimos_registros.length, 75);
  assert.equal(proy.total_respuestas, 75);
  assert.equal(calcularEstadoEjercicio(p, 'EJ-LARGO').estado, 'correcto');
});

test('8. Caso obligatorio: 4 pasos con categorías mixtas y corrección posterior conservando el fallo previo', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  const ini = iniciarResolucion(p, {
    ejercicioId: '4B-007',
    curso: '4eso_b',
    pasosEsperados: 4,
    iniciada_en: '2026-12-01T09:00:00.000Z',
  });
  p = ini.progreso;
  const resId = ini.resolucion.id;

  // Paso 1: fracciones_mcm -> correcto (en_curso)
  let r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-01T09:01:00.000Z',
  });
  p = r.progreso;
  assert.equal(r.estadoResolucion, 'en_curso');

  // Paso 2: potencias_raices -> fallo (en_curso)
  r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 2,
    categoria: 'potencias_raices',
    acierto: false,
    timestamp: '2026-12-01T09:02:00.000Z',
  });
  p = r.progreso;
  assert.equal(r.estadoResolucion, 'en_curso');

  // Paso 3: jerarquia -> correcto (en_curso)
  r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 3,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T09:03:00.000Z',
  });
  p = r.progreso;
  assert.equal(r.estadoResolucion, 'en_curso');

  // Paso 4: notacion_radicales_log -> fallo (ahora completado => incorrecto)
  r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 4,
    categoria: 'notacion_radicales_log',
    acierto: false,
    timestamp: '2026-12-01T09:04:00.000Z',
  });
  p = r.progreso;
  assert.equal(r.estadoResolucion, 'incorrecto');

  // Verificar 4 evaluaciones distintas con sus categorías propias y 1 sola resolución.
  const ronda = p.rondas[0];
  assert.equal(ronda.resoluciones.length, 1);
  assert.equal(ronda.resoluciones[0].evaluaciones.length, 4);
  assert.deepEqual(
    ronda.resoluciones[0].evaluaciones.map((e) => e.categoria),
    ['fracciones_mcm', 'potencias_raices', 'jerarquia', 'notacion_radicales_log']
  );

  // Corrección del paso 2 dentro de la misma resolución (no crea nueva resolución).
  r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 2,
    categoria: 'potencias_raices',
    acierto: true,
    timestamp: '2026-12-01T09:05:00.000Z',
  });
  p = r.progreso;
  assert.equal(p.rondas[0].resoluciones.length, 1);
  assert.equal(p.rondas[0].resoluciones[0].evaluaciones.length, 5);
  // Aún queda el paso 4 fallado => sigue siendo 'incorrecto'.
  assert.equal(r.estadoResolucion, 'incorrecto');

  // Corrección del paso 4 dentro de la misma resolución => pasa a 'correcto', conservando ambos fallos previos.
  r = registrarEvaluacionPaso(p, {
    resolucionId: resId,
    pasoOrden: 4,
    categoria: 'notacion_radicales_log',
    acierto: true,
    timestamp: '2026-12-01T09:06:00.000Z',
  });
  p = r.progreso;
  assert.equal(p.rondas[0].resoluciones.length, 1);
  assert.equal(p.rondas[0].resoluciones[0].evaluaciones.length, 6);
  assert.equal(r.estadoResolucion, 'correcto');

  const resumen = calcularEstadoEjercicio(p, '4B-007');
  assert.equal(resumen.estado, 'correcto');
  assert.equal(resumen.pasos_evaluados, 4);
  assert.equal(resumen.pasos_correctos, 4);
  assert.equal(resumen.pasos_incorrectos, 0);

  // Los fallos previos siguen contabilizados en la matriz histórica.
  const { matriz, total_respuestas, total_aciertos } = calcularMatrizYTotales(p);
  assert.equal(total_respuestas, 6);
  assert.equal(total_aciertos, 4);
  assert.equal(matriz.potencias_raices['4eso_b'].fallos, 1);
  assert.equal(matriz.potencias_raices['4eso_b'].aciertos, 1);
  assert.equal(matriz.notacion_radicales_log['4eso_b'].fallos, 1);
  assert.equal(matriz.notacion_radicales_log['4eso_b'].aciertos, 1);
});

test('9. Dos resoluciones independientes del mismo ejercicio conservan ambas y reflejan la más reciente', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').estado, 'no_realizado');

  // Primera resolución: incorrecto
  const r1 = iniciarResolucion(p, {
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  });
  p = r1.progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: r1.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:00:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: r1.resolucion.id,
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T10:00:20.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').estado, 'incorrecto');

  // Segunda resolución independiente: vacía (no iniciada todavía) no oculta el resultado previo
  const r2 = iniciarResolucion(p, {
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:05:00.000Z',
  });
  p = r2.progreso;
  assert.equal(calcularEstadoResolucion(r2.resolucion), 'no_realizado');
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').estado, 'incorrecto');
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').total_resoluciones, 1);

  // Al registrar la primera evaluación real pasa a 'en_curso' y cuenta como segunda resolución.
  p = registrarEvaluacionPaso(p, {
    resolucionId: r2.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:05:10.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').estado, 'en_curso');
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').total_resoluciones, 2);

  p = registrarEvaluacionPaso(p, {
    resolucionId: r2.resolucion.id,
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:05:20.000Z',
  }).progreso;

  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[0]), 'incorrecto');
  assert.equal(calcularEstadoResolucion(p.rondas[0].resoluciones[1]), 'correcto');
  assert.equal(calcularEstadoEjercicio(p, '1ESO-001').estado, 'correcto');
  assert.equal(calcularResumenRonda(p, p.ronda_activa_id)?.ejercicios_correctos, 1);
  assert.equal(calcularResumenRonda(p, p.ronda_activa_id)?.resoluciones_totales, 2);
});

test('10. Exportación JSON y reimportación íntegra en almacenamiento vacío', () => {
  const bancoIds = ['P6-001', '1ESO-001', '4B-007'];
  let p = crearProgresoV3Vacio({
    ahora: '2026-12-01T11:00:00.000Z',
    banco_ref: calcularFirmaIdsBanco(bancoIds),
  });
  const r2 = agregarRonda(p, 'Repaso examen', {
    creada_en: '2026-12-02T11:00:00.000Z',
    cerrarAnterior: true,
  });
  p = r2.progreso;
  const ini = iniciarResolucion(p, {
    ejercicioId: 'P6-001',
    curso: 'primaria6',
    pasosEsperados: 2,
    iniciada_en: '2026-12-02T11:01:00.000Z',
  });
  p = ini.progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-02T11:01:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'lectura_copiado',
    acierto: true,
    timestamp: '2026-12-02T11:01:20.000Z',
  }).progreso;

  const exported = exportarProgresoJSON(p, { idsBanco: bancoIds });
  assert.equal(exported.tipo, EXPORTACION_TIPO);
  assert.equal(exported.version, PROGRESO_SCHEMA_VERSION);
  assert.equal(exported.privacidad, PRIVACIDAD_PROGRESO);
  assert.equal(exported.resumen.total_rondas, 2);
  assert.equal(exported.resumen.total_resoluciones, 1);
  assert.equal(exported.resumen.total_evaluaciones_detalladas, 2);
  assert.ok(exported.banco_ref?.firma_ids.startsWith('fnv1a-'));

  const storageVacio = new MockStorage();
  const actualVacio = cargarProgresoV3(storageVacio).progreso;
  const imp = importarProgresoJSON(JSON.stringify(exported), actualVacio, {
    modo: 'sustituir',
    idsBancoActual: bancoIds,
    adapter: storageVacio,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.estado, 'valida');
  assert.equal(imp.idsEjerciciosAusentes.length, 0);

  const recargado = cargarProgresoV3(storageVacio).progreso;
  assert.equal(recargado.rondas.length, 2);
  assert.equal(calcularEstadoEjercicio(recargado, 'P6-001').estado, 'correcto');
});

test('11. Importación repetida en modo combinar no duplica datos ni legado v2', () => {
  const v2 = crearSesionV2ConRegistros(10, 15);
  const migrado = migrarV2AV3(v2).progreso!;
  const ini = iniciarResolucion(migrado, {
    ejercicioId: '1ESO-005',
    curso: '1eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-03T10:00:00.000Z',
  });
  const conEval = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-03T10:00:10.000Z',
  }).progreso;

  const json = JSON.stringify(exportarProgresoJSON(conEval));
  const imp1 = importarProgresoJSON(json, conEval, { modo: 'combinar' });
  assert.equal(imp1.ok, true);
  assert.equal(imp1.estadisticas?.rondasAnadidas, 0);
  assert.equal(imp1.estadisticas?.resolucionesAnadidas, 0);
  assert.equal(imp1.estadisticas?.evaluacionesAnadidas, 0);
  assert.equal(imp1.estadisticas?.duplicadosOmitidos, 11);

  const totAntes = calcularMatrizYTotales(conEval);
  const totDespues = calcularMatrizYTotales(imp1.progreso!);
  assert.deepEqual(totDespues, totAntes);
});

test('12. Rechazo de JSON corrupto y versión incompatible', () => {
  const actual = crearProgresoV3Vacio();

  const corrupto = importarProgresoJSON('{no-valido', actual, { modo: 'combinar' });
  assert.equal(corrupto.ok, false);
  assert.equal(corrupto.estado, 'corrupta');

  const incompatible = importarProgresoJSON(
    JSON.stringify({ tipo: EXPORTACION_TIPO, version: '9.9.9', progreso: {} }),
    actual,
    { modo: 'combinar' }
  );
  assert.equal(incompatible.ok, false);
  assert.equal(incompatible.estado, 'incompatible');

  // Contenido HTML/script en una cadena se trata como texto inerte y no rompe validación ni se ejecuta.
  const conScript = exportarProgresoJSON(
    agregarRonda(actual, '<script>alert(1)</script>').progreso
  );
  const impScript = importarProgresoJSON(JSON.stringify(conScript), actual, { modo: 'combinar' });
  assert.equal(impScript.ok, true);
  assert.equal(impScript.progreso?.rondas[1].nombre, '<script>alert(1)</script>');
});

test('13. Protección contra sobrescritura no autorizada en modo sustituir', () => {
  let actual = crearProgresoV3Vacio();
  const ini = iniciarResolucion(actual, {
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 1,
  });
  actual = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
  }).progreso;

  const entrante = JSON.stringify(exportarProgresoJSON(crearProgresoV3Vacio()));
  const bloqueado = importarProgresoJSON(entrante, actual, { modo: 'sustituir' });
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.requiereConfirmacion, true);

  const autorizado = importarProgresoJSON(entrante, actual, {
    modo: 'sustituir',
    autorizado: true,
  });
  assert.equal(autorizado.ok, true);
  assert.equal(autorizado.progreso?.rondas[0].resoluciones.length, 0);
});

test('14. IDs ausentes del banco se marcan sin perder el historial', () => {
  let p = crearProgresoV3Vacio();
  const ini = iniciarResolucion(p, {
    ejercicioId: 'ELIMINADO-999',
    curso: '3eso',
    pasosEsperados: 1,
  });
  p = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'potencias_raices',
    acierto: false,
  }).progreso;

  const json = JSON.stringify(exportarProgresoJSON(p));
  const imp = importarProgresoJSON(json, crearProgresoV3Vacio(), {
    modo: 'combinar',
    idsBancoActual: ['P6-001', '1ESO-001'],
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.estado, 'valida_con_ids_ausentes');
  assert.deepEqual(imp.idsEjerciciosAusentes, ['ELIMINADO-999']);
  assert.equal(calcularEstadoEjercicio(imp.progreso!, 'ELIMINADO-999').estado, 'incorrecto');
});

test('15. Exportación CSV de solo lectura con cabecera exacta y escape seguro', () => {
  let p = crearProgresoV3Vacio({ ahora: '2026-12-01T12:00:00.000Z' });
  const r2 = agregarRonda(p, '=Ronda, "especial"', {
    creada_en: '2026-12-01T12:05:00.000Z',
  });
  p = r2.progreso;
  const ini = iniciarResolucion(p, {
    id: 'res-csv-1',
    ejercicioId: '4A-002',
    curso: '4eso_a',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T12:06:00.000Z',
  });
  p = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'lectura_copiado',
    acierto: false,
    timestamp: '2026-12-01T12:06:10.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T12:06:20.000Z',
  }).progreso;

  const csv = exportarProgresoCSV(p);
  const lineas = csv.split('\n');
  assert.equal(lineas[0], 'ronda,resolucion,ejercicio,curso,paso,categoria,resultado,fecha');
  assert.equal(lineas.length, 3);
  assert.match(lineas[1], /^"'=Ronda, ""especial""",res-csv-1,4A-002,4eso_a,1,lectura_copiado,incorrecto,2026-12-01T12:06:10\.000Z$/);
  assert.match(lineas[2], /,res-csv-1,4A-002,4eso_a,2,jerarquia,correcto,2026-12-01T12:06:20\.000Z$/);
});

test('16. Manejo explícito de QuotaExceededError sin pérdida silenciosa', () => {
  const storage = new MockStorage();
  const quotaErr = new Error('Storage quota exceeded');
  quotaErr.name = 'QuotaExceededError';
  storage.throwOnSet = quotaErr;

  const res = guardarProgresoV3(crearProgresoV3Vacio(), storage);
  assert.equal(res.ok, false);
  assert.equal(res.code, 'quota_exceeded');
  assert.match(res.error ?? '', /espacio suficiente/i);
});
