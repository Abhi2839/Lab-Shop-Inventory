import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { checkoutsApi, itemsApi } from '../api/client';
import { CheckoutForm } from '../components/CheckoutFormModal';
import { ItemFormModal } from '../components/ItemFormModal';
import {
  CheckoutStatusBadge,
  StockStatusBadge,
  TransactionTypeBadge,
} from '../components/StatusBadge';
import { StockAdjustForm } from '../components/StockAdjustModal';
import { formatDateTime } from '../utils/formatters';

export function ItemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [activeCheckouts, setActiveCheckouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [returningId, setReturningId] = useState(null);

  const loadItemDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await itemsApi.getById(id);
      setItem(data.item);
      setTransactions(data.transactions || []);
      setActiveCheckouts(data.activeCheckouts || []);
    } catch (err) {
      setError(err.message || 'Failed to load item details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadItemDetail();
  }, [loadItemDetail]);

  async function handleDelete() {
    if (!item) return;
    if (!window.confirm(`Delete "${item.name}" (${item.sku})?`)) {
      return;
    }
    setError('');
    try {
      await itemsApi.remove(item._id);
      navigate('/items');
    } catch (err) {
      setError(err.message || 'Failed to delete item');
    }
  }

  async function handleReturnCheckout(checkout) {
    setReturningId(checkout._id);
    setError('');
    setBanner('');
    try {
      await checkoutsApi.returnCheckout(checkout._id);
      setBanner(`Checked in ${checkout.quantity} unit(s) from ${checkout.borrowerName}.`);
      await loadItemDetail();
    } catch (err) {
      setError(err.message || 'Failed to return checkout');
    } finally {
      setReturningId(null);
    }
  }

  if (loading && !item) {
    return (
      <div className="card">
        <div className="empty-state">Loading item details...</div>
      </div>
    );
  }

  if (!item) {
    return (
      <div>
        <Link to="/items" className="breadcrumb">
          <ArrowLeft size={15} /> Back to Inventory
        </Link>
        <div className="alert alert-danger">{error || 'Item not found.'}</div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/items" className="breadcrumb">
        <ArrowLeft size={15} /> Back to Inventory
      </Link>

      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">{item.name}</h1>
            <StockStatusBadge quantity={item.quantity} reorderLevel={item.reorderLevel} />
          </div>
          <p className="page-subtitle mono">SKU: {item.sku}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setShowEditModal(true)}>
            <Pencil size={15} /> Edit Item
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {banner && <div className="alert alert-success">{banner}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="detail-meta-grid">
          <div>
            <div className="meta-label">Available Quantity</div>
            <div className="meta-val tabular" style={{ fontSize: '1.35rem' }}>
              {item.quantity}
            </div>
          </div>
          <div>
            <div className="meta-label">Reorder Level</div>
            <div className="meta-val tabular">{item.reorderLevel}</div>
          </div>
          <div>
            <div className="meta-label">Category</div>
            <div className="meta-val">{item.category}</div>
          </div>
          <div>
            <div className="meta-label">Location</div>
            <div className="meta-val">{item.location}</div>
          </div>
          <div>
            <div className="meta-label">Last Updated</div>
            <div className="meta-val" style={{ fontSize: '0.92rem' }}>
              {formatDateTime(item.updatedAt)}
            </div>
          </div>
        </div>
      </div>

      <div className="two-col-grid" style={{ marginBottom: 20 }}>
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Adjust Stock</h2>
          </div>
          <div className="card-body">
            <StockAdjustForm
              item={item}
              onAdjusted={({ item: updated, transaction }) => {
                setBanner(
                  `Recorded stock ${transaction.type} of ${transaction.quantity}. Available stock is now ${updated.quantity}.`
                );
                loadItemDetail();
              }}
            />
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Check Out Item</h2>
          </div>
          <div className="card-body">
            <CheckoutForm
              fixedItem={item}
              onCreated={({ checkout, item: updated }) => {
                setBanner(
                  `Checked out ${checkout.quantity} unit(s) to ${checkout.borrowerName}. Available stock: ${updated.quantity}.`
                );
                loadItemDetail();
              }}
            />
          </div>
        </section>
      </div>

      {activeCheckouts.length > 0 && (
        <section className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <h2 className="card-title">Active Checkouts ({activeCheckouts.length})</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Qty</th>
                  <th>Checked Out</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {activeCheckouts.map((checkout) => {
                  const overdue = new Date(checkout.dueDate) < new Date();
                  return (
                    <tr key={checkout._id} className={overdue ? 'row-overdue' : ''}>
                      <td>{checkout.borrowerName}</td>
                      <td className="tabular">{checkout.quantity}</td>
                      <td>{formatDateTime(checkout.checkedOutAt)}</td>
                      <td>{formatDateTime(checkout.dueDate)}</td>
                      <td>
                        <CheckoutStatusBadge checkout={checkout} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={returningId === checkout._id}
                          onClick={() => handleReturnCheckout(checkout)}
                        >
                          {returningId === checkout._id ? 'Returning...' : 'Check In'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Stock History ({transactions.length})</h2>
        </div>
        {transactions.length === 0 ? (
          <div className="empty-state">No stock movements recorded yet for this item.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Reason / Note</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => {
                  const isPositive = tx.type === 'in' || tx.type === 'checkin';
                  return (
                    <tr key={tx._id}>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td>
                        <TransactionTypeBadge type={tx.type} />
                      </td>
                      <td
                        className="tabular"
                        style={{
                          fontWeight: 700,
                          color: isPositive ? 'var(--success)' : 'var(--danger)',
                        }}
                      >
                        {isPositive ? `+${tx.quantity}` : `-${tx.quantity}`}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{tx.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showEditModal && (
        <ItemFormModal
          item={item}
          onClose={() => setShowEditModal(false)}
          onSaved={() => {
            setShowEditModal(false);
            setBanner('Item details updated.');
            loadItemDetail();
          }}
        />
      )}
    </div>
  );
}
