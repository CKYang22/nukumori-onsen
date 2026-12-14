import * as THREE from 'three';
import {
  ALL_WIND_CHIME_POSITIONS,
  BAMBOO_LANTERN_POSITIONS,
  BELL_TOWER_POS,
  CORRIDOR_CHIME_POSITIONS,
  CORRIDOR_CORNER_PROPS,
  CORRIDOR_POST_POSITIONS,
  CORRIDOR_TEA_TABLE_POSITIONS,
  COURTYARD_CHIME_POSITIONS,
  DJ_BOOTH_POS,
  GROVE_TREE_SPECS,
  INDOOR_LEDGE_THICKNESS,
  KOI_SPECS,
  LANTERN_STACK_POS,
  OMIKUJI_POS,
  ONSEN_EGG_BASKET_POS,
  ONSEN_WATERFALL_POS,
  ONSEN_WATERFALL_SPLASH_POS,
  OUTDOOR_LEDGE_THICKNESS,
  OUTDOOR_RIM_ROCKS,
  POOL_FLOOR_Y,
  RECEPTION_POST_POSITIONS,
  SHISHI_ODOSHI_POS,
  SHOJI_PORTAL_Z,
  SIGNBOARD_POS,
  SITTING_SPOTS,
  STONE_LANTERN_POSITIONS,
  TEMPLE_HEARTH_POS,
  TEMPLE_OVERLOOK_POS,
  TOWEL_RACK_POS,
  WIND_CHIME_POSITIONS,
  computeKoiPose,
  computePoolSurfaceNormal,
  groundHeightAt,
  isPointInWater,
  type FloatingProp,
  type FurinGlassTint,
  type WindChimeSpec,
} from '../world/onsenWorld.ts';
import type { Season, WaterLantern } from '../shared/protocol.ts';
import {
  createBambooLanternTexture,
  createCandleGlowTexture,
  createCorridorNorenTexture,
  createDarkTimberTexture,
  createDjScreenResources,
  createDjSignTexture,
  createFlagstoneTexture,
  createForestFloorTexture,
  createHinokiWoodTexture,
  createNorenTexture,
  createSignboardResources,
  createSoftParticleTexture,
  createTanzakuTexture,
  createTatamiTexture,
  createVinylRecordTexture,
  createVolcanicRockTexture,
  createWashiTexture,
  createWovenBambooTexture,
  updateDjScreenCanvas,
  updateSignboardCanvas,
} from './textures.ts';
import { attachInkOutline, getStorybookToonGradient } from './toonMaterials.ts';

export interface InteractiveTargets {
  shojiLeft: THREE.Group;
  shojiRight: THREE.Group;
  shojiHitboxes: THREE.Object3D[];
  templeShojiLeft: THREE.Group;
  templeShojiRight: THREE.Group;
  templeShojiHitboxes: THREE.Object3D[];
  windChimeHitboxes: THREE.Object3D[];
  overlookHitbox: THREE.Object3D;
  omikujiHitbox: THREE.Object3D;
  omikujiCup: THREE.Group;
  bellHitbox: THREE.Object3D;
  bellMesh: THREE.Group;
  bellStriker: THREE.Group;
  djBoothHitbox: THREE.Object3D;
  lanternStackHitbox: THREE.Object3D;
  eggBasketHitbox: THREE.Object3D;
  lanternHitboxes: THREE.Object3D[];
  walkableMeshes: THREE.Object3D[];
  sittingHitboxes: THREE.Object3D[];
  cameraOcclusionMeshes: THREE.Object3D[];
}

export interface HeldPropState {
  kind: 'tub' | 'sake' | 'yuzu';
  untilSec: number;
}

export interface TempleArchitectureHandle {
  targets: InteractiveTargets;
  updateSignboard: (count: number, maxPlayers: number, names: string[]) => void;
  updateDynamicWorld: (
    dt: number,
    elapsed: number,
    shojiOpen: boolean,
    templeShojiOpen: boolean,
    lanternFactor: number,
    season: Season,
    floatingProps: FloatingProp[],
    heldProps?: ReadonlyMap<string, HeldPropState>,
    nowSec?: number,
    djPlaying?: boolean,
    djEdmParty?: boolean,
    djScreenTitle?: string,
    duskFactor?: number,
  ) => { shishiOdoshiStruck: boolean; breezeChimeIndices: number[] };
  syncWaterLanterns: (lanterns: WaterLantern[], elapsed: number, djEdmParty?: boolean) => void;
  triggerBellSwing: () => void;
  triggerOmikujiShake: () => void;
  triggerWindChime: (index: number) => void;
  triggerDuckHop: (propId: string) => void;
}

export function buildTempleArchitecture(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): TempleArchitectureHandle {
  const hinokiTex = createHinokiWoodTexture(maxAnisotropy, 3, 3);
  const darkWoodTex = createDarkTimberTexture(maxAnisotropy, 2, 2);
  const flagstone = createFlagstoneTexture(maxAnisotropy, 6, 8);
  const forestFloor = createForestFloorTexture(maxAnisotropy, 24, 26);
  const volcanic = createVolcanicRockTexture(maxAnisotropy);
  const washiTex = createWashiTexture(maxAnisotropy);
  const bambooLanternTex = createBambooLanternTexture(maxAnisotropy);
  const candleGlowTex = createCandleGlowTexture();
  const tatamiTex = createTatamiTexture(maxAnisotropy, 5, 4);
  const norenTex = createNorenTexture(maxAnisotropy);
  const signboard = createSignboardResources(maxAnisotropy);

  const toonGrad = getStorybookToonGradient();

  // Watercolor Storybook Cel-Shaded Materials
  const matHinoki = new THREE.MeshToonMaterial({
    color: 0xf4dec2,
    map: hinokiTex,
    emissive: new THREE.Color(0xe07a38),
    emissiveIntensity: 0.0,
    gradientMap: toonGrad,
  });

  const matSubmergedHinoki = new THREE.MeshToonMaterial({
    color: 0x626b64,
    map: hinokiTex,
    emissive: new THREE.Color(0xa66232),
    emissiveIntensity: 0.0,
    gradientMap: toonGrad,
  });

  const matDarkTimber = new THREE.MeshToonMaterial({
    color: 0xd9c2ae,
    map: darkWoodTex,
    gradientMap: toonGrad,
  });

  const matFlagstone = new THREE.MeshToonMaterial({
    color: 0xdbe2de,
    map: flagstone.map,
    emissive: new THREE.Color(0xc46b3e),
    emissiveIntensity: 0.0,
    gradientMap: toonGrad,
  });

  const matVolcanic = new THREE.MeshPhongMaterial({
    color: 0xe6ddd4,
    map: volcanic.map,
    bumpMap: volcanic.bumpMap,
    bumpScale: 0.036,
    specular: 0x7e858a,
    shininess: 26,
    emissive: 0x1c1916,
    emissiveIntensity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const matRoofTile = new THREE.MeshToonMaterial({
    color: 0x424c5c,
    gradientMap: toonGrad,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const matSnowRoof = new THREE.MeshToonMaterial({
    color: 0xeef4fa,
    gradientMap: toonGrad,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const matWashiLantern = new THREE.MeshToonMaterial({
    color: 0xfff0d4,
    map: washiTex,
    emissive: new THREE.Color(0xff9f38),
    emissiveIntensity: 0.32,
    gradientMap: toonGrad,
  });

  const matShojiPaper = new THREE.MeshToonMaterial({
    color: 0xfbf2de,
    map: washiTex,
    emissive: new THREE.Color(0xffb554),
    emissiveIntensity: 0.24,
    gradientMap: toonGrad,
    transparent: true,
    opacity: 0.94,
  });

  const matNoren = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: norenTex,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });

  const matBronze = new THREE.MeshToonMaterial({
    color: 0x566050,
    gradientMap: toonGrad,
  });

  const matGoldTrim = new THREE.MeshToonMaterial({
    color: 0xd8b468,
    gradientMap: toonGrad,
  });

  const matCushion = new THREE.MeshToonMaterial({
    color: 0xb63c35,
    gradientMap: toonGrad,
  });

  const matBamboo = new THREE.MeshToonMaterial({
    color: 0x5d8d4c,
    gradientMap: toonGrad,
  });

  const matBambooLanternShell = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: bambooLanternTex.map,
    emissive: new THREE.Color(0xffb44c),
    emissiveMap: bambooLanternTex.emissiveMap,
    emissiveIntensity: 0.14,
    gradientMap: toonGrad,
  });

  const matBambooNode = new THREE.MeshToonMaterial({
    color: 0x5b6134,
    gradientMap: toonGrad,
  });

  const matBambooFlame = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
  });

  const matBambooLeaf = new THREE.MeshToonMaterial({
    color: 0x4d7e42,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });

  const matTreeCanopy = new THREE.MeshToonMaterial({
    color: 0xf4b6c6,
    gradientMap: toonGrad,
  });

  const matYuzu = new THREE.MeshToonMaterial({
    color: 0xf2b632,
    gradientMap: toonGrad,
  });

  const walkableMeshes: THREE.Object3D[] = [];
  const cameraOcclusionMeshes: THREE.Object3D[] = [];
  const lanternLights: THREE.PointLight[] = [];
  const lanternHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffc068,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const lanternHaloGeom = new THREE.SphereGeometry(0.46, 12, 10);
  const snowOverlayMeshes: THREE.Mesh[] = [];
  const winterPropsGroup = new THREE.Group();
  winterPropsGroup.visible = false;
  scene.add(winterPropsGroup);
  const warmLanternSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number; baseScale: number }> = [];

  // Shared Edo-furin Glass Wind Chime Registry & Materials (mounted on teahouse, courtyard porch & lakeside corridor)
  const tanzakuTex = createTanzakuTexture(maxAnisotropy);
  const matTanzakuWashi = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: tanzakuTex,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });
  const furinGlassMats: Record<FurinGlassTint, THREE.MeshPhongMaterial> = {
    aqua: new THREE.MeshPhongMaterial({
      color: 0x9de0da,
      emissive: 0x265450,
      emissiveIntensity: 0.25,
      specular: 0xffffff,
      shininess: 96,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
    sakura: new THREE.MeshPhongMaterial({
      color: 0xf7c2d0,
      emissive: 0x5c2b3a,
      emissiveIntensity: 0.24,
      specular: 0xffffff,
      shininess: 96,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
    sky: new THREE.MeshPhongMaterial({
      color: 0xbddaf4,
      emissive: 0x294462,
      emissiveIntensity: 0.25,
      specular: 0xffffff,
      shininess: 96,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
    amber: new THREE.MeshPhongMaterial({
      color: 0xf5de9d,
      emissive: 0x5d461d,
      emissiveIntensity: 0.26,
      specular: 0xffffff,
      shininess: 96,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    }),
    wisteria: new THREE.MeshPhongMaterial({
      color: 0xd5c5ee,
      emissive: 0x423162,
      emissiveIntensity: 0.25,
      specular: 0xffffff,
      shininess: 96,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  };
  const windChimes: Array<{
    pivot: THREE.Group;
    tanzaku: THREE.Group;
    energy: number;
    phase: number;
    row: WindChimeSpec['row'];
  }> = new Array(ALL_WIND_CHIME_POSITIONS.length);
  const windChimeHitboxes: THREE.Object3D[] = [];
  const furinDomeGeom = new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68);
  const furinLipGeom = new THREE.TorusGeometry(0.105, 0.006, 4, 14);
  furinLipGeom.rotateX(Math.PI / 2);

  function addGlassWindChime(
    spec: WindChimeSpec,
    globalIdx: number,
    parent: THREE.Object3D,
    lx: number,
    ly: number,
    lz: number,
    scale = 1.0,
  ): void {
    const chimePivot = new THREE.Group();
    chimePivot.position.set(lx, ly, lz);
    chimePivot.scale.setScalar(scale);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 6), matDarkTimber);
    cord.position.y = -0.11;

    const bellDome = new THREE.Mesh(furinDomeGeom, furinGlassMats[spec.tint]);
    bellDome.position.y = -0.25;
    attachInkOutline(bellDome, 0.006, 0x32464a);

    const lip = new THREE.Mesh(furinLipGeom, matGoldTrim);
    lip.position.y = -0.312;

    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), matGoldTrim);
    clapper.position.y = -0.34;

    const tanzakuPivot = new THREE.Group();
    tanzakuPivot.position.set(0, -0.355, 0);
    const lowerCord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6), matDarkTimber);
    lowerCord.position.y = -0.06;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.31, 0.008), matTanzakuWashi);
    strip.position.y = -0.27;
    attachInkOutline(strip, 0.005, 0x523934);
    tanzakuPivot.add(lowerCord, strip);

    const chimeHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.25, 0.75),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    chimeHitbox.position.y = -0.45;
    chimeHitbox.userData = { interactType: 'wind_chime', chimeIndex: globalIdx };

    chimePivot.add(cord, bellDome, lip, clapper, tanzakuPivot, chimeHitbox);
    parent.add(chimePivot);
    windChimeHitboxes.push(chimeHitbox);
    windChimes[globalIdx] = {
      pivot: chimePivot,
      tanzaku: tanzakuPivot,
      energy: 0,
      phase: globalIdx * 1.18,
      row: spec.row,
    };
  }

  function addSnowRoofCap(
    geom: THREE.BufferGeometry,
    pos: THREE.Vector3,
    rotY = 0,
    scale: number | [number, number, number] = 1,
  ): void {
    const snow = new THREE.Mesh(geom, matSnowRoof);
    snow.position.copy(pos);
    snow.position.y += 0.065;
    snow.rotation.y = rotY;
    const [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, 1.0, scale];
    snow.scale.set(sx * 1.018, sy * 1.015, sz * 1.018);
    snow.visible = false;
    scene.add(snow);
    snowOverlayMeshes.push(snow);
  }

  // =========================================================================
  // 1. SCULPTED TERRAIN BASIN & DISTANT MOUNTAIN VALLEY (Zero Void Horizon)
  // =========================================================================
  const terrainGeom = new THREE.PlaneGeometry(160, 180, 110, 120);
  terrainGeom.rotateX(-Math.PI / 2);
  const posAttr = terrainGeom.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);

    let y = groundHeightAt(x, z);
    // Keep terrain recessed beneath raised wooden decks, courtyard flagstones, indoor pool floor & teahouse plinth so surfaces never Z-fight
    if (z >= 1.5 && z <= 36.2 && Math.abs(x) <= 8.5 && !isPointInWater(x, z)) {
      y = Math.min(y, 0.22);
    }
    if (x >= 13.8 && x <= 20.6 && z >= -25.6 && z <= 7.6 && !isPointInWater(x, z)) {
      y = Math.min(y, 0.14);
    }
    if (x >= 11.8 && x <= 15.2 && z >= -2.0 && z <= 3.2 && !isPointInWater(x, z)) {
      y = Math.min(y, 0.14);
    }
    if (z >= 1.4 && z <= 10.8 && Math.abs(x) <= 6.2) {
      y = Math.min(y, POOL_FLOOR_Y - 0.18);
    }
    if (Math.abs(x) <= 19.0 && z >= -48.0 && z <= -27.5) {
      y = Math.min(y, 3.04);
    }

    // Beyond sanctuary bounds, raise surrounding mountain hillsides organically
    const outX = Math.max(0, Math.abs(x) - 24);
    const outZNorth = Math.max(0, -z - 46.5);
    const outZSouth = Math.max(0, z - 44);
    const hill =
      Math.pow(outX * 0.075, 1.55) * 3.8 +
      Math.pow(outZNorth * 0.085, 1.45) * 4.5 +
      Math.pow(outZSouth * 0.06, 1.3) * 1.4 +
      Math.sin(x * 0.14) * Math.cos(z * 0.12) * (outX > 0 || outZNorth > 0 ? 1.4 : 0.0);

    y += hill;
    posAttr.setY(i, y);

    if (isPointInWater(x, z)) {
      colors[i * 3] = 0.28;
      colors[i * 3 + 1] = 0.34;
      colors[i * 3 + 2] = 0.35;
    } else if (z <= -27.0 && Math.abs(x) <= 22.0) {
      colors[i * 3] = 0.62;
      colors[i * 3 + 1] = 0.65;
      colors[i * 3 + 2] = 0.63;
    } else {
      const moss = 0.68 + 0.14 * Math.sin(x * 0.28 + z * 0.22);
      colors[i * 3] = moss * 0.85;
      colors[i * 3 + 1] = moss * 0.98;
      colors[i * 3 + 2] = moss * 0.78;
    }
  }
  terrainGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeom.computeVertexNormals();

  const terrainMat = new THREE.MeshToonMaterial({
    vertexColors: true,
    map: forestFloor.map,
    gradientMap: toonGrad,
  });
  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  scene.add(terrainMesh);
  walkableMeshes.push(terrainMesh);
  cameraOcclusionMeshes.push(terrainMesh);

  // Dedicated realistic-scale Flagstone Courtyard & Temple Terrace Paving
  const courtyardPav = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.08, 14.8), matFlagstone);
  courtyardPav.position.set(0, 0.28, 28.8);
  courtyardPav.receiveShadow = !isSoftwareGl;
  scene.add(courtyardPav);
  walkableMeshes.push(courtyardPav);
  cameraOcclusionMeshes.push(courtyardPav);

  const terracePav = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.1, 20.0), matFlagstone);
  terracePav.position.set(0, 3.16, -37.5);
  terracePav.receiveShadow = !isSoftwareGl;
  scene.add(terracePav);
  walkableMeshes.push(terracePav);
  cameraOcclusionMeshes.push(terracePav);

  // Distant Mountain Ridge Ring (blends softly into horizon fog)
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x262e38,
    roughness: 0.96,
    metalness: 0.02,
  });
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const dist = 78 + (i % 3) * 14;
    const h = 24 + (i % 4) * 9;
    const r = 22 + (i % 3) * 8;
    const cone = new THREE.ConeGeometry(r, h, 7);
    const m = new THREE.Mesh(cone, ridgeMat);
    m.position.set(Math.cos(angle) * dist, h * 0.42 - 2, Math.sin(angle) * dist - 6);
    m.rotation.y = i * 0.8;
    scene.add(m);
  }

  // =========================================================================
  // 2. ZONE 1: SOUTH BAMBOO GROVE, STONE STEPS, STONE LANTERNS & SHISHI-ODOSHI
  // =========================================================================
  // South courtyard flagstone walkway & steps
  for (let s = 0; s < 10; s++) {
    const stepW = 5.4;
    const stepD = 1.45;
    const z = 36.2 + s * 1.38;
    const y = groundHeightAt(0, z) - 0.08;
    const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.24, stepD), matFlagstone);
    stepMesh.position.set(0, y, z);
    stepMesh.receiveShadow = !isSoftwareGl;
    scene.add(stepMesh);
    walkableMeshes.push(stepMesh);
  }

  // Swaying Bamboo Grove (InstancedMesh culms + leaves)
  const bambooPositions: Array<{ x: number; z: number; h: number; leanX: number; leanZ: number }> = [];
  for (let i = 0; i < 150; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    let bx = side * (4.8 + (i * 1.37) % 24);
    let bz = 22 + ((i * 3.7) % 28);
    if (i > 95) {
      // Also frame west & east sanctuary outer borders
      bx = side * (20.5 + (i % 7) * 2.2);
      bz = -30 + ((i * 5.3) % 52);
    }
    if (isPointInWater(bx, bz)) continue;
    if (BAMBOO_LANTERN_POSITIONS.some((l) => Math.hypot(bx - l.x, bz - l.z) < 0.72)) continue;
    bambooPositions.push({
      x: bx,
      z: bz,
      h: 7.5 + (i % 5) * 1.6,
      leanX: Math.sin(i * 1.7) * 0.06,
      leanZ: Math.cos(i * 2.1) * 0.06,
    });
  }

  const culmGeom = new THREE.CylinderGeometry(0.06, 0.085, 1, 7);
  culmGeom.translate(0, 0.5, 0);
  const bambooInst = new THREE.InstancedMesh(culmGeom, matBamboo, bambooPositions.length);
  bambooInst.castShadow = !isSoftwareGl;

  // Slender layered bamboo frond silhouettes (3 tapered leaf clusters per stalk)
  const leafGeom = new THREE.ConeGeometry(0.18, 1.05, 4);
  leafGeom.rotateZ(Math.PI * 0.36);
  const bambooLeafInst = new THREE.InstancedMesh(leafGeom, matBambooLeaf, bambooPositions.length * 3);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  bambooPositions.forEach((b, idx) => {
    const gy = groundHeightAt(b.x, b.z);
    dummy.position.set(b.x, gy - 0.05, b.z);
    dummy.rotation.set(b.leanX, (idx * 0.9) % Math.PI, b.leanZ);
    dummy.scale.set(1, b.h, 1);
    dummy.updateMatrix();
    bambooInst.setMatrixAt(idx, dummy.matrix);
    cTmp.setHSL(0.28 + (idx % 4) * 0.015, 0.36, 0.34 + (idx % 3) * 0.04);
    bambooInst.setColorAt(idx, cTmp);

    for (let f = 0; f < 3; f++) {
      const hFrac = 0.66 + f * 0.14;
      const yaw = idx * 1.4 + f * 2.09;
      dummy.position.set(
        b.x + Math.cos(yaw) * 0.42 + b.leanZ * 0.9,
        gy + b.h * hFrac,
        b.z + Math.sin(yaw) * 0.42 + b.leanX * 0.9,
      );
      dummy.rotation.set(0.32 + f * 0.12, yaw, 0.18);
      dummy.scale.set(1.0 + (idx % 3) * 0.18, 1.0, 1.0);
      dummy.updateMatrix();
      bambooLeafInst.setMatrixAt(idx * 3 + f, dummy.matrix);
    }
  });
  bambooInst.computeBoundingSphere();
  bambooLeafInst.computeBoundingSphere();
  scene.add(bambooInst);
  scene.add(bambooLeafInst);

  // Stone Lanterns (Toro - 6-part composite Group)
  function createStoneLantern(x: number, z: number, addLight = false): void {
    const gy = groundHeightAt(x, z);
    const group = new THREE.Group();
    group.position.set(x, gy, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.22, 6), matVolcanic);
    base.position.y = 0.11;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.85, 6), matVolcanic);
    shaft.position.y = 0.64;
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.14, 6), matVolcanic);
    platform.position.y = 1.12;
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), matWashiLantern);
    firebox.position.y = 1.35;
    const halo = new THREE.Mesh(lanternHaloGeom, lanternHaloMat);
    halo.position.y = 1.35;
    halo.scale.setScalar(0.85);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.28, 6), matVolcanic);
    roof.position.y = 1.65;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), matVolcanic);
    finial.position.y = 1.84;

    attachInkOutline(base, 0.015, 0x2d2624);
    attachInkOutline(shaft, 0.014, 0x2d2624);
    attachInkOutline(roof, 0.016, 0x2d2624);

    group.add(base, shaft, platform, firebox, halo, roof, finial);
    scene.add(group);

    // Winter stone-lantern snow cap
    const lanternSnowCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.49, 0.22, 6),
      new THREE.MeshToonMaterial({ color: 0xf4f8fc, gradientMap: toonGrad }),
    );
    lanternSnowCap.position.set(x, gy + 1.71, z);
    winterPropsGroup.add(lanternSnowCap);

    if (addLight && lanternLights.length < 6) {
      const pl = new THREE.PointLight(0xffa94d, 0, 12, 1.8);
      pl.position.set(x, gy + 1.35, z);
      scene.add(pl);
      lanternLights.push(pl);
    }
  }

  STONE_LANTERN_POSITIONS.forEach((l) => {
    createStoneLantern(l.x, l.z, l.addLight);
  });

  // Winter Snow Bunny (雪うさぎ) nestled beside reception steps
  const matSnowOpaque = new THREE.MeshToonMaterial({ color: 0xf4f8fc, gradientMap: toonGrad });
  const matBerryEye = new THREE.MeshToonMaterial({ color: 0xc93030, gradientMap: toonGrad });
  const bunnyGroup = new THREE.Group();
  const bunnyY = groundHeightAt(-3.15, 22.15);
  bunnyGroup.position.set(-3.15, bunnyY + 0.04, 22.15);
  bunnyGroup.rotation.y = 0.48;

  const bPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), matSnowOpaque);
  bPlinth.position.y = 0.04;
  const bBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), matSnowOpaque);
  bBody.scale.set(1.06, 0.86, 1.15);
  bBody.position.set(0, 0.22, 0);
  attachInkOutline(bBody, 0.012, 0x7b899c);

  const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), matSnowOpaque);
  bHead.scale.set(1.04, 0.94, 1.02);
  bHead.position.set(0, 0.42, 0.07);
  attachInkOutline(bHead, 0.01, 0x7b899c);

  const bTail = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), matSnowOpaque);
  bTail.position.set(0, 0.19, -0.23);

  [-0.072, 0.072].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 5), matBambooLeaf);
    ear.scale.set(0.65, 1.0, 0.35);
    ear.position.set(ex, 0.59, -0.01);
    ear.rotation.set(-0.42, 0, ex < 0 ? 0.2 : -0.2);
    bunnyGroup.add(ear);
  });

  [-0.058, 0.058].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), matBerryEye);
    eye.position.set(ex, 0.44, 0.215);
    bunnyGroup.add(eye);
  });

  bunnyGroup.add(bPlinth, bBody, bHead, bTail);
  winterPropsGroup.add(bunnyGroup);

  // Japanese Bamboo Tube Lanterns (竹灯籠) flanking courtyard stone steps & north stairs
  const bambooLanternEntries: Array<{
    flame: THREE.Mesh;
    halo: THREE.Sprite;
    haloMat: THREE.SpriteMaterial;
    phase: number;
    baseY: number;
  }> = [];
  const bambooTubeGeom = new THREE.CylinderGeometry(0.086, 0.096, 1, 12);
  bambooTubeGeom.translate(0, 0.5, 0);
  const bambooNodeRingGeom = new THREE.TorusGeometry(0.093, 0.011, 5, 12);
  bambooNodeRingGeom.rotateX(Math.PI / 2);
  const bambooCapDiffuserGeom = new THREE.CylinderGeometry(0.064, 0.064, 0.12, 10);
  const bambooFlameGeom = new THREE.SphereGeometry(0.021, 7, 6);
  const matBambooCrown = new THREE.MeshToonMaterial({
    color: 0x5b6134,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });

  const addBambooTube = (
    parent: THREE.Group,
    ox: number,
    oz: number,
    height: number,
    radiusScale: number,
    inwardSign: number,
    phase: number,
  ) => {
    const tubeGroup = new THREE.Group();
    tubeGroup.position.set(ox, 0.075, oz);
    tubeGroup.rotation.z = inwardSign * 0.025;
    tubeGroup.rotation.y = phase * 0.9;

    const body = new THREE.Mesh(bambooTubeGeom, matBambooLanternShell);
    body.scale.set(radiusScale, height, radiusScale);
    attachInkOutline(body, 0.012, 0x28251c);
    tubeGroup.add(body);

    [0.34, 0.72].forEach((frac) => {
      const node = new THREE.Mesh(bambooNodeRingGeom, matBambooNode);
      node.position.y = height * frac;
      node.scale.setScalar(radiusScale);
      tubeGroup.add(node);
    });

    // Open slanted bamboo mouth revealing warm candle core nestled inside
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.087 * radiusScale, 0.087 * radiusScale, 0.11, 12, 1, true),
      matBambooCrown,
    );
    crown.position.y = height + 0.025;
    crown.rotation.z = -inwardSign * 0.26;
    tubeGroup.add(crown);

    const diffuser = new THREE.Mesh(bambooCapDiffuserGeom, matWashiLantern);
    diffuser.scale.setScalar(radiusScale * 0.92);
    diffuser.position.y = height - 0.035;
    tubeGroup.add(diffuser);

    const flame = new THREE.Mesh(bambooFlameGeom, matBambooFlame);
    flame.position.y = height + 0.024;
    tubeGroup.add(flame);

    const haloMat = new THREE.SpriteMaterial({
      map: candleGlowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = height + 0.02;
    halo.scale.setScalar(0.68 * radiusScale);
    tubeGroup.add(halo);

    parent.add(tubeGroup);
    bambooLanternEntries.push({
      flame,
      halo,
      haloMat,
      phase,
      baseY: height + 0.024,
    });
  };

  BAMBOO_LANTERN_POSITIONS.forEach((l, idx) => {
    const gy = groundHeightAt(l.x, l.z);
    const group = new THREE.Group();
    group.position.set(l.x, gy, l.z);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(l.twin ? 0.185 : 0.145, l.twin ? 0.215 : 0.175, 0.08, 8),
      matVolcanic,
    );
    base.position.y = 0.04;
    attachInkOutline(base, 0.013, 0x2d2624);
    group.add(base);

    const mainHeight = 0.72 * (l.heightScale ?? 1.0);
    const inwardSign = l.x < 0 ? -1 : 1;
    addBambooTube(group, l.twin ? -inwardSign * 0.045 : 0, 0, mainHeight, 1.0, inwardSign, idx * 1.37);
    if (l.twin) {
      addBambooTube(
        group,
        inwardSign * 0.085,
        0.06,
        mainHeight * 0.62,
        0.84,
        inwardSign,
        idx * 1.37 + 2.15,
      );
    }

    scene.add(group);
  });

  // Two subtle warm flickering point lights bathing the courtyard steps & north staircase at night
  const southStepLanternLight = new THREE.PointLight(0xffb156, 0, 18, 1.6);
  southStepLanternLight.position.set(0, 1.2, 38.8);
  scene.add(southStepLanternLight);

  const northStepLanternLight = new THREE.PointLight(0xffb156, 0, 14, 1.6);
  northStepLanternLight.position.set(0, 2.7, -25.6);
  scene.add(northStepLanternLight);

  // Shishi-odoshi (Bamboo Deer Scarer at SHISHI_ODOSHI_POS)
  const shishiGroup = new THREE.Group();
  shishiGroup.position.set(SHISHI_ODOSHI_POS.x, groundHeightAt(SHISHI_ODOSHI_POS.x, SHISHI_ODOSHI_POS.z), SHISHI_ODOSHI_POS.z);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 0.26, 10), matVolcanic);
  basin.position.set(0, 0.13, 0);
  const strikeStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), matVolcanic);
  strikeStone.position.set(0.35, 0.14, 0.1);
  const spoutPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 8), matBamboo);
  spoutPost.position.set(-0.36, 0.55, -0.2);
  const spoutPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.52, 8), matBamboo);
  spoutPipe.rotation.z = Math.PI / 2.6;
  spoutPipe.position.set(-0.22, 0.96, -0.1);
  const waterStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.018, 0.45, 6),
    new THREE.MeshBasicMaterial({ color: 0xd9f0f4, transparent: true, opacity: 0.6 }),
  );
  waterStream.position.set(-0.02, 0.68, 0.0);

  const standL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.65, 6), matDarkTimber);
  standL.position.set(0.05, 0.32, -0.16);
  const standR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.65, 6), matDarkTimber);
  standR.position.set(0.05, 0.32, 0.16);

  const shishiArm = new THREE.Group();
  shishiArm.position.set(0.05, 0.52, 0);
  const armBamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.95, 8), matBamboo);
  armBamboo.rotation.z = Math.PI / 2;
  shishiArm.add(armBamboo);

  shishiGroup.add(basin, strikeStone, spoutPost, spoutPipe, waterStream, standL, standR, shishiArm);
  scene.add(shishiGroup);

  // =========================================================================
  // 3. ZONE 2: UNMANNED RECEPTION PAVILION (8m x 6m at Z = 18)
  // =========================================================================
  const receptionGroup = new THREE.Group();
  const recDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 6.2), matHinoki);
  recDeck.position.set(0, 0.26, 18);
  recDeck.receiveShadow = !isSoftwareGl;
  receptionGroup.add(recDeck);
  walkableMeshes.push(recDeck);

  // Reception entry & exit steps
  const recStepSouth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 1.4), matHinoki);
  recStepSouth.position.set(0, 0.21, 21.7);
  receptionGroup.add(recStepSouth);
  walkableMeshes.push(recStepSouth);

  // 6 Pavilion Posts
  RECEPTION_POST_POSITIONS.forEach(({ x: px, z: pz }) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), matDarkTimber);
    post.position.set(px, 1.95, pz);
    post.castShadow = !isSoftwareGl;
    receptionGroup.add(post);
  });

  // Hip roof + snow overlay
  const recRoofGeom = new THREE.ConeGeometry(6.3, 1.65, 4);
  recRoofGeom.rotateY(Math.PI / 4);
  const recRoof = new THREE.Mesh(recRoofGeom, matRoofTile);
  recRoof.position.set(0, 4.25, 18);
  recRoof.scale.set(1.06, 1.0, 0.85);
  recRoof.castShadow = !isSoftwareGl;
  attachInkOutline(recRoof, 0.025, 0x22262e);
  receptionGroup.add(recRoof);
  cameraOcclusionMeshes.push(recDeck, recRoof);
  addSnowRoofCap(recRoofGeom, new THREE.Vector3(0, 4.25, 18), 0, [1.06, 1.0, 0.85]);

  // Hanging paper lantern + Noren curtains
  const recLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 12), matWashiLantern);
  recLantern.position.set(-1.9, 3.1, 20.6);
  const recHalo = new THREE.Mesh(lanternHaloGeom, lanternHaloMat);
  recHalo.position.set(-1.9, 3.1, 20.6);
  recHalo.scale.setScalar(1.05);
  const recGlowMat = new THREE.SpriteMaterial({
    map: candleGlowTex,
    color: 0xffc86b,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const recGlowSprite = new THREE.Sprite(recGlowMat);
  recGlowSprite.position.set(-1.9, 3.1, 20.6);
  recGlowSprite.scale.setScalar(1.65);
  warmLanternSprites.push({ sprite: recGlowSprite, mat: recGlowMat, phase: 0.4, baseScale: 1.65 });
  receptionGroup.add(recLantern, recHalo, recGlowSprite);
  const recLight = new THREE.PointLight(0xffad48, 0, 13, 1.7);
  recLight.position.set(0, 2.9, 18.5);
  scene.add(recLight);
  lanternLights.push(recLight);

  // 3-panel Noren curtain at reception entrance
  for (let n = -1; n <= 1; n++) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.05), matNoren);
    panel.position.set(n * 0.98, 2.75, 20.75);
    receptionGroup.add(panel);
  }

  // Row of 5 Edo-furin Glass Wind Chimes along the Courtyard Reception wooden porch eaves (z = 21.48)
  const courtyardChimeRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 5.2, 8), matBamboo);
  courtyardChimeRail.rotation.z = Math.PI / 2;
  courtyardChimeRail.position.set(0, 3.38, 21.48);
  receptionGroup.add(courtyardChimeRail);
  [-2.45, 2.45].forEach((tx) => {
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), matDarkTimber);
    tie.position.set(tx, 3.46, 21.48);
    receptionGroup.add(tie);
  });
  COURTYARD_CHIME_POSITIONS.forEach((wc, idx) => {
    addGlassWindChime(
      wc,
      WIND_CHIME_POSITIONS.length + idx,
      receptionGroup,
      wc.x,
      wc.y,
      wc.z,
      1.04,
    );
  });

  // Live Calligraphy Bathing Signboard (山寺入浴木牌) mounted cleanly on front-right pillar facing south
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.82, 0.08), matDarkTimber);
  signFrame.position.set(SIGNBOARD_POS.x, 1.98, SIGNBOARD_POS.z + 0.42);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.68),
    new THREE.MeshStandardMaterial({ map: signboard.texture, roughness: 0.72 }),
  );
  signFace.position.set(SIGNBOARD_POS.x, 1.98, SIGNBOARD_POS.z + 0.465);
  receptionGroup.add(signFrame, signFace);

  // Original Log Towel Rack (原木毛巾架)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(TOWEL_RACK_POS.x, 0.42, TOWEL_RACK_POS.z);
  const rackL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8), matDarkTimber);
  rackL.position.set(0, 0.62, -0.55);
  const rackR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8), matDarkTimber);
  rackR.position.set(0, 0.62, 0.55);
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8), matHinoki);
  rackBar.rotation.x = Math.PI / 2;
  rackBar.position.set(0, 1.12, 0);
  const matTowelCloth = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.92 });
  for (let t = 0; t < 4; t++) {
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.2), matTowelCloth);
    towel.position.set(0, 0.96, -0.36 + t * 0.24);
    rackGroup.add(towel);
  }
  rackGroup.add(rackL, rackR, rackBar);
  receptionGroup.add(rackGroup);

  // Zen Fortune Cylinder (禅语签筒) on wooden stand
  const omikujiPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.56), matDarkTimber);
  omikujiPedestal.position.set(OMIKUJI_POS.x, 0.84, OMIKUJI_POS.z);
  receptionGroup.add(omikujiPedestal);

  const omikujiCup = new THREE.Group();
  omikujiCup.position.set(OMIKUJI_POS.x, 1.28, OMIKUJI_POS.z);
  const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.34, 6), matHinoki);
  cupBody.position.y = 0.17;
  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 6, 12), matDarkTimber);
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 0.34;
  for (let s = 0; s < 5; s++) {
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.28, 0.014), matBamboo);
    stick.position.set(Math.cos(s * 1.2) * 0.04, 0.34, Math.sin(s * 1.2) * 0.04);
    stick.rotation.z = (s - 2) * 0.08;
    omikujiCup.add(stick);
  }
  omikujiCup.add(cupBody, cupRim);
  receptionGroup.add(omikujiCup);

  const omikujiHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.4, 0.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  omikujiHitbox.position.set(OMIKUJI_POS.x, 1.2, OMIKUJI_POS.z);
  omikujiHitbox.userData = { interactType: 'omikuji' };
  receptionGroup.add(omikujiHitbox);

  scene.add(receptionGroup);

  // =========================================================================
  // 4. ZONE 3: INDOOR HINOKI BATHHOUSE (16m x 12m at Z = 8) & SHOJI DOORS
  // =========================================================================
  const indoorGroup = new THREE.Group();

  // Changing deck on south & east/west flanks around indoor pool
  const southDeck = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.35, 3.8), matHinoki);
  southDeck.position.set(0, 0.28, 12.1);
  southDeck.receiveShadow = !isSoftwareGl;
  const westDeck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 8.2), matHinoki);
  westDeck.position.set(-6.75, 0.28, 6.1);
  const eastDeck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 8.2), matHinoki);
  eastDeck.position.set(6.75, 0.28, 6.1);
  indoorGroup.add(southDeck, westDeck, eastDeck);
  walkableMeshes.push(southDeck, westDeck, eastDeck);

  // Wooden entry steps descending into indoor hinoki pool (calibrated for -0.66m pool depth)
  for (let st = 0; st < 4; st++) {
    const t = st / 3;
    const step = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 0.48), matHinoki);
    step.position.set(0, 0.28 - t * 0.86, 10.0 - t * 1.45);
    indoorGroup.add(step);
    walkableMeshes.push(step);
  }

  // Indoor pool submerged floor & portal sill
  const indoorPoolFloor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.2, 8.4), matSubmergedHinoki);
  indoorPoolFloor.position.set(0, POOL_FLOOR_Y - 0.1, 6.1);
  const shojiPortalSill = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.18, 0.42), matVolcanic);
  shojiPortalSill.position.set(0, POOL_FLOOR_Y - 0.09, SHOJI_PORTAL_Z);
  indoorGroup.add(indoorPoolFloor, shojiPortalSill);
  walkableMeshes.push(indoorPoolFloor);

  // Slatted hinoki walls (east, west, south with doorway, north flanking Shoji portal)
  // Staggered >= 0.02m at corner & lintel joints to eliminate coplanar Z-fighting
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.76, 11.62), matHinoki);
  wallE.position.set(8.0, 2.28, 8.0);
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.76, 11.62), matHinoki);
  wallW.position.set(-8.0, 2.28, 8.0);

  const wallSL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.32), matHinoki);
  wallSL.position.set(-5.2, 2.3, 14.0);
  const wallSR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.32), matHinoki);
  wallSR.position.set(5.2, 2.3, 14.0);
  const wallSTop = new THREE.Mesh(new THREE.BoxGeometry(4.74, 1.04, 0.36), matDarkTimber);
  wallSTop.position.set(0, 3.68, 14.0);

  // North walls flanking the 8.4m wide Shoji underwater portal
  const wallNL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.8, 0.34), matHinoki);
  wallNL.position.set(-6.1, 2.3, SHOJI_PORTAL_Z);
  const wallNR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.8, 0.34), matHinoki);
  wallNR.position.set(6.1, 2.3, SHOJI_PORTAL_Z);
  const shojiLintel = new THREE.Mesh(new THREE.BoxGeometry(8.34, 0.90, 0.4), matDarkTimber);
  shojiLintel.position.set(0, 3.56, SHOJI_PORTAL_Z);

  indoorGroup.add(wallE, wallW, wallSL, wallSR, wallSTop, wallNL, wallNR, shojiLintel);
  cameraOcclusionMeshes.push(
    southDeck,
    westDeck,
    eastDeck,
    wallE,
    wallW,
    wallSL,
    wallSR,
    wallSTop,
    wallNL,
    wallNR,
    shojiLintel,
  );

  // Indoor pitched hinoki roof
  const indoorRoofGeom = new THREE.ConeGeometry(11.4, 2.4, 4);
  indoorRoofGeom.rotateY(Math.PI / 4);
  const indoorRoof = new THREE.Mesh(indoorRoofGeom, matRoofTile);
  indoorRoof.position.set(0, 5.4, 8.0);
  indoorRoof.scale.set(1.16, 1.0, 0.88);
  indoorRoof.castShadow = !isSoftwareGl;
  attachInkOutline(indoorRoof, 0.03, 0x22262e);
  indoorGroup.add(indoorRoof);
  cameraOcclusionMeshes.push(indoorRoof);
  addSnowRoofCap(indoorRoofGeom, new THREE.Vector3(0, 5.4, 8.0), 0, [1.16, 1.0, 0.88]);

  // Indoor warm yellow lanterns + soft glow sprites + light
  [-3.8, 3.8].forEach((lx, lIdx) => {
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.62, 12), matWashiLantern);
    lan.position.set(lx, 3.4, 6.2);
    const lHalo = new THREE.Mesh(lanternHaloGeom, lanternHaloMat);
    lHalo.position.set(lx, 3.4, 6.2);
    lHalo.scale.setScalar(1.15);
    const lSpriteMat = new THREE.SpriteMaterial({
      map: candleGlowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lSprite = new THREE.Sprite(lSpriteMat);
    lSprite.position.set(lx, 3.4, 6.2);
    lSprite.scale.setScalar(1.85);
    warmLanternSprites.push({ sprite: lSprite, mat: lSpriteMat, phase: 1.2 + lIdx * 1.4, baseScale: 1.85 });
    indoorGroup.add(lan, lHalo, lSprite);
  });
  const indoorWarmLight = new THREE.PointLight(0xffb454, 1.25, 18, 1.5);
  indoorWarmLight.position.set(0, 3.2, 6.8);
  scene.add(indoorWarmLight);

  // Interactive Wooden-Lattice Shoji Sliding Doors
  function createShojiDoor(w = 4.22, h = 2.9, cols = 6, rows = 5): THREE.Group {
    const door = new THREE.Group();

    // Outer frame rails
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.08), matDarkTimber);
    topBar.position.y = h - 0.05;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.08), matDarkTimber);
    botBar.position.y = 0.07;
    const leftStile = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.08), matDarkTimber);
    leftStile.position.set(-w / 2 + 0.05, h / 2, 0);
    const rightStile = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.08), matDarkTimber);
    rightStile.position.set(w / 2 - 0.05, h / 2, 0);
    door.add(topBar, botBar, leftStile, rightStile);

    // Washi panel (solid double-sided mesh for camera occlusion when door is closed)
    const paper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, h - 0.2, 0.04), matShojiPaper);
    paper.position.y = h / 2;
    door.add(paper);
    cameraOcclusionMeshes.push(topBar, botBar, leftStile, rightStile, paper);

    // Kumiko wooden lattice grid
    for (let i = 1; i < cols; i++) {
      const lx = -w / 2 + (i * w) / cols;
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h - 0.18, 0.095), matDarkTimber);
      vBar.position.set(lx, h / 2, 0);
      door.add(vBar);
    }
    for (let j = 1; j < rows; j++) {
      const ly = (j * h) / rows;
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.035, 0.095), matDarkTimber);
      hBar.position.set(0, ly, 0);
      door.add(hBar);
    }

    return door;
  }

  const shojiLeft = createShojiDoor();
  shojiLeft.position.set(-2.11, 0.12, SHOJI_PORTAL_Z);
  const shojiRight = createShojiDoor();
  shojiRight.position.set(2.11, 0.12, SHOJI_PORTAL_Z - 0.06);
  indoorGroup.add(shojiLeft, shojiRight);

  const shojiHitboxL = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 3.0, 0.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  shojiHitboxL.position.set(0, 1.5, 0);
  shojiHitboxL.userData = { interactType: 'shoji' };
  shojiLeft.add(shojiHitboxL);

  const shojiHitboxR = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 3.0, 0.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  shojiHitboxR.position.set(0, 1.5, 0);
  shojiHitboxR.userData = { interactType: 'shoji' };
  shojiRight.add(shojiHitboxR);

  scene.add(indoorGroup);

  // =========================================================================
  // 5. ZONE 4: OUTDOOR VOLCANIC ROCK POOL, BOULDERS & FLOATING PROPS
  // =========================================================================
  const rockGeom = new THREE.DodecahedronGeometry(1.0, 1);
  const rockInst = new THREE.InstancedMesh(rockGeom, matVolcanic, OUTDOOR_RIM_ROCKS.length);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = false;
  OUTDOOR_RIM_ROCKS.forEach((r, idx) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0.14 * (idx % 3), r.ry, 0.11 * ((idx + 1) % 3));
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    cTmp.setHSL(0.08 + (idx % 3) * 0.015, 0.12, 0.66 + (idx % 4) * 0.055);
    rockInst.setColorAt(idx, cTmp);

    if (idx % 2 === 0 && r.sy >= 0.45) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.84, 8, 6), matSnowOpaque);
      cap.position.set(r.x, r.y + r.sy * 0.56, r.z);
      cap.scale.set(r.sx * 0.92, r.sy * 0.36, r.sz * 0.92);
      cap.rotation.y = r.ry;
      winterPropsGroup.add(cap);
    }
  });
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 4 Pool Boulders (大青石) + 6 Poolside Leaning Ledges (靠坐泡汤) flush with normal solver
  const sittingHitboxes: THREE.Object3D[] = [];
  SITTING_SPOTS.filter((s) => s.kind === 'rock').forEach((spot) => {
    const boulder = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.38, 0.82, 10), matVolcanic);
    boulder.position.set(spot.x, -0.31, spot.z);
    boulder.rotation.y = spot.yaw;
    boulder.receiveShadow = !isSoftwareGl;
    attachInkOutline(boulder, 0.022, 0x2c2827);
    boulder.userData = { interactType: 'sit', spotId: spot.id };
    scene.add(boulder);
    sittingHitboxes.push(boulder);
    cameraOcclusionMeshes.push(boulder);

    const boulderSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.11, 10), matSnowOpaque);
    boulderSnow.position.set(spot.x, 0.09, spot.z);
    boulderSnow.rotation.y = spot.yaw;
    winterPropsGroup.add(boulderSnow);
  });

  SITTING_SPOTS.filter((s) => s.kind === 'ledge').forEach((spot) => {
    const isIndoor = spot.id.startsWith('ledge-in');
    const { nx, nz } = computePoolSurfaceNormal(spot);
    const faceYaw = Math.atan2(-nx, -nz);
    const thickness = isIndoor ? INDOOR_LEDGE_THICKNESS : OUTDOOR_LEDGE_THICKNESS;
    const bolster = new THREE.Mesh(
      new THREE.BoxGeometry(isIndoor ? 1.35 : 1.45, isIndoor ? 0.84 : 0.82, thickness * 2),
      isIndoor ? matHinoki : matVolcanic,
    );
    bolster.rotation.y = faceYaw;
    bolster.position.set(spot.x, isIndoor ? -0.26 : -0.27, spot.z);
    attachInkOutline(bolster, 0.015, 0x2c2827);
    bolster.userData = { interactType: 'sit', spotId: spot.id };
    scene.add(bolster);
    sittingHitboxes.push(bolster);
  });

  // 4 Indoor Japanese Low Wooden Bathing Stools (日式矮木凳) + Mini Hinoki Bath Buckets (小木盆)
  const matStoolCloth = new THREE.MeshToonMaterial({ color: 0xf9f6ef, gradientMap: toonGrad });
  const matStoolHoop = new THREE.MeshToonMaterial({ color: 0xb68646, gradientMap: toonGrad });
  const miniStoolBucketPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.115, 0),
    new THREE.Vector2(0.142, 0.132),
    new THREE.Vector2(0.122, 0.132),
    new THREE.Vector2(0.104, 0.022),
    new THREE.Vector2(0, 0.022),
  ];
  const miniStoolBucketGeom = new THREE.LatheGeometry(miniStoolBucketPts, 16);
  SITTING_SPOTS.filter((s) => s.kind === 'bath_stool').forEach((spot) => {
    const stoolGroup = new THREE.Group();
    stoolGroup.position.set(spot.x, 0.455, spot.z);
    stoolGroup.rotation.y = spot.yaw;

    const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.048, 0.38), matHinoki);
    seatPlank.position.y = 0.176;
    seatPlank.castShadow = !isSoftwareGl;
    attachInkOutline(seatPlank, 0.01, 0x382820);

    const sideLegL = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.162, 0.34), matDarkTimber);
    sideLegL.position.set(-0.22, 0.081, 0);
    attachInkOutline(sideLegL, 0.008, 0x2d221c);

    const sideLegR = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.162, 0.34), matDarkTimber);
    sideLegR.position.set(0.22, 0.081, 0);
    attachInkOutline(sideLegR, 0.008, 0x2d221c);

    const crossBrace = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.042, 0.052), matDarkTimber);
    crossBrace.position.set(0, 0.095, 0);

    const stoolHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.44, 0.60),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    stoolHitbox.position.set(0, 0.22, 0);
    stoolHitbox.userData = { interactType: 'sit', spotId: spot.id };

    stoolGroup.add(seatPlank, sideLegL, sideLegR, crossBrace, stoolHitbox);
    scene.add(stoolGroup);
    sittingHitboxes.push(stoolHitbox);

    // Small Hinoki Bath Bucket, wooden ladle & folded washcloth resting beside the stool near pool edge
    const bucketGroup = new THREE.Group();
    const inwardSign = spot.x < 0 ? 1 : -1;
    bucketGroup.position.set(spot.x + inwardSign * 0.42, 0.455, spot.z + 0.34);

    const bucketMesh = new THREE.Mesh(miniStoolBucketGeom, matHinoki);
    attachInkOutline(bucketMesh, 0.009, 0x382820);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.008, 6, 16), matStoolHoop);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 0.075;
    const foldedCloth = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.09), matStoolCloth);
    foldedCloth.position.set(0.02, 0.136, 0);
    foldedCloth.rotation.y = 0.35;
    attachInkOutline(foldedCloth, 0.005, 0x382f2a);
    const ladleHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.24, 6), matHinoki);
    ladleHandle.rotation.z = Math.PI / 2;
    ladleHandle.rotation.y = -0.35;
    ladleHandle.position.set(-0.02, 0.145, 0.05);

    bucketGroup.add(bucketMesh, hoop, foldedCloth, ladleHandle);
    scene.add(bucketGroup);
  });

  // East pool steps up to Lakeside Wooden Corridor
  for (let es = 0; es < 4; es++) {
    const t = es / 3;
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 3.8), matHinoki);
    step.position.set(12.2 + t * 2.1, -0.52 + t * 0.92, -4.5);
    scene.add(step);
    walkableMeshes.push(step);
  }

  // Paper Lotus Lantern Stack Stand beside East Pool Steps (放水灯祈愿)
  const matLotusPaper = new THREE.MeshToonMaterial({
    color: 0xfefcf5,
    gradientMap: toonGrad,
  });
  const matCeramicWhite = new THREE.MeshToonMaterial({
    color: 0xf4efe6,
    gradientMap: toonGrad,
  });

  function createPaperLotusMesh(lit: boolean): { group: THREE.Group; flameMat: THREE.MeshBasicMaterial } {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.34), matHinoki);
    base.position.y = 0.022;
    attachInkOutline(base, 0.008, 0x382820);
    g.add(base);

    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.02), matLotusPaper);
      petal.position.set(Math.cos(a) * 0.115, 0.105, Math.sin(a) * 0.115);
      petal.rotation.y = -a + Math.PI / 2;
      petal.rotation.x = -0.38;
      attachInkOutline(petal, 0.006, 0x453b36);
      g.add(petal);
    }

    const flameMat = new THREE.MeshBasicMaterial({
      color: lit ? 0xffcf6e : 0xf4e4c8,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), flameMat);
    core.position.y = 0.11;
    g.add(core);
    return { group: g, flameMat };
  }

  const lanternStand = new THREE.Group();
  lanternStand.position.set(LANTERN_STACK_POS.x, 0.0, LANTERN_STACK_POS.z);
  const standTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.72), matDarkTimber);
  standTop.position.y = 0.56;
  attachInkOutline(standTop, 0.012, 0x2d2420);
  lanternStand.add(standTop);
  [
    [-0.36, -0.26],
    [0.36, -0.26],
    [-0.36, 0.26],
    [0.36, 0.26],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.92, 6), matDarkTimber);
    leg.position.set(lx, 0.1, lz);
    lanternStand.add(leg);
  });

  // Stack of 3 folded white paper lanterns + 1 softly lit lotus lantern on tray
  for (let i = 0; i < 3; i++) {
    const folded = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.042, 0.32), matLotusPaper);
    folded.position.set(-0.18, 0.625 + i * 0.048, 0.02);
    folded.rotation.y = (i - 1) * 0.12;
    attachInkOutline(folded, 0.007, 0x3b332e);
    lanternStand.add(folded);
  }
  const sampleLotus = createPaperLotusMesh(true).group;
  sampleLotus.position.set(0.21, 0.60, -0.02);
  lanternStand.add(sampleLotus);

  const lanternStackHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.35, 1.0),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  lanternStackHitbox.position.set(0, 0.68, 0);
  lanternStackHitbox.userData = { interactType: 'lantern_stack' };
  lanternStand.add(lanternStackHitbox);
  scene.add(lanternStand);

  // Outdoor underwater amber glow light
  const outdoorPoolLight = new THREE.PointLight(0xffa64d, 0, 22, 1.6);
  outdoorPoolLight.position.set(0, 1.2, -9.5);
  scene.add(outdoorPoolLight);
  lanternLights.push(outdoorPoolLight);

  // Floating Props: Beveled Dual-Hoop Hinoki Bath Buckets + Crafted Sake Trays + Twin-Leaf Yuzu
  const bucketPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.215, 0.0),
    new THREE.Vector2(0.228, 0.014),
    new THREE.Vector2(0.252, 0.215),
    new THREE.Vector2(0.246, 0.228),
    new THREE.Vector2(0.222, 0.228),
    new THREE.Vector2(0.215, 0.215),
    new THREE.Vector2(0.19, 0.032),
    new THREE.Vector2(0.0, 0.032),
  ];
  const bucketGeom = new THREE.LatheGeometry(bucketPoints, 20);
  const hoopLowerGeom = new THREE.TorusGeometry(0.232, 0.011, 8, 22);
  hoopLowerGeom.rotateX(Math.PI / 2);
  const hoopUpperGeom = new THREE.TorusGeometry(0.244, 0.011, 8, 22);
  hoopUpperGeom.rotateX(Math.PI / 2);

  const flaskPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.052, 0.0),
    new THREE.Vector2(0.072, 0.064),
    new THREE.Vector2(0.05, 0.128),
    new THREE.Vector2(0.023, 0.168),
    new THREE.Vector2(0.034, 0.198),
    new THREE.Vector2(0.026, 0.202),
    new THREE.Vector2(0.0, 0.196),
  ];
  const sakeFlaskGeom = new THREE.LatheGeometry(flaskPoints, 16);
  const sakeTrayRimGeom = new THREE.TorusGeometry(0.292, 0.018, 8, 24);
  sakeTrayRimGeom.rotateX(Math.PI / 2);
  const matGlazeBand = new THREE.MeshToonMaterial({ color: 0x3b5878, gradientMap: toonGrad });
  const matCupRim = new THREE.MeshToonMaterial({ color: 0xb58856, gradientMap: toonGrad });

  const floatingMeshes = new Map<string, THREE.Group>();
  const duckHopTimers = new Map<string, number>();
  const yuzuGeom = new THREE.SphereGeometry(0.088, 16, 12);
  const yuzuLeafGeom = new THREE.BoxGeometry(0.038, 0.009, 0.062);
  const matDuckYellow = new THREE.MeshToonMaterial({ color: 0xf7cf46, gradientMap: toonGrad });
  const matDuckBill = new THREE.MeshToonMaterial({ color: 0xe97128, gradientMap: toonGrad });
  const matDuckEye = new THREE.MeshToonMaterial({ color: 0x241f1c, gradientMap: toonGrad });

  function ensureFloatingMesh(prop: FloatingProp): THREE.Group {
    let g = floatingMeshes.get(prop.id);
    if (g) return g;
    g = new THREE.Group();
    if (prop.kind === 'tub') {
      const body = new THREE.Mesh(bucketGeom, matHinoki);
      const hoopL = new THREE.Mesh(hoopLowerGeom, matBronze);
      hoopL.position.y = 0.075;
      const hoopU = new THREE.Mesh(hoopUpperGeom, matBronze);
      hoopU.position.y = 0.165;
      attachInkOutline(body, 0.012, 0x382820);
      g.add(body, hoopL, hoopU);
    } else if (prop.kind === 'sake') {
      const trayBase = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.282, 0.046, 22), matHinoki);
      trayBase.position.y = 0.024;
      const trayRim = new THREE.Mesh(sakeTrayRimGeom, matDarkTimber);
      trayRim.position.y = 0.054;
      attachInkOutline(trayBase, 0.012, 0x2c221d);

      const flask = new THREE.Mesh(sakeFlaskGeom, matCeramicWhite);
      flask.position.set(-0.055, 0.047, -0.04);
      attachInkOutline(flask, 0.008, 0x2c2826);
      const glazeRing = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.008, 6, 16), matGlazeBand);
      glazeRing.rotation.x = Math.PI / 2;
      glazeRing.position.set(-0.055, 0.165, -0.04);

      const makeOchoko = (ox: number, oz: number): THREE.Group => {
        const cg = new THREE.Group();
        cg.position.set(ox, 0.047, oz);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.023, 0.048, 14), matCeramicWhite);
        body.position.y = 0.024;
        attachInkOutline(body, 0.006, 0x2c2826);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0045, 6, 14), matCupRim);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.047;
        cg.add(body, rim);
        return cg;
      };

      const cup1 = makeOchoko(0.095, 0.055);
      const cup2 = makeOchoko(0.072, -0.092);
      g.userData.cup1 = cup1;

      g.add(trayBase, trayRim, flask, glazeRing, cup1, cup2);
    } else if (prop.kind === 'duck') {
      const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), matDuckYellow);
      duckBody.scale.set(0.95, 0.78, 1.24);
      duckBody.position.set(0, 0.055, 0);
      attachInkOutline(duckBody, 0.01, 0x453216);

      const duckTail = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.11, 8), matDuckYellow);
      duckTail.position.set(0, 0.102, -0.115);
      duckTail.rotation.x = -Math.PI * 0.34;
      attachInkOutline(duckTail, 0.007, 0x453216);

      const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), matDuckYellow);
      duckHead.position.set(0, 0.168, 0.068);
      attachInkOutline(duckHead, 0.009, 0x453216);

      const duckBill = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), matDuckBill);
      duckBill.scale.set(1.18, 0.48, 1.28);
      duckBill.position.set(0, 0.156, 0.144);
      attachInkOutline(duckBill, 0.006, 0x4b2412);

      [-0.088, 0.088].forEach((wx) => {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), matDuckYellow);
        wing.scale.set(0.36, 0.65, 1.18);
        wing.position.set(wx, 0.068, -0.01);
        wing.rotation.z = wx < 0 ? 0.24 : -0.24;
        g!.add(wing);
      });

      [-0.034, 0.034].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), matDuckEye);
        eye.position.set(ex, 0.184, 0.128);
        g!.add(eye);
      });

      g.add(duckBody, duckTail, duckHead, duckBill);
    } else {
      const fruit = new THREE.Mesh(yuzuGeom, matYuzu);
      fruit.scale.set(1.02, 0.87, 1.02);
      attachInkOutline(fruit, 0.01, 0x3b2c1a);
      const stemNub = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.018, 6), matDarkTimber);
      stemNub.position.set(0, 0.078, 0);
      const leaf1 = new THREE.Mesh(yuzuLeafGeom, matBambooLeaf);
      leaf1.position.set(0.032, 0.078, 0.01);
      leaf1.rotation.set(0.18, 0.4, -0.28);
      const leaf2 = new THREE.Mesh(yuzuLeafGeom, matBambooLeaf);
      leaf2.position.set(-0.026, 0.076, -0.014);
      leaf2.scale.set(0.8, 1.0, 0.8);
      leaf2.rotation.set(-0.15, -0.6, 0.32);
      g.add(fruit, stemNub, leaf1, leaf2);
    }
    scene.add(g);
    floatingMeshes.set(prop.id, g);
    return g;
  }

  // Steaming Bamboo Onsen Egg Basket (温泉蛋竹篓) moored in west outdoor pool corner
  const eggBasketGroup = new THREE.Group();
  eggBasketGroup.position.set(ONSEN_EGG_BASKET_POS.x, 0, ONSEN_EGG_BASKET_POS.z);

  const wovenEggTex = createWovenBambooTexture(maxAnisotropy);
  const matEggBasketWeave = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: wovenEggTex,
    gradientMap: toonGrad,
  });
  const matEggShell = new THREE.MeshToonMaterial({
    color: 0xf7efe0,
    gradientMap: toonGrad,
  });
  const matEggBasketSteam = new THREE.MeshBasicMaterial({
    color: 0xf7f5f0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  // Three rustic dark-timber tripod poles planted firmly on POOL_FLOOR_Y (-0.78m) meeting at apex
  for (let ti = 0; ti < 3; ti++) {
    const a = (ti / 3) * Math.PI * 2 + 0.35;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 1.48, 7), matDarkTimber);
    pole.position.set(Math.cos(a) * 0.19, -0.08, Math.sin(a) * 0.19);
    pole.rotation.z = Math.cos(a) * 0.25;
    pole.rotation.x = -Math.sin(a) * 0.25;
    attachInkOutline(pole, 0.008, 0x261d17);
    eggBasketGroup.add(pole);
  }
  const tripodBindRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 12), matGoldTrim);
  tripodBindRing.rotation.x = Math.PI / 2;
  tripodBindRing.position.set(0, 0.56, 0);
  const hangCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6), matDarkTimber);
  hangCord.position.set(0, 0.37, 0);
  eggBasketGroup.add(tripodBindRing, hangCord);

  const eggBasketFloat = new THREE.Group();
  eggBasketFloat.position.set(0, 0.0, 0);
  const eggBasketCup = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.185, 0.22, 14), matEggBasketWeave);
  eggBasketCup.position.y = 0.05;
  attachInkOutline(eggBasketCup, 0.01, 0x3b2a19);
  const eggBasketRim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.018, 6, 16), matBambooNode);
  eggBasketRim.rotation.x = Math.PI / 2;
  eggBasketRim.position.y = 0.16;
  const eggBasketArch = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 6, 16, Math.PI), matBambooNode);
  eggBasketArch.position.y = 0.16;
  eggBasketFloat.add(eggBasketCup, eggBasketRim, eggBasketArch);

  const eggOffsets: Array<[number, number, number, number]> = [
    [-0.072, 0.145, -0.055, 0.22],
    [0.076, 0.145, -0.048, -0.18],
    [-0.048, 0.148, 0.072, 0.15],
    [0.068, 0.152, 0.066, -0.25],
  ];
  eggOffsets.forEach(([ex, ey, ez, tilt]) => {
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), matEggShell);
    egg.scale.set(0.88, 1.18, 0.88);
    egg.position.set(ex, ey, ez);
    egg.rotation.z = tilt;
    attachInkOutline(egg, 0.006, 0x5c4c3a);
    eggBasketFloat.add(egg);
  });
  eggBasketGroup.add(eggBasketFloat);

  const eggSteamWisps: THREE.Mesh[] = [];
  for (let wi = 0; wi < 4; wi++) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), matEggBasketSteam);
    wisp.position.set(Math.cos(wi * 1.6) * 0.06, 0.24 + wi * 0.12, Math.sin(wi * 1.6) * 0.06);
    eggBasketGroup.add(wisp);
    eggSteamWisps.push(wisp);
  }

  const eggBasketHitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 1.15, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  eggBasketHitbox.position.set(0, 0.25, 0);
  eggBasketHitbox.userData = { interactType: 'onsen_egg' };
  eggBasketGroup.add(eggBasketHitbox);
  scene.add(eggBasketGroup);

  // Northwest Cove Mountain Hot-Spring Waterfall & Bamboo Spouts (山崖温泉飞瀑 · 汤口)
  const waterfallGroup = new THREE.Group();
  const wfX = ONSEN_WATERFALL_POS.x;
  const wfZ = ONSEN_WATERFALL_POS.z;
  const splashDx = ONSEN_WATERFALL_SPLASH_POS.x - wfX;
  const splashDz = ONSEN_WATERFALL_SPLASH_POS.z - wfZ;
  const wfYaw = Math.atan2(splashDx, splashDz);
  waterfallGroup.position.set(wfX, 0, wfZ);
  waterfallGroup.rotation.y = wfYaw;

  const wfCliffRocks: Array<[number, number, number, number, number, number, number]> = [
    [0.0, 1.35, -0.55, 1.32, 1.55, 1.05, 0.25],
    [-0.92, 0.88, -0.15, 0.96, 1.15, 0.88, -0.45],
    [0.94, 0.96, -0.12, 0.98, 1.22, 0.86, 0.55],
    [-0.45, 2.25, -0.82, 1.02, 0.94, 0.85, 0.12],
    [0.48, 2.18, -0.78, 0.95, 0.88, 0.82, -0.32],
    [0.0, 2.68, -1.05, 1.18, 0.78, 0.94, 0.08],
    [-1.12, 0.28, 0.65, 0.74, 0.68, 0.72, 0.42],
    [1.08, 0.32, 0.62, 0.76, 0.7, 0.74, -0.52],
  ];
  wfCliffRocks.forEach(([rx, ry, rz, sx, sy, sz, rot], idx) => {
    const cr = new THREE.Mesh(rockGeom, matVolcanic);
    cr.position.set(rx, ry, rz);
    cr.scale.set(sx, sy, sz);
    cr.rotation.set(0.12 * (idx % 3), rot, 0.08 * ((idx + 1) % 2));
    cr.castShadow = !isSoftwareGl;
    attachInkOutline(cr, 0.02, 0x2a2524);
    waterfallGroup.add(cr);

    if (idx >= 3 && idx <= 5) {
      const mossCap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), matBambooLeaf);
      mossCap.position.set(rx * 0.95, ry + sy * 0.42, rz + 0.08);
      mossCap.scale.set(sx * 0.72, 0.24, sz * 0.7);
      waterfallGroup.add(mossCap);

      const wfSnow = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), matSnowOpaque);
      const worldCapPos = new THREE.Vector3(rx, ry + sy * 0.58, rz)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), wfYaw)
        .add(new THREE.Vector3(wfX, 0, wfZ));
      wfSnow.position.copy(worldCapPos);
      wfSnow.scale.set(sx * 0.84, sy * 0.28, sz * 0.84);
      winterPropsGroup.add(wfSnow);
    }
  });

  // Carved dark timber support & twin bamboo spring spouts (竹筒汤口)
  const spoutBracket = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.24), matDarkTimber);
  spoutBracket.position.set(0, 1.88, 0.38);
  attachInkOutline(spoutBracket, 0.012, 0x261d17);
  waterfallGroup.add(spoutBracket);

  [
    { x: -0.24, y: 2.02, z: 0.75, len: 1.55, r: 0.12, tilt: 0.28 },
    { x: 0.28, y: 1.68, z: 0.84, len: 1.38, r: 0.095, tilt: 0.32 },
  ].forEach((sp) => {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.92, sp.r, sp.len, 12), matBamboo);
    spout.position.set(sp.x, sp.y, sp.z);
    spout.rotation.x = Math.PI / 2 + sp.tilt;
    attachInkOutline(spout, 0.01, 0x273b22);
    waterfallGroup.add(spout);

    for (const frac of [-0.26, 0.22]) {
      const nodeRing = new THREE.Mesh(new THREE.TorusGeometry(sp.r * 1.03, 0.014, 6, 14), matBambooNode);
      nodeRing.position.set(sp.x, sp.y - Math.sin(sp.tilt) * sp.len * frac, sp.z + Math.cos(sp.tilt) * sp.len * frac);
      nodeRing.rotation.x = sp.tilt;
      waterfallGroup.add(nodeRing);
    }
  });

  // Curved animated mineral waterfall ribbon sheet (scrolling foam & jade water glow)
  const waterfallUniforms = {
    uTime: { value: 0 },
    uDuskFactor: { value: 0 },
    uLanternGlow: { value: 0 },
  };
  const waterfallShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterfallUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDuskFactor;
      uniform float uLanternGlow;
      varying vec2 vUv;

      void main() {
        float flow = vUv.y + uTime * 1.75;
        float streakA = 0.5 + 0.5 * sin(vUv.x * 26.0 + sin(flow * 4.5) * 1.2 + flow * 12.0);
        float streakB = 0.5 + 0.5 * cos(vUv.x * 42.0 - flow * 17.0);
        float foamBand = smoothstep(0.55, 0.98, streakA * 0.62 + streakB * 0.38);
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float plungeFoam = smoothstep(0.24, 0.0, vUv.y);
        float topSpill = smoothstep(1.0, 0.86, vUv.y);

        vec3 jadeWater = vec3(0.54, 0.78, 0.76);
        vec3 foamWhite = mix(vec3(0.92, 0.98, 0.98), vec3(1.0, 0.87, 0.75), uDuskFactor * 0.55);
        vec3 amberCatch = vec3(1.0, 0.76, 0.44) * uLanternGlow * 0.24;
        vec3 col = mix(jadeWater, foamWhite, clamp(foamBand * 0.75 + plungeFoam * 0.65, 0.0, 1.0)) + amberCatch;

        float alpha = edgeFade * (0.44 + foamBand * 0.34 + plungeFoam * 0.22) * (0.35 + 0.65 * (1.0 - topSpill * 0.3));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
  });

  function createWaterfallRibbon(width: number, height: number, curveZ: number): THREE.Mesh {
    const g = new THREE.PlaneGeometry(width, height, 8, 22);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = 1 - (py + height * 0.5) / height; // 0 at top spout -> 1 at water plunge
      const forward = Math.sin(t * Math.PI * 0.52) * curveZ;
      pos.setZ(i, forward);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, waterfallShaderMat);
    m.renderOrder = 3;
    return m;
  }

  const mainStream = createWaterfallRibbon(0.96, 1.98, 1.85);
  mainStream.position.set(0.02, 0.92, 1.38);
  waterfallGroup.add(mainStream);

  const sideStream = createWaterfallRibbon(0.46, 1.48, 1.15);
  sideStream.position.set(-0.56, 0.66, 1.25);
  waterfallGroup.add(sideStream);

  // Frothy plunge splash rings + warm rising mineral mist at splash basin
  const matSplashFoam = new THREE.MeshBasicMaterial({
    color: 0xeef9f8,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const splashFoamRings: THREE.Mesh[] = [];
  for (let ri = 0; ri < 2; ri++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.68, 20), matSplashFoam.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.02, 0.018 + ri * 0.004, 3.65);
    ring.renderOrder = 3;
    waterfallGroup.add(ring);
    splashFoamRings.push(ring);
  }

  const waterfallMistTex = createSoftParticleTexture();
  const waterfallMistPuffs: THREE.Sprite[] = [];
  for (let mi = 0; mi < 8; mi++) {
    const smat = new THREE.SpriteMaterial({
      map: waterfallMistTex,
      color: 0xf4faf9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const puff = new THREE.Sprite(smat);
    puff.position.set(((mi % 4) - 1.5) * 0.36, 0.24 + mi * 0.14, 3.45 + (mi % 2) * 0.3);
    puff.scale.setScalar(1.1);
    puff.renderOrder = 3;
    waterfallGroup.add(puff);
    waterfallMistPuffs.push(puff);
  }

  const waterfallLight = new THREE.PointLight(0xffb56b, 0, 10, 1.7);
  waterfallLight.position.set(0, 1.45, 2.2);
  waterfallGroup.add(waterfallLight);
  lanternLights.push(waterfallLight);

  scene.add(waterfallGroup);

  // 5 Swimming Cel-Shaded Nishikigoi Carp (池畔游弋锦鲤) gliding smoothly under jade water
  const matKoiWhite = new THREE.MeshToonMaterial({ color: 0xfaf7f0, gradientMap: toonGrad });
  const matKoiRed = new THREE.MeshToonMaterial({ color: 0xe24927, gradientMap: toonGrad });
  const matKoiGold = new THREE.MeshToonMaterial({ color: 0xf4bd3b, gradientMap: toonGrad });
  const matKoiCream = new THREE.MeshToonMaterial({ color: 0xfbeab0, gradientMap: toonGrad });
  const matKoiInk = new THREE.MeshToonMaterial({ color: 0x262930, gradientMap: toonGrad });
  const matKoiEye = new THREE.MeshBasicMaterial({ color: 0x161414 });

  interface KoiMeshEntry {
    spec: (typeof KOI_SPECS)[number];
    root: THREE.Group;
    bodyPivot: THREE.Group;
    tailPivot: THREE.Group;
  }

  const koiEntries: KoiMeshEntry[] = KOI_SPECS.map((spec) => {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.22);

    const primaryMat =
      spec.pattern === 'ogon' ? matKoiGold : spec.pattern === 'showa' ? matKoiInk : matKoiWhite;
    const finMat =
      spec.pattern === 'ogon' ? matKoiCream : spec.pattern === 'showa' ? matKoiWhite : matKoiRed;
    const patchMat = spec.pattern === 'ogon' ? matKoiCream : matKoiRed;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), primaryMat);
    torso.scale.set(0.84, 0.72, 2.35);
    torso.renderOrder = 1;
    bodyPivot.add(torso);

    const peduncle = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 8), primaryMat);
    peduncle.rotation.x = -Math.PI / 2;
    peduncle.position.set(0, 0, -0.17);
    peduncle.renderOrder = 1;
    bodyPivot.add(peduncle);

    // Dorsal fin
    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.065, 0.16), finMat);
    dorsal.position.set(0, 0.088, -0.02);
    dorsal.rotation.x = -0.22;
    dorsal.renderOrder = 1;
    bodyPivot.add(dorsal);

    // Left / right pectoral fins
    [-1, 1].forEach((side) => {
      const pec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.065), finMat);
      pec.position.set(side * 0.095, -0.022, 0.08);
      pec.rotation.y = side * 0.42;
      pec.rotation.z = -side * 0.2;
      pec.renderOrder = 1;
      bodyPivot.add(pec);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), matKoiEye);
      eye.position.set(side * 0.056, 0.032, 0.185);
      eye.renderOrder = 1;
      bodyPivot.add(eye);
    });

    // Pattern markings along back
    if (spec.pattern === 'kohaku' || spec.pattern === 'showa') {
      const spot1 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), patchMat);
      spot1.scale.set(0.85, 0.45, 1.32);
      spot1.position.set(0.012, 0.055, 0.1);
      spot1.renderOrder = 1;
      const spot2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), spec.pattern === 'showa' ? matKoiWhite : patchMat);
      spot2.scale.set(0.82, 0.42, 1.2);
      spot2.position.set(-0.012, 0.052, -0.05);
      spot2.renderOrder = 1;
      bodyPivot.add(spot1, spot2);
    }

    // Articulated tail fin fan
    const upperTail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.095, 0.145), finMat);
    upperTail.position.set(0, 0.025, -0.07);
    upperTail.rotation.x = 0.25;
    upperTail.renderOrder = 1;
    const lowerTail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.135), finMat);
    lowerTail.position.set(0, -0.024, -0.065);
    lowerTail.rotation.x = -0.25;
    lowerTail.renderOrder = 1;
    tailPivot.add(upperTail, lowerTail);

    bodyPivot.add(tailPivot);
    root.add(bodyPivot);
    root.scale.setScalar(spec.scale * 1.15);
    scene.add(root);

    return { spec, root, bodyPivot, tailPivot };
  });

  // =========================================================================
  // 6. ZONE 5: LAKESIDE CORRIDOR (30m x 4m), NORTH TERRACE, TEMPLE & BELL TOWER
  // =========================================================================
  const corridorGroup = new THREE.Group();
  const corrDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 30.0), matHinoki);
  corrDeck.position.set(16.8, 0.41, -9.0);
  corrDeck.receiveShadow = !isSoftwareGl;
  corridorGroup.add(corrDeck);
  walkableMeshes.push(corrDeck);

  // Corridor pilings under deck, posts, beams, transverse rafters, swaying noren & hanging cylindrical lanterns
  CORRIDOR_POST_POSITIONS.forEach(({ x: px, z: pz }) => {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.08, 8), matDarkTimber);
    piling.position.set(15.0, -0.82, pz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.86, 0.18), matDarkTimber);
    post.position.set(px, 1.98, pz);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.14), matDarkTimber);
    crossBeam.position.set(16.88, 3.44, pz);
    crossBeam.rotation.z = 0.11;
    const kneeBrace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.1), matDarkTimber);
    kneeBrace.position.set(18.36, 3.12, pz);
    kneeBrace.rotation.z = -Math.PI / 4;
    corridorGroup.add(piling, post, crossBeam, kneeBrace);
  });
  const corrEaveBeam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 30.2), matDarkTimber);
  corrEaveBeam.position.set(18.6, 3.3, -9.0);
  const corrFrontBeam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 30.2), matDarkTimber);
  corrFrontBeam.position.set(15.14, 3.64, -9.0);
  corridorGroup.add(corrEaveBeam, corrFrontBeam);

  const corrRoofTilt = 0.14;
  const corrRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 30.8), matRoofTile);
  corrRoof.position.set(16.8, 3.54, -9.0);
  corrRoof.rotation.z = corrRoofTilt;
  corrRoof.castShadow = !isSoftwareGl;
  corridorGroup.add(corrRoof);
  cameraOcclusionMeshes.push(corrDeck, corrRoof);

  const corrSnowOffset = 0.135;
  const corrSnow = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.06, 30.84), matSnowRoof);
  corrSnow.position.set(
    16.8 - Math.sin(corrRoofTilt) * corrSnowOffset,
    3.54 + Math.cos(corrRoofTilt) * corrSnowOffset,
    -9.0,
  );
  corrSnow.rotation.z = corrRoofTilt;
  corrSnow.visible = false;
  scene.add(corrSnow);
  snowOverlayMeshes.push(corrSnow);

  // Rear Shoji Screens & Bamboo Lattice Backdrop along east wall (x = 18.78)
  const matCorridorBambooSlat = new THREE.MeshToonMaterial({
    color: 0x8d8e52,
    gradientMap: toonGrad,
  });
  const rearWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 29.8), matHinoki);
  rearWainscot.position.set(18.76, 0.89, -9.0);
  const rearWainscotTrim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 29.85), matDarkTimber);
  rearWainscotTrim.position.set(18.75, 1.24, -9.0);
  const rearTopHeader = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 29.85), matDarkTimber);
  rearTopHeader.position.set(18.75, 3.24, -9.0);
  corridorGroup.add(rearWainscot, rearWainscotTrim, rearTopHeader);
  cameraOcclusionMeshes.push(rearWainscot, rearTopHeader);

  const buildCorridorRearBay = (zCenter: number, bayWidth: number) => {
    const shojiSpan = Math.min(2.4, bayWidth * 0.58);
    const grilleSpan = (bayWidth - shojiSpan) * 0.5 - 0.08;

    // Warm backlit shoji paper sliding panel pair in center of bay
    const shojiBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.94, shojiSpan), matShojiPaper);
    shojiBack.position.set(18.8, 2.23, zCenter);
    corridorGroup.add(shojiBack);
    cameraOcclusionMeshes.push(shojiBack);

    // Timber vertical & horizontal shoji lattice bars
    [-shojiSpan * 0.5, 0, shojiSpan * 0.5].forEach((dz) => {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.96, 0.05), matDarkTimber);
      stile.position.set(18.77, 2.23, zCenter + dz);
      corridorGroup.add(stile);
    });
    for (let m = 1; m <= 3; m++) {
      const muntinV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.94, 0.024), matDarkTimber);
      muntinV.position.set(18.77, 2.23, zCenter - shojiSpan * 0.5 + (m * shojiSpan) / 4);
      corridorGroup.add(muntinV);
    }
    for (let r = 1; r <= 4; r++) {
      const railH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, shojiSpan), matDarkTimber);
      railH.position.set(18.77, 1.26 + (r * 1.94) / 5, zCenter);
      corridorGroup.add(railH);
    }

    // Flanking vertical bamboo lattice grille screens (竹制格栅屏风)
    if (grilleSpan > 0.25) {
      [-1, 1].forEach((side) => {
        const gz = zCenter + side * (shojiSpan * 0.5 + grilleSpan * 0.5 + 0.04);
        const backing = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.94, grilleSpan), matShojiPaper);
        backing.position.set(18.82, 2.23, gz);
        corridorGroup.add(backing);
        const slatCount = Math.max(4, Math.round(grilleSpan / 0.13));
        for (let s = 0; s < slatCount; s++) {
          const sz = gz - grilleSpan * 0.44 + (s / Math.max(1, slatCount - 1)) * (grilleSpan * 0.88);
          const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.92, 6), matCorridorBambooSlat);
          slat.position.set(18.76, 2.23, sz);
          corridorGroup.add(slat);
        }
      });
    }
  };

  for (let bi = 0; bi < CORRIDOR_POST_POSITIONS.length - 1; bi++) {
    const zA = CORRIDOR_POST_POSITIONS[bi].z;
    const zB = CORRIDOR_POST_POSITIONS[bi + 1].z;
    buildCorridorRearBay((zA + zB) * 0.5, Math.abs(zB - zA) - 0.18);
  }
  buildCorridorRearBay(-23.0, 1.65);
  buildCorridorRearBay(4.85, 1.75);

  // Hanging Cylindrical Washi Lanterns under corridor eave (6 evenly spaced bays)
  const corridorLanternEntries: Array<{
    pivot: THREE.Group;
    halo: THREE.Sprite;
    haloMat: THREE.SpriteMaterial;
    phase: number;
  }> = [];
  const corrLanternHoopGeom = new THREE.TorusGeometry(0.138, 0.007, 4, 14);
  corrLanternHoopGeom.rotateX(Math.PI / 2);
  [-19.85, -15.55, -11.25, -6.95, -2.65, 1.65].forEach((lz, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(15.46, 3.56, lz);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 6), matDarkTimber);
    cord.position.y = -0.14;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.036, 12), matDarkTimber);
    capTop.position.y = -0.29;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.134, 0.42, 14), matWashiLantern);
    drum.position.y = -0.51;
    attachInkOutline(drum, 0.011, 0x3b2c1d);
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.036, 12), matDarkTimber);
    capBot.position.y = -0.73;

    pivot.add(cord, capTop, drum, capBot);
    [-0.41, -0.51, -0.61].forEach((ry) => {
      const hoop = new THREE.Mesh(corrLanternHoopGeom, matDarkTimber);
      hoop.position.y = ry;
      pivot.add(hoop);
    });

    const haloMat = new THREE.SpriteMaterial({
      map: candleGlowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = -0.51;
    halo.scale.setScalar(1.05);
    pivot.add(halo);

    corridorGroup.add(pivot);
    corridorLanternEntries.push({ pivot, halo, haloMat, phase: idx * 1.15 });
  });

  const corrLanternLightN = new THREE.PointLight(0xffb558, 0, 16, 1.6);
  corrLanternLightN.position.set(16.6, 2.75, -15.5);
  const corrLanternLightS = new THREE.PointLight(0xffb558, 0, 16, 1.6);
  corrLanternLightS.position.set(16.6, 2.75, -2.5);
  scene.add(corrLanternLightN, corrLanternLightS);

  // Swaying Short Cream & Indigo Noren Curtains (米白与靛青短款暖帘) along lakeside eave
  const corrNorenCreamTex = createCorridorNorenTexture(maxAnisotropy, 'cream');
  const corrNorenIndigoTex = createCorridorNorenTexture(maxAnisotropy, 'indigo');
  const matCorrNorenCream = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: corrNorenCreamTex,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });
  const matCorrNorenIndigo = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: corrNorenIndigoTex,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });
  const corridorNorenPivots: Array<{ pivot: THREE.Group; phase: number }> = [];
  const corrNorenPanelGeom = new THREE.PlaneGeometry(0.56, 0.56);
  corrNorenPanelGeom.translate(0, -0.28, 0);

  [-17.7, -13.4, -9.1, -4.8, -0.5].forEach((nz, bayIdx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.88, 8), matCorridorBambooSlat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(15.16, 3.55, nz);
    corridorGroup.add(rod);

    for (let p = 0; p < 3; p++) {
      const mat = (bayIdx + p) % 2 === 0 ? matCorrNorenCream : matCorrNorenIndigo;
      const pivot = new THREE.Group();
      pivot.position.set(15.16, 3.54, nz + (p - 1) * 0.6);
      const panel = new THREE.Mesh(corrNorenPanelGeom, mat);
      panel.rotation.y = Math.PI / 2;
      pivot.add(panel);
      corridorGroup.add(pivot);
      corridorNorenPivots.push({ pivot, phase: bayIdx * 0.9 + p * 0.55 });
    }
  });

  // Row of 5 Edo-furin Glass Wind Chimes along the Lakeside Wooden Corridor outer front eaves (x = 14.62, y = 3.10)
  const corridorChimeRail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 18.4, 8), matBamboo);
  corridorChimeRail.rotation.x = Math.PI / 2;
  corridorChimeRail.position.set(14.62, 3.10, -7.85);
  corridorGroup.add(corridorChimeRail);
  [-16.8, -12.2, -7.85, -3.5, 0.9].forEach((tz) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.032), matDarkTimber);
    bracket.position.set(14.62, 3.15, tz);
    corridorGroup.add(bracket);
  });
  CORRIDOR_CHIME_POSITIONS.forEach((wc, idx) => {
    addGlassWindChime(
      wc,
      WIND_CHIME_POSITIONS.length + COURTYARD_CHIME_POSITIONS.length + idx,
      corridorGroup,
      wc.x,
      wc.y,
      wc.z,
      1.0,
    );
  });

  // 8 Red Zabuton Cushions + 4 Low Hinoki Tea Tables (Tea, Matcha, Sanshoku Dango & Sake)
  const matCeramic = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.35, metalness: 0.06 });
  const matCeladon = new THREE.MeshToonMaterial({ color: 0x8bb6a0, gradientMap: toonGrad });
  const matMatchaLiquid = new THREE.MeshToonMaterial({ color: 0x5c8f4c, gradientMap: toonGrad });
  const matDangoPink = new THREE.MeshToonMaterial({ color: 0xf4a7b9, gradientMap: toonGrad });
  const matDangoWhite = new THREE.MeshToonMaterial({ color: 0xf9f5eb, gradientMap: toonGrad });
  const matDangoGreen = new THREE.MeshToonMaterial({ color: 0x76a667, gradientMap: toonGrad });

  SITTING_SPOTS.filter((s) => s.kind === 'cushion').forEach((spot) => {
    const zabuton = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.68), matCushion);
    zabuton.position.set(spot.x, 0.595, spot.z);
    zabuton.userData = { interactType: 'sit', spotId: spot.id };
    corridorGroup.add(zabuton);
    sittingHitboxes.push(zabuton);
  });

  CORRIDOR_TEA_TABLE_POSITIONS.forEach((tbl) => {
    const tg = new THREE.Group();
    tg.position.set(tbl.x, 0.55, tbl.z);

    const top = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.84), matHinoki);
    top.position.y = 0.225;
    attachInkOutline(top, 0.009, 0x3b2a1e);
    tg.add(top);

    [
      [-0.23, -0.35],
      [0.23, -0.35],
      [-0.23, 0.35],
      [0.23, 0.35],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.21, 0.055), matDarkTimber);
      leg.position.set(lx, 0.105, lz);
      tg.add(leg);
    });

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.64), matDarkTimber);
    tray.position.set(0, 0.258, 0);
    tg.add(tray);

    // Celadon teapot (青瓷茶壶)
    const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), matCeladon);
    potBody.scale.set(1, 0.82, 1);
    potBody.position.set(0.04, 0.315, -0.14);
    const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), matCeladon);
    potLid.position.set(0.04, 0.376, -0.14);
    const potSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.065, 8), matCeladon);
    potSpout.position.set(-0.025, 0.328, -0.14);
    potSpout.rotation.z = Math.PI / 3;
    const potHandle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 10, Math.PI), matCeladon);
    potHandle.position.set(0.105, 0.32, -0.14);
    potHandle.rotation.z = -Math.PI / 2;
    tg.add(potBody, potLid, potSpout, potHandle);

    // 2 Matcha cups (抹茶杯)
    [
      [-0.09, -0.02],
      [0.08, 0.03],
    ].forEach(([cx, cz]) => {
      const mCup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.052, 10), matCeramic);
      mCup.position.set(cx, 0.294, cz);
      const mFill = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 10), matMatchaLiquid);
      mFill.position.set(cx, 0.317, cz);
      tg.add(mCup, mFill);
    });

    if (tbl.variant === 'dango') {
      // Ceramic plate with 2 skewers of Sanshoku Dango (三色团子)
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.018, 12), matCeramic);
      plate.position.set(-0.02, 0.277, 0.18);
      tg.add(plate);
      [-0.028, 0.028].forEach((sz) => {
        const skewer = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), matCorridorBambooSlat);
        skewer.rotation.z = Math.PI / 2;
        skewer.position.set(-0.02, 0.302, 0.18 + sz);
        tg.add(skewer);
        [
          [-0.052, matDangoPink],
          [-0.016, matDangoWhite],
          [0.02, matDangoGreen],
        ].forEach(([dx, dMat]) => {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), dMat as THREE.Material);
          ball.position.set(dx as number, 0.302, 0.18 + sz);
          tg.add(ball);
        });
      });
    } else {
      // Sake tokkuri flask & ochoko cups (清酒托盘)
      const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.052, 0.15, 10), matCeramic);
      flask.position.set(0.05, 0.343, 0.19);
      const ochokoA = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.032, 8), matCeramic);
      ochokoA.position.set(-0.05, 0.284, 0.16);
      const ochokoB = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.032, 8), matCeramic);
      ochokoB.position.set(-0.04, 0.284, 0.23);
      tg.add(flask, ochokoA, ochokoB);
    }

    corridorGroup.add(tg);
  });

  // Cozy Corridor Corner Props: Bamboo/Moss Stone Planters & Woven Towel Baskets + Wooden Buckets
  const wovenBambooTex = createWovenBambooTexture(maxAnisotropy);
  const matWovenBasket = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: wovenBambooTex,
    gradientMap: toonGrad,
  });
  const matMossCushion = new THREE.MeshToonMaterial({ color: 0x4b7b3e, gradientMap: toonGrad });
  const matFoldedTowel = new THREE.MeshToonMaterial({ color: 0xf6f1e6, gradientMap: toonGrad });

  CORRIDOR_CORNER_PROPS.forEach((prop, idx) => {
    const pg = new THREE.Group();
    pg.position.set(prop.x, 0.55, prop.z);

    if (prop.kind === 'planter') {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.24, 10), matVolcanic);
      pot.position.y = 0.12;
      attachInkOutline(pot, 0.011, 0x2d2624);
      const moss = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), matMossCushion);
      moss.scale.set(1, 0.42, 1);
      moss.position.y = 0.23;
      pg.add(pot, moss);

      // 3 slender green young bamboo shoots & leaf fronds
      [
        [-0.06, -0.04, 1.25, 0.05],
        [0.07, 0.02, 1.02, -0.06],
        [-0.01, 0.07, 0.84, 0.03],
      ].forEach(([bx, bz, bh, lean], sIdx) => {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, bh, 7), matBamboo);
        stalk.position.set(bx, 0.22 + bh * 0.5, bz);
        stalk.rotation.z = lean;
        stalk.rotation.x = (sIdx - 1) * 0.04;
        pg.add(stalk);

        for (let lf = 0; lf < 2; lf++) {
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), matBambooLeaf);
          leaf.position.set(
            bx + Math.cos(idx + sIdx * 1.7 + lf * 2.1) * 0.12,
            0.22 + bh * (0.72 + lf * 0.18),
            bz + Math.sin(idx + sIdx * 1.7 + lf * 2.1) * 0.12,
          );
          leaf.rotation.set(0.55, idx + sIdx + lf * 2.2, 0.65);
          pg.add(leaf);
        }
      });
    } else {
      // Woven bamboo towel basket filled with stacked folded white bath towels
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.24, 12), matWovenBasket);
      basket.position.set(-0.08, 0.12, 0);
      attachInkOutline(basket, 0.01, 0x3b2a19);
      const basketRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 6, 14), matCorridorBambooSlat);
      basketRim.rotation.x = Math.PI / 2;
      basketRim.position.set(-0.08, 0.24, 0);
      pg.add(basket, basketRim);

      [0, 1, 2, 3].forEach((ti) => {
        const towel = new THREE.Mesh(new THREE.BoxGeometry(0.26 - ti * 0.015, 0.045, 0.18), matFoldedTowel);
        towel.position.set(-0.08 + (ti % 2) * 0.012, 0.16 + ti * 0.046, ((ti + idx) % 2 - 0.5) * 0.02);
        towel.rotation.y = (ti - 1.5) * 0.12;
        pg.add(towel);
      });

      // Hinoki wooden bath bucket + wooden water ladle (原木小水桶 + 水瓢)
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.2, 12), matHinoki);
      bucket.position.set(0.22, 0.1, 0.12);
      attachInkOutline(bucket, 0.009, 0x38281c);
      pg.add(bucket);
      [0.055, 0.155].forEach((hy) => {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.136 + (hy - 0.1) * 0.08, 0.007, 5, 12), matDarkTimber);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0.22, hy, 0.12);
        pg.add(hoop);
      });
      const ladleCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.05, 8), matHinoki);
      ladleCup.position.set(0.21, 0.225, 0.12);
      const ladleHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.28, 6), matHinoki);
      ladleHandle.rotation.z = Math.PI / 2 - 0.18;
      ladleHandle.position.set(0.1, 0.24, 0.12);
      pg.add(ladleCup, ladleHandle);
    }

    corridorGroup.add(pg);
  });

  scene.add(corridorGroup);

  // =========================================================================
  // 6B. LAKESIDE VIEWING PLATFORM & HINOKI VINYL DJ BOOTH (山间电台 · LO-FI ONSEN)
  // =========================================================================
  const djDeckGroup = new THREE.Group();
  const djDeck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 4.4), matHinoki);
  djDeck.position.set(13.4, 0.41, 0.6);
  djDeck.receiveShadow = !isSoftwareGl;
  djDeckGroup.add(djDeck);
  walkableMeshes.push(djDeck);

  [
    [12.3, -1.3],
    [12.3, 2.5],
  ].forEach(([px, pz]) => {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.08, 8), matDarkTimber);
    piling.position.set(px, -0.82, pz);
    djDeckGroup.add(piling);
  });

  const djBooth = new THREE.Group();
  djBooth.position.set(DJ_BOOTH_POS.x, 0.548, DJ_BOOTH_POS.z);

  const djBasePlinth = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.66), matDarkTimber);
  djBasePlinth.position.set(0, 0.03, 0);
  attachInkOutline(djBasePlinth, 0.011, 0x2d221c);

  const djCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.45, 1.58), matHinoki);
  djCabinet.position.set(0, 0.285, 0);
  djCabinet.castShadow = !isSoftwareGl;
  attachInkOutline(djCabinet, 0.012, 0x382820);
  djBooth.add(djBasePlinth, djCabinet);

  // Slatted vertical Hinoki ribs on pool-facing front (-X) proud by 0.025m (zero Z-fighting)
  for (let i = -3; i <= 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.41, 0.11), matDarkTimber);
    slat.position.set(-0.305, 0.285, i * 0.215);
    djBooth.add(slat);
  }

  const djCounterTop = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 1.76), matHinoki);
  djCounterTop.position.set(0, 0.535, 0);
  djCounterTop.castShadow = !isSoftwareGl;
  attachInkOutline(djCounterTop, 0.012, 0x382820);
  djBooth.add(djCounterTop);

  // Two Retro Vinyl Turntables (left z = -0.52, right z = +0.52)
  const vinylTexL = createVinylRecordTexture(maxAnisotropy, '#d8765c');
  const vinylTexR = createVinylRecordTexture(maxAnisotropy, '#65889c');
  const matVinylL = new THREE.MeshToonMaterial({ color: 0xffffff, map: vinylTexL, gradientMap: toonGrad });
  const matVinylR = new THREE.MeshToonMaterial({ color: 0xffffff, map: vinylTexR, gradientMap: toonGrad });

  const buildTurntable = (tz: number, matVinyl: THREE.MeshToonMaterial): THREE.Group => {
    const tt = new THREE.Group();
    tt.position.set(0.02, 0.56, tz);

    const ttPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.04, 0.44), matDarkTimber);
    ttPlinth.position.y = 0.02;
    attachInkOutline(ttPlinth, 0.008, 0x261d18);

    const platterRing = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.014, 24), matGoldTrim);
    platterRing.position.set(-0.02, 0.049, 0);

    const discSpinGroup = new THREE.Group();
    discSpinGroup.position.set(-0.02, 0.062, 0);
    const vinylMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.156, 0.008, 24), matVinyl);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.024, 8), matGoldTrim);
    spindle.position.y = 0.012;
    discSpinGroup.add(vinylMesh, spindle);

    // Tonearm post & angled tonearm resting above vinyl rim
    const toneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.036, 10), matBronze);
    toneBase.position.set(0.13, 0.058, 0.16);
    const toneArm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.21, 6), matGoldTrim);
    toneArm.rotation.z = Math.PI / 2;
    toneArm.rotation.y = 0.52;
    toneArm.position.set(0.04, 0.076, 0.105);
    const headShell = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.018), matDarkTimber);
    headShell.position.set(-0.045, 0.072, 0.058);
    headShell.rotation.y = 0.52;

    tt.add(ttPlinth, platterRing, discSpinGroup, toneBase, toneArm, headShell);
    djBooth.add(tt);
    return discSpinGroup;
  };

  const vinylSpinL = buildTurntable(-0.52, matVinylL);
  const vinylSpinR = buildTurntable(0.52, matVinylR);

  // Retro Analog Mixer with Soft Warm Amber Dial Scale (zero club neon)
  const mixerGroup = new THREE.Group();
  mixerGroup.position.set(0.02, 0.56, 0.0);
  const mixerBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.046, 0.34), matDarkTimber);
  mixerBody.position.y = 0.023;
  attachInkOutline(mixerBody, 0.008, 0x261d18);

  const matAmberDial = new THREE.MeshToonMaterial({
    color: 0xffd788,
    emissive: new THREE.Color(0xffb140),
    emissiveIntensity: 0.42,
    gradientMap: toonGrad,
  });
  const dialFace = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.24), matAmberDial);
  dialFace.position.set(-0.105, 0.054, 0);
  dialFace.rotation.z = -0.34;
  attachInkOutline(dialFace, 0.005, 0x3b281a);

  for (let k = -1; k <= 1; k++) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.02, 10), matGoldTrim);
    knob.position.set(-0.015, 0.054, k * 0.085);
    mixerGroup.add(knob);
  }
  const faderTrack = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.16), matBronze);
  faderTrack.position.set(0.095, 0.050, 0);
  const faderCap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.028), matGoldTrim);
  faderCap.position.set(0.095, 0.058, 0.02);

  mixerGroup.add(mixerBody, dialFace, faderTrack, faderCap);

  // Miniature Hinoki Wooden DJ Screen perched above the mixer (小木屏)
  const djScreenRes = createDjScreenResources(maxAnisotropy);
  const djScreenStand = new THREE.Group();
  djScreenStand.position.set(-0.14, 0.14, 0);
  djScreenStand.rotation.z = -0.22;
  const screenPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.08, 8), matDarkTimber);
  screenPillar.position.y = -0.07;
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.175, 0.285), matDarkTimber);
  attachInkOutline(screenFrame, 0.006, 0x261d18);
  const matDjScreen = new THREE.MeshBasicMaterial({ map: djScreenRes.texture });
  const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.145), matDjScreen);
  screenFace.position.set(0.018, 0, 0);
  screenFace.rotation.y = Math.PI / 2;
  // Subtle matching glowing readout facing the pool side too
  const screenBackFace = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.135), matDjScreen);
  screenBackFace.position.set(-0.018, 0, 0);
  screenBackFace.rotation.y = -Math.PI / 2;
  djScreenStand.add(screenPillar, screenFrame, screenFace, screenBackFace);
  mixerGroup.add(djScreenStand);

  djBooth.add(mixerGroup);

  // Hanging Warm Yellow Washi Lantern on Booth North-West Corner
  const lanternPole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 0.06), matDarkTimber);
  lanternPole.position.set(-0.27, 0.62, -0.78);
  const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.05), matDarkTimber);
  lanternArm.position.set(-0.36, 1.22, -0.78);
  const djLanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), matDarkTimber);
  djLanternCord.position.set(-0.44, 1.14, -0.78);
  const djLanternCapT = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.125, 0.03, 12), matDarkTimber);
  djLanternCapT.position.set(-0.44, 1.09, -0.78);
  const djLanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.28, 12), matWashiLantern);
  djLanternBody.position.set(-0.44, 0.94, -0.78);
  attachInkOutline(djLanternBody, 0.008, 0x3b2a1e);
  const djLanternCapB = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.09, 0.03, 12), matDarkTimber);
  djLanternCapB.position.set(-0.44, 0.79, -0.78);
  const djLanternHalo = new THREE.Mesh(lanternHaloGeom, lanternHaloMat);
  djLanternHalo.position.set(-0.44, 0.94, -0.78);
  djLanternHalo.scale.setScalar(0.72);
  djBooth.add(lanternPole, lanternArm, djLanternCord, djLanternCapT, djLanternBody, djLanternCapB, djLanternHalo);

  const djLight = new THREE.PointLight(0xffb558, 0.85, 8.5, 1.8);
  djLight.position.set(DJ_BOOTH_POS.x - 0.44, 1.50, DJ_BOOTH_POS.z - 0.78);
  scene.add(djLight);

  // Small Wooden Easel Signboard: 山间电台 · LO-FI ONSEN (compact height beside south corner)
  const djSignGroup = new THREE.Group();
  djSignGroup.position.set(-0.22, 0, 1.14);
  djSignGroup.rotation.y = -Math.PI * 0.28;
  [-0.19, 0.19].forEach((sx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), matDarkTimber);
    leg.position.set(sx, 0.28, 0);
    djSignGroup.add(leg);
  });
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.30, 0.042), matDarkTimber);
  signBack.position.set(0, 0.44, 0);
  attachInkOutline(signBack, 0.008, 0x2a1e16);
  const djSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.53, 0.26),
    new THREE.MeshStandardMaterial({ map: createDjSignTexture(maxAnisotropy), roughness: 0.75 }),
  );
  djSignFace.position.set(0, 0.44, 0.024);
  djSignGroup.add(signBack, djSignFace);
  djBooth.add(djSignGroup);

  // Stacked Vinyl Record Sleeves in a Hinoki Crate on the visible north side beside the booth
  const sleeveCrate = new THREE.Group();
  sleeveCrate.position.set(-0.08, 0, -1.16);
  sleeveCrate.rotation.y = 0.22;
  const crateBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.30), matDarkTimber);
  crateBase.position.y = 0.045;
  attachInkOutline(crateBase, 0.008, 0x2a1e16);
  sleeveCrate.add(crateBase);

  const sleeveHexes = [0xd67c5c, 0x3b5978, 0xe8d5b7, 0x5f7d58];
  sleeveHexes.forEach((hex, idx) => {
    const sleeveMat = new THREE.MeshToonMaterial({ color: hex, gradientMap: toonGrad });
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.022), sleeveMat);
    sleeve.position.set(0.0, 0.205, -0.06 + idx * 0.042);
    sleeve.rotation.x = -0.16 + idx * 0.03;
    sleeve.rotation.z = (idx - 1.5) * 0.04;
    attachInkOutline(sleeve, 0.006, 0x2c221d);
    sleeveCrate.add(sleeve);
  });
  djBooth.add(sleeveCrate);

  const djBoothHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.35, 2.35),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  djBoothHitbox.position.set(0.08, 0.68, 0.08);
  djBoothHitbox.userData = { interactType: 'dj_booth' };
  djBooth.add(djBoothHitbox);

  djDeckGroup.add(djBooth);
  scene.add(djDeckGroup);

  // North Stone Staircase (-21.8 to -27.5) & Temple Terrace
  for (let ns = 0; ns < 12; ns++) {
    const t = ns / 11;
    const step = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.32, 0.62), matFlagstone);
    step.position.set(0, 0.35 + t * 2.85, -21.8 - t * 5.7);
    scene.add(step);
    walkableMeshes.push(step);
  }

  // Mountaintop Viewing Zen Hall / Teahouse (山顶观景禅堂 / 茶寮) at (-3.0, 3.2, -39.0)
  const templeHall = new THREE.Group();
  templeHall.position.set(TEMPLE_HEARTH_POS.x, 3.2, TEMPLE_HEARTH_POS.z);

  const matTatami = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: tatamiTex,
    gradientMap: toonGrad,
  });
  const matZabutonStraw = new THREE.MeshToonMaterial({
    color: 0xc29864,
    gradientMap: toonGrad,
  });
  const matZabutonRim = new THREE.MeshToonMaterial({
    color: 0x3b5242,
    gradientMap: toonGrad,
  });
  const matCastIron = new THREE.MeshToonMaterial({
    color: 0x2b2d30,
    gradientMap: toonGrad,
  });
  const matAshBed = new THREE.MeshToonMaterial({
    color: 0x6f6c68,
    gradientMap: toonGrad,
  });
  const matEmberGlow = new THREE.MeshBasicMaterial({
    color: 0xff6e2e,
  });
  const matGlassChime = new THREE.MeshToonMaterial({
    color: 0x9cd4cf,
    gradientMap: toonGrad,
    transparent: true,
    opacity: 0.85,
  });
  const matTanzaku = new THREE.MeshToonMaterial({
    color: 0xd9564a,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });

  // 1. Sub-plinth & Raised Wooden Engawa Viewing Veranda (x in [-10.8, 4.8], z in [-45.2, -32.2])
  const hallPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.16, 13.2), matFlagstone);
  hallPlinth.position.set(0, 0.015, 0.3);
  hallPlinth.receiveShadow = !isSoftwareGl;
  templeHall.add(hallPlinth);

  const engawaDeck = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.24, 13.0), matHinoki);
  engawaDeck.position.set(0, 0.23, 0.3);
  engawaDeck.receiveShadow = !isSoftwareGl;
  templeHall.add(engawaDeck);
  walkableMeshes.push(engawaDeck);
  cameraOcclusionMeshes.push(engawaDeck);

  // Front entrance wooden steps (x in [-5.2, -0.8], z from -32.2 to -30.7)
  for (let st = 0; st < 3; st++) {
    const t = st / 2;
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.56), matHinoki);
    step.position.set(0, 0.07 + t * 0.22, 7.95 - t * 0.52);
    templeHall.add(step);
    walkableMeshes.push(step);
  }
  // East side steps facing Bell Tower (x from 4.8 to 5.9, z in [-39.9, -37.5])
  for (let st = 0; st < 2; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 2.4), matHinoki);
    step.position.set(8.6 - st * 0.52, 0.09 + st * 0.16, 0.3);
    templeHall.add(step);
    walkableMeshes.push(step);
  }

  // Engawa Perimeter Wooden Railings (木栏杆)
  function addEngawaRailing(x0: number, z0: number, x1: number, z1: number): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const railGroup = new THREE.Group();
    railGroup.position.set((x0 + x1) * 0.5, 0.35, (z0 + z1) * 0.5);
    railGroup.rotation.y = angle;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, len + 0.1), matDarkTimber);
    topRail.position.y = 0.74;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, len), matHinoki);
    midRail.position.y = 0.40;
    attachInkOutline(topRail, 0.009, 0x261e1a);
    railGroup.add(topRail, midRail);

    const postCount = Math.max(2, Math.round(len / 1.8) + 1);
    for (let i = 0; i < postCount; i++) {
      const pz = -len * 0.5 + (i / (postCount - 1)) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.1), matDarkTimber);
      post.position.set(0, 0.39, pz);
      railGroup.add(post);
    }
    templeHall.add(railGroup);
  }

  addEngawaRailing(-7.7, -6.1, -7.7, 6.7); // West railing
  addEngawaRailing(-7.7, -6.1, 7.7, -6.1); // Rear North railing
  addEngawaRailing(7.7, -6.1, 7.7, -0.95); // East railing (North half)
  addEngawaRailing(7.7, 1.45, 7.7, 6.7); // East railing (South half)
  addEngawaRailing(-7.7, 6.7, -2.2, 6.7); // Front South-West railing
  addEngawaRailing(2.2, 6.7, 7.7, 6.7); // Front South-East scenic overlook railing

  // Veranda corner & entrance roof support columns (extending cleanly from y = 0.35 to 3.75)
  const verandaPillars: Array<[number, number]> = [
    [-7.65, -6.05],
    [7.65, -6.05],
    [-7.65, 6.65],
    [7.65, 6.65],
    [-2.2, 6.65],
    [2.2, 6.65],
  ];
  verandaPillars.forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 3.45, 10), matDarkTimber);
    col.position.set(px, 2.06, pz);
    col.castShadow = !isSoftwareGl;
    templeHall.add(col);
  });

  // 2. Interior Tatami Floor (11.2m x 8.4m at local y = 0.40 => world y = 3.60)
  const tatamiFloor = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.05, 8.4), matTatami);
  tatamiFloor.position.set(0, 0.375, 0.2);
  tatamiFloor.receiveShadow = !isSoftwareGl;
  templeHall.add(tatamiFloor);
  walkableMeshes.push(tatamiFloor);
  cameraOcclusionMeshes.push(tatamiFloor);

  // 3. Teahouse Timber Framing, Translucent Shoji Walls & Clickable Front Sliding Shoji Doors
  function addFramedWallSection(
    cx: number,
    cz: number,
    length: number,
    rotY: number,
    fullWall = false,
  ): void {
    const wg = new THREE.Group();
    wg.position.set(cx, 0.4, cz);
    wg.rotation.y = rotY;

    // Bottom dark timber dado (wainscot)
    const dado = new THREE.Mesh(new THREE.BoxGeometry(length, 0.85, 0.16), matDarkTimber);
    dado.position.y = 0.425;
    // Upper lintel beam
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(length, 0.32, 0.18), matDarkTimber);
    topBeam.position.y = 3.19;
    // Translucent shoji screen section above dado
    const shojiScreen = new THREE.Mesh(
      new THREE.BoxGeometry(length - 0.16, 2.15, 0.07),
      fullWall ? matShojiPaper : matShojiPaper,
    );
    shojiScreen.position.y = 1.94;
    wg.add(dado, topBeam, shojiScreen);
    cameraOcclusionMeshes.push(dado, topBeam, shojiScreen);

    const mullionCount = Math.max(2, Math.round(length / 1.1));
    for (let i = 1; i < mullionCount; i++) {
      const mx = -length * 0.5 + (i * length) / mullionCount;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.11), matDarkTimber);
      bar.position.set(mx, 1.94, 0);
      wg.add(bar);
    }
    for (let j = 1; j <= 3; j++) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(length - 0.12, 0.04, 0.11), matDarkTimber);
      hBar.position.set(0, 0.86 + j * 0.54, 0);
      wg.add(hBar);
    }
    templeHall.add(wg);
  }

  // West, East, Rear walls + Front flanking walls leaving [-2.6, +2.6] wide sliding doorway at local z = +4.4
  // Inset lengths by 0.26m so dado/topBeam clear corner/doorway pillars cleanly with >= 0.02m gap
  addFramedWallSection(-5.6, 0.2, 8.14, Math.PI / 2, true); // West wall (x = -8.6)
  addFramedWallSection(5.6, 0.2, 8.14, Math.PI / 2, true); // East wall (x = 2.6)
  addFramedWallSection(0, -4.0, 10.94, 0, true); // Rear wall (z = -43.0)
  addFramedWallSection(-4.1, 4.4, 2.74, 0, false); // Front-West wall
  addFramedWallSection(4.1, 4.4, 2.74, 0, false); // Front-East wall

  // Front doorway lintel & corner posts
  const frontLintel = new THREE.Mesh(new THREE.BoxGeometry(4.94, 0.36, 0.22), matDarkTimber);
  frontLintel.position.set(0, 3.55, 4.4);
  templeHall.add(frontLintel);
  cameraOcclusionMeshes.push(frontLintel);

  const roomPillars: Array<[number, number]> = [
    [-5.6, -4.0],
    [5.6, -4.0],
    [-5.6, 4.4],
    [5.6, 4.4],
    [-2.6, 4.4],
    [2.6, 4.4],
  ];
  roomPillars.forEach(([px, pz]) => {
    const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), matDarkTimber);
    pMesh.position.set(px, 2.05, pz);
    templeHall.add(pMesh);
  });

  // Two Clickable Front Sliding Shoji Doors (5.2m wide combined doorway)
  const templeShojiLeft = createShojiDoor(2.64, 2.95, 5, 5);
  templeShojiLeft.position.set(-1.31, 0.4, 4.44);
  const templeShojiRight = createShojiDoor(2.64, 2.95, 5, 5);
  templeShojiRight.position.set(1.31, 0.4, 4.38);
  templeHall.add(templeShojiLeft, templeShojiRight);

  const templeShojiHitboxL = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 3.0, 0.55),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  templeShojiHitboxL.position.set(0, 1.5, 0);
  templeShojiHitboxL.userData = { interactType: 'temple_shoji' };
  templeShojiLeft.add(templeShojiHitboxL);

  const templeShojiHitboxR = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 3.0, 0.55),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  templeShojiHitboxR.position.set(0, 1.5, 0);
  templeShojiHitboxR.userData = { interactType: 'temple_shoji' };
  templeShojiRight.add(templeShojiHitboxR);

  // 4. Double-Tiered Tiled Temple Roof (generously overhangs the wrap-around Engawa veranda)
  const hallRoof1Geom = new THREE.ConeGeometry(11.6, 2.35, 4);
  hallRoof1Geom.rotateY(Math.PI / 4);
  const hallRoof1 = new THREE.Mesh(hallRoof1Geom, matRoofTile);
  hallRoof1.position.set(0, 4.92, 0.3);
  hallRoof1.scale.set(1.22, 1.0, 0.98);
  hallRoof1.castShadow = !isSoftwareGl;
  attachInkOutline(hallRoof1, 0.03, 0x22262e);

  const hallRoof2Geom = new THREE.ConeGeometry(6.9, 1.95, 4);
  hallRoof2Geom.rotateY(Math.PI / 4);
  const hallRoof2 = new THREE.Mesh(hallRoof2Geom, matRoofTile);
  hallRoof2.position.set(0, 6.62, 0.3);
  hallRoof2.scale.set(1.18, 1.0, 0.94);
  attachInkOutline(hallRoof2, 0.025, 0x22262e);

  const ridgeFinial = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 0.25), matGoldTrim);
  ridgeFinial.position.set(0, 7.64, 0.3);
  templeHall.add(hallRoof1, hallRoof2, ridgeFinial);
  cameraOcclusionMeshes.push(hallRoof1, hallRoof2);

  addSnowRoofCap(hallRoof1Geom, new THREE.Vector3(-3, 3.2 + 4.92, -38.7), 0, [1.22, 1.0, 0.98]);
  addSnowRoofCap(hallRoof2Geom, new THREE.Vector3(-3, 3.2 + 6.62, -38.7), 0, [1.18, 1.0, 0.94]);

  // 5. Central Japanese Sunken Hearth (日式地炉 / Irori) with Glowing Charcoal & Hanging Kettle (吊壶)
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(0, 0.4, 0);

  // Wooden ro-buchi frame (1.42m x 1.42m)
  const frameBars: Array<[number, number, number, number]> = [
    [0, -0.65, 1.42, 0.12],
    [0, 0.65, 1.42, 0.12],
    [-0.65, 0, 0.12, 1.18],
    [0.65, 0, 0.12, 1.18],
  ];
  frameBars.forEach(([fx, fz, fw, fd]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.14, fd), matDarkTimber);
    beam.position.set(fx, 0.07, fz);
    attachInkOutline(beam, 0.01, 0x1e1714);
    hearthGroup.add(beam);
  });

  // Ash bed & glowing embers
  const ashBed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.18), matAshBed);
  ashBed.position.y = 0.03;
  hearthGroup.add(ashBed);

  const emberMeshes: THREE.Mesh[] = [];
  const emberCoords: Array<[number, number, number]> = [
    [0, 0.08, 0],
    [-0.14, 0.075, 0.1],
    [0.16, 0.08, -0.09],
    [-0.08, 0.075, -0.15],
    [0.12, 0.072, 0.14],
  ];
  emberCoords.forEach(([ex, ey, ez], idx) => {
    const ember = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.08 + (idx % 2) * 0.025, 0),
      idx < 3 ? matEmberGlow : matCastIron,
    );
    ember.position.set(ex, ey, ez);
    ember.scale.set(1.2, 0.68, 1.0);
    hearthGroup.add(ember);
    if (idx < 3) emberMeshes.push(ember);
  });

  // Two charred firewood logs resting in the ash bed
  const fireLog1 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.72, 8), matDarkTimber);
  fireLog1.rotation.z = Math.PI / 2;
  fireLog1.rotation.y = 0.42;
  fireLog1.position.set(0, 0.09, 0.04);
  const fireLog2 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.64, 8), matDarkTimber);
  fireLog2.rotation.z = Math.PI / 2;
  fireLog2.rotation.y = -0.65;
  fireLog2.position.set(0.03, 0.105, -0.04);
  hearthGroup.add(fireLog1, fireLog2);

  // Jizai-kagi Bamboo Suspension Hook & Cast-Iron Hanging Kettle (吊壶 / Tetsubin)
  const hookPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 2.65, 8), matDarkTimber);
  hookPole.position.set(0, 1.94, 0);
  const fishCounterweight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.06), matHinoki);
  fishCounterweight.position.set(0.06, 1.28, 0);
  fishCounterweight.rotation.z = -0.18;
  hearthGroup.add(hookPole, fishCounterweight);

  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(0, 0.32, 0);
  const kettlePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.21, 0.08),
    new THREE.Vector2(0.20, 0.19),
    new THREE.Vector2(0.12, 0.25),
    new THREE.Vector2(0.13, 0.27),
    new THREE.Vector2(0.0, 0.27),
  ];
  const kettleBody = new THREE.Mesh(new THREE.LatheGeometry(kettlePts, 16), matCastIron);
  attachInkOutline(kettleBody, 0.011, 0x161618);
  const kettleHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.014, 6, 16, Math.PI),
    matCastIron,
  );
  kettleHandle.position.y = 0.24;
  const kettleLidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), matBronze);
  kettleLidKnob.position.y = 0.285;
  const kettleSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.16, 8), matCastIron);
  kettleSpout.position.set(0.21, 0.16, 0);
  kettleSpout.rotation.z = -0.68;
  kettleGroup.add(kettleBody, kettleHandle, kettleLidKnob, kettleSpout);
  hearthGroup.add(kettleGroup);

  // Subtle rising kettle steam wisps
  const kettleSteamMat = new THREE.MeshBasicMaterial({
    color: 0xf7f4ed,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const kettleSteamMeshes: THREE.Mesh[] = [];
  for (let s = 0; s < 4; s++) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.075 + s * 0.015, 8, 6), kettleSteamMat);
    wisp.position.set(0.04, 0.64 + s * 0.22, 0);
    hearthGroup.add(wisp);
    kettleSteamMeshes.push(wisp);
  }

  templeHall.add(hearthGroup);

  // Warm interior hearth firelight + veranda lantern
  const hearthLight = new THREE.PointLight(0xff8c42, 1.45, 13, 1.6);
  hearthLight.position.set(TEMPLE_HEARTH_POS.x, 4.35, TEMPLE_HEARTH_POS.z);
  scene.add(hearthLight);

  const verandaLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 12), matWashiLantern);
  verandaLantern.position.set(5.45, 2.95, 6.55);
  const verandaHalo = new THREE.Mesh(lanternHaloGeom, lanternHaloMat);
  verandaHalo.position.set(5.45, 2.95, 6.55);
  verandaHalo.scale.setScalar(0.95);
  templeHall.add(verandaLantern, verandaHalo);

  // 6. Scenic Overlook Viewing Plaque & Hitbox at front-right veranda edge (俯瞰山景)
  const overlookPlaque = new THREE.Group();
  overlookPlaque.position.set(
    TEMPLE_OVERLOOK_POS.x - TEMPLE_HEARTH_POS.x + 0.35,
    0.35,
    TEMPLE_OVERLOOK_POS.z - TEMPLE_HEARTH_POS.z + 0.32,
  );
  const plaquePost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.86, 8), matDarkTimber);
  plaquePost.position.y = 0.43;
  const plaqueBoard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.06), matHinoki);
  plaqueBoard.position.set(0, 0.84, 0);
  plaqueBoard.rotation.x = -0.35;
  attachInkOutline(plaqueBoard, 0.008, 0x2c221d);
  overlookPlaque.add(plaquePost, plaqueBoard);
  templeHall.add(overlookPlaque);

  const overlookHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.6, 1.5),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  overlookHitbox.position.set(
    TEMPLE_OVERLOOK_POS.x - TEMPLE_HEARTH_POS.x,
    1.1,
    TEMPLE_OVERLOOK_POS.z - TEMPLE_HEARTH_POS.z,
  );
  overlookHitbox.userData = { interactType: 'overlook' };
  templeHall.add(overlookHitbox);

  // 7. Two Swaying Eave Wind Chimes (风铃) hung beneath the mountaintop teahouse front eaves
  WIND_CHIME_POSITIONS.forEach((wcPos, idx) => {
    addGlassWindChime(
      {
        x: wcPos.x,
        y: 6.92,
        z: wcPos.z + 0.35,
        tint: idx === 0 ? 'aqua' : 'sky',
        row: 'teahouse',
      },
      idx,
      templeHall,
      wcPos.x - TEMPLE_HEARTH_POS.x,
      3.72,
      wcPos.z - TEMPLE_HEARTH_POS.z + 0.35,
      1.18,
    );
  });

  scene.add(templeHall);

  const templeLight = new THREE.PointLight(0xffb259, 0, 18, 1.6);
  templeLight.position.set(-3, 6.2, -32.2);
  scene.add(templeLight);
  lanternLights.push(templeLight);

  // 8. 6 Round Woven Zabuton Tea Cushions (蒲团坐垫) around the Sunken Hearth
  SITTING_SPOTS.filter((s) => s.kind === 'tea_cushion').forEach((spot) => {
    const cg = new THREE.Group();
    cg.position.set(spot.x, 3.605, spot.z);
    cg.rotation.y = spot.yaw;

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.41, 0.085, 18), matZabutonStraw);
    pad.position.y = 0.042;
    attachInkOutline(pad, 0.01, 0x33271e);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.022, 8, 18), matZabutonRim);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.048;

    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.35, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 0.15;
    hitbox.userData = { interactType: 'sit', spotId: spot.id };

    cg.add(pad, rim, hitbox);
    scene.add(cg);
    sittingHitboxes.push(hitbox);
  });

  // Eaves Bell Tower (飞檐钟楼) at BELL_TOWER_POS (11, -32)
  const bellTower = new THREE.Group();
  bellTower.position.set(BELL_TOWER_POS.x, 3.2, BELL_TOWER_POS.z);

  const btBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 5.2), matFlagstone);
  btBase.position.y = 0.22;
  bellTower.add(btBase);
  walkableMeshes.push(btBase);

  [
    [-1.8, -1.8],
    [1.8, -1.8],
    [-1.8, 1.8],
    [1.8, 1.8],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 4.1, 10), matDarkTimber);
    pillar.position.set(px, 2.4, pz);
    pillar.castShadow = !isSoftwareGl;
    bellTower.add(pillar);
  });

  const btRoofGeom = new THREE.ConeGeometry(4.6, 2.2, 4);
  btRoofGeom.rotateY(Math.PI / 4);
  const btRoof = new THREE.Mesh(btRoofGeom, matRoofTile);
  btRoof.position.y = 5.45;
  attachInkOutline(btRoof, 0.028, 0x22262e);
  bellTower.add(btRoof);
  cameraOcclusionMeshes.push(btRoof);
  addSnowRoofCap(btRoofGeom, new THREE.Vector3(BELL_TOWER_POS.x, 8.65, BELL_TOWER_POS.z), 0, 1.0);

  // Bonsho Bronze Temple Bell (LatheGeometry)
  const bellMesh = new THREE.Group();
  bellMesh.position.set(0, 3.9, 0);
  const bellPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, -0.05),
    new THREE.Vector2(0.56, -0.35),
    new THREE.Vector2(0.62, -1.05),
    new THREE.Vector2(0.68, -1.55),
    new THREE.Vector2(0.58, -1.55),
    new THREE.Vector2(0.50, -0.45),
    new THREE.Vector2(0.0, -0.15),
  ];
  const bonsho = new THREE.Mesh(new THREE.LatheGeometry(bellPoints, 20), matBronze);
  bonsho.castShadow = !isSoftwareGl;
  attachInkOutline(bonsho, 0.018, 0x232622);
  const bellCrown = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 16), matBronze);
  bellCrown.position.y = 0.08;
  const bellBand = new THREE.Mesh(new THREE.TorusGeometry(0.625, 0.022, 6, 24), matGoldTrim);
  bellBand.rotation.x = Math.PI / 2;
  bellBand.position.y = -1.05;
  bellMesh.add(bonsho, bellCrown, bellBand);
  bellTower.add(bellMesh);

  // Hanging Wooden Striker Log (撞木)
  const bellStriker = new THREE.Group();
  bellStriker.position.set(0, 3.6, 1.45);
  const strikerLog = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.45, 10), matHinoki);
  strikerLog.rotation.x = Math.PI / 2;
  strikerLog.position.set(0, -1.05, -0.35);
  const ropeF = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05, 6), matDarkTimber);
  ropeF.position.set(0, -0.52, 0);
  bellStriker.add(strikerLog, ropeF);
  bellTower.add(bellStriker);

  const bellHitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 2.4, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  bellHitbox.position.set(0, 2.8, 0);
  bellHitbox.userData = { interactType: 'bell' };
  bellTower.add(bellHitbox);
  scene.add(bellTower);

  // Signature Overhanging Weeping Tree (池畔大树) at (-13.5, -20.5) leaning over outdoor pool
  const heroTree = new THREE.Group();
  heroTree.position.set(-13.5, groundHeightAt(-13.5, -20.5) - 0.1, -20.5);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1.1, 2.3, 1.4),
    new THREE.Vector3(3.1, 4.2, 3.0),
    new THREE.Vector3(5.6, 4.9, 4.2),
  ]);
  const trunkMesh = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 0.42, 8, false), matDarkTimber);
  trunkMesh.castShadow = !isSoftwareGl;
  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.2, 3.4, 2.2),
    new THREE.Vector3(1.0, 5.2, 0.4),
    new THREE.Vector3(-0.2, 6.2, -0.8),
  ]);
  const branchMesh = new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 10, 0.24, 7, false), matDarkTimber);
  heroTree.add(trunkMesh, branchMesh);

  const canopySpots: Array<[number, number, number, number]> = [
    [5.6, 5.1, 4.2, 2.6],
    [3.8, 5.6, 3.2, 2.4],
    [6.8, 4.6, 5.1, 2.0],
    [1.6, 6.1, 1.2, 2.3],
    [-0.3, 6.5, -0.8, 2.1],
    [4.4, 4.3, 5.4, 1.8],
  ];
  canopySpots.forEach(([cx, cy, cz, r]) => {
    const cluster = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), matTreeCanopy);
    cluster.position.set(cx, cy, cz);
    cluster.scale.set(1.25, 0.72, 1.15);
    cluster.castShadow = !isSoftwareGl;
    attachInkOutline(cluster, 0.025, 0x332626);
    heroTree.add(cluster);
  });
  scene.add(heroTree);

  // Additional outer grove cedar/seasonal trees
  GROVE_TREE_SPECS.forEach(({ x: tx, z: tz, scale: sc }, idx) => {
    const tg = new THREE.Group();
    tg.position.set(tx, groundHeightAt(tx, tz) - 0.1, tz);
    const tTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.42 * sc, 4.4 * sc, 7), matDarkTimber);
    tTrunk.position.y = 2.2 * sc;
    tg.add(tTrunk);

    const offsets: Array<[number, number, number, number]> = [
      [0, 5.1 * sc, 0, 2.2 * sc],
      [-1.3 * sc, 4.5 * sc, 0.9 * sc, 1.65 * sc],
      [1.3 * sc, 4.6 * sc, -0.8 * sc, 1.75 * sc],
      [0.4 * sc, 5.7 * sc, 1.0 * sc, 1.5 * sc],
    ];
    offsets.forEach(([ox, oy, oz, rad]) => {
      const tTop = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), matTreeCanopy);
      tTop.position.set(ox, oy, oz);
      tTop.scale.set(1.2, 0.72, 1.15);
      tTop.rotation.y = idx * 0.7;
      tg.add(tTop);
    });
    scene.add(tg);
  });

  // Drifting Paper Lotus Water Lantern pool meshes
  const waterLanternMeshes = new Map<
    string,
    { group: THREE.Group; hitbox: THREE.Mesh; flameMat: THREE.MeshBasicMaterial }
  >();
  const lanternHitboxes: THREE.Object3D[] = [];
  const lanternHitboxGeom = new THREE.BoxGeometry(0.55, 0.45, 0.55);
  const lanternHitboxMat = new THREE.MeshBasicMaterial({ visible: false });

  // Animation states
  let shishiTimer = 0;
  let shishiStruckThisCycle = false;
  let bellSwingEnergy = 0;
  let bellSwingPhase = 0;
  let omikujiShakeTimer = 0;
  let currentDoorOffset = 0;
  let currentTempleDoorOffset = 0;
  let lastDjScreenDrawAt = -1;
  let lastDjScreenKey = '';

  let nextBreezeAt = 2.4;
  // Seasonal Water-Surface Floaters (Sakura Petals / Summer Leaves / Autumn Maple Leaves)
  const WATER_FLOATER_COUNT = 42;
  const sakuraShape = new THREE.Shape();
  sakuraShape.moveTo(0, -0.075);
  sakuraShape.quadraticCurveTo(0.07, -0.02, 0.058, 0.055);
  sakuraShape.lineTo(0.015, 0.042);
  sakuraShape.lineTo(0, 0.072);
  sakuraShape.lineTo(-0.015, 0.042);
  sakuraShape.lineTo(-0.058, 0.055);
  sakuraShape.quadraticCurveTo(-0.07, -0.02, 0, -0.075);
  const sakuraPetalGeom = new THREE.ShapeGeometry(sakuraShape, 5);
  sakuraPetalGeom.rotateX(-Math.PI / 2);

  const bambooShape = new THREE.Shape();
  bambooShape.moveTo(-0.11, 0);
  bambooShape.quadraticCurveTo(0, 0.042, 0.11, 0);
  bambooShape.quadraticCurveTo(0, -0.042, -0.11, 0);
  const bambooLeafGeom = new THREE.ShapeGeometry(bambooShape, 5);
  bambooLeafGeom.rotateX(-Math.PI / 2);

  const mapleShape = new THREE.Shape();
  mapleShape.moveTo(0, -0.09);
  mapleShape.lineTo(0.02, -0.03);
  mapleShape.lineTo(0.085, -0.045);
  mapleShape.lineTo(0.042, 0.005);
  mapleShape.lineTo(0.095, 0.045);
  mapleShape.lineTo(0.028, 0.042);
  mapleShape.lineTo(0, 0.105);
  mapleShape.lineTo(-0.028, 0.042);
  mapleShape.lineTo(-0.095, 0.045);
  mapleShape.lineTo(-0.042, 0.005);
  mapleShape.lineTo(-0.085, -0.045);
  mapleShape.lineTo(-0.02, -0.03);
  mapleShape.closePath();
  const mapleLeafGeom = new THREE.ShapeGeometry(mapleShape, 3);
  mapleLeafGeom.rotateX(-Math.PI / 2);

  const matWaterFloater = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  });
  const waterFloaterInst = new THREE.InstancedMesh(sakuraPetalGeom, matWaterFloater, WATER_FLOATER_COUNT);
  let activeFloaterSeason: Season = 'spring';
  waterFloaterInst.frustumCulled = false;
  const waterFloaterSpecs = Array.from({ length: WATER_FLOATER_COUNT }, (_, i) => {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = 2.0 + ((i * 1.37) % 8.4);
    let fx = Math.cos(angle) * rad;
    let fz = -9.6 + Math.sin(angle) * (rad * 0.85);
    if (i >= 36) {
      fx = ((i - 36) - 2.5) * 1.4;
      fz = 4.2 + ((i % 3) - 1) * 1.4;
    }
    return {
      baseX: fx,
      baseZ: fz,
      orbitR: 0.35 + (i % 4) * 0.16,
      speed: 0.18 + (i % 5) * 0.05,
      phase: i * 0.77,
      scale: 0.85 + (i % 4) * 0.16,
    };
  });
  scene.add(waterFloaterInst);

  let breezeTurn = 0;
  const breezeQueue: Array<{ at: number; index: number }> = [];

  return {
    targets: {
      shojiLeft,
      shojiRight,
      shojiHitboxes: [shojiHitboxL, shojiHitboxR],
      templeShojiLeft,
      templeShojiRight,
      templeShojiHitboxes: [templeShojiHitboxL, templeShojiHitboxR],
      windChimeHitboxes,
      overlookHitbox,
      omikujiHitbox,
      omikujiCup,
      bellHitbox,
      bellMesh,
      bellStriker,
      djBoothHitbox,
      lanternStackHitbox,
      eggBasketHitbox,
      lanternHitboxes,
      walkableMeshes,
      sittingHitboxes,
      cameraOcclusionMeshes,
    },
    updateSignboard(count: number, maxPlayers: number, names: string[]) {
      updateSignboardCanvas(signboard.canvas, signboard.texture, count, maxPlayers, names);
    },
    triggerBellSwing() {
      bellSwingEnergy = 1.0;
      bellSwingPhase = 0;
    },
    triggerOmikujiShake() {
      omikujiShakeTimer = 0.75;
    },
    triggerDuckHop(propId: string) {
      duckHopTimers.set(propId, 0.65);
    },
    triggerWindChime(index: number) {
      const wc = windChimes[index];
      if (!wc) return;
      wc.energy = 1.0;
      // Gentle sympathetic ripple to adjacent chimes in the same wooden corridor row
      [index - 1, index + 1].forEach((nbIdx) => {
        const nb = windChimes[nbIdx];
        if (nb && nb.row === wc.row) {
          nb.energy = Math.max(nb.energy, 0.45);
        }
      });
    },
    syncWaterLanterns(lanterns: WaterLantern[], elapsed: number, djEdmParty = false) {
      const activeIds = new Set(lanterns.map((l) => l.id));
      for (const [id, entry] of waterLanternMeshes) {
        if (!activeIds.has(id)) {
          scene.remove(entry.group);
          const idx = lanternHitboxes.indexOf(entry.hitbox);
          if (idx >= 0) lanternHitboxes.splice(idx, 1);
          waterLanternMeshes.delete(id);
        }
      }

      const partyPulse = djEdmParty ? Math.pow(0.5 + 0.5 * Math.sin(elapsed * Math.PI * 4.4), 2) : 0;
      for (let i = 0; i < lanterns.length; i++) {
        const l = lanterns[i];
        let entry = waterLanternMeshes.get(l.id);
        if (!entry) {
          const { group, flameMat } = createPaperLotusMesh(true);
          const hitbox = new THREE.Mesh(lanternHitboxGeom, lanternHitboxMat);
          hitbox.position.y = 0.18;
          hitbox.userData = { interactType: 'lantern', lanternId: l.id };
          group.add(hitbox);
          scene.add(group);
          lanternHitboxes.push(hitbox);
          entry = { group, hitbox, flameMat };
          waterLanternMeshes.set(l.id, entry);
        }

        const bob = Math.sin(elapsed * (djEdmParty ? 4.4 : 2.1) + i * 1.3) * (djEdmParty ? 0.02 : 0.012);
        const flicker = (0.85 + Math.sin(elapsed * 7.5 + i * 2.4) * 0.15) * (1 + partyPulse * 0.35);
        entry.flameMat.color.setRGB(
          Math.min(1.3, 1.0 * flicker),
          Math.min(1.15, 0.81 * flicker),
          Math.min(0.85, 0.44 * flicker),
        );
        entry.group.position.set(l.x, -0.01 + bob, l.z);
        entry.group.rotation.set(
          Math.sin(elapsed * 1.4 + i) * 0.025,
          l.rotation,
          Math.cos(elapsed * 1.3 + i) * 0.025,
        );
      }
    },
    updateDynamicWorld(
      dt,
      elapsed,
      shojiOpen,
      templeShojiOpen,
      lanternFactor,
      season,
      floatingProps,
      heldProps,
      nowSec,
      djPlaying = false,
      djEdmParty = false,
      djScreenTitle = '山间电台 · 待机中',
      duskFactor = 0,
    ) {
      // 1. Shoji Sliding Doors smooth damping (both bathhouse & mountaintop teahouse)
      const targetOffset = shojiOpen ? 3.55 : 0.0;
      currentDoorOffset = THREE.MathUtils.damp(currentDoorOffset, targetOffset, 5.5, dt);
      shojiLeft.position.x = -2.11 - currentDoorOffset;
      shojiRight.position.x = 2.11 + currentDoorOffset;

      const templeTargetOffset = templeShojiOpen ? 2.45 : 0.0;
      currentTempleDoorOffset = THREE.MathUtils.damp(currentTempleDoorOffset, templeTargetOffset, 6.2, dt);
      templeShojiLeft.position.x = -1.31 - currentTempleDoorOffset;
      templeShojiRight.position.x = 1.31 + currentTempleDoorOffset;

      // 2. Lantern, Paper, Hinoki/Stone Dusk Warmth, DJ Turntable & Sunken Hearth Ember
      const edmActive = djPlaying && djEdmParty;
      const beatPulse = edmActive ? Math.pow(0.5 + 0.5 * Math.sin(elapsed * Math.PI * 4.4), 2) : 0;

      matHinoki.emissiveIntensity = duskFactor * 0.085;
      matSubmergedHinoki.emissiveIntensity = duskFactor * 0.06 + lanternFactor * 0.04;
      matFlagstone.emissiveIntensity = duskFactor * 0.055;

      matWashiLantern.emissiveIntensity = 0.25 + lanternFactor * 1.45 + beatPulse * 0.72;
      matShojiPaper.emissiveIntensity = 0.16 + lanternFactor * 0.44 + duskFactor * 0.14 + beatPulse * 0.12;
      lanternHaloMat.opacity = 0.05 + lanternFactor * 0.22 + beatPulse * 0.16;
      lanternLights.forEach((pl) => {
        pl.intensity = lanternFactor * 2.2 + beatPulse * 1.05;
      });
      const stepFlickerA = 0.86 + Math.sin(elapsed * 5.2) * 0.09 + Math.cos(elapsed * 9.8) * 0.05;
      const stepFlickerB = 0.86 + Math.sin(elapsed * 4.7 + 1.8) * 0.09 + Math.cos(elapsed * 10.6 + 0.7) * 0.05;
      matBambooLanternShell.emissiveIntensity = 0.08 + lanternFactor * 1.48 * stepFlickerA;
      southStepLanternLight.intensity = (lanternFactor * 1.85 + duskFactor * 0.45) * stepFlickerA;
      northStepLanternLight.intensity = (lanternFactor * 1.55 + duskFactor * 0.35) * stepFlickerB;
      for (let bi = 0; bi < bambooLanternEntries.length; bi++) {
        const b = bambooLanternEntries[bi];
        const f =
          0.82 +
          Math.sin(elapsed * 5.6 + b.phase) * 0.11 +
          Math.cos(elapsed * 10.9 + b.phase * 1.7) * 0.06 +
          Math.sin(elapsed * 2.3 + b.phase * 0.6) * 0.04;
        b.flame.scale.set(0.88 + f * 0.18, 1.18 + f * 0.52, 0.88 + f * 0.18);
        b.flame.rotation.z = Math.sin(elapsed * 4.4 + b.phase) * 0.14;
        b.flame.position.y = b.baseY + Math.sin(elapsed * 6.2 + b.phase) * 0.008;
        b.halo.scale.setScalar((0.68 + f * 0.24) * (0.55 + lanternFactor * 0.55));
        b.haloMat.opacity = (0.04 + lanternFactor * 0.58) * f;
      }
      indoorWarmLight.color.setHex(duskFactor > 0.25 ? 0xff9f44 : 0xffb454);
      indoorWarmLight.intensity = 1.15 + lanternFactor * 1.05 + duskFactor * 0.55;
      corrLanternLightN.intensity = (0.35 + lanternFactor * 1.95) * stepFlickerA + beatPulse * 0.55;
      corrLanternLightS.intensity = (0.35 + lanternFactor * 1.95) * stepFlickerB + beatPulse * 0.55;
      for (let ci = 0; ci < corridorLanternEntries.length; ci++) {
        const cl = corridorLanternEntries[ci];
        cl.pivot.rotation.z = Math.sin(elapsed * 1.25 + cl.phase) * 0.024;
        cl.pivot.rotation.x = Math.cos(elapsed * 0.95 + cl.phase * 1.3) * 0.016;
        const glowFlicker = 0.9 + Math.sin(elapsed * 4.2 + cl.phase) * 0.08;
        cl.haloMat.opacity = (0.06 + lanternFactor * 0.44 + beatPulse * 0.14) * glowFlicker;
      }
      for (let ws = 0; ws < warmLanternSprites.length; ws++) {
        const ls = warmLanternSprites[ws];
        const flicker = 0.91 + Math.sin(elapsed * 3.8 + ls.phase) * 0.07;
        ls.mat.opacity = (0.04 + lanternFactor * 0.42 + duskFactor * 0.12 + beatPulse * 0.14) * flicker;
        ls.sprite.scale.setScalar(ls.baseScale * (0.94 + lanternFactor * 0.18 + beatPulse * 0.1));
      }
      for (let ni = 0; ni < corridorNorenPivots.length; ni++) {
        const np = corridorNorenPivots[ni];
        np.pivot.rotation.z =
          0.025 + Math.sin(elapsed * 1.65 + np.phase) * 0.055 + Math.sin(elapsed * 2.9 + np.phase * 1.4) * 0.022;
      }
      djLight.intensity = 0.65 + lanternFactor * 1.4 + (djPlaying ? 0.35 : 0.0) + beatPulse * 0.95;
      matAmberDial.emissiveIntensity = djPlaying
        ? (edmActive ? 0.58 + beatPulse * 0.68 : 0.62 + Math.sin(elapsed * 5.0) * 0.14)
        : 0.32;

      const platterSpeed = edmActive ? 2.95 : djPlaying ? 1.85 : 0.35;
      vinylSpinL.rotation.y -= dt * platterSpeed;
      vinylSpinR.rotation.y -= dt * platterSpeed * 0.96;

      const screenKey = `${djPlaying}:${edmActive}:${djScreenTitle}`;
      if (
        screenKey !== lastDjScreenKey ||
        (djPlaying && elapsed - lastDjScreenDrawAt >= 0.1)
      ) {
        lastDjScreenKey = screenKey;
        lastDjScreenDrawAt = elapsed;
        updateDjScreenCanvas(
          djScreenRes.canvas,
          djScreenRes.texture,
          elapsed,
          djPlaying,
          edmActive,
          djScreenTitle,
        );
      }

      const emberPulse = 0.85 + Math.sin(elapsed * 5.2) * 0.12 + Math.cos(elapsed * 8.7) * 0.08;
      hearthLight.intensity = (1.3 + lanternFactor * 0.85) * emberPulse;
      emberMeshes.forEach((em, idx) => {
        const s = 0.92 + Math.sin(elapsed * 4.5 + idx * 1.7) * 0.08;
        em.scale.set(1.2 * s, 0.68 * s, 1.0 * s);
      });
      kettleGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.02;
      kettleSteamMeshes.forEach((wisp, idx) => {
        const cyc = ((elapsed * 0.42 + idx * 0.25) % 1.0);
        wisp.position.y = 0.72 + cyc * 0.85;
        wisp.position.x = 0.05 + Math.sin(elapsed * 1.8 + idx) * 0.05 * cyc;
        const sc = 0.7 + cyc * 0.9;
        wisp.scale.setScalar(sc);
      });

      // Wind Chimes: continuous organic breeze ripple + staggered wind-gust chimes
      const breezeChimeIndices: number[] = [];
      if (elapsed >= nextBreezeAt) {
        const rows: Array<WindChimeSpec['row']> = ['courtyard', 'corridor', 'teahouse'];
        const activeRow = rows[breezeTurn % rows.length];
        breezeTurn++;
        const rowIndices: number[] = [];
        for (let i = 0; i < windChimes.length; i++) {
          if (windChimes[i]?.row === activeRow) rowIndices.push(i);
        }
        // Trigger 2-3 chimes in spatial sweep order as a gust passes along the eaves
        const count = Math.min(rowIndices.length, activeRow === 'teahouse' ? 2 : 3);
        const startPos = Math.floor(((Math.sin(elapsed * 2.1) * 0.5 + 0.5) * Math.max(1, rowIndices.length - count + 1)));
        for (let k = 0; k < count; k++) {
          const ci = rowIndices[(startPos + k) % rowIndices.length];
          if (ci !== undefined) {
            breezeQueue.push({ at: elapsed + k * 0.21, index: ci });
          }
        }
        nextBreezeAt = elapsed + 5.2 + (Math.sin(elapsed * 1.7) * 0.5 + 0.5) * 3.8;
      }
      for (let qi = breezeQueue.length - 1; qi >= 0; qi--) {
        if (elapsed >= breezeQueue[qi].at) {
          const ci = breezeQueue[qi].index;
          breezeQueue.splice(qi, 1);
          const wc = windChimes[ci];
          if (wc) {
            wc.energy = Math.max(wc.energy, 0.62);
            breezeChimeIndices.push(ci);
          }
        }
      }

      windChimes.forEach((wc, idx) => {
        if (!wc) return;
        wc.energy *= Math.exp(-1.1 * dt);
        const breeze = Math.sin(elapsed * 1.75 + wc.phase) * 0.095 + Math.sin(elapsed * 3.1 + idx * 0.8) * 0.038;
        const swing = Math.sin(elapsed * 7.8 + wc.phase) * 0.34 * wc.energy;
        wc.pivot.rotation.z = breeze + swing;
        wc.pivot.rotation.x = Math.cos(elapsed * 1.45 + wc.phase) * 0.055 + swing * 0.35;
        wc.tanzaku.rotation.z = breeze * 1.55 + Math.sin(elapsed * 9.5 + wc.phase) * 0.45 * wc.energy;
      });

      // 3. Seasonal foliage & snow material colors (watercolor storybook tones)
      if (season === 'spring') {
        matTreeCanopy.color.setHex(0xf5bcc9);
        matBambooLeaf.color.setHex(0x558445);
        matSnowRoof.opacity = 0.0;
      } else if (season === 'summer') {
        matTreeCanopy.color.setHex(0x4c7c48);
        matBambooLeaf.color.setHex(0x437438);
        matSnowRoof.opacity = 0.0;
      } else if (season === 'autumn') {
        matTreeCanopy.color.setHex(0xcf5634);
        matBambooLeaf.color.setHex(0x69783e);
        matSnowRoof.opacity = 0.0;
      } else {
        matTreeCanopy.color.setHex(0xe2e8f0);
        matBambooLeaf.color.setHex(0x889c92);
        matSnowRoof.opacity = 0.92;
      }
      snowOverlayMeshes.forEach((m) => {
        m.visible = season === 'winter';
      });
      winterPropsGroup.visible = season === 'winter';

      if (season === 'winter') {
        waterFloaterInst.visible = false;
      } else {
        waterFloaterInst.visible = true;
        if (activeFloaterSeason !== season) {
          activeFloaterSeason = season;
          waterFloaterInst.geometry =
            season === 'autumn' ? mapleLeafGeom : season === 'summer' ? bambooLeafGeom : sakuraPetalGeom;
        }
        for (let fi = 0; fi < WATER_FLOATER_COUNT; fi++) {
          const sp = waterFloaterSpecs[fi];
          const fx = sp.baseX + Math.sin(elapsed * sp.speed + sp.phase) * sp.orbitR;
          const fz = sp.baseZ + Math.cos(elapsed * sp.speed * 0.85 + sp.phase) * sp.orbitR;
          const waveY =
            Math.sin(fx * 1.4 + elapsed * 1.2) * Math.cos(fz * 1.3 - elapsed * 0.9) * 0.014 + 0.012;
          dummy.position.set(fx, waveY, fz);
          dummy.rotation.set(
            Math.sin(elapsed * 1.6 + sp.phase) * 0.06,
            sp.phase + elapsed * (season === 'autumn' ? 0.16 : 0.24),
            Math.cos(elapsed * 1.4 + sp.phase) * 0.05,
          );
          if (season === 'summer') {
            dummy.scale.set(sp.scale * 1.15, 1, sp.scale * 1.15);
            cTmp.setHex(fi % 3 === 0 ? 0x5c9652 : fi % 3 === 1 ? 0x70ab60 : 0x4c8046);
          } else if (season === 'autumn') {
            dummy.scale.set(sp.scale * 1.28, 1, sp.scale * 1.28);
            cTmp.setHex(fi % 3 === 0 ? 0xd94b27 : fi % 3 === 1 ? 0xe88d2a : 0xba3628);
          } else {
            dummy.scale.set(sp.scale * 1.05, 1, sp.scale * 1.05);
            cTmp.setHex(fi % 3 === 0 ? 0xfbd5e3 : fi % 3 === 1 ? 0xf6b4cb : 0xfce6ee);
          }
          dummy.updateMatrix();
          waterFloaterInst.setMatrixAt(fi, dummy.matrix);
          waterFloaterInst.setColorAt(fi, cTmp);
        }
        waterFloaterInst.instanceMatrix.needsUpdate = true;
        if (waterFloaterInst.instanceColor) waterFloaterInst.instanceColor.needsUpdate = true;
      }

      // 4. Shishi-odoshi 6.5s cycle
      shishiTimer = (shishiTimer + dt) % 6.5;
      let shishiOdoshiStruck = false;
      if (shishiTimer < 4.7) {
        shishiStruckThisCycle = false;
        const fill = shishiTimer / 4.7;
        shishiArm.rotation.z = THREE.MathUtils.lerp(0.28, -0.05, fill);
      } else if (shishiTimer < 5.3) {
        const dump = (shishiTimer - 4.7) / 0.6;
        shishiArm.rotation.z = THREE.MathUtils.lerp(-0.05, -0.68, dump);
      } else {
        const back = Math.min(1, (shishiTimer - 5.3) / 0.35);
        shishiArm.rotation.z = THREE.MathUtils.lerp(-0.68, 0.28, back);
        if (back > 0.85 && !shishiStruckThisCycle) {
          shishiStruckThisCycle = true;
          shishiOdoshiStruck = true;
        }
      }

      // 5. Temple Bell & Striker Swing
      if (bellSwingEnergy > 0.005) {
        bellSwingPhase += dt * 4.2;
        bellStriker.rotation.x = Math.sin(bellSwingPhase) * 0.42 * bellSwingEnergy;
        bellMesh.rotation.x = Math.sin(bellSwingPhase - 0.6) * 0.065 * bellSwingEnergy;
        bellSwingEnergy *= Math.exp(-0.9 * dt);
      } else {
        bellStriker.rotation.x = 0;
        bellMesh.rotation.x = 0;
      }

      // 6. Omikuji Cup Shake
      if (omikujiShakeTimer > 0) {
        omikujiShakeTimer = Math.max(0, omikujiShakeTimer - dt);
        omikujiCup.rotation.z = Math.sin(elapsed * 38) * 0.24 * (omikujiShakeTimer / 0.75);
        omikujiCup.position.y = 1.28 + Math.abs(Math.sin(elapsed * 22)) * 0.08;
      } else {
        omikujiCup.rotation.z = 0;
        omikujiCup.position.y = 1.28;
      }

      // 7. Steaming Onsen Egg Basket bob & wisps + Floating Props (Buckets, Sake Trays, Yuzu & Ducks)
      eggBasketFloat.position.y = Math.sin(elapsed * 1.45) * 0.012;
      eggBasketFloat.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
      eggSteamWisps.forEach((wisp, idx) => {
        const cyc = (elapsed * 0.45 + idx * 0.25) % 1.0;
        wisp.position.y = 0.22 + cyc * 0.58;
        wisp.position.x = Math.sin(elapsed * 2.0 + idx * 1.4) * 0.05 * cyc;
        wisp.scale.setScalar(0.65 + cyc * 0.9);
      });

      const checkTime = nowSec ?? 0;
      for (const prop of floatingProps) {
        const m = ensureFloatingMesh(prop);
        const held = heldProps?.get(prop.id);
        const isHeld = Boolean(held && held.untilSec > checkTime);

        if (prop.kind === 'sake') {
          m.visible = true;
          const cup1 = m.userData.cup1 as THREE.Object3D | undefined;
          if (cup1) cup1.visible = !isHeld;
        } else {
          m.visible = !isHeld;
        }

        let hopY = 0;
        let hopSq = 1;
        const hopLeft = duckHopTimers.get(prop.id) ?? 0;
        if (hopLeft > 0) {
          const nextHop = Math.max(0, hopLeft - dt);
          if (nextHop <= 0) duckHopTimers.delete(prop.id);
          else duckHopTimers.set(prop.id, nextHop);
          const p = 1 - nextHop / 0.65;
          hopY = Math.sin(p * Math.PI) * 0.18;
          hopSq = 1 + Math.sin(p * Math.PI * 2) * 0.14 * (1 - p);
        }

        const bob = Math.sin(elapsed * 1.9 + prop.phase) * 0.014;
        const tilt = Math.cos(elapsed * 1.5 + prop.phase) * (prop.kind === 'duck' ? 0.055 : 0.035);
        const baseY =
          prop.kind === 'tub'
            ? -0.05
            : prop.kind === 'sake'
              ? -0.018
              : prop.kind === 'duck'
                ? -0.012
                : -0.02;
        m.position.set(prop.x, baseY + bob + hopY, prop.z);
        m.rotation.set(tilt, prop.rotation, tilt * 0.6);
        m.scale.set(1 / Math.sqrt(hopSq), hopSq, 1 / Math.sqrt(hopSq));
      }

      // 8. Mountain Hot-Spring Waterfall Stream, Plunge Foam & Swimming Koi Carp
      waterfallUniforms.uTime.value = elapsed;
      waterfallUniforms.uDuskFactor.value = duskFactor;
      waterfallUniforms.uLanternGlow.value = lanternFactor;
      splashFoamRings.forEach((ring, idx) => {
        const cyc = (elapsed * 0.72 + idx * 0.5) % 1.0;
        const sc = 0.72 + cyc * 0.95;
        ring.scale.setScalar(sc);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.42;
      });
      waterfallMistPuffs.forEach((puff, idx) => {
        const cyc = (elapsed * 0.36 + idx * 0.125) % 1.0;
        puff.position.y = 0.22 + cyc * 1.25;
        puff.position.x = ((idx % 4) - 1.5) * 0.34 + Math.sin(elapsed * 1.35 + idx) * 0.14;
        puff.scale.setScalar(0.95 + cyc * 1.35);
        puff.material.opacity = Math.sin(cyc * Math.PI) * 0.38;
        puff.material.color.setHex(duskFactor > 0.3 ? 0xffdfc4 : 0xf4faf9);
      });

      for (const koi of koiEntries) {
        const pose = computeKoiPose(koi.spec, elapsed);
        koi.root.position.set(pose.x, pose.y + 0.09, pose.z);
        koi.root.rotation.y = pose.yaw;
        koi.bodyPivot.rotation.y = -pose.tailSwing * 0.22;
        koi.tailPivot.rotation.y = pose.tailSwing;
      }

      return { shishiOdoshiStruck, breezeChimeIndices };
    },
  };
}
