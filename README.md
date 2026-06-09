<div align="center">

# Portfolio Wings 🪽

**Schlanker Server-Agent für die zentrale Steuerung über [projects.orfabs.de](https://github.com/EinfachFabsTV/portfolio)**

Läuft auf jedem Server, meldet Live-Metriken an die Zentrale und führt von dort
eingereihte Befehle aus — PM2, Docker, systemd & Monitoring. Verbindung **ausgehend**,
funktioniert hinter NAT/Firewall.

![Node](https://img.shields.io/badge/Node-%E2%89%A518-339933?logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-0-00FF88)
![systemd](https://img.shields.io/badge/systemd-service-1793D1)
![License](https://img.shields.io/badge/license-private-64748B)

</div>

---

## 📑 Inhalt
- [Was ist das?](#-was-ist-das)
- [Funktionsweise](#-funktionsweise)
- [Installation](#-installation)
- [Befehle](#-unterstützte-befehle)
- [Konfiguration](#-konfiguration)
- [Verwaltung](#-verwaltung)
- [Sicherheit](#-sicherheit)
- [Troubleshooting](#-troubleshooting)

---

## 🪽 Was ist das?

Portfolio Wings ist der **Agent** zur [projects.orfabs.de](https://github.com/EinfachFabsTV/portfolio)
Control-Plane. Damit steuerst du **beliebig viele Server** aus einem einzigen Dashboard.

- **Dependency-frei** — nur Node ≥18 Built-ins (kein `npm install` nötig)
- **Push/Poll** — der Agent verbindet sich *ausgehend* zur Zentrale; am Server muss **kein Port offen** sein
- **Sicher** — Enrollment per Einmal-Token, individueller Agent-Key pro Server, Befehls-Allowlist
- **systemd-Dienst** — startet automatisch, restart-on-failure

---

## ⚙️ Funktionsweise

```mermaid
sequenceDiagram
    participant Z as Zentrale (projects.orfabs.de)
    participant A as Wings-Agent
    Note over A: install.sh schreibt Config<br/>mit Enroll-Token
    A->>Z: POST /api/agent/enroll (token)
    Z-->>A: serverId + eigener Agent-Key
    Note over A: Token verworfen, Key gespeichert
    loop alle 30 Sekunden
        A->>Z: POST /api/agent/heartbeat (cpu/ram/disk/pm2)
        Z-->>A: offene Befehle
        A->>A: ausführen (execFile, Allowlist)
        A->>Z: POST /api/agent/result
    end
```

---

## 🚀 Installation

Im Dashboard der Zentrale unter **Wings (Multi) → „+ Server hinzufügen"** einen
Enrollment-Token erzeugen, dann auf dem Ziel-Server **als root**:

```bash
curl -fsSL https://projects.orfabs.de/wings-install.sh | bash -s -- https://projects.orfabs.de et_DEIN_TOKEN [name]
```

Der Installer:
1. prüft Node ≥18 & git
2. klont dieses Repo nach `/opt/portfolio-wings`
3. schreibt `/etc/portfolio-wings/config.json` (mit Enroll-Token)
4. legt den systemd-Dienst `portfolio-wings` an und startet ihn

Beim ersten Start tauscht der Agent den Token gegen seinen eigenen Agent-Key —
nach ~30 s erscheint der Server **online** im Dashboard.

### Voraussetzungen
| | |
|---|---|
| **Pflicht** | Node.js ≥ 18, git |
| **Optional** | `pm2`, `docker` (für die jeweiligen Befehle) |

---

## 🎮 Unterstützte Befehle

| Befehl | Aktion |
|---|---|
| `pm2.list` | Prozessliste (`pm2 jlist`) |
| `pm2.restart` / `pm2.stop` / `pm2.start` | Prozess steuern (`payload.name`) |
| `docker.ps` | Container auflisten |
| `docker.restart` / `docker.stop` / `docker.start` | Container steuern (`payload.name`) |
| `server.services` | systemd-Dienste auflisten |
| `server.disk` | Speicherbelegung + größte Verzeichnisse |
| `shell.deploy` | Deploy-Skript ausführen (`payload.path`) |

> Alle Argumente werden gegen `^[\w.\-/:@]+$` validiert; Ausführung via `execFile` (keine Shell).

---

## 🔧 Konfiguration

`/etc/portfolio-wings/config.json`:

```json
{
  "central": "https://projects.orfabs.de",
  "name": "mein-server",
  "agentKey": "ak_…",
  "serverId": "…"
}
```

| Feld | Beschreibung |
|---|---|
| `central` | URL der Zentrale |
| `name` | Anzeigename (Default: hostname) |
| `enrollToken` | nur beim ersten Start — wird gegen `agentKey` getauscht |
| `agentKey` / `serverId` | nach Enrollment automatisch gesetzt |

Heartbeat-Intervall: 30 s (`HEARTBEAT_MS` in `index.mjs`).
Alternativer Config-Pfad via `WINGS_CONFIG`-Env.

---

## 🛠️ Verwaltung

```bash
systemctl status portfolio-wings      # Status
journalctl -u portfolio-wings -f      # Live-Logs
systemctl restart portfolio-wings     # Neustart
git -C /opt/portfolio-wings pull      # Update (dann restart)
```

Server im Dashboard entfernen → Agent-Key wird ungültig; danach `systemctl disable --now portfolio-wings`.

---

## 🔒 Sicherheit

- **Enrollment-Token:** einmalig & kurzlebig (30 Min) → wird gegen individuellen Agent-Key getauscht
- **Pro Server ein Key** — im Dashboard einzeln widerrufbar
- **Befehls-Allowlist** + Argument-Validierung, `execFile` statt Shell (keine Injection)
- **Ausgehende Verbindung** — kein eingehender Port am Agent nötig
- Config mit `chmod 600`, Agent-Key nie geloggt

---

## 🩺 Troubleshooting

| Problem | Lösung |
|---|---|
| Server bleibt offline | `journalctl -u portfolio-wings -f` prüfen; erreicht der Server die `central`-URL? |
| `Token ungültig` | Token abgelaufen/benutzt → im Dashboard neuen erzeugen |
| `node: command not found` | Node ≥18 installieren (z.B. via nodesource) |
| pm2/docker-Befehle leer | `pm2` bzw. `docker` auf dem Server installiert? |

---

<div align="center">

**Zentrale:** [projects.orfabs.de](https://github.com/EinfachFabsTV/portfolio) · Gebaut mit Node · © lufab

</div>
