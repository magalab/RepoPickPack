export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  fetcher?: typeof fetch;
  wait?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
}

function defaultWait(
  milliseconds: number,
  signal?: AbortSignal,
): Promise<void> {
  const abortError = (): Error =>
    signal?.reason instanceof Error
      ? signal.reason
      : new DOMException("Aborted", "AbortError");
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(abortError());
      },
      { once: true },
    );
  });
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: RetryOptions = {},
): Promise<Response> {
  const attempts = options.attempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const fetcher = options.fetcher ?? fetch;
  const wait = options.wait ?? defaultWait;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetcher(input, init);
      if (!retryableStatus(response.status) || attempt === attempts - 1) {
        return response;
      }
      await response.body?.cancel();
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfter =
        retryAfterHeader === null ? Number.NaN : Number(retryAfterHeader);
      const delay =
        Number.isFinite(retryAfter) && retryAfter >= 0
          ? Math.min(retryAfter * 1000, 30_000)
          : baseDelayMs * 2 ** attempt;
      await wait(delay, init.signal ?? undefined);
    } catch (error) {
      if (init.signal?.aborted) throw error;
      lastError = error;
      if (attempt === attempts - 1) throw error;
      await wait(baseDelayMs * 2 ** attempt, init.signal ?? undefined);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Request failed");
}
