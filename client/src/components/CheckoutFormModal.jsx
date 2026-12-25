import { useState } from 'react';
import { checkoutsApi } from '../api/client';
import { getDefaultDueDateInput } from '../utils/formatters';
import { Modal } from './Modal';

export function CheckoutForm({
  fixedItem = null,
  items = [],
  onCreated,
  onCancel = null,
}) {
  const [itemId, setItemId] = useState(fixedItem?._id || items[0]?._id || '');
  const [borrowerName, setBorrowerName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [dueDate, setDueDate] = useState(() => getDefaultDueDateInput(7));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedItem = fixedItem || items.find((it) => it._id === itemId);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const qty = Number(quantity);
    if (!itemId) {
      setError('Please select an inventory item.');
      return;
    }
    if (!borrowerName.trim()) {
      setError('Borrower name is required.');
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be a positive integer.');
      return;
    }
    if (!dueDate || new Date(dueDate) <= new Date()) {
      setError('Due date must be in the future (after checkout time).');
      return;
    }

    setSubmitting(true);
    try {
      const data = await checkoutsApi.create({
        itemId,
        borrowerName: borrowerName.trim(),
        quantity: qty,
        dueDate: new Date(dueDate).toISOString(),
        note: note.trim(),
      });
      setBorrowerName('');
      setQuantity('1');
      setNote('');
      onCreated(data);
    } catch (err) {
      setError(err.message || 'Failed to create checkout');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="form-grid">
        {!fixedItem && (
          <div className="form-field full">
            <label className="form-label" htmlFor="checkout-item-select">
              Item
            </label>
            <select
              id="checkout-item-select"
              className="select"
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              required
            >
              <option value="">Select an item...</option>
              {items.map((it) => (
                <option key={it._id} value={it._id}>
                  {it.name} ({it.sku}) — {it.quantity} available
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="form-field">
          <label className="form-label" htmlFor="checkout-borrower">
            Borrower Name
          </label>
          <input
            id="checkout-borrower"
            className="input"
            value={borrowerName}
            onChange={(e) => setBorrowerName(e.target.value)}
            placeholder="e.g., Maya Lin"
            required
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="checkout-qty">
            Quantity {selectedItem ? `(Max ${selectedItem.quantity})` : ''}
          </label>
          <input
            id="checkout-qty"
            type="number"
            min="1"
            step="1"
            className="input"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="form-field full">
          <label className="form-label" htmlFor="checkout-due">
            Due Date &amp; Time
          </label>
          <input
            id="checkout-due"
            type="datetime-local"
            className="input"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
        </div>

        <div className="form-field full">
          <label className="form-label" htmlFor="checkout-note">
            Note (Optional)
          </label>
          <input
            id="checkout-note"
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Field test kit for Lab 3"
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Checking Out...' : 'Check Out Item'}
        </button>
      </div>
    </form>
  );
}

export function CheckoutFormModal({ fixedItem = null, items = [], onClose, onCreated }) {
  const title = fixedItem ? `Check Out — ${fixedItem.name}` : 'New Checkout';
  return (
    <Modal title={title} onClose={onClose}>
      <div className="modal-body">
        <CheckoutForm
          fixedItem={fixedItem}
          items={items}
          onCreated={onCreated}
          onCancel={onClose}
        />
      </div>
    </Modal>
  );
}
