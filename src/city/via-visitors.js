import { VIA_HALL } from './via-rest-hall.js';

export const VIA_VISITOR_ROUTES = [{
  points: [
    { x: VIA_HALL.x - 9, z: VIA_HALL.z - 16 },
    { x: VIA_HALL.x, z: VIA_HALL.z - 16 },
    { x: VIA_HALL.x, z: VIA_HALL.z - 3.7 },
    { x: VIA_HALL.x + 2, z: VIA_HALL.z - 3.7 },
    { x: VIA_HALL.x + 2, z: VIA_HALL.z + 4.2 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 326, maxX: 349, minZ: 320.8, maxZ: 345 },
}];
