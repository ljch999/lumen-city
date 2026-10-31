import { WEAVE_WORKSHOP } from './weave-workshop.js';

export const WEAVE_VISITOR_ROUTES = [{
  points: [
    { x: WEAVE_WORKSHOP.x - 9, z: WEAVE_WORKSHOP.z - 16 },
    { x: WEAVE_WORKSHOP.x, z: WEAVE_WORKSHOP.z - 16 },
    { x: WEAVE_WORKSHOP.x, z: WEAVE_WORKSHOP.z - 4.1 },
    { x: WEAVE_WORKSHOP.x - 6.2, z: WEAVE_WORKSHOP.z - 4.1 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: 326, maxX: 349, minZ: 230.8, maxZ: 256 },
}];
