/**
 * Datos editoriales y científicos 100 % offline para los módulos visuales
 * nativos de Cultura (Fase 4).
 *
 * Cifras verificadas:
 * - Diccionario ANSNIC (1997): 27 configuraciones, 184 páginas léxicas reales
 *   (+ 13 páginas pares en blanco); Top-4 = 84 / 184 = 45.65 %.
 * - Escala audiológica: OMS (World Report on Hearing, 2021).
 * - Convención terminológica: Sordos / personas Sordas / comunidad Sorda (con S
 *   mayúscula en acepción cultural y lingüística); minúscula para uso clínico
 *   (sordera, hipoacusia, pérdida auditiva).
 */

export type TimelineCategory = 'origen' | 'expansion' | 'legal';

export interface TimelineEventItem {
  id: string;
  year: string;
  category: TimelineCategory;
  title: string;
  description: string;
  featured?: boolean;
}

export const TIMELINE_FILTER_OPTIONS: readonly {
  key: 'all' | TimelineCategory;
  label: string;
}[] = [
  { key: 'all', label: 'Todo' },
  { key: 'origen', label: 'Orígenes' },
  { key: 'expansion', label: 'Expansión' },
  { key: 'legal', label: 'Marco legal' },
];

export const TIMELINE_CATEGORY_LABELS: Readonly<Record<TimelineCategory, string>> = {
  origen: 'Origen',
  expansion: 'Expansión',
  legal: 'Marco legal',
};

export const TIMELINE_EVENTS: readonly TimelineEventItem[] = [
  {
    id: 'tl-pre-1977',
    year: 'Antes de 1977',
    category: 'origen',
    title: 'Señas caseras en casa',
    description:
      'Casi no había escuelas ni comunidad Sorda organizada. Cada niño inventaba sus propias señas con su familia oyente, distintas en cada hogar.',
    featured: true,
  },
  {
    id: 'tl-1946',
    year: '1946',
    category: 'origen',
    title: 'Primeras clases oralistas',
    description:
      'Abre en Managua la primera aula de educación especial. Atendía a muy pocos niños y se enfocaba en hablar y leer los labios, no en usar señas.',
  },
  {
    id: 'tl-1952',
    year: '1952',
    category: 'origen',
    title: 'Un aula única durante 22 años',
    description:
      'La maestra Soledad Escobar de Flores atendió el grupo de Managua por más de dos décadas, sin oferta escolar después de los 15 años.',
  },
  {
    id: 'tl-1974',
    year: '1974',
    category: 'origen',
    title: 'Dos aulas y apertura regional',
    description:
      'El grupo capitalino se divide en menores y mayores; además abren clases para estudiantes Sordos en León y Chinandega.',
  },
  {
    id: 'tl-1977',
    year: '1977',
    category: 'origen',
    title: 'El gran encuentro (San Judas)',
    description:
      'Abre el CNEE (hoy Escuela Melania Morales) y reúne por primera vez a cerca de 50 niños y niñas Sordos en el mismo lugar.',
    featured: true,
  },
  {
    id: 'tl-1978',
    year: '1978–1983',
    category: 'origen',
    title: 'Cómo nació el LSN',
    description:
      'Aunque en el aula se enseñaba a hablar, en patios, pasillos y buses los niños mezclaron sus señas caseras y crearon una lengua común. En 1983 ya eran unos 350 estudiantes en 20 escuelas.',
    featured: true,
  },
  {
    id: 'tl-1985',
    year: 'Mediados 80',
    category: 'origen',
    title: 'Primeros estudios científicos',
    description:
      'Lingüistas empezaron a grabar y estudiar esta nueva lengua. Descubrieron que los niños menores de 10 años eran quienes le daban reglas claras.',
  },
  {
    id: 'tl-1986',
    year: '1986',
    category: 'origen',
    title: 'Fundación de ANSNIC',
    description:
      'El 26 de abril, jóvenes egresados fundan en Managua la Asociación Nacional de Sordos de Nicaragua para reunirse, formarse y defender sus derechos.',
    featured: true,
  },
  {
    id: 'tl-1995',
    year: '1995–1996',
    category: 'expansion',
    title: 'Llegada a la Costa Caribe',
    description:
      'Docentes Sordos abren la Escuelita de Bluefields (1995), donde surgen señas regionales propias, y en 1996 se empieza a enseñar SignoEscritura.',
  },
  {
    id: 'tl-1997',
    year: '1997',
    category: 'expansion',
    title: 'Primer Diccionario Oficial',
    description:
      'ANSNIC publica el diccionario con 1,160 señas organizadas en 27 formas de mano. Dio respaldo visible al LSN ante escuelas y familias.',
    featured: true,
  },
  {
    id: 'tl-1998',
    year: '1998–2004',
    category: 'expansion',
    title: 'Condega, Caribe Norte y retos',
    description:
      'El modelo se extiende a Condega, Bilwi y Waspam. Aun así, hasta alrededor de 2004 casi no existía secundaria accesible para estudiantes Sordos.',
  },
  {
    id: 'tl-2007',
    year: '2007',
    category: 'legal',
    title: 'Convención de la ONU',
    description:
      'Nicaragua ratifica la Convención sobre los Derechos de las Personas con Discapacidad, que protege la identidad y las lenguas de señas.',
  },
  {
    id: 'tl-2009',
    year: '2009',
    category: 'legal',
    title: 'Ley N.° 675: idioma oficial',
    description:
      'Reconoce oficialmente al LSN como medio de comunicación de la comunidad Sorda y crea el Consejo Nacional del LSN.',
    featured: true,
  },
  {
    id: 'tl-2011',
    year: '2011–2014',
    category: 'legal',
    title: 'Ley N.° 763 y su reglamento',
    description:
      'Refuerza el derecho a intérprete ante juez, alertas y TV accesibles, educación inclusiva y el Día Nacional (25 de agosto).',
  },
  {
    id: 'tl-2024',
    year: '2024',
    category: 'legal',
    title: 'Recomendaciones ONU',
    description:
      'El comité internacional pide fortalecer la educación inclusiva, el acceso a intérpretes y el seguimiento de derechos.',
  },
  {
    id: 'tl-2026',
    year: '2025–2026',
    category: 'legal',
    title: 'Actualidad y formación en LSN',
    description:
      'Reformas educativas recientes, cursos gratuitos de LSN para servidores públicos (INATEC) y nuevos egresos de intérpretes (PAEBANIC).',
    featured: true,
  },
];

export type CohortKey = 'homesign' | 'lsn1' | 'lsn2' | 'lsn3';

export interface CohortBarItem {
  key: 'homesign' | 'lsn1' | 'lsn2';
  shortLabel: string;
  handshapes: number;
  features: number;
}

export const COHORT_BAR_DATA: readonly CohortBarItem[] = [
  { key: 'homesign', shortLabel: 'En casa', handshapes: 54, features: 19 },
  { key: 'lsn1', shortLabel: '1.ª gen.', handshapes: 31, features: 15 },
  { key: 'lsn2', shortLabel: '2.ª gen.', handshapes: 36, features: 18 },
];

export interface CohortDetail {
  key: CohortKey;
  shortLabel: string;
  label: string;
  technicalTag: string;
  summary: string;
  who: string;
  handshapes: string;
  grammarChange: string;
  numbersAndFace: string;
}

export const COHORT_ITEMS: readonly CohortDetail[] = [
  {
    key: 'homesign',
    shortLabel: 'En casa',
    label: 'Antes del LSN: señas en casa',
    technicalTag: 'Término técnico: señas caseras (homesigners)',
    summary:
      'Cada niño inventaba sus propias señas para comunicarse con su familia oyente. Como no se compartían entre hogares, no existía todavía una lengua común.',
    who: 'Niños y jóvenes Sordos aislados antes de llegar a una escuela juntos.',
    handshapes:
      'Unas 54 formas distintas (muy variadas porque cada familia inventaba las suyas).',
    grammarChange:
      'Gestos directos y descriptivos, con un orden sencillo pero distinto en cada casa.',
    numbersAndFace:
      'Contaban señalando objetos o dedos de forma libre, con expresiones parecidas al entorno oyente.',
  },
  {
    key: 'lsn1',
    shortLabel: '1.ª gen.',
    label: 'Primera generación (hasta 1983)',
    technicalTag: 'Término técnico: cohorte LSN1',
    summary:
      'Fue el primer grupo que convivió en San Judas y Villa Libertad. Limpiaron las señas confusas de casa y crearon el primer idioma compartido.',
    who: 'Cerca de 300 a 400 estudiantes que entraron entre 1977 y 1983.',
    handshapes:
      'Bajó a unas 31 formas compartidas para que todos pudieran entenderse rápido.',
    grammarChange:
      'Unían acción y dirección en un solo movimiento y empezaron a usar el espacio para señalar quién hacía cada cosa.',
    numbersAndFace:
      'Antes de 1990 usaban las dos manos para contar (ej. 6 = seis dedos); las expresiones de pregunta variaban mucho.',
  },
  {
    key: 'lsn2',
    shortLabel: '2.ª gen.',
    label: 'Segunda generación (1984–1993)',
    technicalTag: 'Término técnico: cohorte LSN2',
    summary:
      'Al aprender de los mayores desde niños, volvieron el LSN mucho más ordenado, rápido y expresivo. Aquí aparecieron reglas gramaticales claras.',
    who: 'Alrededor de 300 nuevos estudiantes que aprendieron el LSN de la primera generación.',
    handshapes:
      'Subió con orden a unas 36 formas distintas, dando más precisión sin perder claridad.',
    grammarChange:
      'Separaron una idea compleja en dos señas claras (ej. bajar + girar) y consolidaron el uso del espacio para señalar personas.',
    numbersAndFace:
      'Pasaron a contar rápido con una sola mano y fijaron gestos de cejas e inclinación para preguntar y hablar de pensamientos.',
  },
  {
    key: 'lsn3',
    shortLabel: '3.ª gen.+',
    label: 'Tercera generación en adelante (1994+)',
    technicalTag: 'Término técnico: cohortes LSN3+',
    summary:
      'Son las generaciones que ya crecieron con un LSN consolidado y una comunidad activa. Hoy la lengua sigue viva y suma variantes de cada región.',
    who: 'Más de 1,500 personas Sordas jóvenes y adultas registradas en estudios posteriores.',
    handshapes:
      'Sistema estable y rico, con expresiones propias en regiones como Bluefields y el Caribe.',
    grammarChange:
      'Relatos complejos, diálogo fluido entre varios personajes y nuevas señas para ciencia, tecnología y universidad.',
    numbersAndFace:
      'Dominio natural de números con una mano, fechas/orden de eventos y expresiones faciales con reglas precisas.',
  },
];

export type HearingTone = 'primary' | 'secondary' | 'warning' | 'error';

export interface WhoHearingRange {
  min: number;
  max: number;
  label: string;
  rangeLabel: string;
  tone: HearingTone;
  description: string;
}

export const WHO_HEARING_RANGES: readonly WhoHearingRange[] = [
  {
    min: 0,
    max: 20,
    label: 'Audición normal',
    rangeLabel: '0–19 dB HL',
    tone: 'primary',
    description:
      'Sin dificultad para percibir el habla en silencio ni en ambientes con ruido moderado.',
  },
  {
    min: 20,
    max: 35,
    label: 'Hipoacusia leve',
    rangeLabel: '20–34 dB HL',
    tone: 'primary',
    description:
      'Comprende en silencio, pero presenta dificultad con voz baja o en espacios ruidosos.',
  },
  {
    min: 35,
    max: 50,
    label: 'Hipoacusia moderada',
    rangeLabel: '35–49 dB HL',
    tone: 'secondary',
    description:
      'Umbral de pérdida incapacitante según OMS; la conversación cotidiana se dificulta sin apoyos.',
  },
  {
    min: 50,
    max: 65,
    label: 'Moderadamente severa',
    rangeLabel: '50–64 dB HL',
    tone: 'warning',
    description:
      'Pierde gran parte de la conversación normal; requiere volumen elevado o audífonos potentes.',
  },
  {
    min: 65,
    max: 80,
    label: 'Hipoacusia severa',
    rangeLabel: '65–79 dB HL',
    tone: 'warning',
    description:
      'Solo oye habla muy fuerte; la conversación cotidiana es inaccesible sin apoyo visual o técnico.',
  },
  {
    min: 80,
    max: 95,
    label: 'Sordera profunda',
    rangeLabel: '80–94 dB HL',
    tone: 'error',
    description:
      'Dificultad extrema ante sonidos fuertes; la comunicación primaria suele ser en lengua de señas o visual.',
  },
  {
    min: 95,
    max: 115,
    label: 'Sordera completa / total',
    rangeLabel: '≥ 95 dB HL',
    tone: 'error',
    description:
      'No percibe el habla ni la mayoría de los sonidos ambientales cotidianos.',
  },
];

export function getWhoHearingRange(db: number): WhoHearingRange {
  const clamped = Math.max(0, Math.min(115, Number.isFinite(db) ? db : 0));
  for (const range of WHO_HEARING_RANGES) {
    if (clamped >= range.min && clamped < range.max) {
      return range;
    }
  }
  return WHO_HEARING_RANGES[WHO_HEARING_RANGES.length - 1]!;
}

export interface GlossaryItem {
  id: string;
  term: string;
  definition: string;
}

export const CONCEPT_GLOSSARY: readonly GlossaryItem[] = [
  {
    id: 'gl-persona-sorda',
    term: 'Persona Sorda / Sorda',
    definition:
      'Se escribe con S mayúscula cuando expresa identidad cultural y lingüística compartida en torno al LSN, más allá de una medición audiológica.',
  },
  {
    id: 'gl-sordera',
    term: 'Sordera',
    definition:
      'Término clínico para la pérdida auditiva profunda o completa (≥ 80 dB HL en escala OMS 2021). También se emplea en minúscula en documentos médicos o legales.',
  },
  {
    id: 'gl-hipoacusia',
    term: 'Hipoacusia',
    definition:
      'Disminución parcial de la audición (leve, moderada, moderadamente severa o severa en OMS 2021) donde la persona suele conservar audición residual.',
  },
  {
    id: 'gl-comunidad-sorda',
    term: 'Comunidad Sorda',
    definition:
      'Grupo social unido por una lengua de señas compartida, historia propia, normas visuales y sentido de pertenencia. En Nicaragua se articula en torno a ANSNIC y filiales.',
  },
  {
    id: 'gl-lsn',
    term: 'Lenguaje de Señas Nicaragüense (LSN)',
    definition:
      'Idioma natural y oficial de la comunidad Sorda en Nicaragua (Ley N.° 675), con fonología, morfología y sintaxis propias independientes del español.',
  },
  {
    id: 'gl-deicticos',
    term: 'Gestos o señas deícticas (deixis)',
    definition:
      'Señalamientos con el dedo índice hacia personas, objetos o lugares reales (yo, tú, aquí, allá) o hacia puntos fijados en el espacio para mantener la referencia durante una conversación.',
  },
  {
    id: 'gl-cohorte',
    term: 'Cohorte (generación lingüística)',
    definition:
      'Grupo de personas Sordas que ingresaron a la escuela o comunidad en una misma época (por ejemplo, LSN1 hasta 1983 y LSN2 de 1984 a 1993). Permite estudiar cómo fue madurando el LSN.',
  },
  {
    id: 'gl-senas-caseras',
    term: 'Señas caseras (homesigns)',
    definition:
      'Señales inventadas en casa entre un niño Sordo y su familia oyente cuando aún no convive con una comunidad Sorda. Cambian de un hogar a otro y fueron la base previa al LSN.',
  },
  {
    id: 'gl-clasificadores',
    term: 'Clasificadores',
    definition:
      'Formas de la mano que representan categorías de personas, animales u objetos (ej. un vehículo o algo plano) para mostrar su tamaño, posición y movimiento en el espacio.',
  },
  {
    id: 'gl-espacio-senante',
    term: 'Espacio señante (loci)',
    definition:
      'Zona frente al pecho y los hombros donde se ubican referentes (personas o lugares) para indicar con claridad quién realiza la acción y quién la recibe.',
  },
  {
    id: 'gl-rasgos-no-manuales',
    term: 'Rasgos no manuales',
    definition:
      'Cejas, mirada, cabeza, boca y postura corporal. Cumplen funciones gramaticales obligatorias en el LSN: distinguen preguntas, negaciones, dudas y énfasis.',
  },
  {
    id: 'gl-sena-personal',
    term: 'Seña personal (signo-nombre)',
    definition:
      'Seña propia con la que la comunidad Sorda identifica a una persona para nombrarla rápidamente sin tener que deletrear su nombre cada vez.',
  },
  {
    id: 'gl-cultura-sorda',
    term: 'Cultura Sorda',
    definition:
      'Conjunto de valores comunitarios, normas visuales de interacción, historia compartida y expresiones artísticas en lengua de señas.',
  },
  {
    id: 'gl-bilinguismo',
    term: 'Bilingüismo bicultural',
    definition:
      'Enfoque educativo que adopta el LSN como primera lengua (L1) y el español escrito como segunda lengua (L2), superando el oralismo puro.',
  },
  {
    id: 'gl-oralismo',
    term: 'Oralismo',
    definition:
      'Enfoque educativo antiguo que priorizaba enseñar solo a hablar y leer los labios en español, restringiendo el uso natural de las señas en clase.',
  },
  {
    id: 'gl-lectura-labiofacial',
    term: 'Lectura labiofacial',
    definition:
      'Estrategia de observar labios y rostro para intuir el habla. Solo permite captar visualmente entre el 30 % y el 40 % de los sonidos, por lo que no sustituye al LSN.',
  },
  {
    id: 'gl-modelo-linguistico',
    term: 'Modelo lingüístico Sordo',
    definition:
      'Adulto Sordo señante fluido que transmite naturalmente el LSN en escuelas y ofrece un referente identitario para niñas y niños Sordos.',
  },
  {
    id: 'gl-interprete',
    term: 'Intérprete de LSN',
    definition:
      'Profesional bilingüe que media la comunicación entre personas Sordas y oyentes con neutralidad, confidencialidad y respeto a la autonomía.',
  },
  {
    id: 'gl-dactilologia',
    term: 'Dactilología',
    definition:
      'Alfabeto manual de 30 grafemas (27 letras más CH, LL y RR) usado para nombres propios, lugares sin seña o términos técnicos.',
  },
  {
    id: 'gl-glosa',
    term: 'Glosa',
    definition:
      'Etiqueta escrita en MAYÚSCULAS SOSTENIDAS (ej. BUENOS DÍAS, GRACIAS). No sustituye una traducción completa porque omite espacio y rasgos faciales.',
  },
  {
    id: 'gl-variantes-regionales',
    term: 'Variantes regionales',
    definition:
      'Diferencias naturales en ciertas señas según el departamento o la generación (por ejemplo, expresiones propias de Bluefields y el Caribe frente a Managua).',
  },
  {
    id: 'gl-signwriting',
    term: 'SignWriting (SignoEscritura)',
    definition:
      'Sistema de escritura visual que dibuja con símbolos la forma de la mano, ubicación, movimiento y expresión facial de una seña.',
  },
  {
    id: 'gl-ansnic',
    term: 'ANSNIC',
    definition:
      'Asociación Nacional de Sordos de Nicaragua, fundada en 1986 en Managua. Reúne a la comunidad Sorda, imparte cursos de LSN y defiende sus derechos.',
  },
  {
    id: 'gl-privacion',
    term: 'Privación lingüística',
    definition:
      'Afectación cognitiva y educativa prevenible causada por falta de exposición temprana a una lengua accesible, no por la sordera en sí.',
  },
];

export interface TermComparisonItem {
  id: string;
  recommended: string;
  context: string;
  avoid: string;
  reason: string;
}

export const TERM_COMPARISONS: readonly TermComparisonItem[] = [
  {
    id: 'tc-persona-sorda',
    recommended: 'Persona Sorda / Comunidad Sorda (con «S»)',
    context: 'Identidad cultural y lingüística',
    avoid: 'Sordomudo, mudo',
    reason:
      'El aparato fonador suele estar intacto; el LSN es una lengua completa.',
  },
  {
    id: 'tc-discapacidad-auditiva',
    recommended: 'Persona con discapacidad auditiva',
    context: 'Legal, censal, educativo o clínico',
    avoid: 'Discapacitado auditivo, inválido, minusválido',
    reason:
      'Antepone a la persona y respeta el modelo social de derechos humanos (CDPD).',
  },
  {
    id: 'tc-hipoacusica',
    recommended: 'Persona hipoacúsica',
    context: 'Pérdida auditiva parcial con restos auditivos',
    avoid: 'Sordito (diminutivo), medio sordo',
    reason:
      'Evita infantilizar a adultos o usar expresiones condescendientes.',
  },
  {
    id: 'tc-oyente',
    recommended: 'Persona oyente',
    context: 'Contraste neutro con personas Sordas',
    avoid: 'Persona normal, persona sana',
    reason:
      'Ser Sordo no implica anormalidad ni enfermedad.',
  },
  {
    id: 'tc-lsn',
    recommended: 'Lenguaje de Señas Nicaragüense (LSN)',
    context: 'Denominación oficial (Ley N.° 675)',
    avoid: 'Lengua universal, lenguaje de mímicas',
    reason:
      'No existe una lengua de señas universal ni el LSN es mímica improvisada.',
  },
  {
    id: 'tc-senas',
    recommended: 'Señas',
    context: 'Unidades léxicas y gramaticales del LSN',
    avoid: 'Ademanes, mímica',
    reason:
      'Reconoce el estatus lingüístico pleno de cada signo manual y no manual.',
  },
  {
    id: 'tc-interprete',
    recommended: 'Intérprete de LSN',
    context: 'Mediador profesional bilingüe',
    avoid: 'Acompañante, cuidador',
    reason:
      'La interpretación en vivo es una profesión especializada, no tutela personal.',
  },
];

export interface StokoeParameterItem {
  key: 'queirema' | 'toponema' | 'kinema' | 'queirotropema' | 'prosoponema';
  label: string;
  subtitle: string;
  description: string;
}

export const STOKOE_PARAMETERS: readonly StokoeParameterItem[] = [
  {
    key: 'queirema',
    label: '1. Queirema',
    subtitle: 'Configuración manual',
    description:
      'Postura exacta de los dedos y el pulgar. Ordena las 27 configuraciones del Diccionario Oficial de ANSNIC (1997).',
  },
  {
    key: 'toponema',
    label: '2. Toponema',
    subtitle: 'Ubicación / espacio',
    description:
      'Lugar del cuerpo o espacio neutro frente al torso donde se articula la seña. Cambiar la ubicación puede cambiar por completo su significado.',
  },
  {
    key: 'kinema',
    label: '3. Kinema',
    subtitle: 'Movimiento',
    description:
      'Dirección, trayectoria, velocidad, contacto o repetición. Distingue señas estáticas de dinámicas (por ejemplo N/Ñ, R/RR, I/J).',
  },
  {
    key: 'queirotropema',
    label: '4. Queirotropema',
    subtitle: 'Orientación de palma',
    description:
      'Define hacia dónde apuntan la palma y los nudillos respecto al cuerpo de quien seña y de su interlocutor.',
  },
  {
    key: 'prosoponema',
    label: '5. Prosoponema',
    subtitle: 'Rasgos no manuales',
    description:
      'Cejas, mirada, cabeza, boca y postura corporal. Cumplen funciones gramaticales clave en preguntas, negaciones y énfasis.',
  },
];

export interface SimpleGrammarPattern {
  id: string;
  title: string;
  rule: string;
  spanishExample: string;
  lsnExample: string;
  tip: string;
}

export const SIMPLE_GRAMMAR_PATTERNS: readonly SimpleGrammarPattern[] = [
  {
    id: 'gr-orden',
    title: 'Orden habitual (Tiempo · Tema · Verbo)',
    rule: 'El LSN no traduce palabra por palabra del español. Primero suele ubicarse cuándo ocurre la acción y el verbo frecuentemente va al final (orden SOV).',
    spanishExample: '«Ayer yo estudié en la escuela»',
    lsnExample: 'AYER · ESCUELA · YO · ESTUDIAR',
    tip: 'Se omiten artículos (el, la, un) y muchas preposiciones.',
  },
  {
    id: 'gr-tiempo',
    title: 'Tiempo sin cambiar el verbo',
    rule: 'En lugar de conjugar el verbo (estudié / estudio / estudiaré), se coloca la referencia de tiempo al inicio de la frase.',
    spanishExample: '«Mañana voy a trabajar»',
    lsnExample: 'MAÑANA · YO · TRABAJAR',
    tip: 'También se usa el espacio: atrás = pasado, frente al cuerpo = presente, adelante = futuro.',
  },
  {
    id: 'gr-si-no',
    title: 'Preguntas cerradas (sí / no)',
    rule: 'Se marcan elevando las cejas y acercando levemente la cabeza o el cuerpo hacia adelante al final.',
    spanishExample: '«¿Tú estudias LSN?»',
    lsnExample: 'TÚ · LSN · ESTUDIAR  (+ cejas arriba)',
    tip: 'Sin el cambio en las cejas, la frase puede entenderse como afirmación.',
  },
  {
    id: 'gr-abierta',
    title: 'Preguntas abiertas (qué, quién, dónde)',
    rule: 'Se acompañan frunciendo levemente el ceño e inclinando un poco la cabeza junto con la palabra interrogativa.',
    spanishExample: '«¿Qué hora es?»',
    lsnExample: 'HORA  (+ ceño fruncido)',
    tip: 'La expresión facial es parte obligatoria de la gramática, no un adorno.',
  },
  {
    id: 'gr-negacion',
    title: 'Negación sencilla',
    rule: 'Se añade la seña NO o un movimiento lateral suave de la cabeza al mismo tiempo que la acción que se niega.',
    spanishExample: '«Yo no entiendo»',
    lsnExample: 'YO · ENTENDER · NO  (+ negar con cabeza)',
    tip: 'Un rostro neutral quita claridad al mensaje negativo.',
  },
];

export interface AnsnicBarItem {
  code: string;
  pages: number;
  pct: number;
}

/**
 * Auditoría primaria del Diccionario ANSNIC (1997):
 * 184 páginas léxicas reales (+ 13 páginas pares en blanco).
 * Top-4 = 34 + 22 + 16 + 12 = 84 páginas (45.65 %). Resto (23 categorías) = 100 páginas (54.35 %).
 */
export const ANSNIC_TOP4_BARS: readonly AnsnicBarItem[] = [
  { code: 'B - Palma', pages: 34, pct: 18.48 },
  { code: 'A - S - 6', pages: 22, pct: 11.96 },
  { code: 'T - Z - 1', pages: 16, pct: 8.7 },
  { code: '4 - 5', pages: 12, pct: 6.52 },
];

export interface LegalInstrumentItem {
  id: string;
  short: string;
  title: string;
  date: string;
  core: string;
  gap: string;
}

export const LEGAL_INSTRUMENTS: readonly LegalInstrumentItem[] = [
  {
    id: 'const',
    short: 'Constitución',
    title: 'Constitución Política de Nicaragua',
    date: 'Texto 1987 · Reforma parcial (Ley N.° 1234): 18 feb. 2025',
    core: 'Garantiza igualdad ante la ley y no discriminación (Arto. 27), atención estatal para rehabilitación física, psicosocial y profesional (Arto. 50) y educación gratuita y de calidad (Arts. 52 y 109–111).',
    gap: 'Evaluaciones previas señalaron la necesidad de armonizar lenguaje histórico hacia el modelo social vigente.',
  },
  {
    id: 'cdpd',
    short: 'CDPD / ONU',
    title: 'Convención sobre los Derechos de las Personas con Discapacidad',
    date: 'Ratificada el 8 nov. 2007',
    core: 'Reconoce las lenguas de señas en igualdad (Arto. 2), acceso a intérpretes (Arto. 9.2.e), medios accesibles (Arto. 21.e), educación inclusiva (Arto. 24) e identidad cultural Sorda (Arto. 30.4).',
    gap: 'En abril de 2024 la ONU recomendó reforzar monitoreo independiente, educación regular inclusiva y apoyos sociales.',
  },
  {
    id: 'l675',
    short: 'Ley N.° 675',
    title: 'Ley del Lenguaje de Señas Nicaragüense',
    date: 'Publicada el 24 abr. 2009 (La Gaceta N.° 75)',
    core: 'Reconoce el LSN como medio oficial de la comunidad Sorda, impulsa intérpretes en servicios públicos y medios, y crea el Consejo Nacional del LSN presidido por MINED.',
    gap: 'Persiste el reto de ampliar la cobertura permanente de intérpretes en televisión, hospitales y universidades.',
  },
  {
    id: 'l763',
    short: 'Ley N.° 763',
    title: 'Ley de Derechos de las Personas con Discapacidad y Reglamento',
    date: 'Aprobada 2011 · Decreto N.° 11-2014',
    core: 'Adopta el modelo social, derecho a proponer intérprete ante juez, LSN en todos los niveles educativos, alertas SINAPRED accesibles y Día Nacional (25 de agosto).',
    gap: 'Informes 2022–2026 reportan brechas en materiales accesibles, ajustes razonables efectivos y remuneración de intérpretes.',
  },
  {
    id: 'l582',
    short: 'Ley N.° 582',
    title: 'Ley General de Educación',
    date: 'Publicada en 2006 (reformada hasta 2025)',
    core: 'Establece educación sin discriminación de idioma, educación especial inclusiva y capacitación en LSN dentro de las escuelas de formación docente.',
    gap: 'Docentes de aulas regulares aún demandan más preparación práctica para inclusión educativa.',
  },
  {
    id: 'l1252',
    short: 'Ley N.° 1252',
    title: 'Educación Superior y rectoría SETEC',
    date: 'Jun. 2025 (La Gaceta N.° 102)',
    core: 'Traslada la rectoría universitaria hacia la Secretaría Técnica para Atención a las Universidades (SETEC) bajo ejes de educación inclusiva.',
    gap: 'Los programas universitarios de LSN deben seguir ampliando intérpretes y materiales accesibles.',
  },
];

export interface LegalGapBar {
  id: string;
  label: string;
  coveredLabel: string;
  missingLabel: string;
  percent: number;
  note: string;
}

export const LEGAL_GAPS: readonly LegalGapBar[] = [
  {
    id: 'gap-ajustes',
    label: 'Apoyos escolares necesarios (ajustes razonables)',
    coveredLabel: '29 % sí contó con apoyo',
    missingLabel: '71 % sin apoyo efectivo',
    percent: 29,
    note: 'Encuesta escolar (126 estudiantes que pidieron apoyo, RIADIS 2022). Ajustes razonables son medidas como intérprete, material visual o más tiempo.',
  },
  {
    id: 'gap-materiales',
    label: 'Material educativo accesible en centros escolares',
    coveredLabel: '22 % lo considera accesible',
    missingLabel: '78 % reporta carencias',
    percent: 22,
    note: 'Percepción de 211 personas encuestadas (RIADIS 2022): faltan más guías visuales, subtítulos y recursos en LSN.',
  },
  {
    id: 'gap-asistencia',
    label: 'Asistencia estatal regular (discapacidad severa)',
    coveredLabel: '~10 % recibe apoyo continuo',
    missingLabel: '~90 % sin cobertura regular',
    percent: 10,
    note: 'Dato señalado en las Observaciones Finales de la ONU a Nicaragua (abril de 2024).',
  },
];

export const DECALOGO_ITEMS: readonly string[] = [
  'Llama su atención con un toque suave en el hombro o brazo, o agitando levemente la mano a la vista (nunca toques la cabeza ni sujetes de golpe).',
  'Mantén contacto visual constante y evita obstruir tu rostro con teléfonos, carpetas o bebidas.',
  'Dirígete siempre directamente a la persona Sorda en segunda persona, nunca al intérprete ni al acompañante.',
  'Pregunta antes de ayudar y evita el paternalismo; incluir a la persona en conversaciones grupales marca la diferencia.',
  'Nunca digas «no importa» ni «después te cuento»; un resumen breve demuestra respeto e inclusión real.',
  'No grites ni exageres los labios: vocaliza con ritmo, volumen y expresión natural.',
  'Respeta la diversidad comunicativa preguntando su modo preferido (LSN, bilingüe, audífonos o texto escrito).',
  'Organiza reuniones en círculo o semicírculo con buena iluminación y un solo turno de intervención a la vez.',
  'Respeta los saludos y despedidas personales; si no entendiste algo, pídelo con calma y transparencia.',
  'Si alguien tiene seña personal, úsala con respeto; si aún no la conoces, pregunta amablemente.',
];

export interface EtiquetteRow {
  id: string;
  situation: string;
  noLsn: string;
  siLsn: string;
}

export const ETIQUETTE_ROWS: readonly EtiquetteRow[] = [
  {
    id: 'et-inicio',
    situation: 'Inicio del diálogo',
    noLsn:
      'Establece contacto visual, sonríe y ofrece con naturalidad notas en celular, papel o imágenes de apoyo.',
    siLsn:
      'Inicia directamente en LSN respetando el saludo completo y evita cambiar a conversaciones orales excluyentes.',
  },
  {
    id: 'et-claridad',
    situation: 'Claridad del mensaje',
    noLsn:
      'Usa frases cortas en español sencillo (sin ironías ni tecnicismos), recordando que suele ser segunda lengua.',
    siLsn:
      'Emplea gramática espacial, clasificadores y rasgos faciales propios del LSN sin calcar español palabra por palabra.',
  },
  {
    id: 'et-labios',
    situation: 'Lectura labial y voz',
    noLsn:
      'No la presupongas; si la pide, habla de frente sin cubrir tu boca y confirma por escrito fechas o montos.',
    siLsn:
      'Prioriza señado nítido y expresión facial genuina; un rostro neutro elimina marcas gramaticales.',
  },
  {
    id: 'et-fallos',
    situation: 'Si no se comprende',
    noLsn:
      'Reformula con palabras simples, señala objetos o dibuja esquemas sencillos sin impacientarte.',
    siLsn:
      'No finjas entender: pide repetir más despacio o deletrear con dactilología.',
  },
  {
    id: 'et-espacio',
    situation: 'Espacio e intérpretes',
    noLsn:
      'Gestiona intérprete profesional cuando corresponda (Leyes 675 y 763) y habla siempre a la persona Sorda.',
    siLsn:
      'Si debes cruzar entre dos personas señando, camina con paso continuo sin detenerte a interrumpir el campo visual.',
  },
];

export type MythCategory = 'salud' | 'lengua' | 'sociedad';

export interface MythItem {
  id: string;
  category: MythCategory;
  myth: string;
  reality: string;
}

export const MYTH_FILTER_OPTIONS: readonly {
  key: 'all' | MythCategory;
  label: string;
}[] = [
  { key: 'all', label: 'Todos' },
  { key: 'salud', label: 'Salud' },
  { key: 'lengua', label: 'Lengua' },
  { key: 'sociedad', label: 'Sociedad' },
];

export const MYTH_ITEMS: readonly MythItem[] = [
  {
    id: 'm1',
    category: 'salud',
    myth: '«Dos personas Sordas siempre tendrán un hijo Sordo»',
    reality:
      'Falso. Cerca del 90 % de hijos de parejas Sordas congénitas son oyentes, y entre 90–95 % de niños Sordos nacen de padres oyentes.',
  },
  {
    id: 'm2',
    category: 'lengua',
    myth: '«Las personas Sordas tienen menor capacidad intelectual»',
    reality:
      'Falso. Estudios de CI no verbal muestran promedios equivalentes a la norma poblacional; las brechas académicas responden a barreras y privación lingüística prevenible.',
  },
  {
    id: 'm3',
    category: 'salud',
    myth: '«No hablan porque tienen dañadas las cuerdas vocales»',
    reality:
      'Falso. La sordera afecta la vía auditiva, no el aparato fonador; la mayoría conserva cuerdas vocales intactas y se expresa con una lengua completa.',
  },
  {
    id: 'm4',
    category: 'lengua',
    myth: '«La lengua de señas es igual en todo el mundo»',
    reality:
      'Falso. Existen más de 150 lenguas de señas documentadas en el mundo (y más de 200 nacionales estimadas); cada comunidad desarrolla la suya propia.',
  },
  {
    id: 'm5',
    category: 'lengua',
    myth: '«El LSN es mímica improvisada o español en las manos»',
    reality:
      'Falso. Posee fonología, clasificadores, concordancia espacial y sintaxis propia independiente del español.',
  },
  {
    id: 'm6',
    category: 'lengua',
    myth: '«Aprender señas retrasa el habla»',
    reality:
      'Falso. La evidencia reciente muestra desarrollo léxico acorde a la edad y correlaciones positivas cuando existe exposición temprana a una lengua accesible.',
  },
  {
    id: 'm7',
    category: 'sociedad',
    myth: '«Todas leen los labios con facilidad»',
    reality:
      'Falso. Solo 30–40 % de los sonidos del habla son visibles en los labios; un texto impreso tampoco sustituye al intérprete de LSN.',
  },
  {
    id: 'm8',
    category: 'salud',
    myth: '«Los audífonos o implantes curan la sordera»',
    reality:
      'Falso. Son ayudas técnicas que no restauran la audición natural y requieren evaluación, seguimiento y respeto a la decisión de cada persona.',
  },
  {
    id: 'm9',
    category: 'sociedad',
    myth: '«Viven en silencio absoluto y no disfrutan la música»',
    reality:
      'Falso. Muchas personas conservan restos auditivos y perciben ritmo y vibraciones de forma táctil y visual.',
  },
  {
    id: 'm10',
    category: 'sociedad',
    myth: '«No pueden conducir ni cursar la universidad»',
    reality:
      'Falso. Las personas Sordas señantes incluso desarrollan mayor atención visual periférica; las barreras históricas fueron educativas y de accesibilidad.',
  },
  {
    id: 'm11',
    category: 'sociedad',
    myth: '«Gritar o exagerar los labios ayuda a que entiendan»',
    reality:
      'Falso y contraproducente. Gritar tensa el rostro, deforma la vocalización y puede saturar audífonos generando distorsión.',
  },
];
