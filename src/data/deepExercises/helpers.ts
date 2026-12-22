import type { EjercicioCombinado, PasoResolucion } from '../../types/contract';

export const SEMILLA_CURADA = 20261221;

export function p(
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

export function curado(
  base: Omit<EjercicioCombinado, 'pasos_latex' | 'origen' | 'semilla'>
): EjercicioCombinado {
  return {
    ...base,
    pasos_latex: base.pasos.map((st) => st.expresion_latex),
    origen: 'curado',
    semilla: SEMILLA_CURADA,
    control_dominio: base.control_dominio ?? {
      tipo: 'valido',
      detalle: 'Expresión válida en el dominio del curso.',
    },
  };
}
