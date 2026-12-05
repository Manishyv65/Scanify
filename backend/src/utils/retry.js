const RETRYABLE_CODES = new Set([
  "aborted",
  "cancelled",
  "deadline-exceeded",
  "internal",
  "resource-exhausted",
  "unavailable",
  "unknown",
]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withRetry(operation, options = {}) {
  const {
    retries = 3,
    baseDelayMs = 120,
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const code = String(error?.code ?? "");
      const retryable = RETRYABLE_CODES.has(code);
      if (!retryable || attempt === retries) {
        throw lastError;
      }
      const jitter = Math.floor(Math.random() * 60);
      await wait(baseDelayMs * (2 ** attempt) + jitter);
    }
  }

  throw lastError;
}
