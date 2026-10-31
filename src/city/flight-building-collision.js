import { PLAYER_RADIUS } from './navigation.js';
import { moveFlyingPastTrain, PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE, TRAIN_FLIGHT_RADIUS } from './flight-train-collision.js';
import { interval, horizontalInterval } from './flight-shapes.js';

const CLEARANCE = 0.001;

function nearestNormal(position, box, minY, maxY) {
  const nearestX = Math.max(box.minX, Math.min(position.x, box.maxX));
  const nearestZ = Math.max(box.minZ, Math.min(position.z, box.maxZ));
  const x = position.x - nearestX, z = position.z - nearestZ, distance = Math.hypot(x, z);
  const choices = [{ distance: position.y - minY, normal: { x: 0, y: -1, z: 0 } },
    { distance: maxY - position.y, normal: { x: 0, y: 1, z: 0 } }];
  if (distance) choices.push({ distance: PLAYER_RADIUS - distance, normal: { x: x / distance, y: 0, z: z / distance } });
  else choices.push(
    { distance: position.x - box.minX + PLAYER_RADIUS, normal: { x: -1, y: 0, z: 0 } },
    { distance: box.maxX - position.x + PLAYER_RADIUS, normal: { x: 1, y: 0, z: 0 } },
    { distance: position.z - box.minZ + PLAYER_RADIUS, normal: { x: 0, y: 0, z: -1 } },
    { distance: box.maxZ - position.z + PLAYER_RADIUS, normal: { x: 0, y: 0, z: 1 } });
  choices.sort((a, b) => a.distance - b.distance);
  return choices[0].normal;
}

function hit(position, delta, box) {
  const minY = (box.minY ?? 0) - PLAYER_HEAD_ABOVE_EYE;
  const maxY = (box.flightMaxY ?? box.maxY ?? box.cameraMaxY) + PLAYER_EYE_HEIGHT;
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return null;
  const vertical = interval(position.y, delta.y, minY, maxY);
  const horizontal = horizontalInterval(position, delta, box, PLAYER_RADIUS);
  if (!vertical || !horizontal) return null;
  const entry = Math.max(vertical[0], horizontal[0]), exit = Math.min(vertical[1], horizontal[1]);
  if (entry >= exit || exit <= 0 || entry >= 1) return null;
  if (entry < 0) {
    const normal = nearestNormal(position, box, minY, maxY);
    return delta.x * normal.x + delta.y * normal.y + delta.z * normal.z < -1e-10 ? { entry: 0, normal } : null;
  }
  if (vertical[0] > horizontal[0]) return { entry, normal: { x: 0, y: delta.y > 0 ? -1 : 1, z: 0 } };
  const x = position.x + delta.x * entry, z = position.z + delta.z * entry;
  const nx = x - Math.max(box.minX, Math.min(x, box.maxX)), nz = z - Math.max(box.minZ, Math.min(z, box.maxZ));
  const length = Math.hypot(nx, nz);
  return { entry, normal: { x: nx / length, y: 0, z: nz / length } };
}

export function createFlightBuildingSweep(city, train) {
  function resolveTrainAdjustment(position, start, trainResult) {
    position.set(start.x, start.y, start.z);
    resolve(position, trainResult, false, true);
    if (Math.hypot(position.x - trainResult.x, position.y - trainResult.y, position.z - trainResult.z) < 1e-6) return;
    const clipped = { x: position.x, y: position.y, z: position.z };
    const bounds = {
      x: [train.minX - TRAIN_FLIGHT_RADIUS, train.maxX + TRAIN_FLIGHT_RADIUS],
      y: [train.minY - PLAYER_HEAD_ABOVE_EYE, train.maxY + PLAYER_EYE_HEIGHT],
      z: [train.minZ - TRAIN_FLIGHT_RADIUS, train.maxZ + TRAIN_FLIGHT_RADIUS],
    };
    if (!['x', 'y', 'z'].every((axis) => start[axis] > bounds[axis][0] && start[axis] < bounds[axis][1])) return;
    const faces = ['x', 'z'].flatMap((axis) => bounds[axis].map((value, side) => ({ axis, value: value + (side ? CLEARANCE : -CLEARANCE), distance: Math.abs(start[axis] - value) })));
    faces.sort((a, b) => a.distance - b.distance);
    for (const face of faces) {
      const exit = { ...start, [face.axis]: face.value };
      position.set(start.x, start.y, start.z);
      resolve(position, exit, false, true);
      if (Math.hypot(position.x - exit.x, position.y - exit.y, position.z - exit.z) < 1e-6) return;
    }
    position.set(clipped.x, clipped.y, clipped.z);
  }
  function resolve(position, target, includeTrain, stopAtFirst, path) {
    let delta = { x: target.x - position.x, y: target.y - position.y, z: target.z - position.z };
    let elapsed = 0, remaining = 1;
    const record = (from, to, t0, t1, uncertain = false) => {
      if (path && t1 > t0) path.push({ from, to: { x: to.x, y: to.y, z: to.z }, t0, t1, uncertain });
    };
    for (let iteration = 0; iteration < 4; iteration += 1) {
      const distance = Math.hypot(delta.x, delta.y, delta.z);
      if (distance < 1e-8) {
        const start = { x: position.x, y: position.y, z: position.z };
        if (iteration === 0 && includeTrain && train) {
          moveFlyingPastTrain(position, { ...target }, train);
          if (Math.hypot(position.x - start.x, position.y - start.y, position.z - start.z) > 1e-6) {
            const trainResult = { x: position.x, y: position.y, z: position.z };
            resolveTrainAdjustment(position, start, trainResult);
          }
        }
        record(start, position, elapsed, 1, Math.hypot(position.x - start.x, position.y - start.y, position.z - start.z) > 1e-6);
        elapsed = 1;
        break;
      }
      const found = new Set(), steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / 32));
      for (const box of city.movingFlightObstacles ? city.movingFlightObstacles() : []) found.add(box);
      for (let step = 0; step < steps; step += 1) {
        const t = (step + 0.5) / steps, x = position.x + t * delta.x, z = position.z + t * delta.z;
        const minY = Math.min(position.y, position.y + delta.y) - PLAYER_EYE_HEIGHT;
        const maxY = Math.max(position.y, position.y + delta.y) + PLAYER_HEAD_ABOVE_EYE;
        for (const box of city.nearbyObstacles ? city.nearbyObstacles(x, z) : city.obstacles) if (box.flightSweep) found.add(box);
        for (const box of city.nearbyFlightObstacles ? city.nearbyFlightObstacles(x, z) : []) found.add(box);
        for (const box of city.nearbyLayerObstacles ? city.nearbyLayerObstacles(x, z, minY, maxY) : []) {
          if (box.flightSweep) found.add(box);
        }
      }
      let collision = null;
      const lowEye = Math.min(position.y, position.y + delta.y), highEye = Math.max(position.y, position.y + delta.y);
      const minX = Math.min(position.x, position.x + delta.x) - PLAYER_RADIUS, maxX = Math.max(position.x, position.x + delta.x) + PLAYER_RADIUS;
      const minZ = Math.min(position.z, position.z + delta.z) - PLAYER_RADIUS, maxZ = Math.max(position.z, position.z + delta.z) + PLAYER_RADIUS;
      const transformed = {};
      for (const parent of found) {
        if (maxX <= parent.minX || minX >= parent.maxX || maxZ <= parent.minZ || minZ >= parent.maxZ) continue;
        const shapes = parent.flightShapes, transform = parent.flightTransform, count = shapes ? shapes.length : 1;
        for (let i = 0; i < count; i += 1) {
          let box = shapes ? shapes[i] : parent;
          if (transform) {
            transformed.minY = box.minY * transform.scaleY; transformed.maxY = box.maxY * transform.scaleY;
            if (highEye <= transformed.minY - PLAYER_HEAD_ABOVE_EYE || lowEye >= transformed.maxY + PLAYER_EYE_HEIGHT) continue;
            const x1 = transform.x + box.minX * transform.scaleX, x2 = transform.x + box.maxX * transform.scaleX;
            const z1 = transform.z + box.minZ * transform.scaleZ, z2 = transform.z + box.maxZ * transform.scaleZ;
            transformed.minX = Math.min(x1, x2); transformed.maxX = Math.max(x1, x2);
            transformed.minZ = Math.min(z1, z2); transformed.maxZ = Math.max(z1, z2);
            box = transformed;
          } else if (highEye <= (box.minY ?? 0) - PLAYER_HEAD_ABOVE_EYE || lowEye >= (box.flightMaxY ?? box.maxY ?? box.cameraMaxY) + PLAYER_EYE_HEIGHT) continue;
          if (maxX <= box.minX || minX >= box.maxX || maxZ <= box.minZ || minZ >= box.maxZ) continue;
          const candidate = hit(position, delta, box);
          if (candidate && (!collision || candidate.entry < collision.entry)) collision = candidate;
        }
      }
      const fraction = collision ? Math.max(0, collision.entry - CLEARANCE / distance) : 1;
      const next = { x: position.x + delta.x * fraction, y: position.y + delta.y * fraction, z: position.z + delta.z * fraction };
      const start = { x: position.x, y: position.y, z: position.z };
      if (includeTrain && train) {
        moveFlyingPastTrain(position, { ...next }, train);
        if (Math.hypot(position.x - next.x, position.y - next.y, position.z - next.z) > 1e-6) {
          const trainResult = { x: position.x, y: position.y, z: position.z };
          resolveTrainAdjustment(position, start, trainResult);
          record(start, position, elapsed, 1, true);
          elapsed = 1;
          break;
        }
      } else position.set(next.x, next.y, next.z);
      const arrival = elapsed + remaining * fraction;
      const contact = elapsed + remaining * (collision ? collision.entry : 1);
      record(start, position, elapsed, arrival);
      record({ x: position.x, y: position.y, z: position.z }, position, arrival, contact);
      elapsed = contact;
      remaining = 1 - elapsed;
      if (stopAtFirst || !collision) break;
      const rest = 1 - collision.entry, normal = collision.normal;
      const inward = delta.x * normal.x + delta.y * normal.y + delta.z * normal.z;
      delta = { x: (delta.x - normal.x * inward) * rest, y: (delta.y - normal.y * inward) * rest, z: (delta.z - normal.z * inward) * rest };
    }
    if (elapsed < 1) record({ x: position.x, y: position.y, z: position.z }, position, elapsed, 1);
  }
  return (position, target, path) => resolve(position, target, true, false, path);
}
