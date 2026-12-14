import * as THREE from 'three';
import { YUKATA_PALETTES, type BathActionKind, type EmoteKind, type PlayerAppearance } from '../shared/protocol.ts';
import {
  createAsanohaYukataTexture,
  createContactShadowTexture,
  createSakuraYukataTexture,
} from './textures.ts';
import { attachInkOutline, getStorybookToonGradient } from './toonMaterials.ts';
import {
  computeArmVectorInBody,
  getGenderOutfitMetrics,
  solveCharacterKinematics,
} from './characterKinematics.ts';
import { computeBlushVisuals } from '../world/onsenWorld.ts';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  yukataBodyGroup: THREE.Group;
  bathBodyGroup: THREE.Group;
  shoulderTowel: THREE.Group;
  headTowel: THREE.Group;
  towelHitboxes: THREE.Object3D[];
  contactShadow: THREE.Mesh;
  updatePose: (params: {
    dt: number;
    elapsed: number;
    moving: boolean;
    isWading: boolean;
    isSitting: boolean;
    soakRest: boolean;
    teaSitting?: boolean;
    isDj?: boolean;
    djEdmParty?: boolean;
    isHandsUp?: boolean;
    isScrubbing?: boolean;
    beingScrubbed?: boolean;
    activeEmote?: EmoteKind | null;
    isTipsy: boolean;
    blushLevel?: number;
    towelOnHead: boolean;
    firstPerson: boolean;
  }) => void;
  triggerTowelGesture: () => void;
  triggerBathGesture: (kind: BathActionKind) => void;
}

const sharedShadowMat = new THREE.MeshBasicMaterial({
  map: createContactShadowTexture(),
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});

let sharedBlushTexture: THREE.CanvasTexture | null = null;
function getBlushTexture(): THREE.CanvasTexture {
  if (sharedBlushTexture) return sharedBlushTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 244, 246, 0.94)');
  grad.addColorStop(0.55, 'rgba(255, 244, 246, 0.52)');
  grad.addColorStop(1, 'rgba(255, 244, 246, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedBlushTexture = tex;
  return tex;
}

function createRoundedFoldedTowelGeometry(): THREE.ExtrudeGeometry {
  const w = 0.25;
  const d = 0.17;
  const r = 0.05;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2);
  shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r);
  shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r);
  shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.024,
    bevelThickness: 0.022,
  });
  geom.rotateX(-Math.PI / 2);
  geom.center();
  return geom;
}

function normalizeBoxUVs(geom: THREE.BufferGeometry): void {
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return;
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  if (!pos || !uv) return;
  const sizeX = Math.max(0.001, bb.max.x - bb.min.x);
  const sizeY = Math.max(0.001, bb.max.y - bb.min.y);
  const sizeZ = Math.max(0.001, bb.max.z - bb.min.z);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = ((z - bb.min.z) / sizeZ) * 0.65 + ((x - bb.min.x) / sizeX) * 0.35;
    const v = (y - bb.min.y) / sizeY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Wide draped Japanese Tamoto sleeve geometry with smoothly sloped shoulder & rounded pouch.
 */
function createTamotoSleeveGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // 2D shape: u -> +Z (trailing sleeve bag), v -> +Y (shoulder to hem)
  shape.moveTo(-0.042, 0.015);
  shape.quadraticCurveTo(-0.015, 0.042, 0.042, 0.036);
  shape.quadraticCurveTo(0.105, 0.022, 0.118, -0.068);
  shape.lineTo(0.116, -0.158);
  shape.quadraticCurveTo(0.112, -0.228, 0.040, -0.232);
  shape.lineTo(-0.014, -0.226);
  shape.quadraticCurveTo(-0.046, -0.220, -0.046, -0.175);
  shape.lineTo(-0.042, 0.015);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.016,
    bevelThickness: 0.016,
  });
  geom.translate(0, 0, -0.023);
  geom.rotateY(-Math.PI / 2);
  normalizeBoxUVs(geom);
  return geom;
}

/**
 * Rounded cropped Haori sleeve geometry for male character.
 */
function createHaoriSleeveGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.052, 0.012);
  shape.quadraticCurveTo(0.0, 0.038, 0.064, 0.022);
  shape.quadraticCurveTo(0.088, 0.005, 0.088, -0.045);
  shape.lineTo(0.086, -0.125);
  shape.quadraticCurveTo(0.082, -0.158, 0.042, -0.158);
  shape.lineTo(-0.032, -0.155);
  shape.quadraticCurveTo(-0.056, -0.150, -0.056, -0.118);
  shape.lineTo(-0.052, 0.012);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  geom.translate(0, 0, -0.028);
  geom.rotateY(-Math.PI / 2);
  normalizeBoxUVs(geom);
  return geom;
}

/**
 * Watertight cropped short Haori outer jacket shell with open front chest (-Z).
 */
function createShortHaoriGeometry(): THREE.ExtrudeGeometry {
  const outerR = 0.232;
  const innerR = 0.186;
  const openHalfAngle = 0.42;
  const startA = Math.PI / 2 + openHalfAngle;
  const endA = Math.PI * 2.5 - openHalfAngle;

  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startA, endA, false);
  shape.lineTo(Math.cos(endA) * innerR, Math.sin(endA) * innerR);
  shape.absarc(0, 0, innerR, endA, startA, true);
  shape.closePath();

  const height = 0.278;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 4,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    curveSegments: 24,
  });
  geom.rotateX(-Math.PI / 2);

  // Taper shoulders inward toward neck while keeping hem flared comfortably over yukata
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / height));
    const xzScale = THREE.MathUtils.lerp(1.0, 0.76, t);
    pos.setX(i, pos.getX(i) * xzScale);
    pos.setZ(i, pos.getZ(i) * xzScale);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.translate(0, 0.382, 0);
  return geom;
}

const sharedTowelGeom = createRoundedFoldedTowelGeometry();
const sharedTamotoGeom = createTamotoSleeveGeometry();
const sharedHaoriSleeveGeom = createHaoriSleeveGeometry();
const sharedShortHaoriGeom = createShortHaoriGeometry();

function warmEmissive(colorHex: number, warmthMix = 0.32): THREE.Color {
  return new THREE.Color(colorHex).lerp(new THREE.Color(0xffe9cf), warmthMix);
}

export function createCharacterRig(
  appearance: PlayerAppearance,
  isSelf: boolean,
  isSoftwareGl: boolean,
): CharacterRig {
  const safeGender = appearance?.gender === 'male' ? 'male' : 'female';
  const palette =
    YUKATA_PALETTES[appearance?.yukata] ??
    (safeGender === 'female' ? YUKATA_PALETTES.sakura : YUKATA_PALETTES.indigo);
  const outfit = getGenderOutfitMetrics(safeGender);
  const toonGrad = getStorybookToonGradient();

  const yukataTex =
    safeGender === 'female'
      ? createSakuraYukataTexture(palette.primary, 4)
      : createAsanohaYukataTexture(palette.primary, 4);

  const matSkin = new THREE.MeshToonMaterial({
    color: 0xf7d7c2,
    emissive: new THREE.Color(0xf7d7c2),
    emissiveIntensity: 0.09,
    gradientMap: toonGrad,
  });

  const matHair = new THREE.MeshToonMaterial({
    color: 0x3b2c27,
    emissive: warmEmissive(0x3b2c27, 0.28),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  // Textured yukata material with warm emissiveMap fill so patterns stay crisp in dusk/night
  const matYukata = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: yukataTex,
    emissive: new THREE.Color(0xfff1dc),
    emissiveMap: yukataTex,
    emissiveIntensity: 0.14,
    gradientMap: toonGrad,
  });

  const haoriColor = new THREE.Color(palette.hex).multiplyScalar(0.9);
  const matHaori = new THREE.MeshToonMaterial({
    color: haoriColor,
    emissive: warmEmissive(palette.hex, 0.35),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matCollar = new THREE.MeshToonMaterial({
    color: palette.trim,
    emissive: new THREE.Color(0xfff5e8),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matObi = new THREE.MeshToonMaterial({
    color: palette.obiHex,
    emissive: warmEmissive(palette.obiHex, 0.34),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matTowel = new THREE.MeshToonMaterial({
    color: 0xfefcf7,
    emissive: new THREE.Color(0xfff4e6),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  // Female wears pale sakura-pink high bath towel; male wears crisp white waist towel
  const bathWrapHex = safeGender === 'female' ? 0xf7cdd7 : 0xfefcf7;
  const matBathWrap = new THREE.MeshToonMaterial({
    color: bathWrapHex,
    emissive: warmEmissive(bathWrapHex, 0.35),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matTabi = new THREE.MeshToonMaterial({
    color: 0xf8f5ee,
    emissive: new THREE.Color(0xfff6eb),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matGeta = new THREE.MeshToonMaterial({
    color: 0x9c6e46,
    emissive: warmEmissive(0x9c6e46, 0.3),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const hanaoHex = safeGender === 'female' ? 0xe78ca1 : 0x263e60;
  const matHanao = new THREE.MeshToonMaterial({
    color: hanaoHex,
    emissive: warmEmissive(hanaoHex, 0.32),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matSakuraClip = new THREE.MeshToonMaterial({
    color: 0xff85a6,
    emissive: new THREE.Color(0xff9bb6),
    emissiveIntensity: 0.22,
    gradientMap: toonGrad,
  });

  const matGoldDot = new THREE.MeshToonMaterial({
    color: 0xffd75e,
    emissive: new THREE.Color(0xffd75e),
    emissiveIntensity: 0.24,
    gradientMap: toonGrad,
  });

  const matMiniHinoki = new THREE.MeshToonMaterial({
    color: 0xe8c79e,
    emissive: new THREE.Color(0xe8c79e),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });

  const matMiniHoop = new THREE.MeshToonMaterial({
    color: 0x626c5c,
    emissive: new THREE.Color(0x626c5c),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });

  const matMiniCup = new THREE.MeshToonMaterial({
    color: 0xf7f2e8,
    emissive: new THREE.Color(0xf7f2e8),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });

  const matMiniCupRim = new THREE.MeshToonMaterial({
    color: 0xb68b58,
    emissive: new THREE.Color(0xb68b58),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });

  const matMiniYuzu = new THREE.MeshToonMaterial({
    color: 0xf4b938,
    emissive: new THREE.Color(0xf4b938),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });

  const matMiniLeaf = new THREE.MeshToonMaterial({
    color: 0x4d7e42,
    emissive: new THREE.Color(0x4d7e42),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), sharedShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // =========================================================================
  // 1. CHUBBY STUBBY LEGS, WHITE TABI SOCKS (FEMALE) & 2-TOOTH WOODEN GETA
  // =========================================================================
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.095, 0.24, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.095, 0.24, 0);

  function buildChibiLeg(pivot: THREE.Group): void {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.082, 6, 12), matSkin);
    leg.position.y = -0.102;
    pivot.add(leg);

    if (safeGender === 'female') {
      // White Japanese Tabi socks covering lower ankle and rounded toes
      const tabiCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 14), matTabi);
      tabiCuff.position.y = -0.158;
      const tabiFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.058, 6, 12), matTabi);
      tabiFoot.rotation.x = Math.PI / 2;
      tabiFoot.scale.set(1.06, 1.0, 0.68);
      tabiFoot.position.set(0, -0.184, -0.022);
      attachInkOutline(tabiFoot, 0.006, 0x382e2a);
      pivot.add(tabiCuff, tabiFoot);
    } else {
      const bareFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.054, 6, 12), matSkin);
      bareFoot.rotation.x = Math.PI / 2;
      bareFoot.scale.set(1.04, 1.0, 0.66);
      bareFoot.position.set(0, -0.184, -0.022);
      pivot.add(bareFoot);
    }

    // Wooden Geta sole deck + 2 traditional wooden teeth touching y = 0.0 (local -0.24)
    const getaDeck = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.020, 0.154), matGeta);
    getaDeck.position.set(0, -0.205, -0.024);
    attachInkOutline(getaDeck, 0.007, 0x2d2422);
    pivot.add(getaDeck);

    [-0.056, 0.016].forEach((tz) => {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.024, 0.020), matGeta);
      tooth.position.set(0, -0.227, tz);
      attachInkOutline(tooth, 0.006, 0x2d2422);
      pivot.add(tooth);
    });

    // V-shaped colored Hanao strap
    [-1, 1].forEach((side) => {
      const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.072, 4, 8), matHanao);
      strap.position.set(side * 0.021, -0.187, -0.025);
      strap.rotation.x = Math.PI / 2 - 0.12;
      strap.rotation.z = side * -0.34;
      pivot.add(strap);
    });
    const toeKnot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), matHanao);
    toeKnot.position.set(0, -0.182, -0.068);
    pivot.add(toeKnot);
  }
  buildChibiLeg(leftLegPivot);
  buildChibiLeg(rightLegPivot);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // =========================================================================
  // 2. LAND YUKATA ROBE (Female Sakura + Beige Double Bow vs Male Asanoha + Short Haori)
  // =========================================================================
  const yukataBodyGroup = new THREE.Group();

  const robeProfile =
    safeGender === 'female'
      ? [
          new THREE.Vector2(0.0, 0.138),
          new THREE.Vector2(outfit.hemRadius, 0.138),
          new THREE.Vector2(0.264, 0.23),
          new THREE.Vector2(0.230, 0.36),
          new THREE.Vector2(outfit.waistRadius, 0.48),
          new THREE.Vector2(0.200, 0.58),
          new THREE.Vector2(0.148, 0.67),
          new THREE.Vector2(0.0, 0.67),
        ]
      : [
          new THREE.Vector2(0.0, 0.132),
          new THREE.Vector2(outfit.hemRadius, 0.132),
          new THREE.Vector2(0.226, 0.24),
          new THREE.Vector2(outfit.waistRadius, 0.38),
          new THREE.Vector2(0.208, 0.58),
          new THREE.Vector2(0.148, 0.67),
          new THREE.Vector2(0.0, 0.67),
        ];
  const robeGeom = new THREE.LatheGeometry(robeProfile, 26);
  const robeMesh = new THREE.Mesh(robeGeom, matYukata);
  robeMesh.castShadow = !isSoftwareGl;
  attachInkOutline(robeMesh, 0.014, 0x2a2220);
  yukataBodyGroup.add(robeMesh);

  // White Y-shaped crossed inner collar (半衿) sitting cleanly proud on chest slope
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.150, 0.024, 10, 22), matCollar);
  collarRing.rotation.x = Math.PI / 2.22;
  collarRing.position.set(0, 0.654, -0.014);
  attachInkOutline(collarRing, 0.005, 0x3b2e2a);
  yukataBodyGroup.add(collarRing);

  const collarLeft = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.168, 0.022), matCollar);
  collarLeft.position.set(-0.024, 0.590, -0.188);
  collarLeft.rotation.set(0.35, 0.14, 0.44);
  attachInkOutline(collarLeft, 0.006, 0x3b2e2a);

  const collarRight = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.168, 0.022), matCollar);
  collarRight.position.set(0.022, 0.590, -0.182);
  collarRight.rotation.set(0.35, -0.14, -0.44);
  attachInkOutline(collarRight, 0.006, 0x3b2e2a);
  yukataBodyGroup.add(collarRight, collarLeft);

  // Gender-calibrated Obi sash
  const obi = new THREE.Mesh(
    new THREE.CylinderGeometry(outfit.obiTopRadius, outfit.obiBottomRadius, outfit.obiHeight, 24),
    matObi,
  );
  obi.position.y = outfit.obiY;
  attachInkOutline(obi, 0.01, 0x2a2220);
  yukataBodyGroup.add(obi);

  if (safeGender === 'female') {
    // Delicate front Obijime cord + floral Obidome clasp bead
    const obijime = new THREE.Mesh(
      new THREE.TorusGeometry((outfit.obiTopRadius + outfit.obiBottomRadius) * 0.5 + 0.004, 0.009, 8, 24),
      matCollar,
    );
    obijime.rotation.x = Math.PI / 2;
    obijime.position.y = outfit.obiY;
    const obidome = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), matSakuraClip);
    obidome.scale.set(1.25, 0.95, 0.72);
    obidome.position.set(0, outfit.obiY, -(outfit.obiBottomRadius + 0.006));
    attachInkOutline(obidome, 0.005, 0x2a2220);
    yukataBodyGroup.add(obijime, obidome);

    // Sculpted 3D Double-Layered Back Bunko Butterfly Bow (立体双层大蝴蝶结 + 两条垂带)
    const backBow = new THREE.Group();
    backBow.position.set(0, outfit.obiY + 0.006, outfit.obiBottomRadius + 0.008);

    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), matObi);
    bowCenter.scale.set(1.22, 0.92, 0.74);
    attachInkOutline(bowCenter, 0.008, 0x2a2220);
    backBow.add(bowCenter);

    [-1, 1].forEach((side) => {
      // Lower/outer generous butterfly wing
      const outerWing = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.084, 8, 12), matObi);
      outerWing.scale.set(1.08, 1.0, 0.52);
      outerWing.position.set(side * 0.104, 0.016, 0.022);
      outerWing.rotation.z = side * -1.24;
      outerWing.rotation.y = side * -0.22;
      attachInkOutline(outerWing, 0.008, 0x2a2220);

      // Upper/inner second bow wing layer
      const innerWing = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.064, 6, 12), matObi);
      innerWing.scale.set(1.02, 1.0, 0.54);
      innerWing.position.set(side * 0.074, 0.062, 0.034);
      innerWing.rotation.z = side * -0.84;
      innerWing.rotation.y = side * -0.28;
      attachInkOutline(innerWing, 0.007, 0x2a2220);

      // Two flowing hanging ribbon tails
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.19, 0.018), matObi);
      tail.position.set(side * 0.048, -0.108, 0.022);
      tail.rotation.z = side * 0.2;
      tail.rotation.x = 0.14;
      attachInkOutline(tail, 0.007, 0x2a2220);

      backBow.add(outerWing, innerWing, tail);
    });
    yukataBodyGroup.add(backBow);
  } else {
    // Male Cropped Short Haori Outer Jacket (短款和风羽织外褂) ending cleanly above tea-brown kaku-obi
    const haoriShell = new THREE.Mesh(sharedShortHaoriGeom, matHaori);
    haoriShell.castShadow = !isSoftwareGl;
    attachInkOutline(haoriShell, 0.011, 0x1b2433);
    yukataBodyGroup.add(haoriShell);

    // Neat Haori vertical lapel trim strips framing chest opening
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.274, 0.024), matHaori);
      lapel.position.set(side * 0.082, 0.522, -0.194);
      lapel.rotation.x = 0.22;
      lapel.rotation.y = side * -0.34;
      attachInkOutline(lapel, 0.006, 0x1b2433);
      yukataBodyGroup.add(lapel);
    });

    // White Haori-Himo Chest Cord & Braided Center Knot (白色羽织纽绳结)
    const haoriCord = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.148, 10), matCollar);
    haoriCord.rotation.z = Math.PI / 2;
    haoriCord.position.set(0, 0.546, -0.204);
    const haoriKnot = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), matCollar);
    haoriKnot.scale.set(1.22, 0.88, 0.78);
    haoriKnot.position.set(0, 0.546, -0.208);
    attachInkOutline(haoriKnot, 0.005, 0x2a2220);
    yukataBodyGroup.add(haoriCord, haoriKnot);

    // Sculpted 3D Tea-Brown Kaku-Obi Back Waist Knot (立体腰结)
    const backKnotGroup = new THREE.Group();
    backKnotGroup.position.set(0, outfit.obiY, outfit.obiBottomRadius + 0.012);
    const knotBase = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.056, 0.038), matObi);
    knotBase.rotation.z = 0.14;
    attachInkOutline(knotBase, 0.007, 0x2a2220);
    const knotCross = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.092, 0.044), matObi);
    knotCross.rotation.z = -0.1;
    attachInkOutline(knotCross, 0.007, 0x2a2220);
    backKnotGroup.add(knotBase, knotCross);
    yukataBodyGroup.add(backKnotGroup);
  }
  bodyGroup.add(yukataBodyGroup);

  // =========================================================================
  // 3. ONSEN SOAKING BODY (Female Pink High Chest-Wrap vs Male White Waist Wrap)
  // =========================================================================
  const bathBodyGroup = new THREE.Group();
  const plumpTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.26, 12, 20), matSkin);
  plumpTorso.position.y = 0.47;
  attachInkOutline(plumpTorso, 0.013, 0x3b2824);

  const bathWrap = new THREE.Mesh(
    new THREE.CylinderGeometry(
      outfit.bathWrapTopRadius,
      outfit.bathWrapBottomRadius,
      outfit.bathWrapHeight,
      24,
    ),
    matBathWrap,
  );
  bathWrap.position.y = outfit.bathWrapCenterY;
  attachInkOutline(bathWrap, 0.011, 0x352e2a);

  const bathWrapRim = new THREE.Mesh(
    new THREE.TorusGeometry(outfit.bathWrapTopRadius - 0.002, 0.0155, 10, 24),
    matBathWrap,
  );
  bathWrapRim.rotation.x = Math.PI / 2;
  bathWrapRim.position.y = outfit.bathWrapTopY - 0.004;
  attachInkOutline(bathWrapRim, 0.008, 0x352e2a);

  const bathTuckKnot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), matBathWrap);
  bathTuckKnot.scale.set(1.2, 0.85, 0.7);
  bathTuckKnot.position.set(0.085, outfit.bathWrapTopY - 0.01, -(outfit.bathWrapTopRadius + 0.004));
  attachInkOutline(bathTuckKnot, 0.007, 0x352e2a);

  bathBodyGroup.add(plumpTorso, bathWrap, bathWrapRim, bathTuckKnot);
  bathBodyGroup.visible = false;
  bodyGroup.add(bathBodyGroup);

  // =========================================================================
  // 4. ARMS, WIDE KIMONO / HAORI SLEEVES & HELD INTERACTION PROPS
  // =========================================================================
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.21, 0.60, 0);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.21, 0.60, 0);

  const armSleeves: THREE.Object3D[] = [];
  function buildChibiArm(pivot: THREE.Group, isLeft: boolean): void {
    const dir = isLeft ? -1 : 1;

    if (safeGender === 'female') {
      // Wide draped Tamoto kimono sleeves with sakura texture flowing smoothly from shoulder
      const sleeveCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.075, 8, 12), matYukata);
      sleeveCap.position.set(dir * 0.022, -0.056, 0);
      sleeveCap.rotation.z = dir * 0.16;
      attachInkOutline(sleeveCap, 0.008, 0x2a2220);

      const tamotoSleeve = new THREE.Mesh(sharedTamotoGeom, matYukata);
      tamotoSleeve.position.set(dir * 0.032, -0.026, 0.0);
      tamotoSleeve.rotation.z = dir * 0.15;
      attachInkOutline(tamotoSleeve, 0.01, 0x2a2220);

      const cuffTrim = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.095, 4, 8), matCollar);
      cuffTrim.position.set(dir * 0.032, -0.115, -0.054);
      cuffTrim.rotation.z = dir * 0.15;

      armSleeves.push(sleeveCap, tamotoSleeve, cuffTrim);
      pivot.add(sleeveCap, tamotoSleeve, cuffTrim);
    } else {
      // Male Asanoha inner sleeve cuff + rounded cropped indigo Haori outer sleeve
      const innerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.135, 8, 14), matYukata);
      innerSleeve.position.set(dir * 0.036, -0.115, 0);
      innerSleeve.rotation.z = dir * 0.22;
      attachInkOutline(innerSleeve, 0.009, 0x2a2220);

      const haoriSleeve = new THREE.Mesh(sharedHaoriSleeveGeom, matHaori);
      haoriSleeve.position.set(dir * 0.036, -0.022, 0.006);
      haoriSleeve.rotation.z = dir * 0.2;
      attachInkOutline(haoriSleeve, 0.009, 0x1b2433);

      armSleeves.push(innerSleeve, haoriSleeve);
      pivot.add(innerSleeve, haoriSleeve);
    }

    const bareArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.138, 8, 14), matSkin);
    bareArm.position.set(dir * 0.035, -0.11, 0);
    bareArm.rotation.z = dir * 0.22;
    attachInkOutline(bareArm, 0.009, 0x3b2824);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 12), matSkin);
    hand.position.set(dir * 0.068, -0.23, 0);
    attachInkOutline(hand, 0.009, 0x3b2824);

    pivot.add(bareArm, hand);
  }
  buildChibiArm(leftArmPivot, true);
  buildChibiArm(rightArmPivot, false);

  // Handheld mini props shown temporarily during bath gestures
  const heldBucket = new THREE.Group();
  const miniBucketPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.098, 0),
    new THREE.Vector2(0.116, 0.112),
    new THREE.Vector2(0.098, 0.112),
    new THREE.Vector2(0.086, 0.018),
    new THREE.Vector2(0, 0.018),
  ];
  const miniBucketMesh = new THREE.Mesh(new THREE.LatheGeometry(miniBucketPts, 16), matMiniHinoki);
  attachInkOutline(miniBucketMesh, 0.008, 0x382820);
  const miniHoop = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.0075, 6, 16), matMiniHoop);
  miniHoop.rotation.x = Math.PI / 2;
  miniHoop.position.y = 0.062;
  heldBucket.add(miniBucketMesh, miniHoop);
  heldBucket.visible = false;
  bodyGroup.add(heldBucket);

  const heldSakeCup = new THREE.Group();
  heldSakeCup.rotation.order = 'ZYX';
  const miniCupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.028, 0.056, 14), matMiniCup);
  miniCupMesh.position.y = 0.028;
  attachInkOutline(miniCupMesh, 0.006, 0x382820);
  const miniCupRim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 14), matMiniCupRim);
  miniCupRim.rotation.x = Math.PI / 2;
  miniCupRim.position.y = 0.055;
  heldSakeCup.add(miniCupMesh, miniCupRim);
  heldSakeCup.position.set(0.05, -0.235, -0.02);
  heldSakeCup.visible = false;
  rightArmPivot.add(heldSakeCup);

  const heldYuzu = new THREE.Group();
  const miniYuzuMesh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), matMiniYuzu);
  miniYuzuMesh.scale.set(1.0, 0.88, 1.0);
  attachInkOutline(miniYuzuMesh, 0.008, 0x3b2c1a);
  const miniYuzuLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.054), matMiniLeaf);
  miniYuzuLeaf.position.set(0.028, 0.072, 0);
  miniYuzuLeaf.rotation.z = -0.3;
  heldYuzu.add(miniYuzuMesh, miniYuzuLeaf);
  heldYuzu.visible = false;
  bodyGroup.add(heldYuzu);

  // Hot Matcha Tea Bowl (热抹茶碗) held gently between both hands when seated at the hearth
  const heldTeaCup = new THREE.Group();
  const chawanPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.062, 0.034),
    new THREE.Vector2(0.068, 0.076),
    new THREE.Vector2(0.058, 0.076),
    new THREE.Vector2(0.052, 0.02),
    new THREE.Vector2(0.0, 0.02),
  ];
  const matChawan = new THREE.MeshToonMaterial({
    color: 0x4b423b,
    emissive: new THREE.Color(0x4b423b),
    emissiveIntensity: 0.1,
    gradientMap: toonGrad,
  });
  const matMatcha = new THREE.MeshToonMaterial({
    color: 0x6ba644,
    emissive: new THREE.Color(0x6ba644),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });
  const chawanBody = new THREE.Mesh(new THREE.LatheGeometry(chawanPts, 16), matChawan);
  attachInkOutline(chawanBody, 0.006, 0x1e1a18);
  const matchaSurface = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), matMatcha);
  matchaSurface.rotation.x = -Math.PI / 2;
  matchaSurface.position.y = 0.066;
  const teaSteamMat = new THREE.MeshBasicMaterial({
    color: 0xfbfaf6,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const teaSteamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), teaSteamMat);
    puff.position.set((i - 0.5) * 0.02, 0.09 + i * 0.03, 0);
    heldTeaCup.add(puff);
    teaSteamPuffs.push(puff);
  }
  heldTeaCup.add(chawanBody, matchaSurface);
  heldTeaCup.visible = false;
  bodyGroup.add(heldTeaCup);

  // Folded White Scrubbing Towel (白色搓澡毛巾) held in front between both hands while scrubbing
  const heldScrubTowel = new THREE.Group();
  const scrubTowelMesh = new THREE.Mesh(sharedTowelGeom, matTowel);
  scrubTowelMesh.scale.set(0.66, 0.72, 0.78);
  attachInkOutline(scrubTowelMesh, 0.008, 0x382f2a);
  heldScrubTowel.add(scrubTowelMesh);
  heldScrubTowel.visible = false;
  bodyGroup.add(heldScrubTowel);

  // Warm Steaming Onsen Egg (温泉玉子) cradled gently in front during 'egg' gesture
  const heldEgg = new THREE.Group();
  const eggShellMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 14, 12),
    new THREE.MeshToonMaterial({
      color: 0xf7efe0,
      emissive: new THREE.Color(0xffe8c6),
      emissiveIntensity: 0.16,
      gradientMap: toonGrad,
    }),
  );
  eggShellMesh.scale.set(0.92, 1.18, 0.92);
  attachInkOutline(eggShellMesh, 0.007, 0x42352b);
  heldEgg.add(eggShellMesh);
  heldEgg.visible = false;
  bodyGroup.add(heldEgg);

  bodyGroup.add(leftArmPivot, rightArmPivot);

  // Folded White Towel resting on Left Shoulder when on land
  const shoulderTowel = new THREE.Group();
  shoulderTowel.position.set(-0.18, 0.68, 0.0);
  shoulderTowel.rotation.z = 0.22;
  const stLayer = new THREE.Mesh(sharedTowelGeom, matTowel);
  stLayer.scale.set(0.62, 0.85, 0.72);
  attachInkOutline(stLayer, 0.008, 0x332b26);
  stLayer.userData = { interactType: 'towel', isSelf };
  shoulderTowel.add(stLayer);
  bodyGroup.add(shoulderTowel);

  // =========================================================================
  // 5. ROUNDED 2.2-HEAD CHIBI HEAD, HAIRSTYLES, SAKURA HAIRPIN & HEAD TOWEL
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.285, 28, 22), matSkin);
  headSphere.scale.set(1.07, 0.96, 1.0);
  headSphere.castShadow = !isSoftwareGl;
  attachInkOutline(headSphere, 0.015, 0x362622);
  headGroup.add(headSphere);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), matSkin);
    ear.position.set(side * 0.292, -0.02, 0.01);
    ear.scale.set(0.7, 1.0, 0.75);
    attachInkOutline(ear, 0.009, 0x362622);
    headGroup.add(ear);
  });

  // Base hair cap + forehead bangs
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.296, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHair,
  );
  hairCap.scale.set(1.07, 0.98, 1.02);
  hairCap.position.y = 0.02;
  hairCap.rotation.x = 0.24;
  attachInkOutline(hairCap, 0.013, 0x241c1a);
  headGroup.add(hairCap);

  [-0.12, 0, 0.12].forEach((bx, idx) => {
    const bang = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), matHair);
    bang.position.set(bx, 0.175, -0.22 + Math.abs(bx) * 0.18);
    bang.scale.set(1.05, 0.65, 0.6);
    if (idx === 1) bang.scale.set(1.25, 0.62, 0.62);
    headGroup.add(bang);
  });

  if (safeGender === 'female') {
    // Soft cheek-framing locks + back hair bob fullness
    [-1, 1].forEach((side) => {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.135, 6, 10), matHair);
      sideLock.position.set(side * 0.246, 0.005, -0.105);
      sideLock.rotation.z = side * 0.11;
      attachInkOutline(sideLock, 0.008, 0x241c1a);
      headGroup.add(sideLock);
    });

    // Twin low side-back buns (双侧低丸子头) with subtle warm hair-tie rings
    [-1, 1].forEach((side) => {
      const twinBun = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 14), matHair);
      twinBun.position.set(side * 0.242, -0.025, 0.175);
      attachInkOutline(twinBun, 0.010, 0x241c1a);

      const tieRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16), matObi);
      tieRing.position.set(side * 0.215, -0.018, 0.155);
      tieRing.rotation.y = side * 0.85;
      headGroup.add(twinBun, tieRing);
    });

    // Left-ear 5-petal pink Sakura hair ornament placed clearly outside hair & left cheek lock
    const sakuraPin = new THREE.Group();
    sakuraPin.position.set(-0.312, 0.048, -0.068);
    sakuraPin.rotation.set(-0.10, -Math.PI * 0.34, 0);
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), matSakuraClip);
      petal.scale.set(0.84, 1.35, 0.40);
      petal.position.set(Math.cos(angle) * 0.030, Math.sin(angle) * 0.030, 0);
      petal.rotation.z = angle - Math.PI / 2;
      attachInkOutline(petal, 0.0045, 0x5c2b38);
      sakuraPin.add(petal);
    }
    const sakuraCore = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), matGoldDot);
    sakuraCore.position.z = 0.009;
    sakuraPin.add(sakuraCore);
    headGroup.add(sakuraPin);
  } else {
    // Crisp short male hair: clean ear sideburns + tapered nape hair tuft
    [-1, 1].forEach((side) => {
      const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.072, 6, 10), matHair);
      sideburn.position.set(side * 0.256, 0.056, -0.055);
      headGroup.add(sideburn);
    });
    const napeTuft = new THREE.Mesh(new THREE.SphereGeometry(0.098, 14, 12), matHair);
    napeTuft.scale.set(1.24, 0.74, 0.58);
    napeTuft.position.set(0, 0.035, 0.248);
    attachInkOutline(napeTuft, 0.009, 0x241c1a);
    headGroup.add(napeTuft);
  }

  // Cute dark bean eyes (豆豆眼) & closed crescent-moon eyes (弯月牙)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1716 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const openEyesGroup = new THREE.Group();
  const closedEyesGroup = new THREE.Group();
  closedEyesGroup.visible = false;

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), eyeMat);
    eye.scale.set(0.85, 1.25, 0.48);
    eye.position.set(side * 0.09, -0.016, -0.264);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 6), glintMat);
    glint.position.set(side * 0.084, -0.006, -0.273);
    openEyesGroup.add(eye, glint);

    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.0068, 6, 14, Math.PI * 0.86),
      eyeMat,
    );
    arc.position.set(side * 0.092, -0.026, -0.272);
    arc.rotation.z = Math.PI * 0.07;
    arc.rotation.y = side * -0.22;
    closedEyesGroup.add(arc);
  });
  headGroup.add(openEyesGroup, closedEyesGroup);

  const blushMat = new THREE.MeshBasicMaterial({
    map: getBlushTexture(),
    color: new THREE.Color(0xffc4cd),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const blushes: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    const blush = new THREE.Mesh(new THREE.PlaneGeometry(0.114, 0.078), blushMat);
    blush.position.set(side * 0.153, -0.068, -0.252);
    blush.rotation.y = side * -0.42 + Math.PI;
    headGroup.add(blush);
    blushes.push(blush);
  });

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.0055, 6, 12, Math.PI * 0.85),
    eyeMat,
  );
  smile.position.set(0, -0.068, -0.28);
  smile.rotation.z = Math.PI * 1.08;
  headGroup.add(smile);

  // Pillowy Double-Folded Rounded White Towel balanced neatly atop Head
  const headTowel = new THREE.Group();
  headTowel.position.set(0, 0.292, 0.0);
  const htBottom = new THREE.Mesh(sharedTowelGeom, matTowel);
  htBottom.position.y = 0.0;
  attachInkOutline(htBottom, 0.01, 0x382f2a);
  htBottom.userData = { interactType: 'towel', isSelf };

  const htTop = new THREE.Mesh(sharedTowelGeom, matTowel);
  htTop.position.set(0, 0.044, 0.005);
  htTop.scale.set(0.94, 0.88, 0.94);
  attachInkOutline(htTop, 0.009, 0x382f2a);
  htTop.userData = { interactType: 'towel', isSelf };

  headTowel.add(htBottom, htTop);
  headTowel.visible = false;
  headGroup.add(headTowel);

  // Retro Wooden-Grain Over-Ear DJ Headphones (arched backward to leave headTowel completely unobstructed)
  const djHeadphones = new THREE.Group();
  const matWoodCup = new THREE.MeshToonMaterial({
    color: 0x8d5834,
    emissive: warmEmissive(0x8d5834, 0.25),
    emissiveIntensity: 0.14,
    gradientMap: toonGrad,
  });
  const matPadLeather = new THREE.MeshToonMaterial({
    color: 0x3b2c25,
    emissive: warmEmissive(0x3b2c25, 0.25),
    emissiveIntensity: 0.12,
    gradientMap: toonGrad,
  });
  const matBrassRim = new THREE.MeshToonMaterial({
    color: 0xd4ad6a,
    emissive: warmEmissive(0xd4ad6a, 0.25),
    emissiveIntensity: 0.14,
    gradientMap: toonGrad,
  });

  // Back-tilted headband passing cleanly behind headTowel (z ~ +0.155)
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.328, 0.017, 8, 28, Math.PI * 0.96),
    matPadLeather,
  );
  headband.position.set(0, -0.018, 0.012);
  headband.rotation.x = 0.50;
  attachInkOutline(headband, 0.007, 0x241a16);
  djHeadphones.add(headband);

  [-1, 1].forEach((side) => {
    const cupGroup = new THREE.Group();
    cupGroup.position.set(side * 0.318, -0.022, 0.012);

    const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.020, 8, 18), matPadLeather);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.x = -side * 0.014;

    const woodShell = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.038, 18), matWoodCup);
    woodShell.rotation.z = side * (-Math.PI / 2);
    woodShell.position.x = side * 0.008;
    attachInkOutline(woodShell, 0.007, 0x261a14);

    const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.007, 6, 16), matBrassRim);
    brassTrim.rotation.y = Math.PI / 2;
    brassTrim.position.x = side * 0.026;

    cupGroup.add(cushion, woodShell, brassTrim);
    djHeadphones.add(cupGroup);
  });

  djHeadphones.visible = false;
  headGroup.add(djHeadphones);

  bodyGroup.add(headGroup);

  let walkPhase = 0;
  let towelGestureTimer = 0;
  let towelBounceOffset = 0;
  let towelBounceVel = 0;
  let activeBathGesture: BathActionKind | null = null;
  let bathGestureTimer = 0;
  let bathGestureDuration = 1.0;

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    yukataBodyGroup,
    bathBodyGroup,
    shoulderTowel,
    headTowel,
    towelHitboxes: [stLayer, htBottom, htTop],
    contactShadow,
    triggerTowelGesture() {
      towelGestureTimer = 0.65;
      towelBounceVel = 0.42;
    },
    triggerBathGesture(kind: BathActionKind) {
      activeBathGesture = kind;
      if (kind === 'pour') bathGestureDuration = 1.35;
      else if (kind === 'sake') bathGestureDuration = 1.25;
      else if (kind === 'yuzu' || kind === 'egg') bathGestureDuration = 1.45;
      else bathGestureDuration = 0.72;
      bathGestureTimer = bathGestureDuration;
    },
    updatePose({
      dt,
      elapsed,
      moving,
      isWading,
      isSitting,
      soakRest,
      teaSitting,
      isDj,
      djEdmParty,
      isHandsUp,
      isScrubbing,
      beingScrubbed,
      activeEmote,
      isTipsy,
      blushLevel,
      towelOnHead,
      firstPerson,
    }) {
      const clampedDt = Math.min(dt, 0.05);

      bodyGroup.visible = !firstPerson;
      contactShadow.visible = !firstPerson && !isWading && !isSitting;
      djHeadphones.visible = Boolean(isDj);

      yukataBodyGroup.visible = !isWading;
      bathBodyGroup.visible = isWading;
      armSleeves.forEach((s) => {
        s.visible = !isWading;
      });

      let effectiveBlush = Math.max(0, Math.min(1, blushLevel ?? (soakRest ? 0.25 : 0)));
      if (isTipsy) {
        effectiveBlush = Math.max(effectiveBlush, 0.72);
      }
      if (isHandsUp) {
        effectiveBlush = Math.max(effectiveBlush, 0.65);
      }
      if (beingScrubbed || activeEmote === 'heart') {
        effectiveBlush = Math.max(effectiveBlush, 0.52);
      }
      const blushVis = computeBlushVisuals(effectiveBlush);
      blushMat.opacity = blushVis.opacity;
      blushMat.color.setHex(blushVis.colorHex);
      blushes.forEach((b) => b.scale.set(blushVis.scaleX, blushVis.scaleY, 1));

      headTowel.visible = towelOnHead;
      shoulderTowel.visible = !towelOnHead && !isWading;

      if (bathGestureTimer > 0) {
        bathGestureTimer = Math.max(0, bathGestureTimer - clampedDt);
        if (bathGestureTimer === 0) {
          activeBathGesture = null;
        }
      }
      if (towelGestureTimer > 0) {
        towelGestureTimer = Math.max(0, towelGestureTimer - clampedDt);
      }
      const gProg = activeBathGesture ? 1 - bathGestureTimer / bathGestureDuration : 0;

      const k = solveCharacterKinematics({
        elapsed,
        moving,
        isWading,
        isSitting,
        soakRest,
        teaSitting,
        isDj,
        djEdmParty,
        isHandsUp,
        isScrubbing,
        beingScrubbed,
        activeEmote,
        walkPhase,
        activeBathGesture,
        gProg,
        towelGestureTimer,
      });

      openEyesGroup.visible = !k.eyesClosed;
      closedEyesGroup.visible = k.eyesClosed;

      heldBucket.visible = activeBathGesture === 'pour';
      heldSakeCup.visible = activeBathGesture === 'sake';
      heldYuzu.visible = activeBathGesture === 'yuzu';
      heldEgg.visible = activeBathGesture === 'egg';
      heldTeaCup.visible = Boolean(teaSitting) && !activeBathGesture;
      heldScrubTowel.visible = Boolean(isScrubbing) && !moving && !isSitting && !isDj && !activeBathGesture;

      if (moving && !isSitting) {
        walkPhase += clampedDt * (isWading ? 5.0 : 9.4);
      } else {
        walkPhase = THREE.MathUtils.damp(
          walkPhase,
          Math.round(walkPhase / Math.PI) * Math.PI,
          8,
          clampedDt,
        );
      }

      const limbDamp = k.gestureWeight > 0 ? 22 : isHandsUp ? 14 : 10;
      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, k.leftLegRotX, 11, clampedDt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, k.rightLegRotX, 11, clampedDt);
      leftLegPivot.rotation.z = THREE.MathUtils.damp(leftLegPivot.rotation.z, k.leftLegRotZ, 11, clampedDt);
      rightLegPivot.rotation.z = THREE.MathUtils.damp(rightLegPivot.rotation.z, k.rightLegRotZ, 11, clampedDt);

      bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, k.bodyRotZ, 12, clampedDt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, k.bodyRotX, 8, clampedDt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, k.bodyPosY, 10, clampedDt);

      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, k.headRotX, 9, clampedDt);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, k.headRotZ, 9, clampedDt);

      const armExtendTarget = isHandsUp && !moving && !isSitting && !isDj && k.gestureWeight === 0 ? 1.48 : 1.0;
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, k.rightArmRotX, limbDamp, clampedDt);
      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, k.rightArmRotZ, limbDamp, clampedDt);
      rightArmPivot.position.y = THREE.MathUtils.damp(rightArmPivot.position.y, k.rightArmPosY, limbDamp, clampedDt);
      rightArmPivot.scale.y = THREE.MathUtils.damp(rightArmPivot.scale.y, armExtendTarget, 14, clampedDt);

      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, k.leftArmRotX, limbDamp, clampedDt);
      leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, k.leftArmRotZ, limbDamp, clampedDt);
      leftArmPivot.position.y = THREE.MathUtils.damp(leftArmPivot.position.y, k.leftArmPosY, limbDamp, clampedDt);
      leftArmPivot.scale.y = THREE.MathUtils.damp(leftArmPivot.scale.y, armExtendTarget, 14, clampedDt);

      if (activeBathGesture === 'sake') {
        heldSakeCup.rotation.set(
          -rightArmPivot.rotation.x + k.sakeCupTipX,
          0,
          -rightArmPivot.rotation.z,
        );
      } else if (activeBathGesture === 'pour' || activeBathGesture === 'yuzu' || activeBathGesture === 'egg' || teaSitting || heldScrubTowel.visible) {
        const lh = computeArmVectorInBody(
          -0.21,
          leftArmPivot.position.y,
          -0.068,
          0.23,
          leftArmPivot.rotation.x,
          leftArmPivot.rotation.z,
        );
        const rh = computeArmVectorInBody(
          0.21,
          rightArmPivot.position.y,
          0.068,
          0.23,
          rightArmPivot.rotation.x,
          rightArmPivot.rotation.z,
        );
        if (activeBathGesture === 'pour') {
          const lift = Math.sin(Math.max(0, Math.min(1, (gProg - 0.24) / 0.56)) * Math.PI);
          const midX = (lh.x + rh.x) * 0.5;
          const midY = (lh.y + rh.y) * 0.5 - 0.025;
          const midZ = (lh.z + rh.z) * 0.5 - 0.015;
          heldBucket.position.set(
            THREE.MathUtils.lerp(midX, rh.x - 0.015, lift * 0.55),
            midY,
            midZ,
          );
          heldBucket.rotation.set(k.bucketTiltX, 0, k.bucketTiltZ);
        } else if (activeBathGesture === 'yuzu') {
          heldYuzu.position.set(
            (lh.x + rh.x) * 0.5,
            (lh.y + rh.y) * 0.5 + 0.025,
            (lh.z + rh.z) * 0.5 - 0.018,
          );
          heldYuzu.rotation.y = elapsed * 0.8;
        } else if (activeBathGesture === 'egg') {
          heldEgg.position.set(
            (lh.x + rh.x) * 0.5,
            (lh.y + rh.y) * 0.5 + 0.025,
            (lh.z + rh.z) * 0.5 - 0.018,
          );
          heldEgg.rotation.y = elapsed * 0.7;
        } else if (teaSitting) {
          heldTeaCup.position.set(
            (lh.x + rh.x) * 0.5,
            (lh.y + rh.y) * 0.5 - 0.025,
            (lh.z + rh.z) * 0.5 - 0.015,
          );
          teaSteamPuffs.forEach((puff, idx) => {
            const cyc = (elapsed * 0.75 + idx * 0.5) % 1.0;
            puff.position.y = 0.075 + cyc * 0.095;
            puff.position.x = Math.sin(elapsed * 2.2 + idx) * 0.012;
            puff.scale.setScalar(0.75 + cyc * 0.65);
          });
        } else if (heldScrubTowel.visible) {
          heldScrubTowel.position.set(
            (lh.x + rh.x) * 0.5,
            (lh.y + rh.y) * 0.5,
            (lh.z + rh.z) * 0.5 - 0.024,
          );
          const tiltZ = Math.atan2(rh.y - lh.y, Math.max(0.08, rh.x - lh.x));
          heldScrubTowel.rotation.set(0.58, 0, tiltZ);
        }
      }

      const targetBounce =
        towelOnHead && !soakRest
          ? moving
            ? Math.abs(Math.sin(walkPhase)) * 0.036
            : isHandsUp
              ? Math.abs(Math.sin(elapsed * ((128 / 60) * Math.PI))) * 0.012
              : 0
          : 0;
      const force = (targetBounce - towelBounceOffset) * 150 - towelBounceVel * 14;
      towelBounceVel += force * clampedDt;
      towelBounceOffset += towelBounceVel * clampedDt;
      headTowel.position.y = 0.292 + (soakRest ? 0 : Math.max(-0.008, towelBounceOffset));
      headTowel.rotation.z =
        moving && !soakRest
          ? Math.sin(walkPhase) * 0.07
          : Math.sin(elapsed * 1.1) * (soakRest ? 0.008 : isHandsUp ? 0.012 : 0.018);
    },
  };
}
