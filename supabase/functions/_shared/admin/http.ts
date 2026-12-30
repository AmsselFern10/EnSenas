import { ZodError, type ZodTypeAny, type z } from 'npm:zod@3';

/**
 * Utilidades HTTP/CORS/errores normalizados para Edge Functions admin.
 * CORS acepta únicamente el origen exacto configurado en ADMIN_APP_ORIGIN.
 */

export class AdminHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AdminHttpError';
    this.status = status;
    this.code = code;
  }
}

export interface AdminApiSuccessBody<T> {
  ok: true;
  data: T;
}

export interface AdminApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Origen de desarrollo permitido mientras `ADMIN_APP_ORIGIN` no esté
 * configurado como secreto del proyecto. En producción DEBE definirse
 * `ADMIN_APP_ORIGIN` con el dominio HTTPS exacto del panel.
 */
const DEV_FALLBACK_ORIGIN = 'http://localhost:5173';

export function getConfiguredOrigin(): string | null {
  const raw = (Deno.env.get('ADMIN_APP_ORIGIN') ?? '').trim();
  const candidate = raw || DEV_FALLBACK_ORIGIN;
  try {
    // Exigimos un origen puro (sin ruta, query ni barra final).
    const parsed = new URL(candidate);
    if (parsed.pathname !== '/' || parsed.search || parsed.hash) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Devuelve el origen permitido si coincide EXACTAMENTE con el configurado.
 * Fail-closed: configuración ausente o diferente => null.
 */
export function resolveAllowedOrigin(req: Request): string | null {
  const configured = getConfiguredOrigin();
  if (!configured) return null;
  const rawOrigin = req.headers.get('Origin');
  if (!rawOrigin) return null;
  const origin = rawOrigin.trim();
  if (!origin) return null;
  return origin === configured ? origin : null;
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

export function handlePreflight(req: Request): Response | null {
  if (req.method !== 'OPTIONS') return null;
  const origin = resolveAllowedOrigin(req);
  if (!origin) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export function jsonOk<T>(
  data: T,
  origin: string,
  status = 200,
): Response {
  const body: AdminApiSuccessBody<T> = { ok: true, data };
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...corsHeaders(origin) },
  });
}

export function toErrorResponse(error: unknown, origin: string | null): Response {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Ocurrió un error interno. Inténtalo de nuevo más tarde.';

  if (error instanceof AdminHttpError) {
    status = error.status;
    code = error.code;
    message = error.message;
  } else if (error instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Los datos enviados no son válidos.';
  } else {
    console.error('[admin-api] unexpected error:', error);
  }

  const body: AdminApiErrorBody = { ok: false, error: { code, message } };
  const headers: Record<string, string> = { ...BASE_HEADERS };
  if (origin) Object.assign(headers, corsHeaders(origin));

  return new Response(JSON.stringify(body), { status, headers });
}

export async function parseJsonBody<S extends ZodTypeAny>(
  req: Request,
  schema: S,
  maxBytes = 64 * 1024,
): Promise<z.infer<S>> {
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new AdminHttpError(
      413,
      'PAYLOAD_TOO_LARGE',
      'El cuerpo de la solicitud es demasiado grande.',
    );
  }
  if (!text.trim()) {
    throw new AdminHttpError(
      400,
      'INVALID_JSON',
      'El cuerpo de la solicitud es obligatorio.',
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AdminHttpError(
      400,
      'INVALID_JSON',
      'El cuerpo de la solicitud no es un JSON válido.',
    );
  }
  return schema.parse(parsed);
}
