import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import { MathDisplay } from '../../components/MathDisplay';
import { StepPlayer } from '../../components/StepPlayer';
import type { SeleccionCeldaMapaCalor } from '../../components/HeatmapPanel';
import type { ResultadoEvaluacionPaso } from '../../components/player/evaluators';
import {
  esActividadAprendizajeValida,
  type DefinicionModuloApp,
} from '../../config/registroModulosApp';
import {
  LEYENDA_JERARQUIA,
  PUENTES_ESPIRAL,
  TEORIA_POR_CURSO,
} from '../../data/curriculum';
import {
  CURSOS_META,
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type CursoESO,
  type EjercicioCombinado,
  type EstadoResolucionEjercicio,
  type HuellaVersionBanco,
  type ModalidadActividad,
  type NivelDificultad,
  type ProgresoLocalV3,
  type RondaAprendizaje,
} from '../../types/contract';
import {
  calcularEstadoEjercicio,
  obtenerUltimaResolucionValidaEjercicio,
} from '../../utils/progressStorage';

export interface ContextoEvaluacionOperaciones {
  ejercicio: EjercicioCombinado;
  forzarNuevaResolucion: boolean;
  huellaBanco?: HuellaVersionBanco;
}

export interface OperacionesLabProps {
  /** Definición operativa del módulo inyectada desde el registro de aplicación. */
  modulo: DefinicionModuloApp<EjercicioCombinado>;
  /** Curso seleccionado en la navegación superior. */
  curso: CursoESO;
  onCambiarCurso: (nuevoCurso: CursoESO) => void;
  origenLab: 'curso' | 'tema';
  /** Ejercicio solicitado explícitamente al navegar desde el mapa de calor. */
  ejercicioInicialId?: string | null;
  onConsumirEjercicioInicial?: () => void;
  /** Estado de progreso del módulo activo (provisto por `useProgresoModulo`). */
  progresoV3: ProgresoLocalV3;
  rondaActiva: RondaAprendizaje;
  storageError?: string | null;
  celdaMapaSeleccionada?: SeleccionCeldaMapaCalor | null;
  onEvaluarActividad: (
    resultado: ResultadoEvaluacionPaso & { pasoOrden: number; pasoId: string },
    contexto: ContextoEvaluacionOperaciones
  ) => void;
  /** Navegación externa del portal. */
  onIrAPortada: () => void;
  onIrAMatematicas: () => void;
  onIrACurso: () => void;
  onIrAProgreso: () => void;
}

/**
 * Vista de laboratorio del módulo Operaciones combinadas.
 * Consume proveedor de actividades, adaptador, proveedor de huellas y extensiones
 * del visor exclusivamente desde `props.modulo` sin importar `bankGenerator.ts` ni
 * `operacionesCombinadasPasoIds.ts`.
 */
export function OperacionesLab({
  modulo,
  curso,
  onCambiarCurso,
  origenLab,
  ejercicioInicialId = null,
  onConsumirEjercicioInicial,
  progresoV3,
  rondaActiva,
  storageError = null,
  celdaMapaSeleccionada = null,
  onEvaluarActividad,
  onIrAPortada,
  onIrAMatematicas,
  onIrACurso,
  onIrAProgreso,
}: OperacionesLabProps) {
  const [ejercicioIdx, setEjercicioIdx] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [filtroDif, setFiltroDif] = useState<'todos' | NivelDificultad>('todos');
  const [filtroMod, setFiltroMod] = useState<'todos' | ModalidadActividad>('todos');
  const [filtroProgreso, setFiltroProgreso] = useState<'todos' | EstadoResolucionEjercicio>('todos');
  const [mostrarPuentes, setMostrarPuentes] = useState(false);
  const [mostrarTeoria, setMostrarTeoria] = useState(true);
  const [borradorNuevoIntento, setBorradorNuevoIntento] = useState<{
    rondaId: string;
    ejercicioId: string;
  } | null>(null);

  const proveedorActividades = modulo.proveedorActividades;
  const adaptadorActividad = modulo.adaptadorActividad;
  const proveedorHuellas = modulo.proveedorHuellas;
  const moduloOperativo =
    modulo.estado === 'activo' &&
    Boolean(proveedorActividades) &&
    typeof adaptadorActividad === 'function';

  const bancoCurso = useMemo<readonly EjercicioCombinado[]>(() => {
    if (!proveedorActividades) return [];
    return proveedorActividades.obtenerPorCurso(curso);
  }, [proveedorActividades, curso]);

  // Reiniciar filtros locales cuando cambia el curso si no viene de una selección directa desde el mapa.
  const seleccionarCurso = (nuevoCurso: CursoESO) => {
    setEjercicioIdx(0);
    setBusqueda('');
    setFiltroDif('todos');
    setFiltroMod('todos');
    setFiltroProgreso('todos');
    setBorradorNuevoIntento(null);
    onCambiarCurso(nuevoCurso);
  };

  // Posicionar la ficha exacta solicitada desde el mapa de calor sin crear resoluciones ni evaluaciones.
  const indiceEjercicioInicial = useMemo(() => {
    if (!ejercicioInicialId) return -1;
    return bancoCurso.findIndex((e) => e.id === ejercicioInicialId);
  }, [bancoCurso, ejercicioInicialId]);

  useEffect(() => {
    if (!ejercicioInicialId || indiceEjercicioInicial < 0) return;
    setBusqueda('');
    setFiltroDif('todos');
    setFiltroMod('todos');
    setFiltroProgreso('todos');
    setEjercicioIdx(indiceEjercicioInicial);
    setBorradorNuevoIntento(null);
    onConsumirEjercicioInicial?.();
  }, [ejercicioInicialId, indiceEjercicioInicial, onConsumirEjercicioInicial]);

  const estadosPorEjercicio = useMemo(() => {
    const mapa = new Map<string, EstadoResolucionEjercicio>();
    for (const ej of bancoCurso) {
      mapa.set(
        ej.id,
        calcularEstadoEjercicio(progresoV3, ej.id, progresoV3.ronda_activa_id).estado
      );
    }
    return mapa;
  }, [bancoCurso, progresoV3]);

  const bancoFiltrado = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return bancoCurso.filter((ej) => {
      if (filtroDif !== 'todos' && ej.dificultad !== filtroDif) return false;
      if (filtroMod !== 'todos' && ej.modalidad !== filtroMod) return false;
      if (filtroProgreso !== 'todos') {
        const estadoEj = estadosPorEjercicio.get(ej.id) ?? 'no_realizado';
        if (estadoEj !== filtroProgreso) return false;
      }
      if (!q) return true;
      const modLabel =
        MODALIDADES_ACTIVIDAD.find((m) => m.id === ej.modalidad)?.label.toLowerCase() ?? '';
      return (
        ej.id.toLowerCase().includes(q) ||
        ej.bloque.toLowerCase().includes(q) ||
        ej.expresion_texto.toLowerCase().includes(q) ||
        ej.trampa_habitual.toLowerCase().includes(q) ||
        (ej.contexto?.toLowerCase().includes(q) ?? false) ||
        modLabel.includes(q)
      );
    });
  }, [bancoCurso, busqueda, filtroDif, filtroMod, filtroProgreso, estadosPorEjercicio]);

  const safeIdx =
    indiceEjercicioInicial >= 0 &&
    busqueda === '' &&
    filtroDif === 'todos' &&
    filtroMod === 'todos' &&
    filtroProgreso === 'todos'
      ? indiceEjercicioInicial
      : bancoFiltrado.length === 0
      ? 0
      : Math.min(ejercicioIdx, bancoFiltrado.length - 1);

  const ejercicioActual = bancoFiltrado[safeIdx] ?? null;

  const actividadActual = useMemo(() => {
    if (!ejercicioActual || typeof adaptadorActividad !== 'function') return null;
    const adaptada = adaptadorActividad(ejercicioActual);
    return esActividadAprendizajeValida(adaptada, {
      id: modulo.id,
      materiaId: modulo.materiaId,
    })
      ? adaptada
      : null;
  }, [ejercicioActual, adaptadorActividad, modulo.id, modulo.materiaId]);

  const firmaContenidoBancoActual = useMemo(() => {
    const huella = proveedorHuellas?.calcularHuellaBanco();
    return huella?.firmaContenidoBanco;
  }, [proveedorHuellas]);

  const resolucionActual = useMemo(
    () =>
      ejercicioActual
        ? obtenerUltimaResolucionValidaEjercicio(
            progresoV3,
            ejercicioActual.id,
            progresoV3.ronda_activa_id
          )
        : null,
    [progresoV3, ejercicioActual]
  );

  const estadoEjercicioActual = useMemo(
    () =>
      ejercicioActual
        ? calcularEstadoEjercicio(
            progresoV3,
            ejercicioActual.id,
            progresoV3.ronda_activa_id
          ).estado
        : 'no_realizado',
    [progresoV3, ejercicioActual]
  );

  const nuevoIntentoPendiente =
    borradorNuevoIntento !== null &&
    ejercicioActual !== null &&
    borradorNuevoIntento.rondaId === progresoV3.ronda_activa_id &&
    borradorNuevoIntento.ejercicioId === ejercicioActual.id;

  const handleEvaluar = (
    resultado: ResultadoEvaluacionPaso & { pasoOrden: number; pasoId: string }
  ) => {
    if (!ejercicioActual) return;
    const debeCrearNueva =
      borradorNuevoIntento !== null &&
      borradorNuevoIntento.rondaId === progresoV3.ronda_activa_id &&
      borradorNuevoIntento.ejercicioId === ejercicioActual.id;

    const huellaActividad = proveedorHuellas?.calcularHuellaActividad?.(ejercicioActual);
    const firmaEjercicio = huellaActividad?.firmaContenidoEjercicio;
    const huellaBanco: HuellaVersionBanco | undefined =
      firmaContenidoBancoActual || firmaEjercicio || huellaActividad?.sha256Banco
        ? {
            ...(huellaActividad?.sha256Banco ? { sha256Banco: huellaActividad.sha256Banco } : {}),
            ...(firmaContenidoBancoActual ? { firmaContenidoBanco: firmaContenidoBancoActual } : {}),
            ...(firmaEjercicio ? { firmaContenidoEjercicio: firmaEjercicio } : {}),
            procedencia: 'runtime_local',
          }
        : undefined;

    if (debeCrearNueva) {
      setBorradorNuevoIntento(null);
    }

    onEvaluarActividad(resultado, {
      ejercicio: ejercicioActual,
      forzarNuevaResolucion: debeCrearNueva,
      huellaBanco,
    });
  };

  const handleIniciarNuevaResolucion = () => {
    if (!ejercicioActual) return;
    // No crear ni persistir una resolución vacía todavía: esperar a la primera evaluación.
    setBorradorNuevoIntento({
      rondaId: progresoV3.ronda_activa_id,
      ejercicioId: ejercicioActual.id,
    });
  };

  const handleCancelarNuevoIntento = () => {
    setBorradorNuevoIntento(null);
  };

  if (!moduloOperativo) {
    return (
      <div
        role="alert"
        className="bg-white border border-amber-200 rounded-xl p-8 text-center space-y-3"
      >
        <AlertTriangle className="w-6 h-6 text-amber-700 mx-auto" />
        <h1 className="text-lg font-semibold text-slate-900">Módulo no disponible</h1>
        <p className="text-sm text-slate-600">
          La definición recibida para «{modulo.nombre}» no está operativa o carece del proveedor o adaptador requerido.
        </p>
        <button
          type="button"
          onClick={onIrAMatematicas}
          className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
        >
          Volver a Matemáticas
        </button>
      </div>
    );
  }

  const puente = PUENTES_ESPIRAL[curso];
  const teoria = TEORIA_POR_CURSO[curso];
  const cursoMeta = CURSOS_META.find((c) => c.id === curso)!;

  return (
    <div className="space-y-8">
      {storageError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div>
            <span className="font-semibold">Aviso de almacenamiento local: </span>
            <span>
              {storageError} Es posible que los cambios no se guarden en este navegador.
            </span>
          </div>
        </div>
      )}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
          <button
            type="button"
            onClick={onIrAPortada}
            className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
          >
            Aula
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={onIrAMatematicas}
            className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
          >
            Matemáticas
          </button>
          <span aria-hidden="true">/</span>
          {origenLab === 'curso' ? (
            <>
              <button
                type="button"
                onClick={onIrACurso}
                className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
              >
                {cursoMeta.corto}
              </button>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 font-medium">Números, operaciones y cálculo</span>
            </>
          ) : (
            <>
              <span className="text-slate-700">Números, operaciones y cálculo</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 font-medium">{cursoMeta.corto}</span>
            </>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              Números, operaciones y cálculo · {cursoMeta.nombre}
            </h1>
            <p className="text-sm text-slate-500 mt-1 italic">
              Práctica y diagnóstico del sentido numérico.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-slate-600">
              <span>{cursoMeta.objetivo}</span>
              <button
                type="button"
                onClick={onIrACurso}
                className="text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ver todos los temas de {cursoMeta.corto}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/80 rounded-lg w-fit"
            role="group"
            aria-label="Cambiar de curso"
          >
            {CURSOS_META.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => seleccionarCurso(c.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  curso === c.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.corto}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
            <span>
              Ronda activa:{' '}
              <strong className="text-slate-900">{rondaActiva.nombre}</strong>
            </span>
            {celdaMapaSeleccionada && (
              <button
                type="button"
                onClick={() => {
                  onIrAProgreso();
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className="font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Volver al mapa
              </button>
            )}
            <button
              type="button"
              onClick={onIrAProgreso}
              className="font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Gestionar o comparar
            </button>
          </div>
        </div>
      </div>

      {/* Puentes en espiral */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarPuentes((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div>
            <span className="text-sm font-semibold text-slate-900">
              Puentes en espiral ({cursoMeta.corto})
            </span>
            <span className="text-xs text-slate-500 ml-2">
              {puente.previoTitulo} ↔ {puente.siguienteTitulo}
            </span>
          </div>
          {mostrarPuentes ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {mostrarPuentes && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span>← {puente.previoTitulo}</span>
                {puente.previoCurso && (
                  <button
                    type="button"
                    onClick={() => seleccionarCurso(puente.previoCurso!)}
                    className="underline cursor-pointer"
                  >
                    Ir
                  </button>
                )}
              </div>
              <MathDisplay latex={puente.previoLatex} fallback={puente.previoTexto} displayMode />
              <p className="text-xs text-slate-600">{puente.previoNota}</p>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span>{puente.siguienteTitulo} →</span>
                {puente.siguienteCurso && (
                  <button
                    type="button"
                    onClick={() => seleccionarCurso(puente.siguienteCurso!)}
                    className="underline cursor-pointer"
                  >
                    Ir
                  </button>
                )}
              </div>
              <MathDisplay latex={puente.siguienteLatex} fallback={puente.siguienteTexto} displayMode />
              <p className="text-xs text-slate-600">{puente.siguienteNota}</p>
            </div>
          </div>
        )}
      </div>

      {/* Leyenda fija de jerarquía */}
      <section className="space-y-3">
        <div className="text-xs font-semibold text-slate-700">
          Leyenda fija de jerarquía (color + orden numérico)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {LEYENDA_JERARQUIA.map((item) => (
            <div key={item.nivel} className={`p-3.5 rounded-lg border ${item.className}`}>
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span>{item.orden} · {item.nombre}</span>
                <span className="font-mono text-[11px]">{item.simbolos}</span>
              </div>
              <p className="text-xs opacity-90 mt-1.5 leading-snug">{item.regla}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Zona de práctica: lista + reproductor paso a paso */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                Ejercicios · {cursoMeta.corto}
              </span>
              <span className="tabular-nums">
                {bancoFiltrado.length} / {bancoCurso.length}
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setEjercicioIdx(0);
                }}
                placeholder="Buscar bloque, contexto o trampa..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar por nivel de dificultad">
              <button
                type="button"
                onClick={() => {
                  setFiltroDif('todos');
                  setEjercicioIdx(0);
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                  filtroDif === 'todos'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Todos
              </button>
              {NIVELES_DIFICULTAD.filter((nivel) => nivel.id !== 'superior').map((nivel) => (
                <button
                  key={nivel.id}
                  type="button"
                  title={nivel.descripcion}
                  onClick={() => {
                    setFiltroDif(nivel.id);
                    setEjercicioIdx(0);
                  }}
                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    filtroDif === nivel.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {nivel.label}
                </button>
              ))}
            </div>
            <label className="block">
              <span className="sr-only">Filtrar por modalidad</span>
              <select
                value={filtroMod}
                onChange={(e) => {
                  setFiltroMod(e.target.value as 'todos' | ModalidadActividad);
                  setEjercicioIdx(0);
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="todos">Todas las modalidades</option>
                {MODALIDADES_ACTIVIDAD.map((mod) => (
                  <option key={mod.id} value={mod.id}>
                    {mod.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar por progreso">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'no_realizado', label: 'Sin iniciar' },
                  { id: 'en_curso', label: 'En curso' },
                  { id: 'correcto', label: 'Correctos' },
                  { id: 'incorrecto', label: 'Incorrectos' },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    setFiltroProgreso(op.id);
                    setEjercicioIdx(0);
                  }}
                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    filtroProgreso === op.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
            {bancoFiltrado.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay ejercicios que coincidan con los filtros seleccionados.
              </div>
            ) : (
              bancoFiltrado.map((ej, idx) => {
                const active = idx === safeIdx;
                const estadoEj = estadosPorEjercicio.get(ej.id) ?? 'no_realizado';
                const dotClass =
                  estadoEj === 'correcto'
                    ? 'bg-emerald-500'
                    : estadoEj === 'incorrecto'
                    ? 'bg-red-500'
                    : estadoEj === 'en_curso'
                    ? 'bg-blue-500'
                    : active
                    ? 'bg-slate-500'
                    : 'bg-slate-300';
                const estadoSrLabel =
                  estadoEj === 'correcto'
                    ? 'Correcto'
                    : estadoEj === 'incorrecto'
                    ? 'Incorrecto'
                    : estadoEj === 'en_curso'
                    ? 'En curso'
                    : 'Sin iniciar';
                const difLabel =
                  ej.control_dominio && ej.control_dominio.tipo !== 'valido'
                    ? 'Dominio'
                    : NIVELES_DIFICULTAD.find((n) => n.id === ej.dificultad)?.label ??
                      ej.dificultad;
                const modCorto = ej.modalidad
                  ? MODALIDADES_ACTIVIDAD.find((m) => m.id === ej.modalidad)?.corto ?? ''
                  : '';
                return (
                  <button
                    key={ej.id}
                    type="button"
                    onClick={() => setEjercicioIdx(idx)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className={`flex items-center justify-between gap-2 text-[11px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className={`inline-block w-2 h-2 rounded-full shrink-0 ${dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="sr-only">{estadoSrLabel}</span>
                        <span className="font-mono font-semibold tabular-nums">{ej.id}</span>
                      </span>
                      <span className="truncate">
                        {difLabel}
                        {modCorto ? ` · ${modCorto}` : ''}
                      </span>
                    </div>
                    <div className="text-xs font-medium mt-0.5 truncate">{ej.bloque}</div>
                    <div className={`math-fallback text-xs mt-1 truncate ${active ? 'text-slate-200' : 'text-slate-600'}`}>
                      {ej.expresion_texto}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {actividadActual ? (
            <StepPlayer
              actividad={actividadActual}
              modulo={modulo.descriptor}
              renderizadores={modulo.extensionesVisor?.renderizadores}
              evaluadores={modulo.extensionesVisor?.evaluadores}
              onPrevEjercicio={() => setEjercicioIdx((i) => Math.max(0, i - 1))}
              onNextEjercicio={() =>
                setEjercicioIdx((i) => Math.min(bancoFiltrado.length - 1, i + 1))
              }
              onEvaluarActividad={handleEvaluar}
              hasPrevEjercicio={safeIdx > 0}
              hasNextEjercicio={safeIdx < bancoFiltrado.length - 1}
              rondaActivaId={progresoV3.ronda_activa_id}
              nombreRondaActiva={rondaActiva.nombre}
              resolucionActual={resolucionActual}
              estadoEjercicio={estadoEjercicioActual}
              nuevoIntentoPendiente={nuevoIntentoPendiente}
              onIniciarNuevaResolucion={handleIniciarNuevaResolucion}
              onCancelarNuevoIntento={handleCancelarNuevoIntento}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              {ejercicioActual
                ? 'La actividad seleccionada no pudo adaptarse al contrato común.'
                : 'Ajusta la búsqueda o el nivel para seleccionar un ejercicio.'}
            </div>
          )}
        </div>
      </section>

      {/* Teoría visual con trampas reales */}
      <section className="space-y-4 pt-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Teoría visual y trampas reales — {cursoMeta.nombre}
          </h2>
          <button
            type="button"
            onClick={() => setMostrarTeoria((v) => !v)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {mostrarTeoria ? 'Ocultar teoría' : 'Mostrar teoría'}
          </button>
        </div>

        {mostrarTeoria && (
          <div className="grid grid-cols-1 gap-4">
            {teoria.map((bloque) => (
              <article
                key={bloque.titulo}
                className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4"
              >
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{bloque.titulo}</h3>
                  <p className="text-sm text-slate-600 mt-1">{bloque.resumen}</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="text-xs font-semibold text-emerald-900">✓ Hazlo así</div>
                    <MathDisplay latex={bloque.hazloAsiLatex} fallback={bloque.hazloAsiTexto} displayMode className="text-emerald-950" />
                    <p className="text-xs text-emerald-900">{bloque.hazloAsiNota}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-red-50/70 border border-red-200 space-y-2">
                    <div className="text-xs font-semibold text-red-900">✗ NO lo hagas así</div>
                    <MathDisplay latex={bloque.noLoHagasLatex} fallback={bloque.noLoHagasTexto} displayMode className="text-red-950" />
                    <p className="text-xs text-red-900">{bloque.noLoHagasNota}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
