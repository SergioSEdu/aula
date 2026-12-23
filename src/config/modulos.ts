import { CATEGORIAS_ERROR, CURSOS_META } from '../types/contract';
import { LEYENDA_JERARQUIA } from '../data/curriculum';

/**
 * Clave histórica exacta de Operaciones combinadas en localStorage.
 * Se conserva sin renombrar ni migrar automáticamente para preservar el progreso existente.
 */
export const CLAVE_STORAGE_OPERACIONES_LEGADO = 'sergio_s_edu_progreso_v2';

/**
 * Prefijo namespaced para claves de almacenamiento de futuros módulos.
 */
export const PREFIJO_STORAGE_MODULOS_V3 = 'aula_progreso_v3';

export const MODULO_POR_DEFECTO_ID = 'operaciones-combinadas';
export const MATERIA_POR_DEFECTO_ID = 'matematicas';

const SLUG_IDENTIFICADOR_RE = /^[a-z0-9][a-z0-9_-]*$/;

export interface DescriptorCursoModulo {
  id: string;
  nombre: string;
  corto: string;
  etapa: string;
  diagnostico?: boolean;
}

export interface DescriptorCategoriaModulo {
  id: string;
  label: string;
  corto: string;
  descripcion: string;
}

export interface DescriptorEtiquetaPasoModulo {
  id: string;
  orden: string;
  label: string;
  simbolos?: string;
  descripcion?: string;
  className?: string;
}

export interface DescriptorModulo {
  /** Identificador estable del módulo (único en el registro). */
  id: string;
  /** Identificador estable de la materia a la que pertenece el módulo. */
  materiaId: string;
  /** Clave exclusiva en localStorage para aislar el progreso de este módulo. */
  claveStorage: string;
  /** Nombre legible del módulo. */
  nombre: string;
  /** Versión del contrato de progreso que utiliza el módulo. */
  versionContratoProgreso: '3.0.0';
  /** Cursos o niveles declarados para el módulo. */
  cursos: readonly DescriptorCursoModulo[];
  /** Categorías de diagnóstico/error propias del módulo. */
  categorias: readonly DescriptorCategoriaModulo[];
  /** Etiquetas declarativas de los pasos o niveles de resolución. */
  etiquetasPaso: readonly DescriptorEtiquetaPasoModulo[];
  /** Solo true para el módulo histórico que admite volcados/migración desde v2.0.0. */
  admiteLegadoV2: boolean;
  /** Solo true para el módulo histórico cuyos registros v3 antiguos pueden carecer de moduloId. */
  esModuloHistoricoPorDefecto: boolean;
}

export type ResultadoResolucionModulo =
  | { ok: true; modulo: DescriptorModulo }
  | { ok: false; error: string };

/**
 * Construye una clave de almacenamiento namespaced y determinista para un módulo.
 * Devuelve la clave histórica `sergio_s_edu_progreso_v2` únicamente para
 * `matematicas/operaciones-combinadas`.
 */
export function construirClaveStorageModulo(materiaId: string, moduloId: string): string {
  const materia = materiaId.trim();
  const modulo = moduloId.trim();
  if (!SLUG_IDENTIFICADOR_RE.test(materia)) {
    throw new Error(`Identificador de materia inválido para clave de almacenamiento: "${materiaId}".`);
  }
  if (!SLUG_IDENTIFICADOR_RE.test(modulo)) {
    throw new Error(`Identificador de módulo inválido para clave de almacenamiento: "${moduloId}".`);
  }
  if (materia === MATERIA_POR_DEFECTO_ID && modulo === MODULO_POR_DEFECTO_ID) {
    return CLAVE_STORAGE_OPERACIONES_LEGADO;
  }
  return `${PREFIJO_STORAGE_MODULOS_V3}:${materia}:${modulo}`;
}

/**
 * Descriptor único actualmente registrado en producción: Operaciones combinadas.
 * Reutiliza las definiciones existentes en `CURSOS_META`, `CATEGORIAS_ERROR` y
 * `LEYENDA_JERARQUIA` sin duplicar datos ni inventar módulos futuros.
 */
export const MODULO_OPERACIONES_COMBINADAS: DescriptorModulo = {
  id: MODULO_POR_DEFECTO_ID,
  materiaId: MATERIA_POR_DEFECTO_ID,
  claveStorage: CLAVE_STORAGE_OPERACIONES_LEGADO,
  nombre: 'Números, operaciones y cálculo',
  versionContratoProgreso: '3.0.0',
  cursos: CURSOS_META.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    corto: c.corto,
    etapa: c.etapa,
    ...(c.diagnostico !== undefined ? { diagnostico: c.diagnostico } : {}),
  })),
  categorias: CATEGORIAS_ERROR.map((cat) => ({
    id: cat.id,
    label: cat.label,
    corto: cat.corto,
    descripcion: cat.descripcion,
  })),
  etiquetasPaso: LEYENDA_JERARQUIA.map((item) => ({
    id: item.nivel,
    orden: item.orden,
    label: item.nombre,
    simbolos: item.simbolos,
    descripcion: item.regla,
    className: item.className,
  })),
  admiteLegadoV2: true,
  esModuloHistoricoPorDefecto: true,
};

function esDescriptorValido(descriptor: unknown): descriptor is DescriptorModulo {
  return typeof descriptor === 'object' && descriptor !== null && !Array.isArray(descriptor);
}

function esOperacionesHistorico(descriptor: DescriptorModulo): boolean {
  return (
    descriptor.id === MODULO_POR_DEFECTO_ID &&
    descriptor.materiaId === MATERIA_POR_DEFECTO_ID
  );
}

/**
 * Valida la integridad estructural y las reglas de aislamiento de clave de un descriptor de módulo.
 */
export function validarDescriptorModulo(descriptor: unknown): string[] {
  const errores: string[] = [];
  if (!esDescriptorValido(descriptor)) {
    return ['El descriptor de módulo debe ser un objeto válido.'];
  }

  if (typeof descriptor.id !== 'string' || !SLUG_IDENTIFICADOR_RE.test(descriptor.id.trim())) {
    errores.push('descriptor.id debe ser un identificador no vacío en formato slug.');
  }
  if (
    typeof descriptor.materiaId !== 'string' ||
    !SLUG_IDENTIFICADOR_RE.test(descriptor.materiaId.trim())
  ) {
    errores.push('descriptor.materiaId debe ser un identificador no vacío en formato slug.');
  }
  if (typeof descriptor.nombre !== 'string' || descriptor.nombre.trim().length === 0) {
    errores.push('descriptor.nombre debe ser un texto no vacío.');
  }
  if (typeof descriptor.claveStorage !== 'string' || descriptor.claveStorage.trim().length === 0) {
    errores.push('descriptor.claveStorage debe ser una clave no vacía.');
  }
  if (descriptor.versionContratoProgreso !== '3.0.0') {
    errores.push('descriptor.versionContratoProgreso debe ser "3.0.0".');
  }
  if (!Array.isArray(descriptor.cursos) || descriptor.cursos.length === 0) {
    errores.push('descriptor.cursos debe ser una lista no vacía.');
  }
  if (!Array.isArray(descriptor.categorias) || descriptor.categorias.length === 0) {
    errores.push('descriptor.categorias debe ser una lista no vacía.');
  }
  if (!Array.isArray(descriptor.etiquetasPaso) || descriptor.etiquetasPaso.length === 0) {
    errores.push('descriptor.etiquetasPaso debe ser una lista no vacía.');
  }

  if (errores.length === 0) {
    const esHistorico = esOperacionesHistorico(descriptor);
    const claveEsperada = construirClaveStorageModulo(descriptor.materiaId, descriptor.id);
    if (!esHistorico && descriptor.claveStorage === CLAVE_STORAGE_OPERACIONES_LEGADO) {
      errores.push(
        `El módulo "${descriptor.id}" no puede reutilizar la clave histórica "${CLAVE_STORAGE_OPERACIONES_LEGADO}".`
      );
    } else if (descriptor.claveStorage !== claveEsperada) {
      errores.push(
        `La claveStorage "${descriptor.claveStorage}" no coincide con la clave esperada "${claveEsperada}" para ${descriptor.materiaId}/${descriptor.id}.`
      );
    }
    if (!esHistorico && descriptor.esModuloHistoricoPorDefecto) {
      errores.push(
        `Solo el módulo "${MODULO_POR_DEFECTO_ID}" puede declararse como módulo histórico por defecto.`
      );
    }
    if (!esHistorico && descriptor.admiteLegadoV2) {
      errores.push(
        `Solo el módulo "${MODULO_POR_DEFECTO_ID}" puede admitir registros heredados v2.0.0.`
      );
    }
  }

  return errores;
}

const REGISTRO_MODULOS = new Map<string, DescriptorModulo>([
  [MODULO_OPERACIONES_COMBINADAS.id, MODULO_OPERACIONES_COMBINADAS],
]);

export function obtenerModuloPorId(id: string): DescriptorModulo | null {
  if (typeof id !== 'string') return null;
  return REGISTRO_MODULOS.get(id.trim()) ?? null;
}

export function obtenerModulosRegistrados(): DescriptorModulo[] {
  return Array.from(REGISTRO_MODULOS.values());
}

/**
 * Registra un descriptor de módulo nuevo validando ausencia de colisiones de ID o claveStorage.
 * No se utiliza en arranque para registrar módulos inexistentes o en preparación.
 */
export function registrarModulo(descriptor: DescriptorModulo): DescriptorModulo {
  const errores = validarDescriptorModulo(descriptor);
  if (errores.length > 0) {
    throw new Error(`Descriptor de módulo inválido: ${errores[0]}`);
  }
  if (REGISTRO_MODULOS.has(descriptor.id)) {
    throw new Error(`Ya existe un módulo registrado con id "${descriptor.id}".`);
  }
  for (const existente of REGISTRO_MODULOS.values()) {
    if (existente.claveStorage === descriptor.claveStorage) {
      throw new Error(
        `Colisión de claveStorage "${descriptor.claveStorage}" con el módulo "${existente.id}".`
      );
    }
  }
  REGISTRO_MODULOS.set(descriptor.id, descriptor);
  return descriptor;
}

/**
 * Resuelve un módulo opcional:
 * - `undefined`: devuelve el módulo histórico por defecto (`MODULO_OPERACIONES_COMBINADAS`).
 * - `string`: busca únicamente en el registro; rechaza explícitamente IDs desconocidos.
 * - `DescriptorModulo`: valida el descriptor y sus reglas de aislamiento de clave.
 */
export function resolverModulo(modulo?: DescriptorModulo | string): ResultadoResolucionModulo {
  if (modulo === undefined) {
    return { ok: true, modulo: MODULO_OPERACIONES_COMBINADAS };
  }
  if (typeof modulo === 'string') {
    const idLimpio = modulo.trim();
    if (idLimpio.length === 0) {
      return { ok: false, error: 'El identificador de módulo no puede estar vacío.' };
    }
    const encontrado = REGISTRO_MODULOS.get(idLimpio);
    if (!encontrado) {
      return { ok: false, error: `Módulo desconocido o no registrado: "${idLimpio}".` };
    }
    return { ok: true, modulo: encontrado };
  }

  const errores = validarDescriptorModulo(modulo);
  if (errores.length > 0) {
    return { ok: false, error: errores[0] };
  }
  return { ok: true, modulo };
}

/**
 * Devuelve la clave de almacenamiento verificada de un módulo.
 */
export function resolverClaveStorageModulo(
  modulo?: DescriptorModulo | string
): { ok: true; modulo: DescriptorModulo; claveStorage: string } | { ok: false; error: string } {
  const resolucion = resolverModulo(modulo);
  if (!resolucion.ok) {
    return resolucion;
  }
  return {
    ok: true,
    modulo: resolucion.modulo,
    claveStorage: resolucion.modulo.claveStorage,
  };
}

/**
 * Devuelve los identificadores de curso declarados por un módulo.
 */
export function obtenerIdsCursosModulo(modulo: DescriptorModulo): string[] {
  return modulo.cursos.map((c) => c.id);
}

/**
 * Devuelve los identificadores de categoría declarados por un módulo.
 */
export function obtenerIdsCategoriasModulo(modulo: DescriptorModulo): string[] {
  return modulo.categorias.map((c) => c.id);
}

/**
 * Comprueba si un identificador de curso pertenece exactamente al descriptor del módulo.
 */
export function esCursoPermitidoEnModulo(modulo: DescriptorModulo, curso: unknown): curso is string {
  return typeof curso === 'string' && modulo.cursos.some((c) => c.id === curso);
}

/**
 * Comprueba si un identificador de categoría pertenece exactamente al descriptor del módulo.
 */
export function esCategoriaPermitidaEnModulo(
  modulo: DescriptorModulo,
  categoria: unknown
): categoria is string {
  return typeof categoria === 'string' && modulo.categorias.some((c) => c.id === categoria);
}

export function obtenerCursoMetaModulo(
  modulo: DescriptorModulo,
  cursoId: string
): DescriptorCursoModulo | null {
  return modulo.cursos.find((c) => c.id === cursoId) ?? null;
}

export function obtenerCategoriaMetaModulo(
  modulo: DescriptorModulo,
  categoriaId: string
): DescriptorCategoriaModulo | null {
  return modulo.categorias.find((c) => c.id === categoriaId) ?? null;
}

export function obtenerEtiquetaPasoModulo(
  modulo: DescriptorModulo,
  etiquetaId: string
): DescriptorEtiquetaPasoModulo | null {
  return modulo.etiquetasPaso.find((e) => e.id === etiquetaId) ?? null;
}

/**
 * Resuelve el descriptor aplicable a un objeto de progreso:
 * - Si el llamador pasa `modulo`, se valida estrictamente ese descriptor.
 * - Si no se pasa `modulo` y el objeto declara `moduloId`, se busca en el registro
 *   (rechazando explícitamente IDs desconocidos en lugar de caer al módulo histórico).
 * - Si no se pasa `modulo` ni existe `moduloId`, solo se admite compatibilidad histórica
 *   cuando `materia === 'matematicas'`.
 */
export function resolverModuloParaProgreso(
  progreso: { moduloId?: unknown; materia?: unknown },
  modulo?: DescriptorModulo | string
): ResultadoResolucionModulo {
  if (modulo !== undefined) {
    return resolverModulo(modulo);
  }
  if (progreso.moduloId !== undefined) {
    if (typeof progreso.moduloId !== 'string' || progreso.moduloId.trim().length === 0) {
      return { ok: false, error: 'El progreso contiene un moduloId inválido.' };
    }
    return resolverModulo(progreso.moduloId);
  }
  if (progreso.materia === MATERIA_POR_DEFECTO_ID) {
    return { ok: true, modulo: MODULO_OPERACIONES_COMBINADAS };
  }
  return {
    ok: false,
    error: `El progreso de materia "${String(progreso.materia ?? 'sin especificar')}" no declara moduloId y no coincide con el módulo histórico.`,
  };
}
