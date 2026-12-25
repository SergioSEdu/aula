import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React, { type ChangeEvent, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BANCO_OPERACIONES_SHA256,
  FIRMAS_ORIGINALES_POR_EJERCICIO,
  calcularFirmaContenidoBancoOperaciones,
  calcularFirmaContenidoEjercicioOperaciones,
} from '../src/adapters/operacionesCombinadasPasoIds';
import { HeatmapPanel } from '../src/components/HeatmapPanel';
import { ProgressImportPanel, type EstadoPanelImportacion } from '../src/components/ProgressImportPanel';
import {
  MODULO_OPERACIONES_COMBINADAS,
  type DescriptorModulo,
} from '../src/config/modulos';
import { obtenerBancoCompleto } from '../src/data/bankGenerator';
import { crearControladorProgresoModulo } from '../src/hooks/useProgresoModulo';
import { DEFINICION_OPERACIONES_COMBINADAS } from '../src/modulos/operacionesCombinadas';
import {
  crearProgresoV3Vacio,
  obtenerEvaluacionesClasificadasResolucion,
  type StorageAdapter,
} from '../src/utils/progressStorage';

interface StorageContable extends StorageAdapter {
  datos: Map<string, string>;
  lecturas: string[];
  escrituras: Array<{ key: string; value: string }>;
  borrados: string[];
  resetContadores(): void;
}

function crearStorageContable(inicial: Record<string, string> = {}): StorageContable {
  const datos = new Map<string, string>(Object.entries(inicial));
  const lecturas: string[] = [];
  const escrituras: Array<{ key: string; value: string }> = [];
  const borrados: string[] = [];
  return {
    datos,
    lecturas,
    escrituras,
    borrados,
    resetContadores() {
      lecturas.length = 0;
      escrituras.length = 0;
      borrados.length = 0;
    },
    getItem(key) {
      lecturas.push(key);
      return datos.get(key) ?? null;
    },
    setItem(key, value) {
      escrituras.push({ key, value });
      datos.set(key, value);
    },
    removeItem(key) {
      borrados.push(key);
      datos.delete(key);
    },
  };
}

const MODULO_A: DescriptorModulo = {
  id: 'modulo-a-p12c4',
  materiaId: 'mat-p12c4',
  nombre: 'Módulo A (P12-C.4)',
  claveStorage: 'aula_progreso_v3:mat-p12c4:modulo-a-p12c4',
  versionContratoProgreso: '3.0.0',
  esModuloHistoricoPorDefecto: false,
  admiteLegadoV2: false,
  cursos: [{ id: 'a-1', nombre: 'Curso A1', corto: 'A1', etapa: 'Prueba' }],
  categorias: [{ id: 'cat-a', label: 'Cat A', corto: 'CA', descripcion: 'Cat A' }],
  etiquetasPaso: [{ id: 'paso-a', orden: '1', label: 'Paso A' }],
};

const MODULO_B: DescriptorModulo = {
  id: 'modulo-b-p12c4',
  materiaId: 'mat-p12c4',
  nombre: 'Módulo B (P12-C.4)',
  claveStorage: 'aula_progreso_v3:mat-p12c4:modulo-b-p12c4',
  versionContratoProgreso: '3.0.0',
  esModuloHistoricoPorDefecto: false,
  admiteLegadoV2: false,
  cursos: [{ id: 'b-1', nombre: 'Curso B1', corto: 'B1', etapa: 'Prueba' }],
  categorias: [{ id: 'cat-b', label: 'Cat B', corto: 'CB', descripcion: 'Cat B' }],
  etiquetasPaso: [{ id: 'paso-b', orden: '1', label: 'Paso B' }],
};

function depsIguales(a?: readonly unknown[], b?: readonly unknown[]): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

/**
 * Arnés mínimo sobre el dispatcher interno de React 19 para ejecutar `HeatmapPanel`
 * real sin DOM, inspeccionando sus props e invocando sus handlers reales
 * (`onChange` de archivo, `onToggleConfirmacion`, `onConfirmarRestauracion`).
 */
function renderizarHeatmapConEstado<P>(componente: (props: P) => ReactNode, propsIniciales: P) {
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

  const estados: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const memos: Array<{ value: unknown; deps?: readonly unknown[] }> = [];
  let cursorEstado = 0;
  let cursorRef = 0;
  let cursorMemo = 0;
  let propsActuales = propsIniciales;
  let arbolActual: ReactNode = null;

  const dispatcher = {
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = cursorEstado++;
      if (!(idx in estados)) {
        estados[idx] = typeof init === 'function' ? (init as () => T)() : init;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = estados[idx] as T;
        estados[idx] = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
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
    useEffect() {
      // HeatmapPanel no depende de useEffect para el flujo de restauración.
    },
  };

  function render(props: P = propsActuales): ReactNode {
    propsActuales = props;
    cursorEstado = 0;
    cursorRef = 0;
    cursorMemo = 0;
    const prevH = internals.H;
    internals.H = dispatcher;
    try {
      arbolActual = componente(propsActuales);
    } finally {
      internals.H = prevH;
    }
    return arbolActual;
  }

  function buscarElemento(
    nodo: ReactNode,
    predicado: (el: ReactElement<Record<string, unknown>>) => boolean
  ): ReactElement<Record<string, unknown>> | null {
    if (!nodo || typeof nodo !== 'object') return null;
    if (Array.isArray(nodo)) {
      for (const item of nodo) {
        const hallado = buscarElemento(item, predicado);
        if (hallado) return hallado;
      }
      return null;
    }
    const el = nodo as ReactElement<Record<string, unknown>>;
    if ('type' in el && predicado(el)) return el;
    const children = el.props?.children as ReactNode;
    return children ? buscarElemento(children, predicado) : null;
  }

  render(propsIniciales);

  return {
    render,
    obtenerInputArchivo: () =>
      buscarElemento(arbolActual, (el) => el.type === 'input' && el.props.type === 'file'),
    obtenerPanelImportacion: () =>
      buscarElemento(arbolActual, (el) => el.type === ProgressImportPanel),
  };
}

function crearEventoArchivo(nombre: string, contenido: string): ChangeEvent<HTMLInputElement> {
  return {
    target: {
      files: [
        {
          name: nombre,
          size: Buffer.byteLength(contenido, 'utf8'),
          text: async () => contenido,
        },
      ],
      value: nombre,
    },
  } as unknown as ChangeEvent<HTMLInputElement>;
}

/**
 * Instala un `window.localStorage` trampa que registra y bloquea cualquier acceso
 * directo durante el flujo de restauración de HeatmapPanel.
 */
function conLocalStorageTrampa<T>(fn: (accesos: string[]) => T): T {
  const accesos: string[] = [];
  const descriptorPrevio = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storagePrevio = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const trampa = {
    getItem(k: string) {
      accesos.push(`getItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.getItem("${k}")`);
    },
    setItem(k: string) {
      accesos.push(`setItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.setItem("${k}")`);
    },
    removeItem(k: string) {
      accesos.push(`removeItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.removeItem("${k}")`);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: trampa,
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: trampa },
  });
  try {
    return fn(accesos);
  } finally {
    if (descriptorPrevio) Object.defineProperty(globalThis, 'window', descriptorPrevio);
    else delete (globalThis as { window?: unknown }).window;
    if (storagePrevio) Object.defineProperty(globalThis, 'localStorage', storagePrevio);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

async function conLocalStorageTrampaAsync<T>(fn: (accesos: string[]) => Promise<T>): Promise<T> {
  const accesos: string[] = [];
  const descriptorPrevio = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storagePrevio = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const trampa = {
    getItem(k: string) {
      accesos.push(`getItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.getItem("${k}")`);
    },
    setItem(k: string) {
      accesos.push(`setItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.setItem("${k}")`);
    },
    removeItem(k: string) {
      accesos.push(`removeItem:${k}`);
      throw new Error(`Acceso directo inesperado a localStorage.removeItem("${k}")`);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: trampa,
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: trampa },
  });
  try {
    return await fn(accesos);
  } finally {
    if (descriptorPrevio) Object.defineProperty(globalThis, 'window', descriptorPrevio);
    else delete (globalThis as { window?: unknown }).window;
    if (storagePrevio) Object.defineProperty(globalThis, 'localStorage', storagePrevio);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

let ejecutados = 0;
let aprobados = 0;

async function test(nombre: string, fn: () => void | Promise<void>): Promise<void> {
  ejecutados += 1;
  try {
    await fn();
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

async function main() {
  await test('1-4 & 9-10 & 12. Restauración aislada en A y B con adaptadores propios, 1 sola escritura y 0 accesos a localStorage', async () => {
    // Preparar copia de seguridad de A.
    const storageOrigenA = crearStorageContable();
    const ctrlOrigenA = crearControladorProgresoModulo({
      modulo: MODULO_A,
      adapter: storageOrigenA,
      ahora: '2026-12-25T10:00:00.000Z',
    });
    ctrlOrigenA.evaluarPasoActividad({
      ejercicioId: 'A-101',
      curso: 'a-1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-a',
      acierto: true,
      timestamp: '2026-12-25T10:01:00.000Z',
    });
    const backupA = JSON.stringify(ctrlOrigenA.exportarJSON().payload);

    // Preparar copia de seguridad de B.
    const storageOrigenB = crearStorageContable();
    const ctrlOrigenB = crearControladorProgresoModulo({
      modulo: MODULO_B,
      adapter: storageOrigenB,
      ahora: '2026-12-25T10:05:00.000Z',
    });
    ctrlOrigenB.evaluarPasoActividad({
      ejercicioId: 'B-202',
      curso: 'b-1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-b',
      acierto: false,
      timestamp: '2026-12-25T10:06:00.000Z',
    });
    const backupB = JSON.stringify(ctrlOrigenB.exportarJSON().payload);

    // Destinos A y B completamente independientes.
    const adapterA = crearStorageContable();
    const adapterB = crearStorageContable();
    const ctrlA = crearControladorProgresoModulo({ modulo: MODULO_A, adapter: adapterA });
    const ctrlB = crearControladorProgresoModulo({ modulo: MODULO_B, adapter: adapterB });
    adapterA.resetContadores();
    adapterB.resetContadores();

    await conLocalStorageTrampaAsync(async (accesosGlobal) => {
      // Restaurar backup A en HeatmapPanel(A).
      const hA = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlA.obtenerSesion(),
        progresoV3: ctrlA.obtenerEstado().progresoV3!,
        modulo: MODULO_A,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => ctrlA.importarJSON(json, opts),
      });
      const inputA = hA.obtenerInputArchivo()!;
      await (inputA.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('backup-a.json', backupA)
      );
      hA.render();
      const panelA = hA.obtenerPanelImportacion()!;
      assert.equal((panelA.props.estado as EstadoPanelImportacion).fase, 'vista_previa');
      (panelA.props.onConfirmarRestauracion as () => void)();
      hA.render();
      assert.equal(
        (hA.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'exito'
      );

      // Exactamente 1 escritura en adapterA y 0 en adapterB.
      assert.equal(adapterA.escrituras.length, 1, 'Debe haber exactamente 1 escritura en adapterA');
      assert.equal(adapterA.escrituras[0].key, MODULO_A.claveStorage);
      assert.equal(adapterB.escrituras.length, 0, 'adapterB no debe recibir escrituras de A');
      assert.equal(accesosGlobal.length, 0, 'No debe tocar window.localStorage');

      // Restaurar backup B en HeatmapPanel(B).
      const hB = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlB.obtenerSesion(),
        progresoV3: ctrlB.obtenerEstado().progresoV3!,
        modulo: MODULO_B,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => ctrlB.importarJSON(json, opts),
      });
      const inputB = hB.obtenerInputArchivo()!;
      await (inputB.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('backup-b.json', backupB)
      );
      hB.render();
      (hB.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      hB.render();
      assert.equal(
        (hB.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'exito'
      );

      assert.equal(adapterB.escrituras.length, 1, 'Debe haber exactamente 1 escritura en adapterB');
      assert.equal(adapterB.escrituras[0].key, MODULO_B.claveStorage);
      assert.equal(adapterA.escrituras.length, 1, 'adapterA no debe recibir escrituras de B');
      assert.equal(accesosGlobal.length, 0, 'No debe tocar window.localStorage');
    });

    // Aislamiento estricto y recarga posterior desde cada adaptador.
    assert.equal(adapterA.datos.has(MODULO_B.claveStorage), false);
    assert.equal(adapterB.datos.has(MODULO_A.claveStorage), false);
    const recargaA = crearControladorProgresoModulo({ modulo: MODULO_A, adapter: adapterA });
    const recargaB = crearControladorProgresoModulo({ modulo: MODULO_B, adapter: adapterB });
    assert.equal(recargaA.obtenerEstado().progresoV3!.rondas[0].resoluciones[0].ejercicioId, 'A-101');
    assert.equal(recargaA.obtenerSesion().total_respuestas, 1);
    assert.equal(recargaA.obtenerSesion().total_aciertos, 1);
    assert.equal(recargaB.obtenerEstado().progresoV3!.rondas[0].resoluciones[0].ejercicioId, 'B-202');
    assert.equal(recargaB.obtenerSesion().total_respuestas, 1);
    assert.equal(recargaB.obtenerSesion().total_aciertos, 0);
  });

  await test('5-7. Rechazo de JSON corrupto, progreso de otro módulo y estructura V3 inválida sin escribir storage', async () => {
    const adapterA = crearStorageContable();
    const ctrlA = crearControladorProgresoModulo({ modulo: MODULO_A, adapter: adapterA });
    ctrlA.evaluarPasoActividad({
      ejercicioId: 'A-ORIG',
      curso: 'a-1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-a',
      acierto: true,
      timestamp: '2026-12-25T10:10:00.000Z',
    });
    const rawInicial = adapterA.datos.get(MODULO_A.claveStorage);
    adapterA.resetContadores();

    const progresoB = crearProgresoV3Vacio({ modulo: MODULO_B });
    const estructuraInvalida = JSON.stringify({
      ...crearProgresoV3Vacio({ modulo: MODULO_A }),
      ronda_activa_id: 'ronda-que-no-existe',
    });

    await conLocalStorageTrampaAsync(async (accesosGlobal) => {
      const h = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlA.obtenerSesion(),
        progresoV3: ctrlA.obtenerEstado().progresoV3!,
        modulo: MODULO_A,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => ctrlA.importarJSON(json, opts),
      });

      // 5. JSON corrupto
      await (h.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('corrupto.json', '{roto')
      );
      h.render();
      assert.equal(
        (h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'error_archivo'
      );

      // 6. Progreso de otro módulo
      await (h.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('modulo-b.json', JSON.stringify(progresoB))
      );
      h.render();
      assert.equal(
        (h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'error_archivo'
      );

      // 7. Estructura V3 inválida
      await (h.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('invalido.json', estructuraInvalida)
      );
      h.render();
      assert.equal(
        (h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'error_archivo'
      );

      // Defensa directa también en el controlador
      assert.equal(ctrlA.importarJSON('{roto', { modo: 'sustituir', autorizado: true, persistir: true }).ok, false);
      assert.equal(ctrlA.importarJSON(JSON.stringify(progresoB), { modo: 'sustituir', autorizado: true, persistir: true }).ok, false);
      assert.equal(ctrlA.importarJSON(estructuraInvalida, { modo: 'sustituir', autorizado: true, persistir: true }).ok, false);

      assert.equal(adapterA.escrituras.length, 0);
      assert.equal(adapterA.datos.get(MODULO_A.claveStorage), rawInicial);
      assert.equal(accesosGlobal.length, 0);
    });
  });

  await test('8. Degradación obligatoria runtime_local -> importado al restaurar desde HeatmapPanel (P11-B.4.1)', async () => {
    const idsBanco = DEFINICION_OPERACIONES_COMBINADAS.proveedorActividades!.obtenerIds();
    const storageOrigen = crearStorageContable();
    const ctrlOrigen = crearControladorProgresoModulo({
      modulo: MODULO_OPERACIONES_COMBINADAS,
      adapter: storageOrigen,
      idsBanco,
    });
    const firmaEj = calcularFirmaContenidoEjercicioOperaciones(p6002);
    assert.equal(firmaEj, FIRMAS_ORIGINALES_POR_EJERCICIO[p6002.id]);
    ctrlOrigen.evaluarPasoActividad({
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
      timestamp: '2026-12-25T10:20:00.000Z',
    });
    const backupLocal = JSON.stringify(ctrlOrigen.exportarJSON().payload);

    const adapterDestino = crearStorageContable();
    const ctrlDestino = crearControladorProgresoModulo({
      modulo: MODULO_OPERACIONES_COMBINADAS,
      adapter: adapterDestino,
      idsBanco,
    });
    adapterDestino.resetContadores();

    await conLocalStorageTrampaAsync(async (accesosGlobal) => {
      const h = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlDestino.obtenerSesion(),
        progresoV3: ctrlDestino.obtenerEstado().progresoV3!,
        modulo: MODULO_OPERACIONES_COMBINADAS,
        idsBanco,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => ctrlDestino.importarJSON(json, opts),
      });
      await (h.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('backup-op.json', backupLocal)
      );
      h.render();
      (h.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      h.render();
      assert.equal(
        (h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'exito'
      );
      assert.equal(accesosGlobal.length, 0);
      assert.equal(adapterDestino.escrituras.length, 1);
    });

    const resImp = ctrlDestino.obtenerEstado().progresoV3!.rondas[0].resoluciones[0];
    assert.equal(resImp.huellaBanco?.procedencia, 'importado');
    assert.equal(obtenerEvaluacionesClasificadasResolucion(resImp).aliasesVerificadosPorPasoId.size, 0);
    assert.equal(obtenerEvaluacionesClasificadasResolucion(resImp).historicasNoVerificadas.length, 1);
  });

  await test('11. Comportamiento de confirmación, manejo de errores, prop heredada y auditoría estática', async () => {
    const adapterA = crearStorageContable();
    const ctrlA = crearControladorProgresoModulo({ modulo: MODULO_A, adapter: adapterA });
    ctrlA.evaluarPasoActividad({
      ejercicioId: 'A-EXISTE',
      curso: 'a-1',
      pasosEsperados: 1,
      pasoOrden: 1,
      categoria: 'cat-a',
      acierto: true,
      timestamp: '2026-12-25T10:30:00.000Z',
    });
    const backup = JSON.stringify(ctrlA.exportarJSON().payload);
    adapterA.resetContadores();

    let llamadasImportar = 0;
    let forzarError = true;

    await conLocalStorageTrampaAsync(async (accesosGlobal) => {
      const h = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlA.obtenerSesion(),
        progresoV3: ctrlA.obtenerEstado().progresoV3!,
        modulo: MODULO_A,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => {
          llamadasImportar += 1;
          if (forzarError) {
            return {
              estado: 'corrupta',
              ok: false,
              mensaje: 'Fallo controlado de escritura en adaptador',
              errores: ['Fallo controlado'],
              advertencias: [],
              idsEjerciciosAusentes: [],
            };
          }
          return ctrlA.importarJSON(json, opts);
        },
      });

      await (h.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('backup.json', backup)
      );
      h.render();

      // Sin marcar confirmación, NO debe llamar a onImportarProgreso ni escribir storage.
      (h.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      h.render();
      assert.equal(llamadasImportar, 0);
      assert.equal(adapterA.escrituras.length, 0);

      // Marcar confirmación: con error devuelto por el controlador, permanece en vista_previa mostrando error.
      (h.obtenerPanelImportacion()!.props.onToggleConfirmacion as (v: boolean) => void)(true);
      h.render();
      (h.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      h.render();
      assert.equal(llamadasImportar, 1);
      const stError = h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion;
      assert.equal(stError.fase, 'vista_previa');
      assert.equal(stError.errorOperacion, 'Fallo controlado de escritura en adaptador');

      // Al resolverse el error, completa la restauración en 1 sola escritura.
      forzarError = false;
      (h.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      h.render();
      assert.equal(
        (h.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion).fase,
        'exito'
      );
      assert.equal(adapterA.escrituras.length, 1);

      // Si solo se pasa la prop heredada onRestaurarProgreso (sin onImportarProgreso), NO escribe localStorage.
      const hLegacy = renderizarHeatmapConEstado(HeatmapPanel, {
        sesion: ctrlA.obtenerSesion(),
        progresoV3: ctrlA.obtenerEstado().progresoV3!,
        modulo: MODULO_A,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onRestaurarProgreso: () => {
          throw new Error('No debe invocarse sin controlador de persistencia');
        },
      });
      await (hLegacy.obtenerInputArchivo()!.props.onChange as (e: ChangeEvent<HTMLInputElement>) => Promise<void>)(
        crearEventoArchivo('backup.json', backup)
      );
      hLegacy.render();
      (hLegacy.obtenerPanelImportacion()!.props.onToggleConfirmacion as (v: boolean) => void)(true);
      hLegacy.render();
      (hLegacy.obtenerPanelImportacion()!.props.onConfirmarRestauracion as () => void)();
      hLegacy.render();
      const stLegacy = hLegacy.obtenerPanelImportacion()!.props.estado as EstadoPanelImportacion;
      assert.equal(stLegacy.fase, 'vista_previa');
      assert.ok(stLegacy.errorOperacion?.includes('controlador de persistencia'));
      assert.equal(accesosGlobal.length, 0);
    });

    // Verificación SSR de botón con onImportarProgreso.
    const html = renderToStaticMarkup(
      React.createElement(HeatmapPanel, {
        sesion: ctrlA.obtenerSesion(),
        progresoV3: ctrlA.obtenerEstado().progresoV3!,
        modulo: MODULO_A,
        onResetSesion: () => {},
        onIrACurso: () => {},
        onImportarProgreso: (json, opts) => ctrlA.importarJSON(json, opts),
      })
    );
    assert.ok(html.includes('Importar progreso'));

    // Verificación estática: HeatmapPanel no importa importarProgresoJSON ni toca localStorage,
    // y App.tsx conecta onImportarProgreso con progresoModulo.importarJSON.
    const heatmapSrc = fs.readFileSync(path.resolve('src/components/HeatmapPanel.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.equal(heatmapSrc.includes('importarProgresoJSON'), false);
    assert.equal(heatmapSrc.includes('localStorage'), false);
    assert.equal(appSrc.includes('onImportarProgreso={handleImportarProgreso}'), true);
    assert.equal(appSrc.includes('progresoModulo.importarJSON'), true);

    // Integridad del banco intacta.
    conLocalStorageTrampa(() => {
      const sha = crypto.createHash('sha256').update(JSON.stringify(bancoCompleto)).digest('hex');
      assert.equal(bancoCompleto.length, 699);
      assert.equal(sha, BANCO_OPERACIONES_SHA256);
    });
  });

  console.log(`RESUMEN P12-C.4: ${aprobados}/${ejecutados} pruebas aprobadas.`);
}

main();
