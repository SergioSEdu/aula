import assert from 'node:assert/strict';
import {
  CLAVE_STORAGE_OPERACIONES_LEGADO,
  MODULO_OPERACIONES_COMBINADAS,
  MODULO_POR_DEFECTO_ID,
  PREFIJO_STORAGE_MODULOS_V3,
  construirClaveStorageModulo,
  obtenerModulosRegistrados,
  resolverModulo,
  validarDescriptorModulo,
  type DescriptorModulo,
} from '../src/config/modulos';
import {
  PROGRESO_STORAGE_KEY,
  analizarArchivoImportacionProgreso,
  calcularFirmaIdsBanco,
  cargarProgresoV3,
  combinarProgresosV3,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  crearRonda,
  exportarProgresoJSON,
  guardarProgresoV3,
  importarProgresoJSON,
  migrarV2AV3,
  reiniciarProgresoV3,
  resolverClaveStorage,
  validarEstructuraProgresoV3,
  validarPertenenciaModulo,
  type StorageAdapter,
} from '../src/utils/progressStorage';
import type { ProgresoLocalV3, RondaAprendizaje } from '../src/types/contract';

function crearMemoriaStorage(): StorageAdapter & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function crearDescriptorPrueba(materiaId: string, id: string, nombre: string): DescriptorModulo {
  return {
    id,
    materiaId,
    claveStorage: construirClaveStorageModulo(materiaId, id),
    nombre,
    versionContratoProgreso: '3.0.0',
    cursos: [{ id: '1eso', nombre: '1.º ESO', corto: '1.º ESO', etapa: 'Prueba' }],
    categorias: [
      { id: 'jerarquia', label: 'Categoría prueba', corto: 'Cat.', descripcion: 'Uso interno en test P9.' },
    ],
    etiquetasPaso: [{ id: 'parentesis', orden: '1.º', label: 'Etiqueta prueba' }],
    admiteLegadoV2: false,
    esModuloHistoricoPorDefecto: false,
  };
}

function crearRondaConResolucion(
  idRonda: string,
  nombre: string,
  materia: string,
  ejercicioId: string,
  moduloId?: string,
  timestamp = '2026-05-01T10:00:00.000Z'
): RondaAprendizaje {
  const ronda = crearRonda(nombre, { id: idRonda, materia, moduloId, creada_en: timestamp });
  ronda.resoluciones.push({
    id: `res-${idRonda}-${ejercicioId}`,
    ejercicioId,
    curso: '1eso',
    rondaId: idRonda,
    iniciada_en: timestamp,
    finalizada_en: timestamp,
    pasos_esperados: 1,
    evaluaciones: [
      {
        id: `ev-${idRonda}-${ejercicioId}-1`,
        resolucionId: `res-${idRonda}-${ejercicioId}`,
        ejercicioId,
        curso: '1eso',
        pasoOrden: 1,
        categoria: 'jerarquia',
        acierto: true,
        timestamp,
        rondaId: idRonda,
      },
    ],
  });
  return ronda;
}

const MODULO_ALFA = crearDescriptorPrueba('materia-prueba', 'modulo-alfa', 'Módulo ficticio Alfa');
const MODULO_BETA = crearDescriptorPrueba('materia-prueba', 'modulo-beta', 'Módulo ficticio Beta');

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

test('Registro de producción contiene solo Operaciones combinadas y clave histórica exacta', () => {
  const registrados = obtenerModulosRegistrados();
  assert.equal(registrados.length, 1);
  assert.equal(registrados[0].id, MODULO_POR_DEFECTO_ID);
  assert.equal(MODULO_OPERACIONES_COMBINADAS.claveStorage, 'sergio_s_edu_progreso_v2');
  assert.equal(PROGRESO_STORAGE_KEY, CLAVE_STORAGE_OPERACIONES_LEGADO);

  const porDefecto = resolverClaveStorage();
  assert.equal(porDefecto.ok, true);
  if (porDefecto.ok) {
    assert.equal(porDefecto.claveStorage, 'sergio_s_edu_progreso_v2');
  }

  const porId = resolverClaveStorage(MODULO_POR_DEFECTO_ID);
  assert.equal(porId.ok, true);
  if (porId.ok) {
    assert.equal(porId.claveStorage, 'sergio_s_edu_progreso_v2');
  }
});

test('Claves namespaced para módulos de prueba y rechazo de secuestro de clave histórica', () => {
  assert.equal(
    MODULO_ALFA.claveStorage,
    `${PREFIJO_STORAGE_MODULOS_V3}:materia-prueba:modulo-alfa`
  );
  assert.equal(
    MODULO_BETA.claveStorage,
    `${PREFIJO_STORAGE_MODULOS_V3}:materia-prueba:modulo-beta`
  );
  assert.notEqual(MODULO_ALFA.claveStorage, MODULO_BETA.claveStorage);
  assert.notEqual(MODULO_ALFA.claveStorage, CLAVE_STORAGE_OPERACIONES_LEGADO);

  const secuestroClave: DescriptorModulo = {
    ...MODULO_ALFA,
    claveStorage: CLAVE_STORAGE_OPERACIONES_LEGADO,
  };
  assert.ok(validarDescriptorModulo(secuestroClave).length > 0);
  assert.equal(resolverModulo(secuestroClave).ok, false);

  const falsoLegado: DescriptorModulo = {
    ...MODULO_ALFA,
    admiteLegadoV2: true,
  };
  assert.ok(validarDescriptorModulo(falsoLegado).length > 0);

  const falsoHistorico: DescriptorModulo = {
    ...MODULO_ALFA,
    esModuloHistoricoPorDefecto: true,
  };
  assert.ok(validarDescriptorModulo(falsoHistorico).length > 0);
});

test('Independencia de almacenamiento entre dos módulos ficticios simultáneos', () => {
  const storage = crearMemoriaStorage();
  const progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  progAlfa.rondas = [crearRondaConResolucion('r-alfa', 'Ronda Alfa', 'materia-prueba', 'ej-alfa-1', 'modulo-alfa')];
  progAlfa.ronda_activa_id = 'r-alfa';

  const progBeta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-05-01T09:05:00.000Z' });
  progBeta.rondas = [crearRondaConResolucion('r-beta', 'Ronda Beta', 'materia-prueba', 'ej-beta-1', 'modulo-beta')];
  progBeta.ronda_activa_id = 'r-beta';

  assert.equal(guardarProgresoV3(progAlfa, storage, { modulo: MODULO_ALFA }).ok, true);
  assert.equal(guardarProgresoV3(progBeta, storage, { modulo: MODULO_BETA }).ok, true);

  assert.equal(storage.getItem(CLAVE_STORAGE_OPERACIONES_LEGADO), null);
  assert.ok(storage.getItem(MODULO_ALFA.claveStorage));
  assert.ok(storage.getItem(MODULO_BETA.claveStorage));

  const leidoAlfa = cargarProgresoV3(storage, { modulo: MODULO_ALFA });
  const leidoBeta = cargarProgresoV3(storage, { modulo: MODULO_BETA });
  assert.equal(leidoAlfa.progreso.moduloId, 'modulo-alfa');
  assert.equal(leidoAlfa.progreso.rondas[0].resoluciones[0].ejercicioId, 'ej-alfa-1');
  assert.equal(leidoBeta.progreso.moduloId, 'modulo-beta');
  assert.equal(leidoBeta.progreso.rondas[0].resoluciones[0].ejercicioId, 'ej-beta-1');
});

test('Escritura, lectura, JSON corrupto y reinicio completamente aislados por módulo', () => {
  const storage = crearMemoriaStorage();
  const progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  const progOp = crearProgresoV3Vacio({ ahora: '2026-05-01T09:00:00.000Z' });

  assert.equal(guardarProgresoV3(progOp, storage).ok, true);
  assert.equal(guardarProgresoV3(progAlfa, storage, { modulo: MODULO_ALFA }).ok, true);

  // Corromper únicamente la clave de Beta.
  storage.setItem(MODULO_BETA.claveStorage, '{corrupto');
  const cargaBeta = cargarProgresoV3(storage, { modulo: MODULO_BETA });
  assert.ok(cargaBeta.error);
  assert.equal(cargaBeta.rawPreservado, '{corrupto');
  assert.equal(storage.getItem(MODULO_BETA.claveStorage), '{corrupto');

  // Rechazar guardar progreso de Alfa en la clave de Beta.
  const guardadoCruzado = guardarProgresoV3(progAlfa, storage, { modulo: MODULO_BETA });
  assert.equal(guardadoCruzado.ok, false);
  assert.equal(storage.getItem(MODULO_BETA.claveStorage), '{corrupto');

  // Reiniciar únicamente Alfa: Operaciones y Beta permanecen intactos.
  const reinicio = reiniciarProgresoV3(storage, { modulo: MODULO_ALFA });
  assert.equal(reinicio.resultado.ok, true);
  assert.equal(storage.getItem(MODULO_ALFA.claveStorage), null);
  assert.ok(storage.getItem(CLAVE_STORAGE_OPERACIONES_LEGADO));
  assert.equal(storage.getItem(MODULO_BETA.claveStorage), '{corrupto');
});

test('Rechazo de importación cruzada entre módulos, v2.0.0 y rondas/banco_ref mezclados', () => {
  const progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  progAlfa.rondas = [crearRondaConResolucion('r-a', 'Ronda A', 'materia-prueba', 'ej-a', 'modulo-alfa')];
  progAlfa.ronda_activa_id = 'r-a';

  const progBeta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-05-01T09:00:00.000Z' });
  const exportAlfa = JSON.stringify(exportarProgresoJSON(progAlfa, { idsBanco: ['ej-a'] }));

  const importEnBeta = importarProgresoJSON(exportAlfa, progBeta, {
    modo: 'sustituir',
    autorizado: true,
    modulo: MODULO_BETA,
  });
  assert.equal(importEnBeta.ok, false);
  assert.equal(importEnBeta.estado, 'incompatible');

  const importEnOperaciones = importarProgresoJSON(exportAlfa, crearProgresoV3Vacio(), {
    modo: 'combinar',
  });
  assert.equal(importEnOperaciones.ok, false);
  assert.equal(importEnOperaciones.estado, 'incompatible');

  // v2.0.0 debe ser rechazado en módulos nuevos (tanto en importación como en migración/carga).
  const payloadV2 = JSON.stringify({
    version: '2.0.0',
    actualizado_en: '2026-05-01T10:00:00.000Z',
    total_respuestas: 0,
    total_aciertos: 0,
    matriz: crearMatrizVacia(),
    ultimos_registros: [],
  });
  const impV2EnAlfa = importarProgresoJSON(payloadV2, progAlfa, {
    modo: 'sustituir',
    autorizado: true,
    modulo: MODULO_ALFA,
  });
  assert.equal(impV2EnAlfa.ok, false);
  assert.equal(impV2EnAlfa.estado, 'incompatible');

  const migV2EnAlfa = migrarV2AV3(JSON.parse(payloadV2), { modulo: MODULO_ALFA });
  assert.equal(migV2EnAlfa.ok, false);

  // Carga de un v2 almacenado bajo la clave de un módulo nuevo lo preserva sin migrar.
  const storage = crearMemoriaStorage();
  storage.setItem(MODULO_ALFA.claveStorage, payloadV2);
  const cargaV2Alfa = cargarProgresoV3(storage, { modulo: MODULO_ALFA });
  assert.equal(cargaV2Alfa.migrado, false);
  assert.ok(cargaV2Alfa.error);
  assert.equal(cargaV2Alfa.rawPreservado, payloadV2);

  // Payloads mezclados (raíz de Alfa, ronda o banco_ref de Beta).
  const mezcladoRonda: ProgresoLocalV3 = {
    ...progAlfa,
    rondas: [
      ...progAlfa.rondas,
      crearRondaConResolucion('r-b', 'Ronda B', 'materia-prueba', 'ej-b', 'modulo-beta'),
    ],
  };
  assert.equal(validarPertenenciaModulo(mezcladoRonda, MODULO_ALFA).ok, false);
  const impMezclado = importarProgresoJSON(JSON.stringify(mezcladoRonda), progAlfa, {
    modo: 'combinar',
    modulo: MODULO_ALFA,
  });
  assert.equal(impMezclado.ok, false);
  assert.equal(impMezclado.estado, 'incompatible');

  const mezcladoBancoRef: ProgresoLocalV3 = {
    ...progAlfa,
    banco_ref: calcularFirmaIdsBanco(['ej-a'], 'materia-prueba', 'modulo-beta'),
  };
  assert.equal(validarPertenenciaModulo(mezcladoBancoRef, MODULO_ALFA).ok, false);
});

test('Rechazo de combinación entre módulos distintos y fusión válida dentro del mismo módulo', () => {
  const progAlfa1 = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  progAlfa1.rondas = [crearRondaConResolucion('r-a1', 'Ronda A1', 'materia-prueba', 'ej-1', 'modulo-alfa')];
  progAlfa1.ronda_activa_id = 'r-a1';

  const progAlfa2 = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:10:00.000Z' });
  progAlfa2.rondas = [crearRondaConResolucion('r-a2', 'Ronda A2', 'materia-prueba', 'ej-2', 'modulo-alfa')];
  progAlfa2.ronda_activa_id = 'r-a2';

  const progBeta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-05-01T09:10:00.000Z' });
  progBeta.rondas = [crearRondaConResolucion('r-b1', 'Ronda B1', 'materia-prueba', 'ej-3', 'modulo-beta')];
  progBeta.ronda_activa_id = 'r-b1';

  const combCruzada = combinarProgresosV3(progAlfa1, progBeta, { modulo: MODULO_ALFA });
  assert.equal(combCruzada.ok, false);
  assert.equal(combCruzada.estado, 'incompatible');

  const combSinModulo = combinarProgresosV3(progAlfa1, progBeta);
  assert.equal(combSinModulo.ok, false);
  assert.equal(combSinModulo.estado, 'incompatible');

  const combMismoModulo = combinarProgresosV3(progAlfa1, progAlfa2, { modulo: MODULO_ALFA });
  assert.equal(combMismoModulo.ok, true);
  assert.equal(combMismoModulo.progreso?.moduloId, 'modulo-alfa');
  assert.equal(combMismoModulo.progreso?.rondas.length, 2);
});

test('Importación compatible de JSON histórico de Operaciones combinadas (v3 sin moduloId y v2.0.0)', () => {
  const storage = crearMemoriaStorage();
  const baseOp = crearProgresoV3Vacio({ ahora: '2026-05-01T08:00:00.000Z' });
  assert.equal(baseOp.moduloId, undefined);
  assert.equal(baseOp.rondas[0].moduloId, undefined);

  const histOp = crearProgresoV3Vacio({ ahora: '2026-05-01T09:00:00.000Z' });
  histOp.rondas = [crearRondaConResolucion('r-op-1', 'Ronda OP 1', 'matematicas', '1eso-op-01')];
  histOp.ronda_activa_id = 'r-op-1';
  const jsonV3Historico = JSON.stringify(exportarProgresoJSON(histOp));

  const analisis = analizarArchivoImportacionProgreso(jsonV3Historico, baseOp, {
    nombreArchivo: 'historico.json',
  });
  assert.equal(analisis.ok, true);
  assert.equal(analisis.progreso?.moduloId, undefined);

  const importOk = importarProgresoJSON(jsonV3Historico, baseOp, {
    modo: 'combinar',
    adapter: storage,
    persistir: true,
  });
  assert.equal(importOk.ok, true);
  assert.ok(storage.getItem(CLAVE_STORAGE_OPERACIONES_LEGADO));

  const payloadV2 = JSON.stringify({
    version: '2.0.0',
    actualizado_en: '2026-05-01T10:00:00.000Z',
    total_respuestas: 1,
    total_aciertos: 1,
    matriz: (() => {
      const m = crearMatrizVacia();
      m.jerarquia['1eso'].aciertos = 1;
      return m;
    })(),
    ultimos_registros: [
      {
        ejercicioId: '1eso-op-02',
        curso: '1eso',
        pasoOrden: 1,
        acierto: true,
        categoria: 'jerarquia',
        timestamp: '2026-05-01T10:00:00.000Z',
      },
    ],
  });
  const importV2Ok = importarProgresoJSON(payloadV2, importOk.progreso!, {
    modo: 'combinar',
    adapter: storage,
    persistir: true,
  });
  assert.equal(importV2Ok.ok, true);
  assert.equal(importV2Ok.progreso?.moduloId, undefined);
});

test('Registros históricos sin moduloId se conservan en Operaciones y se rechazan en módulos nuevos', () => {
  const historicoSinModuloId = crearProgresoV3Vacio({ ahora: '2026-05-01T08:00:00.000Z' });
  assert.equal(Object.prototype.hasOwnProperty.call(historicoSinModuloId, 'moduloId'), false);

  assert.equal(validarPertenenciaModulo(historicoSinModuloId, MODULO_OPERACIONES_COMBINADAS).ok, true);
  assert.equal(validarPertenenciaModulo(historicoSinModuloId, MODULO_ALFA).ok, false);
  assert.equal(
    validarEstructuraProgresoV3(historicoSinModuloId, { modulo: MODULO_OPERACIONES_COMBINADAS }).errores
      .length,
    0
  );
  assert.ok(validarEstructuraProgresoV3(historicoSinModuloId, { modulo: MODULO_ALFA }).errores.length > 0);
});

test('Rechazo explícito de identificadores de módulo desconocidos en toda la capa de persistencia', () => {
  const storage = crearMemoriaStorage();
  const base = crearProgresoV3Vacio();
  const idDesconocido = 'modulo-no-registrado';

  assert.equal(resolverClaveStorage(idDesconocido).ok, false);
  assert.equal(guardarProgresoV3(base, storage, { modulo: idDesconocido }).ok, false);
  assert.ok(cargarProgresoV3(storage, { modulo: idDesconocido }).error);
  assert.equal(reiniciarProgresoV3(storage, { modulo: idDesconocido }).resultado.ok, false);
  assert.equal(combinarProgresosV3(base, base, { modulo: idDesconocido }).ok, false);
  assert.equal(
    importarProgresoJSON(JSON.stringify(base), base, {
      modo: 'combinar',
      modulo: idDesconocido,
      adapter: storage,
      persistir: true,
    }).ok,
    false
  );
  assert.equal(
    analizarArchivoImportacionProgreso(JSON.stringify(base), base, { modulo: idDesconocido }).ok,
    false
  );
  assert.ok(validarEstructuraProgresoV3(base, { modulo: idDesconocido }).errores.length > 0);
  assert.equal(migrarV2AV3(base, { modulo: idDesconocido }).ok, false);
  assert.deepEqual(storage.dump(), {});
});

test('Ausencia total de cambios en almacenamiento tras importación rechazada', () => {
  const storage = crearMemoriaStorage();
  const progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  const progBeta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-05-01T09:00:00.000Z' });
  const progOp = crearProgresoV3Vacio({ ahora: '2026-05-01T09:00:00.000Z' });

  guardarProgresoV3(progOp, storage);
  guardarProgresoV3(progAlfa, storage, { modulo: MODULO_ALFA });
  guardarProgresoV3(progBeta, storage, { modulo: MODULO_BETA });
  const snapshotAntes = storage.dump();

  const res = importarProgresoJSON(JSON.stringify(exportarProgresoJSON(progBeta)), progAlfa, {
    modo: 'sustituir',
    autorizado: true,
    modulo: MODULO_ALFA,
    adapter: storage,
    persistir: true,
  });
  assert.equal(res.ok, false);
  assert.equal(res.estado, 'incompatible');
  assert.deepEqual(storage.dump(), snapshotAntes);
});

test('Rollback ante fallo de escritura/verificación usando exclusivamente la clave namespaced del módulo', () => {
  const progAlfaInicial = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:00:00.000Z' });
  const progAlfaNuevo = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T09:10:00.000Z' });
  progAlfaNuevo.rondas = [
    crearRondaConResolucion('r-alfa-2', 'Ronda Alfa 2', 'materia-prueba', 'ej-alfa-2', 'modulo-alfa'),
  ];
  progAlfaNuevo.ronda_activa_id = 'r-alfa-2';

  const baseMap = new Map<string, string>();
  const rawOp = JSON.stringify(crearProgresoV3Vacio({ ahora: '2026-05-01T08:00:00.000Z' }));
  const rawAlfa = JSON.stringify(progAlfaInicial);
  baseMap.set(CLAVE_STORAGE_OPERACIONES_LEGADO, rawOp);
  baseMap.set(MODULO_ALFA.claveStorage, rawAlfa);

  let escrituras = 0;
  const storageFalloVerificacion: StorageAdapter = {
    getItem(key) {
      return baseMap.has(key) ? baseMap.get(key)! : null;
    },
    setItem(key, value) {
      escrituras += 1;
      if (escrituras === 1 && key === MODULO_ALFA.claveStorage) {
        // Simula truncamiento silencioso en la primera escritura.
        baseMap.set(key, value.slice(0, 12));
        return;
      }
      baseMap.set(key, value);
    },
    removeItem(key) {
      baseMap.delete(key);
    },
  };

  const res = importarProgresoJSON(JSON.stringify(progAlfaNuevo), progAlfaInicial, {
    modo: 'sustituir',
    autorizado: true,
    modulo: MODULO_ALFA,
    adapter: storageFalloVerificacion,
    persistir: true,
  });

  assert.equal(res.ok, false);
  assert.equal(baseMap.get(MODULO_ALFA.claveStorage), rawAlfa);
  assert.equal(baseMap.get(CLAVE_STORAGE_OPERACIONES_LEGADO), rawOp);
});

test('Ausencia de interferencias en rondas e historial entre dos módulos simultáneos', () => {
  const storage = crearMemoriaStorage();
  const op = crearProgresoV3Vacio({ ahora: '2026-05-01T08:00:00.000Z' });
  op.rondas = [crearRondaConResolucion('r-comun', 'Ronda común OP', 'matematicas', 'ej-comun-1')];
  op.ronda_activa_id = 'r-comun';

  const alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-05-01T08:00:00.000Z' });
  alfa.rondas = [
    crearRondaConResolucion('r-comun', 'Ronda común Alfa', 'materia-prueba', 'ej-comun-1', 'modulo-alfa'),
    crearRondaConResolucion('r-extra-alfa', 'Ronda extra Alfa', 'materia-prueba', 'ej-extra-alfa', 'modulo-alfa'),
  ];
  alfa.ronda_activa_id = 'r-extra-alfa';

  guardarProgresoV3(op, storage);
  guardarProgresoV3(alfa, storage, { modulo: MODULO_ALFA });

  const cargaOp = cargarProgresoV3(storage);
  const cargaAlfa = cargarProgresoV3(storage, { modulo: MODULO_ALFA });

  assert.equal(cargaOp.progreso.rondas.length, 1);
  assert.equal(cargaOp.progreso.rondas[0].nombre, 'Ronda común OP');
  assert.equal(cargaAlfa.progreso.rondas.length, 2);
  assert.equal(cargaAlfa.progreso.rondas[0].nombre, 'Ronda común Alfa');
  assert.equal(cargaAlfa.progreso.ronda_activa_id, 'r-extra-alfa');

  const firmaOp = calcularFirmaIdsBanco(['ej-comun-1'], 'matematicas');
  const firmaAlfa = calcularFirmaIdsBanco(['ej-comun-1'], 'materia-prueba', 'modulo-alfa');
  const firmaBeta = calcularFirmaIdsBanco(['ej-comun-1'], 'materia-prueba', 'modulo-beta');
  assert.equal(firmaOp.moduloId, undefined);
  assert.equal(firmaAlfa.moduloId, 'modulo-alfa');
  assert.notEqual(firmaAlfa.firma_ids, firmaBeta.firma_ids);
});

console.log(`\nP9 RESULTADO: ${aprobados}/${ejecutados} pruebas superadas.`);
