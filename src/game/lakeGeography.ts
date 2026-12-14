// Geographical layout & signed distance functions for Jezioro Bucierz Duży and Oleszno

export interface Vec2 {
  x: number;
  z: number;
}

// Outer shoreline polygon of Jezioro Bucierz Duży (clockwise in XZ plane, derived from satellite imagery)
// +X = East, -X = West, -Z = North, +Z = South
export const LAKE_POLYGON: Vec2[] = [
  // North tip near Oleszno / ul. Polna
  { x: 46, z: -246 },
  { x: 96, z: -222 },
  { x: 145, z: -175 },
  // Eastern bay with small islet
  { x: 185, z: -154 },
  { x: 235, z: -144 },
  { x: 248, z: -102 },
  { x: 215, z: -64 },
  { x: 158, z: -76 },
  { x: 112, z: -42 },
  { x: 78, z: -6 },
  // Central narrows (przewężenie) - East headland
  { x: 48, z: 22 },
  { x: 44, z: 58 },
  // Opening into Southern Basin
  { x: 74, z: 108 },
  { x: 98, z: 156 },
  { x: 84, z: 204 },
  { x: 46, z: 235 },
  { x: -12, z: 248 },
  { x: -75, z: 230 },
  { x: -148, z: 218 },
  // Far SW arm
  { x: -214, z: 226 },
  { x: -256, z: 202 },
  { x: -244, z: 168 },
  { x: -186, z: 158 },
  { x: -142, z: 126 },
  { x: -108, z: 96 },
  { x: -74, z: 112 },
  // West headland below narrows
  { x: -46, z: 74 },
  { x: -20, z: 36 },
  { x: -24, z: -12 },
  { x: -46, z: -46 },
  { x: -42, z: -84 },
  // Oleszno NW straight sandy shoreline (pier anchor)
  { x: -26, z: -112 },
  { x: 14, z: -184 },
  { x: 32, z: -222 },
];

// Small forested island inside the eastern bay of the northern basin
export const LAKE_ISLET = { x: 196, z: -106, radius: 13.5 };

// Pier coordinate frame anchored on the Oleszno NW shoreline
const PIER_ORIGIN_X = -6;
const PIER_ORIGIN_Z = -148;
// Tangent along shore NE, Normal pointing SE into the lake
const SHORE_DX = 40;
const SHORE_DZ = -72;
const SHORE_LEN = Math.hypot(SHORE_DX, SHORE_DZ);
export const PIER_TX = SHORE_DX / SHORE_LEN; // ~0.4857 (along shore NE)
export const PIER_TZ = SHORE_DZ / SHORE_LEN; // ~-0.8742
export const PIER_NX = -PIER_TZ; // ~0.8742 (into lake SE)
export const PIER_NZ = PIER_TX; // ~0.4857

export const PIER_ORIGIN: Vec2 = { x: PIER_ORIGIN_X, z: PIER_ORIGIN_Z };
export const PIER_ANGLE = Math.atan2(PIER_NX, PIER_NZ);

// Pier dimensions in local (u = along shore SW->NE, v = shore->lake SE)
export const PIER_HALF_WIDTH = 16.5; // total width 33m
export const PIER_LENGTH = 36.0; // juts 36m SE into the lake
export const PIER_DECK_Y = 0.95;

// Convert world (x, z) to pier-local (u, v)
export function worldToPierLocal(x: number, z: number): { u: number; v: number } {
  const dx = x - PIER_ORIGIN_X;
  const dz = z - PIER_ORIGIN_Z;
  return {
    u: dx * PIER_TX + dz * PIER_TZ,
    v: dx * PIER_NX + dz * PIER_NZ,
  };
}

// Convert pier-local (u, v) to world (x, z)
export function pierLocalToWorld(u: number, v: number): Vec2 {
  return {
    x: PIER_ORIGIN_X + u * PIER_TX + v * PIER_NX,
    z: PIER_ORIGIN_Z + u * PIER_TZ + v * PIER_NZ,
  };
}

// Check if a point (x, z) is supported on the wooden/concrete decks of the square-A pier or shore apron
export function isOnPierOrShoreApron(x: number, z: number, margin = 0.35): boolean {
  const { u, v } = worldToPierLocal(x, z);
  // Sandy beach / shore entrance apron behind v = 1.8
  if (v <= 1.8 + margin && v >= -28 && Math.abs(u) <= 22) return true;
  if (v < -0.5 || v > PIER_LENGTH + margin) return false;
  if (Math.abs(u) > PIER_HALF_WIDTH + margin) return false;

  const w = 1.45 + margin; // half width of each 2.9m walkway
  // Left arm of the square-A pier (u around -15.0)
  if (Math.abs(u + 15.0) <= w) return true;
  // Right arm of the square-A pier (u around +15.0)
  if (Math.abs(u - 15.0) <= w) return true;
  // Crossbar ("belka litery A", v around 17.5)
  if (Math.abs(v - 17.5) <= w) return true;
  // Outer front edge (v around 34.5)
  if (Math.abs(v - 34.5) <= w) return true;

  return false;
}

// Check specifically if on the elevated wooden pier deck (v >= 0.8)
export function isOnPierDeck(x: number, z: number, margin = 0.25): boolean {
  const { u, v } = worldToPierLocal(x, z);
  if (v < 0.8 || v > PIER_LENGTH + margin) return false;
  if (Math.abs(u) > PIER_HALF_WIDTH + margin) return false;
  const w = 1.45 + margin;
  return (
    Math.abs(u + 15.0) <= w ||
    Math.abs(u - 15.0) <= w ||
    Math.abs(v - 17.5) <= w ||
    Math.abs(v - 34.5) <= w
  );
}

const PIER_BEAM_BOXES: readonly { minU: number; maxU: number; minV: number; maxV: number }[] = [
  // Left arm
  { minU: -16.5, maxU: -13.5, minV: 0, maxV: 36.1 },
  // Right arm
  { minU: 13.5, maxU: 16.5, minV: 0, maxV: 36.1 },
  // Middle crossbar ("belka litery A")
  { minU: -16.5, maxU: 16.5, minV: 16.0, maxV: 19.0 },
  // Outer front edge
  { minU: -16.5, maxU: 16.5, minV: 33.0, maxV: 36.1 },
];

// Pier structural collision boxes for boats against the square-A pier beams
// Returns push-out vector if boat collides with pier frame
export function resolvePierBoatCollision(
  x: number,
  z: number,
  radius: number,
): { hit: boolean; pushX: number; pushZ: number; inUnloadingZone: boolean } {
  let { u, v } = worldToPierLocal(x, z);

  // Unloading zone is right outside the front outer edge & corner slips (v in [33.5, 49], u in [-23, 23])
  const inUnloadingZone = v >= 33.5 && v <= 49 && Math.abs(u) <= 23;

  let totalPushU = 0;
  let totalPushV = 0;
  let hit = false;

  for (const box of PIER_BEAM_BOXES) {
    const clampedU = Math.max(box.minU, Math.min(box.maxU, u));
    const clampedV = Math.max(box.minV, Math.min(box.maxV, v));
    const du = u - clampedU;
    const dv = v - clampedV;
    const distSq = du * du + dv * dv;

    if (distSq < radius * radius) {
      hit = true;
      let pushU = 0;
      let pushV = 0;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        pushU = (du / dist) * overlap;
        pushV = (dv / dist) * overlap;
      } else {
        const dLeft = u - box.minU;
        const dRight = box.maxU - u;
        const dBack = v - box.minV;
        const dFront = box.maxV - v;
        const minEdge = Math.min(dLeft, dRight, dBack, dFront);
        if (minEdge === dFront) pushV = dFront + radius;
        else if (minEdge === dBack) pushV = -(dBack + radius);
        else if (minEdge === dLeft) pushU = -(dLeft + radius);
        else pushU = dRight + radius;
      }
      u += pushU;
      v += pushV;
      totalPushU += pushU;
      totalPushV += pushV;
    }
  }

  if (hit) {
    return {
      hit: true,
      pushX: totalPushU * PIER_TX + totalPushV * PIER_NX,
      pushZ: totalPushU * PIER_TZ + totalPushV * PIER_NZ,
      inUnloadingZone,
    };
  }

  return { hit: false, pushX: 0, pushZ: 0, inUnloadingZone };
}

// Point-in-polygon check (ray casting)
function pointInLakePolygon(x: number, z: number): boolean {
  let inside = false;
  const n = LAKE_POLYGON.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = LAKE_POLYGON[i].x;
    const zi = LAKE_POLYGON[i].z;
    const xj = LAKE_POLYGON[j].x;
    const zj = LAKE_POLYGON[j].z;
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Minimum unsigned distance from point to polygon boundary
function distanceToPolygonEdges(x: number, z: number): number {
  let minSq = Infinity;
  const n = LAKE_POLYGON.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = LAKE_POLYGON[j].x;
    const az = LAKE_POLYGON[j].z;
    const bx = LAKE_POLYGON[i].x;
    const bz = LAKE_POLYGON[i].z;
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
    const px = ax + t * abx;
    const pz = az + t * abz;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

/**
 * Signed distance to the lake water surface:
 *   < 0  => inside lake water (more negative = deeper offshore)
 *   = 0  => shoreline
 *   > 0  => on land (or on the eastern islet)
 */
export function signedDistanceToLake(x: number, z: number): number {
  const edgeDist = distanceToPolygonEdges(x, z);
  const insideOuter = pointInLakePolygon(x, z);
  let sdf = insideOuter ? -edgeDist : edgeDist;

  // Subtract the forested islet in the eastern bay (positive inside islet)
  const isletDist = Math.hypot(x - LAKE_ISLET.x, z - LAKE_ISLET.z) - LAKE_ISLET.radius;
  if (isletDist < 0) {
    // Inside islet (land)
    return Math.max(sdf, -isletDist);
  }
  // Outside islet: nearest shore might be the islet
  if (insideOuter) {
    sdf = Math.max(sdf, -isletDist);
  }
  return sdf;
}

// Compute outward-pointing shoreline normal (points from water toward land, or from land toward water if negated)
export function lakeShoreNormal(x: number, z: number): Vec2 {
  const eps = 0.6;
  const gx = signedDistanceToLake(x + eps, z) - signedDistanceToLake(x - eps, z);
  const gz = signedDistanceToLake(x, z + eps) - signedDistanceToLake(x, z - eps);
  const len = Math.hypot(gx, gz) || 1;
  return { x: gx / len, z: gz / len };
}

// Deterministic terrain height function for ground mesh, trees, buildings, and lakebed
export function terrainHeightAt(x: number, z: number): number {
  const d = signedDistanceToLake(x, z);
  if (d < 0) {
    // Underwater lakebed
    const depth = Math.min(1, -d / 18);
    return -0.2 - depth * 4.5;
  }

  // Oleszno beach & barracks plateau flattening
  const { u, v } = worldToPierLocal(x, z);
  const inOlesznoZone = v < 4 && v > -185 && Math.abs(u) < 130;

  // Gentle natural hills around Drawsko training area
  const hillNoise =
    Math.sin(x * 0.018) * Math.cos(z * 0.016) * 2.2 +
    Math.sin(x * 0.045 + z * 0.032) * 0.85 +
    Math.cos(x * 0.009 - z * 0.011) * 2.8;

  // Smooth rise from shoreline (0m) up to bank height
  const bankRise = Math.min(1, d / 16);
  let h = 0.15 + bankRise * (1.8 + Math.max(0, hillNoise));

  if (inOlesznoZone) {
    // Smooth sandy beach from v = 0..-14, then level village/barracks terrace at ~1.45m
    const beachBlend = Math.max(0, Math.min(1, (-v - 2) / 14));
    const flatHeight = 0.22 + beachBlend * 1.25;
    const zoneFade = Math.max(0, 1 - Math.max(0, Math.abs(u) - 95) / 35);
    h = h * (1 - zoneFade * 0.9) + flatHeight * (zoneFade * 0.9);
  }

  return h;
}

// Regatta mode: 7 sequential buoys around Lake Bucierz Duży
export const REGATTA_BUOYS: Vec2[] = [
  { x: 148, z: -124 }, // 1: East bay approaching the islet
  { x: 76, z: -38 },   // 2: SE approach to central narrows
  { x: 16, z: 78 },    // 3: South exit of central narrows
  { x: 18, z: 204 },   // 4: Deep southern cove
  { x: -195, z: 188 }, // 5: Far SW arm
  { x: -66, z: 118 },  // 6: West shore returning toward narrows
  { x: -2, z: -18 },   // 7: North exit of narrows returning to Oleszno
];

// Reed shallows patches (płycizny przy trzcinach)
export const REED_SHALLOWS: { x: number; z: number; radius: number }[] = [
  { x: 122, z: -162, radius: 16 },
  { x: 222, z: -86, radius: 15 },
  { x: 46, z: -206, radius: 15 },
  { x: -16, z: 10, radius: 12 },   // West edge of narrows
  { x: 38, z: 38, radius: 11 },    // East edge of narrows
  { x: 64, z: 176, radius: 16 },
  { x: -116, z: 196, radius: 17 },
  { x: -164, z: 152, radius: 15 },
  { x: -86, z: 96, radius: 14 },
];

// Drifting logs (dryfujące pnie drzew) initial positions & drift anchors
export const INITIAL_LOGS: { x: number; z: number; angle: number }[] = [
  { x: 96, z: -98, angle: 0.4 },
  { x: 52, z: -64, angle: 1.8 },
  { x: 14, z: 38, angle: 0.9 },
  { x: 24, z: 132, angle: 2.3 },
  { x: -45, z: 174, angle: 0.2 },
  { x: -145, z: 186, angle: 1.4 },
  { x: -12, z: -62, angle: 2.7 },
];

// Central narrows crosswind zone (podmuchy bocznego wiatru w przewężeniu)
export const CROSSWIND_ZONE = {
  minX: -48,
  maxX: 60,
  minZ: -8,
  maxZ: 68,
  forceX: -14.5, // Pushes boats briskly toward the west reed shore
  forceZ: 2.0,
};

// Evacuation mode soldier extraction points along scenic coves/shores
export const EVAC_PICKUP_SPOTS: { x: number; z: number; label: string }[] = [
  { x: 214, z: -128, label: 'Zatoka Wschodnia' },
  { x: 52, z: -214, label: 'Północny Cypel' },
  { x: 162, z: -98, label: 'Wyspa Bucierz' },
  { x: 32, z: 46, label: 'Przesmyk Wschodni' },
  { x: 68, z: 176, label: 'Zatoka Południowa' },
  { x: -220, z: 188, label: 'Półwysep Zachodni' },
  { x: -94, z: 102, label: 'Cypel Zachodni' },
  { x: -14, z: 198, label: 'Brzeg Południowy' },
];

// Evacuation mode smoke screen zones
export const SMOKE_SCREENS: { x: number; z: number; radius: number }[] = [
  { x: 128, z: -102, radius: 26 },
  { x: 14, z: 44, radius: 24 },
  { x: -125, z: 172, radius: 28 },
];

// Evacuation mode oil slicks & floating barrels
export const OIL_HAZARDS: { x: number; z: number; radius: number }[] = [
  { x: 82, z: -84, radius: 11 },
  { x: 26, z: 14, radius: 10 },
  { x: 24, z: 136, radius: 12 },
  { x: -82, z: 162, radius: 11 },
  { x: -20, z: -38, radius: 10 },
];

// Pier boat slip world coordinates (P1 left-front, P2/Bot right-front)
export const BOAT_SLIPS = {
  p1: {
    ...pierLocalToWorld(-14.2, 39.4),
    heading: PIER_ANGLE + 0.12,
    pierTarget: pierLocalToWorld(-14.2, 34.5),
  },
  p2: {
    ...pierLocalToWorld(14.2, 39.4),
    heading: PIER_ANGLE - 0.12,
    pierTarget: pierLocalToWorld(14.2, 34.5),
  },
};

export const RUNNER_SPAWNS = {
  p1: pierLocalToWorld(-1.2, 34.5),
  p2: pierLocalToWorld(3.2, 34.5),
};

export const UNLOAD_DOCK_CENTER = pierLocalToWorld(0, 41.0);
