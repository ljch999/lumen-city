export function createSpatialIndex(obstacles, cellSize = 45) {
  const cells = new Map();
  const key = (x, z) => `${x},${z}`;
  for (const obstacle of obstacles) {
    for (let x = Math.floor(obstacle.minX / cellSize); x <= Math.floor(obstacle.maxX / cellSize); x += 1) {
      for (let z = Math.floor(obstacle.minZ / cellSize); z <= Math.floor(obstacle.maxZ / cellSize); z += 1) {
        const cell = key(x, z);
        if (!cells.has(cell)) cells.set(cell, []);
        cells.get(cell).push(obstacle);
      }
    }
  }
  // Cell membership is fixed; copies keep caller mutations out of the cache.
  const queries = new Map();
  return (x, z, radius = 24) => {
    const minX = Math.floor((x - radius) / cellSize), maxX = Math.floor((x + radius) / cellSize);
    const minZ = Math.floor((z - radius) / cellSize), maxZ = Math.floor((z + radius) / cellSize);
    const query = `${minX},${maxX},${minZ},${maxZ}`;
    const previous = queries.get(query);
    if (previous) return previous.slice();
    const found = new Set();
    for (let gx = minX; gx <= maxX; gx += 1) {
      for (let gz = minZ; gz <= maxZ; gz += 1) {
        const entries = cells.get(key(gx, gz));
        if (entries) for (const obstacle of entries) found.add(obstacle);
      }
    }
    const result = [...found];
    if (queries.size === 512) queries.delete(queries.keys().next().value);
    queries.set(query, result);
    return result.slice();
  };
}

export function createLayerSpatialIndex(obstacles, cellSize = 45, heightCellSize = 4) {
  const all = createSpatialIndex(obstacles, cellSize), cells = new Map(), tall = new Map();
  const key = (x, z, y) => `${x},${z},${y}`;
  for (const box of obstacles) {
    const minY = Math.min(box.minY, box.cameraMinY), maxY = Math.max(box.maxY, box.cameraMaxY, box.flightMaxY);
    const firstY = Math.floor(minY / heightCellSize), lastY = Math.floor(maxY / heightCellSize);
    const broad = !Number.isFinite(firstY) || !Number.isFinite(lastY) || lastY - firstY > 16;
    for (let x = Math.floor(box.minX / cellSize); x <= Math.floor(box.maxX / cellSize); x += 1) {
      for (let z = Math.floor(box.minZ / cellSize); z <= Math.floor(box.maxZ / cellSize); z += 1) {
        for (let y = broad ? 0 : firstY; y <= (broad ? 0 : lastY); y += 1) {
          const map = broad ? tall : cells, cell = key(x, z, y);
          if (!map.has(cell)) map.set(cell, []);
          map.get(cell).push(box);
        }
      }
    }
  }
  const queries = new Map();
  return (x, z, minY, maxY) => {
    if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY - minY > heightCellSize * 16) return all(x, z);
    const x0 = Math.floor((x - 24) / cellSize), x1 = Math.floor((x + 24) / cellSize);
    const z0 = Math.floor((z - 24) / cellSize), z1 = Math.floor((z + 24) / cellSize);
    const y0 = Math.floor(minY / heightCellSize), y1 = Math.floor(maxY / heightCellSize);
    const query = `${x0},${x1},${z0},${z1},${y0},${y1}`;
    const previous = queries.get(query);
    if (previous) return previous.slice();
    const found = new Set();
    for (let gx = x0; gx <= x1; gx += 1) for (let gz = z0; gz <= z1; gz += 1) {
      for (const box of tall.get(key(gx, gz, 0)) ?? []) found.add(box);
      for (let gy = y0; gy <= y1; gy += 1) for (const box of cells.get(key(gx, gz, gy)) ?? []) found.add(box);
    }
    const result = [...found];
    if (queries.size === 512) queries.delete(queries.keys().next().value);
    queries.set(query, result);
    return result.slice();
  };
}
