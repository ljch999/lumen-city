export const PLAYER_RADIUS = 0.34;

export function isWalkable(x, z, obstacles, limit) {
  if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
  return !obstacles.some((box) => {
    const nearestX = Math.max(box.minX, Math.min(x, box.maxX));
    const nearestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    return (x - nearestX) ** 2 + (z - nearestZ) ** 2 < PLAYER_RADIUS ** 2;
  });
}

export function movePlayer(position, dx, dz, obstacles, limit, canStand = () => true, canOccupy = (x, z) => isWalkable(x, z, obstacles, limit)) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
  for (let i = 0; i < steps; i += 1) {
    const x = Math.max(-limit, Math.min(limit, position.x + dx / steps));
    const z = Math.max(-limit, Math.min(limit, position.z + dz / steps));
    if (canStand(x, position.z) && canOccupy(x, position.z)) position.x = x;
    if (canStand(position.x, z) && canOccupy(position.x, z)) position.z = z;
  }
}

export function findWalkablePosition(x, z, obstaclesAt, limit, canStand) {
  x = Math.max(-limit, Math.min(limit, x));
  z = Math.max(-limit, Math.min(limit, z));
  const nearby = obstaclesAt(x, z);
  if (canStand(x, z) && isWalkable(x, z, nearby, limit)) return { x, z };
  const candidates = [];
  for (const box of nearby) {
    if (x < box.minX - PLAYER_RADIUS || x > box.maxX + PLAYER_RADIUS || z < box.minZ - PLAYER_RADIUS || z > box.maxZ + PLAYER_RADIUS) continue;
    const margin = PLAYER_RADIUS + 0.05;
    candidates.push({ x: box.minX - margin, z }, { x: box.maxX + margin, z }, { x, z: box.minZ - margin }, { x, z: box.maxZ + margin });
  }
  candidates.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - (b.x - x) ** 2 - (b.z - z) ** 2);
  for (const candidate of candidates) {
    if (canStand(candidate.x, candidate.z) && isWalkable(candidate.x, candidate.z, obstaclesAt(candidate.x, candidate.z), limit)) return candidate;
  }
  for (let radius = 1; radius <= 64; radius += 1) {
    const count = Math.max(8, Math.ceil(radius * Math.PI * 2));
    for (let i = 0; i < count; i += 1) {
      const angle = i * Math.PI * 2 / count;
      const nx = x + Math.cos(angle) * radius;
      const nz = z + Math.sin(angle) * radius;
      if (canStand(nx, nz) && isWalkable(nx, nz, obstaclesAt(nx, nz), limit)) return { x: nx, z: nz };
    }
  }
  return null;
}
