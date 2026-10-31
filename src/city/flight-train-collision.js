export const PLAYER_EYE_HEIGHT = 1.7;
export const PLAYER_WALK_HEAD_ABOVE_EYE = 0.13;
export const PLAYER_HEAD_ABOVE_EYE = 0.2;
export const TRAIN_FLIGHT_RADIUS = 0.5;
const CLEARANCE = 0.001;

export function moveFlyingPastTrain(position, target, train) {
  if (!train) {
    position.set(target.x, target.y, target.z);
    return;
  }
  const bounds = {
    x: [train.minX - TRAIN_FLIGHT_RADIUS, train.maxX + TRAIN_FLIGHT_RADIUS],
    y: [train.minY - PLAYER_HEAD_ABOVE_EYE, train.maxY + PLAYER_EYE_HEIGHT],
    z: [train.minZ - TRAIN_FLIGHT_RADIUS, train.maxZ + TRAIN_FLIGHT_RADIUS],
  };
  // A walkable position at a rounded corner can be inside this conservative box.
  if (['x', 'y', 'z'].every((axis) => position[axis] > bounds[axis][0] && position[axis] < bounds[axis][1])) {
    const faces = ['x', 'z'].flatMap((axis) => bounds[axis].map((value, side) => ({ axis, value: value + (side ? CLEARANCE : -CLEARANCE), distance: Math.abs(position[axis] - value) })));
    faces.sort((a, b) => a.distance - b.distance);
    const { axis, value } = faces[0];
    target[axis] += value - position[axis];
    position[axis] = value;
  }
  let entry = 0, exit = 1;
  for (const axis of ['x', 'y', 'z']) {
    const start = position[axis], delta = target[axis] - start;
    const [minimum, maximum] = bounds[axis];
    if (delta === 0) {
      if (start <= minimum || start >= maximum) {
        position.set(target.x, target.y, target.z);
        return;
      }
      continue;
    }
    const first = (minimum - start) / delta, last = (maximum - start) / delta;
    entry = Math.max(entry, Math.min(first, last));
    exit = Math.min(exit, Math.max(first, last));
    if (entry >= exit) {
      position.set(target.x, target.y, target.z);
      return;
    }
  }
  if (exit <= 0 || entry >= 1) {
    position.set(target.x, target.y, target.z);
    return;
  }
  const distance = Math.hypot(target.x - position.x, target.y - position.y, target.z - position.z);
  const fraction = Math.max(0, entry - CLEARANCE / distance);
  position.set(
    position.x + (target.x - position.x) * fraction,
    position.y + (target.y - position.y) * fraction,
    position.z + (target.z - position.z) * fraction,
  );
}
