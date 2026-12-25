/**
 * Pruebas automatizadas del auditor curricular de AULA (Fase 4B).
 * Ejecución sin dependencias externas adicionales:
 *   npx tsx --test scripts/test_auditor.ts
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import {
  ALCANCES_CURRICULARES,
  ALCANCES_CURRICULARES_IDS,
  CURSOS_IDS,
  NIVELES_DIFICULTAD,
  type EjercicioCombinado,
  type PasoResolucion,
  type ResumenCursoAuditoria,
} from '../src/types/contract';
import { auditarBancoCurricular, ejecutarAuditoriaAdversarial } from '../src/utils/auditor';
import { maxSeveridad, obtenerReglasPorMateria } from '../src/utils/curricularRules';

function pasoBase(override: Partial<PasoResolucion> = {}): PasoResolucion {
  return {
    orden: 1,
    expresion_latex: '4',
    expresion_texto: '4',
    expresion_sympy: '4',
    regla: 'Evaluar',
    nivel: 'suma_resta',
    por_que: '2 + 2 = 4.',
    por_que_no: 'No multipliques sin motivo.',
    categoria_error: 'jerarquia',
    ...override,
  };
}

function ejercicioBase(override: Partial<EjercicioCombinado> = {}): EjercicioCombinado {
  const pasos = override.pasos ?? [pasoBase()];
  return {
    id: 'TEST-001',
    curso: 'primaria6',
    dificultad: 'basico',
    bloque: 'Operaciones de prueba',
    expresion_latex: '2 + 2',
    expresion_texto: '2 + 2',
    expresion_sympy: '2 + 2',
    pasos,
    pasos_latex: pasos.map((p) => p.expresion_latex),
    solucion_latex: '4',
    solucion_texto: '4',
    solucion_sympy: '4',
    categoria_principal: 'jerarquia',
    trampa_habitual: 'Revisar siempre la jerarquía.',
    origen: 'curado',
    semilla: 1,
    control_dominio: { tipo: 'valido', detalle: 'Válido.' },
    ...override,
  };
}

describe('Severidades y agregación', () => {
  it('respeta el orden error > warning > not_verified > ok', () => {
    assert.equal(maxSeveridad('ok', 'not_verified'), 'not_verified');
    assert.equal(maxSeveridad('not_verified', 'warning'), 'warning');
    assert.equal(maxSeveridad('warning', 'error'), 'error');
    assert.equal(maxSeveridad('error', 'ok'), 'error');
  });

  it('nunca emite ok en el resumen curricular cuando existe una infracción', () => {
    const ej = ejercicioBase({
      id: 'T-P6-NEG',
      curso: 'primaria6',
      expresion_texto: '(-3) + 5',
      expresion_latex: '(-3) + 5',
      expresion_sympy: '(-3) + 5',
    });
    const rep = auditarBancoCurricular([ej]);
    assert.equal(rep.severidadCurricularGlobal, 'error');
    assert.equal(rep.estado, 'PENDIENTE DE VALIDACIÓN');
    const resumen = rep.hallazgos.find((h) => h.idReferencia === 'Resumen de barreras curriculares');
    assert.ok(resumen);
    assert.equal(resumen.severidad, 'error');
  });
});

describe('Reglas curriculares por curso (sintéticas)', () => {
  it('detecta negativos en expresión, paso y solución de 6.º Primaria', () => {
    const enSol = ejercicioBase({
      id: 'T-P6-SOL',
      curso: 'primaria6',
      expresion_texto: '3 - 7',
      expresion_latex: '3 - 7',
      expresion_sympy: '3 - 7',
      solucion_texto: '-4',
      solucion_latex: '-4',
      solucion_sympy: '-4',
    });
    const repSol = auditarBancoCurricular([enSol]);
    assert.ok((repSol.erroresCurriculares ?? 0) >= 1);

    const enPaso = ejercicioBase({
      id: 'T-P6-PASO',
      curso: 'primaria6',
      pasos: [pasoBase({ expresion_texto: '-2', expresion_latex: '-2', expresion_sympy: '-2' })],
    });
    const repPaso = auditarBancoCurricular([enPaso]);
    assert.ok(repPaso.incidenciasCurriculares?.some((i) => i.campo === 'pasos' && i.severidad === 'error'));
  });

  it('detecta exponentes negativos y fraccionarios en 1.º ESO', () => {
    for (const [id, expr, sympy] of [
      ['T-1E-1', '2^-3', '2**(-3)'],
      ['T-1E-2', '2⁻³', '2**(-3)'],
      ['T-1E-3', '3^(-2)', '3**-2'],
    ] as const) {
      const rep = auditarBancoCurricular([
        ejercicioBase({
          id,
          curso: '1eso',
          expresion_texto: expr,
          expresion_latex: expr,
          expresion_sympy: sympy,
        }),
      ]);
      assert.ok((rep.erroresCurriculares ?? 0) >= 1, `Debe detectar ${expr}`);
    }
  });

  it('detecta radicales y exponentes fraccionarios no autorizados en 2.º ESO', () => {
    const repRad = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-2E-RAD',
        curso: '2eso',
        expresion_texto: '√2 + √3',
        expresion_latex: '\\sqrt{2} + \\sqrt{3}',
        expresion_sympy: 'sqrt(2) + sqrt(3)',
      }),
    ]);
    assert.ok((repRad.erroresCurriculares ?? 0) >= 1);
    assert.equal(repRad.candidatosSuperior?.[0]?.cursoReferenciaPropuesto, '3eso');

    const repFrac = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-2E-EXP',
        curso: '2eso',
        expresion_texto: '8^(2/3)',
        expresion_latex: '8^{2/3}',
        expresion_sympy: '8**Rational(2,3)',
      }),
    ]);
    assert.ok((repFrac.erroresCurriculares ?? 0) >= 1);
  });

  it('detecta logaritmos y racionalización compleja en 3.º ESO', () => {
    const repLog = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-3E-LOG',
        curso: '3eso',
        expresion_texto: 'log_2(8)',
        expresion_latex: '\\log_2(8)',
        expresion_sympy: 'log(8, 2)',
      }),
    ]);
    assert.ok((repLog.erroresCurriculares ?? 0) >= 1);
    assert.equal(repLog.candidatosSuperior?.[0]?.cursoReferenciaPropuesto, '4eso_b');

    const repRac = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-3E-RAC',
        curso: '3eso',
        expresion_texto: '2 / (√3 - 1)',
        expresion_latex: '\\frac{2}{\\sqrt{3} - 1}',
        expresion_sympy: '2 / (sqrt(3) - 1)',
      }),
    ]);
    assert.ok((repRac.erroresCurriculares ?? 0) >= 1);
  });

  it('detecta logaritmos y racionalización en 4.º ESO Mat. A, y admite ambos en 4.º ESO Mat. B', () => {
    const rep4a = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-4A-LOG',
        curso: '4eso_a',
        expresion_texto: 'log(100)',
        expresion_latex: '\\log(100)',
        expresion_sympy: 'log(100, 10)',
      }),
    ]);
    assert.ok((rep4a.erroresCurriculares ?? 0) >= 1);
    assert.equal(rep4a.candidatosSuperior?.[0]?.cursoReferenciaPropuesto, '4eso_b');

    const rep4b = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-4B-OK-1',
        curso: '4eso_b',
        bloque: 'Racionalización (conjugado)',
        expresion_texto: '2 / (√3 - 1)',
        expresion_latex: '\\frac{2}{\\sqrt{3} - 1}',
        expresion_sympy: '2 / (sqrt(3) - 1)',
        solucion_texto: '√3 + 1',
        solucion_latex: '\\sqrt{3} + 1',
        solucion_sympy: 'sqrt(3) + 1',
      }),
      ejercicioBase({
        id: 'T-4B-OK-2',
        curso: '4eso_b',
        bloque: 'Logaritmos',
        expresion_texto: 'log_2(8) + log_3(9)',
        expresion_latex: '\\log_2(8) + \\log_3(9)',
        expresion_sympy: 'log(8, 2) + log(9, 3)',
        solucion_texto: '5',
        solucion_latex: '5',
        solucion_sympy: '5',
      }),
    ]);
    assert.equal(rep4b.erroresCurriculares, 0);
    assert.equal(rep4b.severidadCurricularGlobal, 'ok');
  });

  it('detecta números complejos reales en 4.º ESO B y no confunde interés simple I = C·r·t', () => {
    const repComplex = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-4B-COMP',
        curso: '4eso_b',
        expresion_texto: '2 + 3i',
        expresion_latex: '2 + 3i',
        expresion_sympy: '2 + 3*I',
      }),
    ]);
    assert.ok((repComplex.erroresCurriculares ?? 0) >= 1);

    const repInteres = auditarBancoCurricular([
      ejercicioBase({
        id: 'T-4A-INT',
        curso: '4eso_a',
        bloque: 'Interés simple',
        contexto: 'Calcula el interés simple mediante la fórmula I = C · r · t con lógica financiera.',
        expresion_texto: '500 · (1 + 0,04 · 2)',
        expresion_latex: '500 \\cdot (1 + 0{,}04 \\cdot 2)',
        expresion_sympy: '500 * (1 + Rational(4, 100) * 2)',
      }),
    ]);
    assert.equal(repInteres.erroresCurriculares, 0);
    assert.equal(repInteres.advertenciasCurriculares, 0);
  });
});

describe('Negaciones, falsos positivos lingüísticos y campos explicativos', () => {
  it('no dispara falsos positivos por palabras en español ni por frases de negación', () => {
    const ej = ejercicioBase({
      id: 'T-LING',
      curso: '3eso',
      contexto: 'En este catálogo lógico con diálogo tecnológico no se utilizan logaritmos ni números complejos.',
      pista: 'Recuerda que esta tarea compleja de biología no emplea logaritmos.',
      reflexion_final: 'En 3.º ESO nunca se usan logaritmos ni complejos.',
      pasos: [
        pasoBase({
          por_que: 'La analogía es directa y sin logaritmos.',
          por_que_no: 'No introduzcas números complejos ni logaritmos.',
        }),
      ],
    });
    const rep = auditarBancoCurricular([ej]);
    assert.equal(rep.erroresCurriculares, 0);
    assert.equal(rep.advertenciasCurriculares, 0);
  });

  it('detecta infracciones ocultas solo en contexto o solución', () => {
    const ej = ejercicioBase({
      id: 'T-CTX',
      curso: '4eso_a',
      contexto: 'Aplica la propiedad del logaritmo para resolver el capital.',
      pasos: [pasoBase({ por_que: 'Tomamos logaritmos en ambos miembros.' })],
    });
    const rep = auditarBancoCurricular([ej]);
    assert.ok((rep.advertenciasCurriculares ?? 0) >= 1);
    assert.ok(rep.incidenciasCurriculares?.some((i) => i.campo === 'contexto'));
  });
});

describe('Trampas de dominio, Superior, alcance curricular y compatibilidad', () => {
  it('evalúa trampas de dominio sin eximir el resto de campos', () => {
    const trampaConLog = ejercicioBase({
      id: 'T-TRAP-LOG',
      curso: '1eso',
      es_trampa: true,
      control_dominio: { tipo: 'raiz_par_negativa', detalle: 'Radicando negativo intencionado.' },
      expresion_texto: '√(-16) + log_2(8)',
      expresion_latex: '\\sqrt{-16} + \\log_2(8)',
      expresion_sympy: 'sqrt(-16) + log(8, 2)',
    });
    const rep = auditarBancoCurricular([trampaConLog]);
    const incTrap = rep.incidenciasCurriculares?.find((i) => i.reglaId === '1ESO-RADICALES');
    const incLog = rep.incidenciasCurriculares?.find((i) => i.reglaId === '1ESO-CONTENIDOS-POSTERIORES');
    assert.equal(incTrap?.severidad, 'warning');
    assert.equal(incTrap?.alcance, 'trampa_dominio');
    assert.equal(incLog?.severidad, 'error');
  });

  it('mantiene dificultad independiente de alcance_curricular y soporta registros antiguos', () => {
    const antiguo = ejercicioBase({ id: 'T-OLD', curso: '3eso' });
    const superiorIntermedio = ejercicioBase({
      id: 'T-SUP',
      curso: '3eso',
      dificultad: 'superior',
      alcance_curricular: 'ampliacion_controlada',
      curso_origen: '3eso',
      curso_referencia: '4eso_b',
    });
    const rep = auditarBancoCurricular([antiguo, superiorIntermedio]);
    assert.equal(rep.totalAnalizados, 2);
    assert.equal(rep.erroresEstructurales, 0);
  });
});

describe('Regresión sobre los 699 ejercicios reales y casos señalados', () => {
  const bank = obtenerBancoCompleto();
  const hashBefore = crypto.createHash('sha256').update(JSON.stringify(bank)).digest('hex');
  const rep = ejecutarAuditoriaAdversarial();

  it('preserva los 699 ejercicios, IDs únicos y no muta el banco', () => {
    const hashAfter = crypto.createHash('sha256').update(JSON.stringify(obtenerBancoCompleto())).digest('hex');
    assert.equal(rep.totalAnalizados, 699);
    assert.equal(rep.idsUnicos, 699);
    assert.equal(rep.colisionesIds.length, 0);
    assert.equal(rep.erroresEstructurales, 0);
    assert.equal(rep.fallosRacionales, 0);
    assert.equal(rep.fallosPasos, 0);
    assert.equal(hashAfter, hashBefore);
  });

  it('detecta correctamente los casos históricos señalados en Fase 4B', () => {
    const byId = (id: string) =>
      (rep.incidenciasCurriculares ?? []).filter((i) => i.idEjercicio === id);

    // 1ESO-D25: trampa de dominio, no error accidental
    const d25 = byId('1ESO-D25');
    assert.ok(d25.some((i) => i.alcance === 'trampa_dominio' && i.severidad === 'warning'));
    assert.ok(!d25.some((i) => i.severidad === 'error'));

    // P6-008/020/032: valor absoluto en prosa/sympy -> warning
    for (const id of ['P6-008', 'P6-020', 'P6-032']) {
      assert.ok(byId(id).some((i) => i.reglaId === 'P6-VALOR-ABSOLUTO' && i.severidad === 'warning'), id);
    }

    // P6-D16/D24: doble paréntesis -> warning + candidato Superior
    for (const id of ['P6-D16', 'P6-D24']) {
      assert.ok(byId(id).some((i) => i.reglaId === 'P6-DELIMITADORES' && i.severidad === 'warning'), id);
    }

    // P6-D26: mención de exponente fraccionario/negativo en explicación
    assert.ok(byId('P6-D26').some((i) => i.reglaId === 'P6-EXP-NEG-FRAC' && i.severidad === 'warning'));

    // P6-D07: incógnita simbólica '?' por sí sola NO es infracción en 6.º Primaria
    assert.equal(byId('P6-D07').length, 0, 'P6-D07 no debe penalizarse solo por usar ?');

    // P6-D17: búsqueda inversa de cuadrados -> ampliación controlada (aviso didáctico)
    assert.ok(
      byId('P6-D17').some(
        (i) =>
          i.reglaId === 'P6-INCOGNITA-Y-PROCEDIMIENTOS' &&
          i.tipo === 'aviso_didactico' &&
          i.alcance === 'ampliacion_controlada'
      ),
      'P6-D17 debe clasificarse como ampliación controlada'
    );

    // P6-D27: división entre fracción -> puente hacia 2.º ESO (aviso didáctico)
    assert.ok(
      byId('P6-D27').some(
        (i) =>
          i.reglaId === 'P6-INCOGNITA-Y-PROCEDIMIENTOS' &&
          i.tipo === 'aviso_didactico' &&
          i.alcance === 'puente'
      ),
      'P6-D27 debe clasificarse como puente'
    );

    // 3ESO-D21: racionalización de monomio -> warning + candidato Superior hacia 4eso_b
    assert.ok(byId('3ESO-D21').some((i) => i.candidatoSuperior && i.cursoReferenciaPropuesto === '4eso_b'));

    // 3ESO-012/036/060: exponentes fraccionarios sin reducir -> aviso didáctico, no barrera curricular
    for (const id of ['3ESO-012', '3ESO-036', '3ESO-060']) {
      assert.ok(
        byId(id).some(
          (i) =>
            i.reglaId === '3ESO-EXP-FRAC-NOTACION' &&
            i.severidad === 'warning' &&
            i.tipo === 'aviso_didactico'
        ),
        id
      );
    }

    // 1ESO-D19: etiqueta (ℕ) con bases negativas
    assert.ok(byId('1ESO-D19').some((i) => i.campo === 'bloque' && i.severidad === 'warning'));

    // 2.º ESO: operaciones estándar de notación científica (§4.1 y §4.3) sin falsos positivos
    for (const id of ['2ESO-D05', '2ESO-D12', '2ESO-D23']) {
      assert.equal(byId(id).length, 0, `${id} no debe marcarse como not_verified`);
    }

    // 4.º ESO B: definición directa (§6.2) y telescópica por conjugados (4B-D26) sin falsos positivos
    for (const id of ['4B-012', '4B-028', '4B-044', '4B-060', '4B-076', '4B-092', '4B-D06', '4B-D26']) {
      assert.equal(byId(id).length, 0, `${id} está respaldado por §6.2`);
    }
    // Ampliación controlada vs puente en 4.º ESO B
    assert.ok(
      byId('4B-D21').some(
        (i) =>
          i.reglaId === '4B-TECHO-CURRICULAR' &&
          i.tipo === 'aviso_didactico' &&
          i.alcance === 'ampliacion_controlada'
      ),
      '4B-D21 debe clasificarse como ampliación controlada'
    );
    for (const id of ['4B-D18', '4B-D23', '4B-D25']) {
      assert.ok(
        byId(id).some(
          (i) =>
            i.reglaId === '4B-TECHO-CURRICULAR' &&
            i.tipo === 'aviso_didactico' &&
            i.alcance === 'puente' &&
            i.cursoReferenciaPropuesto === '1bachillerato'
        ),
        `${id} debe clasificarse como puente hacia 1.º Bachillerato`
      );
    }

    // Contraste documental exacto de reglas (17 reglas: 13 documentadas, 4 provisionales)
    const reglas = obtenerReglasPorMateria();
    assert.equal(reglas.length, 17);
    assert.equal(reglas.filter((r) => r.fuenteEstado === 'documentada').length, 13);
    assert.equal(reglas.filter((r) => r.fuenteEstado === 'provisional').length, 4);
  });
});

describe('Fase 4C: separación visible/interna, falsos positivos y métricas', () => {
  const bank = obtenerBancoCompleto();
  const rep = ejecutarAuditoriaAdversarial();

  it('corrige falso positivo de Abs en P6-012, P6-024 y P6-036 sin borrar *_sympy', () => {
    for (const id of ['P6-012', 'P6-024', 'P6-036']) {
      const ej = bank.find((e) => e.id === id);
      assert.ok(ej, `Debe existir ${id}`);
      assert.ok(ej.expresion_sympy.includes('Abs('), `${id} conserva Abs en expresion_sympy`);
      const inc = (rep.incidenciasCurriculares ?? []).filter((i) => i.idEjercicio === id);
      assert.equal(inc.length, 0, `${id} no debe generar incidencias curriculares`);
      const obs = (rep.observacionesTecnicasInternas ?? []).filter((o) => o.idEjercicio === id);
      assert.ok(obs.length >= 1, `${id} debe quedar registrado en observacionesTecnicasInternas`);
    }
  });

  it('separa correctamente sqrt interno de búsqueda inversa visible en P6-D17', () => {
    const ej = bank.find((e) => e.id === 'P6-D17');
    assert.ok(ej);
    const inc = (rep.incidenciasCurriculares ?? []).filter((i) => i.idEjercicio === 'P6-D17');
    const obs = (rep.observacionesTecnicasInternas ?? []).filter((o) => o.idEjercicio === 'P6-D17');
    assert.ok(
      inc.some(
        (i) =>
          i.reglaId === 'P6-INCOGNITA-Y-PROCEDIMIENTOS' &&
          i.tipo === 'aviso_didactico' &&
          i.alcance === 'ampliacion_controlada'
      )
    );
    assert.ok(obs.some((o) => o.reglaId === 'P6-RAD-LOG-INCOGNITA' && o.campo === 'expresion_sympy'));
    assert.ok(!inc.some((i) => i.campo === 'expresion_sympy'));
  });

  it('distingue representación interna vs visible en prueba sintética', () => {
    const soloInterno = ejercicioBase({
      id: 'T-ABS-INT',
      curso: 'primaria6',
      expresion_texto: '1/4 vs 5/6',
      expresion_latex: '\\frac{1}{4} \\text{ vs } \\frac{5}{6}',
      expresion_sympy: 'Abs(Rational(1,4) - Rational(5,6))',
      solucion_texto: '5/6 > 1/4',
      solucion_latex: '\\frac{5}{6} > \\frac{1}{4}',
      solucion_sympy: 'Abs(Rational(5,6) - Rational(1,4))',
    });
    const repInt = auditarBancoCurricular([soloInterno]);
    assert.equal(repInt.totalIncidenciasCurriculares, 0);
    assert.equal(repInt.ejerciciosConIncidencias, 0);
    assert.ok((repInt.observacionesTecnicasInternas?.length ?? 0) >= 1);

    const visible = ejercicioBase({
      id: 'T-ABS-VIS',
      curso: 'primaria6',
      expresion_texto: '|4 - 9|',
      expresion_latex: '|4 - 9|',
      expresion_sympy: 'Abs(4 - 9)',
    });
    const repVis = auditarBancoCurricular([visible]);
    assert.ok((repVis.advertenciasCurriculares ?? 0) >= 1);
    assert.ok(repVis.incidenciasCurriculares?.some((i) => i.reglaId === 'P6-VALOR-ABSOLUTO'));
  });

  it('cuadra exactamente todas las métricas globales y por curso', () => {
    const sevMax = rep.ejerciciosPorSeveridadMaxima;
    assert.ok(sevMax);
    assert.equal(
      sevMax.ok + sevMax.warning + sevMax.error + sevMax.not_verified,
      rep.totalAnalizados
    );
    assert.equal(
      rep.totalIncidenciasCurriculares,
      (rep.erroresCurriculares ?? 0) +
        (rep.advertenciasCurriculares ?? 0) +
        (rep.noVerificadosCurriculares ?? 0)
    );
    assert.ok((rep.ejerciciosConIncidencias ?? 0) <= (rep.totalIncidenciasCurriculares ?? 0));
    assert.equal(
      rep.ejerciciosConIncidencias,
      sevMax.warning + sevMax.error + sevMax.not_verified
    );
    assert.ok(typeof rep.reglasNoVerificadas === 'number');
    assert.equal(rep.fuenteCurricular, 'provisional');
    assert.ok(rep.conteoPorAlcance);
    assert.ok(rep.conteoPorTipo);
    assert.equal(
      ALCANCES_CURRICULARES_IDS.reduce((acc, k) => acc + (rep.conteoPorAlcance?.[k] ?? 0), 0),
      rep.totalIncidenciasCurriculares
    );

    const resumen = rep.resumenPorCurso;
    if (!resumen) {
      assert.fail('resumenPorCurso debe estar definido');
    }
    let sumTotal = 0;
    let sumEjInc = 0;
    let sumInc = 0;
    let sumObs = 0;
    let sumCand = 0;
    let sumDom = 0;
    for (const c of CURSOS_IDS) {
      const resCurso: ResumenCursoAuditoria = resumen[c];
      assert.equal(
        resCurso.ok + resCurso.warning + resCurso.error + resCurso.not_verified,
        resCurso.total
      );
      assert.equal(
        resCurso.totalIncidencias,
        resCurso.incidenciasError + resCurso.incidenciasWarning + resCurso.incidenciasNotVerified
      );
      sumTotal += resCurso.total;
      sumEjInc += resCurso.ejerciciosConIncidencias;
      sumInc += resCurso.totalIncidencias;
      sumObs += resCurso.observacionesInternas;
      sumCand += resCurso.candidatosSuperior;
      sumDom += resCurso.trampasDominio;
    }
    assert.equal(sumTotal, rep.totalAnalizados);
    assert.equal(sumEjInc, rep.ejerciciosConIncidencias);
    assert.equal(sumInc, rep.totalIncidenciasCurriculares);
    assert.equal(sumObs, rep.observacionesTecnicasInternas?.length ?? 0);
    assert.equal(sumCand, rep.candidatosSuperior?.length ?? 0);
    assert.equal(sumDom, rep.casosDominioDetectados);
  });

  it('agrupa correctamente múltiples incidencias de distinta severidad en un mismo ejercicio', () => {
    const multi = ejercicioBase({
      id: 'T-MULTI',
      curso: 'primaria6',
      expresion_texto: '(-2) + ((3 + 1) · 2) + ?',
      expresion_latex: '(-2) + ((3 + 1) \\cdot 2) + ?',
      expresion_sympy: '(-2) + ((3 + 1) * 2)',
    });
    const r = auditarBancoCurricular([multi]);
    assert.equal(r.totalAnalizados, 1);
    assert.equal(r.ejerciciosConIncidencias, 1);
    assert.ok((r.totalIncidenciasCurriculares ?? 0) >= 2);
    assert.equal(r.ejerciciosPorSeveridadMaxima?.error, 1);
    assert.equal(r.ejerciciosPorSeveridadMaxima?.warning, 0);
    assert.equal(r.ejerciciosPorSeveridadMaxima?.not_verified, 0);
    assert.equal(r.ejerciciosPorSeveridadMaxima?.ok, 0);
  });

  it('mantiene los 3 candidatos Superior sin reclasificar automáticamente ningún ejercicio', () => {
    const ids = (rep.candidatosSuperior ?? []).map((c) => c.idEjercicio).sort();
    assert.deepEqual(ids, ['3ESO-D21', 'P6-D16', 'P6-D24']);
    for (const id of ids) {
      const ej = bank.find((e) => e.id === id);
      assert.ok(ej);
      assert.notEqual(ej.dificultad, 'superior', `${id} no debe reclasificarse automáticamente`);
    }
  });

  it('oculta Superior únicamente en el selector del alumnado y lo conserva en tipos y TeacherPanel', () => {
    assert.ok(NIVELES_DIFICULTAD.some((n) => n.id === 'superior'));
    assert.deepEqual(
      NIVELES_DIFICULTAD.filter((n) => n.id !== 'superior').map((n) => n.id),
      ['inicial', 'basico', 'intermedio', 'avanzado', 'experto']
    );

    const root = path.resolve(import.meta.dirname, '..');
    const labSrc = fs.readFileSync(
      path.join(root, 'src/modulos/operacionesCombinadas/OperacionesLab.tsx'),
      'utf8'
    );
    const teacherSrc = fs.readFileSync(path.join(root, 'src/components/TeacherPanel.tsx'), 'utf8');

    assert.ok(
      labSrc.includes("NIVELES_DIFICULTAD.filter((nivel) => nivel.id !== 'superior').map((nivel) =>"),
      'OperacionesLab.tsx debe filtrar superior del selector del alumnado'
    );
    assert.ok(
      labSrc.includes('Filtrar por modalidad'),
      'OperacionesLab.tsx debe conservar el filtro de modalidad'
    );
    assert.ok(teacherSrc.includes('Candidatos Superior'), 'TeacherPanel debe seguir mostrando Superior');
    assert.ok(
      teacherSrc.includes('Observaciones técnicas internas'),
      'TeacherPanel debe mostrar observaciones internas separadas'
    );
    assert.ok(
      teacherSrc.includes('Ejercicios por severidad máxima'),
      'TeacherPanel debe mostrar severidades máximas'
    );
  });
});

describe('Fase 4D.2: modelo formal de alcance curricular y ajustes de reglas', () => {
  const bank = obtenerBancoCompleto();

  it('reconoce los 3 niveles formales (nuclear, ampliacion_controlada, puente) y conserva los auxiliares', () => {
    assert.deepEqual(
      ALCANCES_CURRICULARES.map((a) => a.id),
      ['nuclear', 'ampliacion_controlada', 'puente', 'repaso', 'trampa_dominio', 'sin_clasificar']
    );
  });

  it('mantiene la dificultad matemática independiente del alcance curricular', () => {
    const avanzadoNuclear = ejercicioBase({
      id: 'T-ADV-NUC',
      curso: '3eso',
      dificultad: 'avanzado',
      alcance_curricular: 'nuclear',
      expresion_texto: '2^(2/4) · 2^(4/4)',
      expresion_latex: '2^{2/4} \\cdot 2^{4/4}',
      expresion_sympy: '2**Rational(1,2) * 2',
    });
    const basicoPuente = ejercicioBase({
      id: 'T-BAS-PUE',
      curso: '4eso_b',
      dificultad: 'basico',
      alcance_curricular: 'puente',
      bloque: 'Ecuación logarítmica',
      expresion_texto: 'log_2(x - 1) + log_2(x + 1) = 3',
      expresion_latex: '\\log_2(x - 1) + \\log_2(x + 1) = 3',
      expresion_sympy: '3',
    });
    const inicialAmpliacion = ejercicioBase({
      id: 'T-INI-AMP',
      curso: 'primaria6',
      dificultad: 'inicial',
      alcance_curricular: 'ampliacion_controlada',
      expresion_texto: '2 · (?² + 1) = 10',
      expresion_latex: '2 \\cdot (?^2 + 1) = 10',
      expresion_sympy: 'sqrt(4)',
    });
    const rep = auditarBancoCurricular([avanzadoNuclear, basicoPuente, inicialAmpliacion]);
    assert.equal(rep.conteoPorAlcance?.nuclear, 1);
    assert.equal(rep.conteoPorAlcance?.puente, 1);
    assert.equal(rep.conteoPorAlcance?.ampliacion_controlada, 1);
  });

  it('no penaliza una incógnita simbólica simple en 6.º y sí detecta procedimientos avanzados', () => {
    const simple = ejercicioBase({
      id: 'T-P6-INC-OK',
      curso: 'primaria6',
      expresion_texto: '4 + ? = 9',
      expresion_latex: '4 + ? = 9',
      expresion_sympy: '9 - 4',
    });
    const conRadicalVisible = ejercicioBase({
      id: 'T-P6-RAD-ERR',
      curso: 'primaria6',
      expresion_texto: '√9 + ? = 5',
      expresion_latex: '\\sqrt{9} + ? = 5',
      expresion_sympy: '5 - sqrt(9)',
    });
    const rep = auditarBancoCurricular([simple, conRadicalVisible]);
    assert.equal(
      (rep.incidenciasCurriculares ?? []).filter((i) => i.idEjercicio === 'T-P6-INC-OK').length,
      0
    );
    assert.ok(
      (rep.incidenciasCurriculares ?? []).some(
        (i) => i.idEjercicio === 'T-P6-RAD-ERR' && i.severidad === 'error'
      )
    );
  });

  it('distingue barras incidentales de uso formal de valor absoluto en prosa de 6.º', () => {
    const verbalEquiv = ejercicioBase({
      id: 'T-P6-MAYOR-MENOR',
      curso: 'primaria6',
      pasos: [pasoBase({ por_que: 'Calcula mayor menos menor: |27 − 49| = 22.' })],
    });
    const incidental = ejercicioBase({
      id: 'T-P6-INCIDENTAL',
      curso: 'primaria6',
      pasos: [pasoBase({ por_que: 'La diferencia es |27 − 49| = 22.' })],
    });
    const formal = ejercicioBase({
      id: 'T-P6-FORMAL-VA',
      curso: 'primaria6',
      pasos: [pasoBase({ por_que: 'Aplicamos el valor absoluto del resultado.' })],
    });
    const rep = auditarBancoCurricular([verbalEquiv, incidental, formal]);
    const inc = rep.incidenciasCurriculares ?? [];
    assert.equal(inc.filter((i) => i.idEjercicio === 'T-P6-MAYOR-MENOR').length, 0);
    assert.ok(inc.some((i) => i.idEjercicio === 'T-P6-INCIDENTAL' && i.tipo === 'aviso_didactico'));
    assert.ok(
      inc.some(
        (i) =>
          i.idEjercicio === 'T-P6-FORMAL-VA' &&
          i.tipo === 'incidencia_curricular' &&
          i.alcance === 'puente'
      )
    );
  });

  it('no marca como infracción operaciones de notación científica en 2.º ni asigna alcances masivamente al banco', () => {
    const ops2 = [
      ejercicioBase({
        id: 'T-2E-NC-PROD',
        curso: '2eso',
        bloque: 'Notación científica: producto y cociente',
        expresion_texto: '(4·10^3 · 2·10^(-1)) / (2·10^2)',
        expresion_latex: '\\frac{4\\cdot10^3 \\cdot 2\\cdot10^{-1}}{2\\cdot10^2}',
        expresion_sympy: '4',
      }),
      ejercicioBase({
        id: 'T-2E-NC-RESTA',
        curso: '2eso',
        bloque: 'Notación científica: resta con ajuste de exponentes',
        expresion_texto: '5·10^6 - 3·10^5',
        expresion_latex: '5\\cdot10^6 - 3\\cdot10^5',
        expresion_sympy: '4700000',
      }),
    ];
    const rep = auditarBancoCurricular(ops2);
    assert.equal(rep.totalIncidenciasCurriculares, 0);
    assert.equal(bank.filter((e) => e.alcance_curricular !== undefined).length, 0);
  });
});
