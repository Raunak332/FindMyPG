#!/usr/bin/env bash
# One-command setup for a fresh Ubuntu VM (Oracle Cloud Always Free, ARM).
#
#   git clone https://github.com/Raunak332/FindMyPG.git ~/findmypg
#   bash ~/findmypg/deploy/setup.sh
#
# Safe to run again: the second run (after you fill deploy/.env) builds and
# starts everything, and later runs update to the latest code on the branch.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(dirname "$DEPLOY_DIR")"
ENV_FILE="$DEPLOY_DIR/.env"
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mxx %s\033[0m\n' "$*" >&2; exit 1; }

env_get() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]]+|[[:space:]]+$//g'; }
env_set() {
  local key="$1" value="$2"
  if grep -qE "^$key=" "$ENV_FILE"; then
    sed -i "s|^$key=.*|$key=$value|" "$ENV_FILE"
  else
    echo "$key=$value" >> "$ENV_FILE"
  fi
}

# --- 1. Packages and Docker ----------------------------------------------------
install_docker() {
  if command -v docker >/dev/null && docker compose version >/dev/null 2>&1; then
    return
  fi
  say "Installing Docker"
  $SUDO apt-get update -y
  $SUDO apt-get install -y ca-certificates curl git openssl cron
  curl -fsSL https://get.docker.com | $SUDO sh
  $SUDO systemctl enable --now docker
  if [ -n "$SUDO" ]; then
    $SUDO usermod -aG docker "$USER"
  fi
}

docker_cmd() { if docker info >/dev/null 2>&1; then docker "$@"; else $SUDO docker "$@"; fi; }

# --- 2. Firewall: open 80/443 --------------------------------------------------
# Oracle's Ubuntu images ship iptables rules that REJECT everything except SSH
# (saved in /etc/iptables/rules.v4). Opening ports in the Oracle console is
# not enough: the VM itself must allow them too.
open_firewall() {
  say "Opening ports 80 and 443 on the VM firewall"
  for rule in "-p tcp --dport 80" "-p tcp --dport 443" "-p udp --dport 443"; do
    # shellcheck disable=SC2086
    if ! $SUDO iptables -C INPUT -m state --state NEW $rule -j ACCEPT 2>/dev/null; then
      # shellcheck disable=SC2086
      $SUDO iptables -I INPUT 5 -m state --state NEW $rule -j ACCEPT 2>/dev/null \
        || $SUDO iptables -I INPUT -m state --state NEW $rule -j ACCEPT
    fi
  done
  # Oracle's catch-all FORWARD reject can block Docker's published ports.
  while $SUDO iptables -D FORWARD -j REJECT --reject-with icmp-host-prohibited 2>/dev/null; do :; done
  if command -v netfilter-persistent >/dev/null; then
    $SUDO netfilter-persistent save >/dev/null
  else
    $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent >/dev/null
    $SUDO netfilter-persistent save >/dev/null
  fi
  if command -v ufw >/dev/null && $SUDO ufw status | grep -q "Status: active"; then
    $SUDO ufw allow 80/tcp && $SUDO ufw allow 443/tcp && $SUDO ufw allow 443/udp
  fi
  # Docker restarts after rules are reloaded so its own chains come first.
  $SUDO systemctl restart docker
}

# --- 3. Swap (image builds on small VMs) ---------------------------------------
add_swap() {
  if [ "$(swapon --show | wc -l)" -eq 0 ]; then
    say "Adding 2 GB swap"
    $SUDO fallocate -l 2G /swapfile && $SUDO chmod 600 /swapfile
    $SUDO mkswap /swapfile >/dev/null && $SUDO swapon /swapfile
    grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
  fi
}

# --- 4. .env -------------------------------------------------------------------
create_env() {
  [ -f "$ENV_FILE" ] && return
  say "Creating deploy/.env with fresh secrets"
  cp "$DEPLOY_DIR/.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  for key in POSTGRES_PASSWORD INTERNAL_SERVICE_KEY JWT_SECRET OTP_HMAC_SECRET OWNER_JWT_SECRET; do
    env_set "$key" "$(openssl rand -hex 32)"
  done
  local ip
  ip="$(curl -4 -fsS https://api.ipify.org || true)"
  if [ -n "$ip" ]; then
    env_set API_DOMAIN "${ip//./-}.sslip.io"
  fi
}

check_env() {
  local missing=()
  for key in API_DOMAIN S3_ENDPOINT S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY MEDIA_PUBLIC_BASE_URL TURNSTILE_SECRET_KEY; do
    [ -n "$(env_get "$key")" ] || missing+=("$key")
  done
  local provider; provider="$(env_get SMS_PROVIDER)"
  if [ "$provider" = "none" ] && [ -z "$(env_get OTP_TEST_NUMBERS)" ]; then
    missing+=("OTP_TEST_NUMBERS (needed while SMS_PROVIDER=none)")
  fi
  if [ "$provider" = "whatsapp" ]; then
    for key in WHATSAPP_ACCESS_TOKEN WHATSAPP_PHONE_NUMBER_ID; do
      [ -n "$(env_get "$key")" ] || missing+=("$key")
    done
  fi
  if [ ${#missing[@]} -gt 0 ]; then
    warn "Fill these in $ENV_FILE, then run this script again:"
    printf '     - %s\n' "${missing[@]}"
    echo "   Edit with: nano $ENV_FILE"
    exit 0
  fi
}

# --- 5. Code, build, start -----------------------------------------------------
update_code() {
  if [ -d "$REPO_DIR/.git" ] && [ -z "$(git -C "$REPO_DIR" status --porcelain --untracked-files=no)" ]; then
    say "Updating code"
    git -C "$REPO_DIR" pull --ff-only || warn "git pull failed; building the code already here"
  fi
}

start_stack() {
  say "Building and starting (first build takes 5-10 minutes)"
  cd "$DEPLOY_DIR"
  docker_cmd compose up -d --build --remove-orphans
  docker_cmd image prune -f >/dev/null
  # Each rebuild leaves cache behind; without this it slowly fills the disk.
  docker_cmd builder prune -f --filter until=168h >/dev/null 2>&1 || true
  local domain; domain="$(env_get API_DOMAIN)"
  say "Waiting for https://$domain/health/ready"
  for _ in $(seq 1 60); do
    if curl -fsS "https://$domain/health/ready" >/dev/null 2>&1; then
      curl -fsS "https://$domain/health/ready"; echo
      say "FindMyPG API is live at https://$domain"
      return
    fi
    sleep 5
  done
  warn "Not reachable over HTTPS yet. Check: cd $DEPLOY_DIR && docker compose ps && docker compose logs --tail=50"
  warn "If containers are healthy, check ports 80/443 in the Oracle security list (deploy/README.md)."
}

install_backup_cron() {
  local line="30 21 * * * $USER bash $DEPLOY_DIR/backup.sh >> $HOME/findmypg-backups/backup.log 2>&1"
  mkdir -p "$HOME/findmypg-backups"
  # 21:30 UTC = 03:00 IST
  echo "$line" | $SUDO tee /etc/cron.d/findmypg-backup >/dev/null
  $SUDO chmod 644 /etc/cron.d/findmypg-backup
}

install_disk_guard_cron() {
  local line="5 * * * * $USER bash $DEPLOY_DIR/disk-guard.sh >> $HOME/findmypg-backups/disk-guard.log 2>&1"
  echo "$line" | $SUDO tee /etc/cron.d/findmypg-disk-guard >/dev/null
  $SUDO chmod 644 /etc/cron.d/findmypg-disk-guard
}

install_docker
open_firewall
add_swap
create_env
check_env
update_code
start_stack
install_backup_cron
install_disk_guard_cron
say "Done. Daily database backups go to ~/findmypg-backups (see deploy/README.md)."
