import type { BathActionKind, EmoteKind, Gender } from '../shared/protocol.ts';

/**
 * In the character rig's local space:
 * - Eyes, rosy cheeks, smile, and toes sit on the -Z side (FACE_LOCAL_Z_SIGN = -1).
 * - Hair bun / back sits on the +Z side.
 * - By Three.js right-hand rule around +X, rotating a downward limb (0, -L, 0)
 *   by +PI/2 yields (0, 0, -L) — pointing strictly toward the face (-Z).
 */
export const FACE_LOCAL_Z_SIGN = -1;
export const FORWARD_SIGN = 1;

export const WADING_BODY_POS_Y = 0.14;
export const SOAK_REST_BODY_POS_Y = 0.11;

export interface GenderOutfitMetrics {
  gender: Gender;
  obiY: number;
  obiHeight: number;
  obiTopRadius: number;
  obiBottomRadius: number;
  hasBackBow: boolean;
  hasBunAndKanzashi: boolean;
  hemRadius: number;
  waistRadius: number;
  bathWrapTopY: number;
  bathWrapBottomY: number;
  bathWrapHeight: number;
  bathWrapCenterY: number;
  bathWrapTopRadius: number;
  bathWrapBottomRadius: number;
}

export function getGenderOutfitMetrics(gender: Gender): GenderOutfitMetrics {
  if (gender === 'female') {
    const bathWrapBottomY = 0.14;
    const bathWrapTopY = 0.588;
    const bathWrapHeight = bathWrapTopY - bathWrapBottomY;
    return {
      gender: 'female',
      // High-waisted wide obi right beneath chest
      obiY: 0.468,
      obiHeight: 0.14,
      obiTopRadius: 0.214,
      obiBottomRadius: 0.230,
      hasBackBow: true,
      hasBunAndKanzashi: true,
      // Flared bell-shaped kimono skirt hem
      hemRadius: 0.282,
      waistRadius: 0.212,
      // High chest-above (underarm) bath towel wrap leaving shoulders & collarbone exposed
      bathWrapTopY,
      bathWrapBottomY,
      bathWrapHeight,
      bathWrapCenterY: (bathWrapTopY + bathWrapBottomY) * 0.5,
      bathWrapTopRadius: 0.188,
      bathWrapBottomRadius: 0.226,
    };
  }
  const bathWrapBottomY = 0.14;
  const bathWrapTopY = 0.405;
  const bathWrapHeight = bathWrapTopY - bathWrapBottomY;
  return {
    gender: 'male',
    // Lower hip-waist narrow kaku-obi for straight male yukata cut
    obiY: 0.31,
    obiHeight: 0.085,
    obiTopRadius: 0.226,
    obiBottomRadius: 0.230,
    hasBackBow: false,
    hasBunAndKanzashi: false,
    // Straight tubular yukata cut
    hemRadius: 0.228,
    waistRadius: 0.220,
    // Waist-down bath towel wrap leaving bare chest & shoulders completely above water
    bathWrapTopY,
    bathWrapBottomY,
    bathWrapHeight,
    bathWrapCenterY: (bathWrapTopY + bathWrapBottomY) * 0.5,
    bathWrapTopRadius: 0.194,
    bathWrapBottomRadius: 0.214,
  };
}

export interface ArmKinematicsInput {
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
  walkPhase: number;
  activeBathGesture: BathActionKind | null;
  gProg: number;
  towelGestureTimer: number;
}

export interface ArmKinematicsOutput {
  bodyRotX: number;
  bodyRotZ: number;
  bodyPosY: number;
  headRotX: number;
  headRotZ: number;
  leftLegRotX: number;
  rightLegRotX: number;
  leftLegRotZ: number;
  rightLegRotZ: number;
  leftArmRotX: number;
  leftArmRotZ: number;
  leftArmPosY: number;
  rightArmRotX: number;
  rightArmRotZ: number;
  rightArmPosY: number;
  eyesClosed: boolean;
  bucketTiltZ: number;
  bucketTiltX: number;
  sakeCupTipX: number;
  gestureWeight: number;
}

function smoothStep(t: number, a: number, b: number): number {
  const u = Math.max(0, Math.min(1, (t - a) / Math.max(0.0001, b - a)));
  return u * u * (3 - 2 * u);
}

function plateau(t: number, a: number, b: number): number {
  return smoothStep(t, 0, a) * (1 - smoothStep(t, b, 1));
}

/**
 * Computes exact local coordinates (in bodyGroup space) of a hand attached at
 * `(handOffsetX, -armLength, 0)` on an arm pivot `(pivotX, pivotY, 0)` rotated
 * by Three.js Euler `'XYZ'` `(rx, 0, rz)`.
 */
export function computeArmVectorInBody(
  pivotX: number,
  pivotY: number,
  handOffsetX: number,
  armLength: number,
  rx: number,
  rz: number,
): { x: number; y: number; z: number } {
  const cosZ = Math.cos(rz);
  const sinZ = Math.sin(rz);
  const x1 = handOffsetX * cosZ - -armLength * sinZ;
  const y1 = handOffsetX * sinZ + -armLength * cosZ;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  return {
    x: pivotX + x1,
    y: pivotY + y1 * cosX,
    z: y1 * sinX,
  };
}

export function solveCharacterKinematics(input: ArmKinematicsInput): ArmKinematicsOutput {
  const {
    elapsed,
    moving,
    isWading,
    isSitting,
    soakRest,
    teaSitting = false,
    isDj = false,
    djEdmParty = false,
    isHandsUp = false,
    isScrubbing = false,
    beingScrubbed = false,
    activeEmote = null,
    walkPhase,
    activeBathGesture,
    gProg,
    towelGestureTimer,
  } = input;

  const swingAmp = moving && !isSitting ? (isWading ? 0.28 : 0.55) : 0.0;
  const legSwing = Math.sin(walkPhase) * swingAmp;

  // Legs hang -Y; FORWARD_SIGN * positive angle swings forward (-Z).
  // Cross-legged tea sitting folds both legs forward & inward over the cushion.
  const leftLegRotX = teaSitting
    ? FORWARD_SIGN * 1.44
    : isSitting
      ? FORWARD_SIGN * (soakRest ? 1.25 : 1.38)
      : FORWARD_SIGN * legSwing;
  const rightLegRotX = teaSitting
    ? FORWARD_SIGN * 1.44
    : isSitting
      ? FORWARD_SIGN * (soakRest ? 1.25 : 1.38)
      : FORWARD_SIGN * -legSwing;
  const leftLegRotZ = teaSitting ? 0.38 : isSitting && !soakRest ? 0.12 : 0.0;
  const rightLegRotZ = teaSitting ? -0.38 : isSitting && !soakRest ? -0.12 : 0.0;

  const scrubbingActive = isScrubbing && !moving && !isSitting && !isDj;
  const scrubPhase = elapsed * 8.5;
  const djGroove = isDj && !moving && !isSitting;
  const djBeat = elapsed * (djEdmParty ? 8.8 : 4.5);
  const handsUpActive = isHandsUp && !moving && !isSitting && !djGroove && !scrubbingActive;
  const emoteActive = !moving && !djGroove && !scrubbingActive && !handsUpActive ? activeEmote : null;
  const raveBeatHalfOmega = (128 / 60) * Math.PI;
  const raveBeatOmega = raveBeatHalfOmega * 2;

  // Torso lean back (+X rotation tilts shoulders toward +Z back & face up) ~13.8 deg in soakRest
  const targetWaddle = moving && !isSitting
    ? Math.sin(walkPhase) * (isWading ? 0.04 : 0.085)
    : scrubbingActive
      ? Math.cos(scrubPhase) * 0.045
      : djGroove
        ? Math.sin(djBeat) * (djEdmParty ? 0.095 : 0.055)
        : handsUpActive
          ? Math.sin(elapsed * raveBeatHalfOmega) * 0.068
          : 0.0;
  const bodyRotX = soakRest
    ? 0.24
    : scrubbingActive
      ? -0.07 + Math.sin(scrubPhase) * 0.03
      : emoteActive === 'bow'
        ? -0.34
        : 0.0;
  const walkBounce = moving && !isSitting
    ? Math.abs(Math.sin(walkPhase)) * (isWading ? 0.022 : 0.058)
    : scrubbingActive
      ? Math.abs(Math.sin(scrubPhase)) * 0.018
      : djGroove
        ? Math.abs(Math.cos(djBeat)) * (djEdmParty ? 0.032 : 0.016)
        : handsUpActive
          ? Math.abs(Math.sin(elapsed * raveBeatHalfOmega)) * (isWading ? 0.036 : 0.072)
          : 0.0;
  const bodyPosY =
    (soakRest
      ? SOAK_REST_BODY_POS_Y
      : isSitting
        ? -0.105
        : isWading
          ? WADING_BODY_POS_Y
          : 0.0) + walkBounce;

  // Head tilts back 10 deg (0.175 rad) during soakRest; gentle sip nod while drinking hot matcha; rhythmic bob when DJing or hands-up
  const teaSipWave = teaSitting ? Math.max(0, Math.sin(elapsed * 0.85)) : 0;
  let headRotX = soakRest
    ? 0.175
    : beingScrubbed
      ? 0.055
      : scrubbingActive
        ? -0.04
        : emoteActive === 'bow'
          ? -0.22
          : emoteActive === 'stretch'
            ? 0.16
            : teaSitting
              ? -0.08 * teaSipWave
              : djGroove
                ? (djEdmParty ? -0.10 + Math.sin(djBeat * 2) * 0.085 : -0.06 + Math.sin(djBeat * 2) * 0.045)
                : handsUpActive
                  ? -0.05 + Math.sin(elapsed * raveBeatOmega) * 0.045
                  : 0.0;
  const headRotZ = beingScrubbed
    ? Math.sin(elapsed * 3.1) * 0.095
    : emoteActive === 'wave' || emoteActive === 'heart'
      ? Math.sin(elapsed * 2.4) * 0.08
      : djGroove
        ? Math.sin(djBeat + 0.4) * (djEdmParty ? 0.13 : 0.085)
        : handsUpActive
          ? Math.sin(elapsed * raveBeatHalfOmega + 0.2) * 0.115
          : isWading && !moving && !soakRest
            ? Math.sin(elapsed * 1.4) * 0.035
            : 0.0;

  // Base resting / walking / sitting arms (all forward values multiplied by FORWARD_SIGN)
  // Note: for rightArmPivot (+X), +rz opens OUTWARD (+X) and -rz pulls INWARD (-X).
  //       for leftArmPivot (-X), -rz opens OUTWARD (-X) and +rz pulls INWARD (+X).
  let rightArmRotX: number;
  let leftArmRotX: number;
  let rightArmRotZ: number;
  let leftArmRotZ: number;
  let rightArmPosY = 0.6;
  let leftArmPosY = 0.6;
  let bucketTiltZ = 0;
  let bucketTiltX = 0;
  let sakeCupTipX = 0;
  let gestureWeight = 0;

  if (soakRest) {
    // Relaxed open posture: arms spread comfortably outward onto rim / buoyant in water
    rightArmRotX = FORWARD_SIGN * (0.24 + Math.sin(elapsed * 1.1) * 0.035);
    leftArmRotX = FORWARD_SIGN * (0.24 + Math.cos(elapsed * 1.1) * 0.035);
    rightArmRotZ = 0.50;
    leftArmRotZ = -0.50;
  } else if (teaSitting) {
    // Both hands cradle the warm matcha tea bowl in front of chest, lifting gently to sip
    const liftAngle = 1.24 + teaSipWave * 0.34;
    rightArmRotX = FORWARD_SIGN * liftAngle;
    leftArmRotX = FORWARD_SIGN * liftAngle;
    rightArmRotZ = -0.44;
    leftArmRotZ = 0.44;
    rightArmPosY = 0.6 + teaSipWave * 0.03;
    leftArmPosY = 0.6 + teaSipWave * 0.03;
  } else if (djGroove) {
    if (djEdmParty && Math.sin(elapsed * 1.45) > -0.15) {
      // Put Your Hands Up: both arms raised high and pumping on the 132 BPM beat
      const pump = Math.sin(elapsed * 14.0) * 0.24;
      leftArmRotX = FORWARD_SIGN * (2.72 + pump);
      rightArmRotX = FORWARD_SIGN * (2.72 + pump);
      leftArmRotZ = -0.28;
      rightArmRotZ = 0.28;
      leftArmPosY = 0.66;
      rightArmPosY = 0.66;
    } else if (djEdmParty) {
      // Fast single-hand EDM vinyl scratch while holding left earcup
      leftArmRotX = FORWARD_SIGN * (3.02 + Math.sin(djBeat) * 0.08);
      leftArmRotZ = 0.14;
      leftArmPosY = 0.71;
      rightArmRotX = FORWARD_SIGN * (1.42 + Math.sin(elapsed * 16.5) * 0.24);
      rightArmRotZ = -0.14 + Math.cos(elapsed * 8.25) * 0.18;
      rightArmPosY = 0.62;
    } else {
      // Lo-Fi groove: left hand raised cradling left headphone earcup; right hand scratches gently
      leftArmRotX = FORWARD_SIGN * (3.02 + Math.sin(djBeat) * 0.05);
      leftArmRotZ = 0.14;
      leftArmPosY = 0.71;
      rightArmRotX = FORWARD_SIGN * (1.42 + Math.sin(elapsed * 9.5) * 0.16);
      rightArmRotZ = -0.14 + Math.cos(elapsed * 4.75) * 0.14;
      rightArmPosY = 0.62;
    }
  } else if (scrubbingActive) {
    // Two-handed diagonal alternating push-pull back scrubbing strictly in front (-Z via FORWARD_SIGN)
    const push = Math.sin(scrubPhase);
    const sweep = Math.cos(scrubPhase);
    rightArmRotX = FORWARD_SIGN * (1.62 + push * 0.26);
    leftArmRotX = FORWARD_SIGN * (1.62 - push * 0.26);
    rightArmRotZ = -0.26 + sweep * 0.14;
    leftArmRotZ = 0.26 + sweep * 0.14;
    rightArmPosY = 0.63 + push * 0.045;
    leftArmPosY = 0.63 - push * 0.045;
  } else if (handsUpActive) {
    // Put Your Hands Up: both arms raised forward-upward (155°..165° via FORWARD_SIGN, never backward) pulsing at 128 BPM
    const wave = Math.sin(elapsed * raveBeatOmega) * 0.085;
    leftArmRotX = FORWARD_SIGN * (2.77 + wave);
    rightArmRotX = FORWARD_SIGN * (2.77 + wave);
    leftArmRotZ = -0.22;
    rightArmRotZ = 0.22;
    leftArmPosY = 0.78;
    rightArmPosY = 0.78;
  } else if (emoteActive === 'wave') {
    rightArmRotX = FORWARD_SIGN * 2.45;
    rightArmRotZ = 0.42 + Math.sin(elapsed * 9.5) * 0.34;
    rightArmPosY = 0.68;
    leftArmRotX = FORWARD_SIGN * 0.16;
    leftArmRotZ = -0.14;
  } else if (emoteActive === 'bow') {
    rightArmRotX = FORWARD_SIGN * 0.62;
    leftArmRotX = FORWARD_SIGN * 0.62;
    rightArmRotZ = -0.32;
    leftArmRotZ = 0.32;
  } else if (emoteActive === 'heart') {
    rightArmRotX = FORWARD_SIGN * 2.55;
    leftArmRotX = FORWARD_SIGN * 2.55;
    rightArmRotZ = -0.58;
    leftArmRotZ = 0.58;
    rightArmPosY = 0.74;
    leftArmPosY = 0.74;
  } else if (emoteActive === 'stretch') {
    const sway = Math.sin(elapsed * 3.2) * 0.08;
    rightArmRotX = FORWARD_SIGN * (2.74 + sway);
    leftArmRotX = FORWARD_SIGN * (2.74 + sway);
    rightArmRotZ = 0.18;
    leftArmRotZ = -0.18;
    rightArmPosY = 0.74;
    leftArmPosY = 0.74;
  } else if (isSitting) {
    rightArmRotX = FORWARD_SIGN * 0.26;
    leftArmRotX = FORWARD_SIGN * 0.26;
    rightArmRotZ = 0.14;
    leftArmRotZ = -0.14;
  } else if (moving) {
    // Natural contralateral walk swing: when left leg swings forward (legSwing > 0),
    // right arm swings forward (FORWARD_SIGN) while left arm swings gently back.
    rightArmRotX = FORWARD_SIGN * (0.08 + legSwing * 0.62);
    leftArmRotX = FORWARD_SIGN * (0.08 - legSwing * 0.42);
    rightArmRotZ = 0.12;
    leftArmRotZ = -0.12;
  } else {
    // Idle: hands hang naturally at sides slightly forward of torso center
    rightArmRotX = FORWARD_SIGN * 0.08;
    leftArmRotX = FORWARD_SIGN * 0.08;
    rightArmRotZ = 0.12;
    leftArmRotZ = -0.12;
  }

  let eyesClosed =
    soakRest ||
    beingScrubbed ||
    handsUpActive ||
    emoteActive === 'bow' ||
    emoteActive === 'heart' ||
    emoteActive === 'stretch' ||
    (teaSitting && teaSipWave > 0.72);

  if (activeBathGesture === 'pour') {
    gestureWeight = 1;
    const scoop = smoothStep(gProg, 0, 0.32) * (1 - smoothStep(gProg, 0.80, 1.0));
    const lift = Math.sin(Math.max(0, Math.min(1, (gProg - 0.24) / 0.56)) * Math.PI);
    const rx = FORWARD_SIGN * (1.12 * scoop + 0.98 * lift);
    rightArmRotX = rx;
    rightArmRotZ = -0.32 * scoop - 0.16 * lift;
    rightArmPosY = 0.6 + 0.065 * lift;
    leftArmRotX = FORWARD_SIGN * (1.12 * scoop * (1 - 0.35 * lift) + 0.52 * lift);
    leftArmRotZ = 0.32 * scoop + 0.14 * lift;
    leftArmPosY = 0.6 + 0.035 * lift;
    bucketTiltZ = -0.95 * lift; // Tilts bucket opening toward right shoulder (+X)
    bucketTiltX = -0.25 * lift;
  } else if (activeBathGesture === 'sake') {
    gestureWeight = 1;
    const sip = plateau(gProg, 0.22, 0.74);
    const rx = FORWARD_SIGN * (2.22 * sip);
    rightArmRotX = rx + (soakRest ? FORWARD_SIGN * 0.24 * (1 - sip) : 0);
    rightArmRotZ = -0.54 * sip + (soakRest ? 0.50 * (1 - sip) : 0);
    rightArmPosY = 0.6 + 0.065 * sip;
    headRotX += plateau(gProg, 0.28, 0.72) * 0.26; // ~15 deg upward sip tilt
    sakeCupTipX = -0.24 * sip;
  } else if (activeBathGesture === 'yuzu') {
    gestureWeight = 1;
    const lift = plateau(gProg, 0.22, 0.78);
    const rx = FORWARD_SIGN * (2.06 * lift);
    rightArmRotX = rx + (soakRest ? FORWARD_SIGN * 0.24 * (1 - lift) : 0);
    rightArmRotZ = -0.52 * lift + (soakRest ? 0.50 * (1 - lift) : 0);
    rightArmPosY = 0.6 + 0.04 * lift;
    leftArmRotX = rx + (soakRest ? FORWARD_SIGN * 0.24 * (1 - lift) : 0);
    leftArmRotZ = 0.52 * lift + (soakRest ? -0.50 * (1 - lift) : 0);
    leftArmPosY = 0.6 + 0.04 * lift;
    headRotX -= lift * 0.12 + Math.sin(gProg * Math.PI * 3) * 0.045;
    if (gProg > 0.22 && gProg < 0.84) eyesClosed = true;
  } else if (activeBathGesture === 'egg') {
    gestureWeight = 1;
    const lift = plateau(gProg, 0.20, 0.80);
    const rx = FORWARD_SIGN * (2.02 * lift);
    rightArmRotX = rx + (soakRest ? FORWARD_SIGN * 0.24 * (1 - lift) : 0);
    rightArmRotZ = -0.50 * lift + (soakRest ? 0.50 * (1 - lift) : 0);
    rightArmPosY = 0.6 + 0.045 * lift;
    leftArmRotX = rx + (soakRest ? FORWARD_SIGN * 0.24 * (1 - lift) : 0);
    leftArmRotZ = 0.50 * lift + (soakRest ? -0.50 * (1 - lift) : 0);
    leftArmPosY = 0.6 + 0.045 * lift;
    headRotX -= lift * 0.10 + Math.sin(gProg * Math.PI * 2.5) * 0.035;
    if (gProg > 0.22 && gProg < 0.86) eyesClosed = true;
  } else if (activeBathGesture === 'splash') {
    gestureWeight = 1;
    const slap = Math.sin(gProg * Math.PI * 2.5);
    rightArmRotX = FORWARD_SIGN * (1.06 + slap * 0.52);
    leftArmRotX = FORWARD_SIGN * (1.06 - slap * 0.52);
    rightArmRotZ = -0.16;
    leftArmRotZ = 0.16;
  } else if (towelGestureTimer > 0 && !handsUpActive) {
    gestureWeight = 1;
    const arc = Math.sin((towelGestureTimer / 0.65) * Math.PI);
    rightArmRotX = FORWARD_SIGN * (2.52 * arc);
    rightArmRotZ = -0.44 * arc;
    rightArmPosY = 0.6 + 0.08 * arc;
  }

  return {
    bodyRotX,
    bodyRotZ: targetWaddle,
    bodyPosY,
    headRotX,
    headRotZ,
    leftLegRotX,
    rightLegRotX,
    leftLegRotZ,
    rightLegRotZ,
    leftArmRotX,
    leftArmRotZ,
    leftArmPosY,
    rightArmRotX,
    rightArmRotZ,
    rightArmPosY,
    eyesClosed,
    bucketTiltZ,
    bucketTiltX,
    sakeCupTipX,
    gestureWeight,
  };
}
