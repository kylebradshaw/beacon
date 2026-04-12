#!/usr/bin/env bash
set -euo pipefail

# Provisions (or updates) the Beacon Azure Static Web App resource.
# Idempotent: safe to re-run on an existing resource.
#
# Prerequisites:
#   - Azure CLI installed and authenticated (`az login`)
#   - GitHub repo: kylebradshaw/beacon
#   - AUTH_SEED set in .env (used to configure the SWA app setting)
#
# Usage:
#   ./scripts/deploy/provision-azure.sh
#
# Environment variables (all have defaults):
#   RESOURCE_GROUP   — Azure resource group name   (default: beacon-rg)
#   SWA_NAME         — Static Web App name          (default: beacon-swa)
#   LOCATION         — Azure region                 (default: eastus2)
#   CUSTOM_DOMAIN    — Custom domain to attach      (default: beacon.sdir.cc)

RESOURCE_GROUP="${RESOURCE_GROUP:-beacon-rg}"
SWA_NAME="${SWA_NAME:-beacon-swa}"
LOCATION="${LOCATION:-eastus2}"
CUSTOM_DOMAIN="${CUSTOM_DOMAIN:-beacon.sdir.cc}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Load AUTH_SEED from .env if present
if [[ -f "$REPO_ROOT/.env" ]]; then
  AUTH_SEED="$(grep -E '^AUTH_SEED=' "$REPO_ROOT/.env" | cut -d= -f2-)"
fi

if [[ -z "${AUTH_SEED:-}" ]]; then
  echo "ERROR: AUTH_SEED not set. Add it to .env or export it." >&2
  exit 1
fi

echo "==> Ensuring resource group '$RESOURCE_GROUP' exists..."
az group create \
  --name "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --output none 2>/dev/null || true

echo "==> Checking if Static Web App '$SWA_NAME' exists..."
if az staticwebapp show --name "$SWA_NAME" --resource-group "$RESOURCE_GROUP" --output none 2>/dev/null; then
  echo "    Static Web App already exists, skipping creation."
else
  echo "    Creating Static Web App '$SWA_NAME' (disconnected, no GitHub binding)..."
  # `az staticwebapp create` always tries to authenticate to GitHub, even when
  # --source is omitted. We create the SWA resource directly via the ARM REST
  # API so no GitHub PAT is required. Deploys are driven by our own workflow
  # in .github/workflows/deploy.yml using the deployment token.
  SUBSCRIPTION_ID=$(az account show --query id --output tsv)
  az rest --method put \
    --uri "https://management.azure.com/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Web/staticSites/$SWA_NAME?api-version=2022-03-01" \
    --body "{\"location\":\"$LOCATION\",\"sku\":{\"name\":\"Free\",\"tier\":\"Free\"},\"properties\":{}}" \
    --output none
  echo "    Created. Grab the deployment token from the Azure Portal"
  echo "    (SWA → Manage deployment token) and add it to GitHub as"
  echo "    AZURE_STATIC_WEB_APPS_API_TOKEN."
fi

echo "==> Setting AUTH_SEED application setting..."
az staticwebapp appsettings set \
  --name "$SWA_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --setting-names "AUTH_SEED=$AUTH_SEED" \
  --output none

echo "==> Retrieving default hostname..."
DEFAULT_HOSTNAME=$(az staticwebapp show \
  --name "$SWA_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query "defaultHostname" \
  --output tsv)
echo "    Default hostname: $DEFAULT_HOSTNAME"

echo ""
echo "==> Custom domain setup for '$CUSTOM_DOMAIN'"
echo "    Before continuing, ensure this CNAME record exists in Namecheap DNS for sdir.cc:"
echo ""
echo "    Type: CNAME"
echo "    Host: beacon"
echo "    Value: $DEFAULT_HOSTNAME"
echo ""

if az staticwebapp hostname show \
  --name "$SWA_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --hostname "$CUSTOM_DOMAIN" \
  --output none 2>/dev/null; then
  echo "    Custom domain '$CUSTOM_DOMAIN' is already attached."
else
  read -rp "    CNAME record configured? Press Enter to attach custom domain (Ctrl+C to skip)..."
  echo "    Attaching custom domain '$CUSTOM_DOMAIN' (this validates DNS and provisions TLS)..."
  az staticwebapp hostname set \
    --name "$SWA_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --hostname "$CUSTOM_DOMAIN"
  echo "    Custom domain attached. TLS certificate will be provisioned automatically."
fi

echo ""
echo "==> Provisioning complete!"
echo ""
echo "Summary:"
echo "  Resource group:   $RESOURCE_GROUP"
echo "  Static Web App:   $SWA_NAME"
echo "  Default hostname: $DEFAULT_HOSTNAME"
echo "  Custom domain:    https://$CUSTOM_DOMAIN"
echo ""
echo "Next steps:"
echo "  1. Azure Portal → $SWA_NAME → Manage deployment token → copy value"
echo "  2. GitHub repo → Settings → Secrets and variables → Actions →"
echo "     add secret AZURE_STATIC_WEB_APPS_API_TOKEN with that value"
echo "  3. Tag and push: git tag v0.1.0 && git push origin v0.1.0"
