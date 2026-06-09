#!/bin/bash
# ─────────────────────────────────────────────────────────────
# Portfolio Wings — Installer
# Verwendung (auf dem Ziel-Server, als root):
#   curl -fsSL <central>/wings-install.sh | bash -s -- <central> <enroll-token> [name]
# ─────────────────────────────────────────────────────────────
set -e

CENTRAL="$1"
TOKEN="$2"
NAME="${3:-$(hostname)}"
DIR="/opt/portfolio-wings"
CFG="/etc/portfolio-wings/config.json"
REPO="https://github.com/EinfachFabsTV/portfolio-wings.git"

if [ -z "$CENTRAL" ] || [ -z "$TOKEN" ]; then
  echo "Usage: bash install.sh <central-url> <enroll-token> [name]"; exit 1
fi

echo "▶ Portfolio Wings Installation"
echo "  Zentrale: $CENTRAL"
echo "  Name:     $NAME"

# Node prüfen
if ! command -v node >/dev/null 2>&1; then
  echo "❌ Node.js fehlt. Bitte Node ≥18 installieren (z.B. via nodesource)."; exit 1
fi

# git prüfen
if ! command -v git >/dev/null 2>&1; then
  echo "❌ git fehlt. Bitte installieren: apt-get install -y git"; exit 1
fi

# Agent holen/aktualisieren
if [ -d "$DIR/.git" ]; then
  echo "▶ Update…"; git -C "$DIR" pull --quiet
else
  echo "▶ Klone Agent…"; git clone --quiet "$REPO" "$DIR"
fi

# Config schreiben (Enroll-Token; wird beim ersten Start gegen Agent-Key getauscht)
mkdir -p /etc/portfolio-wings
cat > "$CFG" <<EOF
{
  "central": "$CENTRAL",
  "enrollToken": "$TOKEN",
  "name": "$NAME"
}
EOF
chmod 600 "$CFG"

# systemd-Service
cat > /etc/systemd/system/portfolio-wings.service <<EOF
[Unit]
Description=Portfolio Wings Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=$(command -v node) $DIR/index.mjs
Restart=always
RestartSec=10
Environment=WINGS_CONFIG=$CFG

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now portfolio-wings

echo "✅ Installiert & gestartet."
echo "   Status:  systemctl status portfolio-wings"
echo "   Logs:    journalctl -u portfolio-wings -f"
