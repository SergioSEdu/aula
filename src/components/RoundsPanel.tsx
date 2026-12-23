import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  History,
  Plus,
} from 'lucide-react';
import {
  MODULO_OPERACIONES_COMBINADAS,
  obtenerCategoriaMetaModulo,
  type DescriptorModulo,
} from '../config/modulos';
import type {
  MetricasCategoriaRonda,
  MetricasRonda,
  ProgresoLocalV3,
} from '../types/contract';
import { calcularMetricasRonda, compararRondas } from '../utils/progressStorage';

interface RoundsPanelProps {
  progreso: ProgresoLocalV3;
  onCrearRonda: (nombre: string) => void;
  onSeleccionarRonda: (rondaId: string) => void;
  modulo?: DescriptorModulo;
}

function formatearFecha(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  try {
    return new Date(ms).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatearDelta(valor: number | null, sufijo = ''): string {
  if (valor === null) return '—';
  if (valor === 0) return `0${sufijo}`;
  return `${valor > 0 ? '+' : ''}${valor}${sufijo}`;
}

function claseDelta(valor: number | null, invertir = false): string {
  if (valor === null || valor === 0) return 'text-slate-500';
  const positivo = invertir ? valor < 0 : valor > 0;
  return positivo ? 'text-emerald-800 font-semibold' : 'text-red-800 font-semibold';
}

export function RoundsPanel({
  progreso,
  onCrearRonda,
  onSeleccionarRonda,
  modulo,
}: RoundsPanelProps) {
  const moduloActivo = modulo ?? MODULO_OPERACIONES_COMBINADAS;
  // Cerrado inicialmente para dar protagonismo al mapa de calor.
  const [abierto, setAbierto] = useState(false);
  const [nombreNueva, setNombreNueva] = useState('');
  const [errorNombre, setErrorNombre] = useState<string | null>(null);
  const [rondaAId, setRondaAId] = useState<string>(() => progreso.rondas[0]?.id ?? '');
  const [rondaBId, setRondaBId] = useState<string>(() => {
    if (progreso.rondas.length >= 2) {
      return progreso.rondas[progreso.rondas.length - 1].id;
    }
    return '';
  });

  const metricasPorRonda = useMemo(() => {
    const lista: MetricasRonda[] = [];
    for (const r of progreso.rondas) {
      const m = calcularMetricasRonda(progreso, r.id, { modulo: moduloActivo });
      if (m) lista.push(m);
    }
    return lista;
  }, [progreso, moduloActivo]);

  const esUnicaRonda = progreso.rondas.length <= 1;
  const unicaRonda = esUnicaRonda ? metricasPorRonda[0] ?? null : null;
  const rondaActivaMeta =
    metricasPorRonda.find((m) => m.rondaId === progreso.ronda_activa_id) ??
    metricasPorRonda[0] ??
    null;

  const safeAId = progreso.rondas.some((r) => r.id === rondaAId)
    ? rondaAId
    : progreso.rondas[0]?.id ?? '';

  // Cuando existen dos o más rondas, evitar comparar la misma ronda consigo misma por defecto.
  const otraRondaId = [...progreso.rondas].reverse().find((r) => r.id !== safeAId)?.id ?? '';
  const safeBId = !esUnicaRonda
    ? progreso.rondas.some((r) => r.id === rondaBId) && rondaBId !== safeAId
      ? rondaBId
      : otraRondaId
    : '';

  const comparacion = useMemo(() => {
    if (esUnicaRonda || !safeAId || !safeBId) return null;
    return compararRondas(progreso, safeAId, safeBId, { modulo: moduloActivo });
  }, [progreso, esUnicaRonda, safeAId, safeBId, moduloActivo]);

  const handleCrear = (e: FormEvent) => {
    e.preventDefault();
    const limpio = nombreNueva.trim();
    if (!limpio) {
      setErrorNombre('Escribe un nombre para identificar la nueva ronda.');
      return;
    }
    setErrorNombre(null);
    onCrearRonda(limpio);
    setNombreNueva('');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls="panel-evolucion-rondas"
        onClick={() => setAbierto((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <History className="w-4 h-4 text-slate-700 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900">
              Evolución entre rondas
            </h3>
            {esUnicaRonda && (
              <span className="text-xs font-medium text-slate-500">· Única ronda</span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            {rondaActivaMeta
              ? `Ronda activa: ${rondaActivaMeta.nombre} · ${progreso.rondas.length} ${
                  progreso.rondas.length === 1 ? 'ronda' : 'rondas'
                } · Despliega para ver métricas, categorías y gestión de rondas.`
              : 'Despliega para ver métricas, categorías y gestión de rondas.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 shrink-0">
          <span>{abierto ? 'Ocultar' : 'Mostrar'}</span>
          {abierto ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </span>
      </button>

      {abierto && (
        <div
          id="panel-evolucion-rondas"
          className="border-t border-slate-200 p-5 md:p-6 space-y-6 bg-slate-50/40"
        >
          {/* Gestión de rondas de aprendizaje */}
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Etapas independientes de práctica
                </h4>
                <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
                  Cada nueva resolución queda vinculada a la ronda activa. Crear una ronda nueva te permite iniciar otra etapa sin perder ni mezclar tus resultados anteriores.
                </p>
              </div>

              <form onSubmit={handleCrear} className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div>
                  <label htmlFor="nueva-ronda-nombre" className="sr-only">
                    Nombre de la nueva ronda
                  </label>
                  <input
                    id="nueva-ronda-nombre"
                    type="text"
                    maxLength={80}
                    value={nombreNueva}
                    onChange={(e) => {
                      setNombreNueva(e.target.value);
                      if (errorNombre) setErrorNombre(null);
                    }}
                    placeholder="Ej. Repaso evaluación 2"
                    className="w-full sm:w-56 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Crear nueva ronda
                </button>
              </form>
            </div>

            {errorNombre && (
              <p className="text-xs text-red-700 font-medium -mt-2">{errorNombre}</p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {metricasPorRonda.map((m) => {
                const esActiva = m.rondaId === progreso.ronda_activa_id;
                return (
                  <div
                    key={m.rondaId}
                    className={`p-4 rounded-lg border flex flex-col justify-between gap-3 bg-white ${
                      esActiva ? 'border-slate-900' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-900 break-words">
                          {m.nombre}
                        </div>
                        {esUnicaRonda ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 rounded shrink-0">
                            Única ronda
                          </span>
                        ) : esActiva ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white rounded shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            Activa
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Creada: {formatearFecha(m.creada_en)} · Última actividad:{' '}
                        {formatearFecha(m.ultima_actividad)}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1.5 text-center tabular-nums">
                        <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
                          <div className="text-sm font-semibold text-slate-900">
                            {m.ejercicios_iniciados}
                          </div>
                          <div className="text-[10px] text-slate-500">Ejercicios</div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
                          <div className="text-sm font-semibold text-emerald-800">
                            {m.ejercicios_correctos}
                          </div>
                          <div className="text-[10px] text-slate-500">Correctos</div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
                          <div className="text-sm font-semibold text-red-800">
                            {m.ejercicios_incorrectos}
                          </div>
                          <div className="text-[10px] text-slate-500">Incorrectos</div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {m.ejercicios_en_curso > 0 && `${m.ejercicios_en_curso} ej. en curso · `}
                        {m.resoluciones_totales}{' '}
                        {m.resoluciones_totales === 1 ? 'resolución' : 'resoluciones'} (
                        {m.resoluciones_correctas}✓ / {m.resoluciones_incorrectas}✗
                        {m.resoluciones_en_curso > 0 ? ` / ${m.resoluciones_en_curso} en curso` : ''})
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {m.evaluaciones_pasos}{' '}
                        {m.evaluaciones_pasos === 1
                          ? 'evaluación de paso'
                          : 'evaluaciones de paso'}
                        {m.correcciones_pasos > 0 &&
                          ` · ${m.correcciones_pasos} ${
                            m.correcciones_pasos === 1 ? 'corrección' : 'correcciones'
                          }`}
                      </div>
                      {(m.evaluaciones_historicas_count > 0 || m.tiene_legado_agregado) && (
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          Datos históricos heredados (sin ronda/resolución):{' '}
                          {m.tiene_legado_agregado
                            ? `${m.legado_respuestas} respuestas de v2`
                            : `${m.evaluaciones_historicas_count} evaluaciones`}
                          {m.ultima_actividad_legado &&
                            ` · Fecha legado: ${formatearFecha(m.ultima_actividad_legado)}`}
                          . No se suman como ejercicios ni resoluciones.
                        </div>
                      )}
                      {m.shim_legado_count > 0 && (
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          Registros sin resolución (modo compatible): {m.shim_legado_count}. No se suman como ejercicios ni resoluciones.
                        </div>
                      )}
                    </div>

                    {!esActiva && (
                      <button
                        type="button"
                        onClick={() => onSeleccionarRonda(m.rondaId)}
                        className="self-start inline-flex items-center gap-1 text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 cursor-pointer"
                      >
                        Activar esta ronda
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Caso A: Única ronda — SIN dos columnas ni comparación consigo misma */}
          {esUnicaRonda && unicaRonda && (
            <div className="space-y-5 pt-4 border-t border-slate-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <GitCompareArrows className="w-4 h-4 text-slate-600" />
                  <h4 className="text-sm font-semibold text-slate-900">
                    Resumen de {unicaRonda.nombre}
                  </h4>
                  <span className="text-xs font-medium text-slate-500">· Única ronda</span>
                </div>
                <p className="text-xs text-slate-600">
                  Todavía no hay otra ronda con la que comparar tu evolución.
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Métrica</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        {unicaRonda.nombre}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    <tr className="bg-slate-50/50">
                      <td colSpan={2} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Ejercicios únicos (última resolución válida de cada ejercicio)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">Ejercicios iniciados</td>
                      <td className="py-2 px-3 text-right">{unicaRonda.ejercicios_iniciados}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">Ejercicios completados</td>
                      <td className="py-2 px-3 text-right">{unicaRonda.ejercicios_completados}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Ejercicios correctos / incorrectos / en curso
                      </td>
                      <td className="py-2 px-3 text-right">
                        {unicaRonda.ejercicios_correctos}✓ / {unicaRonda.ejercicios_incorrectos}✗ /{' '}
                        {unicaRonda.ejercicios_en_curso}
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        % éxito ejercicios completados
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {unicaRonda.porcentaje_exito_completados === null
                          ? '—'
                          : `${unicaRonda.porcentaje_exito_completados} % (${unicaRonda.ejercicios_correctos}/${unicaRonda.ejercicios_completados})`}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/50">
                      <td colSpan={2} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Resoluciones (intentos con al menos un paso evaluado)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Resoluciones totales / completadas
                      </td>
                      <td className="py-2 px-3 text-right">
                        {unicaRonda.resoluciones_totales} / {unicaRonda.resoluciones_completadas}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Resoluciones correctas / incorrectas / en curso
                      </td>
                      <td className="py-2 px-3 text-right">
                        {unicaRonda.resoluciones_correctas}✓ / {unicaRonda.resoluciones_incorrectas}✗ /{' '}
                        {unicaRonda.resoluciones_en_curso}
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        % éxito resoluciones completadas
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {unicaRonda.porcentaje_exito_resoluciones === null
                          ? '—'
                          : `${unicaRonda.porcentaje_exito_resoluciones} % (${unicaRonda.resoluciones_correctas}/${unicaRonda.resoluciones_completadas})`}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/50">
                      <td colSpan={2} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Pasos evaluados y correcciones
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Rendimiento actual (último evento por paso)
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {unicaRonda.porcentaje_actual_pasos === null
                          ? '—'
                          : `${unicaRonda.porcentaje_actual_pasos} % (${unicaRonda.pasos_actuales_aciertos}/${unicaRonda.pasos_actuales_total})`}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Historial bruto (todos los eventos)
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {unicaRonda.porcentaje_historico_pasos === null
                          ? '—'
                          : `${unicaRonda.porcentaje_historico_pasos} % (${unicaRonda.aciertos_pasos}/${unicaRonda.evaluaciones_pasos})`}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Correcciones / reevaluaciones de pasos
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {unicaRonda.correcciones_pasos}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Rendimiento actual por categoría (última evaluación de cada paso — no cuenta fallos corregidos)
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3 min-w-[180px]">Categoría</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          {unicaRonda.nombre}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {moduloActivo.categorias.map((cat) => {
                        const porCatActual = unicaRonda.por_categoria_actual as unknown as Record<
                          string,
                          MetricasCategoriaRonda
                        >;
                        const m = porCatActual[cat.id];
                        return (
                          <tr key={cat.id}>
                            <td className="py-2 px-3 font-medium text-slate-800">{cat.label}</td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {!m || m.total_evaluaciones === 0
                                ? '—'
                                : `${m.aciertos}/${m.total_evaluaciones} (${m.porcentaje_acierto} %)`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Historial bruto por categoría (incluye todos los eventos y fallos corregidos)
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3 min-w-[180px]">Categoría</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          {unicaRonda.nombre}
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Correcciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {moduloActivo.categorias.map((cat) => {
                        const porCatHist = unicaRonda.por_categoria_historial as unknown as Record<
                          string,
                          MetricasCategoriaRonda
                        >;
                        const corrPorCat = unicaRonda.correcciones_por_categoria as unknown as Record<
                          string,
                          number
                        >;
                        const m = porCatHist[cat.id];
                        const corr = corrPorCat[cat.id] ?? 0;
                        return (
                          <tr key={cat.id}>
                            <td className="py-2 px-3 font-medium text-slate-800">{cat.label}</td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {!m || m.total_evaluaciones === 0
                                ? '—'
                                : `${m.aciertos}✓ / ${m.fallos}✗ (${m.porcentaje_acierto} %)`}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600">{corr}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Casos B y C: Dos o más rondas — comparación real mediante selector A / B */}
          {!esUnicaRonda && comparacion && (
            <div className="space-y-5 pt-4 border-t border-slate-200">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-0.5">
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>Comparación entre dos etapas</span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Comparar resultados
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Se separan los <strong>ejercicios únicos</strong> (última resolución válida), las{' '}
                    <strong>resoluciones</strong> (intentos con al menos un paso evaluado), el{' '}
                    <strong>rendimiento actual</strong> por paso y el <strong>historial bruto</strong>{' '}
                    con correcciones.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full lg:w-auto">
                  <label className="text-[11px] font-medium text-slate-600 flex flex-col gap-1">
                    <span>Ronda A (referencia)</span>
                    <select
                      value={safeAId}
                      onChange={(e) => setRondaAId(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {progreso.rondas.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] font-medium text-slate-600 flex flex-col gap-1">
                    <span>Ronda B (comparada)</span>
                    <select
                      value={safeBId}
                      onChange={(e) => setRondaBId(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {progreso.rondas
                        .filter((r) => r.id !== safeAId)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              </div>

              {(comparacion.denominadores_distintos ||
                comparacion.denominadores_resoluciones_distintos) && (
                <div className="p-3 rounded-lg bg-amber-50/80 border border-amber-200 text-xs text-amber-950 space-y-1">
                  {comparacion.denominadores_distintos && (
                    <div>
                      <strong>Denominadores distintos (ejercicios únicos):</strong> Ronda A tiene{' '}
                      <span className="tabular-nums font-semibold">
                        {comparacion.rondaA.ejercicios_completados}
                      </span>{' '}
                      completados y Ronda B tiene{' '}
                      <span className="tabular-nums font-semibold">
                        {comparacion.rondaB.ejercicios_completados}
                      </span>
                      .
                    </div>
                  )}
                  {comparacion.denominadores_resoluciones_distintos && (
                    <div>
                      <strong>Denominadores distintos (resoluciones):</strong> Ronda A tiene{' '}
                      <span className="tabular-nums font-semibold">
                        {comparacion.rondaA.resoluciones_completadas}
                      </span>{' '}
                      completadas y Ronda B tiene{' '}
                      <span className="tabular-nums font-semibold">
                        {comparacion.rondaB.resoluciones_completadas}
                      </span>
                      .
                    </div>
                  )}
                </div>
              )}

              {(comparacion.rondaA.resoluciones_totales === 0 ||
                comparacion.rondaB.resoluciones_totales === 0) && (
                <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-600">
                  {comparacion.rondaA.resoluciones_totales === 0 &&
                  comparacion.rondaB.resoluciones_totales === 0
                    ? 'Ninguna de las dos rondas seleccionadas tiene resoluciones con pasos evaluados todavía.'
                    : comparacion.rondaA.resoluciones_totales === 0
                    ? `«${comparacion.rondaA.nombre}» aún no tiene resoluciones con pasos evaluados.`
                    : `«${comparacion.rondaB.nombre}» aún no tiene resoluciones con pasos evaluados.`}
                </div>
              )}

              {/* Tabla 1: Ejercicios únicos vs Resoluciones */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Métrica</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        A: {comparacion.rondaA.nombre}
                      </th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        B: {comparacion.rondaB.nombre}
                      </th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        Diferencia (B − A)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Ejercicios únicos (última resolución válida de cada ejercicio)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">Ejercicios iniciados</td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaA.ejercicios_iniciados}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaB.ejercicios_iniciados}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        {formatearDelta(comparacion.delta_ejercicios_iniciados)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">Ejercicios completados</td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaA.ejercicios_completados}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaB.ejercicios_completados}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        {formatearDelta(comparacion.delta_ejercicios_completados)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Ejercicios correctos / incorrectos / en curso
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaA.ejercicios_correctos}✓ /{' '}
                        {comparacion.rondaA.ejercicios_incorrectos}✗ /{' '}
                        {comparacion.rondaA.ejercicios_en_curso}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaB.ejercicios_correctos}✓ /{' '}
                        {comparacion.rondaB.ejercicios_incorrectos}✗ /{' '}
                        {comparacion.rondaB.ejercicios_en_curso}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        {formatearDelta(comparacion.delta_ejercicios_correctos)}✓ /{' '}
                        {formatearDelta(comparacion.delta_ejercicios_incorrectos)}✗
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        % éxito ejercicios completados
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {comparacion.rondaA.porcentaje_exito_completados === null
                          ? '—'
                          : `${comparacion.rondaA.porcentaje_exito_completados} % (${comparacion.rondaA.ejercicios_correctos}/${comparacion.rondaA.ejercicios_completados})`}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {comparacion.rondaB.porcentaje_exito_completados === null
                          ? '—'
                          : `${comparacion.rondaB.porcentaje_exito_completados} % (${comparacion.rondaB.ejercicios_correctos}/${comparacion.rondaB.ejercicios_completados})`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right ${claseDelta(
                          comparacion.delta_porcentaje_exito
                        )}`}
                      >
                        {formatearDelta(comparacion.delta_porcentaje_exito, ' pp')}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Resoluciones (intentos con al menos un paso evaluado)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Resoluciones totales / completadas
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaA.resoluciones_totales} /{' '}
                        {comparacion.rondaA.resoluciones_completadas}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaB.resoluciones_totales} /{' '}
                        {comparacion.rondaB.resoluciones_completadas}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        {formatearDelta(comparacion.delta_resoluciones_totales)} /{' '}
                        {formatearDelta(comparacion.delta_resoluciones_completadas)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        Resoluciones correctas / incorrectas / en curso
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaA.resoluciones_correctas}✓ /{' '}
                        {comparacion.rondaA.resoluciones_incorrectas}✗ /{' '}
                        {comparacion.rondaA.resoluciones_en_curso}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {comparacion.rondaB.resoluciones_correctas}✓ /{' '}
                        {comparacion.rondaB.resoluciones_incorrectas}✗ /{' '}
                        {comparacion.rondaB.resoluciones_en_curso}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        {formatearDelta(comparacion.delta_resoluciones_correctas)}✓ /{' '}
                        {formatearDelta(comparacion.delta_resoluciones_incorrectas)}✗
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        % éxito resoluciones completadas
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {comparacion.rondaA.porcentaje_exito_resoluciones === null
                          ? '—'
                          : `${comparacion.rondaA.porcentaje_exito_resoluciones} % (${comparacion.rondaA.resoluciones_correctas}/${comparacion.rondaA.resoluciones_completadas})`}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {comparacion.rondaB.porcentaje_exito_resoluciones === null
                          ? '—'
                          : `${comparacion.rondaB.porcentaje_exito_resoluciones} % (${comparacion.rondaB.resoluciones_correctas}/${comparacion.rondaB.resoluciones_completadas})`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right ${claseDelta(
                          comparacion.delta_porcentaje_exito_resoluciones
                        )}`}
                      >
                        {formatearDelta(comparacion.delta_porcentaje_exito_resoluciones, ' pp')}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                        Pasos evaluados y correcciones
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Rendimiento actual (último evento por paso)
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaA.porcentaje_actual_pasos === null
                          ? '—'
                          : `${comparacion.rondaA.porcentaje_actual_pasos} % (${comparacion.rondaA.pasos_actuales_aciertos}/${comparacion.rondaA.pasos_actuales_total})`}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaB.porcentaje_actual_pasos === null
                          ? '—'
                          : `${comparacion.rondaB.porcentaje_actual_pasos} % (${comparacion.rondaB.pasos_actuales_aciertos}/${comparacion.rondaB.pasos_actuales_total})`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right ${claseDelta(
                          comparacion.delta_porcentaje_actual_pasos
                        )}`}
                      >
                        {formatearDelta(comparacion.delta_porcentaje_actual_pasos, ' pp')}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Historial bruto (todos los eventos)
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaA.porcentaje_historico_pasos === null
                          ? '—'
                          : `${comparacion.rondaA.porcentaje_historico_pasos} % (${comparacion.rondaA.aciertos_pasos}/${comparacion.rondaA.evaluaciones_pasos})`}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaB.porcentaje_historico_pasos === null
                          ? '—'
                          : `${comparacion.rondaB.porcentaje_historico_pasos} % (${comparacion.rondaB.aciertos_pasos}/${comparacion.rondaB.evaluaciones_pasos})`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right ${claseDelta(
                          comparacion.delta_porcentaje_historico_pasos
                        )}`}
                      >
                        {formatearDelta(comparacion.delta_porcentaje_historico_pasos, ' pp')}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-slate-700">
                        Correcciones / reevaluaciones de pasos
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaA.correcciones_pasos}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {comparacion.rondaB.correcciones_pasos}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-500">
                        {formatearDelta(comparacion.delta_correcciones_pasos)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Tabla 2: Rendimiento actual por categoría */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Rendimiento actual por categoría (última evaluación de cada paso — no cuenta fallos corregidos)
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3 min-w-[180px]">Categoría</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda A</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda B</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Evolución</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {comparacion.por_categoria_actual.map((fila) => {
                        const label =
                          obtenerCategoriaMetaModulo(moduloActivo, fila.categoria)?.label ??
                          fila.categoria;
                        return (
                          <tr key={fila.categoria}>
                            <td className="py-2 px-3 font-medium text-slate-800">{label}</td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {fila.total_a === 0
                                ? '—'
                                : `${fila.aciertos_a}/${fila.total_a} (${fila.porcentaje_a} %)`}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {fila.total_b === 0
                                ? '—'
                                : `${fila.aciertos_b}/${fila.total_b} (${fila.porcentaje_b} %)`}
                            </td>
                            <td
                              className={`py-2 px-3 text-right ${claseDelta(
                                fila.delta_porcentaje
                              )}`}
                            >
                              {formatearDelta(fila.delta_porcentaje, ' pp')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tabla 3: Historial bruto por categoría + correcciones */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Historial bruto por categoría (incluye todos los eventos y fallos corregidos)
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3 min-w-[180px]">Categoría</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda A</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda B</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Correcciones (A / B)
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Dif. histórica</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {comparacion.por_categoria_historial.map((fila) => {
                        const label =
                          obtenerCategoriaMetaModulo(moduloActivo, fila.categoria)?.label ??
                          fila.categoria;
                        return (
                          <tr key={fila.categoria}>
                            <td className="py-2 px-3 font-medium text-slate-800">{label}</td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {fila.total_a === 0
                                ? '—'
                                : `${fila.aciertos_a}✓ / ${fila.fallos_a}✗ (${fila.porcentaje_a} %)`}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {fila.total_b === 0
                                ? '—'
                                : `${fila.aciertos_b}✓ / ${fila.fallos_b}✗ (${fila.porcentaje_b} %)`}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600">
                              {fila.correcciones_a ?? 0} / {fila.correcciones_b ?? 0}
                            </td>
                            <td
                              className={`py-2 px-3 text-right ${claseDelta(
                                fila.delta_porcentaje
                              )}`}
                            >
                              {formatearDelta(fila.delta_porcentaje, ' pp')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
