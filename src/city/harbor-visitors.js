import { HARBOR_STATION } from './harbor-station.js';

// The local visitor stays on the south pavement and approaches the display from the entrance.
export const HARBOR_VISITOR_ROUTES = [{
  points: [
    { x: HARBOR_STATION.x - 9, z: HARBOR_STATION.z - 16 },
    { x: HARBOR_STATION.x, z: HARBOR_STATION.z - 16 },
    { x: HARBOR_STATION.x, z: HARBOR_STATION.z + 3.8 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: HARBOR_STATION.x - 11.5, maxX: HARBOR_STATION.x + 11.5,
    minZ: 185.8, maxZ: HARBOR_STATION.z + 8.5 },
}];
