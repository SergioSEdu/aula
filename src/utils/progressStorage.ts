import {
  type CategoriaErrorId,
  type CursoESO,
  type ComparacionRondas,
  type DetalleCeldaMapaCalor,
  type DiagnosticoEjercicioCelda,
  type DiferenciaCategoriaRonda,
  type EstadoResolucionEjercicio,
  type EvaluacionPaso,
  type ExportacionProgresoJSON,
  type HuellaVersionBanco,
  type LegadoV2Agregado,
  type MatrizProgreso,
  type MatrizProgresoGenerica,
  type MetricasCategoriaRonda,
  type MetricasRonda,
  type ProcedenciaHuellaBanco,
  type ProgresoLocalV3,
  type ReferenciaBancoProgreso,
  type RegistroAutoevaluacion,
  type ResolucionEjercicio,
  type ResultadoAnalisisImportacion,
  type ResultadoImportacionProgreso,
  type ResumenCeldaMapaCalor,
  type ResumenEjercicioProgreso,
  type ResumenRondaProgreso,
  type RondaAprendizaje,
  type SesionMapaCalor,
  type VistaPreviaImportacionProgreso,
} from '../types/contract';
import type { MetodoEvaluacion } from '../types/actividad';
import {
  resolverPasoEstableParaEvaluacionHistorica,
  type OpcionesVerificacionVersionBanco,
} from '../adapters/operacionesCombinadasPasoIds';
import {
  CLAVE_STORAGE_OPERACIONES_LEGADO,
  MATERIA_POR_DEFECTO_ID,
  MODULO_OPERACIONES_COMBINADAS,
  esCategoriaPermitidaEnModulo,
  esCursoPermitidoEnModulo,
  resolverClaveStorageModulo,
  resolverModulo,
  resolverModuloParaProgreso,
  type DescriptorModulo,
} from '../config/modulos';

export const PROGRESO_STORAGE_KEY = CLAVE_STORAGE_OPERACIONES_LEGADO;
export const PROGRESO_SCHEMA_VERSION = '3.0.0' as const;
export const EXPORTACION_TIPO = 'aula_progreso_local' as const;
export const MATERIA_POR_DEFECTO = MATERIA_POR_DEFECTO_ID;
export const RONDA_INICIAL_ID = 'ronda-inicial';
export const RONDA_INICIAL_NOMBRE = 'Ronda inicial';
export const PRIVACIDAD_PROGRESO = 'anonimo_local_sin_datos_personales' as const;

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ResultadoOperacionStorage {
  ok: boolean;
  code?: 'quota_exceeded' | 'unavailable' | 'unknown';
  error?: string;
}

export interface ResultadoCargaProgreso {
  progreso: ProgresoLocalV3;
  migrado: boolean;
  origenVersion?: '2.0.0' | '3.0.0' | 'nuevo';
  error?: string;
  rawPreservado?: string;
}

export interface ResultadoMigracion {
  ok: boolean;
  progreso?: ProgresoLocalV3;
  error?: string;
}

export function obtenerStorageNavegador(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function resolverModuloObligatorio(modulo?: DescriptorModulo | string): DescriptorModulo {
  const res = resolverModulo(modulo);
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.modulo;
}

/**
 * Crea una matriz vacía inicializada exclusivamente con las categorías y cursos
 * declarados por el descriptor del módulo (por defecto `MODULO_OPERACIONES_COMBINADAS`).
 */
export function crearMatrizVacia(modulo?: DescriptorModulo | string): MatrizProgreso {
  const moduloDestino = resolverModuloObligatorio(modulo);
  const matriz: MatrizProgresoGenerica = {};
  for (const cat of moduloDestino.categorias) {
    const fila: Record<string, { aciertos: number; fallos: number }> = {};
    for (const curso of moduloDestino.cursos) {
      fila[curso.id] = { aciertos: 0, fallos: 0 };
    }
    matriz[cat.id] = fila;
  }
  return matriz as unknown as MatrizProgreso;
}

function clonarMatriz(
  matriz?: Partial<MatrizProgresoGenerica>,
  modulo: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): MatrizProgreso {
  const base = crearMatrizVacia(modulo) as unknown as MatrizProgresoGenerica;
  if (!matriz || typeof matriz !== 'object') return base as unknown as MatrizProgreso;
  for (const cat of modulo.categorias) {
    const fila = matriz[cat.id];
    if (!fila || typeof fila !== 'object') continue;
    for (const curso of modulo.cursos) {
      const celda = fila[curso.id];
      if (
        celda &&
        typeof celda === 'object' &&
        typeof celda.aciertos === 'number' &&
        Number.isFinite(celda.aciertos) &&
        typeof celda.fallos === 'number' &&
        Number.isFinite(celda.fallos)
      ) {
        base[cat.id][curso.id] = {
          aciertos: Math.max(0, Math.trunc(celda.aciertos)),
          fallos: Math.max(0, Math.trunc(celda.fallos)),
        };
      }
    }
  }
  return base as unknown as MatrizProgreso;
}

function sumarMatriz(
  matriz: MatrizProgresoGenerica,
  modulo: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): { respuestas: number; aciertos: number } {
  let respuestas = 0;
  let aciertos = 0;
  for (const cat of modulo.categorias) {
    const fila = matriz[cat.id];
    if (!fila) continue;
    for (const curso of modulo.cursos) {
      const c = fila[curso.id];
      if (!c) continue;
      aciertos += c.aciertos;
      respuestas += c.aciertos + c.fallos;
    }
  }
  return { respuestas, aciertos };
}

function esObjetoPlano(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function esStringNoVacio(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function esFechaISOValida(val: unknown): val is string {
  if (typeof val !== 'string' || val.trim().length === 0) return false;
  const ms = Date.parse(val);
  return Number.isFinite(ms);
}

export function esCategoriaValida(
  val: unknown,
  modulo: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): val is CategoriaErrorId {
  return esCategoriaPermitidaEnModulo(modulo, val);
}

export function esCursoValido(
  val: unknown,
  modulo: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): val is CursoESO {
  return esCursoPermitidoEnModulo(modulo, val);
}

function esEnteroNoNegativo(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0;
}

function esEnteroPositivo(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1;
}

function hashFNV1a(texto: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Resuelve la clave de almacenamiento de un módulo (histórica para Operaciones combinadas,
 * namespaced para nuevos módulos). Rechaza identificadores desconocidos o descriptores inválidos.
 */
export function resolverClaveStorage(
  modulo?: DescriptorModulo | string
): { ok: true; modulo: DescriptorModulo; claveStorage: string } | { ok: false; error: string } {
  return resolverClaveStorageModulo(modulo);
}

/**
 * Valida la pertenencia de un objeto de progreso (raíz, rondas y banco_ref) a un módulo destino.
 * Permite `moduloId` ausente exclusivamente cuando el destino es el módulo histórico por defecto.
 */
function validarPertenenciaObjetoModulo(
  entrada: Record<string, unknown>,
  moduloDestino: DescriptorModulo
): string[] {
  const errores: string[] = [];
  const esHistorico = moduloDestino.esModuloHistoricoPorDefecto;

  if (entrada.materia !== moduloDestino.materiaId) {
    errores.push(
      `El progreso pertenece a la materia "${String(entrada.materia ?? 'sin especificar')}", incompatible con "${moduloDestino.materiaId}".`
    );
  }

  if (entrada.moduloId === undefined) {
    if (!esHistorico) {
      errores.push(
        `El progreso no declara moduloId y no es compatible con el módulo "${moduloDestino.id}".`
      );
    }
  } else if (!esStringNoVacio(entrada.moduloId) || entrada.moduloId !== moduloDestino.id) {
    errores.push(
      `El progreso pertenece al módulo "${String(entrada.moduloId)}", incompatible con "${moduloDestino.id}".`
    );
  }

  if (Array.isArray(entrada.rondas)) {
    for (let i = 0; i < entrada.rondas.length; i++) {
      const r = entrada.rondas[i];
      if (!esObjetoPlano(r)) continue;
      if (r.materia !== moduloDestino.materiaId) {
        errores.push(
          `rondas[${i}].materia ("${String(r.materia ?? 'sin especificar')}") es incompatible con "${moduloDestino.materiaId}".`
        );
      }
      if (r.moduloId === undefined) {
        if (!esHistorico) {
          errores.push(
            `rondas[${i}] no declara moduloId y no es compatible con el módulo "${moduloDestino.id}".`
          );
        }
      } else if (!esStringNoVacio(r.moduloId) || r.moduloId !== moduloDestino.id) {
        errores.push(
          `rondas[${i}].moduloId ("${String(r.moduloId)}") es incompatible con "${moduloDestino.id}".`
        );
      }
    }
  }

  if (esObjetoPlano(entrada.banco_ref)) {
    if (entrada.banco_ref.materia !== moduloDestino.materiaId) {
      errores.push(
        `banco_ref.materia ("${String(entrada.banco_ref.materia ?? 'sin especificar')}") es incompatible con "${moduloDestino.materiaId}".`
      );
    }
    if (entrada.banco_ref.moduloId === undefined) {
      if (!esHistorico) {
        errores.push(
          `banco_ref no declara moduloId y no es compatible con el módulo "${moduloDestino.id}".`
        );
      }
    } else if (
      !esStringNoVacio(entrada.banco_ref.moduloId) ||
      entrada.banco_ref.moduloId !== moduloDestino.id
    ) {
      errores.push(
        `banco_ref.moduloId ("${String(entrada.banco_ref.moduloId)}") es incompatible con "${moduloDestino.id}".`
      );
    }
  }

  return errores;
}

export function validarPertenenciaModulo(
  progreso: ProgresoLocalV3,
  moduloDestino: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): { ok: boolean; errores: string[] } {
  const errores = validarPertenenciaObjetoModulo(
    progreso as unknown as Record<string, unknown>,
    moduloDestino
  );
  return { ok: errores.length === 0, errores };
}

/**
 * Calcula una huella determinista de los IDs del banco (sin dependencias externas,
 * idéntica en navegador y Node).
 */
export function calcularFirmaIdsBanco(
  ids: Iterable<string>,
  materia = MATERIA_POR_DEFECTO,
  moduloId?: string
): ReferenciaBancoProgreso {
  const ordenados = Array.from(new Set(ids)).sort();
  const payload = moduloId
    ? `${materia}::${moduloId}::${ordenados.length}::${ordenados.join('|')}`
    : `${materia}::${ordenados.length}::${ordenados.join('|')}`;
  // Doble pase para reducir colisiones manteniendo el cálculo ligero.
  const h1 = hashFNV1a(payload);
  const h2 = hashFNV1a([...payload].reverse().join(''));
  return {
    materia,
    ...(moduloId ? { moduloId } : {}),
    total_ejercicios: ordenados.length,
    firma_ids: `fnv1a-${h1}${h2}`,
  };
}

let contadorLocal = 0;

function generarId(prefijo: string): string {
  contadorLocal += 1;
  const aleatorio = Math.random().toString(36).slice(2, 10);
  return `${prefijo}-${Date.now().toString(36)}-${contadorLocal.toString(36)}-${aleatorio}`;
}

export function crearRonda(
  nombre: string,
  opciones?: { id?: string; materia?: string; moduloId?: string; creada_en?: string }
): RondaAprendizaje {
  return {
    id: opciones?.id ?? generarId('ronda'),
    nombre: nombre.trim() || 'Nueva ronda',
    materia: opciones?.materia ?? MATERIA_POR_DEFECTO,
    ...(opciones?.moduloId !== undefined ? { moduloId: opciones.moduloId } : {}),
    creada_en: opciones?.creada_en ?? new Date().toISOString(),
    resoluciones: [],
    evaluaciones_historicas: [],
  };
}

export function crearProgresoV3Vacio(opciones?: {
  materia?: string;
  modulo?: DescriptorModulo | string;
  moduloId?: string;
  banco_ref?: ReferenciaBancoProgreso;
  ahora?: string;
}): ProgresoLocalV3 {
  let moduloResuelto: DescriptorModulo | undefined;
  if (opciones?.modulo !== undefined) {
    const resMod = resolverModulo(opciones.modulo);
    if (!resMod.ok) {
      throw new Error(resMod.error);
    }
    moduloResuelto = resMod.modulo;
  }

  const ahora = opciones?.ahora ?? new Date().toISOString();
  const materia = moduloResuelto?.materiaId ?? opciones?.materia ?? MATERIA_POR_DEFECTO;
  const moduloIdExplicito =
    opciones?.moduloId ??
    (moduloResuelto && !moduloResuelto.esModuloHistoricoPorDefecto
      ? moduloResuelto.id
      : undefined);

  const rondaInicial = crearRonda(RONDA_INICIAL_NOMBRE, {
    id: RONDA_INICIAL_ID,
    materia,
    ...(moduloIdExplicito !== undefined ? { moduloId: moduloIdExplicito } : {}),
    creada_en: ahora,
  });
  return {
    version: PROGRESO_SCHEMA_VERSION,
    materia,
    ...(moduloIdExplicito !== undefined ? { moduloId: moduloIdExplicito } : {}),
    actualizado_en: ahora,
    ronda_activa_id: rondaInicial.id,
    rondas: [rondaInicial],
    ...(opciones?.banco_ref ? { banco_ref: opciones.banco_ref } : {}),
  };
}

/**
 * Genera un ID determinista para registros históricos v2.0.0 de modo que
 * migraciones repetidas sobre los mismos datos sean estrictamente idempotentes.
 */
function generarIdEvaluacionV2(reg: RegistroAutoevaluacion, indice: number): string {
  const clave = [
    reg.ejercicioId,
    reg.curso,
    reg.pasoOrden,
    reg.categoria,
    reg.acierto ? '1' : '0',
    reg.timestamp,
    indice,
  ].join('|');
  return `v2hist-${hashFNV1a(clave)}-${indice}`;
}

function esRegistroV2Valido(val: unknown): val is RegistroAutoevaluacion {
  if (!esObjetoPlano(val)) return false;
  return (
    esStringNoVacio(val.ejercicioId) &&
    esCursoValido(val.curso) &&
    esEnteroPositivo(val.pasoOrden) &&
    typeof val.acierto === 'boolean' &&
    esCategoriaValida(val.categoria) &&
    esFechaISOValida(val.timestamp)
  );
}

/**
 * Migra de forma segura e idempotente un objeto v2.0.0 (o ya v3.0.0) al esquema v3.0.0.
 * Nunca fabrica resoluciones inexistentes para datos históricos v2.
 */
export function migrarV2AV3(
  entrada: unknown,
  opciones?: {
    ahora?: string;
    materia?: string;
    modulo?: DescriptorModulo | string;
    banco_ref?: ReferenciaBancoProgreso;
  }
): ResultadoMigracion {
  if (!esObjetoPlano(entrada)) {
    return { ok: false, error: 'El contenido almacenado no es un objeto JSON válido.' };
  }

  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    return { ok: false, error: resMod.error };
  }
  const moduloDestino = resMod.modulo;

  // Idempotencia: si ya es v3.0.0 válido, validar y devolver copia normalizada sin duplicados.
  if (entrada.version === PROGRESO_SCHEMA_VERSION) {
    const validacion = validarEstructuraProgresoV3(entrada, { modulo: moduloDestino });
    if (validacion.errores.length > 0) {
      return {
        ok: false,
        error: `Estructura v3.0.0 inválida: ${validacion.errores[0]}`,
      };
    }
    return {
      ok: true,
      progreso: clonarProgresoV3(entrada as unknown as ProgresoLocalV3),
    };
  }

  // Comprobar compatibilidad con v2.0.0 (version === '2.0.0' o estructura legacy con matriz).
  if (entrada.version !== undefined && entrada.version !== '2.0.0') {
    return {
      ok: false,
      error: `Versión de progreso no compatible para migración: ${String(entrada.version)}.`,
    };
  }

  if (!moduloDestino.admiteLegadoV2) {
    return {
      ok: false,
      error: `El módulo "${moduloDestino.id}" no admite registros heredados v2.0.0.`,
    };
  }

  if (!esObjetoPlano(entrada.matriz)) {
    return {
      ok: false,
      error: 'El registro v2.0.0 carece de la matriz de progreso requerida.',
    };
  }

  const ahora = opciones?.ahora ?? new Date().toISOString();
  const materia = opciones?.materia ?? MATERIA_POR_DEFECTO;
  const actualizadoEn = esFechaISOValida(entrada.actualizado_en)
    ? entrada.actualizado_en
    : ahora;

  const matrizV2 = clonarMatriz(
    entrada.matriz as Partial<MatrizProgresoGenerica>,
    moduloDestino
  );
  const sumasMatriz = sumarMatriz(
    matrizV2 as unknown as MatrizProgresoGenerica,
    moduloDestino
  );

  const totalRespuestas =
    typeof entrada.total_respuestas === 'number' &&
    Number.isFinite(entrada.total_respuestas) &&
    entrada.total_respuestas >= 0
      ? Math.trunc(entrada.total_respuestas)
      : sumasMatriz.respuestas;

  const totalAciertos =
    typeof entrada.total_aciertos === 'number' &&
    Number.isFinite(entrada.total_aciertos) &&
    entrada.total_aciertos >= 0
      ? Math.trunc(entrada.total_aciertos)
      : sumasMatriz.aciertos;

  const rawRegistros = Array.isArray(entrada.ultimos_registros)
    ? entrada.ultimos_registros
    : [];

  const evaluacionesHistoricas: EvaluacionPaso[] = [];
  const idsVistos = new Set<string>();

  for (let i = 0; i < rawRegistros.length; i++) {
    const item = rawRegistros[i];
    if (!esRegistroV2Valido(item)) {
      return {
        ok: false,
        error: `Registro histórico v2.0.0 corrupto en la posición ${i}.`,
      };
    }
    const id = generarIdEvaluacionV2(item, i);
    if (idsVistos.has(id)) continue;
    idsVistos.add(id);
    evaluacionesHistoricas.push({
      id,
      resolucionId: null,
      ejercicioId: item.ejercicioId,
      curso: item.curso,
      pasoOrden: item.pasoOrden,
      categoria: item.categoria,
      acierto: item.acierto,
      timestamp: item.timestamp,
      rondaId: RONDA_INICIAL_ID,
      origen: 'migracion_v2',
    });
  }

  // Conservar orden cronológico ascendente dentro de evaluaciones_historicas.
  evaluacionesHistoricas.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  // Calcular remanente agregado no cubierto por el detalle de ultimos_registros.
  const respuestasConDetalle = evaluacionesHistoricas.length;
  const respuestasSinDetalle = Math.max(0, totalRespuestas - respuestasConDetalle);

  let legadoV2: LegadoV2Agregado | undefined;
  if (totalRespuestas > 0 || sumasMatriz.respuestas > 0 || respuestasConDetalle > 0) {
    legadoV2 = {
      etiqueta:
        respuestasSinDetalle > 0
          ? 'Datos agregados heredados de v2.0.0 (no constituyen historial individual completo).'
          : 'Resumen agregado heredado de v2.0.0.',
      origen_version: '2.0.0',
      migrado_en: ahora,
      total_respuestas: totalRespuestas,
      total_aciertos: totalAciertos,
      matriz: matrizV2,
      registros_migrados_con_detalle: respuestasConDetalle,
      total_respuestas_sin_detalle: respuestasSinDetalle,
    };
  }

  const rondaInicial: RondaAprendizaje = {
    id: RONDA_INICIAL_ID,
    nombre: RONDA_INICIAL_NOMBRE,
    materia,
    creada_en: actualizadoEn,
    resoluciones: [],
    evaluaciones_historicas: evaluacionesHistoricas,
    ...(legadoV2 ? { legado_v2_agregado: legadoV2 } : {}),
  };

  const progreso: ProgresoLocalV3 = {
    version: PROGRESO_SCHEMA_VERSION,
    materia,
    actualizado_en: actualizadoEn,
    ronda_activa_id: rondaInicial.id,
    rondas: [rondaInicial],
    ...(opciones?.banco_ref ? { banco_ref: opciones.banco_ref } : {}),
  };

  return { ok: true, progreso };
}

function esEvaluacionMigradaV2(ev: EvaluacionPaso): boolean {
  if (ev.origen === 'migracion_v2') return true;
  if (ev.origen === 'shim_legado') return false;
  // Retrocompatibilidad con migraciones v3 previas a la Fase P3.2 sin campo `origen`.
  return ev.resolucionId === null && ev.id.startsWith('v2hist-');
}

function clonarEvaluacion(ev: EvaluacionPaso): EvaluacionPaso {
  return {
    id: ev.id,
    resolucionId: ev.resolucionId,
    ejercicioId: ev.ejercicioId,
    curso: ev.curso,
    pasoOrden: ev.pasoOrden,
    categoria: ev.categoria,
    acierto: ev.acierto,
    timestamp: ev.timestamp,
    rondaId: ev.rondaId,
    ...(ev.origen !== undefined ? { origen: ev.origen } : {}),
    ...(ev.pasoId !== undefined ? { pasoId: ev.pasoId } : {}),
    ...(ev.metodoEvaluacion !== undefined ? { metodoEvaluacion: ev.metodoEvaluacion } : {}),
    ...(ev.evaluadorId !== undefined ? { evaluadorId: ev.evaluadorId } : {}),
  };
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const FIRMA_CONTENIDO_BANCO_RE = /^fb-[a-f0-9]{32}$/;
const FIRMA_CONTENIDO_EJERCICIO_RE = /^fe-[a-f0-9]{32}$/;

function clonarHuellaBanco(
  huella?: HuellaVersionBanco,
  forzarImportado = false
): HuellaVersionBanco | undefined {
  if (!huella) return undefined;
  const procedenciaEfectiva = forzarImportado ? ('importado' as const) : huella.procedencia;
  return {
    ...(huella.sha256Banco !== undefined ? { sha256Banco: huella.sha256Banco } : {}),
    ...(huella.firmaContenidoBanco !== undefined
      ? { firmaContenidoBanco: huella.firmaContenidoBanco }
      : {}),
    ...(huella.firmaContenidoEjercicio !== undefined
      ? { firmaContenidoEjercicio: huella.firmaContenidoEjercicio }
      : {}),
    ...(procedenciaEfectiva !== undefined ? { procedencia: procedenciaEfectiva } : {}),
  };
}

function clonarReferenciaBanco(
  ref?: ReferenciaBancoProgreso,
  forzarImportado = false
): ReferenciaBancoProgreso | undefined {
  if (!ref) return undefined;
  // Solo se etiqueta como 'importado' cuando existen huellas estructurales o procedencia declarada,
  // evitando alterar referencias históricas puras que únicamente contienen firma_ids.
  const tieneMetadatosHuella =
    ref.sha256Banco !== undefined ||
    ref.firmaContenidoBanco !== undefined ||
    ref.procedencia !== undefined;
  const procedenciaEfectiva =
    forzarImportado && tieneMetadatosHuella ? ('importado' as const) : ref.procedencia;
  return {
    materia: ref.materia,
    ...(ref.moduloId !== undefined ? { moduloId: ref.moduloId } : {}),
    total_ejercicios: ref.total_ejercicios,
    firma_ids: ref.firma_ids,
    ...(ref.sha256Banco !== undefined ? { sha256Banco: ref.sha256Banco } : {}),
    ...(ref.firmaContenidoBanco !== undefined
      ? { firmaContenidoBanco: ref.firmaContenidoBanco }
      : {}),
    ...(procedenciaEfectiva !== undefined ? { procedencia: procedenciaEfectiva } : {}),
  };
}

function degradarProcedenciaExternaProgreso(progreso: ProgresoLocalV3): ProgresoLocalV3 {
  const copia = clonarProgresoV3(progreso);
  if (copia.banco_ref) {
    copia.banco_ref = clonarReferenciaBanco(copia.banco_ref, true);
  }
  for (const ronda of copia.rondas) {
    for (const res of ronda.resoluciones) {
      if (res.huellaBanco) {
        res.huellaBanco = clonarHuellaBanco(res.huellaBanco, true);
      }
    }
  }
  return copia;
}

function validarCamposHuella(
  val: Record<string, unknown>,
  ruta: string,
  errores: string[],
  permitirEjercicio: boolean
): void {
  if (val.sha256Banco !== undefined) {
    if (typeof val.sha256Banco !== 'string' || !SHA256_HEX_RE.test(val.sha256Banco)) {
      errores.push(`${ruta}.sha256Banco inválido (se esperaba SHA-256 hexadecimal de 64 caracteres).`);
    }
  }
  if (val.firmaContenidoBanco !== undefined) {
    if (
      typeof val.firmaContenidoBanco !== 'string' ||
      !FIRMA_CONTENIDO_BANCO_RE.test(val.firmaContenidoBanco)
    ) {
      errores.push(`${ruta}.firmaContenidoBanco inválido (formato esperado fb-<32hex>).`);
    }
  }
  if (permitirEjercicio && val.firmaContenidoEjercicio !== undefined) {
    if (
      typeof val.firmaContenidoEjercicio !== 'string' ||
      !FIRMA_CONTENIDO_EJERCICIO_RE.test(val.firmaContenidoEjercicio)
    ) {
      errores.push(`${ruta}.firmaContenidoEjercicio inválido (formato esperado fe-<32hex>).`);
    }
  }
  if (
    val.procedencia !== undefined &&
    val.procedencia !== 'runtime_local' &&
    val.procedencia !== 'importado'
  ) {
    errores.push(`${ruta}.procedencia inválido.`);
  }
}

function clonarResolucion(
  res: ResolucionEjercicio,
  forzarImportado = false
): ResolucionEjercicio {
  const huella = clonarHuellaBanco(res.huellaBanco, forzarImportado);
  return {
    id: res.id,
    ejercicioId: res.ejercicioId,
    curso: res.curso,
    rondaId: res.rondaId,
    iniciada_en: res.iniciada_en,
    ...(res.finalizada_en !== undefined ? { finalizada_en: res.finalizada_en } : {}),
    pasos_esperados: res.pasos_esperados,
    ...(huella ? { huellaBanco: huella } : {}),
    evaluaciones: res.evaluaciones.map(clonarEvaluacion),
  };
}

function clonarRonda(ronda: RondaAprendizaje, forzarImportado = false): RondaAprendizaje {
  return {
    id: ronda.id,
    nombre: ronda.nombre,
    materia: ronda.materia,
    ...(ronda.moduloId !== undefined ? { moduloId: ronda.moduloId } : {}),
    creada_en: ronda.creada_en,
    ...(ronda.cerrada_en !== undefined ? { cerrada_en: ronda.cerrada_en } : {}),
    resoluciones: ronda.resoluciones.map((res) => clonarResolucion(res, forzarImportado)),
    evaluaciones_historicas: ronda.evaluaciones_historicas.map(clonarEvaluacion),
    ...(ronda.legado_v2_agregado
      ? {
          legado_v2_agregado: {
            etiqueta: ronda.legado_v2_agregado.etiqueta,
            origen_version: ronda.legado_v2_agregado.origen_version,
            migrado_en: ronda.legado_v2_agregado.migrado_en,
            total_respuestas: ronda.legado_v2_agregado.total_respuestas,
            total_aciertos: ronda.legado_v2_agregado.total_aciertos,
            matriz: clonarMatriz(
              ronda.legado_v2_agregado.matriz as unknown as Partial<MatrizProgresoGenerica>,
              MODULO_OPERACIONES_COMBINADAS
            ),
            registros_migrados_con_detalle:
              ronda.legado_v2_agregado.registros_migrados_con_detalle,
            total_respuestas_sin_detalle: ronda.legado_v2_agregado.total_respuestas_sin_detalle,
          },
        }
      : {}),
  };
}

export function clonarProgresoV3(progreso: ProgresoLocalV3): ProgresoLocalV3 {
  return {
    version: progreso.version,
    materia: progreso.materia,
    ...(progreso.moduloId !== undefined ? { moduloId: progreso.moduloId } : {}),
    actualizado_en: progreso.actualizado_en,
    ronda_activa_id: progreso.ronda_activa_id,
    rondas: progreso.rondas.map((r) => clonarRonda(r, false)),
    ...(progreso.banco_ref
      ? { banco_ref: clonarReferenciaBanco(progreso.banco_ref) }
      : {}),
  };
}

function esErrorCuota(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('quota'))
  );
}

export function guardarProgresoV3(
  progreso: ProgresoLocalV3,
  adapter?: StorageAdapter | null,
  opciones?: { modulo?: DescriptorModulo | string }
): ResultadoOperacionStorage {
  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    return {
      ok: false,
      code: 'unknown',
      error: resMod.error,
    };
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    return {
      ok: false,
      code: 'unknown',
      error: pertenencia.errores[0],
    };
  }

  const storage = adapter === undefined ? obtenerStorageNavegador() : adapter;
  if (!storage) {
    return {
      ok: false,
      code: 'unavailable',
      error: 'El almacenamiento local no está disponible en este entorno.',
    };
  }
  try {
    storage.setItem(moduloDestino.claveStorage, JSON.stringify(progreso));
    return { ok: true };
  } catch (err) {
    if (esErrorCuota(err)) {
      return {
        ok: false,
        code: 'quota_exceeded',
        error:
          'No queda espacio suficiente en el almacenamiento local del navegador. Exporta tu progreso en JSON antes de continuar.',
      };
    }
    return {
      ok: false,
      code: 'unknown',
      error: err instanceof Error ? err.message : 'Error al guardar el progreso local.',
    };
  }
}

export function cargarProgresoV3(
  adapter?: StorageAdapter | null,
  opciones?: {
    ahora?: string;
    materia?: string;
    modulo?: DescriptorModulo | string;
    banco_ref?: ReferenciaBancoProgreso;
  }
): ResultadoCargaProgreso {
  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    return {
      progreso: crearProgresoV3Vacio({
        ahora: opciones?.ahora,
        materia: opciones?.materia,
        banco_ref: opciones?.banco_ref,
      }),
      migrado: false,
      origenVersion: 'nuevo',
      error: resMod.error,
    };
  }
  const moduloDestino = resMod.modulo;
  const opcionesVacio = {
    ahora: opciones?.ahora,
    materia: moduloDestino.materiaId,
    modulo: moduloDestino,
    banco_ref: opciones?.banco_ref,
  };

  const storage = adapter === undefined ? obtenerStorageNavegador() : adapter;
  if (!storage) {
    return {
      progreso: crearProgresoV3Vacio(opcionesVacio),
      migrado: false,
      origenVersion: 'nuevo',
      error: 'Almacenamiento local no disponible.',
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(moduloDestino.claveStorage);
  } catch (err) {
    return {
      progreso: crearProgresoV3Vacio(opcionesVacio),
      migrado: false,
      origenVersion: 'nuevo',
      error: err instanceof Error ? err.message : 'No se pudo leer el almacenamiento local.',
    };
  }

  if (raw === null || raw.trim() === '') {
    return {
      progreso: crearProgresoV3Vacio(opcionesVacio),
      migrado: false,
      origenVersion: 'nuevo',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Nunca sobrescribir ni borrar el contenido original corrupto.
    return {
      progreso: crearProgresoV3Vacio(opcionesVacio),
      migrado: false,
      error: 'El progreso guardado está dañado (JSON inválido). Se ha conservado intacto sin sobrescribirlo.',
      rawPreservado: raw,
    };
  }

  const migracion = migrarV2AV3(parsed, opcionesVacio);
  if (!migracion.ok || !migracion.progreso) {
    // Conservar intacto el contenido original.
    return {
      progreso: crearProgresoV3Vacio(opcionesVacio),
      migrado: false,
      error: migracion.error ?? 'No se pudo migrar el progreso almacenado.',
      rawPreservado: raw,
    };
  }

  const eraV3 = esObjetoPlano(parsed) && parsed.version === PROGRESO_SCHEMA_VERSION;
  if (!eraV3) {
    const guardado = guardarProgresoV3(migracion.progreso, storage, { modulo: moduloDestino });
    if (!guardado.ok) {
      return {
        progreso: migracion.progreso,
        migrado: false,
        origenVersion: '2.0.0',
        error: guardado.error,
        rawPreservado: raw,
      };
    }
    return {
      progreso: migracion.progreso,
      migrado: true,
      origenVersion: '2.0.0',
    };
  }

  return {
    progreso: migracion.progreso,
    migrado: false,
    origenVersion: '3.0.0',
  };
}

export function reiniciarProgresoV3(
  adapter?: StorageAdapter | null,
  opciones?: { modulo?: DescriptorModulo | string }
): {
  progreso: ProgresoLocalV3;
  resultado: ResultadoOperacionStorage;
} {
  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    return {
      progreso: crearProgresoV3Vacio(),
      resultado: {
        ok: false,
        code: 'unknown',
        error: resMod.error,
      },
    };
  }
  const moduloDestino = resMod.modulo;
  const storage = adapter === undefined ? obtenerStorageNavegador() : adapter;
  const vacio = crearProgresoV3Vacio({ modulo: moduloDestino });
  if (!storage) {
    return {
      progreso: vacio,
      resultado: {
        ok: false,
        code: 'unavailable',
        error: 'El almacenamiento local no está disponible.',
      },
    };
  }
  try {
    storage.removeItem(moduloDestino.claveStorage);
    return { progreso: vacio, resultado: { ok: true } };
  } catch (err) {
    return {
      progreso: vacio,
      resultado: {
        ok: false,
        code: 'unknown',
        error: err instanceof Error ? err.message : 'No se pudo reiniciar el progreso local.',
      },
    };
  }
}

export function obtenerRondaActiva(progreso: ProgresoLocalV3): RondaAprendizaje {
  const encontrada = progreso.rondas.find((r) => r.id === progreso.ronda_activa_id);
  return encontrada ?? progreso.rondas[0];
}

export function agregarRonda(
  progreso: ProgresoLocalV3,
  nombre: string,
  opciones?: { activar?: boolean; id?: string; creada_en?: string; cerrarAnterior?: boolean }
): { progreso: ProgresoLocalV3; ronda: RondaAprendizaje } {
  const copia = clonarProgresoV3(progreso);
  const ahora = opciones?.creada_en ?? new Date().toISOString();
  if (opciones?.cerrarAnterior) {
    const actual = copia.rondas.find((r) => r.id === copia.ronda_activa_id);
    if (actual && !actual.cerrada_en) {
      actual.cerrada_en = ahora;
    }
  }
  const nueva = crearRonda(nombre, {
    id: opciones?.id,
    materia: copia.materia,
    ...(copia.moduloId !== undefined ? { moduloId: copia.moduloId } : {}),
    creada_en: ahora,
  });
  copia.rondas.push(nueva);
  if (opciones?.activar !== false) {
    copia.ronda_activa_id = nueva.id;
  }
  copia.actualizado_en = ahora;
  return { progreso: copia, ronda: nueva };
}

export function iniciarResolucion(
  progreso: ProgresoLocalV3,
  params: {
    ejercicioId: string;
    curso: CursoESO | (string & {});
    pasosEsperados: number;
    rondaId?: string;
    id?: string;
    iniciada_en?: string;
    modulo?: DescriptorModulo | string;
    huellaBanco?: HuellaVersionBanco;
  }
): { progreso: ProgresoLocalV3; resolucion: ResolucionEjercicio } {
  const resMod = resolverModuloParaProgreso(progreso, params.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }
  if (!esCursoPermitidoEnModulo(moduloDestino, params.curso)) {
    throw new Error(
      `El curso "${String(params.curso)}" no está permitido en el módulo "${moduloDestino.id}".`
    );
  }
  if (params.huellaBanco !== undefined) {
    const erroresHuella: string[] = [];
    validarCamposHuella(
      params.huellaBanco as unknown as Record<string, unknown>,
      'huellaBanco',
      erroresHuella,
      true
    );
    if (erroresHuella.length > 0) {
      throw new Error(erroresHuella[0]);
    }
  }

  const copia = clonarProgresoV3(progreso);
  const rondaId = params.rondaId ?? copia.ronda_activa_id;
  let ronda = copia.rondas.find((r) => r.id === rondaId);
  if (!ronda) {
    ronda = crearRonda(RONDA_INICIAL_NOMBRE, {
      id: rondaId,
      materia: copia.materia,
      ...(copia.moduloId !== undefined ? { moduloId: copia.moduloId } : {}),
      creada_en: params.iniciada_en,
    });
    copia.rondas.push(ronda);
  }
  const ahora = params.iniciada_en ?? new Date().toISOString();
  const huellaClonada = clonarHuellaBanco(params.huellaBanco);
  const resolucion: ResolucionEjercicio = {
    id: params.id ?? generarId('res'),
    ejercicioId: params.ejercicioId,
    curso: params.curso as CursoESO,
    rondaId: ronda.id,
    iniciada_en: ahora,
    pasos_esperados: Math.max(1, Math.trunc(params.pasosEsperados)),
    ...(huellaClonada ? { huellaBanco: huellaClonada } : {}),
    evaluaciones: [],
  };
  ronda.resoluciones.push(resolucion);
  copia.actualizado_en = ahora;
  return { progreso: copia, resolucion };
}

export type ClasificacionEvaluacionPaso =
  | {
      tipo: 'estable';
      pasoId: string;
      claveAgrupacion: string;
      origenResolucion: 'paso_id_estable' | 'alias_p11b_verificado' | 'historico_orden_verificado';
      aliasLegado?: string;
    }
  | {
      tipo: 'alias_no_verificado';
      aliasLegado: string;
      claveAgrupacion: string;
    }
  | {
      tipo: 'historico_orden';
      pasoOrden: number;
      claveAgrupacion: string;
    };

const MARCA_VERIFICACION_INTERNA = Symbol('aula_verificacion_banco_interna');

/**
 * Evidencia sellada en memoria (no serializable en JSON) para uso exclusivo
 * de comprobaciones internas controladas con hashes calculados independientemente.
 * Ningún objeto procedente de JSON importado o de `resolucion.huellaBanco` puede
 * suplantar esta marca.
 */
export interface EvidenciaVerificacionBancoInterna extends OpcionesVerificacionVersionBanco {
  readonly [MARCA_VERIFICACION_INTERNA]: true;
}

export function crearVerificacionBancoInterna(
  opciones: OpcionesVerificacionVersionBanco
): EvidenciaVerificacionBancoInterna {
  if (
    'procedencia' in (opciones as Record<string, unknown>) &&
    (opciones as Record<string, unknown>).procedencia !== undefined &&
    (opciones as Record<string, unknown>).procedencia !== 'runtime_local'
  ) {
    throw new Error('No se puede crear evidencia interna de verificación desde datos importados.');
  }
  const evidencia: OpcionesVerificacionVersionBanco & {
    [MARCA_VERIFICACION_INTERNA]: true;
  } = {
    ...(opciones.sha256Banco !== undefined ? { sha256Banco: opciones.sha256Banco } : {}),
    ...(opciones.firmaContenidoBanco !== undefined
      ? { firmaContenidoBanco: opciones.firmaContenidoBanco }
      : {}),
    ...(opciones.firmaContenidoEjercicio !== undefined
      ? { firmaContenidoEjercicio: opciones.firmaContenidoEjercicio }
      : {}),
    ...(opciones.ejercicioId !== undefined ? { ejercicioId: opciones.ejercicioId } : {}),
    [MARCA_VERIFICACION_INTERNA]: true,
  };
  return Object.freeze(evidencia);
}

function esEvidenciaVerificacionBancoInterna(
  valor: unknown
): valor is EvidenciaVerificacionBancoInterna {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    (valor as Record<PropertyKey, unknown>)[MARCA_VERIFICACION_INTERNA] === true
  );
}

export interface OpcionesClasificacionResolucion {
  /**
   * Evidencia interna sellada y no serializable de versión del banco original.
   * Nunca debe construirse a partir de archivos JSON externos ni de huellas importadas.
   */
  verificacionBanco?: EvidenciaVerificacionBancoInterna;
}

export interface EvaluacionesClasificadasResolucion {
  /** Evaluaciones que cuentan para el estado actual y métricas de pasos evaluados. */
  actuales: Map<string, EvaluacionPaso>;
  /** Evaluaciones históricas cuya correspondencia con un paso actual no puede demostrarse. */
  historicasNoVerificadas: EvaluacionPaso[];
  /** Historial cronológico agrupado por clave de paso actual (`id:<pasoId>` o `orden:<N>` en legado puro). */
  historialPorClave: Map<string, EvaluacionPaso[]>;
  /** Clasificación individual de cada evaluación por `ev.id`. */
  clasificacionesPorEvalId: Map<string, ClasificacionEvaluacionPaso>;
  /** Alias históricos que fueron verificados y vinculados a un `pasoId` estable. */
  aliasesVerificadosPorPasoId: Map<string, string[]>;
}

/**
 * Clasifica una evaluación dentro de su resolución aplicando la regla de procedencia:
 * - Solo acepta `opciones.verificacionBanco` si posee la marca interna no serializable
 *   emitida por `crearVerificacionBancoInterna` (rechazando objetos planos o importados).
 * - Solo utiliza `resolucion.huellaBanco` como verificación automática cuando
 *   `procedencia === 'runtime_local'` (nunca para huellas `'importado'` o sin procedencia).
 * - Nunca utiliza `banco_ref.firma_ids`.
 */
export function clasificarEvaluacionResolucion(
  ev: EvaluacionPaso,
  resolucion: Pick<ResolucionEjercicio, 'ejercicioId' | 'huellaBanco'>,
  opciones?: OpcionesClasificacionResolucion
): ClasificacionEvaluacionPaso {
  const verificacionInterna = esEvidenciaVerificacionBancoInterna(opciones?.verificacionBanco)
    ? opciones.verificacionBanco
    : undefined;
  const verificacionEfectiva: OpcionesVerificacionVersionBanco | undefined = verificacionInterna
    ? {
        ...(verificacionInterna.sha256Banco !== undefined
          ? { sha256Banco: verificacionInterna.sha256Banco }
          : {}),
        ...(verificacionInterna.firmaContenidoBanco !== undefined
          ? { firmaContenidoBanco: verificacionInterna.firmaContenidoBanco }
          : {}),
        ...(verificacionInterna.firmaContenidoEjercicio !== undefined
          ? { firmaContenidoEjercicio: verificacionInterna.firmaContenidoEjercicio }
          : {}),
        ejercicioId: verificacionInterna.ejercicioId ?? ev.ejercicioId,
      }
    : resolucion.huellaBanco && resolucion.huellaBanco.procedencia === 'runtime_local'
    ? {
        ...(resolucion.huellaBanco.sha256Banco !== undefined
          ? { sha256Banco: resolucion.huellaBanco.sha256Banco }
          : {}),
        ...(resolucion.huellaBanco.firmaContenidoBanco !== undefined
          ? { firmaContenidoBanco: resolucion.huellaBanco.firmaContenidoBanco }
          : {}),
        ...(resolucion.huellaBanco.firmaContenidoEjercicio !== undefined
          ? { firmaContenidoEjercicio: resolucion.huellaBanco.firmaContenidoEjercicio }
          : {}),
        ejercicioId: resolucion.ejercicioId,
      }
    : undefined;

  const res = resolverPasoEstableParaEvaluacionHistorica(ev, verificacionEfectiva);
  if (res.estado === 'paso_id_estable') {
    return {
      tipo: 'estable',
      pasoId: res.pasoId,
      claveAgrupacion: res.claveAgrupacion,
      origenResolucion: 'paso_id_estable',
    };
  }
  if (res.estado === 'alias_p11b_resuelto') {
    return {
      tipo: 'estable',
      pasoId: res.pasoId,
      claveAgrupacion: res.claveAgrupacion,
      origenResolucion: 'alias_p11b_verificado',
      aliasLegado: res.aliasLegado,
    };
  }
  if (res.estado === 'historico_orden_resuelto') {
    return {
      tipo: 'estable',
      pasoId: res.pasoId,
      claveAgrupacion: res.claveAgrupacion,
      origenResolucion: 'historico_orden_verificado',
    };
  }
  if (res.estado === 'alias_p11b_sin_verificar') {
    return {
      tipo: 'alias_no_verificado',
      aliasLegado: res.aliasLegado,
      claveAgrupacion: res.claveAgrupacion,
    };
  }
  return {
    tipo: 'historico_orden',
    pasoOrden: res.pasoOrden,
    claveAgrupacion: res.claveAgrupacion,
  };
}

/**
 * Clasifica todas las evaluaciones de una resolución separando con rigor:
 * - pasos actuales (`actuales`: `pasoId` estable + alias/históricos verificados),
 * - evaluaciones históricas no verificadas (`historicasNoVerificadas`).
 *
 * Para compatibilidad con resoluciones históricas puras anteriores a P11-B
 * (únicamente registros sin `pasoId` y sin ningún `pasoId` estable ni alias),
 * las evaluaciones por `pasoOrden` se conservan en `actuales`.
 * En cuanto existen evaluaciones estables o alias P11-B no verificados, los
 * registros no verificables NO incrementan `pasos_evaluados` ni completan el ejercicio.
 */
export function obtenerEvaluacionesClasificadasResolucion(
  resolucion: ResolucionEjercicio | undefined | null,
  opciones?: OpcionesClasificacionResolucion
): EvaluacionesClasificadasResolucion {
  const actuales = new Map<string, EvaluacionPaso>();
  const historicasNoVerificadas: EvaluacionPaso[] = [];
  const historialPorClave = new Map<string, EvaluacionPaso[]>();
  const clasificacionesPorEvalId = new Map<string, ClasificacionEvaluacionPaso>();
  const aliasesVerificadosPorPasoId = new Map<string, string[]>();

  if (!resolucion) {
    return {
      actuales,
      historicasNoVerificadas,
      historialPorClave,
      clasificacionesPorEvalId,
      aliasesVerificadosPorPasoId,
    };
  }

  const ordenadas = [...resolucion.evaluaciones].sort((a, b) => {
    const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
    return diff !== 0 ? diff : 0;
  });

  let tieneEstable = false;
  let tieneAliasNoVerificado = false;
  const pares: Array<{ ev: EvaluacionPaso; clas: ClasificacionEvaluacionPaso }> = [];

  for (const ev of ordenadas) {
    const clas = clasificarEvaluacionResolucion(ev, resolucion, opciones);
    clasificacionesPorEvalId.set(ev.id, clas);
    if (clas.tipo === 'estable') tieneEstable = true;
    if (clas.tipo === 'alias_no_verificado') tieneAliasNoVerificado = true;
    pares.push({ ev, clas });
  }

  const esLegadoPuroPreP11B = !tieneEstable && !tieneAliasNoVerificado;

  for (const { ev, clas } of pares) {
    if (clas.tipo === 'estable') {
      actuales.set(clas.claveAgrupacion, ev);
      const lista = historialPorClave.get(clas.claveAgrupacion) ?? [];
      lista.push(ev);
      historialPorClave.set(clas.claveAgrupacion, lista);
      if (clas.aliasLegado) {
        const aliases = aliasesVerificadosPorPasoId.get(clas.pasoId) ?? [];
        if (!aliases.includes(clas.aliasLegado)) aliases.push(clas.aliasLegado);
        aliasesVerificadosPorPasoId.set(clas.pasoId, aliases);
      }
    } else if (clas.tipo === 'historico_orden' && esLegadoPuroPreP11B) {
      actuales.set(clas.claveAgrupacion, ev);
      const lista = historialPorClave.get(clas.claveAgrupacion) ?? [];
      lista.push(ev);
      historialPorClave.set(clas.claveAgrupacion, lista);
    } else {
      historicasNoVerificadas.push(ev);
    }
  }

  return {
    actuales,
    historicasNoVerificadas,
    historialPorClave,
    clasificacionesPorEvalId,
    aliasesVerificadosPorPasoId,
  };
}

/**
 * Devuelve únicamente las evaluaciones históricas no verificadas de una resolución,
 * ordenadas cronológicamente sin modificar ningún registro.
 */
export function obtenerHistoricoNoVerificadoResolucion(
  resolucion: ResolucionEjercicio | undefined | null,
  opciones?: OpcionesClasificacionResolucion
): EvaluacionPaso[] {
  return obtenerEvaluacionesClasificadasResolucion(resolucion, opciones).historicasNoVerificadas;
}

/**
 * Devuelve una clave de agrupación inequívoca para una evaluación:
 * - Si tiene `pasoId`, se agrupa por identidad estable (`id:<pasoId>`).
 * - Si carece de `pasoId` (registro histórico anterior a P11-B), se agrupa por orden (`orden:<pasoOrden>`).
 * Así nunca se mezclan dos pasos distintos con distinto `pasoId` aunque compartan `pasoOrden`.
 */
export function obtenerClaveAgrupacionEvaluacion(
  ev: Pick<EvaluacionPaso, 'pasoId' | 'pasoOrden'>
): string {
  return ev.pasoId !== undefined ? `id:${ev.pasoId}` : `orden:${ev.pasoOrden}`;
}

/**
 * Devuelve la última evaluación registrada para cada paso actual verificable
 * (`pasoId` estable y alias/históricos verificados; o `pasoOrden` solo en
 * resoluciones históricas puras anteriores a P11-B).
 * Nunca incluye alias P11-B no verificados como pasos actuales.
 */
export function obtenerUltimasEvaluacionesPorClavePaso(
  resolucion: ResolucionEjercicio,
  opciones?: OpcionesClasificacionResolucion
): Map<string, EvaluacionPaso> {
  return obtenerEvaluacionesClasificadasResolucion(resolucion, opciones).actuales;
}

/**
 * Devuelve la última evaluación registrada para cada pasoOrden dentro de una resolución.
 * Conservada por compatibilidad con llamadores heredados.
 */
export function obtenerUltimasEvaluacionesPorPaso(
  resolucion: ResolucionEjercicio
): Map<number, EvaluacionPaso> {
  const ordenadas = [...resolucion.evaluaciones].sort((a, b) => {
    const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
    return diff !== 0 ? diff : 0;
  });
  const porPaso = new Map<number, EvaluacionPaso>();
  for (const ev of ordenadas) {
    porPaso.set(ev.pasoOrden, ev);
  }
  return porPaso;
}

/**
 * Deriva el estado de una resolución exclusivamente a partir de sus pasos actuales
 * verificables y pasos esperados. Los alias P11-B no verificados nunca incrementan
 * `pasos_evaluados` ni completan el ejercicio.
 */
export function calcularEstadoResolucion(
  resolucion: ResolucionEjercicio | undefined | null,
  opciones?: OpcionesClasificacionResolucion
): EstadoResolucionEjercicio {
  if (!resolucion) return 'no_realizado';
  const porPaso = obtenerUltimasEvaluacionesPorClavePaso(resolucion, opciones);
  if (porPaso.size === 0) return 'no_realizado';

  const pasosRequeridos = Math.max(1, Math.trunc(resolucion.pasos_esperados));
  if (porPaso.size < pasosRequeridos) {
    return 'en_curso';
  }

  for (const ev of porPaso.values()) {
    if (!ev.acierto) return 'incorrecto';
  }
  return 'correcto';
}

/**
 * Registra una evaluación de paso en una resolución existente (sin crear una nueva resolución).
 * Conserva todas las evaluaciones anteriores (incluidos fallos previos luego corregidos).
 */
export function registrarEvaluacionPaso(
  progreso: ProgresoLocalV3,
  params: {
    resolucionId: string;
    pasoOrden: number;
    categoria: CategoriaErrorId | (string & {});
    acierto: boolean;
    timestamp?: string;
    id?: string;
    modulo?: DescriptorModulo | string;
    pasoId?: string;
    metodoEvaluacion?: MetodoEvaluacion;
    evaluadorId?: string;
  }
): { progreso: ProgresoLocalV3; evaluacion: EvaluacionPaso; estadoResolucion: EstadoResolucionEjercicio } {
  const resMod = resolverModuloParaProgreso(progreso, params.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }
  if (!esCategoriaPermitidaEnModulo(moduloDestino, params.categoria)) {
    throw new Error(
      `La categoría "${String(params.categoria)}" no está permitida en el módulo "${moduloDestino.id}".`
    );
  }

  const copia = clonarProgresoV3(progreso);
  let rondaEncontrada: RondaAprendizaje | undefined;
  let resolucionEncontrada: ResolucionEjercicio | undefined;

  for (const r of copia.rondas) {
    const found = r.resoluciones.find((res) => res.id === params.resolucionId);
    if (found) {
      rondaEncontrada = r;
      resolucionEncontrada = found;
      break;
    }
  }

  if (!rondaEncontrada || !resolucionEncontrada) {
    throw new Error(`Resolución no encontrada: ${params.resolucionId}`);
  }

  if (!esCursoPermitidoEnModulo(moduloDestino, resolucionEncontrada.curso)) {
    throw new Error(
      `El curso "${String(resolucionEncontrada.curso)}" de la resolución no está permitido en el módulo "${moduloDestino.id}".`
    );
  }

  const ahora = params.timestamp ?? new Date().toISOString();
  const evaluacion: EvaluacionPaso = {
    id: params.id ?? generarId('ev'),
    resolucionId: resolucionEncontrada.id,
    ejercicioId: resolucionEncontrada.ejercicioId,
    curso: resolucionEncontrada.curso,
    pasoOrden: Math.max(1, Math.trunc(params.pasoOrden)),
    categoria: params.categoria as CategoriaErrorId,
    acierto: Boolean(params.acierto),
    timestamp: ahora,
    rondaId: rondaEncontrada.id,
    ...(params.pasoId !== undefined ? { pasoId: params.pasoId } : {}),
    ...(params.metodoEvaluacion !== undefined ? { metodoEvaluacion: params.metodoEvaluacion } : {}),
    ...(params.evaluadorId !== undefined ? { evaluadorId: params.evaluadorId } : {}),
  };

  resolucionEncontrada.evaluaciones.push(evaluacion);
  const estadoResolucion = calcularEstadoResolucion(resolucionEncontrada);
  if (estadoResolucion === 'correcto' || estadoResolucion === 'incorrecto') {
    const iniMs = Date.parse(resolucionEncontrada.iniciada_en);
    const finMs = Date.parse(ahora);
    resolucionEncontrada.finalizada_en =
      Number.isFinite(iniMs) && Number.isFinite(finMs) && finMs < iniMs
        ? resolucionEncontrada.iniciada_en
        : ahora;
  } else {
    delete resolucionEncontrada.finalizada_en;
  }

  copia.actualizado_en = ahora;
  return { progreso: copia, evaluacion, estadoResolucion };
}

function obtenerTimestampResolucionMs(res: ResolucionEjercicio): number {
  let maxEvMs = -1;
  for (const ev of res.evaluaciones) {
    const ms = Date.parse(ev.timestamp);
    if (Number.isFinite(ms) && ms > maxEvMs) {
      maxEvMs = ms;
    }
  }
  if (maxEvMs >= 0) return maxEvMs;

  if (res.finalizada_en) {
    const finMs = Date.parse(res.finalizada_en);
    if (Number.isFinite(finMs)) return finMs;
  }

  const iniMs = Date.parse(res.iniciada_en);
  if (Number.isFinite(iniMs)) return iniMs;

  return -1;
}

/**
 * Ordena cronológicamente las resoluciones válidas (con al menos una evaluación)
 * sin mutar el array almacenado. En empate de fecha o ausencia de fecha fiable,
 * desempata por `iniciada_en` y después por el índice original del array.
 */
function ordenarResolucionesCronologico(
  resoluciones: ResolucionEjercicio[]
): ResolucionEjercicio[] {
  return resoluciones
    .filter((res) => res.evaluaciones.length > 0)
    .map((res, idx) => ({
      res,
      idx,
      ts: obtenerTimestampResolucionMs(res),
      ini: Number.isFinite(Date.parse(res.iniciada_en)) ? Date.parse(res.iniciada_en) : -1,
    }))
    .sort((a, b) => {
      if (a.ts !== b.ts) return a.ts - b.ts;
      if (a.ini !== b.ini) return a.ini - b.ini;
      return a.idx - b.idx;
    })
    .map((item) => item.res);
}

/**
 * Obtiene el estado actual y resumen de un ejercicio en una ronda (o en la ronda activa por defecto).
 * El estado global refleja exclusivamente la última resolución cronológica con al menos una evaluación real;
 * las resoluciones vacías heredadas se conservan en el almacenamiento sin ocultar resultados válidos.
 */
export function calcularEstadoEjercicio(
  progreso: ProgresoLocalV3,
  ejercicioId: string,
  rondaId?: string
): ResumenEjercicioProgreso {
  const ronda = rondaId
    ? progreso.rondas.find((r) => r.id === rondaId)
    : obtenerRondaActiva(progreso);

  if (!ronda) {
    return {
      ejercicioId,
      estado: 'no_realizado',
      resolucion_actual_id: null,
      total_resoluciones: 0,
      pasos_evaluados: 0,
      pasos_esperados: 0,
      pasos_correctos: 0,
      pasos_incorrectos: 0,
    };
  }

  const resolucionesValidas = ordenarResolucionesCronologico(
    ronda.resoluciones.filter((res) => res.ejercicioId === ejercicioId)
  );
  if (resolucionesValidas.length === 0) {
    return {
      ejercicioId,
      estado: 'no_realizado',
      resolucion_actual_id: null,
      total_resoluciones: 0,
      pasos_evaluados: 0,
      pasos_esperados: 0,
      pasos_correctos: 0,
      pasos_incorrectos: 0,
    };
  }

  const ultima = resolucionesValidas[resolucionesValidas.length - 1];
  const porPaso = obtenerUltimasEvaluacionesPorClavePaso(ultima);
  let correctos = 0;
  let incorrectos = 0;
  for (const ev of porPaso.values()) {
    if (ev.acierto) correctos += 1;
    else incorrectos += 1;
  }

  return {
    ejercicioId,
    estado: calcularEstadoResolucion(ultima),
    resolucion_actual_id: ultima.id,
    total_resoluciones: resolucionesValidas.length,
    pasos_evaluados: porPaso.size,
    pasos_esperados: ultima.pasos_esperados,
    pasos_correctos: correctos,
    pasos_incorrectos: incorrectos,
  };
}

/**
 * Calcula la matriz acumulada de aciertos/fallos a partir de las rondas indicadas
 * (incluyendo el remanente agregado v2 sin contar dos veces los registros ya migrados con detalle).
 */
export function calcularMatrizYTotales(
  progreso: ProgresoLocalV3,
  opciones?: { rondaId?: string; modulo?: DescriptorModulo | string }
): {
  matriz: MatrizProgreso;
  total_respuestas: number;
  total_aciertos: number;
} {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }

  const matriz = crearMatrizVacia(moduloDestino) as unknown as MatrizProgresoGenerica;
  let totalRespuestas = 0;
  let totalAciertos = 0;

  const rondas = opciones?.rondaId
    ? progreso.rondas.filter((r) => r.id === opciones.rondaId)
    : progreso.rondas;

  const acumularEvento = (ev: EvaluacionPaso) => {
    if (!esCategoriaPermitidaEnModulo(moduloDestino, ev.categoria)) {
      throw new Error(
        `La categoría "${String(ev.categoria)}" no pertenece al módulo "${moduloDestino.id}".`
      );
    }
    if (!esCursoPermitidoEnModulo(moduloDestino, ev.curso)) {
      throw new Error(
        `El curso "${String(ev.curso)}" no pertenece al módulo "${moduloDestino.id}".`
      );
    }
    if (ev.acierto) {
      matriz[ev.categoria][ev.curso].aciertos += 1;
      totalAciertos += 1;
    } else {
      matriz[ev.categoria][ev.curso].fallos += 1;
    }
    totalRespuestas += 1;
  };

  for (const ronda of rondas) {
    if (ronda.legado_v2_agregado && moduloDestino.admiteLegadoV2) {
      // Base: la matriz heredada completa ya incluye los registros migrados de v2.0.0.
      const matLeg = ronda.legado_v2_agregado.matriz as unknown as MatrizProgresoGenerica;
      for (const cat of moduloDestino.categorias) {
        const filaLeg = matLeg[cat.id];
        if (!filaLeg) continue;
        for (const curso of moduloDestino.cursos) {
          const celdaLeg = filaLeg[curso.id];
          if (!celdaLeg) continue;
          matriz[cat.id][curso.id].aciertos += celdaLeg.aciertos;
          matriz[cat.id][curso.id].fallos += celdaLeg.fallos;
        }
      }
      totalRespuestas += ronda.legado_v2_agregado.total_respuestas;
      totalAciertos += ronda.legado_v2_agregado.total_aciertos;

      // Sumar además las evaluaciones sin resolución añadidas posteriormente (ej. shim heredado),
      // evitando duplicar los registros ya incluidos en legado_v2_agregado.
      for (const ev of ronda.evaluaciones_historicas) {
        if (esEvaluacionMigradaV2(ev)) continue;
        acumularEvento(ev);
      }
    } else {
      // Sin legado agregado, contabilizar evaluaciones_historicas directamente.
      for (const ev of ronda.evaluaciones_historicas) {
        acumularEvento(ev);
      }
    }

    for (const res of ronda.resoluciones) {
      for (const ev of res.evaluaciones) {
        acumularEvento(ev);
      }
    }
  }

  return {
    matriz: matriz as unknown as MatrizProgreso,
    total_respuestas: totalRespuestas,
    total_aciertos: totalAciertos,
  };
}

export function calcularResumenRonda(
  progreso: ProgresoLocalV3,
  rondaId: string,
  opciones?: { modulo?: DescriptorModulo | string }
): ResumenRondaProgreso | null {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) return null;
  if (!validarPertenenciaModulo(progreso, resMod.modulo).ok) return null;

  const ronda = progreso.rondas.find((r) => r.id === rondaId);
  if (!ronda) return null;

  const { total_respuestas, total_aciertos } = calcularMatrizYTotales(progreso, {
    rondaId,
    modulo: resMod.modulo,
  });
  const resolucionesValidas = ronda.resoluciones.filter((res) => res.evaluaciones.length > 0);
  const idsEjercicios = new Set(resolucionesValidas.map((res) => res.ejercicioId));

  let correctos = 0;
  let incorrectos = 0;
  let enCurso = 0;

  for (const ejId of idsEjercicios) {
    const estado = calcularEstadoEjercicio(progreso, ejId, rondaId).estado;
    if (estado === 'correcto') correctos += 1;
    else if (estado === 'incorrecto') incorrectos += 1;
    else if (estado === 'en_curso') enCurso += 1;
  }

  return {
    rondaId: ronda.id,
    nombre: ronda.nombre,
    total_evaluaciones: total_respuestas,
    total_aciertos: total_aciertos,
    resoluciones_totales: resolucionesValidas.length,
    ejercicios_intentados: idsEjercicios.size,
    ejercicios_correctos: correctos,
    ejercicios_incorrectos: incorrectos,
    ejercicios_en_curso: enCurso,
    tiene_legado_agregado: Boolean(ronda.legado_v2_agregado),
  };
}

/**
 * Cambia la ronda activa sin modificar ni reasignar resoluciones o evaluaciones anteriores.
 */
export function seleccionarRondaActiva(
  progreso: ProgresoLocalV3,
  rondaId: string,
  ahora?: string
): ProgresoLocalV3 {
  const existe = progreso.rondas.some((r) => r.id === rondaId);
  if (!existe) {
    throw new Error(`Ronda no encontrada: ${rondaId}`);
  }
  const copia = clonarProgresoV3(progreso);
  copia.ronda_activa_id = rondaId;
  copia.actualizado_en = ahora ?? new Date().toISOString();
  return copia;
}

/**
 * Devuelve la resolución más reciente (por fecha válida y desempate determinista)
 * con al menos una evaluación real para un ejercicio dentro de la ronda indicada
 * (o de la ronda activa si no se especifica).
 * Ignora resoluciones vacías heredadas sin eliminarlas del historial almacenado.
 */
export function obtenerUltimaResolucionValidaEjercicio(
  progreso: ProgresoLocalV3,
  ejercicioId: string,
  rondaId?: string
): ResolucionEjercicio | null {
  const ronda = rondaId
    ? progreso.rondas.find((r) => r.id === rondaId)
    : obtenerRondaActiva(progreso);
  if (!ronda) return null;
  const ordenadas = ordenarResolucionesCronologico(
    ronda.resoluciones.filter((res) => res.ejercicioId === ejercicioId)
  );
  return ordenadas.length > 0 ? ordenadas[ordenadas.length - 1] : null;
}

/**
 * Devuelve la última resolución válida (con al menos una evaluación real) de un ejercicio
 * en la ronda indicada (o activa). Se conserva el nombre histórico por compatibilidad.
 */
export function obtenerUltimaResolucionEjercicio(
  progreso: ProgresoLocalV3,
  ejercicioId: string,
  rondaId?: string
): ResolucionEjercicio | null {
  return obtenerUltimaResolucionValidaEjercicio(progreso, ejercicioId, rondaId);
}

/**
 * Devuelve el historial cronológico de evaluaciones identificadas como pertenecientes
 * al `pasoId` estable (incluyendo alias P11-B verificados cuando la versión esté demostrada).
 * Nunca incluye alias no verificados, registros sin `pasoId` no verificados ni otros `pasoId`.
 */
export function obtenerHistorialPasoPorId(
  resolucion: ResolucionEjercicio | undefined | null,
  pasoId: string,
  opciones?: OpcionesClasificacionResolucion
): EvaluacionPaso[] {
  if (!resolucion) return [];
  return resolucion.evaluaciones
    .filter((ev) => {
      const clas = clasificarEvaluacionResolucion(ev, resolucion, opciones);
      return clas.tipo === 'estable' && clas.pasoId === pasoId;
    })
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

/**
 * Devuelve el historial cronológico completo de evaluaciones registradas para un paso
 * dentro de una resolución (incluye fallos previos y correcciones posteriores).
 *
 * - Si se especifica `opciones.pasoId`, incluye únicamente evaluaciones cuyo `pasoId`
 *   efectivo (estable o alias P11-B verificado) coincida exactamente con `opciones.pasoId`.
 *   Nunca incluye alias no verificados ni evaluaciones de otro `pasoId`.
 *   Solo añade registros antiguos sin `pasoId` (no verificados) cuando `permitirFallbackOrden` sea `true`.
 * - Si no se especifica `opciones.pasoId`, mantiene el comportamiento histórico por `pasoOrden`.
 */
export function obtenerHistorialPaso(
  resolucion: ResolucionEjercicio | undefined | null,
  pasoOrden: number,
  opciones?: {
    pasoId?: string;
    permitirFallbackOrden?: boolean;
    verificacionBanco?: EvidenciaVerificacionBancoInterna;
  }
): EvaluacionPaso[] {
  if (!resolucion) return [];
  if (opciones?.pasoId !== undefined) {
    const pasoIdObjetivo = opciones.pasoId;
    const permitirFallback = opciones.permitirFallbackOrden === true;
    return resolucion.evaluaciones
      .filter((ev) => {
        const clas = clasificarEvaluacionResolucion(ev, resolucion, {
          verificacionBanco: opciones.verificacionBanco,
        });
        if (clas.tipo === 'estable') {
          return clas.pasoId === pasoIdObjetivo;
        }
        if (clas.tipo === 'alias_no_verificado') {
          return false;
        }
        return permitirFallback && ev.pasoOrden === pasoOrden;
      })
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  }
  return resolucion.evaluaciones
    .filter((ev) => ev.pasoOrden === pasoOrden)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

/**
 * Registra una evaluación sin sesión de resolución (usado por el shim de compatibilidad v2)
 * marcándola con origen 'shim_legado' para contabilizarla exactamente una vez sin confundirla
 * con los registros migrados incluidos en legado_v2_agregado.
 */
export function registrarEvaluacionSinResolucion(
  progreso: ProgresoLocalV3,
  registro: Omit<RegistroAutoevaluacion, 'timestamp'>,
  opciones?: { timestamp?: string; id?: string; rondaId?: string; modulo?: DescriptorModulo | string }
): { progreso: ProgresoLocalV3; evaluacion: EvaluacionPaso } {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }
  if (!esCursoPermitidoEnModulo(moduloDestino, registro.curso)) {
    throw new Error(
      `El curso "${String(registro.curso)}" no está permitido en el módulo "${moduloDestino.id}".`
    );
  }
  if (!esCategoriaPermitidaEnModulo(moduloDestino, registro.categoria)) {
    throw new Error(
      `La categoría "${String(registro.categoria)}" no está permitida en el módulo "${moduloDestino.id}".`
    );
  }

  const copia = clonarProgresoV3(progreso);
  const ronda = opciones?.rondaId
    ? copia.rondas.find((r) => r.id === opciones.rondaId) ?? obtenerRondaActiva(copia)
    : obtenerRondaActiva(copia);
  const ahora = opciones?.timestamp ?? new Date().toISOString();
  const evaluacion: EvaluacionPaso = {
    id: opciones?.id ?? generarId('ev'),
    resolucionId: null,
    ejercicioId: registro.ejercicioId,
    curso: registro.curso,
    pasoOrden: Math.max(1, Math.trunc(registro.pasoOrden)),
    categoria: registro.categoria,
    acierto: Boolean(registro.acierto),
    timestamp: ahora,
    rondaId: ronda.id,
    origen: 'shim_legado',
  };
  ronda.evaluaciones_historicas.push(evaluacion);
  copia.actualizado_en = ahora;
  return { progreso: copia, evaluacion };
}

/**
 * Calcula la fecha más reciente de actividad real perteneciente a la ronda.
 * Excluye timestamps de registros históricos migrados de v2.0.0.
 */
export function obtenerUltimaActividadRonda(ronda: RondaAprendizaje): string {
  let maxIso = ronda.creada_en;
  let maxMs = Date.parse(ronda.creada_en);
  if (!Number.isFinite(maxMs)) maxMs = 0;

  const actualizar = (iso?: string) => {
    if (!iso) return;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = iso;
    }
  };

  actualizar(ronda.cerrada_en);
  for (const ev of ronda.evaluaciones_historicas) {
    if (esEvaluacionMigradaV2(ev)) continue;
    actualizar(ev.timestamp);
  }
  for (const res of ronda.resoluciones) {
    if (res.evaluaciones.length === 0) continue;
    actualizar(res.iniciada_en);
    actualizar(res.finalizada_en);
    for (const ev of res.evaluaciones) {
      actualizar(ev.timestamp);
    }
  }
  return maxIso;
}

/**
 * Devuelve la fecha más reciente correspondiente a registros históricos migrados de v2.0.0,
 * separada de la actividad propia de la ronda.
 */
export function obtenerUltimaActividadLegado(ronda: RondaAprendizaje): string | null {
  let maxIso: string | null = null;
  let maxMs = -1;

  for (const ev of ronda.evaluaciones_historicas) {
    if (!esEvaluacionMigradaV2(ev)) continue;
    const ms = Date.parse(ev.timestamp);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = ev.timestamp;
    }
  }

  if (maxIso === null && ronda.legado_v2_agregado) {
    return ronda.legado_v2_agregado.migrado_en;
  }
  return maxIso;
}

function crearBucketsCategoria(
  modulo: DescriptorModulo
): Record<string, MetricasCategoriaRonda> {
  const map: Record<string, MetricasCategoriaRonda> = {};
  for (const cat of modulo.categorias) {
    map[cat.id] = {
      categoria: cat.id as CategoriaErrorId,
      aciertos: 0,
      fallos: 0,
      total_evaluaciones: 0,
      porcentaje_acierto: null,
    };
  }
  return map;
}

function finalizarPorcentajesCategoria(
  map: Record<string, MetricasCategoriaRonda>,
  modulo: DescriptorModulo
): void {
  for (const cat of modulo.categorias) {
    const b = map[cat.id];
    b.porcentaje_acierto =
      b.total_evaluaciones > 0 ? Math.round((b.aciertos / b.total_evaluaciones) * 100) : null;
  }
}

/**
 * Calcula las métricas reales de una ronda exclusivamente a partir de sus resoluciones
 * con al menos una evaluación (las resoluciones vacías no computan como intentos iniciados).
 * Parametrizada por `DescriptorModulo`: devuelve `null` si el módulo es desconocido o si
 * el progreso o la ronda no pertenecen al módulo solicitado.
 */
export function calcularMetricasRonda(
  progreso: ProgresoLocalV3,
  rondaId: string,
  opciones?: { modulo?: DescriptorModulo | string }
): MetricasRonda | null {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) return null;
  const moduloDestino = resMod.modulo;

  if (!validarPertenenciaModulo(progreso, moduloDestino).ok) return null;

  const ronda = progreso.rondas.find((r) => r.id === rondaId);
  if (!ronda) return null;

  const porCategoriaActual = crearBucketsCategoria(moduloDestino);
  const porCategoriaHistorial = crearBucketsCategoria(moduloDestino);
  const correccionesPorCategoria: Record<string, number> = {};
  for (const cat of moduloDestino.categorias) {
    correccionesPorCategoria[cat.id] = 0;
  }

  let evaluacionesPasos = 0;
  let aciertosPasos = 0;
  let fallosPasos = 0;
  let correccionesPasos = 0;
  let pasosActualesTotal = 0;
  let pasosActualesAciertos = 0;
  let pasosActualesFallos = 0;

  let resCorrectas = 0;
  let resIncorrectas = 0;
  let resEnCurso = 0;

  // Ignorar borradores o resoluciones vacías sin evaluaciones, y ordenar cronológicamente.
  const resolucionesValidas = ordenarResolucionesCronologico(ronda.resoluciones);
  const ultimaPorEjercicio = new Map<string, ResolucionEjercicio>();

  for (const res of resolucionesValidas) {
    if (!esCursoPermitidoEnModulo(moduloDestino, res.curso)) {
      throw new Error(
        `El curso "${String(res.curso)}" de la resolución "${res.id}" no pertenece al módulo "${moduloDestino.id}".`
      );
    }
    ultimaPorEjercicio.set(res.ejercicioId, res);

    const estadoRes = calcularEstadoResolucion(res);
    if (estadoRes === 'correcto') resCorrectas += 1;
    else if (estadoRes === 'incorrecto') resIncorrectas += 1;
    else if (estadoRes === 'en_curso') resEnCurso += 1;

    // 1. Historial bruto + conteo exacto de correcciones/reevaluaciones por paso.
    const porPasoOrdenado = new Map<number, EvaluacionPaso[]>();
    const ordenados = [...res.evaluaciones].sort(
      (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)
    );
    for (const ev of ordenados) {
      if (!esCategoriaPermitidaEnModulo(moduloDestino, ev.categoria)) {
        throw new Error(
          `La categoría "${String(ev.categoria)}" no pertenece al módulo "${moduloDestino.id}".`
        );
      }
      if (!esCursoPermitidoEnModulo(moduloDestino, ev.curso)) {
        throw new Error(
          `El curso "${String(ev.curso)}" no pertenece al módulo "${moduloDestino.id}".`
        );
      }
      evaluacionesPasos += 1;
      const hist = porCategoriaHistorial[ev.categoria];
      hist.total_evaluaciones += 1;
      if (ev.acierto) {
        aciertosPasos += 1;
        hist.aciertos += 1;
      } else {
        fallosPasos += 1;
        hist.fallos += 1;
      }

      const listaPaso = porPasoOrdenado.get(ev.pasoOrden) ?? [];
      if (listaPaso.length >= 1) {
        correccionesPasos += 1;
        correccionesPorCategoria[ev.categoria] += 1;
      }
      listaPaso.push(ev);
      porPasoOrdenado.set(ev.pasoOrden, listaPaso);
    }

    // 2. Rendimiento actual: última evaluación de cada paso de la resolución.
    for (const listaPaso of porPasoOrdenado.values()) {
      const ultimaEv = listaPaso[listaPaso.length - 1];
      pasosActualesTotal += 1;
      const act = porCategoriaActual[ultimaEv.categoria];
      act.total_evaluaciones += 1;
      if (ultimaEv.acierto) {
        pasosActualesAciertos += 1;
        act.aciertos += 1;
      } else {
        pasosActualesFallos += 1;
        act.fallos += 1;
      }
    }
  }

  finalizarPorcentajesCategoria(porCategoriaActual, moduloDestino);
  finalizarPorcentajesCategoria(porCategoriaHistorial, moduloDestino);

  // 3. Métricas de ejercicios únicos (basadas en la última resolución no vacía de cada ejercicio).
  let ejCorrectos = 0;
  let ejIncorrectos = 0;
  let ejEnCurso = 0;
  for (const ultimaRes of ultimaPorEjercicio.values()) {
    const estadoEj = calcularEstadoResolucion(ultimaRes);
    if (estadoEj === 'correcto') ejCorrectos += 1;
    else if (estadoEj === 'incorrecto') ejIncorrectos += 1;
    else if (estadoEj === 'en_curso') ejEnCurso += 1;
  }

  const ejCompletados = ejCorrectos + ejIncorrectos;
  const resCompletadas = resCorrectas + resIncorrectas;

  const pctEj = ejCompletados > 0 ? Math.round((ejCorrectos / ejCompletados) * 100) : null;
  const pctRes = resCompletadas > 0 ? Math.round((resCorrectas / resCompletadas) * 100) : null;
  const pctActualPasos =
    pasosActualesTotal > 0 ? Math.round((pasosActualesAciertos / pasosActualesTotal) * 100) : null;
  const pctHistPasos =
    evaluacionesPasos > 0 ? Math.round((aciertosPasos / evaluacionesPasos) * 100) : null;

  const historicasMigradasCount = ronda.evaluaciones_historicas.filter(esEvaluacionMigradaV2).length;
  const shimLegadoCount = ronda.evaluaciones_historicas.filter((ev) => !esEvaluacionMigradaV2(ev)).length;

  return {
    rondaId: ronda.id,
    nombre: ronda.nombre,
    creada_en: ronda.creada_en,
    ...(ronda.cerrada_en !== undefined ? { cerrada_en: ronda.cerrada_en } : {}),
    ultima_actividad: obtenerUltimaActividadRonda(ronda),
    ultima_actividad_legado: obtenerUltimaActividadLegado(ronda),
    ejercicios_iniciados: ultimaPorEjercicio.size,
    ejercicios_completados: ejCompletados,
    ejercicios_correctos: ejCorrectos,
    ejercicios_incorrectos: ejIncorrectos,
    ejercicios_en_curso: ejEnCurso,
    porcentaje_exito_completados: pctEj,
    resoluciones_totales: resolucionesValidas.length,
    resoluciones_completadas: resCompletadas,
    resoluciones_correctas: resCorrectas,
    resoluciones_incorrectas: resIncorrectas,
    resoluciones_en_curso: resEnCurso,
    porcentaje_exito_resoluciones: pctRes,
    evaluaciones_pasos: evaluacionesPasos,
    aciertos_pasos: aciertosPasos,
    fallos_pasos: fallosPasos,
    porcentaje_historico_pasos: pctHistPasos,
    correcciones_pasos: correccionesPasos,
    pasos_actuales_total: pasosActualesTotal,
    pasos_actuales_aciertos: pasosActualesAciertos,
    pasos_actuales_fallos: pasosActualesFallos,
    porcentaje_actual_pasos: pctActualPasos,
    por_categoria: porCategoriaHistorial as Record<CategoriaErrorId, MetricasCategoriaRonda>,
    por_categoria_actual: porCategoriaActual as Record<CategoriaErrorId, MetricasCategoriaRonda>,
    por_categoria_historial: porCategoriaHistorial as Record<CategoriaErrorId, MetricasCategoriaRonda>,
    correcciones_por_categoria: correccionesPorCategoria as Record<CategoriaErrorId, number>,
    evaluaciones_historicas_count: historicasMigradasCount,
    shim_legado_count: shimLegadoCount,
    tiene_legado_agregado: Boolean(ronda.legado_v2_agregado),
    legado_respuestas: ronda.legado_v2_agregado?.total_respuestas ?? 0,
    legado_aciertos: ronda.legado_v2_agregado?.total_aciertos ?? 0,
  };
}

/**
 * Calcula la matriz y totales del estado ACTUAL de una ronda tomando exclusivamente
 * la última evaluación válida de cada paso de la última resolución cronológica de cada ejercicio.
 * Excluye fallos ya corregidos, resoluciones vacías y contadores agregados heredados.
 */
export function calcularMatrizActualRonda(
  progreso: ProgresoLocalV3,
  rondaId?: string,
  opciones?: { modulo?: DescriptorModulo | string }
): {
  matriz: MatrizProgreso;
  total_pasos: number;
  total_aciertos: number;
  total_fallos: number;
  porcentaje: number | null;
} {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }

  const matriz = crearMatrizVacia(moduloDestino) as unknown as MatrizProgresoGenerica;
  const ronda = rondaId
    ? progreso.rondas.find((r) => r.id === rondaId)
    : obtenerRondaActiva(progreso);
  if (!ronda) {
    return {
      matriz: matriz as unknown as MatrizProgreso,
      total_pasos: 0,
      total_aciertos: 0,
      total_fallos: 0,
      porcentaje: null,
    };
  }

  const ultimaPorEjercicio = new Map<string, ResolucionEjercicio>();
  for (const res of ordenarResolucionesCronologico(ronda.resoluciones)) {
    ultimaPorEjercicio.set(res.ejercicioId, res);
  }

  let totalPasos = 0;
  let totalAciertos = 0;
  let totalFallos = 0;

  for (const res of ultimaPorEjercicio.values()) {
    const porPaso = obtenerUltimasEvaluacionesPorClavePaso(res);
    for (const ev of porPaso.values()) {
      if (!esCategoriaPermitidaEnModulo(moduloDestino, ev.categoria)) {
        throw new Error(
          `La categoría "${String(ev.categoria)}" no pertenece al módulo "${moduloDestino.id}".`
        );
      }
      if (!esCursoPermitidoEnModulo(moduloDestino, ev.curso)) {
        throw new Error(
          `El curso "${String(ev.curso)}" no pertenece al módulo "${moduloDestino.id}".`
        );
      }
      totalPasos += 1;
      if (ev.acierto) {
        matriz[ev.categoria][ev.curso].aciertos += 1;
        totalAciertos += 1;
      } else {
        matriz[ev.categoria][ev.curso].fallos += 1;
        totalFallos += 1;
      }
    }
  }

  const porcentaje = totalPasos > 0 ? Math.round((totalAciertos / totalPasos) * 100) : null;
  return {
    matriz: matriz as unknown as MatrizProgreso,
    total_pasos: totalPasos,
    total_aciertos: totalAciertos,
    total_fallos: totalFallos,
    porcentaje,
  };
}

function construirDiferenciasCategoria(
  catA: Record<string, MetricasCategoriaRonda>,
  catB: Record<string, MetricasCategoriaRonda>,
  modulo: DescriptorModulo,
  corrA?: Record<string, number>,
  corrB?: Record<string, number>
): DiferenciaCategoriaRonda[] {
  return modulo.categorias.map((cat) => {
    const a = catA[cat.id];
    const b = catB[cat.id];
    const cA = corrA ? corrA[cat.id] : undefined;
    const cB = corrB ? corrB[cat.id] : undefined;
    return {
      categoria: cat.id as CategoriaErrorId,
      aciertos_a: a.aciertos,
      fallos_a: a.fallos,
      total_a: a.total_evaluaciones,
      porcentaje_a: a.porcentaje_acierto,
      aciertos_b: b.aciertos,
      fallos_b: b.fallos,
      total_b: b.total_evaluaciones,
      porcentaje_b: b.porcentaje_acierto,
      delta_porcentaje:
        a.porcentaje_acierto !== null && b.porcentaje_acierto !== null
          ? b.porcentaje_acierto - a.porcentaje_acierto
          : null,
      ...(cA !== undefined && cB !== undefined
        ? { correcciones_a: cA, correcciones_b: cB, delta_correcciones: cB - cA }
        : {}),
    };
  });
}

/**
 * Compara dos rondas (A como referencia, B como comparada) dentro del mismo módulo.
 * Devuelve `null` si el módulo es inválido, si ambas rondas son la misma o si no
 * pertenecen exactamente al mismo módulo.
 */
export function compararRondas(
  progreso: ProgresoLocalV3,
  rondaAId: string,
  rondaBId: string,
  opciones?: { modulo?: DescriptorModulo | string }
): ComparacionRondas | null {
  if (rondaAId === rondaBId) return null;

  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) return null;
  const moduloDestino = resMod.modulo;

  if (!validarPertenenciaModulo(progreso, moduloDestino).ok) return null;

  const rawA = progreso.rondas.find((r) => r.id === rondaAId);
  const rawB = progreso.rondas.find((r) => r.id === rondaBId);
  if (!rawA || !rawB) return null;
  if (rawA.materia !== rawB.materia || rawA.moduloId !== rawB.moduloId) return null;

  const rondaA = calcularMetricasRonda(progreso, rondaAId, { modulo: moduloDestino });
  const rondaB = calcularMetricasRonda(progreso, rondaBId, { modulo: moduloDestino });
  if (!rondaA || !rondaB) return null;

  const porCategoriaActual = construirDiferenciasCategoria(
    rondaA.por_categoria_actual,
    rondaB.por_categoria_actual,
    moduloDestino
  );
  const porCategoriaHistorial = construirDiferenciasCategoria(
    rondaA.por_categoria_historial,
    rondaB.por_categoria_historial,
    moduloDestino,
    rondaA.correcciones_por_categoria,
    rondaB.correcciones_por_categoria
  );

  return {
    rondaA,
    rondaB,
    delta_ejercicios_iniciados: rondaB.ejercicios_iniciados - rondaA.ejercicios_iniciados,
    delta_ejercicios_completados: rondaB.ejercicios_completados - rondaA.ejercicios_completados,
    delta_ejercicios_correctos: rondaB.ejercicios_correctos - rondaA.ejercicios_correctos,
    delta_ejercicios_incorrectos: rondaB.ejercicios_incorrectos - rondaA.ejercicios_incorrectos,
    delta_ejercicios_en_curso: rondaB.ejercicios_en_curso - rondaA.ejercicios_en_curso,
    delta_porcentaje_exito:
      rondaA.porcentaje_exito_completados !== null && rondaB.porcentaje_exito_completados !== null
        ? rondaB.porcentaje_exito_completados - rondaA.porcentaje_exito_completados
        : null,
    delta_resoluciones_totales: rondaB.resoluciones_totales - rondaA.resoluciones_totales,
    delta_resoluciones_completadas:
      rondaB.resoluciones_completadas - rondaA.resoluciones_completadas,
    delta_resoluciones_correctas: rondaB.resoluciones_correctas - rondaA.resoluciones_correctas,
    delta_resoluciones_incorrectas:
      rondaB.resoluciones_incorrectas - rondaA.resoluciones_incorrectas,
    delta_resoluciones_en_curso: rondaB.resoluciones_en_curso - rondaA.resoluciones_en_curso,
    delta_porcentaje_exito_resoluciones:
      rondaA.porcentaje_exito_resoluciones !== null && rondaB.porcentaje_exito_resoluciones !== null
        ? rondaB.porcentaje_exito_resoluciones - rondaA.porcentaje_exito_resoluciones
        : null,
    denominadores_resoluciones_distintos:
      rondaA.resoluciones_completadas !== rondaB.resoluciones_completadas,
    delta_evaluaciones_pasos: rondaB.evaluaciones_pasos - rondaA.evaluaciones_pasos,
    delta_correcciones_pasos: rondaB.correcciones_pasos - rondaA.correcciones_pasos,
    delta_porcentaje_actual_pasos:
      rondaA.porcentaje_actual_pasos !== null && rondaB.porcentaje_actual_pasos !== null
        ? rondaB.porcentaje_actual_pasos - rondaA.porcentaje_actual_pasos
        : null,
    delta_porcentaje_historico_pasos:
      rondaA.porcentaje_historico_pasos !== null && rondaB.porcentaje_historico_pasos !== null
        ? rondaB.porcentaje_historico_pasos - rondaA.porcentaje_historico_pasos
        : null,
    denominadores_distintos: rondaA.ejercicios_completados !== rondaB.ejercicios_completados,
    por_categoria: porCategoriaHistorial,
    por_categoria_actual: porCategoriaActual,
    por_categoria_historial: porCategoriaHistorial,
  };
}

/**
 * Proyecta un ProgresoLocalV3 al formato SesionMapaCalor (v2.0.0) para mantener
 * compatibilidad total con los consumidores visuales existentes sin truncar el historial v3.
 */
export function proyectarASesionV2(
  progreso: ProgresoLocalV3,
  opciones?: { modulo?: DescriptorModulo | string }
): SesionMapaCalor {
  const { matriz, total_respuestas, total_aciertos } = calcularMatrizYTotales(progreso, opciones);
  const eventos: EvaluacionPaso[] = [];

  for (const ronda of progreso.rondas) {
    for (const ev of ronda.evaluaciones_historicas) {
      eventos.push(ev);
    }
    for (const res of ronda.resoluciones) {
      for (const ev of res.evaluaciones) {
        eventos.push(ev);
      }
    }
  }

  eventos.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  const registros: RegistroAutoevaluacion[] = eventos.map((ev) => ({
    ejercicioId: ev.ejercicioId,
    curso: ev.curso,
    pasoOrden: ev.pasoOrden,
    acierto: ev.acierto,
    categoria: ev.categoria,
    timestamp: ev.timestamp,
  }));

  return {
    version: '2.0.0',
    actualizado_en: progreso.actualizado_en,
    total_respuestas,
    total_aciertos,
    matriz,
    ultimos_registros: registros,
  };
}

export function exportarProgresoJSON(
  progreso: ProgresoLocalV3,
  opciones?: {
    idsBanco?: Iterable<string>;
    exportado_en?: string;
    modulo?: DescriptorModulo | string;
    huellaBanco?: {
      sha256Banco?: string;
      firmaContenidoBanco?: string;
      procedencia?: ProcedenciaHuellaBanco;
    };
  }
): ExportacionProgresoJSON {
  const copia = clonarProgresoV3(progreso);
  if (opciones?.huellaBanco) {
    const erroresHuella: string[] = [];
    validarCamposHuella(
      opciones.huellaBanco as unknown as Record<string, unknown>,
      'huellaBanco',
      erroresHuella,
      false
    );
    if (erroresHuella.length > 0) {
      throw new Error(erroresHuella[0]);
    }
  }
  if (opciones?.idsBanco) {
    const previa = copia.banco_ref;
    const baseRef = calcularFirmaIdsBanco(opciones.idsBanco, copia.materia, copia.moduloId);
    const sha256Banco = opciones.huellaBanco?.sha256Banco ?? previa?.sha256Banco;
    const firmaContenidoBanco =
      opciones.huellaBanco?.firmaContenidoBanco ?? previa?.firmaContenidoBanco;
    // Nunca elevar una procedencia previamente marcada como 'importado' al exportar.
    const procedencia =
      previa?.procedencia === 'importado'
        ? 'importado'
        : opciones.huellaBanco?.procedencia ?? previa?.procedencia;
    copia.banco_ref = {
      ...baseRef,
      ...(sha256Banco !== undefined ? { sha256Banco } : {}),
      ...(firmaContenidoBanco !== undefined ? { firmaContenidoBanco } : {}),
      ...(procedencia !== undefined ? { procedencia } : {}),
    };
  } else if (opciones?.huellaBanco && copia.banco_ref) {
    const procedencia =
      copia.banco_ref.procedencia === 'importado'
        ? 'importado'
        : opciones.huellaBanco.procedencia ?? copia.banco_ref.procedencia;
    copia.banco_ref = {
      ...copia.banco_ref,
      ...(opciones.huellaBanco.sha256Banco !== undefined
        ? { sha256Banco: opciones.huellaBanco.sha256Banco }
        : {}),
      ...(opciones.huellaBanco.firmaContenidoBanco !== undefined
        ? { firmaContenidoBanco: opciones.huellaBanco.firmaContenidoBanco }
        : {}),
      ...(procedencia !== undefined ? { procedencia } : {}),
    };
  }

  let totalResoluciones = 0;
  let totalEvalDetalladas = 0;
  let totalEvalHistoricas = 0;
  let totalLegadoAgregado = 0;

  for (const ronda of copia.rondas) {
    totalResoluciones += ronda.resoluciones.length;
    totalEvalHistoricas += ronda.evaluaciones_historicas.length;
    if (ronda.legado_v2_agregado) {
      totalLegadoAgregado += ronda.legado_v2_agregado.total_respuestas;
    }
    for (const res of ronda.resoluciones) {
      totalEvalDetalladas += res.evaluaciones.length;
    }
  }

  const resMod = resolverModuloParaProgreso(copia, opciones?.modulo);
  let totales: { total_respuestas: number; total_aciertos: number };
  if (resMod.ok) {
    totales = calcularMatrizYTotales(copia, { modulo: resMod.modulo });
  } else if (opciones?.modulo !== undefined) {
    throw new Error(resMod.error);
  } else {
    // Compatibilidad de serialización para progreso de módulo no registrado en el registro global
    // (sin alterar ni relajar las validaciones de cálculo, carga, guardado ni importación).
    let resp = 0;
    let ac = 0;
    for (const ronda of copia.rondas) {
      for (const ev of ronda.evaluaciones_historicas) {
        resp += 1;
        if (ev.acierto) ac += 1;
      }
      for (const res of ronda.resoluciones) {
        for (const ev of res.evaluaciones) {
          resp += 1;
          if (ev.acierto) ac += 1;
        }
      }
    }
    totales = { total_respuestas: resp, total_aciertos: ac };
  }

  return {
    tipo: EXPORTACION_TIPO,
    version: PROGRESO_SCHEMA_VERSION,
    exportado_en: opciones?.exportado_en ?? new Date().toISOString(),
    privacidad: PRIVACIDAD_PROGRESO,
    ...(copia.banco_ref ? { banco_ref: copia.banco_ref } : {}),
    resumen: {
      total_rondas: copia.rondas.length,
      total_resoluciones: totalResoluciones,
      total_evaluaciones_detalladas: totalEvalDetalladas,
      total_evaluaciones_historicas: totalEvalHistoricas,
      total_respuestas_legado_agregado: totalLegadoAgregado,
      total_respuestas_global: totales.total_respuestas,
      total_aciertos_global: totales.total_aciertos,
    },
    progreso: copia,
  };
}

function validarMatriz(
  val: unknown,
  ruta: string,
  errores: string[],
  modulo: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS
): void {
  if (!esObjetoPlano(val)) {
    errores.push(`${ruta} debe ser un objeto.`);
    return;
  }
  const categoriasSet = new Set(modulo.categorias.map((c) => c.id));
  const cursosSet = new Set(modulo.cursos.map((c) => c.id));

  for (const clave of Object.keys(val)) {
    if (!categoriasSet.has(clave)) {
      errores.push(`${ruta}.${clave} no es una categoría permitida en el módulo "${modulo.id}".`);
    }
  }

  for (const cat of modulo.categorias) {
    const fila = val[cat.id];
    if (!esObjetoPlano(fila)) {
      errores.push(`${ruta}.${cat.id} debe ser un objeto.`);
      continue;
    }
    for (const claveCurso of Object.keys(fila)) {
      if (!cursosSet.has(claveCurso)) {
        errores.push(
          `${ruta}.${cat.id}.${claveCurso} no es un curso permitido en el módulo "${modulo.id}".`
        );
      }
    }
    for (const curso of modulo.cursos) {
      const celda = fila[curso.id];
      if (!esObjetoPlano(celda)) {
        errores.push(`${ruta}.${cat.id}.${curso.id} debe ser un objeto.`);
        continue;
      }
      if (!esEnteroNoNegativo(celda.aciertos) || !esEnteroNoNegativo(celda.fallos)) {
        errores.push(`${ruta}.${cat.id}.${curso.id} contiene conteos inválidos.`);
      }
    }
  }
}

function validarEvaluacionPaso(
  val: unknown,
  ruta: string,
  rondaIdEsperado: string,
  resolucionIdEsperado: string | null,
  errores: string[],
  modulo: DescriptorModulo,
  resolucionEsperada?: { ejercicioId?: unknown; curso?: unknown }
): EvaluacionPaso | null {
  if (!esObjetoPlano(val)) {
    errores.push(`${ruta} debe ser un objeto.`);
    return null;
  }
  if (!esStringNoVacio(val.id)) errores.push(`${ruta}.id inválido.`);
  if (!esStringNoVacio(val.ejercicioId)) errores.push(`${ruta}.ejercicioId inválido.`);
  if (!esCursoValido(val.curso, modulo)) errores.push(`${ruta}.curso inválido.`);
  if (!esEnteroPositivo(val.pasoOrden)) errores.push(`${ruta}.pasoOrden inválido.`);
  if (!esCategoriaValida(val.categoria, modulo)) errores.push(`${ruta}.categoria inválida.`);
  if (typeof val.acierto !== 'boolean') errores.push(`${ruta}.acierto debe ser booleano.`);
  if (!esFechaISOValida(val.timestamp)) errores.push(`${ruta}.timestamp inválido.`);
  if (!esStringNoVacio(val.rondaId) || val.rondaId !== rondaIdEsperado) {
    errores.push(`${ruta}.rondaId no coincide con la ronda contenedora.`);
  }
  if (resolucionIdEsperado === null) {
    if (val.resolucionId !== null) {
      errores.push(`${ruta}.resolucionId debe ser null en evaluaciones históricas.`);
    }
  } else {
    if (val.resolucionId !== resolucionIdEsperado) {
      errores.push(`${ruta}.resolucionId no coincide con la resolución contenedora.`);
    }
    if (
      resolucionEsperada &&
      esStringNoVacio(resolucionEsperada.ejercicioId) &&
      esStringNoVacio(val.ejercicioId) &&
      val.ejercicioId !== resolucionEsperada.ejercicioId
    ) {
      errores.push(`${ruta}.ejercicioId no coincide con la resolución contenedora.`);
    }
    if (
      resolucionEsperada &&
      esCursoValido(resolucionEsperada.curso, modulo) &&
      esCursoValido(val.curso, modulo) &&
      val.curso !== resolucionEsperada.curso
    ) {
      errores.push(`${ruta}.curso no coincide con la resolución contenedora.`);
    }
  }

  if (
    val.origen !== undefined &&
    val.origen !== 'migracion_v2' &&
    val.origen !== 'shim_legado'
  ) {
    errores.push(`${ruta}.origen inválido.`);
  }
  if (val.pasoId !== undefined && !esStringNoVacio(val.pasoId)) {
    errores.push(`${ruta}.pasoId inválido.`);
  }
  if (
    val.metodoEvaluacion !== undefined &&
    val.metodoEvaluacion !== 'autoevaluacion' &&
    val.metodoEvaluacion !== 'determinista' &&
    val.metodoEvaluacion !== 'rubrica'
  ) {
    errores.push(`${ruta}.metodoEvaluacion inválido.`);
  }
  if (val.evaluadorId !== undefined && !esStringNoVacio(val.evaluadorId)) {
    errores.push(`${ruta}.evaluadorId inválido.`);
  }

  return val as unknown as EvaluacionPaso;
}

export function validarEstructuraProgresoV3(
  entrada: unknown,
  opciones?: { modulo?: DescriptorModulo | string }
): {
  errores: string[];
  idsEjercicios: Set<string>;
} {
  const errores: string[] = [];
  const idsEjercicios = new Set<string>();

  if (!esObjetoPlano(entrada)) {
    return { errores: ['El progreso debe ser un objeto JSON.'], idsEjercicios };
  }

  let moduloDestino: DescriptorModulo | undefined;
  let moduloValidacion: DescriptorModulo = MODULO_OPERACIONES_COMBINADAS;
  if (opciones?.modulo !== undefined) {
    const resMod = resolverModulo(opciones.modulo);
    if (!resMod.ok) {
      return { errores: [resMod.error], idsEjercicios };
    }
    moduloDestino = resMod.modulo;
    moduloValidacion = resMod.modulo;
  } else if (entrada.moduloId !== undefined) {
    const resMod = resolverModuloParaProgreso(entrada);
    if (!resMod.ok) {
      return { errores: [resMod.error], idsEjercicios };
    }
    moduloDestino = resMod.modulo;
    moduloValidacion = resMod.modulo;
  }
  if (entrada.version !== PROGRESO_SCHEMA_VERSION) {
    errores.push(`Versión de progreso no compatible: ${String(entrada.version)}.`);
  }
  if (!esStringNoVacio(entrada.materia)) {
    errores.push('progreso.materia debe ser un texto no vacío.');
  }
  if (entrada.moduloId !== undefined && !esStringNoVacio(entrada.moduloId)) {
    errores.push('progreso.moduloId debe ser un texto no vacío cuando está presente.');
  }
  if (moduloDestino) {
    for (const errMod of validarPertenenciaObjetoModulo(entrada, moduloDestino)) {
      errores.push(errMod);
    }
  }
  if (!esFechaISOValida(entrada.actualizado_en)) {
    errores.push('progreso.actualizado_en debe ser una fecha ISO válida.');
  }
  if (!esStringNoVacio(entrada.ronda_activa_id)) {
    errores.push('progreso.ronda_activa_id inválido.');
  }
  if (!Array.isArray(entrada.rondas) || entrada.rondas.length === 0) {
    errores.push('progreso.rondas debe ser una lista no vacía.');
    return { errores, idsEjercicios };
  }

  const idsRondas = new Set<string>();
  const idsResoluciones = new Set<string>();
  const idsEvaluaciones = new Set<string>();

  for (let ri = 0; ri < entrada.rondas.length; ri++) {
    const r = entrada.rondas[ri];
    const rPath = `rondas[${ri}]`;
    if (!esObjetoPlano(r)) {
      errores.push(`${rPath} debe ser un objeto.`);
      continue;
    }
    if (!esStringNoVacio(r.id)) {
      errores.push(`${rPath}.id inválido.`);
      continue;
    }
    if (idsRondas.has(r.id)) {
      errores.push(`${rPath}.id duplicado: ${r.id}.`);
    }
    idsRondas.add(r.id);

    if (!esStringNoVacio(r.nombre)) errores.push(`${rPath}.nombre inválido.`);
    if (!esStringNoVacio(r.materia)) errores.push(`${rPath}.materia inválido.`);
    if (r.moduloId !== undefined && !esStringNoVacio(r.moduloId)) {
      errores.push(`${rPath}.moduloId debe ser un texto no vacío cuando está presente.`);
    }
    if (!esFechaISOValida(r.creada_en)) errores.push(`${rPath}.creada_en inválido.`);
    if (r.cerrada_en !== undefined) {
      if (!esFechaISOValida(r.cerrada_en)) {
        errores.push(`${rPath}.cerrada_en inválido.`);
      } else if (esFechaISOValida(r.creada_en) && Date.parse(r.cerrada_en) < Date.parse(r.creada_en)) {
        errores.push(`${rPath}.cerrada_en no puede ser anterior a creada_en.`);
      }
    }

    if (!Array.isArray(r.resoluciones)) {
      errores.push(`${rPath}.resoluciones debe ser una lista.`);
    } else {
      for (let rsi = 0; rsi < r.resoluciones.length; rsi++) {
        const res = r.resoluciones[rsi];
        const resPath = `${rPath}.resoluciones[${rsi}]`;
        if (!esObjetoPlano(res)) {
          errores.push(`${resPath} debe ser un objeto.`);
          continue;
        }
        if (!esStringNoVacio(res.id)) {
          errores.push(`${resPath}.id inválido.`);
          continue;
        }
        if (idsResoluciones.has(res.id)) {
          errores.push(`${resPath}.id duplicado: ${res.id}.`);
        }
        idsResoluciones.add(res.id);

        if (!esStringNoVacio(res.ejercicioId)) {
          errores.push(`${resPath}.ejercicioId inválido.`);
        } else {
          idsEjercicios.add(res.ejercicioId);
        }
        if (!esCursoValido(res.curso, moduloValidacion)) errores.push(`${resPath}.curso inválido.`);
        if (res.rondaId !== r.id) {
          errores.push(`${resPath}.rondaId no coincide con la ronda contenedora.`);
        }
        if (!esFechaISOValida(res.iniciada_en)) {
          errores.push(`${resPath}.iniciada_en inválido.`);
        }
        if (res.finalizada_en !== undefined) {
          if (!esFechaISOValida(res.finalizada_en)) {
            errores.push(`${resPath}.finalizada_en inválido.`);
          } else if (
            esFechaISOValida(res.iniciada_en) &&
            Date.parse(res.finalizada_en) < Date.parse(res.iniciada_en)
          ) {
            errores.push(`${resPath}.finalizada_en no puede ser anterior a iniciada_en.`);
          }
        }
        const pasosEsperadosValidos = esEnteroPositivo(res.pasos_esperados);
        if (!pasosEsperadosValidos) {
          errores.push(`${resPath}.pasos_esperados debe ser un entero positivo.`);
        }
        if (res.huellaBanco !== undefined) {
          if (!esObjetoPlano(res.huellaBanco)) {
            errores.push(`${resPath}.huellaBanco debe ser un objeto.`);
          } else {
            validarCamposHuella(res.huellaBanco, `${resPath}.huellaBanco`, errores, true);
          }
        }
        if (!Array.isArray(res.evaluaciones)) {
          errores.push(`${resPath}.evaluaciones debe ser una lista.`);
        } else {
          for (let ei = 0; ei < res.evaluaciones.length; ei++) {
            const ev = validarEvaluacionPaso(
              res.evaluaciones[ei],
              `${resPath}.evaluaciones[${ei}]`,
              r.id,
              res.id,
              errores,
              moduloValidacion,
              { ejercicioId: res.ejercicioId, curso: res.curso }
            );
            if (ev && esStringNoVacio(ev.id)) {
              if (idsEvaluaciones.has(ev.id)) {
                errores.push(`${resPath}.evaluaciones[${ei}].id duplicado: ${ev.id}.`);
              }
              idsEvaluaciones.add(ev.id);
              if (esStringNoVacio(ev.ejercicioId)) idsEjercicios.add(ev.ejercicioId);
            }
            if (
              ev &&
              pasosEsperadosValidos &&
              esEnteroPositivo(ev.pasoOrden) &&
              ev.pasoOrden > (res.pasos_esperados as number)
            ) {
              errores.push(
                `${resPath}.evaluaciones[${ei}].pasoOrden (${ev.pasoOrden}) supera pasos_esperados (${res.pasos_esperados}).`
              );
            }
          }
        }
      }
    }

    if (!Array.isArray(r.evaluaciones_historicas)) {
      errores.push(`${rPath}.evaluaciones_historicas debe ser una lista.`);
    } else {
      for (let hi = 0; hi < r.evaluaciones_historicas.length; hi++) {
        const ev = validarEvaluacionPaso(
          r.evaluaciones_historicas[hi],
          `${rPath}.evaluaciones_historicas[${hi}]`,
          r.id,
          null,
          errores,
          moduloValidacion
        );
        if (ev && esStringNoVacio(ev.id)) {
          if (idsEvaluaciones.has(ev.id)) {
            errores.push(`${rPath}.evaluaciones_historicas[${hi}].id duplicado: ${ev.id}.`);
          }
          idsEvaluaciones.add(ev.id);
          if (esStringNoVacio(ev.ejercicioId)) idsEjercicios.add(ev.ejercicioId);
        }
      }
    }

    if (r.legado_v2_agregado !== undefined) {
      const leg = r.legado_v2_agregado;
      const legPath = `${rPath}.legado_v2_agregado`;
      if (!esObjetoPlano(leg)) {
        errores.push(`${legPath} debe ser un objeto.`);
      } else {
        if (!esStringNoVacio(leg.etiqueta)) errores.push(`${legPath}.etiqueta inválida.`);
        if (leg.origen_version !== '2.0.0') errores.push(`${legPath}.origen_version inválida.`);
        if (!esFechaISOValida(leg.migrado_en)) errores.push(`${legPath}.migrado_en inválido.`);
        const totRespValido = esEnteroNoNegativo(leg.total_respuestas);
        const totAcValido = esEnteroNoNegativo(leg.total_aciertos);
        const regDetValido = esEnteroNoNegativo(leg.registros_migrados_con_detalle);
        const sinDetValido = esEnteroNoNegativo(leg.total_respuestas_sin_detalle);
        if (!totRespValido) {
          errores.push(`${legPath}.total_respuestas inválido.`);
        }
        if (!totAcValido) {
          errores.push(`${legPath}.total_aciertos inválido.`);
        }
        if (!regDetValido) {
          errores.push(`${legPath}.registros_migrados_con_detalle inválido.`);
        }
        if (!sinDetValido) {
          errores.push(`${legPath}.total_respuestas_sin_detalle inválido.`);
        }
        if (totRespValido && totAcValido && (leg.total_aciertos as number) > (leg.total_respuestas as number)) {
          errores.push(`${legPath}.total_aciertos no puede superar total_respuestas.`);
        }
        if (
          totRespValido &&
          regDetValido &&
          sinDetValido &&
          (leg.registros_migrados_con_detalle as number) + (leg.total_respuestas_sin_detalle as number) !==
            (leg.total_respuestas as number)
        ) {
          errores.push(
            `${legPath} incoherente: registros_migrados_con_detalle + total_respuestas_sin_detalle debe coincidir con total_respuestas.`
          );
        }
        const erroresAntesMatriz = errores.length;
        validarMatriz(leg.matriz, `${legPath}.matriz`, errores, moduloValidacion);
        if (errores.length === erroresAntesMatriz && totRespValido && totAcValido) {
          const sumas = sumarMatriz(
            leg.matriz as MatrizProgresoGenerica,
            moduloValidacion
          );
          if (
            sumas.respuestas !== (leg.total_respuestas as number) ||
            sumas.aciertos !== (leg.total_aciertos as number)
          ) {
            errores.push(
              `${legPath}.matriz no coincide con total_respuestas/total_aciertos declarados.`
            );
          }
        }
      }
    }
  }

  if (typeof entrada.ronda_activa_id === 'string' && !idsRondas.has(entrada.ronda_activa_id)) {
    errores.push('progreso.ronda_activa_id no apunta a ninguna ronda existente.');
  }

  if (entrada.banco_ref !== undefined) {
    if (!esObjetoPlano(entrada.banco_ref)) {
      errores.push('progreso.banco_ref debe ser un objeto.');
    } else {
      if (!esStringNoVacio(entrada.banco_ref.materia)) {
        errores.push('progreso.banco_ref.materia inválido.');
      }
      if (
        entrada.banco_ref.moduloId !== undefined &&
        !esStringNoVacio(entrada.banco_ref.moduloId)
      ) {
        errores.push('progreso.banco_ref.moduloId inválido.');
      }
      if (!esEnteroNoNegativo(entrada.banco_ref.total_ejercicios)) {
        errores.push('progreso.banco_ref.total_ejercicios inválido.');
      }
      if (!esStringNoVacio(entrada.banco_ref.firma_ids)) {
        errores.push('progreso.banco_ref.firma_ids inválido.');
      }
      validarCamposHuella(entrada.banco_ref, 'progreso.banco_ref', errores, false);
    }
  }

  return { errores, idsEjercicios };
}

function combinarProgresos(
  actual: ProgresoLocalV3,
  entrante: ProgresoLocalV3
): {
  progreso: ProgresoLocalV3;
  estadisticas: {
    rondasAnadidas: number;
    resolucionesAnadidas: number;
    evaluacionesAnadidas: number;
    duplicadosOmitidos: number;
  };
} {
  const resultado = clonarProgresoV3(actual);
  let rondasAnadidas = 0;
  let resolucionesAnadidas = 0;
  let evaluacionesAnadidas = 0;
  let duplicadosOmitidos = 0;

  for (const rEnt of entrante.rondas) {
    let rDest = resultado.rondas.find((r) => r.id === rEnt.id);
    if (!rDest) {
      // Todo dato entrante en una combinación se trata como externo ('importado').
      rDest = clonarRonda(rEnt, true);
      resultado.rondas.push(rDest);
      rondasAnadidas += 1;
      resolucionesAnadidas += rEnt.resoluciones.length;
      evaluacionesAnadidas +=
        rEnt.evaluaciones_historicas.length +
        rEnt.resoluciones.reduce((acc, res) => acc + res.evaluaciones.length, 0);
      continue;
    }

    // Ronda existente: fusionar resoluciones, evaluaciones y legado sin duplicar IDs.
    const idsHistDest = new Set(rDest.evaluaciones_historicas.map((e) => e.id));
    for (const ev of rEnt.evaluaciones_historicas) {
      if (idsHistDest.has(ev.id)) {
        duplicadosOmitidos += 1;
      } else {
        rDest.evaluaciones_historicas.push(clonarEvaluacion(ev));
        idsHistDest.add(ev.id);
        evaluacionesAnadidas += 1;
      }
    }

    for (const resEnt of rEnt.resoluciones) {
      const resDest = rDest.resoluciones.find((x) => x.id === resEnt.id);
      if (!resDest) {
        // Las resoluciones añadidas desde `entrante` nunca heredan confianza 'runtime_local'.
        rDest.resoluciones.push(clonarResolucion(resEnt, true));
        resolucionesAnadidas += 1;
        evaluacionesAnadidas += resEnt.evaluaciones.length;
      } else {
        const idsEvDest = new Set(resDest.evaluaciones.map((e) => e.id));
        let huboCambio = false;
        for (const ev of resEnt.evaluaciones) {
          if (idsEvDest.has(ev.id)) {
            duplicadosOmitidos += 1;
          } else {
            resDest.evaluaciones.push(clonarEvaluacion(ev));
            idsEvDest.add(ev.id);
            evaluacionesAnadidas += 1;
            huboCambio = true;
          }
        }
        if (huboCambio) {
          const estado = calcularEstadoResolucion(resDest);
          if (estado === 'correcto' || estado === 'incorrecto') {
            const maxTs = Math.max(...resDest.evaluaciones.map((e) => Date.parse(e.timestamp)));
            resDest.finalizada_en = new Date(maxTs).toISOString();
          }
        }
      }
    }

    if (!rDest.legado_v2_agregado && rEnt.legado_v2_agregado) {
      rDest.legado_v2_agregado = {
        ...rEnt.legado_v2_agregado,
        matriz: clonarMatriz(rEnt.legado_v2_agregado.matriz),
      };
    }
  }

  resultado.actualizado_en = new Date().toISOString();
  if (!resultado.banco_ref && entrante.banco_ref) {
    // Si el destino carecía de banco_ref, la referencia entrante se adopta como 'importado'.
    resultado.banco_ref = clonarReferenciaBanco(entrante.banco_ref, true);
  }

  return {
    progreso: resultado,
    estadisticas: {
      rondasAnadidas,
      resolucionesAnadidas,
      evaluacionesAnadidas,
      duplicadosOmitidos,
    },
  };
}

/**
 * Combina dos objetos de progreso v3 únicamente si ambos pertenecen exactamente
 * al mismo módulo validado. Nunca mezcla materias ni módulos diferentes.
 */
export function combinarProgresosV3(
  actual: ProgresoLocalV3,
  entrante: ProgresoLocalV3,
  opciones?: { modulo?: DescriptorModulo | string }
): {
  ok: boolean;
  estado: 'valida' | 'incompatible';
  mensaje: string;
  errores: string[];
  progreso?: ProgresoLocalV3;
  estadisticas?: {
    rondasAnadidas: number;
    resolucionesAnadidas: number;
    evaluacionesAnadidas: number;
    duplicadosOmitidos: number;
  };
} {
  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    return {
      ok: false,
      estado: 'incompatible',
      mensaje: resMod.error,
      errores: [resMod.error],
    };
  }
  const moduloDestino = resMod.modulo;

  const erroresActual = validarPertenenciaModulo(actual, moduloDestino).errores;
  if (erroresActual.length > 0) {
    return {
      ok: false,
      estado: 'incompatible',
      mensaje: `El progreso actual es incompatible con el módulo "${moduloDestino.id}".`,
      errores: erroresActual,
    };
  }

  const erroresEntrante = validarPertenenciaModulo(entrante, moduloDestino).errores;
  if (erroresEntrante.length > 0) {
    return {
      ok: false,
      estado: 'incompatible',
      mensaje: `El progreso entrante es incompatible con el módulo "${moduloDestino.id}".`,
      errores: erroresEntrante,
    };
  }

  const combinado = combinarProgresos(actual, entrante);
  return {
    ok: true,
    estado: 'valida',
    mensaje: 'Progresos combinados correctamente dentro del mismo módulo.',
    errores: [],
    progreso: combinado.progreso,
    estadisticas: combinado.estadisticas,
  };
}

export function tieneEvaluacionesProgreso(progreso: ProgresoLocalV3): boolean {
  return progreso.rondas.some(
    (r) =>
      r.resoluciones.length > 0 ||
      r.evaluaciones_historicas.length > 0 ||
      Boolean(r.legado_v2_agregado && r.legado_v2_agregado.total_respuestas > 0)
  );
}

/**
 * Distingue un almacenamiento estrictamente vacío (única ronda inicial por defecto sin datos)
 * de un progreso con evaluaciones o con rondas creadas/renombradas por el usuario.
 */
export function tieneDatosProgreso(progreso: ProgresoLocalV3): boolean {
  if (tieneEvaluacionesProgreso(progreso)) return true;
  if (progreso.rondas.length > 1) return true;
  const unica = progreso.rondas[0];
  if (!unica) return false;
  return unica.id !== RONDA_INICIAL_ID || unica.nombre.trim() !== RONDA_INICIAL_NOMBRE;
}

/**
 * Valida e importa un texto JSON exportado (v3.0.0) o un volcado v2.0.0 compatible.
 * Nunca sobrescribe datos existentes sin autorización explícita (`autorizado: true`).
 * Nunca ejecuta HTML ni código contenido en el archivo.
 */
export function importarProgresoJSON(
  contenidoJSON: string,
  progresoActual: ProgresoLocalV3,
  opciones: {
    modo: 'combinar' | 'sustituir';
    autorizado?: boolean;
    idsBancoActual?: Iterable<string>;
    adapter?: StorageAdapter | null;
    persistir?: boolean;
    modulo?: DescriptorModulo | string;
  }
): ResultadoImportacionProgreso {
  const resMod = resolverModulo(opciones.modulo);
  if (!resMod.ok) {
    return {
      estado: 'incompatible',
      ok: false,
      mensaje: resMod.error,
      errores: [resMod.error],
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }
  const moduloDestino = resMod.modulo;

  const pertenenciaActual = validarPertenenciaModulo(progresoActual, moduloDestino);
  if (!pertenenciaActual.ok) {
    return {
      estado: 'incompatible',
      ok: false,
      mensaje: `El progreso actual no pertenece al módulo "${moduloDestino.id}".`,
      errores: pertenenciaActual.errores,
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contenidoJSON);
  } catch {
    return {
      estado: 'corrupta',
      ok: false,
      mensaje: 'El archivo no contiene un JSON válido.',
      errores: ['Error de sintaxis JSON al leer el archivo.'],
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }

  if (!esObjetoPlano(parsed)) {
    return {
      estado: 'corrupta',
      ok: false,
      mensaje: 'El contenido del archivo no tiene una estructura de objeto válida.',
      errores: ['La raíz del JSON debe ser un objeto.'],
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }

  let progresoEntrante: ProgresoLocalV3;
  let idsEjercicios: Set<string>;
  const advertencias: string[] = [];

  if (parsed.tipo === EXPORTACION_TIPO) {
    if (parsed.version !== PROGRESO_SCHEMA_VERSION) {
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: `Versión de exportación no compatible (${String(parsed.version)}). Se esperaba ${PROGRESO_SCHEMA_VERSION}.`,
        errores: [`Versión incompatible: ${String(parsed.version)}.`],
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    if (esObjetoPlano(parsed.progreso)) {
      const erroresModulo = validarPertenenciaObjetoModulo(parsed.progreso, moduloDestino);
      if (erroresModulo.length > 0) {
        return {
          estado: 'incompatible',
          ok: false,
          mensaje: `El archivo pertenece a otra materia o módulo y no puede importarse en "${moduloDestino.id}".`,
          errores: erroresModulo,
          advertencias: [],
          idsEjerciciosAusentes: [],
        };
      }
    }
    const validacion = validarEstructuraProgresoV3(parsed.progreso, { modulo: moduloDestino });
    if (validacion.errores.length > 0) {
      return {
        estado: 'corrupta',
        ok: false,
        mensaje: 'El archivo de exportación contiene datos estructuralmente inválidos.',
        errores: validacion.errores,
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    // Frontera de confianza: toda huella procedente de un archivo JSON externo entra como 'importado'.
    progresoEntrante = degradarProcedenciaExternaProgreso(parsed.progreso as ProgresoLocalV3);
    idsEjercicios = validacion.idsEjercicios;
  } else if (parsed.version === '2.0.0') {
    if (!moduloDestino.admiteLegadoV2) {
      const msg = `Los archivos en formato v2.0.0 solo son compatibles con "${MODULO_OPERACIONES_COMBINADAS.id}" y no pueden importarse en "${moduloDestino.id}".`;
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: msg,
        errores: [msg],
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    const migrado = migrarV2AV3(parsed, { modulo: moduloDestino });
    if (!migrado.ok || !migrado.progreso) {
      return {
        estado: 'corrupta',
        ok: false,
        mensaje: migrado.error ?? 'El archivo v2.0.0 está corrupto.',
        errores: [migrado.error ?? 'Migración v2.0.0 fallida.'],
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    advertencias.push(
      'Se importó un archivo en formato v2.0.0 y se migró automáticamente a v3.0.0.'
    );
    progresoEntrante = migrado.progreso;
    idsEjercicios = validarEstructuraProgresoV3(progresoEntrante, {
      modulo: moduloDestino,
    }).idsEjercicios;
  } else if (parsed.version === PROGRESO_SCHEMA_VERSION) {
    const erroresModulo = validarPertenenciaObjetoModulo(parsed, moduloDestino);
    if (erroresModulo.length > 0) {
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: `El archivo pertenece a otra materia o módulo y no puede importarse en "${moduloDestino.id}".`,
        errores: erroresModulo,
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    const validacion = validarEstructuraProgresoV3(parsed, { modulo: moduloDestino });
    if (validacion.errores.length > 0) {
      return {
        estado: 'corrupta',
        ok: false,
        mensaje: 'El objeto v3.0.0 contiene datos inválidos.',
        errores: validacion.errores,
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    // Frontera de confianza: toda huella procedente de un archivo JSON externo entra como 'importado'.
    progresoEntrante = degradarProcedenciaExternaProgreso(parsed as unknown as ProgresoLocalV3);
    idsEjercicios = validacion.idsEjercicios;
  } else {
    return {
      estado: 'incompatible',
      ok: false,
      mensaje: `Formato o versión no compatible (${String(parsed.version ?? 'desconocida')}).`,
      errores: ['El archivo no corresponde a una exportación de progreso compatible con AULA.'],
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }

  // Defensa en profundidad: asegurar pertenencia antes de combinar o persistir.
  const pertenenciaEntrante = validarPertenenciaModulo(progresoEntrante, moduloDestino);
  if (!pertenenciaEntrante.ok) {
    return {
      estado: 'incompatible',
      ok: false,
      mensaje: `El progreso importado no pertenece al módulo "${moduloDestino.id}".`,
      errores: pertenenciaEntrante.errores,
      advertencias: [],
      idsEjerciciosAusentes: [],
    };
  }

  // Detectar IDs de ejercicios que no existen en el banco actual (se conservan sin descartar).
  const idsAusentes: string[] = [];
  if (opciones.idsBancoActual) {
    const bancoSet = new Set(opciones.idsBancoActual);
    for (const ejId of idsEjercicios) {
      if (!bancoSet.has(ejId)) {
        idsAusentes.push(ejId);
      }
    }
    idsAusentes.sort();
    if (idsAusentes.length > 0) {
      advertencias.push(
        `${idsAusentes.length} ejercicio${idsAusentes.length === 1 ? '' : 's'} del archivo ya no existe${idsAusentes.length === 1 ? '' : 'n'} en el banco actual. Su historial se ha conservado.`
      );
    }
  }

  const estadoValidacion =
    idsAusentes.length > 0 ? 'valida_con_ids_ausentes' : 'valida';

  // Exigir autorización explícita antes de sobrescribir progreso existente.
  if (opciones.modo === 'sustituir' && tieneDatosProgreso(progresoActual) && !opciones.autorizado) {
    return {
      estado: estadoValidacion,
      ok: false,
      requiereConfirmacion: true,
      mensaje:
        'Ya existe progreso guardado. Se requiere confirmación explícita para sustituirlo.',
      errores: [],
      advertencias,
      idsEjerciciosAusentes: idsAusentes,
    };
  }

  let resultadoFinal: ProgresoLocalV3;
  let estadisticas: ResultadoImportacionProgreso['estadisticas'];

  if (opciones.modo === 'sustituir') {
    resultadoFinal = progresoEntrante;
    const totalRes = progresoEntrante.rondas.reduce((a, r) => a + r.resoluciones.length, 0);
    const totalEv = progresoEntrante.rondas.reduce(
      (a, r) =>
        a +
        r.evaluaciones_historicas.length +
        r.resoluciones.reduce((b, res) => b + res.evaluaciones.length, 0),
      0
    );
    estadisticas = {
      rondasAnadidas: progresoEntrante.rondas.length,
      resolucionesAnadidas: totalRes,
      evaluacionesAnadidas: totalEv,
      duplicadosOmitidos: 0,
    };
  } else {
    const combinado = combinarProgresosV3(progresoActual, progresoEntrante, {
      modulo: moduloDestino,
    });
    if (!combinado.ok || !combinado.progreso) {
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: combinado.mensaje,
        errores: combinado.errores,
        advertencias,
        idsEjerciciosAusentes: idsAusentes,
      };
    }
    resultadoFinal = combinado.progreso;
    estadisticas = combinado.estadisticas;
  }

  if (opciones.persistir) {
    const storage =
      opciones.adapter === undefined ? obtenerStorageNavegador() : opciones.adapter;
    if (!storage) {
      const msg = 'El almacenamiento local no está disponible en este entorno.';
      return {
        estado: estadoValidacion,
        ok: false,
        mensaje: msg,
        errores: [msg],
        advertencias,
        idsEjerciciosAusentes: idsAusentes,
      };
    }

    const claveStorage = moduloDestino.claveStorage;
    let rawPrevio: string | null = null;
    let lecturaPreviaOk = false;
    try {
      rawPrevio = storage.getItem(claveStorage);
      lecturaPreviaOk = true;
    } catch {
      rawPrevio = null;
    }

    const serializadoEsperado = JSON.stringify(resultadoFinal);
    const revertirAlmacenamiento = () => {
      if (!lecturaPreviaOk) return;
      try {
        if (rawPrevio === null) {
          storage.removeItem(claveStorage);
        } else {
          storage.setItem(claveStorage, rawPrevio);
        }
      } catch {
        // Si el almacenamiento también falla al revertir, se reporta igualmente el error al llamador.
      }
    };

    const guardado = guardarProgresoV3(resultadoFinal, storage, { modulo: moduloDestino });
    if (!guardado.ok) {
      revertirAlmacenamiento();
      return {
        estado: estadoValidacion,
        ok: false,
        mensaje: guardado.error ?? 'No se pudo guardar el progreso importado.',
        errores: [guardado.error ?? 'Fallo de almacenamiento.'],
        advertencias,
        idsEjerciciosAusentes: idsAusentes,
      };
    }

    // Verificación posterior de escritura para detectar truncamientos o fallos silenciosos.
    let verificado = false;
    try {
      const leido = storage.getItem(claveStorage);
      verificado = leido === serializadoEsperado;
    } catch {
      verificado = false;
    }

    if (!verificado) {
      revertirAlmacenamiento();
      const msg =
        'No se pudo verificar la escritura del progreso en el almacenamiento local. Se ha conservado o restaurado el estado anterior.';
      return {
        estado: estadoValidacion,
        ok: false,
        mensaje: msg,
        errores: [msg],
        advertencias,
        idsEjerciciosAusentes: idsAusentes,
      };
    }
  }

  return {
    estado: estadoValidacion,
    ok: true,
    mensaje:
      idsAusentes.length > 0
        ? 'Importación completada conservando el historial de ejercicios no disponibles en el banco actual.'
        : 'Importación completada correctamente.',
    errores: [],
    advertencias,
    idsEjerciciosAusentes: idsAusentes,
    progreso: resultadoFinal,
    estadisticas,
  };
}

function escaparCeldaCSV(valor: string | number | null | undefined): string {
  const raw = valor === null || valor === undefined ? '' : String(valor);
  // Mitigar inyección de fórmulas en hojas de cálculo manteniendo legibles textos ordinarios.
  const seguro = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(seguro)) {
    return `"${seguro.replace(/"/g, '""')}"`;
  }
  return seguro;
}

/**
 * Exportación CSV complementaria de solo lectura (no es formato de importación).
 * Columnas exactas: ronda,resolucion,ejercicio,curso,paso,categoria,resultado,fecha
 */
export function exportarProgresoCSV(progreso: ProgresoLocalV3): string {
  const cabecera = ['ronda', 'resolucion', 'ejercicio', 'curso', 'paso', 'categoria', 'resultado', 'fecha'];
  const filas: string[] = [cabecera.join(',')];

  for (const ronda of progreso.rondas) {
    const todas: EvaluacionPaso[] = [...ronda.evaluaciones_historicas];
    for (const res of ronda.resoluciones) {
      for (const ev of res.evaluaciones) {
        todas.push(ev);
      }
    }
    todas.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

    for (const ev of todas) {
      filas.push(
        [
          escaparCeldaCSV(ronda.nombre),
          escaparCeldaCSV(ev.resolucionId ?? 'historico_v2'),
          escaparCeldaCSV(ev.ejercicioId),
          escaparCeldaCSV(ev.curso),
          escaparCeldaCSV(ev.pasoOrden),
          escaparCeldaCSV(ev.categoria),
          escaparCeldaCSV(ev.acierto ? 'correcto' : 'incorrecto'),
          escaparCeldaCSV(ev.timestamp),
        ].join(',')
      );
    }
  }

  return filas.join('\n');
}

function compararTimestampsISO(a: string, b: string): number {
  const diff = Date.parse(a) - Date.parse(b);
  return Number.isFinite(diff) ? diff : 0;
}

/**
 * Calcula el diagnóstico detallado de una casilla (curso, categoría) dentro de una ronda
 * concreta (por defecto la ronda activa).
 *
 * Reglas aplicadas:
 * - Solo considera resoluciones válidas (`evaluaciones.length > 0`) de esa ronda.
 * - Para cada ejercicio, toma exclusivamente su última resolución válida en esa ronda.
 * - Para cada paso de esa resolución, toma exclusivamente su última evaluación cronológica
 *   (los fallos previos corregidos no clasifican el ejercicio como incorrecto).
 * - Solo incluye pasos cuya última evaluación coincida con `curso` y `categoria`.
 * - Si la resolución está `en_curso` y tiene pasos evaluados en la categoría, el ejercicio
 *   se clasifica en `en_curso` (nunca en `correctos` ni `incorrectos`).
 * - Si la resolución está completa: todos los pasos de la categoría correctos → `correctos`;
 *   alguno incorrecto → `incorrectos` (sin duplicar el ejercicio aunque tenga varios pasos).
 * - Los registros históricos v2/shim sin resolución se devuelven por separado en `historicos_v2`
 *   sin fabricar resoluciones ni mezclarlos con otras rondas.
 */
export function obtenerDetalleCeldaMapaCalor(
  progreso: ProgresoLocalV3,
  curso: CursoESO | (string & {}),
  categoria: CategoriaErrorId | (string & {}),
  rondaId?: string,
  opciones?: { modulo?: DescriptorModulo | string }
): DetalleCeldaMapaCalor {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }
  if (!esCursoPermitidoEnModulo(moduloDestino, curso)) {
    throw new Error(
      `El curso "${String(curso)}" no está permitido en el módulo "${moduloDestino.id}".`
    );
  }
  if (!esCategoriaPermitidaEnModulo(moduloDestino, categoria)) {
    throw new Error(
      `La categoría "${String(categoria)}" no está permitida en el módulo "${moduloDestino.id}".`
    );
  }

  const ronda = rondaId
    ? progreso.rondas.find((r) => r.id === rondaId)
    : obtenerRondaActiva(progreso);

  if (!ronda) {
    return {
      curso: curso as CursoESO,
      categoria: categoria as CategoriaErrorId,
      rondaId: rondaId ?? progreso.ronda_activa_id,
      rondaNombre: '',
      correctos: [],
      incorrectos: [],
      en_curso: [],
      historicos_v2: [],
      registros_shim_legado: [],
      legado_agregado: null,
      total_ejercicios_v3: 0,
      total_completados_v3: 0,
      porcentaje_completados_v3: null,
      solo_historico: false,
    };
  }

  // 1. Última resolución válida (no vacía) de cada ejercicio dentro de esta ronda,
  //    ordenada cronológicamente de forma determinista.
  const ultimaResPorEjercicio = new Map<string, ResolucionEjercicio>();
  for (const res of ordenarResolucionesCronologico(ronda.resoluciones)) {
    ultimaResPorEjercicio.set(res.ejercicioId, res);
  }

  // Categorías actualmente evaluadas en v3 por ejercicio, para no ocultar registros históricos
  // de categorías que una resolución v3 parcial todavía no haya evaluado (H-02).
  const categoriasV3PorEjercicio = new Map<string, Set<CategoriaErrorId>>();
  for (const [ejId, ultimaRes] of ultimaResPorEjercicio.entries()) {
    const cats = new Set<CategoriaErrorId>();
    for (const ev of obtenerUltimasEvaluacionesPorClavePaso(ultimaRes).values()) {
      cats.add(ev.categoria);
    }
    categoriasV3PorEjercicio.set(ejId, cats);
  }

  const correctos: DiagnosticoEjercicioCelda[] = [];
  const incorrectos: DiagnosticoEjercicioCelda[] = [];
  const enCurso: DiagnosticoEjercicioCelda[] = [];

  for (const ultimaRes of ultimaResPorEjercicio.values()) {
    const clasificadas = obtenerEvaluacionesClasificadasResolucion(ultimaRes);
    const ultimasPorClave = clasificadas.actuales;
    const pasosEnCategoria: number[] = [];
    let pasosCorrectosCat = 0;
    let pasosIncorrectosCat = 0;
    let tuvoFalloCorregido = false;
    let totalEvalCat = 0;
    let maxTimestamp = '';
    let maxMs = -1;

    for (const [clave, ultimaEv] of ultimasPorClave.entries()) {
      if (ultimaEv.curso !== curso || ultimaEv.categoria !== categoria) continue;
      pasosEnCategoria.push(ultimaEv.pasoOrden);
      if (ultimaEv.acierto) {
        pasosCorrectosCat += 1;
      } else {
        pasosIncorrectosCat += 1;
      }
      const hist = clasificadas.historialPorClave.get(clave) ?? [ultimaEv];
      totalEvalCat += hist.length;
      if (ultimaEv.acierto && hist.some((ev) => !ev.acierto)) {
        tuvoFalloCorregido = true;
      }
      const ms = Date.parse(ultimaEv.timestamp);
      if (Number.isFinite(ms) && ms >= maxMs) {
        maxMs = ms;
        maxTimestamp = ultimaEv.timestamp;
      } else if (!maxTimestamp) {
        maxTimestamp = ultimaEv.timestamp;
      }
    }

    if (pasosEnCategoria.length === 0) continue;
    pasosEnCategoria.sort((a, b) => a - b);

    const estadoRes = calcularEstadoResolucion(ultimaRes);
    const diagnostico: DiagnosticoEjercicioCelda = {
      ejercicioId: ultimaRes.ejercicioId,
      curso: curso as CursoESO,
      categoria: categoria as CategoriaErrorId,
      rondaId: ronda.id,
      origen: 'resolucion_v3',
      estado:
        estadoRes === 'en_curso'
          ? 'en_curso'
          : pasosIncorrectosCat > 0
          ? 'incorrecto'
          : 'correcto',
      resolucionId: ultimaRes.id,
      pasosEnCategoria,
      pasosCorrectosCategoria: pasosCorrectosCat,
      pasosIncorrectosCategoria: pasosIncorrectosCat,
      pasosEvaluadosResolucion: ultimasPorClave.size,
      pasosEsperadosResolucion: Math.max(1, Math.trunc(ultimaRes.pasos_esperados)),
      tuvoFalloCorregido,
      totalEvaluacionesCategoria: totalEvalCat,
      ultimoTimestamp: maxTimestamp,
    };

    if (diagnostico.estado === 'en_curso') {
      enCurso.push(diagnostico);
    } else if (diagnostico.estado === 'incorrecto') {
      incorrectos.push(diagnostico);
    } else {
      correctos.push(diagnostico);
    }
  }

  // 2. Registros sin resolución de ESTA ronda, separados explícitamente entre
  //    migracion_v2 (historicos_v2) y shim_legado (registros_shim_legado) (H-04).
  //    Solo se excluye un ejercicio si su resolución v3 ya evaluó ESTA categoría (H-02).
  const construirListaSinResolucion = (
    eventos: EvaluacionPaso[],
    origen: 'historico_v2' | 'shim_legado'
  ): DiagnosticoEjercicioCelda[] => {
    const porEjercicio = new Map<string, EvaluacionPaso[]>();
    for (const ev of eventos) {
      if (ev.curso !== curso) continue;
      const catsV3 = categoriasV3PorEjercicio.get(ev.ejercicioId);
      if (catsV3 && catsV3.has(categoria as CategoriaErrorId)) continue;
      const lista = porEjercicio.get(ev.ejercicioId) ?? [];
      lista.push(ev);
      porEjercicio.set(ev.ejercicioId, lista);
    }

    const salida: DiagnosticoEjercicioCelda[] = [];
    for (const [ejercicioId, lista] of porEjercicio.entries()) {
      const ordenadas = [...lista].sort((a, b) => compararTimestampsISO(a.timestamp, b.timestamp));
      const ultimasPorPaso = new Map<number, EvaluacionPaso>();
      const historialPorPaso = new Map<number, EvaluacionPaso[]>();
      for (const ev of ordenadas) {
        ultimasPorPaso.set(ev.pasoOrden, ev);
        const hp = historialPorPaso.get(ev.pasoOrden) ?? [];
        hp.push(ev);
        historialPorPaso.set(ev.pasoOrden, hp);
      }

      const pasosEnCategoria: number[] = [];
      let pasosCorrectosCat = 0;
      let pasosIncorrectosCat = 0;
      let tuvoFalloCorregido = false;
      let totalEvalCat = 0;
      let maxTimestamp = '';
      let maxMs = -1;

      for (const [orden, ultimaEv] of ultimasPorPaso.entries()) {
        if (ultimaEv.categoria !== categoria) continue;
        pasosEnCategoria.push(orden);
        if (ultimaEv.acierto) pasosCorrectosCat += 1;
        else pasosIncorrectosCat += 1;
        const hp = historialPorPaso.get(orden) ?? [ultimaEv];
        totalEvalCat += hp.length;
        if (ultimaEv.acierto && hp.some((ev) => !ev.acierto)) {
          tuvoFalloCorregido = true;
        }
        const ms = Date.parse(ultimaEv.timestamp);
        if (Number.isFinite(ms) && ms >= maxMs) {
          maxMs = ms;
          maxTimestamp = ultimaEv.timestamp;
        } else if (!maxTimestamp) {
          maxTimestamp = ultimaEv.timestamp;
        }
      }

      if (pasosEnCategoria.length === 0) continue;
      pasosEnCategoria.sort((a, b) => a - b);

      const catsV3 = categoriasV3PorEjercicio.get(ejercicioId);
      salida.push({
        ejercicioId,
        curso: curso as CursoESO,
        categoria: categoria as CategoriaErrorId,
        rondaId: ronda.id,
        origen,
        estado: pasosIncorrectosCat > 0 ? 'incorrecto' : 'correcto',
        resolucionId: null,
        pasosEnCategoria,
        pasosCorrectosCategoria: pasosCorrectosCat,
        pasosIncorrectosCategoria: pasosIncorrectosCat,
        tuvoFalloCorregido,
        totalEvaluacionesCategoria: totalEvalCat,
        ultimoTimestamp: maxTimestamp,
        ...(catsV3 && catsV3.size > 0 && !catsV3.has(categoria as CategoriaErrorId)
          ? { tieneResolucionV3EnOtraCategoria: true }
          : {}),
      });
    }
    return salida;
  };

  const eventosMigradosV2 = ronda.evaluaciones_historicas.filter(esEvaluacionMigradaV2);
  const eventosShimLegado = ronda.evaluaciones_historicas.filter((ev) => !esEvaluacionMigradaV2(ev));
  const historicosV2 = construirListaSinResolucion(eventosMigradosV2, 'historico_v2');
  const registrosShimLegado = construirListaSinResolucion(eventosShimLegado, 'shim_legado');

  // Orden estable y legible por ID de ejercicio.
  const ordenarPorId = (a: DiagnosticoEjercicioCelda, b: DiagnosticoEjercicioCelda) =>
    a.ejercicioId.localeCompare(b.ejercicioId, 'es', { numeric: true });
  correctos.sort(ordenarPorId);
  incorrectos.sort(ordenarPorId);
  enCurso.sort(ordenarPorId);
  historicosV2.sort(ordenarPorId);
  registrosShimLegado.sort(ordenarPorId);

  // 3. Conteos agregados de legado v2 para esta casilla (solo en la ronda que lo posee).
  let legadoAgregado: DetalleCeldaMapaCalor['legado_agregado'] = null;
  if (ronda.legado_v2_agregado && moduloDestino.admiteLegadoV2) {
    const matLeg = ronda.legado_v2_agregado.matriz as unknown as MatrizProgresoGenerica;
    const celdaLeg = matLeg[categoria]?.[curso];
    if (celdaLeg && celdaLeg.aciertos + celdaLeg.fallos > 0) {
      const eventosDetalladosEnCelda = eventosMigradosV2.filter(
        (ev) => ev.curso === curso && ev.categoria === categoria
      ).length;
      legadoAgregado = {
        aciertos: celdaLeg.aciertos,
        fallos: celdaLeg.fallos,
        tiene_sin_detalle: celdaLeg.aciertos + celdaLeg.fallos > eventosDetalladosEnCelda,
      };
    }
  }

  const totalCompletadosV3 = correctos.length + incorrectos.length;
  const totalEjerciciosV3 = totalCompletadosV3 + enCurso.length;
  const pctCompletadosV3 =
    totalCompletadosV3 > 0 ? Math.round((correctos.length / totalCompletadosV3) * 100) : null;
  const soloHistorico =
    totalEjerciciosV3 === 0 &&
    (historicosV2.length > 0 || registrosShimLegado.length > 0 || legadoAgregado !== null);

  return {
    curso: curso as CursoESO,
    categoria: categoria as CategoriaErrorId,
    rondaId: ronda.id,
    rondaNombre: ronda.nombre,
    correctos,
    incorrectos,
    en_curso: enCurso,
    historicos_v2: historicosV2,
    registros_shim_legado: registrosShimLegado,
    legado_agregado: legadoAgregado,
    total_ejercicios_v3: totalEjerciciosV3,
    total_completados_v3: totalCompletadosV3,
    porcentaje_completados_v3: pctCompletadosV3,
    solo_historico: soloHistorico,
  };
}

/**
 * Construye la matriz completa de diagnóstico para una ronda (por defecto la activa)
 * reutilizando `obtenerDetalleCeldaMapaCalor` en cada casilla para garantizar coherencia
 * total entre los números de la matriz y el detalle desplegado.
 * Iterada estrictamente a partir de las categorías y cursos declarados por `DescriptorModulo`.
 */
export function calcularMatrizDiagnosticoRonda(
  progreso: ProgresoLocalV3,
  rondaId?: string,
  opciones?: { modulo?: DescriptorModulo | string }
): Record<CategoriaErrorId, Record<CursoESO, ResumenCeldaMapaCalor>> {
  const resMod = resolverModuloParaProgreso(progreso, opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  const pertenencia = validarPertenenciaModulo(progreso, moduloDestino);
  if (!pertenencia.ok) {
    throw new Error(pertenencia.errores[0]);
  }

  const matriz: Record<string, Record<string, ResumenCeldaMapaCalor>> = {};
  for (const cat of moduloDestino.categorias) {
    matriz[cat.id] = {};
    for (const curso of moduloDestino.cursos) {
      const detalle = obtenerDetalleCeldaMapaCalor(progreso, curso.id, cat.id, rondaId, {
        modulo: moduloDestino,
      });
      matriz[cat.id][curso.id] = {
        curso: curso.id as CursoESO,
        categoria: cat.id as CategoriaErrorId,
        correctos: detalle.correctos.length,
        incorrectos: detalle.incorrectos.length,
        en_curso: detalle.en_curso.length,
        historicos_v2: detalle.historicos_v2.length,
        registros_shim_legado: detalle.registros_shim_legado.length,
        legado_aciertos: detalle.legado_agregado?.aciertos ?? 0,
        legado_fallos: detalle.legado_agregado?.fallos ?? 0,
        porcentaje_completados_v3: detalle.porcentaje_completados_v3,
        solo_historico: detalle.solo_historico,
        detalle,
      };
    }
  }
  return matriz as Record<CategoriaErrorId, Record<CursoESO, ResumenCeldaMapaCalor>>;
}

/**
 * Analiza un archivo JSON para mostrar una vista previa antes de restaurar,
 * reutilizando íntegramente la validación de `importarProgresoJSON` sin modificar
 * el almacenamiento local ni duplicar reglas.
 */
export function analizarArchivoImportacionProgreso(
  contenidoJSON: string,
  progresoActual: ProgresoLocalV3,
  opciones?: {
    idsBancoActual?: Iterable<string>;
    nombreArchivo?: string;
    modulo?: DescriptorModulo | string;
  }
): ResultadoAnalisisImportacion {
  const validacion = importarProgresoJSON(contenidoJSON, progresoActual, {
    modo: 'sustituir',
    autorizado: true,
    idsBancoActual: opciones?.idsBancoActual,
    persistir: false,
    modulo: opciones?.modulo,
  });

  if (!validacion.ok || !validacion.progreso) {
    return {
      ok: false,
      estado: validacion.estado,
      mensaje: validacion.mensaje,
      errores: validacion.errores,
      advertencias: validacion.advertencias,
      idsEjerciciosAusentes: validacion.idsEjerciciosAusentes,
    };
  }

  let tipoOrigen: VistaPreviaImportacionProgreso['tipoOrigen'] = 'progreso_v3';
  let versionOrigen: VistaPreviaImportacionProgreso['versionOrigen'] = '3.0.0';
  try {
    const parsed = JSON.parse(contenidoJSON) as Record<string, unknown>;
    if (parsed.tipo === EXPORTACION_TIPO) {
      tipoOrigen = 'aula_progreso_local';
      versionOrigen = '3.0.0';
    } else if (parsed.version === '2.0.0') {
      tipoOrigen = 'sesion_v2';
      versionOrigen = '2.0.0';
    }
  } catch {
    // Ya fue validado por importarProgresoJSON.
  }

  const p = validacion.progreso;
  let totalResoluciones = 0;
  let totalResolucionesValidas = 0;
  let totalResolucionesVacias = 0;
  let totalEvaluacionesDetalladas = 0;
  let totalEvaluacionesHistoricas = 0;
  let totalRegistrosMigradosV2 = 0;
  let totalRegistrosShimLegado = 0;
  let tieneLegadoAgregado = false;
  let totalRespuestasSinDetalle = 0;
  const idsEjerciciosConActividad = new Set<string>();

  for (const ronda of p.rondas) {
    totalResoluciones += ronda.resoluciones.length;
    for (const res of ronda.resoluciones) {
      if (res.evaluaciones.length > 0) {
        totalResolucionesValidas += 1;
        idsEjerciciosConActividad.add(res.ejercicioId);
        totalEvaluacionesDetalladas += res.evaluaciones.length;
      } else {
        totalResolucionesVacias += 1;
      }
    }
    totalEvaluacionesHistoricas += ronda.evaluaciones_historicas.length;
    for (const ev of ronda.evaluaciones_historicas) {
      idsEjerciciosConActividad.add(ev.ejercicioId);
      if (esEvaluacionMigradaV2(ev)) {
        totalRegistrosMigradosV2 += 1;
      } else {
        totalRegistrosShimLegado += 1;
      }
    }
    if (ronda.legado_v2_agregado) {
      tieneLegadoAgregado = true;
      totalRespuestasSinDetalle += ronda.legado_v2_agregado.total_respuestas_sin_detalle;
    }
  }

  const rondaActiva = obtenerRondaActiva(p);
  const vistaPrevia: VistaPreviaImportacionProgreso = {
    nombreArchivo: opciones?.nombreArchivo ?? 'progreso.json',
    tipoOrigen,
    versionOrigen,
    totalRondas: p.rondas.length,
    totalResoluciones,
    totalResolucionesValidas,
    totalResolucionesVacias,
    totalEvaluacionesDetalladas,
    totalEvaluacionesHistoricas,
    totalEvaluacionesTotal:
      totalEvaluacionesDetalladas + totalEvaluacionesHistoricas + totalRespuestasSinDetalle,
    ejerciciosConActividad:
      totalRespuestasSinDetalle > 0 && idsEjerciciosConActividad.size === 0
        ? null
        : idsEjerciciosConActividad.size,
    fechaUltimaActualizacion: esFechaISOValida(p.actualizado_en) ? p.actualizado_en : null,
    tieneHistoricosV2: totalRegistrosMigradosV2 > 0 || tieneLegadoAgregado,
    totalRegistrosMigradosV2,
    totalRegistrosShimLegado,
    tieneLegadoAgregado,
    totalRespuestasSinDetalle,
    rondaActivaNombre: rondaActiva?.nombre ?? '',
    idsEjerciciosAusentes: validacion.idsEjerciciosAusentes,
    advertencias: validacion.advertencias,
  };

  return {
    ok: true,
    estado: validacion.estado,
    mensaje: validacion.mensaje,
    errores: [],
    advertencias: validacion.advertencias,
    idsEjerciciosAusentes: validacion.idsEjerciciosAusentes,
    vistaPrevia,
    progreso: p,
  };
}


