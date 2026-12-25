import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpDown, ClipboardPlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { itemsApi } from '../api/client';
import { CheckoutFormModal } from '../components/CheckoutFormModal';
import { ItemFormModal } from '../components/ItemFormModal';
import { StockStatusBadge } from '../components/StatusBadge';
import { StockAdjustModal } from '../components/StockAdjustModal';

export function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const location = searchParams.get('location') || '';
  const status = searchParams.get('status') || '';
  const lowStockOnly = searchParams.get('lowStock') === 'true';

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [items, setItems] = useState([]);
  const [filterOptions, setFilterOptions] = useState({ categories: [], locations: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [adjustingItem, setAdjustingItem] = useState(null);
  const [checkoutItem, setCheckoutItem] = useState(null);

  const updateFilter = useCallback(
    (key, value) => {
      const next = new URLSearchParams(searchParams);
      if (value === undefined || value === null || value === '' || value === false) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Sync local search input when URL search param is cleared externally (e.g., navbar click)
  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  // Debounce search input updates into URL query params
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchQuery) return undefined;
    const timer = setTimeout(() => {
      updateFilter('search', trimmed);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput, searchQuery, updateFilter]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await itemsApi.list({
        search: searchQuery,
        category,
        location,
        status,
        lowStock: lowStockOnly ? 'true' : '',
      });
      setItems(data.items);
      setFilterOptions(data.filters || { categories: [], locations: [] });
    } catch (err) {
      setError(err.message || 'Failed to load inventory items');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, category, location, status, lowStockOnly]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.name}" (${item.sku})? This removes its history too.`)) {
      return;
    }
    setError('');
    setBanner('');
    try {
      await itemsApi.remove(item._id);
      setBanner(`Deleted "${item.name}".`);
      await loadItems();
    } catch (err) {
      setError(err.message || 'Failed to delete item');
    }
  }

  function clearFilters() {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  }

  const hasFilters = Boolean(searchInput || searchQuery || category || location || status || lowStockOnly);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory</h1>
          <p className="page-subtitle">
            Search items, inspect stock thresholds, adjust quantities, and check out gear.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} />
            Add Item
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {banner && <div className="alert alert-success">{banner}</div>}

      <div className="card">
        <div className="filters-bar">
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="search"
              className="input"
              placeholder="Search by item name or SKU..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search inventory"
            />
          </div>

          <select
            className="select filter-select"
            value={category}
            onChange={(e) => updateFilter('category', e.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {filterOptions.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            className="select filter-select"
            value={location}
            onChange={(e) => updateFilter('location', e.target.value)}
            aria-label="Filter by location"
          >
            <option value="">All Locations</option>
            {filterOptions.locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            className="select filter-select"
            value={status}
            onChange={(e) => updateFilter('status', e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="in-stock">In Stock</option>
            <option value="low-stock">Low Stock</option>
            <option value="out-of-stock">Out of Stock</option>
          </select>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => updateFilter('lowStock', e.target.checked ? 'true' : '')}
            />
            Low Stock Only
          </label>

          {hasFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              Clear
            </button>
          )}
        </div>

        {loading && items.length === 0 ? (
          <div className="empty-state">Loading inventory...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No matching items found</div>
            <div>
              {hasFilters
                ? 'Try clearing or adjusting your active search and filters.'
                : 'Add your first item to begin tracking stock levels.'}
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <Link to={`/items/${item._id}`} className="item-link">
                        {item.name}
                      </Link>
                    </td>
                    <td className="mono">{item.sku}</td>
                    <td>{item.category}</td>
                    <td>{item.location}</td>
                    <td className="tabular">
                      <strong>{item.quantity}</strong>{' '}
                      <span style={{ color: 'var(--text-soft)', fontSize: '0.82rem' }}>
                        / min {item.reorderLevel}
                      </span>
                    </td>
                    <td>
                      <StockStatusBadge quantity={item.quantity} reorderLevel={item.reorderLevel} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Adjust stock"
                          onClick={() => setAdjustingItem(item)}
                        >
                          <ArrowUpDown size={14} />
                          Stock
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Check out item"
                          disabled={item.quantity === 0}
                          onClick={() => setCheckoutItem(item)}
                        >
                          <ClipboardPlus size={14} />
                          Check Out
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Edit item"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => setEditingItem(item)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Delete item"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => handleDelete(item)}
                        >
                          <Trash2 size={14} color="var(--danger)" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreateModal && (
        <ItemFormModal
          onClose={() => setShowCreateModal(false)}
          onSaved={(created) => {
            setShowCreateModal(false);
            setBanner(`Added "${created.name}" (${created.sku}).`);
            loadItems();
          }}
        />
      )}

      {editingItem && (
        <ItemFormModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSaved={(updated) => {
            setEditingItem(null);
            setBanner(`Updated "${updated.name}".`);
            loadItems();
          }}
        />
      )}

      {adjustingItem && (
        <StockAdjustModal
          item={adjustingItem}
          onClose={() => setAdjustingItem(null)}
          onAdjusted={({ item: updated }) => {
            setAdjustingItem(null);
            setBanner(`Updated stock for "${updated.name}" to ${updated.quantity}.`);
            loadItems();
          }}
        />
      )}

      {checkoutItem && (
        <CheckoutFormModal
          fixedItem={checkoutItem}
          onClose={() => setCheckoutItem(null)}
          onCreated={({ checkout, item: updated }) => {
            setCheckoutItem(null);
            setBanner(
              `Checked out ${checkout.quantity}x "${updated.name}" to ${checkout.borrowerName}.`
            );
            loadItems();
          }}
        />
      )}
    </div>
  );
}
