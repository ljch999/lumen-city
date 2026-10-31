import { DRIFT_ROBOTICS } from './drift-robotics.js';

export const DRIFT_VISITOR_ROUTES = [{
  points: [
    { x: DRIFT_ROBOTICS.x - 9, z: DRIFT_ROBOTICS.z - 16 },
    { x: DRIFT_ROBOTICS.x, z: DRIFT_ROBOTICS.z - 16 },
    { x: DRIFT_ROBOTICS.x, z: DRIFT_ROBOTICS.z + 0.7 },
    { x: DRIFT_ROBOTICS.x + 1.8, z: DRIFT_ROBOTICS.z + 0.7 },
  ],
  capacity: 1,
  pauseEnd: 7,
  detourBounds: { minX: DRIFT_ROBOTICS.x - 11.5, maxX: DRIFT_ROBOTICS.x + 11.5,
    minZ: 230.8, maxZ: DRIFT_ROBOTICS.z + 8.5 },
}];
