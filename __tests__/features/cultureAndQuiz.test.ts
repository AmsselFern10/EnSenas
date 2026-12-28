import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { getBundledSeed } from '@/data/local/seedLoader';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import type { ArticuloCultural } from '@/data/supabase/types';
import {
  ANSNIC_TOP4_BARS,
  buildCulturalQuizAttempt,
  buildQuizSignature,
  cleanEditorialInlineText,
  COMMUNITY_PORTAL_SECTIONS,
  CULTURAL_QUIZ_ROUND_SIZE,
  CULTURAL_QUIZ_TYPE_LABELS,
  CULTURE_BASE_SECTIONS,
  culturalQuizReducer,
  evaluateQuizOption,
  getCommunityPortalSection,
  getCulturalQuizProgressStorageKey,
  getCultureSectionBySlug,
  getWhoHearingRange,
  INITIAL_CULTURAL_QUIZ_STATE,
  mergeQuizBank,
  normalizeEditorialText,
  normalizeQuizQuestions,
  parseArticleBody,
  resolveAllCultureSections,
  resolveCultureSectionContent,
  resolveDynamicCultureArticle,
  sanitizeCulturalQuizProgress,
  sanitizeCultureCoverUrl,
} from '@/features/community';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: false, isInternetReachable: false })),
  },
}));

const HISTORIA = CULTURE_BASE_SECTIONS.find(
  (section) => section.slug === 'historia-del-lsn',
);

beforeEach(async () => {
  await AsyncStorage.clear();
  await usePracticeStore.getState().hydratePractice(false);
});

describe('Cultura 4.1 — 6 apartados base disponibles 100 % offline', () => {
  test('existen los 6 apartados base con títulos, puntos clave y banco de quiz amplio', () => {
    expect(CULTURE_BASE_SECTIONS).toHaveLength(6);

    const titles = CULTURE_BASE_SECTIONS.map((section) => section.title);
    expect(titles).toEqual([
      'Historia del LSN',
      'Leyes',
      'Conceptos y terminología',
      'Cómo funciona el LSN',
      'Decálogo de convivencia',
      'Mitos, aclaraciones y curiosidades',
    ]);

    const slugs = CULTURE_BASE_SECTIONS.map((section) => section.slug);
    expect(new Set(slugs).size).toBe(6);

    for (const section of CULTURE_BASE_SECTIONS) {
      expect(section.subtitle.trim().length).toBeGreaterThan(0);
      expect(section.intro.trim().length).toBeGreaterThan(0);
      expect(section.baseNote.trim().length).toBeGreaterThan(0);
      expect(section.keyPoints.length).toBeGreaterThanOrEqual(4);
      expect(section.quizBank.length).toBeGreaterThan(CULTURAL_QUIZ_ROUND_SIZE);
      for (const point of section.keyPoints) {
        expect(point.title.trim().length).toBeGreaterThan(0);
        expect(point.body.trim().length).toBeGreaterThan(0);
      }
      for (const question of section.quizBank) {
        expect(question.prompt.trim().length).toBeGreaterThan(0);
        expect(question.options.length).toBeGreaterThanOrEqual(2);
        expect(question.correctIndex).toBeGreaterThanOrEqual(0);
        expect(question.correctIndex).toBeLessThan(question.options.length);
        expect(question.explanation.trim().length).toBeGreaterThan(0);
      }
    }
  });

  test('sin artículos en el catálogo, los 6 apartados resuelven contenido base útil con aviso amable', () => {
    const resolved = resolveAllCultureSections([]);
    expect(resolved).toHaveLength(6);

    for (const item of resolved) {
      expect(item.hasFullArticle).toBe(false);
      expect(item.article).toBeNull();
      expect(item.blocks).toEqual([]);
      expect(item.notice).toBe(item.section.baseNote);
      expect(item.notice).toContain('ampliando');
      expect(item.keyPoints.length).toBeGreaterThanOrEqual(4);
      expect(item.quizBank.length).toBeGreaterThan(CULTURAL_QUIZ_ROUND_SIZE);
      expect(item.quizBank.length).toBe(item.section.quizBank.length);
      const types = new Set(item.quizBank.map((question) => question.type));
      expect(types.has('multiple_choice')).toBe(true);
      expect(types.has('true_false')).toBe(true);
      expect(types.has('fill_blank')).toBe(true);
    }
  });

  test('reutiliza los artículos del catálogo local cuando existen y mantiene base para los demás', () => {
    const bundledArticles = getBundledSeed().articulos_culturales;
    const resolved = resolveAllCultureSections(bundledArticles);
    const bySlug = new Map(resolved.map((item) => [item.section.slug, item]));

    const historia = bySlug.get('historia-del-lsn');
    expect(historia?.hasFullArticle).toBe(true);
    expect(historia?.notice).toBeNull();
    expect(historia?.blocks.length).toBeGreaterThan(0);
    expect(historia?.blocks.some((block) => block.kind === 'heading')).toBe(true);
    expect(historia?.blocks.some((block) => block.kind === 'paragraph')).toBe(true);
    expect(historia?.quizBank.length).toBeGreaterThan(
      historia?.section.quizBank.length ?? 0,
    );
    expect(
      historia?.quizBank.some((question) =>
        question.prompt.includes('denominación oficial'),
      ),
    ).toBe(true);
    expect(historia?.sourceReference).toBeTruthy();

    const leyes = bySlug.get('leyes');
    expect(leyes?.hasFullArticle).toBe(true);
    expect(leyes?.article?.slug).toBe('marco-legal-ley-675-y-763');
    expect(leyes?.blocks.length).toBeGreaterThan(0);

    const decalogo = bySlug.get('decalogo-de-convivencia');
    expect(decalogo?.hasFullArticle).toBe(false);
    expect(decalogo?.notice).toBeTruthy();
    expect(decalogo?.keyPoints.length).toBeGreaterThan(0);

    const mitos = bySlug.get('mitos-aclaraciones-y-curiosidades');
    expect(mitos?.hasFullArticle).toBe(false);
    expect(mitos?.notice).toBeTruthy();
    expect(mitos?.keyPoints.length).toBeGreaterThan(0);
  });

  test('tolera artículos con cuerpo vacío y reconoce slugs alternativos del catálogo', () => {
    const partialArticle: ArticuloCultural = {
      id: 'art-parcial',
      slug: 'historia-del-lsn',
      tipo: 'HISTORIA',
      titulo: 'Historia en preparación',
      subtitulo: null,
      cuerpo_markdown: '   ',
      portada_path: null,
      fuente_referencia: null,
      quiz_jsonb: [
        {
          pregunta: '¿Pregunta del catálogo?',
          opciones: ['Correcta', 'Incorrecta'],
          indice_correcto: 0,
          explicacion: 'Explicación breve.',
        },
      ],
      revisado_en: null,
      orden: 1,
      activo: true,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
    };

    expect(HISTORIA).toBeDefined();
    if (!HISTORIA) return;
    const resolved = resolveCultureSectionContent(HISTORIA, [partialArticle]);
    expect(resolved.hasFullArticle).toBe(false);
    expect(resolved.blocks).toEqual([]);
    expect(resolved.notice).toBe(HISTORIA.baseNote);
    expect(resolved.keyPoints.length).toBeGreaterThan(0);
    expect(
      resolved.quizBank.some((question) => question.prompt === '¿Pregunta del catálogo?'),
    ).toBe(true);

    expect(getCultureSectionBySlug('marco-legal-ley-675-y-763')?.slug).toBe('leyes');
    expect(getCultureSectionBySlug('conceptos-clave')?.slug).toBe('conceptos-y-terminologia-sorda');
    expect(getCultureSectionBySlug('linguistica-del-lsn')?.slug).toBe('como-funciona-el-lsn');
    expect(getCultureSectionBySlug('  HISTORIA-DEL-LSN  ')?.slug).toBe('historia-del-lsn');
    expect(getCultureSectionBySlug('slug-inexistente')).toBeNull();
  });

  test('aísla por slug los dos apartados de tipo CONCEPTOS sin que uno robe el artículo del otro', () => {
    const conceptosArticle: ArticuloCultural = {
      id: 'art-conceptos-3a',
      slug: 'conceptos-y-terminologia-sorda',
      tipo: 'CONCEPTOS',
      titulo: 'Conceptos clave y terminología',
      subtitulo: null,
      cuerpo_markdown: '## Identidad Sorda\n\nTexto exclusivo de **conceptos**.',
      portada_path: null,
      fuente_referencia: null,
      quiz_jsonb: [],
      revisado_en: null,
      orden: 3,
      activo: true,
      created_at: '2026-12-24T00:00:00Z',
      updated_at: '2026-12-24T00:00:00Z',
    };
    const resolved = resolveAllCultureSections([conceptosArticle]);
    const bySlug = new Map(resolved.map((item) => [item.section.slug, item]));
    expect(bySlug.get('conceptos-y-terminologia-sorda')?.hasFullArticle).toBe(true);
    expect(bySlug.get('como-funciona-el-lsn')?.hasFullArticle).toBe(false);
    expect(bySlug.get('como-funciona-el-lsn')?.article).toBeNull();
  });

  test('parseArticleBody interpreta encabezados, párrafos, listas, citas, tablas y spans inline sin HTML', () => {
    const blocks = parseArticleBody(
      [
        '## Título de prueba',
        '',
        'Texto **claro**, *vivo* y `breve`.',
        '',
        '> Cita **importante** <script>alert(1)</script>',
        '',
        '| Término | Uso |',
        '| --- | --- |',
        '| **Persona Sorda** | <script>x</script> Identidad cultural |',
        '',
        '- Primer punto',
        '- Segundo punto',
      ].join('\n'),
    );
    expect(blocks.map((block) => block.kind)).toEqual([
      'heading',
      'paragraph',
      'quote',
      'table',
      'bullets',
    ]);
    expect(blocks[0]?.text).toBe('Título de prueba');
    expect(blocks[0]?.level).toBe(2);
    expect(blocks[1]?.text).toBe('Texto claro, vivo y breve.');
    expect(blocks[1]?.spans?.some((span) => span.bold && span.text === 'claro')).toBe(true);
    expect(blocks[1]?.spans?.some((span) => span.italic && span.text === 'vivo')).toBe(true);
    expect(blocks[2]?.text).toBe('Cita importante');
    expect(blocks[2]?.text).not.toContain('script');
    expect(blocks[3]?.headers).toEqual(['Término', 'Uso']);
    expect(blocks[3]?.rows).toEqual([['Persona Sorda', 'Identidad cultural']]);
    expect(blocks[4]?.items).toEqual(['Primer punto', 'Segundo punto']);

    expect(parseArticleBody('')).toEqual([]);
    expect(parseArticleBody(null)).toEqual([]);
    expect(parseArticleBody(123)).toEqual([]);
  });

  test('limpia secuencias escapadas literales (\\n, \\\\n) y marcas markdown crudas del texto editorial', () => {
    // Texto con \n literal (barra invertida + n) y marcas markdown sin procesar
    const raw = '## Orígenes (1977-1986)\\n\\nEl **LSN** surgió de forma _espontánea_.\\n\\n## La comunidad\\n\\n- Punto *uno*\\n- Punto `dos`';
    const normalized = normalizeEditorialText(raw);
    expect(normalized).toContain('\n');
    expect(normalized).not.toContain('\\n');
    expect(normalized).toContain('## Orígenes');

    const blocks = parseArticleBody(raw);
    expect(blocks.map((block) => block.kind)).toEqual([
      'heading',
      'paragraph',
      'heading',
      'bullets',
    ]);
    expect(blocks[0]?.text).toBe('Orígenes (1977-1986)');
    expect(blocks[1]?.text).toBe('El LSN surgió de forma espontánea.');
    expect(blocks[2]?.text).toBe('La comunidad');
    expect(blocks[3]?.items).toEqual(['Punto uno', 'Punto dos']);

    const rendered = blocks
      .map((block) =>
        block.kind === 'bullets'
          ? (block.items ?? []).join(' ')
          : block.text ?? '',
      )
      .join(' ');
    expect(rendered).not.toMatch(/\\n|##|\*\*|__|`/);
    expect(rendered).not.toContain('*');
    expect(rendered).not.toContain('_');

    // Doble escape literal (\\\\n) y encabezado incrustado en un párrafo
    const doubleEscaped = parseArticleBody(
      'Texto inicial\\\\n\\\\n## Subtítulo\\n\\nPárrafo con [enlace](https://ejemplo.com) y ## Otro subtítulo',
    );
    expect(doubleEscaped.map((block) => block.kind)).toEqual([
      'paragraph',
      'heading',
      'paragraph',
      'heading',
    ]);
    expect(doubleEscaped[0]?.text).toBe('Texto inicial');
    expect(doubleEscaped[1]?.text).toBe('Subtítulo');
    expect(doubleEscaped[2]?.text).toBe('Párrafo con enlace y');
    expect(doubleEscaped[3]?.text).toBe('Otro subtítulo');

    expect(cleanEditorialInlineText('  **Título** ## _breve_  ')).toBe('Título breve');
    expect(parseArticleBody('### Encabezado sin espacio\\n---\\n1. Primer paso\\n2. Segundo paso'))
      .toEqual([
        { id: 'bloque-1', kind: 'heading', level: 3, text: 'Encabezado sin espacio' },
        { id: 'bloque-2', kind: 'bullets', items: ['Primer paso', 'Segundo paso'] },
      ]);
  });

  test('el resolvedor limpia títulos y cuerpo del artículo del catálogo antes de mostrarlos', () => {
    const article: ArticuloCultural = {
      id: 'art-markdown',
      slug: 'historia-del-lsn',
      tipo: 'HISTORIA',
      titulo: '## **Historia** del LSN',
      subtitulo: 'Un `recorrido` _breve_\\n\\ncon historia',
      cuerpo_markdown: '## Orígenes\\n\\nEl **LSN** nació en Nicaragua.\\n\\n- Dato uno',
      portada_path: null,
      fuente_referencia: '*ANSNIC*',
      quiz_jsonb: [],
      revisado_en: null,
      orden: 1,
      activo: true,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
    };
    expect(HISTORIA).toBeDefined();
    if (!HISTORIA) return;
    const resolved = resolveCultureSectionContent(HISTORIA, [article]);
    expect(resolved.hasFullArticle).toBe(true);
    expect(resolved.displayTitle).toBe('Historia del LSN');
    expect(resolved.displaySubtitle).toBe('Un recorrido breve con historia');
    expect(resolved.sourceReference).toBe('ANSNIC');
    expect(resolved.blocks.map((block) => block.text ?? block.items?.join(' '))).toEqual([
      'Orígenes',
      'El LSN nació en Nicaragua.',
      'Dato uno',
    ]);
  });
});

describe('Portal de Comunidad 4.0 — selector de los 4 bloques', () => {
  test('define exactamente Cultura, Foro, Mapa y Ayuda con estados iniciales amables', () => {
    expect(COMMUNITY_PORTAL_SECTIONS).toHaveLength(4);
    expect(COMMUNITY_PORTAL_SECTIONS.map((section) => section.label)).toEqual([
      'Cultura',
      'Foro',
      'Mapa',
      'Ayuda',
    ]);
    expect(new Set(COMMUNITY_PORTAL_SECTIONS.map((section) => section.key)).size).toBe(4);
    expect(getCommunityPortalSection('CULTURA')?.label).toBe('Cultura');

    for (const section of COMMUNITY_PORTAL_SECTIONS) {
      expect(section.title.trim().length).toBeGreaterThan(0);
      expect(section.message.trim().length).toBeGreaterThan(0);
    }

    // El texto introductorio de Cultura es un resumen breve (1-2 líneas cortas)
    const culturaMessage =
      getCommunityPortalSection('CULTURA').message.trim();
    expect(culturaMessage.length).toBeLessThanOrEqual(80);
    expect(culturaMessage).not.toContain('Todo está disponible sin conexión');

    for (const key of ['FORO', 'MAPA', 'TUTOR_RECURSOS'] as const) {
      const section = getCommunityPortalSection(key);
      expect(section.bullets.length).toBeGreaterThan(0);
      expect(section.message).not.toMatch(/error|vacío|roto/i);
    }
  });
});

describe('Quiz corto — variación entre intentos y evaluación tolerante', () => {
  test('cada intento combina selección, verdadero/falso y completar frase, mezcla opciones y conserva la respuesta correcta', () => {
    const bank = HISTORIA?.quizBank ?? [];
    const attempt = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      seed: 'quiz-intento-1',
      attemptNumber: 1,
    });

    expect(attempt.sectionSlug).toBe('historia-del-lsn');
    expect(attempt.attemptNumber).toBe(1);
    expect(attempt.questions).toHaveLength(CULTURAL_QUIZ_ROUND_SIZE);
    expect(new Set(attempt.questions.map((q) => q.sourceId)).size).toBe(
      CULTURAL_QUIZ_ROUND_SIZE,
    );
    expect(attempt.signature).toBe(buildQuizSignature(attempt.questions));

    // La ronda combina los 3 formatos interactivos
    expect(new Set(attempt.questions.map((q) => q.type))).toEqual(
      new Set(['multiple_choice', 'true_false', 'fill_blank']),
    );
    for (const question of attempt.questions) {
      expect(CULTURAL_QUIZ_TYPE_LABELS[question.type]).toBeTruthy();
      if (question.type === 'true_false') {
        expect(question.options.map((option) => option.text)).toEqual([
          'Verdadero',
          'Falso',
        ]);
      }
      if (question.type === 'fill_blank') {
        expect(question.prompt).toContain('______');
        expect(question.options.length).toBeGreaterThanOrEqual(2);
      }
    }

    for (const question of attempt.questions) {
      const original = bank.find((item) => item.id === question.sourceId);
      expect(original).toBeDefined();
      expect(question.options).toHaveLength(original?.options.length ?? 0);
      expect(question.explanation).toBe(original?.explanation);
      expect(new Set(question.options.map((opt) => opt.text)).size).toBe(
        question.options.length,
      );

      const correctOptions = question.options.filter((opt) => opt.isCorrect);
      expect(correctOptions).toHaveLength(1);
      expect(correctOptions[0]?.id).toBe(question.correctOptionId);
      expect(correctOptions[0]?.text).toBe(
        original?.options[original.correctIndex],
      );

      const evaluation = evaluateQuizOption(question, question.correctOptionId);
      expect(evaluation.isCorrect).toBe(true);
      expect(evaluation.selectedOption?.text).toBe(correctOptions[0]?.text);
      expect(evaluation.correctOption?.id).toBe(question.correctOptionId);

      const wrongOption = question.options.find((opt) => !opt.isCorrect);
      if (wrongOption) {
        const wrongEval = evaluateQuizOption(question, wrongOption.id);
        expect(wrongEval.isCorrect).toBe(false);
        expect(wrongEval.correctOption?.id).toBe(question.correctOptionId);
        expect(wrongEval.explanation).toBe(original?.explanation);
      }

      const corruptEval = evaluateQuizOption(question, 'opcion-inexistente');
      expect(corruptEval.isCorrect).toBe(false);
      expect(corruptEval.selectedOption).toBeNull();
      expect(corruptEval.correctOption?.id).toBe(question.correctOptionId);
    }
  });

  test('evita repetir exactamente la misma secuencia del intento anterior cuando hay alternativas', () => {
    const bank = HISTORIA?.quizBank ?? [];
    expect(CULTURAL_QUIZ_ROUND_SIZE).toBe(5);
    let previousSignature: string | null = null;
    const signatures = new Set<string>();

    for (let attemptNumber = 1; attemptNumber <= 6; attemptNumber += 1) {
      const attempt = buildCulturalQuizAttempt({
        sectionSlug: 'historia-del-lsn',
        bank,
        previousSignature,
        seed: 'misma-semilla',
        attemptNumber,
      });
      expect(attempt.questions).toHaveLength(CULTURAL_QUIZ_ROUND_SIZE);
      if (previousSignature !== null) {
        expect(attempt.signature).not.toBe(previousSignature);
      }
      signatures.add(attempt.signature);
      previousSignature = attempt.signature;
    }

    expect(signatures.size).toBeGreaterThan(1);

    // Verifica que excludeSourceIds prioriza preguntas no vistas en el segundo intento
    const round1 = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      seed: 'ciclo-1',
    });
    const round1Ids = round1.questions.map((q) => q.sourceId);
    const round2 = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      excludeSourceIds: round1Ids,
      previousSignature: round1.signature,
      seed: 'ciclo-2',
      attemptNumber: 2,
    });
    const overlap = round2.questions.filter((q) =>
      round1Ids.includes(q.sourceId),
    );
    expect(overlap).toHaveLength(0);
  });

  test('varía la selección de preguntas cuando el banco es más amplio que la ronda', () => {
    const bank = HISTORIA?.quizBank ?? [];
    const first = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      seed: 'seleccion-a',
    });
    const second = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      previousSignature: first.signature,
      seed: 'seleccion-b',
      attemptNumber: 2,
    });
    expect(second.signature).not.toBe(first.signature);
    expect(second.attemptNumber).toBe(2);

    const firstIds = first.questions.map((q) => q.sourceId).join('|');
    const secondIds = second.questions.map((q) => q.sourceId).join('|');
    const firstOptions = first.questions
      .map((q) => q.options.map((opt) => opt.text).join(','))
      .join('||');
    const secondOptions = second.questions
      .map((q) => q.options.map((opt) => opt.text).join(','))
      .join('||');
    expect(firstIds !== secondIds || firstOptions !== secondOptions).toBe(true);
  });

  test('tolera bancos vacíos, corruptos o más pequeños que la ronda', () => {
    const empty = buildCulturalQuizAttempt({
      sectionSlug: 'vacio',
      bank: [],
    });
    expect(empty.questions).toEqual([]);
    expect(empty.signature).toBe('');

    const broken = normalizeQuizQuestions(
      [
        null,
        { pregunta: '', opciones: ['A', 'B'], indice_correcto: 0, explicacion: 'x' },
        { pregunta: 'Sin opciones', opciones: [], indice_correcto: 0, explicacion: 'x' },
        { pregunta: 'Índice fuera', opciones: ['A', 'B'], indice_correcto: 5, explicacion: 'x' },
        { prompt: 'Opción duplicada', options: ['A', 'A'], correctIndex: 0, explanation: 'x' },
        {
          pregunta: 'Válida',
          opciones: ['Sí', 'No'],
          indice_correcto: 1,
          explicacion: 'Explicación válida',
        },
      ],
      'prueba',
    );
    expect(broken).toHaveLength(1);
    expect(broken[0]?.prompt).toBe('Válida');
    expect(broken[0]?.correctIndex).toBe(1);
    expect(broken[0]?.type).toBe('multiple_choice');

    const typed = normalizeQuizQuestions(
      [
        {
          type: 'true_false',
          prompt: 'Afirmación de prueba',
          options: ['Verdadero', 'Falso'],
          correctIndex: 0,
          explanation: 'Explicación.',
        },
        {
          type: 'fill_blank',
          prompt: 'Completa ______ aquí',
          options: ['palabra', 'otra'],
          correctIndex: 0,
          explanation: 'Explicación.',
        },
      ],
      'tipos',
    );
    expect(typed.map((question) => question.type)).toEqual([
      'true_false',
      'fill_blank',
    ]);

    const smallBank = broken;
    const attempt = buildCulturalQuizAttempt({
      sectionSlug: 'pequeno',
      bank: smallBank,
      seed: 'pequeno',
    });
    expect(attempt.questions).toHaveLength(1);

    const merged = mergeQuizBank(
      broken,
      [
        {
          pregunta: 'Válida',
          opciones: ['Otra', 'Repetida'],
          indice_correcto: 0,
          explicacion: 'No debe duplicar por enunciado',
        },
        {
          pregunta: 'Nueva del catálogo',
          opciones: ['Sí', 'No'],
          indice_correcto: 0,
          explicacion: 'Se suma al banco',
        },
      ],
      'cat',
    );
    expect(merged.map((question) => question.prompt)).toEqual([
      'Válida',
      'Nueva del catálogo',
    ]);
  });
});

describe('Cultura y Quizzes — correcciones Q-01, Q-02, Q-03, C-02, C-03, C-04', () => {
  test('Q-01: preserva la opción correcta antes de filtrar vacíos o duplicados', () => {
    const normalized = normalizeQuizQuestions(
      [
        {
          prompt: 'Pregunta con opción vacía antes de la correcta',
          options: ['', 'Correcta', 'Incorrecta'],
          correctIndex: 1,
          explanation: 'La correcta sigue siendo Correcta.',
        },
        {
          prompt: 'Pregunta con duplicados antes de la correcta',
          options: ['A', 'A', 'B', 'C'],
          correctIndex: 2,
          explanation: 'La correcta se reubica sin desplazarse.',
        },
        {
          prompt: 'Opción correcta vacía',
          options: ['', 'Otra'],
          correctIndex: 0,
          explanation: 'Debe descartarse.',
        },
      ],
      'q01',
    );
    expect(normalized).toHaveLength(2);
    expect(normalized[0]?.options).toEqual(['Correcta', 'Incorrecta']);
    expect(normalized[0]?.correctIndex).toBe(0);
    expect(normalized[0]?.options[normalized[0]!.correctIndex]).toBe('Correcta');
    expect(normalized[1]?.options).toEqual(['A', 'B', 'C']);
    expect(normalized[1]?.correctIndex).toBe(1);
    expect(normalized[1]?.options[normalized[1]!.correctIndex]).toBe('B');
  });

  test('Q-03: máquina de estados pura impide doble respuesta, doble punto y avance fuera de rango', () => {
    const bank = HISTORIA?.quizBank ?? [];
    const attempt = buildCulturalQuizAttempt({
      sectionSlug: 'historia-del-lsn',
      bank,
      seed: 'reducer-test',
      roundSize: 2,
    });
    expect(attempt.questions).toHaveLength(2);

    let state = culturalQuizReducer(INITIAL_CULTURAL_QUIZ_STATE, {
      type: 'NEXT',
    });
    expect(state).toBe(INITIAL_CULTURAL_QUIZ_STATE);

    state = culturalQuizReducer(state, { type: 'START', attempt });
    expect(state.phase).toBe('active');

    const first = attempt.questions[0]!;
    const correctId = first.correctOptionId;
    state = culturalQuizReducer(state, {
      type: 'SELECT_OPTION',
      optionId: correctId,
    });
    expect(state.isAnswered).toBe(true);
    expect(state.correctCount).toBe(1);
    const afterDuplicate = culturalQuizReducer(state, {
      type: 'SELECT_OPTION',
      optionId: correctId,
    });
    expect(afterDuplicate).toBe(state);
    expect(afterDuplicate.correctCount).toBe(1);

    state = culturalQuizReducer(state, { type: 'NEXT' });
    expect(state.currentIndex).toBe(1);
    expect(state.isAnswered).toBe(false);
    expect(state.selectedOptionId).toBeNull();

    const second = attempt.questions[1]!;
    const wrong = second.options.find((option) => !option.isCorrect);
    expect(wrong).toBeDefined();
    state = culturalQuizReducer(state, {
      type: 'SELECT_OPTION',
      optionId: wrong!.id,
    });
    expect(state.correctCount).toBe(1);
    state = culturalQuizReducer(state, { type: 'NEXT' });
    expect(state.phase).toBe('completed');
    expect(state.lastResult).toEqual({ score: 1, total: 2 });

    const afterCompleted = culturalQuizReducer(state, { type: 'NEXT' });
    expect(afterCompleted).toBe(state);

    const restarted = culturalQuizReducer(state, {
      type: 'START',
      attempt,
    });
    expect(restarted.phase).toBe('active');
    expect(restarted.currentIndex).toBe(0);
    expect(restarted.correctCount).toBe(0);
    expect(restarted.lastResult).toBeNull();
  });

  test('C-03: sanea HTML crudo, imágenes Markdown y entidades sin romper numerales C#', () => {
    const cleaned = cleanEditorialInlineText(
      '<b>Hola</b> <script>alert(1)</script><a href="javascript:alert(1)">mundo</a> ![foto](https://ejemplo.com/a.png) &nbsp;texto &amp; más',
    );
    expect(cleaned).toBe('Hola mundo texto & más');
    expect(cleaned).not.toMatch(/<|>|javascript:|!\[/);

    const blocks = parseArticleBody(
      '## Título <i>seguro</i>\n\nTexto <b>fuerte</b> ![imagen](https://ejemplo.com/x.png)',
    );
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph']);
    expect(blocks[0]?.text).toBe('Título seguro');
    expect(blocks[1]?.text).toBe('Texto fuerte');
    expect(normalizeEditorialText('C# 8 es un lenguaje')).toBe(
      'C# 8 es un lenguaje',
    );
  });

  test('C-02: resuelve artículos dinámicos, valida portada https y añade temas RF-34', () => {
    const article: ArticuloCultural = {
      id: 'art-dinamico',
      slug: 'nuevo-tema-cultural',
      tipo: 'CONVIVENCIA',
      titulo: 'Nuevo tema cultural',
      subtitulo: 'Contenido dinámico desde el catálogo',
      cuerpo_markdown: '## Primera parte\n\nTexto breve para lectura.',
      portada_path: 'https://cdn.ejemplo.com/portada.jpg',
      fuente_referencia: 'Equipo editorial',
      quiz_jsonb: [],
      revisado_en: null,
      orden: 5,
      activo: true,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
    };
    const resolved = resolveDynamicCultureArticle('nuevo-tema-cultural', [
      article,
    ]);
    expect(resolved?.hasFullArticle).toBe(true);
    expect(resolved?.section.slug).toBe('nuevo-tema-cultural');
    expect(resolved?.coverUrl).toBe('https://cdn.ejemplo.com/portada.jpg');
    expect(resolved?.readingMinutes).toBeGreaterThanOrEqual(1);
    expect(resolved?.blocks.length).toBeGreaterThan(0);
    expect(resolveDynamicCultureArticle('inexistente', [article])).toBeNull();

    expect(sanitizeCultureCoverUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeCultureCoverUrl('http://ejemplo.com/a.png')).toBeNull();
    expect(sanitizeCultureCoverUrl('https://ejemplo.com/a.png')).toBe(
      'https://ejemplo.com/a.png',
    );

    const visibleCultureText = JSON.stringify(
      CULTURE_BASE_SECTIONS.map((section) => ({
        title: section.title,
        subtitle: section.subtitle,
        intro: section.intro,
        keyPoints: section.keyPoints,
        quizBank: section.quizBank,
      })),
    );
    expect(visibleCultureText).toContain('Diccionario de LSN de ANSNIC (1997)');
    expect(visibleCultureText).toContain('La seña personal');
    expect(visibleCultureText).toContain(
      'Docente de LSN e intérprete no son lo mismo',
    );
    expect(visibleCultureText).not.toContain('gestos');
  });

  test('Q-02: aísla el progreso por usuario y descarta entradas corruptas', async () => {
    expect(getCulturalQuizProgressStorageKey('user-a')).toBe(
      `${STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS}:user-a`,
    );
    expect(getCulturalQuizProgressStorageKey(null)).toBe(
      STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS,
    );

    const sanitized = sanitizeCulturalQuizProgress({
      valida: {
        score: 2,
        total: 3,
        completedAt: '2026-12-17T10:00:00Z',
      },
      scoreMayor: { score: 4, total: 3, completedAt: '2026-12-17T10:00:00Z' },
      texto: { score: 'abc', total: 3, completedAt: '2026-12-17T10:00:00Z' },
      nan: { score: Number.NaN, total: 3, completedAt: '2026-12-17T10:00:00Z' },
      totalCero: { score: 0, total: 0, completedAt: '2026-12-17T10:00:00Z' },
    });
    expect(sanitized).toEqual({
      valida: {
        score: 2,
        total: 3,
        completedAt: '2026-12-17T10:00:00Z',
      },
    });

    await practiceRepository.saveCulturalQuizResult(
      'historia-del-lsn',
      3,
      3,
      'user-a',
    );
    expect(
      (await practiceRepository.getCulturalQuizProgress('user-a'))[
        'historia-del-lsn'
      ]?.score,
    ).toBe(3);
    expect(
      await practiceRepository.getCulturalQuizProgress('user-b'),
    ).toEqual({});
    expect(await AsyncStorage.getItem(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS)).toBeNull();

    // El store resuelve el aislamiento por usuario de la sesión autenticada
    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'user-a',
        alias: 'Cuenta A',
        email: 'a@ejemplo.com',
      },
      hydrated: true,
    });
    await usePracticeStore.getState().hydratePractice(true);
    expect(
      usePracticeStore.getState().culturalQuizProgress['historia-del-lsn']
        ?.score,
    ).toBe(3);
    await usePracticeStore.getState().saveCulturalQuiz('leyes', 1, 3);
    expect(
      (await practiceRepository.getCulturalQuizProgress('user-a'))['leyes']
        ?.score,
    ).toBe(1);
    useSessionStore.setState({ session: null, hydrated: true });
  });
});

describe('Guardado exclusivo en @cultural_quiz_progress', () => {
  test('guarda el resultado por apartado sin tocar intentos_sena ni la racha de práctica', async () => {
    const beforeStats = usePracticeStore.getState().stats;
    const beforeSummary = usePracticeStore.getState().summary;

    await practiceRepository.saveCulturalQuizResult('historia-del-lsn', 2, 3);
    await usePracticeStore
      .getState()
      .saveCulturalQuiz('decalogo-de-convivencia', 3, 3);

    expect(usePracticeStore.getState().culturalQuizProgress['historia-del-lsn']).toMatchObject({
      score: 2,
      total: 3,
    });
    expect(
      usePracticeStore.getState().culturalQuizProgress['decalogo-de-convivencia'],
    ).toMatchObject({ score: 3, total: 3 });

    const raw = await AsyncStorage.getItem(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}') as Record<string, { score: number; total: number; completedAt: string }>;
    expect(parsed['historia-del-lsn']?.score).toBe(2);
    expect(parsed['decalogo-de-convivencia']?.score).toBe(3);
    expect(parsed['decalogo-de-convivencia']?.total).toBe(3);
    expect(typeof parsed['decalogo-de-convivencia']?.completedAt).toBe('string');

    // No se crea ni modifica nada de práctica, intentos ni racha
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRACTICE_STATS)).toBeNull();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_SYNC_QUEUE)).toBeNull();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.FAILED_SIGNS_QUEUE)).toBeNull();
    expect(usePracticeStore.getState().stats).toEqual(beforeStats);
    expect(usePracticeStore.getState().summary).toEqual(beforeSummary);
    expect(usePracticeStore.getState().stats.rachaActual).toBe(0);
    expect(usePracticeStore.getState().stats.practiceDates).toEqual([]);
    expect(usePracticeStore.getState().stats.signStats).toEqual({});
  });

  test('tolera almacenamiento corrupto, ausente o con formato inesperado', async () => {
    expect(await practiceRepository.getCulturalQuizProgress()).toEqual({});

    await AsyncStorage.setItem(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS, '{corrupto');
    expect(await practiceRepository.getCulturalQuizProgress()).toEqual({});

    const saved = await practiceRepository.saveCulturalQuizResult('leyes', 1, 3);
    expect(saved['leyes']?.score).toBe(1);
    expect(saved['leyes']?.total).toBe(3);

    await AsyncStorage.setItem(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS, '[]');
    expect(await practiceRepository.getCulturalQuizProgress()).toEqual({});
  });
});

describe('Cultura Fase 4 — datos visuales y simulador OMS 2021', () => {
  test('getWhoHearingRange clasifica correctamente los umbrales OMS 2021', () => {
    expect(getWhoHearingRange(0).label).toBe('Audición normal');
    expect(getWhoHearingRange(42).label).toBe('Hipoacusia moderada');
    expect(getWhoHearingRange(85).label).toBe('Sordera profunda');
    expect(getWhoHearingRange(106).label).toBe('Sordera completa / total');
    expect(getWhoHearingRange(-5).label).toBe('Audición normal');
    expect(getWhoHearingRange(200).label).toBe('Sordera completa / total');
  });

  test('ANSNIC_TOP4_BARS refleja la auditoría primaria de 84 / 184 páginas (45.65 %)', () => {
    const sumPages = ANSNIC_TOP4_BARS.reduce((sum, item) => sum + item.pages, 0);
    expect(sumPages).toBe(84);
    expect(((sumPages / 184) * 100).toFixed(2)).toBe('45.65');
  });
});
