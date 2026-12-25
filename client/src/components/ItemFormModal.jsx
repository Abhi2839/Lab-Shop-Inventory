import { useState } from 'react';
import { itemsApi } from '../api/client';
import { Modal } from './Modal';

export function ItemFormModal({ item = null, onClose, onSaved }) {
  const isEditing = Boolean(item);
  const [form, setForm] = useState({
    name: item?.name || '',
    sku: item?.sku || '',
    category: item?.category || '',
    location: item?.location || '',
    quantity: item ? String(item.quantity) : '0',
    reorderLevel: item ? String(item.reorderLevel) : '0',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      category: form.category.trim(),
      location: form.location.trim(),
      reorderLevel: Number(form.reorderLevel),
      ...(isEditing ? {} : { quantity: Number(form.quantity) }),
    };

    if (!payload.name || !payload.sku || !payload.category || !payload.location) {
      setError('Name, SKU, category, and location are required.');
      return;
    }

    if (!Number.isInteger(payload.reorderLevel) || payload.reorderLevel < 0) {
      setError('Reorder level must be a non-negative integer.');
      return;
    }

    if (!isEditing && (!Number.isInteger(payload.quantity) || payload.quantity < 0)) {
      setError('Initial quantity must be a non-negative integer.');
      return;
    }

    setSubmitting(true);
    try {
      const data = isEditing
        ? await itemsApi.update(item._id, payload)
        : await itemsApi.create(payload);
      onSaved(data.item);
    } catch (err) {
      setError(err.message || 'Failed to save item');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={isEditing ? `Edit Item — ${item.sku}` : 'Add Inventory Item'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label" htmlFor="item-name">
                Item Name
              </label>
              <input
                id="item-name"
                className="input"
                value={form.name}
                onChange={handleChange('name')}
                placeholder="e.g., Fluke 87V Digital Multimeter"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="item-sku">
                SKU (Unique)
              </label>
              <input
                id="item-sku"
                className="input mono"
                value={form.sku}
                onChange={handleChange('sku')}
                placeholder="e.g., LAB-EL-001"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="item-category">
                Category
              </label>
              <input
                id="item-category"
                className="input"
                value={form.category}
                onChange={handleChange('category')}
                placeholder="e.g., Test Equipment"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="item-location">
                Location
              </label>
              <input
                id="item-location"
                className="input"
                value={form.location}
                onChange={handleChange('location')}
                placeholder="e.g., Bench A-1"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="item-reorder">
                Reorder Level
              </label>
              <input
                id="item-reorder"
                type="number"
                min="0"
                step="1"
                className="input"
                value={form.reorderLevel}
                onChange={handleChange('reorderLevel')}
                required
              />
            </div>

            {!isEditing ? (
              <div className="form-field full">
                <label className="form-label" htmlFor="item-quantity">
                  Initial Quantity
                </label>
                <input
                  id="item-quantity"
                  type="number"
                  min="0"
                  step="1"
                  className="input"
                  value={form.quantity}
                  onChange={handleChange('quantity')}
                  required
                />
              </div>
            ) : (
              <div className="form-field full">
                <span className="form-hint">
                  Current available quantity: <strong>{item.quantity}</strong>. Use Stock In / Out
                  to adjust quantities with an audit reason.
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Item'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
