#!/usr/bin/env bash
# Create the FindMyPG server on Oracle Cloud Always Free, retrying until
# Oracle has free ARM capacity ("Out of capacity" is common in Mumbai).
#
# Run it on your own computer after installing and setting up the OCI CLI:
#   brew install oci-cli          (or Oracle's install.sh)
#   oci setup bootstrap           (log in through the browser, region ap-mumbai-1)
#   bash deploy/oci-create-server.sh ~/.ssh/findmypg.key.pub
#
# Always Free only: one VM.Standard.A1.Flex with 2 OCPU / 12 GB and the default
# boot disk (about 47 GB, inside the free 200 GB). No instance pools, no
# autoscaling, no extra disks. It refuses to run if a server named findmypg
# already exists, so it can never create a second one.
#
# Settings (environment variables, all optional):
#   OCI_SERVER_NAME   default findmypg
#   OCI_SUBNET_NAME   default "public subnet-findmypg-vcn"
#   OCI_OCPUS         default 2   (Always Free ARM allows 2 in total since June 2026)
#   OCI_MEMORY_GB     default 12  (Always Free ARM allows 12 GB in total)
#   RETRY_SECONDS     default 60
set -euo pipefail

PUBKEY="${1:-}"
NAME="${OCI_SERVER_NAME:-findmypg}"
SUBNET_NAME="${OCI_SUBNET_NAME:-public subnet-findmypg-vcn}"
OCPUS="${OCI_OCPUS:-2}"
MEMORY="${OCI_MEMORY_GB:-12}"
RETRY="${RETRY_SECONDS:-60}"
SHAPE="VM.Standard.A1.Flex"

die() { echo "ERROR: $*" >&2; exit 1; }
log() { echo "[$(date '+%H:%M:%S')] $*"; }

command -v oci >/dev/null || die "OCI CLI not found. Install it first: brew install oci-cli"
[ -n "$PUBKEY" ] || die "usage: $0 <path to SSH public key, e.g. ~/.ssh/findmypg.key.pub>"
[ -f "$PUBKEY" ] || die "SSH public key not found: $PUBKEY"
grep -q "PRIVATE KEY" "$PUBKEY" && die "$PUBKEY is a PRIVATE key. Pass the .pub file instead."
[ "$OCPUS" -le 2 ] && [ "$MEMORY" -le 12 ] || die "OCPUs must be <= 2 and memory <= 12 GB to stay Always Free"

CONFIG="${OCI_CLI_CONFIG_FILE:-$HOME/.oci/config}"
[ -f "$CONFIG" ] || die "No OCI config at $CONFIG. Run: oci setup bootstrap"
TENANCY="$(awk -F'=' '/^[[:space:]]*tenancy[[:space:]]*=/{gsub(/[[:space:]]/,"",$2); print $2; exit}' "$CONFIG")"
[ -n "$TENANCY" ] || die "Could not read tenancy from $CONFIG"

log "Checking for an existing server named $NAME"
EXISTING="$(oci compute instance list -c "$TENANCY" --display-name "$NAME" --all \
  --query "data[?\"lifecycle-state\"!='TERMINATED' && \"lifecycle-state\"!='TERMINATING'] | [0].id" --raw-output 2>/dev/null || true)"
if [ -n "$EXISTING" ] && [ "$EXISTING" != "null" ]; then
  die "A server named $NAME already exists ($EXISTING). Not creating another."
fi

AD="$(oci iam availability-domain list -c "$TENANCY" --query 'data[0].name' --raw-output)"
SUBNET="$(oci network subnet list -c "$TENANCY" --all --query "data[?\"display-name\"=='$SUBNET_NAME'] | [0].id" --raw-output)"
[ -n "$SUBNET" ] && [ "$SUBNET" != "null" ] || die "Subnet '$SUBNET_NAME' not found"
IMAGE="$(oci compute image list -c "$TENANCY" --all \
  --operating-system "Canonical Ubuntu" --operating-system-version "24.04" --shape "$SHAPE" \
  --sort-by TIMECREATED --sort-order DESC \
  --query "data[?!contains(\"display-name\", 'Minimal')] | [0].id" --raw-output)"
[ -n "$IMAGE" ] && [ "$IMAGE" != "null" ] || die "Ubuntu 24.04 ARM image not found"

log "Availability domain: $AD"
log "Shape: $SHAPE ($OCPUS OCPU / $MEMORY GB), Ubuntu 24.04, public IP, default boot disk"
log "Retrying every ${RETRY}s until Oracle has capacity. Press Ctrl+C to stop."

attempt=0
while :; do
  attempt=$((attempt + 1))
  set +e
  OUT="$(oci compute instance launch \
    --availability-domain "$AD" \
    --compartment-id "$TENANCY" \
    --display-name "$NAME" \
    --shape "$SHAPE" \
    --shape-config "{\"ocpus\": $OCPUS, \"memoryInGBs\": $MEMORY}" \
    --image-id "$IMAGE" \
    --subnet-id "$SUBNET" \
    --assign-public-ip true \
    --ssh-authorized-keys-file "$PUBKEY" \
    --query 'data.id' --raw-output 2>&1)"
  rc=$?
  set -e
  INSTANCE="$(grep -oE 'ocid1\.instance\.[A-Za-z0-9._-]+' <<<"$OUT" | head -1 || true)"
  if [ $rc -eq 0 ] && [ -n "$INSTANCE" ]; then
    break
  fi
  if grep -qiE 'out of (host )?capacity|InternalError' <<<"$OUT"; then
    log "Attempt $attempt: no free capacity yet, waiting ${RETRY}s"
    sleep "$RETRY"
  elif grep -qiE 'TooManyRequests|429' <<<"$OUT"; then
    log "Attempt $attempt: Oracle asked us to slow down, waiting $((RETRY * 3))s"
    sleep $((RETRY * 3))
  elif grep -qiE 'LimitExceeded|QuotaExceeded' <<<"$OUT"; then
    die "Oracle says this would exceed the free limits. Stopping (nothing created).
$OUT"
  else
    die "Unexpected error, stopping:
$OUT"
  fi
done

log "Server created: $INSTANCE. Waiting for it to start..."
STATE="PROVISIONING"
for _ in $(seq 1 60); do
  STATE="$(oci compute instance get --instance-id "$INSTANCE" --query 'data."lifecycle-state"' --raw-output)"
  [ "$STATE" = "RUNNING" ] && break
  sleep 10
done
IP="$(oci compute instance list-vnics --instance-id "$INSTANCE" --query 'data[0]."public-ip"' --raw-output)"
echo
echo "Done. Server $NAME is $STATE."
echo "Public IP: $IP"
echo "Log in with: ssh -i <your private key> ubuntu@$IP"
