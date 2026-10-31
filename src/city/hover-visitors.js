import { HOVER_DELIVERY } from './hover-delivery.js';

export const HOVER_VISITOR_ROUTES = [{
  points: [
    { x: HOVER_DELIVERY.x + 10, z: HOVER_DELIVERY.z - 12.5 },
    { x: HOVER_DELIVERY.x, z: HOVER_DELIVERY.z - 12.5 },
    { x: HOVER_DELIVERY.x, z: HOVER_DELIVERY.z - 6.5 },
    { x: HOVER_DELIVERY.x + 2.3, z: HOVER_DELIVERY.z - 5 },
    { x: HOVER_DELIVERY.x + 2.3, z: HOVER_DELIVERY.z - 2.4 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 327.6, maxX: 354.1, minZ: 771, maxZ: 796.4 },
}];
