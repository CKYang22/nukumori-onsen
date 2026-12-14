import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACE_LOCAL_Z_SIGN,
  FORWARD_SIGN,
  computeArmVectorInBody,
  solveCharacterKinematics,
} from './characterKinematics.ts';

test('FORWARD_SIGN aligns +90 deg arm rotation with face local -Z direction', () => {
  const hand = computeArmVectorInBody(0.21, 0.6, 0, 0.23, FORWARD_SIGN * Math.PI * 0.5, 0);
  assert.ok(Math.abs(hand.y - 0.6) < 1e-6);
  assert.ok(Math.sign(hand.z) === FACE_LOCAL_Z_SIGN);
  assert.ok(Math.abs(hand.z - -0.23) < 1e-6);
});

test('all 6 forward actions and idle keep active hands strictly in front (z < 0)', () => {
  // 1. Idle
  const idle = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const idleR = computeArmVectorInBody(0.21, idle.rightArmPosY, 0.068, 0.23, idle.rightArmRotX, idle.rightArmRotZ);
  assert.ok(idleR.z < 0, 'idle hands rest slightly forward of torso center');

  // 2. Walk contralateral swing (left leg forward -> right arm forward)
  const walk = solveCharacterKinematics({
    elapsed: 1,
    moving: true,
    isWading: false,
    isSitting: false,
    soakRest: false,
    walkPhase: Math.PI / 2,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  assert.ok(walk.leftLegRotX > 0, 'left leg forward');
  assert.ok(walk.rightArmRotX > 0, 'right arm swings forward when left leg steps forward');
  const walkR = computeArmVectorInBody(0.21, walk.rightArmPosY, 0.068, 0.23, walk.rightArmRotX, walk.rightArmRotZ);
  assert.ok(walkR.z < 0, 'right hand stays in front during forward swing');

  // 3. Sake sip
  const sake = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: 'sake',
    gProg: 0.5,
    towelGestureTimer: 0,
  });
  const sakeR = computeArmVectorInBody(0.21, sake.rightArmPosY, 0.068, 0.23, sake.rightArmRotX, sake.rightArmRotZ);
  assert.ok(sakeR.z < -0.1, `sake hand should be in front of face/chest, got z=${sakeR.z}`);
  assert.ok(sakeR.y > 0.72, `sake hand should lift to chest/mouth height, got y=${sakeR.y}`);

  // 4. Water pour
  const pour = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: 'pour',
    gProg: 0.52,
    towelGestureTimer: 0,
  });
  const pourR = computeArmVectorInBody(0.21, pour.rightArmPosY, 0.068, 0.23, pour.rightArmRotX, pour.rightArmRotZ);
  const pourL = computeArmVectorInBody(-0.21, pour.leftArmPosY, -0.068, 0.23, pour.leftArmRotX, pour.leftArmRotZ);
  assert.ok(pourR.z < -0.05 && pourL.z < -0.05, 'pour hands stay strictly in front');

  // 5. Yuzu sniff
  const yuzu = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: 'yuzu',
    gProg: 0.5,
    towelGestureTimer: 0,
  });
  const yuzuR = computeArmVectorInBody(0.21, yuzu.rightArmPosY, 0.068, 0.23, yuzu.rightArmRotX, yuzu.rightArmRotZ);
  const yuzuL = computeArmVectorInBody(-0.21, yuzu.leftArmPosY, -0.068, 0.23, yuzu.leftArmRotX, yuzu.leftArmRotZ);
  assert.ok(yuzuR.z < -0.1 && yuzuL.z < -0.1, 'yuzu hands stay strictly in front of nose');
  assert.equal(yuzu.eyesClosed, true);

  // 6. Towel place/remove
  const towel = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0.325,
  });
  const towelR = computeArmVectorInBody(0.21, towel.rightArmPosY, 0.068, 0.23, towel.rightArmRotX, towel.rightArmRotZ);
  assert.ok(towelR.z < -0.05 && towelR.y > 0.78, 'towel hand arcs in front toward forehead');

  // 7. Splash
  const splash = solveCharacterKinematics({
    elapsed: 1,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: 'splash',
    gProg: 0.2,
    towelGestureTimer: 0,
  });
  const splashR = computeArmVectorInBody(0.21, splash.rightArmPosY, 0.068, 0.23, splash.rightArmRotX, splash.rightArmRotZ);
  assert.ok(splashR.z < -0.1, 'splash hand slaps forward over water');
});

test('soakRest leans back 12-15 deg, tilts head ~10 deg, spreads arms outward, and bends legs', () => {
  const rest = solveCharacterKinematics({
    elapsed: 2.0,
    moving: false,
    isWading: true,
    isSitting: true,
    soakRest: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const bodyDeg = (rest.bodyRotX * 180) / Math.PI;
  const headDeg = (rest.headRotX * 180) / Math.PI;
  assert.ok(bodyDeg >= 12 && bodyDeg <= 15, `expected body lean 12..15 deg, got ${bodyDeg}`);
  assert.ok(headDeg >= 9 && headDeg <= 12, `expected head tilt ~10 deg, got ${headDeg}`);
  assert.ok(rest.rightArmRotZ > 0.35, 'right arm opens outward (+Z)');
  assert.ok(rest.leftArmRotZ < -0.35, 'left arm opens outward (-Z)');
  assert.ok(rest.leftLegRotX > 1.0 && rest.rightLegRotX > 1.0, 'legs bend forward underwater');
  assert.equal(rest.eyesClosed, true);
});

test('teaSitting folds legs cross-legged and cradles hot matcha cup strictly in front', () => {
  const tea = solveCharacterKinematics({
    elapsed: 1.5,
    moving: false,
    isWading: false,
    isSitting: true,
    teaSitting: true,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });

  assert.ok(tea.leftLegRotX > 1.3 && tea.rightLegRotX > 1.3, 'legs fold forward for cross-legged pose');
  assert.ok(tea.leftLegRotZ > 0.25 && tea.rightLegRotZ < -0.25, 'legs splay inward cross-legged');
  assert.ok(0.11 + tea.bodyPosY >= 0, 'yukata bottom hem stays above cushion top');
  const rightHand = computeArmVectorInBody(0.21, tea.rightArmPosY, 0.068, 0.23, tea.rightArmRotX, tea.rightArmRotZ);
  const leftHand = computeArmVectorInBody(-0.21, tea.leftArmPosY, -0.068, 0.23, tea.leftArmRotX, tea.leftArmRotZ);
  assert.ok(rightHand.z < -0.1 && leftHand.z < -0.1, 'both hands cradle matcha cup strictly in front');
});

test('corridor cushion sitting bends legs forward without sinking robe hem below cushion surface', () => {
  const cushionSit = solveCharacterKinematics({
    elapsed: 1.0,
    moving: false,
    isWading: false,
    isSitting: true,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  assert.ok(0.11 + cushionSit.bodyPosY >= 0, `robe bottom must not sink below cushion, bodyPosY=${cushionSit.bodyPosY}`);
  assert.ok(cushionSit.leftLegRotX > 1.25 && cushionSit.rightLegRotX > 1.25, 'legs extend comfortably forward');
});

import {
  SOAK_REST_BODY_POS_Y,
  WADING_BODY_POS_Y,
  getGenderOutfitMetrics,
} from './characterKinematics.ts';

test('female yukata places high obi below chest with back bow; male uses lower hip obi without bow', () => {
  const female = getGenderOutfitMetrics('female');
  const male = getGenderOutfitMetrics('male');

  assert.ok(female.obiY - male.obiY >= 0.15, `female obi (${female.obiY}) must sit significantly higher than male (${male.obiY})`);
  assert.ok(female.obiHeight > male.obiHeight, 'female wide obi is taller than male kaku-obi');
  assert.equal(female.hasBackBow, true);
  assert.equal(male.hasBackBow, false);
  assert.ok(female.hemRadius > male.hemRadius, 'female yukata skirt flares wider than straight male cut');
});

test('female bath towel wraps high above waterline with shoulders bare; male wraps waist-down leaving chest bare', () => {
  const female = getGenderOutfitMetrics('female');
  const male = getGenderOutfitMetrics('male');
  const standingWaterlineInBody = 0.66 - WADING_BODY_POS_Y; // 0.52m
  const soakRestWaterlineInBody = 0.66 - SOAK_REST_BODY_POS_Y; // 0.55m

  // Female towel edge sits above both standing and shoulder-deep waterlines, below shoulder pivot (0.60)
  assert.ok(female.bathWrapTopY > standingWaterlineInBody + 0.04, 'female bath wrap stays clearly above wading waterline');
  assert.ok(female.bathWrapTopY > soakRestWaterlineInBody + 0.02, 'female bath wrap top edge stays visible above shoulder-deep soak waterline');
  assert.ok(female.bathWrapTopY < 0.605, 'female bath wrap leaves bare shoulders & collarbone exposed');

  // Male towel edge stays strictly below waist & waterline so chest and shoulders stay bare
  assert.ok(male.bathWrapTopY < standingWaterlineInBody - 0.08, 'male bath wrap stays waist-down below waterline');
  assert.ok(female.bathWrapTopY - male.bathWrapTopY >= 0.16, 'female bath wrap wraps dramatically higher than male');
});

test('DJ mode cradles left earcup high while right hand reaches forward to scratch vinyl with rhythmic groove', () => {
  const djA = solveCharacterKinematics({
    elapsed: 0.4,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isDj: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const djB = solveCharacterKinematics({
    elapsed: 1.0,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isDj: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });

  const leftHand = computeArmVectorInBody(-0.21, djA.leftArmPosY, -0.068, 0.23, djA.leftArmRotX, djA.leftArmRotZ);
  const rightHandA = computeArmVectorInBody(0.21, djA.rightArmPosY, 0.068, 0.23, djA.rightArmRotX, djA.rightArmRotZ);
  const rightHandB = computeArmVectorInBody(0.21, djB.rightArmPosY, 0.068, 0.23, djB.rightArmRotX, djB.rightArmRotZ);

  assert.ok(leftHand.y > 0.80, `left hand should lift toward earcup, got y=${leftHand.y}`);
  assert.ok(rightHandA.z < -0.15, `right hand must reach forward onto vinyl deck, got z=${rightHandA.z}`);
  assert.ok(rightHandB.z < -0.15, `right hand remains over deck across beat, got z=${rightHandB.z}`);
  assert.notEqual(djA.bodyRotZ, djB.bodyRotZ, 'DJ body should gently groove across beat elapsed time');
});

test('EDM party DJ mode alternates between Put Your Hands Up (both arms high) and fast single-hand vinyl scratch', () => {
  const handsUp = solveCharacterKinematics({
    elapsed: 0.8,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isDj: true,
    djEdmParty: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const leftUp = computeArmVectorInBody(-0.21, handsUp.leftArmPosY, -0.068, 0.23, handsUp.leftArmRotX, handsUp.leftArmRotZ);
  const rightUp = computeArmVectorInBody(0.21, handsUp.rightArmPosY, 0.068, 0.23, handsUp.rightArmRotX, handsUp.rightArmRotZ);
  assert.ok(leftUp.y > 0.80 && rightUp.y > 0.80, `both hands should raise high for Put Your Hands Up, got y=${leftUp.y}, ${rightUp.y}`);

  const scratch = solveCharacterKinematics({
    elapsed: 3.2,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isDj: true,
    djEdmParty: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const leftScratch = computeArmVectorInBody(-0.21, scratch.leftArmPosY, -0.068, 0.23, scratch.leftArmRotX, scratch.leftArmRotZ);
  const rightScratch = computeArmVectorInBody(0.21, scratch.rightArmPosY, 0.068, 0.23, scratch.rightArmRotX, scratch.rightArmRotZ);
  assert.ok(leftScratch.y > 0.80, 'left hand stays on earcup during scratch phase');
  assert.ok(rightScratch.z < -0.15, `right hand scratches forward on vinyl deck, got z=${rightScratch.z}`);
});

test('hands-up Zen rave raises both arms 155-165 deg strictly forward-overhead, bounces at 128 BPM, sways head, and closes happy eyes', () => {
  const beatA = solveCharacterKinematics({
    elapsed: 0.0,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    isHandsUp: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const beatB = solveCharacterKinematics({
    elapsed: 0.234, // half-beat peak at 128 BPM
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    isHandsUp: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });

  for (const frame of [beatA, beatB]) {
    const leftDeg = (frame.leftArmRotX * 180) / Math.PI;
    const rightDeg = (frame.rightArmRotX * 180) / Math.PI;
    assert.ok(leftDeg >= 154 && leftDeg <= 166, `left arm angle ${leftDeg.toFixed(1)} deg should be ~155-165`);
    assert.ok(rightDeg >= 154 && rightDeg <= 166, `right arm angle ${rightDeg.toFixed(1)} deg should be ~155-165`);
    assert.equal(frame.eyesClosed, true);

    const lh = computeArmVectorInBody(-0.21, frame.leftArmPosY, -0.068, 0.23, frame.leftArmRotX, frame.leftArmRotZ);
    const rh = computeArmVectorInBody(0.21, frame.rightArmPosY, 0.068, 0.23, frame.rightArmRotX, frame.rightArmRotZ);
    assert.ok(lh.y > 0.80 && rh.y > 0.80, `both hands stay raised overhead, got y=${lh.y}, ${rh.y}`);
    assert.ok(lh.z < 0 && rh.z < 0, `arms must raise forward (-Z), never backward (+Z), got z=${lh.z}, ${rh.z}`);
  }

  assert.ok(beatB.bodyPosY > beatA.bodyPosY + 0.02, 'character bounces upward on the 128 BPM beat');
  assert.notEqual(beatA.headRotZ, beatB.headRotZ, 'head sways rhythmically to the beat');
});

test('back scrubbing keeps both hands strictly forward (-Z) alternating diagonally while target closes happy eyes and sways', () => {
  const phaseA = solveCharacterKinematics({
    elapsed: 0.18,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isScrubbing: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const phaseB = solveCharacterKinematics({
    elapsed: 0.55, // ~PI radians later in scrubPhase (elapsed * 8.5)
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    isScrubbing: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });

  for (const frame of [phaseA, phaseB]) {
    const lh = computeArmVectorInBody(-0.21, frame.leftArmPosY, -0.068, 0.23, frame.leftArmRotX, frame.leftArmRotZ);
    const rh = computeArmVectorInBody(0.21, frame.rightArmPosY, 0.068, 0.23, frame.rightArmRotX, frame.rightArmRotZ);
    assert.ok(lh.z < -0.15 && rh.z < -0.15, `scrubbing hands must stay strictly in front (-Z), got z=${lh.z}, ${rh.z}`);
    assert.ok(lh.y > 0.50 && rh.y > 0.50, `scrubbing hands stay at shoulder/back height, got y=${lh.y}, ${rh.y}`);
  }
  // Left and right arms alternate out-of-phase vertically/forward
  assert.notEqual(phaseA.rightArmPosY, phaseA.leftArmPosY);
  assert.ok(
    (phaseA.rightArmPosY - phaseA.leftArmPosY) * (phaseB.rightArmPosY - phaseB.leftArmPosY) < 0,
    'left and right arms must alternate up/down during scrubbing',
  );

  // Target being scrubbed gets crescent closed eyes and cozy head sway
  const targetA = solveCharacterKinematics({
    elapsed: 0.2,
    moving: false,
    isWading: false,
    isSitting: true,
    soakRest: false,
    beingScrubbed: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const targetB = solveCharacterKinematics({
    elapsed: 0.8,
    moving: false,
    isWading: false,
    isSitting: true,
    soakRest: false,
    beingScrubbed: true,
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  assert.equal(targetA.eyesClosed, true);
  assert.equal(targetB.eyesClosed, true);
  assert.notEqual(targetA.headRotZ, targetB.headRotZ, 'target head sways cozily while being scrubbed');
});

test('onsen egg tasting gesture lifts both hands strictly forward and closes happy eyes', () => {
  const egg = solveCharacterKinematics({
    elapsed: 1.0,
    moving: false,
    isWading: true,
    isSitting: false,
    soakRest: false,
    walkPhase: 0,
    activeBathGesture: 'egg',
    gProg: 0.5,
    towelGestureTimer: 0,
  });

  const lh = computeArmVectorInBody(-0.21, egg.leftArmPosY, -0.068, 0.23, egg.leftArmRotX, egg.leftArmRotZ);
  const rh = computeArmVectorInBody(0.21, egg.rightArmPosY, 0.068, 0.23, egg.rightArmRotX, egg.rightArmRotZ);
  assert.ok(lh.z < -0.1 && rh.z < -0.1, `egg hands must stay strictly in front, got z=${lh.z}, ${rh.z}`);
  assert.ok(lh.y > 0.70 && rh.y > 0.70, `egg hands lift toward mouth height, got y=${lh.y}, ${rh.y}`);
  assert.equal(egg.eyesClosed, true);
});

test('all 4 quick social emotes (wave, bow, heart, stretch) pose arms strictly forward (-Z) and bow leans torso forward', () => {
  const wave = solveCharacterKinematics({
    elapsed: 0.2,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    activeEmote: 'wave',
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const waveR = computeArmVectorInBody(0.21, wave.rightArmPosY, 0.068, 0.23, wave.rightArmRotX, wave.rightArmRotZ);
  assert.ok(waveR.y > 0.74, `wave right hand lifts overhead, got y=${waveR.y}`);
  assert.ok(waveR.z < 0, `wave right hand stays strictly forward, got z=${waveR.z}`);

  const bow = solveCharacterKinematics({
    elapsed: 0.5,
    moving: false,
    isWading: false,
    isSitting: false,
    soakRest: false,
    activeEmote: 'bow',
    walkPhase: 0,
    activeBathGesture: null,
    gProg: 0,
    towelGestureTimer: 0,
  });
  const bowL = computeArmVectorInBody(-0.21, bow.leftArmPosY, -0.068, 0.23, bow.leftArmRotX, bow.leftArmRotZ);
  const bowR = computeArmVectorInBody(0.21, bow.rightArmPosY, 0.068, 0.23, bow.rightArmRotX, bow.rightArmRotZ);
  assert.ok(bow.bodyRotX < -0.25, `bow torso leans forward, got bodyRotX=${bow.bodyRotX}`);
  assert.ok(bow.headRotX < -0.15, `bow head tilts forward, got headRotX=${bow.headRotX}`);
  assert.ok(bowL.z < -0.05 && bowR.z < -0.05, 'bow hands clasp forward');
  assert.equal(bow.eyesClosed, true);

  for (const kind of ['heart', 'stretch'] as const) {
    const emote = solveCharacterKinematics({
      elapsed: 0.4,
      moving: false,
      isWading: false,
      isSitting: false,
      soakRest: false,
      activeEmote: kind,
      walkPhase: 0,
      activeBathGesture: null,
      gProg: 0,
      towelGestureTimer: 0,
    });
    const lh = computeArmVectorInBody(-0.21, emote.leftArmPosY, -0.068, 0.23, emote.leftArmRotX, emote.leftArmRotZ);
    const rh = computeArmVectorInBody(0.21, emote.rightArmPosY, 0.068, 0.23, emote.rightArmRotX, emote.rightArmRotZ);
    assert.ok(lh.y > 0.78 && rh.y > 0.78, `${kind} lifts both hands overhead, got y=${lh.y}, ${rh.y}`);
    assert.ok(lh.z < 0 && rh.z < 0, `${kind} keeps hands strictly forward (-Z), got z=${lh.z}, ${rh.z}`);
    assert.equal(emote.eyesClosed, true);
  }
});
