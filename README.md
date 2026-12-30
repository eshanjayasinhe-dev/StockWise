# StockWise

Smart Inventory Management System for SMEs, built with Next.js, FastAPI, MongoDB Atlas, machine learning, Power BI, an embedded AI support assistant and Solidity.

## Repository map

- `frontend/` - Next.js application, pages, shared components and feature UI.
- `backend/` - FastAPI REST API, authentication, database access and business modules.
- `contracts/` - Solidity ledger contract.
- `data/sample/` - Small synthetic or licensed demonstration data only.
- `docs/` - Architecture, assumptions, setup and integration instructions.
- `scripts/` - Project maintenance and data preparation scripts.

## Local setup

1. Copy `.env.example` to `.env` in the repository root and add the MongoDB Atlas URI. Keep `.env` private; it is git-ignored.
2. Install the backend dependencies from `backend/`:

   ```powershell
   python -m pip install -r requirements-ml.txt
   python -m uvicorn app.main:app --reload --port 8000
   ```

3. Install and start the frontend from `frontend/`:

   ```powershell
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`. The API health endpoint is `http://localhost:8000/api/health`.

The frontend uses `http://localhost:8000` by default. Set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` if the API runs elsewhere.

## Production deployment

The repository includes a Render Blueprint for the FastAPI backend and a frontend environment example for Vercel. Follow [docs/deployment.md](docs/deployment.md) to configure MongoDB Atlas, host secrets, production origins, and the live health check. Never put database credentials in the Blueprint or frontend settings.

## Current scope and integrations

Authentication, product and stock workflows, sales, low-stock alerts, supplier management, purchase orders with partial or full receipt, account management, report exports, model comparison and a Solidity hash ledger are implemented. Power BI embed requires an Entra service principal, a published Power BI report and the corresponding `.env` settings. The AI Support Assistant is embedded in the frontend via `https://chat-bot-chi-fawn.vercel.app/embed.js`. Blockchain submission requires an RPC endpoint, a deployed contract address and a signing key. Without those settings, core inventory and sales remain usable and integrations show their unavailable/pending state.

No business data is seeded. Forecasts require at least 35 days of product sales history. See [architecture and assumptions](docs/architecture.md) and [setup details](docs/setup.md).
