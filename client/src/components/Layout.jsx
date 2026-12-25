import { NavLink } from 'react-router-dom';
import { ClipboardCheck, LayoutDashboard, Package, Wrench } from 'lucide-react';

export function Layout({ children }) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-icon" aria-hidden="true">
              <Wrench size={18} />
            </span>
            <span>Lab &amp; Shop Inventory</span>
          </NavLink>
          <nav className="nav-links" aria-label="Main Navigation">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <LayoutDashboard size={17} />
              Dashboard
            </NavLink>
            <NavLink
              to="/items"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Package size={17} />
              Inventory
            </NavLink>
            <NavLink
              to="/checkouts"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <ClipboardCheck size={17} />
              Checkouts
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="main-content">{children}</main>
    </div>
  );
}
