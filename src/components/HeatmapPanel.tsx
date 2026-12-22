import { useState } from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import {
  CATEGORIAS_ERROR,
  CURSOS_META,
  type CursoESO,
  type ProgresoLocalV3,
  type SesionMapaCalor,
} from '../types/contract';
import {
  calcularRecomendacion,
  descargarJSON,
} from '../utils/heatmapStorage';
import { RoundsPanel } from './RoundsPanel';

interface HeatmapPanelProps {
  sesion: SesionMapaCalor;
  onResetSesion: () => void;
  onIrACurso: (curso: CursoESO) => void;
  progresoV3?: ProgresoLocalV3;
  storageError?: string | null;
  onCrearRonda?: (nombre: string) => void;
  onSeleccionarRonda?: (rondaId: string) => void;
}

function intensidadCelda(aciertos: number, fallos: number): string {
  const total = aciertos + fallos;
  if (total === 0) return 'bg-slate-50 text-slate-400 border-slate-200';
  if (fallos === 0) return 'bg-emerald-50 text-emerald-900 border-emerald-200';
  const tasaFallo = fallos / total;
  if (tasaFallo >= 0.6) return 'bg-red-100 text-red-950 border-red-300';
  if (tasaFallo >= 0.3) return 'bg-amber-100 text-amber-950 border-amber-300';
  return 'bg-amber-50 text-amber-900 border-amber-200';
}

export function HeatmapPanel({
  sesion,
  onResetSesion,
  onIrACurso,
  progresoV3,
  storageError,
  onCrearRonda,
  onSeleccionarRonda,
}: HeatmapPanelProps) {
  const [confirmandoReset, setConfirmandoReset] = useState(false);
  const recomendacion = calcularRecomendacion(sesion);
  const porcentajeGlobal =
    sesion.total_respuestas > 0
      ? Math.round((sesion.total_aciertos / sesion.total_respuestas) * 100)
      : null;

  const exportarResumenAnonimo = () => {
    descargarJSON('mi-progreso-anonimo.json', {
      tipo: 'resumen_sesion_anonimo',
      privacidad: 'sin_registro_ni_datos_identificativos',
      exportado_en: new Date().toISOString(),
      porcentaje_acierto_global: porcentajeGlobal,
      recomendacion,
      sesion,
    });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Tu progreso se guarda en este dispositivo
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight">
            Mi progreso y mapa de calor
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Consulta en qué tipos de fallo necesitas reforzar según tus autoevaluaciones paso a paso.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarResumenAnonimo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar mi resumen
          </button>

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

      {/* PRIMER BLOQUE: Mapa de calor protagonista */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 min-w-[200px]">Tipo de error</th>
                {CURSOS_META.map((c) => (
                  <th key={c.id} className="py-3 px-3 text-center whitespace-nowrap">
                    {c.corto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {CATEGORIAS_ERROR.map((cat) => (
                <tr key={cat.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{cat.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{cat.descripcion}</div>
                  </td>
                  {CURSOS_META.map((curso) => {
                    const cell = sesion.matriz[cat.id][curso.id];
                    const total = cell.aciertos + cell.fallos;
                    const pct = total > 0 ? Math.round((cell.aciertos / total) * 100) : null;
                    return (
                      <td key={curso.id} className="py-2.5 px-2.5 text-center">
                        <div
                          className={`px-2 py-2 rounded-md border text-xs tabular-nums ${intensidadCelda(
                            cell.aciertos,
                            cell.fallos
                          )}`}
                        >
                          {total === 0 ? (
                            <span>—</span>
                          ) : (
                            <>
                              <div className="font-semibold">{pct} %</div>
                              <div className="opacity-80 mt-0.5">
                                {cell.aciertos}✓ / {cell.fallos}✗
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resumen compacto bajo el mapa */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Pasos autoevaluados</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {sesion.total_respuestas}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Solo en este dispositivo</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Porcentaje de acierto</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {porcentajeGlobal === null ? '—' : `${porcentajeGlobal} %`}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {sesion.total_aciertos} aciertos · {sesion.total_respuestas - sesion.total_aciertos} fallos
          </div>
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
            onClick={() => onIrACurso(recomendacion.curso)}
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
        />
      )}
    </section>
  );
}
