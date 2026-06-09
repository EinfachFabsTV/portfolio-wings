# Portfolio Wings 🪽

Schlanker Agent für die zentrale Server-Steuerung über das **projects.orfabs.de** Dashboard.

Der Agent läuft auf jedem Server, meldet Metriken (CPU/RAM/Disk/PM2) an die Zentrale
(Push/Poll, funktioniert hinter NAT) und führt von dort eingereihte Befehle aus —
PM2, Docker, systemd, Monitoring.

## Installation

Im Dashboard unter **Wings (Multi) → „+ Server hinzufügen"** einen Enrollment-Token erzeugen,
dann auf dem Ziel-Server (als root) ausführen:

```bash
curl -fsSL https://projects.orfabs.de/wings-install.sh | bash -s -- https://projects.orfabs.de et_DEIN_TOKEN
```

Der Agent registriert sich selbst (Token einmalig, 30 Min gültig), erhält einen eigenen
Agent-Key und startet als systemd-Dienst.

## Voraussetzungen
- Node.js ≥ 18
- git
- für volle Funktion: `pm2`, `docker` (optional)

## Befehle
- `systemctl status portfolio-wings` — Status
- `journalctl -u portfolio-wings -f` — Live-Logs
- Config: `/etc/portfolio-wings/config.json`

## Sicherheit
- Enrollment-Token: einmalig, kurzlebig → wird gegen individuellen Agent-Key getauscht
- Jeder Server hat einen eigenen Key (im Dashboard einzeln entfernbar)
- Befehle sind serverseitig auf eine Allowlist beschränkt; Argumente werden validiert
- Kommunikation Agent → Zentrale (ausgehend), kein offener Port am Agent nötig
