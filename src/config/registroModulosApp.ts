import type { ReactNode } from 'react';
import {
  validarDescriptorModulo,
  type DescriptorModulo,
} from './modulos';
import type { ActividadAprendizaje } from '../types/actividad';
import type { RegistroRenderizadoresContenido } from '../components/player/contentRenderers';
import type { RegistroEvaluadoresPaso } from '../components/player/evaluators';
import { DEFINICION_OPERACIONES_COMBINADAS } from '../modulos/operacionesCombinadas';

const SLUG_IDENTIFICADOR_RE = /^[a-z0-9][a-z0-9_-]*$/;

export type EstadoModuloApp =
  | 'activo'
  | 'experimental'
  | 'desactivado'
  | 'en_preparacion';

export const ESTADOS_MODULO_APP: readonly EstadoModuloApp[] = Object.freeze([
  'activo',
  'experimental',
  'desactivado',
  'en_preparacion',
]);

export interface MetadatosEditorialesModuloApp {
  descripcion: string;
  resumenCursos: string;
  etapa?: string;
  /** Permite ocultar explícitamente un módulo `en_preparacion` del catálogo informativo. */
  visibleEnCatalogo?: boolean;
}

export interface ResumenActividadModulo {
  id: string;
  bloque: string;
  texto: string;
}

export interface ProveedorActividadesModulo<TEntrada = unknown> {
  obtenerTodas(): readonly TEntrada[];
  obtenerPorCurso(cursoId: string): readonly TEntrada[];
  obtenerIds(): readonly string[];
  obtenerResumenMapaCalor?(id: string, cursoId: string): ResumenActividadModulo | undefined;
}

export type AdaptadorActividadModulo<TEntrada = unknown> = (
  entrada: TEntrada
) => ActividadAprendizaje;

export interface HuellaVersionModuloApp {
  sha256Banco?: string;
  firmaContenidoBanco?: string;
  firmaContenidoEjercicio?: string;
}

export interface ProveedorHuellasModulo<TEntrada = unknown> {
  calcularHuellaBanco(): HuellaVersionModuloApp;
  calcularHuellaActividad?(entrada: TEntrada): HuellaVersionModuloApp;
}

export interface ResultadoVerificacionAliasModulo {
  resuelto: boolean;
  pasoId?: string;
  motivo?: string;
}

export interface VerificadorAliasModulo {
  verificarAlias(
    pasoId: string,
    opciones?: Record<string, unknown>
  ): ResultadoVerificacionAliasModulo;
}

export interface ExtensionesVisorModulo {
  renderizadores?: RegistroRenderizadoresContenido;
  evaluadores?: RegistroEvaluadoresPaso;
}

export interface ExtensionDocenteModulo {
  id: string;
  titulo: string;
  descripcion?: string;
  render?: () => ReactNode;
}

/**
 * Definición de integración de un módulo educativo en la capa de aplicación.
 * Referencia un `DescriptorModulo` existente (P9/P10) sin duplicar sus claves,
 * cursos, categorías ni configuración de persistencia.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface DefinicionModuloApp<TEntrada = any> {
  id: string;
  materiaId: string;
  descriptor: DescriptorModulo;
  nombre: string;
  metadatos: MetadatosEditorialesModuloApp;
  estado: EstadoModuloApp;
  /** Cuando es `true`, exige declarar `vistaLaboratorio` o `vistaLaboratorioId` para ser `activo`. */
  requiereVistaLaboratorio?: boolean;
  vistaLaboratorioId?: string;
  vistaLaboratorio?: (props?: Record<string, unknown>) => ReactNode;
  proveedorActividades?: ProveedorActividadesModulo<TEntrada>;
  adaptadorActividad?: AdaptadorActividadModulo<TEntrada>;
  proveedorHuellas?: ProveedorHuellasModulo<TEntrada>;
  verificadorAlias?: VerificadorAliasModulo;
  extensionesVisor?: ExtensionesVisorModulo;
  extensionDocente?: ExtensionDocenteModulo;
}

export interface EntradaCatalogoModuloApp {
  id: string;
  materiaId: string;
  nombre: string;
  estado: EstadoModuloApp;
  metadatos: MetadatosEditorialesModuloApp;
  /** `true` únicamente para módulos válidos con `estado === 'activo'`. */
  operativo: boolean;
}

export interface ResultadoValidacionRegistroModulos {
  ok: boolean;
  errores: string[];
}

export interface RegistroModulosApp {
  obtenerPorId(id: string): DefinicionModuloApp | null;
  obtenerOperativoPorId(id: string): DefinicionModuloApp | null;
  esModuloOperativo(id: string): boolean;
  obtenerTodos(): DefinicionModuloApp[];
  obtenerOperativos(): DefinicionModuloApp[];
  obtenerEnPreparacion(): DefinicionModuloApp[];
  obtenerCatalogoPublico(): EntradaCatalogoModuloApp[];
  registrar(definicion: DefinicionModuloApp): DefinicionModuloApp;
}

function esObjetoPlano(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function esTextoNoVacio(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function esEstadoModuloValido(val: unknown): val is EstadoModuloApp {
  return (
    typeof val === 'string' &&
    (ESTADOS_MODULO_APP as readonly string[]).includes(val)
  );
}

/**
 * Valida la coherencia estructural y de disponibilidad de una definición de módulo
 * de aplicación sin instanciar UI ni tocar el almacenamiento local.
 */
export function validarDefinicionModuloApp(definicion: unknown): string[] {
  const errores: string[] = [];
  if (!esObjetoPlano(definicion)) {
    return ['La definición de módulo de aplicación debe ser un objeto válido.'];
  }

  const refId = esTextoNoVacio(definicion.id) ? definicion.id.trim() : '(sin id)';
  const prefijo = `Módulo "${refId}":`;

  if (!esTextoNoVacio(definicion.id) || !SLUG_IDENTIFICADOR_RE.test(definicion.id.trim())) {
    errores.push(`${prefijo} id debe ser un slug no vacío.`);
  }
  if (
    !esTextoNoVacio(definicion.materiaId) ||
    !SLUG_IDENTIFICADOR_RE.test(definicion.materiaId.trim())
  ) {
    errores.push(`${prefijo} materiaId debe ser un slug no vacío.`);
  }
  if (!esTextoNoVacio(definicion.nombre)) {
    errores.push(`${prefijo} nombre debe ser un texto no vacío.`);
  }
  if (!esEstadoModuloValido(definicion.estado)) {
    errores.push(
      `${prefijo} estado inválido ("${String(definicion.estado)}"). Valores admitidos: ${ESTADOS_MODULO_APP.join(', ')}.`
    );
  }

  if (!esObjetoPlano(definicion.metadatos)) {
    errores.push(`${prefijo} metadatos editoriales obligatorios.`);
  } else {
    if (!esTextoNoVacio(definicion.metadatos.descripcion)) {
      errores.push(`${prefijo} metadatos.descripcion debe ser un texto no vacío.`);
    }
    if (!esTextoNoVacio(definicion.metadatos.resumenCursos)) {
      errores.push(`${prefijo} metadatos.resumenCursos debe ser un texto no vacío.`);
    }
    if (
      definicion.metadatos.etapa !== undefined &&
      !esTextoNoVacio(definicion.metadatos.etapa)
    ) {
      errores.push(`${prefijo} metadatos.etapa debe ser un texto no vacío cuando está presente.`);
    }
    if (
      definicion.metadatos.visibleEnCatalogo !== undefined &&
      typeof definicion.metadatos.visibleEnCatalogo !== 'boolean'
    ) {
      errores.push(`${prefijo} metadatos.visibleEnCatalogo debe ser booleano.`);
    }
  }

  // Coherencia con el descriptor de persistencia P9/P10.
  if (!esObjetoPlano(definicion.descriptor)) {
    errores.push(`${prefijo} debe referenciar un descriptor de persistencia válido.`);
  } else {
    const erroresDescriptor = validarDescriptorModulo(definicion.descriptor);
    for (const err of erroresDescriptor) {
      errores.push(`${prefijo} descriptor inválido — ${err}`);
    }
    if (esTextoNoVacio(definicion.id) && definicion.descriptor.id !== definicion.id) {
      errores.push(
        `${prefijo} descriptor.id ("${String(definicion.descriptor.id)}") no coincide con id ("${definicion.id}").`
      );
    }
    if (
      esTextoNoVacio(definicion.materiaId) &&
      definicion.descriptor.materiaId !== definicion.materiaId
    ) {
      errores.push(
        `${prefijo} descriptor.materiaId ("${String(definicion.descriptor.materiaId)}") no coincide con materiaId ("${definicion.materiaId}").`
      );
    }
  }

  // Requisitos obligatorios cuando el módulo está marcado como `activo`.
  const esActivo = definicion.estado === 'activo';
  if (esActivo) {
    if (!esObjetoPlano(definicion.proveedorActividades)) {
      errores.push(`${prefijo} un módulo activo requiere proveedorActividades.`);
    } else {
      const prov = definicion.proveedorActividades;
      if (typeof prov.obtenerTodas !== 'function') {
        errores.push(`${prefijo} proveedorActividades.obtenerTodas debe ser una función.`);
      }
      if (typeof prov.obtenerPorCurso !== 'function') {
        errores.push(`${prefijo} proveedorActividades.obtenerPorCurso debe ser una función.`);
      }
      if (typeof prov.obtenerIds !== 'function') {
        errores.push(`${prefijo} proveedorActividades.obtenerIds debe ser una función.`);
      }
      if (
        prov.obtenerResumenMapaCalor !== undefined &&
        typeof prov.obtenerResumenMapaCalor !== 'function'
      ) {
        errores.push(`${prefijo} proveedorActividades.obtenerResumenMapaCalor debe ser una función.`);
      }
    }

    if (typeof definicion.adaptadorActividad !== 'function') {
      errores.push(`${prefijo} un módulo activo requiere adaptadorActividad compatible con ActividadAprendizaje.`);
    }

    if (definicion.requiereVistaLaboratorio === true) {
      const tieneVistaFn = typeof definicion.vistaLaboratorio === 'function';
      const tieneVistaId = esTextoNoVacio(definicion.vistaLaboratorioId);
      if (!tieneVistaFn && !tieneVistaId) {
        errores.push(
          `${prefijo} requiereVistaLaboratorio=true exige vistaLaboratorio o vistaLaboratorioId.`
        );
      }
    }
  } else {
    if (definicion.proveedorActividades !== undefined && !esObjetoPlano(definicion.proveedorActividades)) {
      errores.push(`${prefijo} proveedorActividades debe ser un objeto cuando está presente.`);
    }
    if (definicion.adaptadorActividad !== undefined && typeof definicion.adaptadorActividad !== 'function') {
      errores.push(`${prefijo} adaptadorActividad debe ser una función cuando está presente.`);
    }
  }

  // Coherencia de extensiones opcionales.
  if (definicion.vistaLaboratorio !== undefined && typeof definicion.vistaLaboratorio !== 'function') {
    errores.push(`${prefijo} vistaLaboratorio debe ser una función cuando está presente.`);
  }
  if (definicion.vistaLaboratorioId !== undefined && !esTextoNoVacio(definicion.vistaLaboratorioId)) {
    errores.push(`${prefijo} vistaLaboratorioId debe ser un texto no vacío cuando está presente.`);
  }

  if (definicion.proveedorHuellas !== undefined) {
    if (!esObjetoPlano(definicion.proveedorHuellas)) {
      errores.push(`${prefijo} proveedorHuellas debe ser un objeto.`);
    } else {
      if (typeof definicion.proveedorHuellas.calcularHuellaBanco !== 'function') {
        errores.push(`${prefijo} proveedorHuellas.calcularHuellaBanco debe ser una función.`);
      }
      if (
        definicion.proveedorHuellas.calcularHuellaActividad !== undefined &&
        typeof definicion.proveedorHuellas.calcularHuellaActividad !== 'function'
      ) {
        errores.push(`${prefijo} proveedorHuellas.calcularHuellaActividad debe ser una función.`);
      }
    }
  }

  if (definicion.verificadorAlias !== undefined) {
    if (
      !esObjetoPlano(definicion.verificadorAlias) ||
      typeof definicion.verificadorAlias.verificarAlias !== 'function'
    ) {
      errores.push(`${prefijo} verificadorAlias.verificarAlias debe ser una función.`);
    }
  }

  if (definicion.extensionesVisor !== undefined) {
    if (!esObjetoPlano(definicion.extensionesVisor)) {
      errores.push(`${prefijo} extensionesVisor debe ser un objeto.`);
    } else {
      if (
        definicion.extensionesVisor.renderizadores !== undefined &&
        !esObjetoPlano(definicion.extensionesVisor.renderizadores)
      ) {
        errores.push(`${prefijo} extensionesVisor.renderizadores debe ser un objeto.`);
      }
      if (
        definicion.extensionesVisor.evaluadores !== undefined &&
        !esObjetoPlano(definicion.extensionesVisor.evaluadores)
      ) {
        errores.push(`${prefijo} extensionesVisor.evaluadores debe ser un objeto.`);
      }
    }
  }

  if (definicion.extensionDocente !== undefined) {
    if (!esObjetoPlano(definicion.extensionDocente)) {
      errores.push(`${prefijo} extensionDocente debe ser un objeto.`);
    } else {
      if (!esTextoNoVacio(definicion.extensionDocente.id)) {
        errores.push(`${prefijo} extensionDocente.id debe ser un texto no vacío.`);
      }
      if (!esTextoNoVacio(definicion.extensionDocente.titulo)) {
        errores.push(`${prefijo} extensionDocente.titulo debe ser un texto no vacío.`);
      }
      if (
        definicion.extensionDocente.render !== undefined &&
        typeof definicion.extensionDocente.render !== 'function'
      ) {
        errores.push(`${prefijo} extensionDocente.render debe ser una función cuando está presente.`);
      }
    }
  }

  return errores;
}

/**
 * Valida una lista completa de definiciones comprobando coherencia individual,
 * unicidad de IDs y ausencia de colisiones de clave de almacenamiento.
 */
export function validarRegistroModulosApp(
  definiciones: readonly DefinicionModuloApp[]
): ResultadoValidacionRegistroModulos {
  const errores: string[] = [];
  const idsVistos = new Set<string>();
  const clavesVistas = new Map<string, string>();

  for (const def of definiciones) {
    const erroresDef = validarDefinicionModuloApp(def);
    errores.push(...erroresDef);

    if (esObjetoPlano(def) && esTextoNoVacio(def.id)) {
      if (idsVistos.has(def.id)) {
        errores.push(`ID de módulo duplicado en el registro: "${def.id}".`);
      } else {
        idsVistos.add(def.id);
      }

      if (esObjetoPlano(def.descriptor) && esTextoNoVacio(def.descriptor.claveStorage)) {
        const previo = clavesVistas.get(def.descriptor.claveStorage);
        if (previo && previo !== def.id) {
          errores.push(
            `Colisión de claveStorage "${def.descriptor.claveStorage}" entre "${previo}" y "${def.id}".`
          );
        } else {
          clavesVistas.set(def.descriptor.claveStorage, def.id);
        }
      }
    }
  }

  return { ok: errores.length === 0, errores };
}

/**
 * Comprueba en tiempo de ejecución que una actividad producida por un adaptador
 * cumple la estructura mínima del contrato común `ActividadAprendizaje`.
 */
export function esActividadAprendizajeValida(
  actividad: unknown,
  moduloEsperado?: { id: string; materiaId: string }
): actividad is ActividadAprendizaje {
  if (!esObjetoPlano(actividad)) return false;
  if (!esTextoNoVacio(actividad.id)) return false;
  if (!esTextoNoVacio(actividad.materiaId)) return false;
  if (!esTextoNoVacio(actividad.moduloId)) return false;
  if (!esTextoNoVacio(actividad.cursoId)) return false;
  if (!esTextoNoVacio(actividad.contratoTipo)) return false;
  if (!Array.isArray(actividad.enunciado)) return false;
  if (!Array.isArray(actividad.pasos)) return false;
  if (moduloEsperado) {
    if (actividad.moduloId !== moduloEsperado.id) return false;
    if (actividad.materiaId !== moduloEsperado.materiaId) return false;
  }
  return true;
}

/**
 * Crea un registro estático, tipado y aislado de módulos de aplicación.
 * No admite carga remota de plugins ni importaciones dinámicas arbitrarias.
 */
export function crearRegistroModulosApp(
  definicionesIniciales: readonly DefinicionModuloApp[] = []
): RegistroModulosApp {
  const mapa = new Map<string, DefinicionModuloApp>();

  const registrar = (definicion: DefinicionModuloApp): DefinicionModuloApp => {
    const erroresDef = validarDefinicionModuloApp(definicion);
    if (erroresDef.length > 0) {
      throw new Error(`Definición de módulo inválida: ${erroresDef[0]}`);
    }
    if (mapa.has(definicion.id)) {
      throw new Error(`ID de módulo duplicado en el registro: "${definicion.id}".`);
    }
    for (const existente of mapa.values()) {
      if (existente.descriptor.claveStorage === definicion.descriptor.claveStorage) {
        throw new Error(
          `Colisión de claveStorage "${definicion.descriptor.claveStorage}" entre "${existente.id}" y "${definicion.id}".`
        );
      }
    }
    mapa.set(definicion.id, definicion);
    return definicion;
  };

  for (const def of definicionesIniciales) {
    registrar(def);
  }

  const esModuloOperativoInterno = (def: DefinicionModuloApp | undefined): boolean => {
    if (!def) return false;
    if (def.estado !== 'activo') return false;
    return validarDefinicionModuloApp(def).length === 0;
  };

  return {
    obtenerPorId(id: string): DefinicionModuloApp | null {
      if (typeof id !== 'string') return null;
      return mapa.get(id.trim()) ?? null;
    },
    obtenerOperativoPorId(id: string): DefinicionModuloApp | null {
      if (typeof id !== 'string') return null;
      const def = mapa.get(id.trim());
      return esModuloOperativoInterno(def) ? def! : null;
    },
    esModuloOperativo(id: string): boolean {
      if (typeof id !== 'string') return false;
      return esModuloOperativoInterno(mapa.get(id.trim()));
    },
    obtenerTodos(): DefinicionModuloApp[] {
      return Array.from(mapa.values());
    },
    obtenerOperativos(): DefinicionModuloApp[] {
      return Array.from(mapa.values()).filter((def) => esModuloOperativoInterno(def));
    },
    obtenerEnPreparacion(): DefinicionModuloApp[] {
      return Array.from(mapa.values()).filter((def) => def.estado === 'en_preparacion');
    },
    obtenerCatalogoPublico(): EntradaCatalogoModuloApp[] {
      const resultado: EntradaCatalogoModuloApp[] = [];
      for (const def of mapa.values()) {
        if (def.estado === 'activo' && esModuloOperativoInterno(def)) {
          resultado.push({
            id: def.id,
            materiaId: def.materiaId,
            nombre: def.nombre,
            estado: def.estado,
            metadatos: def.metadatos,
            operativo: true,
          });
        } else if (
          def.estado === 'en_preparacion' &&
          def.metadatos.visibleEnCatalogo !== false
        ) {
          resultado.push({
            id: def.id,
            materiaId: def.materiaId,
            nombre: def.nombre,
            estado: def.estado,
            metadatos: def.metadatos,
            operativo: false,
          });
        }
        // `experimental` y `desactivado` nunca se exponen al catálogo público del alumnado.
      }
      return resultado;
    },
    registrar,
  };
}

/**
 * Registro estático global de aplicación.
 * Inicialmente incluye exclusivamente Operaciones combinadas como módulo activo.
 */
export const REGISTRO_MODULOS_APP: RegistroModulosApp = crearRegistroModulosApp([
  DEFINICION_OPERACIONES_COMBINADAS,
]);

export function obtenerModuloAppPorId(id: string): DefinicionModuloApp | null {
  return REGISTRO_MODULOS_APP.obtenerPorId(id);
}

export function obtenerModuloAppOperativo(id: string): DefinicionModuloApp | null {
  return REGISTRO_MODULOS_APP.obtenerOperativoPorId(id);
}

export function obtenerModulosAppOperativos(): DefinicionModuloApp[] {
  return REGISTRO_MODULOS_APP.obtenerOperativos();
}

export function obtenerCatalogoPublicoModulosApp(): EntradaCatalogoModuloApp[] {
  return REGISTRO_MODULOS_APP.obtenerCatalogoPublico();
}
