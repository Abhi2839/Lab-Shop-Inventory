const express = require('express');
const { body, param, query } = require('express-validator');
const {
  listCheckouts,
  createCheckout,
  returnCheckout,
} = require('../controllers/checkoutController');
const { asyncHandler } = require('../middleware/errorHandler');
const validateRequest = require('../middleware/validate');
const { parseStrictInt, validateCheckoutDates } = require('../utils/inventoryRules');

const router = express.Router();

const createCheckoutValidators = [
  body().custom((_, { req }) => {
    const resolvedId = req.body.itemId || req.body.item;
    if (!resolvedId) {
      throw new Error('Item ID is required');
    }
    return true;
  }),
  body('itemId')
    .if((_, { req }) => Boolean(req.body.itemId || !req.body.item))
    .isMongoId()
    .withMessage('Invalid item ID'),
  body('item')
    .if((_, { req }) => Boolean(!req.body.itemId && req.body.item))
    .isMongoId()
    .withMessage('Invalid item ID'),
  body('borrowerName')
    .isString()
    .withMessage('Borrower name is required')
    .trim()
    .notEmpty()
    .withMessage('Borrower name is required')
    .isLength({ max: 120 })
    .withMessage('Borrower name cannot exceed 120 characters'),
  body('quantity').custom((value) => {
    if (parseStrictInt(value, { min: 1 }) === null) {
      throw new Error('Quantity must be an integer >= 1');
    }
    return true;
  }),
  body('checkedOutAt')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Checkout date must be a valid ISO date'),
  body('dueDate')
    .notEmpty()
    .withMessage('Due date is required')
    .isISO8601()
    .withMessage('Due date must be a valid ISO date')
    .custom((value, { req }) => {
      const check = validateCheckoutDates(req.body.checkedOutAt, value);
      if (!check.ok) {
        throw new Error(check.message);
      }
      return true;
    }),
  body('note')
    .optional()
    .isString()
    .withMessage('Note must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Note cannot exceed 500 characters'),
];

router.get(
  '/',
  [
    query('overdue').optional().isIn(['true', 'false']).withMessage('overdue must be true or false'),
    query('status')
      .optional({ values: 'falsy' })
      .isIn(['open', 'overdue', 'returned'])
      .withMessage('Invalid checkout status filter'),
    query('itemId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid item ID'),
  ],
  validateRequest,
  asyncHandler(listCheckouts)
);

router.post('/', createCheckoutValidators, validateRequest, asyncHandler(createCheckout));

router.patch(
  '/:id/return',
  [
    param('id').isMongoId().withMessage('Invalid checkout ID'),
    body('note')
      .optional()
      .isString()
      .withMessage('Note must be a string')
      .trim()
      .isLength({ max: 500 })
      .withMessage('Note cannot exceed 500 characters'),
  ],
  validateRequest,
  asyncHandler(returnCheckout)
);

module.exports = router;
