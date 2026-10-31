import * as THREE from 'three';
import { registerFlightBounds } from './flight-obstacle-bounds.js';
import { createBusPassengers } from './bus-passengers.js';
import { createDetailedPedestrians } from './detailed-pedestrians.js';
import { updatePedestrianAttention } from './pedestrian-attention.js';
import { createPedestrianUmbrellas } from './pedestrian-umbrellas.js';
import { BLOCK_SIZE, CROSSWALK_OFFSET, insidePark, roadWidth } from './districts.js';
import { NORTH_COAST_LOOP } from './traffic-networks.js';
import { crosswalkOccupied, crosswalkPath, hasTrafficSignal } from './traffic.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const COUNT = 48;
const OBSERVER_COUNT = 16;
const RADIUS = 0.25;
const RESPAWN_DISTANCE = 140;
const ROUTE_SPAWN_DISTANCE = 110;
const LOCAL_VISIT_SPAWN_DISTANCE = 50;
const LOCAL_VISIT_DESPAWN_DISTANCE = 65;
const ROUTE_STEP = 0.15;
const SKINS = [0xf0d1b2, 0xd8a782, 0xb98261, 0x946246, 0x704733, 0xd2aa91];
const TOPS = [0x557587, 0x5b5e65, 0x9b7569, 0xd0c0a8, 0x334c5a, 0x798376, 0x9b8d7f, 0x466165];
const TROUSERS = [0x293a4a, 0x464b4c, 0x67685e, 0x243949, 0x8b8476];
const HAIR = [0x25211f, 0x382c28, 0x584033, 0x77716a, 0x9a7351];
const SHOES = [0x272b2c, 0x473b35, 0xb2b3a5, 0x354047];

function intersects(x, z, boxes, radius = RADIUS, ignored = null) {
  return boxes.some((box) => {
    if (box === ignored) return false;
    if (box.kind === 'vehicle' || box.kind === 'player-vehicle') {
      return x + radius > box.minX && x - radius < box.maxX && z + radius > box.minZ && z - radius < box.maxZ;
    }
    const nearX = Math.max(box.minX, Math.min(x, box.maxX));
    const nearZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    return (x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2;
  });
}

function fadeShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float instanceFade; varying float vInstanceFade;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceFade = instanceFade;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vInstanceFade;')
    .replace('#include <alphatest_fragment>', 'diffuseColor.a *= vInstanceFade;\n#include <alphatest_fragment>');
}

function createMesh(geometry, count, roughness = 0.85) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, transparent: true, alphaTest: 0.01 });
  material.onBeforeCompile = fadeShader;
  geometry.setAttribute('instanceFade', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

function createShadow(COUNT) {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const distance = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
    pixels[(y * size + x) * 4 + 3] = Math.round(Math.max(0, 1 - distance) ** 2 * 150);
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, alphaTest: 0.01 });
  material.onBeforeCompile = fadeShader;
  const geometry = new THREE.PlaneGeometry(0.8, 0.55).rotateX(-Math.PI / 2);
  geometry.setAttribute('instanceFade', new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

function createBodyMeshes(group, COUNT) {
  const shirtShape = [
    [0.15, -0.29], [0.18, -0.25], [0.18, -0.08], [0.2, 0.11], [0.215, 0.2], [0.19, 0.26], [0.13, 0.29],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  const shoe = new THREE.CapsuleGeometry(0.06, 0.17, 4, 8).rotateX(Math.PI / 2).scale(1.3, 1, 1);
  shoe.translate(0, 0, -0.045);
  const roundedLimb = (top, bottom, length) => new THREE.LatheGeometry([
    [0, -length / 2], [bottom * 0.75, -length / 2 + bottom * 0.25], [bottom, -length / 2 + bottom],
    [top, length / 2 - top], [top * 0.75, length / 2 - top * 0.25], [0, length / 2],
  ].map(([radius, y]) => new THREE.Vector2(radius, y)), 10);
  const meshes = {
    shadow: createShadow(COUNT),
    torso: createMesh(new THREE.LatheGeometry(shirtShape, 12), COUNT),
    hips: createMesh(new THREE.SphereGeometry(0.19, 12, 8), COUNT),
    coat: createMesh(new THREE.CylinderGeometry(0.18, 0.205, 0.27, 12), COUNT),
    backpack: createMesh(new THREE.BoxGeometry(0.25, 0.31, 0.11), COUNT),
    neck: createMesh(new THREE.CylinderGeometry(0.073, 0.08, 0.14, 10), COUNT),
    head: createMesh(new THREE.SphereGeometry(0.14, 14, 10), COUNT),
    hair: createMesh(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), COUNT),
    hairBack: createMesh(new THREE.SphereGeometry(1, 12, 8), COUNT),
    hairBun: createMesh(new THREE.SphereGeometry(1, 10, 8), COUNT),
    nose: createMesh(new THREE.SphereGeometry(0.026, 8, 6), COUNT),
    eyes: createMesh(new THREE.SphereGeometry(0.014, 8, 6), COUNT * 2),
    ears: createMesh(new THREE.SphereGeometry(0.035, 8, 6), COUNT * 2),
    hairSide: createMesh(new THREE.SphereGeometry(0.055, 10, 8), COUNT * 2),
    arms: createMesh(roundedLimb(0.068, 0.058, 0.36), COUNT * 2),
    forearms: createMesh(roundedLimb(0.057, 0.043, 0.3), COUNT * 2),
    hands: createMesh(new THREE.SphereGeometry(0.055, 10, 8), COUNT * 2),
    legs: createMesh(roundedLimb(0.095, 0.073, 0.46), COUNT * 2),
    shins: createMesh(roundedLimb(0.073, 0.052, 0.46), COUNT * 2),
    shoes: createMesh(shoe, COUNT * 2, 0.72),
    collar: createMesh(new THREE.BoxGeometry(0.17, 0.045, 0.14), COUNT),
    seam: createMesh(new THREE.BoxGeometry(0.012, 0.37, 0.018), COUNT),
    pockets: createMesh(new THREE.BoxGeometry(0.08, 0.035, 0.018), COUNT * 2),
    workVest: createMesh(new THREE.CylinderGeometry(0.22, 0.19, 0.5, 12), COUNT),
    workBands: createMesh(new THREE.CylinderGeometry(0.224, 0.224, 0.045, 12), COUNT * 2),
    hardHat: createMesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), COUNT),
    hardHatBrim: createMesh(new THREE.CylinderGeometry(0.175, 0.175, 0.025, 14), COUNT),
    phone: createMesh(new THREE.BoxGeometry(0.075, 0.13, 0.014), COUNT, 0.5),
    phoneScreen: createMesh(new THREE.BoxGeometry(0.06, 0.105, 0.003), COUNT, 0.45),
  };
  for (const [name, mesh] of Object.entries(meshes)) {
    mesh.name = `pedestrians ${name}`;
    group.add(mesh);
  }
  return meshes;
}

function setColors(meshes, people) {
  const color = new THREE.Color();
  const put = (name, index, value) => meshes[name].setColorAt(index, color.setHex(value));
  people.forEach((person, i) => {
    put('torso', i, person.top);
    put('hips', i, person.trousers);
    put('coat', i, person.top);
    put('backpack', i, TROUSERS[(i + 1) % TROUSERS.length]);
    put('neck', i, person.skin);
    put('head', i, person.skin);
    put('nose', i, person.skin);
    put('hair', i, person.hair);
    put('hairBack', i, person.hair);
    put('hairBun', i, person.hair);
    put('workVest', i, 0xe4ad32);
    put('hardHat', i, 0xe9c751);
    put('hardHatBrim', i, 0xe9c751);
    put('phone', i, 0x252c35);
    put('phoneScreen', i, 0xabcbd0);
    put('collar', i, i % 3 === 0 ? 0xc4c2b3 : 0x59615f);
    meshes.seam.setColorAt(i, color.setHex(person.top).multiplyScalar(0.62));
    for (let side = 0; side < 2; side += 1) {
      const index = i * 2 + side;
      put('ears', index, person.skin);
      put('eyes', index, 0x252629);
      put('hairSide', index, person.hair);
      put('pockets', index, person.top);
      put('workBands', index, 0xd9ded2);
      put('arms', index, person.top);
      put('forearms', index, i % 4 === 1 ? person.skin : person.top);
      put('hands', index, person.skin);
      put('legs', index, person.trousers);
      put('shins', index, person.trousers);
      put('shoes', index, person.shoes);
    }
  });
}

function seatedPosition(person, blend = person.seatBlend) {
  if (blend <= 0 || person.transit && person.transit.phase !== 'stand') return null;
  const segment = person.route.segments[person.route.segments.length - 1], shift = 0.72 * blend;
  return { x: person.x + segment.dx * shift, z: person.z + segment.dz * shift };
}

function distanceToSeatPath(x, z, person, visible) {
  if (!visible) return Math.hypot(person.x - x, person.z - z);
  const dx = visible.x - person.x, dz = visible.z - person.z, length2 = dx * dx + dz * dz;
  const t = THREE.MathUtils.clamp(((x - person.x) * dx + (z - person.z) * dz) / length2, 0, 1);
  return Math.hypot(person.x + dx * t - x, person.z + dz * t - z);
}

function circleClear(x, z, people, except) {
  return people.every((other) => {
    if (other === except || !other.active) return true;
    const visible = seatedPosition(other);
    return distanceToSeatPath(x, z, other, visible) > 1.1;
  });
}

function isValid(x, z, obstaclesAt, limit, coastX, canSpawn, ignored) {
  return Math.abs(x) < limit - 2 && Math.abs(z) < limit - 2 && x < coastX - 1 && !insidePark(x, z) && canSpawn(x, z)
    && !intersects(x, z, obstaclesAt(x, z), RADIUS, ignored);
}

function prepareRoutes(routes, limit) {
  if (!Array.isArray(routes)) throw new TypeError('行人步道必须是路径数组');
  const paths = routes.map((route, routeIndex) => {
    if (!route) throw new Error(`行人步道 ${routeIndex} 至少需要两个点`);
    const points = Array.isArray(route) ? route : route.points;
    const capacity = Array.isArray(route) ? Infinity : route.capacity;
    const pauseEnd = Array.isArray(route) || route.pauseEnd === undefined ? 0 : route.pauseEnd;
    if (!Array.isArray(points) || points.length < 2) throw new Error(`行人步道 ${routeIndex} 至少需要两个点`);
    if (capacity !== Infinity && (!Number.isInteger(capacity) || capacity < 1)) throw new Error(`行人步道 ${routeIndex} 的人数上限无效`);
    if (!Number.isFinite(pauseEnd) || pauseEnd < 0) throw new Error(`行人步道 ${routeIndex} 的停留时间无效`);
    const segments = [];
    let total = 0;
    for (const [index, point] of points.entries()) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) || Math.abs(point.x) >= limit || Math.abs(point.z) >= limit) {
        throw new Error(`行人步道 ${routeIndex} 的第 ${index} 个坐标无效`);
      }
      if (!index) continue;
      const previous = points[index - 1], dx = point.x - previous.x, dz = point.z - previous.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.001) throw new Error(`行人步道 ${routeIndex} 存在重复的相邻坐标`);
      segments.push({ x: previous.x, z: previous.z, dx: dx / length, dz: dz / length, length, start: total, end: total + length });
      total += length;
    }
    return { segments, length: total, capacity, pauseEnd, seat: !Array.isArray(route) && route.seat, seatFacing: !Array.isArray(route) && route.seatFacing, capacityGroup: !Array.isArray(route) && route.capacityGroup, cycleGroup: !Array.isArray(route) && route.cycleGroup, detourBounds: !Array.isArray(route) && route.detourBounds, workwear: !Array.isArray(route) && route.workwear };
  });
  const cycles = new Map();
  for (const path of paths) if (path.cycleGroup) {
    if (!cycles.has(path.cycleGroup)) cycles.set(path.cycleGroup, []);
    cycles.get(path.cycleGroup).push(path);
  }
  for (const cycle of cycles.values()) for (const path of cycle) path.cycle = cycle;
  return paths;
}

function routePoint(route, progress) {
  const distance = THREE.MathUtils.clamp(progress, 0, route.length);
  const segment = route.segments.find((item) => distance < item.end) || route.segments[route.segments.length - 1];
  const along = distance - segment.start;
  return { x: segment.x + segment.dx * along, z: segment.z + segment.dz * along, dx: segment.dx, dz: segment.dz };
}

function nearbyRouteSegments(routes, player) {
  const candidates = [];
  for (const route of routes) for (const segment of route.segments) {
    const dx = player.x - segment.x, dz = player.z - segment.z;
    const projection = dx * segment.dx + dz * segment.dz;
    const perpendicular = Math.abs(dx * segment.dz - dz * segment.dx);
    if (perpendicular >= ROUTE_SPAWN_DISTANCE) continue;
    const radius = Math.sqrt(ROUTE_SPAWN_DISTANCE ** 2 - perpendicular ** 2);
    const from = Math.max(0, projection - radius), to = Math.min(segment.length, projection + radius);
    if (to - from <= 0.01) continue;
    candidates.push({ route, segment, from, to });
  }
  return { candidates };
}

function routeHeight(x, z, person, obstaclesAt, limit, groundAt) {
  if (Math.abs(x) >= limit - RADIUS || Math.abs(z) >= limit - RADIUS) return null;
  const height = groundAt(x, z), obstacles = obstaclesAt(x, z);
  if (height === null || intersects(x, z, obstacles, RADIUS, person.obstacle) || obstacles.some((box) => box.trafficMovement?.northReturn &&
    boxDistance(x, z, box) < Math.min(1, boxDistance(person.x, person.z, box)) - 0.000001)) return null;
  return height;
}

function clearSpawnPlayer(x, z, ground, player) {
  return Math.abs(player.y - PLAYER_EYE_HEIGHT - ground) >= 2 || Math.hypot(x - player.x, z - player.z) >= 1.1;
}

function chooseRoute(person, center, player, people, random, nearby, obstaclesAt, limit, groundAt) {
  const candidates = nearby.candidates.filter(({ route }) => {
    if (route.cycle && people.filter((other) => other.active && other !== person && route.cycle.includes(other.route)).length >= 2) return false;
    return route.capacity === Infinity || people.filter((other) => other.active && other !== person && !other.transit && (other.route === route || route.capacityGroup && other.route?.capacityGroup === route.capacityGroup)).length < route.capacity;
  });
  const total = candidates.reduce((sum, item) => sum + item.to - item.from, 0);
  if (!total) return false;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    let choice = random() * total;
    const option = candidates.find((item) => (choice -= item.to - item.from) < 0) || candidates[candidates.length - 1];
    const progress = option.segment.start + THREE.MathUtils.lerp(option.from, option.to, random());
    const point = routePoint(option.route, progress);
    const distance = Math.hypot(point.x - center.x, point.z - center.z);
    if (distance < 9 || !circleClear(point.x, point.z, people, person)) continue;
    const height = routeHeight(point.x, point.z, person, obstaclesAt, limit, groundAt);
    if (height === null || !clearSpawnPlayer(point.x, point.z, height, player)) continue;
    const direction = random() < 0.5 ? -1 : 1;
    Object.assign(person, {
      route: option.route, workwear: option.route.workwear, crossing: null, detour: null, yieldingTo: null, yieldingCrossing: null, progress, direction, x: point.x, z: point.z, ground: height, phoneTime: 0, seatBlend: 0,
      targetYaw: Math.atan2(-point.dx * direction, -point.dz * direction), turnWait: 0, blockedTime: 0,
      stride: random() * Math.PI * 2,
    });
    person.yaw = person.targetYaw;
    return true;
  }
  return false;
}

function chooseSidewalk(person, center, player, people, random, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const axis = random() < 0.5 ? 'z' : 'x';
    const acrossPlayer = axis === 'z' ? center.x : center.z;
    const alongPlayer = axis === 'z' ? center.z : center.x;
    const reach = random() < 0.65 ? 1 : 2;
    const road = (Math.round(acrossPlayer / BLOCK_SIZE) + Math.floor(random() * (reach * 2 + 1)) - reach) * BLOCK_SIZE;
    const block = (Math.floor(alongPlayer / BLOCK_SIZE) + Math.floor(random() * (reach * 2 + 1)) - reach) * BLOCK_SIZE;
    let min = block + roadWidth(block) / 2 + 1.6;
    let max = block + BLOCK_SIZE - roadWidth(block + BLOCK_SIZE) / 2 - 1.6;
    if (axis === 'x' && (road === NORTH_COAST_LOOP.north || road === NORTH_COAST_LOOP.south) && block === NORTH_COAST_LOOP.west) {
      if (random() < 0.5) max = NORTH_COAST_LOOP.east - roadWidth(NORTH_COAST_LOOP.east) / 2 - 1.6;
      else min = NORTH_COAST_LOOP.east + roadWidth(NORTH_COAST_LOOP.east) / 2 + 1.6;
    }
    if (max - min < 1.3) continue;
    const side = random() < 0.5 ? -1 : 1;
    const lateral = road + side * (roadWidth(road) / 2 + 1.35);
    const along = THREE.MathUtils.lerp(min + 0.3, max - 0.3, 0.18 + random() * 0.64);
    const x = axis === 'z' ? lateral : along;
    const z = axis === 'z' ? along : lateral;
    const beginX = axis === 'z' ? lateral : min;
    const beginZ = axis === 'z' ? min : lateral;
    const endX = axis === 'z' ? lateral : max;
    const endZ = axis === 'z' ? max : lateral;
    const distance = Math.hypot(x - center.x, z - center.z);
    if (distance < 16 || distance > 110 || insidePark(beginX, beginZ) || insidePark(endX, endZ) || !canSpawn(beginX, beginZ) || !canSpawn(endX, endZ)) continue;
    if (!isValid(x, z, obstaclesAt, limit, coastX, canSpawn, person.obstacle) || !circleClear(x, z, people, person)) continue;
    const ground = groundAt(x, z);
    if (ground === null || !clearSpawnPlayer(x, z, ground, player)) continue;
    if (Math.abs(beginX) >= limit - 1 || Math.abs(beginZ) >= limit - 1 || endX >= coastX - 1 || Math.abs(endZ) >= limit - 1) continue;
    Object.assign(person, { route: null, workwear: false, crossing: null, detour: null, yieldingTo: null, yieldingCrossing: null, turnChoice: null, axis, road, side, min, max, along, lateral, x, z, ground, direction: random() < 0.5 ? -1 : 1, turnWait: 0, crossWait: 0, stride: random() * Math.PI * 2, phoneTime: 0, seatBlend: 0, phoneWait: person.phoneInterval * 0.35 });
    person.yaw = axis === 'z' ? (person.direction > 0 ? Math.PI : 0) : (person.direction > 0 ? -Math.PI / 2 : Math.PI / 2);
    return true;
  }
  return false;
}

function clearRoute(route, person, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  const fixed = (x, z) => obstaclesAt(x, z).filter((box) => box.kind !== 'vehicle' && box.kind !== 'player-vehicle');
  const samples = Math.ceil(route.length / RADIUS);
  for (let i = 0; i <= samples; i += 1) {
    const sample = routePoint(route, route.length * i / samples);
    if (!isValid(sample.x, sample.z, fixed, limit, coastX, canSpawn, person.obstacle) || groundAt(sample.x, sample.z) === null) return false;
  }
  return true;
}

function beginCorner(person, cross, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  const axis = person.axis === 'z' ? 'x' : 'z';
  const direction = person.side, side = -person.direction;
  const block = direction > 0 ? person.road : person.road - BLOCK_SIZE;
  let min = block + roadWidth(block) / 2 + 1.6;
  let max = block + BLOCK_SIZE - roadWidth(block + BLOCK_SIZE) / 2 - 1.6;
  if (axis === 'x' && (cross === NORTH_COAST_LOOP.north || cross === NORTH_COAST_LOOP.south) && block === NORTH_COAST_LOOP.west) {
    if (direction > 0) max = NORTH_COAST_LOOP.east - roadWidth(NORTH_COAST_LOOP.east) / 2 - 1.6;
    else min = NORTH_COAST_LOOP.east + roadWidth(NORTH_COAST_LOOP.east) / 2 + 1.6;
  }
  const end = direction > 0 ? min : max;
  const sidewalk = cross + side * (roadWidth(cross) / 2 + 1.35);
  const point = (along) => axis === 'z' ? { x: sidewalk, z: along } : { x: along, z: sidewalk };
  const endpoint = point(end), far = point(direction > 0 ? max : min);
  if (Math.abs(endpoint.x) >= limit || Math.abs(endpoint.z) >= limit || Math.abs(far.x) >= limit || Math.abs(far.z) >= limit || far.x >= coastX - 1 || !canSpawn(far.x, far.z)) return false;
  const route = prepareRoutes([[{ x: person.x, z: person.z }, endpoint]], limit)[0];
  if (!clearRoute(route, person, obstaclesAt, limit, coastX, canSpawn, groundAt)) return false;
  person.crossing = { direction: person.direction, min, max, end, sidewalk, start: person.axis === 'z' ? person.z : person.x, lateral: person.lateral, turn: { axis, road: cross, side, direction } };
  person.route = route;
  person.targetYaw = Math.atan2(-route.segments[0].dx, -route.segments[0].dz);
  person.progress = 0;
  person.direction = 1;
  person.blockedTime = 0;
  return true;
}

function beginCrossing(person, cross, obstaclesAt, limit, coastX, canSpawn, groundAt, trafficAspect) {
  const direction = person.direction;
  const x = person.axis === 'z' ? person.road : cross;
  const z = person.axis === 'z' ? cross : person.road;
  const vehicleAxis = person.axis === 'z' ? 'x' : 'z';
  const outerCoastSidewalk = person.axis === 'x' && cross === NORTH_COAST_LOOP.east &&
    (person.road === NORTH_COAST_LOOP.north && person.side < 0 || person.road === NORTH_COAST_LOOP.south && person.side > 0);
  const signaled = !outerCoastSidewalk && hasTrafficSignal(x, z);
  const block = direction > 0 ? cross : cross - BLOCK_SIZE;
  let min = block + roadWidth(block) / 2 + 1.6;
  let max = block + BLOCK_SIZE - roadWidth(block + BLOCK_SIZE) / 2 - 1.6;
  if (person.axis === 'x' && (person.road === NORTH_COAST_LOOP.north || person.road === NORTH_COAST_LOOP.south)) {
    if (cross === NORTH_COAST_LOOP.east) {
      min = direction > 0 ? cross + roadWidth(cross) / 2 + 1.6 : NORTH_COAST_LOOP.west + roadWidth(NORTH_COAST_LOOP.west) / 2 + 1.6;
      max = direction > 0 ? coastX - roadWidth(coastX) / 2 - 1.6 : cross - roadWidth(cross) / 2 - 1.6;
    } else if (block === NORTH_COAST_LOOP.west) {
      if (direction > 0) max = NORTH_COAST_LOOP.east - roadWidth(NORTH_COAST_LOOP.east) / 2 - 1.6;
      else min = NORTH_COAST_LOOP.east + roadWidth(NORTH_COAST_LOOP.east) / 2 + 1.6;
    }
  }
  const end = direction > 0 ? min : max;
  const sidewalk = person.road + person.side * (roadWidth(person.road) / 2 + 1.35);
  const zebra = person.road + person.side * (roadWidth(person.road) / 2 + CROSSWALK_OFFSET);
  const edge = roadWidth(cross) / 2 + CROSSWALK_OFFSET;
  const point = (lateral, along) => person.axis === 'z' ? { x: lateral, z: along } : { x: along, z: lateral };
  const points = [
    { x: person.x, z: person.z },
    point(zebra, cross - direction * edge),
    point(zebra, cross + direction * edge),
    point(sidewalk, end),
  ];
  if (points.some((p) => Math.abs(p.x) >= limit || Math.abs(p.z) >= limit) || !canSpawn(points.at(-1).x, points.at(-1).z)) return 'unavailable';
  if (signaled && trafficAspect(vehicleAxis, x, z) !== 'red') {
    person.turnWait = 0.3;
    return 'waiting';
  }
  const signal = signaled ? { x, z, axis: vehicleAxis, zebra, paths: crosswalkPath(points) } : null;
  if (signal && crosswalkOccupied(signal, obstaclesAt(x, z))) {
    person.turnWait = 0.3;
    return 'waiting';
  }
  const route = prepareRoutes([points], limit)[0];
  if (!clearRoute(route, person, obstaclesAt, limit, coastX, canSpawn, groundAt)) return 'unavailable';
  person.crossing = { direction, min, max, end, sidewalk, start: person.axis === 'z' ? person.z : person.x, lateral: person.lateral, signal };
  person.route = route;
  person.targetYaw = Math.atan2(-route.segments[0].dx, -route.segments[0].dz);
  person.progress = 0;
  person.direction = 1;
  person.blockedTime = 0;
  return 'started';
}

function boxDistance(x, z, bounds) {
  const dx = Math.max(0, x - RADIUS - bounds.maxX, bounds.minX - x - RADIUS);
  const dz = Math.max(0, z - RADIUS - bounds.maxZ, bounds.minZ - z - RADIUS);
  return Math.hypot(dx, dz);
}

function sidewalkHeight(person, x, z, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  if (!isValid(x, z, obstaclesAt, limit, coastX, canSpawn, person.obstacle) || !circleClear(x, z, people, person) ||
    player.y - person.ground < 3.5 && Math.hypot(x - player.x, z - player.z) < 0.8) return null;
  if (obstaclesAt(x, z).some((box) => (box.kind === 'vehicle' || box.kind === 'player-vehicle') &&
    boxDistance(x, z, box) < Math.min(1, boxDistance(person.x, person.z, box)) - 0.000001)) return null;
  return groundAt(x, z);
}

function stepAsideForTurn(person, cross, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  const x = person.axis === 'z' ? person.road : cross;
  const z = person.axis === 'z' ? cross : person.road;
  const nearby = obstaclesAt(person.x, person.z);
  const obstructed = nearby.some((box) => {
    const turn = box.trafficMovement?.turn || box.trafficMovement?.candidate;
    if (!turn || turn.x !== x || turn.z !== z) return false;
    const close = (bounds) => boxDistance(person.x, person.z, bounds) < 1.3;
    return close(box) || turn.samples.some(close);
  });
  if (!obstructed) return false;
  const target = person.road + person.side * (roadWidth(person.road) / 2 + 2.2);
  const step = Math.min(person.speed * delta, ROUTE_STEP);
  const lateral = person.lateral + THREE.MathUtils.clamp(target - person.lateral, -step, step);
  if (Math.abs(lateral - person.lateral) < 0.000001) return false;
  const nextX = person.axis === 'z' ? lateral : person.x;
  const nextZ = person.axis === 'z' ? person.z : lateral;
  const ground = sidewalkHeight(person, nextX, nextZ, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt);
  if (ground === null) return false;
  person.x = nextX; person.z = nextZ; person.ground = ground; person.lateral = lateral;
  person.along = person.axis === 'z' ? person.z : person.x;
  person.turnWait = 0;
  return true;
}

function retreatFromCrossing(person, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  const along = THREE.MathUtils.clamp(person.along - person.direction * Math.min(person.speed * delta, ROUTE_STEP), person.min, person.max);
  if (Math.abs(along - person.along) < 0.000001) return false;
  const x = person.axis === 'z' ? person.lateral : along;
  const z = person.axis === 'z' ? along : person.lateral;
  const ground = sidewalkHeight(person, x, z, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt);
  if (ground === null) return false;
  person.x = x; person.z = z; person.ground = ground; person.along = along;
  person.direction *= -1; person.turnChoice = null; person.turnWait = 0; person.crossWait = 0;
  return true;
}

function yieldCrossingExit(person, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt) {
  let incoming = person.yieldingTo;
  if (incoming) {
    const crossing = incoming.crossing === person.yieldingCrossing;
    const passed = !crossing && (!incoming.active || incoming.crossing || incoming.transit || incoming.axis !== person.axis || incoming.road !== person.road ||
      incoming.direction !== -person.direction || (incoming.along - person.along) * person.direction < -1.2);
    if (!incoming.active || crossing && incoming.direction < 0 || passed) { person.yieldingTo = incoming = null; person.yieldingCrossing = null; }
  }
  const end = person.direction > 0 ? person.max : person.min;
  if (!incoming && Math.abs(person.along - end) < 0.4) {
    incoming = people.find((other) => other !== person && other.active && other.crossing?.signal &&
      other.axis === person.axis && other.road === person.road && other.side === person.side &&
      other.crossing.direction === -person.direction && other.direction > 0 &&
      Math.abs(other.crossing.end - end) < 0.01 &&
      Math.hypot(other.x - person.x, other.z - person.z) < 4);
    if (incoming) { person.yieldingTo = incoming; person.yieldingCrossing = incoming.crossing; }
  }
  if (!incoming) return null;
  const alongDistance = end - person.direction * 2 - person.along;
  const lateralDistance = person.road + person.side * (roadWidth(person.road) / 2 + 2.2) - person.lateral;
  const distance = Math.hypot(alongDistance, lateralDistance);
  if (distance < 0.000001) return false;
  const step = Math.min(person.speed * delta, ROUTE_STEP, distance) / distance;
  const along = person.along + alongDistance * step, lateral = person.lateral + lateralDistance * step;
  for (const [nextAlong, nextLateral] of [[along, lateral], [along, person.lateral], [person.along, lateral]]) {
    if (Math.abs(nextAlong - person.along) + Math.abs(nextLateral - person.lateral) < 0.000001) continue;
    const x = person.axis === 'z' ? nextLateral : nextAlong;
    const z = person.axis === 'z' ? nextAlong : nextLateral;
    const ground = sidewalkHeight(person, x, z, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt);
    if (ground === null) continue;
    person.x = x; person.z = z; person.ground = ground; person.along = nextAlong; person.lateral = nextLateral;
    return true;
  }
  return false;
}

function movePerson(person, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt, trafficAspect, random) {
  const yielding = yieldCrossingExit(person, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt);
  if (yielding !== null) return yielding;
  if (person.turnWait > 0) {
    if (person.crossWait > 0) person.crossWait += delta;
    person.turnWait -= delta;
    return false;
  }
  let nextAlong = person.along + person.direction * person.speed * delta;
  if (nextAlong <= person.min || nextAlong >= person.max) {
    person.along = THREE.MathUtils.clamp(nextAlong, person.min, person.max);
    const coastSidewalk = person.axis === 'x' && (person.road === NORTH_COAST_LOOP.north || person.road === NORTH_COAST_LOOP.south);
    const coastCrossing = coastSidewalk && (person.direction > 0 && person.max < NORTH_COAST_LOOP.east && person.max > NORTH_COAST_LOOP.west ||
      person.direction < 0 && person.min > NORTH_COAST_LOOP.east && person.min < coastX);
    const cross = coastCrossing ? NORTH_COAST_LOOP.east : person.direction > 0 ? Math.ceil(person.along / BLOCK_SIZE) * BLOCK_SIZE : Math.floor(person.along / BLOCK_SIZE) * BLOCK_SIZE;
    if (person.turnChoice === null) person.turnChoice = random() < 0.3;
    if (!coastCrossing && person.turnChoice && beginCorner(person, cross, obstaclesAt, limit, coastX, canSpawn, groundAt)) {
      person.turnChoice = null;
      person.crossWait = 0;
      return false;
    }
    const crossing = beginCrossing(person, cross, obstaclesAt, limit, coastX, canSpawn, groundAt, trafficAspect);
    if (crossing === 'waiting') {
      person.crossWait += delta;
      if (stepAsideForTurn(person, cross, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt)) return true;
      if (person.crossWait >= 30 && retreatFromCrossing(person, delta, player, people, obstaclesAt, limit, coastX, canSpawn, groundAt)) return true;
    } else person.crossWait = 0;
    if (crossing !== 'waiting') person.turnChoice = null;
    if (crossing === 'unavailable') {
      person.direction *= -1;
      person.turnWait = 0.3;
    }
    return false;
  }
  const roadEdge = roadWidth(person.road) / 2;
  const minOffset = roadEdge + 0.48;
  const maxOffset = roadEdge + 2.2;
  const preferred = roadEdge + 1.35;
  const currentOffset = Math.abs(person.lateral - person.road);
  const offsets = [currentOffset, preferred, currentOffset - 0.4, currentOffset + 0.4, currentOffset - 0.8, currentOffset + 0.8];
  for (const candidate of offsets) {
    if (candidate < minOffset || candidate > maxOffset) continue;
    const lateralTarget = person.road + person.side * candidate;
    const lateral = THREE.MathUtils.damp(person.lateral, lateralTarget, 6, delta);
    const x = person.axis === 'z' ? lateral : nextAlong;
    const z = person.axis === 'z' ? nextAlong : lateral;
    if (!isValid(x, z, obstaclesAt, limit, coastX, canSpawn, person.obstacle) || !circleClear(x, z, people, person) || player.y - person.ground < 3.5 && Math.hypot(x - player.x, z - player.z) < 0.8) continue;
    const ground = groundAt(x, z);
    if (ground === null) continue;
    person.along = nextAlong;
    person.lateral = lateral;
    person.x = x;
    person.z = z;
    person.ground = ground;
    return true;
  }
  person.direction *= -1;
  person.turnWait = 0.8;
  return false;
}

function detourHeight(person, x, z, player, people, obstaclesAt, limit, groundAt) {
  const bounds = person.route.detourBounds;
  if (bounds && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) return null;
  const minimum = Math.min(0.8, Math.hypot(person.x - player.x, person.z - player.z));
  if (player.y - person.ground < 3.5 && Math.hypot(x - player.x, z - player.z) < minimum - 1e-6) return null;
  if (!circleClear(x, z, people, person)) return null;
  return routeHeight(x, z, person, obstaclesAt, limit, groundAt);
}

function planDetour(person, player, people, obstaclesAt, limit, groundAt, retreat = false) {
  const direction = retreat ? -person.direction : person.direction;
  const progress = THREE.MathUtils.clamp(person.progress + direction * 3.2, 0, person.route.length);
  if (!retreat && Math.abs(progress - person.progress) < 1.2) return false;
  const current = routePoint(person.route, person.progress), ahead = routePoint(person.route, progress);
  const plans = retreat ? [[{ x: ahead.x, z: ahead.z }]] : [];
  for (const side of [direction, -direction]) {
    const nx = -current.dz * side * 1.4, nz = current.dx * side * 1.4;
    plans.push([{ x: person.x + nx, z: person.z + nz }, { x: ahead.x + nx, z: ahead.z + nz }, { x: ahead.x, z: ahead.z }]);
  }
  for (const points of plans) {
    let previous = { x: person.x, z: person.z }, clear = true;
    for (const point of points) {
      const steps = Math.ceil(Math.hypot(point.x - previous.x, point.z - previous.z) / ROUTE_STEP);
      for (let i = 1; i <= steps; i += 1) {
        const x = THREE.MathUtils.lerp(previous.x, point.x, i / steps), z = THREE.MathUtils.lerp(previous.z, point.z, i / steps);
        if (detourHeight(person, x, z, player, people, obstaclesAt, limit, groundAt) === null) { clear = false; break; }
      }
      if (!clear) break;
      previous = point;
    }
    if (clear) {
      person.detour = { points, progress, direction, index: 0 };
      person.blockedTime = 0;
      return true;
    }
  }
  return false;
}

function moveDetour(person, delta, player, people, obstaclesAt, limit, groundAt) {
  let remaining = person.speed * delta, moved = false;
  while (person.detour && remaining > 0.000001) {
    const detour = person.detour, target = detour.points[detour.index];
    const dx = target.x - person.x, dz = target.z - person.z, length = Math.hypot(dx, dz);
    if (length < 0.000001) {
      detour.index += 1;
      if (detour.index === detour.points.length) { person.progress = detour.progress; person.direction = detour.direction; person.detour = null; }
      continue;
    }
    const step = Math.min(remaining, ROUTE_STEP, length);
    const x = person.x + dx * step / length, z = person.z + dz * step / length;
    const height = detourHeight(person, x, z, player, people, obstaclesAt, limit, groundAt);
    if (height === null) {
      person.blockedTime += delta;
      if (person.blockedTime >= 1.5) {
        person.blockedTime = 0;
        if (!planDetour(person, player, people, obstaclesAt, limit, groundAt)) planDetour(person, player, people, obstaclesAt, limit, groundAt, true);
      }
      return moved;
    }
    person.x = x; person.z = z; person.ground = height;
    person.targetYaw = Math.atan2(-dx, -dz);
    person.blockedTime = 0;
    moved = true;
    remaining -= step;
    if (step >= length - 0.000001) {
      detour.index += 1;
      if (detour.index === detour.points.length) {
        person.progress = detour.progress;
        person.direction = detour.direction;
        person.detour = null;
      }
    }
  }
  return moved;
}

function moveRoutePerson(person, delta, player, people, obstaclesAt, limit, groundAt) {
  if (person.turnWait > 0) {
    const visible = person.route.seat && person.progress === person.route.length ? seatedPosition(person, 1) : null;
    const playerClose = person.route.pauseEnd > 0 && player.y - person.ground < 3.5 &&
      distanceToSeatPath(player.x, player.z, person, visible) < 1.2;
    person.turnWait = playerClose ? 0 : Math.max(0, person.turnWait - delta);
    return false;
  }
  if (person.seatBlend > 0.001) return false;
  if (person.detour) return moveDetour(person, delta, player, people, obstaclesAt, limit, groundAt);
  let remaining = person.speed * delta;
  let moved = false;
  while (remaining > 0.000001) {
    const distance = Math.min(remaining, ROUTE_STEP);
    const next = THREE.MathUtils.clamp(person.progress + person.direction * distance, 0, person.route.length);
    const point = routePoint(person.route, next);
    const height = routeHeight(point.x, point.z, person, obstaclesAt, limit, groundAt);
    const nearPlayer = player.y - person.ground < 3.5 && Math.hypot(point.x - player.x, point.z - player.z) < 0.8;
    const crowded = !circleClear(point.x, point.z, people, person);
    if (height === null || crowded || nearPlayer) {
      if (person.route.pauseEnd > 0 && (nearPlayer || crowded) && person.blockedTime === 0 && planDetour(person, player, people, obstaclesAt, limit, groundAt)) return false;
      person.blockedTime += delta;
      if (person.blockedTime >= 2.5) {
        person.direction *= -1;
        const current = routePoint(person.route, person.progress);
        person.targetYaw = Math.atan2(-current.dx * person.direction, -current.dz * person.direction);
        person.turnWait = 0.5;
        person.blockedTime = 0;
      }
      return moved;
    }
    const dx = point.x - person.x, dz = point.z - person.z;
    if (Math.hypot(dx, dz) > 0.000001) person.targetYaw = Math.atan2(-dx, -dz);
    person.progress = next;
    person.x = point.x;
    person.z = point.z;
    person.ground = height;
    person.blockedTime = 0;
    moved ||= Math.hypot(dx, dz) > 0.000001;
    remaining -= distance;
    if (next === 0 || next === person.route.length) {
      if (person.crossing) {
        const crossing = person.crossing;
        const complete = next === person.route.length;
        person.route = null;
        person.crossing = null;
        person.min = complete ? crossing.min : person.min;
        person.max = complete ? crossing.max : person.max;
        person.along = complete ? crossing.end : crossing.start;
        person.lateral = complete ? crossing.sidewalk : crossing.lateral;
        if (complete && crossing.turn) Object.assign(person, crossing.turn);
        else person.direction = crossing.direction * (complete ? 1 : -1);
        person.turnWait = 0.3;
        break;
      }
      if (next === 0 && person.route.cycle) {
        const cycle = person.route.cycle, current = cycle.indexOf(person.route);
        for (let i = 1; i < cycle.length; i += 1) {
          const candidate = cycle[(current + i) % cycle.length];
          if (people.filter((other) => other.active && other !== person && other.route === candidate).length < candidate.capacity) {
            person.route = candidate;
            break;
          }
        }
      }
      const pause = next === person.route.length ? person.route.pauseEnd : 0;
      person.direction *= -1;
      const heading = next === 0 ? routePoint(person.route, 0) : point;
      if (!pause || person.route.seat) {
        const facing = pause && person.route.seatFacing === 'approach' ? -person.direction : person.direction;
        person.targetYaw = Math.atan2(-heading.dx * facing, -heading.dz * facing);
      }
      person.turnWait = pause || 0.3;
      break;
    }
  }
  return moved;
}

function pauseForPhone(person, delta, player) {
  if (person.route) { person.phoneTime = 0; return false; }
  const distance = Math.hypot(person.x - player.x, person.z - player.z);
  if (person.phoneTime > 0) {
    if (player.y - person.ground < 3.5 && distance < 1.5) person.phoneTime = 0;
    else person.phoneTime = Math.max(0, person.phoneTime - delta);
    return person.phoneTime > 0;
  }
  if (person.phoneWait > 0 || person.turnWait > 0 || person.along < person.min + 3 || person.along > person.max - 3 || distance < 2.5) return false;
  person.phoneTime = person.phoneDuration;
  person.phoneWait = person.phoneInterval;
  return true;
}

const root = new THREE.Object3D();
const head = new THREE.Object3D();
const part = new THREE.Object3D();
const limb = new THREE.Object3D();
const joint = new THREE.Object3D();
const matrix = new THREE.Matrix4();
const limbWorld = new THREE.Matrix4();
const jointWorld = new THREE.Matrix4();
const headWorld = new THREE.Matrix4();

function animatePeople(meshes, people, delta, details, viewer, player, obstaclesAt, horn, rainStrength, sheltersAt) {
  const put = (name, index, parent, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
    part.position.set(x, y, z);
    part.rotation.set(rx, 0, 0);
    part.scale.set(sx, sy, sz);
    part.updateMatrix();
    matrix.multiplyMatrices(parent, part.matrix);
    meshes[name].setMatrixAt(index, matrix);
  };
  people.forEach((person, i) => {
    const visualIndex = person.visualVariant ?? i;
    const direction = person.yieldingTo && person.moving ? -person.direction : person.direction;
    const targetYaw = person.route ? person.targetYaw : person.axis === 'z' ? (direction > 0 ? Math.PI : 0) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2);
    const turn = Math.atan2(Math.sin(targetYaw - person.yaw), Math.cos(targetYaw - person.yaw));
    person.yaw += THREE.MathUtils.clamp(turn * Math.min(1, delta * 4.5), -6 * delta, 6 * delta);
    person.walkBlend = THREE.MathUtils.damp(person.walkBlend, person.moving ? 1 : 0, 9, delta);
    person.phoneBlend = THREE.MathUtils.damp(person.phoneBlend, person.phoneTime > 0 ? 1 : 0, 7, delta);
    const sheltered = person.active && rainStrength > 0.05 && i % 4 !== 0 && sheltersAt(person.x, person.z, 0.9).some((roof) =>
      person.x + 0.9 > roof.minX && person.x - 0.9 < roof.maxX && person.z + 0.9 > roof.minZ && person.z - 0.9 < roof.maxZ && roof.flightMaxY > person.ground + 2.2);
    const holding = person.active && rainStrength > 0.05 && i % 4 !== 0 && !person.transit && !(person.route?.seat && person.turnWait > 0) && !sheltered;
    person.umbrellaBlend = sheltered || person.transit ? 0 : THREE.MathUtils.damp(person.umbrellaBlend, holding ? rainStrength : 0, 5, delta);
    updatePedestrianAttention(person, i, player, delta, obstaclesAt, horn);
    const sitting = person.active && !person.moving && Math.abs(turn) < 0.15 &&
      (person.transit ? person.transit.phase === 'settle' || person.transit.phase === 'ride' && person.transit.seated : person.route?.seat && person.turnWait > 1.2);
    person.seatBlend = THREE.MathUtils.clamp(person.seatBlend + (sitting ? delta : -delta) / 1.2, 0, 1);
    const phase = Math.sin(person.stride) * person.walkBlend;
    const hipAngle = (sign) => THREE.MathUtils.lerp(-sign * phase * 0.32, Math.PI / 2, person.seatBlend);
    const kneeAngle = (sign) => THREE.MathUtils.lerp(-Math.max(0, sign * phase) * 0.55, -Math.PI / 2, person.seatBlend);
    const height = person.height;
    const lowerLegExtra = Math.max(0, 0.6 - 0.48 * height) * person.seatBlend / height;
    const soleHeight = (sign) => 0.88 - 0.4 * Math.cos(hipAngle(sign)) - (0.42 + lowerLegExtra) * Math.cos(hipAngle(sign) + kneeAngle(sign)) - 0.06;
    const visible = seatedPosition(person);
    root.position.set(visible ? visible.x : person.x, person.ground - Math.min(soleHeight(-1), soleHeight(1)) * height, visible ? visible.z : person.z);
    root.rotation.set(0, person.yaw, 0);
    root.scale.set(height * person.build, height, height);
    root.updateMatrix();
    part.position.set(root.position.x, person.ground + 0.025, root.position.z);
    part.rotation.set(0, person.yaw, 0);
    part.scale.set(height * person.build, 1, height);
    part.updateMatrix();
    meshes.shadow.setMatrixAt(i, part.matrix);
    put('torso', i, root.matrix, 0, 1.18, 0);
    put('hips', i, root.matrix, 0, 0.89, 0, 1, 0.48, 0.9);
    const coatSize = !person.workwear && i % 4 === 0 ? 1 : 0.0001;
    put('coat', i, root.matrix, 0, 0.81, 0, coatSize, coatSize, coatSize);
    const packSize = !person.workwear && i % 5 === 2 ? 1 : 0.0001;
    put('backpack', i, root.matrix, 0, 1.19, 0.19, packSize, packSize, packSize);
    put('neck', i, root.matrix, 0, 1.51, 0);
    head.position.set(0, 1.53, 0);
    head.rotation.set(-0.25 * person.phoneBlend, person.glanceYaw, 0);
    head.updateMatrix();
    headWorld.multiplyMatrices(root.matrix, head.matrix);
    put('head', i, headWorld, 0, 0.15, 0, 0.92, 1.12, 0.93);
    put('hair', i, headWorld, 0, 0.19, 0, 0.94, 0.92, 0.95);
    const longHair = visualIndex % 4 === 2;
    put('hairBack', i, headWorld, 0, 0.06, 0.065, longHair ? 0.115 : 0.0001, longHair ? 0.17 : 0.0001, longHair ? 0.09 : 0.0001);
    const bunSize = !person.workwear && visualIndex % 4 === 3 ? 1 : 0.0001;
    put('hairBun', i, headWorld, 0, 0.23, 0.12, 0.065 * bunSize, 0.065 * bunSize, 0.06 * bunSize);
    put('nose', i, headWorld, 0, 0.15, -0.13, 0.75, 0.9, 0.8);
    put('collar', i, root.matrix, 0, 1.47, -0.08);
    put('seam', i, root.matrix, 0, 1.16, -0.212);
    const workSize = person.workwear ? 1 : 0.0001;
    put('workVest', i, root.matrix, 0, 1.17, 0, workSize, workSize, workSize);
    put('hardHat', i, headWorld, 0, 0.23, 0, workSize, workSize, workSize);
    put('hardHatBrim', i, headWorld, 0, 0.23, 0, workSize, workSize, workSize);
    for (let side = 0; side < 2; side += 1) {
      const sign = side === 0 ? -1 : 1;
      const n = i * 2 + side;
      put('ears', n, headWorld, sign * 0.13, 0.15, 0, 0.65, 1.0, 0.7);
      put('eyes', n, headWorld, sign * 0.048, 0.18, -0.125, 0.8, 0.7, 0.45);
      put('hairSide', n, headWorld, sign * 0.112, 0.19, 0.035, 0.45, 0.9, 0.8);
      put('pockets', n, root.matrix, sign * 0.11, 1.04, -0.18);
      put('workBands', n, root.matrix, 0, side === 0 ? 1.04 : 1.29, 0, workSize, workSize, workSize);
      limb.position.set(sign * 0.25, 1.4, 0);
      const phoneHand = side === i % 2 ? person.phoneBlend : 0;
      const umbrellaHand = side !== i % 2 ? person.umbrellaBlend : 0;
      limb.rotation.set(THREE.MathUtils.lerp(THREE.MathUtils.lerp(sign * phase * 0.24, 0.3, person.seatBlend), 0.65, Math.max(phoneHand, umbrellaHand)), 0, 0);
      limb.scale.set(1, 1, 1);
      limb.updateMatrix();
      limbWorld.multiplyMatrices(root.matrix, limb.matrix);
      put('arms', n, limbWorld, 0, -0.15, 0);
      joint.position.set(0, -0.3, 0);
      joint.rotation.set(THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.13 + Math.max(0, -sign * phase) * 0.12, 0.35, person.seatBlend), 0.85, Math.max(phoneHand, umbrellaHand)), 0, 0);
      joint.updateMatrix();
      jointWorld.multiplyMatrices(limbWorld, joint.matrix);
      put('forearms', n, jointWorld, 0, -0.12, 0);
      put('hands', n, jointWorld, 0, -0.27, 0, 0.9, 1.0, 0.75);
      if (side !== i % 2) person.umbrellaGrip.set(0, -0.27, 0).applyMatrix4(jointWorld);
      if (side === i % 2) {
        const phoneSize = Math.max(0.0001, person.phoneBlend);
        put('phone', i, jointWorld, 0, -0.27, -0.055, phoneSize, phoneSize, phoneSize, -1.85);
        put('phoneScreen', i, jointWorld, 0, -0.262, -0.057, phoneSize, phoneSize, phoneSize, -1.85);
      }
      limb.position.set(sign * 0.105, 0.88, 0);
      limb.rotation.set(hipAngle(sign), 0, 0);
      limb.updateMatrix();
      limbWorld.multiplyMatrices(root.matrix, limb.matrix);
      put('legs', n, limbWorld, 0, -0.2, 0);
      joint.position.set(0, -0.4, 0);
      joint.rotation.set(kneeAngle(sign), 0, 0);
      joint.updateMatrix();
      jointWorld.multiplyMatrices(limbWorld, joint.matrix);
      put('shins', n, jointWorld, 0, -0.2 - lowerLegExtra / 2, 0, 1, 1 + lowerLegExtra / 0.4, 1);
      put('shoes', n, jointWorld, 0, -0.42 - lowerLegExtra, 0, 1, 1, 1, -hipAngle(sign) - kneeAngle(sign));
    }
  });
  const blends = details ? details.update(delta, viewer) : null;
  for (const mesh of Object.values(meshes)) {
    const fade = mesh.geometry.getAttribute('instanceFade');
    const partsPerPerson = mesh.count / people.length;
    people.forEach((person, i) => {
      const opacity = person.opacity * (1 - (blends?.get(person) ?? 0));
      for (let partIndex = 0; partIndex < partsPerPerson; partIndex += 1) fade.setX(i * partsPerPerson + partIndex, opacity);
    });
    fade.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export function createPedestrians(scene, { limit, coastX, obstaclesAt, trafficAspect, canSpawn = () => true, groundHeight = () => 0, routes = [], localVisits = [], sheltersAt = () => [] }) {
  if (!Number.isFinite(limit) || !Number.isFinite(coastX) || typeof obstaclesAt !== 'function' || typeof trafficAspect !== 'function' || typeof canSpawn !== 'function' || typeof groundHeight !== 'function' || typeof sheltersAt !== 'function') {
    throw new Error('行人系统需要有效的城市边界、海岸位置和障碍物查询');
  }
  const paths = prepareRoutes(routes, limit);
  const localPaths = localVisits.map((visit) => prepareRoutes(visit, limit));
  const groundAt = (x, z) => {
    const height = groundHeight(x, z);
    if (height !== null && !Number.isFinite(height)) throw new Error(`行人地面高度无效：(${x}, ${z})`);
    return height;
  };
  let seed = 16357;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  const group = new THREE.Group();
  group.name = 'city pedestrians';
  scene.add(group);
  const meshes = createBodyMeshes(group, COUNT + localPaths.length);
  const obstacles = [];
  const makePerson = (i, randomValue) => ({
    x: 0, z: 0, ground: 0, route: null, axis: 'z', yaw: 0, opacity: 0, moving: false, active: false, spawnWait: 0, walkBlend: 0, umbrellaBlend: 0, umbrellaGrip: new THREE.Vector3(),
    phoneTime: 0, phoneWait: 0, phoneBlend: 0, seatBlend: 0, glanceYaw: 0, glanceTime: 0, glanceWait: 0, phoneInterval: 16 + (i * 5 % 14), phoneDuration: 3.2 + (i % 4) * 0.55, transitHops: i % 2 === 0 ? 2 : 1,
    obstacle: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'pedestrian' },
    speed: 0.8 + randomValue() * 0.55, height: 0.9 + randomValue() * 0.18, build: 0.88 + randomValue() * 0.24,
    top: TOPS[(i * 5 + Math.floor(i / 4)) % TOPS.length], trousers: TROUSERS[(i * 3) % TROUSERS.length],
    skin: SKINS[(i * 5) % SKINS.length], hair: HAIR[(i * 7) % HAIR.length], shoes: SHOES[(i * 3 + Math.floor(i / 4)) % SHOES.length],
    stride: randomValue() * Math.PI * 2,
  });
  const people = Array.from({ length: COUNT }, (_, i) => makePerson(i, random));
  for (let i = 0; i < localPaths.length; i += 1) {
    const visitor = makePerson(COUNT + i, () => 0.5);
    visitor.top = TOPS[(i + 3) % TOPS.length];
    visitor.skin = SKINS[(i + 3) % SKINS.length];
    visitor.visualVariant = i % 2 === 0 ? 2 : 3;
    people.push(visitor);
  }
  const transit = createBusPassengers(people, { obstaclesAt, groundAt, limit });
  const umbrellas = createPedestrianUmbrellas(group, people);
  setColors(meshes, people);
  let details, horn = null, separated = false;
  animatePeople(meshes, people, 0, null, null, { x: 0, y: PLAYER_EYE_HEIGHT, z: 0 }, obstaclesAt, horn, 0, sheltersAt);
  umbrellas.update();
  const instanceMatrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
  const partBounds = new THREE.Box3(), pedestrianBounds = new THREE.Box3();
  people.forEach((person, index) => registerFlightBounds(person.obstacle, () => {
    pedestrianBounds.makeEmpty();
    for (const [name, mesh] of Object.entries(meshes)) {
      if (name === 'shadow') continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      mesh.updateWorldMatrix(true, false);
      const count = mesh.count / people.length;
      for (let part = 0; part < count; part += 1) {
        mesh.getMatrixAt(index * count + part, instanceMatrix);
        worldMatrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix);
        pedestrianBounds.union(partBounds.copy(mesh.geometry.boundingBox).applyMatrix4(worldMatrix));
      }
    }
    if (details) details.extendFlightBounds(person, pedestrianBounds);
    return { minY: pedestrianBounds.min.y, maxY: pedestrianBounds.max.y };
  }));

  return {
    obstacles,
    umbrellaShelters: umbrellas.shelters,
    connectBusService(service) { transit.connect(service); },
    enableDetails(camera) { if (!details) details = createDetailedPedestrians(group, people, groundAt, camera); },
    honk(position) { horn = { x: position.x, y: position.y, z: position.z, remaining: 1.4 }; },
    update(time, delta, playerPosition, viewerPosition = playerPosition, rainStrength = 0) {
      if (horn && (horn.remaining -= delta) <= 0) horn = null;
      const separation = Math.hypot(viewerPosition.x - playerPosition.x, viewerPosition.z - playerPosition.z);
      if (separation > 100) separated = true;
      else if (separation < 80) separated = false;
      const viewerNearGround = playerPosition.y > 90 && viewerPosition.y <= 90;
      let playerRoutes, viewerRoutes;
      for (const [index, person] of people.entries()) {
        const local = localPaths[index - COUNT];
        const anchor = local?.[0].segments[0];
        const useViewer = local ? viewerPosition.y <= 90 && (playerPosition.y > 90 ||
          Math.hypot(viewerPosition.x - anchor.x, viewerPosition.z - anchor.z) < Math.hypot(playerPosition.x - anchor.x, playerPosition.z - anchor.z))
          : separated ? index >= COUNT - OBSERVER_COUNT : viewerNearGround;
        const center = useViewer ? viewerPosition : playerPosition;
        const distance = Math.hypot(person.x - center.x, person.z - center.z);
        const shouldHide = !person.transit && (center.y > 90 || person.active && distance > (local ? LOCAL_VISIT_DESPAWN_DISTANCE : RESPAWN_DISTANCE));
        if (shouldHide) {
          person.opacity = Math.max(0, person.opacity - delta * 2);
          if (person.opacity === 0) person.active = false;
          person.moving = false;
          continue;
        }
        if (!person.active) {
          person.opacity = 0;
          if (local) {
            const route = local[0], point = routePoint(route, 0);
            const spawnDistance = Math.hypot(point.x - center.x, point.z - center.z);
            const height = routeHeight(point.x, point.z, person, obstaclesAt, limit, groundAt);
            if (center.y > 90 || spawnDistance < 9 || spawnDistance > LOCAL_VISIT_SPAWN_DISTANCE || height === null ||
              !circleClear(point.x, point.z, people, person) || !clearSpawnPlayer(point.x, point.z, height, playerPosition)) continue;
            Object.assign(person, { active: true, route, crossing: null, detour: null, progress: 0, direction: 1,
              x: point.x, z: point.z, ground: height, targetYaw: Math.atan2(-point.dx, -point.dz), turnWait: 0, blockedTime: 0 });
            person.yaw = person.targetYaw;
          } else {
            person.spawnWait -= delta;
            if (person.spawnWait <= 0) {
              const nearbyRoutes = useViewer ? (viewerRoutes ||= nearbyRouteSegments(paths, center)) : (playerRoutes ||= nearbyRouteSegments(paths, center));
              const routeFirst = nearbyRoutes.candidates.length > 0 && random() < 0.65;
              person.active = routeFirst && chooseRoute(person, center, playerPosition, people, random, nearbyRoutes, obstaclesAt, limit, groundAt);
              if (!person.active) person.active = chooseSidewalk(person, center, playerPosition, people, random, obstaclesAt, limit, coastX, canSpawn, groundAt);
              if (!person.active && !routeFirst) person.active = chooseRoute(person, center, playerPosition, people, random, nearbyRoutes, obstaclesAt, limit, groundAt);
              if (!person.active) person.spawnWait = 1 + random() * 0.5;
            }
          }
        }
        if (!person.active) { person.moving = false; continue; }
        person.opacity = THREE.MathUtils.clamp(person.opacity + (shouldHide ? -1 : 1) * delta * 2, 0, 1);
        const transitMotion = transit.update(person, delta, playerPosition);
        const paused = transitMotion === null && pauseForPhone(person, delta, playerPosition);
        person.moving = transitMotion === null ? !paused && (person.route
          ? moveRoutePerson(person, delta, playerPosition, people, obstaclesAt, limit, groundAt)
          : movePerson(person, delta, playerPosition, people, obstaclesAt, limit, coastX, canSpawn, groundAt, trafficAspect, random)) : transitMotion;
        if (person.moving && !person.route) person.phoneWait -= delta;
        if (person.moving) person.stride += delta * person.speed * 3.5;
      }
      animatePeople(meshes, people, delta, details, viewerPosition, playerPosition, obstaclesAt, horn, rainStrength, sheltersAt);
      obstacles.length = 0;
      for (const person of people) {
        if (!person.active || person.opacity <= 0.01 || transit.insideVehicle(person)) continue;
        const visible = seatedPosition(person), x = visible ? visible.x : person.x, z = visible ? visible.z : person.z;
        Object.assign(person.obstacle, { minX: Math.min(x, person.x) - RADIUS, maxX: Math.max(x, person.x) + RADIUS,
          minZ: Math.min(z, person.z) - RADIUS, maxZ: Math.max(z, person.z) + RADIUS,
          signalCrossing: person.crossing ? person.crossing.signal : null });
        obstacles.push(person.obstacle);
      }
      umbrellas.update();
    },
  };
}
