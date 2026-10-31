import { CIRCUIT_WORKSHOP } from './circuit-workshop.js';

export const CIRCUIT_VISITOR_ROUTES = [{
  points: [
    { x: CIRCUIT_WORKSHOP.x + 10, z: CIRCUIT_WORKSHOP.z - 12.5 },
    { x: CIRCUIT_WORKSHOP.x, z: CIRCUIT_WORKSHOP.z - 12.5 },
    { x: CIRCUIT_WORKSHOP.x, z: CIRCUIT_WORKSHOP.z - 5.5 },
    { x: CIRCUIT_WORKSHOP.x + 4.75, z: CIRCUIT_WORKSHOP.z - 5.5 },
    { x: CIRCUIT_WORKSHOP.x + 4.75, z: CIRCUIT_WORKSHOP.z + 5.3 },
  ],
  capacity: 1,
  pauseEnd: 9,
  detourBounds: { minX: 282.6, maxX: 309, minZ: 819, maxZ: 841 },
}];
