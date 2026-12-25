import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  adaptarEjercicioCombinado,
  generarPasoIdOperaciones,
} from '../src/adapters/operacionesCombinadas';
import {
  ALIAS_PASOS_LEGADOS_P11B,
  BANCO_OPERACIONES_SHA256,
  FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
  MANIFIESTO_PASOS_OPERACIONES,
  TOTAL_EJERCICIOS_MANIFIESTO_OPERACIONES,
  TOTAL_PASOS_MANIFIESTO_OPERACIONES,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
  calcularFirmaContenidoPasoOperaciones,
  esVersionBancoOriginalVerificada,
  resolverAliasPasoLegadoP11B,
  resolverPasoEstableParaEvaluacionHistorica,
  resolverPasoIdsEjercicio,
  validarManifiestoPasosOperaciones,
  type ManifiestoPasosOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import { EVALUADOR_AUTOEVALUACION_ID } from '../src/components/player/evaluators';
import type { EjercicioCombinado, EvaluacionPaso, PasoResolucion } from '../src/types/contract';
import {
  calcularFirmaIdsBanco,
  crearProgresoV3Vacio,
  exportarProgresoJSON,
  iniciarResolucion,
  obtenerClaveAgrupacionEvaluacion,
  obtenerHistorialPaso,
  obtenerHistorialPasoPorId,
  obtenerUltimasEvaluacionesPorClavePaso,
  registrarEvaluacionPaso,
  validarEstructuraProgresoV3,
} from '../src/utils/progressStorage';

const banco = obtenerBancoCompleto();
const sha256Actual = crypto.createHash('sha256').update(JSON.stringify(banco)).digest('hex');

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

function clonarEjercicio(ej: EjercicioCombinado): EjercicioCombinado {
  return JSON.parse(JSON.stringify(ej)) as EjercicioCombinado;
}

function clonarManifiesto(m: ManifiestoPasosOperaciones = MANIFIESTO_PASOS_OPERACIONES): ManifiestoPasosOperaciones {
  return JSON.parse(JSON.stringify(m)) as ManifiestoPasosOperaciones;
}

test('1. Cobertura exacta de los 1 422 pasos y 699 ejercicios en el manifiesto', () => {
  assert.equal(TOTAL_EJERCICIOS_MANIFIESTO_OPERACIONES, 699);
  assert.equal(TOTAL_PASOS_MANIFIESTO_OPERACIONES, 1422);
  assert.equal(Object.keys(MANIFIESTO_PASOS_OPERACIONES.porEjercicio).length, 699);
  assert.equal(Object.keys(ALIAS_PASOS_LEGADOS_P11B).length, 1422);
  assert.deepEqual(validarManifiestoPasosOperaciones(MANIFIESTO_PASOS_OPERACIONES), []);

  let total = 0;
  for (const ej of banco) {
    const ids = resolverPasoIdsEjercicio(ej);
    assert.equal(ids.length, ej.pasos.length);
    total += ids.length;
  }
  assert.equal(total, 1422);
  assert.equal(
    calcularFirmaContenidoBancoOperaciones(banco),
    FIRMA_CONTENIDO_BANCO_OPERACIONES_V1
  );
});

test('2. Unicidad global de todos los identificadores e independencia de pasoOrden', () => {
  const todos = new Set<string>();
  for (const ej of banco) {
    const act = adaptarEjercicioCombinado(ej);
    for (const paso of act.pasos) {
      assert.ok(paso.id.trim().length > 0);
      assert.equal(/:p\d+$/.test(paso.id), false, `El ID no debe depender del orden: ${paso.id}`);
      assert.equal(todos.has(paso.id), false, `ID duplicado: ${paso.id}`);
      todos.add(paso.id);
    }
  }
  assert.equal(todos.size, 1422);
});

test('3. Reordenación de ejercicios de 2, 3 y 4 pasos: cada paso conserva su identidad', () => {
  for (const longitud of [2, 3, 4]) {
    const ej = banco.find((e) => e.pasos.length === longitud);
    assert.ok(ej, `Se esperaba un ejercicio de ${longitud} pasos`);

    const original = adaptarEjercicioCombinado(ej);
    const idPorRegla = new Map(original.pasos.map((p) => [p.titulo, p.id]));

    const reordenadoEj = clonarEjercicio(ej);
    // Permutación no trivial: invertir completamente el orden y renumerar orden 1..N
    reordenadoEj.pasos = [...reordenadoEj.pasos]
      .reverse()
      .map((p, idx) => ({ ...p, orden: idx + 1 }));

    const reordenadoAct = adaptarEjercicioCombinado(reordenadoEj);
    assert.equal(reordenadoAct.pasos.length, longitud);
    for (const paso of reordenadoAct.pasos) {
      assert.equal(
        paso.id,
        idPorRegla.get(paso.titulo),
        `En ejercicio ${ej.id} (${longitud} pasos), el paso "${paso.titulo}" cambió de identidad al reordenarse`
      );
    }

    // La huella estructural del ejercicio SÍ cambia al reordenar (a diferencia de firma_ids)
    assert.notEqual(
      calcularFirmaContenidoEjercicioOperaciones(reordenadoEj),
      calcularFirmaContenidoEjercicioOperaciones(ej)
    );
  }
});

test('4. Inserción de un paso intermedio: los pasos existentes conservan sus identificadores', () => {
  const ej = banco.find((e) => e.pasos.length === 2);
  assert.ok(ej);
  const original = adaptarEjercicioCombinado(ej);

  const nuevoPaso: PasoResolucion = {
    orden: 2,
    expresion_latex: '\\text{paso intermedio de prueba}',
    expresion_texto: 'paso intermedio de prueba',
    regla: 'Paso intermedio insertado (prueba)',
    nivel: 'parentesis',
    por_que: 'Aclaración intermedia.',
    por_que_no: 'No omitir la comprobación.',
    categoria_error: 'jerarquia',
  };
  const ejConInsercion = clonarEjercicio(ej);
  ejConInsercion.pasos = [
    { ...ejConInsercion.pasos[0], orden: 1 },
    nuevoPaso,
    { ...ejConInsercion.pasos[1], orden: 3 },
  ];

  // Sin registrar el paso nuevo en el manifiesto debe rechazarse de forma controlada
  assert.throws(() => adaptarEjercicioCombinado(ejConInsercion), /sin correspondencia/);

  // Al registrar explícitamente un ID nuevo en un manifiesto clonado, los existentes se preservan
  const manifiestoActualizado = clonarManifiesto();
  const nuevoPasoId = `op:${ej.id}:s-nuevo-intermedio`;
  const entradas = [...manifiestoActualizado.porEjercicio[ej.id]];
  entradas.push({
    pasoId: nuevoPasoId,
    firmaContenido: calcularFirmaContenidoPasoOperaciones(nuevoPaso),
    aliasLegadoP11B: `${ej.id}:p2-nuevo`,
    ordenOriginal: 2,
  });
  (manifiestoActualizado.porEjercicio as Record<string, typeof entradas>)[ej.id] = entradas;

  assert.deepEqual(validarManifiestoPasosOperaciones(manifiestoActualizado), []);
  const adaptada = adaptarEjercicioCombinado(ejConInsercion, {
    manifiesto: manifiestoActualizado,
  });
  assert.equal(adaptada.pasos[0].id, original.pasos[0].id);
  assert.equal(adaptada.pasos[1].id, nuevoPasoId);
  assert.equal(adaptada.pasos[2].id, original.pasos[1].id);
});

test('5. Eliminación de un paso: los restantes conservan sus identificadores y el retirado no puede reutilizarse', () => {
  const ej = banco.find((e) => e.pasos.length === 3);
  assert.ok(ej);
  const original = adaptarEjercicioCombinado(ej);
  const idEliminado = original.pasos[0].id;

  const ejReducido = clonarEjercicio(ej);
  ejReducido.pasos = ejReducido.pasos.slice(1).map((p, idx) => ({ ...p, orden: idx + 1 }));

  const adaptada = adaptarEjercicioCombinado(ejReducido);
  assert.equal(adaptada.pasos[0].id, original.pasos[1].id);
  assert.equal(adaptada.pasos[1].id, original.pasos[2].id);

  // Si un manifiesto retira un ID y otro paso intenta reutilizarlo, debe rechazarse
  const manifiestoConRetiro = clonarManifiesto();
  (manifiestoConRetiro.idsRetirados as string[]).push(idEliminado);
  assert.ok(
    validarManifiestoPasosOperaciones(manifiestoConRetiro).some((e) => e.includes('retirado'))
  );
  assert.throws(
    () => adaptarEjercicioCombinado(ejReducido, { manifiesto: manifiestoConRetiro }),
    /retirado/
  );
});

test('6. Modificación editorial controlada: mantiene el identificador mediante actualización explícita del manifiesto', () => {
  const ej = clonarEjercicio(banco[0]);
  const original = adaptarEjercicioCombinado(ej);
  const idOriginal = original.pasos[0].id;

  ej.pasos[0].por_que = `${ej.pasos[0].por_que} (redacción revisada)`;

  // Sin actualizar el manifiesto debe detectarse la pérdida de correspondencia
  assert.throws(() => adaptarEjercicioCombinado(ej), /sin correspondencia/);

  // Actualizando explícitamente la firma en el manifiesto se conserva el mismo pasoId
  const manifiestoEditado = clonarManifiesto();
  const entradas = manifiestoEditado.porEjercicio[ej.id].map((ent, idx) =>
    idx === 0
      ? { ...ent, firmaContenido: calcularFirmaContenidoPasoOperaciones(ej.pasos[0]) }
      : ent
  );
  (manifiestoEditado.porEjercicio as Record<string, typeof entradas>)[ej.id] = entradas;

  const adaptada = adaptarEjercicioCombinado(ej, { manifiesto: manifiestoEditado });
  assert.equal(adaptada.pasos[0].id, idOriginal);
});

test('7. Detección de firmas ambiguas y rechazo seguro', () => {
  const ejDuplicado = clonarEjercicio(banco.find((e) => e.pasos.length >= 2) ?? banco[0]);
  ejDuplicado.pasos[1] = { ...ejDuplicado.pasos[0], orden: 2 };
  assert.throws(() => adaptarEjercicioCombinado(ejDuplicado), /ambiguos/i);

  const manifiestoAmbiguo = clonarManifiesto();
  const lista = [...manifiestoAmbiguo.porEjercicio[banco[0].id]];
  lista[1] = { ...lista[1], firmaContenido: lista[0].firmaContenido };
  (manifiestoAmbiguo.porEjercicio as Record<string, typeof lista>)[banco[0].id] = lista;
  assert.ok(
    validarManifiestoPasosOperaciones(manifiestoAmbiguo).some((e) => e.includes('ambigua'))
  );
  assert.throws(
    () => adaptarEjercicioCombinado(banco[0], { manifiesto: manifiestoAmbiguo }),
    /ambigua/i
  );
});

test('8. Rechazo de ejercicios y pasos sin correspondencia en el manifiesto', () => {
  const ejInexistente = clonarEjercicio(banco[0]);
  ejInexistente.id = 'NO-EXISTE-999';
  assert.throws(() => adaptarEjercicioCombinado(ejInexistente), /sin entradas en el manifiesto/);

  const ejAlterado = clonarEjercicio(banco[0]);
  ejAlterado.pasos[0].regla = 'Regla totalmente nueva no registrada';
  assert.throws(() => adaptarEjercicioCombinado(ejAlterado), /sin correspondencia/);
});

test('9. Resolución correcta de alias P11-B únicamente con versión de banco verificada', () => {
  const ej = banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const alias = generarPasoIdOperaciones(ej.id, 1);

  const sinVerificar = resolverAliasPasoLegadoP11B(alias);
  assert.equal(sinVerificar.resuelto, false);
  assert.equal(sinVerificar.motivo, 'version_banco_no_verificada');

  const conSha = resolverAliasPasoLegadoP11B(alias, { sha256Banco: sha256Actual });
  assert.equal(conSha.resuelto, true);
  assert.equal(conSha.pasoId, act.pasos[0].id);

  const conFirmaBanco = resolverAliasPasoLegadoP11B(alias, {
    firmaContenidoBanco: calcularFirmaContenidoBancoOperaciones(banco),
  });
  assert.equal(conFirmaBanco.resuelto, true);
  assert.equal(conFirmaBanco.pasoId, act.pasos[0].id);

  const conFirmaEj = resolverAliasPasoLegadoP11B(alias, {
    ejercicioId: ej.id,
    firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ej),
  });
  assert.equal(conFirmaEj.resuelto, true);
  assert.equal(conFirmaEj.pasoId, act.pasos[0].id);
});

test('10. Compatibilidad con registros anteriores a P11-B sin pasoId', () => {
  const ej = banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const evHistorica: Pick<EvaluacionPaso, 'ejercicioId' | 'pasoOrden' | 'pasoId'> = {
    ejercicioId: ej.id,
    pasoOrden: 1,
  };

  // Sin verificación de versión: permanece histórico por orden sin inventar pasoId
  const sinVerif = resolverPasoEstableParaEvaluacionHistorica(evHistorica);
  assert.equal(sinVerif.estado, 'historico_orden_sin_verificar');
  assert.equal(sinVerif.pasoId, null);
  assert.equal(sinVerif.claveAgrupacion, 'orden:1');

  // Con versión verificada del ejercicio original: se resuelve al pasoId estable sin mutar el registro
  const verif = resolverPasoEstableParaEvaluacionHistorica(evHistorica, {
    ejercicioId: ej.id,
    firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ej),
  });
  assert.equal(verif.estado, 'historico_orden_resuelto');
  assert.equal(verif.pasoId, act.pasos[0].id);
  assert.equal('pasoId' in evHistorica, false);
});

test('11. Historial y estado vinculados al identificador estable después de una reordenación', () => {
  const ej = banco.find((e) => e.pasos.length === 2);
  assert.ok(ej);
  const original = adaptarEjercicioCombinado(ej);
  const pasoA = original.pasos[0].id;
  const pasoB = original.pasos[1].id;

  // Simulamos: pasoA falló cuando estaba en orden 1; después se reordena a orden 2 y se corrige con el mismo pasoA
  // mientras que pasoB pasa a orden 1 y también se evalúa como correcto.
  const base = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const ini = iniciarResolucion(base, {
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: 2,
    rondaId: base.ronda_activa_id,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  });
  const e1 = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:02:00.000Z',
    pasoId: pasoA,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const e2 = registrarEvaluacionPaso(e1.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:03:00.000Z',
    pasoId: pasoA,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const e3 = registrarEvaluacionPaso(e2.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:04:00.000Z',
    pasoId: pasoB,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });

  const res = e3.progreso.rondas[0].resoluciones[0];
  const ultimasPorClave = obtenerUltimasEvaluacionesPorClavePaso(res);
  assert.equal(ultimasPorClave.size, 2);
  assert.equal(ultimasPorClave.get(`id:${pasoA}`)?.acierto, true);
  assert.equal(ultimasPorClave.get(`id:${pasoB}`)?.acierto, true);
  assert.equal(e3.estadoResolucion, 'correcto');

  const histA = obtenerHistorialPasoPorId(res, pasoA);
  assert.equal(histA.length, 2);
  assert.equal(histA[0].acierto, false);
  assert.equal(histA[1].acierto, true);

  // Al consultar pasoB en orden 1, NUNCA debe mezclarse la evaluación antigua de pasoA (que también tuvo pasoOrden 1)
  const histB = obtenerHistorialPaso(res, 1, { pasoId: pasoB, permitirFallbackOrden: false });
  assert.equal(histB.length, 1);
  assert.equal(histB[0].pasoId, pasoB);
  assert.equal(obtenerClaveAgrupacionEvaluacion(histA[0]), `id:${pasoA}`);
});

test('12. No atribución de históricos cuando solo existe banco_ref.firma_ids o la versión ha cambiado', () => {
  const ej = banco.find((e) => e.pasos.length >= 2) ?? banco[0];
  const ejReordenado = clonarEjercicio(ej);
  ejReordenado.pasos = [...ejReordenado.pasos]
    .reverse()
    .map((p, idx) => ({ ...p, orden: idx + 1 }));

  // firma_ids es IDÉNTICA aunque se hayan reordenado los pasos -> demuestra que firma_ids NO basta
  const firmaIdsOriginal = calcularFirmaIdsBanco(banco.map((e) => e.id));
  const bancoReordenado = banco.map((e) => (e.id === ej.id ? ejReordenado : e));
  const firmaIdsReordenado = calcularFirmaIdsBanco(bancoReordenado.map((e) => e.id));
  assert.equal(firmaIdsOriginal.firma_ids, firmaIdsReordenado.firma_ids);

  // Por tanto, pasar únicamente firma_ids NO verifica la versión original
  assert.equal(
    esVersionBancoOriginalVerificada({
      firmaContenidoBanco: firmaIdsOriginal.firma_ids,
    }),
    false
  );
  assert.equal(
    esVersionBancoOriginalVerificada({
      ejercicioId: ej.id,
      firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ejReordenado),
    }),
    false
  );

  const alias = generarPasoIdOperaciones(ej.id, 1);
  const resAlias = resolverAliasPasoLegadoP11B(alias, {
    ejercicioId: ej.id,
    firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ejReordenado),
  });
  assert.equal(resAlias.resuelto, false);
  assert.equal(resAlias.motivo, 'version_banco_no_verificada');

  const resHist = resolverPasoEstableParaEvaluacionHistorica(
    { ejercicioId: ej.id, pasoOrden: 1 },
    {
      ejercicioId: ej.id,
      firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ejReordenado),
    }
  );
  assert.equal(resHist.estado, 'historico_orden_sin_verificar');
  assert.equal(resHist.pasoId, null);
});

test('13. Exportación e importación sin pérdida de identificadores estables ni mutación de alias/históricos', () => {
  const ej = banco.find((e) => e.pasos.length >= 2) ?? banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const base = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const ini = iniciarResolucion(base, {
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: 2,
    rondaId: base.ronda_activa_id,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  });
  const evEstable = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:02:00.000Z',
    pasoId: act.pasos[0].id,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const evAlias = registrarEvaluacionPaso(evEstable.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:03:00.000Z',
    pasoId: generarPasoIdOperaciones(ej.id, 2),
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });

  const exportado = exportarProgresoJSON(evAlias.progreso, {
    idsBanco: banco.map((e) => e.id),
    exportado_en: '2026-12-01T10:05:00.000Z',
  });
  const reimportado = JSON.parse(JSON.stringify(exportado));
  assert.deepEqual(validarEstructuraProgresoV3(reimportado.progreso).errores, []);
  const evals = reimportado.progreso.rondas[0].resoluciones[0].evaluaciones;
  assert.equal(evals[0].pasoId, act.pasos[0].id);
  assert.equal(evals[1].pasoId, generarPasoIdOperaciones(ej.id, 2));
});

test('14. No mutación de registros históricos y App.tsx ya no reconstruye pasoId con generarPasoIdOperaciones', () => {
  const ej = banco[0];
  const registroLegado: EvaluacionPaso = {
    id: 'ev-legado-1',
    resolucionId: 'res-1',
    ejercicioId: ej.id,
    curso: ej.curso,
    pasoOrden: 1,
    categoria: ej.categoria_principal,
    acierto: true,
    timestamp: '2026-11-01T10:00:00.000Z',
    rondaId: 'ronda-1',
  };
  const snapshotAntes = JSON.stringify(registroLegado);
  resolverPasoEstableParaEvaluacionHistorica(registroLegado, { sha256Banco: sha256Actual });
  assert.equal(JSON.stringify(registroLegado), snapshotAntes);

  const srcApp = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const srcLab = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
    'utf8'
  );
  assert.equal(srcApp.includes('generarPasoIdOperaciones'), false);
  assert.equal(srcLab.includes('generarPasoIdOperaciones'), false);
  assert.equal(srcApp.includes('onEvaluarActividad={handleEvaluarActividad}'), true);
  assert.equal(srcLab.includes('onEvaluarActividad={handleEvaluar}'), true);
  assert.equal(srcApp.includes('pasoId: resultado.pasoId'), true);
});

test('15. Preservación exacta del banco y su hash SHA-256 original', () => {
  assert.equal(banco.length, 699);
  assert.equal(new Set(banco.map((e) => e.id)).size, 699);
  assert.equal(
    banco.reduce((acc, e) => acc + e.pasos.length, 0),
    1422
  );
  assert.equal(sha256Actual, BANCO_OPERACIONES_SHA256);
  assert.equal(sha256Actual, 'd10c3d935c13941f2d8ae140721256a1fd84974dbef9f24b68b85cee538bd7b2');
});

console.log(`\nRESUMEN P11-B.2: ${aprobados}/${ejecutados} pruebas superadas.`);
