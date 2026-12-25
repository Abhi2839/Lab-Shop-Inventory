const {
  parseStrictInt,
  isLowStock,
  getStockStatus,
  canAdjustStock,
  validateCheckoutDates,
  isCheckoutOverdue,
} = require('../../utils/inventoryRules');

describe('inventoryRules unit tests', () => {
  describe('parseStrictInt', () => {
    test('parses valid integers meeting min bound', () => {
      expect(parseStrictInt(0, { min: 0 })).toBe(0);
      expect(parseStrictInt(12, { min: 0 })).toBe(12);
      expect(parseStrictInt('7', { min: 1 })).toBe(7);
    });

    test('rejects negative, fractional, boolean, and empty values', () => {
      expect(parseStrictInt(-1, { min: 0 })).toBeNull();
      expect(parseStrictInt(0, { min: 1 })).toBeNull();
      expect(parseStrictInt(1.5, { min: 0 })).toBeNull();
      expect(parseStrictInt('2.25', { min: 0 })).toBeNull();
      expect(parseStrictInt('', { min: 0 })).toBeNull();
      expect(parseStrictInt('   ', { min: 0 })).toBeNull();
      expect(parseStrictInt(null, { min: 0 })).toBeNull();
      expect(parseStrictInt(undefined, { min: 0 })).toBeNull();
      expect(parseStrictInt(true, { min: 0 })).toBeNull();
      expect(parseStrictInt(false, { min: 0 })).toBeNull();
      expect(parseStrictInt('abc', { min: 0 })).toBeNull();
    });
  });

  describe('low-stock and status helpers', () => {
    test('identifies low-stock threshold inclusively', () => {
      expect(isLowStock(0, 0)).toBe(true);
      expect(isLowStock(3, 3)).toBe(true);
      expect(isLowStock(2, 5)).toBe(true);
      expect(isLowStock(6, 5)).toBe(false);
    });

    test('returns expected stock status labels', () => {
      expect(getStockStatus(0, 3)).toBe('out-of-stock');
      expect(getStockStatus(3, 3)).toBe('low-stock');
      expect(getStockStatus(8, 3)).toBe('in-stock');
    });
  });

  describe('canAdjustStock', () => {
    test('allows valid stock-in and stock-out within available quantity', () => {
      expect(canAdjustStock(5, 'in', 3)).toEqual({ ok: true, quantity: 3, nextQuantity: 8 });
      expect(canAdjustStock(5, 'out', 5)).toEqual({ ok: true, quantity: 5, nextQuantity: 0 });
    });

    test('returns 409 conflict when stock-out exceeds available quantity', () => {
      const result = canAdjustStock(4, 'out', 6);
      expect(result.ok).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.code).toBe('INSUFFICIENT_STOCK');
    });

    test('rejects invalid adjustment types and non-positive quantities', () => {
      expect(canAdjustStock(5, 'transfer', 1).statusCode).toBe(400);
      expect(canAdjustStock(5, 'out', 0).statusCode).toBe(400);
      expect(canAdjustStock(5, 'in', 1.5).statusCode).toBe(400);
    });
  });

  describe('validateCheckoutDates', () => {
    test('requires dueDate to be strictly after checkedOutAt', () => {
      const valid = validateCheckoutDates('2026-12-20T10:00:00.000Z', '2026-12-22T10:00:00.000Z');
      expect(valid.ok).toBe(true);

      const equalDates = validateCheckoutDates('2026-12-20T10:00:00.000Z', '2026-12-20T10:00:00.000Z');
      expect(equalDates.ok).toBe(false);

      const dueBeforeCheckout = validateCheckoutDates(
        '2026-12-20T10:00:00.000Z',
        '2026-12-19T10:00:00.000Z'
      );
      expect(dueBeforeCheckout.ok).toBe(false);

      const missingDue = validateCheckoutDates('2026-12-20T10:00:00.000Z', '');
      expect(missingDue.ok).toBe(false);
    });
  });

  describe('isCheckoutOverdue', () => {
    test('flags open past-due checkouts only', () => {
      const now = new Date('2026-12-22T12:00:00.000Z');
      expect(
        isCheckoutOverdue({ dueDate: '2026-12-21T12:00:00.000Z', returnedAt: null }, now)
      ).toBe(true);
      expect(
        isCheckoutOverdue({ dueDate: '2026-12-23T12:00:00.000Z', returnedAt: null }, now)
      ).toBe(false);
      expect(
        isCheckoutOverdue(
          { dueDate: '2026-12-21T12:00:00.000Z', returnedAt: '2026-12-21T15:00:00.000Z' },
          now
        )
      ).toBe(false);
    });
  });
});
