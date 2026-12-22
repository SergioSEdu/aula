/**
 * Generador determinista de alta densidad — Sergio S. Edu (LOMLOE).
 * Cubre 6.º Primaria→1.º ESO (71), 1.º ESO (127), 2.º ESO (132),
 * 3.º ESO (131), 4.º ESO Mat. A (111) y 4.º ESO Mat. B (127) = 699 ejercicios
 * (520 base preservados + 179 curados de profundización).
 * Respeta estrictamente las barreras curriculares de RD 157/2022 y RD 217/2022.
 */

import {
  ExactFrac,
  bigGcd,
  createPRNG,
  formatSciFromScaled,
  lcmNumber,
  pick,
  randInt,
  sciToLatex,
  sciToSymPy,
  sciToText,
  simplifyRadical,
} from '../math/exactEngine';
import type {
  BancoExportadoJSON,
  CursoESO,
  EjercicioCombinado,
  ModalidadActividad,
  NivelDificultad,
  PasoResolucion,
} from '../types/contract';
import { obtenerTodaProfundizacion } from './deepExercises';

export const SEMILLA_BASE = 20260419;

/** Límites del generador base para conservar intactos los 520 ejercicios originales. */
const LIMITES_GENERADOR_BASE: Record<CursoESO, number> = {
  primaria6: 40,
  '1eso': 100,
  '2eso': 100,
  '3eso': 100,
  '4eso_a': 80,
  '4eso_b': 100,
};

/** Totales reales por curso (base + profundización curada). */
export const OBJETIVOS_POR_CURSO: Record<CursoESO, number> = {
  primaria6: 71,
  '1eso': 127,
  '2eso': 132,
  '3eso': 131,
  '4eso_a': 111,
  '4eso_b': 127,
};

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

type DificultadLegacy = NivelDificultad | 'medio' | 'trampa';

function finalizeExercise(
  base: Omit<EjercicioCombinado, 'pasos_latex' | 'semilla' | 'dificultad'> & {
    dificultad: DificultadLegacy;
  }
): EjercicioCombinado {
  const esTrampaLegacy = base.dificultad === 'trampa';
  const dificultad: NivelDificultad =
    base.dificultad === 'medio' || base.dificultad === 'trampa'
      ? 'intermedio'
      : base.dificultad;
  const tieneControlDominio = Boolean(
    base.control_dominio && base.control_dominio.tipo !== 'valido'
  );
  const modalidad: ModalidadActividad =
    base.modalidad ??
    (esTrampaLegacy || tieneControlDominio
      ? 'deteccion_error'
      : base.pasos.length >= 3
      ? 'multipaso'
      : 'aplicacion_directa');

  return {
    ...base,
    dificultad,
    modalidad,
    ...(esTrampaLegacy || base.es_trampa ? { es_trampa: true } : {}),
    pasos_latex: base.pasos.map((p) => p.expresion_latex),
    semilla: SEMILLA_BASE,
  };
}

function makeStep(
  orden: number,
  expresion_latex: string,
  expresion_texto: string,
  regla: string,
  nivel: PasoResolucion['nivel'],
  por_que: string,
  por_que_no: string,
  categoria_error: PasoResolucion['categoria_error'],
  expresion_sympy?: string,
  camino_alternativo?: PasoResolucion['camino_alternativo']
): PasoResolucion {
  return {
    orden,
    expresion_latex,
    expresion_texto,
    expresion_sympy,
    regla,
    nivel,
    por_que,
    por_que_no,
    categoria_error,
    camino_alternativo,
  };
}

/** Normaliza una expresión textual para detectar duplicados exactos aunque varíen espacios o superíndices. */
function normalizeExprKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\\cdot|·/g, '*')
    .replace(/\\left|\\right/g, '')
    .replace(/−/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/⁵/g, '^5');
}

function seedSeenForCourse(curso: CursoESO, curadosLocales: EjercicioCombinado[]): Set<string> {
  const seen = new Set<string>();
  for (const e of curadosLocales) {
    seen.add(normalizeExprKey(e.expresion_texto));
  }
  for (const e of obtenerTodaProfundizacion()) {
    if (e.curso === curso) {
      seen.add(normalizeExprKey(e.expresion_texto));
    }
  }
  return seen;
}

function toSuperExp(exp: number): string {
  if (exp === 2) return '²';
  if (exp === 3) return '³';
  if (exp === 4) return '⁴';
  if (exp === 5) return '⁵';
  return `^${exp}`;
}

function acceptUnique(
  out: EjercicioCombinado[],
  seen: Set<string>,
  candidate: EjercicioCombinado
): boolean {
  const key = normalizeExprKey(candidate.expresion_texto);
  if (seen.has(key)) return false;
  seen.add(key);
  out.push(candidate);
  return true;
}

/* ==================== 6.º PRIMARIA -> 1.º ESO (40) ==================== */
/* Sin negativos, sin corchetes, sin exponentes negativos. */
function generarPrimaria6(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 60);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  // Evaluación diagnóstica literal del estudio curricular
  out.push(
    finalizeExercise({
      id: `P6-${pad3(idx++)}`,
      curso: 'primaria6',
      dificultad: 'basico',
      bloque: 'Evaluación diagnóstica',
      expresion_latex: '15 - 2 \\cdot (4 + 1) + 12 : 3',
      expresion_texto: '15 - 2 · (4 + 1) + 12 : 3',
      expresion_sympy: '15 - 2*(4 + 1) + 12/3',
      pasos: [
        makeStep(1, '15 - 2 \\cdot 5 + 12 : 3', '15 - 2 · 5 + 12 : 3', 'Paréntesis simple primero', 'parentesis', 'En 6.º de Primaria resolvemos primero el único nivel de paréntesis: 4 + 1 = 5.', 'No restes 15 − 2 antes de resolver el paréntesis.', 'jerarquia', '15 - 2*5 + 4'),
        makeStep(2, '15 - 10 + 4', '15 - 10 + 4', 'Multiplicaciones y divisiones', 'mult_div', 'Calculamos 2 · 5 = 10 y 12 : 3 = 4 de izquierda a derecha.', 'No sumes 5 + 12 antes de multiplicar y dividir.', 'jerarquia', '15 - 10 + 4'),
        makeStep(3, '9', '9', 'Sumas y restas en orden', 'suma_resta', 'De izquierda a derecha: 15 − 10 = 5 y 5 + 4 = 9.', 'No sumes 10 + 4 antes de restar de 15.', 'jerarquia', '9'),
      ],
      solucion_latex: '9',
      solucion_texto: '9',
      solucion_sympy: '9',
      valor_q_exacto: { num: '9', den: '1' },
      categoria_principal: 'jerarquia',
      trampa_habitual: 'Restar 15 − 2 antes de multiplicar por (4 + 1).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Operación en ℕ sin negativos.' },
      puente_espiral: 'En 1.º ESO se añaden números enteros negativos y corchetes.',
    })
  );

  const seen = seedSeenForCourse('primaria6', out);
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE.primaria6 && attempts < 2000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 3;
    const sub = Math.floor(slot / 3) % 4;
    if (t === 0) {
      // Jerarquía en ℕ con subestructuras variadas
      if (sub === 0) {
        const b = randInt(rng, 2, 5);
        const c = randInt(rng, 1, 6);
        const d = randInt(rng, 1, 5);
        const prod = b * (c + d);
        const a = prod + randInt(rng, 2, 22);
        const div = randInt(rng, 2, 6);
        const coc = randInt(rng, 2, 8);
        const num = div * coc;
        const res = a - prod + coc;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'basico',
            bloque: 'Jerarquía en ℕ',
            modalidad: 'multipaso',
            expresion_latex: `${a} - ${b} \\cdot (${c} + ${d}) + ${num} : ${div}`,
            expresion_texto: `${a} - ${b} · (${c} + ${d}) + ${num} : ${div}`,
            expresion_sympy: `${a} - ${b}*(${c} + ${d}) + ${num}/${div}`,
            pasos: [
              makeStep(1, `${a} - ${b} \\cdot ${c + d} + ${num} : ${div}`, `${a} - ${b} · ${c + d} + ${num} : ${div}`, 'Paréntesis primero', 'parentesis', `Calculamos primero la suma del paréntesis: ${c} + ${d} = ${c + d}.`, `No restes ${a} − ${b} antes de resolver el paréntesis.`, 'jerarquia', `${a} - ${b}*${c + d} + ${coc}`),
              makeStep(2, `${a} - ${prod} + ${coc}`, `${a} - ${prod} + ${coc}`, 'Producto y cociente', 'mult_div', `Multiplicamos ${b} · ${c + d} = ${prod} y dividimos ${num} : ${div} = ${coc}.`, 'No mezcles sumas antes de productos y divisiones.', 'jerarquia', `${a} - ${prod} + ${coc}`),
              makeStep(3, `${res}`, `${res}`, 'Sumas y restas en orden', 'suma_resta', `De izquierda a derecha: ${a} − ${prod} = ${a - prod}; ${a - prod} + ${coc} = ${res}.`, `No sumes ${prod} + ${coc} antes de restar de ${a}.`, 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Saltarse el orden de operaciones.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Todo positivo en ℕ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Paréntesis multiplicando y resta exacta
        const a = randInt(rng, 4, 12);
        const b = randInt(rng, 3, 9);
        const c = randInt(rng, 2, 5);
        const div = randInt(rng, 2, 6);
        const coc = randInt(rng, 2, 9);
        const num = div * coc;
        const prod = (a + b) * c;
        if (prod <= coc) continue;
        const res = prod - coc;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'basico',
            bloque: 'Jerarquía en ℕ',
            modalidad: 'problema_contexto',
            contexto: `En un almacén hay ${c} cajas con ${a} libretas azules y ${b} verdes cada una. Se toma un lote equivalente a lo que corresponde a una de las ${div} clases al repartir ${num} libretas por igual. ¿Cuántas libretas quedan en total?`,
            pista: 'Plantea primero las libretas totales en las cajas y resta el cociente del reparto.',
            expresion_latex: `(${a} + ${b}) \\cdot ${c} - ${num} : ${div}`,
            expresion_texto: `(${a} + ${b}) · ${c} - ${num} : ${div}`,
            expresion_sympy: `(${a} + ${b})*${c} - ${num}/${div}`,
            pasos: [
              makeStep(1, `${a + b} \\cdot ${c} - ${num} : ${div}`, `${a + b} · ${c} - ${num} : ${div}`, 'Paréntesis primero', 'parentesis', `Cada caja contiene ${a} + ${b} = ${a + b} libretas.`, `No multipliques solo ${b} · ${c}.`, 'jerarquia', `${prod} - ${coc}`),
              makeStep(2, `${prod} - ${coc}`, `${prod} - ${coc}`, 'Producto y cociente', 'mult_div', `${a + b} · ${c} = ${prod} y ${num} : ${div} = ${coc}.`, 'Resuelve multiplicación y división antes de restar.', 'jerarquia', `${res}`),
              makeStep(3, `${res}`, `${res}`, 'Resta final en ℕ', 'suma_resta', `${prod} − ${coc} = ${res} libretas.`, 'Comprueba que el resultado sea positivo en ℕ.', 'lectura_copiado', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Omitir el paréntesis al sumar los dos tipos de libretas de cada caja.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Todo positivo en ℕ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Ejercicio inverso en ℕ
        const a = randInt(rng, 2, 6);
        const x = randInt(rng, 3, 12);
        const b = randInt(rng, 4, 15);
        const r = a * x + b;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Jerarquía en ℕ',
            modalidad: 'inverso',
            contexto: `Halla el número natural ? que hace cierta la igualdad ${a} · ? + ${b} = ${r}.`,
            pista: 'Deshaz primero la suma y después la multiplicación.',
            expresion_latex: `(${r} - ${b}) : ${a}`,
            expresion_texto: `(${r} - ${b}) : ${a}`,
            expresion_sympy: `(${r} - ${b})/${a}`,
            pasos: [
              makeStep(1, `${r - b} : ${a}`, `${r - b} : ${a}`, 'Restar el término sumado', 'parentesis', `Antes de sumar ${b} teníamos ${r} − ${b} = ${r - b}.`, `No dividas ${r} entre ${a} antes de restar ${b}.`, 'jerarquia', `${x}`),
              makeStep(2, `${x}`, `${x}`, 'Dividir entre el factor', 'mult_div', `${r - b} : ${a} = ${x}. Comprobación: ${a} · ${x} + ${b} = ${r}.`, 'Verifica sustituyendo en la igualdad original.', 'lectura_copiado', `${x}`),
            ],
            solucion_latex: `${x}`,
            solucion_texto: `${x}`,
            solucion_sympy: `${x}`,
            valor_q_exacto: { num: `${x}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Dividir antes de restar el sumando independiente.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Cociente natural exacto.' },
          })
        ) && idx++;
      } else {
        // Distributiva / comparación de expresiones equivalentes
        const a = randInt(rng, 2, 7);
        const b = randInt(rng, 3, 10);
        const c = randInt(rng, 2, 8);
        const res = a * (b + c);
        const mal = a * b + c;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Jerarquía en ℕ',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `Una alumna calculó ${a} · (${b} + ${c}) como ${a} · ${b} + ${c} = ${mal}. Corrige el error y calcula el valor exacto.`,
            pista: 'El factor exterior multiplica a todo el paréntesis, no solo al primer sumando.',
            expresion_latex: `${a} \\cdot (${b} + ${c})`,
            expresion_texto: `${a} · (${b} + ${c})`,
            expresion_sympy: `${a}*(${b} + ${c})`,
            pasos: [
              makeStep(1, `${a} \\cdot ${b} + ${a} \\cdot ${c}`, `${a} · ${b} + ${a} · ${c}`, 'Aplicar distributiva completa', 'parentesis', `También puedes sumar primero: ${b} + ${c} = ${b + c}. Error detectado: faltaba multiplicar ${a} · ${c}.`, `No omitas multiplicar el segundo sumando (${c}) por ${a}.`, 'jerarquia', `${a*b} + ${a*c}`),
              makeStep(2, `${a * b} + ${a * c} = ${res}`, `${a * b} + ${a * c} = ${res}`, 'Suma final', 'suma_resta', `${a * b} + ${a * c} = ${res} (y ${a} · ${b + c} = ${res}), distinto de ${mal}.`, 'Comprueba ambos caminos.', 'lectura_copiado', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Distribuir el factor únicamente al primer sumando del paréntesis.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Todo positivo en ℕ.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      // Cuadrados y cubos: SIEMPRE incluye ambos (² y ³) y notación unificada con superíndices
      if (sub === 0) {
        const a = randInt(rng, 2, 4);
        const b = randInt(rng, 2, 7);
        const c = randInt(rng, 1, 9);
        const p3 = a * a * a;
        const p2 = b * b;
        const res = p3 + p2 + c;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'basico',
            bloque: 'Cuadrados y cubos',
            modalidad: 'multipaso',
            expresion_latex: `${a}^{3} + ${b}^{2} + ${c}`,
            expresion_texto: `${a}³ + ${b}² + ${c}`,
            expresion_sympy: `${a}**3 + ${b}**2 + ${c}`,
            pasos: [
              makeStep(1, `${p3} + ${p2} + ${c}`, `${p3} + ${p2} + ${c}`, 'Potencias primero (cubo y cuadrado)', 'potencias', `${a}³ = ${a}·${a}·${a} = ${p3} y ${b}² = ${b}·${b} = ${p2}.`, `No multipliques base por exponente (${a}·3 ni ${b}·2).`, 'potencias_raices', `${p3} + ${p2} + ${c}`),
              makeStep(2, `${res}`, `${res}`, 'Suma final en ℕ', 'suma_resta', `${p3} + ${p2} + ${c} = ${res}.`, 'Comprueba los cálculos intermedios.', 'lectura_copiado', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: `Multiplicar ${a} por 3 o ${b} por 2 en lugar de repetir cada factor.`,
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Cuadrado y cubo en ℕ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Resta positiva con cubo y cuadrado
        const a = randInt(rng, 3, 5);
        const p3 = a * a * a;
        const b = randInt(rng, 2, a + 1);
        const p2 = b * b;
        if (p3 <= p2) continue;
        const c = randInt(rng, 2, 10);
        const res = p3 - p2 + c;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Cuadrados y cubos',
            modalidad: 'multipaso',
            expresion_latex: `${a}^{3} - ${b}^{2} + ${c}`,
            expresion_texto: `${a}³ - ${b}² + ${c}`,
            expresion_sympy: `${a}**3 - ${b}**2 + ${c}`,
            pasos: [
              makeStep(1, `${p3} - ${p2} + ${c}`, `${p3} - ${p2} + ${c}`, 'Resolver cubo y cuadrado', 'potencias', `${a}³ = ${p3} y ${b}² = ${p2}.`, `No confundas ${a}³ con ${a * 3} ni ${b}² con ${b * 2}.`, 'potencias_raices', `${p3 - p2} + ${c}`),
              makeStep(2, `${p3 - p2} + ${c} = ${res}`, `${p3 - p2} + ${c} = ${res}`, 'Resta y suma de izquierda a derecha', 'suma_resta', `${p3} − ${p2} = ${p3 - p2}; ${p3 - p2} + ${c} = ${res}.`, `No sumes ${p2} + ${c} antes de restar.`, 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: `Sumar ${p2} + ${c} antes de restar de ${p3}.`,
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Resultado positivo en ℕ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Comparación cubo frente a cuadrado
        const a = randInt(rng, 2, 4);
        const b = randInt(rng, 3, 9);
        const p3 = a * a * a;
        const p2 = b * b;
        if (p3 === p2) continue;
        const mayor = p3 > p2 ? `${a}³` : `${b}²`;
        const diff = Math.abs(p3 - p2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Cuadrados y cubos',
            modalidad: 'comparacion',
            contexto: `¿Qué potencia es mayor: ${a}³ o ${b}²? Indica cuál gana y por cuántas unidades.`,
            pista: 'Calcula ambas potencias desarrollando la multiplicación repetida.',
            expresion_latex: `${a}^{3} \\; \\text{vs} \\; ${b}^{2}`,
            expresion_texto: `${a}³ vs ${b}²`,
            expresion_sympy: `Abs(${a}**3 - ${b}**2)`,
            pasos: [
              makeStep(1, `${a}^{3} = ${p3},\\quad ${b}^{2} = ${p2}`, `${a}³ = ${p3} ; ${b}² = ${p2}`, 'Evaluar cubo y cuadrado', 'potencias', `${a}³ = ${a}·${a}·${a} = ${p3} y ${b}² = ${b}·${b} = ${p2}.`, 'No compares solo las bases ni solo los exponentes.', 'potencias_raices', `${diff}`),
              makeStep(2, `${mayor} \\text{ es mayor en } ${diff}`, `Gana ${mayor} (+${diff})`, 'Comparación exacta', 'suma_resta', `La diferencia es |${p3} − ${p2}| = ${diff}.`, 'Comprueba la resta.', 'lectura_copiado', `${diff}`),
            ],
            solucion_latex: `${mayor}\\; (+${diff})`,
            solucion_texto: `${mayor} (+${diff})`,
            solucion_sympy: `${diff}`,
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Decidir sin calcular que una potencia de exponente 3 siempre gana a un cuadrado.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Comparación en ℕ.' },
          })
        ) && idx++;
      } else {
        // Detección de error habitual (multiplicar base por exponente) en cubo + cuadrado
        const a = randInt(rng, 2, 4);
        const b = randInt(rng, 3, 6);
        const p3 = a * a * a;
        const p2 = b * b;
        const err = a * 3 + b * 2;
        const res = p3 + p2;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Cuadrados y cubos',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `En un cuaderno aparece: ${a}³ + ${b}² = ${a * 3} + ${b * 2} = ${err}. ¿Cuál es el error y el valor verdadero?`,
            pista: 'Un exponente indica cuántas veces se multiplica la base por sí misma.',
            expresion_latex: `${a}^{3} + ${b}^{2}`,
            expresion_texto: `${a}³ + ${b}²`,
            expresion_sympy: `${a}**3 + ${b}**2`,
            pasos: [
              makeStep(1, `${a}^{3} = ${p3},\\quad ${b}^{2} = ${p2}`, `${a}³ = ${p3} ; ${b}² = ${p2}`, 'Corregir ambas potencias', 'potencias', `Se confundió potencia con producto: ${a}³ no es ${a * 3}, sino ${p3}; y ${b}² no es ${b * 2}, sino ${p2}.`, 'No multipliques base por exponente.', 'potencias_raices', `${res}`),
              makeStep(2, `${p3} + ${p2} = ${res}`, `${p3} + ${p2} = ${res}`, 'Suma correcta', 'suma_resta', `El valor real es ${res}, no ${err}.`, 'Revisa siempre si la base se multiplica por sí misma.', 'lectura_copiado', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Confundir n³ con 3·n y n² con 2·n.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Cuadrado y cubo en ℕ.' },
          })
        ) && idx++;
      }
    } else {
      // Fracciones positivas con variedad real (suma, resta, producto, comparación)
      if (sub === 0) {
        const d1 = pick(rng, [2, 3, 4, 5, 6, 8]);
        const d2 = pick(rng, [3, 4, 5, 6, 8, 9, 10]);
        if (d1 === d2) continue;
        const f1 = ExactFrac.of(randInt(rng, 1, d1 - 1), d1);
        const f2 = ExactFrac.of(randInt(rng, 1, d2 - 1), d2);
        const res = f1.add(f2);
        const mcm = lcmNumber(Number(f1.den), Number(f2.den));
        if (mcm === 1) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'medio',
            bloque: 'Fracciones positivas',
            modalidad: 'multipaso',
            expresion_latex: `${f1.toLatex()} + ${f2.toLatex()}`,
            expresion_texto: `${f1.toText()} + ${f2.toText()}`,
            expresion_sympy: `${f1.toSymPy()} + ${f2.toSymPy()}`,
            pasos: [
              makeStep(1, `\\frac{${Number(f1.num) * (mcm / Number(f1.den))}}{${mcm}} + \\frac{${Number(f2.num) * (mcm / Number(f2.den))}}{${mcm}}`, `${Number(f1.num) * (mcm / Number(f1.den))}/${mcm} + ${Number(f2.num) * (mcm / Number(f2.den))}/${mcm}`, `Común denominador m.c.m. = ${mcm}`, 'parentesis', `Transformamos ambas fracciones a denominador común ${mcm}.`, 'Nunca sumes los denominadores directamente.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Suma y simplificación', 'suma_resta', `Sumamos numeradores y simplificamos hasta ${res.toText()}.`, 'Revisa si se puede simplificar la fracción final.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Sumar numeradores y denominadores por separado.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Fracciones positivas en ℚ⁺.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Resta positiva en ℚ⁺ con distinto denominador
        const d1 = pick(rng, [2, 3, 4, 5, 6, 8]);
        const d2 = pick(rng, [3, 4, 5, 6, 8, 10]);
        if (d1 === d2) continue;
        const f1 = ExactFrac.of(randInt(rng, 2, d1 + 1), d1);
        const f2 = ExactFrac.of(randInt(rng, 1, d2 - 1), d2);
        if (f1.num * f2.den <= f2.num * f1.den) continue;
        const res = f1.sub(f2);
        const mcm = lcmNumber(Number(f1.den), Number(f2.den));
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Fracciones positivas',
            modalidad: 'multipaso',
            expresion_latex: `${f1.toLatex()} - ${f2.toLatex()}`,
            expresion_texto: `${f1.toText()} - ${f2.toText()}`,
            expresion_sympy: `${f1.toSymPy()} - ${f2.toSymPy()}`,
            pasos: [
              makeStep(1, `\\frac{${Number(f1.num) * (mcm / Number(f1.den))}}{${mcm}} - \\frac{${Number(f2.num) * (mcm / Number(f2.den))}}{${mcm}}`, `${Number(f1.num) * (mcm / Number(f1.den))}/${mcm} - ${Number(f2.num) * (mcm / Number(f2.den))}/${mcm}`, `Común denominador m.c.m. = ${mcm}`, 'parentesis', `Igualamos denominadores con m.c.m. = ${mcm}.`, 'No restes denominadores.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Resta y simplificación', 'suma_resta', `Restamos numeradores y reducimos hasta ${res.toText()}.`, 'Entrega la fracción irreducible.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Restar numerador menos numerador y denominador menos denominador.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Resta estrictamente positiva en ℚ⁺.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Operación combinada positiva con producto por entero
        const k = randInt(rng, 2, 5);
        const d1 = pick(rng, [3, 4, 5, 6, 8]);
        const d2 = pick(rng, [2, 3, 4, 6]);
        const f1 = ExactFrac.of(randInt(rng, 1, d1 - 1), d1);
        const f2 = ExactFrac.of(randInt(rng, 1, d2 - 1), d2);
        const prod = ExactFrac.of(k, 1).mul(f1);
        const res = prod.add(f2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'avanzado',
            bloque: 'Fracciones positivas',
            modalidad: 'multipaso',
            expresion_latex: `${k} \\cdot ${f1.toLatex()} + ${f2.toLatex()}`,
            expresion_texto: `${k} · (${f1.toText()}) + ${f2.toText()}`,
            expresion_sympy: `${k}*(${f1.toSymPy()}) + ${f2.toSymPy()}`,
            pasos: [
              makeStep(1, `${prod.toLatex()} + ${f2.toLatex()}`, `${prod.toText()} + ${f2.toText()}`, 'Multiplicación antes que suma', 'mult_div', `${k} · ${f1.toText()} = ${prod.toText()} (se multiplica solo el numerador).`, 'No multipliques el denominador por el entero.', 'fracciones_mcm', `${prod.toSymPy()} + ${f2.toSymPy()}`),
              makeStep(2, res.toLatex(), res.toText(), 'Suma y simplificación', 'suma_resta', `Con común denominador sumamos y simplificamos: ${res.toText()}.`, 'Simplifica siempre la fracción final.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Multiplicar por el entero tanto el numerador como el denominador.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ⁺.' },
          })
        ) && idx++;
      } else {
        // Comparación de dos fracciones positivas
        const d1 = pick(rng, [3, 4, 5, 6, 8]);
        const d2 = pick(rng, [4, 5, 6, 8, 9, 10]);
        if (d1 === d2) continue;
        const f1 = ExactFrac.of(randInt(rng, 1, d1 - 1), d1);
        const f2 = ExactFrac.of(randInt(rng, 1, d2 - 1), d2);
        if (f1.equals(f2)) continue;
        const mayor = f1.num * f2.den > f2.num * f1.den ? f1 : f2;
        const menor = mayor === f1 ? f2 : f1;
        const mcm = lcmNumber(Number(f1.den), Number(f2.den));
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `P6-${pad3(idx)}`,
            curso: 'primaria6',
            dificultad: 'intermedio',
            bloque: 'Fracciones positivas',
            modalidad: 'comparacion',
            contexto: `¿Qué fracción es mayor: ${f1.toText()} o ${f2.toText()}? Redúcelas a denominador común para justificarlo.`,
            pista: `Usa m.c.m.(${f1.den}, ${f2.den}) = ${mcm}.`,
            expresion_latex: `${f1.toLatex()} \\; \\text{vs} \\; ${f2.toLatex()}`,
            expresion_texto: `${f1.toText()} vs ${f2.toText()}`,
            expresion_sympy: `Abs(${f1.toSymPy()} - ${f2.toSymPy()})`,
            pasos: [
              makeStep(1, `\\frac{${Number(f1.num) * (mcm / Number(f1.den))}}{${mcm}} \\; \\text{vs} \\; \\frac{${Number(f2.num) * (mcm / Number(f2.den))}}{${mcm}}`, `${Number(f1.num) * (mcm / Number(f1.den))}/${mcm} vs ${Number(f2.num) * (mcm / Number(f2.den))}/${mcm}`, `Común denominador ${mcm}`, 'parentesis', `Con denominador común ${mcm} basta comparar los numeradores.`, 'No elijas la fracción con denominador mayor sin convertir.', 'fracciones_mcm', mayor.toSymPy()),
              makeStep(2, `${mayor.toLatex()} > ${menor.toLatex()}`, `${mayor.toText()} > ${menor.toText()}`, 'Orden final', 'mult_div', `Por tanto es mayor ${mayor.toText()}.`, 'Comprueba la equivalencia de ambas fracciones.', 'fracciones_mcm', mayor.toSymPy()),
            ],
            solucion_latex: `${mayor.toLatex()} > ${menor.toLatex()}`,
            solucion_texto: `${mayor.toText()} > ${menor.toText()}`,
            solucion_sympy: mayor.sub(menor).toSymPy(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Pensar que a mayor denominador corresponde siempre una fracción mayor.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Fracciones positivas en ℚ⁺.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

/* =========================== 1.º ESO (100) =========================== */
/* Z, corchetes, potencias de exponente NATURAL, raíz cuadrada exacta. SIN exponentes negativos ni raíces negativas. */
function generar1ESO(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 101);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  const curados: Array<Omit<EjercicioCombinado, 'id' | 'pasos_latex' | 'semilla' | 'dificultad'> & { dificultad: DificultadLegacy }> = [
    {
      curso: '1eso',
      dificultad: 'basico',
      bloque: 'Nivel inicial · Enteros (ℤ)',
      expresion_latex: '(-6) + (+8) - (-3) \\cdot (-2)',
      expresion_texto: '(-6) + (+8) - (-3) · (-2)',
      expresion_sympy: '(-6) + 8 - (-3)*(-2)',
      pasos: [
        makeStep(1, '(-6) + (+8) - (+6)', '(-6) + (+8) - (+6)', 'Producto con regla de signos', 'mult_div', 'Primero multiplicamos (−3) · (−2) = +6 (menos por menos es más).', 'No operes (−6) + (+8) − (−3) antes de multiplicar.', 'signos', '-6 + 8 - 6'),
        makeStep(2, '2 - 6', '2 - 6', 'Sumas y restas en orden', 'suma_resta', '−6 + 8 = 2 y −(+6) = −6.', 'No olvides el signo menos delante del producto.', 'signos', '2 - 6'),
        makeStep(3, '-4', '-4', 'Resultado final', 'suma_resta', '2 − 6 = −4.', 'No pongas +4.', 'signos', '-4'),
      ],
      solucion_latex: '-4',
      solucion_texto: '-4',
      solucion_sympy: '-4',
      valor_q_exacto: { num: '-4', den: '1' },
      categoria_principal: 'signos',
      trampa_habitual: 'Equivocarse en el doble signo menos al multiplicar (−3)·(−2).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Entero exacto.' },
      puente_espiral: 'En 6.º de Primaria no se conocían los negativos; ahora los dominamos en ℤ.',
    },
    {
      curso: '1eso',
      dificultad: 'medio',
      bloque: 'Nivel medio · Corchetes',
      expresion_latex: '15 - 2 \\cdot [(-3) + 5 \\cdot (-2)]',
      expresion_texto: '15 - 2 · [(-3) + 5 · (-2)]',
      expresion_sympy: '15 - 2*((-3) + 5*(-2))',
      pasos: [
        makeStep(1, '15 - 2 \\cdot [-3 - 10]', '15 - 2 · [-3 - 10]', 'Producto dentro del corchete', 'mult_div', 'Resolvemos primero 5 · (−2) = −10 dentro del corchete.', 'No sumes −3 + 5 antes de multiplicar por −2.', 'jerarquia', '15 - 2*(-13)'),
        makeStep(2, '15 - 2 \\cdot (-13)', '15 - 2 · (-13)', 'Interior del corchete', 'parentesis', '−3 − 10 = −13.', 'No pongas +13 ni −7.', 'signos', '15 - 2*(-13)'),
        makeStep(3, '15 + 26 = 41', '15 + 26 = 41', 'Producto y suma final', 'mult_div', '−2 · (−13) = +26; 15 + 26 = 41.', 'No hagas 15 − 26 = −11.', 'signos', '41'),
      ],
      solucion_latex: '41',
      solucion_texto: '41',
      solucion_sympy: '41',
      valor_q_exacto: { num: '41', den: '1' },
      categoria_principal: 'signos',
      trampa_habitual: 'Restar 15 − 2 antes del corchete o fallar el signo de −2·(−13).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Entero exacto.' },
    },
    {
      curso: '1eso',
      dificultad: 'avanzado',
      bloque: 'Nivel avanzado · Potencias y raíz',
      expresion_latex: '[(-2)^3 + \\sqrt{49}] \\cdot (-4) - (-18) : (+3)',
      expresion_texto: '[(-2)³ + √49] · (-4) - (-18) : (+3)',
      expresion_sympy: '((-2)**3 + sqrt(49))*(-4) - (-18)/3',
      pasos: [
        makeStep(1, '[-8 + 7] \\cdot (-4) - (-6)', '[-8 + 7] · (-4) - (-6)', 'Potencia, raíz exacta y cociente', 'potencias', '(−2)³ = −8, √49 = 7 y (−18) : (+3) = −6.', 'No pongas (−2)³ = +8 ni √49 = 24,5.', 'potencias_raices', '(-1)*(-4) + 6'),
        makeStep(2, '(-1) \\cdot (-4) + 6', '(-1) · (-4) + 6', 'Cierre de corchete y signo', 'parentesis', '−8 + 7 = −1 y −(−6) = +6.', 'No dejes −(−6) como −6.', 'signos', '4 + 6'),
        makeStep(3, '4 + 6 = 10', '4 + 6 = 10', 'Producto y suma final', 'suma_resta', '(−1) · (−4) = +4 y 4 + 6 = 10.', 'Comprueba los signos de ambos sumandos.', 'signos', '10'),
      ],
      solucion_latex: '10',
      solucion_texto: '10',
      solucion_sympy: '10',
      valor_q_exacto: { num: '10', den: '1' },
      categoria_principal: 'potencias_raices',
      trampa_habitual: 'Fallar el signo de (−2)³ o de −(−6).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
    },
    {
      curso: '1eso',
      dificultad: 'trampa',
      bloque: 'Trampa · Signo delante de paréntesis',
      expresion_latex: '-(5 - 8) + 2 \\cdot (-3)^2 - 3^2',
      expresion_texto: '-(5 - 8) + 2 · (-3)² - 3²',
      expresion_sympy: '-(5 - 8) + 2*(-3)**2 - 3**2',
      pasos: [
        makeStep(1, '-5 + 8 + 2 \\cdot 9 - 9', '-5 + 8 + 2 · 9 - 9', 'Paréntesis y potencias (−a)² vs −a²', 'potencias', '−(5 − 8) = −5 + 8; (−3)² = +9; −3² = −9.', 'No hagas −(5 − 8) = −5 − 8 ni −3² = +9.', 'signos', '3 + 18 - 9'),
        makeStep(2, '3 + 18 - 9 = 12', '3 + 18 - 9 = 12', 'Producto y sumas finales', 'suma_resta', '2 · 9 = 18; 3 + 18 − 9 = 12.', 'El cuadrado afecta solo a lo inmediato a su izquierda.', 'signos', '12'),
      ],
      solucion_latex: '12',
      solucion_texto: '12',
      solucion_sympy: '12',
      valor_q_exacto: { num: '12', den: '1' },
      categoria_principal: 'signos',
      trampa_habitual: 'Confundir −(5 − 8) con −5 − 8 y −3² con (−3)².',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Entero exacto.' },
    },
  ];

  curados.forEach((c) => out.push(finalizeExercise({ ...c, id: `1ESO-${pad3(idx++)}` })));

  const cuadrados = [4, 9, 16, 25, 36, 49, 64, 81, 100];
  const seen = seedSeenForCourse('1eso', out);
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE['1eso'] && attempts < 4000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 4;
    const sub = Math.floor(slot / 4) % 4;
    if (t === 0) {
      if (sub === 0) {
        const a = randInt(rng, 2, 15);
        const b = randInt(rng, 2, 16);
        const c = randInt(rng, 2, 7);
        const d = randInt(rng, 2, 6);
        const prod = c * d;
        const res = -a + b - prod;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'basico',
            bloque: 'Enteros y signos (ℤ)',
            modalidad: 'multipaso',
            expresion_latex: `(-${a}) + (+${b}) - (-${c}) \\cdot (-${d})`,
            expresion_texto: `(-${a}) + (+${b}) - (-${c}) · (-${d})`,
            expresion_sympy: `(-${a}) + ${b} - (-${c})*(-${d})`,
            pasos: [
              makeStep(1, `(-${a}) + (+${b}) - (+${prod})`, `(-${a}) + (+${b}) - (+${prod})`, 'Producto con signos', 'mult_div', `(−${c}) · (−${d}) = +${prod}.`, 'No operes las sumas antes del producto.', 'signos', `-${a} + ${b} - ${prod}`),
              makeStep(2, `${-a + b} - ${prod} = ${res}`, `${-a + b} - ${prod} = ${res}`, 'Sumas y restas', 'suma_resta', `−${a} + ${b} = ${-a + b}; ${-a + b} − ${prod} = ${res}.`, 'Revisa el signo delante del producto.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Fallar el signo del producto o restar antes de multiplicar.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        const a = randInt(rng, 3, 18);
        const b = randInt(rng, 2, 6);
        const c = randInt(rng, 2, 7);
        const div = randInt(rng, 2, 6);
        const coc = randInt(rng, 2, 8);
        const num = div * coc;
        const res = a + b * c - coc;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'intermedio',
            bloque: 'Enteros y signos (ℤ)',
            modalidad: 'multipaso',
            expresion_latex: `${a} - (-${b}) \\cdot ${c} + (-${num}) : ${div}`,
            expresion_texto: `${a} - (-${b}) · ${c} + (-${num}) : ${div}`,
            expresion_sympy: `${a} - (-${b})*${c} + (-${num})/${div}`,
            pasos: [
              makeStep(1, `${a} + ${b * c} - ${coc}`, `${a} + ${b * c} - ${coc}`, 'Producto y cociente con signos', 'mult_div', `−(−${b}) · ${c} = +${b * c} y (−${num}) : ${div} = −${coc}.`, 'No ignores el signo menos delante del producto.', 'signos', `${a + b * c} - ${coc}`),
              makeStep(2, `${a + b * c} - ${coc} = ${res}`, `${a + b * c} - ${coc} = ${res}`, 'Sumas y restas en orden', 'suma_resta', `${a} + ${b * c} = ${a + b * c}; ${a + b * c} − ${coc} = ${res}.`, 'Opera de izquierda a derecha.', 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Perder el signo negativo en el cociente o en −(−b).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        const t0 = randInt(rng, -6, 6);
        const h = randInt(rng, 2, 5);
        const drop = randInt(rng, 2, 4);
        const rise = randInt(rng, 3, 12);
        const res = t0 - h * drop + rise;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'intermedio',
            bloque: 'Enteros y signos (ℤ)',
            modalidad: 'problema_contexto',
            contexto: `Una estación de montaña marca ${t0} °C. Durante ${h} horas la temperatura baja ${drop} °C cada hora y después sube ${rise} °C. Escribe la operación combinada y calcula la temperatura final.`,
            pista: 'Cada descenso de temperatura se traduce con un número entero negativo.',
            expresion_latex: `(${t0}) + ${h} \\cdot (-${drop}) + ${rise}`,
            expresion_texto: `(${t0}) + ${h} · (-${drop}) + ${rise}`,
            expresion_sympy: `(${t0}) + ${h}*(-${drop}) + ${rise}`,
            pasos: [
              makeStep(1, `${t0} - ${h * drop} + ${rise}`, `${t0} - ${h * drop} + ${rise}`, 'Calcular la variación acumulada', 'mult_div', `${h} · (−${drop}) = −${h * drop} °C.`, 'No sumes antes de multiplicar por las horas.', 'signos', `${t0 - h * drop} + ${rise}`),
              makeStep(2, `${res}`, `${res}`, 'Temperatura final', 'suma_resta', `${t0} − ${h * drop} + ${rise} = ${res} °C.`, 'Revisa el signo del resultado si queda bajo cero.', 'lectura_copiado', `${res}`),
            ],
            solucion_latex: `${res}\\text{ °C}`,
            solucion_texto: `${res} °C`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Sumar las horas y el descenso en lugar de multiplicar.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else {
        const a = randInt(rng, 2, 10);
        const b = randInt(rng, 2, 6);
        const x = randInt(rng, 2, 8);
        const res = -a + b * x;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Enteros y signos (ℤ)',
            modalidad: 'inverso',
            contexto: `Halla el número entero ? para que se cumpla (−${a}) + (−${b}) · ? = ${res}.`,
            pista: `Primero suma ${a} en ambos miembros y después divide entre (−${b}).`,
            expresion_latex: `\\frac{${res} - (-${a})}{-${b}}`,
            expresion_texto: `(${res} - (-${a})) : (-${b})`,
            expresion_sympy: `(${res} - (-${a})) / (-${b})`,
            pasos: [
              makeStep(1, `\\frac{${res + a}}{-${b}}`, `${res + a} : (-${b})`, 'Aislar el producto', 'parentesis', `${res} − (−${a}) = ${res + a}.`, 'Cambia correctamente el signo al pasar (−a).', 'signos', `${-x}`),
              makeStep(2, `${-x}`, `${-x}`, 'Cociente con signo', 'mult_div', `${res + a} : (−${b}) = −${x}. Comprobación: (−${a}) + (−${b})·(−${x}) = ${res}.`, 'Más entre menos es menos.', 'signos', `${-x}`),
            ],
            solucion_latex: `-${x}`,
            solucion_texto: `-${x}`,
            solucion_sympy: `${-x}`,
            valor_q_exacto: { num: `${-x}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Olvidar el signo negativo al dividir entre (−b).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      if (sub === 0) {
        const a = randInt(rng, 5, 28);
        const b = randInt(rng, 2, 5);
        const c = randInt(rng, 1, 8);
        const d = randInt(rng, 2, 6);
        const e = randInt(rng, 1, 6);
        const inside = -c + d * -e;
        const res = a - b * inside;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'medio',
            bloque: 'Corchetes y paréntesis',
            modalidad: 'multipaso',
            expresion_latex: `${a} - ${b} \\cdot [(-${c}) + ${d} \\cdot (-${e})]`,
            expresion_texto: `${a} - ${b} · [(-${c}) + ${d} · (-${e})]`,
            expresion_sympy: `${a} - ${b}*((-${c}) + ${d}*(-${e}))`,
            pasos: [
              makeStep(1, `${a} - ${b} \\cdot [-${c} - ${d * e}]`, `${a} - ${b} · [-${c} - ${d * e}]`, 'Producto interior', 'mult_div', `${d} · (−${e}) = −${d * e}.`, `No sumes −${c} + ${d} primero.`, 'jerarquia', `${a} - ${b}*(${inside})`),
              makeStep(2, `${a} - ${b} \\cdot (${inside})`, `${a} - ${b} · (${inside})`, 'Interior del corchete', 'parentesis', `−${c} − ${d * e} = ${inside}.`, 'Atento al sumar dos enteros negativos.', 'signos', `${a} - ${b}*(${inside})`),
              makeStep(3, `${a} + ${-b * inside} = ${res}`, `${a} + ${-b * inside} = ${res}`, 'Multiplicación y suma final', 'suma_resta', `−${b} · (${inside}) = +${-b * inside}; ${a} + ${-b * inside} = ${res}.`, 'Menos por menos da más.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: `Restar ${a} − ${b} antes de resolver el corchete.`,
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        const a = randInt(rng, 2, 10);
        const b = randInt(rng, 2, 5);
        const c = randInt(rng, 2, 6);
        const d = randInt(rng, 2, 5);
        const e = randInt(rng, 3, 15);
        const brk = a + b * c;
        const res = brk * -d + e;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'intermedio',
            bloque: 'Corchetes y paréntesis',
            modalidad: 'multipaso',
            expresion_latex: `[${a} - ${b} \\cdot (-${c})] \\cdot (-${d}) + ${e}`,
            expresion_texto: `[${a} - ${b} · (-${c})] · (-${d}) + ${e}`,
            expresion_sympy: `(${a} - ${b}*(-${c}))*(-${d}) + ${e}`,
            pasos: [
              makeStep(1, `[${a} + ${b * c}] \\cdot (-${d}) + ${e}`, `[${a} + ${b * c}] · (-${d}) + ${e}`, 'Producto dentro del corchete', 'mult_div', `−${b} · (−${c}) = +${b * c}.`, `No restes ${a} − ${b} antes de multiplicar.`, 'signos', `${brk}*(-${d}) + ${e}`),
              makeStep(2, `${brk} \\cdot (-${d}) + ${e}`, `${brk} · (-${d}) + ${e}`, 'Cerrar corchete', 'parentesis', `${a} + ${b * c} = ${brk}.`, 'Comprueba la suma interior.', 'jerarquia', `${brk * -d} + ${e}`),
              makeStep(3, `${brk * -d} + ${e} = ${res}`, `${brk * -d} + ${e} = ${res}`, 'Multiplicación y suma final', 'suma_resta', `${brk} · (−${d}) = ${brk * -d}; más ${e} da ${res}.`, 'Más por menos da menos.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Restar dentro del corchete sin priorizar el producto.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        const a = randInt(rng, 2, 12);
        const b = randInt(rng, 2, 10);
        const c = randInt(rng, 3, 14);
        const d = randInt(rng, 1, c - 1);
        const e = randInt(rng, 2, 5);
        const inner = c - d;
        const brk = b - inner;
        const res = a - brk * e;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Corchetes y paréntesis',
            modalidad: 'razonamiento',
            expresion_latex: `${a} - [${b} - (${c} - ${d})] \\cdot ${e}`,
            expresion_texto: `${a} - [${b} - (${c} - ${d})] · ${e}`,
            expresion_sympy: `${a} - (${b} - (${c} - ${d}))*${e}`,
            pasos: [
              makeStep(1, `${a} - [${b} - ${inner}] \\cdot ${e}`, `${a} - [${b} - ${inner}] · ${e}`, 'Paréntesis más interno', 'parentesis', `${c} − ${d} = ${inner}.`, 'No quites el signo menos delante del paréntesis sin cambiar ambos signos.', 'signos', `${a} - (${brk})*${e}`),
              makeStep(2, `${a} - (${brk}) \\cdot ${e}`, `${a} - (${brk}) · ${e}`, 'Resolver corchete', 'parentesis', `${b} − ${inner} = ${brk}.`, 'Atento al signo si el corchete resulta negativo.', 'signos', `${a} - (${brk * e})`),
              makeStep(3, `${res}`, `${res}`, 'Producto y resta final', 'suma_resta', `${brk} · ${e} = ${brk * e}; ${a} − (${brk * e}) = ${res}.`, `No restes ${a} − ${brk} antes de multiplicar por ${e}.`, 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Fallar el cambio de signo anidado o multiplicar antes de cerrar el corchete.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else {
        const div = randInt(rng, 2, 5);
        const q = randInt(rng, 2, 7);
        const a = randInt(rng, 2, 12);
        const b = randInt(rng, 2, 5);
        const c = randInt(rng, 1, 6);
        const target = div * q;
        const d = target + b * c;
        if (d <= 0 || d > 40) continue;
        const res = -a + q;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Corchetes y paréntesis',
            modalidad: 'multipaso',
            expresion_latex: `(-${a}) + [${d} - ${b} \\cdot ${c}] : ${div}`,
            expresion_texto: `(-${a}) + [${d} - ${b} · ${c}] : ${div}`,
            expresion_sympy: `(-${a}) + (${d} - ${b}*${c})/${div}`,
            pasos: [
              makeStep(1, `(-${a}) + [${d} - ${b * c}] : ${div}`, `(-${a}) + [${d} - ${b * c}] : ${div}`, 'Producto dentro del corchete', 'mult_div', `${b} · ${c} = ${b * c}.`, `No restes ${d} − ${b} primero.`, 'jerarquia', `(-${a}) + ${target}/${div}`),
              makeStep(2, `(-${a}) + ${target} : ${div}`, `(-${a}) + ${target} : ${div}`, 'Cerrar corchete', 'parentesis', `${d} − ${b * c} = ${target}.`, 'Divide el resultado completo del corchete.', 'jerarquia', `(-${a}) + ${q}`),
              makeStep(3, `${res}`, `${res}`, 'División y suma final', 'suma_resta', `${target} : ${div} = ${q}; −${a} + ${q} = ${res}.`, 'Revisa el signo de la suma final.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Dividir solo uno de los términos del corchete.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'División exacta en ℤ.' },
          })
        ) && idx++;
      }
    } else if (t === 2) {
      if (sub === 0) {
        const a = pick(rng, [2, 3, 4]);
        const sq = pick(rng, cuadrados);
        const rsq = Math.round(Math.sqrt(sq));
        const p3 = -(a * a * a);
        const brk = p3 + rsq;
        const b = randInt(rng, 2, 5);
        const d = randInt(rng, 2, 6);
        const coc = randInt(rng, 2, 8);
        const num = d * coc;
        const res = brk * -b + coc;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Potencias naturales y raíces',
            modalidad: 'multipaso',
            expresion_latex: `[(-${a})^3 + \\sqrt{${sq}}] \\cdot (-${b}) - (-${num}) : (+${d})`,
            expresion_texto: `[(-${a})³ + √${sq}] · (-${b}) - (-${num}) : (+${d})`,
            expresion_sympy: `((-${a})**3 + sqrt(${sq}))*(-${b}) - (-${num})/${d}`,
            pasos: [
              makeStep(1, `[${p3} + ${rsq}] \\cdot (-${b}) - (-${coc})`, `[${p3} + ${rsq}] · (-${b}) - (-${coc})`, 'Potencia, raíz y cociente', 'potencias', `(−${a})³ = ${p3}, √${sq} = ${rsq} y (−${num}) : (+${d}) = −${coc}.`, 'Exponente impar mantiene el signo negativo.', 'potencias_raices', `(${brk})*(-${b}) + ${coc}`),
              makeStep(2, `${brk * -b} + ${coc} = ${res}`, `${brk * -b} + ${coc} = ${res}`, 'Producto y suma final', 'suma_resta', `(${brk}) · (−${b}) = ${brk * -b} y −(−${coc}) = +${coc}.`, 'No olvides cambiar el signo de −(−c).', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Confundir el signo de la potencia cúbica o del cociente negativo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        const a = randInt(rng, 2, 5);
        const b = randInt(rng, 2, 4);
        const sq1 = pick(rng, cuadrados);
        const sq2 = pick(rng, cuadrados.filter((v) => v !== sq1));
        const r1 = Math.round(Math.sqrt(sq1));
        const r2 = Math.round(Math.sqrt(sq2));
        const c = randInt(rng, 2, 4);
        const res = a * a * b - r1 * c + r2;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'intermedio',
            bloque: 'Potencias naturales y raíces',
            modalidad: 'multipaso',
            expresion_latex: `(-${a})^2 \\cdot ${b} - \\sqrt{${sq1}} \\cdot ${c} + \\sqrt{${sq2}}`,
            expresion_texto: `(-${a})² · ${b} - √${sq1} · ${c} + √${sq2}`,
            expresion_sympy: `(-${a})**2 * ${b} - sqrt(${sq1})*${c} + sqrt(${sq2})`,
            pasos: [
              makeStep(1, `${a * a} \\cdot ${b} - ${r1} \\cdot ${c} + ${r2}`, `${a * a} · ${b} - ${r1} · ${c} + ${r2}`, 'Potencia y raíces exactas', 'potencias', `(−${a})² = ${a * a}, √${sq1} = ${r1} y √${sq2} = ${r2}.`, 'Base negativa con exponente par da positivo.', 'potencias_raices', `${a * a * b} - ${r1 * c} + ${r2}`),
              makeStep(2, `${a * a * b} - ${r1 * c} + ${r2} = ${res}`, `${a * a * b} - ${r1 * c} + ${r2} = ${res}`, 'Productos y sumas finales', 'suma_resta', `Operando de izquierda a derecha obtenemos ${res}.`, 'Multiplica antes de sumar y restar.', 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Poner signo negativo a (−a)² o dividir el radicando entre 2.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Comparación con potencias y raíces exactas
        const a = randInt(rng, 2, 5);
        const sq1 = pick(rng, cuadrados);
        const r1 = Math.round(Math.sqrt(sq1));
        const b = randInt(rng, 2, 4);
        const sq2 = pick(rng, cuadrados.filter((v) => v !== sq1));
        const r2 = Math.round(Math.sqrt(sq2));
        const vA = a * a - r1;
        const vB = b * b * b - r2;
        if (vA === vB) continue;
        const mayor = vA > vB ? 'A' : 'B';
        const diff = Math.abs(vA - vB);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Potencias naturales y raíces',
            modalidad: 'comparacion',
            contexto: `Compara A = (−${a})² − √${sq1} y B = ${b}³ − √${sq2}. ¿Cuál es mayor y en cuántas unidades?`,
            pista: 'Evalúa A y B por separado y resta el menor del mayor.',
            expresion_latex: `(-${a})^2 - \\sqrt{${sq1}} \\; \\text{vs} \\; ${b}^3 - \\sqrt{${sq2}}`,
            expresion_texto: `(-${a})² - √${sq1} vs ${b}³ - √${sq2}`,
            expresion_sympy: `Abs(((-${a})**2 - sqrt(${sq1})) - (${b}**3 - sqrt(${sq2})))`,
            pasos: [
              makeStep(1, `A = ${a * a} - ${r1} = ${vA}`, `A = ${vA}`, 'Evaluar A', 'potencias', `(−${a})² = ${a * a} y √${sq1} = ${r1} → A = ${vA}.`, 'No pongas signo menos a (−a)².', 'signos', `${vA}`),
              makeStep(2, `B = ${b * b * b} - ${r2} = ${vB}`, `B = ${vB}`, 'Evaluar B', 'potencias', `${b}³ = ${b * b * b} y √${sq2} = ${r2} → B = ${vB}.`, 'El cubo multiplica la base 3 veces.', 'potencias_raices', `${vB}`),
              makeStep(3, `\\text{Mayor } ${mayor}\\; (+${diff})`, `Mayor ${mayor} (+${diff})`, 'Comparación final', 'suma_resta', `La diferencia entre ambos es ${diff}.`, 'Comprueba ambos signos.', 'lectura_copiado', `${diff}`),
            ],
            solucion_latex: `${mayor}\\; (+${diff})`,
            solucion_texto: `${mayor} (${vA} vs ${vB}, +${diff})`,
            solucion_sympy: `${diff}`,
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Fallar el signo de (−a)² al comparar con el cubo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Enteros exactos en ℤ.' },
          })
        ) && idx++;
      } else {
        // Inverso con cuadrado y cubo negativo
        const a = pick(rng, [2, 3]);
        const x = randInt(rng, 2, 9);
        const r = -(a * a * a) + x * x;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: 'Potencias naturales y raíces',
            modalidad: 'inverso',
            contexto: `Halla el entero positivo ? tal que (−${a})³ + ?² = ${r}.`,
            pista: 'Calcula (−a)³ primero, pásalo sumando al otro lado y extrae la raíz cuadrada exacta.',
            expresion_latex: `\\sqrt{${r} - (-${a})^3}`,
            expresion_texto: `√(${r} - (-${a})³)`,
            expresion_sympy: `sqrt(${r} - (-${a})**3)`,
            pasos: [
              makeStep(1, `?^2 = ${r} - (${-(a * a * a)}) = ${x * x}`, `?² = ${x * x}`, 'Despejar ?²', 'potencias', `(−${a})³ = −${a * a * a}, luego ?² = ${r} + ${a * a * a} = ${x * x}.`, `No restes ${a * a * a} en lugar de sumarlo.`, 'signos', `${x * x}`),
              makeStep(2, `? = \\sqrt{${x * x}} = ${x}`, `? = ${x}`, 'Raíz cuadrada exacta', 'potencias', `El entero positivo cuyo cuadrado es ${x * x} es ${x}.`, 'No dividas entre 2.', 'potencias_raices', `${x}`),
            ],
            solucion_latex: `${x}`,
            solucion_texto: `${x}`,
            solucion_sympy: `${x}`,
            valor_q_exacto: { num: `${x}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Fallar el signo de (−a)³ al despejar.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Raíz exacta positiva en ℕ.' },
          })
        ) && idx++;
      }
    } else {
      if (sub === 0) {
        const x = randInt(rng, 2, 10);
        const y = randInt(rng, x + 1, 16);
        const a = randInt(rng, 2, 7);
        const extra = randInt(rng, 1, 8);
        const finalRes = -(x - y) - extra;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'trampa',
            bloque: '-a² frente a (-a)²',
            modalidad: 'deteccion_error',
            es_trampa: true,
            expresion_latex: `-(${x} - ${y}) - ${a}^2 + (-${a})^2 - ${extra}`,
            expresion_texto: `-(${x} - ${y}) - ${a}² + (-${a})² - ${extra}`,
            expresion_sympy: `-(${x} - ${y}) - ${a}**2 + (-${a})**2 - ${extra}`,
            pasos: [
              makeStep(1, `${y - x} - ${a * a} + ${a * a} - ${extra}`, `${y - x} - ${a * a} + ${a * a} - ${extra}`, 'Signo menos y cuadrados', 'potencias', `−(${x} − ${y}) = −${x} + ${y} = ${y - x}; −${a}² = −${a * a}; (−${a})² = +${a * a}.`, `−${a}² no es +${a * a}.`, 'signos', `${y - x} - ${extra}`),
              makeStep(2, `${finalRes}`, `${finalRes}`, 'Cancelación y resta final', 'suma_resta', `−${a * a} + ${a * a} = 0 y ${y - x} − ${extra} = ${finalRes}.`, 'Verifica cada signo al copiar.', 'signos', `${finalRes}`),
            ],
            solucion_latex: `${finalRes}`,
            solucion_texto: `${finalRes}`,
            solucion_sympy: `${finalRes}`,
            valor_q_exacto: { num: `${finalRes}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: `Confundir −${a}² con (−${a})².`,
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        const a = randInt(rng, 2, 6);
        const b = randInt(rng, 2, 5);
        const c = randInt(rng, 2, 4);
        const res = -(a * a) * b + a * a - -(c * c * c);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'trampa',
            bloque: '-a² frente a (-a)²',
            modalidad: 'deteccion_error',
            es_trampa: true,
            expresion_latex: `-${a}^2 \\cdot ${b} + (-${a})^2 - (-${c})^3`,
            expresion_texto: `-${a}² · ${b} + (-${a})² - (-${c})³`,
            expresion_sympy: `-${a}**2 * ${b} + (-${a})**2 - (-${c})**3`,
            pasos: [
              makeStep(1, `-${a * a} \\cdot ${b} + ${a * a} - (-${c * c * c})`, `-${a * a} · ${b} + ${a * a} - (-${c * c * c})`, 'Distinguir signos en potencias', 'potencias', `−${a}² = −${a * a}, (−${a})² = +${a * a} y (−${c})³ = −${c * c * c}.`, `No confundas −${a}² con (−${a})².`, 'signos', `${-(a * a * b)} + ${a * a} + ${c * c * c}`),
              makeStep(2, `${-(a * a * b)} + ${a * a} + ${c * c * c} = ${res}`, `${-(a * a * b)} + ${a * a} + ${c * c * c} = ${res}`, 'Producto y sumas finales', 'suma_resta', `Operando con cuidado los signos obtenemos ${res}.`, `Atento a −(−${c * c * c}) = +${c * c * c}.`, 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Aplicar el cuadrado al signo menos cuando no hay paréntesis.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        const a = randInt(rng, 2, 6);
        const b = randInt(rng, 2, 7);
        if (a === b) continue;
        const c = randInt(rng, 2, 5);
        const d = randInt(rng, 1, 6);
        const res = -(a * a) + b * b + c * d;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'intermedio',
            bloque: '-a² frente a (-a)²',
            modalidad: 'deteccion_error',
            es_trampa: true,
            expresion_latex: `-${a}^2 + (-${b})^2 - ${c} \\cdot (-${d})`,
            expresion_texto: `-${a}² + (-${b})² - ${c} · (-${d})`,
            expresion_sympy: `-${a}**2 + (-${b})**2 - ${c}*(-${d})`,
            pasos: [
              makeStep(1, `-${a * a} + ${b * b} + ${c * d}`, `-${a * a} + ${b * b} + ${c * d}`, 'Potencias y producto', 'potencias', `−${a}² = −${a * a}, (−${b})² = +${b * b} y −${c}·(−${d}) = +${c * d}.`, `El exponente 2 de −${a}² solo afecta a ${a}.`, 'signos', `${res}`),
              makeStep(2, `${res}`, `${res}`, 'Sumas en orden', 'suma_resta', `−${a * a} + ${b * b} = ${b * b - a * a}; más ${c * d} da ${res}.`, 'Revisa los signos al sumar enteros.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Igualar −a² con (−a)² cuando las bases son distintas.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      } else {
        // Justificación con exponente impar: (-a)³ = -a³
        const a = randInt(rng, 2, 4);
        const b = randInt(rng, 2, 6);
        const x = randInt(rng, 1, 7);
        const y = randInt(rng, x + 2, 12);
        const res = b * (x - y);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `1ESO-${pad3(idx)}`,
            curso: '1eso',
            dificultad: 'avanzado',
            bloque: '-a² frente a (-a)²',
            modalidad: 'justificacion',
            contexto: `Justifica por qué (−${a})³ − (−${a}³) vale 0 y evalúa toda la expresión.`,
            pista: 'Con exponente impar, el signo negativo sale fuera de la potencia.',
            expresion_latex: `(-${a})^3 - (-${a}^3) + ${b} \\cdot (${x} - ${y})`,
            expresion_texto: `(-${a})³ - (-${a}³) + ${b} · (${x} - ${y})`,
            expresion_sympy: `(-${a})**3 - (-${a}**3) + ${b}*(${x} - ${y})`,
            pasos: [
              makeStep(1, `(-${a * a * a}) - (-${a * a * a}) + ${b} \\cdot (${x - y})`, `(-${a * a * a}) - (-${a * a * a}) + ${b} · (${x - y})`, 'Exponente impar y paréntesis', 'potencias', `(−${a})³ = −${a * a * a} y −${a}³ = −${a * a * a}, luego se anulan al restarse.`, 'En exponente impar (−a)³ y −a³ sí coinciden.', 'signos', `${res}`),
              makeStep(2, `0 + (${res}) = ${res}`, `${res}`, 'Producto final', 'mult_div', `${b} · (${x - y}) = ${res}.`, 'Revisa el signo de la resta interior.', 'signos', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'signos',
            trampa_habitual: 'Aplicar la regla de los exponentes pares también a los cubos.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Entero exacto en ℤ.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

/* =========================== 2.º ESO (100) =========================== */
/* Q, fracciones con signo, generatriz, exponente negativo, notación científica básica, castillos. */
function generar2ESO(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 202);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  const curados: Array<Omit<EjercicioCombinado, 'id' | 'pasos_latex' | 'semilla' | 'dificultad'> & { dificultad: DificultadLegacy }> = [
    {
      curso: '2eso',
      dificultad: 'medio',
      bloque: 'Nivel medio · Fracciones (ℚ)',
      expresion_latex: '\\frac{3}{4} - \\frac{1}{2} \\cdot \\left(\\frac{2}{3} - \\frac{5}{6}\\right)',
      expresion_texto: '3/4 - 1/2 · (2/3 - 5/6)',
      expresion_sympy: 'Rational(3,4) - Rational(1,2)*(Rational(2,3) - Rational(5,6))',
      pasos: [
        makeStep(1, '\\frac{3}{4} - \\frac{1}{2} \\cdot \\left(-\\frac{1}{6}\\right)', '3/4 - 1/2 · (-1/6)', 'Paréntesis con m.c.m. = 6', 'parentesis', '2/3 − 5/6 = 4/6 − 5/6 = −1/6.', 'No restes 3/4 − 1/2 antes del paréntesis.', 'fracciones_mcm', 'Rational(3,4) + Rational(1,12)'),
        makeStep(2, '\\frac{3}{4} + \\frac{1}{12}', '3/4 + 1/12', 'Multiplicación con signos', 'mult_div', '(−1/2) · (−1/6) = +1/12.', 'Menos por menos es más; no dejes −1/12.', 'signos', 'Rational(3,4) + Rational(1,12)'),
        makeStep(3, '\\frac{9 + 1}{12} = \\frac{10}{12} = \\frac{5}{6}', '(9 + 1)/12 = 10/12 = 5/6', 'Común denominador y simplificación', 'suma_resta', 'm.c.m.(4, 12) = 12; simplificamos 10/12 entre 2 hasta 5/6.', 'Deja siempre la fracción irreducible.', 'fracciones_mcm', 'Rational(5,6)'),
      ],
      solucion_latex: '\\frac{5}{6}',
      solucion_texto: '5/6',
      solucion_sympy: 'Rational(5,6)',
      valor_q_exacto: { num: '5', den: '6' },
      categoria_principal: 'fracciones_mcm',
      trampa_habitual: 'Restar antes de multiplicar o fallar el signo de (−1/2)·(−1/6).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Fracción irreducible en ℚ.' },
    },
    {
      curso: '2eso',
      dificultad: 'avanzado',
      bloque: 'Nivel avanzado · Exponente negativo',
      expresion_latex: '\\frac{2^{-2} \\cdot 3^3}{6^2} : \\left(\\frac{3}{2}\\right)^{-1}',
      expresion_texto: '((2^(-2) · 3³) / 6²) : (3/2)^(-1)',
      expresion_sympy: '(2**(-2)*3**3 / 6**2) / (Rational(3,2)**(-1))',
      pasos: [
        makeStep(1, '\\frac{\\frac{27}{4}}{36} : \\frac{2}{3}', '(27/4) / 36 : (2/3)', 'Exponentes negativos y potencias', 'potencias', '2⁻² = 1/4, 3³ = 27, 6² = 36 y (3/2)⁻¹ = 2/3.', '2⁻² no vale −4.', 'potencias_raices', 'Rational(27,144) * Rational(3,2)'),
        makeStep(2, '\\frac{27}{144} \\cdot \\frac{3}{2}', '(27/144) · (3/2)', 'Producto por el inverso', 'mult_div', '(27/4) : 36 = 27/144 y dividir entre 2/3 es multiplicar por 3/2.', 'No dejes 2/3 sin invertir.', 'fracciones_mcm', 'Rational(81,288)'),
        makeStep(3, '\\frac{81}{288} = \\frac{9}{32}', '81/288 = 9/32', 'Simplificación por MCD = 9', 'mult_div', 'Dividimos numerador y denominador entre 9 para obtener 9/32 irreducible.', 'Simplifica siempre antes de terminar.', 'fracciones_mcm', 'Rational(9,32)'),
      ],
      solucion_latex: '\\frac{9}{32}',
      solucion_texto: '9/32',
      solucion_sympy: 'Rational(9,32)',
      valor_q_exacto: { num: '9', den: '32' },
      categoria_principal: 'potencias_raices',
      trampa_habitual: 'Confundir 2⁻² con −4 u olvidar invertir el divisor.',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Bases distintas de cero.' },
    },
    {
      curso: '2eso',
      dificultad: 'trampa',
      bloque: 'Trampa · Fracción generatriz',
      expresion_latex: '0{,}\\overline{3} + 0{,}1\\overline{6} - \\frac{1}{2}',
      expresion_texto: '0,3̂ + 0,16̂ - 1/2',
      expresion_sympy: 'Rational(1,3) + Rational(1,6) - Rational(1,2)',
      pasos: [
        makeStep(1, '\\frac{3}{9} + \\frac{15}{90} - \\frac{1}{2} = \\frac{1}{3} + \\frac{1}{6} - \\frac{1}{2}', '1/3 + 1/6 - 1/2', 'Generatriz pura y mixta', 'parentesis', '0,3̂ = 3/9 = 1/3 y 0,16̂ = (16 − 1)/90 = 15/90 = 1/6.', 'No redondees a 0,33 ni 0,17.', 'fracciones_mcm', 'Rational(1,3) + Rational(1,6) - Rational(1,2)'),
        makeStep(2, '\\frac{2 + 1 - 3}{6} = 0', '(2 + 1 - 3)/6 = 0', 'Común denominador 6', 'suma_resta', '2/6 + 1/6 − 3/6 = 0.', 'En decimal redondeado saldría 0,00 mal aproximado.', 'fracciones_mcm', '0'),
      ],
      solucion_latex: '0',
      solucion_texto: '0',
      solucion_sympy: '0',
      valor_q_exacto: { num: '0', den: '1' },
      categoria_principal: 'fracciones_mcm',
      trampa_habitual: 'Truncar decimales periódicos en lugar de calcular su generatriz.',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Racional exacto.' },
    },
    {
      curso: '2eso',
      dificultad: 'trampa',
      bloque: 'División por cero',
      expresion_latex: '(3 - 3)^{-2}',
      expresion_texto: '(3 - 3)^(-2)',
      expresion_sympy: '(3 - 3)**(-2)',
      pasos: [
        makeStep(1, '0^{-2} = \\frac{1}{0^2} = \\frac{1}{0}', '0^(-2) = 1/0', 'Control de división por cero', 'potencias', 'Base 0 con exponente negativo implica dividir entre 0, lo cual es imposible en ℝ.', '0⁻² no es 0 ni 1.', 'potencias_raices', 'zoo'),
      ],
      solucion_latex: '\\text{No existe (división por 0)}',
      solucion_texto: 'No existe (división por 0)',
      solucion_sympy: 'zoo',
      categoria_principal: 'potencias_raices',
      trampa_habitual: 'Pensar que 0⁻² vale 0.',
      origen: 'curado',
      control_dominio: { tipo: 'division_cero', detalle: '0⁻² implica dividir entre 0.' },
    },
  ];

  curados.forEach((c) => out.push(finalizeExercise({ ...c, id: `2ESO-${pad3(idx++)}` })));

  const seen = seedSeenForCourse('2eso', out);
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE['2eso'] && attempts < 5000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 4;
    const sub = Math.floor(slot / 4) % 4;
    if (t === 0) {
      if (sub === 0) {
        const f1 = ExactFrac.of(randInt(rng, 1, 5), pick(rng, [2, 3, 4, 5, 6]));
        const f2 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 4, 5]));
        const f3 = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [2, 3, 5, 6]));
        const f4 = ExactFrac.of(randInt(rng, 2, 7), pick(rng, [3, 4, 5, 6]));
        if (f3.equals(f4)) continue;
        const par = f3.sub(f4);
        const prod = f2.mul(par);
        const res = f1.sub(prod);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'medio',
            bloque: 'Fracciones con signo (ℚ)',
            modalidad: 'multipaso',
            expresion_latex: `${f1.toLatex()} - ${f2.toLatex()} \\cdot \\left(${f3.toLatex()} - ${f4.toLatex()}\\right)`,
            expresion_texto: `${f1.toText()} - ${f2.toText()} · (${f3.toText()} - ${f4.toText()})`,
            expresion_sympy: `${f1.toSymPy()} - ${f2.toSymPy()}*(${f3.toSymPy()} - ${f4.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.toLatex()} - ${f2.toLatex()} \\cdot ${par.toLatex(true)}`, `${f1.toText()} - ${f2.toText()} · ${par.toText(true)}`, 'Paréntesis primero', 'parentesis', `Con m.c.m. resolvemos ${f3.toText()} − ${f4.toText()} = ${par.toText()}.`, `No restes ${f1.toText()} − ${f2.toText()} antes.`, 'fracciones_mcm', `${f1.toSymPy()} - (${prod.toSymPy()})`),
              makeStep(2, `${f1.toLatex()} - ${prod.toLatex(true)}`, `${f1.toText()} - ${prod.toText(true)}`, 'Multiplicación de fracciones', 'mult_div', `Multiplicamos ${f2.toText()} · (${par.toText()}) = ${prod.toText()}.`, 'Atención al signo del producto.', 'signos', res.toSymPy()),
              makeStep(3, res.toLatex(), res.toText(), 'Resta y simplificación', 'suma_resta', `Reducimos a común denominador y simplificamos hasta ${res.toText()}.`, 'Entrega siempre fracción irreducible.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Restar antes de multiplicar o descuidar el signo negativo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // División de fracciones con paréntesis
        const f1 = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [2, 3, 4, 5]));
        const f2 = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [3, 4, 5, 6]));
        const f3 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 5]));
        const f4 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 4, 6]));
        const par = f1.sub(f2);
        if (par.num === 0n) continue;
        const quot = par.div(f3);
        const res = quot.add(f4);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'intermedio',
            bloque: 'Fracciones con signo (ℚ)',
            modalidad: 'multipaso',
            expresion_latex: `\\left(${f1.toLatex()} - ${f2.toLatex()}\\right) : ${f3.toLatex()} + ${f4.toLatex()}`,
            expresion_texto: `(${f1.toText()} - ${f2.toText()}) : (${f3.toText()}) + ${f4.toText()}`,
            expresion_sympy: `(${f1.toSymPy()} - ${f2.toSymPy()}) / (${f3.toSymPy()}) + ${f4.toSymPy()}`,
            pasos: [
              makeStep(1, `${par.toLatex(true)} : ${f3.toLatex()} + ${f4.toLatex()}`, `${par.toText(true)} : (${f3.toText()}) + ${f4.toText()}`, 'Resta interior del paréntesis', 'parentesis', `${f1.toText()} − ${f2.toText()} = ${par.toText()}.`, 'No dividas término a término olvidando el paréntesis.', 'fracciones_mcm', `${quot.toSymPy()} + ${f4.toSymPy()}`),
              makeStep(2, `${quot.toLatex()} + ${f4.toLatex()}`, `${quot.toText()} + ${f4.toText()}`, 'División por el inverso', 'mult_div', `Multiplicamos por el inverso de ${f3.toText()} y obtenemos ${quot.toText()}.`, 'No inviertas el dividendo.', 'fracciones_mcm', res.toSymPy()),
              makeStep(3, res.toLatex(), res.toText(), 'Suma final irreducible', 'suma_resta', `Simplificamos hasta ${res.toText()}.`, 'Entrega siempre fracción irreducible.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Invertir la fracción equivocada al dividir o no respetar el signo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Inverso en ℚ
        const f1 = ExactFrac.of(randInt(rng, 2, 5), pick(rng, [3, 4, 5, 6]));
        const f2 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 4]));
        const x = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [2, 3, 5]));
        const r = f1.sub(f2.mul(x));
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Fracciones con signo (ℚ)',
            modalidad: 'inverso',
            contexto: `Halla la fracción irreducible ? que verifica ${f1.toText()} − (${f2.toText()}) · ? = ${r.toText()}.`,
            pista: 'Despeja el producto restando y divide entre el coeficiente.',
            expresion_latex: `\\left(${f1.toLatex()} - ${r.toLatex(true)}\\right) : ${f2.toLatex()}`,
            expresion_texto: `(${f1.toText()} - ${r.toText(true)}) : (${f2.toText()})`,
            expresion_sympy: `(${f1.toSymPy()} - (${r.toSymPy()})) / (${f2.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.sub(r).toLatex()} : ${f2.toLatex()}`, `${f1.sub(r).toText()} : (${f2.toText()})`, 'Aislar el término con incógnita', 'parentesis', `(${f2.toText()}) · ? = ${f1.toText()} − (${r.toText()}) = ${f1.sub(r).toText()}.`, 'Atención al doble signo si el término derecho es negativo.', 'signos', x.toSymPy()),
              makeStep(2, x.toLatex(), x.toText(), 'Dividir entre la fracción', 'mult_div', `Multiplicamos por el inverso de ${f2.toText()} y simplificamos: ${x.toText()}.`, 'Comprueba sustituyendo en la igualdad inicial.', 'fracciones_mcm', x.toSymPy()),
            ],
            solucion_latex: x.toLatex(),
            solucion_texto: x.toText(),
            solucion_sympy: x.toSymPy(),
            valor_q_exacto: x.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Fallar el signo al restar un resultado negativo o no invertir al dividir.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else {
        // Error detection en fracciones con signo
        const f1 = ExactFrac.of(randInt(rng, 2, 5), pick(rng, [3, 4, 5]));
        const f2 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 4, 6]));
        const f3 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 5]));
        const real = f1.sub(f2.mul(f3));
        const mal = f1.sub(f2).mul(f3);
        if (real.equals(mal)) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'intermedio',
            bloque: 'Fracciones con signo (ℚ)',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `Un alumno resolvió ${f1.toText()} − (${f2.toText()}) · (${f3.toText()}) restando primero las dos primeras fracciones y obtuvo ${mal.toText()}. Corrige el fallo.`,
            pista: 'La multiplicación tiene prioridad sobre la resta incluso con fracciones.',
            expresion_latex: `${f1.toLatex()} - ${f2.toLatex()} \\cdot ${f3.toLatex()}`,
            expresion_texto: `${f1.toText()} - ${f2.toText()} · ${f3.toText()}`,
            expresion_sympy: `${f1.toSymPy()} - (${f2.toSymPy()})*(${f3.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.toLatex()} - ${f2.mul(f3).toLatex()}`, `${f1.toText()} - ${f2.mul(f3).toText()}`, 'Multiplicación primero', 'mult_div', `${f2.toText()} · ${f3.toText()} = ${f2.mul(f3).toText()}.`, `No restes ${f1.toText()} − ${f2.toText()} antes de multiplicar.`, 'jerarquia', real.toSymPy()),
              makeStep(2, real.toLatex(), real.toText(), 'Resta irreducible', 'suma_resta', `El resultado verdadero es ${real.toText()} (muy distinto de ${mal.toText()}).`, 'Simplifica siempre al final.', 'fracciones_mcm', real.toSymPy()),
            ],
            solucion_latex: real.toLatex(),
            solucion_texto: real.toText(),
            solucion_sympy: real.toSymPy(),
            valor_q_exacto: real.toSerialized(),
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Operar en orden de lectura sin respetar la jerarquía multiplicativa.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      if (sub === 0) {
        const ent = randInt(rng, 0, 2);
        const per = randInt(rng, 1, 8);
        const mix = rng() > 0.45;
        const ante = mix ? String(randInt(rng, 1, 6)) : '';
        const fGen = ExactFrac.fromRepeatingDecimal(ent, ante, String(per));
        const f2 = ExactFrac.of(randInt(rng, 1, 5), pick(rng, [2, 3, 4, 5, 6]));
        const res = fGen.add(f2);
        const decTex = mix ? `${ent},${ante}\\overline{${per}}` : `${ent},\\overline{${per}}`;
        const decTxt = mix ? `${ent},${ante}${per}̂` : `${ent},${per}̂`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'medio',
            bloque: 'Fracción generatriz',
            modalidad: 'multipaso',
            expresion_latex: `${decTex.replace(',', '{,}')} + ${f2.toLatex()}`,
            expresion_texto: `${decTxt} + ${f2.toText()}`,
            expresion_sympy: `${fGen.toSymPy()} + ${f2.toSymPy()}`,
            pasos: [
              makeStep(1, `${fGen.toLatex()} + ${f2.toLatex()}`, `${fGen.toText()} + ${f2.toText()}`, 'Paso a generatriz irreducible', 'parentesis', `${decTxt} equivale exactamente a ${fGen.toText()}.`, 'No aproximes con decimales truncados.', 'fracciones_mcm', `${fGen.toSymPy()} + ${f2.toSymPy()}`),
              makeStep(2, res.toLatex(), res.toText(), 'Suma exacta con m.c.m.', 'suma_resta', `Resultado irreducible: ${res.toText()}.`, 'Comprueba el número de nueves y ceros del denominador.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Redondear el decimal periódico.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Resta de periódico puro y mixto
        const ent1 = randInt(rng, 1, 3);
        const per1 = randInt(rng, 1, 8);
        const ent2 = randInt(rng, 0, ent1 - 1);
        const ante2 = String(randInt(rng, 1, 5));
        const per2 = randInt(rng, 1, 8);
        const f1 = ExactFrac.fromRepeatingDecimal(ent1, '', String(per1));
        const f2 = ExactFrac.fromRepeatingDecimal(ent2, ante2, String(per2));
        if (f1.equals(f2)) continue;
        const res = f1.sub(f2);
        const d1Tex = `${ent1}{,}\\overline{${per1}}`;
        const d2Tex = `${ent2}{,}${ante2}\\overline{${per2}}`;
        const d1Txt = `${ent1},${per1}̂`;
        const d2Txt = `${ent2},${ante2}${per2}̂`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Fracción generatriz',
            modalidad: 'multipaso',
            expresion_latex: `${d1Tex} - ${d2Tex}`,
            expresion_texto: `${d1Txt} - ${d2Txt}`,
            expresion_sympy: `${f1.toSymPy()} - (${f2.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.toLatex()} - ${f2.toLatex()}`, `${f1.toText()} - ${f2.toText()}`, 'Convertir ambos a generatriz', 'parentesis', `${d1Txt} = ${f1.toText()} y ${d2Txt} = ${f2.toText()}.`, 'En el mixto van tantos nueves como cifras periódicas y tantos ceros como anteperiódicas.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Resta exacta irreducible', 'suma_resta', `Con denominador común obtenemos ${res.toText()}.`, 'No restes los periodos cifra a cifra.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Confundir el denominador 9 con 90 entre periódico puro y mixto.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Producto de periódico por fracción
        const ent = randInt(rng, 0, 2);
        const per = randInt(rng, 1, 8);
        const ante = rng() > 0.5 ? String(randInt(rng, 1, 4)) : '';
        const f1 = ExactFrac.fromRepeatingDecimal(ent, ante, String(per));
        const f2 = ExactFrac.of(randInt(rng, 2, 6), pick(rng, [3, 5, 7, 9]));
        if (f2.num === f2.den) continue;
        const res = f1.mul(f2);
        const decTex = ante ? `${ent}{,}${ante}\\overline{${per}}` : `${ent}{,}\\overline{${per}}`;
        const decTxt = ante ? `${ent},${ante}${per}̂` : `${ent},${per}̂`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Fracción generatriz',
            modalidad: 'multipaso',
            expresion_latex: `${decTex} \\cdot ${f2.toLatex()}`,
            expresion_texto: `${decTxt} · ${f2.toText()}`,
            expresion_sympy: `(${f1.toSymPy()})*(${f2.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.toLatex()} \\cdot ${f2.toLatex()}`, `${f1.toText()} · ${f2.toText()}`, 'Paso a generatriz', 'parentesis', `${decTxt} = ${f1.toText()}.`, 'Multiplicar un decimal periódico redondeado introduce error.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Producto y simplificación', 'mult_div', `Simplificando el producto obtenemos ${res.toText()}.`, 'Simplifica antes o después de multiplicar.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Redondear el decimal periódico antes de multiplicar.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else {
        // Comparación exacta decimal periódico vs fracción
        const ent = randInt(rng, 0, 1);
        const per = pick(rng, [1, 2, 3, 4, 5, 6, 7, 8]);
        const f1 = ExactFrac.fromRepeatingDecimal(ent, '', String(per));
        const d2 = pick(rng, [3, 4, 5, 6, 8, 9, 10]);
        const n2 = randInt(rng, 1, d2 + 2);
        const f2 = ExactFrac.of(n2, d2);
        if (f1.equals(f2)) continue;
        const decTex = `${ent}{,}\\overline{${per}}`;
        const decTxt = `${ent},${per}̂`;
        const mayorTxt = f1.num * f2.den > f2.num * f1.den ? decTxt : f2.toText();
        const menorTxt = mayorTxt === decTxt ? f2.toText() : decTxt;
        const diff = f1.sub(f2).abs();
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'intermedio',
            bloque: 'Fracción generatriz',
            modalidad: 'comparacion',
            contexto: `¿Cuál es mayor: ${decTxt} o ${f2.toText()}? Pasa el periódico a fracción generatriz antes de comparar.`,
            pista: `${decTxt} se convierte exactamente con denominador 9.`,
            expresion_latex: `${decTex} \\; \\text{vs} \\; ${f2.toLatex()}`,
            expresion_texto: `${decTxt} vs ${f2.toText()}`,
            expresion_sympy: `Abs(${f1.toSymPy()} - ${f2.toSymPy()})`,
            pasos: [
              makeStep(1, `${f1.toLatex()} \\; \\text{vs} \\; ${f2.toLatex()}`, `${f1.toText()} vs ${f2.toText()}`, 'Fracción generatriz exacta', 'parentesis', `${decTxt} = ${f1.toText()}.`, 'No compares truncando el periodo.', 'fracciones_mcm', diff.toSymPy()),
              makeStep(2, `${mayorTxt} > ${menorTxt}`, `${mayorTxt} > ${menorTxt} (diferencia ${diff.toText()})`, 'Comparación exacta', 'suma_resta', `La diferencia exacta es ${diff.toText()}.`, 'Reduce a denominador común.', 'fracciones_mcm', diff.toSymPy()),
            ],
            solucion_latex: `${mayorTxt.replace(',', '{,}')} > ${menorTxt.replace(',', '{,}')}`,
            solucion_texto: `${mayorTxt} > ${menorTxt}`,
            solucion_sympy: diff.toSymPy(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Comparar con una aproximación decimal truncada.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      }
    } else if (t === 2) {
      // Exponentes negativos: PROHIBIDA base 1 o fracciones equivalentes a 1
      if (sub === 0) {
        const f1 = ExactFrac.of(randInt(rng, 2, 5), randInt(rng, 2, 5));
        const f2 = ExactFrac.of(randInt(rng, 2, 6), randInt(rng, 1, 5));
        if (f1.equals(ExactFrac.of(1, 1)) || f2.equals(ExactFrac.of(1, 1))) continue;
        if (f1.equals(f2)) continue;
        const p1 = f1.pow(-2);
        const p2 = f2.pow(-1);
        const res = p1.sub(p2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Exponentes negativos',
            modalidad: 'multipaso',
            expresion_latex: `\\left(${f1.toLatex()}\\right)^{-2} - \\left(${f2.toLatex()}\\right)^{-1}`,
            expresion_texto: `(${f1.toText()})^(-2) - (${f2.toText()})^(-1)`,
            expresion_sympy: `(${f1.toSymPy()})**(-2) - (${f2.toSymPy()})**(-1)`,
            pasos: [
              makeStep(1, `${p1.toLatex()} - ${p2.toLatex()}`, `${p1.toText()} - ${p2.toText()}`, 'Inversión y potencias', 'potencias', 'Invertimos cada base y aplicamos exponentes positivos.', 'Un exponente negativo no convierte el número en negativo.', 'potencias_raices', `${p1.toSymPy()} - ${p2.toSymPy()}`),
              makeStep(2, res.toLatex(), res.toText(), 'Resta con m.c.m.', 'suma_resta', `Simplificamos hasta ${res.toText()}.`, 'Simplifica numerador y denominador por su MCD.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Creer que el exponente negativo cambia el signo de la base.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Bases distintas de 0 y de 1.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Propiedades de potencias de igual base con exponente negativo
        const n = randInt(rng, 2, 5);
        const d = randInt(rng, 2, 5);
        const f = ExactFrac.of(n, d);
        if (f.equals(ExactFrac.of(1, 1))) continue;
        const e1 = -randInt(rng, 2, 4);
        const e2 = randInt(rng, 1, 5);
        const eSum = e1 + e2;
        if (eSum === 0 || Math.abs(eSum) > 3) continue;
        const res = f.pow(eSum);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'intermedio',
            bloque: 'Exponentes negativos',
            modalidad: 'razonamiento',
            expresion_latex: `\\left(${f.toLatex()}\\right)^{${e1}} \\cdot \\left(${f.toLatex()}\\right)^{${e2}}`,
            expresion_texto: `(${f.toText()})^(${e1}) · (${f.toText()})^${e2}`,
            expresion_sympy: `(${f.toSymPy()})**(${e1}) * (${f.toSymPy()})**(${e2})`,
            pasos: [
              makeStep(1, `\\left(${f.toLatex()}\\right)^{${e1} + ${e2}} = \\left(${f.toLatex()}\\right)^{${eSum}}`, `(${f.toText()})^(${eSum})`, 'Sumar exponentes de igual base', 'potencias', `Al multiplicar potencias de igual base sumamos los exponentes: (${e1}) + ${e2} = ${eSum}.`, 'No multipliques las bases entre sí ni multipliques los exponentes.', 'potencias_raices', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), eSum < 0 ? 'Invertir y elevar' : 'Calcular potencia', 'potencias', `Evaluamos la potencia exacta: ${res.toText()}.`, 'Un exponente negativo invierte la base.', 'potencias_raices', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Multiplicar los exponentes en lugar de sumarlos.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Base racional distinta de 0 y 1.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Bases negativas y exponente negativo
        const b1 = randInt(rng, 2, 4);
        const b2 = randInt(rng, 2, 4);
        if (b1 === b2) continue;
        const p1 = ExactFrac.of(-b1, 1).pow(-2);
        const p2 = ExactFrac.of(-b2, 1).pow(-3);
        const res = p1.add(p2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Exponentes negativos',
            modalidad: 'multipaso',
            expresion_latex: `(-${b1})^{-2} + (-${b2})^{-3}`,
            expresion_texto: `(-${b1})^(-2) + (-${b2})^(-3)`,
            expresion_sympy: `(-${b1})**(-2) + (-${b2})**(-3)`,
            pasos: [
              makeStep(1, `${p1.toLatex()} + ${p2.toLatex(true)}`, `${p1.toText()} + ${p2.toText(true)}`, 'Invertir respetando paridad', 'potencias', `(−${b1})⁻² = 1/(−${b1})² = ${p1.toText()} y (−${b2})⁻³ = 1/(−${b2})³ = ${p2.toText()}.`, 'El signo de la base depende de la paridad del exponente, no de su signo.', 'signos', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Suma con m.c.m.', 'suma_resta', `Reducimos a común denominador y simplificamos: ${res.toText()}.`, 'Entrega la fracción irreducible.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Confundir (−a)⁻ⁿ con −aⁿ.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Bases no nulas distintas de ±1.' },
          })
        ) && idx++;
      } else {
        // Detección de error: a^(-n) no es -a^n
        const a = randInt(rng, 2, 5);
        const e = pick(rng, [2, 3]);
        const real = ExactFrac.of(a, 1).pow(-e);
        const falso = -Math.pow(a, e);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'intermedio',
            bloque: 'Exponentes negativos',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `En un examen aparece ${a}^(−${e}) = ${falso}. Explica por qué es falso y escribe el valor exacto.`,
            pista: `a^(−n) significa 1 / aⁿ, nunca −(aⁿ).`,
            expresion_latex: `${a}^{-${e}}`,
            expresion_texto: `${a}^(-${e})`,
            expresion_sympy: `${a}**(-${e})`,
            pasos: [
              makeStep(1, `\\frac{1}{${a}^{${e}}} = ${real.toLatex()}`, `1 / ${a}^${e} = ${real.toText()}`, 'Definición de exponente negativo', 'potencias', `Invertimos la base positiva ${a}: obtenemos ${real.toText()} (> 0), nunca ${falso}.`, 'Un exponente negativo jamás cambia el signo de una base positiva.', 'potencias_raices', real.toSymPy()),
            ],
            solucion_latex: real.toLatex(),
            solucion_texto: real.toText(),
            solucion_sympy: real.toSymPy(),
            valor_q_exacto: real.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Confundir el signo negativo del exponente con el signo del resultado.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Base natural mayor que 1.' },
          })
        ) && idx++;
      }
    } else {
      // Castillo de fracciones variado
      if (sub === 0) {
        const a = randInt(rng, 1, 4);
        const b = randInt(rng, 1, 5);
        const c = pick(rng, [2, 3, 4, 5]);
        const d = randInt(rng, 2, 5);
        const e = randInt(rng, 1, 4);
        const f = pick(rng, [2, 3, 4, 5]);
        const numF = ExactFrac.of(a, 1).add(ExactFrac.of(b, c));
        const denF = ExactFrac.of(d, 1).sub(ExactFrac.of(e, f));
        if (denF.num === 0n) continue;
        const res = numF.div(denF);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Castillo de fracciones',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${a} + \\frac{${b}}{${c}}}{${d} - \\frac{${e}}{${f}}}`,
            expresion_texto: `(${a} + ${b}/${c}) / (${d} - ${e}/${f})`,
            expresion_sympy: `(${a} + Rational(${b},${c})) / (${d} - Rational(${e},${f}))`,
            pasos: [
              makeStep(1, `\\frac{${numF.toLatex()}}{${denF.toLatex()}}`, `(${numF.toText()}) / (${denF.toText()})`, 'Numerador y denominador por separado', 'parentesis', `Arriba: ${numF.toText()}; abajo: ${denF.toText()}.`, 'No simplifiques términos sueltos cruzando sumas o restas.', 'fracciones_mcm', `${numF.toSymPy()} / (${denF.toSymPy()})`),
              makeStep(2, res.toLatex(), res.toText(), 'División de fracciones', 'mult_div', `Multiplicamos ${numF.toText()} por el inverso de ${denF.toText()}: ${res.toText()}.`, 'No inviertas la fracción del numerador.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Invertir la fracción equivocada en el castillo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador no nulo.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Fracción continua de 2 niveles: a + 1 / (b + c/d)
        const a = randInt(rng, 1, 4);
        const b = randInt(rng, 1, 4);
        const c = randInt(rng, 1, 3);
        const d = pick(rng, [2, 3, 4, 5]);
        const denF = ExactFrac.of(b, 1).add(ExactFrac.of(c, d));
        const invF = ExactFrac.of(1, 1).div(denF);
        const res = ExactFrac.of(a, 1).add(invF);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Castillo de fracciones',
            modalidad: 'multipaso',
            expresion_latex: `${a} + \\frac{1}{${b} + \\frac{${c}}{${d}}}`,
            expresion_texto: `${a} + 1 / (${b} + ${c}/${d})`,
            expresion_sympy: `${a} + 1 / (${b} + Rational(${c},${d}))`,
            pasos: [
              makeStep(1, `${a} + \\frac{1}{${denF.toLatex()}}`, `${a} + 1 / (${denF.toText()})`, 'Denominador inferior primero', 'parentesis', `${b} + ${c}/${d} = ${denF.toText()}.`, 'Empieza siempre por el nivel más profundo.', 'fracciones_mcm', `${a} + ${invF.toSymPy()}`),
              makeStep(2, `${a} + ${invF.toLatex()} = ${res.toLatex()}`, `${a} + ${invF.toText()} = ${res.toText()}`, 'Invertir y sumar', 'suma_resta', `1 / (${denF.toText()}) = ${invF.toText()}; al sumar ${a} queda ${res.toText()}.`, 'No olvides invertir la fracción inferior.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Intentar operar de arriba hacia abajo sin resolver primero el piso inferior.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador no nulo.' },
          })
        ) && idx++;
      } else {
        // Dos fracciones arriba y dos abajo
        const f1 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 4]));
        const f2 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [3, 4, 5]));
        const f3 = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [2, 3, 5]));
        const f4 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 4, 6]));
        const numF = f1.sub(f2);
        const denF = f3.add(f4);
        if (numF.num === 0n || denF.num === 0n) continue;
        const res = numF.div(denF);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `2ESO-${pad3(idx)}`,
            curso: '2eso',
            dificultad: 'avanzado',
            bloque: 'Castillo de fracciones',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${f1.toLatex()} - ${f2.toLatex()}}{${f3.toLatex()} + ${f4.toLatex()}}`,
            expresion_texto: `(${f1.toText()} - ${f2.toText()}) / (${f3.toText()} + ${f4.toText()})`,
            expresion_sympy: `(${f1.toSymPy()} - ${f2.toSymPy()}) / (${f3.toSymPy()} + ${f4.toSymPy()})`,
            pasos: [
              makeStep(1, `\\frac{${numF.toLatex()}}{${denF.toLatex()}}`, `(${numF.toText()}) / (${denF.toText()})`, 'Operar numerador y denominador', 'parentesis', `Numerador = ${numF.toText()} y denominador = ${denF.toText()}.`, 'No taches fracciones entre una resta y una suma.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Cociente final irreducible', 'mult_div', `Dividiendo ambas fracciones obtenemos ${res.toText()}.`, 'Vigila el signo del cociente.', 'signos', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Cancelar fracciones a través de sumas o restas.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador no nulo.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

/* =========================== 3.º ESO (100) =========================== */
/* R, radicales, exponentes fraccionarios, notación científica avanzada. SIN racionalización de binomios ni logaritmos. */
function generar3ESO(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 303);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  const curados: Array<Omit<EjercicioCombinado, 'id' | 'pasos_latex' | 'semilla' | 'dificultad'> & { dificultad: DificultadLegacy }> = [
    {
      curso: '3eso',
      dificultad: 'medio',
      bloque: 'Radicales semejantes',
      expresion_latex: '3\\sqrt{12} - 2\\sqrt{27} + \\sqrt{75}',
      expresion_texto: '3√12 - 2√27 + √75',
      expresion_sympy: '3*sqrt(12) - 2*sqrt(27) + sqrt(75)',
      pasos: [
        makeStep(1, '3(2\\sqrt{3}) - 2(3\\sqrt{3}) + 5\\sqrt{3}', '3(2√3) - 2(3√3) + 5√3', 'Extracción de factores', 'potencias', '√12 = 2√3, √27 = 3√3 y √75 = 5√3.', 'No sumes los radicandos: √12 − √27 + √75 no se junta dentro de una raíz.', 'notacion_radicales_log', '6*sqrt(3) - 6*sqrt(3) + 5*sqrt(3)'),
        makeStep(2, '6\\sqrt{3} - 6\\sqrt{3} + 5\\sqrt{3} = 5\\sqrt{3}', '6√3 - 6√3 + 5√3 = 5√3', 'Agrupar semejantes', 'suma_resta', '6 − 6 + 5 = 5 multiplicando a √3.', 'No olvides multiplicar cada factor extraído por su coeficiente exterior.', 'notacion_radicales_log', '5*sqrt(3)'),
      ],
      solucion_latex: '5\\sqrt{3}',
      solucion_texto: '5√3',
      solucion_sympy: '5*sqrt(3)',
      categoria_principal: 'notacion_radicales_log',
      trampa_habitual: 'Aplicar la falsa distributiva √(a + b) = √a + √b.',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos en ℝ.' },
    },
    {
      curso: '3eso',
      dificultad: 'avanzado',
      bloque: 'Potencias fraccionarias',
      expresion_latex: '\\frac{8^{2/3} \\cdot \\sqrt{2}}{4^{-1/2}}',
      expresion_texto: '(8^(2/3) · √2) / 4^(-1/2)',
      expresion_sympy: '(8**(Rational(2,3)) * sqrt(2)) / (4**(Rational(-1,2)))',
      pasos: [
        makeStep(1, '\\frac{(2^3)^{2/3} \\cdot 2^{1/2}}{(2^2)^{-1/2}}', '((2³)^(2/3) · 2^(1/2)) / ((2²)^(-1/2))', 'Expresar en base 2 y exponente fraccionario', 'potencias', '8 = 2³, √2 = 2^(1/2) y 4 = 2².', 'No operes bases distintas 8, 2 y 4 sin factorizar.', 'potencias_raices', '2**2 * 2**(Rational(1,2)) / 2**(-1)'),
        makeStep(2, '\\frac{2^2 \\cdot 2^{1/2}}{2^{-1}} = 2^{2 + 1/2 - (-1)}', '(2² · 2^(1/2)) / 2^(-1) = 2^(7/2)', 'Propiedades de potencias', 'potencias', '2 + 1/2 − (−1) = 2 + 1/2 + 1 = 7/2.', 'Atento al restar el exponente negativo −1 del denominador.', 'signos', '2**(Rational(7,2))'),
        makeStep(3, '2^{7/2} = \\sqrt{2^7} = 8\\sqrt{2}', '2^(7/2) = √(2⁷) = 8√2', 'Simplificación en radical', 'potencias', 'Extraemos 2³ = 8 de √(2⁷) y queda 8√2.', 'No dejes exponentes fraccionarios impropios sin simplificar el radical.', 'notacion_radicales_log', '8*sqrt(2)'),
      ],
      solucion_latex: '8\\sqrt{2}',
      solucion_texto: '8√2',
      solucion_sympy: '8*sqrt(2)',
      categoria_principal: 'potencias_raices',
      trampa_habitual: 'Fallar el signo al subir 2⁻¹ del denominador al numerador.',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Bases positivas en ℝ.' },
    },
    {
      curso: '3eso',
      dificultad: 'trampa',
      bloque: 'Trampa · Raíz de índice par negativa',
      expresion_latex: '\\sqrt{-16} + 3',
      expresion_texto: '√(-16) + 3',
      expresion_sympy: 'sqrt(-16) + 3',
      pasos: [
        makeStep(1, '\\sqrt{-16} \\notin \\mathbb{R}', '√(-16) no existe en ℝ', 'Control de dominio real', 'potencias', 'Ningún número real al cuadrado produce −16.', '√(−16) NO es −4.', 'potencias_raices', '4*I + 3'),
      ],
      solucion_latex: '\\text{Sin solución en } \\mathbb{R}',
      solucion_texto: 'Sin solución en ℝ',
      solucion_sympy: '4*I + 3',
      categoria_principal: 'potencias_raices',
      trampa_habitual: 'Responder −4 creyendo que (−4)² = −16.',
      origen: 'curado',
      control_dominio: { tipo: 'raiz_par_negativa', detalle: 'Radicando −16 < 0 en raíz cuadrada.' },
    },
  ];

  curados.forEach((c) => out.push(finalizeExercise({ ...c, id: `3ESO-${pad3(idx++)}` })));

  const radBases = [2, 3, 5, 6, 7, 10, 11];
  const seen = seedSeenForCourse('3eso', out);
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE['3eso'] && attempts < 6000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 3;
    const sub = Math.floor(slot / 3) % 4;
    if (t === 0) {
      // Radicales semejantes: radicandos distintos, sin cancelaciones triviales ni resultado 0
      if (sub === 0) {
        const p = pick(rng, radBases);
        const k1 = randInt(rng, 2, 6);
        const k2 = randInt(rng, 2, 5);
        const k3 = randInt(rng, 2, 5);
        if (k1 === k2 || k2 === k3 || k1 === k3) continue;
        const c1 = randInt(rng, 1, 3);
        const c2 = randInt(rng, 1, 3);
        const t1 = c1 * k1;
        const t2 = c2 * k2;
        const t3 = k3;
        if (t1 === t2 || t2 === t3 || t1 === t3) continue;
        const tot = t1 - t2 + t3;
        if (tot === 0 || tot === t1 || tot === t3) continue;
        const signTot = tot < 0 ? '-' : '';
        const absTot = Math.abs(tot);
        const solLatex = absTot === 1 ? `${signTot}\\sqrt{${p}}` : `${tot}\\sqrt{${p}}`;
        const solTxt = absTot === 1 ? `${signTot}√${p}` : `${tot}√${p}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'medio',
            bloque: 'Radicales semejantes',
            modalidad: 'multipaso',
            expresion_latex: `${c1 === 1 ? '' : c1}\\sqrt{${k1 * k1 * p}} - ${c2 === 1 ? '' : c2}\\sqrt{${k2 * k2 * p}} + \\sqrt{${k3 * k3 * p}}`,
            expresion_texto: `${c1 === 1 ? '' : c1}√${k1 * k1 * p} - ${c2 === 1 ? '' : c2}√${k2 * k2 * p} + √${k3 * k3 * p}`,
            expresion_sympy: `${c1}*sqrt(${k1 * k1 * p}) - ${c2}*sqrt(${k2 * k2 * p}) + sqrt(${k3 * k3 * p})`,
            pasos: [
              makeStep(1, `${t1}\\sqrt{${p}} - ${t2}\\sqrt{${p}} + ${t3}\\sqrt{${p}}`, `${t1}√${p} - ${t2}√${p} + ${t3}√${p}`, 'Extracción de factores', 'potencias', `Extraemos factores cuadrados dejando todos con √${p}.`, 'No sumes los radicandos.', 'notacion_radicales_log', `${tot}*sqrt(${p})`),
              makeStep(2, solLatex, solTxt, 'Suma de semejantes', 'suma_resta', `Agrupamos: ${t1} − ${t2} + ${t3} = ${tot}.`, `Mantén √${p} sin alterar.`, 'notacion_radicales_log', `${tot}*sqrt(${p})`),
            ],
            solucion_latex: solLatex,
            solucion_texto: solTxt,
            solucion_sympy: `${tot}*sqrt(${p})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Intentar sumar los radicandos directamente.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos distintos sin cancelación trivial.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Dos familias de radicales (semejantes y no semejantes)
        const p = pick(rng, [2, 3, 5, 7]);
        const q = pick(rng, [2, 3, 5, 7].filter((x) => x !== p));
        const k1 = randInt(rng, 2, 5);
        const k2 = randInt(rng, 2, 4);
        const k3 = randInt(rng, 2, 4);
        if (k1 === k3) continue;
        const c1 = randInt(rng, 1, 2);
        const c2 = randInt(rng, 1, 3);
        const totP = c1 * k1 - k3;
        if (totP === 0) continue;
        const tP = totP === 1 ? `√${p}` : totP === -1 ? `-√${p}` : `${totP}√${p}`;
        const tPL = totP === 1 ? `\\sqrt{${p}}` : totP === -1 ? `-\\sqrt{${p}}` : `${totP}\\sqrt{${p}}`;
        const bQ = c2 * k2;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'avanzado',
            bloque: 'Radicales semejantes',
            modalidad: 'razonamiento',
            expresion_latex: `${c1 === 1 ? '' : c1}\\sqrt{${k1 * k1 * p}} + ${c2 === 1 ? '' : c2}\\sqrt{${k2 * k2 * q}} - \\sqrt{${k3 * k3 * p}}`,
            expresion_texto: `${c1 === 1 ? '' : c1}√${k1 * k1 * p} + ${c2 === 1 ? '' : c2}√${k2 * k2 * q} - √${k3 * k3 * p}`,
            expresion_sympy: `${c1}*sqrt(${k1 * k1 * p}) + ${c2}*sqrt(${k2 * k2 * q}) - sqrt(${k3 * k3 * p})`,
            pasos: [
              makeStep(1, `${c1 * k1}\\sqrt{${p}} + ${bQ}\\sqrt{${q}} - ${k3}\\sqrt{${p}}`, `${c1 * k1}√${p} + ${bQ}√${q} - ${k3}√${p}`, 'Extraer factores en cada término', 'potencias', `Separamos las dos familias irracionales: √${p} y √${q}.`, `No mezcles términos de √${p} con √${q}.`, 'notacion_radicales_log', `${totP}*sqrt(${p}) + ${bQ}*sqrt(${q})`),
              makeStep(2, `${tPL} + ${bQ}\\sqrt{${q}}`, `${tP} + ${bQ}√${q}`, 'Agrupar solo semejantes', 'suma_resta', `Agrupamos ${c1 * k1} − ${k3} = ${totP} en √${p} y dejamos intacto ${bQ}√${q}.`, '√p + √q no se puede reducir a un único radical.', 'notacion_radicales_log', `${totP}*sqrt(${p}) + ${bQ}*sqrt(${q})`),
            ],
            solucion_latex: `${tPL} + ${bQ}\\sqrt{${q}}`,
            solucion_texto: `${tP} + ${bQ}√${q}`,
            solucion_sympy: `${totP}*sqrt(${p}) + ${bQ}*sqrt(${q})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Intentar combinar dos radicales no semejantes en un único término.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos en ℝ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Perímetro geométrico con radicales
        const p = pick(rng, [2, 3, 5, 6, 7]);
        const k1 = randInt(rng, 2, 5);
        const k2 = randInt(rng, 2, 4);
        if (k1 === k2) continue;
        const tot = 2 * (k1 + k2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'intermedio',
            bloque: 'Radicales semejantes',
            modalidad: 'conexion_conceptos',
            contexto: `Un rectángulo mide √${k1 * k1 * p} cm de base y √${k2 * k2 * p} cm de altura. Halla su perímetro exacto simplificado.`,
            pista: 'El perímetro es 2 · (base + altura); extrae factores cuadrados antes de sumar.',
            expresion_latex: `2\\left(\\sqrt{${k1 * k1 * p}} + \\sqrt{${k2 * k2 * p}}\\right)`,
            expresion_texto: `2 · (√${k1 * k1 * p} + √${k2 * k2 * p})`,
            expresion_sympy: `2*(sqrt(${k1 * k1 * p}) + sqrt(${k2 * k2 * p}))`,
            pasos: [
              makeStep(1, `2\\left(${k1}\\sqrt{${p}} + ${k2}\\sqrt{${p}}\\right)`, `2 · (${k1}√${p} + ${k2}√${p})`, 'Extracción de factores', 'potencias', `√${k1 * k1 * p} = ${k1}√${p} y √${k2 * k2 * p} = ${k2}√${p}.`, 'No sumes los radicandos dentro de una sola raíz.', 'notacion_radicales_log', `2*(${k1 + k2}*sqrt(${p}))`),
              makeStep(2, `${tot}\\sqrt{${p}}\\text{ cm}`, `${tot}√${p} cm`, 'Perímetro simplificado', 'mult_div', `2 · ${k1 + k2}√${p} = ${tot}√${p} cm.`, 'Indica siempre las unidades.', 'lectura_copiado', `${tot}*sqrt(${p})`),
            ],
            solucion_latex: `${tot}\\sqrt{${p}}\\text{ cm}`,
            solucion_texto: `${tot}√${p} cm`,
            solucion_sympy: `${tot}*sqrt(${p})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Olvidar multiplicar la suma de lados por 2 o sumar radicandos.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Longitudes positivas en ℝ.' },
          })
        ) && idx++;
      } else {
        // Detección de error: √(a) + √(b) != √(a+b)
        const p = pick(rng, [2, 3, 5]);
        const k1 = randInt(rng, 2, 4);
        const k2 = randInt(rng, 2, 5);
        if (k1 === k2) continue;
        const r1 = k1 * k1 * p;
        const r2 = k2 * k2 * p;
        const tot = k1 + k2;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'intermedio',
            bloque: 'Radicales semejantes',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `Alguien escribió √${r1} + √${r2} = √${r1 + r2}. Corrige el error aplicando extracción de factores.`,
            pista: 'La raíz cuadrada NO es distributiva respecto a la suma.',
            expresion_latex: `\\sqrt{${r1}} + \\sqrt{${r2}}`,
            expresion_texto: `√${r1} + √${r2}`,
            expresion_sympy: `sqrt(${r1}) + sqrt(${r2})`,
            pasos: [
              makeStep(1, `${k1}\\sqrt{${p}} + ${k2}\\sqrt{${p}}`, `${k1}√${p} + ${k2}√${p}`, 'Extraer factores primero', 'potencias', `√${r1} = ${k1}√${p} y √${r2} = ${k2}√${p}.`, `No escribas √(${r1} + ${r2}) = √${r1 + r2}.`, 'notacion_radicales_log', `${tot}*sqrt(${p})`),
              makeStep(2, `${tot}\\sqrt{${p}}`, `${tot}√${p}`, 'Sumar coeficientes semejantes', 'suma_resta', `(${k1} + ${k2})√${p} = ${tot}√${p}.`, `Observa que ${tot}√${p} = √${tot * tot * p} ≠ √${r1 + r2}.`, 'notacion_radicales_log', `${tot}*sqrt(${p})`),
            ],
            solucion_latex: `${tot}\\sqrt{${p}}`,
            solucion_texto: `${tot}√${p}`,
            solucion_sympy: `${tot}*sqrt(${p})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Aplicar la falsa igualdad √a + √b = √(a + b).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      // Notación científica avanzada: SIN exponentes 0 ni 1 en los términos
      if (sub === 0) {
        const e1 = pick(rng, [-5, -4, -3, -2, 3, 4, 5, 6, 7, 8]);
        const diff = pick(rng, [1, 2, 3]);
        const e2 = e1 - diff;
        if (Math.abs(e2) < 2) continue;
        const m1 = randInt(rng, 12, 88);
        const m2 = randInt(rng, 14, 92);
        const valInt = BigInt(m1 * Math.pow(10, diff) + m2);
        const sciRes = formatSciFromScaled(valInt, e2 - 1);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'medio',
            bloque: 'Notación científica avanzada',
            modalidad: 'multipaso',
            expresion_latex: `${sciToLatex(m1, e1)} + ${sciToLatex(m2, e2)}`,
            expresion_texto: `${sciToText(m1, e1)} + ${sciToText(m2, e2)}`,
            expresion_sympy: `${sciToSymPy(m1, e1)} + ${sciToSymPy(m2, e2)}`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, `Igualar a 10^${e1} y sumar`, 'suma_resta', `Desplazamos la coma del término de exponente ${e2} (${diff} lugar${diff > 1 ? 'es' : ''} a la izquierda), sumamos mantisas y normalizamos en [1, 10).`, 'Nunca sumes exponentes al sumar potencias de 10.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Sumar las mantisas sin igualar el exponente de 10.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exponentes |e| ≥ 2.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Resta en notación científica con exponentes distintos (|e| >= 2)
        const e1 = pick(rng, [-4, -3, -2, 3, 4, 5, 6, 7]);
        const diff = pick(rng, [1, 2]);
        const e2 = e1 - diff;
        if (Math.abs(e2) < 2) continue;
        const m1 = randInt(rng, 25, 92);
        const m2 = randInt(rng, 12, 85);
        const valInt = BigInt(m1 * Math.pow(10, diff) - m2);
        if (valInt <= 0n) continue;
        const sciRes = formatSciFromScaled(valInt, e2 - 1);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'intermedio',
            bloque: 'Notación científica avanzada',
            modalidad: 'multipaso',
            expresion_latex: `${sciToLatex(m1, e1)} - ${sciToLatex(m2, e2)}`,
            expresion_texto: `${sciToText(m1, e1)} - ${sciToText(m2, e2)}`,
            expresion_sympy: `${sciToSymPy(m1, e1)} - ${sciToSymPy(m2, e2)}`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, `Igualar a 10^${e1} y restar`, 'suma_resta', `Igualamos exponentes desplazando ${diff} lugar${diff > 1 ? 'es' : ''}, restamos y normalizamos en [1, 10).`, 'No restes los exponentes de 10.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Restar mantisas sin ajustar la potencia de 10.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Resultado positivo con |e| ≥ 2.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Cociente exacto en notación científica (|e| >= 2)
        const m2 = randInt(rng, 2, 8);
        const q = randInt(rng, 2, 9);
        const m1 = m2 * q;
        const e1 = pick(rng, [-3, -2, 4, 5, 6, 7, 8, 9]);
        const e2 = pick(rng, [-6, -5, -4, -3, -2, 2, 3, 4]);
        if (e1 === e2) continue;
        const sciRes = formatSciFromScaled(BigInt(q * 10), e1 - e2 - 1);
        if (/10\^[01](?!\d)/.test(sciRes.texto)) continue;
        const m1Val = m1 >= 10 ? m1 : m1 * 10;
        const e1Adj = m1 >= 10 ? e1 + 1 : e1;
        if (Math.abs(e1Adj) < 2) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'avanzado',
            bloque: 'Notación científica avanzada',
            modalidad: 'interpretacion',
            contexto: `Calcula cuántas veces es mayor ${sciToText(m1Val, e1Adj)} que ${sciToText(m2 * 10, e2)} y expresa el cociente en notación científica.`,
            pista: 'Divide las mantisas y resta los exponentes de 10.',
            expresion_latex: `\\frac{${sciToLatex(m1Val, e1Adj)}}{${sciToLatex(m2 * 10, e2)}}`,
            expresion_texto: `(${sciToText(m1Val, e1Adj)}) / (${sciToText(m2 * 10, e2)})`,
            expresion_sympy: `(${sciToSymPy(m1Val, e1Adj)}) / (${sciToSymPy(m2 * 10, e2)})`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, 'Dividir mantisas y restar exponentes', 'mult_div', `Al restar exponentes: ${e1Adj} − (${e2}) = ${e1Adj - e2}. Después normalizamos la mantisa en [1, 10).`, 'Vigila el signo al restar un exponente negativo.', 'signos', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Sumar los exponentes al dividir o equivocar el signo de −(−e₂).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Divisor no nulo, exponentes |e| ≥ 2.' },
          })
        ) && idx++;
      } else {
        // Producto en notación científica (|e| >= 2)
        const m1 = randInt(rng, 12, 85);
        const m2 = randInt(rng, 2, 9) * 10;
        const e1 = pick(rng, [-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]);
        const e2 = pick(rng, [-5, -4, -3, -2, 2, 3, 4, 5]);
        if (e1 === e2) continue;
        const sciRes = formatSciFromScaled(BigInt(m1 * (m2 / 10)), e1 + e2 - 1);
        if (/10\^[01](?!\d)/.test(sciRes.texto)) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'medio',
            bloque: 'Notación científica avanzada',
            modalidad: 'multipaso',
            expresion_latex: `\\left(${sciToLatex(m1, e1)}\\right) \\cdot \\left(${sciToLatex(m2, e2)}\\right)`,
            expresion_texto: `(${sciToText(m1, e1)}) · (${sciToText(m2, e2)})`,
            expresion_sympy: `(${sciToSymPy(m1, e1)}) * (${sciToSymPy(m2, e2)})`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, 'Multiplicar mantisas y sumar exponentes', 'mult_div', `Sumamos exponentes: ${e1} + (${e2}) = ${e1 + e2} y normalizamos la mantisa en [1, 10).`, 'Si la mantisa queda ≥ 10, suma 1 al exponente.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Olvidar renormalizar cuando el producto de mantisas alcanza 10.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exponentes |e| ≥ 2.' },
          })
        ) && idx++;
      }
    } else {
      // Producto y combinación de radicales: PROHIBIDO √a · √a
      if (sub === 0) {
        const pool = [2, 3, 5, 6, 7, 8, 10, 12, 14, 15, 18, 20, 21];
        const a = pick(rng, pool);
        const b = pick(rng, pool.filter((x) => x !== a));
        const simp = simplifyRadical(a * b, 2);
        const solLatex = simp.rad === 1 ? `${simp.coef}` : `${simp.coef === 1 ? '' : simp.coef}\\sqrt{${simp.rad}}`;
        const solTxt = simp.rad === 1 ? `${simp.coef}` : `${simp.coef === 1 ? '' : simp.coef}√${simp.rad}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'basico',
            bloque: 'Producto de radicales',
            modalidad: 'multipaso',
            expresion_latex: `\\sqrt{${a}} \\cdot \\sqrt{${b}}`,
            expresion_texto: `√${a} · √${b}`,
            expresion_sympy: `sqrt(${a})*sqrt(${b})`,
            pasos: [
              makeStep(1, `\\sqrt{${a * b}}`, `√${a * b}`, 'Producto bajo igual índice', 'mult_div', `Al tener igual índice, agrupamos: √(${a} · ${b}) = √${a * b}.`, 'No sumes los radicandos.', 'notacion_radicales_log', `sqrt(${a * b})`),
              makeStep(2, solLatex, solTxt, 'Extracción de factores', 'potencias', `Simplificamos hasta ${solTxt}.`, 'Deja siempre el radicando lo más simple posible.', 'notacion_radicales_log', `${simp.coef}*sqrt(${simp.rad})`),
            ],
            solucion_latex: solLatex,
            solucion_texto: solTxt,
            solucion_sympy: `${simp.coef}*sqrt(${simp.rad})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Dejar √(a·b) sin extraer factores cuadrados.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos y distintos.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Producto con coeficientes: c√a · d√b (a ≠ b)
        const pool = [2, 3, 5, 6, 7, 8, 10, 12];
        const a = pick(rng, pool);
        const b = pick(rng, pool.filter((x) => x !== a));
        const c = randInt(rng, 2, 5);
        const d = randInt(rng, 2, 4);
        const simp = simplifyRadical(a * b, 2);
        const coef = c * d * simp.coef;
        const solLatex = simp.rad === 1 ? `${coef}` : `${coef}\\sqrt{${simp.rad}}`;
        const solTxt = simp.rad === 1 ? `${coef}` : `${coef}√${simp.rad}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'intermedio',
            bloque: 'Producto de radicales',
            modalidad: 'multipaso',
            expresion_latex: `${c}\\sqrt{${a}} \\cdot ${d}\\sqrt{${b}}`,
            expresion_texto: `${c}√${a} · ${d}√${b}`,
            expresion_sympy: `${c}*sqrt(${a})*${d}*sqrt(${b})`,
            pasos: [
              makeStep(1, `${c * d}\\sqrt{${a * b}}`, `${c * d}√${a * b}`, 'Multiplicar fuera y dentro', 'mult_div', `Coeficientes: ${c}·${d} = ${c * d}; radicandos: ${a}·${b} = ${a * b}.`, 'No multipliques un coeficiente exterior por el radicando.', 'notacion_radicales_log', `${coef}*sqrt(${simp.rad})`),
              makeStep(2, solLatex, solTxt, 'Extraer factores cuadrados', 'potencias', `Extraemos factores de √${a * b} y multiplicamos por ${c * d}: ${solTxt}.`, 'Simplifica siempre el radical resultante.', 'notacion_radicales_log', `${coef}*sqrt(${simp.rad})`),
            ],
            solucion_latex: solLatex,
            solucion_texto: solTxt,
            solucion_sympy: `${coef}*sqrt(${simp.rad})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Olvidar multiplicar el factor extraído por los coeficientes exteriores.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos y distintos.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Distributiva con radicales: √a · (√a + √b) (a ≠ b)
        const pool = [2, 3, 5, 6, 7, 10, 11];
        const a = pick(rng, pool);
        const b = pick(rng, pool.filter((x) => x !== a));
        const simp = simplifyRadical(a * b, 2);
        const term2L = simp.rad === 1 ? `${simp.coef}` : `${simp.coef === 1 ? '' : simp.coef}\\sqrt{${simp.rad}}`;
        const term2T = simp.rad === 1 ? `${simp.coef}` : `${simp.coef === 1 ? '' : simp.coef}√${simp.rad}`;
        const solL = simp.rad === 1 ? `${a + simp.coef}` : `${a} + ${term2L}`;
        const solT = simp.rad === 1 ? `${a + simp.coef}` : `${a} + ${term2T}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'avanzado',
            bloque: 'Producto de radicales',
            modalidad: 'razonamiento',
            expresion_latex: `\\sqrt{${a}} \\cdot \\left(\\sqrt{${a}} + \\sqrt{${b}}\\right)`,
            expresion_texto: `√${a} · (√${a} + √${b})`,
            expresion_sympy: `sqrt(${a})*(sqrt(${a}) + sqrt(${b}))`,
            pasos: [
              makeStep(1, `${a} + \\sqrt{${a * b}}`, `${a} + √${a * b}`, 'Propiedad distributiva', 'parentesis', `√${a}·√${a} = ${a} y √${a}·√${b} = √${a * b}.`, 'No omitas multiplicar el segundo término.', 'notacion_radicales_log', `${a} + sqrt(${a * b})`),
              makeStep(2, solL, solT, 'Simplificar el segundo radical', 'potencias', `Extraemos factores posibles y obtenemos ${solT}.`, 'No sumes parte entera con radical no semejante.', 'notacion_radicales_log', `${a} + ${simp.coef}*sqrt(${simp.rad})`),
            ],
            solucion_latex: solL,
            solucion_texto: solT,
            solucion_sympy: `${a} + ${simp.coef}*sqrt(${simp.rad})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Distribuir solo al primer término o sumar el entero con el coeficiente del radical.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos y distintos.' },
          })
        ) && idx++;
      } else {
        // Conexión con exponentes fraccionarios: a^(p/n) * a^(q/n) = a^((p+q)/n)
        const base = pick(rng, [2, 3, 5, 7]);
        const n = pick(rng, [2, 3, 4]);
        const p = randInt(rng, 1, n - 1);
        const q = randInt(rng, 1, n);
        const sumNum = p + q;
        const fExp = ExactFrac.of(sumNum, n);
        const expOut = Math.floor(Number(fExp.num) / Number(fExp.den));
        const expRem = Number(fExp.num) % Number(fExp.den);
        const denSimp = Number(fExp.den);
        const outCoef = expOut === 0 ? '' : expOut === 1 ? `${base}` : `${Math.pow(base, expOut)}`;
        const remTex = expRem === 0 ? '' : denSimp === 2 ? `\\sqrt{${base}}` : `\\sqrt[${denSimp}]{${base}${expRem === 1 ? '' : `^{${expRem}}`}}`;
        const remTxt = expRem === 0 ? '' : denSimp === 2 ? `√${base}` : `^${denSimp}√${expRem === 1 ? base : `(${base}^${expRem})`}`;
        const solL = `${outCoef}${remTex}` || '1';
        const solT = `${outCoef}${remTxt}` || '1';
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `3ESO-${pad3(idx)}`,
            curso: '3eso',
            dificultad: 'avanzado',
            bloque: 'Producto de radicales',
            modalidad: 'conexion_conceptos',
            contexto: `Expresa el producto como potencia fraccionaria irreducible y pásalo a forma radical simplificada.`,
            pista: 'a^(m/n) · a^(k/n) = a^((m+k)/n).',
            expresion_latex: `${base}^{${p}/${n}} \\cdot ${base}^{${q}/${n}}`,
            expresion_texto: `${base}^(${p}/${n}) · ${base}^(${q}/${n})`,
            expresion_sympy: `${base}**(Rational(${p},${n})) * ${base}**(Rational(${q},${n}))`,
            pasos: [
              makeStep(1, `${base}^{${fExp.toText()}}`, `${base}^(${fExp.toText()})`, 'Sumar exponentes fraccionarios', 'potencias', `${p}/${n} + ${q}/${n} = ${sumNum}/${n} = ${fExp.toText()}.`, 'No multipliques la base por sí misma antes de sumar exponentes.', 'potencias_raices', `${base}**(${fExp.toSymPy()})`),
              makeStep(2, solL, solT, 'Convertir a radical simplificado', 'potencias', `Extraemos los factores enteros que permite el exponente: ${solT}.`, 'Simplifica la fracción del exponente antes de pasar a raíz.', 'notacion_radicales_log', `${base}**(${fExp.toSymPy()})`),
            ],
            solucion_latex: solL,
            solucion_texto: solT,
            solucion_sympy: `${base}**(${fExp.toSymPy()})`,
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Multiplicar los exponentes en lugar de sumarlos.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Base positiva en ℝ.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

/* ==================== 4.º ESO · MAT. A — APLICADAS (80) ==================== */
/* Porcentajes encadenados, interés simple y compuesto, notación científica aplicada. SIN racionalización formal ni logaritmos. */
function generar4ESOA(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 401);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  out.push(
    finalizeExercise({
      id: `4A-${pad3(idx++)}`,
      curso: '4eso_a',
      dificultad: 'trampa',
      bloque: 'Porcentajes encadenados',
      expresion_latex: '100 \\cdot (1 + 0{,}20) \\cdot (1 - 0{,}20)',
      expresion_texto: '100 · (1 + 0,20) · (1 - 0,20)',
      expresion_sympy: '100 * Rational(120,100) * Rational(80,100)',
      pasos: [
        makeStep(1, '100 \\cdot 1{,}20 \\cdot 0{,}80', '100 · 1,20 · 0,80', 'Índices de variación', 'parentesis', 'Subir un 20 % multiplica por 1,20; bajar un 20 % multiplica por 0,80.', 'Subir 20 % y bajar 20 % no devuelve al valor inicial (no se compensan).', 'jerarquia', '100 * Rational(96,100)'),
        makeStep(2, '96', '96', 'Resultado neto (−4 %)', 'mult_div', '1,20 · 0,80 = 0,96 → bajada neta del 4 %.', 'No respondas 100.', 'lectura_copiado', '96'),
      ],
      solucion_latex: '96',
      solucion_texto: '96',
      solucion_sympy: '96',
      valor_q_exacto: { num: '96', den: '1' },
      categoria_principal: 'jerarquia',
      trampa_habitual: 'Creer que +20 % seguido de −20 % equivale a 0 %.',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Cálculo financiero exacto.' },
    })
  );

  const seen = seedSeenForCourse('4eso_a', out);
  const contextosCap = ['una bicicleta eléctrica', 'un ordenador portátil', 'una suscripción anual', 'un equipamiento deportivo', 'una factura de reforma', 'un abrigo de temporada'];
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE['4eso_a'] && attempts < 6000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 3;
    const sub = Math.floor(slot / 3) % 4;
    if (t === 0) {
      // Porcentajes encadenados: siempre contextualizados con construcción de expresión
      if (sub === 0) {
        const cap = pick(rng, [100, 150, 200, 250, 400, 500, 800, 1000]);
        const p = pick(rng, [5, 10, 12, 15, 20, 25]);
        const q = pick(rng, [10, 15, 20, 25, 30]);
        const item = pick(rng, contextosCap);
        const iv1 = ExactFrac.of(100 + p, 100);
        const iv2 = ExactFrac.of(100 - q, 100);
        const res = ExactFrac.of(cap, 1).mul(iv1).mul(iv2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'basico',
            bloque: 'Porcentajes encadenados',
            modalidad: 'problema_contexto',
            contexto: `El precio inicial de ${item} es ${cap} €. Primero sube un ${p} % y después se rebaja un ${q} %. Plantea la expresión con índices de variación y halla el precio final exacto.`,
            pista: `Usa ×${iv1.toText()} para la subida y ×${iv2.toText()} para la rebaja.`,
            expresion_latex: `${cap} \\cdot \\left(1 + \\frac{${p}}{100}\\right) \\cdot \\left(1 - \\frac{${q}}{100}\\right)`,
            expresion_texto: `${cap} · (1 + ${p}/100) · (1 - ${q}/100)`,
            expresion_sympy: `${cap} * (${iv1.toSymPy()}) * (${iv2.toSymPy()})`,
            pasos: [
              makeStep(1, `${cap} \\cdot ${iv1.toLatex()} \\cdot ${iv2.toLatex()}`, `${cap} · ${iv1.toText()} · ${iv2.toText()}`, 'Traducir a índices de variación', 'parentesis', `Aumento +${p}% → ×${iv1.toText()}; descuento −${q}% → ×${iv2.toText()}.`, 'No sumes ni restes porcentajes directamente.', 'fracciones_mcm', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Precio final exacto', 'mult_div', `Multiplicando en cadena obtenemos ${res.toText()} €.`, 'Aplica el segundo porcentaje sobre el precio ya modificado.', 'jerarquia', res.toSymPy()),
            ],
            solucion_latex: `${res.toLatex()}\\text{ €}`,
            solucion_texto: `${res.toText()} €`,
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Restar p − q directamente en vez de multiplicar índices.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Dos rebajas sucesivas frente a rebaja directa
        const p = pick(rng, [10, 15, 20, 25]);
        const q = pick(rng, [10, 15, 20, 30]);
        if (p === q && p === 20 && out.some((e) => e.id === '4A-001')) continue;
        const ivReal = ExactFrac.of(100 - p, 100).mul(ExactFrac.of(100 - q, 100));
        const descReal = ExactFrac.of(1, 1).sub(ivReal).mul(ExactFrac.of(100, 1));
        const descFalso = p + q;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'intermedio',
            bloque: 'Porcentajes encadenados',
            modalidad: 'deteccion_error',
            es_trampa: true,
            contexto: `Una tienda anuncia «−${p} % y un −${q} % adicional = ¡${descFalso} % de descuento!». Calcula la rebaja real exacta y demuestra el engaño.`,
            pista: 'Multiplica los índices de variación (1 − p/100)·(1 − q/100).',
            expresion_latex: `\\left(1 - \\left(1 - \\frac{${p}}{100}\\right)\\left(1 - \\frac{${q}}{100}\\right)\\right) \\cdot 100`,
            expresion_texto: `(1 - (1 - ${p}/100)·(1 - ${q}/100)) · 100`,
            expresion_sympy: `(1 - (1 - Rational(${p},100))*(1 - Rational(${q},100))) * 100`,
            pasos: [
              makeStep(1, `\\left(1 - ${ivReal.toLatex()}\\right) \\cdot 100`, `(1 - ${ivReal.toText()}) · 100`, 'Índice acumulado real', 'parentesis', `Se paga una fracción ${ivReal.toText()} del precio original.`, `No sumes ${p} + ${q} = ${descFalso} %.`, 'jerarquia', descReal.toSymPy()),
              makeStep(2, `${descReal.toLatex()}\\%`, `${descReal.toText()} %`, 'Descuento real exacto', 'mult_div', `La rebaja real es ${descReal.toText()} %, menor que el ${descFalso} % anunciado.`, 'El segundo descuento se aplica sobre un precio ya rebajado.', 'lectura_copiado', descReal.toSymPy()),
            ],
            solucion_latex: `${descReal.toLatex()}\\%`,
            solucion_texto: `${descReal.toText()} % (frente a ${descFalso} %)`,
            solucion_sympy: descReal.toSymPy(),
            valor_q_exacto: descReal.toSerialized(),
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Sumar descuentos sucesivos como si actuaran sobre la misma base.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Cálculo inverso (precio original antes de subida/IVA)
        const base = pick(rng, [80, 100, 120, 150, 200, 250, 300, 400, 500]);
        const p = pick(rng, [10, 15, 20, 21, 25]);
        const iv = ExactFrac.of(100 + p, 100);
        const finalPrice = ExactFrac.of(base, 1).mul(iv);
        if (finalPrice.den !== 1n) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'avanzado',
            bloque: 'Porcentajes encadenados',
            modalidad: 'inverso',
            contexto: `Tras aplicar un recargo/impuesto del ${p} %, ${pick(rng, contextosCap)} cuesta ${finalPrice.toText()} €. ¿Cuál era su precio original antes del incremento?`,
            pista: `Divide entre el índice ${iv.toText()}; no restes el ${p} % al precio final.`,
            expresion_latex: `\\frac{${finalPrice.toLatex()}}{1 + \\frac{${p}}{100}}`,
            expresion_texto: `${finalPrice.toText()} / (1 + ${p}/100)`,
            expresion_sympy: `(${finalPrice.toSymPy()}) / (${iv.toSymPy()})`,
            pasos: [
              makeStep(1, `\\frac{${finalPrice.toLatex()}}{${iv.toLatex()}}`, `${finalPrice.toText()} / (${iv.toText()})`, 'Deshacer el índice de variación', 'mult_div', `Como P_final = P_inicial · (${iv.toText()}), despejamos dividiendo.`, `No restes el ${p} % sobre ${finalPrice.toText()} €.`, 'fracciones_mcm', `${base}`),
              makeStep(2, `${base}\\text{ €}`, `${base} €`, 'Precio inicial exacto', 'mult_div', `El precio original era ${base} €. Comprobación: ${base} · ${iv.toText()} = ${finalPrice.toText()} €.`, 'Verifica multiplicando en sentido directo.', 'lectura_copiado', `${base}`),
            ],
            solucion_latex: `${base}\\text{ €}`,
            solucion_texto: `${base} €`,
            solucion_sympy: `${base}`,
            valor_q_exacto: { num: `${base}`, den: '1' },
            categoria_principal: 'fracciones_mcm',
            trampa_habitual: 'Restar el porcentaje al precio final en lugar de dividir entre (1 + p/100).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
          })
        ) && idx++;
      } else {
        // Comparación: qué combinación de cambio deja mejor precio al comprador
        const p = pick(rng, [10, 15, 20, 25]);
        const q = pick(rng, [10, 15, 20]);
        const dDirecto = p + q - 5;
        if (dDirecto <= 0 || dDirecto >= 90) continue;
        const ivA = ExactFrac.of(100 - dDirecto, 100);
        const ivB = ExactFrac.of(100 - p, 100).mul(ExactFrac.of(100 - q, 100));
        if (ivA.equals(ivB)) continue;
        const mejor = ivA.num * ivB.den < ivB.num * ivA.den ? `−${dDirecto} % directo` : `−${p} % + −${q} %`;
        const diffPct = ivA.sub(ivB).abs().mul(ExactFrac.of(100, 1));
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'avanzado',
            bloque: 'Porcentajes encadenados',
            modalidad: 'comparacion',
            contexto: `Como comprador, ¿prefieres una rebaja directa del ${dDirecto} % o dos descuentos sucesivos del ${p} % y del ${q} %? Decide calculando ambos índices.`,
            pista: 'Gana la oferta cuyo índice final (fracción que realmente pagas) sea menor.',
            expresion_latex: `${ivA.toLatex()} \\; \\text{vs} \\; \\left(1 - \\frac{${p}}{100}\\right)\\left(1 - \\frac{${q}}{100}\\right)`,
            expresion_texto: `(1 - ${dDirecto}/100) vs (1 - ${p}/100)·(1 - ${q}/100)`,
            expresion_sympy: `Abs((${ivA.toSymPy()}) - (${ivB.toSymPy()}))*100`,
            pasos: [
              makeStep(1, `A: ${ivA.toLatex()},\\quad B: ${ivB.toLatex()}`, `A: ${ivA.toText()} ; B: ${ivB.toText()}`, 'Calcular los dos índices de pago', 'mult_div', `Con A se paga ${ivA.toText()} y con B se paga ${ivB.toText()} del precio original.`, 'No compares solo la suma bruta de porcentajes.', 'jerarquia', diffPct.toSymPy()),
              makeStep(2, `\\text{Conviene } ${mejor}`, `Conviene ${mejor} (dif. ${diffPct.toText()} %)`, 'Decisión final', 'suma_resta', `La diferencia real sobre el precio inicial es ${diffPct.toText()} %.`, 'Cuanto menor sea el índice final, mayor es el ahorro.', 'lectura_copiado', diffPct.toSymPy()),
            ],
            solucion_latex: `\\text{Conviene } ${mejor}`,
            solucion_texto: `Conviene ${mejor} (dif. ${diffPct.toText()} %)`,
            solucion_sympy: diffPct.toSymPy(),
            categoria_principal: 'jerarquia',
            trampa_habitual: 'Descartar una oferta sin calcular su índice multiplicativo exacto.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Comparación exacta en ℚ.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      // Interés compuesto: exponente temporal variado t ∈ {2, 3, 4, 5} y siempre contextualizado
      const tChoices = [3, 4, 5, 2, 3, 4, 5];
      const plazo = tChoices[(Math.floor(slot / 3)) % tChoices.length];
      if (sub === 0) {
        const cap = pick(rng, [500, 1000, 1500, 2000, 4000, 5000]);
        const r = pick(rng, plazo >= 4 ? [5, 10, 20] : [2, 4, 5, 10, 20]);
        const base = ExactFrac.of(100 + r, 100);
        const factor = base.pow(plazo);
        const res = ExactFrac.of(cap, 1).mul(factor);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: plazo >= 4 ? 'avanzado' : 'medio',
            bloque: 'Interés compuesto',
            modalidad: 'problema_contexto',
            contexto: `Se depositan ${cap} € en una cuenta de ahorro al ${r} % anual compuesto durante ${plazo} años. Construye la expresión A = C·(1 + r/100)ᵗ y calcula el capital final exacto.`,
            pista: `Eleva (1 + ${r}/100) a t = ${plazo} antes de multiplicar por ${cap}.`,
            expresion_latex: `${cap} \\cdot \\left(1 + \\frac{${r}}{100}\\right)^{${plazo}}`,
            expresion_texto: `${cap} · (1 + ${r}/100)${toSuperExp(plazo)}`,
            expresion_sympy: `${cap} * (${base.toSymPy()})**${plazo}`,
            pasos: [
              makeStep(1, `${cap} \\cdot \\left(${base.toLatex()}\\right)^{${plazo}}`, `${cap} · (${base.toText()})${toSuperExp(plazo)}`, 'Factor anual de capitalización', 'parentesis', `Cada año el capital se multiplica por 1 + ${r}/100 = ${base.toText()}.`, `No multipliques por ${plazo} (eso sería interés simple).`, 'jerarquia', `${cap} * (${factor.toSymPy()})`),
              makeStep(2, `${cap} \\cdot ${factor.toLatex()} = ${res.toLatex()}`, `${cap} · ${factor.toText()} = ${res.toText()}`, `Capitalización en ${plazo} años`, 'potencias', `Elevamos el índice a la potencia ${plazo} y multiplicamos por ${cap}: ${res.toText()} €.`, 'Revisa el exponente temporal t.', 'potencias_raices', res.toSymPy()),
            ],
            solucion_latex: `${res.toLatex()}\\text{ €}`,
            solucion_texto: `${res.toText()} €`,
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Aplicar interés simple o usar siempre t = 2 en lugar del plazo del enunciado.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Exacto en ℚ (t = ${plazo}).` },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Comparación interés compuesto frente a simple (t ∈ {3, 4, 5})
        const tComp = pick(rng, [3, 4, 5]);
        const cap = pick(rng, [1000, 2000, 4000, 5000]);
        const r = pick(rng, [5, 10, 20]);
        const base = ExactFrac.of(100 + r, 100);
        const compuesto = ExactFrac.of(cap, 1).mul(base.pow(tComp));
        const simple = ExactFrac.of(cap, 1).mul(ExactFrac.of(100 + r * tComp, 100));
        const diff = compuesto.sub(simple);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'avanzado',
            bloque: 'Interés compuesto',
            modalidad: 'comparacion',
            contexto: `Inviertes ${cap} € al ${r} % anual durante ${tComp} años. Calcula cuánto capital extra genera el interés compuesto frente al interés simple.`,
            pista: `Compara ${cap}·(${base.toText()})${toSuperExp(tComp)} con ${cap}·(1 + ${r}·${tComp}/100).`,
            expresion_latex: `${cap}\\left(1+\\frac{${r}}{100}\\right)^{${tComp}} - ${cap}\\left(1+\\frac{${r}\\cdot ${tComp}}{100}\\right)`,
            expresion_texto: `${cap}·(1+${r}/100)${toSuperExp(tComp)} - ${cap}·(1+${r}·${tComp}/100)`,
            expresion_sympy: `${cap}*(${base.toSymPy()})**${tComp} - ${cap}*Rational(${100 + r * tComp},100)`,
            pasos: [
              makeStep(1, `C_{\\text{comp}} = ${compuesto.toLatex()},\\quad C_{\\text{simp}} = ${simple.toLatex()}`, `Compuesto = ${compuesto.toText()} € ; Simple = ${simple.toText()} €`, 'Evaluar ambos regímenes', 'potencias', `En compuesto los intereses se reinvierten cada año durante ${tComp} años.`, 'No confundas (1+r)^t con 1+r·t.', 'potencias_raices', diff.toSymPy()),
              makeStep(2, `${diff.toLatex()}\\text{ €}`, `+${diff.toText()} €`, 'Diferencia exacta', 'suma_resta', `El interés compuesto aporta ${diff.toText()} € adicionales.`, 'La brecha crece rápidamente al aumentar t.', 'lectura_copiado', diff.toSymPy()),
            ],
            solucion_latex: `${diff.toLatex()}\\text{ €}`,
            solucion_texto: `+${diff.toText()} €`,
            solucion_sympy: diff.toSymPy(),
            valor_q_exacto: diff.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Igualar (1 + r)ᵗ con 1 + r·t.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Exacto en ℚ (t = ${tComp}).` },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Depreciación compuesta con exponente variado t ∈ {2, 3, 4}
        const tDep = pick(rng, [2, 3, 4]);
        const cap = pick(rng, [1000, 2000, 5000, 10000, 20000]);
        const r = pick(rng, [10, 20, 25]);
        const base = ExactFrac.of(100 - r, 100);
        const res = ExactFrac.of(cap, 1).mul(base.pow(tDep));
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'intermedio',
            bloque: 'Interés compuesto',
            modalidad: 'problema_contexto',
            contexto: `Una máquina valorada en ${cap} € pierde un ${r} % de su valor cada año respecto al año anterior. Escribe el modelo de depreciación y halla su valor exacto tras ${tDep} años.`,
            pista: `Cada año multiplica por 1 − ${r}/100 = ${base.toText()}.`,
            expresion_latex: `${cap} \\cdot \\left(1 - \\frac{${r}}{100}\\right)^{${tDep}}`,
            expresion_texto: `${cap} · (1 - ${r}/100)${toSuperExp(tDep)}`,
            expresion_sympy: `${cap} * (${base.toSymPy()})**${tDep}`,
            pasos: [
              makeStep(1, `${cap} \\cdot \\left(${base.toLatex()}\\right)^{${tDep}}`, `${cap} · (${base.toText()})${toSuperExp(tDep)}`, 'Índice de depreciación', 'parentesis', `Perder un ${r} % cada año equivale a conservar el ${100 - r} % cada año.`, `No restes ${r}·${tDep} = ${r * tDep} % de golpe.`, 'jerarquia', res.toSymPy()),
              makeStep(2, `${res.toLatex()}\\text{ €}`, `${res.toText()} €`, 'Valor residual exacto', 'potencias', `Tras ${tDep} años la máquina vale exactamente ${res.toText()} €.`, 'Revisa el exponente temporal.', 'potencias_raices', res.toSymPy()),
            ],
            solucion_latex: `${res.toLatex()}\\text{ €}`,
            solucion_texto: `${res.toText()} €`,
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Restar t veces el porcentaje en lugar de elevar (1 − r/100) a t.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Exacto en ℚ (t = ${tDep}).` },
          })
        ) && idx++;
      } else {
        // Ejercicio inverso: hallar capital inicial C conocido el capital final A
        const tInv = pick(rng, [3, 4]);
        const cInit = pick(rng, [500, 1000, 2000, 4000, 8000]);
        const r = pick(rng, [10, 20, 25]);
        const base = ExactFrac.of(100 + r, 100);
        const factor = base.pow(tInv);
        const cFinal = ExactFrac.of(cInit, 1).mul(factor);
        if (cFinal.den !== 1n) continue;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'avanzado',
            bloque: 'Interés compuesto',
            modalidad: 'inverso',
            contexto: `Tras ${tInv} años al ${r} % anual compuesto, un fondo ha alcanzado exactamente ${cFinal.toText()} €. ¿Qué capital inicial C se invirtió?`,
            pista: `Despeja C dividiendo el capital final entre (1 + ${r}/100)${toSuperExp(tInv)}.`,
            expresion_latex: `\\frac{${cFinal.toLatex()}}{\\left(1 + \\frac{${r}}{100}\\right)^{${tInv}}}`,
            expresion_texto: `${cFinal.toText()} / (1 + ${r}/100)${toSuperExp(tInv)}`,
            expresion_sympy: `(${cFinal.toSymPy()}) / ((${base.toSymPy()})**${tInv})`,
            pasos: [
              makeStep(1, `\\frac{${cFinal.toLatex()}}{${factor.toLatex()}}`, `${cFinal.toText()} / (${factor.toText()})`, 'Calcular el factor acumulado', 'potencias', `(1 + ${r}/100)${toSuperExp(tInv)} = ${factor.toText()}.`, 'No restes el porcentaje t veces.', 'potencias_raices', `${cInit}`),
              makeStep(2, `${cInit}\\text{ €}`, `${cInit} €`, 'Capital inicial exacto', 'mult_div', `C = ${cFinal.toText()} / (${factor.toText()}) = ${cInit} €.`, `Comprueba capitalizando C durante ${tInv} años.`, 'lectura_copiado', `${cInit}`),
            ],
            solucion_latex: `${cInit}\\text{ €}`,
            solucion_texto: `${cInit} €`,
            solucion_sympy: `${cInit}`,
            valor_q_exacto: { num: `${cInit}`, den: '1' },
            categoria_principal: 'potencias_raices',
            trampa_habitual: 'Dividir entre (1 + r·t) en lugar de (1 + r)ᵗ.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Exacto en ℚ (t = ${tInv}).` },
          })
        ) && idx++;
      }
    } else {
      // Notación científica aplicada: siempre con contexto real y sin exponentes 0 ni 1
      if (sub === 0) {
        const m1 = randInt(rng, 2, 9) * 10;
        const m2 = randInt(rng, 2, 8) * 10;
        const e1 = randInt(rng, 3, 7);
        const e2 = pick(rng, [-4, -3, -2, 2, 3, 4]);
        const sciRes = formatSciFromScaled(BigInt((m1 / 10) * (m2 / 10)), e1 + e2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'basico',
            bloque: 'Notación científica aplicada',
            modalidad: 'problema_contexto',
            contexto: `Un laboratorio analiza ${sciToText(m1, e1)} muestras, y cada una contiene ${sciToText(m2, e2)} g de reactivo. Escribe el producto y expresa la masa total en notación científica.`,
            pista: 'Multiplica mantisas, suma exponentes y ajusta para que la mantisa quede en [1, 10).',
            expresion_latex: `\\left(${sciToLatex(m1, e1)}\\right) \\cdot \\left(${sciToLatex(m2, e2)}\\right)`,
            expresion_texto: `(${sciToText(m1, e1)}) · (${sciToText(m2, e2)})`,
            expresion_sympy: `(${sciToSymPy(m1, e1)}) * (${sciToSymPy(m2, e2)})`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, 'Multiplicar mantisas y sumar exponentes', 'mult_div', `Multiplicamos mantisas, sumamos exponentes (${e1} + (${e2})) y normalizamos en [1, 10).`, 'Al normalizar una mantisa ≥ 10 se suma 1 al exponente.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Dejar la mantisa fuera del intervalo [1, 10).',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Válido en ℝ.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        const m2 = randInt(rng, 2, 7);
        const q = randInt(rng, 2, 9);
        const m1 = m2 * q;
        const m1S = m1 >= 10 ? m1 : m1 * 10;
        const e1 = randInt(rng, 5, 9) + (m1 >= 10 ? 1 : 0);
        const e2 = randInt(rng, 2, 4);
        const resExp = e1 - e2 - (m1 >= 10 ? 1 : 0);
        const sciRes = formatSciFromScaled(BigInt(q), resExp);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'intermedio',
            bloque: 'Notación científica aplicada',
            modalidad: 'interpretacion',
            contexto: `Un servidor almacena ${sciToText(m1S, e1)} bytes y cada copia de seguridad ocupa ${sciToText(m2 * 10, e2)} bytes. ¿Cuántas copias caben como máximo? Expresa el cociente en notación científica.`,
            pista: 'Divide el total entre el tamaño de cada copia.',
            expresion_latex: `\\frac{${sciToLatex(m1S, e1)}}{${sciToLatex(m2 * 10, e2)}}`,
            expresion_texto: `(${sciToText(m1S, e1)}) / (${sciToText(m2 * 10, e2)})`,
            expresion_sympy: `(${sciToSymPy(m1S, e1)}) / (${sciToSymPy(m2 * 10, e2)})`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, 'Dividir mantisas y restar exponentes', 'mult_div', `Exponente inicial: ${e1} − ${e2} = ${e1 - e2}; al dividir ${(m1S / 10).toString().replace('.', ',')} entre ${m2} y normalizar la mantisa en [1, 10) obtenemos ${sciRes.texto}.`, 'No sumes los exponentes al dividir.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Multiplicar en lugar de dividir al calcular cuántas veces cabe una cantidad en otra.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Divisor positivo.' },
          })
        ) && idx++;
      } else {
        // Suma aplicada en notación científica con conversión de orden de magnitud
        const e1 = randInt(rng, 4, 8);
        const diff = pick(rng, [1, 2]);
        const e2 = e1 - diff;
        const m1 = randInt(rng, 14, 78);
        const m2 = randInt(rng, 15, 85);
        const valInt = BigInt(m1 * Math.pow(10, diff) + m2);
        const sciRes = formatSciFromScaled(valInt, e2 - 1);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4A-${pad3(idx)}`,
            curso: '4eso_a',
            dificultad: 'avanzado',
            bloque: 'Notación científica aplicada',
            modalidad: 'conexion_conceptos',
            contexto: `Dos parques solares generan ${sciToText(m1, e1)} kWh y ${sciToText(m2, e2)} kWh al año. Plantea la suma y exprésala correctamente en notación científica.`,
            pista: `Convierte primero ambos términos a potencia 10^${e1}.`,
            expresion_latex: `${sciToLatex(m1, e1)} + ${sciToLatex(m2, e2)}`,
            expresion_texto: `${sciToText(m1, e1)} + ${sciToText(m2, e2)}`,
            expresion_sympy: `${sciToSymPy(m1, e1)} + ${sciToSymPy(m2, e2)}`,
            pasos: [
              makeStep(1, sciRes.latex, sciRes.texto, `Igualar exponentes a 10^${e1}`, 'suma_resta', `Reescribimos el segundo sumando en potencia 10^${e1}, sumamos mantisas y normalizamos.`, 'No sumes los exponentes al sumar cantidades.', 'notacion_radicales_log', sciRes.sympy),
            ],
            solucion_latex: sciRes.latex,
            solucion_texto: sciRes.texto,
            solucion_sympy: sciRes.sympy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Sumar mantisas con exponentes distintos sin igualarlos antes.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Válido en ℝ.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

/* ==================== 4.º ESO · MAT. B — ACADÉMICAS (100) ==================== */
/* Racionalización (monomio, índice n, conjugado) y logaritmos. SIN complejos C. */
function generar4ESOB(): EjercicioCombinado[] {
  const rng = createPRNG(SEMILLA_BASE + 402);
  const out: EjercicioCombinado[] = [];
  let idx = 1;

  const curados: Array<Omit<EjercicioCombinado, 'id' | 'pasos_latex' | 'semilla' | 'dificultad'> & { dificultad: DificultadLegacy }> = [
    {
      curso: '4eso_b',
      dificultad: 'avanzado',
      bloque: 'Racionalización combinada',
      expresion_latex: '\\frac{2}{\\sqrt{3} - 1} - \\frac{\\sqrt{12}}{2}',
      expresion_texto: '2 / (√3 - 1) - √12 / 2',
      expresion_sympy: '2/(sqrt(3) - 1) - sqrt(12)/2',
      pasos: [
        makeStep(1, '\\frac{2(\\sqrt{3}+1)}{(\\sqrt{3}-1)(\\sqrt{3}+1)} - \\frac{2\\sqrt{3}}{2}', '2(√3 + 1)/((√3 - 1)(√3 + 1)) - 2√3/2', 'Conjugado y extracción de factores', 'parentesis', 'Multiplicamos la primera fracción por (√3 + 1)/(√3 + 1) y extraemos √12 = 2√3.', 'No multipliques solo por √3 en el denominador binomial.', 'notacion_radicales_log', '2*(sqrt(3) + 1)/(3 - 1) - sqrt(3)'),
        makeStep(2, '\\frac{2(\\sqrt{3}+1)}{3 - 1} - \\sqrt{3} = (\\sqrt{3} + 1) - \\sqrt{3}', '(√3 + 1) - √3', 'Suma por diferencia y simplificación', 'potencias', '(√3)² − 1² = 3 − 1 = 2 cancela con el 2 del numerador.', 'No pongas 3 + 1 = 4.', 'signos', '1'),
        makeStep(3, '1', '1', 'Agrupación de radicales', 'suma_resta', '√3 − √3 = 0 y queda 1 exacto.', 'Los términos irracionales se cancelan exactamente.', 'notacion_radicales_log', '1'),
      ],
      solucion_latex: '1',
      solucion_texto: '1',
      solucion_sympy: '1',
      valor_q_exacto: { num: '1', den: '1' },
      categoria_principal: 'notacion_radicales_log',
      trampa_habitual: 'Multiplicar por √3 en vez de por el conjugado (√3 + 1).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: '√3 − 1 ≠ 0.' },
    },
    {
      curso: '4eso_b',
      dificultad: 'medio',
      bloque: 'Operaciones combinadas logarítmicas',
      expresion_latex: '2\\log_2 4 + \\log_2 8 - 3\\log_2 2',
      expresion_texto: '2·log₂(4) + log₂(8) - 3·log₂(2)',
      expresion_sympy: '2*log(4,2) + log(8,2) - 3*log(2,2)',
      pasos: [
        makeStep(1, '2(2) + 3 - 3(1)', '2(2) + 3 - 3(1)', 'Definición de logaritmo', 'potencias', 'log₂(4) = 2, log₂(8) = 3 y log₂(2) = 1.', 'No sumes los argumentos dentro del logaritmo.', 'notacion_radicales_log', '4 + 3 - 3', {
          titulo: 'Usando propiedades de logaritmos',
          expresion_latex: '\\log_2\\!\\left(\\frac{4^2 \\cdot 8}{2^3}\\right) = \\log_2(16) = 4',
          expresion_texto: 'log₂((4²·8)/2³) = log₂(16) = 4',
          nota: 'Agrupar en un solo logaritmo es ideal cuando los valores no son potencias exactas.',
        }),
        makeStep(2, '4 + 3 - 3 = 4', '4 + 3 - 3 = 4', 'Jerarquía aritmética final', 'suma_resta', '2·2 = 4, 3·1 = 3 y 4 + 3 − 3 = 4.', 'No omitas multiplicar el coeficiente por el valor del logaritmo.', 'jerarquia', '4'),
      ],
      solucion_latex: '4',
      solucion_texto: '4',
      solucion_sympy: '4',
      valor_q_exacto: { num: '4', den: '1' },
      categoria_principal: 'notacion_radicales_log',
      trampa_habitual: 'Confundir log(a) + log(b) con log(a + b).',
      origen: 'curado',
      control_dominio: { tipo: 'valido', detalle: 'Argumentos positivos y base 2 > 0, ≠ 1.' },
    },
    {
      curso: '4eso_b',
      dificultad: 'trampa',
      bloque: 'Dominio de logaritmos',
      expresion_latex: '\\log_2(-8) + 3',
      expresion_texto: 'log₂(-8) + 3',
      expresion_sympy: 'log(-8, 2) + 3',
      pasos: [
        makeStep(1, '\\log_2(-8) \\notin \\mathbb{R}', 'log₂(-8) no existe en ℝ', 'Control de dominio logarítmico', 'potencias', '2^x > 0 para todo x ∈ ℝ: nunca puede valer −8.', 'No respondas −3: 2^(−3) = 1/8.', 'notacion_radicales_log', 'log(-8, 2) + 3'),
      ],
      solucion_latex: '\\text{Sin solución en } \\mathbb{R}',
      solucion_texto: 'Sin solución en ℝ',
      solucion_sympy: 'log(-8, 2) + 3',
      categoria_principal: 'notacion_radicales_log',
      trampa_habitual: 'Confundir exponente negativo con argumento negativo.',
      origen: 'curado',
      control_dominio: { tipo: 'log_no_positivo', detalle: 'Argumento −8 ≤ 0 fuera del dominio real.' },
    },
    {
      curso: '4eso_b',
      dificultad: 'trampa',
      bloque: 'Dominio de logaritmos',
      expresion_latex: '\\log_{10}(0)',
      expresion_texto: 'log₁₀(0)',
      expresion_sympy: 'log(0, 10)',
      pasos: [
        makeStep(1, '\\log_{10}(0) \\rightarrow \\text{Indefinido}', 'log₁₀(0) indefinido en ℝ', 'Control de dominio logarítmico', 'potencias', 'Ningún número real x cumple 10^x = 0.', 'log(0) no es 0 (el que vale 0 es log(1)).', 'notacion_radicales_log', '-oo'),
      ],
      solucion_latex: '\\text{No existe en } \\mathbb{R}',
      solucion_texto: 'No existe en ℝ',
      solucion_sympy: '-oo',
      categoria_principal: 'notacion_radicales_log',
      trampa_habitual: 'Confundir log(0) con log(1) = 0.',
      origen: 'curado',
      control_dominio: { tipo: 'log_no_positivo', detalle: 'Argumento 0 fuera de (0, +∞).' },
    },
  ];

  curados.forEach((c) => out.push(finalizeExercise({ ...c, id: `4B-${pad3(idx++)}` })));

  const seen = seedSeenForCourse('4eso_b', out);
  let attempts = 0;

  while (out.length < LIMITES_GENERADOR_BASE['4eso_b'] && attempts < 6000) {
    attempts++;
    const slot = idx - 1;
    const t = slot % 4;
    const sub = Math.floor(slot / 4) % 4;
    if (t === 0) {
      // Racionalización de monomio con variedad estructural
      if (sub === 0) {
        const p = pick(rng, [2, 3, 5, 6, 7, 10, 11, 13]);
        const a = p * randInt(rng, 1, 5);
        const b = randInt(rng, 1, 4);
        const f = ExactFrac.of(a, b * p);
        const coefTex = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `\\frac{${f.num}}{${f.den}}`;
        const coefTxt = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `(${f.toText()})`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'basico',
            bloque: 'Racionalización (monomio)',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${a}}{${b === 1 ? '' : b}\\sqrt{${p}}}`,
            expresion_texto: `${a} / (${b === 1 ? '' : b}√${p})`,
            expresion_sympy: `${a} / (${b}*sqrt(${p}))`,
            pasos: [
              makeStep(1, `\\frac{${a}\\sqrt{${p}}}{${b * p}}`, `${a}√${p} / ${b * p}`, 'Multiplicar por √p/√p', 'mult_div', `(√${p})² = ${p} elimina el radical del denominador.`, 'No eleves al cuadrado solo abajo.', 'notacion_radicales_log', `(${f.toSymPy()})*sqrt(${p})`),
              makeStep(2, `${coefTex}\\sqrt{${p}}`, `${coefTxt}√${p}`, 'Simplificación', 'mult_div', `Simplificamos ${a}/${b * p} = ${f.toText()}.`, 'Simplifica siempre la fracción exterior.', 'fracciones_mcm', `(${f.toSymPy()})*sqrt(${p})`),
            ],
            solucion_latex: `${coefTex}\\sqrt{${p}}`,
            solucion_texto: `${coefTxt}√${p}`,
            solucion_sympy: `(${f.toSymPy()})*sqrt(${p})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Olvidar simplificar la fracción exterior.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador positivo.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Racionalización con radical también en el numerador: a√q / √p
        const p = pick(rng, [2, 3, 5, 7]);
        const q = pick(rng, [2, 3, 5, 7, 11].filter((x) => x !== p));
        const a = randInt(rng, 2, 6);
        const f = ExactFrac.of(a, p);
        const simp = simplifyRadical(p * q, 2);
        const coef = f.mul(ExactFrac.of(simp.coef, 1));
        const cTex = coef.den === 1n ? (coef.num === 1n ? '' : `${coef.num}`) : `\\frac{${coef.num}}{${coef.den}}`;
        const cTxt = coef.den === 1n ? (coef.num === 1n ? '' : `${coef.num}`) : `(${coef.toText()})`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'intermedio',
            bloque: 'Racionalización (monomio)',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${a}\\sqrt{${q}}}{\\sqrt{${p}}}`,
            expresion_texto: `${a}√${q} / √${p}`,
            expresion_sympy: `${a}*sqrt(${q}) / sqrt(${p})`,
            pasos: [
              makeStep(1, `\\frac{${a}\\sqrt{${p * q}}}{${p}}`, `${a}√${p * q} / ${p}`, 'Multiplicar por √p/√p', 'mult_div', `En el numerador √${q}·√${p} = √${p * q}; en el denominador (√${p})² = ${p}.`, 'No multipliques por √q.', 'notacion_radicales_log', `(${coef.toSymPy()})*sqrt(${simp.rad})`),
              makeStep(2, `${cTex}\\sqrt{${simp.rad}}`, `${cTxt}√${simp.rad}`, 'Simplificación final', 'potencias', `Reducimos el radical y la fracción exterior: ${cTxt}√${simp.rad}.`, 'Comprueba si el coeficiente exterior admite simplificación.', 'fracciones_mcm', `(${coef.toSymPy()})*sqrt(${simp.rad})`),
            ],
            solucion_latex: `${cTex}\\sqrt{${simp.rad}}`,
            solucion_texto: `${cTxt}√${simp.rad}`,
            solucion_sympy: `(${coef.toSymPy()})*sqrt(${simp.rad})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Multiplicar por el radical del numerador en vez del denominador.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador positivo.' },
          })
        ) && idx++;
      } else {
        // Extraer factor antes de racionalizar: a / √(k²·p)
        const p = pick(rng, [2, 3, 5, 7]);
        const k = randInt(rng, 2, 4);
        const a = p * randInt(rng, 1, 4);
        const f = ExactFrac.of(a, k * p);
        const cTex = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `\\frac{${f.num}}{${f.den}}`;
        const cTxt = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `(${f.toText()})`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'intermedio',
            bloque: 'Racionalización (monomio)',
            modalidad: 'razonamiento',
            expresion_latex: `\\frac{${a}}{\\sqrt{${k * k * p}}}`,
            expresion_texto: `${a} / √${k * k * p}`,
            expresion_sympy: `${a} / sqrt(${k * k * p})`,
            pasos: [
              makeStep(1, `\\frac{${a}}{${k}\\sqrt{${p}}}`, `${a} / (${k}√${p})`, 'Extraer factores primero', 'potencias', `√${k * k * p} = ${k}√${p}: racionalizar ahora es mucho más simple.`, `Evita multiplicar por √${k * k * p} sin simplificar antes.`, 'notacion_radicales_log', `${a} / (${k}*sqrt(${p}))`),
              makeStep(2, `${cTex}\\sqrt{${p}}`, `${cTxt}√${p}`, 'Racionalizar y simplificar', 'mult_div', `Multiplicamos por √${p}/√${p} y reducimos ${a}/${k * p} = ${f.toText()}.`, 'Simplifica siempre la fracción final.', 'fracciones_mcm', `(${f.toSymPy()})*sqrt(${p})`),
            ],
            solucion_latex: `${cTex}\\sqrt{${p}}`,
            solucion_texto: `${cTxt}√${p}`,
            solucion_sympy: `(${f.toSymPy()})*sqrt(${p})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Racionalizar radicandos grandes sin extraer antes factores cuadrados.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador positivo.' },
          })
        ) && idx++;
      }
    } else if (t === 1) {
      // Racionalización índice n (conserva íntegra la regla Fase 3A de simplificación si mcd(k,n) > 1)
      const n = pick(rng, [3, 4, 5]);
      const p = pick(rng, [2, 3, 5, 7]);
      const k = randInt(rng, 1, n - 1);
      const falta = n - k;
      const a = p * randInt(rng, 1, 4);
      const coef = a / p;
      const radInt = Math.pow(p, falta);
      const cStr = coef === 1 ? '' : `${coef}`;
      const g = Number(bigGcd(BigInt(k), BigInt(n)));
      if (g > 1) {
        const nSimp = n / g;
        const kSimp = k / g;
        const faltaSimp = nSimp - kSimp;
        const radIntSimp = Math.pow(p, faltaSimp);
        const radSimpTex =
          nSimp === 2 && kSimp === 1
            ? `\\sqrt{${p}}`
            : `\\sqrt[${nSimp}]{${p}${kSimp === 1 ? '' : `^{${kSimp}}`}}`;
        const radSimpTxt =
          nSimp === 2 && kSimp === 1
            ? `√${p}`
            : `^${nSimp}√${kSimp === 1 ? `${p}` : `(${p}^${kSimp})`}`;
        const radConjTex =
          nSimp === 2 && faltaSimp === 1
            ? `\\sqrt{${p}}`
            : `\\sqrt[${nSimp}]{${radIntSimp}}`;
        const radConjTxt =
          nSimp === 2 && faltaSimp === 1
            ? `√${p}`
            : `^${nSimp}√${radIntSimp}`;
        const solSymPy =
          nSimp === 2 && faltaSimp === 1
            ? coef === 1
              ? `sqrt(${p})`
              : `${coef}*sqrt(${p})`
            : `${coef}*(${radIntSimp})**(Rational(1,${nSimp}))`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización índice n',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${a}}{\\sqrt[${n}]{${p}^{${k}}}}`,
            expresion_texto: `${a} / ^${n}√(${p}^${k})`,
            expresion_sympy: `${a} / (${p}**(Rational(${k},${n})))`,
            pasos: [
              makeStep(1, `\\frac{${a}}{${radSimpTex}}`, `${a} / ${radSimpTxt}`, 'Simplificar índice del radical', 'potencias', `Como m.c.d.(${k}, ${n}) = ${g}, simplificamos el índice: ^${n}√(${p}^${k}) = ${p}^(${k}/${n}) = ${p}^(${kSimp}/${nSimp}) = ${radSimpTxt}.`, `No racionalices directamente con ^${n}√(${p}^${falta}) sin simplificar antes el índice.`, 'notacion_radicales_log', `${a} / (${p}**(Rational(${kSimp},${nSimp})))`),
              makeStep(2, `\\frac{${a}${radConjTex}}{${p}}`, `${a}·${radConjTxt} / ${p}`, `Completar exponente hasta ${nSimp}`, 'potencias', `Multiplicamos numerador y denominador por ${radConjTxt} porque (${radSimpTxt}) · (${radConjTxt}) = ${p}.`, `No multipliques solo el denominador ni omitas la simplificación del índice.`, 'notacion_radicales_log', solSymPy),
              makeStep(3, `${cStr}${radConjTex}`, `${cStr}${radConjTxt}`, 'Simplificación final', 'mult_div', `Dividimos ${a}/${p} = ${coef} y obtenemos la forma irreducible ${cStr}${radConjTxt}.`, `No dejes ${cStr}^${n}√${radInt} sin simplificar el radical.`, 'notacion_radicales_log', solSymPy),
            ],
            solucion_latex: `${cStr}${radConjTex}`,
            solucion_texto: `${cStr}${radConjTxt}`,
            solucion_sympy: solSymPy,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Racionalizar sin simplificar antes el índice del radical cuando exponente e índice tienen divisor común.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador positivo.' },
          })
        ) && idx++;
      } else {
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización índice n',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${a}}{\\sqrt[${n}]{${p}^{${k}}}}`,
            expresion_texto: `${a} / ^${n}√(${p}^${k})`,
            expresion_sympy: `${a} / (${p}**(Rational(${k},${n})))`,
            pasos: [
              makeStep(1, `\\frac{${a}\\sqrt[${n}]{${radInt}}}{${p}}`, `${a}·^${n}√${radInt} / ${p}`, `Completar exponente hasta ${n}`, 'potencias', `Multiplicamos arriba y abajo por ^${n}√(${p}^${falta}).`, `No multipliques por ^${n}√(${p}^${k}).`, 'notacion_radicales_log', `${coef}*(${radInt})**(Rational(1,${n}))`),
              makeStep(2, `${cStr}\\sqrt[${n}]{${radInt}}`, `${cStr}^${n}√${radInt}`, 'Simplificación final', 'mult_div', `Dividimos ${a}/${p} = ${coef}.`, 'Verifica que el exponente completo sume el índice.', 'notacion_radicales_log', `${coef}*(${radInt})**(Rational(1,${n}))`),
            ],
            solucion_latex: `${cStr}\\sqrt[${n}]{${radInt}}`,
            solucion_texto: `${cStr}^${n}√${radInt}`,
            solucion_sympy: `${coef}*(${radInt})**(Rational(1,${n}))`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Usar el mismo radical en lugar de completar el exponente hasta el índice.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Denominador positivo.' },
          })
        ) && idx++;
      }
    } else if (t === 2) {
      // Racionalización con conjugado (raíz ± entero y doble raíz √a ± √b)
      if (sub === 0 || sub === 1) {
        const a = pick(rng, [2, 3, 5, 6, 7, 10, 11, 13, 14, 15]);
        const b = randInt(rng, 1, 4);
        const diff = a - b * b;
        if (diff === 0) continue;
        const isMinus = rng() > 0.5;
        const sO = isMinus ? '-' : '+';
        const sC = isMinus ? '+' : '-';
        const k = Math.abs(diff) * randInt(rng, 1, 3);
        const factor = k / diff;
        const fPref = factor === 1 ? '' : factor === -1 ? '-' : `${factor}`;
        const solLatex = factor === 1 ? `\\sqrt{${a}} ${sC} ${b}` : `${fPref}(\\sqrt{${a}} ${sC} ${b})`;
        const solTxt = factor === 1 ? `√${a} ${sC} ${b}` : `${fPref}(√${a} ${sC} ${b})`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización (conjugado)',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${k}}{\\sqrt{${a}} ${sO} ${b}}`,
            expresion_texto: `${k} / (√${a} ${sO} ${b})`,
            expresion_sympy: `${k} / (sqrt(${a}) ${sO} ${b})`,
            pasos: [
              makeStep(1, `\\frac{${k}(\\sqrt{${a}} ${sC} ${b})}{${diff}}`, `${k}(√${a} ${sC} ${b}) / (${diff})`, 'Multiplicar por el conjugado', 'potencias', `(√${a} ${sO} ${b})(√${a} ${sC} ${b}) = ${a} − ${b * b} = ${diff}.`, 'Es diferencia de cuadrados, no suma.', 'notacion_radicales_log', `${factor}*(sqrt(${a}) ${sC} ${b})`),
              makeStep(2, solLatex, solTxt, 'Simplificación final', 'mult_div', `Simplificamos ${k}/(${diff}) = ${factor}.`, 'Vigila el signo si el denominador sale negativo.', 'signos', `${factor}*(sqrt(${a}) ${sC} ${b})`),
            ],
            solucion_latex: solLatex,
            solucion_texto: solTxt,
            solucion_sympy: `${factor}*(sqrt(${a}) ${sC} ${b})`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Poner suma de cuadrados en vez de diferencia.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Denominador no nulo (${a} ≠ ${b * b}).` },
          })
        ) && idx++;
      } else {
        // Doble radical en el denominador: k / (√a ± √b)
        const pool = [2, 3, 5, 6, 7, 10, 11, 13];
        const a = pick(rng, pool);
        const b = pick(rng, pool.filter((x) => x < a));
        if (!b) continue;
        const diff = a - b;
        const isMinus = rng() > 0.5;
        const sO = isMinus ? '-' : '+';
        const sC = isMinus ? '+' : '-';
        const k = diff * randInt(rng, 1, 2);
        const factor = k / diff;
        const fPref = factor === 1 ? '' : `${factor}`;
        const solLatex = factor === 1 ? `\\sqrt{${a}} ${sC} \\sqrt{${b}}` : `${fPref}(\\sqrt{${a}} ${sC} \\sqrt{${b}})`;
        const solTxt = factor === 1 ? `√${a} ${sC} √${b}` : `${fPref}(√${a} ${sC} √${b})`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización (conjugado)',
            modalidad: 'multipaso',
            expresion_latex: `\\frac{${k}}{\\sqrt{${a}} ${sO} \\sqrt{${b}}}`,
            expresion_texto: `${k} / (√${a} ${sO} √${b})`,
            expresion_sympy: `${k} / (sqrt(${a}) ${sO} sqrt(${b}))`,
            pasos: [
              makeStep(1, `\\frac{${k}(\\sqrt{${a}} ${sC} \\sqrt{${b}})}{${diff}}`, `${k}(√${a} ${sC} √${b}) / ${diff}`, 'Conjugado con dos radicales', 'potencias', `(√${a} ${sO} √${b})(√${a} ${sC} √${b}) = ${a} − ${b} = ${diff}.`, 'No multipliques por solo uno de los radicales.', 'notacion_radicales_log', `${factor}*(sqrt(${a}) ${sC} sqrt(${b}))`),
              makeStep(2, solLatex, solTxt, 'Simplificación final', 'mult_div', `Simplificamos ${k}/${diff} = ${factor}.`, 'Comprueba que ambas raíces queden en el numerador.', 'notacion_radicales_log', `${factor}*(sqrt(${a}) ${sC} sqrt(${b}))`),
            ],
            solucion_latex: solLatex,
            solucion_texto: solTxt,
            solucion_sympy: `${factor}*(sqrt(${a}) ${sC} sqrt(${b}))`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Intentar racionalizar multiplicando solo por √a en lugar del conjugado completo.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: `Denominador positivo (${a} > ${b}).` },
          })
        ) && idx++;
      }
    } else {
      // Logaritmos: PROHIBIDO log(1), argumentos repetidos o cancelaciones triviales = 0
      if (sub === 0) {
        const b = pick(rng, [2, 3, 5, 10]);
        const p = randInt(rng, 2, 5);
        const q = randInt(rng, 1, 4);
        const r = randInt(rng, 1, 3);
        if (p === q || q === r || p === r) continue;
        const k = randInt(rng, 1, 3);
        const res = p + q - k * r;
        if (res === 0) continue;
        const a1 = Math.pow(b, p);
        const a2 = Math.pow(b, q);
        const a3 = Math.pow(b, r);
        const subB = b === 10 ? '' : `_${b}`;
        const txtB = b === 10 ? 'log' : `log_${b}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'medio',
            bloque: 'Logaritmos',
            modalidad: 'multipaso',
            expresion_latex: `\\log${subB}(${a1}) + \\log${subB}(${a2}) - ${k}\\log${subB}(${a3})`,
            expresion_texto: `${txtB}(${a1}) + ${txtB}(${a2}) - ${k}·${txtB}(${a3})`,
            expresion_sympy: `log(${a1},${b}) + log(${a2},${b}) - ${k}*log(${a3},${b})`,
            pasos: [
              makeStep(1, `${p} + ${q} - ${k} \\cdot ${r}`, `${p} + ${q} - ${k} · ${r}`, 'Definición de logaritmo', 'potencias', `${b}^${p} = ${a1}, ${b}^${q} = ${a2}, ${b}^${r} = ${a3}.`, 'No sumes los argumentos dentro de un único logaritmo.', 'notacion_radicales_log', `${res}`),
              makeStep(2, `${res}`, `${res}`, 'Jerarquía aritmética final', 'suma_resta', `${p + q} − ${k * r} = ${res}.`, 'Multiplica antes de restar.', 'jerarquia', `${res}`),
            ],
            solucion_latex: `${res}`,
            solucion_texto: `${res}`,
            solucion_sympy: `${res}`,
            valor_q_exacto: { num: `${res}`, den: '1' },
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Aplicar mal la suma de logaritmos.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Argumentos positivos distintos entre sí y > 1.' },
          })
        ) && idx++;
      } else if (sub === 1) {
        // Cambio de base exacto: log_{b^m}(b^p) = p / m
        const b = pick(rng, [2, 3, 5]);
        const m = pick(rng, [2, 3]);
        const p = randInt(rng, 2, 6);
        if (p === m) continue;
        const baseVal = Math.pow(b, m);
        const argVal = Math.pow(b, p);
        if (argVal > 2500) continue;
        const res = ExactFrac.of(p, m);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Logaritmos',
            modalidad: 'conexion_conceptos',
            contexto: `Usa cambio de base a base ${b} para calcular exactamente el logaritmo sin calculadora.`,
            pista: `log_${baseVal}(${argVal}) = log_${b}(${argVal}) / log_${b}(${baseVal}).`,
            expresion_latex: `\\log_{${baseVal}}(${argVal})`,
            expresion_texto: `log_${baseVal}(${argVal})`,
            expresion_sympy: `log(${argVal}, ${baseVal})`,
            pasos: [
              makeStep(1, `\\frac{\\log_{${b}}(${argVal})}{\\log_{${b}}(${baseVal})} = \\frac{${p}}{${m}}`, `log_${b}(${argVal}) / log_${b}(${baseVal}) = ${p}/${m}`, `Cambio a base ${b}`, 'potencias', `${argVal} = ${b}^${p} y ${baseVal} = ${b}^${m}.`, 'No dividas el argumento entre la base.', 'notacion_radicales_log', res.toSymPy()),
              makeStep(2, res.toLatex(), res.toText(), 'Fracción irreducible', 'mult_div', `Comprobación: ${baseVal}^(${res.toText()}) = ${argVal}.`, 'Simplifica siempre la fracción resultante.', 'fracciones_mcm', res.toSymPy()),
            ],
            solucion_latex: res.toLatex(),
            solucion_texto: res.toText(),
            solucion_sympy: res.toSymPy(),
            valor_q_exacto: res.toSerialized(),
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Invertir la fracción en la fórmula de cambio de base.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Base > 1 y argumento > 1.' },
          })
        ) && idx++;
      } else if (sub === 2) {
        // Inverso logarítmico: log_b(x) = n => x = b^n
        const b = pick(rng, [2, 3, 4, 5, 10]);
        const n = b === 10 ? pick(rng, [2, 3, 4]) : b === 5 ? pick(rng, [2, 3, 4]) : pick(rng, [2, 3, 4, 5]);
        const x = Math.pow(b, n);
        const subB = b === 10 ? '' : `_${b}`;
        const txtB = b === 10 ? 'log' : `log_${b}`;
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'intermedio',
            bloque: 'Logaritmos',
            modalidad: 'inverso',
            contexto: `Halla el argumento positivo x que cumple ${txtB}(x) = ${n} aplicando la definición de logaritmo.`,
            pista: `log_b(x) = n equivale exactamente a x = bⁿ.`,
            expresion_latex: `${b}^{${n}}`,
            expresion_texto: `x si ${txtB}(x) = ${n}`,
            expresion_sympy: `${b}**${n}`,
            pasos: [
              makeStep(1, `x = ${b}^{${n}}`, `x = ${b}^${n}`, 'Definición exponencial', 'potencias', `Si ${txtB}(x) = ${n}, entonces x es ${b} elevado a ${n}.`, `No calcules ${b} · ${n} ni ${n}^${b}.`, 'notacion_radicales_log', `${x}`),
              makeStep(2, `${x}`, `${x}`, 'Valor exacto de x', 'potencias', `Obtenemos x = ${x}. Comprobación: ${txtB}(${x}) = ${n}.`, 'Verifica que x > 0.', 'potencias_raices', `${x}`),
            ],
            solucion_latex: `${x}`,
            solucion_texto: `${x}`,
            solucion_sympy: `${x}`,
            valor_q_exacto: { num: `${x}`, den: '1' },
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Confundir bⁿ con nᵇ o con b·n.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Argumento positivo en ℝ.' },
          })
        ) && idx++;
      } else {
        // Comparación de dos logaritmos en distintas bases
        const b1 = pick(rng, [2, 3, 5]);
        const b2 = pick(rng, [2, 3, 5, 10].filter((x) => x !== b1));
        const e1 = randInt(rng, 2, 5);
        const e2 = randInt(rng, 2, 4);
        if (e1 === e2) continue;
        const a1 = Math.pow(b1, e1);
        const a2 = Math.pow(b2, e2);
        const l1 = b1 === 10 ? `log(${a1})` : `log_${b1}(${a1})`;
        const l2 = b2 === 10 ? `log(${a2})` : `log_${b2}(${a2})`;
        const l1Latex = b1 === 10 ? `\\log(${a1})` : `\\log_{${b1}}(${a1})`;
        const l2Latex = b2 === 10 ? `\\log(${a2})` : `\\log_{${b2}}(${a2})`;
        const mayor = e1 > e2 ? l1 : l2;
        const mayorLatex = e1 > e2 ? l1Latex : l2Latex;
        const diff = Math.abs(e1 - e2);
        acceptUnique(
          out,
          seen,
          finalizeExercise({
            id: `4B-${pad3(idx)}`,
            curso: '4eso_b',
            dificultad: 'intermedio',
            bloque: 'Logaritmos',
            modalidad: 'comparacion',
            contexto: `¿Qué logaritmo es mayor: ${l1} o ${l2}? Calcula ambos valores exactos y su diferencia.`,
            pista: 'Un argumento mayor no siempre da un logaritmo mayor si cambia la base.',
            expresion_latex: `${l1Latex} \\; \\text{vs} \\; ${l2Latex}`,
            expresion_texto: `${l1} vs ${l2}`,
            expresion_sympy: `Abs(log(${a1},${b1}) - log(${a2},${b2}))`,
            pasos: [
              makeStep(1, `${e1} \\; \\text{vs} \\; ${e2}`, `${l1} = ${e1} ; ${l2} = ${e2}`, 'Evaluar ambos logaritmos', 'potencias', `${b1}^${e1} = ${a1} y ${b2}^${e2} = ${a2}.`, 'No compares directamente los argumentos con bases distintas.', 'notacion_radicales_log', `${diff}`),
              makeStep(2, `${mayorLatex} \\; (+${diff})`, `Mayor: ${mayor} (+${diff})`, 'Comparación exacta', 'suma_resta', `La diferencia entre ambos es ${diff}.`, 'Comprueba las dos potencias.', 'lectura_copiado', `${diff}`),
            ],
            solucion_latex: `${mayorLatex} \\; (+${diff})`,
            solucion_texto: `${mayor} (${e1} vs ${e2}, +${diff})`,
            solucion_sympy: `${diff}`,
            categoria_principal: 'notacion_radicales_log',
            trampa_habitual: 'Decidir por el tamaño del argumento ignorando el efecto de la base.',
            origen: 'generado',
            control_dominio: { tipo: 'valido', detalle: 'Argumentos > 1 y bases > 1.' },
          })
        ) && idx++;
      }
    }
  }
  return out;
}

let cachedBanco: EjercicioCombinado[] | null = null;

export function obtenerBancoCompleto(): EjercicioCombinado[] {
  if (cachedBanco) return cachedBanco;
  cachedBanco = [
    ...generarPrimaria6(),
    ...generar1ESO(),
    ...generar2ESO(),
    ...generar3ESO(),
    ...generar4ESOA(),
    ...generar4ESOB(),
    ...obtenerTodaProfundizacion(),
  ];
  return cachedBanco;
}

export function obtenerBancoPorCurso(curso: CursoESO): EjercicioCombinado[] {
  return obtenerBancoCompleto().filter((e) => e.curso === curso);
}

export function totalEjerciciosPortal(): number {
  return obtenerBancoCompleto().length;
}

export function construirExportacionBanco(cursoFiltro?: CursoESO): BancoExportadoJSON {
  const todos = obtenerBancoCompleto();
  const ejercicios = cursoFiltro ? todos.filter((e) => e.curso === cursoFiltro) : todos;
  const por_curso: Record<CursoESO, number> = {
    primaria6: ejercicios.filter((e) => e.curso === 'primaria6').length,
    '1eso': ejercicios.filter((e) => e.curso === '1eso').length,
    '2eso': ejercicios.filter((e) => e.curso === '2eso').length,
    '3eso': ejercicios.filter((e) => e.curso === '3eso').length,
    '4eso_a': ejercicios.filter((e) => e.curso === '4eso_a').length,
    '4eso_b': ejercicios.filter((e) => e.curso === '4eso_b').length,
  };
  return {
    schema_version: '2.0.0',
    portal: 'Sergio S. Edu',
    normativa: 'LOMLOE (RD 217/2022 y RD 157/2022)',
    generado_en: new Date().toISOString(),
    semilla_base: SEMILLA_BASE,
    privacidad: 'anonimo_local_sin_datos_personales',
    total_ejercicios: ejercicios.length,
    por_curso,
    ejercicios,
  };
}

export function verificarReduccionExacta(e: EjercicioCombinado): boolean {
  if (!e.valor_q_exacto) return true;
  try {
    const n = BigInt(e.valor_q_exacto.num);
    const d = BigInt(e.valor_q_exacto.den);
    if (d <= 0n) return false;
    return bigGcd(n, d) === 1n;
  } catch {
    return false;
  }
}
