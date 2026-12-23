import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CONTRATO_OPERACIONES_COMBINADAS,
  adaptarEjercicioCombinado,
} from '../src/adapters/operacionesCombinadas';
import { MANIFIESTO_PASOS_OPERACIONES } from '../src/adapters/operacionesCombinadasPasoIds';
import {
  MODULO_OPERACIONES_COMBINADAS,
  construirClaveStorageModulo,
  type DescriptorModulo,
} from '../src/config/modulos';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import { StepPlayer } from '../src/components/StepPlayer';
import {
  ContenidoBloques,
  RENDERIZADORES_POR_DEFECTO,
} from '../src/components/player/contentRenderers';
import {
  EVALUADORES_POR_DEFECTO,
  EVALUADOR_AUTOEVALUACION_ID,
  evaluadorAutoevaluacion,
  obtenerEvaluadorPorModo,
} from '../src/components/player/evaluators';
import type {
  ActividadAprendizaje,
  BloqueContenido,
  ModoEvaluacionActividad,
} from '../src/types/actividad';
import type { EvaluacionPaso, ProgresoLocalV3 } from '../src/types/contract';
import {
  crearProgresoV3Vacio,
  exportarProgresoJSON,
  iniciarResolucion,
  obtenerHistorialPaso,
  obtenerUltimasEvaluacionesPorPaso,
  registrarEvaluacionPaso,
  validarEstructuraProgresoV3,
} from '../src/utils/progressStorage';

const banco = obtenerBancoCompleto();

const MODULO_FICTICIO_COMUNICACION: DescriptorModulo = {
  id: 'analisis-textual-p11',
  materiaId: 'lengua-ficticia',
  claveStorage: construirClaveStorageModulo('lengua-ficticia', 'analisis-textual-p11'),
  nombre: 'Análisis textual guiado',
  versionContratoProgreso: '3.0.0',
  cursos: [
    { id: 'nivel_uno', nombre: 'Nivel Inicial', corto: 'Niv. 1', etapa: 'Ciclo Prueba' },
  ],
  categorias: [
    {
      id: 'idea_principal',
      label: 'Idea principal',
      corto: 'Idea',
      descripcion: 'Identificación de la tesis central del fragmento.',
    },
    {
      id: 'cohesion',
      label: 'Cohesión textual',
      corto: 'Cohesión',
      descripcion: 'Uso correcto de conectores y referencias.',
    },
  ],
  etiquetasPaso: [
    {
      id: 'lectura_global',
      orden: '1.º',
      label: 'Lectura global',
      className: 'bg-sky-50 text-sky-900 border-sky-200',
    },
  ],
  admiteLegadoV2: false,
  esModuloHistoricoPorDefecto: false,
};

const ACTIVIDAD_FICTICIA_NO_MATEMATICA: ActividadAprendizaje = {
  id: 'LEN-001',
  materiaId: 'lengua-ficticia',
  moduloId: 'analisis-textual-p11',
  cursoId: 'nivel_uno',
  bloque: 'Comprensión lectora',
  dificultad: 'inicial',
  modalidad: 'interpretacion',
  origen: 'curado',
  titulo: 'Identificación de conectores discursivos',
  contexto: 'Lee el siguiente párrafo breve y observa cómo se enlazan las ideas.',
  enunciado: [
    {
      tipo: 'texto',
      contenido: 'La biblioteca abre temprano; sin embargo, la sala de lectura se llena a las diez.',
    },
  ],
  pista: 'Fíjate en la locución que introduce un contraste entre ambas oraciones.',
  trampaHabitual: 'Confundir un conector adversativo con uno causal.',
  puenteEspiral: 'Se retomará en el bloque de redacción argumentativa.',
  reflexionFinal: 'Los conectores marcan la relación lógica entre las partes de un texto.',
  categoriaPrincipalId: 'cohesion',
  pasos: [
    {
      id: 'LEN-001:p1',
      orden: 1,
      titulo: 'Localizar el conector',
      contenido: [{ tipo: 'texto', contenido: 'Conector identificado: «sin embargo».' }],
      etiquetaId: 'lectura_global',
      categoriaId: 'cohesion',
      explicaciones: {
        porque: 'Introduce una contraposición entre dos hechos.',
        porqueNo: 'No expresa causa ni consecuencia.',
      },
      evaluacion: {
        modo: 'autoevaluacion',
        pregunta: '¿Identificaste correctamente el conector?',
      },
    },
    {
      id: 'LEN-001:p2',
      orden: 2,
      titulo: 'Clasificar la idea central',
      contenido: [{ tipo: 'texto', contenido: 'El tema es la afluencia a la sala de lectura.' }],
      categoriaId: 'idea_principal',
      explicaciones: {
        porque: 'Resume la información relevante del fragmento.',
      },
      evaluacion: {
        modo: 'opcion_unica',
        opciones: [
          { id: 'a', contenido: { tipo: 'texto', contenido: 'Afluencia horaria' } },
          { id: 'b', contenido: { tipo: 'texto', contenido: 'Préstamo digital' } },
        ],
        correctaId: 'a',
      },
    },
  ],
  solucionFinal: [{ tipo: 'texto', contenido: 'Conector adversativo: «sin embargo».' }],
  contratoTipo: 'actividad-textual/v1',
};

let ejecutados = 0;
let aprobados = 0;

function test(nombre: string, fn: () => void): void {
  ejecutados += 1;
  try {
    fn();
    aprobados += 1;
    console.log(`PASS ${ejecutados}: ${nombre}`);
  } catch (err) {
    console.error(`FAIL ${ejecutados}: ${nombre}`);
    throw err;
  }
}

const snapshotBancoAntes = JSON.stringify(banco);
const adaptadas = banco.map((ej) => adaptarEjercicioCombinado(ej));

test('1. Adaptación correcta de los 699 ejercicios', () => {
  assert.equal(banco.length, 699);
  assert.equal(adaptadas.length, 699);
  for (const act of adaptadas) {
    assert.equal(act.materiaId, MODULO_OPERACIONES_COMBINADAS.materiaId);
    assert.equal(act.moduloId, MODULO_OPERACIONES_COMBINADAS.id);
    assert.equal(act.contratoTipo, CONTRATO_OPERACIONES_COMBINADAS);
    assert.ok(act.enunciado.length === 1 && act.enunciado[0].tipo === 'expresion_latex');
    assert.ok(act.solucionFinal && act.solucionFinal.length === 1);
  }
});

test('2. Adaptación de los 1 422 pasos', () => {
  const totalPasosBanco = banco.reduce((acc, ej) => acc + ej.pasos.length, 0);
  const totalPasosAdaptados = adaptadas.reduce((acc, act) => acc + act.pasos.length, 0);
  assert.equal(totalPasosBanco, 1422);
  assert.equal(totalPasosAdaptados, 1422);
});

test('3. IDs originales de ejercicios preservados', () => {
  const idsBanco = banco.map((e) => e.id);
  const idsAdaptados = adaptadas.map((a) => a.id);
  assert.deepEqual(idsAdaptados, idsBanco);
  assert.equal(new Set(idsAdaptados).size, 699);
});

test('4. IDs estables y únicos de pasos procedentes del manifiesto', () => {
  const idsPasos = new Set<string>();
  for (let i = 0; i < banco.length; i += 1) {
    const ej = banco[i];
    const act = adaptadas[i];
    const entradas = MANIFIESTO_PASOS_OPERACIONES.porEjercicio[ej.id];
    assert.ok(entradas && entradas.length === ej.pasos.length);
    for (let p = 0; p < ej.pasos.length; p += 1) {
      const id = act.pasos[p].id;
      assert.equal(id, entradas[p].pasoId);
      assert.equal(act.pasos[p].orden, ej.pasos[p].orden);
      assert.equal(/:p\d+$/.test(id), false, `El pasoId estable no debe depender del orden: ${id}`);
      assert.equal(idsPasos.has(id), false, `ID duplicado de paso: ${id}`);
      idsPasos.add(id);
    }
  }
  assert.equal(idsPasos.size, 1422);
});

test('5. Paridad de categorías (categoriaId) y etiquetas (etiquetaId)', () => {
  for (let i = 0; i < banco.length; i += 1) {
    const ej = banco[i];
    const act = adaptadas[i];
    assert.equal(act.categoriaPrincipalId, ej.categoria_principal);
    for (let p = 0; p < ej.pasos.length; p += 1) {
      assert.equal(act.pasos[p].categoriaId, ej.pasos[p].categoria_error);
      assert.equal(act.pasos[p].etiquetaId, ej.pasos[p].nivel);
    }
  }
});

test('6. Ausencia de mutación del banco original', () => {
  const snapshotBancoDespues = JSON.stringify(banco);
  assert.equal(snapshotBancoDespues, snapshotBancoAntes);
  // Modificar una actividad adaptada no debe afectar al objeto original
  const copiaAdaptada = adaptarEjercicioCombinado(banco[0]);
  const payload = copiaAdaptada.payloadEspecifico as { pasos_latex: string[] };
  payload.pasos_latex.push('MUTADO');
  assert.notDeepEqual(payload.pasos_latex, banco[0].pasos_latex);
});

test('7. Conservación de expresiones, explicaciones, alternativas, pistas, contexto, trampa, dominio, puente, reflexión y soluciones', () => {
  let conContexto = 0;
  let conPista = 0;
  let conReflexion = 0;
  let conPuente = 0;
  let conAlternativo = 0;
  let conAvisoDominio = 0;
  let conValorQ = 0;
  let conTrampa = 0;

  for (let i = 0; i < banco.length; i += 1) {
    const ej = banco[i];
    const act = adaptadas[i];
    const payload = act.payloadEspecifico as Record<string, unknown>;

    assert.equal(act.cursoId, ej.curso);
    assert.equal(act.bloque, ej.bloque);
    assert.equal(act.dificultad, ej.dificultad);
    assert.equal(act.modalidad, ej.modalidad);
    assert.equal(act.alcanceCurricular, ej.alcance_curricular);
    assert.equal(act.origen, ej.origen);
    assert.equal(act.esTrampa, ej.es_trampa);
    if (ej.es_trampa) conTrampa += 1;
    assert.equal(act.contexto, ej.contexto);
    if (ej.contexto !== undefined) conContexto += 1;
    assert.equal(act.pista, ej.pista);
    if (ej.pista !== undefined) conPista += 1;
    assert.equal(act.trampaHabitual, ej.trampa_habitual);
    assert.equal(act.puenteEspiral, ej.puente_espiral);
    if (ej.puente_espiral !== undefined) conPuente += 1;
    assert.equal(act.reflexionFinal, ej.reflexion_final);
    if (ej.reflexion_final !== undefined) conReflexion += 1;

    const enun = act.enunciado[0];
    assert.equal(enun.tipo, 'expresion_latex');
    if (enun.tipo === 'expresion_latex') {
      assert.equal(enun.latex, ej.expresion_latex);
      assert.equal(enun.fallbackTexto, ej.expresion_texto);
    }

    const sol = act.solucionFinal?.[0];
    assert.ok(sol && sol.tipo === 'expresion_latex');
    if (sol && sol.tipo === 'expresion_latex') {
      assert.equal(sol.latex, ej.solucion_latex);
      assert.equal(sol.fallbackTexto, ej.solucion_texto);
    }

    assert.equal(payload.expresion_sympy, ej.expresion_sympy);
    assert.equal(payload.solucion_sympy, ej.solucion_sympy);
    assert.deepEqual(payload.pasos_latex, ej.pasos_latex);
    assert.equal(payload.semilla, ej.semilla);
    if (ej.valor_q_exacto) {
      conValorQ += 1;
      assert.deepEqual(payload.valor_q_exacto, ej.valor_q_exacto);
    }
    if (ej.control_dominio && ej.control_dominio.tipo !== 'valido') {
      conAvisoDominio += 1;
      assert.equal(act.avisos?.length, 1);
      assert.equal(act.avisos?.[0].tipo, ej.control_dominio.tipo);
      assert.equal(act.avisos?.[0].detalle, ej.control_dominio.detalle);
    } else {
      assert.equal(act.avisos, undefined);
    }

    for (let p = 0; p < ej.pasos.length; p += 1) {
      const po = ej.pasos[p];
      const pa = act.pasos[p];
      assert.equal(pa.titulo, po.regla);
      assert.equal(pa.explicaciones?.porque, po.por_que);
      assert.equal(pa.explicaciones?.porqueNo, po.por_que_no);
      assert.equal(pa.evaluacion.modo, 'autoevaluacion');
      const bPaso = pa.contenido[0];
      assert.equal(bPaso.tipo, 'expresion_latex');
      if (bPaso.tipo === 'expresion_latex') {
        assert.equal(bPaso.latex, po.expresion_latex);
        assert.equal(bPaso.fallbackTexto, po.expresion_texto);
      }
      if (po.expresion_sympy !== undefined) {
        assert.equal(pa.meta?.expresion_sympy, po.expresion_sympy);
      }
      if (po.camino_alternativo) {
        conAlternativo += 1;
        assert.ok(pa.alternativa);
        assert.equal(pa.alternativa.titulo, po.camino_alternativo.titulo);
        assert.equal(pa.alternativa.nota, po.camino_alternativo.nota);
        const ba = pa.alternativa.contenido[0];
        assert.equal(ba.tipo, 'expresion_latex');
        if (ba.tipo === 'expresion_latex') {
          assert.equal(ba.latex, po.camino_alternativo.expresion_latex);
          assert.equal(ba.fallbackTexto, po.camino_alternativo.expresion_texto);
        }
      }
    }
  }

  assert.equal(conContexto, 381);
  assert.equal(conPista, 381);
  assert.equal(conReflexion, 179);
  assert.equal(conPuente, 2);
  assert.equal(conAlternativo, 5);
  assert.equal(conAvisoDominio, 6);
  assert.equal(conValorQ, 435);
  assert.equal(conTrampa, 81);
});

test('8. Renderizado SSR de un ejercicio matemático adaptado', () => {
  const ej = banco.find((e) => e.control_dominio && e.control_dominio.tipo !== 'valido') ?? banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const html = renderToStaticMarkup(
    createElement(StepPlayer, {
      actividad: act,
      modulo: MODULO_OPERACIONES_COMBINADAS,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluarActividad: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: true,
      nombreRondaActiva: 'Ronda Prueba',
      estadoEjercicio: 'no_realizado',
    })
  );
  assert.ok(html.includes(ej.id));
  assert.ok(html.includes(ej.bloque));
  assert.ok(html.includes('Usar KaTeX') || html.includes('Vista texto plano'));
  if (ej.control_dominio && ej.control_dominio.tipo !== 'valido') {
    assert.ok(html.includes('Control de dominio activado'));
    assert.ok(html.includes(ej.control_dominio.detalle));
  }
});

test('9. Renderizado SSR de actividad ficticia no matemática con bloques texto y DescriptorModulo propio', () => {
  const html = renderToStaticMarkup(
    createElement(StepPlayer, {
      actividad: ACTIVIDAD_FICTICIA_NO_MATEMATICA,
      modulo: MODULO_FICTICIO_COMUNICACION,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluarActividad: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: false,
      nombreRondaActiva: 'Ronda Lengua',
      estadoEjercicio: 'no_realizado',
    })
  );
  assert.ok(html.includes('LEN-001'));
  assert.ok(html.includes('Nivel Inicial'));
  assert.ok(html.includes('Identificación de conectores discursivos'));
  assert.ok(html.includes('sin embargo'));
  assert.ok(html.includes('Antes de revelar el paso 1, reflexiona sobre tu respuesta.'));
});

test('10. Ausencia de literales específicos de Matemáticas en la actividad ficticia no matemática', () => {
  const html = renderToStaticMarkup(
    createElement(StepPlayer, {
      actividad: ACTIVIDAD_FICTICIA_NO_MATEMATICA,
      modulo: MODULO_FICTICIO_COMUNICACION,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluarActividad: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: false,
    })
  );
  for (const prohibido of [
    '1.º ESO',
    'Jerarquía de operaciones',
    'cuaderno',
    'papel',
    'leyenda de colores',
    'KaTeX',
  ]) {
    assert.equal(
      html.includes(prohibido),
      false,
      `No debe aparecer el literal "${prohibido}" en actividad no matemática`
    );
  }
});

test('11. Conservación de los estados visibles de test_p71.ts', () => {
  const ej = banco[0];
  const casos: Array<[Parameters<typeof StepPlayer>[0]['estadoEjercicio'], string]> = [
    ['no_realizado', 'Sin iniciar'],
    ['en_curso', 'En curso'],
    ['incorrecto', 'Incorrecto'],
    ['correcto', 'Correcto'],
  ];
  for (const [estado, textoEsperado] of casos) {
    const html = renderToStaticMarkup(
      createElement(StepPlayer, {
        ejercicio: ej,
        onPrevEjercicio: () => {},
        onNextEjercicio: () => {},
        onEvaluar: () => {},
        hasPrevEjercicio: false,
        hasNextEjercicio: true,
        nombreRondaActiva: 'Ronda 1',
        estadoEjercicio: estado,
      })
    );
    assert.ok(html.includes(textoEsperado), `Falta etiqueta "${textoEsperado}" para estado ${estado}`);
  }
});

test('12. Autoevaluación manual correcta por paso', () => {
  const act = adaptadas[0];
  const paso = act.pasos[0];
  const ev = obtenerEvaluadorPorModo(EVALUADORES_POR_DEFECTO, 'autoevaluacion');
  assert.ok(ev);
  const resOk = ev.evaluar(
    { acierto: true, categoriaId: paso.categoriaId },
    paso.evaluacion,
    { modulo: MODULO_OPERACIONES_COMBINADAS, actividadId: act.id, paso }
  );
  assert.deepEqual(resOk, {
    correcto: true,
    metodo: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
    categoriaId: paso.categoriaId,
  });

  const resMal = evaluadorAutoevaluacion.evaluar(
    { acierto: false, categoriaId: 'signos' },
    { modo: 'autoevaluacion' },
    { modulo: MODULO_OPERACIONES_COMBINADAS, actividadId: act.id, paso }
  );
  assert.equal(resMal.correcto, false);
  assert.equal(resMal.categoriaId, 'signos');
  assert.equal(resMal.metodo, 'autoevaluacion');
});

test('13. Registro independiente de pasos con categorías diferentes y trazabilidad opcional', () => {
  const ej = banco.find((e) => e.pasos.length === 2) ?? banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const pasoId1 = act.pasos[0].id;
  const pasoId2 = act.pasos[1].id;
  const base = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const ini = iniciarResolucion(base, {
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: 2,
    rondaId: base.ronda_activa_id,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  });
  const ev1 = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:02:00.000Z',
    pasoId: pasoId1,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const ev2 = registrarEvaluacionPaso(ev1.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:03:00.000Z',
    pasoId: pasoId2,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });

  const res = ev2.progreso.rondas[0].resoluciones[0];
  const ultimas = obtenerUltimasEvaluacionesPorPaso(res);
  assert.equal(ultimas.get(1)?.categoria, 'jerarquia');
  assert.equal(ultimas.get(1)?.pasoId, pasoId1);
  assert.equal(ultimas.get(1)?.metodoEvaluacion, 'autoevaluacion');
  assert.equal(ultimas.get(1)?.evaluadorId, EVALUADOR_AUTOEVALUACION_ID);
  assert.equal(ultimas.get(2)?.categoria, 'signos');
  assert.equal(ultimas.get(2)?.pasoId, pasoId2);
  assert.equal(ev2.estadoResolucion, 'incorrecto');

  const val = validarEstructuraProgresoV3(ev2.progreso);
  assert.deepEqual(val.errores, []);
});

test('14. Historial y correcciones por paso', () => {
  const ej = banco.find((e) => e.pasos.length >= 2) ?? banco[0];
  const act = adaptarEjercicioCombinado(ej);
  const pasoId1 = act.pasos[0].id;
  const pasoId2 = act.pasos[1].id;
  const base = crearProgresoV3Vacio({ ahora: '2026-12-01T10:00:00.000Z' });
  const ini = iniciarResolucion(base, {
    ejercicioId: ej.id,
    curso: ej.curso,
    pasosEsperados: 2,
    rondaId: base.ronda_activa_id,
    iniciada_en: '2026-12-01T10:01:00.000Z',
  });
  const e1 = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: false,
    timestamp: '2026-12-01T10:02:00.000Z',
    pasoId: pasoId1,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const e2 = registrarEvaluacionPaso(e1.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'signos',
    acierto: true,
    timestamp: '2026-12-01T10:03:00.000Z',
    pasoId: pasoId1,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });
  const e3 = registrarEvaluacionPaso(e2.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 2,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T10:04:00.000Z',
    pasoId: pasoId2,
    metodoEvaluacion: 'autoevaluacion',
    evaluadorId: EVALUADOR_AUTOEVALUACION_ID,
  });

  const res = e3.progreso.rondas[0].resoluciones[0];
  const hist1 = obtenerHistorialPaso(res, 1, { pasoId: pasoId1 });
  assert.equal(hist1.length, 2);
  assert.equal(hist1[0].acierto, false);
  assert.equal(hist1[1].acierto, true);
  assert.equal(e3.estadoResolucion, 'correcto');
});

test('15. Compatibilidad con evaluaciones históricas sin pasoId (validación, clonado, exportación e importación sin inventar pasoId)', () => {
  const base: ProgresoLocalV3 = crearProgresoV3Vacio({ ahora: '2026-12-01T09:00:00.000Z' });
  const ini = iniciarResolucion(base, {
    ejercicioId: banco[0].id,
    curso: banco[0].curso,
    pasosEsperados: 1,
    rondaId: base.ronda_activa_id,
    iniciada_en: '2026-12-01T09:01:00.000Z',
  });
  const evalHist = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: ini.resolucion.id,
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-12-01T09:02:00.000Z',
  });
  const evOriginal: EvaluacionPaso = evalHist.progreso.rondas[0].resoluciones[0].evaluaciones[0];
  assert.equal('pasoId' in evOriginal, false);
  assert.equal('metodoEvaluacion' in evOriginal, false);
  assert.equal('evaluadorId' in evOriginal, false);

  const validacion = validarEstructuraProgresoV3(evalHist.progreso);
  assert.deepEqual(validacion.errores, []);

  const exportado = exportarProgresoJSON(evalHist.progreso, {
    idsBanco: banco.map((e) => e.id),
    exportado_en: '2026-12-01T09:05:00.000Z',
  });
  const roundtrip = JSON.parse(JSON.stringify(exportado));
  const evReimportada = roundtrip.progreso.rondas[0].resoluciones[0].evaluaciones[0];
  assert.equal('pasoId' in evReimportada, false);
  assert.equal('metodoEvaluacion' in evReimportada, false);
  assert.equal('evaluadorId' in evReimportada, false);
  assert.deepEqual(validarEstructuraProgresoV3(roundtrip.progreso).errores, []);

  // Rechaza campos opcionales mal formados
  const corrupto = JSON.parse(JSON.stringify(evalHist.progreso));
  corrupto.rondas[0].resoluciones[0].evaluaciones[0].pasoId = '   ';
  corrupto.rondas[0].resoluciones[0].evaluaciones[0].metodoEvaluacion = 'ia_inventada';
  corrupto.rondas[0].resoluciones[0].evaluaciones[0].evaluadorId = '';
  const valCorrupto = validarEstructuraProgresoV3(corrupto);
  assert.ok(valCorrupto.errores.some((e) => e.includes('.pasoId')));
  assert.ok(valCorrupto.errores.some((e) => e.includes('.metodoEvaluacion')));
  assert.ok(valCorrupto.errores.some((e) => e.includes('.evaluadorId')));
});

test('16. Rechazo de categorías ajenas al descriptor', () => {
  assert.throws(() => {
    evaluadorAutoevaluacion.evaluar(
      { acierto: true, categoriaId: 'categoria_ajena' },
      { modo: 'autoevaluacion' },
      {
        modulo: MODULO_FICTICIO_COMUNICACION,
        actividadId: ACTIVIDAD_FICTICIA_NO_MATEMATICA.id,
        paso: ACTIVIDAD_FICTICIA_NO_MATEMATICA.pasos[0],
      }
    );
  });
  assert.throws(() => {
    evaluadorAutoevaluacion.evaluar(
      { acierto: true, categoriaId: 'signos' },
      { modo: 'autoevaluacion' },
      {
        modulo: MODULO_FICTICIO_COMUNICACION,
        actividadId: ACTIVIDAD_FICTICIA_NO_MATEMATICA.id,
        paso: ACTIVIDAD_FICTICIA_NO_MATEMATICA.pasos[0],
      }
    );
  });

  const progFic = crearProgresoV3Vacio({
    ahora: '2026-12-01T10:00:00.000Z',
    modulo: MODULO_FICTICIO_COMUNICACION,
  });
  const iniFic = iniciarResolucion(progFic, {
    ejercicioId: 'LEN-001',
    curso: 'nivel_uno',
    pasosEsperados: 1,
    modulo: MODULO_FICTICIO_COMUNICACION,
  });
  assert.throws(() => {
    registrarEvaluacionPaso(iniFic.progreso, {
      resolucionId: iniFic.resolucion.id,
      pasoOrden: 1,
      categoria: 'jerarquia',
      acierto: true,
      modulo: MODULO_FICTICIO_COMUNICACION,
    });
  });
});

test('17. Conservación de la compatibilidad de llamadas antiguas a StepPlayer', () => {
  const ej = banco[0];
  const html = renderToStaticMarkup(
    createElement(StepPlayer, {
      ejercicio: ej,
      onPrevEjercicio: () => {},
      onNextEjercicio: () => {},
      onEvaluar: () => {},
      hasPrevEjercicio: false,
      hasNextEjercicio: true,
    })
  );
  assert.ok(html.includes(ej.id));
  assert.ok(html.includes('Enunciado ('));
  assert.ok(html.includes('Trampa habitual:'));
});

test('18. Seguridad: bloque no soportado muestra aviso explícito y modos sin evaluador no exponen soluciones ni tienen evaluador falso', () => {
  const bloqueFuturo = { tipo: 'diagrama_futuro', contenido: 'x' } as unknown as BloqueContenido;
  const htmlBloque = renderToStaticMarkup(
    createElement(ContenidoBloques, {
      bloques: [bloqueFuturo],
      registro: RENDERIZADORES_POR_DEFECTO,
      contexto: { forzarTextoPlano: false },
    })
  );
  assert.ok(htmlBloque.includes('Contenido no compatible con este visor'));
  assert.ok(htmlBloque.includes('diagrama_futuro'));

  const modosNoImplementados: ModoEvaluacionActividad[] = [
    'numerica',
    'opcion_unica',
    'opcion_multiple',
    'texto_guiado',
    'expresion_simbolica',
  ];
  for (const modo of modosNoImplementados) {
    assert.equal(
      obtenerEvaluadorPorModo(EVALUADORES_POR_DEFECTO, modo),
      null,
      `El modo "${modo}" no debe tener evaluador registrado en P11-B`
    );
  }

  const codigoPlayer = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StepPlayer.tsx'),
    'utf8'
  );
  for (const prohibido of [
    'correctaId',
    'correctasIds',
    'valorExacto',
    'tolerancia',
    'referencia',
    'criterios',
    'modulo.id ===',
    'moduloActivo.id ===',
    'materiaId ===',
  ]) {
    assert.equal(
      codigoPlayer.includes(prohibido),
      false,
      `StepPlayer.tsx no debe contener "${prohibido}"`
    );
  }
});

console.log(`\nRESUMEN P11: ${aprobados}/${ejecutados} pruebas superadas.`);
