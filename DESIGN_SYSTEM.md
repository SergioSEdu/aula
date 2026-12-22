# Sistema de Diseño — AULA (`Sergio S. Edu`)

> **Documento de referencia obligatorio.**  
> Toda nueva página, asignatura, módulo, tarjeta o componente que se añada al repositorio `sergiosedu/aula` debe respetar la identidad visual, los tokens y las reglas recogidas en este documento, salvo excepción justificada expresamente.  
> Todos los valores aquí documentados han sido extraídos directamente de `index.html`, `src/index.css`, `src/App.tsx`, `src/components/*`, `src/data/curriculum.ts` y la hoja CSS compilada por Tailwind CSS v4.

---

## 1. Principios de identidad visual

- **Estética editorial calmada de aula:** lienzo neutro frío muy suave (`#F6F8FB`), superficies blancas puras (`#FFFFFF`) con **una sola elevación plana** (borde fino de `1px`, sin sombras dramáticas ni tarjetas anidadas en cascada).
- **Sobriedad y foco:** sin gradientes llamativos, sin puntos parpadeantes decorativos, sin barras laterales gruesas de acento (`border-l-4`) y sin ruido técnico en la interfaz del alumnado.
- **Doble codificación semántica:** ningún estado ni nivel de jerarquía depende solo del color; siempre se acompaña de texto explícito, orden numérico o icono (`✓`, `✗`, `1.º–4.º`).
- **Interfaz serena sin avisos técnicos redundantes:** no incluye analítica propia, registro de alumnos, controles bloqueados sin función ni advertencias defensivas repetidas; la información práctica para familias se centraliza en la sección *Privacidad*.

---

## 2. Paleta cromática (valores exactos extraídos)

> Tailwind CSS v4 define sus escalas nativas en `oklch(...)`. A continuación se incluye la equivalencia exacta en **HEX (sRGB)** junto con el token real de clase y su valor `oklch`.

### 2.1. Neutros y estructura (uso principal ~90 %)

| Función | Token / Clase real | HEX | OKLCH compilado |
| :--- | :--- | :--- | :--- |
| Lienzo global (`html`, raíz app) | `bg-[#f6f8fb]` | `#F6F8FB` | Valor literal HEX |
| Superficie principal (tarjetas, cabecera, pie) | `bg-white` | `#FFFFFF` | — |
| Superficie cabecera translúcida | `bg-white/95` | `#FFFFFF` (95 %) | — |
| Tinta base (`html`) | `#0f172a` | `#0F172A` | Valor literal HEX |
| Tinta primaria / botón principal / estado activo | `slate-900` | `#0F172B` | `oklch(20.8% .042 265.755)` |
| Hover de botón primario / subtítulos énfasis | `slate-800` | `#1D293D` | `oklch(27.9% .041 260.031)` |
| Texto de cuerpo enfatizado / etiquetas | `slate-700` | `#314158` | `oklch(37.2% .044 257.287)` |
| Texto secundario / enlaces inactivos | `slate-600` | `#45556C` | `oklch(44.6% .043 257.281)` |
| Metadatos / notas discretas | `slate-500` | `#62748E` | `oklch(55.4% .046 257.417)` |
| Iconos sutiles / estados vacíos | `slate-400` | `#90A1B9` | `oklch(70.4% .04 256.788)` |
| Texto atenuado sobre fondo `slate-900` | `slate-300` | `#CAD5E2` | `oklch(86.9% .022 252.894)` |
| Fórmula / código secundario sobre oscuro | `slate-200` / `slate-100` | `#E2E8F0` / `#F1F5F9` | `oklch(92.9% .013 255.508)` / `oklch(96.8% .007 247.896)` |
| Borde de inputs y botones secundarios | `border-slate-300` | `#CAD5E2` | `oklch(86.9% .022 252.894)` |
| Borde estructural estándar (tarjetas, cabecera, pie) | `border-slate-200` | `#E2E8F0` | `oklch(92.9% .013 255.508)` |
| Divisor interno suave | `border-slate-100` | `#F1F5F9` | `oklch(96.8% .007 247.896)` |
| Fondo de contenedor segmentado (pestañas) | `bg-slate-200/80` | `#E2E8F0` (80 %) | — |
| Hover sutil / fondos secundarios | `bg-slate-100` | `#F1F5F9` | `oklch(96.8% .007 247.896)` |
| Fondo de bloques interiores / tarjetas inactivas | `bg-slate-50` (`bg-slate-50/70`, `/80`) | `#F8FAFC` | `oklch(98.4% .003 247.858)` |

### 2.2. Colores semánticos y de jerarquía matemática

| Uso semántico | Fondo (HEX) | Borde (HEX) | Texto / Icono (HEX) |
| :--- | :--- | :--- | :--- |
| **1.º Paréntesis y corchetes** / Camino alternativo / Tarjeta diagnóstica | `blue-50` `#EFF6FF` (`blue-50/50`, `/60`) | `blue-200` `#BEDBFF` (`hover: border-blue-700` `#1447E6`) | `blue-900` `#1C398E`, `blue-950` `#162456` |
| **2.º Potencias, raíces y logaritmos** | `violet-50` `#F5F3FF` | `violet-200` `#DDD6FF` | `violet-900` `#4D179A` |
| **3.º Multiplicaciones y divisiones** / Avisos de dominio / Riesgo medio | `amber-50` `#FFFBEB`, `amber-100` `#FEF3C6` | `amber-200` `#FEE685`, `amber-300` `#FFD230` | `amber-700` `#BB4D00`, `amber-900` `#7B3306`, `amber-950` `#461901` |
| **4.º Sumas y restas** / Acierto / *«Hazlo así ✓»* / Disponible | `emerald-50` `#ECFDF5` (`/70`), `emerald-100` `#D0FAE5`, activo `emerald-700` `#007A55` | `emerald-200` `#A4F4CF`, `emerald-300` `#5EE9B5`, activo `emerald-700` `#007A55` | `emerald-700` `#007A55`, `emerald-800` `#006045`, `emerald-900` `#004F3B`, `emerald-950` `#002C22` |
| **Error / Fallo** / *«NO lo hagas así ✗»* / Barreras curriculares / Borrado | `red-50` `#FEF2F2` (`/50`, `/70`), `red-100` `#FFE2E2`, activo `red-700` `#C10007` (hover `red-800` `#9F0712`) | `red-200` `#FFC9C9`, `red-300` `#FFA2A2`, activo `red-700` `#C10007` | `red-700` `#C10007`, `red-800` `#9F0712`, `red-900` `#82181A`, `red-950` `#460809` |

---

## 3. Tipografías y jerarquía tipográfica

Las fuentes se cargan desde Google Fonts en `index.html` y se declaran en `src/index.css` mediante `@theme`:

| Rol | Token Tailwind | Familia real | Pesos cargados |
| :--- | :--- | :--- | :--- |
| **Display / Títulos y marca** (`h1`, `h2`, `h3`, `h4`, wordmark) | `font-display` | `"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif` | `500`, `600`, `700` |
| **Cuerpo e interfaz** (`html`) | `font-sans` | `"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif` | `400`, `500`, `600`, `700` |
| **Código, IDs, símbolos y fallback matemático** | `font-mono` / `.math-fallback` | `"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace` | `400`, `500`, `600` |
| **Notación matemática** | KaTeX (`katex/dist/katex.min.css`) | Fuentes KaTeX empaquetadas localmente en `dist/assets/` | Nativo KaTeX |

**Reglas tipográficas globales (`src/index.css`):**
- Suavizado de fuentes: `-webkit-font-smoothing: antialiased`.
- Títulos (`h1–h4`): `text-wrap: balance` para evitar palabras huérfanas.
- Cifras alineadas en contadores, IDs, tablas y botones de paso: `tabular-nums` (`.math-fallback` incluye `font-variant-numeric: tabular-nums` y `letter-spacing: -0.01em`).
- Bloques `.katex-display`: `margin: 0.4em 0`, `overflow-x: auto`, `overflow-y: hidden`, `padding-bottom: 0.15rem`.

### Escala tipográfica real usada en la interfaz

| Elemento | Clases exactas |
| :--- | :--- |
| Titular hero de portada | `text-4xl md:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08]` |
| Título de página (Hub, Curso, Lab) | `text-3xl md:text-4xl font-bold tracking-tight text-slate-900` |
| Título de panel (Progreso, Privacidad, Docente) | `text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight` |
| Encabezado de sección principal | `text-2xl font-semibold text-slate-900` |
| Título de tarjeta de asignatura / curso | `text-xl font-semibold text-slate-900` |
| Subtítulo de sección / tarjeta secundaria | `text-lg font-semibold text-slate-900` |
| Título compacto de bloque / card | `text-base font-semibold text-slate-900` |
| Texto introductorio (hero) | `text-base md:text-lg text-slate-600 leading-relaxed` |
| Cuerpo estándar | `text-sm text-slate-600` o `text-slate-700 leading-relaxed` |
| Navegación superior | `text-sm font-medium text-slate-600` |
| Metadatos, etiquetas, botones compactos, migas de pan | `text-xs font-medium` / `font-semibold` |
| Etiquetas compactas en filtros/listas | `text-[11px] font-medium` |

---

## 4. Cabecera, navegación y pie de página

### 4.1. Cabecera fija (`<header>`)
- Contenedor: `sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200`.
- Ancho interior: `max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-8`.
- **Contrato estricto de 3 zonas en una sola línea:**
  1. **Izquierda (marca):** un único wordmark textual (`Sergio S. Edu`) con `font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0`. Sin subtítulos ni etiquetas anexas.
  2. **Centro (navegación, `hidden md:flex items-center gap-6 text-sm font-medium text-slate-600`):** enlaces de 1–2 palabras con subrayado inferior (`py-1 border-b-2`). Activo: `border-slate-900 text-slate-900`; inactivo: `border-transparent hover:text-slate-900`.
     - En vistas generales: *Asignaturas · Cómo funciona · Privacidad*.
     - Dentro de Matemáticas: *Portada · Por curso · Por tema · Mi progreso*.
  3. **Derecha (1 acción primaria):** botón `bg-slate-900 text-white px-4 py-2 text-xs font-semibold rounded-md` (*Entrar en Matemáticas* o *Mi progreso (N)*).
- **Sub-barra móvil (`md:hidden`):** `border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto` con botones `px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0`.

### 4.2. Migas de pan (Breadcrumbs)
- Colocadas sobre el título principal en vistas interiores (`Hub`, `Curso`, `Operaciones`):  
  `flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600` con separador `/` (`aria-hidden="true"`), enlaces `hover:text-slate-900 underline underline-offset-4` y página actual en `font-medium text-slate-900`.

### 4.3. Pie de página (`<footer>`)
- Contenedor: `border-t border-slate-200 bg-white mt-12`.
- Interior: `max-w-6xl mx-auto px-4 md:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500`.
- Izquierda: texto breve de marca y uso sin registro (`Sergio S. Edu · Sergio Somalo · Recursos educativos sin registro de alumnado.`).
- Derecha: enlaces discretos (`Privacidad`, `Acceso docente`) con `hover:text-slate-900`. **Las herramientas internas docentes nunca aparecen en la barra superior pública.**

---

## 5. Diseño de tarjetas, botones, paneles y componentes

### 5.1. Escala de radios de borde
- Paneles y tarjetas principales: `rounded-xl` (`12px`).
- Subcontenedores internos (KPIs, cajas matemáticas, alertas, selector segmentado, cajas de teoría): `rounded-lg` (`8px`).
- Botones, inputs, selects, pestañas y celdas del mapa de calor: `rounded-md` (`6px`).
- Filtros micro (`dificultad`, accesos de curso dentro de tarjeta): `rounded` (`4px`).

### 5.2. Tarjetas
- **Activa / interactiva:** `bg-white border border-slate-300 hover:border-slate-900 rounded-xl p-6` (o `p-5`). Sin sombra pesada.
- **Inactiva / *Próximamente*:** `bg-slate-50/80 border border-slate-200 rounded-xl p-6` (o `p-5`). Sin hover de acción ni enlace roto.
- **Destacada diagnóstica (`6.º → 1.º`):** `bg-blue-50/50 border border-blue-200 hover:border-blue-700 rounded-xl p-6`.
- **Tarjetas KPI:** `bg-white border border-slate-200 rounded-lg p-5`, valor `text-3xl font-semibold tabular-nums`.
- **Sin píldoras estáticas:** los metadatos (etapa, normativa, nº de ejercicios, disponibilidad) se escriben como texto plano separado por `·`.

### 5.3. Botones y controles interactivos
- **Primario:** `px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800` (en cabecera/paneles compactos: `px-3.5 py-2 text-xs`).
- **Secundario:** `px-5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50` (compacto: `px-3.5 py-2 text-xs text-slate-700`).
- **Terciario / enlace textual:** `text-sm font-semibold text-slate-900 hover:text-slate-600` (con flecha `ArrowRight`) o `text-xs underline underline-offset-4`.
- **Control segmentado (curso / modo de hub / filtro de hallazgos):** contenedor `inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg` (o `bg-slate-100 rounded-md`); activo `bg-white text-slate-900 shadow-sm`, inactivo `text-slate-600 hover:text-slate-900`.
- **Acción destructiva / confirmación:** `bg-red-700 hover:bg-red-800 text-white` (confirmación en línea, nunca `window.confirm` ni `window.alert`).
- **Deshabilitado:** `disabled:opacity-40 disabled:cursor-not-allowed`. No deben mostrarse botones deshabilitados permanentes de funciones futuras no operativas.

### 5.4. Inputs y selects
- Campo de texto / búsqueda: `text-xs` o `text-sm`, `bg-white` o `bg-slate-50`, `border border-slate-300 rounded-md`, foco `focus:outline-none focus:ring-2 focus:ring-slate-900`.
- Selector de categoría (`<select>`): `px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900`.

### 5.5. Bloques didácticos característicos
- **Caja de expresión matemática:** `py-4 px-5 bg-slate-50 border border-slate-200 rounded-lg`.
- **Comparativa *Hazlo así ✓* vs *NO lo hagas así ✗*:** rejilla `grid-cols-1 md:grid-cols-2 gap-4` con cajas `p-4 rounded-lg border` en `emerald-50/70` (`border-emerald-200`) y `red-50/70` (`border-red-200`).
- **Alerta de dominio:** `flex items-start gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-950`.
- **Solución final destacada:** `p-4 rounded-lg bg-slate-900 text-white` con botón blanco invertido.
- **Tabla de mapa de calor:** envuelta en `bg-white border border-slate-200 rounded-xl overflow-hidden` + `overflow-x-auto`, cabecera `bg-slate-50 text-xs font-semibold text-slate-600`, divisores `divide-y divide-slate-100`, celdas `rounded-md border text-xs tabular-nums` graduadas en `slate-50`, `emerald-50`, `amber-50`, `amber-100`, `red-100`.

---

## 6. Espaciados, márgenes y proporciones

- **Contenedor principal (`<main>`):** `flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-8 md:py-12` (`max-w-6xl` = `1152px`).
- **Anchuras de lectura:**
  - Bloque hero / textos largos: `max-w-xl`, `max-w-2xl` o `max-w-3xl`.
  - Formulario de acceso docente: `max-w-md mx-auto py-8`.
- **Ritmo vertical entre secciones:**
  - Portada: `space-y-16`.
  - Vistas interiores (Hub, Curso, Lab, Progreso, Docente): `space-y-8`.
  - Dentro de paneles/tarjetas: `space-y-4` a `space-y-6`.
  - Entre título y descripción: `space-y-1.5` / `mt-1`–`mt-2`.
- **Padding de contenedores:**
  - Paneles grandes / formularios: `p-6 md:p-8`.
  - Tarjetas estándar: `p-5` o `p-6`.
  - Cajas internas didácticas: `p-4`.
  - Leyenda / listados: `p-3.5` o `px-4 py-3`.
- **Huecos de rejilla (`gap`):** `gap-1` / `gap-1.5` en controles agrupados, `gap-3` en leyenda/KPIs compactos, `gap-4` en comparativas, `gap-5` en rejillas de tarjetas, `gap-6` en split de laboratorio, `gap-8` en cabecera, `gap-10` en hero dividido.
- **Scroll y anclas:** `scroll-mt-24` en secciones con enlace directo (`#asignaturas`, `#metodologia`) para librar la cabecera fija de `h-16` (`64px`).

---

## 7. Iconografía, ilustraciones y recursos gráficos

- **Librería única de iconos:** `lucide-react` (sin emojis decorativos en etiquetas de UI).
- **Tamaños reales utilizados:** `w-3 h-3` (micro-estados ✓/✗ en pestañas de paso), `w-3.5 h-3.5` (botones compactos, búsqueda, pie de página), `w-4 h-4` (flechas, chevrón, iconos de lista, alertas), `w-5 h-5` (títulos de panel docente/login).
- **Inventario actual de iconos:**
  - `App.tsx`: `ArrowRight`, `BookOpen`, `ChevronDown`, `ChevronUp`, `Layers`, `Search`, `Shield`.
  - `StepPlayer.tsx`: `AlertTriangle`, `ArrowLeft`, `ArrowRight`, `Check`, `GitBranch`, `RotateCcw`, `X`.
  - `HeatmapPanel.tsx`: `Download`, `RotateCcw`.
  - `TeacherPanel.tsx`: `AlertTriangle`, `CheckCircle2`, `Copy`, `Check`, `Download`, `FileCode2`, `Lock`, `LogOut`, `ShieldCheck`, `XCircle`.
- **Gráficos / contenido visual:** el protagonismo visual recae en la tipografía, la codificación cromática de jerarquía y el renderizado tipográfico **KaTeX** (no se usan imágenes de stock ni ilustraciones externas). Si se añaden imágenes propias en el futuro, deben colocarse en `src/assets/images/` (preservado en producción por `copy-unbundled-src-assets` en `vite.config.ts`) y contar con texto `alt` descriptivo.

---

## 8. Interacciones y animaciones

- **Transiciones suaves y contenidas:** `transition-colors` en botones, tarjetas interactivas, enlaces de cabecera y filas de la lista de ejercicios.
- **Desplazamiento suave:** `scroll-behavior: smooth` en `html` y `behavior: 'smooth'` en saltos entre vistas/secciones.
- **Sin animaciones superfluas:** no hay parallax, rebotes ni efectos de entrada que retrasen la lectura.
- **Elevación mínima:** solo `shadow-sm` en la pestaña activa de los controles segmentados.
- **Accesibilidad de movimiento (`src/index.css`):** bloque obligatorio `@media (prefers-reduced-motion: reduce)` que desactiva `scroll-behavior: smooth` y reduce `animation-duration` y `transition-duration` a `0.01ms`.
- **Listas desplazables controladas:** selector de ejercicios limitado a `max-h-[540px] overflow-y-auto` para mantener el reproductor paso a paso siempre a mano.

---

## 9. Adaptación responsive (móvil, tableta y escritorio)

Breakpoints nativos de Tailwind (`sm: 640px`, `md: 768px`, `lg: 1024px`):

| Componente | Móvil (`< 768px`) | Tableta (`md: ≥ 768px`) | Escritorio (`lg: ≥ 1024px`) |
| :--- | :--- | :--- | :--- |
| Cabecera principal | Oculta `<nav>` central y muestra sub-barra desplazable (`md:hidden`) | Navegación central en una sola línea (`md:flex`) | Igual, dentro de `max-w-6xl` |
| Hero de portada | 1 columna apilada | 1 columna apilada | Split `lg:grid-cols-12` (`7` texto + `5` resumen) |
| Rejillas de asignaturas / temas / cursos | `grid-cols-1` | `md:grid-cols-2` | `lg:grid-cols-3` |
| Leyenda fija de jerarquía | `grid-cols-1` | `sm:grid-cols-2` | `lg:grid-cols-4` |
| Laboratorio (lista + reproductor) | 1 columna apilada | 1 columna apilada | `lg:grid-cols-12` (`4` lista + `8` reproductor) |
| Comparativas (*Por qué / Por qué no*, *Hazlo así / NO*, *Puentes*, *Saberes / Barreras*) | `grid-cols-1` | `md:grid-cols-2` | `md:grid-cols-2` |
| KPIs de progreso / auditoría | `grid-cols-1` (o `grid-cols-2` en docente) | `sm:grid-cols-3` | `lg:grid-cols-4` (auditoría docente) |
| Tablas de datos (mapa de calor) | `overflow-x-auto` horizontal | `overflow-x-auto` si supera ancho | Ancho completo |
| Pie de página | Columna apilada | `sm:flex-row sm:items-center` | Fila horizontal con extremos |

---

## 10. Componentes reutilizables y criterios para crear nuevos

| Componente | Ruta | Función |
| :--- | :--- | :--- |
| `MathDisplay` | `src/components/MathDisplay.tsx` | Renderizado KaTeX (`strict: false`, `trust: false`, `output: 'html'`) con fallback automático a texto/Unicode en `.math-fallback`. |
| `StepPlayer` | `src/components/StepPlayer.tsx` | Reproductor paso a paso reutilizable: enunciado, control de dominio, trampa, navegación directa por paso, *Por qué / Por qué no*, camino alternativo, autoevaluación y selector de error. |
| `HeatmapPanel` | `src/components/HeatmapPanel.tsx` | Vista *Mi progreso*: KPIs, recomendación automática, matriz de calor por categoría × curso y descarga/reinicio del progreso guardado en `localStorage`. |
| `TeacherPanel` | `src/components/TeacherPanel.tsx` | Área interna docente protegida con hash SHA-256 con sal (barrera organizativa en sitio estático), auditoría automática y exportación JSON/Python. |

### Criterios obligatorios al crear nuevas páginas, asignaturas o componentes
1. **Reutilizar tokens exactos:** usar solo `slate`, `blue`, `violet`, `amber`, `emerald`, `red` y el lienzo `#F6F8FB`; no introducir nuevas familias tipográficas ni paletas paralelas.
2. **Respetar el contrato de cabecera de 3 zonas** y ocultar cualquier utilidad interna bajo *Acceso docente* en el pie.
3. **Mantener la doble navegación** (por curso ↔ por temática) cuando una asignatura tenga varios niveles.
4. **Cero anidamiento de tarjetas-dentro-de-tarjetas** con bordes pesados; usar superficie `slate-50` o divisores `border-slate-100`.
5. **Conservar el fallback sin conexión** en toda fórmula nueva mediante `MathDisplay` (`latex` + `fallback`).
6. **Sin diálogos nativos:** nunca usar `window.alert`, `window.confirm` ni `window.open`; emplear confirmaciones en línea como en *Reiniciar progreso*.
7. **Respetar la base `/aula/`** de `vite.config.ts` y evitar URLs absolutas fijas en código de componentes.
8. **Evitar avisos técnicos y controles sin función:** no repetir advertencias sobre privacidad, RGPD o servicios desactivados en pantallas de estudio; explicar con sencillez y exactitud el funcionamiento real en la vista *Privacidad*.

---

## 11. Reglas de accesibilidad y legibilidad

- **Contraste alto:** texto principal `#0F172B` sobre `#FFFFFF` y `#F6F8FB` (ratio > 15:1); texto secundario `#45556C` / `#314158` mantiene ratio ≥ 4.5:1; cajas semánticas combinan fondo `50/100` con texto `900/950`.
- **No depender solo del color:** los estados se refuerzan con texto (*Disponible*, *Próximamente*, *Por qué*, *Por qué NO*), orden numérico (`1.º–4.º`) e iconos (`Check`, `X`, `AlertTriangle`, `CheckCircle2`, `XCircle`).
- **Semántica ARIA verificada en el código:**
  - `role="tablist"`, `role="tab"` y `aria-selected` en pestañas de modo del Hub y selector de pasos.
  - `role="group"` y `aria-label` en selector de curso del laboratorio.
  - `aria-label` en botones de solo icono (*Ejercicio anterior*, *Ejercicio siguiente*, *Volver al inicio*) y en `MathDisplay`.
  - `aria-hidden="true"` en separadores tipográficos decorativos (`·`, `/`).
  - `aria-disabled="true"` cuando proceda en controles temporalmente no disponibles.
- **Foco visible:** `focus:outline-none focus:ring-2 focus:ring-slate-900` en campos de búsqueda, formularios y selectores.
- **Movimiento reducido:** cubierto globalmente por `@media (prefers-reduced-motion: reduce)`.
- **Legibilidad matemática:** toda fórmula dispone de `overflow-x-auto max-w-full` en pantallas estrechas para evitar recortes o desbordamiento horizontal de la página.
- **Idioma declarado:** `<html lang="es">` en `index.html`.
