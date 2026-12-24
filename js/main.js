/**
 * 5 Nights at Shornjays — Main Game Controller
 *
 * Powers all game phases inside the exact same two-storey 3D building:
 *   - FNAF-INSPIRED MAIN MENU: Minimalist black/static title screen with live 3D Mamu-Shorn
 *     on the right, New Game (90s interactive drive) & Continue (localStorage save progression).
 *   - 90-SECOND OPENING DRIVE: Interactive first-person commuter driving, Shorn road crossing,
 *     facility arrival & Deepwoken team greeting into Evening Shift (7 PM).
 *   - EVENING SHIFT (7 PM): Christmas-decorated workplace, 2-floor exploration, Bailey's Suite,
 *     physical Security Desk PC (Windows XS: Store, Emails; CCTV locked until midnight).
 *   - NIGHT SHIFT (12 AM – 6 AM): Pitch-black halls, Windows XS live 14-camera 3D CCTV with
 *     animatronic camera posing, animated blast doors, temperature/cooler balance, 1F vents,
 *     Enraged Davud + Budgee rush, and progressive Night 1–5 save tracking.
 *   - DEVELOPER TESTING MODE (Hidden Vault Code 2568): Neutral blank AI lab, invisible player,
 *     zero horror/audio, noclip Freecam, AI event feed & 3D debug tools.
 */

import { Office, displayPower, startBlackout, endBlackout, OFFICE, beginOffice, tickOffice, tickBlackout, persistOffice, clearOffice } from './office.js';
import { addEvidence, restoreEvidence, showEvidence, updateGuidance, advanceIntro, greeting } from './guidance.js';
import * as THREE from 'three';
import {
  GAME_CONFIG,
  CAMERA_DEFS,
  SYSTEM_DEFS,
  DAY_INSPECTABLES,
  EVENING_HANDOVER_META,
  getNightDifficulty,
} from './config.js';
import { NetworkBus } from './network.js';
import { createTextureLibrary, PS1PostPipeline } from './graphics.js';
import { HorrorAudio } from './audio.js';
import { ShornjaysWorld } from './world.js';
import { createCharacterModel, animateCharacterModel, createFirstPersonDocRig } from './characters.js';
import { CharacterManager } from './npcs.js';
import { CameraSystem } from './cameras.js';
import { MaintenanceSystem } from './maintenance.js';
import { WindowsXS } from './windows_xs.js';
import { JUMPSCARE_FACES } from './jumpscare_faces.js';
import { EndingsController, ENDING_METADATA } from './endings.js';
import { MultiplayerClient } from './multiplayer_client.js';
import {
  OpeningDriveSequence,
  OPENING_DURATION_DRIVE,
  OPENING_DURATION_TOTAL,
  OFFICE_INTRO_LINES,
} from './opening.js';

const $ = (id) => document.getElementById(id);
const DEV_SESSION_KEY = 'shornjays_dev_unlocked';
const SAVE_STORAGE_KEY = 'shornjays_save_v1';

// Single source of truth for gameplay controls (used directly by TAB -> Controls!)
const CONTROL_CATEGORIES = [
  {
    title: 'Movement',
    items: [
      { action: 'Walk / Crawl / Move', keys: 'W A S D' },
      { action: 'Look Around', keys: 'Mouse' },
      { action: 'Alternate Look', keys: 'Arrow Keys' },
    ],
  },
  {
    title: 'Camera and Navigation',
    items: [
      { action: 'Open / Close 2-Floor Overhead Map', keys: 'M' },
      { action: 'Switch Floor (1F / 2F) in Map & CCTV', keys: 'Q / 1 / 2' },
      { action: 'Select Camera Feed (inside CCTV-Net)', keys: '1 – 8 / Click' },
    ],
  },
  {
    title: 'Interactions',
    items: [
      { action: 'Interact (Doors, Talk, Inspect, PC, Vault)', keys: 'E' },
      { action: 'Close Active Window / Step Away', keys: 'ESC' },
      { action: 'Read collected evidence', keys: 'TAB → Evidence Log' },
      { action: 'Next greeting / skip replay', keys: 'Space / X' },
    ],
  },
  {
    title: 'Security Systems',
    items: [
      { action: 'Operate Security Doors, Lights, Cooler & Vent Hatch', keys: 'E (Aim at Switch)' },
      { action: 'Access Security Cameras (Night Shift)', keys: 'E on Desk PC → CCTV' },
      { action: 'Fire Vent Flash Strobe', keys: 'F' },
    ],
  },
  {
    title: 'Maintenance',
    items: [
      { action: 'Crawl Into 1F Maintenance Vent', keys: 'E at West Hatch' },
      { action: 'Repair Faulty Vent Panels & Fuse Box', keys: 'E on Panel' },
      { action: 'Minigame Controls', keys: 'Mouse / SPACE' },
    ],
  },
  {
    title: 'Computer Interaction (Windows XS)',
    items: [
      { action: 'Power On Security Desk Computer', keys: 'E at Security Desk' },
      { action: 'Open Store, Emails & Security Cameras', keys: 'Mouse Click' },
      { action: 'Log Off Security Computer', keys: 'ESC / Log Off' },
    ],
  },
  {
    title: 'Driving (Opening Sequence)',
    items: [
      { action: 'Adjust Speed / Brake', keys: 'W / S' },
      { action: 'Steer Vehicle', keys: 'A / D' },
      { action: 'Left / Right Turn Signal', keys: 'Z / C' },
      { action: 'Toggle Car Radio / Windshield Wipers', keys: 'R / X' },
      { action: 'Switch Ignition Off (When Parked)', keys: 'I' },
    ],
  },
  {
    title: 'Other Gameplay Mechanics',
    items: [
      { action: 'Open / Close System Menu', keys: 'TAB' },
      { action: 'Begin Night Shift (During Evening Shift)', keys: 'N' },
      { action: 'Toggle Audio Mute', keys: 'K' },
    ],
  },
];

const DEV_CONTROL_CATEGORY = {
  title: 'Developer Testing Lab',
  items: [
    { action: 'Toggle Noclip Freecam', keys: 'V' },
    { action: 'Freecam Ascend / Descend', keys: 'SPACE / SHIFT' },
    { action: 'Adjust Freecam Speed', keys: 'Wheel / + / -' },
    { action: 'Toggle Developer Debugger Panel', keys: 'B' },
    { action: 'Freeze / Resume All AI', keys: 'P' },
  ],
};

class ShornjaysGame {
  constructor() {
    this.bus = new NetworkBus();
    this.audio = new HorrorAudio();
    this.audio.listenerGame = this;
    this.evidence = [];
    this.noticeUntil = 0;
    this.nextGuide = 0;
    window.addEventListener('pagehide', () => persistOffice(this));
    this.phase = 'menu';      // 'menu' | 'opening_drive' | 'playing' | 'hat_transition' | 'ending' | 'ending_screen' | 'jumpscare' | 'gameover'
    this.mode = 'day';        // 'day' (Evening Shift ~7 PM w/ Christmas) | 'night'
    this.currentNight = 1;
    this.nightSeconds = 0;
    this.dayMinutes = 19 * 60; // Starts at 7 PM Evening Shift
    this.discoveredClues = new Set();
    this.completedNights = new Set();
    this.ryanThomasNoteFound = false;
    this.enragedLastNight = 0;
    this.endingsUnlocked = new Set();
    this.lastEnding = null;
    this.endingChoiceOpen = false;
    this.saveFlags = {};
    this.openingCompleted = false;
    this.endings = new EndingsController();

    // Main Menu selection & Shorn stage state
    this.menuSelection = 0;
    this.menuTwitchTimer = 4.6;
    this.menuTwitchRemain = 0;
    this.menuTwitchYaw = 0;
    this.menuTwitchRoll = 0;

    // Tab System Menu state
    this.tabMenuOpen = false;
    this.tabMenuSubView = 'main'; // 'main' | 'controls' | 'confirm' | 'close'
    this._wasPointerLockedBeforeTab = false;

    // 90-Second Opening Sequence + Office Deepwoken Intro + Evening->Night Hat Removal state
    this.openingSeq = null;
    this.officeIntro = { active: false, elapsed: 0, lastIdx: -1 };
    this.hatTransition = { active: false, elapsed: 0, duration: 2.35 };
    this.sceneFadeAlpha = 0;

    // Hidden Developer Testing Mode state (strictly isolated from normal gameplay!)
    this.devUnlocked = this._loadDevSession();
    this.devTestActive = false;
    this.vaultOpen = false;
    this.vaultInput = '';
    this.devDebugPanelOpen = false;
    this.devEventFeed = [];
    this.devTableAccum = 0;

    // Freecam state (active ONLY inside Developer Testing Mode!)
    this.freecamActive = false;
    this.freecamSpeed = 6.5;
    this.freecamVel = new THREE.Vector3();
    this.savedWalkState = null;

    // Facility & Door states
    this.temperature = GAME_CONFIG.TEMP_START;
    this.coolerOn = false;
    this.blackoutFaces = JUMPSCARE_FACES;
    this.officeLightOn = true;
    this.doors = {
      northClosed: false,
      eastClosed: false,
      ventClosed: false,
      northLight: false,
      eastLight: false,
      bathClosed: true,
      frontLocked: false,
    };

    // Player physical state across BOTH floors + stairs + 1F vents
    this.playerPos = new THREE.Vector3(-3.1, GAME_CONFIG.EYE_HEIGHT, 8.9);
    this.playerFloorY = 0.0;
    this.playerFloor = 1;
    this.insideVent = false;
    this.yaw = 0;
    this.pitch = -0.04;
    this.bobPhase = 0;
    this.stepDistAccum = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.strobeCooldown = 0;
    this.strobeFlash = 0;

    // UI overlay state
    this.mapOpen = false;
    this.mapFloor = 1;
    this.dialogueOpen = false;
    this.nearestTarget = null;
    this.anomalyTimer = 14;
    this.heatAlarmTimer = 0;
    this.toastTimer = 0;

    this.jumpscare = {
      active: false,
      agent: null,
      reason: '',
      timer: 0,
      duration: 1.45,
      mpSpectateAfter: false,
    };

    // Evening Shift Update Handover Task state (Single-player & shared Multiplayer)
    this.handover = {
      stage: 0,             // 0: not picked up, 1: docs collected, 2: update reviewed, 3: filed/complete
      carrierPlayerId: null,
      droppedPos: null,
      reviewed: false,
      reviewedBy: '',
      filedBy: '',
      acknowledged: false,
    };

    // Private Authoritative Co-op Multiplayer state
    this.mpModalOpen = false;
    this.mpPcObserverOnly = false;
    this.mpPcOperatorId = null;
    this.mpPcOperatorName = '';
    this.mpCctvOpen = false;
    this.mpPendingDrive = null;
    this.mpEndingState = null;
    this.mpNetNpcs = null;
    this.mpNetWorkers = null;
    this.mpNetBudgee = null;
    this.spectating = false;
    this.spectateTargetId = null;
    this.spectateCCTV = false;

    this.keys = {};
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.frameLimit = 30;
    this.nextFrameAt = null;
    try {
      if (localStorage.getItem('shornjays_frame_limit') === '60') this.frameLimit = 60;
    } catch { /* Storage may be disabled. */ }

    this._initRenderer();
    this._initMenuStage();
    this._initWorldAndCast();
    this._initMultiplayer();
    this._initWindowsXS();
    this._bindActions();
    this._bindDOMEvents();
    this._rebuildCCTVCamButtons();
    this._syncMainMenuUI();
    this._syncDevUnlockedUI();

    window.__SHORNJAYS__ = this;
    this._animate();
  }

  // =========================================================================
  // PERSISTENT SAVE SYSTEM (localStorage) + SESSION DEV UNLOCK
  // =========================================================================
  _loadDevSession() {
    try {
      return sessionStorage.getItem(DEV_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  _saveDevSession() {
    try {
      sessionStorage.setItem(DEV_SESSION_KEY, '1');
    } catch { /* ignore */ }
  }

  _readSaveData() {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.started) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  _hasValidSave() {
    return Boolean(this._readSaveData());
  }

  _saveProgress(override = {}) {
    if (this.devTestActive || this.preview) return;
    const mailState = this.winXS ? this.winXS.getEmailStateForSave() : { unlockedEmails: [], readEmails: [] };
    const payload = {
      version: 2,
      started: true,
      openingCompleted: Boolean(this.openingCompleted),
      currentNight: Math.max(1, Math.min(5, this.currentNight || 1)),
      completedNights: Array.from(this.completedNights),
      ryanThomasNoteFound: Boolean(this.ryanThomasNoteFound),
      enragedLastNight: Number(this.enragedLastNight) || 0,
      endingsUnlocked: Array.from(this.endingsUnlocked),
      lastEnding: this.lastEnding || null,
      lastShift: this.mode === 'night' ? 'night' : 'day',
      discoveredClues: Array.from(this.discoveredClues),
      evidence: this.evidence,
      unlockedEmails: mailState.unlockedEmails,
      readEmails: mailState.readEmails,
      flags: { ...this.saveFlags },
      savedAt: Date.now(),
      ...override,
    };
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch { /* ignore restricted storage */ }
    this._syncMainMenuUI();
  }

  _syncDevUnlockedUI() {
    const show = Boolean(this.devUnlocked);
    $('menuDevNightBtn')?.classList.toggle('hidden', !show);
    $('mapDevNightBtn')?.classList.toggle('hidden', !show);
    $('devNightEndBtn')?.classList.toggle('hidden', !show);
    $('vaultLaunchDevBtn')?.classList.toggle('hidden', !show);
    this._syncMainMenuSelection();
  }

  // =========================================================================
  // FNAF-INSPIRED MINIMALIST SHORN MAIN MENU STAGE & NAVIGATION
  // =========================================================================
  _initMenuStage() {
    this.menuScene = new THREE.Scene();
    this.menuScene.background = new THREE.Color(0x000000);
    this.menuScene.fog = new THREE.Fog(0x000000, 1.25, 3.6);

    this.menuCam = new THREE.PerspectiveCamera(40, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 12);
    this.menuCam.position.set(0, 0, 0);
    this.menuCam.lookAt(0, 0, -2.0);

    // Subtle oppressive darkness — ONLY Shorn's established Mamu-inspired face dimly emerges on the right!
    const amb = new THREE.AmbientLight(0x180a0c, 0.34);
    this.menuScene.add(amb);

    this.menuKeyLight = new THREE.SpotLight(0xdce2ea, 5.2, 6.8, Math.PI * 0.25, 0.72, 1.15);
    this.menuKeyLight.position.set(-0.18, 0.38, -0.32);
    const keyTgt = new THREE.Object3D();
    keyTgt.position.set(0.56, 0.04, -1.92);
    this.menuScene.add(this.menuKeyLight, keyTgt);
    this.menuKeyLight.target = keyTgt;

    this.menuRimLight = new THREE.PointLight(0x8c1818, 2.6, 3.6, 1.3);
    this.menuRimLight.position.set(1.25, 0.35, -1.60);
    this.menuScene.add(this.menuRimLight);

    // Shorn ONLY (zero other characters!) permanently held in Form B (Upright Mamu)
    this.menuShorn = createCharacterModel('shorn');
    this.menuShorn.root.position.set(0.56, -2.08, -1.92);
    this.menuShorn.root.rotation.set(0, -0.28, 0);
    this.menuScene.add(this.menuShorn.root);
    animateCharacterModel(this.menuShorn, 'idle', 0, 0, true, { formBlend: 1.0 });
  }

  _updateMenuStage(dt) {
    // Mostly unnervingly still, interrupted by brief analogue TV interference twitches!
    this.menuTwitchTimer -= dt;
    if (this.menuTwitchTimer <= 0) {
      this.menuTwitchTimer = 4.2 + Math.random() * 5.2;
      this.menuTwitchRemain = 0.11 + Math.random() * 0.14;
      this.menuTwitchYaw = (Math.random() - 0.5) * 0.36;
      this.menuTwitchRoll = (Math.random() - 0.5) * 0.28;
    }

    let twitchAmt = 0;
    if (this.menuTwitchRemain > 0) {
      this.menuTwitchRemain = Math.max(0, this.menuTwitchRemain - dt);
      twitchAmt = 1.0;
    }

    // Keep Shorn frozen in Form B Upright Mamu, with whisper-subtle breathing & rare snap twitch
    animateCharacterModel(this.menuShorn, 'idle', this.elapsed * 0.22, 0, false, { formBlend: 1.0 });
    const head = this.menuShorn.parts?.uprightHead;
    if (head) {
      head.rotation.y = twitchAmt > 0 ? this.menuTwitchYaw : Math.sin(this.elapsed * 0.32) * 0.04;
      head.rotation.z = twitchAmt > 0 ? this.menuTwitchRoll : -0.05 + Math.cos(this.elapsed * 0.25) * 0.025;
      head.rotation.x = twitchAmt > 0 ? -0.08 : 0.02;
    }

    // Dim flickering CRT spotlight grazing Shorn's eyes & crimson features
    const flick = (Math.sin(this.elapsed * 19.0) > 0.94 || twitchAmt > 0) ? 0.58 : 1.0;
    this.menuKeyLight.intensity = (4.8 + Math.sin(this.elapsed * 1.3) * 0.42) * flick;
    this.menuRimLight.intensity = (2.3 + Math.sin(this.elapsed * 0.9) * 0.32) * (twitchAmt > 0 ? 1.45 : 1.0);

    const staticLvl = Math.min(0.68, 0.15 + twitchAmt * 0.36 + (Math.random() < 0.04 ? 0.14 : 0));
    this.audio.updateMenuAmbience(true, twitchAmt);

    this.pipeline.render(this.menuScene, this.menuCam, {
      time: this.elapsed,
      cctv: true,
      dayMode: false,
      tint: [0.95, 0.90, 0.92],
      staticLevel: staticLvl,
    });
  }

  _getVisibleMenuButtons() {
    const btns = [$('menuNewGameBtn'), $('menuContinueBtn'), $('menuMultiplayerBtn')];
    if (this.devUnlocked && $('menuDevNightBtn')) btns.push($('menuDevNightBtn'));
    return btns.filter(Boolean);
  }

  _syncMainMenuUI() {
    const save = this._readSaveData();
    const contBtn = $('menuContinueBtn');
    const contSub = $('menuContinueSub');
    if (contBtn && contSub) {
      if (save) {
        contBtn.classList.remove('no-save');
        const shiftTxt = save.openingCompleted
          ? (save.lastShift === 'night' ? `Night ${save.currentNight}` : `Evening Shift · Night ${save.currentNight}`)
          : `Night ${save.currentNight}`;
        contSub.textContent = shiftTxt;
      } else {
        contBtn.classList.add('no-save');
        contSub.textContent = '';
      }
    }
    this._syncMainMenuSelection();
  }

  _syncMainMenuSelection() {
    const btns = this._getVisibleMenuButtons();
    if (btns.length === 0) return;
    this.menuSelection = ((this.menuSelection % btns.length) + btns.length) % btns.length;
    btns.forEach((b, idx) => {
      b.classList.toggle('selected', idx === this.menuSelection);
    });
  }

  _setMenuNotice(msg) {
    const el = $('menuNotice');
    if (el) el.textContent = msg || '';
  }

  startNewGame() {
    this.audio.init();
    this.audio.playSwitchClick(0.95);
    this._setMenuNotice('');
    this.currentNight = 1;
    clearOffice();
    this.evidence = [];
    this.discoveredClues.clear();
    this.completedNights.clear();
    this.ryanThomasNoteFound = false;
    this.enragedLastNight = 0;
    this.endingsUnlocked.clear();
    this.lastEnding = null;
    this.saveFlags = {};
    this.openingCompleted = false;
    this.winXS?.resetEmailStateForNewGame();
    this.winXS?.syncStoryEmails(1, false);
    this._saveProgress({ openingCompleted: false, currentNight: 1, lastShift: 'day' });
    this.startOpeningSequence();
  }

  continueSavedGame() {
    this.audio.init();
    const save = this._readSaveData();
    if (!save) {
      this.audio.playSwitchClick(0.62);
      this._setMenuNotice('NO SAVE DATA FOUND — SELECT NEW GAME');
      return;
    }
    this.audio.playSwitchClick(1.05);
    this._setMenuNotice('');
    this.currentNight = Math.max(1, Math.min(5, save.currentNight || 1));
    this.discoveredClues = new Set(Array.isArray(save.discoveredClues) ? save.discoveredClues : []);
    restoreEvidence(this, save);
    this.completedNights = new Set(Array.isArray(save.completedNights) ? save.completedNights : []);
    this.ryanThomasNoteFound = Boolean(save.ryanThomasNoteFound);
    this.enragedLastNight = Number(save.enragedLastNight) || 0;
    this.endingsUnlocked = new Set(Array.isArray(save.endingsUnlocked) ? save.endingsUnlocked : []);
    this.lastEnding = save.lastEnding || null;
    this.saveFlags = (save.flags && typeof save.flags === 'object') ? { ...save.flags } : {};
    this.openingCompleted = Boolean(save.openingCompleted);
    this.winXS?.loadEmailStateFromSave({
      unlockedEmails: save.unlockedEmails,
      readEmails: save.readEmails,
    });
    this.winXS?.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);

    if (!this.openingCompleted) {
      this.startOpeningSequence();
    } else if (save.lastShift === 'night') {
      this.startNightShift();
    } else {
      this.startDayShift({ fromOpening: false });
    }
  }

  // =========================================================================
  // RENDERER, WORLD, CAST & WINDOWS XS INITIALIZATION
  // =========================================================================
  _initRenderer() {
    const canvas = $('gameCanvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.playerCam = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 70);
    this.playerCam.rotation.order = 'YXZ';
    // Attach unobtrusive first-person handover folder prop to camera & mount camera in scene
    this.fpDocRig = createFirstPersonDocRig();
    this.playerCam.add(this.fpDocRig);
    this.scene.add(this.playerCam);

    this.flashlight = new THREE.SpotLight(0xfff1cc, 0, 14.0, Math.PI * 0.29, 0.55, 1.3);
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.jumpscareLight = new THREE.PointLight(0xffb499, 0, 5.0, 1.25);
    this.scene.add(this.jumpscareLight);

    this.pipeline = new PS1PostPipeline(this.renderer);
    this.textures = createTextureLibrary();
  }

  _initWorldAndCast() {
    this.world = new ShornjaysWorld(this.scene, this.textures);
    this.openingSeq = new OpeningDriveSequence();
    this.cameraSys = new CameraSystem(this.audio);

    this.maintenance = new MaintenanceSystem(this.audio, {
      onSystemBroken: (id, def) => {
        if (!this.devTestActive && !this.mp?.active) this.showToast(`FAULT: ${def.label} OFFLINE — ${def.location}`);
      },
      onSystemRepaired: (id, def) => {
        if (this.mp?.active) {
          this.mp.sendRepairRequest('complete', id);
        } else {
          this.showToast(`${def.label} RESTORED`);
        }
      },
      onClose: () => { if (this.phase === 'playing') this._requestLockSafe(); },
      onToast: (msg) => this.showToast(msg),
    });
    this.maintenance.bindUI($('repairPanel'), $('repairTitle'), $('repairContent'));

    this.charMgr = new CharacterManager(this.scene, this.audio, {
      onCameraInterference: (camId, amt) => {
        if (!this.devTestActive) this.cameraSys.triggerInterference(camId, amt);
      },
      onDoorBang: (side, who) => {
        if (this.devTestActive) return;
        this.shakeTimer = 0.42;
        this.shakeAmp = 0.075;
        const lbl = side === 'north' ? 'NORTH DOOR' : side === 'east' ? 'EAST DOOR' : 'VENT HATCH';
        this.showToast(`${who ? who + ' STRUCK' : 'SOMETHING STRUCK'} THE ${lbl}!`);
      },
      onJumpscare: (agent, reason) => {
        if (this.devTestActive) return;
        this._triggerJumpscare(agent, reason);
      },
      onBudgeeKill: (davudAgent, reason) => {
        if (this.devTestActive) return;
        this._triggerJumpscare(davudAgent, reason);
      },
      onEnragedDavudStart: () => {
        if (this.devTestActive) return;
        this.shakeTimer = 0.48;
        this.shakeAmp = 0.055;
        this.showToast('!! ENRAGED DAVUD — SCREAM FROM KITCHEN — SEAL ALL DOORS !!');
      },
      onEnragedPersisted: (nightNum) => {
        if (this.devTestActive) return;
        this.enragedLastNight = Number(nightNum) || this.currentNight;
        this._saveProgress();
      },
      onVincentYell: (line) => {
        if (this.mode === 'day' && !this.dialogueOpen) {
          this._openDialogue('VINCENT LIEW — 2F BATHROOM', line);
        }
      },
      onDevEvent: (msg, kind) => {
        if (this.devTestActive) this._pushDevEvent(msg, kind);
      },
      onNpcOpenBathDoor: () => {
        if (this.doors.bathClosed) this.doors.bathClosed = false;
      },
      onToast: (msg) => this.showToast(msg),
    });

    this.world.setTimeOfDay('day');
    this.charMgr.resetForMode('day');
  }

  _initWindowsXS() {
    this.winXS = new WindowsXS({
      onUiClick: () => this.audio.playSwitchClick(1.18),
      onOpen: () => {
        this._exitLockSafe();
        $('hud')?.classList.add('hidden');
        this.keys = {};
      },
      onClose: (forced) => {
        if (this.mp?.active && !this.mpPcObserverOnly) {
          this.mp.sendPcRequest('close');
        }
        this.mpPcObserverOnly = false;
        this.winXS?.setMultiplayerMode({ observerOnly: false, operatorName: '' });
        if (!forced && this.phase === 'playing') {
          $('hud')?.classList.remove('hidden');
          this._requestLockSafe();
        }
      },
      onCameraAppStateChange: (active) => {
        if (active && (this.mode === 'night' || this.devTestActive)) {
          this.cameraSys.open();
          this._rebuildCCTVCamButtons();
          this._syncCCTVHeader();
          if (this.mp?.active && !this.mpPcObserverOnly) {
            this.mp.sendPcRequest('cctv_toggle', { open: true });
          }
        } else {
          this.cameraSys.close();
          if (this.mp?.active && !this.mpPcObserverOnly) {
            this.mp.sendPcRequest('cctv_toggle', { open: false });
          }
        }
      },
      onEmailRead: (emailId) => {
        addEvidence(this, emailId);
        if (this.mp?.active) {
          this.mp.sendPcRequest('email_read', { emailId });
        } else {
          this._saveProgress();
        }
      },
      onConfirmHandoverReview: () => {
        this._confirmHandoverReview();
      },
    });
    this.winXS.bindDOM();

    // Hydrate saved email & story progression state if a save already exists
    const existing = this._readSaveData();
    if (existing) {
      this.currentNight = Math.max(1, Math.min(5, existing.currentNight || 1));
      this.ryanThomasNoteFound = Boolean(existing.ryanThomasNoteFound);
      this.enragedLastNight = Number(existing.enragedLastNight) || 0;
      this.completedNights = new Set(Array.isArray(existing.completedNights) ? existing.completedNights : []);
      this.endingsUnlocked = new Set(Array.isArray(existing.endingsUnlocked) ? existing.endingsUnlocked : []);
      this.lastEnding = existing.lastEnding || null;
      this.winXS.loadEmailStateFromSave({
        unlockedEmails: existing.unlockedEmails,
        readEmails: existing.readEmails,
      });
      this.winXS.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);
    }
  }

  _openSecurityComputer(autoOpenApp = null, source = 'monitor') {
    if (this.phase !== 'playing' || (!this.mp.active && this.mode === 'night' && this.office?.power === 0)) return;
    if (this.insideVent && !this.freecamActive) {
      this.showToast('RETURN TO SECURITY OFFICE TO USE COMPUTER');
      return;
    }
    if (this.mp?.active) {
      if (this.spectating) return;
      this.mp.sendPcRequest('open', { autoOpenApp, source });
      return;
    }
    this.audio.playPcPowerOn();
    this.winXS.setMultiplayerMode({ observerOnly: false, operatorName: '' });
    this.winXS.setHandoverReviewState(this.handover);
    this.winXS.open({
      mode: this.mode,
      devTestActive: this.devTestActive,
      autoOpenApp,
    });
    const clk = this.mode === 'day'
      ? this._formatDayClock(this.dayMinutes)
      : this._formatNightClock(this.nightSeconds);
    this.winXS.updateClock(clk);
  }

  // =========================================================================
  // EVENING SHIFT WORKPLACE TASK: "EVENING UPDATE HANDOVER" (SP + MP!)
  // =========================================================================
  _syncHandoverUIAndWorld() {
    const isDay = this.mode === 'day' && this.phase === 'playing';
    const ht = this.handover;
    this.world.setEveningTaskVisuals({
      isDay,
      stage: ht.stage,
      carrierPlayerId: ht.carrierPlayerId,
      droppedPos: ht.droppedPos,
    });

    const localId = this.mp?.active ? this.mp.localPlayerId : 'local';
    const holdingLocal = isDay && ht.stage < 3 && ht.carrierPlayerId === localId && !this.spectating;
    if (this.fpDocRig) {
      this.fpDocRig.visible = Boolean(holdingLocal);
    }

    this.winXS?.setHandoverReviewState({
      stage: ht.stage,
      reviewed: ht.reviewed,
      reviewedBy: ht.reviewedBy,
    });

    const el = $('hudHandoverTask');
    if (el) {
      if (!isDay) {
        el.textContent = '';
        el.classList.remove('done');
        return;
      }
      if (ht.stage >= 3) {
        el.textContent = ht.acknowledged
          ? 'HANDOVER COMPLETE ✓'
          : 'HANDOVER FILED ✓ — REPORT TO BAILEY';
        el.classList.add('done');
      } else if (!ht.carrierPlayerId) {
        el.textContent = ht.reviewed
          ? 'HANDOVER: GRAB DOCS AT 1F PRINTER → 2F BAILEY\'S'
          : 'HANDOVER: COLLECT DOCS AT 1F PRINTER';
        el.classList.remove('done');
      } else if (!ht.reviewed) {
        el.textContent = 'HANDOVER: REVIEW BUILD 4.8 ON 1F PC / SECURITY DESK';
        el.classList.remove('done');
      } else {
        el.textContent = 'HANDOVER: FILE PACKET AT 2F BAILEY\'S DESK';
        el.classList.remove('done');
      }
    }
  }

  _confirmHandoverReview() {
    if (this.mode !== 'day') return;
    if (this.mp?.active) {
      if (this.mpPcObserverOnly) return;
      this.mp.sendInteract('handover_review_confirm', 'world');
      return;
    }
    if (this.handover.reviewed) return;
    this.handover.reviewed = true;
    this.handover.reviewedBy = 'You';
    if (this.handover.stage < 2) this.handover.stage = 2;
    this.audio.playRepairDone();
    this._syncHandoverUIAndWorld();
    this.showToast("BUILD 4.8 REVIEWED — FILE UPDATE PACKET ON 2F BAILEY'S DESK!");
  }

  // =========================================================================
  // PRIVATE AUTHORITATIVE CO-OP MULTIPLAYER CONTROLLER & LOBBY MODAL
  // =========================================================================
  _initMultiplayer() {
    this.mp = new MultiplayerClient(this.scene, {
      onConnectionState: ({ connected, reconnecting }) => {
        if (!connected && reconnecting) {
          this.showToast('CONNECTION LOST — ATTEMPTING TO RECONNECT...');
        }
      },
      onRejoinFailed: message => {
        this._returnToMenu(true);
        this._openMpModal(false);
        this._setMpError(message);
      },
      onLobbyUpdate: (lobby) => {
        this._renderMpWaitingRoom(lobby);
        if (this.phase === 'gameover') this._syncMultiplayerGameOverButtons();
      },
      onKicked: (reason) => {
        this._returnToMenu();
        this._openMpModal(false);
        this._setMpError(reason);
      },
      onClosed: (reason) => {
        this._returnToMenu();
        this._openMpModal(false);
        this._setMpError(reason);
      },
      onFullState: (snap) => this._applyMultiplayerFullState(snap),
      onReconcile: (snap) => this._applyMultiplayerReconcile(snap),
      onTick: (tick) => this._applyMultiplayerTick(tick),
      onDriveSync: (drive) => {
        this.mpPendingDrive = drive;
      },
      onPlayerCorrect: (c) => {
        if (!this.mp.active || this.spectating) return;
        this.playerPos.x = c.x;
        this.playerPos.z = c.z;
        this.playerFloorY = c.floorY;
        this.playerFloor = c.floor;
        this.insideVent = Boolean(c.insideVent);
      },
      onDoorSync: (d) => {
        if (d.doors) this.doors = { ...this.doors, ...d.doors };
        if (d.sound === 'door_slam') this.audio.playDoorSlam(Boolean(d.closed), d.pan || 0);
        else if (d.sound === 'switch') this.audio.playSwitchClick(1.05);
        if (d.toast) this.showToast(d.toast);
      },
      onFacilitySync: (d) => {
        if (typeof d.coolerOn === 'boolean') this.coolerOn = d.coolerOn;
        if (typeof d.officeLightOn === 'boolean') this.officeLightOn = d.officeLightOn;
        if (d.sound === 'switch') this.audio.playSwitchClick(0.95);
        if (d.toast) this.showToast(d.toast);
      },
      onDoorBang: (d) => {
        this.shakeTimer = 0.42;
        this.shakeAmp = 0.075;
        this.audio.playDoorBang(d.side === 'east' ? 0.65 : -0.5, d.side === 'vent');
        const lbl = d.side === 'north' ? 'NORTH DOOR' : d.side === 'east' ? 'EAST DOOR' : 'VENT HATCH';
        this.showToast(`${d.who || 'SOMETHING'} STRUCK THE ${lbl}!`);
      },
      onDoorApproach: (d) => {
        if (d.enemyId === 'shorn') this.audio.playShornCue(d.side === 'east' ? 0.65 : -0.5);
      },
      onStrobe: () => {
        this.strobeCooldown = GAME_CONFIG.STROBE_COOLDOWN;
        this.strobeFlash = GAME_CONFIG.STROBE_DURATION;
        this.audio.playStrobeZap();
      },
      onSystemsSync: (d) => {
        if (d.systems) this._applyServerSystems(d.systems);
        if (d.toast) this.showToast(d.toast);
      },
      onPcStatus: (d) => {
        this.mpPcOperatorId = d.pcOperatorId || null;
        this.mpPcOperatorName = d.pcOperatorName || '';
        this.mpCctvOpen = Boolean(d.cctvOpen);
        if (this.winXS?.isOpen && this.mpPcObserverOnly) {
          this.winXS.setMultiplayerMode({ observerOnly: true, operatorName: this.mpPcOperatorName });
          if (!this.mpPcOperatorId) {
            this.winXS.close(false);
          }
        }
      },
      onPcGranted: (d) => {
        this.mpPcObserverOnly = Boolean(d.observerOnly);
        this.mpPcOperatorName = d.operatorName || '';
        if (typeof d.activeCamIndex === 'number') {
          this.cameraSys.select(d.activeCamIndex);
        }
        this.audio.playPcPowerOn();
        this.winXS.setMultiplayerMode({
          observerOnly: this.mpPcObserverOnly,
          operatorName: this.mpPcOperatorName,
        });
        this.winXS.setHandoverReviewState(this.handover);
        this.winXS.open({
          mode: this.mode,
          devTestActive: false,
          autoOpenApp: d.autoOpenApp || null,
        });
        const clk = this.mode === 'day'
          ? this._formatDayClock(this.dayMinutes)
          : this._formatNightClock(this.nightSeconds);
        this.winXS.updateClock(clk);
        if (this.mpPcObserverOnly) {
          this.showToast(`VIEWING SECURITY PC (OPERATED BY ${this.mpPcOperatorName.toUpperCase()})`);
        }
      },
      onCctvSync: (d) => {
        this.mpCctvOpen = Boolean(d.cctvOpen);
        if (typeof d.activeCamIndex === 'number' && this.cameraSys.activeIndex !== d.activeCamIndex) {
          this.cameraSys.select(d.activeCamIndex);
          this._rebuildCCTVCamButtons();
          this._syncCCTVHeader();
        }
        // Keep view-only PC observers synced with the active operator's CCTV screen!
        if (this.winXS?.isOpen && this.mpPcObserverOnly && this.mode === 'night') {
          if (this.mpCctvOpen && !this.winXS.isCameraAppActive()) {
            this.winXS.openApp('cameras');
          } else if (!this.mpCctvOpen && this.winXS.isCameraAppActive()) {
            this.winXS.closeApp('cameras');
          }
        }
      },
      onCctvInterference: (d) => {
        if (d?.camId) this.cameraSys.triggerInterference(d.camId, d.amount || 0.7);
      },
      onRepairGranted: (d) => {
        if (d?.systemId && this.maintenance.openRepair(d.systemId, true)) {
          this._exitLockSafe();
        }
      },
      onHandoverUpdate: (d) => {
        if (d?.handoverTask) {
          this.handover = { ...this.handover, ...d.handoverTask };
          this._syncHandoverUIAndWorld();
        }
        if (d?.toast) this.showToast(d.toast);
      },
      onDialogue: (d) => {
        if (!d?.text) return;
        const isInitiator = d.initiatorId === this.mp.localPlayerId;
        const nearSpeaker = d.pos && this.playerPos.distanceTo(new THREE.Vector3(d.pos.x, d.pos.y || 0, d.pos.z)) <= 6.5;
        if (isInitiator || nearSpeaker || d.vincentYell) {
          if (d.vincentYell) this.audio.playVincentYell();
          this._openDialogue(d.speaker || 'STAFF', d.text);
        }
      },
      onProgressionUpdate: (d) => {
        if (d?.progression) this._applyServerProgression(d.progression);
        if (d?.toast) this.showToast(d.toast);
      },
      onEnragedDavud: (d) => {
        this.shakeTimer = 0.48;
        this.shakeAmp = 0.055;
        this.audio.playDavudScream();
        if (d?.toast) this.showToast(d.toast);
      },
      onPlayerKilled: (d) => {
        if (d.playerId === this.mp.localPlayerId) {
          this._triggerMultiplayerJumpscare(d.enemyId, d.enemyName, d.reason, !d.allDead);
        } else {
          this.showToast(`${(d.playerName || 'TEAMMATE').toUpperCase()} WAS CAUGHT BY ${d.enemyName || 'HOSTILE'}!`);
        }
      },
      onGameOver: (d) => {
        if (d.blackout) {
          if (this.phase === 'blackout') endBlackout(this);
          this.outageResult = d;
          this._triggerMultiplayerJumpscare('shorn', 'SHORN', d.summary, false);
          return;
        }
        this.spectating = false;
        this.spectateCCTV = false;
        $('spectatorHud')?.classList.add('hidden');
        if (d.win) this.audio.playSixAMChime();
        if (d.nextNight) this.currentNight = d.nextNight;
        this._endGame(
          Boolean(d.win),
          d.title || (d.win ? '6 AM SURVIVED' : 'TEAM ELIMINATED'),
          d.summary || '',
          d.tip || ''
        );
        this._syncMultiplayerGameOverButtons();
      },
      onHatTransition: (d) => {
        if (this.phase === 'playing' && this.mode === 'day') {
          this.phase = 'hat_transition';
          this.hatTransition = { active: true, elapsed: 0, duration: d?.duration || 2.35 };
          this.officeIntro.active = false;
          this.dialogueOpen = false;
          this.mapOpen = false;
          this.winXS?.close(true);
          this.cameraSys.close();
          this.audio.fadeOutMusic(1.8);
          $('dialogueBox').classList.add('hidden');
          $('introSubtitleBar').classList.add('hidden');
          $('mapModal').classList.add('hidden');
          $('prompt').classList.add('hidden');
          $('transitionBanner').classList.remove('hidden');
        }
      },
      onOpeningGreeting: () => {
        this.officeIntro = { active: true, elapsed: 0, lastIdx: -1 };
      },
      onEndingChoiceOpen: (d) => {
        this.ryanThomasNoteFound = Boolean(d?.ryanThomasNoteFound);
        this.spectating = false;
        this.spectateCCTV = false;
        $('spectatorHud')?.classList.add('hidden');
        this.openNight5EndingChoice();
        const vs = $('night5VoteStatus');
        if (vs) {
          vs.textContent = 'CAST YOUR VOTE — MAJORITY DECIDES (HOST BREAKS TIES)';
          vs.classList.remove('hidden');
        }
      },
      onEndingVoteUpdate: (d) => {
        const vs = $('night5VoteStatus');
        if (!vs || !d?.votes) return;
        const vals = Object.values(d.votes);
        const badN = vals.filter(v => v === 'shorn_escapes').length;
        const goodN = vals.filter(v => v === 'the_bridge').length;
        const total = d.needed || vals.length;
        vs.textContent = `VOTES CAST: ${vals.length}/${total} · BURN SHORNJAYS: ${badN}` +
          (this.ryanThomasNoteFound ? ` · THE BRIDGE: ${goodN}` : '');
        vs.classList.remove('hidden');
      },
      onEndingUpdate: (d) => {
        if (d?.endingState) this._applyMultiplayerEndingState(d.endingState, d.driveState);
        if (d?.toast) this.showToast(d.toast);
      },
      onEndingComplete: (d) => {
        this._showEndingScreen(d?.endingId || 'shorn_escapes');
      },
      onToast: (msg) => this.showToast(msg),
    });
  }

  _applyServerSystems(sysObj) {
    if (!sysObj) return;
    for (const [id, s] of Object.entries(sysObj)) {
      if (this.maintenance.systems[id]) {
        this.maintenance.systems[id].health = s.health;
        this.maintenance.systems[id].broken = Boolean(s.broken);
      }
    }
  }

  _applyServerProgression(prog) {
    if (!prog) return;
    this.lastProgression = JSON.stringify(prog);
    this.currentNight = Math.max(1, Math.min(5, prog.currentNight || 1));
    this.ryanThomasNoteFound = Boolean(prog.ryanThomasNoteFound);
    this.enragedLastNight = Number(prog.enragedLastNight) || 0;
    this.completedNights = new Set(Array.isArray(prog.completedNights) ? prog.completedNights : []);
    this.discoveredClues = new Set(Array.isArray(prog.discoveredClues) ? prog.discoveredClues : []);
    const collected = new Set([...this.discoveredClues, ...(prog.readEmails || [])]);
    this.evidence = this.evidence.filter(e => collected.has(e.id));
    for (const id of collected) addEvidence(this, id);
    this.endingsUnlocked = new Set(Array.isArray(prog.endingsUnlocked) ? prog.endingsUnlocked : []);
    this.winXS?.loadEmailStateFromSave({
      unlockedEmails: prog.unlockedEmails || [],
      readEmails: prog.readEmails || [],
    });
    this.winXS?.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);
  }

  _applyMultiplayerFullState(snap) {
    if (!snap || !snap.world || !snap.session) return;
    this.audio.init();
    this._resetDevStateStrictly();
    this._closeMpModal();
    if (this.phase === 'blackout') endBlackout(this);
    this.keys = {};
    this.outageResult = null;
    this.spectateCCTV = false;
    this.audio.updateMenuAmbience(false);

    const w = snap.world;
    this.teamTasks = w.teamTasks;
    const status = snap.session.status;
    this._applyServerProgression(snap.progression);
    this.currentNight = w.currentNight || this.currentNight;
    this.doors = { ...this.doors, ...(w.doors || {}) };
    this.coolerOn = Boolean(w.coolerOn);
    this.officeLightOn = w.officeLightOn !== false;
    this.temperature = Number(w.temperature) || GAME_CONFIG.TEMP_START;
    this.dayMinutes = Number(w.dayMinutes) || (19 * 60);
    this.nightSeconds = Number(w.nightSeconds) || 0;
    this.mpPcOperatorId = w.pcOperatorId || null;
    this.mpPcOperatorName = w.pcOperatorName || '';
    this.mpCctvOpen = Boolean(w.cctvOpen);
    if (typeof w.activeCamIndex === 'number') this.cameraSys.select(w.activeCamIndex);
    if (w.systems) this._applyServerSystems(w.systems);
    if (w.handoverTask) this.handover = { ...this.handover, ...w.handoverTask };

    // Sync local player coordinates & alive/spectating state from server
    const me = this.mp.getLocalPlayerRecord();
    if (me) {
      this.playerPos.set(me.x, me.y || (me.floorY + GAME_CONFIG.EYE_HEIGHT), me.z);
      this.playerFloorY = me.floorY || 0;
      this.playerFloor = me.floor || 1;
      this.yaw = me.yaw || 0;
      this.pitch = me.pitch || -0.02;
      this.insideVent = Boolean(me.insideVent);
      this.spectating = !me.alive;
      this.spectateTargetId = me.spectatingTargetId || null;
    }

    this.mpNetNpcs = snap.npcs || null;
    this.mpNetWorkers = snap.workers || null;
    this.mpNetBudgee = snap.budgee || null;

    if (status === 'opening') {
      this._enterMultiplayerOpening(w.driveState);
      return;
    }

    if (status === 'ending_choice') {
      this.openNight5EndingChoice();
      const vs = $('night5VoteStatus');
      if (vs) {
        vs.textContent = 'CAST YOUR VOTE — MAJORITY DECIDES (HOST BREAKS TIES)';
        vs.classList.remove('hidden');
      }
      return;
    }

    if (status === 'ending') {
      this._enterMultiplayerEnding(w.endingState, w.driveState);
      return;
    }

    if (status === 'ending_screen') {
      this._showEndingScreen(w.endingState?.finalEndingId || 'shorn_escapes');
      return;
    }

    if (status === 'gameover' && w.gameOverInfo) {
      const go = w.gameOverInfo;
      this._endGame(Boolean(go.win), go.title, go.summary, go.tip);
      this._syncMultiplayerGameOverButtons();
      return;
    }

    // Active Evening Shift or Night Shift!
    this.openingSeq?.stop();
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.hatTransition.active = false;
    this.endingChoiceOpen = false;
    this.endings.reset(this.world, this.audio);
    this.tabMenuOpen = false;
    this.dialogueOpen = false;
    this.dialogueQueue = [];
    this.mapOpen = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    this._setSceneFade(0.0);

    this.phase = 'playing';
    this.mode = w.mode === 'night' ? 'night' : 'day';
    this.world.setTimeOfDay(this.mode);
    this.world.setStoryNightState(this.currentNight, {
      ryanNoteAvailable: this.mode === 'night' && this.currentNight === 1 && !this.doors.frontLocked,
    });
    this.winXS?.setShiftContext(this.mode, false);
    this.charMgr.resetForMode(this.mode, {
      nightNumber: this.currentNight,
      enragedLastNight: this.enragedLastNight,
    });
    if (this.mode === 'night') {
      this.audio.stopAllMusic();
      this.charMgr.removeAllChristmasHats();
    } else {
      this.audio.playSoundtrack('office', 2.0);
    }

    if (this.mpNetNpcs) {
      this.charMgr.applyNetworkState(this.mpNetNpcs, this.mpNetWorkers, this.mpNetBudgee, 0.05, this.elapsed, this.mode, this.currentNight);
    }

    $('menu').classList.add('hidden');
    $('mpModal').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('dialogueBox').classList.add('hidden');
    $('openingHud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('hud').classList.remove('hidden');

    $('topLeftBox').classList.toggle('day-theme', this.mode === 'day');
    $('hudShiftLabel').textContent = this.mode === 'day'
      ? `CO-OP EVENING · NIGHT ${this.currentNight}`
      : `CO-OP NIGHT ${this.currentNight}`;
    $('dayStatsBox').classList.toggle('hidden', this.mode !== 'day');
    $('nightStatsBox').classList.toggle('hidden', this.mode !== 'night');
    $('spectatorHud').classList.toggle('hidden', !this.spectating);

    this._syncHandoverUIAndWorld();
    this._requestLockSafe();
  }

  _applyMultiplayerReconcile(snap) {
    if (!snap?.world || !this.mp.active) return;
    const w = snap.world;
    if (w.doors) this._applyMultiplayerTick(w);
    if (w.handoverTask) {
      this.handover = { ...this.handover, ...w.handoverTask };
      this._syncHandoverUIAndWorld();
    }
    if (snap.progression) {
      const revision = JSON.stringify(snap.progression);
      if (revision !== this.lastProgression) this._applyServerProgression(snap.progression);
    }
  }

  _applyMultiplayerTick(tick) {
    if (!tick || !this.mp.active) return;
    if (this.teamTasks?.length !== tick.teamTasks?.length ||
        tick.teamTasks?.some((id, i) => id !== this.teamTasks[i])) {
      this.teamTasks = tick.teamTasks;
    }
    if (tick.power != null && tick.mode === 'night' && this.phase === 'playing') {
      this.office ??= new Office(this.currentNight);
      this.office.power = tick.power;
      this.office.load = tick.load;
      this.office.billing.fuseFault = tick.fuseFault;
      displayPower(this.office, this.winXS.isOpen);
      if (tick.power === 0) startBlackout(this);
    }
    if (typeof tick.dayMinutes === 'number') this.dayMinutes = tick.dayMinutes;
    if (typeof tick.nightSeconds === 'number') this.nightSeconds = tick.nightSeconds;
    if (typeof tick.temperature === 'number') this.temperature = tick.temperature;
    if (typeof tick.coolerOn === 'boolean') this.coolerOn = tick.coolerOn;
    if (typeof tick.officeLightOn === 'boolean') this.officeLightOn = tick.officeLightOn;
    if (tick.doors) {
      const prevLocked = this.doors.frontLocked;
      this.doors = { ...this.doors, ...tick.doors };
      if (!prevLocked && this.doors.frontLocked && this.mode === 'night' && this.currentNight === 1) {
        this.world.setStoryNightState(this.currentNight, { ryanNoteAvailable: false });
      }
    }
    if (tick.systems) this._applyServerSystems(tick.systems);
    if (tick.npcs) this.mpNetNpcs = tick.npcs;
    if (tick.workers) this.mpNetWorkers = tick.workers;
    if (tick.budgee) this.mpNetBudgee = tick.budgee;
    if (tick.endingState && this.phase === 'ending') {
      this._applyMultiplayerEndingState(tick.endingState, null);
    }
  }

  _enterMultiplayerOpening(driveState) {
    this.audio.stopAllMusic();
    this.phase = 'opening_drive';
    this.tabMenuOpen = false;
    this.spectating = false;
    this.officeIntro = { active: false, elapsed: 0, lastIdx: -1 };
    this.hatTransition.active = false;
    this.keys = {};
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();

    $('menu').classList.add('hidden');
    $('mpModal').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('openingHud').classList.remove('hidden');

    const { seatIndex, occupiedSeats } = this.mp.getSeatInfo();
    this.openingSeq.setMultiplayerSeat(seatIndex, occupiedSeats);
    this.openingSeq.start();
    this.mpPendingDrive = driveState || null;
    this._setSceneFade(1.0);
    this.audio.playSoundtrack('drive', 2.0);
    this._requestLockSafe();
  }

  _enterMultiplayerEnding(es, driveState) {
    if (!es) return;
    this.audio.stopAllMusic();
    this.endingChoiceOpen = false;
    this.spectating = false;
    this.phase = 'ending';
    this.mode = 'night';
    this.keys = {};
    this.insideVent = false;
    this.mpEndingState = { ...es };

    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('nightStatsBox').classList.add('hidden');
    $('dayStatsBox').classList.add('hidden');
    $('spectatorHud').classList.add('hidden');
    $('hudShiftLabel').textContent = 'CO-OP NIGHT 5 · 6 AM';
    $('hudClock').textContent = '6 AM';
    $('endingObjectiveHud').classList.remove('hidden');

    this.world.setTimeOfDay('night');
    for (const a of this.charMgr.agents) { a.mesh.visible = false; a.state = 'absent'; }
    if (this.charMgr.vincent?.mesh) this.charMgr.vincent.mesh.visible = false;
    this.charMgr.enragedBudgee?.reset?.('night');

    this.endings.active = true;
    this.endings.endingType = es.endingType;
    this.endings.stage = es.stage;
    this.endings.hasFuel = Boolean(es.hasFuel);
    this.endings.hasLighter = Boolean(es.hasLighter);
    this.endings.world = this.world;
    this.endings.charMgr = this.charMgr;
    this.endings.openingSeq = this.openingSeq;
    this.endings.audio = this.audio;
    this.endings.callbacks = {
      onToast: (m) => this.showToast(m),
      onEnterBridgeDrive: () => {
        $('hud').classList.add('hidden');
        $('prompt').classList.add('hidden');
      },
      onComplete: () => {},
    };

    this._applyMultiplayerEndingState(es, driveState);
    this._requestLockSafe();
  }

  _applyMultiplayerEndingState(es, driveState) {
    if (!es) return;
    const prevStage = this.mpEndingState?.stage;
    this.mpEndingState = { ...es };
    this.endings.active = true;
    this.endings.endingType = es.endingType;
    this.endings.stage = es.stage;
    this.endings.hasFuel = Boolean(es.hasFuel);
    this.endings.hasLighter = Boolean(es.hasLighter);

    if (es.stage === 'collect' || es.stage === 'collect_escape') {
      this.world.configureEndingProps({
        active: true,
        fuelPos: es.fuelPos,
        lighterPos: es.lighterPos,
        showIgnite: false,
      });
      if (this.world.props.endingFuelMesh) this.world.props.endingFuelMesh.visible = !es.hasFuel;
      if (this.world.props.endingLighterMesh) this.world.props.endingLighterMesh.visible = !es.hasLighter;
    } else if (es.stage === 'ignite') {
      this.world.configureEndingProps({ active: true, showIgnite: true });
      if (this.world.props.endingFuelMesh) this.world.props.endingFuelMesh.visible = false;
      if (this.world.props.endingLighterMesh) this.world.props.endingLighterMesh.visible = false;
    } else if (es.stage === 'reach_car') {
      this.world.configureEndingProps({ active: false });
    } else if (es.stage === 'burn_cinematic') {
      if (prevStage !== 'burn_cinematic') {
        this.endings.cinematicT = es.cinematicT || 0;
        this.endings.shornCued = false;
        this.endings.shornStrikePlayed = false;
        this.world.configureEndingProps({ active: false });
        this.audio.playIgniteWhoosh();
      } else if (typeof es.cinematicT === 'number' && Math.abs(this.endings.cinematicT - es.cinematicT) > 0.6) {
        this.endings.cinematicT = es.cinematicT;
      }
    } else if (es.stage === 'bridge_drive') {
      if (prevStage !== 'bridge_drive') {
        this.world.configureEndingProps({ active: false });
        const { seatIndex, occupiedSeats } = this.mp.getSeatInfo();
        this.openingSeq.setMultiplayerSeat(seatIndex, occupiedSeats);
        this.openingSeq.startReturnDrive();
        $('hud').classList.add('hidden');
        $('prompt').classList.add('hidden');
      }
      if (driveState) this.mpPendingDrive = driveState;
    }
  }

  _triggerMultiplayerJumpscare(enemyId, enemyName, reason, spectateAfter) {
    if (this.phase === 'jumpscare' || this.phase === 'gameover') return;
    const dummyAgent = this.charMgr.agents.find(a => a.id === enemyId) || {
      id: enemyId || 'shorn',
      name: enemyName || 'SHORN',
      def: { nightRole: 'Night Stalker', jumpscare: { pitchHz: 155 } },
    };
    this.jumpscare.mpSpectateAfter = Boolean(spectateAfter);
    this._triggerJumpscare(dummyAgent, reason || 'Caught during co-op shift.');
  }

  _enterSpectatorMode() {
    this.phase = 'playing';
    this.spectating = true;
    this.spectateCCTV = false;
    this.jumpscare.active = false;
    this.jumpscare.mpSpectateAfter = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    if (this.fpDocRig) this.fpDocRig.visible = false;

    const targets = this.mp.getSpectateTargets();
    this.spectateTargetId = targets[0]?.playerId || null;

    $('jumpscareOverlay').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('prompt').classList.add('hidden');
    $('crosshair').classList.remove('active');
    $('spectatorHud').classList.remove('hidden');
    this._updateSpectatorHUDLabel();
  }

  _cycleSpectatorTarget(dir = 1) {
    const targets = this.mp.getSpectateTargets();
    if (targets.length === 0) {
      this.spectateTargetId = null;
      this._updateSpectatorHUDLabel();
      return;
    }
    this.spectateCCTV = false;
    const idx = Math.max(0, targets.findIndex(t => t.playerId === this.spectateTargetId));
    const next = targets[(idx + dir + targets.length) % targets.length];
    this.spectateTargetId = next.playerId;
    this._updateSpectatorHUDLabel();
  }

  _updateSpectatorCamera(dt) {
    const targets = this.mp.getSpectateTargets();
    if (targets.length === 0) {
      this.spectateCCTV = true;
      this._updateSpectatorHUDLabel();
      return;
    }
    if (!this.spectateTargetId || !targets.some(t => t.playerId === this.spectateTargetId)) {
      this.spectateTargetId = targets[0].playerId;
      this._updateSpectatorHUDLabel();
    }
    const pos = this.mp.getRemoteAvatarPos(this.spectateTargetId);
    if (!pos) return;
    const eyeY = pos.floorY + (pos.insideVent ? GAME_CONFIG.VENT_EYE_HEIGHT : GAME_CONFIG.EYE_HEIGHT);
    const k = Math.min(1, dt * 12.0);
    this.playerPos.x += (pos.x - this.playerPos.x) * k;
    this.playerPos.y += (eyeY - this.playerPos.y) * k;
    this.playerPos.z += (pos.z - this.playerPos.z) * k;
    this.playerFloorY = pos.floorY;
    this.playerFloor = pos.floorY >= 2.2 ? 2 : 1;
    this.playerCam.position.copy(this.playerPos);
    this.playerCam.rotation.set(this.pitch, pos.yaw, 0);
    this.flashlight.intensity = 0;
    $('prompt')?.classList.add('hidden');
    $('crosshair')?.classList.remove('active');
  }

  _updateSpectatorHUDLabel() {
    const el = $('spectatorTargetName');
    if (!el) return;
    if (this.spectateCCTV) {
      const feed = this.cameraSys.getActive();
      el.textContent = `CCTV ${feed?.def?.code || '1F-01'} (${feed?.def?.name || 'MAIN HALL'})`;
      return;
    }
    const targets = this.mp.getSpectateTargets();
    const cur = targets.find(t => t.playerId === this.spectateTargetId) || targets[0];
    if (cur) {
      this.spectateTargetId = cur.playerId;
      el.textContent = `${cur.displayName.toUpperCase()} (${cur.room || 'FACILITY'})`;
    } else {
      el.textContent = 'SECURITY CAMERA FEED';
    }
  }

  _syncMultiplayerGameOverButtons() {
    if (!this.mp?.active) {
      $('restartBtn').classList.remove('hidden');
      $('tryDayBtn').classList.remove('hidden');
      $('menuReturnBtn').textContent = 'MAIN MENU';
      return;
    }
    const host = this.mp.isHost();
    $('restartBtn').classList.toggle('hidden', !host);
    $('tryDayBtn').classList.toggle('hidden', !host);
    $('devNightEndBtn').classList.add('hidden');
    $('menuReturnBtn').textContent = 'LEAVE MULTIPLAYER';
    if (!host) {
      $('endTip').textContent = 'WAITING FOR LOBBY HOST TO START NEXT SHIFT (OR LEAVE MULTIPLAYER).';
    }
  }

  // === MULTIPLAYER LOBBY & WAITING ROOM UI ===
  _openMpModal(showWaiting = false) {
    this.audio.init();
    this.mpModalOpen = true;
    this._exitLockSafe();
    this._setMpError('');

    const nameIn = $('mpNameInput');
    if (nameIn && !nameIn.value) nameIn.value = this.mp.displayName || 'Guard';
    const srvIn = $('mpServerUrlInput');
    if (srvIn) srvIn.value = this.mp.serverUrl || '';

    const recon = this.mp.getSavedReconnectInfo();
    const reconRow = $('mpReconnectRow');
    if (reconRow) {
      reconRow.classList.toggle('hidden', !recon || showWaiting);
      if (recon) $('mpReconnectLabel').textContent = `RESERVED SPOT · ${recon.lobbyCode}`;
    }

    $('mpEntryView').classList.toggle('hidden', showWaiting);
    $('mpWaitingView').classList.toggle('hidden', !showWaiting);
    $('mpModal').classList.remove('hidden');
    if (showWaiting && this.mp.lobbyState) {
      this._renderMpWaitingRoom(this.mp.lobbyState);
    }
  }

  _closeMpModal() {
    this.mpModalOpen = false;
    $('mpModal')?.classList.add('hidden');
  }

  _setMpError(msg) {
    const el = $('mpErrorMsg');
    if (el) el.textContent = msg || '';
  }

  _renderMpWaitingRoom(lobby) {
    if (!lobby) return;
    $('mpLobbyCodeText').textContent = lobby.lobbyCode || '------';
    const lockTxt = lobby.locked ? 'LOCKED' : 'OPEN';
    $('mpLobbyMeta').textContent = `${lobby.players.length} / ${lobby.maxPlayers} · ${lockTxt}`;

    const isHost = lobby.hostId === this.mp.localPlayerId;
    $('mpHostControls').classList.toggle('hidden', !isHost);
    const maxSel = $('mpLobbyMaxSelect');
    if (maxSel && isHost) maxSel.value = String(lobby.maxPlayers || 4);

    const slotColors = ['#4e78a8', '#588c66', '#a87e4c', '#7c639c'];
    const listEl = $('mpPlayerList');
    if (listEl) {
      listEl.innerHTML = lobby.players.map((p) => {
        const swatch = slotColors[(p.slot || 0) % slotColors.length];
        const isMe = p.playerId === this.mp.localPlayerId;
        const kickHtml = (isHost && !isMe)
          ? `<button type="button" class="dev-mini-btn danger" data-mp-kick="${p.playerId}">KICK</button>`
          : '';
        const hostBadge = p.isHost ? '<span class="mp-badge host">HOST</span>' : '';
        const statusBadge = !p.connected
          ? '<span class="mp-badge offline">RECONNECTING</span>'
          : (p.ready ? '<span class="mp-badge ready">READY</span>' : '<span class="mp-badge wait">NOT READY</span>');
        return (
          `<div class="mp-player-row">` +
            `<div class="mp-player-left">` +
              `<span class="mp-slot-swatch" style="background:${swatch}"></span>` +
              `<strong>${p.displayName}${isMe ? ' (YOU)' : ''}</strong>` +
              hostBadge +
            `</div>` +
            `<div style="display:flex;align-items:center;gap:6px">${statusBadge}${kickHtml}</div>` +
          `</div>`
        );
      }).join('');

      listEl.querySelectorAll('[data-mp-kick]').forEach((btn) => {
        btn.onclick = async () => {
          await this.mp.kickPlayer(btn.dataset.mpKick);
        };
      });
    }

    const me = lobby.players.find(p => p.playerId === this.mp.localPlayerId);
    const readyBtn = $('mpReadyBtn');
    if (readyBtn && me) {
      readyBtn.textContent = me.ready ? 'UNREADY' : 'MARK READY';
      readyBtn.classList.toggle('primary', !me.ready);
    }

    const allReady = lobby.players.every(p => p.isHost || p.ready);
    const startBtn = $('mpStartGameBtn');
    if (startBtn) {
      startBtn.disabled = !isHost || !allReady;
    }
    const ws = $('mpWaitingStatus');
    if (ws) {
      ws.textContent = isHost
        ? (allReady ? 'ALL PLAYERS READY — CLICK START GAME TO BEGIN THE 90-SECOND OPENING DRIVE.' : 'WAITING FOR ALL INVITED PLAYERS TO MARK READY...')
        : 'WAITING FOR LOBBY HOST TO START THE SHIFT...';
    }
  }

  // =========================================================================
  // DEDICATED TAB MENU (Controls, Return to Main Menu w/ Confirm, Close Game)
  // =========================================================================
  _openTabMenu() {
    if (this.phase !== 'playing' && this.phase !== 'opening_drive') return;
    if (this.tabMenuOpen) return;
    this._wasPointerLockedBeforeTab = document.pointerLockElement === $('gameCanvas');
    this.tabMenuOpen = true;
    this.keys = {};
    this._exitLockSafe();
    this.audio.playSwitchClick(1.02);

    const shiftLbl = this.mp?.active
      ? `CO-OP LOBBY ${this.mp.lobbyCode} // NIGHT ${this.currentNight} (LIVE SERVER)`
      : (this.phase === 'opening_drive'
          ? `NIGHT ${this.currentNight} // OPENING DRIVE`
          : (this.devTestActive
              ? 'DEVELOPER TEST LAB // SESSION ONLY'
              : (this.mode === 'day'
                  ? `EVENING SHIFT (NIGHT ${this.currentNight}) // PROGRESS SAVED`
                  : `NIGHT ${this.currentNight} (${this._formatNightClock(this.nightSeconds)}) // PROGRESS SAVED`)));
    $('tabSaveInfo').textContent = shiftLbl;
    const retBtn = $('tabReturnMenuBtn');
    if (retBtn) retBtn.textContent = this.mp?.active ? 'LEAVE MULTIPLAYER' : 'RETURN TO MAIN MENU';

    this._setTabView('main');
    $('tabMenuModal').classList.remove('hidden');
  }

  _closeTabMenu() {
    if (!this.tabMenuOpen) return;
    this.tabMenuOpen = false;
    $('tabMenuModal').classList.add('hidden');
    this.audio.playSwitchClick(0.86);
    if (this._wasPointerLockedBeforeTab && !this._isAnyModalOpen() && !this.dialogueOpen) {
      this._requestLockSafe();
    }
  }

  _setTabView(view) {
    this.tabMenuSubView = view;
    $('tabEvidenceView').classList.toggle('hidden', view !== 'evidence');
    if (view === 'evidence') showEvidence(this);
    $('tabMainView').classList.toggle('hidden', view !== 'main');
    $('tabControlsView').classList.toggle('hidden', view !== 'controls');
    $('tabConfirmView').classList.toggle('hidden', view !== 'confirm');
    $('tabCloseView').classList.toggle('hidden', view !== 'close');

    const titles = {
      main: 'SYSTEM MENU',
      controls: 'CONTROLS',
      confirm: 'RETURN TO MAIN MENU',
      close: 'CLOSE GAME',
    };
    $('tabMenuTitle').textContent = view === 'evidence' ? 'EVIDENCE LOG' : titles[view] || 'SYSTEM MENU';
    if (view === 'controls') this._renderTabControls();
  }

  _renderTabControls() {
    const list = $('tabControlsList');
    if (!list) return;
    const cats = this.devTestActive
      ? [...CONTROL_CATEGORIES, DEV_CONTROL_CATEGORY]
      : CONTROL_CATEGORIES;

    list.innerHTML = cats.map((cat) => (
      `<div class="tab-ctrl-cat">` +
      `<div class="tab-ctrl-cat-hdr">${cat.title}</div>` +
      cat.items.map((it) => (
        `<div class="tab-ctrl-row">` +
        `<span>${it.action}</span>` +
        `<span class="tab-ctrl-key">${it.keys}</span>` +
        `</div>`
      )).join('') +
      `</div>`
    )).join('');
  }

  _attemptCloseGame() {
    this._saveProgress();
    try { window.close(); } catch { /* expected in browser tabs */ }
    // Browser tabs opened normally cannot close programmatically; show clear fallback immediately
    this._setTabView('close');
  }

  // =========================================================================
  // GAMEPLAY ACTIONS & DOM EVENTS
  // =========================================================================
  _bindActions() {
    this.bus.on('TOGGLE_DOOR', ({ side }) => {
      if (this.phase !== 'playing' || (this.mode === 'night' && this.office?.power === 0)) return;
      if (side === 'north') {
        this.doors.northClosed = !this.doors.northClosed;
        this.audio.playDoorSlam(this.doors.northClosed, -0.3);
        this.showToast(`NORTH SECURITY DOOR ${this.doors.northClosed ? 'SEALED' : 'OPEN'}`);
      } else if (side === 'east') {
        this.doors.eastClosed = !this.doors.eastClosed;
        this.audio.playDoorSlam(this.doors.eastClosed, 0.7);
        this.showToast(`EAST SECURITY DOOR ${this.doors.eastClosed ? 'SEALED' : 'OPEN'}`);
      }
      if (this.devTestActive) this._syncDevDebugPanelButtons();
    });

    this.bus.on('TOGGLE_DOOR_LIGHT', ({ side }) => {
      if (this.phase !== 'playing' || (this.mode === 'night' && this.office?.power === 0)) return;
      this.audio.playSwitchClick(1.15);
      if (side === 'north') {
        this.doors.northLight = !this.doors.northLight;
        if (this.doors.northLight) this.doors.eastLight = false;
      } else {
        this.doors.eastLight = !this.doors.eastLight;
        if (this.doors.eastLight) this.doors.northLight = false;
      }
      if (this.doors[side + 'Light'] && !this.mp.active) this.charMgr.repelAtEntrance(side);
    });

    this.bus.on('TOGGLE_COOLER', () => {
      if (this.phase !== 'playing' || (this.mode === 'night' && this.office?.power === 0)) return;
      this.audio.playSwitchClick(0.92);
      if (!this.devTestActive && this.maintenance.systems.COOLER_COIL.broken && !this.coolerOn) {
        this.coolerOn = true;
        this.showToast('HVAC COOLER COIL BROKEN — RATTLING LOUDLY! FIX IN NORTH VENT!');
        return;
      }
      this.coolerOn = !this.coolerOn;
      if (this.devTestActive) {
        this._pushDevEvent(`Cooler switched ${this.coolerOn ? 'ON (testing Davud attraction)' : 'OFF'}`, 'door');
        this._syncDevDebugPanelButtons();
      } else {
        this.showToast(this.coolerOn ? 'COOLER ACTIVE — DAVUD & BUDGEE CAN HEAR IT' : 'COOLER SHUT DOWN');
      }
    });

    this.bus.on('TOGGLE_OFFICE_LIGHT', () => {
      if (this.phase !== 'playing' || (this.mode === 'night' && this.office?.power === 0)) return;
      this.audio.playSwitchClick(1.0);
      this.officeLightOn = !this.officeLightOn;
      this.showToast(this.officeLightOn ? 'OFFICE LIGHTS ON' : 'OFFICE LIGHTS OFF');
    });

    this.bus.on('TOGGLE_VENT_HATCH', () => {
      if (this.phase !== 'playing' || (this.mode === 'night' && this.office?.power === 0)) return;
      if (this.insideVent && !this.freecamActive) {
        this.showToast('RETURN TO SECURITY OFFICE BEFORE SEALING VENT');
        return;
      }
      this.doors.ventClosed = !this.doors.ventClosed;
      this.audio.playDoorSlam(this.doors.ventClosed, -0.7);
      this.showToast(`WEST VENT HATCH ${this.doors.ventClosed ? 'SEALED' : 'OPEN'}`);
      if (this.devTestActive) this._syncDevDebugPanelButtons();
    });

    this.bus.on('TOGGLE_BATH_DOOR', () => {
      this.audio.playSwitchClick(0.86);
      this.doors.bathClosed = !this.doors.bathClosed;
      this.showToast(`2F BATHROOM DOOR ${this.doors.bathClosed ? 'CLOSED' : 'OPENED'}`);
    });
  }

  _bindDOMEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth, h = Math.max(1, window.innerHeight);
      this.playerCam.aspect = w / h;
      this.playerCam.updateProjectionMatrix();
      this.menuCam.aspect = w / h;
      this.menuCam.updateProjectionMatrix();
      this.openingSeq?.resize(w, h);
      this.cameraSys.resize(w, h);
      this.pipeline.resize(w, h);
    });

    // Main Menu interactive buttons + hover highlight + ambient audio unlock on first interaction
    const wakeMenuAudio = () => {
      if (this.phase === 'menu') this.audio.init();
    };
    $('menu')?.addEventListener('pointerdown', wakeMenuAudio, { passive: true });

    const menuHoverBind = (btn, idx) => {
      btn?.addEventListener('mouseenter', () => {
        if (this.menuSelection !== idx) {
          this.menuSelection = idx;
          this._syncMainMenuSelection();
          if (this.audio.initialized) this.audio.playSwitchClick(1.22);
        }
      });
    };
    menuHoverBind($('menuNewGameBtn'), 0);
    menuHoverBind($('menuContinueBtn'), 1);
    menuHoverBind($('menuMultiplayerBtn'), 2);
    menuHoverBind($('menuDevNightBtn'), 3);

    $('menuNewGameBtn').onclick = () => this.startNewGame();
    $('menuContinueBtn').onclick = () => this.continueSavedGame();
    $('menuMultiplayerBtn').onclick = () => this._openMpModal(this.mp.active && Boolean(this.mp.lobbyState));
    $('menuDevNightBtn').onclick = () => this.startDevNightShift();

    const fpsButtons = [$('menuFpsBtn'), $('tabFpsBtn')].filter(Boolean);
    const updateFpsButtons = () => {
      for (const button of fpsButtons) {
        button.textContent = `FRAME LIMIT: ${this.frameLimit} FPS`;
      }
    };
    for (const button of fpsButtons) {
      button.onclick = () => {
        this.frameLimit = this.frameLimit === 30 ? 60 : 30;
        this.nextFrameAt = null;
        try { localStorage.setItem('shornjays_frame_limit', String(this.frameLimit)); } catch { /* Storage may be disabled. */ }
        updateFpsButtons();
      };
    }
    updateFpsButtons();

    // Private Multiplayer Lobby & Waiting Room buttons
    $('mpCloseBtn').onclick = () => {
      if (this.mp.active && this.phase === 'menu') {
        this.mp.leaveLobby();
      }
      this._closeMpModal();
    };
    $('mpSaveServerBtn').onclick = () => {
      const val = $('mpServerUrlInput').value.trim();
      if (!this.mp.setServerUrl(val)) {
        this._setMpError('Enter a valid http:// or https:// server URL (or leave blank for same-origin).');
      } else {
        this._setMpError('Server endpoint saved.');
      }
    };
    $('mpCreateBtn').onclick = async () => {
      const name = $('mpNameInput').value.trim() || 'Guard';
      const maxP = parseInt($('mpMaxPlayersSelect').value, 10) || 4;
      const srvVal = $('mpServerUrlInput').value.trim();
      if (srvVal) this.mp.setServerUrl(srvVal);
      this._setMpError('Connecting to server...');
      $('mpCreateBtn').disabled = true;
      try {
        const res = await this.mp.createLobby(name, maxP);
        if (res?.ok) {
          this._setMpError('');
          this._openMpModal(true);
        } else {
          this._setMpError(res?.error || 'Could not create lobby.');
        }
      } catch (err) {
        this._setMpError(err?.message || 'Unable to connect to multiplayer server.');
      } finally {
        $('mpCreateBtn').disabled = false;
      }
    };
    $('mpJoinBtn').onclick = async () => {
      const name = $('mpNameInput').value.trim() || 'Guard';
      const code = $('mpCodeInput').value.trim().toUpperCase();
      const srvVal = $('mpServerUrlInput').value.trim();
      if (srvVal) this.mp.setServerUrl(srvVal);
      if (!code || code.length < 4) {
        this._setMpError('Enter a valid 6-character invite code.');
        return;
      }
      this._setMpError('Joining private lobby...');
      $('mpJoinBtn').disabled = true;
      try {
        const res = await this.mp.joinLobby(code, name);
        if (res?.ok) {
          this._setMpError('');
          if (res.lobby?.status === 'waiting') {
            this._openMpModal(true);
          } else {
            this._closeMpModal();
          }
        } else {
          this._setMpError(res?.error || 'Could not join lobby.');
        }
      } catch (err) {
        this._setMpError(err?.message || 'Unable to connect to multiplayer server.');
      } finally {
        $('mpJoinBtn').disabled = false;
      }
    };
    $('mpReconnectBtn').onclick = async () => {
      const info = this.mp.getSavedReconnectInfo();
      if (!info) return;
      const name = $('mpNameInput').value.trim() || this.mp.displayName || 'Guard';
      this._setMpError('Rejoining your game...');
      $('mpCloseBtn').disabled = true;
      for (const id of ['mpReconnectBtn','mpJoinBtn','mpCreateBtn']) $(id).disabled = true;
      try {
        const res = await this.mp.joinLobby(info.lobbyCode, name, info.token);
        if (res?.ok) {
          this._setMpError('');
          if (res.lobby?.status === 'waiting') this._openMpModal(true);
          else this._closeMpModal();
        } else {
          this._setMpError(res?.error || 'Session expired or closed.');
          if (res?.expired) $('mpReconnectRow')?.classList.add('hidden');
        }
      } catch (err) {
        this._setMpError(err?.message || 'Could not reach server.');
      } finally {
        for (const id of ['mpCloseBtn','mpReconnectBtn','mpJoinBtn','mpCreateBtn']) $(id).disabled = false;
      }
    };
    $('mpCopyCodeBtn').onclick = async () => {
      const code = this.mp.lobbyCode;
      if (!code) return;
      try { await navigator.clipboard.writeText(code); } catch { /* ignore */ }
      $('mpCopyCodeBtn').textContent = 'COPIED!';
      setTimeout(() => { $('mpCopyCodeBtn').textContent = 'COPY CODE'; }, 1500);
    };
    $('mpReadyBtn').onclick = async () => {
      const me = this.mp.getLocalPlayerRecord();
      await this.mp.setReady(!(me?.ready));
    };
    $('mpLobbyMaxSelect').onchange = async () => {
      const maxP = parseInt($('mpLobbyMaxSelect').value, 10) || 4;
      await this.mp.setMaxPlayers(maxP);
    };
    $('mpStartGameBtn').onclick = async () => {
      const skip = Boolean($('mpSkipOpeningChk')?.checked);
      const res = await this.mp.startGame({ skipOpening: skip });
      if (!res?.ok && res?.error) {
        $('mpWaitingStatus').textContent = res.error;
      }
    };
    $('mpCloseLobbyBtn').onclick = async () => {
      await this.mp.closeLobby();
      this._openMpModal(false);
    };
    $('mpLeaveLobbyBtn').onclick = () => {
      this.mp.leaveLobby();
      this._openMpModal(false);
    };

    // Game Over / Victory buttons
    $('restartBtn').onclick = () => {
      if (this.devTestActive) return this.startDevNightShift();
      if (this.mp.active) {
        if (this.mp.isHost()) this.mp.sendStartNightShift();
      } else {
        this.startNightShift();
      }
    };
    $('tryDayBtn').onclick = () => {
      if (this.devTestActive || this.preview) return this._returnToMenu();
      if (this.mp.active) {
        if (this.mp.isHost()) this.mp.sendStartEveningShift();
      } else {
        this.startDayShift({ fromOpening: false });
      }
    };
    $('devNightEndBtn').onclick = () => this.startDevNightShift();
    $('menuReturnBtn').onclick = () => this._returnToMenu();

    // TAB System Menu buttons
    $('tabResumeBtn').onclick = () => this._closeTabMenu();
    $('tabEvidenceBtn').onclick = () => this._setTabView('evidence');
    $('evidenceBack').onclick = () => this._setTabView('main');
    $('tabControlsBtn').onclick = () => this._setTabView('controls');
    $('tabControlsBackBtn').onclick = () => this._setTabView('main');
    $('tabReturnMenuBtn').onclick = () => this._setTabView('confirm');
    $('tabCancelReturnBtn').onclick = () => this._setTabView('main');
    $('tabConfirmReturnBtn').onclick = () => {
      if (!this.mp.active) this._saveProgress();
      this.tabMenuOpen = false;
      $('tabMenuModal').classList.add('hidden');
      this._returnToMenu();
    };
    $('tabCloseGameBtn').onclick = () => this._attemptCloseGame();
    $('tabCloseBackBtn').onclick = () => this._setTabView('main');

    $('closeRepairBtn').onclick = () => {
      const abortId = this.maintenance.activeMinigame?.systemId;
      this.maintenance.closeMinigame();
      if (this.mp.active && abortId) this.mp.sendRepairRequest('abort', abortId);
      this._requestLockSafe();
    };

    // 2-Floor CCTV map buttons inside Windows XS
    $('cctvFloor1Btn').onclick = () => this._setCCTVFloor(1);
    $('cctvFloor2Btn').onclick = () => this._setCCTVFloor(2);

    // 2-Floor Overhead Map modal buttons
    $('mapFloor1Btn').onclick = () => this._setOverheadMapFloor(1);
    $('mapFloor2Btn').onclick = () => this._setOverheadMapFloor(2);
    $('closeMapBtn').onclick = () => this._closeOverheadMap(true);
    $('mapSwitchModeBtn').onclick = () => {
      this._closeOverheadMap(false);
      if (this.mp.active) {
        if (this.mode === 'day') this.mp.sendStartNightShift();
        else this.mp.sendStartEveningShift();
        return;
      }
      if (this.mode === 'day') this.startNightShiftWithHatTransition();
      else this.startDayShift({ fromOpening: false });
    };
    $('mapDevNightBtn').onclick = () => {
      this._closeOverheadMap(false);
      this.startDevNightShift();
    };

    // Security Room Vault Keypad (Code 2568)
    document.querySelectorAll('.vault-key[data-digit]').forEach((btn) => {
      btn.onclick = () => this._vaultInputDigit(btn.dataset.digit);
    });
    $('vaultClearBtn').onclick = () => this._vaultClear();
    $('vaultEnterBtn').onclick = () => this._vaultSubmit();
    $('closeVaultBtn').onclick = () => this._closeVaultModal(true);
    $('vaultLaunchDevBtn').onclick = () => {
      this._closeVaultModal(false);
      this.startDevNightShift();
    };

    // Developer Debugging Tools Panel Buttons
    $('devPreviewTools').onclick = () => this._toggleDevDebugPanel();
    $('devNightFive').onclick = () => this._previewFive(false);
    $('devFinale').onclick = () => this._previewFive(true);
    $('devClosePanelBtn').onclick = () => this._toggleDevDebugPanel(false);
    $('devFreezeBtn').onclick = () => this._toggleDevFreeze();
    $('devResetAiBtn').onclick = () => {
      if (!this.devTestActive) return;
      this.charMgr.resetDevPositions();
      this._pushDevEvent('All AI placeholders reset to starting nodes', 'door');
      this._refreshDevAiTable();
    };
    $('devFreecamBtn').onclick = () => this._toggleFreecam();
    $('devVisBtn').onclick = () => {
      if (!this.devTestActive) return;
      this.charMgr.setAIVisible(!this.charMgr.aiVisible);
      this._syncDevDebugPanelButtons();
    };
    $('devPathsBtn').onclick = () => {
      if (!this.devTestActive) return;
      this.charMgr.setShowPaths(!this.charMgr.showPaths);
      this._syncDevDebugPanelButtons();
    };
    $('devRangesBtn').onclick = () => {
      if (!this.devTestActive) return;
      this.charMgr.setShowRanges(!this.charMgr.showRanges);
      this._syncDevDebugPanelButtons();
    };
    $('devSpeedDownBtn').onclick = () => this._adjustFreecamSpeed(-1.5);
    $('devSpeedUpBtn').onclick = () => this._adjustFreecamSpeed(+1.5);

    $('devTp1Office').onclick = () => this._devTeleport(-11.8, 0.0, 0.35, Math.PI, '1F Security Office');
    $('devTp1Main').onclick   = () => this._devTeleport(0.0,   0.0, -5.8, Math.PI, '1F Main Hall');
    $('devTp2Hall').onclick   = () => this._devTeleport(0.0,   4.0, -0.5, 0,       '2F Hallway');
    $('devTp2Bailey').onclick = () => this._devTeleport(-10.5, 4.0, -5.5, 0,       "2F Bailey's Suite");

    $('devTestNDoor').onclick  = () => { if (this.devTestActive) this.bus.dispatch('TOGGLE_DOOR', { side: 'north' }); };
    $('devTestEDoor').onclick  = () => { if (this.devTestActive) this.bus.dispatch('TOGGLE_DOOR', { side: 'east' }); };
    $('devTestVent').onclick   = () => { if (this.devTestActive) this.bus.dispatch('TOGGLE_VENT_HATCH'); };
    $('devTestCooler').onclick = () => { if (this.devTestActive) this.bus.dispatch('TOGGLE_COOLER'); };
    $('devBlackout').onclick = () => {
      if (!this.devUnlocked || (!this.devTestActive && !this.preview) ||
          this.mp.active || this.phase !== 'playing' || !this.devDebugPanelOpen) return;
      if (this.mode !== 'night') return this.showToast('START A NIGHT SHIFT TO TEST POWER FAILURE');
      this.office.power = 0;
      startBlackout(this, true);
    };
    $('devTestEnragedBtn').onclick = () => { if (this.devTestActive) this.charMgr.triggerEnragedDavudNow(); };
    $('devOpenWinXsBtn').onclick = () => {
      if (!this.devTestActive) return;
      this._toggleDevDebugPanel(false);
      this._openSecurityComputer('cameras');
    };

    $('dialogueBox').onclick = () => this._closeDialogue();

    // Night 5 Ending Choice & Final Ending Title Screen Buttons
    $('chooseBadEndingBtn').onclick = () => {
      if (this.mp.active) {
        this.mp.sendEndingVote('shorn_escapes');
        this.showToast('VOTED: BURN DOWN SHORNJAYS');
      } else {
        this._startNight5Ending('shorn_escapes');
      }
    };
    $('chooseGoodEndingBtn').onclick = () => {
      if (!this.ryanThomasNoteFound) return; // Hard gate: NEVER allow Bridge ending without Ryan's note!
      if (this.mp.active) {
        this.mp.sendEndingVote('the_bridge');
        this.showToast('VOTED: FOLLOW RYAN — THE BRIDGE');
      } else {
        this._startNight5Ending('the_bridge');
      }
    };
    $('endingMenuBtn').onclick = () => this._returnToMenu();

    $('gameCanvas').addEventListener('click', () => {
      if ((this.phase === 'playing' || this.phase === 'opening_drive' || this.phase === 'ending') && !this._isAnyModalOpen()) {
        this.audio.init();
        this._requestLockSafe();
      }
    });

    window.addEventListener('wheel', (e) => {
      if (this.phase === 'playing' && this.devTestActive && this.freecamActive && !this._isAnyModalOpen()) {
        const delta = e.deltaY < 0 ? 1.0 : -1.0;
        this._adjustFreecamSpeed(delta);
      }
    }, { passive: true });

    this._dragLook = false;
    $('gameCanvas').addEventListener('mousedown', () => {
      if ((this.phase === 'playing' || this.phase === 'opening_drive' || this.phase === 'ending') && !this._isAnyModalOpen()) {
        this._dragLook = true;
        this.audio.init();
      }
    });
    window.addEventListener('mouseup', () => { this._dragLook = false; });

    document.addEventListener('mousemove', (e) => {
      if (this.tabMenuOpen || this._isAnyModalOpen()) return;
      if (this.phase === 'opening_drive' || (this.phase === 'ending' && this.endings.isUsingOpeningRenderer())) {
        const locked = document.pointerLockElement === $('gameCanvas');
        if (!locked && !this._dragLook) return;
        const sens = locked ? 0.0020 : 0.0032;
        this.openingSeq?.applyLookDelta(e.movementX * sens, e.movementY * sens);
        return;
      }
      if (this.phase !== 'playing' && this.phase !== 'ending') return;
      const locked = document.pointerLockElement === $('gameCanvas');
      if (!locked && !this._dragLook) return;
      const sens = locked ? 0.0022 : 0.0036;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      const pitchLim = (this.devTestActive && this.freecamActive) ? 1.48 : 1.18;
      this.pitch = Math.max(-pitchLim, Math.min(pitchLim, this.pitch));
    });

    document.addEventListener('keydown', (e) => {
      if (this.phase === 'blackout') return;
      if (e.repeat && e.code === 'KeyE') return;
      this.keys[e.code] = true;

      // === MAIN MENU KEYBOARD NAVIGATION ===
      if (this.phase === 'menu') {
        if (this.mpModalOpen) {
          if (e.code === 'Escape' && !this.mp.active) this._closeMpModal();
          return;
        }
        this.audio.init();
        const btns = this._getVisibleMenuButtons();
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          this.menuSelection = (this.menuSelection - 1 + btns.length) % btns.length;
          this._syncMainMenuSelection();
          this.audio.playSwitchClick(1.22);
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          this.menuSelection = (this.menuSelection + 1) % btns.length;
          this._syncMainMenuSelection();
          this.audio.playSwitchClick(1.22);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          btns[this.menuSelection]?.click();
        } else if (e.code === 'KeyK') {
          this.audio.setMuted(!this.audio.muted);
        }
        return;
      }

      // === DEDICATED TAB SYSTEM MENU (Works in Opening Drive & Active Shifts!) ===
      if (e.code === 'Tab' && (this.phase === 'playing' || this.phase === 'opening_drive')) {
        e.preventDefault();
        if (this.tabMenuOpen) this._closeTabMenu();
        else this._openTabMenu();
        return;
      }

      if (this.tabMenuOpen) {
        if (e.code === 'Escape') {
          if (this.tabMenuSubView !== 'main') this._setTabView('main');
          else this._closeTabMenu();
        }
        return;
      }

      if (e.code === 'KeyK' && !this.vaultOpen) {
        this.audio.setMuted(!this.audio.muted);
        this.showToast(this.audio.muted ? 'AUDIO MUTED' : 'AUDIO UNMUTED');
        return;
      }

      // === 90-SECOND OPENING DRIVE MICRO-INTERACTIONS ===
      if (this.phase === 'opening_drive') {
        if (!this.mp.active || this.mp.isHost()) {
          this.openingSeq?.handleKeyPress(e.code, this.audio);
        }
        return;
      }

      // === NIGHT 5 ENDING INTERACTIONS (Collect, Ignite Facility, Enter Car, Ignite Bridge!) ===
      if (this.phase === 'ending') {
        if (this.endingChoiceOpen) return;
        if (this.endings.isUsingOpeningRenderer()) {
          if (e.code === 'KeyE' && (!this.mp.active || this.mp.isHost())) {
            this.openingSeq.chase?.press();
            return;
          }
          if (!this.mp.active || this.mp.isHost()) {
            this.openingSeq?.handleKeyPress(e.code, this.audio);
          }
          return;
        }
        if (e.code === 'KeyE' && !this.endings.isControllingPlayerPos()) {
          this._interactNearest();
        }
        return;
      }

      if (this.phase !== 'playing') return;
      if (this.officeIntro.active && !this.dialogueOpen && !this._isAnyModalOpen() &&
          (e.code === 'Space' || e.code === 'KeyX')) {
        e.preventDefault();
        if (!e.repeat) advanceIntro(this, e.code === 'KeyX');
        return;
      }

      // === MULTIPLAYER SPECTATOR CONTROLS (Eliminated players watch surviving teammates / CCTV!) ===
      if (this.mp.active && this.spectating) {
        if (e.code === 'KeyQ' || e.code === 'ArrowLeft') {
          this._cycleSpectatorTarget(-1);
        } else if (e.code === 'KeyE' || e.code === 'ArrowRight') {
          this._cycleSpectatorTarget(1);
        } else if (e.code === 'KeyC') {
          this.spectateCCTV = !this.spectateCCTV;
          this._updateSpectatorHUDLabel();
        }
        return;
      }

      // === WINDOWS XS COMPUTER INTERFACE ===
      if (this.winXS.isOpen) {
        if (e.code === 'Escape') {
          if (this.winXS.startMenuOpen) {
            this.winXS._toggleStartMenu(false);
          } else {
            this.winXS.close(false);
          }
          return;
        }
        // Camera shortcuts work inside Windows XS when Security Cameras app is open & active!
        if (this.winXS.isCameraAppActive()) {
          if (e.code === 'KeyQ') {
            this._setCCTVFloor(this.cameraSys.activeFloor === 1 ? 2 : 1);
            return;
          }
          if (e.code.startsWith('Digit')) {
            const num = parseInt(e.code.slice(5), 10);
            const camsOnFloor = this.cameraSys.getCamerasOnFloor(this.cameraSys.activeFloor);
            if (num >= 1 && num <= camsOnFloor.length) {
              this._selectCCTV(camsOnFloor[num - 1].index);
            }
          }
        }
        return;
      }

      // Active Security Room Vault Keypad Modal
      if (this.vaultOpen) {
        if (e.code === 'Escape') {
          this._closeVaultModal(true);
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          this._vaultSubmit();
        } else if (e.code === 'Backspace') {
          this.vaultInput = this.vaultInput.slice(0, -1);
          this._renderVaultDisplay();
        } else if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
          const ch = e.key;
          if (/^[0-9]$/.test(ch)) this._vaultInputDigit(ch);
        }
        return;
      }

      // Active Dialogue Box
      if (this.dialogueOpen) {
        if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space') {
          if (!e.repeat) this._closeDialogue();
        }
        return;
      }

      // Active 2-Floor Overhead Map
      if (this.mapOpen) {
        if (e.code === 'KeyM' || e.code === 'Escape') {
          this._closeOverheadMap(e.code !== 'Escape');
        } else if (e.code === 'Digit1') {
          this._setOverheadMapFloor(1);
        } else if (e.code === 'Digit2') {
          this._setOverheadMapFloor(2);
        } else if (e.code === 'KeyQ') {
          this._setOverheadMapFloor(this.mapFloor === 1 ? 2 : 1);
        }
        return;
      }

      // Active Repair Minigame
      if (this.maintenance.activeMinigame) {
        if (e.code === 'Escape') {
          const abortId = this.maintenance.activeMinigame?.systemId;
          this.maintenance.closeMinigame();
          if (this.mp.active && abortId) this.mp.sendRepairRequest('abort', abortId);
          return;
        }
        if (this.maintenance.handleKeyDown(e.code)) e.preventDefault();
        return;
      }

      if (this.preview && e.code === 'KeyB') { this._toggleDevDebugPanel(); return; }

      // === DEVELOPER TESTING MODE SHORTCUTS (Strictly disabled outside Dev Test Mode!) ===
      if (this.devTestActive) {
        if (e.code === 'KeyV') { this._toggleFreecam(); return; }
        if (e.code === 'KeyB') { this._toggleDevDebugPanel(); return; }
        if (e.code === 'KeyP') { this._toggleDevFreeze(); return; }
        if (this.freecamActive && (e.code === 'Equal' || e.code === 'NumpadAdd')) {
          this._adjustFreecamSpeed(+1.5);
          return;
        }
        if (this.freecamActive && (e.code === 'Minus' || e.code === 'NumpadSubtract')) {
          this._adjustFreecamSpeed(-1.5);
          return;
        }
      }

      // First-person controls (Security Cameras are accessed ONLY via the physical Windows XS Desk PC!)
      if (e.code === 'KeyE') {
        this._interactNearest();
      } else if (e.code === 'KeyM') {
        this._openOverheadMap();
      } else if (e.code === 'KeyF' && !this.devTestActive) {
        this._triggerVentStrobe();
      } else if (e.code === 'KeyN' && this.mode === 'day') {
        if (this.mp.active) {
          this.mp.sendStartNightShift();
        } else {
          this.startNightShiftWithHatTransition();
        }
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      this.maintenance.handleKeyUp(e.code);
    });
  }

  _isAnyModalOpen() {
    return this.mpModalOpen || this.tabMenuOpen || this.endingChoiceOpen || this.winXS?.isOpen || Boolean(this.maintenance.activeMinigame) || this.mapOpen || this.vaultOpen;
  }

  _requestLockSafe() {
    try {
      const p = $('gameCanvas').requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* ignore */ }
  }

  _exitLockSafe() {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch { /* ignore */ }
  }

  // =========================================================================
  // SECURITY ROOM VAULT KEYPAD (CODE 2568 -> UNLOCKS DEVELOPER TESTING MODE)
  // =========================================================================
  _openVaultModal() {
    this.vaultOpen = true;
    this.vaultInput = '';
    this._exitLockSafe();
    $('vaultModal').classList.remove('hidden');
    const fb = $('vaultFeedback');
    if (this.devUnlocked) {
      fb.textContent = 'VAULT UNLOCKED — DEVELOPER TESTING MODE READY';
      fb.className = 'ok';
    } else {
      fb.textContent = 'ENTER 4-DIGIT ACCESS CODE';
      fb.className = '';
    }
    this._syncDevUnlockedUI();
    this._renderVaultDisplay();
  }

  _closeVaultModal(relock = false) {
    this.vaultOpen = false;
    $('vaultModal').classList.add('hidden');
    if (relock && this.phase === 'playing') this._requestLockSafe();
  }

  _renderVaultDisplay() {
    const chars = [];
    for (let i = 0; i < 4; i++) {
      chars.push(this.vaultInput[i] !== undefined ? this.vaultInput[i] : '_');
    }
    $('vaultDisplay').textContent = chars.join(' ');
  }

  _vaultInputDigit(d) {
    if (!this.vaultOpen || this.vaultInput.length >= 4) return;
    this.audio.playSwitchClick(1.0 + parseInt(d, 10) * 0.04);
    this.vaultInput += String(d);
    this._renderVaultDisplay();
    if (this.vaultInput.length === 4) this._vaultSubmit();
  }

  _vaultClear() {
    this.audio.playSwitchClick(0.75);
    this.vaultInput = '';
    const fb = $('vaultFeedback');
    fb.textContent = this.devUnlocked ? 'VAULT UNLOCKED — DEVELOPER TESTING MODE READY' : 'ENTER 4-DIGIT ACCESS CODE';
    fb.className = this.devUnlocked ? 'ok' : '';
    this._renderVaultDisplay();
  }

  _vaultSubmit() {
    const fb = $('vaultFeedback');
    if (this.vaultInput === GAME_CONFIG.DEV_VAULT_CODE) {
      this.devUnlocked = true;
      this._saveDevSession();
      this._syncDevUnlockedUI();
      this.audio.playRepairDone();
      fb.textContent = 'ACCESS GRANTED (2568) — DEVELOPER TESTING MODE UNLOCKED!';
      fb.className = 'ok';
      this.showToast('VAULT UNLOCKED — DEVELOPER TESTING MODE AVAILABLE FOR THIS SESSION');
    } else {
      this.audio.playRepairTick(false);
      fb.textContent = 'INVALID PIN — ACCESS DENIED';
      fb.className = 'err';
      this.vaultInput = '';
      this._renderVaultDisplay();
    }
  }

  // =========================================================================
  // DEVELOPER TESTING MODE CONTROLS (FREECAM, INVISIBLE PLAYER, DEBUG PANEL)
  // =========================================================================
  _pushDevEvent(msg, kind = 'move') {
    if (!this.devTestActive) return;
    const tStr = this._formatNightClock(this.nightSeconds);
    this.devEventFeed.push({ text: `[${tStr}] ${msg}`, kind });
    if (this.devEventFeed.length > 5) this.devEventFeed.shift();
    $('devEventFeed').innerHTML = this.devEventFeed
      .map(ev => `<div class="dev-ev-item ${ev.kind}">${ev.text}</div>`)
      .join('');
  }

  _toggleFreecam(forceState = null) {
    if (!this.devTestActive) return;
    const next = forceState !== null ? Boolean(forceState) : !this.freecamActive;
    if (next === this.freecamActive) return;

    if (next) {
      this.savedWalkState = {
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        floorY: this.playerFloorY,
        floor: this.playerFloor,
        insideVent: this.insideVent,
      };
      this.freecamActive = true;
      this.freecamVel.set(0, 0, 0);
      this._pushDevEvent(`Freecam ENABLED (${this.freecamSpeed.toFixed(1)} m/s)`, 'door');
    } else {
      this.freecamActive = false;
      this.freecamVel.set(0, 0, 0);
      const guessFloorY = this.playerPos.y >= 3.2 ? GAME_CONFIG.FLOOR2_Y : GAME_CONFIG.FLOOR1_Y;
      const probe = this.world.resolvePlayerPosition(
        this.playerPos.x, guessFloorY, this.playerPos.z,
        this.playerPos.x, this.playerPos.z,
        { northClosed: false, eastClosed: false, ventClosed: false, bathClosed: false }
      );
      const distSq = (probe.x - this.playerPos.x) ** 2 + (probe.z - this.playerPos.z) ** 2;
      const inRoom = (Math.abs(this.playerPos.x) < 18.2 && this.playerPos.z > -15.2 && this.playerPos.z < 10.6 && distSq < 0.01);
      if (inRoom && !probe.insideVent) {
        this.playerPos.x = probe.x;
        this.playerPos.z = probe.z;
        this.playerFloorY = probe.floorY;
        this.playerFloor = probe.floor;
        this.insideVent = false;
        this.playerPos.y = probe.floorY + GAME_CONFIG.EYE_HEIGHT;
      } else if (this.savedWalkState) {
        this.playerPos.set(this.savedWalkState.x, this.savedWalkState.y, this.savedWalkState.z);
        this.playerFloorY = this.savedWalkState.floorY;
        this.playerFloor = this.savedWalkState.floor;
        this.insideVent = this.savedWalkState.insideVent;
      }
      this.pitch = Math.max(-1.18, Math.min(1.18, this.pitch));
      this._pushDevEvent('Freecam DISABLED — returned to first-person walk', 'move');
    }
    this._syncDevDebugPanelButtons();
  }

  _adjustFreecamSpeed(delta) {
    if (!this.devTestActive) return;
    this.freecamSpeed = Math.max(2.0, Math.min(20.0, Math.round((this.freecamSpeed + delta) * 2) / 2));
    this._syncDevDebugPanelButtons();
  }

  _toggleDevFreeze() {
    if (!this.devTestActive) return;
    this.charMgr.setFrozen(!this.charMgr.frozen);
    this._pushDevEvent(this.charMgr.frozen ? 'All AI FROZEN' : 'All AI RESUMED', 'door');
    this._syncDevDebugPanelButtons();
  }

  _toggleDevDebugPanel(forceState = null) {
    if (!this.devTestActive && !this.preview) return;
    this.devDebugPanelOpen = forceState !== null ? Boolean(forceState) : !this.devDebugPanelOpen;
    $('devDebugPanel').classList.toggle('hidden', !this.devDebugPanelOpen);
    if (this.devDebugPanelOpen) {
      this._exitLockSafe();
      this._syncDevDebugPanelButtons();
      this._refreshDevAiTable();
    } else {
      this._requestLockSafe();
    }
  }

  _devTeleport(x, floorY, z, yaw, label) {
    if (!this.devTestActive) return;
    this.playerFloorY = floorY;
    this.playerFloor = floorY >= 2.2 ? 2 : 1;
    this.insideVent = false;
    this.playerPos.set(x, floorY + GAME_CONFIG.EYE_HEIGHT, z);
    this.yaw = yaw;
    this.pitch = -0.04;
    this.freecamVel.set(0, 0, 0);
    if (this.savedWalkState) {
      this.savedWalkState = { x, y: floorY + GAME_CONFIG.EYE_HEIGHT, z, floorY, floor: this.playerFloor, insideVent: false };
    }
    this._pushDevEvent(`Teleported to ${label}`, 'door');
  }

  _syncDevDebugPanelButtons() {
    if (!this.devTestActive) return;
    const fcTxt = this.freecamActive ? 'ON' : 'OFF';
    const spdStr = `${this.freecamSpeed.toFixed(1)} m/s`;
    $('devHudControlsLine').textContent =
      `[V] FREECAM: ${fcTxt} (${spdStr}) · [B] DEBUG TOOLS · [P] ${this.charMgr.frozen ? 'RESUME AI' : 'FREEZE AI'}`;
    $('devSpeedLabel').textContent = spdStr;

    $('devFreezeBtn').textContent = this.charMgr.frozen ? 'RESUME AI [P]' : 'FREEZE AI [P]';
    $('devFreezeBtn').classList.toggle('active', this.charMgr.frozen);
    $('devFreecamBtn').textContent = `FREECAM [V]: ${fcTxt}`;
    $('devFreecamBtn').classList.toggle('active', this.freecamActive);
    $('devVisBtn').textContent = `AI VISIBLE: ${this.charMgr.aiVisible ? 'ON' : 'OFF'}`;
    $('devVisBtn').classList.toggle('active', this.charMgr.aiVisible);
    $('devPathsBtn').textContent = `NAV PATHS: ${this.charMgr.showPaths ? 'ON' : 'OFF'}`;
    $('devPathsBtn').classList.toggle('active', this.charMgr.showPaths);
    $('devRangesBtn').textContent = `RANGES: ${this.charMgr.showRanges ? 'ON' : 'OFF'}`;
    $('devRangesBtn').classList.toggle('active', this.charMgr.showRanges);

    $('devTestNDoor').classList.toggle('active', this.doors.northClosed);
    $('devTestEDoor').classList.toggle('active', this.doors.eastClosed);
    $('devTestVent').classList.toggle('active', this.doors.ventClosed);
    $('devTestCooler').classList.toggle('active', this.coolerOn);
  }

  _refreshDevAiTable() {
    if (!this.devTestActive || !this.devDebugPanelOpen) return;
    const rows = this.charMgr.getDevAIStates();
    $('devAiTable').innerHTML = rows.map(r => (
      `<div class="dev-ai-row" style="border-left-color:${r.accent}">` +
      `<strong>${r.name}</strong>` +
      `<span>${r.floor}</span>` +
      `<div>${r.room}<div class="ai-st">${r.state} → ${r.target}</div></div>` +
      `</div>`
    )).join('');
  }

  _resetDevStateStrictly() {
    this.devTestActive = false;
    this.freecamActive = false;
    this.freecamVel.set(0, 0, 0);
    this.savedWalkState = null;
    this.devDebugPanelOpen = false;
    this.vaultOpen = false;
    this.devEventFeed = [];
    this.audio.setDevSilent(false);

    $('devStatsBox')?.classList.add('hidden');
    $('devEventFeed')?.classList.add('hidden');
    $('devDebugPanel')?.classList.add('hidden');
    $('devPreviewTools')?.classList.add('hidden');
    $('vaultModal')?.classList.add('hidden');
    $('topLeftBox')?.classList.remove('dev-theme');
  }

  // =========================================================================
  // 90-SECOND OPENING SEQUENCE (0:00-1:15 DRIVE -> 1:15-1:30 OFFICE ENTRY)
  // =========================================================================
  _setSceneFade(alpha) {
    this.sceneFadeAlpha = Math.max(0, Math.min(1, alpha));
    const el = $('sceneFade');
    if (el) el.style.opacity = this.sceneFadeAlpha.toFixed(3);
  }

  startOpeningSequence() {
    this.audio.init();
    this._resetDevStateStrictly();
    this.audio.updateMenuAmbience(false);
    this.audio.stopAllMusic();

    this.phase = 'opening_drive';
    this.tabMenuOpen = false;
    this.officeIntro = { active: false, elapsed: 0, lastIdx: -1 };
    this.hatTransition.active = false;
    this.keys = {};
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();

    $('menu').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('dialogueBox').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('openingHud').classList.remove('hidden');

    this.openingSeq.setMultiplayerSeat(0, [0]);
    this.openingSeq.start();
    this._setSceneFade(1.0);
    this.audio.playSoundtrack('drive', 2.0); // First supplied soundtrack plays throughout the car drive!
    this._requestLockSafe();
  }

  _finishOpeningDrive() {
    this.openingSeq?.stop();
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.audio.fadeOutMusic(0.9);
    $('openingHud').classList.add('hidden');
    if (this.mp.active) {
      if (this.mp.isHost()) {
        this.mp.sendDriveUpdate({ ...this.openingSeq.getNetworkDriveState(), finished: true }, true);
      }
      return;
    }
    this.openingCompleted = true;
    this._saveProgress({ openingCompleted: true, lastShift: 'day' });
    this.startDayShift({ fromOpening: true });
  }

  // =========================================================================
  // EVENING SHIFT -> NIGHT SHIFT CHRISTMAS HAT-REMOVAL TRANSITION
  // =========================================================================
  startNightShiftWithHatTransition() {
    if (this.phase !== 'playing' || this.mode !== 'day') {
      this.startNightShift();
      return;
    }
    this.phase = 'hat_transition';
    this.hatTransition = { active: true, elapsed: 0, duration: 2.35 };
    this.officeIntro.active = false;
    this.dialogueOpen = false;
    this.dialogueQueue = [];
    this.mapOpen = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.audio.fadeOutMusic(1.8); // Smoothly fade out Second Soundtrack before Night Shift!

    $('dialogueBox').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('prompt').classList.add('hidden');
    $('transitionBanner').classList.remove('hidden');
  }

  // =========================================================================
  // START EVENING SHIFT (7 PM) / NORMAL NIGHT SHIFT / DEVELOPER NIGHT SHIFT
  // =========================================================================
  startDayShift({ fromOpening = false, previewDay = false } = {}) {
    persistOffice(this);
    if (this.preview && !previewDay) return this._returnToMenu();
    this.audio.init();
    this._resetDevStateStrictly();
    this.audio.updateMenuAmbience(false);
    this.openingSeq?.stop();
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.hatTransition.active = false;

    this.phase = 'playing';
    this.mode = 'day';
    this.tabMenuOpen = false;
    this.endingChoiceOpen = false;
    this.endings.reset(this.world, this.audio);
    this.dayMinutes = 19 * 60; // 7 PM Evening Shift
    this.insideVent = false;
    this.doors = { northClosed: false, eastClosed: false, ventClosed: false, northLight: false, eastLight: false, bathClosed: true, frontLocked: false };
    this.coolerOn = false;
    this.officeLightOn = true;
    this.keys = {};
    this.dialogueOpen = false;
    this.dialogueQueue = [];
    this.mapOpen = false;
    this.jumpscare.active = false;
    this.jumpscareLight.intensity = 0;

    this.world.setTimeOfDay('day'); // Activates Christmas decorations & "Merry Kyrsmas" posters!
    this.world.setStoryNightState(this.currentNight, { ryanNoteAvailable: false });
    const doneHandover = Boolean(this.saveFlags?.handoverCompleted);
    this.handover = {
      stage: doneHandover ? 3 : 0,
      carrierPlayerId: null,
      droppedPos: null,
      reviewed: doneHandover,
      reviewedBy: doneHandover ? 'You' : '',
      filedBy: doneHandover ? 'You' : '',
      acknowledged: doneHandover,
    };
    this.spectating = false;
    $('spectatorHud')?.classList.add('hidden');
    this.maintenance.reset();
    this.winXS?.close(true);
    this.winXS?.setShiftContext('day', false);
    this.winXS?.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);
    this._syncHandoverUIAndWorld();
    this.cameraSys.close();
    this.charMgr.resetForMode('day', { nightNumber: this.currentNight, enragedLastNight: this.enragedLastNight }); // 5 coworkers (wearing Christmas hats!) + 4 ambient workers + Vincent (N1-3 ONLY; Shorn ABSENT!)

    if (fromOpening) {
      this.playerFloorY = 0.0;
      this.playerFloor = 1;
      this.playerPos.set(-0.2, GAME_CONFIG.EYE_HEIGHT, 2.2);
      this.yaw = 0.0;
      this.pitch = -0.02;
      this.charMgr.gatherTeamForOpeningGreeting();
      this.officeIntro = { active: true, elapsed: 0, lastIdx: -1 };
      this._setSceneFade(1.0);
    } else {
      this.playerFloorY = 0.0;
      this.playerFloor = 1;
      this.playerPos.set(-3.1, GAME_CONFIG.EYE_HEIGHT, 8.9);
      this.yaw = -0.15;
      this.pitch = -0.02;
      this.officeIntro = { active: false, elapsed: 0, lastIdx: -1 };
      this._setSceneFade(0.0);
    }

    this.openingCompleted = true;
    this._saveProgress({ openingCompleted: true, lastShift: 'day' });

    // Second Supplied Soundtrack plays inside the Christmas-decorated Evening Shift office!
    this.audio.playSoundtrack('office', 2.0);

    $('menu').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('dialogueBox').classList.add('hidden');
    $('openingHud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('hud').classList.remove('hidden');

    $('topLeftBox').classList.add('day-theme');
    $('hudShiftLabel').textContent = `EVENING SHIFT · NIGHT ${this.currentNight}`;
    const dayClk = this._formatDayClock(this.dayMinutes);
    $('hudClock').textContent = dayClk;
    this.winXS?.updateClock(dayClk);
    $('nightStatsBox').classList.add('hidden');
    $('dayStatsBox').classList.remove('hidden');

    this._requestLockSafe();
    this.showToast(
      fromOpening
        ? "7 PM — ENTERED SHORNJAYS · MERRY KYRSMAS!"
        : "7 PM — EVENING SHIFT · MERRY KYRSMAS!"
    );
  }

  startNightShift() {
    this.audio.init();
    this._resetDevStateStrictly();
    this.audio.updateMenuAmbience(false);
    this.openingSeq?.stop();
    this.audio.stopAllMusic(); // Strictly stop BOTH soundtracks before Night Shift!
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.officeIntro.active = false;
    this.hatTransition.active = false;
    this._setSceneFade(0.0);

    this.phase = 'playing';
    this.mode = 'night';
    beginOffice(this);
    if (this.preview) {
      this.audio.setDevSilent(true);
      $('devPreviewTools').classList.remove('hidden');
    }
    this.tabMenuOpen = false;
    this.endingChoiceOpen = false;
    this.endings.reset(this.world, this.audio);
    this.nightSeconds = 0;
    this.temperature = GAME_CONFIG.TEMP_START;
    this.coolerOn = false;
    this.officeLightOn = true;
    this.insideVent = false;
    // Night 1 safe exterior window (12 AM – 3 AM): front doors unlocked so player can inspect Ryan's Note!
    this.doors = {
      northClosed: false,
      eastClosed: false,
      ventClosed: false,
      northLight: false,
      eastLight: false,
      bathClosed: true,
      frontLocked: this.currentNight !== 1,
    };
    this.keys = {};
    this.dialogueOpen = false;
    this.dialogueQueue = [];
    this.mapOpen = false;
    this.strobeCooldown = 0;
    this.strobeFlash = 0;
    this.shakeTimer = 0;
    this.jumpscare.active = false;
    this.jumpscareLight.intensity = 0;

    this.playerFloorY = 0.0;
    this.playerFloor = 1;
    this.playerPos.set(-11.8, GAME_CONFIG.EYE_HEIGHT, 0.35);
    this.yaw = Math.PI;
    this.pitch = -0.05;

    this.world.setTimeOfDay('night'); // Hides ALL Christmas decorations & lights pitch-black outside!
    this.world.setStoryNightState(this.currentNight, { ryanNoteAvailable: this.currentNight === 1 });
    this.spectating = false;
    $('spectatorHud')?.classList.add('hidden');
    this.world.setEveningTaskVisuals({ isDay: false, stage: 3 });
    if (this.fpDocRig) this.fpDocRig.visible = false;
    this.maintenance.reset();
    this.winXS?.close(true);
    this.winXS?.setShiftContext('night', false);
    this.winXS?.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);
    this.cameraSys.close();
    this.charMgr.resetForMode('night', { nightNumber: this.currentNight, enragedLastNight: this.enragedLastNight }); // Strict NightDirector budgets & Vincent N1-3/N4-5 arc!
    this.charMgr.removeAllChristmasHats();

    this.openingCompleted = true;
    this._saveProgress({ openingCompleted: true, lastShift: 'night', currentNight: this.currentNight });

    $('menu').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('dialogueBox').classList.add('hidden');
    $('openingHud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('hud').classList.remove('hidden');

    $('topLeftBox').classList.remove('day-theme');
    $('hudShiftLabel').textContent = (this.preview ? 'DEV · ' : '') + 'NIGHT ' + this.currentNight;
    const nightClk = this._formatNightClock(this.nightSeconds);
    $('hudClock').textContent = nightClk;
    this.winXS?.updateClock(nightClk);
    $('dayStatsBox').classList.add('hidden');
    $('nightStatsBox').classList.remove('hidden');

    this._requestLockSafe();
    this.showToast(`12 AM — NIGHT ${this.currentNight} · SURVIVE UNTIL 6 AM`);
  }

  startDevNightShift() {
    persistOffice(this);
    this._leavePreview();
    if (!this.devUnlocked) {
      this.showToast('UNLOCK THE SECURITY ROOM VAULT (2568) FIRST');
      return;
    }

    this.audio.init();
    this._resetDevStateStrictly();
    this.audio.updateMenuAmbience(false);
    this.openingSeq?.stop();
    this.audio.stopAllMusic();
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.officeIntro.active = false;
    this.hatTransition.active = false;
    this._setSceneFade(0.0);

    this.phase = 'playing';
    this.mode = 'night';
    this.tabMenuOpen = false;
    this.devTestActive = true;
    $('devPreviewTools').classList.remove('hidden');
    beginOffice(this);
    this.freecamActive = false;
    this.freecamSpeed = 6.5;
    this.nightSeconds = 0;
    this.temperature = GAME_CONFIG.TEMP_START;
    this.coolerOn = false;
    this.officeLightOn = true;
    this.insideVent = false;
    this.doors = { northClosed: false, eastClosed: false, ventClosed: false, northLight: false, eastLight: false, bathClosed: true, frontLocked: false };
    this.keys = {};
    this.dialogueOpen = false;
    this.dialogueQueue = [];
    this.mapOpen = false;
    this.strobeCooldown = 0;
    this.strobeFlash = 0;
    this.shakeTimer = 0;
    this.jumpscare.active = false;
    this.jumpscareLight.intensity = 0;

    this.playerFloorY = 0.0;
    this.playerFloor = 1;
    this.playerPos.set(-11.8, GAME_CONFIG.EYE_HEIGHT, 0.35);
    this.yaw = Math.PI;
    this.pitch = -0.05;

    this.world.setTimeOfDay('dev');
    this.world.setStoryNightState(this.currentNight, { ryanNoteAvailable: true });
    this.audio.setDevSilent(true);
    this.maintenance.reset();
    this.winXS?.close(true);
    this.winXS?.setShiftContext('night', true);
    this.cameraSys.close();
    this.charMgr.resetForMode('dev', { nightNumber: this.currentNight });

    $('menu').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('dialogueBox').classList.add('hidden');
    $('openingHud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('hud').classList.remove('hidden');

    $('topLeftBox').classList.remove('day-theme');
    $('topLeftBox').classList.add('dev-theme');
    $('hudShiftLabel').textContent = 'DEV LAB';
    const devClk = this._formatNightClock(this.nightSeconds);
    $('hudClock').textContent = devClk;
    this.winXS?.updateClock(devClk);
    $('dayStatsBox').classList.add('hidden');
    $('nightStatsBox').classList.add('hidden');
    $('devStatsBox').classList.remove('hidden');
    $('devEventFeed').classList.remove('hidden');

    this._syncDevDebugPanelButtons();
    this._pushDevEvent('Developer Night Shift active — 6 blank AI placeholders patrolling safely', 'door');
    this._requestLockSafe();
    this.showToast('DEVELOPER TESTING MODE — PLAYER INVISIBLE · HORROR DISABLED');
  }

  _previewFive(finale, night = 5, shift = 'night') {
    if (!this.devUnlocked || (!this.devTestActive && !this.preview) || this.mp.active || this.phase !== 'playing') return;
    this.preview ||= {
      currentNight: this.currentNight, ryanThomasNoteFound: this.ryanThomasNoteFound,
      completedNights: this.completedNights, endingsUnlocked: this.endingsUnlocked,
      discoveredClues: this.discoveredClues, evidence: this.evidence, saveFlags: this.saveFlags,
      enragedLastNight: this.enragedLastNight, lastEnding: this.lastEnding,
      openingCompleted: this.openingCompleted, mail: this.winXS.getEmailStateForSave(),
    };
    this.completedNights = new Set(this.completedNights);
    this.endingsUnlocked = new Set(this.endingsUnlocked);
    this.discoveredClues = new Set(this.discoveredClues);
    this.evidence = [...this.evidence];
    this.saveFlags = { ...this.saveFlags };
    this.currentNight = Math.max(1, Math.min(5, Math.floor(night) || 1));
    this.ryanThomasNoteFound = $('devSimulateNote').checked;
    if (shift === 'day') return this.startDayShift({ fromOpening: false, previewDay: true });
    this.startNightShift();
    if (finale) {
      this.nightSeconds = OFFICE.nightSeconds;
      this.openNight5EndingChoice();
    }
  }

  _leavePreview() {
    if (!this.preview) return;
    const { mail, ...previous } = this.preview;
    Object.assign(this, previous);
    this.winXS.loadEmailStateFromSave(mail);
    this.preview = null;
  }

  _clearOverlays() {
    $('devPreviewTools')?.classList.add('hidden');
    this.vaultOpen = this.mapOpen = this.tabMenuOpen = this.dialogueOpen = false;
    this.devDebugPanelOpen = this.freecamActive = this.mpModalOpen = false;
    this.nearestTarget = null;
    this.dialogueQueue = [];
    this._dragLook = false;
    this.keys = {};
    for (const id of ['vaultModal','mapModal','tabMenuModal','dialogueBox','devDebugPanel',
      'repairPanel','mpModal','introSubtitleBar','prompt']) $(id).classList.add('hidden');
    document.activeElement?.blur();
  }

  _returnToMenu(disconnected = false) {
    if (this.phase === 'blackout') endBlackout(this);
    this.outageResult = null;
    if (!disconnected) persistOffice(this);
    this._leavePreview();
    if (this.mp?.active) {
      this.mp.leaveLobby();
    }
    this.phase = 'menu';
    this.noticeUntil = 0;
    this.tabMenuOpen = false;
    this.mpModalOpen = false;
    this.spectating = false;
    this.spectateCCTV = false;
    this.mpEndingState = null;
    this.mpPendingDrive = null;
    this.mpNetNpcs = null;
    this.mpNetWorkers = null;
    this.mpNetBudgee = null;
    this.endingChoiceOpen = false;
    this.endings.reset(this.world, this.audio);
    this._resetDevStateStrictly();
    this.openingSeq?.stop();
    this.audio.stopAllMusic();
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this.officeIntro.active = false;
    this.hatTransition.active = false;
    this._setSceneFade(0.0);
    if (this.fpDocRig) this.fpDocRig.visible = false;
    this.winXS?.setMultiplayerMode({ observerOnly: false, operatorName: '' });
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    this.mapOpen = false;
    this.dialogueOpen = false;
    this._exitLockSafe();

    this._setMenuNotice('');
    this._syncMainMenuUI();
    this._syncDevUnlockedUI();
    this._syncMultiplayerGameOverButtons();

    $('gameover').classList.add('hidden');
    $('mpModal').classList.add('hidden');
    $('spectatorHud').classList.add('hidden');
    $('night5VoteStatus')?.classList.add('hidden');
    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('jumpscareOverlay').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('openingHud').classList.add('hidden');
    $('transitionBanner').classList.add('hidden');
    $('introSubtitleBar').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('menu').classList.remove('hidden');
  }

  // =========================================================================
  // NIGHT 5 6:00 AM ENDING CHOICE & INTERACTIVE FINALE FLOW
  // =========================================================================
  openNight5EndingChoice() {
    this.phase = 'ending';
    this._clearOverlays();
    $('taskTracker').hidden = true;
    this.endingChoiceOpen = true;
    this.tabMenuOpen = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    this.mapOpen = false;
    this.dialogueOpen = false;
    this._exitLockSafe();

    $('hud').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('prompt').classList.add('hidden');

    const hasRyanNote = Boolean(this.ryanThomasNoteFound);
    $('chooseGoodEndingBtn').classList.toggle('hidden', !hasRyanNote);
    $('night5VoteStatus')?.classList.toggle('hidden', !this.mp?.active);
    $('night5ChoiceDesc').textContent = hasRyanNote
      ? "It is 6:00 AM. You survived all five nights—and you found Ryan Thomas's note by your car on Night 1. Will you burn Shornjays down, or follow Ryan's warning back to the Old Timber Bridge?"
      : 'It is 6:00 AM. You survived all five nights. The final Deepwoken update is ready to ship—only one option remains: destroy Shornjays before dawn.';

    $('night5ChoiceModal').classList.remove('hidden');
  }

  _startNight5Ending(endingId) {
    if (endingId === 'the_bridge' && !this.ryanThomasNoteFound) return;
    this._clearOverlays();
    $('taskTracker').hidden = true;
    this.openingSeq?.setMultiplayerSeat(0, [0]);
    this.audio.init();
    this.audio.stopAllMusic();
    this.endingChoiceOpen = false;
    this.phase = 'ending';
    this.mode = 'night';
    this.keys = {};
    this.insideVent = false;
    this.doors = { northClosed: false, eastClosed: false, ventClosed: false, northLight: false, eastLight: false, bathClosed: false, frontLocked: false };

    $('night5ChoiceModal').classList.add('hidden');
    $('endingScreen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('nightStatsBox').classList.add('hidden');
    $('dayStatsBox').classList.add('hidden');
    $('hudShiftLabel').textContent = 'NIGHT 5 · 6 AM';
    $('hudClock').textContent = '6 AM';
    $('endingObjectiveHud').classList.remove('hidden');

    // Start player inside the Security Office facing the open hallway
    this.playerFloorY = 0.0;
    this.playerFloor = 1;
    this.playerPos.set(-11.8, GAME_CONFIG.EYE_HEIGHT, .35);
    this.yaw = -Math.PI / 2;
    this.pitch = -0.02;
    this._setSceneFade(0.0);

    const args = {
      world: this.world,
      charMgr: this.charMgr,
      openingSeq: this.openingSeq,
      audio: this.audio,
      callbacks: {
        onToast: (m) => this.showToast(m),
        onEnterBridgeDrive: () => {
          $('hud').classList.add('hidden');
          $('prompt').classList.add('hidden');
        },
        onComplete: (doneId) => this._showEndingScreen(doneId),
      },
    };

    if (endingId === 'the_bridge') {
      this.endings.beginGoodEnding(args);
    } else {
      this.endings.beginBadEnding(args);
    }
    this._requestLockSafe();
  }

  _showEndingScreen(endingId) {
    if (endingId === 'the_bridge') this.openingSeq?.stop();
    const meta = ENDING_METADATA[endingId] || ENDING_METADATA.shorn_escapes;
    this.phase = 'ending_screen';
    this.endingChoiceOpen = false;
    this.endingsUnlocked.add(meta.id);
    this.lastEnding = meta.id;
    this._saveProgress({
      endingsUnlocked: Array.from(this.endingsUnlocked),
      lastEnding: meta.id,
      completedNights: Array.from(this.completedNights),
    });

    this.audio.updateFireAudio(0);
    this.audio.updateCarAudio({ speed: 0, rpm: 0, engineRunning: false });
    this._setSceneFade(0.0);
    this._exitLockSafe();

    $('hud').classList.add('hidden');
    $('prompt').classList.add('hidden');
    $('endingObjectiveHud').classList.add('hidden');
    $('night5ChoiceModal').classList.add('hidden');
    $('gameover').classList.add('hidden');

    const badge = $('endingBadge');
    badge.textContent = meta.badge;
    badge.classList.toggle('good', Boolean(meta.isGood));
    $('endingTitle').textContent = meta.title;
    $('endingSummary').textContent = meta.summary;
    $('endingScreen').classList.remove('hidden');
  }

  // Clean verification helpers (no effect on normal player controls)
  jumpToNight(nightNum, shift = 'night') {
    if (!this.devTestActive || !this.devUnlocked || this.mp.active) return;
    this._previewFive(false, nightNum, shift);
  }

  getNightDirectorState() {
    return this.charMgr?.getDirectorSnapshot?.() || null;
  }

  showToast(msg) {
    $('toast').textContent = msg;
    this.toastTimer = 3.2;
  }

  // =========================================================================
  // ACCURATE TWO-FLOOR OVERHEAD MAP RENDERER
  // =========================================================================
  _worldToMapCanvas(wx, wz, cw, ch) {
    const nx = (wx - (-19.2)) / (17.2 - (-19.2));
    const nz = (wz - (-16.0)) / (11.2 - (-16.0));
    return [nx * cw, nz * ch];
  }

  _drawFloorPlan(canvas, floorNum, showNPCs) {
    if (this.mp.active) {
      const key = floorNum + ':' + showNPCs + ':' + this.cameraSys.activeIndex;
      if (canvas.mapKey === key && this.elapsed < canvas.nextMapDraw) return;
      canvas.mapKey = key;
      canvas.nextMapDraw = this.elapsed + .15;
    }
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#070b0d';
    ctx.fillRect(0, 0, w, h);

    const rectWorld = (x0, z0, x1, z1, fill, stroke = '#7c8b8e', label = '') => {
      const [px0, py0] = this._worldToMapCanvas(x0, z0, w, h);
      const [px1, py1] = this._worldToMapCanvas(x1, z1, w, h);
      ctx.fillStyle = fill;
      ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(px0, py0, px1 - px0, py1 - py0);
      if (label) {
        ctx.fillStyle = '#bccad0';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, (px0 + px1) / 2, (py0 + py1) / 2 + 3);
      }
    };

    if (floorNum === 1) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      rectWorld(-18.2, -14.0, -16.4, -0.2, '#141a1d', '#688282', '');
      rectWorld(-18.2, -14.0, -5.2, -12.4, '#141a1d', '#688282', 'VENT');
      ctx.restore();

      rectWorld(-4.6, -15.2, 4.6, -10.4, '#131a1e', '#85969c', 'Back Room');
      rectWorld(-16.0, -10.4, -9.0, -4.6, '#14191c', '#85969c', 'Storage');
      rectWorld( 9.0, -10.4, 16.0, -4.6, '#14191c', '#85969c', 'Kitchen');
      rectWorld(-9.0, -10.4, 9.0, -3.0, '#10161a', '#7c8d94', 'Main Hall');
      rectWorld(-5.2, -3.0, 5.2, 3.6, '#10161a', '#7c8d94', '');
      rectWorld(-16.0, -4.6, -9.0, -2.4, '#121719', '#6e7e85', '');
      rectWorld( 9.0, -4.6, 16.0, -2.4, '#121719', '#6e7e85', 'WC');
      rectWorld(-16.0, -2.4, -7.4, 6.4, '#162420', '#70ad84', 'Office');
      rectWorld( 7.4, -2.4, 16.0, 6.4, '#141a1f', '#85969c', 'Party Room');
      rectWorld(-4.4, 3.6, 4.4, 10.6, '#13181c', '#85969c', 'Entrance');
      const [sx0, sy0] = this._worldToMapCanvas(-1.95, 2.8, w, h);
      const [sx1, sy1] = this._worldToMapCanvas(1.95, 8.4, w, h);
      ctx.fillStyle = '#262c30';
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.strokeStyle = '#9aa8b0';
      for (let i = 0; i < 8; i++) {
        const ty = sy0 + (i / 8) * (sy1 - sy0);
        ctx.beginPath(); ctx.moveTo(sx0, ty); ctx.lineTo(sx1, ty); ctx.stroke();
      }
    } else {
      rectWorld(-16.0, -10.4, -5.6, -3.0, '#172330', '#7fa8cc', "Bailey's (Bed 1)");
      rectWorld( -5.6, -10.4,  5.6, -3.0, '#141f22', '#85969c', 'Bathroom');
      rectWorld(  5.6, -10.4, 16.0, -3.0, '#161b20', '#85969c', 'Bedroom 2');
      rectWorld(-16.0,  -3.0, 16.0, -0.4, '#12181c', '#7c8d94', '');
      rectWorld( -5.6,  -3.0,  5.6,  2.8, '#12181c', '#7c8d94', '2F Hallway');
      rectWorld(-16.0,   1.4, -5.6,  7.6, '#161b20', '#85969c', 'Bedroom 3');
      rectWorld(  5.6,   1.4, 16.0,  7.6, '#181c1a', '#85969c', 'Living Room');
      const [sx0, sy0] = this._worldToMapCanvas(-1.95, 2.8, w, h);
      const [sx1, sy1] = this._worldToMapCanvas(1.95, 8.4, w, h);
      ctx.fillStyle = '#262c30';
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.strokeStyle = '#9aa8b0';
      for (let i = 0; i < 8; i++) {
        const ty = sy0 + (i / 8) * (sy1 - sy0);
        ctx.beginPath(); ctx.moveTo(sx0, ty); ctx.lineTo(sx1, ty); ctx.stroke();
      }
    }

    if (showNPCs && this.mode === 'day') {
      for (const a of this.charMgr.agents) {
        if (!a.mesh.visible) continue;
        const aFloor = a.mesh.position.y >= 2.2 ? 2 : 1;
        if (aFloor !== floorNum) continue;
        const [nx, ny] = this._worldToMapCanvas(a.mesh.position.x, a.mesh.position.z, w, h);
        ctx.fillStyle = '#64a8ff';
        ctx.fillRect(nx - 4, ny - 4, 8, 8);
        ctx.fillStyle = '#dceeff';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(a.name, nx, ny - 6);
      }
      for (const wkr of this.charMgr.ambientWorkers) {
        if (!wkr.mesh.visible) continue;
        const wFloor = wkr.mesh.position.y >= 2.2 ? 2 : 1;
        if (wFloor !== floorNum) continue;
        const [nx, ny] = this._worldToMapCanvas(wkr.mesh.position.x, wkr.mesh.position.z, w, h);
        ctx.fillStyle = '#62d1b2';
        ctx.fillRect(nx - 3, ny - 3, 6, 6);
        ctx.fillStyle = '#c8f5e8';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(wkr.name, nx, ny - 5);
      }
    } else if (showNPCs && this.devTestActive) {
      for (const a of this.charMgr.agents) {
        const aFloor = a.mesh.position.y >= 2.2 ? 2 : 1;
        if (aFloor !== floorNum) continue;
        const [nx, ny] = this._worldToMapCanvas(a.mesh.position.x, a.mesh.position.z, w, h);
        ctx.fillStyle = a.blankModel?.accentCss || '#8ef5c8';
        ctx.fillRect(nx - 4, ny - 4, 8, 8);
        ctx.fillStyle = '#eef8ff';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(a.name, nx, ny - 6);
      }
    }

    if (this.mp?.active) {
      const slotCols = ['#6bb0ff', '#7ce084', '#f0b868', '#c89eff'];
      for (const rec of this.mp.remoteAvatars.values()) {
        if (!rec.alive || !rec.connected) continue;
        const rFloor = rec.model.root.position.y >= 2.2 ? 2 : 1;
        if (rFloor !== floorNum) continue;
        const [rx, ry] = this._worldToMapCanvas(rec.model.root.position.x, rec.model.root.position.z, w, h);
        ctx.fillStyle = slotCols[(rec.slot || 0) % slotCols.length];
        ctx.fillRect(rx - 4, ry - 4, 8, 8);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx - 4, ry - 4, 8, 8);
        ctx.fillStyle = '#eef8ff';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(rec.displayName.slice(0, 8), rx, ry - 6);
      }
    }

    if (this.playerFloor === floorNum && !this.spectating) {
      const [px, py] = this._worldToMapCanvas(this.playerPos.x, this.playerPos.z, w, h);
      ctx.fillStyle = '#3bd652';
      ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px - 5, py - 5, 10, 10);
    }
  }

  _openOverheadMap() {
    this.mapOpen = true;
    this.mapFloor = this.playerFloor;
    this._exitLockSafe();
    $('mapModal').classList.remove('hidden');
    $('legendNpcItem').classList.toggle('hidden', this.mode !== 'day' && !this.devTestActive);
    $('mapSwitchModeBtn').textContent = this.mode === 'day' ? 'START NIGHT SHIFT' : 'SWITCH TO EVENING SHIFT';
    $('mapSwitchModeBtn').classList.toggle('hidden', this.mp.active && !this.mp.isHost());
    this._syncDevUnlockedUI();
    this._setOverheadMapFloor(this.mapFloor);
  }

  _setOverheadMapFloor(f) {
    this.mapFloor = f;
    $('mapFloor1Btn').classList.toggle('active', f === 1);
    $('mapFloor2Btn').classList.toggle('active', f === 2);
    this._drawFloorPlan($('overheadMapCanvas'), f, true);
  }

  _closeOverheadMap(relock = false) {
    this.mapOpen = false;
    $('mapModal').classList.add('hidden');
    if (relock) this._requestLockSafe();
  }

  // =========================================================================
  // LIVE 2-FLOOR 14-CAMERA 3D CCTV SYSTEM (HOSTED INSIDE WINDOWS XS!)
  // =========================================================================
  _rebuildCCTVCamButtons() {
    const stage = $('cctvMapStage');
    if (!stage) return;
    stage.querySelectorAll('.cam-btn').forEach(b => b.remove());
    const cams = this.cameraSys.getCamerasOnFloor(this.cameraSys.activeFloor);
    cams.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cam-btn' + (c.index === this.cameraSys.activeIndex ? ' active' : '');
      btn.dataset.idx = String(c.index);
      btn.textContent = c.def.code;
      btn.title = c.def.name;
      btn.style.left = `${c.def.mapPos.x}%`;
      btn.style.top = `${c.def.mapPos.y}%`;
      btn.onclick = () => this._selectCCTV(c.index);
      stage.appendChild(btn);
    });
    $('cctvFloor1Btn')?.classList.toggle('active', this.cameraSys.activeFloor === 1);
    $('cctvFloor2Btn')?.classList.toggle('active', this.cameraSys.activeFloor === 2);
    this._drawFloorPlan($('cctvMapCanvas'), this.cameraSys.activeFloor, this.devTestActive);
  }

  _setCCTVFloor(f) {
    if (this.mp?.active && this.mpPcObserverOnly) {
      this.showToast(`CCTV CONTROLLED BY ${this.mpPcOperatorName.toUpperCase()}`);
      return;
    }
    this.cameraSys.setFloor(f);
    this._rebuildCCTVCamButtons();
    this._syncCCTVHeader();
    if (this.mp?.active) {
      this.mp.sendPcRequest('cctv_select', { camIndex: this.cameraSys.activeIndex });
    }
  }

  _openCCTV() {
    // Route cleanly through Windows XS Security Cameras app (never bypasses OS or Evening lock!)
    this._openSecurityComputer('cameras');
  }

  _closeCCTV(relock = false) {
    this.winXS?.closeApp('cameras');
    if (relock && this.winXS?.isOpen) {
      this.winXS.close(false);
    }
  }

  _selectCCTV(idx) {
    if (this.mp?.active && this.mpPcObserverOnly) {
      this.showToast(`CCTV CONTROLLED BY ${this.mpPcOperatorName.toUpperCase()}`);
      return;
    }
    this.cameraSys.select(idx);
    this._rebuildCCTVCamButtons();
    this._syncCCTVHeader();
    if (this.mp?.active) {
      this.mp.sendPcRequest('cctv_select', { camIndex: this.cameraSys.activeIndex });
    }
  }

  _syncCCTVHeader() {
    const active = this.cameraSys.getActive();
    const el = $('cctvCamName');
    if (el) el.textContent = `${active.def.code} // ${active.def.name}`;
  }

  // =========================================================================
  // INTERACTIONS (Day Shift Dialogue + Lore | Security PC | Vault | Doors | Repairs)
  // =========================================================================
  _openDialogue(speaker, text) {
    if (this.dialogueOpen) {
      (this.dialogueQueue ??= []).push({ speaker, text });
      return;
    }
    $('introSubtitleBar').classList.add('hidden');
    this.dialogueOpen = true;
    this.audio.playDialogueBlip();
    $('dialogueSpeaker').textContent = speaker;
    $('dialogueText').textContent = text;
    $('dialogueBox').classList.remove('hidden');
  }

  _closeDialogue() {
    this.dialogueOpen = false;
    const next = this.dialogueQueue?.shift();
    if (next) return this._openDialogue(next.speaker, next.text);
    $('dialogueBox').classList.add('hidden');
  }

  _findNearestTarget() {
    if (this.devTestActive && this.freecamActive) return null;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.playerCam.quaternion);
    const localId = this.mp?.active ? this.mp.localPlayerId : 'local';
    const carryingReviewed = this.mode === 'day' && this.handover.stage < 3 && this.handover.carrierPlayerId === localId && this.handover.reviewed;

    let bestScore = Infinity;
    let found = null;
    let foundAlign = 0;
    for (const it of this.world.interactables) {
      if (it.endingOnly) {
        if (this.phase !== 'ending' || !this.endings.isInteractableActive(it)) continue;
      } else if (this.phase === 'ending') {
        continue; // During Night 5 finale focus cleanly on ending items & exits!
      }
      if (it.ryanNoteOnly) {
        if (!this.world.ryanNoteAvailable || this.playerPos.x < -.7 ||
            Math.abs(this.playerPos.z - it.pos.z) > .85 || this.devTestActive) continue;
      }
      if (it.loreClue) {
        if (it.loreClue.night > this.currentNight) continue;
      }
      if (it.dayOnly && this.mode !== 'day') continue;
      if (it.teamTask && (!this.mp.active || !this.teamTasks?.includes(it.id))) continue;
      if (it.nightOnly && this.mode !== 'night') continue;
      if (it.id === 'handover_docs' && (this.handover.stage >= 3 || this.handover.carrierPlayerId)) continue;
      if (it.id === 'handover_tray' && this.handover.stage >= 3) continue;
      if (it.id === 'ventCrawl' && this.insideVent) continue;
      if (it.systemId && !this.insideVent) continue;
      if (!it.systemId && it.id !== 'ventHatch' && this.insideVent) continue;
      if (Math.abs((it.floor === 2 ? 4 : 0) - this.playerFloorY) > 1.8) continue;

      const d = it.pos.distanceTo(this.playerPos);
      if (d > it.radius) continue;
      const dir = it.pos.clone().sub(this.playerPos).normalize();
      const align = fwd.dot(dir);
      if (it.ryanNoteOnly && align < .89) continue;
      if (align < 0.56) continue;

      let score = d - align * 0.85;
      if (it.id === 'handover_tray' && carryingReviewed) score -= 0.9;
      if (it.id === 'handover_docs' && !this.handover.carrierPlayerId) score -= 0.6;
      if (score < bestScore) { bestScore = score; found = it; foundAlign = align; }
    }

    // Prioritize active handover tray / printed packet when directly aimed at so seated NPCs nearby never block filing!
    const directHandoverPriority = found && foundAlign >= 0.72 && (
      (found.id === 'handover_tray' && carryingReviewed) ||
      (found.id === 'handover_docs' && !this.handover.carrierPlayerId)
    );

    if (this.mode === 'day' && !directHandoverPriority) {
      const npc = this.charMgr.getNearestTalkableNPC(this.playerPos, fwd);
      if (npc) {
        return { kind: 'npc', npc, label: `[E] TALK TO ${npc.name} (${npc.def.dayRole})` };
      }
    }
    if (!found) return null;

    let label = found.name;
    if (found.id === 'bathDoor') {
      label = this.doors.bathClosed ? 'OPEN BATHROOM DOOR [E]' : 'CLOSE BATHROOM DOOR [E]';
    } else if (found.id === 'front_entrance_door') {
      label = this.doors.frontLocked
        ? 'FRONT ENTRANCE (LOCKED UNTIL DAWN) [E]'
        : 'FRONT ENTRANCE (UNLOCKED — WALK OUTSIDE) [E]';
    } else if (found.id === 'vault') {
      label = this.mp?.active
        ? 'SECURITY VAULT (SINGLE-PLAYER ONLY)'
        : (this.devUnlocked ? 'SECURITY VAULT (UNLOCKED) [E]' : 'SECURITY VAULT KEYPAD [E]');
    } else if (found.id === 'monitor' && this.mp?.active && this.mpPcOperatorId && this.mpPcOperatorId !== this.mp.localPlayerId) {
      label = `VIEW SECURITY PC (IN USE BY ${this.mpPcOperatorName.toUpperCase()}) [E]`;
    } else if (found.id === 'handover_tray') {
      const localId = this.mp?.active ? this.mp.localPlayerId : 'local';
      if (this.handover.carrierPlayerId !== localId) {
        label = 'HANDOVER INBOX TRAY (NEED PRINTED DOCS FROM 1F PRINTER) [E]';
      } else if (!this.handover.reviewed) {
        label = 'HANDOVER INBOX TRAY (REVIEW BUILD 4.8 ON PC FIRST) [E]';
      } else {
        label = "FILE UPDATE HANDOVER PACKET AT BAILEY'S DESK [E]";
      }
    } else if (found.systemId) {
      const sys = this.maintenance.systems[found.systemId];
      label += sys.broken ? ' [FAULT]' : ` [${Math.round(sys.health)}%]`;
    }
    return { kind: 'world', item: found, label };
  }

  _interactNearest() {
    const t = this.nearestTarget;
    if (!t || this.spectating) return;

    if (t.kind === 'npc') {
      if (this.mp?.active) {
        this.mp.sendInteract(t.npc.id, 'npc');
        return;
      }
      // Single-player Evening Update Handover briefing & acknowledgement with Bailey!
      if (t.npc.id === 'bailey' && this.mode === 'day') {
        if (this.handover.stage === 0) {
          this._openDialogue(`${t.npc.name} — ${t.npc.def.dayRole.toUpperCase()}`, EVENING_HANDOVER_META.briefing);
          return;
        }
        if (this.handover.stage >= 3 && !this.handover.acknowledged) {
          this.handover.acknowledged = true;
          this._syncHandoverUIAndWorld();
          this._openDialogue(`${t.npc.name} — ${t.npc.def.dayRole.toUpperCase()}`, EVENING_HANDOVER_META.acknowledgement);
          return;
        }
      }
      const line = t.npc.getNextDialogue();
      if (line) this._openDialogue(`${t.npc.name} — ${t.npc.def.dayRole.toUpperCase()}`, line);
      return;
    }

    const it = t.item;
    if (it.endingOnly) {
      if (this.mp?.active) {
        this.mp.sendInteract(it.id, 'world');
      } else {
        this.endings.handleInteraction(it.id);
      }
      return;
    }

    // === EVENING UPDATE HANDOVER PHYSICAL INTERACTIONS ===
    if (it.id === 'handover_docs' && this.mode === 'day') {
      if (this.mp?.active) {
        this.mp.sendInteract('handover_docs', 'world');
        return;
      }
      if (this.handover.stage < 3 && !this.handover.carrierPlayerId) {
        this.handover.carrierPlayerId = 'local';
        if (this.handover.stage < 1) this.handover.stage = 1;
        this.audio.playSwitchClick(1.1);
        this._syncHandoverUIAndWorld();
        this.showToast('UPDATE DOCUMENTS COLLECTED — REVIEW BUILD 4.8 ON A 1F WORKSTATION OR SECURITY DESK!');
      }
      return;
    }

    if (it.id === 'handover_terminal' && this.mode === 'day') {
      this._openSecurityComputer('update', 'handover_terminal');
      return;
    }

    if (it.id === 'handover_tray' && this.mode === 'day') {
      if (this.mp?.active) {
        this.mp.sendInteract('handover_tray', 'world');
        return;
      }
      if (this.handover.stage >= 3) return;
      if (this.handover.carrierPlayerId !== 'local') {
        this.showToast('COLLECT THE PRINTED DOCUMENTS AT THE 1F PRINTER FIRST!');
        return;
      }
      if (!this.handover.reviewed) {
        this.showToast('REVIEW DEEPWOKEN BUILD 4.8 ON A WORKSTATION OR WINDOWS XS FIRST!');
        return;
      }
      this.handover.stage = 3;
      this.handover.carrierPlayerId = null;
      this.handover.filedBy = 'You';
      this.saveFlags.handoverCompleted = true;
      this.audio.playRepairDone();
      this._syncHandoverUIAndWorld();
      this._saveProgress();
      this.showToast('EVENING UPDATE HANDOVER COMPLETE! REPORT BACK TO BAILEY!');
      return;
    }

    // === MULTIPLAYER AUTHORITATIVE ROUTING FOR ALL WORLD INTERACTIONS ===
    if (this.mp?.active) {
      if (it.id === 'vault') {
        this.showToast('DEVELOPER TEST LAB IS SINGLE-PLAYER ONLY');
        return;
      }
      if (it.id === 'front_entrance_door') {
        this.audio.playSwitchClick(0.65);
        this.showToast(this.doors.frontLocked
          ? 'FRONT ENTRANCE SEALED FOR OVERNIGHT SECURITY'
          : 'FRONT ENTRANCE DOORS ARE OPEN — WALK OUTSIDE TO THE PARKING LOT');
        return;
      }
      if (it.id === 'monitor') {
        this._openSecurityComputer(null, 'monitor');
        return;
      }
      if (it.id === 'ventCrawl') {
        if (this.doors.ventClosed && this.mode === 'night') {
          this.showToast('WEST VENT HATCH IS SEALED — OPEN IT FIRST');
        } else {
          this.playerPos.x = -16.8;
          this.playerPos.z = -0.9;
          this.playerFloorY = 0.0;
          this.insideVent = true;
          this.yaw = Math.PI / 2;
          this.audio.playVentCrawl(0, 0, true);
          this.mp.sendMove(this.playerPos.x, this.playerPos.z, this.yaw, this.pitch);
          this.showToast('ENTERED 1F MAINTENANCE VENT');
        }
        return;
      }
      if (it.id === 'fuseBox') {
        this.mp.sendRepairRequest('start', 'OFFICE_FUSES');
        return;
      }
      if (it.systemId) {
        this.mp.sendRepairRequest('start', it.systemId);
        return;
      }
      this.mp.sendInteract(it.id, 'world');
      return;
    }

    // RYAN THOMAS'S PHYSICAL OUTSIDE NOTE (Strictly sets `ryanThomasNoteFound = true` ONLY when actually inspected!)
    if (it.id === 'ryan_outside_note' && it.storyData) {
      if (this.devTestActive || this._findNearestTarget()?.item !== it) return;
      const d = it.storyData;
      const firstFind = !this.ryanThomasNoteFound;
      this.ryanThomasNoteFound = true;
      this.discoveredClues.add(d.id);
      this.winXS?.syncStoryEmails(this.currentNight, true);
      this._openDialogue(`${d.title} (${d.location})`, d.text);
      if (firstFind) {
        addEvidence(this, d.id);
        this._saveProgress();
      }
      return;
    }

    // NIGHTLY MAIN ENVIRONMENTAL LORE CLUE (1 per Night across Nights 1–5)
    if (it.loreClue) {
      const c = it.loreClue;
      const isNew = !this.discoveredClues.has(c.id);
      this.discoveredClues.add(c.id);
      this._openDialogue(`${c.title} (${c.location})`, c.text);
      if (isNew) {
        addEvidence(this, c.id);
        this._saveProgress();
      }
      return;
    }

    if (it.inspectData) {
      const d = it.inspectData;
      const isNew = !this.discoveredClues.has(d.id);
      this.discoveredClues.add(d.id);
      this._openDialogue(`${d.title} (${d.location})`, d.text);
      if (isNew) {
        addEvidence(this, d.id);
        this._saveProgress();
      }
      return;
    }

    if (it.id === 'front_entrance_door') {
      if (this.doors.frontLocked) {
        this.audio.playSwitchClick(0.65);
        this.showToast('FRONT ENTRANCE SEALED FOR OVERNIGHT SECURITY');
      } else {
        this.showToast('FRONT ENTRANCE DOORS ARE OPEN — WALK STRAIGHT OUTSIDE TO THE PARKING LOT');
      }
      return;
    }

    if (it.id === 'vault') this._openVaultModal();
    else if (it.id === 'bathDoor') this.bus.dispatch('TOGGLE_BATH_DOOR');
    else if (it.id === 'monitor') this._openSecurityComputer(null);
    else if (it.id === 'cooler') this.bus.dispatch('TOGGLE_COOLER');
    else if (it.id === 'officeLight') this.bus.dispatch('TOGGLE_OFFICE_LIGHT');
    else if (it.id === 'northDoor') this.bus.dispatch('TOGGLE_DOOR', { side: 'north' });
    else if (it.id === 'eastDoor') this.bus.dispatch('TOGGLE_DOOR', { side: 'east' });
    else if (it.id === 'northLight') this.bus.dispatch('TOGGLE_DOOR_LIGHT', { side: 'north' });
    else if (it.id === 'eastLight') this.bus.dispatch('TOGGLE_DOOR_LIGHT', { side: 'east' });
    else if (it.id === 'ventHatch') this.bus.dispatch('TOGGLE_VENT_HATCH');
    else if (it.id === 'ventCrawl') {
      if (this.doors.ventClosed && this.mode === 'night') {
        this.showToast('WEST VENT HATCH IS SEALED — OPEN IT FIRST');
      } else {
        this.playerPos.x = -16.8;
        this.playerPos.z = -0.9;
        this.playerFloorY = 0.0;
        this.insideVent = true;
        this.yaw = Math.PI / 2;
        this.audio.playVentCrawl(0, 0, true);
        this.showToast(this.devTestActive ? 'ENTERED 1F VENT DUCT (DEV SAFE MODE)' : 'ENTERED 1F MAINTENANCE VENT');
      }
    } else if (it.id === 'fuseBox') {
      if (this.maintenance.openRepair('OFFICE_FUSES')) this._exitLockSafe();
    } else if (it.systemId) {
      if (this.maintenance.openRepair(it.systemId)) this._exitLockSafe();
    }
  }

  _triggerVentStrobe() {
    if (this.devTestActive || this.spectating) return;
    if (this.mp?.active) {
      if (this.strobeCooldown > 0) {
        this.showToast(`STROBE RECHARGING (${Math.ceil(this.strobeCooldown)}s)`);
        return;
      }
      this.mp.sendVentStrobe();
      return;
    }
    const budgeeInVent = this.charMgr.enragedBudgee.active && this.charMgr.enragedBudgee.phase === 'vent_rush';
    if (!this.insideVent && !budgeeInVent) {
      this.showToast('VENT STROBE ACTIVATES INSIDE THE 1F DUCTS (OR FACING WEST VENT DURING BUDGEE RUSH)');
      return;
    }
    if (this.strobeCooldown > 0) {
      this.showToast(`STROBE RECHARGING (${Math.ceil(this.strobeCooldown)}s)`);
      return;
    }
    this.strobeCooldown = GAME_CONFIG.STROBE_COOLDOWN;
    this.strobeFlash = GAME_CONFIG.STROBE_DURATION;
    this.audio.playStrobeZap();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.playerCam.quaternion);
    if (!this.charMgr.triggerStrobeCone(this.playerPos, fwd)) {
      this.showToast('STROBE FIRED — SHAFT CLEAR');
    }
  }

  // =========================================================================
  // PLAYER MOVEMENT (1F + 2F + GRAND STAIRCASE + VENTS | OR SMOOTH FREECAM!)
  // =========================================================================
  _updateFreecam(dt) {
    if (!this._isAnyModalOpen()) {
      if (this.keys.ArrowLeft)  this.yaw += dt * 2.1;
      if (this.keys.ArrowRight) this.yaw -= dt * 2.1;
      if (this.keys.ArrowUp)    this.pitch = Math.min(1.48, this.pitch + dt * 1.6);
      if (this.keys.ArrowDown)  this.pitch = Math.max(-1.48, this.pitch - dt * 1.6);
    }

    this.playerCam.rotation.set(this.pitch, this.yaw, 0);

    const targetVel = new THREE.Vector3();
    if (!this._isAnyModalOpen()) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.playerCam.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.playerCam.quaternion);
      const move = new THREE.Vector3();

      if (this.keys.KeyW) move.add(fwd);
      if (this.keys.KeyS) move.sub(fwd);
      if (this.keys.KeyD) move.add(right);
      if (this.keys.KeyA) move.sub(right);
      if (this.keys.Space || this.keys.KeyQ) move.y += 1;
      if (this.keys.ShiftLeft || this.keys.ShiftRight || this.keys.ControlLeft || this.keys.KeyZ) move.y -= 1;

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(this.freecamSpeed);
        targetVel.copy(move);
      }
    }

    this.freecamVel.lerp(targetVel, Math.min(1, dt * 11.0));
    this.playerPos.addScaledVector(this.freecamVel, dt);

    this.playerPos.x = Math.max(-28, Math.min(26, this.playerPos.x));
    this.playerPos.y = Math.max(-2,  Math.min(18, this.playerPos.y));
    this.playerPos.z = Math.max(-24, Math.min(22, this.playerPos.z));

    this.playerFloor = this.playerPos.y >= 3.2 ? 2 : 1;
    this.playerFloorY = this.playerFloor === 2 ? GAME_CONFIG.FLOOR2_Y : GAME_CONFIG.FLOOR1_Y;
    this.insideVent = false;

    this.playerCam.position.copy(this.playerPos);
    this.flashlight.intensity = 0;

    $('prompt').classList.add('hidden');
    $('crosshair').classList.remove('active');
    this.nearestTarget = null;
  }

  _updatePlayer(dt) {
    if (this.devTestActive && this.freecamActive) {
      this._updateFreecam(dt);
      return;
    }

    if (!this._isAnyModalOpen() && !this.dialogueOpen) {
      if (this.keys.ArrowLeft)  this.yaw += dt * 1.9;
      if (this.keys.ArrowRight) this.yaw -= dt * 1.9;
    }

    const canWalk = !this._isAnyModalOpen() && !this.dialogueOpen;
    let moving = false;

    if (canWalk) {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const move = new THREE.Vector3();
      if (this.keys.KeyW) move.add(fwd);
      if (this.keys.KeyS) move.sub(fwd);
      if (this.keys.KeyD) move.add(right);
      if (this.keys.KeyA) move.sub(right);

      if (move.lengthSq() > 0) {
        moving = true;
        move.normalize();
        const baseSpd = this.insideVent
          ? GAME_CONFIG.CRAWL_SPEED
          : ((this.mode === 'day' || this.devTestActive) ? GAME_CONFIG.DAY_WALK_SPEED : GAME_CONFIG.WALK_SPEED);
        const heatSlow = (this.mode === 'night' && !this.devTestActive && this.temperature >= GAME_CONFIG.TEMP_DANGER) ? 0.80 : 1.0;
        const spd = baseSpd * heatSlow;

        const nextX = this.playerPos.x + move.x * spd * dt;
        const nextZ = this.playerPos.z + move.z * spd * dt;
        const activeDoors = this.mode === 'day'
          ? { northClosed: false, eastClosed: false, ventClosed: false, bathClosed: this.doors.bathClosed }
          : this.doors;

        const res = this.world.resolvePlayerPosition(this.playerPos.x, this.playerFloorY, this.playerPos.z, nextX, nextZ, activeDoors);
        const movedDist = Math.hypot(res.x - this.playerPos.x, res.z - this.playerPos.z);

        if (res.insideVent !== this.insideVent) {
          this.insideVent = res.insideVent;
          this.audio.playVentCrawl(0, 0, true);
          this.showToast(this.insideVent ? 'ENTERED 1F MAINTENANCE VENT' : 'EXITED INTO SECURITY OFFICE');
        }

        this.playerPos.x = res.x;
        this.playerPos.z = res.z;
        this.playerFloorY = res.floorY;
        this.playerFloor = res.floor;

        if (movedDist > 0.001) {
          this.bobPhase += dt * (this.insideVent ? 9.5 : 8.5);
          this.stepDistAccum += movedDist;
          if (this.stepDistAccum >= (this.insideVent ? 0.72 : 1.25)) {
            this.stepDistAccum = 0;
            if (this.insideVent) this.audio.playVentCrawl(0, 0, true);
          }
        }
      }
    }

    const eyeOffset = this.insideVent ? GAME_CONFIG.VENT_EYE_HEIGHT : GAME_CONFIG.EYE_HEIGHT;
    const targetEyeY = this.playerFloorY + eyeOffset;
    this.playerPos.y += (targetEyeY - this.playerPos.y) * Math.min(1, dt * 12.0);

    const bobY = moving ? Math.sin(this.bobPhase) * 0.03 : 0;
    let sx = 0, sy = 0;
    if (!this.devTestActive && this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      sx = (Math.random() - 0.5) * this.shakeAmp;
      sy = (Math.random() - 0.5) * this.shakeAmp;
    }

    this.playerCam.position.set(this.playerPos.x + sx, this.playerPos.y + bobY + sy, this.playerPos.z);
    this.playerCam.rotation.set(this.pitch, this.yaw, 0);

    const inNight1SafeHall = (this.mode === 'night' && this.currentNight === 1 && !this.doors.frontLocked && (this.playerPos.x > -6.4 || this.playerPos.z > 6.5));
    const useLight = !this.devTestActive && (this.insideVent || inNight1SafeHall || this.phase === 'ending');
    if (useLight) {
      this.flashlight.position.copy(this.playerCam.position);
      const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.playerCam.quaternion);
      this.flashlightTarget.position.copy(this.playerCam.position).add(lookDir.multiplyScalar(5));
      this.flashlight.intensity = this.strobeFlash > 0 ? 45.0 : (this.insideVent ? 9.0 : 12.0);
    } else {
      this.flashlight.intensity = 0;
    }

    this.strobeCooldown = Math.max(0, this.strobeCooldown - dt);
    this.strobeFlash = Math.max(0, this.strobeFlash - dt);

    if (canWalk) {
      this.nearestTarget = this._findNearestTarget();
      const promptEl = $('prompt');
      const crossEl = $('crosshair');
      if (this.nearestTarget) {
        promptEl.textContent = this.nearestTarget.label;
        promptEl.classList.remove('hidden');
        crossEl.classList.add('active');
      } else {
        promptEl.classList.add('hidden');
        crossEl.classList.remove('active');
      }
    } else {
      $('prompt').classList.add('hidden');
      $('crosshair').classList.remove('active');
    }
  }

  _updateNightTempAndClock(dt) {
    this.nightSeconds += dt;

    if (this.devTestActive) {
      if (this.nightSeconds >= OFFICE.nightSeconds) this.nightSeconds = 0;
      this.temperature = GAME_CONFIG.TEMP_START;
      return;
    }

    const sys = this.maintenance.systems;
    const openDoors = (this.doors.northClosed ? 0 : 1) + (this.doors.eastClosed ? 0 : 1);
    const closedDoors = 2 - openDoors;

    const fanEff = sys.WEST_FAN.broken ? 0.15 : (0.45 + 0.55 * (sys.WEST_FAN.health / 100));
    const valveEff = sys.AIR_VALVE.broken ? 0.20 : (0.50 + 0.50 * (sys.AIR_VALVE.health / 100));
    const ventEff = fanEff * valveEff;

    let dT = 0.17 + closedDoors * 0.24 + (this.doors.ventClosed ? 0.16 : 0) + (this.officeLightOn ? 0.05 : 0);
    if (sys.AIR_VALVE.broken) dT += 0.18;
    dT -= openDoors * (0.19 * ventEff) + 0.13 * ventEff;
    if (this.coolerOn && !sys.COOLER_COIL.broken) {
      dT -= 1.08 * (0.40 + 0.60 * (sys.COOLER_COIL.health / 100));
    }

    this.temperature = Math.max(GAME_CONFIG.TEMP_MIN, Math.min(75, this.temperature + dT * dt));

    if (this.temperature >= GAME_CONFIG.TEMP_DANGER) {
      this.heatAlarmTimer -= dt;
      if (this.heatAlarmTimer <= 0) {
        this.heatAlarmTimer = this.temperature >= GAME_CONFIG.TEMP_CRITICAL ? 0.85 : 2.1;
        this.audio.playAlarmBeep();
      }
    }

    if (this.temperature >= GAME_CONFIG.TEMP_LETHAL) {
      this._endGame(
        false,
        'HEATSTROKE (70°C)',
        'The 1F Security Office overheated and you collapsed.',
        'Open North/East Security Doors when hallways are clear, fix the West Fan & Rear Valve in the 1F vents, and pulse the Cooler briefly without letting Davud rush you.'
      );
      return;
    }

    if (this.nightSeconds >= OFFICE.nightSeconds) {
      if (!this.preview) clearOffice();
      this.audio.playSixAMChime();
      const completedNight = this.currentNight;
      this.completedNights.add(completedNight);

      if (completedNight >= 5) {
        // NIGHT 5 6:00 AM -> LAUNCH FINAL DECISION / ENDING FLOW!
        this._saveProgress({
          currentNight: 5,
          completedNights: Array.from(this.completedNights),
          lastShift: 'night',
          openingCompleted: true,
        });
        this.openNight5EndingChoice();
        return;
      }

      this.currentNight = Math.min(5, completedNight + 1);
      this.winXS?.syncStoryEmails(this.currentNight, this.ryanThomasNoteFound);
      this._saveProgress({
        currentNight: this.currentNight,
        completedNights: Array.from(this.completedNights),
        lastShift: 'day',
        openingCompleted: true,
      });

      const introNote = completedNight === 1
        ? 'Night 1 was an introductory shift—no hostile attacks occurred. Tomorrow night, the real threats begin.'
        : `Night ${completedNight} complete. Check the Evening Shift before Night ${this.currentNight}—the team is changing.`;
      const tipNote = `Your progression has been saved for Night ${this.currentNight}.`;

      this._endGame(
        true,
        `6 AM — NIGHT ${completedNight} SURVIVED`,
        introNote,
        tipNote
      );
    }
  }

  // =========================================================================
  // SIMPLIFIED HOUR-ONLY CLOCK DISPLAY (7 PM, 8 PM, 12 AM, 1 AM .. 6 AM)
  // =========================================================================
  _formatNightClock(sec) {
    const duration = this.mp?.active ? GAME_CONFIG.NIGHT_DURATION_SECONDS : OFFICE.nightSeconds;
    const hr = Math.min(6, Math.floor(sec * 6 / duration));
    return `${hr === 0 ? 12 : hr} AM`;
  }

  _formatDayClock(totalMins) {
    const m = Math.floor(totalMins) % (24 * 60);
    const h24 = Math.floor(m / 60);
    const suf = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12} ${suf}`;
  }

  _setHudText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  _updateHUD(dt) {
    const tasks = this.mp.active && this.mode === 'night' ? this.teamTasks : null;
    if (this.lastTasks !== tasks) {
      this.lastTasks = tasks;
      this.world.props.mainFuse.visible = Boolean(tasks);
      for (const [id, screen] of Object.entries(this.world.props.taskScreens || {})) {
        screen.visible = !tasks || tasks.includes(id);
      }
    }
    updateGuidance(this);
    if (this.devTestActive && this.freecamActive) {
      this._setHudText($('hudLocation'), `FREECAM (${this.playerFloor}F · X:${this.playerPos.x.toFixed(1)} Y:${this.playerPos.y.toFixed(1)} Z:${this.playerPos.z.toFixed(1)})`);
    } else {
      this._setHudText($('hudLocation'), this.world.getPlayerLocationName(this.playerPos.x, this.playerFloorY, this.playerPos.z));
    }

    if (this.mode === 'day') {
      const clk = this._formatDayClock(this.dayMinutes);
      this._setHudText($('hudClock'), clk);
      this.winXS?.updateClock(clk);
      this._setHudText($('hudClues'), String(this.evidence.length));
    } else if (this.devTestActive) {
      const clk = this._formatNightClock(this.nightSeconds);
      this._setHudText($('hudClock'), clk);
      this.winXS?.updateClock(clk);
      this.devTableAccum += dt;
      if (this.devTableAccum >= 0.25) {
        this.devTableAccum = 0;
        this._refreshDevAiTable();
      }
    } else {
      const clk = this._formatNightClock(this.nightSeconds);
      this._setHudText($('hudClock'), clk);
      this.winXS?.updateClock(clk);

      const tVal = Math.round(this.temperature);
      const tEl = $('hudTemp');
      this._setHudText(tEl, `${tVal}°C`);
      const tempClass = tVal >= GAME_CONFIG.TEMP_DANGER ? 'status-bad' : tVal >= GAME_CONFIG.TEMP_WARN ? 'status-warn' : 'status-ok';

      if (tEl.className !== tempClass) tEl.className = tempClass;
      const cEl = $('hudCooler');
      this._setHudText(cEl, this.coolerOn ? (this.maintenance.systems.COOLER_COIL.broken ? 'FAULT' : 'ON') : 'OFF');
      const coolerClass = this.coolerOn ? (this.maintenance.systems.COOLER_COIL.broken ? 'status-bad' : 'status-ok') : '';

      if (cEl.className !== coolerClass) cEl.className = coolerClass;
      const strip = $('hudSysStrip');
      const ids = Object.keys(SYSTEM_DEFS);
      if (strip.children.length !== ids.length) {
        strip.innerHTML = ids.map(id => `<span class="sys-pill ok" data-sys="${id}">${SYSTEM_DEFS[id].shortLabel}</span>`).join('');
      }
      for (const el of strip.children) {
        const sys = this.maintenance.systems[el.dataset.sys];
        if (!sys) continue;
        const status = 'sys-pill ' + (sys.broken ? 'bad' : sys.health < 45 ? 'warn' : 'ok');
        if (el.className !== status) el.className = status;
      }
    }

    const strobeEl = $('strobeHud');
    const budgeeVentRush = this.charMgr.enragedBudgee.active && this.charMgr.enragedBudgee.phase === 'vent_rush';
    const showStrobe = (this.insideVent || budgeeVentRush) && !this.devTestActive;
    strobeEl.classList.toggle('hidden', !showStrobe);
    if (showStrobe) {
      strobeEl.textContent = this.strobeCooldown > 0
        ? `VENT STROBE: RECHARGING (${Math.ceil(this.strobeCooldown)}s)`
        : (budgeeVentRush ? '[F] FLASH WEST VENT TO REPEL BUDGEE!' : '[F] VENT FLASH STROBE: READY');
      strobeEl.classList.toggle('cooling', this.strobeCooldown > 0);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) $('toast').textContent = '';
    }
  }

  _triggerJumpscare(agent, reason) {
    if (this.devTestActive || this.preview) {
      this._endGame(false, 'DEV · SIMULATED CAPTURE', agent.name + ' · ' + reason, 'No campaign data changed.');
      return;
    }
    if (this.phase === 'jumpscare' || this.phase === 'gameover') return;
    this.phase = 'jumpscare';
    this.tabMenuOpen = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    this.mapOpen = false;
    this.vaultOpen = false;
    this._exitLockSafe();

    $('hud').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('vaultModal').classList.add('hidden');

    this.jumpscare.active = true;
    this.jumpscare.agent = agent;
    this.jumpscare.reason = reason;
    this.jumpscare.timer = 0;
    agent.state = 'jumpscare';

    const faceSrc = JUMPSCARE_FACES[agent.id] || JUMPSCARE_FACES.shorn;
    const imgEl = $('jumpscareImg');
    imgEl.src = faceSrc;
    imgEl.style.transform = 'scale(1.04) translate(0px, 0px)';
    imgEl.style.filter = 'contrast(1.15) brightness(1.05)';
    $('jumpscareOverlay').classList.remove('hidden');

    this.audio.playJumpscare(agent.def.jumpscare?.pitchHz || 165);
  }

  _updateJumpscare(dt) {
    const js = this.jumpscare;
    js.timer += dt;

    const imgEl = $('jumpscareImg');
    const jx = ((Math.random() - 0.5) * 28).toFixed(1);
    const jy = ((Math.random() - 0.5) * 22).toFixed(1);
    const sc = (1.05 + Math.random() * 0.05).toFixed(3);
    const flashBright = Math.sin(js.timer * 52) > 0.55 ? 1.32 : 0.96;
    imgEl.style.transform = `scale(${sc}) translate(${jx}px, ${jy}px)`;
    imgEl.style.filter = `contrast(1.22) brightness(${flashBright})`;

    if (js.timer >= js.duration) {
      $('jumpscareOverlay').classList.add('hidden');
      imgEl.style.transform = '';
      imgEl.style.filter = '';
      if (this.outageResult) {
        const result = this.outageResult;
        this.outageResult = null;
        this._endGame(false, result.title, result.summary, result.tip);
        return;
      }
      if (this.mp?.active && js.mpSpectateAfter) {
        this._enterSpectatorMode();
        return;
      }
      if (this.mp?.active) {
        // Wait for authoritative server game:over event when last survivor falls!
        js.active = false;
        return;
      }
      const a = js.agent;
      this._endGame(
        false,
        `CAUGHT BY ${a.name}`,
        `${a.name} (${a.def.nightRole}) — ${js.reason}`,
        a.def.jumpscare?.tip || 'Monitor both 1F & 2F cameras on the Security Desk PC and seal doors in time.'
      );
    }
  }

  _endGame(win, title, summary, tip) {
    if (!this.preview && !this.devTestActive && !this.mp.active) clearOffice();
    this.phase = 'gameover';
    this.tabMenuOpen = false;
    this.winXS?.close(true);
    this.cameraSys.close();
    this.maintenance.closeMinigame();
    this.mapOpen = false;
    this.vaultOpen = false;
    this._exitLockSafe();
    this._syncDevUnlockedUI();

    $('jumpscareOverlay').classList.add('hidden');
    $('tabMenuModal').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('repairPanel').classList.add('hidden');
    $('mapModal').classList.add('hidden');
    $('vaultModal').classList.add('hidden');

    $('endTitle').textContent = title;
    $('endTitle').style.color = win ? '#8cf094' : '#ff6b60';
    $('endTime').textContent = `TIME REACHED: ${this._formatNightClock(this.nightSeconds)}`;
    $('endSummary').textContent = summary;
    $('endTip').textContent = `SURVIVAL NOTE: ${tip}`;
    $('restartBtn').textContent = win ? `START NIGHT ${this.currentNight}` : `RETRY NIGHT ${this.currentNight}`;
    $('tryDayBtn').classList.toggle('hidden', !!this.preview || this.devTestActive);
    $('tryDayBtn').textContent = win ? `EVENING SHIFT (NIGHT ${this.currentNight})` : 'EVENING SHIFT';
    $('gameover').classList.remove('hidden');
  }

  _getSharedState() {
    return {
      mode: this.mode,
      currentNight: this.currentNight,
      endingMode: this.phase === 'ending',
      devUnlocked: this.devUnlocked,
      devTestActive: this.devTestActive,
      pcActive: Boolean(this.winXS?.isOpen),
      playerFloor: this.playerFloor,
      playerZ: this.playerPos.z,
      playerOutside: this.playerPos.z > 10.65 && this.playerFloorY < 1.0,
      nightSeconds: this.nightSeconds,
      temperature: this.temperature,
      coolerOn: this.coolerOn,
      officeLightOn: this.officeLightOn,
      insideVent: this.insideVent,
      doors: this.doors,
      systems: this.maintenance.systems,
      agents: this.charMgr.agents,
      activeCamCode: this.cameraSys.getActiveCode(),
      rohanNear: this.mode === 'night' && !this.devTestActive && this.phase === 'playing' && this.charMgr.isRohanNearOffice(),
    };
  }

  // =========================================================================
  // MAIN ANIMATION LOOP
  // =========================================================================
  _animate(frameTime) {
    requestAnimationFrame(time => this._animate(time));

    // Limit both animation updates and rendering. Keep menu screens at 30 FPS
    // even on high refresh monitors; the simulation uses the time since its
    // last update, so skipped display frames do not slow the game clock.
    if (Number.isFinite(frameTime)) {
      const idle = this.phase === 'menu' || this.phase === 'gameover' || this.phase === 'ending_screen';
      const interval = 1000 / (idle ? 30 : this.frameLimit);
      if (this.nextFrameAt === null || frameTime - this.nextFrameAt > interval) {
        this.nextFrameAt = frameTime;
      }
      if (frameTime + 2 < this.nextFrameAt) return;
      this.nextFrameAt += interval;
    }

    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.mp.active && !this.mp.connected && this.phase !== 'menu') return;
    this.elapsed += dt;
    this.audio.updateMusic(dt);
    const shared = this._getSharedState();
    const hidePower = this.phase !== 'playing' || this.mode !== 'night' || this.tabMenuOpen;
    if ($('officePower').hidden !== hidePower) $('officePower').hidden = hidePower;
    const hideNotice = this.phase !== 'playing' || this.elapsed >= this.noticeUntil || this.tabMenuOpen;
    if ($('fieldNotice').hidden !== hideNotice) $('fieldNotice').hidden = hideNotice;
    if (this.phase === 'blackout') {
      tickBlackout(this, dt);
      return;
    }

    // === FNAF-INSPIRED MINIMALIST SHORN MAIN MENU ===
    if (this.phase === 'menu') {
      this._updateMenuStage(dt);
      return;
    }

    // === 90-SECOND OPENING SEQUENCE: INTERACTIVE FOREST DRIVE (0:00 – 1:15) ===
    if (this.phase === 'opening_drive') {
      if (this.mp?.active) {
        if (this.mp.isHost()) {
          const res = this.openingSeq.update(dt, this.audio, this.tabMenuOpen ? {} : this.keys);
          this.mp.sendDriveUpdate(this.openingSeq.getNetworkDriveState(), false);
          if (res.finished) {
            this._finishOpeningDrive();
            return;
          }
        } else if (this.mpPendingDrive) {
          this.openingSeq.applyNetworkDriveState(this.mpPendingDrive, dt, this.audio);
        }
        $('openingCaption').textContent = this.openingSeq.getPhaseCaption();
        const subEl = $('openingSubStatus');
        if (subEl) {
          subEl.textContent = this.mp.isHost()
            ? (this.openingSeq.engineOff ? 'PARKED · IGNITION OFF' : (this.openingSeq.inPark ? 'SHIFTED TO PARK' : 'DRIVER (HOST)'))
            : 'PASSENGER SEAT — FREE LOOK';
        }
        this._setSceneFade(this.openingSeq.fadeAlpha);
      } else if (!this.tabMenuOpen) {
        const res = this.openingSeq.update(dt, this.audio, this.keys);
        $('openingCaption').textContent = this.openingSeq.getPhaseCaption();
        const subEl = $('openingSubStatus');
        if (subEl) {
          subEl.textContent = this.openingSeq.engineOff
            ? 'PARKED · IGNITION OFF'
            : (this.openingSeq.inPark ? 'SHIFTED TO PARK' : '');
        }
        this._setSceneFade(this.openingSeq.fadeAlpha);
        if (res.finished) {
          this._finishOpeningDrive();
          return;
        }
      }
      this.pipeline.render(this.openingSeq.scene, this.openingSeq.camera, {
        time: this.elapsed,
        dayMode: false,
        cctv: false,
        tint: [0.90, 0.96, 1.08],
        staticLevel: 0.030,
      });
      return;
    }

    // === EVENING -> NIGHT SHIFT CHRISTMAS HAT REMOVAL TRANSITION (~2.35s) ===
    if (this.phase === 'hat_transition') {
      this.hatTransition.elapsed += dt;
      const p = Math.min(1, this.hatTransition.elapsed / this.hatTransition.duration);
      this.charMgr.updateHatRemovalTransition(p, this.elapsed, this.playerPos);
      this.world.update(dt, this.elapsed, shared);
      if (this.mp?.active) this.mp.updateRemoteAvatars(dt, this.elapsed, this.playerCam.position);
      if (p > 0.70) this._setSceneFade((p - 0.70) / 0.30);

      this.pipeline.render(this.scene, this.playerCam, { time: this.elapsed, dayMode: true });
      if (p >= 1.0 && !this.mp?.active) {
        this.hatTransition.active = false;
        this.startNightShift();
      }
      return;
    }

    if (this.phase === 'gameover' || this.phase === 'ending_screen') {
      this.pipeline.render(this.scene, this.playerCam, { time: this.elapsed, dayMode: this.world.isDayMode });
      return;
    }

    // === NIGHT 5 INTERACTIVE + CINEMATIC ENDINGS ("SHORN ESCAPES" & "THE BRIDGE") ===
    if (this.phase === 'ending') {
      if (this.endingChoiceOpen) {
        this.pipeline.render(this.scene, this.playerCam, { time: this.elapsed, dayMode: false });
        return;
      }

      const objEl = $('endingObjectiveHud');
      if (objEl) objEl.textContent = this.endings.getObjectiveText();

      if (this.endings.isUsingOpeningRenderer()) {
        // GOOD ENDING ("THE BRIDGE") — Return Drive & Playable Burning Bridge Confrontation!
        let res;
        if (this.mp?.active && !this.mp.isHost()) {
          if (this.mpPendingDrive) {
            this.openingSeq.applyNetworkDriveState(this.mpPendingDrive, dt, this.audio);
          }
          res = {
            fadeAlpha: this.openingSeq.fadeAlpha || 0,
          };
        } else {
          res = this.endings.update(dt, this.elapsed, null, this.keys);
          if (this.mp?.active && this.mp.isHost()) {
            this.mp.sendDriveUpdate({
              ...this.openingSeq.getNetworkDriveState(),
              returnMode: true,
              bridgePhase: this.openingSeq.bridgePhase,
              bridgeBurnT: this.openingSeq.bridgeBurnT,
              finished: Boolean(res?.finished),
            }, Boolean(res?.finished));
          }
        }
        this._setSceneFade(res?.fadeAlpha || 0);
        $('hud').classList.add('hidden');
        $('prompt').classList.add('hidden');
        if (this.phase === 'ending') {
          const camera = this.openingSeq.chase?.renderMirror(this.renderer) || this.openingSeq.camera;
          this.pipeline.render(this.openingSeq.scene, camera, {
            time: this.elapsed,
            dayMode: false,
            cctv: false,
            tint: [0.92, 0.96, 1.06],
            staticLevel: 0.032,
          });
        }
        return;
      }

      // Playable 1st-person collection / exit OR scripted evacuation w/ free-look!
      if (this.endings.isControllingPlayerPos()) {
        const proxy = { x: this.playerPos.x, floorY: this.playerFloorY, z: this.playerPos.z, yaw: this.yaw };
        const res = this.endings.update(dt, this.elapsed, proxy, this.keys);
        this.playerPos.set(proxy.x, proxy.floorY + GAME_CONFIG.EYE_HEIGHT, proxy.z);
        this.playerFloorY = proxy.floorY;
        this.yaw = proxy.yaw;
        this.playerCam.position.copy(this.playerPos);
        this.playerCam.rotation.set(this.pitch, this.yaw, 0);
        this._setSceneFade(res?.fadeAlpha || 0);
        $('prompt')?.classList.add('hidden');
      } else {
        this._updatePlayer(dt);
        if (this.mp?.active) {
          this.mp.sendMove(this.playerPos.x, this.playerPos.z, this.yaw, this.pitch);
        } else {
          this.endings.update(dt, this.elapsed, null, this.keys);
        }
      }

      if (this.mp?.active) {
        this.mp.updateRemoteAvatars(dt, this.elapsed, this.playerCam.position);
      }
      this.world.update(dt, this.elapsed, this._getSharedState());
      const locEl = $('hudLocation');
      if (locEl) locEl.textContent = this.world.getPlayerLocationName(this.playerPos.x, this.playerFloorY, this.playerPos.z);
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) $('toast').textContent = '';
      }
      if (this.phase === 'ending') {
        this.pipeline.render(this.scene, this.playerCam, {
          time: this.elapsed,
          dayMode: false,
          cctv: false,
          staticLevel: this.endings.stage === 'burn_cinematic' ? 0.045 : 0.015,
        });
      }
      return;
    }

    if (this.phase === 'jumpscare') {
      this._updateJumpscare(dt);
      this.pipeline.render(this.scene, this.playerCam, {
        time: this.elapsed,
        staticLevel: 0.22,
        flash: Math.sin(this.jumpscare.timer * 48) > 0.72 ? 0.10 : 0,
      });
      return;
    }

    // === PLAYING (EVENING SHIFT, NIGHT SHIFT, OR DEVELOPER TESTING MODE) ===
    // Pause player/world step ONLY in single-player while TAB system menu is open!
    if (this.tabMenuOpen && !this.mp?.active) {
      this.pipeline.render(this.scene, this.playerCam, {
        time: this.elapsed,
        cctv: false,
        dayMode: this.mode === 'day' || this.devTestActive,
      });
      return;
    }

    // === MULTIPLAYER AUTHORITATIVE PLAYING LOOP ===
    if (this.mp?.active) {
      if (this.spectating) {
        this._updateSpectatorCamera(dt);
      } else {
        this._updatePlayer(dt);
        this.mp.sendMove(this.playerPos.x, this.playerPos.z, this.yaw, this.pitch);
        if (this.fpDocRig && this.fpDocRig.visible) {
          this.fpDocRig.position.y = -0.34 + Math.sin(this.bobPhase) * 0.012;
        }
      }

      if (this.maintenance.activeMinigame) {
        this.maintenance._tickMinigame(dt);
      }

      const cctvActiveMp = (this.winXS.isCameraAppActive() && this.cameraSys.isOpen) ||
        (this.spectating && this.spectateCCTV && this.mode === 'night');
      const calmRenderMp = this.mode === 'day';
      const feed = this.cameraSys.update(dt, this.elapsed, !calmRenderMp && this.maintenance.systems.WIRING.broken);
      this.mp.updateView(cctvActiveMp ? feed.camera : this.playerCam);
      const hideAvatarId = (this.spectating && !this.spectateCCTV) ? this.spectateTargetId : null;
      this.mp.updateRemoteAvatars(dt, this.elapsed, this.playerCam.position, hideAvatarId);

      if (this.mpNetNpcs) {
        this.charMgr.applyNetworkState(this.mpNetNpcs, this.mpNetWorkers, this.mpNetBudgee, dt, this.elapsed, this.mode, this.currentNight, this.mp.inView);
      }
      this.world.update(dt, this.elapsed, this._getSharedState());

      if (this.mode === 'day') {
        if (this.sceneFadeAlpha > 0) this._setSceneFade(this.sceneFadeAlpha - dt * 0.9);
        this.audio.updateAmbience(dt, { dayMode: true, insideVent: this.insideVent });
        const introSpeaking = greeting(this, dt);
        this.audio.setMusicDuck(this.dialogueOpen || introSpeaking);
      } else {
        const hTension = Math.max(0, (this.temperature - GAME_CONFIG.TEMP_WARN) / (GAME_CONFIG.TEMP_LETHAL - GAME_CONFIG.TEMP_WARN));
        this.audio.updateAmbience(dt, {
          dayMode: false,
          officeLightOn: this.officeLightOn,
          coolerOn: this.coolerOn,
          coolerDamaged: this.maintenance.systems.COOLER_COIL.broken || this.maintenance.systems.COOLER_COIL.health < 45,
          insideVent: this.insideVent,
          wiringBroken: this.maintenance.systems.WIRING.broken,
          tension: hTension,
        });
      }

      this._updateHUD(dt);
      if (this.mapOpen) this._drawFloorPlan($('overheadMapCanvas'), this.mapFloor, true);

      const heatNormMp = calmRenderMp ? 0 : Math.max(0, (this.temperature - GAME_CONFIG.TEMP_WARN) / (GAME_CONFIG.TEMP_LETHAL - GAME_CONFIG.TEMP_WARN));

      if (cctvActiveMp) {
        // Render the security monitor at 15 Hz. Input and camera timers stay at game speed.
        if (this.lastMonitor === feed.camera && this.lastSignal === feed.signalLost &&
            this.elapsed + .001 < this.nextMonitorFrame) return;
        this.lastMonitor = feed.camera;
        this.lastSignal = feed.signalLost;
        this.nextMonitorFrame = this.elapsed + 1 / 15;
        $('cctvSignalLost')?.classList.toggle('hidden', calmRenderMp || !feed.signalLost);
        if (this.winXS.isOpen) this._drawFloorPlan($('cctvMapCanvas'), this.cameraSys.activeFloor, false);

        this.world.setCCTVRenderMode(true, feed.camera.position);
        this.pipeline.render(this.scene, feed.camera, {
          time: this.elapsed,
          cctv: true,
          dayMode: calmRenderMp,
          tint: feed.def.tint,
          staticLevel: feed.staticLevel,
          heat: heatNormMp * 0.4,
        });
        this.world.setCCTVRenderMode(false);
        if (this.winXS.isOpen) this.winXS.blitCCTVFrame($('gameCanvas'));
      } else {
        this.world.setCCTVRenderMode(false);
        this.lastMonitor = null;
        this.pipeline.render(this.scene, this.playerCam, {
          time: this.elapsed,
          cctv: false,
          dayMode: calmRenderMp,
          heat: heatNormMp,
          flash: calmRenderMp ? 0 : (this.strobeFlash > 0 ? (this.strobeFlash / GAME_CONFIG.STROBE_DURATION) * 0.72 : 0),
          staticLevel: this.spectating ? 0.04 : ((!calmRenderMp && this.maintenance.systems.WIRING.broken && Math.random() < 0.03) ? 0.12 : 0),
        });
      }
      return;
    }

    // === SINGLE-PLAYER / DEV TEST LAB LOOP (100% Preserved & Offline!) ===
    this._updatePlayer(dt);
    if (this.fpDocRig && this.fpDocRig.visible) {
      this.fpDocRig.position.y = -0.34 + Math.sin(this.bobPhase) * 0.012;
    }

    const cameraOpen = this.winXS.isCameraAppActive() && this.cameraSys.isOpen;
    const cctvActive = cameraOpen && $('xsWinCameras').classList.contains('focused');
    const feed = this.cameraSys.update(dt, this.elapsed, this.mode === 'night' && this.maintenance.systems.WIRING.broken);
    if (this.mode === 'night') {
      tickOffice(this, dt, cctvActive, feed);
      if (this.phase !== 'playing') return;
    }
    const observing = cctvActive && !feed.signalLost;

    if (this.mode === 'day') {
      if (this.sceneFadeAlpha > 0) this._setSceneFade(this.sceneFadeAlpha - dt * 0.9);

      this.dayMinutes += dt * 0.5;
      this.charMgr.update(dt, this.elapsed, {
        playerPos: this.playerPos,
        playerYaw: this.yaw,
        state: shared,
      });
      this.world.update(dt, this.elapsed, shared);
      this.audio.updateAmbience(dt, { dayMode: true, insideVent: this.insideVent });

      const introSpeaking = greeting(this, dt);
      this.audio.setMusicDuck(this.dialogueOpen || introSpeaking);
    } else if (this.devTestActive) {
      const hours = this.nightSeconds * 6 / OFFICE.nightSeconds;
      const diff = getNightDifficulty(Math.max(2.2, hours));
      this._updateNightTempAndClock(dt);

      this.charMgr.update(dt, this.elapsed, {
        hours,
        difficulty: diff,
        state: shared,
        world: this.world,
        playerCam: this.playerCam,
        playerPos: this.playerPos,
        playerYaw: this.yaw,
        activeCamId: this.cameraSys.getActiveId(),
        activeCamera: observing ? feed.camera : null,
        camerasOpen: observing,
      });
      this.world.update(dt, this.elapsed, shared);
      this.audio.updateAmbience(dt, { dayMode: true, insideVent: false });
    } else {
      const hours = this.nightSeconds * 6 / OFFICE.nightSeconds;
      const diff = this.charMgr.getEffectiveDifficulty(hours);

      // Night 1 Safe Exterior Exploration Window (12 AM – 3 AM):
      // Front entrance stays open until 3 AM (and never locks the player out while they are still outside!)
      const safeOut = this.charMgr.director.isOutsideSafeExplorationOpen(hours);
      const shouldLockFront = !safeOut && this.playerPos.z < 10.2;
      if (this.doors.frontLocked !== shouldLockFront) {
        this.doors.frontLocked = shouldLockFront;
        if (shouldLockFront && this.currentNight === 1) {
          this.world.setStoryNightState(this.currentNight, { ryanNoteAvailable: false });
          this.showToast('3 AM — FRONT ENTRANCE AUTOMATICALLY SEALED FOR OVERNIGHT SECURITY');
        }
      }

      if (!this.charMgr.isAnyOfficeCrisisActive()) {
        this.maintenance.updateSystems(dt, { ...shared, powerLoad: this.office.load }, diff);
      }
      this._updateNightTempAndClock(dt);
      if (this.phase !== 'playing') return;

      this.charMgr.update(dt, this.elapsed, {
        hours,
        nightSeconds: this.nightSeconds,
        difficulty: diff,
        state: shared,
        world: this.world,
        playerCam: this.playerCam,
        playerPos: this.playerPos,
        playerYaw: this.yaw,
        activeCamId: this.cameraSys.getActiveId(),
        activeCamera: observing ? feed.camera : null,
        camerasOpen: observing,
      });
      this.world.update(dt, this.elapsed, shared);

      const nearest = this.charMgr.getNearestThreatDistance(this.playerPos);
      const tTension = Math.max(0, 1 - nearest / 7.5);
      const hTension = Math.max(0, (this.temperature - GAME_CONFIG.TEMP_WARN) / (GAME_CONFIG.TEMP_LETHAL - GAME_CONFIG.TEMP_WARN));
      this.audio.updateAmbience(dt, {
        dayMode: false,
        officeLightOn: this.officeLightOn,
        coolerOn: this.coolerOn,
        coolerDamaged: this.maintenance.systems.COOLER_COIL.broken || this.maintenance.systems.COOLER_COIL.health < 45,
        insideVent: this.insideVent,
        wiringBroken: this.maintenance.systems.WIRING.broken,
        tension: Math.max(tTension, hTension),
      });
    }

    this._updateHUD(dt);

    if (this.mapOpen) {
      this._drawFloorPlan($('overheadMapCanvas'), this.mapFloor, true);
    }

    const calmRender = this.mode === 'day' || this.devTestActive;
    const heatNorm = calmRender
      ? 0
      : Math.max(0, (this.temperature - GAME_CONFIG.TEMP_WARN) / (GAME_CONFIG.TEMP_LETHAL - GAME_CONFIG.TEMP_WARN));

    if (cameraOpen) {
      $('cctvSignalLost').classList.toggle('hidden', observing);
      this._drawFloorPlan($('cctvMapCanvas'), this.cameraSys.activeFloor, this.devTestActive);
      if (!observing) {
        const viewport = $('xsCctvCanvas');
        viewport.getContext('2d').clearRect(0, 0, viewport.width, viewport.height);
        this.world.setCCTVRenderMode(false);
        this.pipeline.render(this.scene, this.playerCam, { time: this.elapsed, dayMode: calmRender });
        return;
      }

      this.world.setCCTVRenderMode(true, feed.camera.position);
      this.pipeline.render(this.scene, feed.camera, {
        time: this.elapsed,
        cctv: !this.devTestActive,
        dayMode: calmRender,
        tint: this.devTestActive ? [1.0, 1.0, 1.0] : feed.def.tint,
        staticLevel: this.devTestActive ? 0.0 : feed.staticLevel,
        heat: heatNorm * 0.4,
      });
      this.world.setCCTVRenderMode(false);

      // Copy the rendered WebGL CCTV frame cleanly into the Windows XS CCTV-Net viewport!
      this.winXS.blitCCTVFrame($('gameCanvas'));
    } else {
      this.world.setCCTVRenderMode(false);
      this.pipeline.render(this.scene, this.playerCam, {
        time: this.elapsed,
        cctv: false,
        dayMode: calmRender,
        heat: heatNorm,
        flash: calmRender ? 0 : (this.strobeFlash > 0 ? (this.strobeFlash / GAME_CONFIG.STROBE_DURATION) * 0.72 : 0),
        staticLevel: (!calmRender && this.maintenance.systems.WIRING.broken && Math.random() < 0.03) ? 0.12 : 0,
      });
    }
  }
}

new ShornjaysGame();
