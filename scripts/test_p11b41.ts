import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { adaptarEjercicioCombinado } from '../src/adapters/operacionesCombinadas';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { EVALUADOR_AUTOEVALUACION_ID } from '../src/components/player/evaluators';
import { StepPlayer } from '../src/components/StepPlayer';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import type { HuellaVersionBanco, ProgresoLocalV3 } from '../src/types/contract';
import {
  agregarRonda,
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
  importarProgresoJSON,
  iniciarResolucion,
  obtenerEvaluacionesClasificadasResolucion,
  obtenerHistoricoNoVerificadoResolucion,
  registrarEvaluacionPaso,
  validarEstructuraProgresoV3,
  type EvidenciaVerificacionBancoInterna,
  type StorageAdapter,
} from '../src/utils/progressStorage';

const banco = obtenerBancoCompleto();
const idsBanco = banco.map((e) => e.id);
const sha256Actual = crypto.createHash('sha256').update(JSON.stringify(banco)).digest('hex');
const firmaBancoActual = calcularFirmaContenidoBancoOperaciones(banco);

const p6002 = banco.find((e) => e.id === 'P6-002')!;
const p6002Act = adaptarEjercicioCombinado(p6002);
const p6002Paso1Id = p6002Act.pasos[0].id;
const p6002Cat1 = p6002.pasos[0].categoria_error;
const p6002FirmaEj = calcularFirmaContenidoEjercicioOperaciones(p6002);

function crearStorageMemoria(): StorageAdapter & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => {
      datos.set(k, v);
    },
    removeItem: (k: string) => {
      datos.delete(k);
    },
  };
}

function huellaLocalP6002(): HuellaVersionBanco {
  return {
    sha256Banco: sha256Actual,
    firmaContenidoBanco: firmaBancoActual,
    firmaContenidoEjercicio: p6002FirmaEj,
    procedencia: 'runtime_local',
  };
}

function crearProgresoLocalP6002(opciones?: {
  resId?: string;
  huella?: HuellaVersionBanco | null;
  conEvaluacionEstable?: boolean;
  conBancoRefHuella?: boolean;
}): ProgresoLocalV3 {
  let prog = crearProgresoV3Vacio();
  const baseRef = calcularFirmaIdsBanco(idsBanco, prog.materia, prog.moduloId);
  prog.banco_ref = opciones?.conBancoRefHuella
    ? {
        ...baseRef,
        sha256Banco: sha256Actual,
        firmaContenidoBanco: firmaBancoActual,
        procedencia: 'runtime_local',
      }
    : baseRef;

  const huella = opciones?.huella === null ? undefined : opciones?.huella ?? huellaLocalP6002();
  const ini = iniciarResolucion(prog, {
    id: opciones?.resId ?? 'res-p6002-local',
    ejercicioId: 'P6-002',
    curso: p6002.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
    huellaBanco: huella,
  });
  prog = ini.progreso;

  prog = registrarEvaluacionPaso(prog, {
    id: `${ini.resolucion.id}-ev-alias`,
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    pasoId: 'P6-002:p1',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: false,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;

  if (opciones?.conEvaluacionEstable) {
    prog = registrarEvaluacionPaso(prog, {
      id: `${ini.resolucion.id}-ev-estable`,
      resolucionId: ini.resolucion.id,
      pasoOrden: 1,
      pasoId: p6002Paso1Id,
      evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
      categoria: p6002Cat1,
      acierto: true,
      timestamp: '2026-12-23T08:02:00.000Z',
    }).progreso;
  }

  return prog;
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

test('1. Importación de una huella legítima runtime_local se convierte en importado', () => {
  const local = crearProgresoLocalP6002({ conBancoRefHuella: true, conEvaluacionEstable: true });
  assert.equal(local.banco_ref?.procedencia, 'runtime_local');
  assert.equal(local.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'runtime_local');

  const jsonExportado = JSON.stringify(exportarProgresoJSON(local, { idsBanco }));
  const destino = crearProgresoV3Vacio();

  const analisis = analizarArchivoImportacionProgreso(jsonExportado, destino, {
    idsBancoActual: idsBanco,
  });
  assert.equal(analisis.ok, true);

  const importado = importarProgresoJSON(jsonExportado, destino, {
    modo: 'sustituir',
    autorizado: true,
    idsBancoActual: idsBanco,
    persistir: false,
  });
  assert.equal(importado.ok, true);
  assert.ok(importado.progreso);
  assert.equal(importado.progreso.banco_ref?.procedencia, 'importado');
  assert.equal(importado.progreso.banco_ref?.sha256Banco, sha256Actual);
  assert.equal(importado.progreso.banco_ref?.firmaContenidoBanco, firmaBancoActual);

  const resImp = importado.progreso.rondas[0].resoluciones[0];
  assert.equal(resImp.huellaBanco?.procedencia, 'importado');
  assert.equal(resImp.huellaBanco?.sha256Banco, sha256Actual);
  assert.equal(resImp.huellaBanco?.firmaContenidoBanco, firmaBancoActual);
  assert.equal(resImp.huellaBanco?.firmaContenidoEjercicio, p6002FirmaEj);
});

test('2. Importación de un JSON manipulado que declara runtime_local (envoltura y v3 directo) se convierte en importado', () => {
  const base = crearProgresoLocalP6002({ conBancoRefHuella: true });

  // A) Envoltura aula_progreso_local manipulada
  const envoltura = JSON.parse(JSON.stringify(exportarProgresoJSON(base, { idsBanco })));
  envoltura.progreso.banco_ref.procedencia = 'runtime_local';
  envoltura.progreso.rondas[0].resoluciones[0].huellaBanco.procedencia = 'runtime_local';

  const impEnv = importarProgresoJSON(JSON.stringify(envoltura), crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(impEnv.ok, true);
  assert.equal(impEnv.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(impEnv.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');

  // B) Objeto ProgresoLocalV3 directo manipulado
  const directo = JSON.parse(JSON.stringify(base));
  directo.banco_ref.procedencia = 'runtime_local';
  directo.rondas[0].resoluciones[0].huellaBanco.procedencia = 'runtime_local';

  const impDir = importarProgresoJSON(JSON.stringify(directo), crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(impDir.ok, true);
  assert.equal(impDir.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(impDir.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');
});

test('3. Un alias acompañado de esa huella manipulada (tras importar) NO se verifica', () => {
  const base = crearProgresoLocalP6002({ conBancoRefHuella: true });
  const jsonManipulado = JSON.stringify(exportarProgresoJSON(base, { idsBanco }));

  const imp = importarProgresoJSON(jsonManipulado, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp.ok, true);
  const res = imp.progreso!.rondas[0].resoluciones[0];
  const evAlias = res.evaluaciones[0];

  const clas = clasificarEvaluacionResolucion(evAlias, res);
  assert.equal(clas.tipo, 'alias_no_verificado');
  assert.equal(obtenerHistoricoNoVerificadoResolucion(res).length, 1);
  assert.equal(calcularEstadoResolucion(res), 'no_realizado');
  assert.equal(calcularEstadoEjercicio(imp.progreso!, 'P6-002').pasos_evaluados, 0);

  // Además, en StepPlayer SSR aparece como historial previo sin verificar
  const html = renderToStaticMarkup(
    React.createElement(StepPlayer, {
      actividad: p6002Act,
      resolucionActual: res,
      estadoEjercicio: 'no_realizado',
      nombreRondaActiva: 'Ronda inicial',
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: true,
    })
  );
  assert.ok(html.includes('Historial previo sin verificar (1)'));
  assert.ok(html.includes('P6-002:p1'));
});

test('4. Una huella importado NO verifica alias', () => {
  const prog = crearProgresoLocalP6002({
    huella: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      firmaContenidoEjercicio: p6002FirmaEj,
      procedencia: 'importado',
    },
  });
  const res = prog.rondas[0].resoluciones[0];
  assert.equal(clasificarEvaluacionResolucion(res.evaluaciones[0], res).tipo, 'alias_no_verificado');
  assert.equal(obtenerEvaluacionesClasificadasResolucion(res).actuales.size, 0);
  assert.equal(obtenerHistoricoNoVerificadoResolucion(res).length, 1);
});

test('5. Una huella sin procedencia NO verifica alias (y al importar queda etiquetada como importado)', () => {
  const prog = crearProgresoLocalP6002({
    huella: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      firmaContenidoEjercicio: p6002FirmaEj,
    },
  });
  const res = prog.rondas[0].resoluciones[0];
  assert.equal(res.huellaBanco?.procedencia, undefined);
  assert.equal(clasificarEvaluacionResolucion(res.evaluaciones[0], res).tipo, 'alias_no_verificado');
  assert.equal(obtenerHistoricoNoVerificadoResolucion(res).length, 1);

  const json = JSON.stringify(exportarProgresoJSON(prog, { idsBanco }));
  const imp = importarProgresoJSON(json, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');
  assert.equal(
    clasificarEvaluacionResolucion(
      imp.progreso!.rondas[0].resoluciones[0].evaluaciones[0],
      imp.progreso!.rondas[0].resoluciones[0]
    ).tipo,
    'alias_no_verificado'
  );
});

test('6. La restauración (sustituir + persistir) aplica la misma protección en memoria y almacenamiento', () => {
  const storage = crearStorageMemoria();
  const base = crearProgresoLocalP6002({ conBancoRefHuella: true, conEvaluacionEstable: true });
  const jsonBackup = JSON.stringify(exportarProgresoJSON(base, { idsBanco }));

  const restauracion = importarProgresoJSON(jsonBackup, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    idsBancoActual: idsBanco,
    adapter: storage,
    persistir: true,
  });
  assert.equal(restauracion.ok, true);
  assert.equal(restauracion.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(restauracion.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');

  const rawPersistido = storage.getItem('sergio_s_edu_progreso_v2');
  assert.ok(rawPersistido);
  const persistido = JSON.parse(rawPersistido!) as ProgresoLocalV3;
  assert.equal(persistido.banco_ref?.procedencia, 'importado');
  assert.equal(persistido.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');

  const resPersistida = persistido.rondas[0].resoluciones[0];
  assert.equal(clasificarEvaluacionResolucion(resPersistida.evaluaciones[0], resPersistida).tipo, 'alias_no_verificado');
});

test('7. La combinación (directa y vía importarProgresoJSON) degrada los datos entrantes a importado', () => {
  const destVacio = crearProgresoV3Vacio();
  let entrante = crearProgresoLocalP6002({
    resId: 'res-entrante-r1',
    conBancoRefHuella: true,
  });
  // Añadir segunda ronda en entrante con huella declarada como runtime_local
  const ronda2 = agregarRonda(entrante, 'Ronda externa 2', { activar: true });
  entrante = iniciarResolucion(ronda2.progreso, {
    id: 'res-entrante-r2',
    ejercicioId: 'P6-002',
    curso: p6002.curso,
    pasosEsperados: 2,
    rondaId: ronda2.ronda.id,
    iniciada_en: '2026-12-23T08:10:00.000Z',
    huellaBanco: huellaLocalP6002(),
  }).progreso;

  // A) Combinación directa combinarProgresosV3
  const comb = combinarProgresosV3(destVacio, entrante);
  assert.equal(comb.ok, true);
  assert.equal(comb.progreso?.banco_ref?.procedencia, 'importado');
  const r1 = comb.progreso!.rondas[0].resoluciones.find((r) => r.id === 'res-entrante-r1')!;
  const r2 = comb.progreso!.rondas[1].resoluciones.find((r) => r.id === 'res-entrante-r2')!;
  assert.equal(r1.huellaBanco?.procedencia, 'importado');
  assert.equal(r2.huellaBanco?.procedencia, 'importado');
  assert.equal(clasificarEvaluacionResolucion(r1.evaluaciones[0], r1).tipo, 'alias_no_verificado');

  // B) Combinación vía importarProgresoJSON
  const jsonEnt = JSON.stringify(exportarProgresoJSON(entrante, { idsBanco }));
  const combImp = importarProgresoJSON(jsonEnt, crearProgresoV3Vacio(), {
    modo: 'combinar',
    persistir: false,
  });
  assert.equal(combImp.ok, true);
  assert.equal(combImp.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(combImp.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');
  assert.equal(combImp.progreso?.rondas[1].resoluciones[0].huellaBanco?.procedencia, 'importado');
});

test('8. Las huellas locales preexistentes en el destino NO se sobrescriben ni se degradan al combinar', () => {
  const destLocal = crearProgresoLocalP6002({
    resId: 'res-local-dest',
    conBancoRefHuella: true,
    conEvaluacionEstable: true,
  });
  const entrante = crearProgresoLocalP6002({
    resId: 'res-local-dest',
    conBancoRefHuella: true,
  });
  const resNuevaEntrante = iniciarResolucion(entrante, {
    id: 'res-nueva-ext',
    ejercicioId: 'P6-002',
    curso: p6002.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:15:00.000Z',
    huellaBanco: huellaLocalP6002(),
  }).progreso;

  const comb = combinarProgresosV3(destLocal, resNuevaEntrante);
  assert.equal(comb.ok, true);
  assert.equal(comb.progreso?.banco_ref?.procedencia, 'runtime_local');
  const resDestConservada = comb.progreso!.rondas[0].resoluciones.find((r) => r.id === 'res-local-dest')!;
  const resEntAnadida = comb.progreso!.rondas[0].resoluciones.find((r) => r.id === 'res-nueva-ext')!;
  assert.equal(resDestConservada.huellaBanco?.procedencia, 'runtime_local');
  assert.equal(resEntAnadida.huellaBanco?.procedencia, 'importado');
  assert.equal(
    clasificarEvaluacionResolucion(resDestConservada.evaluaciones[0], resDestConservada).tipo,
    'estable'
  );
});

test('9. Exportación y posterior importación NO elevan el nivel de confianza', () => {
  const local = crearProgresoLocalP6002({ conBancoRefHuella: true });
  const exp1 = exportarProgresoJSON(local, { idsBanco });
  const imp1 = importarProgresoJSON(JSON.stringify(exp1), crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp1.ok, true);
  assert.equal(imp1.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(imp1.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');

  // Re-exportar incluso si el llamador intenta pasar procedencia: 'runtime_local'
  const exp2 = exportarProgresoJSON(imp1.progreso!, {
    idsBanco,
    huellaBanco: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      procedencia: 'runtime_local',
    },
  });
  assert.equal(exp2.progreso.banco_ref?.procedencia, 'importado');
  assert.equal(exp2.progreso.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');

  // Y re-importar mantiene igualmente 'importado'
  const imp2 = importarProgresoJSON(JSON.stringify(exp2), crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp2.ok, true);
  assert.equal(imp2.progreso?.banco_ref?.procedencia, 'importado');
  assert.equal(imp2.progreso?.rondas[0].resoluciones[0].huellaBanco?.procedencia, 'importado');
});

test('10. Una resolución creada localmente (incluyendo en segunda ronda tras clonarProgresoV3) sigue verificando alias', () => {
  let local = crearProgresoLocalP6002({ conBancoRefHuella: true, conEvaluacionEstable: true });
  const r2 = agregarRonda(local, 'Ronda local 2', { activar: true });
  local = iniciarResolucion(r2.progreso, {
    id: 'res-local-r2',
    ejercicioId: 'P6-002',
    curso: p6002.curso,
    pasosEsperados: 2,
    rondaId: r2.ronda.id,
    iniciada_en: '2026-12-23T08:20:00.000Z',
    huellaBanco: huellaLocalP6002(),
  }).progreso;
  local = registrarEvaluacionPaso(local, {
    id: 'ev-r2-alias',
    resolucionId: 'res-local-r2',
    pasoOrden: 1,
    pasoId: 'P6-002:p1',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoria: p6002Cat1,
    acierto: false,
    timestamp: '2026-12-23T08:21:00.000Z',
  }).progreso;

  // Clonado local conserva runtime_local en TODAS las rondas (incluida índice >= 1)
  const clon = clonarProgresoV3(local);
  const resR1 = clon.rondas[0].resoluciones[0];
  const resR2 = clon.rondas[1].resoluciones[0];
  assert.equal(resR1.huellaBanco?.procedencia, 'runtime_local');
  assert.equal(resR2.huellaBanco?.procedencia, 'runtime_local');
  assert.equal(clasificarEvaluacionResolucion(resR1.evaluaciones[0], resR1).tipo, 'estable');
  assert.equal(clasificarEvaluacionResolucion(resR2.evaluaciones[0], resR2).tipo, 'estable');
});

test('11. La compatibilidad histórica se mantiene sin rellenar huellas retroactivamente', () => {
  // v3.0.0 sin huellaBanco ni procedencia en banco_ref
  let hist = crearProgresoV3Vacio();
  hist.banco_ref = calcularFirmaIdsBanco(idsBanco, hist.materia, hist.moduloId);
  const ini = iniciarResolucion(hist, {
    id: 'res-hist-pura',
    ejercicioId: 'P6-002',
    curso: p6002.curso,
    pasosEsperados: 2,
    iniciada_en: '2026-12-23T08:00:00.000Z',
  });
  hist = registrarEvaluacionPaso(ini.progreso, {
    id: 'ev-hist-orden',
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: p6002Cat1,
    acierto: true,
    timestamp: '2026-12-23T08:01:00.000Z',
  }).progreso;

  const json = JSON.stringify(exportarProgresoJSON(hist, { idsBanco }));
  const imp = importarProgresoJSON(json, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.progreso?.banco_ref?.procedencia, undefined);
  assert.equal(imp.progreso?.rondas[0].resoluciones[0].huellaBanco, undefined);
  assert.equal(calcularEstadoEjercicio(imp.progreso!, 'P6-002').estado, 'en_curso');
  assert.equal(calcularEstadoEjercicio(imp.progreso!, 'P6-002').pasos_evaluados, 1);

  // Validar que sigue pasando validarEstructuraProgresoV3
  assert.equal(validarEstructuraProgresoV3(imp.progreso).errores.length, 0);
});

test('12. Métricas y escenario P6-002 continúan sin doble contabilización y verificacionBanco rechaza objetos no sellados', () => {
  const local = crearProgresoLocalP6002({ conBancoRefHuella: true, conEvaluacionEstable: true });
  const json = JSON.stringify(exportarProgresoJSON(local, { idsBanco }));
  const imp = importarProgresoJSON(json, crearProgresoV3Vacio(), {
    modo: 'sustituir',
    autorizado: true,
    persistir: false,
  });
  assert.equal(imp.ok, true);
  const progImp = imp.progreso!;

  const estado = calcularEstadoEjercicio(progImp, 'P6-002');
  assert.equal(estado.estado, 'en_curso');
  assert.equal(estado.pasos_evaluados, 1);
  assert.equal(estado.pasos_esperados, 2);
  assert.equal(estado.pasos_correctos, 1);
  assert.equal(estado.pasos_incorrectos, 0);

  const mActual = calcularMatrizActualRonda(progImp);
  assert.equal(mActual.total_pasos, 1);
  assert.equal(mActual.total_aciertos, 1);
  assert.equal(mActual.total_fallos, 0);

  const mDiag = calcularMatrizDiagnosticoRonda(progImp);
  assert.equal(mDiag[p6002Cat1][p6002.curso].en_curso, 1);
  assert.equal(mDiag[p6002Cat1][p6002.curso].correctos, 0);
  assert.equal(mDiag[p6002Cat1][p6002.curso].incorrectos, 0);

  // Un objeto plano sin marca interna pasado como verificacionBanco NO verifica alias
  const resImp = progImp.rondas[0].resoluciones[0];
  const clasFalso = clasificarEvaluacionResolucion(resImp.evaluaciones[0], resImp, {
    verificacionBanco: {
      sha256Banco: sha256Actual,
      firmaContenidoBanco: firmaBancoActual,
      firmaContenidoEjercicio: p6002FirmaEj,
    } as EvidenciaVerificacionBancoInterna,
  });
  assert.equal(clasFalso.tipo, 'alias_no_verificado');

  // La fábrica interna sí rechaza datos marcados como importado
  assert.throws(() => {
    crearVerificacionBancoInterna({
      sha256Banco: sha256Actual,
      ...( { procedencia: 'importado' } as Record<string, unknown> ),
    });
  });

  // Integridad exacta del banco
  assert.equal(banco.length, 699);
  assert.equal(new Set(idsBanco).size, 699);
  assert.equal(
    banco.reduce((acc, ej) => acc + ej.pasos.length, 0),
    1422
  );
  assert.equal(sha256Actual, BANCO_OPERACIONES_SHA256);
  assert.equal(sha256Actual, 'd10c3d935c13941f2d8ae140721256a1fd84974dbef9f24b68b85cee538bd7b2');
  assert.equal(firmaBancoActual, FIRMA_CONTENIDO_BANCO_OPERACIONES_V1);
});

console.log(`\nRESUMEN P11-B.4.1: ${aprobados}/${ejecutados} pruebas aprobadas.`);
