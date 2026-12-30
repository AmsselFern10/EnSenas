import type { Categoria, Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';
import { hasTrainedCameraModel } from '../utils/cameraSessionConfig';
import type { LessonRouteId } from './lessonProgressRepository';

export interface LessonRouteMeta {
  id: LessonRouteId;
  shortLabel: string;
  title: string;
  description: string;
}

export interface LessonQuickQuestion {
  id: string;
  prompt: string;
  options: readonly string[];
  correctIndex: number;
  feedback: string;
}

export interface LessonDefinition {
  id: string;
  routeId: LessonRouteId;
  order: number;
  title: string;
  subtitle: string;
  durationLabel: string;
  articleSlug?: string;
  categoryKeywords: readonly string[];
  supportsCamera?: boolean;
  cameraMode?: 'category' | 'spelling';
  maxShowcaseSigns?: number;
  theoryParagraphs: readonly string[];
  fallbackQuestions: readonly LessonQuickQuestion[];
}

export type LessonStep =
  | {
      kind: 'theory';
      id: string;
      title: string;
      paragraphs: readonly string[];
      articleSlug?: string;
    }
  | {
      kind: 'sign_showcase';
      id: string;
      title: string;
      signs: readonly Sena[];
      categoryName: string;
    }
  | {
      kind: 'quick_check';
      id: string;
      title: string;
      questions: readonly LessonQuickQuestion[];
      senaIdsForSession: readonly string[];
      categoryId: string | null;
    }
  | {
      kind: 'camera_optional';
      id: string;
      title: string;
      description: string;
      categoryId: string;
      categoryName: string;
      mode: 'category' | 'spelling';
    };

export const LESSON_ROUTES: readonly LessonRouteMeta[] = [
  {
    id: 'bases_lsn',
    shortLabel: 'Bases del LSN',
    title: 'Bases del LSN y Cultura Sorda',
    description:
      'Historia, derechos, parámetros manuales, alfabeto, números y gramática visual.',
  },
  {
    id: 'comunicacion_diaria',
    shortLabel: 'Comunicación',
    title: 'Vocabulario y Comunicación Cotidiana',
    description:
      'Saludos, familia, estados de ánimo, tiempo, entorno y expresiones para el aula.',
  },
];

export const LESSON_CATALOG: readonly LessonDefinition[] = [
  // RUTA 1 — Bases del LSN y Cultura Sorda (6 unidades)
  // Orden contrastado con ANSNIC (1997), CD-SINAPRED, Vos TV, Playlist de Introducción al ISN
  // y 03b_como_funciona_el_lsn.md: sensibilización -> 5 parámetros -> alfabeto -> números
  // (79.35 % de familias ANSNIC son alfanuméricas) -> configuraciones -> gramática visual.
  {
    id: 'r1-u1-comunidad-historia',
    routeId: 'bases_lsn',
    order: 1,
    title: 'Comunidad Sorda, historia y trato respetuoso',
    subtitle: 'Origen en Nicaragua, Leyes 675/763 y decálogo de convivencia.',
    durationLabel: '4 min',
    articleSlug: 'historia-del-lsn',
    categoryKeywords: [],
    theoryParagraphs: [
      'El Lenguaje de Señas Nicaragüense (LSN) es una lengua visual propia nacida en el encuentro cotidiano de niñas, niños y jóvenes Sordos en Nicaragua. La Ley N.° 675 (2009) lo reconoce oficialmente y la Ley N.° 763 respalda los derechos e inclusión.',
      'Se escribe «persona Sorda» y «comunidad Sorda» con «S» mayúscula para reconocer su identidad lingüística y cultural. Para conversar con respeto: mantén contacto visual, ubica tu rostro con buena luz y dirige la mirada a la persona Sorda (no al intérprete).',
      'EnSeñas es una herramienta de estudio inicial: no traduce conversaciones ni sustituye a docentes o intérpretes de LSN.',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u1-q1',
        prompt: '¿Qué término respetuoso reconoce la identidad lingüística y cultural?',
        options: ['Sordomudo', 'Persona Sorda', 'Discapacitado auditivo'],
        correctIndex: 1,
        feedback: '«Persona Sorda» o «comunidad Sorda» con «S» mayúscula respeta su identidad cultural.',
      },
      {
        id: 'r1-u1-q2',
        prompt: '¿Qué ley reconoce oficialmente el LSN en Nicaragua?',
        options: ['Ley N.° 675', 'Ley de tránsito', 'No existe reconocimiento legal'],
        correctIndex: 0,
        feedback: 'La Ley N.° 675 (2009) reconoce oficialmente el Lenguaje de Señas Nicaragüense.',
      },
      {
        id: 'r1-u1-q3',
        prompt: 'Al conversar en un espacio con intérprete de LSN, ¿a quién debes mirar?',
        options: [
          'Únicamente al intérprete',
          'Al piso o al teléfono',
          'Directamente a la persona Sorda',
        ],
        correctIndex: 2,
        feedback: 'La conversación es directamente con la persona Sorda; el intérprete es el puente lingüístico.',
      },
    ],
  },
  {
    id: 'r1-u2-parametros-lsn',
    routeId: 'bases_lsn',
    order: 2,
    title: 'Los 5 parámetros del LSN',
    subtitle: 'Qué compone cada seña (Stokoe) y por qué no es mímica.',
    durationLabel: '4 min',
    articleSlug: 'como-funciona-el-lsn',
    categoryKeywords: [],
    theoryParagraphs: [
      'A diferencia del español hablado (una sílaba tras otra), una seña reúne al mismo tiempo cinco parámetros simultáneos (Stokoe): configuración manual, ubicación o punto de articulación, movimiento, orientación de la palma y rasgos no manuales.',
      'Los rasgos no manuales (cejas, mirada, postura de la cabeza y expresión facial) cumplen funciones gramaticales reales: distinguen preguntas abiertas, preguntas de sí/no y negaciones.',
      'Cambiar uno solo de estos componentes puede cambiar por completo el significado de la seña, como cambiar una letra distingue «casa» de «masa».',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u2-q1',
        prompt: '¿Qué parámetro indica en qué zona del cuerpo o espacio se realiza la seña?',
        options: ['Punto de articulación (ubicación)', 'Configuración de la mano', 'Volumen'],
        correctIndex: 0,
        feedback: 'La ubicación o punto de articulación (toponema) define dónde ocurre la seña.',
      },
      {
        id: 'r1-u2-q2',
        prompt: '¿Cambiar la orientación de la palma puede cambiar el significado de una seña?',
        options: ['No, nunca', 'Sí, es un parámetro distintivo', 'Solo en números'],
        correctIndex: 1,
        feedback: 'Por ejemplo, BUENO y MALO parten del mentón con mano plana, pero invierten la orientación de la palma.',
      },
      {
        id: 'r1-u2-q3',
        prompt: 'Además de las manos, ¿qué elemento transmite preguntas y negaciones en LSN?',
        options: [
          'Cejas, mirada y postura (rasgos no manuales)',
          'El tamaño del texto',
          'Velocidad al caminar',
        ],
        correctIndex: 0,
        feedback: 'Los rasgos no manuales son parte esencial de la gramática del LSN.',
      },
    ],
  },
  {
    id: 'r1-u3-alfabeto-dactilologia',
    routeId: 'bases_lsn',
    order: 3,
    title: 'Alfabeto dactilológico (30 grafemas)',
    subtitle: '22 posturas fijas, 8 dinámicas y práctica opcional con cámara.',
    durationLabel: '5 min',
    categoryKeywords: ['alfabeto'],
    supportsCamera: true,
    cameraMode: 'spelling',
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'El alfabeto dactilológico del LSN (ANSNIC, 1997, pp. 1–4) reúne 30 grafemas unimanuales: las 27 letras del español más los dígrafos CH, LL y RR.',
      'Hay 22 letras de postura fija y 8 con movimiento propio (CH, J, LL, Ñ, RR, S, X y Z). Sirve principalmente para deletrear nombres propios, lugares o siglas; prioriza claridad antes que velocidad.',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u3-q1',
        prompt: '¿Para qué se utiliza principalmente la dactilología en LSN?',
        options: [
          'Para deletrear nombres propios, lugares o siglas',
          'Para reemplazar todas las señas del vocabulario',
          'Solo para contar',
        ],
        correctIndex: 0,
        feedback: 'La dactilología complementa el léxico cuando necesitas deletrear un nombre o término específico.',
      },
      {
        id: 'r1-u3-q2',
        prompt: '¿Cuál de estas letras incluye un movimiento dinámico en LSN?',
        options: ['A', 'Ñ', 'B'],
        correctIndex: 1,
        feedback: 'CH, J, LL, Ñ, RR, S, X y Z requieren un trazo breve además de la forma manual.',
      },
      {
        id: 'r1-u3-q3',
        prompt: 'Al practicar el alfabeto con cámara, ¿qué debes priorizar?',
        options: [
          'Mover la mano lo más rápido posible',
          'Alejarte al máximo de la cámara',
          'Forma clara de la mano y buena iluminación frontal',
        ],
        correctIndex: 2,
        feedback: 'Una postura clara y luz frontal facilitan tanto la lectura humana como la verificación con cámara.',
      },
    ],
  },
  {
    id: 'r1-u4-numeros',
    routeId: 'bases_lsn',
    order: 4,
    title: 'Números del LSN (0 a 1,000,000)',
    subtitle: '6 estáticos, dinámicos unimanuales y 2 bimanuales.',
    durationLabel: '4 min',
    categoryKeywords: ['numero'],
    supportsCamera: true,
    cameraMode: 'category',
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'El sistema numérico base de EnSeñas / LSN (ANSNIC, 1997, pp. 5–8) reúne 6 señas estáticas unimanuales (0–5), 23 señas dinámicas unimanuales (6–100) y 2 señas bimanuales (1,000 y 1,000,000).',
      'En cantidades compuestas se mantiene un orden posicional de mayor a menor valor: millones, miles, centenas, decenas y unidades.',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u4-q1',
        prompt: '¿Cuántas manos se necesitan habitualmente para los números del 0 al 5?',
        options: ['Una mano', 'Ambas manos siempre', 'Depende del color'],
        correctIndex: 0,
        feedback: 'Los números básicos 0–5 son unimanuales y estáticos.',
      },
      {
        id: 'r1-u4-q2',
        prompt: '¿Qué número del LSN utiliza coordinación bimanual?',
        options: ['2', '4', '1000'],
        correctIndex: 2,
        feedback: 'Cifras como 1,000 y 1,000,000 combinan ambas manos en el espacio de señado.',
      },
      {
        id: 'r1-u4-q3',
        prompt: 'Al expresar cantidades compuestas en LSN, ¿qué orden posicional se sigue?',
        options: [
          'De mayor a menor valor (millones → miles → centenas → decenas → unidades)',
          'En orden aleatorio',
          'Siempre al revés que al hablar',
        ],
        correctIndex: 0,
        feedback: 'ANSNIC (1997, p. xix) documenta el orden claro de mayor a menor valor.',
      },
    ],
  },
  {
    id: 'r1-u5-configuraciones-ansnic',
    routeId: 'bases_lsn',
    order: 5,
    title: 'Configuraciones manuales (ANSNIC)',
    subtitle: 'Las 27 familias del diccionario oficial y su Núcleo Top-4.',
    durationLabel: '5 min',
    articleSlug: 'como-funciona-el-lsn',
    categoryKeywords: ['configuracion'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'Ahora que conoces el alfabeto y los números, es mucho más fácil entender cómo ordena el Diccionario Oficial de ANSNIC (1997) sus 1,160 señas en 27 familias de configuración manual: 19 son alfanuméricas (79.35 %) y 8 son descriptivas (como Garra, Capullo, Pico o Cuerno).',
      'Solo cuatro familias simples —el Núcleo Top-4: B-Palma, A-S-6, T-Z-1 y 4-5— concentran el 45.65 % del diccionario oficial (84 de 184 páginas léxicas reales).',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u5-q1',
        prompt: '¿Cómo se organiza el Diccionario Oficial del LSN (ANSNIC, 1997)?',
        options: [
          'Por familias de configuración manual (27 categorías)',
          'En orden alfabético del español',
          'Por color de portada',
        ],
        correctIndex: 0,
        feedback: 'ANSNIC clasifica el léxico según la forma que adopta la mano.',
      },
      {
        id: 'r1-u5-q2',
        prompt: '¿Por qué conviene estudiar el alfabeto y los números antes de las 27 familias?',
        options: [
          'Porque casi 8 de cada 10 familias (79.35 %) son alfanuméricas',
          'Porque las familias no usan las manos',
          'No tiene relación',
        ],
        correctIndex: 0,
        feedback: '19 de las 27 configuraciones se nombran directamente a partir de letras o números (ej. B-Palma, A-S-6, T-Z-1, 4-5).',
      },
      {
        id: 'r1-u5-q3',
        prompt: '¿Cuál es el Núcleo Top-4 que concentra casi la mitad del diccionario?',
        options: [
          'B-Palma, A-S-6, T-Z-1 y 4-5',
          'Cuerno, E, D y Q',
          'Solo R y X',
        ],
        correctIndex: 0,
        feedback: 'Esas cuatro formas básicas reúnen 84 de las 184 páginas léxicas reales (45.65 %).',
      },
    ],
  },
  {
    id: 'r1-u6-gramatica-visual',
    routeId: 'bases_lsn',
    order: 6,
    title: 'Gramática visual y formación de oraciones',
    subtitle: 'Tiempo al inicio, sin ser/estar, fondo antes de figura y preguntas.',
    durationLabel: '5 min',
    articleSlug: 'como-funciona-el-lsn',
    categoryKeywords: [],
    theoryParagraphs: [
      'El LSN no es español hecho con las manos. No usa verbos equivalentes a «ser» o «estar» ni «TENER» para emociones: «Tengo miedo» se expresa como YO MIEDO. Tampoco calca preposiciones ni artículos indefinidos.',
      'El tiempo va al inicio para dar contexto: «Mañana voy a la escuela» se estructura como MAÑANA YO IR ESCUELA. Cuando hay movimiento espacial se presenta primero el fondo y luego la figura: ÁRBOL NIÑO SUBIR.',
      'Los rasgos no manuales marcan la oración: cejas elevadas acompañan tematización y preguntas cerradas (sí/no), mientras que el ceño fruncido e inclinación leve de cabeza distinguen preguntas abiertas (qué, quién, dónde).',
    ],
    fallbackQuestions: [
      {
        id: 'r1-u6-q1',
        prompt: '¿Cómo se estructura aproximadamente «Mañana voy a la escuela» en LSN?',
        options: [
          'MAÑANA YO IR ESCUELA',
          'VOY A LA ESCUELA MAÑANA',
          'YO ESTOY YENDO A LA ESCUELA',
        ],
        correctIndex: 0,
        feedback: 'El marco temporal (MAÑANA) suele ir al inicio y no se calcan la preposición «a» ni el artículo «la».',
      },
      {
        id: 'r1-u6-q2',
        prompt: 'En LSN, ¿cómo se expresa normalmente «Tengo miedo»?',
        options: [
          'YO TENER UN MIEDO',
          'YO MIEDO (sin verbo TENER)',
          'ESTAR CON MIEDO',
        ],
        correctIndex: 1,
        feedback: 'Según Shepard-Kegl (2018), el LSN no usa TENER para estados físicos o emociones.',
      },
      {
        id: 'r1-u6-q3',
        prompt: '¿Qué marcador facial distingue las preguntas abiertas (qué, quién, dónde)?',
        options: [
          'Ceño fruncido e inclinación leve de cabeza',
          'Mantener el rostro completamente inmóvil',
          'Cerrar ambos ojos',
        ],
        correctIndex: 0,
        feedback: 'El ceño fruncido marca las preguntas abiertas; las cejas elevadas acompañan tematización y preguntas de sí/no.',
      },
    ],
  },

  // RUTA 2 — Vocabulario y Comunicación Cotidiana (6 unidades)
  {
    id: 'r2-u1-saludos-cortesia',
    routeId: 'comunicacion_diaria',
    order: 1,
    title: 'Saludos y normas de cortesía',
    subtitle: 'Primeros intercambios amables en el día a día.',
    durationLabel: '4 min',
    categoryKeywords: ['saludos'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'Acompaña los saludos y agradecimientos con contacto visual natural y expresión cordial: en LSN el rostro refuerza el sentido de cortesía.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u1-q1',
        prompt: '¿Qué gesto acompaña naturalmente un saludo cordial en LSN?',
        options: ['Mirar hacia otro lado', 'Contacto visual y expresión facial amable', 'Tapar el mentón'],
        correctIndex: 1,
        feedback: 'En la comunidad Sorda el contacto visual expresa atención y respeto.',
      },
      {
        id: 'r2-u1-q2',
        prompt: '¿Qué debes observar primero al aprender una seña nueva de cortesía?',
        options: [
          'Solo su traducción literal',
          'Configuración, ubicación, orientación y movimiento',
          'El color de la ropa',
        ],
        correctIndex: 1,
        feedback: 'Revisar los 4 parámetros manuales y la expresión facial asegura una ejecución clara.',
      },
    ],
  },
  {
    id: 'r2-u2-familia-personas',
    routeId: 'comunicacion_diaria',
    order: 2,
    title: 'Familia y personas',
    subtitle: 'Vocabulario para presentarte y hablar de tu entorno cercano.',
    durationLabel: '4 min',
    categoryKeywords: ['familia'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'Las señas de familia y personas combinan con frecuencia zonas específicas del rostro o el pecho junto a configuraciones manuales claras.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u2-q1',
        prompt: '¿Qué ayuda a diferenciar señas similares dentro de Familia y personas?',
        options: [
          'Su ubicación (rostro, frente, mentón o pecho) y movimiento',
          'Usar siempre la misma mano sin moverla',
          'Pronunciar en silencio muy rápido',
        ],
        correctIndex: 0,
        feedback: 'Presta atención al punto exacto de articulación y al trazo de cada seña.',
      },
      {
        id: 'r2-u2-q2',
        prompt: '¿Cómo puedes presentar tu nombre propio después de saludar?',
        options: ['Usando el alfabeto dactilológico', 'Omitiendo siempre tu nombre', 'Cerrando los ojos'],
        correctIndex: 0,
        feedback: 'El deletreo con dactilología te permite presentar nombres propios antes de recibir una seña personal.',
      },
    ],
  },
  {
    id: 'r2-u3-estados-animo',
    routeId: 'comunicacion_diaria',
    order: 3,
    title: 'Estados de ánimo y expresión facial',
    subtitle: 'Cómo las emociones cobran sentido con componentes no manuales.',
    durationLabel: '4 min',
    categoryKeywords: ['animo'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'En el vocabulario emocional, la congruencia entre el movimiento manual y la expresión facial comunica la intensidad y el matiz real del estado de ánimo.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u3-q1',
        prompt: '¿Qué rol cumple la expresión facial en las señas de estados de ánimo?',
        options: [
          'Es opcional y no afecta el mensaje',
          'Es parte clave para transmitir el matiz e intensidad',
          'Solo sirve para videos',
        ],
        correctIndex: 1,
        feedback: 'Una expresión facial coherente hace comprensible y natural la emoción expresada.',
      },
      {
        id: 'r2-u3-q2',
        prompt: 'Si no recuerdas cómo se realiza una emoción, ¿dónde puedes consultarla sin internet?',
        options: ['En el Diccionario local de EnSeñas', 'No se puede consultar', 'En un correo electrónico'],
        correctIndex: 0,
        feedback: 'El diccionario local mantiene fichas y parámetros disponibles sin conexión.',
      },
    ],
  },
  {
    id: 'r2-u4-tiempo-colores',
    routeId: 'comunicacion_diaria',
    order: 4,
    title: 'Tiempo, días y colores',
    subtitle: 'Ubica cuándo ocurre un evento y describe objetos cotidianos.',
    durationLabel: '4 min',
    categoryKeywords: ['tiempo', 'colores'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'Las referencias de tiempo ayudan a situar la oración al inicio, mientras que los colores complementan descripciones visuales de objetos y ropa.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u4-q1',
        prompt: '¿Por qué es útil aprender temprano las señas de tiempo y días?',
        options: [
          'Porque suelen ubicarse al inicio para dar contexto temporal',
          'Porque sustituyen los saludos',
          'Porque solo se usan en exámenes',
        ],
        correctIndex: 0,
        feedback: 'Las marcas temporales ordenan con claridad pasado, presente y futuro.',
      },
      {
        id: 'r2-u4-q2',
        prompt: 'En esta unidad sin cámara, ¿cómo se mide tu avance en Inicio?',
        options: [
          'Como señas exploradas en actividades',
          'No se registra ningún avance',
          'Restando días de racha',
        ],
        correctIndex: 0,
        feedback: 'Las categorías sin modelo de cámara registran tu estudio como señas exploradas en actividades.',
      },
    ],
  },
  {
    id: 'r2-u5-lugares-transporte',
    routeId: 'comunicacion_diaria',
    order: 5,
    title: 'Lugares y transporte',
    subtitle: 'Orientación básica para desplazarse y ubicar espacios.',
    durationLabel: '4 min',
    categoryKeywords: ['lugares', 'transporte'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'Combinar lugares y medios de transporte con el espacio visual frente a ti te permite explicar recorridos y puntos de encuentro con claridad.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u5-q1',
        prompt: '¿Qué recurso complementa a Lugares si buscas escuelas o asociaciones reales en Nicaragua?',
        options: ['Comunidad → Mapa de escuelas LSN', 'Ajustes de cámara', 'Ninguno'],
        correctIndex: 0,
        feedback: 'En Comunidad → Mapa encuentras el directorio de instituciones y centros de apoyo.',
      },
      {
        id: 'r2-u5-q2',
        prompt: '¿Qué ayuda a no confundir dos señas de transporte con movimiento parecido?',
        options: [
          'Comparar la forma manual y el plano de movimiento',
          'Acelerar al máximo',
          'Ignorar la orientación de la palma',
        ],
        correctIndex: 0,
        feedback: 'Revisar la ficha técnica te permite comparar con precisión cada parámetro.',
      },
    ],
  },
  {
    id: 'r2-u6-aula-dialogo',
    routeId: 'comunicacion_diaria',
    order: 6,
    title: 'En el aula y diálogo inicial',
    subtitle: 'Práctica integradora para entornos educativos inclusivos.',
    durationLabel: '5 min',
    categoryKeywords: ['aula'],
    maxShowcaseSigns: 4,
    theoryParagraphs: [
      'En el aula universitaria o escolar, combinar saludos, cortesía, deletreo de nombres y vocabulario de entorno favorece una convivencia respetuosa.',
      'Recuerda: para avanzar con fluidez real y validar variantes regionales, acércate a cursos certificados y docentes Sordos de tu comunidad.',
    ],
    fallbackQuestions: [
      {
        id: 'r2-u6-q1',
        prompt: '¿Qué acción favorece la accesibilidad visual en el aula?',
        options: [
          'Hablar de espaldas a la pizarra',
          'Ubicar buena iluminación y mantener contacto visual',
          'Apagar todas las luces al explicar',
        ],
        correctIndex: 1,
        feedback: 'La visibilidad del rostro y las manos es esencial para la comunicación accesible.',
      },
      {
        id: 'r2-u6-q2',
        prompt: 'Después de estudiar en EnSeñas, ¿cuál es el mejor paso para profundizar en LSN?',
        options: [
          'Practicar con docentes e instituciones de la comunidad Sorda',
          'Dejar de practicar',
          'Asumir que todas las variantes son idénticas',
        ],
        correctIndex: 0,
        feedback: 'El aprendizaje guiado con la comunidad Sorda garantiza dominio real y contextual.',
      },
    ],
  },
];

export function getLessonsByRoute(routeId: LessonRouteId): LessonDefinition[] {
  return LESSON_CATALOG.filter((l) => l.routeId === routeId).sort(
    (a, b) => a.order - b.order,
  );
}

export function findLessonById(lessonId: string | undefined): LessonDefinition | null {
  if (!lessonId) return null;
  return LESSON_CATALOG.find((l) => l.id === lessonId) ?? null;
}

export function findNextLessonInRoute(lessonId: string): LessonDefinition | null {
  const current = findLessonById(lessonId);
  if (!current) return null;
  const routeLessons = getLessonsByRoute(current.routeId);
  const idx = routeLessons.findIndex((l) => l.id === current.id);
  return idx >= 0 && idx + 1 < routeLessons.length ? routeLessons[idx + 1] : null;
}

function resolveMatchingCategories(
  keywords: readonly string[],
  categorias: readonly Categoria[],
): Categoria[] {
  if (keywords.length === 0) return [];
  const active = categorias.filter((c) => c.activo);
  return active.filter((cat) => {
    const norm = normalizeSearchText(cat.nombre);
    return keywords.some((kw) => norm.includes(normalizeSearchText(kw)));
  });
}

function buildDynamicSignQuestions(
  signs: readonly Sena[],
  allActiveSigns: readonly Sena[],
  prefix: string,
): LessonQuickQuestion[] {
  if (signs.length < 2) return [];
  const pool = allActiveSigns.filter((s) => s.activo);
  const questions: LessonQuickQuestion[] = [];
  for (let i = 0; i < Math.min(3, signs.length); i += 1) {
    const target = signs[i];
    const distractors = pool
      .filter(
        (cand) =>
          cand.id !== target.id &&
          cand.nombre_comun.trim().toLowerCase() !==
            target.nombre_comun.trim().toLowerCase(),
      )
      .slice(0, 2);
    if (distractors.length < 2) continue;
    const rawOptions = [
      target.nombre_comun,
      distractors[0].nombre_comun,
      distractors[1].nombre_comun,
    ];
    const correctIndex = i % rawOptions.length;
    const orderedOptions = [...rawOptions];
    [orderedOptions[0], orderedOptions[correctIndex]] = [
      orderedOptions[correctIndex],
      orderedOptions[0],
    ];
    questions.push({
      id: `${prefix}-dyn-${i}`,
      prompt: `¿Qué seña se realiza con la configuración «${target.configuracion_mano}» en «${target.punto_articulacion}»?`,
      options: orderedOptions,
      correctIndex,
      feedback: `${target.nombre_comun} (${target.glosa}): ${target.movimiento_trazo}.`,
    });
  }
  return questions;
}

/**
 * Construye de forma pura y 100 % offline la secuencia de pasos de una lección,
 * degradando limpiamente cuando el seed local tiene pocas señas y activando el
 * reto de cámara únicamente cuando existe modelo `.tflite` real (`Alfabeto`/`Números`).
 */
export function buildLessonSteps(
  lesson: LessonDefinition,
  catalog: {
    categorias: readonly Categoria[];
    senas: readonly Sena[];
  },
): LessonStep[] {
  const steps: LessonStep[] = [
    {
      kind: 'theory',
      id: `${lesson.id}-theory`,
      title: lesson.title,
      paragraphs: lesson.theoryParagraphs,
      articleSlug: lesson.articleSlug,
    },
  ];

  const matchedCats = resolveMatchingCategories(
    lesson.categoryKeywords,
    catalog.categorias,
  );
  const matchedCatIds = new Set(matchedCats.map((c) => c.id));
  const matchedSigns = catalog.senas
    .filter((s) => s.activo && matchedCatIds.has(s.categoria_id))
    .slice()
    .sort((a, b) => a.orden_en_categoria - b.orden_en_categoria);

  const showcaseLimit = lesson.maxShowcaseSigns ?? 4;
  const showcaseSigns = matchedSigns.slice(0, showcaseLimit);
  const primaryCategory = matchedCats[0] ?? null;

  if (showcaseSigns.length > 0 && primaryCategory) {
    steps.push({
      kind: 'sign_showcase',
      id: `${lesson.id}-showcase`,
      title: `Señas clave: ${primaryCategory.nombre}`,
      signs: showcaseSigns,
      categoryName: primaryCategory.nombre,
    });
  }

  const dynamicQuestions =
    lesson.routeId === 'comunicacion_diaria'
      ? buildDynamicSignQuestions(showcaseSigns, catalog.senas, lesson.id)
      : [];
  const questions =
    dynamicQuestions.length >= 2 ? dynamicQuestions : lesson.fallbackQuestions;

  steps.push({
    kind: 'quick_check',
    id: `${lesson.id}-check`,
    title: 'Comprobación rápida',
    questions,
    senaIdsForSession: showcaseSigns.map((s) => s.id),
    categoryId: primaryCategory?.id ?? null,
  });

  if (
    lesson.supportsCamera &&
    primaryCategory &&
    hasTrainedCameraModel(primaryCategory.nombre) &&
    matchedSigns.some((s) => s.soporta_camara)
  ) {
    steps.push({
      kind: 'camera_optional',
      id: `${lesson.id}-camera`,
      title: 'Reto opcional con Cámara IA',
      description:
        'Verifica en tiempo real las señas de esta unidad en tu teléfono. Todo ocurre en memoria y nunca se graba video.',
      categoryId: primaryCategory.id,
      categoryName: primaryCategory.nombre,
      mode: lesson.cameraMode ?? 'category',
    });
  }

  return steps;
}
