import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GitBranch,
  Lightbulb,
  AlertTriangle,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  CATEGORIAS_ERROR,
  CURSOS_META,
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type CategoriaErrorId,
  type EjercicioCombinado,
  type EstadoResolucionEjercicio,
  type NivelJerarquia,
  type ResolucionEjercicio,
} from '../types/contract';
import {
  obtenerHistorialPaso,
  obtenerUltimasEvaluacionesPorPaso,
} from '../utils/progressStorage';
import { MathDisplay } from './MathDisplay';

const NIVEL_STYLE: Record<NivelJerarquia, { label: string; badge: string }> = {
  parentesis: {
    label: '1.º Paréntesis / corchetes',
    badge: 'bg-blue-50 text-blue-900 border-blue-200',
  },
  potencias: {
    label: '2.º Potencias / raíces / log',
    badge: 'bg-violet-50 text-violet-900 border-violet-200',
  },
  mult_div: {
    label: '3.º Producto / cociente',
    badge: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  suma_resta: {
    label: '4.º Suma / resta',
    badge: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
};

const ESTADO_EJERCICIO_STYLE: Record<
  EstadoResolucionEjercicio,
  { label: string; className: string }
> = {
  no_realizado: {
    label: 'Sin iniciar en esta ronda',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  en_curso: {
    label: 'En curso',
    className: 'bg-blue-50 text-blue-900 border-blue-200',
  },
  incorrecto: {
    label: 'Con fallos',
    className: 'bg-red-50 text-red-900 border-red-200',
  },
  correcto: {
    label: 'Correcto',
    className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
};

interface StepPlayerProps {
  ejercicio: EjercicioCombinado;
  onPrevEjercicio: () => void;
  onNextEjercicio: () => void;
  onEvaluar: (pasoOrden: number, acierto: boolean, categoria: CategoriaErrorId) => void;
  hasPrevEjercicio: boolean;
  hasNextEjercicio: boolean;
  rondaActivaId?: string;
  nombreRondaActiva?: string;
  resolucionActual?: ResolucionEjercicio | null;
  estadoEjercicio?: EstadoResolucionEjercicio;
  nuevoIntentoPendiente?: boolean;
  onIniciarNuevaResolucion?: () => void;
  onCancelarNuevoIntento?: () => void;
}

export function StepPlayer({
  ejercicio,
  onPrevEjercicio,
  onNextEjercicio,
  onEvaluar,
  hasPrevEjercicio,
  hasNextEjercicio,
  rondaActivaId,
  nombreRondaActiva,
  resolucionActual = null,
  estadoEjercicio = 'no_realizado',
  nuevoIntentoPendiente = false,
  onIniciarNuevaResolucion,
  onCancelarNuevoIntento,
}: StepPlayerProps) {
  const [pasoIdx, setPasoIdx] = useState(0); // 0 = enunciado inicial, 1..N = pasos
  const [mostrarAlternativo, setMostrarAlternativo] = useState(false);
  const [mostrarPista, setMostrarPista] = useState(false);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<CategoriaErrorId>(
    ejercicio.categoria_principal
  );
  const [forzarFallbackTexto, setForzarFallbackTexto] = useState(false);

  const nivelLabel =
    NIVELES_DIFICULTAD.find((n) => n.id === ejercicio.dificultad)?.label ?? ejercicio.dificultad;
  const modalidadLabel = ejercicio.modalidad
    ? MODALIDADES_ACTIVIDAD.find((m) => m.id === ejercicio.modalidad)?.label ?? ejercicio.modalidad
    : null;

  const ultimasPorPaso = useMemo(
    () => (resolucionActual ? obtenerUltimasEvaluacionesPorPaso(resolucionActual) : new Map()),
    [resolucionActual]
  );

  const evaluaciones = useMemo(() => {
    const map: Record<number, boolean> = {};
    for (const [orden, ev] of ultimasPorPaso.entries()) {
      map[orden] = ev.acierto;
    }
    return map;
  }, [ultimasPorPaso]);

  useEffect(() => {
    setPasoIdx(0);
    setMostrarAlternativo(false);
    setMostrarPista(false);
    setCategoriaSeleccionada(ejercicio.categoria_principal);
  }, [ejercicio.id, ejercicio.categoria_principal, rondaActivaId]);

  const totalPasos = ejercicio.pasos.length;
  const pasoActual = pasoIdx > 0 ? ejercicio.pasos[pasoIdx - 1] : null;
  const enFinal = pasoIdx === totalPasos;

  // Al cambiar de paso o de resolución, proponer la última categoría evaluada para ese paso
  // o la categoría propia del paso sin arrastrar la del paso anterior.
  useEffect(() => {
    if (!pasoActual) {
      setCategoriaSeleccionada(ejercicio.categoria_principal);
      return;
    }
    if (nuevoIntentoPendiente) {
      setCategoriaSeleccionada(pasoActual.categoria_error);
      return;
    }
    const previa = ultimasPorPaso.get(pasoActual.orden);
    setCategoriaSeleccionada(previa ? previa.categoria : pasoActual.categoria_error);
  }, [pasoActual, ultimasPorPaso, ejercicio.categoria_principal, nuevoIntentoPendiente]);

  const historialPasoActual = useMemo(
    () =>
      pasoActual && !nuevoIntentoPendiente
        ? obtenerHistorialPaso(resolucionActual, pasoActual.orden)
        : [],
    [resolucionActual, pasoActual, nuevoIntentoPendiente]
  );

  const marcarAutoevaluacion = (acierto: boolean) => {
    const orden = pasoActual ? pasoActual.orden : 1;
    onEvaluar(orden, acierto, categoriaSeleccionada);
  };

  const estadoMeta = ESTADO_EJERCICIO_STYLE[estadoEjercicio];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Cabecera compacta del ejercicio */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {ejercicio.id}
          </span>
          <span aria-hidden="true">·</span>
          <span>{ejercicio.bloque}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-slate-800">{nivelLabel}</span>
          {modalidadLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{modalidadLabel}</span>
            </>
          )}
          {ejercicio.es_trampa && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-800">Caso trampa</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{ejercicio.origen === 'curado' ? 'Caso curado' : 'Semilla determinista'}</span>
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
          <button
            type="button"
            onClick={() => setForzarFallbackTexto((v) => !v)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {forzarFallbackTexto ? 'Usar KaTeX' : 'Vista texto plano'}
          </button>
          <button
            type="button"
            onClick={onPrevEjercicio}
            disabled={!hasPrevEjercicio}
            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            title="Ejercicio anterior"
            aria-label="Ejercicio anterior"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextEjercicio}
            disabled={!hasNextEjercicio}
            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            title="Ejercicio siguiente"
            aria-label="Ejercicio siguiente"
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
          <strong>Nuevo intento preparado:</strong> tu resolución anterior sigue intacta. El nuevo intento se creará y guardará únicamente cuando evalúes el primer paso.
        </div>
      )}

      {/* Enunciado principal */}
      <div className="p-6 md:p-8 border-b border-slate-100">
        <div className="text-xs font-medium text-slate-500 mb-2">
          Enunciado ({CURSOS_META.find((c) => c.id === ejercicio.curso)?.nombre ?? ejercicio.curso})
        </div>
        {ejercicio.contexto && (
          <p className="text-sm text-slate-700 leading-relaxed mb-3">
            {ejercicio.contexto}
          </p>
        )}
        <div className="py-4 px-5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900">
          {forzarFallbackTexto ? (
            <div className="math-fallback text-lg md:text-xl font-medium">
              {ejercicio.expresion_texto}
            </div>
          ) : (
            <MathDisplay
              latex={ejercicio.expresion_latex}
              fallback={ejercicio.expresion_texto}
              displayMode
              className="text-lg md:text-xl"
            />
          )}
        </div>

        {ejercicio.control_dominio && ejercicio.control_dominio.tipo !== 'valido' && (
          <div className="mt-4 flex items-start gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-950">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
            <div>
              <span className="font-semibold">Control de dominio activado: </span>
              <span>{ejercicio.control_dominio.detalle}</span>
            </div>
          </div>
        )}

        <div className="mt-4 text-sm text-slate-600">
          <span className="font-semibold text-slate-800">Trampa habitual: </span>
          {ejercicio.trampa_habitual}
        </div>
      </div>

      {/* Selector directo y navegación de pasos */}
      <div className="px-6 py-4 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pasos de resolución">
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
          {ejercicio.pasos.map((p, idx) => {
            const target = idx + 1;
            const estado = evaluaciones[p.orden];
            return (
              <button
                key={p.orden}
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
            <p className="font-medium text-slate-900">
              Antes de revelar el paso 1, resuélvelo en papel respetando la leyenda de colores.
            </p>
            <p>
              Cuando estés listo, pulsa <strong>Siguiente</strong> para contrastar tu primer movimiento, leer el <em>por qué</em> y el <em>por qué no</em>, y registrar tu autoevaluación en tu progreso.
            </p>
            {ejercicio.pista && (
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
                    {ejercicio.pista}
                  </div>
                )}
              </div>
            )}
            {ejercicio.puente_espiral && (
              <p className="text-xs text-slate-500">
                Conexión en espiral: {ejercicio.puente_espiral}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900 tabular-nums">
                  Paso {pasoActual.orden} de {totalPasos}: {pasoActual.regla}
                </span>
                <span
                  className={`inline-block px-2 py-0.5 text-xs font-medium rounded border ${NIVEL_STYLE[pasoActual.nivel].badge}`}
                >
                  {NIVEL_STYLE[pasoActual.nivel].label}
                </span>
              </div>
              {pasoActual.camino_alternativo && (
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

            <div className="py-4 px-5 bg-slate-50 border border-slate-200 rounded-lg">
              {forzarFallbackTexto ? (
                <div className="math-fallback text-lg font-medium text-slate-900">
                  {pasoActual.expresion_texto}
                </div>
              ) : (
                <MathDisplay
                  latex={pasoActual.expresion_latex}
                  fallback={pasoActual.expresion_texto}
                  displayMode
                  className="text-lg text-slate-900"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="text-xs font-semibold text-emerald-900 mb-1">
                  ✓ Por qué se aplica este paso
                </div>
                <p className="text-sm text-emerald-950 leading-relaxed">{pasoActual.por_que}</p>
              </div>
              <div className="p-4 rounded-lg bg-red-50/70 border border-red-200">
                <div className="text-xs font-semibold text-red-900 mb-1">
                  ✗ Por qué NO lo contrario
                </div>
                <p className="text-sm text-red-950 leading-relaxed">{pasoActual.por_que_no}</p>
              </div>
            </div>

            {mostrarAlternativo && pasoActual.camino_alternativo && (
              <div className="p-4 rounded-lg bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="text-xs font-semibold text-blue-900">
                  Camino alternativo válido: {pasoActual.camino_alternativo.titulo}
                </div>
                {forzarFallbackTexto ? (
                  <div className="math-fallback text-sm text-blue-950">
                    {pasoActual.camino_alternativo.expresion_texto}
                  </div>
                ) : (
                  <MathDisplay
                    latex={pasoActual.camino_alternativo.expresion_latex}
                    fallback={pasoActual.camino_alternativo.expresion_texto}
                    displayMode
                    className="text-blue-950"
                  />
                )}
                <p className="text-xs text-blue-900">{pasoActual.camino_alternativo.nota}</p>
              </div>
            )}

            {enFinal && (
              <div className="space-y-3">
                <div className="p-4 rounded-lg bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-300 mb-1">Solución final verificada</div>
                    {forzarFallbackTexto ? (
                      <div className="math-fallback text-xl font-semibold">
                        {ejercicio.solucion_texto}
                      </div>
                    ) : (
                      <MathDisplay
                        latex={ejercicio.solucion_latex}
                        fallback={ejercicio.solucion_texto}
                        className="text-xl text-white"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onNextEjercicio}
                    disabled={!hasNextEjercicio}
                    className="px-4 py-2 text-xs font-semibold bg-white text-slate-900 rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Siguiente ejercicio
                  </button>
                </div>
                {ejercicio.reflexion_final && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">Idea clave: </span>
                    {ejercicio.reflexion_final}
                  </div>
                )}
              </div>
            )}

            {/* Autoevaluación del paso y selector de categoría de error */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-700">
                    ¿Lo hiciste bien en tu cuaderno?
                  </span>
                  <button
                    type="button"
                    onClick={() => marcarAutoevaluacion(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !nuevoIntentoPendiente && evaluaciones[pasoActual.orden] === true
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
                      !nuevoIntentoPendiente && evaluaciones[pasoActual.orden] === false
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
                    onChange={(e) => setCategoriaSeleccionada(e.target.value as CategoriaErrorId)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    {CATEGORIAS_ERROR.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
