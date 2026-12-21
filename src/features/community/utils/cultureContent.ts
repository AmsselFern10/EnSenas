import type { ArticuloCultural } from '@/data/supabase/types';
import { CULTURE_BASE_SECTIONS } from '../constants/cultureSections';
import type {
  CulturalQuizQuestion,
  CultureArticleBlock,
  CultureSectionDefinition,
} from '../types';
import { mergeQuizBank } from './culturalQuiz';

export interface ResolvedCultureSection {
  section: CultureSectionDefinition;
  article: ArticuloCultural | null;
  hasFullArticle: boolean;
  displayTitle: string;
  displaySubtitle: string;
  blocks: readonly CultureArticleBlock[];
  keyPoints: CultureSectionDefinition['keyPoints'];
  quizBank: readonly CulturalQuizQuestion[];
  notice: string | null;
  sourceReference: string | null;
  coverUrl: string | null;
  readingMinutes: number;
}

export function sanitizeCultureCoverUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\s\u0000-\u001F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      !parsed.hostname ||
      !parsed.hostname.includes('.')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const parsed = Number.parseInt(code, 10);
      return Number.isFinite(parsed) && parsed > 0 && parsed <= 0x10ffff
        ? String.fromCodePoint(parsed)
        : '';
    });
}

/**
 * Convierte secuencias escapadas literales (`\n`, `\\n`, `\r\n`, `\t`) en
 * saltos de línea reales y separa encabezados `##` que aparezcan dentro de un
 * párrafo para que nunca se muestren caracteres de marcado crudos.
 */
export function normalizeEditorialText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let pass = 0; pass < 3; pass += 1) {
    text = text
      .replace(/\\+r\\+n/g, '\n')
      .replace(/\\+n/g, '\n')
      .replace(/\\+r/g, '\n')
      .replace(/\\+t/g, ' ');
  }

  text = text.replace(/[ \t]+(#{1,6})\s+/g, '\n$1 ');
  return text;
}

/**
 * Limpia marcas editoriales sencillas (encabezados `#`, asteriscos, guiones
 * bajos, backticks, enlaces markdown), bloquea HTML crudo y elimina imágenes
 * markdown dejando texto legible para pantalla.
 */
export function cleanEditorialInlineText(raw: unknown): string {
  const normalized = normalizeEditorialText(raw);
  if (!normalized) return '';

  return decodeBasicHtmlEntities(
    normalized
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\\([\\`*_{}\[\]()#+\-.!])/g, '$1')
      .replace(/^>\s?/gm, '')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/[*_`#]/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function stripInlineMarkdown(raw: string): string {
  return cleanEditorialInlineText(raw);
}

/**
 * Convierte el cuerpo markdown sencillo (incluyendo secuencias escapadas) en
 * bloques legibles: encabezados, párrafos y listas, sin librerías externas.
 */
export function parseArticleBody(markdown: unknown): CultureArticleBlock[] {
  const source = normalizeEditorialText(markdown).trim();
  if (!source) return [];

  const blocks: CultureArticleBlock[] = [];
  let paragraphLines: string[] = [];
  let bulletItems: string[] = [];

  const pushBlock = (block: Omit<CultureArticleBlock, 'id'>) => {
    blocks.push({ ...block, id: `bloque-${blocks.length + 1}` });
  };

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const text = stripInlineMarkdown(paragraphLines.join(' '));
    paragraphLines = [];
    if (text) pushBlock({ kind: 'paragraph', text });
  };

  const flushBullets = () => {
    if (bulletItems.length === 0) return;
    const items = bulletItems.slice();
    bulletItems = [];
    pushBlock({ kind: 'bullets', items });
  };

  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushBullets();
      continue;
    }

    // Descarta reglas horizontales markdown sueltas (---, ***, ___)
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      flushParagraph();
      flushBullets();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,6}\s*(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushBullets();
      const heading = stripInlineMarkdown(headingMatch[1]);
      if (heading) pushBlock({ kind: 'heading', text: heading });
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*+]|•)\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      const item = stripInlineMarkdown(bulletMatch[1]);
      if (item) bulletItems.push(item);
      continue;
    }

    const numberedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numberedMatch) {
      flushParagraph();
      const item = stripInlineMarkdown(numberedMatch[1]);
      if (item) bulletItems.push(item);
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s?(.+)$/);
    if (quoteMatch) {
      flushBullets();
      paragraphLines.push(quoteMatch[1]);
      continue;
    }

    flushBullets();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushBullets();
  return blocks;
}

function findMatchingCatalogArticle(
  section: CultureSectionDefinition,
  articles: readonly ArticuloCultural[],
): ArticuloCultural | null {
  const list = (Array.isArray(articles) ? articles : []).filter(
    (article) => article && article.activo !== false,
  );
  if (list.length === 0) return null;

  const normalizedSlugs = new Set(
    section.catalogSlugs.map((slug) => slug.trim().toLowerCase()),
  );
  for (const article of list) {
    if (
      typeof article.slug === 'string' &&
      normalizedSlugs.has(article.slug.trim().toLowerCase())
    ) {
      return article;
    }
  }

  for (const article of list) {
    if (
      typeof article.tipo === 'string' &&
      (section.catalogTipos.includes(article.tipo) || article.tipo === section.tipo)
    ) {
      return article;
    }
  }

  return null;
}

/**
 * Resuelve un apartado base combinando el artículo del catálogo local (si existe)
 * con el contenido base curado. Nunca devuelve un apartado vacío.
 */
export function resolveCultureSectionContent(
  section: CultureSectionDefinition,
  articles: readonly ArticuloCultural[],
): ResolvedCultureSection {
  const article = findMatchingCatalogArticle(section, articles);
  const body =
    article && typeof article.cuerpo_markdown === 'string'
      ? article.cuerpo_markdown
      : '';
  const blocks = parseArticleBody(body);
  const hasFullArticle = Boolean(article && blocks.length > 0);
  const quizBank = mergeQuizBank(
    section.quizBank,
    article?.quiz_jsonb ?? null,
    `${section.slug}-catalogo`,
  );

  const cleanedArticleTitle = cleanEditorialInlineText(article?.titulo);
  const cleanedArticleSubtitle = cleanEditorialInlineText(article?.subtitulo);
  const cleanedSectionTitle =
    cleanEditorialInlineText(section.title) || section.title;
  const cleanedSectionSubtitle =
    cleanEditorialInlineText(section.subtitle) || section.subtitle;

  const displayTitle =
    hasFullArticle && cleanedArticleTitle
      ? cleanedArticleTitle
      : cleanedSectionTitle;
  const displaySubtitle =
    hasFullArticle && cleanedArticleSubtitle
      ? cleanedArticleSubtitle
      : cleanedSectionSubtitle;

  const cleanedSource = hasFullArticle
    ? cleanEditorialInlineText(article?.fuente_referencia)
    : '';
  const sourceReference = cleanedSource.length > 0 ? cleanedSource : null;
  const coverUrl = hasFullArticle
    ? sanitizeCultureCoverUrl(article?.portada_path)
    : null;
  const wordCount = blocks.reduce((total, block) => {
    if (block.kind === 'bullets') {
      return (
        total +
        (block.items ?? []).reduce(
          (sum, item) => sum + item.trim().split(/\s+/).filter(Boolean).length,
          0,
        )
      );
    }
    return total + (block.text ?? '').trim().split(/\s+/).filter(Boolean).length;
  }, 0);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 190));

  return {
    section,
    article,
    hasFullArticle,
    displayTitle,
    displaySubtitle,
    blocks,
    keyPoints: section.keyPoints,
    quizBank,
    notice: hasFullArticle ? null : section.baseNote,
    sourceReference,
    coverUrl,
    readingMinutes,
  };
}

function isCultureArticleType(
  value: unknown,
): value is CultureSectionDefinition['tipo'] {
  return (
    value === 'HISTORIA' ||
    value === 'MARCO_LEGAL' ||
    value === 'MITOS_REALIDADES' ||
    value === 'CONVIVENCIA'
  );
}

export function resolveDynamicCultureArticle(
  slug: string,
  articles: readonly ArticuloCultural[],
): ResolvedCultureSection | null {
  const cleanSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!cleanSlug) return null;
  const list = Array.isArray(articles) ? articles : [];
  const article = list.find(
    (item) =>
      item &&
      item.activo !== false &&
      typeof item.slug === 'string' &&
      item.slug.trim().toLowerCase() === cleanSlug,
  );
  if (!article) return null;

  const tipo = isCultureArticleType(article.tipo) ? article.tipo : 'HISTORIA';
  const title = cleanEditorialInlineText(article.titulo) || 'Cultura';
  const subtitle = cleanEditorialInlineText(article.subtitulo);
  const iconKey: CultureSectionDefinition['iconKey'] =
    tipo === 'MARCO_LEGAL'
      ? 'laws'
      : tipo === 'CONVIVENCIA'
        ? 'community'
        : tipo === 'MITOS_REALIDADES'
          ? 'myths'
          : 'history';
  const dynamicSection: CultureSectionDefinition = {
    slug: article.slug,
    tipo,
    title,
    subtitle,
    intro: subtitle,
    catalogSlugs: [article.slug],
    catalogTipos: [tipo],
    keyPoints: [],
    quizBank: [],
    baseNote: '',
    iconKey,
  };
  return resolveCultureSectionContent(dynamicSection, list);
}

export function resolveAllCultureSections(
  articles: readonly ArticuloCultural[],
): ResolvedCultureSection[] {
  return CULTURE_BASE_SECTIONS.map((section) =>
    resolveCultureSectionContent(section, articles),
  );
}
