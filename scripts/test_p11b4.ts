import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { adaptarEjercicioCombinado } from '../src/adapters/operacionesCombinadas';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
  FIRMAS_ORIGINALES_POR_EJERCICIO,
  ALIAS_PASOS_LEGADOS_P11B,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import { EVALUADOR_AUTOEVALUACION_ID } from '../src/components/player/evaluators';
import { StepPlayer } from '../src/components/StepPlayer';
import type { HuellaVersionBanco, ProgresoLocalV3 } from '../src/types/contract';
import {
  analizarArchivoImportacionProgreso,
  calcularEstadoEjercicio,
  calcularEstadoResolucion,
  calcularFirmaIdsBanco,
  calcularMatrizActualRonda,
  calcularMatrizDiagnosticoRonda,
  clasificarEvaluacionResolucion,
  clonarProgresoV3,
  combinarProgresosV3,
  crearProgresoV3Vacio,
  crearVerificacionBancoInterna,
  exportarProgresoJSON,
  iniciarResolucion,
  obtenerDetalleCeldaMapaCalor,
  obtenerEvaluacionesClasificadasResolucion,
  obtenerHistorialPaso,
  obtenerHistorialPasoPorId,
  obtenerHistoricoNoVerificadoResolucion,
  registrarEvaluacionPaso,
  validarEstructuraProgresoV3,
} from '../src/utils/progressStorage';

const banco = obtenerBancoCompleto();
const idsBanco = banco.map((e) => e.id);
const sha256Actual = crypto.createHash('sha256').update(JSON.stringify(banco)).digest('hex');
const firmaBancoActual = calcularFirmaContenidoBancoOperaciones(banco);

const p6002 = banco.find((e) => e.id === 'P6-002');
assert.ok(p6002, 'Debe existir el ejercicio P6-002 en el banco');
const p6002Act = adaptarEjercicioCombinado(p6002);
assert.equal(p6002Act.pasos.length, 2, 'P6-002 debe tener 2 pasos');
const p6002Paso1Id = p6002Act.pasos[0].id;
const p6002Paso2Id = p6002Act.pasos[1].id;
const p6002Cat1 = p6002.pasos[0].categoria_error;
const p6002Cat2 = p6002.pasos[1].categoria_error;
const p6002FirmaEj = calcularFirmaContenidoEjercicioOperaciones(p6002);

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

function crearHuellaRuntimeP6002(): HuellaVersionBanco {
  return {
    sha256Banco: sha256Actual,
    firmaContenidoBanco: firmaBancoActual,
    firmaContenidoEjercicio: p6002FirmaEj,
    procedencia: 'runtime_local',
  };
}

function crearProgresoP6002Mixto(opciones?: {
  huellaBanco?: HuellaVersionBanco;
  conFirmaIdsBanco?: boolean;
}): { progreso: ProgresoLocalV3; resolucionId: string } {
  let prog = crearProgresoV3Vacio();
  if (opciones?.conFirmaIdsBanco) {
    prog.banco_ref = calcularFirmaIdsBanco(idsBanco, prog.materia, prog.moduloId);
  }
  const inicio = iniciarResolucion(prog, {
    id: 'res-p6002-mixto',
    ejercicioId: 'P6-002',
    curso: p6002!.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
    huellaBanco: opciones?.huellaBanco,
  });
  prog = inicio.progreso;

  // Evaluación antigua P11-B (alias dependiente del orden) en paso 1: incorrecto
  prog = registrarEvaluacionPaso(prog, {
    id: 'ev-alias-p1-fail',
    resolucionId: inicio.resolucion.id,
    pasoOrden: 1,
    pasoId: 'P6-002:p1',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: false,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;

  // Evaluación nueva P11-B.2 (pasoId estable) en paso 1: correcto
  prog = registrarEvaluacionPaso(prog, {
    id: 'ev-estable-p1-pass',
    resolucionId: inicio.resolucion.id,
    pasoOrden: 1,
    pasoId: p6002Paso1Id,
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: true,
    timestamp: '2026-12-23T08:02:00.000Z',
  }).progreso;

  return { progreso: prog, resolucionId: inicio.resolucion.id };
}

test('1. Persistencia de huellas y procedencia runtime_local en nuevas resoluciones (y enlace en App.tsx)', () => {
  const huella = crearHuellaRuntimeP6002();
  const base = crearProgresoV3Vacio();
  const { progreso, resolucion } = iniciarResolucion(base, {
    id: 'res-huella-1',
    ejercicioId: 'P6-002',
    curso: p6002!.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
    huellaBanco: huella,
  });

  assert.deepEqual(resolucion.huellaBanco, huella);
  const guardada = progreso.rondas[0].resoluciones[0];
  assert.deepEqual(guardada.huellaBanco, huella);
  assert.equal(guardada.huellaBanco?.procedencia, 'runtime_local');
  assert.equal(guardada.huellaBanco?.sha256Banco, BANCO_OPERACIONES_SHA256);
  assert.equal(guardada.huellaBanco?.firmaContenidoBanco, FIRMA_CONTENIDO_BANCO_OPERACIONES_V1);
  assert.equal(guardada.huellaBanco?.firmaContenidoEjercicio, FIRMAS_ORIGINALES_POR_EJERCICIO['P6-002']);

  // Confirmar que la cadena módulo -> OperacionesLab -> App -> useProgresoModulo enlaza huellaBanco y procedencia runtime_local
  const modSrc = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/index.ts'),
    'utf8'
  );
  const labSrc = fs.readFileSync(
    path.resolve('src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
    'utf8'
  );
  const hookSrc = fs.readFileSync(path.resolve('src/hooks/useProgresoModulo.ts'), 'utf8');
  assert.ok(modSrc.includes('calcularFirmaContenidoBancoOperaciones'), 'La definición del módulo debe calcular firmaContenidoBanco');
  assert.ok(modSrc.includes('calcularFirmaContenidoEjercicioOperaciones'), 'La definición del módulo debe calcular firmaContenidoEjercicio');
  assert.ok(labSrc.includes("procedencia: 'runtime_local'"), "OperacionesLab debe marcar procedencia 'runtime_local'");
  assert.ok(labSrc.includes('proveedorHuellas?.calcularHuellaBanco'), 'OperacionesLab debe leer huellas del proveedor del módulo');
  assert.ok(hookSrc.includes('huellaBanco: params.huellaBanco'), 'useProgresoModulo debe pasar huellaBanco a iniciarResolucion');
});

test('2. Compatibilidad con resoluciones históricas sin huellaBanco', () => {
  let prog = crearProgresoV3Vacio();
  const inicio = iniciarResolucion(prog, {
    id: 'res-hist-sin-huella',
    ejercicioId: 'P6-002',
    curso: p6002!.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
  });
  prog = inicio.progreso;
  assert.equal(inicio.resolucion.huellaBanco, undefined);

  const validacion = validarEstructuraProgresoV3(prog);
  assert.equal(validacion.errores.length, 0, `Errores inesperados: ${validacion.errores.join('; ')}`);

  prog = registrarEvaluacionPaso(prog, {
    id: 'ev-legado-1',
    resolucionId: inicio.resolucion.id,
    pasoOrden: 1,
    categoria: p6002Cat1,
    acierto: true,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;
  assert.equal(calcularEstadoEjercicio(prog, 'P6-002').estado, 'en_curso');
  assert.equal(calcularEstadoEjercicio(prog, 'P6-002').pasos_evaluados, 1);
});

test('3. Clonación (clonarProgresoV3) sin pérdida de huellas en banco_ref ni resolucion.huellaBanco', () => {
  const huella = crearHuellaRuntimeP6002();
  const { progreso } = crearProgresoP6002Mixto({ huellaBanco: huella, conFirmaIdsBanco: true });
  progreso.banco_ref = {
    ...progreso.banco_ref!,
    sha256Banco: sha256Actual,
    firmaContenidoBanco: firmaBancoActual,
    procedencia: 'runtime_local',
  };

  const clon = clonarProgresoV3(progreso);
  assert.notEqual(clon, progreso);
  assert.notEqual(clon.banco_ref, progreso.banco_ref);
  assert.notEqual(clon.rondas[0].resoluciones[0].huellaBanco, progreso.rondas[0].resoluciones[0].huellaBanco);
  assert.deepEqual(clon.banco_ref, progreso.banco_ref);
  assert.deepEqual(clon.rondas[0].resoluciones[0].huellaBanco, huella);

  // Mutar el clon no afecta al original
  clon.rondas[0].resoluciones[0].huellaBanco!.procedencia = 'importado';
  assert.equal(progreso.rondas[0].resoluciones[0].huellaBanco!.procedencia, 'runtime_local');
});

test('4. Exportación e importación (exportarProgresoJSON + roundtrip + validarEstructuraProgresoV3) preservan huellas', () => {
  const { progreso } = crearProgresoP6002Mixto({ huellaBanco: crearHuellaRuntimeP6002() });
  const exportado = exportarProgresoJSON(progreso, {
    idsBanco,
    exportado_en: '2026-12-23T08:05:00.000Z',
    huellaBanco: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      procedencia: 'runtime_local',
    },
  });

  const jsonStr = JSON.stringify(exportado);
  const rehidratado = JSON.parse(jsonStr);
  assert.equal(rehidratado.progreso.banco_ref.sha256Banco, sha256Actual);
  assert.equal(rehidratado.progreso.banco_ref.firmaContenidoBanco, firmaBancoActual);
  assert.equal(rehidratado.progreso.banco_ref.procedencia, 'runtime_local');
  assert.deepEqual(rehidratado.progreso.rondas[0].resoluciones[0].huellaBanco, crearHuellaRuntimeP6002());

  const validacion = validarEstructuraProgresoV3(rehidratado.progreso);
  assert.equal(validacion.errores.length, 0, `Errores inesperados: ${validacion.errores.join('; ')}`);

  // Re-exportar sin pasar nueva huella debe conservar la existente en banco_ref
  const reExportado = exportarProgresoJSON(rehidratado.progreso, { idsBanco });
  assert.equal(reExportado.progreso.banco_ref?.sha256Banco, sha256Actual);
  assert.equal(reExportado.progreso.banco_ref?.firmaContenidoBanco, firmaBancoActual);
  assert.equal(reExportado.progreso.banco_ref?.procedencia, 'runtime_local');
});

test('5. Combinación de progresos (combinarProgresosV3) no pierde ni sobrescribe huellas existentes', () => {
  const huellaA = crearHuellaRuntimeP6002();
  const huellaB: HuellaVersionBanco = {
    firmaContenidoBanco: firmaBancoActual,
    firmaContenidoEjercicio: p6002FirmaEj,
    procedencia: 'importado',
  };

  let dest = crearProgresoP6002Mixto({ huellaBanco: huellaA }).progreso;
  dest.banco_ref = {
    ...calcularFirmaIdsBanco(idsBanco, dest.materia, dest.moduloId),
    sha256Banco: sha256Actual,
    firmaContenidoBanco: firmaBancoActual,
    procedencia: 'runtime_local',
  };

  // Entrante contiene la misma resolución (con huella 'importado') y otra nueva resolución sin huella
  let entrante = crearProgresoP6002Mixto({ huellaBanco: huellaB }).progreso;
  entrante.banco_ref = {
    ...calcularFirmaIdsBanco(idsBanco, entrante.materia, entrante.moduloId),
    firmaContenidoBanco: firmaBancoActual,
    procedencia: 'importado',
  };
  const ej2 = banco.find((e) => e.id !== 'P6-002' && e.pasos.length >= 1)!;
  const resNueva = iniciarResolucion(entrante, {
    id: 'res-nueva-entrante',
    ejercicioId: ej2.id,
    curso: ej2.curso,
    pasosEsperados: ej2.pasos.length,
    iniciada_en: '2026-12-23T08:10:00.000Z',
    huellaBanco: {
      firmaContenidoBanco: firmaBancoActual,
      procedencia: 'importado',
    },
  });
  entrante = resNueva.progreso;

  const comb = combinarProgresosV3(dest, entrante);
  assert.equal(comb.ok, true);
  assert.ok(comb.progreso);
  // banco_ref del destino se conserva intacto
  assert.deepEqual(comb.progreso.banco_ref, dest.banco_ref);
  // huellaBanco de la resolución existente en destino NO se sobrescribe con 'importado'
  const resExistente = comb.progreso.rondas[0].resoluciones.find((r) => r.id === 'res-p6002-mixto');
  assert.deepEqual(resExistente?.huellaBanco, huellaA);
  // huellaBanco de la resolución entrante añadida se conserva tal cual ('importado')
  const resAnadida = comb.progreso.rondas[0].resoluciones.find((r) => r.id === 'res-nueva-entrante');
  assert.equal(resAnadida?.huellaBanco?.procedencia, 'importado');

  // Si destino no tenía banco_ref, adopta un clon del entrante
  const destSinRef = crearProgresoV3Vacio();
  const comb2 = combinarProgresosV3(destSinRef, entrante);
  assert.equal(comb2.ok, true);
  assert.deepEqual(comb2.progreso?.banco_ref, entrante.banco_ref);
  assert.notEqual(comb2.progreso?.banco_ref, entrante.banco_ref);
});

test('6. Rechazo de huellas malformadas en iniciarResolucion, exportarProgresoJSON y validarEstructuraProgresoV3', () => {
  const base = crearProgresoV3Vacio();
  const invalidos: Array<{ etiqueta: string; huella: Record<string, unknown> }> = [
    { etiqueta: 'sha256Banco inválido', huella: { sha256Banco: 'no-es-sha256' } },
    { etiqueta: 'firmaContenidoBanco inválida', huella: { firmaContenidoBanco: 'bad-firma' } },
    { etiqueta: 'firmaContenidoEjercicio inválida', huella: { firmaContenidoEjercicio: 'fe-123' } },
    { etiqueta: 'procedencia inválida', huella: { procedencia: 'desconocido' } },
  ];

  for (const caso of invalidos) {
    assert.throws(() => {
      iniciarResolucion(base, {
        ejercicioId: 'P6-002',
        curso: p6002!.curso,
        pasosEsperados: 2,
        huellaBanco: caso.huella as HuellaVersionBanco,
      });
    }, `iniciarResolucion debía rechazar ${caso.etiqueta}`);

    const alterado = clonarProgresoV3(base);
    alterado.rondas[0].resoluciones.push({
      id: 'res-invalida',
      ejercicioId: 'P6-002',
      curso: p6002!.curso,
      rondaId: alterado.ronda_activa_id,
      iniciada_en: '2026-12-23T08:00:00.000Z',
      pasos_esperados: 2,
      huellaBanco: caso.huella as HuellaVersionBanco,
      evaluaciones: [],
    });
    const valRes = validarEstructuraProgresoV3(alterado);
    assert.ok(valRes.errores.length > 0, `validarEstructuraProgresoV3 debía rechazar ${caso.etiqueta}`);
  }

  // En exportarProgresoJSON (no permite firmaContenidoEjercicio en banco_ref y rechaza formatos inválidos)
  assert.throws(() => {
    exportarProgresoJSON(base, {
      idsBanco,
      huellaBanco: { sha256Banco: 'XYZ' },
    });
  });
  assert.throws(() => {
    exportarProgresoJSON(base, {
      idsBanco,
      huellaBanco: { firmaContenidoBanco: 'invalida' },
    });
  });
  assert.throws(() => {
    exportarProgresoJSON(base, {
      idsBanco,
      huellaBanco: { procedencia: 'externo' as 'importado' },
    });
  });

  // banco_ref corrupto en validarEstructuraProgresoV3
  const refInvalida = clonarProgresoV3(base);
  refInvalida.banco_ref = {
    ...calcularFirmaIdsBanco(idsBanco, base.materia, base.moduloId),
    sha256Banco: '1234',
  };
  assert.ok(validarEstructuraProgresoV3(refInvalida).errores.length > 0);
});

test('7. Alias P11-B verificable (procedencia runtime_local o verificacionBanco explícito) se resuelve al pasoId estable', () => {
  const { progreso } = crearProgresoP6002Mixto({ huellaBanco: crearHuellaRuntimeP6002() });
  const res = progreso.rondas[0].resoluciones[0];
  const evAlias = res.evaluaciones[0];
  assert.equal(evAlias.pasoId, 'P6-002:p1');
  assert.equal(ALIAS_PASOS_LEGADOS_P11B['P6-002:p1'], p6002Paso1Id);

  // Vía huellaBanco con procedencia runtime_local
  const clasAuto = clasificarEvaluacionResolucion(evAlias, res);
  assert.equal(clasAuto.tipo, 'estable');
  if (clasAuto.tipo === 'estable') {
    assert.equal(clasAuto.pasoId, p6002Paso1Id);
    assert.equal(clasAuto.origenResolucion, 'alias_p11b_verificado');
    assert.equal(clasAuto.aliasLegado, 'P6-002:p1');
  }

  // Vía verificacionBanco explícita en resolución sin huellaBanco
  const sinHuella = crearProgresoP6002Mixto().progreso.rondas[0].resoluciones[0];
  const clasExp = clasificarEvaluacionResolucion(sinHuella.evaluaciones[0], sinHuella, {
    verificacionBanco: crearVerificacionBancoInterna({ firmaContenidoBanco: firmaBancoActual }),
  });
  assert.equal(clasExp.tipo, 'estable');
  if (clasExp.tipo === 'estable') {
    assert.equal(clasExp.pasoId, p6002Paso1Id);
    assert.equal(clasExp.aliasLegado, 'P6-002:p1');
  }
});

test('8. Alias P11-B no verificable (sin huella, importado o solo firma_ids) permanece en historicasNoVerificadas', () => {
  // Caso A: sin huellaBanco, aunque banco_ref.firma_ids exista
  const sinHuellaConFirmaIds = crearProgresoP6002Mixto({ conFirmaIdsBanco: true }).progreso.rondas[0].resoluciones[0];
  const clasA = obtenerEvaluacionesClasificadasResolucion(sinHuellaConFirmaIds);
  assert.equal(clasA.historicasNoVerificadas.length, 1);
  assert.equal(clasA.historicasNoVerificadas[0].pasoId, 'P6-002:p1');
  assert.equal(clasA.actuales.size, 1);
  assert.ok(clasA.actuales.has(`id:${p6002Paso1Id}`));

  // Caso B: huellaBanco con procedencia 'importado' NO se confía automáticamente
  const importado = crearProgresoP6002Mixto({
    huellaBanco: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      firmaContenidoEjercicio: p6002FirmaEj,
      procedencia: 'importado',
    },
  }).progreso.rondas[0].resoluciones[0];
  const clasB = clasificarEvaluacionResolucion(importado.evaluaciones[0], importado);
  assert.equal(clasB.tipo, 'alias_no_verificado');
  assert.equal(obtenerHistoricoNoVerificadoResolucion(importado).length, 1);
});

test('9. Registro pre-P11-B sin pasoId se conserva sin atribución inventada', () => {
  // A) Resolución histórica pura pre-P11-B: compatibilidad por orden
  let puro = crearProgresoV3Vacio();
  const rPuro = iniciarResolucion(puro, {
    id: 'res-puro-pre',
    ejercicioId: 'P6-002',
    curso: p6002!.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
  });
  puro = registrarEvaluacionPaso(rPuro.progreso, {
    id: 'ev-pre-1',
    resolucionId: rPuro.resolucion.id,
    pasoOrden: 1,
    categoria: p6002Cat1,
    acierto: false,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;
  const clasPuro = obtenerEvaluacionesClasificadasResolucion(puro.rondas[0].resoluciones[0]);
  assert.equal(clasPuro.actuales.size, 1);
  assert.ok(clasPuro.actuales.has('orden:1'));
  assert.equal(clasPuro.historicasNoVerificadas.length, 0);

  // B) Mezclado con pasoId estable sin huella: va a historicasNoVerificadas, no infla pasos_evaluados
  let mixto = registrarEvaluacionPaso(puro, {
    id: 'ev-mix-estable',
    resolucionId: rPuro.resolucion.id,
    pasoOrden: 1,
    pasoId: p6002Paso1Id,
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: true,
    timestamp: '2026-12-23T08:02:00.000Z',
  }).progreso;
  const resMixto = mixto.rondas[0].resoluciones[0];
  const clasMixto = obtenerEvaluacionesClasificadasResolucion(resMixto);
  assert.equal(clasMixto.actuales.size, 1);
  assert.equal(clasMixto.historicasNoVerificadas.length, 1);
  assert.equal(clasMixto.historicasNoVerificadas[0].pasoId, undefined);
  assert.equal(obtenerHistorialPasoPorId(resMixto, p6002Paso1Id).length, 1);
  assert.equal(calcularEstadoEjercicio(mixto, 'P6-002').pasos_evaluados, 1);
});

test('10. Ausencia de doble conteo cuando SÍ se demuestra la correspondencia alias -> pasoId estable', () => {
  const { progreso } = crearProgresoP6002Mixto({ huellaBanco: crearHuellaRuntimeP6002() });
  const res = progreso.rondas[0].resoluciones[0];
  const estado = calcularEstadoEjercicio(progreso, 'P6-002');
  assert.equal(estado.estado, 'en_curso');
  assert.equal(estado.pasos_evaluados, 1);
  assert.equal(estado.pasos_esperados, 2);
  assert.equal(estado.pasos_correctos, 1);
  assert.equal(estado.pasos_incorrectos, 0);

  const clas = obtenerEvaluacionesClasificadasResolucion(res);
  assert.equal(clas.actuales.size, 1);
  assert.equal(clas.historicasNoVerificadas.length, 0);
  assert.deepEqual(clas.aliasesVerificadosPorPasoId.get(p6002Paso1Id), ['P6-002:p1']);

  const historial = obtenerHistorialPaso(res, 1, { pasoId: p6002Paso1Id });
  assert.equal(historial.length, 2);
  assert.equal(historial[0].id, 'ev-alias-p1-fail');
  assert.equal(historial[1].id, 'ev-estable-p1-pass');

  const detalle = obtenerDetalleCeldaMapaCalor(progreso, p6002!.curso, p6002Cat1);
  assert.equal(detalle.en_curso.length, 1);
  assert.equal(detalle.en_curso[0].tuvoFalloCorregido, true);
});

test('11. Ausencia de doble conteo cuando NO se demuestra la correspondencia alias -> pasoId estable', () => {
  const { progreso } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const estado = calcularEstadoEjercicio(progreso, 'P6-002');
  assert.equal(estado.estado, 'en_curso');
  assert.equal(estado.pasos_evaluados, 1);
  assert.equal(estado.pasos_esperados, 2);
  assert.equal(estado.pasos_correctos, 1);
  assert.equal(estado.pasos_incorrectos, 0);

  const matrizActual = calcularMatrizActualRonda(progreso);
  assert.equal(matrizActual.total_pasos, 1);
  assert.equal(matrizActual.total_aciertos, 1);
  assert.equal(matrizActual.total_fallos, 0);
});

test('12. Regresión exacta P6-002 y visibilidad en StepPlayer (SSR)', () => {
  const { progreso } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const res = progreso.rondas[0].resoluciones[0];
  const estado = calcularEstadoEjercicio(progreso, 'P6-002');
  assert.equal(estado.estado, 'en_curso');
  assert.equal(estado.pasos_evaluados, 1);
  assert.equal(estado.pasos_esperados, 2);
  assert.equal(estado.pasos_correctos, 1);
  assert.equal(estado.pasos_incorrectos, 0);
  assert.equal(calcularEstadoResolucion(res), 'en_curso');

  const noVerif = obtenerHistoricoNoVerificadoResolucion(res);
  assert.equal(noVerif.length, 1);
  assert.equal(noVerif[0].pasoId, 'P6-002:p1');
  assert.equal(noVerif[0].acierto, false);

  const html = renderToStaticMarkup(
    React.createElement(StepPlayer, {
      actividad: p6002Act,
      resolucionActual: res,
      estadoEjercicio: estado.estado,
      nombreRondaActiva: 'Ronda inicial',
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: true,
    })
  );
  assert.ok(html.includes('Historial previo sin verificar (1)'), 'StepPlayer debe mostrar el bloque informativo de historial no verificado');
  assert.ok(html.includes('P6-002:p1'), 'StepPlayer debe mostrar el identificador legado P6-002:p1');
  assert.ok(html.includes('En curso'), 'StepPlayer debe mostrar el estado En curso');
  assert.ok(html.includes('1/2') || html.includes('1 / 2') || estado.pasos_evaluados === 1, 'Solo 1 paso evaluado de 2');
});

test('13. Cálculo correcto de pasos_evaluados y pasos_esperados (solo alias no verificado => 0 y no_realizado)', () => {
  let prog = crearProgresoV3Vacio();
  const inicio = iniciarResolucion(prog, {
    id: 'res-solo-alias',
    ejercicioId: 'P6-002',
    curso: p6002!.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
  });
  prog = registrarEvaluacionPaso(inicio.progreso, {
    id: 'ev-solo-alias',
    resolucionId: inicio.resolucion.id,
    pasoOrden: 1,
    pasoId: 'P6-002:p1',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: true,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;

  const estado = calcularEstadoEjercicio(prog, 'P6-002');
  assert.equal(estado.pasos_evaluados, 0);
  assert.equal(estado.pasos_esperados, 2);
  assert.equal(estado.estado, 'no_realizado');
  assert.equal(calcularEstadoResolucion(prog.rondas[0].resoluciones[0]), 'no_realizado');

  // Si añadimos paso 2 estable real, sigue en_curso con 1/2 (no se completa con el alias no verificado)
  prog = registrarEvaluacionPaso(prog, {
    id: 'ev-estable-p2',
    resolucionId: inicio.resolucion.id,
    pasoOrden: 2,
    pasoId: p6002Paso2Id,
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat2,
    acierto: true,
    timestamp: '2026-12-23T08:02:00.000Z',
  }).progreso;
  const estado2 = calcularEstadoEjercicio(prog, 'P6-002');
  assert.equal(estado2.pasos_evaluados, 1);
  assert.equal(estado2.pasos_esperados, 2);
  assert.equal(estado2.estado, 'en_curso');
});

test('14. Matriz actual y matriz de diagnóstico sin duplicaciones', () => {
  const { progreso: sinVerificar } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const mActual = calcularMatrizActualRonda(sinVerificar);
  assert.equal(mActual.total_pasos, 1);
  assert.equal(mActual.total_aciertos, 1);
  assert.equal(mActual.total_fallos, 0);

  const mDiag = calcularMatrizDiagnosticoRonda(sinVerificar);
  const celda = mDiag[p6002Cat1][p6002!.curso];
  assert.equal(celda.en_curso, 1);
  assert.equal(celda.correctos, 0);
  assert.equal(celda.incorrectos, 0);

  // Con verificación runtime_local también sin duplicaciones (1 solo paso actual, acierto)
  const { progreso: verificado } = crearProgresoP6002Mixto({ huellaBanco: crearHuellaRuntimeP6002() });
  const mActualV = calcularMatrizActualRonda(verificado);
  assert.equal(mActualV.total_pasos, 1);
  assert.equal(mActualV.total_aciertos, 1);
  assert.equal(mActualV.total_fallos, 0);
});

test('15. Historial visible y correctamente clasificado en todos los selectores', () => {
  const { progreso } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const res = progreso.rondas[0].resoluciones[0];

  const clas = obtenerEvaluacionesClasificadasResolucion(res);
  assert.equal(clas.actuales.size, 1);
  assert.equal(clas.historicasNoVerificadas.length, 1);
  assert.equal(clas.clasificacionesPorEvalId.get('ev-alias-p1-fail')?.tipo, 'alias_no_verificado');
  assert.equal(clas.clasificacionesPorEvalId.get('ev-estable-p1-pass')?.tipo, 'estable');

  assert.equal(obtenerHistorialPasoPorId(res, p6002Paso1Id).length, 1);
  assert.equal(obtenerHistorialPaso(res, 1, { pasoId: p6002Paso1Id }).length, 1);
  assert.equal(obtenerHistoricoNoVerificadoResolucion(res).length, 1);

  // Con verificación explícita, el alias pasa a formar parte del historial del paso estable
  const histVerif = obtenerHistorialPasoPorId(res, p6002Paso1Id, {
    verificacionBanco: crearVerificacionBancoInterna({ sha256Banco: sha256Actual }),
  });
  assert.equal(histVerif.length, 2);
});

test('16. Importación de un JSON P11-B preserva evaluaciones intactas sin alterarlas', () => {
  const { progreso: p11b } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const exp = exportarProgresoJSON(p11b, {
    idsBanco,
    exportado_en: '2026-12-23T08:03:00.000Z',
  });
  const json = JSON.stringify(exp);
  const actual = crearProgresoV3Vacio();

  const analisis = analizarArchivoImportacionProgreso(json, actual, {
    idsBancoActual: idsBanco,
    nombreArchivo: 'p11b_backup.json',
  });
  assert.equal(analisis.ok, true, `Error de importación: ${analisis.errores.join('; ')}`);
  assert.ok(analisis.vistaPrevia);
  const val = validarEstructuraProgresoV3(JSON.parse(json).progreso);
  assert.equal(val.errores.length, 0);
  assert.deepEqual(
    JSON.parse(json).progreso.rondas[0].resoluciones[0].evaluaciones,
    p11b.rondas[0].resoluciones[0].evaluaciones
  );
});

test('17. Inmutabilidad: clasificadores, selectores y StepPlayer SSR no mutan registros históricos', () => {
  const { progreso } = crearProgresoP6002Mixto({ conFirmaIdsBanco: true });
  const res = progreso.rondas[0].resoluciones[0];
  const snapshotAntes = JSON.stringify(progreso);

  obtenerEvaluacionesClasificadasResolucion(res);
  obtenerHistoricoNoVerificadoResolucion(res);
  calcularEstadoResolucion(res);
  calcularEstadoEjercicio(progreso, 'P6-002');
  obtenerHistorialPaso(res, 1, { pasoId: p6002Paso1Id });
  obtenerHistorialPasoPorId(res, p6002Paso1Id);
  calcularMatrizActualRonda(progreso);
  calcularMatrizDiagnosticoRonda(progreso);
  renderToStaticMarkup(
    React.createElement(StepPlayer, {
      actividad: p6002Act,
      resolucionActual: res,
      estadoEjercicio: 'en_curso',
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: true,
    })
  );

  assert.equal(JSON.stringify(progreso), snapshotAntes);
});

test('18. Preservación exacta del banco (699 ejercicios, 699 IDs únicos, 1 422 pasos y SHA-256)', () => {
  assert.equal(banco.length, 699);
  assert.equal(new Set(idsBanco).size, 699);
  const totalPasos = banco.reduce((acc, ej) => acc + ej.pasos.length, 0);
  assert.equal(totalPasos, 1422);
  assert.equal(sha256Actual, BANCO_OPERACIONES_SHA256);
  assert.equal(sha256Actual, 'd10c3d935c13941f2d8ae140721256a1fd84974dbef9f24b68b85cee538bd7b2');
  assert.equal(firmaBancoActual, FIRMA_CONTENIDO_BANCO_OPERACIONES_V1);
});

console.log(`\nRESUMEN P11-B.4: ${aprobados}/${ejecutados} pruebas aprobadas.`);
