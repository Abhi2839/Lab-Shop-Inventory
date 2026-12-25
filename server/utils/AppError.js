/**
 * Operational application error with HTTP status code and machine-readable error code.
 */
class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }

  static badRequest(message, details = null, code = 'VALIDATION_ERROR') {
    return new AppError(400, message, code, details);
  }

  static notFound(message = 'Resource not found', code = 'NOT_FOUND') {
    return new AppError(404, message, code);
  }

  static conflict(message, code = 'CONFLICT', details = null) {
    return new AppError(409, message, code, details);
  }
}

module.exports = AppError;
