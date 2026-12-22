# AULA_CURRICULUM — Documentación curricular de referencia

Este directorio aloja las matrices curriculares de referencia de AULA y permite que el auditor automático contraste sus reglas frente a documentación verificable del repositorio.

## Estado actual

- `MATEMATICAS/sentido-numerico-operaciones-combinadas.md`: **`contrastada`** (documento original incorporado el `2026-12-22` y contrastado regla por regla frente a `src/utils/curricularRules.ts`).
- **12 reglas** del motor cuentan ahora con respaldo literal (`fuenteEstado: 'documentada'`).
- **4 reglas** permanecen explícitamente como `fuenteEstado: 'provisional'` (`P6-VALOR-ABSOLUTO`, `P6-RAD-LOG-INCOGNITA`, `3ESO-EXP-FRAC-NOTACION`, `4B-TECHO-CURRICULAR`) porque el documento original no cierra completamente esos matices.
- No se han creado matrices para otras materias ni se ha reclasificado ningún ejercicio automáticamente.

## Estructura actual

```text
AULA_CURRICULUM/
├── README.md
└── MATEMATICAS/
    └── sentido-numerico-operaciones-combinadas.md
```

## Ciclo de estados documentales

1. **`pendiente_contraste`**: marcador de ubicación a la espera del texto original.
2. **`contrastada`**: texto original incorporado al repositorio y contrastado línea por línea frente a `src/utils/curricularRules.ts`.
3. **`aprobada`**: validación pedagógica final por la dirección del proyecto sobre las decisiones límite (`not_verified`, trampas de dominio y candidatos a `Superior`).
