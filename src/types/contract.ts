/**
 * Contrato JSON común del portal educativo "Sergio S. Edu" (LOMLOE — RD 217/2022 y RD 157/2022).
 * Compartido entre el portal interactivo, los archivos estáticos de GitHub Pages
 * y el auditor interno scripts/audit_banco.py (Python/SymPy).
 */

import type { MetodoEvaluacion } from './actividad';

export type CursoESO = 'primaria6' | '1eso' | '2eso' | '3eso' | '4eso_a' | '4eso_b';

export type CategoriaErrorId =
  | 'jerarquia'
  | 'signos'
  | 'fracciones_mcm'
  | 'potencias_raices'
  | 'notacion_radicales_log'
  | 'lectura_copiado';

export type NivelJerarquia =
  | 'parentesis'
  | 'potencias'
  | 'mult_div'
  | 'suma_resta';

export type NivelDificultad =
  | 'inicial'
  | 'basico'
  | 'intermedio'
  | 'avanzado'
  | 'experto'
  | 'superior';

export type ModalidadActividad =
  | 'aplicacion_directa'
  | 'multipaso'
  | 'problema_contexto'
  | 'interpretacion'
  | 'razonamiento'
  | 'comparacion'
  | 'inverso'
  | 'deteccion_error'
  | 'justificacion'
  | 'conexion_conceptos'
  | 'transferencia'
  | 'reto';

export const NIVELES_DIFICULTAD: Array<{
  id: NivelDificultad;
  label: string;
  descripcion: string;
}> = [
  { id: 'inicial', label: 'Inicial', descripcion: 'Reconocimiento, comprensión y aplicación directa.' },
  { id: 'basico', label: 'Básico', descripcion: 'Aplicación de procedimientos conocidos.' },
  { id: 'intermedio', label: 'Intermedio', descripcion: 'Varios pasos y combinación de procedimientos.' },
  { id: 'avanzado', label: 'Avanzado', descripcion: 'Selección de estrategias y relación entre conceptos.' },
  { id: 'experto', label: 'Experto', descripcion: 'Razonamiento complejo, justificación, inversa y transferencia.' },
  {
    id: 'superior',
    label: 'Superior',
    descripcion: 'Ampliación voluntaria con contenidos o procedimientos posteriores al currículo ordinario del curso.',
  },
];

export type AlcanceCurricular =
  | 'nuclear'
  | 'ampliacion_controlada'
  | 'puente'
  | 'repaso'
  | 'trampa_dominio'
  | 'sin_clasificar';

/**
 * Metadatos reutilizables de alcance curricular (independientes de la materia y de la dificultad).
 * Nunca debe inferirse automáticamente el alcance a partir de `NivelDificultad`.
 */
export const ALCANCES_CURRICULARES: Array<{
  id: AlcanceCurricular;
  label: string;
  descripcion: string;
}> = [
  {
    id: 'nuclear',
    label: 'Nuclear',
    descripcion: 'Contenido ordinario correspondiente al curso.',
  },
  {
    id: 'ampliacion_controlada',
    label: 'Ampliación controlada',
    descripcion: 'Profundización compatible con el curso, sin presentarla como contenido ordinario exigible.',
  },
  {
    id: 'puente',
    label: 'Puente',
    descripcion: 'Contenido que prepara para aprendizajes posteriores sin anticipar su enseñanza formal como contenido ordinario.',
  },
  {
    id: 'repaso',
    label: 'Repaso',
    descripcion: 'Refuerzo de conocimientos previos consolidados en cursos anteriores.',
  },
  {
    id: 'trampa_dominio',
    label: 'Trampa de dominio',
    descripcion: 'Caso intencionado fuera de dominio para detectar imposibilidad o error conceptual.',
  },
  {
    id: 'sin_clasificar',
    label: 'Sin clasificar',
    descripcion: 'Registro sin asignación explícita de alcance curricular.',
  },
];

export const ALCANCES_CURRICULARES_IDS: AlcanceCurricular[] = [
  'nuclear',
  'ampliacion_controlada',
  'puente',
  'repaso',
  'trampa_dominio',
  'sin_clasificar',
];

export type SeveridadCurricular = 'ok' | 'warning' | 'error' | 'not_verified';

export type CampoAuditado =
  | 'expresion_texto'
  | 'expresion_latex'
  | 'expresion_sympy'
  | 'solucion_texto'
  | 'solucion_latex'
  | 'solucion_sympy'
  | 'pasos'
  | 'contexto'
  | 'pista'
  | 'reflexion_final'
  | 'trampa_habitual'
  | 'bloque'
  | 'control_dominio'
  | 'es_trampa'
  | 'estructura';

export type TipoHallazgoAuditoria =
  | 'error_matematico'
  | 'incidencia_curricular'
  | 'aviso_didactico'
  | 'falta_informacion'
  | 'error_estructural';

export interface ObservacionTecnicaInterna {
  idEjercicio: string;
  curso: CursoESO;
  campo: CampoAuditado;
  reglaId: string;
  evidencia: string;
  descripcion: string;
  motivo: string;
}

export interface IncidenciaCurricular {
  idEjercicio: string;
  curso: CursoESO;
  campo: CampoAuditado;
  reglaId: string;
  evidencia: string;
  descripcion: string;
  severidad: SeveridadCurricular;
  tipo: TipoHallazgoAuditoria;
  justificacion: string;
  recomendacion: string;
  alcance: AlcanceCurricular;
  fuenteEstado: 'provisional' | 'documentada';
  cursoReferenciaPropuesto?: CursoESO | '1bachillerato';
  candidatoSuperior?: boolean;
}

export interface CandidatoSuperior {
  idEjercicio: string;
  cursoOrigen: CursoESO;
  cursoReferenciaPropuesto?: CursoESO | '1bachillerato';
  dificultadActual: NivelDificultad;
  alcanceDetectado: AlcanceCurricular;
  severidadMaxima: SeveridadCurricular;
  reglasActivadas: string[];
  motivo: string;
  estado: 'propuesta_revision';
}

export interface ResumenCursoAuditoria {
  curso: CursoESO;
  total: number;
  ejerciciosConIncidencias: number;
  totalIncidencias: number;
  ok: number;
  warning: number;
  error: number;
  not_verified: number;
  incidenciasError: number;
  incidenciasWarning: number;
  incidenciasNotVerified: number;
  observacionesInternas: number;
  trampasDominio: number;
  candidatosSuperior: number;
}

export interface ConfigAuditorCurricular {
  materia?: string;
  /** Permite sobrescribir el estado de verificación del documento curricular de referencia. */
  fuenteDocumentada?: boolean;
  /** Incluye ejercicios con severidad 'ok' en las incidencias (por defecto solo incidencias != 'ok'). */
  incluirOk?: boolean;
}

export const MODALIDADES_ACTIVIDAD: Array<{
  id: ModalidadActividad;
  label: string;
  corto: string;
}> = [
  { id: 'aplicacion_directa', label: 'Aplicación directa', corto: 'Directo' },
  { id: 'multipaso', label: 'Procedimiento de varios pasos', corto: 'Multipaso' },
  { id: 'problema_contexto', label: 'Problema contextualizado', corto: 'Problema' },
  { id: 'interpretacion', label: 'Interpretación de información', corto: 'Interpretación' },
  { id: 'razonamiento', label: 'Razonamiento y deducción', corto: 'Deducción' },
  { id: 'comparacion', label: 'Comparación y clasificación', corto: 'Comparación' },
  { id: 'inverso', label: 'Ejercicio inverso', corto: 'Inverso' },
  { id: 'deteccion_error', label: 'Detección y corrección de errores', corto: 'Error' },
  { id: 'justificacion', label: 'Justificación de respuestas', corto: 'Justificación' },
  { id: 'conexion_conceptos', label: 'Relación entre contenidos', corto: 'Conexión' },
  { id: 'transferencia', label: 'Transferencia a situaciones nuevas', corto: 'Transferencia' },
  { id: 'reto', label: 'Reto de alta complejidad', corto: 'Reto' },
];

export interface PasoResolucion {
  orden: number;
  expresion_latex: string;
  expresion_texto: string;
  expresion_sympy?: string;
  regla: string;
  nivel: NivelJerarquia;
  por_que: string;
  por_que_no: string;
  categoria_error: CategoriaErrorId;
  camino_alternativo?: {
    titulo: string;
    expresion_latex: string;
    expresion_texto: string;
    nota: string;
  };
}

export interface ValorRacionalSerializado {
  num: string;
  den: string;
}

export interface EjercicioCombinado {
  id: string;
  curso: CursoESO;
  dificultad: NivelDificultad;
  bloque: string;
  expresion_latex: string;
  expresion_texto: string;
  expresion_sympy: string;
  pasos_latex: string[];
  pasos: PasoResolucion[];
  solucion_latex: string;
  solucion_texto: string;
  solucion_sympy: string;
  valor_q_exacto?: ValorRacionalSerializado;
  control_dominio?: {
    tipo: 'division_cero' | 'raiz_par_negativa' | 'log_no_positivo' | 'valido';
    detalle: string;
  };
  categoria_principal: CategoriaErrorId;
  trampa_habitual: string;
  modalidad?: ModalidadActividad;
  contexto?: string;
  pista?: string;
  reflexion_final?: string;
  es_trampa?: boolean;
  origen: 'curado' | 'generado';
  semilla: number;
  puente_espiral?: string;
  /** Campos opcionales de trazabilidad curricular (no rellenar con suposiciones automáticas). */
  alcance_curricular?: AlcanceCurricular;
  curso_origen?: string;
  curso_referencia?: string;
}

export interface BancoExportadoJSON {
  schema_version: '2.0.0';
  portal: 'Sergio S. Edu';
  normativa: 'LOMLOE (RD 217/2022 y RD 157/2022)';
  generado_en: string;
  semilla_base: number;
  privacidad: 'anonimo_local_sin_datos_personales';
  total_ejercicios: number;
  por_curso: Record<CursoESO, number>;
  ejercicios: EjercicioCombinado[];
}

export interface RegistroAutoevaluacion {
  ejercicioId: string;
  curso: CursoESO;
  pasoOrden: number;
  acierto: boolean;
  categoria: CategoriaErrorId;
  timestamp: string;
}

export interface SesionMapaCalor {
  version: '2.0.0';
  actualizado_en: string;
  total_respuestas: number;
  total_aciertos: number;
  matriz: Record<
    CategoriaErrorId,
    Record<CursoESO, { aciertos: number; fallos: number }>
  >;
  ultimos_registros: RegistroAutoevaluacion[];
}

export type EstadoResolucionEjercicio =
  | 'no_realizado'
  | 'en_curso'
  | 'incorrecto'
  | 'correcto';

export type MatrizProgreso = Record<
  CategoriaErrorId,
  Record<CursoESO, { aciertos: number; fallos: number }>
>;

/** Forma genérica de matriz parametrizada por los catálogos de un `DescriptorModulo`. */
export type MatrizProgresoGenerica = Record<
  string,
  Record<string, { aciertos: number; fallos: number }>
>;

export type OrigenEvaluacionHistorica = 'migracion_v2' | 'shim_legado';

export interface EvaluacionPaso {
  id: string;
  /** null exclusivamente para registros históricos o sin sesión de resolución. */
  resolucionId: string | null;
  ejercicioId: string;
  curso: CursoESO;
  pasoOrden: number;
  categoria: CategoriaErrorId;
  acierto: boolean;
  timestamp: string;
  rondaId: string;
  /** Distingue datos ya incluidos en el legado v2 frente a nuevas evaluaciones sin resolución. */
  origen?: OrigenEvaluacionHistorica;
  /** Identificador estable opcional del paso evaluado (ausente en registros históricos). */
  pasoId?: string;
  /** Método opcional de evaluación aplicado al paso (ausente en registros históricos). */
  metodoEvaluacion?: MetodoEvaluacion;
  /** Identificador opcional del evaluador empleado (ausente en registros históricos). */
  evaluadorId?: string;
}

export type ProcedenciaHuellaBanco = 'runtime_local' | 'importado';

export interface HuellaVersionBanco {
  /** SHA-256 completo del JSON serializado del banco (64 hex minúsculas), cuando se dispone de él. */
  sha256Banco?: string;
  /** Huella estructural determinista del banco incluyendo contenido y orden de pasos (`fb-<32hex>`). */
  firmaContenidoBanco?: string;
  /** Huella estructural del ejercicio incluyendo contenido y orden de pasos (`fe-<32hex>`). */
  firmaContenidoEjercicio?: string;
  /** Indica si la huella se capturó en ejecución local o procede de un archivo importado. */
  procedencia?: ProcedenciaHuellaBanco;
}

export interface ResolucionEjercicio {
  id: string;
  ejercicioId: string;
  curso: CursoESO;
  rondaId: string;
  iniciada_en: string;
  finalizada_en?: string;
  /** Número total de pasos esperados del ejercicio para derivar 'en_curso' frente a completado. */
  pasos_esperados: number;
  /** Huella opcional de la versión exacta del banco/ejercicio usada al crear la resolución. */
  huellaBanco?: HuellaVersionBanco;
  /** Historial íntegro de eventos de autoevaluación de esta resolución (incluye correcciones). */
  evaluaciones: EvaluacionPaso[];
}

export interface LegadoV2Agregado {
  etiqueta: string;
  origen_version: '2.0.0';
  migrado_en: string;
  total_respuestas: number;
  total_aciertos: number;
  matriz: MatrizProgreso;
  registros_migrados_con_detalle: number;
  total_respuestas_sin_detalle: number;
}

export interface RondaAprendizaje {
  id: string;
  nombre: string;
  materia: string;
  /** Identificador opcional del módulo propietario. Ausente en registros históricos de Operaciones combinadas. */
  moduloId?: string;
  creada_en: string;
  cerrada_en?: string;
  resoluciones: ResolucionEjercicio[];
  /** Evaluaciones históricas migradas desde v2.0.0 que carecen de resolución identificable. */
  evaluaciones_historicas: EvaluacionPaso[];
  /** Contadores agregados heredados de v2.0.0 cuando no se dispone del detalle completo. */
  legado_v2_agregado?: LegadoV2Agregado;
}

export interface ReferenciaBancoProgreso {
  materia: string;
  /** Identificador opcional del módulo asociado a la huella del banco. */
  moduloId?: string;
  total_ejercicios: number;
  firma_ids: string;
  /** Huella SHA-256 opcional del banco completo (64 hex minúsculas). */
  sha256Banco?: string;
  /** Huella estructural opcional del banco incluyendo contenido y orden de pasos (`fb-<32hex>`). */
  firmaContenidoBanco?: string;
  /** Indica si la huella se capturó en ejecución local o procede de un archivo importado. */
  procedencia?: ProcedenciaHuellaBanco;
}

export interface ProgresoLocalV3 {
  version: '3.0.0';
  materia: string;
  /** Identificador opcional del módulo propietario. Ausente en registros históricos de Operaciones combinadas. */
  moduloId?: string;
  actualizado_en: string;
  ronda_activa_id: string;
  rondas: RondaAprendizaje[];
  banco_ref?: ReferenciaBancoProgreso;
}

export interface ResumenRondaProgreso {
  rondaId: string;
  nombre: string;
  total_evaluaciones: number;
  total_aciertos: number;
  resoluciones_totales: number;
  ejercicios_intentados: number;
  ejercicios_correctos: number;
  ejercicios_incorrectos: number;
  ejercicios_en_curso: number;
  tiene_legado_agregado: boolean;
}

export interface ResumenEjercicioProgreso {
  ejercicioId: string;
  estado: EstadoResolucionEjercicio;
  resolucion_actual_id: string | null;
  total_resoluciones: number;
  pasos_evaluados: number;
  pasos_esperados: number;
  pasos_correctos: number;
  pasos_incorrectos: number;
}

export type EstadoEjercicioEnCategoria = 'correcto' | 'incorrecto' | 'en_curso';

export interface DiagnosticoEjercicioCelda {
  ejercicioId: string;
  curso: CursoESO;
  categoria: CategoriaErrorId;
  rondaId: string;
  origen: 'resolucion_v3' | 'historico_v2' | 'shim_legado';
  estado: EstadoEjercicioEnCategoria;
  /** null para registros históricos migrados de v2 o shim legado sin resolución identificable. */
  resolucionId: string | null;
  /** Órdenes de paso cuya última evaluación pertenece a esta categoría. */
  pasosEnCategoria: number[];
  pasosCorrectosCategoria: number;
  pasosIncorrectosCategoria: number;
  pasosEvaluadosResolucion?: number;
  pasosEsperadosResolucion?: number;
  /** true cuando algún paso de la categoría tuvo un fallo previo y ahora su última evaluación es acierto. */
  tuvoFalloCorregido: boolean;
  /** Total de evaluaciones (incluidas correcciones) sobre los pasos actualmente asignados a esta categoría. */
  totalEvaluacionesCategoria: number;
  ultimoTimestamp: string;
  /** true en registros históricos cuando el ejercicio tiene una resolución v3 parcial en otra categoría. */
  tieneResolucionV3EnOtraCategoria?: boolean;
}

export interface DetalleCeldaMapaCalor {
  curso: CursoESO;
  categoria: CategoriaErrorId;
  rondaId: string;
  rondaNombre: string;
  correctos: DiagnosticoEjercicioCelda[];
  incorrectos: DiagnosticoEjercicioCelda[];
  en_curso: DiagnosticoEjercicioCelda[];
  /** Registros históricos migrados exclusivamente de v2 sin resolución identificable. */
  historicos_v2: DiagnosticoEjercicioCelda[];
  /** Registros registrados mediante shim legado sin resolución ni origen migración v2. */
  registros_shim_legado: DiagnosticoEjercicioCelda[];
  /** Conteos agregados heredados de v2 sin detalle individual por ejercicio. */
  legado_agregado: {
    aciertos: number;
    fallos: number;
    tiene_sin_detalle: boolean;
  } | null;
  total_ejercicios_v3: number;
  total_completados_v3: number;
  porcentaje_completados_v3: number | null;
  /** true cuando la casilla no tiene resoluciones v3 y solo aporta datos históricos v2 o shim legado. */
  solo_historico: boolean;
}

export interface ResumenCeldaMapaCalor {
  curso: CursoESO;
  categoria: CategoriaErrorId;
  correctos: number;
  incorrectos: number;
  en_curso: number;
  historicos_v2: number;
  registros_shim_legado: number;
  legado_aciertos: number;
  legado_fallos: number;
  /** Porcentaje v3 sobre ejercicios completados en esta casilla (correctos / (correctos + incorrectos)). */
  porcentaje_completados_v3: number | null;
  solo_historico: boolean;
  detalle: DetalleCeldaMapaCalor;
}

export interface MetricasCategoriaRonda {
  categoria: CategoriaErrorId;
  aciertos: number;
  fallos: number;
  total_evaluaciones: number;
  porcentaje_acierto: number | null;
}

export interface MetricasRonda {
  rondaId: string;
  nombre: string;
  creada_en: string;
  cerrada_en?: string;
  /** Fecha de la última actividad real de la ronda (excluye timestamps migrados de v2). */
  ultima_actividad: string;
  /** Fecha más reciente del legado/histórico migrado de v2, separada de la actividad de la ronda. */
  ultima_actividad_legado: string | null;
  /** Métricas sobre ejercicios únicos (basadas en la última resolución no vacía de cada ejercicio). */
  ejercicios_iniciados: number;
  ejercicios_completados: number;
  ejercicios_correctos: number;
  ejercicios_incorrectos: number;
  ejercicios_en_curso: number;
  /** Porcentaje calculado exclusivamente como ejercicios_correctos / ejercicios_completados * 100. */
  porcentaje_exito_completados: number | null;
  /** Métricas sobre resoluciones/intentos con al menos una evaluación (no incluye borradores vacíos). */
  resoluciones_totales: number;
  resoluciones_completadas: number;
  resoluciones_correctas: number;
  resoluciones_incorrectas: number;
  resoluciones_en_curso: number;
  /** Porcentaje calculado exclusivamente como resoluciones_correctas / resoluciones_completadas * 100. */
  porcentaje_exito_resoluciones: number | null;
  /** Historial bruto de evaluaciones de paso dentro de resoluciones (incluye correcciones). */
  evaluaciones_pasos: number;
  aciertos_pasos: number;
  fallos_pasos: number;
  porcentaje_historico_pasos: number | null;
  /** Eventos adicionales respecto a la primera evaluación de cada paso en cada resolución. */
  correcciones_pasos: number;
  /** Rendimiento actual de pasos (última evaluación por paso y resolución). */
  pasos_actuales_total: number;
  pasos_actuales_aciertos: number;
  pasos_actuales_fallos: number;
  porcentaje_actual_pasos: number | null;
  /** Compatibilidad P3: alias de por_categoria_historial. */
  por_categoria: Record<CategoriaErrorId, MetricasCategoriaRonda>;
  /** Rendimiento actual por categoría (último evento de cada paso por resolución). */
  por_categoria_actual: Record<CategoriaErrorId, MetricasCategoriaRonda>;
  /** Historial bruto por categoría (todos los eventos, incluidos fallos corregidos). */
  por_categoria_historial: Record<CategoriaErrorId, MetricasCategoriaRonda>;
  /** Número de correcciones/reevaluaciones registradas por categoría. */
  correcciones_por_categoria: Record<CategoriaErrorId, number>;
  /** Evaluaciones históricas migradas de v2 (no asignadas a resoluciones de esta ronda). */
  evaluaciones_historicas_count: number;
  /** Evaluaciones sin resolución creadas por el shim de compatibilidad (no migradas de v2). */
  shim_legado_count: number;
  tiene_legado_agregado: boolean;
  legado_respuestas: number;
  legado_aciertos: number;
}

export interface DiferenciaCategoriaRonda {
  categoria: CategoriaErrorId;
  aciertos_a: number;
  fallos_a: number;
  total_a: number;
  porcentaje_a: number | null;
  aciertos_b: number;
  fallos_b: number;
  total_b: number;
  porcentaje_b: number | null;
  delta_porcentaje: number | null;
  correcciones_a?: number;
  correcciones_b?: number;
  delta_correcciones?: number;
}

export interface ComparacionRondas {
  rondaA: MetricasRonda;
  rondaB: MetricasRonda;
  delta_ejercicios_iniciados: number;
  delta_ejercicios_completados: number;
  delta_ejercicios_correctos: number;
  delta_ejercicios_incorrectos: number;
  delta_ejercicios_en_curso: number;
  delta_porcentaje_exito: number | null;
  delta_resoluciones_totales: number;
  delta_resoluciones_completadas: number;
  delta_resoluciones_correctas: number;
  delta_resoluciones_incorrectas: number;
  delta_resoluciones_en_curso: number;
  delta_porcentaje_exito_resoluciones: number | null;
  denominadores_resoluciones_distintos: boolean;
  delta_evaluaciones_pasos: number;
  delta_correcciones_pasos: number;
  delta_porcentaje_actual_pasos: number | null;
  delta_porcentaje_historico_pasos: number | null;
  denominadores_distintos: boolean;
  /** Compatibilidad P3: alias de por_categoria_historial. */
  por_categoria: DiferenciaCategoriaRonda[];
  por_categoria_actual: DiferenciaCategoriaRonda[];
  por_categoria_historial: DiferenciaCategoriaRonda[];
}

export interface ExportacionProgresoJSON {
  tipo: 'aula_progreso_local';
  version: '3.0.0';
  exportado_en: string;
  privacidad: 'anonimo_local_sin_datos_personales';
  banco_ref?: ReferenciaBancoProgreso;
  resumen: {
    total_rondas: number;
    total_resoluciones: number;
    total_evaluaciones_detalladas: number;
    total_evaluaciones_historicas: number;
    total_respuestas_legado_agregado: number;
    total_respuestas_global: number;
    total_aciertos_global: number;
  };
  progreso: ProgresoLocalV3;
}

export type EstadoValidacionImportacion =
  | 'valida'
  | 'valida_con_ids_ausentes'
  | 'incompatible'
  | 'corrupta';

export interface ResultadoImportacionProgreso {
  estado: EstadoValidacionImportacion;
  ok: boolean;
  requiereConfirmacion?: boolean;
  mensaje: string;
  errores: string[];
  advertencias: string[];
  idsEjerciciosAusentes: string[];
  progreso?: ProgresoLocalV3;
  estadisticas?: {
    rondasAnadidas: number;
    resolucionesAnadidas: number;
    evaluacionesAnadidas: number;
    duplicadosOmitidos: number;
  };
}

export interface VistaPreviaImportacionProgreso {
  nombreArchivo: string;
  tipoOrigen: 'aula_progreso_local' | 'progreso_v3' | 'sesion_v2';
  versionOrigen: '3.0.0' | '2.0.0';
  totalRondas: number;
  totalResoluciones: number;
  totalResolucionesValidas: number;
  totalResolucionesVacias: number;
  totalEvaluacionesDetalladas: number;
  totalEvaluacionesHistoricas: number;
  totalEvaluacionesTotal: number;
  ejerciciosConActividad: number | null;
  fechaUltimaActualizacion: string | null;
  tieneHistoricosV2: boolean;
  totalRegistrosMigradosV2: number;
  totalRegistrosShimLegado: number;
  tieneLegadoAgregado: boolean;
  totalRespuestasSinDetalle: number;
  rondaActivaNombre: string;
  idsEjerciciosAusentes: string[];
  advertencias: string[];
}

export interface ResultadoAnalisisImportacion {
  ok: boolean;
  estado: EstadoValidacionImportacion;
  mensaje: string;
  errores: string[];
  advertencias: string[];
  idsEjerciciosAusentes: string[];
  vistaPrevia?: VistaPreviaImportacionProgreso;
  progreso?: ProgresoLocalV3;
}

export interface HallazgoAuditoria {
  severidad: 'ok' | 'aviso' | 'error' | 'not_verified';
  ambito: 'estructura' | 'matematica' | 'dominio' | 'barreras_lomloe' | 'privacidad' | 'rutas';
  idReferencia: string;
  mensaje: string;
  tipo?: TipoHallazgoAuditoria;
  alcance?: AlcanceCurricular;
  reglaId?: string;
  curso?: CursoESO;
  campo?: CampoAuditado;
}

export interface ReporteAuditoria {
  fecha: string;
  totalAnalizados: number;
  idsUnicos: number;
  colisionesIds: string[];
  fallosRacionales: number;
  fallosPasos: number;
  casosDominioDetectados: number;
  erroresEstructurales: number;
  avisos: number;
  hallazgos: HallazgoAuditoria[];
  estado: 'APROBADO' | 'APROBADO CON LIMITACIONES' | 'PENDIENTE DE VALIDACIÓN';
  /** Extensiones aditivas del auditor curricular (Fases 4B y 4C). */
  materia?: string;
  fuenteCurricular?: 'provisional' | 'documentada';
  severidadCurricularGlobal?: SeveridadCurricular;
  /** Ejercicios distintos que presentan al menos 1 incidencia curricular (!== 'ok'). */
  ejerciciosConIncidencias?: number;
  /** Conteo de incidencias individuales (error + warning + not_verified). */
  totalIncidenciasCurriculares?: number;
  /** Conteo de ejercicios por severidad máxima alcanzada (suma = totalAnalizados). */
  ejerciciosPorSeveridadMaxima?: Record<SeveridadCurricular, number>;
  /** Número de reglas distintas que emitieron al menos un hallazgo not_verified. */
  reglasNoVerificadas?: number;
  /** Incidencias individuales por severidad. */
  erroresCurriculares?: number;
  advertenciasCurriculares?: number;
  noVerificadosCurriculares?: number;
  /** Conteo de incidencias individuales (!== 'ok') por alcance y tipo. */
  conteoPorAlcance?: Record<AlcanceCurricular, number>;
  conteoPorTipo?: Record<TipoHallazgoAuditoria, number>;
  incidenciasCurriculares?: IncidenciaCurricular[];
  /** Observaciones sobre representaciones internas (*_sympy) separadas de incidencias curriculares. */
  observacionesTecnicasInternas?: ObservacionTecnicaInterna[];
  candidatosSuperior?: CandidatoSuperior[];
  resumenPorCurso?: Record<CursoESO, ResumenCursoAuditoria>;
}

export const CATEGORIAS_ERROR: Array<{
  id: CategoriaErrorId;
  label: string;
  corto: string;
  descripcion: string;
}> = [
  {
    id: 'jerarquia',
    label: 'Jerarquía de operaciones',
    corto: 'Jerarquía',
    descripcion: 'Orden paréntesis/corchetes → potencias/raíces → producto/cociente → suma/resta.',
  },
  {
    id: 'signos',
    label: 'Signos y paréntesis',
    corto: 'Signos',
    descripcion: 'Regla de los signos, signo menos delante de paréntesis y -aⁿ frente a (-a)ⁿ.',
  },
  {
    id: 'fracciones_mcm',
    label: 'Fracciones y m.c.m.',
    corto: 'Fracciones / m.c.m.',
    descripcion: 'Común denominador, simplificación intermedia/final, generatriz y división de fracciones.',
  },
  {
    id: 'potencias_raices',
    label: 'Potencias y raíces',
    corto: 'Potencias / raíces',
    descripcion: 'Exponentes naturales, enteros negativos, fraccionarios y raíces cuadradas.',
  },
  {
    id: 'notacion_radicales_log',
    label: 'Notación científica, radicales y logaritmos',
    corto: 'Notación / rad. / log.',
    descripcion: 'Ajuste de exponentes, extracción de factores, racionalización y dominio logarítmico.',
  },
  {
    id: 'lectura_copiado',
    label: 'Lectura y copiado',
    corto: 'Lectura / copiado',
    descripcion: 'Transposición de signos, omisión de corchetes o pérdida de un término entre pasos.',
  },
];

export interface CursoMeta {
  id: CursoESO;
  nombre: string;
  corto: string;
  etapa: string;
  subtitulo: string;
  objetivo: string;
  normativa: string;
  competencias: string[];
  saberes: string[];
  barreras: string[];
  diagnostico?: boolean;
}

export const CURSOS_META: CursoMeta[] = [
  {
    id: 'primaria6',
    nombre: 'Salto 6.º Primaria → 1.º ESO',
    corto: '6.º → 1.º',
    etapa: 'Evaluación diagnóstica',
    subtitulo: 'Naturales, decimales positivos y paréntesis simples',
    objetivo: 'Asegurar la jerarquía elemental en ℕ antes de introducir números negativos, corchetes y la regla de los signos.',
    normativa: 'RD 157/2022 (6.º Primaria)',
    competencias: ['CE1: Estrategias y razonamiento', 'CE2: Estimación y coherencia'],
    saberes: [
      'Números naturales (ℕ) y decimales positivos hasta las milésimas.',
      'Fracciones positivas con igual denominador o m.c.m. sencillo.',
      'Jerarquía elemental con paréntesis simples de un solo nivel.',
      'Potencias como multiplicación repetida: cuadrados (n²) y cubos (n³).',
    ],
    barreras: [
      'Sin números negativos (ℤ) ni restas tipo 3 − 7.',
      'Sin corchetes [ ] ni llaves { } anidados.',
      'Sin exponentes negativos ni fracciones negativas.',
    ],
    diagnostico: true,
  },
  {
    id: '1eso',
    nombre: '1.º ESO',
    corto: '1.º ESO',
    etapa: 'Secundaria Obligatoria',
    subtitulo: 'Enteros (ℤ), jerarquía con corchetes y potencias naturales',
    objetivo: 'Dominar la regla de los signos, la anidación de paréntesis y corchetes, las potencias de exponente natural y las raíces cuadradas exactas.',
    normativa: 'RD 217/2022 (Saberes A)',
    competencias: ['CE1', 'CE2', 'CE4: Descomposición paso a paso'],
    saberes: [
      'Números enteros (ℤ): recta numérica, valor absoluto y regla de los signos.',
      'Jerarquía formal con paréntesis ( ) y corchetes [ ].',
      'Potencias de base entera y exponente natural (aⁿ, n ∈ ℕ).',
      'Raíz cuadrada exacta de enteros positivos y fracciones básicas.',
    ],
    barreras: [
      'No se dan potencias de exponente negativo (a⁻ⁿ).',
      'No se dan fracciones complejas de distinto signo.',
      'No se dan raíces de números negativos ni simplificación de radicales no exactos.',
    ],
  },
  {
    id: '2eso',
    nombre: '2.º ESO',
    corto: '2.º ESO',
    etapa: 'Secundaria Obligatoria',
    subtitulo: 'Racionales (ℚ), generatriz, exponente negativo y notación científica básica',
    objetivo: 'Operar fracciones con signo, transformar decimales a fracción generatriz y aplicar potencias de exponente entero negativo.',
    normativa: 'RD 217/2022 (Saberes A)',
    competencias: ['CE1', 'CE2', 'CE4'],
    saberes: [
      'Números racionales (ℚ) positivos y negativos en operaciones combinadas.',
      'Fracción generatriz: decimal exacto, periódico puro y periódico mixto.',
      'Potencias de exponente entero negativo (a⁻ⁿ = 1/aⁿ) y propiedades de misma base.',
      'Notación científica básica (potencias de base 10) y castillos de fracciones.',
    ],
    barreras: [
      'No se dan sumas de radicales no semejantes (√2 + √3).',
      'No se opera con irracionales explícitos (π, e) fuera de geometría.',
      'No se dan intervalos ni desigualdades algebraicas en la recta real.',
    ],
  },
  {
    id: '3eso',
    nombre: '3.º ESO',
    corto: '3.º ESO',
    etapa: 'Secundaria Obligatoria',
    subtitulo: 'Reales (ℝ), radicales, exponente fraccionario y notación científica avanzada',
    objetivo: 'Integrar potencias de exponente fraccionario, extracción/introducción de radicales, intervalos y notación científica con distinto exponente.',
    normativa: 'RD 217/2022 (Saberes A)',
    competencias: ['CE1', 'CE2', 'CE4'],
    saberes: [
      'Reales (ℝ): clasificación en ℚ e irracionales, aproximación y errores.',
      'Recta real, intervalos (abiertos, cerrados, semiabiertos) y valor absoluto.',
      'Potencias con exponente fraccionario: a^(m/n) = ⁿ√(aᵐ).',
      'Operaciones combinadas con radicales y notación científica avanzada.',
    ],
    barreras: [
      'No se da racionalización de denominadores complejos (binomios con raíces).',
      'No se dan logaritmos ni sus propiedades operatorias.',
      'No se dan números complejos (ℂ).',
    ],
  },
  {
    id: '4eso_a',
    nombre: '4.º ESO · Mat. A',
    corto: '4.º A',
    etapa: 'Opción Aplicadas',
    subtitulo: 'Cálculo financiero, porcentajes encadenados y notación científica aplicada',
    objetivo: 'Resolver operaciones financieras combinadas, interés simple y compuesto A = C·(1+r)ᵗ y estimación de errores en contextos reales.',
    normativa: 'RD 217/2022 (Matemáticas A)',
    competencias: ['CE1', 'CE2', 'CE4'],
    saberes: [
      'Porcentajes encadenados, índices de variación y descuentos/recargos sucesivos.',
      'Interés simple e interés compuesto: A = C · (1 + r)ᵗ.',
      'Notación científica aplicada a contextos tecnológicos y sociales.',
      'Estimación, redondeo y análisis de error absoluto y relativo.',
    ],
    barreras: [
      'No se profundiza en la formalización de la racionalización.',
      'No se dan logaritmos teóricos ni números complejos (ℂ).',
    ],
  },
  {
    id: '4eso_b',
    nombre: '4.º ESO · Mat. B',
    corto: '4.º B',
    etapa: 'Opción Académicas',
    subtitulo: 'Racionalización completa (monomio, índice n y conjugado) y logaritmos',
    objetivo: 'Dominar la racionalización de denominadores, operaciones con radicales de distinto índice y propiedades/cambio de base en logaritmos.',
    normativa: 'RD 217/2022 (Matemáticas B)',
    competencias: ['CE1', 'CE2', 'CE4'],
    saberes: [
      'Racionalización tipo a/√b, índice n y binomios con conjugado a/(√b ± √c).',
      'Definición y propiedades de logaritmos (producto, cociente, potencia).',
      'Cambio de base logarítmica: log_a(b) = log(b)/log(a).',
      'Control estricto de dominio real en raíces y logaritmos.',
    ],
    barreras: [
      'No se dan números complejos (ℂ), reservados a 1.º de Bachillerato.',
      'No se dan demostraciones analíticas de teoría de grupos o anillos.',
    ],
  },
];

export const CURSOS_IDS: CursoESO[] = ['primaria6', '1eso', '2eso', '3eso', '4eso_a', '4eso_b'];
