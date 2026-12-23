import type { EjercicioCombinado, EvaluacionPaso, PasoResolucion } from '../types/contract';

/**
 * Manifiesto externo, versionado e inmutable de identidades estables de paso
 * para el banco histórico de Operaciones combinadas (699 ejercicios, 1 422 pasos).
 *
 * - No modifica ningún archivo del banco original ni su hash SHA-256.
 * - Cada `pasoId` es opaco, único, literal e independiente de `pasoOrden`.
 * - `firmaContenido` NO incluye `orden` y se utiliza exclusivamente para
 *   emparejar pasos con su entrada del manifiesto y detectar cambios editoriales
 *   o ambigüedades; el `pasoId` definitivo nunca se recalcula dinámicamente.
 * - Para actualizar la redacción o expresión de un paso manteniendo su identidad,
 *   debe actualizarse explícitamente su `firmaContenido` conservando el mismo
 *   `pasoId`. Para insertar un paso nuevo, debe asignarse un `pasoId` nuevo.
 *   Los `pasoId` de pasos eliminados deben pasar a `idsRetirados` y no reutilizarse.
 */

export const VERSION_MANIFIESTO_PASOS_OPERACIONES = '1.0.0';
export const BANCO_OPERACIONES_SHA256 = 'd10c3d935c13941f2d8ae140721256a1fd84974dbef9f24b68b85cee538bd7b2';
export const FIRMA_CONTENIDO_BANCO_OPERACIONES_V1 = 'fb-1a74517f516618b3b7e9fae5b2193397';
export const TOTAL_EJERCICIOS_MANIFIESTO_OPERACIONES = 699;
export const TOTAL_PASOS_MANIFIESTO_OPERACIONES = 1422;

export interface EntradaManifiestoPaso {
  readonly pasoId: string;
  readonly firmaContenido: string;
  readonly aliasLegadoP11B: string;
  readonly ordenOriginal: number;
}

export interface ManifiestoPasosOperaciones {
  readonly version: string;
  readonly bancoSha256: string;
  readonly firmaContenidoBanco: string;
  readonly totalEjercicios: number;
  readonly totalPasos: number;
  readonly porEjercicio: Readonly<Record<string, readonly EntradaManifiestoPaso[]>>;
  readonly firmasOriginalesPorEjercicio: Readonly<Record<string, string>>;
  readonly aliasLegadosP11B: Readonly<Record<string, string>>;
  readonly idsRetirados: readonly string[];
}

export interface OpcionesVerificacionVersionBanco {
  /** SHA-256 completo del JSON serializado del banco (si se calculó en Node/entorno de auditoría). */
  sha256Banco?: string;
  /** Huella estructural completa del banco incluyendo orden y contenido de los pasos. */
  firmaContenidoBanco?: string;
  /** Huella estructural de un ejercicio concreto incluyendo orden y contenido de sus pasos. */
  firmaContenidoEjercicio?: string;
  /** Identificador del ejercicio al verificar `firmaContenidoEjercicio`. */
  ejercicioId?: string;
}

export type ResultadoResolucionAliasP11B =
  | {
      resuelto: true;
      pasoId: string;
      aliasLegado: string;
      motivo: 'version_banco_verificada';
    }
  | {
      resuelto: false;
      pasoId: null;
      aliasLegado: string;
      motivo: 'version_banco_no_verificada' | 'alias_no_encontrado';
    };

export type ResultadoResolucionEvaluacionHistorica =
  | {
      estado: 'paso_id_estable';
      pasoId: string;
      pasoOrden: number;
      claveAgrupacion: string;
    }
  | {
      estado: 'alias_p11b_resuelto';
      pasoId: string;
      aliasLegado: string;
      pasoOrden: number;
      claveAgrupacion: string;
    }
  | {
      estado: 'alias_p11b_sin_verificar';
      pasoId: null;
      aliasLegado: string;
      pasoOrden: number;
      claveAgrupacion: string;
    }
  | {
      estado: 'historico_orden_resuelto';
      pasoId: string;
      pasoOrden: number;
      claveAgrupacion: string;
    }
  | {
      estado: 'historico_orden_sin_verificar';
      pasoId: null;
      pasoOrden: number;
      claveAgrupacion: string;
    };

const LEGACY_ALIAS_RE = /^[^:\s]+:p([1-9]\d*)$/;

function hashFNV1aSeed(str: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function hash128Determinista(payload: string): string {
  const rev = [...payload].reverse().join('');
  return (
    hashFNV1aSeed(payload, 0x811c9dc5) +
    hashFNV1aSeed(rev, 0x9e3779b9) +
    hashFNV1aSeed(payload, 0x85ebca6b) +
    hashFNV1aSeed(rev, 0xc2b2ae35)
  );
}

/**
 * Calcula la firma de contenido de un paso excluyendo explícitamente `orden`.
 * Sirve para emparejar un paso con su entrada registrada en el manifiesto y
 * detectar modificaciones editoriales o pasos sin correspondencia.
 */
export function calcularFirmaContenidoPasoOperaciones(paso: PasoResolucion): string {
  const canonico = JSON.stringify([
    paso.regla,
    paso.nivel,
    paso.categoria_error,
    paso.expresion_latex,
    paso.expresion_texto,
    paso.expresion_sympy ?? null,
    paso.por_que,
    paso.por_que_no,
    paso.camino_alternativo
      ? [
          paso.camino_alternativo.titulo,
          paso.camino_alternativo.expresion_latex,
          paso.camino_alternativo.expresion_texto,
          paso.camino_alternativo.nota,
        ]
      : null,
  ]);
  return 'fp-' + hash128Determinista(canonico);
}

/**
 * Calcula la huella estructural de un ejercicio incluyendo explícitamente
 * el orden y el contenido completo de sus pasos. A diferencia de
 * `banco_ref.firma_ids`, esta huella cambia si se reordena, inserta, elimina
 * o edita cualquier paso.
 */
export function calcularFirmaContenidoEjercicioOperaciones(
  ejercicio: Pick<EjercicioCombinado, 'id' | 'pasos'>
): string {
  const ordenados = [...ejercicio.pasos]
    .sort((a, b) => a.orden - b.orden)
    .map((p) => `${p.orden}:${calcularFirmaContenidoPasoOperaciones(p)}`);
  return (
    'fe-' +
    hash128Determinista(
      `${ejercicio.id}::${ejercicio.pasos.length}::${ordenados.join('|')}`
    )
  );
}

/**
 * Calcula la huella estructural completa del banco en formato compatible con
 * navegador y Node (sin depender de `node:crypto`).
 * A diferencia de `banco_ref.firma_ids`, detecta cualquier reordenación o
 * modificación de pasos.
 */
export function calcularFirmaContenidoBancoOperaciones(
  ejercicios: readonly Pick<EjercicioCombinado, 'id' | 'pasos'>[]
): string {
  const ordenados = [...ejercicios]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((ej) => `${ej.id}=${calcularFirmaContenidoEjercicioOperaciones(ej)}`);
  return 'fb-' + hash128Determinista(`${ordenados.length}::${ordenados.join('\n')}`);
}

export const PASOS_OPERACIONES_POR_EJERCICIO: Readonly<
  Record<string, readonly EntradaManifiestoPaso[]>
> = Object.freeze({
  "P6-001": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-001:s-fcc29b51431c', firmaContenido: 'fp-fcc29b51431c0c7d2bcaf21fbd079809', aliasLegadoP11B: 'P6-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-001:s-c30934b7e388', firmaContenido: 'fp-c30934b7e38841eba8f20ae9827974df', aliasLegadoP11B: 'P6-001:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-001:s-8a0a475c4ea8', firmaContenido: 'fp-8a0a475c4ea81d4c7b0abf2aa5dae260', aliasLegadoP11B: 'P6-001:p3', ordenOriginal: 3 }),
  ]),
  "P6-002": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-002:s-f914d498e33d', firmaContenido: 'fp-f914d498e33d73c4ce159f1e908d7960', aliasLegadoP11B: 'P6-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-002:s-379d379e5949', firmaContenido: 'fp-379d379e5949a8ace0d8a6b0618a3420', aliasLegadoP11B: 'P6-002:p2', ordenOriginal: 2 }),
  ]),
  "P6-003": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-003:s-52026f080a4a', firmaContenido: 'fp-52026f080a4a6b3253bbdc22dcef8036', aliasLegadoP11B: 'P6-003:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-003:s-1174572fad02', firmaContenido: 'fp-1174572fad022e936363dc2522e20207', aliasLegadoP11B: 'P6-003:p2', ordenOriginal: 2 }),
  ]),
  "P6-004": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-004:s-796996bf5770', firmaContenido: 'fp-796996bf577090e372530f09740bbaf7', aliasLegadoP11B: 'P6-004:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-004:s-90c8111d320c', firmaContenido: 'fp-90c8111d320cee3d46d22d3fe1d69ae1', aliasLegadoP11B: 'P6-004:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-004:s-3ab4d869f878', firmaContenido: 'fp-3ab4d869f8784e1d2d886dc745f87dc9', aliasLegadoP11B: 'P6-004:p3', ordenOriginal: 3 }),
  ]),
  "P6-005": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-005:s-33ebde5396b3', firmaContenido: 'fp-33ebde5396b317ffc9c9f709d213b643', aliasLegadoP11B: 'P6-005:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-005:s-0dcd9624f914', firmaContenido: 'fp-0dcd9624f9142e6c183a96a63b945bc8', aliasLegadoP11B: 'P6-005:p2', ordenOriginal: 2 }),
  ]),
  "P6-006": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-006:s-8ec4478067d1', firmaContenido: 'fp-8ec4478067d145f08d385f6eea7ce784', aliasLegadoP11B: 'P6-006:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-006:s-d8b168aec3b9', firmaContenido: 'fp-d8b168aec3b96ad00fc93d4c0415b824', aliasLegadoP11B: 'P6-006:p2', ordenOriginal: 2 }),
  ]),
  "P6-007": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-007:s-48a6ed04ee66', firmaContenido: 'fp-48a6ed04ee66b43c0066b9fe4a5a8228', aliasLegadoP11B: 'P6-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-007:s-056d6f857572', firmaContenido: 'fp-056d6f857572b3bd23d7db2756d6e901', aliasLegadoP11B: 'P6-007:p2', ordenOriginal: 2 }),
  ]),
  "P6-008": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-008:s-fc902ba04def', firmaContenido: 'fp-fc902ba04def29d4173715724d0ccf90', aliasLegadoP11B: 'P6-008:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-008:s-1fc4bfc5fee1', firmaContenido: 'fp-1fc4bfc5fee17c15f1258b97695988a9', aliasLegadoP11B: 'P6-008:p2', ordenOriginal: 2 }),
  ]),
  "P6-009": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-009:s-e7415eee355f', firmaContenido: 'fp-e7415eee355fbc9ec5d908c01ea745ba', aliasLegadoP11B: 'P6-009:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-009:s-5596181e53bb', firmaContenido: 'fp-5596181e53bb6ce810b7275ce213675c', aliasLegadoP11B: 'P6-009:p2', ordenOriginal: 2 }),
  ]),
  "P6-010": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-010:s-e93f6185e3d2', firmaContenido: 'fp-e93f6185e3d26e9d70a773671eb5b6a1', aliasLegadoP11B: 'P6-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-010:s-1e692056e97a', firmaContenido: 'fp-1e692056e97ab8880312e95409173204', aliasLegadoP11B: 'P6-010:p2', ordenOriginal: 2 }),
  ]),
  "P6-011": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-011:s-4dccadbb7456', firmaContenido: 'fp-4dccadbb745696f7bc4360457ab3b5cb', aliasLegadoP11B: 'P6-011:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-011:s-4c237ae5c4ba', firmaContenido: 'fp-4c237ae5c4ba38a1fe1ff0a36ca50115', aliasLegadoP11B: 'P6-011:p2', ordenOriginal: 2 }),
  ]),
  "P6-012": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-012:s-86a320b6d787', firmaContenido: 'fp-86a320b6d7874a8057dbff3ce20afd6c', aliasLegadoP11B: 'P6-012:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-012:s-aa5d91026e1e', firmaContenido: 'fp-aa5d91026e1e246cd257361ce8795668', aliasLegadoP11B: 'P6-012:p2', ordenOriginal: 2 }),
  ]),
  "P6-013": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-013:s-e5eb76cdba94', firmaContenido: 'fp-e5eb76cdba94a609fd3d525be209441d', aliasLegadoP11B: 'P6-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-013:s-52810f288fa2', firmaContenido: 'fp-52810f288fa2e4e637ae2e7adefeb842', aliasLegadoP11B: 'P6-013:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-013:s-641598f082aa', firmaContenido: 'fp-641598f082aa802ef4baddde352ab6ba', aliasLegadoP11B: 'P6-013:p3', ordenOriginal: 3 }),
  ]),
  "P6-014": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-014:s-1ff719e15414', firmaContenido: 'fp-1ff719e15414dcf9256432dbd7f3873d', aliasLegadoP11B: 'P6-014:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-014:s-73152ce8b835', firmaContenido: 'fp-73152ce8b8350b06e2339f36ea2896ca', aliasLegadoP11B: 'P6-014:p2', ordenOriginal: 2 }),
  ]),
  "P6-015": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-015:s-014ea9dee0a5', firmaContenido: 'fp-014ea9dee0a516f4b8afa77ce7b96d30', aliasLegadoP11B: 'P6-015:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-015:s-32a6f4833726', firmaContenido: 'fp-32a6f48337264dcff3b0e04999bc8353', aliasLegadoP11B: 'P6-015:p2', ordenOriginal: 2 }),
  ]),
  "P6-016": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-016:s-761b737319b9', firmaContenido: 'fp-761b737319b9ee17fb85d25994fc5fbb', aliasLegadoP11B: 'P6-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-016:s-b2fcd016ac4a', firmaContenido: 'fp-b2fcd016ac4a3f189cac10f8ec60ccdc', aliasLegadoP11B: 'P6-016:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-016:s-b48a06f15a10', firmaContenido: 'fp-b48a06f15a109895af3cef07128b5979', aliasLegadoP11B: 'P6-016:p3', ordenOriginal: 3 }),
  ]),
  "P6-017": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-017:s-c0d370b9073a', firmaContenido: 'fp-c0d370b9073a6a855a78490f9c07e411', aliasLegadoP11B: 'P6-017:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-017:s-2b2720af73c0', firmaContenido: 'fp-2b2720af73c08803dbe763e91cf158c7', aliasLegadoP11B: 'P6-017:p2', ordenOriginal: 2 }),
  ]),
  "P6-018": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-018:s-e1b1535600f1', firmaContenido: 'fp-e1b1535600f1a3e66293dde890237eca', aliasLegadoP11B: 'P6-018:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-018:s-d92cfa5ed16f', firmaContenido: 'fp-d92cfa5ed16f6fac0c9c85bc2620bd10', aliasLegadoP11B: 'P6-018:p2', ordenOriginal: 2 }),
  ]),
  "P6-019": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-019:s-4441a9836708', firmaContenido: 'fp-4441a9836708471700b77ddd24173473', aliasLegadoP11B: 'P6-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-019:s-b8857611f354', firmaContenido: 'fp-b8857611f3540a516fdd9f33f69e413d', aliasLegadoP11B: 'P6-019:p2', ordenOriginal: 2 }),
  ]),
  "P6-020": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-020:s-940f16fdb34e', firmaContenido: 'fp-940f16fdb34ef151d99d10eb5ba62d8d', aliasLegadoP11B: 'P6-020:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-020:s-3f0d07d69bc1', firmaContenido: 'fp-3f0d07d69bc13338ac8a63ec7bc2867c', aliasLegadoP11B: 'P6-020:p2', ordenOriginal: 2 }),
  ]),
  "P6-021": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-021:s-bb188431557e', firmaContenido: 'fp-bb188431557ed6c1b87a3423c6cbc875', aliasLegadoP11B: 'P6-021:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-021:s-455bf4a65a86', firmaContenido: 'fp-455bf4a65a86ccc8d4860f5c794c529c', aliasLegadoP11B: 'P6-021:p2', ordenOriginal: 2 }),
  ]),
  "P6-022": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-022:s-185c884319f5', firmaContenido: 'fp-185c884319f515cf1384f1d5020370ab', aliasLegadoP11B: 'P6-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-022:s-31e6f66b9731', firmaContenido: 'fp-31e6f66b97317d3f9c51b99d3dae41b3', aliasLegadoP11B: 'P6-022:p2', ordenOriginal: 2 }),
  ]),
  "P6-023": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-023:s-f9d0fe208934', firmaContenido: 'fp-f9d0fe208934743c0e46ed2a7eaf1ab0', aliasLegadoP11B: 'P6-023:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-023:s-a7ed30f1c902', firmaContenido: 'fp-a7ed30f1c902f8d12e6ea08b4b0c653d', aliasLegadoP11B: 'P6-023:p2', ordenOriginal: 2 }),
  ]),
  "P6-024": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-024:s-480547e4f909', firmaContenido: 'fp-480547e4f909cb12e1db3ece437db88e', aliasLegadoP11B: 'P6-024:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-024:s-1cfa89c2c53c', firmaContenido: 'fp-1cfa89c2c53c322c302077fcba3ca3c8', aliasLegadoP11B: 'P6-024:p2', ordenOriginal: 2 }),
  ]),
  "P6-025": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-025:s-db928f884f7f', firmaContenido: 'fp-db928f884f7f0cd2c72c3466c698b156', aliasLegadoP11B: 'P6-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-025:s-7e5e66bba295', firmaContenido: 'fp-7e5e66bba295f4b78705bf155621c74b', aliasLegadoP11B: 'P6-025:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-025:s-a39ddb02e9bf', firmaContenido: 'fp-a39ddb02e9bf1218299e7a9866b93834', aliasLegadoP11B: 'P6-025:p3', ordenOriginal: 3 }),
  ]),
  "P6-026": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-026:s-b9a5cda87dd8', firmaContenido: 'fp-b9a5cda87dd8c0e4dc87917e264a1320', aliasLegadoP11B: 'P6-026:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-026:s-825210848098', firmaContenido: 'fp-82521084809881d679657aa64116e34a', aliasLegadoP11B: 'P6-026:p2', ordenOriginal: 2 }),
  ]),
  "P6-027": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-027:s-4b649b6857b4', firmaContenido: 'fp-4b649b6857b4cf9e98a04b4a5a08902a', aliasLegadoP11B: 'P6-027:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-027:s-960d367326ba', firmaContenido: 'fp-960d367326baddbf821d98a1b4749033', aliasLegadoP11B: 'P6-027:p2', ordenOriginal: 2 }),
  ]),
  "P6-028": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-028:s-7c5b83b4fc00', firmaContenido: 'fp-7c5b83b4fc00c77aca66bcba22ccd93e', aliasLegadoP11B: 'P6-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-028:s-11c746438497', firmaContenido: 'fp-11c746438497215fafe5759911f932ab', aliasLegadoP11B: 'P6-028:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-028:s-bc873bea2474', firmaContenido: 'fp-bc873bea24744d5e36a3249857606282', aliasLegadoP11B: 'P6-028:p3', ordenOriginal: 3 }),
  ]),
  "P6-029": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-029:s-538ae3ea9375', firmaContenido: 'fp-538ae3ea9375764e78c0e4309fcfb74a', aliasLegadoP11B: 'P6-029:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-029:s-d023bd121030', firmaContenido: 'fp-d023bd1210302bfc1d897dd0ed380ca8', aliasLegadoP11B: 'P6-029:p2', ordenOriginal: 2 }),
  ]),
  "P6-030": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-030:s-18a9be5179bb', firmaContenido: 'fp-18a9be5179bbe62152f170339eba380d', aliasLegadoP11B: 'P6-030:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-030:s-21ffb7a8b6f2', firmaContenido: 'fp-21ffb7a8b6f202f6db32da5e1dcb2b6a', aliasLegadoP11B: 'P6-030:p2', ordenOriginal: 2 }),
  ]),
  "P6-031": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-031:s-8fbb349bf4b9', firmaContenido: 'fp-8fbb349bf4b92f075251c1d5d73af60b', aliasLegadoP11B: 'P6-031:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-031:s-6175bcdfa2fd', firmaContenido: 'fp-6175bcdfa2fd0bb3998e7389dbfef097', aliasLegadoP11B: 'P6-031:p2', ordenOriginal: 2 }),
  ]),
  "P6-032": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-032:s-05baca632b6c', firmaContenido: 'fp-05baca632b6c9377ec56794d4fa74873', aliasLegadoP11B: 'P6-032:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-032:s-9d085fc316c1', firmaContenido: 'fp-9d085fc316c13b3772958f8938cdf70b', aliasLegadoP11B: 'P6-032:p2', ordenOriginal: 2 }),
  ]),
  "P6-033": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-033:s-fa0093480bde', firmaContenido: 'fp-fa0093480bde96ec7c7a81962d390d88', aliasLegadoP11B: 'P6-033:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-033:s-d631933c89fe', firmaContenido: 'fp-d631933c89fe8aba113f9a5afe36036e', aliasLegadoP11B: 'P6-033:p2', ordenOriginal: 2 }),
  ]),
  "P6-034": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-034:s-e07e7a407b7d', firmaContenido: 'fp-e07e7a407b7dfa7259196f428edda9f6', aliasLegadoP11B: 'P6-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-034:s-def0bef12420', firmaContenido: 'fp-def0bef1242095e158e330d3a0364655', aliasLegadoP11B: 'P6-034:p2', ordenOriginal: 2 }),
  ]),
  "P6-035": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-035:s-cfef286775d5', firmaContenido: 'fp-cfef286775d599f34c8f34a57fb84dbf', aliasLegadoP11B: 'P6-035:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-035:s-b66ffb42e078', firmaContenido: 'fp-b66ffb42e0785a84f82996cc1de715c0', aliasLegadoP11B: 'P6-035:p2', ordenOriginal: 2 }),
  ]),
  "P6-036": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-036:s-1760f0a03304', firmaContenido: 'fp-1760f0a03304f34a7dd1938201d815e6', aliasLegadoP11B: 'P6-036:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-036:s-202938143873', firmaContenido: 'fp-202938143873da4eb6874f867a07c4ca', aliasLegadoP11B: 'P6-036:p2', ordenOriginal: 2 }),
  ]),
  "P6-037": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-037:s-a99f4f66e8cc', firmaContenido: 'fp-a99f4f66e8cc0200530cf8d896b9e5bc', aliasLegadoP11B: 'P6-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-037:s-9fb54154b366', firmaContenido: 'fp-9fb54154b3667512e1529b7a3afde5be', aliasLegadoP11B: 'P6-037:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-037:s-2868f06c4c18', firmaContenido: 'fp-2868f06c4c1864ee7334326232a2515a', aliasLegadoP11B: 'P6-037:p3', ordenOriginal: 3 }),
  ]),
  "P6-038": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-038:s-75eb1d075a61', firmaContenido: 'fp-75eb1d075a61806b74b319d51a6c0cbf', aliasLegadoP11B: 'P6-038:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-038:s-43750f07dc21', firmaContenido: 'fp-43750f07dc21c1ab9776fe5dd82f44b7', aliasLegadoP11B: 'P6-038:p2', ordenOriginal: 2 }),
  ]),
  "P6-039": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-039:s-99b17db615fa', firmaContenido: 'fp-99b17db615face941c2e7b784130e300', aliasLegadoP11B: 'P6-039:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-039:s-680af8b74dea', firmaContenido: 'fp-680af8b74dea44ab867d1a053efa8bff', aliasLegadoP11B: 'P6-039:p2', ordenOriginal: 2 }),
  ]),
  "P6-040": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-040:s-da16d444b21d', firmaContenido: 'fp-da16d444b21d27a8571b7302c929a964', aliasLegadoP11B: 'P6-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-040:s-3986c8d91938', firmaContenido: 'fp-3986c8d919382019f2169b0321f35f9d', aliasLegadoP11B: 'P6-040:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-040:s-b0ea89ae1166', firmaContenido: 'fp-b0ea89ae11663066906a66f020c1805a', aliasLegadoP11B: 'P6-040:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-001": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-001:s-03f4765ea22d', firmaContenido: 'fp-03f4765ea22d3a7cb1a2a2309642ba68', aliasLegadoP11B: '1ESO-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-001:s-80f2b6bf39d3', firmaContenido: 'fp-80f2b6bf39d3ce3bb3f7ce91a6c85d8f', aliasLegadoP11B: '1ESO-001:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-001:s-ecfb75aa9fb8', firmaContenido: 'fp-ecfb75aa9fb857322d877ba0e99eed7e', aliasLegadoP11B: '1ESO-001:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-002": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-002:s-60d60a580ad5', firmaContenido: 'fp-60d60a580ad5b3c235d98542ea818c1e', aliasLegadoP11B: '1ESO-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-002:s-df3e26c20007', firmaContenido: 'fp-df3e26c200077700a8aa7e34fb148bbc', aliasLegadoP11B: '1ESO-002:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-002:s-39e7f28bb9e7', firmaContenido: 'fp-39e7f28bb9e7358f25b834457c2801bb', aliasLegadoP11B: '1ESO-002:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-003": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-003:s-a7ae1da3eb60', firmaContenido: 'fp-a7ae1da3eb601ebf81a336352df72bb3', aliasLegadoP11B: '1ESO-003:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-003:s-e9a2cc776608', firmaContenido: 'fp-e9a2cc776608255b937c5155ff80be97', aliasLegadoP11B: '1ESO-003:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-003:s-f914da8d42f3', firmaContenido: 'fp-f914da8d42f39d715457be53522278bd', aliasLegadoP11B: '1ESO-003:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-004": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-004:s-b704ecf16140', firmaContenido: 'fp-b704ecf16140c2816b286a8b14a992ed', aliasLegadoP11B: '1ESO-004:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-004:s-51c4de211090', firmaContenido: 'fp-51c4de2110905dfdffe6a3a797748cb1', aliasLegadoP11B: '1ESO-004:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-005": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-005:s-2237ccae144d', firmaContenido: 'fp-2237ccae144d7a586d3302fc15ec4664', aliasLegadoP11B: '1ESO-005:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-005:s-447a67138533', firmaContenido: 'fp-447a67138533dc6fd8c47ce5ce4fb9b3', aliasLegadoP11B: '1ESO-005:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-006": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-006:s-3e6ffc943875', firmaContenido: 'fp-3e6ffc9438750008f05916e65502afec', aliasLegadoP11B: '1ESO-006:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-006:s-1b632e7d1311', firmaContenido: 'fp-1b632e7d1311edc5b3282b0766f8c461', aliasLegadoP11B: '1ESO-006:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-006:s-bf27b9b00bc1', firmaContenido: 'fp-bf27b9b00bc1571cde22f88a34eb5d08', aliasLegadoP11B: '1ESO-006:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-007": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-007:s-2233c6f4c97c', firmaContenido: 'fp-2233c6f4c97cd1109ae0c8c2c405aa6c', aliasLegadoP11B: '1ESO-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-007:s-e03e9bc7489b', firmaContenido: 'fp-e03e9bc7489b3423c525b39da12b5bd7', aliasLegadoP11B: '1ESO-007:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-008": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-008:s-ed7d5e36fd0b', firmaContenido: 'fp-ed7d5e36fd0bbd60e0a4601c04581e74', aliasLegadoP11B: '1ESO-008:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-008:s-cb456404a691', firmaContenido: 'fp-cb456404a6912e60a8bcd756a846cbdc', aliasLegadoP11B: '1ESO-008:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-009": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-009:s-8b52bf53e4c8', firmaContenido: 'fp-8b52bf53e4c8bf1f87d0ef29d4629d03', aliasLegadoP11B: '1ESO-009:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-009:s-e659594176b7', firmaContenido: 'fp-e659594176b70f3d4ddbed470a96d081', aliasLegadoP11B: '1ESO-009:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-010": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-010:s-56016b2a2e57', firmaContenido: 'fp-56016b2a2e57d87ab7ebeaec7041148e', aliasLegadoP11B: '1ESO-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-010:s-82c018695d1b', firmaContenido: 'fp-82c018695d1b46bdb3f6002765b782e1', aliasLegadoP11B: '1ESO-010:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-010:s-be7b03e7850c', firmaContenido: 'fp-be7b03e7850c932372fbd4e588edb657', aliasLegadoP11B: '1ESO-010:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-011": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-011:s-119fe5a38627', firmaContenido: 'fp-119fe5a38627e9b7210e90e59cdeeff3', aliasLegadoP11B: '1ESO-011:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-011:s-b47027bb143d', firmaContenido: 'fp-b47027bb143d5dc71bb7c3019d802eb3', aliasLegadoP11B: '1ESO-011:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-011:s-f38c178ab76b', firmaContenido: 'fp-f38c178ab76b50e2bac00afc5a57ac16', aliasLegadoP11B: '1ESO-011:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-012": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-012:s-202afc81b29f', firmaContenido: 'fp-202afc81b29f2bc1faba34b3bfb6672d', aliasLegadoP11B: '1ESO-012:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-012:s-a6dfe9249d79', firmaContenido: 'fp-a6dfe9249d7925645e9c3f02a55488b0', aliasLegadoP11B: '1ESO-012:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-013": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-013:s-a0cb2b7dc536', firmaContenido: 'fp-a0cb2b7dc5362da1692ac08bda1a7435', aliasLegadoP11B: '1ESO-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-013:s-3a3276fa2e3a', firmaContenido: 'fp-3a3276fa2e3a11d4deb1197474eb9a10', aliasLegadoP11B: '1ESO-013:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-014": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-014:s-5b509c85c960', firmaContenido: 'fp-5b509c85c96017d16c228a0b88ece27d', aliasLegadoP11B: '1ESO-014:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-014:s-cf61b70c919e', firmaContenido: 'fp-cf61b70c919ef7d27860f81ed0682bbe', aliasLegadoP11B: '1ESO-014:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-014:s-4d70079ac444', firmaContenido: 'fp-4d70079ac4442268d4ef4608bd42e574', aliasLegadoP11B: '1ESO-014:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-015": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-015:s-28badedf5850', firmaContenido: 'fp-28badedf5850a3ebd9b97c71589ef507', aliasLegadoP11B: '1ESO-015:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-015:s-8f499b15a5dd', firmaContenido: 'fp-8f499b15a5dd99051f55466f74edc1c1', aliasLegadoP11B: '1ESO-015:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-016": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-016:s-ca70250a7dd2', firmaContenido: 'fp-ca70250a7dd238a8be9fb1ace1f5b63c', aliasLegadoP11B: '1ESO-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-016:s-fcbf2f14cffa', firmaContenido: 'fp-fcbf2f14cffa0018e5fa990afd99057c', aliasLegadoP11B: '1ESO-016:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-017": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-017:s-2965d808b1a1', firmaContenido: 'fp-2965d808b1a101d432b3c34ecdaf69e0', aliasLegadoP11B: '1ESO-017:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-017:s-14052a8f9812', firmaContenido: 'fp-14052a8f9812bf1becee4e41a3d1879f', aliasLegadoP11B: '1ESO-017:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-018": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-018:s-e7f3eb707a0e', firmaContenido: 'fp-e7f3eb707a0e67acbdf6fe229337a8a8', aliasLegadoP11B: '1ESO-018:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-018:s-4d93615b5ff8', firmaContenido: 'fp-4d93615b5ff86597ed6d9339049b48db', aliasLegadoP11B: '1ESO-018:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-018:s-91cdaaf55f96', firmaContenido: 'fp-91cdaaf55f96a0715f16eb7b034fc5b5', aliasLegadoP11B: '1ESO-018:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-019": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-019:s-6c2538becb8d', firmaContenido: 'fp-6c2538becb8decbe3a7efc7cefb205ba', aliasLegadoP11B: '1ESO-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-019:s-6e32777ed001', firmaContenido: 'fp-6e32777ed0017b3267c650b8c9dc3436', aliasLegadoP11B: '1ESO-019:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-020": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-020:s-d69c8d0c7ff1', firmaContenido: 'fp-d69c8d0c7ff18b3eebe3a4eac678a772', aliasLegadoP11B: '1ESO-020:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-020:s-666cd46d6b8b', firmaContenido: 'fp-666cd46d6b8ba52d7150050f3a621b29', aliasLegadoP11B: '1ESO-020:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-021": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-021:s-2c058c0c7d87', firmaContenido: 'fp-2c058c0c7d8755220aef4fd6cc855366', aliasLegadoP11B: '1ESO-021:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-021:s-2987b381c0e3', firmaContenido: 'fp-2987b381c0e39ffdc01c08a71d49b369', aliasLegadoP11B: '1ESO-021:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-022": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-022:s-fe3e49062cd5', firmaContenido: 'fp-fe3e49062cd5c230302a83e4aabf57e4', aliasLegadoP11B: '1ESO-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-022:s-162512d9bed7', firmaContenido: 'fp-162512d9bed7f21905860c43d2ec4905', aliasLegadoP11B: '1ESO-022:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-022:s-c900e44236ef', firmaContenido: 'fp-c900e44236efdffe03767194fd11835a', aliasLegadoP11B: '1ESO-022:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-023": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-023:s-889166c13896', firmaContenido: 'fp-889166c13896bb59d9b46433f3806515', aliasLegadoP11B: '1ESO-023:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-023:s-697be33b655e', firmaContenido: 'fp-697be33b655e866fa7ed6dd9ff271343', aliasLegadoP11B: '1ESO-023:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-024": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-024:s-063ae9bd6361', firmaContenido: 'fp-063ae9bd636181b99d16b5b3bd35e85d', aliasLegadoP11B: '1ESO-024:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-024:s-1fcaff6852a4', firmaContenido: 'fp-1fcaff6852a440bcab68f83a7ba4d558', aliasLegadoP11B: '1ESO-024:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-025": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-025:s-1e3f08500f29', firmaContenido: 'fp-1e3f08500f290932a61f391ed745125e', aliasLegadoP11B: '1ESO-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-025:s-600f0c50c235', firmaContenido: 'fp-600f0c50c2350c1800824856efd47bec', aliasLegadoP11B: '1ESO-025:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-026": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-026:s-109b9d39690a', firmaContenido: 'fp-109b9d39690a7051ccc2e9230cc9283d', aliasLegadoP11B: '1ESO-026:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-026:s-31bbe638bf09', firmaContenido: 'fp-31bbe638bf0919f81952f49216ae4524', aliasLegadoP11B: '1ESO-026:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-026:s-5071ae2342e0', firmaContenido: 'fp-5071ae2342e0d6c719aeefe95911cf1b', aliasLegadoP11B: '1ESO-026:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-027": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-027:s-a0aeb680d4a4', firmaContenido: 'fp-a0aeb680d4a4243024bad0721e6f3ae4', aliasLegadoP11B: '1ESO-027:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-027:s-d166f8162d01', firmaContenido: 'fp-d166f8162d01af9a509040a06fe8c9f6', aliasLegadoP11B: '1ESO-027:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-027:s-297d68e8049c', firmaContenido: 'fp-297d68e8049c86c81ddb07b20af5fd8c', aliasLegadoP11B: '1ESO-027:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-028": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-028:s-077ae0d9d6c1', firmaContenido: 'fp-077ae0d9d6c1803996ed0da31cdb4fe5', aliasLegadoP11B: '1ESO-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-028:s-4ee16bd99d1d', firmaContenido: 'fp-4ee16bd99d1db18d9cca7aa789cc8b41', aliasLegadoP11B: '1ESO-028:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-029": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-029:s-efb9df0e3515', firmaContenido: 'fp-efb9df0e3515f218a51816a430c49804', aliasLegadoP11B: '1ESO-029:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-029:s-b48f0d3f79f3', firmaContenido: 'fp-b48f0d3f79f3634b0ed5078113310e4f', aliasLegadoP11B: '1ESO-029:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-030": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-030:s-ab5d25b583de', firmaContenido: 'fp-ab5d25b583dea7c593f6f4b7608ad829', aliasLegadoP11B: '1ESO-030:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-030:s-e884e2914c91', firmaContenido: 'fp-e884e2914c912cf52547dc2719be9049', aliasLegadoP11B: '1ESO-030:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-030:s-a6bedc04fc44', firmaContenido: 'fp-a6bedc04fc442baa1798c21ec934d98e', aliasLegadoP11B: '1ESO-030:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-031": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-031:s-3602813274db', firmaContenido: 'fp-3602813274dba71862254a34304a1924', aliasLegadoP11B: '1ESO-031:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-031:s-832ceae5a991', firmaContenido: 'fp-832ceae5a99114f5a55f0d5f3a7d7321', aliasLegadoP11B: '1ESO-031:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-032": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-032:s-8101d0108995', firmaContenido: 'fp-8101d0108995ac2e07c58c6a533e19a2', aliasLegadoP11B: '1ESO-032:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-032:s-f7871a70817d', firmaContenido: 'fp-f7871a70817df9ac8311de4e568c9320', aliasLegadoP11B: '1ESO-032:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-033": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-033:s-4c9155257b64', firmaContenido: 'fp-4c9155257b64027d58e6a88f3f8ee7a9', aliasLegadoP11B: '1ESO-033:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-033:s-a21af6933e6e', firmaContenido: 'fp-a21af6933e6e7d7f06fd4e1114565733', aliasLegadoP11B: '1ESO-033:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-034": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-034:s-56d582e077bb', firmaContenido: 'fp-56d582e077bbd8e67253179a768c29ea', aliasLegadoP11B: '1ESO-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-034:s-3196362ae5d3', firmaContenido: 'fp-3196362ae5d3df309dee6024b1bd4cac', aliasLegadoP11B: '1ESO-034:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-034:s-d32a66e1115d', firmaContenido: 'fp-d32a66e1115dd8d5c2fdcdff76d22461', aliasLegadoP11B: '1ESO-034:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-035": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-035:s-b1097d14dbe5', firmaContenido: 'fp-b1097d14dbe5188ed3faf4be4ad223c2', aliasLegadoP11B: '1ESO-035:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-035:s-bfbb0816f6d0', firmaContenido: 'fp-bfbb0816f6d018568c4ebc3c9c02d022', aliasLegadoP11B: '1ESO-035:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-036": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-036:s-dc1e395606d2', firmaContenido: 'fp-dc1e395606d2e056c91a7068670641da', aliasLegadoP11B: '1ESO-036:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-036:s-a0e39fd82614', firmaContenido: 'fp-a0e39fd826143f80f919840273dc8ef4', aliasLegadoP11B: '1ESO-036:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-037": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-037:s-90789a60a77e', firmaContenido: 'fp-90789a60a77eed5057a5549ad161a594', aliasLegadoP11B: '1ESO-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-037:s-07b340be1070', firmaContenido: 'fp-07b340be10700dac8ac1fecc378e6248', aliasLegadoP11B: '1ESO-037:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-038": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-038:s-cfaf65fbf6e8', firmaContenido: 'fp-cfaf65fbf6e8e84f017d4ced865c782b', aliasLegadoP11B: '1ESO-038:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-038:s-3d0b1902426b', firmaContenido: 'fp-3d0b1902426b83c88b0c852ccb9bba84', aliasLegadoP11B: '1ESO-038:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-038:s-12d5188387a7', firmaContenido: 'fp-12d5188387a7123fc790b65d1664635b', aliasLegadoP11B: '1ESO-038:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-039": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-039:s-5902a90f49a0', firmaContenido: 'fp-5902a90f49a0b2eb0c292b851b29d2d7', aliasLegadoP11B: '1ESO-039:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-039:s-fdb3c6f16c15', firmaContenido: 'fp-fdb3c6f16c15112dab3505576d5d8121', aliasLegadoP11B: '1ESO-039:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-040": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-040:s-174b7748fdf9', firmaContenido: 'fp-174b7748fdf986d2fa40d21207edf75e', aliasLegadoP11B: '1ESO-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-040:s-25ce1934b5d9', firmaContenido: 'fp-25ce1934b5d9f564d73066269e4dbd60', aliasLegadoP11B: '1ESO-040:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-041": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-041:s-36d9db864074', firmaContenido: 'fp-36d9db86407480749e6e7e8052a5c810', aliasLegadoP11B: '1ESO-041:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-041:s-cf65acb36576', firmaContenido: 'fp-cf65acb36576676705c839e539d22fa3', aliasLegadoP11B: '1ESO-041:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-042": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-042:s-ff33936f83e9', firmaContenido: 'fp-ff33936f83e95083f7fe8b2510dac6ff', aliasLegadoP11B: '1ESO-042:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-042:s-6d0cbca7c0df', firmaContenido: 'fp-6d0cbca7c0df453b4c8f186991a0479f', aliasLegadoP11B: '1ESO-042:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-042:s-fa650eedcd31', firmaContenido: 'fp-fa650eedcd31e0719c65fb835f996fb5', aliasLegadoP11B: '1ESO-042:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-043": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-043:s-fc378ba29901', firmaContenido: 'fp-fc378ba29901d07a3c662060c0c8da0e', aliasLegadoP11B: '1ESO-043:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-043:s-71a5d5fdfe41', firmaContenido: 'fp-71a5d5fdfe4192758e8a90bf7fe712d9', aliasLegadoP11B: '1ESO-043:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-043:s-917cd4228f7c', firmaContenido: 'fp-917cd4228f7c0b62e97a31748f712696', aliasLegadoP11B: '1ESO-043:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-044": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-044:s-a234f01f5506', firmaContenido: 'fp-a234f01f55064fe37bdad46d9bcaeebf', aliasLegadoP11B: '1ESO-044:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-044:s-5fa9dd8a3167', firmaContenido: 'fp-5fa9dd8a31677b3257ab8a405b721986', aliasLegadoP11B: '1ESO-044:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-045": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-045:s-e211624d71b9', firmaContenido: 'fp-e211624d71b9023d561625279eacd439', aliasLegadoP11B: '1ESO-045:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-045:s-f8fdf84cf632', firmaContenido: 'fp-f8fdf84cf632fcd4eb2e7762191e5b18', aliasLegadoP11B: '1ESO-045:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-046": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-046:s-f48a777b7d51', firmaContenido: 'fp-f48a777b7d51ff17ae3425715d4f99d3', aliasLegadoP11B: '1ESO-046:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-046:s-cc456f3995bf', firmaContenido: 'fp-cc456f3995bf4c6df48edc5f965a5329', aliasLegadoP11B: '1ESO-046:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-046:s-9c63bc400698', firmaContenido: 'fp-9c63bc400698c5866f561cde68aa4ba2', aliasLegadoP11B: '1ESO-046:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-047": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-047:s-ce8ae225b161', firmaContenido: 'fp-ce8ae225b16167f5652a298f3c11f001', aliasLegadoP11B: '1ESO-047:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-047:s-c978ab31724c', firmaContenido: 'fp-c978ab31724cc451713e717b6d8f806d', aliasLegadoP11B: '1ESO-047:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-048": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-048:s-b304aacbcacd', firmaContenido: 'fp-b304aacbcacd3f0761450805b9bb36ab', aliasLegadoP11B: '1ESO-048:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-048:s-0fd51cf971d2', firmaContenido: 'fp-0fd51cf971d246091b8a2d2b09623575', aliasLegadoP11B: '1ESO-048:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-049": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-049:s-07f91670d9ee', firmaContenido: 'fp-07f91670d9eeb378fd1aa40ef484b6e4', aliasLegadoP11B: '1ESO-049:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-049:s-68f8315295e9', firmaContenido: 'fp-68f8315295e92544cad9ab20c1e84350', aliasLegadoP11B: '1ESO-049:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-050": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-050:s-3e8f0062d6c5', firmaContenido: 'fp-3e8f0062d6c5862810ec6340d43e3cdc', aliasLegadoP11B: '1ESO-050:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-050:s-fd2ea386100d', firmaContenido: 'fp-fd2ea386100d823810fe427080bcdbfc', aliasLegadoP11B: '1ESO-050:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-050:s-e8ccefc99289', firmaContenido: 'fp-e8ccefc99289c85d60d74447b66104b9', aliasLegadoP11B: '1ESO-050:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-051": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-051:s-db24f0404ba3', firmaContenido: 'fp-db24f0404ba3d5e0eca0aaee850b053c', aliasLegadoP11B: '1ESO-051:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-051:s-8920d2f6d084', firmaContenido: 'fp-8920d2f6d084f6069085a9342e88f78a', aliasLegadoP11B: '1ESO-051:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-052": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-052:s-7e15b7213be0', firmaContenido: 'fp-7e15b7213be0dbf191ccf853e5c8402d', aliasLegadoP11B: '1ESO-052:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-052:s-bcd9f841ef58', firmaContenido: 'fp-bcd9f841ef5860417df3cd139ed15e0d', aliasLegadoP11B: '1ESO-052:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-053": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-053:s-af1880eb78db', firmaContenido: 'fp-af1880eb78db182f17982a3d2d2bf84b', aliasLegadoP11B: '1ESO-053:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-053:s-447a67138533', firmaContenido: 'fp-447a67138533dc6fd8c47ce5ce4fb9b3', aliasLegadoP11B: '1ESO-053:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-054": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-054:s-7ab732746446', firmaContenido: 'fp-7ab7327464460cae2bb8e61e9230ae72', aliasLegadoP11B: '1ESO-054:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-054:s-5f87fe186eb5', firmaContenido: 'fp-5f87fe186eb520aa4005b496626149d6', aliasLegadoP11B: '1ESO-054:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-054:s-092466f9501b', firmaContenido: 'fp-092466f9501b2b51ebaeb90360aca485', aliasLegadoP11B: '1ESO-054:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-055": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-055:s-a25812ed1fe1', firmaContenido: 'fp-a25812ed1fe1025951ab5c43fc1dda5d', aliasLegadoP11B: '1ESO-055:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-055:s-a12ac511009e', firmaContenido: 'fp-a12ac511009e3b2592d45f7f98425099', aliasLegadoP11B: '1ESO-055:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-056": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-056:s-a600f0a4cac2', firmaContenido: 'fp-a600f0a4cac270965cd2a7966ac6ec22', aliasLegadoP11B: '1ESO-056:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-056:s-c9fb65d0c075', firmaContenido: 'fp-c9fb65d0c07591043f47d3cafc5dff40', aliasLegadoP11B: '1ESO-056:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-057": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-057:s-4d1f194e3982', firmaContenido: 'fp-4d1f194e398283e627f0457c983ae482', aliasLegadoP11B: '1ESO-057:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-057:s-dd46dff10865', firmaContenido: 'fp-dd46dff10865030dfe20f2d7d69d7571', aliasLegadoP11B: '1ESO-057:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-058": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-058:s-ee0f69597e01', firmaContenido: 'fp-ee0f69597e01ac6dd3f8234fcd92c249', aliasLegadoP11B: '1ESO-058:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-058:s-f5c8850f1d32', firmaContenido: 'fp-f5c8850f1d320bd3c26ad999d9972da7', aliasLegadoP11B: '1ESO-058:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-058:s-68ce1143d331', firmaContenido: 'fp-68ce1143d3310de7c9e2b2c138eabd4b', aliasLegadoP11B: '1ESO-058:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-059": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-059:s-f65c4e496526', firmaContenido: 'fp-f65c4e49652682bdfc4f1497d9d25c29', aliasLegadoP11B: '1ESO-059:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-059:s-3d3a7c1ede4e', firmaContenido: 'fp-3d3a7c1ede4e72061247b09822dab1a2', aliasLegadoP11B: '1ESO-059:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-059:s-70e03a5c459a', firmaContenido: 'fp-70e03a5c459aeaec80d52466776c2970', aliasLegadoP11B: '1ESO-059:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-060": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-060:s-1e2197358e92', firmaContenido: 'fp-1e2197358e92ef692e332bf3ecbb2255', aliasLegadoP11B: '1ESO-060:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-060:s-a1f93172967b', firmaContenido: 'fp-a1f93172967b3268c9a1b14c9387072c', aliasLegadoP11B: '1ESO-060:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-061": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-061:s-6125a86db12a', firmaContenido: 'fp-6125a86db12aebcd02e3b907b0b400a9', aliasLegadoP11B: '1ESO-061:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-061:s-b5c086d86b7e', firmaContenido: 'fp-b5c086d86b7e3748dd25e70e0e2ab5cc', aliasLegadoP11B: '1ESO-061:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-062": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-062:s-7c46b2b7141f', firmaContenido: 'fp-7c46b2b7141f9afbf6cb4e21b0d55277', aliasLegadoP11B: '1ESO-062:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-062:s-ef94f141c3c0', firmaContenido: 'fp-ef94f141c3c0e965d0f95f2fb4ad3109', aliasLegadoP11B: '1ESO-062:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-062:s-92e07ff1c1bb', firmaContenido: 'fp-92e07ff1c1bb4531eb3167938c861cfd', aliasLegadoP11B: '1ESO-062:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-063": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-063:s-681b0c23fedf', firmaContenido: 'fp-681b0c23fedf780f34515f9d5cdffd2b', aliasLegadoP11B: '1ESO-063:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-063:s-854255adf9ce', firmaContenido: 'fp-854255adf9ce8ba55af161eff76218c1', aliasLegadoP11B: '1ESO-063:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-064": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-064:s-c039967efe64', firmaContenido: 'fp-c039967efe64326e2f2b9f4439232672', aliasLegadoP11B: '1ESO-064:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-064:s-a26863cc6b84', firmaContenido: 'fp-a26863cc6b84e2965661ed96f41e10da', aliasLegadoP11B: '1ESO-064:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-065": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-065:s-513af04190a2', firmaContenido: 'fp-513af04190a272b111343113956eea8d', aliasLegadoP11B: '1ESO-065:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-065:s-1400b55b7be6', firmaContenido: 'fp-1400b55b7be67297db969d9984c72e53', aliasLegadoP11B: '1ESO-065:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-066": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-066:s-015789abb0a0', firmaContenido: 'fp-015789abb0a0827fffed9131dad51a23', aliasLegadoP11B: '1ESO-066:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-066:s-1e80a8a0d8ee', firmaContenido: 'fp-1e80a8a0d8ee1c72861c4e966b83fe0e', aliasLegadoP11B: '1ESO-066:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-066:s-96d7f74a26e0', firmaContenido: 'fp-96d7f74a26e05ab0e3a2f0bc1aea2e34', aliasLegadoP11B: '1ESO-066:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-067": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-067:s-2ae24514b06d', firmaContenido: 'fp-2ae24514b06dd8ece4118e0a03127bd8', aliasLegadoP11B: '1ESO-067:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-067:s-a04d5eed40e1', firmaContenido: 'fp-a04d5eed40e16689b61c64233ad3233d', aliasLegadoP11B: '1ESO-067:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-068": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-068:s-9979b55fa804', firmaContenido: 'fp-9979b55fa804a7f3a0745e294d495237', aliasLegadoP11B: '1ESO-068:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-068:s-4d1938b17b4b', firmaContenido: 'fp-4d1938b17b4b482100a928833c29ca0d', aliasLegadoP11B: '1ESO-068:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-069": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-069:s-4cf3ca74f7c2', firmaContenido: 'fp-4cf3ca74f7c27dee0a1dc50a97b9bb22', aliasLegadoP11B: '1ESO-069:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-069:s-2eb5a40f8504', firmaContenido: 'fp-2eb5a40f85048683f2d2bf053467a87f', aliasLegadoP11B: '1ESO-069:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-070": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-070:s-448432312a3e', firmaContenido: 'fp-448432312a3e14395dbdc09bc021fead', aliasLegadoP11B: '1ESO-070:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-070:s-816326e6dc1a', firmaContenido: 'fp-816326e6dc1a69a619eb7c58204a14d2', aliasLegadoP11B: '1ESO-070:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-070:s-492874228bd7', firmaContenido: 'fp-492874228bd76010a7632738175cff1c', aliasLegadoP11B: '1ESO-070:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-071": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-071:s-658984ba7719', firmaContenido: 'fp-658984ba7719d5e0a18366308696cdbc', aliasLegadoP11B: '1ESO-071:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-071:s-e31c3ed75f87', firmaContenido: 'fp-e31c3ed75f870a837756862d67487b27', aliasLegadoP11B: '1ESO-071:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-072": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-072:s-96fc879bfbd5', firmaContenido: 'fp-96fc879bfbd5b7873c03279977554b2b', aliasLegadoP11B: '1ESO-072:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-072:s-59986e0eaa23', firmaContenido: 'fp-59986e0eaa23a55688cc1d90fa826882', aliasLegadoP11B: '1ESO-072:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-073": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-073:s-817004804241', firmaContenido: 'fp-817004804241c0f801585a7a28a97f7c', aliasLegadoP11B: '1ESO-073:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-073:s-f67fca72edea', firmaContenido: 'fp-f67fca72edea94e0b9740534fae212fc', aliasLegadoP11B: '1ESO-073:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-074": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-074:s-cb632dff2977', firmaContenido: 'fp-cb632dff2977af9bf8d6c6f557fccc47', aliasLegadoP11B: '1ESO-074:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-074:s-2855c89f202e', firmaContenido: 'fp-2855c89f202e822bb70b1549ea2421ff', aliasLegadoP11B: '1ESO-074:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-074:s-610ee4cf47d7', firmaContenido: 'fp-610ee4cf47d770fbed7ea8154f21519f', aliasLegadoP11B: '1ESO-074:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-075": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-075:s-6a982b97fb10', firmaContenido: 'fp-6a982b97fb103393c1d842a51112ca3f', aliasLegadoP11B: '1ESO-075:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-075:s-a7e96c5efaf6', firmaContenido: 'fp-a7e96c5efaf6f50c645909d029acb938', aliasLegadoP11B: '1ESO-075:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-075:s-824deef865c5', firmaContenido: 'fp-824deef865c5806854eacf9add4667ac', aliasLegadoP11B: '1ESO-075:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-076": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-076:s-a6b809c6283b', firmaContenido: 'fp-a6b809c6283b0690098c02ec1ad398c4', aliasLegadoP11B: '1ESO-076:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-076:s-7391a3cc36dd', firmaContenido: 'fp-7391a3cc36ddf436af6fab3af2d5422a', aliasLegadoP11B: '1ESO-076:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-077": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-077:s-7a892e8fc85a', firmaContenido: 'fp-7a892e8fc85a6ce3ae7bae9d76bda87f', aliasLegadoP11B: '1ESO-077:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-077:s-556ff57a4621', firmaContenido: 'fp-556ff57a4621dc22c19e571cc0df0316', aliasLegadoP11B: '1ESO-077:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-078": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-078:s-fcdb7c5cce6d', firmaContenido: 'fp-fcdb7c5cce6dc85a5084147e5e69ff7e', aliasLegadoP11B: '1ESO-078:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-078:s-2d8b15df1032', firmaContenido: 'fp-2d8b15df1032c98318b4fb99c79edcff', aliasLegadoP11B: '1ESO-078:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-078:s-d6411bc31790', firmaContenido: 'fp-d6411bc31790ae1f967b4949e21f9e6b', aliasLegadoP11B: '1ESO-078:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-079": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-079:s-2532f6fa780f', firmaContenido: 'fp-2532f6fa780fde14a755cc5ca176ed10', aliasLegadoP11B: '1ESO-079:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-079:s-854255adf9ce', firmaContenido: 'fp-854255adf9ce8ba55af161eff76218c1', aliasLegadoP11B: '1ESO-079:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-080": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-080:s-c113fc6aff95', firmaContenido: 'fp-c113fc6aff953e3cbc7a4320e402b1c8', aliasLegadoP11B: '1ESO-080:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-080:s-6b2c130d67d9', firmaContenido: 'fp-6b2c130d67d97869c1e2d623c9ccadcd', aliasLegadoP11B: '1ESO-080:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-081": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-081:s-9003cc6bcaf5', firmaContenido: 'fp-9003cc6bcaf54baf4c5f1c017161d423', aliasLegadoP11B: '1ESO-081:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-081:s-e2878c5e4f39', firmaContenido: 'fp-e2878c5e4f391e3c121f63fc22958110', aliasLegadoP11B: '1ESO-081:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-082": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-082:s-365a81613b05', firmaContenido: 'fp-365a81613b05dc05c6a66d1f41034b49', aliasLegadoP11B: '1ESO-082:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-082:s-1d02fa301ba0', firmaContenido: 'fp-1d02fa301ba0c55043da2eeeac44c964', aliasLegadoP11B: '1ESO-082:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-082:s-f4c3c5ab94e2', firmaContenido: 'fp-f4c3c5ab94e22c471718502dfef2e7e3', aliasLegadoP11B: '1ESO-082:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-083": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-083:s-318ae9d13b14', firmaContenido: 'fp-318ae9d13b1419c952c8b0937d490135', aliasLegadoP11B: '1ESO-083:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-083:s-b09a57942d35', firmaContenido: 'fp-b09a57942d353998dcc5bc56432507bc', aliasLegadoP11B: '1ESO-083:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-084": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-084:s-879e7a6274d7', firmaContenido: 'fp-879e7a6274d717d29d3906cc2a090c36', aliasLegadoP11B: '1ESO-084:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-084:s-e101af6ea9b0', firmaContenido: 'fp-e101af6ea9b06eb2f04cd0e42d065bce', aliasLegadoP11B: '1ESO-084:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-085": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-085:s-85ba71010523', firmaContenido: 'fp-85ba710105239d1dfb77de178e2ad661', aliasLegadoP11B: '1ESO-085:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-085:s-64dd694b4bd0', firmaContenido: 'fp-64dd694b4bd06e571ceaf80dfef49adb', aliasLegadoP11B: '1ESO-085:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-086": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-086:s-b12e4edcdaf6', firmaContenido: 'fp-b12e4edcdaf6cb52d7f210228da8b93e', aliasLegadoP11B: '1ESO-086:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-086:s-fde28ed15a3b', firmaContenido: 'fp-fde28ed15a3bf8a50ca19be7c941fa29', aliasLegadoP11B: '1ESO-086:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-086:s-ee5d2f07c0fa', firmaContenido: 'fp-ee5d2f07c0fa0d4311b438f9f1ef2787', aliasLegadoP11B: '1ESO-086:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-087": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-087:s-41cb97de914b', firmaContenido: 'fp-41cb97de914b51f806f0f4f81eddc104', aliasLegadoP11B: '1ESO-087:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-087:s-03db898f4231', firmaContenido: 'fp-03db898f42314bab3b5d259dad216f2f', aliasLegadoP11B: '1ESO-087:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-088": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-088:s-5bd908584032', firmaContenido: 'fp-5bd908584032d0ee108b94d2832465f2', aliasLegadoP11B: '1ESO-088:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-088:s-1a517c0449e4', firmaContenido: 'fp-1a517c0449e4ef3c5e4381b6c12f2d78', aliasLegadoP11B: '1ESO-088:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-089": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-089:s-a217f89cd43b', firmaContenido: 'fp-a217f89cd43bff6e90ad5bfa060c11b2', aliasLegadoP11B: '1ESO-089:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-089:s-0971921d5bf9', firmaContenido: 'fp-0971921d5bf95b29944df65b5d845c05', aliasLegadoP11B: '1ESO-089:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-090": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-090:s-3fef821e38c2', firmaContenido: 'fp-3fef821e38c27f168a47f37c0c143f5a', aliasLegadoP11B: '1ESO-090:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-090:s-0fa89d3dad88', firmaContenido: 'fp-0fa89d3dad8843d5a2e3dfef9aa6c529', aliasLegadoP11B: '1ESO-090:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-090:s-3c0c4f619fbf', firmaContenido: 'fp-3c0c4f619fbf894d801920273fd57ff1', aliasLegadoP11B: '1ESO-090:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-091": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-091:s-ae41e985e087', firmaContenido: 'fp-ae41e985e087d1751b52624f3960b769', aliasLegadoP11B: '1ESO-091:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-091:s-8cc40f649cf2', firmaContenido: 'fp-8cc40f649cf23a0a27f5ca5a0cabf0f6', aliasLegadoP11B: '1ESO-091:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-091:s-09ad536c4e12', firmaContenido: 'fp-09ad536c4e1243a47a69646e600b8b18', aliasLegadoP11B: '1ESO-091:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-092": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-092:s-a95b03cb2299', firmaContenido: 'fp-a95b03cb229918df98eed08dafba09eb', aliasLegadoP11B: '1ESO-092:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-092:s-48f8e90cb78b', firmaContenido: 'fp-48f8e90cb78ba7f2e23e7f126aa7d6c6', aliasLegadoP11B: '1ESO-092:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-093": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-093:s-bda1592df54d', firmaContenido: 'fp-bda1592df54d1025b5bc2b2f95b75f81', aliasLegadoP11B: '1ESO-093:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-093:s-0c62f736d005', firmaContenido: 'fp-0c62f736d00525faec29d7b47d11177e', aliasLegadoP11B: '1ESO-093:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-094": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-094:s-e3423aefa031', firmaContenido: 'fp-e3423aefa031d94b856be2ed647e58f7', aliasLegadoP11B: '1ESO-094:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-094:s-1b675d5ac71f', firmaContenido: 'fp-1b675d5ac71f689419a2b884ea5ec4f0', aliasLegadoP11B: '1ESO-094:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-094:s-e3141db2e5d1', firmaContenido: 'fp-e3141db2e5d1bb76f040b3583351231a', aliasLegadoP11B: '1ESO-094:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-095": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-095:s-1cba0c23670c', firmaContenido: 'fp-1cba0c23670c707fcba0d9f5bca98a6b', aliasLegadoP11B: '1ESO-095:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-095:s-b4c53c396fcc', firmaContenido: 'fp-b4c53c396fcc24d1b6e8962b4fdca55d', aliasLegadoP11B: '1ESO-095:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-096": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-096:s-e16f19687b45', firmaContenido: 'fp-e16f19687b45c4c245ca1d76792cd17e', aliasLegadoP11B: '1ESO-096:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-096:s-30fce0eb34de', firmaContenido: 'fp-30fce0eb34de6b97f8d51b696605f18b', aliasLegadoP11B: '1ESO-096:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-097": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-097:s-9f66664ad353', firmaContenido: 'fp-9f66664ad3536b8ece61e6281a038652', aliasLegadoP11B: '1ESO-097:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-097:s-0f460a24d809', firmaContenido: 'fp-0f460a24d80940c467c23c76f9902ea0', aliasLegadoP11B: '1ESO-097:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-098": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-098:s-b60a8167dc01', firmaContenido: 'fp-b60a8167dc01b8fb5b3e3051a64c00df', aliasLegadoP11B: '1ESO-098:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-098:s-1fbafa91be1d', firmaContenido: 'fp-1fbafa91be1d75ad7fefd72fbe2703b1', aliasLegadoP11B: '1ESO-098:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-098:s-b45d5d468ed6', firmaContenido: 'fp-b45d5d468ed6a14c9fd64cc00cbe0c90', aliasLegadoP11B: '1ESO-098:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-099": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-099:s-713a2cb2c177', firmaContenido: 'fp-713a2cb2c177ead80111c5489873be9c', aliasLegadoP11B: '1ESO-099:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-099:s-ef3724cb3982', firmaContenido: 'fp-ef3724cb39822d2744512a298a690efb', aliasLegadoP11B: '1ESO-099:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-100": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-100:s-cffc8e98aaae', firmaContenido: 'fp-cffc8e98aaaeb0aa1fd1e59ecf9128fe', aliasLegadoP11B: '1ESO-100:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-100:s-83a417a6522b', firmaContenido: 'fp-83a417a6522b5cce39f97e0c862749ba', aliasLegadoP11B: '1ESO-100:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-001": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-001:s-639ea058318b', firmaContenido: 'fp-639ea058318b07ca126824fef4315626', aliasLegadoP11B: '2ESO-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-001:s-cabb33156df2', firmaContenido: 'fp-cabb33156df2cd11192e21f3a753587d', aliasLegadoP11B: '2ESO-001:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-001:s-cab4c41ef83c', firmaContenido: 'fp-cab4c41ef83c69966de6b9e432d5b91a', aliasLegadoP11B: '2ESO-001:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-002": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-002:s-dccaf04fbce2', firmaContenido: 'fp-dccaf04fbce2ac6ba3ef6db1dc58545f', aliasLegadoP11B: '2ESO-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-002:s-da9537b25599', firmaContenido: 'fp-da9537b25599f6e0a03487b0f7a9b28c', aliasLegadoP11B: '2ESO-002:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-002:s-2681fff2427c', firmaContenido: 'fp-2681fff2427cc74adaff48e8806b8ed6', aliasLegadoP11B: '2ESO-002:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-003": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-003:s-75b4f1c27988', firmaContenido: 'fp-75b4f1c279887d123b0512e4a72bf4f6', aliasLegadoP11B: '2ESO-003:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-003:s-774e8c565a71', firmaContenido: 'fp-774e8c565a71d8dac81fb080ecb9481e', aliasLegadoP11B: '2ESO-003:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-004": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-004:s-d663c145a7c6', firmaContenido: 'fp-d663c145a7c628d5cd01c88fab58e851', aliasLegadoP11B: '2ESO-004:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-005": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-005:s-b891dffa377d', firmaContenido: 'fp-b891dffa377dd1463c3382d43514fc82', aliasLegadoP11B: '2ESO-005:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-005:s-d6185ca36947', firmaContenido: 'fp-d6185ca36947364f3409e959658a8fa3', aliasLegadoP11B: '2ESO-005:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-005:s-065156d9e416', firmaContenido: 'fp-065156d9e4167e41994b1dcba26a45fd', aliasLegadoP11B: '2ESO-005:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-006": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-006:s-486d48bea840', firmaContenido: 'fp-486d48bea840fb182b49065011ef1204', aliasLegadoP11B: '2ESO-006:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-006:s-220ce4ad880f', firmaContenido: 'fp-220ce4ad880fac418f5fff53141b51d5', aliasLegadoP11B: '2ESO-006:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-007": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-007:s-874f8b9df21e', firmaContenido: 'fp-874f8b9df21eea99e22e68dbdc4de93d', aliasLegadoP11B: '2ESO-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-007:s-b996008f401d', firmaContenido: 'fp-b996008f401dfbeb05c7b681e87f8c47', aliasLegadoP11B: '2ESO-007:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-008": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-008:s-8f2f25c99c0d', firmaContenido: 'fp-8f2f25c99c0dc2114178823b11828fc5', aliasLegadoP11B: '2ESO-008:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-008:s-8f7e936eb88a', firmaContenido: 'fp-8f7e936eb88a8c2e223db07c9f139d6a', aliasLegadoP11B: '2ESO-008:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-009": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-009:s-dc563d46be77', firmaContenido: 'fp-dc563d46be77bba05da1b5f47dc68094', aliasLegadoP11B: '2ESO-009:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-009:s-d638f86bbd62', firmaContenido: 'fp-d638f86bbd62a3e7783fa391d704706b', aliasLegadoP11B: '2ESO-009:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-010": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-010:s-91c187f18778', firmaContenido: 'fp-91c187f18778bcfd92c0dcd785c13a69', aliasLegadoP11B: '2ESO-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-010:s-2ab3c525c5b6', firmaContenido: 'fp-2ab3c525c5b6fc7529553237b6f2eda9', aliasLegadoP11B: '2ESO-010:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-011": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-011:s-41f297687d9f', firmaContenido: 'fp-41f297687d9fec3679dd87ce6e31e3da', aliasLegadoP11B: '2ESO-011:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-011:s-1d67989f87f8', firmaContenido: 'fp-1d67989f87f822f373e95c6d5a5c3bc7', aliasLegadoP11B: '2ESO-011:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-012": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-012:s-5bfce94b3561', firmaContenido: 'fp-5bfce94b3561a5b7c945e221a9e30bcb', aliasLegadoP11B: '2ESO-012:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-012:s-4f9f1f72db6c', firmaContenido: 'fp-4f9f1f72db6c3f94eb1fbd98846c8c38', aliasLegadoP11B: '2ESO-012:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-013": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-013:s-2e7470ee54aa', firmaContenido: 'fp-2e7470ee54aad7feaca009487f0495da', aliasLegadoP11B: '2ESO-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-013:s-d915b5a45970', firmaContenido: 'fp-d915b5a4597045ae2c5be5f27303c802', aliasLegadoP11B: '2ESO-013:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-014": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-014:s-318ed54b58d9', firmaContenido: 'fp-318ed54b58d9b85f5cde387990756d93', aliasLegadoP11B: '2ESO-014:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-014:s-9256fb336409', firmaContenido: 'fp-9256fb336409196febd87e656c4a44a3', aliasLegadoP11B: '2ESO-014:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-015": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-015:s-338695f6d464', firmaContenido: 'fp-338695f6d464e132b9082e28720d4a46', aliasLegadoP11B: '2ESO-015:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-016": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-016:s-4ce944ef3aaf', firmaContenido: 'fp-4ce944ef3aaf2923156f971934e5eacf', aliasLegadoP11B: '2ESO-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-016:s-c46568dea9e0', firmaContenido: 'fp-c46568dea9e01b50fb7ea61c861ad2e4', aliasLegadoP11B: '2ESO-016:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-017": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-017:s-320f43037632', firmaContenido: 'fp-320f43037632be870abdf511769835ab', aliasLegadoP11B: '2ESO-017:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-017:s-568e10a84589', firmaContenido: 'fp-568e10a845898d0ec4734032351cb0fa', aliasLegadoP11B: '2ESO-017:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-017:s-19b9e71b8903', firmaContenido: 'fp-19b9e71b8903cb97693f56d5736d4c43', aliasLegadoP11B: '2ESO-017:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-018": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-018:s-d93f7b53f660', firmaContenido: 'fp-d93f7b53f66073277995225d2cb2befb', aliasLegadoP11B: '2ESO-018:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-018:s-7b1fe9a7d13a', firmaContenido: 'fp-7b1fe9a7d13a9e73648e122db9b58fa7', aliasLegadoP11B: '2ESO-018:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-019": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-019:s-1f2abf1613db', firmaContenido: 'fp-1f2abf1613db91a880b15a740bfb3f6c', aliasLegadoP11B: '2ESO-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-019:s-6214753f96fa', firmaContenido: 'fp-6214753f96fae1434d0c4111cecf698f', aliasLegadoP11B: '2ESO-019:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-020": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-020:s-28d948472319', firmaContenido: 'fp-28d948472319ddcbad9795b17c33f7f7', aliasLegadoP11B: '2ESO-020:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-020:s-ff5badaed811', firmaContenido: 'fp-ff5badaed8119d4488cf1b144b62daf0', aliasLegadoP11B: '2ESO-020:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-021": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-021:s-ec26561fe115', firmaContenido: 'fp-ec26561fe1158be34b4195bd9fbd8d27', aliasLegadoP11B: '2ESO-021:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-021:s-c77f51291ef8', firmaContenido: 'fp-c77f51291ef804893979a77b71f43b8d', aliasLegadoP11B: '2ESO-021:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-021:s-522968518f65', firmaContenido: 'fp-522968518f655d61f40c12cb697c43cd', aliasLegadoP11B: '2ESO-021:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-022": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-022:s-cf01beed8931', firmaContenido: 'fp-cf01beed8931f3c58839be87b3e37aa1', aliasLegadoP11B: '2ESO-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-022:s-90fe286939fc', firmaContenido: 'fp-90fe286939fc654def9dcd57c5661f91', aliasLegadoP11B: '2ESO-022:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-023": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-023:s-80df55079a1f', firmaContenido: 'fp-80df55079a1f5fdb7f6917616b4fcd6f', aliasLegadoP11B: '2ESO-023:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-023:s-97e4e1a8c138', firmaContenido: 'fp-97e4e1a8c138589e2e6f497ae0158212', aliasLegadoP11B: '2ESO-023:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-024": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-024:s-e843aa37e2ae', firmaContenido: 'fp-e843aa37e2ae606b783c4b81136d2307', aliasLegadoP11B: '2ESO-024:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-024:s-528eebe3f724', firmaContenido: 'fp-528eebe3f724ad476b07fff5fb4b3fa3', aliasLegadoP11B: '2ESO-024:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-025": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-025:s-f261cfaa5d23', firmaContenido: 'fp-f261cfaa5d23a0ee7d09a75882e4d55a', aliasLegadoP11B: '2ESO-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-025:s-1de2c7979a17', firmaContenido: 'fp-1de2c7979a17c2db2c833e4dedb463ff', aliasLegadoP11B: '2ESO-025:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-026": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-026:s-a51188f5aecb', firmaContenido: 'fp-a51188f5aecb889d491d8b9f79d3b2a1', aliasLegadoP11B: '2ESO-026:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-026:s-23d6053f4e7f', firmaContenido: 'fp-23d6053f4e7fe20301020e59377f4727', aliasLegadoP11B: '2ESO-026:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-027": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-027:s-ed9034a3e84a', firmaContenido: 'fp-ed9034a3e84a2127660af39576a5261b', aliasLegadoP11B: '2ESO-027:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-027:s-d8e9258577c0', firmaContenido: 'fp-d8e9258577c0d611909a274b8f7037e5', aliasLegadoP11B: '2ESO-027:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-028": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-028:s-15784e7c813f', firmaContenido: 'fp-15784e7c813f453cbb21bd6204599ca0', aliasLegadoP11B: '2ESO-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-028:s-4b075a26a2d3', firmaContenido: 'fp-4b075a26a2d3b810269ec6bcb5302504', aliasLegadoP11B: '2ESO-028:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-029": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-029:s-fce1a1779fed', firmaContenido: 'fp-fce1a1779fedcf43b11171dd3caced4f', aliasLegadoP11B: '2ESO-029:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-029:s-dfd7d8c6115c', firmaContenido: 'fp-dfd7d8c6115c6e62eeea9a742e0b7596', aliasLegadoP11B: '2ESO-029:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-030": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-030:s-d80e81f873f0', firmaContenido: 'fp-d80e81f873f03f9234f2c5b274bfe4ce', aliasLegadoP11B: '2ESO-030:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-030:s-7eee03bb9c83', firmaContenido: 'fp-7eee03bb9c83c9ef946b1119b4a5273b', aliasLegadoP11B: '2ESO-030:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-031": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-031:s-70fb9eeb3c4e', firmaContenido: 'fp-70fb9eeb3c4ed18f78c6ed4dbe977f43', aliasLegadoP11B: '2ESO-031:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-032": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-032:s-3c9723a95763', firmaContenido: 'fp-3c9723a95763b3edcd7e209792f458b9', aliasLegadoP11B: '2ESO-032:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-032:s-3e1807fa03fa', firmaContenido: 'fp-3e1807fa03faa88cedc1b160a718c440', aliasLegadoP11B: '2ESO-032:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-033": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-033:s-56dc245f9e1a', firmaContenido: 'fp-56dc245f9e1ace537effbe35c796d85f', aliasLegadoP11B: '2ESO-033:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-033:s-ee9f4af1ac62', firmaContenido: 'fp-ee9f4af1ac6281616ef970fb83c090bd', aliasLegadoP11B: '2ESO-033:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-033:s-c8e63f0b79c9', firmaContenido: 'fp-c8e63f0b79c97727bda38215d43384a3', aliasLegadoP11B: '2ESO-033:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-034": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-034:s-349d9fd174e9', firmaContenido: 'fp-349d9fd174e932d5d83a266f160fa931', aliasLegadoP11B: '2ESO-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-034:s-d3d5c965d9b0', firmaContenido: 'fp-d3d5c965d9b031b1ce143d33900d0075', aliasLegadoP11B: '2ESO-034:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-035": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-035:s-2cfd8e8dba7f', firmaContenido: 'fp-2cfd8e8dba7f55c5e899a9cf98888d31', aliasLegadoP11B: '2ESO-035:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-035:s-b38d5695c2fe', firmaContenido: 'fp-b38d5695c2fe2765a2484ff75af8cca1', aliasLegadoP11B: '2ESO-035:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-036": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-036:s-57c54da5f068', firmaContenido: 'fp-57c54da5f06878fd4e4d000f5d6ce889', aliasLegadoP11B: '2ESO-036:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-036:s-5045f8ad03ce', firmaContenido: 'fp-5045f8ad03ce01499cded30b91b253ad', aliasLegadoP11B: '2ESO-036:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-037": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-037:s-e6e9646103e3', firmaContenido: 'fp-e6e9646103e38a193f11f5eb3d56dffd', aliasLegadoP11B: '2ESO-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-037:s-94aae3fdea2d', firmaContenido: 'fp-94aae3fdea2d6d9913588123d74bc645', aliasLegadoP11B: '2ESO-037:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-037:s-b567410e03f0', firmaContenido: 'fp-b567410e03f0697c574fbb50ca8e0fe8', aliasLegadoP11B: '2ESO-037:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-038": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-038:s-6f60fe599159', firmaContenido: 'fp-6f60fe599159456982c9e7d3eba1aa05', aliasLegadoP11B: '2ESO-038:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-038:s-3b3ab2ff672b', firmaContenido: 'fp-3b3ab2ff672b3b1b7ff11d559ca3d34f', aliasLegadoP11B: '2ESO-038:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-039": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-039:s-b4dd26ad4156', firmaContenido: 'fp-b4dd26ad41562109a420469b84a2dbfd', aliasLegadoP11B: '2ESO-039:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-039:s-1b4b6b671d37', firmaContenido: 'fp-1b4b6b671d37a9d33d04c8715ee70f0f', aliasLegadoP11B: '2ESO-039:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-040": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-040:s-32f4833280ba', firmaContenido: 'fp-32f4833280ba494c456a42f0dd337788', aliasLegadoP11B: '2ESO-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-040:s-820ddbc7b1c9', firmaContenido: 'fp-820ddbc7b1c9658b04fe6295c8d9f40f', aliasLegadoP11B: '2ESO-040:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-041": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-041:s-cee713cd3ecf', firmaContenido: 'fp-cee713cd3ecf746533db236f066dea51', aliasLegadoP11B: '2ESO-041:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-041:s-d140708454f4', firmaContenido: 'fp-d140708454f4d5a04a07bf02da8a9304', aliasLegadoP11B: '2ESO-041:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-042": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-042:s-8a9c427f698a', firmaContenido: 'fp-8a9c427f698ac4634b89a7191e905b97', aliasLegadoP11B: '2ESO-042:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-042:s-71de4a23a4df', firmaContenido: 'fp-71de4a23a4df469f087af9cd1f2d7873', aliasLegadoP11B: '2ESO-042:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-043": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-043:s-fa6099f51fbb', firmaContenido: 'fp-fa6099f51fbb42adb24807ff3bd27b29', aliasLegadoP11B: '2ESO-043:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-043:s-5d5cf60f4ad2', firmaContenido: 'fp-5d5cf60f4ad238f33e9fb20d1c60be77', aliasLegadoP11B: '2ESO-043:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-044": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-044:s-6d570e61f797', firmaContenido: 'fp-6d570e61f7979eb958db3a632efe883d', aliasLegadoP11B: '2ESO-044:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-044:s-d4d4269a25b1', firmaContenido: 'fp-d4d4269a25b1e60ccc3d979839a6c0a0', aliasLegadoP11B: '2ESO-044:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-045": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-045:s-fd79e94e6cf5', firmaContenido: 'fp-fd79e94e6cf5ea227e2a5844a63c1636', aliasLegadoP11B: '2ESO-045:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-045:s-d0c0e16f7ca3', firmaContenido: 'fp-d0c0e16f7ca3acdb7d5eabe1883d06b7', aliasLegadoP11B: '2ESO-045:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-046": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-046:s-25f71e34c055', firmaContenido: 'fp-25f71e34c055f3b64b99e9aa7da369f2', aliasLegadoP11B: '2ESO-046:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-046:s-811de1d1717f', firmaContenido: 'fp-811de1d1717f49617e13f87b7244d15d', aliasLegadoP11B: '2ESO-046:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-047": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-047:s-39f807f71bd5', firmaContenido: 'fp-39f807f71bd535b3e888b665dc604b17', aliasLegadoP11B: '2ESO-047:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-048": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-048:s-5e3ab61c09d4', firmaContenido: 'fp-5e3ab61c09d4524e2e4a1dbad94735da', aliasLegadoP11B: '2ESO-048:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-048:s-45e70eea20bf', firmaContenido: 'fp-45e70eea20bf6134826d154857200a08', aliasLegadoP11B: '2ESO-048:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-049": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-049:s-74a7a6d2bb84', firmaContenido: 'fp-74a7a6d2bb848deab0c9a9a816f82f7e', aliasLegadoP11B: '2ESO-049:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-049:s-bfee7b28aacf', firmaContenido: 'fp-bfee7b28aacf01f8145e485e88fe392c', aliasLegadoP11B: '2ESO-049:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-049:s-c154f957c0a6', firmaContenido: 'fp-c154f957c0a6b5531af098d9a0d3d4ff', aliasLegadoP11B: '2ESO-049:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-050": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-050:s-e96ac8a5f608', firmaContenido: 'fp-e96ac8a5f6087321e0d291535a437c7d', aliasLegadoP11B: '2ESO-050:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-050:s-1b1ed64bcc5c', firmaContenido: 'fp-1b1ed64bcc5c3def0cd4f1190a623b23', aliasLegadoP11B: '2ESO-050:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-051": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-051:s-ae10ac6cce37', firmaContenido: 'fp-ae10ac6cce3757fce044b95a8245e3d8', aliasLegadoP11B: '2ESO-051:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-051:s-6d16c7874677', firmaContenido: 'fp-6d16c7874677056b3404bd996c351f87', aliasLegadoP11B: '2ESO-051:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-052": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-052:s-f9f4e83fc2e7', firmaContenido: 'fp-f9f4e83fc2e7a593d7c959812fa82d9f', aliasLegadoP11B: '2ESO-052:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-052:s-c742d2aaa2f6', firmaContenido: 'fp-c742d2aaa2f60244e3136f2c90973750', aliasLegadoP11B: '2ESO-052:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-053": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-053:s-bfd860c98969', firmaContenido: 'fp-bfd860c9896948fdd31ce77fae969a01', aliasLegadoP11B: '2ESO-053:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-053:s-4802b81b22ad', firmaContenido: 'fp-4802b81b22ad3bf7a39374091132f6a3', aliasLegadoP11B: '2ESO-053:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-053:s-b3a04bc9e17b', firmaContenido: 'fp-b3a04bc9e17bb0b91ece7ce3f15941e5', aliasLegadoP11B: '2ESO-053:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-054": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-054:s-9f616c2b2ea8', firmaContenido: 'fp-9f616c2b2ea8de27992aac81764f398b', aliasLegadoP11B: '2ESO-054:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-054:s-493a8853a496', firmaContenido: 'fp-493a8853a496eeb7159d620195816fab', aliasLegadoP11B: '2ESO-054:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-055": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-055:s-fa810ef027b6', firmaContenido: 'fp-fa810ef027b6563ee6df231e8119d24a', aliasLegadoP11B: '2ESO-055:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-055:s-91c5e037d4df', firmaContenido: 'fp-91c5e037d4df0193aba02bb91481808f', aliasLegadoP11B: '2ESO-055:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-056": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-056:s-0697461a7474', firmaContenido: 'fp-0697461a747473dac6acaca042c8515e', aliasLegadoP11B: '2ESO-056:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-056:s-67c3d5196786', firmaContenido: 'fp-67c3d5196786c62d371abd2f0bb33d21', aliasLegadoP11B: '2ESO-056:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-057": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-057:s-4f01da2bff04', firmaContenido: 'fp-4f01da2bff04f20f432492493597959b', aliasLegadoP11B: '2ESO-057:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-057:s-218994ee5050', firmaContenido: 'fp-218994ee5050ef56b311da60ca4abaf2', aliasLegadoP11B: '2ESO-057:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-058": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-058:s-c744485c8723', firmaContenido: 'fp-c744485c87237498f2bdadc2c47e450c', aliasLegadoP11B: '2ESO-058:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-058:s-34ce9bf509b1', firmaContenido: 'fp-34ce9bf509b17c35590c6ae7815551a9', aliasLegadoP11B: '2ESO-058:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-059": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-059:s-33573c1c06aa', firmaContenido: 'fp-33573c1c06aa327ebb0d29ee4f1e35ba', aliasLegadoP11B: '2ESO-059:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-059:s-33ad8857c050', firmaContenido: 'fp-33ad8857c0503bbbe0dbdec560848e5f', aliasLegadoP11B: '2ESO-059:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-060": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-060:s-d3e5b263bd08', firmaContenido: 'fp-d3e5b263bd0883ef2cb0d0055575c94b', aliasLegadoP11B: '2ESO-060:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-060:s-b0c6b14a12d2', firmaContenido: 'fp-b0c6b14a12d2d574d7dd631840ae5eb8', aliasLegadoP11B: '2ESO-060:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-061": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-061:s-ad58cdef3168', firmaContenido: 'fp-ad58cdef31687eebc0bad3217e25e70f', aliasLegadoP11B: '2ESO-061:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-061:s-dc0f8d10f86f', firmaContenido: 'fp-dc0f8d10f86f88f016a832daa345d314', aliasLegadoP11B: '2ESO-061:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-062": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-062:s-7f8cbd733e97', firmaContenido: 'fp-7f8cbd733e9791b732fe63a96c134633', aliasLegadoP11B: '2ESO-062:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-062:s-d2470d6bd9b5', firmaContenido: 'fp-d2470d6bd9b5b8a75612f0a57c856023', aliasLegadoP11B: '2ESO-062:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-063": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-063:s-2a4ba05f7f70', firmaContenido: 'fp-2a4ba05f7f7015e307b3d6c5fb3e467f', aliasLegadoP11B: '2ESO-063:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-064": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-064:s-d02c22f2e830', firmaContenido: 'fp-d02c22f2e830639c9342f6e0196c85a0', aliasLegadoP11B: '2ESO-064:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-064:s-93e39bfa1052', firmaContenido: 'fp-93e39bfa1052456cf89fd3c02a483b70', aliasLegadoP11B: '2ESO-064:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-065": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-065:s-b0189f72a6f6', firmaContenido: 'fp-b0189f72a6f645aa6747b448a7c055b6', aliasLegadoP11B: '2ESO-065:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-065:s-0906df43daf6', firmaContenido: 'fp-0906df43daf6804f35f0899d2d71818b', aliasLegadoP11B: '2ESO-065:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-065:s-ef59c69336ff', firmaContenido: 'fp-ef59c69336ffc1af29928dc5b1ec81eb', aliasLegadoP11B: '2ESO-065:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-066": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-066:s-a14ca82536e9', firmaContenido: 'fp-a14ca82536e92689635d6f63dbf28c55', aliasLegadoP11B: '2ESO-066:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-066:s-436088a1f7e9', firmaContenido: 'fp-436088a1f7e9e7650c22d9af327200a9', aliasLegadoP11B: '2ESO-066:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-067": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-067:s-4002590ee981', firmaContenido: 'fp-4002590ee9816a00e2efee845938205c', aliasLegadoP11B: '2ESO-067:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-067:s-fa96eec15b24', firmaContenido: 'fp-fa96eec15b24d9c174dbc383cee9563d', aliasLegadoP11B: '2ESO-067:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-068": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-068:s-e304e2e43435', firmaContenido: 'fp-e304e2e43435986c7862a84e45d36338', aliasLegadoP11B: '2ESO-068:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-068:s-2bff648e5ec3', firmaContenido: 'fp-2bff648e5ec30c225e8960cca2ba3826', aliasLegadoP11B: '2ESO-068:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-069": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-069:s-33ad953a0d65', firmaContenido: 'fp-33ad953a0d653f443a2beb6883e20980', aliasLegadoP11B: '2ESO-069:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-069:s-38333d31b588', firmaContenido: 'fp-38333d31b58867b145af46fbd4bbdf75', aliasLegadoP11B: '2ESO-069:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-069:s-8d7a2ab75d53', firmaContenido: 'fp-8d7a2ab75d53f5634a86aa9149f0d83f', aliasLegadoP11B: '2ESO-069:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-070": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-070:s-d222594aeb6b', firmaContenido: 'fp-d222594aeb6bd182983f498cccd3dc96', aliasLegadoP11B: '2ESO-070:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-070:s-f960b5797e5f', firmaContenido: 'fp-f960b5797e5ff68d7ce69397b82e63b1', aliasLegadoP11B: '2ESO-070:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-071": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-071:s-9cd3d34a6a21', firmaContenido: 'fp-9cd3d34a6a214e5afd3c8224d070ee16', aliasLegadoP11B: '2ESO-071:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-071:s-6c0af6aeeb48', firmaContenido: 'fp-6c0af6aeeb48983c9deeef408d0830c0', aliasLegadoP11B: '2ESO-071:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-072": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-072:s-95955fe7d26d', firmaContenido: 'fp-95955fe7d26de1e3a3cd835d70304fc7', aliasLegadoP11B: '2ESO-072:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-072:s-40715b0c2d8e', firmaContenido: 'fp-40715b0c2d8e9280fe9f44163a76f1fc', aliasLegadoP11B: '2ESO-072:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-073": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-073:s-6adc1c0b4eb6', firmaContenido: 'fp-6adc1c0b4eb6b15f9a42e33dcd1641eb', aliasLegadoP11B: '2ESO-073:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-073:s-516809b0eed2', firmaContenido: 'fp-516809b0eed2b458bf38adfa29f87d94', aliasLegadoP11B: '2ESO-073:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-074": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-074:s-d23f58162f12', firmaContenido: 'fp-d23f58162f12b8a80eec8e507941fab4', aliasLegadoP11B: '2ESO-074:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-074:s-577c5f8b9783', firmaContenido: 'fp-577c5f8b9783b107574293fddc0a0b4b', aliasLegadoP11B: '2ESO-074:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-075": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-075:s-e80dd9b90227', firmaContenido: 'fp-e80dd9b90227412d3ceb8977ed31a801', aliasLegadoP11B: '2ESO-075:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-075:s-62167039ff08', firmaContenido: 'fp-62167039ff08d125afd23cd78ae6aa59', aliasLegadoP11B: '2ESO-075:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-076": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-076:s-f718e5eca1cc', firmaContenido: 'fp-f718e5eca1cc4dde58eec31a8cab823a', aliasLegadoP11B: '2ESO-076:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-076:s-d120815e5560', firmaContenido: 'fp-d120815e55609458183d64b484e82f8c', aliasLegadoP11B: '2ESO-076:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-077": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-077:s-f8fb22680fd6', firmaContenido: 'fp-f8fb22680fd62af4ee76918a7e9a9690', aliasLegadoP11B: '2ESO-077:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-077:s-2228712cb4c8', firmaContenido: 'fp-2228712cb4c829bc54c3cf8e5cbd4908', aliasLegadoP11B: '2ESO-077:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-078": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-078:s-ff69ab5d7053', firmaContenido: 'fp-ff69ab5d70532f2594d16bdfed4833b1', aliasLegadoP11B: '2ESO-078:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-078:s-a662983a0e08', firmaContenido: 'fp-a662983a0e08def800664bb02fb24604', aliasLegadoP11B: '2ESO-078:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-079": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-079:s-17220335fd7a', firmaContenido: 'fp-17220335fd7a5631ec6dd7631fbd7225', aliasLegadoP11B: '2ESO-079:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-080": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-080:s-8bace4d1e94d', firmaContenido: 'fp-8bace4d1e94dc2cd7f85879f234d9469', aliasLegadoP11B: '2ESO-080:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-080:s-f3b9981234c8', firmaContenido: 'fp-f3b9981234c86a44015792387c24a328', aliasLegadoP11B: '2ESO-080:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-081": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-081:s-20acc1123a60', firmaContenido: 'fp-20acc1123a6039b84fdd16746652140c', aliasLegadoP11B: '2ESO-081:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-081:s-180916b2788b', firmaContenido: 'fp-180916b2788b4ca8fce0b71889c4b674', aliasLegadoP11B: '2ESO-081:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-081:s-443d20c7b5f9', firmaContenido: 'fp-443d20c7b5f90a93a81e10a18bcac78f', aliasLegadoP11B: '2ESO-081:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-082": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-082:s-1c8329bec48c', firmaContenido: 'fp-1c8329bec48c3d00993f6a5c9c9a1244', aliasLegadoP11B: '2ESO-082:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-082:s-f825f2bda4f5', firmaContenido: 'fp-f825f2bda4f545692271d20be0ae6aed', aliasLegadoP11B: '2ESO-082:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-083": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-083:s-9165a086dbc6', firmaContenido: 'fp-9165a086dbc67bd8738485389e9a243c', aliasLegadoP11B: '2ESO-083:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-083:s-59258f31d34f', firmaContenido: 'fp-59258f31d34f93e968ffc2fba2e89e45', aliasLegadoP11B: '2ESO-083:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-084": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-084:s-a1c98cf45c0b', firmaContenido: 'fp-a1c98cf45c0b031c1bafec9ef767fa18', aliasLegadoP11B: '2ESO-084:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-084:s-0d19ec86a994', firmaContenido: 'fp-0d19ec86a9941032c7eee214dcdf8d4e', aliasLegadoP11B: '2ESO-084:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-085": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-085:s-da64fc579626', firmaContenido: 'fp-da64fc57962685f3e6b47b2d6a7bc55f', aliasLegadoP11B: '2ESO-085:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-085:s-bd63fb7e7635', firmaContenido: 'fp-bd63fb7e763579e6116f6a88ab2c155a', aliasLegadoP11B: '2ESO-085:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-085:s-e3eab7a5baf5', firmaContenido: 'fp-e3eab7a5baf59a9db1fd6bd757ac4049', aliasLegadoP11B: '2ESO-085:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-086": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-086:s-ea0df7bc1228', firmaContenido: 'fp-ea0df7bc122809be32dfde4a9a1ead3a', aliasLegadoP11B: '2ESO-086:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-086:s-3b3702ebe832', firmaContenido: 'fp-3b3702ebe83254bfa811f441c54842b3', aliasLegadoP11B: '2ESO-086:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-087": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-087:s-894f89e087c5', firmaContenido: 'fp-894f89e087c56b30ec86f446f2b95b84', aliasLegadoP11B: '2ESO-087:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-087:s-8166af794d35', firmaContenido: 'fp-8166af794d35e301eee7869bc4ab63fd', aliasLegadoP11B: '2ESO-087:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-088": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-088:s-5eae0671899b', firmaContenido: 'fp-5eae0671899bff55a811ff771cc95901', aliasLegadoP11B: '2ESO-088:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-088:s-f1e0dcb3ddfc', firmaContenido: 'fp-f1e0dcb3ddfc9e27caa5e23dc8ac7b93', aliasLegadoP11B: '2ESO-088:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-089": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-089:s-ab61a406c4ea', firmaContenido: 'fp-ab61a406c4eabd8c9dc918c003c6b5c8', aliasLegadoP11B: '2ESO-089:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-089:s-f4a38c1b8a46', firmaContenido: 'fp-f4a38c1b8a46b47f5ed5fd9d0b4da4fb', aliasLegadoP11B: '2ESO-089:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-090": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-090:s-328df08fc7a1', firmaContenido: 'fp-328df08fc7a1e473665a5719ac8de74f', aliasLegadoP11B: '2ESO-090:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-090:s-2cae6a31eff6', firmaContenido: 'fp-2cae6a31eff6a94902b2272371edd9dd', aliasLegadoP11B: '2ESO-090:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-091": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-091:s-e6e6b2b848c9', firmaContenido: 'fp-e6e6b2b848c961e474d86f3e0608fdb8', aliasLegadoP11B: '2ESO-091:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-091:s-992d3f05ffc1', firmaContenido: 'fp-992d3f05ffc1a099a50102d3290b2a5d', aliasLegadoP11B: '2ESO-091:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-092": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-092:s-ae0693387367', firmaContenido: 'fp-ae0693387367bef8c33f3f5a947518ec', aliasLegadoP11B: '2ESO-092:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-092:s-5600f21e6710', firmaContenido: 'fp-5600f21e67108ee0724220dc819ef1b4', aliasLegadoP11B: '2ESO-092:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-093": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-093:s-472886d546b5', firmaContenido: 'fp-472886d546b50045c00a654fe2d5a2c1', aliasLegadoP11B: '2ESO-093:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-093:s-ecd53d053c2e', firmaContenido: 'fp-ecd53d053c2efd1da38eda8f1c08a041', aliasLegadoP11B: '2ESO-093:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-094": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-094:s-6dc150b00f88', firmaContenido: 'fp-6dc150b00f88c3120edc74825fb6e556', aliasLegadoP11B: '2ESO-094:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-094:s-286b2f69838e', firmaContenido: 'fp-286b2f69838e74d594a3963f3e3b8249', aliasLegadoP11B: '2ESO-094:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-095": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-095:s-e168c61ac0dd', firmaContenido: 'fp-e168c61ac0ddf0fc5607de98525edf58', aliasLegadoP11B: '2ESO-095:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-096": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-096:s-55a7ef33a376', firmaContenido: 'fp-55a7ef33a376175fc83e1ffdb94f6d2b', aliasLegadoP11B: '2ESO-096:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-096:s-d94115022489', firmaContenido: 'fp-d941150224890b34ed2cc3d80931ff38', aliasLegadoP11B: '2ESO-096:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-097": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-097:s-8125e6d7f596', firmaContenido: 'fp-8125e6d7f596b6d3f0c9c531ac97eedf', aliasLegadoP11B: '2ESO-097:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-097:s-9b4480bca905', firmaContenido: 'fp-9b4480bca905bd307c13aff6afefe8b4', aliasLegadoP11B: '2ESO-097:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-097:s-ecf868fb7f6e', firmaContenido: 'fp-ecf868fb7f6ee037082d2445b55ac253', aliasLegadoP11B: '2ESO-097:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-098": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-098:s-ed4289d7e8a0', firmaContenido: 'fp-ed4289d7e8a0022b0465c0c9d0d31daf', aliasLegadoP11B: '2ESO-098:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-098:s-14cf79ed145c', firmaContenido: 'fp-14cf79ed145c44a9aef90eeb1b1a20fd', aliasLegadoP11B: '2ESO-098:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-099": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-099:s-06f0d8f9cb23', firmaContenido: 'fp-06f0d8f9cb23eb39f095e19b3186ba45', aliasLegadoP11B: '2ESO-099:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-099:s-b3efefd1eeb9', firmaContenido: 'fp-b3efefd1eeb911a9ec66522b793b3a45', aliasLegadoP11B: '2ESO-099:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-100": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-100:s-2c6e990dbd5b', firmaContenido: 'fp-2c6e990dbd5b4a1d3cb7dc4f86b5bdd9', aliasLegadoP11B: '2ESO-100:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-100:s-4bd4d2773077', firmaContenido: 'fp-4bd4d2773077db2b0a145f29d537c80f', aliasLegadoP11B: '2ESO-100:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-001": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-001:s-7c3733b4931b', firmaContenido: 'fp-7c3733b4931b9192f75080aa1f1639ae', aliasLegadoP11B: '3ESO-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-001:s-57470112dd80', firmaContenido: 'fp-57470112dd801b7826cdb96cef5930f4', aliasLegadoP11B: '3ESO-001:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-002": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-002:s-5833d8a59f7e', firmaContenido: 'fp-5833d8a59f7e1b7d77c2fc779f261f41', aliasLegadoP11B: '3ESO-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-002:s-7bcb04b11232', firmaContenido: 'fp-7bcb04b11232c0456f3c8f17fc553fa1', aliasLegadoP11B: '3ESO-002:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-002:s-2d3873259802', firmaContenido: 'fp-2d3873259802873da6554467a72fd2e1', aliasLegadoP11B: '3ESO-002:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-003": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-003:s-bc7347d37f85', firmaContenido: 'fp-bc7347d37f85e9776c4398e172d45933', aliasLegadoP11B: '3ESO-003:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-004": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-004:s-414a81a945b8', firmaContenido: 'fp-414a81a945b884e1299ac6f31049610d', aliasLegadoP11B: '3ESO-004:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-004:s-a992e3d75f3b', firmaContenido: 'fp-a992e3d75f3bf5a3b2be8b95343d5ab7', aliasLegadoP11B: '3ESO-004:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-005": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-005:s-116f86151195', firmaContenido: 'fp-116f86151195b42522acfea750a44629', aliasLegadoP11B: '3ESO-005:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-006": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-006:s-88dc1ad6a8d1', firmaContenido: 'fp-88dc1ad6a8d1451a95715c4494b06eee', aliasLegadoP11B: '3ESO-006:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-006:s-5689cf66ad45', firmaContenido: 'fp-5689cf66ad453f2ea29d4e2c315eb662', aliasLegadoP11B: '3ESO-006:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-007": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-007:s-23ee64105093', firmaContenido: 'fp-23ee641050934e0291e8253a6b48c18e', aliasLegadoP11B: '3ESO-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-007:s-c3905c07ed21', firmaContenido: 'fp-c3905c07ed21ef5b917147b928b019ef', aliasLegadoP11B: '3ESO-007:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-008": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-008:s-62b1fa4989cf', firmaContenido: 'fp-62b1fa4989cf3cb5e824b2df3dbcf6f9', aliasLegadoP11B: '3ESO-008:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-009": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-009:s-a9687767718b', firmaContenido: 'fp-a9687767718bc5b331528a4d11f95c87', aliasLegadoP11B: '3ESO-009:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-009:s-37b5160d066e', firmaContenido: 'fp-37b5160d066e7625a7ea964fcd17f499', aliasLegadoP11B: '3ESO-009:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-010": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-010:s-65f3d2c78bb8', firmaContenido: 'fp-65f3d2c78bb8b18b0083610dd97d271f', aliasLegadoP11B: '3ESO-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-010:s-6e38a80abf36', firmaContenido: 'fp-6e38a80abf36428cb70ad8c05b7719b0', aliasLegadoP11B: '3ESO-010:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-011": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-011:s-37d23ba868fb', firmaContenido: 'fp-37d23ba868fb5f720b222222202452be', aliasLegadoP11B: '3ESO-011:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-012": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-012:s-a4799062e404', firmaContenido: 'fp-a4799062e404b1b6a2800af488708b0a', aliasLegadoP11B: '3ESO-012:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-012:s-7d881f6446d3', firmaContenido: 'fp-7d881f6446d3cd208ff6dfb654dafc44', aliasLegadoP11B: '3ESO-012:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-013": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-013:s-91b8916550fa', firmaContenido: 'fp-91b8916550fa6279d38e312ba1234c15', aliasLegadoP11B: '3ESO-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-013:s-8d676ab71580', firmaContenido: 'fp-8d676ab715807d833816ee455afdcae7', aliasLegadoP11B: '3ESO-013:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-014": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-014:s-bdebddac94b7', firmaContenido: 'fp-bdebddac94b762fccf6b4dcafad8c640', aliasLegadoP11B: '3ESO-014:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-015": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-015:s-8c132c2162ec', firmaContenido: 'fp-8c132c2162ec67c99ed4f32b8cc05095', aliasLegadoP11B: '3ESO-015:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-015:s-37faccadb784', firmaContenido: 'fp-37faccadb7841ca575487e3fc61e90c1', aliasLegadoP11B: '3ESO-015:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-016": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-016:s-c75269d6c60c', firmaContenido: 'fp-c75269d6c60ceb0ef17bb1980dc75c6a', aliasLegadoP11B: '3ESO-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-016:s-48ad79ff738e', firmaContenido: 'fp-48ad79ff738e78abe5b83089d451d70f', aliasLegadoP11B: '3ESO-016:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-017": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-017:s-f9171e32f2dd', firmaContenido: 'fp-f9171e32f2dd574c7d72aa0c6d7568b8', aliasLegadoP11B: '3ESO-017:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-018": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-018:s-c17c14414d17', firmaContenido: 'fp-c17c14414d17db8174058fc32d11e685', aliasLegadoP11B: '3ESO-018:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-018:s-311777ffda3e', firmaContenido: 'fp-311777ffda3ea0f31a1964c51a5256a7', aliasLegadoP11B: '3ESO-018:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-019": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-019:s-b07ab00c3609', firmaContenido: 'fp-b07ab00c36095a1aa3150efe987396c6', aliasLegadoP11B: '3ESO-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-019:s-e9d4654755d4', firmaContenido: 'fp-e9d4654755d48913ffafe0f990afe3df', aliasLegadoP11B: '3ESO-019:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-020": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-020:s-4af0e4ddca16', firmaContenido: 'fp-4af0e4ddca16abe99e6f4a43bc49d195', aliasLegadoP11B: '3ESO-020:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-021": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-021:s-b2c1856fdb33', firmaContenido: 'fp-b2c1856fdb33853316e83dd93310779f', aliasLegadoP11B: '3ESO-021:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-021:s-d3bc5eca895b', firmaContenido: 'fp-d3bc5eca895b4d243cdc09486ecb6f60', aliasLegadoP11B: '3ESO-021:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-022": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-022:s-2230e76343d7', firmaContenido: 'fp-2230e76343d7acc72238bf5d2d21a55b', aliasLegadoP11B: '3ESO-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-022:s-8391d5529c7a', firmaContenido: 'fp-8391d5529c7a2c8e74a24a245cba29e2', aliasLegadoP11B: '3ESO-022:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-023": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-023:s-17e5ebb8b15a', firmaContenido: 'fp-17e5ebb8b15a5a120938884abdc48186', aliasLegadoP11B: '3ESO-023:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-024": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-024:s-3dca5da770f5', firmaContenido: 'fp-3dca5da770f55f432a7f40c9241fda1f', aliasLegadoP11B: '3ESO-024:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-024:s-24206603ddf7', firmaContenido: 'fp-24206603ddf71fef8de871c92b6c61bb', aliasLegadoP11B: '3ESO-024:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-025": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-025:s-a290d6a0e944', firmaContenido: 'fp-a290d6a0e944fd0cc324cc2a2fd8d488', aliasLegadoP11B: '3ESO-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-025:s-7b67a8551a8c', firmaContenido: 'fp-7b67a8551a8cb7511ad45203d7dc3cad', aliasLegadoP11B: '3ESO-025:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-026": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-026:s-52c1fb1d0da9', firmaContenido: 'fp-52c1fb1d0da9e499ee3c3b03736ff995', aliasLegadoP11B: '3ESO-026:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-027": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-027:s-664e84df28a5', firmaContenido: 'fp-664e84df28a532bb5db9a595f2666bd7', aliasLegadoP11B: '3ESO-027:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-027:s-1a672fc8cc34', firmaContenido: 'fp-1a672fc8cc341e1cf94d7dce28cd6300', aliasLegadoP11B: '3ESO-027:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-028": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-028:s-c268485d6a74', firmaContenido: 'fp-c268485d6a7415cdd9294f3798457a71', aliasLegadoP11B: '3ESO-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-028:s-171762d3a3f8', firmaContenido: 'fp-171762d3a3f8f747747595b99e7e7f5b', aliasLegadoP11B: '3ESO-028:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-029": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-029:s-543435ac329e', firmaContenido: 'fp-543435ac329e8e46a78998eeba11ef42', aliasLegadoP11B: '3ESO-029:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-030": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-030:s-4c7ba33b9b06', firmaContenido: 'fp-4c7ba33b9b06209735895a01832e3fcb', aliasLegadoP11B: '3ESO-030:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-030:s-6b04b6b5d795', firmaContenido: 'fp-6b04b6b5d7959939e5daac93ed5da9d5', aliasLegadoP11B: '3ESO-030:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-031": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-031:s-f09c0421d073', firmaContenido: 'fp-f09c0421d07390a5eef74bf7188850d1', aliasLegadoP11B: '3ESO-031:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-031:s-d93177593297', firmaContenido: 'fp-d93177593297f9cd235f5f272bfb3ea1', aliasLegadoP11B: '3ESO-031:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-032": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-032:s-a3c65ddbf55d', firmaContenido: 'fp-a3c65ddbf55d30f7d0bf7be1acc7ca13', aliasLegadoP11B: '3ESO-032:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-033": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-033:s-2871561336fe', firmaContenido: 'fp-2871561336fe442fb63ec8d1fbe3f21b', aliasLegadoP11B: '3ESO-033:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-033:s-39150e0bb835', firmaContenido: 'fp-39150e0bb835b12f1df07f7df92f7663', aliasLegadoP11B: '3ESO-033:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-034": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-034:s-2072442220d5', firmaContenido: 'fp-2072442220d5287cdd5d37f8971ef2a0', aliasLegadoP11B: '3ESO-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-034:s-b10af9d681e7', firmaContenido: 'fp-b10af9d681e77dfa91fc00e010cb1296', aliasLegadoP11B: '3ESO-034:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-035": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-035:s-5d2fd864c95e', firmaContenido: 'fp-5d2fd864c95ec9d0ddfaf6326b00562c', aliasLegadoP11B: '3ESO-035:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-036": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-036:s-927504e1babd', firmaContenido: 'fp-927504e1babd1a79229bb92b1e847f35', aliasLegadoP11B: '3ESO-036:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-036:s-57fc7e5dc0ef', firmaContenido: 'fp-57fc7e5dc0ef103d92f7f7ffea43fb09', aliasLegadoP11B: '3ESO-036:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-037": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-037:s-22560a15fc75', firmaContenido: 'fp-22560a15fc759f554cc73a172bd4b2d9', aliasLegadoP11B: '3ESO-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-037:s-7db731f303e2', firmaContenido: 'fp-7db731f303e2b027802a2ad98d52863b', aliasLegadoP11B: '3ESO-037:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-038": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-038:s-646a03245eb6', firmaContenido: 'fp-646a03245eb601ac6902de3e014d0690', aliasLegadoP11B: '3ESO-038:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-039": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-039:s-8f7a73fb6379', firmaContenido: 'fp-8f7a73fb637953a7e45f7409b2120b13', aliasLegadoP11B: '3ESO-039:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-039:s-ef7e2c253d11', firmaContenido: 'fp-ef7e2c253d11c2f512be470f39816e71', aliasLegadoP11B: '3ESO-039:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-040": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-040:s-daa19a74e886', firmaContenido: 'fp-daa19a74e88608f6fe12193a5476f332', aliasLegadoP11B: '3ESO-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-040:s-a61a918f7dc3', firmaContenido: 'fp-a61a918f7dc398fbdabe7fe53c256827', aliasLegadoP11B: '3ESO-040:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-041": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-041:s-9100926c27c9', firmaContenido: 'fp-9100926c27c9086afa7823027c9a5386', aliasLegadoP11B: '3ESO-041:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-042": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-042:s-19af3377d1d6', firmaContenido: 'fp-19af3377d1d6a2db9ec00b9d07a94daf', aliasLegadoP11B: '3ESO-042:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-042:s-239bd62b351d', firmaContenido: 'fp-239bd62b351d606781b8a62debbcb67b', aliasLegadoP11B: '3ESO-042:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-043": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-043:s-da61195c149e', firmaContenido: 'fp-da61195c149e0ccaf90e55babb88915e', aliasLegadoP11B: '3ESO-043:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-043:s-a539262de101', firmaContenido: 'fp-a539262de10142d1708dec63ed6bc87d', aliasLegadoP11B: '3ESO-043:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-044": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-044:s-5491cdd0851c', firmaContenido: 'fp-5491cdd0851c92a091ca01f2c3f03bec', aliasLegadoP11B: '3ESO-044:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-045": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-045:s-fec60ad6b764', firmaContenido: 'fp-fec60ad6b764074cccab20106535a290', aliasLegadoP11B: '3ESO-045:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-045:s-aeebb66ceb75', firmaContenido: 'fp-aeebb66ceb75d64e02dbc1b2a9f6549a', aliasLegadoP11B: '3ESO-045:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-046": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-046:s-5002c43cc83b', firmaContenido: 'fp-5002c43cc83b4d1843530e62986168c4', aliasLegadoP11B: '3ESO-046:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-046:s-fbf0dc8f3001', firmaContenido: 'fp-fbf0dc8f30013b734c903b652dc67aaf', aliasLegadoP11B: '3ESO-046:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-047": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-047:s-e307be7848b8', firmaContenido: 'fp-e307be7848b8781009ff7d9ab8f738dc', aliasLegadoP11B: '3ESO-047:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-048": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-048:s-fe6585ba8c52', firmaContenido: 'fp-fe6585ba8c52327e0f52b690d32b6bb2', aliasLegadoP11B: '3ESO-048:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-048:s-37f25e83bb60', firmaContenido: 'fp-37f25e83bb603bf7401a8855479ccfd3', aliasLegadoP11B: '3ESO-048:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-049": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-049:s-a7faa6c6421b', firmaContenido: 'fp-a7faa6c6421b2a1e29e7a418f2e13502', aliasLegadoP11B: '3ESO-049:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-049:s-b44bfb4494d6', firmaContenido: 'fp-b44bfb4494d658f0e78f5f1e006dd85c', aliasLegadoP11B: '3ESO-049:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-050": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-050:s-6b507ba66a66', firmaContenido: 'fp-6b507ba66a66c4125815f44ce101147e', aliasLegadoP11B: '3ESO-050:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-051": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-051:s-70955dfce63b', firmaContenido: 'fp-70955dfce63b7396dac6dcdae41f687a', aliasLegadoP11B: '3ESO-051:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-051:s-82d4c97f0452', firmaContenido: 'fp-82d4c97f0452948ba073d00186696527', aliasLegadoP11B: '3ESO-051:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-052": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-052:s-9167aad14892', firmaContenido: 'fp-9167aad14892dc71fa8263c380396ed5', aliasLegadoP11B: '3ESO-052:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-052:s-1700bda1d4dc', firmaContenido: 'fp-1700bda1d4dc342975b0b7ebf66a8f9d', aliasLegadoP11B: '3ESO-052:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-053": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-053:s-c3dedbc030b2', firmaContenido: 'fp-c3dedbc030b217e631bebd9ae2d09ae2', aliasLegadoP11B: '3ESO-053:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-054": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-054:s-af1b1aefb7ca', firmaContenido: 'fp-af1b1aefb7caf74b3ee44ab9c0a4d5ff', aliasLegadoP11B: '3ESO-054:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-054:s-d4ea88576f16', firmaContenido: 'fp-d4ea88576f16045b3cfcffe1c257a2e7', aliasLegadoP11B: '3ESO-054:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-055": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-055:s-0d90c8767cf9', firmaContenido: 'fp-0d90c8767cf9031c11468c18feba16a8', aliasLegadoP11B: '3ESO-055:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-055:s-c3905c07ed21', firmaContenido: 'fp-c3905c07ed21ef5b917147b928b019ef', aliasLegadoP11B: '3ESO-055:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-056": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-056:s-df876aebae87', firmaContenido: 'fp-df876aebae8764373721cde55499d673', aliasLegadoP11B: '3ESO-056:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-057": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-057:s-0db2ea478f6f', firmaContenido: 'fp-0db2ea478f6f31b39e3959014f2db0a7', aliasLegadoP11B: '3ESO-057:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-057:s-98c14972d001', firmaContenido: 'fp-98c14972d001b0e8f66b705801f47214', aliasLegadoP11B: '3ESO-057:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-058": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-058:s-6fdc02f3711c', firmaContenido: 'fp-6fdc02f3711ccd57e29b3abd57185bc3', aliasLegadoP11B: '3ESO-058:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-058:s-d990e6162e9e', firmaContenido: 'fp-d990e6162e9e2dd8aad4ac9483b05c84', aliasLegadoP11B: '3ESO-058:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-059": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-059:s-b85d7eca22af', firmaContenido: 'fp-b85d7eca22af6beea0632848e794de5a', aliasLegadoP11B: '3ESO-059:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-060": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-060:s-059ff359f416', firmaContenido: 'fp-059ff359f41699f9858dfe1bf246ea15', aliasLegadoP11B: '3ESO-060:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-060:s-b991583dec77', firmaContenido: 'fp-b991583dec7753858f491d470f6b5771', aliasLegadoP11B: '3ESO-060:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-061": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-061:s-67514889b42a', firmaContenido: 'fp-67514889b42a705d01e92c6f27bea449', aliasLegadoP11B: '3ESO-061:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-061:s-065d12af1525', firmaContenido: 'fp-065d12af152535d3014ecfc1c9620c37', aliasLegadoP11B: '3ESO-061:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-062": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-062:s-882e4952bca2', firmaContenido: 'fp-882e4952bca21494fbafa2989f8e4cd8', aliasLegadoP11B: '3ESO-062:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-063": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-063:s-6e9d2ddc01b3', firmaContenido: 'fp-6e9d2ddc01b3c28ee5561262a98a24d2', aliasLegadoP11B: '3ESO-063:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-063:s-2459bcfee35a', firmaContenido: 'fp-2459bcfee35abeeef02a5fec2052a022', aliasLegadoP11B: '3ESO-063:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-064": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-064:s-dc382dbf4010', firmaContenido: 'fp-dc382dbf40101ce342170349a550e9c7', aliasLegadoP11B: '3ESO-064:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-064:s-056a61ab1786', firmaContenido: 'fp-056a61ab17865e17ec2e49494013c1b3', aliasLegadoP11B: '3ESO-064:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-065": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-065:s-e0f290eaff25', firmaContenido: 'fp-e0f290eaff25ce2891a65d7468bfc32c', aliasLegadoP11B: '3ESO-065:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-066": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-066:s-c0badde36276', firmaContenido: 'fp-c0badde362766ea76e146e252b61dd7b', aliasLegadoP11B: '3ESO-066:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-066:s-2557d7180994', firmaContenido: 'fp-2557d7180994a97eccdc5d9ab59df042', aliasLegadoP11B: '3ESO-066:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-067": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-067:s-f81828dae879', firmaContenido: 'fp-f81828dae879d55a95a4a7247e083e0e', aliasLegadoP11B: '3ESO-067:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-067:s-2ebf6c83e016', firmaContenido: 'fp-2ebf6c83e0169bbfc006244d07f6abcb', aliasLegadoP11B: '3ESO-067:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-068": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-068:s-c8489f5297cd', firmaContenido: 'fp-c8489f5297cd4a403f3cd74c63986ecc', aliasLegadoP11B: '3ESO-068:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-069": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-069:s-a86c749fb1f1', firmaContenido: 'fp-a86c749fb1f1a7db7f3e38e1da6a6937', aliasLegadoP11B: '3ESO-069:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-069:s-fce89bdf206e', firmaContenido: 'fp-fce89bdf206e4fdb62524c61ea34fb0f', aliasLegadoP11B: '3ESO-069:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-070": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-070:s-39a8c2df4246', firmaContenido: 'fp-39a8c2df42466b034626d3418d1a298f', aliasLegadoP11B: '3ESO-070:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-070:s-c3573b881d9d', firmaContenido: 'fp-c3573b881d9dfb92ba7620daff1e267e', aliasLegadoP11B: '3ESO-070:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-071": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-071:s-5d0172ddcff8', firmaContenido: 'fp-5d0172ddcff82ac180330913828cd5ad', aliasLegadoP11B: '3ESO-071:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-072": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-072:s-2cfb9e7b2752', firmaContenido: 'fp-2cfb9e7b2752523752cb5129214e05bb', aliasLegadoP11B: '3ESO-072:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-072:s-b991583dec77', firmaContenido: 'fp-b991583dec7753858f491d470f6b5771', aliasLegadoP11B: '3ESO-072:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-073": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-073:s-2edadc2dbf86', firmaContenido: 'fp-2edadc2dbf860ea502e7e97f91015851', aliasLegadoP11B: '3ESO-073:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-073:s-4a96a2d1c536', firmaContenido: 'fp-4a96a2d1c5368e598d0952b3419b68ad', aliasLegadoP11B: '3ESO-073:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-074": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-074:s-37fe441ad67d', firmaContenido: 'fp-37fe441ad67ddfba3d3578a04f1a333e', aliasLegadoP11B: '3ESO-074:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-075": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-075:s-3cacbb15bd1b', firmaContenido: 'fp-3cacbb15bd1be5c56afdd69733ac9589', aliasLegadoP11B: '3ESO-075:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-075:s-ee8c976ab909', firmaContenido: 'fp-ee8c976ab9093e9aba053ca06066fe5e', aliasLegadoP11B: '3ESO-075:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-076": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-076:s-d0b0041c13e8', firmaContenido: 'fp-d0b0041c13e8f3fae77e290e3ced87c6', aliasLegadoP11B: '3ESO-076:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-076:s-ab2ad84b3bbd', firmaContenido: 'fp-ab2ad84b3bbdd3870d6710dd55dffa73', aliasLegadoP11B: '3ESO-076:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-077": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-077:s-317a7a872918', firmaContenido: 'fp-317a7a87291884ab573b17f1a2eb584f', aliasLegadoP11B: '3ESO-077:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-078": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-078:s-697079826cee', firmaContenido: 'fp-697079826cee3656c530347cfe484be2', aliasLegadoP11B: '3ESO-078:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-078:s-9f173388854b', firmaContenido: 'fp-9f173388854bedd085d4424684ff1e3c', aliasLegadoP11B: '3ESO-078:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-079": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-079:s-c379aab80d6f', firmaContenido: 'fp-c379aab80d6f24623b4210f63bf018ae', aliasLegadoP11B: '3ESO-079:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-079:s-7e01418f6f13', firmaContenido: 'fp-7e01418f6f131d03f083a63d2bc143df', aliasLegadoP11B: '3ESO-079:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-080": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-080:s-6a07bba2a23a', firmaContenido: 'fp-6a07bba2a23a7ecc8466af647453a5e8', aliasLegadoP11B: '3ESO-080:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-081": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-081:s-44ace71f5db5', firmaContenido: 'fp-44ace71f5db5722b90d1b0fde3351e27', aliasLegadoP11B: '3ESO-081:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-081:s-004ff4697225', firmaContenido: 'fp-004ff46972252b69f3ca6a9ba341d65d', aliasLegadoP11B: '3ESO-081:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-082": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-082:s-2b47d30c971f', firmaContenido: 'fp-2b47d30c971f265230dd0f8254f984b6', aliasLegadoP11B: '3ESO-082:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-082:s-85a59fb66a88', firmaContenido: 'fp-85a59fb66a88c966fc703f802c716f92', aliasLegadoP11B: '3ESO-082:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-083": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-083:s-6f47ec04160a', firmaContenido: 'fp-6f47ec04160a670032cd8e920b57c88c', aliasLegadoP11B: '3ESO-083:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-084": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-084:s-b0d513571c9b', firmaContenido: 'fp-b0d513571c9b7543b44de919d705e2df', aliasLegadoP11B: '3ESO-084:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-084:s-23f430c37cf8', firmaContenido: 'fp-23f430c37cf8672f0f93e909edf6f3fb', aliasLegadoP11B: '3ESO-084:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-085": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-085:s-db54580f6780', firmaContenido: 'fp-db54580f6780c67bc0c0eec916c76caf', aliasLegadoP11B: '3ESO-085:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-085:s-a9a9241fb252', firmaContenido: 'fp-a9a9241fb2525e0bb507e555fb4037d7', aliasLegadoP11B: '3ESO-085:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-086": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-086:s-a6c2516c1642', firmaContenido: 'fp-a6c2516c16427672313b6192bfbc51c6', aliasLegadoP11B: '3ESO-086:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-087": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-087:s-5c0c960fd243', firmaContenido: 'fp-5c0c960fd243c9a3f340ec29bbf9bccf', aliasLegadoP11B: '3ESO-087:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-087:s-0e4c16945741', firmaContenido: 'fp-0e4c169457415ba87ce62392d43327bc', aliasLegadoP11B: '3ESO-087:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-088": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-088:s-05899c588d0c', firmaContenido: 'fp-05899c588d0c957465dad85674ce31f8', aliasLegadoP11B: '3ESO-088:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-088:s-9fb39914b81d', firmaContenido: 'fp-9fb39914b81dd4fafdb43a02fb6f3ffe', aliasLegadoP11B: '3ESO-088:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-089": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-089:s-e412ccc228a4', firmaContenido: 'fp-e412ccc228a41d40cf31ef242c32ae04', aliasLegadoP11B: '3ESO-089:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-090": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-090:s-ed1cc3f2de7c', firmaContenido: 'fp-ed1cc3f2de7c4d0e45b6269817e1de3a', aliasLegadoP11B: '3ESO-090:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-090:s-62039d2f926d', firmaContenido: 'fp-62039d2f926d482b95e560c174ed6ddf', aliasLegadoP11B: '3ESO-090:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-091": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-091:s-9678c98316d1', firmaContenido: 'fp-9678c98316d10f97a7e504f1c4e15083', aliasLegadoP11B: '3ESO-091:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-091:s-d93177593297', firmaContenido: 'fp-d93177593297f9cd235f5f272bfb3ea1', aliasLegadoP11B: '3ESO-091:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-092": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-092:s-32ea6c9b05c2', firmaContenido: 'fp-32ea6c9b05c2bdef2f59b83dece29b33', aliasLegadoP11B: '3ESO-092:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-093": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-093:s-f5285ce9aca8', firmaContenido: 'fp-f5285ce9aca8ffc1fefaeddb2825f2dd', aliasLegadoP11B: '3ESO-093:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-093:s-6fa0aca9fe2f', firmaContenido: 'fp-6fa0aca9fe2f12f14eefd543e0264c05', aliasLegadoP11B: '3ESO-093:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-094": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-094:s-b9810d6bdf7b', firmaContenido: 'fp-b9810d6bdf7be5ef9cd50dddef98692b', aliasLegadoP11B: '3ESO-094:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-094:s-c8566f84e758', firmaContenido: 'fp-c8566f84e7586cbcee17652e5c95df58', aliasLegadoP11B: '3ESO-094:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-095": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-095:s-e91a2c9d2548', firmaContenido: 'fp-e91a2c9d25489a2dca485067d22af281', aliasLegadoP11B: '3ESO-095:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-096": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-096:s-f5c59f6a5eb9', firmaContenido: 'fp-f5c59f6a5eb99fdace1a24803dbb5486', aliasLegadoP11B: '3ESO-096:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-096:s-76554a04e9e8', firmaContenido: 'fp-76554a04e9e80ac247606f2e088c8266', aliasLegadoP11B: '3ESO-096:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-097": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-097:s-1ae4ef2b973e', firmaContenido: 'fp-1ae4ef2b973ee58722a675bd9fcef443', aliasLegadoP11B: '3ESO-097:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-097:s-2af0931f66fc', firmaContenido: 'fp-2af0931f66fc8acb187041396efe72d7', aliasLegadoP11B: '3ESO-097:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-098": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-098:s-5c109958023c', firmaContenido: 'fp-5c109958023c4cecf58f86f2cadaa2c8', aliasLegadoP11B: '3ESO-098:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-099": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-099:s-82f0569e2560', firmaContenido: 'fp-82f0569e25605326e4f68a98a6f7d6ca', aliasLegadoP11B: '3ESO-099:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-099:s-0a8a294ebd7f', firmaContenido: 'fp-0a8a294ebd7fd8762134561cbdd8a87a', aliasLegadoP11B: '3ESO-099:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-100": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-100:s-286dcfd79c21', firmaContenido: 'fp-286dcfd79c214eb30a487d25aea79667', aliasLegadoP11B: '3ESO-100:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-100:s-534d6be5c926', firmaContenido: 'fp-534d6be5c926db05e64f78af911aa8c9', aliasLegadoP11B: '3ESO-100:p2', ordenOriginal: 2 }),
  ]),
  "4A-001": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-001:s-b168670c589b', firmaContenido: 'fp-b168670c589b22f474d5e40af536c460', aliasLegadoP11B: '4A-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-001:s-38930ff69908', firmaContenido: 'fp-38930ff6990878d4fbc4f2e0be38f850', aliasLegadoP11B: '4A-001:p2', ordenOriginal: 2 }),
  ]),
  "4A-002": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-002:s-620c7f5afdd1', firmaContenido: 'fp-620c7f5afdd14ce065408f40a54a7a6c', aliasLegadoP11B: '4A-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-002:s-249a536423a7', firmaContenido: 'fp-249a536423a71d36948190c693d0b15a', aliasLegadoP11B: '4A-002:p2', ordenOriginal: 2 }),
  ]),
  "4A-003": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-003:s-3e77f1a06ec8', firmaContenido: 'fp-3e77f1a06ec8dcac77773a1e27a60e68', aliasLegadoP11B: '4A-003:p1', ordenOriginal: 1 }),
  ]),
  "4A-004": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-004:s-4e3449a6c69a', firmaContenido: 'fp-4e3449a6c69a4b3a82a7e234d64b0d7e', aliasLegadoP11B: '4A-004:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-004:s-604988af5edd', firmaContenido: 'fp-604988af5edd3dbb02e165d555e918ff', aliasLegadoP11B: '4A-004:p2', ordenOriginal: 2 }),
  ]),
  "4A-005": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-005:s-bdd79ce39c29', firmaContenido: 'fp-bdd79ce39c2905e724012c19367b2713', aliasLegadoP11B: '4A-005:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-005:s-3a726452d1b6', firmaContenido: 'fp-3a726452d1b6db087ab52dc8f05f509c', aliasLegadoP11B: '4A-005:p2', ordenOriginal: 2 }),
  ]),
  "4A-006": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-006:s-a5a768a0d6d2', firmaContenido: 'fp-a5a768a0d6d2a0123784ea5e279dc686', aliasLegadoP11B: '4A-006:p1', ordenOriginal: 1 }),
  ]),
  "4A-007": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-007:s-8f508905793a', firmaContenido: 'fp-8f508905793af4a92b0e0e833866d99d', aliasLegadoP11B: '4A-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-007:s-5d271c2e25e6', firmaContenido: 'fp-5d271c2e25e648ccb981b20c22efcbc8', aliasLegadoP11B: '4A-007:p2', ordenOriginal: 2 }),
  ]),
  "4A-008": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-008:s-6b7557c9ac8d', firmaContenido: 'fp-6b7557c9ac8d24511ccba653978c227d', aliasLegadoP11B: '4A-008:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-008:s-65766e9224c9', firmaContenido: 'fp-65766e9224c9b98c52e96274f0c591a8', aliasLegadoP11B: '4A-008:p2', ordenOriginal: 2 }),
  ]),
  "4A-009": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-009:s-913c0a6b1114', firmaContenido: 'fp-913c0a6b1114b76f8cc75859f41767f3', aliasLegadoP11B: '4A-009:p1', ordenOriginal: 1 }),
  ]),
  "4A-010": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-010:s-3ae50c4f369c', firmaContenido: 'fp-3ae50c4f369c3ff3e806e2e55729033f', aliasLegadoP11B: '4A-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-010:s-59883708a51d', firmaContenido: 'fp-59883708a51d6ac0081b4c5659e73fe4', aliasLegadoP11B: '4A-010:p2', ordenOriginal: 2 }),
  ]),
  "4A-011": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-011:s-95da788b7b61', firmaContenido: 'fp-95da788b7b613c9f7bfb29ade1b25ad3', aliasLegadoP11B: '4A-011:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-011:s-99a711af8843', firmaContenido: 'fp-99a711af8843694b82f4a0111394263f', aliasLegadoP11B: '4A-011:p2', ordenOriginal: 2 }),
  ]),
  "4A-012": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-012:s-847171f18b0c', firmaContenido: 'fp-847171f18b0ca3416be8807b7aa2a0ad', aliasLegadoP11B: '4A-012:p1', ordenOriginal: 1 }),
  ]),
  "4A-013": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-013:s-06ce56dbbc90', firmaContenido: 'fp-06ce56dbbc90b7476d4f8afd3948b94b', aliasLegadoP11B: '4A-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-013:s-38357f9e4944', firmaContenido: 'fp-38357f9e49448d745c937eccf08a6b48', aliasLegadoP11B: '4A-013:p2', ordenOriginal: 2 }),
  ]),
  "4A-014": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-014:s-14eefd7c4803', firmaContenido: 'fp-14eefd7c48039a74866d252a2a9b7c78', aliasLegadoP11B: '4A-014:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-014:s-790406291911', firmaContenido: 'fp-79040629191118f12d68e90b868c98c5', aliasLegadoP11B: '4A-014:p2', ordenOriginal: 2 }),
  ]),
  "4A-015": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-015:s-e0879648ab9f', firmaContenido: 'fp-e0879648ab9f604001c37dea894e31b4', aliasLegadoP11B: '4A-015:p1', ordenOriginal: 1 }),
  ]),
  "4A-016": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-016:s-5d16b6d2416e', firmaContenido: 'fp-5d16b6d2416ee914170cece8c7f784b8', aliasLegadoP11B: '4A-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-016:s-ef10e4629041', firmaContenido: 'fp-ef10e4629041d184c46c2c5812a56078', aliasLegadoP11B: '4A-016:p2', ordenOriginal: 2 }),
  ]),
  "4A-017": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-017:s-0196740977a5', firmaContenido: 'fp-0196740977a5fbe5991e2157ab1cc099', aliasLegadoP11B: '4A-017:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-017:s-d1eeff3cf832', firmaContenido: 'fp-d1eeff3cf83271c61d4a384235102aca', aliasLegadoP11B: '4A-017:p2', ordenOriginal: 2 }),
  ]),
  "4A-018": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-018:s-9d3f202bd7f9', firmaContenido: 'fp-9d3f202bd7f9be7f214ec931d96cfb93', aliasLegadoP11B: '4A-018:p1', ordenOriginal: 1 }),
  ]),
  "4A-019": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-019:s-fd18669addc3', firmaContenido: 'fp-fd18669addc3a9f4b150a66455381fb8', aliasLegadoP11B: '4A-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-019:s-622b96b99d6c', firmaContenido: 'fp-622b96b99d6c349d5a2557cfcc75a001', aliasLegadoP11B: '4A-019:p2', ordenOriginal: 2 }),
  ]),
  "4A-020": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-020:s-d6730712f0a5', firmaContenido: 'fp-d6730712f0a52d0048c6ec6037522054', aliasLegadoP11B: '4A-020:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-020:s-35c53fe62170', firmaContenido: 'fp-35c53fe62170c858e6c842780c510a24', aliasLegadoP11B: '4A-020:p2', ordenOriginal: 2 }),
  ]),
  "4A-021": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-021:s-b8fe12d86e5b', firmaContenido: 'fp-b8fe12d86e5bc9fed0e3b29efb865d6a', aliasLegadoP11B: '4A-021:p1', ordenOriginal: 1 }),
  ]),
  "4A-022": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-022:s-be09b30e70a7', firmaContenido: 'fp-be09b30e70a7f88c99b678b06d9a73c8', aliasLegadoP11B: '4A-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-022:s-c5b38e662449', firmaContenido: 'fp-c5b38e6624497bec13c8faf87d543f58', aliasLegadoP11B: '4A-022:p2', ordenOriginal: 2 }),
  ]),
  "4A-023": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-023:s-9e0ba7a7bd6a', firmaContenido: 'fp-9e0ba7a7bd6a7fe3745d1ba9ef218e2f', aliasLegadoP11B: '4A-023:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-023:s-fad1a3531421', firmaContenido: 'fp-fad1a35314214e5fc78f067553b2ff63', aliasLegadoP11B: '4A-023:p2', ordenOriginal: 2 }),
  ]),
  "4A-024": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-024:s-e2eb668f48ae', firmaContenido: 'fp-e2eb668f48ae2ca3e7cfced513a92c0f', aliasLegadoP11B: '4A-024:p1', ordenOriginal: 1 }),
  ]),
  "4A-025": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-025:s-a7863e0af6f3', firmaContenido: 'fp-a7863e0af6f30e9243dabb0893565156', aliasLegadoP11B: '4A-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-025:s-60f53bde4d46', firmaContenido: 'fp-60f53bde4d46ada44a5ea53ceb310ac8', aliasLegadoP11B: '4A-025:p2', ordenOriginal: 2 }),
  ]),
  "4A-026": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-026:s-c24d75a93df8', firmaContenido: 'fp-c24d75a93df846e9296b41e319693c2d', aliasLegadoP11B: '4A-026:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-026:s-dcc4b0041e1e', firmaContenido: 'fp-dcc4b0041e1eb806228aa7a6c8180382', aliasLegadoP11B: '4A-026:p2', ordenOriginal: 2 }),
  ]),
  "4A-027": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-027:s-f6871aa47ac1', firmaContenido: 'fp-f6871aa47ac13a4e16670b425ac72cf2', aliasLegadoP11B: '4A-027:p1', ordenOriginal: 1 }),
  ]),
  "4A-028": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-028:s-55b36c96170f', firmaContenido: 'fp-55b36c96170f6de436c59ad07e3f5ba8', aliasLegadoP11B: '4A-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-028:s-672af9ec3bfe', firmaContenido: 'fp-672af9ec3bfe04ae8f8fab2e2721786a', aliasLegadoP11B: '4A-028:p2', ordenOriginal: 2 }),
  ]),
  "4A-029": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-029:s-595083e5a43e', firmaContenido: 'fp-595083e5a43ed9bdca25164f04106821', aliasLegadoP11B: '4A-029:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-029:s-dcbdc6cc81df', firmaContenido: 'fp-dcbdc6cc81dfaaf68e810d32b62fe15a', aliasLegadoP11B: '4A-029:p2', ordenOriginal: 2 }),
  ]),
  "4A-030": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-030:s-5244573efd7e', firmaContenido: 'fp-5244573efd7eea7cc177bf30c97711d8', aliasLegadoP11B: '4A-030:p1', ordenOriginal: 1 }),
  ]),
  "4A-031": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-031:s-5c2b10cf3469', firmaContenido: 'fp-5c2b10cf3469041b64077471171e0237', aliasLegadoP11B: '4A-031:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-031:s-515548f724fb', firmaContenido: 'fp-515548f724fb79cb60600c51e14918b7', aliasLegadoP11B: '4A-031:p2', ordenOriginal: 2 }),
  ]),
  "4A-032": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-032:s-a83a420dba00', firmaContenido: 'fp-a83a420dba0092d5ad7db61fea6bddc1', aliasLegadoP11B: '4A-032:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-032:s-5c9b77c3ee8a', firmaContenido: 'fp-5c9b77c3ee8aa32fbd2512b579b1b72b', aliasLegadoP11B: '4A-032:p2', ordenOriginal: 2 }),
  ]),
  "4A-033": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-033:s-d48e5f8dc7ad', firmaContenido: 'fp-d48e5f8dc7adb6e1738f1cd330386a1d', aliasLegadoP11B: '4A-033:p1', ordenOriginal: 1 }),
  ]),
  "4A-034": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-034:s-be09b30e70a7', firmaContenido: 'fp-be09b30e70a7f88c99b678b06d9a73c8', aliasLegadoP11B: '4A-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-034:s-4aa713564330', firmaContenido: 'fp-4aa713564330cb44e3d8b128dc6709d0', aliasLegadoP11B: '4A-034:p2', ordenOriginal: 2 }),
  ]),
  "4A-035": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-035:s-b66b57db807a', firmaContenido: 'fp-b66b57db807a023f66ca2095bb4d668b', aliasLegadoP11B: '4A-035:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-035:s-6ea0564b31c4', firmaContenido: 'fp-6ea0564b31c4506f66a27721c8707f8b', aliasLegadoP11B: '4A-035:p2', ordenOriginal: 2 }),
  ]),
  "4A-036": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-036:s-12b100b47941', firmaContenido: 'fp-12b100b4794179d644f85ceea9aa580a', aliasLegadoP11B: '4A-036:p1', ordenOriginal: 1 }),
  ]),
  "4A-037": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-037:s-9c8af401c7ba', firmaContenido: 'fp-9c8af401c7ba7fa9b5367ffb897df015', aliasLegadoP11B: '4A-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-037:s-db56ba6a5a6a', firmaContenido: 'fp-db56ba6a5a6ab6006527dfd009061094', aliasLegadoP11B: '4A-037:p2', ordenOriginal: 2 }),
  ]),
  "4A-038": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-038:s-459556b66cea', firmaContenido: 'fp-459556b66cea01921eba423027f30fee', aliasLegadoP11B: '4A-038:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-038:s-6382e4aa1e03', firmaContenido: 'fp-6382e4aa1e034974204be094bade6bc0', aliasLegadoP11B: '4A-038:p2', ordenOriginal: 2 }),
  ]),
  "4A-039": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-039:s-6aba8edf75ec', firmaContenido: 'fp-6aba8edf75ecb82b42845b29b90fe55f', aliasLegadoP11B: '4A-039:p1', ordenOriginal: 1 }),
  ]),
  "4A-040": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-040:s-01a0841ef334', firmaContenido: 'fp-01a0841ef334ec8a9e456ca4a8209bce', aliasLegadoP11B: '4A-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-040:s-03f6f392fe83', firmaContenido: 'fp-03f6f392fe830de83240de543e7f0ccc', aliasLegadoP11B: '4A-040:p2', ordenOriginal: 2 }),
  ]),
  "4A-041": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-041:s-61bbb480ac83', firmaContenido: 'fp-61bbb480ac83acf6ccf56ae238d4001a', aliasLegadoP11B: '4A-041:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-041:s-be0e768af540', firmaContenido: 'fp-be0e768af540bc504ff766c01da5fe94', aliasLegadoP11B: '4A-041:p2', ordenOriginal: 2 }),
  ]),
  "4A-042": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-042:s-25d72c5ce5bf', firmaContenido: 'fp-25d72c5ce5bfc30e7dc41f5a80d2ab9a', aliasLegadoP11B: '4A-042:p1', ordenOriginal: 1 }),
  ]),
  "4A-043": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-043:s-a177c7286eea', firmaContenido: 'fp-a177c7286eea886e844a314274264eba', aliasLegadoP11B: '4A-043:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-043:s-a921278fe092', firmaContenido: 'fp-a921278fe092aab3476c37d1f4b32b0f', aliasLegadoP11B: '4A-043:p2', ordenOriginal: 2 }),
  ]),
  "4A-044": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-044:s-d5eea28f75b9', firmaContenido: 'fp-d5eea28f75b9f41b41b86201b2f6a1e7', aliasLegadoP11B: '4A-044:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-044:s-5b2095120535', firmaContenido: 'fp-5b2095120535ffdc370f43fcd2b0cc38', aliasLegadoP11B: '4A-044:p2', ordenOriginal: 2 }),
  ]),
  "4A-045": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-045:s-d5b989e174ee', firmaContenido: 'fp-d5b989e174ee85cdbcbcc8a7b66ab111', aliasLegadoP11B: '4A-045:p1', ordenOriginal: 1 }),
  ]),
  "4A-046": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-046:s-3ae50c4f369c', firmaContenido: 'fp-3ae50c4f369c3ff3e806e2e55729033f', aliasLegadoP11B: '4A-046:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-046:s-092ba4f81b72', firmaContenido: 'fp-092ba4f81b7283d01d11a1f6a8469dd4', aliasLegadoP11B: '4A-046:p2', ordenOriginal: 2 }),
  ]),
  "4A-047": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-047:s-5e375d80ec96', firmaContenido: 'fp-5e375d80ec96bc2055967fd2598d7984', aliasLegadoP11B: '4A-047:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-047:s-4451506d7d50', firmaContenido: 'fp-4451506d7d504069ea3046db94f18d65', aliasLegadoP11B: '4A-047:p2', ordenOriginal: 2 }),
  ]),
  "4A-048": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-048:s-36c621076c8d', firmaContenido: 'fp-36c621076c8da413fac2a801b076cfcf', aliasLegadoP11B: '4A-048:p1', ordenOriginal: 1 }),
  ]),
  "4A-049": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-049:s-e1e766d4af50', firmaContenido: 'fp-e1e766d4af500b240660dd6adb567690', aliasLegadoP11B: '4A-049:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-049:s-dd479766eebb', firmaContenido: 'fp-dd479766eebb7d3cd40459940b37c260', aliasLegadoP11B: '4A-049:p2', ordenOriginal: 2 }),
  ]),
  "4A-050": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-050:s-543fa4922e94', firmaContenido: 'fp-543fa4922e9409a0e76b3e209d699994', aliasLegadoP11B: '4A-050:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-050:s-d26bf068357b', firmaContenido: 'fp-d26bf068357bdc862d6cde0ad7062f92', aliasLegadoP11B: '4A-050:p2', ordenOriginal: 2 }),
  ]),
  "4A-051": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-051:s-4f318af4a716', firmaContenido: 'fp-4f318af4a716d2ac92e08c9e623a0368', aliasLegadoP11B: '4A-051:p1', ordenOriginal: 1 }),
  ]),
  "4A-052": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-052:s-7d579e90fc09', firmaContenido: 'fp-7d579e90fc0917dafbf075da89e332fe', aliasLegadoP11B: '4A-052:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-052:s-67636783740e', firmaContenido: 'fp-67636783740ebcb75f3fe3598614b2bb', aliasLegadoP11B: '4A-052:p2', ordenOriginal: 2 }),
  ]),
  "4A-053": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-053:s-acac5837bd42', firmaContenido: 'fp-acac5837bd42eb6b80838b297a273367', aliasLegadoP11B: '4A-053:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-053:s-6dbd943a69ae', firmaContenido: 'fp-6dbd943a69ae20b0d4a44c280736e244', aliasLegadoP11B: '4A-053:p2', ordenOriginal: 2 }),
  ]),
  "4A-054": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-054:s-d37f830f7aad', firmaContenido: 'fp-d37f830f7aad38cbe8fa7d45db8ac72f', aliasLegadoP11B: '4A-054:p1', ordenOriginal: 1 }),
  ]),
  "4A-055": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-055:s-67d07daf790d', firmaContenido: 'fp-67d07daf790d142328f9509d0bba95ff', aliasLegadoP11B: '4A-055:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-055:s-b8b8cf863b66', firmaContenido: 'fp-b8b8cf863b66888298032bf89fe4569e', aliasLegadoP11B: '4A-055:p2', ordenOriginal: 2 }),
  ]),
  "4A-056": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-056:s-a16855c6b1ca', firmaContenido: 'fp-a16855c6b1ca70b461770e701a0c8c18', aliasLegadoP11B: '4A-056:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-056:s-3cebf3c63e73', firmaContenido: 'fp-3cebf3c63e73509c66ba36fc2d859860', aliasLegadoP11B: '4A-056:p2', ordenOriginal: 2 }),
  ]),
  "4A-057": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-057:s-74b8c5653461', firmaContenido: 'fp-74b8c5653461e565352c7c4fda77e801', aliasLegadoP11B: '4A-057:p1', ordenOriginal: 1 }),
  ]),
  "4A-058": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-058:s-88f10574f5f8', firmaContenido: 'fp-88f10574f5f83708877ac7a287e8e0e4', aliasLegadoP11B: '4A-058:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-058:s-c662bee370a6', firmaContenido: 'fp-c662bee370a6d0af03605049d6fd4643', aliasLegadoP11B: '4A-058:p2', ordenOriginal: 2 }),
  ]),
  "4A-059": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-059:s-3128d18c0f00', firmaContenido: 'fp-3128d18c0f006b586e04d31263452ddc', aliasLegadoP11B: '4A-059:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-059:s-fb56a651eb5a', firmaContenido: 'fp-fb56a651eb5a7221e9003cfb9e926c55', aliasLegadoP11B: '4A-059:p2', ordenOriginal: 2 }),
  ]),
  "4A-060": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-060:s-34b8b13bfb76', firmaContenido: 'fp-34b8b13bfb7685bf179bfe798dc62ab3', aliasLegadoP11B: '4A-060:p1', ordenOriginal: 1 }),
  ]),
  "4A-061": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-061:s-a8dfcb639457', firmaContenido: 'fp-a8dfcb639457591746a9361df399b14b', aliasLegadoP11B: '4A-061:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-061:s-bc8e25a9737f', firmaContenido: 'fp-bc8e25a9737fc5554f5e0c3fbeaa9c89', aliasLegadoP11B: '4A-061:p2', ordenOriginal: 2 }),
  ]),
  "4A-062": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-062:s-da491f862b9b', firmaContenido: 'fp-da491f862b9b901414df53fc40032720', aliasLegadoP11B: '4A-062:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-062:s-67cffe169ead', firmaContenido: 'fp-67cffe169ead165cae57ff08d0f61770', aliasLegadoP11B: '4A-062:p2', ordenOriginal: 2 }),
  ]),
  "4A-063": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-063:s-68974dbbd31b', firmaContenido: 'fp-68974dbbd31b6257d6ec14dd5b61b703', aliasLegadoP11B: '4A-063:p1', ordenOriginal: 1 }),
  ]),
  "4A-064": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-064:s-3da25b18abb0', firmaContenido: 'fp-3da25b18abb0452a2cf4bfda0ad81c8e', aliasLegadoP11B: '4A-064:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-064:s-a415159a081f', firmaContenido: 'fp-a415159a081fd81c351ac3a495840ef0', aliasLegadoP11B: '4A-064:p2', ordenOriginal: 2 }),
  ]),
  "4A-065": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-065:s-6a652eb9c4db', firmaContenido: 'fp-6a652eb9c4dba7157b3b5477d90e3781', aliasLegadoP11B: '4A-065:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-065:s-05f736b5f558', firmaContenido: 'fp-05f736b5f558a1411af13df387428775', aliasLegadoP11B: '4A-065:p2', ordenOriginal: 2 }),
  ]),
  "4A-066": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-066:s-f6c87b0c97aa', firmaContenido: 'fp-f6c87b0c97aab0fe92d20252636c2e22', aliasLegadoP11B: '4A-066:p1', ordenOriginal: 1 }),
  ]),
  "4A-067": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-067:s-1eb9e26365f9', firmaContenido: 'fp-1eb9e26365f996b7e72f3841ed82631b', aliasLegadoP11B: '4A-067:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-067:s-3cfc96423328', firmaContenido: 'fp-3cfc96423328bc36534c890076d2f232', aliasLegadoP11B: '4A-067:p2', ordenOriginal: 2 }),
  ]),
  "4A-068": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-068:s-00d72b44f733', firmaContenido: 'fp-00d72b44f7335deca048cc2a1b114850', aliasLegadoP11B: '4A-068:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-068:s-ea750a70486c', firmaContenido: 'fp-ea750a70486cf7226441c45ad94b61fe', aliasLegadoP11B: '4A-068:p2', ordenOriginal: 2 }),
  ]),
  "4A-069": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-069:s-2cf406cbea1b', firmaContenido: 'fp-2cf406cbea1b3ea72033714dfd99f763', aliasLegadoP11B: '4A-069:p1', ordenOriginal: 1 }),
  ]),
  "4A-070": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-070:s-5bd69ccd8ac7', firmaContenido: 'fp-5bd69ccd8ac7b94583591897572ccc81', aliasLegadoP11B: '4A-070:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-070:s-06ab36736361', firmaContenido: 'fp-06ab3673636105f7815d3dd50cd63beb', aliasLegadoP11B: '4A-070:p2', ordenOriginal: 2 }),
  ]),
  "4A-071": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-071:s-0066366c8668', firmaContenido: 'fp-0066366c866881f8add2a9a6a892bbec', aliasLegadoP11B: '4A-071:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-071:s-a977dcf27f84', firmaContenido: 'fp-a977dcf27f84e38e746a3854956722fa', aliasLegadoP11B: '4A-071:p2', ordenOriginal: 2 }),
  ]),
  "4A-072": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-072:s-b287eb35a9a3', firmaContenido: 'fp-b287eb35a9a355a5a4f55007ef325309', aliasLegadoP11B: '4A-072:p1', ordenOriginal: 1 }),
  ]),
  "4A-073": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-073:s-5848cf011c74', firmaContenido: 'fp-5848cf011c749519b350ca23fbf41c35', aliasLegadoP11B: '4A-073:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-073:s-4fc1a266963c', firmaContenido: 'fp-4fc1a266963c6ff453ba2aac100245b8', aliasLegadoP11B: '4A-073:p2', ordenOriginal: 2 }),
  ]),
  "4A-074": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-074:s-440a8de17012', firmaContenido: 'fp-440a8de1701210bd343371cfa6207da9', aliasLegadoP11B: '4A-074:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-074:s-460a615f22f2', firmaContenido: 'fp-460a615f22f2904377ebdba932b276b7', aliasLegadoP11B: '4A-074:p2', ordenOriginal: 2 }),
  ]),
  "4A-075": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-075:s-f5a7431550a8', firmaContenido: 'fp-f5a7431550a80cd9c260af4b2a95bf4d', aliasLegadoP11B: '4A-075:p1', ordenOriginal: 1 }),
  ]),
  "4A-076": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-076:s-151bfb2bd030', firmaContenido: 'fp-151bfb2bd030232f352af9e511d0b323', aliasLegadoP11B: '4A-076:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-076:s-6c5a11eb5c14', firmaContenido: 'fp-6c5a11eb5c14e68f421e41011b634bfb', aliasLegadoP11B: '4A-076:p2', ordenOriginal: 2 }),
  ]),
  "4A-077": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-077:s-e2834ee4a959', firmaContenido: 'fp-e2834ee4a9596bcad97c78f2e7e438fe', aliasLegadoP11B: '4A-077:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-077:s-707f680c7dfa', firmaContenido: 'fp-707f680c7dfa4a328a5903c20e1614b6', aliasLegadoP11B: '4A-077:p2', ordenOriginal: 2 }),
  ]),
  "4A-078": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-078:s-3ad1ea03afcb', firmaContenido: 'fp-3ad1ea03afcbcc678d5a98a1b726349b', aliasLegadoP11B: '4A-078:p1', ordenOriginal: 1 }),
  ]),
  "4A-079": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-079:s-dcb439277705', firmaContenido: 'fp-dcb4392777050953543286b93ea6b0cf', aliasLegadoP11B: '4A-079:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-079:s-a99711809a9f', firmaContenido: 'fp-a99711809a9fa3804903ca6a6480ac64', aliasLegadoP11B: '4A-079:p2', ordenOriginal: 2 }),
  ]),
  "4A-080": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-080:s-9f679e16a3b8', firmaContenido: 'fp-9f679e16a3b87468d631e594bff9c154', aliasLegadoP11B: '4A-080:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-080:s-d2153f5fe27b', firmaContenido: 'fp-d2153f5fe27bbe2b3604b1c52f5ba1df', aliasLegadoP11B: '4A-080:p2', ordenOriginal: 2 }),
  ]),
  "4B-001": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-001:s-107e413c5cb5', firmaContenido: 'fp-107e413c5cb56bd2945b7582fded0c86', aliasLegadoP11B: '4B-001:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-001:s-f765d15ecd65', firmaContenido: 'fp-f765d15ecd655814af50daf8ea3031a8', aliasLegadoP11B: '4B-001:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-001:s-0ee3934c7ccd', firmaContenido: 'fp-0ee3934c7ccd6580203acbaed5e1ed74', aliasLegadoP11B: '4B-001:p3', ordenOriginal: 3 }),
  ]),
  "4B-002": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-002:s-53e9efa30dbf', firmaContenido: 'fp-53e9efa30dbf329f4c700b55a78ed62b', aliasLegadoP11B: '4B-002:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-002:s-7367d723272e', firmaContenido: 'fp-7367d723272e6ee700f3bf4586884173', aliasLegadoP11B: '4B-002:p2', ordenOriginal: 2 }),
  ]),
  "4B-003": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-003:s-877f29a5e3aa', firmaContenido: 'fp-877f29a5e3aa2bed510e171793ecca91', aliasLegadoP11B: '4B-003:p1', ordenOriginal: 1 }),
  ]),
  "4B-004": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-004:s-8011bd3eff51', firmaContenido: 'fp-8011bd3eff51bc4a64961ef0cc036d6e', aliasLegadoP11B: '4B-004:p1', ordenOriginal: 1 }),
  ]),
  "4B-005": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-005:s-79c94cbe496a', firmaContenido: 'fp-79c94cbe496aa6f61f433050990535d2', aliasLegadoP11B: '4B-005:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-005:s-d919e01e513b', firmaContenido: 'fp-d919e01e513b41caee2d9d40fa397a36', aliasLegadoP11B: '4B-005:p2', ordenOriginal: 2 }),
  ]),
  "4B-006": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-006:s-bf1ff4c405cb', firmaContenido: 'fp-bf1ff4c405cb347c8781245a0ff29858', aliasLegadoP11B: '4B-006:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-006:s-4bb2174d1ad8', firmaContenido: 'fp-4bb2174d1ad86d2d1fa2c7f7f7f89d41', aliasLegadoP11B: '4B-006:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-006:s-638281456d0c', firmaContenido: 'fp-638281456d0c30312356a5db383658fd', aliasLegadoP11B: '4B-006:p3', ordenOriginal: 3 }),
  ]),
  "4B-007": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-007:s-fc3504645847', firmaContenido: 'fp-fc35046458474070d1d3288237c1182c', aliasLegadoP11B: '4B-007:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-007:s-08696a9dbfa0', firmaContenido: 'fp-08696a9dbfa095853dffbd27a518bc61', aliasLegadoP11B: '4B-007:p2', ordenOriginal: 2 }),
  ]),
  "4B-008": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-008:s-2b4a01aa6a03', firmaContenido: 'fp-2b4a01aa6a03b850df493b30425d954c', aliasLegadoP11B: '4B-008:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-008:s-a1a17b258be6', firmaContenido: 'fp-a1a17b258be6eafd6f73e37777c22499', aliasLegadoP11B: '4B-008:p2', ordenOriginal: 2 }),
  ]),
  "4B-009": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-009:s-923e189b6b64', firmaContenido: 'fp-923e189b6b64318fff4e19f5baa28d23', aliasLegadoP11B: '4B-009:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-009:s-1896b7a0dcf3', firmaContenido: 'fp-1896b7a0dcf33afc4b31bb86fe2ad0d8', aliasLegadoP11B: '4B-009:p2', ordenOriginal: 2 }),
  ]),
  "4B-010": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-010:s-5ce87990e6c8', firmaContenido: 'fp-5ce87990e6c8a6566a37579a6120823a', aliasLegadoP11B: '4B-010:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-010:s-eeeb693842a9', firmaContenido: 'fp-eeeb693842a9f642aee85342595a3976', aliasLegadoP11B: '4B-010:p2', ordenOriginal: 2 }),
  ]),
  "4B-011": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-011:s-31e6f79e26be', firmaContenido: 'fp-31e6f79e26bef5f212e3ae7857962d76', aliasLegadoP11B: '4B-011:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-011:s-b86afd77a9a0', firmaContenido: 'fp-b86afd77a9a0067356c0a801bc49a3f7', aliasLegadoP11B: '4B-011:p2', ordenOriginal: 2 }),
  ]),
  "4B-012": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-012:s-81c8e24ea678', firmaContenido: 'fp-81c8e24ea678437efe769320d738b2e2', aliasLegadoP11B: '4B-012:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-012:s-6a38c42361ee', firmaContenido: 'fp-6a38c42361eeef7f92687859d8479303', aliasLegadoP11B: '4B-012:p2', ordenOriginal: 2 }),
  ]),
  "4B-013": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-013:s-d70d69be8f0f', firmaContenido: 'fp-d70d69be8f0fc01e847dbc4c1886ff6a', aliasLegadoP11B: '4B-013:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-013:s-705acca85478', firmaContenido: 'fp-705acca8547817a012ff272e5e86be64', aliasLegadoP11B: '4B-013:p2', ordenOriginal: 2 }),
  ]),
  "4B-014": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-014:s-aad37b0b6fba', firmaContenido: 'fp-aad37b0b6fbadb57ab0aa5912b77990b', aliasLegadoP11B: '4B-014:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-014:s-ec14d2bd7150', firmaContenido: 'fp-ec14d2bd71502d09fa6b396b50d1506d', aliasLegadoP11B: '4B-014:p2', ordenOriginal: 2 }),
  ]),
  "4B-015": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-015:s-dfa6a27e58f5', firmaContenido: 'fp-dfa6a27e58f579ce7d7581185dfaa482', aliasLegadoP11B: '4B-015:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-015:s-69b83de21b9b', firmaContenido: 'fp-69b83de21b9bed045cc8214460c22450', aliasLegadoP11B: '4B-015:p2', ordenOriginal: 2 }),
  ]),
  "4B-016": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-016:s-22bf2c3a01b6', firmaContenido: 'fp-22bf2c3a01b61ec2b3783cc879527b26', aliasLegadoP11B: '4B-016:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-016:s-05432004f4b5', firmaContenido: 'fp-05432004f4b58256ec4b9f6e87e44c82', aliasLegadoP11B: '4B-016:p2', ordenOriginal: 2 }),
  ]),
  "4B-017": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-017:s-c7673cbd15e6', firmaContenido: 'fp-c7673cbd15e657a5e333448fb05b57b9', aliasLegadoP11B: '4B-017:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-017:s-0a0a59fd7405', firmaContenido: 'fp-0a0a59fd7405fc615214008308feeac5', aliasLegadoP11B: '4B-017:p2', ordenOriginal: 2 }),
  ]),
  "4B-018": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-018:s-de48a3a00a62', firmaContenido: 'fp-de48a3a00a629fa612c9a4ea8725e34a', aliasLegadoP11B: '4B-018:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-018:s-1e136312f61a', firmaContenido: 'fp-1e136312f61a2550392dd5d0aea827a4', aliasLegadoP11B: '4B-018:p2', ordenOriginal: 2 }),
  ]),
  "4B-019": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-019:s-344ebf085e59', firmaContenido: 'fp-344ebf085e596b5c8ee9695e8534cd60', aliasLegadoP11B: '4B-019:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-019:s-e5163be96691', firmaContenido: 'fp-e5163be966913c99d019176b2e825e55', aliasLegadoP11B: '4B-019:p2', ordenOriginal: 2 }),
  ]),
  "4B-020": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-020:s-6be685bd4363', firmaContenido: 'fp-6be685bd43637bd1762c692bd02cec8d', aliasLegadoP11B: '4B-020:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-020:s-378c10b04e6d', firmaContenido: 'fp-378c10b04e6dc66cfb19355e704db848', aliasLegadoP11B: '4B-020:p2', ordenOriginal: 2 }),
  ]),
  "4B-021": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-021:s-e101893585e8', firmaContenido: 'fp-e101893585e8121de935ea5f3938d589', aliasLegadoP11B: '4B-021:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-021:s-2f9f18d2df7b', firmaContenido: 'fp-2f9f18d2df7bd7921f734af4a73a74fe', aliasLegadoP11B: '4B-021:p2', ordenOriginal: 2 }),
  ]),
  "4B-022": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-022:s-979aae2ac9ed', firmaContenido: 'fp-979aae2ac9edbc8203b82aac7494bd1e', aliasLegadoP11B: '4B-022:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-022:s-b690ae36de9b', firmaContenido: 'fp-b690ae36de9baa149c1ed5c83e228110', aliasLegadoP11B: '4B-022:p2', ordenOriginal: 2 }),
  ]),
  "4B-023": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-023:s-13cfa63b652b', firmaContenido: 'fp-13cfa63b652bdf97182cbaa9e243db9b', aliasLegadoP11B: '4B-023:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-023:s-197f3ba318dd', firmaContenido: 'fp-197f3ba318dd6a476e2730015c714b43', aliasLegadoP11B: '4B-023:p2', ordenOriginal: 2 }),
  ]),
  "4B-024": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-024:s-7eaed762cff2', firmaContenido: 'fp-7eaed762cff25fd017ba5350d9ea117c', aliasLegadoP11B: '4B-024:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-024:s-1fac02798dcb', firmaContenido: 'fp-1fac02798dcb40d5424269e78faf9971', aliasLegadoP11B: '4B-024:p2', ordenOriginal: 2 }),
  ]),
  "4B-025": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-025:s-94fd020e502e', firmaContenido: 'fp-94fd020e502ef6f027297654a82f0354', aliasLegadoP11B: '4B-025:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-025:s-aa3a732f4a4c', firmaContenido: 'fp-aa3a732f4a4c92c39f54bc0561725c97', aliasLegadoP11B: '4B-025:p2', ordenOriginal: 2 }),
  ]),
  "4B-026": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-026:s-1642dbe73443', firmaContenido: 'fp-1642dbe73443cd338664ecd9fb778ce7', aliasLegadoP11B: '4B-026:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-026:s-3dc294c66df4', firmaContenido: 'fp-3dc294c66df4bf9c763cc9e08943f560', aliasLegadoP11B: '4B-026:p2', ordenOriginal: 2 }),
  ]),
  "4B-027": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-027:s-aa1305da5e0f', firmaContenido: 'fp-aa1305da5e0f77aa18f8bab405319f26', aliasLegadoP11B: '4B-027:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-027:s-b9dc2cc39f03', firmaContenido: 'fp-b9dc2cc39f03a197b25fe1c52c3a255b', aliasLegadoP11B: '4B-027:p2', ordenOriginal: 2 }),
  ]),
  "4B-028": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-028:s-167ae9a832fe', firmaContenido: 'fp-167ae9a832fec0bee94e9e82254ca502', aliasLegadoP11B: '4B-028:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-028:s-064eb3ea4f1f', firmaContenido: 'fp-064eb3ea4f1f07e2fb305604a00b8d16', aliasLegadoP11B: '4B-028:p2', ordenOriginal: 2 }),
  ]),
  "4B-029": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-029:s-05c258892e47', firmaContenido: 'fp-05c258892e477aad80f4fee722bb0fe9', aliasLegadoP11B: '4B-029:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-029:s-91ce0d5474a9', firmaContenido: 'fp-91ce0d5474a95f442d260d7a53ce3e98', aliasLegadoP11B: '4B-029:p2', ordenOriginal: 2 }),
  ]),
  "4B-030": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-030:s-9ccb50309fa7', firmaContenido: 'fp-9ccb50309fa79bfcd81a3892c5a822b0', aliasLegadoP11B: '4B-030:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-030:s-34c842c3dd99', firmaContenido: 'fp-34c842c3dd9935bfa8ac574d5d25320b', aliasLegadoP11B: '4B-030:p2', ordenOriginal: 2 }),
  ]),
  "4B-031": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-031:s-cca5aa783344', firmaContenido: 'fp-cca5aa783344ea082649361edf1e7894', aliasLegadoP11B: '4B-031:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-031:s-af03bb840e1f', firmaContenido: 'fp-af03bb840e1fc4ccbcfff7d67b9dc560', aliasLegadoP11B: '4B-031:p2', ordenOriginal: 2 }),
  ]),
  "4B-032": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-032:s-1f81cd60688a', firmaContenido: 'fp-1f81cd60688ad97061ec7b3e1ed0baec', aliasLegadoP11B: '4B-032:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-032:s-9d793e8c3ffa', firmaContenido: 'fp-9d793e8c3ffa7d96804039fecf2f9302', aliasLegadoP11B: '4B-032:p2', ordenOriginal: 2 }),
  ]),
  "4B-033": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-033:s-cf56af70c707', firmaContenido: 'fp-cf56af70c70754ae5d31aaaab2d4d95a', aliasLegadoP11B: '4B-033:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-033:s-8708270eb735', firmaContenido: 'fp-8708270eb735b47eb8a3c3ac1334f3b2', aliasLegadoP11B: '4B-033:p2', ordenOriginal: 2 }),
  ]),
  "4B-034": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-034:s-68938591a458', firmaContenido: 'fp-68938591a4585079ef5a0e4b3f429b25', aliasLegadoP11B: '4B-034:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-034:s-7719a8144f7a', firmaContenido: 'fp-7719a8144f7ab230d297f81a5be16674', aliasLegadoP11B: '4B-034:p2', ordenOriginal: 2 }),
  ]),
  "4B-035": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-035:s-339f70052399', firmaContenido: 'fp-339f7005239978bde497e9c7650fc2c1', aliasLegadoP11B: '4B-035:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-035:s-7c1f03370877', firmaContenido: 'fp-7c1f03370877ea0374b258cd886fbf67', aliasLegadoP11B: '4B-035:p2', ordenOriginal: 2 }),
  ]),
  "4B-036": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-036:s-768d493d6554', firmaContenido: 'fp-768d493d655469297fd6e93bdd9d27ed', aliasLegadoP11B: '4B-036:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-036:s-6db5b39f2443', firmaContenido: 'fp-6db5b39f244339eb8defbcf508cb9d17', aliasLegadoP11B: '4B-036:p2', ordenOriginal: 2 }),
  ]),
  "4B-037": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-037:s-0840915ef19f', firmaContenido: 'fp-0840915ef19fd96c950ca8c4b86ccc28', aliasLegadoP11B: '4B-037:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-037:s-05ff8c68e9de', firmaContenido: 'fp-05ff8c68e9defde05dd67afaf144fb3c', aliasLegadoP11B: '4B-037:p2', ordenOriginal: 2 }),
  ]),
  "4B-038": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-038:s-6675ee309ca9', firmaContenido: 'fp-6675ee309ca99ce87caf3f7a007d98bc', aliasLegadoP11B: '4B-038:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-038:s-99dbb2bbd720', firmaContenido: 'fp-99dbb2bbd7204f5fbd6d0291bbd9957b', aliasLegadoP11B: '4B-038:p2', ordenOriginal: 2 }),
  ]),
  "4B-039": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-039:s-789ff5f6fe24', firmaContenido: 'fp-789ff5f6fe241f12854d3cb4d0d3a71e', aliasLegadoP11B: '4B-039:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-039:s-a7a8bf73f913', firmaContenido: 'fp-a7a8bf73f913cd2f280cc3dd18860c4b', aliasLegadoP11B: '4B-039:p2', ordenOriginal: 2 }),
  ]),
  "4B-040": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-040:s-5769a4345e06', firmaContenido: 'fp-5769a4345e0601023fe9a7f6ffda8a8e', aliasLegadoP11B: '4B-040:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-040:s-639383cdf4ac', firmaContenido: 'fp-639383cdf4ac090df8f7f93f5ee220c9', aliasLegadoP11B: '4B-040:p2', ordenOriginal: 2 }),
  ]),
  "4B-041": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-041:s-59416b4e65a8', firmaContenido: 'fp-59416b4e65a8c6062fd948d446c77ba2', aliasLegadoP11B: '4B-041:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-041:s-1cffae9198da', firmaContenido: 'fp-1cffae9198dae175d1f4762fd5fc5391', aliasLegadoP11B: '4B-041:p2', ordenOriginal: 2 }),
  ]),
  "4B-042": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-042:s-0fd903692a16', firmaContenido: 'fp-0fd903692a16585d2c3437e79fabe021', aliasLegadoP11B: '4B-042:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-042:s-5a04106c0570', firmaContenido: 'fp-5a04106c057008ba9f6ae582b00e3b9e', aliasLegadoP11B: '4B-042:p2', ordenOriginal: 2 }),
  ]),
  "4B-043": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-043:s-9aa6f7538de8', firmaContenido: 'fp-9aa6f7538de8573737d870b5fcb942d3', aliasLegadoP11B: '4B-043:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-043:s-89b61ac88334', firmaContenido: 'fp-89b61ac88334035c3861f33aabfa91f8', aliasLegadoP11B: '4B-043:p2', ordenOriginal: 2 }),
  ]),
  "4B-044": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-044:s-0e5d152db7ae', firmaContenido: 'fp-0e5d152db7ae62a1ea07fbab14c34bd5', aliasLegadoP11B: '4B-044:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-044:s-054cd2dc94c1', firmaContenido: 'fp-054cd2dc94c18870bc5ed0bec34c8b34', aliasLegadoP11B: '4B-044:p2', ordenOriginal: 2 }),
  ]),
  "4B-045": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-045:s-b681d8ad2e9f', firmaContenido: 'fp-b681d8ad2e9f3439052f1f0b5320a3c5', aliasLegadoP11B: '4B-045:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-045:s-181b69b7e84d', firmaContenido: 'fp-181b69b7e84d08135e3cdd412a61c3ff', aliasLegadoP11B: '4B-045:p2', ordenOriginal: 2 }),
  ]),
  "4B-046": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-046:s-9e3d6a4f55b1', firmaContenido: 'fp-9e3d6a4f55b1b3e3d5b20055228fa1ff', aliasLegadoP11B: '4B-046:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-046:s-56c5741412cf', firmaContenido: 'fp-56c5741412cfbd44582ad1827bd4d270', aliasLegadoP11B: '4B-046:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-046:s-d074eee83d52', firmaContenido: 'fp-d074eee83d521c02c65b523e88481e36', aliasLegadoP11B: '4B-046:p3', ordenOriginal: 3 }),
  ]),
  "4B-047": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-047:s-8508d67fb1f0', firmaContenido: 'fp-8508d67fb1f0a9c3fc065b2d6fce3407', aliasLegadoP11B: '4B-047:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-047:s-4f3177636291', firmaContenido: 'fp-4f3177636291c21768e675b9d17c0ed3', aliasLegadoP11B: '4B-047:p2', ordenOriginal: 2 }),
  ]),
  "4B-048": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-048:s-59a50398fce8', firmaContenido: 'fp-59a50398fce8089ce8bf8e6e05b712c8', aliasLegadoP11B: '4B-048:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-048:s-f0b654aee5d3', firmaContenido: 'fp-f0b654aee5d3b328c52846c0f0d0d9c4', aliasLegadoP11B: '4B-048:p2', ordenOriginal: 2 }),
  ]),
  "4B-049": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-049:s-e83c4072a0bb', firmaContenido: 'fp-e83c4072a0bb00a0c3a24554df140b94', aliasLegadoP11B: '4B-049:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-049:s-725922572dc4', firmaContenido: 'fp-725922572dc4048369c0454512dee517', aliasLegadoP11B: '4B-049:p2', ordenOriginal: 2 }),
  ]),
  "4B-050": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-050:s-eec9eda64aee', firmaContenido: 'fp-eec9eda64aeea5f0d634ea88e14a5814', aliasLegadoP11B: '4B-050:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-050:s-854a63c91900', firmaContenido: 'fp-854a63c91900fa1535c6978f45206681', aliasLegadoP11B: '4B-050:p2', ordenOriginal: 2 }),
  ]),
  "4B-051": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-051:s-6bd36cf1e30c', firmaContenido: 'fp-6bd36cf1e30c0b1d139c5c97c568ec99', aliasLegadoP11B: '4B-051:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-051:s-016087432cf7', firmaContenido: 'fp-016087432cf78cef4fe577c5d739c35b', aliasLegadoP11B: '4B-051:p2', ordenOriginal: 2 }),
  ]),
  "4B-052": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-052:s-c0260be0e471', firmaContenido: 'fp-c0260be0e471e5aa474b773209386266', aliasLegadoP11B: '4B-052:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-052:s-3142bfd79549', firmaContenido: 'fp-3142bfd79549b7aba4149981168f9b87', aliasLegadoP11B: '4B-052:p2', ordenOriginal: 2 }),
  ]),
  "4B-053": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-053:s-9ea7e286191c', firmaContenido: 'fp-9ea7e286191c61ee1765cab8f1f10f4a', aliasLegadoP11B: '4B-053:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-053:s-ca8d3f0249fb', firmaContenido: 'fp-ca8d3f0249fbf302378db424c91d172e', aliasLegadoP11B: '4B-053:p2', ordenOriginal: 2 }),
  ]),
  "4B-054": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-054:s-975cb791d8cf', firmaContenido: 'fp-975cb791d8cf092d7cf26c474443e199', aliasLegadoP11B: '4B-054:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-054:s-7ab264157845', firmaContenido: 'fp-7ab264157845b771c5864b5b58e17955', aliasLegadoP11B: '4B-054:p2', ordenOriginal: 2 }),
  ]),
  "4B-055": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-055:s-9069d2eed390', firmaContenido: 'fp-9069d2eed39061344944c89c848bd408', aliasLegadoP11B: '4B-055:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-055:s-7b0048af0e15', firmaContenido: 'fp-7b0048af0e154c7b58007855e716492f', aliasLegadoP11B: '4B-055:p2', ordenOriginal: 2 }),
  ]),
  "4B-056": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-056:s-5264d69fcc77', firmaContenido: 'fp-5264d69fcc77baa3be97f5f1b02390df', aliasLegadoP11B: '4B-056:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-056:s-9838b115f184', firmaContenido: 'fp-9838b115f1848f29290db8bbfc420f3d', aliasLegadoP11B: '4B-056:p2', ordenOriginal: 2 }),
  ]),
  "4B-057": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-057:s-3509df42b83c', firmaContenido: 'fp-3509df42b83ceda64b9d19d0a60bdbc2', aliasLegadoP11B: '4B-057:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-057:s-c1f3b4ff9690', firmaContenido: 'fp-c1f3b4ff969079ebb1b9eb7deb3fd677', aliasLegadoP11B: '4B-057:p2', ordenOriginal: 2 }),
  ]),
  "4B-058": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-058:s-0b1eacf9eb81', firmaContenido: 'fp-0b1eacf9eb817d35134fbacf96c643e1', aliasLegadoP11B: '4B-058:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-058:s-cb74daaccbaa', firmaContenido: 'fp-cb74daaccbaad372985fb792e6f3b35e', aliasLegadoP11B: '4B-058:p2', ordenOriginal: 2 }),
  ]),
  "4B-059": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-059:s-1207b40bd672', firmaContenido: 'fp-1207b40bd672401fc5fa0ba50b9c4eeb', aliasLegadoP11B: '4B-059:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-059:s-154b1846018b', firmaContenido: 'fp-154b1846018b67ca670f98d47c50b616', aliasLegadoP11B: '4B-059:p2', ordenOriginal: 2 }),
  ]),
  "4B-060": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-060:s-f214c00d3650', firmaContenido: 'fp-f214c00d3650cd2574cb4df7fc6ccf19', aliasLegadoP11B: '4B-060:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-060:s-fcc94ab169db', firmaContenido: 'fp-fcc94ab169dba9e54686ed9f6b336539', aliasLegadoP11B: '4B-060:p2', ordenOriginal: 2 }),
  ]),
  "4B-061": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-061:s-996c5b2bcbc5', firmaContenido: 'fp-996c5b2bcbc53f5f671c6891273783f3', aliasLegadoP11B: '4B-061:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-061:s-c93a1a5179f6', firmaContenido: 'fp-c93a1a5179f6160967b5618b5ce843d5', aliasLegadoP11B: '4B-061:p2', ordenOriginal: 2 }),
  ]),
  "4B-062": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-062:s-8f5ca69f177c', firmaContenido: 'fp-8f5ca69f177c090b6b8543a5802a74ef', aliasLegadoP11B: '4B-062:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-062:s-9e823eecb7d5', firmaContenido: 'fp-9e823eecb7d58228c04bcbe2e2b0a774', aliasLegadoP11B: '4B-062:p2', ordenOriginal: 2 }),
  ]),
  "4B-063": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-063:s-f5d5fd309056', firmaContenido: 'fp-f5d5fd309056a6d853c83e563de5375c', aliasLegadoP11B: '4B-063:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-063:s-110d2f4ca5c8', firmaContenido: 'fp-110d2f4ca5c8d96037bcf7f690a3c45c', aliasLegadoP11B: '4B-063:p2', ordenOriginal: 2 }),
  ]),
  "4B-064": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-064:s-8ffe9df8bd3f', firmaContenido: 'fp-8ffe9df8bd3f16185835940224dcb344', aliasLegadoP11B: '4B-064:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-064:s-99a6ff50b2c2', firmaContenido: 'fp-99a6ff50b2c25f96c7d6eb52c96aac22', aliasLegadoP11B: '4B-064:p2', ordenOriginal: 2 }),
  ]),
  "4B-065": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-065:s-65e1b03c0c7a', firmaContenido: 'fp-65e1b03c0c7a92fc9a48bcee0136d680', aliasLegadoP11B: '4B-065:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-065:s-b1be2469a1a2', firmaContenido: 'fp-b1be2469a1a273a918ae3ea3229d08ed', aliasLegadoP11B: '4B-065:p2', ordenOriginal: 2 }),
  ]),
  "4B-066": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-066:s-1bfd4931fe7b', firmaContenido: 'fp-1bfd4931fe7bdba9e75e251b58888d6d', aliasLegadoP11B: '4B-066:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-066:s-ec2c95155e77', firmaContenido: 'fp-ec2c95155e77af3178f3f373ccf27815', aliasLegadoP11B: '4B-066:p2', ordenOriginal: 2 }),
  ]),
  "4B-067": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-067:s-63f86c6c0a72', firmaContenido: 'fp-63f86c6c0a721a74534a3f6a690fcc28', aliasLegadoP11B: '4B-067:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-067:s-adbd9e9018f9', firmaContenido: 'fp-adbd9e9018f9f08ab5c24a16709f49be', aliasLegadoP11B: '4B-067:p2', ordenOriginal: 2 }),
  ]),
  "4B-068": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-068:s-07b6e6dc6f79', firmaContenido: 'fp-07b6e6dc6f7998fa93902eeea096a756', aliasLegadoP11B: '4B-068:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-068:s-6db5b39f2443', firmaContenido: 'fp-6db5b39f244339eb8defbcf508cb9d17', aliasLegadoP11B: '4B-068:p2', ordenOriginal: 2 }),
  ]),
  "4B-069": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-069:s-d7b7a5149fbb', firmaContenido: 'fp-d7b7a5149fbb30b0a1d03fe61239a24c', aliasLegadoP11B: '4B-069:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-069:s-0eca371e9209', firmaContenido: 'fp-0eca371e92093dcc5e642ef4781bd790', aliasLegadoP11B: '4B-069:p2', ordenOriginal: 2 }),
  ]),
  "4B-070": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-070:s-e60fb4388ebc', firmaContenido: 'fp-e60fb4388ebc057c398ad42a70278920', aliasLegadoP11B: '4B-070:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-070:s-dc08f38f7fe1', firmaContenido: 'fp-dc08f38f7fe1c113a8b8d4010fe9abb7', aliasLegadoP11B: '4B-070:p2', ordenOriginal: 2 }),
  ]),
  "4B-071": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-071:s-c5bca9637fad', firmaContenido: 'fp-c5bca9637fadee07419befa597dbb2d3', aliasLegadoP11B: '4B-071:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-071:s-0054bc4826a0', firmaContenido: 'fp-0054bc4826a07ed4deb80e6abe28c7e0', aliasLegadoP11B: '4B-071:p2', ordenOriginal: 2 }),
  ]),
  "4B-072": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-072:s-d10184a42440', firmaContenido: 'fp-d10184a4244090b641159cb2b1382d3a', aliasLegadoP11B: '4B-072:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-072:s-f2957eff75bc', firmaContenido: 'fp-f2957eff75bcf82bb937ac8530302e1f', aliasLegadoP11B: '4B-072:p2', ordenOriginal: 2 }),
  ]),
  "4B-073": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-073:s-4de0a5b2bec5', firmaContenido: 'fp-4de0a5b2bec5843cfa1b0d089ebaf838', aliasLegadoP11B: '4B-073:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-073:s-5699cc453088', firmaContenido: 'fp-5699cc453088bdd9c6c4373334ed0ed5', aliasLegadoP11B: '4B-073:p2', ordenOriginal: 2 }),
  ]),
  "4B-074": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-074:s-9998b9479693', firmaContenido: 'fp-9998b9479693b13bec6c28e92ebf65f7', aliasLegadoP11B: '4B-074:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-074:s-e18061e6d476', firmaContenido: 'fp-e18061e6d4768a04763bee384f299e70', aliasLegadoP11B: '4B-074:p2', ordenOriginal: 2 }),
  ]),
  "4B-075": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-075:s-05ac76a00922', firmaContenido: 'fp-05ac76a009225170441a7fe22ef36b24', aliasLegadoP11B: '4B-075:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-075:s-c213305aeb9f', firmaContenido: 'fp-c213305aeb9fd5ceb848429ce38aa90a', aliasLegadoP11B: '4B-075:p2', ordenOriginal: 2 }),
  ]),
  "4B-076": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-076:s-5e072fb2c634', firmaContenido: 'fp-5e072fb2c634a14a1cc271480bf419e6', aliasLegadoP11B: '4B-076:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-076:s-844f0b075090', firmaContenido: 'fp-844f0b075090fd6bd86cf211c4ed70df', aliasLegadoP11B: '4B-076:p2', ordenOriginal: 2 }),
  ]),
  "4B-077": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-077:s-04c255b8f678', firmaContenido: 'fp-04c255b8f678270e4763a5ce9aeca8ca', aliasLegadoP11B: '4B-077:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-077:s-7b34b8173185', firmaContenido: 'fp-7b34b81731859bfb4dace0e56f336a2f', aliasLegadoP11B: '4B-077:p2', ordenOriginal: 2 }),
  ]),
  "4B-078": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-078:s-23113e3badf9', firmaContenido: 'fp-23113e3badf9ebaffa15470dbf417c03', aliasLegadoP11B: '4B-078:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-078:s-55d0ff427d2d', firmaContenido: 'fp-55d0ff427d2d9fa8417c7700f217f194', aliasLegadoP11B: '4B-078:p2', ordenOriginal: 2 }),
  ]),
  "4B-079": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-079:s-9c09dbb1bcd4', firmaContenido: 'fp-9c09dbb1bcd417cd5d1c3fcf7d59be51', aliasLegadoP11B: '4B-079:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-079:s-a2aeb1d6cdf9', firmaContenido: 'fp-a2aeb1d6cdf95fc6b08ec53cecc392ca', aliasLegadoP11B: '4B-079:p2', ordenOriginal: 2 }),
  ]),
  "4B-080": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-080:s-e8af7ae63b7b', firmaContenido: 'fp-e8af7ae63b7b94d622dc7964ea0bbb1a', aliasLegadoP11B: '4B-080:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-080:s-66b95902e224', firmaContenido: 'fp-66b95902e224feccb1adbaacedd60028', aliasLegadoP11B: '4B-080:p2', ordenOriginal: 2 }),
  ]),
  "4B-081": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-081:s-efc68fecb213', firmaContenido: 'fp-efc68fecb213db5a6e736a2a3ba6092e', aliasLegadoP11B: '4B-081:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-081:s-1bbe6520e280', firmaContenido: 'fp-1bbe6520e280e5527287dd1202121e4e', aliasLegadoP11B: '4B-081:p2', ordenOriginal: 2 }),
  ]),
  "4B-082": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-082:s-c0b50ff8787b', firmaContenido: 'fp-c0b50ff8787b1ec2c83c0eb2a05b2156', aliasLegadoP11B: '4B-082:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-082:s-0426bdd94bd5', firmaContenido: 'fp-0426bdd94bd590a5852105ef707ce051', aliasLegadoP11B: '4B-082:p2', ordenOriginal: 2 }),
  ]),
  "4B-083": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-083:s-f282b2c8c823', firmaContenido: 'fp-f282b2c8c823b314bd5031ae40d737e8', aliasLegadoP11B: '4B-083:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-083:s-dc1b81987b9c', firmaContenido: 'fp-dc1b81987b9c4052b1a591326c1f5826', aliasLegadoP11B: '4B-083:p2', ordenOriginal: 2 }),
  ]),
  "4B-084": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-084:s-833e592171d5', firmaContenido: 'fp-833e592171d503e5d467dc37177f5ce1', aliasLegadoP11B: '4B-084:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-084:s-6b0c7ff250be', firmaContenido: 'fp-6b0c7ff250beda0eba03fd7c2ea6540a', aliasLegadoP11B: '4B-084:p2', ordenOriginal: 2 }),
  ]),
  "4B-085": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-085:s-fe780ef3d7e4', firmaContenido: 'fp-fe780ef3d7e453a78926d751dab5ed8b', aliasLegadoP11B: '4B-085:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-085:s-401cdfe03af0', firmaContenido: 'fp-401cdfe03af0cbfef2091aeee3c5ceb2', aliasLegadoP11B: '4B-085:p2', ordenOriginal: 2 }),
  ]),
  "4B-086": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-086:s-08ec0cf990a2', firmaContenido: 'fp-08ec0cf990a2bc0d9a7ba0fff7f5d921', aliasLegadoP11B: '4B-086:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-086:s-eee9257e71e9', firmaContenido: 'fp-eee9257e71e99caac43da19864286f7e', aliasLegadoP11B: '4B-086:p2', ordenOriginal: 2 }),
  ]),
  "4B-087": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-087:s-3a7e55090207', firmaContenido: 'fp-3a7e55090207061dae3db4dfaa8d6089', aliasLegadoP11B: '4B-087:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-087:s-e7b4812c6c7a', firmaContenido: 'fp-e7b4812c6c7a8b32bfc6c79602b2e276', aliasLegadoP11B: '4B-087:p2', ordenOriginal: 2 }),
  ]),
  "4B-088": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-088:s-4c48d2d2c78e', firmaContenido: 'fp-4c48d2d2c78e090405253604c96c9000', aliasLegadoP11B: '4B-088:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-088:s-d1f43b52d0ac', firmaContenido: 'fp-d1f43b52d0ac8568e60e38e0b89000d4', aliasLegadoP11B: '4B-088:p2', ordenOriginal: 2 }),
  ]),
  "4B-089": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-089:s-2db038573eda', firmaContenido: 'fp-2db038573eda18b32ac44809f4fbbbd7', aliasLegadoP11B: '4B-089:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-089:s-363a78c4b143', firmaContenido: 'fp-363a78c4b143ed94df294ece16129e08', aliasLegadoP11B: '4B-089:p2', ordenOriginal: 2 }),
  ]),
  "4B-090": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-090:s-4931181e72a0', firmaContenido: 'fp-4931181e72a0b4b632ed5e381cbd59a2', aliasLegadoP11B: '4B-090:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-090:s-d797fe3fbe35', firmaContenido: 'fp-d797fe3fbe352d6bbc63bbb5d465f63f', aliasLegadoP11B: '4B-090:p2', ordenOriginal: 2 }),
  ]),
  "4B-091": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-091:s-f5788fe8b1f6', firmaContenido: 'fp-f5788fe8b1f6717c3967b0fa020f9aa0', aliasLegadoP11B: '4B-091:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-091:s-83e01a0cb3f4', firmaContenido: 'fp-83e01a0cb3f4e2182a5f44a2579908a4', aliasLegadoP11B: '4B-091:p2', ordenOriginal: 2 }),
  ]),
  "4B-092": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-092:s-073f6b48732e', firmaContenido: 'fp-073f6b48732e98c0a705258697cf81dc', aliasLegadoP11B: '4B-092:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-092:s-c734abe06977', firmaContenido: 'fp-c734abe06977a680355d225a45b9a71c', aliasLegadoP11B: '4B-092:p2', ordenOriginal: 2 }),
  ]),
  "4B-093": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-093:s-a06fa07adc43', firmaContenido: 'fp-a06fa07adc439366f7e381a009030142', aliasLegadoP11B: '4B-093:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-093:s-28d7681c6d76', firmaContenido: 'fp-28d7681c6d76f180f5b469a6ce8bdfdc', aliasLegadoP11B: '4B-093:p2', ordenOriginal: 2 }),
  ]),
  "4B-094": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-094:s-25d5784243df', firmaContenido: 'fp-25d5784243df7a02fb8c5828fe50284e', aliasLegadoP11B: '4B-094:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-094:s-673e5acc7620', firmaContenido: 'fp-673e5acc7620b400282d00fee1f5d554', aliasLegadoP11B: '4B-094:p2', ordenOriginal: 2 }),
  ]),
  "4B-095": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-095:s-4163388065c0', firmaContenido: 'fp-4163388065c075bcdccac88a81900550', aliasLegadoP11B: '4B-095:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-095:s-ab3937027ccd', firmaContenido: 'fp-ab3937027ccd38fca82b97a0bd787c10', aliasLegadoP11B: '4B-095:p2', ordenOriginal: 2 }),
  ]),
  "4B-096": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-096:s-8355255a86c9', firmaContenido: 'fp-8355255a86c9fe409c3fa98c7fa3c9dc', aliasLegadoP11B: '4B-096:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-096:s-1ca257529854', firmaContenido: 'fp-1ca257529854910c37e9f7bcee268a38', aliasLegadoP11B: '4B-096:p2', ordenOriginal: 2 }),
  ]),
  "4B-097": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-097:s-1f2c947bf660', firmaContenido: 'fp-1f2c947bf66087dfd62c5cb9b6375633', aliasLegadoP11B: '4B-097:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-097:s-16925427ac3c', firmaContenido: 'fp-16925427ac3c1da333d3b0c195d0782f', aliasLegadoP11B: '4B-097:p2', ordenOriginal: 2 }),
  ]),
  "4B-098": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-098:s-5816d9942758', firmaContenido: 'fp-5816d994275847f81b01dd8e31b867f4', aliasLegadoP11B: '4B-098:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-098:s-9e4648ff14af', firmaContenido: 'fp-9e4648ff14af8f7389b1f749e286d457', aliasLegadoP11B: '4B-098:p2', ordenOriginal: 2 }),
  ]),
  "4B-099": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-099:s-47f5b14067c3', firmaContenido: 'fp-47f5b14067c353383322e0be56305b64', aliasLegadoP11B: '4B-099:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-099:s-e24ffce40561', firmaContenido: 'fp-e24ffce405613c2e57c80e3a9efb4e9a', aliasLegadoP11B: '4B-099:p2', ordenOriginal: 2 }),
  ]),
  "4B-100": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-100:s-199fc006f873', firmaContenido: 'fp-199fc006f873598284342034a91f6cd6', aliasLegadoP11B: '4B-100:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-100:s-b4a389d6dea0', firmaContenido: 'fp-b4a389d6dea0b6022173e4c0a6ace496', aliasLegadoP11B: '4B-100:p2', ordenOriginal: 2 }),
  ]),
  "P6-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D01:s-c4a3308b8b73', firmaContenido: 'fp-c4a3308b8b7345270128b7c1ae1cd0f3', aliasLegadoP11B: 'P6-D01:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D01:s-b2318dc8de2c', firmaContenido: 'fp-b2318dc8de2c091c93987902420d5a08', aliasLegadoP11B: 'P6-D01:p2', ordenOriginal: 2 }),
  ]),
  "P6-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D02:s-5f7eb37abea3', firmaContenido: 'fp-5f7eb37abea355a60e3e6fb8578444ea', aliasLegadoP11B: 'P6-D02:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D02:s-0555abfa3ae3', firmaContenido: 'fp-0555abfa3ae32b462ca09540496bd43a', aliasLegadoP11B: 'P6-D02:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D02:s-0a9dcfb0b158', firmaContenido: 'fp-0a9dcfb0b1588016a27105469a993202', aliasLegadoP11B: 'P6-D02:p3', ordenOriginal: 3 }),
  ]),
  "P6-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D03:s-1bc736d75c9d', firmaContenido: 'fp-1bc736d75c9d77bb5c2131bdab295b37', aliasLegadoP11B: 'P6-D03:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D03:s-7035a9101311', firmaContenido: 'fp-7035a9101311ae92b108d50a2173ca2e', aliasLegadoP11B: 'P6-D03:p2', ordenOriginal: 2 }),
  ]),
  "P6-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D04:s-09602b3ceafc', firmaContenido: 'fp-09602b3ceafc924090888fc69a2fa4ac', aliasLegadoP11B: 'P6-D04:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D04:s-626d0f2f86d7', firmaContenido: 'fp-626d0f2f86d79473410335710b458ba7', aliasLegadoP11B: 'P6-D04:p2', ordenOriginal: 2 }),
  ]),
  "P6-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D05:s-5f0c203806b4', firmaContenido: 'fp-5f0c203806b4b6f6f0dec366d86276ea', aliasLegadoP11B: 'P6-D05:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D05:s-de4e52f01610', firmaContenido: 'fp-de4e52f016104952dac99a22f7f8ca5e', aliasLegadoP11B: 'P6-D05:p2', ordenOriginal: 2 }),
  ]),
  "P6-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D06:s-2d4597fc950c', firmaContenido: 'fp-2d4597fc950c326caa52f382261b8400', aliasLegadoP11B: 'P6-D06:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D06:s-c395cd9eddb8', firmaContenido: 'fp-c395cd9eddb85cd6cb5864f0e473585a', aliasLegadoP11B: 'P6-D06:p2', ordenOriginal: 2 }),
  ]),
  "P6-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D07:s-6a6b42157243', firmaContenido: 'fp-6a6b42157243b8d1e854dcbb9536b5ad', aliasLegadoP11B: 'P6-D07:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D07:s-1898ef6f6f9f', firmaContenido: 'fp-1898ef6f6f9f973bfdd8112d3e7cebe7', aliasLegadoP11B: 'P6-D07:p2', ordenOriginal: 2 }),
  ]),
  "P6-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D08:s-1e6282223dbb', firmaContenido: 'fp-1e6282223dbbde140d6dab6436f36130', aliasLegadoP11B: 'P6-D08:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D08:s-593f253676c5', firmaContenido: 'fp-593f253676c514382e90956cb030f064', aliasLegadoP11B: 'P6-D08:p2', ordenOriginal: 2 }),
  ]),
  "P6-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D09:s-070af3f3e3c5', firmaContenido: 'fp-070af3f3e3c54b1f072dcfed499f359b', aliasLegadoP11B: 'P6-D09:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D09:s-5b4af60186cd', firmaContenido: 'fp-5b4af60186cd4231e39b4a33967b9a65', aliasLegadoP11B: 'P6-D09:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D09:s-14154a546564', firmaContenido: 'fp-14154a5465642b5acaac91b6955e37a6', aliasLegadoP11B: 'P6-D09:p3', ordenOriginal: 3 }),
  ]),
  "P6-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D10:s-c0c88ac6213c', firmaContenido: 'fp-c0c88ac6213cb62cb83c6d1c62006298', aliasLegadoP11B: 'P6-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D10:s-458700bed625', firmaContenido: 'fp-458700bed6254aa8f666b7d0eff7147c', aliasLegadoP11B: 'P6-D10:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D10:s-eea157ae32bc', firmaContenido: 'fp-eea157ae32bc99faf9a8a450cb20ccde', aliasLegadoP11B: 'P6-D10:p3', ordenOriginal: 3 }),
  ]),
  "P6-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D11:s-9f7ec4456dc0', firmaContenido: 'fp-9f7ec4456dc0209da3491b3f7d0bd961', aliasLegadoP11B: 'P6-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D11:s-d412d47b5410', firmaContenido: 'fp-d412d47b5410d6d7784433b104ef7b2b', aliasLegadoP11B: 'P6-D11:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D11:s-0ec1316a8644', firmaContenido: 'fp-0ec1316a864420422db143f8f1808ace', aliasLegadoP11B: 'P6-D11:p3', ordenOriginal: 3 }),
  ]),
  "P6-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D12:s-165e2188272a', firmaContenido: 'fp-165e2188272a54d065ef1daec70685ec', aliasLegadoP11B: 'P6-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D12:s-c9b3a6a9df3d', firmaContenido: 'fp-c9b3a6a9df3da0c5e9207be72ef6e961', aliasLegadoP11B: 'P6-D12:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D12:s-527d61d3c8ba', firmaContenido: 'fp-527d61d3c8ba30570ba525c10f6143b3', aliasLegadoP11B: 'P6-D12:p3', ordenOriginal: 3 }),
  ]),
  "P6-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D13:s-ab7965e98519', firmaContenido: 'fp-ab7965e98519adf1da44aae31f650e9d', aliasLegadoP11B: 'P6-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D13:s-2922e4b11308', firmaContenido: 'fp-2922e4b11308fc41562163c31e5bf77d', aliasLegadoP11B: 'P6-D13:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D13:s-b5fb2ed53cef', firmaContenido: 'fp-b5fb2ed53cef42b1fc100883df41d33d', aliasLegadoP11B: 'P6-D13:p3', ordenOriginal: 3 }),
  ]),
  "P6-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D14:s-08ee086cf2c5', firmaContenido: 'fp-08ee086cf2c513ac4d62d0a20142ae60', aliasLegadoP11B: 'P6-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D14:s-d0fda53212c1', firmaContenido: 'fp-d0fda53212c1915481f4b40091f2c768', aliasLegadoP11B: 'P6-D14:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D14:s-1a5c20eca7ee', firmaContenido: 'fp-1a5c20eca7ee4926614c28c61ac6f9c2', aliasLegadoP11B: 'P6-D14:p3', ordenOriginal: 3 }),
  ]),
  "P6-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D15:s-6e85fc9b3c94', firmaContenido: 'fp-6e85fc9b3c947c578f4ed0f9d003d443', aliasLegadoP11B: 'P6-D15:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D15:s-a86ea0b441f2', firmaContenido: 'fp-a86ea0b441f20c74e7df4fea44b4a9e8', aliasLegadoP11B: 'P6-D15:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D15:s-1bc7bad2973d', firmaContenido: 'fp-1bc7bad2973d192e334f8fc8761bc392', aliasLegadoP11B: 'P6-D15:p3', ordenOriginal: 3 }),
  ]),
  "P6-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D16:s-265b433d8574', firmaContenido: 'fp-265b433d8574abb17668ce0361ceaa7d', aliasLegadoP11B: 'P6-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D16:s-55fd5454de80', firmaContenido: 'fp-55fd5454de805f7c53d8d642e8458790', aliasLegadoP11B: 'P6-D16:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D16:s-e5bbdb94815e', firmaContenido: 'fp-e5bbdb94815eaa5647fc1d06ca12a4f2', aliasLegadoP11B: 'P6-D16:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:P6-D16:s-0335f5cd2d5b', firmaContenido: 'fp-0335f5cd2d5b1bbd15a364fffaac2959', aliasLegadoP11B: 'P6-D16:p4', ordenOriginal: 4 }),
  ]),
  "P6-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D17:s-c0c63f5b045a', firmaContenido: 'fp-c0c63f5b045aa167796874ed3d55dc0b', aliasLegadoP11B: 'P6-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D17:s-e8bb9d7201d8', firmaContenido: 'fp-e8bb9d7201d8949ab574c1c0249cfc16', aliasLegadoP11B: 'P6-D17:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D17:s-70c732b57884', firmaContenido: 'fp-70c732b578849b0da335739f2ef96f51', aliasLegadoP11B: 'P6-D17:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:P6-D17:s-681ada2d6e2f', firmaContenido: 'fp-681ada2d6e2f4d51478999231ff43175', aliasLegadoP11B: 'P6-D17:p4', ordenOriginal: 4 }),
  ]),
  "P6-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D18:s-5f9a5d4cf2ba', firmaContenido: 'fp-5f9a5d4cf2bab6f65462c05aeef9271a', aliasLegadoP11B: 'P6-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D18:s-b6075cd3e720', firmaContenido: 'fp-b6075cd3e7203d0f2085583d31f8581b', aliasLegadoP11B: 'P6-D18:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D18:s-77db9d6e61dd', firmaContenido: 'fp-77db9d6e61dd08b0e40c64fcffbbf154', aliasLegadoP11B: 'P6-D18:p3', ordenOriginal: 3 }),
  ]),
  "P6-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D19:s-706e647dae75', firmaContenido: 'fp-706e647dae75dee571a36617c976e0f1', aliasLegadoP11B: 'P6-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D19:s-348ced8cb83e', firmaContenido: 'fp-348ced8cb83eab5cd9e5cff2a8aa2968', aliasLegadoP11B: 'P6-D19:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D19:s-4e2617f195df', firmaContenido: 'fp-4e2617f195df9491b3cfc72321f92f05', aliasLegadoP11B: 'P6-D19:p3', ordenOriginal: 3 }),
  ]),
  "P6-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D20:s-ad1e90c15db2', firmaContenido: 'fp-ad1e90c15db2e69da4ad399f0fc2e499', aliasLegadoP11B: 'P6-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D20:s-00323d1e13a1', firmaContenido: 'fp-00323d1e13a172c45b82908812ed3410', aliasLegadoP11B: 'P6-D20:p2', ordenOriginal: 2 }),
  ]),
  "P6-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D21:s-59dd420aa707', firmaContenido: 'fp-59dd420aa707632e126c0b08b6bc2002', aliasLegadoP11B: 'P6-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D21:s-2047976c3105', firmaContenido: 'fp-2047976c3105d158fdc6a6a293c07364', aliasLegadoP11B: 'P6-D21:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D21:s-72849a703eda', firmaContenido: 'fp-72849a703eda64c2e839c68af116cda6', aliasLegadoP11B: 'P6-D21:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:P6-D21:s-ecb210fd42d9', firmaContenido: 'fp-ecb210fd42d9aa31e5013ef320e97975', aliasLegadoP11B: 'P6-D21:p4', ordenOriginal: 4 }),
  ]),
  "P6-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D22:s-bb6c05d828e5', firmaContenido: 'fp-bb6c05d828e5b550a134769e299d03d4', aliasLegadoP11B: 'P6-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D22:s-69ff4019a583', firmaContenido: 'fp-69ff4019a58358ede67fd077f0bc2371', aliasLegadoP11B: 'P6-D22:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D22:s-29418ed0f96e', firmaContenido: 'fp-29418ed0f96e770862132d56cafb6544', aliasLegadoP11B: 'P6-D22:p3', ordenOriginal: 3 }),
  ]),
  "P6-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D23:s-1648a28b1c72', firmaContenido: 'fp-1648a28b1c7227b70a811d113ce02233', aliasLegadoP11B: 'P6-D23:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D23:s-60ccb9912479', firmaContenido: 'fp-60ccb991247984b97dd6168bafa9e28d', aliasLegadoP11B: 'P6-D23:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D23:s-dd2da7f4e4f8', firmaContenido: 'fp-dd2da7f4e4f8632c808b1e96e891db00', aliasLegadoP11B: 'P6-D23:p3', ordenOriginal: 3 }),
  ]),
  "P6-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D24:s-d952bca79985', firmaContenido: 'fp-d952bca79985708b31f495bd2beffdcf', aliasLegadoP11B: 'P6-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D24:s-25b34206237b', firmaContenido: 'fp-25b34206237b81c6469ae0d00c120dda', aliasLegadoP11B: 'P6-D24:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D24:s-c3308c630fcc', firmaContenido: 'fp-c3308c630fcce967b2bc56e9c0b52fbb', aliasLegadoP11B: 'P6-D24:p3', ordenOriginal: 3 }),
  ]),
  "P6-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D25:s-64823ce12f51', firmaContenido: 'fp-64823ce12f51c43d1309b25781f355e9', aliasLegadoP11B: 'P6-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D25:s-fe45816b2e22', firmaContenido: 'fp-fe45816b2e22c897e24c0789fe89ef03', aliasLegadoP11B: 'P6-D25:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D25:s-35d0d94a0d5c', firmaContenido: 'fp-35d0d94a0d5c4e7e71688874032e03da', aliasLegadoP11B: 'P6-D25:p3', ordenOriginal: 3 }),
  ]),
  "P6-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D26:s-69d902e2e021', firmaContenido: 'fp-69d902e2e0210a1c2efa84ec757aa198', aliasLegadoP11B: 'P6-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D26:s-c863e1726472', firmaContenido: 'fp-c863e172647216e83f4d3b28cbe6e4e4', aliasLegadoP11B: 'P6-D26:p2', ordenOriginal: 2 }),
  ]),
  "P6-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D27:s-12270328e3dc', firmaContenido: 'fp-12270328e3dc51e632da36d66e1a8ffa', aliasLegadoP11B: 'P6-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D27:s-8f4b8da141d3', firmaContenido: 'fp-8f4b8da141d362b96930238b12b63ffd', aliasLegadoP11B: 'P6-D27:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D27:s-6af6cc81a35f', firmaContenido: 'fp-6af6cc81a35f0a49f63e95231c89e965', aliasLegadoP11B: 'P6-D27:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:P6-D27:s-aafccd56e9d2', firmaContenido: 'fp-aafccd56e9d29cb69ff860102ed1e63a', aliasLegadoP11B: 'P6-D27:p4', ordenOriginal: 4 }),
  ]),
  "P6-D28": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D28:s-d01d380a6ed9', firmaContenido: 'fp-d01d380a6ed9d6064f07abd0e296d712', aliasLegadoP11B: 'P6-D28:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D28:s-a92ea0da7d52', firmaContenido: 'fp-a92ea0da7d5289c811d075f48c4b56f4', aliasLegadoP11B: 'P6-D28:p2', ordenOriginal: 2 }),
  ]),
  "P6-D29": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D29:s-50becbb8e675', firmaContenido: 'fp-50becbb8e675e3cc6cfb93064c9a44a8', aliasLegadoP11B: 'P6-D29:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D29:s-62132ddf44c1', firmaContenido: 'fp-62132ddf44c1329b60207ea194aeb2d7', aliasLegadoP11B: 'P6-D29:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D29:s-0ca3199ca931', firmaContenido: 'fp-0ca3199ca931b3fa4740be1a8c7cc69e', aliasLegadoP11B: 'P6-D29:p3', ordenOriginal: 3 }),
  ]),
  "P6-D30": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D30:s-19531fde4607', firmaContenido: 'fp-19531fde4607cb96496d8434594a8b9a', aliasLegadoP11B: 'P6-D30:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D30:s-e0864a937a7a', firmaContenido: 'fp-e0864a937a7a2b3797e200f10ffd10c3', aliasLegadoP11B: 'P6-D30:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D30:s-86ab5d4b8bb8', firmaContenido: 'fp-86ab5d4b8bb81687a130cf0d449f5283', aliasLegadoP11B: 'P6-D30:p3', ordenOriginal: 3 }),
  ]),
  "P6-D31": Object.freeze([
    Object.freeze({ pasoId: 'op:P6-D31:s-d5fada22933d', firmaContenido: 'fp-d5fada22933dc244e11ad294e2d10b18', aliasLegadoP11B: 'P6-D31:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:P6-D31:s-38e19087ad86', firmaContenido: 'fp-38e19087ad868753572cd175f71292df', aliasLegadoP11B: 'P6-D31:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:P6-D31:s-e1d8d8f2bcb7', firmaContenido: 'fp-e1d8d8f2bcb74c06494874b031faad72', aliasLegadoP11B: 'P6-D31:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:P6-D31:s-f8d798c8c5bd', firmaContenido: 'fp-f8d798c8c5bd721ebd0871f600aa58aa', aliasLegadoP11B: 'P6-D31:p4', ordenOriginal: 4 }),
  ]),
  "1ESO-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D01:s-9947176ddce1', firmaContenido: 'fp-9947176ddce12c5d69029baf2c084da9', aliasLegadoP11B: '1ESO-D01:p1', ordenOriginal: 1 }),
  ]),
  "1ESO-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D02:s-7c72a61fe683', firmaContenido: 'fp-7c72a61fe683ea83bfe1a1bd24ec3ccf', aliasLegadoP11B: '1ESO-D02:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D02:s-30cd16059d5b', firmaContenido: 'fp-30cd16059d5b82f1565a4813c9345595', aliasLegadoP11B: '1ESO-D02:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D03:s-4c58d64b26d4', firmaContenido: 'fp-4c58d64b26d4195f3671798d4dd29f4b', aliasLegadoP11B: '1ESO-D03:p1', ordenOriginal: 1 }),
  ]),
  "1ESO-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D04:s-ef5c4de50db6', firmaContenido: 'fp-ef5c4de50db6ad4127bb32a31ebaa2c5', aliasLegadoP11B: '1ESO-D04:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D04:s-8470091989be', firmaContenido: 'fp-8470091989bea51162395a9b898579f5', aliasLegadoP11B: '1ESO-D04:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D05:s-5a31adad7073', firmaContenido: 'fp-5a31adad707394adfdbb33b72e9cd139', aliasLegadoP11B: '1ESO-D05:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D05:s-caa0fac27bb3', firmaContenido: 'fp-caa0fac27bb3ae2c4569691ce4b4a860', aliasLegadoP11B: '1ESO-D05:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D06:s-9030d5f5d730', firmaContenido: 'fp-9030d5f5d730b2718668c03bd9f85e2d', aliasLegadoP11B: '1ESO-D06:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D06:s-c246d6cd2371', firmaContenido: 'fp-c246d6cd2371556117ca7333ca8524c5', aliasLegadoP11B: '1ESO-D06:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D07:s-4416a275bf04', firmaContenido: 'fp-4416a275bf048e85d2f88ebfa72ef7f1', aliasLegadoP11B: '1ESO-D07:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D07:s-5b100de0ad7f', firmaContenido: 'fp-5b100de0ad7f2ff6b51d2b76d79b17b2', aliasLegadoP11B: '1ESO-D07:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D08:s-58c0ff609202', firmaContenido: 'fp-58c0ff60920298d84b00036a69828adc', aliasLegadoP11B: '1ESO-D08:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D08:s-3dbe107a7157', firmaContenido: 'fp-3dbe107a715715d86144ac1052d3b8e4', aliasLegadoP11B: '1ESO-D08:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D09:s-45632abebec2', firmaContenido: 'fp-45632abebec2e0c6f027d98c7d9ef6c2', aliasLegadoP11B: '1ESO-D09:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D09:s-37b4c6960f0f', firmaContenido: 'fp-37b4c6960f0f63fc5e575cd4d03e4d40', aliasLegadoP11B: '1ESO-D09:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D10:s-b9e52a77b78e', firmaContenido: 'fp-b9e52a77b78e7b037f0444edb9cddee7', aliasLegadoP11B: '1ESO-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D10:s-dded902e1037', firmaContenido: 'fp-dded902e10377ac63cd1b364384b593a', aliasLegadoP11B: '1ESO-D10:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D10:s-439bbf9cad80', firmaContenido: 'fp-439bbf9cad80a81e2facbd6ad296f162', aliasLegadoP11B: '1ESO-D10:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D11:s-97bcc258611b', firmaContenido: 'fp-97bcc258611bc4fe541105022ea36ac2', aliasLegadoP11B: '1ESO-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D11:s-b82446a9ef18', firmaContenido: 'fp-b82446a9ef184731abeda0838f8929e5', aliasLegadoP11B: '1ESO-D11:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D12:s-8d6c0fed6290', firmaContenido: 'fp-8d6c0fed6290abd5826bbe37fe23f451', aliasLegadoP11B: '1ESO-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D12:s-efd8467951a2', firmaContenido: 'fp-efd8467951a2f6316221197303b7ac35', aliasLegadoP11B: '1ESO-D12:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D12:s-fc8772dd02b6', firmaContenido: 'fp-fc8772dd02b6a5351b11ea4f5470fdd9', aliasLegadoP11B: '1ESO-D12:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:1ESO-D12:s-25e6c645cbe5', firmaContenido: 'fp-25e6c645cbe5f021d177933b1a937df5', aliasLegadoP11B: '1ESO-D12:p4', ordenOriginal: 4 }),
  ]),
  "1ESO-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D13:s-221eb75c9dfc', firmaContenido: 'fp-221eb75c9dfc12f64397bfbafb370492', aliasLegadoP11B: '1ESO-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D13:s-3f8662dacc91', firmaContenido: 'fp-3f8662dacc91fac66163af001bb4799a', aliasLegadoP11B: '1ESO-D13:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D14:s-68ff1ca4aa72', firmaContenido: 'fp-68ff1ca4aa7280645b968c16d7e51638', aliasLegadoP11B: '1ESO-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D14:s-af22b62aaaa5', firmaContenido: 'fp-af22b62aaaa53eee7a8b91f871451b4a', aliasLegadoP11B: '1ESO-D14:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D14:s-d4652af96669', firmaContenido: 'fp-d4652af96669e6cd978aba7f73e1e3e1', aliasLegadoP11B: '1ESO-D14:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D15:s-84f8b3db9e20', firmaContenido: 'fp-84f8b3db9e20441754aa72c5379df0a3', aliasLegadoP11B: '1ESO-D15:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D15:s-a01f4950f7cb', firmaContenido: 'fp-a01f4950f7cb3ab8b9ec125e12a99d74', aliasLegadoP11B: '1ESO-D15:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D15:s-af65a0c50024', firmaContenido: 'fp-af65a0c5002476b9e2bd5ec364da6655', aliasLegadoP11B: '1ESO-D15:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D16:s-56127531ff85', firmaContenido: 'fp-56127531ff8574e9ca05509b22f0c4bd', aliasLegadoP11B: '1ESO-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D16:s-3948afae0cb5', firmaContenido: 'fp-3948afae0cb50e900349e59c91d92fe4', aliasLegadoP11B: '1ESO-D16:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D16:s-0a9182c7282a', firmaContenido: 'fp-0a9182c7282ac4331d908be5b99771af', aliasLegadoP11B: '1ESO-D16:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D17:s-0d76444183d7', firmaContenido: 'fp-0d76444183d727e5361fbf6701d082e9', aliasLegadoP11B: '1ESO-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D17:s-0415a0428ad7', firmaContenido: 'fp-0415a0428ad72a50028e33f06a7a8a7c', aliasLegadoP11B: '1ESO-D17:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D17:s-2e53e4587a16', firmaContenido: 'fp-2e53e4587a168bc629b6942e5eea261a', aliasLegadoP11B: '1ESO-D17:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D18:s-aeccba1029cd', firmaContenido: 'fp-aeccba1029cd9c12bb78c0d6da62a476', aliasLegadoP11B: '1ESO-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D18:s-be679686ff3b', firmaContenido: 'fp-be679686ff3b94fa8f8bcf209172420e', aliasLegadoP11B: '1ESO-D18:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D19:s-890f82eed894', firmaContenido: 'fp-890f82eed89441925e8be964729e114e', aliasLegadoP11B: '1ESO-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D19:s-ba7ecac65388', firmaContenido: 'fp-ba7ecac6538875321f8d86b4b3ea5b6e', aliasLegadoP11B: '1ESO-D19:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D19:s-47d00076ea34', firmaContenido: 'fp-47d00076ea348ae62a11b8c4de7e7b7a', aliasLegadoP11B: '1ESO-D19:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D20:s-293cdfd4d543', firmaContenido: 'fp-293cdfd4d5438f5e25dbcaae6dacba5a', aliasLegadoP11B: '1ESO-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D20:s-3272b76713e5', firmaContenido: 'fp-3272b76713e5687b483e265599d511ff', aliasLegadoP11B: '1ESO-D20:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D20:s-4825b02f0cb1', firmaContenido: 'fp-4825b02f0cb1468b87b76bb1dd8e51cf', aliasLegadoP11B: '1ESO-D20:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D21:s-0f89760f23ff', firmaContenido: 'fp-0f89760f23ff62b36c09c1a5c01080a7', aliasLegadoP11B: '1ESO-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D21:s-2f128b5a982e', firmaContenido: 'fp-2f128b5a982ec7a63ac401d42d73d8b2', aliasLegadoP11B: '1ESO-D21:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D22:s-79a67680cd4b', firmaContenido: 'fp-79a67680cd4b768ea7bbf13aab505d9a', aliasLegadoP11B: '1ESO-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D22:s-3d62c6c57033', firmaContenido: 'fp-3d62c6c570336d5d815115cf8237e7b9', aliasLegadoP11B: '1ESO-D22:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D22:s-4d1a7cad6ae3', firmaContenido: 'fp-4d1a7cad6ae3cb39b179289b76496a05', aliasLegadoP11B: '1ESO-D22:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D23:s-ae3bde6ba2d8', firmaContenido: 'fp-ae3bde6ba2d8f61f58f2c215ab3aef0b', aliasLegadoP11B: '1ESO-D23:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D23:s-6e5132c5c0f4', firmaContenido: 'fp-6e5132c5c0f4782dcd53228f8a1c5899', aliasLegadoP11B: '1ESO-D23:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D24:s-0dc334a5e005', firmaContenido: 'fp-0dc334a5e005c08d72ec476fbec6f4b9', aliasLegadoP11B: '1ESO-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D24:s-ea3b902ac0c3', firmaContenido: 'fp-ea3b902ac0c39cf6b2afb714bfe2a8ca', aliasLegadoP11B: '1ESO-D24:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D24:s-928690bb998c', firmaContenido: 'fp-928690bb998c2fe7c9b49e61a3a82ee3', aliasLegadoP11B: '1ESO-D24:p3', ordenOriginal: 3 }),
  ]),
  "1ESO-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D25:s-8c5b3d9d7083', firmaContenido: 'fp-8c5b3d9d708328812dad70cb7171c065', aliasLegadoP11B: '1ESO-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D25:s-6ad1794977a8', firmaContenido: 'fp-6ad1794977a8d7bd620ca0cf823f69b9', aliasLegadoP11B: '1ESO-D25:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D26:s-37f3b1c4a278', firmaContenido: 'fp-37f3b1c4a278ff26086a820a75cc168a', aliasLegadoP11B: '1ESO-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D26:s-12129fdb3ad0', firmaContenido: 'fp-12129fdb3ad077a7bed303a194201e0b', aliasLegadoP11B: '1ESO-D26:p2', ordenOriginal: 2 }),
  ]),
  "1ESO-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:1ESO-D27:s-6a84d6e0e15d', firmaContenido: 'fp-6a84d6e0e15daef8d9adb5c67ed42b84', aliasLegadoP11B: '1ESO-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:1ESO-D27:s-3ad23394ceb7', firmaContenido: 'fp-3ad23394ceb795702546f51211f5f194', aliasLegadoP11B: '1ESO-D27:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:1ESO-D27:s-caf0e53edb58', firmaContenido: 'fp-caf0e53edb589b64005f2b3486321c20', aliasLegadoP11B: '1ESO-D27:p3', ordenOriginal: 3 }),
    Object.freeze({ pasoId: 'op:1ESO-D27:s-1a263adb9acd', firmaContenido: 'fp-1a263adb9acd6e7f8d78dd5190db61b3', aliasLegadoP11B: '1ESO-D27:p4', ordenOriginal: 4 }),
  ]),
  "2ESO-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D01:s-4833cbbd85ab', firmaContenido: 'fp-4833cbbd85abec2901c7a6b34e065aed', aliasLegadoP11B: '2ESO-D01:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D01:s-3beb76392789', firmaContenido: 'fp-3beb76392789ca19df9d2a935a6ab2c5', aliasLegadoP11B: '2ESO-D01:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D02:s-a34adb33209c', firmaContenido: 'fp-a34adb33209c36cfffbfccd1aa03494b', aliasLegadoP11B: '2ESO-D02:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D03:s-406dcece092f', firmaContenido: 'fp-406dcece092f73b49fff1940c1d9c658', aliasLegadoP11B: '2ESO-D03:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D04:s-10e6de19c9c1', firmaContenido: 'fp-10e6de19c9c158f1b8b0d13ba528273d', aliasLegadoP11B: '2ESO-D04:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D04:s-fa8c5946b04b', firmaContenido: 'fp-fa8c5946b04b51c28e35a5c8860c492e', aliasLegadoP11B: '2ESO-D04:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D05:s-8526cfa1d10a', firmaContenido: 'fp-8526cfa1d10a7091650032fb59da3105', aliasLegadoP11B: '2ESO-D05:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D06:s-9df4b4dc21ed', firmaContenido: 'fp-9df4b4dc21edc738bed248f2979800fc', aliasLegadoP11B: '2ESO-D06:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D07:s-3ec907344dfb', firmaContenido: 'fp-3ec907344dfbae3c4b571682c6017c78', aliasLegadoP11B: '2ESO-D07:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D07:s-4b8a57ab7646', firmaContenido: 'fp-4b8a57ab764608b7ea15a17552684343', aliasLegadoP11B: '2ESO-D07:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D08:s-94b909f38656', firmaContenido: 'fp-94b909f38656fa7f6faeb785b4cafaf3', aliasLegadoP11B: '2ESO-D08:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D08:s-c19d72c7831b', firmaContenido: 'fp-c19d72c7831b2e03f226d24d0f38116f', aliasLegadoP11B: '2ESO-D08:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D09:s-0a81a6c92818', firmaContenido: 'fp-0a81a6c928182d5dae8bb3cf7a72dd79', aliasLegadoP11B: '2ESO-D09:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D09:s-156b6bd8bbfc', firmaContenido: 'fp-156b6bd8bbfc24067f0bd7f6fd94427a', aliasLegadoP11B: '2ESO-D09:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D10:s-933dffb55db3', firmaContenido: 'fp-933dffb55db3b3bd58957affb6fed929', aliasLegadoP11B: '2ESO-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D10:s-5be92d1a6e72', firmaContenido: 'fp-5be92d1a6e72e354fe2086b0fc8fe5a8', aliasLegadoP11B: '2ESO-D10:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D11:s-73b38fca82b4', firmaContenido: 'fp-73b38fca82b4296a450892c8cd79d3de', aliasLegadoP11B: '2ESO-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D11:s-c0b65a0c96ec', firmaContenido: 'fp-c0b65a0c96ec1dd4580826025b9000f8', aliasLegadoP11B: '2ESO-D11:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D12:s-94ef071c90d7', firmaContenido: 'fp-94ef071c90d7864af4d9ee4289c8c396', aliasLegadoP11B: '2ESO-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D12:s-274524e4cbbc', firmaContenido: 'fp-274524e4cbbce0389c8afafe016b609c', aliasLegadoP11B: '2ESO-D12:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D13:s-512c980e79b9', firmaContenido: 'fp-512c980e79b94334a34b05ec7e6f97e8', aliasLegadoP11B: '2ESO-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D13:s-90899858d124', firmaContenido: 'fp-90899858d12489aa58461212067dc5c6', aliasLegadoP11B: '2ESO-D13:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D14:s-cf78ad1255ad', firmaContenido: 'fp-cf78ad1255ada326ca5041e0f423dd72', aliasLegadoP11B: '2ESO-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D14:s-da73f00aa1c1', firmaContenido: 'fp-da73f00aa1c14d0a7787c23c4e4d137e', aliasLegadoP11B: '2ESO-D14:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D15:s-8a7e86062925', firmaContenido: 'fp-8a7e8606292535e601d71f509eaa392a', aliasLegadoP11B: '2ESO-D15:p1', ordenOriginal: 1 }),
  ]),
  "2ESO-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D16:s-667faf140d10', firmaContenido: 'fp-667faf140d107c8a64ceaeba5252c4d6', aliasLegadoP11B: '2ESO-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D16:s-194bb05414cc', firmaContenido: 'fp-194bb05414cc13c29bd49a96c0a574c6', aliasLegadoP11B: '2ESO-D16:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D17:s-1782a3bd85b2', firmaContenido: 'fp-1782a3bd85b2b52957e0efc3e24ab815', aliasLegadoP11B: '2ESO-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D17:s-0996826327cd', firmaContenido: 'fp-0996826327cd67c794b89dd19f4878e3', aliasLegadoP11B: '2ESO-D17:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D17:s-b154b35c7889', firmaContenido: 'fp-b154b35c7889a6a0be080856bbe3ea9c', aliasLegadoP11B: '2ESO-D17:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D18:s-64a7d226e6a7', firmaContenido: 'fp-64a7d226e6a7e65ac01a26a45fa87c76', aliasLegadoP11B: '2ESO-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D18:s-27236a68ce96', firmaContenido: 'fp-27236a68ce967e986262dfce2e2093f4', aliasLegadoP11B: '2ESO-D18:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D19:s-4d10bcd7d426', firmaContenido: 'fp-4d10bcd7d426f793ac980495c2da50a7', aliasLegadoP11B: '2ESO-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D19:s-336565c57043', firmaContenido: 'fp-336565c570433d358f02f05f7d5c4d81', aliasLegadoP11B: '2ESO-D19:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D19:s-0bbb7c4978ab', firmaContenido: 'fp-0bbb7c4978ab7bcd694080372a14db89', aliasLegadoP11B: '2ESO-D19:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D20:s-022a2146632b', firmaContenido: 'fp-022a2146632beff6910af3b41df265ba', aliasLegadoP11B: '2ESO-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D20:s-f49b25302c64', firmaContenido: 'fp-f49b25302c649cce136a52def07813a2', aliasLegadoP11B: '2ESO-D20:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D21:s-c332d1502eed', firmaContenido: 'fp-c332d1502eed002a2f0610dea0dfca96', aliasLegadoP11B: '2ESO-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D21:s-e3b96c76832c', firmaContenido: 'fp-e3b96c76832c6c78a1d99e90e7a18004', aliasLegadoP11B: '2ESO-D21:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D21:s-1134d15cb461', firmaContenido: 'fp-1134d15cb4612eca78b0e0dee4be0c96', aliasLegadoP11B: '2ESO-D21:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D22:s-1b326e342f76', firmaContenido: 'fp-1b326e342f768a6e6fcfac5637c50fc2', aliasLegadoP11B: '2ESO-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D22:s-b68404df8d46', firmaContenido: 'fp-b68404df8d465bd3c67b7ad1deee219f', aliasLegadoP11B: '2ESO-D22:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D23:s-8e57cf1efae9', firmaContenido: 'fp-8e57cf1efae959ecfdacbb2459b6d7d8', aliasLegadoP11B: '2ESO-D23:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D23:s-568e9a420ed8', firmaContenido: 'fp-568e9a420ed851b276c7b084b0fc63fe', aliasLegadoP11B: '2ESO-D23:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D24:s-f01a829d0779', firmaContenido: 'fp-f01a829d0779ddddacf0996f876ec6c1', aliasLegadoP11B: '2ESO-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D24:s-9d0eb3446921', firmaContenido: 'fp-9d0eb34469213e60525ea3cee1d6564c', aliasLegadoP11B: '2ESO-D24:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D25:s-88b4b3b7f50b', firmaContenido: 'fp-88b4b3b7f50bb6dbd1f007c500b57e87', aliasLegadoP11B: '2ESO-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D25:s-4ca2867b42b5', firmaContenido: 'fp-4ca2867b42b5c1bfe739679d8e902dbb', aliasLegadoP11B: '2ESO-D25:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D25:s-07a26900b302', firmaContenido: 'fp-07a26900b302994684b523f2b8a1bc8a', aliasLegadoP11B: '2ESO-D25:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D26:s-6c5a7ddf9936', firmaContenido: 'fp-6c5a7ddf9936e1ab95887209bc9d1dcf', aliasLegadoP11B: '2ESO-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D26:s-9c7d8f443d60', firmaContenido: 'fp-9c7d8f443d607130efc241be58022964', aliasLegadoP11B: '2ESO-D26:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D26:s-49b2014bce31', firmaContenido: 'fp-49b2014bce31b1c7f5ada4d1f1d9770b', aliasLegadoP11B: '2ESO-D26:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D27:s-b968456a5c14', firmaContenido: 'fp-b968456a5c1424a2a2f906c05bef0dde', aliasLegadoP11B: '2ESO-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D27:s-8e06be352b0c', firmaContenido: 'fp-8e06be352b0c40c914a6dd1b89274435', aliasLegadoP11B: '2ESO-D27:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D28": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D28:s-16857fff7e6e', firmaContenido: 'fp-16857fff7e6e3d9b836b42a5c127fea7', aliasLegadoP11B: '2ESO-D28:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D28:s-797dbd366712', firmaContenido: 'fp-797dbd366712110251474a94cc13015e', aliasLegadoP11B: '2ESO-D28:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D28:s-1a5f917cc221', firmaContenido: 'fp-1a5f917cc22189c673f4d01661427b3a', aliasLegadoP11B: '2ESO-D28:p3', ordenOriginal: 3 }),
  ]),
  "2ESO-D29": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D29:s-8d598fc5f140', firmaContenido: 'fp-8d598fc5f1403705094b90bf13283809', aliasLegadoP11B: '2ESO-D29:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D29:s-e94df0bc7b5c', firmaContenido: 'fp-e94df0bc7b5c8d88f0b7eabe91921a2c', aliasLegadoP11B: '2ESO-D29:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D30": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D30:s-2bc396fb5f37', firmaContenido: 'fp-2bc396fb5f37f9df1ac44be128313303', aliasLegadoP11B: '2ESO-D30:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D30:s-506e8baead83', firmaContenido: 'fp-506e8baead83ea703cef22502a3cf22c', aliasLegadoP11B: '2ESO-D30:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D31": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D31:s-01ba5fc54fae', firmaContenido: 'fp-01ba5fc54fae4085a901ffe732475fc9', aliasLegadoP11B: '2ESO-D31:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D31:s-5fb3269fb672', firmaContenido: 'fp-5fb3269fb672cb6bcb14cff11b1baccf', aliasLegadoP11B: '2ESO-D31:p2', ordenOriginal: 2 }),
  ]),
  "2ESO-D32": Object.freeze([
    Object.freeze({ pasoId: 'op:2ESO-D32:s-120e3973a505', firmaContenido: 'fp-120e3973a5055b5ff7cfee7dac69876b', aliasLegadoP11B: '2ESO-D32:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:2ESO-D32:s-f9d3994cd385', firmaContenido: 'fp-f9d3994cd38536806486fb4adc60a7dc', aliasLegadoP11B: '2ESO-D32:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:2ESO-D32:s-c5464f84396d', firmaContenido: 'fp-c5464f84396d92b2b243c622d7a8aaae', aliasLegadoP11B: '2ESO-D32:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D01:s-ebd45ae03366', firmaContenido: 'fp-ebd45ae033665d44b25d12c6a66d0900', aliasLegadoP11B: '3ESO-D01:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D01:s-c1b9b1d84ae1', firmaContenido: 'fp-c1b9b1d84ae1bdb4f8e27a72a07ac260', aliasLegadoP11B: '3ESO-D01:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D02:s-d42f5acfaa85', firmaContenido: 'fp-d42f5acfaa8542c36ba2905956c6b787', aliasLegadoP11B: '3ESO-D02:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D02:s-cb0e16b007c0', firmaContenido: 'fp-cb0e16b007c035246876e5f68fad69f8', aliasLegadoP11B: '3ESO-D02:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D03:s-7d5032bc8b78', firmaContenido: 'fp-7d5032bc8b786f141de4c2264a8d7dd0', aliasLegadoP11B: '3ESO-D03:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D03:s-3447b8e32c6f', firmaContenido: 'fp-3447b8e32c6f7d5f9c7ca0e12da69373', aliasLegadoP11B: '3ESO-D03:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D04:s-d53f31209592', firmaContenido: 'fp-d53f312095923c067dd5175aafb793e2', aliasLegadoP11B: '3ESO-D04:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D04:s-6650f54f4ca3', firmaContenido: 'fp-6650f54f4ca3a06bbaccecb905ac073f', aliasLegadoP11B: '3ESO-D04:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D05:s-52f6143a0f94', firmaContenido: 'fp-52f6143a0f949c00c184e914a69ab874', aliasLegadoP11B: '3ESO-D05:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D06:s-a7ec41bc888c', firmaContenido: 'fp-a7ec41bc888cbd76a6f92d7e00aba03a', aliasLegadoP11B: '3ESO-D06:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D06:s-38edf336d5ab', firmaContenido: 'fp-38edf336d5ab01526e68d740a231f5e6', aliasLegadoP11B: '3ESO-D06:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D07:s-f50ccba84312', firmaContenido: 'fp-f50ccba84312030618a2e97279605d8a', aliasLegadoP11B: '3ESO-D07:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D07:s-51f376fcbb8e', firmaContenido: 'fp-51f376fcbb8ea2d0a453622268c6bffc', aliasLegadoP11B: '3ESO-D07:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D08:s-a0abc3fd5144', firmaContenido: 'fp-a0abc3fd514438151ce8ca774d99d039', aliasLegadoP11B: '3ESO-D08:p1', ordenOriginal: 1 }),
  ]),
  "3ESO-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D09:s-19c358a757c9', firmaContenido: 'fp-19c358a757c9c8fb9ccd7b098d7d46cf', aliasLegadoP11B: '3ESO-D09:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D09:s-fad190f30fae', firmaContenido: 'fp-fad190f30faebe5788169f01fc880d13', aliasLegadoP11B: '3ESO-D09:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D10:s-3f018486225b', firmaContenido: 'fp-3f018486225be4fa3641109c352da75e', aliasLegadoP11B: '3ESO-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D10:s-0ff0c3bef8fa', firmaContenido: 'fp-0ff0c3bef8fa66729112924c94160db6', aliasLegadoP11B: '3ESO-D10:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D11:s-cac961740c66', firmaContenido: 'fp-cac961740c660038d23ec97243c5d87c', aliasLegadoP11B: '3ESO-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D11:s-a26bc3b6295e', firmaContenido: 'fp-a26bc3b6295eb7600a6179d012e33f74', aliasLegadoP11B: '3ESO-D11:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-D11:s-a34e629e3210', firmaContenido: 'fp-a34e629e321070e4874f77489aed8888', aliasLegadoP11B: '3ESO-D11:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D12:s-e13ec48dde34', firmaContenido: 'fp-e13ec48dde342e457a61193f4260ae51', aliasLegadoP11B: '3ESO-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D12:s-e34a35e101fc', firmaContenido: 'fp-e34a35e101fc883d7955752fcf75c9d9', aliasLegadoP11B: '3ESO-D12:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D13:s-7bbc65b13f0d', firmaContenido: 'fp-7bbc65b13f0dfe4da7119557f0686671', aliasLegadoP11B: '3ESO-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D13:s-09dc17032b4a', firmaContenido: 'fp-09dc17032b4a5fc7f0d253992a7bb473', aliasLegadoP11B: '3ESO-D13:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D14:s-9f7683ccc9f2', firmaContenido: 'fp-9f7683ccc9f2d93c1aee8fa211530eb0', aliasLegadoP11B: '3ESO-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D14:s-830d9eb38cdf', firmaContenido: 'fp-830d9eb38cdf18770d0b2d2195ece993', aliasLegadoP11B: '3ESO-D14:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D15:s-505f5e63aade', firmaContenido: 'fp-505f5e63aade5e0faf499a99fe23dffb', aliasLegadoP11B: '3ESO-D15:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D15:s-cbba5c90a0e6', firmaContenido: 'fp-cbba5c90a0e68a1eaf6b954ea631742a', aliasLegadoP11B: '3ESO-D15:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D16:s-b62fe737be47', firmaContenido: 'fp-b62fe737be477abb6f6823251dbc40bf', aliasLegadoP11B: '3ESO-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D16:s-f54e32e5d93c', firmaContenido: 'fp-f54e32e5d93c064d96e2c67f5f05dbd9', aliasLegadoP11B: '3ESO-D16:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-D16:s-652cd9dcb8e6', firmaContenido: 'fp-652cd9dcb8e675a6029a564e1a254102', aliasLegadoP11B: '3ESO-D16:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D17:s-ff6602c43c0b', firmaContenido: 'fp-ff6602c43c0bf1328c5c20eefa933d8e', aliasLegadoP11B: '3ESO-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D17:s-ca206dd5b3ec', firmaContenido: 'fp-ca206dd5b3ec110d32ec476f3d36ce61', aliasLegadoP11B: '3ESO-D17:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D18:s-8d3c0810cb11', firmaContenido: 'fp-8d3c0810cb11a104e301602e609e1bd0', aliasLegadoP11B: '3ESO-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D18:s-ce21a8ca3e7c', firmaContenido: 'fp-ce21a8ca3e7c3de60cd83c28df5ba03a', aliasLegadoP11B: '3ESO-D18:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-D18:s-c9dc961ef408', firmaContenido: 'fp-c9dc961ef408be44157d3cd09446f2c8', aliasLegadoP11B: '3ESO-D18:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D19:s-d286fedf66a1', firmaContenido: 'fp-d286fedf66a148837334cda5a168e107', aliasLegadoP11B: '3ESO-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D19:s-d5012dcaf620', firmaContenido: 'fp-d5012dcaf62095de1b0995902c99e50a', aliasLegadoP11B: '3ESO-D19:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D20:s-d2608c9128b0', firmaContenido: 'fp-d2608c9128b011f172a9cabb696b778d', aliasLegadoP11B: '3ESO-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D20:s-c08aef502416', firmaContenido: 'fp-c08aef502416763cd61df9f6b29f8a20', aliasLegadoP11B: '3ESO-D20:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-D20:s-9febf74a6add', firmaContenido: 'fp-9febf74a6addfe0a56b3c18c520b780e', aliasLegadoP11B: '3ESO-D20:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D21:s-1090573d615e', firmaContenido: 'fp-1090573d615e0aa972f659db35ce7d8d', aliasLegadoP11B: '3ESO-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D21:s-a7864c109362', firmaContenido: 'fp-a7864c109362a798b3f3986eb9f7662c', aliasLegadoP11B: '3ESO-D21:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D22:s-a81185592dc7', firmaContenido: 'fp-a81185592dc70b3100709983608e2a05', aliasLegadoP11B: '3ESO-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D22:s-55230a6c7a7c', firmaContenido: 'fp-55230a6c7a7c5d40165c3ac67e80e49c', aliasLegadoP11B: '3ESO-D22:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D23:s-813589425168', firmaContenido: 'fp-81358942516892de4db4e8843b53c602', aliasLegadoP11B: '3ESO-D23:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D23:s-fb42491e18a6', firmaContenido: 'fp-fb42491e18a63232f9977ee085062346', aliasLegadoP11B: '3ESO-D23:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D24:s-b054fde42dda', firmaContenido: 'fp-b054fde42dda5b96d916d8566fb5440a', aliasLegadoP11B: '3ESO-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D24:s-fa2357dd3b18', firmaContenido: 'fp-fa2357dd3b188acd2d92a737ba5d7fa9', aliasLegadoP11B: '3ESO-D24:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:3ESO-D24:s-9d24bda28f2b', firmaContenido: 'fp-9d24bda28f2b17f0164bd1209aa4327c', aliasLegadoP11B: '3ESO-D24:p3', ordenOriginal: 3 }),
  ]),
  "3ESO-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D25:s-be268082f0d5', firmaContenido: 'fp-be268082f0d5f42e607afb508f6bccda', aliasLegadoP11B: '3ESO-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D25:s-ce70d7ed09d7', firmaContenido: 'fp-ce70d7ed09d73eb50d58f4e7f61c8d51', aliasLegadoP11B: '3ESO-D25:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D26:s-0be7cf9cc524', firmaContenido: 'fp-0be7cf9cc52477261426826613fc1962', aliasLegadoP11B: '3ESO-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D26:s-ba45b0f44dbe', firmaContenido: 'fp-ba45b0f44dbe824eeb55600a95f2e052', aliasLegadoP11B: '3ESO-D26:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D27:s-9017babb95b0', firmaContenido: 'fp-9017babb95b073b79379855df2e650d3', aliasLegadoP11B: '3ESO-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D27:s-63d49df89872', firmaContenido: 'fp-63d49df8987250a482dfdf2633220c28', aliasLegadoP11B: '3ESO-D27:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D28": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D28:s-c91c51084718', firmaContenido: 'fp-c91c51084718248af1ef815a666c5fe6', aliasLegadoP11B: '3ESO-D28:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D28:s-7af404ef6bba', firmaContenido: 'fp-7af404ef6bbafd33f72865b521343757', aliasLegadoP11B: '3ESO-D28:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D29": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D29:s-848f95121f22', firmaContenido: 'fp-848f95121f22c3f89bdcc6bc6ba3a5d4', aliasLegadoP11B: '3ESO-D29:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D29:s-227e7d0191e7', firmaContenido: 'fp-227e7d0191e7dbb1729504232a4ccd0d', aliasLegadoP11B: '3ESO-D29:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D30": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D30:s-0a9b19f7278a', firmaContenido: 'fp-0a9b19f7278a32e33a4c27a12d142877', aliasLegadoP11B: '3ESO-D30:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D30:s-99fbc36759aa', firmaContenido: 'fp-99fbc36759aaedebaf0e0f098e131b7f', aliasLegadoP11B: '3ESO-D30:p2', ordenOriginal: 2 }),
  ]),
  "3ESO-D31": Object.freeze([
    Object.freeze({ pasoId: 'op:3ESO-D31:s-c84939556012', firmaContenido: 'fp-c8493955601210c5caec41bf2371ca79', aliasLegadoP11B: '3ESO-D31:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:3ESO-D31:s-ef470ad57fa2', firmaContenido: 'fp-ef470ad57fa2b6554beab5af300a3799', aliasLegadoP11B: '3ESO-D31:p2', ordenOriginal: 2 }),
  ]),
  "4A-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D01:s-00429573587f', firmaContenido: 'fp-00429573587f7ba7a4b24b71c621c033', aliasLegadoP11B: '4A-D01:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D01:s-6d55c6eb9e45', firmaContenido: 'fp-6d55c6eb9e45a48713ca2f8578218ceb', aliasLegadoP11B: '4A-D01:p2', ordenOriginal: 2 }),
  ]),
  "4A-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D02:s-ec0f7d45ceba', firmaContenido: 'fp-ec0f7d45cebac0e985f42563d24b95ad', aliasLegadoP11B: '4A-D02:p1', ordenOriginal: 1 }),
  ]),
  "4A-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D03:s-45571c71bc32', firmaContenido: 'fp-45571c71bc326fb9ae10d4634aff142d', aliasLegadoP11B: '4A-D03:p1', ordenOriginal: 1 }),
  ]),
  "4A-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D04:s-d31892cbedc5', firmaContenido: 'fp-d31892cbedc54077668a6ea933ed3dc3', aliasLegadoP11B: '4A-D04:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D04:s-10c4f0a77148', firmaContenido: 'fp-10c4f0a77148fae3f5130e41417bfe47', aliasLegadoP11B: '4A-D04:p2', ordenOriginal: 2 }),
  ]),
  "4A-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D05:s-2e5c26e821f4', firmaContenido: 'fp-2e5c26e821f4d6289941a6e620a6202c', aliasLegadoP11B: '4A-D05:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D05:s-e576cdc501db', firmaContenido: 'fp-e576cdc501db13491bed608b221675ed', aliasLegadoP11B: '4A-D05:p2', ordenOriginal: 2 }),
  ]),
  "4A-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D06:s-342eb5c3f497', firmaContenido: 'fp-342eb5c3f4978ebf26bf1eed691cdda3', aliasLegadoP11B: '4A-D06:p1', ordenOriginal: 1 }),
  ]),
  "4A-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D07:s-77c50a7375e9', firmaContenido: 'fp-77c50a7375e9096f5f6ae6f1198272bb', aliasLegadoP11B: '4A-D07:p1', ordenOriginal: 1 }),
  ]),
  "4A-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D08:s-d546fdfe8289', firmaContenido: 'fp-d546fdfe82899992781f553c20c77446', aliasLegadoP11B: '4A-D08:p1', ordenOriginal: 1 }),
  ]),
  "4A-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D09:s-3f7cc9fe485f', firmaContenido: 'fp-3f7cc9fe485f8b52ddd4180c0478eaa6', aliasLegadoP11B: '4A-D09:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D09:s-d36c82e3ab95', firmaContenido: 'fp-d36c82e3ab9544b79f95f4499c1a3033', aliasLegadoP11B: '4A-D09:p2', ordenOriginal: 2 }),
  ]),
  "4A-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D10:s-bfcf573a6ec9', firmaContenido: 'fp-bfcf573a6ec929785d5428849f019044', aliasLegadoP11B: '4A-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D10:s-c7706b788cb7', firmaContenido: 'fp-c7706b788cb7640428df2de6c209faf8', aliasLegadoP11B: '4A-D10:p2', ordenOriginal: 2 }),
  ]),
  "4A-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D11:s-0a7674f1d235', firmaContenido: 'fp-0a7674f1d23530651844bbb7b03c9701', aliasLegadoP11B: '4A-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D11:s-c189b9e0a6b4', firmaContenido: 'fp-c189b9e0a6b4279e6f446d4ab508d9da', aliasLegadoP11B: '4A-D11:p2', ordenOriginal: 2 }),
  ]),
  "4A-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D12:s-222d6bfd7464', firmaContenido: 'fp-222d6bfd7464d8519c243abba85116c5', aliasLegadoP11B: '4A-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D12:s-a1c0d85f55d7', firmaContenido: 'fp-a1c0d85f55d70433fb0843d95104c4c7', aliasLegadoP11B: '4A-D12:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4A-D12:s-c980d01a6b5e', firmaContenido: 'fp-c980d01a6b5e78f26f185c24f617673e', aliasLegadoP11B: '4A-D12:p3', ordenOriginal: 3 }),
  ]),
  "4A-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D13:s-162c9db87824', firmaContenido: 'fp-162c9db878248db08b21e1b6058b01ec', aliasLegadoP11B: '4A-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D13:s-4cdb01b020df', firmaContenido: 'fp-4cdb01b020df028c714a7c5a0c232110', aliasLegadoP11B: '4A-D13:p2', ordenOriginal: 2 }),
  ]),
  "4A-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D14:s-67e4df6cb0af', firmaContenido: 'fp-67e4df6cb0afe5b655d7d9a2c5f0262a', aliasLegadoP11B: '4A-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D14:s-2ac1f743de32', firmaContenido: 'fp-2ac1f743de32e96f2f1d4fe9d740ab23', aliasLegadoP11B: '4A-D14:p2', ordenOriginal: 2 }),
  ]),
  "4A-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D15:s-deb747cf1838', firmaContenido: 'fp-deb747cf1838b1938cfe2bd56116c817', aliasLegadoP11B: '4A-D15:p1', ordenOriginal: 1 }),
  ]),
  "4A-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D16:s-d3016d1ef5a3', firmaContenido: 'fp-d3016d1ef5a3826694de3e983a949cd2', aliasLegadoP11B: '4A-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D16:s-e017e37a0fe6', firmaContenido: 'fp-e017e37a0fe668ee63509698c8889c1a', aliasLegadoP11B: '4A-D16:p2', ordenOriginal: 2 }),
  ]),
  "4A-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D17:s-2ece1a64788b', firmaContenido: 'fp-2ece1a64788bc402acc6237ea811a2d6', aliasLegadoP11B: '4A-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D17:s-d3afabdfa263', firmaContenido: 'fp-d3afabdfa2636e838aa0cdcd354b3ac7', aliasLegadoP11B: '4A-D17:p2', ordenOriginal: 2 }),
  ]),
  "4A-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D18:s-b6faeb1acb3a', firmaContenido: 'fp-b6faeb1acb3ab59281420044568793c6', aliasLegadoP11B: '4A-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D18:s-b0f7bb3f1198', firmaContenido: 'fp-b0f7bb3f11989d53019fda255c9046d7', aliasLegadoP11B: '4A-D18:p2', ordenOriginal: 2 }),
  ]),
  "4A-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D19:s-57b40aae904e', firmaContenido: 'fp-57b40aae904e14fe11136c5c127ce72a', aliasLegadoP11B: '4A-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D19:s-ecf2fa006a9d', firmaContenido: 'fp-ecf2fa006a9dbfb2ad7718b64dcfef5e', aliasLegadoP11B: '4A-D19:p2', ordenOriginal: 2 }),
  ]),
  "4A-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D20:s-d7e9c0cd63ef', firmaContenido: 'fp-d7e9c0cd63efd3d5ffac36b78f093791', aliasLegadoP11B: '4A-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D20:s-7fba22401a53', firmaContenido: 'fp-7fba22401a5368427f21397a9bbf30fe', aliasLegadoP11B: '4A-D20:p2', ordenOriginal: 2 }),
  ]),
  "4A-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D21:s-4a23cf68ebaf', firmaContenido: 'fp-4a23cf68ebaf8a60841838aa02a18b3c', aliasLegadoP11B: '4A-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D21:s-938d7d51e8cf', firmaContenido: 'fp-938d7d51e8cfa23172970fdb8c5ae73d', aliasLegadoP11B: '4A-D21:p2', ordenOriginal: 2 }),
  ]),
  "4A-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D22:s-4afc4192fd95', firmaContenido: 'fp-4afc4192fd9566468f0c73789da1ff52', aliasLegadoP11B: '4A-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D22:s-82ffa6dceb23', firmaContenido: 'fp-82ffa6dceb232a04720d3eda1bced398', aliasLegadoP11B: '4A-D22:p2', ordenOriginal: 2 }),
  ]),
  "4A-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D23:s-8697c54c22b3', firmaContenido: 'fp-8697c54c22b37048d5cebc1e80e0b2e4', aliasLegadoP11B: '4A-D23:p1', ordenOriginal: 1 }),
  ]),
  "4A-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D24:s-dca4326baad7', firmaContenido: 'fp-dca4326baad74b7f0420cf0565995d43', aliasLegadoP11B: '4A-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D24:s-644556a2ebef', firmaContenido: 'fp-644556a2ebefc17cabc73d44674a4ad0', aliasLegadoP11B: '4A-D24:p2', ordenOriginal: 2 }),
  ]),
  "4A-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D25:s-3c11c49d77a0', firmaContenido: 'fp-3c11c49d77a01a4905fc4e737700b75d', aliasLegadoP11B: '4A-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D25:s-c01722cd0e48', firmaContenido: 'fp-c01722cd0e4877b9faaf76cbb857ab8d', aliasLegadoP11B: '4A-D25:p2', ordenOriginal: 2 }),
  ]),
  "4A-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D26:s-663af5d8b6da', firmaContenido: 'fp-663af5d8b6da78d093e8ef360e24da94', aliasLegadoP11B: '4A-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D26:s-cc892db0977e', firmaContenido: 'fp-cc892db0977e1a506b215592b9910ab4', aliasLegadoP11B: '4A-D26:p2', ordenOriginal: 2 }),
  ]),
  "4A-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D27:s-98f7714267ed', firmaContenido: 'fp-98f7714267ed405c671359806b7f88a0', aliasLegadoP11B: '4A-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D27:s-4d4923966539', firmaContenido: 'fp-4d49239665396530d9e30e34d7c0be84', aliasLegadoP11B: '4A-D27:p2', ordenOriginal: 2 }),
  ]),
  "4A-D28": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D28:s-55d763ee92cb', firmaContenido: 'fp-55d763ee92cbb6bea7e13e88e1a61882', aliasLegadoP11B: '4A-D28:p1', ordenOriginal: 1 }),
  ]),
  "4A-D29": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D29:s-78319787845d', firmaContenido: 'fp-78319787845d7dfbffd82a89e25732df', aliasLegadoP11B: '4A-D29:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D29:s-37a9be1da5a1', firmaContenido: 'fp-37a9be1da5a1b4313bbda69bd6b52aed', aliasLegadoP11B: '4A-D29:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4A-D29:s-2043a9a711bb', firmaContenido: 'fp-2043a9a711bb1c4356f2389d79de2817', aliasLegadoP11B: '4A-D29:p3', ordenOriginal: 3 }),
  ]),
  "4A-D30": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D30:s-fccb61c8dd49', firmaContenido: 'fp-fccb61c8dd498f1a37e59e527eac6fbe', aliasLegadoP11B: '4A-D30:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D30:s-a3e4a48c7e29', firmaContenido: 'fp-a3e4a48c7e29b58e2f9eb1befda063d2', aliasLegadoP11B: '4A-D30:p2', ordenOriginal: 2 }),
  ]),
  "4A-D31": Object.freeze([
    Object.freeze({ pasoId: 'op:4A-D31:s-b0b0ea367d0b', firmaContenido: 'fp-b0b0ea367d0b794aee224278269a672e', aliasLegadoP11B: '4A-D31:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4A-D31:s-9ad4be8e4101', firmaContenido: 'fp-9ad4be8e41011a02d31a53d0354d8016', aliasLegadoP11B: '4A-D31:p2', ordenOriginal: 2 }),
  ]),
  "4B-D01": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D01:s-a84c1ddea428', firmaContenido: 'fp-a84c1ddea428a4665815fab0a91f9522', aliasLegadoP11B: '4B-D01:p1', ordenOriginal: 1 }),
  ]),
  "4B-D02": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D02:s-a8e74511e00f', firmaContenido: 'fp-a8e74511e00f511d217eed178ab191c1', aliasLegadoP11B: '4B-D02:p1', ordenOriginal: 1 }),
  ]),
  "4B-D03": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D03:s-e99e41409fc0', firmaContenido: 'fp-e99e41409fc01cb8e994eb4e26e83b1c', aliasLegadoP11B: '4B-D03:p1', ordenOriginal: 1 }),
  ]),
  "4B-D04": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D04:s-f901f79fc8d3', firmaContenido: 'fp-f901f79fc8d3b66364e3dd09138d0d87', aliasLegadoP11B: '4B-D04:p1', ordenOriginal: 1 }),
  ]),
  "4B-D05": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D05:s-7cc3819d4f0b', firmaContenido: 'fp-7cc3819d4f0b42450de02837ab451be1', aliasLegadoP11B: '4B-D05:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D05:s-ee6ae89ef514', firmaContenido: 'fp-ee6ae89ef5143776908d04b886b2757a', aliasLegadoP11B: '4B-D05:p2', ordenOriginal: 2 }),
  ]),
  "4B-D06": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D06:s-4d34c9af91ca', firmaContenido: 'fp-4d34c9af91caf9e306fc09ed763e8c3f', aliasLegadoP11B: '4B-D06:p1', ordenOriginal: 1 }),
  ]),
  "4B-D07": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D07:s-ff5bfff9ed08', firmaContenido: 'fp-ff5bfff9ed0872d5a87b8c0fd2d45681', aliasLegadoP11B: '4B-D07:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D07:s-c6202fd91075', firmaContenido: 'fp-c6202fd9107506ad386f9087da8c3c11', aliasLegadoP11B: '4B-D07:p2', ordenOriginal: 2 }),
  ]),
  "4B-D08": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D08:s-df543d80d242', firmaContenido: 'fp-df543d80d2423908984cb29a32244594', aliasLegadoP11B: '4B-D08:p1', ordenOriginal: 1 }),
  ]),
  "4B-D09": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D09:s-e4a15eb5dd55', firmaContenido: 'fp-e4a15eb5dd55a4e12e6842d3cb57d1f5', aliasLegadoP11B: '4B-D09:p1', ordenOriginal: 1 }),
  ]),
  "4B-D10": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D10:s-124a763ff35b', firmaContenido: 'fp-124a763ff35b59a3ac5b15813c06f647', aliasLegadoP11B: '4B-D10:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D10:s-80b26c7e0806', firmaContenido: 'fp-80b26c7e080665daac61b93c3ed02ed6', aliasLegadoP11B: '4B-D10:p2', ordenOriginal: 2 }),
  ]),
  "4B-D11": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D11:s-bf6d849b7294', firmaContenido: 'fp-bf6d849b7294792fcb65797569b7413b', aliasLegadoP11B: '4B-D11:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D11:s-2e21ce0afd19', firmaContenido: 'fp-2e21ce0afd192022dcabc3bc98b14a06', aliasLegadoP11B: '4B-D11:p2', ordenOriginal: 2 }),
  ]),
  "4B-D12": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D12:s-fd19efcd0398', firmaContenido: 'fp-fd19efcd039815e9369ef4b335b550f5', aliasLegadoP11B: '4B-D12:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D12:s-114d7be055ac', firmaContenido: 'fp-114d7be055ac4b760515e9c63db9433a', aliasLegadoP11B: '4B-D12:p2', ordenOriginal: 2 }),
  ]),
  "4B-D13": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D13:s-67815be90fcf', firmaContenido: 'fp-67815be90fcf8ad9f5a027330b21683d', aliasLegadoP11B: '4B-D13:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D13:s-982a463df06a', firmaContenido: 'fp-982a463df06a4ac9d210f9a34523f9c5', aliasLegadoP11B: '4B-D13:p2', ordenOriginal: 2 }),
  ]),
  "4B-D14": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D14:s-becd51858903', firmaContenido: 'fp-becd51858903432528c5e3df83604b69', aliasLegadoP11B: '4B-D14:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D14:s-b256582890b4', firmaContenido: 'fp-b256582890b46e1e205b211a6a61f72a', aliasLegadoP11B: '4B-D14:p2', ordenOriginal: 2 }),
  ]),
  "4B-D15": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D15:s-6afd13dcd97e', firmaContenido: 'fp-6afd13dcd97e73385baab722a50e0b6c', aliasLegadoP11B: '4B-D15:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D15:s-f276de6841ef', firmaContenido: 'fp-f276de6841efc960ea74e01ef6a49e9c', aliasLegadoP11B: '4B-D15:p2', ordenOriginal: 2 }),
  ]),
  "4B-D16": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D16:s-dae83e093472', firmaContenido: 'fp-dae83e09347274f1b51b45ab4f08a3c5', aliasLegadoP11B: '4B-D16:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D16:s-84280d802a69', firmaContenido: 'fp-84280d802a6984028793ea52086c5dd6', aliasLegadoP11B: '4B-D16:p2', ordenOriginal: 2 }),
  ]),
  "4B-D17": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D17:s-40c263b880ee', firmaContenido: 'fp-40c263b880eefbd2b343548a41cd377e', aliasLegadoP11B: '4B-D17:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D17:s-452e1b42f27e', firmaContenido: 'fp-452e1b42f27eb2321108be2c1cae512e', aliasLegadoP11B: '4B-D17:p2', ordenOriginal: 2 }),
  ]),
  "4B-D18": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D18:s-472c5223bcc3', firmaContenido: 'fp-472c5223bcc3ad27a930880179c33ae3', aliasLegadoP11B: '4B-D18:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D18:s-9638ef5f8ccf', firmaContenido: 'fp-9638ef5f8ccf9ecbb2cb6815ae8dd17f', aliasLegadoP11B: '4B-D18:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-D18:s-f9fce2fbabb8', firmaContenido: 'fp-f9fce2fbabb8f32f183cb1953157bd9b', aliasLegadoP11B: '4B-D18:p3', ordenOriginal: 3 }),
  ]),
  "4B-D19": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D19:s-f547ac3ba315', firmaContenido: 'fp-f547ac3ba3155067646c55b95f6c0913', aliasLegadoP11B: '4B-D19:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D19:s-f812dc72bd2c', firmaContenido: 'fp-f812dc72bd2c9312b8fa7128dd546a0e', aliasLegadoP11B: '4B-D19:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-D19:s-7357de9cc078', firmaContenido: 'fp-7357de9cc0789a36a591b8c6df53c9d2', aliasLegadoP11B: '4B-D19:p3', ordenOriginal: 3 }),
  ]),
  "4B-D20": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D20:s-639f1ade2898', firmaContenido: 'fp-639f1ade28980df8022592805c088d2c', aliasLegadoP11B: '4B-D20:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D20:s-80c1140ed824', firmaContenido: 'fp-80c1140ed824a470a6e765c45443862c', aliasLegadoP11B: '4B-D20:p2', ordenOriginal: 2 }),
  ]),
  "4B-D21": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D21:s-24550a2101b3', firmaContenido: 'fp-24550a2101b3aaf9f32b75db71f7b85d', aliasLegadoP11B: '4B-D21:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D21:s-06a659b328e7', firmaContenido: 'fp-06a659b328e7a0e74611e3bd723966d3', aliasLegadoP11B: '4B-D21:p2', ordenOriginal: 2 }),
  ]),
  "4B-D22": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D22:s-8f195be6be4f', firmaContenido: 'fp-8f195be6be4fabd23ae1d46c9389931e', aliasLegadoP11B: '4B-D22:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D22:s-73635346f58e', firmaContenido: 'fp-73635346f58e243e69a2d0dc57ca705a', aliasLegadoP11B: '4B-D22:p2', ordenOriginal: 2 }),
  ]),
  "4B-D23": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D23:s-3613752303e4', firmaContenido: 'fp-3613752303e465a755c051f1d8fb172b', aliasLegadoP11B: '4B-D23:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D23:s-499825f622bc', firmaContenido: 'fp-499825f622bcbafaf8613c402e5d2a2e', aliasLegadoP11B: '4B-D23:p2', ordenOriginal: 2 }),
  ]),
  "4B-D24": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D24:s-a48ee68c55b9', firmaContenido: 'fp-a48ee68c55b984121e5501b200e0877e', aliasLegadoP11B: '4B-D24:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D24:s-7149bd1ae871', firmaContenido: 'fp-7149bd1ae8716f74bd10633cafc36270', aliasLegadoP11B: '4B-D24:p2', ordenOriginal: 2 }),
  ]),
  "4B-D25": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D25:s-6cd6eaeb56a6', firmaContenido: 'fp-6cd6eaeb56a6c85ffc8ab3bd511e7103', aliasLegadoP11B: '4B-D25:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D25:s-57652740c88c', firmaContenido: 'fp-57652740c88c30ba8a8e703e680cc2f6', aliasLegadoP11B: '4B-D25:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-D25:s-287b9df3477f', firmaContenido: 'fp-287b9df3477f969f3737f65904eec3b3', aliasLegadoP11B: '4B-D25:p3', ordenOriginal: 3 }),
  ]),
  "4B-D26": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D26:s-61d980045ada', firmaContenido: 'fp-61d980045ada45789a71ad7e91e74f54', aliasLegadoP11B: '4B-D26:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D26:s-f7f180bbb234', firmaContenido: 'fp-f7f180bbb2342947db2b1401c4e5c2e3', aliasLegadoP11B: '4B-D26:p2', ordenOriginal: 2 }),
  ]),
  "4B-D27": Object.freeze([
    Object.freeze({ pasoId: 'op:4B-D27:s-723b59a87755', firmaContenido: 'fp-723b59a877551cc2c130b3a287ce7b8e', aliasLegadoP11B: '4B-D27:p1', ordenOriginal: 1 }),
    Object.freeze({ pasoId: 'op:4B-D27:s-604c10377c63', firmaContenido: 'fp-604c10377c63de0b7d5f50f9b9bef62f', aliasLegadoP11B: '4B-D27:p2', ordenOriginal: 2 }),
    Object.freeze({ pasoId: 'op:4B-D27:s-a5f6cf81496c', firmaContenido: 'fp-a5f6cf81496cbf552022c717e5457a91', aliasLegadoP11B: '4B-D27:p3', ordenOriginal: 3 }),
  ]),
});

export const FIRMAS_ORIGINALES_POR_EJERCICIO: Readonly<Record<string, string>> = Object.freeze({
  "P6-001": 'fe-9946c135e9a262815712e7831d2d350d',
  "P6-002": 'fe-ac0c22283cb0d1daa3ef28c6ba46d43e',
  "P6-003": 'fe-625dd471e4a5e8d52dedf9ef2f245c79',
  "P6-004": 'fe-1dea055abcb3c9f0d3e92998634aa29c',
  "P6-005": 'fe-ce41a3e26d9299c8c17ff110f4bd7c6c',
  "P6-006": 'fe-8fb698e7b25375eb0a624fe198a36e5f',
  "P6-007": 'fe-bd72ca846ddef3e2c9d74aae12d3c0c6',
  "P6-008": 'fe-c6ebc378e345e9ce5d81f99e6b60af72',
  "P6-009": 'fe-4ba77e4eb98f1878a48dea2c29c8b7e4',
  "P6-010": 'fe-e100661d0bb2c8d9cdd0241b4e4a905d',
  "P6-011": 'fe-363b2a13a18ee8efee4326dde981b583',
  "P6-012": 'fe-9702887649e8738026b670f41f851e5c',
  "P6-013": 'fe-9207c02769a74cebb1eb49ed1bdde927',
  "P6-014": 'fe-c9899380ffd1847edd050eb23af8b5ea',
  "P6-015": 'fe-09b09c92577f8a0c64d1e440f96ed758',
  "P6-016": 'fe-7b3f32979b978cf3e599243192bcacdf',
  "P6-017": 'fe-f58cbbb35a50b7df051da9457ab0dfb3',
  "P6-018": 'fe-19765151e55b9a354f221827975d6f01',
  "P6-019": 'fe-b19b5e38efbfc3e6dc6cbce2e5fd021a',
  "P6-020": 'fe-7cd6e394a3d38ae693bce19232c2e7da',
  "P6-021": 'fe-084c3caa058de190134ee8a496ca9e54',
  "P6-022": 'fe-c3bcaae6c972d03855fce6b4d472d144',
  "P6-023": 'fe-b8cc0c8d50390f517abf9b13a39c5735',
  "P6-024": 'fe-6583153cecf6c55e4a7b382ec023074a',
  "P6-025": 'fe-4d590092e7d411d45666ccf007ccb690',
  "P6-026": 'fe-c039c4875f156f734c577ba1a9fe9a5f',
  "P6-027": 'fe-3efdbf1a55baa82c27bf6718dba43e68',
  "P6-028": 'fe-293d58efed7685232ab09211687a6fc7',
  "P6-029": 'fe-375bcc37e3786eebffbe16f52897c0b7',
  "P6-030": 'fe-802d1b95fd8eaa25eed4b75fab069b01',
  "P6-031": 'fe-0a8c52bdf3f642f51e07dc173c005259',
  "P6-032": 'fe-11f3cd88d7fa734205fac1debde9c6be',
  "P6-033": 'fe-98eeee3f6cd0ec7b68241f15f0a2b1af',
  "P6-034": 'fe-545cf9289f13a296d94f294e0eacc7da',
  "P6-035": 'fe-a4990859eb9eda851ea38307622d7331',
  "P6-036": 'fe-814a4b2ce4dea43aca1d9656d5104bd6',
  "P6-037": 'fe-c6a24e6e1e3a35ec27c5c410a53d8400',
  "P6-038": 'fe-3a69086c757b9d66ea1c2e1a1c3f683a',
  "P6-039": 'fe-625203ca092aad306f9d259c980b04c4',
  "P6-040": 'fe-2ffcedf3ff988f2fddd5db1d327a1ed3',
  "1ESO-001": 'fe-e01045fd43ea07cd0c5ff9c719a12309',
  "1ESO-002": 'fe-dd7937cf944c733b881a894d265efd2f',
  "1ESO-003": 'fe-e8ff9fd44c4e45ea024bed7a3941232e',
  "1ESO-004": 'fe-f2df2476b16b8810703b9c98466c7a9c',
  "1ESO-005": 'fe-dd3b1dd5f5a436a576ba741fe2a7d1e1',
  "1ESO-006": 'fe-10ccc1a464ad0bfe8124c502d1f255ba',
  "1ESO-007": 'fe-c42c65d7d94954eb411bf1e9894bc17f',
  "1ESO-008": 'fe-6345274d061ef419be66713b01a49bc5',
  "1ESO-009": 'fe-05f075f1225a87c18f8678aba73852dd',
  "1ESO-010": 'fe-f5e6bfe60ce4c7489ebea2b8abf117c4',
  "1ESO-011": 'fe-521870c9386d074dc5de006f0a3cd629',
  "1ESO-012": 'fe-4efbb5be805db8d433ef15c4b70225d8',
  "1ESO-013": 'fe-f7f64054e74d5fbef8a3446218b68982',
  "1ESO-014": 'fe-1a90b5e3b7f0af7f3c492ddd75d31af3',
  "1ESO-015": 'fe-d3c55835b8ef71b93ce6580b696f9205',
  "1ESO-016": 'fe-3ca6f14c4d519ed22b6124b6de94f9c6',
  "1ESO-017": 'fe-1bffe13b3ae5d557e724940d12fb125b',
  "1ESO-018": 'fe-cccac704e5efaefe0460e2266f8f4ab2',
  "1ESO-019": 'fe-81234c0eaae223fc3fe8e8a8a942ca38',
  "1ESO-020": 'fe-481d1c7e7c3262f47be9b3a0f3138400',
  "1ESO-021": 'fe-b9556c6e9d276fd027b118f8e3cbf684',
  "1ESO-022": 'fe-7cb28fb4913304922aa5f522a842c7de',
  "1ESO-023": 'fe-9fd5ea9bed584f4fb9a631590236bddb',
  "1ESO-024": 'fe-8c92c008c71e44d245448bfe7f3e76ce',
  "1ESO-025": 'fe-56f387ba58466894e3f21dbc45237178',
  "1ESO-026": 'fe-61b19f45c9f7a205e39ce47f0a73db61',
  "1ESO-027": 'fe-bb4d2fe0b7d658869099a42e829fa6ea',
  "1ESO-028": 'fe-1e791f3b4887a0a73d7266dd9a5295e3',
  "1ESO-029": 'fe-92bdcececdbfb56c2b2ec0645ffa2728',
  "1ESO-030": 'fe-f312d7572a5ee92b615d14d92a82982f',
  "1ESO-031": 'fe-4e6144e728d8299b7e19bd4de782e5a7',
  "1ESO-032": 'fe-b435bd968a042b144bc6b4e074ead6c8',
  "1ESO-033": 'fe-59ff030dd4d0de4daf8b119789db2629',
  "1ESO-034": 'fe-ce16889bcadd20bfa88f2c694cc2c143',
  "1ESO-035": 'fe-04859f6d0714b3099f9ad85b970a53ad',
  "1ESO-036": 'fe-780a3ef7e9c797ab17474995b0a9e0c7',
  "1ESO-037": 'fe-4029ed9b84fc4a4f46ebb2011967d623',
  "1ESO-038": 'fe-0b0252a267eb59105622e3b8f27be104',
  "1ESO-039": 'fe-478a5d1916215b35f605596f3081f1b9',
  "1ESO-040": 'fe-78842f502266b102b2abf9b64bb098ae',
  "1ESO-041": 'fe-2babcc31a2fe071dbd3e6657bcd4c691',
  "1ESO-042": 'fe-244c71e800b0f9563ff2625e2b43e76a',
  "1ESO-043": 'fe-47656242e87bd87c334d37b021e2e550',
  "1ESO-044": 'fe-7f2563b2dbb2067ccfb41b08b0bf9370',
  "1ESO-045": 'fe-13b657ee3660b37cedad74986dd347e0',
  "1ESO-046": 'fe-d2536a021ab941bc5c3cd04089721258',
  "1ESO-047": 'fe-4dcdd4d598fabe1989661e3b121fddc5',
  "1ESO-048": 'fe-1c693d88997333ca1145a74ec74decde',
  "1ESO-049": 'fe-ec049f991e17d37113d85b0bb4347535',
  "1ESO-050": 'fe-447802e2f5c33178c2553c949cde6124',
  "1ESO-051": 'fe-d8fd1199478dfb15c5f15b4fbe634379',
  "1ESO-052": 'fe-d8db620c2961889e3ae0e4bebbfa0342',
  "1ESO-053": 'fe-895aed4f4cb0df2376b8f485c1c25a4f',
  "1ESO-054": 'fe-8f0b10b6a83eba5006a8e04c431ba8e4',
  "1ESO-055": 'fe-752c37864cc4eacca3c80ba8743992c0',
  "1ESO-056": 'fe-84a6fe03bc3a42dff05235f5dab24083',
  "1ESO-057": 'fe-19d6bd7397458b37c6cea709a958cf3b',
  "1ESO-058": 'fe-38002005190da9a940fe2a5b2fb6ea45',
  "1ESO-059": 'fe-c8cdce2c12be6a42a2bacfb6d338f52e',
  "1ESO-060": 'fe-aaca73348641bdbe8a011e76393baf52',
  "1ESO-061": 'fe-4455cbb882fdc98e7fb2995655655f3a',
  "1ESO-062": 'fe-ef1841f843204372540ee43ad4210af6',
  "1ESO-063": 'fe-33c7cb8e3e4d2cd0f78b90a4eacabe9c',
  "1ESO-064": 'fe-80fca1295125addd6178a1776c499351',
  "1ESO-065": 'fe-d1d556e63bfb0f2819d80890d5a3958c',
  "1ESO-066": 'fe-307b2272f623c3fc8f301be8c9591700',
  "1ESO-067": 'fe-383e6c0f9eec5953b2e1b2ed0cb022df',
  "1ESO-068": 'fe-6fe9ec2874c39066efff391eb6575f0a',
  "1ESO-069": 'fe-0f33d21e9dff65940f90afc89442c920',
  "1ESO-070": 'fe-5ce66bd4c776025efd648dce9312f9e2',
  "1ESO-071": 'fe-d91d930ad41230d08fed8fc02370cb0c',
  "1ESO-072": 'fe-1a332b9da821b5d1d9ea946363266365',
  "1ESO-073": 'fe-60f64f01e36a4ee1640f372b3ff3bc45',
  "1ESO-074": 'fe-0b53f679f597a59da06f538fe5207549',
  "1ESO-075": 'fe-790eca1d8433c2bd574c240ffdcac771',
  "1ESO-076": 'fe-b6a4f12828f7761e8555c966d018028a',
  "1ESO-077": 'fe-b0ad0b00236d700a7deafc9639f6673e',
  "1ESO-078": 'fe-4e716221cda88c256796dd9ffa0fceb9',
  "1ESO-079": 'fe-12f6bd4e13b37098381bba103b7bcac4',
  "1ESO-080": 'fe-2d58806fb9ca42232596c325fee0240f',
  "1ESO-081": 'fe-2b681cb6f41c3c3c3b9cf75005086f90',
  "1ESO-082": 'fe-e68e1ddeaf818338eee16fd0f230f9d4',
  "1ESO-083": 'fe-d71c9f86c344ca107b84770c69d5d0dc',
  "1ESO-084": 'fe-db4d58803f6195da196ce16e0559eeee',
  "1ESO-085": 'fe-51d348644611d40658b5c0564f9388a2',
  "1ESO-086": 'fe-6ce49283fa99bbe7c29afad906d555ab',
  "1ESO-087": 'fe-e285e0205b6bff8af589b5c6006bce0e',
  "1ESO-088": 'fe-9bc47cc376139a8f9b6f52c56a6f0ceb',
  "1ESO-089": 'fe-1eaef3fb7fe0ad8757a078d54e1a5583',
  "1ESO-090": 'fe-0b4dd3e6b818eb705073ab007f803b04',
  "1ESO-091": 'fe-2e64d066cdbc95c499a1e97c2ea306b8',
  "1ESO-092": 'fe-64605ce2458e5a28d104c0dcec7be184',
  "1ESO-093": 'fe-67b32a16594ff0ecd01d20900bf56790',
  "1ESO-094": 'fe-34ea392f1e84f4b35a3ea7f92da7d1e7',
  "1ESO-095": 'fe-4c0a9b1b2aad98a7ad0fac9d54ac991b',
  "1ESO-096": 'fe-6bb6712c64951d4a0735fad650b283b6',
  "1ESO-097": 'fe-a35b52631d64dc8f2334f0f57e87a96b',
  "1ESO-098": 'fe-2d4bcfbccfd3bfda219854426b8db91e',
  "1ESO-099": 'fe-ed657f77c85b6c53ccb8835d199c66d7',
  "1ESO-100": 'fe-bca4913366bb1a476f4cb771598448a3',
  "2ESO-001": 'fe-4392384c1d7c87bea1e994f66509f37a',
  "2ESO-002": 'fe-2874d9b4aae34122acdd77a6785c653e',
  "2ESO-003": 'fe-39ea1a32622e93a06262cd6447de1274',
  "2ESO-004": 'fe-f0baa5e89a36a43251c75482c8fd74be',
  "2ESO-005": 'fe-1efb4fd3120f901793e93949fb0d27db',
  "2ESO-006": 'fe-b8f6e67da963277116509de357e5a415',
  "2ESO-007": 'fe-12823f7558c21d15f107a44794ed9549',
  "2ESO-008": 'fe-20132277016c89d34d14d61d1a191f27',
  "2ESO-009": 'fe-da6515d21db1a76087a3b18c478b82a4',
  "2ESO-010": 'fe-d2205ff90530a4658af9d46f95264c89',
  "2ESO-011": 'fe-a590fc1e02fb3c885d3a3ec4247a1fdc',
  "2ESO-012": 'fe-2f3746bbcf38852fcfcfcf41c4773fcb',
  "2ESO-013": 'fe-54642a5b4790a50fe9ef6ff95ca1438b',
  "2ESO-014": 'fe-df31ae8cee55833643e48d226cb35b52',
  "2ESO-015": 'fe-0d32021152a3b759d95126531b04248d',
  "2ESO-016": 'fe-ed0ef2faac4e6cb8d09fbea06e0b34ec',
  "2ESO-017": 'fe-8ac02bd2884d3080f15a9ae830f5e34c',
  "2ESO-018": 'fe-9202b885f2779dd5fa3e94b748de81e9',
  "2ESO-019": 'fe-c2d52675e69f17051f1fe33fc4943051',
  "2ESO-020": 'fe-52ee81e7826460a316de89edfa1c98f7',
  "2ESO-021": 'fe-394f92b7512e6263b41cb049b0e5cd2f',
  "2ESO-022": 'fe-57081f6a24fd739887f49e3423d1baf4',
  "2ESO-023": 'fe-e828a01c3113ea029df6a51aa8f1f936',
  "2ESO-024": 'fe-37821d90fa2d634e9ba0c282c35dffca',
  "2ESO-025": 'fe-90b264ce2f6129bc9fc9e0f84bf7dc58',
  "2ESO-026": 'fe-c5ed2da5e498fc65210cd12f59c4f011',
  "2ESO-027": 'fe-c1d66714d8397fb641c6c1b6ba561f32',
  "2ESO-028": 'fe-b72ecc26a3f21a4c1bd92f14f2b29830',
  "2ESO-029": 'fe-bea05534c09d59c2500ce98e28ff99a6',
  "2ESO-030": 'fe-f16bd0e88c1ababa7e27e07ea2a0a876',
  "2ESO-031": 'fe-20adb2c2d9c9441c8ea96af40b19efc8',
  "2ESO-032": 'fe-de85ba0a8d1954506de85994ca262a74',
  "2ESO-033": 'fe-e6e26508049cf5d6f7836c2e1e95a7b2',
  "2ESO-034": 'fe-035bea8b727ffc6fdcf249a90b04fa3b',
  "2ESO-035": 'fe-d224178f3c401c4b7c590895e76cee7f',
  "2ESO-036": 'fe-bade20b480e2137edd995e3653293962',
  "2ESO-037": 'fe-b971e77aebe33354ef9ddb7874a04fb8',
  "2ESO-038": 'fe-9578611bbdb6caf791028d6d12822d03',
  "2ESO-039": 'fe-de5021702e8fd20e87d7f22eda4890e2',
  "2ESO-040": 'fe-b36b95710df4364dd2afd33fc5f2d5a9',
  "2ESO-041": 'fe-b7fd3fb9e38eafedce6afc1f221942f9',
  "2ESO-042": 'fe-c99df12801823fdefec7650e494621e2',
  "2ESO-043": 'fe-7bc1d3a3a7bbd2bf8772a51d38fd3b4b',
  "2ESO-044": 'fe-eb0c0fee0e731430f1e69d049592e61c',
  "2ESO-045": 'fe-f3a98c0873b4a05ae2f5d5e6f5b92656',
  "2ESO-046": 'fe-3b8e67e9818ce785517f8daf47937669',
  "2ESO-047": 'fe-14d68b8d4b6a0b4959ed5fcb4c1e2875',
  "2ESO-048": 'fe-d4297cc7c69cf0db101ffeed01b897d7',
  "2ESO-049": 'fe-e6710a4fbcae5ab373772d15689404df',
  "2ESO-050": 'fe-f12b65df7770e06b8cc2d4adb99f0e9f',
  "2ESO-051": 'fe-2258855f34177843833b51a5f98f36af',
  "2ESO-052": 'fe-ccf1222b5b08a627c01f9c251b82a2a3',
  "2ESO-053": 'fe-e71e575886f71da20d4c32cabcc5ef7e',
  "2ESO-054": 'fe-024b9443584bdcff1a8dfb25e9b30a3b',
  "2ESO-055": 'fe-646e1fd6fa263418c96975d429b68be4',
  "2ESO-056": 'fe-eb6e5ff6b7d847687d89fa80e478b304',
  "2ESO-057": 'fe-103ee00dad6af4f14988c6a34d014a05',
  "2ESO-058": 'fe-721a0d06431c48742d85d14878fa4760',
  "2ESO-059": 'fe-9acd97afa112ab2349b5ff31b2f2f497',
  "2ESO-060": 'fe-702f27f120c316818f9cfd2bc4a70e05',
  "2ESO-061": 'fe-bf47e5c83839788249a0c31ae9a6328e',
  "2ESO-062": 'fe-5ce91e4cf9078496813888466c127e3a',
  "2ESO-063": 'fe-e20394239148d1cfa217a21dddf1dc6b',
  "2ESO-064": 'fe-fa5b35081436cb1e2819466aeeed2232',
  "2ESO-065": 'fe-065f5891d37a4671263007cbcfe3fd7d',
  "2ESO-066": 'fe-89f98201d2a1a68924e46443923957cd',
  "2ESO-067": 'fe-2aa0e9574af2c22be4e985fd1cecddd7',
  "2ESO-068": 'fe-01d0fcc2fbc1936467ba68dcae3686d0',
  "2ESO-069": 'fe-9668eb3e6b7743e8a4c5f4e0ae352304',
  "2ESO-070": 'fe-448f100cfff3bdf65ebaf53eb9df30ca',
  "2ESO-071": 'fe-cd57524e778fd3b8b0f3840c91e275fc',
  "2ESO-072": 'fe-916a6e293fbdb925eeae83c730127a31',
  "2ESO-073": 'fe-ac911e2eb725978c75cd524c84539fc0',
  "2ESO-074": 'fe-db48deaff7d9327bfc68082de7dabb4f',
  "2ESO-075": 'fe-e3202bf007757b3e5869c9aa396662b2',
  "2ESO-076": 'fe-836800f396aaae177dba7811f410676b',
  "2ESO-077": 'fe-fe3000bd574ad8491eb3368b31f0ad45',
  "2ESO-078": 'fe-6e2d0e2eb6caa0784592e910857c1b4c',
  "2ESO-079": 'fe-8673497f1685e1f319a04aa15e9dba37',
  "2ESO-080": 'fe-64eb9b8b7196ec5fad2b0611bceb75c3',
  "2ESO-081": 'fe-3ee4cdb5981ec975ca0cc4bfb221ba51',
  "2ESO-082": 'fe-7f4f0ff9e9f406f5f2d90cbf63790bf9',
  "2ESO-083": 'fe-7b463c896f173501415ffc5bb63d7095',
  "2ESO-084": 'fe-aeb2edad736232bd4c47412f49b46131',
  "2ESO-085": 'fe-dfe393a1e5d4583d0527fe6f8bc96cb9',
  "2ESO-086": 'fe-887a35114d250e3df22188172bd4f251',
  "2ESO-087": 'fe-b9a227b11c410905002e577f48017449',
  "2ESO-088": 'fe-0bc5182c78c68a9e8f6d4cbaa8b5367a',
  "2ESO-089": 'fe-2f1cb762869b06e0917ac0109bc3c354',
  "2ESO-090": 'fe-ba4f35ff0fe6052b47e274b5407d480f',
  "2ESO-091": 'fe-2219b5e9e5f310cdb5cd0c1f16e9fc19',
  "2ESO-092": 'fe-4a8dacc19b2aa4f920472cf34387a355',
  "2ESO-093": 'fe-4fd10b95c47f16c94937d8fba46b19b5',
  "2ESO-094": 'fe-15dad838501868b23f9cb3ba39000c66',
  "2ESO-095": 'fe-a5d003afbb266383cb9ef00d17ce7a7f',
  "2ESO-096": 'fe-8cfdb49d3e0c77d9e86a492bf128dd4d',
  "2ESO-097": 'fe-cba45022df0ebd446056573045fb2c68',
  "2ESO-098": 'fe-59d81223f5d4a267b6e50139ee532523',
  "2ESO-099": 'fe-c9431185ebe51f71ab3470039d80cd95',
  "2ESO-100": 'fe-73361401e92516515269a30b7da3a9d5',
  "3ESO-001": 'fe-fe3dd1065161f3e450c589fc5d5e8530',
  "3ESO-002": 'fe-7151ca7f324c9b1b2edf1601869534a7',
  "3ESO-003": 'fe-06a7370969c4cfd112a8b07b5c60c76d',
  "3ESO-004": 'fe-dd01562e27b7c560f1a754140f5cd284',
  "3ESO-005": 'fe-fa47aef3f9e8be9fe5bff81d2c9c691b',
  "3ESO-006": 'fe-ffcd3e00a679f0926b475ad63096725e',
  "3ESO-007": 'fe-e330cade5ee945700bb8898075fe75b4',
  "3ESO-008": 'fe-20e17641fdb6ae2dc1bd32df72b0c479',
  "3ESO-009": 'fe-dfe4b4d74022fce3784506717c0834ef',
  "3ESO-010": 'fe-158b1ed57c53d3f9f7d1a1dbe7cab5c5',
  "3ESO-011": 'fe-cce1c3c5717c63bd27235fffffedc701',
  "3ESO-012": 'fe-edbb282735d362db7a5ad119945067af',
  "3ESO-013": 'fe-743a417619f11844712ffda84040faf0',
  "3ESO-014": 'fe-eb402a1795b1b41bd8f389cd9402b9c7',
  "3ESO-015": 'fe-c5955761e449fd29a2256b636137d9ad',
  "3ESO-016": 'fe-27c3aa9e07ca51c01b2f0204d3d3c534',
  "3ESO-017": 'fe-d060abfb08c9cd1f8221cd0920229ef3',
  "3ESO-018": 'fe-9c55b88a508dad8c5d7008d08c690848',
  "3ESO-019": 'fe-0c5c7625b6e294c992c8336bb9745855',
  "3ESO-020": 'fe-7f2e21d6bf9a620cebeb8a608f265920',
  "3ESO-021": 'fe-9e5c2c46c643c2b48c7594ec20035880',
  "3ESO-022": 'fe-c45f3ce2aad5234c1112559c01e2aa78',
  "3ESO-023": 'fe-5ae6b296b8d954a0d6ca185422416cb4',
  "3ESO-024": 'fe-18388aa51ecbcdf18649dd43b3307dd5',
  "3ESO-025": 'fe-88e7686348aef42f1521072d99eae853',
  "3ESO-026": 'fe-1370c66d858e5d95909be147a5d2a589',
  "3ESO-027": 'fe-48f790d60f7959c8a0df2f98e89d8644',
  "3ESO-028": 'fe-ab50aa7bc79050377157a9cd92678ebb',
  "3ESO-029": 'fe-eb67ca6893793c0214f928c675bd6326',
  "3ESO-030": 'fe-73912abe4d2d7c60f7dbbf846cf053fc',
  "3ESO-031": 'fe-022675127daf640c23517f54a9da4398',
  "3ESO-032": 'fe-3f942a5114ca26fdac76103f2b3cd529',
  "3ESO-033": 'fe-2d6dbcc3865c610720fb7099c99868f3',
  "3ESO-034": 'fe-ca4cbedefe672e60ad04f148b6ff2574',
  "3ESO-035": 'fe-55739846ed5534905cf0b1d05eebdf94',
  "3ESO-036": 'fe-57e8aef2f70fb2c48bcc3a00bfcc60a8',
  "3ESO-037": 'fe-a6ed0be077a939c2ed3ab87e5628adfe',
  "3ESO-038": 'fe-e54ec7918f59a1c1a121ceeb86c98505',
  "3ESO-039": 'fe-39d0e5d6a8f05440d30b63846e9ae6e4',
  "3ESO-040": 'fe-551bf6160df82860b5ad7f2cb1a53854',
  "3ESO-041": 'fe-46c537b1f7faac81141c8aeb9294f81d',
  "3ESO-042": 'fe-5537ce97cacbe44be3a7f4f56d529337',
  "3ESO-043": 'fe-973348a2bc3bf6081bc24774ca5ba58c',
  "3ESO-044": 'fe-cb4ce75afc0744e42f2c8a1c2a547298',
  "3ESO-045": 'fe-7a39fed60880ded8e3f730949e57180c',
  "3ESO-046": 'fe-3f87250f5d324f23274832593af6c017',
  "3ESO-047": 'fe-0246aab42e0570ce7de69e2226ab950a',
  "3ESO-048": 'fe-086debf58e825de53d926dff8f3c7681',
  "3ESO-049": 'fe-5c4b35f79c607843f19444ddfcd0c247',
  "3ESO-050": 'fe-6164a1d4a4630eb63eb48ef2648e2b5a',
  "3ESO-051": 'fe-1f1c1365aab9e32dbbc4fa6fc48c8c21',
  "3ESO-052": 'fe-c021f8b3ccef06af3bab613de1f82a6b',
  "3ESO-053": 'fe-937d21d4ce602bd668f347b2b2bf996a',
  "3ESO-054": 'fe-2d397d92ef02327c4de7eb7ca947b108',
  "3ESO-055": 'fe-afb8296594f5713584b004af305faaf1',
  "3ESO-056": 'fe-529207b7ec13e973fc871749bdf7b35f',
  "3ESO-057": 'fe-afd526e2597ba0989d7871482b3ac054',
  "3ESO-058": 'fe-7117ad62d00461d42527732ce9b7e588',
  "3ESO-059": 'fe-80dad5d396cd070fc4470cadb437b6fb',
  "3ESO-060": 'fe-9060eeb45332bd2666d0300aa25aa84a',
  "3ESO-061": 'fe-1d39437e09a8765890936a20e4ffd4cc',
  "3ESO-062": 'fe-284e81167cf48cb0ec4feb0477b57764',
  "3ESO-063": 'fe-34ea52eb8a5c5a7fa8c5de71b60003db',
  "3ESO-064": 'fe-cf9b80bf5d9a25cb8da063f54b0ac0ef',
  "3ESO-065": 'fe-ae58f91b7699d0cf5f0154a1dc50c323',
  "3ESO-066": 'fe-12c2fb2a84222380340c57d0ef605c0c',
  "3ESO-067": 'fe-b3e3b9bc50e9b452866998eef528066e',
  "3ESO-068": 'fe-e4929fc8547dcb9646425feef4a4ef72',
  "3ESO-069": 'fe-fb1d06219a2b19f14251994b07377dd5',
  "3ESO-070": 'fe-213fc88b2561786fe87ee739bda87afb',
  "3ESO-071": 'fe-ab4e28d6483cf0f43b7a68fc9ca752c0',
  "3ESO-072": 'fe-4a2cac62c4bef1e0b8415074afb4342c',
  "3ESO-073": 'fe-99cee2bea5cacc14a6db837071e589d0',
  "3ESO-074": 'fe-5877a4148636fa12d01ba39aa9c6b98e',
  "3ESO-075": 'fe-75237922535271dcdceefcc4d83962f0',
  "3ESO-076": 'fe-6944e05e579298008b61e6b05a2b189c',
  "3ESO-077": 'fe-bcb82c349babdd8adaa854be107c8c2e',
  "3ESO-078": 'fe-b1c0d1ed61eb9b89ffa7fa4b4ca8f6ed',
  "3ESO-079": 'fe-6065040d6ed8ce1132b87503347b19d5',
  "3ESO-080": 'fe-ecd39174f2caa05e5c5a9e5eb62b6efa',
  "3ESO-081": 'fe-26e8e6ced887c570b3740b8898b40454',
  "3ESO-082": 'fe-81af63137b62f2c7685b42618da3ebf3',
  "3ESO-083": 'fe-2f5260ded3c04e7c6274e7f0fe74faa8',
  "3ESO-084": 'fe-da3aff411ae505316037c05ba78f66f5',
  "3ESO-085": 'fe-0484132fbe7e9dabf5800b419739ba97',
  "3ESO-086": 'fe-9ce729a0d516b73e4be442be2522bf9a',
  "3ESO-087": 'fe-98f71b586b5f3e62f774681a06c4c986',
  "3ESO-088": 'fe-db485da3468fc907ff4813590ec8a42b',
  "3ESO-089": 'fe-6aee8713416d0b67b7ab55b1171b0ad3',
  "3ESO-090": 'fe-048e5febfdcaf3dfb3fc2141d5a136c3',
  "3ESO-091": 'fe-fa67eb68d3749bfa56b40afa66ccbdc6',
  "3ESO-092": 'fe-1540dbad5e21ee79c7c4ac4b92c4b645',
  "3ESO-093": 'fe-2a3b12402296d09a0d9abe0afebd17ae',
  "3ESO-094": 'fe-21bb6406d487c20c673df5b810d61458',
  "3ESO-095": 'fe-77790c04bb9be006643ab77a0010e87a',
  "3ESO-096": 'fe-b7ab7efe963303c8d66a7f9812844134',
  "3ESO-097": 'fe-65e06f0b2ae8db8f79283f79e77dadd3',
  "3ESO-098": 'fe-24efea73a3943edffd26281d07336383',
  "3ESO-099": 'fe-c9e5c5cad006c60043e352a0440093a4',
  "3ESO-100": 'fe-1ea7b653cbe631e7a257b0798405762b',
  "4A-001": 'fe-5bba5c2eb708657cfe5e12b80249be00',
  "4A-002": 'fe-18131dc475878dcea8236696daa8dfaa',
  "4A-003": 'fe-de09c68d129fc5f1d537c563b9d805cd',
  "4A-004": 'fe-2ea9390fc64ea363b9f68b1d5777d49f',
  "4A-005": 'fe-942ae54c9740ed62964f239a5bb76dc6',
  "4A-006": 'fe-0e8608f44cdbf4aeff1f883ec7270caa',
  "4A-007": 'fe-87951bff1ff47d4bb2738fa9e85c3c47',
  "4A-008": 'fe-42eb2e53576189e717555589e88f8823',
  "4A-009": 'fe-d4dc6dc4963f2c663669ffae09dc7ee2',
  "4A-010": 'fe-143c0312b245b23470374ff40c66bbc0',
  "4A-011": 'fe-bd069989643c631556e5409f0f407409',
  "4A-012": 'fe-68bf72a31238d0df8f8e770d78645d6b',
  "4A-013": 'fe-328162ce55de5a4c12870a30506aa3a0',
  "4A-014": 'fe-fdb6af180b76898227b61b86311de16e',
  "4A-015": 'fe-349abed360b0c4a7ea937c31e57d0123',
  "4A-016": 'fe-0fcdfbf1473b7461ae6e95bb8317d945',
  "4A-017": 'fe-ccd9c61bbb691be7ac8f7b4553d87853',
  "4A-018": 'fe-b45f03cb1f57a0efd82c0ee1bd476343',
  "4A-019": 'fe-74018ce0a238f0da3d15e13e8bc1c8ce',
  "4A-020": 'fe-144214bacff5fe6016e78508e4eada34',
  "4A-021": 'fe-51e6ec9cda1c48d2eadeb196d415c4de',
  "4A-022": 'fe-eb9e33e271e763e0f6eea57cb86e19b4',
  "4A-023": 'fe-38dbe5446f92d47ea187d746cbd57e1a',
  "4A-024": 'fe-5a5bc7f27600d67c70dde71c8dd48390',
  "4A-025": 'fe-36daca96828d7174e7747d003eb9c870',
  "4A-026": 'fe-098d065aa8f531806a289ed84bcb7edc',
  "4A-027": 'fe-9367ef9371eb6b2fae86759d5b7c43a3',
  "4A-028": 'fe-8b89e2cdbc67a1552ce8e33fac837481',
  "4A-029": 'fe-11052661c1dbb4c914f23663b79a8d75',
  "4A-030": 'fe-450054ed68d561a5f0124f1f2dc61071',
  "4A-031": 'fe-74c9558732b9bfab9be341bdbc896f17',
  "4A-032": 'fe-e0a52f49463e543d01132e17edb01971',
  "4A-033": 'fe-b48413746c148f5202a6addef9959c96',
  "4A-034": 'fe-5fca9a425a60618452d98a2417cf3678',
  "4A-035": 'fe-4534228b45c126dfabeb24e173ec672b',
  "4A-036": 'fe-54c875585f97bd5696c6e796b2aa9532',
  "4A-037": 'fe-be262726383d9d5487c5abfcfe759c18',
  "4A-038": 'fe-57f561768937584c42ddef24ea3abe50',
  "4A-039": 'fe-83c07403b9394b7fae513165ddd72823',
  "4A-040": 'fe-3cffa6a96d00dbd10112f49b732e5c9d',
  "4A-041": 'fe-b16bede7d59321934055962dd6eaca67',
  "4A-042": 'fe-dba26d5a9818899c464fb1dc6222ce30',
  "4A-043": 'fe-161d814e31db6504f9356abc62131648',
  "4A-044": 'fe-da788911c6650225ff598d477100dbb1',
  "4A-045": 'fe-12ceafbaa57c1668065dfaf4df0bf4d4',
  "4A-046": 'fe-b274ab9b7701076f9447de99eceed13b',
  "4A-047": 'fe-f44221606d676dd6f56a04fa0a9a6c82',
  "4A-048": 'fe-5712b30d3dda43dd7c7b7447edcd63d9',
  "4A-049": 'fe-bf5bfeb1468ac9558250926773c9ae71',
  "4A-050": 'fe-cf1b8dbd648997993862a32bd772688d',
  "4A-051": 'fe-21e3ad38ab418a5218daa83624b1f78e',
  "4A-052": 'fe-4cecd55b80844a2710ffdd8da282d0b3',
  "4A-053": 'fe-c5792827764ad003c7bb306540b54107',
  "4A-054": 'fe-873d4790bca3e79e36fbec7ebba9a5a2',
  "4A-055": 'fe-7e7c593c78ee6662372e0816a7308446',
  "4A-056": 'fe-f69e34adffd27a29f006959baae42aad',
  "4A-057": 'fe-f48b8b4f2fe62deb625c744d63cb108f',
  "4A-058": 'fe-d107a72487d7db7adda766d69f6c1576',
  "4A-059": 'fe-781f4f1207e98354c29ca470105c0198',
  "4A-060": 'fe-5aafb122ef7062f85210ab3c6b26edec',
  "4A-061": 'fe-cfb10d4f444742fbf8195b691156b537',
  "4A-062": 'fe-ce3f434f7d3ce3d3e74610e5cf9481ff',
  "4A-063": 'fe-0b44c826d8616a50a63992844ded27ac',
  "4A-064": 'fe-7f856d6f7df9498bbea97c491ddca637',
  "4A-065": 'fe-2bcec56807e20d367805e3eeb769e6d2',
  "4A-066": 'fe-4a95f95dfa68b221a5bd8993adb30ab5',
  "4A-067": 'fe-d20a85c5f70a23fd0c7cd6b705cefaf9',
  "4A-068": 'fe-a6af23aeb0b16d74f6a2157c6620c130',
  "4A-069": 'fe-0280efec961cb5a2a4d2992e70db1cc6',
  "4A-070": 'fe-feb7662d718a7d99c6a904eb0642f9dd',
  "4A-071": 'fe-22cea264174be4c2edf291c2d3ff1c36',
  "4A-072": 'fe-68ac3e163ee5292c7fab2aac158e3b50',
  "4A-073": 'fe-53ed61cd710c022d5ebc5d4f9cc549f1',
  "4A-074": 'fe-90134f782d45b39625d3cb3afc16ceea',
  "4A-075": 'fe-aa14e2f748affb334d483c916be389bf',
  "4A-076": 'fe-e48e81c2b71dae6c3cf1c3d84159bb28',
  "4A-077": 'fe-1d4aae0a6dd612149ae34580a45ccef8',
  "4A-078": 'fe-d810329454ffb5b2da2cd7e231de0726',
  "4A-079": 'fe-b30584b394aafe2f5f0bc18d06c71843',
  "4A-080": 'fe-051da245b35113e9f41a083b9c9aaead',
  "4B-001": 'fe-e6eb8b8ceaf428c2179f63ae107b6a7e',
  "4B-002": 'fe-178716dcb13c2836192e379a30740032',
  "4B-003": 'fe-ca3e62b5989a41e9b41acd5b7c4a5a85',
  "4B-004": 'fe-bf1a4e4c871e007a602650ce86a5b396',
  "4B-005": 'fe-bc23aef7bafe0c5bd73c4789e7dfc6cf',
  "4B-006": 'fe-b880824b115ca3cf9c0c8621bba47173',
  "4B-007": 'fe-434a42123fa6b2486dc04c6c9d7f2eb4',
  "4B-008": 'fe-40a61041974962dd15e0b83f33fead89',
  "4B-009": 'fe-0dfcac4f5a725de3616360253faa482f',
  "4B-010": 'fe-a923f1717c47bbe9dae05b53feda5295',
  "4B-011": 'fe-197e38a612dd8d9c5400fd9429ee38b8',
  "4B-012": 'fe-efa3a79321438e3f7f5c2b3d20c00303',
  "4B-013": 'fe-2007b6dd3bb1feb1c2b30d83dbd8f855',
  "4B-014": 'fe-8086674c17e07e662ea654ea4bdfa58a',
  "4B-015": 'fe-54d2216f4f6f704bf46edd61f9aaa8e7',
  "4B-016": 'fe-a51280abfb6184ef908a85d95e8c5f63',
  "4B-017": 'fe-f10a99ad0c4a3dd9442ba77b27dc828d',
  "4B-018": 'fe-4980f722022292289456c62832b0c904',
  "4B-019": 'fe-76c3ab394bef7b3916f489d39ff4444d',
  "4B-020": 'fe-363e5f1f2518d39392e481012e487bf7',
  "4B-021": 'fe-79d41379d7c33489c9bff5d3518b533d',
  "4B-022": 'fe-93a31401f979d151761afffb6778fabd',
  "4B-023": 'fe-3ad8544e1a73755027388894a9632724',
  "4B-024": 'fe-03e4631691285944cb1a8a102149d0c8',
  "4B-025": 'fe-1926b132b6f2707cb7bcddec78671d70',
  "4B-026": 'fe-535950d4dec3d60e4707307ec1078d22',
  "4B-027": 'fe-c4221799d0eb3aa5da99876f7ce470f9',
  "4B-028": 'fe-6a5e8827f4bd0b137449c47559c323a7',
  "4B-029": 'fe-e4ab93d488686d82d6022fa62c9380c6',
  "4B-030": 'fe-961f9f877c0a77e3bbc152011a6e51ef',
  "4B-031": 'fe-daa2ab4dc91600b931ffa77b0eff7335',
  "4B-032": 'fe-67a48fa9c7726429007d78d31d6f732d',
  "4B-033": 'fe-b7ae5745ed8b2b25c5d148e77ccf67d9',
  "4B-034": 'fe-9389e490267f459e8a8c9296f439a242',
  "4B-035": 'fe-e6cc3e02500eeda81877fc7c50ecea24',
  "4B-036": 'fe-f3175f84db1ec77ee894be7a59292e22',
  "4B-037": 'fe-008d6e221fd591ecb0fabfd031af8318',
  "4B-038": 'fe-bb1e4ecf474f833346ea3e6905310607',
  "4B-039": 'fe-7bc1b8af2b2c13b315434a6993763207',
  "4B-040": 'fe-430ccbed4e78fa5d1565dbf71a3a8179',
  "4B-041": 'fe-f527910c66f208664f85d4d65c29878a',
  "4B-042": 'fe-3591bfdb1785a14f89d53941fef6033b',
  "4B-043": 'fe-275f6d96279ee7a0fce85310b0b4c0a4',
  "4B-044": 'fe-87cd282b41aa111ff62c3ca97c5fcaeb',
  "4B-045": 'fe-f4321445a8d37fd9c9718cbb898d9e1d',
  "4B-046": 'fe-3830dbf35765d287903863e10ac67b1b',
  "4B-047": 'fe-f137f2b28f1ad8149fc23d54e0c95ca0',
  "4B-048": 'fe-d393b01e6967ed10f0961eb074b6255c',
  "4B-049": 'fe-18f588a46f741302c06301dac0468b0e',
  "4B-050": 'fe-6c81dff89b5f3ede1d6df22618d3c8b2',
  "4B-051": 'fe-1c845f8fdbdb996ba4c1743124c1de17',
  "4B-052": 'fe-54b727a3366cc497e7e52dd97ba550eb',
  "4B-053": 'fe-2b4d9b3e923d084423dc140c94e81370',
  "4B-054": 'fe-dbfebfd55fba7aedfff153c774912699',
  "4B-055": 'fe-4e7b9740b9b1115657803dce24ac4022',
  "4B-056": 'fe-b4596ed0681f6f3690c6ece6fb1b8f0a',
  "4B-057": 'fe-0f97ea6550cd4079709904db612da26d',
  "4B-058": 'fe-2a7d8110a2faddaa2d7c584e59d412a6',
  "4B-059": 'fe-229107e348ded61ff94d51756e5db53b',
  "4B-060": 'fe-fcacf4866f4cea2008543bb86bacc644',
  "4B-061": 'fe-71289927298ca573b174106905a212af',
  "4B-062": 'fe-1e39070cd5bca26e1f371ea6992c9a0a',
  "4B-063": 'fe-85a32884bf1dd6cac8bbf162f8ec1226',
  "4B-064": 'fe-620ff828eba76d3a958898069d12912e',
  "4B-065": 'fe-c2030e00915f915e4fce9782db810972',
  "4B-066": 'fe-f8ad1012a5dec360823379ac19e7ff7c',
  "4B-067": 'fe-967b9cbf2882ae835ca3f9e5fa417baf',
  "4B-068": 'fe-061f1d95f72fa711aa6cb03376bcbfed',
  "4B-069": 'fe-149d3fb7d637c433079f752553315d27',
  "4B-070": 'fe-8200476786e48483df937bb1f0a7909f',
  "4B-071": 'fe-ae10f57aa3104b542b80bea8ed7932f0',
  "4B-072": 'fe-ef2095baa4ec3374ed698ee0ca6a0de0',
  "4B-073": 'fe-df968b711ae1ea09de82e1b3dba01955',
  "4B-074": 'fe-a78303df7e3468abc0110dd9917e2037',
  "4B-075": 'fe-7e8d267d9477d5910bdfcd13fd087fdd',
  "4B-076": 'fe-ccb35b05c2ac808de74309dfac5336d1',
  "4B-077": 'fe-dd26648246dd29649e0dcbc0446375d8',
  "4B-078": 'fe-6c510c7c408d816a8f2bda060c12317e',
  "4B-079": 'fe-ca149002037ca2c08d2056241d71f374',
  "4B-080": 'fe-62aaab79afeeb0e1669439ebc9f56155',
  "4B-081": 'fe-46b21b8536cbdd6d006bdd172e2f36e9',
  "4B-082": 'fe-0a94e4d9da10e68d8c8a9747fc44f031',
  "4B-083": 'fe-7090e72bf9405e5f412babf9c47fbdcb',
  "4B-084": 'fe-d1643c2cb5d84eea65d47df277b3c13e',
  "4B-085": 'fe-f56219833385067fffdb0925d1c950fb',
  "4B-086": 'fe-ad54fc323a4b0becfbba622cad27eae0',
  "4B-087": 'fe-b8118e6deaaf3d199873ad6b57d0a5e5',
  "4B-088": 'fe-59f653502c2b45a25dfd507a19045c8e',
  "4B-089": 'fe-d1a644e1fb8ec36da7926cf7765326a1',
  "4B-090": 'fe-0c714543cdd6bb0f0b8bd1a591689073',
  "4B-091": 'fe-7a9b55084946029e7e016e32a5519842',
  "4B-092": 'fe-4eeb826aa3cfbb1cbf22f2e84d13c998',
  "4B-093": 'fe-dfe525d41c324f3a8b741756e2dbb44e',
  "4B-094": 'fe-906c4d93bf3ad56f7565c7dd46cde303',
  "4B-095": 'fe-9f3b5cacd30f9b8a4a90655af01a318e',
  "4B-096": 'fe-2ef258e201015c20a1ee76687d9a4a4c',
  "4B-097": 'fe-aa9b900a603e1c3c0f3f2970e4b73f88',
  "4B-098": 'fe-286ccac8471347b27d5f5beaebf5e2ce',
  "4B-099": 'fe-fe7ed5e6b07e155c002d19fce455a428',
  "4B-100": 'fe-2a377a8bd9bdb45fa268d119875f1f8b',
  "P6-D01": 'fe-b5f0e5440a47ea9e0bac13ba34c742ea',
  "P6-D02": 'fe-6ab350b62aaaca74d93676e0305c74c8',
  "P6-D03": 'fe-cfd2fb1a25e357e4b3e90598648f8358',
  "P6-D04": 'fe-cd9ea5f42dd57af64d79ec3ecdaf821a',
  "P6-D05": 'fe-a340040065576e028b0472f281a2f2d6',
  "P6-D06": 'fe-0a7a9a2ee0e4a99cfe5d2a2c3a42fa10',
  "P6-D07": 'fe-1a3f8a90719e79c6dc66f28e72f975ea',
  "P6-D08": 'fe-912bfdbf8eaf1d33affd58d5938dbadf',
  "P6-D09": 'fe-503d737e84dce2641856beec7a799d68',
  "P6-D10": 'fe-897ab3992dd620c917673b13af3c99f5',
  "P6-D11": 'fe-6477a9ea2cf9ae74c9d8201c581afca8',
  "P6-D12": 'fe-77e2c10868b5f6022dff18fa4278e36e',
  "P6-D13": 'fe-5910e4e89d916452fd8a25aece788fae',
  "P6-D14": 'fe-9e47fb752ee59ad995d5cd3b48419725',
  "P6-D15": 'fe-aa8e08ea2d172578a1e445b8dd990fac',
  "P6-D16": 'fe-fd8f808fa942205317940739d9ac7ee7',
  "P6-D17": 'fe-5f4dddaf8ec8ee2b51db671df505ec2f',
  "P6-D18": 'fe-dc441f7ff00faae3e8608a7dd3b309bf',
  "P6-D19": 'fe-760253172817619bd8085675d24f5b37',
  "P6-D20": 'fe-ddb0611df3b81cd95ebcb52b9cdd387d',
  "P6-D21": 'fe-41eb7580442d9cba0ef54766bf23abd6',
  "P6-D22": 'fe-89f7cb6431ab07a2d5f317c29b93d3d6',
  "P6-D23": 'fe-95bc0e2f3663957355d3afd5cedf15cf',
  "P6-D24": 'fe-72b6fb119c4d71ed54458497fe204cf1',
  "P6-D25": 'fe-ca86ee9d36bc405150a145f33edb6095',
  "P6-D26": 'fe-cc68b7a49574ae7210175692724961c6',
  "P6-D27": 'fe-6b208601a9a02a459789d8bf211a99e9',
  "P6-D28": 'fe-fe4316616e6ebbe916e86de30d21bf4d',
  "P6-D29": 'fe-b887e4e926910365551cb25ff2f5d9e9',
  "P6-D30": 'fe-42e34c1f1005354be6e251f93c2a4927',
  "P6-D31": 'fe-06f613a65ae46e90df12c6d05eb00fc4',
  "1ESO-D01": 'fe-2dfcc9e468428226297d972a507df0ea',
  "1ESO-D02": 'fe-8e6a5f43a432e20f34d7ff85c81eb5bb',
  "1ESO-D03": 'fe-ad79d38784ef3493cdc42ed5c66c9407',
  "1ESO-D04": 'fe-5fe5dc9e8850e0f4d21cca648282aa00',
  "1ESO-D05": 'fe-493f85fbd3c5dc5745759ffd837027cb',
  "1ESO-D06": 'fe-de272a5bae3e87f7f57ebd4d05e25a33',
  "1ESO-D07": 'fe-23a76146955d0174e67272bcf7367b50',
  "1ESO-D08": 'fe-01bc698817bc978e9b53afe6e8468c32',
  "1ESO-D09": 'fe-a985b8731d8afdbf2bbefb0dc3ae42cb',
  "1ESO-D10": 'fe-5af5ce336a69ed47db288a11270e239b',
  "1ESO-D11": 'fe-983d83b6a25a21f4e798963045c5ffa0',
  "1ESO-D12": 'fe-2b5356dbc42203f716de6e6da7db139b',
  "1ESO-D13": 'fe-994c4ebc80b98b02ebda38c23a8ff036',
  "1ESO-D14": 'fe-292f01a6a35e31dc36e6ead430e97dd8',
  "1ESO-D15": 'fe-a821066a2a6e26dcdf871d185aa71748',
  "1ESO-D16": 'fe-86bf65a1110d4ec909301a6394c0e5d5',
  "1ESO-D17": 'fe-e253da4176ef749d43b1b407b54c95f1',
  "1ESO-D18": 'fe-1c8b8f9196d63b35e283b20f1b1c6449',
  "1ESO-D19": 'fe-9e35de50d147f53a0974d276a9ddd42e',
  "1ESO-D20": 'fe-aeebd2654fbe4be50d7ddb0fcda47631',
  "1ESO-D21": 'fe-7cab72fab2ea14645aa45d3cc4346180',
  "1ESO-D22": 'fe-acb17edf7208908b4cda450df847ea2f',
  "1ESO-D23": 'fe-f3c22fbbc5b1da9f9864dab13867f5bb',
  "1ESO-D24": 'fe-e7bd906488d56d32f8e8c2a6f45b39ce',
  "1ESO-D25": 'fe-baaf18857e98cba5b6311e1f89db6491',
  "1ESO-D26": 'fe-a288be01472383f9b6641453e1d9fe9d',
  "1ESO-D27": 'fe-de7999af6a755b2b4bad2dd10d1a2b17',
  "2ESO-D01": 'fe-4dc78afc0c6b3d22875639deb7cf0d06',
  "2ESO-D02": 'fe-9c6c6d966fd83e6451d2df6caa294010',
  "2ESO-D03": 'fe-30c26f38243790225679d24eadd52396',
  "2ESO-D04": 'fe-f977ae71782a22516f6f59cb390ab5dd',
  "2ESO-D05": 'fe-e4f2b1facf8569e870973d880b03aab4',
  "2ESO-D06": 'fe-426e51c428da362a02f910127eea078e',
  "2ESO-D07": 'fe-bea9908629922ab8b00fc09448f6d7b4',
  "2ESO-D08": 'fe-3c7b131afc19be5c0364c2a872444ee0',
  "2ESO-D09": 'fe-db5920a51b126ea5673ebeff4993b2c1',
  "2ESO-D10": 'fe-7a607fb1383697c989edd1e3984daefd',
  "2ESO-D11": 'fe-ef28144e37eae174bdea7e408cc77b08',
  "2ESO-D12": 'fe-c9696cb04a2cb29e61e012fee8c4aa9a',
  "2ESO-D13": 'fe-26115ca15b3c30b550b7b0f76867d1a1',
  "2ESO-D14": 'fe-506b14c7e7589c9b74b4ceb140e9d2df',
  "2ESO-D15": 'fe-917ecd5dba493699ac65803b5a679e35',
  "2ESO-D16": 'fe-5bc2cf88ae99ea9669f103c2b7727672',
  "2ESO-D17": 'fe-0e6038046fc33df6e546e5eacf2ed89a',
  "2ESO-D18": 'fe-ae8526f0f6992f6e078c512eab62627a',
  "2ESO-D19": 'fe-020075c053b0c26e043eee96284bf68a',
  "2ESO-D20": 'fe-8074012e286a91d8bda31abc2d9f40d4',
  "2ESO-D21": 'fe-1bf2a9123bdddd340af6ef4c1926fb28',
  "2ESO-D22": 'fe-ae2b15b6c6160d5ce1202b5c9f265c48',
  "2ESO-D23": 'fe-1928cb9e9b9a0bac3ec27e40bea23b40',
  "2ESO-D24": 'fe-d0878f690bf7cba92fcb13e384bdd965',
  "2ESO-D25": 'fe-1e4724a58e45acf5389f49378f958129',
  "2ESO-D26": 'fe-1409ffa5197f6e210558fa33d1ba732d',
  "2ESO-D27": 'fe-1f0a77d63c58a0cc0426ba407683b968',
  "2ESO-D28": 'fe-b2d59c3e2fe494c8711ad1d80fb9edc4',
  "2ESO-D29": 'fe-5f1ea0237a91b3d792d29781bed6a303',
  "2ESO-D30": 'fe-5b3a08f5031eb9f592b91077a6f479f9',
  "2ESO-D31": 'fe-3b6520ae82e73528d8823c1c2b15b4f4',
  "2ESO-D32": 'fe-5b237dee6b1a7cdcf0c7622ce68a4c30',
  "3ESO-D01": 'fe-16c473477f75646b36a6674166ec1b5f',
  "3ESO-D02": 'fe-2aa904633833ee375b73d8c9d5bd8ddb',
  "3ESO-D03": 'fe-3d17a0b4251ad96adcc141d2336942f6',
  "3ESO-D04": 'fe-9999cc0608039984f8234ae837e6c9a8',
  "3ESO-D05": 'fe-75690b7ed6eba7c482b87700e271d7d8',
  "3ESO-D06": 'fe-2f6e5c94840cf462a80f2b7acfaf534e',
  "3ESO-D07": 'fe-25f3708acfb01c9016689c006ffe319c',
  "3ESO-D08": 'fe-7f9a2cab6d754f779f3be3c5cd0ab173',
  "3ESO-D09": 'fe-206a3298722b588eff5d56fe25da60da',
  "3ESO-D10": 'fe-e47efbfc96ac686e12837e867c49429a',
  "3ESO-D11": 'fe-eadf73f97ccec2294873a523d8531b75',
  "3ESO-D12": 'fe-696249e163f5296104e116ebfb12a8cd',
  "3ESO-D13": 'fe-adee2738b4938556b8ad09d2ba385e8a',
  "3ESO-D14": 'fe-df8911cbc592b7cf5eb3b969b13c9283',
  "3ESO-D15": 'fe-11fea49c8280f3a2361ad952c642f6fe',
  "3ESO-D16": 'fe-998115d2f41f75a0b67d8cf4f861dc8c',
  "3ESO-D17": 'fe-b604937545e6ae25218578d748ba2a99',
  "3ESO-D18": 'fe-ddc327a1da2c841d83a60caf670e8929',
  "3ESO-D19": 'fe-c60300bef5557b3c2b8a0344c037ab68',
  "3ESO-D20": 'fe-5704c17f8326a09ba957aa01db562427',
  "3ESO-D21": 'fe-088f6c89c866923d91894aa7f0b94d21',
  "3ESO-D22": 'fe-d43e28c369814f77b91133010b8fc023',
  "3ESO-D23": 'fe-93b86b64d1fab73ebe4b12aef2da0c8a',
  "3ESO-D24": 'fe-65e9eaa896c59f0a0e1bd43a8e48017e',
  "3ESO-D25": 'fe-cb1b80983c7255bedba8bd92e02030a2',
  "3ESO-D26": 'fe-f2e4bb7acaf6c4b42e64d2088e0c5d18',
  "3ESO-D27": 'fe-618585e589671d91370581a3aff16a8d',
  "3ESO-D28": 'fe-b8a0b8dd904be7c53d6bbb1f5d624881',
  "3ESO-D29": 'fe-f0469a60480bdd3e27a1ebdad9a2ccb2',
  "3ESO-D30": 'fe-664997c01219b0de6698284a7b45488a',
  "3ESO-D31": 'fe-6d43d67b850cefe7037ddff5aea5ee7b',
  "4A-D01": 'fe-f5d1536eee37e3ac33c1eb78eca95900',
  "4A-D02": 'fe-a39a1fce556b7e449bac9d9088ea1c80',
  "4A-D03": 'fe-030c29e3bf6294e753c135310c5f82cb',
  "4A-D04": 'fe-a069755de6412fc5f870e53f99cbfca1',
  "4A-D05": 'fe-b79796b3d010d36711d74319911ef043',
  "4A-D06": 'fe-0938893a6788a8889544b8ec001dba24',
  "4A-D07": 'fe-62403880e649580aafeacfb64ebb8876',
  "4A-D08": 'fe-5699c8ad42179121b638e4e30eb6fe6d',
  "4A-D09": 'fe-1dd5a3706e3ab86692c470d65bb44312',
  "4A-D10": 'fe-890e932ac7694a58994e686077224794',
  "4A-D11": 'fe-df415f64e06e1fde711b4f02fabb942a',
  "4A-D12": 'fe-b5080fa4b5b828b6ee2baf4ab58533d2',
  "4A-D13": 'fe-8fe16c6fada3900be935b59d93d2be3f',
  "4A-D14": 'fe-d0adcebee032f154c377f1a445d95450',
  "4A-D15": 'fe-a6ea64c1396ac955f97ccd7f03ea6189',
  "4A-D16": 'fe-18928eb3dfbf939f421f50dd599c84cb',
  "4A-D17": 'fe-3983c284131d1ede736ff39abff64c7a',
  "4A-D18": 'fe-700637dafc5eab9827157af0563328d4',
  "4A-D19": 'fe-a62690399e861e1ddbd405d7e87957e1',
  "4A-D20": 'fe-f68ad13b3bd18d7f1ebdef29226bcefb',
  "4A-D21": 'fe-e574eee01a2b9bb6ffff649680c3263a',
  "4A-D22": 'fe-298b4d74276e9456581fbe023edfd68a',
  "4A-D23": 'fe-93a6c628343fc68efdacb7d60d821cca',
  "4A-D24": 'fe-c90865bedaf5801c4df76b9072c94cd8',
  "4A-D25": 'fe-1fb1183bec228a6761ce03e5aaaf16cb',
  "4A-D26": 'fe-c00503b533c1f111c580c16375137045',
  "4A-D27": 'fe-1e6847f0313582a2ef7b356e1301ea36',
  "4A-D28": 'fe-022820390aa8c62d6f317837af0c7341',
  "4A-D29": 'fe-80f0cee8e82e32faf1e46b666b232dde',
  "4A-D30": 'fe-cc221f0ed677b95c60e897d09005f448',
  "4A-D31": 'fe-7e8d3ad6a2ceb02472525548465064d0',
  "4B-D01": 'fe-5b977ebf7ba56f431823a14d124e318f',
  "4B-D02": 'fe-ad4fa03d837841a570eff45f20c53991',
  "4B-D03": 'fe-446462686827d2566a0f973eb2e342fa',
  "4B-D04": 'fe-9db3f20828c1c6ca7d47c45a9cc7832e',
  "4B-D05": 'fe-c4c7c5afa8a3a1d356e6460922e7e317',
  "4B-D06": 'fe-4f4625accb3bd40e3c917f8ed82e121a',
  "4B-D07": 'fe-3dd883ff1c4f6203ae5e52add4aec96f',
  "4B-D08": 'fe-29d831004e5a5e4a6304a8a6f66ee7ce',
  "4B-D09": 'fe-0e8f3a1271e778584923eab04f58ca3c',
  "4B-D10": 'fe-3a9fd2fb89e46d27d5dfec351d40d7fb',
  "4B-D11": 'fe-3026a6914020a291b8cd681b301de055',
  "4B-D12": 'fe-dc3add1f84c54cfb4a40c18d5507e8ef',
  "4B-D13": 'fe-410e1cf279703ea8079cdd102e618ce4',
  "4B-D14": 'fe-e71e852df83c24f18439d943625b602d',
  "4B-D15": 'fe-600d57be89434a24607f6dc0701896f8',
  "4B-D16": 'fe-dded3ed74af06693c68ed225d51f6707',
  "4B-D17": 'fe-69329d849f7e44522e319742cf1fb48e',
  "4B-D18": 'fe-5a31c402c9c6a908e91dd0ec4d56c944',
  "4B-D19": 'fe-5cfebbf87f8cc4c6c6cb12e6e3454c72',
  "4B-D20": 'fe-66b3d4b22097704ca389f7c0791817d0',
  "4B-D21": 'fe-d343d2ddcf3f8405a9ae750f1e373c71',
  "4B-D22": 'fe-0ffe330669a92c00cf5c7bc491bf24ec',
  "4B-D23": 'fe-7b056c5e941adb4ce3186078f5ac64b0',
  "4B-D24": 'fe-d10d98b943886fa9d9a8dad35b82495d',
  "4B-D25": 'fe-2654300030062852de0f04d6457d294e',
  "4B-D26": 'fe-b9ac401da668fa71a1ac413324bc11b5',
  "4B-D27": 'fe-8ce309b23866cbf01298f0ccd40bf154',
});

/**
 * Mapa explícito y versionado de alias históricos emitidos en P11-B
 * (`${ejercicioId}:p${pasoOrden}` -> `pasoId` estable).
 */
export const ALIAS_PASOS_LEGADOS_P11B: Readonly<Record<string, string>> = Object.freeze({
  "P6-001:p1": 'op:P6-001:s-fcc29b51431c',
  "P6-001:p2": 'op:P6-001:s-c30934b7e388',
  "P6-001:p3": 'op:P6-001:s-8a0a475c4ea8',
  "P6-002:p1": 'op:P6-002:s-f914d498e33d',
  "P6-002:p2": 'op:P6-002:s-379d379e5949',
  "P6-003:p1": 'op:P6-003:s-52026f080a4a',
  "P6-003:p2": 'op:P6-003:s-1174572fad02',
  "P6-004:p1": 'op:P6-004:s-796996bf5770',
  "P6-004:p2": 'op:P6-004:s-90c8111d320c',
  "P6-004:p3": 'op:P6-004:s-3ab4d869f878',
  "P6-005:p1": 'op:P6-005:s-33ebde5396b3',
  "P6-005:p2": 'op:P6-005:s-0dcd9624f914',
  "P6-006:p1": 'op:P6-006:s-8ec4478067d1',
  "P6-006:p2": 'op:P6-006:s-d8b168aec3b9',
  "P6-007:p1": 'op:P6-007:s-48a6ed04ee66',
  "P6-007:p2": 'op:P6-007:s-056d6f857572',
  "P6-008:p1": 'op:P6-008:s-fc902ba04def',
  "P6-008:p2": 'op:P6-008:s-1fc4bfc5fee1',
  "P6-009:p1": 'op:P6-009:s-e7415eee355f',
  "P6-009:p2": 'op:P6-009:s-5596181e53bb',
  "P6-010:p1": 'op:P6-010:s-e93f6185e3d2',
  "P6-010:p2": 'op:P6-010:s-1e692056e97a',
  "P6-011:p1": 'op:P6-011:s-4dccadbb7456',
  "P6-011:p2": 'op:P6-011:s-4c237ae5c4ba',
  "P6-012:p1": 'op:P6-012:s-86a320b6d787',
  "P6-012:p2": 'op:P6-012:s-aa5d91026e1e',
  "P6-013:p1": 'op:P6-013:s-e5eb76cdba94',
  "P6-013:p2": 'op:P6-013:s-52810f288fa2',
  "P6-013:p3": 'op:P6-013:s-641598f082aa',
  "P6-014:p1": 'op:P6-014:s-1ff719e15414',
  "P6-014:p2": 'op:P6-014:s-73152ce8b835',
  "P6-015:p1": 'op:P6-015:s-014ea9dee0a5',
  "P6-015:p2": 'op:P6-015:s-32a6f4833726',
  "P6-016:p1": 'op:P6-016:s-761b737319b9',
  "P6-016:p2": 'op:P6-016:s-b2fcd016ac4a',
  "P6-016:p3": 'op:P6-016:s-b48a06f15a10',
  "P6-017:p1": 'op:P6-017:s-c0d370b9073a',
  "P6-017:p2": 'op:P6-017:s-2b2720af73c0',
  "P6-018:p1": 'op:P6-018:s-e1b1535600f1',
  "P6-018:p2": 'op:P6-018:s-d92cfa5ed16f',
  "P6-019:p1": 'op:P6-019:s-4441a9836708',
  "P6-019:p2": 'op:P6-019:s-b8857611f354',
  "P6-020:p1": 'op:P6-020:s-940f16fdb34e',
  "P6-020:p2": 'op:P6-020:s-3f0d07d69bc1',
  "P6-021:p1": 'op:P6-021:s-bb188431557e',
  "P6-021:p2": 'op:P6-021:s-455bf4a65a86',
  "P6-022:p1": 'op:P6-022:s-185c884319f5',
  "P6-022:p2": 'op:P6-022:s-31e6f66b9731',
  "P6-023:p1": 'op:P6-023:s-f9d0fe208934',
  "P6-023:p2": 'op:P6-023:s-a7ed30f1c902',
  "P6-024:p1": 'op:P6-024:s-480547e4f909',
  "P6-024:p2": 'op:P6-024:s-1cfa89c2c53c',
  "P6-025:p1": 'op:P6-025:s-db928f884f7f',
  "P6-025:p2": 'op:P6-025:s-7e5e66bba295',
  "P6-025:p3": 'op:P6-025:s-a39ddb02e9bf',
  "P6-026:p1": 'op:P6-026:s-b9a5cda87dd8',
  "P6-026:p2": 'op:P6-026:s-825210848098',
  "P6-027:p1": 'op:P6-027:s-4b649b6857b4',
  "P6-027:p2": 'op:P6-027:s-960d367326ba',
  "P6-028:p1": 'op:P6-028:s-7c5b83b4fc00',
  "P6-028:p2": 'op:P6-028:s-11c746438497',
  "P6-028:p3": 'op:P6-028:s-bc873bea2474',
  "P6-029:p1": 'op:P6-029:s-538ae3ea9375',
  "P6-029:p2": 'op:P6-029:s-d023bd121030',
  "P6-030:p1": 'op:P6-030:s-18a9be5179bb',
  "P6-030:p2": 'op:P6-030:s-21ffb7a8b6f2',
  "P6-031:p1": 'op:P6-031:s-8fbb349bf4b9',
  "P6-031:p2": 'op:P6-031:s-6175bcdfa2fd',
  "P6-032:p1": 'op:P6-032:s-05baca632b6c',
  "P6-032:p2": 'op:P6-032:s-9d085fc316c1',
  "P6-033:p1": 'op:P6-033:s-fa0093480bde',
  "P6-033:p2": 'op:P6-033:s-d631933c89fe',
  "P6-034:p1": 'op:P6-034:s-e07e7a407b7d',
  "P6-034:p2": 'op:P6-034:s-def0bef12420',
  "P6-035:p1": 'op:P6-035:s-cfef286775d5',
  "P6-035:p2": 'op:P6-035:s-b66ffb42e078',
  "P6-036:p1": 'op:P6-036:s-1760f0a03304',
  "P6-036:p2": 'op:P6-036:s-202938143873',
  "P6-037:p1": 'op:P6-037:s-a99f4f66e8cc',
  "P6-037:p2": 'op:P6-037:s-9fb54154b366',
  "P6-037:p3": 'op:P6-037:s-2868f06c4c18',
  "P6-038:p1": 'op:P6-038:s-75eb1d075a61',
  "P6-038:p2": 'op:P6-038:s-43750f07dc21',
  "P6-039:p1": 'op:P6-039:s-99b17db615fa',
  "P6-039:p2": 'op:P6-039:s-680af8b74dea',
  "P6-040:p1": 'op:P6-040:s-da16d444b21d',
  "P6-040:p2": 'op:P6-040:s-3986c8d91938',
  "P6-040:p3": 'op:P6-040:s-b0ea89ae1166',
  "1ESO-001:p1": 'op:1ESO-001:s-03f4765ea22d',
  "1ESO-001:p2": 'op:1ESO-001:s-80f2b6bf39d3',
  "1ESO-001:p3": 'op:1ESO-001:s-ecfb75aa9fb8',
  "1ESO-002:p1": 'op:1ESO-002:s-60d60a580ad5',
  "1ESO-002:p2": 'op:1ESO-002:s-df3e26c20007',
  "1ESO-002:p3": 'op:1ESO-002:s-39e7f28bb9e7',
  "1ESO-003:p1": 'op:1ESO-003:s-a7ae1da3eb60',
  "1ESO-003:p2": 'op:1ESO-003:s-e9a2cc776608',
  "1ESO-003:p3": 'op:1ESO-003:s-f914da8d42f3',
  "1ESO-004:p1": 'op:1ESO-004:s-b704ecf16140',
  "1ESO-004:p2": 'op:1ESO-004:s-51c4de211090',
  "1ESO-005:p1": 'op:1ESO-005:s-2237ccae144d',
  "1ESO-005:p2": 'op:1ESO-005:s-447a67138533',
  "1ESO-006:p1": 'op:1ESO-006:s-3e6ffc943875',
  "1ESO-006:p2": 'op:1ESO-006:s-1b632e7d1311',
  "1ESO-006:p3": 'op:1ESO-006:s-bf27b9b00bc1',
  "1ESO-007:p1": 'op:1ESO-007:s-2233c6f4c97c',
  "1ESO-007:p2": 'op:1ESO-007:s-e03e9bc7489b',
  "1ESO-008:p1": 'op:1ESO-008:s-ed7d5e36fd0b',
  "1ESO-008:p2": 'op:1ESO-008:s-cb456404a691',
  "1ESO-009:p1": 'op:1ESO-009:s-8b52bf53e4c8',
  "1ESO-009:p2": 'op:1ESO-009:s-e659594176b7',
  "1ESO-010:p1": 'op:1ESO-010:s-56016b2a2e57',
  "1ESO-010:p2": 'op:1ESO-010:s-82c018695d1b',
  "1ESO-010:p3": 'op:1ESO-010:s-be7b03e7850c',
  "1ESO-011:p1": 'op:1ESO-011:s-119fe5a38627',
  "1ESO-011:p2": 'op:1ESO-011:s-b47027bb143d',
  "1ESO-011:p3": 'op:1ESO-011:s-f38c178ab76b',
  "1ESO-012:p1": 'op:1ESO-012:s-202afc81b29f',
  "1ESO-012:p2": 'op:1ESO-012:s-a6dfe9249d79',
  "1ESO-013:p1": 'op:1ESO-013:s-a0cb2b7dc536',
  "1ESO-013:p2": 'op:1ESO-013:s-3a3276fa2e3a',
  "1ESO-014:p1": 'op:1ESO-014:s-5b509c85c960',
  "1ESO-014:p2": 'op:1ESO-014:s-cf61b70c919e',
  "1ESO-014:p3": 'op:1ESO-014:s-4d70079ac444',
  "1ESO-015:p1": 'op:1ESO-015:s-28badedf5850',
  "1ESO-015:p2": 'op:1ESO-015:s-8f499b15a5dd',
  "1ESO-016:p1": 'op:1ESO-016:s-ca70250a7dd2',
  "1ESO-016:p2": 'op:1ESO-016:s-fcbf2f14cffa',
  "1ESO-017:p1": 'op:1ESO-017:s-2965d808b1a1',
  "1ESO-017:p2": 'op:1ESO-017:s-14052a8f9812',
  "1ESO-018:p1": 'op:1ESO-018:s-e7f3eb707a0e',
  "1ESO-018:p2": 'op:1ESO-018:s-4d93615b5ff8',
  "1ESO-018:p3": 'op:1ESO-018:s-91cdaaf55f96',
  "1ESO-019:p1": 'op:1ESO-019:s-6c2538becb8d',
  "1ESO-019:p2": 'op:1ESO-019:s-6e32777ed001',
  "1ESO-020:p1": 'op:1ESO-020:s-d69c8d0c7ff1',
  "1ESO-020:p2": 'op:1ESO-020:s-666cd46d6b8b',
  "1ESO-021:p1": 'op:1ESO-021:s-2c058c0c7d87',
  "1ESO-021:p2": 'op:1ESO-021:s-2987b381c0e3',
  "1ESO-022:p1": 'op:1ESO-022:s-fe3e49062cd5',
  "1ESO-022:p2": 'op:1ESO-022:s-162512d9bed7',
  "1ESO-022:p3": 'op:1ESO-022:s-c900e44236ef',
  "1ESO-023:p1": 'op:1ESO-023:s-889166c13896',
  "1ESO-023:p2": 'op:1ESO-023:s-697be33b655e',
  "1ESO-024:p1": 'op:1ESO-024:s-063ae9bd6361',
  "1ESO-024:p2": 'op:1ESO-024:s-1fcaff6852a4',
  "1ESO-025:p1": 'op:1ESO-025:s-1e3f08500f29',
  "1ESO-025:p2": 'op:1ESO-025:s-600f0c50c235',
  "1ESO-026:p1": 'op:1ESO-026:s-109b9d39690a',
  "1ESO-026:p2": 'op:1ESO-026:s-31bbe638bf09',
  "1ESO-026:p3": 'op:1ESO-026:s-5071ae2342e0',
  "1ESO-027:p1": 'op:1ESO-027:s-a0aeb680d4a4',
  "1ESO-027:p2": 'op:1ESO-027:s-d166f8162d01',
  "1ESO-027:p3": 'op:1ESO-027:s-297d68e8049c',
  "1ESO-028:p1": 'op:1ESO-028:s-077ae0d9d6c1',
  "1ESO-028:p2": 'op:1ESO-028:s-4ee16bd99d1d',
  "1ESO-029:p1": 'op:1ESO-029:s-efb9df0e3515',
  "1ESO-029:p2": 'op:1ESO-029:s-b48f0d3f79f3',
  "1ESO-030:p1": 'op:1ESO-030:s-ab5d25b583de',
  "1ESO-030:p2": 'op:1ESO-030:s-e884e2914c91',
  "1ESO-030:p3": 'op:1ESO-030:s-a6bedc04fc44',
  "1ESO-031:p1": 'op:1ESO-031:s-3602813274db',
  "1ESO-031:p2": 'op:1ESO-031:s-832ceae5a991',
  "1ESO-032:p1": 'op:1ESO-032:s-8101d0108995',
  "1ESO-032:p2": 'op:1ESO-032:s-f7871a70817d',
  "1ESO-033:p1": 'op:1ESO-033:s-4c9155257b64',
  "1ESO-033:p2": 'op:1ESO-033:s-a21af6933e6e',
  "1ESO-034:p1": 'op:1ESO-034:s-56d582e077bb',
  "1ESO-034:p2": 'op:1ESO-034:s-3196362ae5d3',
  "1ESO-034:p3": 'op:1ESO-034:s-d32a66e1115d',
  "1ESO-035:p1": 'op:1ESO-035:s-b1097d14dbe5',
  "1ESO-035:p2": 'op:1ESO-035:s-bfbb0816f6d0',
  "1ESO-036:p1": 'op:1ESO-036:s-dc1e395606d2',
  "1ESO-036:p2": 'op:1ESO-036:s-a0e39fd82614',
  "1ESO-037:p1": 'op:1ESO-037:s-90789a60a77e',
  "1ESO-037:p2": 'op:1ESO-037:s-07b340be1070',
  "1ESO-038:p1": 'op:1ESO-038:s-cfaf65fbf6e8',
  "1ESO-038:p2": 'op:1ESO-038:s-3d0b1902426b',
  "1ESO-038:p3": 'op:1ESO-038:s-12d5188387a7',
  "1ESO-039:p1": 'op:1ESO-039:s-5902a90f49a0',
  "1ESO-039:p2": 'op:1ESO-039:s-fdb3c6f16c15',
  "1ESO-040:p1": 'op:1ESO-040:s-174b7748fdf9',
  "1ESO-040:p2": 'op:1ESO-040:s-25ce1934b5d9',
  "1ESO-041:p1": 'op:1ESO-041:s-36d9db864074',
  "1ESO-041:p2": 'op:1ESO-041:s-cf65acb36576',
  "1ESO-042:p1": 'op:1ESO-042:s-ff33936f83e9',
  "1ESO-042:p2": 'op:1ESO-042:s-6d0cbca7c0df',
  "1ESO-042:p3": 'op:1ESO-042:s-fa650eedcd31',
  "1ESO-043:p1": 'op:1ESO-043:s-fc378ba29901',
  "1ESO-043:p2": 'op:1ESO-043:s-71a5d5fdfe41',
  "1ESO-043:p3": 'op:1ESO-043:s-917cd4228f7c',
  "1ESO-044:p1": 'op:1ESO-044:s-a234f01f5506',
  "1ESO-044:p2": 'op:1ESO-044:s-5fa9dd8a3167',
  "1ESO-045:p1": 'op:1ESO-045:s-e211624d71b9',
  "1ESO-045:p2": 'op:1ESO-045:s-f8fdf84cf632',
  "1ESO-046:p1": 'op:1ESO-046:s-f48a777b7d51',
  "1ESO-046:p2": 'op:1ESO-046:s-cc456f3995bf',
  "1ESO-046:p3": 'op:1ESO-046:s-9c63bc400698',
  "1ESO-047:p1": 'op:1ESO-047:s-ce8ae225b161',
  "1ESO-047:p2": 'op:1ESO-047:s-c978ab31724c',
  "1ESO-048:p1": 'op:1ESO-048:s-b304aacbcacd',
  "1ESO-048:p2": 'op:1ESO-048:s-0fd51cf971d2',
  "1ESO-049:p1": 'op:1ESO-049:s-07f91670d9ee',
  "1ESO-049:p2": 'op:1ESO-049:s-68f8315295e9',
  "1ESO-050:p1": 'op:1ESO-050:s-3e8f0062d6c5',
  "1ESO-050:p2": 'op:1ESO-050:s-fd2ea386100d',
  "1ESO-050:p3": 'op:1ESO-050:s-e8ccefc99289',
  "1ESO-051:p1": 'op:1ESO-051:s-db24f0404ba3',
  "1ESO-051:p2": 'op:1ESO-051:s-8920d2f6d084',
  "1ESO-052:p1": 'op:1ESO-052:s-7e15b7213be0',
  "1ESO-052:p2": 'op:1ESO-052:s-bcd9f841ef58',
  "1ESO-053:p1": 'op:1ESO-053:s-af1880eb78db',
  "1ESO-053:p2": 'op:1ESO-053:s-447a67138533',
  "1ESO-054:p1": 'op:1ESO-054:s-7ab732746446',
  "1ESO-054:p2": 'op:1ESO-054:s-5f87fe186eb5',
  "1ESO-054:p3": 'op:1ESO-054:s-092466f9501b',
  "1ESO-055:p1": 'op:1ESO-055:s-a25812ed1fe1',
  "1ESO-055:p2": 'op:1ESO-055:s-a12ac511009e',
  "1ESO-056:p1": 'op:1ESO-056:s-a600f0a4cac2',
  "1ESO-056:p2": 'op:1ESO-056:s-c9fb65d0c075',
  "1ESO-057:p1": 'op:1ESO-057:s-4d1f194e3982',
  "1ESO-057:p2": 'op:1ESO-057:s-dd46dff10865',
  "1ESO-058:p1": 'op:1ESO-058:s-ee0f69597e01',
  "1ESO-058:p2": 'op:1ESO-058:s-f5c8850f1d32',
  "1ESO-058:p3": 'op:1ESO-058:s-68ce1143d331',
  "1ESO-059:p1": 'op:1ESO-059:s-f65c4e496526',
  "1ESO-059:p2": 'op:1ESO-059:s-3d3a7c1ede4e',
  "1ESO-059:p3": 'op:1ESO-059:s-70e03a5c459a',
  "1ESO-060:p1": 'op:1ESO-060:s-1e2197358e92',
  "1ESO-060:p2": 'op:1ESO-060:s-a1f93172967b',
  "1ESO-061:p1": 'op:1ESO-061:s-6125a86db12a',
  "1ESO-061:p2": 'op:1ESO-061:s-b5c086d86b7e',
  "1ESO-062:p1": 'op:1ESO-062:s-7c46b2b7141f',
  "1ESO-062:p2": 'op:1ESO-062:s-ef94f141c3c0',
  "1ESO-062:p3": 'op:1ESO-062:s-92e07ff1c1bb',
  "1ESO-063:p1": 'op:1ESO-063:s-681b0c23fedf',
  "1ESO-063:p2": 'op:1ESO-063:s-854255adf9ce',
  "1ESO-064:p1": 'op:1ESO-064:s-c039967efe64',
  "1ESO-064:p2": 'op:1ESO-064:s-a26863cc6b84',
  "1ESO-065:p1": 'op:1ESO-065:s-513af04190a2',
  "1ESO-065:p2": 'op:1ESO-065:s-1400b55b7be6',
  "1ESO-066:p1": 'op:1ESO-066:s-015789abb0a0',
  "1ESO-066:p2": 'op:1ESO-066:s-1e80a8a0d8ee',
  "1ESO-066:p3": 'op:1ESO-066:s-96d7f74a26e0',
  "1ESO-067:p1": 'op:1ESO-067:s-2ae24514b06d',
  "1ESO-067:p2": 'op:1ESO-067:s-a04d5eed40e1',
  "1ESO-068:p1": 'op:1ESO-068:s-9979b55fa804',
  "1ESO-068:p2": 'op:1ESO-068:s-4d1938b17b4b',
  "1ESO-069:p1": 'op:1ESO-069:s-4cf3ca74f7c2',
  "1ESO-069:p2": 'op:1ESO-069:s-2eb5a40f8504',
  "1ESO-070:p1": 'op:1ESO-070:s-448432312a3e',
  "1ESO-070:p2": 'op:1ESO-070:s-816326e6dc1a',
  "1ESO-070:p3": 'op:1ESO-070:s-492874228bd7',
  "1ESO-071:p1": 'op:1ESO-071:s-658984ba7719',
  "1ESO-071:p2": 'op:1ESO-071:s-e31c3ed75f87',
  "1ESO-072:p1": 'op:1ESO-072:s-96fc879bfbd5',
  "1ESO-072:p2": 'op:1ESO-072:s-59986e0eaa23',
  "1ESO-073:p1": 'op:1ESO-073:s-817004804241',
  "1ESO-073:p2": 'op:1ESO-073:s-f67fca72edea',
  "1ESO-074:p1": 'op:1ESO-074:s-cb632dff2977',
  "1ESO-074:p2": 'op:1ESO-074:s-2855c89f202e',
  "1ESO-074:p3": 'op:1ESO-074:s-610ee4cf47d7',
  "1ESO-075:p1": 'op:1ESO-075:s-6a982b97fb10',
  "1ESO-075:p2": 'op:1ESO-075:s-a7e96c5efaf6',
  "1ESO-075:p3": 'op:1ESO-075:s-824deef865c5',
  "1ESO-076:p1": 'op:1ESO-076:s-a6b809c6283b',
  "1ESO-076:p2": 'op:1ESO-076:s-7391a3cc36dd',
  "1ESO-077:p1": 'op:1ESO-077:s-7a892e8fc85a',
  "1ESO-077:p2": 'op:1ESO-077:s-556ff57a4621',
  "1ESO-078:p1": 'op:1ESO-078:s-fcdb7c5cce6d',
  "1ESO-078:p2": 'op:1ESO-078:s-2d8b15df1032',
  "1ESO-078:p3": 'op:1ESO-078:s-d6411bc31790',
  "1ESO-079:p1": 'op:1ESO-079:s-2532f6fa780f',
  "1ESO-079:p2": 'op:1ESO-079:s-854255adf9ce',
  "1ESO-080:p1": 'op:1ESO-080:s-c113fc6aff95',
  "1ESO-080:p2": 'op:1ESO-080:s-6b2c130d67d9',
  "1ESO-081:p1": 'op:1ESO-081:s-9003cc6bcaf5',
  "1ESO-081:p2": 'op:1ESO-081:s-e2878c5e4f39',
  "1ESO-082:p1": 'op:1ESO-082:s-365a81613b05',
  "1ESO-082:p2": 'op:1ESO-082:s-1d02fa301ba0',
  "1ESO-082:p3": 'op:1ESO-082:s-f4c3c5ab94e2',
  "1ESO-083:p1": 'op:1ESO-083:s-318ae9d13b14',
  "1ESO-083:p2": 'op:1ESO-083:s-b09a57942d35',
  "1ESO-084:p1": 'op:1ESO-084:s-879e7a6274d7',
  "1ESO-084:p2": 'op:1ESO-084:s-e101af6ea9b0',
  "1ESO-085:p1": 'op:1ESO-085:s-85ba71010523',
  "1ESO-085:p2": 'op:1ESO-085:s-64dd694b4bd0',
  "1ESO-086:p1": 'op:1ESO-086:s-b12e4edcdaf6',
  "1ESO-086:p2": 'op:1ESO-086:s-fde28ed15a3b',
  "1ESO-086:p3": 'op:1ESO-086:s-ee5d2f07c0fa',
  "1ESO-087:p1": 'op:1ESO-087:s-41cb97de914b',
  "1ESO-087:p2": 'op:1ESO-087:s-03db898f4231',
  "1ESO-088:p1": 'op:1ESO-088:s-5bd908584032',
  "1ESO-088:p2": 'op:1ESO-088:s-1a517c0449e4',
  "1ESO-089:p1": 'op:1ESO-089:s-a217f89cd43b',
  "1ESO-089:p2": 'op:1ESO-089:s-0971921d5bf9',
  "1ESO-090:p1": 'op:1ESO-090:s-3fef821e38c2',
  "1ESO-090:p2": 'op:1ESO-090:s-0fa89d3dad88',
  "1ESO-090:p3": 'op:1ESO-090:s-3c0c4f619fbf',
  "1ESO-091:p1": 'op:1ESO-091:s-ae41e985e087',
  "1ESO-091:p2": 'op:1ESO-091:s-8cc40f649cf2',
  "1ESO-091:p3": 'op:1ESO-091:s-09ad536c4e12',
  "1ESO-092:p1": 'op:1ESO-092:s-a95b03cb2299',
  "1ESO-092:p2": 'op:1ESO-092:s-48f8e90cb78b',
  "1ESO-093:p1": 'op:1ESO-093:s-bda1592df54d',
  "1ESO-093:p2": 'op:1ESO-093:s-0c62f736d005',
  "1ESO-094:p1": 'op:1ESO-094:s-e3423aefa031',
  "1ESO-094:p2": 'op:1ESO-094:s-1b675d5ac71f',
  "1ESO-094:p3": 'op:1ESO-094:s-e3141db2e5d1',
  "1ESO-095:p1": 'op:1ESO-095:s-1cba0c23670c',
  "1ESO-095:p2": 'op:1ESO-095:s-b4c53c396fcc',
  "1ESO-096:p1": 'op:1ESO-096:s-e16f19687b45',
  "1ESO-096:p2": 'op:1ESO-096:s-30fce0eb34de',
  "1ESO-097:p1": 'op:1ESO-097:s-9f66664ad353',
  "1ESO-097:p2": 'op:1ESO-097:s-0f460a24d809',
  "1ESO-098:p1": 'op:1ESO-098:s-b60a8167dc01',
  "1ESO-098:p2": 'op:1ESO-098:s-1fbafa91be1d',
  "1ESO-098:p3": 'op:1ESO-098:s-b45d5d468ed6',
  "1ESO-099:p1": 'op:1ESO-099:s-713a2cb2c177',
  "1ESO-099:p2": 'op:1ESO-099:s-ef3724cb3982',
  "1ESO-100:p1": 'op:1ESO-100:s-cffc8e98aaae',
  "1ESO-100:p2": 'op:1ESO-100:s-83a417a6522b',
  "2ESO-001:p1": 'op:2ESO-001:s-639ea058318b',
  "2ESO-001:p2": 'op:2ESO-001:s-cabb33156df2',
  "2ESO-001:p3": 'op:2ESO-001:s-cab4c41ef83c',
  "2ESO-002:p1": 'op:2ESO-002:s-dccaf04fbce2',
  "2ESO-002:p2": 'op:2ESO-002:s-da9537b25599',
  "2ESO-002:p3": 'op:2ESO-002:s-2681fff2427c',
  "2ESO-003:p1": 'op:2ESO-003:s-75b4f1c27988',
  "2ESO-003:p2": 'op:2ESO-003:s-774e8c565a71',
  "2ESO-004:p1": 'op:2ESO-004:s-d663c145a7c6',
  "2ESO-005:p1": 'op:2ESO-005:s-b891dffa377d',
  "2ESO-005:p2": 'op:2ESO-005:s-d6185ca36947',
  "2ESO-005:p3": 'op:2ESO-005:s-065156d9e416',
  "2ESO-006:p1": 'op:2ESO-006:s-486d48bea840',
  "2ESO-006:p2": 'op:2ESO-006:s-220ce4ad880f',
  "2ESO-007:p1": 'op:2ESO-007:s-874f8b9df21e',
  "2ESO-007:p2": 'op:2ESO-007:s-b996008f401d',
  "2ESO-008:p1": 'op:2ESO-008:s-8f2f25c99c0d',
  "2ESO-008:p2": 'op:2ESO-008:s-8f7e936eb88a',
  "2ESO-009:p1": 'op:2ESO-009:s-dc563d46be77',
  "2ESO-009:p2": 'op:2ESO-009:s-d638f86bbd62',
  "2ESO-010:p1": 'op:2ESO-010:s-91c187f18778',
  "2ESO-010:p2": 'op:2ESO-010:s-2ab3c525c5b6',
  "2ESO-011:p1": 'op:2ESO-011:s-41f297687d9f',
  "2ESO-011:p2": 'op:2ESO-011:s-1d67989f87f8',
  "2ESO-012:p1": 'op:2ESO-012:s-5bfce94b3561',
  "2ESO-012:p2": 'op:2ESO-012:s-4f9f1f72db6c',
  "2ESO-013:p1": 'op:2ESO-013:s-2e7470ee54aa',
  "2ESO-013:p2": 'op:2ESO-013:s-d915b5a45970',
  "2ESO-014:p1": 'op:2ESO-014:s-318ed54b58d9',
  "2ESO-014:p2": 'op:2ESO-014:s-9256fb336409',
  "2ESO-015:p1": 'op:2ESO-015:s-338695f6d464',
  "2ESO-016:p1": 'op:2ESO-016:s-4ce944ef3aaf',
  "2ESO-016:p2": 'op:2ESO-016:s-c46568dea9e0',
  "2ESO-017:p1": 'op:2ESO-017:s-320f43037632',
  "2ESO-017:p2": 'op:2ESO-017:s-568e10a84589',
  "2ESO-017:p3": 'op:2ESO-017:s-19b9e71b8903',
  "2ESO-018:p1": 'op:2ESO-018:s-d93f7b53f660',
  "2ESO-018:p2": 'op:2ESO-018:s-7b1fe9a7d13a',
  "2ESO-019:p1": 'op:2ESO-019:s-1f2abf1613db',
  "2ESO-019:p2": 'op:2ESO-019:s-6214753f96fa',
  "2ESO-020:p1": 'op:2ESO-020:s-28d948472319',
  "2ESO-020:p2": 'op:2ESO-020:s-ff5badaed811',
  "2ESO-021:p1": 'op:2ESO-021:s-ec26561fe115',
  "2ESO-021:p2": 'op:2ESO-021:s-c77f51291ef8',
  "2ESO-021:p3": 'op:2ESO-021:s-522968518f65',
  "2ESO-022:p1": 'op:2ESO-022:s-cf01beed8931',
  "2ESO-022:p2": 'op:2ESO-022:s-90fe286939fc',
  "2ESO-023:p1": 'op:2ESO-023:s-80df55079a1f',
  "2ESO-023:p2": 'op:2ESO-023:s-97e4e1a8c138',
  "2ESO-024:p1": 'op:2ESO-024:s-e843aa37e2ae',
  "2ESO-024:p2": 'op:2ESO-024:s-528eebe3f724',
  "2ESO-025:p1": 'op:2ESO-025:s-f261cfaa5d23',
  "2ESO-025:p2": 'op:2ESO-025:s-1de2c7979a17',
  "2ESO-026:p1": 'op:2ESO-026:s-a51188f5aecb',
  "2ESO-026:p2": 'op:2ESO-026:s-23d6053f4e7f',
  "2ESO-027:p1": 'op:2ESO-027:s-ed9034a3e84a',
  "2ESO-027:p2": 'op:2ESO-027:s-d8e9258577c0',
  "2ESO-028:p1": 'op:2ESO-028:s-15784e7c813f',
  "2ESO-028:p2": 'op:2ESO-028:s-4b075a26a2d3',
  "2ESO-029:p1": 'op:2ESO-029:s-fce1a1779fed',
  "2ESO-029:p2": 'op:2ESO-029:s-dfd7d8c6115c',
  "2ESO-030:p1": 'op:2ESO-030:s-d80e81f873f0',
  "2ESO-030:p2": 'op:2ESO-030:s-7eee03bb9c83',
  "2ESO-031:p1": 'op:2ESO-031:s-70fb9eeb3c4e',
  "2ESO-032:p1": 'op:2ESO-032:s-3c9723a95763',
  "2ESO-032:p2": 'op:2ESO-032:s-3e1807fa03fa',
  "2ESO-033:p1": 'op:2ESO-033:s-56dc245f9e1a',
  "2ESO-033:p2": 'op:2ESO-033:s-ee9f4af1ac62',
  "2ESO-033:p3": 'op:2ESO-033:s-c8e63f0b79c9',
  "2ESO-034:p1": 'op:2ESO-034:s-349d9fd174e9',
  "2ESO-034:p2": 'op:2ESO-034:s-d3d5c965d9b0',
  "2ESO-035:p1": 'op:2ESO-035:s-2cfd8e8dba7f',
  "2ESO-035:p2": 'op:2ESO-035:s-b38d5695c2fe',
  "2ESO-036:p1": 'op:2ESO-036:s-57c54da5f068',
  "2ESO-036:p2": 'op:2ESO-036:s-5045f8ad03ce',
  "2ESO-037:p1": 'op:2ESO-037:s-e6e9646103e3',
  "2ESO-037:p2": 'op:2ESO-037:s-94aae3fdea2d',
  "2ESO-037:p3": 'op:2ESO-037:s-b567410e03f0',
  "2ESO-038:p1": 'op:2ESO-038:s-6f60fe599159',
  "2ESO-038:p2": 'op:2ESO-038:s-3b3ab2ff672b',
  "2ESO-039:p1": 'op:2ESO-039:s-b4dd26ad4156',
  "2ESO-039:p2": 'op:2ESO-039:s-1b4b6b671d37',
  "2ESO-040:p1": 'op:2ESO-040:s-32f4833280ba',
  "2ESO-040:p2": 'op:2ESO-040:s-820ddbc7b1c9',
  "2ESO-041:p1": 'op:2ESO-041:s-cee713cd3ecf',
  "2ESO-041:p2": 'op:2ESO-041:s-d140708454f4',
  "2ESO-042:p1": 'op:2ESO-042:s-8a9c427f698a',
  "2ESO-042:p2": 'op:2ESO-042:s-71de4a23a4df',
  "2ESO-043:p1": 'op:2ESO-043:s-fa6099f51fbb',
  "2ESO-043:p2": 'op:2ESO-043:s-5d5cf60f4ad2',
  "2ESO-044:p1": 'op:2ESO-044:s-6d570e61f797',
  "2ESO-044:p2": 'op:2ESO-044:s-d4d4269a25b1',
  "2ESO-045:p1": 'op:2ESO-045:s-fd79e94e6cf5',
  "2ESO-045:p2": 'op:2ESO-045:s-d0c0e16f7ca3',
  "2ESO-046:p1": 'op:2ESO-046:s-25f71e34c055',
  "2ESO-046:p2": 'op:2ESO-046:s-811de1d1717f',
  "2ESO-047:p1": 'op:2ESO-047:s-39f807f71bd5',
  "2ESO-048:p1": 'op:2ESO-048:s-5e3ab61c09d4',
  "2ESO-048:p2": 'op:2ESO-048:s-45e70eea20bf',
  "2ESO-049:p1": 'op:2ESO-049:s-74a7a6d2bb84',
  "2ESO-049:p2": 'op:2ESO-049:s-bfee7b28aacf',
  "2ESO-049:p3": 'op:2ESO-049:s-c154f957c0a6',
  "2ESO-050:p1": 'op:2ESO-050:s-e96ac8a5f608',
  "2ESO-050:p2": 'op:2ESO-050:s-1b1ed64bcc5c',
  "2ESO-051:p1": 'op:2ESO-051:s-ae10ac6cce37',
  "2ESO-051:p2": 'op:2ESO-051:s-6d16c7874677',
  "2ESO-052:p1": 'op:2ESO-052:s-f9f4e83fc2e7',
  "2ESO-052:p2": 'op:2ESO-052:s-c742d2aaa2f6',
  "2ESO-053:p1": 'op:2ESO-053:s-bfd860c98969',
  "2ESO-053:p2": 'op:2ESO-053:s-4802b81b22ad',
  "2ESO-053:p3": 'op:2ESO-053:s-b3a04bc9e17b',
  "2ESO-054:p1": 'op:2ESO-054:s-9f616c2b2ea8',
  "2ESO-054:p2": 'op:2ESO-054:s-493a8853a496',
  "2ESO-055:p1": 'op:2ESO-055:s-fa810ef027b6',
  "2ESO-055:p2": 'op:2ESO-055:s-91c5e037d4df',
  "2ESO-056:p1": 'op:2ESO-056:s-0697461a7474',
  "2ESO-056:p2": 'op:2ESO-056:s-67c3d5196786',
  "2ESO-057:p1": 'op:2ESO-057:s-4f01da2bff04',
  "2ESO-057:p2": 'op:2ESO-057:s-218994ee5050',
  "2ESO-058:p1": 'op:2ESO-058:s-c744485c8723',
  "2ESO-058:p2": 'op:2ESO-058:s-34ce9bf509b1',
  "2ESO-059:p1": 'op:2ESO-059:s-33573c1c06aa',
  "2ESO-059:p2": 'op:2ESO-059:s-33ad8857c050',
  "2ESO-060:p1": 'op:2ESO-060:s-d3e5b263bd08',
  "2ESO-060:p2": 'op:2ESO-060:s-b0c6b14a12d2',
  "2ESO-061:p1": 'op:2ESO-061:s-ad58cdef3168',
  "2ESO-061:p2": 'op:2ESO-061:s-dc0f8d10f86f',
  "2ESO-062:p1": 'op:2ESO-062:s-7f8cbd733e97',
  "2ESO-062:p2": 'op:2ESO-062:s-d2470d6bd9b5',
  "2ESO-063:p1": 'op:2ESO-063:s-2a4ba05f7f70',
  "2ESO-064:p1": 'op:2ESO-064:s-d02c22f2e830',
  "2ESO-064:p2": 'op:2ESO-064:s-93e39bfa1052',
  "2ESO-065:p1": 'op:2ESO-065:s-b0189f72a6f6',
  "2ESO-065:p2": 'op:2ESO-065:s-0906df43daf6',
  "2ESO-065:p3": 'op:2ESO-065:s-ef59c69336ff',
  "2ESO-066:p1": 'op:2ESO-066:s-a14ca82536e9',
  "2ESO-066:p2": 'op:2ESO-066:s-436088a1f7e9',
  "2ESO-067:p1": 'op:2ESO-067:s-4002590ee981',
  "2ESO-067:p2": 'op:2ESO-067:s-fa96eec15b24',
  "2ESO-068:p1": 'op:2ESO-068:s-e304e2e43435',
  "2ESO-068:p2": 'op:2ESO-068:s-2bff648e5ec3',
  "2ESO-069:p1": 'op:2ESO-069:s-33ad953a0d65',
  "2ESO-069:p2": 'op:2ESO-069:s-38333d31b588',
  "2ESO-069:p3": 'op:2ESO-069:s-8d7a2ab75d53',
  "2ESO-070:p1": 'op:2ESO-070:s-d222594aeb6b',
  "2ESO-070:p2": 'op:2ESO-070:s-f960b5797e5f',
  "2ESO-071:p1": 'op:2ESO-071:s-9cd3d34a6a21',
  "2ESO-071:p2": 'op:2ESO-071:s-6c0af6aeeb48',
  "2ESO-072:p1": 'op:2ESO-072:s-95955fe7d26d',
  "2ESO-072:p2": 'op:2ESO-072:s-40715b0c2d8e',
  "2ESO-073:p1": 'op:2ESO-073:s-6adc1c0b4eb6',
  "2ESO-073:p2": 'op:2ESO-073:s-516809b0eed2',
  "2ESO-074:p1": 'op:2ESO-074:s-d23f58162f12',
  "2ESO-074:p2": 'op:2ESO-074:s-577c5f8b9783',
  "2ESO-075:p1": 'op:2ESO-075:s-e80dd9b90227',
  "2ESO-075:p2": 'op:2ESO-075:s-62167039ff08',
  "2ESO-076:p1": 'op:2ESO-076:s-f718e5eca1cc',
  "2ESO-076:p2": 'op:2ESO-076:s-d120815e5560',
  "2ESO-077:p1": 'op:2ESO-077:s-f8fb22680fd6',
  "2ESO-077:p2": 'op:2ESO-077:s-2228712cb4c8',
  "2ESO-078:p1": 'op:2ESO-078:s-ff69ab5d7053',
  "2ESO-078:p2": 'op:2ESO-078:s-a662983a0e08',
  "2ESO-079:p1": 'op:2ESO-079:s-17220335fd7a',
  "2ESO-080:p1": 'op:2ESO-080:s-8bace4d1e94d',
  "2ESO-080:p2": 'op:2ESO-080:s-f3b9981234c8',
  "2ESO-081:p1": 'op:2ESO-081:s-20acc1123a60',
  "2ESO-081:p2": 'op:2ESO-081:s-180916b2788b',
  "2ESO-081:p3": 'op:2ESO-081:s-443d20c7b5f9',
  "2ESO-082:p1": 'op:2ESO-082:s-1c8329bec48c',
  "2ESO-082:p2": 'op:2ESO-082:s-f825f2bda4f5',
  "2ESO-083:p1": 'op:2ESO-083:s-9165a086dbc6',
  "2ESO-083:p2": 'op:2ESO-083:s-59258f31d34f',
  "2ESO-084:p1": 'op:2ESO-084:s-a1c98cf45c0b',
  "2ESO-084:p2": 'op:2ESO-084:s-0d19ec86a994',
  "2ESO-085:p1": 'op:2ESO-085:s-da64fc579626',
  "2ESO-085:p2": 'op:2ESO-085:s-bd63fb7e7635',
  "2ESO-085:p3": 'op:2ESO-085:s-e3eab7a5baf5',
  "2ESO-086:p1": 'op:2ESO-086:s-ea0df7bc1228',
  "2ESO-086:p2": 'op:2ESO-086:s-3b3702ebe832',
  "2ESO-087:p1": 'op:2ESO-087:s-894f89e087c5',
  "2ESO-087:p2": 'op:2ESO-087:s-8166af794d35',
  "2ESO-088:p1": 'op:2ESO-088:s-5eae0671899b',
  "2ESO-088:p2": 'op:2ESO-088:s-f1e0dcb3ddfc',
  "2ESO-089:p1": 'op:2ESO-089:s-ab61a406c4ea',
  "2ESO-089:p2": 'op:2ESO-089:s-f4a38c1b8a46',
  "2ESO-090:p1": 'op:2ESO-090:s-328df08fc7a1',
  "2ESO-090:p2": 'op:2ESO-090:s-2cae6a31eff6',
  "2ESO-091:p1": 'op:2ESO-091:s-e6e6b2b848c9',
  "2ESO-091:p2": 'op:2ESO-091:s-992d3f05ffc1',
  "2ESO-092:p1": 'op:2ESO-092:s-ae0693387367',
  "2ESO-092:p2": 'op:2ESO-092:s-5600f21e6710',
  "2ESO-093:p1": 'op:2ESO-093:s-472886d546b5',
  "2ESO-093:p2": 'op:2ESO-093:s-ecd53d053c2e',
  "2ESO-094:p1": 'op:2ESO-094:s-6dc150b00f88',
  "2ESO-094:p2": 'op:2ESO-094:s-286b2f69838e',
  "2ESO-095:p1": 'op:2ESO-095:s-e168c61ac0dd',
  "2ESO-096:p1": 'op:2ESO-096:s-55a7ef33a376',
  "2ESO-096:p2": 'op:2ESO-096:s-d94115022489',
  "2ESO-097:p1": 'op:2ESO-097:s-8125e6d7f596',
  "2ESO-097:p2": 'op:2ESO-097:s-9b4480bca905',
  "2ESO-097:p3": 'op:2ESO-097:s-ecf868fb7f6e',
  "2ESO-098:p1": 'op:2ESO-098:s-ed4289d7e8a0',
  "2ESO-098:p2": 'op:2ESO-098:s-14cf79ed145c',
  "2ESO-099:p1": 'op:2ESO-099:s-06f0d8f9cb23',
  "2ESO-099:p2": 'op:2ESO-099:s-b3efefd1eeb9',
  "2ESO-100:p1": 'op:2ESO-100:s-2c6e990dbd5b',
  "2ESO-100:p2": 'op:2ESO-100:s-4bd4d2773077',
  "3ESO-001:p1": 'op:3ESO-001:s-7c3733b4931b',
  "3ESO-001:p2": 'op:3ESO-001:s-57470112dd80',
  "3ESO-002:p1": 'op:3ESO-002:s-5833d8a59f7e',
  "3ESO-002:p2": 'op:3ESO-002:s-7bcb04b11232',
  "3ESO-002:p3": 'op:3ESO-002:s-2d3873259802',
  "3ESO-003:p1": 'op:3ESO-003:s-bc7347d37f85',
  "3ESO-004:p1": 'op:3ESO-004:s-414a81a945b8',
  "3ESO-004:p2": 'op:3ESO-004:s-a992e3d75f3b',
  "3ESO-005:p1": 'op:3ESO-005:s-116f86151195',
  "3ESO-006:p1": 'op:3ESO-006:s-88dc1ad6a8d1',
  "3ESO-006:p2": 'op:3ESO-006:s-5689cf66ad45',
  "3ESO-007:p1": 'op:3ESO-007:s-23ee64105093',
  "3ESO-007:p2": 'op:3ESO-007:s-c3905c07ed21',
  "3ESO-008:p1": 'op:3ESO-008:s-62b1fa4989cf',
  "3ESO-009:p1": 'op:3ESO-009:s-a9687767718b',
  "3ESO-009:p2": 'op:3ESO-009:s-37b5160d066e',
  "3ESO-010:p1": 'op:3ESO-010:s-65f3d2c78bb8',
  "3ESO-010:p2": 'op:3ESO-010:s-6e38a80abf36',
  "3ESO-011:p1": 'op:3ESO-011:s-37d23ba868fb',
  "3ESO-012:p1": 'op:3ESO-012:s-a4799062e404',
  "3ESO-012:p2": 'op:3ESO-012:s-7d881f6446d3',
  "3ESO-013:p1": 'op:3ESO-013:s-91b8916550fa',
  "3ESO-013:p2": 'op:3ESO-013:s-8d676ab71580',
  "3ESO-014:p1": 'op:3ESO-014:s-bdebddac94b7',
  "3ESO-015:p1": 'op:3ESO-015:s-8c132c2162ec',
  "3ESO-015:p2": 'op:3ESO-015:s-37faccadb784',
  "3ESO-016:p1": 'op:3ESO-016:s-c75269d6c60c',
  "3ESO-016:p2": 'op:3ESO-016:s-48ad79ff738e',
  "3ESO-017:p1": 'op:3ESO-017:s-f9171e32f2dd',
  "3ESO-018:p1": 'op:3ESO-018:s-c17c14414d17',
  "3ESO-018:p2": 'op:3ESO-018:s-311777ffda3e',
  "3ESO-019:p1": 'op:3ESO-019:s-b07ab00c3609',
  "3ESO-019:p2": 'op:3ESO-019:s-e9d4654755d4',
  "3ESO-020:p1": 'op:3ESO-020:s-4af0e4ddca16',
  "3ESO-021:p1": 'op:3ESO-021:s-b2c1856fdb33',
  "3ESO-021:p2": 'op:3ESO-021:s-d3bc5eca895b',
  "3ESO-022:p1": 'op:3ESO-022:s-2230e76343d7',
  "3ESO-022:p2": 'op:3ESO-022:s-8391d5529c7a',
  "3ESO-023:p1": 'op:3ESO-023:s-17e5ebb8b15a',
  "3ESO-024:p1": 'op:3ESO-024:s-3dca5da770f5',
  "3ESO-024:p2": 'op:3ESO-024:s-24206603ddf7',
  "3ESO-025:p1": 'op:3ESO-025:s-a290d6a0e944',
  "3ESO-025:p2": 'op:3ESO-025:s-7b67a8551a8c',
  "3ESO-026:p1": 'op:3ESO-026:s-52c1fb1d0da9',
  "3ESO-027:p1": 'op:3ESO-027:s-664e84df28a5',
  "3ESO-027:p2": 'op:3ESO-027:s-1a672fc8cc34',
  "3ESO-028:p1": 'op:3ESO-028:s-c268485d6a74',
  "3ESO-028:p2": 'op:3ESO-028:s-171762d3a3f8',
  "3ESO-029:p1": 'op:3ESO-029:s-543435ac329e',
  "3ESO-030:p1": 'op:3ESO-030:s-4c7ba33b9b06',
  "3ESO-030:p2": 'op:3ESO-030:s-6b04b6b5d795',
  "3ESO-031:p1": 'op:3ESO-031:s-f09c0421d073',
  "3ESO-031:p2": 'op:3ESO-031:s-d93177593297',
  "3ESO-032:p1": 'op:3ESO-032:s-a3c65ddbf55d',
  "3ESO-033:p1": 'op:3ESO-033:s-2871561336fe',
  "3ESO-033:p2": 'op:3ESO-033:s-39150e0bb835',
  "3ESO-034:p1": 'op:3ESO-034:s-2072442220d5',
  "3ESO-034:p2": 'op:3ESO-034:s-b10af9d681e7',
  "3ESO-035:p1": 'op:3ESO-035:s-5d2fd864c95e',
  "3ESO-036:p1": 'op:3ESO-036:s-927504e1babd',
  "3ESO-036:p2": 'op:3ESO-036:s-57fc7e5dc0ef',
  "3ESO-037:p1": 'op:3ESO-037:s-22560a15fc75',
  "3ESO-037:p2": 'op:3ESO-037:s-7db731f303e2',
  "3ESO-038:p1": 'op:3ESO-038:s-646a03245eb6',
  "3ESO-039:p1": 'op:3ESO-039:s-8f7a73fb6379',
  "3ESO-039:p2": 'op:3ESO-039:s-ef7e2c253d11',
  "3ESO-040:p1": 'op:3ESO-040:s-daa19a74e886',
  "3ESO-040:p2": 'op:3ESO-040:s-a61a918f7dc3',
  "3ESO-041:p1": 'op:3ESO-041:s-9100926c27c9',
  "3ESO-042:p1": 'op:3ESO-042:s-19af3377d1d6',
  "3ESO-042:p2": 'op:3ESO-042:s-239bd62b351d',
  "3ESO-043:p1": 'op:3ESO-043:s-da61195c149e',
  "3ESO-043:p2": 'op:3ESO-043:s-a539262de101',
  "3ESO-044:p1": 'op:3ESO-044:s-5491cdd0851c',
  "3ESO-045:p1": 'op:3ESO-045:s-fec60ad6b764',
  "3ESO-045:p2": 'op:3ESO-045:s-aeebb66ceb75',
  "3ESO-046:p1": 'op:3ESO-046:s-5002c43cc83b',
  "3ESO-046:p2": 'op:3ESO-046:s-fbf0dc8f3001',
  "3ESO-047:p1": 'op:3ESO-047:s-e307be7848b8',
  "3ESO-048:p1": 'op:3ESO-048:s-fe6585ba8c52',
  "3ESO-048:p2": 'op:3ESO-048:s-37f25e83bb60',
  "3ESO-049:p1": 'op:3ESO-049:s-a7faa6c6421b',
  "3ESO-049:p2": 'op:3ESO-049:s-b44bfb4494d6',
  "3ESO-050:p1": 'op:3ESO-050:s-6b507ba66a66',
  "3ESO-051:p1": 'op:3ESO-051:s-70955dfce63b',
  "3ESO-051:p2": 'op:3ESO-051:s-82d4c97f0452',
  "3ESO-052:p1": 'op:3ESO-052:s-9167aad14892',
  "3ESO-052:p2": 'op:3ESO-052:s-1700bda1d4dc',
  "3ESO-053:p1": 'op:3ESO-053:s-c3dedbc030b2',
  "3ESO-054:p1": 'op:3ESO-054:s-af1b1aefb7ca',
  "3ESO-054:p2": 'op:3ESO-054:s-d4ea88576f16',
  "3ESO-055:p1": 'op:3ESO-055:s-0d90c8767cf9',
  "3ESO-055:p2": 'op:3ESO-055:s-c3905c07ed21',
  "3ESO-056:p1": 'op:3ESO-056:s-df876aebae87',
  "3ESO-057:p1": 'op:3ESO-057:s-0db2ea478f6f',
  "3ESO-057:p2": 'op:3ESO-057:s-98c14972d001',
  "3ESO-058:p1": 'op:3ESO-058:s-6fdc02f3711c',
  "3ESO-058:p2": 'op:3ESO-058:s-d990e6162e9e',
  "3ESO-059:p1": 'op:3ESO-059:s-b85d7eca22af',
  "3ESO-060:p1": 'op:3ESO-060:s-059ff359f416',
  "3ESO-060:p2": 'op:3ESO-060:s-b991583dec77',
  "3ESO-061:p1": 'op:3ESO-061:s-67514889b42a',
  "3ESO-061:p2": 'op:3ESO-061:s-065d12af1525',
  "3ESO-062:p1": 'op:3ESO-062:s-882e4952bca2',
  "3ESO-063:p1": 'op:3ESO-063:s-6e9d2ddc01b3',
  "3ESO-063:p2": 'op:3ESO-063:s-2459bcfee35a',
  "3ESO-064:p1": 'op:3ESO-064:s-dc382dbf4010',
  "3ESO-064:p2": 'op:3ESO-064:s-056a61ab1786',
  "3ESO-065:p1": 'op:3ESO-065:s-e0f290eaff25',
  "3ESO-066:p1": 'op:3ESO-066:s-c0badde36276',
  "3ESO-066:p2": 'op:3ESO-066:s-2557d7180994',
  "3ESO-067:p1": 'op:3ESO-067:s-f81828dae879',
  "3ESO-067:p2": 'op:3ESO-067:s-2ebf6c83e016',
  "3ESO-068:p1": 'op:3ESO-068:s-c8489f5297cd',
  "3ESO-069:p1": 'op:3ESO-069:s-a86c749fb1f1',
  "3ESO-069:p2": 'op:3ESO-069:s-fce89bdf206e',
  "3ESO-070:p1": 'op:3ESO-070:s-39a8c2df4246',
  "3ESO-070:p2": 'op:3ESO-070:s-c3573b881d9d',
  "3ESO-071:p1": 'op:3ESO-071:s-5d0172ddcff8',
  "3ESO-072:p1": 'op:3ESO-072:s-2cfb9e7b2752',
  "3ESO-072:p2": 'op:3ESO-072:s-b991583dec77',
  "3ESO-073:p1": 'op:3ESO-073:s-2edadc2dbf86',
  "3ESO-073:p2": 'op:3ESO-073:s-4a96a2d1c536',
  "3ESO-074:p1": 'op:3ESO-074:s-37fe441ad67d',
  "3ESO-075:p1": 'op:3ESO-075:s-3cacbb15bd1b',
  "3ESO-075:p2": 'op:3ESO-075:s-ee8c976ab909',
  "3ESO-076:p1": 'op:3ESO-076:s-d0b0041c13e8',
  "3ESO-076:p2": 'op:3ESO-076:s-ab2ad84b3bbd',
  "3ESO-077:p1": 'op:3ESO-077:s-317a7a872918',
  "3ESO-078:p1": 'op:3ESO-078:s-697079826cee',
  "3ESO-078:p2": 'op:3ESO-078:s-9f173388854b',
  "3ESO-079:p1": 'op:3ESO-079:s-c379aab80d6f',
  "3ESO-079:p2": 'op:3ESO-079:s-7e01418f6f13',
  "3ESO-080:p1": 'op:3ESO-080:s-6a07bba2a23a',
  "3ESO-081:p1": 'op:3ESO-081:s-44ace71f5db5',
  "3ESO-081:p2": 'op:3ESO-081:s-004ff4697225',
  "3ESO-082:p1": 'op:3ESO-082:s-2b47d30c971f',
  "3ESO-082:p2": 'op:3ESO-082:s-85a59fb66a88',
  "3ESO-083:p1": 'op:3ESO-083:s-6f47ec04160a',
  "3ESO-084:p1": 'op:3ESO-084:s-b0d513571c9b',
  "3ESO-084:p2": 'op:3ESO-084:s-23f430c37cf8',
  "3ESO-085:p1": 'op:3ESO-085:s-db54580f6780',
  "3ESO-085:p2": 'op:3ESO-085:s-a9a9241fb252',
  "3ESO-086:p1": 'op:3ESO-086:s-a6c2516c1642',
  "3ESO-087:p1": 'op:3ESO-087:s-5c0c960fd243',
  "3ESO-087:p2": 'op:3ESO-087:s-0e4c16945741',
  "3ESO-088:p1": 'op:3ESO-088:s-05899c588d0c',
  "3ESO-088:p2": 'op:3ESO-088:s-9fb39914b81d',
  "3ESO-089:p1": 'op:3ESO-089:s-e412ccc228a4',
  "3ESO-090:p1": 'op:3ESO-090:s-ed1cc3f2de7c',
  "3ESO-090:p2": 'op:3ESO-090:s-62039d2f926d',
  "3ESO-091:p1": 'op:3ESO-091:s-9678c98316d1',
  "3ESO-091:p2": 'op:3ESO-091:s-d93177593297',
  "3ESO-092:p1": 'op:3ESO-092:s-32ea6c9b05c2',
  "3ESO-093:p1": 'op:3ESO-093:s-f5285ce9aca8',
  "3ESO-093:p2": 'op:3ESO-093:s-6fa0aca9fe2f',
  "3ESO-094:p1": 'op:3ESO-094:s-b9810d6bdf7b',
  "3ESO-094:p2": 'op:3ESO-094:s-c8566f84e758',
  "3ESO-095:p1": 'op:3ESO-095:s-e91a2c9d2548',
  "3ESO-096:p1": 'op:3ESO-096:s-f5c59f6a5eb9',
  "3ESO-096:p2": 'op:3ESO-096:s-76554a04e9e8',
  "3ESO-097:p1": 'op:3ESO-097:s-1ae4ef2b973e',
  "3ESO-097:p2": 'op:3ESO-097:s-2af0931f66fc',
  "3ESO-098:p1": 'op:3ESO-098:s-5c109958023c',
  "3ESO-099:p1": 'op:3ESO-099:s-82f0569e2560',
  "3ESO-099:p2": 'op:3ESO-099:s-0a8a294ebd7f',
  "3ESO-100:p1": 'op:3ESO-100:s-286dcfd79c21',
  "3ESO-100:p2": 'op:3ESO-100:s-534d6be5c926',
  "4A-001:p1": 'op:4A-001:s-b168670c589b',
  "4A-001:p2": 'op:4A-001:s-38930ff69908',
  "4A-002:p1": 'op:4A-002:s-620c7f5afdd1',
  "4A-002:p2": 'op:4A-002:s-249a536423a7',
  "4A-003:p1": 'op:4A-003:s-3e77f1a06ec8',
  "4A-004:p1": 'op:4A-004:s-4e3449a6c69a',
  "4A-004:p2": 'op:4A-004:s-604988af5edd',
  "4A-005:p1": 'op:4A-005:s-bdd79ce39c29',
  "4A-005:p2": 'op:4A-005:s-3a726452d1b6',
  "4A-006:p1": 'op:4A-006:s-a5a768a0d6d2',
  "4A-007:p1": 'op:4A-007:s-8f508905793a',
  "4A-007:p2": 'op:4A-007:s-5d271c2e25e6',
  "4A-008:p1": 'op:4A-008:s-6b7557c9ac8d',
  "4A-008:p2": 'op:4A-008:s-65766e9224c9',
  "4A-009:p1": 'op:4A-009:s-913c0a6b1114',
  "4A-010:p1": 'op:4A-010:s-3ae50c4f369c',
  "4A-010:p2": 'op:4A-010:s-59883708a51d',
  "4A-011:p1": 'op:4A-011:s-95da788b7b61',
  "4A-011:p2": 'op:4A-011:s-99a711af8843',
  "4A-012:p1": 'op:4A-012:s-847171f18b0c',
  "4A-013:p1": 'op:4A-013:s-06ce56dbbc90',
  "4A-013:p2": 'op:4A-013:s-38357f9e4944',
  "4A-014:p1": 'op:4A-014:s-14eefd7c4803',
  "4A-014:p2": 'op:4A-014:s-790406291911',
  "4A-015:p1": 'op:4A-015:s-e0879648ab9f',
  "4A-016:p1": 'op:4A-016:s-5d16b6d2416e',
  "4A-016:p2": 'op:4A-016:s-ef10e4629041',
  "4A-017:p1": 'op:4A-017:s-0196740977a5',
  "4A-017:p2": 'op:4A-017:s-d1eeff3cf832',
  "4A-018:p1": 'op:4A-018:s-9d3f202bd7f9',
  "4A-019:p1": 'op:4A-019:s-fd18669addc3',
  "4A-019:p2": 'op:4A-019:s-622b96b99d6c',
  "4A-020:p1": 'op:4A-020:s-d6730712f0a5',
  "4A-020:p2": 'op:4A-020:s-35c53fe62170',
  "4A-021:p1": 'op:4A-021:s-b8fe12d86e5b',
  "4A-022:p1": 'op:4A-022:s-be09b30e70a7',
  "4A-022:p2": 'op:4A-022:s-c5b38e662449',
  "4A-023:p1": 'op:4A-023:s-9e0ba7a7bd6a',
  "4A-023:p2": 'op:4A-023:s-fad1a3531421',
  "4A-024:p1": 'op:4A-024:s-e2eb668f48ae',
  "4A-025:p1": 'op:4A-025:s-a7863e0af6f3',
  "4A-025:p2": 'op:4A-025:s-60f53bde4d46',
  "4A-026:p1": 'op:4A-026:s-c24d75a93df8',
  "4A-026:p2": 'op:4A-026:s-dcc4b0041e1e',
  "4A-027:p1": 'op:4A-027:s-f6871aa47ac1',
  "4A-028:p1": 'op:4A-028:s-55b36c96170f',
  "4A-028:p2": 'op:4A-028:s-672af9ec3bfe',
  "4A-029:p1": 'op:4A-029:s-595083e5a43e',
  "4A-029:p2": 'op:4A-029:s-dcbdc6cc81df',
  "4A-030:p1": 'op:4A-030:s-5244573efd7e',
  "4A-031:p1": 'op:4A-031:s-5c2b10cf3469',
  "4A-031:p2": 'op:4A-031:s-515548f724fb',
  "4A-032:p1": 'op:4A-032:s-a83a420dba00',
  "4A-032:p2": 'op:4A-032:s-5c9b77c3ee8a',
  "4A-033:p1": 'op:4A-033:s-d48e5f8dc7ad',
  "4A-034:p1": 'op:4A-034:s-be09b30e70a7',
  "4A-034:p2": 'op:4A-034:s-4aa713564330',
  "4A-035:p1": 'op:4A-035:s-b66b57db807a',
  "4A-035:p2": 'op:4A-035:s-6ea0564b31c4',
  "4A-036:p1": 'op:4A-036:s-12b100b47941',
  "4A-037:p1": 'op:4A-037:s-9c8af401c7ba',
  "4A-037:p2": 'op:4A-037:s-db56ba6a5a6a',
  "4A-038:p1": 'op:4A-038:s-459556b66cea',
  "4A-038:p2": 'op:4A-038:s-6382e4aa1e03',
  "4A-039:p1": 'op:4A-039:s-6aba8edf75ec',
  "4A-040:p1": 'op:4A-040:s-01a0841ef334',
  "4A-040:p2": 'op:4A-040:s-03f6f392fe83',
  "4A-041:p1": 'op:4A-041:s-61bbb480ac83',
  "4A-041:p2": 'op:4A-041:s-be0e768af540',
  "4A-042:p1": 'op:4A-042:s-25d72c5ce5bf',
  "4A-043:p1": 'op:4A-043:s-a177c7286eea',
  "4A-043:p2": 'op:4A-043:s-a921278fe092',
  "4A-044:p1": 'op:4A-044:s-d5eea28f75b9',
  "4A-044:p2": 'op:4A-044:s-5b2095120535',
  "4A-045:p1": 'op:4A-045:s-d5b989e174ee',
  "4A-046:p1": 'op:4A-046:s-3ae50c4f369c',
  "4A-046:p2": 'op:4A-046:s-092ba4f81b72',
  "4A-047:p1": 'op:4A-047:s-5e375d80ec96',
  "4A-047:p2": 'op:4A-047:s-4451506d7d50',
  "4A-048:p1": 'op:4A-048:s-36c621076c8d',
  "4A-049:p1": 'op:4A-049:s-e1e766d4af50',
  "4A-049:p2": 'op:4A-049:s-dd479766eebb',
  "4A-050:p1": 'op:4A-050:s-543fa4922e94',
  "4A-050:p2": 'op:4A-050:s-d26bf068357b',
  "4A-051:p1": 'op:4A-051:s-4f318af4a716',
  "4A-052:p1": 'op:4A-052:s-7d579e90fc09',
  "4A-052:p2": 'op:4A-052:s-67636783740e',
  "4A-053:p1": 'op:4A-053:s-acac5837bd42',
  "4A-053:p2": 'op:4A-053:s-6dbd943a69ae',
  "4A-054:p1": 'op:4A-054:s-d37f830f7aad',
  "4A-055:p1": 'op:4A-055:s-67d07daf790d',
  "4A-055:p2": 'op:4A-055:s-b8b8cf863b66',
  "4A-056:p1": 'op:4A-056:s-a16855c6b1ca',
  "4A-056:p2": 'op:4A-056:s-3cebf3c63e73',
  "4A-057:p1": 'op:4A-057:s-74b8c5653461',
  "4A-058:p1": 'op:4A-058:s-88f10574f5f8',
  "4A-058:p2": 'op:4A-058:s-c662bee370a6',
  "4A-059:p1": 'op:4A-059:s-3128d18c0f00',
  "4A-059:p2": 'op:4A-059:s-fb56a651eb5a',
  "4A-060:p1": 'op:4A-060:s-34b8b13bfb76',
  "4A-061:p1": 'op:4A-061:s-a8dfcb639457',
  "4A-061:p2": 'op:4A-061:s-bc8e25a9737f',
  "4A-062:p1": 'op:4A-062:s-da491f862b9b',
  "4A-062:p2": 'op:4A-062:s-67cffe169ead',
  "4A-063:p1": 'op:4A-063:s-68974dbbd31b',
  "4A-064:p1": 'op:4A-064:s-3da25b18abb0',
  "4A-064:p2": 'op:4A-064:s-a415159a081f',
  "4A-065:p1": 'op:4A-065:s-6a652eb9c4db',
  "4A-065:p2": 'op:4A-065:s-05f736b5f558',
  "4A-066:p1": 'op:4A-066:s-f6c87b0c97aa',
  "4A-067:p1": 'op:4A-067:s-1eb9e26365f9',
  "4A-067:p2": 'op:4A-067:s-3cfc96423328',
  "4A-068:p1": 'op:4A-068:s-00d72b44f733',
  "4A-068:p2": 'op:4A-068:s-ea750a70486c',
  "4A-069:p1": 'op:4A-069:s-2cf406cbea1b',
  "4A-070:p1": 'op:4A-070:s-5bd69ccd8ac7',
  "4A-070:p2": 'op:4A-070:s-06ab36736361',
  "4A-071:p1": 'op:4A-071:s-0066366c8668',
  "4A-071:p2": 'op:4A-071:s-a977dcf27f84',
  "4A-072:p1": 'op:4A-072:s-b287eb35a9a3',
  "4A-073:p1": 'op:4A-073:s-5848cf011c74',
  "4A-073:p2": 'op:4A-073:s-4fc1a266963c',
  "4A-074:p1": 'op:4A-074:s-440a8de17012',
  "4A-074:p2": 'op:4A-074:s-460a615f22f2',
  "4A-075:p1": 'op:4A-075:s-f5a7431550a8',
  "4A-076:p1": 'op:4A-076:s-151bfb2bd030',
  "4A-076:p2": 'op:4A-076:s-6c5a11eb5c14',
  "4A-077:p1": 'op:4A-077:s-e2834ee4a959',
  "4A-077:p2": 'op:4A-077:s-707f680c7dfa',
  "4A-078:p1": 'op:4A-078:s-3ad1ea03afcb',
  "4A-079:p1": 'op:4A-079:s-dcb439277705',
  "4A-079:p2": 'op:4A-079:s-a99711809a9f',
  "4A-080:p1": 'op:4A-080:s-9f679e16a3b8',
  "4A-080:p2": 'op:4A-080:s-d2153f5fe27b',
  "4B-001:p1": 'op:4B-001:s-107e413c5cb5',
  "4B-001:p2": 'op:4B-001:s-f765d15ecd65',
  "4B-001:p3": 'op:4B-001:s-0ee3934c7ccd',
  "4B-002:p1": 'op:4B-002:s-53e9efa30dbf',
  "4B-002:p2": 'op:4B-002:s-7367d723272e',
  "4B-003:p1": 'op:4B-003:s-877f29a5e3aa',
  "4B-004:p1": 'op:4B-004:s-8011bd3eff51',
  "4B-005:p1": 'op:4B-005:s-79c94cbe496a',
  "4B-005:p2": 'op:4B-005:s-d919e01e513b',
  "4B-006:p1": 'op:4B-006:s-bf1ff4c405cb',
  "4B-006:p2": 'op:4B-006:s-4bb2174d1ad8',
  "4B-006:p3": 'op:4B-006:s-638281456d0c',
  "4B-007:p1": 'op:4B-007:s-fc3504645847',
  "4B-007:p2": 'op:4B-007:s-08696a9dbfa0',
  "4B-008:p1": 'op:4B-008:s-2b4a01aa6a03',
  "4B-008:p2": 'op:4B-008:s-a1a17b258be6',
  "4B-009:p1": 'op:4B-009:s-923e189b6b64',
  "4B-009:p2": 'op:4B-009:s-1896b7a0dcf3',
  "4B-010:p1": 'op:4B-010:s-5ce87990e6c8',
  "4B-010:p2": 'op:4B-010:s-eeeb693842a9',
  "4B-011:p1": 'op:4B-011:s-31e6f79e26be',
  "4B-011:p2": 'op:4B-011:s-b86afd77a9a0',
  "4B-012:p1": 'op:4B-012:s-81c8e24ea678',
  "4B-012:p2": 'op:4B-012:s-6a38c42361ee',
  "4B-013:p1": 'op:4B-013:s-d70d69be8f0f',
  "4B-013:p2": 'op:4B-013:s-705acca85478',
  "4B-014:p1": 'op:4B-014:s-aad37b0b6fba',
  "4B-014:p2": 'op:4B-014:s-ec14d2bd7150',
  "4B-015:p1": 'op:4B-015:s-dfa6a27e58f5',
  "4B-015:p2": 'op:4B-015:s-69b83de21b9b',
  "4B-016:p1": 'op:4B-016:s-22bf2c3a01b6',
  "4B-016:p2": 'op:4B-016:s-05432004f4b5',
  "4B-017:p1": 'op:4B-017:s-c7673cbd15e6',
  "4B-017:p2": 'op:4B-017:s-0a0a59fd7405',
  "4B-018:p1": 'op:4B-018:s-de48a3a00a62',
  "4B-018:p2": 'op:4B-018:s-1e136312f61a',
  "4B-019:p1": 'op:4B-019:s-344ebf085e59',
  "4B-019:p2": 'op:4B-019:s-e5163be96691',
  "4B-020:p1": 'op:4B-020:s-6be685bd4363',
  "4B-020:p2": 'op:4B-020:s-378c10b04e6d',
  "4B-021:p1": 'op:4B-021:s-e101893585e8',
  "4B-021:p2": 'op:4B-021:s-2f9f18d2df7b',
  "4B-022:p1": 'op:4B-022:s-979aae2ac9ed',
  "4B-022:p2": 'op:4B-022:s-b690ae36de9b',
  "4B-023:p1": 'op:4B-023:s-13cfa63b652b',
  "4B-023:p2": 'op:4B-023:s-197f3ba318dd',
  "4B-024:p1": 'op:4B-024:s-7eaed762cff2',
  "4B-024:p2": 'op:4B-024:s-1fac02798dcb',
  "4B-025:p1": 'op:4B-025:s-94fd020e502e',
  "4B-025:p2": 'op:4B-025:s-aa3a732f4a4c',
  "4B-026:p1": 'op:4B-026:s-1642dbe73443',
  "4B-026:p2": 'op:4B-026:s-3dc294c66df4',
  "4B-027:p1": 'op:4B-027:s-aa1305da5e0f',
  "4B-027:p2": 'op:4B-027:s-b9dc2cc39f03',
  "4B-028:p1": 'op:4B-028:s-167ae9a832fe',
  "4B-028:p2": 'op:4B-028:s-064eb3ea4f1f',
  "4B-029:p1": 'op:4B-029:s-05c258892e47',
  "4B-029:p2": 'op:4B-029:s-91ce0d5474a9',
  "4B-030:p1": 'op:4B-030:s-9ccb50309fa7',
  "4B-030:p2": 'op:4B-030:s-34c842c3dd99',
  "4B-031:p1": 'op:4B-031:s-cca5aa783344',
  "4B-031:p2": 'op:4B-031:s-af03bb840e1f',
  "4B-032:p1": 'op:4B-032:s-1f81cd60688a',
  "4B-032:p2": 'op:4B-032:s-9d793e8c3ffa',
  "4B-033:p1": 'op:4B-033:s-cf56af70c707',
  "4B-033:p2": 'op:4B-033:s-8708270eb735',
  "4B-034:p1": 'op:4B-034:s-68938591a458',
  "4B-034:p2": 'op:4B-034:s-7719a8144f7a',
  "4B-035:p1": 'op:4B-035:s-339f70052399',
  "4B-035:p2": 'op:4B-035:s-7c1f03370877',
  "4B-036:p1": 'op:4B-036:s-768d493d6554',
  "4B-036:p2": 'op:4B-036:s-6db5b39f2443',
  "4B-037:p1": 'op:4B-037:s-0840915ef19f',
  "4B-037:p2": 'op:4B-037:s-05ff8c68e9de',
  "4B-038:p1": 'op:4B-038:s-6675ee309ca9',
  "4B-038:p2": 'op:4B-038:s-99dbb2bbd720',
  "4B-039:p1": 'op:4B-039:s-789ff5f6fe24',
  "4B-039:p2": 'op:4B-039:s-a7a8bf73f913',
  "4B-040:p1": 'op:4B-040:s-5769a4345e06',
  "4B-040:p2": 'op:4B-040:s-639383cdf4ac',
  "4B-041:p1": 'op:4B-041:s-59416b4e65a8',
  "4B-041:p2": 'op:4B-041:s-1cffae9198da',
  "4B-042:p1": 'op:4B-042:s-0fd903692a16',
  "4B-042:p2": 'op:4B-042:s-5a04106c0570',
  "4B-043:p1": 'op:4B-043:s-9aa6f7538de8',
  "4B-043:p2": 'op:4B-043:s-89b61ac88334',
  "4B-044:p1": 'op:4B-044:s-0e5d152db7ae',
  "4B-044:p2": 'op:4B-044:s-054cd2dc94c1',
  "4B-045:p1": 'op:4B-045:s-b681d8ad2e9f',
  "4B-045:p2": 'op:4B-045:s-181b69b7e84d',
  "4B-046:p1": 'op:4B-046:s-9e3d6a4f55b1',
  "4B-046:p2": 'op:4B-046:s-56c5741412cf',
  "4B-046:p3": 'op:4B-046:s-d074eee83d52',
  "4B-047:p1": 'op:4B-047:s-8508d67fb1f0',
  "4B-047:p2": 'op:4B-047:s-4f3177636291',
  "4B-048:p1": 'op:4B-048:s-59a50398fce8',
  "4B-048:p2": 'op:4B-048:s-f0b654aee5d3',
  "4B-049:p1": 'op:4B-049:s-e83c4072a0bb',
  "4B-049:p2": 'op:4B-049:s-725922572dc4',
  "4B-050:p1": 'op:4B-050:s-eec9eda64aee',
  "4B-050:p2": 'op:4B-050:s-854a63c91900',
  "4B-051:p1": 'op:4B-051:s-6bd36cf1e30c',
  "4B-051:p2": 'op:4B-051:s-016087432cf7',
  "4B-052:p1": 'op:4B-052:s-c0260be0e471',
  "4B-052:p2": 'op:4B-052:s-3142bfd79549',
  "4B-053:p1": 'op:4B-053:s-9ea7e286191c',
  "4B-053:p2": 'op:4B-053:s-ca8d3f0249fb',
  "4B-054:p1": 'op:4B-054:s-975cb791d8cf',
  "4B-054:p2": 'op:4B-054:s-7ab264157845',
  "4B-055:p1": 'op:4B-055:s-9069d2eed390',
  "4B-055:p2": 'op:4B-055:s-7b0048af0e15',
  "4B-056:p1": 'op:4B-056:s-5264d69fcc77',
  "4B-056:p2": 'op:4B-056:s-9838b115f184',
  "4B-057:p1": 'op:4B-057:s-3509df42b83c',
  "4B-057:p2": 'op:4B-057:s-c1f3b4ff9690',
  "4B-058:p1": 'op:4B-058:s-0b1eacf9eb81',
  "4B-058:p2": 'op:4B-058:s-cb74daaccbaa',
  "4B-059:p1": 'op:4B-059:s-1207b40bd672',
  "4B-059:p2": 'op:4B-059:s-154b1846018b',
  "4B-060:p1": 'op:4B-060:s-f214c00d3650',
  "4B-060:p2": 'op:4B-060:s-fcc94ab169db',
  "4B-061:p1": 'op:4B-061:s-996c5b2bcbc5',
  "4B-061:p2": 'op:4B-061:s-c93a1a5179f6',
  "4B-062:p1": 'op:4B-062:s-8f5ca69f177c',
  "4B-062:p2": 'op:4B-062:s-9e823eecb7d5',
  "4B-063:p1": 'op:4B-063:s-f5d5fd309056',
  "4B-063:p2": 'op:4B-063:s-110d2f4ca5c8',
  "4B-064:p1": 'op:4B-064:s-8ffe9df8bd3f',
  "4B-064:p2": 'op:4B-064:s-99a6ff50b2c2',
  "4B-065:p1": 'op:4B-065:s-65e1b03c0c7a',
  "4B-065:p2": 'op:4B-065:s-b1be2469a1a2',
  "4B-066:p1": 'op:4B-066:s-1bfd4931fe7b',
  "4B-066:p2": 'op:4B-066:s-ec2c95155e77',
  "4B-067:p1": 'op:4B-067:s-63f86c6c0a72',
  "4B-067:p2": 'op:4B-067:s-adbd9e9018f9',
  "4B-068:p1": 'op:4B-068:s-07b6e6dc6f79',
  "4B-068:p2": 'op:4B-068:s-6db5b39f2443',
  "4B-069:p1": 'op:4B-069:s-d7b7a5149fbb',
  "4B-069:p2": 'op:4B-069:s-0eca371e9209',
  "4B-070:p1": 'op:4B-070:s-e60fb4388ebc',
  "4B-070:p2": 'op:4B-070:s-dc08f38f7fe1',
  "4B-071:p1": 'op:4B-071:s-c5bca9637fad',
  "4B-071:p2": 'op:4B-071:s-0054bc4826a0',
  "4B-072:p1": 'op:4B-072:s-d10184a42440',
  "4B-072:p2": 'op:4B-072:s-f2957eff75bc',
  "4B-073:p1": 'op:4B-073:s-4de0a5b2bec5',
  "4B-073:p2": 'op:4B-073:s-5699cc453088',
  "4B-074:p1": 'op:4B-074:s-9998b9479693',
  "4B-074:p2": 'op:4B-074:s-e18061e6d476',
  "4B-075:p1": 'op:4B-075:s-05ac76a00922',
  "4B-075:p2": 'op:4B-075:s-c213305aeb9f',
  "4B-076:p1": 'op:4B-076:s-5e072fb2c634',
  "4B-076:p2": 'op:4B-076:s-844f0b075090',
  "4B-077:p1": 'op:4B-077:s-04c255b8f678',
  "4B-077:p2": 'op:4B-077:s-7b34b8173185',
  "4B-078:p1": 'op:4B-078:s-23113e3badf9',
  "4B-078:p2": 'op:4B-078:s-55d0ff427d2d',
  "4B-079:p1": 'op:4B-079:s-9c09dbb1bcd4',
  "4B-079:p2": 'op:4B-079:s-a2aeb1d6cdf9',
  "4B-080:p1": 'op:4B-080:s-e8af7ae63b7b',
  "4B-080:p2": 'op:4B-080:s-66b95902e224',
  "4B-081:p1": 'op:4B-081:s-efc68fecb213',
  "4B-081:p2": 'op:4B-081:s-1bbe6520e280',
  "4B-082:p1": 'op:4B-082:s-c0b50ff8787b',
  "4B-082:p2": 'op:4B-082:s-0426bdd94bd5',
  "4B-083:p1": 'op:4B-083:s-f282b2c8c823',
  "4B-083:p2": 'op:4B-083:s-dc1b81987b9c',
  "4B-084:p1": 'op:4B-084:s-833e592171d5',
  "4B-084:p2": 'op:4B-084:s-6b0c7ff250be',
  "4B-085:p1": 'op:4B-085:s-fe780ef3d7e4',
  "4B-085:p2": 'op:4B-085:s-401cdfe03af0',
  "4B-086:p1": 'op:4B-086:s-08ec0cf990a2',
  "4B-086:p2": 'op:4B-086:s-eee9257e71e9',
  "4B-087:p1": 'op:4B-087:s-3a7e55090207',
  "4B-087:p2": 'op:4B-087:s-e7b4812c6c7a',
  "4B-088:p1": 'op:4B-088:s-4c48d2d2c78e',
  "4B-088:p2": 'op:4B-088:s-d1f43b52d0ac',
  "4B-089:p1": 'op:4B-089:s-2db038573eda',
  "4B-089:p2": 'op:4B-089:s-363a78c4b143',
  "4B-090:p1": 'op:4B-090:s-4931181e72a0',
  "4B-090:p2": 'op:4B-090:s-d797fe3fbe35',
  "4B-091:p1": 'op:4B-091:s-f5788fe8b1f6',
  "4B-091:p2": 'op:4B-091:s-83e01a0cb3f4',
  "4B-092:p1": 'op:4B-092:s-073f6b48732e',
  "4B-092:p2": 'op:4B-092:s-c734abe06977',
  "4B-093:p1": 'op:4B-093:s-a06fa07adc43',
  "4B-093:p2": 'op:4B-093:s-28d7681c6d76',
  "4B-094:p1": 'op:4B-094:s-25d5784243df',
  "4B-094:p2": 'op:4B-094:s-673e5acc7620',
  "4B-095:p1": 'op:4B-095:s-4163388065c0',
  "4B-095:p2": 'op:4B-095:s-ab3937027ccd',
  "4B-096:p1": 'op:4B-096:s-8355255a86c9',
  "4B-096:p2": 'op:4B-096:s-1ca257529854',
  "4B-097:p1": 'op:4B-097:s-1f2c947bf660',
  "4B-097:p2": 'op:4B-097:s-16925427ac3c',
  "4B-098:p1": 'op:4B-098:s-5816d9942758',
  "4B-098:p2": 'op:4B-098:s-9e4648ff14af',
  "4B-099:p1": 'op:4B-099:s-47f5b14067c3',
  "4B-099:p2": 'op:4B-099:s-e24ffce40561',
  "4B-100:p1": 'op:4B-100:s-199fc006f873',
  "4B-100:p2": 'op:4B-100:s-b4a389d6dea0',
  "P6-D01:p1": 'op:P6-D01:s-c4a3308b8b73',
  "P6-D01:p2": 'op:P6-D01:s-b2318dc8de2c',
  "P6-D02:p1": 'op:P6-D02:s-5f7eb37abea3',
  "P6-D02:p2": 'op:P6-D02:s-0555abfa3ae3',
  "P6-D02:p3": 'op:P6-D02:s-0a9dcfb0b158',
  "P6-D03:p1": 'op:P6-D03:s-1bc736d75c9d',
  "P6-D03:p2": 'op:P6-D03:s-7035a9101311',
  "P6-D04:p1": 'op:P6-D04:s-09602b3ceafc',
  "P6-D04:p2": 'op:P6-D04:s-626d0f2f86d7',
  "P6-D05:p1": 'op:P6-D05:s-5f0c203806b4',
  "P6-D05:p2": 'op:P6-D05:s-de4e52f01610',
  "P6-D06:p1": 'op:P6-D06:s-2d4597fc950c',
  "P6-D06:p2": 'op:P6-D06:s-c395cd9eddb8',
  "P6-D07:p1": 'op:P6-D07:s-6a6b42157243',
  "P6-D07:p2": 'op:P6-D07:s-1898ef6f6f9f',
  "P6-D08:p1": 'op:P6-D08:s-1e6282223dbb',
  "P6-D08:p2": 'op:P6-D08:s-593f253676c5',
  "P6-D09:p1": 'op:P6-D09:s-070af3f3e3c5',
  "P6-D09:p2": 'op:P6-D09:s-5b4af60186cd',
  "P6-D09:p3": 'op:P6-D09:s-14154a546564',
  "P6-D10:p1": 'op:P6-D10:s-c0c88ac6213c',
  "P6-D10:p2": 'op:P6-D10:s-458700bed625',
  "P6-D10:p3": 'op:P6-D10:s-eea157ae32bc',
  "P6-D11:p1": 'op:P6-D11:s-9f7ec4456dc0',
  "P6-D11:p2": 'op:P6-D11:s-d412d47b5410',
  "P6-D11:p3": 'op:P6-D11:s-0ec1316a8644',
  "P6-D12:p1": 'op:P6-D12:s-165e2188272a',
  "P6-D12:p2": 'op:P6-D12:s-c9b3a6a9df3d',
  "P6-D12:p3": 'op:P6-D12:s-527d61d3c8ba',
  "P6-D13:p1": 'op:P6-D13:s-ab7965e98519',
  "P6-D13:p2": 'op:P6-D13:s-2922e4b11308',
  "P6-D13:p3": 'op:P6-D13:s-b5fb2ed53cef',
  "P6-D14:p1": 'op:P6-D14:s-08ee086cf2c5',
  "P6-D14:p2": 'op:P6-D14:s-d0fda53212c1',
  "P6-D14:p3": 'op:P6-D14:s-1a5c20eca7ee',
  "P6-D15:p1": 'op:P6-D15:s-6e85fc9b3c94',
  "P6-D15:p2": 'op:P6-D15:s-a86ea0b441f2',
  "P6-D15:p3": 'op:P6-D15:s-1bc7bad2973d',
  "P6-D16:p1": 'op:P6-D16:s-265b433d8574',
  "P6-D16:p2": 'op:P6-D16:s-55fd5454de80',
  "P6-D16:p3": 'op:P6-D16:s-e5bbdb94815e',
  "P6-D16:p4": 'op:P6-D16:s-0335f5cd2d5b',
  "P6-D17:p1": 'op:P6-D17:s-c0c63f5b045a',
  "P6-D17:p2": 'op:P6-D17:s-e8bb9d7201d8',
  "P6-D17:p3": 'op:P6-D17:s-70c732b57884',
  "P6-D17:p4": 'op:P6-D17:s-681ada2d6e2f',
  "P6-D18:p1": 'op:P6-D18:s-5f9a5d4cf2ba',
  "P6-D18:p2": 'op:P6-D18:s-b6075cd3e720',
  "P6-D18:p3": 'op:P6-D18:s-77db9d6e61dd',
  "P6-D19:p1": 'op:P6-D19:s-706e647dae75',
  "P6-D19:p2": 'op:P6-D19:s-348ced8cb83e',
  "P6-D19:p3": 'op:P6-D19:s-4e2617f195df',
  "P6-D20:p1": 'op:P6-D20:s-ad1e90c15db2',
  "P6-D20:p2": 'op:P6-D20:s-00323d1e13a1',
  "P6-D21:p1": 'op:P6-D21:s-59dd420aa707',
  "P6-D21:p2": 'op:P6-D21:s-2047976c3105',
  "P6-D21:p3": 'op:P6-D21:s-72849a703eda',
  "P6-D21:p4": 'op:P6-D21:s-ecb210fd42d9',
  "P6-D22:p1": 'op:P6-D22:s-bb6c05d828e5',
  "P6-D22:p2": 'op:P6-D22:s-69ff4019a583',
  "P6-D22:p3": 'op:P6-D22:s-29418ed0f96e',
  "P6-D23:p1": 'op:P6-D23:s-1648a28b1c72',
  "P6-D23:p2": 'op:P6-D23:s-60ccb9912479',
  "P6-D23:p3": 'op:P6-D23:s-dd2da7f4e4f8',
  "P6-D24:p1": 'op:P6-D24:s-d952bca79985',
  "P6-D24:p2": 'op:P6-D24:s-25b34206237b',
  "P6-D24:p3": 'op:P6-D24:s-c3308c630fcc',
  "P6-D25:p1": 'op:P6-D25:s-64823ce12f51',
  "P6-D25:p2": 'op:P6-D25:s-fe45816b2e22',
  "P6-D25:p3": 'op:P6-D25:s-35d0d94a0d5c',
  "P6-D26:p1": 'op:P6-D26:s-69d902e2e021',
  "P6-D26:p2": 'op:P6-D26:s-c863e1726472',
  "P6-D27:p1": 'op:P6-D27:s-12270328e3dc',
  "P6-D27:p2": 'op:P6-D27:s-8f4b8da141d3',
  "P6-D27:p3": 'op:P6-D27:s-6af6cc81a35f',
  "P6-D27:p4": 'op:P6-D27:s-aafccd56e9d2',
  "P6-D28:p1": 'op:P6-D28:s-d01d380a6ed9',
  "P6-D28:p2": 'op:P6-D28:s-a92ea0da7d52',
  "P6-D29:p1": 'op:P6-D29:s-50becbb8e675',
  "P6-D29:p2": 'op:P6-D29:s-62132ddf44c1',
  "P6-D29:p3": 'op:P6-D29:s-0ca3199ca931',
  "P6-D30:p1": 'op:P6-D30:s-19531fde4607',
  "P6-D30:p2": 'op:P6-D30:s-e0864a937a7a',
  "P6-D30:p3": 'op:P6-D30:s-86ab5d4b8bb8',
  "P6-D31:p1": 'op:P6-D31:s-d5fada22933d',
  "P6-D31:p2": 'op:P6-D31:s-38e19087ad86',
  "P6-D31:p3": 'op:P6-D31:s-e1d8d8f2bcb7',
  "P6-D31:p4": 'op:P6-D31:s-f8d798c8c5bd',
  "1ESO-D01:p1": 'op:1ESO-D01:s-9947176ddce1',
  "1ESO-D02:p1": 'op:1ESO-D02:s-7c72a61fe683',
  "1ESO-D02:p2": 'op:1ESO-D02:s-30cd16059d5b',
  "1ESO-D03:p1": 'op:1ESO-D03:s-4c58d64b26d4',
  "1ESO-D04:p1": 'op:1ESO-D04:s-ef5c4de50db6',
  "1ESO-D04:p2": 'op:1ESO-D04:s-8470091989be',
  "1ESO-D05:p1": 'op:1ESO-D05:s-5a31adad7073',
  "1ESO-D05:p2": 'op:1ESO-D05:s-caa0fac27bb3',
  "1ESO-D06:p1": 'op:1ESO-D06:s-9030d5f5d730',
  "1ESO-D06:p2": 'op:1ESO-D06:s-c246d6cd2371',
  "1ESO-D07:p1": 'op:1ESO-D07:s-4416a275bf04',
  "1ESO-D07:p2": 'op:1ESO-D07:s-5b100de0ad7f',
  "1ESO-D08:p1": 'op:1ESO-D08:s-58c0ff609202',
  "1ESO-D08:p2": 'op:1ESO-D08:s-3dbe107a7157',
  "1ESO-D09:p1": 'op:1ESO-D09:s-45632abebec2',
  "1ESO-D09:p2": 'op:1ESO-D09:s-37b4c6960f0f',
  "1ESO-D10:p1": 'op:1ESO-D10:s-b9e52a77b78e',
  "1ESO-D10:p2": 'op:1ESO-D10:s-dded902e1037',
  "1ESO-D10:p3": 'op:1ESO-D10:s-439bbf9cad80',
  "1ESO-D11:p1": 'op:1ESO-D11:s-97bcc258611b',
  "1ESO-D11:p2": 'op:1ESO-D11:s-b82446a9ef18',
  "1ESO-D12:p1": 'op:1ESO-D12:s-8d6c0fed6290',
  "1ESO-D12:p2": 'op:1ESO-D12:s-efd8467951a2',
  "1ESO-D12:p3": 'op:1ESO-D12:s-fc8772dd02b6',
  "1ESO-D12:p4": 'op:1ESO-D12:s-25e6c645cbe5',
  "1ESO-D13:p1": 'op:1ESO-D13:s-221eb75c9dfc',
  "1ESO-D13:p2": 'op:1ESO-D13:s-3f8662dacc91',
  "1ESO-D14:p1": 'op:1ESO-D14:s-68ff1ca4aa72',
  "1ESO-D14:p2": 'op:1ESO-D14:s-af22b62aaaa5',
  "1ESO-D14:p3": 'op:1ESO-D14:s-d4652af96669',
  "1ESO-D15:p1": 'op:1ESO-D15:s-84f8b3db9e20',
  "1ESO-D15:p2": 'op:1ESO-D15:s-a01f4950f7cb',
  "1ESO-D15:p3": 'op:1ESO-D15:s-af65a0c50024',
  "1ESO-D16:p1": 'op:1ESO-D16:s-56127531ff85',
  "1ESO-D16:p2": 'op:1ESO-D16:s-3948afae0cb5',
  "1ESO-D16:p3": 'op:1ESO-D16:s-0a9182c7282a',
  "1ESO-D17:p1": 'op:1ESO-D17:s-0d76444183d7',
  "1ESO-D17:p2": 'op:1ESO-D17:s-0415a0428ad7',
  "1ESO-D17:p3": 'op:1ESO-D17:s-2e53e4587a16',
  "1ESO-D18:p1": 'op:1ESO-D18:s-aeccba1029cd',
  "1ESO-D18:p2": 'op:1ESO-D18:s-be679686ff3b',
  "1ESO-D19:p1": 'op:1ESO-D19:s-890f82eed894',
  "1ESO-D19:p2": 'op:1ESO-D19:s-ba7ecac65388',
  "1ESO-D19:p3": 'op:1ESO-D19:s-47d00076ea34',
  "1ESO-D20:p1": 'op:1ESO-D20:s-293cdfd4d543',
  "1ESO-D20:p2": 'op:1ESO-D20:s-3272b76713e5',
  "1ESO-D20:p3": 'op:1ESO-D20:s-4825b02f0cb1',
  "1ESO-D21:p1": 'op:1ESO-D21:s-0f89760f23ff',
  "1ESO-D21:p2": 'op:1ESO-D21:s-2f128b5a982e',
  "1ESO-D22:p1": 'op:1ESO-D22:s-79a67680cd4b',
  "1ESO-D22:p2": 'op:1ESO-D22:s-3d62c6c57033',
  "1ESO-D22:p3": 'op:1ESO-D22:s-4d1a7cad6ae3',
  "1ESO-D23:p1": 'op:1ESO-D23:s-ae3bde6ba2d8',
  "1ESO-D23:p2": 'op:1ESO-D23:s-6e5132c5c0f4',
  "1ESO-D24:p1": 'op:1ESO-D24:s-0dc334a5e005',
  "1ESO-D24:p2": 'op:1ESO-D24:s-ea3b902ac0c3',
  "1ESO-D24:p3": 'op:1ESO-D24:s-928690bb998c',
  "1ESO-D25:p1": 'op:1ESO-D25:s-8c5b3d9d7083',
  "1ESO-D25:p2": 'op:1ESO-D25:s-6ad1794977a8',
  "1ESO-D26:p1": 'op:1ESO-D26:s-37f3b1c4a278',
  "1ESO-D26:p2": 'op:1ESO-D26:s-12129fdb3ad0',
  "1ESO-D27:p1": 'op:1ESO-D27:s-6a84d6e0e15d',
  "1ESO-D27:p2": 'op:1ESO-D27:s-3ad23394ceb7',
  "1ESO-D27:p3": 'op:1ESO-D27:s-caf0e53edb58',
  "1ESO-D27:p4": 'op:1ESO-D27:s-1a263adb9acd',
  "2ESO-D01:p1": 'op:2ESO-D01:s-4833cbbd85ab',
  "2ESO-D01:p2": 'op:2ESO-D01:s-3beb76392789',
  "2ESO-D02:p1": 'op:2ESO-D02:s-a34adb33209c',
  "2ESO-D03:p1": 'op:2ESO-D03:s-406dcece092f',
  "2ESO-D04:p1": 'op:2ESO-D04:s-10e6de19c9c1',
  "2ESO-D04:p2": 'op:2ESO-D04:s-fa8c5946b04b',
  "2ESO-D05:p1": 'op:2ESO-D05:s-8526cfa1d10a',
  "2ESO-D06:p1": 'op:2ESO-D06:s-9df4b4dc21ed',
  "2ESO-D07:p1": 'op:2ESO-D07:s-3ec907344dfb',
  "2ESO-D07:p2": 'op:2ESO-D07:s-4b8a57ab7646',
  "2ESO-D08:p1": 'op:2ESO-D08:s-94b909f38656',
  "2ESO-D08:p2": 'op:2ESO-D08:s-c19d72c7831b',
  "2ESO-D09:p1": 'op:2ESO-D09:s-0a81a6c92818',
  "2ESO-D09:p2": 'op:2ESO-D09:s-156b6bd8bbfc',
  "2ESO-D10:p1": 'op:2ESO-D10:s-933dffb55db3',
  "2ESO-D10:p2": 'op:2ESO-D10:s-5be92d1a6e72',
  "2ESO-D11:p1": 'op:2ESO-D11:s-73b38fca82b4',
  "2ESO-D11:p2": 'op:2ESO-D11:s-c0b65a0c96ec',
  "2ESO-D12:p1": 'op:2ESO-D12:s-94ef071c90d7',
  "2ESO-D12:p2": 'op:2ESO-D12:s-274524e4cbbc',
  "2ESO-D13:p1": 'op:2ESO-D13:s-512c980e79b9',
  "2ESO-D13:p2": 'op:2ESO-D13:s-90899858d124',
  "2ESO-D14:p1": 'op:2ESO-D14:s-cf78ad1255ad',
  "2ESO-D14:p2": 'op:2ESO-D14:s-da73f00aa1c1',
  "2ESO-D15:p1": 'op:2ESO-D15:s-8a7e86062925',
  "2ESO-D16:p1": 'op:2ESO-D16:s-667faf140d10',
  "2ESO-D16:p2": 'op:2ESO-D16:s-194bb05414cc',
  "2ESO-D17:p1": 'op:2ESO-D17:s-1782a3bd85b2',
  "2ESO-D17:p2": 'op:2ESO-D17:s-0996826327cd',
  "2ESO-D17:p3": 'op:2ESO-D17:s-b154b35c7889',
  "2ESO-D18:p1": 'op:2ESO-D18:s-64a7d226e6a7',
  "2ESO-D18:p2": 'op:2ESO-D18:s-27236a68ce96',
  "2ESO-D19:p1": 'op:2ESO-D19:s-4d10bcd7d426',
  "2ESO-D19:p2": 'op:2ESO-D19:s-336565c57043',
  "2ESO-D19:p3": 'op:2ESO-D19:s-0bbb7c4978ab',
  "2ESO-D20:p1": 'op:2ESO-D20:s-022a2146632b',
  "2ESO-D20:p2": 'op:2ESO-D20:s-f49b25302c64',
  "2ESO-D21:p1": 'op:2ESO-D21:s-c332d1502eed',
  "2ESO-D21:p2": 'op:2ESO-D21:s-e3b96c76832c',
  "2ESO-D21:p3": 'op:2ESO-D21:s-1134d15cb461',
  "2ESO-D22:p1": 'op:2ESO-D22:s-1b326e342f76',
  "2ESO-D22:p2": 'op:2ESO-D22:s-b68404df8d46',
  "2ESO-D23:p1": 'op:2ESO-D23:s-8e57cf1efae9',
  "2ESO-D23:p2": 'op:2ESO-D23:s-568e9a420ed8',
  "2ESO-D24:p1": 'op:2ESO-D24:s-f01a829d0779',
  "2ESO-D24:p2": 'op:2ESO-D24:s-9d0eb3446921',
  "2ESO-D25:p1": 'op:2ESO-D25:s-88b4b3b7f50b',
  "2ESO-D25:p2": 'op:2ESO-D25:s-4ca2867b42b5',
  "2ESO-D25:p3": 'op:2ESO-D25:s-07a26900b302',
  "2ESO-D26:p1": 'op:2ESO-D26:s-6c5a7ddf9936',
  "2ESO-D26:p2": 'op:2ESO-D26:s-9c7d8f443d60',
  "2ESO-D26:p3": 'op:2ESO-D26:s-49b2014bce31',
  "2ESO-D27:p1": 'op:2ESO-D27:s-b968456a5c14',
  "2ESO-D27:p2": 'op:2ESO-D27:s-8e06be352b0c',
  "2ESO-D28:p1": 'op:2ESO-D28:s-16857fff7e6e',
  "2ESO-D28:p2": 'op:2ESO-D28:s-797dbd366712',
  "2ESO-D28:p3": 'op:2ESO-D28:s-1a5f917cc221',
  "2ESO-D29:p1": 'op:2ESO-D29:s-8d598fc5f140',
  "2ESO-D29:p2": 'op:2ESO-D29:s-e94df0bc7b5c',
  "2ESO-D30:p1": 'op:2ESO-D30:s-2bc396fb5f37',
  "2ESO-D30:p2": 'op:2ESO-D30:s-506e8baead83',
  "2ESO-D31:p1": 'op:2ESO-D31:s-01ba5fc54fae',
  "2ESO-D31:p2": 'op:2ESO-D31:s-5fb3269fb672',
  "2ESO-D32:p1": 'op:2ESO-D32:s-120e3973a505',
  "2ESO-D32:p2": 'op:2ESO-D32:s-f9d3994cd385',
  "2ESO-D32:p3": 'op:2ESO-D32:s-c5464f84396d',
  "3ESO-D01:p1": 'op:3ESO-D01:s-ebd45ae03366',
  "3ESO-D01:p2": 'op:3ESO-D01:s-c1b9b1d84ae1',
  "3ESO-D02:p1": 'op:3ESO-D02:s-d42f5acfaa85',
  "3ESO-D02:p2": 'op:3ESO-D02:s-cb0e16b007c0',
  "3ESO-D03:p1": 'op:3ESO-D03:s-7d5032bc8b78',
  "3ESO-D03:p2": 'op:3ESO-D03:s-3447b8e32c6f',
  "3ESO-D04:p1": 'op:3ESO-D04:s-d53f31209592',
  "3ESO-D04:p2": 'op:3ESO-D04:s-6650f54f4ca3',
  "3ESO-D05:p1": 'op:3ESO-D05:s-52f6143a0f94',
  "3ESO-D06:p1": 'op:3ESO-D06:s-a7ec41bc888c',
  "3ESO-D06:p2": 'op:3ESO-D06:s-38edf336d5ab',
  "3ESO-D07:p1": 'op:3ESO-D07:s-f50ccba84312',
  "3ESO-D07:p2": 'op:3ESO-D07:s-51f376fcbb8e',
  "3ESO-D08:p1": 'op:3ESO-D08:s-a0abc3fd5144',
  "3ESO-D09:p1": 'op:3ESO-D09:s-19c358a757c9',
  "3ESO-D09:p2": 'op:3ESO-D09:s-fad190f30fae',
  "3ESO-D10:p1": 'op:3ESO-D10:s-3f018486225b',
  "3ESO-D10:p2": 'op:3ESO-D10:s-0ff0c3bef8fa',
  "3ESO-D11:p1": 'op:3ESO-D11:s-cac961740c66',
  "3ESO-D11:p2": 'op:3ESO-D11:s-a26bc3b6295e',
  "3ESO-D11:p3": 'op:3ESO-D11:s-a34e629e3210',
  "3ESO-D12:p1": 'op:3ESO-D12:s-e13ec48dde34',
  "3ESO-D12:p2": 'op:3ESO-D12:s-e34a35e101fc',
  "3ESO-D13:p1": 'op:3ESO-D13:s-7bbc65b13f0d',
  "3ESO-D13:p2": 'op:3ESO-D13:s-09dc17032b4a',
  "3ESO-D14:p1": 'op:3ESO-D14:s-9f7683ccc9f2',
  "3ESO-D14:p2": 'op:3ESO-D14:s-830d9eb38cdf',
  "3ESO-D15:p1": 'op:3ESO-D15:s-505f5e63aade',
  "3ESO-D15:p2": 'op:3ESO-D15:s-cbba5c90a0e6',
  "3ESO-D16:p1": 'op:3ESO-D16:s-b62fe737be47',
  "3ESO-D16:p2": 'op:3ESO-D16:s-f54e32e5d93c',
  "3ESO-D16:p3": 'op:3ESO-D16:s-652cd9dcb8e6',
  "3ESO-D17:p1": 'op:3ESO-D17:s-ff6602c43c0b',
  "3ESO-D17:p2": 'op:3ESO-D17:s-ca206dd5b3ec',
  "3ESO-D18:p1": 'op:3ESO-D18:s-8d3c0810cb11',
  "3ESO-D18:p2": 'op:3ESO-D18:s-ce21a8ca3e7c',
  "3ESO-D18:p3": 'op:3ESO-D18:s-c9dc961ef408',
  "3ESO-D19:p1": 'op:3ESO-D19:s-d286fedf66a1',
  "3ESO-D19:p2": 'op:3ESO-D19:s-d5012dcaf620',
  "3ESO-D20:p1": 'op:3ESO-D20:s-d2608c9128b0',
  "3ESO-D20:p2": 'op:3ESO-D20:s-c08aef502416',
  "3ESO-D20:p3": 'op:3ESO-D20:s-9febf74a6add',
  "3ESO-D21:p1": 'op:3ESO-D21:s-1090573d615e',
  "3ESO-D21:p2": 'op:3ESO-D21:s-a7864c109362',
  "3ESO-D22:p1": 'op:3ESO-D22:s-a81185592dc7',
  "3ESO-D22:p2": 'op:3ESO-D22:s-55230a6c7a7c',
  "3ESO-D23:p1": 'op:3ESO-D23:s-813589425168',
  "3ESO-D23:p2": 'op:3ESO-D23:s-fb42491e18a6',
  "3ESO-D24:p1": 'op:3ESO-D24:s-b054fde42dda',
  "3ESO-D24:p2": 'op:3ESO-D24:s-fa2357dd3b18',
  "3ESO-D24:p3": 'op:3ESO-D24:s-9d24bda28f2b',
  "3ESO-D25:p1": 'op:3ESO-D25:s-be268082f0d5',
  "3ESO-D25:p2": 'op:3ESO-D25:s-ce70d7ed09d7',
  "3ESO-D26:p1": 'op:3ESO-D26:s-0be7cf9cc524',
  "3ESO-D26:p2": 'op:3ESO-D26:s-ba45b0f44dbe',
  "3ESO-D27:p1": 'op:3ESO-D27:s-9017babb95b0',
  "3ESO-D27:p2": 'op:3ESO-D27:s-63d49df89872',
  "3ESO-D28:p1": 'op:3ESO-D28:s-c91c51084718',
  "3ESO-D28:p2": 'op:3ESO-D28:s-7af404ef6bba',
  "3ESO-D29:p1": 'op:3ESO-D29:s-848f95121f22',
  "3ESO-D29:p2": 'op:3ESO-D29:s-227e7d0191e7',
  "3ESO-D30:p1": 'op:3ESO-D30:s-0a9b19f7278a',
  "3ESO-D30:p2": 'op:3ESO-D30:s-99fbc36759aa',
  "3ESO-D31:p1": 'op:3ESO-D31:s-c84939556012',
  "3ESO-D31:p2": 'op:3ESO-D31:s-ef470ad57fa2',
  "4A-D01:p1": 'op:4A-D01:s-00429573587f',
  "4A-D01:p2": 'op:4A-D01:s-6d55c6eb9e45',
  "4A-D02:p1": 'op:4A-D02:s-ec0f7d45ceba',
  "4A-D03:p1": 'op:4A-D03:s-45571c71bc32',
  "4A-D04:p1": 'op:4A-D04:s-d31892cbedc5',
  "4A-D04:p2": 'op:4A-D04:s-10c4f0a77148',
  "4A-D05:p1": 'op:4A-D05:s-2e5c26e821f4',
  "4A-D05:p2": 'op:4A-D05:s-e576cdc501db',
  "4A-D06:p1": 'op:4A-D06:s-342eb5c3f497',
  "4A-D07:p1": 'op:4A-D07:s-77c50a7375e9',
  "4A-D08:p1": 'op:4A-D08:s-d546fdfe8289',
  "4A-D09:p1": 'op:4A-D09:s-3f7cc9fe485f',
  "4A-D09:p2": 'op:4A-D09:s-d36c82e3ab95',
  "4A-D10:p1": 'op:4A-D10:s-bfcf573a6ec9',
  "4A-D10:p2": 'op:4A-D10:s-c7706b788cb7',
  "4A-D11:p1": 'op:4A-D11:s-0a7674f1d235',
  "4A-D11:p2": 'op:4A-D11:s-c189b9e0a6b4',
  "4A-D12:p1": 'op:4A-D12:s-222d6bfd7464',
  "4A-D12:p2": 'op:4A-D12:s-a1c0d85f55d7',
  "4A-D12:p3": 'op:4A-D12:s-c980d01a6b5e',
  "4A-D13:p1": 'op:4A-D13:s-162c9db87824',
  "4A-D13:p2": 'op:4A-D13:s-4cdb01b020df',
  "4A-D14:p1": 'op:4A-D14:s-67e4df6cb0af',
  "4A-D14:p2": 'op:4A-D14:s-2ac1f743de32',
  "4A-D15:p1": 'op:4A-D15:s-deb747cf1838',
  "4A-D16:p1": 'op:4A-D16:s-d3016d1ef5a3',
  "4A-D16:p2": 'op:4A-D16:s-e017e37a0fe6',
  "4A-D17:p1": 'op:4A-D17:s-2ece1a64788b',
  "4A-D17:p2": 'op:4A-D17:s-d3afabdfa263',
  "4A-D18:p1": 'op:4A-D18:s-b6faeb1acb3a',
  "4A-D18:p2": 'op:4A-D18:s-b0f7bb3f1198',
  "4A-D19:p1": 'op:4A-D19:s-57b40aae904e',
  "4A-D19:p2": 'op:4A-D19:s-ecf2fa006a9d',
  "4A-D20:p1": 'op:4A-D20:s-d7e9c0cd63ef',
  "4A-D20:p2": 'op:4A-D20:s-7fba22401a53',
  "4A-D21:p1": 'op:4A-D21:s-4a23cf68ebaf',
  "4A-D21:p2": 'op:4A-D21:s-938d7d51e8cf',
  "4A-D22:p1": 'op:4A-D22:s-4afc4192fd95',
  "4A-D22:p2": 'op:4A-D22:s-82ffa6dceb23',
  "4A-D23:p1": 'op:4A-D23:s-8697c54c22b3',
  "4A-D24:p1": 'op:4A-D24:s-dca4326baad7',
  "4A-D24:p2": 'op:4A-D24:s-644556a2ebef',
  "4A-D25:p1": 'op:4A-D25:s-3c11c49d77a0',
  "4A-D25:p2": 'op:4A-D25:s-c01722cd0e48',
  "4A-D26:p1": 'op:4A-D26:s-663af5d8b6da',
  "4A-D26:p2": 'op:4A-D26:s-cc892db0977e',
  "4A-D27:p1": 'op:4A-D27:s-98f7714267ed',
  "4A-D27:p2": 'op:4A-D27:s-4d4923966539',
  "4A-D28:p1": 'op:4A-D28:s-55d763ee92cb',
  "4A-D29:p1": 'op:4A-D29:s-78319787845d',
  "4A-D29:p2": 'op:4A-D29:s-37a9be1da5a1',
  "4A-D29:p3": 'op:4A-D29:s-2043a9a711bb',
  "4A-D30:p1": 'op:4A-D30:s-fccb61c8dd49',
  "4A-D30:p2": 'op:4A-D30:s-a3e4a48c7e29',
  "4A-D31:p1": 'op:4A-D31:s-b0b0ea367d0b',
  "4A-D31:p2": 'op:4A-D31:s-9ad4be8e4101',
  "4B-D01:p1": 'op:4B-D01:s-a84c1ddea428',
  "4B-D02:p1": 'op:4B-D02:s-a8e74511e00f',
  "4B-D03:p1": 'op:4B-D03:s-e99e41409fc0',
  "4B-D04:p1": 'op:4B-D04:s-f901f79fc8d3',
  "4B-D05:p1": 'op:4B-D05:s-7cc3819d4f0b',
  "4B-D05:p2": 'op:4B-D05:s-ee6ae89ef514',
  "4B-D06:p1": 'op:4B-D06:s-4d34c9af91ca',
  "4B-D07:p1": 'op:4B-D07:s-ff5bfff9ed08',
  "4B-D07:p2": 'op:4B-D07:s-c6202fd91075',
  "4B-D08:p1": 'op:4B-D08:s-df543d80d242',
  "4B-D09:p1": 'op:4B-D09:s-e4a15eb5dd55',
  "4B-D10:p1": 'op:4B-D10:s-124a763ff35b',
  "4B-D10:p2": 'op:4B-D10:s-80b26c7e0806',
  "4B-D11:p1": 'op:4B-D11:s-bf6d849b7294',
  "4B-D11:p2": 'op:4B-D11:s-2e21ce0afd19',
  "4B-D12:p1": 'op:4B-D12:s-fd19efcd0398',
  "4B-D12:p2": 'op:4B-D12:s-114d7be055ac',
  "4B-D13:p1": 'op:4B-D13:s-67815be90fcf',
  "4B-D13:p2": 'op:4B-D13:s-982a463df06a',
  "4B-D14:p1": 'op:4B-D14:s-becd51858903',
  "4B-D14:p2": 'op:4B-D14:s-b256582890b4',
  "4B-D15:p1": 'op:4B-D15:s-6afd13dcd97e',
  "4B-D15:p2": 'op:4B-D15:s-f276de6841ef',
  "4B-D16:p1": 'op:4B-D16:s-dae83e093472',
  "4B-D16:p2": 'op:4B-D16:s-84280d802a69',
  "4B-D17:p1": 'op:4B-D17:s-40c263b880ee',
  "4B-D17:p2": 'op:4B-D17:s-452e1b42f27e',
  "4B-D18:p1": 'op:4B-D18:s-472c5223bcc3',
  "4B-D18:p2": 'op:4B-D18:s-9638ef5f8ccf',
  "4B-D18:p3": 'op:4B-D18:s-f9fce2fbabb8',
  "4B-D19:p1": 'op:4B-D19:s-f547ac3ba315',
  "4B-D19:p2": 'op:4B-D19:s-f812dc72bd2c',
  "4B-D19:p3": 'op:4B-D19:s-7357de9cc078',
  "4B-D20:p1": 'op:4B-D20:s-639f1ade2898',
  "4B-D20:p2": 'op:4B-D20:s-80c1140ed824',
  "4B-D21:p1": 'op:4B-D21:s-24550a2101b3',
  "4B-D21:p2": 'op:4B-D21:s-06a659b328e7',
  "4B-D22:p1": 'op:4B-D22:s-8f195be6be4f',
  "4B-D22:p2": 'op:4B-D22:s-73635346f58e',
  "4B-D23:p1": 'op:4B-D23:s-3613752303e4',
  "4B-D23:p2": 'op:4B-D23:s-499825f622bc',
  "4B-D24:p1": 'op:4B-D24:s-a48ee68c55b9',
  "4B-D24:p2": 'op:4B-D24:s-7149bd1ae871',
  "4B-D25:p1": 'op:4B-D25:s-6cd6eaeb56a6',
  "4B-D25:p2": 'op:4B-D25:s-57652740c88c',
  "4B-D25:p3": 'op:4B-D25:s-287b9df3477f',
  "4B-D26:p1": 'op:4B-D26:s-61d980045ada',
  "4B-D26:p2": 'op:4B-D26:s-f7f180bbb234',
  "4B-D27:p1": 'op:4B-D27:s-723b59a87755',
  "4B-D27:p2": 'op:4B-D27:s-604c10377c63',
  "4B-D27:p3": 'op:4B-D27:s-a5f6cf81496c',
});

export const MANIFIESTO_PASOS_OPERACIONES: ManifiestoPasosOperaciones = Object.freeze({
  version: VERSION_MANIFIESTO_PASOS_OPERACIONES,
  bancoSha256: BANCO_OPERACIONES_SHA256,
  firmaContenidoBanco: FIRMA_CONTENIDO_BANCO_OPERACIONES_V1,
  totalEjercicios: TOTAL_EJERCICIOS_MANIFIESTO_OPERACIONES,
  totalPasos: TOTAL_PASOS_MANIFIESTO_OPERACIONES,
  porEjercicio: PASOS_OPERACIONES_POR_EJERCICIO,
  firmasOriginalesPorEjercicio: FIRMAS_ORIGINALES_POR_EJERCICIO,
  aliasLegadosP11B: ALIAS_PASOS_LEGADOS_P11B,
  idsRetirados: Object.freeze([]),
});

/**
 * Comprueba la integridad estructural del manifiesto (unicidad global, ausencia
 * de colisiones de firmas por ejercicio y no reutilización de IDs retirados).
 */
export function validarManifiestoPasosOperaciones(
  manifiesto: ManifiestoPasosOperaciones
): string[] {
  const errores: string[] = [];
  const idsGlobales = new Set<string>();
  const retirados = new Set(manifiesto.idsRetirados);

  for (const idRet of retirados) {
    if (typeof idRet !== 'string' || idRet.trim().length === 0) {
      errores.push('idsRetirados contiene un identificador inválido.');
    }
  }

  for (const [ejercicioId, entradas] of Object.entries(manifiesto.porEjercicio)) {
    const firmasEnEj = new Set<string>();
    for (const entrada of entradas) {
      if (typeof entrada.pasoId !== 'string' || entrada.pasoId.trim().length === 0) {
        errores.push(`Entrada sin pasoId válido en ejercicio "${ejercicioId}".`);
        continue;
      }
      if (retirados.has(entrada.pasoId)) {
        errores.push(
          `El pasoId retirado "${entrada.pasoId}" no puede reutilizarse en "${ejercicioId}".`
        );
      }
      if (idsGlobales.has(entrada.pasoId)) {
        errores.push(`pasoId duplicado globalmente: "${entrada.pasoId}".`);
      }
      idsGlobales.add(entrada.pasoId);

      if (firmasEnEj.has(entrada.firmaContenido)) {
        errores.push(
          `Firma de contenido ambigua en ejercicio "${ejercicioId}": "${entrada.firmaContenido}".`
        );
      }
      firmasEnEj.add(entrada.firmaContenido);
    }
  }

  return errores;
}

/**
 * Resuelve de forma inequívoca los `pasoId` estables para todos los pasos de un
 * ejercicio consultando exclusivamente el manifiesto externo.
 * Lanza un error controlado si:
 * - el ejercicio no figura en el manifiesto,
 * - algún paso carece de correspondencia (p. ej. inserción o edición sin actualizar manifiesto),
 * - existen firmas duplicadas/ambiguas en el ejercicio o en el manifiesto,
 * - algún `pasoId` figura en `idsRetirados`.
 *
 * Nunca recurre silenciosamente a `paso.orden`.
 */
export function resolverPasoIdsEjercicio(
  ejercicio: Pick<EjercicioCombinado, 'id' | 'pasos'>,
  manifiesto: ManifiestoPasosOperaciones = MANIFIESTO_PASOS_OPERACIONES
): string[] {
  const entradas = Object.prototype.hasOwnProperty.call(manifiesto.porEjercicio, ejercicio.id)
    ? manifiesto.porEjercicio[ejercicio.id]
    : undefined;
  if (!entradas) {
    throw new Error(
      `Ejercicio "${ejercicio.id}" sin entradas en el manifiesto de identificadores de paso (v${manifiesto.version}).`
    );
  }

  const retirados = new Set(manifiesto.idsRetirados);
  const porFirma = new Map<string, EntradaManifiestoPaso>();
  for (const entrada of entradas) {
    if (retirados.has(entrada.pasoId)) {
      throw new Error(
        `El pasoId retirado "${entrada.pasoId}" no puede reutilizarse en el ejercicio "${ejercicio.id}".`
      );
    }
    if (porFirma.has(entrada.firmaContenido)) {
      throw new Error(
        `Correspondencia ambigua en el manifiesto para el ejercicio "${ejercicio.id}": firma "${entrada.firmaContenido}" duplicada.`
      );
    }
    porFirma.set(entrada.firmaContenido, entrada);
  }

  const firmasVistas = new Set<string>();
  const resultado: string[] = [];
  for (const paso of ejercicio.pasos) {
    const firma = calcularFirmaContenidoPasoOperaciones(paso);
    if (firmasVistas.has(firma)) {
      throw new Error(
        `Pasos ambiguos e indistinguibles en el ejercicio "${ejercicio.id}" (orden ${paso.orden}): firma "${firma}" repetida.`
      );
    }
    firmasVistas.add(firma);

    const entrada = porFirma.get(firma);
    if (!entrada) {
      throw new Error(
        `Paso sin correspondencia en el manifiesto para el ejercicio "${ejercicio.id}" (orden ${paso.orden}, firma "${firma}").`
      );
    }
    resultado.push(entrada.pasoId);
  }

  return resultado;
}

/**
 * Determina si se dispone de prueba rigurosa de que los datos corresponden a la
 * versión original exacta del banco (incluyendo contenido y orden de los pasos).
 * `banco_ref.firma_ids` NO es suficiente por sí sola y no se acepta aquí.
 */
export function esVersionBancoOriginalVerificada(
  opciones?: OpcionesVerificacionVersionBanco,
  manifiesto: ManifiestoPasosOperaciones = MANIFIESTO_PASOS_OPERACIONES
): boolean {
  if (!opciones) return false;
  if (opciones.sha256Banco !== undefined && opciones.sha256Banco === manifiesto.bancoSha256) {
    return true;
  }
  if (
    opciones.firmaContenidoBanco !== undefined &&
    opciones.firmaContenidoBanco === manifiesto.firmaContenidoBanco
  ) {
    return true;
  }
  if (
    opciones.ejercicioId !== undefined &&
    opciones.firmaContenidoEjercicio !== undefined &&
    Object.prototype.hasOwnProperty.call(
      manifiesto.firmasOriginalesPorEjercicio,
      opciones.ejercicioId
    ) &&
    manifiesto.firmasOriginalesPorEjercicio[opciones.ejercicioId] ===
      opciones.firmaContenidoEjercicio
  ) {
    return true;
  }
  return false;
}

export function esAliasPasoLegadoP11B(pasoId: string): boolean {
  return LEGACY_ALIAS_RE.test(pasoId);
}

/**
 * Resuelve un alias histórico P11-B (`${ejercicioId}:p${pasoOrden}`) al
 * `pasoId` estable únicamente cuando se demuestra la versión original del banco.
 */
export function resolverAliasPasoLegadoP11B(
  alias: string,
  opciones?: OpcionesVerificacionVersionBanco,
  manifiesto: ManifiestoPasosOperaciones = MANIFIESTO_PASOS_OPERACIONES
): ResultadoResolucionAliasP11B {
  if (!esVersionBancoOriginalVerificada(opciones, manifiesto)) {
    return {
      resuelto: false,
      pasoId: null,
      aliasLegado: alias,
      motivo: 'version_banco_no_verificada',
    };
  }
  const pasoId = Object.prototype.hasOwnProperty.call(manifiesto.aliasLegadosP11B, alias)
    ? manifiesto.aliasLegadosP11B[alias]
    : undefined;
  if (!pasoId) {
    return {
      resuelto: false,
      pasoId: null,
      aliasLegado: alias,
      motivo: 'alias_no_encontrado',
    };
  }
  return {
    resuelto: true,
    pasoId,
    aliasLegado: alias,
    motivo: 'version_banco_verificada',
  };
}

/**
 * Determina cómo debe identificarse una evaluación histórica sin mutar el registro:
 * - Si ya contiene un `pasoId` estable, lo conserva directamente.
 * - Si contiene un alias P11-B (`ejercicio:pN`), solo lo traduce al `pasoId` estable
 *   cuando se ha demostrado la versión original del banco.
 * - Si carece de `pasoId` (pre-P11-B), solo lo asocia al `pasoId` estable cuando se
 *   ha demostrado la versión original del banco; en caso contrario, lo mantiene
 *   agrupado como histórico por orden sin atribuirlo a ningún paso reordenado.
 */
export function resolverPasoEstableParaEvaluacionHistorica(
  evaluacion: Pick<EvaluacionPaso, 'ejercicioId' | 'pasoOrden' | 'pasoId'>,
  opciones?: OpcionesVerificacionVersionBanco,
  manifiesto: ManifiestoPasosOperaciones = MANIFIESTO_PASOS_OPERACIONES
): ResultadoResolucionEvaluacionHistorica {
  const versionVerificada = esVersionBancoOriginalVerificada(
    { ...opciones, ejercicioId: opciones?.ejercicioId ?? evaluacion.ejercicioId },
    manifiesto
  );

  if (evaluacion.pasoId !== undefined) {
    if (!esAliasPasoLegadoP11B(evaluacion.pasoId)) {
      return {
        estado: 'paso_id_estable',
        pasoId: evaluacion.pasoId,
        pasoOrden: evaluacion.pasoOrden,
        claveAgrupacion: `id:${evaluacion.pasoId}`,
      };
    }
    if (versionVerificada) {
      const pasoId = Object.prototype.hasOwnProperty.call(
        manifiesto.aliasLegadosP11B,
        evaluacion.pasoId
      )
        ? manifiesto.aliasLegadosP11B[evaluacion.pasoId]
        : undefined;
      if (pasoId) {
        return {
          estado: 'alias_p11b_resuelto',
          pasoId,
          aliasLegado: evaluacion.pasoId,
          pasoOrden: evaluacion.pasoOrden,
          claveAgrupacion: `id:${pasoId}`,
        };
      }
    }
    return {
      estado: 'alias_p11b_sin_verificar',
      pasoId: null,
      aliasLegado: evaluacion.pasoId,
      pasoOrden: evaluacion.pasoOrden,
      claveAgrupacion: `alias:${evaluacion.pasoId}`,
    };
  }

  if (versionVerificada) {
    const aliasEsperado = `${evaluacion.ejercicioId}:p${evaluacion.pasoOrden}`;
    const pasoId = Object.prototype.hasOwnProperty.call(
      manifiesto.aliasLegadosP11B,
      aliasEsperado
    )
      ? manifiesto.aliasLegadosP11B[aliasEsperado]
      : undefined;
    if (pasoId) {
      return {
        estado: 'historico_orden_resuelto',
        pasoId,
        pasoOrden: evaluacion.pasoOrden,
        claveAgrupacion: `id:${pasoId}`,
      };
    }
  }

  return {
    estado: 'historico_orden_sin_verificar',
    pasoId: null,
    pasoOrden: evaluacion.pasoOrden,
    claveAgrupacion: `orden:${evaluacion.pasoOrden}`,
  };
}
