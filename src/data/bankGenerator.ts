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

  while (out.length < LIMITES_GENERADOR_BASE.primaria6) {
    const t = (idx - 1) % 3;
    if (t === 0) {
      // a - b*(c+d) + k*m : m  (todo en N >= 0)
      const b = randInt(rng, 2, 4);
      const c = randInt(rng, 1, 5);
      const d = randInt(rng, 1, 4);
      const prod = b * (c + d);
      const a = prod + randInt(rng, 2, 18);
      const div = randInt(rng, 2, 5);
      const coc = randInt(rng, 2, 6);
      const num = div * coc;
      const res = a - prod + coc;
      out.push(
        finalizeExercise({
          id: `P6-${pad3(idx++)}`,
          curso: 'primaria6',
          dificultad: 'basico',
          bloque: 'Jerarquía en ℕ',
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
      );
    } else if (t === 1) {
      // Potencias n^2 y n^3 positivas en N
      const a = randInt(rng, 2, 5);
      const e = a <= 3 ? pick(rng, [2, 3]) : 2;
      const b = randInt(rng, 2, 6);
      const p1 = Math.pow(a, e);
      const p2 = b * b;
      const c = randInt(rng, 1, 5);
      const res = p1 + p2 + c;
      out.push(
        finalizeExercise({
          id: `P6-${pad3(idx++)}`,
          curso: 'primaria6',
          dificultad: 'basico',
          bloque: 'Cuadrados y cubos',
          expresion_latex: `${a}^{${e}} + ${b}^2 + ${c}`,
          expresion_texto: `${a}^${e} + ${b}² + ${c}`,
          expresion_sympy: `${a}**${e} + ${b}**2 + ${c}`,
          pasos: [
            makeStep(1, `${p1} + ${p2} + ${c}`, `${p1} + ${p2} + ${c}`, 'Potencias primero', 'potencias', `${a}^${e} = ${p1} y ${b}² = ${p2}.`, `No multipliques base por exponente (${a}·${e}).`, 'potencias_raices', `${p1} + ${p2} + ${c}`),
            makeStep(2, `${res}`, `${res}`, 'Suma final', 'suma_resta', `Sumamos los resultados en ℕ: ${p1} + ${p2} + ${c} = ${res}.`, 'Comprueba los cálculos intermedios.', 'lectura_copiado', `${res}`),
          ],
          solucion_latex: `${res}`,
          solucion_texto: `${res}`,
          solucion_sympy: `${res}`,
          valor_q_exacto: { num: `${res}`, den: '1' },
          categoria_principal: 'potencias_raices',
          trampa_habitual: `Multiplicar ${a} por ${e} en lugar de repetir la base.`,
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Cuadrados y cubos en ℕ.' },
        })
      );
    } else {
      // Fracciones positivas sencillas con m.c.m.
      const d1 = pick(rng, [2, 3, 4, 5, 6]);
      const d2 = pick(rng, [2, 3, 4, 6]);
      const f1 = ExactFrac.of(randInt(rng, 1, d1), d1);
      const f2 = ExactFrac.of(randInt(rng, 1, d2), d2);
      const res = f1.add(f2);
      const mcm = lcmNumber(Number(f1.den), Number(f2.den));
      out.push(
        finalizeExercise({
          id: `P6-${pad3(idx++)}`,
          curso: 'primaria6',
          dificultad: 'medio',
          bloque: 'Fracciones positivas',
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
      );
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

  const cuadrados = [4, 9, 16, 25, 36, 49, 64, 81];

  while (out.length < LIMITES_GENERADOR_BASE['1eso']) {
    const t = (idx - 1) % 4;
    if (t === 0) {
      // (-a) + (+b) - (-c)*(-d)
      const a = randInt(rng, 2, 12);
      const b = randInt(rng, 2, 14);
      const c = randInt(rng, 2, 6);
      const d = randInt(rng, 2, 5);
      const prod = c * d; // (-c)*(-d) = +prod
      const res = -a + b - prod;
      out.push(
        finalizeExercise({
          id: `1ESO-${pad3(idx++)}`,
          curso: '1eso',
          dificultad: 'basico',
          bloque: 'Enteros y signos (ℤ)',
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
      );
    } else if (t === 1) {
      // a - b*[(-c) + d*(-e)]
      const a = randInt(rng, 5, 25);
      const b = randInt(rng, 2, 4);
      const c = randInt(rng, 1, 7);
      const d = randInt(rng, 2, 5);
      const e = randInt(rng, 1, 5);
      const inside = -c + d * -e;
      const res = a - b * inside;
      out.push(
        finalizeExercise({
          id: `1ESO-${pad3(idx++)}`,
          curso: '1eso',
          dificultad: 'medio',
          bloque: 'Corchetes y paréntesis',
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
      );
    } else if (t === 2) {
      // [(-a)^3 + √sq] * (-b) - (-c*d):(+d)
      const a = pick(rng, [2, 3]);
      const sq = pick(rng, cuadrados);
      const rsq = Math.round(Math.sqrt(sq));
      const p3 = -(a * a * a);
      const brk = p3 + rsq;
      const b = randInt(rng, 2, 5);
      const d = randInt(rng, 2, 5);
      const coc = randInt(rng, 2, 7);
      const num = d * coc;
      const res = brk * -b + coc;
      out.push(
        finalizeExercise({
          id: `1ESO-${pad3(idx++)}`,
          curso: '1eso',
          dificultad: 'avanzado',
          bloque: 'Potencias naturales y raíces',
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
      );
    } else {
      // Signo delante de paréntesis y -a^2 vs (-a)^2
      const x = randInt(rng, 2, 9);
      const y = randInt(rng, x + 1, 14);
      const a = randInt(rng, 2, 6);
      const res = -(x - y) - a * a + a * a; // simplifica limpio
      const extra = randInt(rng, 1, 5);
      const finalRes = res - extra;
      out.push(
        finalizeExercise({
          id: `1ESO-${pad3(idx++)}`,
          curso: '1eso',
          dificultad: 'trampa',
          bloque: '-a² frente a (-a)²',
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
      );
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

  while (out.length < LIMITES_GENERADOR_BASE['2eso']) {
    const t = (idx - 1) % 4;
    if (t === 0) {
      // a/b - c/d * (e/f - g/h)
      const f1 = ExactFrac.of(randInt(rng, 1, 5), pick(rng, [2, 3, 4, 5, 6]));
      const f2 = ExactFrac.of(randInt(rng, 1, 3), pick(rng, [2, 3, 4]));
      const f3 = ExactFrac.of(randInt(rng, 1, 4), pick(rng, [2, 3, 5]));
      const f4 = ExactFrac.of(randInt(rng, 2, 7), pick(rng, [3, 4, 6]));
      const par = f3.sub(f4);
      const prod = f2.mul(par);
      const res = f1.sub(prod);
      out.push(
        finalizeExercise({
          id: `2ESO-${pad3(idx++)}`,
          curso: '2eso',
          dificultad: 'medio',
          bloque: 'Fracciones con signo (ℚ)',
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
      );
    } else if (t === 1) {
      // Generatriz pura/mixta + fracción
      const ent = randInt(rng, 0, 2);
      const per = randInt(rng, 1, 8);
      const mix = rng() > 0.5;
      const ante = mix ? String(randInt(rng, 1, 5)) : '';
      const fGen = ExactFrac.fromRepeatingDecimal(ent, ante, String(per));
      const f2 = ExactFrac.of(randInt(rng, 1, 5), pick(rng, [2, 3, 4, 6]));
      const res = fGen.add(f2);
      const decTex = mix ? `${ent},${ante}\\overline{${per}}` : `${ent},\\overline{${per}}`;
      const decTxt = mix ? `${ent},${ante}${per}̂` : `${ent},${per}̂`;
      out.push(
        finalizeExercise({
          id: `2ESO-${pad3(idx++)}`,
          curso: '2eso',
          dificultad: 'medio',
          bloque: 'Fracción generatriz',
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
      );
    } else if (t === 2) {
      // Exponentes negativos: (a/b)^(-2) - (c/d)^(-1)
      const f1 = ExactFrac.of(randInt(rng, 2, 5), randInt(rng, 2, 5));
      const f2 = ExactFrac.of(randInt(rng, 2, 6), randInt(rng, 1, 5));
      const p1 = f1.pow(-2);
      const p2 = f2.pow(-1);
      const res = p1.sub(p2);
      out.push(
        finalizeExercise({
          id: `2ESO-${pad3(idx++)}`,
          curso: '2eso',
          dificultad: 'avanzado',
          bloque: 'Exponentes negativos',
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
          control_dominio: { tipo: 'valido', detalle: 'Bases no nulas.' },
        })
      );
    } else {
      // Castillo de 2 pisos
      const a = randInt(rng, 1, 3);
      const b = randInt(rng, 1, 4);
      const c = pick(rng, [2, 3, 4]);
      const d = randInt(rng, 2, 4);
      const e = randInt(rng, 1, 3);
      const f = pick(rng, [2, 3, 4]);
      const numF = ExactFrac.of(a, 1).add(ExactFrac.of(b, c));
      const denF = ExactFrac.of(d, 1).sub(ExactFrac.of(e, f));
      if (denF.num === 0n) continue;
      const res = numF.div(denF);
      out.push(
        finalizeExercise({
          id: `2ESO-${pad3(idx++)}`,
          curso: '2eso',
          dificultad: 'avanzado',
          bloque: 'Castillo de fracciones',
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
      );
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

  const radBases = [2, 3, 5, 6, 7];
  while (out.length < LIMITES_GENERADOR_BASE['3eso']) {
    const t = (idx - 1) % 3;
    if (t === 0) {
      // Radicales semejantes
      const p = pick(rng, radBases);
      const k1 = randInt(rng, 2, 5);
      const k2 = randInt(rng, 2, 4);
      const k3 = randInt(rng, 2, 4);
      const c1 = randInt(rng, 1, 3);
      const c2 = randInt(rng, 1, 3);
      const tot = c1 * k1 - c2 * k2 + k3;
      const solLatex = tot === 0 ? '0' : tot === 1 ? `\\sqrt{${p}}` : `${tot}\\sqrt{${p}}`;
      const solTxt = tot === 0 ? '0' : tot === 1 ? `√${p}` : `${tot}√${p}`;
      out.push(
        finalizeExercise({
          id: `3ESO-${pad3(idx++)}`,
          curso: '3eso',
          dificultad: 'medio',
          bloque: 'Radicales semejantes',
          expresion_latex: `${c1 === 1 ? '' : c1}\\sqrt{${k1 * k1 * p}} - ${c2 === 1 ? '' : c2}\\sqrt{${k2 * k2 * p}} + \\sqrt{${k3 * k3 * p}}`,
          expresion_texto: `${c1 === 1 ? '' : c1}√${k1 * k1 * p} - ${c2 === 1 ? '' : c2}√${k2 * k2 * p} + √${k3 * k3 * p}`,
          expresion_sympy: `${c1}*sqrt(${k1 * k1 * p}) - ${c2}*sqrt(${k2 * k2 * p}) + sqrt(${k3 * k3 * p})`,
          pasos: [
            makeStep(1, `${c1 * k1}\\sqrt{${p}} - ${c2 * k2}\\sqrt{${p}} + ${k3}\\sqrt{${p}}`, `${c1 * k1}√${p} - ${c2 * k2}√${p} + ${k3}√${p}`, 'Extracción de factores', 'potencias', `Extraemos factores cuadrados dejando todos con √${p}.`, 'No sumes los radicandos.', 'notacion_radicales_log', `${tot}*sqrt(${p})`),
            makeStep(2, solLatex, solTxt, 'Suma de semejantes', 'suma_resta', `Agrupamos: ${c1 * k1} − ${c2 * k2} + ${k3} = ${tot}.`, `Mantén √${p} sin alterar.`, 'notacion_radicales_log', `${tot}*sqrt(${p})`),
          ],
          solucion_latex: solLatex,
          solucion_texto: solTxt,
          solucion_sympy: `${tot}*sqrt(${p})`,
          categoria_principal: 'notacion_radicales_log',
          trampa_habitual: 'Intentar sumar los radicandos directamente.',
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos.' },
        })
      );
    } else if (t === 1) {
      // Notación científica avanzada con distinto exponente
      const e1 = randInt(rng, -4, 7);
      const diff = pick(rng, [1, 2]);
      const e2 = e1 - diff;
      const m1 = randInt(rng, 12, 85);
      const m2 = randInt(rng, 15, 90);
      const valInt = BigInt(m1 * Math.pow(10, diff) + m2);
      const sciRes = formatSciFromScaled(valInt, e2 - 1);
      out.push(
        finalizeExercise({
          id: `3ESO-${pad3(idx++)}`,
          curso: '3eso',
          dificultad: 'medio',
          bloque: 'Notación científica avanzada',
          expresion_latex: `${sciToLatex(m1, e1)} + ${sciToLatex(m2, e2)}`,
          expresion_texto: `${sciToText(m1, e1)} + ${sciToText(m2, e2)}`,
          expresion_sympy: `${sciToSymPy(m1, e1)} + ${sciToSymPy(m2, e2)}`,
          pasos: [
            makeStep(1, sciRes.latex, sciRes.texto, `Igualar a 10^${e1} y sumar`, 'suma_resta', `Desplazamos la coma del término de exponente ${e2} hacia la izquierda (${diff} lugar${diff > 1 ? 'es' : ''}), sumamos mantisas y normalizamos en [1, 10).`, 'Nunca sumes exponentes al sumar potencias de 10.', 'notacion_radicales_log', sciRes.sympy),
          ],
          solucion_latex: sciRes.latex,
          solucion_texto: sciRes.texto,
          solucion_sympy: sciRes.sympy,
          categoria_principal: 'notacion_radicales_log',
          trampa_habitual: 'Sumar las mantisas sin igualar el exponente de 10.',
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Válido en ℝ.' },
        })
      );
    } else {
      // Producto de radicales del mismo índice
      const a = pick(rng, [2, 3, 5, 6, 8, 12]);
      const b = pick(rng, [2, 3, 5, 6, 8, 10]);
      const simp = simplifyRadical(a * b, 2);
      const solLatex = simp.rad === 1 ? `${simp.coef}` : `${simp.coef}\\sqrt{${simp.rad}}`;
      const solTxt = simp.rad === 1 ? `${simp.coef}` : `${simp.coef}√${simp.rad}`;
      out.push(
        finalizeExercise({
          id: `3ESO-${pad3(idx++)}`,
          curso: '3eso',
          dificultad: 'basico',
          bloque: 'Producto de radicales',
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
          control_dominio: { tipo: 'valido', detalle: 'Radicandos positivos.' },
        })
      );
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

  while (out.length < LIMITES_GENERADOR_BASE['4eso_a']) {
    const t = (idx - 1) % 3;
    if (t === 0) {
      // Porcentajes encadenados: C * (1+p/100) * (1-q/100)
      const cap = pick(rng, [100, 200, 250, 400, 500, 1000]);
      const p = pick(rng, [10, 15, 20, 25]);
      const q = pick(rng, [10, 20, 30]);
      const iv1 = ExactFrac.of(100 + p, 100);
      const iv2 = ExactFrac.of(100 - q, 100);
      const res = ExactFrac.of(cap, 1).mul(iv1).mul(iv2);
      out.push(
        finalizeExercise({
          id: `4A-${pad3(idx++)}`,
          curso: '4eso_a',
          dificultad: 'basico',
          bloque: 'Porcentajes encadenados',
          expresion_latex: `${cap} \\cdot \\left(1 + \\frac{${p}}{100}\\right) \\cdot \\left(1 - \\frac{${q}}{100}\\right)`,
          expresion_texto: `${cap} · (1 + ${p}/100) · (1 - ${q}/100)`,
          expresion_sympy: `${cap} * (${iv1.toSymPy()}) * (${iv2.toSymPy()})`,
          pasos: [
            makeStep(1, `${cap} \\cdot ${iv1.toLatex()} \\cdot ${iv2.toLatex()}`, `${cap} · ${iv1.toText()} · ${iv2.toText()}`, 'Índices de variación', 'parentesis', `Aumento +${p}% → ×${iv1.toText()}; descuento −${q}% → ×${iv2.toText()}.`, 'No sumes ni restes porcentajes directamente.', 'fracciones_mcm', res.toSymPy()),
            makeStep(2, res.toLatex(), res.toText(), 'Valor final exacto', 'mult_div', `Multiplicando en cadena obtenemos ${res.toText()}.`, 'Recuerda aplicar el segundo porcentaje sobre el valor ya modificado.', 'jerarquia', res.toSymPy()),
          ],
          solucion_latex: res.toLatex(),
          solucion_texto: res.toText(),
          solucion_sympy: res.toSymPy(),
          valor_q_exacto: res.toSerialized(),
          categoria_principal: 'jerarquia',
          trampa_habitual: 'Restar p − q directamente en vez de multiplicar índices.',
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
        })
      );
    } else if (t === 1) {
      // Interés compuesto A = C * (1 + r/100)^2
      const cap = pick(rng, [100, 200, 500, 1000, 2000]);
      const r = pick(rng, [2, 4, 5, 10]);
      const base = ExactFrac.of(100 + r, 100);
      const res = ExactFrac.of(cap, 1).mul(base.pow(2));
      out.push(
        finalizeExercise({
          id: `4A-${pad3(idx++)}`,
          curso: '4eso_a',
          dificultad: 'medio',
          bloque: 'Interés compuesto',
          expresion_latex: `${cap} \\cdot \\left(1 + \\frac{${r}}{100}\\right)^2`,
          expresion_texto: `${cap} · (1 + ${r}/100)²`,
          expresion_sympy: `${cap} * (${base.toSymPy()})**2`,
          pasos: [
            makeStep(1, `${cap} \\cdot \\left(${base.toLatex()}\\right)^2`, `${cap} · (${base.toText()})²`, 'Paréntesis primero', 'parentesis', `Calculamos el índice anual: 1 + ${r}/100 = ${base.toText()}.`, 'No multipliques por el capital antes de elevar al cuadrado.', 'jerarquia', `${cap} * (${base.pow(2).toSymPy()})`),
            makeStep(2, `${cap} \\cdot ${base.pow(2).toLatex()} = ${res.toLatex()}`, `${cap} · ${base.pow(2).toText()} = ${res.toText()}`, 'Capitalización compuesta', 'potencias', `Elevamos el índice al cuadrado y multiplicamos por ${cap}: ${res.toText()}.`, 'No lo confundas con el interés simple (que usa ·2 en lugar de ^2).', 'potencias_raices', res.toSymPy()),
          ],
          solucion_latex: res.toLatex(),
          solucion_texto: res.toText(),
          solucion_sympy: res.toSymPy(),
          valor_q_exacto: res.toSerialized(),
          categoria_principal: 'potencias_raices',
          trampa_habitual: 'Aplicar interés simple en lugar de elevar (1 + r) al exponente t.',
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Exacto en ℚ.' },
        })
      );
    } else {
      // Notación científica aplicada (producto)
      const m1 = randInt(rng, 2, 9) * 10;
      const m2 = randInt(rng, 2, 7) * 10;
      const e1 = randInt(rng, 2, 7);
      const e2 = randInt(rng, -3, 3);
      const sciRes = formatSciFromScaled(BigInt((m1 / 10) * (m2 / 10)), e1 + e2);
      out.push(
        finalizeExercise({
          id: `4A-${pad3(idx++)}`,
          curso: '4eso_a',
          dificultad: 'basico',
          bloque: 'Notación científica aplicada',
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
      );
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

  while (out.length < LIMITES_GENERADOR_BASE['4eso_b']) {
    const t = (idx - 1) % 4;
    if (t === 0) {
      // Racionalización de monomio a / (b√p)
      const p = pick(rng, [2, 3, 5, 6, 7]);
      const a = p * randInt(rng, 1, 4);
      const b = randInt(rng, 1, 3);
      const f = ExactFrac.of(a, b * p);
      const coefTex = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `\\frac{${f.num}}{${f.den}}`;
      const coefTxt = f.den === 1n ? (f.num === 1n ? '' : `${f.num}`) : `(${f.toText()})`;
      out.push(
        finalizeExercise({
          id: `4B-${pad3(idx++)}`,
          curso: '4eso_b',
          dificultad: 'basico',
          bloque: 'Racionalización (monomio)',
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
      );
    } else if (t === 1) {
      // Racionalización índice n
      const n = pick(rng, [3, 4]);
      const p = pick(rng, [2, 3, 5]);
      const k = randInt(rng, 1, n - 1);
      const falta = n - k;
      const a = p * randInt(rng, 1, 3);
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
        out.push(
          finalizeExercise({
            id: `4B-${pad3(idx++)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización índice n',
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
        );
      } else {
        out.push(
          finalizeExercise({
            id: `4B-${pad3(idx++)}`,
            curso: '4eso_b',
            dificultad: 'avanzado',
            bloque: 'Racionalización índice n',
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
        );
      }
    } else if (t === 2) {
      // Racionalización con conjugado
      const a = pick(rng, [3, 5, 6, 7, 10, 11]);
      const b = randInt(rng, 1, 3);
      const diff = a - b * b;
      if (diff === 0) continue;
      const isMinus = rng() > 0.5;
      const sO = isMinus ? '-' : '+';
      const sC = isMinus ? '+' : '-';
      const k = Math.abs(diff) * randInt(rng, 1, 2);
      const factor = k / diff;
      const fPref = factor === 1 ? '' : factor === -1 ? '-' : `${factor}`;
      const solLatex = factor === 1 ? `\\sqrt{${a}} ${sC} ${b}` : `${fPref}(\\sqrt{${a}} ${sC} ${b})`;
      const solTxt = factor === 1 ? `√${a} ${sC} ${b}` : `${fPref}(√${a} ${sC} ${b})`;
      out.push(
        finalizeExercise({
          id: `4B-${pad3(idx++)}`,
          curso: '4eso_b',
          dificultad: 'avanzado',
          bloque: 'Racionalización (conjugado)',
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
      );
    } else {
      // Logaritmos combinados
      const b = pick(rng, [2, 3, 5, 10]);
      const p = randInt(rng, 1, 4);
      const q = randInt(rng, 0, 3);
      const r = randInt(rng, 1, 2);
      const k = randInt(rng, 1, 3);
      const a1 = Math.pow(b, p);
      const a2 = Math.pow(b, q);
      const a3 = Math.pow(b, r);
      const res = p + q - k * r;
      const sub = b === 10 ? '' : `_${b}`;
      const txtB = b === 10 ? 'log' : `log_${b}`;
      out.push(
        finalizeExercise({
          id: `4B-${pad3(idx++)}`,
          curso: '4eso_b',
          dificultad: 'medio',
          bloque: 'Logaritmos',
          expresion_latex: `\\log${sub}(${a1}) + \\log${sub}(${a2}) - ${k}\\log${sub}(${a3})`,
          expresion_texto: `${txtB}(${a1}) + ${txtB}(${a2}) - ${k}·${txtB}(${a3})`,
          expresion_sympy: `log(${a1},${b}) + log(${a2},${b}) - ${k}*log(${a3},${b})`,
          pasos: [
            makeStep(1, `${p} + ${q} - ${k} \\cdot ${r}`, `${p} + ${q} - ${k} · ${r}`, 'Definición de logaritmo', 'potencias', `${b}^${p}=${a1}, ${b}^${q}=${a2}, ${b}^${r}=${a3}.`, 'No sumes los argumentos dentro de un único logaritmo.', 'notacion_radicales_log', `${res}`),
            makeStep(2, `${res}`, `${res}`, 'Jerarquía aritmética final', 'suma_resta', `${p + q} − ${k * r} = ${res}.`, 'Multiplica antes de restar.', 'jerarquia', `${res}`),
          ],
          solucion_latex: `${res}`,
          solucion_texto: `${res}`,
          solucion_sympy: `${res}`,
          valor_q_exacto: { num: `${res}`, den: '1' },
          categoria_principal: 'notacion_radicales_log',
          trampa_habitual: 'Aplicar mal la suma de logaritmos.',
          origen: 'generado',
          control_dominio: { tipo: 'valido', detalle: 'Argumentos positivos.' },
        })
      );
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
