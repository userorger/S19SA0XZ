/**
 * 5 Nights at Shornjays — Core Configuration, Two-Storey NavGraph, Camera Layout, & 6-Character Cast
 *
 * Supports both playable game modes inside the same two-storey 3D building:
 *  - DAY SHIFT: Bright office exploration, Bailey's suite secrets, 5 working coworkers (NO Shorn!)
 *  - NIGHT SHIFT: Late-night security survival against all 6 characters (including Shorn!)
 */

export const GAME_CONFIG = {
  TITLE: '5 NIGHTS AT SHORNJAYS',
  SUBTITLE: 'SHORNJAYS OFFICES & SUITES // 2-STOREY FACILITY',
  NIGHT_DURATION_SECONDS: 360, // 6 minutes = 12:00 AM -> 6:00 AM

  // PS1 semi-pixelated retro visual pipeline
  RENDER_HEIGHT: 256,
  COLOR_DEPTH_STEPS: 32.0,
  DITHER_STRENGTH: 0.64,
  VERTEX_SNAP_GRID: 210.0,

  // Developer Testing Mode Vault code (Security Room Safe)
  DEV_VAULT_CODE: '2568',

  // Building floor elevations
  FLOOR1_Y: 0.0,
  FLOOR1_CEIL: 3.4,
  FLOOR2_Y: 4.0,
  FLOOR2_CEIL: 7.2,
  VENT_CEIL: 1.38,

  // Player physics
  PLAYER_RADIUS: 0.30,
  EYE_HEIGHT: 1.64,
  VENT_EYE_HEIGHT: 0.66,
  WALK_SPEED: 3.55,
  DAY_WALK_SPEED: 4.10,
  CRAWL_SPEED: 2.15,

  // Night shift temperature & overheating
  TEMP_START: 24.0,
  TEMP_MIN: 18.0,
  TEMP_WARN: 42.0,
  TEMP_DANGER: 54.0,
  TEMP_CRITICAL: 63.0,
  TEMP_LETHAL: 70.0,

  // Vent flashlight strobe defense
  STROBE_COOLDOWN: 8.5,
  STROBE_DURATION: 0.45,
  STROBE_STUN_SECONDS: 4.5,
  STROBE_RANGE: 6.5,
};

/**
 * Building maintenance systems active during Night Shift.
 */
export const SYSTEM_DEFS = {
  WEST_FAN: {
    id: 'WEST_FAN',
    label: 'WEST VENT FAN',
    shortLabel: 'W-FAN',
    location: 'WEST VENT DUCT',
    minigame: 'fan_jam',
    decayRate: 0.13,
    description: 'Exhaust fan blades jammed. Cut breaker and clear debris pins.',
  },
  WIRING: {
    id: 'WIRING',
    label: 'CENTRAL WIRING',
    shortLabel: 'WIRING',
    location: 'CENTRAL VENT HUB',
    minigame: 'wire_route',
    decayRate: 0.11,
    description: 'High-voltage conduit arcing. Route color terminals in schematic order.',
  },
  COOLER_COIL: {
    id: 'COOLER_COIL',
    label: 'HVAC COOLER COIL',
    shortLabel: 'COOLER',
    location: 'NORTH VENT COIL',
    minigame: 'cooler_timing',
    decayRate: 0.10,
    description: 'HVAC compressor frequency drifted. Lock oscilloscope timing 3 times.',
  },
  AIR_VALVE: {
    id: 'AIR_VALVE',
    label: 'REAR AIR VALVE',
    shortLabel: 'VALVE',
    location: 'REAR VENT DUCT',
    minigame: 'valve_pressure',
    decayRate: 0.11,
    description: 'Main exhaust damper seized. Crank valve without exceeding safe PSI.',
  },
  OFFICE_FUSES: {
    id: 'OFFICE_FUSES',
    label: 'OFFICE FUSE BOX',
    shortLabel: 'FUSES',
    location: 'SECURITY OFFICE WALL',
    minigame: 'fuse_replace',
    decayRate: 0.09,
    description: 'Security office fuse panel blown. Replace charred amperage cartridges.',
  },
};

/**
 * Complete Two-Storey + Staircase + 1F Vent Waypoint Navigation Graph.
 * Every edge is a straight, unobstructed walkable line through real doorways & stairs.
 */
export const NAV_NODES = {
  // === 1F: GROUND FLOOR WORKPLACE (Y = 0.0) ===
  BACK_ROOM:       { x:   0.0, y: 0.0, z: -12.8, floor: 1, room: 'Back Room',       camId: 'CAM_1F_BACK',  neighbors: ['MAIN_NORTH', 'VENT_REAR'] },
  MAIN_NORTH:      { x:   0.0, y: 0.0, z:  -7.4, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['BACK_ROOM', 'MAIN_NW', 'MAIN_NE', 'MAIN_CENTER'] },
  MAIN_NW:         { x:  -6.8, y: 0.0, z:  -7.4, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_NORTH', 'STORAGE_DOOR', 'MAIN_W_MID'] },
  MAIN_NE:         { x:   6.8, y: 0.0, z:  -7.4, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_NORTH', 'KITCHEN_DOOR', 'MAIN_E_MID'] },
  MAIN_W_MID:      { x:  -6.8, y: 0.0, z:  -3.5, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_NW', 'W_CORR_E', 'MAIN_CENTER'] },
  MAIN_E_MID:      { x:   6.8, y: 0.0, z:  -3.5, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_NE', 'E_CORR_W', 'MAIN_CENTER'] },
  MAIN_CENTER:     { x:   0.0, y: 0.0, z:  -1.8, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_NORTH', 'MAIN_W_MID', 'MAIN_E_MID', 'MAIN_SW', 'MAIN_SE'] },
  MAIN_SW:         { x:  -3.2, y: 0.0, z:   1.2, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_CENTER', 'SW_VEST', 'ENT_W_PASS'] },
  MAIN_SE:         { x:   3.2, y: 0.0, z:   1.2, floor: 1, room: 'Main Hall',       camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_CENTER', 'SE_VEST', 'ENT_E_PASS'] },

  // Storage (Top-Left 1F)
  STORAGE_DOOR:    { x: -10.0, y: 0.0, z:  -7.4, floor: 1, room: 'Storage',         camId: 'CAM_1F_STOR',  neighbors: ['MAIN_NW', 'STORAGE'] },
  STORAGE:         { x: -12.8, y: 0.0, z:  -7.4, floor: 1, room: 'Storage',         camId: 'CAM_1F_STOR',  neighbors: ['STORAGE_DOOR'] },

  // Kitchen / Kitchenette & Break Room (Top-Right 1F)
  KITCHEN_DOOR:    { x:  10.0, y: 0.0, z:  -7.4, floor: 1, room: 'Kitchen',         camId: 'CAM_1F_KITCH', neighbors: ['MAIN_NE', 'KITCHEN'] },
  KITCHEN:         { x:  12.8, y: 0.0, z:  -7.4, floor: 1, room: 'Kitchen',         camId: 'CAM_1F_KITCH', neighbors: ['KITCHEN_DOOR'] },

  // West Corridor -> Security Office NORTH Door (Attack Point 'north')
  W_CORR_E:        { x:  -9.6, y: 0.0, z:  -3.5, floor: 1, room: 'West Corridor',   camId: 'CAM_1F_WCORR', neighbors: ['MAIN_W_MID', 'OFFICE_N_DOOR'] },
  OFFICE_N_DOOR:   { x: -11.2, y: 0.0, z:  -3.3, floor: 1, room: 'West Corridor',   camId: 'CAM_1F_WCORR', neighbors: ['W_CORR_E', 'OFFICE_INSIDE_N'], attackSide: 'north' },

  // SW Vestibule -> Security Office EAST Door (Attack Point 'east')
  SW_VEST:         { x:  -6.3, y: 0.0, z:   1.2, floor: 1, room: 'SW Vestibule',    camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_SW', 'OFFICE_INSIDE_E'], attackSide: 'east' },

  // Inside Office (Daytime NPC walkable points only — Night enemies stop at attackSide doors!)
  OFFICE_INSIDE_N: { x: -11.2, y: 0.0, z:  -0.6, floor: 1, room: 'Security Office', camId: null,           dayOnly: true, neighbors: ['OFFICE_N_DOOR', 'OFFICE_CENTER'] },
  OFFICE_INSIDE_E: { x:  -9.2, y: 0.0, z:   1.2, floor: 1, room: 'Security Office', camId: null,           dayOnly: true, neighbors: ['SW_VEST', 'OFFICE_CENTER'] },
  OFFICE_CENTER:   { x: -11.5, y: 0.0, z:   2.0, floor: 1, room: 'Security Office', camId: null,           dayOnly: true, neighbors: ['OFFICE_INSIDE_N', 'OFFICE_INSIDE_E'] },

  // East Corridor & Party / Conference Room (Bottom-Right 1F)
  E_CORR_W:        { x:  11.2, y: 0.0, z:  -3.5, floor: 1, room: 'East Corridor',   camId: 'CAM_1F_PARTY', neighbors: ['MAIN_E_MID', 'PARTY_N'] },
  SE_VEST:         { x:   6.3, y: 0.0, z:   1.2, floor: 1, room: 'SE Vestibule',    camId: 'CAM_1F_MAIN',  neighbors: ['MAIN_SE', 'PARTY_W'] },
  PARTY_N:         { x:  11.2, y: 0.0, z:  -0.5, floor: 1, room: 'Conference/Party Room', camId: 'CAM_1F_PARTY', neighbors: ['E_CORR_W', 'PARTY_CENTER'] },
  PARTY_W:         { x:   9.2, y: 0.0, z:   1.2, floor: 1, room: 'Conference/Party Room', camId: 'CAM_1F_PARTY', neighbors: ['SE_VEST', 'PARTY_CENTER'] },
  PARTY_CENTER:    { x:  11.6, y: 0.0, z:   2.2, floor: 1, room: 'Conference/Party Room', camId: 'CAM_1F_PARTY', neighbors: ['PARTY_N', 'PARTY_W'] },

  // Entrance & Staircase Base (Bottom-Center 1F — spacious lobby pushed back to Z=+10.6)
  ENT_W_PASS:      { x:  -3.2, y: 0.0, z:   9.2, floor: 1, room: 'Entrance',        camId: 'CAM_1F_ENT',   neighbors: ['MAIN_SW', 'ENTRANCE'] },
  ENT_E_PASS:      { x:   3.2, y: 0.0, z:   9.2, floor: 1, room: 'Entrance',        camId: 'CAM_1F_ENT',   neighbors: ['MAIN_SE', 'ENTRANCE'] },
  ENTRANCE:        { x:   0.0, y: 0.0, z:   9.4, floor: 1, room: 'Entrance',        camId: 'CAM_1F_ENT',   neighbors: ['ENT_W_PASS', 'ENT_E_PASS', 'STAIR_BOT'] },

  // === PHYSICAL GRAND STAIRCASE (1F Z=+8.4 Y=0.0 <-> 2F Z=+2.8 Y=4.0) ===
  STAIR_BOT:       { x:   0.0, y: 0.0, z:   8.4, floor: 1,   room: 'Staircase',     camId: 'CAM_1F_ENT',   neighbors: ['ENTRANCE', 'STAIR_MID'] },
  STAIR_MID:       { x:   0.0, y: 2.0, z:   5.6, floor: 1.5, room: 'Staircase',     camId: 'CAM_2F_HALL',  neighbors: ['STAIR_BOT', 'STAIR_TOP'] },
  STAIR_TOP:       { x:   0.0, y: 4.0, z:   2.3, floor: 2,   room: '2F Hallway',    camId: 'CAM_2F_HALL',  neighbors: ['STAIR_MID', 'HALL2_CENTER'] },

  // === 2F: SECOND FLOOR RESIDENTIAL SUITES (Y = 4.0) ===
  HALL2_CENTER:    { x:   0.0, y: 4.0, z:  -1.2, floor: 2, room: '2F Hallway',      camId: 'CAM_2F_HALL',  neighbors: ['STAIR_TOP', 'BATH2', 'HALL2_W', 'HALL2_E'] },
  BATH2:           { x:   0.0, y: 4.0, z:  -5.8, floor: 2, room: '2F Bathroom',     camId: 'CAM_2F_BATH',  neighbors: ['HALL2_CENTER'] },

  HALL2_W:         { x: -10.5, y: 4.0, z:  -1.6, floor: 2, room: '2F West Hall',    camId: 'CAM_2F_HALL',  neighbors: ['HALL2_CENTER', 'BAILEYS_ROOM', 'BED3_ROOM'] },
  BAILEYS_ROOM:    { x: -10.5, y: 4.0, z:  -6.2, floor: 2, room: "Bailey's Suite",  camId: 'CAM_2F_BED1',  neighbors: ['HALL2_W', 'BED1_BAILEY', 'BED1_SHORN'] },
  BED1_BAILEY:     { x:  -9.0, y: 4.0, z:  -7.2, floor: 2, room: "Bailey's Suite",  camId: 'CAM_2F_BED1',  isBedroom: true, neighbors: ['BAILEYS_ROOM'] },
  BED1_SHORN:      { x: -13.1, y: 4.0, z:  -5.6, floor: 2, room: "Bailey's Suite",  camId: 'CAM_2F_BED1',  isBedroom: true, neighbors: ['BAILEYS_ROOM'] },

  BED3_ROOM:       { x: -10.5, y: 4.0, z:   4.2, floor: 2, room: 'Bedroom 3',       camId: 'CAM_2F_BED3',  neighbors: ['HALL2_W', 'BED3_DAVUD', 'BED3_ARKIN'] },
  BED3_DAVUD:      { x:  -8.4, y: 4.0, z:   4.4, floor: 2, room: 'Bedroom 3',       camId: 'CAM_2F_BED3',  isBedroom: true, neighbors: ['BED3_ROOM'] },
  BED3_ARKIN:      { x: -12.6, y: 4.0, z:   4.4, floor: 2, room: 'Bedroom 3',       camId: 'CAM_2F_BED3',  isBedroom: true, neighbors: ['BED3_ROOM'] },

  HALL2_E:         { x:  10.5, y: 4.0, z:  -1.6, floor: 2, room: '2F East Hall',    camId: 'CAM_2F_HALL',  neighbors: ['HALL2_CENTER', 'BED2_ROOM', 'LIVING_ROOM'] },
  BED2_ROOM:       { x:  10.5, y: 4.0, z:  -6.2, floor: 2, room: 'Bedroom 2',       camId: 'CAM_2F_BED2',  neighbors: ['HALL2_E', 'BED2_ROHAN', 'BED2_SANJAY'] },
  BED2_ROHAN:      { x:   8.4, y: 4.0, z:  -7.2, floor: 2, room: 'Bedroom 2',       camId: 'CAM_2F_BED2',  isBedroom: true, neighbors: ['BED2_ROOM'] },
  BED2_SANJAY:     { x:  12.8, y: 4.0, z:  -7.2, floor: 2, room: 'Bedroom 2',       camId: 'CAM_2F_BED2',  isBedroom: true, neighbors: ['BED2_ROOM'] },
  LIVING_ROOM:     { x:  10.5, y: 4.0, z:   4.2, floor: 2, room: 'Apartment Living Room', camId: 'CAM_2F_LIVE', neighbors: ['HALL2_E'] },

  // === 1F PHYSICALLY EXPLORABLE 3D VENTILATION TUNNEL NETWORK (Y = 0.0, ceiling 1.38m) ===
  VENT_ENTRY:      { x: -17.4, y: 0.0, z:  -0.9, floor: 1, room: 'Vent Entry',      camId: 'CAM_1F_VENT',  isVent: true, neighbors: ['VENT_WEST'], attackSide: 'vent' },
  VENT_WEST:       { x: -17.4, y: 0.0, z:  -4.5, floor: 1, room: 'West Vent Fan',   camId: 'CAM_1F_VENT',  isVent: true, neighbors: ['VENT_ENTRY', 'VENT_CENTRAL'] },
  VENT_CENTRAL:    { x: -17.4, y: 0.0, z:  -8.5, floor: 1, room: 'Central Vent Hub',camId: 'CAM_1F_VENT',  isVent: true, neighbors: ['VENT_WEST', 'VENT_NW_CORNER'] },
  VENT_NW_CORNER:  { x: -17.4, y: 0.0, z: -13.2, floor: 1, room: 'North-West Duct', camId: 'CAM_1F_VENT',  isVent: true, neighbors: ['VENT_CENTRAL', 'VENT_COIL'] },
  VENT_COIL:       { x: -11.8, y: 0.0, z: -13.2, floor: 1, room: 'HVAC Coil Duct',  camId: null,           isVent: true, neighbors: ['VENT_NW_CORNER', 'VENT_REAR'] },
  VENT_REAR:       { x:  -5.6, y: 0.0, z: -13.2, floor: 1, room: 'Rear Valve Duct', camId: null,           isVent: true, neighbors: ['VENT_COIL', 'BACK_ROOM'] },
};

/**
 * 12 Real 3D Security Cameras across BOTH Floors (1F & 2F).
 * Map positions match the 2-storey schematic UI faithfully.
 */
export const CAMERA_DEFS = [
  // === 1F CAMERAS ===
  {
    id: 'CAM_1F_MAIN', floor: 1, code: '1F-01', name: 'MAIN HALL',
    pos: [-8.3, 3.0, -9.8], lookAt: [1.5, 1.2, -1.8], fov: 68,
    tint: [1.02, 1.00, 0.94], baseNoise: 0.06, mapPos: { x: 50, y: 42 },
  },
  {
    id: 'CAM_1F_BACK', floor: 1, code: '1F-02', name: 'BACK ROOM',
    pos: [4.1, 2.9, -14.7], lookAt: [-1.2, 1.1, -11.6], fov: 64,
    tint: [0.88, 0.98, 1.12], baseNoise: 0.09, mapPos: { x: 50, y: 12 },
  },
  {
    id: 'CAM_1F_STOR', floor: 1, code: '1F-03', name: 'STORAGE',
    pos: [-15.4, 2.9, -5.1], lookAt: [-10.5, 1.1, -8.5], fov: 64,
    tint: [1.02, 0.96, 0.86], baseNoise: 0.09, mapPos: { x: 20, y: 34 },
  },
  {
    id: 'CAM_1F_KITCH', floor: 1, code: '1F-04', name: 'KITCHEN',
    pos: [9.5, 2.9, -5.2], lookAt: [13.2, 1.1, -9.2], fov: 66,
    tint: [0.94, 1.04, 1.04], baseNoise: 0.07, mapPos: { x: 80, y: 34 },
  },
  {
    id: 'CAM_1F_PARTY', floor: 1, code: '1F-05', name: 'PARTY / CONF',
    pos: [15.3, 2.9, 5.7], lookAt: [9.8, 1.1, 0.6], fov: 66,
    tint: [1.04, 0.98, 0.92], baseNoise: 0.07, mapPos: { x: 82, y: 74 },
  },
  {
    id: 'CAM_1F_ENT', floor: 1, code: '1F-06', name: 'ENTRANCE / STAIRS',
    pos: [3.9, 2.9, 10.0], lookAt: [-0.6, 1.4, 5.2], fov: 68,
    tint: [0.95, 0.98, 1.08], baseNoise: 0.07, mapPos: { x: 50, y: 88 },
  },
  {
    id: 'CAM_1F_WCORR', floor: 1, code: '1F-07', name: 'WEST CORRIDOR',
    pos: [-8.0, 2.8, -3.5], lookAt: [-13.0, 1.2, -3.4], fov: 64,
    tint: [0.96, 1.00, 1.06], baseNoise: 0.08, mapPos: { x: 24, y: 52 },
  },
  {
    id: 'CAM_1F_VENT', floor: 1, code: '1F-08', name: 'VENT HUB',
    pos: [-17.1, 1.16, -7.8], lookAt: [-17.6, 0.52, -12.8], fov: 74,
    tint: [0.78, 1.18, 0.84], baseNoise: 0.12, mapPos: { x: 7, y: 48 },
  },

  // === 2F CAMERAS ===
  {
    id: 'CAM_2F_HALL', floor: 2, code: '2F-01', name: '2F HALLWAY',
    pos: [-5.5, 6.7, -2.5], lookAt: [2.5, 5.1, 0.8], fov: 68,
    tint: [1.02, 0.96, 0.88], baseNoise: 0.07, mapPos: { x: 50, y: 50 },
  },
  {
    id: 'CAM_2F_BED1', floor: 2, code: '2F-02', name: "BAILEY'S (BED 1)",
    pos: [-15.3, 6.7, -3.6], lookAt: [-9.2, 5.0, -8.4], fov: 66,
    tint: [1.04, 0.99, 0.92], baseNoise: 0.07, mapPos: { x: 21, y: 24 },
  },
  {
    id: 'CAM_2F_BATH', floor: 2, code: '2F-03', name: '2F BATHROOM',
    pos: [4.9, 6.7, -3.6], lookAt: [-1.8, 5.0, -8.5], fov: 64,
    tint: [0.90, 1.02, 1.12], baseNoise: 0.08, mapPos: { x: 50, y: 22 },
  },
  {
    id: 'CAM_2F_BED2', floor: 2, code: '2F-04', name: 'BEDROOM 2',
    pos: [15.3, 6.7, -3.6], lookAt: [9.4, 5.0, -8.2], fov: 66,
    tint: [1.00, 0.96, 0.92], baseNoise: 0.08, mapPos: { x: 79, y: 24 },
  },
  {
    id: 'CAM_2F_BED3', floor: 2, code: '2F-05', name: 'BEDROOM 3',
    pos: [-15.3, 6.7, 7.0], lookAt: [-9.2, 5.0, 3.2], fov: 66,
    tint: [0.96, 1.00, 0.94], baseNoise: 0.09, mapPos: { x: 21, y: 76 },
  },
  {
    id: 'CAM_2F_LIVE', floor: 2, code: '2F-06', name: 'LIVING ROOM',
    pos: [15.3, 6.7, 7.0], lookAt: [9.2, 5.0, 3.2], fov: 66,
    tint: [1.04, 0.98, 0.90], baseNoise: 0.07, mapPos: { x: 79, y: 76 },
  },
];

/**
 * The Six Custom Characters of 5 Nights at Shornjays.
 * Each has a custom sculpted 3D model in characters.js, daytime coworker behavior,
 * and nighttime enemy AI behavior. (Shorn is strictly Night-Only!)
 */
export const CHARACTER_CAST = [
  {
    id: 'rohan',
    name: 'ROHAN',
    dayRole: 'Systems Analyst',
    nightRole: 'THE VOLTAGE STALKER',
    nightOnly: false,
    aiType: 'electrical_stalker',
    activeHour: 0.05,
    dayStartNode: 'MAIN_NORTH',
    dayRoutine: ['MAIN_NORTH', 'BACK_ROOM', 'KITCHEN', 'PARTY_CENTER', 'BED2_ROOM', 'MAIN_CENTER'],
    nightStartNode: 'BED2_ROHAN',
    nightRetreatNode: 'BED2_ROHAN',
    patrolStops: ['HALL2_E', 'STAIR_TOP', 'MAIN_NORTH', 'BACK_ROOM', 'MAIN_W_MID'],
    bedroomIdle: [14, 28],
    roomPause: [7, 13],
    officeChance: 0.45,
    moveSpeed: 1.05,
    aggression: 0.42,
    doorPatience: 9.8,
    blockWait: 3.4,
    dialogues: [
      "Merry Kyrsmas! We're pushing the new Deepwoken update tonight—half the new oath talents still crash the test server if two people cast at once.",
      "Hey—you're covering the late security shift tonight, right? Don't let the wiring in the west vent arc out.",
      "The servers in the Back Room draw crazy voltage after midnight. If the lights start flickering, check the vent hub.",
      "Honestly, once we patch this parry-frame bug we're heading upstairs to Bedroom 2. Nobody stays on 1F past 11 PM.",
    ],
    jumpscare: {
      pitchHz: 185,
      tip: 'ROHAN leaves Bedroom 2 to patrol the Back Room & Main Hall toward the East Door. Track him on 2F-04, 1F-05, and 1F-01, and seal the East Door when he arrives.',
    },
  },
  {
    id: 'shorn',
    name: 'SHORN',
    dayRole: null, // Strictly absent during Day Shift!
    nightRole: 'WOLF IN SHEEP’S CLOTHING',
    nightOnly: true,
    aiType: 'apex_stalker',
    activeHour: 1.35, // Enters after 1:20 AM — builds tension gradually like classic FNAF!
    dayStartNode: null,
    dayRoutine: [],
    nightStartNode: 'BED1_SHORN',
    nightRetreatNode: 'BED1_SHORN',
    patrolStops: ['HALL2_W', 'HALL2_CENTER', 'ENTRANCE', 'MAIN_CENTER', 'MAIN_SW'],
    bedroomIdle: [22, 42],
    roomPause: [8, 15],
    officeChance: 0.62,
    moveSpeed: 1.18,
    aggression: 0.54,
    doorPatience: 8.6,
    blockWait: 3.8,
    dialogues: [],
    jumpscare: {
      pitchHz: 122,
      tip: 'SHORN awakens in Bedroom 1 after 1 AM and slowly descends the staircase into Main Hall. Watch 2F-02, 2F-01 & 1F-06 — use Door Lights and seal BOTH office doors if unsure!',
    },
  },
  {
    id: 'bailey',
    name: 'BAILEY',
    dayRole: 'Operations Lead',
    nightRole: 'THE HEAVY APPROACH',
    nightOnly: false,
    aiType: 'heavy_stalker',
    activeHour: 0.45,
    dayStartNode: 'BAILEYS_ROOM',
    dayRoutine: ['BAILEYS_ROOM', 'LIVING_ROOM', 'PARTY_CENTER', 'KITCHEN', 'MAIN_CENTER', 'BAILEYS_ROOM'],
    nightStartNode: 'BED1_BAILEY',
    nightRetreatNode: 'BED1_BAILEY',
    patrolStops: ['HALL2_W', 'LIVING_ROOM', 'ENTRANCE', 'PARTY_CENTER', 'MAIN_SE', 'MAIN_SW'],
    bedroomIdle: [18, 34],
    roomPause: [8, 14],
    officeChance: 0.48,
    moveSpeed: 0.96,
    aggression: 0.44,
    doorPatience: 9.6,
    blockWait: 3.6,
    dialogues: [
      "Yo, glad you made it through the forest road! Merry Kyrsmas—we're trying to wrap this Deepwoken update before midnight, then ordering food.",
      "Welcome to Shornjays! Feel free to check out my suite upstairs—Bedroom 1, first door on the left.",
      "If you get hungry, Kitchen's on the east side and we left some holiday snacks in the Conference Room.",
      "Just... whatever you find on my desk upstairs about the previous night guard? Don't mention it to management.",
    ],
    jumpscare: {
      pitchHz: 148,
      tip: 'BAILEY leaves his suite (2F-02), walks through the Living Room & stairs, and approaches slowly with heavy footsteps. Listen closely, toggle Door Light, and shut the Blast Door.',
    },
  },
  {
    id: 'davud',
    name: 'DAVUD',
    dayRole: 'HVAC & Logistics (w/ Budgee)',
    nightRole: 'THE COOLER HUNTER',
    nightOnly: false,
    hasBudgee: true,
    aiType: 'cooler_hunter',
    activeHour: 0.80,
    dayStartNode: 'KITCHEN',
    dayRoutine: ['KITCHEN', 'BED3_ROOM', 'MAIN_NE', 'STORAGE', 'LIVING_ROOM', 'OFFICE_CENTER'],
    nightStartNode: 'BED3_DAVUD',
    nightRetreatNode: 'BED3_DAVUD',
    patrolStops: ['HALL2_W', 'ENTRANCE', 'MAIN_NE', 'KITCHEN', 'PARTY_CENTER'],
    bedroomIdle: [20, 38],
    roomPause: [8, 15],
    officeChance: 0.42,
    moveSpeed: 1.04,
    aggression: 0.46,
    doorPatience: 9.2,
    blockWait: 3.5,
    dialogues: [
      "Merry Kyrsmas! I've been fixing Deepwoken boss pathing all afternoon—half the NPCs were walking straight into Layer 2 walls.",
      "Don't mind my Budgee—he just likes smiling at new hires. Keep the office cooler OFF unless you really need it at night.",
      "Seriously, the HVAC compressor vibrates through the whole floor. Sets my Budgee right off after dark.",
      "My birdcage is up in Bedroom 3 if you're touring the upstairs suites. Do NOT feed him after midnight.",
    ],
    jumpscare: {
      pitchHz: 235,
      tip: "DAVUD leaves Bedroom 3 to visit the Kitchen (1F-04) or investigate Cooler noise. If you hear Davud scream in the Kitchen, slam BOTH Security Doors AND watch the West Vent Hatch / [F] Strobe for Davud's Budgee!",
    },
  },
  {
    id: 'arkin',
    name: 'ARKIN',
    dayRole: 'Facilities Technician',
    nightRole: 'THE VENT INFILTRATOR',
    nightOnly: false,
    aiType: 'vent_crawler',
    activeHour: 1.10,
    dayStartNode: 'STORAGE',
    dayRoutine: ['STORAGE', 'BACK_ROOM', 'OFFICE_CENTER', 'BED3_ROOM', 'KITCHEN', 'MAIN_NW'],
    nightStartNode: 'BED3_ARKIN',
    nightRetreatNode: 'BED3_ARKIN',
    patrolStops: ['HALL2_W', 'MAIN_NORTH', 'BACK_ROOM', 'VENT_REAR', 'VENT_COIL', 'VENT_CENTRAL', 'VENT_WEST'],
    bedroomIdle: [24, 42],
    roomPause: [7, 13],
    officeChance: 0.55,
    moveSpeed: 0.92,
    aggression: 0.48,
    doorPatience: 9.4,
    blockWait: 3.4,
    dialogues: [
      "Merry Kyrsmas! Yeah, the Deepwoken map geometry is still missing collision on two bridges—we're staying late to patch it before going upstairs.",
      "I'm the guy who crawls through the west maintenance vents when the fans seize up. Tight squeeze in there.",
      "Watch your head if you go in the ducts at night—take the flash strobe [F] with you just in case.",
      "Storage and the Back Room connect right into the office air shaft. I keep telling Bailey we need heavier grates.",
    ],
    jumpscare: {
      pitchHz: 210,
      tip: 'ARKIN descends from Bedroom 3 into the Back Room and crawls slowly through the 1F Ventilation Network (1F-08). Listen for distant metal scraping, seal the West Vent Hatch, or stun him with [F] Strobe.',
    },
  },
  {
    id: 'sanjay',
    name: 'SANJAY',
    dayRole: 'Night Records Clerk',
    nightRole: 'THE SILENT FLANKER',
    nightOnly: false,
    aiType: 'silent_flanker',
    activeHour: 1.85,
    dayStartNode: 'PARTY_CENTER',
    dayRoutine: ['PARTY_CENTER', 'BED2_ROOM', 'MAIN_CENTER', 'ENTRANCE', 'HALL2_CENTER', 'STORAGE'],
    nightStartNode: 'BED2_SANJAY',
    nightRetreatNode: 'BED2_SANJAY',
    patrolStops: ['HALL2_E', 'MAIN_NW', 'STORAGE', 'W_CORR_E'],
    bedroomIdle: [24, 44],
    roomPause: [9, 16],
    officeChance: 0.50,
    moveSpeed: 1.00,
    aggression: 0.48,
    doorPatience: 9.0,
    blockWait: 3.2,
    dialogues: [
      "Merry Kyrsmas. Still debugging the new Deepwoken mantra animations—one of the swings flings players across the ocean.",
      "You're the new guard? Keep an eye on the upstairs cameras too—not everything stays on the ground floor.",
      "People joke about the name 'Shornjays', but nobody ever sees Shorn during office hours. Funny how that works.",
      "When you check the hallways at night, use the door lights. I walk pretty quiet.",
    ],
    jumpscare: {
      pitchHz: 162,
      tip: 'SANJAY moves almost silently from Bedroom 2 (2F-04) down through Storage (1F-03) and the West Corridor (1F-07). Check cameras regularly and test your North Door Light!',
    },
  },
];

/**
 * Interactive Lore & Environmental Discovery Objects for DAY SHIFT exploration
 * (with special focus on Bailey's Suite + lived-in workplace storytelling).
 */
export const DAY_INSPECTABLES = [
  {
    id: 'bailey_pc',
    title: "BAILEY'S DUAL-CRT DESK",
    location: "Bailey's Suite (2F Bed 1)",
    pos: [-14.2, 5.15, -8.8],
    text: "Open terminal log on Bailey's PC: 'Shift Memo #14 — Upgraded the downstairs Office doors to heavy blast shutters. If the upstairs cameras catch wool dragging down the staircase after 12:30 AM, DO NOT OPEN THE DOOR.'",
  },
  {
    id: 'bailey_hat',
    title: "BAILEY'S SPARE BUCKET HAT & POLAROID",
    location: "Bailey's Suite (2F Bed 1)",
    pos: [-7.2, 4.95, -9.2],
    text: "A neatly folded spare navy bucket hat rests beside a Polaroid of Rohan, Bailey, Davud, Arkin, and Sanjay smiling at the reception desk. Scrawled on the back in red marker: 'WHO IS STANDING BEHIND US IN THE STAIRWELL?'",
  },
  {
    id: 'bailey_board',
    title: "BAILEY'S CORKBOARD",
    location: "Bailey's Suite (2F Bed 1)",
    pos: [-10.5, 5.7, -10.2],
    text: "Pinned blueprints of Shornjays 1F & 2F with red string linking the Staircase, Back Room, and West Vent Shaft. A yellow sticky note reads: 'NEVER FORGET: SHORN ONLY CLOCKS IN AT MIDNIGHT.'",
  },
  {
    id: 'davud_cage',
    title: "BUDGEE CAGE & FEEDING NOTE",
    location: 'Bedroom 3 (2F)',
    pos: [-14.6, 5.1, 6.2],
    text: "A tall brass birdcage filled with millet seeds and tiny shredded office memos. Taped to the perch: 'DAVUD'S BUDGEE — SMILES WHEN HE HEARS THE COOLER. DO NOT FEED AFTER 12:00 AM.'",
  },
  {
    id: 'living_tv',
    title: 'UPSTAIRS APARTMENT CRT TV',
    location: 'Apartment Living Room (2F)',
    pos: [14.8, 5.05, 4.5],
    text: "A local channel weather ticker flickers softly: 'CLEAR SKIES TONIGHT — FACILITY 03 OVERNIGHT POWER LOAD EXPECTED TO SPIKE BETWEEN 3:00 AM AND 5:00 AM.'",
  },
  {
    id: 'conf_whiteboard',
    title: 'CONFERENCE ROOM WHITEBOARD',
    location: 'Party / Conference Room (1F)',
    pos: [15.7, 1.85, 2.0],
    text: "Quarterly office agenda: '1. Fix West Vent Exhaust Fan. 2. Stop leaving pizza boxes on the conference table. 3. Remind night security how the 2F CCTV floor toggle works.'",
  },
  {
    id: 'reception_dir',
    title: 'SHORNJAYS BUILDING DIRECTORY',
    location: 'Main Entrance (1F)',
    pos: [-3.9, 1.85, 8.2],
    text: "1F: Reception, Main Workspace, Security Office, Storage, Kitchenette, Conference/Party Room, Back Room. — 2F: Bailey's Suite (Bed 1), Bathroom, Bedroom 2, Bedroom 3, Staff Apartment.",
  },
  {
    id: 'backroom_log',
    title: 'BACK ROOM SERVER & HVAC LOG',
    location: 'Back Room (1F)',
    pos: [2.8, 1.35, -14.4],
    text: "Maintenance ticket signed by Arkin: 'West vent duct behind the Office connects straight to the HVAC coils and Back Room. Claustrophobic, loud, and something scraped the far grate last Tuesday.'",
  },
];

/**
 * Four Additional Ambient Office Workers — Strictly DAY SHIFT ONLY.
 * Non-hostile background employees with staggered routines, distinct desks,
 * varied movement speeds, and multi-floor office activity.
 */
export const AMBIENT_WORKERS = [
  {
    id: 'worker_ellie',
    name: 'ELLIE',
    dayRole: 'Office Coordinator',
    startNode: 'MAIN_NW',
    deskSeat: { x: -3.4, y: 0.0, z: -8.25, rotY: Math.PI }, // Seated at NW Main Hall workstation facing PC!
    speed: 1.24,
    startDelay: 2.0,
    routine: ['DESK', 'KITCHEN', 'PARTY_CENTER', 'LIVING_ROOM', 'MAIN_CENTER', 'DESK'],
    appearance: {
      skin: '#e0bc9e', hair: '#4a2f1d', shirt: '#4f7363', pants: '#232830', hairStyle: 'bob', height: 1.66,
    },
    dialogues: [
      "Morning! Just getting the Q4 spreadsheets wrapped up before the afternoon standup.",
      "Coffee machine in the kitchenette finally works again—grab a cup if you're touring the floor.",
    ],
  },
  {
    id: 'worker_kai',
    name: 'KAI',
    dayRole: 'IT Support',
    startNode: 'MAIN_NE',
    deskSeat: { x: 3.4, y: 0.0, z: -8.25, rotY: Math.PI }, // Seated at NE Main Hall workstation
    speed: 1.42,
    startDelay: 5.5,
    routine: ['DESK', 'BACK_ROOM', 'STORAGE', 'HALL2_CENTER', 'KITCHEN', 'DESK'],
    appearance: {
      skin: '#c49674', hair: '#191a1e', shirt: '#4c5b75', pants: '#212228', hairStyle: 'short', height: 1.78,
    },
    dialogues: [
      "Checking the network switches between the Back Room and upstairs hallway.",
      "All 14 security feeds across 1F and 2F should be patched cleanly into the Security Office monitor.",
    ],
  },
  {
    id: 'worker_priya',
    name: 'PRIYA',
    dayRole: 'Accounts & Payroll',
    startNode: 'MAIN_SE',
    deskSeat: { x: 3.8, y: 0.0, z: -5.35, rotY: 0 }, // Seated at SE Main Hall workstation
    speed: 1.18,
    startDelay: 8.5,
    routine: ['DESK', 'ENTRANCE', 'KITCHEN', 'HALL2_CENTER', 'LIVING_ROOM', 'DESK'],
    appearance: {
      skin: '#9d7054', hair: '#151314', shirt: '#9c785c', pants: '#242228', hairStyle: 'bun', height: 1.64,
    },
    dialogues: [
      "Quiet morning today—most of the upstairs team are either in Bailey's suite or grabbing lunch.",
      "They just renovated the entrance lobby and put a proper door on the upstairs bathroom.",
    ],
  },
  {
    id: 'worker_tom',
    name: 'TOM',
    dayRole: 'Operations Clerk',
    startNode: 'MAIN_SW',
    deskSeat: { x: -3.8, y: 0.0, z: -5.35, rotY: 0 }, // Seated at SW Main Hall workstation
    speed: 1.34,
    startDelay: 12.0,
    routine: ['DESK', 'PARTY_CENTER', 'ENTRANCE', 'HALL2_E', 'KITCHEN', 'DESK'],
    appearance: {
      skin: '#d9b296', hair: '#6b4c30', shirt: '#6a6f55', pants: '#25282c', hairStyle: 'parted', height: 1.81,
    },
    dialogues: [
      "If you're doing the security walkthrough, don't forget to check the conference room and upstairs apartment.",
      "I always clock out right at 5:30. Let the overnight security handle this building after dark.",
    ],
  },
];

/**
 * Individualized Evening Shift Workplace Activity Profiles for all 5 Main Cast
 * (Rohan, Bailey, Davud, Arkin, Sanjay — NEVER Shorn!) and all 4 existing Ambient Workers
 * (Ellie, Kai, Priya, Tom — NO extra workers!).
 * Every station aligns cleanly with real 3D furniture in world.js and uses semantic
 * animation states that synchronize identically across multiplayer clients!
 */
export const EVENING_ACTIVITY_PROFILES = {
  // === 5 MAIN CAST PERSONALITIES ===
  rohan: {
    // Focused programmer: spends heavy time working at terminals & servers, occasional coffee break
    speed: 1.46,
    activities: [
      { node: 'BED2_ROOM',   pos: [10.8, 4.0, -9.05], rotY: Math.PI,      poses: ['sit_work', 'work_mouse', 'sit_turn', 'sit_stretch'], dur: [12, 18] },
      { node: 'BACK_ROOM',   pos: [-2.8, 0.0, -13.6], rotY: Math.PI,      poses: ['inspect_work', 'write_note', 'read_doc'],            dur: [9, 14] },
      { node: 'MAIN_NORTH',  pos: [-1.6, 0.0, -7.8],  rotY: 0.4,          poses: ['read_doc', 'shuffle_folder', 'check_phone'],         dur: [7, 11] },
      { node: 'KITCHEN',     pos: [13.2, 0.0, -9.02], rotY: Math.PI,      poses: ['drink_mug', 'lean_counter'],                         dur: [8, 12] },
      { node: 'PARTY_CENTER',pos: [15.0, 0.0, 2.0],   rotY: Math.PI / 2,  poses: ['inspect_work', 'write_note'],                        dur: [8, 13] },
    ],
  },
  bailey: {
    // Relaxed operations lead: leans on tables/walls, checks dual-CRT suite, chats & checks phone
    speed: 1.38,
    activities: [
      { node: 'BAILEYS_ROOM',pos: [-13.62, 4.0, -8.8], rotY: -Math.PI/2,  poses: ['sit_turn', 'sit_slouch', 'work_mouse'],              dur: [11, 16] },
      { node: 'BAILEYS_ROOM',pos: [-10.6, 4.0, -9.45], rotY: Math.PI,     poses: ['inspect_work', 'cross_arms', 'stretch'],             dur: [7, 11] },
      { node: 'PARTY_CENTER',pos: [10.62, 0.0, 1.5],   rotY: Math.PI / 2, poses: ['lean_desk', 'lean_one_arm', 'check_phone'],          dur: [9, 14] },
      { node: 'MAIN_CENTER', pos: [-2.0, 0.0, -1.6],   rotY: 0.3,         poses: ['cross_arms', 'check_phone', 'stretch'],              dur: [7, 11] },
      { node: 'LIVING_ROOM', pos: [9.8, 4.0, 3.25],    rotY: 0.0,         poses: ['drink_mug', 'cross_arms', 'check_phone'],            dur: [9, 14] },
      { node: 'KITCHEN',     pos: [12.02, 0.0, -6.2],  rotY: Math.PI / 2, poses: ['lean_desk', 'drink_mug'],                            dur: [8, 12] },
    ],
  },
  davud: {
    // Frequent kitchenette visitor & birdkeeper: leans on kitchen counter, sips mugs, tends Budgee
    speed: 1.42,
    activities: [
      { node: 'KITCHEN',     pos: [11.8, 0.0, -9.02],  rotY: Math.PI,     poses: ['lean_counter', 'drink_mug', 'cook'],                 dur: [10, 16] },
      { node: 'BED3_ROOM',   pos: [-13.65, 4.0, 6.0],  rotY: -Math.PI/2,  poses: ['inspect_work', 'talk', 'stretch'],                   dur: [9, 14] },
      { node: 'MAIN_NW',     pos: [-8.55, 0.0, -8.1],  rotY: Math.PI / 2, poses: ['lean_wall', 'check_phone', 'drink_mug'],             dur: [8, 12] },
      { node: 'LIVING_ROOM', pos: [12.2, 4.0, 3.4],    rotY: -2.2,        poses: ['stretch', 'cross_arms', 'check_phone'],              dur: [7, 11] },
      { node: 'OFFICE_CENTER',pos: [-11.8, 0.0, 1.15], rotY: 0.0,         poses: ['lean_one_arm', 'inspect_work'],                      dur: [7, 11] },
    ],
  },
  arkin: {
    // Hands-on facilities tech: inspects Storage & Back Room HVAC, leans against walls & stretches
    speed: 1.50,
    activities: [
      { node: 'STORAGE',     pos: [-12.6, 0.0, -8.85], rotY: Math.PI,     poses: ['inspect_work', 'write_note', 'stretch'],             dur: [10, 15] },
      { node: 'BACK_ROOM',   pos: [2.35, 0.0, -13.65], rotY: Math.PI,     poses: ['lean_desk', 'read_doc', 'inspect_work'],             dur: [9, 14] },
      { node: 'OFFICE_CENTER',pos: [-14.8, 0.0, 2.1],  rotY: -Math.PI/2,  poses: ['inspect_work', 'write_note', 'cross_arms'],          dur: [8, 12] },
      { node: 'HALL2_CENTER',pos: [2.2, 4.0, -2.55],   rotY: 0.0,         poses: ['lean_wall', 'check_phone', 'stretch'],               dur: [7, 11] },
      { node: 'KITCHEN',     pos: [13.2, 0.0, -9.02],  rotY: Math.PI,     poses: ['drink_mug', 'lean_counter'],                         dur: [7, 11] },
    ],
  },
  sanjay: {
    // Meticulous night records clerk: shuffles folders, reads documents, writes notes at conference & desks
    speed: 1.32,
    activities: [
      { node: 'PARTY_CENTER',pos: [10.62, 0.0, 2.9],   rotY: Math.PI / 2, poses: ['read_doc', 'shuffle_folder', 'lean_one_arm'],        dur: [10, 15] },
      { node: 'BED2_ROOM',   pos: [10.8, 4.0, -9.05],  rotY: Math.PI,     poses: ['sit_slouch', 'work_mouse', 'sit_turn'],              dur: [11, 16] },
      { node: 'MAIN_NORTH',  pos: [-4.5, 0.0, -8.8],   rotY: Math.PI/2,   poses: ['read_doc', 'write_note', 'shuffle_folder'],          dur: [8, 12] },
      { node: 'ENTRANCE',    pos: [3.95, 0.0, 7.6],    rotY: -Math.PI/2,  poses: ['lean_wall', 'read_doc', 'cross_arms'],               dur: [8, 12] },
      { node: 'STORAGE',     pos: [-11.5, 0.0, -6.2],  rotY: 0.8,         poses: ['shuffle_folder', 'write_note'],                      dur: [7, 11] },
    ],
  },

  // === 4 EXISTING AMBIENT WORKERS (NO NEW WORKERS!) ===
  worker_ellie: {
    // Office Coordinator: mostly at NW desk typing/stretching, coffee breaks & conference notes
    speed: 1.24,
    activities: [
      { node: 'MAIN_NW',     pos: [-3.4, 0.0, -8.25],  rotY: Math.PI,     poses: ['sit_work', 'sit_turn', 'sit_stretch'],               dur: [13, 19], isDesk: true },
      { node: 'KITCHEN',     pos: [13.2, 0.0, -9.02],  rotY: Math.PI,     poses: ['drink_mug', 'lean_counter'],                         dur: [8, 12] },
      { node: 'PARTY_CENTER',pos: [10.62, 0.0, 2.2],   rotY: Math.PI / 2, poses: ['write_note', 'read_doc'],                            dur: [8, 13] },
      { node: 'LIVING_ROOM', pos: [8.4, 4.0, 3.6],     rotY: 0.6,         poses: ['drink_mug', 'check_phone'],                          dur: [7, 11] },
    ],
  },
  worker_kai: {
    // IT Support: NE workstation mouse/multi-monitor work, Back Room servers, Storage & phone in 2F hall
    speed: 1.42,
    activities: [
      { node: 'MAIN_NE',     pos: [3.4, 0.0, -8.25],   rotY: Math.PI,     poses: ['work_mouse', 'sit_work', 'sit_turn'],                dur: [12, 18], isDesk: true },
      { node: 'BACK_ROOM',   pos: [-2.2, 0.0, -13.6],  rotY: Math.PI,     poses: ['inspect_work', 'write_note'],                        dur: [9, 14] },
      { node: 'STORAGE',     pos: [-13.2, 0.0, -8.85], rotY: Math.PI,     poses: ['inspect_work', 'shuffle_folder'],                    dur: [8, 12] },
      { node: 'HALL2_CENTER',pos: [-2.4, 4.0, -2.55],  rotY: 0.0,         poses: ['lean_wall', 'check_phone'],                          dur: [7, 11] },
    ],
  },
  worker_priya: {
    // Accounts & Payroll: SE desk folders/slouching, Entrance directory, Kitchenette tea, Living room break
    speed: 1.18,
    activities: [
      { node: 'MAIN_SE',     pos: [3.8, 0.0, -5.35],   rotY: 0.0,         poses: ['sit_slouch', 'sit_work', 'sit_stretch'],             dur: [13, 19], isDesk: true },
      { node: 'ENTRANCE',    pos: [-3.4, 0.0, 8.2],    rotY: -Math.PI/2,  poses: ['read_doc', 'shuffle_folder'],                        dur: [7, 11] },
      { node: 'KITCHEN',     pos: [12.02, 0.0, -6.2],  rotY: Math.PI / 2, poses: ['drink_mug', 'lean_desk'],                            dur: [8, 13] },
      { node: 'HALL2_CENTER',pos: [1.8, 4.0, 0.8],     rotY: Math.PI,     poses: ['cross_arms', 'check_phone'],                         dur: [7, 10] },
    ],
  },
  worker_tom: {
    // Operations Clerk: relaxed wanderer — leans against desks/walls, stretches, checks phone, occasional desk
    speed: 1.34,
    activities: [
      { node: 'MAIN_SW',     pos: [-3.8, 0.0, -5.35],  rotY: 0.0,         poses: ['sit_slouch', 'sit_turn', 'sit_stretch'],             dur: [10, 15], isDesk: true },
      { node: 'PARTY_CENTER',pos: [10.62, 0.0, 3.6],   rotY: Math.PI / 2, poses: ['lean_one_arm', 'lean_desk', 'stretch'],              dur: [9, 14] },
      { node: 'ENTRANCE',    pos: [3.95, 0.0, 6.2],    rotY: -Math.PI/2,  poses: ['lean_wall', 'check_phone', 'cross_arms'],            dur: [8, 12] },
      { node: 'KITCHEN',     pos: [12.6, 0.0, -9.02],  rotY: Math.PI,     poses: ['lean_counter', 'drink_mug'],                         dur: [8, 12] },
    ],
  },
};

/**
 * Evening Shift Workplace Task ("Evening Update Handover") metadata shared across SP & Multiplayer.
 */
export const EVENING_HANDOVER_META = {
  title: 'EVENING UPDATE HANDOVER',
  buildVersion: 'DEEPWOKEN BUILD 4.8-RC2',
  briefing:
    "Before we wrap up for the night, could you grab the printed Deepwoken 4.8 handover packet by the 1F Main Hall printer, double-check the build status on Kai's terminal (or Windows XS), and file it in the inbox tray up in my suite?",
  acknowledgement:
    "Appreciate you getting that handover packet reviewed and filed upstairs! Everything's logged for tonight—feel free to keep exploring, or start Night Shift [N] whenever you're ready.",
  buildNotes: [
    'BUILD TARGET: Deepwoken Update 4.8-RC2 (Holiday Staging)',
    'STATUS: 3 open tickets remaining before midnight freeze',
    '  [OPEN]  #412 — Oath talent cast crash when triggered in tandem (Assigned: Rohan)',
    '  [OPEN]  #418 — Layer 2 boss pathing clips into north pillars (Assigned: Davud)',
    '  [OPEN]  #423 — Eastern bridge plank collision seam missing (Assigned: Arkin)',
    '  [DONE]  #409 — Mantra swing impulse clamping verified (Assigned: Sanjay)',
    'NEXT ACTION: Confirm review & file physical handover packet in 2F Bailey\'s Suite Inbox.',
  ],
};

/**
 * Classic FNAF-Style Gradual Night Pacing Curve:
 *   - 12 AM: Max 1 active enemy outside bedrooms (quiet, atmospheric opening)
 *   -  1 AM: Max 2 active enemies
 *   -  2 AM–6 AM: Strictly capped at max 3 active enemies outside bedrooms!
 */
export function getNightDifficulty(hoursElapsed) {
  const h = Math.max(0, Math.min(6, hoursElapsed));
  const hourIndex = Math.floor(h);
  const maxActiveEnemies = h < 1.0 ? 1 : (h < 2.0 ? 2 : 3);
  return {
    hourIndex,
    maxActiveEnemies,
    aggressionMult: 0.62 + (h / 6) * 0.48 + (h >= 5 ? 0.12 : 0),
    decayMult: 0.30 + (h / 6) * 0.42 + (h >= 4.8 ? 0.10 : 0),
    patienceMult: Math.max(0.76, 1.18 - (h / 6) * 0.36),
    anomalyChance: 0.015 + (h / 6) * 0.045,
  };
}
