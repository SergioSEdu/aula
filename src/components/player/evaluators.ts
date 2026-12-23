import {
  esCategoriaPermitidaEnModulo,
  type DescriptorModulo,
} from '../../config/modulos';
import type {
  EspecificacionRespuesta,
  MetodoEvaluacion,
  ModoEvaluacionActividad,
  PasoActividad,
} from '../../types/actividad';

export const EVALUADOR_AUTOEVALUACION_ID = 'autoevaluacion-manual/v1';

export interface ContextoEvaluadorPaso {
  modulo: DescriptorModulo;
  actividadId: string;
  paso: PasoActividad;
}

export interface ResultadoEvaluacionPaso {
  correcto: boolean;
  metodo: MetodoEvaluacion;
  evaluadorId: string;
  categoriaId: string;
  feedback?: string;
  detalle?: Record<string, unknown>;
}

export interface EntradaAutoevaluacionManual {
  acierto: boolean;
  categoriaId: string;
}

/**
 * Interfaz pura de evaluación de paso, independiente de React, de `localStorage`
 * y de `progressStorage`. La persistencia corresponde siempre a la capa de progreso.
 */
export interface EvaluadorPaso<TEspec extends EspecificacionRespuesta = EspecificacionRespuesta> {
  id: string;
  modo: TEspec['modo'];
  metodo: MetodoEvaluacion;
  evaluar(
    respuestaUsuario: unknown,
    especificacion: TEspec,
    contexto: ContextoEvaluadorPaso
  ): ResultadoEvaluacionPaso;
}

export type RegistroEvaluadoresPaso = Partial<Record<ModoEvaluacionActividad, EvaluadorPaso>>;

function esEntradaAutoevaluacionValida(val: unknown): val is EntradaAutoevaluacionManual {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  const obj = val as Record<string, unknown>;
  return typeof obj.acierto === 'boolean' && typeof obj.categoriaId === 'string';
}

/**
 * Único evaluador operativo en P11-B: autoevaluación manual (Sí/No + categoría diagnóstica).
 * Valida estrictamente que la categoría pertenezca al `DescriptorModulo` activo.
 */
export const evaluadorAutoevaluacion: EvaluadorPaso<
  Extract<EspecificacionRespuesta, { modo: 'autoevaluacion' }>
> = {
  id: EVALUADOR_AUTOEVALUACION_ID,
  modo: 'autoevaluacion',
  metodo: 'autoevaluacion',
  evaluar(respuestaUsuario, _especificacion, contexto) {
    if (!esEntradaAutoevaluacionValida(respuestaUsuario)) {
      throw new Error(
        'Entrada de autoevaluación inválida: se esperaba { acierto: boolean, categoriaId: string }.'
      );
    }
    const categoriaId = respuestaUsuario.categoriaId.trim();
    if (!esCategoriaPermitidaEnModulo(contexto.modulo, categoriaId)) {
      throw new Error(
        `La categoría "${categoriaId}" no está permitida en el módulo "${contexto.modulo.id}".`
      );
    }
    return {
      correcto: respuestaUsuario.acierto,
      metodo: 'autoevaluacion',
      evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
      categoriaId,
    };
  },
};

/**
 * Registro por defecto de evaluadores en P11-B.
 * No incluye evaluadores automáticos, simbólicos, numéricos, tipo test ni de texto/IA.
 */
export const EVALUADORES_POR_DEFECTO: RegistroEvaluadoresPaso = {
  autoevaluacion: evaluadorAutoevaluacion as EvaluadorPaso,
};

export function crearRegistroEvaluadores(
  extensiones?: RegistroEvaluadoresPaso
): RegistroEvaluadoresPaso {
  if (!extensiones) return { ...EVALUADORES_POR_DEFECTO };
  return { ...EVALUADORES_POR_DEFECTO, ...extensiones };
}

export function obtenerEvaluadorPorModo(
  registro: RegistroEvaluadoresPaso,
  modo: ModoEvaluacionActividad
): EvaluadorPaso | null {
  if (!Object.prototype.hasOwnProperty.call(registro, modo)) return null;
  return registro[modo] ?? null;
}
