import { MOSAIC_MARKET } from './mosaic-market.js';

export const MOSAIC_VISITOR_ROUTES = [{
  points: [
    { x: MOSAIC_MARKET.x + 9, z: MOSAIC_MARKET.z - 12 },
    { x: MOSAIC_MARKET.x + 1.2, z: MOSAIC_MARKET.z - 12 },
    { x: MOSAIC_MARKET.x + 1.2, z: MOSAIC_MARKET.z - 5 },
    { x: MOSAIC_MARKET.x, z: MOSAIC_MARKET.z - 3.5 },
    { x: MOSAIC_MARKET.x - 3.3, z: MOSAIC_MARKET.z - 0.7 },
    { x: MOSAIC_MARKET.x - 3.8, z: MOSAIC_MARKET.z + 2.5 },
    { x: MOSAIC_MARKET.x - 3.2, z: MOSAIC_MARKET.z + 2.5 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 373, maxX: 396.35, minZ: 638, maxZ: 664 },
}];
