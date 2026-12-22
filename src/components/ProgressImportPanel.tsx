import { AlertTriangle, CheckCircle2, Download, FileJson, X } from 'lucide-react';
import {
  type ResultadoAnalisisImportacion,
  type VistaPreviaImportacionProgreso,
} from '../types/contract';

export interface EstadoPanelImportacion {
  fase: 'inactivo' | 'error_archivo' | 'vista_previa' | 'exito';
  nombreArchivo?: string;
  contenidoJSON?: string;
  analisis?: ResultadoAnalisisImportacion;
  errorOperacion?: string | null;
  confirmadoSustituir?: boolean;
  copiaDescargada?: boolean;
  errorCopia?: string | null;
  mensajeExito?: string | null;
}

interface ProgressImportPanelProps {
  estado: EstadoPanelImportacion;
  tieneProgresoActual: boolean;
  soloRondasVacias?: boolean;
  tieneRawPreservado?: boolean;
  onDescargarCopiaSeguridad: () => void;
  onDescargarRawPreservado?: () => void;
  rawPreservadoDescargado?: boolean;
  errorRawPreservado?: string | null;
  onToggleConfirmacion: (confirmado: boolean) => void;
  onConfirmarRestauracion: () => void;
  onCancelar: () => void;
}

function formatearFechaHora(iso: string | null): string {
  if (!iso) return 'No disponible';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'No disponible';
  try {
    return new Date(ms).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function describirFormato(vp: VistaPreviaImportacionProgreso): string {
  if (vp.versionOrigen === '2.0.0') {
    return 'v2.0.0 (se migrará a v3.0.0 al restaurar)';
  }
  if (vp.tipoOrigen === 'aula_progreso_local') {
    return 'v3.0.0 (exportación AULA)';
  }
  return 'v3.0.0 (objeto de progreso)';
}

export function ProgressImportPanel({
  estado,
  tieneProgresoActual,
  soloRondasVacias = false,
  tieneRawPreservado = false,
  onDescargarCopiaSeguridad,
  onDescargarRawPreservado,
  rawPreservadoDescargado = false,
  errorRawPreservado = null,
  onToggleConfirmacion,
  onConfirmarRestauracion,
  onCancelar,
}: ProgressImportPanelProps) {
  if (estado.fase === 'inactivo') return null;

  if (estado.fase === 'exito') {
    return (
      <div
        role="status"
        className="flex flex-wrap items-start justify-between gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
          <div className="space-y-0.5">
            <div className="font-semibold">Progreso restaurado correctamente</div>
            <p className="text-emerald-900">
              {estado.mensajeExito ??
                'Se han actualizado las rondas, el mapa de calor y el listado de ejercicios.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancelar}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 cursor-pointer shrink-0"
          aria-label="Cerrar aviso de restauración"
        >
          <X className="w-3.5 h-3.5" />
          Cerrar
        </button>
      </div>
    );
  }

  if (estado.fase === 'error_archivo') {
    const errores = estado.analisis?.errores ?? [];
    return (
      <section
        role="alert"
        aria-label="Error al validar archivo de progreso"
        className="rounded-xl border border-red-200 bg-red-50/80 p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm font-semibold text-red-950">
                No se puede importar el archivo seleccionado
              </h3>
              {estado.nombreArchivo && (
                <p className="text-xs text-red-900 break-all">
                  Archivo: <span className="font-mono font-medium">{estado.nombreArchivo}</span>
                </p>
              )}
              <p className="text-xs text-red-900">
                {estado.analisis?.mensaje ??
                  estado.errorOperacion ??
                  'El archivo no tiene un formato de progreso válido.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Cerrar
          </button>
        </div>

        {errores.length > 0 && (
          <ul className="list-disc list-inside text-xs text-red-900 space-y-0.5 pl-6">
            {errores.slice(0, 6).map((err, i) => (
              <li key={i} className="break-words">
                {err}
              </li>
            ))}
            {errores.length > 6 && (
              <li>Y {errores.length - 6} incidencias de estructura adicionales.</li>
            )}
          </ul>
        )}

        <p className="text-[11px] text-red-900/80 pl-6">
          Tu progreso local actual no ha sido modificado.
        </p>
      </section>
    );
  }

  const vp = estado.analisis?.vistaPrevia;
  if (!vp) return null;

  const requiereConfirmacionExplicita = tieneProgresoActual || tieneRawPreservado;
  const botonConfirmarDeshabilitado =
    Boolean(estado.errorCopia) ||
    (requiereConfirmacionExplicita && !estado.confirmadoSustituir);

  return (
    <section
      role="region"
      aria-labelledby="titulo-vista-previa-importacion"
      className="bg-white border border-slate-300 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileJson className="w-4 h-4 mt-1 shrink-0 text-slate-700" />
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500">
              Vista previa antes de restaurar (solo en este dispositivo)
            </div>
            <h3
              id="titulo-vista-previa-importacion"
              className="text-base font-semibold text-slate-900 break-all"
            >
              {vp.nombreArchivo}
            </h3>
            <p className="text-xs text-slate-600">{describirFormato(vp)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancelar}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          Cancelar
        </button>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Rondas</div>
            <div className="text-lg font-semibold text-slate-900 mt-0.5">{vp.totalRondas}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Resoluciones</div>
            <div className="text-lg font-semibold text-slate-900 mt-0.5">
              {vp.totalResoluciones}
            </div>
            {vp.totalResolucionesVacias > 0 && (
              <div className="text-[10px] text-slate-500 mt-0.5">
                {vp.totalResolucionesVacias} vacía{vp.totalResolucionesVacias === 1 ? '' : 's'}
              </div>
            )}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Evaluaciones</div>
            <div className="text-lg font-semibold text-slate-900 mt-0.5">
              {vp.totalEvaluacionesTotal}
            </div>
            {vp.totalEvaluacionesHistoricas > 0 && (
              <div className="text-[10px] text-slate-500 mt-0.5">
                {vp.totalEvaluacionesHistoricas} hist.
              </div>
            )}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Ejercicios con actividad</div>
            <div className="text-lg font-semibold text-slate-900 mt-0.5">
              {vp.ejerciciosConActividad === null ? '—' : vp.ejerciciosConActividad}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-600 space-y-1">
          <div>
            <span className="font-medium text-slate-800">Última actualización del archivo: </span>
            <span className="tabular-nums">{formatearFechaHora(vp.fechaUltimaActualizacion)}</span>
          </div>
          <div>
            <span className="font-medium text-slate-800">Ronda activa al restaurar: </span>
            <span>{vp.rondaActivaNombre || '—'}</span>
          </div>
          <div>
            <span className="font-medium text-slate-800">Registros históricos migrados de v2: </span>
            <span>
              {vp.tieneHistoricosV2
                ? `Sí (${vp.totalRegistrosMigradosV2} con detalle${
                    vp.totalRespuestasSinDetalle > 0
                      ? ` · ${vp.totalRespuestasSinDetalle} solo agregados`
                      : ''
                  })`
                : 'No'}
            </span>
          </div>
          {vp.totalRegistrosShimLegado > 0 && (
            <div>
              <span className="font-medium text-slate-800">
                Registros sin resolución (modo compatible):{' '}
              </span>
              <span className="tabular-nums">{vp.totalRegistrosShimLegado}</span>
            </div>
          )}
        </div>

        {vp.advertencias.length > 0 && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
            {vp.advertencias.map((adv, idx) => (
              <div key={idx}>{adv}</div>
            ))}
          </div>
        )}

        {requiereConfirmacionExplicita && (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <div className="font-semibold">
                  {tieneRawPreservado
                    ? 'Se han detectado datos locales previos dañados sin procesar'
                    : soloRondasVacias
                    ? 'Ya existen rondas creadas en este navegador'
                    : 'Ya existe progreso guardado en este navegador'}
                </div>
                <p>
                  {tieneRawPreservado ? (
                    <>
                      El navegador conserva un registro local previo que no pudo interpretarse. No se trata como almacenamiento vacío: la restauración <strong>sustituirá y eliminará esos datos sin procesar</strong> únicamente cuando la confirmes. Puedes descargarlos antes para conservar una copia intacta.
                    </>
                  ) : (
                    <>
                      La restauración <strong>sustituirá por completo</strong> tu progreso local actual. No se mezclarán ni combinarán rondas entre archivos. Te recomendamos descargar primero una copia de seguridad.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pl-6">
              {tieneRawPreservado && onDescargarRawPreservado && (
                <button
                  type="button"
                  onClick={onDescargarRawPreservado}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar datos sin procesar
                </button>
              )}
              {rawPreservadoDescargado && !errorRawPreservado && (
                <span className="text-xs font-medium text-emerald-800">
                  Datos sin procesar descargados.
                </span>
              )}
              {tieneProgresoActual && (
                <button
                  type="button"
                  onClick={onDescargarCopiaSeguridad}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar copia de seguridad
                </button>
              )}
              {estado.copiaDescargada && !estado.errorCopia && (
                <span className="text-xs font-medium text-emerald-800">
                  Copia de seguridad descargada.
                </span>
              )}
            </div>

            {errorRawPreservado && (
              <div
                role="alert"
                className="ml-6 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900"
              >
                <strong>No se pudieron descargar los datos sin procesar: </strong>
                {errorRawPreservado}
              </div>
            )}

            {estado.errorCopia && (
              <div
                role="alert"
                className="ml-6 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900"
              >
                <strong>No se pudo generar la copia de seguridad: </strong>
                {estado.errorCopia}
              </div>
            )}

            <label className="flex items-start gap-2 pl-6 text-xs text-amber-950 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(estado.confirmadoSustituir)}
                onChange={(e) => onToggleConfirmacion(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-slate-900 focus:ring-slate-900"
              />
              <span>
                {tieneRawPreservado
                  ? 'Confirmo que quiero sustituir los datos locales previos (incluidos los datos sin procesar dañados) por el contenido de este archivo.'
                  : 'Confirmo que quiero sustituir el progreso local actual por el contenido de este archivo.'}
              </span>
            </label>
          </div>
        )}

        {estado.errorOperacion && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-950"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
            <div>
              <strong>Error al restaurar: </strong>
              <span>{estado.errorOperacion}</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancelar}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={botonConfirmarDeshabilitado}
            onClick={onConfirmarRestauracion}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Restaurar progreso
          </button>
        </div>
      </div>
    </section>
  );
}
