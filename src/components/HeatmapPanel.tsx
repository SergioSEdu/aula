import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, ArrowRight, Check, Clock, Download, RotateCcw, Upload, X } from 'lucide-react';
import {
  MODULO_OPERACIONES_COMBINADAS,
  obtenerCategoriaMetaModulo,
  obtenerCursoMetaModulo,
  type DescriptorModulo,
} from '../config/modulos';
import type {
  CategoriaErrorId,
  CursoESO,
  DetalleCeldaMapaCalor,
  DiagnosticoEjercicioCelda,
  MatrizProgresoGenerica,
  ProgresoLocalV3,
  ResultadoImportacionProgreso,
  ResumenCeldaMapaCalor,
  SesionMapaCalor,
} from '../types/contract';
import {
  calcularRecomendacion,
  descargarJSON,
  intentarDescargarJSON,
  intentarDescargarTexto,
} from '../utils/heatmapStorage';
import {
  analizarArchivoImportacionProgreso,
  calcularMatrizActualRonda,
  calcularMatrizDiagnosticoRonda,
  calcularMetricasRonda,
  exportarProgresoJSON,
  obtenerRondaActiva,
  tieneDatosProgreso,
  tieneEvaluacionesProgreso,
} from '../utils/progressStorage';
import {
  ProgressImportPanel,
  type EstadoPanelImportacion,
} from './ProgressImportPanel';
import { RoundsPanel } from './RoundsPanel';

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

export interface SeleccionCeldaMapaCalor {
  curso: CursoESO;
  categoria: CategoriaErrorId;
}

export interface ResumenActividadMapaCalor {
  id: string;
  bloque: string;
  texto: string;
}

interface HeatmapPanelProps {
  sesion: SesionMapaCalor;
  onResetSesion: () => void;
  onIrACurso: (curso: CursoESO) => void;
  progresoV3?: ProgresoLocalV3;
  storageError?: string | null;
  rawPreservado?: string;
  onCrearRonda?: (nombre: string) => void;
  onSeleccionarRonda?: (rondaId: string) => void;
  /** Delega la importación/restauración en el controlador del módulo activo y su adaptador. */
  onImportarProgreso?: (
    contenidoJSON: string,
    opciones: {
      modo: 'combinar' | 'sustituir';
      autorizado?: boolean;
      idsBancoActual?: Iterable<string>;
      persistir?: boolean;
    }
  ) => ResultadoImportacionProgreso;
  /** @deprecated Conservado como prop opcional retrocompatible; no realiza escrituras directas. */
  onRestaurarProgreso?: (progreso: ProgresoLocalV3) => void;
  celdaSeleccionada?: SeleccionCeldaMapaCalor | null;
  onCambiarCeldaSeleccionada?: (seleccion: SeleccionCeldaMapaCalor | null) => void;
  onAbrirEjercicio?: (ejercicioId: string, curso: CursoESO) => void;
  modulo?: DescriptorModulo;
  /** IDs del banco activo inyectados desde la capa de composición/módulo (opcional). */
  idsBanco?: readonly string[];
  /** Proveedor opcional de resumen de actividad para las tarjetas de detalle de celda. */
  resolverResumenActividad?: (
    actividadId: string,
    cursoId: string
  ) => ResumenActividadMapaCalor | undefined;
}

function intensidadCelda(aciertos: number, fallos: number): string {
  const total = aciertos + fallos;
  if (total === 0) return 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300';
  if (fallos === 0) return 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:border-emerald-400';
  const tasaFallo = fallos / total;
  if (tasaFallo >= 0.6) return 'bg-red-100 text-red-950 border-red-300 hover:border-red-400';
  if (tasaFallo >= 0.3) return 'bg-amber-100 text-amber-950 border-amber-300 hover:border-amber-400';
  return 'bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-400';
}

function formatearPasos(pasos: number[]): string {
  if (pasos.length === 0) return '';
  if (pasos.length === 1) return `Paso ${pasos[0]}`;
  return `Pasos ${pasos.join(', ')}`;
}

interface TarjetaEjercicioDiagnosticoProps {
  item: DiagnosticoEjercicioCelda;
  ejercicio?: ResumenActividadMapaCalor;
  variante: 'correcto' | 'incorrecto' | 'en_curso' | 'historico';
  onAbrirEjercicio?: (ejercicioId: string, curso: CursoESO) => void;
}

function TarjetaEjercicioDiagnostico({
  item,
  ejercicio,
  variante,
  onAbrirEjercicio,
}: TarjetaEjercicioDiagnosticoProps) {
  const estiloBorde =
    variante === 'correcto'
      ? 'border-emerald-200 bg-white hover:border-emerald-500'
      : variante === 'incorrecto'
      ? 'border-red-200 bg-white hover:border-red-500'
      : variante === 'en_curso'
      ? 'border-blue-200 bg-white hover:border-blue-500'
      : 'border-slate-200 bg-slate-50/70 hover:border-slate-400';

  const puedeAbrir = Boolean(ejercicio && onAbrirEjercicio);
  const metaPasos = formatearPasos(item.pasosEnCategoria);

  const contenido = (
    <div className="space-y-1.5 text-left w-full">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
          {item.ejercicioId}
        </span>
        {puedeAbrir ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 shrink-0">
            Abrir
            <ArrowRight className="w-3 h-3" />
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 shrink-0">
            {ejercicio ? 'Solo lectura' : 'No disponible'}
          </span>
        )}
      </div>

      {ejercicio ? (
        <>
          <div className="text-xs font-medium text-slate-800 truncate">{ejercicio.bloque}</div>
          <div className="math-fallback text-xs text-slate-600 truncate">
            {ejercicio.texto}
          </div>
        </>
      ) : (
        <div className="text-xs text-slate-500">
          Este ejercicio ya no se encuentra en el banco actual. Su registro histórico se conserva.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums pt-0.5">
        {metaPasos && <span>{metaPasos}</span>}
        {variante === 'en_curso' &&
          item.pasosEvaluadosResolucion !== undefined &&
          item.pasosEsperadosResolucion !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-blue-800 font-medium">
                {item.pasosEvaluadosResolucion}/{item.pasosEsperadosResolucion} pasos evaluados
              </span>
            </>
          )}
        {variante !== 'en_curso' && item.pasosEnCategoria.length > 1 && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {item.pasosCorrectosCategoria}✓ / {item.pasosIncorrectosCategoria}✗
            </span>
          </>
        )}
        {item.tuvoFalloCorregido && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-emerald-800">Fallo previo corregido</span>
          </>
        )}
        {variante === 'historico' && (
          <>
            <span aria-hidden="true">·</span>
            <span
              className={
                item.estado === 'correcto'
                  ? 'font-medium text-emerald-800'
                  : 'font-medium text-red-800'
              }
            >
              {item.origen === 'shim_legado' ? 'Registro sin resolución' : 'Último paso v2'}:{' '}
              {item.estado === 'correcto' ? 'acierto' : 'fallo'}
            </span>
          </>
        )}
      </div>
      {variante === 'historico' && item.tieneResolucionV3EnOtraCategoria && (
        <div className="text-[11px] text-slate-500">
          Tiene intento v3 parcial en otra categoría; dato histórico conservado.
        </div>
      )}
    </div>
  );

  if (puedeAbrir && onAbrirEjercicio) {
    return (
      <button
        type="button"
        onClick={() => onAbrirEjercicio(item.ejercicioId, item.curso)}
        className={`w-full p-3 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${estiloBorde}`}
        aria-label={`Abrir ejercicio ${item.ejercicioId}${ejercicio ? ` (${ejercicio.bloque})` : ''}`}
      >
        {contenido}
      </button>
    );
  }

  return <div className={`w-full p-3 rounded-lg border ${estiloBorde}`}>{contenido}</div>;
}

export function HeatmapPanel({
  sesion,
  onResetSesion,
  onIrACurso,
  progresoV3,
  storageError,
  rawPreservado,
  onCrearRonda,
  onSeleccionarRonda,
  onImportarProgreso,
  onRestaurarProgreso,
  celdaSeleccionada,
  onCambiarCeldaSeleccionada,
  onAbrirEjercicio,
  modulo,
  idsBanco: idsBancoProp,
  resolverResumenActividad,
}: HeatmapPanelProps) {
  const moduloActivo = modulo ?? MODULO_OPERACIONES_COMBINADAS;
  const [confirmandoReset, setConfirmandoReset] = useState(false);
  const [seleccionInterna, setSeleccionInterna] = useState<{ curso: string; categoria: string } | null>(
    null
  );
  const [estadoImportacion, setEstadoImportacion] = useState<EstadoPanelImportacion>({
    fase: 'inactivo',
  });
  const [rawPreservadoDescargado, setRawPreservadoDescargado] = useState(false);
  const [errorRawPreservado, setErrorRawPreservado] = useState<string | null>(null);
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);
  const inputArchivoRef = useRef<HTMLInputElement | null>(null);

  const esControlada = onCambiarCeldaSeleccionada !== undefined;
  const seleccionActual: { curso: string; categoria: string } | null = esControlada
    ? (celdaSeleccionada ?? null)
    : seleccionInterna;

  const establecerSeleccion = (siguiente: { curso: string; categoria: string } | null) => {
    if (onCambiarCeldaSeleccionada) {
      onCambiarCeldaSeleccionada(siguiente as SeleccionCeldaMapaCalor | null);
    } else {
      setSeleccionInterna(siguiente);
    }
  };

  const toggleCelda = (curso: string, categoria: string) => {
    if (
      seleccionActual &&
      seleccionActual.curso === curso &&
      seleccionActual.categoria === categoria
    ) {
      establecerSeleccion(null);
    } else {
      establecerSeleccion({ curso, categoria });
    }
  };

  const rondaActiva = useMemo(
    () => (progresoV3 ? obtenerRondaActiva(progresoV3) : null),
    [progresoV3]
  );

  // Matriz de diagnóstico de la ronda activa (coherencia total entre celdas y detalle).
  const matrizDiagnostico = useMemo(
    () =>
      progresoV3 && rondaActiva
        ? calcularMatrizDiagnosticoRonda(progresoV3, rondaActiva.id, { modulo: moduloActivo })
        : null,
    [progresoV3, rondaActiva, moduloActivo]
  );

  const metricasActiva = useMemo(
    () =>
      progresoV3 && rondaActiva
        ? calcularMetricasRonda(progresoV3, rondaActiva.id, { modulo: moduloActivo })
        : null,
    [progresoV3, rondaActiva, moduloActivo]
  );

  // Estado actual de los pasos en la ronda activa (última evaluación válida por paso).
  const actualRonda = useMemo(
    () =>
      progresoV3 && rondaActiva
        ? calcularMatrizActualRonda(progresoV3, rondaActiva.id, { modulo: moduloActivo })
        : null,
    [progresoV3, rondaActiva, moduloActivo]
  );

  const sesionActual = useMemo<SesionMapaCalor>(() => {
    if (!actualRonda || !progresoV3) return sesion;
    return {
      version: '2.0.0',
      actualizado_en: progresoV3.actualizado_en,
      total_respuestas: actualRonda.total_pasos,
      total_aciertos: actualRonda.total_aciertos,
      matriz: actualRonda.matriz,
      ultimos_registros: sesion.ultimos_registros,
    };
  }, [actualRonda, progresoV3, sesion]);

  const recomendacion = useMemo(
    () =>
      calcularRecomendacion(sesionActual, {
        modoActual: Boolean(actualRonda),
        nombreRonda: rondaActiva?.nombre,
        modulo: moduloActivo,
      }),
    [sesionActual, actualRonda, rondaActiva, moduloActivo]
  );
  const porcentajeGlobal = actualRonda
    ? actualRonda.porcentaje
    : sesion.total_respuestas > 0
    ? Math.round((sesion.total_aciertos / sesion.total_respuestas) * 100)
    : null;
  const totalPasosActuales = actualRonda ? actualRonda.total_pasos : sesion.total_respuestas;
  const totalAciertosActuales = actualRonda
    ? actualRonda.total_aciertos
    : sesion.total_aciertos;
  const totalFallosActuales = actualRonda
    ? actualRonda.total_fallos
    : sesion.total_respuestas - sesion.total_aciertos;

  const obtenerResumenEjercicio = (
    item: DiagnosticoEjercicioCelda
  ): ResumenActividadMapaCalor | undefined => {
    if (!resolverResumenActividad) return undefined;
    return resolverResumenActividad(item.ejercicioId, item.curso);
  };

  const matrizDiagnosticoGenerica = matrizDiagnostico as unknown as Record<
    string,
    Record<string, ResumenCeldaMapaCalor>
  > | null;

  const detalleSeleccionado: DetalleCeldaMapaCalor | null =
    seleccionActual && matrizDiagnosticoGenerica
      ? matrizDiagnosticoGenerica[seleccionActual.categoria]?.[seleccionActual.curso]?.detalle ??
        null
      : null;

  const cursoSeleccionadoMeta = seleccionActual
    ? obtenerCursoMetaModulo(moduloActivo, seleccionActual.curso)
    : null;
  const categoriaSeleccionadaMeta = seleccionActual
    ? obtenerCategoriaMetaModulo(moduloActivo, seleccionActual.categoria)
    : null;

  const idsBanco = useMemo(
    () => (idsBancoProp && idsBancoProp.length > 0 ? idsBancoProp : undefined),
    [idsBancoProp]
  );
  const hayProgresoActual = useMemo(
    () => (progresoV3 ? tieneDatosProgreso(progresoV3) : false),
    [progresoV3]
  );
  const soloRondasVacias = useMemo(
    () => hayProgresoActual && !(progresoV3 ? tieneEvaluacionesProgreso(progresoV3) : false),
    [hayProgresoActual, progresoV3]
  );
  const tieneRawPreservado = rawPreservado !== undefined;
  const restauracionDisponible = Boolean(
    progresoV3 && (onImportarProgreso || onRestaurarProgreso)
  );

  const exportarProgresoActual = () => {
    setErrorExportacion(null);
    if (progresoV3) {
      const payload = exportarProgresoJSON(progresoV3, {
        idsBanco,
        modulo: moduloActivo,
      });
      const res = intentarDescargarJSON('aula-progreso-local.json', payload);
      if (!res.ok) {
        setErrorExportacion(res.error ?? 'No se pudo generar la descarga del progreso.');
      }
      return;
    }
    descargarJSON('mi-progreso-anonimo.json', {
      tipo: 'resumen_sesion_anonimo',
      privacidad: 'sin_registro_ni_datos_identificativos',
      exportado_en: new Date().toISOString(),
      porcentaje_acierto_global: porcentajeGlobal,
      recomendacion,
      sesion,
    });
  };

  const resetearInputArchivo = () => {
    if (inputArchivoRef.current) {
      inputArchivoRef.current.value = '';
    }
  };

  const handleSeleccionarArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    resetearInputArchivo();
    if (!file || !progresoV3) return;

    if (file.size > MAX_IMPORT_BYTES) {
      setEstadoImportacion({
        fase: 'error_archivo',
        nombreArchivo: file.name,
        errorOperacion: 'El archivo supera el tamaño máximo admitido (25 MB).',
      });
      return;
    }

    let contenido = '';
    try {
      contenido = await file.text();
    } catch {
      setEstadoImportacion({
        fase: 'error_archivo',
        nombreArchivo: file.name,
        errorOperacion: 'No se pudo leer el contenido del archivo seleccionado.',
      });
      return;
    }

    const analisis = analizarArchivoImportacionProgreso(contenido, progresoV3, {
      idsBancoActual: idsBanco,
      nombreArchivo: file.name,
      modulo: moduloActivo,
    });

    if (!analisis.ok || !analisis.vistaPrevia) {
      setEstadoImportacion({
        fase: 'error_archivo',
        nombreArchivo: file.name,
        analisis,
      });
      return;
    }

    setRawPreservadoDescargado(false);
    setErrorRawPreservado(null);
    setEstadoImportacion({
      fase: 'vista_previa',
      nombreArchivo: file.name,
      contenidoJSON: contenido,
      analisis,
      confirmadoSustituir: false,
      copiaDescargada: false,
      errorCopia: null,
      errorOperacion: null,
    });
  };

  const handleDescargarCopiaSeguridad = () => {
    if (!progresoV3) return;
    let payload: unknown;
    try {
      payload = exportarProgresoJSON(progresoV3, {
        idsBanco,
        modulo: moduloActivo,
      });
    } catch (err) {
      setEstadoImportacion((prev) => ({
        ...prev,
        copiaDescargada: false,
        errorCopia:
          err instanceof Error
            ? err.message
            : 'No se pudo preparar la copia de seguridad del progreso actual.',
      }));
      return;
    }
    const res = intentarDescargarJSON('copia-seguridad-progreso-aula.json', payload);
    if (!res.ok) {
      setEstadoImportacion((prev) => ({
        ...prev,
        copiaDescargada: false,
        errorCopia: res.error ?? 'No se pudo descargar la copia de seguridad.',
      }));
      return;
    }
    setEstadoImportacion((prev) => ({
      ...prev,
      copiaDescargada: true,
      errorCopia: null,
    }));
  };

  const handleDescargarRawPreservado = () => {
    if (rawPreservado === undefined) return;
    const res = intentarDescargarTexto('progreso-local-danado-sin-procesar.txt', rawPreservado);
    if (!res.ok) {
      setRawPreservadoDescargado(false);
      setErrorRawPreservado(res.error ?? 'No se pudieron descargar los datos sin procesar.');
      return;
    }
    setRawPreservadoDescargado(true);
    setErrorRawPreservado(null);
  };

  const handleConfirmarRestauracion = () => {
    if (!progresoV3 || !estadoImportacion.contenidoJSON) return;
    if (estadoImportacion.errorCopia) return;
    if ((hayProgresoActual || tieneRawPreservado) && !estadoImportacion.confirmadoSustituir) return;

    if (!onImportarProgreso) {
      setEstadoImportacion((prev) => ({
        ...prev,
        errorOperacion:
          'No hay un controlador de persistencia conectado para restaurar el progreso de este módulo.',
      }));
      return;
    }

    const resultado = onImportarProgreso(estadoImportacion.contenidoJSON, {
      modo: 'sustituir',
      autorizado: true,
      idsBancoActual: idsBanco,
      persistir: true,
    });

    if (!resultado.ok || !resultado.progreso) {
      setEstadoImportacion((prev) => ({
        ...prev,
        errorOperacion:
          resultado.mensaje || 'No se pudo completar la restauración del progreso.',
      }));
      return;
    }

    setRawPreservadoDescargado(false);
    setErrorRawPreservado(null);
    const vp = estadoImportacion.analisis?.vistaPrevia;
    setEstadoImportacion({
      fase: 'exito',
      mensajeExito: vp
        ? `Se han restaurado ${vp.totalRondas} ${
            vp.totalRondas === 1 ? 'ronda' : 'rondas'
          } y ${vp.totalEvaluacionesTotal} ${
            vp.totalEvaluacionesTotal === 1 ? 'evaluación' : 'evaluaciones'
          } desde «${vp.nombreArchivo}».`
        : 'Progreso restaurado correctamente.',
    });
  };

  const renderContenidoCelda = (
    catId: string,
    cursoId: string,
    resumen: ResumenCeldaMapaCalor | null
  ) => {
    if (resumen) {
      const completados = resumen.correctos + resumen.incorrectos;
      if (completados > 0) {
        return {
          clase: intensidadCelda(resumen.correctos, resumen.incorrectos),
          etiquetaEstado: `${resumen.porcentaje_completados_v3} %, ${resumen.correctos} correctos, ${resumen.incorrectos} incorrectos${
            resumen.en_curso > 0 ? `, ${resumen.en_curso} en curso` : ''
          }`,
          nodo: (
            <>
              <div className="font-semibold">{resumen.porcentaje_completados_v3} %</div>
              <div className="opacity-85 mt-0.5">
                {resumen.correctos}✓ / {resumen.incorrectos}✗
              </div>
              {resumen.en_curso > 0 && (
                <div className="text-[10px] opacity-75 mt-0.5">{resumen.en_curso} en curso</div>
              )}
            </>
          ),
        };
      }
      if (resumen.en_curso > 0) {
        return {
          clase: 'bg-blue-50 text-blue-900 border-blue-200 hover:border-blue-400',
          etiquetaEstado: `${resumen.en_curso} ${
            resumen.en_curso === 1 ? 'ejercicio en curso' : 'ejercicios en curso'
          }`,
          nodo: (
            <>
              <div className="font-semibold">En curso</div>
              <div className="opacity-85 mt-0.5">
                {resumen.en_curso} {resumen.en_curso === 1 ? 'ej.' : 'ejs.'}
              </div>
            </>
          ),
        };
      }
      if (resumen.solo_historico) {
        const legTotal = resumen.legado_aciertos + resumen.legado_fallos;
        const todosHist = [
          ...resumen.detalle.historicos_v2,
          ...resumen.detalle.registros_shim_legado,
        ];
        const ac =
          legTotal > 0
            ? resumen.legado_aciertos
            : todosHist.filter((h) => h.estado === 'correcto').length;
        const fa =
          legTotal > 0
            ? resumen.legado_fallos
            : todosHist.filter((h) => h.estado === 'incorrecto').length;
        const tot = ac + fa;
        const pct = tot > 0 ? Math.round((ac / tot) * 100) : null;
        const soloShim =
          resumen.detalle.historicos_v2.length === 0 &&
          !resumen.detalle.legado_agregado?.tiene_sin_detalle &&
          resumen.detalle.registros_shim_legado.length > 0;
        const etiquetaCorta = soloShim ? 'sin res.' : 'hist. v2';
        const etiquetaAria = soloShim
          ? `Solo registros sin resolución: ${pct ?? 0} %, ${ac} aciertos, ${fa} fallos`
          : `Solo histórico v2: ${pct ?? 0} %, ${ac} aciertos, ${fa} fallos${
              resumen.detalle.registros_shim_legado.length > 0
                ? ' (incluye registros sin resolución)'
                : ''
            }`;
        return {
          clase: intensidadCelda(ac, fa),
          etiquetaEstado: etiquetaAria,
          nodo: (
            <>
              <div className="font-semibold">{pct === null ? '—' : `${pct} %`}</div>
              <div className="opacity-80 mt-0.5">
                {ac}✓ / {fa}✗
              </div>
              <div className="text-[10px] opacity-70 mt-0.5">{etiquetaCorta}</div>
            </>
          ),
        };
      }
      return {
        clase: intensidadCelda(0, 0),
        etiquetaEstado: 'Sin ejercicios registrados en esta ronda',
        nodo: <span>—</span>,
      };
    }

    // Modo compatible sin progresoV3.
    const matrizGenerica = sesion.matriz as unknown as MatrizProgresoGenerica;
    const cell = matrizGenerica[catId]?.[cursoId] ?? { aciertos: 0, fallos: 0 };
    const total = cell.aciertos + cell.fallos;
    const pct = total > 0 ? Math.round((cell.aciertos / total) * 100) : null;
    return {
      clase: intensidadCelda(cell.aciertos, cell.fallos),
      etiquetaEstado:
        total === 0
          ? 'Sin actividad'
          : `${pct} %, ${cell.aciertos} aciertos, ${cell.fallos} fallos`,
      nodo:
        total === 0 ? (
          <span>—</span>
        ) : (
          <>
            <div className="font-semibold">{pct} %</div>
            <div className="opacity-80 mt-0.5">
              {cell.aciertos}✓ / {cell.fallos}✗
            </div>
          </>
        ),
    };
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Tu progreso se guarda en este dispositivo
            {rondaActiva && (
              <>
                {' '}
                · Ronda activa: <strong className="text-slate-800">{rondaActiva.nombre}</strong>
              </>
            )}
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight">
            Mi progreso y mapa de calor
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Pulsa cualquier casilla para consultar los ejercicios de ese curso y categoría en la ronda activa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarProgresoActual}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {progresoV3 ? 'Descargar mi progreso' : 'Descargar mi resumen'}
          </button>

          {restauracionDisponible && (
            <>
              <input
                ref={inputArchivoRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSeleccionarArchivo}
                className="sr-only"
                aria-label="Seleccionar archivo JSON de progreso para importar"
              />
              <button
                type="button"
                onClick={() => inputArchivoRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importar progreso
              </button>
            </>
          )}

          {!confirmandoReset ? (
            <button
              type="button"
              onClick={() => setConfirmandoReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar progreso
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetSesion();
                  setEstadoImportacion({ fase: 'inactivo' });
                  setConfirmandoReset(false);
                }}
                className="px-3 py-2 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoReset(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {errorExportacion && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-lg bg-red-50 border border-red-200 text-xs text-red-950"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
          <div>
            <span className="font-semibold">Error al descargar: </span>
            <span>{errorExportacion}</span>
          </div>
        </div>
      )}

      {storageError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div>
            <span className="font-semibold">Aviso de almacenamiento local: </span>
            <span>{storageError}</span>
          </div>
        </div>
      )}

      {restauracionDisponible && (
        <ProgressImportPanel
          estado={estadoImportacion}
          tieneProgresoActual={hayProgresoActual}
          soloRondasVacias={soloRondasVacias}
          tieneRawPreservado={tieneRawPreservado}
          onDescargarCopiaSeguridad={handleDescargarCopiaSeguridad}
          onDescargarRawPreservado={handleDescargarRawPreservado}
          rawPreservadoDescargado={rawPreservadoDescargado}
          errorRawPreservado={errorRawPreservado}
          onToggleConfirmacion={(confirmado) =>
            setEstadoImportacion((prev) => ({ ...prev, confirmadoSustituir: confirmado }))
          }
          onConfirmarRestauracion={handleConfirmarRestauracion}
          onCancelar={() => {
            setRawPreservadoDescargado(false);
            setErrorRawPreservado(null);
            setEstadoImportacion({ fase: 'inactivo' });
          }}
        />
      )}

      {/* PRIMER BLOQUE: Mapa de calor interactivo protagonista */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 min-w-[200px]">Tipo de error</th>
                {moduloActivo.cursos.map((c) => (
                  <th key={c.id} className="py-3 px-3 text-center whitespace-nowrap">
                    {c.corto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {moduloActivo.categorias.map((cat) => (
                <tr key={cat.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{cat.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{cat.descripcion}</div>
                  </td>
                  {moduloActivo.cursos.map((curso) => {
                    const resumen = matrizDiagnosticoGenerica
                      ? matrizDiagnosticoGenerica[cat.id]?.[curso.id] ?? null
                      : null;
                    const celda = renderContenidoCelda(cat.id, curso.id, resumen);
                    const seleccionada =
                      seleccionActual !== null &&
                      seleccionActual.curso === curso.id &&
                      seleccionActual.categoria === cat.id;
                    return (
                      <td key={curso.id} className="py-2.5 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleCelda(curso.id, cat.id)}
                          aria-pressed={seleccionada}
                          aria-controls={seleccionada ? 'detalle-casilla-mapa' : undefined}
                          aria-label={`${cat.label}, ${curso.nombre}: ${celda.etiquetaEstado}`}
                          className={`w-full px-2 py-2 rounded-md border text-xs tabular-nums transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                            celda.clase
                          } ${
                            seleccionada
                              ? 'ring-2 ring-slate-900 ring-offset-1 shadow-sm'
                              : ''
                          }`}
                        >
                          {celda.nodo}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* DETALLE INMEDIATO DE LA CASILLA SELECCIONADA */}
      {seleccionActual && cursoSeleccionadoMeta && categoriaSeleccionadaMeta && (
        <section
          id="detalle-casilla-mapa"
          role="region"
          aria-labelledby="titulo-detalle-casilla"
          className="bg-white border border-slate-300 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                Detalle de casilla seleccionada
                {rondaActiva && (
                  <>
                    {' '}
                    · Ronda: <span className="text-slate-800 font-semibold">{rondaActiva.nombre}</span>
                  </>
                )}
              </div>
              <h3
                id="titulo-detalle-casilla"
                className="text-base md:text-lg font-semibold text-slate-900"
              >
                {cursoSeleccionadoMeta.nombre} · {categoriaSeleccionadaMeta.label}
              </h3>
              {detalleSeleccionado && (
                <p className="text-xs text-slate-600 tabular-nums">
                  {detalleSeleccionado.correctos.length}{' '}
                  {detalleSeleccionado.correctos.length === 1 ? 'correcto' : 'correctos'} ·{' '}
                  {detalleSeleccionado.incorrectos.length}{' '}
                  {detalleSeleccionado.incorrectos.length === 1 ? 'incorrecto' : 'incorrectos'}
                  {detalleSeleccionado.en_curso.length > 0 &&
                    ` · ${detalleSeleccionado.en_curso.length} en curso`}
                  {detalleSeleccionado.historicos_v2.length > 0 &&
                    ` · ${detalleSeleccionado.historicos_v2.length} ${
                      detalleSeleccionado.historicos_v2.length === 1
                        ? 'registro histórico v2'
                        : 'registros históricos v2'
                    }`}
                  {detalleSeleccionado.registros_shim_legado.length > 0 &&
                    ` · ${detalleSeleccionado.registros_shim_legado.length} ${
                      detalleSeleccionado.registros_shim_legado.length === 1
                        ? 'registro sin resolución'
                        : 'registros sin resolución'
                    }`}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => establecerSeleccion(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              aria-label="Cerrar detalle de la casilla seleccionada"
            >
              <X className="w-3.5 h-3.5" />
              Cerrar
            </button>
          </div>

          <div className="p-5 space-y-5">
            {!detalleSeleccionado ? (
              <p className="text-sm text-slate-500">
                No hay información detallada por ejercicio disponible en este modo.
              </p>
            ) : detalleSeleccionado.total_ejercicios_v3 === 0 &&
              detalleSeleccionado.historicos_v2.length === 0 &&
              detalleSeleccionado.registros_shim_legado.length === 0 &&
              !detalleSeleccionado.legado_agregado ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  No hay ejercicios registrados en esta casilla para la ronda activa.
                </p>
                <p className="text-xs text-slate-500">
                  Cuando autoevalúes un paso de «{categoriaSeleccionadaMeta.label}» en{' '}
                  {cursoSeleccionadoMeta.nombre}, aparecerá aquí según su último resultado.
                </p>
                <button
                  type="button"
                  onClick={() => onIrACurso(seleccionActual.curso as CursoESO)}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 cursor-pointer"
                >
                  Ir a practicar {cursoSeleccionadoMeta.nombre}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                {detalleSeleccionado.total_ejercicios_v3 > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Columna izquierda: Correctos */}
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-emerald-200/80 pb-2">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          Correctos
                        </h4>
                        <span className="text-xs font-semibold text-emerald-900 tabular-nums">
                          {detalleSeleccionado.correctos.length}
                        </span>
                      </div>
                      {detalleSeleccionado.correctos.length === 0 ? (
                        <p className="text-xs text-emerald-900/70">
                          Sin ejercicios completados con todos sus pasos correctos en esta categoría.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {detalleSeleccionado.correctos.map((item) => (
                            <TarjetaEjercicioDiagnostico
                              key={item.ejercicioId}
                              item={item}
                              ejercicio={obtenerResumenEjercicio(item)}
                              variante="correcto"
                              onAbrirEjercicio={onAbrirEjercicio}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Columna derecha: Incorrectos */}
                    <div className="rounded-lg border border-red-200 bg-red-50/40 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-red-200/80 pb-2">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-950">
                          <X className="w-3.5 h-3.5 text-red-700" />
                          Incorrectos
                        </h4>
                        <span className="text-xs font-semibold text-red-900 tabular-nums">
                          {detalleSeleccionado.incorrectos.length}
                        </span>
                      </div>
                      {detalleSeleccionado.incorrectos.length === 0 ? (
                        <p className="text-xs text-red-900/70">
                          Sin ejercicios completados con fallos pendientes en esta categoría.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {detalleSeleccionado.incorrectos.map((item) => (
                            <TarjetaEjercicioDiagnostico
                              key={item.ejercicioId}
                              item={item}
                              ejercicio={obtenerResumenEjercicio(item)}
                              variante="incorrecto"
                              onAbrirEjercicio={onAbrirEjercicio}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Sección adicional: En curso (resoluciones incompletas con pasos en esta categoría) */}
                {detalleSeleccionado.en_curso.length > 0 && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-blue-200/80 pb-2">
                      <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                        <Clock className="w-3.5 h-3.5 text-blue-700" />
                        En curso
                      </h4>
                      <span className="text-xs font-semibold text-blue-900 tabular-nums">
                        {detalleSeleccionado.en_curso.length}
                      </span>
                    </div>
                    <p className="text-xs text-blue-900/80">
                      Estos ejercicios tienen pasos evaluados en esta categoría, pero su resolución aún no está completa.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {detalleSeleccionado.en_curso.map((item) => (
                        <TarjetaEjercicioDiagnostico
                          key={item.ejercicioId}
                          item={item}
                          ejercicio={obtenerResumenEjercicio(item)}
                          variante="en_curso"
                          onAbrirEjercicio={onAbrirEjercicio}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Sección separada para registros históricos migrados de v2 */}
                {detalleSeleccionado.historicos_v2.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <h4 className="text-xs font-semibold text-slate-800">
                        Registros históricos migrados de v2
                      </h4>
                      <span className="text-xs font-semibold text-slate-600 tabular-nums">
                        {detalleSeleccionado.historicos_v2.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Proceden de la versión anterior y no contienen información completa de resolución ni número de pasos esperado. Se muestran por separado y no se mezclan con los conteos de la ronda.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {detalleSeleccionado.historicos_v2.map((item) => (
                        <TarjetaEjercicioDiagnostico
                          key={item.ejercicioId}
                          item={item}
                          ejercicio={obtenerResumenEjercicio(item)}
                          variante="historico"
                          onAbrirEjercicio={onAbrirEjercicio}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Sección separada para registros sin resolución (modo compatible / shim_legado) */}
                {detalleSeleccionado.registros_shim_legado.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <h4 className="text-xs font-semibold text-slate-800">
                        Registros sin resolución (modo compatible)
                      </h4>
                      <span className="text-xs font-semibold text-slate-600 tabular-nums">
                        {detalleSeleccionado.registros_shim_legado.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Se guardaron sin una resolución asociada mediante la interfaz compatible. No proceden de una migración v2 ni se suman a los ejercicios de la ronda.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {detalleSeleccionado.registros_shim_legado.map((item) => (
                        <TarjetaEjercicioDiagnostico
                          key={`shim-${item.ejercicioId}`}
                          item={item}
                          ejercicio={obtenerResumenEjercicio(item)}
                          variante="historico"
                          onAbrirEjercicio={onAbrirEjercicio}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {detalleSeleccionado.legado_agregado &&
                  detalleSeleccionado.legado_agregado.tiene_sin_detalle && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 tabular-nums">
                      Esta casilla conserva además contadores agregados de la versión anterior (
                      {detalleSeleccionado.legado_agregado.aciertos} aciertos ·{' '}
                      {detalleSeleccionado.legado_agregado.fallos} fallos) sin detalle individual por ejercicio.
                    </div>
                  )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Resumen compacto bajo el mapa (basado en el estado actual de los pasos) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">
            {actualRonda ? 'Pasos autoevaluados (estado actual)' : 'Pasos autoevaluados'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {totalPasosActuales}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {metricasActiva &&
            (metricasActiva.evaluaciones_pasos !== totalPasosActuales ||
              metricasActiva.correcciones_pasos > 0 ||
              metricasActiva.legado_respuestas > 0 ||
              metricasActiva.shim_legado_count > 0) ? (
              <>
                Historial: {metricasActiva.evaluaciones_pasos}{' '}
                {metricasActiva.evaluaciones_pasos === 1 ? 'evaluación' : 'evaluaciones'}
                {metricasActiva.correcciones_pasos > 0 &&
                  ` · ${metricasActiva.correcciones_pasos} ${
                    metricasActiva.correcciones_pasos === 1 ? 'corrección' : 'correcciones'
                  }`}
                {metricasActiva.legado_respuestas > 0 &&
                  ` · ${metricasActiva.legado_respuestas} v2`}
                {metricasActiva.shim_legado_count > 0 &&
                  ` · ${metricasActiva.shim_legado_count} sin res.`}
              </>
            ) : (
              'Solo en este dispositivo'
            )}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">
            {actualRonda ? 'Porcentaje actual de acierto' : 'Porcentaje de acierto'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {porcentajeGlobal === null ? '—' : `${porcentajeGlobal} %`}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {totalAciertosActuales} aciertos · {totalFallosActuales}{' '}
            {actualRonda ? 'fallos actuales' : 'fallos'}
          </div>
          {metricasActiva &&
            metricasActiva.porcentaje_historico_pasos !== null &&
            (metricasActiva.correcciones_pasos > 0 ||
              metricasActiva.porcentaje_historico_pasos !== porcentajeGlobal) && (
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                Historial bruto: {metricasActiva.porcentaje_historico_pasos} %
              </div>
            )}
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500">Siguiente paso recomendado</div>
            <div className="text-sm font-semibold text-slate-900 mt-1">
              {recomendacion.cursoNombre} · {recomendacion.categoriaNombre}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{recomendacion.motivo}</p>
          </div>
          <button
            type="button"
            onClick={() => onIrACurso(recomendacion.curso as CursoESO)}
            className="mt-2.5 self-start text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 cursor-pointer"
          >
            Practicar {recomendacion.cursoNombre}
          </button>
        </div>
      </div>

      {/* SEGUNDO BLOQUE: Evolución entre rondas (plegable, cerrada inicialmente) */}
      {progresoV3 && onCrearRonda && onSeleccionarRonda && (
        <RoundsPanel
          progreso={progresoV3}
          onCrearRonda={onCrearRonda}
          onSeleccionarRonda={onSeleccionarRonda}
          modulo={moduloActivo}
        />
      )}
    </section>
  );
}

