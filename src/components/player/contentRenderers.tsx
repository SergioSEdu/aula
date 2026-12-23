import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BloqueContenido } from '../../types/actividad';
import { MathDisplay } from '../MathDisplay';

export interface ContextoRenderizadoContenido {
  forzarTextoPlano: boolean;
  className?: string;
  variante?: 'default' | 'invertido' | 'info';
}

export type RenderizadorBloque<T extends BloqueContenido = BloqueContenido> = (
  bloque: T,
  contexto: ContextoRenderizadoContenido
) => ReactNode;

export type RegistroRenderizadoresContenido = Record<string, RenderizadorBloque>;

function claseTexto(variante: ContextoRenderizadoContenido['variante']): string {
  if (variante === 'invertido') return 'text-white';
  if (variante === 'info') return 'text-blue-950';
  return 'text-slate-900';
}

function renderTexto(
  bloque: Extract<BloqueContenido, { tipo: 'texto' }>,
  contexto: ContextoRenderizadoContenido
): ReactNode {
  return (
    <p
      className={`text-sm leading-relaxed whitespace-pre-line ${claseTexto(contexto.variante)} ${
        contexto.className ?? ''
      }`}
    >
      {bloque.contenido}
    </p>
  );
}

function renderExpresionLatex(
  bloque: Extract<BloqueContenido, { tipo: 'expresion_latex' }>,
  contexto: ContextoRenderizadoContenido
): ReactNode {
  if (contexto.forzarTextoPlano) {
    return (
      <div className={`math-fallback font-medium ${claseTexto(contexto.variante)} ${contexto.className ?? ''}`}>
        {bloque.fallbackTexto}
      </div>
    );
  }
  return (
    <MathDisplay
      latex={bloque.latex}
      fallback={bloque.fallbackTexto}
      displayMode={bloque.displayMode}
      className={`${claseTexto(contexto.variante)} ${contexto.className ?? ''}`.trim()}
    />
  );
}

/**
 * Registro extensible por defecto en P11-B: únicamente `texto` y `expresion_latex`.
 * No se incluyen todavía renderizadores de código, diagramas, imágenes o tablas.
 */
export const RENDERIZADORES_POR_DEFECTO: RegistroRenderizadoresContenido = {
  texto: renderTexto as RenderizadorBloque,
  expresion_latex: renderExpresionLatex as RenderizadorBloque,
};

/**
 * Crea un nuevo registro combinando los renderizadores por defecto con extensiones futuras
 * sin mutar `RENDERIZADORES_POR_DEFECTO`.
 */
export function crearRegistroRenderizadores(
  extensiones?: RegistroRenderizadoresContenido
): RegistroRenderizadoresContenido {
  if (!extensiones) return { ...RENDERIZADORES_POR_DEFECTO };
  return { ...RENDERIZADORES_POR_DEFECTO, ...extensiones };
}

interface ContenidoBloquesProps {
  bloques: BloqueContenido[];
  registro?: RegistroRenderizadoresContenido;
  contexto: ContextoRenderizadoContenido;
}

/**
 * Renderiza secuencialmente un array de bloques de contenido mediante el registro activo.
 * Si encuentra un tipo no registrado, muestra un aviso explícito y seguro en lugar de
 * ocultar el contenido silenciosamente.
 */
export function ContenidoBloques({
  bloques,
  registro = RENDERIZADORES_POR_DEFECTO,
  contexto,
}: ContenidoBloquesProps) {
  return (
    <div className="space-y-3">
      {bloques.map((bloque, idx) => {
        const tipoBloque =
          bloque && typeof bloque === 'object' && 'tipo' in bloque
            ? String((bloque as { tipo: unknown }).tipo)
            : 'desconocido';
        const renderizador = Object.prototype.hasOwnProperty.call(registro, tipoBloque)
          ? registro[tipoBloque]
          : undefined;

        if (!renderizador) {
          const isInvertido = contexto.variante === 'invertido';
          return (
            <div
              key={`unsupported-${idx}-${tipoBloque}`}
              role="alert"
              className={`flex items-start gap-2 px-3 py-2.5 rounded-md border text-xs ${
                isInvertido
                  ? 'bg-slate-800 border-slate-600 text-amber-200'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold">Contenido no compatible con este visor: </span>
                <span>tipo de bloque «{tipoBloque}» sin renderizador registrado.</span>
              </div>
            </div>
          );
        }

        return <div key={`bloque-${idx}-${tipoBloque}`}>{renderizador(bloque, contexto)}</div>;
      })}
    </div>
  );
}
