import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  GitBranch,
  Lightbulb,
  RotateCcw,
  X,
} from 'lucide-react';
import { adaptarEjercicioCombinado } from '../adapters/operacionesCombinadas';
import {
  MODULO_OPERACIONES_COMBINADAS,
  obtenerCursoMetaModulo,
  obtenerEtiquetaPasoModulo,
  type DescriptorModulo,
} from '../config/modulos';
import type { ActividadAprendizaje, BloqueContenido } from '../types/actividad';
import {
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type CategoriaErrorId,
  type EjercicioCombinado,
  type EstadoResolucionEjercicio,
  type ResolucionEjercicio,
} from '../types/contract';
import {
  obtenerEvaluacionesClasificadasResolucion,
  obtenerHistorialPaso,
  type EvidenciaVerificacionBancoInterna,
} from '../utils/progressStorage';
import {
  ContenidoBloques,
  RENDERIZADORES_POR_DEFECTO,
  type RegistroRenderizadoresContenido,
} from './player/contentRenderers';
import {
  EVALUADORES_POR_DEFECTO,
  obtenerEvaluadorPorModo,
  type RegistroEvaluadoresPaso,
  type ResultadoEvaluacionPaso,
} from './player/evaluators';

const ESTADO_EJERCICIO_STYLE: Record<
  EstadoResolucionEjercicio,
  { label: string; className: string }
> = {
  no_realizado: {
    label: 'Sin iniciar',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  en_curso: {
    label: 'En curso',
    className: 'bg-blue-50 text-blue-900 border-blue-200',
  },
  incorrecto: {
    label: 'Incorrecto',
    className: 'bg-red-50 text-red-900 border-red-200',
  },
  correcto: {
    label: 'Correcto',
    className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
};

const CLASE_ETIQUETA_NEUTRA = 'bg-slate-100 text-slate-800 border-slate-200';

function contieneBloqueLatex(bloques?: BloqueContenido[]): boolean {
  if (!bloques) return false;
  return bloques.some(
    (b) => b && typeof b === 'object' && 'tipo' in b && b.tipo === 'expresion_latex'
  );
}

function actividadUsaLatex(actividad: ActividadAprendizaje): boolean {
  if (contieneBloqueLatex(actividad.enunciado)) return true;
  if (contieneBloqueLatex(actividad.solucionFinal)) return true;
  return actividad.pasos.some(
    (p) => contieneBloqueLatex(p.contenido) || contieneBloqueLatex(p.alternativa?.contenido)
  );
}

export interface StepPlayerProps {
  /** Actividad multimateria en formato común (prioritaria si se indican ambas props). */
  actividad?: ActividadAprendizaje;
  /** Prop histórica retrocompatible: se adapta en tiempo de lectura a `ActividadAprendizaje`. */
  ejercicio?: EjercicioCombinado;
  /** Descriptor del módulo activo (por defecto, Operaciones combinadas). */
  modulo?: DescriptorModulo;
  /** Registro extensible de renderizadores de contenido. */
  renderizadores?: RegistroRenderizadoresContenido;
  /** Registro extensible de evaluadores de paso. */
  evaluadores?: RegistroEvaluadoresPaso;
  onPrevEjercicio: () => void;
  onNextEjercicio: () => void;
  /** Callback histórico retrocompatible para módulos existentes. */
  onEvaluar?: (pasoOrden: number, acierto: boolean, categoria: CategoriaErrorId) => void;
  /** Callback común con trazabilidad completa del paso evaluado. */
  onEvaluarActividad?: (
    resultado: ResultadoEvaluacionPaso & { pasoOrden: number; pasoId: string }
  ) => void;
  hasPrevEjercicio: boolean;
  hasNextEjercicio: boolean;
  rondaActivaId?: string;
  nombreRondaActiva?: string;
  resolucionActual?: ResolucionEjercicio | null;
  estadoEjercicio?: EstadoResolucionEjercicio;
  nuevoIntentoPendiente?: boolean;
  /** Permite asociar registros antiguos sin pasoId mediante pasoOrden (por defecto true). */
  permitirFallbackHistoricoOrden?: boolean;
  /** Evidencia interna sellada opcional para verificación controlada (nunca desde JSON importado). */
  verificacionBanco?: EvidenciaVerificacionBancoInterna;
  onIniciarNuevaResolucion?: () => void;
  onCancelarNuevoIntento?: () => void;
}

export function StepPlayer({
  actividad,
  ejercicio,
  modulo,
  renderizadores = RENDERIZADORES_POR_DEFECTO,
  evaluadores = EVALUADORES_POR_DEFECTO,
  onPrevEjercicio,
  onNextEjercicio,
  onEvaluar,
  onEvaluarActividad,
  hasPrevEjercicio,
  hasNextEjercicio,
  rondaActivaId,
  nombreRondaActiva,
  resolucionActual = null,
  estadoEjercicio = 'no_realizado',
  nuevoIntentoPendiente = false,
  permitirFallbackHistoricoOrden = true,
  verificacionBanco,
  onIniciarNuevaResolucion,
  onCancelarNuevoIntento,
}: StepPlayerProps) {
  const moduloActivo = modulo ?? MODULO_OPERACIONES_COMBINADAS;
  const esModuloHistorico = moduloActivo.esModuloHistoricoPorDefecto;

  const actividadActiva = useMemo<ActividadAprendizaje | null>(() => {
    if (actividad) return actividad;
    if (ejercicio) return adaptarEjercicioCombinado(ejercicio);
    return null;
  }, [actividad, ejercicio]);

  const [pasoIdx, setPasoIdx] = useState(0); // 0 = enunciado inicial, 1..N = pasos
  const [mostrarAlternativo, setMostrarAlternativo] = useState(false);
  const [mostrarPista, setMostrarPista] = useState(false);
  const [mostrarPistaPaso, setMostrarPistaPaso] = useState(false);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string>(
    actividadActiva?.categoriaPrincipalId ?? moduloActivo.categorias[0]?.id ?? ''
  );
  const [forzarFallbackTexto, setForzarFallbackTexto] = useState(false);
  const [errorEvaluacion, setErrorEvaluacion] = useState<string | null>(null);

  const clasificadas = useMemo(
    () =>
      obtenerEvaluacionesClasificadasResolucion(resolucionActual, {
        verificacionBanco,
      }),
    [resolucionActual, verificacionBanco]
  );

  const { ultimasPorPasoId, ultimasLegadoPorOrden } = useMemo(() => {
    const porId = new Map<string, ReturnType<typeof clasificadas.actuales.get>>();
    const porOrdenLegado = new Map<number, ReturnType<typeof clasificadas.actuales.get>>();
    for (const [clave, ev] of clasificadas.actuales.entries()) {
      if (clave.startsWith('id:')) {
        porId.set(clave.slice(3), ev);
      } else if (clave.startsWith('orden:')) {
        porOrdenLegado.set(ev.pasoOrden, ev);
      }
    }
    return { ultimasPorPasoId: porId, ultimasLegadoPorOrden: porOrdenLegado };
  }, [clasificadas]);

  const historicasNoVerificadas = clasificadas.historicasNoVerificadas;

  const obtenerUltimaDePaso = useMemo(
    () => (paso: { id: string; orden: number }) => {
      const porId = ultimasPorPasoId.get(paso.id);
      if (porId) return porId;
      if (permitirFallbackHistoricoOrden) {
        return ultimasLegadoPorOrden.get(paso.orden);
      }
      return undefined;
    },
    [ultimasPorPasoId, ultimasLegadoPorOrden, permitirFallbackHistoricoOrden]
  );

  const evaluacionesPorPasoId = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const p of actividadActiva?.pasos ?? []) {
      const ev = obtenerUltimaDePaso(p);
      if (ev) map[p.id] = ev.acierto;
    }
    return map;
  }, [actividadActiva, obtenerUltimaDePaso]);

  const actividadId = actividadActiva?.id ?? '';
  const categoriaPrincipalId = actividadActiva?.categoriaPrincipalId ?? '';

  useEffect(() => {
    setPasoIdx(0);
    setMostrarAlternativo(false);
    setMostrarPista(false);
    setMostrarPistaPaso(false);
    setErrorEvaluacion(null);
    if (categoriaPrincipalId) {
      setCategoriaSeleccionada(categoriaPrincipalId);
    }
  }, [actividadId, categoriaPrincipalId, rondaActivaId]);

  const pasos = actividadActiva?.pasos ?? [];
  const totalPasos = pasos.length;
  const pasoActual = pasoIdx > 0 ? pasos[pasoIdx - 1] ?? null : null;
  const enFinal = totalPasos > 0 && pasoIdx === totalPasos;

  // Al cambiar de paso o de resolución, proponer la última categoría evaluada para ese paso
  // (priorizando `pasoId` estable y alias verificados; fallback por orden solo en legado puro).
  useEffect(() => {
    setMostrarPistaPaso(false);
    setErrorEvaluacion(null);
    if (!pasoActual) {
      if (categoriaPrincipalId) {
        setCategoriaSeleccionada(categoriaPrincipalId);
      }
      return;
    }
    if (nuevoIntentoPendiente) {
      setCategoriaSeleccionada(pasoActual.categoriaId);
      return;
    }
    const previa = obtenerUltimaDePaso(pasoActual);
    setCategoriaSeleccionada(previa ? previa.categoria : pasoActual.categoriaId);
  }, [pasoActual, obtenerUltimaDePaso, categoriaPrincipalId, nuevoIntentoPendiente]);

  const historialPasoActual = useMemo(
    () =>
      pasoActual && !nuevoIntentoPendiente
        ? obtenerHistorialPaso(resolucionActual, pasoActual.orden, {
            pasoId: pasoActual.id,
            permitirFallbackOrden: permitirFallbackHistoricoOrden,
            verificacionBanco,
          })
        : [],
    [resolucionActual, pasoActual, nuevoIntentoPendiente, permitirFallbackHistoricoOrden, verificacionBanco]
  );

  const aliasesVerificadosPasoActual = pasoActual
    ? clasificadas.aliasesVerificadosPorPasoId.get(pasoActual.id) ?? []
    : [];

  const tieneBloquesLatex = useMemo(
    () => (actividadActiva ? actividadUsaLatex(actividadActiva) : false),
    [actividadActiva]
  );

  if (!actividadActiva) {
    return (
      <div
        role="alert"
        className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600"
      >
        No se ha proporcionado ninguna actividad para mostrar en el reproductor.
      </div>
    );
  }

  const nivelLabel =
    NIVELES_DIFICULTAD.find((n) => n.id === actividadActiva.dificultad)?.label ??
    actividadActiva.dificultad;
  const modalidadLabel = actividadActiva.modalidad
    ? MODALIDADES_ACTIVIDAD.find((m) => m.id === actividadActiva.modalidad)?.label ??
      actividadActiva.modalidad
    : null;
  const cursoNombre =
    obtenerCursoMetaModulo(moduloActivo, actividadActiva.cursoId)?.nombre ??
    actividadActiva.cursoId;

  const estadoMeta = ESTADO_EJERCICIO_STYLE[estadoEjercicio];

  const etiquetaPasoActual = pasoActual?.etiquetaId
    ? obtenerEtiquetaPasoModulo(moduloActivo, pasoActual.etiquetaId)
    : null;

  const etiquetaPasoTexto = etiquetaPasoActual
    ? etiquetaPasoActual.orden
      ? `${etiquetaPasoActual.orden} ${etiquetaPasoActual.label}`
      : etiquetaPasoActual.label
    : null;
  const etiquetaPasoClase = etiquetaPasoActual?.className ?? CLASE_ETIQUETA_NEUTRA;

  const evaluadorPasoActual = pasoActual
    ? obtenerEvaluadorPorModo(evaluadores, pasoActual.evaluacion.modo)
    : null;

  const autoevaluacionDisponible =
    pasoActual !== null &&
    pasoActual.evaluacion.modo === 'autoevaluacion' &&
    evaluadorPasoActual !== null;

  const marcarAutoevaluacion = (acierto: boolean) => {
    if (!pasoActual || !evaluadorPasoActual || pasoActual.evaluacion.modo !== 'autoevaluacion') {
      return;
    }
    try {
      const resultado = evaluadorPasoActual.evaluar(
        { acierto, categoriaId: categoriaSeleccionada },
        pasoActual.evaluacion,
        {
          modulo: moduloActivo,
          actividadId: actividadActiva.id,
          paso: pasoActual,
        }
      );
      setErrorEvaluacion(null);
      onEvaluarActividad?.({
        ...resultado,
        pasoOrden: pasoActual.orden,
        pasoId: pasoActual.id,
      });
      onEvaluar?.(
        pasoActual.orden,
        resultado.correcto,
        resultado.categoriaId as CategoriaErrorId
      );
    } catch (err) {
      setErrorEvaluacion(
        err instanceof Error ? err.message : 'No se pudo registrar la evaluación del paso.'
      );
    }
  };

  const preguntaAutoevaluacion =
    pasoActual && pasoActual.evaluacion.modo === 'autoevaluacion' && pasoActual.evaluacion.pregunta
      ? pasoActual.evaluacion.pregunta
      : esModuloHistorico
      ? '¿Lo hiciste bien en tu cuaderno?'
      : '¿Has resuelto correctamente este paso?';

  const tienePorque = Boolean(pasoActual?.explicaciones?.porque);
  const tienePorqueNo = Boolean(pasoActual?.explicaciones?.porqueNo);
  const notaExplicacion = pasoActual?.explicaciones?.nota;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Cabecera compacta de la actividad */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {actividadActiva.id}
          </span>
          <span aria-hidden="true">·</span>
          <span>{actividadActiva.bloque}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-slate-800">{nivelLabel}</span>
          {modalidadLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{modalidadLabel}</span>
            </>
          )}
          {actividadActiva.esTrampa && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-800">Caso trampa</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {actividadActiva.origen === 'curado' ? 'Caso curado' : 'Semilla determinista'}
          </span>
          {nombreRondaActiva && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">Ronda: {nombreRondaActiva}</span>
              <span
                className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${estadoMeta.className}`}
              >
                {estadoMeta.label}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {tieneBloquesLatex && (
            <button
              type="button"
              onClick={() => setForzarFallbackTexto((v) => !v)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {forzarFallbackTexto ? 'Usar KaTeX' : 'Vista texto plano'}
            </button>
          )}
          <button
            type="button"
            onClick={onPrevEjercicio}
            disabled={!hasPrevEjercicio}
            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            title="Actividad anterior"
            aria-label="Actividad anterior"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextEjercicio}
            disabled={!hasNextEjercicio}
            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            title="Actividad siguiente"
            aria-label="Actividad siguiente"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          {resolucionActual && onIniciarNuevaResolucion && !nuevoIntentoPendiente && (
            <button
              type="button"
              onClick={() => {
                onIniciarNuevaResolucion();
                setPasoIdx(0);
                setMostrarAlternativo(false);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Preparar una nueva resolución independiente (solo se guarda al evaluar el primer paso)"
            >
              Nuevo intento
            </button>
          )}
          {nuevoIntentoPendiente && onCancelarNuevoIntento && (
            <button
              type="button"
              onClick={onCancelarNuevoIntento}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Volver a la resolución anterior sin crear ningún intento nuevo"
            >
              Cancelar nuevo intento
            </button>
          )}
        </div>
      </div>

      {nuevoIntentoPendiente && (
        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-950">
          <strong>Nuevo intento preparado:</strong> tu resolución anterior sigue intacta. El nuevo
          intento se creará y guardará únicamente cuando evalúes el primer paso.
        </div>
      )}

      {/* Enunciado principal */}
      <div className="p-6 md:p-8 border-b border-slate-100">
        <div className="text-xs font-medium text-slate-500 mb-2">
          Enunciado ({cursoNombre})
        </div>
        {actividadActiva.titulo && (
          <h3 className="text-base font-semibold text-slate-900 mb-2">{actividadActiva.titulo}</h3>
        )}
        {actividadActiva.contexto && (
          <p className="text-sm text-slate-700 leading-relaxed mb-3">
            {actividadActiva.contexto}
          </p>
        )}
        <div className="py-4 px-5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900">
          <ContenidoBloques
            bloques={actividadActiva.enunciado}
            registro={renderizadores}
            contexto={{
              forzarTextoPlano: forzarFallbackTexto,
              className: tieneBloquesLatex ? 'text-lg md:text-xl' : '',
            }}
          />
        </div>

        {actividadActiva.avisos && actividadActiva.avisos.length > 0 && (
          <div className="mt-4 space-y-2">
            {actividadActiva.avisos.map((aviso, idx) => (
              <div
                key={`${aviso.tipo}-${idx}`}
                className="flex items-start gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-950"
              >
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
                <div>
                  <span className="font-semibold">{aviso.titulo}: </span>
                  <span>{aviso.detalle}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {actividadActiva.trampaHabitual && (
          <div className="mt-4 text-sm text-slate-600">
            <span className="font-semibold text-slate-800">Trampa habitual: </span>
            {actividadActiva.trampaHabitual}
          </div>
        )}
      </div>

      {/* Selector directo y navegación de pasos */}
      <div className="px-6 py-4 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Pasos de resolución"
        >
          <button
            type="button"
            role="tab"
            aria-selected={pasoIdx === 0}
            onClick={() => {
              setPasoIdx(0);
              setMostrarAlternativo(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              pasoIdx === 0
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Inicio
          </button>
          {pasos.map((p, idx) => {
            const target = idx + 1;
            const estado = evaluacionesPorPasoId[p.id];
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={pasoIdx === target}
                onClick={() => {
                  setPasoIdx(target);
                  setMostrarAlternativo(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums flex items-center gap-1 ${
                  pasoIdx === target
                    ? 'bg-slate-900 text-white border-slate-900'
                    : estado === true
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                    : estado === false
                    ? 'bg-red-50 text-red-900 border-red-200 hover:bg-red-100'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>Paso {p.orden}</span>
                {estado === true && <Check className="w-3 h-3" />}
                {estado === false && <X className="w-3 h-3" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPasoIdx((i) => Math.max(0, i - 1));
              setMostrarAlternativo(false);
            }}
            disabled={pasoIdx === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Anterior
          </button>
          <button
            type="button"
            onClick={() => {
              setPasoIdx((i) => Math.min(totalPasos, i + 1));
              setMostrarAlternativo(false);
            }}
            disabled={pasoIdx === totalPasos}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            Siguiente
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPasoIdx(0);
              setMostrarAlternativo(false);
            }}
            className="p-2 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
            title="Volver al inicio"
            aria-label="Volver al inicio"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Área de explicación del paso actual */}
      <div className="p-6 md:p-8 space-y-6">
        {!pasoActual ? (
          <div className="text-sm text-slate-600 leading-relaxed space-y-3">
            {esModuloHistorico ? (
              <>
                <p className="font-medium text-slate-900">
                  Antes de revelar el paso 1, resuélvelo en papel respetando la leyenda de colores.
                </p>
                <p>
                  Cuando estés listo, pulsa <strong>Siguiente</strong> para contrastar tu primer
                  movimiento, leer el <em>por qué</em> y el <em>por qué no</em>, y registrar tu
                  autoevaluación en tu progreso.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium text-slate-900">
                  Antes de revelar el paso 1, reflexiona sobre tu respuesta.
                </p>
                <p>
                  Cuando estés listo, pulsa <strong>Siguiente</strong> para contrastar el primer
                  paso, leer la explicación y registrar tu autoevaluación.
                </p>
              </>
            )}
            {actividadActiva.pista && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setMostrarPista((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {mostrarPista ? 'Ocultar pista' : 'Ver pista'}
                </button>
                {mostrarPista && (
                  <div className="mt-2.5 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">Pista: </span>
                    {actividadActiva.pista}
                  </div>
                )}
              </div>
            )}
            {actividadActiva.puenteEspiral && (
              <p className="text-xs text-slate-500">
                Conexión en espiral: {actividadActiva.puenteEspiral}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900 tabular-nums">
                  Paso {pasoActual.orden} de {totalPasos}: {pasoActual.titulo}
                </span>
                {etiquetaPasoTexto && (
                  <span
                    className={`inline-block px-2 py-0.5 text-xs font-medium rounded border ${etiquetaPasoClase}`}
                  >
                    {etiquetaPasoTexto}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {pasoActual.pista && (
                  <button
                    type="button"
                    onClick={() => setMostrarPistaPaso((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {mostrarPistaPaso ? 'Ocultar pista' : 'Ver pista'}
                  </button>
                )}
                {pasoActual.alternativa && (
                  <button
                    type="button"
                    onClick={() => setMostrarAlternativo((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    {mostrarAlternativo ? 'Ocultar camino alternativo' : 'Ver camino alternativo'}
                  </button>
                )}
              </div>
            </div>

            {mostrarPistaPaso && pasoActual.pista && (
              <div className="px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Pista del paso: </span>
                {pasoActual.pista}
              </div>
            )}

            <div className="py-4 px-5 bg-slate-50 border border-slate-200 rounded-lg">
              <ContenidoBloques
                bloques={pasoActual.contenido}
                registro={renderizadores}
                contexto={{
                  forzarTextoPlano: forzarFallbackTexto,
                  className: tieneBloquesLatex ? 'text-lg text-slate-900' : 'text-slate-900',
                }}
              />
            </div>

            {(tienePorque || tienePorqueNo) && (
              <div
                className={`grid grid-cols-1 ${
                  tienePorque && tienePorqueNo ? 'md:grid-cols-2' : ''
                } gap-4`}
              >
                {tienePorque && (
                  <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200">
                    <div className="text-xs font-semibold text-emerald-900 mb-1">
                      {esModuloHistorico
                        ? '✓ Por qué se aplica este paso'
                        : '✓ Explicación del paso'}
                    </div>
                    <p className="text-sm text-emerald-950 leading-relaxed">
                      {pasoActual.explicaciones?.porque}
                    </p>
                  </div>
                )}
                {tienePorqueNo && (
                  <div className="p-4 rounded-lg bg-red-50/70 border border-red-200">
                    <div className="text-xs font-semibold text-red-900 mb-1">
                      {esModuloHistorico
                        ? '✗ Por qué NO lo contrario'
                        : '✗ Error frecuente a evitar'}
                    </div>
                    <p className="text-sm text-red-950 leading-relaxed">
                      {pasoActual.explicaciones?.porqueNo}
                    </p>
                  </div>
                )}
              </div>
            )}

            {notaExplicacion && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Nota: </span>
                {notaExplicacion}
              </div>
            )}

            {mostrarAlternativo && pasoActual.alternativa && (
              <div className="p-4 rounded-lg bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="text-xs font-semibold text-blue-900">
                  Camino alternativo válido: {pasoActual.alternativa.titulo}
                </div>
                <ContenidoBloques
                  bloques={pasoActual.alternativa.contenido}
                  registro={renderizadores}
                  contexto={{
                    forzarTextoPlano: forzarFallbackTexto,
                    variante: 'info',
                    className: 'text-sm',
                  }}
                />
                {pasoActual.alternativa.nota && (
                  <p className="text-xs text-blue-900">{pasoActual.alternativa.nota}</p>
                )}
              </div>
            )}

            {enFinal &&
              ((actividadActiva.solucionFinal && actividadActiva.solucionFinal.length > 0) ||
                actividadActiva.reflexionFinal) && (
                <div className="space-y-3">
                  {actividadActiva.solucionFinal && actividadActiva.solucionFinal.length > 0 && (
                    <div className="p-4 rounded-lg bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-300 mb-1">
                          {esModuloHistorico ? 'Solución final verificada' : 'Solución final'}
                        </div>
                        <ContenidoBloques
                          bloques={actividadActiva.solucionFinal}
                          registro={renderizadores}
                          contexto={{
                            forzarTextoPlano: forzarFallbackTexto,
                            variante: 'invertido',
                            className: tieneBloquesLatex ? 'text-xl text-white' : 'text-white',
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={onNextEjercicio}
                        disabled={!hasNextEjercicio}
                        className="px-4 py-2 text-xs font-semibold bg-white text-slate-900 rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                      >
                        Siguiente actividad
                      </button>
                    </div>
                  )}
                  {actividadActiva.reflexionFinal && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900">Idea clave: </span>
                      {actividadActiva.reflexionFinal}
                    </div>
                  )}
                </div>
              )}

            {/* Evaluación del paso mediante el registro desacoplado */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              {autoevaluacionDisponible ? (
                <>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-medium text-slate-700">
                        {preguntaAutoevaluacion}
                      </span>
                      <button
                        type="button"
                        onClick={() => marcarAutoevaluacion(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          !nuevoIntentoPendiente && evaluacionesPorPasoId[pasoActual.id] === true
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => marcarAutoevaluacion(false)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          !nuevoIntentoPendiente && evaluacionesPorPasoId[pasoActual.id] === false
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white text-red-800 border-red-300 hover:bg-red-50'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        No
                      </button>
                    </div>

                    <label className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">Categoría de este paso:</span>
                      <select
                        value={categoriaSeleccionada}
                        onChange={(e) => setCategoriaSeleccionada(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
                      >
                        {moduloActivo.categorias.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {errorEvaluacion && (
                    <div
                      role="alert"
                      className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2"
                    >
                      {errorEvaluacion}
                    </div>
                  )}

                  {historialPasoActual.length === 0 ? (
                    <div className="text-[11px] text-slate-500">
                      Primera evaluación de este paso.
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-medium text-slate-700">
                        Estás reevaluando este paso.
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Resultado actual:{' '}
                        <strong
                          className={
                            historialPasoActual[historialPasoActual.length - 1].acierto
                              ? 'text-emerald-800'
                              : 'text-red-800'
                          }
                        >
                          {historialPasoActual[historialPasoActual.length - 1].acierto
                            ? 'Correcto'
                            : 'Incorrecto'}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">
                        {historialPasoActual.length === 1
                          ? '1 evaluación registrada en este intento'
                          : `${historialPasoActual.length} evaluaciones registradas (se conserva el historial)`}
                      </span>
                      {aliasesVerificadosPasoActual.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            Incluye evaluación histórica verificada (
                            {aliasesVerificadosPasoActual.join(', ')}).
                          </span>
                        </>
                      )}
                      {historialPasoActual.some((ev) => !ev.acierto) &&
                        historialPasoActual[historialPasoActual.length - 1].acierto && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-800">
                              Fallo previo corregido.
                            </span>
                          </>
                        )}
                    </div>
                  )}
                </>
              ) : (
                <div
                  role="status"
                  className="flex items-start gap-2.5 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700"
                >
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" />
                  <div>
                    <span className="font-semibold text-slate-900">Evaluación no disponible: </span>
                    <span>
                      el modo de evaluación «{pasoActual.evaluacion.modo}» aún no está habilitado
                      en este reproductor.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {!nuevoIntentoPendiente && historicasNoVerificadas.length > 0 && (
          <div
            role="note"
            className="mt-4 px-4 py-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1.5"
          >
            <div className="font-semibold text-amber-900">
              Historial previo sin verificar ({historicasNoVerificadas.length})
            </div>
            <p className="text-[11px] text-amber-900/90 leading-relaxed">
              Estas evaluaciones proceden de un formato anterior sin verificación suficiente de la
              versión del banco; se conservan para consulta, pero no se atribuyen al paso actual ni
              cuentan en los pasos evaluados.
            </p>
            <ul className="space-y-1 text-[11px] tabular-nums">
              {historicasNoVerificadas.map((ev) => {
                const catLabel =
                  moduloActivo.categorias.find((c) => c.id === ev.categoria)?.label ?? ev.categoria;
                return (
                  <li key={ev.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-amber-900">
                      {ev.pasoId ?? 'sin pasoId'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>orden original {ev.pasoOrden}</span>
                    <span aria-hidden="true">·</span>
                    <strong className={ev.acierto ? 'text-emerald-800' : 'text-red-800'}>
                      {ev.acierto ? 'Correcto' : 'Incorrecto'}
                    </strong>
                    <span aria-hidden="true">·</span>
                    <span>{catLabel}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
