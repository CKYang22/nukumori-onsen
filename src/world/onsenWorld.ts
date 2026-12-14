import type { FloatingPropState, Season, SitSpotKind, TimePreset, WaterLantern } from '../shared/protocol.ts';

export const WORLD_WIDTH = 85;
export const WORLD_DEPTH = 105;
export const WATER_LEVEL = 0.0;
export const POOL_FLOOR_Y = -0.66;
export const SHOULDER_SUBMERGE_OFFSET = 0.66; // Feet at -0.66 => shoulders right at 0.00 water surface

export interface Vec2 {
  x: number;
  z: number;
}

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SittingSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: SitSpotKind;
}

export type FloatingProp = FloatingPropState;

// Five-zone spatial constants (85m x 105m)
export const SPAWN_BUFFER: RectBounds = {
  minX: -3.0,
  maxX: 3.0,
  minZ: 28.0,
  maxZ: 32.0,
};

export const RECEPTION_BOUNDS: RectBounds = {
  minX: -4.0,
  maxX: 4.0,
  minZ: 15.0,
  maxZ: 21.0,
};

export const INDOOR_BATHHOUSE_BOUNDS: RectBounds = {
  minX: -8.0,
  maxX: 8.0,
  minZ: 2.0,
  maxZ: 14.0,
};

export const INDOOR_POOL_BOUNDS: RectBounds = {
  minX: -5.5,
  maxX: 5.5,
  minZ: 2.0,
  maxZ: 10.2,
};

// Underwater portal connecting indoor pool and outdoor rock pool
export const SHOJI_PORTAL_X_MIN = -4.2;
export const SHOJI_PORTAL_X_MAX = 4.2;
export const SHOJI_PORTAL_Z = 2.0;

// 28m x 22m outdoor volcanic rock bath
export const OUTDOOR_POOL_BOUNDS: RectBounds = {
  minX: -14.0,
  maxX: 14.0,
  minZ: -21.0,
  maxZ: 2.0,
};

// 30m x 4m lakeside wooden corridor on east shore
export const CORRIDOR_BOUNDS: RectBounds = {
  minX: 14.8,
  maxX: 18.8,
  minZ: -24.0,
  maxZ: 6.0,
};

// Cantilevered Hinoki lakeside viewing platform adjoining east corridor for the Lo-Fi DJ Booth
export const DJ_DECK_BOUNDS: RectBounds = {
  minX: 12.2,
  maxX: 14.8,
  minZ: -1.5,
  maxZ: 2.7,
};

export const DJ_BOOTH_POS: Vec2 = { x: 13.25, z: 0.6 };
export const DJ_STAND_POSE = {
  x: 14.08,
  y: 0.55,
  z: 0.6,
  yaw: Math.PI / 2, // Facing West (-X) across the booth toward the open outdoor hot spring pool
} as const;

export const TEMPLE_TERRACE_BOUNDS: RectBounds = {
  minX: -22.0,
  maxX: 22.0,
  minZ: -48.0,
  maxZ: -27.5,
};

// Mountaintop Viewing Teahouse (山顶观景禅堂 / 茶寮) centered at (-3.0, -39.0)
export const TEMPLE_ENGAWA_BOUNDS: RectBounds = {
  minX: -10.8,
  maxX: 4.8,
  minZ: -45.2,
  maxZ: -32.2,
};

export const TEMPLE_ROOM_BOUNDS: RectBounds = {
  minX: -8.6,
  maxX: 2.6,
  minZ: -43.0,
  maxZ: -34.6,
};

export const TEMPLE_HEARTH_POS: Vec2 = { x: -3.0, z: -39.0 };
export const TEMPLE_SHOJI_POS: Vec2 = { x: -3.0, z: -34.6 };
export const TEMPLE_SHOJI_X_MIN = -5.6;
export const TEMPLE_SHOJI_X_MAX = -0.4;
export const TEMPLE_OVERLOOK_POS: Vec2 = { x: 2.1, z: -32.8 };
export const WIND_CHIME_POSITIONS: Vec2[] = [
  { x: -5.6, z: -32.35 },
  { x: -0.4, z: -32.35 },
];

export type FurinGlassTint = 'aqua' | 'sakura' | 'sky' | 'amber' | 'wisteria';

export interface WindChimeSpec {
  x: number;
  y: number;
  z: number;
  tint: FurinGlassTint;
  row: 'teahouse' | 'courtyard' | 'corridor';
}

// Row of 5 Edo-furin glass wind chimes under the Courtyard Reception wooden porch eaves (z = 21.48)
export const COURTYARD_CHIME_POSITIONS: ReadonlyArray<WindChimeSpec> = [
  { x: -2.2, y: 3.38, z: 21.48, tint: 'aqua', row: 'courtyard' },
  { x: -1.1, y: 3.38, z: 21.48, tint: 'sakura', row: 'courtyard' },
  { x: 0.0, y: 3.38, z: 21.48, tint: 'sky', row: 'courtyard' },
  { x: 1.1, y: 3.38, z: 21.48, tint: 'amber', row: 'courtyard' },
  { x: 2.2, y: 3.38, z: 21.48, tint: 'wisteria', row: 'courtyard' },
];

// Row of 5 Edo-furin glass wind chimes under the Lakeside Wooden Corridor outer front eaves (x = 14.62, y = 3.10)
export const CORRIDOR_CHIME_POSITIONS: ReadonlyArray<WindChimeSpec> = [
  { x: 14.62, y: 3.10, z: -16.45, tint: 'sky', row: 'corridor' },
  { x: 14.62, y: 3.10, z: -12.15, tint: 'sakura', row: 'corridor' },
  { x: 14.62, y: 3.10, z: -7.85, tint: 'aqua', row: 'corridor' },
  { x: 14.62, y: 3.10, z: -3.55, tint: 'amber', row: 'corridor' },
  { x: 14.62, y: 3.10, z: 0.75, tint: 'wisteria', row: 'corridor' },
];

export const ALL_WIND_CHIME_POSITIONS: ReadonlyArray<WindChimeSpec> = [
  ...WIND_CHIME_POSITIONS.map((p, idx) => ({
    x: p.x,
    y: 6.92,
    z: p.z + 0.35,
    tint: (idx === 0 ? 'aqua' : 'sky') as FurinGlassTint,
    row: 'teahouse' as const,
  })),
  ...COURTYARD_CHIME_POSITIONS,
  ...CORRIDOR_CHIME_POSITIONS,
];

// Interactive world anchors
export const OMIKUJI_POS: Vec2 = { x: 2.6, z: 17.5 };
export const TOWEL_RACK_POS: Vec2 = { x: -3.1, z: 18.0 };
export const SIGNBOARD_POS: Vec2 = { x: 2.9, z: 20.4 };
export const SHISHI_ODOSHI_POS: Vec2 = { x: 4.6, z: 29.5 };
export const BELL_TOWER_POS: Vec2 = { x: 11.0, z: -32.0 };
export const LANTERN_STACK_POS: Vec2 = { x: 13.0, z: -3.0 };
export const LANTERN_LAUNCH_POS: Vec2 = { x: 10.6, z: -3.6 };
export const ONSEN_EGG_BASKET_POS: Vec2 = { x: -7.6, z: -3.6 };
export const ONSEN_WATERFALL_POS: Vec2 = { x: -7.35, z: -21.2 };
export const ONSEN_WATERFALL_SPLASH_POS: Vec2 = { x: -7.25, z: -17.4 };

export const BOULDER_BACK_RADIUS = 1.10;
export const INDOOR_LEDGE_THICKNESS = 0.26;
export const OUTDOOR_LEDGE_THICKNESS = 0.28;
export const PLAYER_COLLISION_RADIUS = 0.38;
export const CHARACTER_BACK_OFFSET = PLAYER_COLLISION_RADIUS;

const TEA_CUSHION_ANGLES = [0, 58, 122, 180, 238, 302].map((deg) => (deg * Math.PI) / 180);

// 8 red zabuton cushions on the corridor + 4 large pool boulders + 6 pool-wall resting ledges + 6 teahouse hearth cushions
export const SITTING_SPOTS: SittingSpot[] = [
  ...Array.from({ length: 8 }, (_, idx) => ({
    id: `cushion-${idx}`,
    x: 16.5,
    y: 0.64,
    z: -20.0 + idx * 3.4,
    yaw: Math.PI / 2,
    kind: 'cushion' as const,
  })),
  { id: 'rock-0', x: -7.5, y: POOL_FLOOR_Y, z: -6.5, yaw: 0.4, kind: 'rock' },
  { id: 'rock-1', x: 6.8, y: POOL_FLOOR_Y, z: -9.5, yaw: -0.7, kind: 'rock' },
  { id: 'rock-2', x: -4.2, y: POOL_FLOOR_Y, z: -15.2, yaw: 0.2, kind: 'rock' },
  { id: 'rock-3', x: 8.2, y: POOL_FLOOR_Y, z: -16.8, yaw: -1.1, kind: 'rock' },
  // Outdoor rock-rim leaning ledges anchored on the pool perimeter
  { id: 'ledge-out-0', x: -12.3, y: POOL_FLOOR_Y, z: -4.2, yaw: 0, kind: 'ledge' },
  { id: 'ledge-out-1', x: -12.6, y: POOL_FLOOR_Y, z: -13.6, yaw: 0, kind: 'ledge' },
  { id: 'ledge-out-2', x: 12.2, y: POOL_FLOOR_Y, z: -14.4, yaw: 0, kind: 'ledge' },
  { id: 'ledge-out-3', x: -2.4, y: POOL_FLOOR_Y, z: -20.2, yaw: 0, kind: 'ledge' },
  // Indoor hinoki pool-wall leaning ledges anchored flush on x = ±5.50 walls
  { id: 'ledge-in-0', x: -5.5, y: POOL_FLOOR_Y, z: 6.2, yaw: -Math.PI / 2, kind: 'ledge' },
  { id: 'ledge-in-1', x: 5.5, y: POOL_FLOOR_Y, z: 6.2, yaw: Math.PI / 2, kind: 'ledge' },
  // 4 Japanese low wooden bathing stools along indoor hinoki pool deck edges
  { id: 'bath-stool-0', x: -6.35, y: 0.65, z: 4.6, yaw: -Math.PI / 2, kind: 'bath_stool' },
  { id: 'bath-stool-1', x: -6.35, y: 0.65, z: 7.8, yaw: -Math.PI / 2, kind: 'bath_stool' },
  { id: 'bath-stool-2', x: 6.35, y: 0.65, z: 4.6, yaw: Math.PI / 2, kind: 'bath_stool' },
  { id: 'bath-stool-3', x: 6.35, y: 0.65, z: 7.8, yaw: Math.PI / 2, kind: 'bath_stool' },
  // 6 zabuton cushions arranged around the teahouse sunken hearth (地炉)
  ...TEA_CUSHION_ANGLES.map((ang, idx) => {
    const cx = TEMPLE_HEARTH_POS.x + Math.cos(ang) * 1.72;
    const cz = TEMPLE_HEARTH_POS.z + Math.sin(ang) * 1.72;
    const dx = TEMPLE_HEARTH_POS.x - cx;
    const dz = TEMPLE_HEARTH_POS.z - cz;
    return {
      id: `tea-cushion-${idx}`,
      x: Number(cx.toFixed(3)),
      y: 3.69,
      z: Number(cz.toFixed(3)),
      yaw: Math.atan2(-dx, -dz),
      kind: 'tea_cushion' as const,
    };
  }),
];

export interface RimRockSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  radius: number;
}

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  kind:
    | 'rim_rock'
    | 'pool_boulder'
    | 'ledge'
    | 'stone_lantern'
    | 'bamboo_lantern'
    | 'corridor_post'
    | 'pavilion_post'
    | 'prop';
}

export const STONE_LANTERN_POSITIONS: ReadonlyArray<{ x: number; z: number; addLight: boolean }> = [
  { x: -3.6, z: 33.5, addLight: true },
  { x: 3.6, z: 33.5, addLight: false },
  { x: -4.2, z: 23.8, addLight: false },
  { x: 4.2, z: 23.8, addLight: true },
  { x: -13.8, z: -5.5, addLight: false },
  { x: 13.8, z: -14.5, addLight: false },
  { x: -5.2, z: -23.0, addLight: false },
  { x: 5.2, z: -23.0, addLight: false },
];

// Japanese Take-akari bamboo tube lanterns lining the courtyard walkway, south bamboo stone steps, and north stone stairs
export const BAMBOO_LANTERN_POSITIONS: ReadonlyArray<{
  x: number;
  z: number;
  twin?: boolean;
  heightScale?: number;
}> = [
  // Courtyard flagstone approach flanking spawn walkway
  { x: -3.2, z: 26.8, twin: true, heightScale: 1.05 },
  { x: 3.2, z: 26.8, twin: true, heightScale: 1.02 },
  { x: -3.2, z: 30.8, heightScale: 0.94 },
  { x: 3.2, z: 30.8, heightScale: 0.98 },
  // South courtyard bamboo stone steps (stepW = 5.4 => |x| = 2.7)
  { x: -3.15, z: 37.2, twin: true, heightScale: 1.06 },
  { x: 3.15, z: 37.2, twin: true, heightScale: 1.02 },
  { x: -3.15, z: 41.2, heightScale: 0.96 },
  { x: 3.15, z: 41.2, heightScale: 1.0 },
  { x: -3.15, z: 45.2, heightScale: 0.92 },
  { x: 3.15, z: 45.2, heightScale: 0.95 },
  // North mountain stone stairs ascending to teahouse terrace (width = 8.8 => |x| = 4.4)
  { x: -4.85, z: -24.4, twin: true, heightScale: 1.04 },
  { x: 4.85, z: -24.4, twin: true, heightScale: 1.0 },
  { x: -4.85, z: -26.8, heightScale: 0.95 },
  { x: 4.85, z: -26.8, heightScale: 0.98 },
];

export const RECEPTION_POST_POSITIONS: ReadonlyArray<Vec2> = [
  { x: -3.7, z: 15.3 },
  { x: 3.7, z: 15.3 },
  { x: -3.7, z: 18.0 },
  { x: 3.7, z: 18.0 },
  { x: -3.7, z: 20.7 },
  { x: 3.7, z: 20.7 },
];

export const CORRIDOR_POST_POSITIONS: ReadonlyArray<Vec2> = Array.from({ length: 7 }, (_, i) => ({
  x: 18.6,
  z: Number((-22 + i * 4.3).toFixed(2)),
}));

export const CORRIDOR_TEA_TABLE_POSITIONS: ReadonlyArray<{ x: number; z: number; variant: 'dango' | 'sake' }> = [
  { x: 16.88, z: -18.3, variant: 'dango' },
  { x: 16.88, z: -11.5, variant: 'sake' },
  { x: 16.88, z: -4.7, variant: 'dango' },
  { x: 16.88, z: 2.1, variant: 'sake' },
];

export const CORRIDOR_CORNER_PROPS: ReadonlyArray<{
  id: string;
  x: number;
  z: number;
  kind: 'planter' | 'towel_basket';
  radius: number;
}> = [
  { id: 'corridor-planter-n', x: 15.55, z: -23.05, kind: 'planter', radius: 0.28 },
  { id: 'corridor-towel-n', x: 17.65, z: -22.95, kind: 'towel_basket', radius: 0.36 },
  { id: 'corridor-planter-s', x: 15.45, z: 5.15, kind: 'planter', radius: 0.28 },
  { id: 'corridor-towel-s', x: 17.75, z: 4.95, kind: 'towel_basket', radius: 0.36 },
];

export const GROVE_TREE_SPECS: ReadonlyArray<{ x: number; z: number; scale: number }> = [
  { x: -21, z: -28, scale: 1.2 },
  { x: -23, z: -12, scale: 1.4 },
  { x: -22, z: 6, scale: 1.1 },
  { x: 24, z: -26, scale: 1.3 },
  { x: 25, z: -8, scale: 1.2 },
  { x: 19, z: -38, scale: 1.35 },
  { x: -16, z: -42, scale: 1.4 },
];

export const OUTDOOR_RIM_ROCKS: ReadonlyArray<RimRockSpec> = (() => {
  const rocks: RimRockSpec[] = [];
  const outdoorLedges = SITTING_SPOTS.filter((s) => s.kind === 'ledge' && !s.id.startsWith('ledge-in'));
  for (let i = 0; i < 52; i++) {
    const angle = (i / 52) * Math.PI * 2;
    const rx = Math.cos(angle) * 14.15;
    const rz = -9.6 + Math.sin(angle) * 11.3;
    // Leave portal opening on south edge (z > 0.2, |x| < 5) and east corridor steps (x > 11, z in [-7.2, -2.0])
    if (rz > 0.0 && Math.abs(rx) < 5.0) continue;
    if (rx > 11.5 && rz > -7.2 && rz < -2.0) continue;
    const rockX = Math.min(13.65, rx + Math.sin(i * 3.1) * 0.45);
    const rockZ = rz + Math.cos(i * 2.7) * 0.42;
    const sx = 0.92 + ((i * 3) % 4) * 0.22;
    const sy = 0.62 + ((i * 5) % 3) * 0.22;
    const sz = 0.88 + ((i * 7 + 2) % 4) * 0.2;
    const radius = Number((Math.max(sx, sz) * 0.96).toFixed(3));
    if (outdoorLedges.some((l) => Math.hypot(rockX - l.x, rockZ - l.z) < radius + 0.95)) continue;
    rocks.push({
      x: rockX,
      y: -0.34 + ((i * 7) % 5) * 0.075,
      z: rockZ,
      sx,
      sy,
      sz,
      ry: i * 1.13,
      radius,
    });
  }
  return rocks;
})();

export interface PoolsideRestPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  nx: number;
  nz: number;
  soakRest: boolean;
}

/**
 * Computes the inward surface normal (pointing toward open pool water) for a
 * poolside wall ledge or large boulder.
 */
export function computePoolSurfaceNormal(spot: SittingSpot): { nx: number; nz: number } {
  if (spot.kind === 'cushion' || spot.kind === 'tea_cushion' || spot.kind === 'bath_stool') {
    return { nx: -Math.sin(spot.yaw), nz: -Math.cos(spot.yaw) };
  }
  if (spot.id.startsWith('ledge-in')) {
    return spot.x < 0 ? { nx: 1, nz: 0 } : { nx: -1, nz: 0 };
  }
  if (spot.kind === 'ledge') {
    // Analytical inward gradient of outdoor pool superellipse boundary centered at (0, -9.6)
    const cx = 0;
    const cz = -9.6;
    const rx = 13.6;
    const rz = 11.1;
    const dx = spot.x - cx;
    const dz = spot.z - cz;
    const gx = -(Math.sign(dx) * Math.pow(Math.abs(dx) / rx, 1.4)) / rx;
    const gz = -(Math.sign(dz) * Math.pow(Math.abs(dz) / rz, 1.4)) / rz;
    const len = Math.hypot(gx, gz);
    if (len > 1e-5) {
      return { nx: gx / len, nz: gz / len };
    }
  }
  // Boulders ('rock'): outward normal from boulder center toward open pool center (0, -9.6)
  const dx = 0 - spot.x;
  const dz = -9.6 - spot.z;
  const len = Math.hypot(dx, dz) || 1;
  return { nx: dx / len, nz: dz / len };
}

/**
 * Computes the exact resting root position & facing yaw so the character sits
 * flush against the rock/wall surface (no gap, no clipping) facing open water.
 */
export function computePoolsideRestPose(spot: SittingSpot): PoolsideRestPose {
  const { nx, nz } = computePoolSurfaceNormal(spot);
  if (spot.kind === 'cushion' || spot.kind === 'tea_cushion' || spot.kind === 'bath_stool') {
    return {
      x: spot.x,
      y: spot.y,
      z: spot.z,
      yaw: spot.yaw,
      nx,
      nz,
      soakRest: false,
    };
  }

  let surfaceOffset = OUTDOOR_LEDGE_THICKNESS;
  if (spot.kind === 'rock') {
    surfaceOffset = BOULDER_BACK_RADIUS;
  } else if (spot.id.startsWith('ledge-in')) {
    surfaceOffset = INDOOR_LEDGE_THICKNESS;
  }
  const dist = surfaceOffset + CHARACTER_BACK_OFFSET;
  return {
    x: spot.x + nx * dist,
    y: POOL_FLOOR_Y,
    z: spot.z + nz * dist,
    yaw: Math.atan2(-nx, -nz),
    nx,
    nz,
    soakRest: true,
  };
}

export const WORLD_CIRCLE_COLLIDERS: ReadonlyArray<CircleCollider> = (() => {
  const list: CircleCollider[] = [];

  OUTDOOR_RIM_ROCKS.forEach((r, idx) => {
    list.push({
      id: `rim-rock-${idx}`,
      x: r.x,
      z: r.z,
      radius: r.radius,
      kind: 'rim_rock',
    });
  });

  SITTING_SPOTS.forEach((spot) => {
    if (spot.kind === 'rock') {
      list.push({
        id: spot.id,
        x: spot.x,
        z: spot.z,
        radius: BOULDER_BACK_RADIUS,
        kind: 'pool_boulder',
      });
    } else if (spot.kind === 'ledge') {
      const isIndoor = spot.id.startsWith('ledge-in');
      const { nx, nz } = computePoolSurfaceNormal(spot);
      const tx = -nz;
      const tz = nx;
      const r = isIndoor ? INDOOR_LEDGE_THICKNESS : OUTDOOR_LEDGE_THICKNESS;
      [-0.42, 0, 0.42].forEach((off, idx) => {
        list.push({
          id: `${spot.id}-cap-${idx}`,
          x: spot.x + tx * off,
          z: spot.z + tz * off,
          radius: r,
          kind: 'ledge',
        });
      });
    }
  });

  STONE_LANTERN_POSITIONS.forEach((l, idx) => {
    list.push({
      id: `stone-lantern-${idx}`,
      x: l.x,
      z: l.z,
      radius: 0.42,
      kind: 'stone_lantern',
    });
  });

  BAMBOO_LANTERN_POSITIONS.forEach((l, idx) => {
    list.push({
      id: `bamboo-lantern-${idx}`,
      x: l.x,
      z: l.z,
      radius: 0.2,
      kind: 'bamboo_lantern',
    });
  });

  CORRIDOR_POST_POSITIONS.forEach((p, idx) => {
    list.push({
      id: `corridor-post-${idx}`,
      x: p.x,
      z: p.z,
      radius: 0.14,
      kind: 'corridor_post',
    });
  });

  RECEPTION_POST_POSITIONS.forEach((p, idx) => {
    list.push({
      id: `pavilion-post-${idx}`,
      x: p.x,
      z: p.z,
      radius: 0.17,
      kind: 'pavilion_post',
    });
  });

  list.push(
    { id: 'shishi-odoshi', x: SHISHI_ODOSHI_POS.x, z: SHISHI_ODOSHI_POS.z, radius: 0.56, kind: 'prop' },
    { id: 'omikuji-stand', x: OMIKUJI_POS.x, z: OMIKUJI_POS.z, radius: 0.29, kind: 'prop' },
    { id: 'towel-rack-l', x: TOWEL_RACK_POS.x, z: TOWEL_RACK_POS.z - 0.55, radius: 0.14, kind: 'prop' },
    { id: 'towel-rack-c', x: TOWEL_RACK_POS.x, z: TOWEL_RACK_POS.z, radius: 0.14, kind: 'prop' },
    { id: 'towel-rack-r', x: TOWEL_RACK_POS.x, z: TOWEL_RACK_POS.z + 0.55, radius: 0.14, kind: 'prop' },
    { id: 'hero-tree', x: -13.5, z: -20.5, radius: 0.48, kind: 'prop' },
    { id: 'onsen-egg-basket', x: ONSEN_EGG_BASKET_POS.x, z: ONSEN_EGG_BASKET_POS.z, radius: 0.42, kind: 'prop' },
    { id: 'waterfall-cliff', x: ONSEN_WATERFALL_POS.x, z: ONSEN_WATERFALL_POS.z, radius: 1.15, kind: 'prop' },
  );

  GROVE_TREE_SPECS.forEach((t, idx) => {
    list.push({
      id: `grove-tree-${idx}`,
      x: t.x,
      z: t.z,
      radius: Number((0.42 * t.scale).toFixed(3)),
      kind: 'prop',
    });
  });

  CORRIDOR_TEA_TABLE_POSITIONS.forEach((t, idx) => {
    list.push({
      id: `corridor-table-${idx}`,
      x: t.x,
      z: t.z,
      radius: 0.36,
      kind: 'prop',
    });
  });

  CORRIDOR_CORNER_PROPS.forEach((p) => {
    list.push({
      id: p.id,
      x: p.x,
      z: p.z,
      radius: p.radius,
      kind: 'prop',
    });
  });

  return list;
})();

export function inBounds(x: number, z: number, b: RectBounds): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function isPointInIndoorBathhouse(x: number, z: number): boolean {
  return inBounds(x, z, INDOOR_BATHHOUSE_BOUNDS);
}

/**
 * Checks whether (x, z) is inside either the indoor hinoki pool or the outdoor volcanic rock pool.
 * Uses a natural rounded-corner organic shape for the outdoor pool while keeping the indoor portal flush.
 */
export function isPointInWater(x: number, z: number): boolean {
  // Indoor pool
  if (inBounds(x, z, INDOOR_POOL_BOUNDS)) {
    return true;
  }

  // Portal throat connecting indoor & outdoor pools
  if (x >= SHOJI_PORTAL_X_MIN && x <= SHOJI_PORTAL_X_MAX && z >= 0.5 && z <= 2.2) {
    return true;
  }

  // Outdoor 28m x 22m pool: organic rounded-superellipse shape centered at (0, -9.5)
  if (z <= 1.6 && z >= -21.2 && Math.abs(x) <= 14.2) {
    const cx = 0;
    const cz = -9.6;
    const rx = 13.6;
    const rz = 11.1;
    const dx = Math.abs(x - cx) / rx;
    const dz = Math.abs(z - cz) / rz;
    // Slight organic rock-bay wobble
    const angle = Math.atan2(z - cz, x - cx);
    const wobble = 1 + 0.045 * Math.sin(angle * 5.0) + 0.025 * Math.cos(angle * 3.0);
    return Math.pow(dx, 2.4) + Math.pow(dz, 2.4) <= Math.pow(wobble, 2.4);
  }

  return false;
}

/**
 * Computes continuous walkable surface height (ground / steps / corridor / pool floor) at (x, z).
 */
export function groundHeightAt(x: number, z: number): number {
  // 1. Water pools + smooth entry steps
  if (isPointInWater(x, z)) {
    // Indoor wooden entry ramp/steps on south side of indoor pool (z from 10.2 down to 8.4)
    if (x >= -3.2 && x <= 3.2 && z >= 8.4 && z <= 10.2) {
      const t = (z - 8.4) / (10.2 - 8.4); // 0 at deep pool, 1 at deck
      return POOL_FLOOR_Y + t * (0.45 - POOL_FLOOR_Y);
    }
    // East pool steps connecting outdoor pool to corridor (x from 11.8 to 14.0, z from -6.5 to -2.5)
    if (x >= 11.8 && x <= 14.3 && z >= -6.5 && z <= -2.5) {
      const t = (x - 11.8) / (14.3 - 11.8);
      return POOL_FLOOR_Y + t * (0.55 - POOL_FLOOR_Y);
    }
    return POOL_FLOOR_Y;
  }

  // 2. Indoor Bathhouse Deck (around the indoor pool)
  if (inBounds(x, z, INDOOR_BATHHOUSE_BOUNDS)) {
    return 0.45;
  }

  // 3. Corridor (east wooden veranda), DJ viewing deck, and bridge approach from south courtyard
  if (inBounds(x, z, CORRIDOR_BOUNDS) || inBounds(x, z, DJ_DECK_BOUNDS)) {
    return 0.55;
  }
  if (x >= 13.8 && x <= 18.8 && z > 6.0 && z <= 12.0) {
    const t = 1 - (z - 6.0) / 6.0;
    return 0.30 + t * 0.25;
  }

  // 4. Reception Pavilion (raised timber platform) + south steps
  if (inBounds(x, z, RECEPTION_BOUNDS)) {
    return 0.42;
  }
  if (x >= -3.2 && x <= 3.2 && z > 21.0 && z <= 22.8) {
    const t = 1 - (z - 21.0) / 1.8;
    return 0.30 + t * 0.12;
  }

  // 5. North Temple Stone Terrace, Viewing Teahouse & Engawa Veranda
  if (inBounds(x, z, TEMPLE_ROOM_BOUNDS)) {
    return 3.6;
  }
  if (inBounds(x, z, TEMPLE_ENGAWA_BOUNDS)) {
    return 3.55;
  }
  // Teahouse front veranda wooden steps (x in [-5.2, -0.8], z from -32.2 to -30.7)
  if (x >= -5.2 && x <= -0.8 && z > -32.2 && z <= -30.7) {
    const t = 1 - (z - -32.2) / 1.5;
    return 3.2 + t * 0.35;
  }
  // Teahouse east veranda side steps toward Bell Tower (x from 4.8 to 5.9, z in [-39.9, -37.5])
  if (x > 4.8 && x <= 5.9 && z >= -39.9 && z <= -37.5) {
    const t = 1 - (x - 4.8) / 1.1;
    return 3.2 + t * 0.35;
  }
  if (z <= -27.5) {
    return 3.2;
  }
  if (x >= -4.5 && x <= 4.5 && z < -21.8 && z > -27.5) {
    const t = (-21.8 - z) / (27.5 - 21.8);
    return 0.35 + t * (3.2 - 0.35);
  }
  // Steep rock embankment left/right of north stairs
  if (z < -22.5 && z > -27.5) {
    const t = (-22.5 - z) / 5.0;
    return 0.35 + t * (3.2 - 0.35);
  }

  // 6. South Bamboo Entrance Steps (z from 36 to 50)
  if (z > 36.0) {
    const t = Math.min(1, (z - 36.0) / 14.0);
    return 0.30 - t * 0.85;
  }

  // 7. Gentle courtyard / shore ground elevation
  const edgeRise = Math.max(0, (Math.abs(x) - 22) * 0.08);
  return 0.30 + edgeRise;
}

export function waterDepthAt(x: number, z: number): number {
  if (!isPointInWater(x, z)) return 0;
  const floor = groundHeightAt(x, z);
  return Math.max(0, WATER_LEVEL - floor);
}

/**
 * Resolves solid wall/building collisions and world bounds so characters stay smoothly inside walkable space.
 */
export function resolveCollision(
  x: number,
  z: number,
  radius: number,
  shojiOpen: boolean,
  templeShojiOpen = false,
): { x: number; z: number } {
  let nx = Math.max(-39.5, Math.min(39.5, x));
  let nz = Math.max(-46.5, Math.min(48.0, z));

  // Push out of closed Shoji doors at z = 2.0, x in [-4.2, 4.2]
  if (!shojiOpen && nx >= SHOJI_PORTAL_X_MIN - radius && nx <= SHOJI_PORTAL_X_MAX + radius) {
    if (Math.abs(nz - SHOJI_PORTAL_Z) < 0.35 + radius) {
      nz = nz >= SHOJI_PORTAL_Z ? SHOJI_PORTAL_Z + 0.35 + radius : SHOJI_PORTAL_Z - (0.35 + radius);
    }
  }

  // Indoor bathhouse east/west exterior walls (x = ±8, z in [2, 14])
  if (nz >= 2.0 - radius && nz <= 14.0 + radius) {
    if (Math.abs(nx - 8.0) < 0.35 + radius) {
      nx = nx >= 8.0 ? 8.0 + 0.35 + radius : 8.0 - (0.35 + radius);
    }
    if (Math.abs(nx + 8.0) < 0.35 + radius) {
      nx = nx <= -8.0 ? -8.0 - (0.35 + radius) : -8.0 + (0.35 + radius);
    }
  }

  // Indoor bathhouse north wall flanking the shoji portal (z = 2.0, |x| > 4.2 and <= 8.2)
  if (Math.abs(nz - 2.0) < 0.35 + radius && Math.abs(nx) <= 8.2 + radius) {
    if (Math.abs(nx) > 4.2 - radius * 0.5) {
      nz = nz >= 2.0 ? 2.0 + 0.35 + radius : 2.0 - (0.35 + radius);
    }
  }

  // Indoor bathhouse south wall flanking the doorway (z = 14.0, |x| > 2.4 and <= 8.2)
  if (Math.abs(nz - 14.0) < 0.35 + radius && Math.abs(nx) <= 8.2 + radius) {
    if (Math.abs(nx) > 2.4) {
      nz = nz >= 14.0 ? 14.0 + 0.35 + radius : 14.0 - (0.35 + radius);
    }
  }

  // North temple terrace retaining cliff outside stairs (z in [-27.5, -22.5], |x| > 4.5)
  if (nz < -22.2 && nz > -27.5 && Math.abs(nx) > 4.5) {
    if (nz < -24.5) nz = -27.5 - radius;
    else nz = -22.2 + radius;
  }

  // Lakeside Corridor Rear Shoji & Bamboo Screen Wall (x = 18.78, z in [-24.0, +6.0])
  if (nz >= -24.0 - radius && nz <= 6.0 + radius && Math.abs(nx - 18.78) < 0.16 + radius) {
    nx = nx >= 18.78 ? 18.78 + 0.16 + radius : 18.78 - (0.16 + radius);
  }

  // Teahouse Engawa Perimeter Wooden Railings ([-10.8, 4.8] x [-45.2, -32.2])
  // West railing (x = -10.75)
  if (nz >= -45.2 - radius && nz <= -32.2 + radius && Math.abs(nx - -10.75) < 0.16 + radius) {
    nx = nx >= -10.75 ? -10.75 + 0.16 + radius : -10.75 - (0.16 + radius);
  }
  // East railing (x = 4.75) with Bell-Tower side step gap at z in [-39.9, -37.5]
  if (
    nz >= -45.2 - radius &&
    nz <= -32.2 + radius &&
    (nz < -39.9 + radius * 0.4 || nz > -37.5 - radius * 0.4) &&
    Math.abs(nx - 4.75) < 0.16 + radius
  ) {
    nx = nx >= 4.75 ? 4.75 + 0.16 + radius : 4.75 - (0.16 + radius);
  }
  // Rear North railing (z = -45.15)
  if (nx >= -10.8 - radius && nx <= 4.8 + radius && Math.abs(nz - -45.15) < 0.16 + radius) {
    nz = nz >= -45.15 ? -45.15 + 0.16 + radius : -45.15 - (0.16 + radius);
  }
  // Front South railings (z = -32.25) flanking the front veranda entrance steps (x in [-5.2, -0.8])
  if (
    nx >= -10.8 - radius &&
    nx <= 4.8 + radius &&
    (nx < -5.2 + radius * 0.4 || nx > -0.8 - radius * 0.4) &&
    Math.abs(nz - -32.25) < 0.16 + radius
  ) {
    nz = nz >= -32.25 ? -32.25 + 0.16 + radius : -32.25 - (0.16 + radius);
  }

  // Teahouse Room Walls (x in [-8.6, 2.6], z in [-43.0, -34.6])
  // West wall (x = -8.6) and East wall (x = 2.6)
  if (nz >= -43.0 - radius && nz <= -34.6 + radius) {
    if (Math.abs(nx - -8.6) < 0.22 + radius) {
      nx = nx >= -8.6 ? -8.6 + 0.22 + radius : -8.6 - (0.22 + radius);
    }
    if (Math.abs(nx - 2.6) < 0.22 + radius) {
      nx = nx >= 2.6 ? 2.6 + 0.22 + radius : 2.6 - (0.22 + radius);
    }
  }
  // Rear wall (z = -43.0)
  if (nx >= -8.6 - radius && nx <= 2.6 + radius && Math.abs(nz - -43.0) < 0.22 + radius) {
    nz = nz >= -43.0 ? -43.0 + 0.22 + radius : -43.0 - (0.22 + radius);
  }
  // Front wall (z = -34.6): flanking walls + clickable sliding Shoji doors in [-5.6, -0.4]
  if (nx >= -8.6 - radius && nx <= 2.6 + radius && Math.abs(nz - -34.6) < 0.22 + radius) {
    const inDoorwaySpan = nx >= TEMPLE_SHOJI_X_MIN + radius * 0.4 && nx <= TEMPLE_SHOJI_X_MAX - radius * 0.4;
    if (!inDoorwaySpan || !templeShojiOpen) {
      nz = nz >= -34.6 ? -34.6 + 0.22 + radius : -34.6 - (0.22 + radius);
    }
  }

  // Central Sunken Hearth (地炉) collision box at (-3.0, -39.0), half-extent 0.76
  const hxMin = TEMPLE_HEARTH_POS.x - 0.76 - radius;
  const hxMax = TEMPLE_HEARTH_POS.x + 0.76 + radius;
  const hzMin = TEMPLE_HEARTH_POS.z - 0.76 - radius;
  const hzMax = TEMPLE_HEARTH_POS.z + 0.76 + radius;
  if (nx >= hxMin && nx <= hxMax && nz >= hzMin && nz <= hzMax) {
    const dl = Math.abs(nx - hxMin);
    const dr = Math.abs(nx - hxMax);
    const df = Math.abs(nz - hzMax);
    const db = Math.abs(nz - hzMin);
    const m = Math.min(dl, dr, df, db);
    if (m === df) nz = hzMax;
    else if (m === db) nz = hzMin;
    else if (m === dl) nx = hxMin;
    else nx = hxMax;
  }

  // Bell Tower 4 pillars collision around (11, -32) — allow walking right up to the bell!
  const bellPilots: Vec2[] = [
    { x: 9.2, z: -33.8 },
    { x: 12.8, z: -33.8 },
    { x: 9.2, z: -30.2 },
    { x: 12.8, z: -30.2 },
  ];
  for (const p of bellPilots) {
    const dx = nx - p.x;
    const dz = nz - p.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 0.35 + radius;
    if (dist < minDist && dist > 0.0001) {
      nx = p.x + (dx / dist) * minDist;
      nz = p.z + (dz / dist) * minDist;
    }
  }

  // Hinoki DJ Booth counter collision box at (13.25, 0.6), half-extents (0.37, 0.88)
  const djxMin = DJ_BOOTH_POS.x - 0.37 - radius;
  const djxMax = DJ_BOOTH_POS.x + 0.37 + radius;
  const djzMin = DJ_BOOTH_POS.z - 0.88 - radius;
  const djzMax = DJ_BOOTH_POS.z + 0.88 + radius;
  if (nx >= djxMin && nx <= djxMax && nz >= djzMin && nz <= djzMax) {
    const dl = Math.abs(nx - djxMin);
    const dr = Math.abs(nx - djxMax);
    const df = Math.abs(nz - djzMax);
    const db = Math.abs(nz - djzMin);
    const m = Math.min(dl, dr, df, db);
    if (m === dr) nx = djxMax;
    else if (m === dl) nx = djxMin;
    else if (m === df) nz = djzMax;
    else nz = djzMin;
  }

  // Circular obstacles: rim rocks, central pool boulders, poolside ledges, stone lanterns, corridor/pavilion posts, props & trees
  let prevSingleCollider: CircleCollider | null = null;
  let prevSingleOverlap = 0;

  for (let pass = 0; pass < 32; pass++) {
    let sumX = 0;
    let sumZ = 0;
    let hits = 0;
    let maxOverlap = 0;
    let singleCollider: CircleCollider | null = null;
    for (const c of WORLD_CIRCLE_COLLIDERS) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.radius + radius;
      if (dist < minDist - 1e-6) {
        const overlap = minDist - dist;
        if (overlap > maxOverlap) maxOverlap = overlap;
        hits++;
        singleCollider = c;
        if (dist > 0.0001) {
          sumX += (dx / dist) * overlap;
          sumZ += (dz / dist) * overlap;
        } else {
          sumX += overlap;
        }
      }
    }
    if (hits === 0) break;

    // Detect 2-circle pinch oscillation (alternating between two adjacent colliders along a shallow chord)
    if (
      hits === 1 &&
      pass >= 2 &&
      singleCollider &&
      prevSingleCollider &&
      singleCollider.id !== prevSingleCollider.id &&
      maxOverlap < 0.08 &&
      prevSingleOverlap < 0.08
    ) {
      const c1 = prevSingleCollider;
      const c2 = singleCollider;
      const r1 = c1.radius + radius + 0.0015;
      const r2 = c2.radius + radius + 0.0015;
      const cdx = c2.x - c1.x;
      const cdz = c2.z - c1.z;
      const cd = Math.hypot(cdx, cdz);
      if (cd > 1e-4 && cd < r1 + r2) {
        const ux = cdx / cd;
        const uz = cdz / cd;
        const a = (r1 * r1 - r2 * r2 + cd * cd) / (2 * cd);
        const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
        const mx = c1.x + a * ux;
        const mz = c1.z + a * uz;
        const ax = mx - h * uz;
        const az = mz + h * ux;
        const bx = mx + h * uz;
        const bz = mz - h * ux;
        if (Math.hypot(ax - nx, az - nz) <= Math.hypot(bx - nx, bz - nz)) {
          nx = ax;
          nz = az;
        } else {
          nx = bx;
          nz = bz;
        }
        prevSingleCollider = null;
        prevSingleOverlap = 0;
        continue;
      }
    }

    if (hits === 1) {
      prevSingleCollider = singleCollider;
      prevSingleOverlap = maxOverlap;
    } else {
      prevSingleCollider = null;
      prevSingleOverlap = 0;
    }

    const sumLen = Math.hypot(sumX, sumZ);
    if (hits >= 2 && sumLen < maxOverlap * 0.35) {
      // Trapped in multi-rock centroid pocket: escape toward nearest non-overlapping exterior sample
      let escaped = false;
      for (let distStep = 1.2; distStep <= 3.6 && !escaped; distStep += 0.8) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const tx = nx + Math.cos(ang) * distStep;
          const tz = nz + Math.sin(ang) * distStep;
          const blocked = WORLD_CIRCLE_COLLIDERS.some(
            (c) => Math.hypot(tx - c.x, tz - c.z) < c.radius + radius,
          );
          if (!blocked) {
            nx = tx;
            nz = tz;
            escaped = true;
            break;
          }
        }
      }
      if (escaped) break;
    }
    if (sumLen > 0.0001) {
      const step =
        hits === 1
          ? sumLen
          : sumLen < maxOverlap * 0.85
            ? Math.max(0.04, maxOverlap * 2.0)
            : Math.max(maxOverlap, Math.min(sumLen, maxOverlap * 1.5));
      nx += (sumX / sumLen) * step;
      nz += (sumZ / sumLen) * step;
    } else {
      // Collinear overlap tie: escape radially outward from pool center (0, -9.6)
      const rx = nx;
      const rz = nz + 9.6;
      const rLen = Math.hypot(rx, rz) || 1;
      nx += (rx / rLen) * maxOverlap;
      nz += (rz / rLen) * maxOverlap;
    }
  }

  return { x: nx, z: nz };
}

/**
 * Deterministic 24-minute real-time = 24-hour game-time cycle.
 * Returns fractional hour in [0, 24).
 */
export function calculateWorldHour(
  nowMs: number,
  worldEpochMs: number,
  preset: TimePreset,
): number {
  if (preset === 'dawn') return 6.25;
  if (preset === 'afternoon') return 14.2;
  if (preset === 'dusk') return 18.15;
  if (preset === 'night') return 23.2;

  const cycleMs = 24 * 60 * 1000; // 24 real minutes
  // Start world at pleasant golden late-afternoon (~16:30) at epoch 0 so first impression glows
  const offsetHours = 16.5;
  const elapsed = ((nowMs - worldEpochMs) % cycleMs + cycleMs) % cycleMs;
  return (offsetHours + (elapsed / cycleMs) * 24) % 24;
}

export function formatGameClock(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTimePhaseLabel(hour: number): string {
  if (hour >= 5 && hour < 8) return '清晨';
  if (hour >= 8 && hour < 16.5) return '午后';
  if (hour >= 16.5 && hour < 19.5) return '黄昏';
  return '深夜';
}

export function areLanternsLit(hour: number): boolean {
  return hour >= 17.4 || hour < 6.6;
}

export interface SkyAtmosphere {
  sunAltitude: number; // radians
  sunAzimuth: number;
  skyTopHex: number;
  skyHorizonHex: number;
  skyAfterglowHex: number;
  fogHex: number;
  fogDensity: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  lanternFactor: number; // 0..1
  starOpacity: number; // 0..1
  duskFactor: number; // 0..1 peak sunset glow
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const ar = (hexA >> 16) & 255;
  const ag = (hexA >> 8) & 255;
  const ab = hexA & 255;
  const br = (hexB >> 16) & 255;
  const bg = (hexB >> 8) & 255;
  const bb = hexB & 255;
  const r = Math.round(lerpNum(ar, br, t));
  const g = Math.round(lerpNum(ag, bg, t));
  const b = Math.round(lerpNum(ab, bb, t));
  return (r << 16) | (g << 8) | b;
}

interface Keyframe {
  hour: number;
  skyTop: number;
  skyHorizon: number;
  skyAfterglow: number;
  fog: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  lantern: number;
  stars: number;
  dusk: number;
}

const KEYFRAMES: Keyframe[] = [
  {
    hour: 0,
    skyTop: 0x09101f,
    skyHorizon: 0x162238,
    skyAfterglow: 0x1a2842,
    fog: 0x131d30,
    fogDensity: 0.0115,
    sunColor: 0x9bb8e8,
    sunIntensity: 0.48,
    hemiSky: 0x2f436e,
    hemiGround: 0x14171d,
    hemiIntensity: 0.55,
    lantern: 1.0,
    stars: 0.95,
    dusk: 0.0,
  },
  {
    hour: 5.5,
    skyTop: 0x263554,
    skyHorizon: 0xd18c72,
    skyAfterglow: 0xe89970,
    fog: 0x8f7474,
    fogDensity: 0.0125,
    sunColor: 0xffb382,
    sunIntensity: 0.95,
    hemiSky: 0x8fa4c9,
    hemiGround: 0x3b3530,
    hemiIntensity: 0.72,
    lantern: 0.75,
    stars: 0.25,
    dusk: 0.15,
  },
  {
    hour: 8.5,
    skyTop: 0x4c7fae,
    skyHorizon: 0xd9e1e6,
    skyAfterglow: 0xe6ebed,
    fog: 0xcbd5dc,
    fogDensity: 0.0082,
    sunColor: 0xfff2dc,
    sunIntensity: 1.75,
    hemiSky: 0xaed0ea,
    hemiGround: 0x575b4c,
    hemiIntensity: 0.95,
    lantern: 0.0,
    stars: 0.0,
    dusk: 0.0,
  },
  {
    hour: 14.0,
    skyTop: 0x3f78ad,
    skyHorizon: 0xd6dfe4,
    skyAfterglow: 0xe5ecef,
    fog: 0xc9d4db,
    fogDensity: 0.0075,
    sunColor: 0xfff5e4,
    sunIntensity: 1.9,
    hemiSky: 0xb7d8f0,
    hemiGround: 0x5f6250,
    hemiIntensity: 1.0,
    lantern: 0.0,
    stars: 0.0,
    dusk: 0.0,
  },
  {
    hour: 16.5,
    skyTop: 0x3b6396,
    skyHorizon: 0xf6ba88,
    skyAfterglow: 0xff9457,
    fog: 0xdfa989,
    fogDensity: 0.0082,
    sunColor: 0xffcf92,
    sunIntensity: 1.72,
    hemiSky: 0xcea6b4,
    hemiGround: 0x67493d,
    hemiIntensity: 0.98,
    lantern: 0.25,
    stars: 0.0,
    dusk: 0.45,
  },
  {
    hour: 18.0,
    skyTop: 0x3b386b,
    skyHorizon: 0xffb878,
    skyAfterglow: 0xff854c,
    fog: 0xbd745c,
    fogDensity: 0.0078,
    sunColor: 0xffb672,
    sunIntensity: 1.48,
    hemiSky: 0xd48e80,
    hemiGround: 0x452b2a,
    hemiIntensity: 0.85,
    lantern: 0.92,
    stars: 0.16,
    dusk: 1.0,
  },
  {
    hour: 18.7,
    skyTop: 0x22234d,
    skyHorizon: 0xeb845e,
    skyAfterglow: 0xf56947,
    fog: 0x8d5258,
    fogDensity: 0.0092,
    sunColor: 0xff945c,
    sunIntensity: 1.05,
    hemiSky: 0x996f8e,
    hemiGround: 0x3b2830,
    hemiIntensity: 0.76,
    lantern: 0.98,
    stars: 0.45,
    dusk: 0.72,
  },
  {
    hour: 20.0,
    skyTop: 0x101a34,
    skyHorizon: 0x243456,
    skyAfterglow: 0x2b3d63,
    fog: 0x1b2842,
    fogDensity: 0.011,
    sunColor: 0xa8c4f0,
    sunIntensity: 0.62,
    hemiSky: 0x455f94,
    hemiGround: 0x222630,
    hemiIntensity: 0.72,
    lantern: 1.0,
    stars: 0.9,
    dusk: 0.0,
  },
  {
    hour: 24.0,
    skyTop: 0x0c152b,
    skyHorizon: 0x1d2b47,
    skyAfterglow: 0x223254,
    fog: 0x17233a,
    fogDensity: 0.011,
    sunColor: 0xa8c4f0,
    sunIntensity: 0.62,
    hemiSky: 0x455f94,
    hemiGround: 0x222630,
    hemiIntensity: 0.72,
    lantern: 1.0,
    stars: 0.95,
    dusk: 0.0,
  },
];

export function computeSkyAtmosphere(hour: number, season: Season): SkyAtmosphere {
  const h = ((hour % 24) + 24) % 24;
  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.hour - k0.hour);
  const t = Math.min(1, Math.max(0, (h - k0.hour) / span));

  // Sun angle across sky (peaks at 12:30, low golden/sunset arc in west-northwest, moon at night)
  const dayArc = ((h - 6) / 12) * Math.PI;
  const isDay = h >= 5.5 && h <= 18.8;
  const sunAltitude = isDay ? Math.max(0.11, Math.sin(dayArc) * 1.1) : 0.48;
  const sunAzimuth = isDay ? ((h - 12) / 12) * 1.35 : -0.6;

  const duskFactor = lerpNum(k0.dusk, k1.dusk, t);
  let fogDensity = lerpNum(k0.fogDensity, k1.fogDensity, t);
  let fogHex = lerpHex(k0.fog, k1.fog, t);
  if (season === 'winter') {
    fogDensity *= 1.24;
    fogHex = lerpHex(fogHex, 0xd8e0ea, 0.22 * (1 - duskFactor * 0.55));
  } else if (season === 'autumn') {
    fogHex = lerpHex(fogHex, 0xe08e5c, 0.14);
  } else if (season === 'spring') {
    fogHex = lerpHex(fogHex, 0xe8d5db, 0.1 * (1 - duskFactor * 0.7));
  }

  return {
    sunAltitude,
    sunAzimuth,
    skyTopHex: lerpHex(k0.skyTop, k1.skyTop, t),
    skyHorizonHex: lerpHex(k0.skyHorizon, k1.skyHorizon, t),
    skyAfterglowHex: lerpHex(k0.skyAfterglow, k1.skyAfterglow, t),
    fogHex,
    fogDensity,
    sunColorHex: lerpHex(k0.sunColor, k1.sunColor, t),
    sunIntensity: lerpNum(k0.sunIntensity, k1.sunIntensity, t),
    hemiSkyHex: lerpHex(k0.hemiSky, k1.hemiSky, t),
    hemiGroundHex: lerpHex(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: lerpNum(k0.hemiIntensity, k1.hemiIntensity, t),
    lanternFactor: lerpNum(k0.lantern, k1.lantern, t),
    starOpacity: lerpNum(k0.stars, k1.stars, t),
    duskFactor,
  };
}

export function createInitialFloatingProps(): FloatingProp[] {
  const props: FloatingProp[] = [];
  // 10 hinoki wooden bath buckets scattered in outdoor & indoor pool
  const tubCoords: Vec2[] = [
    { x: -3.2, z: -4.8 },
    { x: 3.6, z: -6.2 },
    { x: -6.4, z: -11.5 },
    { x: 1.8, z: -13.4 },
    { x: 5.5, z: -3.5 },
    { x: -1.5, z: -8.2 },
    { x: 9.2, z: -12.2 },
    { x: -9.5, z: -8.0 },
    { x: -2.4, z: 5.5 }, // inside indoor pool
    { x: 2.3, z: 6.4 }, // inside indoor pool
  ];
  tubCoords.forEach((p, idx) => {
    props.push({
      id: `tub-${idx}`,
      kind: 'tub',
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      radius: 0.34,
      rotation: idx * 0.9,
      spin: 0,
      phase: idx * 1.1,
    });
  });

  // 12 floating yuzu / seasonal petals
  const yuzuCoords: Vec2[] = [
    { x: -1.2, z: -3.2 },
    { x: 2.1, z: -4.4 },
    { x: -4.8, z: -8.8 },
    { x: 4.9, z: -11.0 },
    { x: 0.4, z: -10.5 },
    { x: -2.9, z: -12.8 },
    { x: 6.2, z: -7.0 },
    { x: -7.1, z: -13.2 },
    { x: 3.1, z: -16.2 },
    { x: -0.5, z: -17.0 },
    { x: 0.9, z: 4.8 },
    { x: -1.3, z: 7.2 },
  ];
  yuzuCoords.forEach((p, idx) => {
    props.push({
      id: `yuzu-${idx}`,
      kind: 'yuzu',
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      radius: 0.14,
      rotation: idx * 0.6,
      spin: 0,
      phase: idx * 0.7,
    });
  });

  // 4 floating wooden sake trays (sake flask + cups)
  const sakeCoords: Vec2[] = [
    { x: -1.8, z: -5.6 },
    { x: 2.7, z: -8.8 },
    { x: -5.3, z: -12.6 },
    { x: 1.0, z: 5.0 }, // indoor hinoki pool
  ];
  sakeCoords.forEach((p, idx) => {
    props.push({
      id: `sake-${idx}`,
      kind: 'sake',
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      radius: 0.36,
      rotation: idx * 0.7,
      spin: 0,
      phase: idx * 1.4,
    });
  });

  // 2 playful floating rubber ducks (池畔小黄鸭)
  const duckCoords: Vec2[] = [
    { x: -4.4, z: -9.8 },
    { x: 3.9, z: -11.4 },
  ];
  duckCoords.forEach((p, idx) => {
    props.push({
      id: `duck-${idx}`,
      kind: 'duck',
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      radius: 0.24,
      rotation: idx * 1.9 + 0.4,
      spin: 0,
      phase: idx * 2.1,
    });
  });

  return props;
}

/**
 * Updates floating buckets, sake trays & yuzu physics when wading players push them through the water.
 * Returns IDs of props newly nudged by `localActor` so the client can relay pushes over WebSocket.
 */
export function updateFloatingProps(
  props: FloatingProp[],
  actors: ReadonlyArray<{ x: number; z: number; isWading: boolean; isSelf?: boolean }>,
  dt: number,
): string[] {
  const clampedDt = Math.min(dt, 0.05);
  const playerRadius = 0.42;
  const pushedSelfIds: string[] = [];

  for (const prop of props) {
    // Push by wading players
    for (const actor of actors) {
      if (!actor.isWading) continue;
      const dx = prop.x - actor.x;
      const dz = prop.z - actor.z;
      const dist = Math.hypot(dx, dz);
      const minDist = playerRadius + prop.radius;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        const nextPx = prop.x + nx * overlap * 0.85;
        const nextPz = prop.z + nz * overlap * 0.85;
        if (isPointInWater(nextPx, nextPz)) {
          prop.x = nextPx;
          prop.z = nextPz;
        }
        prop.vx += nx * 1.45;
        prop.vz += nz * 1.45;
        prop.spin += (nx - nz) * 0.8;
        if (actor.isSelf) {
          pushedSelfIds.push(prop.id);
        }
      }
    }

    // Gentle drift & water damping
    const nextX = prop.x + prop.vx * clampedDt;
    const nextZ = prop.z + prop.vz * clampedDt;

    if (isPointInWater(nextX, nextZ)) {
      prop.x = nextX;
      prop.z = nextZ;
    } else {
      // Bounce softly off rock rim
      prop.vx *= -0.45;
      prop.vz *= -0.45;
    }

    const damp = Math.exp(-2.6 * clampedDt);
    prop.vx *= damp;
    prop.vz *= damp;
    prop.rotation += prop.spin * clampedDt;
    prop.spin *= damp;
  }

  // Prop-to-prop soft separation
  for (let i = 0; i < props.length; i++) {
    for (let j = i + 1; j < props.length; j++) {
      const a = props[i];
      const b = props[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minD = a.radius + b.radius + 0.04;
      if (dist < minD && dist > 0.0001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const push = (minD - dist) * 0.45;
        if (isPointInWater(a.x - nx * push, a.z - nz * push)) {
          a.x -= nx * push;
          a.z -= nz * push;
        }
        if (isPointInWater(b.x + nx * push, b.z + nz * push)) {
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  return pushedSelfIds;
}

/**
 * Advances a floating paper lotus lantern along a slow, tranquil swirling pool current.
 */
export function stepWaterLantern(lantern: WaterLantern, dt: number): void {
  const clampedDt = Math.min(dt, 0.25);
  const cx = 0;
  const cz = -9.6;
  const rx = lantern.x - cx;
  const rz = lantern.z - cz;
  const rDist = Math.max(0.8, Math.hypot(rx, rz));

  // Gentle clockwise swirl + subtle drift away from rim toward mid-pool
  const tangentX = -rz / rDist;
  const tangentZ = rx / rDist;
  const radialPull = rDist > 8.5 ? -0.06 : rDist < 2.5 ? 0.03 : 0;

  const targetVx = tangentX * 0.26 + (rx / rDist) * radialPull;
  const targetVz = tangentZ * 0.26 + (rz / rDist) * radialPull;
  const blend = 1 - Math.exp(-1.5 * clampedDt);
  lantern.vx += (targetVx - lantern.vx) * blend;
  lantern.vz += (targetVz - lantern.vz) * blend;

  const nextX = lantern.x + lantern.vx * clampedDt;
  const nextZ = lantern.z + lantern.vz * clampedDt;
  if (isPointInWater(nextX, nextZ)) {
    lantern.x = nextX;
    lantern.z = nextZ;
  } else {
    // Gently steer inward toward pool center if touching rock boundary
    lantern.vx = (-rx / rDist) * 0.22;
    lantern.vz = (-rz / rDist) * 0.22;
    const inwardX = lantern.x + lantern.vx * clampedDt;
    const inwardZ = lantern.z + lantern.vz * clampedDt;
    if (isPointInWater(inwardX, inwardZ)) {
      lantern.x = inwardX;
      lantern.z = inwardZ;
    }
  }
  lantern.rotation += 0.12 * clampedDt;
}

/**
 * Finds nearby wading player IDs affected by a water splash around (originX, originZ).
 */
export function findNearbyWadingPlayerIds(
  players: ReadonlyArray<{ id: string; x: number; z: number; isWading: boolean }>,
  senderId: string,
  originX: number,
  originZ: number,
  radius = 3.6,
): string[] {
  const hitIds: string[] = [];
  const rSq = radius * radius;
  for (const p of players) {
    if (p.id === senderId || !p.isWading) continue;
    const dx = p.x - originX;
    const dz = p.z - originZ;
    if (dx * dx + dz * dz <= rSq) {
      hitIds.push(p.id);
    }
  }
  return hitIds;
}

export const SOAK_FULL_BLUSH_SECONDS = 300;
export const SHORE_COOL_RATE_PER_SECOND = 2;
export const SHORE_COOL_BLUSH_SECONDS = 45;
export const BLUSH_STEAM_THRESHOLD = 0.6;

export interface SoakThermalState {
  soakSeconds: number;
  blushLevel: number;
}

export interface BlushVisuals {
  colorHex: number;
  opacity: number;
  scaleX: number;
  scaleY: number;
}

/**
 * Formats accumulated or cooling soaking duration as MM:SS for the top-left HUD pill.
 */
export function formatSoakDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Advances soak timer (+1s/s in water) and cheek blush (0 -> 1 over 300s);
 * on dry shore (deck, corridor cushions, teahouse), mountain breeze cools soakSeconds
 * down at 2s per real second while fading blushLevel in strict lockstep back to 0.
 */
export function stepSoakThermalState(
  state: SoakThermalState,
  params: { dt: number; isWading: boolean },
): SoakThermalState {
  const dt = Math.max(0, Number.isFinite(params.dt) ? params.dt : 0);
  const prevSeconds = Math.max(0, Number.isFinite(state.soakSeconds) ? state.soakSeconds : 0);
  const prevBlush = Math.max(0, Math.min(1, Number.isFinite(state.blushLevel) ? state.blushLevel : 0));

  if (params.isWading) {
    const nextSeconds = prevSeconds + dt;
    const baseBlush = Math.min(1, nextSeconds / SOAK_FULL_BLUSH_SECONDS);
    return {
      soakSeconds: nextSeconds,
      blushLevel: Math.min(1, Math.max(baseBlush, prevBlush + dt / SOAK_FULL_BLUSH_SECONDS)),
    };
  }

  if (prevSeconds <= 0) {
    return {
      soakSeconds: 0,
      blushLevel: Math.max(0, prevBlush - dt / SHORE_COOL_BLUSH_SECONDS),
    };
  }

  const nextSeconds = Math.max(0, prevSeconds - dt * SHORE_COOL_RATE_PER_SECOND);
  const prevBase = Math.min(1, prevSeconds / SOAK_FULL_BLUSH_SECONDS);
  const targetBase = Math.min(1, nextSeconds / SOAK_FULL_BLUSH_SECONDS);
  const extraBlush = Math.max(0, prevBlush - prevBase);
  const nextBlush =
    extraBlush > 0 ? Math.min(1, targetBase + extraBlush * (nextSeconds / prevSeconds)) : targetBase;

  return {
    soakSeconds: nextSeconds,
    blushLevel: nextBlush,
  };
}

/**
 * Computes three-stage thermal cheek blush visuals from normalized blushLevel (0..1):
 * 0.0 -> pale light pink, 0.5 (1-3 min) -> warm peach-rose, 1.0 (3-5+ min) -> rich cherry red.
 */
export function computeBlushVisuals(blushLevel: number): BlushVisuals {
  const level = Math.max(0, Math.min(1, Number.isFinite(blushLevel) ? blushLevel : 0));
  const palePinkHex = 0xffc4cd;
  const peachRoseHex = 0xff7b8b;
  const cherryRedHex = 0xf23850;

  if (level <= 0.5) {
    const t = level / 0.5;
    return {
      colorHex: lerpHex(palePinkHex, peachRoseHex, t),
      opacity: lerpNum(0.42, 0.78, t),
      scaleX: lerpNum(0.92, 1.14, t),
      scaleY: lerpNum(0.90, 1.12, t),
    };
  }
  const t = (level - 0.5) / 0.5;
  return {
    colorHex: lerpHex(peachRoseHex, cherryRedHex, t),
    opacity: lerpNum(0.78, 0.98, t),
    scaleX: lerpNum(1.14, 1.38, t),
    scaleY: lerpNum(1.12, 1.34, t),
  };
}

export const SCRUB_TRIGGER_RADIUS = 1.5;
export const SCRUB_ALIGN_DISTANCE = 0.65;
export const SCRUB_DURATION_SECONDS = 5.0;

export interface ScrubCandidateActor {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isDj?: boolean;
}

export interface ScrubMatch {
  targetId: string;
  targetName: string;
  standX: number;
  standY: number;
  standZ: number;
  standYaw: number;
  midX: number;
  midZ: number;
  dist: number;
}

/**
 * Computes the aligned scrubber pose 0.65m directly behind `target`, facing the target's back.
 * Since local front is -Z under rotation.y = yaw, world forward is (-sin(yaw), -cos(yaw)),
 * so world back is (+sin(yaw), +cos(yaw)).
 */
export function computeScrubAlignmentPose(target: {
  x: number;
  y: number;
  z: number;
  yaw: number;
}): { standX: number; standY: number; standZ: number; standYaw: number; midX: number; midZ: number } {
  const backX = Math.sin(target.yaw);
  const backZ = Math.cos(target.yaw);
  const standX = target.x + backX * SCRUB_ALIGN_DISTANCE;
  const standZ = target.z + backZ * SCRUB_ALIGN_DISTANCE;
  return {
    standX,
    standY: groundHeightAt(standX, standZ),
    standZ,
    standYaw: target.yaw,
    midX: target.x + backX * (SCRUB_ALIGN_DISTANCE * 0.46),
    midZ: target.z + backZ * (SCRUB_ALIGN_DISTANCE * 0.46),
  };
}

/**
 * Finds the closest traveler within 1.5m when the local player is positioned roughly behind their back.
 */
export function findScrubCandidate(
  selfPos: { x: number; z: number },
  candidates: ReadonlyArray<ScrubCandidateActor>,
  selfId?: string | null,
): ScrubMatch | null {
  let best: ScrubMatch | null = null;
  for (const c of candidates) {
    if (c.id === selfId || c.isDj) continue;
    const dx = selfPos.x - c.x;
    const dz = selfPos.z - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist > SCRUB_TRIGGER_RADIUS) continue;

    // Target's back direction is (+sin(yaw), +cos(yaw))
    const backX = Math.sin(c.yaw);
    const backZ = Math.cos(c.yaw);
    const backDot = dist < 0.05 ? 1 : (dx * backX + dz * backZ) / dist;
    if (dist >= 0.42 && backDot < 0.22) continue;

    if (!best || dist < best.dist) {
      const aligned = computeScrubAlignmentPose(c);
      best = {
        targetId: c.id,
        targetName: c.name,
        ...aligned,
        dist,
      };
    }
  }
  return best;
}

export function computeChimeBreezeAttenuation(
  playerPos: Vec2,
  chimePos: Vec2,
  maxDistance = 24,
): number {
  const dist = Math.hypot(playerPos.x - chimePos.x, playerPos.z - chimePos.z);
  if (dist >= maxDistance) return 0;
  return Math.max(0.16, 1 - (dist / maxDistance) * 0.84);
}

export function unlockOnsenStamp<T extends string = string>(
  unlocked: ReadonlyArray<T>,
  stampId: T,
): { list: T[]; newlyUnlocked: boolean } {
  if (unlocked.includes(stampId)) {
    return { list: [...unlocked], newlyUnlocked: false };
  }
  return { list: [...unlocked, stampId], newlyUnlocked: true };
}

export type KoiPattern = 'kohaku' | 'ogon' | 'showa';

export interface KoiSwimSpec {
  id: string;
  pattern: KoiPattern;
  centerX: number;
  centerZ: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  depthY: number;
  scale: number;
}

export const KOI_SPECS: ReadonlyArray<KoiSwimSpec> = [
  {
    id: 'koi-0',
    pattern: 'kohaku',
    centerX: 1.4,
    centerZ: -11.4,
    rx: 2.8,
    rz: 2.1,
    speed: 0.34,
    phase: 0.2,
    depthY: -0.26,
    scale: 1.05,
  },
  {
    id: 'koi-1',
    pattern: 'ogon',
    centerX: 1.4,
    centerZ: -11.4,
    rx: 2.4,
    rz: 1.8,
    speed: 0.34,
    phase: 2.5,
    depthY: -0.29,
    scale: 0.94,
  },
  {
    id: 'koi-2',
    pattern: 'showa',
    centerX: -1.8,
    centerZ: -8.2,
    rx: 2.3,
    rz: 1.7,
    speed: -0.29,
    phase: 1.1,
    depthY: -0.27,
    scale: 1.0,
  },
  {
    id: 'koi-3',
    pattern: 'kohaku',
    centerX: 3.1,
    centerZ: -15.0,
    rx: 2.2,
    rz: 1.6,
    speed: 0.27,
    phase: 4.1,
    depthY: -0.28,
    scale: 0.9,
  },
  {
    id: 'koi-4',
    pattern: 'ogon',
    centerX: -3.2,
    centerZ: -11.2,
    rx: 2.1,
    rz: 1.5,
    speed: -0.31,
    phase: 3.4,
    depthY: -0.25,
    scale: 0.88,
  },
];

export function computeKoiPose(
  spec: KoiSwimSpec,
  elapsed: number,
): { x: number; y: number; z: number; yaw: number; tailSwing: number } {
  const theta = elapsed * spec.speed + spec.phase;
  const x = spec.centerX + Math.cos(theta) * spec.rx;
  const z = spec.centerZ + Math.sin(theta) * spec.rz;
  const vx = -Math.sin(theta) * spec.rx * spec.speed;
  const vz = Math.cos(theta) * spec.rz * spec.speed;
  // Local +Z is Koi head nose; yaw rotates +Z toward (vx, vz)
  const yaw = Math.atan2(vx, vz);
  const y = spec.depthY + Math.sin(elapsed * 1.4 + spec.phase) * 0.025;
  const tailSwing = Math.sin(elapsed * (5.2 + Math.abs(spec.speed) * 4.0) + spec.phase) * 0.34;
  return { x, y, z, yaw, tailSwing };
}

export function computeWaterfallAttenuation(
  playerPos: Vec2,
  splashPos: Vec2 = ONSEN_WATERFALL_SPLASH_POS,
  maxDistance = 20,
): number {
  const dist = Math.hypot(playerPos.x - splashPos.x, playerPos.z - splashPos.z);
  if (dist >= maxDistance) return 0;
  const norm = 1 - dist / maxDistance;
  return norm * norm;
}

export interface ScenicWaypoint {
  id: string;
  label: string;
  subtitle: string;
  zoneLabel: string;
  x: number;
  z: number;
  yaw: number;
}

export const SCENIC_WAYPOINTS: ReadonlyArray<ScenicWaypoint> = [
  {
    id: 'courtyard',
    label: '竹林玄关',
    subtitle: '石阶灯笼与御神签小院',
    zoneLabel: '无人宿坊玄关',
    x: 0,
    z: 18.5,
    yaw: 0,
  },
  {
    id: 'indoor_bath',
    label: '桧木汤屋',
    subtitle: '暖光木屋与双人搓背浴凳',
    zoneLabel: '室内桧木汤屋',
    x: 0,
    z: 7.2,
    yaw: 0,
  },
  {
    id: 'outdoor_pool',
    label: '露天岩池',
    subtitle: '山崖温泉飞瀑与温泉玉子',
    zoneLabel: '露天火山岩浴',
    x: -2.2,
    z: -10.5,
    yaw: 0.45,
  },
  {
    id: 'corridor_dj',
    label: '电台木廊',
    subtitle: 'Lo-Fi 黑胶电台与临水茶座',
    zoneLabel: '临水木回廊',
    x: 15.8,
    z: -2.0,
    yaw: Math.PI / 2,
  },
  {
    id: 'teahouse',
    label: '山顶茶寮',
    subtitle: '炭火地炉抹茶与玻璃风铃',
    zoneLabel: '山顶茶寮 · 缘侧观景廊',
    x: -3.0,
    z: -32.6,
    yaw: 0,
  },
  {
    id: 'bell_tower',
    label: '梵钟高台',
    subtitle: '山寺古钟与俯瞰全院山景',
    zoneLabel: '山寺高台 · 钟楼庭院',
    x: 9.2,
    z: -29.2,
    yaw: -0.5,
  },
];

export function detectZoneLabel(x: number, z: number): string {
  if (inBounds(x, z, TEMPLE_ROOM_BOUNDS)) {
    return '山顶观景禅堂 · 地炉茶席';
  }
  if (inBounds(x, z, TEMPLE_ENGAWA_BOUNDS)) {
    return '山顶茶寮 · 缘侧观景廊';
  }
  if (inBounds(x, z, DJ_DECK_BOUNDS)) {
    return '山间电台 · 临水观景平台';
  }
  if (z <= -26) return '山寺高台 · 钟楼庭院';
  if (x >= 14.2 && z >= -24 && z <= 7) return '临水木回廊';
  if (isPointInIndoorBathhouse(x, z)) return '室内桧木汤屋';
  if (isPointInWater(x, z)) return '露天火山岩浴';
  if (z >= 14.5 && z <= 22.0 && Math.abs(x) <= 4.5) return '无人宿坊玄关';
  return '竹林石阶小院';
}

