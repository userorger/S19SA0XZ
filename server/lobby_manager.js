/**
 * 5 Nights at Shornjays — Private Lobby & Reconnection Manager
 *
 * Security & Privacy guarantees:
 *   - Cryptographically random non-sequential 6-char room codes (NO public lobby lists!)
 *   - Server-side join/create rate limiting
 *   - Private per-player opaque reconnect session tokens (NEVER shared with other players)
 *   - Zero IP addresses, network metadata, or raw socket IDs ever emitted to clients
 *   - Three-minute reconnect grace period preserving player slot, position & progression
 *   - Automatic lobby host migration if host disconnects
 */

import crypto from 'node:crypto';
import { GameSession } from './game_session.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizeDisplayName(raw) {
  const cleaned = String(raw || '')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'Guard';
}

export function normalizeLobbyCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export class LobbyManager {
  constructor({ io, store, maxPlayersDefault = 4, maxPlayersLimit = 4, reconnectGraceMs = 180000, lobbyIdleTtlMs = 1800000 }) {
    this.io = io;
    this.store = store;
    this.maxPlayersDefault = Math.max(2, Math.min(maxPlayersLimit, maxPlayersDefault));
    this.maxPlayersLimit = Math.max(2, Math.min(8, maxPlayersLimit));
    this.reconnectGraceMs = reconnectGraceMs;
    this.lobbyIdleTtlMs = lobbyIdleTtlMs;

    this.lobbies = new Map();        // lobbyCode -> GameSession
    this.socketToPlayer = new Map(); // socketId -> { lobbyCode, playerId }
    this.tokenIndex = new Map();     // sessionToken -> { lobbyCode, playerId }
    this.rateLimits = new Map();     // opaqueKey -> number[] timestamps

    this._sweeper = setInterval(() => this._sweep(), 5000);
  }

  _checkRateLimit(key, maxCount, windowMs) {
    const now = Date.now();
    const list = (this.rateLimits.get(key) || []).filter(ts => now - ts < windowMs);
    if (list.length >= maxCount) {
      this.rateLimits.set(key, list);
      return false;
    }
    list.push(now);
    this.rateLimits.set(key, list);
    return true;
  }

  _generateUniqueCode() {
    for (let attempt = 0; attempt < 25; attempt++) {
      const bytes = crypto.randomBytes(6);
      let code = '';
      for (let i = 0; i < 6; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      if (!this.lobbies.has(code)) return code;
    }
    return crypto.randomBytes(4).toString('hex').toUpperCase();
  }

  _createOpaqueToken() {
    return crypto.randomBytes(24).toString('hex');
  }

  _createPlayerId() {
    return 'p_' + crypto.randomBytes(8).toString('hex');
  }

  _bindRoomEmitters(lobbyCode) {
    const emitRoom = (event, data) => {
      this.io.to(`lobby:${lobbyCode}`).emit(event, data);
    };
    const emitPlayer = (playerId, event, data) => {
      const session = this.lobbies.get(lobbyCode);
      const p = session?.players.get(playerId);
      if (p?.socketId) {
        this.io.to(p.socketId).emit(event, data);
      }
    };
    return { emitRoom, emitPlayer };
  }

  createLobby(socket, { displayName, maxPlayers, clientKey }) {
    if (!this._checkRateLimit(`create:${clientKey}`, 6, 60000)) {
      return { ok: false, error: 'Too many lobby creation attempts. Please wait a moment.' };
    }
    // Detach socket from any prior lobby first
    this.leaveLobby(socket, false);

    const code = this._generateUniqueCode();
    const campaignId = 'camp_' + crypto.randomBytes(8).toString('hex');
    const playerId = this._createPlayerId();
    const token = this._createOpaqueToken();
    const name = sanitizeDisplayName(displayName);
    const limit = Math.max(2, Math.min(this.maxPlayersLimit, Number(maxPlayers) || this.maxPlayersDefault));

    const { emitRoom, emitPlayer } = this._bindRoomEmitters(code);
    const session = new GameSession({
      lobbyCode: code,
      campaignId,
      hostId: playerId,
      maxPlayers: limit,
      store: this.store,
      emitRoom,
      emitPlayer,
    });
    const player = session.addPlayer(playerId, name, socket.id, token);
    this.lobbies.set(code, session);
    this.socketToPlayer.set(socket.id, { lobbyCode: code, playerId });
    this.tokenIndex.set(token, { lobbyCode: code, playerId });
    socket.join(`lobby:${code}`);

    return {
      ok: true,
      lobbyCode: code,
      playerId,
      sessionToken: token, // Privately delivered ONLY to creator!
      displayName: player.displayName,
      lobby: session.getLobbySnapshot(),
    };
  }

  joinLobby(socket, { lobbyCode, displayName, sessionToken, clientKey }) {
    if (!this._checkRateLimit(`join:${clientKey}`, 15, 60000)) {
      return { ok: false, error: 'Too many join attempts. Please wait briefly before retrying.' };
    }

    const code = normalizeLobbyCode(lobbyCode);
    if (code.length < 4) {
      return { ok: false, error: 'Invalid invitation code format.' };
    }

    const session = this.lobbies.get(code);
    if (!session) {
      return { ok: false, expired: true, error: 'Lobby not found, closed, or expired.' };
    }

    // Check explicit authenticated reconnect using opaque private token!
    if (sessionToken && typeof sessionToken === 'string') {
      const tokRec = this.tokenIndex.get(sessionToken);
      if (tokRec && tokRec.lobbyCode === code) {
        const existing = session.players.get(tokRec.playerId);
        if (existing) {
          if (existing.connected && existing.socketId && existing.socketId !== socket.id) {
            return { ok: false, error: 'This player identity is already connected in another tab.' };
          }
          if (!existing.connected && Date.now() - existing.disconnectedAt >= this.reconnectGraceMs) {
            return { ok: false, expired: true, error: 'Your rejoin window has expired.' };
          }
          if (existing.socketId !== socket.id) {
            this.leaveLobby(socket, false);
            session.reconnectPlayer(existing.playerId, socket.id);
          }
          this.socketToPlayer.set(socket.id, { lobbyCode: code, playerId: existing.playerId });
          socket.join(`lobby:${code}`);
          return {
            ok: true,
            reconnected: true,
            lobbyCode: code,
            playerId: existing.playerId,
            sessionToken,
            displayName: existing.displayName,
            lobby: session.getLobbySnapshot(),
            fullState: session.status !== 'waiting' ? session.getFullStateSnapshot() : null,
          };
        }
      }
    }

    if (sessionToken && session.status !== 'waiting') {
      return { ok: false, expired: true, error: 'Your reserved spot has expired.' };
    }

    // New join checks (strict lock when session already started!)
    if (session.locked || session.status !== 'waiting') {
      return { ok: false, error: 'This session has already started and is locked to new players.' };
    }
    if (session.players.size >= session.maxPlayers) {
      return { ok: false, error: `Lobby is full (${session.players.size}/${session.maxPlayers} players).` };
    }

    // Prevent uncontrolled duplicate connection from same socket
    const already = this.socketToPlayer.get(socket.id);
    if (already && already.lobbyCode === code) {
      return { ok: false, error: 'You are already in this lobby.' };
    }
    this.leaveLobby(socket, false);

    // Ensure unique readable display name inside the lobby
    let name = sanitizeDisplayName(displayName);
    const existingNames = new Set(Array.from(session.players.values()).map(p => p.displayName.toLowerCase()));
    if (existingNames.has(name.toLowerCase())) {
      for (let suffix = 2; suffix <= 9; suffix++) {
        const cand = `${name.slice(0, 14)} ${suffix}`;
        if (!existingNames.has(cand.toLowerCase())) {
          name = cand;
          break;
        }
      }
    }

    const playerId = this._createPlayerId();
    const token = this._createOpaqueToken();
    const player = session.addPlayer(playerId, name, socket.id, token);
    if (!player) {
      return { ok: false, error: 'No player slot available.' };
    }

    this.socketToPlayer.set(socket.id, { lobbyCode: code, playerId });
    this.tokenIndex.set(token, { lobbyCode: code, playerId });
    socket.join(`lobby:${code}`);
    this.io.to(`lobby:${code}`).emit('lobby:update', session.getLobbySnapshot());

    return {
      ok: true,
      reconnected: false,
      lobbyCode: code,
      playerId,
      sessionToken: token,
      displayName: player.displayName,
      lobby: session.getLobbySnapshot(),
    };
  }

  getContext(socketId) {
    const rec = this.socketToPlayer.get(socketId);
    if (!rec) return null;
    const session = this.lobbies.get(rec.lobbyCode);
    if (!session) return null;
    const player = session.players.get(rec.playerId);
    if (!player) return null;
    return { session, player, lobbyCode: rec.lobbyCode, playerId: rec.playerId };
  }

  setReady(socketId, ready) {
    const ctx = this.getContext(socketId);
    if (!ctx || ctx.session.status !== 'waiting') return { ok: false, error: 'Not in waiting room.' };
    ctx.player.ready = Boolean(ready);
    ctx.session.lastActivityAt = Date.now();
    this.io.to(`lobby:${ctx.lobbyCode}`).emit('lobby:update', ctx.session.getLobbySnapshot());
    return { ok: true };
  }

  setDisplayName(socketId, rawName) {
    const ctx = this.getContext(socketId);
    if (!ctx || ctx.session.status !== 'waiting') return { ok: false, error: 'Name can only be changed in waiting room.' };
    ctx.player.displayName = sanitizeDisplayName(rawName);
    this.io.to(`lobby:${ctx.lobbyCode}`).emit('lobby:update', ctx.session.getLobbySnapshot());
    return { ok: true, displayName: ctx.player.displayName };
  }

  setMaxPlayers(socketId, maxPlayers) {
    const ctx = this.getContext(socketId);
    if (!ctx || ctx.session.status !== 'waiting') return { ok: false, error: 'Not in waiting room.' };
    if (ctx.playerId !== ctx.session.hostId) return { ok: false, error: 'Only the host can change player limit.' };
    const limit = Math.max(ctx.session.players.size, Math.max(2, Math.min(this.maxPlayersLimit, Number(maxPlayers) || 4)));
    ctx.session.maxPlayers = limit;
    this.io.to(`lobby:${ctx.lobbyCode}`).emit('lobby:update', ctx.session.getLobbySnapshot());
    return { ok: true, maxPlayers: limit };
  }

  kickPlayer(socketId, targetPlayerId) {
    const ctx = this.getContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a lobby.' };
    if (ctx.playerId !== ctx.session.hostId) return { ok: false, error: 'Only the host can remove players.' };
    if (targetPlayerId === ctx.playerId) return { ok: false, error: 'Host cannot kick themselves.' };
    const target = ctx.session.players.get(targetPlayerId);
    if (!target) return { ok: false, error: 'Player not found.' };

    if (target.sessionToken) this.tokenIndex.delete(target.sessionToken);
    if (target.socketId) {
      this.socketToPlayer.delete(target.socketId);
      const tSock = this.io.sockets.sockets.get(target.socketId);
      if (tSock) {
        tSock.emit('lobby:kicked', { reason: 'You were removed from the lobby by the host.' });
        tSock.leave(`lobby:${ctx.lobbyCode}`);
      }
    }
    ctx.session.removePlayerPermanently(targetPlayerId, 'kicked');
    return { ok: true };
  }

  closeLobby(socketId) {
    const ctx = this.getContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a lobby.' };
    if (ctx.playerId !== ctx.session.hostId) return { ok: false, error: 'Only the host can close the lobby.' };
    this._destroyLobby(ctx.lobbyCode, 'The lobby was closed by the host.');
    return { ok: true };
  }

  startGame(socketId, { skipOpening = false } = {}) {
    const ctx = this.getContext(socketId);
    if (!ctx || ctx.session.status !== 'waiting') return { ok: false, error: 'Lobby is not in waiting room.' };
    if (ctx.playerId !== ctx.session.hostId) return { ok: false, error: 'Only the lobby host can start the session.' };

    const connected = Array.from(ctx.session.players.values()).filter(p => p.connected);
    if (connected.length < 1) return { ok: false, error: 'No connected players in lobby.' };
    const unready = connected.filter(p => p.playerId !== ctx.session.hostId && !p.ready);
    if (unready.length > 0) {
      return { ok: false, error: `Waiting for ${unready.map(u => u.displayName).join(', ')} to ready up.` };
    }

    ctx.session.startCampaign({ skipOpening: Boolean(skipOpening) });
    return { ok: true };
  }

  leaveLobby(socket, isDisconnect = false) {
    const rec = this.socketToPlayer.get(socket.id);
    if (!rec) return;
    this.socketToPlayer.delete(socket.id);
    socket.leave(`lobby:${rec.lobbyCode}`);

    const session = this.lobbies.get(rec.lobbyCode);
    if (!session) return;
    const p = session.players.get(rec.playerId);
    if (!p) return;

    if (isDisconnect && session.status !== 'waiting') {
      // Preserve player identity & slot for reconnect grace period!
      session.markPlayerDisconnected(rec.playerId);
    } else {
      // Explicit leave or waiting-room disconnect -> remove immediately
      if (p.sessionToken) this.tokenIndex.delete(p.sessionToken);
      session.removePlayerPermanently(rec.playerId, 'left');
      if (session.players.size === 0) {
        this._destroyLobby(rec.lobbyCode, null);
      }
    }
  }

  _destroyLobby(code, notifyReason) {
    const session = this.lobbies.get(code);
    if (!session) return;
    session.stopLoop();
    if (notifyReason) {
      this.io.to(`lobby:${code}`).emit('lobby:closed', { reason: notifyReason });
    }
    for (const p of session.players.values()) {
      if (p.sessionToken) this.tokenIndex.delete(p.sessionToken);
      if (p.socketId) {
        this.socketToPlayer.delete(p.socketId);
        const s = this.io.sockets.sockets.get(p.socketId);
        s?.leave(`lobby:${code}`);
      }
    }
    this.lobbies.delete(code);
  }

  _sweep() {
    const now = Date.now();
    for (const [code, session] of this.lobbies.entries()) {
      // Remove disconnected players whose reconnect grace period has expired
      for (const p of Array.from(session.players.values())) {
        if (!p.connected && p.disconnectedAt && (now - p.disconnectedAt) >= this.reconnectGraceMs) {
          if (p.sessionToken) this.tokenIndex.delete(p.sessionToken);
          session.removePlayerPermanently(p.playerId, 'expired');
        }
      }
      // Expire empty or long-idle lobbies automatically
      const idleMs = now - session.lastActivityAt;
      const connectedCount = Array.from(session.players.values()).filter(x => x.connected).length;
      if (session.players.size === 0 || (connectedCount === 0 && idleMs > this.reconnectGraceMs * 2) || (session.status === 'waiting' && idleMs > this.lobbyIdleTtlMs)) {
        this._destroyLobby(code, null);
      }
    }
  }

  shutdown() {
    clearInterval(this._sweeper);
    for (const code of Array.from(this.lobbies.keys())) {
      this._destroyLobby(code, 'Server shutting down.');
    }
  }
}
