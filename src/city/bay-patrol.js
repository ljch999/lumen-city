import * as THREE from 'three';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { createTrafficVehicle } from './traffic-vehicles.js';
import { createTrafficDriver } from './vehicle-driver.js';

const HALF_WIDTH = 1.1, HALF_LENGTH = 2.25;
const SPEED = 7, ACCELERATION = 2, BRAKING = 5;

function patrolPath() {
  const points = [];
  for (let x = 420; x <= 670; x += 10) points.push(new THREE.Vector3(x, 0, -453.2));
  points.push(new THREE.Vector3(678, 0, -453.2), new THREE.Vector3(681, 0, -455.5));
  for (let i = 1; i <= 47; i += 1) {
    const angle = Math.PI * 2 * i / 48;
    points.push(new THREE.Vector3(820 - 137 * Math.cos(angle), 0, -450 - 107 * Math.sin(angle)));
  }
  points.push(new THREE.Vector3(680, 0, -445), new THREE.Vector3(675, 0, -446.8));
  for (let x = 670; x >= 420; x -= 10) points.push(new THREE.Vector3(x, 0, -446.8));
  for (let i = 1; i < 12; i += 1) {
    const angle = Math.PI / 2 + Math.PI * i / 12;
    points.push(new THREE.Vector3(420 + 3.2 * Math.cos(angle), 0, -450 + 3.2 * Math.sin(angle)));
  }
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
  curve.arcLengthDivisions = 2048;
  return curve;
}

function bounds(x, z, angle) {
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  const width = c * HALF_WIDTH + s * HALF_LENGTH, length = s * HALF_WIDTH + c * HALF_LENGTH;
  return { minX: x - width, maxX: x + width, minZ: z - length, maxZ: z + length };
}

function overlap(a, b, margin = 0) {
  return a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
}

export function createBayPatrol(scene, { groundHeight, obstaclesAt, pedestrians, registerObstacle }) {
  const path = patrolPath(), length = path.getLength();
  const vehicle = createTrafficVehicle('sedan'), group = new THREE.Group();
  group.name = 'Bay Island patrol vehicle';
  group.rotation.order = 'YXZ';
  const driver = createTrafficDriver(), windows = [], lamps = {};
  vehicle.body.traverse((part) => {
    if (!part.isMesh) return;
    if (part.material.userData.vehicleGlass) windows.push(part);
    const lamp = part.material.userData.trafficLamp;
    if (lamp === 'head' || lamp === 'tail') lamps[lamp] = part.material = part.material.clone();
  });
  group.add(vehicle.body, ...vehicle.wheels.map((wheel) => wheel.group), driver);
  const point = new THREE.Vector3(), tangent = new THREE.Vector3();
  function pose(distance) {
    const u = ((distance % length) + length) % length / length;
    path.getPointAt(u, point); path.getTangentAt(u, tangent);
    const x = point.x, z = point.z, angle = Math.atan2(-tangent.x, -tangent.z), ground = groundHeight(x, z);
    if (ground === null || !Number.isFinite(ground)) throw new Error(`海屿巡游车路线缺少地面：(${x}, ${z})`);
    return { x, z, angle, ground, box: bounds(x, z, angle) };
  }
  // The car begins on the bridge and then travels between the mainland road and the island ring.
  let distance = 100, speed = 0, traveled = 0;
  let mode = 'automatic', interiorView = false, wheelSteer = 0, braking = false;
  let previousX = 0, previousZ = 0, previousHeading = 0;
  let current = pose(distance);
  const obstacle = { ...current.box, kind: 'vehicle', role: 'bay-patrol' };
  registerModelFlightBounds(obstacle, group);
  group.position.set(current.x, current.ground, current.z); group.rotation.y = current.angle;
  scene.add(group); registerObstacle(obstacle);
  function clear(candidate, player) {
    const b = candidate.box;
    if (Math.abs(player.y - 1.7 - candidate.ground) < 3.5 && player.x > b.minX - 0.6 && player.x < b.maxX + 0.6 && player.z > b.minZ - 0.6 && player.z < b.maxZ + 0.6) return false;
    if (obstaclesAt(candidate.x, candidate.z).some((other) => other !== obstacle && overlap(b, other, 0.15))) return false;
    if (pedestrians.some((other) => overlap(b, other, 0.25))) return false;
    const c = Math.cos(candidate.angle), s = Math.sin(candidate.angle);
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const x = candidate.x + c * side * HALF_WIDTH - s * end * HALF_LENGTH;
      const z = candidate.z - s * side * HALF_WIDTH - c * end * HALF_LENGTH;
      if (groundHeight(x, z) === null) return false;
    }
    return true;
  }
  function advance(delta, player) {
    let nearest = 14;
    for (let ahead = 0.5; ahead <= 14; ahead += 0.5) if (!clear(pose(distance + ahead), player)) { nearest = ahead; break; }
    const target = Math.min(SPEED, Math.sqrt(2 * BRAKING * Math.max(0, nearest - 1)));
    speed = Math.min(target, speed + ACCELERATION * delta);
    const next = distance + speed * delta, candidate = pose(next);
    if (!clear(candidate, player)) { speed = 0; return; }
    const moved = next - distance;
    distance = next; traveled += moved; current = candidate;
    const fx = -Math.sin(candidate.angle), fz = -Math.cos(candidate.angle), rx = Math.cos(candidate.angle), rz = -Math.sin(candidate.angle);
    const front = groundHeight(candidate.x + fx * 1.25, candidate.z + fz * 1.25);
    const rear = groundHeight(candidate.x - fx * 1.25, candidate.z - fz * 1.25);
    const left = groundHeight(candidate.x - rx * 0.8, candidate.z - rz * 0.8);
    const right = groundHeight(candidate.x + rx * 0.8, candidate.z + rz * 0.8);
    if ([front, rear, left, right].some((height) => height === null || !Number.isFinite(height))) throw new Error('海屿巡游车车轮缺少可行驶地面');
    group.position.set(candidate.x, (front + rear) / 2, candidate.z);
    group.rotation.set(Math.atan2(front - rear, 2.5), candidate.angle, Math.atan2(right - left, 1.6), 'YXZ');
    Object.assign(obstacle, candidate.box);
    const future = pose(distance + 3).angle;
    const turn = Math.atan2(Math.sin(future - candidate.angle), Math.cos(future - candidate.angle));
    for (const wheel of vehicle.wheels) {
      wheel.spin.rotation.x = -traveled / wheel.radius;
      wheel.steer.rotation.y = wheel.front ? Math.atan(2.5 * turn / 3) : 0;
    }
  }
  return {
    group, obstacle,
    vehicleType: 0,
    size: { x: 1, y: 1, z: 1 },
    get controlled() { return mode === 'controlled'; },
    get parked() { return mode === 'parked'; },
    get travelSpeed() { return mode === 'automatic' ? speed : 0; },
    get wheelSteer() { return wheelSteer; },
    set wheelSteer(value) { wheelSteer = value; },
    set braking(value) { braking = value; },
    get interiorView() { return interiorView; },
    set interiorView(value) {
      interiorView = value;
      for (const window of windows) window.visible = !value;
    },
    takeControl() {
      if (mode === 'controlled' || (mode === 'automatic' && speed > 0.05)) return false;
      mode = 'controlled';
      braking = false;
      driver.visible = false;
      obstacle.kind = 'player-vehicle';
      obstacle.parked = false;
      previousX = group.position.x; previousZ = group.position.z; previousHeading = group.rotation.y;
      return true;
    },
    releaseControl() {
      if (mode !== 'controlled') throw new Error('海屿巡游车没有被玩家控制');
      mode = 'parked';
      obstacle.parked = true;
      interiorView = false;
      for (const window of windows) window.visible = true;
    },
    update(delta, player, viewer = player, night = 0) {
      if (mode === 'automatic') {
        const previousSpeed = speed;
        const steps = Math.max(1, Math.ceil(delta / 0.05)), step = delta / steps;
        for (let i = 0; i < steps; i += 1) advance(step, player);
        braking = speed < 0.15 || speed < previousSpeed - 0.01;
      } else if (mode === 'controlled') {
        const heading = group.rotation.y;
        const turn = Math.atan2(Math.sin(heading - previousHeading), Math.cos(heading - previousHeading));
        const middle = previousHeading + turn / 2;
        traveled -= (group.position.x - previousX) * Math.sin(middle) + (group.position.z - previousZ) * Math.cos(middle);
        previousX = group.position.x; previousZ = group.position.z; previousHeading = heading;
        for (const wheel of vehicle.wheels) {
          wheel.spin.rotation.x = -traveled / wheel.radius;
          wheel.steer.rotation.y = wheel.front ? wheelSteer : 0;
        }
      }
      const active = mode !== 'parked';
      lamps.head.emissiveIntensity = active ? night * 6 : 0;
      lamps.tail.emissiveIntensity = active ? night * 2.7 + (braking ? 10.8 : 0) : 0;
      group.visible = Math.hypot(group.position.x - viewer.x, group.position.z - viewer.z) < Math.min(1000, 360 + Math.max(0, viewer.y) * 1.6);
    },
  };
}
