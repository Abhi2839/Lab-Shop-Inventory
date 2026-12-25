import { useState } from 'react';
import { itemsApi } from '../api/client';
import { Modal } from './Modal';

export function StockAdjustForm({ item, onAdjusted, onCancel = null }) {
  const [type, setType] = useState('in');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be a positive integer (1 or greater).');
      return;
    }

    setSubmitting(true);
    try {
      const data = await itemsApi.adjustStock(item._id, {
        type,
        quantity: qty,
        note: note.trim(),
      });
      setQuantity('1');
      setNote('');
      onAdjusted(data);
    } catch (err) {
      setError(err.message || 'Failed to adjust stock');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="form-grid">
        <div className="form-field full">
          <span className="form-label">Movement Type (Available: {item.quantity})</span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn${type === 'in' ? ' active-in' : ''}`}
              onClick={() => setType('in')}
            >
              + Stock In
            </button>
            <button
              type="button"
              className={`segmented-btn${type === 'out' ? ' active-out' : ''}`}
              onClick={() => setType('out')}
            >
              - Stock Out
            </button>
          </div>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`stock-qty-${item._id}`}>
            Quantity
          </label>
          <input
            id={`stock-qty-${item._id}`}
            type="number"
            min="1"
            step="1"
            className="input"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`stock-note-${item._id}`}>
            Reason / Note
          </label>
          <input
            id={`stock-note-${item._id}`}
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={type === 'in' ? 'e.g., PO #412 delivery' : 'e.g., Bench assembly'}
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
          {submitting ? 'Updating...' : type === 'in' ? 'Record Stock In' : 'Record Stock Out'}
        </button>
      </div>
    </form>
  );
}

export function StockAdjustModal({ item, onClose, onAdjusted }) {
  return (
    <Modal title={`Adjust Stock — ${item.name}`} onClose={onClose}>
      <div className="modal-body">
        <StockAdjustForm item={item} onAdjusted={onAdjusted} onCancel={onClose} />
      </div>
    </Modal>
  );
}
