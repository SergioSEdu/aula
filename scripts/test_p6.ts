import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type SesionMapaCalor } from '../src/types/contract';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import {
  PROGRESO_STORAGE_KEY,
  RONDA_INICIAL_ID,
  agregarRonda,
  analizarArchivoImportacionProgreso,
  calcularEstadoEjercicio,
  calcularMatrizDiagnosticoRonda,
  calcularMetricasRonda,
  cargarProgresoV3,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  exportarProgresoJSON,
  guardarProgresoV3,
  importarProgresoJSON,
  iniciarResolucion,
  migrarV2AV3,
  obtenerDetalleCeldaMapaCalor,
  obtenerHistorialPaso,
  obtenerRondaActiva,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  seleccionarRondaActiva,
  tieneDatosProgreso,
  type StorageAdapter,
} from '../src/utils/progressStorage';
import { intentarDescargarJSON } from '../src/utils/heatmapStorage';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { ProgressImportPanel } from '../src/components/ProgressImportPanel';

class MockStorage implements StorageAdapter {
  public data = new Map<string, string>();
  public failSet = false;
  public corruptAtWriteCount: number | null = null;
  private writes = 0;

  getItem(key: string): string | null {
    const v = this.data.has(key) ? this.data.get(key)! : null;
    if (
      this.corruptAtWriteCount !== null &&
      this.writes >= this.corruptAtWriteCount &&
      key === PROGRESO_STORAGE_KEY
    ) {
      return v ? v.slice(0, Math.max(1, v.length - 5)) : null;
    }
    return v;
  }
  setItem(key: string, value: string): void {
    if (this.failSet) {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.writes += 1;
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function construirProgresoRico() {
  const matriz = crearMatrizVacia();
  matriz.signos['1eso'] = { aciertos: 2, fallos: 1 };
  const v2: SesionMapaCalor = {
    version: '2.0.0',
    actualizado_en: '2026-11-10T10:00:00.000Z',
    total_respuestas: 3,
    total_aciertos: 2,
    matriz,
    ultimos_registros: [
      {
        ejercicioId: '1ESO-V2-01',
        curso: '1eso',
        pasoOrden: 1,
        acierto: true,
        categoria: 'signos',
        timestamp: '2026-11-10T09:50:00.000Z',
      },
      {
        ejercicioId: '1ESO-V2-02',
        curso: '1eso',
        pasoOrden: 1,
        acierto: false,
        categoria: 'signos',
        timestamp: '2026-11-10T09:55:00.000Z',
      },
    ],
  };

  let p = migrarV2AV3(v2, { ahora: '2026-12-01T08:00:00.000Z' }).progreso!;

  // Ronda inicial: ejercicio con 2 resoluciones, corrección y otro incompleto.
  p = iniciarResolucion(p, {
    id: 'res-a1',
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:00:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a1',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T10:01:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a1',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:02:00.000Z',
  }).progreso;

  p = iniciarResolucion(p, {
    id: 'res-a2',
    ejercicioId: '1ESO-001',
    curso: '1eso',
    pasosEsperados: 2,
    iniciada_en: '2026-12-01T10:05:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a2',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: false,
    timestamp: '2026-12-01T10:06:00.000Z',
  }).progreso;
  // Corrección dentro de la misma resolución.
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a2',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:07:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-a2',
    pasoOrden: 2,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:08:00.000Z',
  }).progreso;

  // Segunda ronda con resolución incompleta.
  p = agregarRonda(p, 'Repaso 2', { id: 'ronda-2', creada_en: '2026-12-02T09:00:00.000Z' }).progreso;
  p = iniciarResolucion(p, {
    id: 'res-b1',
    ejercicioId: '2ESO-001',
    curso: '2eso',
    pasosEsperados: 3,
    rondaId: 'ronda-2',
    iniciada_en: '2026-12-02T09:10:00.000Z',
  }).progreso;
  p = registrarEvaluacionPaso(p, {
    resolucionId: 'res-b1',
    pasoOrden: 1,
    categoria: 'fracciones_mcm',
    acierto: true,
    timestamp: '2026-12-02T09:11:00.000Z',
  }).progreso;

  return p;
}

test('P6 — 1 a 7, 17, 18 y 19. Importación en almacenamiento vacío, múltiples rondas/resoluciones, correcciones, incompletas, históricos v2, ronda activa, mapa y roundtrip sin duplicados', () => {
  const bancoIds = obtenerBancoCompleto().map((e) => e.id);
  const original = construirProgresoRico();
  const exportJSON = JSON.stringify(exportarProgresoJSON(original, { idsBanco: bancoIds }));

  const storage = new MockStorage();
  const actualVacio = crearProgresoV3Vacio();
  assert.equal(tieneDatosProgreso(actualVacio), false);

  // Vista previa reutilizando validación existente.
  const analisis = analizarArchivoImportacionProgreso(exportJSON, actualVacio, {
    idsBancoActual: bancoIds,
    nombreArchivo: 'mi-copia.json',
  });
  assert.equal(analisis.ok, true);
  assert.ok(analisis.vistaPrevia);
  const vp = analisis.vistaPrevia;
  assert.equal(vp.nombreArchivo, 'mi-copia.json');
  assert.equal(vp.versionOrigen, '3.0.0');
  assert.equal(vp.tipoOrigen, 'aula_progreso_local');
  assert.equal(vp.totalRondas, 2);
  assert.equal(vp.totalResoluciones, 3);
  assert.equal(vp.totalEvaluacionesDetalladas, 6);
  assert.equal(vp.totalEvaluacionesHistoricas, 2);
  assert.equal(vp.tieneHistoricosV2, true);
  assert.equal(vp.totalRegistrosMigradosV2, 2);
  assert.equal(vp.totalRespuestasSinDetalle, 1);
  assert.equal(vp.rondaActivaNombre, 'Repaso 2');
  assert.equal(vp.ejerciciosConActividad, 4); // 1ESO-001, 2ESO-001, 1ESO-V2-01, 1ESO-V2-02

  // Almacenamiento vacío no se ha modificado aún al analizar.
  assert.equal(storage.getItem(PROGRESO_STORAGE_KEY), null);

  // Restauración atómica.
  const imp = importarProgresoJSON(exportJSON, actualVacio, {
    modo: 'sustituir',
    autorizado: true,
    idsBancoActual: bancoIds,
    adapter: storage,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  assert.ok(imp.progreso);

  // Recarga real desde storage.
  const recargado = cargarProgresoV3(storage).progreso;
  assert.equal(recargado.rondas.length, 2);
  assert.equal(obtenerRondaActiva(recargado).id, 'ronda-2');

  // Conservación de múltiples resoluciones y correcciones.
  const rIni = recargado.rondas.find((r) => r.id === RONDA_INICIAL_ID)!;
  assert.equal(rIni.resoluciones.length, 2);
  const histPaso1 = obtenerHistorialPaso(rIni.resoluciones[1], 1);
  assert.equal(histPaso1.length, 2);
  assert.equal(histPaso1[0].acierto, false);
  assert.equal(histPaso1[1].acierto, true);

  // Conservación de resolución incompleta en ronda-2.
  assert.equal(calcularEstadoEjercicio(recargado, '2ESO-001', 'ronda-2').estado, 'en_curso');
  const detR2 = obtenerDetalleCeldaMapaCalor(recargado, '2eso', 'fracciones_mcm', 'ronda-2');
  assert.equal(detR2.en_curso.length, 1);

  // Conservación de históricos v2 sin mezclar en ronda-2.
  assert.equal(rIni.evaluaciones_historicas.length, 2);
  assert.equal(rIni.legado_v2_agregado?.total_respuestas, 3);
  assert.equal(obtenerDetalleCeldaMapaCalor(recargado, '1eso', 'signos', 'ronda-2').historicos_v2.length, 0);

  // Equivalencia funcional del mapa de calor y métricas.
  const mOrig = calcularMetricasRonda(original, RONDA_INICIAL_ID)!;
  const mRec = calcularMetricasRonda(recargado, RONDA_INICIAL_ID)!;
  assert.deepEqual(mRec, mOrig);

  // Ausencia de duplicaciones al volver a restaurar el mismo archivo.
  const imp2 = importarProgresoJSON(exportJSON, recargado, {
    modo: 'sustituir',
    autorizado: true,
    idsBancoActual: bancoIds,
    adapter: storage,
    persistir: true,
  });
  assert.equal(imp2.ok, true);
  const recargado2 = cargarProgresoV3(storage).progreso;
  assert.equal(recargado2.rondas[0].resoluciones[1].evaluaciones.length, 3);
  assert.equal(recargado2.rondas[0].evaluaciones_historicas.length, 2);

  // Matriz diagnóstica actualizada correctamente.
  const matrizR2 = calcularMatrizDiagnosticoRonda(recargado2, 'ronda-2');
  assert.equal(matrizR2.fracciones_mcm['2eso'].en_curso, 1);
  const matrizR1 = calcularMatrizDiagnosticoRonda(seleccionarRondaActiva(recargado2, RONDA_INICIAL_ID), RONDA_INICIAL_ID);
  assert.equal(matrizR1.jerarquia['1eso'].correctos, 1);
});

test('P6 — 8, 9, 10 y 11. Rechaza JSON malformado, versión incompatible, estructuras ausentes, IDs duplicados y referencias incoherentes', () => {
  const actual = construirProgresoRico();

  // 8. Malformado
  const malformado = analizarArchivoImportacionProgreso('{malformado', actual, { nombreArchivo: 'roto.json' });
  assert.equal(malformado.ok, false);
  assert.equal(malformado.estado, 'corrupta');

  // 9. Versión incompatible (incluye antiguo resumen_sesion_anonimo sin versión)
  const resumenViejo = analizarArchivoImportacionProgreso(
    JSON.stringify({ tipo: 'resumen_sesion_anonimo', sesion: {} }),
    actual
  );
  assert.equal(resumenViejo.ok, false);
  assert.equal(resumenViejo.estado, 'incompatible');

  const v99 = analizarArchivoImportacionProgreso(
    JSON.stringify({ tipo: 'aula_progreso_local', version: '99.0.0', progreso: actual }),
    actual
  );
  assert.equal(v99.ok, false);
  assert.equal(v99.estado, 'incompatible');

  // 10. Sin estructuras obligatorias
  const sinRondas = analizarArchivoImportacionProgreso(
    JSON.stringify({ tipo: 'aula_progreso_local', version: '3.0.0', progreso: { version: '3.0.0', materia: 'matematicas', actualizado_en: '2026-12-01T10:00:00.000Z', ronda_activa_id: 'x', rondas: [] } }),
    actual
  );
  assert.equal(sinRondas.ok, false);
  assert.equal(sinRondas.estado, 'corrupta');

  // 11. IDs duplicados incompatibles
  const conDuplicado = structuredClone(actual);
  conDuplicado.rondas.push({ ...structuredClone(conDuplicado.rondas[0]) });
  const dupAnalisis = analizarArchivoImportacionProgreso(JSON.stringify(conDuplicado), actual);
  assert.equal(dupAnalisis.ok, false);
  assert.equal(dupAnalisis.estado, 'corrupta');
  assert.ok(dupAnalisis.errores.some((e) => e.includes('duplicado')));

  // Referencia incoherente: evaluación con ejercicioId distinto al de su resolución contenedora.
  const incoherente = structuredClone(actual);
  incoherente.rondas[0].resoluciones[0].evaluaciones[0].ejercicioId = 'OTRO-EJERCICIO';
  const incAnalisis = analizarArchivoImportacionProgreso(JSON.stringify(incoherente), actual);
  assert.equal(incAnalisis.ok, false);
  assert.equal(incAnalisis.estado, 'corrupta');
  assert.ok(incAnalisis.errores.some((e) => e.includes('ejercicioId no coincide')));

  // Referencia incoherente: curso distinto.
  const cursoIncoherente = structuredClone(actual);
  cursoIncoherente.rondas[0].resoluciones[0].evaluaciones[0].curso = '4eso_b';
  const cIncAnalisis = analizarArchivoImportacionProgreso(JSON.stringify(cursoIncoherente), actual);
  assert.equal(cIncAnalisis.ok, false);
  assert.equal(cIncAnalisis.estado, 'corrupta');
  assert.ok(cIncAnalisis.errores.some((e) => e.includes('curso no coincide')));
});

test('P6 — 12, 13 y 14. Cancelación, rechazo sin autorización y confirmación explícita de sustitución', () => {
  const storage = new MockStorage();
  const actual = construirProgresoRico();
  guardarProgresoV3(actual, storage);
  const rawOriginal = storage.getItem(PROGRESO_STORAGE_KEY)!;

  let entrante = crearProgresoV3Vacio({ ahora: '2026-12-10T10:00:00.000Z' });
  entrante = iniciarResolucion(entrante, {
    id: 'res-new',
    ejercicioId: '3ESO-001',
    curso: '3eso',
    pasosEsperados: 1,
    iniciada_en: '2026-12-10T10:01:00.000Z',
  }).progreso;
  entrante = registrarEvaluacionPaso(entrante, {
    resolucionId: 'res-new',
    pasoOrden: 1,
    categoria: 'potencias_raices',
    acierto: true,
    timestamp: '2026-12-10T10:01:10.000Z',
  }).progreso;
  const jsonEntrante = JSON.stringify(exportarProgresoJSON(entrante));

  // 12. Cancelación tras analizar no toca el storage.
  const analisis = analizarArchivoImportacionProgreso(jsonEntrante, actual, { nombreArchivo: 'nuevo.json' });
  assert.equal(analisis.ok, true);
  assert.equal(storage.getItem(PROGRESO_STORAGE_KEY), rawOriginal);

  // 13. Sustitución sin autorización explícita es rechazada sin tocar storage.
  const bloqueado = importarProgresoJSON(jsonEntrante, actual, {
    modo: 'sustituir',
    autorizado: false,
    adapter: storage,
    persistir: true,
  });
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.requiereConfirmacion, true);
  assert.equal(storage.getItem(PROGRESO_STORAGE_KEY), rawOriginal);

  // 14. Con autorización explícita sustituye completamente sin mezclar rondas previas.
  const ok = importarProgresoJSON(jsonEntrante, actual, {
    modo: 'sustituir',
    autorizado: true,
    adapter: storage,
    persistir: true,
  });
  assert.equal(ok.ok, true);
  const trasRestaurar = cargarProgresoV3(storage).progreso;
  assert.equal(trasRestaurar.rondas.length, 1);
  assert.equal(trasRestaurar.rondas[0].resoluciones[0].ejercicioId, '3ESO-001');
  assert.equal(calcularEstadoEjercicio(trasRestaurar, '1ESO-001').estado, 'no_realizado');
});

test('P6 — 15 y 16. Fallo de escritura conserva/revierte el estado previo y fallo de copia de seguridad se reporta explícitamente', () => {
  // 15a. Fallo QuotaExceededError al escribir conserva intacto el almacenamiento previo.
  const storageFail = new MockStorage();
  const actual = construirProgresoRico();
  guardarProgresoV3(actual, storageFail);
  const rawPrevio = storageFail.getItem(PROGRESO_STORAGE_KEY)!;

  const entranteJSON = JSON.stringify(exportarProgresoJSON(crearProgresoV3Vacio()));
  storageFail.failSet = true;
  const falloEscritura = importarProgresoJSON(entranteJSON, actual, {
    modo: 'sustituir',
    autorizado: true,
    adapter: storageFail,
    persistir: true,
  });
  assert.equal(falloEscritura.ok, false);
  assert.equal(storageFail.getItem(PROGRESO_STORAGE_KEY), rawPrevio);

  // 15b. Verificación posterior fallida revierte el almacenamiento al raw previo.
  const storageCorruptRead = new MockStorage();
  guardarProgresoV3(actual, storageCorruptRead);
  const rawAntes = storageCorruptRead.getItem(PROGRESO_STORAGE_KEY)!;
  storageCorruptRead.corruptAtWriteCount = 2;
  const falloVerif = importarProgresoJSON(entranteJSON, actual, {
    modo: 'sustituir',
    autorizado: true,
    adapter: storageCorruptRead,
    persistir: true,
  });
  assert.equal(falloVerif.ok, false);
  assert.ok(falloVerif.mensaje.includes('estado anterior'));
  // Comprobar que el valor subyacente en map se revirtió exactamente al original.
  assert.equal(storageCorruptRead.data.get(PROGRESO_STORAGE_KEY), rawAntes);

  // 16. Fallo al generar la copia de seguridad en entorno sin DOM / descarga.
  const resBackup = intentarDescargarJSON('copia.json', { ok: true });
  assert.equal(resBackup.ok, false);
  assert.ok(resBackup.error && resBackup.error.length > 0);
});

test('P6 — Verificación SSR de botones, vista previa, advertencia de sustitución, error de copia y error de archivo', () => {
  const actual = construirProgresoRico();
  const json = JSON.stringify(exportarProgresoJSON(actual));
  const analisis = analizarArchivoImportacionProgreso(json, actual, { nombreArchivo: 'respaldo-aula.json' });

  // Botón Importar progreso junto a Descargar mi progreso en HeatmapPanel.
  const htmlMapa = renderToStaticMarkup(
    React.createElement(HeatmapPanel, {
      sesion: proyectarASesionV2(actual),
      progresoV3: actual,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
      onRestaurarProgreso: () => {},
    })
  );
  const idxDescargar = htmlMapa.indexOf('Descargar mi progreso');
  const idxImportar = htmlMapa.indexOf('Importar progreso');
  assert.ok(idxDescargar > 0 && idxImportar > idxDescargar);

  // Vista previa con progreso existente + fallo de copia deshabilita botón Restaurar progreso.
  const htmlPreviewConErrorCopia = renderToStaticMarkup(
    React.createElement(ProgressImportPanel, {
      estado: {
        fase: 'vista_previa',
        nombreArchivo: 'respaldo-aula.json',
        contenidoJSON: json,
        analisis,
        confirmadoSustituir: true,
        errorCopia: 'Descarga bloqueada',
      },
      tieneProgresoActual: true,
      onDescargarCopiaSeguridad: () => {},
      onToggleConfirmacion: () => {},
      onConfirmarRestauracion: () => {},
      onCancelar: () => {},
    })
  );
  assert.ok(htmlPreviewConErrorCopia.includes('respaldo-aula.json'));
  assert.ok(htmlPreviewConErrorCopia.includes('Ya existe progreso guardado en este navegador'));
  assert.ok(htmlPreviewConErrorCopia.includes('Descargar copia de seguridad'));
  assert.ok(htmlPreviewConErrorCopia.includes('Descarga bloqueada'));
  assert.ok(htmlPreviewConErrorCopia.includes('disabled=""'));

  // Vista previa sin progreso previo habilita confirmación directa.
  const htmlPreviewVacio = renderToStaticMarkup(
    React.createElement(ProgressImportPanel, {
      estado: {
        fase: 'vista_previa',
        nombreArchivo: 'respaldo-aula.json',
        contenidoJSON: json,
        analisis,
      },
      tieneProgresoActual: false,
      onDescargarCopiaSeguridad: () => {},
      onToggleConfirmacion: () => {},
      onConfirmarRestauracion: () => {},
      onCancelar: () => {},
    })
  );
  assert.ok(!htmlPreviewVacio.includes('Ya existe progreso guardado en este navegador'));
  assert.ok(!htmlPreviewVacio.includes('disabled=""'));

  // Error de archivo inválido informa claramente que no se modificó el progreso.
  const htmlErrorArchivo = renderToStaticMarkup(
    React.createElement(ProgressImportPanel, {
      estado: {
        fase: 'error_archivo',
        nombreArchivo: 'invalido.json',
        analisis: analizarArchivoImportacionProgreso('{mal', actual, { nombreArchivo: 'invalido.json' }),
      },
      tieneProgresoActual: true,
      onDescargarCopiaSeguridad: () => {},
      onToggleConfirmacion: () => {},
      onConfirmarRestauracion: () => {},
      onCancelar: () => {},
    })
  );
  assert.ok(htmlErrorArchivo.includes('invalido.json'));
  assert.ok(htmlErrorArchivo.includes('Tu progreso local actual no ha sido modificado.'));
});
