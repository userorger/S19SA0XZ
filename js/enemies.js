/**
 * Modular Physical 3D Enemy AI System & Customizable Friend Character Builder
 *
 * Features:
 *  - Every enemy physically exists & navigates in 3D space along NAV_NODES (zero wall clipping/teleporting)
 *  - Supports custom Friend Face photos (.png/.jpg -> 64x64 PS1 dithered) AND custom 3D models (.glb/.gltf via GLTFLoader)
 *  - Distinct pluggable AI archetypes: 'stalker', 'vent_crawler', 'cooler_hunter'
 *  - Real-time 3D limb animation, camera-stare behavior, vent crawling encounters, strobe stun, & 3D jumpscare poses
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NAV_NODES, CAMERA_DEFS, GAME_CONFIG } from './config.js';
import { createPS1Material, createProceduralFriendFace, applyPS1VertexSnap } from './graphics.js';

const gltfLoader = new GLTFLoader();

/**
 * Shortest path (BFS) along NAV_NODES restricted to matching domain (vent vs main building).
 */
function findGraphPath(startId, goalId, allowVent) {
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
      const nextNode = NAV_NODES[nextId];
      if (!nextNode) continue;
      if (Boolean(nextNode.isVent) !== Boolean(allowVent)) continue;
      const newPath = [...path, nextId];
      if (nextId === goalId) return newPath;
      visited.add(nextId);
      queue.push(newPath);
    }
  }
  return [startId];
}

/**
 * Finds the nearest vent NAV_NODE to an arbitrary (x, z) player position inside the vents.
 */
function nearestVentNode(x, z) {
  let bestId = 'VENT_CENTRAL';
  let bestD = Infinity;
  for (const [id, n] of Object.entries(NAV_NODES)) {
    if (!n.isVent) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestD) { bestD = d; bestId = id; }
  }
  return bestId;
}

/**
 * Builds the procedural low-poly PS1 Friend Humanoid 3D Mesh with articulated limbs
 * and front-mapped 64x64 face canvas (swappable with real friend photo or .glb model!).
 */
function buildProceduralFriendMesh(def) {
  const app = def.appearance;
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const skinMat = createPS1Material({ color: app.skinTone || '#b59882' });
  const shirtMat = createPS1Material({ color: app.shirtColor || '#384654' });
  const pantsMat = createPS1Material({ color: app.pantsColor || '#1c1f24' });
  const hairMat = createPS1Material({ color: app.hairColor || '#141110' });
  const eyeMat = createPS1Material({
    color: app.eyeColor || '#ffffff',
    emissive: app.eyeColor || '#ffffff',
    emissiveIntensity: 0.95,
  });

  // Procedural uncanny PS1 face texture (can be replaced by friend photo!)
  const faceTex = createProceduralFriendFace(app.faceStyle, app.skinTone, app.eyeColor);
  const faceMat = createPS1Material({ map: faceTex });

  // Sculpted low-poly PS1 head assembly (+Z is forward face; eerie Puppet Combo / GoldenEye silhouette)
  const headGroup = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.135, 0.35, 7), skinMat);
  cranium.position.set(0, 0.01, -0.01);
  const hairCap = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.165, 0.14, 7), hairMat);
  hairCap.position.set(0, 0.14, -0.015);
  // Flat PS1 low-res face quad mounted tightly on the front of the sculpted head (maps custom friend photos cleanly!)
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.33), faceMat);
  facePlane.position.set(0, 0.01, 0.148);
  // Subtle shadowy neck stalk
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.14, 6), skinMat);
  neck.position.set(0, -0.20, -0.01);
  headGroup.add(cranium, hairCap, facePlane, neck);

  // Subtle eerie pinpoint eye glint overlays so they catch dim light in dark corridors/vents
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.016), eyeMat);
  eyeL.position.set(-0.058, 0.028, 0.152);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.058;
  headGroup.add(eyeL, eyeR);

  const isHeavy = app.build === 'heavy';
  const torsoW = isHeavy ? 0.56 : 0.44;
  const torsoD = isHeavy ? 0.30 : 0.24;

  // Tapered low-poly PS1 torso (broader shoulders tapering to waist)
  const torsoGeo = new THREE.CylinderGeometry(torsoW * 0.54, torsoW * 0.40, 0.66, 6);
  torsoGeo.scale(1.0, 1.0, torsoD / torsoW);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);

  // Articulated low-poly arms (pivoted at shoulders)
  const armR = isHeavy ? 0.085 : 0.068;
  const leftArmPivot = new THREE.Group();
  const leftArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(armR, armR * 0.78, 0.66, 6), shirtMat);
  leftArmMesh.position.y = -0.31;
  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(armR * 1.4, 0.13, armR * 1.3), skinMat);
  leftHand.position.y = -0.66;
  leftArmPivot.add(leftArmMesh, leftHand);

  const rightArmPivot = new THREE.Group();
  const rightArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(armR, armR * 0.78, 0.66, 6), shirtMat);
  rightArmMesh.position.y = -0.31;
  const rightHand = new THREE.Mesh(new THREE.BoxGeometry(armR * 1.4, 0.13, armR * 1.3), skinMat);
  rightHand.position.y = -0.66;
  rightArmPivot.add(rightArmMesh, rightHand);

  // Tapered low-poly legs (pivoted at hips)
  const legR = isHeavy ? 0.105 : 0.085;
  const leftLegPivot = new THREE.Group();
  const leftLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.76, 0.78, 6), pantsMat);
  leftLegMesh.position.y = -0.39;
  leftLegPivot.add(leftLegMesh);

  const rightLegPivot = new THREE.Group();
  const rightLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.76, 0.78, 6), pantsMat);
  rightLegMesh.position.y = -0.39;
  rightLegPivot.add(rightLegMesh);

  const headMesh = facePlane;

  if (app.crawlPose) {
    // Low crouched quadrupedal vent crawler rig! (Fits cleanly inside 1.35m tall vent ducts!)
    torso.position.set(0, 0.42, 0.0);
    torso.rotation.x = Math.PI * 0.42;
    headGroup.position.set(0, 0.56, 0.42);
    headGroup.rotation.x = -0.15;

    leftArmPivot.position.set(-torsoW * 0.56, 0.46, 0.24);
    rightArmPivot.position.set(torsoW * 0.56, 0.46, 0.24);
    leftArmPivot.rotation.x = -0.55;
    rightArmPivot.rotation.x = -0.55;

    leftLegPivot.position.set(-0.14, 0.34, -0.28);
    rightLegPivot.position.set(0.14, 0.34, -0.28);
    leftLegPivot.rotation.x = 0.85;
    rightLegPivot.rotation.x = 0.85;
  } else {
    // Tall unsettling standing humanoid scaled to configured height
    const scaleH = (app.height || 1.9) / 1.85;
    rig.scale.set(scaleH * 0.96, scaleH, scaleH * 0.96);

    leftLegPivot.position.set(-0.13, 0.78, 0);
    rightLegPivot.position.set(0.13, 0.78, 0);
    torso.position.set(0, 1.12, 0);
    headGroup.position.set(0, 1.66, 0.02);
    leftArmPivot.position.set(-torsoW * 0.58, 1.40, 0);
    rightArmPivot.position.set(torsoW * 0.58, 1.40, 0);
  }

  rig.add(torso, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot);

  return {
    root,
    rig,
    parts: { headGroup, torso, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceMat, headMesh },
    customModel: null,
  };
}

export class EnemyAgent {
  constructor(def, scene, audio, callbacks) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.roleTitle = def.roleTitle;
    this.aiType = def.aiType;
    this.isVentEnemy = def.aiType === 'vent_crawler';

    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks; // { onCameraInterference, onJumpscare, onDoorBang, onToast }

    // Build 3D visual rig
    const built = buildProceduralFriendMesh(def);
    this.mesh = built.root;
    this.rig = built.rig;
    this.parts = built.parts;
    this.customModel = null;
    this.scene.add(this.mesh);

    // Apply custom face texture or external .glb model if configured
    if (def.appearance.faceTextureUrl) {
      this.loadFaceTextureFromUrl(def.appearance.faceTextureUrl);
    }
    if (def.appearance.modelUrl) {
      this.loadCustomGLB(def.appearance.modelUrl);
    }

    this.reset();
  }

  reset() {
    this.currentNode = this.def.startNode;
    this.targetNode = this.def.startNode;
    this.path = [];
    this.state = 'dormant'; // 'dormant' | 'patrol' | 'stalking' | 'at_door' | 'retreating' | 'stunned' | 'jumpscare'
    this.decisionTimer = 2.0 + Math.random() * 2.5;
    this.doorTimer = 0;
    this.blockTimer = 0;
    this.stunTimer = 0;
    this.agitation = 0;     // Used heavily by Cooler Hunter
    this.walkPhase = Math.random() * Math.PI * 2;
    this.stepAccum = 0;
    this.hasBanged = false;
    this.bangingSide = null;
    this.preferredSide = Math.random() < 0.5 ? 'left' : 'right';

    const start = NAV_NODES[this.currentNode];
    if (start) {
      this.mesh.position.set(start.x, start.y, start.z);
    }
    this.mesh.visible = true;
    this.mesh.rotation.set(0, 0, 0);
  }

  dispose() {
    this.scene.remove(this.mesh);
  }

  loadFaceTextureFromUrl(url) {
    const loader = new THREE.TextureLoader();
    loader.load(url, (tex) => {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.applyFaceTexture(tex);
    }, undefined, (err) => {
      console.warn(`[Enemy ${this.name}] Face texture load failed:`, err);
    });
  }

  applyFaceTexture(tex) {
    if (!this.parts?.faceMat) return;
    this.parts.faceMat.map = tex;
    this.parts.faceMat.needsUpdate = true;
  }

  /**
   * Loads a custom friend 3D model (.glb / .gltf), auto-scales it to the character's
   * height/crawl silhouette, applies PS1 nearest-neighbor texture filtering, and swaps
   * it in seamlessly without changing any AI behavior.
   */
  loadCustomGLB(url) {
    return new Promise((resolve, reject) => {
      gltfLoader.load(url, (gltf) => {
        if (this.customModel) this.mesh.remove(this.customModel);
        const model = gltf.scene;

        // Apply authentic PS1 nearest filtering & subtle snap to all imported friend meshes
        model.traverse((child) => {
          if (child.isMesh) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of mats) {
              if (!m) continue;
              if (m.map) {
                m.map.magFilter = THREE.NearestFilter;
                m.map.minFilter = THREE.NearestFilter;
                m.map.generateMipmaps = false;
              }
              applyPS1VertexSnap(m, GAME_CONFIG.VERTEX_SNAP_GRID);
            }
          }
        });

        // Auto-normalize height & ground bottom at Y=0
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const desiredH = this.def.appearance.crawlPose ? 0.78 : (this.def.appearance.height || 1.9);
        const scale = (desiredH / Math.max(0.01, size.y)) * (this.def.appearance.modelScale || 1.0);
        model.scale.setScalar(scale);

        const box2 = new THREE.Box3().setFromObject(model);
        model.position.y = -box2.min.y + (this.def.appearance.modelYOffset || 0);

        this.rig.visible = false;
        this.customModel = model;
        this.mesh.add(model);
        resolve(model);
      }, undefined, (err) => {
        console.warn(`[Enemy ${this.name}] GLB model load failed:`, err);
        reject(err);
      });
    });
  }

  /**
   * Stuns a vent enemy when blasted with the player's flashlight strobe inside the ducts.
   */
  applyStrobeStun() {
    if (this.state === 'jumpscare') return false;
    this.state = 'stunned';
    this.stunTimer = GAME_CONFIG.STROBE_STUN_SECONDS;
    this.path = [];
    this.callbacks.onToast?.(`${this.name} BLINDED — MOVE NOW!`);
    return true;
  }

  /**
   * Computes stereo pan (-1 left .. +1 right) and 3D distance relative to player camera.
   */
  _spatialToPlayer(playerPos, playerYaw) {
    const dx = this.mesh.position.x - playerPos.x;
    const dz = this.mesh.position.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    // Player right vector = (cos(yaw), -sin(yaw))
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    const pan = dist > 0.1 ? (dx * rightX + dz * rightZ) / dist : 0;
    return { pan: Math.max(-1, Math.min(1, pan)), dist };
  }

  _setPathTo(goalNodeId) {
    const p = findGraphPath(this.currentNode, goalNodeId, this.isVentEnemy);
    if (p.length > 1) {
      this.path = p.slice(1);
      this.targetNode = this.path[0];
    } else {
      this.path = [];
      this.targetNode = this.currentNode;
    }
  }

  /**
   * Main per-frame AI & physical movement update.
   */
  update(dt, time, ctx) {
    if (this.state === 'jumpscare') return;

    const { hours, difficulty, state, playerPos, playerYaw, activeCamId, camerasOpen } = ctx;

    // 1. Activation check (progressive night intro — Cooler Hunter can wake early if cooler runs!)
    if (this.state === 'dormant') {
      const earlyWake = (this.aiType === 'cooler_hunter' && state.coolerOn && hours > 0.25);
      if (hours >= this.def.activeHour || earlyWake) {
        this.state = 'patrol';
        this.decisionTimer = 1.5 + Math.random() * 2.0;
      } else {
        this._animateIdle(time);
        return;
      }
    }

    // 2. Strobe stun countdown
    if (this.state === 'stunned') {
      this.stunTimer -= dt;
      // Shake/recoil animation
      this.rig.position.x = (Math.random() - 0.5) * 0.08;
      if (this.parts.headGroup) this.parts.headGroup.rotation.z = Math.sin(time * 28) * 0.35;
      if (this.stunTimer <= 0) {
        this.rig.position.x = 0;
        this.state = 'retreating';
        this._setPathTo(this.def.retreatNode);
      }
      return;
    }

    // 3. Determine if currently being directly watched on active CCTV camera
    const curNav = NAV_NODES[this.currentNode];
    const watchedOnCam = camerasOpen && curNav && curNav.camId === activeCamId;

    // 4. Archetype-specific sensors (Cooler Hunter agitation / Vent Crawler direct encounter)
    if (this.aiType === 'cooler_hunter') {
      const coolerLoud = state.coolerOn ? (state.systems.COOLER_COIL.broken || state.systems.COOLER_COIL.health < 45 ? 0.19 : 0.115) : -0.055;
      this.agitation = Math.max(0, Math.min(1.0, this.agitation + dt * coolerLoud));
    }

    // Face-to-face Vent Encounter Check! (Player physically inside vents with Marcus!)
    if (this.isVentEnemy && state.insideVent) {
      const dToPlayer = Math.hypot(
        this.mesh.position.x - playerPos.x,
        this.mesh.position.z - playerPos.z
      );
      if (dToPlayer < 1.05) {
        this.state = 'jumpscare';
        this.callbacks.onJumpscare?.(this, 'Caught you inside the maintenance ventilation tunnels.');
        return;
      }
    }

    // 5. Handle AT_DOOR / AT_VENT_HATCH tension & attack logic
    if (this.state === 'at_door') {
      this._updateAtDoor(dt, time, ctx);
      return;
    }

    // 6. Move physically along current path edge (currentNode -> targetNode)
    if (this.targetNode && this.targetNode !== this.currentNode) {
      this._moveTowardTarget(dt, time, ctx, watchedOnCam);
      return;
    }

    // 7. Reached a node — wait briefly then choose next move based on AI personality
    this._animateIdle(time);
    if (watchedOnCam && this.aiType === 'stalker') {
      // Unsettlingly turns head to stare straight into the CCTV camera lens!
      const camDef = CAMERA_DEFS.find(c => c.id === activeCamId);
      if (camDef) {
        const angle = Math.atan2(camDef.pos[0] - this.mesh.position.x, camDef.pos[2] - this.mesh.position.z);
        this.mesh.rotation.y += (angle - this.mesh.rotation.y) * Math.min(1, dt * 4);
      }
      // Stalker slows down drastically while directly observed
      this.decisionTimer -= dt * 0.22;
    } else {
      this.decisionTimer -= dt;
    }

    if (this.decisionTimer <= 0) {
      this._chooseNextDestination(ctx);
    }
  }

  _moveTowardTarget(dt, time, ctx, watchedOnCam) {
    const dest = NAV_NODES[this.targetNode];
    if (!dest) { this.targetNode = this.currentNode; return; }

    const { difficulty, state, playerPos, playerYaw } = ctx;
    let speed = this.def.moveSpeed * (0.78 + this.def.aggression * 0.45) * difficulty.aggressionMult;

    if (this.aiType === 'stalker') {
      if (watchedOnCam) speed *= 0.24;
      if (!state.officeLightOn) speed *= 1.18;
    } else if (this.aiType === 'cooler_hunter') {
      speed *= (0.55 + this.agitation * 0.95);
    } else if (this.aiType === 'vent_crawler') {
      if (state.insideVent) speed *= 1.16; // Hears you crawling in the ducts!
    }

    if (this.state === 'retreating') speed *= 1.35;

    const dx = dest.x - this.mesh.position.x;
    const dz = dest.z - this.mesh.position.z;
    const dist = Math.hypot(dx, dz);

    // Smoothly turn to face travel direction
    if (dist > 0.05) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - this.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.mesh.rotation.y += diff * Math.min(1, dt * 8);
    }

    const step = speed * dt;
    if (dist <= step) {
      const prevCam = NAV_NODES[this.currentNode]?.camId;
      this.mesh.position.set(dest.x, dest.y, dest.z);
      this.currentNode = this.targetNode;
      const newCam = dest.camId;

      // Trigger realistic CCTV signal interference whenever an enemy enters or leaves a camera room!
      if (prevCam !== newCam) {
        if (prevCam) this.callbacks.onCameraInterference?.(prevCam, 0.72);
        if (newCam)  this.callbacks.onCameraInterference?.(newCam, 0.72);
      }

      // Advance along queued path or arrive at goal
      if (this.path.length > 0 && this.path[0] === this.currentNode) {
        this.path.shift();
      }
      if (this.path.length > 0) {
        this.targetNode = this.path[0];
      } else {
        this.targetNode = this.currentNode;
        this._onReachGoal(ctx);
      }
    } else {
      this.mesh.position.x += (dx / dist) * step;
      this.mesh.position.z += (dz / dist) * step;
      this._animateWalk(dt, speed);

      // Spatialized footsteps / metallic vent crawling audio
      this.stepAccum += step;
      const strideLen = this.isVentEnemy ? 0.78 : 1.05;
      if (this.stepAccum >= strideLen) {
        this.stepAccum = 0;
        const sp = this._spatialToPlayer(playerPos, playerYaw);
        if (this.isVentEnemy) {
          this.audio.playVentCrawl(sp.pan, sp.dist, false);
        } else {
          this.audio.playFootstep(sp.pan, sp.dist, this.def.appearance.build === 'heavy');
        }
      }
    }
  }

  _onReachGoal(ctx) {
    const node = NAV_NODES[this.currentNode];
    if (this.state === 'retreating') {
      this.state = 'patrol';
      this.decisionTimer = 3.5 + Math.random() * 3.5;
      return;
    }

    // Reached an office attack point! (LEFT_DOOR, RIGHT_DOOR, or VENT_ENTRY)
    if (node && node.attackSide) {
      // If Vent Crawler reached VENT_ENTRY while player is NOT in office (player is deeper in vents), keep hunting player!
      if (node.attackSide === 'vent' && ctx.state.insideVent) {
        this.decisionTimer = 0.6;
        return;
      }

      this.state = 'at_door';
      this.bangingSide = node.attackSide;
      this.hasBanged = false;
      this.blockTimer = 0;
      this.doorTimer = (this.def.attackBehavior.doorPatience || 6.5) * ctx.difficulty.patienceMult;

      // Turn ominously to stare straight into the Office doorway / window / vent hatch!
      if (node.attackSide === 'left') this.mesh.rotation.y = Math.PI / 2;
      else if (node.attackSide === 'right') this.mesh.rotation.y = -Math.PI / 2;
      else if (node.attackSide === 'vent') this.mesh.rotation.y = Math.PI;

      // Subtle audio cue on arrival (NOT always announced with text — preserves horror suspense!)
      const sp = this._spatialToPlayer(ctx.playerPos, ctx.playerYaw);
      if (node.attackSide === 'vent') {
        this.audio.playVentCrawl(sp.pan, 2.5, false);
      } else {
        this.audio.playFootstep(sp.pan, 2.5, true);
      }
      return;
    }

    // Standard waypoint pause
    const baseWait = Math.max(0.8, 3.8 - this.def.aggression * 2.1) / ctx.difficulty.aggressionMult;
    this.decisionTimer = baseWait * (0.65 + Math.random() * 0.75);
  }

  _updateAtDoor(dt, time, ctx) {
    const { state, playerPos, playerYaw } = ctx;
    const side = this.bangingSide;
    const isBlocked =
      (side === 'left'  && state.doors.leftClosed) ||
      (side === 'right' && state.doors.rightClosed) ||
      (side === 'vent'  && state.doors.ventClosed);

    // Subtle sinister breathing / swaying while waiting outside your door
    this._animateIdle(time, true);

    if (isBlocked) {
      if (!this.hasBanged) {
        this.hasBanged = true;
        const sp = this._spatialToPlayer(playerPos, playerYaw);
        this.audio.playDoorBang(sp.pan, side === 'vent');
        this.callbacks.onDoorBang?.(side, this.name);
      }
      this.blockTimer += dt;
      if (this.blockTimer >= (this.def.attackBehavior.blockWait || 3.0)) {
        // Blocked successfully! Retreat back into the facility
        this.state = 'retreating';
        if (this.aiType === 'cooler_hunter' && !state.coolerOn) {
          this.agitation *= 0.4;
        }
        // Stalker alternates left/right doors occasionally so you stay alert
        if (this.aiType === 'stalker' && Math.random() < 0.55) {
          this.preferredSide = this.preferredSide === 'left' ? 'right' : 'left';
        }
        this._setPathTo(this.def.retreatNode);
      }
    } else {
      // Door / Vent Hatch is OPEN! Countdown to breach!
      // If player is inside the vents while a hallway enemy waits at office door, pause breach slightly so it's fair
      const rate = (side !== 'vent' && state.insideVent) ? 0.35 : 1.0;
      this.doorTimer -= dt * rate;
      if (this.doorTimer <= 0) {
        this.state = 'jumpscare';
        const where =
          side === 'left'  ? 'Entered through the open Left Blast Door.' :
          side === 'right' ? 'Entered through the open Right Blast Door.' :
                             'Crawled out of the unsealed Office Vent Hatch.';
        this.callbacks.onJumpscare?.(this, where);
      }
    }
  }

  _chooseNextDestination(ctx) {
    const { state, difficulty, playerPos } = ctx;

    // 1. VENT CRAWLER AI
    if (this.aiType === 'vent_crawler') {
      if (state.insideVent) {
        // Actively stalk toward the player inside the 3D vents!
        const playerNode = nearestVentNode(playerPos.x, playerPos.z);
        this._setPathTo(playerNode);
        this.state = 'stalking';
        return;
      }

      // Advance toward Office Vent Hatch (VENT_ENTRY), occasionally taking West or East side tunnels
      if (this.currentNode === 'VENT_REAR') {
        const roll = Math.random();
        const next = roll < 0.55 ? 'VENT_CENTRAL' : 'VENT_EAST';
        this._setPathTo(next);
      } else if (this.currentNode === 'VENT_EAST') {
        this._setPathTo(Math.random() < 0.72 ? 'VENT_CENTRAL' : 'VENT_REAR');
      } else if (this.currentNode === 'VENT_CENTRAL') {
        const roll = Math.random();
        if (roll < 0.58 * difficulty.aggressionMult) this._setPathTo('VENT_ENTRY');
        else if (roll < 0.80) this._setPathTo('VENT_WEST');
        else this._setPathTo('VENT_EAST');
      } else if (this.currentNode === 'VENT_WEST') {
        this._setPathTo(Math.random() < 0.68 ? 'VENT_ENTRY' : 'VENT_CENTRAL');
      } else {
        this._setPathTo('VENT_ENTRY');
      }
      this.state = 'stalking';
      return;
    }

    // 2. COOLER HUNTER AI
    if (this.aiType === 'cooler_hunter') {
      if (this.agitation < 0.28 && !state.coolerOn) {
        // Sluggish patrol near Cooler Room & Back Room when quiet
        const calmTargets = ['COOLER', 'COOLER_NORTH', 'BACK_ROOM_E', 'BACK_ROOM'];
        const pick = calmTargets[Math.floor(Math.random() * calmTargets.length)];
        this._setPathTo(pick);
        this.state = 'patrol';
      } else {
        // Drawn directly toward the humming cooler / office!
        const flankLeft = (this.agitation > 0.75 && Math.random() < 0.28);
        const goal = flankLeft ? 'LEFT_DOOR' : 'RIGHT_DOOR';
        const fullPath = findGraphPath(this.currentNode, goal, false);
        // Move 1-2 nodes forward at a time so player can track progress on CCTV
        const stepCount = this.agitation > 0.65 ? 2 : 1;
        this.path = fullPath.slice(1, 1 + stepCount);
        this.targetNode = this.path[0] || this.currentNode;
        this.state = 'stalking';
      }
      return;
    }

    // 3. STALKER AI (Bailey & default)
    const goalDoor = this.preferredSide === 'left' ? 'LEFT_DOOR' : 'RIGHT_DOOR';
    // Occasional creepy detour into Storage or Back Room to keep cameras unpredictable
    if (this.currentNode === 'WEST_HALL_MID' && Math.random() < 0.24) {
      this._setPathTo('STORAGE');
      this.state = 'patrol';
      return;
    }
    if (this.currentNode === 'LOBBY' && Math.random() < 0.20) {
      this._setPathTo('BACK_ROOM');
      this.state = 'patrol';
      return;
    }

    const fullPath = findGraphPath(this.currentNode, goalDoor, false);
    this.path = fullPath.slice(1, 2); // Steady eerie room-by-room stalking
    this.targetNode = this.path[0] || this.currentNode;
    this.state = 'stalking';
  }

  _animateWalk(dt, speed) {
    this.walkPhase += dt * speed * 4.2;
    const s = Math.sin(this.walkPhase);
    const { leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, headGroup } = this.parts;

    if (this.def.appearance.crawlPose) {
      leftArmPivot.rotation.x = -0.55 + s * 0.52;
      rightArmPivot.rotation.x = -0.55 - s * 0.52;
      leftLegPivot.rotation.x = 0.85 - s * 0.45;
      rightLegPivot.rotation.x = 0.85 + s * 0.45;
      this.rig.position.y = Math.abs(s) * 0.04;
      headGroup.rotation.z = s * 0.10;
    } else {
      leftLegPivot.rotation.x = s * 0.48;
      rightLegPivot.rotation.x = -s * 0.48;
      leftArmPivot.rotation.x = -s * 0.36;
      rightArmPivot.rotation.x = s * 0.36;
      this.rig.position.y = Math.abs(s) * 0.05;
      headGroup.rotation.z = Math.sin(this.walkPhase * 0.5) * 0.08;
    }
  }

  _animateIdle(time, tense = false) {
    const { headGroup, leftArmPivot, rightArmPivot } = this.parts;
    if (!headGroup) return;
    const twitch = (Math.sin(time * 9.3 + this.id.length) > 0.96) ? (Math.random() - 0.5) * 0.32 : 0;
    headGroup.rotation.z = Math.sin(time * (tense ? 2.6 : 1.1)) * (tense ? 0.14 : 0.06) + twitch;
    if (!this.def.appearance.crawlPose) {
      leftArmPivot.rotation.x = Math.sin(time * 1.4) * 0.06;
      rightArmPivot.rotation.x = -Math.sin(time * 1.4) * 0.06;
    }
  }
}

export class EnemyManager {
  constructor(scene, audio, callbacks) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
    this.enemies = [];
  }

  loadRoster(rosterDefs) {
    for (const e of this.enemies) e.dispose();
    this.enemies = rosterDefs.map(def => new EnemyAgent(def, this.scene, this.audio, this.callbacks));
  }

  resetAll() {
    for (const e of this.enemies) e.reset();
  }

  update(dt, time, ctx) {
    for (const e of this.enemies) {
      e.update(dt, time, ctx);
    }
  }

  /**
   * Checks if any enemy inside the vents is within range & in front of the player's flashlight cone.
   */
  triggerStrobeCone(playerPos, forwardVec) {
    let hitAny = false;
    for (const e of this.enemies) {
      if (!e.isVentEnemy) continue;
      const toEnemy = new THREE.Vector3(
        e.mesh.position.x - playerPos.x,
        0,
        e.mesh.position.z - playerPos.z
      );
      const dist = toEnemy.length();
      if (dist <= GAME_CONFIG.STROBE_RANGE && dist > 0.1) {
        toEnemy.normalize();
        const flatFwd = new THREE.Vector3(forwardVec.x, 0, forwardVec.z).normalize();
        if (flatFwd.dot(toEnemy) > 0.55) {
          if (e.applyStrobeStun()) hitAny = true;
        }
      }
    }
    return hitAny;
  }

  getNearestThreatDistance(playerPos) {
    let minD = 99;
    for (const e of this.enemies) {
      if (e.state === 'dormant') continue;
      const d = Math.hypot(e.mesh.position.x - playerPos.x, e.mesh.position.z - playerPos.z);
      if (d < minD) minD = d;
    }
    return minD;
  }
}
