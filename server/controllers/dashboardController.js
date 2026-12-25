const Item = require('../models/Item');
const Checkout = require('../models/Checkout');
const Transaction = require('../models/Transaction');

/**
 * GET /api/dashboard
 * Return summary counts, low-stock items, overdue checkouts, and recent transactions.
 */
async function getDashboard(req, res) {
  const now = new Date();

  const [
    totalItems,
    unitsAgg,
    lowStockItems,
    outOfStockCount,
    activeCheckoutsCount,
    overdueCheckouts,
    recentTransactions,
  ] = await Promise.all([
    Item.countDocuments(),
    Item.aggregate([{ $group: { _id: null, totalUnits: { $sum: '$quantity' } } }]),
    Item.find({ $expr: { $lte: ['$quantity', '$reorderLevel'] } }).sort({
      quantity: 1,
      name: 1,
    }),
    Item.countDocuments({ quantity: 0 }),
    Checkout.countDocuments({ returnedAt: null }),
    Checkout.find({ returnedAt: null, dueDate: { $lt: now } })
      .populate('item', 'name sku category location quantity')
      .sort({ dueDate: 1 }),
    Transaction.find().populate('item', 'name sku').sort({ createdAt: -1 }).limit(10),
  ]);

  res.json({
    summary: {
      totalItems,
      totalUnits: unitsAgg[0]?.totalUnits || 0,
      lowStockCount: lowStockItems.length,
      outOfStockCount,
      activeCheckoutsCount,
      overdueCount: overdueCheckouts.length,
    },
    lowStockItems,
    overdueCheckouts,
    recentTransactions,
  });
}

module.exports = {
  getDashboard,
};
