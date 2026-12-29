# Architecture and implementation decisions

## Request flow

```mermaid
flowchart LR
  Browser[Next.js / React] -->|REST + HttpOnly JWT cookie| API[FastAPI]
  API --> Auth[Authentication and RBAC]
  API --> Inventory[Products, stock, sales and alerts]
  API --> Forecast[ARIMA / Prophet / LSTM]
  API --> BI[Power BI embed and read-only data API]
  API --> AI[OpenAI Responses API]
  API --> Ledger[Web3.py adapter]
  Auth --> Mongo[(MongoDB Atlas)]
  Inventory --> Mongo
  Forecast --> Mongo
  BI --> Mongo
  AI --> Mongo
  Ledger --> Mongo
  BI --> PowerBI[Microsoft Power BI]
  AI --> OpenAI[OpenAI API]
  Ledger --> Ethereum[Ethereum-compatible network]
```

The API checks permissions and business scope. External integrations are isolated so unavailable AI, BI or blockchain services do not block ordinary inventory operations.

## Backend modules

- `auth`, `users`: JWT cookie session, password hashing, account profile and role administration.
- `products`, `inventory`, `sales`, `notifications`: inventory records, atomic sales/adjustments, movement history and low-stock notifications.
- `suppliers`, `purchase_orders`: supplier contacts, purchase order creation, partial/full receipts, stock movements and audit events.
- `forecasting`, `recommendations`: historical daily sales preparation, ARIMA/Prophet/LSTM comparison, MAE/RMSE and quantity-only stock suggestions.
- `reports`: current dashboard totals, PDF/XLSX export and Power BI token/data endpoints.
- `assistant`: permission-filtered inventory snapshot sent to OpenAI.
- `audit`, `blockchain`: canonical event hashing, persisted audit events, async chain submission and verification.

## Data collections

`users`, `workspace`, `products`, `sales`, `stock_movements`, `notifications`, `suppliers`, `purchase_orders`, `forecast_runs`, `recommendations`, and `audit_events`. Startup creates indexes for user email, product SKU, supplier names and common date/product queries. Sales, stock movement, purchase order receipt and audit writes use MongoDB transactions.

## Explicit assumptions in this implementation

- One business workspace is used per deployment (`business_id = default`). Multi-business tenancy needs a separate approved design before using this as a shared service.
- The first successful registration claims the Owner role. Later public registrations receive Employee; the Owner or Manager can create managed accounts.
- Employee product edits are limited to stock adjustments. Owners and Managers edit product fields and minimum levels.
- Categories are maintained separately and referenced by product name.
- Stock recommendations calculate forecast-horizon demand minus current quantity. Supplier lead times are recorded for planning, while purchase orders are created and received manually.
- Low stock means current quantity is at or below the product minimum. Alerts are resolved when quantity moves above that threshold.
- The ledger stores hashes and references, not business records. Chain submission is best-effort and can remain pending or failed.
- No sales dataset was supplied, so the project does not seed sample transactions or show invented dashboard values.

## External service state

Power BI and OpenAI credentials were not supplied. Blockchain network and deployment details were not supplied. The adapters and required environment variables are in place; those external service calls remain unconfigured until their credentials and report/contract resources exist.
