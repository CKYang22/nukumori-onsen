import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_WIND_CHIME_POSITIONS,
  BAMBOO_LANTERN_POSITIONS,
  BOULDER_BACK_RADIUS,
  CORRIDOR_CHIME_POSITIONS,
  CORRIDOR_CORNER_PROPS,
  CORRIDOR_POST_POSITIONS,
  CORRIDOR_TEA_TABLE_POSITIONS,
  COURTYARD_CHIME_POSITIONS,
  DJ_BOOTH_POS,
  DJ_DECK_BOUNDS,
  DJ_STAND_POSE,
  KOI_SPECS,
  ONSEN_EGG_BASKET_POS,
  ONSEN_WATERFALL_POS,
  ONSEN_WATERFALL_SPLASH_POS,
  OUTDOOR_RIM_ROCKS,
  PLAYER_COLLISION_RADIUS,
  POOL_FLOOR_Y,
  SCENIC_WAYPOINTS,
  SCRUB_ALIGN_DISTANCE,
  SCRUB_TRIGGER_RADIUS,
  SHORE_COOL_RATE_PER_SECOND,
  SHOJI_PORTAL_Z,
  SITTING_SPOTS,
  SPAWN_BUFFER,
  STONE_LANTERN_POSITIONS,
  TEMPLE_ENGAWA_BOUNDS,
  TEMPLE_HEARTH_POS,
  TEMPLE_ROOM_BOUNDS,
  TEMPLE_SHOJI_POS,
  WATER_LEVEL,
  WIND_CHIME_POSITIONS,
  WORLD_CIRCLE_COLLIDERS,
  calculateWorldHour,
  computeBlushVisuals,
  computeChimeBreezeAttenuation,
  computeKoiPose,
  computePoolSurfaceNormal,
  computePoolsideRestPose,
  computeScrubAlignmentPose,
  computeSkyAtmosphere,
  computeWaterfallAttenuation,
  createInitialFloatingProps,
  detectZoneLabel,
  findNearbyWadingPlayerIds,
  findScrubCandidate,
  formatSoakDuration,
  groundHeightAt,
  isPointInIndoorBathhouse,
  isPointInWater,
  resolveCollision,
  stepSoakThermalState,
  stepWaterLantern,
  unlockOnsenStamp,
  updateFloatingProps,
  waterDepthAt,
} from './onsenWorld.ts';

test('indoor and outdoor pools connect continuously underwater through shoji portal', () => {
  // Indoor pool center
  assert.equal(isPointInWater(0, 6.0), true);
  assert.equal(isPointInIndoorBathhouse(0, 6.0), true);
  assert.equal(groundHeightAt(0, 6.0), POOL_FLOOR_Y);
  assert.equal(waterDepthAt(0, 6.0), WATER_LEVEL - POOL_FLOOR_Y);

  // Shoji underwater portal at z = 2.0
  assert.equal(isPointInWater(0, SHOJI_PORTAL_Z), true);
  assert.equal(groundHeightAt(0, SHOJI_PORTAL_Z), POOL_FLOOR_Y);

  // Outdoor volcanic rock pool center
  assert.equal(isPointInWater(0, -10.0), true);
  assert.equal(isPointInIndoorBathhouse(0, -10.0), false);
  assert.equal(groundHeightAt(0, -10.0), POOL_FLOOR_Y);
});

test('shoji door collision blocks when closed and opens underwater passage when open', () => {
  const closed = resolveCollision(0, 2.05, 0.35, false);
  assert.ok(Math.abs(closed.z - SHOJI_PORTAL_Z) >= 0.65);

  const open = resolveCollision(0, 2.05, 0.35, true);
  assert.equal(open.z, 2.05);
});

test('spawn buffer and temple terrace elevations are accurate', () => {
  const spawnY = groundHeightAt(0, 30);
  assert.equal(spawnY, 0.3);
  assert.equal(isPointInWater(0, 30), false);
  assert.ok(0 >= SPAWN_BUFFER.minX && 0 <= SPAWN_BUFFER.maxX);
  assert.ok(30 >= SPAWN_BUFFER.minZ && 30 <= SPAWN_BUFFER.maxZ);

  const templeY = groundHeightAt(11, -32);
  assert.equal(templeY, 3.2);
});

test('24-minute real-time cycle advances 24 game hours deterministically', () => {
  const epoch = 1_000_000;
  const h0 = calculateWorldHour(epoch, epoch, 'auto');
  const h12 = calculateWorldHour(epoch + 12 * 60 * 1000, epoch, 'auto');
  assert.ok(Math.abs(((h12 - h0 + 24) % 24) - 12) < 0.001);

  assert.equal(calculateWorldHour(epoch, epoch, 'dawn'), 6.25);
  assert.equal(calculateWorldHour(epoch, epoch, 'night'), 23.2);
});

test('atmosphere enables lanterns at night, boosts winter fog, and delivers warm sunset afterglow at dusk', () => {
  const day = computeSkyAtmosphere(14.0, 'summer');
  const dusk = computeSkyAtmosphere(18.15, 'spring');
  const night = computeSkyAtmosphere(23.0, 'summer');
  const winterNight = computeSkyAtmosphere(23.0, 'winter');

  assert.equal(day.lanternFactor, 0);
  assert.equal(day.duskFactor, 0);
  assert.equal(night.lanternFactor, 1);
  assert.equal(night.duskFactor, 0);
  assert.ok(winterNight.fogDensity > night.fogDensity);

  // Dusk peaks warmly with vibrant tangerine/coral red > green > blue in horizon, afterglow, and fog
  assert.ok(dusk.duskFactor >= 0.85);
  assert.ok(dusk.lanternFactor >= 0.9);
  for (const hex of [dusk.skyHorizonHex, dusk.skyAfterglowHex, dusk.fogHex, dusk.sunColorHex]) {
    const r = (hex >> 16) & 255;
    const g = (hex >> 8) & 255;
    const b = hex & 255;
    assert.ok(r > g && g >= b, `expected warm orange-coral dusk color, got #${hex.toString(16)}`);
  }
});

test('wading player pushes floating hinoki bath buckets & sake trays inside pool', () => {
  const props = createInitialFloatingProps();
  const sakeProps = props.filter((p) => p.kind === 'sake');
  assert.equal(sakeProps.length, 4);

  const tub = props[0];
  const initialX = tub.x;
  const actor = { x: tub.x - 0.3, z: tub.z, isWading: true, isSelf: true };

  const pushedIds = updateFloatingProps(props, [actor], 0.05);
  assert.ok(tub.x > initialX, 'tub should be pushed away in +X');
  assert.ok(tub.vx > 0, 'tub should gain positive X velocity');
  assert.ok(pushedIds.includes(tub.id));
});

test('poolside ledges, water lantern swirl, and splash proximity behave accurately', () => {
  const ledges = SITTING_SPOTS.filter((s) => s.kind === 'ledge');
  assert.ok(ledges.length >= 4);

  const lantern = {
    id: 'l-1',
    playerId: 'p-1',
    playerName: '旅人',
    wish: '愿平安',
    x: 6.0,
    z: -4.0,
    vx: 0,
    vz: 0,
    rotation: 0,
    createdAt: 0,
    expiresAt: 600_000,
  };
  for (let i = 0; i < 10; i++) {
    stepWaterLantern(lantern, 0.2);
    assert.equal(isPointInWater(lantern.x, lantern.z), true);
  }

  const hits = findNearbyWadingPlayerIds(
    [
      { id: 'self', x: 0, z: -8, isWading: true },
      { id: 'near', x: 2.0, z: -8, isWading: true },
      { id: 'dry', x: 1.0, z: -8, isWading: false },
      { id: 'far', x: 8.0, z: -8, isWading: true },
    ],
    'self',
    0,
    -8,
    3.6,
  );
  assert.deepEqual(hits, ['near']);
});

test('poolside rest spots compute inward surface normals and flush seated poses inside water', () => {
  const poolSpots = SITTING_SPOTS.filter((s) => s.kind === 'rock' || s.kind === 'ledge');
  assert.ok(poolSpots.length >= 10);
  for (const spot of poolSpots) {
    const normal = computePoolSurfaceNormal(spot);
    assert.ok(Math.abs(Math.hypot(normal.nx, normal.nz) - 1) < 1e-5);
    const pose = computePoolsideRestPose(spot);
    assert.equal(pose.soakRest, true);
    assert.equal(pose.y, POOL_FLOOR_Y);
    assert.equal(isPointInWater(pose.x, pose.z), true, `${spot.id} seated pose must be inside water`);
    const facingX = -Math.sin(pose.yaw);
    const facingZ = -Math.cos(pose.yaw);
    assert.ok(
      Math.abs(facingX - normal.nx) < 1e-4 && Math.abs(facingZ - normal.nz) < 1e-4,
      `${spot.id} should face inward normal toward open pool`,
    );
  }
});

test('mountaintop teahouse engawa, steps, sliding shoji, hearth, and 6 tea cushions behave accurately', () => {
  // Ground elevations: terrace 3.2 -> steps -> Engawa 3.55 -> tatami interior 3.6
  assert.equal(groundHeightAt(-3.0, -33.3), 3.55);
  assert.equal(groundHeightAt(-3.0, -37.2), 3.6);
  assert.ok(groundHeightAt(-3.0, -31.4) > 3.2 && groundHeightAt(-3.0, -31.4) < 3.55);
  assert.ok(groundHeightAt(5.3, -38.7) > 3.2 && groundHeightAt(5.3, -38.7) < 3.55);

  // Teahouse front sliding Shoji blocks when closed and opens when templeShojiOpen is true
  const blocked = resolveCollision(TEMPLE_SHOJI_POS.x, TEMPLE_SHOJI_POS.z - 0.1, 0.35, false, false);
  assert.ok(Math.abs(blocked.z - TEMPLE_SHOJI_POS.z) >= 0.35);

  const passed = resolveCollision(TEMPLE_SHOJI_POS.x, TEMPLE_SHOJI_POS.z - 0.1, 0.35, false, true);
  assert.equal(passed.z, TEMPLE_SHOJI_POS.z - 0.1);

  // Engawa perimeter railing blocks walking straight off the side edge, while east step gap is passable
  const railEdge = resolveCollision(TEMPLE_ENGAWA_BOUNDS.maxX - 0.25, -35.0, 0.36, false, true);
  assert.ok(railEdge.x <= TEMPLE_ENGAWA_BOUNDS.maxX - 0.35);
  const eastStepGap = resolveCollision(TEMPLE_ENGAWA_BOUNDS.maxX + 0.05, -38.7, 0.36, false, true);
  assert.equal(eastStepGap.x, TEMPLE_ENGAWA_BOUNDS.maxX + 0.05);

  // Central sunken hearth blocks walking onto the embers
  const hearth = resolveCollision(TEMPLE_HEARTH_POS.x + 0.2, TEMPLE_HEARTH_POS.z, 0.36, false, true);
  assert.ok(
    Math.abs(hearth.x - TEMPLE_HEARTH_POS.x) >= 0.76 + 0.35 ||
      Math.abs(hearth.z - TEMPLE_HEARTH_POS.z) >= 0.76 + 0.35,
  );

  // 6 tea cushions inside tatami room facing the central hearth
  const teaCushions = SITTING_SPOTS.filter((s) => s.kind === 'tea_cushion');
  assert.equal(teaCushions.length, 6);
  for (const c of teaCushions) {
    assert.ok(c.x > TEMPLE_ROOM_BOUNDS.minX && c.x < TEMPLE_ROOM_BOUNDS.maxX);
    assert.ok(c.z > TEMPLE_ROOM_BOUNDS.minZ && c.z < TEMPLE_ROOM_BOUNDS.maxZ);
    const pose = computePoolsideRestPose(c);
    assert.equal(pose.soakRest, false);
    assert.equal(pose.y, 3.69);
    const toHearthX = TEMPLE_HEARTH_POS.x - c.x;
    const toHearthZ = TEMPLE_HEARTH_POS.z - c.z;
    const len = Math.hypot(toHearthX, toHearthZ);
    const facingX = -Math.sin(pose.yaw);
    const facingZ = -Math.cos(pose.yaw);
    assert.ok(Math.abs(facingX - toHearthX / len) < 1e-3 && Math.abs(facingZ - toHearthZ / len) < 1e-3);
  }
});

test('lakeside corridor red cushions face west (-X) toward outdoor pool and sit cleanly above cushion top', () => {
  const cushions = SITTING_SPOTS.filter((s) => s.kind === 'cushion');
  assert.equal(cushions.length, 8);
  for (const c of cushions) {
    const pose = computePoolsideRestPose(c);
    assert.equal(pose.soakRest, false);
    assert.equal(pose.y, 0.64);
    const facingX = -Math.sin(pose.yaw);
    const facingZ = -Math.cos(pose.yaw);
    assert.ok(facingX < -0.99, `corridor cushion ${c.id} must face west (-X) toward pool, got ${facingX}`);
    assert.ok(Math.abs(facingZ) < 1e-5);
  }
});

test('hinoki DJ viewing deck sits dry at y=0.55 overlooking pool with unobstructed west-facing stand pose', () => {
  assert.equal(isPointInWater(DJ_BOOTH_POS.x, DJ_BOOTH_POS.z), false);
  assert.equal(isPointInWater(DJ_STAND_POSE.x, DJ_STAND_POSE.z), false);
  assert.equal(groundHeightAt(DJ_STAND_POSE.x, DJ_STAND_POSE.z), 0.55);
  assert.equal(DJ_STAND_POSE.y, 0.55);
  assert.ok(
    DJ_STAND_POSE.x >= DJ_DECK_BOUNDS.minX &&
      DJ_STAND_POSE.x <= DJ_DECK_BOUNDS.maxX &&
      DJ_STAND_POSE.z >= DJ_DECK_BOUNDS.minZ &&
      DJ_STAND_POSE.z <= DJ_DECK_BOUNDS.maxZ,
  );

  // Facing west (-X) overlooking the outdoor hot spring pool
  const facingX = -Math.sin(DJ_STAND_POSE.yaw);
  const facingZ = -Math.cos(DJ_STAND_POSE.yaw);
  assert.ok(facingX < -0.99, `DJ stand pose must face west (-X) toward pool, got ${facingX}`);
  assert.ok(Math.abs(facingZ) < 1e-5);

  // Stand pose behind booth is unobstructed while counter center pushes player out
  const standCleared = resolveCollision(DJ_STAND_POSE.x, DJ_STAND_POSE.z, 0.36, false, false);
  assert.equal(standCleared.x, DJ_STAND_POSE.x);
  assert.equal(standCleared.z, DJ_STAND_POSE.z);

  const insideBooth = resolveCollision(DJ_BOOTH_POS.x, DJ_BOOTH_POS.z, 0.36, false, false);
  assert.ok(
    Math.hypot(insideBooth.x - DJ_BOOTH_POS.x, insideBooth.z - DJ_BOOTH_POS.z) > 0.2,
    'player collision should push out of DJ booth cabinet',
  );
});

test('soak duration formatting, 0-300s thermal blush progression, and 2x shore breeze cooling behave accurately', () => {
  assert.equal(SHORE_COOL_RATE_PER_SECOND, 2);
  assert.equal(formatSoakDuration(0), '00:00');
  assert.equal(formatSoakDuration(65.9), '01:05');
  assert.equal(formatSoakDuration(135), '02:15');
  assert.equal(formatSoakDuration(305), '05:05');

  // 0s -> 150s -> 300s soaking progression (+1s/s, blush rises 0 -> 0.5 -> 1.0)
  let state = { soakSeconds: 0, blushLevel: 0 };
  state = stepSoakThermalState(state, { dt: 150, isWading: true });
  assert.equal(state.soakSeconds, 150);
  assert.ok(Math.abs(state.blushLevel - 0.5) < 1e-6);

  state = stepSoakThermalState(state, { dt: 150, isWading: true });
  assert.equal(state.soakSeconds, 300);
  assert.equal(state.blushLevel, 1);

  // Extra soaking stays clamped at blushLevel = 1 while soakSeconds continues counting
  state = stepSoakThermalState(state, { dt: 25, isWading: true });
  assert.equal(state.soakSeconds, 325);
  assert.equal(state.blushLevel, 1);

  // Stepping onto shore counts down soakSeconds at 2s per second; while > 300s blush stays 1.0, then drops strictly with soakSeconds/300
  state = stepSoakThermalState(state, { dt: 12.5, isWading: false });
  assert.equal(state.soakSeconds, 300);
  assert.equal(state.blushLevel, 1);

  // 75s on shore cools 150s (300 -> 150), syncing blushLevel cleanly to 0.5
  state = stepSoakThermalState(state, { dt: 75, isWading: false });
  assert.equal(state.soakSeconds, 150);
  assert.ok(Math.abs(state.blushLevel - 0.5) < 1e-6);

  // Re-entering water mid-cooldown resumes accumulating from remaining soakSeconds and blushLevel
  state = stepSoakThermalState(state, { dt: 30, isWading: true });
  assert.equal(state.soakSeconds, 180);
  assert.ok(Math.abs(state.blushLevel - 0.6) < 1e-6);

  // Cooling all the way back down (90s on shore -> -180s) returns both soakSeconds and blushLevel to 0 cleanly
  state = stepSoakThermalState(state, { dt: 90, isWading: false });
  assert.equal(state.soakSeconds, 0);
  assert.equal(state.blushLevel, 0);

  // Sake blush boost on top of soak cools down proportionally and hits 0 together at 00:00
  let tipsy = stepSoakThermalState({ soakSeconds: 60, blushLevel: 0.52 }, { dt: 15, isWading: false });
  assert.equal(tipsy.soakSeconds, 30);
  assert.ok(tipsy.blushLevel > 0.1 && tipsy.blushLevel < 0.52);
  tipsy = stepSoakThermalState(tipsy, { dt: 15, isWading: false });
  assert.equal(tipsy.soakSeconds, 0);
  assert.equal(tipsy.blushLevel, 0);

  // Three-stage blush visuals deepen from pale pink -> peach-rose -> cherry red with growing opacity & scale
  const cool = computeBlushVisuals(0);
  const mid = computeBlushVisuals(0.5);
  const hot = computeBlushVisuals(1);
  assert.ok(cool.opacity < mid.opacity && mid.opacity < hot.opacity);
  assert.ok(cool.scaleX < mid.scaleX && mid.scaleX < hot.scaleX);
  assert.notEqual(cool.colorHex, mid.colorHex);
  assert.notEqual(mid.colorHex, hot.colorHex);
});

test('indoor bath_stool spots sit dry on bathhouse deck with unobstructed 0.65m back-scrubbing space behind them', () => {
  const stools = SITTING_SPOTS.filter((s) => s.kind === 'bath_stool');
  assert.equal(stools.length, 4);
  for (const s of stools) {
    assert.equal(isPointInIndoorBathhouse(s.x, s.z), true);
    assert.equal(isPointInWater(s.x, s.z), false);
    assert.equal(groundHeightAt(s.x, s.z), 0.45);
    const pose = computePoolsideRestPose(s);
    assert.equal(pose.soakRest, false);
    assert.equal(pose.y, 0.65);

    const align = computeScrubAlignmentPose({ x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw });
    assert.ok(Math.abs(Math.hypot(align.standX - pose.x, align.standZ - pose.z) - SCRUB_ALIGN_DISTANCE) < 1e-5);
    const cleared = resolveCollision(align.standX, align.standZ, 0.36, false, false);
    assert.ok(
      Math.hypot(cleared.x - align.standX, cleared.z - align.standZ) < 1e-4,
      `space 0.65m behind ${s.id} must remain unobstructed for scrubber`,
    );
  }
});

test('findScrubCandidate detects travelers within 1.5m behind their back and ignores travelers in front or > 1.5m away', () => {
  // Target at (-6.35, 4.6) facing East (+X): yaw = -Math.PI/2 => forward (+1, 0), back (-1, 0)
  const target = { id: 'target-1', name: '雪音', x: -6.35, y: 0.65, z: 4.6, yaw: -Math.PI / 2 };

  // Scrubber standing 1.1m behind target's back (-X side)
  const behind = findScrubCandidate({ x: -7.45, z: 4.6 }, [target], 'self-1');
  assert.ok(behind !== null);
  assert.equal(behind.targetId, 'target-1');
  assert.ok(Math.abs(behind.standX - (-6.35 - SCRUB_ALIGN_DISTANCE)) < 1e-4);
  assert.ok(Math.abs(behind.standZ - 4.6) < 1e-4);
  assert.equal(behind.standYaw, target.yaw);

  // Scrubber standing 1.1m in front of target (+X side) -> null
  const inFront = findScrubCandidate({ x: -5.25, z: 4.6 }, [target], 'self-1');
  assert.equal(inFront, null);

  // Scrubber standing 1.65m behind target (> 1.5m) -> null
  const tooFar = findScrubCandidate({ x: -6.35 - (SCRUB_TRIGGER_RADIUS + 0.15), z: 4.6 }, [target], 'self-1');
  assert.equal(tooFar, null);

  // Active DJ cannot be targeted
  const djOnly = findScrubCandidate({ x: -7.0, z: 4.6 }, [{ ...target, isDj: true }], 'self-1');
  assert.equal(djOnly, null);
});

test('all pool rim rocks, central boulders, stone lanterns, and corridor posts enforce circular collision and tangential sliding', () => {
  assert.equal(PLAYER_COLLISION_RADIUS, 0.38);
  assert.ok(OUTDOOR_RIM_ROCKS.length >= 30);
  assert.ok(WORLD_CIRCLE_COLLIDERS.length >= OUTDOOR_RIM_ROCKS.length + 4 + STONE_LANTERN_POSITIONS.length + CORRIDOR_POST_POSITIONS.length);

  // Walking inside any rim rock, boulder, stone lantern, or corridor post pushes actor cleanly outside
  for (const col of WORLD_CIRCLE_COLLIDERS) {
    const inside = resolveCollision(col.x + 0.05, col.z + 0.03, PLAYER_COLLISION_RADIUS, true, true);
    const d = Math.hypot(inside.x - col.x, inside.z - col.z);
    assert.ok(
      d >= col.radius + PLAYER_COLLISION_RADIUS - 5e-4,
      `collider ${col.id} (${col.kind}) must push player out to >= ${(col.radius + PLAYER_COLLISION_RADIUS).toFixed(3)}, got ${d.toFixed(3)}`,
    );
  }

  // Tangential sliding around a central pool boulder: pushing diagonally into rock-0 slides smoothly around perimeter
  const rock0 = SITTING_SPOTS.find((s) => s.id === 'rock-0')!;
  const safeR = BOULDER_BACK_RADIUS + PLAYER_COLLISION_RADIUS;
  let px = rock0.x - safeR - 0.1;
  let pz = rock0.z + 0.45;
  for (let step = 0; step < 12; step++) {
    const next = resolveCollision(px + 0.16, pz + 0.08, PLAYER_COLLISION_RADIUS, true, true);
    px = next.x;
    pz = next.z;
    const dist = Math.hypot(px - rock0.x, pz - rock0.z);
    assert.ok(dist >= safeR - 1e-4, `step ${step}: player must never clip inside rock-0 (${dist})`);
  }
  assert.ok(px > rock0.x - safeR + 0.25, 'tangential contact must slide around boulder instead of snagging');

  // Soak-rest poses on boulders touch outer rim flush at rockRadius + PLAYER_COLLISION_RADIUS and all poolside rest spots remain unobstructed
  for (const spot of SITTING_SPOTS) {
    if (spot.kind === 'rock' || spot.kind === 'ledge') {
      const pose = computePoolsideRestPose(spot);
      if (spot.kind === 'rock') {
        const d = Math.hypot(pose.x - spot.x, pose.z - spot.z);
        assert.ok(Math.abs(d - (BOULDER_BACK_RADIUS + PLAYER_COLLISION_RADIUS)) < 1e-5);
      }
      const cleared = resolveCollision(pose.x, pose.z, PLAYER_COLLISION_RADIUS, true, true);
      assert.ok(
        Math.hypot(cleared.x - pose.x, cleared.z - pose.z) < 1e-3,
        `poolside rest spot ${spot.id} must remain unobstructed by rim rock colliders`,
      );
    }
  }
});

test('bamboo tube lanterns flank courtyard and stone steps symmetrically without blocking walkways', () => {
  assert.ok(BAMBOO_LANTERN_POSITIONS.length >= 10);
  const leftSide = BAMBOO_LANTERN_POSITIONS.filter((l) => l.x < 0);
  const rightSide = BAMBOO_LANTERN_POSITIONS.filter((l) => l.x > 0);
  assert.equal(leftSide.length, rightSide.length);

  for (const lantern of BAMBOO_LANTERN_POSITIONS) {
    // Keep clear of walkable south steps (|x| <= 2.7) and north stairs (|x| <= 4.4)
    if (lantern.z > 20) {
      assert.ok(Math.abs(lantern.x) >= 3.0, `south courtyard/step lantern at z=${lantern.z} must clear walkway`);
    } else {
      assert.ok(Math.abs(lantern.x) >= 4.7, `north stair lantern at z=${lantern.z} must clear staircase`);
    }
    // Keep clear of existing stone lanterns
    for (const sl of STONE_LANTERN_POSITIONS) {
      assert.ok(Math.hypot(lantern.x - sl.x, lantern.z - sl.z) >= 1.2);
    }
  }

  const bambooColliders = WORLD_CIRCLE_COLLIDERS.filter((c) => c.kind === 'bamboo_lantern');
  assert.equal(bambooColliders.length, BAMBOO_LANTERN_POSITIONS.length);
  bambooColliders.forEach((c) => {
    const pushed = resolveCollision(c.x + 0.04, c.z, PLAYER_COLLISION_RADIUS, true, true);
    const dist = Math.hypot(pushed.x - c.x, pushed.z - c.z);
    assert.ok(dist >= c.radius + PLAYER_COLLISION_RADIUS - 5e-4);
  });
});

test('corridor tea tables, corner props, and rear shoji wall keep cushions unobstructed and block wall clipping', () => {
  assert.equal(CORRIDOR_TEA_TABLE_POSITIONS.length, 4);
  assert.equal(CORRIDOR_CORNER_PROPS.length, 4);

  // Cushions remain completely clear of tea tables and corner props
  const cushions = SITTING_SPOTS.filter((s) => s.kind === 'cushion');
  for (const cushion of cushions) {
    const cleared = resolveCollision(cushion.x, cushion.z, PLAYER_COLLISION_RADIUS, true, true);
    assert.ok(Math.hypot(cleared.x - cushion.x, cleared.z - cushion.z) < 1e-3);
  }

  // Rear shoji screen wall at x = 18.78 pushes player cleanly inside deck (< 18.78 - 0.16 - 0.38 = 18.24)
  const hitWall = resolveCollision(18.72, -10.0, PLAYER_COLLISION_RADIUS, true, true);
  assert.ok(hitWall.x <= 18.25, `corridor rear shoji wall must block player at x <= 18.24, got ${hitWall.x}`);
});

test('courtyard porch and lakeside corridor glass wind chime rows align evenly and attenuate smoothly with distance', () => {
  assert.equal(COURTYARD_CHIME_POSITIONS.length, 5);
  assert.equal(CORRIDOR_CHIME_POSITIONS.length, 5);
  assert.equal(ALL_WIND_CHIME_POSITIONS.length, WIND_CHIME_POSITIONS.length + 10);

  // First two indices remain mountaintop teahouse chimes for backward compatibility
  assert.equal(ALL_WIND_CHIME_POSITIONS[0].row, 'teahouse');
  assert.equal(ALL_WIND_CHIME_POSITIONS[1].row, 'teahouse');
  assert.equal(ALL_WIND_CHIME_POSITIONS[0].x, WIND_CHIME_POSITIONS[0].x);
  assert.equal(ALL_WIND_CHIME_POSITIONS[1].x, WIND_CHIME_POSITIONS[1].x);

  // Courtyard chimes sit evenly along z = 21.48 with 1.1m spacing
  for (let i = 0; i < COURTYARD_CHIME_POSITIONS.length; i++) {
    const c = COURTYARD_CHIME_POSITIONS[i];
    assert.equal(c.z, 21.48);
    assert.equal(c.row, 'courtyard');
    if (i > 0) {
      assert.ok(Math.abs(c.x - COURTYARD_CHIME_POSITIONS[i - 1].x - 1.1) < 1e-6);
    }
  }

  // Lakeside corridor chimes sit evenly along outer eaves x = 14.62 with 4.3m spacing
  for (let i = 0; i < CORRIDOR_CHIME_POSITIONS.length; i++) {
    const c = CORRIDOR_CHIME_POSITIONS[i];
    assert.equal(c.x, 14.62);
    assert.equal(c.row, 'corridor');
    if (i > 0) {
      assert.ok(Math.abs(c.z - CORRIDOR_CHIME_POSITIONS[i - 1].z - 4.3) < 1e-6);
    }
  }

  // Spatial breeze attenuation tapers smoothly inside 24m and drops to 0 beyond maxDistance
  const anchor = COURTYARD_CHIME_POSITIONS[2];
  assert.equal(computeChimeBreezeAttenuation({ x: anchor.x, z: anchor.z }, anchor, 24), 1);
  const mid = computeChimeBreezeAttenuation({ x: anchor.x, z: anchor.z + 12 }, anchor, 24);
  assert.ok(mid > 0.45 && mid < 0.65);
  assert.equal(computeChimeBreezeAttenuation({ x: anchor.x, z: anchor.z + 24 }, anchor, 24), 0);
  assert.equal(computeChimeBreezeAttenuation({ x: anchor.x, z: anchor.z + 30 }, anchor, 24), 0);
});

test('onsen egg basket sits inside outdoor pool with collider, 2 rubber ducks float in pool, and stamp unlocking is pure & idempotent', () => {
  // Egg basket position, collider, and open-water rock clearance
  assert.equal(isPointInWater(ONSEN_EGG_BASKET_POS.x, ONSEN_EGG_BASKET_POS.z), true);
  const basketCol = WORLD_CIRCLE_COLLIDERS.find((c) => c.id === 'onsen-egg-basket');
  assert.ok(basketCol !== undefined);
  assert.equal(basketCol.x, ONSEN_EGG_BASKET_POS.x);
  assert.equal(basketCol.z, ONSEN_EGG_BASKET_POS.z);
  for (const col of WORLD_CIRCLE_COLLIDERS) {
    if (col.kind === 'rim_rock' || col.kind === 'pool_boulder') {
      const gap = Math.hypot(col.x - ONSEN_EGG_BASKET_POS.x, col.z - ONSEN_EGG_BASKET_POS.z) - col.radius - basketCol.radius;
      assert.ok(gap >= 0.8, `egg basket must clear ${col.id} by >= 0.8m, got ${gap.toFixed(2)}m`);
    }
  }
  const pushed = resolveCollision(
    ONSEN_EGG_BASKET_POS.x + 0.05,
    ONSEN_EGG_BASKET_POS.z,
    PLAYER_COLLISION_RADIUS,
    true,
    true,
  );
  assert.ok(
    Math.hypot(pushed.x - ONSEN_EGG_BASKET_POS.x, pushed.z - ONSEN_EGG_BASKET_POS.z) >=
      basketCol.radius + PLAYER_COLLISION_RADIUS - 5e-4,
  );

  // Floating rubber ducks
  const props = createInitialFloatingProps();
  const ducks = props.filter((p) => p.kind === 'duck');
  assert.equal(ducks.length, 2);
  for (const duck of ducks) {
    assert.equal(isPointInWater(duck.x, duck.z), true);
  }
  const duck0 = ducks[0];
  const initialDuckX = duck0.x;
  const pushedIds = updateFloatingProps(
    props,
    [{ x: duck0.x - 0.3, z: duck0.z, isWading: true, isSelf: true }],
    0.05,
  );
  assert.ok(duck0.x > initialDuckX);
  assert.ok(pushedIds.includes(duck0.id));

  // Stamp book unlocking helper
  const base: string[] = ['first_soak'];
  const added = unlockOnsenStamp(base, 'onsen_egg');
  assert.equal(added.newlyUnlocked, true);
  assert.deepEqual(added.list, ['first_soak', 'onsen_egg']);
  assert.deepEqual(base, ['first_soak']); // original untouched

  const dup = unlockOnsenStamp(added.list, 'onsen_egg');
  assert.equal(dup.newlyUnlocked, false);
  assert.deepEqual(dup.list, ['first_soak', 'onsen_egg']);
});

test('5 swimming koi remain inside open outdoor pool water clear of boulders, waterfall spatial sound attenuates cleanly, and all 6 scenic waypoints resolve snag-free', () => {
  // Waterfall collider & splash basin inside pool
  const wfCol = WORLD_CIRCLE_COLLIDERS.find((c) => c.id === 'waterfall-cliff');
  assert.ok(wfCol !== undefined);
  assert.equal(wfCol.x, ONSEN_WATERFALL_POS.x);
  assert.equal(wfCol.z, ONSEN_WATERFALL_POS.z);
  assert.equal(isPointInWater(ONSEN_WATERFALL_SPLASH_POS.x, ONSEN_WATERFALL_SPLASH_POS.z), true);

  // Koi orbits: strictly inside water & clear of pool boulders
  assert.equal(KOI_SPECS.length, 5);
  const boulders = SITTING_SPOTS.filter((s) => s.kind === 'rock');
  for (const spec of KOI_SPECS) {
    let minTail = Infinity;
    let maxTail = -Infinity;
    for (let t = 0; t <= 25; t += 0.5) {
      const pose = computeKoiPose(spec, t);
      assert.equal(isPointInWater(pose.x, pose.z), true, `${spec.id} at t=${t} left water`);
      assert.ok(pose.y < -0.1 && pose.y > -0.45);
      for (const b of boulders) {
        const d = Math.hypot(pose.x - b.x, pose.z - b.z);
        assert.ok(d >= 1.25, `${spec.id} at t=${t} clipped boulder ${b.id} (${d.toFixed(2)}m)`);
      }
      minTail = Math.min(minTail, pose.tailSwing);
      maxTail = Math.max(maxTail, pose.tailSwing);
    }
    assert.ok(minTail < -0.15 && maxTail > 0.15);
  }

  // Waterfall spatial attenuation
  assert.equal(computeWaterfallAttenuation(ONSEN_WATERFALL_SPLASH_POS), 1);
  const near = computeWaterfallAttenuation({
    x: ONSEN_WATERFALL_SPLASH_POS.x + 5,
    z: ONSEN_WATERFALL_SPLASH_POS.z,
  });
  const far = computeWaterfallAttenuation({
    x: ONSEN_WATERFALL_SPLASH_POS.x + 12,
    z: ONSEN_WATERFALL_SPLASH_POS.z,
  });
  assert.ok(near > far && far > 0);
  assert.equal(
    computeWaterfallAttenuation({
      x: ONSEN_WATERFALL_SPLASH_POS.x + 20,
      z: ONSEN_WATERFALL_SPLASH_POS.z,
    }),
    0,
  );

  // All 6 scenic waypoints resolve cleanly with matching zone labels
  assert.equal(SCENIC_WAYPOINTS.length, 6);
  for (const wp of SCENIC_WAYPOINTS) {
    const resolved = resolveCollision(wp.x, wp.z, PLAYER_COLLISION_RADIUS, true, true);
    assert.ok(
      Math.hypot(resolved.x - wp.x, resolved.z - wp.z) < 1e-3,
      `waypoint ${wp.id} collided: expected (${wp.x},${wp.z}), got (${resolved.x},${resolved.z})`,
    );
    assert.equal(detectZoneLabel(wp.x, wp.z), wp.zoneLabel);
  }
});


