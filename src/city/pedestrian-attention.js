import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

function crossesWall(x, z, dx, dz, wall) {
  let enter = 0, exit = 1;
  for (const [start, change, min, max] of [[x, dx, wall.minX, wall.maxX], [z, dz, wall.minZ, wall.maxZ]]) {
    if (Math.abs(change) < 1e-6) {
      if (start < min || start > max) return false;
      continue;
    }
    const a = (min - start) / change, b = (max - start) / change;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return false;
  }
  return true;
}

export function updatePedestrianAttention(person, index, player, delta, obstaclesAt, horn) {
  person.glanceWait = Math.max(0, person.glanceWait - delta);
  person.glanceTime = Math.max(0, person.glanceTime - delta);
  const dx = player.x - person.x, dz = player.z - person.z;
  const distance = Math.hypot(dx, dz);
  const canLook = person.active && !person.transit && person.phoneBlend < 0.2 && index % 3 !== 2 &&
    distance > 0.8 && distance < 3.5 && Math.abs(player.y - PLAYER_EYE_HEIGHT - person.ground) < 2;
  let target = 0;
  const hornDistance = horn ? Math.hypot(horn.x - person.x, horn.z - person.z) : Infinity;
  const hearsHorn = horn && person.active && !person.transit && person.phoneBlend < 0.2 && hornDistance > 0.8 && hornDistance < 18 &&
    Math.abs(horn.y - PLAYER_EYE_HEIGHT - person.ground) < 3;
  if (hearsHorn) {
    const hx = horn.x - person.x, hz = horn.z - person.z;
    const eye = person.ground + 1.4 * person.height;
    const blocked = obstaclesAt((person.x + horn.x) / 2, (person.z + horn.z) / 2).some((box) => {
      if (box.kind !== 'building') return false;
      const top = box.cameraMaxY === undefined ? box.flightMaxY : box.cameraMaxY;
      return (top === undefined || top >= eye) && crossesWall(person.x, person.z, hx, hz, box);
    });
    if (!blocked) {
      const difference = Math.atan2(-hx, -hz) - person.yaw;
      const relative = Math.atan2(Math.sin(difference), Math.cos(difference));
      target = Math.max(-0.8, Math.min(0.8, relative));
    }
  } else if (canLook && (person.glanceTime > 0 || person.glanceWait === 0)) {
    const difference = Math.atan2(-dx, -dz) - person.yaw;
    const relative = Math.atan2(Math.sin(difference), Math.cos(difference));
    const eye = person.ground + 1.4 * person.height;
    const blocked = Math.abs(relative) <= 0.2 || Math.abs(relative) >= 1.25 || obstaclesAt((person.x + player.x) / 2, (person.z + player.z) / 2).some((box) => {
      if (box.kind !== 'building') return false;
      const top = box.cameraMaxY === undefined ? box.flightMaxY : box.cameraMaxY;
      return (top === undefined || top >= eye) && crossesWall(person.x, person.z, dx, dz, box);
    });
    if (!blocked) {
      if (person.glanceTime === 0) {
        person.glanceTime = 1.2 + (index % 3) * 0.2;
        person.glanceWait = 8 + (index % 5);
      }
      target = Math.max(-0.6, Math.min(0.6, relative));
    }
  }
  person.glanceYaw += (target - person.glanceYaw) * (1 - Math.exp(-5 * delta));
}
