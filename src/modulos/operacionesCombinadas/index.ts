import { adaptarEjercicioCombinado } from '../../adapters/operacionesCombinadas';
import {
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
  resolverAliasPasoLegadoP11B,
} from '../../adapters/operacionesCombinadasPasoIds';
import { MODULO_OPERACIONES_COMBINADAS } from '../../config/modulos';
import type {
  DefinicionModuloApp,
  ResumenActividadModulo,
} from '../../config/registroModulosApp';
import {
  obtenerBancoCompleto,
  obtenerBancoPorCurso,
} from '../../data/bankGenerator';
import type { CursoESO, EjercicioCombinado } from '../../types/contract';
import { RENDERIZADORES_POR_DEFECTO } from '../../components/player/contentRenderers';
import { EVALUADORES_POR_DEFECTO } from '../../components/player/evaluators';

let cacheIdsBanco: readonly string[] | null = null;
const cacheResumenPorCurso = new Map<string, Map<string, ResumenActividadModulo>>();

function obtenerIdsBancoOperaciones(): readonly string[] {
  if (!cacheIdsBanco) {
    cacheIdsBanco = obtenerBancoCompleto().map((ej) => ej.id);
  }
  return cacheIdsBanco;
}

function obtenerResumenMapaCalorOperaciones(
  id: string,
  cursoId: string
): ResumenActividadModulo | undefined {
  let mapaCurso = cacheResumenPorCurso.get(cursoId);
  if (!mapaCurso) {
    mapaCurso = new Map<string, ResumenActividadModulo>();
    const lista = obtenerBancoPorCurso(cursoId as CursoESO);
    for (const ej of lista) {
      mapaCurso.set(ej.id, {
        id: ej.id,
        bloque: ej.bloque,
        texto: ej.expresion_texto,
      });
    }
    cacheResumenPorCurso.set(cursoId, mapaCurso);
  }
  return mapaCurso.get(id);
}

/**
 * Definición de aplicación del único módulo activo actual: Operaciones combinadas.
 * Reutiliza `MODULO_OPERACIONES_COMBINADAS` sin duplicar sus claves, cursos,
 * categorías ni configuración de persistencia.
 */
export const DEFINICION_OPERACIONES_COMBINADAS: DefinicionModuloApp<EjercicioCombinado> = {
  id: MODULO_OPERACIONES_COMBINADAS.id,
  materiaId: MODULO_OPERACIONES_COMBINADAS.materiaId,
  descriptor: MODULO_OPERACIONES_COMBINADAS,
  nombre: MODULO_OPERACIONES_COMBINADAS.nombre,
  estado: 'activo',
  metadatos: {
    descripcion:
      'Jerarquía de operaciones, enteros, fracciones y generatriz, potencias, notación científica, radicales, cálculo financiero (4.º A), racionalización y logaritmos (4.º B).',
    resumenCursos: '6.º→1.º a 4.º ESO (A y B)',
    etapa: '6.º Primaria – 4.º ESO · LOMLOE',
    visibleEnCatalogo: true,
  },
  requiereVistaLaboratorio: true,
  vistaLaboratorioId: 'operaciones',
  proveedorActividades: {
    obtenerTodas: () => obtenerBancoCompleto(),
    obtenerPorCurso: (cursoId: string) => obtenerBancoPorCurso(cursoId as CursoESO),
    obtenerIds: obtenerIdsBancoOperaciones,
    obtenerResumenMapaCalor: obtenerResumenMapaCalorOperaciones,
  },
  adaptadorActividad: (ejercicio: EjercicioCombinado) => adaptarEjercicioCombinado(ejercicio),
  proveedorHuellas: {
    calcularHuellaBanco: () => ({
      firmaContenidoBanco: calcularFirmaContenidoBancoOperaciones(obtenerBancoCompleto()),
    }),
    calcularHuellaActividad: (ejercicio: EjercicioCombinado) => ({
      firmaContenidoEjercicio: calcularFirmaContenidoEjercicioOperaciones(ejercicio),
    }),
  },
  verificadorAlias: {
    verificarAlias: (pasoId: string, opciones?: Record<string, unknown>) => {
      const res = resolverAliasPasoLegadoP11B(pasoId, opciones);
      if (res.resuelto) {
        return { resuelto: true, pasoId: res.pasoId, motivo: res.motivo };
      }
      return {
        resuelto: false,
        motivo: res.motivo,
      };
    },
  },
  extensionesVisor: {
    renderizadores: RENDERIZADORES_POR_DEFECTO,
    evaluadores: EVALUADORES_POR_DEFECTO,
  },
  extensionDocente: {
    id: 'docente-operaciones-combinadas',
    titulo: 'Exportación del banco y verificador SymPy',
    descripcion: 'Utilidades internas de verificación y exportación de Operaciones combinadas.',
  },
};
