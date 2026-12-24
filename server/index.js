/**
 * 5 Nights at Shornjays — Central Authoritative Multiplayer Server (Node.js + Socket.IO)
 *
 * All players connect strictly through this central relay server:
 *   Player 1 -> Server -> Player 2 / 3 / 4
 *
 * Security & Privacy:
 *   - Explicit ALLOWED_ORIGINS validation (NO wildcard in production!)
 *   - Per-socket event throttling & strict payload validation
 *   - Zero IP addresses, network metadata, or session tokens exposed to other players
 *   - Environment-based configuration (never embed secrets in client files)
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { Server as SocketIOServer } from 'socket.io';
import { CampaignStore } from './storage.js';
import { LobbyManager } from './lobby_manager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Load optional local .env file without requiring third-party dotenv dependency
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadEnvFile();

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = Math.max(1, Number(process.env.PORT) || 3001);
const HOST = process.env.HOST || (NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const SERVE_STATIC = String(process.env.SERVE_STATIC ?? (NODE_ENV === 'development' ? 'true' : 'false')).toLowerCase() === 'true';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'shornjays_campaigns.sqlite');
const MAX_PLAYERS_DEFAULT = Number(process.env.MAX_PLAYERS_DEFAULT) || 4;
const MAX_PLAYERS_LIMIT = Number(process.env.MAX_PLAYERS_LIMIT) || 4;
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 180000;
const LOBBY_IDLE_TTL_MS = Number(process.env.LOBBY_IDLE_TTL_MS) || 1800000;

// Explicit origin allowlist (never '*' in production!)
const rawOrigins = (process.env.ALLOWED_ORIGINS || `http://127.0.0.1:${PORT},http://localhost:${PORT}`)
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set(rawOrigins);

function isOriginAllowed(origin) {
  if (!origin) return NODE_ENV !== 'production'; // Same-origin / non-browser tools in dev
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (NODE_ENV !== 'production' && (origin === 'null' || origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:'))) {
    return true;
  }
  return false;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg':  'image/svg+xml',
  '.mp3':  'audio/mpeg',
  '.wav':  'audio/wav',
};

function handleStaticRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/health') {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ status: 'ok', service: 'shornjays-mp' }));
    return;
  }

  if (!SERVE_STATIC) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  // Strictly block access to server/, .env, node_modules, or parent traversal!
  if (safeRel.includes('..') || safeRel.startsWith('server/') || safeRel.startsWith('.') || safeRel.includes('node_modules')) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  const fullPath = path.resolve(PROJECT_ROOT, safeRel);
  if (!fullPath.startsWith(PROJECT_ROOT) || !fs.existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }
  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(handleStaticRequest);

const io = new SocketIOServer(server, {
  allowRequest: (req, cb) => cb(null, isOriginAllowed(req.headers.origin)),
  cors: {
    origin: (origin, cb) => {
      if (isOriginAllowed(origin)) cb(null, true);
      else cb(new Error('Origin not permitted by server configuration'));
    },
    methods: ['GET', 'POST'],
    credentials: false,
  },
  maxHttpBufferSize: 16 * 1024, // 16 KB hard packet limit
  pingTimeout: 20000,
  pingInterval: 10000,
});

const store = new CampaignStore(DB_PATH);
const storageBackend = await store.init();
const lobbies = new LobbyManager({
  io,
  store,
  maxPlayersDefault: MAX_PLAYERS_DEFAULT,
  maxPlayersLimit: MAX_PLAYERS_LIMIT,
  reconnectGraceMs: RECONNECT_GRACE_MS,
  lobbyIdleTtlMs: LOBBY_IDLE_TTL_MS,
});

// Server-side anonymous rate-limit bucket hash (never sent or logged as plaintext IP!)
function getClientRateKey(socket) {
  const addr = socket.handshake.address || socket.id;
  return crypto.createHash('sha256').update(String(addr)).digest('hex').slice(0, 16);
}

io.on('connection', (socket) => {
  const clientKey = getClientRateKey(socket);
  let lastMoveMs = 0;
  let lastActionMs = 0;

  // === PRIVATE LOBBY EVENTS ===
  socket.on('lobby:create', (payload = {}, ack) => {
    const res = lobbies.createLobby(socket, {
      displayName: payload?.displayName,
      maxPlayers: payload?.maxPlayers,
      clientKey,
    });
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:join', (payload = {}, ack) => {
    const res = lobbies.joinLobby(socket, {
      lobbyCode: payload?.lobbyCode,
      displayName: payload?.displayName,
      sessionToken: payload?.sessionToken,
      clientKey,
    });
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:ready', (payload = {}, ack) => {
    const res = lobbies.setReady(socket.id, payload?.ready);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:name', (payload = {}, ack) => {
    const res = lobbies.setDisplayName(socket.id, payload?.displayName);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:max_players', (payload = {}, ack) => {
    const res = lobbies.setMaxPlayers(socket.id, payload?.maxPlayers);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:kick', (payload = {}, ack) => {
    const res = lobbies.kickPlayer(socket.id, String(payload?.targetPlayerId || ''));
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:close', (_payload, ack) => {
    const res = lobbies.closeLobby(socket.id);
    if (typeof ack === 'function') ack(res);
  });

  socket.on('lobby:leave', (_payload, ack) => {
    lobbies.leaveLobby(socket, false);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('lobby:start', (payload = {}, ack) => {
    const res = lobbies.startGame(socket.id, { skipOpening: Boolean(payload?.skipOpening) });
    if (typeof ack === 'function') ack(res);
  });

  // === GAMEPLAY & SHARED WORLD EVENTS (STRICT SERVER VALIDATION!) ===
  socket.on('player:move', (payload) => {
    const now = Date.now();
    if (now - lastMoveMs < 40) return; // Max 25 Hz move packet cap
    lastMoveMs = now;
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handlePlayerMove(ctx.playerId, payload);
  });

  socket.on('drive:update', (payload) => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handleDriveUpdate(ctx.playerId, payload);
  });

  socket.on('world:interact', (payload) => {
    const now = Date.now();
    if (now - lastActionMs < 90) return;
    lastActionMs = now;
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handleWorldInteract(ctx.playerId, payload);
  });

  socket.on('world:strobe', () => {
    const now = Date.now();
    if (now - lastActionMs < 350) return;
    lastActionMs = now;
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handleVentStrobe(ctx.playerId);
  });

  socket.on('pc:request', (payload = {}) => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handlePcRequest(ctx.playerId, String(payload?.action || ''), payload);
  });

  socket.on('repair:request', (payload = {}) => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handleRepairRequest(ctx.playerId, String(payload?.action || ''), payload);
  });

  socket.on('shift:start_night', () => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx || ctx.playerId !== ctx.session.hostId) return;
    if (ctx.session.status === 'playing' && ctx.session.world.mode === 'day') {
      ctx.session.beginHatRemovalToNight();
    } else if (ctx.session.status === 'gameover') {
      ctx.session.enterNightShift();
    }
  });

  socket.on('shift:start_evening', () => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx || ctx.playerId !== ctx.session.hostId) return;
    if (ctx.session.status === 'gameover') {
      ctx.session.enterEveningShift({ fromOpening: false });
    }
  });

  socket.on('ending:vote', (payload = {}) => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    ctx.session.handleEndingVote(ctx.playerId, String(payload?.endingId || ''));
  });

  // Safe test/host helper: allow host to request state resync anytime
  socket.on('game:request_sync', () => {
    const ctx = lobbies.getContext(socket.id);
    if (!ctx) return;
    socket.emit('game:state_full', ctx.session.getFullStateSnapshot());
  });

  socket.on('disconnect', () => {
    lobbies.leaveLobby(socket, true);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[Shornjays MP] Server listening on http://${HOST}:${PORT} (env=${NODE_ENV}, storage=${storageBackend}, static=${SERVE_STATIC})`);
});

function handleShutdown() {
  lobbies.shutdown();
  store.close();
  server.close(() => process.exit(0));
}
process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
