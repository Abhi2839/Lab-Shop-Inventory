# Shop & Lab Inventory Manager — Technical Design

## 1. System Architecture

The system follows a decoupled client-server architecture backed by MongoDB. During development, the Vite dev server (`:5173`) proxies `/api/*` requests to the Express API (`:5000`). When `client/dist/index.html` is present outside `NODE_ENV=test`, Express serves the built SPA directly while reserving `/api/*` exclusively for JSON endpoints.

```mermaid
flowchart LR
    Browser["Browser (React + Vite UI)"]
    Proxy["Vite Dev Proxy (:5173) / Static SPA"]
    Express["Express App (server/app.js :5000)"]
    Validators["express-validator + validateRequest"]
    Controllers["Controllers (items, checkouts, dashboard)"]
    Service["inventoryService.js (Atomic Updates)"]
    Models["Mongoose Models (Item, Transaction, Checkout)"]
    Mongo["MongoDB / MongoMemoryServer"]

    Browser --> Proxy
    Proxy -->|"/api/*"| Express
    Express --> Validators --> Controllers --> Service --> Models --> Mongo
    Controllers -->|Read queries| Models
```

---

## 2. Data Model & Schema Design

### Entity Relationships

```mermaid
erDiagram
    ITEM ||--o{ TRANSACTION : "logs movements"
    ITEM ||--o{ CHECKOUT : "loaned via"

    ITEM {
        ObjectId _id PK
        string name
        string sku UK
        string category
        string location
        int quantity
        int reorderLevel
        date createdAt
        date updatedAt
    }

    TRANSACTION {
        ObjectId _id PK
        ObjectId item FK
        string type "in | out | checkout | checkin"
        int quantity
        string note
        date createdAt
    }

    CHECKOUT {
        ObjectId _id PK
        ObjectId item FK
        string borrowerName
        int quantity
        date checkedOutAt
        date dueDate
        date returnedAt "nullable"
    }
```

### Schema Rules & Indexes

1. **`Item`** ([server/models/Item.js](./server/models/Item.js))
   - Required trimmed strings: `name` (max 160), `sku` (unique index, max 80), `category` (indexed, max 80), `location` (indexed, max 120).
   - Integer fields: `quantity` (`min: 0`, `Number.isInteger`), `reorderLevel` (`min: 0`, default `0`, `Number.isInteger`).
   - Virtuals exposed in JSON:
     - `isLowStock`: `quantity <= reorderLevel`.
     - `stockStatus`: `'out-of-stock'` (`quantity <= 0`), `'low-stock'` (`quantity <= reorderLevel`), or `'in-stock'`.
2. **`Transaction`** ([server/models/Transaction.js](./server/models/Transaction.js))
   - References `Item` (`item`, indexed), `type` enum `['in', 'out', 'checkout', 'checkin']`, positive integer `quantity` (`min: 1`), `note` (default `''`, max 500), immutable `createdAt`.
   - Compound index `{ item: 1, createdAt: -1 }` optimizes item detail history queries.
3. **`Checkout`** ([server/models/Checkout.js](./server/models/Checkout.js))
   - References `Item` (`item`, indexed), `borrowerName` (trimmed, max 120), positive integer `quantity` (`min: 1`), `checkedOutAt`, `dueDate` (schema validator requires `dueDate > checkedOutAt`), nullable `returnedAt` (indexed, default `null`).
   - Virtuals: `isOverdue` (`!returnedAt && dueDate < now`) and `status` (`'returned' | 'overdue' | 'open'`).
   - Compound index `{ returnedAt: 1, dueDate: 1 }` accelerates overdue filter and dashboard aggregation queries.

---

## 3. Atomicity, Concurrency & Audit Trail

Multi-document MongoDB ACID transactions require a replica set (`mongos`/replSet) and throw `Transaction numbers are only allowed on a replica set member` on standalone `mongod` instances (including single-node `mongodb-memory-server` and default local containers). To remain **atomic on both standalone MongoDB and replica sets**, [server/services/inventoryService.js](./server/services/inventoryService.js) uses conditional atomic single-document predicates combined with compensating rollbacks:

1. **Stock Out & Checkout Decrements (`decrementItemStock`)**
   - Executes `Item.findOneAndUpdate({ _id: itemId, quantity: { $gte: amount } }, { $inc: { quantity: -amount } }, { new: true, runValidators: true })`.
   - Because MongoDB evaluates the filter predicate (`quantity >= amount`) and `$inc` atomically per document, concurrent stock-out or checkout requests cannot drive `quantity` below `0`.
   - If `findOneAndUpdate` returns `null`, a follow-up read distinguishes missing items (`404 NOT_FOUND`) from insufficient stock (`409 INSUFFICIENT_STOCK`).
2. **Checkout Creation (`createCheckoutRecord`)**
   - Validates `dueDate > checkedOutAt` via `validateCheckoutDates` before touching inventory.
   - Atomically decrements item stock first, then creates the `Checkout` (`returnedAt: null`) and a `'checkout'` `Transaction`.
   - If creating the `Checkout` or `Transaction` fails, a compensating `$inc: { quantity }` restores the item's stock (and deletes any created `Checkout`).
3. **Checkout Return (`returnCheckoutRecord`)**
   - Claims the open checkout atomically with `Checkout.findOneAndUpdate({ _id: checkoutId, returnedAt: null }, { $set: { returnedAt } }, { new: true })`.
   - Concurrent or duplicate return calls fail to match `returnedAt: null` and return `409 CHECKOUT_ALREADY_RETURNED` (or `404` if missing), preventing double stock restoration.
   - Atomically increments `Item.quantity` and inserts a `'checkin'` `Transaction`; if downstream steps fail, `returnedAt` is rolled back to `null` (and stock reverted if needed).
4. **Stock Adjustments & Item Updates (`applyStockAdjustment` / `itemController.js`)**
   - `POST /api/items/:id/stock` runs `incrementItemStock` or `decrementItemStock` and inserts an `'in'` or `'out'` `Transaction` (rolling back the `$inc` if transaction persistence fails).
   - `POST /api/items` logs an `'in'` transaction (`"Initial stock"`) whenever initial `quantity > 0`.
   - `PUT /api/items/:id` updates metadata first; if `quantity` is included and changed, it computes the delta and routes it through `applyStockAdjustment` (`"Adjusted via item edit"`) so every stock mutation stays audited.

---

## 4. Validation & Centralized Error Handling

### Pure Domain Rules ([server/utils/inventoryRules.js](./server/utils/inventoryRules.js))
- `parseStrictInt(value, { min })`: rejects `null`, `undefined`, booleans, floats, empty/whitespace strings, and values `< min`.
- `canAdjustStock(availableQuantity, type, amount)`: validates `'in' | 'out'`, positive integer quantity, and `409` on stock-out overflow.
- `validateCheckoutDates(checkedOutAt, dueDate)`: enforces valid dates with `dueDate > checkedOutAt`.
- `isCheckoutOverdue(checkout, now)` and `escapeRegex(value)` for safe case-insensitive search queries.

### Request Pipeline ([validate.js](./server/middleware/validate.js) & [errorHandler.js](./server/middleware/errorHandler.js))
All routes attach `express-validator` rules followed by `validateRequest`, and wrap async controllers in `asyncHandler`. Errors normalize into a single JSON structure:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Insufficient stock for \"Beaker\": requested 5, available 3",
    "details": [{ "field": "...", "message": "..." }]
  }
}
```

| Condition | HTTP Status | Error `code` |
| :--- | :--- | :--- |
| Request validation / Mongoose `ValidationError` / invalid ObjectId (`CastError`) | `400` | `VALIDATION_ERROR` / `INVALID_ID` |
| Missing item, checkout, or unmatched `/api/*` route | `404` | `NOT_FOUND` |
| Duplicate `sku` (`11000`) | `409` | `DUPLICATE_SKU` |
| Stock-out or checkout exceeding `Item.quantity` | `409` | `INSUFFICIENT_STOCK` |
| Returning a checkout where `returnedAt !== null` | `409` | `CHECKOUT_ALREADY_RETURNED` |
| Deleting an item with open checkouts | `409` | `OPEN_CHECKOUTS_EXIST` |
| Unhandled exception | `500` | `INTERNAL_ERROR` |
| Vite proxy connection failure (`ECONNREFUSED` to backend) | `503` | `BACKEND_UNREACHABLE` |

---

## 5. API Endpoints Summary

- **`GET /api/health`** — Health probe (`{ status: 'ok' }`).
- **`GET /api/items?search=&category=&location=&status=&lowStock=true`** — Returns `{ items, total, filters: { categories, locations } }`. `search` matches `name` or `sku` (regex-escaped, case-insensitive); `status` filters `'in-stock'`, `'low-stock'` (`quantity > 0 && quantity <= reorderLevel`), or `'out-of-stock'` (`quantity === 0`); `lowStock=true` filters `quantity <= reorderLevel`.
- **`POST /api/items`** — Validates all required item fields and non-negative integers; creates `Item` and initial `'in'` `Transaction` if `quantity > 0`.
- **`GET /api/items/:id`** — Returns `{ item, transactions, activeCheckouts }` (latest 100 transactions, open checkouts sorted by `dueDate`).
- **`PUT /api/items/:id`** — Updates metadata and applies any `quantity` delta atomically with a `Transaction`.
- **`DELETE /api/items/:id`** — Blocks with `409` if open checkouts exist; otherwise deletes item plus dependent `Transaction` and returned `Checkout` records.
- **`POST /api/items/:id/stock`** — Validates `{ type: 'in'|'out', quantity >= 1, note? }`; returns `{ item, transaction }`.
- **`GET /api/checkouts?overdue=true&status=&itemId=`** — Populates `item` fields and returns `{ checkouts, total }`.
- **`POST /api/checkouts`** — Accepts `{ itemId` (or `item`), `borrowerName, quantity >= 1, dueDate, checkedOutAt?, note? }`; returns `201` `{ checkout, item, transaction }`.
- **`PATCH /api/checkouts/:id/return`** — Marks checkout returned, restores stock, logs `'checkin'` transaction, returns `{ checkout, item, transaction }`.
- **`GET /api/dashboard`** — Executes parallel aggregations and queries returning `{ summary, lowStockItems, overdueCheckouts, recentTransactions }`.

---

## 6. Frontend Architecture

- **HTTP Client ([client/src/api/client.js](./client/src/api/client.js)):** `apiRequest` parses JSON errors into `ApiError(status, message, code, details)` so forms and pages surface server `400`/`409`/`503` feedback cleanly.
- **URL-Synced Filter State:** Both [InventoryPage.jsx](./client/src/pages/InventoryPage.jsx) and [CheckoutsPage.jsx](./client/src/pages/CheckoutsPage.jsx) derive active filters from `useSearchParams()`, ensuring links from the Dashboard (`/items?lowStock=true`, `/checkouts?status=overdue`) and navbar resets stay synchronized without stale React state.
- **Shared Forms Across Pages & Modals:** `StockAdjustForm` ([StockAdjustModal.jsx](./client/src/components/StockAdjustModal.jsx)) and `CheckoutForm` ([CheckoutFormModal.jsx](./client/src/components/CheckoutFormModal.jsx)) are rendered both inside modals (from Inventory / Checkouts) and inline on [ItemDetailPage.jsx](./client/src/pages/ItemDetailPage.jsx).
- **Resilient Local Dev Proxy ([client/vite.config.js](./client/vite.config.js)):** Proxies `/api` to `VITE_API_PROXY` (default `http://localhost:5000`) and emits a JSON `503` (`BACKEND_UNREACHABLE`) response if the API server is offline.

---

## 7. Testing Strategy & Trade-Offs

- **Unit Tests ([server/tests/unit/inventoryRules.test.js](./server/tests/unit/inventoryRules.test.js)):** 9 tests validating strict integer parsing, low-stock threshold inclusivity, stock-out conflict detection, due-date constraints, and overdue detection.
- **API Integration Tests ([server/tests/api/inventory.api.test.js](./server/tests/api/inventory.api.test.js)):** 13 Supertest tests running against a real `MongoMemoryServer` instance covering CRUD, `400` validation errors, `409` duplicate SKU, search/filter combinations, `409` stock-out rejection, concurrent `Promise.all` stock-out race safety, checkout/return/double-return flow, item delete protection, and dashboard aggregations.
- **Manual UI Verification:** End-to-end checks across item lifecycle, stock-out `409` banners, overdue highlighting, return stock restoration, and URL-synced filters (documented in [README.md](./README.md)).

### Trade-Offs & Known Limitations
- **No Authentication / RBAC:** Intentionally omitted for single-shop/lab simplicity; adding auth later only requires an auth middleware before `/api/*` routes and an actor reference on `Transaction`/`Checkout`.
- **Single-Location Quantities:** Modeling `location` and `quantity` directly on `Item` keeps CRUD and atomic `$inc` simple, at the cost of requiring separate SKU entries or schema refactoring for multi-bin stock splitting.
- **No Barcode Scanning:** SKU lookup assumes manual keyboard/search input; barcode scanner HID keyboard wedges work naturally in the search/SKU inputs, while camera-based scanning is not implemented.
