import {
  MATERIA_POR_DEFECTO_ID,
  MODULO_POR_DEFECTO_ID,
} from '../config/modulos';
import type {
  ActividadAprendizaje,
  AvisoActividad,
  BloqueContenido,
  PasoActividad,
} from '../types/actividad';
import type { EjercicioCombinado, PasoResolucion } from '../types/contract';
import {
  MANIFIESTO_PASOS_OPERACIONES,
  resolverPasoIdsEjercicio,
  type ManifiestoPasosOperaciones,
} from './operacionesCombinadasPasoIds';

export const CONTRATO_OPERACIONES_COMBINADAS = 'operaciones-combinadas/v1';

export interface OpcionesAdaptacionOperaciones {
  /** Permite pasar un manifiesto versionado específico en pruebas o mantenimiento controlado. */
  manifiesto?: ManifiestoPasosOperaciones;
}

/**
 * @deprecated Solo identifica alias históricos emitidos en P11-B (`${ejercicioId}:p${pasoOrden}`).
 * No debe utilizarse para asignar identidades permanentes de paso (`PasoActividad.id`).
 */
export function generarPasoIdOperaciones(ejercicioId: string, pasoOrden: number): string {
  return `${ejercicioId}:p${pasoOrden}`;
}

function adaptarPasoOperaciones(pasoId: string, paso: PasoResolucion): PasoActividad {
  const contenido: BloqueContenido[] = [
    {
      tipo: 'expresion_latex',
      latex: paso.expresion_latex,
      fallbackTexto: paso.expresion_texto,
      displayMode: true,
    },
  ];

  const explicaciones: PasoActividad['explicaciones'] = {
    porque: paso.por_que,
    porqueNo: paso.por_que_no,
  };

  const alternativa = paso.camino_alternativo
    ? {
        titulo: paso.camino_alternativo.titulo,
        contenido: [
          {
            tipo: 'expresion_latex' as const,
            latex: paso.camino_alternativo.expresion_latex,
            fallbackTexto: paso.camino_alternativo.expresion_texto,
            displayMode: true,
          },
        ],
        nota: paso.camino_alternativo.nota,
      }
    : undefined;

  const meta: Record<string, unknown> | undefined =
    paso.expresion_sympy !== undefined ? { expresion_sympy: paso.expresion_sympy } : undefined;

  return {
    id: pasoId,
    orden: paso.orden,
    titulo: paso.regla,
    contenido,
    etiquetaId: paso.nivel,
    categoriaId: paso.categoria_error,
    explicaciones,
    ...(alternativa ? { alternativa } : {}),
    evaluacion: { modo: 'autoevaluacion' },
    ...(meta ? { meta } : {}),
  };
}

/**
 * Transforma un `EjercicioCombinado` del banco histórico al contrato común
 * `ActividadAprendizaje` en tiempo de lectura, sin mutar el objeto ni sus arrays.
 * Obtiene cada `PasoActividad.id` exclusivamente del manifiesto externo inmutable
 * de identidades estables (nunca a partir de `paso.orden`).
 */
export function adaptarEjercicioCombinado(
  ejercicio: EjercicioCombinado,
  opciones?: OpcionesAdaptacionOperaciones
): ActividadAprendizaje {
  const manifiesto = opciones?.manifiesto ?? MANIFIESTO_PASOS_OPERACIONES;
  const pasoIds = resolverPasoIdsEjercicio(ejercicio, manifiesto);

  const enunciado: BloqueContenido[] = [
    {
      tipo: 'expresion_latex',
      latex: ejercicio.expresion_latex,
      fallbackTexto: ejercicio.expresion_texto,
      displayMode: true,
    },
  ];

  const solucionFinal: BloqueContenido[] = [
    {
      tipo: 'expresion_latex',
      latex: ejercicio.solucion_latex,
      fallbackTexto: ejercicio.solucion_texto,
      displayMode: false,
    },
  ];

  const avisos: AvisoActividad[] =
    ejercicio.control_dominio && ejercicio.control_dominio.tipo !== 'valido'
      ? [
          {
            tipo: ejercicio.control_dominio.tipo,
            titulo: 'Control de dominio activado',
            detalle: ejercicio.control_dominio.detalle,
          },
        ]
      : [];

  const pasos = ejercicio.pasos.map((paso, idx) => adaptarPasoOperaciones(pasoIds[idx], paso));

  const payloadEspecifico: Record<string, unknown> = {
    expresion_sympy: ejercicio.expresion_sympy,
    solucion_sympy: ejercicio.solucion_sympy,
    pasos_latex: [...ejercicio.pasos_latex],
    semilla: ejercicio.semilla,
    ...(ejercicio.valor_q_exacto ? { valor_q_exacto: { ...ejercicio.valor_q_exacto } } : {}),
    ...(ejercicio.control_dominio ? { control_dominio: { ...ejercicio.control_dominio } } : {}),
    ...(ejercicio.curso_origen !== undefined ? { curso_origen: ejercicio.curso_origen } : {}),
    ...(ejercicio.curso_referencia !== undefined
      ? { curso_referencia: ejercicio.curso_referencia }
      : {}),
  };

  return {
    id: ejercicio.id,
    materiaId: MATERIA_POR_DEFECTO_ID,
    moduloId: MODULO_POR_DEFECTO_ID,
    cursoId: ejercicio.curso,
    bloque: ejercicio.bloque,
    dificultad: ejercicio.dificultad,
    ...(ejercicio.modalidad !== undefined ? { modalidad: ejercicio.modalidad } : {}),
    ...(ejercicio.alcance_curricular !== undefined
      ? { alcanceCurricular: ejercicio.alcance_curricular }
      : {}),
    origen: ejercicio.origen,
    ...(ejercicio.es_trampa !== undefined ? { esTrampa: ejercicio.es_trampa } : {}),
    ...(ejercicio.contexto !== undefined ? { contexto: ejercicio.contexto } : {}),
    enunciado,
    ...(avisos.length > 0 ? { avisos } : {}),
    ...(ejercicio.pista !== undefined ? { pista: ejercicio.pista } : {}),
    trampaHabitual: ejercicio.trampa_habitual,
    ...(ejercicio.puente_espiral !== undefined ? { puenteEspiral: ejercicio.puente_espiral } : {}),
    ...(ejercicio.reflexion_final !== undefined ? { reflexionFinal: ejercicio.reflexion_final } : {}),
    categoriaPrincipalId: ejercicio.categoria_principal,
    pasos,
    solucionFinal,
    contratoTipo: CONTRATO_OPERACIONES_COMBINADAS,
    payloadEspecifico,
  };
}
