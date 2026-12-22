# AULA_CURRICULUM — Documentación curricular de referencia

Este directorio está reservado para alojar las matrices curriculares de referencia de AULA y permitir que el auditor automático contraste sus reglas contra documentación verificable del repositorio.

## Estado actual

- **No existe todavía ningún documento curricular contrastado o aprobado en este repositorio.**
- Las reglas implementadas actualmente en `src/utils/curricularRules.ts` se mantienen marcadas explícitamente como `provisional` o `not_verified` hasta que se incorpore el documento original correspondiente.

## Estructura prevista

```text
AULA_CURRICULUM/
├── README.md
└── MATEMATICAS/
    └── sentido-numerico-operaciones-combinadas.md
```

No se han creado matrices inventadas ni reconstruidas de memoria para Matemáticas ni para otras materias.

## Ciclo de estados documentales

1. **`pendiente_contraste`**: marcador de ubicación listo para recibir el documento original aportado por la dirección pedagógica. Mientras un archivo esté en este estado, las reglas del auditor asociadas no pueden considerarse cerradas ni documentadas.
2. **`contrastada`**: el texto original está incorporado al repositorio y se ha comprobado cada regla de `src/utils/curricularRules.ts` línea por línea frente a la fuente.
3. **`aprobada`**: revisión pedagógica finalizada; las reglas respaldadas pueden pasar a `fuenteEstado: 'documentada'`.

## Cómo incorporar el documento original

1. Sustituir el bloque de espera en `MATEMATICAS/sentido-numerico-operaciones-combinadas.md` por el texto íntegro de **«Estudio Curricular Ampliado LOMLOE: Operaciones Combinadas y Sentido Numérico en Matemáticas (De 6.º Primaria a 4.º ESO)»**.
2. Registrar fecha, versión y responsable de revisión en la cabecera del archivo.
3. Solicitar una fase específica de contraste regla por regla frente a `src/utils/curricularRules.ts` antes de cambiar cualquier estado de verificación o reclasificar ejercicios.
