import type { CursoESO, NivelJerarquia } from '../types/contract';

export interface AsignaturaPortal {
  id: string;
  nombre: string;
  estado: 'activa' | 'proximamente';
  descripcion: string;
  etapa: string;
}

export const ASIGNATURAS_PORTAL: AsignaturaPortal[] = [
  {
    id: 'matematicas',
    nombre: 'Matemáticas',
    estado: 'activa',
    descripcion: 'Recorrido por curso (6.º→1.º a 4.º ESO A/B) o por temática. Explicaciones paso a paso, trampas habituales y seguimiento local de tu progreso.',
    etapa: '1.º – 4.º ESO · LOMLOE',
  },
  {
    id: 'informatica',
    nombre: 'Informática',
    estado: 'proximamente',
    descripcion: 'Sistemas operativos, redes, seguridad digital y alfabetización técnica sin rastreo ni cuentas externas.',
    etapa: 'En preparación',
  },
  {
    id: 'pensamiento-computacional',
    nombre: 'Pensamiento Computacional',
    estado: 'proximamente',
    descripcion: 'Descomposición de problemas, patrones, abstracción y diseño de algoritmos guiados.',
    etapa: 'En preparación',
  },
  {
    id: 'tecnologia',
    nombre: 'Tecnología',
    estado: 'proximamente',
    descripcion: 'Electricidad, mecanismos, materiales, dibujo técnico y documentación de proyectos de taller.',
    etapa: 'En preparación',
  },
  {
    id: 'programacion',
    nombre: 'Programación',
    estado: 'proximamente',
    descripcion: 'Estructuras de control, funciones, depuración sistemática y prácticas guiadas.',
    etapa: 'En preparación',
  },
  {
    id: 'fotografia',
    nombre: 'Fotografía',
    estado: 'proximamente',
    descripcion: 'Composición, triángulo de exposición, luz natural y lectura visual de la imagen.',
    etapa: 'En preparación',
  },
];

export interface ModuloMatematicas {
  id: string;
  titulo: string;
  estado: 'activo' | 'proximamente';
  descripcion: string;
  cursosDisponibles: CursoESO[];
  resumenCursos: string;
}

export const MODULOS_MATEMATICAS: ModuloMatematicas[] = [
  {
    id: 'operaciones-combinadas',
    titulo: 'Operaciones combinadas y sentido numérico',
    estado: 'activo',
    descripcion: 'Jerarquía de operaciones, enteros, fracciones y generatriz, potencias, notación científica, radicales, cálculo financiero (4.º A), racionalización y logaritmos (4.º B).',
    cursosDisponibles: ['primaria6', '1eso', '2eso', '3eso', '4eso_a', '4eso_b'],
    resumenCursos: '6.º→1.º a 4.º ESO (A y B)',
  },
  {
    id: 'fracciones-proporcionalidad',
    titulo: 'Fracciones y proporcionalidad',
    estado: 'proximamente',
    descripcion: 'Equivalencia, regla de tres directa e inversa, repartos proporcionales y porcentajes en contexto.',
    cursosDisponibles: ['1eso', '2eso', '3eso', '4eso_a'],
    resumenCursos: '1.º a 4.º ESO A',
  },
  {
    id: 'algebra',
    titulo: 'Álgebra',
    estado: 'proximamente',
    descripcion: 'Monomios, polinomios, identidades notables, ecuaciones de 1.º y 2.º grado y sistemas.',
    cursosDisponibles: ['1eso', '2eso', '3eso', '4eso_a', '4eso_b'],
    resumenCursos: '1.º a 4.º ESO',
  },
  {
    id: 'funciones',
    titulo: 'Funciones',
    estado: 'proximamente',
    descripcion: 'Tablas, gráficas, rectas, parábolas, proporcionalidad inversa y funciones exponenciales.',
    cursosDisponibles: ['2eso', '3eso', '4eso_a', '4eso_b'],
    resumenCursos: '2.º a 4.º ESO',
  },
  {
    id: 'geometria',
    titulo: 'Geometría',
    estado: 'proximamente',
    descripcion: 'Pitágoras, Tales, áreas, volúmenes, trigonometría y vectores.',
    cursosDisponibles: ['1eso', '2eso', '3eso', '4eso_a', '4eso_b'],
    resumenCursos: '1.º a 4.º ESO',
  },
  {
    id: 'estadistica',
    titulo: 'Estadística y probabilidad',
    estado: 'proximamente',
    descripcion: 'Tablas de frecuencias, parámetros de centralización y dispersión, diagramas de árbol y Laplace.',
    cursosDisponibles: ['1eso', '2eso', '3eso', '4eso_a', '4eso_b'],
    resumenCursos: '1.º a 4.º ESO',
  },
];

export interface ColorJerarquia {
  nivel: NivelJerarquia;
  orden: string;
  nombre: string;
  simbolos: string;
  regla: string;
  className: string;
}

export const LEYENDA_JERARQUIA: ColorJerarquia[] = [
  {
    nivel: 'parentesis',
    orden: '1.º',
    nombre: 'Paréntesis y corchetes',
    simbolos: '( )  [ ]  { }',
    regla: 'Siempre de dentro hacia fuera. Las barras de fracción agrupan como un paréntesis invisible.',
    className: 'bg-blue-50 text-blue-900 border-blue-200',
  },
  {
    nivel: 'potencias',
    orden: '2.º',
    nombre: 'Potencias, raíces y logaritmos',
    simbolos: 'aⁿ  √  log',
    regla: 'Vigila el alcance del signo: -3² ≠ (-3)². Comprueba el dominio antes de calcular.',
    className: 'bg-violet-50 text-violet-900 border-violet-200',
  },
  {
    nivel: 'mult_div',
    orden: '3.º',
    nombre: 'Multiplicaciones y divisiones',
    simbolos: '·  :  /',
    regla: 'Misma prioridad: se resuelven estrictamente de izquierda a derecha.',
    className: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  {
    nivel: 'suma_resta',
    orden: '4.º',
    nombre: 'Sumas y restas',
    simbolos: '+  −',
    regla: 'Último nivel fuera de paréntesis. En fracciones, solo con denominador común (m.c.m.).',
    className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
];

export interface BloqueTeoria {
  titulo: string;
  resumen: string;
  hazloAsiLatex: string;
  hazloAsiTexto: string;
  hazloAsiNota: string;
  noLoHagasLatex: string;
  noLoHagasTexto: string;
  noLoHagasNota: string;
}

export interface PuenteEspiral {
  previoTitulo: string;
  previoCurso?: CursoESO;
  previoLatex: string;
  previoTexto: string;
  previoNota: string;
  siguienteTitulo: string;
  siguienteCurso?: CursoESO;
  siguienteLatex: string;
  siguienteTexto: string;
  siguienteNota: string;
}

export const TEORIA_POR_CURSO: Record<CursoESO, BloqueTeoria[]> = {
  primaria6: [
    {
      titulo: 'Jerarquía elemental en naturales (ℕ)',
      resumen: 'Sin números negativos ni corchetes: primero el paréntesis simple, después multiplicaciones y divisiones de izquierda a derecha, y al final sumas y restas.',
      hazloAsiLatex: '15 - 2 \\cdot (4 + 1) + 12 : 3 = 15 - 10 + 4 = 9',
      hazloAsiTexto: '15 - 2·(4 + 1) + 12:3 = 15 - 10 + 4 = 9',
      hazloAsiNota: 'Se resuelve (4 + 1) = 5, luego 2·5 = 10 y 12:3 = 4.',
      noLoHagasLatex: '15 - 2 \\cdot 5 \\neq 13 \\cdot 5 = 65',
      noLoHagasTexto: '15 - 2·5 ≠ 13·5 = 65',
      noLoHagasNota: 'No restes antes de multiplicar.',
    },
    {
      titulo: 'Cuadrados y cubos (potencia como producto repetido)',
      resumen: 'El exponente indica cuántas veces se multiplica la base por sí misma.',
      hazloAsiLatex: '2^3 + 4^2 = 8 + 16 = 24',
      hazloAsiTexto: '2³ + 4² = 8 + 16 = 24',
      hazloAsiNota: '2³ = 2·2·2 = 8 y 4² = 4·4 = 16.',
      noLoHagasLatex: '2^3 \\neq 2 \\cdot 3 = 6',
      noLoHagasTexto: '2³ ≠ 2·3 = 6',
      noLoHagasNota: 'No multipliques la base por el exponente.',
    },
  ],
  '1eso': [
    {
      titulo: 'Signo menos delante de paréntesis y corchetes',
      resumen: 'Un signo menos delante de un paréntesis cambia el signo de todos los términos que contiene al eliminarlo.',
      hazloAsiLatex: '-(5 - 8) = -5 + 8 = 3',
      hazloAsiTexto: '-(5 - 8) = -5 + 8 = 3',
      hazloAsiNota: 'Opuesto de +5 es −5; opuesto de −8 es +8.',
      noLoHagasLatex: '-(5 - 8) \\neq -5 - 8 = -13',
      noLoHagasTexto: '-(5 - 8) ≠ -5 - 8 = -13',
      noLoHagasNota: 'Error clásico: cambiar solo el primer signo.',
    },
    {
      titulo: 'Diferencia entre -aⁿ y (-a)ⁿ',
      resumen: 'Sin paréntesis, el exponente solo afecta al número y deja fuera el signo menos.',
      hazloAsiLatex: '-3^2 = -9 \\quad \\text{frente a} \\quad (-3)^2 = +9',
      hazloAsiTexto: '-3² = -9 frente a (-3)² = +9',
      hazloAsiNota: 'Con exponente par, los paréntesis deciden el signo del resultado.',
      noLoHagasLatex: '-3^2 \\neq +9',
      noLoHagasTexto: '-3² ≠ +9',
      noLoHagasNota: '−3² significa −(3·3) = −9.',
    },
    {
      titulo: 'Prioridad producto/suma con enteros',
      resumen: 'Aunque aparezcan números negativos, la multiplicación y la división siempre se resuelven antes que la suma o la resta.',
      hazloAsiLatex: '5 + 2 \\cdot (-3) = 5 + (-6) = -1',
      hazloAsiTexto: '5 + 2·(-3) = 5 - 6 = -1',
      hazloAsiNota: 'Primero se multiplica 2 · (−3) = −6.',
      noLoHagasLatex: '5 + 2 \\cdot (-3) \\neq 7 \\cdot (-3) = -21',
      noLoHagasTexto: '5 + 2·(-3) ≠ 7·(-3) = -21',
      noLoHagasNota: 'No sumes 5 + 2 antes del producto.',
    },
  ],
  '2eso': [
    {
      titulo: 'Potencias con exponente entero negativo',
      resumen: 'Un exponente negativo invierte la base; nunca cambia el signo de la base ni convierte el resultado en negativo.',
      hazloAsiLatex: '2^{-3} = \\frac{1}{2^3} = \\frac{1}{8}, \\quad \\left(\\frac{3}{2}\\right)^{-1} = \\frac{2}{3}',
      hazloAsiTexto: '2^(-3) = 1/2³ = 1/8  y  (3/2)^(-1) = 2/3',
      hazloAsiNota: 'Invierte la base y deja el exponente positivo.',
      noLoHagasLatex: '2^{-3} \\neq -6 \\quad \\text{ni} \\quad -8',
      noLoHagasTexto: '2^(-3) ≠ -6 ni -8',
      noLoHagasNota: 'Exponente negativo significa inverso, no opuesto.',
    },
    {
      titulo: 'Fracción generatriz (exacto, periódico puro y mixto)',
      resumen: 'Convierte cualquier decimal exacto o periódico en fracción irreducible antes de operar para no perder precisión.',
      hazloAsiLatex: '0{,}\\overline{3} = \\frac{3}{9} = \\frac{1}{3}, \\quad 0{,}1\\overline{6} = \\frac{16-1}{90} = \\frac{1}{6}',
      hazloAsiTexto: '0,3̂ = 3/9 = 1/3  y  0,16̂ = (16-1)/90 = 1/6',
      hazloAsiNota: 'Tantos 9 como cifras periódicas y tantos 0 como cifras de anteperíodo.',
      noLoHagasLatex: '0{,}\\overline{3} \\neq 0{,}33 = \\frac{33}{100}',
      noLoHagasTexto: '0,3̂ ≠ 0,33',
      noLoHagasNota: 'Truncar el período introduce error acumulado.',
    },
    {
      titulo: 'Fracciones con signo y simplificación previa',
      resumen: 'El signo menos delante de una barra de fracción afecta a todo el numerador. Simplifica antes de sumar con m.c.m.',
      hazloAsiLatex: '\\frac{3}{4} - \\frac{1}{2}\\left(\\frac{2}{3}-\\frac{5}{6}\\right) = \\frac{3}{4} + \\frac{1}{12} = \\frac{5}{6}',
      hazloAsiTexto: '3/4 - 1/2·(2/3 - 5/6) = 3/4 + 1/12 = 5/6',
      hazloAsiNota: 'Primero el paréntesis (−1/6), luego el producto (+1/12) y por último m.c.m.',
      noLoHagasLatex: '-\\frac{3-5}{4} \\neq \\frac{-3-5}{4}',
      noLoHagasTexto: '-(3-5)/4 ≠ (-3-5)/4',
      noLoHagasNota: 'El signo menos cambia ambos términos: (−3 + 5)/4 = 2/4 = 1/2.',
    },
  ],
  '3eso': [
    {
      titulo: 'No distributividad de la raíz y extracción de factores',
      resumen: 'Factoriza el radicando para extraer potencias del índice de la raíz y poder agrupar radicales semejantes.',
      hazloAsiLatex: '3\\sqrt{12} - 2\\sqrt{27} + \\sqrt{75} = 6\\sqrt{3} - 6\\sqrt{3} + 5\\sqrt{3} = 5\\sqrt{3}',
      hazloAsiTexto: '3√12 - 2√27 + √75 = 6√3 - 6√3 + 5√3 = 5√3',
      hazloAsiNota: 'Al dejar todos en √3 se suman como términos semejantes.',
      noLoHagasLatex: '\\sqrt{a + b} \\neq \\sqrt{a} + \\sqrt{b}',
      noLoHagasTexto: '√(a + b) ≠ √a + √b',
      noLoHagasNota: 'La raíz no se reparte respecto a sumas ni restas.',
    },
    {
      titulo: 'Exponentes fraccionarios',
      resumen: 'Transformar radicales a exponentes racionales permite aplicar directamente las propiedades de potencias de la misma base.',
      hazloAsiLatex: '\\frac{8^{2/3} \\cdot \\sqrt{2}}{4^{-1/2}} = \\frac{2^2 \\cdot 2^{1/2}}{2^{-1}} = 2^{7/2} = 8\\sqrt{2}',
      hazloAsiTexto: '(8^(2/3)·√2) / 4^(-1/2) = 2^(7/2) = 8√2',
      hazloAsiNota: 'Se expresa todo en base 2 y se suman/restan los exponentes racionales.',
      noLoHagasLatex: '\\sqrt{-16} \\neq -4',
      noLoHagasTexto: '√(-16) ≠ -4',
      noLoHagasNota: 'Las raíces de índice par de radicando negativo no existen en ℝ.',
    },
    {
      titulo: 'Notación científica avanzada con distinto exponente',
      resumen: 'Antes de sumar o restar, iguala el exponente de 10 (habitualmente al mayor) y al final normaliza la mantisa en [1, 10).',
      hazloAsiLatex: '3{,}2 \\cdot 10^5 + 4 \\cdot 10^4 = 3{,}2 \\cdot 10^5 + 0{,}4 \\cdot 10^5 = 3{,}6 \\cdot 10^5',
      hazloAsiTexto: '3,2·10⁵ + 4·10⁴ = 3,6·10⁵',
      hazloAsiNota: 'Se conserva el exponente común tras sumar las mantisas.',
      noLoHagasLatex: '3{,}2 \\cdot 10^5 + 4 \\cdot 10^4 \\neq 7{,}2 \\cdot 10^9',
      noLoHagasTexto: '3,2·10⁵ + 4·10⁴ ≠ 7,2·10⁹',
      noLoHagasNota: 'Nunca se suman los exponentes al sumar.',
    },
  ],
  '4eso_a': [
    {
      titulo: 'Porcentajes encadenados (índice de variación)',
      resumen: 'Aplicar dos porcentajes sucesivos no equivale a sumarlos ni restarlos directamente: se multiplican sus índices de variación.',
      hazloAsiLatex: '100 \\cdot 1{,}20 \\cdot 0{,}80 = 96 \\quad (-4\\%)',
      hazloAsiTexto: '100 · 1,20 · 0,80 = 96 (−4 %)',
      hazloAsiNota: 'Subir un 20 % y bajar un 20 % produce una bajada neta del 4 %.',
      noLoHagasLatex: '+20\\% - 20\\% \\neq 0\\%',
      noLoHagasTexto: '+20 % seguido de -20 % ≠ 0 %',
      noLoHagasNota: 'El segundo porcentaje actúa sobre la cantidad ya modificada.',
    },
    {
      titulo: 'Interés compuesto frente a interés simple',
      resumen: 'En interés compuesto los intereses generan nuevos intereses cada periodo: A = C · (1 + r)ᵗ.',
      hazloAsiLatex: '1000 \\cdot (1 + 0{,}05)^2 = 1000 \\cdot 1{,}1025 = 1102{,}50\\,\\text{€}',
      hazloAsiTexto: '1000 · (1 + 0,05)² = 1102,50 €',
      hazloAsiNota: 'La potencia afecta a (1 + r) completo, no al capital C.',
      noLoHagasLatex: '1000 \\cdot (1 + 0{,}05)^2 \\neq 1000 \\cdot (1 + 0{,}10)',
      noLoHagasTexto: '1000·(1,05)² ≠ 1000·1,10',
      noLoHagasNota: 'El interés simple (1100 €) no capitaliza los intereses del año 1.',
    },
  ],
  '4eso_b': [
    {
      titulo: 'Racionalización combinada (monomio, índice n y conjugado)',
      resumen: 'Elimina las raíces del denominador multiplicando numerador y denominador por el factor racionalizante adecuado.',
      hazloAsiLatex: '\\frac{2}{\\sqrt{3}-1} - \\frac{\\sqrt{12}}{2} = (\\sqrt{3}+1) - \\sqrt{3} = 1',
      hazloAsiTexto: '2/(√3 - 1) - √12/2 = (√3 + 1) - √3 = 1',
      hazloAsiNota: '(√3 − 1)(√3 + 1) = 3 − 1 = 2 cancela con el 2 del numerador.',
      noLoHagasLatex: '\\frac{2}{\\sqrt{3}-1} \\neq \\frac{2}{3-1}',
      noLoHagasTexto: '2/(√3 - 1) ≠ 2/(3 - 1)',
      noLoHagasNota: 'No se puede elevar al cuadrado solo el denominador.',
    },
    {
      titulo: 'Propiedades y dominio de logaritmos',
      resumen: 'log_a(b) = c ⇔ aᶜ = b, siempre con base a > 0, a ≠ 1 y argumento b > 0.',
      hazloAsiLatex: '2\\log_2 4 + \\log_2 8 - 3\\log_2 2 = 2(2) + 3 - 3(1) = 4',
      hazloAsiTexto: '2·log₂(4) + log₂(8) - 3·log₂(2) = 4 + 3 - 3 = 4',
      hazloAsiNota: 'También se puede agrupar con propiedades: log₂(4²·8 / 2³) = log₂(16) = 4.',
      noLoHagasLatex: '\\log_2(-8) \\notin \\mathbb{R}, \\quad \\log(x+y) \\neq \\log x + \\log y',
      noLoHagasTexto: 'log₂(-8) ∉ ℝ  y  log(x+y) ≠ log x + log y',
      noLoHagasNota: 'El logaritmo de una suma no es la suma de logaritmos.',
    },
  ],
};

export const PUENTES_ESPIRAL: Record<CursoESO, PuenteEspiral> = {
  primaria6: {
    previoTitulo: 'Base de Primaria (RD 157/2022)',
    previoLatex: '12 + 3 \\cdot 4 = 24',
    previoTexto: '12 + 3·4 = 24',
    previoNota: 'Tablas, fracciones positivas sencillas y paréntesis de un solo nivel.',
    siguienteTitulo: 'Salto a 1.º ESO',
    siguienteCurso: '1eso',
    siguienteLatex: '3 - 7 = -4, \\quad -(5 - 8) = 3',
    siguienteTexto: '3 - 7 = -4, -(5 - 8) = 3',
    siguienteNota: 'Se incorporan los números enteros (ℤ), corchetes y la regla de los signos.',
  },
  '1eso': {
    previoTitulo: 'Evaluación diagnóstica (6.º Primaria)',
    previoCurso: 'primaria6',
    previoLatex: '15 - 2\\cdot(4+1) + 12:3 = 9',
    previoTexto: '15 - 2·(4+1) + 12:3 = 9',
    previoNota: 'Asegura la jerarquía en naturales antes de operar con negativos.',
    siguienteTitulo: 'Puente hacia 2.º ESO',
    siguienteCurso: '2eso',
    siguienteLatex: '2^{-3} = \\frac{1}{8}, \\quad 0{,}\\overline{3} = \\frac{1}{3}',
    siguienteTexto: '2^(-3) = 1/8, 0,3̂ = 1/3',
    siguienteNota: 'Entran los racionales (ℚ), generatriz y exponentes enteros negativos.',
  },
  '2eso': {
    previoTitulo: 'Puente desde 1.º ESO',
    previoCurso: '1eso',
    previoLatex: '[(-2)^3 + \\sqrt{49}] \\cdot (-4) - (-18):3 = 10',
    previoTexto: '[(-2)³ + √49]·(-4) - (-18):3 = 10',
    previoNota: 'Dominio firme de regla de signos, corchetes y −a² vs (−a)².',
    siguienteTitulo: 'Puente hacia 3.º ESO',
    siguienteCurso: '3eso',
    siguienteLatex: '3\\sqrt{12} - 2\\sqrt{27} + \\sqrt{75} = 5\\sqrt{3}',
    siguienteTexto: '3√12 - 2√27 + √75 = 5√3',
    siguienteNota: 'Se amplía a ℝ con radicales, exponente fraccionario e intervalos.',
  },
  '3eso': {
    previoTitulo: 'Puente desde 2.º ESO',
    previoCurso: '2eso',
    previoLatex: '\\frac{3}{4} - \\frac{1}{2}\\left(\\frac{2}{3}-\\frac{5}{6}\\right) = \\frac{5}{6}',
    previoTexto: '3/4 - 1/2·(2/3 - 5/6) = 5/6',
    previoNota: 'Fracciones con signo, m.c.m., generatriz y exponentes negativos.',
    siguienteTitulo: 'Itinerarios de 4.º ESO (Mat. A / Mat. B)',
    siguienteCurso: '4eso_b',
    siguienteLatex: 'A = C(1+r)^t \\quad \\text{o} \\quad \\frac{2}{\\sqrt{3}-1} = \\sqrt{3}+1',
    siguienteTexto: 'A = C(1+r)ᵗ (4.º A) o racionalización/logaritmos (4.º B)',
    siguienteNota: 'Matemáticas A se orienta a finanzas y cálculo aplicado; B a racionalización y logaritmos.',
  },
  '4eso_a': {
    previoTitulo: 'Puente desde 3.º ESO',
    previoCurso: '3eso',
    previoLatex: '3{,}2 \\cdot 10^5 + 4 \\cdot 10^4 = 3{,}6 \\cdot 10^5',
    previoTexto: '3,2·10⁵ + 4·10⁴ = 3,6·10⁵',
    previoNota: 'Notación científica, redondeo y análisis de error relativo.',
    siguienteTitulo: 'Comparar con 4.º ESO · Mat. B',
    siguienteCurso: '4eso_b',
    siguienteLatex: '\\log_2 4 + \\log_2 8 = 5',
    siguienteTexto: 'log₂(4) + log₂(8) = 5',
    siguienteNota: 'La vía académica profundiza en racionalización y logaritmos.',
  },
  '4eso_b': {
    previoTitulo: 'Puente desde 3.º ESO',
    previoCurso: '3eso',
    previoLatex: '\\frac{8^{2/3}\\cdot\\sqrt{2}}{4^{-1/2}} = 8\\sqrt{2}',
    previoTexto: '(8^(2/3)·√2)/4^(-1/2) = 8√2',
    previoNota: 'Exponentes fraccionarios y simplificación de radicales.',
    siguienteTitulo: 'Hacia 1.º de Bachillerato',
    siguienteLatex: '\\log_a b = \\frac{\\log b}{\\log a}',
    siguienteTexto: 'log_a(b) = log(b)/log(a)',
    siguienteNota: 'Preparación directa para funciones logarítmicas/exponenciales y números complejos (ℂ).',
  },
};
