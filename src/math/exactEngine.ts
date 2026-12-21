/**
 * Motor determinista de aritmética exacta (BigInt + MCD) y PRNG con semilla fija.
 * Garantiza fracciones irreducibles, control de división por cero, dominio de
 * raíces reales de índice par y logaritmos reales, sin errores de coma flotante.
 */

export class MathDomainError extends Error {
  public readonly kind:
    | 'division_cero'
    | 'raiz_par_negativa'
    | 'log_no_positivo'
    | 'indice_invalido'
    | 'base_invalida';

  constructor(
    kind:
      | 'division_cero'
      | 'raiz_par_negativa'
      | 'log_no_positivo'
      | 'indice_invalido'
      | 'base_invalida',
    message: string
  ) {
    super(message);
    this.name = 'MathDomainError';
    this.kind = kind;
  }
}

export function bigAbs(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function bigGcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function bigLcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  return (bigAbs(a) / bigGcd(a, b)) * bigAbs(b);
}

export function bigPow(base: bigint, exp: number): bigint {
  if (!Number.isInteger(exp) || exp < 0) {
    throw new MathDomainError('indice_invalido', `Exponente entero no válido: ${exp}`);
  }
  let res = 1n;
  let b = base;
  let e = exp;
  while (e > 0) {
    if ((e & 1) === 1) res *= b;
    e >>= 1;
    if (e > 0) b *= b;
  }
  return res;
}

/** Raíz cuadrada entera exacta; devuelve null si n < 0 o no es cuadrado perfecto. */
export function exactIntSqrt(n: bigint): bigint | null {
  if (n < 0n) return null;
  if (n === 0n || n === 1n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x * x === n ? x : null;
}

/** Factorización en primos para enteros pequeños/medianos (extracción de radicales). */
export function factorizeInt(n: number): Map<number, number> {
  const factors = new Map<number, number>();
  let v = Math.abs(Math.trunc(n));
  if (v <= 1) return factors;
  let d = 2;
  while (d * d <= v) {
    while (v % d === 0) {
      factors.set(d, (factors.get(d) ?? 0) + 1);
      v = Math.floor(v / d);
    }
    d = d === 2 ? 3 : d + 2;
  }
  if (v > 1) factors.set(v, (factors.get(v) ?? 0) + 1);
  return factors;
}

/** Extrae factores de raíz n-ésima de un entero positivo: coef * n√rad */
export function simplifyRadical(radicando: number, indice = 2): { coef: number; rad: number } {
  if (indice <= 0 || !Number.isInteger(indice)) {
    throw new MathDomainError('indice_invalido', 'El índice del radical debe ser un entero positivo.');
  }
  if (radicando < 0 && indice % 2 === 0) {
    throw new MathDomainError(
      'raiz_par_negativa',
      `Raíz de índice par (${indice}) de radicando negativo (${radicando}) no existe en ℝ.`
    );
  }
  if (radicando === 0) return { coef: 0, rad: 1 };
  const factors = factorizeInt(radicando);
  let coef = 1;
  let rad = 1;
  factors.forEach((exp, prime) => {
    const out = Math.floor(exp / indice);
    const rem = exp % indice;
    if (out > 0) coef *= Math.pow(prime, out);
    if (rem > 0) rad *= Math.pow(prime, rem);
  });
  return { coef: radicando < 0 ? -coef : coef, rad };
}

/** Clase de fracción exacta irreducible respaldada por BigInt */
export class ExactFrac {
  public readonly num: bigint;
  public readonly den: bigint;

  constructor(num: bigint | number, den: bigint | number = 1n) {
    const n = typeof num === 'bigint' ? num : BigInt(num);
    const d = typeof den === 'bigint' ? den : BigInt(den);
    if (d === 0n) {
      throw new MathDomainError('division_cero', 'División por cero detectada en el cálculo exacto.');
    }
    if (n === 0n) {
      this.num = 0n;
      this.den = 1n;
      return;
    }
    const sign = d < 0n ? -1n : 1n;
    const g = bigGcd(n, d);
    this.num = (n * sign) / g;
    this.den = (d * sign) / g;
  }

  static of(n: number | bigint, d: number | bigint = 1n): ExactFrac {
    return new ExactFrac(n, d);
  }

  /** Decimal exacto (ej. "1.25" o "-0.4") convertido a fracción irreducible sin floats */
  static fromExactDecimal(str: string): ExactFrac {
    const clean = str.trim().replace(',', '.');
    const neg = clean.startsWith('-');
    const body = neg || clean.startsWith('+') ? clean.slice(1) : clean;
    const parts = body.split('.');
    if (parts.length === 1) {
      return new ExactFrac((neg ? -1n : 1n) * BigInt(parts[0] || '0'), 1n);
    }
    const intPart = parts[0] || '0';
    const fracPart = parts[1] || '0';
    const scale = bigPow(10n, fracPart.length);
    const raw = BigInt(intPart) * scale + BigInt(fracPart);
    return new ExactFrac(neg ? -raw : raw, scale);
  }

  /** Fracción generatriz exacta para decimal periódico puro o mixto */
  static fromRepeatingDecimal(
    entera: number,
    anteperiodo: string,
    periodo: string,
    negativo = false
  ): ExactFrac {
    const k = anteperiodo.length;
    const p = periodo.length;
    if (p === 0) {
      return ExactFrac.fromExactDecimal(`${negativo ? '-' : ''}${entera}.${anteperiodo}`);
    }
    const numCompleto = BigInt(`${entera}${anteperiodo}${periodo}`);
    const numSinPeriodo = BigInt(`${entera}${anteperiodo || '0'}`);
    const den = bigPow(10n, k) * (bigPow(10n, p) - 1n);
    const num = numCompleto - (k === 0 && entera === 0 ? 0n : numSinPeriodo);
    return new ExactFrac(negativo ? -num : num, den);
  }

  add(other: ExactFrac): ExactFrac {
    return new ExactFrac(this.num * other.den + other.num * this.den, this.den * other.den);
  }

  sub(other: ExactFrac): ExactFrac {
    return new ExactFrac(this.num * other.den - other.num * this.den, this.den * other.den);
  }

  mul(other: ExactFrac): ExactFrac {
    return new ExactFrac(this.num * other.num, this.den * other.den);
  }

  div(other: ExactFrac): ExactFrac {
    if (other.num === 0n) {
      throw new MathDomainError('division_cero', 'No se puede dividir entre cero.');
    }
    return new ExactFrac(this.num * other.den, this.den * other.num);
  }

  neg(): ExactFrac {
    return new ExactFrac(-this.num, this.den);
  }

  abs(): ExactFrac {
    return new ExactFrac(bigAbs(this.num), this.den);
  }

  pow(exp: number): ExactFrac {
    if (!Number.isInteger(exp)) {
      throw new MathDomainError('indice_invalido', `Exponente no entero: ${exp}`);
    }
    if (exp === 0) {
      return new ExactFrac(1n, 1n);
    }
    if (exp > 0) {
      return new ExactFrac(bigPow(this.num, exp), bigPow(this.den, exp));
    }
    if (this.num === 0n) {
      throw new MathDomainError('division_cero', '0 elevado a exponente negativo implica dividir entre 0.');
    }
    const e = -exp;
    return new ExactFrac(bigPow(this.den, e), bigPow(this.num, e));
  }

  sqrtExact(): ExactFrac {
    if (this.num < 0n) {
      throw new MathDomainError('raiz_par_negativa', 'No existe la raíz cuadrada real de un número negativo.');
    }
    const rn = exactIntSqrt(this.num);
    const rd = exactIntSqrt(this.den);
    if (rn === null || rd === null) {
      throw new MathDomainError('indice_invalido', `√(${this.toText()}) no es una fracción racional exacta.`);
    }
    return new ExactFrac(rn, rd);
  }

  equals(other: ExactFrac): boolean {
    return this.num === other.num && this.den === other.den;
  }

  isInteger(): boolean {
    return this.den === 1n;
  }

  toLatex(wrapNegative = false): string {
    if (this.den === 1n) {
      const s = this.num.toString();
      return wrapNegative && this.num < 0n ? `(${s})` : s;
    }
    const body = this.num < 0n
      ? `-\\frac{${(-this.num).toString()}}{${this.den.toString()}}`
      : `\\frac{${this.num.toString()}}{${this.den.toString()}}`;
    return wrapNegative && this.num < 0n ? `\\left(${body}\\right)` : body;
  }

  toText(wrapNegative = false): string {
    if (this.den === 1n) {
      const s = this.num.toString();
      return wrapNegative && this.num < 0n ? `(${s})` : s;
    }
    const s = `${this.num.toString()}/${this.den.toString()}`;
    return wrapNegative && this.num < 0n ? `(${s})` : s;
  }

  toSymPy(): string {
    if (this.den === 1n) return this.num.toString();
    return `Rational(${this.num.toString()}, ${this.den.toString()})`;
  }

  toSerialized(): { num: string; den: string } {
    return { num: this.num.toString(), den: this.den.toString() };
  }
}

/** PRNG determinista con semilla fija (Mulberry32) */
export function createPRNG(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function signedLatex(n: number, wrapIfNeg = true): string {
  if (n < 0 && wrapIfNeg) return `(${n})`;
  return `${n}`;
}

export function signedText(n: number, wrapIfNeg = true): string {
  if (n < 0 && wrapIfNeg) return `(${n})`;
  return `${n}`;
}

/** Formato de número en notación científica para LaTeX y texto */
export function sciToLatex(mantisa10: number, exp: number): string {
  // mantisa10 es un entero representando mantisa * 10 (ej. 24 -> 2,4)
  const neg = mantisa10 < 0;
  const abs = Math.abs(mantisa10);
  const ent = Math.floor(abs / 10);
  const dec = abs % 10;
  const mStr = dec === 0 ? `${ent}` : `${ent},${dec}`;
  return `${neg ? '-' : ''}${mStr} \\cdot 10^{${exp}}`;
}

export function sciToText(mantisa10: number, exp: number): string {
  const neg = mantisa10 < 0;
  const abs = Math.abs(mantisa10);
  const ent = Math.floor(abs / 10);
  const dec = abs % 10;
  const mStr = dec === 0 ? `${ent}` : `${ent},${dec}`;
  return `${neg ? '-' : ''}${mStr} · 10^${exp}`;
}

export function sciToSymPy(mantisa10: number, exp: number): string {
  return `Rational(${mantisa10}, 10)*10**(${exp})`;
}

/** Normaliza mantisa (entero * 10^scale) a rango [1, 10) en mantisa con 1 o 2 decimales */
export function formatSciFromScaled(valueInt: bigint, power10: number): {
  latex: string;
  texto: string;
  sympy: string;
} {
  if (valueInt === 0n) {
    return { latex: '0', texto: '0', sympy: '0' };
  }
  const neg = valueInt < 0n;
  const digits = bigAbs(valueInt).toString();
  const lead = digits[0];
  const rest = digits.slice(1).replace(/0+$/, '');
  const exp = power10 + (digits.length - 1);
  const mLatex = rest ? `${lead},${rest}` : lead;
  const mSympy = rest ? `Rational(${lead}${rest}, ${Math.pow(10, rest.length)})` : lead;
  const sign = neg ? '-' : '';
  return {
    latex: `${sign}${mLatex} \\cdot 10^{${exp}}`,
    texto: `${sign}${mLatex} · 10^${exp}`,
    sympy: `${sign}${mSympy}*10**(${exp})`,
  };
}

/** Control de dominio de logaritmo real log_b(x) */
export function assertLogDomain(base: number, arg: number): void {
  if (base <= 0 || base === 1) {
    throw new MathDomainError(
      'base_invalida',
      `La base de un logaritmo debe ser positiva y distinta de 1 (recibida: ${base}).`
    );
  }
  if (arg <= 0) {
    throw new MathDomainError(
      'log_no_positivo',
      `El argumento de un logaritmo real debe ser estrictamente positivo (recibido: ${arg}).`
    );
  }
}

/** Verificación simple de igualdad de expresiones racionales representadas en texto "num/den" o entero */
export function parseExactRationalLiteral(raw: string): ExactFrac | null {
  const s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  if (/^-?\d+\/-?\d+$/.test(s)) {
    const [n, d] = s.split('/');
    try {
      return new ExactFrac(BigInt(n), BigInt(d));
    } catch {
      return null;
    }
  }
  if (/^-?\d+$/.test(s)) {
    return new ExactFrac(BigInt(s), 1n);
  }
  return null;
}

export function lcmNumber(a: number, b: number): number {
  return Number(bigLcm(BigInt(a), BigInt(b)));
}

export function gcdNumber(a: number, b: number): number {
  return Number(bigGcd(BigInt(a), BigInt(b)));
}
