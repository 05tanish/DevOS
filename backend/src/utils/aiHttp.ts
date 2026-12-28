export interface AiFetchOptions {
  provider: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export class AiHttpError extends Error {
  status?: number;
  retryable: boolean;

  constructor(message: string, retryable: boolean, status?: number) {
    super(message);
    this.name = 'AiHttpError';
    this.retryable = retryable;
    this.status = status;
  }
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

/**
 * Performs an external AI HTTP request with explicit AbortController timeout,
 * bounded retries for transient 408/429/5xx/network errors only, and safe non-PII logging.
 */
export async function fetchAiWithResilience(
  url: string,
  init: RequestInit,
  options: AiFetchOptions
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRetries = options.maxRetries ?? 1;
  const baseDelayMs = options.retryDelayMs ?? 350;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (response.ok) {
        return response;
      }

      const retryable = isRetryableHttpStatus(response.status);
      const err = new AiHttpError(
        `${options.provider} returned HTTP ${response.status}`,
        retryable,
        response.status
      );

      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      lastError = err;
    } catch (err: any) {
      if (err instanceof AiHttpError) {
        if (!err.retryable || attempt >= maxRetries) throw err;
        lastError = err;
      } else {
        const isAbort = err?.name === 'AbortError';
        const wrapped = new AiHttpError(
          isAbort
            ? `${options.provider} request timed out after ${timeoutMs}ms`
            : `${options.provider} network request failed`,
          true
        );
        if (attempt >= maxRetries) throw wrapped;
        lastError = wrapped;
      }
    } finally {
      clearTimeout(timer);
    }

    const jitter = Math.floor(Math.random() * 120);
    await new Promise((r) => setTimeout(r, baseDelayMs * (attempt + 1) + jitter));
  }

  throw lastError || new AiHttpError(`${options.provider} request failed`, false);
}
