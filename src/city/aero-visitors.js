import { AERO_STATION } from './aero-wind-station.js';

export const AERO_VISITOR_ROUTES = [{
  points: [
    { x: AERO_STATION.x + 9, z: AERO_STATION.z - 16 },
    { x: AERO_STATION.x + 1.2, z: AERO_STATION.z - 16 },
    { x: AERO_STATION.x + 1.2, z: AERO_STATION.z - 4 },
    { x: AERO_STATION.x + 4, z: AERO_STATION.z - 3.5 },
    { x: AERO_STATION.x + 4.8, z: AERO_STATION.z + 2.1 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 373, maxX: 396.4, minZ: 500.6, maxZ: 526 },
}];
