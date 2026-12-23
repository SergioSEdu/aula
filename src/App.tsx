import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Layers,
  Search,
  Shield,
} from 'lucide-react';
import auditScriptRaw from '../scripts/audit_banco.py?raw';
import { HeatmapPanel, type SeleccionCeldaMapaCalor } from './components/HeatmapPanel';
import { MathDisplay } from './components/MathDisplay';
import { StepPlayer } from './components/StepPlayer';
import { TeacherPanel } from './components/TeacherPanel';
import type { ResultadoEvaluacionPaso } from './components/player/evaluators';
import {
  OBJETIVOS_POR_CURSO,
  obtenerBancoCompleto,
  obtenerBancoPorCurso,
} from './data/bankGenerator';
import {
  MODULO_POR_DEFECTO_ID,
} from './config/modulos';
import {
  obtenerCatalogoPublicoModulosApp,
  obtenerModuloAppOperativo,
} from './config/registroModulosApp';
import {
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from './adapters/operacionesCombinadasPasoIds';
import {
  ASIGNATURAS_PORTAL,
  LEYENDA_JERARQUIA,
  MODULOS_MATEMATICAS,
  PUENTES_ESPIRAL,
  TEORIA_POR_CURSO,
} from './data/curriculum';
import {
  CURSOS_META,
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type CategoriaErrorId,
  type CursoESO,
  type EstadoResolucionEjercicio,
  type ModalidadActividad,
  type NivelDificultad,
  type ProgresoLocalV3,
} from './types/contract';
import {
  agregarRonda,
  calcularEstadoEjercicio,
  cargarProgresoV3,
  guardarProgresoV3,
  iniciarResolucion,
  obtenerRondaActiva,
  obtenerUltimaResolucionValidaEjercicio,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  reiniciarProgresoV3,
  seleccionarRondaActiva,
} from './utils/progressStorage';

type VistaPortal =
  | 'portada'
  | 'matematicas'
  | 'curso'
  | 'operaciones'
  | 'progreso'
  | 'privacidad'
  | 'docente';

export default function App() {
  const [vista, setVista] = useState<VistaPortal>('portada');
  const [moduloActivoId] = useState<string>(MODULO_POR_DEFECTO_ID);
  const [curso, setCurso] = useState<CursoESO>('1eso');
  const [origenLab, setOrigenLab] = useState<'curso' | 'tema'>('tema');
  const [modoHub, setModoHub] = useState<'cursos' | 'temas'>('cursos');
  const [ejercicioIdx, setEjercicioIdx] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [filtroDif, setFiltroDif] = useState<'todos' | NivelDificultad>('todos');
  const [filtroMod, setFiltroMod] = useState<'todos' | ModalidadActividad>('todos');
  const [filtroProgreso, setFiltroProgreso] = useState<'todos' | EstadoResolucionEjercicio>('todos');
  const [mostrarPuentes, setMostrarPuentes] = useState(false);
  const [mostrarTeoria, setMostrarTeoria] = useState(true);
  const [cargaInicial] = useState(() => cargarProgresoV3());
  const [progresoV3, setProgresoV3] = useState<ProgresoLocalV3>(cargaInicial.progreso);
  const progresoRef = useRef<ProgresoLocalV3>(cargaInicial.progreso);
  const [rawPreservado, setRawPreservado] = useState<string | undefined>(
    cargaInicial.rawPreservado
  );
  const [storageError, setStorageError] = useState<string | null>(cargaInicial.error ?? null);
  const [borradorNuevoIntento, setBorradorNuevoIntento] = useState<{
    rondaId: string;
    ejercicioId: string;
  } | null>(null);
  const [celdaMapaSeleccionada, setCeldaMapaSeleccionada] =
    useState<SeleccionCeldaMapaCalor | null>(null);
  const moduloActivoDef = useMemo(
    () => obtenerModuloAppOperativo(moduloActivoId),
    [moduloActivoId]
  );
  const idsModulosOperativos = useMemo(
    () =>
      new Set(
        obtenerCatalogoPublicoModulosApp()
          .filter((m) => m.operativo)
          .map((m) => m.id)
      ),
    []
  );
  const idsBancoActivo = useMemo(
    () => moduloActivoDef?.proveedorActividades?.obtenerIds() ?? [],
    [moduloActivoDef]
  );
  const resolverResumenActividadActivo = useMemo(() => {
    const fn = moduloActivoDef?.proveedorActividades?.obtenerResumenMapaCalor;
    return fn ? (id: string, cursoId: string) => fn(id, cursoId) : undefined;
  }, [moduloActivoDef]);
  const sesion = useMemo(() => proyectarASesionV2(progresoV3), [progresoV3]);
  const rondaActiva = useMemo(() => obtenerRondaActiva(progresoV3), [progresoV3]);

  const bancoCurso = useMemo(() => obtenerBancoPorCurso(curso), [curso]);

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
    bancoFiltrado.length === 0 ? 0 : Math.min(ejercicioIdx, bancoFiltrado.length - 1);
  const ejercicioActual = bancoFiltrado[safeIdx] ?? null;

  const cambiarCurso = (nuevoCurso: CursoESO) => {
    setCurso(nuevoCurso);
    setEjercicioIdx(0);
    setBusqueda('');
    setFiltroDif('todos');
    setFiltroMod('todos');
    setFiltroProgreso('todos');
    setBorradorNuevoIntento(null);
  };

  const irAPaginaCurso = (nuevoCurso: CursoESO) => {
    cambiarCurso(nuevoCurso);
    setVista('curso');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const irALab = (
    nuevoCurso: CursoESO,
    origen: 'curso' | 'tema',
    moduloId: string = moduloActivoId
  ) => {
    const destino = obtenerModuloAppOperativo(moduloId);
    if (!destino) return;
    cambiarCurso(nuevoCurso);
    setOrigenLab(origen);
    setVista('operaciones');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * Abre la ficha de un ejercicio concreto desde el mapa de calor manteniendo
   * intacta la ronda activa y sin crear resoluciones ni registrar evaluaciones.
   */
  const abrirEjercicioDesdeMapa = (ejercicioId: string, cursoEjercicio: CursoESO) => {
    const listaCurso = obtenerBancoPorCurso(cursoEjercicio);
    const indice = listaCurso.findIndex((e) => e.id === ejercicioId);
    if (indice === -1) return;
    setCurso(cursoEjercicio);
    setBusqueda('');
    setFiltroDif('todos');
    setFiltroMod('todos');
    setFiltroProgreso('todos');
    setEjercicioIdx(indice);
    setBorradorNuevoIntento(null);
    setOrigenLab('tema');
    setVista('operaciones');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const aplicarProgreso = (siguiente: ProgresoLocalV3) => {
    progresoRef.current = siguiente;
    setProgresoV3(siguiente);
    // Si el almacenamiento original estaba dañado, no sobrescribirlo silenciosamente.
    if (rawPreservado !== undefined) return;
    const guardado = guardarProgresoV3(siguiente);
    if (!guardado.ok) {
      setStorageError(guardado.error ?? 'No se pudo guardar el progreso en este navegador.');
    } else if (storageError) {
      setStorageError(null);
    }
  };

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

  const firmaContenidoBancoActual = useMemo(
    () => calcularFirmaContenidoBancoOperaciones(obtenerBancoCompleto()),
    []
  );

  const handleEvaluarActividad = (
    resultado: ResultadoEvaluacionPaso & { pasoOrden: number; pasoId: string }
  ) => {
    if (!ejercicioActual) return;
    let actual = progresoRef.current;
    const debeCrearNueva =
      borradorNuevoIntento !== null &&
      borradorNuevoIntento.rondaId === actual.ronda_activa_id &&
      borradorNuevoIntento.ejercicioId === ejercicioActual.id;

    let res = debeCrearNueva
      ? null
      : obtenerUltimaResolucionValidaEjercicio(
          actual,
          ejercicioActual.id,
          actual.ronda_activa_id
        );
    if (!res) {
      const iniciada = iniciarResolucion(actual, {
        ejercicioId: ejercicioActual.id,
        curso: ejercicioActual.curso,
        pasosEsperados: Math.max(1, ejercicioActual.pasos.length),
        rondaId: actual.ronda_activa_id,
        huellaBanco: {
          firmaContenidoBanco: firmaContenidoBancoActual,
          firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ejercicioActual),
          procedencia: 'runtime_local',
        },
      });
      actual = iniciada.progreso;
      res = iniciada.resolucion;
    }
    const evaluada = registrarEvaluacionPaso(actual, {
      resolucionId: res.id,
      pasoOrden: resultado.pasoOrden,
      categoria: resultado.categoriaId as CategoriaErrorId,
      acierto: resultado.correcto,
      pasoId: resultado.pasoId,
      metodoEvaluacion: resultado.metodo,
      evaluadorId: resultado.evaluadorId,
    });
    if (debeCrearNueva) {
      setBorradorNuevoIntento(null);
    }
    aplicarProgreso(evaluada.progreso);
  };

  const handleIniciarNuevaResolucion = () => {
    if (!ejercicioActual) return;
    // No crear ni persistir una resolución vacía todavía: esperar a la primera evaluación.
    setBorradorNuevoIntento({
      rondaId: progresoRef.current.ronda_activa_id,
      ejercicioId: ejercicioActual.id,
    });
  };

  const handleCancelarNuevoIntento = () => {
    setBorradorNuevoIntento(null);
  };

  const handleCrearRonda = (nombre: string) => {
    setBorradorNuevoIntento(null);
    const creada = agregarRonda(progresoRef.current, nombre, { activar: true });
    aplicarProgreso(creada.progreso);
  };

  const handleSeleccionarRonda = (rondaId: string) => {
    setBorradorNuevoIntento(null);
    const actualizado = seleccionarRondaActiva(progresoRef.current, rondaId);
    aplicarProgreso(actualizado);
  };

  const handleResetSesion = () => {
    const reinicio = reiniciarProgresoV3();
    progresoRef.current = reinicio.progreso;
    setProgresoV3(reinicio.progreso);
    setBorradorNuevoIntento(null);
    setCeldaMapaSeleccionada(null);
    setRawPreservado(undefined);
    setStorageError(reinicio.resultado.ok ? null : reinicio.resultado.error ?? null);
  };

  /**
   * Sincroniza la interfaz tras una restauración atómica ya persistida y verificada
   * en el almacenamiento local por `importarProgresoJSON`.
   */
  const handleRestaurarProgreso = (restaurado: ProgresoLocalV3) => {
    progresoRef.current = restaurado;
    setProgresoV3(restaurado);
    setBorradorNuevoIntento(null);
    setCeldaMapaSeleccionada(null);
    setRawPreservado(undefined);
    setStorageError(null);
  };

  const puente = PUENTES_ESPIRAL[curso];
  const teoria = TEORIA_POR_CURSO[curso];
  const cursoMeta = CURSOS_META.find((c) => c.id === curso)!;
  const temasDelCurso = MODULOS_MATEMATICAS.filter((m) =>
    m.cursosDisponibles.includes(curso)
  );

  const enSeccionMates =
    vista === 'matematicas' ||
    vista === 'curso' ||
    vista === 'operaciones' ||
    vista === 'progreso';

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fb] text-slate-900">
      {/* Top Bar Contract: exactamente 3 zonas, limpia, sin jerga interna ni Auditoría */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setVista('portada');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Aula
          </button>

          {!enSeccionMates ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setVista('portada');
                  setTimeout(() => {
                    document.getElementById('asignaturas')?.scrollIntoView({ behavior: 'smooth' });
                  }, 50);
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vista === 'portada' ? 'border-slate-900 text-slate-900' : 'border-transparent hover:text-slate-900'
                }`}
              >
                Asignaturas
              </button>
              <button
                type="button"
                onClick={() => {
                  setVista('portada');
                  setTimeout(() => {
                    document.getElementById('metodologia')?.scrollIntoView({ behavior: 'smooth' });
                  }, 50);
                }}
                className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cómo funciona
              </button>
              <button
                type="button"
                onClick={() => {
                  setVista('privacidad');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vista === 'privacidad' ? 'border-slate-900 text-slate-900' : 'border-transparent hover:text-slate-900'
                }`}
              >
                Privacidad
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setVista('portada')}
                className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Portada
              </button>
              <button
                type="button"
                onClick={() => {
                  setModoHub('cursos');
                  setVista('matematicas');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  (vista === 'matematicas' && modoHub === 'cursos') || vista === 'curso'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Por curso
              </button>
              <button
                type="button"
                onClick={() => {
                  setModoHub('temas');
                  setVista('matematicas');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  (vista === 'matematicas' && modoHub === 'temas') || vista === 'operaciones'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Por tema
              </button>
              <button
                type="button"
                onClick={() => setVista('progreso')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vista === 'progreso'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Mi progreso
              </button>
            </nav>
          )}

          <button
            type="button"
            onClick={() => {
              if (enSeccionMates) {
                setVista('progreso');
              } else {
                setVista('matematicas');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            title={
              enSeccionMates
                ? 'Evaluaciones históricas totales en todas las rondas (incluye correcciones y datos heredados)'
                : undefined
            }
            aria-label={
              enSeccionMates
                ? `Mi progreso: ${sesion.total_respuestas} evaluaciones históricas totales en todas las rondas, incluyendo correcciones y datos heredados`
                : 'Entrar en Matemáticas'
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {enSeccionMates ? `Mi progreso (${sesion.total_respuestas})` : 'Entrar en Matemáticas'}
          </button>
        </div>

        {/* Navegación móvil compacta */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setVista('portada')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              vista === 'portada' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Portada
          </button>
          <button
            type="button"
            onClick={() => {
              setModoHub('cursos');
              setVista('matematicas');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              vista === 'matematicas' || vista === 'curso' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Matemáticas
          </button>
          <button
            type="button"
            onClick={() => irALab(curso, 'tema')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              vista === 'operaciones' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Operaciones
          </button>
          <button
            type="button"
            onClick={() => setVista('progreso')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              vista === 'progreso' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Progreso
          </button>
          <button
            type="button"
            onClick={() => setVista('privacidad')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              vista === 'privacidad' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Privacidad
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-8 md:py-12">
        {/* ================= NIVEL 1: PORTADA GENERAL SERGIO S. EDU ================= */}
        {vista === 'portada' && (
          <div className="space-y-16">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pt-2">
              <div className="lg:col-span-7 space-y-6">
                <p className="text-xs font-medium text-slate-500">
                  Portal docente · Educación Secundaria Obligatoria (LOMLOE)
                </p>
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08]">
                  Entender cada paso, a tu ritmo y en un entorno seguro.
                </h1>
                <p className="text-base md:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Un espacio de recursos interactivos para aprender desde el razonamiento, detectar los fallos más habituales y repasar por curso o por tema sin anuncios ni registro.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      document.getElementById('asignaturas')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Explorar asignaturas
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setVista('privacidad')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Información para familias
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="text-xs font-semibold text-slate-500">
                  Qué encontrarás en cada materia
                </div>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <Layers className="w-4 h-4 mt-1 shrink-0 text-slate-900" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Doble recorrido</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Elige primero tu curso para ver todos sus temas, o entra directamente por un tema y muévete entre niveles.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <BookOpen className="w-4 h-4 mt-1 shrink-0 text-slate-900" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Explicación del por qué y del por qué no</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Cada ejercicio se despliega paso a paso junto al error típico que conviene evitar.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Shield className="w-4 h-4 mt-1 shrink-0 text-slate-900" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Sin registro de alumnado</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        No hace falta crear cuentas ni introducir datos personales para practicar y consultar las explicaciones.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Rejilla de asignaturas */}
            <section id="asignaturas" className="space-y-6 scroll-mt-24">
              <div className="border-b border-slate-200 pb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Asignaturas y áreas
                </h2>
                <span className="text-xs text-slate-500">
                  Matemáticas disponible · Resto de áreas en preparación
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {ASIGNATURAS_PORTAL.map((asig) => {
                  const activa = asig.estado === 'activa';
                  return (
                    <article
                      key={asig.id}
                      className={`p-6 rounded-xl border flex flex-col justify-between transition-colors ${
                        activa
                          ? 'bg-white border-slate-300 hover:border-slate-900'
                          : 'bg-slate-50/80 border-slate-200'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="text-xs text-slate-500 flex items-center gap-2">
                          <span>{asig.etapa}</span>
                          <span aria-hidden="true">·</span>
                          <span className={activa ? 'font-semibold text-emerald-800' : 'text-slate-500'}>
                            {activa ? 'Disponible' : 'Próximamente'}
                          </span>
                        </div>
                        <h3 className="text-xl font-semibold text-slate-900">
                          {asig.nombre}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {asig.descripcion}
                        </p>
                      </div>

                      <div className="pt-5 mt-5 border-t border-slate-100">
                        {activa ? (
                          <button
                            type="button"
                            onClick={() => {
                              setVista('matematicas');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-slate-600 transition-colors cursor-pointer"
                          >
                            Abrir {asig.nombre}
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Área prevista para próximas ampliaciones
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Cómo funciona */}
            <section id="metodologia" className="space-y-6 scroll-mt-24 pt-4 border-t border-slate-200">
              <div className="max-w-2xl">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Cómo aprovechar este espacio
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Pensado como complemento real del cuaderno de clase y del trabajo autónomo en casa.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500 tabular-nums">01</div>
                  <h3 className="text-base font-semibold text-slate-900">Elige tu entrada</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Filtra por tu curso para ver qué entra y qué no en ese nivel, o entra directamente por el bloque temático que quieras reforzar.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500 tabular-nums">02</div>
                  <h3 className="text-base font-semibold text-slate-900">Resuelve antes de revelar</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Haz el intento en papel y avanza paso a paso para comprobar el razonamiento, los caminos alternativos y la trampa más frecuente.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500 tabular-nums">03</div>
                  <h3 className="text-base font-semibold text-slate-900">Marca tus dudas y mejora</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Autoevalúa cada paso como acertado o fallado para construir tu propio mapa de repaso, guardado únicamente en tu dispositivo.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= NIVEL 2: HUB DE MATEMÁTICAS (DOBLE ENTRADA) ================= */}
        {vista === 'matematicas' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={() => setVista('portada')}
                  className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Aula
                </button>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-900">Matemáticas</span>
              </div>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="max-w-2xl space-y-1.5">
                  <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
                    Matemáticas
                  </h1>
                  <p className="text-sm md:text-base text-slate-600">
                    Puedes entrar <strong>por curso</strong> para ver todos los bloques de tu nivel, o <strong>por temática</strong> para moverte entre cursos dentro de un mismo tema.
                  </p>
                </div>

                <div
                  className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg self-start"
                  role="tablist"
                  aria-label="Modo de navegación en Matemáticas"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={modoHub === 'cursos'}
                    onClick={() => setModoHub('cursos')}
                    className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      modoHub === 'cursos'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Explorar por curso
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={modoHub === 'temas'}
                    onClick={() => setModoHub('temas')}
                    className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      modoHub === 'temas'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Explorar por tema
                  </button>
                </div>
              </div>
            </div>

            {modoHub === 'cursos' ? (
              <section className="space-y-4">
                <div className="text-xs font-semibold text-slate-500 border-b border-slate-200 pb-2">
                  Selecciona tu curso o itinerario (RD 157/2022 y RD 217/2022 — LOMLOE)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {CURSOS_META.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => irAPaginaCurso(c.id)}
                      className={`text-left p-6 rounded-xl border transition-colors flex flex-col justify-between gap-4 cursor-pointer ${
                        c.diagnostico
                          ? 'bg-blue-50/50 border-blue-200 hover:border-blue-700'
                          : 'bg-white border-slate-200 hover:border-slate-900'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="text-xs text-slate-500">
                          {c.etapa} · {c.normativa}
                        </div>
                        <h2 className="text-xl font-semibold text-slate-900">
                          {c.nombre}
                        </h2>
                        <p className="text-xs font-medium text-slate-700">
                          {c.subtitulo}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {c.objetivo}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        Ver temas de {c.corto}
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <section className="space-y-4">
                <div className="text-xs font-semibold text-slate-500 border-b border-slate-200 pb-2">
                  Selecciona un bloque temático (después podrás cambiar de curso libremente)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {MODULOS_MATEMATICAS.map((mod) => {
                    const activo = mod.estado === 'activo' && idsModulosOperativos.has(mod.id);
                    return (
                      <article
                        key={mod.id}
                        className={`p-6 rounded-xl border flex flex-col justify-between ${
                          activo
                            ? 'bg-white border-slate-300'
                            : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="text-xs text-slate-500">
                            {mod.resumenCursos} · {activo ? 'Disponible' : 'Próximamente'}
                          </div>
                          <h2 className="text-lg font-semibold text-slate-900">
                            {mod.titulo}
                          </h2>
                          <p className="text-sm text-slate-600 leading-relaxed">
                            {mod.descripcion}
                          </p>
                        </div>
                        <div className="pt-5 mt-5 border-t border-slate-100">
                          {activo ? (
                            <div className="space-y-3">
                                <button
                                  type="button"
                                  onClick={() => irALab(curso, 'tema', mod.id)}
                                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-slate-600 cursor-pointer"
                                >
                                  Abrir {mod.titulo.toLowerCase()}
                                  <ArrowRight className="w-4 h-4" />
                                </button>
                                <div className="flex flex-wrap gap-1.5">
                                  {CURSOS_META.map((c) => (
                                    <button
                                      key={c.id}
                                      type="button"
                                      onClick={() => irALab(c.id, 'tema', mod.id)}
                                      className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-900 hover:text-white rounded transition-colors cursor-pointer"
                                    >
                                    {c.corto}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500">
                              En preparación
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ================= NIVEL 2B: PÁGINA PREVIA POR CURSO ================= */}
        {vista === 'curso' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={() => setVista('portada')}
                  className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Aula
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => {
                    setModoHub('cursos');
                    setVista('matematicas');
                  }}
                  className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Matemáticas
                </button>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-900">{cursoMeta.nombre}</span>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="max-w-3xl space-y-1.5">
                  <p className="text-xs font-medium text-slate-500">
                    {cursoMeta.etapa} · {cursoMeta.normativa} · {cursoMeta.competencias.join(' · ')}
                  </p>
                  <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
                    Matemáticas · {cursoMeta.nombre}
                  </h1>
                  <p className="text-sm md:text-base text-slate-600">
                    {cursoMeta.objetivo}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1 p-1 bg-slate-200/80 rounded-lg self-start">
                  {CURSOS_META.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => cambiarCurso(c.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        c.id === curso
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {c.corto}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Temas disponibles dentro de este curso */}
            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
                Temas y recursos de {cursoMeta.nombre}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {temasDelCurso.map((mod) => {
                  const activo = mod.estado === 'activo' && idsModulosOperativos.has(mod.id);
                  return (
                    <article
                      key={mod.id}
                      className={`p-5 rounded-xl border flex flex-col justify-between ${
                        activo
                          ? 'bg-white border-slate-300 hover:border-slate-900'
                          : 'bg-slate-50/80 border-slate-200'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="text-xs text-slate-500">
                          {activo ? `${OBJETIVOS_POR_CURSO[curso]} ejercicios disponibles` : 'Próximamente'}
                        </div>
                        <h3 className="text-lg font-semibold text-slate-900">
                          {mod.titulo}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {mod.descripcion}
                        </p>
                      </div>
                      <div className="pt-4 mt-4 border-t border-slate-100">
                        {activo ? (
                          <button
                            type="button"
                            onClick={() => irALab(curso, 'curso', mod.id)}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-slate-600 cursor-pointer"
                          >
                            Entrar a practicar
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            En preparación para este curso
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Saberes básicos vs Barreras claras */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="text-base font-semibold text-emerald-900">
                  ✓ Qué se trabaja en {cursoMeta.nombre}
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc list-inside">
                  {cursoMeta.saberes.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-red-50/50 border border-red-200 rounded-xl p-6 space-y-3">
                <h3 className="text-base font-semibold text-red-900">
                  ✗ Qué NO entra todavía en {cursoMeta.nombre}
                </h3>
                <ul className="space-y-2 text-sm text-red-950 list-disc list-inside">
                  {cursoMeta.barreras.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Enlaces rápidos a curso previo/siguiente */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              {puente.previoCurso ? (
                <button
                  type="button"
                  onClick={() => irAPaginaCurso(puente.previoCurso!)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  ← Ir a {CURSOS_META.find((c) => c.id === puente.previoCurso)?.nombre}
                </button>
              ) : (
                <span />
              )}
              {puente.siguienteCurso && (
                <button
                  type="button"
                  onClick={() => irAPaginaCurso(puente.siguienteCurso!)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Avanzar a {CURSOS_META.find((c) => c.id === puente.siguienteCurso)?.nombre} →
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================= NIVEL 3: LABORATORIO DE OPERACIONES COMBINADAS ================= */}
        {vista === 'operaciones' && (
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
                  onClick={() => setVista('portada')}
                  className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Aula
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => setVista('matematicas')}
                  className="hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Matemáticas
                </button>
                <span aria-hidden="true">/</span>
                {origenLab === 'curso' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setVista('curso')}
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
                      onClick={() => setVista('curso')}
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
                      onClick={() => cambiarCurso(c.id)}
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
                        setVista('progreso');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Volver al mapa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setVista('progreso')}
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
                          onClick={() => cambiarCurso(puente.previoCurso!)}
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
                          onClick={() => cambiarCurso(puente.siguienteCurso!)}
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
                {ejercicioActual ? (
                  <StepPlayer
                    ejercicio={ejercicioActual}
                    onPrevEjercicio={() => setEjercicioIdx((i) => Math.max(0, i - 1))}
                    onNextEjercicio={() =>
                      setEjercicioIdx((i) => Math.min(bancoFiltrado.length - 1, i + 1))
                    }
                    onEvaluarActividad={handleEvaluarActividad}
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
                    Ajusta la búsqueda o el nivel para seleccionar un ejercicio.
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
        )}

        {/* ================= MI PROGRESO (ALUMNADO) ================= */}
        {vista === 'progreso' && (
          <HeatmapPanel
            sesion={sesion}
            onResetSesion={handleResetSesion}
            onIrACurso={(c) => irALab(c, 'tema')}
            progresoV3={progresoV3}
            storageError={storageError}
            rawPreservado={rawPreservado}
            onCrearRonda={handleCrearRonda}
            onSeleccionarRonda={handleSeleccionarRonda}
            onRestaurarProgreso={handleRestaurarProgreso}
            celdaSeleccionada={celdaMapaSeleccionada}
            onCambiarCeldaSeleccionada={setCeldaMapaSeleccionada}
            onAbrirEjercicio={abrirEjercicioDesdeMapa}
            modulo={moduloActivoDef?.descriptor}
            idsBanco={idsBancoActivo}
            resolverResumenActividad={resolverResumenActividadActivo}
          />
        )}

        {/* ================= PRIVACIDAD (FAMILIAS Y CENTRO) ================= */}
        {vista === 'privacidad' && (
          <section className="max-w-3xl space-y-6">
            <button
              type="button"
              onClick={() => setVista('portada')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
            >
              ← Volver a la portada
            </button>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Información para familias y uso en el aula
            </h1>
            <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5 text-sm text-slate-700 leading-relaxed">
              <div>
                <h2 className="text-base font-semibold text-slate-900 mb-1">
                  Sin cuentas ni datos personales
                </h2>
                <p>
                  El portal no pide nombre, correo electrónico, fecha de nacimiento ni ningún otro dato identificativo al alumnado. Tampoco incorpora publicidad ni herramientas propias de analítica o seguimiento.
                </p>
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 mb-1">
                  Progreso guardado en este dispositivo
                </h2>
                <p>
                  Las autoevaluaciones de «Mi progreso» se almacenan en el propio navegador (<code className="font-mono text-xs">localStorage</code>) para que cada alumno pueda ver en qué conviene reforzar. No se sincronizan con ningún servidor y pueden borrarse en cualquier momento con el botón «Reiniciar progreso».
                </p>
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 mb-1">
                  Trabajo en papel y corrección paso a paso
                </h2>
                <p>
                  Las actividades están pensadas para resolverse en papel y contrastarse paso a paso en la pantalla. La web no solicita fotografías del cuaderno ni utiliza corrección automática mediante servicios externos de inteligencia artificial.
                </p>
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 mb-1">
                  Alojamiento y tipografía
                </h2>
                <p>
                  Este sitio se publica como página estática en GitHub Pages y carga sus tipografías desde Google Fonts. Como en cualquier web que utiliza estos servicios, el navegador realiza conexiones estándar para descargar la página y las fuentes tipográficas.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* ================= ACCESO DOCENTE PROTEGIDO ================= */}
        {vista === 'docente' && (
          <TeacherPanel
            scriptPythonContent={auditScriptRaw}
            onVolver={() => setVista('portada')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="text-slate-500">
            Sergio Somalo · Recursos Educativos
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setVista('privacidad');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              Privacidad
            </button>
            <button
              type="button"
              onClick={() => {
                setVista('docente');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              Acceso docente
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
