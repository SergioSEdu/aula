import type { CursoESO, EjercicioCombinado } from '../../types/contract';
import { DEEP_PRIMARIA6 } from './primaria6';
import { DEEP_1ESO } from './eso1';
import { DEEP_2ESO } from './eso2';
import { DEEP_3ESO } from './eso3';
import { DEEP_4ESOA } from './eso4a';
import { DEEP_4ESOB } from './eso4b';

export const DEEP_EXERCISES_BY_COURSE: Record<CursoESO, EjercicioCombinado[]> = {
  primaria6: DEEP_PRIMARIA6,
  '1eso': DEEP_1ESO,
  '2eso': DEEP_2ESO,
  '3eso': DEEP_3ESO,
  '4eso_a': DEEP_4ESOA,
  '4eso_b': DEEP_4ESOB,
};

export function obtenerProfundizacionPorCurso(curso: CursoESO): EjercicioCombinado[] {
  return DEEP_EXERCISES_BY_COURSE[curso];
}

export function obtenerTodaProfundizacion(): EjercicioCombinado[] {
  return [
    ...DEEP_PRIMARIA6,
    ...DEEP_1ESO,
    ...DEEP_2ESO,
    ...DEEP_3ESO,
    ...DEEP_4ESOA,
    ...DEEP_4ESOB,
  ];
}
