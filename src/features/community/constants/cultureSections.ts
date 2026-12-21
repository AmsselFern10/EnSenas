import type { CultureSectionDefinition } from '../types';

const BASE_NOTE =
  'Estamos ampliando este apartado con más artículos y recursos. Por ahora puedes explorar estos puntos clave y poner a prueba lo aprendido.';

/**
 * Cuatro apartados base de Cultura (Módulo 4 — 100 % offline).
 * Siempre disponibles aunque el catálogo local aún no tenga artículos largos.
 */
export const CULTURE_BASE_SECTIONS: readonly CultureSectionDefinition[] = [
  {
    slug: 'historia-del-lsn',
    tipo: 'HISTORIA',
    title: 'Historia del LSN',
    subtitle: 'Cómo nació y creció el Lenguaje de Señas Nicaragüense',
    intro:
      'Conoce cómo la comunidad Sorda de Nicaragua construyó una lengua visual propia y viva.',
    catalogSlugs: ['historia-del-lsn'],
    catalogTipos: ['HISTORIA'],
    iconKey: 'history',
    baseNote: BASE_NOTE,
    keyPoints: [
      {
        id: 'historia-origen',
        title: 'Un encuentro que dio origen a una lengua',
        body: 'A finales de los años setenta y durante los ochenta, niñas y niños Sordos compartieron espacios en escuelas de educación especial en Managua. Al comunicarse entre ellos, fueron creando señas y reglas propias que con el tiempo formaron una lengua completa.',
      },
      {
        id: 'historia-comunidad',
        title: 'Consolidación con la comunidad Sorda',
        body: 'La Asociación Nacional de Sordos de Nicaragua (ANSNIC) impulsó el estudio, el registro y la enseñanza del Lenguaje de Señas Nicaragüense (LSN), fortaleciendo su uso en todo el país.',
      },
      {
        id: 'historia-lengua-propia',
        title: 'Una lengua con identidad propia',
        body: 'El LSN no es una traducción palabra por palabra del español. Tiene su propia gramática, su ritmo y su forma de expresar ideas, emociones y conocimiento.',
      },
      {
        id: 'historia-hoy',
        title: 'Una lengua viva que sigue creciendo',
        body: 'El LSN se actualiza con la comunidad. Aprender y respetar esta lengua también es una forma de reconocer la historia y los derechos de las personas Sordas.',
      },
      {
        id: 'historia-diccionario-ansnic',
        title: 'Diccionario de LSN de ANSNIC (1997)',
        body: 'La Asociación Nacional de Sordos de Nicaragua impulsó la recopilación y publicación de un diccionario de LSN en 1997, una referencia clave para documentar y enseñar la lengua.',
      },
    ],
    quizBank: [
      {
        id: 'historia-q1',
        prompt: '¿Qué es el Lenguaje de Señas Nicaragüense (LSN)?',
        options: [
          'Una lengua propia de la comunidad Sorda de Nicaragua',
          'Una traducción literal del español',
          'Un conjunto de señas universales',
        ],
        correctIndex: 0,
        explanation:
          'El LSN es una lengua natural con gramática propia que se usa en Nicaragua.',
      },
      {
        id: 'historia-q2',
        prompt: '¿Cómo surgió el LSN?',
        options: [
          'Fue creado por un solo autor en un libro',
          'Surgió de forma espontánea entre niñas y niños Sordos que compartían espacios escolares',
          'Se copió de otro país',
        ],
        correctIndex: 1,
        explanation:
          'El LSN nació de la interacción cotidiana entre niñas y niños Sordos nicaragüenses.',
      },
      {
        id: 'historia-q3',
        prompt:
          '¿Qué papel tuvo la Asociación Nacional de Sordos de Nicaragua (ANSNIC)?',
        options: [
          'Prohibió el uso de señas en las escuelas',
          'Solo se dedicó a temas deportivos',
          'Impulsó el estudio, registro y enseñanza del LSN',
        ],
        correctIndex: 2,
        explanation:
          'ANSNIC ha sido clave para documentar, enseñar y dar a conocer el LSN.',
      },
      {
        id: 'historia-q4',
        prompt: '¿El LSN es igual en todos los países?',
        options: [
          'Sí, todas las lenguas de señas son iguales',
          'No, cada país o comunidad puede tener su propia lengua de señas',
          'Solo cambia en Europa',
        ],
        correctIndex: 1,
        explanation:
          'Cada país o comunidad tiene su propia lengua de señas natural.',
      },
      {
        id: 'historia-q5',
        prompt: '¿Qué expresión es más respetuosa?',
        options: [
          'Persona Sorda o comunidad Sorda',
          'Sordomudo',
          'Discapacitado auditivo',
        ],
        correctIndex: 0,
        explanation:
          'Se escribe Sorda con S mayúscula como reconocimiento cultural y lingüístico.',
      },
      {
        id: 'historia-q6',
        prompt: '¿El LSN puede expresar ideas complejas?',
        options: [
          'No, solo sirve para decir palabras sueltas',
          'Solo sirve para deletrear',
          'Sí, es una lengua completa con su propia gramática',
        ],
        correctIndex: 2,
        explanation:
          'El LSN permite contar historias, explicar ideas, enseñar y conversar sobre cualquier tema.',
      },
      {
        id: 'historia-tf1',
        type: 'true_false',
        prompt: 'El LSN es una copia exacta del español hecha con señas.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. El LSN tiene gramática y estructura propias; no es una traducción literal del español.',
      },
      {
        id: 'historia-tf2',
        type: 'true_false',
        prompt:
          'El Lenguaje de Señas Nicaragüense surgió del encuentro cotidiano entre niñas y niños Sordos en Nicaragua.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. El LSN nació de la comunicación espontánea entre estudiantes Sordos nicaragüenses.',
      },
      {
        id: 'historia-tf3',
        type: 'true_false',
        prompt:
          'Todas las personas Sordas del mundo usan exactamente el mismo lenguaje de señas.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. Cada país o comunidad suele tener su propia lengua de señas.',
      },
      {
        id: 'historia-fill1',
        type: 'fill_blank',
        prompt:
          'El LSN es una ______ propia de la comunidad Sorda de Nicaragua, con gramática y reglas propias.',
        options: ['lengua', 'traducción', 'costumbre'],
        correctIndex: 0,
        explanation:
          'El LSN es una lengua natural propia de la comunidad Sorda de Nicaragua.',
      },
      {
        id: 'historia-fill2',
        type: 'fill_blank',
        prompt:
          'La Asociación Nacional de Sordos de Nicaragua se conoce por sus siglas ______.',
        options: ['ANSNIC', 'ONU', 'LSN'],
        correctIndex: 0,
        explanation:
          'ANSNIC significa Asociación Nacional de Sordos de Nicaragua.',
      },
      {
        id: 'historia-fill3',
        type: 'fill_blank',
        prompt:
          'Aprender LSN también es reconocer la ______ y los derechos de las personas Sordas.',
        options: ['historia', 'velocidad', 'distancia'],
        correctIndex: 0,
        explanation:
          'Aprender LSN conecta con la historia, la cultura y los derechos de la comunidad Sorda.',
      },
    ],
  },
  {
    slug: 'leyes',
    tipo: 'MARCO_LEGAL',
    title: 'Leyes',
    subtitle: 'Ley N.° 675 y Ley N.° 763: reconocimiento y derechos',
    intro:
      'Dos leyes nicaragüenses ayudan a proteger el LSN y la participación de las personas Sordas.',
    catalogSlugs: [
      'leyes',
      'marco-legal-ley-675-y-763',
      'marco-legal',
    ],
    catalogTipos: ['MARCO_LEGAL'],
    iconKey: 'laws',
    baseNote: BASE_NOTE,
    keyPoints: [
      {
        id: 'leyes-675',
        title: 'Ley N.° 675 (2009): el LSN es idioma oficial',
        body: 'Reconoce al Lenguaje de Señas Nicaragüense como idioma oficial de la comunidad Sorda en Nicaragua. También promueve su enseñanza, su uso y su difusión en espacios públicos.',
      },
      {
        id: 'leyes-763',
        title: 'Ley N.° 763: derechos y accesibilidad',
        body: 'Garantiza los derechos de las personas con discapacidad, entre ellos la educación, la comunicación accesible y la participación ciudadana en igualdad de oportunidades.',
      },
      {
        id: 'leyes-aula',
        title: 'En la universidad y en el aula',
        body: 'Asegurar intérpretes de LSN, materiales visuales y tiempos de atención adecuados elimina barreras y permite que más personas participen plenamente.',
      },
      {
        id: 'leyes-lenguaje',
        title: 'Las palabras también respetan',
        body: 'Usar «persona Sorda» o «comunidad Sorda» reconoce una identidad cultural y lingüística. Expresiones como «sordomudo» son incorrectas y excluyentes.',
      },
      {
        id: 'leyes-docente-interprete',
        title: 'Docente de LSN e intérprete no son lo mismo',
        body: 'El docente de LSN enseña la lengua y acompaña el aprendizaje; el intérprete media la comunicación entre personas que usan lenguas distintas. Conocer esta diferencia ayuda a pedir el apoyo adecuado.',
      },
    ],
    quizBank: [
      {
        id: 'leyes-q1',
        prompt: '¿Qué reconoce la Ley N.° 675 en Nicaragua?',
        options: [
          'El LSN como idioma oficial de la comunidad Sorda',
          'La prohibición de las señas en las escuelas',
          'Un reglamento de tránsito',
        ],
        correctIndex: 0,
        explanation:
          'La Ley N.° 675 (2009) reconoce oficialmente al Lenguaje de Señas Nicaragüense.',
      },
      {
        id: 'leyes-q2',
        prompt: '¿Qué busca garantizar la Ley N.° 763?',
        options: [
          'Solo permisos comerciales',
          'Derechos de las personas con discapacidad, educación y comunicación accesible',
          'Solo eventos culturales',
        ],
        correctIndex: 1,
        explanation:
          'La Ley N.° 763 respalda la inclusión educativa, la accesibilidad y la participación ciudadana.',
      },
      {
        id: 'leyes-q3',
        prompt:
          '¿Las leyes de accesibilidad buscan que la información llegue a todas las personas?',
        options: [
          'No, solo para algunas oficinas',
          'Solo aplican a menores de edad',
          'Sí, promueven igualdad de oportunidades y comunicación accesible',
        ],
        correctIndex: 2,
        explanation:
          'La accesibilidad busca que todas las personas puedan comprender y participar.',
      },
      {
        id: 'leyes-q4',
        prompt:
          '¿Cuál es una forma de comunicación accesible en tu institución?',
        options: [
          'Ofrecer intérprete de LSN o material visual cuando se necesite',
          'Hablar más rápido y sin apoyo visual',
          'Escribir letras muy pequeñas',
        ],
        correctIndex: 0,
        explanation:
          'El intérprete de LSN y los apoyos visuales eliminan barreras de comunicación.',
      },
      {
        id: 'leyes-q5',
        prompt: '¿Qué significa reconocer el LSN como idioma oficial?',
        options: [
          'Que desaparece en la escuela',
          'Que se usa y respeta como lengua propia de la comunidad Sorda',
          'Que se puede usar solo en casa',
        ],
        correctIndex: 1,
        explanation:
          'Reconocerlo como idioma oficial significa respetarlo y facilitar su uso en la vida pública.',
      },
      {
        id: 'leyes-q6',
        prompt:
          '¿Por qué es importante conocer la Ley N.° 675 y la Ley N.° 763?',
        options: [
          'Solo sirven para exámenes',
          'No tienen relación con la convivencia',
          'Ayudan a respetar derechos y eliminar barreras de comunicación',
        ],
        correctIndex: 2,
        explanation:
          'Conocer estos derechos nos permite construir espacios más inclusivos y respetuosos.',
      },
      {
        id: 'leyes-tf1',
        type: 'true_false',
        prompt:
          'La Ley N.° 675 reconoce al LSN como idioma oficial de la comunidad Sorda en Nicaragua.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. La Ley N.° 675 (2009) reconoce oficialmente al Lenguaje de Señas Nicaragüense.',
      },
      {
        id: 'leyes-tf2',
        type: 'true_false',
        prompt: 'La Ley N.° 763 solo se ocupa de trámites bancarios.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. La Ley N.° 763 protege derechos como la educación y la comunicación accesible.',
      },
      {
        id: 'leyes-tf3',
        type: 'true_false',
        prompt:
          'Ofrecer intérpretes de LSN y materiales visuales ayuda a eliminar barreras de comunicación.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. Estos apoyos hacen que la información sea accesible para más personas.',
      },
      {
        id: 'leyes-fill1',
        type: 'fill_blank',
        prompt:
          'La Ley N.° ______ reconoce oficialmente al Lenguaje de Señas Nicaragüense.',
        options: ['675', '763', '2020'],
        correctIndex: 0,
        explanation:
          'La Ley N.° 675 (2009) reconoce oficialmente al LSN.',
      },
      {
        id: 'leyes-fill2',
        type: 'fill_blank',
        prompt:
          'La Ley N.° 763 garantiza derechos a la educación y a la comunicación ______.',
        options: ['accesible', 'secreta', 'opcional'],
        correctIndex: 0,
        explanation:
          'La comunicación accesible permite que todas las personas comprendan y participen.',
      },
      {
        id: 'leyes-fill3',
        type: 'fill_blank',
        prompt:
          'Usar «persona Sorda» con S mayúscula es una forma de ______ cultural.',
        options: ['respeto', 'distancia', 'apuro'],
        correctIndex: 0,
        explanation:
          'Nombrar con respeto reconoce la identidad cultural y lingüística de la comunidad Sorda.',
      },
    ],
  },
  {
    slug: 'decalogo-de-convivencia',
    tipo: 'CONVIVENCIA',
    title: 'Decálogo de convivencia',
    subtitle: 'Buenas prácticas para comunicarnos con respeto',
    intro:
      'Pequeñas acciones cotidianas hacen la diferencia para comunicarnos con la comunidad Sorda.',
    catalogSlugs: [
      'decalogo-de-convivencia',
      'decalogo-convivencia',
      'normas-de-convivencia',
    ],
    catalogTipos: ['CONVIVENCIA'],
    iconKey: 'community',
    baseNote: BASE_NOTE,
    keyPoints: [
      {
        id: 'decalogo-mirada',
        title: 'Mira a la persona, no solo a sus manos',
        body: 'Cuando converses con una persona Sorda, mantén el contacto visual y exprésate con calma. Si hay intérprete, continúa mirando a la persona Sorda, porque el intérprete traduce lo que dices.',
      },
      {
        id: 'decalogo-atención',
        title: 'Pide atención con respeto',
        body: 'Puedes tocar suavemente el hombro o el brazo, agitar la mano a la vista o encender y apagar la luz si es necesario. Evita gritar o empujar.',
      },
      {
        id: 'decalogo-voz',
        title: 'Habla claro y sin exagerar',
        body: 'Vocaliza con calma, de frente y sin cubrir tu boca. Si la persona usa lectura labial, habla a velocidad tranquila y reformula con otras palabras cuando sea necesario.',
      },
      {
        id: 'decalogo-apoyo',
        title: 'Pregunta antes de ayudar',
        body: 'Ofrece tu apoyo y espera la respuesta. No tomes a la persona por el brazo ni decidas por ella. Respetar su autonomía también es una forma de respeto.',
      },
      {
        id: 'decalogo-espacio',
        title: 'Cuida la luz y el ruido del lugar',
        body: 'Un espacio bien iluminado, sin ruido de fondo y con las personas ubicadas de frente facilita mucho la comunicación visual y la lectura labial.',
      },
      {
        id: 'decalogo-sena-personal',
        title: 'La seña personal',
        body: 'Algunas personas usan una seña personal para identificarse dentro de la comunidad. Se elige con respeto y puede cambiar con el tiempo; si no la conoces, pregunta con amabilidad.',
      },
    ],
    quizBank: [
      {
        id: 'decalogo-q1',
        prompt:
          '¿Cómo puedes llamar la atención de una persona Sorda de forma respetuosa?',
        options: [
          'Gritándole desde lejos',
          'Tocando suavemente su hombro o agitando la mano a la vista',
          'Empujándola con fuerza',
        ],
        correctIndex: 1,
        explanation:
          'El contacto suave en el hombro o agitar la mano a la vista son formas respetuosas de pedir atención.',
      },
      {
        id: 'decalogo-q2',
        prompt:
          'Si hay un intérprete de LSN, ¿a quién diriges la mirada al hablar?',
        options: [
          'A la persona Sorda',
          'Solo al intérprete',
          'Al piso',
        ],
        correctIndex: 0,
        explanation:
          'La conversación es con la persona Sorda; el intérprete media la comunicación.',
      },
      {
        id: 'decalogo-q3',
        prompt: '¿Cuál es una buena forma de facilitar la lectura labial?',
        options: [
          'Tapar la boca y hablar rápido',
          'Usar frases largas sin pausas',
          'Hablar con calma, de frente y sin exagerar la vocalización ni las expresiones',
        ],
        correctIndex: 2,
        explanation:
          'Hablar de frente, despacio y con expresiones naturales facilita comprender el mensaje.',
      },
      {
        id: 'decalogo-q4',
        prompt: '¿Qué hago si una persona Sorda no necesita ayuda?',
        options: [
          'Insistir hasta que acepte',
          'Respetar su decisión y ofrecer apoyo solo si lo pide',
          'Hacerlo por ella sin preguntar',
        ],
        correctIndex: 1,
        explanation:
          'Preguntar y respetar la respuesta fortalece la convivencia y la autonomía.',
      },
      {
        id: 'decalogo-q5',
        prompt: '¿Qué expresión es más adecuada?',
        options: [
          'Sordomudo',
          'Persona Sorda',
          'Persona sin oído',
        ],
        correctIndex: 1,
        explanation:
          '«Persona Sorda», con S mayúscula, es la expresión respetuosa y reconocida.',
      },
      {
        id: 'decalogo-q6',
        prompt: '¿Cómo puedes apoyar la comunicación en una reunión?',
        options: [
          'Apagar las luces',
          'Hacer varias conversaciones al mismo tiempo',
          'Mantener buena iluminación de frente y hablar de una persona a la vez',
        ],
        correctIndex: 2,
        explanation:
          'La luz adecuada y los turnos ordenados facilitan seguir la conversación.',
      },
      {
        id: 'decalogo-tf1',
        type: 'true_false',
        prompt:
          'Para llamar la atención de una persona Sorda es mejor darle un empujón fuerte.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. Es más respetuoso tocar suavemente el hombro o agitar la mano a la vista.',
      },
      {
        id: 'decalogo-tf2',
        type: 'true_false',
        prompt:
          'Cuando hay un intérprete de LSN, lo adecuado es mirar y hablar a la persona Sorda.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. La conversación es con la persona Sorda; el intérprete facilita la comunicación.',
      },
      {
        id: 'decalogo-tf3',
        type: 'true_false',
        prompt:
          'Hablar de frente, con calma y sin exagerar la vocalización ni las expresiones facilita la lectura labial.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. Una dicción clara y natural ayuda a comprender mejor el mensaje.',
      },
      {
        id: 'decalogo-fill1',
        type: 'fill_blank',
        prompt:
          'Si necesitas llamar la atención de una persona Sorda, puedes tocar suavemente su ______.',
        options: ['hombro', 'bolso', 'zapato'],
        correctIndex: 0,
        explanation:
          'Un toque suave en el hombro o brazo, o agitar la mano a la vista, es una forma respetuosa.',
      },
      {
        id: 'decalogo-fill2',
        type: 'fill_blank',
        prompt:
          'En una reunión, hablar de una persona a la vez y cuidar la ______ facilita la comunicación.',
        options: ['iluminación', 'música', 'prisa'],
        correctIndex: 0,
        explanation:
          'La buena iluminación y los turnos ordenados ayudan a seguir la conversación.',
      },
      {
        id: 'decalogo-fill3',
        type: 'fill_blank',
        prompt:
          'Antes de ayudar a una persona Sorda, es importante ______ si necesita apoyo.',
        options: ['preguntar', 'suponer', 'decidir'],
        correctIndex: 0,
        explanation:
          'Preguntar y respetar la respuesta fortalece la autonomía y la convivencia.',
      },
    ],
  },
  {
    slug: 'mitos-aclaraciones-y-curiosidades',
    tipo: 'MITOS_REALIDADES',
    title: 'Mitos, aclaraciones y curiosidades',
    subtitle: 'Ideas comunes que vale la pena revisar con calma',
    intro:
      'Aclarar dudas ayuda a dejar atrás prejuicios y a comprender mejor al LSN y a la comunidad Sorda.',
    catalogSlugs: [
      'mitos-aclaraciones-y-curiosidades',
      'mitos-y-realidades',
      'mitos-realidades',
    ],
    catalogTipos: ['MITOS_REALIDADES'],
    iconKey: 'myths',
    baseNote: BASE_NOTE,
    keyPoints: [
      {
        id: 'mitos-universal',
        title: 'Mito: «Las señas son iguales en todo el mundo»',
        body: 'Aclaración: no existe una lengua de señas universal. Cada país o comunidad tiene su propia lengua de señas; el LSN es la de Nicaragua.',
      },
      {
        id: 'mitos-espanol',
        title: 'Mito: «El LSN es español con señas»',
        body: 'Aclaración: el LSN tiene gramática, orden y estructura propios. No se traduce palabra por palabra del español.',
      },
      {
        id: 'mitos-telefono',
        title: 'Mito: «Las personas Sordas no pueden usar el teléfono»',
        body: 'Aclaración: hoy usan videollamadas, mensajes escritos y aplicaciones de comunicación visual. La tecnología facilita la comunicación.',
      },
      {
        id: 'mitos-rostro',
        title: 'Curiosidad: el rostro y el cuerpo también hablan',
        body: 'En el LSN, la expresión facial y la postura corporal aportan información gramatical y matices. No son simples adornos: forman parte del mensaje.',
      },
      {
        id: 'mitos-palabras',
        title: 'Mito: «Se dice sordomudo»',
        body: 'Aclaración: se usa «persona Sorda» o «comunidad Sorda» con S mayúscula. La palabra «sordomudo» es incorrecta y no representa su identidad.',
      },
      {
        id: 'mitos-lengua-viva',
        title: 'Curiosidad: las lenguas de señas cambian con el tiempo',
        body: 'Como todas las lenguas vivas, el LSN incorpora nuevas señas y formas de expresarse según lo que la comunidad necesita.',
      },
    ],
    quizBank: [
      {
        id: 'mitos-q1',
        prompt: '¿Las lenguas de señas son iguales en todo el mundo?',
        options: [
          'Es un mito: cada país o comunidad tiene su propia lengua de señas',
          'Es cierto, todas son iguales',
          'Solo cambian las letras',
        ],
        correctIndex: 0,
        explanation:
          'No existe una lengua de señas universal; cada comunidad desarrolla la suya.',
      },
      {
        id: 'mitos-q2',
        prompt: '¿El LSN es español hecho con señas?',
        options: [
          'Sí, se traduce palabra por palabra',
          'No: tiene gramática y estructura propias',
          'Solo se usa para deletrear',
        ],
        correctIndex: 1,
        explanation:
          'El LSN tiene su propia gramática y no es una copia del español.',
      },
      {
        id: 'mitos-q3',
        prompt:
          '¿Las personas Sordas pueden comunicarse por teléfono o videollamada?',
        options: [
          'No, nunca',
          'Solo por carta',
          'Sí, con video, mensajes escritos y aplicaciones de comunicación visual',
        ],
        correctIndex: 2,
        explanation:
          'Las videollamadas y los mensajes escritos son herramientas cotidianas de comunicación.',
      },
      {
        id: 'mitos-q4',
        prompt: '¿Por qué se escribe «comunidad Sorda» con S mayúscula?',
        options: [
          'Por error de ortografía',
          'Por reconocimiento cultural e identidad compartida',
          'Porque es un nombre de marca',
        ],
        correctIndex: 1,
        explanation:
          'La mayúscula reconoce a la comunidad Sorda como grupo cultural y lingüístico.',
      },
      {
        id: 'mitos-q5',
        prompt: '¿Qué papel cumple la expresión facial en el LSN?',
        options: [
          'Aporta información gramatical y matices importantes',
          'Ninguno',
          'Solo muestra alegría',
        ],
        correctIndex: 0,
        explanation:
          'El rostro y el cuerpo forman parte de la gramática y de los matices del mensaje.',
      },
      {
        id: 'mitos-q6',
        prompt: 'Curiosidad: ¿las lenguas de señas cambian con el tiempo?',
        options: [
          'No, nunca cambian',
          'Sí, como todas las lenguas vivas se actualizan con su comunidad',
          'Solo cambian si alguien las prohíbe',
        ],
        correctIndex: 1,
        explanation:
          'Las lenguas vivas cambian con las necesidades y la creatividad de su comunidad.',
      },
      {
        id: 'mitos-tf1',
        type: 'true_false',
        prompt:
          'El LSN es una lengua universal que se entiende igual en todos los países.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. No existe una lengua de señas universal; cada comunidad tiene la suya.',
      },
      {
        id: 'mitos-tf2',
        type: 'true_false',
        prompt:
          'La expresión facial y corporal forma parte de la gramática del LSN.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 0,
        explanation:
          'Verdadero. El rostro y el cuerpo aportan información gramatical y matices al mensaje.',
      },
      {
        id: 'mitos-tf3',
        type: 'true_false',
        prompt:
          'La palabra «sordomudo» es la forma correcta de referirse a la comunidad Sorda.',
        options: ['Verdadero', 'Falso'],
        correctIndex: 1,
        explanation:
          'Falso. Se usa «persona Sorda» o «comunidad Sorda», con S mayúscula.',
      },
      {
        id: 'mitos-fill1',
        type: 'fill_blank',
        prompt:
          'Cada país o comunidad suele tener su propia ______ de señas.',
        options: ['lengua', 'receta', 'regla'],
        correctIndex: 0,
        explanation:
          'Cada país o comunidad desarrolla su propia lengua de señas natural.',
      },
      {
        id: 'mitos-fill2',
        type: 'fill_blank',
        prompt:
          'En el LSN, el ______ y la postura corporal aportan información gramatical.',
        options: ['rostro', 'volumen', 'silencio'],
        correctIndex: 0,
        explanation:
          'La expresión del rostro y la postura corporal forman parte del mensaje en el LSN.',
      },
      {
        id: 'mitos-fill3',
        type: 'fill_blank',
        prompt:
          'Se escribe «comunidad ______», con S mayúscula, por reconocimiento cultural.',
        options: ['Sorda', 'sonora', 'sordomuda'],
        correctIndex: 0,
        explanation:
          'La S mayúscula reconoce la identidad cultural y lingüística de la comunidad Sorda.',
      },
    ],
  },
];

export function getCultureSectionBySlug(
  slug: string,
): CultureSectionDefinition | null {
  const normalized =
    typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!normalized) return null;
  return (
    CULTURE_BASE_SECTIONS.find(
      (section) =>
        section.slug.toLowerCase() === normalized ||
        section.catalogSlugs.some(
          (catalogSlug) => catalogSlug.toLowerCase() === normalized,
        ),
    ) ?? null
  );
}
