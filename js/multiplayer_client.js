/**
 * 5 Nights at Shornjays — Client Multiplayer Controller & Remote Avatar Synchronizer
 *
 * Connects exclusively through the central authoritative Node.js + Socket.IO server
 * (ZERO peer-to-peer connections, ZERO direct IP exposure, ZERO impact on offline single-player!).
 */

import * as THREE from 'three';
import { combineRigidMeshes } from './rigid_mesh.js';
import { createPlayerAvatarModel, animateCharacterModel } from './characters.js';

const MP_TOKEN_KEY = 'shornjays_mp_reconnect_v1';
const MP_NAME_KEY  = 'shornjays_mp_name_v1';
const MP_URL_KEY   = 'shornjays_mp_server_url';

function shortestAngleDiff(target, cur) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class MultiplayerClient {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.cb = callbacks;

    this.active = false;          // True while inside a multiplayer lobby or active co-op session
    this.connected = false;
    this.socket = null;
    this.serverUrl = this.resolveInitialServerUrl();

    this.lobbyCode = '';
    this.localPlayerId = null;
    this.hostId = null;
    this.displayName = this._loadSavedName();
    this.lobbyState = null;

    // Remote 3D security-worker avatars keyed by stable playerId
    this.remoteAvatars = new Map();
    const frustum = new THREE.Frustum();
    const viewProjection = new THREE.Matrix4();
    const bounds = new THREE.Sphere(new THREE.Vector3(), 1.85);
    this.updateView = camera => {
      camera.updateMatrixWorld();
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProjection);
    };
    this.inView = position => {
      bounds.center.copy(position);
      bounds.center.y += .95;
      return frustum.intersectsSphere(bounds);
    };
    this.rosterVersion = 0;
    this.lastMoveSentMs = 0;
    this.lastDriveSentMs = 0;
    this._loadedScriptUrl = null;
    window.addEventListener('pagehide', () => {
      if (!this.active) return;
      this._rememberGame();
      this.socket?.disconnect();
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted && this.active) this.socket?.connect();
    });
  }

  resolveInitialServerUrl() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const q = params.get('server');
      if (q && /^https?:\/\//i.test(q.trim())) {
        return this._cleanUrl(q);
      }
      const saved = localStorage.getItem(MP_URL_KEY);
      if (saved && /^https?:\/\//i.test(saved) &&
          !(window.location.hostname.endsWith('.github.io') && this._cleanUrl(saved) === window.location.origin)) {
        return this._cleanUrl(saved);
      }
      if (typeof window.SHORNJAYS_SERVER_URL === 'string' && window.SHORNJAYS_SERVER_URL.trim()) {
        return this._cleanUrl(window.SHORNJAYS_SERVER_URL);
      }
      if (!window.location.hostname.endsWith('.github.io') &&
          (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
        return this._cleanUrl(window.location.origin);
      }
    } catch { /* ignore */ }
    return '';
  }

  _cleanUrl(u) {
    return String(u || '').trim().replace(/\/+$/, '');
  }

  setServerUrl(raw) {
    const cleaned = this._cleanUrl(raw);
    if (cleaned && !/^https?:\/\//i.test(cleaned)) return false;
    if (cleaned !== this.serverUrl && this.socket) {
      if (this.active) return false;
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
    }
    this.serverUrl = cleaned;
    try {
      if (cleaned) localStorage.setItem(MP_URL_KEY, cleaned);
      else localStorage.removeItem(MP_URL_KEY);
    } catch { /* ignore */ }
    return true;
  }

  _loadSavedName() {
    try {
      return localStorage.getItem(MP_NAME_KEY) || 'Guard';
    } catch {
      return 'Guard';
    }
  }

  saveDisplayName(name) {
    this.displayName = String(name || 'Guard').trim().slice(0, 16) || 'Guard';
    try { localStorage.setItem(MP_NAME_KEY, this.displayName); } catch { /* ignore */ }
  }

  _saveReconnectToken(lobbyCode, token) {
    const ticket = { lobbyCode, token, server: this.serverUrl };
    this.ticket = ticket;
    try { sessionStorage.setItem(MP_TOKEN_KEY, JSON.stringify(ticket)); } catch {}
    this._rememberGame();
  }

  _rememberGame() {
    if (!this.ticket || this.lobbyState?.status === 'waiting') return;
    const ticket = { ...this.ticket, savedAt: Date.now() };
    try { localStorage.setItem(MP_TOKEN_KEY, JSON.stringify(ticket)); } catch {}
  }

  _forgetTicket(ticket) {
    if (!ticket) return;
    for (const store of ['sessionStorage', 'localStorage']) {
      try {
        const storage = window[store];
        if (JSON.parse(storage.getItem(MP_TOKEN_KEY))?.token === ticket.token) {
          storage.removeItem(MP_TOKEN_KEY);
        }
      } catch {}
    }
  }

  getSavedReconnectInfo() {
    for (const store of ['sessionStorage', 'localStorage']) {
      try {
        const saved = JSON.parse(window[store].getItem(MP_TOKEN_KEY));
        if (!saved?.token || !saved.lobbyCode || saved.server !== this.serverUrl) continue;
        if (saved.savedAt && Date.now() - saved.savedAt > 210000) continue;
        return saved;
      } catch {}
    }
    return null;
  }

  isHost() {
    return Boolean(this.active && this.localPlayerId && this.localPlayerId === this.hostId);
  }

  getLocalPlayerRecord() {
    if (!this.lobbyState?.players || !this.localPlayerId) return null;
    return this.lobbyState.players.find(p => p.playerId === this.localPlayerId) || null;
  }

  getSeatInfo() {
    const players = this.lobbyState?.players || [];
    const me = this.getLocalPlayerRecord();
    const occupied = players.map(p => Number(p.seatIndex ?? p.slot ?? 0));
    return {
      seatIndex: me ? Number(me.seatIndex ?? me.slot ?? 0) : 0,
      occupiedSeats: occupied.length > 0 ? occupied : [0],
    };
  }

  async _ensureSocketIoLoaded() {
    if (typeof window.io === 'function') return window.io;
    if (!this.serverUrl) {
      throw new Error('Multiplayer needs an online server. Enter its HTTPS address under Server Endpoint.');
    }
    // Free Render instances may need about a minute to wake after being idle.
    if (new URL(this.serverUrl).hostname.endsWith('.onrender.com')) {
      const deadline = Date.now() + 90000;
      while (Date.now() < deadline) {
        try {
          const response = await fetch(`${this.serverUrl}/health`, {
            cache: 'no-store', signal: AbortSignal.timeout(8000),
          });
          if (response.ok && (await response.json()).service === 'shornjays-mp') break;
        } catch { /* The hosting service is still waking or unavailable. */ }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      if (Date.now() >= deadline) throw new Error('The multiplayer server did not start in time. Try again shortly.');
    }
    const scriptUrl = `${this.serverUrl}/socket.io/socket.io.js`;
    if (this._loadedScriptUrl === scriptUrl && typeof window.io === 'function') return window.io;

    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = scriptUrl;
      s.async = true;
      s.crossOrigin = 'anonymous';
      const timer = setTimeout(() => {
        s.remove();
        reject(new Error('Could not reach multiplayer server (connection timed out).'));
      }, 6500);
      s.onload = () => {
        clearTimeout(timer);
        if (typeof window.io === 'function') {
          this._loadedScriptUrl = scriptUrl;
          resolve();
        } else {
          reject(new Error('Multiplayer client library failed to initialize.'));
        }
      };
      s.onerror = () => {
        clearTimeout(timer);
        s.remove();
        reject(new Error('Unable to connect to the multiplayer server. Make sure the server is running and online.'));
      };
      document.head.appendChild(s);
    });
    return window.io;
  }

  async connect() {
    if (this.socket && this.connected) return this.socket;
    const ioFn = await this._ensureSocketIoLoaded();

    if (this.socket) {
      try { this.socket.disconnect(); } catch { /* ignore */ }
      this.socket = null;
    }

    await new Promise((resolve, reject) => {
      const sock = ioFn(this.serverUrl, {
        // Start with HTTP polling so restrictive networks and browsers can
        // connect even when a WebSocket handshake is blocked. Socket.IO
        // upgrades automatically when a WebSocket is available.
        transports: ['polling', 'websocket'],
        tryAllTransports: true,
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 1200,
        timeout: 6500,
      });

      const onConnect = () => {
        cleanupInit();
        this.socket = sock;
        this.connected = true;
        this._bindSocketEvents(sock);
        this.cb.onConnectionState?.({ connected: true });
        resolve(sock);
      };
      const onError = (err) => {
        cleanupInit();
        try { sock.disconnect(); } catch { /* ignore */ }
        reject(new Error(err?.message || 'Unable to establish secure connection to multiplayer server.'));
      };
      const cleanupInit = () => {
        sock.off('connect', onConnect);
        sock.off('connect_error', onError);
      };
      sock.on('connect', onConnect);
      sock.on('connect_error', onError);
    });

    return this.socket;
  }

  _bindSocketEvents(sock) {
    const failed = (message, expired = false) => {
      if (!this.active || sock !== this.socket) return;
      sock.disconnect();
      this._cleanupSession(!expired);
      this.cb.onRejoinFailed?.(message);
    };
    sock.io.on('reconnect_failed', () => failed('Connection lost. Select Rejoin Game to retry.'));
    sock.on('disconnect', reason => {
      if (sock !== this.socket) return;
      this.connected = false;
      this._rememberGame();
      this.cb.onConnectionState?.({ connected: false, reconnecting: this.active });
      if (reason === 'io server disconnect') failed('Server disconnected. Select Rejoin Game to retry.');
    });

    sock.on('connect', () => {
      if (sock !== this.socket) return;
      if (!this.active) {
        this.connected = true;
        return;
      }
      const saved = this.ticket;
      if (!saved || saved.server !== this.serverUrl) return failed('Rejoin the lobby with its invite code.');
      const connection = sock.id;
      sock.timeout(10000).emit('lobby:join', {
        lobbyCode: saved.lobbyCode, displayName: this.displayName, sessionToken: saved.token,
      }, (err, res) => {
        if (sock !== this.socket || !this.active || this.ticket !== saved || !sock.connected || sock.id !== connection) return;
        if (err || !res?.ok) {
          failed(res?.error || 'Rejoin timed out. Select Rejoin Game to retry.', res?.expired);
          return;
        }
        this.connected = true;
        this.lastMove = null;
        this.localPlayerId = res.playerId;
        this.lobbyState = res.lobby;
        this.hostId = res.lobby.hostId;
        this._saveReconnectToken(res.lobbyCode, res.sessionToken);
        this._syncRemoteAvatarRoster(res.lobby.players);
        this.cb.onLobbyUpdate?.(res.lobby);
        if (res.fullState) this.cb.onFullState?.(res.fullState);
        this.cb.onConnectionState?.({ connected: true });
        this.cb.onToast?.('REJOINED GAME');
      });
    });

    sock.on('lobby:update', (lobby) => {
      this.lobbyState = lobby;
      this.hostId = lobby?.hostId || null;
      this._syncRemoteAvatarRoster(lobby?.players || []);
      this.cb.onLobbyUpdate?.(lobby);
    });

    sock.on('lobby:kicked', (d) => {
      this._cleanupSession();
      this.cb.onKicked?.(d?.reason || 'Removed from lobby by host.');
    });

    sock.on('lobby:closed', (d) => {
      this._cleanupSession();
      this.cb.onClosed?.(d?.reason || 'Lobby closed.');
    });

    sock.on('game:state_full', (snap) => {
      if (snap?.session) {
        this.lobbyState = snap.session;
        this._rememberGame();
        this.lastMove = null;
        this.hostId = snap.session.hostId;
        this._syncRemoteAvatarRoster(snap.session.players || []);
      }
      this.cb.onFullState?.(snap);
    });

    sock.on('game:reconcile', (snap) => {
      if (snap?.session) {
        this.lobbyState = snap.session;
        this.hostId = snap.session.hostId;
        this._syncRemoteAvatarRoster(snap.session.players || []);
      }
      this.cb.onReconcile?.(snap);
    });

    sock.on('game:tick', (tick) => {
      if (Date.now() >= (this.nextTicketRefresh || 0)) {
        this._rememberGame();
        this.nextTicketRefresh = Date.now() + 30000;
      }
      if (Array.isArray(tick?.players)) {
        if (this.lobbyState) this.lobbyState.players = tick.players;
        this._syncRemoteAvatarRoster(tick.players);
      }
      this.cb.onTick?.(tick);
    });

    sock.on('drive:sync', (d) => this.cb.onDriveSync?.(d));
    sock.on('player:correct', (d) => this.cb.onPlayerCorrect?.(d));
    sock.on('world:door_sync', (d) => this.cb.onDoorSync?.(d));
    sock.on('world:facility_sync', (d) => this.cb.onFacilitySync?.(d));
    sock.on('world:door_bang', (d) => this.cb.onDoorBang?.(d));
    sock.on('world:door_approach', (d) => this.cb.onDoorApproach?.(d));
    sock.on('world:strobe', (d) => this.cb.onStrobe?.(d));
    sock.on('systems:sync', (d) => this.cb.onSystemsSync?.(d));
    sock.on('pc:status', (d) => this.cb.onPcStatus?.(d));
    sock.on('pc:granted', (d) => this.cb.onPcGranted?.(d));
    sock.on('pc:cctv_sync', (d) => this.cb.onCctvSync?.(d));
    sock.on('cctv:interference', (d) => this.cb.onCctvInterference?.(d));
    sock.on('repair:granted', (d) => this.cb.onRepairGranted?.(d));
    sock.on('handover:update', (d) => this.cb.onHandoverUpdate?.(d));
    sock.on('dialogue:show', (d) => this.cb.onDialogue?.(d));
    sock.on('progression:update', (d) => this.cb.onProgressionUpdate?.(d));
    sock.on('event:enraged_davud', (d) => this.cb.onEnragedDavud?.(d));
    sock.on('player:killed', (d) => this.cb.onPlayerKilled?.(d));
    sock.on('game:over', (d) => this.cb.onGameOver?.(d));
    sock.on('game:hat_transition', (d) => this.cb.onHatTransition?.(d));
    sock.on('session:opening_greeting', (d) => this.cb.onOpeningGreeting?.(d));
    sock.on('ending:choice_open', (d) => this.cb.onEndingChoiceOpen?.(d));
    sock.on('ending:vote_update', (d) => this.cb.onEndingVoteUpdate?.(d));
    sock.on('ending:update', (d) => this.cb.onEndingUpdate?.(d));
    sock.on('ending:complete', (d) => this.cb.onEndingComplete?.(d));
    sock.on('session:toast', (d) => { if (d?.msg) this.cb.onToast?.(d.msg); });
  }

  // === LOBBY ACTIONS ===
  async createLobby(displayName, maxPlayers = 4) {
    this.saveDisplayName(displayName);
    const sock = await this.connect();
    return new Promise((resolve) => {
      sock.timeout(12000).emit('lobby:create', { displayName: this.displayName, maxPlayers }, (err, res) => {
        if (err) {
          sock.disconnect();
          return resolve({ ok: false, error: 'The server did not confirm lobby creation. Please try again.' });
        }
        if (res?.ok) {
          this.active = true;
          this.lobbyCode = res.lobbyCode;
          this.localPlayerId = res.playerId;
          this.displayName = res.displayName;
          this.lobbyState = res.lobby;
          this.hostId = res.lobby?.hostId || res.playerId;
          this._saveReconnectToken(res.lobbyCode, res.sessionToken);
          this._syncRemoteAvatarRoster(res.lobby?.players || []);
          this.cb.onLobbyUpdate?.(res.lobby);
        }
        resolve(res || { ok: false, error: 'Server did not respond.' });
      });
    });
  }

  async joinLobby(lobbyCode, displayName, explicitToken = null) {
    this.saveDisplayName(displayName);
    const sock = await this.connect();
    const saved = this.getSavedReconnectInfo();
    const cleanCode = String(lobbyCode || '').trim().toUpperCase();
    const tokenToUse = explicitToken || (saved && saved.lobbyCode === cleanCode ? saved.token : null);
    return new Promise((resolve) => {
      sock.timeout(12000).emit('lobby:join', {
        lobbyCode: cleanCode,
        displayName: this.displayName,
        sessionToken: tokenToUse,
      }, (err, res) => {
        if (err) {
          sock.disconnect();
          return resolve({ ok: false, error: 'The server did not confirm your join request. Please try again.' });
        }
        if (res?.expired && tokenToUse) this._forgetTicket({ token: tokenToUse });
        if (res?.ok) {
          this.active = true;
          this.lobbyCode = res.lobbyCode;
          this.localPlayerId = res.playerId;
          this.displayName = res.displayName;
          this.lobbyState = res.lobby;
          this.hostId = res.lobby?.hostId || null;
          this._saveReconnectToken(res.lobbyCode, res.sessionToken);
          this._syncRemoteAvatarRoster(res.lobby?.players || []);
          this.cb.onLobbyUpdate?.(res.lobby);
          if (res.fullState) this.cb.onFullState?.(res.fullState);
        }
        resolve(res || { ok: false, error: 'Server did not respond.' });
      });
    });
  }

  setReady(ready) {
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: false });
      this.socket.emit('lobby:ready', { ready: Boolean(ready) }, (res) => resolve(res || { ok: false }));
    });
  }

  setDisplayName(name) {
    this.saveDisplayName(name);
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: false });
      this.socket.emit('lobby:name', { displayName: this.displayName }, (res) => resolve(res || { ok: false }));
    });
  }

  setMaxPlayers(maxPlayers) {
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: false });
      this.socket.emit('lobby:max_players', { maxPlayers }, (res) => resolve(res || { ok: false }));
    });
  }

  kickPlayer(targetPlayerId) {
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: false });
      this.socket.emit('lobby:kick', { targetPlayerId }, (res) => resolve(res || { ok: false }));
    });
  }

  startGame({ skipOpening = false } = {}) {
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: false, error: 'Not connected.' });
      this.socket.emit('lobby:start', { skipOpening: Boolean(skipOpening) }, (res) => resolve(res || { ok: false }));
    });
  }

  closeLobby() {
    return new Promise((resolve) => {
      if (!this.socket || !this.active) return resolve({ ok: true });
      this.socket.emit('lobby:close', {}, () => {
        this._cleanupSession();
        resolve({ ok: true });
      });
    });
  }

  leaveLobby() {
    if (this.socket && this.active && !this.connected) {
      this.socket.disconnect();
    }
    if (this.socket && this.active && this.connected) {
      try { this.socket.emit('lobby:leave', {}); } catch { /* ignore */ }
    }
    this._cleanupSession();
  }

  _cleanupSession(keepTicket = false) {
    this.active = false;
    this.lobbyCode = '';
    this.localPlayerId = null;
    this.hostId = null;
    this.lobbyState = null;
    if (!keepTicket) this._forgetTicket(this.ticket);
    this.ticket = null;
    this.lastMove = null;
    this.clearRemoteAvatars();
  }

  // === REAL-TIME GAMEPLAY EMITTERS ===
  sendMove(x, z, yaw, pitch) {
    if (!this.active || !this.socket || !this.connected) return;
    const now = performance.now();
    if (now - this.lastMoveSentMs < 62) return; // ~16 Hz
    const last = this.lastMove;
    const stationary = last && last.x === x && last.z === z;
    // Send the stop once so the server changes walk to idle immediately.
    if (stationary && last.stationary && last.yaw === yaw && last.pitch === pitch &&
        now - this.lastMoveSentMs < 1000) return;
    this.lastMove = { x, z, yaw, pitch, stationary };
    this.lastMoveSentMs = now;
    this.socket.emit('player:move', { x, z, yaw, pitch });
  }

  sendDriveUpdate(driveState, force = false) {
    if (!this.active || !this.socket || !this.connected || !this.isHost()) return;
    const now = performance.now();
    if (!force && now - this.lastDriveSentMs < 75) return;
    this.lastDriveSentMs = now;
    this.socket.emit('drive:update', driveState);
  }

  sendInteract(targetId, kind = 'world') {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('world:interact', { targetId, kind });
  }

  sendVentStrobe() {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('world:strobe');
  }

  sendPcRequest(action, extra = {}) {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('pc:request', { action, ...extra });
  }

  sendRepairRequest(action, systemId) {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('repair:request', { action, systemId });
  }

  sendStartNightShift() {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('shift:start_night');
  }

  sendStartEveningShift() {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('shift:start_evening');
  }

  sendEndingVote(endingId) {
    if (!this.active || !this.socket || !this.connected) return;
    this.socket.emit('ending:vote', { endingId });
  }

  // === REMOTE 3D PLAYER AVATAR MANAGEMENT & SMOOTH INTERPOLATION ===
  _disposeAvatar(model) {
    this.scene.remove(model.root);
    const owned = new Set();
    model.root.traverse(part => {
      // Three.js shares the sprite quad across every nameplate.
      if (part.isMesh) owned.add(part.geometry);
      if (part.material) {
        owned.add(part.material);
        if (part.material.map) owned.add(part.material.map);
      }
    });
    for (const item of owned) item.dispose();
  }

  clearRemoteAvatars() {
    for (const rec of this.remoteAvatars.values()) {
      this._disposeAvatar(rec.model);
    }
    this.remoteAvatars.clear();
  }

  _syncRemoteAvatarRoster(players) {
    const version = ++this.rosterVersion;
    for (const p of players) {
      if (p.playerId === this.localPlayerId || p.connected === false) continue;
      let rec = this.remoteAvatars.get(p.playerId);
      if (!rec) {
        const model = createPlayerAvatarModel(p.slot ?? 1, p.displayName);
        // Keep the limb pivots independent, including the carried document.
        model.rig.traverse(group => {
          if (!group.isGroup) return;
          const batches = new Map();
          for (const part of group.children) {
            if (!part.isMesh || part.children.length || !part.geometry.index || part.material.transparent) continue;
            if (!batches.has(part.material)) batches.set(part.material, []);
            batches.get(part.material).push(part);
          }
          for (const batch of batches.values()) combineRigidMeshes(batch);
        });
        model.root.position.set(p.x || 0, p.floorY || 0, p.z || 0);
        model.root.rotation.y = (p.yaw || 0) + Math.PI;
        this.scene.add(model.root);
        rec = {
          playerId: p.playerId,
          slot: p.slot ?? 1,
          displayName: p.displayName,
          model,
          targetX: p.x || 0,
          targetFloorY: p.floorY || 0,
          targetZ: p.z || 0,
          targetYaw: (p.yaw || 0) + Math.PI,
          moveState: p.moveState || 'idle',
          carryingHandover: Boolean(p.carryingHandover),
          alive: Boolean(p.alive),
          connected: Boolean(p.connected),
          insideVent: Boolean(p.insideVent),
          walkPhase: 0,
          lastTag: '',
        };
        this.remoteAvatars.set(p.playerId, rec);
      }

      rec.version = version;
      rec.targetX = p.x ?? rec.targetX;
      rec.targetFloorY = p.floorY ?? rec.targetFloorY;
      rec.targetZ = p.z ?? rec.targetZ;
      rec.targetYaw = (p.yaw ?? 0) + Math.PI; // Facing direction matches player camera -Z forward
      rec.moveState = p.moveState || 'idle';
      rec.carryingHandover = Boolean(p.carryingHandover);
      rec.alive = Boolean(p.alive);
      rec.connected = Boolean(p.connected);
      rec.insideVent = Boolean(p.insideVent);

      const tag = !p.connected ? 'OFFLINE' : (!p.alive ? 'OUT' : (p.carryingHandover ? 'DOCS' : ''));
      if (rec.displayName !== p.displayName || rec.lastTag !== tag) {
        rec.displayName = p.displayName;
        rec.lastTag = tag;
        rec.model.updateLabel(p.displayName, tag);
      }
    }

    for (const [id, rec] of this.remoteAvatars) {
      if (rec.version !== version) {
        this._disposeAvatar(rec.model);
        this.remoteAvatars.delete(id);
      }
    }
  }

  getSpectateTargets() {
    if (!this.lobbyState?.players) return [];
    return this.lobbyState.players.filter(p => p.playerId !== this.localPlayerId && p.alive && p.connected);
  }

  getRemoteAvatarPos(playerId) {
    const rec = this.remoteAvatars.get(playerId);
    if (!rec) return null;
    return {
      x: rec.model.root.position.x,
      floorY: rec.model.root.position.y,
      z: rec.model.root.position.z,
      yaw: rec.model.root.rotation.y - Math.PI,
      insideVent: rec.insideVent,
      displayName: rec.displayName,
    };
  }

  updateRemoteAvatars(dt, time, localCamPos, hidePlayerId = null) {
    if (!this.active) return;
    const smoothK = Math.min(1, dt * 12.0);
    for (const rec of this.remoteAvatars.values()) {
      const m = rec.model;
      const shouldShow = rec.connected && rec.alive && rec.playerId !== hidePlayerId;
      m.root.visible = shouldShow;
      if (!shouldShow) continue;

      const prevX = m.root.position.x;
      const prevZ = m.root.position.z;
      const jumpD = Math.hypot(rec.targetX - prevX, rec.targetFloorY - m.root.position.y, rec.targetZ - prevZ);
      if (jumpD > 5.0) {
        m.root.position.set(rec.targetX, rec.targetFloorY, rec.targetZ);
        m.root.rotation.y = rec.targetYaw;
      } else {
        m.root.position.x += (rec.targetX - m.root.position.x) * smoothK;
        m.root.position.y += (rec.targetFloorY - m.root.position.y) * smoothK;
        m.root.position.z += (rec.targetZ - m.root.position.z) * smoothK;
        m.root.rotation.y += shortestAngleDiff(rec.targetYaw, m.root.rotation.y) * smoothK;
      }

      const moved = Math.hypot(m.root.position.x - prevX, m.root.position.z - prevZ);
      const animMode = rec.insideVent ? 'crawl' : (moved > 0.008 || rec.moveState === 'walk' ? 'walk' : 'idle');
      if (animMode === 'walk' || animMode === 'crawl') {
        rec.walkPhase += Math.max(dt * 4.5, moved * 4.4);
      }

      if (m.carryDocProp) {
        m.carryDocProp.visible = rec.carryingHandover;
      }

      if (!this.inView(m.root.position)) continue;
      animateCharacterModel(m, animMode, time, rec.walkPhase, false, { smoothDt: dt });
      if (rec.carryingHandover && animMode !== 'crawl') {
        // Slightly lift right forearm forward to hold handover packet cleanly!
        m.parts.rightArmPivot.rotation.x = -0.82;
      }

      // Small proximity nameplate (visible ONLY when reasonably nearby, <= 8.5m!)
      if (localCamPos && m.labelSprite && m.labelMat) {
        const d = m.root.position.distanceTo(localCamPos);
        m.labelSprite.visible = d <= 8.5;
        if (m.labelSprite.visible) {
          m.labelMat.opacity = d <= 5.5 ? 0.88 : Math.max(0.15, (8.5 - d) / 3.0 * 0.88);
        }
      }
    }
  }
}
