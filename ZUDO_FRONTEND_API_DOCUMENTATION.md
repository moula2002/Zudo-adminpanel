# Updated Backend Routes — Strict Location & Pincode-Based Commission

Only the backend endpoints modified in `Zudo-server/server` for strict Location & Pincode-based commission isolation are listed below.

> **Headers Used by Middleware (`middleware/tenant.js` & `routes/products.js`)**:
> - `Authorization: Bearer <token>` (required on `protect` routes)
> - `x-location` or `x-tenant-id` (Location `_id`, `dbName` like `zudo-bengaluru`, city slug, or `global`) — *Note: `x-location-id` is not read by `tenantMiddleware`*
> - `x-pincode` (delivery pincode, e.g. `560091`)

---

## 1. Commissions ([routes/commissions.js](file:///d:/Office%20Projects/Zudo-server/server/routes/commissions.js))

### 1.1 `GET /api/commissions`
- **Auth**: `protect` (`Authorization: Bearer <token>`)
- **Headers**: `x-location` or `x-tenant-id` (`<locationId | dbName | global>`)
- **Query Params**:
  - `locationId` (optional if branch header is set; overrides global scope via `resolveLocationContext`)
  - `pincode` (optional; filters to exact pincode when provided and not `"all"`)
  - `pincodes` (optional comma-separated list, e.g. `560091,560092,560005`; filters to `$in` list when provided)
- **What Changed**: Resolves exact tenant DB via `resolveLocationContext()`, filters by `{ pincode }` when specified, and enriches rules with `locationId` and `locationName`. Returns `404` if `locationId` is invalid/inactive.

### 1.2 `GET /api/commissions/category/:categoryId`
- **Auth**: `protect`
- **Headers**: `x-location` or `x-tenant-id`
- **Query Params**:
  - `locationId` (optional)
  - `pincode` (optional exact pincode filter)
  - `pincodes` (optional comma-separated pincode list filter)
- **What Changed**: Resolves the specific tenant DB and returns only rules matching `{ categoryId, pincode }` in that branch DB. Returns `404` if location is invalid/inactive.

### 1.3 `PUT /api/commissions/category/:categoryId`
- **Auth**: `protect`
- **Headers**: `x-location` or `x-tenant-id`
- **Request Body** (supports single `pincode` or multi-select `pincodes: string[]`):
  ```json
  {
    "locationId": "6a02e13efa980a3ffed4113b",
    "pincodes": ["560091", "560092"],
    "commissions": [
      {
        "unit": "pcs",
        "commissionType": "percentage",
        "commissionValue": 6,
        "pincode": "560091"
      },
      {
        "unit": "pcs",
        "commissionType": "percentage",
        "commissionValue": 6,
        "pincode": "560092"
      }
    ]
  }
  ```
  *(Pass `"pincode": "560091"` for single pincode, or `"pincodes": ["560091", ...]` for multiple/all pincodes; pass `"commissions": []` to delete all rules for the specified pincode(s) only.)*
- **Validation & What Changed**:
  - Requires a specific active branch `locationId` (`400` if global/missing, `403` if branch admin targets another branch, `404` if location or category not found in that tenant DB).
  - Validates `pincode` and every `commissions[i].pincode` against active registered pincodes for that location (`getActivePincodesForLocation()`); rejects blank, `"All"`, unregistered, or mismatched pincodes (`400`).
  - Validates `unit`, `commissionType` (`"flat" | "percentage"`), and `commissionValue >= 0` (`400`).
  - Deletes and inserts strictly within `{ categoryId, pincode }` on that single tenant DB.
  - Recalculates only that category's products on that tenant connection via `applyCommissionToAllProducts(req, { categoryId, connection, locationDoc })`.
- **Success Response (`200`)**: `{ message, locationId, locationName, pincode, commissions, updatedCount, logs }`

---

## 2. Products ([routes/products.js](file:///d:/Office%20Projects/Zudo-server/server/routes/products.js))

All four routes below resolve location + pincode via `resolveProductRequestContext()` (`x-location`/`x-tenant-id` -> `req.headers['x-pincode'] || req.query.pincode || req.body?.pincode` -> logged-in customer address pincode fallback) and run `findCategoryCommission` / `applyCommission` with `{ strictPincode: true, locationId }`. Missing, invalid, or unmatched pincodes strictly return `0` commission.

### 2.1 `GET /api/products`
- **Auth**: Optional (`Authorization: Bearer <token>`)
- **Headers**: `x-location` / `x-tenant-id`, `x-pincode`, optional `x-portal` (`B2B` / `B2C`)
- **Query Params**: `pincode`, `locationId`, `sellerId`
- **What Changed**: Extracts and validates pincode per location (both single-tenant and Global Access), filters commissions to canonical `locationId`, and applies `applyCommission(..., { strictPincode: true, locationId })`.

### 2.2 `GET /api/products/:id`
- **Auth**: Optional (`Authorization: Bearer <token>`)
- **Headers**: `x-location` / `x-tenant-id`, `x-pincode`
- **Query Params**: `pincode`, `locationId`
- **What Changed**: Uses `resolveProductRequestContext(req, productConn, product.locationId)` so `req.locationId` resolves to canonical Location ObjectId, loads commissions from `productConn`, and calls `applyCommission(product, commissions, validatedPincode, { strictPincode: true, locationId })`.

### 2.3 `POST /api/products/calculate-pricing` *(alias: `POST /api/products/calculate-price`)*
- **Auth**: Optional (`Authorization: Bearer <token>`)
- **Headers**: `x-location` / `x-tenant-id`, `x-pincode`
- **Request Body**: `{ "productId": "...", "quantity": 2, "variantSize": null, "pincode": "560091", "isB2B": false }`
- **What Changed**: Resolves canonical `locationId` and validated `pincode`, queries `findCategoryCommission(..., { strictPincode: true, locationId })`, defaults to `0` (`flat`) when no rule matches (`560005` / unregistered), and returns `calculatePricingBreakdown(...)`.

### 2.4 `GET /api/products/:id/pricing`
- **Auth**: Optional (`Authorization: Bearer <token>`)
- **Headers**: `x-location` / `x-tenant-id`, `x-pincode`
- **Query Params**: `quantity` / `orderedQuantity`, `pincode`, `variantSize`, `isB2B` / `role`, `isGstInclusive`
- **What Changed**: Resolves `resolveProductRequestContext(req)`, runs `findCategoryCommission(..., { strictPincode: true, locationId })`, defaults to `0` (`flat`) when unmatched, and returns `calculatePricingBreakdown(...)`.

---

## 3. Orders ([routes/orders.js](file:///d:/Office%20Projects/Zudo-server/server/routes/orders.js))

All order creation/editing endpoints below validate `shippingAddress.pincode` via `resolveOrderLocationAndPincode(req, shippingAddress?.pincode)` and use `findCategoryCommission(..., { strictPincode: true, locationId })`. When `commRule` is `null`, commission is strictly `0` (all stale fallbacks to `rawBasePriceObj.commissionValue` / `enrichedProduct.commissionValue` were removed).

### 3.1 `POST /api/orders` *(and `POST /api/orders/delivery-quote`, `POST /api/sales/b2b-orders` via `handleCreateOrder`)*
- **Auth**: `protect`
- **Headers**: `Authorization: Bearer <token>`, `x-location` / `x-tenant-id`
- **Body Pincode Field**: `shippingAddress.pincode`
- **What Changed**: Validates `shippingAddress.pincode` against branch active pincodes, passes `{ strictPincode: true, locationId: orderLocationId }` into `applyCommission` and `findCategoryCommission`, and sets `commVal = commRule ? (Number(commRule.commissionValue) || 0) : 0`.

### 3.2 `POST /api/orders/admin/create`
- **Auth**: `protect` (Admin only)
- **Headers**: `Authorization: Bearer <token>`, `x-location` / `x-tenant-id`
- **Body Pincode Field**: `shippingAddress.pincode`
- **What Changed**: Uses `resolveOrderLocationAndPincode(req, shippingAddress?.pincode)`, enforces `{ strictPincode: true, locationId: adminOrderLocationId }`, and sets `commVal = commRule ? (Number(commRule.commissionValue) || 0) : 0`.

### 3.3 `PUT /api/orders/admin/:id/items`
- **Auth**: `protect` (Admin only)
- **Headers**: `Authorization: Bearer <token>`, `x-location` / `x-tenant-id`
- **Body Pincode Field**: `shippingAddress.pincode` (or existing `order.shippingAddress?.pincode`)
- **What Changed**: Uses `resolveOrderLocationAndPincode(req, order.shippingAddress?.pincode)`, enforces `{ strictPincode: true, locationId: editOrderLocationId }`, and sets `commVal = commRule ? (Number(commRule.commissionValue) || 0) : 0`. Existing unedited orders retain their saved snapshots.
