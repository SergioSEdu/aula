import { useMemo } from 'react';
import katex from 'katex';

interface MathDisplayProps {
  latex: string;
  fallback: string;
  displayMode?: boolean;
  className?: string;
}

/**
 * Renderiza expresiones matemáticas con KaTeX (paquete local offline-safe)
 * y ofrece siempre un fallback legible en texto/Unicode si ocurre algún error.
 */
export function MathDisplay({
  latex,
  fallback,
  displayMode = false,
  className = '',
}: MathDisplayProps) {
  const rendered = useMemo(() => {
    try {
      return {
        ok: true as const,
        html: katex.renderToString(latex, {
          displayMode,
          throwOnError: true,
          strict: false,
          trust: false,
          output: 'html',
        }),
      };
    } catch {
      return { ok: false as const, html: '' };
    }
  }, [latex, displayMode]);

  if (!rendered.ok) {
    return (
      <span
        className={`math-fallback inline-block text-slate-900 ${displayMode ? 'my-1 text-base font-medium' : ''} ${className}`}
        title="Modo texto legible (fallback sin KaTeX)"
      >
        {fallback}
      </span>
    );
  }

  if (displayMode) {
    return (
      <div
        className={`overflow-x-auto max-w-full ${className}`}
        dangerouslySetInnerHTML={{ __html: rendered.html }}
        aria-label={fallback}
      />
    );
  }

  return (
    <span
      className={`inline-block align-middle max-w-full overflow-x-auto ${className}`}
      dangerouslySetInnerHTML={{ __html: rendered.html }}
      aria-label={fallback}
    />
  );
}
