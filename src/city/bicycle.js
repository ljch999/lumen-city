import * as THREE from 'three';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { createRideBicycle } from '../standing-ride/ride-bicycle.js';
import { RIDE_RIGS } from '../standing-ride/ride-rig.js';
import { isWalkable, PLAYER_RADIUS } from './navigation.js';

const HALF_WIDTH = 0.48;
const HALF_LENGTH = 1.12;
const EYE_HEIGHT = 1.7;
const MAX_BANK = 0.14;
const MAX_STEER = 0.3;
export const BICYCLE_MODEL_SCALE = 0.22;
const MODEL_SCALE = BICYCLE_MODEL_SCALE;
const RIG = RIDE_RIGS.tall;
const HEAD = new THREE.Vector3(...RIG.bike.headTop, 0);
const STEERING_AXIS = HEAD.clone().sub(new THREE.Vector3(...RIG.bike.frontAxle, 0)).normalize();

// Grip coordinates are in the bicycle model's +X-forward frame; the rider uses -Z forward.
export function bicycleGrip(side, steeringAngle) {
  const bike = RIG.bike;
  const point = new THREE.Vector3(...bike.grip.point, side * bike.grip.z).sub(HEAD).applyAxisAngle(STEERING_AXIS, steeringAngle).add(HEAD).multiplyScalar(MODEL_SCALE);
  return new THREE.Vector3(point.z, point.y, -point.x);
}

function splitSteeringParts(mesh, isSteered, pivot) {
  const geometry = mesh.geometry, fixed = [], steered = [];
  for (const [name, { start, count }] of Object.entries(mesh.userData.parts)) {
    (isSteered(name) ? steered : fixed).push({ name, start, count });
  }
  if (!fixed.length || !steered.length) throw new Error(`自行车部件无法拆分转向结构：${mesh.name}`);
  const rotatingGeometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    for (const [parts, target] of [[fixed, geometry], [steered, rotatingGeometry]]) {
      const array = new attribute.array.constructor(parts.reduce((sum, part) => sum + part.count, 0) * attribute.itemSize);
      let offset = 0;
      for (const part of parts) {
        const values = attribute.array.subarray(part.start * attribute.itemSize, (part.start + part.count) * attribute.itemSize);
        array.set(values, offset); offset += values.length;
      }
      target.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize, attribute.normalized));
    }
  }
  for (const target of [geometry, rotatingGeometry]) { target.computeBoundingBox(); target.computeBoundingSphere(); }
  const rotating = new THREE.Mesh(rotatingGeometry, mesh.material);
  rotating.name = `${mesh.name}-steering`;
  const ranges = (parts) => {
    let start = 0;
    return Object.freeze(Object.fromEntries(parts.map((part) => {
      const range = Object.freeze({ start, count: part.count }); start += part.count;
      return [part.name, range];
    })));
  };
  mesh.userData.parts = ranges(fixed);
  rotating.userData.parts = ranges(steered);
  rotating.castShadow = mesh.castShadow; rotating.receiveShadow = mesh.receiveShadow;
  rotating.position.copy(HEAD).negate();
  pivot.add(rotating);
}

function createSteeringAssembly(model) {
  const pivot = new THREE.Group();
  pivot.name = 'bicycle steering';
  pivot.position.copy(HEAD);
  model.group.add(pivot);
  splitSteeringParts(model.parts.frame, (name) => name.startsWith('fork-') || name.startsWith('dropout-front'), pivot);
  splitSteeringParts(model.parts.dark, (name) => name === 'stem' || name.startsWith('bar-') || name.startsWith('brake-') ||
    name === 'lamp-mount' || name === 'lens-rim' || name === 'bell-ring' || name === 'axle-front' ||
    name.startsWith('hub-ring-front') || name.startsWith('fender-lining-front'), pivot);
  for (const [part, name] of [['tyres', 'tyre-front'], ['rims', 'rim-front'], ['hubs', 'hub-front'], ['fenders', 'fender-front']]) {
    splitSteeringParts(model.parts[part], (item) => item === name || item.startsWith(`${name}-`), pivot);
  }
  for (const part of [model.parts.grips, model.parts.bell, model.parts.lamp, model.parts.lens, model.parts.wheels.front.group]) {
    part.position.sub(HEAD);
    pivot.add(part);
  }
  return pivot;
}

function bicycleShadow() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
    const radius = Math.hypot((x - 31.5) / 31.5, (y - 31.5) / 31.5);
    pixels[(y * 64 + x) * 4 + 3] = Math.round(Math.max(0, 1 - radius) ** 1.5 * 85);
  }
  const texture = new THREE.DataTexture(pixels, 64, 64, THREE.RGBAFormat);
  texture.needsUpdate = true;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  shadow.name = 'bicycle contact shadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  return shadow;
}

function overlaps(x, z, heading, box, halfWidth, halfLength) {
  const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
  const forwardX = -Math.sin(heading), forwardZ = -Math.cos(heading);
  const boxX = (box.minX + box.maxX) / 2, boxZ = (box.minZ + box.maxZ) / 2;
  const boxWidth = (box.maxX - box.minX) / 2, boxDepth = (box.maxZ - box.minZ) / 2;
  const dx = boxX - x, dz = boxZ - z, margin = 0.05;
  if (Math.abs(dx) >= boxWidth + Math.abs(rightX) * halfWidth + Math.abs(forwardX) * halfLength + margin) return false;
  if (Math.abs(dz) >= boxDepth + Math.abs(rightZ) * halfWidth + Math.abs(forwardZ) * halfLength + margin) return false;
  if (Math.abs(dx * rightX + dz * rightZ) >= halfWidth + Math.abs(rightX) * boxWidth + Math.abs(rightZ) * boxDepth + margin) return false;
  if (Math.abs(dx * forwardX + dz * forwardZ) >= halfLength + Math.abs(forwardX) * boxWidth + Math.abs(forwardZ) * boxDepth + margin) return false;
  return true;
}

function createSingleBicycle(scene, city, groundAt, start) {
  const model = createRideBicycle(RIG);
  const steeringAssembly = createSteeringAssembly(model);
  const group = new THREE.Group();
  group.name = 'player bicycle';
  group.rotation.order = 'YXZ';
  model.group.scale.setScalar(MODEL_SCALE);
  model.group.rotation.y = Math.PI / 2;
  const bank = new THREE.Group();
  bank.name = 'bicycle banking';
  bank.add(model.group);
  group.add(bank);
  group.add(bicycleShadow());
  const obstacle = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'player-vehicle', role: 'bicycle', parked: true };
  registerModelFlightBounds(obstacle, group);
  let heading = 0, speed = 0, wheelAngle = 0, pedalPhase = 0, lean = 0, steeringAngle = 0;
  const nearby = (x, z) => (city.nearbyObstacles ? city.nearbyObstacles(x, z) : city.obstacles).concat(city.pedestrianObstacles);
  const otherObstacles = (x, z) => nearby(x, z).filter((box) => box !== obstacle);

  function animate() {
    const bike = RIG.bike;
    const legs = [-1, 1].map((side) => {
      const angle = pedalPhase + (side === 1 ? 0 : Math.PI);
      return { side, pedal: [bike.bottomBracket[0] + bike.crankLength * Math.cos(angle), bike.bottomBracket[1] + bike.crankLength * Math.sin(angle), side * bike.pedalZ] };
    });
    model.update({ body: {}, kickstand: obstacle.parked ? 1 : 0, wheelAngle, crankAngle: pedalPhase, chainTravel: -pedalPhase * bike.chainringRadius, legs });
  }

  function setObstacle(halfWidth, halfLength) {
    const width = Math.abs(Math.cos(heading)) * halfWidth + Math.abs(Math.sin(heading)) * halfLength;
    const depth = Math.abs(Math.sin(heading)) * halfWidth + Math.abs(Math.cos(heading)) * halfLength;
    Object.assign(obstacle, { minX: group.position.x - width, maxX: group.position.x + width, minZ: group.position.z - depth, maxZ: group.position.z + depth });
  }

  function surfaceAt(x, z, angle) {
    const rightX = Math.cos(angle), rightZ = -Math.sin(angle), frontX = -Math.sin(angle), frontZ = -Math.cos(angle);
    const heights = [];
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const px = x + side * rightX * HALF_WIDTH + end * frontX * HALF_LENGTH;
      const pz = z + side * rightZ * HALF_WIDTH + end * frontZ * HALF_LENGTH;
      if (Math.abs(px) > city.limit || Math.abs(pz) > city.limit) return null;
      const height = groundAt(px, pz);
      if (height === null) return null;
      heights.push(height);
    }
    const height = groundAt(x, z);
    if (height === null || Math.max(height, ...heights) - Math.min(height, ...heights) > 0.8) return null;
    return {
      height,
      pitch: Math.atan2((heights[1] + heights[3] - heights[0] - heights[2]) / 2, HALF_LENGTH * 2),
      roll: Math.atan2((heights[2] + heights[3] - heights[0] - heights[1]) / 2, HALF_WIDTH * 2),
    };
  }

  function tryMove(x, z, angle) {
    const surface = surfaceAt(x, z, angle);
    if (!surface) return false;
    // Include the rider and the full range of banking, so turning or straightening cannot swing through an obstacle.
    const halfWidth = Math.max(HALF_WIDTH, 0.33 + 1.8 * Math.sin(Math.min(Math.PI / 2, Math.abs(surface.roll) + MAX_BANK)));
    const halfLength = Math.max(HALF_LENGTH, 1.02 * Math.cos(surface.pitch) + 1.8 * Math.abs(Math.sin(surface.pitch)));
    if (otherObstacles(x, z).some((box) => overlaps(x, z, angle, box, halfWidth, halfLength))) return false;
    group.position.set(x, surface.height, z);
    group.rotation.set(surface.pitch, angle, surface.roll, 'YXZ');
    heading = angle;
    setObstacle(halfWidth, halfLength);
    return true;
  }

  function supported(x, z) {
    return [[0, 0], [-PLAYER_RADIUS, 0], [PLAYER_RADIUS, 0], [0, -PLAYER_RADIUS], [0, PLAYER_RADIUS]].every(([dx, dz]) => {
      const px = x + dx, pz = z + dz;
      return Math.abs(px) <= city.limit && Math.abs(pz) <= city.limit && groundAt(px, pz) !== null;
    });
  }

  function clearPath(fromX, fromZ, toX, toZ) {
    const steps = Math.max(1, Math.ceil(Math.hypot(toX - fromX, toZ - fromZ) / 0.2));
    for (let i = 0; i <= steps; i += 1) {
      const x = THREE.MathUtils.lerp(fromX, toX, i / steps), z = THREE.MathUtils.lerp(fromZ, toZ, i / steps);
      if (!supported(x, z) || !isWalkable(x, z, otherObstacles(x, z), city.limit)) return false;
    }
    return true;
  }

  if (!tryMove(start.x, start.z, start.heading)) throw new Error(`自行车出生点被阻挡或没有安全地面：(${start.x}, ${start.z})`);
  scene.add(group);
  city.addDynamicObstacle(obstacle);
  animate();

  return {
    group,
    obstacle,
    get heading() { return heading; },
    get speed() { return speed; },
    get pedalPhase() { return pedalPhase; },
    get lean() { return lean; },
    get steeringAngle() { return steeringAngle; },
    enter(player) {
      if (Math.hypot(player.x - group.position.x, player.z - group.position.z) > 2.4) return null;
      if (!obstacle.parked || Math.abs(player.y - EYE_HEIGHT - group.position.y) > 0.8 || !clearPath(player.x, player.z, group.position.x, group.position.z)) {
        return { ok: false, reason: '附近自行车没有安全的上车路径' };
      }
      obstacle.parked = false;
      animate();
      return { ok: true };
    },
    findExit() {
      if (Math.abs(speed) > 0.05) return null;
      const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
      const frontX = -Math.sin(heading), frontZ = -Math.cos(heading);
      for (const radius of [1.1, 1.5, 2, 2.8, 3.6]) for (const side of [-1, 1]) for (const front of [0, -0.6, 0.6]) {
        const x = group.position.x + side * rightX * radius + frontX * front;
        const z = group.position.z + side * rightZ * radius + frontZ * front;
        if (!supported(x, z) || !isWalkable(x, z, nearby(x, z), city.limit) || !clearPath(group.position.x, group.position.z, x, z)) continue;
        return { x, y: groundAt(x, z) + EYE_HEIGHT, z };
      }
      return null;
    },
    park() {
      if (Math.abs(speed) > 0.05) return false;
      speed = 0;
      lean = bank.rotation.z = 0;
      steeringAngle = 0;
      steeringAssembly.quaternion.identity();
      obstacle.parked = true;
      animate();
      return true;
    },
    update(delta, throttle, steering, boost, stopping = false) {
      const oldHeading = heading;
      const input = stopping ? 0 : THREE.MathUtils.clamp(throttle, -1, 1);
      const turn = stopping ? 0 : THREE.MathUtils.clamp(steering, -1, 1);
      steeringAngle = THREE.MathUtils.damp(steeringAngle, -turn * MAX_STEER, 8, delta);
      steeringAssembly.quaternion.setFromAxisAngle(STEERING_AXIS, steeringAngle);
      const maximum = boost ? 8.5 : 6.5;
      if (stopping || input === 0) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - (stopping ? 6 : 1.6) * delta);
      else if (input > 0) speed = Math.min(maximum, speed + (speed < 0 ? 6 : 3) * input * delta);
      else speed = Math.max(-2.5, speed + (speed > 0 ? 6 : 2) * input * delta);
      if (speed > maximum) speed = Math.max(maximum, speed - 3 * delta);
      const turnRate = -turn * 1.1 * Math.min(1, Math.abs(speed) / 3) * Math.sign(speed);
      const targetLean = THREE.MathUtils.clamp(turnRate * speed * 0.035, -MAX_BANK, MAX_BANK);
      const steps = Math.max(1, Math.ceil(Math.abs(speed * delta) / 0.18), Math.ceil(Math.abs(turnRate * delta) / 0.04));
      const dt = delta / steps;
      let distance = 0;
      for (let i = 0; i < steps; i += 1) {
        const angle = heading + turnRate * dt;
        const x = group.position.x - Math.sin(angle) * speed * dt;
        const z = group.position.z - Math.cos(angle) * speed * dt;
        if (!tryMove(x, z, angle)) { speed = 0; break; }
        distance += speed * dt;
      }
      wheelAngle -= distance / (RIG.bike.tyreOuter * MODEL_SCALE);
      pedalPhase -= distance * Math.PI * 2 / 3;
      lean = THREE.MathUtils.damp(lean, speed ? targetLean : 0, 7, delta);
      bank.rotation.z = lean;
      if (distance) animate();
      return heading - oldHeading;
    },
  };
}

export function createBicycle(scene, city, groundAt) {
  const bicycles = [{ x: 11.5, z: 30, heading: 0 }, ...(city.bicycleSpawns ?? [])].map((start) => createSingleBicycle(scene, city, groundAt, start));
  let current = bicycles[0];
  return {
    get group() { return current.group; },
    get obstacle() { return current.obstacle; },
    get heading() { return current.heading; },
    get speed() { return current.speed; },
    get pedalPhase() { return current.pedalPhase; },
    get lean() { return current.lean; },
    get steeringAngle() { return current.steeringAngle; },
    enter(player) {
      const nearby = bicycles.slice().sort((a, b) =>
        Math.hypot(player.x - a.group.position.x, player.z - a.group.position.z) - Math.hypot(player.x - b.group.position.x, player.z - b.group.position.z));
      let failure = null;
      for (const bike of nearby) {
        const result = bike.enter(player);
        if (result && result.ok) { current = bike; return result; }
        if (result) failure = result;
      }
      return failure;
    },
    findExit() { return current.findExit(); },
    park() { return current.park(); },
    update(delta, throttle, steering, boost, stopping) { return current.update(delta, throttle, steering, boost, stopping); },
  };
}
