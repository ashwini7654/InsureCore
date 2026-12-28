/**
 * Sanitizes errors before displaying them in the UI so stack traces,
 * internal paths, or sensitive tokens are never exposed to end users.
 */
export function formatSafeError(error: unknown, fallback = "Unable to complete your request. Please try again."): string {
  if (!error) return fallback;

  if (typeof error === "string") {
    return isSafeUserMessage(error) ? error : fallback;
  }

  if (error instanceof Error) {
    return isSafeUserMessage(error.message) ? error.message : fallback;
  }

  return fallback;
}

function isSafeUserMessage(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 220) return false;

  const sensitivePatterns = [
    /at\s+\S+\s+\(/i,
    /stack/i,
    /sql/i,
    /postgres/i,
    /redis/i,
    /jwt_/i,
    /secret\s*[:=]/i,
    /password\s*[:=]/i,
    /bearer\s+[a-z0-9\-_.]+/i,
    /e:\\/i,
    /\/usr\//i,
    /node_modules/i,
  ];

  return !sensitivePatterns.some((pattern) => pattern.test(trimmed));
}
