import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  Download,
  FileCode2,
  HelpCircle,
  Lock,
  LogOut,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  construirExportacionBanco,
  OBJETIVOS_POR_CURSO,
  totalEjerciciosPortal,
} from '../data/bankGenerator';
import { CURSOS_META, type CursoESO } from '../types/contract';
import { ejecutarAuditoriaAdversarial } from '../utils/auditor';
import { descargarJSON, descargarTexto } from '../utils/heatmapStorage';

/**
 * Verificación por hash SHA-256 con sal para ocultar las herramientas internas
 * del docente respecto a la navegación habitual del alumnado.
 * Nota de transparencia: al tratarse de un portal estático sin servidor propio,
 * este acceso actúa como barrera organizativa de interfaz (no como seguridad de servidor).
 */
const TEACHER_SALT = 'ssedu-docente-v1';
const TEACHER_HASH = '0c84973e43193bf6434c66b00e2824ba34d70bd13e682e65fb90cb1a6e7cf341';
const SESSION_FLAG = 'ssedu_docente_unlocked';

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface TeacherPanelProps {
  scriptPythonContent: string;
  onVolver: () => void;
}

export function TeacherPanel({ scriptPythonContent, onVolver }: TeacherPanelProps) {
  const [autenticado, setAutenticado] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_FLAG) === '1';
    } catch {
      return false;
    }
  });
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [errorLogin, setErrorLogin] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [filtroHallazgo, setFiltroHallazgo] = useState<
    'todos' | 'ok' | 'aviso' | 'error' | 'not_verified'
  >('todos');
  const [copiado, setCopiado] = useState(false);

  const reporte = useMemo(
    () => (autenticado ? ejecutarAuditoriaAdversarial() : null),
    [autenticado]
  );

  const totalEjercicios = useMemo(() => (autenticado ? totalEjerciciosPortal() : 0), [autenticado]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorLogin(null);
    setVerificando(true);
    try {
      const hash = await sha256Hex(`${TEACHER_SALT}:${usuario.trim()}:${clave}`);
      if (hash === TEACHER_HASH) {
        setAutenticado(true);
        setClave('');
        try {
          sessionStorage.setItem(SESSION_FLAG, '1');
        } catch {
          // ignorar
        }
      } else {
        setErrorLogin('Usuario o contraseña incorrectos.');
      }
    } catch {
      setErrorLogin('No se pudo verificar en este navegador.');
    } finally {
      setVerificando(false);
    }
  };

  const cerrarSesion = () => {
    setAutenticado(false);
    setUsuario('');
    setClave('');
    try {
      sessionStorage.removeItem(SESSION_FLAG);
    } catch {
      // ignorar
    }
  };

  const exportarBanco = (curso?: CursoESO) => {
    const payload = construirExportacionBanco(curso);
    const filename = curso
      ? `banco-operaciones-${curso}.json`
      : 'banco-operaciones-completo.json';
    descargarJSON(filename, payload);
  };

  const copiarMuestra = async () => {
    const muestra = construirExportacionBanco('2eso');
    const recorte = { ...muestra, ejercicios: muestra.ejercicios.slice(0, 10) };
    try {
      await navigator.clipboard.writeText(JSON.stringify(recorte, null, 2));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      descargarJSON('muestra-2eso-colab.json', recorte);
    }
  };

  if (!autenticado) {
    return (
      <div className="max-w-md mx-auto py-8 space-y-6">
        <button
          type="button"
          onClick={onVolver}
          className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
        >
          ← Volver al portal
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-slate-800" />
            <h1 className="text-xl font-semibold text-slate-900">
              Área docente privada
            </h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Espacio interno para verificación del banco de ejercicios, exportación JSON y script de comprobación con SymPy. No visible para el alumnado.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Usuario</span>
              <input
                type="text"
                autoComplete="username"
                required
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Contraseña</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            {errorLogin && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {errorLogin}
              </div>
            )}

            <button
              type="submit"
              disabled={verificando}
              className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {verificando ? 'Comprobando…' : 'Entrar al área docente'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const hallazgosFiltrados =
    !reporte
      ? []
      : filtroHallazgo === 'todos'
      ? reporte.hallazgos
      : reporte.hallazgos.filter((h) => h.severidad === filtroHallazgo);

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Uso interno docente · No visible para el alumnado
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight">
            Panel docente — Sergio S. Edu
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Nota técnica: en un sitio estático en GitHub Pages sin servidor, este acceso oculta las utilidades internas por organización; no sustituye a una autenticación de servidor.
          </p>
        </div>
        <button
          type="button"
          onClick={cerrarSesion}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Cerrar sesión docente
        </button>
      </div>

      {/* Exportación de bancos para Colab / SymPy */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Exportación del banco y verificador SymPy
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Descarga el banco completo ({totalEjercicios} ejercicios) o por curso/itinerario LOMLOE y valídalo en Google Colab con <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">scripts/audit_banco.py</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                descargarTexto('audit_banco.py', scriptPythonContent, 'text/x-python;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Descargar audit_banco.py
            </button>
            <button
              type="button"
              onClick={copiarMuestra}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiado ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiado ? 'Muestra copiada' : 'Copiar muestra (2.º ESO)'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => exportarBanco(undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Banco completo ({totalEjercicios})
          </button>
          {CURSOS_META.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => exportarBanco(c.id)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {c.corto} ({OBJETIVOS_POR_CURSO[c.id]})
            </button>
          ))}
        </div>

        <pre className="font-mono text-xs bg-slate-900 text-slate-100 px-3.5 py-2.5 rounded-md overflow-x-auto">
          pip install sympy &amp;&amp; python3 scripts/audit_banco.py banco-operaciones-completo.json
        </pre>
      </div>

      {/* Auditoría interna */}
      {reporte && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-slate-900" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Auditoría automática interna
                </h2>
              </div>
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-md border ${
                  reporte.estado === 'PENDIENTE DE VALIDACIÓN'
                    ? 'bg-red-50 text-red-900 border-red-300'
                    : reporte.estado === 'APROBADO'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : 'bg-amber-50 text-amber-950 border-amber-300'
                }`}
              >
                Estado: {reporte.estado}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Ejercicios analizados</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.totalAnalizados}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  IDs únicos: {reporte.idsUnicos} · Est./mat.:{' '}
                  {reporte.fallosRacionales + reporte.erroresEstructurales + reporte.fallosPasos}
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Ejercicios con ≥1 incidencia</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.ejerciciosConIncidencias ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Distintos ({reporte.totalAnalizados - (reporte.ejerciciosConIncidencias ?? 0)} sin incidencias)
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Incidencias individuales</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.totalIncidenciasCurriculares ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Err: {reporte.erroresCurriculares ?? 0} · Avisos: {reporte.advertenciasCurriculares ?? 0} · Sin verif.: {reporte.noVerificadosCurriculares ?? 0}
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Candidatos Superior</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.candidatosSuperior?.length ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Propuestas internas (oculto en selector alumnado)
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Trampas de dominio</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.casosDominioDetectados}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Etiquetadas con control_dominio
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-500">Reglas sin verificar</div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {reporte.reglasNoVerificadas ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {reporte.noVerificadosCurriculares ?? 0} hallazgos not_verified
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg lg:col-span-2">
                <div className="text-xs text-slate-500">Ejercicios por severidad máxima</div>
                <div className="text-sm font-semibold text-slate-900 tabular-nums mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <span>OK: {reporte.ejerciciosPorSeveridadMaxima?.ok ?? 0}</span>
                  <span>Aviso: {reporte.ejerciciosPorSeveridadMaxima?.warning ?? 0}</span>
                  <span>Error: {reporte.ejerciciosPorSeveridadMaxima?.error ?? 0}</span>
                  <span>Sin verificar: {reporte.ejerciciosPorSeveridadMaxima?.not_verified ?? 0}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Observaciones técnicas internas (*_sympy, fuera de incidencias curriculares):{' '}
                  {reporte.observacionesTecnicasInternas?.length ?? 0}
                </div>
              </div>
            </div>

            {reporte.resumenPorCurso && (
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Curso</th>
                      <th className="py-2 px-2 font-semibold text-right">Total</th>
                      <th className="py-2 px-2 font-semibold text-right">Ej. c/inc.</th>
                      <th className="py-2 px-2 font-semibold text-right">Inc. indiv.</th>
                      <th className="py-2 px-2 font-semibold text-right">Máx. OK</th>
                      <th className="py-2 px-2 font-semibold text-right">Máx. Aviso</th>
                      <th className="py-2 px-2 font-semibold text-right">Máx. Err.</th>
                      <th className="py-2 px-2 font-semibold text-right">Máx. S/V</th>
                      <th className="py-2 px-2 font-semibold text-right">Obs. int.</th>
                      <th className="py-2 px-2 font-semibold text-right">Dominio</th>
                      <th className="py-2 px-3 font-semibold text-right">Cand. Sup.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {CURSOS_META.map((c) => {
                      const r = reporte.resumenPorCurso?.[c.id];
                      if (!r) return null;
                      return (
                        <tr key={c.id} className="tabular-nums">
                          <td className="py-1.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                            {c.corto}
                          </td>
                          <td className="py-1.5 px-2 text-right">{r.total}</td>
                          <td className="py-1.5 px-2 text-right">{r.ejerciciosConIncidencias}</td>
                          <td className="py-1.5 px-2 text-right">{r.totalIncidencias}</td>
                          <td className="py-1.5 px-2 text-right">{r.ok}</td>
                          <td className="py-1.5 px-2 text-right">{r.warning}</td>
                          <td className="py-1.5 px-2 text-right">{r.error}</td>
                          <td className="py-1.5 px-2 text-right">{r.not_verified}</td>
                          <td className="py-1.5 px-2 text-right">{r.observacionesInternas}</td>
                          <td className="py-1.5 px-2 text-right">{r.trampasDominio}</td>
                          <td className="py-1.5 px-3 text-right">{r.candidatosSuperior}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {reporte.candidatosSuperior && reporte.candidatosSuperior.length > 0 && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Propuestas de revisión hacia nivel Superior (sin reasignación automática)
                </div>
                <div className="grid gap-1.5 text-xs text-slate-700">
                  {reporte.candidatosSuperior.map((c) => (
                    <div key={c.idEjercicio} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono font-semibold text-slate-900">{c.idEjercicio}</span>
                      <span className="text-slate-500">
                        ({c.cursoOrigen}
                        {c.cursoReferenciaPropuesto ? ` → ref. ${c.cursoReferenciaPropuesto}` : ''})
                      </span>
                      <span>{c.motivo}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
              {(['todos', 'ok', 'aviso', 'error', 'not_verified'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFiltroHallazgo(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    filtroHallazgo === k
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {k === 'not_verified' ? 'Sin verificar' : k}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {hallazgosFiltrados.map((h, i) => (
              <div key={`${h.idReferencia}-${i}`} className="px-6 py-3.5 flex items-start gap-3 text-sm">
                {h.severidad === 'ok' && <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />}
                {h.severidad === 'aviso' && <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />}
                {h.severidad === 'error' && <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />}
                {h.severidad === 'not_verified' && <HelpCircle className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" />}
                <div>
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{h.idReferencia}</span> · <span className="capitalize">{h.ambito}</span>
                    {h.campo ? ` · ${h.campo}` : ''}
                  </div>
                  <p className="text-slate-700 mt-0.5">{h.mensaje}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
