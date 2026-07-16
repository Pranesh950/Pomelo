/**
 * Retry a function with exponential backoff.
 * Delegates to withRetryOptions for consistent behavior.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  baseDelayMs: number = 1000,
  onRetry?: (attempt: number, error: Error) => void
): Promise<T> {
  return withRetryOptions(fn, { maxAttempts, baseDelayMs, onRetry });
}

/**
 * Retry options for withRetryOptions.
 */
export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, error: Error) => void;
  /** Don't retry on errors matching these patterns (case-insensitive substring match) */
  noRetryOn?: string[];
}

/**
 * Retry with structured options.
 */
export async function withRetryOptions<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelayMs = 1000,
    onRetry,
    noRetryOn = [],
  } = options;

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));

      const message = lastError.message.toLowerCase();
      const shouldNotRetry = noRetryOn.some((pattern) =>
        message.includes(pattern.toLowerCase())
      );

      if (shouldNotRetry || attempt >= maxAttempts) {
        throw lastError;
      }

      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      const jitter = delay * 0.25 * (Math.random() * 2 - 1);
      const waitMs = Math.round(delay + jitter);

      if (onRetry) {
        onRetry(attempt + 1, lastError);
      }

      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  throw lastError!;
}
