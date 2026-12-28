export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sanitizeErrorMessage(message: string): string {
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
    /[a-z]:\\/i,
    /\/usr\//i,
    /node_modules/i,
  ];

  if (!message || message.length > 250 || sensitivePatterns.some((p) => p.test(message))) {
    return "An unexpected error occurred. Please try again.";
  }

  return message;
}
