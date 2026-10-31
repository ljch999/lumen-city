import * as THREE from 'three';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WHEEL_RADIUS = 0.34;
const HALF_WIDTH = 0.43;
const HALF_LENGTH = 0.96;
const SPEED = 3.5;
const ACCELERATION = 1.8;
const BRAKING = 3;
const metal = new THREE.MeshStandardMaterial({ color: 0xa1b4b5, metalness: 0.65, roughness: 0.4 });
const dark = new THREE.MeshStandardMaterial({ color: 0x26383d, roughness: 0.76, metalness: 0.15 });
const tire = new THREE.MeshStandardMaterial({ color: 0x202729, roughness: 0.92 });
const skin = new THREE.MeshStandardMaterial({ color: 0xbc9478, roughness: 0.86 });
const pants = new THREE.MeshStandardMaterial({ color: 0x344550, roughness: 0.94 });
const shoe = new THREE.MeshStandardMaterial({ color: 0xd0d0c2, roughness: 0.9 });
const frameColors = [0x559e9a, 0xb86b4e];
const clothingColors = [0x557987, 0x9b705b];
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 10);
const sphereGeometry = new THREE.SphereGeometry(1, 14, 10);
const tireGeometry = new THREE.TorusGeometry(WHEEL_RADIUS - 0.034, 0.034, 7, 24);
const rimGeometry = new THREE.TorusGeometry(WHEEL_RADIUS - 0.065, 0.012, 5, 24);
const shadowGeometry = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x172629, transparent: true, opacity: 0.16, depthWrite: false });

function piece(group, geometry, material, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

function link(group, material, a, b, radius) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const direction = to.clone().sub(from);
  const mesh = piece(group, cylinderGeometry, material, from.clone().add(to).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function combine(group) {
  group.updateMatrixWorld(true);
  const parts = new Map();
  group.traverse((item) => {
    if (!item.isMesh) return;
    const geometry = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
    geometry.applyMatrix4(item.matrixWorld);
    if (!parts.has(item.material)) parts.set(item.material, []);
    parts.get(item.material).push(geometry);
  });
  const merged = new THREE.Group();
  for (const [material, pieces] of parts) {
    const geometry = mergeGeometries(pieces);
    if (!geometry) throw new Error('滨海骑行者模型无法合并');
    for (const item of pieces) item.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    merged.add(mesh);
  }
  return merged;
}

function makeWheel(z) {
  const parts = new THREE.Group();
  piece(parts, tireGeometry, tire, [0, 0, 0]).rotation.y = Math.PI / 2;
  piece(parts, rimGeometry, metal, [0, 0, 0]).rotation.y = Math.PI / 2;
  for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4]) {
    const spoke = piece(parts, boxGeometry, metal, [0, 0, 0], [0.012, 0.55, 0.012]);
    spoke.rotation.x = angle;
  }
  const hub = piece(parts, cylinderGeometry, dark, [0, 0, 0], [0.045, 0.1, 0.045]);
  hub.rotation.z = Math.PI / 2;
  const wheel = new THREE.Group();
  wheel.name = 'cyclist wheel';
  wheel.position.set(0, WHEEL_RADIUS, z);
  wheel.add(combine(parts));
  return wheel;
}

const up = new THREE.Vector3(0, 1, 0), segment = new THREE.Vector3();
function positionSegment(mesh, a, b, radius) {
  const direction = segment.subVectors(b, a);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.scale.set(radius, direction.length(), radius);
  mesh.quaternion.setFromUnitVectors(up, direction.normalize());
}

function makeCyclist(index) {
  const group = new THREE.Group();
  group.name = 'waterfront cyclist';
  const frame = new THREE.MeshStandardMaterial({ color: frameColors[index], roughness: 0.42, metalness: 0.45 });
  const top = new THREE.MeshStandardMaterial({ color: clothingColors[index], roughness: 0.89 });
  const helmet = new THREE.MeshStandardMaterial({ color: index ? 0xe9ddd0 : 0x445f64, roughness: 0.55 });
  const fixed = new THREE.Group();
  const rear = [0, WHEEL_RADIUS, 0.62], axle = [0, 0.48, 0.05], seat = [0, 1.02, 0.21], front = [0, WHEEL_RADIUS, -0.62], handle = [0, 1.09, -0.48];
  for (const [a, b] of [[rear, axle], [axle, seat], [seat, rear], [seat, handle], [handle, axle], [front, handle]]) link(fixed, frame, a, b, 0.028);
  link(fixed, metal, [0, 0.98, 0.21], [0, 1.12, 0.21], 0.018);
  piece(fixed, boxGeometry, dark, [0, 1.10, 0.19], [0.18, 0.055, 0.28]);
  link(fixed, metal, [-0.34, 1.10, -0.48], [0.34, 1.10, -0.48], 0.025);
  for (const side of [-1, 1]) {
    link(fixed, dark, [side * 0.32, 1.1, -0.48], [side * 0.38, 1.1, -0.44], 0.03);
    link(fixed, top, [side * 0.18, 1.38, -0.04], [side * 0.28, 1.19, -0.31], 0.07);
    link(fixed, top, [side * 0.28, 1.19, -0.31], [side * 0.31, 1.10, -0.46], 0.055);
    piece(fixed, sphereGeometry, skin, [side * 0.31, 1.10, -0.46], [0.045, 0.045, 0.045]);
  }
  link(fixed, top, [0, 1.13, 0.16], [0, 1.45, -0.09], 0.18);
  piece(fixed, sphereGeometry, skin, [0, 1.57, -0.13], [0.10, 0.125, 0.105]);
  piece(fixed, sphereGeometry, helmet, [0, 1.63, -0.13], [0.115, 0.09, 0.12]);
  piece(fixed, boxGeometry, dark, [0, 1.63, -0.245], [0.13, 0.023, 0.03]);
  piece(fixed, sphereGeometry, dark, [0, 1.12, 0.19], [0.16, 0.13, 0.10]);
  const headlight = new THREE.MeshBasicMaterial({ color: 0xffe6ad });
  piece(fixed, boxGeometry, headlight, [0, 0.95, -0.52], [0.12, 0.08, 0.05]);
  group.add(combine(fixed));
  const shadow = piece(group, shadowGeometry, shadowMaterial, [0, 0.015, 0], [0.5, 1, 1.05]);
  shadow.name = 'cyclist shadow';
  shadow.renderOrder = 1;
  const wheels = [makeWheel(-0.62), makeWheel(0.62)];
  group.add(...wheels);
  const limbs = new THREE.InstancedMesh(cylinderGeometry, pants, 4);
  const shoes = new THREE.InstancedMesh(sphereGeometry, shoe, 2);
  const pedals = new THREE.InstancedMesh(boxGeometry, dark, 2);
  for (const mesh of [limbs, shoes, pedals]) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(limbs, shoes, pedals);
  const legs = [-1, 1].map((side) => {
    const upper = new THREE.Object3D(), lower = new THREE.Object3D();
    const foot = new THREE.Object3D(), pedal = new THREE.Object3D();
    foot.scale.set(0.08, 0.05, 0.12);
    pedal.scale.set(0.18, 0.04, 0.10);
    return { side, upper, lower, foot, pedal };
  });
  return { group, wheels, legs, limbs, shoes, pedals };
}

const hipPoint = new THREE.Vector3(), pedalPoint = new THREE.Vector3(), kneePoint = new THREE.Vector3();
function animate(cyclist) {
  for (const wheel of cyclist.wheels) wheel.rotation.x = cyclist.wheelPhase;
  cyclist.legs.forEach((leg, index) => {
    const phase = cyclist.pedalPhase + (leg.side > 0 ? Math.PI : 0);
    const hip = hipPoint.set(leg.side * 0.12, 1.11, 0.15);
    const pedal = pedalPoint.set(leg.side * 0.14, 0.48 + Math.cos(phase) * 0.13, 0.05 + Math.sin(phase) * 0.13);
    const dy = pedal.y - hip.y, dz = pedal.z - hip.z;
    const distance = Math.hypot(dy, dz), upper = 0.41, lower = 0.41;
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
    const knee = kneePoint.set(leg.side * 0.13, hip.y + dy * along / distance - dz * bend / distance, hip.z + dz * along / distance + dy * bend / distance);
    positionSegment(leg.upper, hip, knee, 0.073);
    positionSegment(leg.lower, knee, pedal, 0.055);
    leg.foot.position.copy(pedal);
    leg.pedal.position.copy(pedal).y -= 0.05;
    for (const object of [leg.upper, leg.lower, leg.foot, leg.pedal]) object.updateMatrix();
    cyclist.limbs.setMatrixAt(index * 2, leg.upper.matrix);
    cyclist.limbs.setMatrixAt(index * 2 + 1, leg.lower.matrix);
    cyclist.shoes.setMatrixAt(index, leg.foot.matrix);
    cyclist.pedals.setMatrixAt(index, leg.pedal.matrix);
  });
  for (const mesh of [cyclist.limbs, cyclist.shoes, cyclist.pedals]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (!mesh.boundingSphere) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 0.4; }
  }
}

function bounds(x, z, yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const width = c * HALF_WIDTH + s * HALF_LENGTH, length = s * HALF_WIDTH + c * HALF_LENGTH;
  return { minX: x - width, maxX: x + width, minZ: z - length, maxZ: z + length };
}

function overlaps(a, b, margin = 0) {
  return a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
}

function nearPlayer(box, player, ground, margin = 0.45) {
  if (player.y - ground > 3.5) return false;
  const x = Math.max(box.minX, Math.min(player.x, box.maxX));
  const z = Math.max(box.minZ, Math.min(player.z, box.maxZ));
  return Math.hypot(player.x - x, player.z - z) < margin;
}

// Two lanes share the existing waterfront cycle path. Obstacles retain identity
// as they move so pedestrians, the player and traffic use the same live box.
export function createWaterfrontCyclists(scene, { centerX, minZ, maxZ, obstaclesAt, pedestrians, groundHeight, registerObstacle }) {
  if (![centerX, minZ, maxZ].every(Number.isFinite) || maxZ - minZ < 20 || typeof obstaclesAt !== 'function' || typeof groundHeight !== 'function' || typeof registerObstacle !== 'function' || !Array.isArray(pedestrians)) {
    throw new Error('滨海骑行者需要有效的车道、地面和碰撞查询');
  }
  const cyclists = [-1, 1].map((side, index) => {
    const cyclist = makeCyclist(index), x = centerX + side * 1.1;
    const z = side < 0 ? minZ + 25 : maxZ - 25;
    const direction = side < 0 ? 1 : -1;
    const ground = groundHeight(x, z);
    if (ground === null || !Number.isFinite(ground)) throw new Error(`滨海骑行车道无可用地面：(${x}, ${z})`);
    Object.assign(cyclist, { x, z, direction, ground, yaw: direction > 0 ? Math.PI : 0, speed: 0, wheelPhase: 0, pedalPhase: index * Math.PI, blocked: 0, turning: 0 });
    cyclist.obstacle = { ...bounds(x, z, cyclist.yaw), kind: 'vehicle', role: 'cyclist' };
    cyclist.group.position.set(x, ground, z);
    cyclist.group.rotation.y = cyclist.yaw;
    scene.add(cyclist.group);
    registerModelFlightBounds(cyclist.obstacle, cyclist.group, () => {
      for (const mesh of [cyclist.limbs, cyclist.shoes, cyclist.pedals]) mesh.computeBoundingBox();
    });
    registerObstacle(cyclist.obstacle);
    animate(cyclist);
    return cyclist;
  });
  function clear(cyclist, box, player) {
    return !nearPlayer(box, player, cyclist.ground) &&
      !obstaclesAt(cyclist.x, cyclist.z).some((other) => other !== cyclist.obstacle && overlaps(box, other, 0.1)) &&
      !pedestrians.some((other) => overlaps(box, other, 0.18));
  }
  function advance(cyclist, delta, player) {
    if (cyclist.turning) {
      const amount = Math.min(delta * Math.PI / 0.9, Math.PI - cyclist.turning);
      const yaw = cyclist.yaw + amount;
      const box = bounds(cyclist.x, cyclist.z, yaw);
      if (!clear(cyclist, box, player)) return;
      cyclist.yaw = yaw;
      cyclist.turning += amount;
      if (cyclist.turning >= Math.PI - 0.00001) {
        cyclist.turning = 0;
        cyclist.direction *= -1;
        cyclist.yaw = cyclist.direction > 0 ? Math.PI : 0;
        cyclist.blocked = 0;
      }
      Object.assign(cyclist.obstacle, bounds(cyclist.x, cyclist.z, cyclist.yaw));
      cyclist.group.rotation.y = cyclist.yaw;
      return;
    }
    const others = obstaclesAt(cyclist.x, cyclist.z).filter((box) => box !== cyclist.obstacle).concat(pedestrians);
    let nearest = Infinity;
    for (const box of others) {
      if (box.minX >= cyclist.obstacle.maxX + 0.35 || box.maxX <= cyclist.obstacle.minX - 0.35) continue;
      const gap = cyclist.direction > 0 ? box.minZ - cyclist.obstacle.maxZ : cyclist.obstacle.minZ - box.maxZ;
      if (gap >= -0.1) nearest = Math.min(nearest, Math.max(0, gap));
    }
    if (player.y - cyclist.ground < 3.5 && Math.abs(player.x - cyclist.x) < HALF_WIDTH + 0.6) {
      const gap = (player.z - cyclist.z) * cyclist.direction - HALF_LENGTH - 0.45;
      if (gap >= -0.1) nearest = Math.min(nearest, Math.max(0, gap));
    }
    const target = Math.min(SPEED, Math.sqrt(2 * BRAKING * Math.max(0, nearest - 0.5)));
    cyclist.speed = Math.min(target, cyclist.speed + ACCELERATION * delta);
    const z = THREE.MathUtils.clamp(cyclist.z + cyclist.direction * cyclist.speed * delta, minZ, maxZ);
    const candidate = bounds(cyclist.x, z, cyclist.yaw);
    if (!clear(cyclist, candidate, player)) {
      cyclist.speed = 0;
      cyclist.blocked += delta;
    } else {
      const distance = Math.abs(z - cyclist.z);
      cyclist.z = z;
      cyclist.blocked = distance < 0.0001 && target < 0.01 ? cyclist.blocked + delta : 0;
      cyclist.wheelPhase -= distance / WHEEL_RADIUS;
      cyclist.pedalPhase += distance * Math.PI * 2 / 3;
      cyclist.group.position.z = z;
      Object.assign(cyclist.obstacle, candidate);
      animate(cyclist);
    }
    if (z === minZ || z === maxZ || cyclist.blocked > 6) {
      cyclist.speed = 0;
      cyclist.turning = 0.000001;
    }
  }
  return {
    obstacles: cyclists.map((cyclist) => cyclist.obstacle),
    update(delta, player, viewer = player) {
      const steps = Math.max(1, Math.ceil(delta / 0.05)), step = delta / steps;
      for (let i = 0; i < steps; i += 1) for (const cyclist of cyclists) advance(cyclist, step, player);
      for (const cyclist of cyclists) cyclist.group.visible = Math.hypot(cyclist.x - viewer.x, cyclist.z - viewer.z) < Math.min(650, 230 + Math.max(0, viewer.y) * 1.2);
    },
  };
}
