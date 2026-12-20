/**
 * 5 Nights at Shornjays — Classic FNAF-Paced 6-Character AI, Player Observation Freeze,
 * Davud Kitchen Routine & Enraged Davud (3s Budgee + Vent Exception), Vincent Liew Easter Egg,
 * Developer Testing Placeholders & 4 Ambient Day Shift Workers.
 */

import * as THREE from 'three';
import { NAV_NODES, CAMERA_DEFS, CHARACTER_CAST, AMBIENT_WORKERS, EVENING_ACTIVITY_PROFILES, GAME_CONFIG } from './config.js';
import {
  NightDirector,
  VINCENT_EVENING_DIALOGUES,
  NIGHTLY_DIALOGUES,
  AMBIENT_VINCENT_DENIAL,
} from './night_director.js';
import {
  createCharacterModel,
  createBlankPlaceholderModel,
  createAmbientWorkerModel,
  createIndependentBudgeeModel,
  createVincentLiewModel,
  setChristmasHatVisible,
  animateCharacterModel,
  blendIntoCCTVPose,
  SHORN_STRIDE_LENGTH,
} from './characters.js';

/**
 * BFS pathfinding across 1F, 2F, Grand Staircase, and (when permitted) 1F Ventilation Ducts.
 * ventPolicy: 'none' | 'both' | 'only'
 */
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

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function angleDiff(target, cur) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildDebugRangeRing(colorHex, radius = 2.2) {
  const pts = [];
  const segs = 28;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0.08, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 });
  const ring = new THREE.LineLoop(geo, mat);
  ring.visible = false;
  return ring;
}

function buildDebugPathLine(colorHex) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.1, 0),
  ]);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.90 });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  return line;
}

// =============================================================================
// VINCENT LIEW 2F BATHROOM EASTER EGG
//   - Day Shift: Sitting naturally on the 2F Bathroom toilet, angrily yelling
//                at the player to stay out of the toilets while he's in there!
//   - Normal Night Shift: Non-graphic theatrical dark-humor floor prop visible
//                         on 2F-03 Bathroom CCTV (never active, never hostile).
//   - Dev Testing Mode: Hidden completely.
// =============================================================================
class VincentEasterEgg {
  constructor(scene, audio, callbacks) {
    this.id = 'vincent_liew';
    this.name = 'VINCENT LIEW';
    this.nightOnly = false;
    this.isEasterEgg = true;
    this.def = {
      id: 'vincent_liew',
      name: 'VINCENT LIEW',
      dayRole: 'Occupant (2F Bathroom)',
      dialogues: [
        "HEY!! KNOCK FIRST!! STAY OUT OF THE TOILETS WHILE I'M IN HERE, MAN!",
        "ARE YOU SERIOUS?! CLOSE THE DOOR! GIVE ME FIVE MINUTES IN PEACE!",
        "OUT! GET OUT OF THE BATHROOM! I'M LITERALLY ON THE TOILET!",
        "WHY ARE YOU STILL STARING AT ME?! STAY OUT OF THE TOILETS!",
      ],
    };

    this.audio = audio;
    this.callbacks = callbacks;
    this.model = createVincentLiewModel();
    this.mesh = this.model.root;
    scene.add(this.mesh);

    this.dialogueIndex = 0;
    this.yellCooldown = 0;
    this.angryTimer = 0;
    this.mode = 'day';
    this.nightNumber = 1;
    this.resetForMode('day', 1);
  }

  resetForMode(mode, nightNumber = 1) {
    this.mode = mode;
    this.nightNumber = Math.max(1, Math.min(5, Number(nightNumber) || 1));
    this.dialogueIndex = 0;
    this.yellCooldown = 0;
    this.angryTimer = 0;

    // NIGHTS 4–5 STORY ARC: Vincent Liew is COMPLETELY ABSENT (Evening & Night) — as if he never existed!
    if (this.nightNumber >= 4 || mode === 'dev') {
      this.mesh.visible = false;
      this.model.phoneMesh.visible = false;
      this.model.knifeProp.visible = false;
      this.model.puddleProp.visible = false;
      return;
    }

    if (mode === 'day') {
      // Nights 1–3 Evening Shift: Seated flush on 2F Bathroom toilet with escalating distressed lines!
      this.def.dialogues = VINCENT_EVENING_DIALOGUES[this.nightNumber] || VINCENT_EVENING_DIALOGUES[1];
      this.mesh.visible = true;
      this.mesh.position.set(3.58, GAME_CONFIG.FLOOR2_Y, -5.2);
      this.mesh.rotation.set(0, -Math.PI / 2, 0);
      this.model.phoneMesh.visible = true;
      this.model.knifeProp.visible = false;
      this.model.puddleProp.visible = false;
      animateCharacterModel(this.model, 'toilet_sit', 0, 0, false);
    } else if (mode === 'night') {
      // Nights 1–3 Normal Night Shift: Non-graphic theatrical dark-humor floor prop visible on CAM 2F-03!
      this.mesh.visible = true;
      this.mesh.position.set(-2.0, GAME_CONFIG.FLOOR2_Y, -7.2);
      this.mesh.rotation.set(0, 0.72, 0);
      this.model.phoneMesh.visible = false;
      this.model.knifeProp.visible = true;
      this.model.puddleProp.visible = true;
      animateCharacterModel(this.model, 'night_prop_floor', 0, 0, true);
    } else {
      this.mesh.visible = false;
    }
  }

  getNextDialogue() {
    if (this.mode !== 'day' || !this.mesh.visible || this.nightNumber >= 4) return null;
    const line = this.def.dialogues[this.dialogueIndex % this.def.dialogues.length];
    this.dialogueIndex++;
    this.angryTimer = 3.5;
    this.audio.playVincentYell();
    return line;
  }

  update(dt, time, ctx) {
    if (!this.mesh.visible) return;

    if (this.mode === 'day') {
      animateCharacterModel(this.model, 'toilet_sit', time, 0, false);
      if (this.angryTimer > 0) {
        this.angryTimer -= dt;
        // Annoyed head glance & waving hand toward the doorway!
        this.model.parts.headGroup.rotation.set(-0.06, Math.sin(time * 9) * 0.22, 0);
        this.model.parts.leftArmPivot.rotation.set(-1.55 + Math.sin(time * 12) * 0.25, 0, 0.35);
      }
      if (this.yellCooldown > 0) this.yellCooldown -= dt;

      // Automatically shout angrily if player opens the bathroom door and walks inside during Day Shift!
      const p = ctx.playerPos;
      if (p && p.y >= 3.5 && p.z < -3.15 && Math.abs(p.x) < 5.5 && this.yellCooldown <= 0) {
        this.yellCooldown = 14.0;
        this.angryTimer = 4.0;
        const line = this.def.dialogues[this.dialogueIndex % this.def.dialogues.length];
        this.dialogueIndex++;
        this.audio.playVincentYell();
        this.callbacks.onVincentYell?.(line);
      }
    } else if (this.mode === 'night') {
      // Static theatrical dark-humor prop — completely inert, never moves or attacks
      animateCharacterModel(this.model, 'night_prop_floor', 0, 0, true);
    }
  }
}

// =============================================================================
// INDEPENDENT FLYING BUDGEE FOR SPECIAL EVENT: "ENRAGED DAVUD"
//   - Launches from Davud's shoulder in the 1F Kitchen after Davud cuts his finger
//   - Reaches the Security Room in ~3.0 seconds along real 3D hallways OR 1F vents
//   - Requires ALL ordinary Security Doors closed; ALSO has a Vent Exception route
//     through the 1F Ventilation Network countered by West Vent Hatch OR [F] Strobe!
// =============================================================================
class EnragedBudgee {
  constructor(scene, audio, callbacks, manager) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
    this.manager = manager;

    this.realModel = createIndependentBudgeeModel(false);
    this.blankModel = createIndependentBudgeeModel(true);
    this.realModel.root.visible = false;
    this.blankModel.root.visible = false;
    scene.add(this.realModel.root, this.blankModel.root);

    this.activeModel = this.realModel;
    this.mesh = this.realModel.root;
    this.reset('night');
  }

  reset(mode) {
    this.isDev = (mode === 'dev');
    this.active = false;
    this.phase = 'idle'; // 'idle' | 'hall_rush' | 'vent_rush' | 'retreating'
    this.waypoints = [];
    this.wpIdx = 0;
    this.speed = 8.0;
    this.targetSide = 'north';
    this.rushSoundTimer = 0;
    this.flightElapsed = 0;
    this.ownerDavud = null;

    this.realModel.root.visible = false;
    this.blankModel.root.visible = false;
    this.activeModel = this.isDev ? this.blankModel : this.realModel;
    this.mesh = this.activeModel.root;
  }

  /**
   * Launches Davud's Budgee from his shoulder in the 1F Kitchen toward the Security Office!
   * forceRoute: null | 'north' | 'east' | 'vent'
   */
  launch(davudAgent, forceRoute = null) {
    this.ownerDavud = davudAgent;
    this.active = true;
    this.flightElapsed = 0;
    this.rushSoundTimer = 0.08;

    // Detach shoulder Budgee visually from Davud!
    if (davudAgent.realModel?.budgee?.group) {
      davudAgent.realModel.budgee.group.visible = false;
    }

    const startPos = new THREE.Vector3(
      davudAgent.mesh.position.x,
      davudAgent.mesh.position.y + 1.48,
      davudAgent.mesh.position.z
    );
    this.mesh.position.copy(startPos);
    this.mesh.visible = true;

    // Decide initial route: Hallway rush (~68%) or Direct Vent Exception rush (~32%)
    let route = forceRoute;
    if (!route) {
      const r = Math.random();
      route = r < 0.36 ? 'north' : (r < 0.68 ? 'east' : 'vent');
    }

    this._buildFlightPlan(startPos, route, 3.0);
  }

  _buildFlightPlan(startPos, route, targetSeconds = 3.0) {
    this.targetSide = route;
    let nodeIds;
    if (route === 'north') {
      this.phase = 'hall_rush';
      nodeIds = ['KITCHEN', 'MAIN_NE', 'MAIN_NORTH', 'MAIN_W_MID', 'W_CORR_E', 'OFFICE_N_DOOR'];
    } else if (route === 'east') {
      this.phase = 'hall_rush';
      nodeIds = ['KITCHEN', 'MAIN_NE', 'MAIN_CENTER', 'MAIN_SW', 'SW_VEST'];
    } else {
      this.phase = 'vent_rush';
      nodeIds = ['MAIN_NORTH', 'BACK_ROOM', 'VENT_REAR', 'VENT_COIL', 'VENT_NW_CORNER', 'VENT_CENTRAL', 'VENT_WEST', 'VENT_ENTRY'];
      if (this.isDev) {
        this.callbacks.onDevEvent?.("ENRAGED DAVUD'S BUDGEE entered 1F Ventilation Network (Vent Exception!)", 'door');
      } else {
        this.callbacks.onToast?.('!! BUDGEE IN THE WEST VENT — SEAL VENT HATCH OR STROBE [F] !!');
      }
    }

    this.waypoints = nodeIds.map((id) => {
      const n = NAV_NODES[id];
      const flyY = n.isVent ? 0.82 : 1.72;
      return new THREE.Vector3(n.x, n.y + flyY, n.z);
    });
    this.wpIdx = 0;

    // Compute exact total polyline distance so Budgee arrives in ~targetSeconds (~3.0s!)
    let totalLen = startPos.distanceTo(this.waypoints[0]);
    for (let i = 0; i < this.waypoints.length - 1; i++) {
      totalLen += this.waypoints[i].distanceTo(this.waypoints[i + 1]);
    }
    this.speed = Math.max(5.5, totalLen / Math.max(1.2, targetSeconds));
  }

  /**
   * Repels Budgee if the player fires [F] Flash Strobe toward the West Vent during a Vent Rush!
   */
  repelByStrobe() {
    if (!this.active || this.phase !== 'vent_rush') return false;
    this.callbacks.onToast?.('STROBE REPELLED DAVUD’S BUDGEE FROM THE WEST VENT!');
    this._finishAndReturn('repelled by flash strobe');
    return true;
  }

  _finishAndReturn(reasonMsg) {
    this.active = false;
    this.phase = 'idle';
    this.mesh.visible = false;
    if (this.ownerDavud) {
      if (this.ownerDavud.realModel?.budgee?.group) {
        this.ownerDavud.realModel.budgee.group.visible = true;
      }
      this.ownerDavud.onBudgeeReturned();
    }
    if (this.isDev) {
      this.callbacks.onDevEvent?.(`DAVUD'S BUDGEE returned to Davud (${reasonMsg})`, 'patrol');
    }
    this.manager?.markEnragedEnded?.();
    this.callbacks.onEnragedDavudEnd?.(reasonMsg);
  }

  update(dt, time, ctx) {
    if (!this.active) return;

    this.flightElapsed += dt;

    // Rapid frantic wing-flap animation
    const flap = Math.sin(time * 42) * 0.85;
    if (this.activeModel.wingL && this.activeModel.wingR) {
      this.activeModel.wingL.rotation.z = 0.25 + flap;
      this.activeModel.wingR.rotation.z = -0.25 - flap;
    }

    // Stereo-panned rushing wings & screeching audio (silent in Dev Mode!)
    if (!this.isDev) {
      this.rushSoundTimer -= dt;
      if (this.rushSoundTimer <= 0) {
        this.rushSoundTimer = 0.44;
        const dx = this.mesh.position.x - ctx.playerPos.x;
        const dz = this.mesh.position.z - ctx.playerPos.z;
        const rightX = Math.cos(ctx.playerYaw);
        const rightZ = -Math.sin(ctx.playerYaw);
        const flatD = Math.hypot(dx, dz);
        const pan = this.phase === 'vent_rush' ? -0.88 : (flatD > 0.1 ? (dx * rightX + dz * rightZ) / flatD : 0);
        this.audio.playBudgeeRush(Math.max(-1, Math.min(1, pan)), this.phase === 'vent_rush');
      }
    }

    const tgt = this.waypoints[this.wpIdx];
    if (!tgt) {
      this._onArriveAtOffice(ctx);
      return;
    }

    const dx = tgt.x - this.mesh.position.x;
    const dy = tgt.y - this.mesh.position.y;
    const dz = tgt.z - this.mesh.position.z;
    const dist = Math.hypot(dx, dy, dz);

    if (Math.hypot(dx, dz) > 0.04) {
      this.mesh.rotation.y = Math.atan2(dx, dz);
    }

    const step = this.speed * dt;
    if (dist <= step) {
      this.mesh.position.copy(tgt);
      this.wpIdx++;
      if (this.wpIdx >= this.waypoints.length) {
        this._onArriveAtOffice(ctx);
      }
    } else {
      this.mesh.position.x += (dx / dist) * step;
      this.mesh.position.y += (dy / dist) * step + Math.sin(time * 24) * 0.015;
      this.mesh.position.z += (dz / dist) * step;
    }
  }

  _onArriveAtOffice(ctx) {
    const doors = ctx.state.doors;

    // 1. Arrival via Hallway Route (requires ALL ordinary security doors closed!)
    if (this.phase === 'hall_rush') {
      const allOrdinaryClosed = Boolean(doors.northClosed && doors.eastClosed);

      if (this.isDev) {
        this.callbacks.onDevEvent?.(
          `DAVUD'S BUDGEE reached ${this.targetSide.toUpperCase()} door in ${this.flightElapsed.toFixed(2)}s (Doors: ${allOrdinaryClosed ? 'ALL SEALED' : 'OPEN'})`,
          'door'
        );
        // Also exercise the Vent Exception in Dev Mode when doors are sealed!
        if (allOrdinaryClosed) {
          this._buildFlightPlan(this.mesh.position.clone(), 'vent', 2.6);
        } else {
          this._finishAndReturn('dev test complete (hallway door open)');
        }
        return;
      }

      if (!allOrdinaryClosed) {
        // Player failed to close ALL ordinary Security Room doors in time!
        this.active = false;
        this.mesh.visible = false;
        if (this.ownerDavud?.realModel?.budgee?.group) {
          this.ownerDavud.realModel.budgee.group.visible = true;
        }
        const openWhich = !doors.northClosed && !doors.eastClosed
          ? 'both Security Doors were left open'
          : (!doors.northClosed ? 'the North Security Door was left open' : 'the East Security Door was left open');
        this.callbacks.onBudgeeKill?.(
          this.ownerDavud,
          `ENRAGED DAVUD’s budgee swooped into the Security Office because ${openWhich}!`
        );
        return;
      }

      // BOTH ordinary doors were sealed in time! Slam the steel shutter!
      const pan = this.targetSide === 'north' ? -0.25 : 0.7;
      this.audio.playDoorBang(pan, false);
      this.callbacks.onDoorBang?.(this.targetSide, "DAVUD'S BUDGEE");

      // VENT EXCEPTION: ~55% chance the budgee refuses to quit and bypasses the closed doors via the 1F West Vent!
      if (Math.random() < 0.55) {
        this._buildFlightPlan(this.mesh.position.clone(), 'vent', 2.8);
      } else {
        this.callbacks.onToast?.('BOTH DOORS HELD — DAVUD’S BUDGEE RETREATED!');
        this._finishAndReturn('blocked by both security doors');
      }
      return;
    }

    // 2. Arrival via 1F Ventilation Network (Vent Exception — requires West Vent Hatch sealed OR Strobe!)
    if (this.phase === 'vent_rush') {
      const ventSealed = Boolean(doors.ventClosed);

      if (this.isDev) {
        this.callbacks.onDevEvent?.(
          `DAVUD'S BUDGEE reached WEST VENT HATCH (Hatch: ${ventSealed ? 'SEALED' : 'OPEN'})`,
          'door'
        );
        this._finishAndReturn(ventSealed ? 'blocked by vent hatch' : 'dev test complete (vent open)');
        return;
      }

      if (ventSealed) {
        this.audio.playDoorBang(-0.85, true);
        this.callbacks.onDoorBang?.('vent', "DAVUD'S BUDGEE");
        this.callbacks.onToast?.('WEST VENT HATCH HELD — BUDGEE RETREATED TO DAVUD!');
        this._finishAndReturn('blocked by west vent hatch');
      } else {
        this.active = false;
        this.mesh.visible = false;
        if (this.ownerDavud?.realModel?.budgee?.group) {
          this.ownerDavud.realModel.budgee.group.visible = true;
        }
        this.callbacks.onBudgeeKill?.(
          this.ownerDavud,
          'ENRAGED DAVUD’s budgee bypassed your doors through the unsealed West Vent! Seal the West Vent Hatch or flash [F] Strobe at the vent!'
        );
      }
    }
  }
}

// =============================================================================
// MAIN 6-CHARACTER AGENT (Day Shift Coworkers | Classic FNAF Night Enemies | Dev Placeholders)
// =============================================================================
class CharacterAgent {
  constructor(def, idx, scene, audio, callbacks, manager) {
    this.def = def;
    this.idx = idx;
    this.id = def.id;
    this.name = def.name;
    this.aiType = def.aiType;
    this.nightOnly = Boolean(def.nightOnly);
    this.isVentNight = def.aiType === 'vent_crawler';

    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
    this.manager = manager;

    // 1. Real sculpted character rig (Day Shift + Normal Night Shift)
    this.realModel = createCharacterModel(def.id);
    this.scene.add(this.realModel.root);

    // 2. Neutral featureless AI Test Placeholder rig (Developer Testing Mode ONLY)
    const devLabel = this.isVentNight ? `${def.name} [VENT]` : def.name;
    this.blankModel = createBlankPlaceholderModel(def.id, devLabel);
    this.blankModel.root.visible = false;
    this.scene.add(this.blankModel.root);

    this.model = this.realModel;
    this.mesh = this.realModel.root;

    // 3. Developer-only 3D path & detection range helpers
    const accentColor = new THREE.Color(this.blankModel.accentCss || '#7cc4ff');
    this.debugPathLine = buildDebugPathLine(accentColor);
    this.debugRangeRing = buildDebugRangeRing(accentColor, this.isVentNight ? 1.5 : 2.3);
    this.scene.add(this.debugPathLine, this.debugRangeRing);

    this.dialogueIndex = 0;
    this.lastAnnouncedRoom = '';
    this.observedFrozen = false;
    this.nightNumber = 1;
    this.spotTarget = null;
    this.resetForMode('night', true, 1);
  }

  isActiveOutsideBedroom() {
    return this.state !== 'in_bedroom' && this.state !== 'absent' && this.state !== 'day_activity';
  }

  isCurrentlyInVent() {
    const cur = NAV_NODES[this.currentNode];
    const tgt = NAV_NODES[this.targetNode];
    return Boolean((cur && cur.isVent) || (tgt && tgt.isVent));
  }

  resetForMode(mode, aiVisible = true, nightNumber = 1) {
    this.mode = mode;
    this.isDev = (mode === 'dev');
    this.nightNumber = Math.max(1, Math.min(5, Number(nightNumber) || 1));
    this.dialogueIndex = 0;
    this.spotTarget = null;
    this.manager?.director?.releaseRoomSpot(this.id);
    this.path = [];
    this.patrolQueue = [];
    this.walkPhase = Math.random() * Math.PI * 2;
    this.stepAccum = 0;
    this.agitation = 0;
    this.stunTimer = 0;
    this.doorTimer = 0;
    this.blockTimer = 0;
    this.hasBanged = false;
    this.bangingSide = null;
    this.talkTimer = 0;
    this.chirpTimer = 14 + Math.random() * 14;
    this.preferredSide = (this.id === 'sanjay' || this.id === 'davud') ? 'north' : 'east';
    this.lastAnnouncedRoom = '';
    this.observedFrozen = false;
    this.wasObservedLastFrame = false;
    this.cctvObserved = false;
    this.wasCctvObserved = false;
    this.cctvPoseBlend = 0.0;
    this.cctvCamPos = new THREE.Vector3();
    // Shorn Dual-Form blend:
    //   Night 1: STRICTLY 0.0 (Quadruped Form A Lamb everywhere — NEVER reveals Form B on Night 1!)
    //   Nights 2-5: Starts in 2F Bedroom in Form B (1.0), shifts smoothly to Form A on 1F patrols!
    const shornFormBAllowed = this.isDev || this.nightNumber >= 2;
    this.shornFormBlend = (this.id === 'shorn' && mode !== 'day' && shornFormBAllowed) ? 1.0 : 0.0;

    // Kitchen routine state (Davud)
    this.cookTimer = 0;
    this.cookElapsed = 0;
    this.cutChecked = false;
    this.cutAnimTimer = 0;
    this.budgeeReleased = false;
    if (this.realModel?.budgee?.group) this.realModel.budgee.group.visible = true;

    this.debugPathLine.visible = false;
    this.debugRangeRing.visible = false;

    if (mode === 'day') {
      this.blankModel.root.visible = false;
      this.model = this.realModel;
      this.mesh = this.realModel.root;

      if (this.nightOnly) {
        setChristmasHatVisible(this.realModel, false);
        this.mesh.visible = false;
        this.state = 'absent';
        return;
      }
      // Attach removable Christmas hat for Evening Shift (Rohan, Bailey, Davud, Arkin, Sanjay — NEVER Shorn!)
      setChristmasHatVisible(this.realModel, this.id !== 'shorn');
      this.mesh.visible = true;
      const prof = EVENING_ACTIVITY_PROFILES[this.id];
      const firstAct = prof?.activities?.[0];
      this.dayActivities = prof?.activities || [];
      this.dayActIdx = 0;
      this.dayPoseIdx = 0;
      this.daySubState = 'performing'; // 'walking_graph' | 'approaching_spot' | 'performing' | 'leaving_spot'
      this.dayPoseSwitchTimer = 4.5 + Math.random() * 4.5;
      this.currentNode = firstAct?.node || this.def.dayStartNode;
      this.targetNode = this.currentNode;
      this.routineIdx = 0;
      this.state = 'day_activity';
      this.dayPose = firstAct?.poses?.[0] || 'idle';
      this.animState = this.dayPose;
      this.activityTimer = firstAct ? randRange(firstAct.dur[0], firstAct.dur[1]) : (5.0 + Math.random() * 5.0);
      if (firstAct?.pos) {
        this.mesh.position.set(firstAct.pos[0], firstAct.pos[1], firstAct.pos[2]);
        this.mesh.rotation.set(0, firstAct.rotY || 0, 0);
      } else {
        const n = NAV_NODES[this.currentNode];
        if (n) this.mesh.position.set(n.x, n.y, n.z);
        this.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
      }
    } else if (mode === 'dev') {
      // DEVELOPER NIGHT SHIFT: Start in exact same 2F Bedrooms as Normal Night Shift!
      setChristmasHatVisible(this.realModel, false);
      this.realModel.root.visible = false;
      this.model = this.blankModel;
      this.mesh = this.blankModel.root;
      this.mesh.visible = Boolean(aiVisible);

      this.currentNode = this.def.nightStartNode;
      this.targetNode = this.currentNode;
      this.state = 'in_bedroom';
      this.decisionTimer = 2.5 + this.idx * 2.2;
      const n = NAV_NODES[this.currentNode];
      if (n) {
        this.mesh.position.set(n.x, n.y, n.z);
        this.lastAnnouncedRoom = n.room || this.currentNode;
      }
      this.mesh.rotation.set(0, 0, 0);
    } else {
      // CLASSIC FNAF NIGHT SHIFT: EVERY SINGLE ENEMY STARTS INSIDE THEIR 2F BEDROOM — ZERO CHRISTMAS HATS!
      setChristmasHatVisible(this.realModel, false);
      this.blankModel.root.visible = false;
      this.model = this.realModel;
      this.mesh = this.realModel.root;
      this.mesh.visible = true;

      this.currentNode = this.def.nightStartNode;
      this.targetNode = this.currentNode;
      this.state = 'in_bedroom';
      const rules = this.manager?.director?.getRules();
      const idleMult = rules ? rules.bedroomIdleMult : 1.0;
      const [bMin, bMax] = this.def.bedroomIdle || [18, 36];
      this.decisionTimer = randRange(bMin * 0.55, bMax * 0.85) * idleMult + this.idx * 3.5;
      // On Night 1 let Shorn emerge fairly early strictly in Form A on 1F so player spots the lamb on CCTV!
      if (this.nightNumber === 1 && this.id === 'shorn') {
        this.decisionTimer = randRange(16, 26);
      }
      const n = NAV_NODES[this.currentNode];
      if (n) this.mesh.position.set(n.x, n.y, n.z);
      this.mesh.rotation.set(0, 0, 0);
      if (this.id === 'shorn' && this.model?.isShorn) {
        this.model.shornFormBlend = this.shornFormBlend;
        animateCharacterModel(this.model, 'idle', 0, 0, true, { formBlend: this.shornFormBlend });
      }
    }
  }

  /**
   * Computes Shorn's desired physical form based on Night Number, floor & office proximity:
   *   - Night 1: STRICTLY 0.0 (Quadruped Form A Lamb — never reveals upright Form B on Night 1!)
   *   - Night 2: 1.0 (Form B Upright Mamu) on 2F, 0.0 (Form A Lamb) on 1F (never attacks door!)
   *   - Nights 3–4: 1.0 on 2F OR approaching / at Security Office; 0.0 roaming 1F halls
   *   - Night 5: Primarily 1.0 (Upright Form B) once active after 2 AM or approaching/on 2F
   */
  _getDesiredShornForm(hours = 0) {
    if (this.id !== 'shorn') return 0.0;
    const rules = this.manager?.director?.getRules();
    if (!this.isDev && rules && !rules.shornFormBAllowed) {
      return 0.0; // HARD RULE: Night 1 NEVER reveals upright Form B!
    }
    if (!this.isDev && this.nightNumber >= 5 && hours >= 2.0) {
      return 1.0; // Night 5 escalation: Shorn leads primarily in upright Form B!
    }
    const node = NAV_NODES[this.currentNode];
    const tgtNode = NAV_NODES[this.targetNode];
    const onSecondFloor =
      this.mesh.position.y >= 2.5 ||
      (node && node.floor === 2) ||
      (tgtNode && tgtNode.floor === 2 && this.mesh.position.y >= 1.6);
    const atOrApproachingOffice =
      this.state === 'at_door' ||
      this.state === 'approaching_office' ||
      this.state === 'jumpscare' ||
      this.currentNode === 'W_CORR_E' ||
      this.currentNode === 'OFFICE_N_DOOR' ||
      this.currentNode === 'SW_VEST' ||
      this.targetNode === 'W_CORR_E' ||
      this.targetNode === 'OFFICE_N_DOOR' ||
      this.targetNode === 'SW_VEST';
    return (onSecondFloor || atOrApproachingOffice) ? 1.0 : 0.0;
  }

  _stepShornForm(dt, hours = 0) {
    if (this.id !== 'shorn') return;
    const desired = this._getDesiredShornForm(hours);
    const rate = dt * 0.72; // Smooth ~1.39s bidirectional rise/drop transformation!
    if (this.shornFormBlend < desired) {
      this.shornFormBlend = Math.min(desired, this.shornFormBlend + rate);
    } else if (this.shornFormBlend > desired) {
      this.shornFormBlend = Math.max(desired, this.shornFormBlend - rate);
    }
    if (this.model?.isShorn) this.model.shornFormBlend = this.shornFormBlend;
  }

  _animExtra() {
    return this.id === 'shorn' ? { formBlend: this.shornFormBlend } : null;
  }

  onBudgeeReturned() {
    this.budgeeReleased = false;
    if (this.state === 'enraged_wait' || this.state === 'cut_finger' || this.state === 'kitchen_cook') {
      this._beginReturnToBedroom();
    }
  }

  getNextDialogue() {
    const nightLines = NIGHTLY_DIALOGUES[this.id]?.[this.nightNumber];
    const pool = (nightLines && nightLines.length > 0) ? nightLines : this.def.dialogues;
    if (!pool || pool.length === 0) return null;
    const line = pool[this.dialogueIndex % pool.length];
    this.dialogueIndex++;
    this.talkTimer = 5.5;
    this.path = [];
    this.targetNode = this.currentNode;
    return line;
  }

  applyStrobeStun() {
    if (this.mode !== 'night' || this.state === 'jumpscare') return false;
    // Cancelled BEFORE reaching door -> release pending approach without consuming attack budget!
    if (this.state === 'approaching_office') {
      this.manager?.director?.releasePendingApproach(this);
    } else if (this.state === 'at_door') {
      this.manager?.director?.onDoorAttackEnded(this, this.manager.lastNightSeconds || 0);
    }
    this.spotTarget = null;
    this.manager?.director?.releaseRoomSpot(this.id);
    this.state = 'stunned';
    this.stunTimer = GAME_CONFIG.STROBE_STUN_SECONDS;
    this.path = [];
    this.callbacks.onToast?.(`${this.name} BLINDED BY STROBE — RETREATING!`);
    return true;
  }

  _spatialToPlayer(playerPos, playerYaw) {
    const dx = this.mesh.position.x - playerPos.x;
    const dy = this.mesh.position.y - playerPos.y;
    const dz = this.mesh.position.z - playerPos.z;
    const dist = Math.hypot(dx, dy * 1.4, dz);
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    const flatD = Math.hypot(dx, dz);
    const pan = flatD > 0.1 ? (dx * rightX + dz * rightZ) / flatD : 0;
    return { pan: Math.max(-1, Math.min(1, pan)), dist };
  }

  _setPathTo(goalId, ventPolicy = 'none', allowDayOnly = false) {
    this.spotTarget = null;
    this.manager?.director?.releaseRoomSpot(this.id);
    const p = findGraphPath(this.currentNode, goalId, ventPolicy, allowDayOnly);
    if (p.length > 1) {
      this.path = p.slice(1);
      this.targetNode = this.path[0];
    } else {
      this.path = [];
      this.targetNode = this.currentNode;
    }
  }

  _beginReturnToBedroom() {
    if (this.state === 'approaching_office') {
      this.manager?.director?.releasePendingApproach(this);
    } else if (this.state === 'at_door') {
      this.manager?.director?.onDoorAttackEnded(this, this.manager.lastNightSeconds || 0);
    }
    this.state = 'retreating_to_bedroom';
    this.patrolQueue = [];
    const vp = this.isVentNight ? 'both' : 'none';
    this._setPathTo(this.def.nightRetreatNode, vp, false);
    if (this.isDev) {
      const lbl = NAV_NODES[this.def.nightRetreatNode]?.room || this.def.nightRetreatNode;
      this.callbacks.onDevEvent?.(`${this.name} returning to ${lbl}`, 'patrol');
    }
  }

  updateDebugVisuals(showPaths, showRanges) {
    if (!this.isDev) {
      this.debugPathLine.visible = false;
      this.debugRangeRing.visible = false;
      return;
    }

    this.debugRangeRing.visible = Boolean(showRanges);
    if (showRanges) {
      this.debugRangeRing.position.set(this.mesh.position.x, this.mesh.position.y, this.mesh.position.z);
    }

    if (showPaths && this.path.length > 0) {
      const pts = [new THREE.Vector3(this.mesh.position.x, this.mesh.position.y + 0.25, this.mesh.position.z)];
      for (const nid of this.path) {
        const n = NAV_NODES[nid];
        if (n) pts.push(new THREE.Vector3(n.x, n.y + 0.25, n.z));
      }
      if (pts.length >= 2) {
        this.debugPathLine.geometry.dispose();
        this.debugPathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        this.debugPathLine.visible = true;
      } else {
        this.debugPathLine.visible = false;
      }
    } else {
      this.debugPathLine.visible = false;
    }
  }

  getDevSummary() {
    const cur = NAV_NODES[this.currentNode];
    const tgt = this.path.length > 0 ? NAV_NODES[this.path[this.path.length - 1]] : cur;
    const obsTag = this.cctvPoseBlend > 0.35 ? ' [CCTV POSE]' : (this.observedFrozen ? ' [OBSERVED]' : '');
    return {
      id: this.id,
      name: this.name,
      floor: this.mesh.position.y >= 2.2 ? '2F' : (this.isCurrentlyInVent() ? 'VENT' : '1F'),
      room: cur?.room || this.currentNode,
      state: this.state.toUpperCase() + obsTag,
      target: tgt?.room || this.targetNode || '-',
      accent: this.blankModel.accentCss,
    };
  }

  update(dt, time, ctx) {
    if (!this.mesh.visible && !this.isDev) return;
    if (this.mode === 'day') this._updateDayShift(dt, time, ctx);
    else this._updateNightShift(dt, time, ctx);
  }

  // =========================================================================
  // DAY / EVENING SHIFT COWORKER SIMULATION (Individualized Personalities & Smooth Poses!)
  // =========================================================================
  _stepDayToward(tx, ty, tz, speed, dt, time) {
    const dx = tx - this.mesh.position.x;
    const dy = ty - this.mesh.position.y;
    const dz = tz - this.mesh.position.z;
    const dist = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) > 0.04) {
      const yaw = Math.atan2(dx, dz);
      this.mesh.rotation.y += angleDiff(yaw, this.mesh.rotation.y) * Math.min(1, dt * 7);
    }
    const step = speed * dt;
    if (dist <= step) {
      this.mesh.position.set(tx, ty, tz);
      return true;
    }
    this.mesh.position.x += (dx / dist) * step;
    this.mesh.position.y += (dy / dist) * step;
    this.mesh.position.z += (dz / dist) * step;
    this.walkPhase += dt * speed * 4.2;
    this.animState = 'walk';
    animateCharacterModel(this.model, 'walk', time, this.walkPhase, false, { smoothDt: dt });
    return false;
  }

  _updateDayShift(dt, time, ctx) {
    const { playerPos, playerYaw } = ctx;

    if (this.def.hasBudgee) {
      this.chirpTimer -= dt;
      if (this.chirpTimer <= 0) {
        this.chirpTimer = 14 + Math.random() * 14;
        const sp = this._spatialToPlayer(playerPos, playerYaw);
        if (sp.dist < 14) this.audio.playBudgeeChirp(sp.pan, false);
      }
    }

    if (this.talkTimer > 0) {
      this.talkTimer -= dt;
      const isSitting = this.dayPose && this.dayPose.startsWith('sit_') || this.dayPose === 'work_mouse';
      if (!isSitting) {
        const angle = Math.atan2(playerPos.x - this.mesh.position.x, playerPos.z - this.mesh.position.z);
        this.mesh.rotation.y += angleDiff(angle, this.mesh.rotation.y) * Math.min(1, dt * 7);
        this.animState = 'talk';
        animateCharacterModel(this.model, 'talk', time, this.walkPhase, false, { smoothDt: dt });
      } else {
        this.animState = 'sit_turn';
        animateCharacterModel(this.model, 'sit_turn', time, this.walkPhase, false, { smoothDt: dt });
      }
      return;
    }

    const prof = EVENING_ACTIVITY_PROFILES[this.id];
    const baseSpd = prof?.speed || 1.44;
    const speed = this.nightNumber >= 4 ? baseSpd * 0.84 : baseSpd;
    const curAct = this.dayActivities?.[this.dayActIdx] || null;

    // 1. Step smoothly away from furniture back to node anchor before starting graph walk
    if (this.daySubState === 'leaving_spot') {
      const anchor = NAV_NODES[this.currentNode];
      if (!anchor || this._stepDayToward(anchor.x, anchor.y, anchor.z, speed, dt, time)) {
        const nextIdx = this.dayActivities.length > 0 ? (this.dayActIdx + 1) % this.dayActivities.length : 0;
        this.dayActIdx = nextIdx;
        const nextAct = this.dayActivities[nextIdx];
        if (nextAct) {
          this._setPathTo(nextAct.node, 'none', true);
          this.daySubState = this.path.length > 0 ? 'walking_graph' : 'approaching_spot';
        } else {
          this.daySubState = 'performing';
          this.activityTimer = 7.0;
        }
      }
      return;
    }

    // 2. Walk along two-storey nav graph toward target room
    if (this.daySubState === 'walking_graph' && this.targetNode && this.targetNode !== this.currentNode) {
      const dest = NAV_NODES[this.targetNode];
      if (!dest) { this.targetNode = this.currentNode; this.daySubState = 'approaching_spot'; return; }
      if (this._stepDayToward(dest.x, dest.y, dest.z, speed, dt, time)) {
        this.currentNode = this.targetNode;
        if (this.path.length > 0 && this.path[0] === this.currentNode) this.path.shift();
        if (this.path.length > 0) {
          this.targetNode = this.path[0];
        } else {
          this.targetNode = this.currentNode;
          this.daySubState = 'approaching_spot';
        }
      }
      return;
    }

    // 3. Walk cleanly onto exact furniture-aligned activity position (chair / desk edge / counter / wall)
    if (this.daySubState === 'approaching_spot' && curAct?.pos) {
      if (this._stepDayToward(curAct.pos[0], curAct.pos[1], curAct.pos[2], speed * 0.85, dt, time)) {
        this.daySubState = 'performing';
        this.dayPoseIdx = 0;
        this.dayPose = curAct.poses?.[0] || 'idle';
        this.animState = this.dayPose;
        this.activityTimer = randRange(curAct.dur[0], curAct.dur[1]);
        this.dayPoseSwitchTimer = randRange(4.0, 7.0);
      }
      return;
    }

    // 4. Perform individualized workplace pose & cycle naturally between related sub-animations!
    if (curAct) {
      const targetRotY = curAct.rotY ?? this.mesh.rotation.y;
      this.mesh.rotation.y += angleDiff(targetRotY, this.mesh.rotation.y) * Math.min(1, dt * 6.5);
      this.dayPoseSwitchTimer -= dt;
      if (this.dayPoseSwitchTimer <= 0 && curAct.poses && curAct.poses.length > 1) {
        this.dayPoseIdx = (this.dayPoseIdx + 1) % curAct.poses.length;
        this.dayPose = curAct.poses[this.dayPoseIdx];
        this.dayPoseSwitchTimer = randRange(4.2, 7.5);
      }
    }
    this.animState = this.dayPose || 'idle';
    animateCharacterModel(this.model, this.animState, time, this.walkPhase, false, { smoothDt: dt });

    this.activityTimer -= dt;
    if (this.activityTimer <= 0 && this.dayActivities?.length > 0) {
      this.daySubState = 'leaving_spot';
    }
  }

  // =========================================================================
  // CLASSIC FNAF-PACED NIGHT SHIFT & DEV TESTING AI
  // =========================================================================
  _updateNightShift(dt, time, ctx) {
    if (!this.isDev && this.state === 'jumpscare') {
      if (this.id === 'shorn') this.shornFormBlend = 1.0;
      animateCharacterModel(this.model, 'jumpscare', time, this.walkPhase, true, this._animExtra());
      return;
    }

    const { hours, difficulty, state, playerPos, playerYaw } = ctx;
    const nightSeconds = ctx.nightSeconds ?? (hours * 60);

    // -----------------------------------------------------------------------
    // 0. PLAYER OBSERVATION RULE: Enemies MUST NOT MOVE while player looks directly at them!
    // -----------------------------------------------------------------------
    const exemptFromFreeze = (this.state === 'cut_finger' || this.state === 'enraged_wait' || this.state === 'stunned');
    this.observedFrozen = !exemptFromFreeze && this.manager.isAgentObservedByPlayer(this, ctx);
    if (this.observedFrozen) {
      if (this.isDev && !this.wasObservedLastFrame) {
        this.callbacks.onDevEvent?.(`${this.name} frozen (directly observed by player)`, 'move');
      }
      this.wasObservedLastFrame = true;
      // Hold completely still in place without advancing movement or attack timers!
      return;
    }
    this.wasObservedLastFrame = false;

    // Smoothly step Shorn's bidirectional Form A (Quadruped Lamb) <-> Form B (Upright Mamu) blend!
    if (this.id === 'shorn' && !(this.cctvObserved && this.cctvPoseBlend >= 0.85)) {
      this._stepShornForm(dt, hours);
    }

    // -----------------------------------------------------------------------
    // 0b. NIGHT SHIFT CCTV POSING: When visible on the active security camera,
    //     gradually stop, orient toward the lens, hold a character-specific pose,
    //     and smoothly resume the exact saved patrol once the camera switches away!
    // -----------------------------------------------------------------------
    const cctvRes = (!exemptFromFreeze && this.mode !== 'day')
      ? this.manager.isAgentVisibleOnCCTV(this, ctx)
      : { visible: false, camPos: null };
    this.cctvObserved = Boolean(cctvRes.visible);

    if (this.cctvObserved && cctvRes.camPos) {
      this.cctvCamPos.copy(cctvRes.camPos);
      this.cctvPoseBlend = Math.min(1.0, this.cctvPoseBlend + dt * 2.4);
      if (this.isDev && !this.wasCctvObserved) {
        this.callbacks.onDevEvent?.(`${this.name} posing for active CCTV`, 'move');
      }
      this.wasCctvObserved = true;
    } else {
      this.cctvPoseBlend = Math.max(0.0, this.cctvPoseBlend - dt * 2.6);
      this.wasCctvObserved = false;
    }

    if (this.cctvPoseBlend > 0.001) {
      // Smoothly decelerate into complete stillness when spotted on active CCTV
      const decelFactor = this.cctvPoseBlend >= 0.85 ? 0.0 : Math.pow(1.0 - this.cctvPoseBlend, 2.0);
      if (this.cctvObserved && this.cctvPoseBlend < 0.94 && !this.isCurrentlyInVent()) {
        // Deliberately angle body toward the surveillance camera lens as it settles into pose
        const camYaw = Math.atan2(
          this.cctvCamPos.x - this.mesh.position.x,
          this.cctvCamPos.z - this.mesh.position.z
        );
        this.mesh.rotation.y += angleDiff(camYaw, this.mesh.rotation.y) * Math.min(1, dt * 4.8);
      }

      if (decelFactor > 0.02 && this.targetNode && this.targetNode !== this.currentNode) {
        // Gradual braking step along existing patrol path (zero teleporting, zero route loss!)
        this._moveNightStep(dt * decelFactor, time, ctx);
      } else {
        // Render calm base frame before blending into exact stationary pose (zero jitter!)
        const baseMode = this.isCurrentlyInVent() ? 'crawl' : 'idle';
        animateCharacterModel(this.model, baseMode, this.cctvPoseBlend >= 0.9 ? 0 : time, this.walkPhase, !this.isDev, this._animExtra());
      }

      blendIntoCCTVPose(this.model, this.id, this.cctvPoseBlend, this.isCurrentlyInVent());

      // While actively observed or still heavily posed (>0.25), pause patrol/attack timers without losing state!
      if (this.cctvObserved || this.cctvPoseBlend > 0.25) {
        return;
      }
    }

    // -----------------------------------------------------------------------
    // 1. IDLE INSIDE STARTING 2F BEDROOM (Respects Max-3-Active-Enemies Limit!)
    // -----------------------------------------------------------------------
    if (this.state === 'in_bedroom') {
      animateCharacterModel(this.model, 'idle', time, this.walkPhase, !this.isDev, this._animExtra());
      // On Night 1 let Shorn emerge in Form A by ~0:35 AM so players encounter the lamb on 1F CCTV
      const effActiveHour = (this.nightNumber === 1 && this.id === 'shorn')
        ? 0.55
        : (this.nightNumber >= 4 ? Math.max(0.05, this.def.activeHour * 0.55) : this.def.activeHour);
      if (!this.isDev && hours < effActiveHour) {
        // Davud can wake slightly early only if player runs the noisy Cooler for a long time
        if (!(this.aiType === 'cooler_hunter' && state.coolerOn && hours > 0.35)) {
          return;
        }
      }
      this.decisionTimer -= dt;
      if (this.decisionTimer <= 0) {
        if (this.manager.tryLeaveBedroom(this, difficulty)) {
          this._startPatrolFromBedroom(ctx);
        } else {
          // Wait quietly in bedroom until an active slot opens up
          this.decisionTimer = randRange(5.0, 10.0);
        }
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 2. VENT STROBE STUN (Normal Night Shift)
    // -----------------------------------------------------------------------
    if (this.state === 'stunned') {
      this.stunTimer -= dt;
      this.model.rig.position.x = this.isDev ? 0 : (Math.random() - 0.5) * 0.08;
      if (this.stunTimer <= 0) {
        this.model.rig.position.x = 0;
        this._beginReturnToBedroom();
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 3. DAVUD'S KITCHEN ROUTINE & SPECIAL EVENT: ENRAGED DAVUD!
    // -----------------------------------------------------------------------
    if (this.state === 'kitchen_step_counter') {
      const cx = 12.3, cy = 0.0, cz = -9.05;
      const dx = cx - this.mesh.position.x;
      const dz = cz - this.mesh.position.z;
      const d = Math.hypot(dx, dz);
      const spd = 0.95;
      if (d <= spd * dt) {
        this.mesh.position.set(cx, cy, cz);
        this.mesh.rotation.y = Math.PI; // Facing North straight at the cutting board!
        this.state = 'kitchen_cook';
        this.cookTimer = randRange(12.0, 18.0);
        this.cookElapsed = 0;
        this.cutChecked = false;
        if (this.isDev) this.callbacks.onDevEvent?.('DAVUD started preparing food in Kitchen', 'move');
      } else {
        this.mesh.rotation.y = Math.atan2(dx, dz);
        this.mesh.position.x += (dx / d) * spd * dt;
        this.mesh.position.z += (dz / d) * spd * dt;
        this.walkPhase += dt * spd * 4.0;
        animateCharacterModel(this.model, 'walk', time, this.walkPhase, !this.isDev);
      }
      return;
    }

    if (this.state === 'kitchen_cook') {
      this.mesh.rotation.y = Math.PI;
      animateCharacterModel(this.model, 'cook', time, this.walkPhase, !this.isDev);
      this.cookElapsed += dt;
      this.cookTimer -= dt;

      // Strictly gated Enraged Davud chance (NEVER on Night 1, max 1/night, global rarity, quiet-lull only!)
      if (!this.cutChecked && this.cookElapsed >= 5.5) {
        this.cutChecked = true;
        if (this.manager.canTriggerEnragedDavud(hours, nightSeconds)) {
          const chance = this.isDev ? 0.50 : this.manager.director.rollEnragedDavudChance(hours);
          if (Math.random() < chance) {
            this.triggerFingerCut(null, nightSeconds);
            return;
          }
        }
      }

      if (this.cookTimer <= 0) {
        // Finished ordinary snack prep calmly — walk back up to Bedroom 3!
        if (this.isDev) this.callbacks.onDevEvent?.('DAVUD finished cooking calmly → returning to Bedroom 3', 'patrol');
        this._beginReturnToBedroom();
      }
      return;
    }

    if (this.state === 'cut_finger') {
      animateCharacterModel(this.model, 'cut_finger', time, this.walkPhase, !this.isDev);
      this.cutAnimTimer -= dt;
      if (!this.budgeeReleased && this.cutAnimTimer <= 0.70) {
        this.budgeeReleased = true;
        this.manager.enragedBudgee.launch(this, this._forcedBudgeeRoute || null);
        this._forcedBudgeeRoute = null;
      }
      if (this.cutAnimTimer <= 0) {
        this.state = 'enraged_wait';
      }
      return;
    }

    if (this.state === 'enraged_wait') {
      animateCharacterModel(this.model, 'idle', time, this.walkPhase, !this.isDev);
      if (!this.manager.enragedBudgee.active) {
        this._beginReturnToBedroom();
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 4. COOLER HUNTER AGITATION (Davud — gentle gradual response!)
    // -----------------------------------------------------------------------
    if (this.aiType === 'cooler_hunter') {
      const rate = state.coolerOn ? 0.055 : -0.04;
      this.agitation = Math.max(0, Math.min(1, this.agitation + dt * rate));
      if (!this.isDev && this.agitation > 0.65) {
        this.chirpTimer -= dt;
        if (this.chirpTimer <= 0) {
          this.chirpTimer = 14 + Math.random() * 12;
          const sp = this._spatialToPlayer(playerPos, playerYaw);
          if (sp.dist < 18) this.audio.playBudgeeChirp(sp.pan, true);
        }
      }
    }

    // 5. Shorn's rare restrained cue when stalking nearby (never spammed!)
    if (!this.isDev && this.id === 'shorn' && this.state === 'approaching_office') {
      this.chirpTimer -= dt;
      if (this.chirpTimer <= 0) {
        this.chirpTimer = 22 + Math.random() * 16;
        const sp = this._spatialToPlayer(playerPos, playerYaw);
        if (sp.dist < 14) this.audio.playShornCue(sp.pan);
      }
    }

    // 6. Face-to-face Vent Encounter (Arkin inside 1F Vents — disabled in Dev Mode!)
    if (!this.isDev && this.isVentNight && this.isCurrentlyInVent() && state.insideVent) {
      const d = Math.hypot(this.mesh.position.x - playerPos.x, this.mesh.position.z - playerPos.z);
      if (d < 1.05) {
        this.state = 'jumpscare';
        this.callbacks.onJumpscare?.(this, 'Encountered Arkin inside the 1F maintenance ventilation duct.');
        return;
      }
    }

    // 7. Waiting patiently outside a Security Office Door or West Vent Hatch
    if (this.state === 'at_door') {
      this._updateAtDoor(dt, time, ctx);
      return;
    }

    // 8. Slow, Deliberate 3D Graph Movement (Rooms, Stairs, & Vents)
    if (this.targetNode && this.targetNode !== this.currentNode) {
      this._moveNightStep(dt, time, ctx);
      return;
    }

    // 8b. Settle naturally onto reserved Preset Room Spot (prevents overlap & awkward stacking!)
    if (this.spotTarget) {
      const sdx = this.spotTarget.x - this.mesh.position.x;
      const sdz = this.spotTarget.z - this.mesh.position.z;
      const sdist = Math.hypot(sdx, sdz);
      if (sdist > 0.08) {
        const sSpd = Math.max(0.75, this.def.moveSpeed * 0.78);
        const sStep = sSpd * dt;
        const sYaw = Math.atan2(sdx, sdz);
        this.mesh.rotation.y += angleDiff(sYaw, this.mesh.rotation.y) * Math.min(1, dt * 6);
        if (sdist <= sStep) {
          this.mesh.position.set(this.spotTarget.x, this.spotTarget.y, this.spotTarget.z);
        } else {
          this.mesh.position.x += (sdx / sdist) * sStep;
          this.mesh.position.z += (sdz / sdist) * sStep;
          this.walkPhase += this.id === 'shorn' && this.shornFormBlend < 0.5
            ? (sStep / SHORN_STRIDE_LENGTH) * Math.PI * 2
            : dt * sSpd * 3.8;
          animateCharacterModel(this.model, this.isCurrentlyInVent() ? 'crawl' : 'walk', time, this.walkPhase, !this.isDev, this._animExtra());
          return;
        }
      } else {
        this.mesh.rotation.y += angleDiff(this.spotTarget.rotY, this.mesh.rotation.y) * Math.min(1, dt * 4.5);
      }
    }

    // 9. Long Deliberate Room Pause before advancing to next waypoint
    const pose = this.isCurrentlyInVent() ? 'crawl' : 'idle';
    animateCharacterModel(this.model, pose, time, this.walkPhase, !this.isDev, this._animExtra());
    this.decisionTimer -= dt;
    if (this.decisionTimer <= 0) {
      this._chooseNextPatrolStep(ctx);
    }
  }

  /**
   * Activates the ENRAGED DAVUD finger-cut animation, loud scream, warning banner, and budgee release!
   */
  triggerFingerCut(forceRoute = null, nightSeconds = null) {
    this.state = 'cut_finger';
    this.cutAnimTimer = 1.05;
    this.budgeeReleased = false;
    this._forcedBudgeeRoute = forceRoute;
    this.spotTarget = null;
    this.manager?.director?.releaseRoomSpot(this.id);
    this.path = [];
    this.targetNode = this.currentNode;
    this.manager.markEnragedTriggered(nightSeconds ?? this.manager.lastNightSeconds ?? 0);

    if (this.isDev) {
      this.callbacks.onDevEvent?.("ENRAGED DAVUD triggered! Releasing Davud's Budgee (3s rush test)", 'door');
    } else {
      this.audio.playDavudScream();
      this.callbacks.onEnragedDavudStart?.();
    }
  }

  _startPatrolFromBedroom(ctx) {
    const hours = ctx?.hours || 0;
    const director = this.manager?.director;
    const isN1 = !this.isDev && this.nightNumber === 1;

    // Davud periodically chooses his dedicated Kitchen food-preparation routine!
    // (On Night 1 keep Davud upstairs during early hours unless past 3 AM; even in kitchen, Enraged Davud is strictly disabled on N1!)
    if (this.id === 'davud' && (!isN1 || hours >= 3.0) && Math.random() < 0.50) {
      this.state = 'kitchen_walk';
      this._setPathTo('KITCHEN', 'none', false);
      if (this.isDev) this.callbacks.onDevEvent?.('DAVUD left Bedroom 3 → Kitchen Routine', 'target');
      return;
    }

    // Select night-appropriate patrol stops:
    let stops = this.def.patrolStops || ['MAIN_CENTER'];
    if (isN1) {
      if (this.id === 'shorn') {
        // Night 1 Shorn: strictly 1F Form A (Lamb) patrols so player glimpses the lamb downstairs!
        stops = ['ENTRANCE', 'MAIN_CENTER', 'MAIN_SW', 'STORAGE', 'BACK_ROOM'];
      } else if (director?.isNight1UpstairsWindow(hours)) {
        // Night 1 hours 0–3: keep friends primarily on 2F so downstairs & exterior stay calm!
        stops = ['HALL2_W', 'HALL2_CENTER', 'HALL2_E', 'LIVING_ROOM'];
      }
    } else if (!this.isDev && this.nightNumber === 2 && this.id === 'shorn') {
      // Night 2 Shorn: prominently visible on 2F in upright Form B (plus occasional 1F Entrance pass)
      stops = ['HALL2_W', 'HALL2_CENTER', 'HALL2_E', 'LIVING_ROOM', 'ENTRANCE'];
    }

    const count = 2 + (Math.random() < 0.45 ? 1 : 0);
    const chosen = [];
    for (let i = 0; i < count; i++) {
      const pick = stops[Math.floor(Math.random() * stops.length)];
      if (pick && chosen[chosen.length - 1] !== pick) chosen.push(pick);
    }
    this.patrolQueue = chosen;
    this.state = 'patrolling';
    this._advancePatrolQueue(ctx);
  }

  _advancePatrolQueue(ctx) {
    const vp = this.isVentNight ? 'both' : 'none';
    if (this.patrolQueue.length > 0) {
      const nextGoal = this.patrolQueue.shift();
      this._setPathTo(nextGoal, vp, false);
      if (this.isDev && this.path.length > 0) {
        const lbl = NAV_NODES[nextGoal]?.room || nextGoal;
        this.callbacks.onDevEvent?.(`${this.name} patrolling → ${lbl}`, 'target');
      }
      return;
    }

    // Patrol stops finished: ask the NightDirector whether a genuine Security Office door attack is permitted!
    const { difficulty, state, hours } = ctx;
    const nightSeconds = ctx.nightSeconds ?? (hours * 60);
    let chance = (this.def.officeChance || 0.45) * (0.72 + difficulty.hourIndex * 0.10);
    if (this.aiType === 'cooler_hunter' && state.coolerOn) chance = Math.min(0.85, chance + 0.30);

    if (Math.random() < chance && this.manager.tryReserveOfficeApproach(this, hours, nightSeconds)) {
      this._dispatchToSecurityDoor();
    } else {
      this._beginReturnToBedroom();
    }
  }

  _dispatchToSecurityDoor() {
    const vp = this.isVentNight ? 'both' : 'none';
    this.state = 'approaching_office';
    this.patrolQueue = [];
    const doorNode = this.isVentNight
      ? 'VENT_ENTRY'
      : (this.preferredSide === 'north' ? 'OFFICE_N_DOOR' : 'SW_VEST');
    this._setPathTo(doorNode, vp, false);
    if (this.isDev) {
      const lbl = NAV_NODES[doorNode]?.room || doorNode;
      this.callbacks.onDevEvent?.(`${this.name} approaching Security Room (${lbl})`, 'approach');
    }
  }

  _chooseNextPatrolStep(ctx) {
    if (this.state === 'retreating_to_bedroom') {
      if (this.currentNode === this.def.nightRetreatNode) {
        this._enterBedroomIdle(ctx);
      } else {
        this._setPathTo(this.def.nightRetreatNode, this.isVentNight ? 'both' : 'none', false);
      }
      return;
    }
    if (this.state === 'kitchen_walk') {
      if (this.currentNode === 'KITCHEN') {
        this.state = 'kitchen_step_counter';
      } else {
        this._setPathTo('KITCHEN', 'none', false);
      }
      return;
    }
    if (this.state === 'approaching_office') {
      const doorNode = this.isVentNight
        ? 'VENT_ENTRY'
        : (this.preferredSide === 'north' ? 'OFFICE_N_DOOR' : 'SW_VEST');
      if (this.currentNode === doorNode) {
        this._onReachNightGoal(ctx);
      } else {
        this._setPathTo(doorNode, this.isVentNight ? 'both' : 'none', false);
      }
      return;
    }
    this._advancePatrolQueue(ctx);
  }

  _enterBedroomIdle(ctx) {
    this.state = 'in_bedroom';
    this.spotTarget = null;
    this.manager?.director?.releaseRoomSpot(this.id);
    this.path = [];
    this.targetNode = this.currentNode;
    const [bMin, bMax] = this.def.bedroomIdle || [20, 40];
    const idleMult = ctx.difficulty?.bedroomIdleMult ?? 1.0;
    const mult = this.isDev ? 0.25 : Math.max(0.50, (1.10 - (ctx.difficulty?.hourIndex || 0) * 0.08) * idleMult);
    this.decisionTimer = randRange(bMin, bMax) * mult;
    if (this.isDev) {
      const lbl = NAV_NODES[this.currentNode]?.room || this.currentNode;
      this.callbacks.onDevEvent?.(`${this.name} resting in ${lbl}`, 'move');
    }
  }

  _moveNightStep(dt, time, ctx) {
    const dest = NAV_NODES[this.targetNode];
    if (!dest) { this.targetNode = this.currentNode; return; }
    const { difficulty, playerPos, playerYaw } = ctx;

    // Deliberate, slow classic FNAF walking speed scaled gently by nightly rule!
    const nightSpd = difficulty.patrolSpeedMult ?? 1.0;
    let speed = this.def.moveSpeed * nightSpd * (0.85 + (difficulty.aggressionMult - 0.62) * 0.35);
    if (this.isCurrentlyInVent()) speed *= 0.86;
    if (this.state === 'retreating_to_bedroom') speed *= 1.24;
    if (this.state === 'approaching_office') {
      // Determined final office approach scales cleanly on Nights 4–5 so tight late-night budgets never lag
      speed *= (this.nightNumber >= 5 ? 1.65 : (this.nightNumber === 4 ? 1.45 : 1.22));
    }

    const dx = dest.x - this.mesh.position.x;
    const dy = dest.y - this.mesh.position.y;
    const dz = dest.z - this.mesh.position.z;
    const dist = Math.hypot(dx, dy, dz);

    if (Math.hypot(dx, dz) > 0.05) {
      const yaw = Math.atan2(dx, dz);
      this.mesh.rotation.y += angleDiff(yaw, this.mesh.rotation.y) * Math.min(1, dt * 6);
    }

    const step = speed * dt;
    if (dist <= step) {
      const prevCam = NAV_NODES[this.currentNode]?.camId;
      this.mesh.position.set(dest.x, dest.y, dest.z);
      this.currentNode = this.targetNode;
      const newCam = dest.camId;

      if (this.isDev) {
        const roomLabel = dest.room || this.currentNode;
        if (roomLabel !== this.lastAnnouncedRoom) {
          this.lastAnnouncedRoom = roomLabel;
          if (this.currentNode === 'W_CORR_E' || this.currentNode === 'SW_VEST' || this.currentNode === 'VENT_WEST') {
            this.callbacks.onDevEvent?.(`${this.name} approaching Security Room (${roomLabel})`, 'approach');
          } else {
            this.callbacks.onDevEvent?.(`${this.name} entered ${roomLabel}`, 'move');
          }
        }
      } else if (prevCam !== newCam) {
        if (prevCam) this.callbacks.onCameraInterference?.(prevCam, 0.55);
        if (newCam)  this.callbacks.onCameraInterference?.(newCam, 0.55);
      }

      if (this.path.length > 0 && this.path[0] === this.currentNode) this.path.shift();
      if (this.path.length > 0) {
        // Brief authentic FNAF hesitation when passing through major rooms (not on stairs)
        const isStair = this.currentNode.startsWith('STAIR');
        if (!isStair && this.state === 'patrolling' && Math.random() < 0.35) {
          this.targetNode = this.currentNode;
          const [pMin, pMax] = this.def.roomPause || [7, 13];
          const pauseMult = difficulty.roomPauseMult ?? 1.0;
          this.decisionTimer = (this.isDev ? 2.0 : randRange(pMin * 0.6, pMax * 0.8) * pauseMult);
          this.spotTarget = this.manager?.director?.reserveRoomSpot(this.id, this.currentNode) || null;
          // Keep remaining path queued for after the pause
          this.patrolQueue.unshift(this.path[this.path.length - 1]);
          this.path = [];
        } else {
          this.targetNode = this.path[0];
        }
      } else {
        this.targetNode = this.currentNode;
        this._onReachNightGoal(ctx);
      }
    } else {
      this.mesh.position.x += (dx / dist) * step;
      this.mesh.position.y += (dy / dist) * step;
      this.mesh.position.z += (dz / dist) * step;
      if (this.id === 'shorn') {
        if (this.shornFormBlend < 0.5) {
          // Exact ground-locked quadruped lamb stride advance (ZERO foot sliding on 1F floors!)
          this.walkPhase += (step / SHORN_STRIDE_LENGTH) * Math.PI * 2;
        } else {
          // Heavy looming bipedal stride in Upright Reference 4 form!
          this.walkPhase += dt * speed * 3.2;
        }
      } else {
        this.walkPhase += dt * speed * 4.0;
      }
      animateCharacterModel(this.model, this.isCurrentlyInVent() ? 'crawl' : 'walk', time, this.walkPhase, !this.isDev, this._animExtra());

      // Subtle, restrained distant footsteps (100% silent in Dev Mode!)
      if (!this.isDev) {
        this.stepAccum += step;
        if (this.stepAccum >= (this.isCurrentlyInVent() ? 0.95 : 1.35)) {
          this.stepAccum = 0;
          const sp = this._spatialToPlayer(playerPos, playerYaw);
          if (this.isCurrentlyInVent()) this.audio.playVentCrawl(sp.pan, sp.dist, false);
          else if (this.aiType !== 'silent_flanker' && sp.dist < 17) {
            this.audio.playFootstep(sp.pan, sp.dist, this.id === 'bailey' || this.id === 'shorn');
          }
        }
      }
    }
  }

  _onReachNightGoal(ctx) {
    const node = NAV_NODES[this.currentNode];

    if (this.state === 'retreating_to_bedroom') {
      this._enterBedroomIdle(ctx);
      return;
    }

    if (this.state === 'kitchen_walk' && this.currentNode === 'KITCHEN') {
      this.state = 'kitchen_step_counter';
      return;
    }

    if (this.state === 'approaching_office' && node && node.attackSide) {
      if (!this.isDev && node.attackSide === 'vent' && ctx.state.insideVent) {
        this.decisionTimer = 0.8;
        return;
      }
      const nightSeconds = ctx.nightSeconds ?? ((ctx.hours || 0) * 60);
      this.state = 'at_door';
      this.bangingSide = node.attackSide;
      this.hasBanged = false;
      this.blockTimer = 0;
      this.doorTimer = (this.def.doorPatience || 9.2) * ctx.difficulty.patienceMult;

      // STRICT BUDGET CONSUMPTION: Confirm genuine door attack initiated!
      this.manager?.director?.confirmDoorAttackStarted(this, nightSeconds, ctx.hours || 0);

      if (node.attackSide === 'north') this.mesh.rotation.y = 0;
      else if (node.attackSide === 'east') this.mesh.rotation.y = -Math.PI / 2;
      else if (node.attackSide === 'vent') this.mesh.rotation.y = Math.PI / 2;

      if (this.isDev) {
        const doors = ctx.state.doors;
        const blocked =
          (node.attackSide === 'north' && doors.northClosed) ||
          (node.attackSide === 'east'  && doors.eastClosed)  ||
          (node.attackSide === 'vent'  && doors.ventClosed);
        this.callbacks.onDevEvent?.(
          `${this.name} testing ${node.attackSide.toUpperCase()} door (${blocked ? 'SEALED' : 'OPEN'})`,
          'door'
        );
      } else {
        const sp = this._spatialToPlayer(ctx.playerPos, ctx.playerYaw);
        if (node.attackSide === 'vent') this.audio.playVentCrawl(sp.pan, 2.8, false);
        else if (this.id === 'shorn') this.audio.playShornCue(sp.pan);
        else if (this.aiType !== 'silent_flanker') this.audio.playFootstep(sp.pan, 2.8, true);
      }
      return;
    }

    // Reached a normal patrol room — reserve an unoccupied preset room spot & linger quietly!
    this.spotTarget = this.manager?.director?.reserveRoomSpot(this.id, this.currentNode) || null;
    const [pMin, pMax] = this.def.roomPause || [7, 14];
    const pauseMult = ctx.difficulty?.roomPauseMult ?? 1.0;
    this.decisionTimer = this.isDev ? randRange(2.0, 3.5) : randRange(pMin, pMax) * pauseMult;
  }

  _updateAtDoor(dt, time, ctx) {
    const { state, playerPos, playerYaw } = ctx;
    const side = this.bangingSide;
    const blocked =
      (side === 'north' && state.doors.northClosed) ||
      (side === 'east'  && state.doors.eastClosed)  ||
      (side === 'vent'  && state.doors.ventClosed);

    animateCharacterModel(this.model, this.isCurrentlyInVent() ? 'crawl' : 'idle', time, this.walkPhase, !this.isDev, this._animExtra());

    // DEVELOPER MODE SAFE DOOR TEST
    if (this.isDev) {
      this.blockTimer += dt;
      if (this.blockTimer >= 3.2) {
        if (this.id === 'shorn' || this.id === 'bailey') {
          this.preferredSide = this.preferredSide === 'north' ? 'east' : 'north';
        }
        this.callbacks.onDevEvent?.(`${this.name} finished ${side.toUpperCase()} door check`, 'patrol');
        this._beginReturnToBedroom();
      }
      return;
    }

    if (blocked) {
      if (!this.hasBanged) {
        this.hasBanged = true;
        const sp = this._spatialToPlayer(playerPos, playerYaw);
        this.audio.playDoorBang(sp.pan, side === 'vent');
        this.callbacks.onDoorBang?.(side, this.name);
      }
      this.blockTimer += dt;
      if (this.blockTimer >= (this.def.blockWait || 3.4)) {
        if (this.aiType === 'cooler_hunter' && !state.coolerOn) this.agitation *= 0.35;
        if (this.id === 'shorn' || this.id === 'bailey') {
          this.preferredSide = this.preferredSide === 'north' ? 'east' : 'north';
        }
        this._beginReturnToBedroom();
      }
    } else {
      const rate = (side !== 'vent' && state.insideVent) ? 0.35 : 1.0;
      this.doorTimer -= dt * rate;
      if (this.doorTimer <= 0) {
        this.manager?.director?.onDoorAttackEnded(this, ctx.nightSeconds ?? ((ctx.hours || 0) * 60));
        this.state = 'jumpscare';
        const where =
          side === 'north' ? 'Entered through the open North Security Door.' :
          side === 'east'  ? 'Entered through the open East Security Door.' :
                             'Crawled through the unsealed West Vent Hatch.';
        this.callbacks.onJumpscare?.(this, where);
      }
    }
  }
}

// =============================================================================
// FOUR AMBIENT DAY-SHIFT-ONLY OFFICE WORKERS (Unchanged & strictly Day-Only!)
// =============================================================================
class AmbientWorkerAgent {
  constructor(def, idx, scene, callbacks) {
    this.def = def;
    this.idx = idx;
    this.id = def.id;
    this.name = def.name;
    this.nightOnly = false;
    this.isAmbientWorker = true;
    this.callbacks = callbacks;

    this.model = createAmbientWorkerModel(def);
    this.mesh = this.model.root;
    this.mesh.visible = false;
    scene.add(this.mesh);

    const offsets = [
      { x: -0.42, z: -0.35 },
      { x:  0.42, z: -0.30 },
      { x: -0.35, z:  0.40 },
      { x:  0.38, z:  0.36 },
    ];
    this.idleOffset = offsets[idx % offsets.length];
    this.dialogueIndex = 0;
    this.nightNumber = 1;
    this.active = false;
    this.resetForMode('night', 1);
  }

  resetForMode(mode, nightNumber = 1) {
    this.nightNumber = Math.max(1, Math.min(5, Number(nightNumber) || 1));
    this.dialogueIndex = 0;
    if (mode !== 'day') {
      this.active = false;
      this.mesh.visible = false;
      this.state = 'absent';
      return;
    }

    this.active = true;
    this.mesh.visible = true;
    this.path = [];
    const prof = EVENING_ACTIVITY_PROFILES[this.id];
    this.activities = prof?.activities || [];
    this.actIdx = 0;
    this.poseIdx = 0;
    const firstAct = this.activities[0];
    this.currentNode = firstAct?.node || this.def.startNode;
    this.targetNode = this.currentNode;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.talkTimer = 0;
    this.poseSwitchTimer = 4.5 + Math.random() * 4.0;
    this.idlePose = firstAct?.poses?.[0] || 'sit_work';
    this.animState = this.idlePose;

    if (firstAct?.pos) {
      this.state = firstAct.isDesk ? 'seated_desk' : 'performing';
      this.mesh.position.set(firstAct.pos[0], firstAct.pos[1], firstAct.pos[2]);
      this.mesh.rotation.set(0, firstAct.rotY || 0, 0);
      this.activityTimer = (this.def.startDelay || 3.0) + randRange(firstAct.dur[0] * 0.5, firstAct.dur[1] * 0.8);
    } else if (this.def.deskSeat) {
      this.state = 'seated_desk';
      this.mesh.position.set(this.def.deskSeat.x, this.def.deskSeat.y, this.def.deskSeat.z);
      this.mesh.rotation.set(0, this.def.deskSeat.rotY, 0);
      this.activityTimer = (this.def.startDelay || 3.0) + 5.0 + Math.random() * 5.0;
    } else {
      const n = NAV_NODES[this.currentNode];
      if (n) this.mesh.position.set(n.x, n.y, n.z);
      this.state = 'performing';
      this.activityTimer = 4.0 + Math.random() * 5.0;
    }
  }

  getNextDialogue() {
    if (this.nightNumber >= 4 && this.dialogueIndex % 2 === 0) {
      const denial = AMBIENT_VINCENT_DENIAL[this.idx % AMBIENT_VINCENT_DENIAL.length];
      this.dialogueIndex++;
      this.talkTimer = 5.0;
      return denial;
    }
    if (!this.def.dialogues || this.def.dialogues.length === 0) return null;
    const line = this.def.dialogues[this.dialogueIndex % this.def.dialogues.length];
    this.dialogueIndex++;
    this.talkTimer = 5.0;
    return line;
  }

  update(dt, time, ctx) {
    if (!this.active || !this.mesh.visible) return;
    const { playerPos } = ctx;
    const curAct = this.activities?.[this.actIdx] || null;

    if (this.talkTimer > 0) {
      this.talkTimer -= dt;
      const seated = this.state === 'seated_desk';
      if (!seated) {
        const ang = Math.atan2(playerPos.x - this.mesh.position.x, playerPos.z - this.mesh.position.z);
        this.mesh.rotation.y += angleDiff(ang, this.mesh.rotation.y) * Math.min(1, dt * 7);
        this.animState = 'talk';
        animateCharacterModel(this.model, 'talk', time, this.walkPhase, false, { smoothDt: dt });
      } else {
        this.animState = 'sit_turn';
        animateCharacterModel(this.model, 'sit_turn', time, this.walkPhase, false, { smoothDt: dt });
      }
      return;
    }

    if (this.state === 'leaving_spot') {
      const anchor = NAV_NODES[this.currentNode];
      if (!anchor || this._stepTowardPoint(anchor.x, anchor.y, anchor.z, dt, time)) {
        this._advanceRoutine();
      }
      return;
    }

    if (this.state === 'approaching_spot') {
      if (!curAct?.pos) {
        this.state = 'performing';
        return;
      }
      if (this._stepTowardPoint(curAct.pos[0], curAct.pos[1], curAct.pos[2], dt, time)) {
        this.mesh.position.set(curAct.pos[0], curAct.pos[1], curAct.pos[2]);
        this.state = curAct.isDesk ? 'seated_desk' : 'performing';
        this.poseIdx = 0;
        this.idlePose = curAct.poses?.[0] || 'idle';
        this.animState = this.idlePose;
        this.activityTimer = randRange(curAct.dur[0], curAct.dur[1]);
        this.poseSwitchTimer = randRange(4.0, 6.8);
      }
      return;
    }

    if (this.state === 'walking' && this.targetNode && this.targetNode !== this.currentNode) {
      const dest = NAV_NODES[this.targetNode];
      if (!dest) { this.state = 'approaching_spot'; return; }
      if (this._stepTowardPoint(dest.x, dest.y, dest.z, dt, time)) {
        this.currentNode = this.targetNode;
        if (this.path.length > 0 && this.path[0] === this.currentNode) this.path.shift();
        if (this.path.length > 0) {
          this.targetNode = this.path[0];
        } else {
          this.targetNode = this.currentNode;
          this.state = 'approaching_spot';
        }
      }
      return;
    }

    // Performing seated desk or furniture-aligned workplace animation (cycling naturally!)
    if (curAct) {
      const tgtRot = curAct.rotY ?? this.mesh.rotation.y;
      this.mesh.rotation.y += angleDiff(tgtRot, this.mesh.rotation.y) * Math.min(1, dt * 6.5);
      this.poseSwitchTimer -= dt;
      if (this.poseSwitchTimer <= 0 && curAct.poses && curAct.poses.length > 1) {
        this.poseIdx = (this.poseIdx + 1) % curAct.poses.length;
        this.idlePose = curAct.poses[this.poseIdx];
        this.poseSwitchTimer = randRange(4.2, 7.2);
      }
    }
    this.animState = this.idlePose || 'idle';
    animateCharacterModel(this.model, this.animState, time, this.walkPhase, false, { smoothDt: dt });
    this.activityTimer -= dt;
    if (this.activityTimer <= 0 && this.activities?.length > 0) {
      this.state = 'leaving_spot';
    }
  }

  _stepTowardPoint(tx, ty, tz, dt, time) {
    const dx = tx - this.mesh.position.x;
    const dy = ty - this.mesh.position.y;
    const dz = tz - this.mesh.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const speed = this.def.speed || 1.3;

    if (Math.hypot(dx, dz) > 0.04) {
      const yaw = Math.atan2(dx, dz);
      this.mesh.rotation.y += angleDiff(yaw, this.mesh.rotation.y) * Math.min(1, dt * 7);
    }

    const step = speed * dt;
    if (dist <= step) {
      this.mesh.position.set(tx, ty, tz);
      return true;
    }
    this.mesh.position.x += (dx / dist) * step;
    this.mesh.position.y += (dy / dist) * step;
    this.mesh.position.z += (dz / dist) * step;
    this.walkPhase += dt * speed * 4.2;
    this.animState = 'walk';
    animateCharacterModel(this.model, 'walk', time, this.walkPhase, false, { smoothDt: dt });
    return false;
  }

  _advanceRoutine() {
    if (!this.activities || this.activities.length === 0) return;
    this.actIdx = (this.actIdx + 1) % this.activities.length;
    const nextAct = this.activities[this.actIdx];
    const p = findGraphPath(this.currentNode, nextAct.node, 'none', true);
    if (p.length > 1) {
      this.path = p.slice(1);
      this.targetNode = this.path[0];
      this.state = 'walking';
    } else {
      this.state = 'approaching_spot';
    }
  }
}

// =============================================================================
// CHARACTER MANAGER (Coordinates Max-3-Active Cap, Observation Raycasting,
//                    Enraged Davud Event, Vincent Liew Easter Egg, & Dev Tools)
// =============================================================================
export class CharacterManager {
  constructor(scene, audio, callbacks) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;

    this.devMode = false;
    this.mode = 'night';
    this.nightNumber = 1;
    this.lastNightSeconds = 0;
    this.frozen = false;
    this.aiVisible = true;
    this.showPaths = false;
    this.showRanges = false;

    // Central Nightly AI Director (Strict Attack Budgets, Shorn Escalation, Enraged Rarity, Preset Spots)
    this.director = new NightDirector();

    // Classic FNAF pacing coordinators
    this.globalReleaseCooldown = 0;
    this.globalOfficeCooldown = 0;
    this.enragedCooldown = 0;

    // Reusable 3D Raycaster & scratch vectors for Player Observation & Active CCTV Visibility checks
    this.losRaycaster = new THREE.Raycaster();
    this._losTarget = new THREE.Vector3();
    this._losDir = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._cctvProj = new THREE.Vector3();

    this.agents = CHARACTER_CAST.map((def, idx) => new CharacterAgent(def, idx, scene, audio, callbacks, this));
    this.ambientWorkers = AMBIENT_WORKERS.map((def, idx) => new AmbientWorkerAgent(def, idx, scene, callbacks));
    this.vincent = new VincentEasterEgg(scene, audio, callbacks);
    this.enragedBudgee = new EnragedBudgee(scene, audio, callbacks, this);
  }

  getDirectorSnapshot() {
    return this.director.getStateSnapshot();
  }

  getEffectiveDifficulty(hours) {
    return this.director.getEffectiveDifficulty(hours);
  }

  resetForMode(mode, { nightNumber = 1, enragedLastNight = 0 } = {}) {
    this.mode = mode;
    this.devMode = (mode === 'dev');
    this.nightNumber = Math.max(1, Math.min(5, Number(nightNumber) || 1));
    this.lastNightSeconds = 0;
    this.frozen = false;
    this.aiVisible = true;
    this.showPaths = false;
    this.showRanges = false;
    this.globalReleaseCooldown = this.nightNumber === 1 ? 6.0 : 4.0;
    this.globalOfficeCooldown = 14.0;
    this.enragedCooldown = 0;

    this.director.startNight(this.nightNumber, {
      isDev: this.devMode,
      enragedLastNight: Number(enragedLastNight) || 0,
    });

    for (const a of this.agents) a.resetForMode(mode, true, this.nightNumber);
    for (const w of this.ambientWorkers) w.resetForMode(mode, this.nightNumber);
    this.vincent.resetForMode(mode, this.nightNumber);
    this.enragedBudgee.reset(mode);
  }

  /**
   * Positions the 5 Evening Shift team members casually around the 1F Main Hall workspace
   * wearing their Christmas hats so they greet the player upon entering from the parking lot (~7:00 PM).
   */
  gatherTeamForOpeningGreeting() {
    const spots = {
      bailey: { x: -1.1, z: -2.1, node: 'MAIN_CENTER', rotY: 0.25 },
      rohan:  { x:  1.4, z: -2.4, node: 'MAIN_CENTER', rotY: -0.35 },
      davud:  { x: -2.5, z: -3.2, node: 'MAIN_SW',     rotY: 0.52 },
      arkin:  { x:  2.7, z: -3.3, node: 'MAIN_SE',     rotY: -0.58 },
      sanjay: { x:  0.1, z: -3.6, node: 'MAIN_CENTER', rotY: 0.05 },
    };
    for (const a of this.agents) {
      if (a.nightOnly || !spots[a.id]) continue;
      const sp = spots[a.id];
      a.currentNode = sp.node;
      a.targetNode = sp.node;
      a.path = [];
      a.state = 'day_activity';
      a.dayPose = 'talk';
      a.activityTimer = 38.0; // Stay gathered during the 2:25-3:00 Deepwoken intro, then resume normal rounds!
      a.mesh.position.set(sp.x, 0.0, sp.z);
      a.mesh.rotation.set(0, sp.rotY, 0);
      setChristmasHatVisible(a.realModel, true);
    }
  }

  /**
   * Drives the natural Christmas hat-removal animation across all Evening Shift cast members
   * right before Night Shift begins, leaving zero hats attached during Night Shift.
   */
  updateHatRemovalTransition(progress, time, playerPos) {
    for (const a of this.agents) {
      if (a.nightOnly || !a.mesh.visible) continue;
      if (playerPos) {
        const ang = Math.atan2(playerPos.x - a.mesh.position.x, playerPos.z - a.mesh.position.z);
        a.mesh.rotation.y += angleDiff(ang, a.mesh.rotation.y) * 0.15;
      }
      animateCharacterModel(a.realModel, 'hat_remove', time, 0, false, { progress });
    }
  }

  /**
   * Hard guarantee that zero Christmas hats remain attached to any character model.
   */
  removeAllChristmasHats() {
    for (const a of this.agents) {
      setChristmasHatVisible(a.realModel, false);
    }
  }

  getActiveOutsideCount() {
    let c = 0;
    for (const a of this.agents) {
      if (a.isActiveOutsideBedroom()) c++;
    }
    return c;
  }

  tryLeaveBedroom(agent, difficulty) {
    const cap = Math.min(3, difficulty?.maxActiveEnemies ?? 3);
    if (this.getActiveOutsideCount() >= cap) return false;
    if (this.globalReleaseCooldown > 0) return false;
    this.globalReleaseCooldown = this.devMode ? 3.0 : randRange(10.0, 18.0);
    return true;
  }

  tryReserveOfficeApproach(agent, hours = 0, nightSeconds = 0) {
    if (!agent) return false;
    if (this.enragedBudgee.active) return false;
    const anyoneAtDoor = this.agents.some(a => a !== agent && (a.state === 'at_door' || a.state === 'approaching_office'));
    if (anyoneAtDoor) return false;
    return this.director.tryReserveOfficeApproach(agent, hours, nightSeconds, {
      enragedActive: this.enragedBudgee.active,
    });
  }

  isAnyOfficeCrisisActive() {
    if (this.enragedBudgee.active) return true;
    return this.agents.some(a => a.state === 'at_door' || a.state === 'approaching_office' || a.state === 'cut_finger' || a.state === 'jumpscare');
  }

  canTriggerEnragedDavud(hours = 0, nightSeconds = 0) {
    if (this.enragedBudgee.active) return false;
    return this.director.canTriggerEnragedDavud(hours, nightSeconds, {
      anyCrisis: this.isAnyOfficeCrisisActive(),
      isDev: this.devMode,
    });
  }

  markEnragedTriggered(nightSeconds = 0) {
    this.enragedCooldown = this.devMode ? 12.0 : 120.0;
    const persisted = this.director.markEnragedTriggered(nightSeconds);
    if (!this.devMode) {
      this.callbacks.onEnragedPersisted?.(persisted);
    }
    return persisted;
  }

  markEnragedEnded() {
    this.director.markEnragedEnded(this.lastNightSeconds || 0);
  }

  /**
   * Deterministic NightDirector attack dispatcher so Nights 2–5 stay reliably within their
   * exact target door-attack budget while respecting Shorn's nightly rules & player observation!
   */
  _tryScheduledAttackDispatch(hours, nightSeconds) {
    if (!this.director.shouldDispatchScheduledAttack(hours, nightSeconds, {
      enragedActive: this.enragedBudgee.active,
    })) {
      return;
    }

    const activeOutside = this.getActiveOutsideCount();
    const maxCap = this.director.getMaxActiveOutside(hours);

    const candidates = this.agents.filter((a) => {
      if (!a.mesh.visible) return false;
      if (a.observedFrozen || a.cctvObserved) return false;
      if (a.state === 'at_door' || a.state === 'approaching_office' || a.state === 'jumpscare' ||
          a.state === 'stunned' || a.state === 'cut_finger' || a.state === 'enraged_wait') {
        return false;
      }
      // STRICT GLOBAL CAP: Never wake a 4th enemy out of its bedroom if cap (<=3) are already roaming!
      if (activeOutside >= maxCap && !a.isActiveOutsideBedroom()) return false;
      if (a.id === 'shorn' && !this.director.canShornAttack()) return false;
      return true;
    });
    if (candidates.length === 0) return;

    // Prioritize Shorn during Night 3–5 escalation windows if he still has remaining nightly approaches!
    let chosen = null;
    const shorn = candidates.find(a => a.id === 'shorn');
    const shornWanted = shorn && (
      (this.nightNumber === 5 && hours >= 3.0) ||
      (this.nightNumber === 4 && hours >= 2.6 && Math.random() < 0.55) ||
      (this.nightNumber === 3 && hours >= 2.8 && Math.random() < 0.45)
    );
    if (shornWanted) {
      chosen = shorn;
    } else {
      // Strongly prefer characters already on 1F (closest to Security Office), then any roaming outside bedroom!
      const onFloor1 = candidates.filter(a => a.isActiveOutsideBedroom() && a.mesh.position.y < 1.5);
      const roaming = candidates.filter(a => a.isActiveOutsideBedroom());
      const pool = onFloor1.length > 0 ? onFloor1 : (roaming.length > 0 ? roaming : candidates);
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }

    if (chosen && this.tryReserveOfficeApproach(chosen, hours, nightSeconds)) {
      chosen._dispatchToSecurityDoor();
    }
  }

  /**
   * Manually triggers Davud's Kitchen Finger-Cut + Enraged Budgee event (useful for Dev Lab testing!).
   */
  triggerEnragedDavudNow(forceRoute = null) {
    const davud = this.agents.find(a => a.id === 'davud');
    if (!davud) return false;
    davud.currentNode = 'KITCHEN';
    davud.targetNode = 'KITCHEN';
    davud.mesh.position.set(12.3, 0.0, -9.05);
    davud.mesh.rotation.y = Math.PI;
    davud.triggerFingerCut(forceRoute);
    return true;
  }

  /**
   * PLAYER OBSERVATION FREEZE RULE:
   * Returns true if the player's direct first-person camera is looking right at `agent`
   * within clear, unoccluded line-of-sight (no walls or closed doors in between).
   */
  isAgentObservedByPlayer(agent, ctx) {
    if (!ctx || ctx.camerasOpen || !ctx.playerCam || !ctx.world) return false;
    if (!agent.mesh.visible) return false;

    const cam = ctx.playerCam;
    const camPos = cam.position;
    this._losTarget.set(
      agent.mesh.position.x,
      agent.mesh.position.y + (agent.isCurrentlyInVent() ? 0.65 : 1.25),
      agent.mesh.position.z
    );
    this._losDir.subVectors(this._losTarget, camPos);
    const dist = this._losDir.length();
    if (dist < 0.25 || dist > 16.5) return false;

    // During genuine pitch-black Night Shift, an unlit enemy down a dark corridor isn't actually visible!
    if (!this.devMode && this.mode === 'night' && dist > 2.8) {
      const st = ctx.state || {};
      const litByNorth = Boolean(st.doors?.northLight && agent.mesh.position.x < -7.5 && agent.mesh.position.z < -2.2);
      const litByEast  = Boolean(st.doors?.eastLight  && agent.mesh.position.x > -7.8 && agent.mesh.position.x < -3.0 && agent.mesh.position.z > -2.0 && agent.mesh.position.z < 4.0);
      const litByFlash = Boolean(st.insideVent || st.playerOutside);
      if (!litByNorth && !litByEast && !litByFlash) return false;
    }

    this._losDir.divideScalar(dist);

    // Check first-person FOV alignment (~54° half-angle)
    this._camFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    if (this._camFwd.dot(this._losDir) < 0.58) return false;

    // Raycast against opaque room walls & closed doors so enemies behind walls NEVER freeze!
    const occluders = ctx.world.getActiveOccluders(ctx.state?.doors);
    this.losRaycaster.set(camPos, this._losDir);
    this.losRaycaster.near = 0.05;
    this.losRaycaster.far = dist - 0.35;
    const hits = this.losRaycaster.intersectObjects(occluders, true);
    return hits.length === 0;
  }

  /**
   * NIGHT SHIFT ACTIVE CCTV VISIBILITY CHECK:
   * Returns { visible: true, camPos } ONLY when `agent` is inside the currently selected
   * security camera's actual 3D perspective frustum AND unobstructed by walls, floor slabs, or closed doors.
   * Strictly applies during Night Shift (never Evening/Day Shift) and never affects off-camera animatronics!
   */
  isAgentVisibleOnCCTV(agent, ctx) {
    if (!ctx || !ctx.camerasOpen || !ctx.activeCamera || !ctx.world) {
      return { visible: false, camPos: null };
    }
    if (!agent.mesh.visible || agent.mode === 'day') {
      return { visible: false, camPos: null };
    }

    const cam = ctx.activeCamera;
    cam.updateMatrixWorld();
    const camPos = cam.position;
    const occluders = ctx.world.getActiveOccluders(ctx.state?.doors);

    // Sample torso + head height (or low vent body height) so partially framed characters detect cleanly
    const heights = agent.isCurrentlyInVent() ? [0.55] : (agent.id === 'shorn' ? [0.85, 1.15] : [1.10, 1.58]);
    for (const hOff of heights) {
      this._losTarget.set(agent.mesh.position.x, agent.mesh.position.y + hOff, agent.mesh.position.z);
      this._losDir.subVectors(this._losTarget, camPos);
      const dist = this._losDir.length();
      if (dist < 0.45 || dist > 22.0) continue;

      // Exact perspective projection check against active camera frustum (NDC [-0.94 .. +0.94], z in [-1 .. 1])
      this._cctvProj.copy(this._losTarget).project(cam);
      if (
        Math.abs(this._cctvProj.x) > 0.94 ||
        Math.abs(this._cctvProj.y) > 0.94 ||
        this._cctvProj.z < -1.0 ||
        this._cctvProj.z > 1.0
      ) {
        continue;
      }

      // Raycast against room walls, floor slabs, & closed doors for genuine line-of-sight occlusion!
      this._losDir.divideScalar(dist);
      this.losRaycaster.set(camPos, this._losDir);
      this.losRaycaster.near = 0.08;
      this.losRaycaster.far = dist - 0.30;
      const hits = this.losRaycaster.intersectObjects(occluders, true);
      if (hits.length === 0) {
        return { visible: true, camPos };
      }
    }
    return { visible: false, camPos: null };
  }

  setFrozen(flag) {
    if (!this.devMode) return;
    this.frozen = Boolean(flag);
  }

  setAIVisible(flag) {
    if (!this.devMode) return;
    this.aiVisible = Boolean(flag);
    for (const a of this.agents) a.mesh.visible = this.aiVisible;
  }

  setShowPaths(flag) {
    if (!this.devMode) return;
    this.showPaths = Boolean(flag);
    for (const a of this.agents) a.updateDebugVisuals(this.showPaths, this.showRanges);
  }

  setShowRanges(flag) {
    if (!this.devMode) return;
    this.showRanges = Boolean(flag);
    for (const a of this.agents) a.updateDebugVisuals(this.showPaths, this.showRanges);
  }

  resetDevPositions() {
    if (!this.devMode) return;
    const keepVis = this.aiVisible;
    const keepPaths = this.showPaths;
    const keepRanges = this.showRanges;
    this.globalReleaseCooldown = 1.5;
    this.globalOfficeCooldown = 6.0;
    this.enragedBudgee.reset('dev');
    for (const a of this.agents) {
      a.resetForMode('dev', keepVis);
      a.updateDebugVisuals(keepPaths, keepRanges);
    }
  }

  getDevAIStates() {
    return this.agents.map(a => a.getDevSummary());
  }

  update(dt, time, ctx) {
    if (this.globalReleaseCooldown > 0) this.globalReleaseCooldown -= dt;
    if (this.globalOfficeCooldown > 0) this.globalOfficeCooldown -= dt;
    if (this.enragedCooldown > 0) this.enragedCooldown -= dt;

    if (this.mode === 'night' || this.mode === 'dev') {
      this.lastNightSeconds = ctx?.nightSeconds ?? ((ctx?.hours || 0) * 60);
    }

    if (this.devMode) {
      if (!this.frozen) {
        for (const a of this.agents) a.update(dt, time, ctx);
        this.enragedBudgee.update(dt, time, ctx);
      }
      for (const a of this.agents) a.updateDebugVisuals(this.showPaths, this.showRanges);
      return;
    }

    if (this.mode === 'night' && ctx) {
      this._tryScheduledAttackDispatch(ctx.hours || 0, this.lastNightSeconds);
    }

    for (const a of this.agents) a.update(dt, time, ctx);
    for (const w of this.ambientWorkers) w.update(dt, time, ctx);
    this.vincent.update(dt, time, ctx);
    this.enragedBudgee.update(dt, time, ctx);
  }

  /**
   * Authoritative Multiplayer Render Sync:
   * Applies server-owned NPC positions, rotations, semantic animation states, Shorn Form A/B blends,
   * CCTV posing, Vincent state, and Enraged Budgee flight smoothly on every client with ZERO duplicate AI!
   */
  applyNetworkState(netNpcs, netWorkers, netBudgee, dt, time, mode, nightNumber) {
    const smoothK = Math.min(1, dt * 11.0);
    const isNight = mode === 'night';

    if (Array.isArray(netNpcs)) {
      for (const sn of netNpcs) {
        const a = this.agents.find(x => x.id === sn.id);
        if (!a) continue;
        a.mode = mode;
        a.nightNumber = nightNumber;
        a.currentNode = sn.node || a.currentNode;
        a.targetNode = sn.targetNode || a.currentNode;
        a.state = sn.state || a.state;
        a.animState = sn.anim || 'idle';
        a.cctvObserved = Boolean(sn.cctvObserved);
        a.mesh = a.realModel.root;
        a.model = a.realModel;
        a.blankModel.root.visible = false;
        a.mesh.visible = Boolean(sn.visible);
        setChristmasHatVisible(a.realModel, !isNight && a.id !== 'shorn' && Boolean(sn.hatOn));

        if (!a.mesh.visible) continue;

        const prevX = a.mesh.position.x, prevZ = a.mesh.position.z;
        const distJump = Math.hypot(sn.x - prevX, (sn.y || 0) - a.mesh.position.y, sn.z - prevZ);
        if (distJump > 4.5 || !a._netInit) {
          a.mesh.position.set(sn.x, sn.y || 0, sn.z);
          a.mesh.rotation.y = sn.rotY || 0;
          a._netInit = true;
        } else {
          a.mesh.position.x += (sn.x - a.mesh.position.x) * smoothK;
          a.mesh.position.y += ((sn.y || 0) - a.mesh.position.y) * smoothK;
          a.mesh.position.z += (sn.z - a.mesh.position.z) * smoothK;
          a.mesh.rotation.y += angleDiff(sn.rotY || 0, a.mesh.rotation.y) * smoothK;
        }

        const stepD = Math.hypot(a.mesh.position.x - prevX, a.mesh.position.z - prevZ);
        if (a.id === 'shorn') {
          const targetForm = sn.formBlend ?? 0;
          a.shornFormBlend += (targetForm - a.shornFormBlend) * Math.min(1, dt * 3.5);
          if (a.model.isShorn) a.model.shornFormBlend = a.shornFormBlend;
          if (sn.anim === 'walk') {
            a.walkPhase += a.shornFormBlend < 0.5
              ? (stepD / SHORN_STRIDE_LENGTH) * Math.PI * 2
              : dt * 3.8;
          }
        } else if (sn.anim === 'walk' || sn.anim === 'crawl') {
          a.walkPhase += Math.max(dt * 3.8, stepD * 4.0);
        }

        if (a.id === 'davud' && a.realModel?.budgee?.group) {
          a.realModel.budgee.group.visible = !Boolean(netBudgee?.active);
        }

        // Smooth shared CCTV posing across all players!
        const tgtPose = (isNight && sn.cctvObserved) ? 1.0 : 0.0;
        a.cctvPoseBlend += (tgtPose - a.cctvPoseBlend) * Math.min(1, dt * 3.6);

        const animTime = (a.cctvPoseBlend >= 0.85) ? 0 : (time + (sn.animOffset || 0));
        animateCharacterModel(a.model, sn.anim || 'idle', animTime, a.walkPhase, isNight, {
          formBlend: a.shornFormBlend,
          smoothDt: dt,
        });
        if (isNight && a.cctvPoseBlend > 0.01) {
          blendIntoCCTVPose(a.model, a.id, a.cctvPoseBlend, Boolean(sn.inVent));
        }
      }
    }

    if (Array.isArray(netWorkers)) {
      for (const sw of netWorkers) {
        const w = this.ambientWorkers.find(x => x.id === sw.id);
        if (!w) continue;
        w.nightNumber = nightNumber;
        w.active = !isNight && Boolean(sw.visible);
        w.mesh.visible = w.active;
        w.state = sw.state || 'performing';
        w.animState = sw.anim || 'idle';
        if (!w.mesh.visible) continue;

        const prevX = w.mesh.position.x, prevZ = w.mesh.position.z;
        const distJump = Math.hypot(sw.x - prevX, (sw.y || 0) - w.mesh.position.y, sw.z - prevZ);
        if (distJump > 4.5 || !w._netInit) {
          w.mesh.position.set(sw.x, sw.y || 0, sw.z);
          w.mesh.rotation.y = sw.rotY || 0;
          w._netInit = true;
        } else {
          w.mesh.position.x += (sw.x - w.mesh.position.x) * smoothK;
          w.mesh.position.y += ((sw.y || 0) - w.mesh.position.y) * smoothK;
          w.mesh.position.z += (sw.z - w.mesh.position.z) * smoothK;
          w.mesh.rotation.y += angleDiff(sw.rotY || 0, w.mesh.rotation.y) * smoothK;
        }
        if (sw.anim === 'walk') {
          const stepD = Math.hypot(w.mesh.position.x - prevX, w.mesh.position.z - prevZ);
          w.walkPhase += Math.max(dt * 4.0, stepD * 4.2);
        }
        animateCharacterModel(w.model, sw.anim || 'idle', time + (sw.animOffset || 0), w.walkPhase, false, { smoothDt: dt });
      }
    }

    // Authoritative Enraged Budgee flight rendering
    const b = this.enragedBudgee;
    if (b) {
      if (netBudgee && netBudgee.active) {
        b.active = true;
        b.phase = netBudgee.phase || 'hall_rush';
        b.mesh = b.realModel.root;
        b.activeModel = b.realModel;
        b.blankModel.root.visible = false;
        b.mesh.visible = true;
        if (Math.hypot(netBudgee.x - b.mesh.position.x, netBudgee.z - b.mesh.position.z) > 6.0) {
          b.mesh.position.set(netBudgee.x, netBudgee.y, netBudgee.z);
        } else {
          b.mesh.position.x += (netBudgee.x - b.mesh.position.x) * Math.min(1, dt * 16.0);
          b.mesh.position.y += (netBudgee.y - b.mesh.position.y) * Math.min(1, dt * 16.0);
          b.mesh.position.z += (netBudgee.z - b.mesh.position.z) * Math.min(1, dt * 16.0);
        }
        b.mesh.rotation.y = netBudgee.rotY || 0;
        const flap = Math.sin(time * 42) * 0.85;
        if (b.activeModel.wingL && b.activeModel.wingR) {
          b.activeModel.wingL.rotation.z = 0.25 + flap;
          b.activeModel.wingR.rotation.z = -0.25 - flap;
        }
      } else {
        b.active = false;
        b.phase = 'idle';
        b.realModel.root.visible = false;
        b.blankModel.root.visible = false;
      }
    }
  }

  getNearestTalkableNPC(playerPos, forwardVec) {
    let best = null;
    let bestScore = Infinity;
    const pool = [...this.agents, ...this.ambientWorkers, this.vincent];
    for (const a of pool) {
      if (!a.mesh.visible || a.nightOnly) continue;
      if (a.isEasterEgg && a.mode !== 'day') continue;
      const headY = (a.state === 'seated_desk' || a.isEasterEgg) ? 1.15 : 1.45;
      const headPos = new THREE.Vector3(a.mesh.position.x, a.mesh.position.y + headY, a.mesh.position.z);
      const d = headPos.distanceTo(playerPos);
      if (d > 2.9) continue;
      const dir = headPos.sub(playerPos).normalize();
      const align = forwardVec.dot(dir);
      if (align < 0.52) continue;
      const score = d - align;
      if (score < bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  triggerStrobeCone(playerPos, forwardVec) {
    if (this.devMode) return false;
    let hit = false;

    // 1. Repel ENRAGED DAVUD's Budgee rushing through the West Vent!
    if (this.enragedBudgee.active && this.enragedBudgee.phase === 'vent_rush') {
      const toVent = new THREE.Vector3(-16.0 - playerPos.x, 0, -0.9 - playerPos.z);
      const vd = toVent.length();
      if (vd <= 6.5) {
        toVent.normalize();
        const flatF = new THREE.Vector3(forwardVec.x, 0, forwardVec.z).normalize();
        if (flatF.dot(toVent) > 0.45 && this.enragedBudgee.repelByStrobe()) {
          hit = true;
        }
      }
    }

    // 2. Stun Arkin inside the 1F Ventilation Ducts!
    for (const a of this.agents) {
      if (!a.isVentNight || !a.mesh.visible || !a.isCurrentlyInVent()) continue;
      const toE = new THREE.Vector3(a.mesh.position.x - playerPos.x, 0, a.mesh.position.z - playerPos.z);
      const d = toE.length();
      if (d <= GAME_CONFIG.STROBE_RANGE && d > 0.1) {
        toE.normalize();
        const flatF = new THREE.Vector3(forwardVec.x, 0, forwardVec.z).normalize();
        if (flatF.dot(toE) > 0.55 && a.applyStrobeStun()) hit = true;
      }
    }
    return hit;
  }

  isRohanNearOffice() {
    if (this.devMode) return false;
    const rohan = this.agents.find(a => a.id === 'rohan');
    if (!rohan || !rohan.mesh.visible || rohan.state === 'in_bedroom') return false;
    return Math.hypot(rohan.mesh.position.x - (-11.5), rohan.mesh.position.z - 1.5) < 9.5;
  }

  getNearestThreatDistance(playerPos) {
    if (this.devMode) return 99;
    let minD = 99;
    for (const a of this.agents) {
      if (!a.mesh.visible || a.state === 'in_bedroom' || a.state === 'absent') continue;
      const d = Math.hypot(a.mesh.position.x - playerPos.x, a.mesh.position.y - playerPos.y, a.mesh.position.z - playerPos.z);
      if (d < minD) minD = d;
    }
    return minD;
  }
}
