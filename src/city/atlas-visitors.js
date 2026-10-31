import { ATLAS_TOWER } from './atlas-tower.js';

export const ATLAS_VISITOR_ROUTES = [{
  points: [
    { x: ATLAS_TOWER.x + 9, z: ATLAS_TOWER.z - 16 },
    { x: ATLAS_TOWER.x, z: ATLAS_TOWER.z - 16 },
    { x: ATLAS_TOWER.x, z: ATLAS_TOWER.z - 3.5 },
    { x: ATLAS_TOWER.x - 3.5, z: ATLAS_TOWER.z - 3.5 },
    { x: ATLAS_TOWER.x - 3.5, z: ATLAS_TOWER.z - 0.15 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 374, maxX: 394, minZ: 365.7, maxZ: 387 },
}];
