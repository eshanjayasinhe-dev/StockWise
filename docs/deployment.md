# Production deployment

This project is prepared for a Vercel frontend, a Render FastAPI service, and MongoDB Atlas. Deployments are not created automatically; connect the repository to each host and configure the values below in its secret/environment settings.

## 1. MongoDB Atlas

- Use the existing Atlas cluster and the `stockwise` database.
- Create or select a production database user. Store the URI only in Render's `MONGODB_URI` secret field; do not commit it or paste it into `render.yaml`.
- In Atlas Network Access, allow the Render service's outbound IP addresses when the selected Render plan provides them. If a temporary broad allow rule is needed during setup, restrict it as soon as a stable outbound IP solution is available.

## 2. Deploy the API to Render

1. Push this repository to a private GitHub repository.
2. In Render, choose **New → Blueprint** and select the repository. Render reads `render.yaml` and creates the `stockwise-api` service.
3. Set `MONGODB_URI` to the Atlas connection string in the service's environment settings. Keep the generated `JWT_SECRET`; it is created by the blueprint.
4. Deploy. Check `https://<render-service>.onrender.com/api/health`. It should return `status: ok` and `mongodb: connected`.

The API blueprint uses Render's free instance for this no-cost preview. Free web services can sleep after inactivity and have limited memory and build resources. The API installs `requirements-ml.txt` because forecasting imports those packages; if this dependency set exceeds free build/runtime limits, forecasting may need a separately paid or hosted worker. Render describes free instances as suitable for previews and hobby projects, not production workloads.

## 3. Deploy the frontend to Vercel

1. In Vercel, import the same repository and set **Root Directory** to `frontend`.
2. Add `NEXT_PUBLIC_API_URL=https://<render-service>.onrender.com` to the Vercel project's environment variables for Production.
3. Deploy and note the final HTTPS Vercel URL (including any custom domain you configure).

`NEXT_PUBLIC_API_URL` is included in the frontend build. If it changes, redeploy the frontend.

## 4. Connect the origins

Set Render's `FRONTEND_ORIGIN` to the exact production Vercel URL, including `https://` and without a trailing slash, then redeploy the API. The backend uses this value for credentialed CORS and the root redirect. Production startup rejects a missing Mongo URI, a development/short JWT secret, or a non-HTTPS frontend origin.

For a Vercel preview deployment, its URL is a different origin and will not pass the production CORS allowlist. Test through the production Vercel URL, or explicitly configure a separate preview environment rather than widening production CORS.

## 5. Verify the live application

- Open the Vercel URL and register/sign in. The first account becomes the workspace owner.
- Check dashboard, inventory, sales, notifications, and currency selection.
- Confirm Render logs show successful startup and MongoDB index initialization; check `/api/health` again after deployment.
- Configure optional AI, Power BI, or blockchain secrets in Render only if those integrations are needed. Their environment variable names are listed in the root `.env.example`.

The app's session cookie is secure in production and requires HTTPS. Keep all credentials and signing keys in host secret settings, not in the repository or frontend environment variables.
