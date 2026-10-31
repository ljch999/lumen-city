import * as THREE from 'three';
import { createTrafficVehicle } from './traffic-vehicles.js';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { CROSSWALK_DEPTH, CROSSWALK_OFFSET, isArterial, railCrossingHeight, roadWidth } from './districts.js';
import { bridgeGroundHeight } from './waterways.js';
import { createSpatialIndex } from './spatial.js';
import { arterialPose, createArterialTraffic } from './arterial-traffic.js';
import { createInterchange } from './traffic-interchange.js';
import { VERTICAL_ROADS, HORIZONTAL_ROADS, LOCAL_NETWORKS, NORTH_RETURN, NORTH_COAST_LOOP, crossingsFor, localRouting, setRoadBounds, boundedLocalRoad, canJoinLocalTraffic } from './traffic-networks.js';

export { VERTICAL_ROADS, HORIZONTAL_ROADS, SIGNAL_INTERSECTIONS, hasTrafficSignal } from './traffic-networks.js';
export function crosswalkPath(points) {
  const padding = 0.35;
  return points.slice(1).map((point, index) => ({
    minX: Math.min(points[index].x, point.x) - padding, maxX: Math.max(points[index].x, point.x) + padding,
    minZ: Math.min(points[index].z, point.z) - padding, maxZ: Math.max(points[index].z, point.z) + padding,
  }));
}
const COLORS = [0xc7d5d2, 0x357687, 0xa55b4e, 0x777e8b, 0x8b9a81, 0x394f69, 0xd5c2a8];
const SERVICE_COLORS = [0xe6e0cf, 0xb9d1d3, 0xded1b7];
const VEHICLE_TYPES = ['sedan', 'hatchback', 'service', 'suv', 'taxi'];
const SIZES = [
  { x: 1, y: 1, z: 1 },
  { x: 0.94, y: 0.95, z: 0.88 },
  { x: 1.05, y: 1.12, z: 1.18 },
];
export const STOP_LINE = 13;
const BRAKING = 4;
const ACCELERATION = 3;
const CARS_PER_LANE = 3;
const TURN_REACH = 11;
const TURN_SPEED = 4;
const PASS_SHIFT = 16;
const PASS_STRAIGHT = 22;
const PASS_DISTANCE = PASS_SHIFT * 2 + PASS_STRAIGHT;
const VISIBILITY_FADE = 60;
const WRAP_SAFETY_DISTANCE = 140;
const WRAP_FADE_SECONDS = 2;
const vehicleType = (index) => index % 9 === 7 ? 4 : index % 9 === 4 ? 3 : index % 3;

function vehicleBounds(car, along) {
  const halfWidth = 1.1 * car.size.x;
  const halfLength = 2.3 * car.size.z;
  return car.axis === 'z'
    ? { minX: car.fixed - halfWidth, maxX: car.fixed + halfWidth, minZ: along - halfLength, maxZ: along + halfLength }
    : { minX: along - halfLength, maxX: along + halfLength, minZ: car.fixed - halfWidth, maxZ: car.fixed + halfWidth };
}

function overlap(a, b, margin = 0) {
  return a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
}

function pedestrianTooClose(a, b) {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dz = Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ);
  return dx * dx + dz * dz < 1;
}

function remainingTurnTouches(turn, paths) {
  const indexAt = turn.progress * (turn.samples.length - 1);
  const first = turn.reversing ? 0 : Math.floor(indexAt);
  const last = turn.reversing ? Math.ceil(indexAt) : turn.samples.length - 1;
  for (let index = first; index <= last; index += 1) {
    if (paths.some((path) => overlap(turn.samples[index], path))) return true;
  }
  return false;
}

export function crosswalkOccupied(crossing, obstacles) {
  const { x, z, axis, paths } = crossing;
  const halfX = roadWidth(x) / 2 + CROSSWALK_OFFSET + CROSSWALK_DEPTH / 2;
  const halfZ = roadWidth(z) / 2 + CROSSWALK_OFFSET + CROSSWALK_DEPTH / 2;
  const junction = { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
  return obstacles.some((box) => {
    if (box.kind !== 'vehicle' && box.kind !== 'player-vehicle') return false;
    if (paths.some((path) => overlap(box, path))) return true;
    const movement = box.trafficMovement;
    if (movement && !movement.controlled && !movement.parked && movement.turn && movement.turn.x === x && movement.turn.z === z && remainingTurnTouches(movement.turn, paths)) return true;
    if (!overlap(box, junction)) return false;
    if (!movement || movement.controlled) return true;
    if (movement.parked) return false;
    if (movement.turn && movement.turn.x === x && movement.turn.z === z) return false;
    if (movement.axis !== axis || movement.road !== (axis === 'x' ? z : x)) return false;
    if (axis === 'x') return movement.direction > 0 ? box.minX < Math.max(...paths.map((path) => path.maxX)) : box.maxX > Math.min(...paths.map((path) => path.minX));
    return movement.direction > 0 ? box.minZ < Math.max(...paths.map((path) => path.maxZ)) : box.maxZ > Math.min(...paths.map((path) => path.minZ));
  });
}

function blockedByPlayerVehicle(car, bounds, obstacle) {
  if (!overlap(bounds, obstacle, 1)) return false;
  if (car.axis !== 'x' && car.axis !== 'z' || overlap(car.obstacle, obstacle) || overlap(bounds, obstacle)) return true;
  const gap = car.axis === 'x'
    ? (box) => car.direction > 0 ? box.minX - obstacle.maxX : obstacle.minX - box.maxX
    : (box) => car.direction > 0 ? box.minZ - obstacle.maxZ : obstacle.minZ - box.maxZ;
  const before = gap(car.obstacle);
  return before <= 0 || gap(bounds) < before;
}

function distanceAhead(car, box) {
  const own = car.obstacle;
  if (car.axis === 'z') {
    if (own.maxX + 0.25 <= box.minX || own.minX - 0.25 >= box.maxX) return Infinity;
    if (car.direction > 0) return box.maxZ <= own.minZ ? Infinity : Math.max(0, box.minZ - own.maxZ);
    return box.minZ >= own.maxZ ? Infinity : Math.max(0, own.minZ - box.maxZ);
  }
  if (own.maxZ + 0.25 <= box.minZ || own.minZ - 0.25 >= box.maxZ) return Infinity;
  if (car.direction > 0) return box.maxX <= own.minX ? Infinity : Math.max(0, box.minX - own.maxX);
  return box.minX >= own.maxX ? Infinity : Math.max(0, own.minX - box.maxX);
}

function nearPlayer(bounds, player, margin) {
  const x = Math.max(bounds.minX, Math.min(player.x, bounds.maxX));
  const z = Math.max(bounds.minZ, Math.min(player.z, bounds.maxZ));
  return Math.hypot(player.x - x, player.z - z) < margin;
}

function signalAspect(axis, x, z, time) {
  const offset = (x + z) / 135 * 3;
  const phase = ((time + offset) % 40 + 40) % 40;
  if (axis === 'z') return phase < 15 ? 'green' : phase < 20 ? 'yellow' : 'red';
  return phase < 20 ? 'red' : phase < 35 ? 'green' : 'yellow';
}

function greenFor(car, cross, time) {
  const x = car.axis === 'z' ? car.road : cross;
  const z = car.axis === 'z' ? cross : car.road;
  return signalAspect(car.axis, x, z, time) === 'green';
}

function stopLineDistance(car, cross) {
  return Math.max(STOP_LINE, roadWidth(cross) / 2 + CROSSWALK_OFFSET + CROSSWALK_DEPTH / 2 + 2.3 * car.size.z + 0.35);
}

function occupiesJunction(car, x, z) {
  const centerX = (car.obstacle.minX + car.obstacle.maxX) / 2;
  const centerZ = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
  const distance = car.axis === 'x' || car.axis === 'z' ? stopLineDistance(car, car.axis === 'z' ? z : x) : STOP_LINE;
  return Math.abs(centerX - x) < (car.axis === 'x' ? distance : STOP_LINE) &&
    Math.abs(centerZ - z) < (car.axis === 'z' ? distance : STOP_LINE);
}

function crossingAt(car, next) {
  const crossings = crossingsFor(car);
  return crossings.find((cross) => {
    const before = (cross - car.along) * car.direction;
    const after = (cross - next) * car.direction;
    const distance = stopLineDistance(car, cross);
    return before >= distance && after < distance;
  });
}

function crossingInUse(car, cross, plan, pedestrians) {
  const x = plan ? plan.x : car.axis === 'z' ? car.road : cross;
  const z = plan ? plan.z : car.axis === 'z' ? cross : car.road;
  return pedestrians.some((pedestrian) => {
    const crossing = pedestrian.signalCrossing;
    if (!crossing || crossing.x !== x || crossing.z !== z) return false;
    if (!plan) return crossing.axis === car.axis;
    return remainingTurnTouches(plan, crossing.paths);
  });
}

function turnBounds(car, point, heading) {
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  const cosine = Math.abs(Math.cos(heading)), sine = Math.abs(Math.sin(heading));
  const halfX = cosine * width + sine * length, halfZ = sine * width + cosine * length;
  return { minX: point.x - halfX, maxX: point.x + halfX, minZ: point.z - halfZ, maxZ: point.z + halfZ };
}

function planTurn(car, cross, direction) {
  const x = car.axis === 'z' ? car.road : cross;
  const z = car.axis === 'z' ? cross : car.road;
  const offset = (value) => value < 0 ? 3.4 : -3.4;
  const start = car.axis === 'z'
    ? new THREE.Vector3(x + offset(car.direction), 0, z - car.direction * TURN_REACH)
    : new THREE.Vector3(x - car.direction * TURN_REACH, 0, z + offset(car.direction));
  const end = car.axis === 'z'
    ? new THREE.Vector3(x + direction * TURN_REACH, 0, z + offset(direction))
    : new THREE.Vector3(x + offset(direction), 0, z + direction * TURN_REACH);
  const incoming = car.axis === 'z' ? new THREE.Vector3(0, 0, car.direction) : new THREE.Vector3(car.direction, 0, 0);
  const outgoing = car.axis === 'z' ? new THREE.Vector3(direction, 0, 0) : new THREE.Vector3(0, 0, direction);
  const curve = new THREE.CubicBezierCurve3(start, start.clone().addScaledVector(incoming, TURN_REACH * 0.68), end.clone().addScaledVector(outgoing, -TURN_REACH * 0.68), end);
  curve.arcLengthDivisions = 32;
  const samples = [];
  for (let i = 0; i <= 24; i += 1) {
    const point = curve.getPointAt(i / 24), tangent = curve.getTangentAt(i / 24);
    samples.push(turnBounds(car, point, Math.atan2(-tangent.x, -tangent.z)));
  }
  const bounds = {
    minX: Math.min(...samples.map((box) => box.minX)), maxX: Math.max(...samples.map((box) => box.maxX)),
    minZ: Math.min(...samples.map((box) => box.minZ)), maxZ: Math.max(...samples.map((box) => box.maxZ)),
  };
  return { x, z, key: `${x},${z}`, cross, direction, curve, length: curve.getLength(), samples, bounds, progress: 0, heading: Math.atan2(-incoming.x, -incoming.z) };
}

function planNorthReturn(car) {
  const x = NORTH_RETURN.entrance, z = NORTH_RETURN.edge, targetZ = z + 3.4;
  const radius = car.along - targetZ, k = 4 * (Math.sqrt(2) - 1) / 3;
  const start = new THREE.Vector3(car.fixed, 0, car.along), corner = new THREE.Vector3(car.fixed - radius, 0, targetZ);
  const arc = new THREE.CubicBezierCurve3(start, new THREE.Vector3(start.x, 0, start.z - k * radius),
    new THREE.Vector3(corner.x + k * radius, 0, corner.z), corner);
  arc.arcLengthDivisions = 128;
  const curve = new THREE.CurvePath();
  curve.add(arc); curve.add(new THREE.LineCurve3(corner, new THREE.Vector3(x - TURN_REACH, 0, targetZ)));
  const samples = [];
  for (let i = 0; i <= 48; i += 1) {
    const point = curve.getPointAt(i / 48), tangent = curve.getTangentAt(i / 48);
    samples.push(turnBounds(car, point, Math.atan2(-tangent.x, -tangent.z)));
  }
  const bounds = { minX: Math.min(...samples.map((box) => box.minX)), maxX: Math.max(...samples.map((box) => box.maxX)),
    minZ: Math.min(...samples.map((box) => box.minZ)), maxZ: Math.max(...samples.map((box) => box.maxZ)) };
  return { x, z, key: `${x},${z}`, cross: z, direction: -1, curve, length: curve.getLength(), samples, bounds, progress: 0, heading: 0, kind: 'north-return' };
}

function turnChoice(car, cross) {
  const value = ((car.id * 11 + Math.round(car.road / 45) * 5 + Math.round(cross / 45) * 7 + car.turnCount * 3) % 9 + 9) % 9;
  return value === 0 ? -1 : value === 1 ? 1 : 0;
}

function parkedAhead(car, cross, vehicles) {
  const crossings = crossingsFor(car);
  const next = Math.min(...crossings.map((value) => (value - cross) * car.direction).filter((distance) => distance > 0));
  return vehicles.some((other) => {
    if (!other.parked || other.controlled) return false;
    const box = other.obstacle;
    const lateralMin = car.axis === 'z' ? box.minX : box.minZ;
    const lateralMax = car.axis === 'z' ? box.maxX : box.maxZ;
    if (lateralMin >= car.fixed + 1.1 * car.size.x + 1 || lateralMax <= car.fixed - 1.1 * car.size.x - 1) return false;
    const along = car.axis === 'z' ? (box.minZ + box.maxZ) / 2 : (box.minX + box.maxX) / 2;
    const distance = (along - cross) * car.direction;
    return distance >= 0 && distance < next;
  });
}

function passingPose(car, pass, distance) {
  const returning = distance > PASS_SHIFT + PASS_STRAIGHT;
  const progress = returning ? (distance - PASS_SHIFT - PASS_STRAIGHT) / PASS_SHIFT : Math.min(1, distance / PASS_SHIFT);
  const smooth = progress * progress * (3 - 2 * progress);
  const span = -2 * (pass.fixed - car.road);
  const lateral = returning ? span * (1 - smooth) : span * smooth;
  const slope = (returning ? -1 : 1) * span * 6 * progress * (1 - progress) / PASS_SHIFT;
  const along = pass.along + car.direction * distance;
  const point = car.axis === 'z' ? new THREE.Vector3(pass.fixed + lateral, 0, along) : new THREE.Vector3(along, 0, pass.fixed + lateral);
  const heading = car.axis === 'z' ? Math.atan2(-slope, -car.direction) : Math.atan2(-car.direction, -slope);
  return { point, heading };
}

function passingPlan(car, parked, fixedAt) {
  const target = parked.find((other) => {
    const box = other.obstacle;
    const lateralMin = car.axis === 'z' ? box.minX : box.minZ, lateralMax = car.axis === 'z' ? box.maxX : box.maxZ;
    const along = car.axis === 'z' ? (box.minZ + box.maxZ) / 2 : (box.minX + box.maxX) / 2;
    const distance = (along - car.along) * car.direction;
    return distance > 0 && distance <= 26 && lateralMin < car.fixed + 1.1 * car.size.x + 1 && lateralMax > car.fixed - 1.1 * car.size.x - 1;
  });
  if (!target) return null;
  const targetAlong = car.axis === 'z' ? (target.obstacle.minZ + target.obstacle.maxZ) / 2 : (target.obstacle.minX + target.obstacle.maxX) / 2;
  const reverse = Math.max(0, 25 - (targetAlong - car.along) * car.direction);
  const start = car.along - car.direction * reverse, finish = start + car.direction * PASS_DISTANCE;
  const low = Math.min(start, finish) - 8, high = Math.max(start, finish) + 8;
  const crossings = crossingsFor(car);
  if (low <= car.begin || high >= car.end) return null;
  // Enclose the complete reversing and passing path, including the largest projected vehicle extent while turning.
  const extent = Math.hypot(1.1 * car.size.x, 2.3 * car.size.z);
  const first = Math.min(car.along, start, finish) - extent, last = Math.max(car.along, start, finish) + extent;
  if (crossings.some((cross) => {
    const line = Math.max(STOP_LINE - 2.1, roadWidth(cross) / 2 + CROSSWALK_OFFSET + CROSSWALK_DEPTH / 2 + 0.35);
    return first <= cross + line && last >= cross - line;
  })) return null;
  const pass = { car, target, along: start, approach: car.along, fixed: car.fixed, low, high, reverse, progress: 0 };
  pass.heading = passingPose(car, pass, 0).heading;
  for (let distance = 0; distance <= reverse; distance += 1) {
    const along = car.along - car.direction * distance, bounds = vehicleBounds(car, along);
    const x = car.axis === 'z' ? car.fixed : along, z = car.axis === 'z' ? along : car.fixed;
    if (parked.some((other) => overlap(bounds, other.obstacle, 0.1)) || fixedAt(x, z).some((other) => overlap(bounds, other, 0.1))) return null;
  }
  for (let distance = 0; distance <= PASS_DISTANCE; distance += 1) {
    const { point, heading } = passingPose(car, pass, distance);
    const bounds = turnBounds(car, point, heading);
    if (parked.some((other) => overlap(bounds, other.obstacle, 1)) || fixedAt(point.x, point.z).some((other) => overlap(bounds, other, 0.1))) return null;
  }
  return pass;
}

function startPosition(car, index, existing, fixedAt) {
  const span = car.end - car.begin;
  let along = car.begin + 90 + ((index * 233 + (car.direction > 0 ? 381 : 0)) % (span - 180));
  const crossings = crossingsFor(car);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const bounds = vehicleBounds(car, along);
    const x = car.axis === 'z' ? car.fixed : along;
    const z = car.axis === 'z' ? along : car.fixed;
    if (!crossings.some((center) => Math.abs(along - center) < 18) && !existing.some((other) => overlap(bounds, other.obstacle, 4)) && !fixedAt(x, z).some((item) => overlap(bounds, item, 1))) return along;
    along = car.begin + 90 + ((along - car.begin - 90 + 41) % (span - 180));
  }
  throw new Error(`车辆无法找到安全起始位置：${car.axis} ${car.road}`);
}

function addLocalFleet(cars, networkIndex, starts, limit, coastX, obstacles, fixedAt) {
  for (const [axis, road, direction, preferred] of starts) {
    const index = cars.length, size = SIZES[index % SIZES.length];
    const car = {
      axis, road, direction, size, id: index, vehicleType: vehicleType(index), turnCount: 0, colorIndex: index % COLORS.length,
      fixed: road + (direction < 0 ? 3.4 : -3.4), [LOCAL_NETWORKS[networkIndex].flag]: true,
      speed: 5.5 + index % 5 * 0.65, travelSpeed: 0, wrapOpacity: 1, wrapPending: false, wrapHiddenFrame: 0,
      model: new THREE.Object3D(), obstacle: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'vehicle' },
    };
    setRoadBounds(car, limit, coastX);
    const centers = crossingsFor(car), candidates = [preferred, ...centers.slice(1).map((cross, i) => (centers[i] + cross) / 2)];
    car.along = candidates.find((along) => {
      if (centers.some((cross) => Math.abs(along - cross) < 18)) return false;
      const bounds = vehicleBounds(car, along), x = axis === 'z' ? car.fixed : along, z = axis === 'z' ? along : car.fixed;
      return !cars.some((other) => overlap(bounds, other.obstacle, 4)) && !fixedAt(x, z).some((item) => overlap(bounds, item, 1));
    });
    if (car.along === undefined) throw new Error(`附近车流无法找到安全起点：${axis} ${road}`);
    Object.assign(car.obstacle, vehicleBounds(car, car.along));
    car.model.scale.set(size.x, size.y, size.z);
    car.model.rotation.y = axis === 'z' ? (direction > 0 ? Math.PI : 0) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2);
    initializeWheelMotion(car);
    cars.push(car);
    obstacles.push(car.obstacle);
  }
}

function makeFleet(limit, coastX, obstacles, fixedAt) {
  const cars = [];
  for (const [axis, roads] of [['z', VERTICAL_ROADS], ['x', HORIZONTAL_ROADS]]) {
    for (const road of roads) for (const direction of [-1, 1]) for (let slot = 0; slot < CARS_PER_LANE; slot += 1) {
      const index = cars.length;
      const size = SIZES[index % SIZES.length];
      const car = {
        axis, road, direction, size, id: index, vehicleType: vehicleType(index), turnCount: 0, colorIndex: index % COLORS.length,
        fixed: road + (direction < 0 ? 3.4 : -3.4),
        begin: -limit + 7,
        end: (axis === 'z' ? limit : coastX) - 7,
        speed: 5.5 + index % 5 * 0.65,
        travelSpeed: 0, wrapOpacity: 1, wrapPending: false, wrapHiddenFrame: 0,
        model: new THREE.Object3D(),
        obstacle: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'vehicle' },
      };
      car.along = startPosition(car, index, cars, fixedAt);
      Object.assign(car.obstacle, vehicleBounds(car, car.along));
      car.model.scale.set(size.x, size.y, size.z);
      car.model.rotation.y = axis === 'z' ? (direction > 0 ? Math.PI : 0) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2);
      initializeWheelMotion(car);
      cars.push(car);
      obstacles.push(car.obstacle);
    }
  }
  for (const [axis, direction, along] of [
    ['z', -1, -45], ['z', 1, -18], ['x', 1, 55], ['x', -1, -60],
    ['z', -1, -110], ['z', 1, 110], ['x', 1, -110], ['x', -1, 110],
    ['z', -1, -75], ['z', 1, 75], ['x', 1, 25], ['x', -1, -25],
  ]) {
    const index = cars.length;
    const size = SIZES[index % SIZES.length];
    const car = {
      axis, road: 0, direction, size, along, id: index, vehicleType: vehicleType(index), turnCount: 0, colorIndex: index % COLORS.length,
      fixed: direction < 0 ? 3.4 : -3.4,
      begin: -limit + 7, end: (axis === 'z' ? limit : coastX) - 7,
      speed: 5.5 + index % 5 * 0.65,
      travelSpeed: 0, wrapOpacity: 1, wrapPending: false, wrapHiddenFrame: 0,
      model: new THREE.Object3D(),
      obstacle: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'vehicle' },
    };
    Object.assign(car.obstacle, vehicleBounds(car, along));
    const x = axis === 'z' ? car.fixed : along;
    const z = axis === 'z' ? along : car.fixed;
    if (cars.some((other) => overlap(car.obstacle, other.obstacle, 4)) || fixedAt(x, z).some((item) => overlap(car.obstacle, item, 1))) car.along = startPosition(car, index, cars, fixedAt);
    Object.assign(car.obstacle, vehicleBounds(car, car.along));
    car.model.scale.set(size.x, size.y, size.z);
    car.model.rotation.y = axis === 'z' ? (direction > 0 ? Math.PI : 0) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2);
    initializeWheelMotion(car);
    cars.push(car);
    obstacles.push(car.obstacle);
  }
  addLocalFleet(cars, 0, [['x', -135, 1, 157.5], ['x', -180, 1, 202.5], ['x', -135, -1, 247.5],
    ['x', -90, -1, 202.5], ['z', 180, 1, -157.5], ['z', 225, -1, -112.5]], limit, coastX, obstacles, fixedAt);
  return cars;
}

function currentHeading(car) {
  if (car.parked) return car.model.rotation.y;
  if (car.interchange) return car.interchange.heading;
  if (car.axis === 'arterial') return arterialPose(car.along, car.direction, car.size).heading;
  if (car.turn) return car.turn.heading;
  if (car.bypass) return car.bypass.heading;
  return car.axis === 'z' ? (car.direction > 0 ? Math.PI : 0) : (car.direction > 0 ? -Math.PI / 2 : Math.PI / 2);
}

function initializeWheelMotion(car) {
  car.wheelX = (car.obstacle.minX + car.obstacle.maxX) / 2;
  car.wheelZ = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
  car.wheelHeading = car.model.rotation.y;
  car.wheelSpin = 0;
  car.wheelSteer = 0;
}

function updateWheelMotion(cars, delta) {
  for (const car of cars) {
    const x = (car.obstacle.minX + car.obstacle.maxX) / 2, z = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
    const heading = currentHeading(car), dx = x - car.wheelX, dz = z - car.wheelZ;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.0001 && distance < 100) {
      const change = Math.atan2(Math.sin(heading - car.wheelHeading), Math.cos(heading - car.wheelHeading));
      const middle = car.wheelHeading + change / 2;
      const forward = -Math.sin(middle) * dx - Math.cos(middle) * dz;
      car.wheelSpin = (car.wheelSpin - forward / (0.34 * car.size.y)) % (Math.PI * 2);
      const target = Math.abs(forward) > 0.0001 ? Math.max(-0.6, Math.min(0.6, Math.atan(2.5 * change / forward))) : 0;
      car.wheelSteer += (target - car.wheelSteer) * Math.min(1, delta * 10);
    } else if (distance >= 100) car.wheelSteer = 0;
    car.wheelX = x;
    car.wheelZ = z;
    car.wheelHeading = heading;
  }
}

function trackHeight(x, z) {
  const crossing = railCrossingHeight(x, z);
  if (crossing !== null) return crossing;
  const bridge = bridgeGroundHeight(x, z);
  return bridge === null ? (isArterial(x, z) ? 0.17 : 0) : bridge;
}

function updateTrackModel(car) {
  const x = car.axis === 'arterial' || car.interchange ? (car.obstacle.minX + car.obstacle.maxX) / 2 : car.axis === 'z' ? car.fixed : car.along;
  const z = car.axis === 'arterial' || car.interchange ? (car.obstacle.minZ + car.obstacle.maxZ) / 2 : car.axis === 'z' ? car.along : car.fixed;
  const heading = currentHeading(car), rightX = Math.cos(heading), rightZ = -Math.sin(heading);
  const frontX = -Math.sin(heading), frontZ = -Math.cos(heading);
  const halfWidth = 0.91 * car.size.x, halfLength = 1.36 * car.size.z;
  const height = (side, end) => trackHeight(x + side * rightX * halfWidth + end * frontX * halfLength, z + side * rightZ * halfWidth + end * frontZ * halfLength);
  const frontLeft = height(-1, 1), frontRight = height(1, 1), backLeft = height(-1, -1), backRight = height(1, -1);
  const pitch = Math.atan2((frontLeft + frontRight - backLeft - backRight) / 2, halfLength * 2);
  const roll = Math.atan2((frontRight + backRight - frontLeft - backLeft) / 2, halfWidth * 2);
  car.model.position.set(x, (frontLeft + frontRight + backLeft + backRight) / 4, z);
  car.model.rotation.set(pitch, heading, roll, 'YXZ');
}

function advancePassingCar(car, step, isBlocked, passing) {
  const pass = car.bypass;
  if (pass.reverse > 0) {
    car.travelSpeed = Math.min(2, car.travelSpeed + ACCELERATION * step);
    const distance = Math.min(pass.reverse, car.travelSpeed * step);
    const next = car.along - car.direction * distance, bounds = vehicleBounds(car, next);
    const x = car.axis === 'z' ? car.fixed : next, z = car.axis === 'z' ? next : car.fixed;
    if (isBlocked(car, bounds, x, z)) { car.travelSpeed = 0; return; }
    car.along = next;
    pass.reverse -= distance;
    if (pass.reverse === 0) car.travelSpeed = 0;
    Object.assign(car.obstacle, bounds);
    return;
  }
  car.travelSpeed = Math.min(TURN_SPEED, car.travelSpeed + ACCELERATION * step);
  const distance = Math.min(PASS_DISTANCE, pass.progress + car.travelSpeed * step);
  const { point, heading } = passingPose(car, pass, distance);
  const bounds = turnBounds(car, point, heading);
  if (isBlocked(car, bounds, point.x, point.z)) { car.travelSpeed = 0; return; }
  pass.progress = distance;
  pass.heading = heading;
  if (car.axis === 'z') { car.fixed = point.x; car.along = point.z; }
  else { car.along = point.x; car.fixed = point.z; }
  Object.assign(car.obstacle, bounds);
  if (distance === PASS_DISTANCE) {
    car.fixed = pass.fixed;
    Object.assign(car.obstacle, vehicleBounds(car, car.along));
    passing.splice(passing.indexOf(pass), 1);
    car.bypass = null;
  }
}

function createFleetMeshes(scene, cars) {
  const colors = COLORS.map((value) => new THREE.Color(value));
  const serviceColors = SERVICE_COLORS.map((value) => new THREE.Color(value));
  const taxiColor = new THREE.Color(0xe9b62b);
  const materials = new Map();
  function fadedMesh(geometry, material, count) {
    const lamp = material.userData.trafficLamp;
    if (!materials.has(material)) {
      const faded = material.clone();
      faded.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float instanceFade; varying float vInstanceFade;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceFade = instanceFade;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vInstanceFade;')
          .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
            if (vInstanceFade < 0.999) {
              vec2 p = mod(floor(gl_FragCoord.xy), 4.0);
              float threshold = (mod(p.x, 2.0) * 8.0 + mod(p.y, 2.0) * 4.0 +
                mod(floor(p.x / 2.0) + floor(p.y / 2.0), 2.0) * 2.0 + floor(p.y / 2.0) + 0.5) / 16.0;
              if (vInstanceFade < threshold) discard;
            }`);
        if (lamp) {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float instanceLamp; varying float vInstanceLamp;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              vInstanceLamp = ${lamp === 'indicator' ? 'position.y > 1.5 ? 1.0 : step(0.5, instanceLamp * sign(position.x)) * 20.0' : 'instanceLamp'};`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vInstanceLamp;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vInstanceLamp;');
        }
      };
      faded.customProgramCacheKey = () => `city-traffic-fade-${lamp || 'body'}`;
      materials.set(material, faded);
    }
    const copy = geometry.clone();
    copy.setAttribute('instanceFade', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    if (lamp) copy.setAttribute('instanceLamp', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(copy, materials.get(material), count);
    mesh.userData.trafficLamp = lamp;
    return mesh;
  }
  const variants = VEHICLE_TYPES.map((type) => {
    const { body, wheels } = createTrafficVehicle(type), parts = [];
    body.updateMatrixWorld(true);
    body.traverse((part) => {
      if (!part.isMesh) return;
      const isBody = part.userData.vehiclePaint === true;
      const mesh = fadedMesh(part.geometry, part.material, cars.length);
      mesh.name = `traffic ${type} body`;
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      if (isBody) mesh.setColorAt(0, colors[0]);
      mesh.count = 0;
      mesh.visible = false;
      scene.add(mesh);
      parts.push({ mesh, local: part.matrixWorld.clone(), isBody, isGlass: part.material.userData.vehicleGlass === true, lamp: part.material.userData.trafficLamp });
    });
    for (const wheel of wheels) {
      wheel.parts = [];
      wheel.spin.traverse((part) => { if (part.isMesh) wheel.parts.push(part); });
    }
    return { parts, wheels };
  });
  const wheelParts = variants[0].wheels[0].parts.map((part, index) => {
    const mesh = fadedMesh(part.geometry, part.material, cars.length * 4);
    mesh.name = `traffic wheel ${index}`;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  const matrix = new THREE.Matrix4();
  return (fadeAt, night, time) => {
    const counts = VEHICLE_TYPES.map(() => 0);
    let visibleWheels = 0;
    for (const car of cars) {
      const fade = fadeAt(car.obstacle) * car.wrapOpacity;
      car.visualFade = fade;
      if (fade <= 0) continue;
      if (!car.parked) updateTrackModel(car);
      car.model.updateMatrix();
      const variant = variants[car.vehicleType], slot = counts[car.vehicleType]++;
      const active = !car.parked || car.controlled;
      const turn = !car.parked && (car.turn || car.plan || car.candidate);
      const signal = car.interchange ? (car.interchange.entering ? -1 : 1) : turn && car.axis !== 'arterial' ? (car.axis === 'z' ? -1 : 1) * car.direction * turn.direction : 0;
      const flash = Math.floor(time * 2) % 2 === 0 ? signal : 0;
      for (const part of variant.parts) {
        matrix.multiplyMatrices(car.model.matrix, part.local);
        part.mesh.setMatrixAt(slot, matrix);
        part.mesh.geometry.getAttribute('instanceFade').setX(slot, car.controlled && car.interiorView && part.isGlass ? 0 : fade);
        if (part.lamp) {
          const level = part.lamp === 'head' ? (active ? night * 12 : 0)
            : part.lamp === 'tail' ? (active ? night * 6 + (car.braking ? 24 : 0) : 0) : flash;
          part.mesh.geometry.getAttribute('instanceLamp').setX(slot, level);
        }
        if (part.isBody) part.mesh.setColorAt(slot, car.vehicleType === 4 ? taxiColor : car.vehicleType === 2 ? serviceColors[car.colorIndex % serviceColors.length] : colors[car.colorIndex]);
      }
      for (const wheel of variant.wheels) {
        wheel.steer.rotation.y = wheel.front ? car.wheelSteer : 0;
        wheel.spin.rotation.x = car.wheelSpin;
        wheel.group.updateMatrixWorld(true);
        for (let i = 0; i < wheelParts.length; i += 1) {
          matrix.multiplyMatrices(car.model.matrix, wheel.parts[i].matrixWorld);
          wheelParts[i].setMatrixAt(visibleWheels, matrix);
          wheelParts[i].geometry.getAttribute('instanceFade').setX(visibleWheels, fade);
        }
        visibleWheels += 1;
      }
    }
    for (let i = 0; i < variants.length; i += 1) for (const part of variants[i].parts) {
      part.mesh.count = counts[i];
      part.mesh.visible = counts[i] > 0;
      if (counts[i]) {
        part.mesh.instanceMatrix.needsUpdate = true;
        part.mesh.geometry.getAttribute('instanceFade').needsUpdate = true;
        if (part.lamp) part.mesh.geometry.getAttribute('instanceLamp').needsUpdate = true;
        if (part.isBody) part.mesh.instanceColor.needsUpdate = true;
      }
    }
    for (const mesh of wheelParts) {
      mesh.count = visibleWheels;
      mesh.visible = visibleWheels > 0;
      if (visibleWheels) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.getAttribute('instanceFade').needsUpdate = true;
      }
    }
  };
}

export function createTraffic(scene, obstacles, { limit, coastX }) {
  if (!Number.isFinite(limit) || !Number.isFinite(coastX) || limit <= 200 || coastX <= -limit + 200) throw new Error('城市交通缺少有效的地图边界');
  const fixedAt = createSpatialIndex(obstacles.filter((item) => item.kind !== 'vehicle'));
  const vehicles = makeFleet(limit, coastX, obstacles, fixedAt);
  const arterial = createArterialTraffic({ vehicles, obstacles, fixedAt, limit, coastX, vertical: VERTICAL_ROADS, horizontal: HORIZONTAL_ROADS, sizes: SIZES, colorCount: COLORS.length });
  addLocalFleet(vehicles, 1, [['x', -135, 1, 22.5], ['x', -90, -1, 67.5], ['x', -45, 1, 112.5],
    ['z', 45, 1, -112.5]], limit, coastX, obstacles, fixedAt);
  const reservations = new Map();
  let time = 0, frame = 0, night = 0;
  const localVacancies = new Map(LOCAL_NETWORKS.map((network) => [network.flag, 0]));
  const interchange = createInterchange({ arterial, fixedAt, limit, coastX, turnBounds, vehicleBounds, overlap, acceleration: ACCELERATION, turnSpeed: TURN_SPEED,
    vertical: VERTICAL_ROADS, horizontal: HORIZONTAL_ROADS, reservations, signalGreen: (road, cross) => signalAspect('z', road, cross, time) === 'green' });
  arterial.cars.forEach(initializeWheelMotion);
  const drawFleet = createFleetMeshes(scene, vehicles);
  const flightModels = VEHICLE_TYPES.map((type) => {
    const { body, wheels } = createTrafficVehicle(type), group = new THREE.Group();
    group.add(body, ...wheels.map((wheel) => wheel.group));
    return { group, wheels };
  });
  for (const car of vehicles) {
    const { group, wheels } = flightModels[car.vehicleType];
    registerModelFlightBounds(car.obstacle, group, () => {
      if (!car.parked) updateTrackModel(car);
      group.position.copy(car.model.position);
      group.quaternion.copy(car.model.quaternion);
      group.scale.copy(car.model.scale);
      for (const wheel of wheels) {
        wheel.steer.rotation.y = wheel.front ? car.wheelSteer : 0;
        wheel.spin.rotation.x = car.wheelSpin;
      }
    });
  }
  const external = [];
  const passing = [];
  const viewProjection = new THREE.Matrix4(), viewFrustum = new THREE.Frustum(), viewBox = new THREE.Box3();
  let pedestrians;
  function inView(box, camera, visibility) {
    if (!nearPlayer(box, camera.position, visibility)) return false;
    viewBox.min.set(box.minX, -1, box.minZ);
    viewBox.max.set(box.maxX, 4, box.maxZ);
    return viewFrustum.intersectsBox(viewBox);
  }
  return {
    vehicles,
    get night() { return night; },
    pose(car) {
      if (!car.parked) updateTrackModel(car);
      return car.model;
    },
    takeControl(car) {
      if (car.controlled || !car.parked && Math.abs(car.travelSpeed) > 0.05) return false;
      for (const network of LOCAL_NETWORKS) if (car[network.flag]) {
        car[network.flag] = false;
        localVacancies.set(network.flag, localVacancies.get(network.flag) + 1);
      }
      if (!car.parked) updateTrackModel(car);
      const turn = car.turn || car.plan;
      if (turn && reservations.get(turn.key) === car) reservations.delete(turn.key);
      if (car.bypass) passing.splice(passing.indexOf(car.bypass), 1);
      interchange.release(car);
      if (car.axis === 'arterial' || car.interchange) arterial.release(car);
      car.turn = car.plan = car.candidate = car.bypass = car.passCandidate = null;
      car.interchange = null;
      car.turnWait = 0;
      car.travelSpeed = 0;
      car.wrapOpacity = 1;
      car.wrapPending = false;
      car.northLoop = false;
      car.northCandidate = null;
      car.coastLoop = false;
      car.interiorView = false;
      car.parked = car.controlled = true;
      return true;
    },
    releaseControl(car) {
      if (!car.controlled) throw new Error('交通车辆未被玩家接管');
      car.controlled = false;
      car.interiorView = false;
    },
    addObstacle(obstacle) { external.push(obstacle); },
    setPedestrianObstacles(obstacles) { pedestrians = obstacles; },
    setNight(value) { night = value; },
    aspect(axis, x, z) { return signalAspect(axis, x, z, time); },
    update(delta, player, camera) {
      if (!Array.isArray(pedestrians)) throw new Error('城市交通缺少行人碰撞数据');
      if (!camera || !camera.isCamera) throw new Error('城市交通缺少当前摄像机');
      camera.updateMatrixWorld();
      frame += 1;
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      viewFrustum.setFromProjectionMatrix(viewProjection);
      const visibility = Math.max(Math.min(1000, 360 + Math.max(0, player.y) * 1.6) + 30, Math.max(0, camera.position.y) * 3);
      const visible = (box) => inView(box, camera, visibility);
      const fadeAt = (box) => {
        if (!visible(box)) return 0;
        const x = Math.max(box.minX, Math.min(camera.position.x, box.maxX));
        const z = Math.max(box.minZ, Math.min(camera.position.z, box.maxZ));
        return Math.min(1, (visibility - Math.hypot(camera.position.x - x, camera.position.z - z)) / VISIBILITY_FADE);
      };
      const steps = Math.max(1, Math.ceil(delta / 0.05));
      const step = delta / steps;
      const parkedOrPlayerVehicleBlocks = (car, bounds) => vehicles.some((other) => other !== car &&
        (other.controlled ? blockedByPlayerVehicle(car, bounds, other.obstacle) : other.parked && overlap(bounds, other.obstacle, 1))) ||
        external.some((item) => item.kind === 'player-vehicle' && blockedByPlayerVehicle(car, bounds, item));
      const isBlocked = (car, bounds, x, z) => car.passenger !== player && player.y <= 5 && nearPlayer(bounds, player, 0.8) || arterial.blocksGrid(car, bounds) || vehicles.some((other) => other !== car && (other.controlled ? blockedByPlayerVehicle(car, bounds, other.obstacle) : overlap(bounds, other.obstacle, 1))) || external.some((item) => item.kind === 'player-vehicle' ? blockedByPlayerVehicle(car, bounds, item) : overlap(bounds, item, 1)) || pedestrians.some((item) => car.turn ? pedestrianTooClose(bounds, item) : overlap(bounds, item, 1)) || fixedAt(x, z).some((item) => overlap(bounds, item, 0.1));
      const occupied = (car, box) => vehicles.some((other) => other !== car && overlap(box, other.obstacle, 1)) ||
        external.some((item) => overlap(box, item, 1)) || pedestrians.some((item) => overlap(box, item, 1)) ||
        car.passenger !== player && player.y <= 5 && nearPlayer(box, player, 0.8);
      const turnBlocked = (car, plan, x, z) => {
        if (crossingInUse(car, plan.cross, plan, pedestrians)) return true;
        if (plan.blocked === undefined) plan.blocked = plan.samples.some((box) => fixedAt((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2).some((item) => overlap(box, item, 0.1)));
        return plan.blocked || plan.samples.some((box) => arterial.blocksGrid(car, box)) || vehicles.some((other) => other !== car && (occupiesJunction(other, x, z) || overlap(plan.bounds, other.obstacle, 1) && plan.samples.some((box) => overlap(box, other.obstacle, 1)))) ||
          external.some((item) => overlap(plan.bounds, item, 1) && plan.samples.some((box) => overlap(box, item, 1))) ||
          pedestrians.some((item) => overlap(plan.bounds, item, 1) && plan.samples.some((box) => pedestrianTooClose(box, item))) ||
          player.y <= 5 && nearPlayer(plan.bounds, player, 0.8) && plan.samples.some((box) => nearPlayer(box, player, 0.8));
      };
      for (let i = 0; i < steps; i += 1) {
        time += step;
        arterial.tick(step, external);
        const parked = vehicles.filter((car) => car.parked && !car.controlled);
        for (const box of external) if (box.parked) parked.push({ obstacle: box, parked: true });
        for (const car of vehicles) {
          if (car.parked) continue;
          for (const network of LOCAL_NETWORKS) if (localVacancies.get(network.flag) > 0 && canJoinLocalTraffic(car, network)) {
            car[network.flag] = true;
            setRoadBounds(car, limit, coastX);
            localVacancies.set(network.flag, localVacancies.get(network.flag) - 1);
            break;
          }
          if (!car.interchange) interchange.releaseCleared(car);
          if (!car.interchange) interchange.start(car, step, occupied);
          if (car.interchange) { interchange.advance(car, step, isBlocked); continue; }
          if (car.axis === 'arterial') {
            arterial.update(car, step, player, camera, pedestrians, external, fadeAt, frame);
            continue;
          }
          if (!car.coastLoop && !car.northLoop && !car.turn && !car.plan && car.axis === 'x' && car.road === NORTH_COAST_LOOP.north &&
            car.direction === 1 && car.along >= NORTH_COAST_LOOP.west + TURN_REACH - 0.1 && car.along <= NORTH_COAST_LOOP.east - STOP_LINE) car.coastLoop = true;
          if (nearPlayer(car.obstacle, player, WRAP_SAFETY_DISTANCE) || nearPlayer(car.obstacle, camera.position, WRAP_SAFETY_DISTANCE)) car.wrapOpacity = 1;
          else if (!car.wrapPending) car.wrapOpacity = Math.min(1, car.wrapOpacity + step / WRAP_FADE_SECONDS);
          const x = car.axis === 'z' ? car.fixed : car.along;
          const z = car.axis === 'z' ? car.along : car.fixed;
          if (car.bypass) {
            advancePassingCar(car, step, isBlocked, passing);
            continue;
          }
          if (car.turn) {
            const turn = car.turn;
            if (turn.reversing) {
              const from = Math.ceil(turn.progress * (turn.samples.length - 1));
              const remaining = [car.obstacle, ...turn.samples.slice(from)];
              const playerBlocks = car.passenger !== player && player.y <= 5 && remaining.some((box) => nearPlayer(box, player, 0.8));
              if (!playerBlocks && !remaining.some((box) => parkedOrPlayerVehicleBlocks(car, box))) {
                turn.reversing = false;
                if (crossingInUse(car, turn.cross, turn, pedestrians)) turn.reversing = true;
                else { turn.playerBlockTime = 0; car.travelSpeed = 0; continue; }
              }
              if (crossingInUse(car, turn.cross, turn, pedestrians)) { car.travelSpeed = 0; continue; }
              car.travelSpeed = Math.min(1.5, car.travelSpeed + ACCELERATION * step);
              const distance = car.travelSpeed * step;
              const progress = Math.max(0, turn.progress - distance / turn.length);
              let point, heading, bounds, done = false;
              if (turn.progress > 0) {
                point = turn.curve.getPointAt(progress);
                const tangent = turn.curve.getTangentAt(progress);
                heading = Math.atan2(-tangent.x, -tangent.z);
                bounds = turnBounds(car, point, heading);
              } else {
                const target = turn.cross - car.direction * (stopLineDistance(car, turn.cross) + 0.25);
                const along = car.direction > 0 ? Math.max(target, car.along - distance) : Math.min(target, car.along + distance);
                point = car.axis === 'z' ? { x: car.fixed, z: along } : { x: along, z: car.fixed };
                heading = turn.heading;
                bounds = vehicleBounds(car, along);
                done = along === target;
              }
              if (isBlocked(car, bounds, point.x, point.z) || vehicles.some((other) => other !== car && other.controlled && overlap(bounds, other.obstacle, 1)) ||
                external.some((item) => item.kind === 'player-vehicle' && overlap(bounds, item, 1))) {
                car.travelSpeed = 0;
                continue;
              }
              turn.progress = progress;
              turn.heading = heading;
              if (car.axis === 'z') { car.fixed = point.x; car.along = point.z; }
              else { car.along = point.x; car.fixed = point.z; }
              Object.assign(car.obstacle, bounds);
              if (done) { reservations.delete(turn.key); car.turn = null; car.travelSpeed = 0; car.turnWait = 0; }
              continue;
            }
            if (crossingInUse(car, turn.cross, turn, pedestrians)) { car.travelSpeed = 0; continue; }
            car.travelSpeed = Math.min(TURN_SPEED, car.travelSpeed + ACCELERATION * step);
            const progress = Math.min(1, turn.progress + car.travelSpeed * step / turn.length);
            const point = turn.curve.getPointAt(progress), tangent = turn.curve.getTangentAt(progress);
            const heading = Math.atan2(-tangent.x, -tangent.z);
            const bounds = turnBounds(car, point, heading);
            if (isBlocked(car, bounds, point.x, point.z)) {
              if (car.northLoop && turn.x === NORTH_RETURN.exit && turn.z === NORTH_RETURN.junction &&
                (car.passenger !== player && player.y <= 5 && nearPlayer(bounds, player, 0.8) || parkedOrPlayerVehicleBlocks(car, bounds))) {
                turn.playerBlockTime = (turn.playerBlockTime || 0) + step;
                if (turn.playerBlockTime >= 8) turn.reversing = true;
              } else turn.playerBlockTime = 0;
              car.travelSpeed = 0;
              continue;
            }
            turn.playerBlockTime = 0;
            turn.progress = progress;
            turn.heading = heading;
            if (car.axis === 'z') { car.fixed = point.x; car.along = point.z; }
            else { car.along = point.x; car.fixed = point.z; }
            Object.assign(car.obstacle, bounds);
            if (progress === 1) {
              car.axis = car.axis === 'z' ? 'x' : 'z';
              car.road = car.axis === 'z' ? turn.x : turn.z;
              car.direction = turn.direction;
              car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
              car.along = car.axis === 'z' ? point.z : point.x;
              setRoadBounds(car, limit, coastX);
              Object.assign(car.obstacle, vehicleBounds(car, car.along));
              reservations.delete(turn.key);
              car.turn = null;
              if (car.northLoop && car.axis === 'z' && car.road === NORTH_RETURN.entrance && car.direction === 1) car.northLoop = false;
              if (car.coastLoop && car.axis === 'z' && car.road === NORTH_COAST_LOOP.west && car.direction === 1) {
                car.coastLoop = false;
              }
              car.turnCount += 1;
            }
            continue;
          }
          if (car.plan && crossingInUse(car, car.plan.cross, car.plan, pedestrians)) { car.travelSpeed = 0; continue; }
          if (!car.plan && !car.wrapPending) {
            const approaching = crossingsFor(car).find((cross) => {
              const distance = (cross - car.along) * car.direction;
              return distance >= 0 && distance < stopLineDistance(car, cross);
            });
            if (approaching !== undefined && crossingInUse(car, approaching, null, pedestrians)) { car.travelSpeed = 0; continue; }
          }
          const nearby = fixedAt(x, z);
          let nearest = Infinity;
          for (const item of nearby) nearest = Math.min(nearest, distanceAhead(car, item));
          for (const item of external) nearest = Math.min(nearest, distanceAhead(car, item));
          for (const item of pedestrians) nearest = Math.min(nearest, distanceAhead(car, item));
          for (const item of arterial.gridReservations(car)) nearest = Math.min(nearest, distanceAhead(car, item));
          for (const other of vehicles) if (other !== car) nearest = Math.min(nearest, distanceAhead(car, other.obstacle));
          const targetSpeed = Math.min(car.plan ? TURN_SPEED : car.speed, Math.sqrt(2 * BRAKING * Math.max(0, nearest - 1)));
          car.travelSpeed = Math.min(targetSpeed, car.travelSpeed + ACCELERATION * step);
          let next = car.along + car.direction * car.travelSpeed * step;
          const northStart = NORTH_RETURN.edge + 8.1;
          const northEligible = limit === 1079 && car.axis === 'z' && car.road === NORTH_RETURN.entrance &&
            car.direction === -1 && car.role !== 'bus' && !car.plan && !car.wrapPending && car.along >= northStart - 0.001;
          const protectedEnd = northEligible && [player, camera.position].some((point) =>
            nearPlayer(car.obstacle, point, WRAP_SAFETY_DISTANCE) || nearPlayer(vehicleBounds(car, car.end), point, WRAP_SAFETY_DISTANCE));
          if (!protectedEnd) car.northCandidate = null;
          if (protectedEnd && next < northStart) {
            if (car.along > northStart + 0.001) next = northStart;
            else {
              const plan = car.northCandidate || (car.northCandidate = planNorthReturn(car));
              if (!reservations.has(plan.key) && !turnBlocked(car, plan, plan.x, plan.z)) {
                reservations.set(plan.key, car); car.turn = plan; car.northLoop = true; car.northCandidate = null;
              }
              car.travelSpeed = 0;
              continue;
            }
          }
          let wrapping = car.wrapPending;
          if (boundedLocalRoad(car) && (next > car.end || next < car.begin)) { car.travelSpeed = 0; continue; }
          if (wrapping) next = car.direction > 0 ? car.begin : car.end;
          if (next > car.end) { next = car.begin; wrapping = true; }
          else if (next < car.begin) { next = car.end; wrapping = true; }
          if (wrapping) car.wrapPending = true;
          if (!wrapping && passing.some((pass) => pass.car.axis === car.axis && pass.car.road === car.road && ((car.direction > 0 && car.along <= pass.low && next > pass.low) || (car.direction < 0 && car.along >= pass.high && next < pass.high)))) { car.travelSpeed = 0; continue; }
          if (!wrapping && !car.plan && parked.length) {
            let pass = car.passCandidate;
            if (!pass || pass.approach !== car.along || !parked.some((other) => other.obstacle === pass.target.obstacle)) pass = passingPlan(car, parked, fixedAt);
            if (pass) {
              const occupied = passing.some((other) => other.car.axis === car.axis && other.car.road === car.road && other.low < pass.high && other.high > pass.low) || vehicles.some((other) => {
                if (other === car || other === pass.target) return false;
                const box = other.obstacle, alongMin = car.axis === 'z' ? box.minZ : box.minX, alongMax = car.axis === 'z' ? box.maxZ : box.maxX;
                const lateralMin = car.axis === 'z' ? box.minX : box.minZ, lateralMax = car.axis === 'z' ? box.maxX : box.maxZ;
                if (alongMax <= pass.low || alongMin >= pass.high || lateralMax <= car.road - 7 || lateralMin >= car.road + 7) return false;
                const offset = ((alongMin + alongMax) / 2 - car.along) * car.direction;
                return other.parked || other.axis !== car.axis || other.road !== car.road || other.direction !== car.direction || offset > 0 || pass.reverse > 0 && offset > -pass.reverse - 8;
              });
              if (occupied) { car.passCandidate = pass; car.travelSpeed = 0; continue; }
              car.passCandidate = null;
              car.travelSpeed = 0;
              car.bypass = pass;
              passing.push(pass);
              continue;
            }
            car.passCandidate = null;
          }
          const cross = wrapping ? undefined : crossingAt(car, next);
          let proposed = null;
          if (cross !== undefined) {
            const cx = car.axis === 'z' ? car.road : cross, cz = car.axis === 'z' ? cross : car.road;
            const key = `${cx},${cz}`;
            const boundaryTurn = car.northLoop && car.axis === 'x' && car.road === NORTH_RETURN.edge && cross === NORTH_RETURN.exit;
            const returnTurn = car.northLoop && car.axis === 'x' && car.road === NORTH_RETURN.junction && cross === NORTH_RETURN.entrance;
            const coastEnter = car.coastLoop && cx === NORTH_COAST_LOOP.east && cz === NORTH_COAST_LOOP.north;
            const coastWest = car.coastLoop && cx === NORTH_COAST_LOOP.east && cz === NORTH_COAST_LOOP.south;
            const coastExit = car.coastLoop && cx === NORTH_COAST_LOOP.west && cz === NORTH_COAST_LOOP.south;
            const coastTurn = coastEnter || coastWest || coastExit;
            const northTurn = boundaryTurn || returnTurn || car.northLoop && car.axis === 'z' && car.road === NORTH_RETURN.exit && cross === NORTH_RETURN.junction;
            const requiredTurn = northTurn || coastTurn;
            if (!boundaryTurn && !greenFor(car, cross, time) || reservations.has(key)) { car.travelSpeed = 0; continue; }
            const detour = parkedAhead(car, cross, parked);
            const route = localRouting(car, cross);
            let choice = car.role === 'bus' ? 0 : detour ? (car.id % 2 ? -1 : 1) : car.skipTurn === key ? 0 : turnChoice(car, cross);
            if (northTurn) choice = 1;
            if (coastTurn) choice = coastWest ? -1 : 1;
            if (choice && !route.turns.includes(choice)) choice = 0;
            if (!choice && (!route.straight || detour) && car.role !== 'bus') choice = route.turns[(car.id + car.turnCount) % route.turns.length];
            if (choice) {
              let plan = car.candidate?.key === key && (!requiredTurn || car.candidate.direction === choice) ? car.candidate : planTurn(car, cross, choice);
              let blocked = turnBlocked(car, plan, cx, cz);
              if (blocked && !requiredTurn && (detour || !route.straight) && route.turns.includes(-plan.direction)) {
                if (!plan.alternative) plan.alternative = planTurn(car, cross, -plan.direction);
                if (!turnBlocked(car, plan.alternative, cx, cz)) { plan = plan.alternative; blocked = false; }
              }
              car.candidate = plan;
              if (blocked) {
                car.turnWait = (car.turnWait || 0) + step;
                if (!requiredTurn && (plan.blocked || car.turnWait >= 8)) {
                  if ((detour || !route.straight) && route.turns.includes(-plan.direction)) car.candidate = plan.alternative || planTurn(car, cross, -plan.direction);
                  else if (route.straight && !detour) { car.skipTurn = key; car.candidate = null; }
                  else car.candidate = null;
                  car.turnWait = 0;
                }
                car.travelSpeed = 0;
                continue;
              }
              proposed = plan;
            } else if (crossingInUse(car, cross, null, pedestrians)) { car.travelSpeed = 0; continue; }
          }
          if (car.plan && (car.plan.cross - next) * car.direction <= TURN_REACH) next = car.plan.cross - car.direction * TURN_REACH;
          const bounds = vehicleBounds(car, next);
          const nextX = car.axis === 'z' ? car.fixed : next;
          const nextZ = car.axis === 'z' ? next : car.fixed;
          const blockedByPlayer = wrapping ? nearPlayer(car.obstacle, player, WRAP_SAFETY_DISTANCE) || nearPlayer(bounds, player, WRAP_SAFETY_DISTANCE) || nearPlayer(car.obstacle, camera.position, WRAP_SAFETY_DISTANCE) || nearPlayer(bounds, camera.position, WRAP_SAFETY_DISTANCE) : car.passenger !== player && player.y <= 5 && nearPlayer(bounds, player, 0.8);
          const blockedByTraffic = vehicles.some((other) => {
            if (other === car || !overlap(bounds, other.obstacle, 1)) return false;
            if (!wrapping && other.controlled && distanceAhead(car, other.obstacle) === Infinity && !overlap(bounds, other.obstacle)) return false;
            const ahead = car.axis === 'x' && other.axis === 'arterial' && car.direction === other.direction &&
              (car.along - (other.obstacle.minX + other.obstacle.maxX) / 2) * car.direction > 0;
            return !ahead || overlap(bounds, other.obstacle);
          });
          const fixed = wrapping ? fixedAt(nextX, nextZ) : nearby;
          const fixedClearance = boundedLocalRoad(car) && roadWidth(car.road) === 10 ? 0.4 : 1;
          const blockedByExternal = external.some((item) => overlap(bounds, item, 1) &&
            (wrapping || item.kind !== 'player-vehicle' || distanceAhead(car, item) !== Infinity || overlap(bounds, item)));
          if (blockedByPlayer || blockedByTraffic || arterial.blocksGrid(car, bounds) || blockedByExternal || pedestrians.some((item) => overlap(bounds, item, 1)) || fixed.some((item) => overlap(bounds, item, fixedClearance))) {
            if (wrapping) car.wrapOpacity = Math.min(1, car.wrapOpacity + step / WRAP_FADE_SECONDS);
            car.travelSpeed = 0;
            continue;
          }
          if (wrapping) {
            if (fadeAt(car.obstacle) > 0 && car.wrapOpacity > 0) {
              car.wrapOpacity = Math.max(0, car.wrapOpacity - step / WRAP_FADE_SECONDS);
              if (car.wrapOpacity === 0) car.wrapHiddenFrame = frame + 1;
              car.travelSpeed = 0;
              continue;
            }
            if (car.wrapHiddenFrame > frame) { car.travelSpeed = 0; continue; }
            if (fadeAt(bounds) > 0) car.wrapOpacity = 0;
            car.wrapPending = false;
            car.wrapHiddenFrame = 0;
          }
          car.along = next;
          Object.assign(car.obstacle, bounds);
          if (cross !== undefined) {
            car.skipTurn = null;
            car.turnWait = 0;
            car.candidate = null;
            if (proposed) { car.plan = proposed; reservations.set(proposed.key, car); }
          }
          if (car.plan && (car.plan.cross - car.along) * car.direction <= TURN_REACH) { car.turn = car.plan; car.plan = null; }
        }
      }
      updateWheelMotion(vehicles, delta);
      for (const car of vehicles) {
        car.braking = !car.parked && (car.travelSpeed < 0.15 || car.travelSpeed < (car.previousLightSpeed ?? car.travelSpeed) - 0.01);
        car.previousLightSpeed = car.travelSpeed;
        const movement = car.obstacle.trafficMovement || (car.obstacle.trafficMovement = {});
        const northReturn = !car.parked && (car.northLoop || car.northCandidate || limit === 1079 && car.axis === 'z' && car.road === NORTH_RETURN.entrance && car.direction === -1 && car.role !== 'bus' && car.along < NORTH_RETURN.edge + 30 &&
          (nearPlayer(car.obstacle, player, WRAP_SAFETY_DISTANCE) || nearPlayer(car.obstacle, camera.position, WRAP_SAFETY_DISTANCE)));
        Object.assign(movement, { axis: car.axis, road: car.road, direction: car.direction, parked: car.parked, controlled: car.controlled, turn: car.turn || car.plan, candidate: car.candidate, northReturn: Boolean(northReturn) });
      }
      drawFleet(fadeAt, night, time);
    },
  };
}
