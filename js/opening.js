/**
 * 5 Nights at Shornjays — 90-Second Interactive Opening Sequence (0:00 – 1:30)
 *
 * Immersive first-person retro PS1 night-driving experience rendered through PS1PostPipeline:
 *   0:00 – 0:20 : Forest Drive — guided commuter driving (40–58 km/h), velocity-sensitive driver head
 *                 inertia, soft suspension, simulated 4-speed automatic gearbox, 1st supplied soundtrack,
 *                 interactive dashboard/turn-signals/radio/wipers, and one isolated passing vehicle
 *   0:20 – 0:35 : Approaching & Crossing the Old Timber Forest Bridge (narrower lanes, plank bumps)
 *   0:35 – 0:55 : Scripted Shorn Encounter — music cuts abruptly! Car slows smoothly as headlights reveal
 *                 Shorn in his Form A Quadruped Lamb rig stalking across the road with ground-locked IK
 *                 gait, pausing to turn his head toward the windshield, then vanishing into the dark trees
 *   0:55 – 1:15 : Facility Arrival — forest opens to Shornjays 2-storey exterior & lot, right turn signal
 *                 auto-engages, car pulls into open space, shifts into Park, ignition off, quiet beat
 *   1:15 – 1:30 : Entering Office (~7 PM) — concise Deepwoken team greeting -> Evening Shift!
 */

import * as THREE from 'three';
import { createPS1Material, makeCanvasTexture } from './graphics.js';
import { createCharacterModel, animateCharacterModel, SHORN_STRIDE_LENGTH } from './characters.js';

// Exact 90-Second Opening Sequence Timeline (75s car journey + 15s office team greeting = 90s total!)
export const OPENING_DURATION_DRIVE = 75.0;  // 0:00 .. 1:15 inside car
export const OPENING_DURATION_TOTAL = 90.0;  // 1:15 .. 1:30 office entry greeting

export const OFFICE_INTRO_LINES = [
  { start: 0.5,  end: 4.2,  speaker: 'BAILEY', text: "Yo, you made it! Merry Kyrsmas—sorry about that dark forest road." },
  { start: 4.4,  end: 8.2,  speaker: 'ROHAN',  text: "We're staying late to wrap up the new Deepwoken update—half the new oath talents still crash the test build." },
  { start: 8.4,  end: 11.8, speaker: 'DAVUD',  text: "Sanjay and I are patching boss pathing and mantra bugs before grabbing food in the kitchenette." },
  { start: 12.0, end: 15.0, speaker: 'ARKIN',  text: "Explore 1F and Bailey's suite upstairs while we finish up—check the Security Office computer whenever you're ready." },
];

export class OpeningDriveSequence {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b18);
    this.scene.fog = new THREE.Fog(0x060b18, 9.0, 68.0);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / Math.max(1, window.innerHeight), 0.05, 98);
    this.camera.rotation.order = 'YXZ';

    this.active = false;
    this.t = 0;                // Elapsed drive time (0 .. 75s)
    this.carDist = 0;          // Distance travelled along road spline (-Z direction)
    this.speed = 13.5;         // Current physical vehicle speed (m/s, ~48 km/h everyday cruise)
    this.prevSpeed = 13.5;
    this.accel = 0;            // Longitudinal acceleration (m/s^2)
    this.engineOff = false;
    this.inPark = false;
    this.parkCuePlayed = false;
    this.bridgeCuePlayed = false;
    this.shornMusicCut = false;
    this.autoSignalDone = false;
    this.fadeAlpha = 0;

    // Guided everyday commuter steering, suspension & automatic gearbox state
    this.latOffset = 0.72;     // Starts cleanly in the right-hand lane
    this.latVel = 0;
    this.steerInput = 0;       // Smoothed player steering (-1..+1)
    this.wheelAngle = 0;       // Synchronized 3D steering wheel rotation (rad)
    this.suspY = 0;
    this.suspVel = 0;
    this.chassisPitch = 0;
    this.chassisRoll = 0;
    this.bumpJolt = 0;
    this.bumpCooldown = 0;
    this.scratchLevel = 0;

    // Velocity-sensitive driver head inertia state
    this.headLagZ = 0;
    this.headSwayX = 0;
    this.headRoll = 0;
    this.headPitch = 0;

    // 4-Speed Automatic Transmission simulation
    this.gear = 3;             // 1..4 or 0 ('P')
    this.rpm = 2250;
    this.shiftTimer = 0;

    // Optional cabin micro-interactions
    this.turnSignal = 0;       // -1 = Left, 0 = Off, +1 = Right
    this.signalBlinkTimer = 0;
    this.signalOn = false;
    this.wipersOn = false;
    this.wiperPhase = 0;
    this.wiperTickSide = 0;
    this.radioOn = true;

    // Player free-look inside car cabin
    this.lookYaw = 0;
    this.lookPitch = -0.05;

    // Pre-integrate reference pace & Shorn traversal profiles so exact timestamps hit exact 3D landmarks
    // AND Shorn's ground-locked paw stride matches his world displacement with ZERO foot sliding!
    this._speedTable = this._buildSpeedTable();
    this._shornTable = this._buildShornTraversalTable();
    this.bridgeStartDist = this._distAtTime(22.5);
    this.bridgeEndDist   = this._distAtTime(34.0);
    this.returnStopDist  = this.bridgeStartDist - 9.0; // Park cleanly in front of Old Timber Bridge!
    this.shornRoadDist   = this._distAtTime(45.5) + 6.4; // Centered directly in halogen beam at 0:42..0:49!
    this.lotStartDist    = this._distAtTime(60.5);
    this.parkStopDist    = this._distAtTime(70.5);

    // Night 5 Non-Canon Good Ending ("THE BRIDGE") mode state — reuses exact same car, road & bridge!
    this.returnMode = false;
    this.bridgePhase = 'idle'; // 'idle' | 'driving' | 'on_foot' | 'burning' | 'done'
    this.bridgeBurnT = 0;
    this.bridgeShornCued = false;
    this.footPos = new THREE.Vector3();
    this.footYaw = 0;
    this.footPitch = -0.04;
    this.bridgeIgnitePos = new THREE.Vector3(this._roadX(this.bridgeStartDist), 0.25, -this.bridgeStartDist - 2.2);

    // Multiplayer shared 4-seat vehicle state (Seat 0 = Host Driver, Seats 1..3 = Passengers)
    this.seatIndex = 0;
    this.isPassenger = false;
    this.seatAvatars = [];
    this.SEAT_CAM_POS = [
      new THREE.Vector3(-0.34, 1.26, 0.16), // 0: Driver (Front-Left)
      new THREE.Vector3( 0.36, 1.25, 0.20), // 1: Front Passenger (Front-Right)
      new THREE.Vector3(-0.34, 1.27, 0.84), // 2: Rear-Left Passenger
      new THREE.Vector3( 0.36, 1.27, 0.84), // 3: Rear-Right Passenger
    ];

    this._initLights();
    this._initCarRig();
    this._initEnvironment();
    this._initRoadLandmarks();
    this._initBridge();
    this._initBridgeFire();
    this._initShornEncounter();
    this._initFacilityExterior();
    this._initPassingVehicle();
  }

  /**
   * Everyday commuter reference speed profile (m/s):
   *   0..20s   : ~48-52 km/h (13.4–14.2 m/s) along dark winding forest road
   *   20..35s  : eases to ~38 km/h (10.5 m/s) approaching & crossing narrow timber bridge
   *   35..55s  : brakes smoothly to near-stop while Shorn crosses headlights, then smoothly accelerates
   *   55..70.5s: forest clears into Shornjays lot, slows & glides smoothly into open parking stall
   *   70.5..75s: parked (0 m/s), shift into Park, ignition off, quiet pause -> fade into office at 1:15!
   */
  _scriptedSpeed(sec) {
    if (sec < 19.0) return 13.8;
    if (sec < 23.0) return 13.8 - ((sec - 19.0) / 4.0) * 3.3;          // ease onto bridge (~38 km/h)
    if (sec < 34.0) return 10.5;                                        // crossing narrow bridge
    if (sec < 36.5) return 10.5 + ((sec - 34.0) / 2.5) * 1.1;          // exit bridge (~42 km/h)
    if (sec < 42.0) return 11.6 - ((sec - 36.5) / 5.5) * 10.9;         // spot Shorn -> smooth brake to 0.7
    if (sec < 49.0) return 0.7 - Math.sin(((sec - 42.0) / 7.0) * Math.PI) * 0.58; // near-stop while Shorn stares
    if (sec < 55.0) return 0.7 + ((sec - 49.0) / 6.0) * 11.5;          // Shorn vanishes -> accelerate to ~44 km/h
    if (sec < 60.5) return 12.2;                                        // facility clearing reveals Shornjays
    if (sec < 70.5) {
      const u = (sec - 60.5) / 10.0;
      return 12.2 * Math.pow(1 - u, 1.50);                              // gentle braking into parking stall
    }
    return 0.0;                                                         // parked!
  }

  _buildSpeedTable() {
    const step = 0.2;
    const arr = [0];
    let d = 0;
    for (let s = 0; s < 76.0; s += step) {
      d += this._scriptedSpeed(s + step * 0.5) * step;
      arr.push(d);
    }
    return { step, arr };
  }

  _distAtTime(sec) {
    const { step, arr } = this._speedTable;
    const clamped = Math.max(0, Math.min(75.5, sec));
    const idx = Math.floor(clamped / step);
    const frac = (clamped - idx * step) / step;
    const a = arr[Math.min(idx, arr.length - 1)];
    const b = arr[Math.min(idx + 1, arr.length - 1)];
    return a + (b - a) * frac;
  }

  /**
   * Shorn's exact horizontal road-crossing velocity profile (m/s across 35s..55s):
   * Integrating velocity gives BOTH exact world X position AND exact stride cycle phase (ZERO foot sliding!).
   */
  _shornSpeed(sec) {
    if (sec < 35.0 || sec > 55.5) return 0.0;
    if (sec < 41.2) return 0.84;
    if (sec < 43.2) {
      const u = (sec - 41.2) / 2.0;
      return 0.84 * (1 - u * u * (3 - 2 * u));
    }
    if (sec < 47.6) return 0.0; // Deliberate eerie stillness facing headlights!
    if (sec < 49.4) {
      const u = (sec - 47.6) / 1.8;
      return 1.24 * (u * u * (3 - 2 * u));
    }
    return 1.24;
  }

  _buildShornTraversalTable() {
    const step = 0.05;
    const arr = [0];
    let dist = 0;
    for (let s = 35.0; s < 56.0; s += step) {
      dist += this._shornSpeed(s + step * 0.5) * step;
      arr.push(dist);
    }
    return { t0: 35.0, step, arr };
  }

  _shornDistAtTime(sec) {
    const { t0, step, arr } = this._shornTable;
    if (sec <= t0) return 0;
    const rel = Math.min(arr.length - 1, (sec - t0) / step);
    const idx = Math.floor(rel);
    const frac = rel - idx;
    const a = arr[idx];
    const b = arr[Math.min(idx + 1, arr.length - 1)];
    return a + (b - a) * frac;
  }

  /**
   * Smoothly winding horizontal road center X(dist) — bends naturally through the forest,
   * straightens across the bridge & Shorn crossing, then curves into the Shornjays lot!
   */
  _roadX(dist) {
    const smoothBox = (d, a, b, ramp = 18) => {
      if (d <= a - ramp || d >= b + ramp) return 0;
      if (d >= a && d <= b) return 1;
      if (d < a) { const u = (d - (a - ramp)) / ramp; return u * u * (3 - 2 * u); }
      const u = (b + ramp - d) / ramp;
      return u * u * (3 - 2 * u);
    };
    const flatBridge = smoothBox(dist, this.bridgeStartDist - 6, this.bridgeEndDist + 6, 20);
    const flatShorn  = smoothBox(dist, this.shornRoadDist - 22, this.shornRoadDist + 14, 18);
    const flatLot    = dist > this.lotStartDist - 12
      ? Math.min(1, (dist - (this.lotStartDist - 12)) / 24)
      : 0;
    const bendMask = Math.max(0, 1 - Math.max(flatBridge, flatShorn, flatLot));

    const forestCurve = (Math.sin(dist * 0.0165) * 8.8 + Math.sin(dist * 0.037 + 1.1) * 3.6) * bendMask;

    let lotTurn = 0;
    if (dist > this.lotStartDist) {
      const u = Math.min(1, (dist - this.lotStartDist) / Math.max(1, this.parkStopDist - this.lotStartDist));
      lotTurn = (u * u * (3 - 2 * u)) * 4.5;
    }
    return forestCurve + lotTurn;
  }

  _roadHeading(dist) {
    const eps = 0.6;
    const dx = this._roadX(dist + eps) - this._roadX(dist - eps);
    const dz = -2 * eps;
    return Math.atan2(-dx, -dz); // yaw where 0 faces -Z
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0x283e6a, 0x0b111c, 0.48);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0x4f70a8, 0.36);
    this.moonLight.position.set(-24, 38, -20);
    this.scene.add(this.moonLight);
  }

  /**
   * Builds a worn early-2000s / PS1 commuter car cockpit attached to `this.carRig`:
   *   - Separate chassis suspension pivot (`this.chassis`) for realistic pitch, roll & spring bounce
   *   - Natural driver head mount (`this.camMount`) for velocity-sensitive head inertia
   *   - Live speedometer + RPM tachometer + gear + turn signal cluster canvas
   *   - Interactive retro radio + tiny phosphor dashboard GPS + ignition key cylinder
   *   - Synchronized 3D steering wheel + optional sweeping 3D windshield wipers + minor curb-scratch decal
   */
  _initCarRig() {
    this.carRig = new THREE.Group();
    this.scene.add(this.carRig);

    // Suspended chassis body that pitches on accel/brake & rolls softly through turns
    this.chassis = new THREE.Group();
    this.carRig.add(this.chassis);

    // Natural driver head position (front-left seat) with independent head inertia!
    this.camMount = new THREE.Group();
    this.camBasePos = new THREE.Vector3(-0.34, 1.26, 0.16);
    this.camMount.position.copy(this.camBasePos);
    this.camMount.add(this.camera);
    this.chassis.add(this.camMount);

    const dashMat   = createPS1Material({ color: 0x2c323d });
    const trimMat   = createPS1Material({ color: 0x1a1e26 });
    const fabricMat = createPS1Material({ color: 0x343946 });
    const hoodMat   = createPS1Material({ color: 0x2a3a54 });
    const metalMat  = createPS1Material({ color: 0x5c6470 });

    // Car hood extending forward outside windshield
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.45), hoodMat);
    hood.position.set(0, 0.88, -1.48);
    hood.rotation.x = 0.05;
    this.chassis.add(hood);

    // Worn dashboard body & gauge binnacle hood (front face sits cleanly at Z = -0.32 behind gauges!)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 0.60), dashMat);
    dash.position.set(0, 0.83, -0.62);
    const dashHood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, 0.34), trimMat);
    dashHood.position.set(-0.34, 1.15, -0.49);
    this.chassis.add(dash, dashHood);

    // Live Analog + Digital Instrument Cluster (Speedometer km/h, RPM, Gear, Turn Signals, Hour Clock!)
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 256;
    this.dashCanvas.height = 96;
    this.dashCtx = this.dashCanvas.getContext('2d');
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;
    this.dashTex.magFilter = THREE.NearestFilter;
    this.dashTex.minFilter = THREE.NearestFilter;
    this.dashTex.generateMipmaps = false;
    this.dashMat = createPS1Material({
      map: this.dashTex,
      emissive: 0xffffff,
      emissiveMap: this.dashTex,
      emissiveIntensity: 0.95,
    });
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.175), this.dashMat);
    cluster.position.set(-0.34, 1.035, -0.305);
    cluster.rotation.x = -0.14;
    this.chassis.add(cluster);

    // Interactive Center Console Retro Radio (Live canvas reflecting ON/MUTE/SIGNAL LOST)
    this.radioCanvas = document.createElement('canvas');
    this.radioCanvas.width = 96;
    this.radioCanvas.height = 40;
    this.radioCtx = this.radioCanvas.getContext('2d');
    this.radioTex = new THREE.CanvasTexture(this.radioCanvas);
    this.radioTex.colorSpace = THREE.SRGBColorSpace;
    this.radioTex.magFilter = THREE.NearestFilter;
    this.radioTex.minFilter = THREE.NearestFilter;
    this.radioTex.generateMipmaps = false;
    this.radioMat = createPS1Material({
      map: this.radioTex,
      emissive: 0xffffff,
      emissiveMap: this.radioTex,
      emissiveIntensity: 0.90,
    });
    const radio = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.115), this.radioMat);
    radio.position.set(0.11, 0.93, -0.305);
    radio.rotation.x = -0.14;
    this.chassis.add(radio);

    // Small Dashboard Phosphor GPS Unit mounted gently on center dash (replaces floating minimaps!)
    const gpsBezel = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.145, 0.045), trimMat);
    gpsBezel.position.set(0.11, 1.09, -0.44);
    gpsBezel.rotation.set(-0.14, -0.24, 0);
    this.gpsCanvas = document.createElement('canvas');
    this.gpsCanvas.width = 96;
    this.gpsCanvas.height = 64;
    this.gpsCtx = this.gpsCanvas.getContext('2d');
    this.gpsTex = new THREE.CanvasTexture(this.gpsCanvas);
    this.gpsTex.magFilter = THREE.NearestFilter;
    this.gpsTex.minFilter = THREE.NearestFilter;
    this.gpsTex.generateMipmaps = false;
    this.gpsMat = createPS1Material({
      map: this.gpsTex,
      emissive: 0x82d0b4,
      emissiveMap: this.gpsTex,
      emissiveIntensity: 0.85,
    });
    const gpsScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.182, 0.118), this.gpsMat);
    gpsScreen.position.set(0, 0, 0.025);
    gpsBezel.add(gpsScreen);
    this.chassis.add(gpsBezel);

    // Ignition Cylinder + Rotating Key Fob on right side of steering column
    this.ignitionKey = new THREE.Group();
    this.ignitionKey.position.set(-0.17, 0.92, -0.26);
    const keyBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 7), metalMat);
    keyBarrel.rotation.z = Math.PI / 2;
    const keyHead = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.010), trimMat);
    keyHead.position.set(0.026, 0, 0);
    this.ignitionKey.add(keyBarrel, keyHead);
    this.ignitionKey.rotation.x = 0.55; // IGN ON angle
    this.chassis.add(this.ignitionKey);

    // Steering Column & Turning 3D Steering Wheel
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.24, 8), trimMat);
    column.rotation.x = Math.PI / 2 - 0.30;
    column.position.set(-0.34, 0.94, -0.32);
    this.chassis.add(column);

    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(-0.34, 0.945, -0.18);
    this.steeringWheel.rotation.x = -0.30;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 7, 18), trimMat);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 8), dashMat);
    wheelHub.rotation.x = Math.PI / 2;
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.034, 0.026), trimMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.026), trimMat);
    spokeV.position.y = -0.09;
    // Small top-center worn grip marker so steering rotation is unmistakably clear!
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.030), createPS1Material({ color: 0x454e5c }));
    topBand.position.y = 0.182;
    this.steeringWheel.add(wheelRim, wheelHub, spokeH, spokeV, topBand);
    this.chassis.add(this.steeringWheel);

    // Optional 3D Windshield Wipers mounted at lower windshield cowl!
    this.wipers = [];
    for (const wx of [-0.46, 0.08]) {
      const wp = new THREE.Group();
      wp.position.set(wx, 1.03, -0.82);
      wp.rotation.x = 0.42;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.012), trimMat);
      arm.position.y = 0.21;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.36, 0.014), metalMat);
      blade.position.set(0.015, 0.24, 0.008);
      wp.add(arm, blade);
      wp.rotation.z = -1.32; // Parked flat along cowl
      this.chassis.add(wp);
      this.wipers.push(wp);
    }

    // Subtle Windshield Corner Scratch Decal (only fades in lightly if car scrapes curb/guardrail!)
    const scratchTex = makeCanvasTexture(64, 64, (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.strokeStyle = 'rgba(215, 228, 240, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(6, 56); ctx.lineTo(28, 38); ctx.lineTo(44, 30);
      ctx.moveTo(14, 58); ctx.lineTo(34, 44);
      ctx.stroke();
    });
    this.scratchMat = new THREE.MeshBasicMaterial({
      map: scratchTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const scratchMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.32), this.scratchMat);
    scratchMesh.position.set(-0.48, 1.18, -0.62);
    scratchMesh.rotation.x = 0.38;
    this.chassis.add(scratchMesh);

    // Windshield A-Pillars, Roof Liner, Door Panels, B-Pillars & Passenger Seat
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.86, 0.09), trimMat);
    pillarL.position.set(-0.75, 1.30, -0.44);
    pillarL.rotation.set(0.42, 0, -0.06);
    const pillarR = pillarL.clone();
    pillarR.position.x = 0.75;
    pillarR.rotation.z = 0.06;

    const roofBeam = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.10, 2.05), fabricMat);
    roofBeam.position.set(0, 1.60, 0.56);
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 0.18), trimMat);
    headerBar.position.set(0, 1.56, -0.34);

    for (const side of [-1, 1]) {
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 2.08), dashMat);
      doorPanel.position.set(side * 0.78, 0.82, 0.48);
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.12), trimMat);
      bPillar.position.set(side * 0.78, 1.28, 0.56);
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.82, 0.16), trimMat);
      cPillar.position.set(side * 0.78, 1.28, 1.38);
      this.chassis.add(doorPanel, bPillar, cPillar);
    }

    // Driver seatback (visible to rear passengers!), Front Passenger seat, & Rear Bench (Seats 2 & 3!)
    const drvSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.12), fabricMat);
    drvSeat.position.set(-0.34, 0.94, 0.42);
    drvSeat.rotation.x = -0.14;
    const passSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.65, 0.14), fabricMat);
    passSeat.position.set(0.36, 0.96, 0.44);
    passSeat.rotation.x = -0.14;
    const passHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.11), fabricMat);
    passHead.position.set(0.36, 1.36, 0.48);
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.24, 0.52), fabricMat);
    rearBench.position.set(0, 0.64, 0.92);
    const rearBack = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.74, 0.14), fabricMat);
    rearBack.position.set(0, 1.04, 1.20);
    rearBack.rotation.x = -0.12;
    this.chassis.add(pillarL, pillarR, roofBeam, headerBar, drvSeat, passSeat, passHead, rearBench, rearBack);

    // Compact seated upper-body teammate silhouettes inside the 4 seats (shown ONLY for remote teammates!)
    const seatJacketColors = [0x233248, 0x2d4654, 0x2d4436, 0x4a2b34];
    const seatCapColors    = [0x1c283a, 0x243a46, 0x22362a, 0x382026];
    const seatSkinMat = createPS1Material({ color: 0xd4ad8f });
    const seatCoords = [
      [-0.34, 0.78, 0.22],
      [ 0.36, 0.78, 0.24],
      [-0.34, 0.79, 0.90],
      [ 0.36, 0.79, 0.90],
    ];
    this.seatAvatars = seatCoords.map(([sx, sy, sz], idx) => {
      const ag = new THREE.Group();
      ag.position.set(sx, sy, sz);
      const jMat = createPS1Material({ color: seatJacketColors[idx] });
      const cMat = createPS1Material({ color: seatCapColors[idx] });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.22), jMat);
      torso.position.y = 0.22;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.21, 0.19), seatSkinMat);
      head.position.set(0, 0.54, 0.01);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.21), cMat);
      cap.position.set(0, 0.66, 0.0);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.10), jMat);
      armL.position.set(-0.22, 0.26, -0.14);
      armL.rotation.x = idx === 0 ? 1.05 : 0.45;
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.10), jMat);
      armR.position.set( 0.22, 0.26, -0.14);
      armR.rotation.x = idx === 0 ? 1.05 : 0.45;
      ag.add(torso, head, cap, armL, armR);
      ag.visible = false;
      this.chassis.add(ag);
      return ag;
    });

    // Rearview mirror & dangling pine air freshener swaying with lateral acceleration!
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.025), trimMat);
    mirrorStem.position.set(0, 1.49, -0.38);
    const mirrorBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.03), trimMat);
    mirrorBox.position.set(0, 1.42, -0.38);
    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.058), createPS1Material({ color: 0x1e2c3e, emissive: 0x101c2c }));
    mirrorGlass.position.set(0, 1.42, -0.362);
    this.chassis.add(mirrorStem, mirrorBox, mirrorGlass);

    this.freshener = new THREE.Group();
    this.freshener.position.set(0, 1.38, -0.38);
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.09, 0.006), trimMat);
    cord.position.y = -0.045;
    const pineCard = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.105, 3), createPS1Material({ color: 0x36944d }));
    pineCard.position.y = -0.13;
    this.freshener.add(cord, pineCard);
    this.chassis.add(this.freshener);

    // Dim cabin dashboard glow
    this.cabinLight = new THREE.PointLight(0x6eb898, 2.1, 3.0, 1.4);
    this.cabinLight.position.set(-0.20, 1.16, -0.05);
    this.chassis.add(this.cabinLight);

    // Dual Warm-Halogen Headlights attached to chassis (so beams visibly dip under braking!)
    this.headlights = [];
    for (const sx of [-0.62, 0.62]) {
      const spot = new THREE.SpotLight(0xffe9c4, 145.0, 62.0, Math.PI * 0.30, 0.52, 1.15);
      spot.position.set(sx, 0.85, -2.05);
      const tgt = new THREE.Object3D();
      tgt.position.set(sx * 0.50, 0.05, -24.0);
      this.chassis.add(spot, tgt);
      spot.target = tgt;
      this.headlights.push(spot);
    }
    this.nearBeam = new THREE.PointLight(0xffe6bc, 36.0, 22.0, 1.15);
    this.nearBeam.position.set(0, 2.25, -7.8);
    this.farBeam = new THREE.PointLight(0xffdda8, 54.0, 34.0, 1.12);
    this.farBeam.position.set(0, 2.90, -18.0);
    this.chassis.add(this.nearBeam, this.farBeam);

    this._redrawDashboard();
    this._redrawRadio();
    this._redrawGPS();
  }

  _redrawDashboard() {
    const ctx = this.dashCtx;
    ctx.fillStyle = '#070b0e';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#1f3630';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 92);

    // Left Gauge: Analog Speedometer (0..100 km/h)
    const kmh = Math.round(this.speed * 3.6);
    ctx.strokeStyle = '#3c8566';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(54, 52, 32, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    const spAng = Math.PI * 0.78 + Math.min(1, kmh / 100) * Math.PI * 1.44;
    ctx.strokeStyle = '#ff6548';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(54, 52);
    ctx.lineTo(54 + Math.cos(spAng) * 26, 52 + Math.sin(spAng) * 26);
    ctx.stroke();
    ctx.fillStyle = '#92f4c0';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${kmh}`, 54, 74);
    ctx.fillStyle = '#538a72';
    ctx.font = '9px monospace';
    ctx.fillText('KM/H', 54, 86);

    // Right Gauge: Analog RPM Tachometer (0..6 x1000)
    ctx.strokeStyle = '#3c8566';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(198, 52, 30, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    const rpmNorm = this.engineOff ? 0 : Math.min(1, this.rpm / 6000);
    const rpmAng = Math.PI * 0.78 + rpmNorm * Math.PI * 1.44;
    ctx.strokeStyle = '#f2a44a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(198, 52);
    ctx.lineTo(198 + Math.cos(rpmAng) * 24, 52 + Math.sin(rpmAng) * 24);
    ctx.stroke();
    ctx.fillStyle = '#7cd0a8';
    ctx.font = '9px monospace';
    ctx.fillText('RPM', 198, 76);

    // Illuminated Turn Signal Indicators (< and >) at top center
    const leftLit  = this.turnSignal === -1 && this.signalOn && !this.engineOff;
    const rightLit = this.turnSignal ===  1 && this.signalOn && !this.engineOff;
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = leftLit ? '#5eff7e' : '#182b22';
    ctx.fillText('◄', 106, 22);
    ctx.fillStyle = rightLit ? '#5eff7e' : '#182b22';
    ctx.fillText('►', 148, 22);

    // Center Digital Readout: Gear (D1..D4 / P), Hour Clock (7 PM), Ignition Status
    ctx.fillStyle = '#0e181a';
    ctx.fillRect(98, 30, 58, 54);
    ctx.strokeStyle = '#27443c';
    ctx.lineWidth = 1;
    ctx.strokeRect(98, 30, 58, 54);

    const gearLbl = this.inPark ? 'P' : `D${this.gear}`;
    ctx.fillStyle = this.inPark ? '#f0a850' : '#8ef4c4';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(gearLbl, 127, 50);

    ctx.fillStyle = '#8cf2c2';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('7 PM', 127, 66);

    ctx.fillStyle = this.engineOff ? '#6a7570' : '#e6a84c';
    ctx.font = '9px monospace';
    ctx.fillText(this.engineOff ? 'IGN OFF' : 'HI BEAM', 127, 79);

    this.dashTex.needsUpdate = true;
  }

  _redrawRadio() {
    const ctx = this.radioCtx;
    ctx.fillStyle = '#0b1512';
    ctx.fillRect(0, 0, 96, 40);
    ctx.strokeStyle = '#385c4e';
    ctx.strokeRect(2, 2, 92, 36);
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';

    if (this.engineOff) {
      ctx.fillStyle = '#364540';
      ctx.fillText('POWER OFF', 10, 23);
    } else if (this.shornMusicCut) {
      ctx.fillStyle = '#c85046';
      ctx.fillText('NO SIGNAL', 10, 17);
      ctx.fillStyle = '#704440';
      ctx.font = '8px monospace';
      ctx.fillText('STATIC ---', 10, 30);
    } else if (!this.radioOn) {
      ctx.fillStyle = '#688278';
      ctx.fillText('FM 98.7', 10, 17);
      ctx.fillStyle = '#8c7244';
      ctx.font = '8px monospace';
      ctx.fillText('MUTED [R]', 10, 30);
    } else {
      ctx.fillStyle = '#7ef0a8';
      ctx.fillText('FM 98.7', 10, 17);
      ctx.fillStyle = '#f0b65a';
      ctx.font = '8px monospace';
      ctx.fillText('KYRSMAS >>', 10, 30);
    }
    this.radioTex.needsUpdate = true;
  }

  _redrawGPS() {
    const ctx = this.gpsCtx;
    ctx.fillStyle = '#071112';
    ctx.fillRect(0, 0, 96, 64);
    ctx.strokeStyle = '#244a42';
    ctx.strokeRect(1, 1, 94, 62);

    if (this.engineOff) {
      ctx.fillStyle = '#2d4540';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GPS STANDBY', 48, 36);
      this.gpsTex.needsUpdate = true;
      return;
    }

    // Draw upcoming road spline ahead of car on the tiny phosphor GPS!
    const baseX = this._roadX(this.carDist);
    ctx.strokeStyle = '#3ea67c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const dd = i * 5.0;
      const rx = this._roadX(this.carDist + dd) - baseX;
      const px = 48 + Math.max(-36, Math.min(36, rx * 2.4));
      const py = 52 - i * 3.2;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Car triangle marker at bottom center
    ctx.fillStyle = '#f0d66c';
    ctx.beginPath();
    ctx.moveTo(48, 46);
    ctx.lineTo(44, 54);
    ctx.lineTo(52, 54);
    ctx.closePath();
    ctx.fill();

    // Distance remaining to destination (Shornjays on Opening Drive; Old Bridge on Return Drive!)
    const targetDist = this.returnMode ? this.returnStopDist : this.parkStopDist;
    const remM = Math.max(0, Math.round(targetDist - this.carDist));
    ctx.fillStyle = this.returnMode ? '#ffbe70' : '#92e8c4';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'left';
    const destLabel = this.returnMode ? 'OLD BRIDGE' : 'SHORNJAYS';
    ctx.fillText(remM <= 6 ? destLabel : `${remM}m`, 5, 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5ca888';
    ctx.fillText('GPS', 91, 11);

    this.gpsTex.needsUpdate = true;
  }

  _initEnvironment() {
    const roadTex = makeCanvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = '#363d4a';
      ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 2) {
        for (let x = 0; x < 64; x += 2) {
          const v = 42 + Math.floor(Math.random() * 20);
          ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = '#252a30';
      ctx.fillRect(0, 0, 6, 64);
      ctx.fillRect(58, 0, 6, 64);
      ctx.fillStyle = 'rgba(210, 218, 226, 0.62)';
      ctx.fillRect(7, 0, 2, 64);
      ctx.fillRect(55, 0, 2, 64);
      ctx.fillStyle = 'rgba(232, 194, 86, 0.85)';
      ctx.fillRect(30, 5, 4, 24);
      ctx.fillRect(30, 40, 4, 20);
    });
    const roadMat = createPS1Material({ map: roadTex });

    const groundTex = makeCanvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = '#111a18';
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#182620' : '#0b1214';
        ctx.fillRect(Math.floor(Math.random() * 64), Math.floor(Math.random() * 64), 3, 3);
      }
    });
    const groundMat = createPS1Material({ map: groundTex });

    this.roadSegs = [];
    this.segLen = 4.0;
    this.numSegs = 30;
    const roadGeo = new THREE.PlaneGeometry(7.2, this.segLen + 0.14, 6, 3);
    roadGeo.rotateX(-Math.PI / 2);
    const bankGeo = new THREE.PlaneGeometry(46.0, this.segLen + 0.25, 6, 2);
    bankGeo.rotateX(-Math.PI / 2);

    const postMat = createPS1Material({ color: 0x333840 });
    const reflMat = createPS1Material({ color: 0xff8c30, emissive: 0xd96218, emissiveIntensity: 0.95 });

    for (let i = 0; i < this.numSegs; i++) {
      const seg = new THREE.Group();
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.position.y = 0.02;
      const groundMesh = new THREE.Mesh(bankGeo, groundMat);
      groundMesh.position.y = -0.02;
      seg.add(roadMesh, groundMesh);

      const postL = new THREE.Group();
      const pBodyL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.09), postMat);
      pBodyL.position.y = 0.41;
      const pRefL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.10), reflMat);
      pRefL.position.y = 0.72;
      postL.add(pBodyL, pRefL);
      postL.position.set(-4.0, 0, 0);
      const postR = postL.clone();
      postR.position.x = 4.0;
      seg.add(postL, postR);

      this.scene.add(seg);
      this.roadSegs.push({ group: seg, roadMesh, groundMesh, postL, postR, segIdx: -999 });
    }

    const trunkMat = createPS1Material({ color: 0x3b2c22 });
    const pineDark = createPS1Material({ color: 0x132b24 });
    const pineMid  = createPS1Material({ color: 0x1a3830 });

    const makeTree = (seed) => {
      const g = new THREE.Group();
      const hScale = 0.85 + (seed % 7) * 0.11;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 5), trunkMat);
      trunk.position.y = 1.6;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.05, 4.4, 6), pineDark);
      c1.position.y = 4.4;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 4.0, 6), pineMid);
      c2.position.y = 6.9;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.6, 5), pineDark);
      c3.position.y = 9.2;
      g.add(trunk, c1, c2, c3);
      g.scale.set(0.9 + (seed % 3) * 0.15, hScale, 0.9 + ((seed + 1) % 3) * 0.15);
      return g;
    };

    this.treePool = [];
    for (let i = 0; i < 160; i++) {
      const tree = makeTree(i);
      this.scene.add(tree);
      this.treePool.push({ mesh: tree, slot: -999 });
    }

    // Distant amber tower light winking far beyond the dark pines
    const distBulbMat = createPS1Material({ color: 0xffc870, emissive: 0xffaa44, emissiveIntensity: 1.0 });
    this.distantLight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), distBulbMat);
    this.distantLight.position.set(-18, 6.5, -(this.bridgeStartDist - 26));
    this.scene.add(this.distantLight);
  }

  /**
   * Reflective roadside landmarks guiding the player naturally toward Shornjays (no HUD arrows!).
   */
  _initRoadLandmarks() {
    const postMat = createPS1Material({ color: 0x454b54 });
    const makeSign = (dist, side, title, sub, bg = '#d49d28', fg = '#141416') => {
      const tex = makeCanvasTexture(128, 64, (ctx, w, h) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = fg;
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(title, w / 2, 28);
        ctx.font = 'bold 12px monospace';
        ctx.fillText(sub, w / 2, 48);
      });
      const mat = createPS1Material({ map: tex, emissive: bg === '#1b3d2f' ? 0x204a36 : 0x553b08, emissiveMap: tex, emissiveIntensity: 0.45 });
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.3, 0.09), postMat);
      post.position.y = 1.15;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.80, 0.08), mat);
      board.position.y = 2.05;
      g.add(post, board);
      g.position.set(this._roadX(dist) + side * 4.5, 0, -dist);
      g.rotation.y = this._roadHeading(dist);
      this.scene.add(g);
    };

    makeSign(this._distAtTime(8.5),  1, 'WINDING ROAD', 'NEXT 2 KM');
    makeSign(this.bridgeStartDist - 18, 1, 'NARROW BRIDGE', 'SLOW TO 35');
    makeSign(this.lotStartDist - 16, 1, 'SHORNJAYS', 'ENTRANCE AHEAD', '#1b3d2f', '#e8f4ec');
  }

  /**
   * Builds one isolated oncoming commuter sedan passing cleanly on the straight early stretch
   * (0:09 – 0:18, strictly opposite lane, never anywhere near the bridge or Shorn encounter!).
   */
  _initPassingVehicle() {
    const g = new THREE.Group();
    const bodyMat = createPS1Material({ color: 0x303944 });
    const glassMat = createPS1Material({ color: 0x101620 });
    const headMat = createPS1Material({ color: 0xfff0c8, emissive: 0xffe4a0, emissiveIntensity: 1.0 });
    const tailMat = createPS1Material({ color: 0xd82820, emissive: 0xc21e18, emissiveIntensity: 0.9 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 4.1), bodyMat);
    body.position.y = 0.56;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 2.0), glassMat);
    cab.position.set(0, 1.14, 0.15);
    g.add(body, cab);

    for (const sx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headMat);
      hl.position.set(sx, 0.64, 2.06);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.15, 0.08), tailMat);
      tl.position.set(sx, 0.64, -2.06);
      g.add(hl, tl);
    }
    const glow = new THREE.PointLight(0xffebc0, 18.0, 18.0, 1.4);
    glow.position.set(0, 0.8, 3.2);
    g.add(glow);

    g.visible = false;
    this.scene.add(g);
    this.passingCar = g;
    this.passingMeetDist = this._distAtTime(14.0);
  }

  _initBridge() {
    const bridgeLen = this.bridgeEndDist - this.bridgeStartDist;
    const midDist = (this.bridgeStartDist + this.bridgeEndDist) * 0.5;
    const bx = this._roadX(midDist);

    const g = new THREE.Group();
    g.position.set(bx, 0, -midDist);

    const plankTex = makeCanvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = '#524030';
      ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? '#634d39' : '#463527';
        ctx.fillRect(0, y, 64, 7);
        ctx.fillStyle = '#1d1510';
        ctx.fillRect(0, y + 7, 64, 1);
      }
    });
    plankTex.wrapS = THREE.RepeatWrapping;
    plankTex.wrapT = THREE.RepeatWrapping;
    plankTex.repeat.set(2, Math.max(8, Math.round(bridgeLen / 3.5)));

    const plankMat = createPS1Material({ map: plankTex });
    const rustSteel = createPS1Material({ color: 0x56606d });
    const woodBeam = createPS1Material({ color: 0x5c4430 });
    const warnTex = makeCanvasTexture(32, 32, (ctx) => {
      ctx.fillStyle = '#d49a22';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#141416';
      for (let i = -32; i < 64; i += 10) {
        ctx.beginPath();
        ctx.moveTo(i, 0); ctx.lineTo(i + 5, 0); ctx.lineTo(i - 27, 32); ctx.lineTo(i - 32, 32);
        ctx.closePath(); ctx.fill();
      }
    });
    const warnMat = createPS1Material({ map: warnTex, emissive: 0x4a330a, emissiveIntensity: 0.45 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.24, bridgeLen + 4), plankMat);
    deck.position.y = 0.04;
    g.add(deck);

    const numBays = Math.max(8, Math.round(bridgeLen / 18));
    const bayStep = bridgeLen / numBays;
    for (const side of [-1, 1]) {
      const rx = side * 2.75;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, bridgeLen + 2), rustSteel);
      topRail.position.set(rx, 1.15, 0);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, bridgeLen + 2), woodBeam);
      midRail.position.set(rx, 0.62, 0);
      const upperChord = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, bridgeLen), rustSteel);
      upperChord.position.set(rx, 3.85, 0);
      g.add(topRail, midRail, upperChord);
    }

    for (let i = 0; i <= numBays; i++) {
      const zLocal = bridgeLen / 2 - i * bayStep;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 0.22), rustSteel);
        post.position.set(side * 2.75, 1.95, zLocal);
        g.add(post);

        if (i < numBays) {
          const diagLen = Math.hypot(bayStep, 3.4);
          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, diagLen), rustSteel);
          diag.position.set(side * 2.75, 2.0, zLocal - bayStep / 2);
          diag.rotation.x = Math.atan2(3.4, bayStep) * (i % 2 === 0 ? 1 : -1);
          g.add(diag);
        }
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.20, 0.22), rustSteel);
      cross.position.set(0, 3.85, zLocal);
      g.add(cross);
    }

    for (const endZ of [bridgeLen / 2 + 1.5, -bridgeLen / 2 - 1.5]) {
      for (const side of [-1, 1]) {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.12), warnMat);
        sign.position.set(side * 2.95, 0.72, endZ);
        g.add(sign);
      }
    }

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, bridgeLen + 14),
      createPS1Material({ color: 0x050914 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -7.5;
    g.add(water);

    this.scene.add(g);
    this.bridgeGroup = g;
  }

  /**
   * Builds the 3D Old Bridge Fuel Spill Marker & Burning Flames VFX for Night 5 Good Ending ("THE BRIDGE").
   */
  _initBridgeFire() {
    const bx = this._roadX(this.bridgeStartDist);
    const bz = -this.bridgeStartDist;

    // Fuel spill & lighter ignition marker on near bridge planks
    const spillMat = createPS1Material({
      color: 0x1a150e,
      emissive: 0x5c3a0e,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.85,
    });
    this.bridgeFuelMarker = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.04, 10), spillMat);
    this.bridgeFuelMarker.position.set(bx, 0.19, bz - 2.2);
    this.bridgeFuelMarker.visible = false;
    this.scene.add(this.bridgeFuelMarker);

    // Bridge Fire Group spanning 26 meters down the wooden bridge deck & side trusses!
    const fg = new THREE.Group();
    fg.visible = false;
    this.scene.add(fg);
    this.bridgeFireGroup = fg;
    this.bridgeFlames = [];
    this.bridgeEmbers = [];
    this.bridgeFireLights = [];

    const flameOuter = createPS1Material({ color: 0xff5a12, emissive: 0xff4008, emissiveIntensity: 1.6, transparent: true, opacity: 0.90 });
    const flameInner = createPS1Material({ color: 0xffe470, emissive: 0xffcb34, emissiveIntensity: 1.9, transparent: true, opacity: 0.94 });
    const emberMat = createPS1Material({ color: 0xffb238, emissive: 0xff7b14, emissiveIntensity: 1.8 });

    for (let i = 0; i < 22; i++) {
      // Frame both timber bridge rails & rear deck blaze cleanly so Upright Shorn's silhouette
      // stands unmistakably backlit in the center fire corridor!
      const isRearCenter = i >= 16 && (i % 3 === 0);
      const side = isRearCenter ? 0 : ((i % 2 === 0) ? -1.85 : 1.85);
      const zOff = -1.2 - i * 1.15;
      const sc = isRearCenter ? 1.15 : (0.85 + (i % 4) * 0.18);
      const pair = new THREE.Group();
      pair.position.set(bx + side + Math.sin(i * 2.1) * 0.28, 0.18, bz + zOff);
      const o = new THREE.Mesh(new THREE.ConeGeometry(0.55 * sc, 2.2 * sc, 6), flameOuter);
      o.position.y = 1.05 * sc;
      const inn = new THREE.Mesh(new THREE.ConeGeometry(0.30 * sc, 1.50 * sc, 5), flameInner);
      inn.position.y = 0.72 * sc;
      pair.add(o, inn);
      fg.add(pair);
      this.bridgeFlames.push({ grp: pair, baseScale: sc, phase: i * 0.93 });
    }

    for (let i = 0; i < 34; i++) {
      const em = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), emberMat);
      const ex = bx + (Math.random() - 0.5) * 5.2;
      const ez = bz - Math.random() * 24.0;
      em.position.set(ex, 0.4 + Math.random() * 4.5, ez);
      fg.add(em);
      this.bridgeEmbers.push({ mesh: em, bx: ex, bz: ez, speed: 1.2 + Math.random() * 2.0, phase: Math.random() * 6.28 });
    }

    for (const zOff of [-3.5, -10.5, -18.0]) {
      const fl = new THREE.PointLight(0xff6b1c, 0.0, 28.0, 1.0);
      fl.position.set(bx, 2.6, bz + zOff);
      fg.add(fl);
      this.bridgeFireLights.push(fl);
    }
  }

  _initShornEncounter() {
    this.shornModel = createCharacterModel('shorn');
    this.shornRoot = this.shornModel.root;
    this.shornRoot.visible = false;
    this.scene.add(this.shornRoot);
  }

  _initFacilityExterior() {
    const lotX = this._roadX(this.parkStopDist);
    const lotZ = -this.parkStopDist;

    const g = new THREE.Group();
    g.position.set(lotX, 0, lotZ);

    const lotMat = createPS1Material({ color: 0x2a303b });
    const facadeMat = createPS1Material({ color: 0x4c5462 });
    const trimMat = createPS1Material({ color: 0x282d38 });
    const warmWinMat = createPS1Material({ color: 0xffe4a8, emissive: 0xe6b55c, emissiveIntensity: 0.92 });
    const dimWinMat = createPS1Material({ color: 0x809eb8, emissive: 0x425b78, emissiveIntensity: 0.55 });

    const apron = new THREE.Mesh(new THREE.PlaneGeometry(36, 46, 8, 8), lotMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.03, -2);
    g.add(apron);

    const stripeMat = createPS1Material({ color: 0x9fa6ac });
    for (let sx = -10; sx <= 10; sx += 3.2) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 5.2), stripeMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(sx, 0.045, -7.2);
      g.add(line);
    }

    const bldg = new THREE.Mesh(new THREE.BoxGeometry(28, 7.6, 14), facadeMat);
    bldg.position.set(0, 3.8, -20.0);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.42, 14.6), trimMat);
    roofCap.position.set(0, 7.75, -20.0);
    const entryCanopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 2.4), trimMat);
    entryCanopy.position.set(0, 3.25, -12.0);
    g.add(bldg, roofCap, entryCanopy);

    const entryGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), warmWinMat);
    entryGlass.position.set(0, 1.35, -12.95);
    g.add(entryGlass);

    const signTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#141a24';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d4aa52';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fff2cc';
      ctx.font = 'bold 30px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SHORNJAYS', w / 2, 36);
      ctx.fillStyle = '#92b8d4';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('OFFICES & SUITES // EST. 1998', w / 2, 54);
    });
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.72),
      createPS1Material({ map: signTex, emissive: 0xffe4aa, emissiveMap: signTex, emissiveIntensity: 0.95 })
    );
    signMesh.position.set(0, 4.45, -12.90);
    g.add(signMesh);

    for (const wx of [-9.5, -5.5, 5.5, 9.5]) {
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.45), warmWinMat);
      w1.position.set(wx, 1.95, -12.95);
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), wx < 0 ? warmWinMat : dimWinMat);
      w2.position.set(wx, 5.65, -12.95);
      g.add(w1, w2);
    }

    const poleMat = createPS1Material({ color: 0x2a2e36 });
    const lampBulb = createPS1Material({ color: 0xffd58a, emissive: 0xffbd59, emissiveIntensity: 1.0 });
    for (const px of [-8.2, 8.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), poleMat);
      pole.position.set(px, 3.1, -9.8);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.45), lampBulb);
      head.position.set(px, 6.15, -9.5);
      const pt = new THREE.PointLight(0xffcb7a, 62.0, 32.0, 1.15);
      pt.position.set(px, 5.7, -9.2);
      g.add(pole, head, pt);
    }
    const entryLight = new THREE.PointLight(0xffe0a4, 38.0, 22.0, 1.2);
    entryLight.position.set(0, 2.9, -11.4);
    g.add(entryLight);

    const carColors = [0x3d2428, 0x26384a, 0x3b4238];
    const parkedXs = [-7.8, -4.6, 5.4];
    parkedXs.forEach((cx, idx) => {
      const pc = new THREE.Group();
      const bodyM = createPS1Material({ color: carColors[idx] });
      const winM = createPS1Material({ color: 0x101620 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 4.1), bodyM);
      body.position.y = 0.56;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.58, 2.0), winM);
      cab.position.set(0, 1.15, 0.15);
      pc.add(body, cab);
      pc.position.set(cx, 0, -7.2);
      g.add(pc);
    });

    this.scene.add(g);
    this.facilityGroup = g;
  }

  start(opts = {}) {
    if (opts && (opts.seatIndex !== undefined || opts.occupiedSeats !== undefined)) {
      this.setMultiplayerSeat(opts.seatIndex ?? this.seatIndex, opts.occupiedSeats ?? [0]);
    }
    this.returnMode = false;
    this.bridgePhase = 'idle';
    this.bridgeBurnT = 0;
    this.bridgeShornCued = false;
    if (this.bridgeFuelMarker) this.bridgeFuelMarker.visible = false;
    if (this.bridgeFireGroup) this.bridgeFireGroup.visible = false;
    if (this.camera.parent !== this.camMount) {
      this.camMount.add(this.camera);
    }
    this.camera.position.set(0, 0, 0);
    this.scene.background.setHex(0x060b18);
    this.scene.fog.color.setHex(0x060b18);
    this.scene.fog.near = 9.0;
    this.scene.fog.far = 68.0;

    this.active = true;
    this.t = 0;
    this.carDist = 0;
    this.speed = 13.8;
    this.prevSpeed = 13.8;
    this.accel = 0;
    this.engineOff = false;
    this.inPark = false;
    this.parkCuePlayed = false;
    this.bridgeCuePlayed = false;
    this.shornMusicCut = false;
    this.autoSignalDone = false;
    this.fadeAlpha = 1.0;

    this.latOffset = 0.72;
    this.latVel = 0;
    this.steerInput = 0;
    this.wheelAngle = 0;
    this.suspY = 0;
    this.suspVel = 0;
    this.chassisPitch = 0;
    this.chassisRoll = 0;
    this.bumpJolt = 0;
    this.bumpCooldown = 0;
    this.scratchLevel = 0;
    if (this.scratchMat) this.scratchMat.opacity = 0;

    this.headLagZ = 0;
    this.headSwayX = 0;
    this.headRoll = 0;
    this.headPitch = 0;

    this.gear = 3;
    this.rpm = 2250;
    this.shiftTimer = 0;

    this.turnSignal = 0;
    this.signalBlinkTimer = 0;
    this.signalOn = false;
    this.wipersOn = false;
    this.wiperPhase = 0;
    this.radioOn = true;

    this.lookYaw = 0;
    this.lookPitch = -0.05;
    this._syncWorldAtTime(0, 0.016, null);
    this._redrawDashboard();
    this._redrawRadio();
    this._redrawGPS();
  }

  stop() {
    this.active = false;
    this.returnMode = false;
    this.bridgePhase = 'idle';
    if (this.bridgeFuelMarker) this.bridgeFuelMarker.visible = false;
    if (this.bridgeFireGroup) this.bridgeFireGroup.visible = false;
    if (this.camera.parent !== this.camMount) {
      this.camMount.add(this.camera);
      this.camera.position.set(0, 0, 0);
    }
  }

  /**
   * NIGHT 5 NON-CANON GOOD ENDING ("THE BRIDGE"):
   * Reuses the EXACT same car cockpit, everyday driving physics, forest road, Old Timber Bridge,
   * and upright Form B Shorn model — ZERO duplicate driving code!
   */
  startReturnDrive(opts = {}) {
    this.start(opts);
    this.returnMode = true;
    this.bridgePhase = 'driving';
    this.bridgeBurnT = 0;
    this.bridgeShornCued = false;
    this.t = 0;
    this.carDist = Math.max(0, this.returnStopDist - 230.0);
    this.speed = 13.0;
    this.prevSpeed = 13.0;
    this.radioOn = false;
    this.shornMusicCut = true;
    this.inPark = false;
    this.engineOff = false;
    this.fadeAlpha = 1.0;
    this.shornRoot.visible = false;
    this.shornRoot.scale.set(1, 1, 1);
    if (this.passingCar) this.passingCar.visible = false;
    if (this.bridgeFuelMarker) this.bridgeFuelMarker.visible = false;
    if (this.bridgeFireGroup) this.bridgeFireGroup.visible = false;
    this._syncReturnDrive(0.016, null, null);
    this._redrawDashboard();
    this._redrawRadio();
    this._redrawGPS();
  }

  seekReturnDriveToBridge() {
    if (!this.returnMode) return;
    this.t = 24.5;
    this.carDist = this.returnStopDist;
    this.speed = 0;
    this.inPark = true;
    this._enterBridgeOnFoot();
  }

  _enterBridgeOnFoot() {
    this.bridgePhase = 'on_foot';
    this.inPark = true;
    this.speed = 0;
    this.turnSignal = 0;
    const bx = this._roadX(this.bridgeStartDist);
    const bz = -this.bridgeStartDist;
    this.bridgeIgnitePos.set(bx, 0.25, bz - 2.2);

    // Park car straight facing the Old Bridge deck with halogen beams lighting up the timber planks!
    this.carRig.position.set(bx + 1.05, 0, bz + 8.6);
    this.carRig.rotation.set(0, 0, 0);
    for (const hl of this.headlights) hl.intensity = 165.0;
    this.nearBeam.intensity = 42.0;
    this.farBeam.intensity = 65.0;

    // Detach player camera outside driver's door for playable 1st-person bridge walk!
    this.scene.add(this.camera);
    this.footPos.set(bx - 0.65, 1.62, bz + 7.2);
    this.footYaw = 0.0;
    this.footPitch = -0.04;
    this.camera.position.copy(this.footPos);
    this.camera.rotation.set(this.footPitch, this.footYaw, 0);
    if (this.bridgeFuelMarker) this.bridgeFuelMarker.visible = true;
  }

  canIgniteBridge() {
    if (!this.returnMode || this.bridgePhase !== 'on_foot') return false;
    const d = Math.hypot(this.footPos.x - this.bridgeIgnitePos.x, this.footPos.z - this.bridgeIgnitePos.z);
    return d <= 4.4;
  }

  igniteBridge(audio) {
    if (!this.returnMode || this.bridgePhase !== 'on_foot') return false;
    this.bridgePhase = 'burning';
    this.bridgeBurnT = 0;
    this.bridgeShornCued = false;
    if (this.bridgeFuelMarker) this.bridgeFuelMarker.visible = false;
    if (this.bridgeFireGroup) this.bridgeFireGroup.visible = true;
    audio?.playIgniteWhoosh?.();
    return true;
  }

  _syncReturnDrive(dt, audio, keys) {
    const safeDt = Math.max(0.004, Math.min(0.05, dt));
    const rem = Math.max(0, this.returnStopDist - this.carDist);

    // Smooth ~22s urgent forest drive decelerating naturally in front of the Old Timber Bridge!
    let targetSpeed = rem > 36 ? 13.8 : (rem > 10 ? 7.5 : Math.max(0, rem * 0.72));
    if (!this.isPassenger) {
      if (rem > 20 && keys?.KeyW) targetSpeed = Math.min(16.8, targetSpeed + 2.4);
      else if (rem > 12 && keys?.KeyS) targetSpeed = Math.max(5.5, targetSpeed - 3.5);
    }
    if (rem <= 0.45) {
      targetSpeed = 0;
      this.inPark = true;
    }

    const accelRate = targetSpeed < this.speed ? 3.8 : 2.3;
    this.prevSpeed = this.speed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, safeDt * accelRate);
    if (this.speed < 0.05 && targetSpeed === 0) this.speed = 0;
    this.accel = (this.speed - this.prevSpeed) / safeDt;
    this.carDist = Math.min(this.returnStopDist, this.carDist + this.speed * safeDt);
    this._updateTransmission(safeDt);

    // Steering & lane keeping
    const rawSteer = this.isPassenger ? 0 : ((keys?.KeyA ? -1 : 0) + (keys?.KeyD ? 1 : 0));
    this.steerInput += (rawSteer * (this.inPark ? 0 : 1) - this.steerInput) * Math.min(1, safeDt * 7.0);
    const speedSens = 1.0 / (1.0 + this.speed * 0.088);
    const prefLane = rem < 32 ? 0.0 : 0.72;
    const assistPull = (Math.abs(rawSteer) < 0.1 || rem < 24) ? 2.4 : 0.65;
    const steerForce = this.steerInput * (this.speed > 0.2 ? 3.9 * speedSens : 0) + (prefLane - this.latOffset) * assistPull;
    this.latVel += (steerForce - this.latVel * 3.8) * safeDt;
    this.latOffset = Math.max(-2.0, Math.min(2.0, this.latOffset + this.latVel * safeDt));

    const cx = this._roadX(this.carDist);
    const cz = -this.carDist;
    const heading = this._roadHeading(this.carDist);
    const aheadHeading = this._roadHeading(this.carDist + 10.0);
    let turnDiff = aheadHeading - heading;
    while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
    while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;

    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const worldX = cx + rightX * this.latOffset;
    const worldZ = cz + rightZ * this.latOffset;

    const roadExcite = this.speed > 0.3
      ? Math.sin(this.carDist * 0.72) * Math.sin(this.carDist * 1.54) * 0.24 * Math.min(1.2, this.speed / 12.0)
      : 0;
    const suspForce = -42.0 * this.suspY - 8.6 * this.suspVel + roadExcite;
    this.suspVel += suspForce * safeDt;
    this.suspY += this.suspVel * safeDt;

    const targetPitch = Math.max(-0.042, Math.min(0.032, this.accel * 0.0085));
    const latAccel = (turnDiff * this.speed * 0.16) - this.latVel * 0.45;
    const targetRoll = Math.max(-0.048, Math.min(0.048, -latAccel * 0.022));
    this.chassisPitch += (targetPitch - this.chassisPitch) * Math.min(1, safeDt * 5.2);
    this.chassisRoll  += (targetRoll  - this.chassisRoll)  * Math.min(1, safeDt * 5.5);

    this.carRig.position.set(worldX, 0, worldZ);
    this.carRig.rotation.set(0, heading - this.latVel * 0.024, 0);
    this.chassis.position.set(0, this.suspY + Math.sin(this.t * 36) * 0.0014, 0);
    this.chassis.rotation.set(this.chassisPitch, 0, this.chassisRoll);

    this.camMount.position.set(this.camBasePos.x, this.camBasePos.y + this.suspY * 0.35, this.camBasePos.z);
    this.wheelAngle += (Math.max(-2.1, Math.min(2.1, turnDiff * 3.5 - this.steerInput * 1.15)) - this.wheelAngle) * Math.min(1, safeDt * 9.0);
    this.steeringWheel.rotation.z = this.wheelAngle;
    this.camera.rotation.set(this.lookPitch, this.lookYaw, 0);

    for (const hl of this.headlights) hl.intensity = 155.0;
    this.nearBeam.intensity = 40.0;
    this.farBeam.intensity = 60.0;

    // Recycle road segments & trees smoothly toward bridge
    const baseSeg = Math.floor(this.carDist / this.segLen) - 4;
    for (let i = 0; i < this.numSegs; i++) {
      const idx = baseSeg + i;
      const rec = this.roadSegs[i];
      const segDist = idx * this.segLen;
      const segOnBridge = segDist > this.bridgeStartDist - 2 && segDist < this.bridgeEndDist + 2;
      rec.group.position.set(this._roadX(segDist), 0, -segDist);
      rec.group.rotation.y = this._roadHeading(segDist);
      rec.roadMesh.visible = !segOnBridge;
      rec.groundMesh.visible = !segOnBridge;
      rec.postL.visible = !segOnBridge && (idx % 6 === 0);
      rec.postR.visible = !segOnBridge && (idx % 6 === 0);
    }
    const treeStep = 1.65;
    const baseSlot = Math.floor(this.carDist / treeStep) - 10;
    for (let i = 0; i < this.treePool.length; i++) {
      const slot = baseSlot + i;
      const rec = this.treePool[i];
      const td = slot * treeStep;
      if (td > this.bridgeStartDist - 5 && td < this.bridgeEndDist + 5) { rec.mesh.visible = false; continue; }
      const h1 = Math.abs(Math.sin(slot * 12.9898) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(slot * 78.233 + 1.7) * 23421.631) % 1;
      const side = (slot % 2 === 0) ? -1 : 1;
      rec.mesh.visible = true;
      rec.mesh.position.set(this._roadX(td) + side * (5.4 + h1 * 14.5), -0.1, -td);
      rec.mesh.rotation.y = h2 * Math.PI * 2;
    }

    this.fadeAlpha = this.t < 1.2 ? (1.0 - this.t / 1.2) : 0.0;
    if (rem <= 0.6 && this.speed <= 0.15) {
      audio?.playSwitchClick?.(0.82);
      audio?.updateCarAudio?.({ speed: 0, rpm: 0, engineRunning: false });
      this._enterBridgeOnFoot();
    }
  }

  _updateBridgeOnFoot(dt, audio, keys) {
    const bx = this._roadX(this.bridgeStartDist);
    const bz = -this.bridgeStartDist;
    const moveSpd = 3.2;
    let mx = 0, mz = 0;
    const sinY = Math.sin(this.footYaw), cosY = Math.cos(this.footYaw);
    if (keys?.KeyW) { mx -= sinY; mz -= cosY; }
    if (keys?.KeyS) { mx += sinY; mz += cosY; }
    if (keys?.KeyA) { mx -= cosY; mz += sinY; }
    if (keys?.KeyD) { mx += cosY; mz -= sinY; }
    const mlen = Math.hypot(mx, mz);
    if (mlen > 0.01) {
      this.footPos.x += (mx / mlen) * moveSpd * dt;
      this.footPos.z += (mz / mlen) * moveSpd * dt;
    }
    this.footPos.x = Math.max(bx - 2.15, Math.min(bx + 2.15, this.footPos.x));
    this.footPos.z = Math.max(bz - 4.8, Math.min(bz + 9.2, this.footPos.z));
    const bob = mlen > 0.01 ? Math.sin(this.t * 9.5) * 0.04 : 0;
    this.camera.position.set(this.footPos.x, 1.62 + bob, this.footPos.z);
    this.camera.rotation.set(this.footPitch, this.footYaw, 0);
    this.fadeAlpha = 0;
  }

  _updateBridgeBurning(dt, audio) {
    this.bridgeBurnT += dt;
    const bt = this.bridgeBurnT;
    const bx = this._roadX(this.bridgeStartDist);
    const bz = -this.bridgeStartDist;

    // Smoothly retreat camera onto the safe road apron while preserving player free-look!
    const targetZ = bz + 6.4;
    const targetX = bx - 0.35;
    this.footPos.x += (targetX - this.footPos.x) * Math.min(1, dt * 1.8);
    this.footPos.z += (targetZ - this.footPos.z) * Math.min(1, dt * 1.8);
    this.camera.position.set(this.footPos.x, 1.64, this.footPos.z);
    this.camera.rotation.set(this.footPitch, this.footYaw, 0);

    // Fire growth & roaring flames across bridge deck
    const fireLvl = bt < 2.2 ? Math.min(1.0, bt / 2.2) : (bt > 12.2 ? Math.max(0.25, 1.0 - (bt - 12.2) * 0.25) : 1.0);
    audio?.updateFireAudio?.(fireLvl);

    for (const f of this.bridgeFlames) {
      const flick = 0.8 + Math.sin(this.t * 15 + f.phase) * 0.18 + Math.cos(this.t * 24 + f.phase) * 0.10;
      const sc = fireLvl * flick;
      f.grp.scale.set(sc, sc * (0.95 + Math.sin(this.t * 11 + f.phase) * 0.2), sc);
      f.grp.rotation.y = this.t * 1.3 + f.phase;
    }
    for (const em of this.bridgeEmbers) {
      em.mesh.position.y += em.speed * dt;
      em.mesh.position.x = em.bx + Math.sin(this.t * 2.8 + em.phase) * 0.55;
      if (em.mesh.position.y > 7.5) em.mesh.position.y = 0.4;
    }
    for (let i = 0; i < this.bridgeFireLights.length; i++) {
      const pulse = 0.84 + Math.sin(this.t * 17 + i * 2.2) * 0.16;
      this.bridgeFireLights[i].intensity = 46.0 * fireLvl * pulse;
    }

    // Upright Form B SHORN arrives onto the blazing bridge & is defeated in the flames!
    if (bt >= 1.8 && bt <= 13.0) {
      this.shornRoot.visible = true;
      if (!this.bridgeShornCued && bt >= 2.1) {
        this.bridgeShornCued = true;
        audio?.playShornCue?.(0);
      }
      if (bt < 8.4) {
        const u = (bt - 1.8) / 6.6; // Stalks from far bridge toward center flames!
        const sz = bz - 22.0 + u * 15.2;
        this.shornRoot.position.set(bx, 0.16, sz);
        this.shornRoot.rotation.set(0, 0, 0);
        this.shornRoot.scale.set(1, 1, 1);
        animateCharacterModel(this.shornModel, 'walk', this.t, bt * 3.4, true, { formBlend: 1.0 });
      } else {
        // Engulfed by the burning bridge — staggers, collapses & dissolves into fire!
        const dU = Math.min(1.0, (bt - 8.4) / 4.4);
        if (dU < 0.08 && !this._bridgeDeathScream) {
          this._bridgeDeathScream = true;
          audio?.playShornCue?.(0);
        }
        const shakeX = (Math.random() - 0.5) * 0.24 * (1 - dU);
        this.shornRoot.position.set(bx + shakeX, 0.16 - dU * 1.15, bz - 6.8);
        this.shornRoot.rotation.set(dU * 1.35, Math.sin(bt * 9) * 0.25, dU * 0.45);
        const shrink = Math.max(0.05, 1.0 - Math.max(0, (dU - 0.55) / 0.45));
        this.shornRoot.scale.set(shrink, shrink, shrink);
        animateCharacterModel(this.shornModel, 'jumpscare', this.t, bt * 6.0, true, { formBlend: 1.0 });
      }
    } else {
      this.shornRoot.visible = false;
    }

    // Pre-dawn clearing once Shorn is destroyed (12.8..15.4s)
    if (bt >= 12.6) {
      const dawn = Math.min(1, (bt - 12.6) / 2.6);
      this.scene.background.setRGB(0.04 + dawn * 0.08, 0.06 + dawn * 0.10, 0.12 + dawn * 0.16);
      this.scene.fog.color.copy(this.scene.background);
      this.fadeAlpha = Math.min(1.0, Math.max(0, (bt - 13.8) / 1.6));
    } else {
      this.fadeAlpha = 0;
    }

    if (bt >= 15.4) {
      this.bridgePhase = 'done';
      this.active = false;
      this._bridgeDeathScream = false;
      audio?.updateFireAudio?.(0);
      return { finished: true, endingId: 'the_bridge', fadeAlpha: 1.0 };
    }
    return { finished: false, fadeAlpha: this.fadeAlpha, phase: 'burning', burnT: bt };
  }

  /**
   * Optional cockpit micro-interaction handler (Turn signals Z/C, Radio R, Wipers X, Ignition I).
   */
  /**
   * Configures local player seat (0 = Driver/Host, 1..3 = Passenger) and displays
   * seated teammate silhouettes in the other occupied seats of the single shared vehicle!
   */
  setMultiplayerSeat(seatIndex = 0, occupiedSeats = [0]) {
    this.seatIndex = Math.max(0, Math.min(3, seatIndex || 0));
    this.isPassenger = this.seatIndex > 0;
    const anchor = this.SEAT_CAM_POS[this.seatIndex] || this.SEAT_CAM_POS[0];
    this.camBasePos.copy(anchor);
    this.camMount.position.copy(anchor);
    const occSet = new Set(Array.isArray(occupiedSeats) ? occupiedSeats : [0]);
    this.seatAvatars.forEach((av, idx) => {
      av.visible = occSet.has(idx) && idx !== this.seatIndex;
    });
  }

  getNetworkDriveState() {
    return {
      t: +this.t.toFixed(3),
      carDist: +this.carDist.toFixed(3),
      speed: +this.speed.toFixed(3),
      latOffset: +this.latOffset.toFixed(3),
      steerInput: +this.steerInput.toFixed(3),
      turnSignal: this.turnSignal,
      wipersOn: this.wipersOn,
      radioOn: this.radioOn,
      inPark: this.inPark,
      engineOff: this.engineOff,
      returnMode: this.returnMode,
      bridgePhase: this.bridgePhase,
      bridgeBurnT: +this.bridgeBurnT.toFixed(3),
    };
  }

  /**
   * Synchronizes passenger clients smoothly to the shared vehicle state relayed by the server!
   */
  applyNetworkDriveState(net, dt, audio) {
    if (!net) return;
    if (typeof net.t === 'number') {
      const drift = net.t - this.t;
      if (Math.abs(drift) > 0.65) this.t = net.t;
      else this.t += drift * Math.min(1, dt * 8.0);
    }
    if (typeof net.carDist === 'number') {
      const dd = net.carDist - this.carDist;
      if (Math.abs(dd) > 4.0) this.carDist = net.carDist;
      else this.carDist += dd * Math.min(1, dt * 10.0);
    }
    if (typeof net.speed === 'number') this.speed += (net.speed - this.speed) * Math.min(1, dt * 10.0);
    if (typeof net.latOffset === 'number') this.latOffset += (net.latOffset - this.latOffset) * Math.min(1, dt * 10.0);
    if (typeof net.steerInput === 'number') this.steerInput = net.steerInput;
    if (typeof net.turnSignal === 'number') this.turnSignal = net.turnSignal;
    if (typeof net.wipersOn === 'boolean') this.wipersOn = net.wipersOn;
    if (typeof net.radioOn === 'boolean' && net.radioOn !== this.radioOn) {
      this.radioOn = net.radioOn;
      if (!this.shornMusicCut && !this.engineOff) {
        if (this.radioOn) audio?.playSoundtrack?.('drive', 0.35);
        else audio?.fadeOutMusic?.(0.3);
      }
      this._redrawRadio();
    }
    if (typeof net.inPark === 'boolean') this.inPark = net.inPark;
    if (typeof net.engineOff === 'boolean') this.engineOff = net.engineOff;

    if (this.returnMode && net.bridgePhase) {
      if (net.bridgePhase === 'on_foot' && this.bridgePhase === 'driving') {
        this._enterBridgeOnFoot();
        // Offset each player slightly beside the parked car so teammates stand side-by-side cleanly!
        const sideOff = (this.seatIndex - 1.5) * 0.72;
        this.footPos.x += sideOff;
      } else if (net.bridgePhase === 'burning' && this.bridgePhase !== 'burning') {
        this.igniteBridge(audio);
      }
      if (net.bridgePhase === 'burning' && typeof net.bridgeBurnT === 'number') {
        if (Math.abs(net.bridgeBurnT - this.bridgeBurnT) > 0.5) this.bridgeBurnT = net.bridgeBurnT;
      }
      if (this.bridgePhase === 'driving') {
        this.fadeAlpha = Math.max(0, 1.0 - this.t / 1.4);
        this._syncReturnDrive(dt, audio, null);
      } else if (this.bridgePhase === 'on_foot') {
        this._updateBridgeOnFoot(dt, audio, null);
      } else if (this.bridgePhase === 'burning') {
        this._updateBridgeBurning(dt, audio);
      }
      return;
    }

    // Smoothly advance fade-in / fade-out and synchronize 3D car, headlights, Shorn encounter & cabin audio!
    if (this.t < 2.2) this.fadeAlpha = Math.max(0, 1.0 - this.t / 2.2);
    else if (this.t > 73.2) this.fadeAlpha = Math.min(1.0, (this.t - 73.2) / 1.8);
    else this.fadeAlpha = 0.0;
    this._syncWorldAtTime(this.t, dt, audio, null);
  }

  handleKeyPress(code, audio) {
    if (!this.active || this.isPassenger) return false;
    if (code === 'KeyZ') {
      this.turnSignal = (this.turnSignal === -1) ? 0 : -1;
      this.signalBlinkTimer = 0;
      this.signalOn = this.turnSignal !== 0;
      audio?.playSwitchClick?.(1.1);
      this._redrawDashboard();
      return true;
    }
    if (code === 'KeyC') {
      this.turnSignal = (this.turnSignal === 1) ? 0 : 1;
      this.signalBlinkTimer = 0;
      this.signalOn = this.turnSignal !== 0;
      audio?.playSwitchClick?.(1.1);
      this._redrawDashboard();
      return true;
    }
    if (code === 'KeyR' && !this.shornMusicCut && !this.engineOff) {
      this.radioOn = !this.radioOn;
      audio?.playSwitchClick?.(0.95);
      if (this.radioOn) audio?.playSoundtrack?.('drive', 0.4);
      else audio?.fadeOutMusic?.(0.35);
      this._redrawRadio();
      return true;
    }
    if (code === 'KeyX') {
      this.wipersOn = !this.wipersOn;
      audio?.playSwitchClick?.(1.22);
      return true;
    }
    if (code === 'KeyI' && this.t >= 68.5 && !this.engineOff) {
      this.inPark = true;
      this.engineOff = true;
      this.turnSignal = 0;
      audio?.playSwitchClick?.(0.72);
      audio?.fadeOutMusic?.(0.5);
      this._redrawDashboard();
      this._redrawRadio();
      this._redrawGPS();
      return true;
    }
    return false;
  }

  seekTo(sec) {
    this.t = Math.max(0, Math.min(OPENING_DURATION_DRIVE, sec));
    this.carDist = this._distAtTime(this.t);
    this.speed = this._scriptedSpeed(this.t);
    this.prevSpeed = this.speed;
    this.accel = 0;
    this.inPark = this.t >= 70.5;
    this.engineOff = this.t >= 71.2;
    this.parkCuePlayed = this.t >= 71.2;
    this.bridgeCuePlayed = this.t >= 22.0;
    this.shornMusicCut = this.t >= 36.2;
    this.latOffset = (this.carDist > this.bridgeStartDist - 4 && this.carDist < this.bridgeEndDist + 4) || this.t >= 60.5 ? 0.0 : 0.72;
    this.latVel = 0;
    this._syncWorldAtTime(this.t, 0.016, null);
    this._redrawDashboard();
    this._redrawRadio();
    this._redrawGPS();
  }

  applyLookDelta(dx, dy) {
    if (this.returnMode && (this.bridgePhase === 'on_foot' || this.bridgePhase === 'burning')) {
      this.footYaw -= dx;
      this.footPitch = Math.max(-0.75, Math.min(0.75, this.footPitch - dy));
      return;
    }
    this.lookYaw = Math.max(-1.22, Math.min(1.22, this.lookYaw - dx));
    this.lookPitch = Math.max(-0.42, Math.min(0.52, this.lookPitch - dy));
  }

  _updateTransmission(dt) {
    if (this.inPark || this.engineOff) {
      this.gear = 0;
      this.rpm += ((this.engineOff ? 0 : 780) - this.rpm) * Math.min(1, dt * 6);
      this.shiftTimer = 0;
      return;
    }

    const kmh = this.speed * 3.6;
    const targetGear = kmh < 18 ? 1 : (kmh < 33 ? 2 : (kmh < 47 ? 3 : 4));
    if (targetGear !== this.gear) {
      if (targetGear > this.gear) {
        this.shiftTimer = 0.28; // Subtle automatic upshift torque dip!
      }
      this.gear = targetGear;
    }
    if (this.shiftTimer > 0) this.shiftTimer = Math.max(0, this.shiftTimer - dt);

    const gearRatios = [0, 3.4, 2.15, 1.48, 1.08];
    const ratio = gearRatios[this.gear] || 1.4;
    const rawRpm = 820 + kmh * 34 * ratio + Math.max(0, this.accel) * 140;
    const shiftDip = this.shiftTimer > 0 ? 0.82 : 1.0;
    const targetRpm = Math.max(800, Math.min(4400, rawRpm * shiftDip));
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 7.5);
  }

  _syncWorldAtTime(sec, dt = 0.016, audio = null, keys = null) {
    const safeDt = Math.max(0.004, Math.min(0.05, dt));
    const onBridge = this.carDist > this.bridgeStartDist - 1.5 && this.carDist < this.bridgeEndDist + 1.5;
    const inShornZone = sec >= 36.0 && sec <= 53.5;
    const inLotZone = sec >= 60.5;

    // 1. Guided Everyday Speed Physics (player W/S nudges naturally; gentle cruise assist keeps 90s pace!)
    const refSpeed = this._scriptedSpeed(sec);
    const refDist = this._distAtTime(sec);
    let targetSpeed = refSpeed;

    if (!this.inPark && !inShornZone && !inLotZone && !this.isPassenger) {
      if (keys?.KeyW) targetSpeed = Math.min(16.6, refSpeed + 2.4);      // Up to ~60 km/h
      else if (keys?.KeyS) targetSpeed = Math.max(7.2, refSpeed - 4.2);  // Gentle everyday brake
    }
    // Gentle distance synchronization so 90s landmarks always land cleanly on beat
    const distErr = refDist - this.carDist;
    targetSpeed = Math.max(0, targetSpeed + Math.max(-2.6, Math.min(2.6, distErr * 0.55)));
    if (this.inPark || sec >= 70.5) targetSpeed = 0;

    const shiftTorque = this.shiftTimer > 0 ? 0.55 : 1.0;
    const accelRate = (targetSpeed < this.speed ? 3.8 : 2.1) * shiftTorque;
    this.prevSpeed = this.speed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, safeDt * accelRate);
    if (this.speed < 0.03 && targetSpeed === 0) this.speed = 0;
    this.accel = (this.speed - this.prevSpeed) / safeDt;

    this.carDist = Math.min(this.parkStopDist, this.carDist + this.speed * safeDt);
    this._updateTransmission(safeDt);

    // 2. Speed-Sensitive Everyday Steering + Gentle Lane Keeping + Forgiving Curb Collisions
    const rawSteer = this.isPassenger ? 0 : ((keys?.KeyA ? -1 : 0) + (keys?.KeyD ? 1 : 0));
    const steerCap = this.inPark ? 0 : 1;
    this.steerInput += (rawSteer * steerCap - this.steerInput) * Math.min(1, safeDt * 7.0);

    // Speed-sensitive authority: agile at low speeds, calm & stable at 50 km/h
    const speedSens = 1.0 / (1.0 + this.speed * 0.088);
    const preferredLane = (onBridge || inLotZone || inShornZone) ? 0.0 : 0.72;
    const assistPull = (Math.abs(rawSteer) < 0.1 || inLotZone) ? 2.4 : 0.65;
    const steerForce = this.steerInput * (this.speed > 0.2 ? 3.9 * speedSens : 0) + (preferredLane - this.latOffset) * assistPull;
    this.latVel += (steerForce - this.latVel * 3.8) * safeDt;
    this.latOffset += this.latVel * safeDt;

    const maxLat = onBridge ? 1.48 : (inLotZone ? 1.25 : 2.12);
    if (this.bumpCooldown > 0) this.bumpCooldown -= safeDt;
    if (Math.abs(this.latOffset) > maxLat) {
      const side = Math.sign(this.latOffset);
      this.latOffset = side * maxLat;
      if (Math.abs(this.latVel) > 0.25 && this.bumpCooldown <= 0 && this.speed > 1.5) {
        this.bumpCooldown = 0.75;
        this.bumpJolt = 0.055;
        this.suspVel += 0.35;
        this.scratchLevel = Math.min(0.75, this.scratchLevel + 0.24);
        if (this.scratchMat) this.scratchMat.opacity = this.scratchLevel;
        audio?.playCarBump?.(side * 0.7);
      }
      this.latVel = -side * Math.max(0.35, Math.abs(this.latVel) * 0.35);
    }

    // 3. Road Spline Transform, Soft Spring-Damper Suspension & Body Weight
    const cx = this._roadX(this.carDist);
    const cz = -this.carDist;
    const heading = this._roadHeading(this.carDist);
    const aheadHeading = this._roadHeading(this.carDist + 10.0);
    let turnDiff = aheadHeading - heading;
    while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
    while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;

    // Lateral offset perpendicular to road heading
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const worldX = cx + rightX * this.latOffset;
    const worldZ = cz + rightZ * this.latOffset;

    // Velocity-sensitive road surface micro-bumps (uneven forest asphalt & rhythmic timber bridge planks!)
    let roadExcite = 0;
    if (this.speed > 0.3) {
      const freq = onBridge ? 2.35 : 0.72;
      const bump = Math.sin(this.carDist * freq) * Math.sin(this.carDist * freq * 2.13);
      roadExcite = bump * (onBridge ? 0.58 : 0.24) * Math.min(1.2, this.speed / 12.0);
    }
    const suspForce = -42.0 * this.suspY - 8.6 * this.suspVel + roadExcite;
    this.suspVel += suspForce * safeDt;
    this.suspY += this.suspVel * safeDt;
    this.bumpJolt = Math.max(0, this.bumpJolt - safeDt * 0.18);

    // Soft chassis pitch (dips forward on braking, squats gently on acceleration) & turn body roll
    const targetPitch = Math.max(-0.042, Math.min(0.032, this.accel * 0.0085));
    const latAccel = (turnDiff * this.speed * 0.16) - this.latVel * 0.45;
    const targetRoll = Math.max(-0.048, Math.min(0.048, -latAccel * 0.022));
    this.chassisPitch += (targetPitch - this.chassisPitch) * Math.min(1, safeDt * 5.2);
    this.chassisRoll  += (targetRoll  - this.chassisRoll)  * Math.min(1, safeDt * 5.5);

    const idleVib = this.engineOff ? 0 : Math.sin(sec * 36.0) * 0.0014;
    this.carRig.position.set(worldX, 0, worldZ);
    this.carRig.rotation.set(0, heading - this.latVel * 0.024, 0);

    this.chassis.position.set(0, this.suspY + idleVib, 0);
    this.chassis.rotation.set(this.chassisPitch, 0, this.chassisRoll);

    // 4. Velocity-Sensitive Driver Head Inertia (acceleration lag, braking dip, subtle turn lean!)
    const tgtHeadZ = Math.max(-0.042, Math.min(0.034, this.accel * 0.011));
    const tgtHeadX = Math.max(-0.032, Math.min(0.032, latAccel * 0.014));
    const tgtHeadRoll = Math.max(-0.024, Math.min(0.024, latAccel * 0.012));
    const tgtHeadPitch = Math.max(-0.028, Math.min(0.018, this.accel * 0.006));
    this.headLagZ   += (tgtHeadZ   - this.headLagZ)   * Math.min(1, safeDt * 5.8);
    this.headSwayX  += (tgtHeadX   - this.headSwayX)  * Math.min(1, safeDt * 5.2);
    this.headRoll   += (tgtHeadRoll - this.headRoll)  * Math.min(1, safeDt * 5.2);
    this.headPitch  += (tgtHeadPitch - this.headPitch)* Math.min(1, safeDt * 5.5);

    const joltX = this.bumpJolt > 0 ? Math.sin(sec * 65) * this.bumpJolt * 0.4 : 0;
    this.camMount.position.set(
      this.camBasePos.x + this.headSwayX + joltX,
      this.camBasePos.y + this.suspY * 0.35,
      this.camBasePos.z + this.headLagZ
    );

    // 5. Synchronized 3D Steering Wheel, Air Freshener, Ignition Key & Windshield Wipers!
    const targetWheel = Math.max(-2.1, Math.min(2.1, turnDiff * 3.5 - this.steerInput * 1.15));
    this.wheelAngle += (targetWheel - this.wheelAngle) * Math.min(1, safeDt * 9.0);
    this.steeringWheel.rotation.z = this.wheelAngle;
    this.freshener.rotation.z = Math.sin(sec * 2.2) * 0.06 - latAccel * 0.14;
    this.ignitionKey.rotation.x = this.engineOff ? 0.0 : 0.55;

    // Optional Windshield Wipers animation
    if (this.wipersOn) {
      this.wiperPhase += safeDt * 3.4;
      const sweep = (Math.sin(this.wiperPhase) * 0.5 + 0.5); // 0..1
      const side = Math.cos(this.wiperPhase) >= 0 ? 1 : -1;
      if (side !== this.wiperTickSide && audio) {
        this.wiperTickSide = side;
        audio.playWiperSweep?.();
      }
      const ang = -1.32 + sweep * 1.55;
      for (const wp of this.wipers) wp.rotation.z = ang;
    } else {
      for (const wp of this.wipers) wp.rotation.z += (-1.32 - wp.rotation.z) * Math.min(1, safeDt * 7.0);
    }

    // 6. Headlights & Cabin Illumination fade smoothly when engine shuts off
    const beamPower = this.engineOff ? Math.max(0, 1 - Math.max(0, sec - 71.2) * 1.1) : 1.0;
    for (const hl of this.headlights) hl.intensity = 145.0 * beamPower;
    this.nearBeam.intensity = 36.0 * beamPower;
    this.farBeam.intensity = 54.0 * beamPower;
    this.cabinLight.intensity = this.engineOff ? 0.22 : 2.1;
    this.dashMat.emissiveIntensity = this.engineOff ? 0.14 : 1.0;
    this.radioMat.emissiveIntensity = this.engineOff ? 0.05 : 0.88;
    this.gpsMat.emissiveIntensity = this.engineOff ? 0.06 : 0.85;

    // 7. Recycle Road Segments & Trees
    const baseSeg = Math.floor(this.carDist / this.segLen) - 4;
    for (let i = 0; i < this.numSegs; i++) {
      const idx = baseSeg + i;
      const rec = this.roadSegs[i];
      const segDist = idx * this.segLen;
      const sx = this._roadX(segDist);
      const syaw = this._roadHeading(segDist);

      const segOnBridge = segDist > this.bridgeStartDist - 2 && segDist < this.bridgeEndDist + 2;
      const inLot = segDist > this.parkStopDist - 24;

      rec.group.position.set(sx, 0, -segDist);
      rec.group.rotation.y = syaw;
      rec.roadMesh.visible = !segOnBridge && !inLot;
      rec.groundMesh.visible = !segOnBridge && !inLot;
      const showRefl = !segOnBridge && !inLot && (idx % 6 === 0);
      rec.postL.visible = showRefl;
      rec.postR.visible = showRefl;
    }

    const treeStep = 1.65;
    const baseSlot = Math.floor(this.carDist / treeStep) - 10;
    for (let i = 0; i < this.treePool.length; i++) {
      const slot = baseSlot + i;
      const rec = this.treePool[i];
      const td = slot * treeStep;
      const tOnBridge = td > this.bridgeStartDist - 5 && td < this.bridgeEndDist + 5;
      const inFacilityClearing = td > this.parkStopDist - 30;

      const h1 = Math.abs(Math.sin(slot * 12.9898) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(slot * 78.233 + 1.7) * 23421.631) % 1;
      const side = (slot % 2 === 0) ? -1 : 1;

      if (tOnBridge) { rec.mesh.visible = false; continue; }
      let minClear = 5.4;
      if (td > this.lotStartDist - 40) {
        const clearU = Math.min(1, (td - (this.lotStartDist - 40)) / 50);
        minClear = 5.4 + clearU * 14.5;
      }
      if (inFacilityClearing && td > this.parkStopDist + 14) { rec.mesh.visible = false; continue; }

      const latOff = side * (minClear + h1 * 14.5);
      const rx = this._roadX(td);
      rec.mesh.visible = true;
      rec.mesh.position.set(rx + latOff, -0.1, -td);
      rec.mesh.rotation.y = h2 * Math.PI * 2;
    }

    // 8. Isolated Oncoming Vehicle on Early Forest Stretch (0:09..0:18, opposite left lane!)
    if (this.passingCar) {
      if (sec >= 9.0 && sec <= 18.5) {
        const passDist = this.passingMeetDist + (14.0 - sec) * 14.5;
        const px = this._roadX(passDist) - 1.92;
        this.passingCar.visible = true;
        this.passingCar.position.set(px, 0, -passDist);
        this.passingCar.rotation.y = this._roadHeading(passDist);
      } else {
        this.passingCar.visible = false;
      }
    }

    // 9. Scripted Shorn Road Encounter (0:35 – 0:55) — Quadruped Lamb w/ Zero-Slide IK!
    if (sec >= 34.5 && sec <= 55.8) {
      this.shornRoot.visible = true;
      const roadCX = this._roadX(this.shornRoadDist);
      const sz = -this.shornRoadDist;
      const travDist = this._shornDistAtTime(sec);
      const sx = roadCX - 5.65 + travDist;
      const curSpd = this._shornSpeed(sec);
      const walkAmp = Math.min(1.0, curSpd / 0.72);
      const cycleU = travDist / SHORN_STRIDE_LENGTH;

      let headYaw = 0.0;
      let headRoll = 0.0;
      if (sec >= 41.5 && sec < 49.5) {
        let env = 0;
        if (sec < 43.4) {
          const u = (sec - 41.5) / 1.9;
          env = u * u * (3 - 2 * u);
        } else if (sec < 47.6) {
          env = 1.0;
        } else {
          const u = (sec - 47.6) / 1.9;
          env = 1.0 - (u * u * (3 - 2 * u));
        }
        headYaw = -1.28 * env;
        headRoll = 0.22 * env + Math.sin(sec * 2.0) * 0.04 * env;
      }

      this.shornRoot.position.set(sx, 0.0, sz);
      this.shornRoot.rotation.set(0, Math.PI / 2, 0);
      animateCharacterModel(this.shornModel, 'shorn_dog_walk', sec, cycleU, true, {
        formBlend: 0.0, // Always Form A (Quadruped Lamb) on forest road!
        walkAmp,
        crouch: 0.02 + (1 - walkAmp) * 0.04,
        headYaw,
        headRoll,
      });
    } else {
      this.shornRoot.visible = false;
    }

    // Driver camera combines player cabin look + velocity-sensitive inertia pitch/roll!
    this.camera.rotation.set(this.lookPitch + this.headPitch, this.lookYaw, this.headRoll);

    // Smooth fade-in (0..1.6s) and fade-out into entering Shornjays (73.4..75.0s)
    if (sec < 1.6) this.fadeAlpha = 1.0 - sec / 1.6;
    else if (sec > 73.4) this.fadeAlpha = Math.min(1.0, (sec - 73.4) / 1.6);
    else this.fadeAlpha = 0.0;
  }

  getPhaseCaption(sec = this.t) {
    if (sec < 20)   return '7 PM — FOREST ROAD';
    if (sec < 35)   return '7 PM — OLD TIMBER BRIDGE';
    if (sec < 55)   return '7 PM — ISOLATED FOREST';
    if (sec < 70.5) return '7 PM — SHORNJAYS FACILITY';
    return '7 PM — PARKED AT SHORNJAYS';
  }

  update(dt, audio, keys) {
    if (!this.active) return { finished: false };

    if (keys?.ArrowLeft)  this.applyLookDelta(-dt * 1.4, 0);
    if (keys?.ArrowRight) this.applyLookDelta( dt * 1.4, 0);
    if (keys?.ArrowUp)    this.applyLookDelta(0, -dt * 1.1);
    if (keys?.ArrowDown)  this.applyLookDelta(0,  dt * 1.1);

    this.t += dt;

    // NIGHT 5 NON-CANON GOOD ENDING ("THE BRIDGE") UPDATE BRANCH!
    if (this.returnMode) {
      if (this.bridgePhase === 'driving') {
        this._syncReturnDrive(dt, audio, keys);
        this._dashAccum = (this._dashAccum || 0) + dt;
        if (this._dashAccum >= 0.16) {
          this._dashAccum = 0;
          this._redrawDashboard();
          this._redrawGPS();
        }
        audio?.updateCarAudio?.({
          speed: this.speed,
          rpm: this.rpm,
          gear: this.gear,
          engineRunning: !this.inPark,
          onBridge: false,
          rattle: Math.abs(this.suspVel) * 1.2,
          shifting: this.shiftTimer > 0,
        });
        return { finished: false, fadeAlpha: this.fadeAlpha, phase: this.bridgePhase };
      }
      if (this.bridgePhase === 'on_foot') {
        this._updateBridgeOnFoot(dt, audio, keys);
        return { finished: false, fadeAlpha: 0, phase: 'on_foot', canIgnite: this.canIgniteBridge() };
      }
      if (this.bridgePhase === 'burning') {
        return this._updateBridgeBurning(dt, audio);
      }
      return { finished: true, endingId: 'the_bridge', fadeAlpha: 1.0 };
    }

    // Auto-engage right turn signal smoothly as car turns into Shornjays driveway!
    if (!this.autoSignalDone && this.t >= 60.5) {
      this.autoSignalDone = true;
      this.turnSignal = 1;
      this.signalBlinkTimer = 0;
      this.signalOn = true;
    }

    // Turn signal blinker relay tick
    if (this.turnSignal !== 0 && !this.engineOff) {
      this.signalBlinkTimer += dt;
      if (this.signalBlinkTimer >= 0.38) {
        this.signalBlinkTimer = 0;
        this.signalOn = !this.signalOn;
        audio?.playTurnSignalTick?.(this.signalOn);
        this._redrawDashboard();
      }
    }

    // Shift into Park at 70.5s, ignition off at 71.2s -> quiet pause before exiting car!
    if (!this.inPark && this.t >= 70.5) {
      this.inPark = true;
      this.turnSignal = 0;
      audio?.playSwitchClick?.(0.88);
    }
    const prevOff = this.engineOff;
    if (this.t >= 71.2) this.engineOff = true;

    if (!this.bridgeCuePlayed && this.t >= 22.0) {
      this.bridgeCuePlayed = true;
      audio?.playAnomaly?.('creak', -0.2);
    }

    // ABRUPT MUSIC CUT-OUT the moment Shorn enters the headlights (~0:36.2)!
    if (!this.shornMusicCut && this.t >= 36.2) {
      this.shornMusicCut = true;
      audio?.hardCutMusic?.();
      audio?.playSwitchClick?.(0.62);
      this._redrawRadio();
    }

    if (!prevOff && this.engineOff && !this.parkCuePlayed) {
      this.parkCuePlayed = true;
      audio?.playSwitchClick?.(0.72);
      audio?.fadeOutMusic?.(0.5);
      this._redrawDashboard();
      this._redrawRadio();
      this._redrawGPS();
    }

    this._syncWorldAtTime(this.t, dt, audio, keys);

    // Refresh dashboard & GPS at ~6 Hz
    this._dashAccum = (this._dashAccum || 0) + dt;
    if (this._dashAccum >= 0.16) {
      this._dashAccum = 0;
      this._redrawDashboard();
      this._redrawGPS();
    }

    const onBridge = this.carDist > this.bridgeStartDist && this.carDist < this.bridgeEndDist;
    audio?.updateCarAudio?.({
      speed: this.speed,
      rpm: this.rpm,
      gear: this.gear,
      engineRunning: !this.engineOff,
      onBridge,
      rattle: Math.abs(this.suspVel) * 1.4 + this.bumpJolt * 8.0,
      shifting: this.shiftTimer > 0,
    });

    if (this.t >= OPENING_DURATION_DRIVE) {
      this.active = false;
      audio?.updateCarAudio?.({ speed: 0, rpm: 0, engineRunning: false });
      return { finished: true };
    }
    return { finished: false, fadeAlpha: this.fadeAlpha };
  }
}
