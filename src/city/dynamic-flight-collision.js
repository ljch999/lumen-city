import { interval, horizontalInterval, rectangleInterval } from './flight-shapes.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from './flight-train-collision.js';

function intersects(start, delta, box, radius, rounded) {
  const vertical = interval(start.y, delta.y, box.minY - PLAYER_HEAD_ABOVE_EYE, box.maxY + PLAYER_EYE_HEIGHT);
  const horizontal = rounded ? horizontalInterval(start, delta, box, radius)
    : rectangleInterval(start.x, start.z, delta.x, delta.z, box.minX - radius, box.maxX + radius, box.minZ - radius, box.maxZ + radius);
  return vertical && horizontal && Math.max(0, vertical[0], horizontal[0]) < Math.min(1, vertical[1], horizontal[1]);
}

export function flightPathMeetsMovingBox(path, before, after, radius, rounded = true, windowStart = 0, windowEnd = 1) {
  if (!path) return false;
  const motion = { x: after.minX - before.minX, y: after.minY - before.minY, z: after.minZ - before.minZ };
  for (const segment of path) {
    const startTime = Math.max(segment.t0, windowStart), endTime = Math.min(segment.t1, windowEnd);
    if (startTime >= endTime) continue;
    if (segment.uncertain) {
      const box = { minX: Math.min(before.minX, after.minX), maxX: Math.max(before.maxX, after.maxX),
        minY: Math.min(before.minY, after.minY), maxY: Math.max(before.maxY, after.maxY),
        minZ: Math.min(before.minZ, after.minZ), maxZ: Math.max(before.maxZ, after.maxZ) };
      const delta = { x: segment.to.x - segment.from.x, y: segment.to.y - segment.from.y, z: segment.to.z - segment.from.z };
      if (intersects(segment.from, delta, box, radius, rounded)) return true;
      continue;
    }
    const f0 = (startTime - segment.t0) / (segment.t1 - segment.t0);
    const f1 = (endTime - segment.t0) / (segment.t1 - segment.t0);
    const g0 = (startTime - windowStart) / (windowEnd - windowStart);
    const g1 = (endTime - windowStart) / (windowEnd - windowStart);
    const start = {}, delta = {};
    for (const axis of ['x', 'y', 'z']) {
      const travel = segment.to[axis] - segment.from[axis];
      start[axis] = segment.from[axis] + travel * f0 - motion[axis] * g0;
      delta[axis] = travel * (f1 - f0) - motion[axis] * (g1 - g0);
    }
    if (intersects(start, delta, before, radius, rounded)) return true;
  }
  return false;
}

export function flightPathMeetsMotion(path, before, after, radius, rounded, windowStart, windowEnd, movementFraction) {
  const arrival = windowStart + (windowEnd - windowStart) * Math.min(1, movementFraction);
  return arrival > windowStart && flightPathMeetsMovingBox(path, before, after, radius, rounded, windowStart, arrival) ||
    arrival < windowEnd && flightPathMeetsMovingBox(path, after, after, radius, rounded, arrival, windowEnd);
}
