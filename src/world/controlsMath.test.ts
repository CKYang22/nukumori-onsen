import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCameraRelativeMove,
  computeJoystickOutput,
  computeResponsiveCameraFraming,
  computeWadingWakePositions,
  MIN_THIRD_PERSON_CAM_DIST,
  resolveOccludedCameraDistance,
} from './controlsMath.ts';

test('joystick output enforces deadzone, radial clamping, and up=forward mapping', () => {
  const insideDeadzone = computeJoystickOutput(2, -2, 44, 0.12);
  assert.equal(insideDeadzone.magnitude, 0);
  assert.equal(insideDeadzone.x, 0);
  assert.equal(insideDeadzone.y, 0);

  // Dragging straight up (-Y in screen coords) produces positive forward (+1)
  const fullUp = computeJoystickOutput(0, -100, 44, 0.12);
  assert.equal(fullUp.knobOffsetY, -44);
  assert.ok(Math.abs(fullUp.y - 1) < 1e-6);
  assert.ok(Math.abs(fullUp.x) < 1e-6);

  // Diagonal clamp keeps knob within maxRadius and magnitude <= 1
  const diag = computeJoystickOutput(80, 80, 44, 0.12);
  assert.ok(Math.hypot(diag.knobOffsetX, diag.knobOffsetY) <= 44.001);
  assert.ok(Math.abs(diag.magnitude - 1) < 1e-6);
});

test('camera-relative movement adapts to 360-degree orbit angles including front-facing 180°', () => {
  // Default camYaw = 0 (camera south looking north -Z)
  const north = computeCameraRelativeMove(0, 1, 0);
  assert.ok(Math.abs(north.worldDx) < 1e-6);
  assert.ok(Math.abs(north.worldDz - -1) < 1e-6);

  // Orbited 180° to front of character (camYaw = PI, camera north looking south +Z)
  // Pushing joystick forward/up moves south (+Z, away from camera) and turns character to face +Z
  const frontForward = computeCameraRelativeMove(0, 1, Math.PI);
  assert.ok(Math.abs(frontForward.worldDx) < 1e-6);
  assert.ok(Math.abs(frontForward.worldDz - 1) < 1e-6);
  assert.ok(Math.abs(Math.abs(frontForward.targetYaw) - Math.PI) < 1e-6);

  // Pushing joystick right when facing +Z (camYaw = PI) moves west (-X, screen right)
  const frontRight = computeCameraRelativeMove(1, 0, Math.PI);
  assert.ok(Math.abs(frontRight.worldDx - -1) < 1e-6);
  assert.ok(Math.abs(frontRight.worldDz) < 1e-6);

  // Orbited 90° right (camYaw = PI/2, camera east looking west -X)
  const sideForward = computeCameraRelativeMove(0, 1, Math.PI / 2);
  assert.ok(Math.abs(sideForward.worldDx - -1) < 1e-6);
  assert.ok(Math.abs(sideForward.worldDz) < 1e-6);
});

test('camera occlusion pulls in tightly in front of walls and releases smoothly in open space', () => {
  const open = resolveOccludedCameraDistance({
    desiredDist: 6.4,
    hitDistance: null,
    currentOccludedDist: 6.4,
    dt: 0.016,
  });
  assert.ok(Math.abs(open - 6.4) < 1e-6);

  // Wall hit at 2.1m pulls inward immediately to 2.1 - 0.28 = 1.82m so camera never sits behind wall
  const occluded = resolveOccludedCameraDistance({
    desiredDist: 6.4,
    hitDistance: 2.1,
    currentOccludedDist: 6.4,
    dt: 0.05,
  });
  assert.ok(Math.abs(occluded - 1.82) < 1e-6);

  // Very close wall hit clamps safely at minDist = 0.72m
  const tightClamp = resolveOccludedCameraDistance({
    desiredDist: 6.4,
    hitDistance: 0.45,
    currentOccludedDist: 0.72,
    dt: 0.1,
  });
  assert.ok(Math.abs(tightClamp - 0.72) < 1e-4);

  // Clearing wall releases smoothly outward (slower than pull-in)
  const released = resolveOccludedCameraDistance({
    desiredDist: 6.4,
    hitDistance: null,
    currentOccludedDist: 1.82,
    dt: 0.05,
  });
  assert.ok(released > 1.82 && released < 4.0);
});

test('wading footstep wake positions trail behind avatar and alternate left and right', () => {
  // Facing north (yaw = 0, front = -Z): wake trails slightly +Z, left = -X, right = +X
  const left = computeWadingWakePositions(0, 0, 0, true);
  const right = computeWadingWakePositions(0, 0, 0, false);
  assert.ok(left.z > 0 && right.z > 0);
  assert.ok(left.x < 0 && right.x > 0);
  assert.ok(Math.abs(left.x + right.x) < 1e-6);
});

test('responsive third-person camera pulls back 1.75x with widened FOV in portrait and enforces 3.5m min distance', () => {
  const desktop = computeResponsiveCameraFraming(5.4, 1440 / 900, false);
  const portrait = computeResponsiveCameraFraming(5.4, 390 / 844, false);
  const portraitSitting = computeResponsiveCameraFraming(5.4, 390 / 844, true);
  const clampedMinDesktop = computeResponsiveCameraFraming(1.5, 16 / 9, false);
  const clampedMinPortrait = computeResponsiveCameraFraming(1.5, 9 / 16, false);

  assert.equal(desktop.isPortrait, false);
  assert.equal(desktop.fov, 52);
  assert.equal(desktop.effectiveDist, 5.4);

  assert.equal(portrait.isPortrait, true);
  assert.ok(portrait.fov >= 55 && portrait.fov <= 60);
  assert.ok(Math.abs(portrait.effectiveDist - 5.4 * 1.75) < 1e-6);
  assert.ok(portrait.pitchBoost > 0);

  assert.ok(portraitSitting.effectiveDist >= portrait.effectiveDist);
  assert.ok(portraitSitting.pitchBoost >= portrait.pitchBoost);

  assert.equal(clampedMinDesktop.effectiveDist, MIN_THIRD_PERSON_CAM_DIST);
  assert.ok(clampedMinPortrait.effectiveDist >= MIN_THIRD_PERSON_CAM_DIST);
});

