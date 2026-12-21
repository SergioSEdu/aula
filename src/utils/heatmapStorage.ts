import {
  CATEGORIAS_ERROR,
  CURSOS_IDS,
  CURSOS_META,
  type CategoriaErrorId,
  type CursoESO,
  type RegistroAutoevaluacion,
  type SesionMapaCalor,
} from '../types/contract';

export const HEATMAP_STORAGE_KEY = 'sergio_s_edu_progreso_v2';

export function crearSesionVacia(): SesionMapaCalor {
  const matriz = {} as SesionMapaCalor['matriz'];
  for (const cat of CATEGORIAS_ERROR) {
    matriz[cat.id] = {
      primaria6: { aciertos: 0, fallos: 0 },
      '1eso': { aciertos: 0, fallos: 0 },
      '2eso': { aciertos: 0, fallos: 0 },
      '3eso': { aciertos: 0, fallos: 0 },
      '4eso_a': { aciertos: 0, fallos: 0 },
      '4eso_b': { aciertos: 0, fallos: 0 },
    };
  }
  return {
    version: '2.0.0',
    actualizado_en: new Date().toISOString(),
    total_respuestas: 0,
    total_aciertos: 0,
    matriz,
    ultimos_registros: [],
  };
}

export function cargarSesionMapaCalor(): SesionMapaCalor {
  try {
    const raw = window.localStorage.getItem(HEATMAP_STORAGE_KEY);
    if (!raw) return crearSesionVacia();
    const parsed = JSON.parse(raw) as Partial<SesionMapaCalor>;
    if (!parsed || typeof parsed !== 'object' || !parsed.matriz) {
      return crearSesionVacia();
    }
    const base = crearSesionVacia();
    for (const cat of CATEGORIAS_ERROR) {
      for (const c of CURSOS_IDS) {
        const cell = parsed.matriz[cat.id]?.[c];
        if (cell && typeof cell.aciertos === 'number' && typeof cell.fallos === 'number') {
          base.matriz[cat.id][c] = {
            aciertos: Math.max(0, Math.trunc(cell.aciertos)),
            fallos: Math.max(0, Math.trunc(cell.fallos)),
          };
        }
      }
    }
    base.total_respuestas = typeof parsed.total_respuestas === 'number' ? parsed.total_respuestas : 0;
    base.total_aciertos = typeof parsed.total_aciertos === 'number' ? parsed.total_aciertos : 0;
    base.actualizado_en = typeof parsed.actualizado_en === 'string' ? parsed.actualizado_en : new Date().toISOString();
    base.ultimos_registros = Array.isArray(parsed.ultimos_registros)
      ? parsed.ultimos_registros.slice(0, 60)
      : [];
    return base;
  } catch {
    return crearSesionVacia();
  }
}

export function guardarSesionMapaCalor(sesion: SesionMapaCalor): void {
  try {
    window.localStorage.setItem(HEATMAP_STORAGE_KEY, JSON.stringify(sesion));
  } catch {
    // localStorage no disponible
  }
}

export function registrarAutoevaluacion(
  sesion: SesionMapaCalor,
  registro: Omit<RegistroAutoevaluacion, 'timestamp'>
): SesionMapaCalor {
  const nuevo: SesionMapaCalor = {
    ...sesion,
    actualizado_en: new Date().toISOString(),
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
    ultimos_registros: [
      { ...registro, timestamp: new Date().toISOString() },
      ...sesion.ultimos_registros,
    ].slice(0, 60),
  };
  guardarSesionMapaCalor(nuevo);
  return nuevo;
}

export function reiniciarSesionMapaCalor(): SesionMapaCalor {
  const vacia = crearSesionVacia();
  try {
    window.localStorage.removeItem(HEATMAP_STORAGE_KEY);
  } catch {
    // ignorar
  }
  return vacia;
}

export interface RecomendacionPractica {
  curso: CursoESO;
  cursoNombre: string;
  categoria: CategoriaErrorId;
  categoriaNombre: string;
  motivo: string;
  tasaAcierto: number | null;
}

export function calcularRecomendacion(sesion: SesionMapaCalor): RecomendacionPractica {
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
    return {
      curso: '1eso',
      cursoNombre: '1.º ESO',
      categoria: 'jerarquia',
      categoriaNombre: 'Jerarquía de operaciones',
      motivo:
        sesion.total_respuestas === 0
          ? 'Aún no hay autoevaluaciones guardadas en este navegador. Puedes empezar por la prueba diagnóstica de 6.º→1.º o elegir tu curso.'
          : 'Sin fallos registrados todavía. Puedes probar un nivel más alto o los ejercicios trampa.',
      tasaAcierto:
        sesion.total_respuestas > 0
          ? Math.round((sesion.total_aciertos / sesion.total_respuestas) * 100)
          : null,
    };
  }

  return {
    curso: targetCurso,
    cursoNombre: cursoMeta.nombre,
    categoria: targetCat,
    categoriaNombre: catMeta.label,
    motivo: `Tienes ${peorFallos} fallo${peorFallos > 1 ? 's' : ''} aquí (${Math.round(peorRatio * 100)} % de acierto). Repasar este bloque te ayudará a afianzarlo.`,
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
