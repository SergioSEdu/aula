import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MODULO_OPERACIONES_COMBINADAS,
  construirClaveStorageModulo,
  obtenerIdsCategoriasModulo,
  obtenerIdsCursosModulo,
  type DescriptorModulo,
} from '../src/config/modulos';
import {
  CATEGORIAS_ERROR,
  CURSOS_IDS,
  type CategoriaErrorId,
  type CursoESO,
  type ProgresoLocalV3,
} from '../src/types/contract';
import {
  agregarRonda,
  calcularMatrizActualRonda,
  calcularMatrizDiagnosticoRonda,
  calcularMatrizYTotales,
  calcularMetricasRonda,
  calcularResumenRonda,
  compararRondas,
  crearMatrizVacia,
  crearProgresoV3Vacio,
  esCategoriaValida,
  esCursoValido,
  iniciarResolucion,
  migrarV2AV3,
  obtenerDetalleCeldaMapaCalor,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  registrarEvaluacionSinResolucion,
  validarEstructuraProgresoV3,
} from '../src/utils/progressStorage';
import { calcularRecomendacion, crearSesionVacia } from '../src/utils/heatmapStorage';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { RoundsPanel } from '../src/components/RoundsPanel';

const MODULO_ALFA: DescriptorModulo = {
  id: 'modulo-alfa-p10',
  materiaId: 'materia-alfa',
  claveStorage: construirClaveStorageModulo('materia-alfa', 'modulo-alfa-p10'),
  nombre: 'Módulo Ficticio Alfa',
  versionContratoProgreso: '3.0.0',
  cursos: [
    { id: 'nivel_a', nombre: 'Nivel A', corto: 'Niv. A', etapa: 'Ciclo 1' },
    { id: 'nivel_b', nombre: 'Nivel B', corto: 'Niv. B', etapa: 'Ciclo 1' },
  ],
  categorias: [
    {
      id: 'comprension',
      label: 'Comprensión lectora',
      corto: 'Compr.',
      descripcion: 'Interpretación de enunciados en Alfa.',
    },
    {
      id: 'expresion',
      label: 'Expresión escrita',
      corto: 'Expr.',
      descripcion: 'Redacción y claridad en Alfa.',
    },
  ],
  etiquetasPaso: [{ id: 'p1', orden: '1.º', label: 'Lectura inicial' }],
  admiteLegadoV2: false,
  esModuloHistoricoPorDefecto: false,
};

const MODULO_BETA: DescriptorModulo = {
  id: 'modulo-beta-p10',
  materiaId: 'materia-beta',
  claveStorage: construirClaveStorageModulo('materia-beta', 'modulo-beta-p10'),
  nombre: 'Módulo Ficticio Beta',
  versionContratoProgreso: '3.0.0',
  cursos: [
    { id: 'fase_1', nombre: 'Fase 1', corto: 'F1', etapa: 'Bloque B' },
    { id: 'fase_2', nombre: 'Fase 2', corto: 'F2', etapa: 'Bloque B' },
    { id: 'fase_3', nombre: 'Fase 3', corto: 'F3', etapa: 'Bloque B' },
  ],
  categorias: [
    { id: 'sintaxis', label: 'Sintaxis formal', corto: 'Sint.', descripcion: 'Estructura en Beta.' },
    { id: 'logica', label: 'Lógica deductiva', corto: 'Lóg.', descripcion: 'Razonamiento en Beta.' },
    { id: 'estilo', label: 'Estilo y orden', corto: 'Est.', descripcion: 'Presentación en Beta.' },
  ],
  etiquetasPaso: [{ id: 'e1', orden: '1.º', label: 'Planteamiento' }],
  admiteLegadoV2: false,
  esModuloHistoricoPorDefecto: false,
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

test('1. Validación correcta de cursos del módulo histórico', () => {
  assert.deepEqual(obtenerIdsCursosModulo(MODULO_OPERACIONES_COMBINADAS), [...CURSOS_IDS]);
  for (const curso of CURSOS_IDS) {
    assert.equal(esCursoValido(curso), true);
    assert.equal(esCursoValido(curso, MODULO_OPERACIONES_COMBINADAS), true);
  }
  assert.equal(esCursoValido('nivel_a'), false);
  assert.equal(esCursoValido('fase_1', MODULO_OPERACIONES_COMBINADAS), false);
});

test('2. Validación correcta de categorías del módulo histórico', () => {
  const expectedCats = CATEGORIAS_ERROR.map((c) => c.id);
  assert.deepEqual(obtenerIdsCategoriasModulo(MODULO_OPERACIONES_COMBINADAS), expectedCats);
  for (const cat of expectedCats) {
    assert.equal(esCategoriaValida(cat), true);
    assert.equal(esCategoriaValida(cat, MODULO_OPERACIONES_COMBINADAS), true);
  }
  assert.equal(esCategoriaValida('comprension'), false);
  assert.equal(esCategoriaValida('sintaxis', MODULO_OPERACIONES_COMBINADAS), false);
});

test('3. Validación de un segundo módulo ficticio con cursos diferentes', () => {
  assert.equal(esCursoValido('nivel_a', MODULO_ALFA), true);
  assert.equal(esCursoValido('nivel_b', MODULO_ALFA), true);
  assert.equal(esCursoValido('1eso', MODULO_ALFA), false);
  assert.equal(esCursoValido('fase_1', MODULO_ALFA), false);

  assert.equal(esCursoValido('fase_1', MODULO_BETA), true);
  assert.equal(esCursoValido('fase_3', MODULO_BETA), true);
  assert.equal(esCursoValido('nivel_a', MODULO_BETA), false);
  assert.equal(esCursoValido('2eso', MODULO_BETA), false);

  const matrizAlfa = crearMatrizVacia(MODULO_ALFA) as Record<string, Record<string, unknown>>;
  assert.deepEqual(Object.keys(matrizAlfa.comprension).sort(), ['nivel_a', 'nivel_b']);
});

test('4. Validación de un segundo módulo ficticio con categorías diferentes', () => {
  assert.equal(esCategoriaValida('comprension', MODULO_ALFA), true);
  assert.equal(esCategoriaValida('expresion', MODULO_ALFA), true);
  assert.equal(esCategoriaValida('jerarquia', MODULO_ALFA), false);
  assert.equal(esCategoriaValida('sintaxis', MODULO_ALFA), false);

  assert.equal(esCategoriaValida('sintaxis', MODULO_BETA), true);
  assert.equal(esCategoriaValida('logica', MODULO_BETA), true);
  assert.equal(esCategoriaValida('estilo', MODULO_BETA), true);
  assert.equal(esCategoriaValida('signos', MODULO_BETA), false);
  assert.equal(esCategoriaValida('comprension', MODULO_BETA), false);

  const matrizBeta = crearMatrizVacia(MODULO_BETA) as Record<string, Record<string, unknown>>;
  assert.deepEqual(Object.keys(matrizBeta).sort(), ['estilo', 'logica', 'sintaxis']);
});

test('5. Rechazo de cursos ajenos al descriptor en operaciones de registro, validación y detalle', () => {
  const progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });

  assert.throws(
    () =>
      iniciarResolucion(progAlfa, {
        ejercicioId: 'alfa-ej-1',
        curso: '1eso',
        pasosEsperados: 1,
        modulo: MODULO_ALFA,
      }),
    /no está permitido/
  );

  assert.throws(
    () =>
      registrarEvaluacionSinResolucion(
        progAlfa,
        {
          ejercicioId: 'alfa-ej-2',
          curso: 'fase_1' as CursoESO,
          pasoOrden: 1,
          categoria: 'comprension' as CategoriaErrorId,
          acierto: true,
        },
        { modulo: MODULO_ALFA }
      ),
    /no está permitido/
  );

  assert.throws(
    () =>
      obtenerDetalleCeldaMapaCalor(progAlfa, '1eso', 'comprension', undefined, {
        modulo: MODULO_ALFA,
      }),
    /no está permitido/
  );

  const invalidoCurso = structuredClone(progAlfa);
  invalidoCurso.rondas[0].resoluciones.push({
    id: 'res-bad-curso',
    ejercicioId: 'alfa-bad',
    curso: '2eso' as CursoESO,
    rondaId: invalidoCurso.ronda_activa_id,
    iniciada_en: '2026-06-01T10:01:00.000Z',
    pasos_esperados: 1,
    evaluaciones: [],
  });
  const resVal = validarEstructuraProgresoV3(invalidoCurso, { modulo: MODULO_ALFA });
  assert.ok(resVal.errores.length > 0);
});

test('6. Rechazo de categorías ajenas al descriptor en operaciones de registro, validación y detalle', () => {
  let progAlfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const ini = iniciarResolucion(progAlfa, {
    ejercicioId: 'alfa-ej-1',
    curso: 'nivel_a',
    pasosEsperados: 2,
    id: 'res-alfa-1',
    iniciada_en: '2026-06-01T10:01:00.000Z',
    modulo: MODULO_ALFA,
  });
  progAlfa = ini.progreso;

  assert.throws(
    () =>
      registrarEvaluacionPaso(progAlfa, {
        resolucionId: 'res-alfa-1',
        pasoOrden: 1,
        categoria: 'jerarquia',
        acierto: true,
        timestamp: '2026-06-01T10:02:00.000Z',
        modulo: MODULO_ALFA,
      }),
    /no está permitida/
  );

  assert.throws(
    () =>
      registrarEvaluacionSinResolucion(
        progAlfa,
        {
          ejercicioId: 'alfa-ej-2',
          curso: 'nivel_a' as CursoESO,
          pasoOrden: 1,
          categoria: 'signos' as CategoriaErrorId,
          acierto: false,
        },
        { modulo: MODULO_ALFA }
      ),
    /no está permitida/
  );

  assert.throws(
    () =>
      obtenerDetalleCeldaMapaCalor(progAlfa, 'nivel_a', 'jerarquia', undefined, {
        modulo: MODULO_ALFA,
      }),
    /no está permitida/
  );

  const invalidaCat = structuredClone(progAlfa);
  invalidaCat.rondas[0].resoluciones[0].evaluaciones.push({
    id: 'ev-bad-cat',
    resolucionId: 'res-alfa-1',
    ejercicioId: 'alfa-ej-1',
    curso: 'nivel_a' as CursoESO,
    pasoOrden: 1,
    categoria: 'potencias' as CategoriaErrorId,
    acierto: false,
    timestamp: '2026-06-01T10:03:00.000Z',
    rondaId: invalidaCat.ronda_activa_id,
  });
  const resVal = validarEstructuraProgresoV3(invalidaCat, { modulo: MODULO_ALFA });
  assert.ok(resVal.errores.length > 0);
});

test('7. Agregación independiente de progreso entre dos módulos distintos', () => {
  let alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const rA = iniciarResolucion(alfa, {
    ejercicioId: 'alfa-1',
    curso: 'nivel_a',
    pasosEsperados: 2,
    id: 'res-a1',
    iniciada_en: '2026-06-01T10:01:00.000Z',
    modulo: MODULO_ALFA,
  });
  alfa = registrarEvaluacionPaso(rA.progreso, {
    resolucionId: 'res-a1',
    pasoOrden: 1,
    categoria: 'comprension',
    acierto: true,
    timestamp: '2026-06-01T10:02:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;
  alfa = registrarEvaluacionPaso(alfa, {
    resolucionId: 'res-a1',
    pasoOrden: 2,
    categoria: 'expresion',
    acierto: false,
    timestamp: '2026-06-01T10:03:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;

  let beta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-06-01T10:00:00.000Z' });
  const rB = iniciarResolucion(beta, {
    ejercicioId: 'beta-1',
    curso: 'fase_2',
    pasosEsperados: 1,
    id: 'res-b1',
    iniciada_en: '2026-06-01T10:01:00.000Z',
    modulo: MODULO_BETA,
  });
  beta = registrarEvaluacionPaso(rB.progreso, {
    resolucionId: 'res-b1',
    pasoOrden: 1,
    categoria: 'sintaxis',
    acierto: true,
    timestamp: '2026-06-01T10:02:00.000Z',
    modulo: MODULO_BETA,
  }).progreso;

  const totAlfa = calcularMatrizYTotales(alfa, { modulo: MODULO_ALFA });
  const totBeta = calcularMatrizYTotales(beta, { modulo: MODULO_BETA });

  assert.equal(totAlfa.total_respuestas, 2);
  assert.equal(totAlfa.total_aciertos, 1);
  assert.deepEqual(Object.keys(totAlfa.matriz).sort(), ['comprension', 'expresion']);
  assert.equal((totAlfa.matriz as Record<string, Record<string, { aciertos: number; fallos: number }>>).comprension.nivel_a.aciertos, 1);
  assert.equal((totAlfa.matriz as Record<string, Record<string, { aciertos: number; fallos: number }>>).expresion.nivel_a.fallos, 1);

  assert.equal(totBeta.total_respuestas, 1);
  assert.equal(totBeta.total_aciertos, 1);
  assert.deepEqual(Object.keys(totBeta.matriz).sort(), ['estilo', 'logica', 'sintaxis']);
  assert.equal((totBeta.matriz as Record<string, Record<string, { aciertos: number; fallos: number }>>).sintaxis.fase_2.aciertos, 1);

  const actAlfa = calcularMatrizActualRonda(alfa, undefined, { modulo: MODULO_ALFA });
  assert.equal(actAlfa.total_pasos, 2);
  assert.equal(actAlfa.total_aciertos, 1);
  assert.equal(actAlfa.porcentaje, 50);

  // Prohibir pasar un módulo equivocado al agregar.
  assert.throws(() => calcularMatrizYTotales(alfa, { modulo: MODULO_BETA }));
});

test('8. Separación de rondas e historiales entre módulos y propagación de moduloId', () => {
  let alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const r1Id = alfa.ronda_activa_id;
  const añadida = agregarRonda(alfa, 'Segunda etapa Alfa', {
    id: 'r-alfa-2',
    creada_en: '2026-06-02T10:00:00.000Z',
    activar: true,
  });
  alfa = añadida.progreso;
  assert.equal(añadida.ronda.moduloId, MODULO_ALFA.id);
  assert.equal(añadida.ronda.materia, MODULO_ALFA.materiaId);

  const resumen1 = calcularResumenRonda(alfa, r1Id, { modulo: MODULO_ALFA });
  const metricas2 = calcularMetricasRonda(alfa, 'r-alfa-2', { modulo: MODULO_ALFA });
  assert.ok(resumen1);
  assert.ok(metricas2);
  assert.deepEqual(Object.keys(metricas2.por_categoria_actual).sort(), ['comprension', 'expresion']);
  assert.deepEqual(Object.keys(metricas2.por_categoria_historial).sort(), ['comprension', 'expresion']);

  // En módulo equivocado, devolver null.
  assert.equal(calcularResumenRonda(alfa, r1Id, { modulo: MODULO_BETA }), null);
  assert.equal(calcularMetricasRonda(alfa, 'r-alfa-2', { modulo: MODULO_BETA }), null);

  // Validación estructural del progreso de Alfa pasa sin errores.
  assert.equal(validarEstructuraProgresoV3(alfa, { modulo: MODULO_ALFA }).errores.length, 0);
  // Sin modulo explícito, moduloId no registrado en el registro global se rechaza.
  assert.ok(validarEstructuraProgresoV3(alfa).errores.length > 0);
});

test('9. Rechazo de comparaciones de rondas entre módulos distintos', () => {
  let alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const rA1 = alfa.ronda_activa_id;
  alfa = agregarRonda(alfa, 'Ronda A2', {
    id: 'r-alfa-2',
    creada_en: '2026-06-02T10:00:00.000Z',
    activar: true,
  }).progreso;

  const compOk = compararRondas(alfa, rA1, 'r-alfa-2', { modulo: MODULO_ALFA });
  assert.ok(compOk);
  assert.deepEqual(
    compOk.por_categoria_actual.map((f) => f.categoria).sort(),
    ['comprension', 'expresion']
  );

  // Rechazar si el descriptor no coincide.
  assert.equal(compararRondas(alfa, rA1, 'r-alfa-2', { modulo: MODULO_BETA }), null);
  assert.equal(
    compararRondas(alfa, rA1, 'r-alfa-2', { modulo: MODULO_OPERACIONES_COMBINADAS }),
    null
  );

  // Rechazar si una ronda fue contaminada con moduloId de otro módulo.
  const mezclado: ProgresoLocalV3 = structuredClone(alfa);
  mezclado.rondas[1].moduloId = MODULO_BETA.id;
  assert.equal(compararRondas(mezclado, rA1, 'r-alfa-2', { modulo: MODULO_ALFA }), null);
});

test('10. Agregación correcta del mapa de calor y render de paneles por descriptor', () => {
  let beta = crearProgresoV3Vacio({ modulo: MODULO_BETA, ahora: '2026-06-01T10:00:00.000Z' });
  const ini = iniciarResolucion(beta, {
    ejercicioId: 'beta-ej-1',
    curso: 'fase_3',
    pasosEsperados: 1,
    id: 'res-b-diag',
    iniciada_en: '2026-06-01T10:01:00.000Z',
    modulo: MODULO_BETA,
  });
  beta = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: 'res-b-diag',
    pasoOrden: 1,
    categoria: 'logica',
    acierto: false,
    timestamp: '2026-06-01T10:02:00.000Z',
    modulo: MODULO_BETA,
  }).progreso;

  const matrizDiag = calcularMatrizDiagnosticoRonda(beta, undefined, { modulo: MODULO_BETA }) as Record<
    string,
    Record<string, { correctos: number; incorrectos: number }>
  >;
  assert.deepEqual(Object.keys(matrizDiag).sort(), ['estilo', 'logica', 'sintaxis']);
  assert.deepEqual(Object.keys(matrizDiag.logica).sort(), ['fase_1', 'fase_2', 'fase_3']);
  assert.equal(matrizDiag.logica.fase_3.incorrectos, 1);

  const detalle = obtenerDetalleCeldaMapaCalor(beta, 'fase_3', 'logica', undefined, {
    modulo: MODULO_BETA,
  });
  assert.equal(detalle.incorrectos.length, 1);
  assert.equal(detalle.incorrectos[0].ejercicioId, 'beta-ej-1');

  const sesionBeta = proyectarASesionV2(beta, { modulo: MODULO_BETA });
  const recBeta = calcularRecomendacion(sesionBeta, { modoActual: true, modulo: MODULO_BETA });
  assert.equal(recBeta.curso, 'fase_3');
  assert.equal(recBeta.cursoNombre, 'Fase 3');
  assert.equal(recBeta.categoria, 'logica');
  assert.equal(recBeta.categoriaNombre, 'Lógica deductiva');

  // Recomendación sin datos en módulo ficticio no filtra valores de Operaciones combinadas.
  const sesionVaciaBeta = crearSesionVacia(MODULO_BETA);
  const recVaciaBeta = calcularRecomendacion(sesionVaciaBeta, {
    modoActual: true,
    modulo: MODULO_BETA,
  });
  assert.equal(recVaciaBeta.curso, 'fase_1');
  assert.equal(recVaciaBeta.categoria, 'sintaxis');
  assert.ok(!recVaciaBeta.motivo.includes('6.º→1.º'));
  assert.ok(!recVaciaBeta.motivo.includes('trampa'));

  // Verificación SSR de HeatmapPanel y RoundsPanel con descriptor ficticio.
  const htmlHeatmapBeta = renderToStaticMarkup(
    createElement(HeatmapPanel, {
      sesion: sesionBeta,
      progresoV3: beta,
      modulo: MODULO_BETA,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
    })
  );
  assert.ok(htmlHeatmapBeta.includes('Sintaxis formal'));
  assert.ok(htmlHeatmapBeta.includes('Lógica deductiva'));
  assert.ok(htmlHeatmapBeta.includes('Estilo y orden'));
  assert.ok(htmlHeatmapBeta.includes('Fase 3'));
  assert.ok(!htmlHeatmapBeta.includes('Jerarquía de operaciones'));
  assert.ok(!htmlHeatmapBeta.includes('1.º ESO'));

  const htmlRoundsBeta = renderToStaticMarkup(
    createElement(RoundsPanel, {
      progreso: beta,
      modulo: MODULO_BETA,
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
    })
  );
  assert.ok(htmlRoundsBeta.includes('Evolución entre rondas'));
  assert.ok(!htmlRoundsBeta.includes('Jerarquía de operaciones'));
});

test('11. Conservación de la compatibilidad con registros históricos sin moduloId', () => {
  const op = crearProgresoV3Vacio({ ahora: '2026-06-01T08:00:00.000Z' });
  assert.equal(op.moduloId, undefined);
  assert.equal(op.rondas[0].moduloId, undefined);

  const ini = iniciarResolucion(op, {
    ejercicioId: '1eso-hist-1',
    curso: '1eso',
    pasosEsperados: 1,
    id: 'res-hist-1',
    iniciada_en: '2026-06-01T08:01:00.000Z',
  });
  const conEval = registrarEvaluacionPaso(ini.progreso, {
    resolucionId: 'res-hist-1',
    pasoOrden: 1,
    categoria: 'jerarquia',
    acierto: true,
    timestamp: '2026-06-01T08:02:00.000Z',
  }).progreso;

  assert.equal(validarEstructuraProgresoV3(conEval).errores.length, 0);
  const tot = calcularMatrizYTotales(conEval);
  assert.equal(tot.total_respuestas, 1);
  assert.equal(tot.total_aciertos, 1);
});

test('12. Conservación de resultados y correcciones de P3.4 y P7.1 en módulo parametrizado', () => {
  let alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const rId = alfa.ronda_activa_id;

  // Resolución vacía (sin evaluaciones) no debe contar.
  alfa = iniciarResolucion(alfa, {
    ejercicioId: 'alfa-vacia',
    curso: 'nivel_b',
    pasosEsperados: 2,
    id: 'res-vacia',
    iniciada_en: '2026-06-01T10:01:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;

  // Fallo inicial seguido de corrección en el mismo paso.
  alfa = iniciarResolucion(alfa, {
    ejercicioId: 'alfa-corregido',
    curso: 'nivel_a',
    pasosEsperados: 1,
    id: 'res-corr',
    iniciada_en: '2026-06-01T10:02:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;
  alfa = registrarEvaluacionPaso(alfa, {
    resolucionId: 'res-corr',
    pasoOrden: 1,
    categoria: 'comprension',
    acierto: false,
    timestamp: '2026-06-01T10:03:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;
  alfa = registrarEvaluacionPaso(alfa, {
    resolucionId: 'res-corr',
    pasoOrden: 1,
    categoria: 'comprension',
    acierto: true,
    timestamp: '2026-06-01T10:04:00.000Z',
    modulo: MODULO_ALFA,
  }).progreso;

  const metricas = calcularMetricasRonda(alfa, rId, { modulo: MODULO_ALFA });
  assert.ok(metricas);
  assert.equal(metricas.ejercicios_iniciados, 1); // resolución vacía ignorada
  assert.equal(metricas.ejercicios_correctos, 1);
  assert.equal(metricas.ejercicios_incorrectos, 0);
  assert.equal(metricas.correcciones_pasos, 1);
  assert.equal((metricas.correcciones_por_categoria as unknown as Record<string, number>).comprension, 1);
  assert.equal(metricas.porcentaje_actual_pasos, 100);
  assert.equal(metricas.porcentaje_historico_pasos, 50);

  const actual = calcularMatrizActualRonda(alfa, rId, { modulo: MODULO_ALFA });
  assert.equal(actual.total_pasos, 1);
  assert.equal(actual.total_aciertos, 1);
  assert.equal(actual.total_fallos, 0);

  const sesionActual = {
    ...crearSesionVacia(MODULO_ALFA),
    total_respuestas: actual.total_pasos,
    total_aciertos: actual.total_aciertos,
    matriz: actual.matriz,
  };
  const rec = calcularRecomendacion(sesionActual, { modoActual: true, modulo: MODULO_ALFA });
  assert.ok(rec.motivo.includes('Sin fallos pendientes'));

  const detalle = obtenerDetalleCeldaMapaCalor(alfa, 'nivel_a', 'comprension', rId, {
    modulo: MODULO_ALFA,
  });
  assert.equal(detalle.correctos.length, 1);
  assert.equal(detalle.correctos[0].tuvoFalloCorregido, true);
  assert.equal(detalle.incorrectos.length, 0);
});

test('13. Ausencia de contaminación entre módulos al validar matrices con claves extra', () => {
  const alfa = crearProgresoV3Vacio({ modulo: MODULO_ALFA, ahora: '2026-06-01T10:00:00.000Z' });
  const contaminado = structuredClone(alfa);
  contaminado.rondas[0].legado_v2_agregado = {
    etiqueta: 'Prueba contaminación',
    origen_version: '2.0.0',
    migrado_en: '2026-06-01T10:00:00.000Z',
    matriz: {
      ...(crearMatrizVacia(MODULO_ALFA) as Record<string, Record<string, { aciertos: number; fallos: number }>>),
      jerarquia: { '1eso': { aciertos: 1, fallos: 0 } },
    } as ProgresoLocalV3['rondas'][0]['legado_v2_agregado'] extends infer T
      ? T extends { matriz: infer M }
        ? M
        : never
      : never,
    total_respuestas: 1,
    total_aciertos: 1,
    registros_migrados_con_detalle: 0,
    total_respuestas_sin_detalle: 1,
  };
  const validacion = validarEstructuraProgresoV3(contaminado, { modulo: MODULO_ALFA });
  assert.ok(validacion.errores.length > 0);
  // Además, legado_v2_agregado no se suma en módulos no históricos.
  const totAlfa = calcularMatrizYTotales(contaminado, { modulo: MODULO_ALFA });
  assert.equal(totAlfa.total_respuestas, 0);
});

test('14. Conservación del comportamiento actual de Operaciones combinadas y legado v2', () => {
  const matrizV2 = crearMatrizVacia();
  matrizV2.jerarquia['1eso'].aciertos = 3;
  matrizV2.jerarquia['1eso'].fallos = 1;

  const mig = migrarV2AV3({
    version: '2.0.0',
    actualizado_en: '2026-06-01T09:00:00.000Z',
    total_respuestas: 4,
    total_aciertos: 3,
    matriz: matrizV2,
    ultimos_registros: [],
  });
  assert.equal(mig.ok, true);
  assert.ok(mig.progreso);

  const totOp = calcularMatrizYTotales(mig.progreso);
  assert.equal(totOp.total_respuestas, 4);
  assert.equal(totOp.total_aciertos, 3);

  const detalleOp = obtenerDetalleCeldaMapaCalor(mig.progreso, '1eso', 'jerarquia');
  assert.ok(detalleOp.legado_agregado);
  assert.equal(detalleOp.legado_agregado.aciertos, 3);
  assert.equal(detalleOp.legado_agregado.fallos, 1);

  const sesionVaciaOp = crearSesionVacia();
  const recVaciaOp = calcularRecomendacion(sesionVaciaOp, { modoActual: true });
  assert.equal(recVaciaOp.curso, '1eso');
  assert.equal(recVaciaOp.cursoNombre, '1.º ESO');
  assert.equal(recVaciaOp.categoria, 'jerarquia');
  assert.equal(recVaciaOp.categoriaNombre, 'Jerarquía de operaciones');
  assert.ok(recVaciaOp.motivo.includes('6.º→1.º'));

  const htmlOp = renderToStaticMarkup(
    createElement(HeatmapPanel, {
      sesion: sesionVaciaOp,
      progresoV3: mig.progreso,
      onResetSesion: () => {},
      onIrACurso: () => {},
      onCrearRonda: () => {},
      onSeleccionarRonda: () => {},
    })
  );
  assert.ok(htmlOp.includes('Jerarquía de operaciones'));
  assert.ok(htmlOp.includes('1.º ESO'));
});

console.log(`\nP10 RESULTADO: ${aprobados}/${ejecutados} pruebas superadas.`);
