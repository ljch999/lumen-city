import * as THREE from 'three';

export const COASTAL_MARKET = { x: 382.5, z: 787.5, entranceX: 380.4, entranceZ: 777.25 };
export const COASTAL_MARKET_AREAS = [
  { minX: 379.4, maxX: 381.4, minZ: 769.5, maxZ: 779 },
];
export const COASTAL_MARKET_ROUTES = [[
  { x: 380.4, z: 777.25, height: 0 }, { x: 380.4, z: 770.5, height: 0 },
  { x: 337.5, z: 770.5, height: 0 }, { x: 337.5, z: 777.25, height: 0 },
]];

const BOTTLE = new THREE.CylinderGeometry(0.09, 0.09, 0.23, 12);
const CAP = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12);

export function addCoastalMarket(group, colliders, { box, materials }) {
  const rack = new THREE.Group(); rack.name = 'coastal provisions rack'; group.add(rack);
  box(rack, materials.frame, [0.72, 0.12, 4.0], [2.77, 0.06, -3.4], 'provisions rack plinth');
  box(rack, materials.frame, [0.08, 1.75, 4.0], [3.09, 0.995, -3.4], 'provisions rack backing');
  for (const z of [-5.36, -1.44]) box(rack, materials.frame, [0.72, 1.75, 0.08], [2.77, 0.995, z], 'provisions rack end');
  for (const y of [0.42, 0.92, 1.42]) {
    box(rack, materials.lightConcrete, [0.64, 0.06, 3.84], [2.77, y, -3.4], 'provisions shelf');
    for (let i = 0; i < 5; i += 1) {
      const z = -4.96 + i * 0.78;
      if (i % 2 === 0) {
        box(rack, [materials.blue, materials.green, materials.white][i % 3], [0.30, 0.28, 0.36], [2.75, y + 0.17, z], 'coastal provisions package');
        box(rack, materials.white, [0.012, 0.14, 0.24], [2.594, y + 0.17, z], 'coastal package label');
      } else {
        const bottle = new THREE.Mesh(BOTTLE, materials.blue); bottle.name = 'coastal provisions bottle';
        bottle.position.set(2.75, y + 0.145, z); rack.add(bottle);
        const cap = new THREE.Mesh(CAP, materials.white); cap.name = 'coastal bottle cap';
        cap.position.set(2.75, y + 0.285, z); rack.add(cap);
      }
    }
  }
  box(rack, materials.bronze, [0.70, 0.1, 4.0], [2.77, 1.92, -3.4], 'provisions rack top');
  colliders.push({ minX: 2.41, maxX: 3.13, minZ: -5.4, maxZ: -1.4,
    kind: 'building', walkMaxY: 1.97, cameraMaxY: 1.97, flightMaxY: 1.97 });
}
