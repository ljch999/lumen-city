import { BLOCK_SIZE, NORTH_EDGE_ROAD_Z, arterialZ, insideArea, insideReserved, isRiver, bridgeAt } from './districts.js';
import { NORTH_COAST_LOOP } from './traffic-networks.js';
import { createSpatialIndex } from './spatial.js';
import { isWalkable, PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from './flight-train-collision.js';

import { COASTAL_RESIDENCE_AREAS, COASTAL_RESIDENCE_ROUTES } from './coastal-residence.js';
import { COASTAL_HOTEL_AREAS, COASTAL_HOTEL_ROUTES } from './coastal-park-hotel.js';
import { COASTAL_MARKET_AREAS, COASTAL_MARKET_ROUTES } from './coastal-market.js';

const CLEARANCE = 1.2;
const MAX_ROAD_DISTANCE = 250;
const WALK_CONNECTOR_DISTANCE = 45;

export function walkingNavigationAreas(map) {
  return [...COASTAL_MARKET_AREAS, ...COASTAL_HOTEL_AREAS, ...COASTAL_RESIDENCE_AREAS, map.reserve, map.cityGarden, map.market, map.waterfront, map.stadium, map.skyForumNavigationArea, map.prismNavigationArea, map.helioNavigationArea, map.atelierNavigationArea, map.aquaNavigationArea, map.nestNavigationArea, map.loopNavigationArea, map.westMaterialNavigationArea, map.harborNavigationArea, map.driftNavigationArea, ...map.coveNavigationAreas, ...map.signalNavigationAreas, ...map.weaveNavigationAreas, ...map.spokeNavigationAreas, ...map.viaNavigationAreas, ...map.veilNavigationAreas, ...map.atlasNavigationAreas, ...map.shellNavigationAreas, ...map.aeroNavigationAreas, ...map.rinseNavigationAreas, ...map.courtNavigationAreas, ...map.mosaicNavigationAreas, ...map.zenithNavigationAreas, ...map.verdeNavigationAreas, ...map.hoverNavigationAreas, ...map.grainNavigationAreas, ...map.voltNavigationAreas, ...map.lumeNavigationAreas, ...map.irisNavigationAreas, ...map.circuitNavigationAreas, ...map.formNavigationAreas, ...map.relayNavigationAreas, ...map.coreNavigationAreas, ...map.gridNavigationAreas, ...map.switchNavigationAreas, ...map.accessNavigationAreas, ...map.pluviaNavigationAreas, ...map.pharmacyNavigationAreas, ...map.marketHallNavigationAreas, ...map.workspaceNavigationAreas, ...map.northlineNavigationAreas, ...map.harborPierNavigationAreas, map.bayNavigationArea];
}

function intersects(a, b, box, clearance = CLEARANCE) {
  let first = 0, last = 1;
  for (const axis of ['x', 'z']) {
    const delta = b[axis] - a[axis];
    const min = box[`min${axis.toUpperCase()}`] - clearance;
    const max = box[`max${axis.toUpperCase()}`] + clearance;
    if (delta === 0) {
      if (a[axis] < min || a[axis] > max) return false;
      continue;
    }
    const near = (min - a[axis]) / delta, far = (max - a[axis]) / delta;
    first = Math.max(first, Math.min(near, far));
    last = Math.min(last, Math.max(near, far));
    if (first > last) return false;
  }
  return true;
}

function projection(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz)));
  const result = { x: a.x + dx * t, z: a.z + dz * t };
  if (a.height !== undefined || b.height !== undefined) result.height = (a.height ?? 0) + ((b.height ?? 0) - (a.height ?? 0)) * t;
  return { point: result, distance: Math.hypot(point.x - result.x, point.z - result.z), t };
}

export function nearestRoutePoint(point, path) {
  const distance = (candidate) => {
    const horizontal = Math.hypot(point.x - candidate.x, point.z - candidate.z);
    return point.y !== undefined && candidate.height !== undefined ? Math.hypot(horizontal, point.y - PLAYER_EYE_HEIGHT - candidate.height) : horizontal;
  };
  let best = { point: path[0], distance: distance(path[0]), segment: 0 };
  for (let index = 1; index < path.length; index += 1) {
    const candidate = projection(point, path[index - 1], path[index]);
    candidate.distance = distance(candidate.point);
    if (candidate.distance < best.distance) best = { ...candidate, segment: index - 1 };
  }
  return best;
}

export function roadGuidance(position, path, navigation = null) {
  const road = nearestRoutePoint(position, path);
  let distance = 0, target = null, turn = null;
  for (let i = road.segment; i < path.length - 1; i += 1) {
    const from = i === road.segment ? road.point : path[i], to = path[i + 1];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    if (!target && distance + length >= 24) {
      const t = (24 - distance) / length;
      target = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    }
    distance += length;
    if (!turn && i + 2 < path.length) {
      const a = path[i], b = path[i + 2];
      const ax = to.x - a.x, az = to.z - a.z, bx = b.x - to.x, bz = b.z - to.z;
      const angle = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
      if (Math.abs(angle) >= Math.PI / 5) {
        turn = { point: to, distance, direction: Math.abs(angle) >= Math.PI * 5 / 6 ? 'uturn' : angle > 0 ? 'right' : 'left' };
      }
    }
    if (target && turn) break;
  }
  if (!target) target = path.at(-1);
  if (turn && turn.distance > 7 && turn.distance < 24) target = turn.point;
  let joining = false, joiningEnd = false, rejoining = false, inWalkArea = false;
  if (navigation) {
    inWalkArea = navigation.mode === 'walk' && navigation.areas.some((area) => insideArea(area, position.x, position.z));
    joining = navigation.start.connected && navigation.start.distance > 0.35 && road.segment === 0 &&
      Math.hypot(position.x - navigation.start.point.x, position.z - navigation.start.point.z) > 0.75;
    joiningEnd = navigation.end.connected && navigation.end.distance > 0.35 && road.segment === path.length - 3 &&
      Math.hypot(position.x - navigation.end.point.x, position.z - navigation.end.point.z) > 0.75;
    rejoining = road.distance > (inWalkArea ? 1.5 : 14);
    if (joining && !rejoining) { target = navigation.start.point; turn = null; }
    else if (joiningEnd && !rejoining) { target = navigation.end.point; turn = null; }
    else if (rejoining) target = road.point;
    else if (inWalkArea && road.segment + 1 < path.length) {
      const next = path[road.segment + 1];
      const length = Math.hypot(next.x - road.point.x, next.z - road.point.z);
      if (length > 0.4) {
        const t = Math.min(1, 24 / length);
        target = { x: road.point.x + (next.x - road.point.x) * t, z: road.point.z + (next.z - road.point.z) * t };
      } else if (road.segment + 2 < path.length) {
        const after = path[road.segment + 2], step = Math.hypot(after.x - next.x, after.z - next.z);
        const t = Math.min(1, 1 / step);
        target = { x: next.x + (after.x - next.x) * t, z: next.z + (after.z - next.z) * t };
      } else target = next;
    }
  }
  return { road, target, turn, joining, joiningEnd, rejoining, inWalkArea };
}

export function relativeTurn(yaw, position, target) {
  const bearing = Math.atan2(position.x - target.x, position.z - target.z);
  const angle = Math.atan2(Math.sin(yaw - bearing), Math.cos(yaw - bearing));
  if (Math.abs(angle) < Math.PI / 6) return 'straight';
  if (Math.abs(angle) > Math.PI * 5 / 6) return 'uturn';
  return angle < 0 ? 'left' : 'right';
}

function heapPush(heap, item) {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].cost <= item.cost) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = item;
}

function heapPop(heap) {
  const result = heap[0], end = heap.pop();
  if (heap.length) {
    let i = 0;
    while (i * 2 + 1 < heap.length) {
      let child = i * 2 + 1;
      if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child += 1;
      if (heap[child].cost >= end.cost) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = end;
  }
  return result;
}

// Split grid roads where they meet the curved arterial. Dynamic traffic is not a road closure.
export function createRoadRouter(city) {
  const fixed = createSpatialIndex(city.obstacles.filter((item) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(item.kind)));
  const walkAreas = walkingNavigationAreas(city.map);
  const nodes = [], edges = [], lookup = new Map(), cuts = new Map(), arterial = [];
  const first = Math.ceil(-city.limit / BLOCK_SIZE) * BLOCK_SIZE;
  const lastX = Math.min(city.map.coastX - 1, city.limit);
  function nodeAt(x, z, height) {
    const key = `${x.toFixed(6)},${z.toFixed(6)}${height ? `,${height.toFixed(6)}` : ''}`;
    if (lookup.has(key)) return lookup.get(key);
    const index = nodes.length;
    lookup.set(key, index);
    nodes.push(height === undefined ? { x, z, links: [] } : { x, z, height, links: [] });
    return index;
  }
  for (let x = first; x <= lastX; x += BLOCK_SIZE) for (let z = first; z <= city.limit; z += BLOCK_SIZE) {
    nodeAt(x, z);
  }
  const gridCount = nodes.length;
  const gridNode = (x, z) => lookup.get(`${x.toFixed(6)},${z.toFixed(6)}`);
  function clear(a, b, walking = false, clearance = CLEARANCE) {
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if (insideReserved(middle.x, middle.z) && !(walking && walkAreas.some((area) => insideArea(area, middle.x, middle.z)))) return false;
    for (let i = 0; i <= 30; i += 1) {
      const x = a.x + (b.x - a.x) * i / 30, z = a.z + (b.z - a.z) * i / 30;
      if ((insideReserved(x, z) && !(walking && walkAreas.some((area) => insideArea(area, x, z)))) ||
          (isRiver(x, z) && !bridgeAt(x)) || city.groundHeight(x, z) === null) return false;
    }
    return !fixed(middle.x, middle.z, Math.max(BLOCK_SIZE / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2) + clearance).some((box) => intersects(a, b, box, clearance));
  }
  function clearSurface(a, b) {
    const start = a.height ?? city.groundHeight(a.x, a.z), end = b.height ?? city.groundHeight(b.x, b.z);
    if (start === null || end === null) return false;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z, end - start) / 0.2));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, feet = start + (end - start) * t;
      for (const [dx, dz] of [[0, 0], [-PLAYER_RADIUS, 0], [PLAYER_RADIUS, 0], [0, -PLAYER_RADIUS], [0, PLAYER_RADIUS]]) {
        const surface = city.walkSurface(x + dx, z + dz, feet);
        if (surface === null || Math.abs(surface - feet) > 0.24) return false;
      }
      const layer = city.nearbyLayerObstacles(x, z).filter((box) => feet < box.maxY - 0.02 && feet + PLAYER_EYE_HEIGHT + PLAYER_HEAD_ABOVE_EYE > box.minY + 0.02);
      if (!isWalkable(x, z, fixed(x, z, 2).concat(layer), city.limit)) return false;
    }
    return true;
  }
  function connect(i, j, walking = false, clearance = CLEARANCE, layered = false) {
    if (i === j || !(layered ? clearSurface(nodes[i], nodes[j]) : clear(nodes[i], nodes[j], walking, clearance))) return false;
    const length = Math.hypot(nodes[j].x - nodes[i].x, nodes[j].z - nodes[i].z, layered ? (nodes[j].height ?? 0) - (nodes[i].height ?? 0) : 0);
    if (!length) return false;
    edges.push({ a: i, b: j, walking, layered });
    nodes[i].links.push({ to: j, length, walking });
    nodes[j].links.push({ to: i, length, walking });
    return true;
  }
  function cut(axis, x, z) {
    const startX = axis === 'x' ? Math.floor(x / BLOCK_SIZE) * BLOCK_SIZE : x;
    const startZ = axis === 'z' ? Math.floor(z / BLOCK_SIZE) * BLOCK_SIZE : z;
    const endX = startX + (axis === 'x' ? BLOCK_SIZE : 0);
    const endZ = startZ + (axis === 'z' ? BLOCK_SIZE : 0);
    if (gridNode(startX, startZ) === undefined || gridNode(endX, endZ) === undefined) return;
    const index = nodeAt(x, z);
    const key = `${axis},${startX},${startZ}`;
    if (!cuts.has(key)) cuts.set(key, []);
    cuts.get(key).push(index);
    arterial.push(index);
  }
  const minArterialX = -city.limit;
  const maxArterialX = Math.min(city.limit, city.map.coastX - CLEARANCE - 0.05);
  for (let x = first; x <= lastX; x += BLOCK_SIZE) cut('z', x, arterialZ(x));
  for (let z = first; z <= city.limit; z += BLOCK_SIZE) {
    if (z < arterialZ(minArterialX) || z > arterialZ(maxArterialX)) continue;
    let low = minArterialX, high = maxArterialX;
    for (let i = 0; i < 45; i += 1) {
      const middle = (low + high) / 2;
      if (arterialZ(middle) < z) low = middle; else high = middle;
    }
    const x = (low + high) / 2;
    cut('x', x, z);
  }
  for (let i = 0; i < gridCount; i += 1) {
    const a = nodes[i];
    for (const [dx, dz, axis] of [[BLOCK_SIZE, 0, 'x'], [0, BLOCK_SIZE, 'z']]) {
      const j = gridNode(a.x + dx, a.z + dz);
      if (j === undefined) continue;
      const section = [...new Set([i, ...(cuts.get(`${axis},${a.x},${a.z}`) || []), j])];
      section.sort((left, right) => nodes[left][axis] - nodes[right][axis]);
      for (let k = 1; k < section.length; k += 1) connect(section[k - 1], section[k]);
    }
  }
  const northRoad = [];
  northRoad.push(nodeAt(-city.limit + 1, NORTH_EDGE_ROAD_Z));
  for (let x = first; x <= lastX; x += BLOCK_SIZE) northRoad.push(nodeAt(x, NORTH_EDGE_ROAD_Z));
  northRoad.push(nodeAt(city.map.coastX - 22, NORTH_EDGE_ROAD_Z));
  for (let i = 1; i < northRoad.length; i += 1) connect(northRoad[i - 1], northRoad[i]);
  for (let i = 1; i < northRoad.length - 1; i += 1) {
    const below = gridNode(nodes[northRoad[i]].x, first);
    if (below !== undefined) connect(northRoad[i], below);
  }
  const coastNorth = nodeAt(NORTH_COAST_LOOP.east, NORTH_COAST_LOOP.north);
  const coastSouth = nodeAt(NORTH_COAST_LOOP.east, NORTH_COAST_LOOP.south);
  connect(coastNorth, coastSouth);
  connect(gridNode(NORTH_COAST_LOOP.west, NORTH_COAST_LOOP.north), coastNorth);
  connect(gridNode(NORTH_COAST_LOOP.west, NORTH_COAST_LOOP.south), coastSouth);
  for (let x = minArterialX; x < maxArterialX; x += 8) arterial.push(nodeAt(x, arterialZ(x)));
  arterial.push(nodeAt(maxArterialX, arterialZ(maxArterialX)));
  const centerline = [...new Set(arterial)].sort((left, right) => nodes[left].x - nodes[right].x);
  for (let i = 1; i < centerline.length; i += 1) connect(centerline[i - 1], centerline[i]);
  const roadCount = nodes.length;
  const roadEdges = edges.slice();
  const bayRoads = city.map.bayRoadRoutes.map((path) => path.map(({ x, z }) => nodeAt(x, z)));
  for (const path of bayRoads) for (let i = 1; i < path.length; i += 1) connect(path[i - 1], path[i]);
  const bayPaths = city.map.bayPaths.map((path) => path.map(({ x, z }) => nodeAt(x, z)));
  for (const path of bayPaths) for (let i = 1; i < path.length; i += 1) connect(path[i - 1], path[i], true, PLAYER_RADIUS);
  const trails = city.map.reserveTrails.map((trail) => trail.map(({ x, z }) => nodeAt(x, z)));
  for (const trail of trails) for (let i = 1; i < trail.length; i += 1) connect(trail[i - 1], trail[i], true);
  for (const endpoint of [trails[0][0], trails[0].at(-1)]) {
    const nearbyRoads = nodes.slice(0, roadCount).map((node, index) => ({ index, distance: Math.hypot(node.x - nodes[endpoint].x, node.z - nodes[endpoint].z) }))
      .filter(({ index, distance }) => distance < 30 && nodes[index].links.length).sort((a, b) => a.distance - b.distance);
    for (const road of nearbyRoads) if (connect(endpoint, road.index, true)) break;
  }
  const areas = [
    { routes: city.map.gardenTrails, entrances: [[1, 0], [1, -1], [2, 0], [3, 0]], clearance: CLEARANCE },
    { routes: city.map.marketRoutes, entrances: [[0, 0], [0, -1], [1, 0], [1, -1]], clearance: PLAYER_RADIUS },
    { routes: city.map.waterfrontRoutes, entrances: [[1, 0], [3, 0]], clearance: PLAYER_RADIUS },
  ];
  for (const area of areas) {
    const paths = area.routes.map((trail) => trail.map(({ x, z }) => nodeAt(x, z)));
    for (const path of paths) for (let i = 1; i < path.length; i += 1) connect(path[i - 1], path[i], true, area.clearance);
    for (const [path, index] of area.entrances) {
      const endpoint = paths[path].at(index);
      const nearbyRoads = roadEdges.map((edge) => ({ edge, ...projection(nodes[endpoint], nodes[edge.a], nodes[edge.b]) }))
        .filter(({ distance }) => distance < 12).sort((a, b) => a.distance - b.distance);
      for (const road of nearbyRoads) {
        if (!clear(nodes[endpoint], road.point, true, area.clearance)) continue;
        const a = clear(road.point, nodes[road.edge.a], true, area.clearance), b = clear(road.point, nodes[road.edge.b], true, area.clearance);
        if (!a && !b) continue;
        const junction = nodeAt(road.point.x, road.point.z);
        if (a) connect(junction, road.edge.a, true, area.clearance);
        if (b) connect(junction, road.edge.b, true, area.clearance);
        if (junction !== endpoint) connect(endpoint, junction, true, area.clearance);
        break;
      }
    }
  }
  for (const routes of [city.map.stadiumNavigationRoutes, city.map.skyForumNavigationRoutes, city.map.prismNavigationRoutes, city.map.helioNavigationRoutes, city.map.atelierNavigationRoutes, city.map.aquaNavigationRoutes, city.map.nestNavigationRoutes, city.map.loopNavigationRoutes, city.map.westMaterialNavigationRoutes, city.map.harborNavigationRoutes, city.map.driftNavigationRoutes, city.map.coveNavigationRoutes, city.map.signalNavigationRoutes, city.map.weaveNavigationRoutes, city.map.spokeNavigationRoutes, city.map.viaNavigationRoutes, city.map.veilNavigationRoutes, city.map.atlasNavigationRoutes, city.map.shellNavigationRoutes, city.map.aeroNavigationRoutes, city.map.rinseNavigationRoutes, city.map.courtNavigationRoutes, city.map.mosaicNavigationRoutes, city.map.zenithNavigationRoutes, city.map.verdeNavigationRoutes, city.map.hoverNavigationRoutes, city.map.grainNavigationRoutes, city.map.voltNavigationRoutes, city.map.lumeNavigationRoutes, city.map.irisNavigationRoutes, city.map.circuitNavigationRoutes, city.map.formNavigationRoutes, city.map.relayNavigationRoutes, city.map.coreNavigationRoutes, city.map.gridNavigationRoutes, city.map.switchNavigationRoutes, city.map.accessNavigationRoutes, city.map.pluviaNavigationRoutes, city.map.pharmacyNavigationRoutes, city.map.marketHallNavigationRoutes, city.map.workspaceNavigationRoutes, city.map.northlineNavigationRoutes, city.map.harborPierNavigationRoutes, COASTAL_RESIDENCE_ROUTES, COASTAL_HOTEL_ROUTES, COASTAL_MARKET_ROUTES]) {
    const paths = routes.map((path) => path.map(({ x, z, height }) => nodeAt(x, z, height)));
    for (const path of paths) for (let i = 1; i < path.length; i += 1) connect(path[i - 1], path[i], true, PLAYER_RADIUS, true);
    // PLUVIA joins the SWITCH walking path directly; a road-center shortcut would bypass the zebra crossing.
    if (routes === city.map.pluviaNavigationRoutes || routes === city.map.pharmacyNavigationRoutes || routes === city.map.marketHallNavigationRoutes || routes === city.map.workspaceNavigationRoutes || routes === city.map.northlineNavigationRoutes || routes === COASTAL_RESIDENCE_ROUTES || routes === COASTAL_HOTEL_ROUTES || routes === COASTAL_MARKET_ROUTES) continue;
    const entrance = paths[0][0];
    const roads = roadEdges.map((edge) => ({ edge, ...projection(nodes[entrance], nodes[edge.a], nodes[edge.b]) }))
      .filter(({ distance }) => distance < 30).sort((a, b) => a.distance - b.distance);
    for (const road of roads) {
      const point = { ...road.point, height: 0 };
      if (!clearSurface(nodes[entrance], point)) continue;
      const a = clearSurface(point, nodes[road.edge.a]), b = clearSurface(point, nodes[road.edge.b]);
      if (!a && !b) continue;
      const junction = nodeAt(point.x, point.z, point.height);
      if (a) connect(junction, road.edge.a, true, PLAYER_RADIUS, true);
      if (b) connect(junction, road.edge.b, true, PLAYER_RADIUS, true);
      if (junction !== entrance) connect(entrance, junction, true, PLAYER_RADIUS, true);
      break;
    }
  }
  function nearest(point, walking) {
    if (city.groundHeight(point.x, point.z) === null || (isRiver(point.x, point.z) && !bridgeAt(point.x)) ||
        fixed(point.x, point.z, 0).some((box) => box.kind === 'water' && point.x >= box.minX && point.x <= box.maxX && point.z >= box.minZ && point.z <= box.maxZ)) return null;
    let best = null;
    const area = walking && walkAreas.find((item) => insideArea(item, point.x, point.z));
    const feet = point.height ?? (point.y === undefined ? city.groundHeight(point.x, point.z) : point.y - PLAYER_EYE_HEIGHT);
    const candidates = [];
    for (const edge of edges) {
      if (edge.walking && !walking) continue;
      const candidate = projection(point, nodes[edge.a], nodes[edge.b]);
      if (edge.layered && candidate.point.height === undefined) candidate.point.height = 0;
      const score = edge.layered ? Math.hypot(candidate.distance, feet - candidate.point.height) : candidate.distance;
      if (!best || score < best.score) best = { ...candidate, score, edge };
      if (area && edge.walking) {
        for (const next of [candidate, ...[edge.a, edge.b].map((index) => ({ point: { x: nodes[index].x, z: nodes[index].z, ...(edge.layered ? { height: nodes[index].height ?? 0 } : {}) }, distance: Math.hypot(nodes[index].x - point.x, nodes[index].z - point.z) }))]) {
          if (next.distance <= WALK_CONNECTOR_DISTANCE) candidates.push({ ...next, score: edge.layered ? Math.hypot(next.distance, feet - next.point.height) : next.distance, edge });
        }
      }
    }
    if (area) {
      candidates.sort((a, b) => a.score - b.score);
      for (const candidate of candidates) {
        if (!insideArea(area, candidate.point.x, candidate.point.z)) continue;
        const available = candidate.edge.layered ? clearSurface({ x: point.x, z: point.z, height: feet }, candidate.point) : clear(point, candidate.point, true, PLAYER_RADIUS);
        if (available) {
          return { ...candidate, connected: true, walkArea: true };
        }
      }
    }
    return best && best.distance <= MAX_ROAD_DISTANCE ? { ...best, connected: false, walkArea: !!area } : null;
  }
  function route(from, to, mode = 'drive') {
    const walking = mode === 'walk';
    const start = nearest(from, walking), end = nearest(to, walking);
    if (!start || !end) return { ok: false, reason: `起点或目的地附近没有可用${walking ? '路线' : '道路'}` };
    const distances = new Float64Array(nodes.length).fill(Infinity), previous = new Int32Array(nodes.length).fill(-1), heap = [];
    for (const index of [start.edge.a, start.edge.b]) {
      const node = nodes[index];
      const cost = Math.hypot(node.x - start.point.x, node.z - start.point.z, start.edge.layered ? (node.height ?? 0) - start.point.height : 0);
      distances[index] = cost;
      heapPush(heap, { index, cost });
    }
    let bestCost = start.edge === end.edge ? Math.hypot(start.point.x - end.point.x, start.point.z - end.point.z, start.edge.layered ? start.point.height - end.point.height : 0) : Infinity;
    let bestEnd = -1;
    while (heap.length) {
      const item = heapPop(heap);
      if (item.cost !== distances[item.index]) continue;
      if (item.cost > bestCost) break;
      if (item.index === end.edge.a || item.index === end.edge.b) {
        const node = nodes[item.index];
        const total = item.cost + Math.hypot(node.x - end.point.x, node.z - end.point.z, end.edge.layered ? (node.height ?? 0) - end.point.height : 0);
        if (total < bestCost) { bestCost = total; bestEnd = item.index; }
      }
      for (const { to: next, length, walking: footpath } of nodes[item.index].links) {
        if (footpath && !walking) continue;
        const cost = item.cost + length;
        if (cost >= distances[next]) continue;
        distances[next] = cost;
        previous[next] = item.index;
        heapPush(heap, { index: next, cost });
      }
    }
    if (!Number.isFinite(bestCost)) return { ok: false, reason: `附近${walking ? '路线' : '道路'}未连通，无法规划路线` };
    const path = start.connected && start.distance > 0.001 ? [{ x: from.x, z: from.z, ...(start.edge.layered ? { height: from.height ?? (from.y === undefined ? city.groundHeight(from.x, from.z) : from.y - PLAYER_EYE_HEIGHT) } : {}) }, start.point] : [start.point];
    if (bestEnd !== -1) {
      const chain = [];
      for (let i = bestEnd; i !== -1; i = previous[i]) chain.push(nodes[i]);
      chain.reverse();
      path.push(...chain.map(({ x, z, height }) => height === undefined ? { x, z } : { x, z, height }));
    }
    path.push(end.point);
    if (end.connected && end.distance > 0.001) path.push({ x: to.x, z: to.z, ...(end.edge.layered ? { height: to.height ?? (to.y === undefined ? city.groundHeight(to.x, to.z) : to.y - PLAYER_EYE_HEIGHT) } : {}) });
    return { ok: true, path: path.filter((p, i) => i === 0 || p.x !== path[i - 1].x || p.z !== path[i - 1].z || (p.height ?? 0) !== (path[i - 1].height ?? 0)), start, end };
  }
  return { route };
}

export function createNavigationTracker(router, districtAt) {
  let destination = null, route = null, last = null;
  function setDestination(point) {
    destination = { x: point.x, z: point.z, ...(point.height === undefined ? {} : { height: point.height }) };
    route = null;
    last = null;
  }
  function clear() { destination = null; route = null; last = null; }
  function update(position, mode) {
    if (!destination) return null;
    if (mode === 'fly' || mode === 'train' || mode === 'bus') {
      route = null;
      last = null;
      return { destination, route };
    }
    const district = districtAt(position.x, position.z);
    const moved = last ? Math.hypot(position.x - last.x, position.z - last.z) : Infinity;
    const offRoute = route?.ok && nearestRoutePoint(position, route.path).distance > 15;
    if (!last || last.mode !== mode || last.district !== district || moved > 20 || (offRoute && moved > 5)) {
      route = router.route(position, destination, mode);
      last = { x: position.x, z: position.z, mode, district };
    }
    return { destination, route };
  }
  return { setDestination, clear, update };
}
