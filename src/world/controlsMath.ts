export interface JoystickVector {
  /** Horizontal input in [-1, 1] (+1 = right) */
  x: number;
  /** Vertical input in [-1, 1] (+1 = forward/up, -1 = backward/down) */
  y: number;
  /** Normalized strength in [0, 1] */
  magnitude: number;
  /** Clamped pixel offset from center for rendering the knob */
  knobOffsetX: number;
  knobOffsetY: number;
}

/**
 * Converts pointer pixel offset (dx, dy in screen coordinates where +dy is down)
 * into a smooth deadzoned analog joystick vector (+y = forward/up) and clamped knob coordinates.
 */
export function computeJoystickOutput(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.12,
): JoystickVector {
  if (maxRadius <= 0) {
    return { x: 0, y: 0, magnitude: 0, knobOffsetX: 0, knobOffsetY: 0 };
  }

  const dist = Math.hypot(dx, dy);
  if (dist < 1e-5) {
    return { x: 0, y: 0, magnitude: 0, knobOffsetX: 0, knobOffsetY: 0 };
  }

  const clampedDist = Math.min(dist, maxRadius);
  const scale = clampedDist / dist;
  const knobOffsetX = dx * scale;
  const knobOffsetY = dy * scale;

  const rawMag = clampedDist / maxRadius;
  if (rawMag <= deadzone) {
    return { x: 0, y: 0, magnitude: 0, knobOffsetX, knobOffsetY };
  }

  const normalizedMag = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
  const dirX = dx / dist;
  const dirForward = -dy / dist; // Screen up (-dy) maps to forward (+y)

  return {
    x: dirX * normalizedMag,
    y: dirForward * normalizedMag,
    magnitude: normalizedMag,
    knobOffsetX,
    knobOffsetY,
  };
}

export interface CameraRelativeMove {
  worldDx: number;
  worldDz: number;
  targetYaw: number;
}

/**
 * Converts camera-relative input (inputX: +right, inputForward: +away from camera)
 * into world XZ velocity direction and character facing yaw.
 * Matches camera orbit offset: camPos = player + (sin(camYaw), ..., cos(camYaw)) * dist.
 */
export function computeCameraRelativeMove(
  inputX: number,
  inputForward: number,
  camYaw: number,
): CameraRelativeMove {
  const len = Math.hypot(inputX, inputForward);
  if (len < 1e-5) {
    return { worldDx: 0, worldDz: 0, targetYaw: 0 };
  }

  const nx = inputX / len;
  const nf = inputForward / len;
  const moveZ = -nf; // In Three.js right-handed space, camYaw=0 looks toward -Z

  const sinY = Math.sin(camYaw);
  const cosY = Math.cos(camYaw);
  const worldDx = nx * cosY + moveZ * sinY;
  const worldDz = -nx * sinY + moveZ * cosY;

  return {
    worldDx,
    worldDz,
    targetYaw: Math.atan2(-worldDx, -worldDz),
  };
}

export interface CameraOcclusionParams {
  desiredDist: number;
  hitDistance: number | null;
  currentOccludedDist: number;
  dt: number;
  minDist?: number;
  wallMargin?: number;
}

/**
 * Smoothly pulls the third-person camera inward in front of solid walls/roofs to prevent
 * wall clipping, while releasing gently outward once line-of-sight clears.
 */
export function resolveOccludedCameraDistance(params: CameraOcclusionParams): number {
  const minDist = params.minDist ?? 0.72;
  const wallMargin = params.wallMargin ?? 0.28;
  const desired = Math.max(minDist, params.desiredDist);
  const target =
    params.hitDistance !== null && Number.isFinite(params.hitDistance) && params.hitDistance < desired
      ? Math.max(minDist, params.hitDistance - wallMargin)
      : desired;

  const dt = Math.max(0, Number.isFinite(params.dt) ? params.dt : 0);
  if (dt <= 0) return target;

  const current = Math.max(minDist, params.currentOccludedDist);
  // Pull inward immediately whenever a wall sits inside current distance so the camera
  // never renders from behind solid geometry even for a single frame; ease outward smoothly.
  if (target <= current) {
    return target;
  }
  const alpha = 1 - Math.exp(-6.5 * dt);
  return current + (target - current) * alpha;
}

/**
 * Computes alternating left/right trailing footstep coordinates in world XZ
 * so wading players leave organic double-row wake ripples behind their stride.
 */
export function computeWadingWakePositions(
  x: number,
  z: number,
  yaw: number,
  leftFoot: boolean,
): { x: number; z: number } {
  // Local front is -Z under rotation.y = yaw -> forward (-sin(yaw), -cos(yaw)), right (+cos(yaw), -sin(yaw))
  const backX = Math.sin(yaw);
  const backZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const sideSign = leftFoot ? -1 : 1;
  return {
    x: x + backX * 0.16 + rightX * (sideSign * 0.14),
    z: z + backZ * 0.16 + rightZ * (sideSign * 0.14),
  };
}

export const MIN_THIRD_PERSON_CAM_DIST = 3.5;
export const MAX_THIRD_PERSON_CAM_DIST = 16.5;
export const PORTRAIT_CAM_DIST_MULTIPLIER = 1.75;

export interface ResponsiveCameraFraming {
  isPortrait: boolean;
  fov: number;
  effectiveDist: number;
  pitchBoost: number;
  lookHeightOffset: number;
}

/**
 * Computes responsive third-person camera framing from viewport aspect ratio,
 * user zoom distance, and sitting state. Portrait screens (< 1 aspect) pull back
 * 1.75x and widen vertical FOV to 58° so the character sits cleanly in the lower
 * quarter while preserving a panoramic view of pool ripples, buckets, and lanterns.
 */
export function computeResponsiveCameraFraming(
  baseCamDist: number,
  aspect: number,
  isSitting = false,
): ResponsiveCameraFraming {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.0;
  const clampedBase = Math.max(
    MIN_THIRD_PERSON_CAM_DIST,
    Math.min(MAX_THIRD_PERSON_CAM_DIST, Number.isFinite(baseCamDist) ? baseCamDist : 5.4),
  );
  const isPortrait = safeAspect < 1.0;

  if (isPortrait) {
    const effectiveDist = Math.max(
      MIN_THIRD_PERSON_CAM_DIST,
      Math.min(22.0, clampedBase * PORTRAIT_CAM_DIST_MULTIPLIER),
    );
    return {
      isPortrait: true,
      fov: 58,
      effectiveDist,
      pitchBoost: isSitting ? 0.09 : 0.06,
      lookHeightOffset: isSitting ? 1.18 : 1.12,
    };
  }

  return {
    isPortrait: false,
    fov: 52,
    effectiveDist: clampedBase,
    pitchBoost: isSitting ? 0.04 : 0,
    lookHeightOffset: 0.94,
  };
}


