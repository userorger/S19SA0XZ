import { nightTasks } from './night_tasks.js';
/**
 * 5 Nights at Shornjays — Complete Two-Storey Office & Residential 3D Building
 *
 * Ground Floor (1F, Y=0.0):
 *   Entrance & Grand Staircase, Main Hall (Reception & Office Workstations),
 *   Back Room (Servers & HVAC), Storage, Kitchenette & Break Room,
 *   Security Office (North & East Security Blast Doors + West Vent Access),
 *   Party / Conference Room, 1F Restroom, & Physical 3D Maintenance Vent Network.
 *
 * Second Floor (2F, Y=4.0):
 *   Upstairs Hallway, Bedroom 1 ("Bailey's Suite" — featured Day Shift exploration area),
 *   2F Bathroom, Bedroom 2 (Rohan & Sanjay), Bedroom 3 (Davud & Arkin w/ Birdcage),
 *   and Apartment Living Room.
 *
 * The exact same physical 3D environment powers both DAY SHIFT and NIGHT SHIFT
 * with dynamically switched lighting, sky/fog, door security states, & ambient props.
 */

import * as THREE from 'three';
import { combineRigidMeshes } from './rigid_mesh.js';
import { GAME_CONFIG, SYSTEM_DEFS, DAY_INSPECTABLES } from './config.js';
import { NIGHTLY_LORE_CLUES, RYAN_OUTSIDE_NOTE } from './night_director.js';
import { createPS1Material, makeCanvasTexture } from './graphics.js';
import { buildChristmasHat } from './characters.js';
import { CUTOUT_ASSETS } from './cutout_assets.js';

export class ShornjaysWorld {
  constructor(scene, textures) {
    this.scene = scene;
    this.tex = textures;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.walkZones = [];       // Floor-aware walkable convex zones (1F, 2F, STAIRS, VENT)
    this.obstacles = [];       // Floor-tagged solid furniture AABBs
    this.interactables = [];   // World objects player can press [E] on (night controls + day lore!)
    this.occluders = [];       // Static opaque wall meshes for 3D Line-Of-Sight observation raycasting
    this.nightDimMats = [];    // Exterior emissive signs/screens dimmed to 0 in pitch-black Night Shift

    // Lights categorized so Day Shift & Night Shift transform the EXACT same building cleanly!
    this.hemiLight = null;
    this.sunLight = null;
    this.dayFixtures = [];     // { light, tube, dayIntensity, nightIntensity }
    this.nightControls = {
      officeLights: [],
      ventLights: [],
      deskCrtLight: null,
      cctvIrLight: null,
      northDoorLight: null,
      eastDoorLight: null,
      officeWarning: null,
      sparkLight: null,
      coolerBeacon: null,
      exteriorLotLight: null,
      fireLights: [],
    };

    // Animated Security Office Doors, Vent Shutter, 2F Bathroom Door, Front Entrance Doors & Dev Vault Door
    this.doors = {
      northMesh: null,
      eastMesh: null,
      ventMesh: null,
      northScale: 0.06,
      eastScale: 0.06,
      ventScale: 0.06,
      bathPivot: null,
      bathAngle: 0,
      frontLPivot: null,
      frontRPivot: null,
      frontOpenBlend: 0,
      vaultPivot: null,
      vaultAngle: 0,
    };

    // Dynamic world props
    this.props = {
      deskFan: null,
      westVentFan: null,
      coolerUnit: null,
      coolerBasePos: new THREE.Vector3(),
      buttonMats: {},
      systemLampMats: {},
      vaultLedMat: null,
      frontLockLedMat: null,
      windowMats: [],
      statusBoardCtx: null,
      statusBoardTex: null,
      deskMonitorCtx: null,
      deskMonitorTex: null,
      deskMonitorMat: null,
      pcPowerLedMat: null,
      pcHddLedMat: null,
      parkedCarGroup: null,
      loreClueMeshes: {},
      endingPropsGroup: null,
      endingFuelMesh: null,
      endingLighterMesh: null,
      endingIgniteGroup: null,
      facilityFireGroup: null,
      fireFlames: [],
      fireEmbers: [],
      fireIntensity: 0,
      handoverDocsGroup: null,
      handoverDocsBasePos: new THREE.Vector3(-7.4, 0.92, -9.42),
      handoverTrayGroup: null,
      handoverFiledPaper: null,
      handoverLight: null,
      christmasLights: [],
    };

    this.isDayMode = false;
    this.isDevMode = false;
    this.storyNight = 1;
    this.ryanNoteAvailable = false;
    this.christmasGroup = new THREE.Group();
    this.christmasGroup.visible = false;
    this.group.add(this.christmasGroup);

    this.fixedBoxes = [];
    this._initMaterials();
    this._initLighting();
    this._buildFloor1();
    this._buildGrandStaircase();
    this._buildFloor2();
    this._buildVentilationNetwork();
    this._buildExteriorParkingLot();
    this._buildNightlyLoreClues();
    this._buildNight5EndingProps();
    this._buildWorkplaceDetails();
    this._buildEveningTaskProps();
    this._buildChristmasDecorations();
    this._buildCardboardCutouts();
    this._setupCollisionZones();
    this._registerDayInspectables();
    this._batchFixedBoxes();
    this.setTimeOfDay('night');
  }

  _cloneTex(base, rx, ry) {
    const t = base.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  }

  _initMaterials() {
    const T = this.tex;
    this.mats = {
      darkMetal:    createPS1Material({ color: 0x3b4248 }),
      lightMetal:   createPS1Material({ color: 0x768088 }),
      pipeMetal:    createPS1Material({ color: 0x566066 }),
      rustPipe:     createPS1Material({ color: 0x75452e }),
      blackVoid:    createPS1Material({ color: 0x0b0d12 }),
      glassPane:    createPS1Material({ color: 0x7aa0b8, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
      deskWood:     createPS1Material({ map: T.deskWood }),
      darkWood:     createPS1Material({ color: 0x452d1d }),
      warmWood:     createPS1Material({ color: 0x7a5134 }),
      beigePlastic: createPS1Material({ color: 0x9c9684 }),
      whitePlastic: createPS1Material({ color: 0xd8dcd8 }),
      chairFabric:  createPS1Material({ color: 0x2f435a }),
      cubicleWall:  createPS1Material({ color: 0x62707d }),
      sofaFabric:   createPS1Material({ color: 0x5a4c42 }),
      rugBlue:      createPS1Material({ color: 0x324766 }),
      rugWarm:      createPS1Material({ color: 0x6e4738 }),
      bedBlue:      createPS1Material({ color: 0x2c4a7a }),
      bedMaroon:    createPS1Material({ color: 0x733238 }),
      bedMint:      createPS1Material({ color: 0x4f8a75 }),
      bedMauve:     createPS1Material({ color: 0x785e68 }),
      pillow:       createPS1Material({ color: 0xe6e4dc }),
      plantGreen:   createPS1Material({ color: 0x3a6e3e }),
      potBrown:     createPS1Material({ color: 0x7c482e }),
      brass:        createPS1Material({ color: 0xb89640 }),
      redValve:     createPS1Material({ color: 0xa43025 }),
      blastDoor:    createPS1Material({ map: T.blastDoor }),
      ventMetal:    createPS1Material({ map: T.ventMetal }),
      ventGrate:    createPS1Material({ map: T.ventGrate, transparent: true, side: THREE.DoubleSide }),
      crate:        createPS1Material({ map: T.crate }),
      electrical:   createPS1Material({ map: T.electricalBox }),
      pcScreen:     createPS1Material({ map: T.pcScreen, emissive: 0x6cb8c9, emissiveMap: T.pcScreen, emissiveIntensity: 0.65 }),
      shornjaysSign:createPS1Material({ map: T.shornjaysSign, emissive: 0x44627a, emissiveMap: T.shornjaysSign, emissiveIntensity: 0.35 }),
      whiteboard:   createPS1Material({ map: T.whiteboard, emissive: 0x333838, emissiveMap: T.whiteboard, emissiveIntensity: 0.2 }),
      corkboard:    createPS1Material({ map: T.corkboard }),
      fluorOn:      createPS1Material({ color: 0xfff6dc, emissive: 0xffe4a8, emissiveIntensity: 1.0 }),
      fluorOff:     createPS1Material({ color: 0x484d4b }),
      windowMat:    createPS1Material({ color: 0x8ec4f0, emissive: 0x7ab8eb, emissiveIntensity: 0.85 }),
    };
    this.props.windowMats.push(this.mats.windowMat);
    this.nightDimMats.push(
      { mat: this.mats.pcScreen,      dayEmissive: 0.65 },
      { mat: this.mats.shornjaysSign, dayEmissive: 0.35 },
      { mat: this.mats.whiteboard,    dayEmissive: 0.20 },
    );
  }

  _box(x, y, z, sx, sy, sz, mat, parent = this.group) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    parent.add(m);
    if ((parent === this.group || parent === this.christmasGroup || parent.userData.fixedFurniture) &&
        !mat.transparent && mat !== this.mats.fluorOn && mat !== this.mats.blastDoor) {
      this.fixedBoxes.push(m);
    }
    if (parent === this.group && !mat.transparent && sy >= 1.15 && Math.max(sx, sz) >= .8 &&
        mat !== this.mats.blastDoor) this.occluders.push(m);
    return m;
  }

  _batchFixedBoxes() {
    // Partition by material and area so a camera still culls distant furniture.
    const batches = new Map();
    const blockers = new Set(this.occluders);
    const size = new THREE.Vector3();
    for (const mesh of this.fixedBoxes) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      if (blockers.has(mesh)) continue;
      const { x, y, z } = mesh.position;
      const key = [mesh.parent.id, mesh.material.id, Math.floor(x / 8),
        Math.floor((y + .1) / 4), Math.floor(z / 8)].join('/');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(mesh);
    }
    const cube = new THREE.BoxGeometry();
    for (const pieces of batches.values()) {
      if (pieces.length < 2) continue;
      const first = pieces[0];
      const batch = new THREE.InstancedMesh(cube, first.material, pieces.length);
      first.parent.add(batch);
      pieces.forEach((piece, index) => {
        const { width, height, depth } = piece.geometry.parameters;
        batch.setMatrixAt(index, piece.matrix.scale(size.set(width, height, depth)));
        piece.removeFromParent();
        piece.geometry.dispose();
      });
      batch.matrixAutoUpdate = false;
      batch.computeBoundingSphere();
    }
    this.fixedBoxes.length = 0;
    for (const mesh of this.occluders) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
    }
  }

  _addObstacle(floor, minX, maxX, minZ, maxZ) {
    const r = GAME_CONFIG.PLAYER_RADIUS;
    this.obstacles.push({ floor, minX: minX - r, maxX: maxX + r, minZ: minZ - r, maxZ: maxZ + r });
  }

  _makeSignMat(title, sub = '', bg = '#1e252a', fg = '#e6eae6') {
    const tex = makeCanvasTexture(128, 48, (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 48);
      ctx.strokeStyle = '#73828a';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, 124, 44);
      ctx.fillStyle = fg;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(title, 64, sub ? 21 : 28);
      if (sub) {
        ctx.font = '9px monospace';
        ctx.fillStyle = '#d4b26a';
        ctx.fillText(sub, 64, 37);
      }
    });
    const m = createPS1Material({ map: tex, emissive: 0x262822, emissiveMap: tex, emissiveIntensity: 0.3 });
    this.nightDimMats.push({ mat: m, dayEmissive: 0.3 });
    return m;
  }

  /**
   * Builds a 3D room envelope at baseY..baseY+height with rectangular doorway/window cutouts.
   */
  _makeRoomBox(minX, maxX, minZ, maxZ, baseY, height, floorTex, wallTex, ceilTex, openings = [], skipCeiling = false) {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    if (floorTex) {
      const fMat = createPS1Material({
        map: this._cloneTex(floorTex, Math.max(1, Math.round(w / 2.0)), Math.max(1, Math.round(d / 2.0))),
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), fMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, baseY, cz);
      this.group.add(floor);
      this.occluders.push(floor);
    }

    if (!skipCeiling && ceilTex) {
      const cMat = createPS1Material({
        map: this._cloneTex(ceilTex, Math.max(1, Math.round(w / 2.0)), Math.max(1, Math.round(d / 2.0))),
      });
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, baseY + height, cz);
      this.group.add(ceil);
      this.occluders.push(ceil);
    }

    // Bake each panel's texture repeat into its UVs so the walls of one
    // room can share a draw call and still have exact doorway cutouts.
    const walls = [];
    const wallMaterial = createPS1Material({ map: this._cloneTex(wallTex, 1, 1) });
    const buildSide = (side) => {
      const sideOps = openings.filter(o => o.side === side).sort((a, b) => a.from - b.from);
      const isNS = side === 'N' || side === 'S';
      const start = isNS ? minX : minZ;
      const end = isNS ? maxX : maxZ;
      const fixed = side === 'N' ? minZ : side === 'S' ? maxZ : side === 'W' ? minX : maxX;
      const rotY = side === 'N' ? 0 : side === 'S' ? Math.PI : side === 'W' ? Math.PI / 2 : -Math.PI / 2;

      const addPanel = (a, b, y0, y1) => {
        const span = b - a;
        const h = y1 - y0;
        if (span <= 0.02 || h <= 0.02) return;
        const shape = new THREE.PlaneGeometry(span, h);
        const uv = shape.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) * Math.max(.5, span / 2.4), uv.getY(i) * Math.max(.5, h / 2.8));
        }
        const mesh = new THREE.Mesh(shape, wallMaterial);
        mesh.rotation.y = rotY;
        const mid = (a + b) / 2;
        const my = baseY + (y0 + y1) / 2;
        if (isNS) mesh.position.set(mid, my, fixed);
        else mesh.position.set(fixed, my, mid);
        this.group.add(mesh);
        walls.push(mesh);
      };

      let cursor = start;
      for (const op of sideOps) {
        if (op.from > cursor) addPanel(cursor, op.from, 0, height);
        if (op.top < height) addPanel(op.from, op.to, op.top, height);
        if ((op.bottom || 0) > 0) addPanel(op.from, op.to, 0, op.bottom);
        cursor = Math.max(cursor, op.to);
      }
      if (cursor < end) addPanel(cursor, end, 0, height);
    };

    buildSide('N');
    buildSide('S');
    buildSide('W');
    buildSide('E');
    if (walls.length) this.occluders.push(combineRigidMeshes(walls));
  }

  _addCeilingLamp(x, ceilY, z, dayInt = 18.0, nightInt = 8.0, color = 0xffe9be, dist = 14.5, isOfficeMain = false) {
    const housing = this._box(x, ceilY - 0.05, z, 1.45, 0.08, 0.28, this.mats.darkMetal);
    const tube = this._box(x, ceilY - 0.10, z, 1.32, 0.04, 0.16, this.mats.fluorOn);
    const light = new THREE.PointLight(color, dayInt, dist, 0.95);
    light.position.set(x, ceilY - 0.40, z);
    this.group.add(light);

    const rec = { housing, tube, light, dayIntensity: dayInt, nightIntensity: nightInt };
    this.dayFixtures.push(rec);
    if (isOfficeMain) this.nightControls.officeLights.push(rec);
    return rec;
  }

  /**
   * Builds a clean 4-piece framed architectural window seated flush inward on a wall
   * with zero backing-box wall clipping and zero z-fighting.
   */
  _addWindow(x, y, z, w, h, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const f = 0.08;   // Frame bar thickness
    const d = 0.07;   // Frame projection inward into room (+Z local)
    const mat = this.mats.darkWood;

    // 4-piece hollow perimeter casing (protrudes cleanly inward: local Z in [0.005 .. 0.075])
    this._box(0,  h / 2 + f / 2, d / 2 + 0.005, w + f * 2, f, d, mat, g);           // Top header
    this._box(0, -h / 2 - f / 2, d / 2 + 0.015, w + f * 2 + 0.08, f, d + 0.04, mat, g); // Protruding sill
    this._box(-w / 2 - f / 2, 0, d / 2 + 0.005, f, h, d, mat, g);                   // Left jamb
    this._box( w / 2 + f / 2, 0, d / 2 + 0.005, f, h, d, mat, g);                   // Right jamb

    // Recessed glass pane cleanly offset forward from the wall plane (no z-fighting!)
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mats.windowMat);
    pane.position.z = 0.028;
    g.add(pane);

    // Interior sash mullions seated cleanly in front of glass
    this._box(0, 0, 0.046, w, 0.04, 0.028, mat, g);
    this._box(0, 0, 0.046, 0.04, h, 0.028, mat, g);
    this.group.add(g);
  }

  _addWorkstation(x, baseY, z, rotY = 0, floor = 1, addCollision = true, opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;
    g.userData.fixedFurniture = true;
    // Desk top & legs
    this._box(0, 0.74, 0, 1.55, 0.07, 0.78, this.mats.deskWood, g);
    this._box(-0.70, 0.37, 0, 0.08, 0.74, 0.72, this.mats.darkMetal, g);
    this._box( 0.62, 0.37, 0, 0.28, 0.74, 0.72, this.mats.beigePlastic, g); // Desk drawer pedestal
    // Subtle drawer pulls
    this._box(0.62, 0.56, 0.37, 0.14, 0.025, 0.025, this.mats.darkMetal, g);
    this._box(0.62, 0.34, 0.37, 0.14, 0.025, 0.025, this.mats.darkMetal, g);
    // Retro CRT PC monitor + keyboard + mouse + mousepad + tower
    this._box(0, 1.00, -0.16, 0.48, 0.42, 0.40, this.mats.beigePlastic, g);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.30), this.mats.pcScreen);
    scr.position.set(0, 1.01, 0.045);
    g.add(scr);
    const task = nightTasks.find(item => item.x === x && item.z === z && floor === 1);
    if (task) {
      this.props.taskScreens ??= {};
      this.props.taskScreens[task.id] = scr;
    }
    this._box(0, 0.795, 0.17, 0.44, 0.032, 0.15, this.mats.whitePlastic, g);
    // Mousepad & early-2000s mouse beside keyboard
    this._box(0.34, 0.78, 0.18, 0.19, 0.008, 0.21, createPS1Material({ color: opts.padColor || 0x1e3848 }), g);
    this._box(0.34, 0.796, 0.18, 0.062, 0.024, 0.098, this.mats.beigePlastic, g);
    this._box(-0.52, 0.96, -0.14, 0.18, 0.38, 0.38, this.mats.beigePlastic, g);

    // Subtle dark power/data cables trailing neatly behind monitor down to floor
    this._box(-0.18, 0.54, -0.37, 0.018, 0.44, 0.018, this.mats.blackVoid, g);
    this._box(-0.32, 0.42, -0.37, 0.015, 0.68, 0.015, this.mats.darkMetal, g);
    this._box(-0.24, 0.03, -0.34, 0.28, 0.04, 0.09, this.mats.whitePlastic, g); // Floor power strip!

    // Individualized occupied-workplace clutter (papers, open folders, coffee cup, water bottle, pen cup)
    const paperMat = createPS1Material({ color: 0xebe6d6 });
    const folderMat = createPS1Material({ color: opts.folderColor || 0xc49c56 });
    const mugMat = createPS1Material({ color: opts.mugColor || 0xa83232 });
    const bottleMat = createPS1Material({ color: 0x6ba6c8, transparent: true, opacity: 0.72 });

    // Scattered papers & open manila folder
    const p1 = this._box(0.46, 0.782, -0.10, 0.22, 0.008, 0.28, folderMat, g);
    p1.rotation.y = opts.paperYaw ?? 0.22;
    const p2 = this._box(0.42, 0.790, -0.08, 0.19, 0.006, 0.24, paperMat, g);
    p2.rotation.y = (opts.paperYaw ?? 0.22) - 0.18;
    if (opts.messy) {
      const p3 = this._box(-0.34, 0.782, 0.18, 0.20, 0.007, 0.26, paperMat, g);
      p3.rotation.y = -0.36;
      const sticky = this._box(0.21, 1.07, 0.048, 0.06, 0.06, 0.006, createPS1Material({ color: 0xf2df68 }), g);
      sticky.rotation.z = 0.08;
    }

    // Coffee mug or tall water bottle (varied per employee!)
    if (opts.hasBottle) {
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.20, 7), bottleMat);
      bot.position.set(0.58, 0.875, 0.16);
      g.add(bot);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6), this.mats.whitePlastic);
      cap.position.set(0.58, 0.99, 0.16);
      g.add(cap);
    } else {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.10, 7), mugMat);
      mug.position.set(0.56, 0.825, 0.12);
      g.add(mug);
    }

    // Small pen cup & stacked binder / personal accessory on left side
    const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.095, 6), this.mats.darkMetal);
    penCup.position.set(-0.34, 0.82, -0.22);
    g.add(penCup);
    if (opts.personal === 'binders') {
      this._box(-0.62, 0.86, 0.18, 0.06, 0.24, 0.24, createPS1Material({ color: 0x2c4a6b }), g);
      this._box(-0.55, 0.86, 0.18, 0.06, 0.24, 0.24, createPS1Material({ color: 0x7a342c }), g);
    } else if (opts.personal === 'switch') {
      // Kai's spare desktop network switch w/ tiny green status LED!
      this._box(-0.56, 0.80, 0.18, 0.22, 0.05, 0.14, this.mats.darkMetal, g);
      this._box(-0.56, 0.80, 0.255, 0.14, 0.015, 0.01, createPS1Material({ color: 0x4ae064, emissive: 0x24a83b, emissiveIntensity: 0.7 }), g);
    } else if (opts.personal === 'lamp') {
      // Classic hinged banker/office desk lamp
      this._box(0.56, 0.79, -0.24, 0.14, 0.025, 0.14, this.mats.darkMetal, g);
      this._box(0.56, 0.96, -0.26, 0.024, 0.34, 0.024, this.mats.darkMetal, g);
      const shade = this._box(0.50, 1.12, -0.22, 0.18, 0.07, 0.12, createPS1Material({ color: 0x2b6e44 }), g);
      shade.rotation.z = 0.22;
    } else if (opts.personal === 'thermos') {
      const th = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.24, 7), createPS1Material({ color: 0x3b634a }));
      th.position.set(-0.56, 0.895, 0.18);
      g.add(th);
    }

    // Rolling office chair with subtly varied angle & tuck depth per desk!
    const chair = new THREE.Group();
    chair.position.set(opts.chairX ?? 0, 0, opts.chairZ ?? 0.56);
    chair.rotation.y = opts.chairYaw ?? 0;
    this._box(0, 0.46, 0, 0.48, 0.07, 0.48, this.mats.chairFabric, chair);
    this._box(0, 0.78, 0.22, 0.46, 0.56, 0.08, this.mats.chairFabric, chair);
    this._box(0, 0.23, 0, 0.08, 0.46, 0.08, this.mats.darkMetal, chair);
    chair.userData.fixedFurniture = true;
    // 4-star rolling base legs
    this._box(0, 0.04, 0, 0.48, 0.04, 0.06, this.mats.darkMetal, chair);
    this._box(0, 0.04, 0, 0.06, 0.04, 0.48, this.mats.darkMetal, chair);
    g.add(chair);
    this.group.add(g);

    if (addCollision) {
      const halfW = Math.abs(Math.cos(rotY)) * 0.78 + Math.abs(Math.sin(rotY)) * 0.55;
      const halfD = Math.abs(Math.sin(rotY)) * 0.78 + Math.abs(Math.cos(rotY)) * 0.55;
      this._addObstacle(floor, x - halfW, x + halfW, z - halfD, z + halfD);
    }
  }

  _addBed(x, baseY, z, rotY = 0, duvetMat = this.mats.bedBlue, floor = 2) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;
    this._box(0, 0.24, 0, 1.35, 0.34, 2.05, this.mats.darkWood, g);
    this._box(0, 0.46, 0.15, 1.26, 0.24, 1.65, duvetMat, g);
    this._box(0, 0.44, -0.78, 1.26, 0.20, 0.42, this.mats.pillow, g);
    this._box(0, 0.62, -0.76, 0.96, 0.14, 0.34, this.mats.pillow, g);
    this._box(0, 0.60, -1.02, 1.38, 0.92, 0.10, this.mats.darkWood, g); // Headboard
    this.group.add(g);

    const hw = Math.abs(Math.cos(rotY)) * 0.68 + Math.abs(Math.sin(rotY)) * 1.04;
    const hd = Math.abs(Math.sin(rotY)) * 0.68 + Math.abs(Math.cos(rotY)) * 1.04;
    this._addObstacle(floor, x - hw, x + hw, z - hd, z + hd);
  }

  _initLighting() {
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.Fog(0x000000, 1.6, 6.2);
    this.hemiLight = new THREE.HemisphereLight(0x52649a, 0x261f1a, 0.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 0.0);
    this.sunLight.position.set(14, 22, 18);
    this.scene.add(this.sunLight);

    // Dedicated low-light IR CCTV camera illuminator (active ONLY during Night Shift CCTV frames!)
    this.nightControls.cctvIrLight = new THREE.PointLight(0xaad8be, 0.0, 24.0, 1.1);
    this.scene.add(this.nightControls.cctvIrLight);
  }

  /**
   * Switches the EXACT same 3D two-storey building between bright DAY SHIFT,
   * genuinely pitch-black NIGHT SHIFT, or calm bright neutral DEVELOPER TESTING MODE!
   */
  setTimeOfDay(mode) {
    this.isDayMode = (mode === 'day');
    this.isDevMode = (mode === 'dev');
    if (this.christmasGroup) this.christmasGroup.visible = this.isDayMode;
    if (this.nightControls.cctvIrLight) this.nightControls.cctvIrLight.intensity = 0;

    if (this.isDayMode) {
      // Relaxed ~7:00 PM Evening Shift holiday office lighting (warm interior workplace, dusk outside windows!)
      this.scene.background.setHex(0x1b2740);
      this.scene.fog.color.setHex(0x28344c);
      this.scene.fog.near = 22.0;
      this.scene.fog.far = 68.0;
      this.hemiLight.color.setHex(0xfff0d8);
      this.hemiLight.groundColor.setHex(0x6b5c50);
      this.hemiLight.intensity = 1.08;
      this.sunLight.intensity = 0.32;

      for (const f of this.dayFixtures) {
        f.light.intensity = f.dayIntensity * 0.60;
        f.tube.material = this.mats.fluorOn;
      }
      for (const vl of this.nightControls.ventLights) vl.light.intensity = vl.baseIntensity;
      for (const cl of this.props.christmasLights) cl.light.intensity = cl.baseIntensity;
      if (this.nightControls.deskCrtLight) this.nightControls.deskCrtLight.intensity = 4.5;
      for (const dm of this.nightDimMats) dm.mat.emissiveIntensity = dm.dayEmissive;

      this.mats.windowMat.color.setHex(0x3a547c);
      this.mats.windowMat.emissive.setHex(0x263b5e);
      this.mats.windowMat.emissiveIntensity = 0.72;
    } else if (this.isDevMode) {
      // Calm, bright, non-scary neutral developer inspection lighting across both floors!
      this.scene.background.setHex(0x28323c);
      this.scene.fog.color.setHex(0x28323c);
      this.scene.fog.near = 35.0;
      this.scene.fog.far = 95.0;
      this.hemiLight.color.setHex(0xd8e6f2);
      this.hemiLight.groundColor.setHex(0x626a70);
      this.hemiLight.intensity = 1.35;
      this.sunLight.intensity = 0.35;

      for (const f of this.dayFixtures) {
        f.light.intensity = f.dayIntensity * 0.48;
        f.tube.material = this.mats.fluorOn;
      }
      for (const vl of this.nightControls.ventLights) vl.light.intensity = vl.baseIntensity;
      for (const cl of this.props.christmasLights) cl.light.intensity = 0;
      if (this.nightControls.deskCrtLight) this.nightControls.deskCrtLight.intensity = 3.5;
      for (const dm of this.nightDimMats) dm.mat.emissiveIntensity = dm.dayEmissive;

      this.mats.windowMat.color.setHex(0x526b82);
      this.mats.windowMat.emissive.setHex(0x3a5268);
      this.mats.windowMat.emissiveIntensity = 0.50;
    } else {
      // CLASSIC FNAF NIGHT SHIFT: Security Room lit inside; ALL exterior building lights OFF & pitch black!
      this.scene.background.setHex(0x000000);
      this.scene.fog.color.setHex(0x000000);
      this.scene.fog.near = 3.2;
      this.scene.fog.far = 9.0;
      this.hemiLight.color.setHex(0x10141c);
      this.hemiLight.groundColor.setHex(0x08080a);
      this.hemiLight.intensity = 0.0; // Genuine zero ambient fill outside!
      this.sunLight.intensity = 0.0;

      for (const f of this.dayFixtures) {
        f.light.intensity = 0.0;
        f.tube.material = this.mats.fluorOff;
      }
      for (const vl of this.nightControls.ventLights) vl.light.intensity = 0.0;
      for (const cl of this.props.christmasLights) cl.light.intensity = 0.0;
      if (this.nightControls.deskCrtLight) this.nightControls.deskCrtLight.intensity = 4.0;
      for (const dm of this.nightDimMats) dm.mat.emissiveIntensity = 0.0;

      // Windows completely dark & unlit — never outline distant rooms!
      this.mats.windowMat.color.setHex(0x020305);
      this.mats.windowMat.emissive.setHex(0x000000);
      this.mats.windowMat.emissiveIntensity = 0.0;
    }
  }

  /**
   * Temporarily engages low-light IR CCTV illumination strictly for CCTV camera render frames
   * during Night Shift, then immediately restores genuine pitch-black darkness for first-person view!
   */
  setCCTVRenderMode(active, camPos = null) {
    if (this.isDayMode || this.isDevMode) return;
    if (active && camPos) {
      // Position low-light IR illuminator slightly below ceiling so ceiling tiles don't blow out!
      this.nightControls.cctvIrLight.position.set(camPos.x, camPos.y - 0.55, camPos.z);
      this.nightControls.cctvIrLight.intensity = 15.0;
      this.hemiLight.color.setHex(0x8ab89f);
      this.hemiLight.groundColor.setHex(0x283630);
      this.hemiLight.intensity = 0.44;
      this.scene.background.setHex(0x030605);
      this.scene.fog.color.setHex(0x030605);
      this.scene.fog.near = 3.5;
      this.scene.fog.far = 23.0;
    } else {
      this.nightControls.cctvIrLight.intensity = 0.0;
      this.hemiLight.intensity = 0.0;
      this.scene.background.setHex(0x000000);
      this.scene.fog.color.setHex(0x000000);
      this.scene.fog.near = 3.2;
      this.scene.fog.far = 9.0;
    }
  }

  /**
   * Returns all opaque meshes currently blocking 3D line-of-sight (walls + any closed doors).
   */
  getActiveOccluders(doorsState) {
    const list = this.occluders.slice();
    if (doorsState?.northClosed && this.doors.northMesh) list.push(this.doors.northMesh);
    if (doorsState?.eastClosed  && this.doors.eastMesh)  list.push(this.doors.eastMesh);
    if (doorsState?.ventClosed  && this.doors.ventMesh)  list.push(this.doors.ventMesh);
    if (doorsState?.bathClosed  && this.doors.bathPivot) list.push(this.doors.bathPivot);
    return list;
  }

  // =========================================================================
  // GROUND FLOOR (1F — LATE-NIGHT OFFICE WORKPLACE)
  // =========================================================================
  _buildFloor1() {
    const H = GAME_CONFIG.FLOOR1_CEIL;

    // 1. BACK ROOM (Maintenance, Servers, HVAC — Top-Center: X -4.6..4.6, Z -15.2..-10.4)
    this._makeRoomBox(-4.6, 4.6, -15.2, -10.4, 0, H, this.tex.industrialFloor, this.tex.cinderblock, this.tex.acousticCeiling, [
      { side: 'S', from: -1.2, to: 1.2, bottom: 0, top: 2.55 },
    ]);
    this._addCeilingLamp(0, H, -12.8, 18, 9, 0x9ec4ff, 13);
    const panel = new THREE.Group();
    panel.position.set(0, 1.35, -15.6);
    this._box(0, 0, 0, .84, 1, .22, this.mats.electrical, panel);
    this._box(0, 0, .13, .55, .15, .06, this.mats.redValve, panel);
    this.group.add(panel);
    this.props.mainFuse = panel;
    panel.visible = false;
    for (const item of nightTasks) {
      this.interactables.push({ id: item.id, name: item.name.toUpperCase() + ' [E]',
        pos: new THREE.Vector3(item.x, 1.2, item.z), floor: 1, radius: 2.2,
        nightOnly: true, teamTask: true });
    }
    // Server racks & vibrating HVAC cooler compressor!
    this._box(-3.6, 1.2, -14.5, 1.3, 2.4, 0.85, this.mats.darkMetal);
    this._box(-2.0, 1.2, -14.5, 1.3, 2.4, 0.85, this.mats.electrical);
    const comp = new THREE.Group();
    comp.position.set(3.2, 0, -13.0);
    this._box(0, 1.05, 0, 1.8, 2.1, 2.2, this.mats.lightMetal, comp);
    this._box(-0.92, 1.25, 0, 0.08, 1.1, 1.3, this.mats.darkMetal, comp);
    this.group.add(comp);
    this.props.coolerUnit = comp;
    this.props.coolerBasePos.copy(comp.position);
    this._addObstacle(1, 2.2, 4.3, -14.2, -11.8);
    this._addObstacle(1, -4.4, -1.2, -15.1, -13.9);
    this.nightControls.coolerBeacon = new THREE.PointLight(0xff3828, 3.0, 7.0, 1.1);
    this.nightControls.coolerBeacon.position.set(2.0, 2.2, -13.0);
    this.group.add(this.nightControls.coolerBeacon);
    // Maintenance workbench with inspectable HVAC Log
    this._box(2.8, 0.45, -14.5, 2.1, 0.90, 0.85, this.mats.deskWood);
    this._box(2.8, 0.94, -14.4, 0.42, 0.06, 0.34, this.mats.whitePlastic);

    // 2. MAIN HALL (Open Office Workspace & Reception — T-Shaped Central Hub)
    // Upper wide hall: X -9.0..9.0, Z -10.4..-3.0
    this._makeRoomBox(-9.0, 9.0, -10.4, -3.0, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'N', from: -1.2, to: 1.2, bottom: 0, top: 2.55 },  // Back Room
      { side: 'W', from: -8.4, to: -6.4, bottom: 0, top: 2.55 }, // Storage
      { side: 'W', from: -4.6, to: -3.0, bottom: 0, top: 2.65 }, // West Corridor
      { side: 'E', from: -8.4, to: -6.4, bottom: 0, top: 2.55 }, // Kitchen
      { side: 'E', from: -4.6, to: -3.0, bottom: 0, top: 2.65 }, // East Corridor
      { side: 'S', from: -5.2, to: 5.2, bottom: 0, top: H },     // Open to Lower Main Hall
    ]);
    // Lower Central Lobby: X -5.2..5.2, Z -3.0..+3.6
    this._makeRoomBox(-5.2, 5.2, -3.0, 3.6, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'N', from: -5.2, to: 5.2, bottom: 0, top: H },
      { side: 'W', from:  0.0, to: 2.4, bottom: 0, top: 2.55 },  // SW Vestibule -> Office East Door
      { side: 'E', from:  0.0, to: 2.4, bottom: 0, top: 2.55 },  // SE Vestibule -> Party Room West Door
      { side: 'S', from: -4.4, to: -2.0, bottom: 0, top: 2.85 }, // West Stair-flank Entrance Passage
      { side: 'S', from:  2.0, to:  4.4, bottom: 0, top: 2.85 }, // East Stair-flank Entrance Passage
    ]);

    this._addCeilingLamp(-4.5, H, -6.8, 22, 9.0, 0xffe8c0, 16);
    this._addCeilingLamp( 4.5, H, -6.8, 22, 7.5, 0xffe8c0, 16);
    this._addCeilingLamp( 0.0, H, -0.5, 22, 8.5, 0xdbe6ff, 15);

    // Corporate "SHORNJAYS" Reception Sign on North Main Hall Wall
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.15), this.mats.shornjaysSign);
    sign.position.set(3.2, 2.2, -10.35);
    this.group.add(sign);

    // Believable Individualized Open-Plan Office Workstations + Cubicle Partitions + Water Cooler!
    // Ellie's NW Desk (organized, binders, mug, slight chair angle)
    this._addWorkstation(-3.4, 0, -8.8, 0, 1, true, {
      chairYaw: 0.18, chairZ: 0.58, mugColor: 0x3b7a57, folderColor: 0xd0a85a, personal: 'binders', messy: false,
    });
    // Kai's NE Desk (IT network switch, water bottle, messy sticky notes, angled chair)
    this._addWorkstation( 3.4, 0, -8.8, 0, 1, true, {
      chairYaw: -0.26, chairZ: 0.62, padColor: 0x2a3444, hasBottle: true, personal: 'switch', messy: true, paperYaw: -0.35,
    });
    this._box(-3.4, 0.72, -9.4, 1.7, 1.44, 0.08, this.mats.cubicleWall);
    this._box( 3.4, 0.72, -9.4, 1.7, 1.44, 0.08, this.mats.cubicleWall);
    // Tom's SW Desk (thermos, slightly pushed-back chair, messy folders)
    this._addWorkstation(-3.8, 0, -4.8, Math.PI, 1, true, {
      chairYaw: 0.34, chairZ: 0.64, mugColor: 0x8f3832, personal: 'thermos', messy: true, paperYaw: 0.42,
    });
    // Priya's SE Desk (banker lamp, neat folders, mug)
    this._addWorkstation( 3.8, 0, -4.8, Math.PI, 1, true, {
      chairYaw: -0.15, chairZ: 0.54, mugColor: 0xc28a38, folderColor: 0x5c7ea0, personal: 'lamp', messy: false,
    });
    // Water Cooler & Potted Office Plants
    this._box(-8.4, 0.52, -9.6, 0.48, 1.04, 0.48, this.mats.whitePlastic);
    this._box(-8.4, 1.25, -9.6, 0.36, 0.44, 0.36, this.mats.glassPane);
    this._box( 8.3, 0.30, -9.6, 0.44, 0.56, 0.44, this.mats.potBrown);
    this._box( 8.3, 0.85, -9.6, 0.62, 0.72, 0.62, this.mats.plantGreen);

    // 3. STORAGE / SUPPLY ROOM (Top-Left 1F: X -16.0..-9.0, Z -10.4..-4.6)
    this._makeRoomBox(-16.0, -9.0, -10.4, -4.6, 0, H, this.tex.industrialFloor, this.tex.cinderblock, this.tex.acousticCeiling, [
      { side: 'E', from: -8.4, to: -6.4, bottom: 0, top: 2.55 },
    ]);
    this._addCeilingLamp(-12.5, H, -7.5, 16, 7.0, 0xffe0a8, 12);
    // Storage metal racks & banker boxes
    for (const sz of [-9.7, -5.3]) {
      this._box(-13.2, 1.1, sz, 3.8, 2.2, 0.75, this.mats.darkMetal);
      this._box(-14.2, 0.55, sz, 0.62, 0.56, 0.62, this.mats.crate);
      this._box(-12.2, 1.45, sz, 0.62, 0.56, 0.62, this.mats.crate);
      this._addObstacle(1, -15.2, -11.2, sz - 0.45, sz + 0.45);
    }

    // 4. KITCHEN / KITCHENETTE & BREAK ROOM (Top-Right 1F: X +9.0..+16.0, Z -10.4..-4.6)
    this._makeRoomBox(9.0, 16.0, -10.4, -4.6, 0, H, this.tex.kitchenTile, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'W', from: -8.4, to: -6.4, bottom: 0, top: 2.55 },
    ]);
    this._addCeilingLamp(12.5, H, -7.5, 20, 8.5, 0xfff0d0, 13);
    // Kitchenette cabinets, counter, sink, coffee machine, microwave, office fridge, break table!
    this._box(12.6, 0.45, -9.85, 5.4, 0.90, 0.85, this.mats.deskWood);
    this._box(12.6, 0.94, -9.85, 5.5, 0.08, 0.92, this.mats.whitePlastic);
    this._box(11.4, 1.18, -9.85, 0.65, 0.42, 0.48, this.mats.darkMetal); // Microwave
    this._box(13.2, 1.15, -9.85, 0.34, 0.38, 0.34, this.mats.blackVoid); // Coffee maker
    // Kitchen Food-Prep Station (Wooden Cutting Board + Knife Prop for Davud's Kitchen Routine!)
    this._box(12.3, 1.00, -9.65, 0.52, 0.04, 0.36, this.mats.warmWood);
    this._box(12.42, 1.03, -9.62, 0.24, 0.02, 0.05, this.mats.lightMetal);
    this._box(12.26, 1.03, -9.62, 0.11, 0.03, 0.04, this.mats.blackVoid);
    this._box(15.3, 1.05, -9.6, 0.95, 2.1, 0.92, this.mats.whitePlastic); // Office Fridge!
    this._addObstacle(1, 9.8, 15.9, -10.35, -9.1);
    // Break Room table & chairs
    this._box(13.2, 0.72, -6.2, 1.7, 0.08, 1.05, this.mats.deskWood);
    this._box(13.2, 0.36, -6.2, 0.16, 0.72, 0.16, this.mats.darkMetal);
    this._addObstacle(1, 12.2, 14.2, -6.9, -5.5);

    // 5. WEST CORRIDOR & SW VESTIBULE (Approaches to Security Office!)
    this._makeRoomBox(-16.0, -9.0, -4.6, -2.4, 0, H, this.tex.industrialFloor, this.tex.cinderblock, this.tex.acousticCeiling, [
      { side: 'E', from: -4.6, to: -3.0, bottom: 0, top: 2.65 },
      { side: 'S', from: -12.2, to: -10.2, bottom: 0, top: 2.50 }, // Security Office North Door
      { side: 'S', from: -9.8, to: -8.2, bottom: 1.05, top: 2.25 }, // Observation Window
    ]);
    this._makeRoomBox(-7.4, -5.2, -2.4, 3.6, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'E', from: 0.0, to: 2.4, bottom: 0, top: 2.55 },
      { side: 'W', from: 0.2, to: 2.2, bottom: 0, top: 2.50 },      // Security Office East Door
      { side: 'W', from: 2.6, to: 4.2, bottom: 1.05, top: 2.25 },   // Observation Window
    ]);
    this._addCeilingLamp(-12.5, H, -3.5, 14, 4.5, 0xb8cced, 10);

    // 6. SECURITY OFFICE / WORK SPACE (Bottom-Left 1F: X -16.0..-7.4, Z -2.4..+6.4)
    this._makeRoomBox(-16.0, -7.4, -2.4, 6.4, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'N', from: -12.2, to: -10.2, bottom: 0, top: 2.50 }, // North Security Door
      { side: 'N', from: -9.8,  to: -8.2,  bottom: 1.05, top: 2.25 }, // North Observation Window
      { side: 'E', from:  0.2,  to:  2.2,  bottom: 0, top: 2.50 }, // East Security Door
      { side: 'E', from:  2.6,  to:  4.2,  bottom: 1.05, top: 2.25 }, // East Observation Window
      { side: 'W', from: -1.6,  to: -0.2,  bottom: 0, top: GAME_CONFIG.VENT_CEIL }, // West Physical Vent Hatch!
    ]);

    // Warm interior Security Office lighting (illuminates the Security Room clearly while exterior corridors stay pitch black!)
    this._addCeilingLamp(-12.4, H, 1.8, 22, 20.0, 0xffe2a4, 7.6, true);
    this._addCeilingLamp(-10.2, H, 4.0, 18, 14.0, 0xdbe6ff, 6.6, true);
    // Properly flush-seated Security Office South Window (no wall clipping!)
    this._addWindow(-11.2, 1.85, 6.40, 2.4, 1.35, Math.PI);

    this.nightControls.officeWarning = new THREE.PointLight(0xff2c1a, 0, 12, 1.3);
    this.nightControls.officeWarning.position.set(-11.5, 2.9, 1.5);
    this.group.add(this.nightControls.officeWarning);

    // Security Desk Console (Centered in Security Office facing North/East!)
    this._box(-11.8, 0.45, 2.2, 3.2, 0.90, 0.95, this.mats.deskWood);
    this._addObstacle(1, -13.5, -10.1, 1.65, 2.75);

    // Physical Early-2000s Desktop Security Computer (Windows XS Workstation on Desk!)
    // Desk top sits at Y = 0.90, front faces -Z toward the security guard.
    const pcGroup = new THREE.Group();
    pcGroup.position.set(-11.80, 0.90, 2.22);
    this.group.add(pcGroup);

    const bezelShade = createPS1Material({ color: 0xbcb6a6 });
    const darkCavity = createPS1Material({ color: 0x0b0f12 });

    // 1. Monitor weighted swivel stand & neck
    this._box(0, 0.02, 0.02, 0.40, 0.04, 0.34, bezelShade, pcGroup);
    this._box(0, 0.085, 0.02, 0.16, 0.10, 0.16, this.mats.beigePlastic, pcGroup);

    // 2. Sculpted CRT Monitor Frame (4 outer bezel rails framing a physically recessed glass screen!)
    // Outer bezel spans X: -0.32..+0.32, Y: 0.13..0.63, Z: -0.18..+0.02
    this._box( 0.00, 0.60, -0.08, 0.64, 0.065, 0.20, this.mats.beigePlastic, pcGroup); // Top bezel
    this._box( 0.00, 0.17, -0.08, 0.64, 0.085, 0.20, this.mats.beigePlastic, pcGroup); // Bottom chin bezel
    this._box(-0.285, 0.385, -0.08, 0.07, 0.37, 0.20, this.mats.beigePlastic, pcGroup); // Left bezel
    this._box( 0.285, 0.385, -0.08, 0.07, 0.37, 0.20, this.mats.beigePlastic, pcGroup); // Right bezel
    this._box( 0.00, 0.385, -0.02, 0.54, 0.40, 0.12, darkCavity, pcGroup);              // Recessed cavity backing
    // Tapered rear CRT cathode-tube shell + rear ventilation housing
    this._box( 0.00, 0.39,  0.14, 0.50, 0.40, 0.22, bezelShade, pcGroup);
    this._box( 0.00, 0.39,  0.29, 0.34, 0.30, 0.12, this.mats.beigePlastic, pcGroup);

    // Front power button + status LED on lower bezel chin
    this._box(-0.22, 0.165, -0.184, 0.042, 0.026, 0.015, this.mats.darkMetal, pcGroup);
    this.props.pcPowerLedMat = createPS1Material({ color: 0x4ee86c, emissive: 0x3ad658, emissiveIntensity: 0.95 });
    this._box(-0.175, 0.165, -0.184, 0.018, 0.014, 0.012, this.props.pcPowerLedMat, pcGroup);

    // Recessed live CRT Screen Canvas displaying Windows XS desktop!
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 128; mCanvas.height = 96;
    const mCtx = mCanvas.getContext('2d');
    const mTex = new THREE.CanvasTexture(mCanvas);
    mTex.colorSpace = THREE.SRGBColorSpace;
    mTex.magFilter = THREE.NearestFilter; mTex.minFilter = THREE.NearestFilter; mTex.generateMipmaps = false;
    this.props.deskMonitorCtx = mCtx;
    this.props.deskMonitorTex = mTex;
    this.props.deskMonitorMat = createPS1Material({
      map: mTex,
      emissive: 0xffffff,
      emissiveMap: mTex,
      emissiveIntensity: 0.92,
    });
    const mScr = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.35), this.props.deskMonitorMat);
    mScr.position.set(0, 0.39, -0.162);
    mScr.rotation.y = Math.PI;
    pcGroup.add(mScr);

    // 3. Early-2000s Beige Desktop Mini-Tower standing right beside the CRT monitor!
    this._box(0.58, 0.225, 0.06, 0.22, 0.45, 0.44, this.mats.beigePlastic, pcGroup);
    this._box(0.58, 0.38, -0.164, 0.17, 0.042, 0.012, bezelShade, pcGroup);      // CD-ROM tray
    this._box(0.58, 0.31, -0.164, 0.12, 0.014, 0.012, this.mats.darkMetal, pcGroup); // 3.5" floppy slot
    this._box(0.53, 0.12, -0.164, 0.036, 0.036, 0.014, this.mats.darkMetal, pcGroup); // Tower power switch
    this.props.pcHddLedMat = createPS1Material({ color: 0xf0a838, emissive: 0xd98a1c, emissiveIntensity: 0.7 });
    this._box(0.61, 0.12, -0.164, 0.016, 0.012, 0.012, this.props.pcHddLedMat, pcGroup);

    // 4. Angled Retro Mechanical Keyboard with crisp pixel keycap texture!
    const kbTex = makeCanvasTexture(64, 24, (ctx, w, h) => {
      ctx.fillStyle = '#c8c2b0';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#8b8577';
      ctx.fillRect(2, 2, w - 4, h - 4);
      // Key rows
      for (let ry = 4; ry <= 16; ry += 4) {
        for (let rx = 4; rx <= 56; rx += 4) {
          if (ry === 16 && rx >= 16 && rx <= 36) continue;
          ctx.fillStyle = '#e6e1d4';
          ctx.fillRect(rx, ry, 3, 3);
        }
      }
      // Spacebar
      ctx.fillStyle = '#e6e1d4';
      ctx.fillRect(16, 16, 22, 3);
    });
    const kbMat = createPS1Material({ map: kbTex });
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.04, 0.018, -0.35);
    kbGroup.rotation.x = 0.08;
    const kbBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.028, 0.175), this.mats.beigePlastic);
    const kbTop = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.155), kbMat);
    kbTop.rotation.x = -Math.PI / 2;
    kbTop.position.y = 0.015;
    kbGroup.add(kbBody, kbTop);
    pcGroup.add(kbGroup);

    // 5. Mousepad, Contoured Early-2000s Mouse & Rear Cord (right-handed guard layout!)
    this._box(-0.38, 0.005, -0.34, 0.21, 0.008, 0.23, createPS1Material({ color: 0x1e3842 }), pcGroup);
    const mouseBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.108), this.mats.beigePlastic);
    mouseBody.position.set(-0.38, 0.022, -0.34);
    const mouseSeam = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.006, 0.006), this.mats.darkMetal);
    mouseSeam.position.set(-0.38, 0.036, -0.31);
    const mouseCord = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.008, 0.24), this.mats.darkMetal);
    mouseCord.position.set(-0.38, 0.008, -0.17);
    pcGroup.add(mouseBody, mouseSeam, mouseCord);

    // Draw initial Windows XS desktop onto CRT monitor immediately from frame 0!
    this._redrawDeskMonitor({ pcActive: false, activeCamCode: '1F-01' }, 0);

    // Real CRT Screen Glow illuminating the security desk, keyboard & guard!
    const deskCrtLight = new THREE.PointLight(0x5288d8, 4.0, 4.8, 1.45);
    deskCrtLight.position.set(-11.80, 1.38, 1.56);
    this.group.add(deskCrtLight);
    this.nightControls.deskCrtLight = deskCrtLight;

    // Oscillating Desk Fan + Cooler Switch + Office Light Switch on Security Desk
    const fanG = new THREE.Group();
    fanG.position.set(-10.6, 1.25, 2.12);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.02), this.mats.pipeMetal);
      b.rotation.z = (i * Math.PI) / 2;
      fanG.add(b);
    }
    this.group.add(fanG);
    this.props.deskFan = fanG;

    this._box(-13.0, 1.05, 2.0, 0.36, 0.24, 0.16, this.mats.darkMetal);
    this.props.buttonMats.cooler = createPS1Material({ color: 0x352020, emissive: 0x220000 });
    this._box(-13.0, 1.08, 1.91, 0.14, 0.10, 0.04, this.props.buttonMats.cooler);

    this._box(-10.5, 1.05, 2.0, 0.32, 0.22, 0.14, this.mats.darkMetal);
    this.props.buttonMats.officeLight = createPS1Material({ color: 0xffe494, emissive: 0xffc44d });
    this._box(-10.5, 1.08, 1.92, 0.12, 0.10, 0.04, this.props.buttonMats.officeLight);

    // Live 3D Wall Temperature & System Status Display Board + Corkboard on West/South Office Walls
    const sbCanvas = document.createElement('canvas');
    sbCanvas.width = 128; sbCanvas.height = 64;
    this.props.statusBoardCtx = sbCanvas.getContext('2d');
    const sbTex = new THREE.CanvasTexture(sbCanvas);
    sbTex.magFilter = THREE.NearestFilter; sbTex.minFilter = THREE.NearestFilter; sbTex.generateMipmaps = false;
    this.props.statusBoardTex = sbTex;
    this._box(-15.94, 2.05, 2.2, 0.08, 1.08, 1.96, this.mats.darkMetal);
    const sbScr = new THREE.Mesh(
      new THREE.PlaneGeometry(1.86, 0.96),
      createPS1Material({ map: sbTex, emissive: 0xffffff, emissiveMap: sbTex, emissiveIntensity: 0.55 })
    );
    sbScr.rotation.y = Math.PI / 2;
    sbScr.position.set(-15.88, 2.05, 2.2);
    this.group.add(sbScr);

    // Office Fuse Box (South-West Wall)
    this._box(-15.88, 1.48, 4.4, 0.18, 0.84, 0.72, this.mats.electrical);
    this.props.systemLampMats.OFFICE_FUSES = createPS1Material({ color: 0x3ec454, emissive: 0x249c36 });
    this._box(-15.77, 1.82, 4.4, 0.04, 0.10, 0.20, this.props.systemLampMats.OFFICE_FUSES);

    // === HIDDEN DEVELOPER TESTING VAULT / SAFE (Security Office SW Corner, Code: 2568) ===
    const vaultBody = new THREE.Group();
    vaultBody.position.set(-14.7, 0.0, 5.88);
    this._box(0, 0.44, 0, 0.78, 0.88, 0.68, this.mats.darkMetal, vaultBody);
    this._box(0, 0.44, -0.28, 0.66, 0.74, 0.14, this.mats.blackVoid, vaultBody); // Recessed interior cavity
    // Hinged steel safe door (pivots cleanly open on left edge when unlocked!)
    const vaultPivot = new THREE.Group();
    vaultPivot.position.set(-0.34, 0.44, -0.35);
    this._box(0.34, 0, -0.02, 0.68, 0.76, 0.07, this.mats.lightMetal, vaultPivot);
    // Keypad plate & handle on front of safe door
    this._box(0.46, 0.08, -0.065, 0.18, 0.24, 0.03, this.mats.darkMetal, vaultPivot);
    this._box(0.20, -0.02, -0.075, 0.06, 0.18, 0.05, this.mats.brass, vaultPivot);
    this.props.vaultLedMat = createPS1Material({ color: 0xe8a530, emissive: 0xd48c1a, emissiveIntensity: 0.9 });
    this._box(0.46, 0.24, -0.068, 0.10, 0.05, 0.02, this.props.vaultLedMat, vaultPivot);
    vaultBody.add(vaultPivot);
    this.doors.vaultPivot = vaultPivot;
    this.group.add(vaultBody);
    this._addObstacle(1, -15.15, -14.25, 5.48, 6.35);

    // Security Office Retracting Roller-Shutter Blast Doors (NEVER rise above Y=2.84 — zero 2F floor poke-through!)
    // Helper: creates a top-anchored shutter panel inside a steel drum box so scale.y retracts cleanly!
    const makeShutter = (w, h, d, x, topY, z) => {
      // Overhead steel roller drum box strictly below 1F ceiling (topY .. topY+0.28 <= 2.84m!)
      this._box(x, topY + 0.14, z, Math.max(w, 0.24), 0.28, Math.max(d, 0.24), this.mats.darkMetal);
      const pivot = new THREE.Group();
      pivot.position.set(x, topY, z);
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate(0, -h / 2, 0); // Top edge anchored cleanly at local y=0!
      const mesh = new THREE.Mesh(geo, this.mats.blastDoor);
      pivot.add(mesh);
      this.group.add(pivot);
      return pivot;
    };

    // A) North Security Door (Z = -2.4, X = -12.2..-10.2)
    this._box(-12.28, 1.25, -2.4, 0.14, 2.52, 0.20, this.mats.darkMetal);
    this._box(-10.12, 1.25, -2.4, 0.14, 2.52, 0.20, this.mats.darkMetal);
    this.doors.northMesh = makeShutter(2.04, 2.50, 0.14, -11.2, 2.50, -2.42);
    const nGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), this.mats.glassPane);
    nGlass.position.set(-9.0, 1.65, -2.4);
    this.group.add(nGlass);

    this._box(-12.6, 1.40, -2.32, 0.24, 0.34, 0.10, this.mats.darkMetal);
    this.props.buttonMats.northDoor = createPS1Material({ color: 0x3b9646, emissive: 0x1e6625 });
    this._box(-12.6, 1.40, -2.26, 0.12, 0.16, 0.05, this.props.buttonMats.northDoor);

    this._box(-9.95, 1.40, -2.32, 0.24, 0.34, 0.10, this.mats.darkMetal);
    this.props.buttonMats.northLight = createPS1Material({ color: 0x8f7a38, emissive: 0x261e08 });
    this._box(-9.95, 1.40, -2.26, 0.12, 0.16, 0.05, this.props.buttonMats.northLight);

    this.nightControls.northDoorLight = new THREE.PointLight(0xffebc0, 0, 4.6, 1.6);
    this.nightControls.northDoorLight.position.set(-11.2, 2.35, -3.25);
    this.group.add(this.nightControls.northDoorLight);

    // B) East Security Door (X = -7.4, Z = +0.2..+2.2)
    this._box(-7.4, 1.25, 0.12, 0.20, 2.52, 0.14, this.mats.darkMetal);
    this._box(-7.4, 1.25, 2.28, 0.20, 2.52, 0.14, this.mats.darkMetal);
    this.doors.eastMesh = makeShutter(0.14, 2.50, 2.04, -7.38, 2.50, 1.2);
    const eGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), this.mats.glassPane);
    eGlass.rotation.y = -Math.PI / 2;
    eGlass.position.set(-7.4, 1.65, 3.4);
    this.group.add(eGlass);

    this._box(-7.48, 1.40, -0.18, 0.10, 0.34, 0.24, this.mats.darkMetal);
    this.props.buttonMats.eastDoor = createPS1Material({ color: 0x3b9646, emissive: 0x1e6625 });
    this._box(-7.54, 1.40, -0.18, 0.05, 0.16, 0.12, this.props.buttonMats.eastDoor);

    this._box(-7.48, 1.40, 2.45, 0.10, 0.34, 0.24, this.mats.darkMetal);
    this.props.buttonMats.eastLight = createPS1Material({ color: 0x8f7a38, emissive: 0x261e08 });
    this._box(-7.54, 1.40, 2.45, 0.05, 0.16, 0.12, this.props.buttonMats.eastLight);

    this.nightControls.eastDoorLight = new THREE.PointLight(0xffebc0, 0, 4.6, 1.6);
    this.nightControls.eastDoorLight.position.set(-6.45, 2.35, 1.2);
    this.group.add(this.nightControls.eastDoorLight);

    // C) West Wall Physical Vent Access Hatch (X = -16.0, Z = -1.6..-0.2)
    this._box(-15.96, 0.70, -1.66, 0.18, 1.44, 0.12, this.mats.darkMetal);
    this._box(-15.96, 0.70, -0.14, 0.18, 1.44, 0.12, this.mats.darkMetal);
    this.doors.ventMesh = makeShutter(0.10, GAME_CONFIG.VENT_CEIL, 1.46, -15.96, GAME_CONFIG.VENT_CEIL, -0.90);

    const vSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.48),
      this._makeSignMat('WEST VENT DUCT', 'WALK IN TO CRAWL')
    );
    vSign.rotation.y = Math.PI / 2;
    vSign.position.set(-15.94, 1.98, -0.90);
    this.group.add(vSign);

    this._box(-15.92, 1.24, 0.22, 0.12, 0.34, 0.24, this.mats.darkMetal);
    this.props.buttonMats.ventHatch = createPS1Material({ color: 0x3b9646, emissive: 0x1e6625 });
    this._box(-15.86, 1.24, 0.22, 0.05, 0.16, 0.12, this.props.buttonMats.ventHatch);

    // Register Office Controls (Night Controls + Security Room Vault!)
    this.interactables.push(
      { id: 'monitor',     name: 'USE SECURITY COMPUTER (WINDOWS XS) [E]', pos: new THREE.Vector3(-11.8, 1.26, 1.85), radius: 2.5, floor: 1 },
      { id: 'vault',       name: 'SECURITY VAULT [E]',           pos: new THREE.Vector3(-14.7, 0.75, 5.4),  radius: 2.3, floor: 1 },
      { id: 'cooler',      name: 'TOGGLE OFFICE COOLER [E]',     pos: new THREE.Vector3(-13.0, 1.1, 1.85),  radius: 2.2, floor: 1, nightOnly: true },
      { id: 'officeLight', name: 'OFFICE LIGHTS [E]',            pos: new THREE.Vector3(-10.5, 1.1, 1.85),  radius: 2.2, floor: 1, nightOnly: true },
      { id: 'northDoor',   name: 'NORTH SECURITY DOOR [E]',      pos: new THREE.Vector3(-12.6, 1.4, -2.2),  radius: 2.3, floor: 1, nightOnly: true },
      { id: 'northLight',  name: 'NORTH CORRIDOR LIGHT [E]',     pos: new THREE.Vector3(-9.95, 1.4, -2.2),  radius: 2.3, floor: 1, nightOnly: true },
      { id: 'eastDoor',    name: 'EAST SECURITY DOOR [E]',       pos: new THREE.Vector3(-7.55, 1.4, -0.18), radius: 2.3, floor: 1, nightOnly: true },
      { id: 'eastLight',   name: 'EAST HALL LIGHT [E]',          pos: new THREE.Vector3(-7.55, 1.4, 2.45),  radius: 2.3, floor: 1, nightOnly: true },
      { id: 'ventHatch',   name: 'SEAL/OPEN VENT HATCH [E]',     pos: new THREE.Vector3(-15.8, 1.24, 0.22), radius: 2.3, floor: 1, nightOnly: true },
      { id: 'ventCrawl',   name: 'CRAWL INTO VENTS [E]',         pos: new THREE.Vector3(-15.7, 0.85, -0.9), radius: 2.1, floor: 1 },
      { id: 'fuseBox',     name: 'OFFICE FUSE BOX [E]',          pos: new THREE.Vector3(-15.7, 1.48, 4.4),  radius: 2.3, floor: 1, nightOnly: true },
    );

    // 7. EAST CORRIDOR & 1F RESTROOM + SE VESTIBULE
    this._makeRoomBox(9.0, 16.0, -4.6, -2.4, 0, H, this.tex.bathroomTile, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'W', from: -4.6, to: -3.0, bottom: 0, top: 2.65 },
      { side: 'S', from: 10.2, to: 12.2, bottom: 0, top: 2.55 },
    ]);
    // 1F Restroom sink & stall at far East end
    this._box(15.4, 0.82, -3.5, 0.65, 0.14, 1.4, this.mats.whitePlastic);
    this._box(15.9, 1.55, -3.5, 0.06, 0.85, 1.2, this.mats.glassPane);
    this._addObstacle(1, 14.9, 16.0, -4.5, -2.5);

    this._makeRoomBox(5.2, 7.4, -2.4, 3.6, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'W', from: 0.0, to: 2.4, bottom: 0, top: 2.55 },
      { side: 'E', from: 0.2, to: 2.2, bottom: 0, top: 2.55 },
    ]);

    // 8. PARTY / CONFERENCE ROOM (Bottom-Right 1F: X +7.4..+16.0, Z -2.4..+6.4)
    this._makeRoomBox(7.4, 16.0, -2.4, 6.4, 0, H, this.tex.officeCarpet, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'N', from: 10.2, to: 12.2, bottom: 0, top: 2.55 },
      { side: 'W', from:  0.2, to:  2.2, bottom: 0, top: 2.55 },
    ]);
    this._addCeilingLamp(11.8, H, 2.0, 22, 8.0, 0xffe8c2, 15);
    this._addWindow(11.8, 1.85, 6.40, 2.6, 1.35, Math.PI);
    // Long Office Conference Table + Rolling Chairs + Leftover Party Pizza Boxes + Whiteboard!
    this._box(12.2, 0.74, 2.2, 2.2, 0.08, 4.0, this.mats.deskWood);
    this._box(12.2, 0.37, 0.8, 0.25, 0.74, 0.25, this.mats.darkMetal);
    this._box(12.2, 0.37, 3.6, 0.25, 0.74, 0.25, this.mats.darkMetal);
    // Pizza boxes & cups on conference table
    this._box(12.0, 0.82, 1.8, 0.45, 0.07, 0.45, this.mats.crate);
    this._box(12.4, 0.82, 2.4, 0.45, 0.07, 0.45, this.mats.crate);
    this._addObstacle(1, 10.8, 13.6, 0.0, 4.4);
    for (const cz of [0.8, 2.2, 3.6]) {
      this._box(10.7, 0.45, cz, 0.46, 0.07, 0.46, this.mats.chairFabric);
      this._box(13.7, 0.45, cz, 0.46, 0.07, 0.46, this.mats.chairFabric);
    }
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), this.mats.whiteboard);
    wb.rotation.y = -Math.PI / 2;
    wb.position.set(15.94, 1.85, 2.0);
    this.group.add(wb);

    // 9. ENTRANCE LOBBY VESTIBULE (Bottom-Center 1F: X -4.4..+4.4, Z +3.6..+10.6 — functional exit to Exterior Parking Lot!)
    this._makeRoomBox(-4.4, 4.4, 3.6, 10.6, 0, H, this.tex.kitchenTile, this.tex.officeWall, this.tex.acousticCeiling, [
      { side: 'N', from: -4.4, to: -2.0, bottom: 0, top: 2.85 }, // West Stair-flank passage
      { side: 'N', from:  2.0, to:  4.4, bottom: 0, top: 2.85 }, // East Stair-flank passage
      { side: 'S', from: -1.65, to: 1.65, bottom: 0, top: 2.52 }, // Functional Double Front Entrance Doors to Parking Lot!
    ], true); // Ceiling over flanking wings + full double-height enclosed atrium over central stairs!
    const cMat = createPS1Material({ map: this._cloneTex(this.tex.acousticCeiling, 2, 4) });
    for (const sx of [-3.2, 3.2]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7.0), cMat);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(sx, H, 7.1);
      this.group.add(strip);
    }
    this._addCeilingLamp(0, GAME_CONFIG.FLOOR2_CEIL, 6.4, 24, 9.0, 0xfff0d0, 18); // Grand stairwell atrium lamp!
    this._addCeilingLamp(0, H, 9.4, 16, 6.0, 0xfff0d6, 12);

    // Architectural Front Entrance Doorway Frame, Flanking Sidelights & Animated Double Glass Doors (Z = +10.60)
    this._addWindow(-3.0, 1.55, 10.58, 1.85, 1.90, Math.PI);
    this._addWindow( 3.0, 1.55, 10.58, 1.85, 1.90, Math.PI);
    this._box(0, 2.56, 10.60, 3.48, 0.12, 0.14, this.mats.darkMetal); // Door header beam
    this._box(-1.69, 1.26, 10.60, 0.10, 2.52, 0.14, this.mats.darkMetal);
    this._box( 1.69, 1.26, 10.60, 0.10, 2.52, 0.14, this.mats.darkMetal);

    const doorGlassMat = createPS1Material({ color: 0x162432, transparent: true, opacity: 0.52, side: THREE.DoubleSide });
    const buildFrontLeaf = (pivotX, dirSign) => {
      const piv = new THREE.Group();
      piv.position.set(pivotX, 0, 10.60);
      const leafW = 1.60;
      const cx = dirSign * (leafW * 0.5);
      // Aluminum perimeter stiles & rails + recessed safety glass + push crash-bar
      this._box(cx, 0.14, 0, leafW, 0.28, 0.06, this.mats.darkMetal, piv);
      this._box(cx, 2.40, 0, leafW, 0.16, 0.06, this.mats.darkMetal, piv);
      this._box(dirSign * 0.06, 1.25, 0, 0.12, 2.48, 0.06, this.mats.darkMetal, piv);
      this._box(dirSign * (leafW - 0.06), 1.25, 0, 0.12, 2.48, 0.06, this.mats.darkMetal, piv);
      this._box(cx, 1.05, 0, leafW - 0.12, 0.08, 0.09, this.mats.lightMetal, piv); // Push bar
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.24, 2.04), doorGlassMat);
      glass.position.set(cx, 1.28, 0);
      piv.add(glass);
      this.group.add(piv);
      return piv;
    };
    this.doors.frontLPivot = buildFrontLeaf(-1.64,  1);
    this.doors.frontRPivot = buildFrontLeaf( 1.64, -1);

    // Interior Security Lock Indicator LED over Entrance Doors
    this.props.frontLockLedMat = createPS1Material({ color: 0x39c44f, emissive: 0x39c44f, emissiveIntensity: 0.9 });
    this._box(0, 2.74, 10.52, 0.42, 0.11, 0.08, this.mats.darkMetal);
    this._box(0, 2.74, 10.47, 0.22, 0.05, 0.03, this.props.frontLockLedMat);

    this.interactables.push({
      id: 'front_entrance_door',
      name: 'FRONT ENTRANCE DOORS [E]',
      pos: new THREE.Vector3(0.0, 1.25, 10.35),
      radius: 2.6,
      floor: 1,
    });

    const dirBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.9),
      this._makeSignMat('SHORNJAYS DIRECTORY', '1F OFFICE · 2F SUITES')
    );
    dirBoard.rotation.y = Math.PI / 2;
    dirBoard.position.set(-4.35, 1.85, 8.2);
    this.group.add(dirBoard);
  }

  // =========================================================================
  // ARCHITECTURAL GRAND STAIRCASE & FULLY SEALED STAIRWELL (1F <-> 2F!)
  // Runs cleanly from Z=+8.4 (Y=0.0) up 18 steps to Z=+2.8 (Y=4.0):
  //   - At Z=+3.6 (1F Main Hall south wall), stair height is Y=3.43m (> 3.4m 1F ceiling!)
  //     so zero walls ever cut through steps and zero panels poke into Main Hall!
  //   - Entire upper stairwell shaft (X -2..+2, Z +2.8..+10.6, Y 3.4..7.2) is 100% enclosed
  //     with finished interior drywall walls and ceiling — zero holes or exposed sky!
  // =========================================================================
  _buildGrandStaircase() {
    const steps = 18;
    const zStart = 8.4;
    const zEnd = 2.8;
    const totalRise = GAME_CONFIG.FLOOR2_Y; // 4.0m
    const stepDepth = (zStart - zEnd) / steps;
    const stepRise = totalRise / steps;
    const riserMat = createPS1Material({ color: 0xddd9ce });

    // Clean stepped architectural treads (warm wood overhang) + crisp painted risers + solid support carriage
    for (let i = 0; i < steps; i++) {
      const yBottom = i * stepRise;
      const yTop = (i + 1) * stepRise;
      const zCenter = zStart - (i + 0.5) * stepDepth;

      // Solid carriage fill beneath stairs strictly inside Z >= 3.6 (never pokes into 1F Main Hall!)
      if (zCenter >= 3.65) {
        this._box(0, yBottom / 2, zCenter, 3.92, Math.max(0.02, yBottom), stepDepth + 0.01, this.mats.darkWood);
      } else {
        // Under the top 3 steps (between 1F ceiling Y=3.4 and 2F floor Y=4.0), solid floor-slab riser support
        const slabBase = GAME_CONFIG.FLOOR1_CEIL;
        const h = Math.max(0.05, yTop - slabBase);
        this._box(0, slabBase + h / 2, zCenter, 3.92, h, stepDepth + 0.02, riserMat);
      }

      // Crisp painted vertical riser face
      this._box(0, yBottom + stepRise / 2, zStart - i * stepDepth - 0.02, 3.92, stepRise, 0.04, riserMat);
      // Warm hardwood stair tread with subtle front nosing overhang
      this._box(0, yTop - 0.025, zCenter + 0.015, 3.94, 0.05, stepDepth + 0.04, this.mats.warmWood);
    }

    // Matching interior drywall for 1F stairwell sides (Z=3.6..8.4) & 2F upper shaft enclosure (Z=2.8..10.6)!
    const wall1FMat = createPS1Material({ map: this._cloneTex(this.tex.officeWall, 2.2, 1.0), side: THREE.DoubleSide });
    const wall2FMat = createPS1Material({ map: this._cloneTex(this.tex.residentialWall, 3.2, 1.0), side: THREE.DoubleSide });
    const slabFasciaMat = createPS1Material({ color: 0x3b332c, side: THREE.DoubleSide });
    const ceilMat   = createPS1Material({ map: this._cloneTex(this.tex.acousticCeiling, 2.2, 4.0) });

    for (const side of [-1, 1]) {
      const wx = side * 2.0;
      // 1F Stairwell side wall separating flanking Entrance corridors from the stair flight (Z=3.6..8.4, Y=0..3.4)
      const lowerSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, GAME_CONFIG.FLOOR1_CEIL, 4.8), wall1FMat);
      lowerSide.position.set(wx, GAME_CONFIG.FLOOR1_CEIL / 2, 6.0);
      this.group.add(lowerSide);
      this.occluders.push(lowerSide);

      // Structural inter-floor slab edge fascia (Y=3.4..4.0) bridging 1F ceiling & 2F floor cleanly!
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.15, GAME_CONFIG.FLOOR2_Y - GAME_CONFIG.FLOOR1_CEIL, 7.82), slabFasciaMat);
      fascia.position.set(wx, (GAME_CONFIG.FLOOR2_Y + GAME_CONFIG.FLOOR1_CEIL) / 2, 6.7);
      this.group.add(fascia);
      this.occluders.push(fascia);

      // 2F Upper Stairwell Shaft Enclosure Wall (Z=2.8..10.6, Y=4.0..7.2) — matches 2F Hallway wainscot seamlessly!
      const upperSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, GAME_CONFIG.FLOOR2_CEIL - GAME_CONFIG.FLOOR2_Y, 7.82), wall2FMat);
      upperSide.position.set(wx, (GAME_CONFIG.FLOOR2_CEIL + GAME_CONFIG.FLOOR2_Y) / 2, 6.7);
      this.group.add(upperSide);
      this.occluders.push(upperSide);

      // Clean sloped wall-mounted wooden handrail + newel posts at bottom & top of flight
      const railLen = Math.hypot(totalRise, zStart - zEnd);
      const rail = this._box(wx - side * 0.12, totalRise / 2 + 0.92, (zStart + zEnd) / 2, 0.07, 0.07, railLen, this.mats.darkWood);
      rail.rotation.x = Math.atan2(totalRise, zStart - zEnd);

      // Support brackets & bottom/top newel posts
      this._box(wx - side * 0.12, 0.52, zStart - 0.05, 0.11, 1.04, 0.11, this.mats.darkWood);
      this._box(wx - side * 0.12, GAME_CONFIG.FLOOR2_Y + 0.52, zEnd + 0.05, 0.11, 1.04, 0.11, this.mats.darkWood);
    }

    // Upper South Stairwell Wall closing the shaft cleanly from Y=4.0..7.2 (+ slab fascia Y=3.4..4.0) at Z=10.60!
    const southFascia = new THREE.Mesh(new THREE.BoxGeometry(4.2, GAME_CONFIG.FLOOR2_Y - GAME_CONFIG.FLOOR1_CEIL, 0.15), slabFasciaMat);
    southFascia.position.set(0, (GAME_CONFIG.FLOOR2_Y + GAME_CONFIG.FLOOR1_CEIL) / 2, 10.62);
    this.group.add(southFascia);
    const southUpper = new THREE.Mesh(new THREE.BoxGeometry(4.2, GAME_CONFIG.FLOOR2_CEIL - GAME_CONFIG.FLOOR2_Y, 0.14), wall2FMat);
    southUpper.position.set(0, (GAME_CONFIG.FLOOR2_CEIL + GAME_CONFIG.FLOOR2_Y) / 2, 10.62);
    this.group.add(southUpper);
    this._addWindow(0, 5.55, 10.55, 2.4, 1.35, Math.PI);

    // Continuous Stairwell Atrium Ceiling at Y=7.2 spanning Z=2.8..10.6 (zero sky gaps!)
    const stairCeil = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 7.9), ceilMat);
    stairCeil.rotation.x = Math.PI / 2;
    stairCeil.position.set(0, GAME_CONFIG.FLOOR2_CEIL, 6.7);
    this.group.add(stairCeil);
  }

  // =========================================================================
  // SECOND FLOOR (2F, Y=4.0 -> 7.2m — RESIDENTIAL SUITES & BAILEY'S!)
  // =========================================================================
  _buildFloor2() {
    const Y = GAME_CONFIG.FLOOR2_Y;
    const H = GAME_CONFIG.FLOOR2_CEIL - Y; // 3.2m

    // 1. 2F HALLWAY (Central extended cleanly to Z=+2.8 so stairs meet flush with zero hole!)
    this._makeRoomBox(-5.6, 5.6, -3.0, 2.8, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'N', from: -0.65, to: 0.65, bottom: 0, top: 2.35 },  // 2F Bathroom framed doorway (with hinged door!)
      { side: 'W', from: -3.0, to: -0.4, bottom: 0, top: H },      // West Hall Wing
      { side: 'E', from: -3.0, to: -0.4, bottom: 0, top: H },      // East Hall Wing
      { side: 'S', from: -2.0, to:  2.0, bottom: 0, top: H },      // Grand Staircase Opening ONLY (X -2..+2)
    ]);
    // 2F West Hall Wing: X -16.0..-5.6, Z -3.0..-0.4
    this._makeRoomBox(-16.0, -5.6, -3.0, -0.4, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'E', from: -3.0, to: -0.4, bottom: 0, top: H },
      { side: 'N', from: -11.6, to: -9.4, bottom: 0, top: 2.45 }, // Bedroom 1 — BAILEY'S!
      { side: 'S', from: -11.6, to: -9.4, bottom: 0, top: 2.45 }, // South Alcove -> Bedroom 3
    ]);
    // Short alcove connecting 2F West Hall -> Bedroom 3 (Z -0.4..+1.4)
    this._makeRoomBox(-11.6, -9.4, -0.4, 1.4, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'N', from: -11.6, to: -9.4, bottom: 0, top: 2.45 },
      { side: 'S', from: -11.6, to: -9.4, bottom: 0, top: 2.45 },
    ]);
    // 2F East Hall Wing: X +5.6..+16.0, Z -3.0..-0.4
    this._makeRoomBox(5.6, 16.0, -3.0, -0.4, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'W', from: -3.0, to: -0.4, bottom: 0, top: H },
      { side: 'N', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },   // Bedroom 2
      { side: 'S', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },   // South Alcove -> Living Room
    ]);
    // Short alcove connecting 2F East Hall -> Apartment Living Room (Z -0.4..+1.4)
    this._makeRoomBox(9.4, 11.6, -0.4, 1.4, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'N', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },
      { side: 'S', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },
    ]);

    this._addCeilingLamp(0, Y + H, -0.6, 22, 8.5, 0xffe4b5, 16);
    this._addCeilingLamp(-10.5, Y + H, -1.7, 18, 6.0, 0xffe0ac, 12);
    this._addCeilingLamp( 10.5, Y + H, -1.7, 18, 6.0, 0xffe0ac, 12);

    // Door nameplate sign outside Bailey's Suite!
    const baileyPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.42),
      this._makeSignMat("BAILEY'S SUITE", 'BEDROOM 01', '#1c2b44', '#e8f0ff')
    );
    baileyPlaque.position.set(-10.5, Y + 2.68, -2.95);
    this.group.add(baileyPlaque);

    // 2. BEDROOM 1 — "BAILEY'S SUITE" (Featured Day Shift Exploration Area! X -16.0..-5.6, Z -10.4..-3.0)
    this._makeRoomBox(-16.0, -5.6, -10.4, -3.0, Y, H, this.tex.woodFloor, this.tex.baileyWall, this.tex.acousticCeiling, [
      { side: 'S', from: -11.6, to: -9.4, bottom: 0, top: 2.45 },
    ]);
    this._addCeilingLamp(-10.8, Y + H, -6.8, 24, 7.5, 0xffeac0, 15);
    this._addWindow(-16.0, Y + 1.75, -6.8, 2.2, 1.35, Math.PI / 2);

    // Cozy area rug + Bailey's blue-duvet bed + nightstand with spare navy bucket hat & Polaroid!
    this._box(-10.8, Y + 0.02, -6.5, 4.4, 0.03, 3.2, this.mats.rugBlue);
    this._addBed(-7.0, Y, -8.8, 0, this.mats.bedBlue, 2);
    this._box(-8.4, Y + 0.34, -9.5, 0.65, 0.68, 0.65, this.mats.deskWood); // Nightstand
    this._box(-8.4, Y + 0.74, -9.5, 0.34, 0.10, 0.34, createPS1Material({ color: 0x1a2844 }));
    this._box(-8.4, Y + 0.82, -9.5, 0.22, 0.12, 0.22, createPS1Material({ color: 0x1f3154 }));
    this._addObstacle(2, -8.8, -8.0, -9.9, -9.1);

    // Bailey's Dual-CRT Gaming/Ops Workstation Desk (Inspectable + Individualized!)
    this._addWorkstation(-14.2, Y, -8.8, Math.PI * 0.5, 2, true, {
      chairYaw: 0.38, chairZ: 0.62, mugColor: 0x264b7a, personal: 'lamp', messy: true, paperYaw: 0.28,
    });
    this._box(-14.3, Y + 1.0, -8.2, 0.42, 0.38, 0.38, this.mats.beigePlastic);

    // Bailey's Corkboard with Shornjays blueprints, Polaroids & red string (Inspectable!)
    const bCork = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.15), this.mats.corkboard);
    bCork.position.set(-10.6, Y + 1.78, -10.34);
    this.group.add(bCork);

    // Bookshelf & Mini-Fridge in Bailey's!
    this._box(-14.6, Y + 1.05, -4.4, 1.4, 2.1, 0.55, this.mats.darkWood);
    this._addObstacle(2, -15.4, -13.8, -4.8, -4.0);
    this._box(-6.4, Y + 0.48, -4.4, 0.75, 0.96, 0.72, this.mats.whitePlastic);
    this._addObstacle(2, -6.9, -5.9, -4.9, -3.9);

    // 3. 2F BATHROOM (Top-Center 2F: X -5.6..+5.6, Z -10.4..-3.0) + FUNCTIONAL HINGED DOOR!
    this._makeRoomBox(-5.6, 5.6, -10.4, -3.0, Y, H, this.tex.bathroomTile, this.tex.bathroomTile, this.tex.acousticCeiling, [
      { side: 'S', from: -0.65, to: 0.65, bottom: 0, top: 2.35 },
    ]);
    // Doorframe jambs & lintel cleanly fitted around the Bathroom doorway (no wall clipping!)
    this._box(-0.68, Y + 1.18, -3.0, 0.08, 2.38, 0.16, this.mats.darkWood);
    this._box( 0.68, Y + 1.18, -3.0, 0.08, 2.38, 0.16, this.mats.darkWood);
    this._box( 0.00, Y + 2.38, -3.0, 1.44, 0.09, 0.16, this.mats.darkWood);
    // Functional hinged wooden Bathroom Door pivoted on left jamb (-0.62) swinging cleanly inward (-Z)!
    const bathPivot = new THREE.Group();
    bathPivot.position.set(-0.62, Y, -3.02);
    this._box(0.62, 1.16, 0, 1.24, 2.32, 0.06, this.mats.deskWood, bathPivot);
    // Recessed panel trim + brass doorknobs on both front & back faces
    this._box(0.62, 1.68,  0.035, 0.92, 0.72, 0.02, this.mats.warmWood, bathPivot);
    this._box(0.62, 0.66,  0.035, 0.92, 0.72, 0.02, this.mats.warmWood, bathPivot);
    this._box(0.62, 1.68, -0.035, 0.92, 0.72, 0.02, this.mats.warmWood, bathPivot);
    this._box(0.62, 0.66, -0.035, 0.92, 0.72, 0.02, this.mats.warmWood, bathPivot);
    this._box(1.10, 1.05,  0.06,  0.07, 0.07, 0.08, this.mats.brass, bathPivot);
    this._box(1.10, 1.05, -0.06,  0.07, 0.07, 0.08, this.mats.brass, bathPivot);
    this.group.add(bathPivot);
    this.doors.bathPivot = bathPivot;
    // Interactive Bathroom Door accessible from BOTH Hallway & inside Bathroom!
    this.interactables.push({
      id: 'bathDoor',
      name: 'OPEN/CLOSE BATHROOM DOOR [E]',
      pos: new THREE.Vector3(0.0, Y + 1.25, -3.0),
      radius: 2.3,
      floor: 2,
    });

    this._addCeilingLamp(0, Y + H, -6.8, 22, 6.5, 0xdcf4ff, 14);
    // Double Sink Vanity + Mirror + Bathtub + Toilet
    this._box(-2.8, Y + 0.44, -9.85, 2.6, 0.88, 0.78, this.mats.deskWood);
    this._box(-2.8, Y + 0.91, -9.85, 2.68, 0.08, 0.84, this.mats.whitePlastic);
    this._box(-2.8, Y + 1.65, -10.34, 2.2, 1.0, 0.06, this.mats.glassPane);
    this._addObstacle(2, -4.2, -1.4, -10.35, -9.3);
    this._box(3.8, Y + 0.36, -8.5, 2.8, 0.72, 1.35, this.mats.whitePlastic);
    this._addObstacle(2, 2.3, 5.3, -9.3, -7.7);
    this._box(3.8, Y + 0.30, -5.2, 0.62, 0.56, 0.75, this.mats.whitePlastic);
    this._box(4.0, Y + 0.65, -5.2, 0.25, 0.50, 0.62, this.mats.whitePlastic);
    this._addObstacle(2, 3.3, 4.4, -5.7, -4.7);

    // 4. BEDROOM 2 — ROHAN & SANJAY'S ROOM (Top-Right 2F: X +5.6..+16.0, Z -10.4..-3.0)
    this._makeRoomBox(5.6, 16.0, -10.4, -3.0, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'S', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },
    ]);
    this._addCeilingLamp(10.8, Y + H, -6.8, 22, 6.5, 0xffe4be, 14);
    this._addWindow(16.0, Y + 1.75, -6.8, 2.2, 1.35, -Math.PI / 2);
    this._addBed(7.2,  Y, -8.8, 0, this.mats.bedBlue, 2);
    this._addBed(14.4, Y, -8.8, 0, this.mats.bedMaroon, 2);
    this._addWorkstation(10.8, Y, -9.6, 0, 2, true, {
      chairYaw: -0.28, chairZ: 0.60, hasBottle: true, personal: 'binders', messy: true, paperYaw: -0.22,
    });

    // 5. BEDROOM 3 — DAVUD & ARKIN'S ROOM (Bottom-Left 2F: X -16.0..-5.6, Z +1.4..+7.6)
    this._makeRoomBox(-16.0, -5.6, 1.4, 7.6, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'N', from: -11.6, to: -9.4, bottom: 0, top: 2.45 },
    ]);
    this._addCeilingLamp(-10.8, Y + H, 4.5, 22, 6.5, 0xffe5bd, 14);
    this._addWindow(-10.8, Y + 1.75, 7.60, 2.4, 1.35, Math.PI);
    this._addBed(-7.0,  Y, 5.8, Math.PI, this.mats.bedMauve, 2);
    this._addBed(-14.4, Y, 3.0, Math.PI / 2, this.mats.bedMint, 2);
    this._box(-14.6, Y + 0.45, 6.2, 0.72, 0.90, 0.72, this.mats.deskWood);
    this._box(-14.6, Y + 1.32, 6.2, 0.62, 0.85, 0.62, this.mats.glassPane);
    this._box(-14.6, Y + 1.76, 6.2, 0.68, 0.08, 0.68, this.mats.brass);
    this._box(-14.6, Y + 1.25, 6.2, 0.56, 0.05, 0.05, this.mats.warmWood);
    this._addObstacle(2, -15.1, -14.1, 5.7, 6.7);

    // 6. APARTMENT / LIVING ROOM (Bottom-Right 2F: X +5.6..+16.0, Z +1.4..+7.6)
    this._makeRoomBox(5.6, 16.0, 1.4, 7.6, Y, H, this.tex.woodFloor, this.tex.residentialWall, this.tex.acousticCeiling, [
      { side: 'N', from: 9.4, to: 11.6, bottom: 0, top: 2.45 },
    ]);
    this._addCeilingLamp(10.8, Y + H, 4.5, 24, 7.5, 0xffe6b8, 15);
    this._addWindow(10.8, Y + 1.75, 7.60, 2.6, 1.35, Math.PI);
    this._box(11.0, Y + 0.02, 4.6, 4.8, 0.03, 3.4, this.mats.rugWarm);
    // Cozy Sofa + Coffee Table + Retro CRT TV Console! (Inspectable!)
    this._box(9.8, Y + 0.34, 5.6, 2.8, 0.58, 0.95, this.mats.sofaFabric);
    this._box(9.8, Y + 0.72, 6.0, 2.8, 0.52, 0.22, this.mats.sofaFabric);
    this._addObstacle(2, 8.3, 11.3, 5.0, 6.2);
    this._box(9.8, Y + 0.28, 4.1, 1.5, 0.45, 0.75, this.mats.deskWood); // Coffee table
    this._addObstacle(2, 9.0, 10.6, 3.6, 4.6);
    // TV Stand + Glowing CRT TV
    this._box(14.8, Y + 0.36, 4.5, 0.85, 0.72, 1.9, this.mats.darkWood);
    this._box(14.8, Y + 1.05, 4.5, 0.65, 0.62, 0.82, this.mats.darkMetal);
    const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.48), this.mats.pcScreen);
    tvScr.rotation.y = -Math.PI / 2;
    tvScr.position.set(14.45, Y + 1.06, 4.5);
    this.group.add(tvScr);
    this._addObstacle(2, 14.3, 15.4, 3.5, 5.5);
  }

  // =========================================================================
  // PHYSICAL 3D MAINTENANCE VENTILATION NETWORK (1F WEST/NORTH PERIMETER)
  // =========================================================================
  _buildVentilationNetwork() {
    const VH = GAME_CONFIG.VENT_CEIL;
    const VM = this.tex.ventMetal;

    // 1. Entry Connector from Security Office West Wall (X -18.2..-16.0, Z -1.6..-0.2)
    this._makeRoomBox(-18.2, -16.0, -1.6, -0.2, 0, VH, VM, VM, VM, [
      { side: 'E', from: -1.6, to: -0.2, bottom: 0, top: VH },    // Into Security Office
      { side: 'N', from: -18.2, to: -16.6, bottom: 0, top: VH },  // North into Main West Shaft
    ]);
    // 2. Main West Shaft (X -18.2..-16.6, Z -14.0..-1.6) — passes WEST_FAN (-4.5), CENTRAL_WIRING (-8.5)
    this._makeRoomBox(-18.2, -16.6, -14.0, -1.6, 0, VH, VM, VM, VM, [
      { side: 'S', from: -18.2, to: -16.6, bottom: 0, top: VH },
      { side: 'E', from: -14.0, to: -12.4, bottom: 0, top: VH },  // Turns East along North Duct!
    ]);
    // 3. North HVAC Duct behind Storage connecting directly to Back Room West Wall Intake (X -16.6..-4.6, Z -14.0..-12.4)
    this._makeRoomBox(-16.6, -4.6, -14.0, -12.4, 0, VH, VM, VM, VM, [
      { side: 'W', from: -14.0, to: -12.4, bottom: 0, top: VH },
      { side: 'E', from: -14.0, to: -12.4, bottom: 0, top: VH }, // Back Room HVAC intake grille!
    ]);
    // Visual metal intake grate on Back Room West Wall (X = -4.6, Z = -13.2) where Arkin & Budgee enter ducts
    const backGrate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, VH - 0.08), this.mats.ventGrate);
    backGrate.rotation.y = Math.PI / 2;
    backGrate.position.set(-4.58, VH / 2, -13.2);
    this.group.add(backGrate);

    // Structural ribs & dim junction bulbs (controlled cleanly by mode / insideVent!)
    for (const z of [-3.0, -6.5, -10.5]) {
      this._box(-17.4, VH - 0.04, z, 1.5, 0.07, 0.08, this.mats.darkMetal);
    }
    for (const x of [-14.0, -9.2]) {
      this._box(x, VH - 0.04, -13.2, 0.08, 0.07, 1.5, this.mats.darkMetal);
    }

    const vL1 = new THREE.PointLight(0xe07838, 0, 8.0, 1.2);
    vL1.position.set(-17.4, 1.15, -8.5);
    this.group.add(vL1);
    const vL2 = new THREE.PointLight(0x5a95d8, 0, 7.5, 1.2);
    vL2.position.set(-11.8, 1.15, -13.2);
    this.group.add(vL2);
    const vL3 = new THREE.PointLight(0xd4402a, 0, 7.5, 1.2);
    vL3.position.set(-6.2, 1.15, -13.2);
    this.group.add(vL3);
    this.nightControls.ventLights.push(
      { light: vL1, baseIntensity: 5.5 },
      { light: vL2, baseIntensity: 4.8 },
      { light: vL3, baseIntensity: 4.8 },
    );

    this.nightControls.sparkLight = new THREE.PointLight(0x88ccff, 0, 5.0, 1.3);
    this.nightControls.sparkLight.position.set(-17.4, 0.72, -8.5);
    this.group.add(this.nightControls.sparkLight);

    // Physical 3D Maintenance Equipment Stations inside the 3D Vent Ducts!
    // A) WEST FAN (-17.4, -4.5)
    const wFan = new THREE.Group();
    wFan.position.set(-18.12, 0.68, -4.5);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.90, 0.14), this.mats.pipeMetal);
      b.rotation.x = (i * Math.PI) / 4;
      wFan.add(b);
    }
    this.group.add(wFan);
    this.props.westVentFan = wFan;
    this._box(-16.68, 0.66, -4.5, 0.16, 0.54, 0.54, this.mats.electrical);
    this.props.systemLampMats.WEST_FAN = createPS1Material({ color: 0x3ec454, emissive: 0x249c36 });
    this._box(-16.77, 0.95, -4.5, 0.04, 0.08, 0.16, this.props.systemLampMats.WEST_FAN);

    // B) CENTRAL WIRING (-17.4, -8.5)
    this._box(-16.68, 0.66, -8.5, 0.16, 0.54, 0.54, this.mats.electrical);
    this.props.systemLampMats.WIRING = createPS1Material({ color: 0x3ec454, emissive: 0x249c36 });
    this._box(-16.77, 0.95, -8.5, 0.04, 0.08, 0.16, this.props.systemLampMats.WIRING);

    // C) COOLER COIL (-11.8, -13.2)
    this._box(-11.8, 0.66, -13.92, 0.54, 0.54, 0.16, this.mats.electrical);
    this.props.systemLampMats.COOLER_COIL = createPS1Material({ color: 0x3ec454, emissive: 0x249c36 });
    this._box(-11.8, 0.95, -13.83, 0.16, 0.08, 0.04, this.props.systemLampMats.COOLER_COIL);

    // D) REAR AIR VALVE (-6.2, -13.2)
    this._box(-5.32, 0.68, -13.2, 0.16, 1.0, 0.22, this.mats.rustPipe);
    const valveRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 10), this.mats.redValve);
    valveRim.rotation.y = Math.PI / 2;
    valveRim.position.set(-5.48, 0.68, -13.2);
    this.group.add(valveRim);
    this.props.systemLampMats.AIR_VALVE = createPS1Material({ color: 0x3ec454, emissive: 0x249c36 });
    this._box(-5.48, 1.04, -13.2, 0.12, 0.08, 0.16, this.props.systemLampMats.AIR_VALVE);

    // Register Physical Vent Repair Interactables!
    this.interactables.push(
      { id: 'repair_WEST_FAN',    name: 'REPAIR WEST FAN [E]',      pos: new THREE.Vector3(-16.8, 0.66, -4.5),  radius: 1.9, floor: 1, systemId: 'WEST_FAN',    nightOnly: true },
      { id: 'repair_WIRING',      name: 'REPAIR WIRING [E]',        pos: new THREE.Vector3(-16.8, 0.66, -8.5),  radius: 1.9, floor: 1, systemId: 'WIRING',      nightOnly: true },
      { id: 'repair_COOLER_COIL', name: 'REPAIR COOLER COIL [E]',   pos: new THREE.Vector3(-11.8, 0.66, -13.8), radius: 1.9, floor: 1, systemId: 'COOLER_COIL', nightOnly: true },
      { id: 'repair_AIR_VALVE',   name: 'REPAIR AIRFLOW VALVE [E]', pos: new THREE.Vector3(-5.6,  0.68, -13.2), radius: 2.0, floor: 1, systemId: 'AIR_VALVE',   nightOnly: true },
    );
  }

  // =========================================================================
  // OCCUPIED WORKPLACE ENVIRONMENTAL DETAILS (1F & 2F VISUAL POLISH)
  // Makes the office feel genuinely lived-in with printer station, noticeboards,
  // workplace schedules, kitchen utensils/appliances, cables, boxes & personal props.
  // =========================================================================
  _makeNoticeboardMat(title, lines, bg = '#8a6946') {
    const tex = makeCanvasTexture(192, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#47301d';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      // Pinned paper schedule cards
      const cards = [
        { x: 14, y: 16, cw: 78, ch: 92, col: '#f2ead4' },
        { x: 102, y: 18, cw: 76, ch: 46, col: '#f6df7d' },
        { x: 104, y: 72, cw: 72, ch: 40, col: '#d8eef2' },
      ];
      for (const c of cards) {
        ctx.fillStyle = c.col;
        ctx.fillRect(c.x, c.y, c.cw, c.ch);
        ctx.fillStyle = '#c8342d';
        ctx.fillRect(c.x + c.cw / 2 - 2, c.y + 2, 4, 4);
      }
      ctx.fillStyle = '#1d1c1a';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(title, 18, 30);
      ctx.font = '7px monospace';
      lines.forEach((ln, i) => {
        ctx.fillText(ln, 18, 44 + i * 11);
      });
    });
    return createPS1Material({ map: tex });
  }

  _buildWorkplaceDetails() {
    const paperMat = createPS1Material({ color: 0xebe6d6 });
    const redMugMat = createPS1Material({ color: 0xa83232 });
    const blueMugMat = createPS1Material({ color: 0x366894 });
    const greenMugMat = createPS1Material({ color: 0x2f7a48 });
    const folderBlue = createPS1Material({ color: 0x3b6088 });
    const folderTan = createPS1Material({ color: 0xc9a058 });
    const chromeMat = createPS1Material({ color: 0xb4bcc2 });

    // 1. 1F MAIN HALL LASER PRINTER & SUPPLY CABINET (X=-5.25, Z=-9.85 — Stage 1 Handover location!)
    const pr = new THREE.Group();
    pr.position.set(-5.25, 0.0, -9.85);
    this._box(0, 0.42, 0, 0.96, 0.84, 0.62, this.mats.deskWood, pr);
    this._box(0, 0.24, 0.315, 0.86, 0.34, 0.02, this.mats.beigePlastic, pr); // Cabinet doors
    this._box(0, 0.62, 0.315, 0.86, 0.30, 0.02, this.mats.beigePlastic, pr);
    // Retro boxy office laser printer on left side of cabinet
    this._box(-0.18, 0.98, -0.02, 0.48, 0.28, 0.42, this.mats.beigePlastic, pr);
    this._box(-0.18, 1.13, -0.08, 0.34, 0.04, 0.22, this.mats.darkMetal, pr); // Output tray
    this._box(-0.18, 0.96, 0.20, 0.32, 0.10, 0.06, this.mats.whitePlastic, pr); // Paper feeder
    this._box(-0.02, 1.07, 0.195, 0.04, 0.02, 0.015, createPS1Material({ color: 0x45e060, emissive: 0x25a83c, emissiveIntensity: 0.8 }), pr);
    // Spare paper reams stacked neatly on floor beside cabinet
    this._box(0.32, 0.88, -0.18, 0.24, 0.08, 0.30, paperMat, pr);
    this.group.add(pr);
    this._addObstacle(1, -5.80, -4.70, -10.25, -9.45);

    // 1F Main Hall Noticeboard & Sprint Schedule above printer cabinet
    const mainBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.92),
      this._makeNoticeboardMat('SPRINT 4.8', ['OATH FIXES', 'BOSS AI', 'BRIDGE COL', 'SHIFT: 7PM', 'KYRSMAS!'])
    );
    mainBoard.position.set(-5.25, 1.98, -10.34);
    this.group.add(mainBoard);

    // Storage boxes neatly tucked by NW/NE Main Hall walls (well outside walking paths!)
    this._box(-8.45, 0.22, -5.15, 0.56, 0.44, 0.46, this.mats.crate);
    this._box(-8.42, 0.64, -5.18, 0.48, 0.40, 0.42, this.mats.crate);
    this._box( 8.45, 0.22, -5.15, 0.54, 0.44, 0.46, this.mats.crate);

    // 2. 1F KITCHENETTE UTENSILS, APPLIANCES, MUGS & BREAK SCHEDULE
    // Electric kettle + toaster + mug tree + paper towel roll on kitchenette counter (Y=0.98, Z=-9.85)
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.24, 8), chromeMat);
    kettle.position.set(10.55, 1.10, -9.75);
    this.group.add(kettle);
    this._box(10.55, 1.14, -9.86, 0.03, 0.14, 0.07, this.mats.blackVoid); // Kettle handle
    this._box(13.78, 1.07, -9.76, 0.26, 0.18, 0.16, chromeMat);          // Chrome 2-slot toaster
    this._box(13.78, 1.165, -9.76, 0.18, 0.015, 0.08, this.mats.blackVoid);
    // Paper towel roll & dish drying rack
    const towels = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.28, 8), this.mats.whitePlastic);
    towels.position.set(10.05, 1.12, -9.66);
    this.group.add(towels);
    // Coffee mugs along counter & break table
    for (const [mx, my, mz, mat] of [
      [13.48, 1.03, -9.55, redMugMat],
      [13.34, 1.03, -9.50, blueMugMat],
      [12.75, 0.81, -6.42, greenMugMat],
      [13.68, 0.81, -5.92, redMugMat],
    ]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.10, 7), mat);
      m.position.set(mx, my, mz);
      this.group.add(m);
    }
    // Napkin dispenser & open snack box on break table (13.2, 0.76, -6.2)
    this._box(13.22, 0.83, -6.18, 0.14, 0.14, 0.09, chromeMat);
    this._box(12.92, 0.79, -5.95, 0.24, 0.05, 0.18, folderTan);
    // Kitchenette Shift & Cleaning Roster noticeboard on East wall
    const kitchBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.78),
      this._makeNoticeboardMat('BREAK ROOM', ['CLEAN MUGS', 'FRIDGE FRI', 'COFFEE 24/7', 'NO SPOILERS'])
    );
    kitchBoard.rotation.y = -Math.PI / 2;
    kitchBoard.position.set(15.94, 1.92, -6.5);
    this.group.add(kitchBoard);

    // 3. 1F CONFERENCE / PARTY ROOM FOLDERS, CUPS, CABLE & WALL SCHEDULE
    this._box(11.65, 0.795, 1.15, 0.26, 0.015, 0.34, folderBlue);
    this._box(12.70, 0.795, 3.05, 0.24, 0.015, 0.32, folderTan);
    this._box(11.72, 0.795, 3.45, 0.22, 0.012, 0.28, paperMat);
    for (const [cx, cz, m] of [[11.45, 2.45, blueMugMat], [12.92, 1.62, redMugMat], [12.88, 2.85, greenMugMat]]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.10, 7), m);
      cup.position.set(cx, 0.83, cz);
      this.group.add(cup);
    }
    // Whiteboard marker tray & colorful dry-erase markers
    this._box(15.88, 1.17, 2.0, 0.10, 0.04, 1.8, this.mats.lightMetal);
    this._box(15.86, 1.21, 1.65, 0.03, 0.03, 0.14, redMugMat);
    this._box(15.86, 1.21, 1.95, 0.03, 0.03, 0.14, blueMugMat);
    this._box(15.86, 1.21, 2.25, 0.03, 0.03, 0.14, this.mats.blackVoid);

    // 4. 1F SECURITY OFFICE LIVED-IN DETAILS (Mug, Shift Logbook, Binders, Desk Lamp, Schedule!)
    const secMug = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.11, 7), redMugMat);
    secMug.position.set(-12.56, 0.955, 2.02);
    this.group.add(secMug);
    const logbook = this._box(-11.02, 0.915, 1.98, 0.28, 0.025, 0.34, folderBlue);
    logbook.rotation.y = -0.18;
    this._box(-10.98, 0.932, 1.98, 0.22, 0.008, 0.28, paperMat);
    // Stacked security binders on far corner of desk + power cord behind desk
    this._box(-13.22, 0.96, 2.42, 0.28, 0.12, 0.24, folderTan);
    this._box(-11.80, 0.45, 2.66, 0.025, 0.88, 0.025, this.mats.blackVoid);
    // Security Shift Schedule corkboard on South wall beside window
    const secSched = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.76),
      this._makeNoticeboardMat('GUARD LOG', ['7PM EVENING', '12AM LOCKUP', 'CHECK VENTS', 'TEMP < 50C'])
    );
    secSched.rotation.y = Math.PI;
    secSched.position.set(-8.9, 1.88, 6.34);
    this.group.add(secSched);

    // 5. 1F BACK ROOM & STORAGE EXTRA BOXES & TOOLBOX
    this._box(2.15, 0.98, -14.48, 0.44, 0.20, 0.24, createPS1Material({ color: 0x9c2824 })); // Red steel toolbox
    this._box(-2.8, 0.025, -13.9, 1.6, 0.03, 0.06, this.mats.blackVoid); // Server floor cable conduit
    this._box(-14.6, 0.24, -7.4, 0.56, 0.48, 0.56, this.mats.crate); // Storage crate against west wall

    // 6. 2F SUITES & LIVING ROOM LIVED-IN DETAILS (Books, Magazines, Mugs, Towel Rack!)
    const Y2 = GAME_CONFIG.FLOOR2_Y;
    // Books lined neatly on Bailey's Suite bookshelf (-14.6, Y2, -4.4)
    const bookColors = [0x8c2e2e, 0x2b4e78, 0x3b6e44, 0xc49a3c, 0x5c3e6b, 0x855233];
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = Y2 + 0.55 + shelf * 0.52;
      for (let b = 0; b < 6; b++) {
        this._box(-15.10 + b * 0.18, sy, -4.22, 0.09, 0.26 + (b % 3) * 0.03, 0.20, createPS1Material({ color: bookColors[(b + shelf) % bookColors.length] }));
      }
    }
    // Magazines, controller & mug on 2F Living Room coffee table (9.8, Y2+0.48, 4.1)
    this._box(10.12, Y2 + 0.50, 4.12, 0.28, 0.016, 0.22, folderBlue);
    this._box(10.18, Y2 + 0.515, 4.08, 0.24, 0.012, 0.19, paperMat);
    this._box( 9.68, Y2 + 0.51, 4.22, 0.16, 0.04, 0.09, this.mats.darkMetal); // Retro game controller
    // Small framed wall schedule in 2F Hallway
    const hallSched = new THREE.Mesh(
      new THREE.PlaneGeometry(1.10, 0.72),
      this._makeNoticeboardMat('2F SUITES', ['BED1:BAILEY', 'BED2:ROH/SJ', 'BED3:DAV/AK', 'QUIET 12AM'])
    );
    hallSched.position.set(-3.2, Y2 + 1.85, -2.94);
    this.group.add(hallSched);
    // Folded bathroom towels on 2F Bathroom vanity (-3.7, Y2+0.98, -9.85)
    this._box(-3.75, Y2 + 0.99, -9.80, 0.34, 0.08, 0.26, this.mats.pillow);
    this._box(-3.75, Y2 + 1.07, -9.80, 0.30, 0.07, 0.22, createPS1Material({ color: 0x5c8aa6 }));
  }

  // =========================================================================
  // PLAYABLE EVENING SHIFT TASK: EVENING UPDATE HANDOVER (PHYSICAL 3D PROPS!)
  //   Stage 1: Collect printed Deepwoken Update Handover Packet at 1F Main Hall Printer
  //   Stage 2: Review Deepwoken Build 4.8 status on Workstation / Windows XS
  //   Stage 3: Deliver & file packet in the 2F Bailey's Suite Handover Inbox Tray
  // =========================================================================
  _buildEveningTaskProps() {
    // 1. Printed Update Handover Document Packet (initially on 1F Main Hall Printer cabinet!)
    const docGrp = new THREE.Group();
    docGrp.position.copy(this.props.handoverDocsBasePos);
    const manilaMat = createPS1Material({ color: 0xdcb464, emissive: 0x5c4212, emissiveIntensity: 0.32 });
    const pageMat = createPS1Material({ color: 0xf4f0e4, emissive: 0x4a4638, emissiveIntensity: 0.25 });
    const bandMat = createPS1Material({ color: 0xc42b2b, emissive: 0x611010, emissiveIntensity: 0.38 });
    this._box(0, 0.014, 0, 0.28, 0.028, 0.35, manilaMat, docGrp);
    this._box(0.01, 0.032, 0.01, 0.24, 0.014, 0.31, pageMat, docGrp);
    this._box(0.01, 0.042, 0.01, 0.25, 0.008, 0.065, bandMat, docGrp); // Red "UPDATE HANDOVER" band!
    docGrp.rotation.y = 0.16;
    this.group.add(docGrp);
    this.props.handoverDocsGroup = docGrp;
    this.props.handoverDocsBasePos.set(-5.02, 0.85, -9.68);
    docGrp.position.copy(this.props.handoverDocsBasePos);

    // Subtle warm spotlight highlight over the printer packet during Evening Shift
    const hLight = new THREE.PointLight(0xffe09a, 0.0, 3.6, 1.4);
    hLight.position.set(-5.02, 1.38, -9.68);
    this.group.add(hLight);
    this.props.handoverLight = hLight;

    // 2. Metal Handover Filing Inbox Tray on 2F Bailey's Suite Desk (-13.98, 4.78, -9.28)
    const trayGrp = new THREE.Group();
    trayGrp.position.set(-13.98, GAME_CONFIG.FLOOR2_Y + 0.78, -9.28);
    trayGrp.rotation.y = Math.PI * 0.5;
    this._box(0, 0.015, 0, 0.34, 0.025, 0.38, this.mats.darkMetal, trayGrp);
    this._box(-0.16, 0.055, 0, 0.02, 0.08, 0.38, this.mats.darkMetal, trayGrp);
    this._box( 0.16, 0.055, 0, 0.02, 0.08, 0.38, this.mats.darkMetal, trayGrp);
    this._box(0, 0.055, -0.18, 0.34, 0.08, 0.02, this.mats.darkMetal, trayGrp);
    // Filed packet mesh inside tray (becomes visible once Stage 3 completes!)
    const filed = new THREE.Group();
    this._box(0, 0.042, 0, 0.26, 0.026, 0.33, manilaMat, filed);
    this._box(0, 0.060, 0, 0.22, 0.012, 0.29, pageMat, filed);
    this._box(0, 0.070, 0, 0.23, 0.008, 0.06, bandMat, filed);
    filed.visible = false;
    trayGrp.add(filed);
    this.group.add(trayGrp);
    this.props.handoverTrayGroup = trayGrp;
    this.props.handoverFiledPaper = filed;

    // Register Physical Evening Update Handover Interactables!
    this.interactables.push(
      {
        id: 'handover_docs',
        name: 'COLLECT DEEPWOKEN UPDATE DOCUMENTS [E]',
        pos: new THREE.Vector3(-5.02, 0.92, -9.68),
        radius: 2.5,
        floor: 1,
        dayOnly: true,
        handoverStage: 'collect',
      },
      {
        id: 'handover_terminal',
        name: 'REVIEW DEEPWOKEN UPDATE BUILD STATUS [E]',
        pos: new THREE.Vector3(3.4, 1.05, -8.8),
        radius: 2.5,
        floor: 1,
        dayOnly: true,
        handoverStage: 'review',
      },
      {
        id: 'handover_tray',
        name: "FILE HANDOVER DOCUMENTS AT BAILEY'S DESK [E]",
        pos: new THREE.Vector3(-13.98, GAME_CONFIG.FLOOR2_Y + 0.92, -9.28),
        radius: 2.6,
        floor: 2,
        dayOnly: true,
        handoverStage: 'file',
      }
    );
  }

  setEveningTaskVisuals({ isDay = false, stage = 0, carrierPlayerId = null, droppedPos = null } = {}) {
    const doc = this.props.handoverDocsGroup;
    const filed = this.props.handoverFiledPaper;
    const docInt = this.interactables.find(i => i.id === 'handover_docs');

    if (doc) {
      // Visible on printer/floor only during Evening Shift before filed AND when nobody is holding it!
      const showPhysicalDoc = Boolean(isDay && stage < 3 && !carrierPlayerId);
      doc.visible = showPhysicalDoc;
      if (showPhysicalDoc) {
        if (droppedPos) {
          doc.position.set(droppedPos.x, (droppedPos.y ?? 0) + 0.04, droppedPos.z);
          if (docInt) {
            docInt.pos.set(droppedPos.x, (droppedPos.y ?? 0) + 0.16, droppedPos.z);
            docInt.floor = (droppedPos.y ?? 0) >= 2.2 ? 2 : 1;
          }
        } else {
          doc.position.copy(this.props.handoverDocsBasePos);
          if (docInt) {
            docInt.pos.set(this.props.handoverDocsBasePos.x, this.props.handoverDocsBasePos.y + 0.08, this.props.handoverDocsBasePos.z);
            docInt.floor = 1;
          }
        }
      }
      if (this.props.handoverLight) {
        this.props.handoverLight.intensity = showPhysicalDoc ? 2.2 : 0.0;
        if (showPhysicalDoc) {
          this.props.handoverLight.position.set(doc.position.x, doc.position.y + 0.5, doc.position.z);
        }
      }
    }
    if (filed) {
      filed.visible = Boolean(stage >= 3);
    }
  }

  // =========================================================================
  // EXPANDED CHRISTMAS OFFICE DECORATIONS (Strictly Evening Shift ONLY!)
  //   - Preserves all "Merry Kyrsmas" 3D wall posters + adds festive posters across 1F & 2F
  //   - Medium & tabletop Christmas trees with ornaments, gold stars & wrapped presents
  //   - Garlands along ceiling beams, hallways & BOTH Grand Staircase handrails
  //   - Tinsel around desks, cubicles & major doorframes
  //   - Festive string lights around windows & noticeboards (subtle warm Evening glow!)
  //   - Wreaths, stockings, festive mugs & desk holiday accessories
  // =========================================================================
  _makeChristmasPosterMat(subtitle = 'SHORNJAYS OFFICE', variant = 0) {
    const palettes = [
      { bg: '#7f161b', border: '#e5c158', accent: '#256b34', text: '#fff7df' },
      { bg: '#1b502a', border: '#e33b3b', accent: '#e5c158', text: '#fff8e2' },
      { bg: '#1e3554', border: '#d93636', accent: '#e5c158', text: '#f4f8ff' },
    ];
    const pal = palettes[variant % palettes.length];
    const tex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      // Striped festive border frame
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(15, 15, w - 30, h - 30);

      // Cute low-res pixel snowflakes in corners
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [sx, sy] of [[28, 30], [228, 30], [28, 130], [228, 130], [128, 28]]) {
        ctx.fillRect(sx - 5, sy - 1, 10, 2);
        ctx.fillRect(sx - 1, sy - 5, 2, 10);
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
      }

      // Little pixel pine tree icon left & right
      for (const tx of [38, 218]) {
        ctx.fillStyle = '#2d823d';
        ctx.beginPath();
        ctx.moveTo(tx, 52); ctx.lineTo(tx - 14, 82); ctx.lineTo(tx + 14, 82); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tx, 70); ctx.lineTo(tx - 18, 102); ctx.lineTo(tx + 18, 102); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#633c1e';
        ctx.fillRect(tx - 4, 102, 8, 10);
        ctx.fillStyle = '#f5d24a';
        ctx.fillRect(tx - 3, 47, 6, 6);
        ctx.fillStyle = '#f03c3c';
        ctx.fillRect(tx - 6, 78, 4, 4);
        ctx.fillRect(tx + 4, 90, 4, 4);
      }

      // Exact required headline: "Merry Kyrsmas"
      ctx.fillStyle = '#140808';
      ctx.font = 'bold 25px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Merry Kyrsmas', w / 2 + 2, 74);
      ctx.fillStyle = pal.text;
      ctx.fillText('Merry Kyrsmas', w / 2, 72);

      // Festive gold divider + humorous office subtitle
      ctx.fillStyle = pal.border;
      ctx.fillRect(62, 88, w - 124, 3);
      ctx.fillStyle = '#f2e4b8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(subtitle, w / 2, 114);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '10px monospace';
      ctx.fillText('DEC // DEEPWOKEN UPDATE CRUNCH', w / 2, 134);
    });
    return createPS1Material({ map: tex });
  }

  _addChristmasPoster(x, y, z, w, h, rotY, subtitle, variant = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.016), this._makeChristmasPosterMat(subtitle, variant));
    g.add(sheet);
    const tapeMat = createPS1Material({ color: 0xe6e0c8 });
    for (const sx of [-w * 0.40, w * 0.40]) {
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.022), tapeMat);
      tape.position.set(sx, h * 0.49, 0.004);
      tape.rotation.z = sx < 0 ? 0.35 : -0.35;
      g.add(tape);
    }
    this.christmasGroup.add(g);
  }

  _addWrappedPresent(x, baseY, z, w, h, d, wrapHex, ribHex, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;
    const wMat = createPS1Material({ color: wrapHex });
    const rMat = createPS1Material({ color: ribHex });
    this._box(0, h / 2, 0, w, h, d, wMat, g);
    this._box(0, h / 2, 0, w + 0.012, h + 0.008, d * 0.18, rMat, g);
    this._box(0, h / 2, 0, w * 0.18, h + 0.008, d + 0.012, rMat, g);
    this._box(-0.028, h + 0.022, 0, 0.05, 0.036, 0.04, rMat, g);
    this._box( 0.028, h + 0.022, 0, 0.05, 0.036, 0.04, rMat, g);
    this.christmasGroup.add(g);
  }

  _addMiniChristmasTree(x, baseY, z, scale = 1.0, addPresents = false, addWarmLight = false) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    const potMat = createPS1Material({ color: 0x7b3324 });
    const pineMat = createPS1Material({ color: 0x1e592c });
    const pineLight = createPS1Material({ color: 0x2a6e38 });
    const goldMat = createPS1Material({ color: 0xf0c948, emissive: 0x6b5110, emissiveIntensity: 0.48 });
    const redOrn = createPS1Material({ color: 0xd92b2b, emissive: 0x540d0d, emissiveIntensity: 0.38 });
    const blueOrn = createPS1Material({ color: 0x3b86d4, emissive: 0x143866, emissiveIntensity: 0.38 });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.14, 7), potMat);
    pot.position.y = 0.07;
    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.30, 7), pineMat);
    tier1.position.y = 0.27;
    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.26, 7), pineLight);
    tier2.position.y = 0.45;
    const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.23, 7), pineMat);
    tier3.position.y = 0.60;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), goldMat);
    star.position.y = 0.74;
    g.add(pot, tier1, tier2, tier3, star);

    const ornPos = [
      [0.17, 0.23, 0.07, 0], [-0.16, 0.24, -0.07, 1], [0.04, 0.22, -0.18, 2],
      [-0.12, 0.41, 0.11, 0], [0.13, 0.42, -0.06, 1], [-0.05, 0.42, -0.12, 2],
      [0.0, 0.56, 0.10, 1], [-0.07, 0.55, -0.06, 0],
    ];
    const ornMats = [redOrn, goldMat, blueOrn];
    for (const [ox, oy, oz, mi] of ornPos) {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.028, 0), ornMats[mi]);
      b.position.set(ox, oy, oz);
      g.add(b);
    }
    g.scale.setScalar(scale);
    this.christmasGroup.add(g);

    if (addPresents) {
      const r = 0.26 * scale;
      this._addWrappedPresent(x - r * 0.72, baseY, z + r * 0.45, 0.24, 0.18, 0.22, 0xb82828, 0xe8c448, 0.35);
      this._addWrappedPresent(x + r * 0.65, baseY, z + r * 0.52, 0.22, 0.14, 0.20, 0x246b38, 0xd83232, -0.42);
      this._addWrappedPresent(x - r * 0.20, baseY, z + r * 0.80, 0.26, 0.12, 0.18, 0x2c4e8a, 0xf2e4b0, 0.18);
    }
    if (addWarmLight) {
      const tl = new THREE.PointLight(0xffcb78, 0, 7.5, 1.35);
      tl.position.set(x, baseY + 0.55 * scale, z);
      this.christmasGroup.add(tl);
      this.props.christmasLights.push({ light: tl, baseIntensity: 3.4 });
    }
  }

  _addChristmasWreath(x, y, z, rotY = 0, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const pineMat = createPS1Material({ color: 0x1d592a });
    const bowMat = createPS1Material({ color: 0xc92626, emissive: 0x450b0b, emissiveIntensity: 0.25 });
    const berryMat = createPS1Material({ color: 0xe63232, emissive: 0x6b1414, emissiveIntensity: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.068, 6, 12), pineMat);
    g.add(ring);
    // Red ribbon bow at bottom
    this._box(-0.06, -0.22, 0.05, 0.11, 0.07, 0.04, bowMat, g);
    this._box( 0.06, -0.22, 0.05, 0.11, 0.07, 0.04, bowMat, g);
    this._box(-0.04, -0.31, 0.04, 0.045, 0.14, 0.03, bowMat, g);
    this._box( 0.04, -0.31, 0.04, 0.045, 0.14, 0.03, bowMat, g);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.025, 0), berryMat);
      b.position.set(Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.055);
      g.add(b);
    }
    g.scale.setScalar(scale);
    this.christmasGroup.add(g);
  }

  _addChristmasStocking(x, y, z, rotY = 0, bodyHex = 0xb82424) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const bodyMat = createPS1Material({ color: bodyHex });
    const cuffMat = createPS1Material({ color: 0xf2eee4 });
    this._box(0, 0.0, 0, 0.14, 0.07, 0.05, cuffMat, g);
    this._box(0, -0.14, 0, 0.12, 0.22, 0.045, bodyMat, g);
    this._box(0.045, -0.24, 0, 0.18, 0.09, 0.048, bodyMat, g);
    this.christmasGroup.add(g);
  }

  _addTinselStrip(x0, y0, z0, x1, y1, z1, hex = 0xd6b548) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(4, Math.floor(len * 4.2));
    const mat = createPS1Material({ color: hex, emissive: hex, emissiveIntensity: 0.22 });
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), mat);
      m.position.set(x0 + dx * t, y0 + dy * t - Math.sin(t * Math.PI) * 0.04, z0 + dz * t);
      m.rotation.set(i * 0.7, i * 0.5, 0);
      this.christmasGroup.add(m);
    }
  }

  _addStringLights(x0, y0, z0, x1, y1, z1, sagAmt = 0.06, bulbCount = 8) {
    const wireMat = createPS1Material({ color: 0x1b2b1e });
    const bulbMats = [
      createPS1Material({ color: 0xff5242, emissive: 0xd93226, emissiveIntensity: 0.92 }),
      createPS1Material({ color: 0xffd564, emissive: 0xd4a428, emissiveIntensity: 0.92 }),
      createPS1Material({ color: 0x52d66b, emissive: 0x24963a, emissiveIntensity: 0.92 }),
      createPS1Material({ color: 0x6cb8ff, emissive: 0x2b74c2, emissiveIntensity: 0.92 }),
    ];
    for (let i = 0; i <= bulbCount; i++) {
      const t = i / bulbCount;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sagAmt;
      const pz = z0 + (z1 - z0) * t;
      if (i > 0 && i < bulbCount) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.056, 0.042), bulbMats[i % bulbMats.length]);
        bulb.position.set(px, py - 0.025, pz);
        this.christmasGroup.add(bulb);
      } else {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), wireMat);
        pin.position.set(px, py, pz);
        this.christmasGroup.add(pin);
      }
    }
  }

  _addHolidayGarland(x0, z0, x1, z1, y0, y1 = null, sagAmt = 0.22) {
    const endY = y1 !== null ? y1 : y0;
    const dx = x1 - x0;
    const dy = endY - y0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(5, Math.floor(len * 2.2));
    const pineMat = createPS1Material({ color: 0x225e2e });
    const bulbMats = [
      createPS1Material({ color: 0xeb3b3b, emissive: 0xaa2020, emissiveIntensity: 0.78 }),
      createPS1Material({ color: 0xf0c94c, emissive: 0x9e7d18, emissiveIntensity: 0.78 }),
      createPS1Material({ color: 0x3ec458, emissive: 0x1b7a2c, emissiveIntensity: 0.78 }),
    ];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sag = Math.sin(t * Math.PI) * sagAmt;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const py = y0 + dy * t - sag;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), pineMat);
      puff.position.set(px, py, pz);
      this.christmasGroup.add(puff);
      if (i > 0 && i < steps && i % 2 === 0) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), bulbMats[i % bulbMats.length]);
        bulb.position.set(px, py - 0.07, pz);
        this.christmasGroup.add(bulb);
      }
    }
  }

  _buildChristmasDecorations() {
    const Y2 = GAME_CONFIG.FLOOR2_Y;

    // 1. Preserved "Merry Kyrsmas" 3D Posters + Additional Holiday Posters across BOTH Floors!
    this._addChristmasPoster(-3.2, 2.08, -10.34, 1.72, 1.08, 0,             'SHORNJAYS HOLIDAY SHIFT', 0);
    this._addChristmasPoster( 4.34, 1.92,  7.40, 1.48, 0.94, -Math.PI / 2,  'WELCOME TO SHORNJAYS',    1);
    this._addChristmasPoster(12.5, 1.92, -4.66, 1.44, 0.90,  Math.PI,       'BREAK ROOM & SNACKS',     2);
    this._addChristmasPoster(14.1, 1.92, -2.34, 1.46, 0.92,  0,             'DEV TEAM HOLIDAY CRUNCH', 0);
    this._addChristmasPoster(-14.2, 1.92, -2.34, 1.24, 0.78, 0,             'SECURITY OFFICE MEMO',    1);
    this._addChristmasPoster( 3.2, 5.95, -2.94, 1.40, 0.88,  0,             '2F RESIDENTIAL SUITES',   2);
    this._addChristmasPoster(-5.66, 5.92, -6.80, 1.38, 0.86, -Math.PI / 2,  "BAILEY'S HOLIDAY SUITE",  0);
    // Additional holiday posters in 2F Bedroom 2, Bedroom 3, Living Room & 1F Storage corridor!
    this._addChristmasPoster( 10.8, Y2 + 1.92, -10.34, 1.36, 0.84, 0,        'ROHAN & SANJAY SUITE',    1);
    this._addChristmasPoster(-10.8, Y2 + 1.92,   1.46, 1.34, 0.84, 0,        'DAVUD & ARKIN SUITE',     2);
    this._addChristmasPoster( 15.94, Y2 + 1.92,  4.40, 1.36, 0.86, -Math.PI / 2, 'UPSTAIRS LOUNGE',     0);
    this._addChristmasPoster(  0.0,  2.10, -15.14, 1.42, 0.88, 0,            'SERVER ROOM HOLIDAY',     1);

    // 2. Decorative 3D Christmas Hats placed naturally around monitors, desks, tables & water cooler!
    const hatSpots = [
      { pos: [-3.40, 1.21, -8.96], rot: [0.08,  0.40,  0.14], scale: 0.88 }, // 1F NW Monitor
      { pos: [ 3.40, 1.21, -8.96], rot: [0.06, -0.55, -0.12], scale: 0.88 }, // 1F NE Monitor
      { pos: [-8.40, 1.47, -9.60], rot: [0.04,  0.80,  0.08], scale: 0.95 }, // 1F Water Cooler Jug
      { pos: [13.55, 0.76, -6.15], rot: [0.02, -0.30,  0.05], scale: 0.92 }, // 1F Kitchenette Break Table
      { pos: [12.15, 0.78,  1.05], rot: [0.04,  1.20, -0.06], scale: 0.94 }, // 1F Conference Table
      { pos: [-11.80, 1.54, 2.15], rot: [0.05,  0.25,  0.10], scale: 0.82 }, // 1F Security Desk Monitor
      { pos: [ 9.45, 4.50,  4.10], rot: [0.02, -0.70,  0.05], scale: 0.92 }, // 2F Living Room Coffee Table
      { pos: [-6.40, 4.96, -4.40], rot: [0.03,  0.60, -0.08], scale: 0.92 }, // 2F Bailey's Mini-Fridge
      { pos: [ 3.80, 1.21, -4.64], rot: [0.05,  2.40,  0.10], scale: 0.86 }, // 1F SE Monitor
      { pos: [10.80, Y2 + 1.21, -9.76], rot: [0.06, -0.4, 0.12], scale: 0.86 }, // 2F Bed 2 Monitor
    ];
    for (const hs of hatSpots) {
      const h = buildChristmasHat(hs.scale);
      h.position.set(...hs.pos);
      h.rotation.set(...hs.rot);
      this.christmasGroup.add(h);
    }

    // 3. Floor-Standing Office Christmas Trees w/ Ornaments, Wrapped Presents & Soft Warm Glow!
    this._addMiniChristmasTree( 4.45, 0.0, -2.15, 2.25, true, true);   // 1F Main Hall Reception Tree!
    this._addMiniChristmasTree(15.05, 0.0,  5.35, 1.95, true, true);   // 1F Conference Room Corner Tree!
    this._addMiniChristmasTree(14.95, Y2,   2.35, 2.05, true, true);   // 2F Apartment Living Room Tree!
    // Tabletop Mini Christmas Trees across desks & counters
    this._addMiniChristmasTree(12.2,  0.78,  3.35, 1.08, false, false); // Conference Room table
    this._addMiniChristmasTree(14.3,  0.98, -9.85, 0.86, false, false); // Kitchenette counter
    this._addMiniChristmasTree(-3.85, 0.78, -5.05, 0.72, false, false); // Main Hall SW Workstation
    this._addMiniChristmasTree(-14.25, Y2 + 0.78, -9.45, 0.74, false, false); // Bailey's Suite Desk
    this._addMiniChristmasTree( 11.42, Y2 + 0.78, -9.72, 0.68, false, false); // Bedroom 2 Desk

    // 4. Festive Garland Swags along Ceiling Beams, Hallways, Doorframes & BOTH Staircase Handrails!
    this._addHolidayGarland(-5.0, -3.1,  5.0, -3.1, 3.12);
    this._addHolidayGarland(-8.8, -10.2, 8.8, -10.2, 3.14);
    this._addHolidayGarland( 9.1, -8.3,  9.1, -6.5, 2.52);  // Kitchen doorway header
    this._addHolidayGarland(-8.9, -8.3, -8.9, -6.5, 2.52);  // Storage doorway header
    this._addHolidayGarland(-1.1, -10.32, 1.1, -10.32, 2.54, null, 0.12); // Back Room doorway
    this._addHolidayGarland(-4.2,  3.65, 4.2,  3.65, 3.10);
    this._addHolidayGarland(-5.2, -2.92, 5.2, -2.92, 6.95);
    this._addHolidayGarland(-14.5, -2.92, -6.2, -2.92, 6.92); // 2F West Hallway
    this._addHolidayGarland(  6.2, -2.92, 14.5, -2.92, 6.92); // 2F East Hallway
    // Sloped Grand Staircase Handrail Garlands (1F Z=+8.35 Y=0.95 -> 2F Z=+2.85 Y=4.95!)
    this._addHolidayGarland(-1.86, 8.32, -1.86, 2.88, 0.96, Y2 + 0.96, 0.08);
    this._addHolidayGarland( 1.86, 8.32,  1.86, 2.88, 0.96, Y2 + 0.96, 0.08);

    // 5. Shimmering Tinsel around Workstation Cubicles, Kitchenette Counter & Doorframes!
    this._addTinselStrip(-4.22, 1.46, -9.38, -2.58, 1.46, -9.38, 0xe8c448); // NW Cubicle gold tinsel
    this._addTinselStrip( 2.58, 1.46, -9.38,  4.22, 1.46, -9.38, 0xd93838); // NE Cubicle red tinsel
    this._addTinselStrip( 9.95, 0.96, -9.38, 15.25, 0.96, -9.38, 0xe6e8ee); // Kitchenette counter silver tinsel
    this._addTinselStrip(-11.55, Y2 + 2.46, -2.96, -9.45, Y2 + 2.46, -2.96, 0xe8c448); // Bailey's door lintel
    this._addTinselStrip(  9.45, Y2 + 2.46, -2.96, 11.55, Y2 + 2.46, -2.96, 0x3ec458); // Bed 2 door lintel
    this._addTinselStrip(-13.38, 0.91, 1.72, -10.22, 0.91, 1.72, 0xd93838); // Security Desk front tinsel

    // 6. Festive String Lights around Windows & Noticeboards (subtle Evening Shift glow!)
    this._addStringLights(-12.45, 2.58,  6.32, -9.95, 2.58,  6.32, 0.08, 9);  // Security Office window
    this._addStringLights( 10.45, 2.58,  6.32, 13.15, 2.58,  6.32, 0.08, 9);  // Conference south window
    this._addStringLights( -3.95, 2.56, 10.48,  3.95, 2.56, 10.48, 0.14, 14); // Entrance sidelights & doors
    this._addStringLights( -1.25, Y2 + 2.28, 10.46, 1.25, Y2 + 2.28, 10.46, 0.08, 9); // Stairwell 2F window
    this._addStringLights(-15.92, Y2 + 2.48, -7.95, -15.92, Y2 + 2.48, -5.65, 0.08, 9); // Bailey's window
    this._addStringLights(  9.45, Y2 + 2.48,  7.52,  12.15, Y2 + 2.48,  7.52, 0.08, 9); // Living Room window
    this._addStringLights(-11.80, Y2 + 2.38, -10.30, -9.40, Y2 + 2.38, -10.30, 0.06, 9); // Bailey's Corkboard
    this._addStringLights( 15.90, 2.54, 0.65, 15.90, 2.54, 3.35, 0.08, 9); // Conference Whiteboard
    this._addStringLights( -4.32, 2.34, 7.42, -4.32, 2.34, 8.98, 0.06, 7); // Entrance Directory Board

    // Subtle warm festive ambient light in Main Hall Entrance atrium (strictly Evening Shift!)
    const entFestLight = new THREE.PointLight(0xffbe72, 0, 10.5, 1.3);
    entFestLight.position.set(0.0, 2.7, 9.2);
    this.christmasGroup.add(entFestLight);
    this.props.christmasLights.push({ light: entFestLight, baseIntensity: 3.0 });

    // 7. Christmas Wreaths on Key Walls & Door Headers
    this._addChristmasWreath( 0.0,  2.94, 10.48, Math.PI, 1.12);         // Above Front Entrance Doors
    this._addChristmasWreath(-10.5, Y2 + 2.02, -3.08, Math.PI, 0.92);   // Inside Bailey's Suite Door Wall
    this._addChristmasWreath( 0.0,  Y2 + 2.68, -2.94, 0, 0.95);         // 2F Hallway above Bathroom Door
    this._addChristmasWreath(12.5,  2.15, -10.34, 0, 0.92);             // 1F Kitchenette Back Wall
    this._addChristmasWreath(-15.92, 2.10, 0.65, Math.PI / 2, 0.85);    // 1F Security Office West Wall

    // 8. Christmas Stockings hung along 2F Living Room, Bailey's Bookshelf & Kitchenette!
    const stockColors = [0xb82424, 0x226834, 0x2a4e88, 0xb82424, 0x226834];
    for (let i = 0; i < 5; i++) {
      // Five main cast stockings hung along 2F Living Room South wall above sofa!
      this._addChristmasStocking(8.75 + i * 0.52, Y2 + 1.48, 7.52, Math.PI, stockColors[i]);
    }
    for (let i = 0; i < 3; i++) {
      // Three stockings along 1F Kitchenette counter ledge
      this._addChristmasStocking(10.8 + i * 0.65, 0.90, -9.36, 0, stockColors[i]);
    }
    this._addChristmasStocking(-14.6, Y2 + 2.06, -4.10, 0, 0xb82424); // Bailey's bookshelf stocking

    // 9. Small Festive Desk Accessories (Candy-Cane Jars & Holiday Ornaments on Desks!)
    const jarGlass = createPS1Material({ color: 0xd8eef5, transparent: true, opacity: 0.65 });
    const caneRed = createPS1Material({ color: 0xd82828 });
    for (const [jx, jy, jz] of [
      [-3.05, 0.84, -8.98], [3.08, 0.84, -8.95], [13.15, 0.82, -6.35], [-11.35, 0.96, 2.38], [9.95, Y2 + 0.54, 4.02],
    ]) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.13, 7), jarGlass);
      jar.position.set(jx, jy, jz);
      const cane1 = this._box(jx - 0.015, jy + 0.04, jz, 0.014, 0.16, 0.014, caneRed, this.christmasGroup);
      cane1.rotation.z = 0.18;
      const cane2 = this._box(jx + 0.015, jy + 0.04, jz, 0.014, 0.16, 0.014, this.mats.whitePlastic, this.christmasGroup);
      cane2.rotation.z = -0.15;
      this.christmasGroup.add(jar);
    }
  }

  // =========================================================================
  // TWO PHYSICAL 3D CARDBOARD STANDEE CUTOUTS (Actual Supplied Transparent PNGs!)
  //   - Exact subject preserved with clean transparent edges
  //   - Corrugated cardboard backing layer (matching silhouette!) + thickness
  //   - Folding rear cardboard easel stand & base foot so they stand physically!
  // =========================================================================
  _addCardboardStandee(asset, heightMeters, x, floorY, z, rotY, floorNum) {
    if (!asset || !asset.dataUrl) return;
    const aspect = asset.width / Math.max(1, asset.height);
    const widthMeters = heightMeters * aspect;

    const standee = new THREE.Group();
    standee.position.set(x, floorY, z);
    standee.rotation.y = rotY;

    // Front printed cutout texture & silhouette-matched corrugated cardboard back texture
    const img = new Image();
    const frontTex = new THREE.Texture(img);
    frontTex.magFilter = THREE.NearestFilter;
    frontTex.minFilter = THREE.NearestFilter;
    frontTex.generateMipmaps = false;
    frontTex.colorSpace = THREE.SRGBColorSpace;

    const backCanvas = document.createElement('canvas');
    backCanvas.width = 128;
    backCanvas.height = Math.max(64, Math.round(128 / Math.max(0.25, aspect)));
    const backCtx = backCanvas.getContext('2d');
    const backTex = new THREE.CanvasTexture(backCanvas);
    backTex.magFilter = THREE.NearestFilter;
    backTex.minFilter = THREE.NearestFilter;
    backTex.generateMipmaps = false;

    img.onload = () => {
      frontTex.needsUpdate = true;
      // Paint exact matching silhouette in corrugated brown cardboard for back & edge thickness!
      const bw = backCanvas.width, bh = backCanvas.height;
      backCtx.clearRect(0, 0, bw, bh);
      backCtx.drawImage(img, 0, 0, bw, bh);
      backCtx.globalCompositeOperation = 'source-in';
      backCtx.fillStyle = '#9c7b52';
      backCtx.fillRect(0, 0, bw, bh);
      // Subtle vertical corrugated cardboard fluting lines on the back!
      backCtx.fillStyle = 'rgba(60, 42, 22, 0.28)';
      for (let gx = 0; gx < bw; gx += 4) backCtx.fillRect(gx, 0, 1, bh);
      backCtx.globalCompositeOperation = 'source-over';
      backTex.needsUpdate = true;
    };
    img.src = asset.dataUrl;

    const frontMat = new THREE.MeshLambertMaterial({
      map: frontTex,
      alphaTest: 0.38,
      side: THREE.FrontSide,
    });
    const cardboardEdgeMat = new THREE.MeshLambertMaterial({
      map: backTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    });
    const easelMat = createPS1Material({ color: 0x8e6e48 });
    const tapeMat = createPS1Material({ color: 0xc2aa86 });

    // Front artwork face (z = +0.012)
    const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(widthMeters, heightMeters), frontMat);
    frontPlane.position.set(0, heightMeters / 2 + 0.015, 0.012);
    standee.add(frontPlane);

    // Stacked cardboard thickness slices (gives unmistakable physical cardboard cutout edge depth!)
    for (const zOff of [0.004, -0.004, -0.012]) {
      const slice = new THREE.Mesh(new THREE.PlaneGeometry(widthMeters, heightMeters), cardboardEdgeMat);
      slice.position.set(0, heightMeters / 2 + 0.015, zOff);
      standee.add(slice);
    }

    // Rear folding cardboard easel wing + triangular support fin + flat floor foot pad!
    const easelH = heightMeters * 0.72;
    const easelDepth = Math.min(0.42, widthMeters * 0.48);
    // Vertical backing spine glued to back of cutout
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, easelH, 0.022), easelMat);
    spine.position.set(0, easelH / 2 + 0.02, -0.026);
    standee.add(spine);

    // Angled rear triangular cardboard strut prop
    const strutShape = new THREE.Shape();
    strutShape.moveTo(0, 0);
    strutShape.lineTo(easelDepth, 0);
    strutShape.lineTo(0, easelH * 0.88);
    strutShape.closePath();
    const strutGeo = new THREE.ExtrudeGeometry(strutShape, { depth: 0.022, bevelEnabled: false });
    const strut = new THREE.Mesh(strutGeo, easelMat);
    strut.rotation.y = Math.PI / 2; // Extends cleanly rearward along -Z!
    strut.position.set(-0.011, 0.015, -0.026);
    standee.add(strut);

    // Flat cardboard/wood floor stabilizer strip at base
    const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(widthMeters * 0.56, 0.022, easelDepth * 0.78), tapeMat);
    baseFoot.position.set(0, 0.011, -easelDepth * 0.24);
    standee.add(baseFoot);

    this.group.add(standee);
    // Compact collision box around the standee base (keeps walkways 100% unobstructed)
    const rad = Math.min(0.42, widthMeters * 0.36);
    this._addObstacle(floorNum, x - rad, x + rad, z - rad, z + rad);
  }

  _buildCardboardCutouts() {
    // 1. Bunny w/ Purple Santa Hat & Sword Standee — 1F Main Hall NW Reception Corner (non-obstructing!)
    this._addCardboardStandee(CUTOUT_ASSETS.bunny, 1.06, -6.55, 0.0, -9.45, 0.44, 1);

    // 2. Olive-Haired Anime Character Standee — 1F Main Hall NE Corner beside potted plant (life-size!)
    this._addCardboardStandee(CUTOUT_ASSETS.anime, 1.66,  6.55, 0.0, -9.45, -0.44, 1);
  }

  // =========================================================================
  // PHYSICAL EXTERIOR PARKING LOT, PLAYER'S PARKED CAR & RYAN THOMAS'S NOTE
  // Accessible through the 1F Entrance Double Doors (Z = +10.60 -> +28.0)
  // during Evening Shift, Night 1 Safe Window (12 AM – 3 AM), Dev Mode & Night 5 Endings!
  // =========================================================================
  _buildExteriorParkingLot() {
    const ext = new THREE.Group();
    this.group.add(ext);

    // Dark weathered asphalt lot & concrete entrance apron
    const asphaltMat = createPS1Material({ color: 0x1e2128 });
    const concreteMat = createPS1Material({ color: 0x52565e });
    const stripeMat = createPS1Material({ color: 0xc2b886 });
    const sidingMat = createPS1Material({ color: 0x2c323b });
    const trimMat = createPS1Material({ color: 0x464e58 });
    const pineTrunkMat = createPS1Material({ color: 0x2a1f18 });
    const pineLeafMat = createPS1Material({ color: 0x101d16 });

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(54, 34), asphaltMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.01, 27.4);
    ext.add(ground);

    // Raised entrance sidewalk curb along Z = 10.6..13.2
    this._box(0, 0.03, 11.9, 14.0, 0.06, 2.6, concreteMat, ext);

    // Painted white/yellow parking stall dividers
    for (const sx of [-7.2, -4.0, -0.4, 3.2, 6.8]) {
      this._box(sx, 0.01, 19.6, 0.14, 0.015, 5.2, stripeMat, ext);
    }

    // Exterior SHORNJAYS Two-Storey South Facade (flanking entrance doorway Z = +10.68)
    this._box(-9.0, 3.85, 10.72, 14.7, 7.7, 0.16, sidingMat, ext);
    this._box( 9.0, 3.85, 10.72, 14.7, 7.7, 0.16, sidingMat, ext);
    this._box( 0.0, 5.15, 10.72,  3.5, 5.1, 0.16, sidingMat, ext); // Above front entrance doors
    // Entrance concrete canopy & steel support columns
    this._box(0, 2.86, 12.15, 5.6, 0.22, 3.0, trimMat, ext);
    this._box(-2.55, 1.42, 13.40, 0.18, 2.84, 0.18, this.mats.darkMetal, ext);
    this._box( 2.55, 1.42, 13.40, 0.18, 2.84, 0.18, this.mats.darkMetal, ext);

    // Backlit Exterior "SHORNJAYS" Sign on Roofline Fascia (matching Opening Sequence!)
    const signTex = makeCanvasTexture(256, 64, (sctx) => {
      sctx.fillStyle = '#0d1520';
      sctx.fillRect(0, 0, 256, 64);
      sctx.strokeStyle = '#6f8ea8';
      sctx.lineWidth = 4;
      sctx.strokeRect(4, 4, 248, 56);
      sctx.fillStyle = '#d4e8ff';
      sctx.font = 'bold 30px monospace';
      sctx.textAlign = 'center';
      sctx.fillText('SHORNJAYS', 128, 43);
    });
    const extSignMat = createPS1Material({
      map: signTex,
      emissive: new THREE.Color(0x9ec4e8),
      emissiveMap: signTex,
      emissiveIntensity: 0.65,
    });
    const extSign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.35), extSignMat);
    extSign.position.set(0, 4.9, 10.84);
    ext.add(extSign);
    this.nightDimMats.push({ mat: extSignMat, dayEmissive: 0.65 });

    // Tall Sodium Parking Lot Streetlamp Pole (off while player is indoors at night; lights up lot when outside!)
    this._box(6.8, 3.2, 17.6, 0.18, 6.4, 0.18, this.mats.darkMetal, ext);
    this._box(6.1, 6.3, 17.6, 1.5, 0.14, 0.22, this.mats.darkMetal, ext);
    const bulbMat = createPS1Material({ color: 0xffd28c, emissive: 0xffc470, emissiveIntensity: 0.9 });
    this._box(5.45, 6.18, 17.6, 0.42, 0.12, 0.28, bulbMat, ext);
    this.nightControls.exteriorLotLight = new THREE.PointLight(0xffcb88, 0.0, 34.0, 1.0);
    this.nightControls.exteriorLotLight.position.set(5.4, 5.8, 17.6);
    ext.add(this.nightControls.exteriorLotLight);

    // Perimeter Low-Poly Isolated Forest Pines enclosing the Parking Lot
    const addPine = (px, pz, scale = 1.0) => {
      const p = new THREE.Group();
      p.position.set(px, 0, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.26 * scale, 2.2 * scale, 6), pineTrunkMat);
      trunk.position.y = 1.1 * scale;
      p.add(trunk);
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(
          new THREE.ConeGeometry((1.8 - i * 0.35) * scale, (2.7 - i * 0.25) * scale, 6),
          pineLeafMat
        );
        c.position.y = (2.7 + i * 1.45) * scale;
        p.add(c);
      }
      ext.add(p);
    };
    const treeCoords = [
      [-15.5, 14.5, 1.1], [-16.0, 20.0, 1.25], [-15.2, 26.5, 1.15],
      [ 15.5, 14.5, 1.15], [ 16.0, 20.5, 1.2], [ 15.2, 26.8, 1.1],
      [-11.5, 29.8, 1.3], [-6.2, 30.6, 1.2], [6.4, 30.5, 1.25], [11.8, 29.6, 1.3],
      [-13.0, 33.0, 1.4], [13.2, 32.8, 1.35],
    ];
    for (const [tx, tz, sc] of treeCoords) addPine(tx, tz, sc);

    // =========================================================================
    // PLAYER'S RECOGNIZABLE DARK-NAVY PARKED SEDAN (From Opening Forest Drive!)
    // Parked nose-in toward Shornjays entrance at (-2.2, 0, 19.6)
    // =========================================================================
    const car = new THREE.Group();
    car.position.set(-2.2, 0.0, 19.6);
    const bodyMat = createPS1Material({ color: 0x1b2738 });
    const trimDark = createPS1Material({ color: 0x101318 });
    const glassMat = createPS1Material({ color: 0x1a2a38, emissive: 0x0b1520, emissiveIntensity: 0.35 });
    const headLightMat = createPS1Material({ color: 0xfff0c2, emissive: 0xffdf9a, emissiveIntensity: 0.75 });
    const tailLightMat = createPS1Material({ color: 0xb8221e, emissive: 0x9c1814, emissiveIntensity: 0.55 });
    const rimMat = createPS1Material({ color: 0x8a929a });

    // Lower body & hood/trunk
    this._box(0, 0.56, 0.0, 1.86, 0.62, 4.30, bodyMat, car);
    // Upper greenhouse cabin
    this._box(0, 1.12, 0.18, 1.62, 0.54, 2.08, bodyMat, car);
    // Sloped front windshield facing building (-Z) & rear glass (+Z)
    const fWind = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.08), glassMat);
    fWind.position.set(0, 1.09, -0.92);
    fWind.rotation.x = 0.48;
    car.add(fWind);
    const rWind = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 0.08), glassMat);
    rWind.position.set(0, 1.09, 1.24);
    rWind.rotation.x = -0.44;
    car.add(rWind);
    // Side windows + front bumpers + wiper blades + grille
    this._box(-0.82, 1.12, 0.16, 0.04, 0.40, 1.82, glassMat, car);
    this._box( 0.82, 1.12, 0.16, 0.04, 0.40, 1.82, glassMat, car);
    this._box(0, 0.34, -2.18, 1.90, 0.24, 0.16, trimDark, car);
    this._box(0, 0.34,  2.18, 1.90, 0.24, 0.16, trimDark, car);
    this._box(0, 0.56, -2.16, 0.90, 0.20, 0.05, trimDark, car);
    // Dim parking headlights & taillights
    this._box(-0.66, 0.58, -2.16, 0.34, 0.16, 0.06, headLightMat, car);
    this._box( 0.66, 0.58, -2.16, 0.34, 0.16, 0.06, headLightMat, car);
    this._box(-0.66, 0.60,  2.16, 0.36, 0.16, 0.06, tailLightMat, car);
    this._box( 0.66, 0.60,  2.16, 0.36, 0.16, 0.06, tailLightMat, car);
    // 4 Rubber tires + hubcaps
    for (const [wx, wz] of [[-0.92, -1.32], [0.92, -1.32], [-0.92, 1.32], [0.92, 1.32]]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10), trimDark);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.34, wz);
      car.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8), rimMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.34, wz);
      car.add(hub);
    }

    ext.add(car);
    this.props.parkedCarGroup = car;
    this._addObstacle(1, -3.45, -0.95, 17.3, 21.95);

    // The glove compartment is inside the passenger side of the dashboard.
    // No marker, pickup mesh or extra light is visible through the closed car.
    this.interactables.push({
      id: 'ryan_outside_note',
      name: 'INSPECT GLOVE COMPARTMENT [E]',
      pos: new THREE.Vector3(RYAN_OUTSIDE_NOTE.pos[0], RYAN_OUTSIDE_NOTE.pos[1], RYAN_OUTSIDE_NOTE.pos[2]),
      radius: 1.75,
      floor: 1,
      ryanNoteOnly: true,
      storyData: RYAN_OUTSIDE_NOTE,
    });

    // Night 5 Good Ending Car Ignition Trigger (active ONLY during Good Ending Stage 1!)
    this.interactables.push({
      id: 'ending_car_entry',
      name: 'ENTER CAR & DRIVE TO THE BRIDGE [E]',
      pos: new THREE.Vector3(-0.7, 1.1, 19.6),
      radius: 3.4,
      floor: 1,
      endingOnly: 'good_car',
    });
  }

  // =========================================================================
  // 5 PHYSICAL NIGHTLY ENVIRONMENTAL LORE CLUES (1 MAIN CLUE PER NIGHT!)
  // =========================================================================
  _buildNightlyLoreClues() {
    const paperMat = createPS1Material({
      color: 0xefe3be,
      emissive: 0x8f7a42,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    const inkMat = createPS1Material({ color: 0x7c1d1a });

    for (const clue of NIGHTLY_LORE_CLUES) {
      const g = new THREE.Group();
      g.position.set(clue.pos[0], clue.pos[1], clue.pos[2]);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.34), paperMat);
      sheet.rotation.y = (clue.night * 0.45) - 0.6;
      g.add(sheet);
      this._box(0, 0.010, -0.05, 0.18, 0.004, 0.025, inkMat, g);
      this._box(0, 0.010,  0.03, 0.16, 0.004, 0.020, this.mats.darkMetal, g);
      this._box(0, 0.010,  0.10, 0.14, 0.004, 0.020, this.mats.darkMetal, g);
      g.visible = false;
      this.group.add(g);
      this.props.loreClueMeshes[clue.id] = g;

      this.interactables.push({
        id: `clue_${clue.id}`,
        name: `READ ${clue.title} [E]`,
        pos: new THREE.Vector3(clue.pos[0], clue.pos[1], clue.pos[2]),
        radius: 2.6,
        floor: clue.floor,
        loreClue: clue,
      });
    }
  }

  setStoryNightState(currentNight, { ryanNoteAvailable = false } = {}) {
    this.storyNight = Math.max(1, Math.min(5, Number(currentNight) || 1));
    this.ryanNoteAvailable = Boolean(ryanNoteAvailable);

    for (const clue of NIGHTLY_LORE_CLUES) {
      const m = this.props.loreClueMeshes[clue.id];
      if (m) m.visible = (clue.night <= this.storyNight);
    }
  }

  // =========================================================================
  // NIGHT 5 ENDING INTERACTIVE PROPS & 3D FACILITY FIRE VFX
  // (Strictly hidden during normal gameplay; toggled on by EndingsController!)
  // =========================================================================
  _buildNight5EndingProps() {
    const grp = new THREE.Group();
    grp.visible = false;
    this.group.add(grp);
    this.props.endingPropsGroup = grp;

    // 1. Red Jerrycan Fuel Container
    const fuel = new THREE.Group();
    const redMat = createPS1Material({ color: 0xb8221c, emissive: 0x450b08, emissiveIntensity: 0.35 });
    this._box(0, 0.24, 0, 0.34, 0.44, 0.22, redMat, fuel);
    this._box(0, 0.49, 0, 0.24, 0.06, 0.06, redMat, fuel); // Carry handle
    this._box(0.11, 0.51, 0, 0.07, 0.10, 0.07, this.mats.darkMetal, fuel); // Spout cap
    fuel.visible = false;
    grp.add(fuel);
    this.props.endingFuelMesh = fuel;

    // 2. Brass Flip Lighter
    const lighter = new THREE.Group();
    const brassMat = createPS1Material({ color: 0xd9b24c, emissive: 0x6b5218, emissiveIntensity: 0.45 });
    this._box(0, 0.06, 0, 0.10, 0.12, 0.06, brassMat, lighter);
    this._box(0, 0.13, 0, 0.08, 0.04, 0.05, this.mats.lightMetal, lighter);
    lighter.visible = false;
    grp.add(lighter);
    this.props.endingLighterMesh = lighter;

    // 3. 1F Main Hall Ignition Spot (Bad Ending: pour fuel & ignite Shornjays!)
    const ign = new THREE.Group();
    ign.position.set(0.0, 0.02, -1.6);
    const spillMat = createPS1Material({ color: 0x16120c, emissive: 0x3b2408, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 });
    const spill = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.02, 12), spillMat);
    ign.add(spill);
    ign.visible = false;
    grp.add(ign);
    this.props.endingIgniteGroup = ign;

    // Register Ending Interactables (dynamically repositioned by configureEndingProps)
    this.interactables.push(
      {
        id: 'ending_pickup_fuel',
        name: 'TAKE FUEL CAN [E]',
        pos: new THREE.Vector3(-12.5, 0.4, -7.2),
        radius: 2.7,
        floor: 1,
        endingOnly: 'fuel',
      },
      {
        id: 'ending_pickup_lighter',
        name: 'TAKE BRASS LIGHTER [E]',
        pos: new THREE.Vector3(12.4, 0.95, -8.5),
        radius: 2.7,
        floor: 1,
        endingOnly: 'lighter',
      },
      {
        id: 'ending_ignite_facility',
        name: 'POUR FUEL & IGNITE SHORNJAYS [E]',
        pos: new THREE.Vector3(0.0, 0.6, -1.6),
        radius: 3.0,
        floor: 1,
        endingOnly: 'ignite_facility',
      }
    );

    // 4. 3D Facility Burning Fire & Ember VFX Group (for Canon Bad Ending: SHORN ESCAPES!)
    const fireGrp = new THREE.Group();
    fireGrp.visible = false;
    this.group.add(fireGrp);
    this.props.facilityFireGroup = fireGrp;

    const flameMatOuter = createPS1Material({ color: 0xff5a14, emissive: 0xff4408, emissiveIntensity: 1.5, transparent: true, opacity: 0.88 });
    const flameMatInner = createPS1Material({ color: 0xffe066, emissive: 0xffc830, emissiveIntensity: 1.8, transparent: true, opacity: 0.92 });

    const flameSpots = [
      // Main Hall blaze
      [0.0, 0.0, -1.6, 1.4], [-1.8, 0.0, -2.4, 1.2], [1.9, 0.0, -2.0, 1.25],
      [-0.6, 0.0, 1.2, 1.15], [1.2, 0.0, 1.8, 1.1], [-2.4, 0.0, 4.8, 1.1],
      // Entrance Lobby & Front Doorway flames visible from Parking Lot!
      [0.0, 0.0, 8.6, 1.35], [-1.5, 0.0, 9.8, 1.2], [1.5, 0.0, 9.8, 1.2],
      [-2.8, 1.2, 10.75, 1.0], [2.8, 1.2, 10.75, 1.0],
      [-0.9, 0.0, 10.85, 1.05], [0.9, 0.0, 10.85, 1.05],
      // Upper roofline glow flames
      [-3.5, 4.2, 10.8, 0.9], [3.5, 4.2, 10.8, 0.9], [0.0, 3.0, 11.1, 1.1],
    ];
    for (let i = 0; i < flameSpots.length; i++) {
      const [fx, fy, fz, sc] = flameSpots[i];
      const fPair = new THREE.Group();
      fPair.position.set(fx, fy, fz);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.55 * sc, 2.2 * sc, 6), flameMatOuter);
      outer.position.y = 1.05 * sc;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.32 * sc, 1.5 * sc, 5), flameMatInner);
      inner.position.y = 0.72 * sc;
      fPair.add(outer, inner);
      fireGrp.add(fPair);
      this.props.fireFlames.push({ grp: fPair, baseScale: sc, phase: i * 1.17 });
    }

    // Rising glowing fire embers
    const emberMat = createPS1Material({ color: 0xffaa33, emissive: 0xff7711, emissiveIntensity: 1.8 });
    for (let i = 0; i < 28; i++) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), emberMat);
      const bx = (Math.random() - 0.5) * 10.0;
      const bz = -2.0 + Math.random() * 15.0;
      e.position.set(bx, 0.5 + Math.random() * 5.0, bz);
      fireGrp.add(e);
      this.props.fireEmbers.push({ mesh: e, bx, bz, speed: 1.1 + Math.random() * 1.8, phase: Math.random() * 6.28 });
    }

    // 3 Dynamic Flickering Fire PointLights (Main Hall, Entrance Doorway, Exterior Facade)
    for (const [lx, ly, lz, dist] of [[0, 2.2, -1.6, 20], [0, 2.2, 9.6, 22], [0, 3.2, 13.5, 28]]) {
      const fl = new THREE.PointLight(0xff6b1c, 0.0, dist, 1.0);
      fl.position.set(lx, ly, lz);
      fireGrp.add(fl);
      this.nightControls.fireLights.push(fl);
    }
  }

  configureEndingProps({ active = false, fuelPos = null, lighterPos = null, showIgnite = false } = {}) {
    if (!this.props.endingPropsGroup) return;
    this.props.endingPropsGroup.visible = Boolean(active);

    const fInt = this.interactables.find(i => i.id === 'ending_pickup_fuel');
    const lInt = this.interactables.find(i => i.id === 'ending_pickup_lighter');

    if (this.props.endingFuelMesh) {
      this.props.endingFuelMesh.visible = Boolean(active && fuelPos);
      if (fuelPos) {
        this.props.endingFuelMesh.position.set(fuelPos[0], fuelPos[1], fuelPos[2]);
        if (fInt) fInt.pos.set(fuelPos[0], fuelPos[1] + 0.25, fuelPos[2]);
      }
    }
    if (this.props.endingLighterMesh) {
      this.props.endingLighterMesh.visible = Boolean(active && lighterPos);
      if (lighterPos) {
        this.props.endingLighterMesh.position.set(lighterPos[0], lighterPos[1], lighterPos[2]);
        if (lInt) lInt.pos.set(lighterPos[0], lighterPos[1] + 0.1, lighterPos[2]);
      }
    }
    if (this.props.endingIgniteGroup) {
      this.props.endingIgniteGroup.visible = Boolean(active && showIgnite);
    }
  }

  updateFacilityFire(dt, time, intensity) {
    this.props.fireIntensity = Math.max(0, Math.min(1, intensity));
    const fg = this.props.facilityFireGroup;
    if (!fg) return;
    if (this.props.fireIntensity <= 0.005) {
      fg.visible = false;
      for (const fl of this.nightControls.fireLights) fl.intensity = 0;
      return;
    }
    fg.visible = true;
    const inten = this.props.fireIntensity;
    for (const f of this.props.fireFlames) {
      const flick = 0.78 + Math.sin(time * 14 + f.phase) * 0.18 + Math.cos(time * 23 + f.phase * 1.7) * 0.10;
      const sc = inten * flick;
      f.grp.scale.set(sc, sc * (0.9 + Math.sin(time * 11 + f.phase) * 0.22), sc);
      f.grp.rotation.y = time * 1.2 + f.phase;
    }
    for (const em of this.props.fireEmbers) {
      em.mesh.position.y += em.speed * dt * (0.6 + inten);
      em.mesh.position.x = em.bx + Math.sin(time * 2.4 + em.phase) * 0.55;
      if (em.mesh.position.y > 7.8) em.mesh.position.y = 0.4 + Math.random() * 0.8;
    }
    for (let i = 0; i < this.nightControls.fireLights.length; i++) {
      const fl = this.nightControls.fireLights[i];
      const pulse = 0.82 + Math.sin(time * 16 + i * 2.1) * 0.18;
      fl.intensity = 34.0 * inten * pulse;
    }
  }

  _registerDayInspectables() {
    for (const item of DAY_INSPECTABLES) {
      this.interactables.push({
        id: `inspect_${item.id}`,
        name: `INSPECT ${item.title} [E]`,
        pos: new THREE.Vector3(item.pos[0], item.pos[1], item.pos[2]),
        radius: 2.4,
        floor: item.pos[1] >= 3.0 ? 2 : 1,
        dayOnly: true,
        inspectData: item,
      });
    }
  }

  // =========================================================================
  // TWO-STOREY + STAIRCASE + VENT FLOOR-AWARE WALKABLE COLLISION SOLVER
  // =========================================================================
  _setupCollisionZones() {
    const r = GAME_CONFIG.PLAYER_RADIUS;

    this.walkZones = [
      // === 1F ROOMS & DOOR THRESHOLDS (floor: 1, y = 0.0) ===
      { id: '1F_BACK',       floor: 1, minX: -4.6 + r,  maxX:  4.6 - r, minZ: -15.2 + r, maxZ: -10.4 - r },
      { id: '1F_BACK_D',     floor: 1, minX: -1.2 + r,  maxX:  1.2 - r, minZ: -10.8,     maxZ: -10.0 },
      { id: '1F_MAIN_UP',    floor: 1, minX: -9.0 + r,  maxX:  9.0 - r, minZ: -10.4 + r, maxZ:  -3.0 - r },
      { id: '1F_MAIN_LO',    floor: 1, minX: -5.2 + r,  maxX:  5.2 - r, minZ:  -3.6,     maxZ:   3.6 - r },
      { id: '1F_STOR',       floor: 1, minX: -16.0 + r, maxX: -9.0 - r, minZ: -10.4 + r, maxZ:  -4.6 - r },
      { id: '1F_STOR_D',     floor: 1, minX: -9.5,      maxX: -8.5,     minZ:  -8.4 + r, maxZ:  -6.4 - r },
      { id: '1F_KITCH',      floor: 1, minX:  9.0 + r,  maxX: 16.0 - r, minZ: -10.4 + r, maxZ:  -4.6 - r },
      { id: '1F_KITCH_D',    floor: 1, minX:  8.5,      maxX:  9.5,     minZ:  -8.4 + r, maxZ:  -6.4 - r },
      // West Corridor & exact doorway threshold into Main Hall (zero corner wall clipping!)
      { id: '1F_WCORR',      floor: 1, minX: -16.0 + r, maxX: -9.0 - r, minZ:  -4.6 + r, maxZ:  -2.4 - r },
      { id: '1F_WCORR_D',    floor: 1, minX:  -9.5,     maxX: -8.5,     minZ:  -4.6 + r, maxZ:  -3.0 - r },
      { id: '1F_OFFICE',     floor: 1, minX: -16.0 + r, maxX: -7.4 - r, minZ:  -2.4 + r, maxZ:   6.4 - r },
      { id: '1F_OFF_ND',     floor: 1, minX: -12.2 + r, maxX: -10.2 - r,minZ:  -2.9,     maxZ:  -1.9, blockKey: 'northClosed' },
      { id: '1F_OFF_ED',     floor: 1, minX:  -7.9,     maxX:  -6.9,    minZ:   0.2 + r, maxZ:   2.2 - r, blockKey: 'eastClosed' },
      { id: '1F_SW_VEST',    floor: 1, minX:  -7.4 + r, maxX:  -5.2 - r,minZ:  -2.4 + r, maxZ:   3.6 - r },
      { id: '1F_SW_MAIN_D',  floor: 1, minX:  -5.7,     maxX:  -4.7,    minZ:   0.0 + r, maxZ:   2.4 - r },
      // East Corridor & exact doorway threshold into Main Hall (zero corner wall clipping!)
      { id: '1F_ECORR',      floor: 1, minX:   9.0 + r, maxX:  16.0 - r,minZ:  -4.6 + r, maxZ:  -2.4 - r },
      { id: '1F_ECORR_D',    floor: 1, minX:   8.5,     maxX:   9.5,    minZ:  -4.6 + r, maxZ:  -3.0 - r },
      { id: '1F_PARTY',      floor: 1, minX:   7.4 + r, maxX:  16.0 - r,minZ:  -2.4 + r, maxZ:   6.4 - r },
      { id: '1F_PARTY_ND',   floor: 1, minX:  10.2 + r, maxX:  12.2 - r,minZ:  -2.9,     maxZ:  -1.9 },
      { id: '1F_PARTY_WD',   floor: 1, minX:   6.9,     maxX:   7.9,    minZ:   0.2 + r, maxZ:   2.2 - r },
      { id: '1F_SE_VEST',    floor: 1, minX:   5.2 + r, maxX:   7.4 - r,minZ:  -2.4 + r, maxZ:   3.6 - r },
      { id: '1F_SE_MAIN_D',  floor: 1, minX:   4.7,     maxX:   5.7,    minZ:   0.0 + r, maxZ:   2.4 - r },
      // Entrance Lobby (Z=+3.6..+10.6) & Flanking passages strictly outside Stairwell side walls (X = ±2.0)!
      { id: '1F_ENT_W',      floor: 1, minX:  -4.4 + r, maxX:  -2.0 - r,minZ:   3.2,     maxZ:  10.6 - r },
      { id: '1F_ENT_E',      floor: 1, minX:   2.0 + r, maxX:   4.4 - r,minZ:   3.2,     maxZ:  10.6 - r },
      { id: '1F_ENT_S',      floor: 1, minX:  -4.4 + r, maxX:   4.4 - r,minZ:   8.4 + r, maxZ:  10.6 - r },
      // Functional Front Entrance Double Door Threshold -> Exterior Parking Lot (Unlocked Day, N1 0-3AM, Dev & N5 Endings!)
      { id: '1F_FRONT_D',    floor: 1, minX:  -1.6 + r, maxX:   1.6 - r,minZ:  10.0,     maxZ:  11.4, blockKey: 'frontLocked' },
      { id: 'EXT_LOT',       floor: 1, minX: -14.2 + r, maxX:  14.2 - r,minZ:  10.6 + r, maxZ:  27.8 - r },

      // === PHYSICAL GRAND STAIRCASE (smooth ramp Y: 0.0 at Z=8.4 -> 4.0 at Z=2.8, strictly inside X ±2.0!) ===
      { id: 'STAIRS',        floor: 'stairs', minX: -2.0 + r, maxX: 2.0 - r, minZ: 2.4, maxZ: 8.8 },

      // === 2F RESIDENTIAL ROOMS & HALLWAYS (floor: 2, y = 4.0) ===
      { id: '2F_HALL_C',     floor: 2, minX:  -5.6 + r, maxX:   5.6 - r, minZ:  -3.0 + r, maxZ:   2.8 - r },
      { id: '2F_HALL_W',     floor: 2, minX: -16.0 + r, maxX:  -5.0,     minZ:  -3.0 + r, maxZ:  -0.4 - r },
      { id: '2F_HALL_E',     floor: 2, minX:   5.0,     maxX:  16.0 - r, minZ:  -3.0 + r, maxZ:  -0.4 - r },
      { id: '2F_BATH',       floor: 2, minX:  -5.6 + r, maxX:   5.6 - r, minZ: -10.4 + r, maxZ:  -3.0 - r },
      { id: '2F_BATH_D',     floor: 2, minX:  -0.65 + r,maxX:   0.65 - r,minZ:  -3.5,     maxZ:  -2.5, blockKey: 'bathClosed' },
      { id: '2F_BAILEYS',    floor: 2, minX: -16.0 + r, maxX:  -5.6 - r, minZ: -10.4 + r, maxZ:  -3.0 - r },
      { id: '2F_BAILEYS_D',  floor: 2, minX: -11.6 + r, maxX:  -9.4 - r, minZ:  -3.5,     maxZ:  -2.5 },
      { id: '2F_BED2',       floor: 2, minX:   5.6 + r, maxX:  16.0 - r, minZ: -10.4 + r, maxZ:  -3.0 - r },
      { id: '2F_BED2_D',     floor: 2, minX:   9.4 + r, maxX:  11.6 - r, minZ:  -3.5,     maxZ:  -2.5 },
      { id: '2F_BED3_ALC',   floor: 2, minX: -11.6 + r, maxX:  -9.4 - r, minZ:  -0.8,     maxZ:   1.9 },
      { id: '2F_BED3',       floor: 2, minX: -16.0 + r, maxX:  -5.6 - r, minZ:   1.4 + r, maxZ:   7.6 - r },
      { id: '2F_LIVE_ALC',   floor: 2, minX:   9.4 + r, maxX:  11.6 - r, minZ:  -0.8,     maxZ:   1.9 },
      { id: '2F_LIVE',       floor: 2, minX:   5.6 + r, maxX:  16.0 - r, minZ:   1.4 + r, maxZ:   7.6 - r },

      // === 1F PHYSICAL 3D VENTILATION DUCT NETWORK (floor: 1, isVent: true) ===
      { id: 'VENT_HATCH',    floor: 1, isVent: true, minX: -16.5,     maxX: -15.5,    minZ:  -1.6 + r, maxZ:  -0.2 - r, blockKey: 'ventClosed' },
      { id: 'VENT_ENTRY',    floor: 1, isVent: true, minX: -18.2 + r, maxX: -16.0 - r,minZ:  -1.6 + r, maxZ:  -0.2 - r },
      { id: 'VENT_WEST_RUN', floor: 1, isVent: true, minX: -18.2 + r, maxX: -16.6 - r,minZ: -14.0 + r, maxZ:  -0.2 - r },
      { id: 'VENT_NORTH',    floor: 1, isVent: true, minX: -18.2 + r, maxX:  -5.2 - r,minZ: -14.0 + r, maxZ: -12.4 - r },
    ];
  }

  _zoneFloorY(zone, z) {
    if (zone.floor === 1) return GAME_CONFIG.FLOOR1_Y;
    if (zone.floor === 2) return GAME_CONFIG.FLOOR2_Y;
    // Smooth linear stair elevation from Z=8.4 (Y=0.0) -> Z=2.8 (Y=4.0)
    const t = Math.max(0, Math.min(1, (8.4 - z) / (8.4 - 2.8)));
    return t * GAME_CONFIG.FLOOR2_Y;
  }

  /**
   * Resolves player movement across BOTH floors, smooth 3D staircase elevation,
   * Security Office door seals, 2F Bathroom door, and 1F ventilation ducts with zero clipping or tunneling.
   */
  resolvePlayerPosition(prevX, prevFloorY, prevZ, nextX, nextZ, doorsState) {
    const findValidZone = (x, z) => {
      // Explicit anti-tunneling plane barriers when closed!
      if (doorsState.ventClosed && prevFloorY < 1.0 && ((prevX >= -15.95 && x < -15.8) || (prevX < -15.95 && x >= -15.95))) {
        return null;
      }
      if (doorsState.northClosed && prevFloorY < 1.0 && prevX < -7.4 && ((prevZ >= -2.35 && z < -2.2) || (prevZ < -2.35 && z >= -2.35))) {
        return null;
      }
      if (doorsState.eastClosed && prevFloorY < 1.0 && prevZ > -2.4 && ((prevX <= -7.45 && x > -7.6) || (prevX > -7.45 && x <= -7.45))) {
        return null;
      }
      if (doorsState.bathClosed && prevFloorY >= 3.5 && Math.abs(x) < 1.5 && ((prevZ >= -2.95 && z < -2.8) || (prevZ < -2.95 && z >= -3.1))) {
        return null;
      }
      if (doorsState.frontLocked && prevFloorY < 1.0 && Math.abs(x) < 2.2 && ((prevZ <= 10.55 && z > 10.35) || (prevZ > 10.55 && z <= 10.7))) {
        return null;
      }

      let bestZone = null;
      let bestDy = Infinity;
      for (const zb of this.walkZones) {
        if (zb.blockKey && doorsState[zb.blockKey]) continue;
        if (x >= zb.minX && x <= zb.maxX && z >= zb.minZ && z <= zb.maxZ) {
          const zy = this._zoneFloorY(zb, z);
          const dy = Math.abs(zy - prevFloorY);
          if (dy <= 0.85 && dy < bestDy) {
            bestDy = dy;
            bestZone = zb;
          }
        }
      }
      if (!bestZone) return null;

      // Check solid furniture obstacles on matching floor
      const fNum = bestZone.floor === 2 ? 2 : 1;
      for (const ob of this.obstacles) {
        if (ob.floor !== fNum) continue;
        if (x > ob.minX && x < ob.maxX && z > ob.minZ && z < ob.maxZ) return null;
      }
      return bestZone;
    };

    let fx = prevX, fz = prevZ;
    let zone = findValidZone(nextX, nextZ);
    if (zone) {
      fx = nextX; fz = nextZ;
    } else if ((zone = findValidZone(nextX, prevZ))) {
      fx = nextX; fz = prevZ;
    } else if ((zone = findValidZone(prevX, nextZ))) {
      fx = prevX; fz = nextZ;
    } else {
      zone = findValidZone(prevX, prevZ);
    }

    const floorY = zone ? this._zoneFloorY(zone, fz) : prevFloorY;
    const insideVent = Boolean(zone && zone.isVent) || (fx < -16.05 && floorY < 1.0);
    const floorNum = floorY >= 2.2 ? 2 : 1;
    return { x: fx, floorY, z: fz, insideVent, floor: floorNum };
  }

  getPlayerLocationName(x, floorY, z) {
    if (floorY < 1.0 && x < -16.0) {
      if (z > -2.5) return '1F VENT — OFFICE ENTRY';
      if (z > -6.5) return '1F VENT — WEST FAN';
      if (z > -11.0) return '1F VENT — CENTRAL WIRING';
      if (x < -8.8) return '1F VENT — HVAC COIL';
      return '1F VENT — REAR AIR VALVE';
    }
    if (floorY > 0.35 && floorY < 3.65) return 'STAIRCASE (1F ↔ 2F)';
    if (floorY >= 3.65) {
      if (z < -3.0 && x < -5.6) return "2F — BAILEY'S SUITE (BED 1)";
      if (z < -3.0 && x > 5.6)  return '2F — BEDROOM 2 (ROHAN & SANJAY)';
      if (z < -3.0)             return '2F — BATHROOM';
      if (z > 1.4 && x < -5.6)  return '2F — BEDROOM 3 (DAVUD & ARKIN)';
      if (z > 1.4 && x > 5.6)   return '2F — APARTMENT LIVING ROOM';
      return '2F — UPSTAIRS HALLWAY';
    }
    if (z < -10.4) return '1F — BACK ROOM (SERVERS & HVAC)';
    if (x < -9.0 && z < -4.6) return '1F — STORAGE';
    if (x > 9.0 && z < -4.6)  return '1F — KITCHENETTE & BREAK ROOM';
    if (x < -7.4 && z >= -2.4) return '1F — SECURITY OFFICE';
    if (x > 7.4 && z >= -2.4)  return '1F — PARTY / CONFERENCE ROOM';
    if (z > 10.6 && floorY < 1.0) return 'EXTERIOR — PARKING LOT';
    if (z > 3.6 && Math.abs(x) < 4.5) return '1F — MAIN ENTRANCE';
    if (x < -9.0 && z >= -4.6 && z < -2.4) return '1F — WEST CORRIDOR';
    if (x > 9.0 && z >= -4.6 && z < -2.4)  return '1F — EAST CORRIDOR / RESTROOM';
    return '1F — MAIN HALL WORKSPACE';
  }

  update(dt, time, state) {
    // 1. Animate Top-Anchored Roller-Shutter Security Doors & Vent Shutter (ZERO 2F floor poke-through!)
    const doorSpeed = state.systems?.OFFICE_FUSES?.broken ? 4.4 : 9.5;
    const tNorth = (!this.isDayMode && state.doors.northClosed) ? 1.0 : 0.06;
    const tEast  = (!this.isDayMode && state.doors.eastClosed)  ? 1.0 : 0.06;
    const tVent  = (!this.isDayMode && state.doors.ventClosed)  ? 1.0 : 0.06;

    this.doors.northScale += (tNorth - this.doors.northScale) * Math.min(1, dt * doorSpeed);
    this.doors.eastScale  += (tEast  - this.doors.eastScale)  * Math.min(1, dt * doorSpeed);
    this.doors.ventScale  += (tVent  - this.doors.ventScale)  * Math.min(1, dt * doorSpeed);

    this.doors.northMesh.scale.y = this.doors.northScale;
    this.doors.eastMesh.scale.y  = this.doors.eastScale;
    this.doors.ventMesh.scale.y  = this.doors.ventScale;

    // 1b. Animate Hinged 2F Bathroom Door (0 rad closed -> +1.62 rad open cleanly inward into bathroom!)
    if (this.doors.bathPivot) {
      const targetBath = state.doors.bathClosed ? 0.0 : 1.62;
      this.doors.bathAngle += (targetBath - this.doors.bathAngle) * Math.min(1, dt * 7.5);
      this.doors.bathPivot.rotation.y = this.doors.bathAngle;
    }

    // 1b2. Animate Front Double Entrance Doors (Swing outward into lot when unlocked!)
    if (this.doors.frontLPivot && this.doors.frontRPivot) {
      const frontOpen = !state.doors.frontLocked;
      const targetOpen = frontOpen ? 1.0 : 0.0;
      this.doors.frontOpenBlend += (targetOpen - this.doors.frontOpenBlend) * Math.min(1, dt * 6.0);
      this.doors.frontLPivot.rotation.y = -this.doors.frontOpenBlend * 1.48;
      this.doors.frontRPivot.rotation.y =  this.doors.frontOpenBlend * 1.48;
      if (this.props.frontLockLedMat) {
        const col = frontOpen ? 0x39c44f : 0xd6362b;
        this.props.frontLockLedMat.color.setHex(col);
        this.props.frontLockLedMat.emissive.setHex(col);
      }
    }

    // 1c. Animate Security Room Vault Door & Status LED (Code 2568 unlocks Developer Testing Mode!)
    if (this.doors.vaultPivot) {
      const targetVault = state.devUnlocked ? -1.45 : 0.0;
      this.doors.vaultAngle += (targetVault - this.doors.vaultAngle) * Math.min(1, dt * 6.0);
      this.doors.vaultPivot.rotation.y = this.doors.vaultAngle;
      if (this.props.vaultLedMat) {
        const col = state.devUnlocked ? 0x3ee060 : 0xe8a530;
        this.props.vaultLedMat.color.setHex(col);
        this.props.vaultLedMat.emissive.setHex(col);
      }
    }

    // 2. Button LED indicators
    const setLed = (mat, hex) => { if (mat) { mat.color.setHex(hex); mat.emissive.setHex(hex); } };
    setLed(this.props.buttonMats.northDoor,   state.doors.northClosed ? 0xd6362b : 0x3b9646);
    setLed(this.props.buttonMats.eastDoor,    state.doors.eastClosed  ? 0xd6362b : 0x3b9646);
    setLed(this.props.buttonMats.ventHatch,   state.doors.ventClosed  ? 0xd6362b : 0x3b9646);
    setLed(this.props.buttonMats.northLight,  state.doors.northLight  ? 0xffe285 : 0x473d20);
    setLed(this.props.buttonMats.eastLight,   state.doors.eastLight   ? 0xffe285 : 0x473d20);
    setLed(this.props.buttonMats.cooler,      state.coolerOn ? (state.systems.COOLER_COIL.broken ? 0xd6362b : 0x45c7ff) : 0x382020);
    setLed(this.props.buttonMats.officeLight, state.officeLightOn     ? 0xffd278 : 0x2b2922);

    for (const [id, mat] of Object.entries(this.props.systemLampMats)) {
      const sys = state.systems[id];
      if (!sys) continue;
      if (sys.broken) setLed(mat, Math.sin(time * 9) > 0 ? 0xff2b1f : 0x440806);
      else if (sys.health < 45) setLed(mat, 0xe8a530);
      else setLed(mat, 0x39c44f);
    }

    // 3. Nighttime Office Light Flicker, Hallway Door Spotlights & Overheat Warning (disabled in Day & Dev Mode!)
    const calmMode = this.isDayMode || this.isDevMode;
    const wiringBroken = !calmMode && state.systems.WIRING.broken;
    const rohanFlicker = !calmMode && state.rohanNear ? (Math.sin(time * 28) > -0.1 ? 0.85 : 0.15) : 1.0;
    const flick = wiringBroken ? (Math.sin(time * 37) * Math.sin(time * 13) > -0.25 ? 0.85 : 0.08) : rohanFlicker;

    if (!calmMode) {
      for (const f of this.nightControls.officeLights) {
        const lit = state.officeLightOn && f.nightIntensity > 0.1;
        f.light.intensity = lit ? f.nightIntensity * flick : 0;
        f.tube.material = (lit && flick > 0.3) ? this.mats.fluorOn : this.mats.fluorOff;
      }
      this.nightControls.northDoorLight.intensity = state.doors.northLight ? 16.0 * flick : 0;
      this.nightControls.eastDoorLight.intensity  = state.doors.eastLight  ? 16.0 * flick : 0;

      // Keep exterior vent bulbs OFF in Night Shift unless player is crawling inside the ducts!
      for (const vl of this.nightControls.ventLights) {
        vl.light.intensity = state.insideVent ? 2.1 : 0.0;
      }

      if (state.temperature >= GAME_CONFIG.TEMP_WARN) {
        const sev = (state.temperature - GAME_CONFIG.TEMP_WARN) / (GAME_CONFIG.TEMP_LETHAL - GAME_CONFIG.TEMP_WARN);
        this.nightControls.officeWarning.intensity = (0.5 + 0.5 * Math.sin(time * (4 + sev * 8))) * 4.2 * sev;
      } else {
        this.nightControls.officeWarning.intensity = 0;
      }

      if (wiringBroken && state.insideVent && Math.random() < dt * 2.5) this.nightControls.sparkLight.intensity = 6.0;
      else this.nightControls.sparkLight.intensity = Math.max(0, this.nightControls.sparkLight.intensity - dt * 24);

      // Exterior Night Lighting Toggle: ONLY illuminate the Parking Lot when player physically walks OUTSIDE
      // (or during Night 5 endings) so looking out the Security Room doors inside remains 100% genuine pitch black!
      const playerOutside = Boolean(state.playerOutside || (state.playerZ != null && state.playerZ > 10.65) || state.endingMode);
      if (playerOutside) {
        this.scene.background.setHex(0x030710);
        this.scene.fog.color.setHex(0x040812);
        this.scene.fog.near = 6.5;
        this.scene.fog.far = 42.0;
        this.hemiLight.color.setHex(0x283a5c);
        this.hemiLight.groundColor.setHex(0x10141c);
        this.hemiLight.intensity = 0.34;
        if (this.nightControls.exteriorLotLight) this.nightControls.exteriorLotLight.intensity = 28.0;
      } else {
        this.scene.background.setHex(0x000000);
        this.scene.fog.color.setHex(0x000000);
        this.scene.fog.near = 3.2;
        this.scene.fog.far = 9.0;
        this.hemiLight.intensity = 0.0;
        if (this.nightControls.exteriorLotLight) this.nightControls.exteriorLotLight.intensity = 0.0;
      }
    } else {
      this.nightControls.northDoorLight.intensity = this.isDevMode && state.doors.northLight ? 16.0 : 0;
      this.nightControls.eastDoorLight.intensity  = this.isDevMode && state.doors.eastLight  ? 16.0 : 0;
      this.nightControls.officeWarning.intensity = 0;
      this.nightControls.sparkLight.intensity = 0;
      if (this.nightControls.exteriorLotLight) this.nightControls.exteriorLotLight.intensity = this.isDayMode ? 16.0 : 12.0;
    }

    // 4. Mechanical Animations (Fans & Cooler Compressor)
    this.props.deskFan.rotation.z += dt * (wiringBroken ? 1.5 : 7.5);
    this.props.westVentFan.rotation.x += dt * (state.systems.WEST_FAN.broken ? 0.4 * Math.sin(time * 15) : 5.5);

    if (!this.isDayMode && state.coolerOn && !state.systems.COOLER_COIL.broken) {
      const vib = state.systems.COOLER_COIL.health < 45 ? 0.032 : 0.015;
      this.props.coolerUnit.position.set(
        this.props.coolerBasePos.x + (Math.random() - 0.5) * vib,
        this.props.coolerBasePos.y,
        this.props.coolerBasePos.z + (Math.random() - 0.5) * vib
      );
      this.nightControls.coolerBeacon.intensity = this.isDevMode ? 1.6 : 0.0;
    } else {
      this.props.coolerUnit.position.copy(this.props.coolerBasePos);
      this.nightControls.coolerBeacon.intensity = this.isDayMode ? 0.4 : 0.0;
    }

    // 5. Update 3D Wall Status Board & Desk Monitor (~6Hz)
    this._boardAccum = (this._boardAccum || 0) + dt;
    if (this._boardAccum >= 0.16) {
      this._boardAccum = 0;
      this._redrawWallBoard(state);
      this._redrawDeskMonitor(state, time);
    }
  }

  _redrawWallBoard(state) {
    const ctx = this.props.statusBoardCtx;
    if (!ctx) return;
    ctx.fillStyle = '#090e0c';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#4a6050';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 62);

    if (this.isDayMode) {
      ctx.fillStyle = '#ff8888';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('MERRY KYRSMAS!', 8, 15);
      ctx.fillStyle = '#9cf09e';
      ctx.font = '9px monospace';
      ctx.fillText('EVENING SHIFT 7PM', 8, 30);
      ctx.fillText('DEEPWOKEN CRUNCH', 8, 44);
      ctx.fillText('2F SUITES OPEN', 8, 57);
    } else if (this.isDevMode) {
      ctx.fillStyle = '#8ef5c8';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('DEV TEST MODE', 8, 15);
      ctx.fillStyle = '#cfe5ff';
      ctx.font = '8px monospace';
      ctx.fillText('SAFE AI LAB ACTIVE', 8, 30);
      ctx.fillText('PLAYER: INVISIBLE', 8, 43);
      ctx.fillText('HORROR: DISABLED', 8, 56);
    } else {
      const temp = Math.round(state.temperature);
      ctx.fillStyle = temp >= GAME_CONFIG.TEMP_DANGER ? '#ff4433' : temp >= GAME_CONFIG.TEMP_WARN ? '#ffbb44' : '#96f29b';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`TEMP:${temp}C`, 6, 15);
      ctx.fillStyle = state.coolerOn ? '#64c8ff' : '#7b877d';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(state.coolerOn ? 'CLR:ON' : 'CLR:OFF', 80, 14);
      Object.keys(SYSTEM_DEFS).forEach((id, i) => {
        const sys = state.systems[id];
        const y = 21 + i * 8;
        ctx.fillStyle = '#aeb8af';
        ctx.font = '7px monospace';
        ctx.fillText(SYSTEM_DEFS[id].shortLabel, 6, y + 6);
        ctx.fillStyle = '#1b241e';
        ctx.fillRect(46, y + 1, 56, 5);
        const pct = Math.max(0, Math.min(1, sys.health / 100));
        ctx.fillStyle = sys.broken ? '#ff3322' : pct < 0.45 ? '#f0a630' : '#4ad65b';
        ctx.fillRect(46, y + 1, Math.round(56 * pct), 5);
        ctx.fillStyle = sys.broken ? '#ff4a3d' : '#85a689';
        ctx.fillText(sys.broken ? 'ERR' : 'OK', 106, y + 6);
      });
    }
    this.props.statusBoardTex.needsUpdate = true;
  }

  _redrawDeskMonitor(state, time) {
    const ctx = this.props.deskMonitorCtx;
    if (!ctx) return;
    const active = Boolean(state.pcActive);
    const night = !this.isDayMode;

    // Classic Windows XS teal desktop miniature on the 3D CRT monitor!
    ctx.fillStyle = active ? '#2e6574' : (night ? '#1a3a45' : '#265664');
    ctx.fillRect(0, 0, 128, 96);

    // Miniature desktop icons on left edge
    ctx.fillStyle = '#c84238'; ctx.fillRect(8, 10, 10, 9);
    ctx.fillStyle = '#f0e8c0'; ctx.fillRect(8, 26, 10, 8);
    ctx.fillStyle = night ? '#3c8c58' : '#6c3430'; ctx.fillRect(8, 42, 10, 8);

    // Classic open window preview on desktop
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(30, 12, 88, 60);
    ctx.fillStyle = '#0a2a6b';
    ctx.fillRect(32, 14, 84, 11);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px monospace';
    ctx.fillText(night ? 'CCTV-NET' : 'WINDOWS XS', 35, 22);

    ctx.fillStyle = night ? '#0a1216' : '#f2f0ea';
    ctx.fillRect(34, 28, 80, 40);
    ctx.fillStyle = night ? '#7ce084' : '#1f3644';
    ctx.font = '7px monospace';
    if (night) {
      ctx.fillText(`CAM ${state.activeCamCode || '1F-01'}`, 38, 41);
      ctx.fillText('ONLINE', 38, 54);
      if (Math.floor(time * 2) % 2 === 0) {
        ctx.fillStyle = '#e84038';
        ctx.fillRect(102, 32, 6, 6);
      }
    } else {
      ctx.fillText('XS WORKSTATION', 36, 42);
      ctx.fillText('READY', 36, 54);
    }

    // Bottom Windows XS silver taskbar + Start button
    ctx.fillStyle = '#c8c4bc';
    ctx.fillRect(0, 84, 128, 12);
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(2, 86, 22, 8);
    ctx.fillStyle = '#181a1c';
    ctx.font = 'bold 6px monospace';
    ctx.fillText('Start', 4, 92);

    // Subtle CRT refresh scanline & HDD LED flicker
    const sy = Math.floor((time * 28) % 96);
    ctx.fillStyle = 'rgba(180, 230, 255, 0.14)';
    ctx.fillRect(0, sy, 128, 3);

    if (this.props.deskMonitorMat) {
      this.props.deskMonitorMat.emissiveIntensity = active ? 1.2 : (night ? 0.95 : 0.85);
    }
    if (this.nightControls.deskCrtLight) {
      this.nightControls.deskCrtLight.intensity = active ? 6.8 : (night ? 4.4 : 3.6);
    }
    if (this.props.pcHddLedMat) {
      this.props.pcHddLedMat.emissiveIntensity = (Math.sin(time * 13.0) > 0.35 || active) ? 1.0 : 0.18;
    }

    this.props.deskMonitorTex.needsUpdate = true;
  }
}
