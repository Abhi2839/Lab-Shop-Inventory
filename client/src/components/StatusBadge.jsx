export function StockStatusBadge({ quantity, reorderLevel }) {
  if (quantity <= 0) {
    return <span className="badge badge-danger">Out of Stock</span>;
  }
  if (quantity <= reorderLevel) {
    return <span className="badge badge-warning">Low Stock</span>;
  }
  return <span className="badge badge-success">In Stock</span>;
}

export function CheckoutStatusBadge({ checkout }) {
  if (checkout.returnedAt) {
    return <span className="badge badge-neutral">Returned</span>;
  }
  if (checkout.isOverdue || new Date(checkout.dueDate) < new Date()) {
    return <span className="badge badge-danger">Overdue</span>;
  }
  return <span className="badge badge-info">Checked Out</span>;
}

export function TransactionTypeBadge({ type }) {
  const labels = {
    in: { text: 'Stock In', cls: 'badge-success' },
    out: { text: 'Stock Out', cls: 'badge-danger' },
    checkout: { text: 'Check Out', cls: 'badge-warning' },
    checkin: { text: 'Check In', cls: 'badge-info' },
  };
  const cfg = labels[type] || { text: type, cls: 'badge-neutral' };
  return <span className={`badge ${cfg.cls}`}>{cfg.text}</span>;
}
