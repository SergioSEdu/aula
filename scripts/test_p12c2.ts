import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMAS_ORIGINALES_POR_EJERCICIO,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import {
  MODULO_OPERACIONES_COMBINADAS,
  type DescriptorModulo,
} from '../src/config/modulos';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import {
  crearControladorProgresoModulo,
  useProgresoModulo,
  type EstadoProgresoModulo,
  type OpcionesProgresoModulo,
  type ResultadoUseProgresoModulo,
} from '../src/hooks/useProgresoModulo';
import { DEFINICION_OPERACIONES_COMBINADAS } from '../src/modulos/operacionesCombinadas';
import type { ProgresoLocalV3 } from '../src/types/contract';
import {
  RONDA_INICIAL_ID,
  calcularFirmaIdsBanco,
  crearProgresoV3Vacio,
  obtenerEvaluacionesClasificadasResolucion,
  type StorageAdapter,
} from '../src/utils/progressStorage';

function crearStorageMemoria(inicial: Record<string, string> = {}): StorageAdapter & {
  datos: Map<string, string>;
} {
  const datos = new Map<string, string>(Object.entries(inicial));
  return {
    datos,
    getItem: (key) => datos.get(key) ?? null,
    setItem: (key, value) => {
      datos.set(key, value);
    },
    removeItem: (key) => {
      datos.delete(key);
    },
  };
}

const MODULO_A: DescriptorModulo = {
  id: 'modulo-a-p12c2',
  materiaId: 'mat-p12c2',
  nombre: 'Módulo A (P12-C.2)',
  claveStorage: 'aula_progreso_v3:mat-p12c2:modulo-a-p12c2',
  versionContratoProgreso: '3.0.0',
  esModuloHistoricoPorDefecto: false,
  admiteLegadoV2: false,
  cursos: [
    { id: 'nivel-a1', nombre: 'Nivel A1', corto: 'A1', etapa: 'Prueba' },
    { id: 'nivel-a2', nombre: 'Nivel A2', corto: 'A2', etapa: 'Prueba' },
  ],
  categorias: [
    { id: 'cat-a1', label: 'Cat A1', corto: 'A1', descripcion: 'Categoría A1' },
  ],
  etiquetasPaso: [{ id: 'p-a1', orden: '1', label: 'Paso A1' }],
};

const MODULO_B: DescriptorModulo = {
  id: 'modulo-b-p12c2',
  materiaId: 'mat-p12c2',
  nombre: 'Módulo B (P12-C.2)',
  claveStorage: 'aula_progreso_v3:mat-p12c2:modulo-b-p12c2',
  versionContratoProgreso: '3.0.0',
  esModuloHistoricoPorDefecto: false,
  admiteLegadoV2: false,
  cursos: [
    { id: 'nivel-b1', nombre: 'Nivel B1', corto: 'B1', etapa: 'Prueba' },
  ],
  categorias: [
    { id: 'cat-b1', label: 'Cat B1', corto: 'B1', descripcion: 'Categoría B1' },
  ],
  etiquetasPaso: [{ id: 'p-b1', orden: '1', label: 'Paso B1' }],
};

function depsIguales(a?: readonly unknown[], b?: readonly unknown[]): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

interface EffectSlot {
  create: () => void | (() => void);
  deps?: readonly unknown[];
  cleanup?: void | (() => void);
  dirty: boolean;
}

/**
 * Arnés determinista mínimo para ejecutar `useProgresoModulo` con el dispatcher
 * interno de React 19 sin añadir dependencias externas. Permite inspeccionar
 * el resultado del render *antes* de ejecutar `useEffect` (frame transitorio),
 * confirmar efectos, simular limpieza/remontaje de StrictMode y desmontar.
 */
function montarHook<P, R>(hookFn: (props: P) => R, propsIniciales: P) {
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

  const estados: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const memos: Array<{ value: unknown; deps?: readonly unknown[] }> = [];
  const efectos: EffectSlot[] = [];
  let cursorEstado = 0;
  let cursorRef = 0;
  let cursorMemo = 0;
  let cursorEfecto = 0;
  let hayActualizacionPendiente = false;
  let propsActuales = propsIniciales;
  let resultadoActual!: R;
  let desmontado = false;

  const dispatcher = {
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = cursorEstado++;
      if (!(idx in estados)) {
        estados[idx] = typeof init === 'function' ? (init as () => T)() : init;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = estados[idx] as T;
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        if (!Object.is(prev, resolved)) {
          estados[idx] = resolved;
          hayActualizacionPendiente = true;
        }
      };
      return [estados[idx] as T, setState];
    },
    useRef<T>(init: T): { current: T } {
      const idx = cursorRef++;
      if (!(idx in refs)) {
        refs[idx] = { current: init };
      }
      return refs[idx] as { current: T };
    },
    useMemo<T>(factory: () => T, deps?: readonly unknown[]): T {
      const idx = cursorMemo++;
      const prev = memos[idx];
      if (prev && deps && prev.deps && depsIguales(prev.deps, deps)) {
        return prev.value as T;
      }
      const value = factory();
      memos[idx] = { value, deps };
      return value;
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T, deps?: readonly unknown[]): T {
      const idx = cursorMemo++;
      const prev = memos[idx];
      if (prev && deps && prev.deps && depsIguales(prev.deps, deps)) {
        return prev.value as T;
      }
      memos[idx] = { value: fn, deps };
      return fn;
    },
    useEffect(create: () => void | (() => void), deps?: readonly unknown[]) {
      const idx = cursorEfecto++;
      const prev = efectos[idx];
      if (!prev) {
        efectos[idx] = { create, deps, dirty: true };
      } else if (!deps || !prev.deps || !depsIguales(prev.deps, deps)) {
        prev.create = create;
        prev.deps = deps;
        prev.dirty = true;
      }
    },
  };

  function renderSinEfectos(props: P): R {
    propsActuales = props;
    cursorEstado = 0;
    cursorRef = 0;
    cursorMemo = 0;
    cursorEfecto = 0;
    hayActualizacionPendiente = false;
    const anterior = internals.H;
    internals.H = dispatcher;
    try {
      resultadoActual = hookFn(propsActuales);
    } finally {
      internals.H = anterior;
    }
    return resultadoActual;
  }

  function flushEfectos(): void {
    if (desmontado) return;
    let rondas = 0;
    do {
      hayActualizacionPendiente = false;
      for (const slot of efectos) {
        if (slot.dirty) {
          slot.dirty = false;
          if (typeof slot.cleanup === 'function') {
            slot.cleanup();
            slot.cleanup = undefined;
          }
          slot.cleanup = slot.create();
        }
      }
      if (hayActualizacionPendiente) {
        renderSinEfectos(propsActuales);
      }
      rondas += 1;
      assert.ok(rondas < 10, 'Posible bucle infinito de efectos en useProgresoModulo');
    } while (hayActualizacionPendiente);
  }

  function rerender(props: P): { inmediato: R; trasEfectos: R } {
    const inmediato = renderSinEfectos(props);
    flushEfectos();
    return { inmediato, trasEfectos: resultadoActual };
  }

  function simularStrictModeRemount(): R {
    for (const slot of efectos) {
      if (typeof slot.cleanup === 'function') {
        slot.cleanup();
        slot.cleanup = undefined;
      }
      slot.dirty = true;
    }
    flushEfectos();
    return resultadoActual;
  }

  function unmount(): void {
    if (desmontado) return;
    desmontado = true;
    for (const slot of efectos) {
      if (typeof slot.cleanup === 'function') {
        slot.cleanup();
        slot.cleanup = undefined;
      }
    }
  }

  function flushRendersPendientes(): R {
    let rondas = 0;
    while (hayActualizacionPendiente && !desmontado) {
      renderSinEfectos(propsActuales);
      flushEfectos();
      rondas += 1;
      assert.ok(rondas < 10, 'Posible bucle de renders');
    }
    return resultadoActual;
  }

  renderSinEfectos(propsIniciales);
  flushEfectos();

  return {
    obtenerActual: () => resultadoActual,
    rerender,
    renderSinEfectos,
    flushEfectos,
    flushRendersPendientes,
    simularStrictModeRemount,
    unmount,
  };
}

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
    console.error(err);
    process.exitCode = 1;
  }
}

const bancoCompleto = obtenerBancoCompleto();
const p6002 = bancoCompleto.find((e) => e.id === 'P6-002')!;
const firmaBanco = calcularFirmaContenidoBancoOperaciones(bancoCompleto);

test('1-4. Controlador A reemplazado por B: callbacks y acciones obsoletas de A no alteran B', () => {
  const storage = crearStorageMemoria();
  const emisionesA: EstadoProgresoModulo[] = [];
  const emisionesB: EstadoProgresoModulo[] = [];

  const ctrlA = crearControladorProgresoModulo(
    { modulo: MODULO_A, adapter: storage, ahora: '2026-12-25T10:00:00.000Z' },
    (est) => emisionesA.push(est)
  );
  assert.equal(ctrlA.estaVigente(), true);
  assert.equal(ctrlA.crearRonda('Ronda A1').ok, true);
  assert.equal(emisionesA.length, 1);

  const crearRondaObsoletaA = ctrlA.crearRonda;
  const evaluarObsoletaA = ctrlA.evaluarPasoActividad;
  const reiniciarObsoletoA = ctrlA.reiniciarProgreso;
  const recargarObsoletoA = ctrlA.recargar;
  const importarObsoletoA = ctrlA.importarJSON;

  // Sustituir A por B e invalidar A.
  ctrlA.invalidar();
  assert.equal(ctrlA.estaVigente(), false);

  const ctrlB = crearControladorProgresoModulo(
    { modulo: MODULO_B, adapter: storage, ahora: '2026-12-25T10:05:00.000Z' },
    (est) => emisionesB.push(est)
  );
  assert.equal(ctrlB.estaVigente(), true);
  assert.equal(ctrlB.crearRonda('Ronda B1').ok, true);
  const snapshotStorageA = storage.datos.get(MODULO_A.claveStorage);
  const snapshotStorageB = storage.datos.get(MODULO_B.claveStorage);
  const snapshotEstadoB = ctrlB.obtenerEstado();
  const emisionesBPrevias = emisionesB.length;

  // Invocar callbacks/acciones retenidos de A después del reemplazo.
  assert.equal(crearRondaObsoletaA('Intrusión A').ok, false);
  assert.equal(
    evaluarObsoletaA({
      ejercicioId: 'A-999',
      curso: 'nivel-a1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-a1',
      acierto: true,
    }).ok,
    false
  );
  assert.equal(reiniciarObsoletoA().ok, false);
  assert.equal(importarObsoletoA('{}', { modo: 'sustituir', autorizado: true }).ok, false);
  recargarObsoletoA();

  assert.equal(emisionesA.length, 1, 'A invalidado no debe emitir más cambios');
  assert.equal(emisionesB.length, emisionesBPrevias, 'A no debe emitir sobre B');
  assert.equal(ctrlB.obtenerEstado(), snapshotEstadoB, 'El estado de B no debe cambiar');
  assert.equal(storage.datos.get(MODULO_A.claveStorage), snapshotStorageA, 'A invalidado no debe escribir storage');
  assert.equal(storage.datos.get(MODULO_B.claveStorage), snapshotStorageB, 'A no debe tocar storage de B');
});

test('5. Cambio de módulo en useProgresoModulo sin frame transitorio con datos residuales de A', () => {
  const storage = crearStorageMemoria();
  const m = montarHook((opts: OpcionesProgresoModulo) => useProgresoModulo(opts), {
    modulo: MODULO_A,
    adapter: storage,
    ahora: '2026-12-25T10:10:00.000Z',
  });

  assert.equal(m.obtenerActual().modulo?.id, MODULO_A.id);
  const resEvA = m.obtenerActual().evaluarPasoActividad({
    ejercicioId: 'A-001',
    curso: 'nivel-a1',
    pasosEsperados: 1,
    pasoOrden: 1,
    categoria: 'cat-a1',
    acierto: true,
    timestamp: '2026-12-25T10:11:00.000Z',
  });
  assert.equal(resEvA.ok, true);
  m.flushRendersPendientes();
  assert.equal(m.obtenerActual().sesion.total_respuestas, 1);

  const crearRondaDeA = m.obtenerActual().crearRonda;

  // Cambiar de A -> B y comprobar el PRIMER render (antes de useEffect).
  const { inmediato, trasEfectos } = m.rerender({
    modulo: MODULO_B,
    adapter: storage,
    ahora: '2026-12-25T10:12:00.000Z',
  });

  assert.equal(inmediato.modulo?.id, MODULO_B.id, 'El primer render de B no debe mostrar módulo A');
  assert.equal(inmediato.progresoV3?.moduloId, MODULO_B.id, 'El progreso visible debe ser de B desde el primer frame');
  assert.equal(inmediato.sesion.total_respuestas, 0, 'No debe haber métricas residuales de A en el primer frame de B');
  assert.equal(
    inmediato.progresoV3?.rondas.some((r) => r.resoluciones.some((res) => res.ejercicioId === 'A-001')),
    false,
    'No deben aparecer resoluciones de A en B'
  );

  assert.equal(trasEfectos.modulo?.id, MODULO_B.id);
  assert.equal(trasEfectos.sesion.total_respuestas, 0);

  // Confirmar que la acción retenida de A está neutralizada y no afecta a B.
  assert.equal(crearRondaDeA('Intrusión tras cambio').ok, false);
  m.flushRendersPendientes();
  assert.equal(m.obtenerActual().modulo?.id, MODULO_B.id);
  assert.equal(m.obtenerActual().progresoV3?.rondas.length, 1);

  // Evaluar en B y verificar que el storage de A permanece intacto.
  assert.equal(
    m.obtenerActual().evaluarPasoActividad({
      ejercicioId: 'B-001',
      curso: 'nivel-b1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-b1',
      acierto: false,
      timestamp: '2026-12-25T10:13:00.000Z',
    }).ok,
    true
  );
  m.flushRendersPendientes();
  assert.equal(m.obtenerActual().sesion.total_respuestas, 1);
  assert.equal(m.obtenerActual().sesion.total_aciertos, 0);
  const rawA = JSON.parse(storage.datos.get(MODULO_A.claveStorage)!) as ProgresoLocalV3;
  assert.equal(rawA.rondas[0].resoluciones[0].ejercicioId, 'A-001');
  m.unmount();
});

test('6. Limpieza e invalidación al desmontar y seguridad ante remontaje simulado de StrictMode', () => {
  const storage = crearStorageMemoria();
  const m = montarHook((opts: OpcionesProgresoModulo) => useProgresoModulo(opts), {
    modulo: MODULO_A,
    adapter: storage,
    ahora: '2026-12-25T10:20:00.000Z',
  });

  const crearAntesStrict = m.obtenerActual().crearRonda;

  // StrictMode: cleanup invalida la instancia anterior y remount crea una instancia viva nueva.
  const trasStrict = m.simularStrictModeRemount();
  assert.equal(trasStrict.moduloDisponible, true);
  assert.equal(trasStrict.modulo?.id, MODULO_A.id);
  assert.equal(crearAntesStrict('Sobre instancia invalidada por StrictMode').ok, false);
  assert.equal(trasStrict.crearRonda('Ronda tras remount').ok, true);
  m.flushRendersPendientes();
  assert.equal(m.obtenerActual().progresoV3?.rondas.length, 2);

  // Desmontaje real: toda acción retenida queda bloqueada.
  const crearAntesUnmount = m.obtenerActual().crearRonda;
  const recargarAntesUnmount = m.obtenerActual().recargar;
  const rawAntesUnmount = storage.datos.get(MODULO_A.claveStorage);
  m.unmount();

  assert.equal(crearAntesUnmount('Tras desmontaje').ok, false);
  recargarAntesUnmount();
  assert.equal(storage.datos.get(MODULO_A.claveStorage), rawAntesUnmount);
});

test('7. recargar() utiliza adapter, ahora, banco_ref e idsBanco actualizados sin recrear el controlador', () => {
  const storage1 = crearStorageMemoria();
  const storage2 = crearStorageMemoria();
  const p2 = crearProgresoV3Vacio({
    modulo: MODULO_A,
    ahora: '2026-12-25T11:00:00.000Z',
    banco_ref: calcularFirmaIdsBanco(['A-100', 'A-101'], MODULO_A.materiaId, MODULO_A.id),
  });
  p2.rondas[0].nombre = 'Ronda en storage 2';
  storage2.datos.set(MODULO_A.claveStorage, JSON.stringify(p2));

  // Parte A: controlador directo.
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_A,
    adapter: storage1,
    ahora: '2026-12-25T10:00:00.000Z',
    banco_ref: calcularFirmaIdsBanco(['A-001'], MODULO_A.materiaId, MODULO_A.id),
    idsBanco: ['A-001'],
  });
  assert.equal(ctrl.obtenerRondaActiva()?.nombre, 'Ronda inicial');
  assert.equal(ctrl.obtenerEstado().progresoV3?.banco_ref?.total_ejercicios, 1);

  ctrl.actualizarOpciones({
    adapter: storage2,
    ahora: '2026-12-25T11:30:00.000Z',
    banco_ref: calcularFirmaIdsBanco(['A-100', 'A-101'], MODULO_A.materiaId, MODULO_A.id),
    idsBanco: ['A-100', 'A-101'],
  });
  const recargado = ctrl.recargar();
  assert.equal(recargado.progresoV3?.rondas[0].nombre, 'Ronda en storage 2');
  assert.equal(recargado.progresoV3?.banco_ref?.total_ejercicios, 2);

  // Al vaciar storage2 y recargar, ahora y banco_ref nuevos gobiernan el estado vacío.
  storage2.datos.clear();
  const recargadoVacio = ctrl.recargar();
  assert.equal(recargadoVacio.progresoV3?.actualizado_en, '2026-12-25T11:30:00.000Z');
  assert.equal(recargadoVacio.progresoV3?.banco_ref?.total_ejercicios, 2);
  const exp = ctrl.exportarJSON();
  assert.equal(exp.ok, true);
  assert.equal(exp.payload?.progreso.banco_ref?.total_ejercicios, 2);

  // Parte B: hook useProgresoModulo mantiene la misma instancia de callbacks cuando solo cambian opciones.
  const storageHook1 = crearStorageMemoria();
  const storageHook2 = crearStorageMemoria();
  const m = montarHook((opts: OpcionesProgresoModulo) => useProgresoModulo(opts), {
    modulo: MODULO_A,
    adapter: storageHook1,
    ahora: '2026-12-25T10:00:00.000Z',
    banco_ref: calcularFirmaIdsBanco(['A-001'], MODULO_A.materiaId, MODULO_A.id),
  });
  const refRecargarInicial = m.obtenerActual().recargar;
  const refCrearRondaInicial = m.obtenerActual().crearRonda;

  const nuevaRef = calcularFirmaIdsBanco(['A-100', 'A-101', 'A-102'], MODULO_A.materiaId, MODULO_A.id);
  m.rerender({
    modulo: MODULO_A,
    adapter: storageHook2,
    ahora: '2026-12-25T12:00:00.000Z',
    banco_ref: nuevaRef,
  });
  assert.equal(m.obtenerActual().recargar, refRecargarInicial, 'No debe recrear el controlador al cambiar solo opciones');
  assert.equal(m.obtenerActual().crearRonda, refCrearRondaInicial);

  m.obtenerActual().recargar();
  m.flushRendersPendientes();
  assert.equal(m.obtenerActual().progresoV3?.actualizado_en, '2026-12-25T12:00:00.000Z');
  assert.equal(m.obtenerActual().progresoV3?.banco_ref?.total_ejercicios, 3);
  m.unmount();
});

test('8. Cambios repetidos de identidad: A -> B -> A -> null -> A sin fugas ni estado obsoleto', () => {
  const storage = crearStorageMemoria();
  const m = montarHook<OpcionesProgresoModulo, ResultadoUseProgresoModulo>(
    (opts) => useProgresoModulo(opts),
    {
      modulo: MODULO_A,
      adapter: storage,
      ahora: '2026-12-25T10:00:00.000Z',
    }
  );
  m.obtenerActual().crearRonda('Ronda A guardada');
  m.flushRendersPendientes();
  const crearA1 = m.obtenerActual().crearRonda;

  // A -> B
  const rB = m.rerender({ modulo: MODULO_B, adapter: storage });
  assert.equal(rB.inmediato.modulo?.id, MODULO_B.id);
  assert.equal(rB.inmediato.progresoV3?.rondas.length, 1);
  assert.equal(rB.inmediato.rondaActiva?.nombre, 'Ronda inicial');
  const crearB1 = rB.trasEfectos.crearRonda;
  assert.equal(crearA1('Intruso A1').ok, false);

  // B -> A
  const rA2 = m.rerender({ modulo: MODULO_A, adapter: storage });
  assert.equal(rA2.inmediato.modulo?.id, MODULO_A.id);
  assert.equal(rA2.inmediato.progresoV3?.rondas.length, 2);
  assert.equal(rA2.inmediato.rondaActiva?.nombre, 'Ronda A guardada');
  assert.equal(crearB1('Intruso B1').ok, false);

  // A -> null
  const rNull = m.rerender({ modulo: null, adapter: storage });
  assert.equal(rNull.inmediato.moduloDisponible, false);
  assert.equal(rNull.inmediato.modulo, null);
  assert.equal(rNull.inmediato.progresoV3, null);
  assert.equal(rNull.inmediato.sesion.total_respuestas, 0);
  assert.equal(rNull.trasEfectos.crearRonda('En null').ok, false);

  // null -> A
  const rA3 = m.rerender({ modulo: MODULO_A, adapter: storage });
  assert.equal(rA3.inmediato.moduloDisponible, true);
  assert.equal(rA3.inmediato.modulo?.id, MODULO_A.id);
  assert.equal(rA3.inmediato.progresoV3?.rondas.length, 2);
  assert.equal(rA3.inmediato.rondaActiva?.nombre, 'Ronda A guardada');

  // Switch síncrono descartado antes de commit (A -> B sin flush -> A).
  const rDescartado = m.renderSinEfectos({ modulo: MODULO_B, adapter: storage });
  assert.equal(rDescartado.modulo?.id, MODULO_B.id);
  const crearDescartadoB = rDescartado.crearRonda;
  const rRetorno = m.rerender({ modulo: MODULO_A, adapter: storage });
  assert.equal(rRetorno.inmediato.modulo?.id, MODULO_A.id);
  assert.equal(crearDescartadoB('Pendiente descartado').ok, false);

  m.unmount();
});

test('9. Compatibilidad con módulo único (SSR) y validación estructural en restaurarProgreso', () => {
  const storage = crearStorageMemoria();
  let capturado: ResultadoUseProgresoModulo | null = null;
  function Sonda() {
    capturado = useProgresoModulo({
      modulo: MODULO_OPERACIONES_COMBINADAS,
      adapter: storage,
      ahora: '2026-12-25T10:30:00.000Z',
    });
    return React.createElement('div', null, capturado.rondaActiva?.nombre ?? 'vacio');
  }
  const html = renderToStaticMarkup(React.createElement(Sonda));
  assert.ok(html.includes('Ronda inicial'));
  assert.equal(capturado!.moduloDisponible, true);
  assert.equal(capturado!.modulo?.id, MODULO_OPERACIONES_COMBINADAS.id);

  // restaurarProgreso valida tanto pertenencia como estructura V3.
  const ctrl = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storage,
  });
  const ajeno = crearProgresoV3Vacio({ modulo: MODULO_A });
  assert.equal(ctrl.restaurarProgreso(ajeno).ok, false);

  const invalidoEstructural = {
    ...crearProgresoV3Vacio({ modulo: MODULO_OPERACIONES_COMBINADAS }),
    ronda_activa_id: 'ronda-inexistente',
  };
  assert.equal(ctrl.restaurarProgreso(invalidoEstructural).ok, false);
  assert.equal(ctrl.restaurarProgreso(null as unknown as ProgresoLocalV3).ok, false);

  const valido = crearProgresoV3Vacio({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    ahora: '2026-12-25T10:31:00.000Z',
  });
  valido.rondas[0].nombre = 'Restaurada válida';
  assert.equal(ctrl.restaurarProgreso(valido).ok, true);
  assert.equal(ctrl.obtenerRondaActiva()?.nombre, 'Restaurada válida');
});

test('10. Sin regresiones en rondas, evaluaciones, export/import, procedencia P11-B.4.1 e integridad del banco', () => {
  const idsBanco = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds();
  const storageOrigen = crearStorageMemoria();
  const ctrlOrigen = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageOrigen,
    idsBanco,
  });

  const firmaEj = calcularFirmaContenidoEjercicioOperaciones(p6002);
  assert.equal(firmaEj, FIRMAS_ORIGINALES_POR_EJERCICIO[p6002.id]);

  const r2 = ctrlOrigen.crearRonda('Ronda repaso', { creada_en: '2026-12-25T10:40:00.000Z' });
  assert.equal(r2.ok, true);
  const ev = ctrlOrigen.evaluarPasoActividad({
    ejercicioId: p6002.id,
    curso: p6002.curso,
    pasosEsperados: p6002.pasos.length,
    pasoOrden: 1,
    pasoId: `${p6002.id}:p1`,
    categoria: 'jerarquia',
    acierto: true,
    huellaBanco: {
      firmaContenidoBanco: firmaBanco,
      firmaContenidoEjercicio: firmaEj,
      procedencia: 'runtime_local',
    },
    timestamp: '2026-12-25T10:41:00.000Z',
  });
  assert.equal(ev.ok, true);
  assert.equal(ctrlOrigen.seleccionarRonda(RONDA_INICIAL_ID).ok, true);
  assert.equal(ctrlOrigen.seleccionarRonda(r2.ronda!.id).ok, true);

  const resLocal = ctrlOrigen.obtenerRondaActiva()!.resoluciones[0];
  assert.equal(resLocal.huellaBanco?.procedencia, 'runtime_local');
  assert.equal(obtenerEvaluacionesClasificadasResolucion(resLocal).aliasesVerificadosPorPasoId.size, 1);

  const exp = ctrlOrigen.exportarJSON();
  assert.equal(exp.ok, true);

  const storageDestino = crearStorageMemoria();
  const ctrlDestino = crearControladorProgresoModulo({
    modulo: MODULO_OPERACIONES_COMBINADAS,
    adapter: storageDestino,
    idsBanco,
  });
  const imp = ctrlDestino.importarJSON(JSON.stringify(exp.payload), {
    modo: 'sustituir',
    autorizado: true,
    persistir: true,
  });
  assert.equal(imp.ok, true);
  assert.equal(ctrlDestino.obtenerSesion().total_respuestas, 1);
  const resImp = ctrlDestino.obtenerEstado().progresoV3!.rondas.find((r) => r.id === r2.ronda!.id)!.resoluciones[0];
  assert.equal(resImp.huellaBanco?.procedencia, 'importado');
  assert.equal(obtenerEvaluacionesClasificadasResolucion(resImp).aliasesVerificadosPorPasoId.size, 0);

  const sha = crypto.createHash('sha256').update(JSON.stringify(bancoCompleto)).digest('hex');
  assert.equal(bancoCompleto.length, 699);
  assert.equal(sha, BANCO_OPERACIONES_SHA256);
});

console.log(`RESUMEN P12-C.2: ${aprobados}/${ejecutados} pruebas aprobadas.`);
