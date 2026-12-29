# Setup and integration configuration

## Required environment

Copy the root `.env.example` to `.env`. `MONGODB_URI`, `MONGODB_DATABASE`, and a long random `JWT_SECRET` are required for authenticated data operations. `.env` is ignored by Git and must not be committed.

## Backend

From `backend/`:

```powershell
python -m pip install -r requirements-ml.txt
python -m uvicorn app.main:app --reload --port 8000
```

FastAPI publishes OpenAPI docs at `/docs`. The API health endpoint pings MongoDB without returning connection details.

## Frontend

From `frontend/`:

```powershell
npm install
npm run dev
```

The default API base is `http://localhost:8000`. Set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` for another local API origin.

## Power BI

Configure `POWERBI_TENANT_ID`, `POWERBI_CLIENT_ID`, `POWERBI_CLIENT_SECRET`, `POWERBI_WORKSPACE_ID`, and `POWERBI_REPORT_ID`. The registered Entra service principal must be allowed by the Power BI tenant and have access to the workspace/report. The backend fetches the report embed URL and creates a short-lived view embed token for an authorized Owner or Manager. Do not put the client secret in frontend settings.

For Power Query access to StockWise records, set `POWERBI_DATA_API_KEY` and use the backend `/api/bi/inventory` and `/api/bi/sales` routes with the `X-StockWise-Api-Key` header. The key is a backend secret. A Power BI report still needs to be authored and published in the configured workspace.

## OpenAI

Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the backend `.env`. The assistant sends the user question plus a bounded, permission-filtered business snapshot through the OpenAI Responses API. The key is not returned to the browser.

## Blockchain

Compile and deploy `contracts/StockWiseLedger.sol` to the approved Ethereum-compatible network. Add the RPC URL, chain ID, deployed contract address and backend signing key to the backend `.env`. The deployment account must enable the backend writer address using `setWriter`. Keep the private key outside source control and use a test network for development.

## Data and forecasts

There is no generated seed data. Record genuine test sales through the application or use a small, clearly licensed and labeled dataset. Forecast comparison requires 35 days of dated product sales. It uses chronological holdout evaluation and reports MAE and RMSE for ARIMA, Prophet and LSTM. Insufficient or poor-quality history produces an explicit error rather than fabricated output.

## Suppliers and purchase orders

Owners and Managers can maintain supplier contacts, record lead times, create multi-product orders with unit costs, and receive all or part of an order. Each receipt adds the delivered quantities to inventory, records stock movements and writes a business audit event. Employees can view inventory and adjust stock, but cannot create suppliers or purchase orders.

## Tests and checks

From `backend/`, run `python -m pytest -q`. From `frontend/`, run `npm run typecheck`, `npm run lint`, and `npm run build`.
