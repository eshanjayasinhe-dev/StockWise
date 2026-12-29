import requests
import msal

from app.core.config import get_settings


def powerbi_embed_info() -> dict:
    settings = get_settings()
    required = {
        "tenant": settings.powerbi_tenant_id,
        "client id": settings.powerbi_client_id,
        "client secret": settings.powerbi_client_secret,
        "workspace id": settings.powerbi_workspace_id,
        "report id": settings.powerbi_report_id,
    }
    missing = [label for label, value in required.items() if not value]
    if missing:
        raise RuntimeError("Power BI integration is not configured: " + ", ".join(missing) + ".")
    authority = f"https://login.microsoftonline.com/{settings.powerbi_tenant_id}"
    application = msal.ConfidentialClientApplication(
        settings.powerbi_client_id,
        authority=authority,
        client_credential=settings.powerbi_client_secret,
    )
    token = application.acquire_token_for_client(scopes=["https://analysis.windows.net/powerbi/api/.default"])
    if "access_token" not in token:
        raise RuntimeError("Power BI service authentication failed. Check tenant permissions and credentials.")
    headers = {"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json"}
    base = f"https://api.powerbi.com/v1.0/myorg/groups/{settings.powerbi_workspace_id}/reports/{settings.powerbi_report_id}"
    report = requests.get(base, headers=headers, timeout=15)
    if not report.ok:
        raise RuntimeError(f"Power BI report lookup failed with status {report.status_code}.")
    generated = requests.post(f"{base}/GenerateToken", headers=headers, json={"accessLevel": "View"}, timeout=15)
    if not generated.ok:
        raise RuntimeError(f"Power BI embed token generation failed with status {generated.status_code}.")
    report_data = report.json()
    token_data = generated.json()
    return {
        "report_id": report_data["id"],
        "embed_url": report_data["embedUrl"],
        "embed_token": token_data["token"],
        "expiration": token_data.get("expiration"),
    }

