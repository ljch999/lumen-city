import { BLOCK_SIZE } from './districts.js';

export const VERTICAL_ROADS = [-540, 0, 135, 270, 405];
export const HORIZONTAL_ROADS = [-1035, -540, -405, 0, 540, 675, 945];
export const NORTH_RETURN = { entrance: 405, exit: 360, edge: -1078.4, junction: -1035 };
export const NORTH_COAST_LOOP = { west: 405, east: 435, north: -1035, south: -990 };
export const LOCAL_NETWORKS = [
  { flag: 'localTraffic', x: [135, 180, 225, 270], z: [-180, -135, -90] },
  { flag: 'centralTraffic', x: [0, 45, 90, 135], z: [-135, -90, -45] },
];

const junctions = new Map();
for (const x of VERTICAL_ROADS) for (const z of HORIZONTAL_ROADS) junctions.set(`${x},${z}`, { x, z });
for (const network of LOCAL_NETWORKS) for (const x of network.x) for (const z of network.z) junctions.set(`${x},${z}`, { x, z });
junctions.set(`${NORTH_RETURN.exit},${NORTH_RETURN.junction}`, { x: NORTH_RETURN.exit, z: NORTH_RETURN.junction });
for (const [x,z] of [[NORTH_COAST_LOOP.east,NORTH_COAST_LOOP.north],[NORTH_COAST_LOOP.east,NORTH_COAST_LOOP.south],
  [NORTH_COAST_LOOP.west,NORTH_COAST_LOOP.south]]) junctions.set(`${x},${z}`, {x,z});
export const SIGNAL_INTERSECTIONS = [...junctions.values()];
export const hasTrafficSignal = (x, z) => junctions.has(`${x},${z}`);

const owner = (car) => LOCAL_NETWORKS.find((network) => car[network.flag]);
const values = (axis, road) => {
  const global = axis === 'x' ? HORIZONTAL_ROADS.includes(road) : VERTICAL_ROADS.includes(road);
  const crossed = axis === 'x' ? VERTICAL_ROADS : HORIZONTAL_ROADS;
  const local = LOCAL_NETWORKS.filter((network) => network[axis === 'x' ? 'z' : 'x'].includes(road));
  const extra = axis === 'x' && road === NORTH_RETURN.junction ? [NORTH_RETURN.exit]
    : axis === 'z' && road === NORTH_RETURN.exit ? [NORTH_RETURN.junction]
    : axis === 'z' && road === NORTH_COAST_LOOP.west ? [NORTH_COAST_LOOP.south] : [];
  return [...new Set([...(global ? crossed : []), ...local.flatMap((network) => network[axis]), ...extra])].sort((a, b) => a - b);
};

export function crossingsFor(car) {
  if (car.coastLoop) {
    if (car.axis === 'x' && car.road === NORTH_COAST_LOOP.north) return [NORTH_COAST_LOOP.east];
    if (car.axis === 'z' && car.road === NORTH_COAST_LOOP.east) return [NORTH_COAST_LOOP.south];
    if (car.axis === 'x' && car.road === NORTH_COAST_LOOP.south) return [NORTH_COAST_LOOP.west];
  }
  if (car.northLoop && car.axis === 'x' && car.road === NORTH_RETURN.edge) return [NORTH_RETURN.exit];
  const network = owner(car);
  return network ? network[car.axis] : values(car.axis, car.road);
}

export function localRouting(car, cross) {
  const x = car.axis === 'z' ? car.road : cross, z = car.axis === 'z' ? cross : car.road;
  if (x === NORTH_RETURN.exit && z === NORTH_RETURN.junction) {
    return car.axis === 'x' ? { straight: true, turns: [] } : { straight: false, turns: [1] };
  }
  if (!LOCAL_NETWORKS.some((network) => network.x.includes(x) && network.z.includes(z))) return { straight: true, turns: [-1, 1] };
  const network = owner(car), networks = network ? [network] : LOCAL_NETWORKS;
  const allowed = (axis, direction) => {
    const road = axis === 'x' ? z : x, along = axis === 'x' ? x : z;
    const global = axis === 'x' ? HORIZONTAL_ROADS : VERTICAL_ROADS;
    if (!network && global.includes(road)) return true;
    return networks.some((item) => item[axis === 'x' ? 'z' : 'x'].includes(road) &&
      item[axis].includes(along) && item[axis].includes(along + direction * BLOCK_SIZE));
  };
  return { straight: allowed(car.axis, car.direction), turns: [-1, 1].filter((direction) => allowed(car.axis === 'x' ? 'z' : 'x', direction)) };
}

export function setRoadBounds(car, limit, coastX) {
  const network = owner(car);
  const local = network ? [network] : LOCAL_NETWORKS.filter((item) => item[car.axis === 'x' ? 'z' : 'x'].includes(car.road));
  const global = car.axis === 'x' ? HORIZONTAL_ROADS : VERTICAL_ROADS;
  if (local.length && (network || !global.includes(car.road))) {
    const points = local.flatMap((item) => item[car.axis]);
    car.begin = Math.min(...points); car.end = Math.max(...points);
  } else {
    car.begin = -limit + 7; car.end = (car.axis === 'z' ? limit : coastX) - 7;
  }
}

export function boundedLocalRoad(car) {
  if (owner(car)) return true;
  const global = car.axis === 'x' ? HORIZONTAL_ROADS : VERTICAL_ROADS;
  return !global.includes(car.road) && LOCAL_NETWORKS.some((network) => network[car.axis === 'x' ? 'z' : 'x'].includes(car.road));
}

export function canJoinLocalTraffic(car, network) {
  if (car.axis !== 'x' && car.axis !== 'z' || owner(car) || car.role === 'bus' || car.parked || car.controlled || car.turn || car.plan || car.bypass || car.interchange || car.wrapPending) return false;
  if (!network[car.axis === 'x' ? 'z' : 'x'].includes(car.road)) return false;
  const points = network[car.axis], min = points[0], max = points.at(-1);
  return car.along > min + 18 && car.along < max - 18 && crossingsFor(car).every((cross) => Math.abs(cross - car.along) > 16);
}
