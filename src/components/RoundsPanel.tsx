import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  History,
  Plus,
} from 'lucide-react';
import {
  CATEGORIAS_ERROR,
  type MetricasRonda,
  type ProgresoLocalV3,
} from '../types/contract';
import { calcularMetricasRonda, compararRondas } from '../utils/progressStorage';

interface RoundsPanelProps {
  progreso: ProgresoLocalV3;
  storageError?: string | null;
  onCrearRonda: (nombre: string) => void;
  onSeleccionarRonda: (rondaId: string) => void;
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
  storageError,
  onCrearRonda,
  onSeleccionarRonda,
}: RoundsPanelProps) {
  const [nombreNueva, setNombreNueva] = useState('');
  const [errorNombre, setErrorNombre] = useState<string | null>(null);
  const [rondaAId, setRondaAId] = useState<string>(() => progreso.rondas[0]?.id ?? '');
  const [rondaBId, setRondaBId] = useState<string>(() => {
    if (progreso.rondas.length >= 2) {
      return progreso.rondas[progreso.rondas.length - 1].id;
    }
    return progreso.ronda_activa_id;
  });

  const metricasPorRonda = useMemo(() => {
    const lista: MetricasRonda[] = [];
    for (const r of progreso.rondas) {
      const m = calcularMetricasRonda(progreso, r.id);
      if (m) lista.push(m);
    }
    return lista;
  }, [progreso]);

  const safeAId = progreso.rondas.some((r) => r.id === rondaAId)
    ? rondaAId
    : progreso.rondas[0]?.id ?? '';
  const safeBId = progreso.rondas.some((r) => r.id === rondaBId)
    ? rondaBId
    : progreso.ronda_activa_id;

  const comparacion = useMemo(() => {
    if (!safeAId || !safeBId) return null;
    return compararRondas(progreso, safeAId, safeBId);
  }, [progreso, safeAId, safeBId]);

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
    <div className="space-y-6">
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

      {/* Gestión de rondas de aprendizaje */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1">
              <History className="w-3.5 h-3.5" />
              <span>Rondas de aprendizaje</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">
              Etapas independientes de práctica
            </h3>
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
                className="w-full sm:w-56 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Crear ronda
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
                className={`p-4 rounded-lg border flex flex-col justify-between gap-3 ${
                  esActiva
                    ? 'bg-slate-50 border-slate-900'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 break-words">
                      {m.nombre}
                    </div>
                    {esActiva && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white rounded shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Activa
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Creada: {formatearFecha(m.creada_en)} · Última actividad: {formatearFecha(m.ultima_actividad)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1.5 text-center tabular-nums">
                    <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                      <div className="text-sm font-semibold text-slate-900">
                        {m.ejercicios_iniciados}
                      </div>
                      <div className="text-[10px] text-slate-500">Ejercicios</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                      <div className="text-sm font-semibold text-emerald-800">
                        {m.ejercicios_correctos}
                      </div>
                      <div className="text-[10px] text-slate-500">Correctos</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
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
                    {m.evaluaciones_pasos === 1 ? 'evaluación de paso' : 'evaluaciones de paso'}
                    {m.correcciones_pasos > 0 && ` · ${m.correcciones_pasos} ${m.correcciones_pasos === 1 ? 'corrección' : 'correcciones'}`}
                  </div>
                  {(m.evaluaciones_historicas_count > 0 || m.tiene_legado_agregado) && (
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/80">
                      Datos históricos heredados (sin ronda/resolución):{' '}
                      {m.tiene_legado_agregado
                        ? `${m.legado_respuestas} respuestas de v2`
                        : `${m.evaluaciones_historicas_count} evaluaciones`}
                      {m.ultima_actividad_legado &&
                        ` · Fecha legado: ${formatearFecha(m.ultima_actividad_legado)}`}
                      . No se suman como ejercicios ni resoluciones.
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

      {/* Comparación de evolución entre rondas */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1">
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>Evolución entre rondas</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">
              Comparar resultados
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Se separan los <strong>ejercicios únicos</strong> (según su última resolución), las <strong>resoluciones</strong> (todos los intentos iniciados con al menos un paso evaluado), el <strong>rendimiento actual</strong> por paso y el <strong>historial bruto</strong> con correcciones.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full lg:w-auto">
            <label className="text-[11px] font-medium text-slate-600 flex flex-col gap-1">
              <span>Ronda A (referencia)</span>
              <select
                value={safeAId}
                onChange={(e) => setRondaAId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {progreso.rondas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {progreso.rondas.length < 2 && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Solo existe una ronda todavía. Crea una segunda ronda arriba para comparar tu evolución entre dos etapas independientes.
          </div>
        )}

        {comparacion && (
          <div className="space-y-5">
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
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                {comparacion.rondaA.resoluciones_totales === 0 &&
                comparacion.rondaB.resoluciones_totales === 0
                  ? 'Ninguna de las dos rondas seleccionadas tiene resoluciones con pasos evaluados todavía.'
                  : comparacion.rondaA.resoluciones_totales === 0
                  ? `«${comparacion.rondaA.nombre}» aún no tiene resoluciones con pasos evaluados.`
                  : `«${comparacion.rondaB.nombre}» aún no tiene resoluciones con pasos evaluados.`}
              </div>
            )}

            {/* Tabla 1: Ejercicios únicos vs Resoluciones */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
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
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Diferencia (B − A)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  <tr className="bg-slate-50/50">
                    <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                      Ejercicios únicos (última resolución de cada ejercicio)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-800">Ejercicios iniciados</td>
                    <td className="py-2 px-3 text-right">{comparacion.rondaA.ejercicios_iniciados}</td>
                    <td className="py-2 px-3 text-right">{comparacion.rondaB.ejercicios_iniciados}</td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatearDelta(comparacion.delta_ejercicios_iniciados)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-800">Ejercicios completados</td>
                    <td className="py-2 px-3 text-right">{comparacion.rondaA.ejercicios_completados}</td>
                    <td className="py-2 px-3 text-right">{comparacion.rondaB.ejercicios_completados}</td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatearDelta(comparacion.delta_ejercicios_completados)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-800">Ejercicios correctos / incorrectos / en curso</td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaA.ejercicios_correctos}✓ / {comparacion.rondaA.ejercicios_incorrectos}✗ / {comparacion.rondaA.ejercicios_en_curso}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaB.ejercicios_correctos}✓ / {comparacion.rondaB.ejercicios_incorrectos}✗ / {comparacion.rondaB.ejercicios_en_curso}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatearDelta(comparacion.delta_ejercicios_correctos)}✓ / {formatearDelta(comparacion.delta_ejercicios_incorrectos)}✗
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
                    <td className={`py-2 px-3 text-right ${claseDelta(comparacion.delta_porcentaje_exito)}`}>
                      {formatearDelta(comparacion.delta_porcentaje_exito, ' pp')}
                    </td>
                  </tr>

                  <tr className="bg-slate-50/50">
                    <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold text-slate-600">
                      Resoluciones (intentos con al menos un paso evaluado)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-800">Resoluciones totales / completadas</td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaA.resoluciones_totales} / {comparacion.rondaA.resoluciones_completadas}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaB.resoluciones_totales} / {comparacion.rondaB.resoluciones_completadas}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatearDelta(comparacion.delta_resoluciones_totales)} / {formatearDelta(comparacion.delta_resoluciones_completadas)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-800">Resoluciones correctas / incorrectas / en curso</td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaA.resoluciones_correctas}✓ / {comparacion.rondaA.resoluciones_incorrectas}✗ / {comparacion.rondaA.resoluciones_en_curso}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {comparacion.rondaB.resoluciones_correctas}✓ / {comparacion.rondaB.resoluciones_incorrectas}✗ / {comparacion.rondaB.resoluciones_en_curso}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatearDelta(comparacion.delta_resoluciones_correctas)}✓ / {formatearDelta(comparacion.delta_resoluciones_incorrectas)}✗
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
                    <td className={`py-2 px-3 text-right ${claseDelta(comparacion.delta_porcentaje_exito_resoluciones)}`}>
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
                    <td className={`py-2 px-3 text-right ${claseDelta(comparacion.delta_porcentaje_actual_pasos)}`}>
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
                    <td className={`py-2 px-3 text-right ${claseDelta(comparacion.delta_porcentaje_historico_pasos)}`}>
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
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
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
                        CATEGORIAS_ERROR.find((c) => c.id === fila.categoria)?.label ??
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
                          <td className={`py-2 px-3 text-right ${claseDelta(fila.delta_porcentaje)}`}>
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
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3 min-w-[180px]">Categoría</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda A</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Ronda B</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Correcciones (A / B)</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Dif. histórica</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {comparacion.por_categoria_historial.map((fila) => {
                      const label =
                        CATEGORIAS_ERROR.find((c) => c.id === fila.categoria)?.label ??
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
                          <td className={`py-2 px-3 text-right ${claseDelta(fila.delta_porcentaje)}`}>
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
    </div>
  );
}
