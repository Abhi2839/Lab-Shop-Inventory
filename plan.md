# Shop & Lab Inventory Manager — Project Plan

## 1. Problem Statement & Scope

Small shops and labs often track inventory in spreadsheets, making it hard to see what is running low, what is currently checked out, and what is overdue. This application provides a single web interface and API to manage inventory items, track stock adjustments with audit history, and handle item check-outs/check-ins with due-date tracking.

**Target stack:** React (Vite) + Node.js / Express + MongoDB (Mongoose) + Jest / Supertest.

---

## 2. System Architecture

### Repository Layout

```text
.
├── client/                     # React + Vite frontend
│   └── src/
│       ├── api/                # Centralized fetch/Axios API service layer
│       ├── components/         # Reusable UI components (badges, forms, tables, modals)
│       ├── pages/              # Dashboard, InventoryList, ItemDetail, Checkouts
│       └── App.jsx             # React Router setup & navigation shell
├── server/                     # Express backend
│   ├── config/                 # Environment & MongoDB connection setup
│   ├── models/                 # Mongoose schemas (Item, Transaction, Checkout)
│   ├── routes/                 # Express routers + express-validator chains
│   ├── controllers/            # Request/response handling & business logic
│   ├── middleware/             # Validation error extractor & centralized JSON error handler
│   ├── tests/                  # Unit & Jest/Supertest API integration tests
│   └── app.js / server.js      # Express app export (for Supertest) & server entry point
└── plan.md
```

### Cross-Cutting Design Decisions

- **Validation:** `express-validator` rules attached per route, returning standardized `400 Bad Request` field error payloads.
- **Centralized Error Handling:** Single Express error middleware formatting all operational and unexpected errors into consistent JSON (e.g., `{ error: { code, message, details? } }`).
- **Atomic Stock Updates:** All stock mutations (`in`, `out`, `checkout`, `checkin`) use conditional atomic `$inc` updates (e.g., matching `{ _id, quantity: { $gte: amount } }` for decrements) and/or MongoDB transactions so concurrent requests never drive `quantity` below `0` or cause lost updates. Every quantity change writes a corresponding `Transaction` record.

---

## 3. Data Models (MongoDB via Mongoose)

### `Item`
| Field | Type / Constraints | Notes |
| :--- | :--- | :--- |
| `name` | `String`, required, trimmed | Display name of the item |
| `sku` | `String`, required, unique, trimmed | Unique stock keeping unit |
| `category` | `String`, required, trimmed | Used for filtering |
| `location` | `String`, required, trimmed | Storage bin, shelf, or room |
| `quantity` | `Number`, required, integer, `min: 0` | Current available on-hand quantity |
| `reorderLevel` | `Number`, required, integer, `min: 0` | Threshold for low-stock badge (`quantity <= reorderLevel`) |
| `timestamps` | `createdAt`, `updatedAt` | Managed automatically by Mongoose |

### `Transaction`
| Field | Type / Constraints | Notes |
| :--- | :--- | :--- |
| `item` | `ObjectId`, ref `'Item'`, required, indexed | Associated inventory item |
| `type` | `String`, enum `['in', 'out', 'checkout', 'checkin']`, required | Movement type |
| `quantity` | `Number`, required, integer, `min: 1` | Positive delta magnitude |
| `note` | `String`, trimmed, default `''` | Reason for adjustment or borrower/return reference |
| `createdAt` | `Date`, default `Date.now` | Immutable audit timestamp |

### `Checkout`
| Field | Type / Constraints | Notes |
| :--- | :--- | :--- |
| `item` | `ObjectId`, ref `'Item'`, required, indexed | Checked-out item |
| `borrowerName` | `String`, required, trimmed | Person responsible for returning the item |
| `quantity` | `Number`, required, integer, `min: 1` | Quantity checked out |
| `checkedOutAt` | `Date`, required, default `Date.now` | Checkout timestamp |
| `dueDate` | `Date`, required | Must be strictly after `checkedOutAt` |
| `returnedAt` | `Date`, nullable, default `null` | `null` while open; set on check-in |

---

## 4. API Contract (Express)

### Items
- `GET /api/items?search=&category=&location=&status=&lowStock=true`
  - Search by item `name` or `sku`; filter by `category`, `location`, `status` (e.g. `in-stock`, `low-stock`, `out-of-stock`), and `lowStock=true` (`quantity <= reorderLevel`).
- `POST /api/items`
  - Create an item. If initial `quantity > 0`, optionally record an initial `'in'` transaction for complete auditability.
- `GET /api/items/:id`
  - Fetch item details along with recent stock `Transaction` history (and active checkouts).
- `PUT /api/items/:id`
  - Update item metadata (`name`, `sku`, `category`, `location`, `reorderLevel`). Direct quantity overwrites should be disallowed or routed through stock adjustment to preserve audit history.
- `DELETE /api/items/:id`
  - Delete item (block with `409` if open checkouts exist, or clean up dependent records explicitly).

### Stock Adjustments
- `POST /api/items/:id/stock` with `{ type, quantity, note }`
  - `type`: `'in'` or `'out'`.
  - `quantity`: positive integer (`>= 1`).
  - `note`: reason for adjustment.
  - Atomically increments (`in`) or conditionally decrements (`out`, requiring `quantity >= requested`) and creates a `Transaction`.

### Checkouts
- `POST /api/checkouts` with `{ itemId, borrowerName, quantity, dueDate, checkedOutAt?, note? }`
  - Validates `dueDate > checkedOutAt` and available stock `>= quantity`.
  - Atomically decrements item `quantity`, creates `Checkout` (`returnedAt: null`), and logs a `'checkout'` `Transaction`.
- `PATCH /api/checkouts/:id/return` with optional `{ note? }`
  - Atomically sets `returnedAt` only where `returnedAt: null`.
  - Increments item `quantity` and logs a `'checkin'` `Transaction`.
- `GET /api/checkouts?overdue=true&status=`
  - Lists checkouts populated with item info; `overdue=true` filters `returnedAt: null` and `dueDate < now`.

### Dashboard
- `GET /api/dashboard`
  - Returns summary counts (`totalItems`, `lowStockCount`, `activeCheckoutsCount`, `overdueCount`) plus low-stock items and overdue checkouts lists for dashboard rendering.

---

## 5. Business & Validation Rules

1. **SKU Uniqueness:** `sku` is required and unique. Duplicate SKU creation/updates return `409 Conflict` with a clear message (handling MongoDB error code `11000`).
2. **Non-Negative Integers:** `Item.quantity` and `Item.reorderLevel` must be integers `>= 0`. Adjustment and checkout quantities must be integers `>= 1`.
3. **No Negative Stock (`409`):** Both stock-out (`POST /api/items/:id/stock` with `type: 'out'`) and checkouts (`POST /api/checkouts`) must fail with **`409 Conflict`** and a clear message (e.g., `"Insufficient stock: requested X, available Y"`) when requested quantity exceeds available `Item.quantity`.
4. **Due Date Constraint (`400`):** `dueDate` must be strictly after `checkedOutAt`.
5. **Open Checkout Return Only (`409`):** `PATCH /api/checkouts/:id/return` only succeeds when `returnedAt === null`. Attempting to return an already-returned checkout returns `409 Conflict` and must not modify stock.
6. **Complete Audit Trail:** Every stock change (`in`, `out`, `checkout`, `checkin`) creates a `Transaction` record.
7. **Consistent Error Responses:** Malformed ObjectIds, validation failures (`400`), missing resources (`404`), business rule conflicts (`409`), and server errors (`500`) all flow through one centralized error middleware.

---

## 6. Frontend Pages (React + Vite + React Router)

| Route | Page | Key Capabilities |
| :--- | :--- | :--- |
| `/` | **Dashboard** | Summary cards (total items, low-stock count, open & overdue checkouts), low-stock alerts table, overdue checkouts table with quick navigation/actions |
| `/items` | **Inventory List** | Search (name/SKU), filters (`category`, `location`, `status` / low-stock toggle), low-stock badges, create/edit/delete item workflows |
| `/items/:id` | **Item Detail** | Item specs, inline stock-in / stock-out form (with reason & 409 error display), quick checkout action, chronological `Transaction` history table |
| `/checkouts` | **Checkouts** | New checkout form, filter by open / overdue / returned, clear overdue highlighting (`dueDate < now && !returnedAt`), one-click Check In / Return action |

---

## 7. Testing Strategy

### Unit Tests (`server/tests/unit/`)
- Stock math & boundary validation (reject negative/non-integer quantities, reject stock-out exceeding available stock, low-stock threshold check `quantity <= reorderLevel`).
- Checkout business rules (due-date > checkout-date check, overdue calculation, open-vs-returned guard).

### API Integration Tests (`server/tests/api/` — Jest + Supertest)
- **Validation errors (`400`):** Missing required fields, negative or fractional `quantity`/`reorderLevel`, invalid `type`, `dueDate <= checkedOutAt`, invalid Mongo ObjectId.
- **Duplicate SKU (`409`):** Creating or updating an item with an existing `sku`.
- **Stock-out conflict (`409`):** Requesting `POST /api/items/:id/stock` (`type: 'out'`) with quantity greater than available stock returns `409`, leaves `Item.quantity` unchanged, and creates no `Transaction`.
- **Checkout & Return flow:**
  - `POST /api/checkouts` decrements `Item.quantity` and records a `'checkout'` transaction.
  - Checkout exceeding stock returns `409` and leaves quantity unchanged.
  - `PATCH /api/checkouts/:id/return` sets `returnedAt`, restores `Item.quantity`, and records a `'checkin'` transaction.
  - Repeat `PATCH /api/checkouts/:id/return` on the same checkout returns `409` and does not double-increment stock.
- **Dashboard & Filtering:** Verify `GET /api/items` filters (`search`, `category`, `location`, `status`, `lowStock`) and `GET /api/dashboard` counts.

### Manual UI Test Script
1. **Item Lifecycle:** Create a new item, verify it appears in Inventory List, edit its location/reorder level, and delete a test item.
2. **Stock In / Out & Guardrail:** Open an item, add stock (`in`) with a note, confirm history updates; attempt stock `out` larger than available quantity and confirm clear error banner without quantity dropping below zero; perform valid stock `out` down to `<= reorderLevel` and confirm low-stock badge appears.
3. **Checkout & Overdue Flow:** Check out units to a borrower with a valid future due date, verify available stock drops and item appears in Checkouts; verify past-due checkouts highlight as overdue and appear on Dashboard; click Return/Check In and verify stock restores and checkout status closes.
4. **Search & Filters:** Filter Inventory List by search keyword, category, location, and low-stock status, confirming expected items render.

---

## 8. 3-Day Execution Roadmap

### Day 1 — Backend Core, Schemas & API
- Initialize `server/` structure (`config`, `models`, `routes`, `controllers`, `middleware`, `tests`) and configure MongoDB connection + environment variables.
- Implement `Item`, `Transaction`, and `Checkout` Mongoose models with indexes and schema constraints.
- Build centralized error handler (`400`, `404`, `409`, `500`) and `express-validator` validation middleware.
- Implement Items CRUD (`GET/POST /api/items`, `GET/PUT/DELETE /api/items/:id`), atomic Stock Adjustment (`POST /api/items/:id/stock`), Checkouts (`POST /api/checkouts`, `PATCH /api/checkouts/:id/return`, `GET /api/checkouts`), and Dashboard (`GET /api/dashboard`).

### Day 2 — Automated Tests & Frontend Build
- Set up Jest + Supertest with an isolated test database (e.g., `mongodb-memory-server` or dedicated test DB).
- Write unit tests for stock/checkout logic and Supertest API tests covering validation errors, duplicate SKUs, `409` stock-out/checkout conflicts, return flow, and dashboard counts.
- Scaffold `client/` with Vite, React, React Router, and the API service module.
- Build the four core pages: **Dashboard**, **Inventory List**, **Item Detail**, and **Checkouts**, wired to live backend endpoints.

### Day 3 — Integration, Polish & Verification
- Refine UX: loading states, inline form validation, clear API conflict error banners (e.g., insufficient stock / invalid due date), empty states, and overdue/low-stock visual badges.
- Run full Jest + Supertest suite and execute the end-to-end manual UI test script against the running client + server.
- Document setup steps, API endpoints, test commands, and known limitations in `README.md`.

---

## 9. Known Limitations (To Document Explicitly)

- **No Authentication / Authorization:** No user accounts, login, or role-based permissions; all users share access to inventory and checkout actions.
- **Single-Location Quantity per Item:** Each item tracks one total `quantity` and one `location` string rather than splitting stock across multiple warehouses or bins under the same SKU.
- **No Barcode Scanning:** SKU lookup and entry are manual keyboard/search inputs without camera or hardware scanner integration.

---

## 10. Immediate Next Step

Start Day 1 by implementing the Mongoose schemas (`Item`, `Transaction`, `Checkout`), centralized error middleware, and `POST /api/items/:id/stock` with atomic `$inc` validation so concurrency and data-integrity rules are verified before building the rest of the routes and UI.
