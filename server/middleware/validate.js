const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

/**
 * Express middleware that converts express-validator errors into a 400 AppError.
 */
function validateRequest(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const details = result.array({ onlyFirstError: true }).map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));

  return next(AppError.badRequest(details[0].message, details, 'VALIDATION_ERROR'));
}

module.exports = validateRequest;
