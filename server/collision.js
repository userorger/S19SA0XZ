/**
 * 5 Nights at Shornjays — Server-Authoritative Building Collision & Validation
 *
 * Mirrors the exact two-storey walkZones, solid furniture obstacles, staircase slope,
 * and closed-door anti-tunneling boundaries of `js/world.js` so no client can walk
 * through walls, bypass sealed security doors, fly, or teleport!
 *
 * Players do NOT collide solidly with one another so narrow corridors & vents stay smooth.
 */

import { GAME_CONFIG } from '../js/config.js';

const r = GAME_CONFIG.PLAYER_RADIUS;

export const WALK_ZONES = [
  // === 1F ROOMS & DOOR THRESHOLDS (floor: 1, y = 0.0) ===
  { id: '1F_BACK',       floor: 1, minX: -4.6 + r,  maxX:  4.6 - r, minZ: -15.2 + r, maxZ: -10.4 - r },
  { id: '1F_BACK_D',     floor: 1, minX: -1.2 + r,  maxX:  1.2 - r, minZ: -10.8,     maxZ: -10.0 },
  { id: '1F_MAIN_UP',    floor: 1, minX: -9.0 + r,  maxX:  9.0 - r, minZ: -10.4 + r, maxZ:  -3.0 - r },
  { id: '1F_MAIN_LO',    floor: 1, minX: -5.2 + r,  maxX:  5.2 - r, minZ:  -3.6,     maxZ:   3.6 - r },
  { id: '1F_STOR',       floor: 1, minX: -16.0 + r, maxX: -9.0 - r, minZ: -10.4 + r, maxZ:  -4.6 - r },
  { id: '1F_STOR_D',     floor: 1, minX: -9.5,      maxX: -8.5,     minZ:  -8.4 + r, maxZ:  -6.4 - r },
  { id: '1F_KITCH',      floor: 1, minX:  9.0 + r,  maxX: 16.0 - r, minZ: -10.4 + r, maxZ:  -4.6 - r },
  { id: '1F_KITCH_D',    floor: 1, minX:  8.5,      maxX:  9.5,     minZ:  -8.4 + r, maxZ:  -6.4 - r },
  { id: '1F_WCORR',      floor: 1, minX: -16.0 + r, maxX: -9.0 - r, minZ:  -4.6 + r, maxZ:  -2.4 - r },
  { id: '1F_WCORR_D',    floor: 1, minX:  -9.5,     maxX: -8.5,     minZ:  -4.6 + r, maxZ:  -3.0 - r },
  { id: '1F_OFFICE',     floor: 1, minX: -16.0 + r, maxX: -7.4 - r, minZ:  -2.4 + r, maxZ:   6.4 - r },
  { id: '1F_OFF_ND',     floor: 1, minX: -12.2 + r, maxX: -10.2 - r,minZ:  -2.9,     maxZ:  -1.9, blockKey: 'northClosed' },
  { id: '1F_OFF_ED',     floor: 1, minX:  -7.9,     maxX:  -6.9,    minZ:   0.2 + r, maxZ:   2.2 - r, blockKey: 'eastClosed' },
  { id: '1F_SW_VEST',    floor: 1, minX:  -7.4 + r, maxX:  -5.2 - r,minZ:  -2.4 + r, maxZ:   3.6 - r },
  { id: '1F_SW_MAIN_D',  floor: 1, minX:  -5.7,     maxX:  -4.7,    minZ:   0.0 + r, maxZ:   2.4 - r },
  { id: '1F_ECORR',      floor: 1, minX:   9.0 + r, maxX:  16.0 - r,minZ:  -4.6 + r, maxZ:  -2.4 - r },
  { id: '1F_ECORR_D',    floor: 1, minX:   8.5,     maxX:   9.5,    minZ:  -4.6 + r, maxZ:  -3.0 - r },
  { id: '1F_PARTY',      floor: 1, minX:   7.4 + r, maxX:  16.0 - r,minZ:  -2.4 + r, maxZ:   6.4 - r },
  { id: '1F_PARTY_ND',   floor: 1, minX:  10.2 + r, maxX:  12.2 - r,minZ:  -2.9,     maxZ:  -1.9 },
  { id: '1F_PARTY_WD',   floor: 1, minX:   6.9,     maxX:   7.9,    minZ:   0.2 + r, maxZ:   2.2 - r },
  { id: '1F_SE_VEST',    floor: 1, minX:   5.2 + r, maxX:   7.4 - r,minZ:  -2.4 + r, maxZ:   3.6 - r },
  { id: '1F_SE_MAIN_D',  floor: 1, minX:   4.7,     maxX:   5.7,    minZ:   0.0 + r, maxZ:   2.4 - r },
  { id: '1F_ENT_W',      floor: 1, minX:  -4.4 + r, maxX:  -2.0 - r,minZ:   3.2,     maxZ:  10.6 - r },
  { id: '1F_ENT_E',      floor: 1, minX:   2.0 + r, maxX:   4.4 - r,minZ:   3.2,     maxZ:  10.6 - r },
  { id: '1F_ENT_S',      floor: 1, minX:  -4.4 + r, maxX:   4.4 - r,minZ:   8.4 + r, maxZ:  10.6 - r },
  { id: '1F_FRONT_D',    floor: 1, minX:  -1.6 + r, maxX:   1.6 - r,minZ:  10.0,     maxZ:  11.4, blockKey: 'frontLocked' },
  { id: 'EXT_LOT',       floor: 1, minX: -14.2 + r, maxX:  14.2 - r,minZ:  10.6 + r, maxZ:  27.8 - r },

  // === GRAND STAIRCASE ===
  { id: 'STAIRS',        floor: 'stairs', minX: -2.0 + r, maxX: 2.0 - r, minZ: 2.4, maxZ: 8.8 },

  // === 2F RESIDENTIAL SUITES ===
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

  // === 1F VENTILATION NETWORK ===
  { id: 'VENT_HATCH',    floor: 1, isVent: true, minX: -16.5,     maxX: -15.5,    minZ:  -1.6 + r, maxZ:  -0.2 - r, blockKey: 'ventClosed' },
  { id: 'VENT_ENTRY',    floor: 1, isVent: true, minX: -18.2 + r, maxX: -16.0 - r,minZ:  -1.6 + r, maxZ:  -0.2 - r },
  { id: 'VENT_WEST_RUN', floor: 1, isVent: true, minX: -18.2 + r, maxX: -16.6 - r,minZ: -14.0 + r, maxZ:  -0.2 - r },
  { id: 'VENT_NORTH',    floor: 1, isVent: true, minX: -18.2 + r, maxX:  -5.2 - r,minZ: -14.0 + r, maxZ: -12.4 - r },
];

function obs(floor, minX, maxX, minZ, maxZ) {
  return { floor, minX: minX - r, maxX: maxX + r, minZ: minZ - r, maxZ: maxZ + r };
}

export const SOLID_OBSTACLES = [
  // 1F Back Room, Workstations, Printer, Storage, Kitchen, Office Desk, Vault, Party Table, Standees, Parked Car
  obs(1, 2.2, 4.3, -14.2, -11.8),
  obs(1, -4.4, -1.2, -15.1, -13.9),
  obs(1, -4.18, -2.62, -9.35, -8.25),
  obs(1,  2.62,  4.18, -9.35, -8.25),
  obs(1, -4.58, -3.02, -5.35, -4.25),
  obs(1,  3.02,  4.58, -5.35, -4.25),
  obs(1, -5.80, -4.70, -10.25, -9.45), // Main Hall Printer Cabinet
  obs(1, -15.2, -11.2, -10.15, -9.25),
  obs(1, -15.2, -11.2, -5.75, -4.85),
  obs(1,  9.8,  15.9, -10.35, -9.1),
  obs(1, 12.2,  14.2,  -6.9,  -5.5),
  obs(1, -13.5, -10.1,  1.65,  2.75),  // Security Desk
  obs(1, -15.15, -14.25, 5.48, 6.35),  // Security Vault
  obs(1, 14.9,  16.0,  -4.5,  -2.5),
  obs(1, 10.8,  13.6,   0.0,   4.4),   // Conference Table
  obs(1, -3.45, -0.95, 17.3,  21.95),  // Exterior Parked Car
  // 2F Beds, Desks, Bathroom Fixtures, Living Room Sofa
  obs(2, -7.68, -6.32, -9.84, -7.76),
  obs(2, -8.8,  -8.0,  -9.9,  -9.1),
  obs(2, -14.75, -13.65, -9.58, -8.02),
  obs(2, -15.4, -13.8, -4.8,  -4.0),
  obs(2, -6.9,  -5.9,  -4.9,  -3.9),
  obs(2, -4.2,  -1.4, -10.35, -9.3),
  obs(2,  2.3,   5.3,  -9.3,  -7.7),
  obs(2,  3.3,   4.4,  -5.7,  -4.7),
  obs(2,  6.52,  7.88, -9.84, -7.76),
  obs(2, 13.72, 15.08, -9.84, -7.76),
  obs(2, 10.02, 11.58, -10.15, -9.05),
  obs(2, -7.68, -6.32,  4.76,  6.84),
  obs(2, -15.44, -13.36, 2.32, 3.68),
  obs(2, -15.1, -14.1,  5.7,   6.7),
  obs(2,  8.3,  11.3,   5.0,   6.5),
];

function zoneFloorY(zone, z) {
  if (zone.floor === 1) return GAME_CONFIG.FLOOR1_Y;
  if (zone.floor === 2) return GAME_CONFIG.FLOOR2_Y;
  const t = Math.max(0, Math.min(1, (8.4 - z) / (8.4 - 2.8)));
  return t * GAME_CONFIG.FLOOR2_Y;
}

/**
 * Validates and resolves a single server-authoritative movement step.
 * Clamps maximum displacement per tick (anti-teleport / anti-speedhack) and enforces walls & doors.
 */
export function resolveServerPlayerStep(prevX, prevFloorY, prevZ, reqX, reqZ, doorsState, maxStepDist = 1.65) {
  if (!Number.isFinite(reqX) || !Number.isFinite(reqZ)) {
    return { x: prevX, floorY: prevFloorY, z: prevZ, insideVent: prevX < -16.05 && prevFloorY < 1.0, floor: prevFloorY >= 2.2 ? 2 : 1, corrected: true };
  }

  // Clamp requested step distance against maximum legitimate player travel per network interval
  let dx = reqX - prevX;
  let dz = reqZ - prevZ;
  const rawDist = Math.hypot(dx, dz);
  let clamped = false;
  if (rawDist > maxStepDist) {
    const k = maxStepDist / rawDist;
    dx *= k;
    dz *= k;
    clamped = true;
  }

  // Sub-step long requests so players can never tunnel thin closed security shutters or walls
  const subSteps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
  let curX = prevX;
  let curY = prevFloorY;
  let curZ = prevZ;

  const findValidZone = (px, py, pz, x, z) => {
    if (doorsState.ventClosed && py < 1.0 && ((px >= -15.95 && x < -15.8) || (px < -15.95 && x >= -15.95))) return null;
    if (doorsState.northClosed && py < 1.0 && px < -7.4 && ((pz >= -2.35 && z < -2.2) || (pz < -2.35 && z >= -2.35))) return null;
    if (doorsState.eastClosed && py < 1.0 && pz > -2.4 && ((px <= -7.45 && x > -7.6) || (px > -7.45 && x <= -7.45))) return null;
    if (doorsState.bathClosed && py >= 3.5 && Math.abs(x) < 1.5 && ((pz >= -2.95 && z < -2.8) || (pz < -2.95 && z >= -3.1))) return null;
    if (doorsState.frontLocked && py < 1.0 && Math.abs(x) < 2.2 && ((pz <= 10.55 && z > 10.35) || (pz > 10.55 && z <= 10.7))) return null;

    let bestZone = null;
    let bestDy = Infinity;
    for (const zb of WALK_ZONES) {
      if (zb.blockKey && doorsState[zb.blockKey]) continue;
      if (x >= zb.minX && x <= zb.maxX && z >= zb.minZ && z <= zb.maxZ) {
        const zy = zoneFloorY(zb, z);
        const dy = Math.abs(zy - py);
        if (dy <= 0.85 && dy < bestDy) {
          bestDy = dy;
          bestZone = zb;
        }
      }
    }
    if (!bestZone) return null;

    const fNum = bestZone.floor === 2 ? 2 : 1;
    for (const ob of SOLID_OBSTACLES) {
      if (ob.floor !== fNum) continue;
      if (x > ob.minX && x < ob.maxX && z > ob.minZ && z < ob.maxZ) return null;
    }
    return bestZone;
  };

  let lastZone = null;
  for (let i = 0; i < subSteps; i++) {
    const nx = curX + dx / subSteps;
    const nz = curZ + dz / subSteps;
    let zObj = findValidZone(curX, curY, curZ, nx, nz);
    if (zObj) {
      curX = nx; curZ = nz;
    } else if ((zObj = findValidZone(curX, curY, curZ, nx, curZ))) {
      curX = nx;
    } else if ((zObj = findValidZone(curX, curY, curZ, curX, nz))) {
      curZ = nz;
    } else {
      zObj = findValidZone(curX, curY, curZ, curX, curZ);
      break;
    }
    if (zObj) {
      curY = zoneFloorY(zObj, curZ);
      lastZone = zObj;
    }
  }

  const insideVent = Boolean(lastZone && lastZone.isVent) || (curX < -16.05 && curY < 1.0);
  const floor = curY >= 2.2 ? 2 : 1;
  const err = Math.hypot(curX - reqX, curZ - reqZ);
  return { x: curX, floorY: curY, z: curZ, insideVent, floor, corrected: clamped || err > 0.32 };
}

export function getServerRoomName(x, floorY, z) {
  if (floorY < 1.0 && x < -16.0) return '1F Vent Duct';
  if (floorY > 0.35 && floorY < 3.65) return 'Staircase';
  if (floorY >= 3.65) {
    if (z < -3.0 && x < -5.6) return "Bailey's Suite";
    if (z < -3.0 && x > 5.6)  return 'Bedroom 2';
    if (z < -3.0)             return '2F Bathroom';
    if (z > 1.4 && x < -5.6)  return 'Bedroom 3';
    if (z > 1.4 && x > 5.6)   return 'Living Room';
    return '2F Hallway';
  }
  if (z < -10.4) return 'Back Room';
  if (x < -9.0 && z < -4.6) return 'Storage';
  if (x > 9.0 && z < -4.6)  return 'Kitchenette';
  if (x < -7.4 && z >= -2.4) return 'Security Office';
  if (x > 7.4 && z >= -2.4)  return 'Conference Room';
  if (z > 10.6 && floorY < 1.0) return 'Parking Lot';
  if (z > 3.6 && Math.abs(x) < 4.5) return 'Entrance';
  return 'Main Hall';
}
