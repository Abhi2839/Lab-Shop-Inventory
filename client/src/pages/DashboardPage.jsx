import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
} from 'lucide-react';
import { checkoutsApi, dashboardApi } from '../api/client';
import { StockStatusBadge, TransactionTypeBadge } from '../components/StatusBadge';
import { formatDate, formatDateTime, getDaysOverdue } from '../utils/formatters';

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBanner, setActionBanner] = useState('');
  const [returningId, setReturningId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.get();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleQuickReturn(checkout) {
    setReturningId(checkout._id);
    setActionBanner('');
    setError('');
    try {
      await checkoutsApi.returnCheckout(checkout._id);
      setActionBanner(
        `Checked in ${checkout.quantity}x ${checkout.item?.name || 'item'} from ${checkout.borrowerName}.`
      );
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Failed to return checkout');
    } finally {
      setReturningId(null);
    }
  }

  const summary = data?.summary || {
    totalItems: 0,
    totalUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    activeCheckoutsCount: 0,
    overdueCount: 0,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">
            Monitor low-stock alerts, active loans, and overdue returns across your shop or lab.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={loadDashboard} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <Link to="/items" className="btn btn-primary">
            Manage Inventory
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {actionBanner && <div className="alert alert-success">{actionBanner}</div>}

      <div className="stats-grid">
        <Link to="/items" className="stat-card clickable">
          <div>
            <div className="stat-label">Total Items</div>
            <div className="stat-value tabular">{summary.totalItems}</div>
            <div className="stat-meta tabular">{summary.totalUnits} total units on hand</div>
          </div>
          <span className="stat-icon primary">
            <Package size={20} />
          </span>
        </Link>

        <Link
          to="/items?lowStock=true"
          className={`stat-card clickable${summary.lowStockCount > 0 ? ' alert-warning' : ''}`}
        >
          <div>
            <div className="stat-label">Low Stock Items</div>
            <div className="stat-value tabular">{summary.lowStockCount}</div>
            <div className="stat-meta tabular">{summary.outOfStockCount} out of stock</div>
          </div>
          <span className="stat-icon warning">
            <AlertTriangle size={20} />
          </span>
        </Link>

        <Link to="/checkouts?status=open" className="stat-card clickable">
          <div>
            <div className="stat-label">Active Checkouts</div>
            <div className="stat-value tabular">{summary.activeCheckoutsCount}</div>
            <div className="stat-meta">Currently checked out</div>
          </div>
          <span className="stat-icon info">
            <Clock size={20} />
          </span>
        </Link>

        <Link
          to="/checkouts?status=overdue"
          className={`stat-card clickable${summary.overdueCount > 0 ? ' alert-danger' : ''}`}
        >
          <div>
            <div className="stat-label">Overdue Checkouts</div>
            <div className="stat-value tabular">{summary.overdueCount}</div>
            <div className="stat-meta">Needs follow-up</div>
          </div>
          <span className="stat-icon danger">
            <AlertTriangle size={20} />
          </span>
        </Link>
      </div>

      {loading && !data ? (
        <div className="card">
          <div className="empty-state">Loading dashboard metrics...</div>
        </div>
      ) : (
        <>
          <div className="two-col-grid" style={{ marginBottom: 20 }}>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <AlertTriangle size={17} color="var(--warning)" />
                  Low-Stock Alerts
                </h2>
                <Link to="/items?lowStock=true" className="item-link" style={{ fontSize: '0.86rem' }}>
                  View all <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
                </Link>
              </div>
              {data?.lowStockItems?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Location</th>
                        <th>Stock / Reorder</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStockItems.map((item) => (
                        <tr key={item._id}>
                          <td>
                            <Link to={`/items/${item._id}`} className="item-link">
                              {item.name}
                            </Link>
                            <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                              {item.sku}
                            </div>
                          </td>
                          <td>{item.location}</td>
                          <td className="tabular">
                            <strong>{item.quantity}</strong> / {item.reorderLevel}
                          </td>
                          <td>
                            <StockStatusBadge quantity={item.quantity} reorderLevel={item.reorderLevel} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <CheckCircle2 size={28} color="var(--success)" />
                  <div className="empty-state-title">All stock levels healthy</div>
                  <div>No items are currently at or below their reorder level.</div>
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Clock size={17} color="var(--danger)" />
                  Overdue Checkouts
                </h2>
                <Link to="/checkouts?status=overdue" className="item-link" style={{ fontSize: '0.86rem' }}>
                  View all <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
                </Link>
              </div>
              {data?.overdueCheckouts?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Borrower</th>
                        <th>Due</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.overdueCheckouts.map((checkout) => (
                        <tr key={checkout._id} className="row-overdue">
                          <td>
                            {checkout.item ? (
                              <Link to={`/items/${checkout.item._id}`} className="item-link">
                                {checkout.item.name}
                              </Link>
                            ) : (
                              'Unknown item'
                            )}
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              Qty: <strong className="tabular">{checkout.quantity}</strong>
                            </div>
                          </td>
                          <td>{checkout.borrowerName}</td>
                          <td>
                            <div>{formatDate(checkout.dueDate)}</div>
                            <span className="badge badge-danger" style={{ marginTop: 4 }}>
                              {getDaysOverdue(checkout.dueDate)}d overdue
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={returningId === checkout._id}
                              onClick={() => handleQuickReturn(checkout)}
                            >
                              {returningId === checkout._id ? 'Returning...' : 'Check In'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <CheckCircle2 size={28} color="var(--success)" />
                  <div className="empty-state-title">No overdue checkouts</div>
                  <div>Every open loan is within its due date.</div>
                </div>
              )}
            </section>
          </div>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Recent Stock Movements</h2>
            </div>
            {data?.recentTransactions?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Item</th>
                      <th>Movement</th>
                      <th>Qty</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.map((tx) => (
                      <tr key={tx._id}>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                          {formatDateTime(tx.createdAt)}
                        </td>
                        <td>
                          {tx.item ? (
                            <Link to={`/items/${tx.item._id}`} className="item-link">
                              {tx.item.name}
                            </Link>
                          ) : (
                            'Deleted item'
                          )}
                        </td>
                        <td>
                          <TransactionTypeBadge type={tx.type} />
                        </td>
                        <td className="tabular">
                          <strong>{tx.quantity}</strong>
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{tx.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">No stock transactions recorded yet.</div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
