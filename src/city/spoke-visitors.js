import { SPOKE_CYCLE } from './spoke-cycle.js';

export const SPOKE_VISITOR_ROUTES = [{
  points: [
    { x: SPOKE_CYCLE.x - 9, z: SPOKE_CYCLE.z - 12 },
    { x: SPOKE_CYCLE.x, z: SPOKE_CYCLE.z - 12 },
    { x: SPOKE_CYCLE.x, z: SPOKE_CYCLE.z - 5 },
    { x: SPOKE_CYCLE.x + 5.3, z: SPOKE_CYCLE.z - 5 },
    { x: SPOKE_CYCLE.x + 5.3, z: SPOKE_CYCLE.z + 0.8 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 326, maxX: 349, minZ: 279, maxZ: 301 },
}];
