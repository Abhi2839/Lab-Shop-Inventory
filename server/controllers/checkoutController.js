const Checkout = require('../models/Checkout');
const { parseStrictInt } = require('../utils/inventoryRules');
const {
  createCheckoutRecord,
  returnCheckoutRecord,
} = require('../services/inventoryService');

/**
 * GET /api/checkouts
 * List checkouts, optionally filtered by overdue=true or status=open|overdue|returned.
 */
async function listCheckouts(req, res) {
  const { overdue, status, itemId } = req.query;
  const filter = {};
  const now = new Date();

  if (overdue === 'true' || status === 'overdue') {
    filter.returnedAt = null;
    filter.dueDate = { $lt: now };
  } else if (status === 'open') {
    filter.returnedAt = null;
  } else if (status === 'returned') {
    filter.returnedAt = { $ne: null };
  }

  if (itemId) {
    filter.item = itemId;
  }

  const checkouts = await Checkout.find(filter)
    .populate('item', 'name sku category location quantity reorderLevel')
    .sort({ returnedAt: 1, dueDate: 1 });

  res.json({
    checkouts,
    total: checkouts.length,
  });
}

/**
 * POST /api/checkouts
 * Check out units of an item to a borrower with due-date validation.
 */
async function createCheckout(req, res) {
  const itemId = req.body.itemId || req.body.item;
  const { borrowerName, checkedOutAt, dueDate, note = '' } = req.body;
  const quantity = parseStrictInt(req.body.quantity, { min: 1 });

  const result = await createCheckoutRecord({
    itemId,
    borrowerName,
    quantity,
    checkedOutAt,
    dueDate,
    note,
  });

  res.status(201).json(result);
}

/**
 * PATCH /api/checkouts/:id/return
 * Check in an open checkout and restore item stock atomically.
 */
async function returnCheckout(req, res) {
  const { id } = req.params;
  const { note = '' } = req.body || {};

  const result = await returnCheckoutRecord({ checkoutId: id, note });
  res.json(result);
}

module.exports = {
  listCheckouts,
  createCheckout,
  returnCheckout,
};
