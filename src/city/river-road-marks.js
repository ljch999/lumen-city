import { bridgeAt, COAST_X, isRiver, riverCenter, RIVER_HALF_WIDTH, WORLD_LIMIT } from './districts.js';

// The river's derivative never exceeds this value, so marks far from either
// bank can be left whole without sampling every road in the city.
const MAX_RIVER_SLOPE = 27 / 260 + 10 / 95;

export function clipRiverRoadMarks(items) {
  const result = [];
  for (const item of items) {
    const [x, y, z, width, height, depth] = item;
    const radius = RIVER_HALF_WIDTH + depth / 2 + MAX_RIVER_SLOPE * width / 2;
    if (x + width / 2 < -WORLD_LIMIT || x - width / 2 >= COAST_X || Math.abs(z - riverCenter(x)) > radius) {
      result.push(item);
      continue;
    }
    const alongX = width >= depth;
    const start = (alongX ? x : z) - (alongX ? width : depth) / 2;
    const length = alongX ? width : depth;
    const steps = Math.ceil(length / 0.5);
    const step = length / steps;
    let run = -1;
    const flush = (end) => {
      if (run < 0) return;
      const center = start + (run + end) * step / 2;
      const span = (end - run) * step;
      result.push(alongX ? [center, y, z, span, height, depth] : [x, y, center, width, height, span]);
      run = -1;
    };
    for (let i = 0; i < steps; i += 1) {
      const center = start + (i + 0.5) * step;
      const cx = alongX ? center : x, cz = alongX ? z : center;
      const halfX = (alongX ? step : width) / 2, halfZ = (alongX ? depth : step) / 2;
      const hidden = [cx - halfX, cx, cx + halfX].some((px) =>
        [cz - halfZ, cz, cz + halfZ].some((pz) => isRiver(px, pz) && !bridgeAt(px)));
      if (hidden) flush(i);
      else if (run < 0) run = i;
    }
    flush(steps);
  }
  return result;
}
