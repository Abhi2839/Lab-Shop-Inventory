import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { checkoutsApi, itemsApi } from '../api/client';
import { CheckoutFormModal } from '../components/CheckoutFormModal';
import { CheckoutStatusBadge } from '../components/StatusBadge';
import { formatDateTime, getDaysOverdue } from '../utils/formatters';

const STATUS_TABS = [
  { key: '', label: 'All Checkouts' },
  { key: 'open', label: 'Open' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'returned', label: 'Returned' },
];

export function CheckoutsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter =
    searchParams.get('overdue') === 'true' ? 'overdue' : searchParams.get('status') || '';

  const [checkouts, setCheckouts] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [returningId, setReturningId] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);

  function selectTab(key) {
    if (key) {
      setSearchParams({ status: key }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }

  const loadCheckouts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params =
        statusFilter === 'overdue'
          ? { overdue: 'true' }
          : statusFilter
            ? { status: statusFilter }
            : {};
      const [checkoutData, itemData] = await Promise.all([
        checkoutsApi.list(params),
        itemsApi.list(),
      ]);
      setCheckouts(checkoutData.checkouts || []);
      setItems(itemData.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load checkouts');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadCheckouts();
  }, [loadCheckouts]);

  async function handleReturn(checkout) {
    setReturningId(checkout._id);
    setError('');
    setBanner('');
    try {
      const res = await checkoutsApi.returnCheckout(checkout._id);
      setBanner(
        `Returned ${checkout.quantity}x "${res.item?.name || 'item'}" from ${checkout.borrowerName}.`
      );
      await loadCheckouts();
    } catch (err) {
      setError(err.message || 'Failed to check in item');
    } finally {
      setReturningId(null);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Checkouts &amp; Returns</h1>
          <p className="page-subtitle">
            Track equipment loaned out to borrowers, monitor due dates, and check items back in.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={items.every((it) => it.quantity <= 0)}
            onClick={() => setShowNewModal(true)}
          >
            <Plus size={16} />
            New Checkout
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {banner && <div className="alert alert-success">{banner}</div>}

      <div className="card">
        <div className="card-header">
          <div className="tabs" role="tablist" aria-label="Filter checkouts">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key || 'all'}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                className={`tab-btn${statusFilter === tab.key ? ' active' : ''}`}
                onClick={() => selectTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span style={{ fontSize: '0.86rem', color: 'var(--text-soft)' }} className="tabular">
            {checkouts.length} record{checkouts.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading && checkouts.length === 0 ? (
          <div className="empty-state">Loading checkouts...</div>
        ) : checkouts.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No checkouts match this filter</div>
            <div>Create a new checkout or switch tabs to see other records.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Borrower</th>
                  <th>Qty</th>
                  <th>Checked Out</th>
                  <th>Due Date</th>
                  <th>Returned</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {checkouts.map((checkout) => {
                  const isOverdue = !checkout.returnedAt && new Date(checkout.dueDate) < new Date();
                  return (
                    <tr key={checkout._id} className={isOverdue ? 'row-overdue' : ''}>
                      <td>
                        {checkout.item ? (
                          <Link to={`/items/${checkout.item._id}`} className="item-link">
                            {checkout.item.name}
                          </Link>
                        ) : (
                          'Unknown item'
                        )}
                        {checkout.item?.sku && (
                          <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                            {checkout.item.sku}
                          </div>
                        )}
                      </td>
                      <td>
                        <strong>{checkout.borrowerName}</strong>
                      </td>
                      <td className="tabular">{checkout.quantity}</td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {formatDateTime(checkout.checkedOutAt)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{formatDateTime(checkout.dueDate)}</div>
                        {isOverdue && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--danger)', fontWeight: 600 }}>
                            {getDaysOverdue(checkout.dueDate)} day(s) overdue
                          </div>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {checkout.returnedAt ? formatDateTime(checkout.returnedAt) : '—'}
                      </td>
                      <td>
                        <CheckoutStatusBadge checkout={checkout} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!checkout.returnedAt ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={returningId === checkout._id}
                            onClick={() => handleReturn(checkout)}
                          >
                            <Check size={14} />
                            {returningId === checkout._id ? 'Returning...' : 'Check In'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-soft)' }}>Closed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showNewModal && (
        <CheckoutFormModal
          items={items.filter((it) => it.quantity > 0)}
          onClose={() => setShowNewModal(false)}
          onCreated={({ checkout, item }) => {
            setShowNewModal(false);
            setBanner(
              `Checked out ${checkout.quantity}x "${item.name}" to ${checkout.borrowerName}.`
            );
            loadCheckouts();
          }}
        />
      )}
    </div>
  );
}
