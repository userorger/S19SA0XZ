import { nightTasks } from '../js/night_tasks.js';
import { Office, OFFICE } from '../js/office.js';
/**
 * 5 Nights at Shornjays — Server-Authoritative Multiplayer Game Session
 *
 * Single source of truth for one private co-op lobby's entire shared game world:
 *   - Shared Opening Drive (1 car: Host drives, friends ride in passenger seats)
 *   - Shared Evening Shift (5 coworkers + 4 ambient workers + Christmas + Handover Task)
 *   - Shared Night Shift (Nights 1-5, strict NightDirector budgets, max 3 active enemies,
 *     shared doors/vents/cooler/temp/maintenance, 1-at-a-time Windows XS PC & shared CCTV,
 *     unified CCTV posing, Enraged Davud & Budgee, Spectator Mode, team survival)
 *   - Shared Lore, Ryan Thomas Secret Flag (`ryanThomasNoteFound`), & Both Night 5 Endings!
 *
 * Directly imports `js/config.js` and `js/night_director.js` so single-player and
 * multiplayer share ONE exact set of rules, nav nodes, budgets, and story progression.
 */

import {
  GAME_CONFIG,
  NAV_NODES,
  CAMERA_DEFS,
  CHARACTER_CAST,
  AMBIENT_WORKERS,
  EVENING_ACTIVITY_PROFILES,
  EVENING_HANDOVER_META,
  SYSTEM_DEFS,
  DAY_INSPECTABLES,
} from '../js/config.js';
import {
  NightDirector,
  NIGHTLY_LORE_CLUES,
  RYAN_OUTSIDE_NOTE,
  VINCENT_EVENING_DIALOGUES,
  NIGHTLY_DIALOGUES,
  AMBIENT_VINCENT_DENIAL,
} from '../js/night_director.js';
import { resolveServerPlayerStep, getServerRoomName } from './collision.js';

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function angleDiff(target, cur) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function findGraphPath(startId, goalId, ventPolicy = 'none', allowDayOnly = false) {
  if (startId === goalId) return [startId];
  const queue = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift();
    const last = path[path.length - 1];
    const node = NAV_NODES[last];
    if (!node) continue;
    for (const nextId of node.neighbors) {
      if (visited.has(nextId)) continue;
      const next = NAV_NODES[nextId];
      if (!next) continue;
      const isV = Boolean(next.isVent);
      if (ventPolicy === 'none' && isV) continue;
      if (ventPolicy === 'only' && !isV) continue;
      if (next.dayOnly && !allowDayOnly) continue;
      const nextPath = [...path, nextId];
      if (nextId === goalId) return nextPath;
      visited.add(nextId);
      queue.push(nextPath);
    }
  }
  return [startId];
}

// Static server-side world interaction coordinate lookup for distance validation
const INTERACT_POSITIONS = {
  monitor:            { x: -11.8, y: 0, z:  1.85, maxDist: 3.4, floor: 1 },
  cooler:             { x: -13.0, y: 0, z:  1.85, maxDist: 3.2, floor: 1 },
  officeLight:        { x: -10.5, y: 0, z:  1.85, maxDist: 3.2, floor: 1 },
  northDoor:          { x: -12.6, y: 0, z: -2.2,  maxDist: 3.3, floor: 1 },
  northLight:         { x:  -9.95,y: 0, z: -2.2,  maxDist: 3.3, floor: 1 },
  eastDoor:           { x:  -7.55,y: 0, z: -0.18, maxDist: 3.3, floor: 1 },
  eastLight:          { x:  -7.55,y: 0, z:  2.45, maxDist: 3.3, floor: 1 },
  ventHatch:          { x: -15.8, y: 0, z:  0.22, maxDist: 3.3, floor: 1 },
  ventCrawl:          { x: -15.7, y: 0, z: -0.9,  maxDist: 3.1, floor: 1 },
  bathDoor:           { x:   0.0, y: 4, z: -3.0,  maxDist: 3.4, floor: 2 },
  front_entrance_door:{ x:   0.0, y: 0, z: 10.35, maxDist: 3.6, floor: 1 },
  fuseBox:            { x: -15.7, y: 0, z:  4.4,  maxDist: 3.3, floor: 1 },
  repair_WEST_FAN:    { x: -16.8, y: 0, z: -4.5,  maxDist: 3.0, floor: 1 },
  repair_WIRING:      { x: -16.8, y: 0, z: -8.5,  maxDist: 3.0, floor: 1 },
  repair_COOLER_COIL: { x: -11.8, y: 0, z: -13.8, maxDist: 3.0, floor: 1 },
  repair_AIR_VALVE:   { x:  -5.6, y: 0, z: -13.2, maxDist: 3.1, floor: 1 },
  handover_docs:      { x:  -5.02,y: 0, z: -9.68, maxDist: 3.4, floor: 1 },
  handover_terminal:  { x:   3.4, y: 0, z: -8.8,  maxDist: 3.4, floor: 1 },
  handover_tray:      { x: -13.98,y: 4, z: -9.28, maxDist: 3.5, floor: 2 },
  ryan_outside_note:  { x: RYAN_OUTSIDE_NOTE.pos[0], y: 0, z: RYAN_OUTSIDE_NOTE.pos[2], maxDist: 4.0, floor: 1 },
  ending_car_entry:   { x:  -0.7, y: 0, z: 19.6,  maxDist: 4.2, floor: 1 },
  ending_ignite_facility: { x: 0.0, y: 0, z: -1.6, maxDist: 4.0, floor: 1 },
};

const EVENING_SPAWNS = [
  { x: -0.9, y: 0, z: 2.2, yaw: 0.0 },
  { x:  0.8, y: 0, z: 2.2, yaw: 0.0 },
  { x: -0.9, y: 0, z: 3.0, yaw: 0.0 },
  { x:  0.8, y: 0, z: 3.0, yaw: 0.0 },
];

const NIGHT_SPAWNS = [
  { x: -11.8, y: 0, z: 0.35, yaw: Math.PI },
  { x: -10.5, y: 0, z: 0.35, yaw: Math.PI },
  { x: -13.0, y: 0, z: 0.85, yaw: Math.PI },
  { x:  -9.6, y: 0, z: 1.35, yaw: Math.PI },
];

export class GameSession {
  constructor({ lobbyCode, campaignId, hostId, maxPlayers = 4, store, emitRoom, emitPlayer }) {
    this.lobbyCode = lobbyCode;
    this.campaignId = campaignId;
    this.hostId = hostId;
    this.maxPlayers = maxPlayers;
    this.store = store;
    this.emitRoom = emitRoom;
    this.emitPlayer = emitPlayer;

    this.status = 'waiting'; // 'waiting' | 'opening' | 'playing' | 'hat_transition' | 'ending_choice' | 'ending' | 'ending_screen' | 'gameover'
    this.locked = false;
    this.paused = false;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();

    // Players keyed by stable playerId
    this.players = new Map();

    // Shared Campaign Progression (persisted independently from single-player!)
    this.progression = {
      currentNight: 1,
      completedNights: [],
      discoveredClues: [],
      ryanThomasNoteFound: false,
      enragedLastNight: 0,
      endingsUnlocked: [],
      lastEnding: null,
      unlockedEmails: ['bailey_handover', 'kai_windows_xs', 'arkin_vent_memo', 'ryan_01'],
      readEmails: [],
      handoverCompleted: false,
    };

    // Shared World State
    this.world = {
      mode: 'day',
      currentNight: 1,
      dayMinutes: 19 * 60,
      nightSeconds: 0,
      temperature: GAME_CONFIG.TEMP_START,
      coolerOn: false,
      officeLightOn: true,
      doors: {
        northClosed: false,
        eastClosed: false,
        ventClosed: false,
        northLight: false,
        eastLight: false,
        bathClosed: true,
        frontLocked: false,
      },
      systems: {},
      pcOperatorId: null,
      activeCamIndex: 0,
      activeCamFloor: 1,
      cctvOpen: false,
      activeDialogue: null,
      hatTransitionT: 0,
      handoverTask: {
        stage: 0, // 0=briefed, 1=collected, 2=reviewed, 3=filed_complete
        carrierPlayerId: null,
        droppedPos: null,
        reviewed: false,
        reviewedBy: '',
        filedBy: '',
        acknowledged: false,
      },
      driveState: null,
      endingState: {
        choiceOpen: false,
        votes: {},
        endingType: null,
        stage: 'idle',
        hasFuel: false,
        hasLighter: false,
        fuelPos: [-12.5, 0.02, -7.2],
        lighterPos: [12.4, 0.94, -8.5],
        cinematicT: 0,
        bridgePhase: 'idle',
        bridgeBurnT: 0,
        finalEndingId: null,
      },
      gameOverInfo: null,
    };
    this._resetSystems();

    // Authoritative AI Director & Shared Entities
    this.director = new NightDirector();
    this.globalReleaseCooldown = 5.0;
    this.npcs = [];
    this.ambientWorkers = [];
    this.enragedBudgee = {
      active: false,
      phase: 'idle',
      x: 12.3, y: 1.5, z: -9.0, rotY: 0,
      waypoints: [], wpIdx: 0, speed: 8.0, targetSide: 'north',
    };
    this.vincentState = { visible: true, mode: 'day', nightNumber: 1, yellCooldown: 0, dialogueIndex: 0 };
    this._initEntities();

    // Fixed-timestep loop handles
    this._tickInterval = null;
    this._lastTickMs = Date.now();
    this._simTime = 0;
    this._netBroadcastAccum = 0;
    this._fullSnapAccum = 0;
    this._officeIntroElapsed = 0;
    this._officeIntroActive = false;
  }

  _resetSystems() {
    this.world.systems = {};
    for (const [id, def] of Object.entries(SYSTEM_DEFS)) {
      this.world.systems[id] = {
        id,
        health: 100,
        broken: false,
        activeRepairerId: null,
        label: def.label,
      };
    }
  }

  _initEntities() {
    this.npcs = CHARACTER_CAST.map((def, idx) => ({
      id: def.id,
      name: def.name,
      idx,
      def,
      nightOnly: Boolean(def.nightOnly),
      isVentNight: def.aiType === 'vent_crawler',
      visible: !def.nightOnly,
      hatOn: def.id !== 'shorn',
      x: 0, y: 0, z: 0, rotY: 0,
      currentNode: def.dayStartNode || def.nightStartNode,
      targetNode: def.dayStartNode || def.nightStartNode,
      path: [],
      patrolQueue: [],
      state: def.nightOnly ? 'absent' : 'day_activity',
      anim: 'idle',
      animOffset: idx * 1.37,
      formBlend: 0,
      cctvObserved: false,
      spotTarget: null,
      decisionTimer: 10,
      activityTimer: 8,
      poseSwitchTimer: 5,
      dayActIdx: 0,
      dayPoseIdx: 0,
      daySubState: 'performing',
      dayPose: 'idle',
      talkTimer: 0,
      dialogueIndex: 0,
      preferredSide: (def.id === 'sanjay' || def.id === 'davud') ? 'north' : 'east',
      agitation: 0,
      stunTimer: 0,
      doorTimer: 0,
      blockTimer: 0,
      hasBanged: false,
      bangingSide: null,
      cookTimer: 0,
      cookElapsed: 0,
      cutChecked: false,
      cutAnimTimer: 0,
      budgeeReleased: false,
    }));

    this.ambientWorkers = AMBIENT_WORKERS.map((def, idx) => ({
      id: def.id,
      name: def.name,
      idx,
      def,
      visible: true,
      x: 0, y: 0, z: 0, rotY: 0,
      currentNode: def.startNode,
      targetNode: def.startNode,
      path: [],
      state: 'seated_desk',
      anim: 'sit_work',
      animOffset: 7.1 + idx * 2.13,
      actIdx: 0,
      poseIdx: 0,
      activityTimer: 10,
      poseSwitchTimer: 5,
      talkTimer: 0,
      dialogueIndex: 0,
    }));
  }

  // =========================================================================
  // PLAYER MANAGEMENT & PRIVACY-SAFE SERIALIZATION
  // =========================================================================
  getAvailableSlot() {
    const used = new Set();
    for (const p of this.players.values()) used.add(p.slot);
    for (let i = 0; i < this.maxPlayers; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  addPlayer(playerId, displayName, socketId, sessionToken) {
    const slot = this.getAvailableSlot();
    if (slot < 0) return null;
    const sp = EVENING_SPAWNS[slot % EVENING_SPAWNS.length];
    const p = {
      playerId,
      slot,
      seatIndex: slot,
      displayName,
      socketId,
      sessionToken, // Strictly private — NEVER included in public player snapshots!
      x: sp.x,
      y: sp.y + GAME_CONFIG.EYE_HEIGHT,
      z: sp.z,
      floorY: sp.y,
      floor: 1,
      yaw: sp.yaw,
      pitch: -0.02,
      insideVent: false,
      moveState: 'idle',
      interactionState: 'none',
      room: 'Main Hall',
      alive: true,
      eliminatedReason: '',
      spectatingTargetId: null,
      connected: true,
      disconnectedAt: null,
      ready: playerId === this.hostId,
      lastMoveAt: Date.now(),
    };
    this.players.set(playerId, p);
    this.lastActivityAt = Date.now();
    return p;
  }

  getPublicPlayer(p) {
    return {
      playerId: p.playerId,
      slot: p.slot,
      seatIndex: p.seatIndex,
      displayName: p.displayName,
      isHost: p.playerId === this.hostId,
      x: +p.x.toFixed(3),
      y: +p.y.toFixed(3),
      z: +p.z.toFixed(3),
      floorY: +p.floorY.toFixed(3),
      floor: p.floor,
      yaw: +p.yaw.toFixed(3),
      pitch: +p.pitch.toFixed(3),
      insideVent: Boolean(p.insideVent),
      moveState: p.moveState,
      interactionState: p.interactionState,
      room: p.room,
      alive: Boolean(p.alive),
      spectatingTargetId: p.spectatingTargetId,
      connected: Boolean(p.connected),
      ready: Boolean(p.ready),
      carryingHandover: this.world.handoverTask.carrierPlayerId === p.playerId,
    };
  }

  getLobbySnapshot() {
    const players = Array.from(this.players.values())
      .sort((a, b) => a.slot - b.slot)
      .map(p => this.getPublicPlayer(p));
    return {
      lobbyCode: this.lobbyCode,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      status: this.status,
      locked: this.locked,
      paused: this.paused,
      players,
    };
  }

  getFullStateSnapshot() {
    return {
      session: this.getLobbySnapshot(),
      world: {
        mode: this.world.mode,
        teamTasks: this.teamTasks,
        currentNight: this.world.currentNight,
        dayMinutes: +this.world.dayMinutes.toFixed(2),
        nightSeconds: +this.world.nightSeconds.toFixed(2),
        temperature: +this.world.temperature.toFixed(2),
        coolerOn: this.world.coolerOn,
        officeLightOn: this.world.officeLightOn,
        doors: { ...this.world.doors },
        systems: Object.fromEntries(
          Object.entries(this.world.systems).map(([k, s]) => [
            k,
            { health: +s.health.toFixed(1), broken: s.broken, activeRepairerId: s.activeRepairerId },
          ])
        ),
        pcOperatorId: this.world.pcOperatorId,
        pcOperatorName: this.world.pcOperatorId ? (this.players.get(this.world.pcOperatorId)?.displayName || '') : '',
        activeCamIndex: this.world.activeCamIndex,
        activeCamFloor: this.world.activeCamFloor,
        cctvOpen: this.world.cctvOpen,
        handoverTask: { ...this.world.handoverTask },
        driveState: this.world.driveState ? { ...this.world.driveState } : null,
        endingState: {
          ...this.world.endingState,
          votes: { ...this.world.endingState.votes },
        },
        gameOverInfo: this.world.gameOverInfo,
        hatTransitionT: +this.world.hatTransitionT.toFixed(3),
      },
      npcs: this._serializeNpcs(),
      workers: this._serializeWorkers(),
      budgee: {
        active: this.enragedBudgee.active,
        phase: this.enragedBudgee.phase,
        x: +this.enragedBudgee.x.toFixed(2),
        y: +this.enragedBudgee.y.toFixed(2),
        z: +this.enragedBudgee.z.toFixed(2),
        rotY: +this.enragedBudgee.rotY.toFixed(2),
      },
      vincent: { ...this.vincentState },
      progression: {
        ...this.progression,
        completedNights: [...this.progression.completedNights],
        discoveredClues: [...this.progression.discoveredClues],
        endingsUnlocked: [...this.progression.endingsUnlocked],
        unlockedEmails: [...this.progression.unlockedEmails],
        readEmails: [...this.progression.readEmails],
      },
      director: this.director.getStateSnapshot(),
    };
  }

  _serializeNpcs() {
    return this.npcs.map(a => ({
      id: a.id,
      visible: a.visible,
      hatOn: a.hatOn,
      node: a.currentNode,
      targetNode: a.targetNode,
      state: a.state,
      anim: a.anim,
      animOffset: a.animOffset,
      formBlend: +a.formBlend.toFixed(3),
      cctvObserved: a.cctvObserved,
      inVent: Boolean(NAV_NODES[a.currentNode]?.isVent || NAV_NODES[a.targetNode]?.isVent),
      x: +a.x.toFixed(2),
      y: +a.y.toFixed(2),
      z: +a.z.toFixed(2),
      rotY: +a.rotY.toFixed(2),
    }));
  }

  _serializeWorkers() {
    return this.ambientWorkers.map(w => ({
      id: w.id,
      visible: w.visible,
      state: w.state,
      anim: w.anim,
      animOffset: w.animOffset,
      x: +w.x.toFixed(2),
      y: +w.y.toFixed(2),
      z: +w.z.toFixed(2),
      rotY: +w.rotY.toFixed(2),
    }));
  }

  // =========================================================================
  // LIFECYCLE, DISCONNECT / RECONNECT & HOST MIGRATION
  // =========================================================================
  startLoop() {
    if (this._tickInterval) return;
    this._lastTickMs = Date.now();
    this._tickInterval = setInterval(() => this._tick(), 66); // ~15 Hz authoritative tick
  }

  stopLoop() {
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
  }

  _persistCampaign() {
    this.store?.saveCampaign(this.campaignId, this.lobbyCode, this.progression);
  }

  _syncStoryEmails() {
    const n = this.progression.currentNight;
    const rn = this.progression.ryanThomasNoteFound;
    const add = (id) => {
      if (!this.progression.unlockedEmails.includes(id)) this.progression.unlockedEmails.push(id);
    };
    if (n >= 1) add('ryan_01');
    if (n >= 3 || (n >= 2 && rn)) add('ryan_02');
    if (n >= 4 || (n >= 3 && rn)) add('ryan_03');
  }

  releasePlayerLocks(playerId, dropHandover = true) {
    if (this.world.pcOperatorId === playerId) {
      this.world.pcOperatorId = null;
      this.world.cctvOpen = false;
      this.emitRoom('pc:status', { pcOperatorId: null, pcOperatorName: '', cctvOpen: false });
    }
    for (const sys of Object.values(this.world.systems)) {
      if (sys.activeRepairerId === playerId) {
        sys.activeRepairerId = null;
      }
    }
    if (dropHandover && this.world.handoverTask.carrierPlayerId === playerId && this.world.handoverTask.stage < 3) {
      const p = this.players.get(playerId);
      this.world.handoverTask.carrierPlayerId = null;
      // Safely return unique document back to 1F Main Hall Printer (always 100% recoverable!)
      this.world.handoverTask.droppedPos = null;
      this.emitRoom('handover:update', {
        handoverTask: { ...this.world.handoverTask },
        toast: `${p?.displayName || 'PLAYER'} DISCONNECTED — UPDATE DOCUMENTS RETURNED TO 1F PRINTER`,
      });
    }
    if (this.world.activeDialogue?.playerId === playerId) {
      this.world.activeDialogue = null;
    }
  }

  markPlayerDisconnected(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.connected = false;
    p.socketId = null;
    p.disconnectedAt = Date.now();
    p.interactionState = 'disconnected';
    p.moveState = 'idle';
    this.releasePlayerLocks(playerId, true);

    // Host migration if host disconnected while other connected players remain!
    if (this.hostId === playerId) {
      const nextHost = Array.from(this.players.values())
        .filter(x => x.connected && x.playerId !== playerId)
        .sort((a, b) => a.slot - b.slot)[0];
      if (nextHost) {
        this.hostId = nextHost.playerId;
        this.emitRoom('session:toast', { msg: `${nextHost.displayName.toUpperCase()} IS NOW LOBBY HOST` });
      }
    }

    // If ALL players disconnected during active session, pause cleanly until someone reconnects!
    const connectedCount = Array.from(this.players.values()).filter(x => x.connected).length;
    if (connectedCount === 0 && this.status !== 'waiting') {
      this.paused = true;
    }

    this.emitRoom('lobby:update', this.getLobbySnapshot());
  }

  reconnectPlayer(playerId, newSocketId) {
    const p = this.players.get(playerId);
    if (!p) return null;
    p.connected = true;
    p.socketId = newSocketId;
    p.disconnectedAt = null;
    p.interactionState = 'none';
    this.paused = false;
    this.lastActivityAt = Date.now();

    // If lobby had no connected host, reclaim host cleanly
    const curHost = this.players.get(this.hostId);
    if (!curHost || !curHost.connected) {
      this.hostId = playerId;
    }

    this.emitRoom('lobby:update', this.getLobbySnapshot());
    this.emitRoom('session:toast', { msg: `${p.displayName.toUpperCase()} RECONNECTED` });
    return p;
  }

  removePlayerPermanently(playerId, reason = 'left') {
    const p = this.players.get(playerId);
    if (!p) return;
    this.releasePlayerLocks(playerId, true);
    this.players.delete(playerId);

    if (this.hostId === playerId) {
      const nextHost = Array.from(this.players.values())
        .filter(x => x.connected)
        .sort((a, b) => a.slot - b.slot)[0]
        || Array.from(this.players.values()).sort((a, b) => a.slot - b.slot)[0];
      this.hostId = nextHost ? nextHost.playerId : null;
    }

    this.emitRoom('lobby:update', this.getLobbySnapshot());
    if (reason === 'expired') {
      this.emitRoom('session:toast', { msg: `${p.displayName.toUpperCase()} TIMED OUT AND LEFT THE SESSION` });
    }
    this._checkTeamElimination();
  }

  // =========================================================================
  // GAME PHASE TRANSITIONS (OPENING -> EVENING -> HAT REMOVAL -> NIGHT -> ENDINGS)
  // =========================================================================
  startCampaign({ skipOpening = false } = {}) {
    this.locked = true;
    this.paused = false;
    this.progression.currentNight = Math.max(1, Math.min(5, this.progression.currentNight || 1));
    this._syncStoryEmails();
    this._persistCampaign();

    // Reassign contiguous vehicle seat indices (Host = 0 Driver, others = 1..3 Passengers)
    const sorted = Array.from(this.players.values()).sort((a, b) => {
      if (a.playerId === this.hostId) return -1;
      if (b.playerId === this.hostId) return 1;
      return a.slot - b.slot;
    });
    sorted.forEach((p, idx) => { p.seatIndex = idx; p.alive = true; p.spectatingTargetId = null; });

    if (skipOpening) {
      this.enterEveningShift({ fromOpening: false });
      return;
    }

    this.status = 'opening';
    this.world.mode = 'day';
    this.world.currentNight = this.progression.currentNight;
    this.world.driveState = {
      t: 0,
      carDist: 0,
      speed: 13.8,
      latOffset: 0.72,
      steerInput: 0,
      turnSignal: 0,
      wipersOn: false,
      radioOn: true,
      inPark: false,
      engineOff: false,
      returnMode: false,
      bridgePhase: 'idle',
      bridgeBurnT: 0,
    };
    this.startLoop();
    this.emitRoom('game:state_full', this.getFullStateSnapshot());
  }

  enterEveningShift({ fromOpening = false } = {}) {
    this.status = 'playing';
    this.paused = false;
    this.world.mode = 'day';
    this.world.currentNight = this.progression.currentNight;
    this.world.dayMinutes = 19 * 60;
    this.world.coolerOn = false;
    this.world.officeLightOn = true;
    this.world.pcOperatorId = null;
    this.world.cctvOpen = false;
    this.world.activeDialogue = null;
    this.world.driveState = null;
    this.world.gameOverInfo = null;
    this.world.doors = {
      northClosed: false, eastClosed: false, ventClosed: false,
      northLight: false, eastLight: false, bathClosed: true, frontLocked: false,
    };
    this._resetSystems();
    this._syncStoryEmails();

    // Reset Evening Update Handover task cleanly for this Evening Shift!
    this.world.handoverTask = {
      stage: this.progression.handoverCompleted ? 3 : 0,
      carrierPlayerId: null,
      droppedPos: null,
      reviewed: Boolean(this.progression.handoverCompleted),
      reviewedBy: '',
      filedBy: '',
      acknowledged: Boolean(this.progression.handoverCompleted),
    };

    // Place all players cleanly in the 1F Entrance / Main Hall and revive anyone eliminated earlier
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = EVENING_SPAWNS[idx % EVENING_SPAWNS.length];
      idx++;
      p.x = sp.x; p.z = sp.z; p.floorY = 0; p.floor = 1;
      p.y = GAME_CONFIG.EYE_HEIGHT; p.yaw = sp.yaw; p.pitch = -0.02;
      p.insideVent = false; p.alive = true; p.spectatingTargetId = null;
      p.moveState = 'idle'; p.interactionState = 'none';
      p.room = 'Main Hall';
    }

    this._resetNpcsForEvening(fromOpening);
    this._officeIntroActive = Boolean(fromOpening);
    this._officeIntroElapsed = 0;

    this.startLoop();
    this.emitRoom('game:state_full', this.getFullStateSnapshot());
    if (fromOpening) {
      this.emitRoom('session:opening_greeting', { active: true });
    }
  }

  _resetNpcsForEvening(fromOpening) {
    const n = this.world.currentNight;
    const greetSpots = {
      bailey: { x: -1.1, z: -2.1, node: 'MAIN_CENTER', rotY:  0.25 },
      rohan:  { x:  1.4, z: -2.4, node: 'MAIN_CENTER', rotY: -0.35 },
      davud:  { x: -2.5, z: -3.2, node: 'MAIN_SW',     rotY:  0.52 },
      arkin:  { x:  2.7, z: -3.3, node: 'MAIN_SE',     rotY: -0.58 },
      sanjay: { x:  0.1, z: -3.6, node: 'MAIN_CENTER', rotY:  0.05 },
    };

    for (const a of this.npcs) {
      a.path = [];
      a.cctvObserved = false;
      a.talkTimer = 0;
      if (a.nightOnly) {
        a.visible = false;
        a.hatOn = false;
        a.state = 'absent';
        continue;
      }
      a.visible = true;
      a.hatOn = true;
      a.state = 'day_activity';
      a.dayActIdx = 0;
      a.dayPoseIdx = 0;
      a.daySubState = 'performing';
      a.poseSwitchTimer = randRange(4.5, 7.5);
      const prof = EVENING_ACTIVITY_PROFILES[a.id];
      const act0 = prof?.activities?.[0];
      if (fromOpening && greetSpots[a.id]) {
        const gs = greetSpots[a.id];
        a.x = gs.x; a.y = 0; a.z = gs.z; a.rotY = gs.rotY;
        a.currentNode = gs.node; a.targetNode = gs.node;
        a.dayPose = 'talk'; a.anim = 'talk';
        a.activityTimer = 26.0;
      } else if (act0?.pos) {
        a.x = act0.pos[0]; a.y = act0.pos[1]; a.z = act0.pos[2]; a.rotY = act0.rotY || 0;
        a.currentNode = act0.node; a.targetNode = act0.node;
        a.dayPose = act0.poses?.[0] || 'idle'; a.anim = a.dayPose;
        a.activityTimer = randRange(act0.dur[0], act0.dur[1]);
      }
    }

    for (const w of this.ambientWorkers) {
      w.visible = true;
      w.path = [];
      w.talkTimer = 0;
      w.actIdx = 0;
      w.poseIdx = 0;
      const prof = EVENING_ACTIVITY_PROFILES[w.id];
      const act0 = prof?.activities?.[0];
      w.currentNode = act0?.node || w.def.startNode;
      w.targetNode = w.currentNode;
      if (act0?.pos) {
        w.x = act0.pos[0]; w.y = act0.pos[1]; w.z = act0.pos[2]; w.rotY = act0.rotY || 0;
        w.state = act0.isDesk ? 'seated_desk' : 'performing';
        w.anim = act0.poses?.[0] || 'sit_work';
        w.activityTimer = (w.def.startDelay || 3.0) + randRange(act0.dur[0] * 0.5, act0.dur[1] * 0.8);
      }
      w.poseSwitchTimer = randRange(4.2, 7.0);
    }

    this.enragedBudgee.active = false;
    this.vincentState = {
      visible: n < 4,
      mode: 'day',
      nightNumber: n,
      yellCooldown: 0,
      dialogueIndex: 0,
    };
  }

  beginHatRemovalToNight() {
    if (this.status !== 'playing' || this.world.mode !== 'day') return;
    this.status = 'hat_transition';
    this.world.hatTransitionT = 0;
    this.world.pcOperatorId = null;
    this.world.cctvOpen = false;
    this.world.activeDialogue = null;
    this.emitRoom('game:hat_transition', { duration: 2.35 });
  }

  enterNightShift() {
    const n = Math.max(1, Math.min(5, this.progression.currentNight || 1));
    this.status = 'playing';
    this.paused = false;
    this.world.mode = 'night';
    this.world.currentNight = n;
    this.world.nightSeconds = 0;
    this.office = new Office(n);
    this.teamTasks = null;
    this.outage = 0;
    this.world.temperature = GAME_CONFIG.TEMP_START;
    this.world.coolerOn = false;
    this.world.officeLightOn = true;
    this.world.pcOperatorId = null;
    this.world.cctvOpen = false;
    this.world.activeCamIndex = 0;
    this.world.activeCamFloor = 1;
    this.world.activeDialogue = null;
    this.world.gameOverInfo = null;
    this.world.doors = {
      northClosed: false, eastClosed: false, ventClosed: false,
      northLight: false, eastLight: false, bathClosed: true,
      frontLocked: n !== 1, // Night 1 safe exterior window 12 AM - 3 AM!
    };
    this._resetSystems();
    this._syncStoryEmails();

    // Place all players inside Security Office (reviving everyone for the new night!)
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = NIGHT_SPAWNS[idx % NIGHT_SPAWNS.length];
      idx++;
      p.x = sp.x; p.z = sp.z; p.floorY = 0; p.floor = 1;
      p.y = GAME_CONFIG.EYE_HEIGHT; p.yaw = sp.yaw; p.pitch = -0.05;
      p.insideVent = false; p.alive = true; p.spectatingTargetId = null;
      p.moveState = 'idle'; p.interactionState = 'none';
      p.room = 'Security Office';
    }

    // Initialize shared NightDirector with strict Nights 1-5 attack budgets!
    this.director.startNight(n, { isDev: false, enragedLastNight: this.progression.enragedLastNight });
    this.globalReleaseCooldown = n === 1 ? 6.0 : 4.0;
    const rules = this.director.getRules();

    for (const a of this.npcs) {
      a.visible = true;
      a.hatOn = false;
      a.currentNode = a.def.nightStartNode;
      a.targetNode = a.currentNode;
      a.path = [];
      a.patrolQueue = [];
      a.spotTarget = null;
      a.state = 'in_bedroom';
      a.anim = 'idle';
      a.cctvObserved = false;
      a.agitation = 0;
      a.stunTimer = 0;
      a.doorTimer = 0;
      a.blockTimer = 0;
      a.hasBanged = false;
      a.bangingSide = null;
      a.cookTimer = 0;
      a.cookElapsed = 0;
      a.cutChecked = false;
      a.cutAnimTimer = 0;
      a.budgeeReleased = false;
      a.formBlend = (a.id === 'shorn' && n >= 2) ? 1.0 : 0.0;
      const node = NAV_NODES[a.currentNode];
      if (node) { a.x = node.x; a.y = node.y; a.z = node.z; }
      a.rotY = 0;
      const [bMin, bMax] = a.def.bedroomIdle || [18, 36];
      a.decisionTimer = randRange(bMin * 0.55, bMax * 0.85) * (rules.bedroomIdleMult || 1.0) + a.idx * 3.5;
      if (n === 1 && a.id === 'shorn') a.decisionTimer = randRange(16, 26);
    }

    for (const w of this.ambientWorkers) {
      w.visible = false;
      w.state = 'absent';
    }

    this.enragedBudgee.active = false;
    this.vincentState = { visible: n < 4, mode: 'night', nightNumber: n, yellCooldown: 0, dialogueIndex: 0 };

    this._persistCampaign();
    this.startLoop();
    this.emitRoom('game:state_full', this.getFullStateSnapshot());
    this.emitRoom('session:toast', { msg: `12 AM — NIGHT ${n} · SURVIVE UNTIL 6 AM TOGETHER` });
  }

  // =========================================================================
  // CLIENT INPUT & INTERACTION VALIDATORS (STRICT SERVER AUTHORITY!)
  // =========================================================================
  handlePlayerMove(playerId, payload) {
    if (this.paused || (this.status !== 'playing' && this.status !== 'ending')) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected || !p.alive) return;
    if (this.status === 'ending' && (this.world.endingState.stage === 'burn_cinematic' || this.world.endingState.stage === 'bridge_drive')) return;

    const reqX = Number(payload?.x);
    const reqZ = Number(payload?.z);
    const yaw = Number(payload?.yaw);
    const pitch = Number(payload?.pitch);

    const activeDoors = this.world.mode === 'day'
      ? { northClosed: false, eastClosed: false, ventClosed: false, bathClosed: this.world.doors.bathClosed, frontLocked: false }
      : this.world.doors;

    const res = resolveServerPlayerStep(p.x, p.floorY, p.z, reqX, reqZ, activeDoors, 1.85);
    const moved = Math.hypot(res.x - p.x, res.z - p.z);
    p.x = res.x;
    p.z = res.z;
    p.floorY = res.floorY;
    p.floor = res.floor;
    p.insideVent = res.insideVent;
    p.y = res.floorY + (res.insideVent ? GAME_CONFIG.VENT_EYE_HEIGHT : GAME_CONFIG.EYE_HEIGHT);
    if (Number.isFinite(yaw)) p.yaw = yaw;
    if (Number.isFinite(pitch)) p.pitch = Math.max(-1.4, Math.min(1.4, pitch));
    p.moveState = res.insideVent ? 'crawl' : (moved > 0.025 ? 'walk' : 'idle');
    p.room = getServerRoomName(p.x, p.floorY, p.z);
    p.lastMoveAt = Date.now();

    if (res.corrected) {
      this.emitPlayer(playerId, 'player:correct', {
        x: p.x, floorY: p.floorY, z: p.z, floor: p.floor, insideVent: p.insideVent,
      });
    }
  }

  handleDriveUpdate(playerId, drivePayload) {
    if (playerId !== this.hostId) return; // Only lobby host drives the shared vehicle!
    if (this.status === 'opening' && drivePayload) {
      const prevT = this.world.driveState?.t || 0;
      const nextT = Math.max(prevT, Math.min(75.5, Number(drivePayload.t) || prevT));
      this.world.driveState = {
        ...this.world.driveState,
        t: nextT,
        carDist: Number(drivePayload.carDist) || 0,
        speed: Math.max(0, Math.min(20, Number(drivePayload.speed) || 0)),
        latOffset: Math.max(-2.4, Math.min(2.4, Number(drivePayload.latOffset) || 0)),
        steerInput: Math.max(-1, Math.min(1, Number(drivePayload.steerInput) || 0)),
        turnSignal: [-1, 0, 1].includes(drivePayload.turnSignal) ? drivePayload.turnSignal : 0,
        wipersOn: Boolean(drivePayload.wipersOn),
        radioOn: Boolean(drivePayload.radioOn),
        inPark: Boolean(drivePayload.inPark),
        engineOff: Boolean(drivePayload.engineOff),
      };
      this.emitRoom('drive:sync', this.world.driveState);
      if (nextT >= 75.0 || drivePayload.finished) {
        this.enterEveningShift({ fromOpening: true });
      }
      return;
    }

    if (this.status === 'ending' && this.world.endingState.endingType === 'the_bridge' && this.world.endingState.stage === 'bridge_drive') {
      this.world.driveState = {
        ...(this.world.driveState || {}),
        returnMode: true,
        t: Number(drivePayload?.t) || 0,
        carDist: Number(drivePayload?.carDist) || 0,
        speed: Number(drivePayload?.speed) || 0,
        latOffset: Number(drivePayload?.latOffset) || 0,
        steerInput: Number(drivePayload?.steerInput) || 0,
        inPark: Boolean(drivePayload?.inPark),
        bridgePhase: drivePayload?.bridgePhase || this.world.endingState.bridgePhase,
        chase: drivePayload?.chase,
        bridgeBurnT: Number(drivePayload?.bridgeBurnT) || 0,
      };
      if (drivePayload?.bridgePhase) {
        this.world.endingState.bridgePhase = drivePayload.bridgePhase;
      }
      this.emitRoom('drive:sync', this.world.driveState);
      if (drivePayload?.finished) {
        this._completeEnding('the_bridge');
      }
    }
  }

  _checkNear(player, targetPos, maxDist = 3.5) {
    if (!player || !targetPos) return false;
    const d = Math.hypot(player.x - targetPos.x, (player.floorY - (targetPos.y || 0)) * 1.4, player.z - targetPos.z);
    return d <= maxDist;
  }

  handleWorldInteract(playerId, payload) {
    if (this.world.mode === 'night' && this.office?.power === 0) return;
    if (this.paused || (this.status !== 'playing' && this.status !== 'ending')) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected || !p.alive) return;
    const targetId = String(payload?.targetId || '');
    const kind = String(payload?.kind || 'world');

    const task = nightTasks.find(item => item.id === targetId);
    if (task) {
      if (kind !== 'world' || this.status !== 'playing' || this.world.mode !== 'night' ||
          !this.teamTasks?.includes(targetId) || !this._checkNear(p, task, 2.4)) return;
      this.teamTasks = this.teamTasks.filter(id => id !== targetId);
      this.emitRoom('session:toast', { msg: this.teamTasks.length ?
        task.name.toUpperCase() + ' · DONE' : 'TEAM TASKS COMPLETE · POWER STABILIZED' });
      return;
    }

    // === 1. NPC DIALOGUE INTERACTION (Evening Shift ONLY, non-duplicate lock!) ===
    if (kind === 'npc') {
      if (this.world.mode !== 'day' || this.status !== 'playing') return;
      if (targetId === 'vincent_liew') {
        if (!this.vincentState.visible) return;
        if (!this._checkNear(p, { x: 3.58, y: 4.0, z: -5.2 }, 4.0)) return;
        const pool = VINCENT_EVENING_DIALOGUES[this.world.currentNight] || VINCENT_EVENING_DIALOGUES[1];
        const line = pool[this.vincentState.dialogueIndex % pool.length];
        this.vincentState.dialogueIndex++;
        this.emitRoom('dialogue:show', {
          speaker: 'VINCENT LIEW — 2F BATHROOM',
          text: line,
          initiatorId: playerId,
          npcId: 'vincent_liew',
          pos: { x: 3.58, y: 4.0, z: -5.2 },
          vincentYell: true,
        });
        return;
      }

      const npc = this.npcs.find(a => a.id === targetId && a.visible && !a.nightOnly)
        || this.ambientWorkers.find(w => w.id === targetId && w.visible);
      if (!npc || !this._checkNear(p, npc, 3.6)) return;

      // Prevent duplicate conflicting dialogue while another player is mid-conversation with same NPC
      if (this.world.activeDialogue && this.world.activeDialogue.npcId === npc.id && Date.now() < this.world.activeDialogue.until) {
        this.emitPlayer(playerId, 'session:toast', { msg: `${npc.name} IS CURRENTLY SPEAKING WITH ANOTHER GUARD` });
        return;
      }

      let line = '';
      if (npc.id === 'bailey' && this.world.handoverTask.stage === 0) {
        line = EVENING_HANDOVER_META.briefing;
      } else if (npc.id === 'bailey' && this.world.handoverTask.stage === 3 && !this.world.handoverTask.acknowledged) {
        this.world.handoverTask.acknowledged = true;
        line = EVENING_HANDOVER_META.acknowledgement;
        this.emitRoom('handover:update', { handoverTask: { ...this.world.handoverTask } });
      } else if (this.npcs.includes(npc)) {
        const nightLines = NIGHTLY_DIALOGUES[npc.id]?.[this.world.currentNight];
        const pool = (nightLines && nightLines.length > 0) ? nightLines : npc.def.dialogues;
        line = pool[npc.dialogueIndex % pool.length];
        npc.dialogueIndex++;
      } else {
        if (this.world.currentNight >= 4 && npc.dialogueIndex % 2 === 0) {
          line = AMBIENT_VINCENT_DENIAL[npc.idx % AMBIENT_VINCENT_DENIAL.length];
        } else {
          line = npc.def.dialogues[npc.dialogueIndex % npc.def.dialogues.length];
        }
        npc.dialogueIndex++;
      }

      npc.talkTimer = 5.0;
      this.world.activeDialogue = { playerId, npcId: npc.id, until: Date.now() + 4500 };
      this.emitRoom('dialogue:show', {
        speaker: `${npc.name} — ${(npc.def.dayRole || 'STAFF').toUpperCase()}`,
        text: line,
        initiatorId: playerId,
        npcId: npc.id,
        pos: { x: npc.x, y: npc.y, z: npc.z },
      });
      return;
    }

    // === 2. NIGHT 5 SHARED ENDING INTERACTIONS ===
    if (this.status === 'ending') {
      const es = this.world.endingState;
      if (targetId === 'ending_pickup_fuel' && !es.hasFuel && (es.stage === 'collect' || es.stage === 'collect_escape')) {
        if (!this._checkNear(p, { x: es.fuelPos[0], y: 0, z: es.fuelPos[2] }, 3.8)) return;
        es.hasFuel = true;
        this._checkEndingCollection(p.displayName);
        return;
      }
      if (targetId === 'ending_pickup_lighter' && !es.hasLighter && (es.stage === 'collect' || es.stage === 'collect_escape')) {
        if (!this._checkNear(p, { x: es.lighterPos[0], y: 0, z: es.lighterPos[2] }, 3.8)) return;
        es.hasLighter = true;
        this._checkEndingCollection(p.displayName);
        return;
      }
      if (targetId === 'ending_ignite_facility' && es.endingType === 'shorn_escapes' && es.stage === 'ignite') {
        if (!this._checkNear(p, INTERACT_POSITIONS.ending_ignite_facility, 4.0)) return;
        es.stage = 'burn_cinematic';
        es.cinematicT = 0;
        this.emitRoom('ending:update', { endingState: { ...es }, toast: `${p.displayName.toUpperCase()} IGNITED SHORNJAYS — GET OUTSIDE!` });
        return;
      }
      if (targetId === 'ending_car_entry' && es.endingType === 'the_bridge' && es.stage === 'reach_car') {
        if (!this._checkNear(p, INTERACT_POSITIONS.ending_car_entry, 4.2)) return;
        es.stage = 'bridge_drive';
        es.bridgePhase = 'driving';
        es.bridgeBurnT = 0;
        this.world.driveState = { returnMode: true, t: 0, carDist: 0, speed: 13.0, latOffset: 0.72, bridgePhase: 'driving', bridgeBurnT: 0 };
        this.emitRoom('ending:update', { endingState: { ...es }, driveState: { ...this.world.driveState }, toast: 'ALL SURVIVORS BOARDED — DRIVING TO THE OLD BRIDGE!' });
        return;
      }
      return;
    }

    // === 3. EVENING UPDATE HANDOVER SHARED TASK ===
    if (targetId === 'handover_docs' && this.world.mode === 'day') {
      const ht = this.world.handoverTask;
      if (ht.stage >= 3 || ht.carrierPlayerId) return;
      const docPos = ht.droppedPos || INTERACT_POSITIONS.handover_docs;
      if (!this._checkNear(p, docPos, 3.6)) return;
      ht.carrierPlayerId = playerId;
      ht.droppedPos = null;
      if (ht.stage < 1) ht.stage = 1;
      this.emitRoom('handover:update', {
        handoverTask: { ...ht },
        toast: `${p.displayName.toUpperCase()} COLLECTED THE DEEPWOKEN UPDATE DOCUMENTS!`,
      });
      return;
    }

    if (targetId === 'handover_review_confirm' && this.world.mode === 'day') {
      const ht = this.world.handoverTask;
      if (ht.reviewed) return;
      ht.reviewed = true;
      ht.reviewedBy = p.displayName;
      if (ht.stage < 2) ht.stage = 2;
      this.emitRoom('handover:update', {
        handoverTask: { ...ht },
        toast: `${p.displayName.toUpperCase()} REVIEWED DEEPWOKEN BUILD 4.8 — FILE PACKET IN 2F BAILEY'S SUITE!`,
      });
      return;
    }

    if (targetId === 'handover_tray' && this.world.mode === 'day') {
      const ht = this.world.handoverTask;
      if (ht.stage >= 3) return;
      if (!this._checkNear(p, INTERACT_POSITIONS.handover_tray, 3.6)) return;
      if (ht.carrierPlayerId !== playerId) {
        const who = ht.carrierPlayerId ? this.players.get(ht.carrierPlayerId)?.displayName : null;
        this.emitPlayer(playerId, 'session:toast', {
          msg: who ? `${who.toUpperCase()} IS CARRYING THE HANDOVER DOCUMENTS!` : 'COLLECT THE UPDATE DOCUMENTS AT THE 1F PRINTER FIRST!',
        });
        return;
      }
      if (!ht.reviewed) {
        this.emitPlayer(playerId, 'session:toast', { msg: 'REVIEW THE BUILD STATUS ON A WORKSTATION OR WINDOWS XS FIRST!' });
        return;
      }
      ht.stage = 3;
      ht.carrierPlayerId = null;
      ht.droppedPos = null;
      ht.filedBy = p.displayName;
      this.progression.handoverCompleted = true;
      this._persistCampaign();
      this.emitRoom('handover:update', {
        handoverTask: { ...ht },
        toast: `EVENING UPDATE HANDOVER COMPLETE (FILED BY ${p.displayName.toUpperCase()})! SPEAK WITH BAILEY!`,
      });
      return;
    }

    // === 4. SHARED LORE CLUES & RYAN THOMAS'S PHYSICAL NOTE ===
    if (targetId === 'ryan_outside_note') {
      const hours = (this.world.nightSeconds / GAME_CONFIG.NIGHT_DURATION_SECONDS) * 6.0;
      if (this.world.mode !== 'night' || !this.director.isOutsideSafeExplorationOpen(hours)) return;
      if (!this._checkNear(p, INTERACT_POSITIONS.ryan_outside_note, 4.2)) return;
      const firstFind = !this.progression.ryanThomasNoteFound;
      this.progression.ryanThomasNoteFound = true;
      if (!this.progression.discoveredClues.includes('ryan_outside_note')) {
        this.progression.discoveredClues.push('ryan_outside_note');
      }
      this._syncStoryEmails();
      this._persistCampaign();
      this.emitRoom('progression:update', {
        progression: { ...this.progression },
        toast: firstFind ? `${p.displayName.toUpperCase()} FILED NEW EVIDENCE · [TAB] EVIDENCE LOG` : '',
      });
      this.emitPlayer(playerId, 'dialogue:show', {
        speaker: `${RYAN_OUTSIDE_NOTE.title} (${RYAN_OUTSIDE_NOTE.location})`,
        text: RYAN_OUTSIDE_NOTE.text,
        initiatorId: playerId,
      });
      return;
    }

    if (targetId.startsWith('clue_')) {
      const clueId = targetId.slice(5);
      const clue = NIGHTLY_LORE_CLUES.find(c => c.id === clueId && c.night <= this.world.currentNight);
      if (!clue) return;
      if (!this._checkNear(p, { x: clue.pos[0], y: clue.floor === 2 ? 4 : 0, z: clue.pos[2] }, 3.8)) return;
      const isNew = !this.progression.discoveredClues.includes(clue.id);
      if (isNew) {
        this.progression.discoveredClues.push(clue.id);
        this._persistCampaign();
        this.emitRoom('progression:update', {
          progression: { ...this.progression },
          toast: `${p.displayName.toUpperCase()} DISCOVERED NIGHT ${clue.night} CLUE!`,
        });
      }
      this.emitPlayer(playerId, 'dialogue:show', {
        speaker: `${clue.title} (${clue.location})`,
        text: clue.text,
        initiatorId: playerId,
      });
      return;
    }

    if (targetId.startsWith('inspect_') && this.world.mode === 'day') {
      const id = targetId.slice(8);
      const item = DAY_INSPECTABLES.find(d => d.id === id);
      if (!item) return;
      if (!this._checkNear(p, { x: item.pos[0], y: item.pos[1] >= 3 ? 4 : 0, z: item.pos[2] }, 3.6)) return;
      const isNew = !this.progression.discoveredClues.includes(item.id);
      if (isNew) {
        this.progression.discoveredClues.push(item.id);
        this._persistCampaign();
        this.emitRoom('progression:update', {
          progression: { ...this.progression },
          toast: `${p.displayName.toUpperCase()} LOGGED CLUE: ${item.title}`,
        });
      }
      this.emitPlayer(playerId, 'dialogue:show', {
        speaker: `${item.title} (${item.location})`,
        text: item.text,
        initiatorId: playerId,
      });
      return;
    }

    // === 5. SHARED SECURITY DOORS, LIGHTS, VENT HATCH, COOLER & BATHROOM DOOR ===
    const loc = INTERACT_POSITIONS[targetId];
    if (!loc || !this._checkNear(p, loc, loc.maxDist)) return;

    if (targetId === 'bathDoor') {
      this.world.doors.bathClosed = !this.world.doors.bathClosed;
      this.emitRoom('world:door_sync', {
        doors: { ...this.world.doors },
        sound: 'switch',
        toast: `2F BATHROOM DOOR ${this.world.doors.bathClosed ? 'CLOSED' : 'OPENED'}`,
      });
      return;
    }

    if (this.world.mode !== 'night') return;

    if (targetId === 'northDoor') {
      this.world.doors.northClosed = !this.world.doors.northClosed;
      this.emitRoom('world:door_sync', {
        doors: { ...this.world.doors },
        sound: 'door_slam',
        closed: this.world.doors.northClosed,
        pan: -0.3,
        toast: `NORTH SECURITY DOOR ${this.world.doors.northClosed ? 'SEALED' : 'OPEN'} (${p.displayName.toUpperCase()})`,
      });
    } else if (targetId === 'eastDoor') {
      this.world.doors.eastClosed = !this.world.doors.eastClosed;
      this.emitRoom('world:door_sync', {
        doors: { ...this.world.doors },
        sound: 'door_slam',
        closed: this.world.doors.eastClosed,
        pan: 0.7,
        toast: `EAST SECURITY DOOR ${this.world.doors.eastClosed ? 'SEALED' : 'OPEN'} (${p.displayName.toUpperCase()})`,
      });
    } else if (targetId === 'ventHatch') {
      // Do not seal vent if someone is currently inside trying to exit? Allow sealing while warning!
      if (p.insideVent) {
        this.emitPlayer(playerId, 'session:toast', { msg: 'RETURN TO SECURITY OFFICE BEFORE SEALING VENT' });
        return;
      }
      this.world.doors.ventClosed = !this.world.doors.ventClosed;
      this.emitRoom('world:door_sync', {
        doors: { ...this.world.doors },
        sound: 'door_slam',
        closed: this.world.doors.ventClosed,
        pan: -0.7,
        toast: `WEST VENT HATCH ${this.world.doors.ventClosed ? 'SEALED' : 'OPEN'} (${p.displayName.toUpperCase()})`,
      });
    } else if (targetId === 'northLight') {
      this.world.doors.northLight = !this.world.doors.northLight;
      if (this.world.doors.northLight) this.world.doors.eastLight = false;
      this.emitRoom('world:door_sync', { doors: { ...this.world.doors }, sound: 'switch' });
    } else if (targetId === 'eastLight') {
      this.world.doors.eastLight = !this.world.doors.eastLight;
      if (this.world.doors.eastLight) this.world.doors.northLight = false;
      this.emitRoom('world:door_sync', { doors: { ...this.world.doors }, sound: 'switch' });
    } else if (targetId === 'cooler') {
      this.world.coolerOn = !this.world.coolerOn;
      this.emitRoom('world:facility_sync', {
        coolerOn: this.world.coolerOn,
        officeLightOn: this.world.officeLightOn,
        sound: 'switch',
        toast: this.world.coolerOn
          ? `COOLER ACTIVE (${p.displayName.toUpperCase()}) — DAVUD & BUDGEE CAN HEAR IT`
          : `COOLER SHUT DOWN (${p.displayName.toUpperCase()})`,
      });
    } else if (targetId === 'officeLight') {
      this.world.officeLightOn = !this.world.officeLightOn;
      this.emitRoom('world:facility_sync', {
        coolerOn: this.world.coolerOn,
        officeLightOn: this.world.officeLightOn,
        sound: 'switch',
        toast: this.world.officeLightOn ? 'OFFICE LIGHTS ON' : 'OFFICE LIGHTS OFF',
      });
    }
  }

  // === SHARED WINDOWS XS COMPUTER & SINGLE ACTIVE CCTV ===
  handlePcRequest(playerId, action, payload = {}) {
    if (this.world.mode === 'night' && this.office?.power === 0) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected || !p.alive || this.status !== 'playing') return;

    if (action === 'open') {
      const fromMainTerminal = payload?.source === 'handover_terminal';
      const checkPos = fromMainTerminal ? INTERACT_POSITIONS.handover_terminal : INTERACT_POSITIONS.monitor;
      if (!this._checkNear(p, checkPos, 3.8)) return;

      if (this.world.pcOperatorId && this.world.pcOperatorId !== playerId) {
        const op = this.players.get(this.world.pcOperatorId);
        // Allow approaching player to observe the monitor in view-only mode!
        this.emitPlayer(playerId, 'pc:granted', {
          observerOnly: true,
          operatorName: op?.displayName || 'ANOTHER GUARD',
          autoOpenApp: this.world.cctvOpen ? 'cameras' : (payload?.autoOpenApp || null),
          activeCamIndex: this.world.activeCamIndex,
          activeCamFloor: this.world.activeCamFloor,
        });
        return;
      }

      this.world.pcOperatorId = playerId;
      p.interactionState = 'using_pc';
      this.emitRoom('pc:status', {
        pcOperatorId: playerId,
        pcOperatorName: p.displayName,
        cctvOpen: this.world.cctvOpen,
      });
      this.emitPlayer(playerId, 'pc:granted', {
        observerOnly: false,
        operatorName: p.displayName,
        autoOpenApp: payload?.autoOpenApp || null,
        activeCamIndex: this.world.activeCamIndex,
        activeCamFloor: this.world.activeCamFloor,
      });
    } else if (action === 'close') {
      if (this.world.pcOperatorId === playerId) {
        this.world.pcOperatorId = null;
        this.world.cctvOpen = false;
        p.interactionState = 'none';
        this.emitRoom('pc:status', { pcOperatorId: null, pcOperatorName: '', cctvOpen: false });
      }
    } else if (action === 'cctv_toggle') {
      if (this.world.pcOperatorId !== playerId || this.world.mode !== 'night') return;
      this.world.cctvOpen = Boolean(payload?.open);
      this.emitRoom('pc:cctv_sync', {
        cctvOpen: this.world.cctvOpen,
        activeCamIndex: this.world.activeCamIndex,
        activeCamFloor: this.world.activeCamFloor,
      });
    } else if (action === 'cctv_select') {
      if (this.world.pcOperatorId !== playerId || this.world.mode !== 'night') return;
      const idx = Math.max(0, Math.min(CAMERA_DEFS.length - 1, Math.floor(Number(payload?.camIndex) || 0)));
      this.world.activeCamIndex = idx;
      this.world.activeCamFloor = CAMERA_DEFS[idx]?.floor || 1;
      this.emitRoom('pc:cctv_sync', {
        cctvOpen: this.world.cctvOpen,
        activeCamIndex: this.world.activeCamIndex,
        activeCamFloor: this.world.activeCamFloor,
      });
    } else if (action === 'email_read') {
      const eid = String(payload?.emailId || '');
      if (eid && !this.progression.readEmails.includes(eid)) {
        this.progression.readEmails.push(eid);
        this._persistCampaign();
        this.emitRoom('progression:update', { progression: { ...this.progression } });
      }
    }
  }

  // === SHARED 1-AT-A-TIME MAINTENANCE REPAIRS ===
  handleRepairRequest(playerId, action, payload = {}) {
    if (this.world.mode === 'night' && this.office?.power === 0) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected || !p.alive || this.status !== 'playing' || this.world.mode !== 'night') return;
    const sysId = String(payload?.systemId || '');
    const sys = this.world.systems[sysId];
    if (!sys) return;

    if (action === 'start') {
      const locKey = sysId === 'OFFICE_FUSES' ? 'fuseBox' : `repair_${sysId}`;
      const loc = INTERACT_POSITIONS[locKey];
      if (!loc || !this._checkNear(p, loc, 3.6)) return;
      if (sys.activeRepairerId && sys.activeRepairerId !== playerId) {
        const who = this.players.get(sys.activeRepairerId)?.displayName || 'ANOTHER GUARD';
        this.emitPlayer(playerId, 'session:toast', { msg: `${who.toUpperCase()} IS ALREADY REPAIRING ${sys.label}` });
        return;
      }
      sys.activeRepairerId = playerId;
      p.interactionState = `repair_${sysId}`;
      this.emitPlayer(playerId, 'repair:granted', { systemId: sysId });
      this.emitRoom('systems:sync', { systems: this._serializeSystems() });
    } else if (action === 'complete') {
      if (sys.activeRepairerId !== playerId) return;
      sys.health = 100;
      sys.broken = false;
      sys.activeRepairerId = null;
      p.interactionState = 'none';
      this.emitRoom('systems:sync', {
        systems: this._serializeSystems(),
        toast: `${sys.label} RESTORED BY ${p.displayName.toUpperCase()}!`,
      });
    } else if (action === 'abort') {
      if (sys.activeRepairerId === playerId) {
        sys.activeRepairerId = null;
        p.interactionState = 'none';
        this.emitRoom('systems:sync', { systems: this._serializeSystems() });
      }
    }
  }

  handleVentStrobe(playerId) {
    if (this.world.mode === 'night' && this.office?.power === 0) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected || !p.alive || this.status !== 'playing' || this.world.mode !== 'night') return;
    let repelled = false;

    if (this.enragedBudgee.active && this.enragedBudgee.phase === 'vent_rush') {
      const vd = Math.hypot(-16.0 - p.x, -0.9 - p.z);
      if (vd <= 6.8) {
        this.enragedBudgee.active = false;
        this.enragedBudgee.phase = 'idle';
        this.director.markEnragedEnded(this.world.nightSeconds);
        const dav = this.npcs.find(a => a.id === 'davud');
        if (dav) this._sendNpcHome(dav);
        repelled = true;
        this.emitRoom('session:toast', { msg: `${p.displayName.toUpperCase()} REPELLED BUDGEE FROM THE WEST VENT WITH STROBE!` });
      }
    }

    for (const a of this.npcs) {
      if (!a.isVentNight || !a.visible) continue;
      const inV = Boolean(NAV_NODES[a.currentNode]?.isVent || NAV_NODES[a.targetNode]?.isVent);
      if (!inV) continue;
      if (Math.hypot(a.x - p.x, a.z - p.z) <= GAME_CONFIG.STROBE_RANGE) {
        if (a.state === 'approaching_office') this.director.releasePendingApproach(a);
        else if (a.state === 'at_door') this.director.onDoorAttackEnded(a, this.world.nightSeconds);
        a.state = 'stunned';
        a.stunTimer = GAME_CONFIG.STROBE_STUN_SECONDS;
        a.path = [];
        repelled = true;
        this.emitRoom('session:toast', { msg: `${p.displayName.toUpperCase()} BLINDED ${a.name} IN THE VENTS!` });
      }
    }
    this.emitRoom('world:strobe', { playerId, hit: repelled });
  }

  handleEndingVote(playerId, endingId) {
    if (this.status !== 'ending_choice' || !this.world.endingState.choiceOpen) return;
    const p = this.players.get(playerId);
    if (!p || !p.connected) return;
    if (endingId !== 'shorn_escapes' && endingId !== 'the_bridge') return;
    if (endingId === 'the_bridge' && !this.progression.ryanThomasNoteFound) return; // Strict server authority!

    this.world.endingState.votes[playerId] = endingId;
    const connectedPlayers = Array.from(this.players.values()).filter(x => x.connected);
    const votes = this.world.endingState.votes;
    this.emitRoom('ending:vote_update', {
      votes: { ...votes },
      needed: connectedPlayers.length,
    });

    // Resolve once every connected player has voted!
    if (Object.keys(votes).length >= connectedPlayers.length) {
      let badCount = 0;
      let goodCount = 0;
      for (const v of Object.values(votes)) {
        if (v === 'the_bridge') goodCount++;
        else badCount++;
      }
      let winner = 'shorn_escapes';
      if (goodCount > badCount) winner = 'the_bridge';
      else if (goodCount === badCount) {
        // Host breaks ties!
        winner = (votes[this.hostId] === 'the_bridge' && this.progression.ryanThomasNoteFound)
          ? 'the_bridge'
          : 'shorn_escapes';
      }
      this._beginNight5Ending(winner);
    }
  }

  _beginNight5Ending(endingType) {
    if (endingType === 'the_bridge' && !this.progression.ryanThomasNoteFound) endingType = 'shorn_escapes';
    this.status = 'ending';
    this.world.mode = 'night';
    this.world.doors = {
      northClosed: false, eastClosed: false, ventClosed: false,
      northLight: false, eastLight: false, bathClosed: false, frontLocked: false,
    };
    const isGood = endingType === 'the_bridge';
    this.world.endingState = {
      choiceOpen: false,
      votes: { ...this.world.endingState.votes },
      endingType,
      stage: isGood ? 'collect_escape' : 'collect',
      hasFuel: false,
      hasLighter: false,
      fuelPos: isGood ? [-13.2, 0.02, 3.6] : [-12.5, 0.02, -7.2],
      lighterPos: isGood ? [-10.9, 0.92, 4.9] : [12.4, 0.94, -8.5],
      cinematicT: 0,
      bridgePhase: 'idle',
      bridgeBurnT: 0,
      finalEndingId: null,
    };
    // Hide regular enemies & place surviving players in Security Office ready for finale!
    for (const a of this.npcs) { a.visible = false; a.state = 'absent'; }
    this.enragedBudgee.active = false;
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = NIGHT_SPAWNS[idx % NIGHT_SPAWNS.length];
      idx++;
      p.x = sp.x; p.z = sp.z; p.floorY = 0; p.floor = 1; p.y = GAME_CONFIG.EYE_HEIGHT;
      p.alive = true; p.spectatingTargetId = null; p.insideVent = false;
    }
    this.emitRoom('game:state_full', this.getFullStateSnapshot());
    this.emitRoom('session:toast', {
      msg: isGood
        ? "GROUP CHOSE: THE BRIDGE — GRAB FUEL & LIGHTER, THEN REACH THE CAR!"
        : "GROUP CHOSE: BURN SHORNJAYS — GRAB FUEL (STORAGE) & LIGHTER (KITCHEN)!",
    });
  }

  _checkEndingCollection(pickerName) {
    const es = this.world.endingState;
    if (es.hasFuel && es.hasLighter) {
      if (es.endingType === 'shorn_escapes') {
        es.stage = 'ignite';
        this.emitRoom('ending:update', {
          endingState: { ...es },
          toast: 'FUEL & LIGHTER READY — GO TO 1F MAIN HALL CENTER & IGNITE SHORNJAYS!',
        });
      } else {
        es.stage = 'reach_car';
        this.emitRoom('ending:update', {
          endingState: { ...es },
          toast: 'SUPPLIES READY — EXIT FRONT DOORS & ENTER THE PARKED CAR!',
        });
      }
    } else {
      this.emitRoom('ending:update', {
        endingState: { ...es },
        toast: `${pickerName.toUpperCase()} COLLECTED ${es.hasFuel ? 'FUEL CAN' : 'BRASS LIGHTER'}!`,
      });
    }
  }

  _completeEnding(endingId) {
    this.status = 'ending_screen';
    this.world.endingState.stage = 'done';
    this.world.endingState.finalEndingId = endingId;
    if (!this.progression.endingsUnlocked.includes(endingId)) {
      this.progression.endingsUnlocked.push(endingId);
    }
    this.progression.lastEnding = endingId;
    this._persistCampaign();
    this.emitRoom('ending:complete', {
      endingId,
      progression: { ...this.progression },
    });
  }

  _serializeSystems() {
    return Object.fromEntries(
      Object.entries(this.world.systems).map(([k, s]) => [
        k, { health: +s.health.toFixed(1), broken: s.broken, activeRepairerId: s.activeRepairerId },
      ])
    );
  }

  // =========================================================================
  // MAIN AUTHORITATIVE SERVER SIMULATION TICK (~15 Hz)
  // =========================================================================
  _tick() {
    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0.01, (now - this._lastTickMs) / 1000));
    this._lastTickMs = now;
    if (this.paused) return;

    this._simTime += dt;

    if (this.status === 'hat_transition') {
      this.world.hatTransitionT += dt;
      if (this.world.hatTransitionT >= 2.35) {
        this.enterNightShift();
      }
      return;
    }

    if (this.status === 'ending') {
      const es = this.world.endingState;
      if (es.endingType === 'shorn_escapes' && es.stage === 'burn_cinematic') {
        es.cinematicT += dt;
        if (es.cinematicT >= 15.6) {
          this._completeEnding('shorn_escapes');
          return;
        }
      }
    }

    if (this.status === 'playing') {
      if (this.world.mode === 'day') {
        this._tickEveningShift(dt);
      } else {
        this._tickNightShift(dt);
      }
    }

    // Broadcast compact real-time tick delta at ~10 Hz (low bandwidth, smooth remote interpolation!)
    this._netBroadcastAccum += dt;
    if (this._netBroadcastAccum >= 0.095 && (this.status === 'playing' || this.status === 'ending')) {
      this._netBroadcastAccum = 0;
      const players = Array.from(this.players.values()).map(p => this.getPublicPlayer(p));
      this.emitRoom('game:tick', {
        t: +this._simTime.toFixed(2),
        power: this.office?.power,
        load: this.office?.load,
        fuseFault: this.world.systems.OFFICE_FUSES.broken || this.teamTasks?.includes("mainFuse"),
        mode: this.world.mode,
        teamTasks: this.teamTasks,
        dayMinutes: +this.world.dayMinutes.toFixed(2),
        nightSeconds: +this.world.nightSeconds.toFixed(2),
        temperature: +this.world.temperature.toFixed(2),
        coolerOn: this.world.coolerOn,
        officeLightOn: this.world.officeLightOn,
        doors: this.world.doors,
        systems: this._serializeSystems(),
        pcOperatorId: this.world.pcOperatorId,
        activeCamIndex: this.world.activeCamIndex,
        activeCamFloor: this.world.activeCamFloor,
        cctvOpen: this.world.cctvOpen,
        players,
        npcs: this._serializeNpcs(),
        workers: this.world.mode === 'day' ? this._serializeWorkers() : undefined,
        budgee: {
          active: this.enragedBudgee.active,
          phase: this.enragedBudgee.phase,
          x: +this.enragedBudgee.x.toFixed(2),
          y: +this.enragedBudgee.y.toFixed(2),
          z: +this.enragedBudgee.z.toFixed(2),
          rotY: +this.enragedBudgee.rotY.toFixed(2),
        },
        endingState: this.status === 'ending' ? {
          stage: this.world.endingState.stage,
          cinematicT: +this.world.endingState.cinematicT.toFixed(2),
          bridgePhase: this.world.endingState.bridgePhase,
          bridgeBurnT: +this.world.endingState.bridgeBurnT.toFixed(2),
        } : undefined,
      });
    }

    // World and avatar transforms already travel in regular ticks.
    this._fullSnapAccum += dt;
    if (this._fullSnapAccum >= 3.5 && this.status === 'playing') {
      this._fullSnapAccum = 0;
      this.emitRoom('game:reconcile', {
        world: {
          handoverTask: this.world.handoverTask, teamTasks: this.teamTasks,
          nightSeconds: this.world.nightSeconds, dayMinutes: this.world.dayMinutes,
          temperature: this.world.temperature, coolerOn: this.world.coolerOn,
          officeLightOn: this.world.officeLightOn,
        },
        progression: this.progression,
      });
    }
  }

  // =========================================================================
  // AUTHORITATIVE EVENING SHIFT NPC SIMULATION
  // =========================================================================
  _stepNpcPoint(npc, tx, ty, tz, speed, dt) {
    const dx = tx - npc.x, dy = ty - npc.y, dz = tz - npc.z;
    const dist = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) > 0.04) {
      const yaw = Math.atan2(dx, dz);
      npc.rotY += angleDiff(yaw, npc.rotY) * Math.min(1, dt * 7);
    }
    const step = speed * dt;
    if (dist <= step) {
      npc.x = tx; npc.y = ty; npc.z = tz;
      return true;
    }
    npc.x += (dx / dist) * step;
    npc.y += (dy / dist) * step;
    npc.z += (dz / dist) * step;
    npc.anim = 'walk';
    return false;
  }

  _tickEveningShift(dt) {
    this.world.dayMinutes += dt * 0.5;

    // Vincent bathroom proximity yell across ANY connected player!
    if (this.vincentState.visible) {
      if (this.vincentState.yellCooldown > 0) this.vincentState.yellCooldown -= dt;
      if (this.vincentState.yellCooldown <= 0) {
        for (const p of this.players.values()) {
          if (p.connected && p.alive && p.floorY >= 3.5 && p.z < -3.15 && Math.abs(p.x) < 5.5) {
            this.vincentState.yellCooldown = 14.0;
            const pool = VINCENT_EVENING_DIALOGUES[this.world.currentNight] || VINCENT_EVENING_DIALOGUES[1];
            const line = pool[this.vincentState.dialogueIndex % pool.length];
            this.vincentState.dialogueIndex++;
            this.emitRoom('dialogue:show', {
              speaker: 'VINCENT LIEW — 2F BATHROOM',
              text: line,
              initiatorId: p.playerId,
              npcId: 'vincent_liew',
              pos: { x: 3.58, y: 4.0, z: -5.2 },
              vincentYell: true,
            });
            break;
          }
        }
      }
    }

    // 5 Main Cast Coworkers
    for (const a of this.npcs) {
      if (!a.visible || a.nightOnly) continue;
      if (a.talkTimer > 0) {
        a.talkTimer -= dt;
        a.anim = (a.dayPose && (a.dayPose.startsWith('sit_') || a.dayPose === 'work_mouse')) ? 'sit_turn' : 'talk';
        continue;
      }
      const prof = EVENING_ACTIVITY_PROFILES[a.id];
      const acts = prof?.activities || [];
      const curAct = acts[a.dayActIdx];
      const speed = (prof?.speed || 1.44) * (this.world.currentNight >= 4 ? 0.84 : 1.0);

      if (a.daySubState === 'leaving_spot') {
        const anchor = NAV_NODES[a.currentNode];
        if (!anchor || this._stepNpcPoint(a, anchor.x, anchor.y, anchor.z, speed, dt)) {
          a.dayActIdx = acts.length > 0 ? (a.dayActIdx + 1) % acts.length : 0;
          const nextAct = acts[a.dayActIdx];
          if (nextAct) {
            const path = findGraphPath(a.currentNode, nextAct.node, 'none', true);
            a.path = path.length > 1 ? path.slice(1) : [];
            a.targetNode = a.path[0] || a.currentNode;
            a.daySubState = a.path.length > 0 ? 'walking_graph' : 'approaching_spot';
          } else {
            a.daySubState = 'performing';
            a.activityTimer = 7;
          }
        }
        continue;
      }

      if (a.daySubState === 'walking_graph' && a.targetNode !== a.currentNode) {
        const dest = NAV_NODES[a.targetNode];
        if (!dest) { a.targetNode = a.currentNode; a.daySubState = 'approaching_spot'; continue; }
        if (this._stepNpcPoint(a, dest.x, dest.y, dest.z, speed, dt)) {
          a.currentNode = a.targetNode;
          if (a.path[0] === a.currentNode) a.path.shift();
          if (a.path.length > 0) a.targetNode = a.path[0];
          else { a.targetNode = a.currentNode; a.daySubState = 'approaching_spot'; }
        }
        continue;
      }

      if (a.daySubState === 'approaching_spot' && curAct?.pos) {
        if (this._stepNpcPoint(a, curAct.pos[0], curAct.pos[1], curAct.pos[2], speed * 0.85, dt)) {
          a.daySubState = 'performing';
          a.dayPoseIdx = 0;
          a.dayPose = curAct.poses?.[0] || 'idle';
          a.anim = a.dayPose;
          a.activityTimer = randRange(curAct.dur[0], curAct.dur[1]);
          a.poseSwitchTimer = randRange(4.0, 7.0);
        }
        continue;
      }

      if (curAct) {
        a.rotY += angleDiff(curAct.rotY ?? a.rotY, a.rotY) * Math.min(1, dt * 6.5);
        a.poseSwitchTimer -= dt;
        if (a.poseSwitchTimer <= 0 && curAct.poses?.length > 1) {
          a.dayPoseIdx = (a.dayPoseIdx + 1) % curAct.poses.length;
          a.dayPose = curAct.poses[a.dayPoseIdx];
          a.poseSwitchTimer = randRange(4.2, 7.5);
        }
      }
      a.anim = a.dayPose || 'idle';
      a.activityTimer -= dt;
      if (a.activityTimer <= 0 && acts.length > 0) a.daySubState = 'leaving_spot';
    }

    // 4 Existing Ambient Office Workers
    for (const w of this.ambientWorkers) {
      if (!w.visible) continue;
      if (w.talkTimer > 0) {
        w.talkTimer -= dt;
        w.anim = w.state === 'seated_desk' ? 'sit_turn' : 'talk';
        continue;
      }
      const prof = EVENING_ACTIVITY_PROFILES[w.id];
      const acts = prof?.activities || [];
      const curAct = acts[w.actIdx];
      const speed = w.def.speed || 1.3;

      if (w.state === 'leaving_spot') {
        const anchor = NAV_NODES[w.currentNode];
        if (!anchor || this._stepNpcPoint(w, anchor.x, anchor.y, anchor.z, speed, dt)) {
          w.actIdx = acts.length > 0 ? (w.actIdx + 1) % acts.length : 0;
          const nextAct = acts[w.actIdx];
          const path = nextAct ? findGraphPath(w.currentNode, nextAct.node, 'none', true) : [w.currentNode];
          w.path = path.length > 1 ? path.slice(1) : [];
          w.targetNode = w.path[0] || w.currentNode;
          w.state = w.path.length > 0 ? 'walking' : 'approaching_spot';
        }
        continue;
      }

      if (w.state === 'walking' && w.targetNode !== w.currentNode) {
        const dest = NAV_NODES[w.targetNode];
        if (!dest) { w.state = 'approaching_spot'; continue; }
        if (this._stepNpcPoint(w, dest.x, dest.y, dest.z, speed, dt)) {
          w.currentNode = w.targetNode;
          if (w.path[0] === w.currentNode) w.path.shift();
          if (w.path.length > 0) w.targetNode = w.path[0];
          else { w.targetNode = w.currentNode; w.state = 'approaching_spot'; }
        }
        continue;
      }

      if (w.state === 'approaching_spot' && curAct?.pos) {
        if (this._stepNpcPoint(w, curAct.pos[0], curAct.pos[1], curAct.pos[2], speed, dt)) {
          w.state = curAct.isDesk ? 'seated_desk' : 'performing';
          w.poseIdx = 0;
          w.anim = curAct.poses?.[0] || 'idle';
          w.activityTimer = randRange(curAct.dur[0], curAct.dur[1]);
          w.poseSwitchTimer = randRange(4.0, 6.8);
        }
        continue;
      }

      if (curAct) {
        w.rotY += angleDiff(curAct.rotY ?? w.rotY, w.rotY) * Math.min(1, dt * 6.5);
        w.poseSwitchTimer -= dt;
        if (w.poseSwitchTimer <= 0 && curAct.poses?.length > 1) {
          w.poseIdx = (w.poseIdx + 1) % curAct.poses.length;
          w.anim = curAct.poses[w.poseIdx];
          w.poseSwitchTimer = randRange(4.2, 7.2);
        }
      }
      w.activityTimer -= dt;
      if (w.activityTimer <= 0 && acts.length > 0) w.state = 'leaving_spot';
    }
  }

  // =========================================================================
  // AUTHORITATIVE NIGHT SHIFT SIMULATION (SHARED BUDGETS, AI, TEMP & SURVIVAL!)
  // =========================================================================
  _isAnyCrisisActive() {
    if (this.enragedBudgee.active) return true;
    return this.npcs.some(a => a.state === 'at_door' || a.state === 'approaching_office' || a.state === 'cut_finger');
  }

  _getActiveOutsideCount() {
    let c = 0;
    for (const a of this.npcs) {
      if (a.state !== 'in_bedroom' && a.state !== 'absent') c++;
    }
    return c;
  }

  _isNpcObservedByActiveCCTV(a) {
    if (!this.world.cctvOpen || this.world.mode !== 'night' || !a.visible) return false;
    const camDef = CAMERA_DEFS[this.world.activeCamIndex];
    if (!camDef) return false;
    const nodeCam = NAV_NODES[a.currentNode]?.camId;
    const tgtCam = NAV_NODES[a.targetNode]?.camId;
    if (nodeCam !== camDef.id && tgtCam !== camDef.id) return false;
    // Check floor match & distance to camera
    const camFloor = camDef.floor;
    const npcFloor = a.y >= 2.2 ? 2 : 1;
    if (camFloor !== npcFloor) return false;
    const d = Math.hypot(a.x - camDef.pos[0], a.z - camDef.pos[2]);
    return d >= 0.45 && d <= 20.0;
  }

  _isNpcObservedByAnyPlayer(a) {
    if (!a.visible) return false;
    for (const p of this.players.values()) {
      if (!p.connected || !p.alive) continue;
      if (this.world.pcOperatorId === p.playerId && this.world.cctvOpen) continue;
      const dx = a.x - p.x;
      const dy = (a.y + 1.2) - p.y;
      const dz = a.z - p.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.3 || dist > 11.5) continue;
      if (Math.abs((a.y >= 2.2 ? 2 : 1) - p.floor) > 0) continue;
      // Same darkness visibility rule as single-player!
      if (dist > 2.8) {
        const litN = this.world.doors.northLight && a.x < -7.5 && a.z < -2.2;
        const litE = this.world.doors.eastLight && a.x > -7.8 && a.x < -3.0 && a.z > -2.0 && a.z < 4.0;
        const litF = p.insideVent || p.z > 10.65;
        if (!litN && !litE && !litF) continue;
      }
      const fx = -Math.sin(p.yaw);
      const fz = -Math.cos(p.yaw);
      const flatD = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / flatD;
      if (dot >= 0.62) return true;
    }
    return false;
  }

  _setNpcPath(a, goalId) {
    a.spotTarget = null;
    this.director.releaseRoomSpot(a.id);
    const vp = a.isVentNight ? 'both' : 'none';
    const p = findGraphPath(a.currentNode, goalId, vp, false);
    if (p.length > 1) {
      a.path = p.slice(1);
      a.targetNode = a.path[0];
    } else {
      a.path = [];
      a.targetNode = a.currentNode;
    }
  }

  _sendNpcHome(a) {
    if (a.state === 'approaching_office') this.director.releasePendingApproach(a);
    else if (a.state === 'at_door') this.director.onDoorAttackEnded(a, this.world.nightSeconds);
    a.state = 'retreating_to_bedroom';
    a.patrolQueue = [];
    this._setNpcPath(a, a.def.nightRetreatNode);
  }

  _dispatchNpcToDoor(a) {
    a.state = 'approaching_office';
    a.patrolQueue = [];
    const doorNode = a.isVentNight ? 'VENT_ENTRY' : (a.preferredSide === 'north' ? 'OFFICE_N_DOOR' : 'SW_VEST');
    this._setNpcPath(a, doorNode);
  }

  _killTargetPlayer(killerAgent, targetPlayer, reason) {
    if (!targetPlayer || !targetPlayer.alive) return;
    targetPlayer.alive = false;
    targetPlayer.eliminatedReason = reason;
    this.releasePlayerLocks(targetPlayer.playerId, false);

    // Pick first surviving teammate for Spectator Mode
    const survivor = Array.from(this.players.values()).find(x => x.connected && x.alive && x.playerId !== targetPlayer.playerId);
    targetPlayer.spectatingTargetId = survivor ? survivor.playerId : null;

    this.emitRoom('player:killed', {
      playerId: targetPlayer.playerId,
      displayName: targetPlayer.displayName,
      killerId: killerAgent.id,
      killerName: killerAgent.name,
      killerRole: killerAgent.def.nightRole,
      killerPitchHz: killerAgent.def.jumpscare?.pitchHz || 165,
      killerTip: killerAgent.def.jumpscare?.tip || '',
      reason,
      spectatingTargetId: targetPlayer.spectatingTargetId,
    });

    // Send attacker back to bedroom so surviving teammates aren't instant-chained unfairly!
    this._sendNpcHome(killerAgent);
    this._checkTeamElimination(killerAgent, reason);
  }

  _checkTeamElimination(lastKiller = null, reason = '') {
    if (this.status !== 'playing' || this.world.mode !== 'night') return;
    const connected = Array.from(this.players.values()).filter(x => x.connected);
    if (connected.length === 0) return;
    const anyAlive = connected.some(x => x.alive);
    if (!anyAlive) {
      this.status = 'gameover';
      this.world.gameOverInfo = {
        win: false,
        title: lastKiller ? `ALL GUARDS ELIMINATED (${lastKiller.name})` : 'ALL GUARDS ELIMINATED',
        summary: reason || 'Every member of the security team was caught before 6 AM.',
        tip: lastKiller?.def?.jumpscare?.tip || 'Coordinate CCTV checks, blast doors, and vent maintenance together.',
        nightSeconds: this.world.nightSeconds,
      };
      this.emitRoom('game:over', this.world.gameOverInfo);
    }
  }

  _tickNightShift(dt) {
    const n = this.world.currentNight;
    const w = this.world;
    if (this.office.power === 0) {
      this.outage -= dt;
      if (this.outage <= 0) {
        this.status = 'gameover';
        for (const p of this.players.values()) p.alive = false;
        w.gameOverInfo = { win: false, blackout: true, title: 'POWER FAILURE',
          summary: 'Shorn caught the team in the dark.', nightSeconds: w.nightSeconds,
          tip: 'Repair blown fuses and limit CCTV, lights and cooling.' };
        this.emitRoom('game:over', w.gameOverInfo);
      }
      return;
    }
    // Keep the same budget across solo and co-op shift lengths.
    if (!this.teamTasks && w.nightSeconds >= GAME_CONFIG.NIGHT_DURATION_SECONDS / 6) {
      this.teamTasks = nightTasks.map(item => item.id);
      this.emitRoom('session:toast', { msg: 'TEAM TASKS ACTIVE · WATCH THE HALLS' });
    }
    this.office.tick(dt * OFFICE.nightSeconds / GAME_CONFIG.NIGHT_DURATION_SECONDS, {
      ...w.doors, workstations: this.teamTasks?.some(id => id.startsWith('pc')), lamp: w.officeLightOn, cooler: w.coolerOn, pc: !!w.pcOperatorId,
      camera: w.cctvOpen, fuseFault: w.systems.OFFICE_FUSES.broken || this.teamTasks?.includes("mainFuse")
    });
    if (!this.office.power) {
      this.outage = OFFICE.blackout;
      w.coolerOn = w.officeLightOn = w.cctvOpen = false;
      w.pcOperatorId = null;
      Object.assign(w.doors, { northClosed:false, eastClosed:false, ventClosed:false,
        northLight:false, eastLight:false });
      return;
    }
    this.world.nightSeconds += dt;
    const hours = (this.world.nightSeconds / GAME_CONFIG.NIGHT_DURATION_SECONDS) * 6.0;
    const diff = this.director.getEffectiveDifficulty(hours);
    if (this.globalReleaseCooldown > 0) this.globalReleaseCooldown -= dt;

    // 1. Night 1 Safe Exterior Exploration Window (12 AM – 3 AM; never locks out players still outside!)
    const safeOut = this.director.isOutsideSafeExplorationOpen(hours);
    const anyOutside = Array.from(this.players.values()).some(p => p.connected && p.alive && p.z >= 10.2 && p.floorY < 1.0);
    const shouldLockFront = !safeOut && !anyOutside;
    if (this.world.doors.frontLocked !== shouldLockFront) {
      this.world.doors.frontLocked = shouldLockFront;
      if (shouldLockFront && n === 1) {
        this.emitRoom('world:door_sync', {
          doors: { ...this.world.doors },
          toast: '3 AM — FRONT ENTRANCE SEALED FOR OVERNIGHT SECURITY',
        });
      }
    }

    // 2. Maintenance Systems Gradual Decay (paused during active crises!)
    if (!this._isAnyCrisisActive()) {
      for (const [id, sys] of Object.entries(this.world.systems)) {
        if (sys.broken || sys.activeRepairerId) continue;
        const def = SYSTEM_DEFS[id];
        let rate = def.decayRate * diff.decayMult;
        if (id === 'OFFICE_FUSES') rate *= 5 + 8 * this.office.load;
        if (id === 'COOLER_COIL' && this.world.coolerOn) rate *= 2.0;
        sys.health = Math.max(0, sys.health - rate * dt);
        if (sys.health <= 0) {
          sys.broken = true;
          this.emitRoom('systems:sync', {
            systems: this._serializeSystems(),
            toast: `FAULT: ${def.label} OFFLINE — ${def.location}`,
          });
        }
      }
    }

    // 3. Shared Security Office Temperature & Overheating
    const sys = this.world.systems;
    const openDoors = (this.world.doors.northClosed ? 0 : 1) + (this.world.doors.eastClosed ? 0 : 1);
    const closedDoors = 2 - openDoors;
    const fanEff = sys.WEST_FAN.broken ? 0.15 : (0.45 + 0.55 * (sys.WEST_FAN.health / 100));
    const valveEff = sys.AIR_VALVE.broken ? 0.20 : (0.50 + 0.50 * (sys.AIR_VALVE.health / 100));
    const ventEff = fanEff * valveEff;
    let dT = 0.17 + closedDoors * 0.24 + (this.world.doors.ventClosed ? 0.16 : 0) + (this.world.officeLightOn ? 0.05 : 0);
    if (sys.AIR_VALVE.broken) dT += 0.18;
    dT -= openDoors * (0.19 * ventEff) + 0.13 * ventEff;
    if (this.world.coolerOn && !sys.COOLER_COIL.broken) {
      dT -= 1.08 * (0.40 + 0.60 * (sys.COOLER_COIL.health / 100));
    }
    this.world.temperature = Math.max(GAME_CONFIG.TEMP_MIN, Math.min(75, this.world.temperature + dT * dt));

    if (this.world.temperature >= GAME_CONFIG.TEMP_LETHAL) {
      this.status = 'gameover';
      this.world.gameOverInfo = {
        win: false,
        title: 'HEATSTROKE (70°C)',
        summary: 'The 1F Security Office overheated and overwhelmed the team.',
        tip: 'Coordinate opening blast shutters when corridors are clear and repairing vent fans.',
        nightSeconds: this.world.nightSeconds,
      };
      this.emitRoom('game:over', this.world.gameOverInfo);
      return;
    }

    // 4. 6:00 AM Survival Check!
    if (this.world.nightSeconds >= GAME_CONFIG.NIGHT_DURATION_SECONDS) {
      const completedNight = this.world.currentNight;
      if (!this.progression.completedNights.includes(completedNight)) {
        this.progression.completedNights.push(completedNight);
      }

      if (completedNight >= 5) {
        this.status = 'ending_choice';
        this.world.endingState.choiceOpen = true;
        this.world.endingState.votes = {};
        this._persistCampaign();
        // If Ryan's note was NOT found, default ending choice only offers Shorn Escapes!
        this.emitRoom('ending:choice_open', {
          ryanThomasNoteFound: this.progression.ryanThomasNoteFound,
          hostId: this.hostId,
          players: Array.from(this.players.values()).filter(x => x.connected).map(x => ({ playerId: x.playerId, displayName: x.displayName })),
        });
        return;
      }

      this.progression.currentNight = Math.min(5, completedNight + 1);
      this.progression.handoverCompleted = false;
      this._syncStoryEmails();
      this._persistCampaign();

      // Revive all eliminated teammates upon surviving the night!
      for (const p of this.players.values()) { p.alive = true; p.spectatingTargetId = null; }

      this.status = 'gameover';
      this.world.gameOverInfo = {
        win: true,
        title: `6 AM — NIGHT ${completedNight} SURVIVED`,
        summary: completedNight === 1
          ? 'Night 1 was an introductory shift—no hostile attacks occurred. Tomorrow night, the real threats begin.'
          : `Night ${completedNight} survived! Eliminated teammates have rejoined for Night ${this.progression.currentNight}.`,
        tip: `Shared campaign saved for Night ${this.progression.currentNight}. Host can launch Evening Shift or Night ${this.progression.currentNight}.`,
        nightSeconds: this.world.nightSeconds,
        nextNight: this.progression.currentNight,
      };
      this.emitRoom('game:over', this.world.gameOverInfo);
      return;
    }

    // 5. Shared Scheduled Attack Dispatcher (Strictly enforces Night 1=0, N2=1-2, N3=3-4, N4=5-6, N5=6-8!)
    this._tryScheduledNightAttack(hours);

    // 6. Update All 6 Nighttime Enemies Authoritatively
    for (const a of this.npcs) {
      this._tickNightNpc(a, dt, hours, diff);
    }

    // 7. Update Shared Enraged Budgee Rush (Nights 2-5 only!)
    this._tickEnragedBudgee(dt);
  }

  _tryScheduledNightAttack(hours) {
    if (!this.director.shouldDispatchScheduledAttack(hours, this.world.nightSeconds, { enragedActive: this.enragedBudgee.active })) {
      return;
    }
    const activeOutside = this._getActiveOutsideCount();
    const maxCap = this.director.getMaxActiveOutside(hours);
    const candidates = this.npcs.filter(a => {
      if (!a.visible || a.cctvObserved) return false;
      if (['at_door', 'approaching_office', 'stunned', 'cut_finger', 'enraged_wait'].includes(a.state)) return false;
      if (activeOutside >= maxCap && a.state === 'in_bedroom') return false;
      if (a.id === 'shorn' && !this.director.canShornAttack()) return false;
      return true;
    });
    if (candidates.length === 0) return;

    let chosen = null;
    const shorn = candidates.find(a => a.id === 'shorn');
    const n = this.world.currentNight;
    if (shorn && ((n === 5 && hours >= 3.0) || (n === 4 && hours >= 2.6 && Math.random() < 0.55) || (n === 3 && hours >= 2.8 && Math.random() < 0.45))) {
      chosen = shorn;
    } else {
      const f1 = candidates.filter(a => a.state !== 'in_bedroom' && a.y < 1.5);
      const roam = candidates.filter(a => a.state !== 'in_bedroom');
      const pool = f1.length > 0 ? f1 : (roam.length > 0 ? roam : candidates);
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }
    if (chosen && this.director.tryReserveOfficeApproach(chosen, hours, this.world.nightSeconds, { enragedActive: this.enragedBudgee.active })) {
      this._dispatchNpcToDoor(chosen);
    }
  }

  _tickNightNpc(a, dt, hours, diff) {
    if (!a.visible) return;
    const rules = this.director.getRules();

    // Update Shorn's Form A (Quadruped Lamb) <-> Form B (Upright Mamu) progression
    if (a.id === 'shorn') {
      let desired = 0.0;
      if (rules.shornFormBAllowed) {
        if (this.world.currentNight >= 5 && hours >= 2.0) desired = 1.0;
        else {
          const on2F = a.y >= 2.5 || NAV_NODES[a.currentNode]?.floor === 2;
          const nearOff = ['at_door', 'approaching_office'].includes(a.state) || ['W_CORR_E', 'OFFICE_N_DOOR', 'SW_VEST'].includes(a.currentNode);
          desired = (on2F || nearOff) ? 1.0 : 0.0;
        }
      }
      const stepF = dt * 0.72;
      if (a.formBlend < desired) a.formBlend = Math.min(desired, a.formBlend + stepF);
      else if (a.formBlend > desired) a.formBlend = Math.max(desired, a.formBlend - stepF);
    }

    const exempt = ['cut_finger', 'enraged_wait', 'stunned'].includes(a.state);

    // Unified Shared CCTV Observation Posing (single active CCTV camera across all players!)
    a.cctvObserved = !exempt && this._isNpcObservedByActiveCCTV(a);
    if (a.cctvObserved) {
      const camDef = CAMERA_DEFS[this.world.activeCamIndex];
      if (camDef && !NAV_NODES[a.currentNode]?.isVent) {
        const camYaw = Math.atan2(camDef.pos[0] - a.x, camDef.pos[2] - a.z);
        a.rotY += angleDiff(camYaw, a.rotY) * Math.min(1, dt * 4.8);
      }
      a.anim = NAV_NODES[a.currentNode]?.isVent ? 'crawl' : 'idle';
      return;
    }

    // Multi-player direct observation freeze
    if (!this.teamTasks?.length && !exempt && this._isNpcObservedByAnyPlayer(a)) {
      return;
    }

    if (this.teamTasks?.length && ['patrolling', 'in_bedroom'].includes(a.state)) {
      const target = [...this.players.values()].find(p => p.connected && p.alive &&
        ['Main Hall', 'Back Room'].includes(p.room) && p.floorY < .4);
      if (target) {
        if (a.state === 'patrolling' && Math.hypot(a.x-target.x, a.z-target.z, a.y) < 1.15) {
          this._killTargetPlayer(a, target, 'Caught during the maintenance round.');
          return;
        }
        if (a.state === 'in_bedroom' && this.globalReleaseCooldown <= 0 &&
            this._getActiveOutsideCount() < this.director.getMaxActiveOutside(hours)) {
          a.state = 'patrolling';
          this.globalReleaseCooldown = 12;
        }
        if (a.state === 'patrolling' && a.targetNode === a.currentNode) {
          const goal = target.room === 'Back Room' ? 'BACK_ROOM' : 'MAIN_NORTH';
          if (a.currentNode !== goal) {
            this._setNpcPath(a, goal);
          }
          else if (Math.hypot(a.x-target.x, a.z-target.z) < 5) {
            this._stepNpcPoint(a, target.x, 0, target.z, a.def.moveSpeed, dt);
            a.anim = 'walk';
            return;
          }
        }
      }
    }

    // 1. Resting inside 2F Bedroom
    if (a.state === 'in_bedroom') {
      a.anim = 'idle';
      const effHr = (this.world.currentNight === 1 && a.id === 'shorn')
        ? 0.55
        : (this.world.currentNight >= 4 ? Math.max(0.05, a.def.activeHour * 0.55) : a.def.activeHour);
      if (hours < effHr && !(a.def.aiType === 'cooler_hunter' && this.world.coolerOn && hours > 0.35)) return;
      a.decisionTimer -= dt;
      if (a.decisionTimer <= 0) {
        const cap = this.director.getMaxActiveOutside(hours);
        if (this._getActiveOutsideCount() < cap && this.globalReleaseCooldown <= 0) {
          this.globalReleaseCooldown = randRange(10.0, 18.0);
          this._startNightPatrol(a, hours);
        } else {
          a.decisionTimer = randRange(5.0, 10.0);
        }
      }
      return;
    }

    // 2. Stunned
    if (a.state === 'stunned') {
      a.anim = 'idle';
      a.stunTimer -= dt;
      if (a.stunTimer <= 0) this._sendNpcHome(a);
      return;
    }

    // 3. Davud's Kitchen Routine & Shared ENRAGED DAVUD Event (Nights 2-5 only!)
    if (a.state === 'kitchen_step_counter') {
      if (this._stepNpcPoint(a, 12.3, 0, -9.05, 0.95, dt)) {
        a.rotY = Math.PI;
        a.state = 'kitchen_cook';
        a.anim = 'cook';
        a.cookTimer = randRange(12.0, 18.0);
        a.cookElapsed = 0;
        a.cutChecked = false;
      }
      return;
    }
    if (a.state === 'kitchen_cook') {
      a.rotY = Math.PI;
      a.anim = 'cook';
      a.cookElapsed += dt;
      a.cookTimer -= dt;
      if (!a.cutChecked && a.cookElapsed >= 5.5) {
        a.cutChecked = true;
        if (!this.enragedBudgee.active && this.director.canTriggerEnragedDavud(hours, this.world.nightSeconds, { anyCrisis: this._isAnyCrisisActive(), isDev: false })) {
          if (Math.random() < this.director.rollEnragedDavudChance(hours)) {
            this._triggerEnragedDavud(a);
            return;
          }
        }
      }
      if (a.cookTimer <= 0) this._sendNpcHome(a);
      return;
    }
    if (a.state === 'cut_finger') {
      a.anim = 'cut_finger';
      a.cutAnimTimer -= dt;
      if (!a.budgeeReleased && a.cutAnimTimer <= 0.70) {
        a.budgeeReleased = true;
        this._launchEnragedBudgee(a);
      }
      if (a.cutAnimTimer <= 0) a.state = 'enraged_wait';
      return;
    }
    if (a.state === 'enraged_wait') {
      a.anim = 'idle';
      if (!this.enragedBudgee.active) this._sendNpcHome(a);
      return;
    }

    // 4. Vent Encounter vs ANY alive player crawling inside 1F vent!
    const inVent = Boolean(NAV_NODES[a.currentNode]?.isVent || NAV_NODES[a.targetNode]?.isVent);
    if (a.isVentNight && inVent) {
      for (const p of this.players.values()) {
        if (p.connected && p.alive && p.insideVent && Math.hypot(a.x - p.x, a.z - p.z) < 1.1) {
          this._killTargetPlayer(a, p, 'Encountered Arkin inside the 1F maintenance ventilation duct.');
          return;
        }
      }
    }

    // 5. At Security Office Door / Vent Hatch
    if (a.state === 'at_door') {
      a.anim = inVent ? 'crawl' : 'idle';
      const side = a.bangingSide;
      const blocked =
        (side === 'north' && this.world.doors.northClosed) ||
        (side === 'east'  && this.world.doors.eastClosed)  ||
        (side === 'vent'  && this.world.doors.ventClosed);
      if (blocked) {
        if (!a.hasBanged) {
          a.hasBanged = true;
          this.emitRoom('world:door_bang', { side, who: a.name });
        }
        a.blockTimer += dt;
        if (a.blockTimer >= (a.def.blockWait || 3.4)) {
          if (a.id === 'shorn' || a.id === 'bailey') a.preferredSide = a.preferredSide === 'north' ? 'east' : 'north';
          this._sendNpcHome(a);
        }
      } else {
        a.doorTimer -= dt;
        if (a.doorTimer <= 0) {
          this.director.onDoorAttackEnded(a, this.world.nightSeconds);
          // Pick closest alive player inside/near the Security Office!
          const alivePlayers = Array.from(this.players.values()).filter(x => x.connected && x.alive);
          const inOffice = alivePlayers.filter(x => x.x < -7.0 && x.z > -2.8 && x.floorY < 1.0);
          const target = (inOffice.length > 0 ? inOffice : alivePlayers)
            .sort((p1, p2) => Math.hypot(p1.x - a.x, p1.z - a.z) - Math.hypot(p2.x - a.x, p2.z - a.z))[0];
          const where = side === 'north' ? 'Entered through the open North Security Door.'
            : side === 'east' ? 'Entered through the open East Security Door.'
            : 'Crawled through the unsealed West Vent Hatch.';
          if (target) this._killTargetPlayer(a, target, where);
          else this._sendNpcHome(a);
        }
      }
      return;
    }

    // 6. Move Along 2-Floor Graph
    if (a.targetNode && a.targetNode !== a.currentNode) {
      const dest = NAV_NODES[a.targetNode];
      if (!dest) { a.targetNode = a.currentNode; return; }
      let spd = a.def.moveSpeed * (diff.patrolSpeedMult || 1.0) * (0.85 + (diff.aggressionMult - 0.62) * 0.35);
      if (inVent) spd *= 0.86;
      if (a.state === 'retreating_to_bedroom') spd *= 1.24;
      if (a.state === 'approaching_office') spd *= (this.world.currentNight >= 5 ? 1.65 : (this.world.currentNight === 4 ? 1.45 : 1.22));

      const arrived = this._stepNpcPoint(a, dest.x, dest.y, dest.z, spd, dt);
      a.anim = inVent ? 'crawl' : 'walk';
      if (arrived) {
        const prevCam = NAV_NODES[a.currentNode]?.camId;
        a.currentNode = a.targetNode;
        const newCam = dest.camId;
        if (prevCam !== newCam) {
          if (prevCam) this.emitRoom('cctv:interference', { camId: prevCam, amt: 0.55 });
          if (newCam)  this.emitRoom('cctv:interference', { camId: newCam,  amt: 0.55 });
        }
        if (a.path[0] === a.currentNode) a.path.shift();
        if (a.path.length > 0) {
          a.targetNode = a.path[0];
        } else {
          a.targetNode = a.currentNode;
          if (!this.teamTasks?.length || a.state !== 'patrolling' ||
              !['MAIN_NORTH', 'BACK_ROOM'].includes(a.currentNode)) {
            this._onNpcReachNightGoal(a, hours, diff);
          }
        }
      }
      return;
    }

    // 7. Settle onto reserved preset room spot
    if (a.spotTarget) {
      const d = Math.hypot(a.spotTarget.x - a.x, a.spotTarget.z - a.z);
      if (d > 0.08) {
        this._stepNpcPoint(a, a.spotTarget.x, a.spotTarget.y, a.spotTarget.z, Math.max(0.75, a.def.moveSpeed * 0.78), dt);
        a.anim = inVent ? 'crawl' : 'walk';
        return;
      }
      a.rotY += angleDiff(a.spotTarget.rotY || 0, a.rotY) * Math.min(1, dt * 4.5);
    }

    // 8. Room pause
    a.anim = inVent ? 'crawl' : 'idle';
    a.decisionTimer -= dt;
    if (a.decisionTimer <= 0) {
      if (a.state === 'retreating_to_bedroom') {
        a.state = 'in_bedroom';
        a.spotTarget = null;
        this.director.releaseRoomSpot(a.id);
        const [bMin, bMax] = a.def.bedroomIdle || [20, 40];
        a.decisionTimer = randRange(bMin, bMax) * (diff.bedroomIdleMult || 1.0);
      } else if (a.state === 'kitchen_walk') {
        a.state = 'kitchen_step_counter';
      } else if (a.patrolQueue.length > 0) {
        this._setNpcPath(a, a.patrolQueue.shift());
      } else {
        let ch = (a.def.officeChance || 0.45) * (0.72 + diff.hourIndex * 0.10);
        if (a.def.aiType === 'cooler_hunter' && this.world.coolerOn) ch = Math.min(0.85, ch + 0.30);
        if (Math.random() < ch && this.director.tryReserveOfficeApproach(a, hours, this.world.nightSeconds, { enragedActive: this.enragedBudgee.active })) {
          this._dispatchNpcToDoor(a);
        } else {
          this._sendNpcHome(a);
        }
      }
    }
  }

  _startNightPatrol(a, hours) {
    const n = this.world.currentNight;
    if (a.id === 'davud' && (n > 1 || hours >= 3.0) && Math.random() < 0.50) {
      a.state = 'kitchen_walk';
      this._setNpcPath(a, 'KITCHEN');
      return;
    }
    let stops = a.def.patrolStops || ['MAIN_CENTER'];
    if (n === 1) {
      if (a.id === 'shorn') stops = ['ENTRANCE', 'MAIN_CENTER', 'MAIN_SW', 'STORAGE', 'BACK_ROOM'];
      else if (this.director.isNight1UpstairsWindow(hours)) stops = ['HALL2_W', 'HALL2_CENTER', 'HALL2_E', 'LIVING_ROOM'];
    } else if (n === 2 && a.id === 'shorn') {
      stops = ['HALL2_W', 'HALL2_CENTER', 'HALL2_E', 'LIVING_ROOM', 'ENTRANCE'];
    }
    const chosen = [];
    const cnt = 2 + (Math.random() < 0.45 ? 1 : 0);
    for (let i = 0; i < cnt; i++) {
      const pk = stops[Math.floor(Math.random() * stops.length)];
      if (pk && chosen[chosen.length - 1] !== pk) chosen.push(pk);
    }
    a.patrolQueue = chosen;
    a.state = 'patrolling';
    this._setNpcPath(a, a.patrolQueue.shift() || 'MAIN_CENTER');
  }

  _onNpcReachNightGoal(a, hours, diff) {
    const node = NAV_NODES[a.currentNode];
    if (a.state === 'retreating_to_bedroom') {
      a.state = 'in_bedroom';
      a.spotTarget = null;
      this.director.releaseRoomSpot(a.id);
      const [bMin, bMax] = a.def.bedroomIdle || [20, 40];
      a.decisionTimer = randRange(bMin, bMax) * (diff.bedroomIdleMult || 1.0);
      return;
    }
    if (a.state === 'kitchen_walk' && a.currentNode === 'KITCHEN') {
      a.state = 'kitchen_step_counter';
      return;
    }
    if (a.state === 'approaching_office' && node?.attackSide) {
      a.state = 'at_door';
      a.bangingSide = node.attackSide;
      a.hasBanged = false;
      a.blockTimer = 0;
      a.doorTimer = (a.def.doorPatience || 9.2) * diff.patienceMult;
      this.director.confirmDoorAttackStarted(a, this.world.nightSeconds, hours);
      a.rotY = node.attackSide === 'north' ? 0 : (node.attackSide === 'east' ? -Math.PI / 2 : Math.PI / 2);
      this.emitRoom('world:door_approach', { side: node.attackSide, npcId: a.id });
      return;
    }
    a.spotTarget = this.director.reserveRoomSpot(a.id, a.currentNode) || null;
    const [pMin, pMax] = a.def.roomPause || [7, 14];
    a.decisionTimer = randRange(pMin, pMax) * (diff.roomPauseMult || 1.0);
  }

  // === SHARED ENRAGED DAVUD & BUDGEE SPECIAL EVENT (NIGHTS 2-5 ONLY!) ===
  _triggerEnragedDavud(davud) {
    davud.state = 'cut_finger';
    davud.cutAnimTimer = 1.05;
    davud.budgeeReleased = false;
    davud.path = [];
    davud.targetNode = davud.currentNode;
    const persistedNight = this.director.markEnragedTriggered(this.world.nightSeconds);
    this.progression.enragedLastNight = persistedNight;
    this._persistCampaign();
    this.emitRoom('event:enraged_davud', {
      phase: 'scream',
      toast: '!! ENRAGED DAVUD — SCREAM FROM KITCHEN — SEAL BOTH DOORS & WATCH WEST VENT !!',
    });
  }

  _launchEnragedBudgee(davud) {
    const b = this.enragedBudgee;
    b.active = true;
    b.x = davud.x; b.y = davud.y + 1.48; b.z = davud.z;
    const r = Math.random();
    const route = r < 0.36 ? 'north' : (r < 0.68 ? 'east' : 'vent');
    this._planBudgeeRoute(route, 3.0);
  }

  _planBudgeeRoute(route, targetSec = 3.0) {
    const b = this.enragedBudgee;
    b.targetSide = route;
    let nodeIds;
    if (route === 'north') {
      b.phase = 'hall_rush';
      nodeIds = ['KITCHEN', 'MAIN_NE', 'MAIN_NORTH', 'MAIN_W_MID', 'W_CORR_E', 'OFFICE_N_DOOR'];
    } else if (route === 'east') {
      b.phase = 'hall_rush';
      nodeIds = ['KITCHEN', 'MAIN_NE', 'MAIN_CENTER', 'MAIN_SW', 'SW_VEST'];
    } else {
      b.phase = 'vent_rush';
      nodeIds = ['MAIN_NORTH', 'BACK_ROOM', 'VENT_REAR', 'VENT_COIL', 'VENT_NW_CORNER', 'VENT_CENTRAL', 'VENT_WEST', 'VENT_ENTRY'];
      this.emitRoom('session:toast', { msg: '!! BUDGEE IN THE WEST VENT — SEAL VENT HATCH OR STROBE [F] !!' });
    }
    b.waypoints = nodeIds.map(id => {
      const n = NAV_NODES[id];
      return { x: n.x, y: n.y + (n.isVent ? 0.82 : 1.72), z: n.z };
    });
    b.wpIdx = 0;
    let totalLen = Math.hypot(b.waypoints[0].x - b.x, b.waypoints[0].y - b.y, b.waypoints[0].z - b.z);
    for (let i = 0; i < b.waypoints.length - 1; i++) {
      totalLen += Math.hypot(b.waypoints[i + 1].x - b.waypoints[i].x, b.waypoints[i + 1].y - b.waypoints[i].y, b.waypoints[i + 1].z - b.waypoints[i].z);
    }
    b.speed = Math.max(5.5, totalLen / Math.max(1.2, targetSec));
  }

  _tickEnragedBudgee(dt) {
    const b = this.enragedBudgee;
    if (!b.active) return;
    const tgt = b.waypoints[b.wpIdx];
    if (!tgt) {
      this._onBudgeeArrive();
      return;
    }
    const dx = tgt.x - b.x, dy = tgt.y - b.y, dz = tgt.z - b.z;
    const dist = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) > 0.04) b.rotY = Math.atan2(dx, dz);
    const step = b.speed * dt;
    if (dist <= step) {
      b.x = tgt.x; b.y = tgt.y; b.z = tgt.z;
      b.wpIdx++;
      if (b.wpIdx >= b.waypoints.length) this._onBudgeeArrive();
    } else {
      b.x += (dx / dist) * step;
      b.y += (dy / dist) * step;
      b.z += (dz / dist) * step;
    }
  }

  _onBudgeeArrive() {
    const b = this.enragedBudgee;
    const dav = this.npcs.find(a => a.id === 'davud');
    const doors = this.world.doors;

    if (b.phase === 'hall_rush') {
      if (!(doors.northClosed && doors.eastClosed)) {
        b.active = false; b.phase = 'idle';
        this.director.markEnragedEnded(this.world.nightSeconds);
        const alive = Array.from(this.players.values()).filter(x => x.connected && x.alive);
        const target = alive.find(x => x.x < -7.0 && x.z > -2.8) || alive[0];
        if (target && dav) {
          this._killTargetPlayer(dav, target, "ENRAGED DAVUD's budgee swooped into the Security Office because an ordinary door was left open!");
        }
        return;
      }
      this.emitRoom('world:door_bang', { side: b.targetSide, who: "DAVUD'S BUDGEE" });
      if (Math.random() < 0.55) {
        this._planBudgeeRoute('vent', 2.8);
      } else {
        b.active = false; b.phase = 'idle';
        this.director.markEnragedEnded(this.world.nightSeconds);
        if (dav) this._sendNpcHome(dav);
        this.emitRoom('session:toast', { msg: "BOTH DOORS HELD — DAVUD'S BUDGEE RETREATED!" });
      }
      return;
    }

    if (b.phase === 'vent_rush') {
      b.active = false; b.phase = 'idle';
      this.director.markEnragedEnded(this.world.nightSeconds);
      if (doors.ventClosed) {
        this.emitRoom('world:door_bang', { side: 'vent', who: "DAVUD'S BUDGEE" });
        if (dav) this._sendNpcHome(dav);
        this.emitRoom('session:toast', { msg: "WEST VENT HATCH HELD — BUDGEE RETREATED!" });
      } else {
        const alive = Array.from(this.players.values()).filter(x => x.connected && x.alive);
        const target = alive.find(x => x.x < -7.0 && x.z > -2.8) || alive[0];
        if (target && dav) {
          this._killTargetPlayer(dav, target, "ENRAGED DAVUD's budgee bypassed your doors through the unsealed West Vent!");
        }
      }
    }
  }
}
