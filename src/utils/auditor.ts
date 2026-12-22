import { obtenerBancoCompleto, verificarReduccionExacta } from '../data/bankGenerator';
import { ExactFrac } from '../math/exactEngine';
import {
  ALCANCES_CURRICULARES_IDS,
  CURSOS_IDS,
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type AlcanceCurricular,
  type CandidatoSuperior,
  type ConfigAuditorCurricular,
  type CursoESO,
  type EjercicioCombinado,
  type HallazgoAuditoria,
  type IncidenciaCurricular,
  type ObservacionTecnicaInterna,
  type ReporteAuditoria,
  type ResumenCursoAuditoria,
  type SeveridadCurricular,
  type TipoHallazgoAuditoria,
} from '../types/contract';
import {
  MATERIA_POR_DEFECTO,
  extraerFragmentos,
  inferirAlcanceEvaluacion,
  maxSeveridad,
  obtenerReglasPorMateria,
} from './curricularRules';

function crearResumenCursoVacio(curso: CursoESO): ResumenCursoAuditoria {
  return {
    curso,
    total: 0,
    ejerciciosConIncidencias: 0,
    totalIncidencias: 0,
    ok: 0,
    warning: 0,
    error: 0,
    not_verified: 0,
    incidenciasError: 0,
    incidenciasWarning: 0,
    incidenciasNotVerified: 0,
    observacionesInternas: 0,
    trampasDominio: 0,
    candidatosSuperior: 0,
  };
}

function mapearSeveridadHallazgo(s: SeveridadCurricular): HallazgoAuditoria['severidad'] {
  if (s === 'warning') return 'aviso';
  return s;
}

/**
 * Función pura y reusable del auditor curricular y estructural de AULA (Fase 4B).
 * No muta los ejercicios recibidos ni depende del almacenamiento o del navegador.
 */
export function auditarBancoCurricular(
  ejercicios: EjercicioCombinado[],
  config: ConfigAuditorCurricular = {}
): ReporteAuditoria {
  const materia = config.materia ?? MATERIA_POR_DEFECTO;
  const fuenteCurricular: 'provisional' | 'documentada' = config.fuenteDocumentada
    ? 'documentada'
    : 'provisional';
  const reglas = obtenerReglasPorMateria(materia);

  const hallazgos: HallazgoAuditoria[] = [];
  const incidenciasCurriculares: IncidenciaCurricular[] = [];
  const observacionesTecnicasInternas: ObservacionTecnicaInterna[] = [];
  const candidatosSuperior: CandidatoSuperior[] = [];
  const reglasNoVerificadasSet = new Set<string>();

  const resumenPorCurso = Object.fromEntries(
    CURSOS_IDS.map((c) => [c, crearResumenCursoVacio(c)])
  ) as Record<CursoESO, ResumenCursoAuditoria>;

  const ejerciciosPorSeveridadMaxima: Record<SeveridadCurricular, number> = {
    ok: 0,
    warning: 0,
    error: 0,
    not_verified: 0,
  };

  const conteoPorAlcance = Object.fromEntries(
    ALCANCES_CURRICULARES_IDS.map((a) => [a, 0])
  ) as Record<AlcanceCurricular, number>;

  const conteoPorTipo: Record<TipoHallazgoAuditoria, number> = {
    error_matematico: 0,
    incidencia_curricular: 0,
    aviso_didactico: 0,
    falta_informacion: 0,
    error_estructural: 0,
  };

  const vistos = new Map<string, number>();
  const colisionesIds: string[] = [];
  let erroresEstructurales = 0;
  let fallosRacionales = 0;
  let fallosPasos = 0;
  let casosDominioDetectados = 0;
  let erroresCurriculares = 0;
  let advertenciasCurriculares = 0;
  let noVerificadosCurriculares = 0;
  let ejerciciosConIncidencias = 0;
  let severidadCurricularGlobal: SeveridadCurricular = 'ok';
  let avisos = 0;

  for (const ej of ejercicios) {
    let tieneErrorMatematicoOEstructural = false;
    const prev = vistos.get(ej.id) ?? 0;
    if (prev > 0) {
      colisionesIds.push(ej.id);
      erroresEstructurales++;
      tieneErrorMatematicoOEstructural = true;
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
        tipo: 'error_estructural',
        curso: ej.curso,
        campo: 'estructura',
        idReferencia: ej.id,
        mensaje: `Colisión de ID duplicado: ${ej.id}.`,
      });
    }
    vistos.set(ej.id, prev + 1);

    if (
      !ej.id ||
      !ej.curso ||
      !ej.expresion_latex ||
      !Array.isArray(ej.pasos_latex) ||
      ej.pasos_latex.length === 0 ||
      !ej.solucion_latex ||
      !ej.expresion_texto ||
      !ej.solucion_texto
    ) {
      erroresEstructurales++;
      tieneErrorMatematicoOEstructural = true;
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
        tipo: 'error_estructural',
        curso: ej.curso,
        campo: 'estructura',
        idReferencia: ej.id || '(sin-id)',
        mensaje: 'Falta algún campo obligatorio del contrato JSON.',
      });
    }

    if (ej.pasos_latex.length !== ej.pasos.length) {
      erroresEstructurales++;
      fallosPasos++;
      tieneErrorMatematicoOEstructural = true;
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
        tipo: 'error_estructural',
        curso: ej.curso,
        campo: 'pasos',
        idReferencia: ej.id,
        mensaje: 'Desfase entre pasos_latex[] y pasos[].',
      });
    }

    ej.pasos.forEach((p, idx) => {
      if (p.orden !== idx + 1 || !p.por_que || !p.por_que_no) {
        fallosPasos++;
        tieneErrorMatematicoOEstructural = true;
        hallazgos.push({
          severidad: 'error',
          ambito: 'estructura',
          tipo: 'error_estructural',
          curso: ej.curso,
          campo: 'pasos',
          idReferencia: `${ej.id} · Paso ${p.orden}`,
          mensaje: 'Numeración de paso o explicación didáctica incompleta.',
        });
      }
    });

    if (ej.valor_q_exacto && !verificarReduccionExacta(ej)) {
      fallosRacionales++;
      tieneErrorMatematicoOEstructural = true;
      hallazgos.push({
        severidad: 'error',
        ambito: 'matematica',
        tipo: 'error_matematico',
        curso: ej.curso,
        campo: 'solucion_texto',
        idReferencia: ej.id,
        mensaje: `Fracción no irreducible: ${ej.valor_q_exacto.num}/${ej.valor_q_exacto.den}.`,
      });
    }

    const esTrampaDominio = Boolean(
      ej.control_dominio && ej.control_dominio.tipo !== 'valido'
    );
    if (esTrampaDominio) {
      casosDominioDetectados++;
    }

    // Evaluación curricular sobre todos los campos relevantes
    const fragmentos = extraerFragmentos(ej);
    const obsInternasEj: ObservacionTecnicaInterna[] = [];
    const ctx = {
      ejercicio: ej,
      fragmentos,
      matematicos: fragmentos.filter((f) => f.tipo === 'matematico'),
      prosa: fragmentos.filter((f) => f.tipo === 'prosa'),
      observacionesInternas: obsInternasEj,
      alcanceInferido: inferirAlcanceEvaluacion(ej),
      esTrampaDominio,
      fuenteEstadoDefecto: fuenteCurricular,
    };

    const reglasCurso = reglas.filter((r) => r.cursos.includes(ej.curso));
    const hallazgosEj: IncidenciaCurricular[] = [];
    for (const regla of reglasCurso) {
      hallazgosEj.push(...regla.evaluar(ctx));
    }

    if (obsInternasEj.length > 0) {
      observacionesTecnicasInternas.push(...obsInternasEj);
    }

    const resCurso = resumenPorCurso[ej.curso] ?? crearResumenCursoVacio(ej.curso);
    resCurso.observacionesInternas += obsInternasEj.length;

    let sevEj: SeveridadCurricular = 'ok';
    for (const inc of hallazgosEj) {
      sevEj = maxSeveridad(sevEj, inc.severidad);
      severidadCurricularGlobal = maxSeveridad(severidadCurricularGlobal, inc.severidad);
      incidenciasCurriculares.push(inc);

      if (inc.severidad !== 'ok') {
        resCurso.totalIncidencias++;
        conteoPorAlcance[inc.alcance] = (conteoPorAlcance[inc.alcance] ?? 0) + 1;
        conteoPorTipo[inc.tipo] = (conteoPorTipo[inc.tipo] ?? 0) + 1;
      }

      if (inc.severidad === 'error') {
        erroresCurriculares++;
        resCurso.incidenciasError++;
      } else if (inc.severidad === 'warning') {
        advertenciasCurriculares++;
        resCurso.incidenciasWarning++;
        avisos++;
      } else if (inc.severidad === 'not_verified') {
        noVerificadosCurriculares++;
        resCurso.incidenciasNotVerified++;
        reglasNoVerificadasSet.add(inc.reglaId);
      }

      hallazgos.push({
        severidad: mapearSeveridadHallazgo(inc.severidad),
        ambito: inc.alcance === 'trampa_dominio' ? 'dominio' : 'barreras_lomloe',
        tipo: inc.tipo,
        alcance: inc.alcance,
        reglaId: inc.reglaId,
        curso: inc.curso,
        campo: inc.campo,
        idReferencia: `${inc.idEjercicio} (${inc.reglaId})`,
        mensaje: `${inc.descripcion} — ${inc.evidencia}`,
      });
    }

    if (hallazgosEj.some((h) => h.severidad !== 'ok')) {
      ejerciciosConIncidencias++;
      resCurso.ejerciciosConIncidencias++;
    }

    if (config.incluirOk && hallazgosEj.length === 0) {
      incidenciasCurriculares.push({
        idEjercicio: ej.id,
        curso: ej.curso,
        campo: 'estructura',
        reglaId: 'CURRICULO-OK',
        evidencia: ej.expresion_texto,
        descripcion: 'Sin incidencias detectadas por las reglas curriculares activas.',
        severidad: 'ok',
        tipo: 'incidencia_curricular',
        justificacion: 'Todos los campos inspeccionados respetan las reglas activas del curso.',
        recomendacion: 'Mantener en el banco del curso.',
        alcance: ctx.alcanceInferido,
        fuenteEstado: fuenteCurricular,
      });
    }

    resCurso.total++;
    resCurso[sevEj]++;
    ejerciciosPorSeveridadMaxima[sevEj]++;
    if (esTrampaDominio) resCurso.trampasDominio++;

    // Propuesta de candidatura a nivel SUPERIOR solo si es matemáticamente limpio
    const sugeridas = hallazgosEj.filter((h) => h.candidatoSuperior);
    if (!tieneErrorMatematicoOEstructural && sugeridas.length > 0) {
      resCurso.candidatosSuperior++;
      const refPropuesta = sugeridas.find((s) => s.cursoReferenciaPropuesto)?.cursoReferenciaPropuesto;
      const maxSev = sugeridas.reduce<SeveridadCurricular>(
        (acc, s) => maxSeveridad(acc, s.severidad),
        'ok'
      );
      candidatosSuperior.push({
        idEjercicio: ej.id,
        cursoOrigen: ej.curso,
        cursoReferenciaPropuesto: refPropuesta,
        dificultadActual: ej.dificultad,
        alcanceDetectado:
          sugeridas.some((s) => s.alcance === 'trampa_dominio')
            ? 'trampa_dominio'
            : ctx.alcanceInferido,
        severidadMaxima: maxSev,
        reglasActivadas: Array.from(new Set(sugeridas.map((s) => s.reglaId))),
        motivo: sugeridas[0].descripcion,
        estado: 'propuesta_revision',
      });
    }

    resumenPorCurso[ej.curso] = resCurso;
  }

  // Pruebas unitarias exactas con BigInt
  const edgeTests: Array<{ label: string; ok: boolean; detalle: string }> = [
    {
      label: '-3^2 vs (-3)^2',
      ok: -(3n ** 2n) === -9n && (-3n) ** 2n === 9n && -(3n ** 2n) !== (-3n) ** 2n,
      detalle: '-(3²) = -9 frente a (-3)² = +9.',
    },
    {
      label: 'Diagnóstica 6.º Primaria (15-2·(4+1)+12:3)',
      ok: 15 - 2 * (4 + 1) + 12 / 3 === 9,
      detalle: 'Resultado exacto: 9.',
    },
    {
      label: '2.º ESO Fracción generatriz 0,16̂ = 1/6',
      ok: ExactFrac.fromRepeatingDecimal(0, '1', '6').equals(ExactFrac.of(1, 6)),
      detalle: '(16 - 1)/90 = 15/90 = 1/6 irreducible.',
    },
    {
      label: '2.º ESO Avanzado (2⁻²·3³ / 6²) : (3/2)⁻¹ = 9/32',
      ok: ExactFrac.of(1, 4)
        .mul(ExactFrac.of(27, 1))
        .div(ExactFrac.of(36, 1))
        .div(ExactFrac.of(2, 3))
        .equals(ExactFrac.of(9, 32)),
      detalle: 'Verificado exactamente en BigInt sin coma flotante.',
    },
    {
      label: 'División por cero bloqueada',
      ok: (() => {
        try {
          ExactFrac.of(7, 0);
          return false;
        } catch {
          return true;
        }
      })(),
      detalle: 'Bloqueada por MathDomainError(division_cero).',
    },
    {
      label: 'Raíz cuadrada negativa bloqueada en ℝ',
      ok: (() => {
        try {
          ExactFrac.of(-16, 1).sqrtExact();
          return false;
        } catch {
          return true;
        }
      })(),
      detalle: 'Bloqueada por MathDomainError(raiz_par_negativa).',
    },
  ];

  for (const t of edgeTests) {
    if (!t.ok) fallosRacionales++;
    hallazgos.push({
      severidad: t.ok ? 'ok' : 'error',
      ambito: 'matematica',
      tipo: t.ok ? undefined : 'error_matematico',
      idReferencia: t.label,
      mensaje: t.detalle,
    });
  }

  // Cobertura de niveles (sin penalizar que 'superior' aún tenga 0 asignados)
  const nivelesCubiertos = new Map<string, number>();
  const modalidadesCubiertas = new Map<string, number>();
  let conContexto = 0;
  let conPista = 0;
  let conReflexion = 0;
  let conAlternativo = 0;
  let totalPasos = 0;

  for (const ej of ejercicios) {
    nivelesCubiertos.set(ej.dificultad, (nivelesCubiertos.get(ej.dificultad) ?? 0) + 1);
    if (ej.modalidad) {
      modalidadesCubiertas.set(ej.modalidad, (modalidadesCubiertas.get(ej.modalidad) ?? 0) + 1);
    }
    if (ej.contexto) conContexto++;
    if (ej.pista) conPista++;
    if (ej.reflexion_final) conReflexion++;
    if (ej.pasos.some((p) => Boolean(p.camino_alternativo))) conAlternativo++;
    totalPasos += ej.pasos.length;
  }

  const nivelesOrdinarios = NIVELES_DIFICULTAD.filter((n) => n.id !== 'superior');
  const resumenNiveles = NIVELES_DIFICULTAD.map((n) =>
    n.id === 'superior'
      ? `${n.label}: ${nivelesCubiertos.get(n.id) ?? 0} (candidatos: ${candidatosSuperior.length})`
      : `${n.label}: ${nivelesCubiertos.get(n.id) ?? 0}`
  ).join(' · ');

  hallazgos.push({
    severidad: nivelesOrdinarios.every((n) => (nivelesCubiertos.get(n.id) ?? 0) > 0)
      ? 'ok'
      : 'aviso',
    ambito: 'estructura',
    idReferencia: 'Cobertura de niveles',
    mensaje: resumenNiveles,
  });

  hallazgos.push({
    severidad: MODALIDADES_ACTIVIDAD.every((m) => (modalidadesCubiertas.get(m.id) ?? 0) > 0)
      ? 'ok'
      : 'aviso',
    ambito: 'estructura',
    idReferencia: `Modalidades (${modalidadesCubiertas.size}/${MODALIDADES_ACTIVIDAD.length})`,
    mensaje: `Contexto: ${conContexto} · Pista: ${conPista} · Reflexión final: ${conReflexion} · Camino alternativo: ${conAlternativo} · Media de pasos: ${(totalPasos / Math.max(1, ejercicios.length)).toFixed(2)}.`,
  });

  const totalIncidenciasCurriculares =
    erroresCurriculares + advertenciasCurriculares + noVerificadosCurriculares;

  const reglasDocumentadas = reglas.filter((r) => r.fuenteEstado === 'documentada').length;
  const reglasProvisionales = reglas.length - reglasDocumentadas;

  // Resumen curricular honesto (jamás emite 'ok' fijo cuando hay incidencias)
  hallazgos.push({
    severidad: mapearSeveridadHallazgo(severidadCurricularGlobal),
    ambito: 'barreras_lomloe',
    tipo:
      severidadCurricularGlobal === 'error'
        ? 'incidencia_curricular'
        : severidadCurricularGlobal === 'warning'
        ? 'aviso_didactico'
        : severidadCurricularGlobal === 'not_verified'
        ? 'falta_informacion'
        : undefined,
    idReferencia: 'Resumen de barreras curriculares',
    mensaje:
      `Ejercicios con incidencias: ${ejerciciosConIncidencias}/${ejercicios.length} · Incidencias individuales: ${totalIncidenciasCurriculares} (errores: ${erroresCurriculares}, avisos: ${advertenciasCurriculares}, sin verificar: ${noVerificadosCurriculares}) · Alcance (ampliación: ${conteoPorAlcance.ampliacion_controlada}, puente: ${conteoPorAlcance.puente}, dominio: ${conteoPorAlcance.trampa_dominio}, sin clasificar: ${conteoPorAlcance.sin_clasificar}) · Obs. internas (*_sympy): ${observacionesTecnicasInternas.length} · Candidatos a Superior: ${candidatosSuperior.length}` +
      ` (contraste frente a AULA_CURRICULUM/: ${reglasDocumentadas} reglas documentadas, ${reglasProvisionales} provisionales).`,
  });

  if (casosDominioDetectados > 0) {
    avisos++;
    hallazgos.push({
      severidad: 'aviso',
      ambito: 'dominio',
      tipo: 'aviso_didactico',
      idReferencia: `${casosDominioDetectados} casos curados de dominio`,
      mensaje:
        'Casos didácticos fuera de dominio real etiquetados con control_dominio (no eximen de revisar el resto de sus campos).',
    });
  }

  avisos++;
  hallazgos.push({
    severidad: 'not_verified',
    ambito: 'matematica',
    tipo: 'falta_informacion',
    idReferencia: 'Verificación externa SymPy',
    mensaje:
      'La equivalencia simbólica independiente requiere ejecutar scripts/audit_banco.py en un entorno con SymPy instalado.',
  });

  const estado: ReporteAuditoria['estado'] =
    erroresEstructurales > 0 ||
    fallosRacionales > 0 ||
    fallosPasos > 0 ||
    erroresCurriculares > 0
      ? 'PENDIENTE DE VALIDACIÓN'
      : 'APROBADO CON LIMITACIONES';

  return {
    fecha: new Date().toISOString(),
    totalAnalizados: ejercicios.length,
    idsUnicos: vistos.size,
    colisionesIds,
    fallosRacionales,
    fallosPasos,
    casosDominioDetectados,
    erroresEstructurales,
    avisos,
    hallazgos,
    estado,
    materia,
    fuenteCurricular,
    severidadCurricularGlobal,
    ejerciciosConIncidencias,
    totalIncidenciasCurriculares,
    ejerciciosPorSeveridadMaxima,
    reglasNoVerificadas: reglasNoVerificadasSet.size,
    erroresCurriculares,
    advertenciasCurriculares,
    noVerificadosCurriculares,
    conteoPorAlcance,
    conteoPorTipo,
    incidenciasCurriculares,
    observacionesTecnicasInternas,
    candidatosSuperior,
    resumenPorCurso,
  };
}

/**
 * Wrapper retrocompatible con `TeacherPanel.tsx`.
 * Audita el banco completo vigente sin modificar ningún ejercicio.
 */
export function ejecutarAuditoriaAdversarial(): ReporteAuditoria {
  return auditarBancoCurricular(obtenerBancoCompleto());
}
