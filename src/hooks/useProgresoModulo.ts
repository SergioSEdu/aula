import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  validarDescriptorModulo,
  type DescriptorModulo,
} from '../config/modulos';
import type { MetodoEvaluacion } from '../types/actividad';
import type {
  CategoriaErrorId,
  CursoESO,
  EstadoResolucionEjercicio,
  EvaluacionPaso,
  ExportacionProgresoJSON,
  HuellaVersionBanco,
  ProcedenciaHuellaBanco,
  ProgresoLocalV3,
  ReferenciaBancoProgreso,
  ResolucionEjercicio,
  ResultadoImportacionProgreso,
  RondaAprendizaje,
  SesionMapaCalor,
} from '../types/contract';
import {
  agregarRonda,
  cargarProgresoV3,
  exportarProgresoJSON,
  guardarProgresoV3,
  importarProgresoJSON,
  iniciarResolucion,
  obtenerRondaActiva,
  obtenerUltimaResolucionValidaEjercicio,
  proyectarASesionV2,
  registrarEvaluacionPaso,
  reiniciarProgresoV3,
  seleccionarRondaActiva,
  validarEstructuraProgresoV3,
  type ResultadoCargaProgreso,
  type StorageAdapter,
} from '../utils/progressStorage';

export interface EstadoProgresoModulo {
  modulo: DescriptorModulo | null;
  moduloDisponible: boolean;
  progresoV3: ProgresoLocalV3 | null;
  cargando: boolean;
  storageError: string | null;
  rawPreservado: string | undefined;
  migrado: boolean;
  origenVersion: ResultadoCargaProgreso['origenVersion'];
}

export interface ResultadoAccionProgreso {
  ok: boolean;
  error?: string;
}

export interface ResultadoEvaluarPasoActividad extends ResultadoAccionProgreso {
  resolucion?: ResolucionEjercicio;
  evaluacion?: EvaluacionPaso;
  estadoResolucion?: EstadoResolucionEjercicio;
}

export interface ParamsIniciarResolucionModulo {
  ejercicioId: string;
  curso: CursoESO | (string & {});
  pasosEsperados: number;
  rondaId?: string;
  id?: string;
  iniciada_en?: string;
  huellaBanco?: HuellaVersionBanco;
}

export interface ParamsRegistrarEvaluacionModulo {
  resolucionId: string;
  pasoOrden: number;
  categoria: CategoriaErrorId | (string & {});
  acierto: boolean;
  pasoId?: string;
  metodoEvaluacion?: MetodoEvaluacion;
  evaluadorId?: string;
  timestamp?: string;
  id?: string;
}

export interface ParamsEvaluarPasoActividad {
  ejercicioId: string;
  curso: CursoESO | (string & {});
  pasosEsperados: number;
  pasoOrden: number;
  pasoId?: string;
  categoria: CategoriaErrorId | (string & {});
  acierto: boolean;
  metodoEvaluacion?: MetodoEvaluacion;
  evaluadorId?: string;
  huellaBanco?: HuellaVersionBanco;
  forzarNuevaResolucion?: boolean;
  timestamp?: string;
  rondaId?: string;
}

export interface OpcionesExportarModulo {
  idsBanco?: Iterable<string>;
  huellaBanco?: {
    sha256Banco?: string;
    firmaContenidoBanco?: string;
    procedencia?: ProcedenciaHuellaBanco;
  };
  exportado_en?: string;
}

export interface OpcionesImportarModulo {
  modo: 'combinar' | 'sustituir';
  autorizado?: boolean;
  idsBancoActual?: Iterable<string>;
  persistir?: boolean;
}

export interface OpcionesProgresoModulo {
  /** Descriptor explícito del módulo. Si es `null`, no se aplica ningún fallback. */
  modulo: DescriptorModulo | null;
  /** Adaptador de almacenamiento inyectable (por defecto, `localStorage` del navegador). */
  adapter?: StorageAdapter | null;
  /** Fecha ISO opcional para pruebas deterministas. */
  ahora?: string;
  /** IDs del banco del módulo activo usados por defecto al exportar/importar. */
  idsBanco?: readonly string[];
  /** Referencia de banco opcional al inicializar un progreso vacío. */
  banco_ref?: ReferenciaBancoProgreso;
}

export interface SesionVaciaModulo extends SesionMapaCalor {
  version: '2.0.0';
}

const SESION_NO_DISPONIBLE: SesionVaciaModulo = Object.freeze({
  version: '2.0.0',
  actualizado_en: '',
  total_respuestas: 0,
  total_aciertos: 0,
  matriz: {} as SesionMapaCalor['matriz'],
  ultimos_registros: [],
});

const MENSAJE_MODULO_NO_DISPONIBLE =
  'El módulo solicitado no está disponible. No se ha aplicado redirección ni acceso a otro módulo.';

const MENSAJE_CONTROLADOR_INVALIDADO =
  'La instancia del controlador de progreso ya no está vigente.';

function esDescriptorOperativo(modulo: DescriptorModulo | null): modulo is DescriptorModulo {
  if (!modulo) return false;
  return validarDescriptorModulo(modulo).length === 0;
}

function claveIdentidadModulo(modulo: DescriptorModulo | null): string {
  if (!esDescriptorOperativo(modulo)) return '__modulo_no_disponible__';
  return `${modulo.materiaId}::${modulo.id}::${modulo.claveStorage}`;
}

/**
 * Carga inicial pura y aislada del progreso de un módulo concreto.
 * No realiza ningún fallback silencioso hacia Operaciones combinadas cuando
 * el descriptor es nulo o inválido.
 */
export function cargarEstadoInicialModulo(
  opciones: Pick<OpcionesProgresoModulo, 'modulo' | 'adapter' | 'ahora' | 'banco_ref'>
): EstadoProgresoModulo {
  if (!esDescriptorOperativo(opciones.modulo)) {
    const errores = opciones.modulo ? validarDescriptorModulo(opciones.modulo) : [];
    return {
      modulo: null,
      moduloDisponible: false,
      progresoV3: null,
      cargando: false,
      storageError:
        errores.length > 0
          ? `Descriptor de módulo inválido: ${errores[0]}`
          : MENSAJE_MODULO_NO_DISPONIBLE,
      rawPreservado: undefined,
      migrado: false,
      origenVersion: undefined,
    };
  }

  const carga = cargarProgresoV3(opciones.adapter, {
    modulo: opciones.modulo,
    ahora: opciones.ahora,
    materia: opciones.modulo.materiaId,
    banco_ref: opciones.banco_ref,
  });

  return {
    modulo: opciones.modulo,
    moduloDisponible: true,
    progresoV3: carga.progreso,
    cargando: false,
    storageError: carga.error ?? null,
    rawPreservado: carga.rawPreservado,
    migrado: carga.migrado,
    origenVersion: carga.origenVersion,
  };
}

/**
 * Controlador reutilizable y sin estado de UI que encapsula las transiciones de
 * progreso de un módulo concreto delegando íntegramente en `progressStorage.ts`.
 */
export type OpcionesActualizablesControlador = Partial<Omit<OpcionesProgresoModulo, 'modulo'>>;

export interface ControladorProgresoModulo {
  obtenerEstado(): EstadoProgresoModulo;
  obtenerSesion(): SesionMapaCalor;
  obtenerRondaActiva(): RondaAprendizaje | null;
  estaVigente(): boolean;
  invalidar(): void;
  actualizarOpciones(nuevas: OpcionesActualizablesControlador): void;
  recargar(): EstadoProgresoModulo;
  crearRonda(
    nombre: string,
    opciones?: { activar?: boolean; id?: string; creada_en?: string; cerrarAnterior?: boolean }
  ): ResultadoAccionProgreso & { ronda?: RondaAprendizaje };
  seleccionarRonda(rondaId: string): ResultadoAccionProgreso;
  registrarResolucion(
    params: ParamsIniciarResolucionModulo
  ): ResultadoAccionProgreso & { resolucion?: ResolucionEjercicio };
  registrarEvaluacion(
    params: ParamsRegistrarEvaluacionModulo
  ): ResultadoEvaluarPasoActividad;
  evaluarPasoActividad(params: ParamsEvaluarPasoActividad): ResultadoEvaluarPasoActividad;
  reiniciarProgreso(): ResultadoAccionProgreso;
  restaurarProgreso(restaurado: ProgresoLocalV3): ResultadoAccionProgreso;
  exportarJSON(opciones?: OpcionesExportarModulo): {
    ok: boolean;
    payload?: ExportacionProgresoJSON;
    error?: string;
  };
  importarJSON(
    contenidoJSON: string,
    opciones: OpcionesImportarModulo
  ): ResultadoImportacionProgreso;
}

export function crearControladorProgresoModulo(
  opciones: OpcionesProgresoModulo,
  onCambioEstado?: (estado: EstadoProgresoModulo) => void
): ControladorProgresoModulo {
  let opcionesVigentes: OpcionesProgresoModulo = { ...opciones };
  let estado = cargarEstadoInicialModulo(opcionesVigentes);
  let vigente = true;

  const emitir = (siguiente: EstadoProgresoModulo): EstadoProgresoModulo => {
    if (!vigente) {
      return estado;
    }
    estado = siguiente;
    onCambioEstado?.(siguiente);
    return siguiente;
  };

  const invalidar = (): void => {
    vigente = false;
  };

  const estaVigente = (): boolean => vigente;

  const actualizarOpciones = (nuevas: OpcionesActualizablesControlador): void => {
    if (!vigente) return;
    opcionesVigentes = {
      ...opcionesVigentes,
      ...nuevas,
    };
  };

  const persistirYActualizar = (siguienteProgreso: ProgresoLocalV3): ResultadoAccionProgreso => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    // Si el almacenamiento original estaba dañado, no sobrescribirlo silenciosamente.
    if (estado.rawPreservado !== undefined) {
      emitir({
        ...estado,
        progresoV3: siguienteProgreso,
      });
      return { ok: true };
    }
    const guardado = guardarProgresoV3(siguienteProgreso, opcionesVigentes.adapter, {
      modulo: estado.modulo,
    });
    emitir({
      ...estado,
      progresoV3: siguienteProgreso,
      storageError: guardado.ok
        ? null
        : guardado.error ?? 'No se pudo guardar el progreso en este navegador.',
    });
    return guardado.ok
      ? { ok: true }
      : { ok: false, error: guardado.error ?? 'No se pudo guardar el progreso local.' };
  };

  const crearRonda: ControladorProgresoModulo['crearRonda'] = (nombre, opcionesRonda) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    const creada = agregarRonda(estado.progresoV3, nombre, {
      activar: true,
      ...opcionesRonda,
    });
    const res = persistirYActualizar(creada.progreso);
    return { ...res, ronda: creada.ronda };
  };

  const seleccionarRonda: ControladorProgresoModulo['seleccionarRonda'] = (rondaId) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    const actualizado = seleccionarRondaActiva(estado.progresoV3, rondaId);
    return persistirYActualizar(actualizado);
  };

  const registrarResolucion: ControladorProgresoModulo['registrarResolucion'] = (params) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    try {
      const iniciada = iniciarResolucion(estado.progresoV3, {
        ...params,
        modulo: estado.modulo,
      });
      const res = persistirYActualizar(iniciada.progreso);
      return { ...res, resolucion: iniciada.resolucion };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo iniciar la resolución.',
      };
    }
  };

  const registrarEvaluacion: ControladorProgresoModulo['registrarEvaluacion'] = (params) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    try {
      const evaluada = registrarEvaluacionPaso(estado.progresoV3, {
        ...params,
        modulo: estado.modulo,
      });
      const res = persistirYActualizar(evaluada.progreso);
      return {
        ...res,
        evaluacion: evaluada.evaluacion,
        estadoResolucion: evaluada.estadoResolucion,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo registrar la evaluación.',
      };
    }
  };

  const evaluarPasoActividad: ControladorProgresoModulo['evaluarPasoActividad'] = (params) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    try {
      let actual = estado.progresoV3;
      const rondaObjetivo = params.rondaId ?? actual.ronda_activa_id;
      let resolucion = params.forzarNuevaResolucion
        ? null
        : obtenerUltimaResolucionValidaEjercicio(actual, params.ejercicioId, rondaObjetivo);

      if (!resolucion) {
        const iniciada = iniciarResolucion(actual, {
          ejercicioId: params.ejercicioId,
          curso: params.curso,
          pasosEsperados: Math.max(1, params.pasosEsperados),
          rondaId: rondaObjetivo,
          iniciada_en: params.timestamp,
          modulo: estado.modulo,
          huellaBanco: params.huellaBanco,
        });
        actual = iniciada.progreso;
        resolucion = iniciada.resolucion;
      }

      const evaluada = registrarEvaluacionPaso(actual, {
        resolucionId: resolucion.id,
        pasoOrden: params.pasoOrden,
        categoria: params.categoria,
        acierto: params.acierto,
        pasoId: params.pasoId,
        metodoEvaluacion: params.metodoEvaluacion,
        evaluadorId: params.evaluadorId,
        timestamp: params.timestamp,
        modulo: estado.modulo,
      });

      const res = persistirYActualizar(evaluada.progreso);
      return {
        ...res,
        resolucion,
        evaluacion: evaluada.evaluacion,
        estadoResolucion: evaluada.estadoResolucion,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo registrar la evaluación del paso.',
      };
    }
  };

  const reiniciarProgreso: ControladorProgresoModulo['reiniciarProgreso'] = () => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    const reinicio = reiniciarProgresoV3(opcionesVigentes.adapter, { modulo: estado.modulo });
    emitir({
      ...estado,
      progresoV3: reinicio.progreso,
      rawPreservado: undefined,
      storageError: reinicio.resultado.ok ? null : reinicio.resultado.error ?? null,
      migrado: false,
      origenVersion: 'nuevo',
    });
    return reinicio.resultado.ok
      ? { ok: true }
      : { ok: false, error: reinicio.resultado.error };
  };

  const restaurarProgreso: ControladorProgresoModulo['restaurarProgreso'] = (restaurado) => {
    if (!vigente) {
      return { ok: false, error: MENSAJE_CONTROLADOR_INVALIDADO };
    }
    if (!estado.moduloDisponible || !estado.modulo) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    const validacion = validarEstructuraProgresoV3(restaurado, { modulo: estado.modulo });
    if (validacion.errores.length > 0) {
      return {
        ok: false,
        error:
          validacion.errores[0] ?? 'El progreso restaurado no es válido para el módulo activo.',
      };
    }
    emitir({
      ...estado,
      progresoV3: restaurado,
      rawPreservado: undefined,
      storageError: null,
    });
    return { ok: true };
  };

  const exportarJSON: ControladorProgresoModulo['exportarJSON'] = (opcionesExp) => {
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return { ok: false, error: MENSAJE_MODULO_NO_DISPONIBLE };
    }
    try {
      const idsBanco = opcionesExp?.idsBanco ?? opcionesVigentes.idsBanco;
      const payload = exportarProgresoJSON(estado.progresoV3, {
        idsBanco: idsBanco && [...idsBanco].length > 0 ? idsBanco : undefined,
        huellaBanco: opcionesExp?.huellaBanco,
        exportado_en: opcionesExp?.exportado_en,
        modulo: estado.modulo,
      });
      return { ok: true, payload };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo exportar el progreso.',
      };
    }
  };

  const importarJSON: ControladorProgresoModulo['importarJSON'] = (contenidoJSON, opcionesImp) => {
    if (!vigente) {
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: MENSAJE_CONTROLADOR_INVALIDADO,
        errores: [MENSAJE_CONTROLADOR_INVALIDADO],
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return {
        estado: 'incompatible',
        ok: false,
        mensaje: MENSAJE_MODULO_NO_DISPONIBLE,
        errores: [MENSAJE_MODULO_NO_DISPONIBLE],
        advertencias: [],
        idsEjerciciosAusentes: [],
      };
    }
    const idsBancoActual = opcionesImp.idsBancoActual ?? opcionesVigentes.idsBanco;
    const resultado = importarProgresoJSON(contenidoJSON, estado.progresoV3, {
      modo: opcionesImp.modo,
      autorizado: opcionesImp.autorizado,
      idsBancoActual: idsBancoActual && [...idsBancoActual].length > 0 ? idsBancoActual : undefined,
      adapter: opcionesVigentes.adapter,
      persistir: opcionesImp.persistir,
      modulo: estado.modulo,
    });

    if (resultado.ok && resultado.progreso && opcionesImp.persistir !== false) {
      emitir({
        ...estado,
        progresoV3: resultado.progreso,
        rawPreservado: undefined,
        storageError: null,
      });
    }
    return resultado;
  };

  return {
    obtenerEstado: () => estado,
    obtenerSesion: () =>
      estado.moduloDisponible && estado.modulo && estado.progresoV3
        ? proyectarASesionV2(estado.progresoV3, { modulo: estado.modulo })
        : SESION_NO_DISPONIBLE,
    obtenerRondaActiva: () =>
      estado.progresoV3 ? obtenerRondaActiva(estado.progresoV3) : null,
    estaVigente,
    invalidar,
    actualizarOpciones,
    recargar: () => (vigente ? emitir(cargarEstadoInicialModulo(opcionesVigentes)) : estado),
    crearRonda,
    seleccionarRonda,
    registrarResolucion,
    registrarEvaluacion,
    evaluarPasoActividad,
    reiniciarProgreso,
    restaurarProgreso,
    exportarJSON,
    importarJSON,
  };
}

export interface ResultadoUseProgresoModulo extends EstadoProgresoModulo {
  sesion: SesionMapaCalor;
  rondaActiva: RondaAprendizaje | null;
  recargar: () => void;
  crearRonda: ControladorProgresoModulo['crearRonda'];
  seleccionarRonda: ControladorProgresoModulo['seleccionarRonda'];
  registrarResolucion: ControladorProgresoModulo['registrarResolucion'];
  registrarEvaluacion: ControladorProgresoModulo['registrarEvaluacion'];
  evaluarPasoActividad: ControladorProgresoModulo['evaluarPasoActividad'];
  reiniciarProgreso: ControladorProgresoModulo['reiniciarProgreso'];
  restaurarProgreso: ControladorProgresoModulo['restaurarProgreso'];
  exportarJSON: ControladorProgresoModulo['exportarJSON'];
  importarJSON: ControladorProgresoModulo['importarJSON'];
}

interface EntradaControladorModulo {
  clave: string;
  token: number;
  controlador: ControladorProgresoModulo;
  estado: EstadoProgresoModulo;
}

/**
 * Hook React que encapsula la gestión reactiva del progreso del módulo activo.
 * Reutiliza `crearControladorProgresoModulo` y delega toda persistencia,
 * validación de pertenencia y procedencia de huellas en `progressStorage.ts`.
 *
 * Garantías de ciclo de vida e identidad (P12-C.2):
 * - Cada instancia del controlador queda asociada a un token monotónico único.
 * - Un controlador reemplazado o desmontado se invalida y no puede emitir ni mutar estado.
 * - Al cambiar la identidad del módulo, el estado y las acciones expuestos corresponden
 *   desde el primer render al nuevo módulo (sin frame transitorio con datos previos).
 * - Las opciones vigentes (`adapter`, `ahora`, `idsBanco`, `banco_ref`) se sincronizan
 *   sin recrear el controlador cuando la identidad del módulo no cambia.
 */
export function useProgresoModulo(opciones: OpcionesProgresoModulo): ResultadoUseProgresoModulo {
  const { modulo, adapter, ahora, idsBanco, banco_ref } = opciones;
  const claveModulo = claveIdentidadModulo(modulo);

  const tokenCounterRef = useRef<number>(0);
  const tokenActivoRef = useRef<number | null>(null);
  const desmontadoRef = useRef<boolean>(false);
  const pendienteRef = useRef<EntradaControladorModulo | null>(null);
  const opcionesRef = useRef<OpcionesProgresoModulo>({
    modulo,
    adapter,
    ahora,
    idsBanco,
    banco_ref,
  });

  const crearEntradaRef = useRef<
    (clave: string, opts: OpcionesProgresoModulo) => EntradaControladorModulo
  >(null!);

  const [entradaState, setEntradaState] = useState<EntradaControladorModulo>(() => {
    const token = ++tokenCounterRef.current;
    const controlador = crearControladorProgresoModulo(
      { modulo, adapter, ahora, idsBanco, banco_ref },
      (siguiente) => {
        if (desmontadoRef.current || tokenActivoRef.current !== token) {
          return;
        }
        setEntradaState((prev) =>
          prev.token === token ? { ...prev, estado: siguiente } : prev
        );
      }
    );
    return {
      clave: claveModulo,
      token,
      controlador,
      estado: controlador.obtenerEstado(),
    };
  });

  crearEntradaRef.current = (clave: string, opts: OpcionesProgresoModulo) => {
    const token = ++tokenCounterRef.current;
    const controlador = crearControladorProgresoModulo(opts, (siguiente) => {
      if (desmontadoRef.current || tokenActivoRef.current !== token) {
        return;
      }
      setEntradaState((prev) =>
        prev.token === token ? { ...prev, estado: siguiente } : prev
      );
    });
    return {
      clave,
      token,
      controlador,
      estado: controlador.obtenerEstado(),
    };
  };

  let entrada: EntradaControladorModulo;
  if (entradaState.clave === claveModulo) {
    if (pendienteRef.current) {
      pendienteRef.current.controlador.invalidar();
      pendienteRef.current = null;
    }
    entrada = entradaState;
  } else if (pendienteRef.current && pendienteRef.current.clave === claveModulo) {
    entrada = pendienteRef.current;
  } else {
    if (pendienteRef.current) {
      pendienteRef.current.controlador.invalidar();
    }
    entrada = crearEntradaRef.current(claveModulo, {
      modulo,
      adapter,
      ahora,
      idsBanco,
      banco_ref,
    });
    pendienteRef.current = entrada;
  }

  const { estado, controlador: controladorActual, token: tokenActual } = entrada;

  // Sincronizar opciones vigentes en el controlador sin recrear la instancia.
  useEffect(() => {
    opcionesRef.current = { modulo, adapter, ahora, idsBanco, banco_ref };
    if (controladorActual.estaVigente()) {
      controladorActual.actualizarOpciones({
        adapter,
        ahora,
        idsBanco,
        banco_ref,
      });
    }
  }, [controladorActual, modulo, adapter, ahora, idsBanco, banco_ref]);

  // Ciclo de vida del controlador: activación, confirmación de cambio de módulo e invalidación en limpieza.
  useEffect(() => {
    if (!controladorActual.estaVigente()) {
      // React StrictMode simuló desmontaje y remontaje sobre la misma clave:
      // se crea una instancia nueva en lugar de reactivar un controlador invalidado.
      const reemplazo = crearEntradaRef.current(claveModulo, opcionesRef.current);
      tokenActivoRef.current = reemplazo.token;
      desmontadoRef.current = false;
      pendienteRef.current = null;
      setEntradaState(reemplazo);
      return;
    }

    desmontadoRef.current = false;
    tokenActivoRef.current = tokenActual;
    pendienteRef.current = null;

    const estadoActual = controladorActual.obtenerEstado();
    setEntradaState((prev) =>
      prev.token === tokenActual && prev.estado === estadoActual
        ? prev
        : {
            clave: claveModulo,
            token: tokenActual,
            controlador: controladorActual,
            estado: estadoActual,
          }
    );

    return () => {
      controladorActual.invalidar();
      if (tokenActivoRef.current === tokenActual) {
        tokenActivoRef.current = null;
        desmontadoRef.current = true;
      }
    };
  }, [controladorActual, tokenActual, claveModulo]);

  // Al desmontar el hook, invalidar también cualquier instancia pendiente aún no confirmada.
  useEffect(() => {
    return () => {
      if (pendienteRef.current) {
        pendienteRef.current.controlador.invalidar();
        pendienteRef.current = null;
      }
    };
  }, []);

  const sesion = useMemo<SesionMapaCalor>(() => {
    if (!estado.moduloDisponible || !estado.modulo || !estado.progresoV3) {
      return SESION_NO_DISPONIBLE;
    }
    return proyectarASesionV2(estado.progresoV3, { modulo: estado.modulo });
  }, [estado.moduloDisponible, estado.modulo, estado.progresoV3]);

  const rondaActiva = useMemo<RondaAprendizaje | null>(
    () => (estado.progresoV3 ? obtenerRondaActiva(estado.progresoV3) : null),
    [estado.progresoV3]
  );

  const recargar = useCallback(() => {
    controladorActual.recargar();
  }, [controladorActual]);

  const crearRonda = useCallback<ControladorProgresoModulo['crearRonda']>(
    (nombre, opcionesRonda) => controladorActual.crearRonda(nombre, opcionesRonda),
    [controladorActual]
  );

  const seleccionarRonda = useCallback<ControladorProgresoModulo['seleccionarRonda']>(
    (rondaId) => controladorActual.seleccionarRonda(rondaId),
    [controladorActual]
  );

  const registrarResolucion = useCallback<ControladorProgresoModulo['registrarResolucion']>(
    (params) => controladorActual.registrarResolucion(params),
    [controladorActual]
  );

  const registrarEvaluacion = useCallback<ControladorProgresoModulo['registrarEvaluacion']>(
    (params) => controladorActual.registrarEvaluacion(params),
    [controladorActual]
  );

  const evaluarPasoActividad = useCallback<ControladorProgresoModulo['evaluarPasoActividad']>(
    (params) => controladorActual.evaluarPasoActividad(params),
    [controladorActual]
  );

  const reiniciarProgreso = useCallback<ControladorProgresoModulo['reiniciarProgreso']>(
    () => controladorActual.reiniciarProgreso(),
    [controladorActual]
  );

  const restaurarProgreso = useCallback<ControladorProgresoModulo['restaurarProgreso']>(
    (restaurado) => controladorActual.restaurarProgreso(restaurado),
    [controladorActual]
  );

  const exportarJSON = useCallback<ControladorProgresoModulo['exportarJSON']>(
    (opcionesExp) =>
      controladorActual.exportarJSON({
        idsBanco,
        ...opcionesExp,
      }),
    [controladorActual, idsBanco]
  );

  const importarJSON = useCallback<ControladorProgresoModulo['importarJSON']>(
    (contenidoJSON, opcionesImp) =>
      controladorActual.importarJSON(contenidoJSON, {
        idsBancoActual: idsBanco,
        ...opcionesImp,
      }),
    [controladorActual, idsBanco]
  );

  return {
    ...estado,
    sesion,
    rondaActiva,
    recargar,
    crearRonda,
    seleccionarRonda,
    registrarResolucion,
    registrarEvaluacion,
    evaluarPasoActividad,
    reiniciarProgreso,
    restaurarProgreso,
    exportarJSON,
    importarJSON,
  };
}
