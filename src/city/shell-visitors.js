import { SHELL_STATION } from './shell-station.js';

export const SHELL_VISITOR_ROUTES = [{
  points: [
    { x: SHELL_STATION.x + 9, z: SHELL_STATION.z - 16 },
    { x: SHELL_STATION.x, z: SHELL_STATION.z - 16 },
    { x: SHELL_STATION.x, z: SHELL_STATION.z - 3.5 },
    { x: SHELL_STATION.x + 5.3, z: SHELL_STATION.z + 1.5 },
    { x: SHELL_STATION.x + 5.3, z: SHELL_STATION.z + 4.7 },
  ],
  capacity: 1,
  pauseEnd: 6,
  detourBounds: { minX: 373, maxX: 394, minZ: 455.7, maxZ: 480 },
}];
