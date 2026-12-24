import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  analyzeTutorQuery,
  callGoogleAiWithFallback,
  type CatalogArticleRow,
  type CatalogDirectoryRow,
  type CatalogFaqRow,
  type CatalogResourceRow,
  type CatalogSenaRow,
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_PRIMARY_MODEL,
  evaluateQueryPolicy,
  InMemoryRateLimiter,
  MAX_BODY_BYTES,
  searchVerifiedCatalog,
  type TutorErrorPayload,
  type TutorSuccessPayload,
  validateTutorRequestPayload,
  type VerifiedCatalogSnapshot,
} from './core.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const rateLimiter = new InMemoryRateLimiter();

function jsonResponse(
  body: TutorSuccessPayload | TutorErrorPayload,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

async function readBodyWithLimit(
  req: Request,
  maxBytes: number,
): Promise<{ exceeded: boolean; bytesLength: number; text: string }> {
  const reader = req.body?.getReader();
  if (!reader) {
    return { exceeded: false, bytesLength: 0, text: '' };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignora error al cancelar lectura excedida
        }
        return { exceeded: true, bytesLength: total, text: '' };
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  return { exceeded: false, bytesLength: total, text };
}

async function fetchCatalogCandidates(
  userClient: ReturnType<typeof createClient>,
  query: string,
  tokens: string[],
): Promise<{ ok: true; snapshot: VerifiedCatalogSnapshot } | { ok: false }> {
  // Fase B: 1 solo roundtrip usando RPC SECURITY INVOKER + índices GIN pg_trgm (respeta RLS)
  if (tokens.length > 0 || query.trim().length > 0) {
    const rpcRes = await userClient.rpc('buscar_contexto_tutor', {
      p_query: query,
      p_tokens: tokens.slice(0, 12),
    });

    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const payload = rpcRes.data as {
        senas?: unknown;
        articulos?: unknown;
        directorio?: unknown;
        faq?: unknown;
        recursos?: unknown;
      };
      return {
        ok: true,
        snapshot: {
          senas: Array.isArray(payload.senas) ? (payload.senas as CatalogSenaRow[]) : [],
          articulos: Array.isArray(payload.articulos)
            ? (payload.articulos as CatalogArticleRow[])
            : [],
          directorio: Array.isArray(payload.directorio)
            ? (payload.directorio as CatalogDirectoryRow[])
            : [],
          faq: Array.isArray(payload.faq) ? (payload.faq as CatalogFaqRow[]) : [],
          recursos: Array.isArray(payload.recursos)
            ? (payload.recursos as CatalogResourceRow[])
            : [],
        },
      };
    }
  }

  // Respaldo seguro si la RPC no estuviera disponible temporalmente.
  // Para articulos_culturales usamos service_role (solo lectura, columnas mínimas)
  // filtrando únicamente activo = true para mantener paridad con buscar_contexto_tutor
  // y poder consultar artículos marcados como «Solo Tutor LSN» (visible_en_app = false).
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const articlesClient =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : userClient;

  const [senasRes, artRes, dirRes, faqRes, recRes] = await Promise.all([
    userClient
      .from('senas')
      .select(
        'id, glosa, nombre_comun, tipo, definicion, contexto_uso, advertencia, configuracion_mano, punto_articulacion, orientacion_palma, movimiento_trazo, soporta_camara',
      )
      .eq('activo', true)
      .limit(80),
    articlesClient
      .from('articulos_culturales')
      .select('id, slug, tipo, titulo, subtitulo, cuerpo_markdown')
      .eq('activo', true)
      .limit(20),
    userClient
      .from('directorio_apoyo')
      .select('id, nombre, tipo, departamento, municipio, direccion, telefono')
      .eq('activo', true)
      .limit(30),
    userClient
      .from('preguntas_frecuentes')
      .select(
        'id, tema, pregunta, respuesta, sena_id, articulo_id, institucion_id, recurso_id',
      )
      .eq('activo', true)
      .limit(40),
    userClient
      .from('recursos')
      .select('id, slug, titulo, descripcion, tipo_recurso')
      .eq('activo', true)
      .limit(20),
  ]);

  if (
    senasRes.error ||
    artRes.error ||
    dirRes.error ||
    faqRes.error ||
    recRes.error
  ) {
    return { ok: false };
  }

  return {
    ok: true,
    snapshot: {
      senas: (senasRes.data ?? []) as CatalogSenaRow[],
      articulos: (artRes.data ?? []) as CatalogArticleRow[],
      directorio: (dirRes.data ?? []) as CatalogDirectoryRow[],
      faq: (faqRes.data ?? []) as CatalogFaqRow[],
      recursos: (recRes.data ?? []) as CatalogResourceRow[],
    },
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      {
        error: 'Método no permitido. Usa POST para consultar al Tutor LSN.',
        code: 'METHOD_NOT_ALLOWED',
      },
      405,
    );
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ') || authHeader.slice(7).trim().length === 0) {
    return jsonResponse(
      {
        error: 'Inicia sesión con tu cuenta para usar el Tutor LSN.',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      {
        error: 'El Tutor LSN no está disponible en este momento.',
        code: 'SERVICE_UNAVAILABLE',
      },
      503,
    );
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const token = authHeader.slice(7).trim();
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user || user.is_anonymous === true) {
    return jsonResponse(
      {
        error: 'Inicia sesión con tu cuenta para usar el Tutor LSN.',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  const contentType = (req.headers.get('Content-Type') ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return jsonResponse(
      {
        error: 'Envía tu pregunta en formato JSON.',
        code: 'BAD_REQUEST',
      },
      400,
    );
  }

  const contentLengthHeader = req.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return jsonResponse(
        {
          error: 'Tu mensaje es demasiado grande. Intenta con una pregunta más corta.',
          code: 'PAYLOAD_TOO_LARGE',
        },
        413,
      );
    }
  }

  const bodyRead = await readBodyWithLimit(req, MAX_BODY_BYTES);
  if (bodyRead.exceeded) {
    return jsonResponse(
      {
        error: 'Tu mensaje es demasiado grande. Intenta con una pregunta más corta.',
        code: 'PAYLOAD_TOO_LARGE',
      },
      413,
    );
  }

  const validated = validateTutorRequestPayload(bodyRead.bytesLength, bodyRead.text);
  if (!validated.ok) {
    return jsonResponse(validated.payload, validated.status);
  }

  const rateResult = rateLimiter.check(user.id);
  if (!rateResult.allowed) {
    return jsonResponse(
      {
        error:
          'Alcanzaste el límite de consultas por minuto. Espera unos segundos o revisa Preguntas frecuentes.',
        code: 'RATE_LIMITED',
      },
      429,
      { 'Retry-After': String(rateResult.retryAfterSeconds) },
    );
  }

  // 1. Análisis e intención ANTES de consultar PostgreSQL o LLM
  const analysis = analyzeTutorQuery(validated.question, validated.history);

  if (analysis.isPureGreeting || analysis.isPureMetaHelp) {
    const emptyContext = {
      senas: [],
      articulos: [],
      directorio: [],
      faq: [],
      recursos: [],
      totalMatches: 0,
    };
    const direct = evaluateQueryPolicy(analysis, emptyContext, validated.history);
    if (direct.kind === 'direct_reply') {
      return jsonResponse(
        {
          answer: direct.answer,
          cards: [],
          meta: {
            grounded: false,
            provider: 'none',
            usedFallback: false,
            usedJsonSchema: false,
            origen: direct.origen,
            intent: analysis.intent,
          },
        },
        200,
      );
    }
  }

  // 2. Fase B: pre-filtrado servidor en PostgreSQL (1 roundtrip, respeta RLS)
  const catalogRes = await fetchCatalogCandidates(
    userClient,
    analysis.combinedSearchQuery,
    analysis.searchTokens,
  );
  if (!catalogRes.ok) {
    return jsonResponse(
      {
        error:
          'No pudimos consultar el catálogo en este momento. Intenta de nuevo en unos segundos.',
        code: 'SERVICE_UNAVAILABLE',
      },
      503,
    );
  }

  // 3. Scoring difuso + umbral mínimo en memoria
  const context = searchVerifiedCatalog(
    analysis.combinedSearchQuery,
    catalogRes.snapshot,
    analysis.searchTokens,
  );

  // 4. Política híbrida en 3 niveles y 6 líneas rojas
  const policy = evaluateQueryPolicy(analysis, context, validated.history);
  if (policy.kind === 'direct_reply') {
    return jsonResponse(
      {
        answer: policy.answer,
        cards: [],
        meta: {
          grounded: false,
          provider: 'none',
          usedFallback: false,
          usedJsonSchema: false,
          origen: policy.origen,
          intent: analysis.intent,
        },
      },
      200,
    );
  }

  const apiKey = (Deno.env.get('LLM_API_KEY') ?? '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'El Tutor LSN no está disponible en este momento. Revisa Preguntas frecuentes o Recursos.',
        code: 'SERVICE_UNAVAILABLE',
      },
      503,
    );
  }

  const primaryModel =
    (Deno.env.get('LLM_MODEL') ?? DEFAULT_PRIMARY_MODEL).trim() ||
    DEFAULT_PRIMARY_MODEL;
  const fallbackModel =
    (Deno.env.get('LLM_FALLBACK_MODEL') ?? DEFAULT_FALLBACK_MODEL).trim() ||
    DEFAULT_FALLBACK_MODEL;

  const llmResult = await callGoogleAiWithFallback({
    question: validated.question,
    context,
    apiKey,
    primaryModel,
    fallbackModel,
    intent: analysis.intent,
    history: validated.history,
    mode: policy.kind === 'llm_catalog' ? 'catalog' : 'general',
    allowCards: policy.allowCards,
    origen: policy.origen,
    strictNote: policy.strictNote,
    fetchImpl: (url, init) => fetch(url, init),
  });

  if (!llmResult.ok) {
    return jsonResponse(llmResult.payload, llmResult.status);
  }

  return jsonResponse(llmResult.payload, 200);
});
