import type {
  AlcanceCurricular,
  ModalidadActividad,
  NivelDificultad,
} from './contract';

/**
 * Unión discriminada mínima de bloques de contenido para actividades multimateria.
 * Extensible mediante nuevos renderizadores en el registro de `contentRenderers.tsx`
 * sin modificar el núcleo de `StepPlayer`.
 */
export type BloqueContenido =
  | {
      tipo: 'texto';
      contenido: string;
    }
  | {
      tipo: 'expresion_latex';
      latex: string;
      fallbackTexto: string;
      displayMode?: boolean;
    };

export type MetodoEvaluacion = 'autoevaluacion' | 'determinista' | 'rubrica';

export interface OpcionRespuestaActividad {
  id: string;
  contenido: BloqueContenido;
}

export interface CriterioTextoGuiado {
  id: string;
  descripcion: string;
}

/**
 * Contrato extensible de especificación de respuesta por paso.
 * En la fase P11-B únicamente el modo `autoevaluacion` dispone de evaluación operativa.
 * Los demás modos definen su estructura de datos futura sin exponer soluciones ni
 * evaluadores ficticios en la interfaz.
 */
export type EspecificacionRespuesta =
  | {
      modo: 'autoevaluacion';
      pregunta?: string;
    }
  | {
      modo: 'numerica';
      valorExacto?: { num: string; den: string };
      tolerancia?: number;
      unidad?: string;
    }
  | {
      modo: 'opcion_unica';
      opciones: OpcionRespuestaActividad[];
      correctaId: string;
    }
  | {
      modo: 'opcion_multiple';
      opciones: OpcionRespuestaActividad[];
      correctasIds: string[];
    }
  | {
      modo: 'texto_guiado';
      criterios: CriterioTextoGuiado[];
    }
  | {
      modo: 'expresion_simbolica';
      formato: string;
      referencia: string;
    };

export type ModoEvaluacionActividad = EspecificacionRespuesta['modo'];

export interface AvisoActividad {
  tipo: string;
  titulo: string;
  detalle: string;
}

export interface ExplicacionesPasoActividad {
  porque?: string;
  porqueNo?: string;
  nota?: string;
}

export interface AlternativaPasoActividad {
  titulo: string;
  contenido: BloqueContenido[];
  nota?: string;
}

/**
 * Paso común de una actividad de aprendizaje.
 * `categoriaId` (diagnóstico/mapa de calor) y `etiquetaId` (procedimiento/etiqueta
 * didáctica del descriptor del módulo) son conceptos independientes.
 */
export interface PasoActividad {
  /**
   * Identificador permanente y estable del paso, independiente de `orden`.
   * Reordenar pasos no debe cambiar `id`. Para actividades de bancos nuevos debe
   * declararse explícitamente en origen; para Operaciones combinadas procede del
   * manifiesto externo inmutable.
   */
  id: string;
  /** Posición de navegación y presentación (y compatibilidad histórica). No es identidad permanente. */
  orden: number;
  titulo: string;
  contenido: BloqueContenido[];
  etiquetaId?: string;
  categoriaId: string;
  explicaciones?: ExplicacionesPasoActividad;
  alternativa?: AlternativaPasoActividad;
  pista?: string;
  evaluacion: EspecificacionRespuesta;
  meta?: Record<string, unknown>;
}

/**
 * Contrato común de una actividad de aprendizaje multimateria.
 * No impone campos matemáticos; los datos específicos de dominio residen opcionalmente
 * en `payloadEspecifico` y el núcleo común no depende de ellos.
 */
export interface ActividadAprendizaje {
  id: string;
  materiaId: string;
  moduloId: string;
  cursoId: string;
  bloque: string;
  dificultad: NivelDificultad;
  modalidad?: ModalidadActividad;
  alcanceCurricular?: AlcanceCurricular;
  origen: 'curado' | 'generado';
  esTrampa?: boolean;
  titulo?: string;
  contexto?: string;
  enunciado: BloqueContenido[];
  avisos?: AvisoActividad[];
  pista?: string;
  trampaHabitual?: string;
  puenteEspiral?: string;
  reflexionFinal?: string;
  categoriaPrincipalId: string;
  pasos: PasoActividad[];
  solucionFinal?: BloqueContenido[];
  contratoTipo: string;
  payloadEspecifico?: unknown;
}
