const Item = require('../models/Item');
const Transaction = require('../models/Transaction');
const Checkout = require('../models/Checkout');
const AppError = require('../utils/AppError');
const { escapeRegex, parseStrictInt } = require('../utils/inventoryRules');
const { applyStockAdjustment } = require('../services/inventoryService');

/**
 * GET /api/items
 * List inventory items filtered by search, category, location, status, and lowStock.
 */
async function listItems(req, res) {
  const { search, category, location, status, lowStock } = req.query;
  const conditions = [];

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    conditions.push({ $or: [{ name: regex }, { sku: regex }] });
  }

  if (category && category.trim()) {
    conditions.push({ category: new RegExp(`^${escapeRegex(category.trim())}$`, 'i') });
  }

  if (location && location.trim()) {
    conditions.push({ location: new RegExp(`^${escapeRegex(location.trim())}$`, 'i') });
  }

  if (lowStock === 'true') {
    conditions.push({ $expr: { $lte: ['$quantity', '$reorderLevel'] } });
  }

  if (status === 'out-of-stock') {
    conditions.push({ quantity: 0 });
  } else if (status === 'low-stock') {
    conditions.push({
      quantity: { $gt: 0 },
      $expr: { $lte: ['$quantity', '$reorderLevel'] },
    });
  } else if (status === 'in-stock') {
    conditions.push({ $expr: { $gt: ['$quantity', '$reorderLevel'] } });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};

  const [items, categories, locations] = await Promise.all([
    Item.find(filter).sort({ updatedAt: -1, name: 1 }),
    Item.distinct('category'),
    Item.distinct('location'),
  ]);

  res.json({
    items,
    total: items.length,
    filters: {
      categories: categories.filter(Boolean).sort((a, b) => a.localeCompare(b)),
      locations: locations.filter(Boolean).sort((a, b) => a.localeCompare(b)),
    },
  });
}

/**
 * POST /api/items
 * Create an item and log an initial stock transaction when initial quantity > 0.
 */
async function createItem(req, res) {
  const { name, sku, category, location } = req.body;
  const quantity = parseStrictInt(req.body.quantity, { min: 0 });
  const reorderLevel = parseStrictInt(req.body.reorderLevel, { min: 0 });

  const item = await Item.create({
    name,
    sku,
    category,
    location,
    quantity,
    reorderLevel,
  });

  if (quantity > 0) {
    try {
      await Transaction.create({
        item: item._id,
        type: 'in',
        quantity,
        note: 'Initial stock',
      });
    } catch (err) {
      await Item.findByIdAndDelete(item._id).catch(() => {});
      throw err;
    }
  }

  res.status(201).json({ item });
}

/**
 * GET /api/items/:id
 * Fetch a single item along with its transaction history and active checkouts.
 */
async function getItemById(req, res) {
  const { id } = req.params;
  const item = await Item.findById(id);

  if (!item) {
    throw AppError.notFound('Item not found');
  }

  const [transactions, activeCheckouts] = await Promise.all([
    Transaction.find({ item: id }).sort({ createdAt: -1 }).limit(100),
    Checkout.find({ item: id, returnedAt: null }).sort({ dueDate: 1 }),
  ]);

  res.json({
    item,
    transactions,
    activeCheckouts,
  });
}

/**
 * PUT /api/items/:id
 * Update item fields; if quantity changes, apply delta atomically and record a Transaction.
 */
async function updateItem(req, res) {
  const { id } = req.params;
  const existing = await Item.findById(id);

  if (!existing) {
    throw AppError.notFound('Item not found');
  }

  const metadataUpdates = {};
  for (const field of ['name', 'sku', 'category', 'location']) {
    if (req.body[field] !== undefined) {
      metadataUpdates[field] = req.body[field];
    }
  }
  if (req.body.reorderLevel !== undefined) {
    metadataUpdates.reorderLevel = parseStrictInt(req.body.reorderLevel, { min: 0 });
  }

  let updatedItem = existing;
  if (Object.keys(metadataUpdates).length > 0) {
    updatedItem = await Item.findByIdAndUpdate(
      id,
      { $set: metadataUpdates },
      { new: true, runValidators: true }
    );
  }

  if (req.body.quantity !== undefined) {
    const nextQty = parseStrictInt(req.body.quantity, { min: 0 });
    const diff = nextQty - updatedItem.quantity;

    if (diff !== 0) {
      const result = await applyStockAdjustment({
        itemId: id,
        type: diff > 0 ? 'in' : 'out',
        quantity: Math.abs(diff),
        note: 'Adjusted via item edit',
      });
      updatedItem = result.item;
    }
  }

  res.json({ item: updatedItem });
}

/**
 * DELETE /api/items/:id
 * Delete an item if it has no open checkouts.
 */
async function deleteItem(req, res) {
  const { id } = req.params;
  const existing = await Item.findById(id);

  if (!existing) {
    throw AppError.notFound('Item not found');
  }

  const openCheckoutsCount = await Checkout.countDocuments({ item: id, returnedAt: null });
  if (openCheckoutsCount > 0) {
    throw AppError.conflict(
      'Cannot delete an item that has open checkouts',
      'OPEN_CHECKOUTS_EXIST'
    );
  }

  await Promise.all([
    Transaction.deleteMany({ item: id }),
    Checkout.deleteMany({ item: id }),
    Item.findByIdAndDelete(id),
  ]);

  res.json({ message: 'Item deleted', id });
}

/**
 * POST /api/items/:id/stock
 * Atomically apply a stock-in or stock-out adjustment and record a Transaction.
 */
async function adjustStock(req, res) {
  const { id } = req.params;
  const { type, note = '' } = req.body;
  const quantity = parseStrictInt(req.body.quantity, { min: 1 });

  const { item, transaction } = await applyStockAdjustment({
    itemId: id,
    type,
    quantity,
    note,
  });

  res.json({ item, transaction });
}

module.exports = {
  listItems,
  createItem,
  getItemById,
  updateItem,
  deleteItem,
  adjustStock,
};
