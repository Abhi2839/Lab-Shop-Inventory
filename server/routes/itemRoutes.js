const express = require('express');
const { body, param, query } = require('express-validator');
const {
  listItems,
  createItem,
  getItemById,
  updateItem,
  deleteItem,
  adjustStock,
} = require('../controllers/itemController');
const { asyncHandler } = require('../middleware/errorHandler');
const validateRequest = require('../middleware/validate');
const { parseStrictInt } = require('../utils/inventoryRules');

const router = express.Router();

function strictIntRule(fieldName, min = 0) {
  return (value) => {
    if (parseStrictInt(value, { min }) === null) {
      throw new Error(`${fieldName} must be an integer >= ${min}`);
    }
    return true;
  };
}

const createItemValidators = [
  body('name')
    .isString()
    .withMessage('Name is required')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 160 })
    .withMessage('Name cannot exceed 160 characters'),
  body('sku')
    .isString()
    .withMessage('SKU is required')
    .trim()
    .notEmpty()
    .withMessage('SKU is required')
    .isLength({ max: 80 })
    .withMessage('SKU cannot exceed 80 characters'),
  body('category')
    .isString()
    .withMessage('Category is required')
    .trim()
    .notEmpty()
    .withMessage('Category is required')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
  body('location')
    .isString()
    .withMessage('Location is required')
    .trim()
    .notEmpty()
    .withMessage('Location is required')
    .isLength({ max: 120 })
    .withMessage('Location cannot exceed 120 characters'),
  body('quantity').custom(strictIntRule('Quantity', 0)),
  body('reorderLevel').custom(strictIntRule('Reorder level', 0)),
];

const updateItemValidators = [
  param('id').isMongoId().withMessage('Invalid item ID'),
  body('name')
    .optional()
    .isString()
    .withMessage('Name must be a string')
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isLength({ max: 160 })
    .withMessage('Name cannot exceed 160 characters'),
  body('sku')
    .optional()
    .isString()
    .withMessage('SKU must be a string')
    .trim()
    .notEmpty()
    .withMessage('SKU cannot be empty')
    .isLength({ max: 80 })
    .withMessage('SKU cannot exceed 80 characters'),
  body('category')
    .optional()
    .isString()
    .withMessage('Category must be a string')
    .trim()
    .notEmpty()
    .withMessage('Category cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
  body('location')
    .optional()
    .isString()
    .withMessage('Location must be a string')
    .trim()
    .notEmpty()
    .withMessage('Location cannot be empty')
    .isLength({ max: 120 })
    .withMessage('Location cannot exceed 120 characters'),
  body('quantity').optional().custom(strictIntRule('Quantity', 0)),
  body('reorderLevel').optional().custom(strictIntRule('Reorder level', 0)),
];

const adjustStockValidators = [
  param('id').isMongoId().withMessage('Invalid item ID'),
  body('type').isIn(['in', 'out']).withMessage('Adjustment type must be "in" or "out"'),
  body('quantity').custom(strictIntRule('Quantity', 1)),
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
    query('lowStock').optional().isIn(['true', 'false']).withMessage('lowStock must be true or false'),
    query('status')
      .optional({ values: 'falsy' })
      .isIn(['in-stock', 'low-stock', 'out-of-stock'])
      .withMessage('Invalid status filter'),
  ],
  validateRequest,
  asyncHandler(listItems)
);

router.post('/', createItemValidators, validateRequest, asyncHandler(createItem));

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid item ID')],
  validateRequest,
  asyncHandler(getItemById)
);

router.put('/:id', updateItemValidators, validateRequest, asyncHandler(updateItem));

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid item ID')],
  validateRequest,
  asyncHandler(deleteItem)
);

router.post('/:id/stock', adjustStockValidators, validateRequest, asyncHandler(adjustStock));

module.exports = router;
