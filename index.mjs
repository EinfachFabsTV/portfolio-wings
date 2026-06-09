#!/usr/bin/env node
/**
 * Portfolio Wings — Agent
 * Push/Poll-Agent: meldet Metriken an die Zentrale (projects.orfabs.de) und
 * führt von dort eingereihte Befehle aus (PM2 / Docker / Server / Monitoring).
 * Dependency-frei (nur Node ≥18 Built-ins + global fetch).
 *
 * Config: /etc/portfolio-wings/config.json
 *   { "central": "https://...", "enrollToken": "et_...", "name": "host",
 *     "agentKey": "ak_...", "serverId": "..." }
 * enrollToken wird beim ersten Start gegen agentKey/serverId eingetauscht.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { hostname, totalmem, freemem, cpus, loadavg } from 'node:os'
import { dirname } from 'node:path'

const pexec = promisify(execFile)
const VERSION = '1.0.0'
const CONFIG_PATH = process.env.WINGS_CONFIG || '/etc/portfolio-wings/config.json'
const HEARTBEAT_MS = 30_000

function loadConfig() {
  if (!existsSync(CONFIG_PATH)) { console.error('Keine Config:', CONFIG_PATH); process.exit(1) }
  return JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'))
}
function saveConfig(cfg) {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true })
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2))
}

async function api(cfg, path, body, headers = {}) {
  const res = await fetch(cfg.central.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`)
  return res.json()
}

// ── Enrollment (erster Start) ────────────────────────────────────
async function ensureEnrolled(cfg) {
  if (cfg.agentKey && cfg.serverId) return cfg
  if (!cfg.enrollToken) { console.error('Weder agentKey noch enrollToken'); process.exit(1) }
  console.log('Enrolle bei', cfg.central, '…')
  const r = await api(cfg, '/api/agent/enroll', { token: cfg.enrollToken, name: cfg.name || hostname(), version: VERSION })
  cfg.agentKey = r.agentKey
  cfg.serverId = r.serverId
  delete cfg.enrollToken
  saveConfig(cfg)
  console.log('Enrollment ok. serverId:', r.serverId)
  return cfg
}

// ── Metriken ─────────────────────────────────────────────────────
async function collectMetrics() {
  const ram = Math.round(((totalmem() - freemem()) / totalmem()) * 100)
  const cpuCount = cpus().length
  const cpu = Math.min(100, Math.round((loadavg()[0] / cpuCount) * 100))
  let disk = 0
  try {
    const { stdout } = await pexec('df', ['-kP', '/'], { timeout: 4000 })
    disk = parseInt(stdout.trim().split('\n')[1].split(/\s+/)[4]) || 0
  } catch {}
  let pm2 = 0
  try {
    const { stdout } = await pexec('pm2', ['jlist'], { timeout: 6000 })
    pm2 = JSON.parse(stdout).filter(p => p.pm2_env?.status === 'online').length
  } catch {}
  return { cpu, ram, disk, pm2, host: hostname() }
}

// ── Befehls-Ausführung ───────────────────────────────────────────
async function run(cmd, args, timeout = 60000) {
  try { const { stdout } = await pexec(cmd, args, { timeout, maxBuffer: 1024 * 1024 * 10 }); return { ok: true, out: stdout } }
  catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || e.message || '') } }
}
const safe = (s) => (typeof s === 'string' && /^[\w.\-/:@]+$/.test(s)) ? s : null

async function execute(cmd) {
  const { type, payload = {} } = cmd
  const name = safe(payload.name)
  switch (type) {
    case 'pm2.list':    { const r = await run('pm2', ['jlist']); return r.out }
    case 'pm2.restart': return name ? (await run('pm2', ['restart', name])).out : 'bad name'
    case 'pm2.stop':    return name ? (await run('pm2', ['stop', name])).out : 'bad name'
    case 'pm2.start':   return name ? (await run('pm2', ['start', name])).out : 'bad name'
    case 'docker.ps':   return (await run('docker', ['ps', '-a', '--format', '{{json .}}'])).out
    case 'docker.restart': return name ? (await run('docker', ['restart', name])).out : 'bad name'
    case 'docker.stop':    return name ? (await run('docker', ['stop', name])).out : 'bad name'
    case 'docker.start':   return name ? (await run('docker', ['start', name])).out : 'bad name'
    case 'server.services': return (await run('systemctl', ['list-units', '--type=service', '--no-legend', '--no-pager', '--plain'])).out
    case 'server.disk': return (await run('sh', ['-c', 'df -h / && echo --- && du -xh --max-depth=1 / 2>/dev/null | sort -rh | head -15'])).out
    case 'shell.deploy': { const p = safe(payload.path); return p && existsSync(p) ? (await run('bash', [p], 600000)).out : 'deploy.sh nicht gefunden' }
    default: return `Unbekannter Befehl: ${type}`
  }
}

// ── Hauptschleife ────────────────────────────────────────────────
async function tick(cfg) {
  try {
    const metrics = await collectMetrics()
    const r = await api(cfg, '/api/agent/heartbeat', { metrics, version: VERSION }, { 'x-agent-key': cfg.agentKey })
    for (const cmd of (r.commands || [])) {
      let result, status = 'done'
      try { result = await execute(cmd) } catch (e) { result = String(e.message || e); status = 'failed' }
      await api(cfg, '/api/agent/result', { commandId: cmd.id, status, result }, { 'x-agent-key': cfg.agentKey }).catch(() => {})
    }
  } catch (e) {
    console.error('[wings] tick error:', e.message)
  }
}

;(async () => {
  let cfg = loadConfig()
  cfg = await ensureEnrolled(cfg)
  console.log(`Portfolio Wings v${VERSION} aktiv → ${cfg.central} (server ${cfg.serverId})`)
  await tick(cfg)
  setInterval(() => tick(cfg), HEARTBEAT_MS)
})()
