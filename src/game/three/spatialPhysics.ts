export type WorldCollider =
  | {
      kind: 'aabb';
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      label?: string;
    }
  | {
      kind: 'circle';
      x: number;
      z: number;
      radius: number;
      label?: string;
    };

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CameraBasis {
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
}

export interface CenteredOrbitPose {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

/**
 * Computes horizontal forward and screen-right unit vectors from camera orbit yaw.
 * Camera orbits around target at offset (+sin(yaw)*r, +cos(yaw)*r),
 * so forward (camera -> target) is (-sin(yaw), -cos(yaw)) and screen-right is (cos(yaw), -sin(yaw)).
 */
export function computeCameraOrbitBasis(yaw: number): CameraBasis {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  return {
    forwardX: -sinY,
    forwardZ: -cosY,
    rightX: cosY,
    rightZ: -sinY,
  };
}

/**
 * Transforms screen-space input (inputX: +right/-left, inputY: -up/+down)
 * into a normalized world XZ steering direction aligned with camera yaw.
 */
export function computeCameraRelativeMove(
  inputX: number,
  inputY: number,
  yaw: number
): { dirX: number; dirZ: number; active: boolean } {
  const mag = Math.hypot(inputX, inputY);
  if (mag <= 0.05) {
    return { dirX: 0, dirZ: 0, active: false };
  }
  const nx = inputX / mag;
  const ny = inputY / mag;
  const basis = computeCameraOrbitBasis(yaw);
  // inputY = -1 (W / Up) moves along +forward; inputX = +1 (D / Right) moves along +right
  const wx = basis.rightX * nx + basis.forwardX * -ny;
  const wz = basis.rightZ * nx + basis.forwardZ * -ny;
  const wLen = Math.hypot(wx, wz) || 1;
  return {
    dirX: wx / wLen,
    dirZ: wz / wLen,
    active: true,
  };
}

/**
 * Smooth acceleration/deceleration momentum solver in world XZ.
 */
export function stepMomentumVelocity(
  vx: number,
  vz: number,
  inputX: number,
  inputY: number,
  yaw: number,
  accel: number,
  decel: number,
  maxSpeed: number,
  dt: number
): { vx: number; vz: number; speed: number; moving: boolean; targetYaw: number | null } {
  const steer = computeCameraRelativeMove(inputX, inputY, yaw);
  if (steer.active) {
    const desiredVx = steer.dirX * maxSpeed;
    const desiredVz = steer.dirZ * maxSpeed;
    const blend = 1 - Math.exp(-accel * dt);
    const nextVx = vx + (desiredVx - vx) * blend;
    const nextVz = vz + (desiredVz - vz) * blend;
    const speed = Math.hypot(nextVx, nextVz);
    const clampedScale = speed > maxSpeed && speed > 0 ? maxSpeed / speed : 1;
    return {
      vx: nextVx * clampedScale,
      vz: nextVz * clampedScale,
      speed: Math.min(speed, maxSpeed),
      moving: true,
      targetYaw: Math.atan2(steer.dirX, steer.dirZ),
    };
  }

  const damp = Math.exp(-decel * dt);
  let nextVx = vx * damp;
  let nextVz = vz * damp;
  const speed = Math.hypot(nextVx, nextVz);
  if (speed < 0.08) {
    nextVx = 0;
    nextVz = 0;
    return { vx: 0, vz: 0, speed: 0, moving: false, targetYaw: null };
  }
  return {
    vx: nextVx,
    vz: nextVz,
    speed,
    moving: speed > 0.25,
    targetYaw: null,
  };
}

/**
 * Computes a hero-centered Roblox third-person orbit camera pose.
 * Look target is always centered cleanly on the hero's upper torso/head.
 */
export function computeCenteredOrbitCamera(
  targetX: number,
  targetY: number,
  targetZ: number,
  yaw: number,
  pitch: number,
  dist: number,
  minCamY = 0.85
): CenteredOrbitPose {
  const safePitch = Math.max(0.12, Math.min(1.22, pitch));
  const horiz = Math.cos(safePitch) * dist;
  const camX = targetX + Math.sin(yaw) * horiz;
  const camZ = targetZ + Math.cos(yaw) * horiz;
  const camY = Math.max(minCamY, targetY + Math.sin(safePitch) * dist);
  return {
    camX,
    camY,
    camZ,
    lookX: targetX,
    lookY: targetY,
    lookZ: targetZ,
  };
}

/**
 * Resolves a player circle of `radius` against world bounds and solid AABB/circle obstacles
 * over multiple passes so walls and corners slide smoothly without snagging or clipping.
 */
export function resolveCircleObstacles(
  startX: number,
  startZ: number,
  radius: number,
  colliders: readonly WorldCollider[],
  bounds: WorldBounds,
  passes = 3
): { x: number; z: number; hit: boolean } {
  let x = startX;
  let z = startZ;
  let hit = false;

  const clampBounds = () => {
    const minX = bounds.minX + radius;
    const maxX = bounds.maxX - radius;
    const minZ = bounds.minZ + radius;
    const maxZ = bounds.maxZ - radius;
    if (x < minX) {
      x = minX;
      hit = true;
    } else if (x > maxX) {
      x = maxX;
      hit = true;
    }
    if (z < minZ) {
      z = minZ;
      hit = true;
    } else if (z > maxZ) {
      z = maxZ;
      hit = true;
    }
  };

  for (let pass = 0; pass < passes; pass++) {
    clampBounds();

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.kind === 'circle') {
        const dx = x - col.x;
        const dz = z - col.z;
        const minDist = radius + col.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          hit = true;
          const d = Math.sqrt(dSq);
          if (d > 1e-5) {
            const nx = dx / d;
            const nz = dz / d;
            x = col.x + nx * minDist;
            z = col.z + nz * minDist;
          } else {
            z = col.z + minDist;
          }
        }
      } else {
        const closestX = Math.max(col.minX, Math.min(col.maxX, x));
        const closestZ = Math.max(col.minZ, Math.min(col.maxZ, z));
        const dx = x - closestX;
        const dz = z - closestZ;
        const dSq = dx * dx + dz * dz;

        if (dSq < 1e-8) {
          // Center is inside the AABB: push out along nearest face + radius
          hit = true;
          const dLeft = Math.abs(x - col.minX);
          const dRight = Math.abs(col.maxX - x);
          const dTop = Math.abs(z - col.minZ);
          const dBot = Math.abs(col.maxZ - z);
          const minFace = Math.min(dLeft, dRight, dTop, dBot);
          if (minFace === dLeft) x = col.minX - radius;
          else if (minFace === dRight) x = col.maxX + radius;
          else if (minFace === dTop) z = col.minZ - radius;
          else z = col.maxZ + radius;
        } else if (dSq < radius * radius) {
          hit = true;
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          x = closestX + nx * radius;
          z = closestZ + nz * radius;
        }
      }
    }
  }

  clampBounds();
  return { x, z, hit };
}
