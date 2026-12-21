export const DEFAULT_QUERY_TIMEOUT_MS = 10_000;

export class QueryTimeoutError extends Error {
  constructor(message: string = 'La consulta tardó demasiado. Intenta de nuevo.') {
    super(message);
    this.name = 'QueryTimeoutError';
  }
}

/**
 * Envuelve una promesa o Thenable de Supabase con un límite de tiempo seguro,
 * garantizando limpiar siempre el temporizador para evitar fugas de memoria.
 */
export async function withQueryTimeout<T>(
  operation: PromiseLike<T>,
  timeoutMs: number = DEFAULT_QUERY_TIMEOUT_MS,
  message?: string,
): Promise<T> {
  const safeTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.trunc(timeoutMs)
      : DEFAULT_QUERY_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new QueryTimeoutError(message));
      }, safeTimeout);
    });

    return await Promise.race([Promise.resolve(operation), timeoutPromise]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}
