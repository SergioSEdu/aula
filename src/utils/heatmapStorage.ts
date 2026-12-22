import {
  CATEGORIAS_ERROR,
  CURSOS_IDS,
  CURSOS_META,
  type CategoriaErrorId,
  type CursoESO,
  type RegistroAutoevaluacion,
  type SesionMapaCalor,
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

export function crearSesionVacia(): SesionMapaCalor {
  return {
    version: '2.0.0',
    actualizado_en: new Date().toISOString(),
    total_respuestas: 0,
    total_aciertos: 0,
    matriz: crearMatrizVacia(),
    ultimos_registros: [],
  };
}

export function cargarSesionMapaCalor(): SesionMapaCalor {
  const carga = cargarProgresoV3();
  return proyectarASesionV2(carga.progreso);
}

export function guardarSesionMapaCalor(sesion: SesionMapaCalor): void {
  const migrado = migrarV2AV3(sesion);
  if (!migrado.ok || !migrado.progreso) return;
  guardarProgresoV3(migrado.progreso);
}

export function registrarAutoevaluacion(
  sesion: SesionMapaCalor,
  registro: Omit<RegistroAutoevaluacion, 'timestamp'>,
  opciones?: { resolucionId?: string }
): SesionMapaCalor {
  const ahora = new Date().toISOString();
  const carga = cargarProgresoV3();

  // Si el almacenamiento original está dañado, no sobrescribirlo: actualizar solo en memoria.
  if (carga.rawPreservado !== undefined) {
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
            aciertos:
              sesion.matriz[registro.categoria][registro.curso].aciertos +
              (registro.acierto ? 1 : 0),
            fallos:
              sesion.matriz[registro.categoria][registro.curso].fallos +
              (registro.acierto ? 0 : 1),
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
    });
    actualizado = res.progreso;
  } else {
    // Registro sin resolución explícita: marcado como 'shim_legado' para contabilizarlo sin duplicar legado v2.
    const res = registrarEvaluacionSinResolucion(actualizado, registro, { timestamp: ahora });
    actualizado = res.progreso;
  }

  guardarProgresoV3(actualizado);
  return proyectarASesionV2(actualizado);
}

export function reiniciarSesionMapaCalor(): SesionMapaCalor {
  reiniciarProgresoV3();
  return crearSesionVacia();
}

export interface RecomendacionPractica {
  curso: CursoESO;
  cursoNombre: string;
  categoria: CategoriaErrorId;
  categoriaNombre: string;
  motivo: string;
  tasaAcierto: number | null;
}

export function calcularRecomendacion(
  sesion: SesionMapaCalor,
  opciones?: { modoActual?: boolean; nombreRonda?: string }
): RecomendacionPractica {
  let peorRatio = 2;
  let peorFallos = -1;
  let targetCurso: CursoESO = '1eso';
  let targetCat: CategoriaErrorId = 'jerarquia';

  for (const cat of CATEGORIAS_ERROR) {
    for (const curso of CURSOS_IDS) {
      const { aciertos, fallos } = sesion.matriz[cat.id][curso];
      const total = aciertos + fallos;
      if (total === 0) continue;
      const ratio = aciertos / total;
      if (fallos > 0 && (ratio < peorRatio || (ratio === peorRatio && fallos > peorFallos))) {
        peorRatio = ratio;
        peorFallos = fallos;
        targetCurso = curso;
        targetCat = cat.id;
      }
    }
  }

  const cursoMeta = CURSOS_META.find((c) => c.id === targetCurso)!;
  const catMeta = CATEGORIAS_ERROR.find((c) => c.id === targetCat)!;

  if (peorFallos <= 0) {
    const sinEvaluaciones = sesion.total_respuestas === 0;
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
      tasaAcierto:
        sesion.total_respuestas > 0
          ? Math.round((sesion.total_aciertos / sesion.total_respuestas) * 100)
          : null,
    };
  }

  const prefijoFallo = opciones?.modoActual ? 'fallo actual' : 'fallo';
  const prefijoFallos = opciones?.modoActual ? 'fallos actuales' : 'fallos';
  return {
    curso: targetCurso,
    cursoNombre: cursoMeta.nombre,
    categoria: targetCat,
    categoriaNombre: catMeta.label,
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
