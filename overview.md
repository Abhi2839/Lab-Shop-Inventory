# Shop & Lab Inventory Manager — Project Overview

## 1. Purpose & Problem Statement

Small shops, makerspaces, and laboratories frequently track equipment and consumables in disconnected spreadsheets. Spreadsheets make it difficult to tell at a glance what items are running low, what gear is currently checked out, and which loans are overdue—and concurrent edits easily corrupt stock counts.

**Shop & Lab Inventory Manager** provides a unified web application and REST API to manage inventory items, log every stock movement with an audit reason, and track item check-outs and check-ins with due dates.

---

## 2. Core Capabilities

| Capability | Summary |
| :--- | :--- |
| **Inventory Item Management** | Create, view, edit, and delete items with `name`, unique `sku`, `category`, `location`, `quantity`, and `reorderLevel`. |
| **Stock In / Stock Out** | Record stock additions and removals with a `note` (reason). Prevents stock from ever dropping below `0` (`409 Conflict` when stock-out exceeds available quantity). |
| **Borrower Check-Out & Check-In** | Loan items to a `borrowerName` with a `dueDate` strictly after checkout time, highlight overdue loans, and restore stock with one-click return. |
| **Operations Dashboard** | Displays live counts (`totalItems`, `totalUnits`, `lowStockCount`, `outOfStockCount`, `activeCheckoutsCount`, `overdueCount`), low-stock alerts, overdue checkouts, and recent stock movements. |
| **Search & Multi-Facet Filtering** | Search by item name or SKU and filter by `category`, `location`, stock `status` (`in-stock`, `low-stock`, `out-of-stock`), or `lowStock=true`. |

---

## 3. Application Pages

| Route | Page | Primary Workflows |
| :--- | :--- | :--- |
| `/` | **Dashboard** (`DashboardPage.jsx`) | Summary metric cards linking to filtered views, low-stock items table, overdue checkouts table with one-click **Check In**, and recent stock transactions. |
| `/items` | **Inventory List** (`InventoryPage.jsx`) | Search bar, category/location/status/low-stock filters persisted in URL query params, stock status badges, and modals for Add/Edit Item, Adjust Stock, and Check Out. |
| `/items/:id` | **Item Detail** (`ItemDetailPage.jsx`) | Item specifications, inline **Adjust Stock** and **Check Out Item** forms, active checkouts table, and chronological `Transaction` audit history. |
| `/checkouts` | **Checkouts & Returns** (`CheckoutsPage.jsx`) | Status tabs (`All Checkouts`, `Open`, `Overdue`, `Returned`), overdue row highlighting with days-overdue badges, **New Checkout** modal, and **Check In** action. |

---

## 4. Technology Stack & Repository Layout

- **Frontend:** React 18, Vite 6, React Router 6, Lucide React icons, custom responsive CSS ([client/](./client))
- **Backend:** Node.js, Express 4, Mongoose 8, `express-validator` ([server/](./server))
- **Database:** MongoDB (supports local/Docker MongoDB via `MONGODB_URI` or zero-config `mongodb-memory-server` demo mode)
- **Testing:** Jest + Supertest + `mongodb-memory-server` (unit & API integration suites)

```text
.
├── client/
│   ├── src/
│   │   ├── api/client.js              # Fetch wrapper, ApiError, items/checkouts/dashboard APIs
│   │   ├── components/                # Layout, Modal, StatusBadge, ItemForm/StockAdjust/Checkout modals
│   │   ├── pages/                     # DashboardPage, InventoryPage, ItemDetailPage, CheckoutsPage
│   │   ├── styles/global.css          # Design tokens, tables, badges, modals, responsive layout
│   │   └── utils/formatters.js        # Date/time formatting & overdue day calculations
│   └── vite.config.js                 # Dev server (5173) + /api proxy with 503 unreachable handler
├── server/
│   ├── config/                        # db.js (Mongo/in-memory connection) & seed.js (demo dataset)
│   ├── controllers/                   # itemController, checkoutController, dashboardController
│   ├── middleware/                    # validate.js (express-validator) & errorHandler.js
│   ├── models/                        # Item, Transaction, Checkout Mongoose schemas
│   ├── routes/                        # itemRoutes, checkoutRoutes, dashboardRoutes
│   ├── services/inventoryService.js   # Atomic $inc stock mutations & checkout/return operations
│   ├── tests/                         # unit/inventoryRules.test.js & api/inventory.api.test.js
│   ├── utils/                         # AppError.js & pure inventoryRules.js helpers
│   ├── app.js                         # Express app, /api routes, and built client fallback
│   └── server.js                      # HTTP server bootstrap & graceful shutdown
├── scripts/dev.js                     # Unified launcher for backend + frontend in one terminal
├── docker-compose.yml                 # Local MongoDB 7 container
├── package.json                       # Root workspace scripts
├── design.md                          # Detailed technical & architectural design
├── plan.md                            # Original project specification & 3-day roadmap
└── README.md                          # Setup, API summary, and test guide
```

---

## 5. Quick Start & Commands

1. **Install dependencies** (once):
   ```bash
   npm run install:all
   ```
2. **Run in demo mode** (zero external MongoDB required — starts seeded in-memory MongoDB + Express on `:5000` and Vite on `:5173`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` (or `http://localhost:5000` when `client/dist` is built).
3. **Run with persistent MongoDB** (`docker compose up -d` or local `mongod`, configure `server/.env` from `server/.env.example`):
   ```bash
   npm run seed --prefix server
   npm run dev:server
   npm run dev:client
   ```
4. **Run automated tests & production build check:**
   ```bash
   npm test
   npm run build:client
   ```

---

## 6. Known Limitations

- **No authentication or authorization:** No user login, accounts, or role-based access control; any user with network access can manage inventory and checkouts.
- **Single-location quantity per item:** Each `Item` stores one `location` string and one total `quantity` rather than splitting stock across multiple bins or warehouses for the same SKU.
- **No barcode scanning:** SKU entry and lookup use manual text input and search without camera or hardware barcode scanner integration.
