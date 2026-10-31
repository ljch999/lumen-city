import * as THREE from 'three';
import { DRIVER_SEAT, vehicleCabinOffset } from './vehicle-cabin.js';
import { isWalkable, PLAYER_RADIUS } from './navigation.js';
import { createExplorerAvatar } from './realistic-player-avatar.js';
import { setTreeCameraFocus, setNarrowPropCameraFocus } from './tree-camera-occlusion.js';

const EYE_HEIGHT = 1.7;
const CAMERA_VERTICAL_CLEARANCE = 0.1;
const CAMERA_QUERY_SPAN = 40; // The city spatial index searches 24 metres around each sample.
const DEPTH_SPLIT_HEIGHT = 120;
export const HIGH_OVERVIEW_HEIGHT = 1200;
const DEPTH_SPLIT_DISTANCE = 20;
const FAR_OVERVIEW_SPLIT_DISTANCE = 100;
const CAMERA_REPOSITION_DISTANCE = 2;
const CAMERA_NEAR_AVATAR_DISTANCE = 2.2;
const CAMERA_REPOSITION_ANGLES = [-Math.PI / 4, Math.PI / 4, -Math.PI / 2, Math.PI / 2, -3 * Math.PI / 4, 3 * Math.PI / 4, Math.PI];
const OVERVIEW_PITCH = -Math.PI / 2 + 0.01; // Match the overhead input pitch limit.
const OVERVIEW_ROOM_DISTANCE = 7.5;
const OVERVIEW_ROOM_PITCHES = [-1.2, -0.9, -0.6, -0.4];
const OVERVIEW_RECOVERY_SPEED = 24;

export function renderCityScene(renderer, scene, camera) {
  if (camera.position.y <= DEPTH_SPLIT_HEIGHT) {
    renderer.render(scene, camera);
    return;
  }
  const near = camera.near, far = camera.far, autoClear = renderer.autoClear;
  try {
    let end = far;
    const splits = camera.position.y > HIGH_OVERVIEW_HEIGHT ? [FAR_OVERVIEW_SPLIT_DISTANCE, DEPTH_SPLIT_DISTANCE] : [DEPTH_SPLIT_DISTANCE];
    for (const split of splits) {
      camera.near = split;
      camera.far = end;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      renderer.clearDepth();
      renderer.autoClear = false;
      end = split;
    }
    camera.near = near;
    camera.far = end;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  } finally {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
    renderer.autoClear = autoClear;
  }
}

function rectangleEntry(x, z, dx, dz, minX, maxX, minZ, maxZ) {
  let near = 0, far = 1;
  for (const [origin, delta, min, max] of [[x, dx, minX, maxX], [z, dz, minZ, maxZ]]) {
    if (delta === 0) {
      if (origin < min || origin > max) return Infinity;
      continue;
    }
    const a = (min - origin) / delta, b = (max - origin) / delta;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}

function heightEntry(target, point, box, entry, limit, flying) {
  const bottom = box.cameraMinY === undefined ? -Infinity : box.cameraMinY - CAMERA_VERTICAL_CLEARANCE;
  const top = flying ? box.flightMaxY : (box.cameraMaxY ?? box.flightMaxY);
  const ceiling = top === undefined ? Infinity : top + CAMERA_VERTICAL_CLEARANCE;
  const dy = point.y - target.y;
  const y = target.y + dy * entry;
  if (y >= bottom && y <= ceiling) return entry;
  if ((y < bottom && dy <= 0) || (y > ceiling && dy >= 0)) return Infinity;
  const verticalEntry = ((y < bottom ? bottom : ceiling) - target.y) / dy;
  if (verticalEntry > 1 || isWalkable(target.x + (point.x - target.x) * verticalEntry,
    target.z + (point.z - target.z) * verticalEntry, [box], limit)) return Infinity;
  return verticalEntry;
}

function visibleFraction(target, point, obstacles, limit, flying = false) {
  const x = target.x, z = target.z, dx = point.x - x, dz = point.z - z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared === 0 && (Math.abs(x) > limit || Math.abs(z) > limit)) return 0;
  let nearest = 1;
  if (point.x > limit) nearest = Math.min(nearest, (limit - x) / dx);
  if (point.x < -limit) nearest = Math.min(nearest, (-limit - x) / dx);
  if (point.z > limit) nearest = Math.min(nearest, (limit - z) / dz);
  if (point.z < -limit) nearest = Math.min(nearest, (-limit - z) / dz);
  for (const box of obstacles) {
    const top = flying ? box.flightMaxY : box.cameraMaxY;
    // A flying player can enter a building or its camera clearance; let the camera leave it.
    if (flying && target.y <= top + CAMERA_VERTICAL_CLEARANCE &&
        target.y >= (box.cameraMinY === undefined ? -Infinity : box.cameraMinY - CAMERA_VERTICAL_CLEARANCE)) {
      if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ) continue;
      const offsetX = x - THREE.MathUtils.clamp(x, box.minX, box.maxX);
      const offsetZ = z - THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
      if (offsetX * dx + offsetZ * dz > 0 || (offsetX === 0 && offsetZ === 0 &&
          ((x === box.minX && dx < 0) || (x === box.maxX && dx > 0) ||
           (z === box.minZ && dz < 0) || (z === box.maxZ && dz > 0)))) continue;
    }
    if (lengthSquared === 0) {
      if (!isWalkable(x, z, [box], limit)) nearest = Math.min(nearest, heightEntry(target, point, box, 0, limit, flying));
      continue;
    }
    const { minX, maxX, minZ, maxZ } = box, r = PLAYER_RADIUS;
    if (rectangleEntry(x, z, dx, dz, minX - r, maxX + r, minZ - r, maxZ + r) > nearest) continue;
    let entry = Math.min(
      rectangleEntry(x, z, dx, dz, minX - r, maxX + r, minZ, maxZ),
      rectangleEntry(x, z, dx, dz, minX, maxX, minZ - r, maxZ + r));
    for (const cx of [minX, maxX]) for (const cz of [minZ, maxZ]) {
      const ox = x - cx, oz = z - cz, b = ox * dx + oz * dz;
      const c = ox * ox + oz * oz - r * r;
      const discriminant = b * b - lengthSquared * c;
      if (discriminant <= 0) continue;
      const cornerEntry = (-b - Math.sqrt(discriminant)) / lengthSquared;
      const exit = (-b + Math.sqrt(discriminant)) / lengthSquared;
      if (exit >= 0 && cornerEntry <= entry) entry = Math.max(0, cornerEntry);
    }
    if (entry > nearest) continue;
    entry = heightEntry(target, point, box, entry, limit, flying);
    nearest = Math.min(nearest, entry);
  }
  return nearest < 1 ? Math.max(0, nearest - 0.001 / Math.hypot(dx, point.y - target.y, dz)) : 1;
}

export function createCameraRig(scene, camera, obstaclesAt, limit, groundAt, vehicle, cameraSlabs = [], avatarSurfaceAt = groundAt) {
  let avatarFloor = 0;
  const avatar = createExplorerAvatar((x, z) => avatarSurfaceAt(x, z, avatarFloor));
  scene.add(avatar.group);
  const slabs = cameraSlabs.map((slab) => ({ ...slab, cameraMinY: slab.minY, cameraMaxY: slab.maxY, flightMaxY: slab.maxY }));
  const target = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const candidate = new THREE.Vector3();
  const treeFocus = new THREE.Vector3();
  const vehicleRotation = new THREE.Quaternion();
  const viewQuaternion = new THREE.Quaternion();
  const viewRotation = new THREE.Euler(0, 0, 0, 'YXZ');
  let reset = true, overviewRecovering = false;

  function obstaclesAlong(from, to, flying = false, fadeNarrowProps = false) {
    const obstacles = new Set(slabs);
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / CAMERA_QUERY_SPAN));
    const low = Math.min(from.y, to.y) - CAMERA_VERTICAL_CLEARANCE, high = Math.max(from.y, to.y) + CAMERA_VERTICAL_CLEARANCE;
    for (let i = 0; i < steps; i += 1) {
      const t = (i + 0.5) / steps;
      for (const obstacle of obstaclesAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, low, high)) {
        if (fadeNarrowProps && (obstacle.kind === 'streetlight' || obstacle.kind === 'traffic-signal')) continue;
        if (!flying || (obstacle.kind === 'building' && Number.isFinite(obstacle.flightMaxY))) obstacles.add(obstacle);
      }
    }
    return [...obstacles];
  }

  return {
    reset() { reset = true; },
    update(position, state, moving, delta, syncPassenger = false, preserveHeading = false) {
      if (!state.groundOverview) overviewRecovering = false;
      avatarFloor = position.y - EYE_HEIGHT - (state.jumpHeight ?? 0);
      avatar.group.visible = state.observing || state.view === 'third';
      if (syncPassenger) avatar.moveReference(position.x - avatar.group.position.x, position.y - EYE_HEIGHT - avatar.group.position.y, position.z - avatar.group.position.z);
      if (state.mode === 'drive') {
        const cabin = vehicleCabinOffset(vehicle.group);
        vehicle.group.updateWorldMatrix(true, false);
        vehicle.group.localToWorld(avatar.group.position.set(DRIVER_SEAT.x, cabin.y, DRIVER_SEAT.z + cabin.z));
        vehicle.group.getWorldQuaternion(avatar.group.quaternion);
        vehicle.group.getWorldScale(avatar.group.scale);
      } else {
        avatar.group.position.set(position.x, position.y - EYE_HEIGHT, position.z);
        avatar.group.rotation.set(state.mode === 'bike' ? state.bicyclePitch : 0, state.bodyYaw,
          state.mode === 'bike' ? state.bicycleRoll + state.bicycleLean : 0, 'YXZ');
        avatar.group.scale.set(1, 1, 1);
      }
      if (!syncPassenger) avatar.update(moving && (state.mode === 'walk' || state.mode === 'train' || state.mode === 'bus' || state.mode === 'lift' || state.mode === 'bike'), delta, state.mode, state.jumpHeight, state.jumping, state.bicyclePhase, state.mode === 'drive' ? vehicle.steeringAngle : state.mode === 'bike' ? state.bicycleSteering : 0);
      if (state.mode === 'bike') avatar.group.updateWorldMatrix(true, false);
      if (state.observing) {
        avatar.group.visible = camera.position.distanceToSquared(position) >= CAMERA_NEAR_AVATAR_DISTANCE ** 2;
        setTreeCameraFocus(null);
        setNarrowPropCameraFocus(null);
        return;
      }
      if (state.view === 'first') {
        setTreeCameraFocus(null);
        setNarrowPropCameraFocus(null);
        camera.position.copy(position);
        if (state.mode === 'bike') avatar.group.localToWorld(camera.position.set(0, 1.55, -0.02));
        if (state.mode === 'drive') {
          const cabin = vehicleCabinOffset(vehicle.group);
          vehicle.group.localToWorld(camera.position.set(DRIVER_SEAT.x, 1.25 + cabin.y, DRIVER_SEAT.z + cabin.z));
          vehicle.group.getWorldQuaternion(vehicleRotation);
          viewRotation.set(state.pitch, state.yaw - vehicle.heading, 0, 'YXZ');
          camera.quaternion.copy(vehicleRotation).multiply(viewQuaternion.setFromEuler(viewRotation));
        } else camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
        reset = true;
        return;
      }
      target.set(position.x, position.y - (state.mode === 'drive' ? 0.2 : 0.4), position.z);
      if (state.mode === 'bike') avatar.group.localToWorld(target.set(0, 1.3, 0));
      const pitch = state.groundOverview ? OVERVIEW_PITCH : state.pitch;
      let horizontal = Math.cos(pitch);
      const dx = Math.sin(state.yaw) * horizontal;
      const dz = Math.cos(state.yaw) * horizontal;
      const distance = state.followDistance;
      desired.set(target.x + dx * distance, target.y - Math.sin(pitch) * distance, target.z + dz * distance);
      const flying = state.mode === 'fly';
      const fadeNarrowProps = state.mode === 'walk';
      const avoidObstacles = state.mode === 'walk' || state.mode === 'drive' || state.mode === 'bike' || state.mode === 'bus' || state.mode === 'train' || state.mode === 'lift' || flying;
      let obstacles = avoidObstacles ? obstaclesAlong(target, desired, flying, fadeNarrowProps) : null;
      let reposition = false, overviewConstrained = false;
      if (obstacles) {
        let fraction = visibleFraction(target, desired, obstacles, limit, flying);
        if (state.groundOverview && fraction * distance < OVERVIEW_ROOM_DISTANCE) {
          overviewConstrained = overviewRecovering = true;
          for (const angle of OVERVIEW_ROOM_PITCHES) {
            candidate.set(target.x + Math.sin(state.yaw) * Math.cos(angle) * distance,
              target.y - Math.sin(angle) * distance, target.z + Math.cos(state.yaw) * Math.cos(angle) * distance);
            const nearby = obstaclesAlong(target, candidate, false, fadeNarrowProps);
            const visible = visibleFraction(target, candidate, nearby, limit);
            if (visible > fraction) { desired.copy(candidate); obstacles = nearby; fraction = visible; horizontal = Math.cos(angle); }
            if (fraction * distance >= OVERVIEW_ROOM_DISTANCE) break;
          }
        }
        if (state.mode === 'walk' && !preserveHeading && fraction * distance < CAMERA_REPOSITION_DISTANCE) {
          for (const angle of CAMERA_REPOSITION_ANGLES) {
            candidate.set(target.x + Math.sin(state.yaw + angle) * horizontal * distance,
              desired.y, target.z + Math.cos(state.yaw + angle) * horizontal * distance);
            const nearby = obstaclesAlong(target, candidate, false, fadeNarrowProps);
            const visible = visibleFraction(target, candidate, nearby, limit);
            if (visible * distance < Math.min(CAMERA_REPOSITION_DISTANCE, distance * 0.8)) continue;
            desired.copy(candidate);
            obstacles = nearby;
            fraction = visible;
            reposition = true;
            break;
          }
        }
        desired.lerp(target, 1 - fraction);
      }
      if (state.mode === 'fly') {
        desired.x = THREE.MathUtils.clamp(desired.x, -limit, limit);
        desired.z = THREE.MathUtils.clamp(desired.z, -limit, limit);
      }
      const ground = groundAt(desired.x, desired.z);
      const raisedByGround = desired.y < (ground === null ? 0 : ground) + 0.3;
      desired.y = Math.max((ground === null ? 0 : ground) + 0.3, desired.y);
      if (reset) {
        camera.position.copy(desired);
      } else {
        let blend = 1 - Math.exp(-12 * delta);
        if (overviewRecovering) {
          const remaining = camera.position.distanceTo(desired);
          if (remaining > 0) blend = Math.min(blend, OVERVIEW_RECOVERY_SPEED * delta / remaining);
        }
        camera.position.lerp(desired, blend);
      }
      if (obstacles) camera.position.lerp(target, 1 - visibleFraction(target, camera.position, reset ? obstacles : obstaclesAlong(target, camera.position, flying, fadeNarrowProps), limit, flying));
      if (state.mode === 'fly') {
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -limit, limit);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -limit, limit);
      }
      const cameraGround = groundAt(camera.position.x, camera.position.z);
      camera.position.y = Math.max((cameraGround === null ? 0 : cameraGround) + 0.3, camera.position.y);
      if (reposition && Math.hypot(camera.position.x - target.x, camera.position.z - target.z) > 0.001) {
        state.yaw = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);
      }
      const horizontalDistance = Math.hypot(camera.position.x - target.x, camera.position.z - target.z);
      const avatarDistance = camera.position.distanceTo(target);
      const nearAvatar = (state.mode === 'walk' || flying) && avatarDistance < CAMERA_NEAR_AVATAR_DISTANCE &&
        camera.position.y > position.y - 1.9 && camera.position.y < position.y + 0.3;
      avatar.group.visible = avatarDistance > 0.8 && !nearAvatar;
      if (state.mode === 'drive' || avatar.group.visible && (state.mode === 'walk' || state.mode === 'bike' || flying)) {
        treeFocus.copy(state.mode === 'drive' || state.mode === 'bike' ? target : avatar.group.position);
        if (state.mode === 'walk' || flying) treeFocus.y += 0.9;
        setTreeCameraFocus(treeFocus, camera.position, state.mode === 'drive' ? 3.1 : state.mode === 'bike' ? 1.8 : 1.05);
      } else setTreeCameraFocus(null);
      setNarrowPropCameraFocus(fadeNarrowProps && avatar.group.visible ? treeFocus : null, camera.position, 1.05);
      if (camera.position.distanceToSquared(target) < 1e-8) camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
      else if (raisedByGround && (state.mode === 'walk' || flying) && state.pitch > 0) {
        lookTarget.copy(target);
        lookTarget.y = camera.position.y + Math.tan(state.pitch) * horizontalDistance;
        camera.lookAt(lookTarget);
      } else camera.lookAt(target);
      if (state.groundOverview) {
        // Manual look continues from the visible camera angle while the ceiling constrains the view.
        viewRotation.setFromQuaternion(camera.quaternion, 'YXZ');
        state.pitch = viewRotation.x;
        if (!overviewConstrained && camera.position.distanceToSquared(desired) < 0.01) overviewRecovering = false;
      }
      reset = false;
    },
  };
}
