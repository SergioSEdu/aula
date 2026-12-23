import {
  obtenerCategoriaMetaModulo,
  obtenerCursoMetaModulo,
  resolverModulo,
  type DescriptorModulo,
} from '../config/modulos';
import type {
  CategoriaErrorId,
  CursoESO,
  MatrizProgresoGenerica,
  RegistroAutoevaluacion,
  SesionMapaCalor,
} from '../types/contract';
import {
  PROGRESO_STORAGE_KEY,
  cargarProgresoV3,
  clonarProgresoV3,
  crearMatrizVacia,
  guardarProgresoV3,
  migrarV2AV3,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  registrarEvaluacionSinResolucion,
  reiniciarProgresoV3,
} from './progressStorage';

export const HEATMAP_STORAGE_KEY = PROGRESO_STORAGE_KEY;

export function crearSesionVacia(modulo?: DescriptorModulo | string): SesionMapaCalor {
  return {
    version: '2.0.0',
    actualizado_en: new Date().toISOString(),
    total_respuestas: 0,
    total_aciertos: 0,
    matriz: crearMatrizVacia(modulo),
    ultimos_registros: [],
  };
}

export function cargarSesionMapaCalor(modulo?: DescriptorModulo | string): SesionMapaCalor {
  const carga = cargarProgresoV3(undefined, { modulo });
  return proyectarASesionV2(carga.progreso, { modulo });
}

export function guardarSesionMapaCalor(
  sesion: SesionMapaCalor,
  modulo?: DescriptorModulo | string
): void {
  const migrado = migrarV2AV3(sesion, { modulo });
  if (!migrado.ok || !migrado.progreso) return;
  guardarProgresoV3(migrado.progreso, undefined, { modulo });
}

export function registrarAutoevaluacion(
  sesion: SesionMapaCalor,
  registro: Omit<RegistroAutoevaluacion, 'timestamp'>,
  opciones?: { resolucionId?: string; modulo?: DescriptorModulo | string }
): SesionMapaCalor {
  const ahora = new Date().toISOString();
  const carga = cargarProgresoV3(undefined, { modulo: opciones?.modulo });

  // Si el almacenamiento original está dañado, no sobrescribirlo: actualizar solo en memoria.
  if (carga.rawPreservado !== undefined) {
    const celdaActual = sesion.matriz[registro.categoria]?.[registro.curso] ?? {
      aciertos: 0,
      fallos: 0,
    };
    return {
      ...sesion,
      actualizado_en: ahora,
      total_respuestas: sesion.total_respuestas + 1,
      total_aciertos: sesion.total_aciertos + (registro.acierto ? 1 : 0),
      matriz: {
        ...sesion.matriz,
        [registro.categoria]: {
          ...sesion.matriz[registro.categoria],
          [registro.curso]: {
            aciertos: celdaActual.aciertos + (registro.acierto ? 1 : 0),
            fallos: celdaActual.fallos + (registro.acierto ? 0 : 1),
          },
        },
      },
      ultimos_registros: [{ ...registro, timestamp: ahora }, ...sesion.ultimos_registros],
    };
  }

  let actualizado = clonarProgresoV3(carga.progreso);

  if (opciones?.resolucionId) {
    const res = registrarEvaluacionPaso(actualizado, {
      resolucionId: opciones.resolucionId,
      pasoOrden: registro.pasoOrden,
      categoria: registro.categoria,
      acierto: registro.acierto,
      timestamp: ahora,
      modulo: opciones?.modulo,
    });
    actualizado = res.progreso;
  } else {
    // Registro sin resolución explícita: marcado como 'shim_legado' para contabilizarlo sin duplicar legado v2.
    const res = registrarEvaluacionSinResolucion(actualizado, registro, {
      timestamp: ahora,
      modulo: opciones?.modulo,
    });
    actualizado = res.progreso;
  }

  guardarProgresoV3(actualizado, undefined, { modulo: opciones?.modulo });
  return proyectarASesionV2(actualizado, { modulo: opciones?.modulo });
}

export function reiniciarSesionMapaCalor(modulo?: DescriptorModulo | string): SesionMapaCalor {
  reiniciarProgresoV3(undefined, { modulo });
  return crearSesionVacia(modulo);
}

export interface RecomendacionPractica {
  curso: CursoESO | (string & {});
  cursoNombre: string;
  categoria: CategoriaErrorId | (string & {});
  categoriaNombre: string;
  motivo: string;
  tasaAcierto: number | null;
}

export function calcularRecomendacion(
  sesion: SesionMapaCalor,
  opciones?: { modoActual?: boolean; nombreRonda?: string; modulo?: DescriptorModulo | string }
): RecomendacionPractica {
  const resMod = resolverModulo(opciones?.modulo);
  if (!resMod.ok) {
    throw new Error(resMod.error);
  }
  const moduloDestino = resMod.modulo;

  let peorRatio = 2;
  let peorFallos = -1;
  let targetCurso = moduloDestino.cursos[0]?.id ?? '';
  let targetCat = moduloDestino.categorias[0]?.id ?? '';

  const matrizGenerica = sesion.matriz as unknown as MatrizProgresoGenerica;
  for (const cat of moduloDestino.categorias) {
    for (const curso of moduloDestino.cursos) {
      const celda = matrizGenerica[cat.id]?.[curso.id];
      if (!celda) continue;
      const { aciertos, fallos } = celda;
      const total = aciertos + fallos;
      if (total === 0) continue;
      const ratio = aciertos / total;
      if (fallos > 0 && (ratio < peorRatio || (ratio === peorRatio && fallos > peorFallos))) {
        peorRatio = ratio;
        peorFallos = fallos;
        targetCurso = curso.id;
        targetCat = cat.id;
      }
    }
  }

  if (peorFallos <= 0) {
    const sinEvaluaciones = sesion.total_respuestas === 0;
    const tasaAcierto =
      sesion.total_respuestas > 0
        ? Math.round((sesion.total_aciertos / sesion.total_respuestas) * 100)
        : null;

    if (moduloDestino.esModuloHistoricoPorDefecto) {
      const motivo = sinEvaluaciones
        ? opciones?.modoActual
          ? 'Aún no hay pasos autoevaluados en la ronda activa. Puedes empezar por la prueba diagnóstica de 6.º→1.º o elegir tu curso.'
          : 'Aún no hay autoevaluaciones guardadas en este navegador. Puedes empezar por la prueba diagnóstica de 6.º→1.º o elegir tu curso.'
        : opciones?.modoActual
        ? 'Sin fallos pendientes en el estado actual de esta ronda. Puedes probar un nivel más alto o los ejercicios trampa.'
        : 'Sin fallos registrados todavía. Puedes probar un nivel más alto o los ejercicios trampa.';
      return {
        curso: '1eso',
        cursoNombre: '1.º ESO',
        categoria: 'jerarquia',
        categoriaNombre: 'Jerarquía de operaciones',
        motivo,
        tasaAcierto,
      };
    }

    const cursoBase = moduloDestino.cursos[0];
    const catBase = moduloDestino.categorias[0];
    const motivo = sinEvaluaciones
      ? opciones?.modoActual
        ? 'Aún no hay pasos autoevaluados en la ronda activa. Puedes empezar por el primer nivel o categoría del módulo.'
        : 'Aún no hay autoevaluaciones guardadas en este navegador para este módulo.'
      : opciones?.modoActual
      ? 'Sin fallos pendientes en el estado actual de esta ronda. Puedes seguir practicando o cambiar de nivel.'
      : 'Sin fallos registrados todavía en este módulo.';
    return {
      curso: cursoBase.id,
      cursoNombre: cursoBase.nombre,
      categoria: catBase.id,
      categoriaNombre: catBase.label,
      motivo,
      tasaAcierto,
    };
  }

  const cursoMeta = obtenerCursoMetaModulo(moduloDestino, targetCurso);
  const catMeta = obtenerCategoriaMetaModulo(moduloDestino, targetCat);
  const prefijoFallo = opciones?.modoActual ? 'fallo actual' : 'fallo';
  const prefijoFallos = opciones?.modoActual ? 'fallos actuales' : 'fallos';
  return {
    curso: targetCurso,
    cursoNombre: cursoMeta?.nombre ?? targetCurso,
    categoria: targetCat,
    categoriaNombre: catMeta?.label ?? targetCat,
    motivo: `Tienes ${peorFallos} ${
      peorFallos > 1 ? prefijoFallos : prefijoFallo
    } aquí (${Math.round(peorRatio * 100)} % de acierto). Repasar este bloque te ayudará a afianzarlo.`,
    tasaAcierto: Math.round(peorRatio * 100),
  };
}

export function descargarJSON(nombreArchivo: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Variante segura de descarga JSON que informa explícitamente si la copia de seguridad
 * no pudo serializarse o dispararse en el entorno actual.
 */
export function intentarDescargarJSON(
  nombreArchivo: string,
  payload: unknown
): { ok: boolean; error?: string } {
  try {
    if (
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      typeof document === 'undefined'
    ) {
      return {
        ok: false,
        error: 'Este entorno no permite generar descargas locales.',
      };
    }
    const serializado = JSON.stringify(payload, null, 2);
    const blob = new Blob([serializado], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = nombreArchivo;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      URL.revokeObjectURL(url);
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo generar la copia de seguridad del progreso actual.',
    };
  }
}

export function descargarTexto(nombreArchivo: string, contenido: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Variante segura de descarga de texto sin procesar (p. ej. respaldo bruto de datos dañados).
 */
export function intentarDescargarTexto(
  nombreArchivo: string,
  contenido: string,
  mime = 'text/plain;charset=utf-8'
): { ok: boolean; error?: string } {
  try {
    if (
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      typeof document === 'undefined'
    ) {
      return {
        ok: false,
        error: 'Este entorno no permite generar descargas locales.',
      };
    }
    const blob = new Blob([contenido], { type: mime });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = nombreArchivo;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      URL.revokeObjectURL(url);
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo generar la descarga del respaldo.',
    };
  }
}
