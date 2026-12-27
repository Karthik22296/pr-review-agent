export interface ProviderFailure extends Error {
  status?: number;
  code?: string;
  cause?: unknown;
}

const unavailableStatuses = new Set([408, 425, 429, 500, 502, 503, 504, 529]);

/**
 * Classify only explicit provider/network outage signals. Bare numbers in a
 * parser or validation error must never turn a failed workflow into "pending".
 */
export function isProviderUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const failure = error as ProviderFailure;
  const cause = failure.cause && typeof failure.cause === "object"
    ? failure.cause as { message?: string; code?: string; name?: string }
    : undefined;

  const status = typeof failure.status === "number" ? failure.status : undefined;
  if (status !== undefined && unavailableStatuses.has(status)) return true;

  if (failure.name === "AbortError" || failure.name === "TimeoutError" ||
      cause?.name === "AbortError" || cause?.name === "TimeoutError") return true;

  const detail = [failure.message ?? "", failure.code ?? "", cause?.message ?? "", cause?.code ?? ""].join(" ");
  const hasHttpStatus = /\bHTTP(?:\s+status)?\s*[:=]?\s*(408|425|429|500|502|503|504|529)\b/i.test(detail);
  const hasDescribedStatus = /\b(408|425|429|500|502|503|504|529)\s+(?:too many requests|internal server error|bad gateway|service unavailable|gateway timeout|network authentication required)\b/i.test(detail);
  if (hasHttpStatus || hasDescribedStatus) return true;

  // Some model APIs return 404 for retired model IDs even when model discovery
  // still lists them. Treat explicit model availability failures as provider
  // unavailability, but do not classify unrelated 404 responses this way.
  if (/\bmodel\b[\s\S]{0,200}\b(?:not found|not available|no longer available|unavailable|deprecated|has been removed|is not supported)\b/i.test(detail)) {
    return true;
  }

  return /timed?\s*out|timeout|fetch failed|network error|temporarily unavailable|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|ETIMEDOUT|socket hang up/i.test(detail);
}
