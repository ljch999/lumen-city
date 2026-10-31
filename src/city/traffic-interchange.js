import * as THREE from 'three';
import { arterialZ } from './districts.js';
import { arterialPose } from './arterial-traffic.js';

const GRID_REACH = 25;

export function createInterchange({ arterial, fixedAt, limit, coastX, turnBounds, vehicleBounds, overlap, acceleration, turnSpeed, vertical, horizontal, reservations, signalGreen }) {
  const arterialReach = (road) => Math.min(40, road + limit - 20, Math.min(limit, coastX) - 20 - road);
  const roads = vertical.filter((road) => arterialReach(road) >= 20);
  function plan(car, road) {
    const entering = car.axis === 'z', direction = car.direction, center = arterialZ(road), reach = arterialReach(road);
    const along = road + direction * (entering ? reach : -reach);
    const pose = arterialPose(entering ? along : car.along, direction, car.size);
    const arterialPoint = new THREE.Vector3(pose.x, 0, pose.z);
    const grid = new THREE.Vector3(road + (direction < 0 ? 3.4 : -3.4), 0,
      entering ? car.along : center + direction * GRID_REACH);
    const slope = 0.25 + Math.cos((entering ? along : car.along) / 240) / 6;
    const arterialTangent = new THREE.Vector3(direction, 0, direction * slope).normalize();
    const gridTangent = new THREE.Vector3(0, 0, direction);
    const start = entering ? grid : arterialPoint, end = entering ? arterialPoint : grid;
    const incoming = entering ? gridTangent : arterialTangent, outgoing = entering ? arterialTangent : gridTangent;
    const curve = new THREE.CubicBezierCurve3(start, start.clone().addScaledVector(incoming, 20), end.clone().addScaledVector(outgoing, -30), end);
    curve.arcLengthDivisions = 64;
    const length = curve.getLength(), steps = Math.ceil(length / 0.5);
    const samples = [];
    for (let i = 0; i <= steps; i += 1) {
      const point = curve.getPointAt(i / steps), tangent = curve.getTangentAt(i / steps);
      samples.push(turnBounds(car, point, Math.atan2(-tangent.x, -tangent.z)));
    }
    const bounds = { minX: Math.min(...samples.map((box) => box.minX)), maxX: Math.max(...samples.map((box) => box.maxX)),
      minZ: Math.min(...samples.map((box) => box.minZ)), maxZ: Math.max(...samples.map((box) => box.maxZ)) };
    const crossings = horizontal.map((cross) => ({ key: `${road},${cross}`, cross,
      box: { minX: road - 13, maxX: road + 13, minZ: cross - 13, maxZ: cross + 13 } }))
      .filter((cross) => samples.some((box) => overlap(box, cross.box)));
    return { entering, road, curve, samples, bounds, crossings, length, progress: 0, wait: 0, reversing: false,
      heading: Math.atan2(-incoming.x, -incoming.z), startAlong: car.along, startFixed: car.fixed, endAlong: along };
  }

  function start(car, step, occupied) {
    if (car.role === 'bus' || car.id % 4 !== 3 || car.plan || car.turn || car.bypass || car.wrapPending || car.retreating) return;
    if (car.interchangeSkip) {
      if ((car.along - car.interchangeSkip.along) * car.direction <= 12) return;
      car.interchangeSkip = null;
    }
    const candidates = car.axis === 'arterial' ? roads : car.axis === 'z' && roads.includes(car.road) ? [car.road] : [];
    const road = candidates.find((cross) => {
      const trigger = car.axis === 'arterial' ? cross - car.direction * arterialReach(cross) : arterialZ(cross) - car.direction * GRID_REACH;
      const distance = (trigger - car.along) * car.direction;
      return distance >= -1 && distance <= Math.max(1, car.travelSpeed * step);
    });
    if (road === undefined) return;
    const turn = plan(car, road);
    if (turn.crossings.some((cross) => reservations.has(cross.key) || !signalGreen(road, cross.cross) || occupied(car, cross.box))) return;
    if (turn.samples.some((box) => occupied(car, box) || fixedAt((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2).some((item) => overlap(box, item, 0.5)))) return;
    if (!arterial.reserveInterchange(car, road, turn.bounds, (box) => !occupied(car, box))) return;
    for (const cross of turn.crossings) reservations.set(cross.key, car);
    car.interchange = turn;
    car.travelSpeed = 0;
  }

  function advance(car, step, isBlocked) {
    const turn = car.interchange;
    car.travelSpeed = Math.min(turn.reversing ? 2 : turnSpeed, car.travelSpeed + acceleration * step);
    const progress = Math.max(0, Math.min(1, turn.progress + (turn.reversing ? -1 : 1) * car.travelSpeed * step / turn.length));
    const point = turn.curve.getPointAt(progress), tangent = turn.curve.getTangentAt(progress);
    const heading = Math.atan2(-tangent.x, -tangent.z), bounds = turnBounds(car, point, heading);
    if (isBlocked(car, bounds, point.x, point.z)) {
      car.travelSpeed = 0;
      if (!turn.reversing && (turn.wait += step) >= 6) turn.reversing = true;
      return;
    }
    turn.wait = 0;
    turn.progress = progress;
    turn.heading = heading;
    if (turn.entering) { car.fixed = point.x; car.along = point.z; }
    Object.assign(car.obstacle, bounds);
    if (turn.reversing && progress === 0) {
      release(car);
      arterial.release(car);
      car.along = turn.startAlong;
      if (turn.entering) car.fixed = turn.startFixed;
      car.interchange = null;
      car.interchangeSkip = { along: turn.startAlong };
      car.travelSpeed = 0;
    } else if (!turn.reversing && progress === 1) {
      arterial.release(car);
      car.axis = turn.entering ? 'arterial' : 'z';
      car.road = turn.road;
      car.along = turn.entering ? turn.endAlong : point.z;
      car.begin = -limit + (turn.entering ? 14 : 7);
      car.end = turn.entering ? Math.min(limit, coastX) - 14 : limit - 7;
      if (!turn.entering) {
        car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
        car.speed = 5.5 + car.id % 5 * 0.65;
      }
      Object.assign(car.obstacle, turn.entering ? arterialPose(car.along, car.direction, car.size).bounds : vehicleBounds(car, car.along));
      car.interchange = null;
      car.interchangeCrossings = turn.crossings;
      releaseCleared(car);
      car.turnCount += 1;
    }
  }
  function release(car) {
    for (const cross of car.interchange?.crossings || car.interchangeCrossings || []) {
      if (reservations.get(cross.key) === car) reservations.delete(cross.key);
    }
    car.interchangeCrossings = null;
  }
  function releaseCleared(car) {
    if (!car.interchangeCrossings) return;
    car.interchangeCrossings = car.interchangeCrossings.filter((cross) => {
      if (overlap(car.obstacle, cross.box, 0.1)) return true;
      if (reservations.get(cross.key) === car) reservations.delete(cross.key);
      return false;
    });
    if (!car.interchangeCrossings.length) car.interchangeCrossings = null;
  }
  return { start, advance, release, releaseCleared };
}
