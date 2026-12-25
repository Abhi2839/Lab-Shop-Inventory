const Item = require('../models/Item');
const Transaction = require('../models/Transaction');
const Checkout = require('../models/Checkout');
const AppError = require('../utils/AppError');
const { validateCheckoutDates } = require('../utils/inventoryRules');

/**
 * Atomically decrement an item's quantity only if sufficient stock exists.
 */
async function decrementItemStock(itemId, amount) {
  const item = await Item.findOneAndUpdate(
    { _id: itemId, quantity: { $gte: amount } },
    { $inc: { quantity: -amount } },
    { new: true, runValidators: true }
  );

  if (item) {
    return item;
  }

  const existing = await Item.findById(itemId).select('name quantity');
  if (!existing) {
    throw AppError.notFound('Item not found');
  }

  throw AppError.conflict(
    `Insufficient stock for "${existing.name}": requested ${amount}, available ${existing.quantity}`,
    'INSUFFICIENT_STOCK',
    { requested: amount, available: existing.quantity }
  );
}

/**
 * Atomically increment an item's quantity.
 */
async function incrementItemStock(itemId, amount) {
  const item = await Item.findByIdAndUpdate(
    itemId,
    { $inc: { quantity: amount } },
    { new: true, runValidators: true }
  );

  if (!item) {
    throw AppError.notFound('Item not found');
  }

  return item;
}

/**
 * Apply an atomic stock adjustment and record the corresponding Transaction.
 */
async function applyStockAdjustment({ itemId, type, quantity, note = '' }) {
  const delta = type === 'in' ? quantity : -quantity;
  const item =
    type === 'in'
      ? await incrementItemStock(itemId, quantity)
      : await decrementItemStock(itemId, quantity);

  try {
    const transaction = await Transaction.create({
      item: item._id,
      type,
      quantity,
      note,
    });
    return { item, transaction };
  } catch (err) {
    // Compensate stock change if audit transaction creation fails
    await Item.findByIdAndUpdate(item._id, { $inc: { quantity: -delta } }).catch(() => {});
    throw err;
  }
}

/**
 * Atomically decrement stock, create an open Checkout, and log a checkout Transaction.
 */
async function createCheckoutRecord({
  itemId,
  borrowerName,
  quantity,
  checkedOutAt,
  dueDate,
  note = '',
}) {
  const dateCheck = validateCheckoutDates(checkedOutAt, dueDate);
  if (!dateCheck.ok) {
    throw AppError.badRequest(dateCheck.message, [
      { field: 'dueDate', message: dateCheck.message },
    ]);
  }

  const item = await decrementItemStock(itemId, quantity);
  let checkout = null;

  try {
    checkout = await Checkout.create({
      item: item._id,
      borrowerName,
      quantity,
      checkedOutAt: dateCheck.checkedOutDate,
      dueDate: dateCheck.dueDate,
      returnedAt: null,
    });

    const transaction = await Transaction.create({
      item: item._id,
      type: 'checkout',
      quantity,
      note: note || `Checked out to ${borrowerName}`,
    });

    await checkout.populate('item', 'name sku category location quantity reorderLevel');
    return { checkout, item, transaction };
  } catch (err) {
    if (checkout) {
      await Checkout.findByIdAndDelete(checkout._id).catch(() => {});
    }
    await Item.findByIdAndUpdate(item._id, { $inc: { quantity } }).catch(() => {});
    throw err;
  }
}

/**
 * Atomically return an open Checkout, restore stock, and log a checkin Transaction.
 */
async function returnCheckoutRecord({ checkoutId, note = '' }) {
  const returnedAt = new Date();
  const checkout = await Checkout.findOneAndUpdate(
    { _id: checkoutId, returnedAt: null },
    { $set: { returnedAt } },
    { new: true }
  );

  if (!checkout) {
    const existing = await Checkout.findById(checkoutId).select('returnedAt');
    if (!existing) {
      throw AppError.notFound('Checkout not found');
    }
    throw AppError.conflict('Checkout has already been returned', 'CHECKOUT_ALREADY_RETURNED');
  }

  let stockRestored = false;
  try {
    const item = await incrementItemStock(checkout.item, checkout.quantity);
    stockRestored = true;

    const transaction = await Transaction.create({
      item: item._id,
      type: 'checkin',
      quantity: checkout.quantity,
      note: note || `Returned by ${checkout.borrowerName}`,
    });

    await checkout.populate('item', 'name sku category location quantity reorderLevel');
    return { checkout, item, transaction };
  } catch (err) {
    if (stockRestored) {
      await Item.findByIdAndUpdate(checkout.item, {
        $inc: { quantity: -checkout.quantity },
      }).catch(() => {});
    }
    await Checkout.findByIdAndUpdate(checkout._id, { $set: { returnedAt: null } }).catch(() => {});
    throw err;
  }
}

module.exports = {
  decrementItemStock,
  incrementItemStock,
  applyStockAdjustment,
  createCheckoutRecord,
  returnCheckoutRecord,
};
