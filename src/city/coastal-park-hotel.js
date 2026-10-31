import * as THREE from 'three';

export const COASTAL_PARK_HOTEL = { x: 292.5, z: 787.5, entranceX: 292.5, entranceZ: 777.75 };
export const COASTAL_HOTEL_AREAS = [
  { minX: 291.5, maxX: 293.5, minZ: 769.5, maxZ: 779 },
];
export const COASTAL_HOTEL_ROUTES = [
  [{ x: 292.5, z: 777.75, height: 0 }, { x: 292.5, z: 770.5, height: 0 },
    { x: 259.7, z: 770.5, height: 0 }],
  [{ x: 292.5, z: 777.75, height: 0 }, { x: 292.5, z: 770.5, height: 0 },
    { x: 337.5, z: 770.5, height: 0 }, { x: 337.5, z: 777.25, height: 0 }],
];

export function addCoastalHotel(group, { box, sign, materials }) {
  const display = new THREE.Group(); display.name = 'coastal hotel travel display'; group.add(display);
  box(display, materials.frame, [1.1, 0.08, 3.2], [-9.3, 0.04, 1.6], 'travel display plinth');
  box(display, materials.frame, [0.08, 1.65, 3.2], [-9.82, 0.905, 1.6], 'travel display backing');
  for (const z of [0.04, 3.16]) box(display, materials.frame, [1.1, 1.5, 0.08], [-9.3, 0.83, z], 'travel display side');
  for (const y of [0.50, 0.95, 1.4]) box(display, materials.lightConcrete, [1.05, 0.08, 3.04], [-9.3, y, 1.6], 'travel display shelf');
  for (const y of [0.54, 0.99]) for (const z of [0.4, 1, 1.6, 2.2, 2.8]) {
    box(display, materials.white, [0.35, 0.3, 0.26], [-9.1, y + 0.15, z], 'travel guide booklet');
    box(display, materials.darkGreen, [0.018, 0.18, 0.2], [-8.915, y + 0.15, z], 'travel guide cover');
  }
  box(display, materials.frame, [0.08, 0.32, 2.0], [-9.82, 1.77, 1.6], 'travel display title backing');
  const title = new THREE.Group(); title.position.set(-9.77, 1.77, 1.6); title.rotation.y = Math.PI / 2;
  sign(title, 'COAST / GUIDE', 0, 0, 0, 1.85, 0.24); display.add(title);
  const cart = new THREE.Group(); cart.name = 'coastal hotel luggage cart'; group.add(cart);
  const cx = -9, cz = -2.35;
  box(cart, materials.frame, [1.22, 0.12, 1.35], [cx, 0.34, cz], 'luggage cart platform');
  for (const x of [cx - 0.48, cx + 0.48]) for (const z of [cz - 0.52, cz + 0.52]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.10, 12), materials.frame);
    wheel.name = 'luggage cart wheel'; wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.14, z); cart.add(wheel);
    box(cart, materials.steel, [0.06, 0.15, 0.06], [x, 0.245, z], 'luggage cart wheel bracket');
  }
  for (const z of [cz - 0.57, cz + 0.57]) box(cart, materials.steel, [0.06, 1.23, 0.06], [cx - 0.56, 0.945, z], 'luggage cart upright');
  box(cart, materials.steel, [0.06, 0.06, 1.20], [cx - 0.56, 1.53, cz], 'luggage cart handle');
  box(cart, materials.darkGreen, [0.68, 0.72, 0.58], [cx + 0.10, 0.76, cz - 0.25], 'coastal luggage case');
  box(cart, materials.frame, [0.42, 0.06, 0.05], [cx + 0.10, 1.15, cz - 0.25], 'coastal luggage handle');
  box(cart, materials.bronze, [0.66, 0.36, 0.48], [cx + 0.08, 0.58, cz + 0.40], 'coastal luggage bag');
  return [
    { minX: -9.86, maxX: -8.75, minZ: 0, maxZ: 3.2, kind: 'building', cameraMaxY: 1.93, flightMaxY: 1.93 },
    { minX: -9.64, maxX: -8.36, minZ: -3.06, maxZ: -1.64, kind: 'building', cameraMaxY: 1.56, flightMaxY: 1.56 },
  ];
}
