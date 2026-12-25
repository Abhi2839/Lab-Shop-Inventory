const AppError = require('../utils/AppError');

/**
 * Wrap async Express route handlers so rejected promises reach centralized error middleware.
 */
function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Forward unknown routes to the centralized error handler as 404 errors.
 */
function notFoundHandler(req, res, next) {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Centralized JSON error middleware handling operational, Mongoose, and unexpected errors.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  // MongoDB duplicate key error (e.g., unique SKU constraint)
  if (err && err.code === 11000) {
    const key = Object.keys(err.keyValue || err.keyPattern || {})[0] || 'field';
    const value = err.keyValue ? err.keyValue[key] : undefined;
    const isSku = key.toLowerCase() === 'sku';
    const message = isSku
      ? `An item with SKU "${value}" already exists`
      : `Duplicate value for ${key}`;

    return res.status(409).json({
      error: {
        code: isSku ? 'DUPLICATE_SKU' : 'DUPLICATE_KEY',
        message,
        details: [{ field: key, message }],
      },
    });
  }

  // Mongoose schema validation error
  if (err && err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: details[0]?.message || 'Validation failed',
        details,
      },
    });
  }

  // Mongoose malformed ObjectId / cast failure
  if (err && err.name === 'CastError') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: `Invalid ${err.path || 'identifier'} format`,
      },
    });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred',
    },
  });
}

module.exports = {
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
