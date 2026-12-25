require('dotenv').config();
const Item = require('../models/Item');
const Transaction = require('../models/Transaction');
const Checkout = require('../models/Checkout');
const { connectDB, disconnectDB } = require('./db');

async function seedDemoData({ force = false } = {}) {
  const existingCount = await Item.countDocuments();
  if (existingCount > 0 && !force) {
    return { skipped: true };
  }

  if (force) {
    await Promise.all([
      Transaction.deleteMany({}),
      Checkout.deleteMany({}),
      Item.deleteMany({}),
    ]);
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const createdItems = await Item.insertMany([
    {
      name: 'Fluke 87V Digital Multimeter',
      sku: 'LAB-EL-001',
      category: 'Test Equipment',
      location: 'Bench A-1',
      quantity: 4,
      reorderLevel: 2,
    },
    {
      name: '250ml Borosilicate Beaker',
      sku: 'LAB-GL-014',
      category: 'Glassware',
      location: 'Cabinet C-3',
      quantity: 3,
      reorderLevel: 6,
    },
    {
      name: '10k Ohm Resistor Pack (100pcs)',
      sku: 'SHOP-CMP-102',
      category: 'Components',
      location: 'Drawer B-7',
      quantity: 12,
      reorderLevel: 4,
    },
    {
      name: 'T12 Soldering Iron Tip Set',
      sku: 'SHOP-TL-019',
      category: 'Tools',
      location: 'Bench A-4',
      quantity: 2,
      reorderLevel: 3,
    },
    {
      name: 'Nitrile Lab Gloves (Medium Box)',
      sku: 'LAB-SAF-005',
      category: 'Safety',
      location: 'Supply Shelf S-1',
      quantity: 0,
      reorderLevel: 4,
    },
    {
      name: 'USB-C 8-Channel Logic Analyzer',
      sku: 'LAB-EL-009',
      category: 'Test Equipment',
      location: 'Bench A-2',
      quantity: 5,
      reorderLevel: 2,
    },
  ]);

  const [multimeter, beaker, resistors, tips, gloves, analyzer] = createdItems;

  await Transaction.insertMany([
    { item: multimeter._id, type: 'in', quantity: 5, note: 'Initial lab stock' },
    { item: multimeter._id, type: 'checkout', quantity: 1, note: 'Checked out to Maya Lin' },
    { item: beaker._id, type: 'in', quantity: 8, note: 'Initial glassware delivery' },
    { item: beaker._id, type: 'out', quantity: 5, note: 'Chemistry workshop prep' },
    { item: resistors._id, type: 'in', quantity: 12, note: 'Initial component restock' },
    { item: tips._id, type: 'in', quantity: 2, note: 'Initial tool inventory' },
    { item: gloves._id, type: 'in', quantity: 3, note: 'Monthly PPE stock' },
    { item: gloves._id, type: 'out', quantity: 3, note: 'Distributed to bench stations' },
    { item: analyzer._id, type: 'in', quantity: 6, note: 'Initial hardware stock' },
    { item: analyzer._id, type: 'checkout', quantity: 1, note: 'Checked out to Arjun Patel' },
  ]);

  await Checkout.insertMany([
    {
      item: multimeter._id,
      borrowerName: 'Maya Lin',
      quantity: 1,
      checkedOutAt: new Date(now - 9 * dayMs),
      dueDate: new Date(now - 2 * dayMs),
      returnedAt: null,
    },
    {
      item: analyzer._id,
      borrowerName: 'Arjun Patel',
      quantity: 1,
      checkedOutAt: new Date(now - 1 * dayMs),
      dueDate: new Date(now + 5 * dayMs),
      returnedAt: null,
    },
  ]);

  console.log('Seeded demo shop/lab inventory data.');
  return { skipped: false, items: createdItems.length };
}

if (require.main === module) {
  connectDB()
    .then(() => seedDemoData({ force: true }))
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDemoData };
