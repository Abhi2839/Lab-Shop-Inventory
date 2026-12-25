const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../app');
const Item = require('../../models/Item');
const Transaction = require('../../models/Transaction');
const Checkout = require('../../models/Checkout');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Item.init();
});

beforeEach(async () => {
  await Promise.all([
    Transaction.deleteMany({}),
    Checkout.deleteMany({}),
    Item.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

async function createSampleItem(overrides = {}) {
  const payload = {
    name: 'Benchtop Oscilloscope',
    sku: 'LAB-OSC-001',
    category: 'Test Equipment',
    location: 'Bench A-1',
    quantity: 5,
    reorderLevel: 2,
    ...overrides,
  };
  const res = await request(app).post('/api/items').send(payload);
  return res;
}

describe('Inventory Manager API (Jest + Supertest)', () => {
  test('GET /api/health and GET / respond ok, unknown /api route returns 404', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({ status: 'ok' });

    const rootRes = await request(app).get('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.body.status).toBe('ok');

    const missingApiRes = await request(app).get('/api/nonexistent');
    expect(missingApiRes.status).toBe(404);
    expect(missingApiRes.body.error.code).toBe('NOT_FOUND');
  });

  describe('Items CRUD & Validation', () => {
    test('creates an item and logs an initial stock transaction', async () => {
      const res = await createSampleItem();
      expect(res.status).toBe(201);
      expect(res.body.item.sku).toBe('LAB-OSC-001');
      expect(res.body.item.quantity).toBe(5);

      const detailRes = await request(app).get(`/api/items/${res.body.item._id}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.transactions).toHaveLength(1);
      expect(detailRes.body.transactions[0].type).toBe('in');
      expect(detailRes.body.transactions[0].quantity).toBe(5);
    });

    test('returns 400 on missing fields, negative values, and non-integers', async () => {
      const missingRes = await request(app).post('/api/items').send({ name: 'Incomplete' });
      expect(missingRes.status).toBe(400);
      expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');

      const negativeRes = await createSampleItem({ quantity: -2, sku: 'NEG-1' });
      expect(negativeRes.status).toBe(400);

      const floatRes = await createSampleItem({ reorderLevel: 1.5, sku: 'FLT-1' });
      expect(floatRes.status).toBe(400);
    });

    test('returns 409 when creating or updating with a duplicate SKU', async () => {
      const first = await createSampleItem({ sku: 'UNIQ-100' });
      expect(first.status).toBe(201);

      const dup = await createSampleItem({ name: 'Another Item', sku: 'UNIQ-100' });
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('DUPLICATE_SKU');

      const second = await createSampleItem({ name: 'Second Item', sku: 'UNIQ-200' });
      const updateDup = await request(app)
        .put(`/api/items/${second.body.item._id}`)
        .send({ sku: 'UNIQ-100' });
      expect(updateDup.status).toBe(409);
      expect(updateDup.body.error.code).toBe('DUPLICATE_SKU');
    });

    test('filters items by search, category, location, status, and lowStock', async () => {
      await createSampleItem({
        name: 'Multimeter',
        sku: 'EL-10',
        category: 'Electronics',
        location: 'Shelf A',
        quantity: 10,
        reorderLevel: 3,
      });
      await createSampleItem({
        name: 'Beaker 500ml',
        sku: 'GL-20',
        category: 'Glassware',
        location: 'Cabinet B',
        quantity: 2,
        reorderLevel: 4,
      });
      await createSampleItem({
        name: 'Nitrile Gloves',
        sku: 'SF-30',
        category: 'Safety',
        location: 'Shelf A',
        quantity: 0,
        reorderLevel: 5,
      });

      const searchRes = await request(app).get('/api/items?search=GL-20');
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.items).toHaveLength(1);
      expect(searchRes.body.items[0].name).toBe('Beaker 500ml');

      const lowStockRes = await request(app).get('/api/items?lowStock=true');
      expect(lowStockRes.status).toBe(200);
      expect(lowStockRes.body.items).toHaveLength(2);

      const locationRes = await request(app).get('/api/items?location=Shelf%20A&status=out-of-stock');
      expect(locationRes.status).toBe(200);
      expect(locationRes.body.items).toHaveLength(1);
      expect(locationRes.body.items[0].sku).toBe('SF-30');
    });

    test('updates item and deletes when no open checkouts exist', async () => {
      const created = await createSampleItem();
      const id = created.body.item._id;

      const updated = await request(app)
        .put(`/api/items/${id}`)
        .send({ location: 'Bench B-2', quantity: 7 });
      expect(updated.status).toBe(200);
      expect(updated.body.item.location).toBe('Bench B-2');
      expect(updated.body.item.quantity).toBe(7);

      const detail = await request(app).get(`/api/items/${id}`);
      expect(detail.body.transactions).toHaveLength(2);

      const deleted = await request(app).delete(`/api/items/${id}`);
      expect(deleted.status).toBe(200);

      const afterDelete = await request(app).get(`/api/items/${id}`);
      expect(afterDelete.status).toBe(404);
    });
  });

  describe('Stock Adjustments (POST /api/items/:id/stock)', () => {
    test('records stock-in and stock-out adjustments with audit transactions', async () => {
      const created = await createSampleItem({ quantity: 5 });
      const id = created.body.item._id;

      const stockInRes = await request(app)
        .post(`/api/items/${id}/stock`)
        .send({ type: 'in', quantity: 4, note: 'Vendor restock' });
      expect(stockInRes.status).toBe(200);
      expect(stockInRes.body.item.quantity).toBe(9);
      expect(stockInRes.body.transaction.type).toBe('in');
      expect(stockInRes.body.transaction.note).toBe('Vendor restock');

      const stockOutRes = await request(app)
        .post(`/api/items/${id}/stock`)
        .send({ type: 'out', quantity: 3, note: 'Lab bench consumption' });
      expect(stockOutRes.status).toBe(200);
      expect(stockOutRes.body.item.quantity).toBe(6);
      expect(stockOutRes.body.transaction.type).toBe('out');
    });

    test('returns 409 when stock-out exceeds available quantity and keeps stock unchanged', async () => {
      const created = await createSampleItem({ quantity: 3 });
      const id = created.body.item._id;

      const conflictRes = await request(app)
        .post(`/api/items/${id}/stock`)
        .send({ type: 'out', quantity: 5, note: 'Too many units' });

      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.error.code).toBe('INSUFFICIENT_STOCK');
      expect(conflictRes.body.error.message).toMatch(/insufficient stock/i);

      const detailRes = await request(app).get(`/api/items/${id}`);
      expect(detailRes.body.item.quantity).toBe(3);
      expect(detailRes.body.transactions).toHaveLength(1);
    });

    test('prevents negative stock under concurrent stock-out requests', async () => {
      const created = await createSampleItem({ quantity: 5 });
      const id = created.body.item._id;

      const [resA, resB] = await Promise.all([
        request(app).post(`/api/items/${id}/stock`).send({ type: 'out', quantity: 4, note: 'Req A' }),
        request(app).post(`/api/items/${id}/stock`).send({ type: 'out', quantity: 4, note: 'Req B' }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const item = await Item.findById(id);
      expect(item.quantity).toBe(1);
    });

    test('returns 400 on invalid stock adjustment payloads', async () => {
      const created = await createSampleItem({ quantity: 5 });
      const id = created.body.item._id;

      const badType = await request(app)
        .post(`/api/items/${id}/stock`)
        .send({ type: 'invalid', quantity: 1 });
      expect(badType.status).toBe(400);

      const badQty = await request(app)
        .post(`/api/items/${id}/stock`)
        .send({ type: 'out', quantity: 0 });
      expect(badQty.status).toBe(400);
    });
  });

  describe('Checkouts & Return Flow', () => {
    test('rejects checkout with dueDate not after checkedOutAt or exceeding available stock', async () => {
      const created = await createSampleItem({ quantity: 2 });
      const itemId = created.body.item._id;

      const badDates = await request(app).post('/api/checkouts').send({
        itemId,
        borrowerName: 'Alex Rivera',
        quantity: 1,
        checkedOutAt: '2026-12-20T10:00:00.000Z',
        dueDate: '2026-12-20T09:00:00.000Z',
      });
      expect(badDates.status).toBe(400);

      const overStock = await request(app).post('/api/checkouts').send({
        itemId,
        borrowerName: 'Alex Rivera',
        quantity: 4,
        dueDate: '2026-12-30T10:00:00.000Z',
      });
      expect(overStock.status).toBe(409);
      expect(overStock.body.error.code).toBe('INSUFFICIENT_STOCK');
    });

    test('handles checkout, overdue filter, return, and rejects double return', async () => {
      const created = await createSampleItem({ quantity: 6, reorderLevel: 2 });
      const itemId = created.body.item._id;

      const pastCheckedOutAt = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
      const pastDueDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();
      const futureDueDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

      const overdueCheckoutRes = await request(app).post('/api/checkouts').send({
        itemId,
        borrowerName: 'Maya Lin',
        quantity: 2,
        checkedOutAt: pastCheckedOutAt,
        dueDate: pastDueDate,
      });
      expect(overdueCheckoutRes.status).toBe(201);
      expect(overdueCheckoutRes.body.item.quantity).toBe(4);

      const futureCheckoutRes = await request(app).post('/api/checkouts').send({
        itemId,
        borrowerName: 'Samira Khan',
        quantity: 1,
        dueDate: futureDueDate,
      });
      expect(futureCheckoutRes.status).toBe(201);
      expect(futureCheckoutRes.body.item.quantity).toBe(3);

      // Item with open checkout cannot be deleted
      const deleteBlocked = await request(app).delete(`/api/items/${itemId}`);
      expect(deleteBlocked.status).toBe(409);

      // Overdue filter returns only overdue open checkouts
      const overdueList = await request(app).get('/api/checkouts?overdue=true');
      expect(overdueList.status).toBe(200);
      expect(overdueList.body.checkouts).toHaveLength(1);
      expect(overdueList.body.checkouts[0].borrowerName).toBe('Maya Lin');

      // Return the overdue checkout
      const checkoutId = overdueCheckoutRes.body.checkout._id;
      const returnRes = await request(app)
        .patch(`/api/checkouts/${checkoutId}/return`)
        .send({ note: 'Returned in good condition' });
      expect(returnRes.status).toBe(200);
      expect(returnRes.body.checkout.returnedAt).toBeTruthy();
      expect(returnRes.body.item.quantity).toBe(5);
      expect(returnRes.body.transaction.type).toBe('checkin');

      // Second return must fail with 409 and not increment stock again
      const doubleReturnRes = await request(app)
        .patch(`/api/checkouts/${checkoutId}/return`)
        .send({});
      expect(doubleReturnRes.status).toBe(409);
      expect(doubleReturnRes.body.error.code).toBe('CHECKOUT_ALREADY_RETURNED');

      const refreshedItem = await Item.findById(itemId);
      expect(refreshedItem.quantity).toBe(5);
    });
  });

  describe('Dashboard (GET /api/dashboard)', () => {
    test('reports accurate low-stock and overdue counts', async () => {
      const lowItemRes = await createSampleItem({
        name: 'Thermal Paste',
        sku: 'SHP-TP-1',
        quantity: 2,
        reorderLevel: 3,
      });
      await createSampleItem({
        name: 'Calibrated Weights',
        sku: 'LAB-CW-2',
        quantity: 10,
        reorderLevel: 2,
      });

      const pastCheckedOutAt = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString();
      const pastDueDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();

      await request(app).post('/api/checkouts').send({
        itemId: lowItemRes.body.item._id,
        borrowerName: 'Jordan Lee',
        quantity: 1,
        checkedOutAt: pastCheckedOutAt,
        dueDate: pastDueDate,
      });

      const dashRes = await request(app).get('/api/dashboard');
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.summary).toMatchObject({
        totalItems: 2,
        totalUnits: 11,
        lowStockCount: 1,
        outOfStockCount: 0,
        activeCheckoutsCount: 1,
        overdueCount: 1,
      });
      expect(dashRes.body.lowStockItems).toHaveLength(1);
      expect(dashRes.body.overdueCheckouts).toHaveLength(1);
    });
  });
});
