import { SIGNAL_STUDIO } from './signal-studio.js';

export const SIGNAL_VISITOR_ROUTES = [{
  points: [
    { x: SIGNAL_STUDIO.x - 9, z: SIGNAL_STUDIO.z - 16 },
    { x: SIGNAL_STUDIO.x, z: SIGNAL_STUDIO.z - 16 },
    { x: SIGNAL_STUDIO.x, z: SIGNAL_STUDIO.z - 2.9 },
    { x: SIGNAL_STUDIO.x + 3.5, z: SIGNAL_STUDIO.z - 2.9 },
    { x: SIGNAL_STUDIO.x + 3.5, z: SIGNAL_STUDIO.z + 0.8 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 326, maxX: 349.5, minZ: 185.8, maxZ: 209.5 },
}];
