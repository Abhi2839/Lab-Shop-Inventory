/**
 * Parse a strict integer >= min. Rejects booleans, floats, empty strings, and nullish values.
 */
function parseStrictInt(value, { min = 0 } = {}) {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }

  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min) {
    return null;
  }

  return parsed;
}

/**
 * Determine whether an item is at or below its reorder threshold.
 */
function isLowStock(quantity, reorderLevel) {
  return quantity <= reorderLevel;
}

/**
 * Compute human-readable stock status for an item.
 */
function getStockStatus(quantity, reorderLevel) {
  if (quantity <= 0) return 'out-of-stock';
  if (quantity <= reorderLevel) return 'low-stock';
  return 'in-stock';
}

/**
 * Validate a stock movement against current available quantity.
 */
function canAdjustStock(availableQuantity, type, amount) {
  if (type !== 'in' && type !== 'out') {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_ADJUSTMENT_TYPE',
      message: 'Adjustment type must be "in" or "out"',
    };
  }

  const qty = parseStrictInt(amount, { min: 1 });
  if (qty === null) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_QUANTITY',
      message: 'Adjustment quantity must be a positive integer',
    };
  }

  const current = parseStrictInt(availableQuantity, { min: 0 });
  if (current === null) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_STOCK_STATE',
      message: 'Available stock must be a non-negative integer',
    };
  }

  if (type === 'out' && qty > current) {
    return {
      ok: false,
      statusCode: 409,
      code: 'INSUFFICIENT_STOCK',
      message: `Insufficient stock: requested ${qty}, available ${current}`,
    };
  }

  const nextQuantity = type === 'in' ? current + qty : current - qty;
  return { ok: true, quantity: qty, nextQuantity };
}

/**
 * Validate checkout and due dates, ensuring dueDate is strictly after checkedOutAt.
 */
function validateCheckoutDates(checkedOutAtInput, dueDateInput) {
  const checkedOutDate = checkedOutAtInput ? new Date(checkedOutAtInput) : new Date();
  if (Number.isNaN(checkedOutDate.getTime())) {
    return { ok: false, message: 'Checkout date must be a valid date' };
  }

  if (!dueDateInput) {
    return { ok: false, message: 'Due date is required' };
  }

  const dueDate = new Date(dueDateInput);
  if (Number.isNaN(dueDate.getTime())) {
    return { ok: false, message: 'Due date must be a valid date' };
  }

  if (dueDate <= checkedOutDate) {
    return { ok: false, message: 'Due date must be after the checkout date' };
  }

  return { ok: true, checkedOutDate, dueDate };
}

/**
 * Return true when an unreturned checkout is past its due date.
 */
function isCheckoutOverdue(checkout, now = new Date()) {
  if (!checkout || checkout.returnedAt) return false;
  return new Date(checkout.dueDate) < now;
}

/**
 * Escape special regex characters so user search text matches literally.
 */
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  parseStrictInt,
  isLowStock,
  getStockStatus,
  canAdjustStock,
  validateCheckoutDates,
  isCheckoutOverdue,
  escapeRegex,
};
