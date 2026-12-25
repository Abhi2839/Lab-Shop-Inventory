# Shop & Lab Inventory Manager

A full-stack web application and REST API for small shops and labs to manage inventory items, track stock movements with audit history, and handle check-outs/check-ins with due-date tracking—replacing error-prone spreadsheets.

See [plan.md](./plan.md) for the full project architecture and 3-day execution roadmap.

---

## Core Features

- **Item Management:** Add, edit, and delete inventory items (`name`, `sku`, `category`, `quantity`, `location`, `reorderLevel`).
- **Stock Adjustments:** Record stock-in and stock-out movements with a reason (`note`), while preventing `quantity` from dropping below zero.
- **Check-Out & Check-In:** Check items out to a borrower with a due date and check them back in upon return.
- **Dashboard:** View low-stock items, overdue checkouts, recent stock movements, and summary counts at a glance.
- **Search & Filtering:** Search by name or SKU and filter by category, location, stock status, or low-stock threshold.

---

## Tech Stack & Project Structure

- **Frontend (`client/`):** React, Vite, React Router, Lucide icons, `fetch` API service layer
- **Backend (`server/`):** Node.js, Express (`config`, `models`, `routes`, `controllers`, `services`, `middleware`, `utils`, `tests`)
- **Database:** MongoDB with Mongoose
- **Validation & Errors:** `express-validator` with a single centralized JSON error handler
- **Testing:** Jest + Supertest + `mongodb-memory-server` (unit & API integration tests) plus a manual UI test script

```text
.
├── client/
│   ├── src/
│   │   ├── api/            # Fetch API client (items, checkouts, dashboard)
│   │   ├── components/     # Layout, modals, forms, status badges
│   │   ├── pages/          # Dashboard, Inventory, Item Detail, Checkouts
│   │   ├── styles/         # Global responsive CSS
│   │   └── utils/          # Date & formatting helpers
│   ├── package.json
│   └── vite.config.js      # Proxies /api to http://localhost:5000
├── server/
│   ├── config/             # MongoDB connection & demo seed script
│   ├── controllers/        # Route controllers
│   ├── middleware/         # Request validation & centralized error handler
│   ├── models/             # Item, Transaction, Checkout schemas
│   ├── routes/             # Express routers & express-validator rules
│   ├── services/           # Atomic stock & checkout/return operations
│   ├── tests/              # Unit & Jest/Supertest API integration tests
│   ├── utils/              # AppError & pure domain validation rules
│   ├── app.js              # Express application export
│   ├── server.js           # HTTP server & DB bootstrap
│   └── package.json
├── docker-compose.yml      # Optional local MongoDB 7 container
├── package.json            # Root convenience scripts
├── plan.md                 # Project & architecture plan
└── README.md
```

---

## Data Models (MongoDB via Mongoose)

| Model | Fields | Notes |
| :--- | :--- | :--- |
| **Item** | `name`, `sku` (unique), `category`, `location`, `quantity` (`>= 0`), `reorderLevel` (`>= 0`), `timestamps` | Low stock when `quantity <= reorderLevel` |
| **Transaction** | `item` (ref `Item`), `type` (`in` \| `out` \| `checkout` \| `checkin`), `quantity`, `note`, `createdAt` | Immutable audit log written on every quantity change |
| **Checkout** | `item` (ref `Item`), `borrowerName`, `quantity`, `checkedOutAt`, `dueDate`, `returnedAt` (nullable) | Open while `returnedAt === null`; overdue when `dueDate < now` |

All quantity changes use conditional atomic `$inc` updates (e.g., matching `{ _id, quantity: { $gte: amount } }` on stock-out and checkouts) with compensating rollback guards so stock counts remain accurate under concurrent requests.

---

## API Endpoints (Express)

### Items
- `GET /api/items?search=&category=&location=&status=&lowStock=true` — List items with search, filters, and available filter options
- `POST /api/items` — Create a new item (`sku` required and unique; logs initial `'in'` transaction when `quantity > 0`)
- `GET /api/items/:id` — Get item details, stock transaction history, and active checkouts
- `PUT /api/items/:id` — Update item details (any quantity delta is applied atomically and logged)
- `DELETE /api/items/:id` — Delete an item (blocked with `409` if open checkouts exist)

### Stock Adjustments
- `POST /api/items/:id/stock` — Adjust stock with `{ type, quantity, note }` (`type`: `'in'` or `'out'`)

### Checkouts
- `POST /api/checkouts` — Check out an item to a borrower with a `dueDate` after `checkedOutAt`
- `PATCH /api/checkouts/:id/return` — Return/check in an open checkout and restore stock
- `GET /api/checkouts?overdue=true&status=` — List checkouts (`open`, `overdue`, `returned`)

### Dashboard
- `GET /api/dashboard` — Retrieve summary counts, low-stock items, overdue checkouts, and recent transactions

### Validation & Conflict Rules
- `sku` is required and unique (`409 DUPLICATE_SKU` on duplicate).
- `quantity` and `reorderLevel` must be non-negative integers; stock adjustment and checkout quantities must be positive integers (`400 VALIDATION_ERROR`).
- Stock-out and checkouts exceeding available quantity return **`409 Conflict`** (`INSUFFICIENT_STOCK`) with a clear message.
- `dueDate` must be strictly after `checkedOutAt` (`400 VALIDATION_ERROR`).
- Returns only apply to open checkouts (`returnedAt === null`); repeat returns fail with **`409 Conflict`** (`CHECKOUT_ALREADY_RETURNED`).

---

## Frontend Pages (React)

- **Dashboard (`/`):** Summary cards (`Total Items`, `Low Stock Items`, `Active Checkouts`, `Overdue Checkouts`), low-stock alerts table, overdue checkouts with quick `Check In`, and recent movements.
- **Inventory List (`/items`):** Search bar, category/location/status/low-stock filters synced to URL params, low-stock/out-of-stock badges, add/edit/delete, and quick stock/checkout actions.
- **Item Detail (`/items/:id`):** Item specs, inline stock-in/stock-out and checkout forms, active checkouts, and chronological `Transaction` history.
- **Checkouts (`/checkouts`):** Status tabs (`All`, `Open`, `Overdue`, `Returned`), overdue row highlighting, new checkout modal, and one-click `Check In`.

---

## Local Setup & Running

### Prerequisites
- Node.js v18+
- MongoDB (either Docker `docker compose up -d`, local MongoDB, or the built-in in-memory demo mode)

### Install Dependencies
```bash
npm run install:all
```

### Option A — Quick Start (Zero External MongoDB Setup)
Start both the seeded in-memory API server (`http://localhost:5000`) and the React + Vite frontend (`http://localhost:5173`) in a single terminal:
```bash
npm run dev
```
Or start them in two separate terminals:
```bash
npm run dev:server:memory
npm run dev:client
```
Open `http://localhost:5173`.

### Option B — Persistent MongoDB (Docker or Local Instance)
1. Start MongoDB (`docker compose up -d` or your local `mongod` service).
2. Configure `server/.env` from `server/.env.example`:
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/inventory_manager
   CLIENT_ORIGIN=http://localhost:5173
   ```
3. (Optional) Seed sample data:
   ```bash
   npm run seed --prefix server
   ```
4. Run the backend and frontend:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

---

## Testing

### Unit & API Integration Tests (Jest + Supertest)
```bash
npm test
```
Or from `server/`:
```bash
npm test --prefix server
```

Coverage includes:
- **Unit tests (`server/tests/unit/inventoryRules.test.js`):** Strict integer parsing, inclusive low-stock threshold checks, stock adjustment validation, due-date validation, and overdue detection.
- **API tests (`server/tests/api/inventory.api.test.js`):** Validation errors (`400`), duplicate SKU (`409`), filtering/search, `409` stock-out conflict + concurrent race check, checkout validation, overdue filtering, return flow + double-return `409` guard, and dashboard metrics.

### Production Build Check
```bash
npm run build:client
```

### Manual UI Test Script
1. **Items CRUD:** On **Inventory**, click **Add Item**, fill name/SKU/category/location/quantity/reorder level, and submit. Edit the item and confirm changes persist; delete a test item with no open checkouts.
2. **Stock In / Out & 409 Guardrail:** Open an item's **Item Detail** page, record a **Stock In** with a note, and verify the stock history updates. Switch to **Stock Out**, enter a quantity larger than available stock, submit, and confirm the `409` error banner appears without quantity going negative. Record a valid **Stock Out** down to `<= reorderLevel` and verify the **Low Stock** badge appears.
3. **Checkout, Overdue Highlighting & Return:** Check out units to a borrower with a valid future due date and verify stock decrements. Check the **Checkouts** page (and **Overdue** tab/Dashboard) for overdue highlighting, then click **Check In** and confirm stock restores and status becomes **Returned**.
4. **Search & Filters:** Filter **Inventory** by name/SKU search, category, location, status, and **Low Stock Only**, confirming matching results update accurately.

---

## Known Limitations

- **No authentication:** There are no user accounts, login flows, or role-based access controls.
- **Single-location quantities per item:** Each item tracks one `location` string and one total `quantity` rather than splitting stock across multiple warehouses or bins.
- **No barcode scanning:** SKU entry and lookup rely on manual text input/search without camera or hardware scanner support.
