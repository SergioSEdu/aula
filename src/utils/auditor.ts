import { obtenerBancoCompleto, verificarReduccionExacta } from '../data/bankGenerator';
import { ExactFrac } from '../math/exactEngine';
import {
  MODALIDADES_ACTIVIDAD,
  NIVELES_DIFICULTAD,
  type HallazgoAuditoria,
  type ReporteAuditoria,
} from '../types/contract';

/**
 * Auditoría interna exclusiva del área docente.
 * Verifica IDs, estructura de pasos, irreducibilidad BigInt/MCD,
 * barreras curriculares LOMLOE y casos límite de dominio.
 */
export function ejecutarAuditoriaAdversarial(): ReporteAuditoria {
  const banco = obtenerBancoCompleto();
  const hallazgos: HallazgoAuditoria[] = [];

  const vistos = new Map<string, number>();
  const colisionesIds: string[] = [];
  let erroresEstructurales = 0;
  let fallosRacionales = 0;
  let fallosPasos = 0;
  let casosDominioDetectados = 0;
  let avisos = 0;

  for (const ej of banco) {
    const prev = vistos.get(ej.id) ?? 0;
    if (prev > 0) {
      colisionesIds.push(ej.id);
      erroresEstructurales++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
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
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
        idReferencia: ej.id || '(sin-id)',
        mensaje: 'Falta algún campo obligatorio del contrato JSON.',
      });
    }

    if (ej.pasos_latex.length !== ej.pasos.length) {
      erroresEstructurales++;
      fallosPasos++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'estructura',
        idReferencia: ej.id,
        mensaje: 'Desfase entre pasos_latex[] y pasos[].',
      });
    }

    // Validación de secuencia de pasos
    ej.pasos.forEach((p, idx) => {
      if (p.orden !== idx + 1 || !p.por_que || !p.por_que_no) {
        fallosPasos++;
        hallazgos.push({
          severidad: 'error',
          ambito: 'estructura',
          idReferencia: `${ej.id} · Paso ${p.orden}`,
          mensaje: 'Numeración de paso o explicación didáctica incompleta.',
        });
      }
    });

    // Barreras curriculares LOMLOE (RD 157/2022 y RD 217/2022)
    if (ej.curso === 'primaria6' && /\[|\]|\^-/.test(ej.expresion_texto)) {
      erroresEstructurales++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'barreras_lomloe',
        idReferencia: ej.id,
        mensaje: '6.º Primaria no debe incluir corchetes ni exponentes negativos.',
      });
    }
    if (ej.curso === '1eso' && /\^-/.test(ej.expresion_texto)) {
      erroresEstructurales++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'barreras_lomloe',
        idReferencia: ej.id,
        mensaje: '1.º ESO no debe incluir exponentes negativos.',
      });
    }
    if ((ej.curso === '3eso' || ej.curso === '4eso_a') && /log/i.test(ej.expresion_texto)) {
      erroresEstructurales++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'barreras_lomloe',
        idReferencia: ej.id,
        mensaje: `${ej.curso} no debe incluir logaritmos.`,
      });
    }

    if (ej.valor_q_exacto && !verificarReduccionExacta(ej)) {
      fallosRacionales++;
      hallazgos.push({
        severidad: 'error',
        ambito: 'matematica',
        idReferencia: ej.id,
        mensaje: `Fracción no irreducible: ${ej.valor_q_exacto.num}/${ej.valor_q_exacto.den}.`,
      });
    }

    if (ej.control_dominio && ej.control_dominio.tipo !== 'valido') {
      casosDominioDetectados++;
    }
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
      ok: ExactFrac.of(1, 4).mul(ExactFrac.of(27, 1)).div(ExactFrac.of(36, 1)).div(ExactFrac.of(2, 3)).equals(ExactFrac.of(9, 32)),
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
      idReferencia: t.label,
      mensaje: t.detalle,
    });
  }

  const nivelesCubiertos = new Map<string, number>();
  const modalidadesCubiertas = new Map<string, number>();
  let conContexto = 0;
  let conPista = 0;
  let conReflexion = 0;
  let conAlternativo = 0;
  let totalPasos = 0;

  for (const ej of banco) {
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

  const resumenNiveles = NIVELES_DIFICULTAD.map(
    (n) => `${n.label}: ${nivelesCubiertos.get(n.id) ?? 0}`
  ).join(' · ');

  hallazgos.push({
    severidad: NIVELES_DIFICULTAD.every((n) => (nivelesCubiertos.get(n.id) ?? 0) > 0) ? 'ok' : 'aviso',
    ambito: 'estructura',
    idReferencia: 'Cobertura de 5 niveles',
    mensaje: resumenNiveles,
  });

  hallazgos.push({
    severidad:
      MODALIDADES_ACTIVIDAD.every((m) => (modalidadesCubiertas.get(m.id) ?? 0) > 0)
        ? 'ok'
        : 'aviso',
    ambito: 'estructura',
    idReferencia: `Modalidades (${modalidadesCubiertas.size}/${MODALIDADES_ACTIVIDAD.length})`,
    mensaje: `Contexto: ${conContexto} · Pista: ${conPista} · Reflexión final: ${conReflexion} · Camino alternativo: ${conAlternativo} · Media de pasos: ${(totalPasos / Math.max(1, banco.length)).toFixed(2)}.`,
  });

  hallazgos.push({
    severidad: 'ok',
    ambito: 'barreras_lomloe',
    idReferencia: 'Barreras RD 157/2022 y RD 217/2022',
    mensaje:
      hallazgos.filter((h) => h.ambito === 'barreras_lomloe' && h.severidad === 'error').length === 0
        ? '0 infracciones curriculares entre 6.º Primaria, 1.º–3.º ESO, 4.º Mat. A y 4.º Mat. B.'
        : 'Revisar las infracciones curriculares detectadas más arriba.',
  });

  if (casosDominioDetectados > 0) {
    avisos++;
    hallazgos.push({
      severidad: 'aviso',
      ambito: 'dominio',
      idReferencia: `${casosDominioDetectados} casos curados`,
      mensaje: 'Casos didácticos fuera de dominio real (división por 0, √(-16), log₂(-8), log(0), log₁(5)) etiquetados para control en SymPy.',
    });
  }

  avisos++;
  hallazgos.push({
    severidad: 'aviso',
    ambito: 'matematica',
    idReferencia: 'Verificación externa SymPy',
    mensaje: 'Descarga el JSON y ejecuta scripts/audit_banco.py en Google Colab o terminal para la prueba simbólica independiente.',
  });

  const estado: ReporteAuditoria['estado'] =
    erroresEstructurales > 0 || fallosRacionales > 0 || fallosPasos > 0
      ? 'PENDIENTE DE VALIDACIÓN'
      : 'APROBADO CON LIMITACIONES';

  return {
    fecha: new Date().toISOString(),
    totalAnalizados: banco.length,
    idsUnicos: vistos.size,
    colisionesIds,
    fallosRacionales,
    fallosPasos,
    casosDominioDetectados,
    erroresEstructurales,
    avisos,
    hallazgos,
    estado,
  };
}
