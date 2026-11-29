/**
 * Application error carrying an HTTP status code and a stable machine-readable
 * error code. The error handler converts these into a consistent JSON shape.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly expose: boolean;

  constructor(
    statusCode: number,
    message: string,
    options: { code?: string; details?: unknown; expose?: boolean } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = options.code ?? defaultCode(statusCode);
    this.details = options.details;
    this.expose = options.expose ?? true;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError(400, message, { code: 'BAD_REQUEST', details });
  }

  static unauthorized(message = 'Authentication required'): AppError {
    return new AppError(401, message, { code: 'UNAUTHORIZED' });
  }

  static forbidden(message = 'You do not have permission to perform this action'): AppError {
    return new AppError(403, message, { code: 'FORBIDDEN' });
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(404, message, { code: 'NOT_FOUND' });
  }

  static conflict(message: string, details?: unknown): AppError {
    return new AppError(409, message, { code: 'CONFLICT', details });
  }

  static unprocessable(message: string, details?: unknown): AppError {
    return new AppError(422, message, { code: 'UNPROCESSABLE_ENTITY', details });
  }

  static internal(message = 'Internal server error'): AppError {
    return new AppError(500, message, { code: 'INTERNAL_ERROR', expose: false });
  }
}

function defaultCode(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'UNPROCESSABLE_ENTITY';
    case 429:
      return 'TOO_MANY_REQUESTS';
    default:
      return 'INTERNAL_ERROR';
  }
}
