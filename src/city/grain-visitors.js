import { GRAIN_CANTEEN } from './grain-canteen.js';

export const GRAIN_VISITOR_ROUTES = [{
  points: [
    { x: GRAIN_CANTEEN.x + 10, z: GRAIN_CANTEEN.z - 12.5 },
    { x: GRAIN_CANTEEN.x, z: GRAIN_CANTEEN.z - 12.5 },
    { x: GRAIN_CANTEEN.x, z: GRAIN_CANTEEN.z - 6.3 },
    { x: GRAIN_CANTEEN.x + 5.1, z: GRAIN_CANTEEN.z - 6.3 },
    { x: GRAIN_CANTEEN.x + 5.1, z: GRAIN_CANTEEN.z - 2.62 },
  ],
  capacity: 1,
  pauseEnd: 14,
  seat: true,
  seatFacing: 'approach',
  detourBounds: { minX: 327.6, maxX: 354.1, minZ: 816, maxZ: 842 },
}];
