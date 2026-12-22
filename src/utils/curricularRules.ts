/**
 * Motor declarativo y extensible de reglas curriculares para AULA.
 *
 * Contrastado frente a `AULA_CURRICULUM/MATEMATICAS/sentido-numerico-operaciones-combinadas.md`
 * (estado: `contrastada`). Las reglas con respaldo literal en el estudio se marcan como
 * `fuenteEstado: 'documentada'`; los matices no cerrados por el documento permanecen como
 * `fuenteEstado: 'provisional'` o emiten `not_verified`.
 */

import type {
  AlcanceCurricular,
  CampoAuditado,
  CursoESO,
  EjercicioCombinado,
  IncidenciaCurricular,
  ObservacionTecnicaInterna,
  SeveridadCurricular,
  TipoHallazgoAuditoria,
} from '../types/contract';

export const MATERIA_POR_DEFECTO = 'matematicas/operaciones-combinadas';

/** Orden estricto de gravedad: error > warning > not_verified > ok. */
export const ORDEN_SEVERIDAD: Record<SeveridadCurricular, number> = {
  ok: 0,
  not_verified: 1,
  warning: 2,
  error: 3,
};

export function maxSeveridad(
  a: SeveridadCurricular,
  b: SeveridadCurricular
): SeveridadCurricular {
  return ORDEN_SEVERIDAD[b] > ORDEN_SEVERIDAD[a] ? b : a;
}

export interface FragmentoCampo {
  campo: CampoAuditado;
  tipo: 'matematico' | 'prosa';
  /** Distingue el contenido mostrado al alumnado de representaciones internas (*_sympy). */
  representacion: 'visible' | 'interna';
  etiqueta: string;
  texto: string;
}

export interface ContextoEvaluacion {
  ejercicio: EjercicioCombinado;
  fragmentos: FragmentoCampo[];
  matematicos: FragmentoCampo[];
  prosa: FragmentoCampo[];
  /** Observaciones técnicas exclusivas de campos internos (*_sympy), no curriculares. */
  observacionesInternas: ObservacionTecnicaInterna[];
  alcanceInferido: AlcanceCurricular;
  esTrampaDominio: boolean;
  fuenteEstadoDefecto: 'provisional' | 'documentada';
}

export interface ReglaCurricular {
  id: string;
  materia: string;
  cursos: CursoESO[];
  descripcion: string;
  fuenteEstado: 'provisional' | 'documentada';
  evaluar: (ctx: ContextoEvaluacion) => IncidenciaCurricular[];
}

// ---------------------------------------------------------------------------
// Normalización y utilidades de análisis seguro (sin eval)
// ---------------------------------------------------------------------------

export function recortarEvidencia(texto: string, max = 110): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

/**
 * Detecta si una coincidencia dentro de un campo en prosa está precedida
 * por una negación o advertencia explícita ("no se utilizan logaritmos",
 * "no existe en ℝ", "evita...", "nunca...").
 */
export function esMencionNegada(texto: string, indiceMatch: number): boolean {
  const inicio = Math.max(0, indiceMatch - 60);
  const prefijo = texto.slice(inicio, indiceMatch);
  return /\b(?:no|sin|nunca|jamás|evita|evitar|prohibid[oa]s?|ning[úu]n|ninguna|no\s+se\s+(?:usan?|utilizan?|dan?|admiten?|incluyen?|aplican?)|no\s+es\s+v[áa]lid[oa]|no\s+es|no\s+existe|no\s+tiene|no\s+respondas|no\s+confundas|no\s+digas|ni|falso|incorrect[oa]|inv[áa]lid[oa])\b[^.;\n]*$/i.test(
    prefijo
  );
}

/**
 * Calcula el alcance curricular efectivo para la evaluación del auditor
 * SIN mutar ni sobrescribir los campos del ejercicio original.
 */
export function inferirAlcanceEvaluacion(e: EjercicioCombinado): AlcanceCurricular {
  if (e.alcance_curricular) return e.alcance_curricular;
  if (e.control_dominio && e.control_dominio.tipo !== 'valido') {
    return 'trampa_dominio';
  }
  return 'sin_clasificar';
}

export function extraerFragmentos(e: EjercicioCombinado): FragmentoCampo[] {
  const out: FragmentoCampo[] = [];
  const push = (
    campo: CampoAuditado,
    tipo: 'matematico' | 'prosa',
    etiqueta: string,
    valor: string | undefined,
    representacion: 'visible' | 'interna' = 'visible'
  ) => {
    if (valor && valor.trim().length > 0) {
      out.push({ campo, tipo, representacion, etiqueta, texto: valor });
    }
  };

  push('expresion_texto', 'matematico', 'expresion_texto', e.expresion_texto, 'visible');
  push('expresion_latex', 'matematico', 'expresion_latex', e.expresion_latex, 'visible');
  push('expresion_sympy', 'matematico', 'expresion_sympy', e.expresion_sympy, 'interna');
  push('solucion_texto', 'matematico', 'solucion_texto', e.solucion_texto, 'visible');
  push('solucion_latex', 'matematico', 'solucion_latex', e.solucion_latex, 'visible');
  push('solucion_sympy', 'matematico', 'solucion_sympy', e.solucion_sympy, 'interna');

  push('bloque', 'prosa', 'bloque', e.bloque, 'visible');
  push('contexto', 'prosa', 'contexto', e.contexto, 'visible');
  push('pista', 'prosa', 'pista', e.pista, 'visible');
  push('reflexion_final', 'prosa', 'reflexion_final', e.reflexion_final, 'visible');
  push('trampa_habitual', 'prosa', 'trampa_habitual', e.trampa_habitual, 'visible');
  push('control_dominio', 'prosa', 'control_dominio', e.control_dominio?.detalle, 'interna');

  if (Array.isArray(e.pasos)) {
    for (const p of e.pasos) {
      const pref = `paso ${p.orden}`;
      push('pasos', 'matematico', `${pref}.expresion_texto`, p.expresion_texto, 'visible');
      push('pasos', 'matematico', `${pref}.expresion_latex`, p.expresion_latex, 'visible');
      push('pasos', 'matematico', `${pref}.expresion_sympy`, p.expresion_sympy, 'interna');
      push('pasos', 'prosa', `${pref}.regla`, p.regla);
      push('pasos', 'prosa', `${pref}.por_que`, p.por_que);
      push('pasos', 'prosa', `${pref}.por_que_no`, p.por_que_no);
      if (p.camino_alternativo) {
        push(
          'pasos',
          'matematico',
          `${pref}.camino_alternativo.expresion_texto`,
          p.camino_alternativo.expresion_texto
        );
        push(
          'pasos',
          'matematico',
          `${pref}.camino_alternativo.expresion_latex`,
          p.camino_alternativo.expresion_latex
        );
        push(
          'pasos',
          'prosa',
          `${pref}.camino_alternativo.titulo`,
          p.camino_alternativo.titulo
        );
        push(
          'pasos',
          'prosa',
          `${pref}.camino_alternativo.nota`,
          p.camino_alternativo.nota
        );
      }
    }
  }

  return out;
}

function crearIncidencia(
  ctx: ContextoEvaluacion,
  campo: CampoAuditado,
  regla: Pick<ReglaCurricular, 'id' | 'fuenteEstado'>,
  datos: {
    evidencia: string;
    descripcion: string;
    severidad: SeveridadCurricular;
    tipo: TipoHallazgoAuditoria;
    justificacion: string;
    recomendacion: string;
    alcance?: AlcanceCurricular;
    cursoReferenciaPropuesto?: CursoESO | '1bachillerato';
    candidatoSuperior?: boolean;
  }
): IncidenciaCurricular {
  return {
    idEjercicio: ctx.ejercicio.id,
    curso: ctx.ejercicio.curso,
    campo,
    reglaId: regla.id,
    evidencia: recortarEvidencia(datos.evidencia),
    descripcion: datos.descripcion,
    severidad: datos.severidad,
    tipo: datos.tipo,
    justificacion: datos.justificacion,
    recomendacion: datos.recomendacion,
    alcance: ctx.ejercicio.alcance_curricular ?? datos.alcance ?? ctx.alcanceInferido,
    fuenteEstado: ctx.fuenteEstadoDefecto === 'documentada' ? 'documentada' : regla.fuenteEstado,
    cursoReferenciaPropuesto: datos.cursoReferenciaPropuesto,
    candidatoSuperior: datos.candidatoSuperior,
  };
}

// ---------------------------------------------------------------------------
// Detectores léxicos y estructurales precisos
// ---------------------------------------------------------------------------

/** Logaritmos reales: evita falsos positivos con "lógica", "catálogo", "diálogo", etc. */
const RE_LOG_MAT =
  /\\log(?![a-zA-Z])|\\ln(?![a-zA-Z])|\blog(?:_\{?[a-zA-Z0-9,₀₁₂₃₄₅₆₇₈₉]+\}?|[₀₁₂₃₄₅₆₇₈₉]+)?\s*\(|\bln\s*\(/i;
const RE_LOG_PROSA =
  /\\log(?![a-zA-Z])|\\ln(?![a-zA-Z])|\blog(?:_\{?[a-zA-Z0-9,₀₁₂₃₄₅₆₇₈₉]+\}?|[₀₁₂₃₄₅₆₇₈₉]+)?\s*\(|\bln\s*\(|\blogaritmos?\b|\blogar[íi]tmic[oa]s?\b/i;

/** Exponentes negativos (evita confundir restas en exponentes como ⁵⁻³ o 5-3). */
const RE_EXP_NEG =
  /\^-\d|\^\(-\s*\d|\^\{-|\*\*-\d|\*\*\(-\s*\d|\*\*Rational\(-|(?<![⁰¹²³⁴⁵⁶⁷⁸⁹])⁻[⁰¹²³⁴⁵⁶⁷⁸⁹]/;

/** Exponente fraccionario en expresiones matemáticas. */
const RE_EXP_FRAC =
  /\^\(\s*\d+\s*\/\s*\d+\s*\)|\^\{\s*\d+\s*\/\s*\d+\s*\}|\*\*Rational\(\s*-?\d+\s*,\s*(?!1\s*\))\d+\s*\)|\*\*\(\s*\d+\s*\/\s*\d+\s*\)/;

/** Radicales (cualquier índice). */
const RE_RADICAL = /√|∛|∜|\\sqrt\b|\bsqrt\s*\(|\^[3-9]√/;

/** Radicales de índice >= 3. */
const RE_RADICAL_INDICE_N = /∛|∜|³√|⁴√|⁵√|\\sqrt\[[3-9]\]|\^[3-9]√/;

/** Racionalización compleja (conjugado binomial o índice >= 3 en denominador). */
const RE_RACIONALIZACION_COMPLEJA =
  /\/\s*\([^)]*√[^)]*[+-][^)]*\)|\/\s*\([^)]*[+-][^)]*√[^)]*\)|\\frac\{[^}]*\}\{[^}]*(?:\\sqrt\{[^}]+\}\s*[+-]|[+-]\s*\\sqrt\{[^}]+\}|\\sqrt\[[3-9]\])|\/\s*\^[3-9]√/;

/** Racionalización de monomio (a / √b). */
const RE_RACIONALIZACION_MONOMIO =
  /\/\s*(?:\d*\s*)?√|\\frac\{[^}]*\}\{[^}]*\\sqrt\{/;

/** Números complejos en texto o LaTeX (no confunde "compleja" ni I = C·r·t). */
const RE_COMPLEJO_TEXTO =
  /ℂ|\\mathbb\{C\}|\bn[úu]meros?\s+complejos?\b|\bunidad\s+imaginaria\b|\bparte\s+imaginaria\b|\b\d+\s*[+-]\s*\d*\s*i\b/;

/** Unidad imaginaria simbólica `I` o funciones complejas en SymPy. */
function contieneComplejoSympy(sympyExpr: string): boolean {
  const sinStrings = sympyExpr.replace(/'[^']*'|"[^"]*"/g, '');
  return /\bI\b|\bcomplex\s*\(|\bim\s*\(|\bre\s*\(/.test(sinStrings);
}

/** Profundidad máxima de paréntesis (ignora corchetes y llaves). */
function profundidadParentesis(s: string): number {
  let d = 0;
  let max = 0;
  for (const ch of s) {
    if (ch === '(') {
      d++;
      if (d > max) max = d;
    } else if (ch === ')') {
      d = Math.max(0, d - 1);
    }
  }
  return max;
}

/** Detecta números negativos unarios en texto matemático de 6.º Primaria. */
function detectarNegativoTextoP6(s: string): string | null {
  const trimmed = s.trim();
  if (/^[-−]\s*\d/.test(trimmed)) return trimmed;
  const m = trimmed.match(/(?:^|[\(\[,;:×·=])\s*[-−]\s*\d+/);
  return m ? m[0].trim() : null;
}

/** Comprueba si en 1.º ESO existen literales √n no exactos o negativos. */
function analizarRadicales1ESO(s: string): {
  negativos: string[];
  noExactos: string[];
} {
  const negativos: string[] = [];
  const noExactos: string[] = [];
  const re = /√\(\s*([-−]?\d+)\s*\)|√(\d+)|sqrt\(\s*(-?\d+)\s*\)|\\sqrt\{\s*(-?\d+)\s*\}/g;
  for (const m of s.matchAll(re)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? m[4]).replace('−', '-');
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    if (n < 0) {
      negativos.push(m[0]);
    } else {
      const r = Math.round(Math.sqrt(n));
      if (r * r !== n) noExactos.push(m[0]);
    }
  }
  return { negativos, noExactos };
}

/**
 * Detecta ecuaciones logarítmicas compuestas con incógnita x en 4B.
 * Excluye la definición directa `log_a(x) = c` / `x si log_a(x) = c`, respaldada
 * explícitamente por la §6.2 del estudio curricular (log_a b = c ⇔ a^c = b).
 */
const RE_ECUACION_LOG_COMPUESTA = /log[^\n=]*\([^)]*\bx\b[^)]*\)[^\n]*=/i;
const RE_DEFINICION_LOG_DIRECTA =
  /^\s*(?:x\s+si\s+)?log(?:_\{?\d+\}?)?\s*\(\s*x\s*\)\s*=\s*[-−]?\d+(?:\s*\/\s*\d+)?\s*$/i;

/** Detecta un exponente fraccionario sin reducir (p. ej., 2/4, 4/4, 6/4). */
function gcdPos(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function detectarExpFracSinReducir(s: string): string | null {
  for (const m of s.matchAll(/\^\(\s*(\d+)\s*\/\s*(\d+)\s*\)/g)) {
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (den > 0 && gcdPos(num, den) > 1) return m[0];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reglas declarativas — Matemáticas · Operaciones combinadas
// ---------------------------------------------------------------------------

const REGLAS_MATEMATICAS: ReglaCurricular[] = [
  // ---- 6.º PRIMARIA ----
  {
    id: 'P6-NEGATIVOS',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: '6.º Primaria no debe introducir números negativos como contenido operativo.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (f.campo === 'solucion_sympy' && /^-\s*\d|^-\s*Rational/.test(f.texto.trim())) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'La solución simbólica es un número negativo en 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'En 6.º Primaria se opera únicamente en naturales (ℕ) y fracciones/decimales positivos.',
              recomendacion: 'Revisar el ejercicio o valorar su clasificación como Superior (referencia: 1.º ESO).',
              cursoReferenciaPropuesto: '1eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
        const hit = detectarNegativoTextoP6(f.texto);
        if (hit && f.etiqueta !== 'expresion_latex') {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${hit}`,
              descripcion: 'Se detecta un número negativo operativo en 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números enteros negativos (ℤ) se introducen en 1.º ESO.',
              recomendacion: 'Adaptar a números positivos o proponer traslado a 1.º ESO (Superior).',
              cursoReferenciaPropuesto: '1eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: 'P6-EXP-NEG-FRAC',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: '6.º Primaria no debe introducir exponentes negativos ni fraccionarios.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_EXP_NEG.test(f.texto) || RE_EXP_FRAC.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Exponente negativo o fraccionario detectado en expresión de 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'En 6.º Primaria solo proceden potencias de exponente natural (cuadrados y cubos).',
              recomendacion: 'Clasificar como Superior (2.º ESO para exp. negativo; 3.º ESO para exp. fraccionario).',
              cursoReferenciaPropuesto: RE_EXP_FRAC.test(f.texto) ? '3eso' : '2eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      // En prosa, revisar menciones concretas a exponentes fraccionarios/negativos (p. ej. P6-D26)
      for (const f of ctx.prosa) {
        const m = f.texto.match(/\d+\^\(\s*\d+\s*\/\s*\d+\s*\)|[⁰¹²³⁴⁵⁶⁷⁸⁹]⁻[⁰¹²³⁴⁵⁶⁷⁸⁹]/);
        if (m) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${m[0]}`,
              descripcion: 'La explicación menciona una notación de exponente impropia de 6.º Primaria.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: esMencionNegada(f.texto, m.index ?? 0)
                ? 'Aparece como contraejemplo negado, pero introduce notación de cursos posteriores.'
                : 'Conviene evitar exponentes fraccionarios o restas en el exponente en 6.º Primaria.',
              recomendacion: 'Reescribir el contraejemplo utilizando únicamente potencias de exponente natural.',
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: 'P6-DELIMITADORES',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: '6.º Primaria no debe usar corchetes/llaves ni anidación compleja de paréntesis.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (f.etiqueta.endsWith('_latex') || f.etiqueta.endsWith('_sympy')) continue;
        if (/[\[\]{}]/.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Uso de corchetes [ ] o llaves { } en 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'La jerarquía con corchetes se formaliza en 1.º ESO.',
              recomendacion: 'Reemplazar por paréntesis simples o valorar como Superior (1.º ESO).',
              cursoReferenciaPropuesto: '1eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
        const depth = profundidadParentesis(f.texto);
        if (depth >= 2 && f.etiqueta === 'expresion_texto') {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta} (profundidad=${depth}): ${f.texto}`,
              descripcion: 'Doble anidación de paréntesis en 6.º Primaria.',
              severidad: 'warning',
              tipo: 'incidencia_curricular',
              justificacion: 'No contiene corchetes, pero supera la jerarquía de paréntesis simples de un solo nivel (§2.1 y §2.2).',
              recomendacion: 'Valorar si se mantiene como ampliación controlada o se clasifica como Superior (1.º ESO).',
              cursoReferenciaPropuesto: '1eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: 'P6-VALOR-ABSOLUTO',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: 'Distingue el uso formal de valor absoluto del uso incidental de barras en explicaciones de 6.º Primaria.',
    fuenteEstado: 'provisional',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      let obsInternaRegistrada = false;
      for (const f of ctx.matematicos) {
        if (f.representacion === 'interna') {
          if (!obsInternaRegistrada && /\bAbs\s*\(/.test(f.texto)) {
            obsInternaRegistrada = true;
            ctx.observacionesInternas.push({
              idEjercicio: ctx.ejercicio.id,
              curso: ctx.ejercicio.curso,
              campo: f.campo,
              reglaId: this.id,
              evidencia: recortarEvidencia(`${f.etiqueta}: ${f.texto}`),
              descripcion: 'Uso interno de Abs(...) en representación simbólica de verificación.',
              motivo: 'El alumnado no visualiza ni necesita aplicar valor absoluto para resolver el ejercicio.',
            });
          }
          continue;
        }
        const matchFormal =
          f.texto.match(/\bAbs\s*\([^)]*\)/) ?? f.texto.match(/\|\s*\d+\s*[−-]\s*\d+\s*\|/);
        if (matchFormal) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${matchFormal[0]}`,
              descripcion: 'Uso formal visible de valor absoluto en expresión de 6.º Primaria.',
              severidad: 'warning',
              tipo: 'incidencia_curricular',
              alcance: 'puente',
              cursoReferenciaPropuesto: '1eso',
              justificacion: 'El concepto formal de valor absoluto se introduce en 1.º ESO (§3.1).',
              recomendacion: 'Evitar notación formal en la expresión o presentarla como puente hacia 1.º ESO.',
            })
          );
          break;
        }
      }
      // En prosa: distinguir concepto formal ("valor absoluto") de barras incidentales (aviso didáctico).
      for (const f of ctx.prosa) {
        if (f.representacion === 'interna') continue;
        const mFormal = f.texto.match(/\bvalor\s+absoluto\b/i);
        if (mFormal && !esMencionNegada(f.texto, mFormal.index ?? 0)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${mFormal[0]}`,
              descripcion: 'Referencia formal al concepto de valor absoluto en explicación de 6.º Primaria.',
              severidad: 'warning',
              tipo: 'incidencia_curricular',
              alcance: 'puente',
              cursoReferenciaPropuesto: '1eso',
              justificacion: 'El valor absoluto formal pertenece a 1.º ESO (§3.1).',
              recomendacion: 'Sustituir por «mayor menos menor» o etiquetar explícitamente como puente.',
            })
          );
          break;
        }
        const mBarras = f.texto.match(/\|\s*\d+\s*[−-]\s*\d+\s*\|/);
        if (mBarras && !/\bmayor\s*(?:menos|[−-])\s*menor\b/i.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${mBarras[0]}`,
              descripcion: 'Uso incidental de barras |a − b| para expresar una diferencia positiva en explicación de 6.º Primaria.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'No implica enseñar valor absoluto formal; es un criterio didáctico de claridad expositiva en 6.º Primaria.',
              recomendacion: 'Preferir la explicación verbal «mayor menos menor» para evitar confusión con restas negativas.',
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: 'P6-RAD-LOG-INCOGNITA',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: '6.º Primaria no introduce radicales visibles ni logaritmos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_LOG_MAT.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Logaritmo detectado en 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los logaritmos corresponden a 4.º ESO Matemáticas B (§6.2).',
              recomendacion: 'Eliminar o reubicar en 4.º ESO B.',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_RADICAL.test(f.texto)) {
          if (f.representacion === 'interna') {
            ctx.observacionesInternas.push({
              idEjercicio: ctx.ejercicio.id,
              curso: ctx.ejercicio.curso,
              campo: f.campo,
              reglaId: this.id,
              evidencia: recortarEvidencia(`${f.etiqueta}: ${f.texto}`),
              descripcion: 'Raíz empleada únicamente en expresión SymPy interna de verificación en 6.º Primaria.',
              motivo: 'El enunciado visible plantea un razonamiento inverso con «?» sin mostrar radicales al alumnado.',
            });
            break;
          }
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Radical visible detectado en 6.º Primaria.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Las raíces cuadradas se introducen en 1.º ESO (§3.1).',
              recomendacion: 'Reubicar en 1.º ESO (exactas) o 3.º ESO (no exactas).',
              cursoReferenciaPropuesto: '1eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: 'P6-INCOGNITA-Y-PROCEDIMIENTOS',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6'],
    descripcion: 'No penaliza incógnitas simbólicas (?) por sí solas; evalúa por separado procedimientos avanzados asociados.',
    fuenteEstado: 'provisional',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      const expr = ctx.ejercicio.expresion_texto;
      const tieneIncognitaSimbolica = expr.includes('?');

      // Búsqueda inversa con cuadrados (?²) → ampliación controlada, no infracción curricular.
      if (tieneIncognitaSimbolica && /\?\s*[²^]/.test(expr)) {
        out.push(
          crearIncidencia(ctx, 'expresion_texto', this, {
            evidencia: `expresion_texto: ${expr}`,
            descripcion: 'Búsqueda inversa de cuadrados junto a incógnita simbólica «?» en 6.º Primaria.',
            severidad: 'warning',
            tipo: 'aviso_didactico',
            alcance: 'ampliacion_controlada',
            cursoReferenciaPropuesto: '1eso',
            justificacion: 'La incógnita simbólica no es infracción en 6.º, pero invertir cuadrados se aproxima a la raíz cuadrada de 1.º ESO (§3.1).',
            recomendacion: 'Conservar como ampliación controlada si se resuelve por tanteo en naturales sin exigir notación radical.',
          })
        );
      }

      // División formal/implícita entre una fracción → puente hacia 2.º ESO (§4.2).
      const pasoDivFraccion = (ctx.ejercicio.pasos ?? []).find((p) =>
        /\bdividir\s+entre\s+\d+\s*\/\s*\d+/i.test(p.regla)
      );
      const exprDivFraccion = /\d+\s*:\s*\(\s*\d+\s*\/\s*\d+|\d+\s*:\s*\d+\s*\/\s*\d+/.test(expr);
      if (pasoDivFraccion || exprDivFraccion) {
        out.push(
          crearIncidencia(ctx, pasoDivFraccion ? 'pasos' : 'expresion_texto', this, {
            evidencia: pasoDivFraccion
              ? `paso ${pasoDivFraccion.orden}.regla: ${pasoDivFraccion.regla}`
              : `expresion_texto: ${expr}`,
            descripcion: 'División entre una fracción detectada en ejercicio de 6.º Primaria.',
            severidad: 'warning',
            tipo: 'aviso_didactico',
            alcance: 'puente',
            cursoReferenciaPropuesto: '2eso',
            justificacion: 'La división formal de fracciones se consolida en 2.º ESO (§4.2); abordada por partes unitarias funciona como aprendizaje puente.',
            recomendacion: 'Mantener el apoyo intuitivo por partes o etiquetar como contenido puente si se asigna alcance.',
          })
        );
      }

      return out;
    },
  },

  // ---- 1.º ESO ----
  {
    id: '1ESO-EXP-NEG',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['1eso'],
    descripcion: '1.º ESO no debe introducir exponentes negativos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_EXP_NEG.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Exponente entero negativo detectado en 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los exponentes enteros negativos se introducen en 2.º ESO.',
              recomendacion: 'Corregir el exponente o valorar clasificación Superior (2.º ESO).',
              cursoReferenciaPropuesto: '2eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: '1ESO-RADICALES',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['1eso'],
    descripcion: '1.º ESO solo admite raíces cuadradas exactas de enteros positivos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_RADICAL_INDICE_N.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Radical de índice ≥ 3 en 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los radicales de índice superior a 2 se abordan en 3.º ESO.',
              recomendacion: 'Clasificar como Superior (referencia: 3.º ESO).',
              cursoReferenciaPropuesto: '3eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
        const { negativos, noExactos } = analizarRadicales1ESO(f.texto);
        if (negativos.length > 0) {
          if (ctx.esTrampaDominio && ctx.ejercicio.control_dominio?.tipo === 'raiz_par_negativa') {
            out.push(
              crearIncidencia(ctx, f.campo, this, {
                evidencia: `${f.etiqueta}: ${negativos.join(', ')}`,
                descripcion: 'Trampa didáctica de dominio: raíz cuadrada de radicando negativo.',
                severidad: 'warning',
                tipo: 'aviso_didactico',
                justificacion: 'Desviación intencionada y etiquetada (control_dominio = raiz_par_negativa) para detectar imposibilidad en ℝ (§3.4 veta operar con raíces de negativos).',
                recomendacion: 'Confirmar pedagógicamente si esta trampa de detección se mantiene en 1.º ESO o se traslada a 3.º ESO.',
                alcance: 'trampa_dominio',
                cursoReferenciaPropuesto: '3eso',
              })
            );
          } else {
            out.push(
              crearIncidencia(ctx, f.campo, this, {
                evidencia: `${f.etiqueta}: ${negativos.join(', ')}`,
                descripcion: 'Raíz cuadrada de radicando negativo en 1.º ESO fuera de trampa de dominio.',
                severidad: 'error',
                tipo: 'incidencia_curricular',
                justificacion: 'No existe en ℝ y no está etiquetada como trampa de dominio controlada.',
                recomendacion: 'Revisar el enunciado o etiquetar explícitamente como trampa_dominio.',
                cursoReferenciaPropuesto: '3eso',
              })
            );
          }
          break;
        }
        if (noExactos.length > 0) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${noExactos.join(', ')}`,
              descripcion: 'Radical cuadrado no exacto en 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'En 1.º ESO solo corresponden raíces cuadradas exactas de enteros positivos.',
              recomendacion: 'Clasificar como Superior (referencia: 3.º ESO).',
              cursoReferenciaPropuesto: '3eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: '1ESO-CONTENIDOS-POSTERIORES',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['1eso'],
    descripcion: '1.º ESO no introduce racionalización, logaritmos ni números complejos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_LOG_MAT.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Logaritmo detectado en 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los logaritmos corresponden a 4.º ESO Matemáticas B.',
              recomendacion: 'Reubicar en 4.º ESO Mat. B.',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_RACIONALIZACION_MONOMIO.test(f.texto) || RE_RACIONALIZACION_COMPLEJA.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Racionalización detectada en 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'La racionalización pertenece a 4.º ESO Matemáticas B.',
              recomendacion: 'Reubicar en 4.º ESO Mat. B.',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (
          f.etiqueta.endsWith('_sympy') &&
          contieneComplejoSympy(f.texto) &&
          !(ctx.esTrampaDominio && ctx.ejercicio.control_dominio?.tipo === 'raiz_par_negativa')
        ) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Unidad imaginaria/número complejo detectado en SymPy de 1.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números complejos están fuera de toda la etapa ESO.',
              recomendacion: 'Eliminar o corregir a un dominio real válido.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
      }
      // Coherencia de etiqueta (ℕ) cuando el ejercicio usa bases negativas (p. ej. 1ESO-D19)
      if (/\(ℕ\)|\(\s*N\s*\)/.test(ctx.ejercicio.bloque) && /\(-?\d+\)\s*[²³⁴⁵⁶⁷⁸⁹\^]/.test(ctx.ejercicio.expresion_texto)) {
        if (/\(-\d+\)/.test(ctx.ejercicio.expresion_texto)) {
          out.push(
            crearIncidencia(ctx, 'bloque', this, {
              evidencia: `bloque="${ctx.ejercicio.bloque}" con expr="${ctx.ejercicio.expresion_texto}"`,
              descripcion: 'La etiqueta del bloque indica naturales (ℕ), pero la expresión opera con bases negativas.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'Incoherencia menor de etiquetado entre el título del bloque y las potencias de base entera.',
              recomendacion: 'Sustituir «(ℕ)» por «(ℤ)» o «(base entera)» en una fase futura de edición.',
            })
          );
        }
      }
      return out;
    },
  },

  // ---- 2.º ESO ----
  {
    id: '2ESO-RAD-EXPFRAC-INT',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['2eso'],
    descripcion: '2.º ESO no introduce radicales ordinarios, exponentes fraccionarios, intervalos ni logaritmos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_RADICAL.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Operación con radicales detectada en 2.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los radicales como objeto de operación combinada se abordan en 3.º ESO.',
              recomendacion: 'Clasificar como Superior (referencia: 3.º ESO).',
              cursoReferenciaPropuesto: '3eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_EXP_FRAC.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Exponente fraccionario detectado en 2.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los exponentes fraccionarios pertenecen a 3.º ESO.',
              recomendacion: 'Clasificar como Superior (referencia: 3.º ESO).',
              cursoReferenciaPropuesto: '3eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_LOG_MAT.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Logaritmo detectado en 2.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los logaritmos corresponden a 4.º ESO Matemáticas B.',
              recomendacion: 'Clasificar como Superior (referencia: 4.º ESO B).',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (/[≤≥]|\\leq|\\geq/.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Desigualdad algebraica o intervalo detectado en 2.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los intervalos y desigualdades en la recta real se trabajan en 3.º ESO.',
              recomendacion: 'Clasificar como Superior (referencia: 3.º ESO).',
              cursoReferenciaPropuesto: '3eso',
              candidatoSuperior: true,
            })
          );
          break;
        }
      }
      for (const f of ctx.prosa) {
        if (/\b(?:intervalos?|semirrectas?|inecuaciones?|desigualdad(?:es)?\s+algebraic\w*)\b/i.test(f.texto)) {
          const m = f.texto.match(/\b(?:intervalos?|semirrectas?|inecuaciones?|desigualdad(?:es)?\s+algebraic\w*)\b/i);
          if (m && !esMencionNegada(f.texto, m.index ?? 0)) {
            out.push(
              crearIncidencia(ctx, f.campo, this, {
                evidencia: `${f.etiqueta}: ${m[0]}`,
                descripcion: 'Vocabulario de intervalos/desigualdades en 2.º ESO.',
                severidad: 'warning',
                tipo: 'aviso_didactico',
                justificacion: 'Este concepto se introduce habitualmente en 3.º ESO.',
                recomendacion: 'Revisar el enunciado o explicación.',
              })
            );
            break;
          }
        }
      }
      return out;
    },
  },
  {
    id: '2ESO-NOTACION-CIENTIFICA-ALCANCE',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['2eso'],
    descripcion: 'Reconoce operaciones en notación científica (básica, producto, cociente, suma, resta y ajuste de exponentes) como válidas en 2.º ESO (§4.1 y §4.3).',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      if (!/notaci[óo]n cient[íi]fica/i.test(ctx.ejercicio.bloque)) return [];
      // Fase 4D.2: las operaciones estándar en notación científica en 2.º ESO no se marcan
      // como not_verified por defecto; los contenidos ajenos (logaritmos, irracionales,
      // radicales, intervalos) quedan cubiertos por 2ESO-RAD-EXPFRAC-INT.
      const esOperacionEstandar =
        /notaci[óo]n cient[íi]fica/i.test(ctx.ejercicio.bloque) &&
        !RE_LOG_MAT.test(ctx.ejercicio.expresion_texto) &&
        !RE_RADICAL.test(ctx.ejercicio.expresion_texto) &&
        !/[πe]|\\pi\b/.test(ctx.ejercicio.expresion_texto);
      if (esOperacionEstandar) return [];

      return [
        crearIncidencia(ctx, 'bloque', this, {
          evidencia: `${ctx.ejercicio.bloque}: ${ctx.ejercicio.expresion_texto}`,
          descripcion: 'Operación en notación científica combinada con elementos fuera del alcance ordinario de 2.º ESO.',
          severidad: 'not_verified',
          tipo: 'falta_informacion',
          justificacion: 'El bloque de notación científica incorpora símbolos o estructuras no cubiertos por §4.1 y §4.3.',
          recomendacion: 'Revisar manualmente si corresponde a 3.º ESO.',
          cursoReferenciaPropuesto: '3eso',
        }),
      ];
    },
  },

  // ---- 3.º ESO ----
  {
    id: '3ESO-LOG-RACIONALIZACION-COMPLEJOS',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['3eso'],
    descripcion: '3.º ESO no introduce logaritmos, racionalización compleja ni números complejos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_LOG_MAT.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Logaritmo detectado en 3.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los logaritmos corresponden a 4.º ESO Matemáticas B.',
              recomendacion: 'Clasificar como Superior (referencia: 4.º ESO B).',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_RACIONALIZACION_COMPLEJA.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Racionalización compleja (conjugado o índice ≥ 3) detectada en 3.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'La racionalización por conjugado o índice superior pertenece a 4.º ESO Matemáticas B.',
              recomendacion: 'Clasificar como Superior (referencia: 4.º ESO B).',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (
          f.etiqueta.endsWith('_sympy') &&
          contieneComplejoSympy(f.texto) &&
          !(ctx.esTrampaDominio && ctx.ejercicio.control_dominio?.tipo === 'raiz_par_negativa')
        ) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Número complejo detectado en SymPy de 3.º ESO.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números complejos están reservados a 1.º de Bachillerato.',
              recomendacion: 'Eliminar o corregir a un dominio real.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
      }
      // Racionalización de monomio (ej. 3ESO-D21) -> revisión/candidato Superior, no error confirmado
      if (
        /racionaliz/i.test(ctx.ejercicio.bloque) &&
        !RE_RACIONALIZACION_COMPLEJA.test(ctx.ejercicio.expresion_texto)
      ) {
        out.push(
          crearIncidencia(ctx, 'bloque', this, {
            evidencia: `${ctx.ejercicio.bloque}: ${ctx.ejercicio.expresion_texto}`,
            descripcion: 'Racionalización simple de monomio (a/√b) en 3.º ESO.',
            severidad: 'warning',
            tipo: 'incidencia_curricular',
            justificacion: 'La barrera explícita de §5.4 prohíbe binomios con raíces; §6.2 sitúa a/√b en 4.º ESO Mat. B, sin precisar si el monomio cabe como ampliación en 3.º ESO.',
            recomendacion: 'Valorar como ampliación controlada en 3.º ESO o nivel Superior (referencia 4.º ESO Mat. B).',
            cursoReferenciaPropuesto: '4eso_b',
            candidatoSuperior: true,
          })
        );
      }
      // Prosa: logaritmos mencionados sin negación
      for (const f of ctx.prosa) {
        const m = f.texto.match(RE_LOG_PROSA);
        if (m && !esMencionNegada(f.texto, m.index ?? 0)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${m[0]}`,
              descripcion: 'Referencia afirmativa a logaritmos en explicación de 3.º ESO.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'No aparece en la expresión principal, pero el texto pedagógico menciona logaritmos.',
              recomendacion: 'Comprobar que no se exige ni adelanta el concepto en 3.º ESO.',
            })
          );
          break;
        }
      }
      return out;
    },
  },
  {
    id: '3ESO-EXP-FRAC-NOTACION',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['3eso'],
    descripcion: 'Criterio didáctico de notación sobre exponentes fraccionarios sin simplificar en 3.º ESO (no es barrera curricular).',
    fuenteEstado: 'provisional',
    evaluar(ctx) {
      const hit = detectarExpFracSinReducir(ctx.ejercicio.expresion_texto);
      if (!hit) return [];
      return [
        crearIncidencia(ctx, 'expresion_texto', this, {
          evidencia: `${hit} en "${ctx.ejercicio.expresion_texto}"`,
          descripcion: 'Recomendación didáctica: exponente fraccionario no irreducible en el enunciado.',
          severidad: 'warning',
          tipo: 'aviso_didactico',
          justificacion: 'No constituye un incumplimiento curricular: es una sugerencia de notación para facilitar la simplificación previa.',
          recomendacion: 'Simplificar la fracción o indicar en el paso que parte de un índice común.',
        }),
      ];
    },
  },

  // ---- 4.º ESO MATEMÁTICAS A ----
  {
    id: '4A-LOG-RACIONALIZACION-COMPLEJOS',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['4eso_a'],
    descripcion: '4.º ESO Mat. A no convierte logaritmos ni racionalización en contenido ordinario.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (RE_LOG_MAT.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Logaritmo detectado en 4.º ESO Matemáticas A.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los logaritmos corresponden al itinerario académico (4.º ESO Matemáticas B).',
              recomendacion: 'Clasificar como Superior o reubicar en 4.º ESO Mat. B.',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (RE_RACIONALIZACION_MONOMIO.test(f.texto) || RE_RACIONALIZACION_COMPLEJA.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Racionalización detectada en 4.º ESO Matemáticas A.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'La formalización de la racionalización corresponde a 4.º ESO Matemáticas B.',
              recomendacion: 'Clasificar como Superior o reubicar en 4.º ESO Mat. B.',
              cursoReferenciaPropuesto: '4eso_b',
              candidatoSuperior: true,
            })
          );
          break;
        }
        if (f.etiqueta.endsWith('_sympy') && contieneComplejoSympy(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Número complejo detectado en 4.º ESO Matemáticas A.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números complejos están reservados a 1.º de Bachillerato.',
              recomendacion: 'Eliminar o corregir a dominio real.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
      }
      for (const f of ctx.prosa) {
        const mLog = f.texto.match(RE_LOG_PROSA);
        if (mLog && !esMencionNegada(f.texto, mLog.index ?? 0)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${mLog[0]}`,
              descripcion: 'Referencia afirmativa a logaritmos en 4.º ESO Matemáticas A.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'En 4.º A no se desarrollan logaritmos teóricos.',
              recomendacion: 'Comprobar que la explicación no introduce el concepto como requisito.',
            })
          );
          break;
        }
        const mRac = f.texto.match(/\bracionaliz\w*|\bconjugad\w*/i);
        if (mRac && !esMencionNegada(f.texto, mRac.index ?? 0)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${mRac[0]}`,
              descripcion: 'Referencia afirmativa a racionalización/conjugados en 4.º ESO Matemáticas A.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'La formalización de la racionalización se reserva a 4.º ESO Mat. B.',
              recomendacion: 'Revisar el vocabulario del ejercicio.',
            })
          );
          break;
        }
      }
      return out;
    },
  },

  // ---- 4.º ESO MATEMÁTICAS B ----
  {
    id: '4B-COMPLEJOS-Y-DOMINIO',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['4eso_b'],
    descripcion: '4.º ESO Mat. B admite racionalización y logaritmos en ℝ, pero no números complejos.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.matematicos) {
        if (
          f.etiqueta.endsWith('_sympy') &&
          contieneComplejoSympy(f.texto) &&
          !(
            ctx.esTrampaDominio &&
            (ctx.ejercicio.control_dominio?.tipo === 'log_no_positivo' ||
              ctx.ejercicio.control_dominio?.tipo === 'raiz_par_negativa')
          )
        ) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Número complejo detectado en SymPy de 4.º ESO Matemáticas B.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números complejos pertenecen a 1.º de Bachillerato.',
              recomendacion: 'Verificar dominio real o marcar explícitamente si es trampa de dominio.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
        if (RE_COMPLEJO_TEXTO.test(f.texto)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${f.texto}`,
              descripcion: 'Notación de números complejos en 4.º ESO Matemáticas B.',
              severidad: 'error',
              tipo: 'incidencia_curricular',
              justificacion: 'Los números complejos quedan fuera de 4.º ESO.',
              recomendacion: 'Mantener el ejercicio en el dominio real ℝ.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
      }
      if (ctx.esTrampaDominio && ctx.ejercicio.control_dominio?.tipo === 'log_no_positivo') {
        out.push(
          crearIncidencia(ctx, 'control_dominio', this, {
            evidencia: `${ctx.ejercicio.expresion_texto} (${ctx.ejercicio.control_dominio.detalle})`,
            descripcion: 'Trampa de dominio logarítmico controlada en ℝ.',
            severidad: 'warning',
            tipo: 'aviso_didactico',
            justificacion: 'El argumento o la base están fuera de dominio de forma deliberada para comprobar que el alumno lo detecta.',
            recomendacion: 'Mantener como trampa didáctica de dominio.',
            alcance: 'trampa_dominio',
          })
        );
      }
      return out;
    },
  },
  {
    id: '4B-TECHO-CURRICULAR',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['4eso_b'],
    descripcion: 'Distingue contenidos nucleares de §6.2, ampliaciones controladas y contenidos puente hacia Bachillerato en 4.º ESO Mat. B.',
    fuenteEstado: 'provisional',
    evaluar(ctx) {
      const expr = ctx.ejercicio.expresion_texto;
      const bloque = ctx.ejercicio.bloque;
      // §6.2 respalda directamente la definición log_a(b) = c ⇔ a^c = b (ej. 4B-012, 4B-D06)
      // y la racionalización por conjugados simple o encadenada/telescópica (ej. 4B-D26).
      if (RE_DEFINICION_LOG_DIRECTA.test(expr)) return [];

      const esEcuacionLog = RE_ECUACION_LOG_COMPUESTA.test(expr) || /ecuaci[óo]n.*log/i.test(bloque);
      const esDemostracionCambioBase = /demostrar.*cambio de base/i.test(bloque);
      const esTiempoDuplicacion = /duplicaci[óo]n/i.test(bloque);

      // Ampliación controlada dentro de 4.º ESO B: justificar una fórmula explícita de §6.2.
      if (esDemostracionCambioBase) {
        return [
          crearIncidencia(ctx, 'bloque', this, {
            evidencia: `${bloque}: ${expr}`,
            descripcion: 'Ampliación controlada: demostración algebraica de la fórmula del cambio de base (§6.2).',
            severidad: 'warning',
            tipo: 'aviso_didactico',
            alcance: 'ampliacion_controlada',
            justificacion: 'No infringe §6.3 (no es teoría de grupos ni anillos); profundiza en una fórmula ya incluida en §6.2 sin exigirse como contenido ordinario.',
            recomendacion: 'Mantener como ampliación controlada para alumnado avanzado de 4.º ESO Mat. B.',
          }),
        ];
      }

      // Contenidos puente hacia 1.º de Bachillerato: no prohibidos en ESO, pero no nucleares.
      if (esEcuacionLog || esTiempoDuplicacion) {
        return [
          crearIncidencia(ctx, 'bloque', this, {
            evidencia: `${bloque}: ${expr}`,
            descripcion: esTiempoDuplicacion
              ? 'Contenido puente hacia Bachillerato: modelización exponencial resuelta con logaritmos.'
              : 'Contenido puente hacia Bachillerato: ecuación logarítmica compuesta con incógnita x.',
            severidad: 'warning',
            tipo: 'aviso_didactico',
            alcance: 'puente',
            cursoReferenciaPropuesto: '1bachillerato',
            justificacion: 'Se apoya en propiedades de §6.2 sin infringir §6.3, pero su desarrollo formal suele consolidarse en 1.º de Bachillerato.',
            recomendacion: 'Conservar como ejercicio puente sin presentarlo como requisito ordinario exigible en 4.º ESO Mat. B.',
          }),
        ];
      }

      return [];
    },
  },

  // ---- TRANSVERSAL: TRAMPA DE COMPLEJOS EN PROSA ----
  {
    id: 'ESO-COMPLEJOS-PROSA',
    materia: MATERIA_POR_DEFECTO,
    cursos: ['primaria6', '1eso', '2eso', '3eso', '4eso_a', '4eso_b'],
    descripcion: 'No introducir números complejos como contenido operativo en ninguna etapa de Primaria/ESO.',
    fuenteEstado: 'documentada',
    evaluar(ctx) {
      const out: IncidenciaCurricular[] = [];
      for (const f of ctx.prosa) {
        const m = f.texto.match(RE_COMPLEJO_TEXTO);
        if (m && !esMencionNegada(f.texto, m.index ?? 0)) {
          out.push(
            crearIncidencia(ctx, f.campo, this, {
              evidencia: `${f.etiqueta}: ${m[0]}`,
              descripcion: 'Referencia afirmativa a números complejos en etapa obligatoria.',
              severidad: 'warning',
              tipo: 'aviso_didactico',
              justificacion: 'Los números complejos pertenecen a 1.º de Bachillerato.',
              recomendacion: 'Eliminar la referencia o explicitar que no se abordan en esta etapa.',
              cursoReferenciaPropuesto: '1bachillerato',
            })
          );
          break;
        }
      }
      return out;
    },
  },
];

/** Registro extensible por materia: permite añadir nuevas asignaturas sin duplicar el motor. */
const REGISTRO_REGLAS = new Map<string, ReglaCurricular[]>([
  [MATERIA_POR_DEFECTO, REGLAS_MATEMATICAS],
]);

export function registrarReglasMateria(materia: string, reglas: ReglaCurricular[]): void {
  REGISTRO_REGLAS.set(materia, reglas);
}

export function obtenerReglasPorMateria(materia = MATERIA_POR_DEFECTO): ReglaCurricular[] {
  return REGISTRO_REGLAS.get(materia) ?? [];
}
