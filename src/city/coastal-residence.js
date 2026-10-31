import * as THREE from 'three';

export const COASTAL_RESIDENCE = { x: 22.5, z: 787.5, entranceX: 22.5, entranceZ: 777.75 };
export const COASTAL_RESIDENCE_AREAS = [
  { minX: 21, maxX: 24, minZ: 769, maxZ: 779 },
  { minX: 21, maxX: 55.5, minZ: 769.7, maxZ: 771.3 },
  { minX: 53.5, maxX: 55.5, minZ: 769, maxZ: 801 },
];
export const COASTAL_RESIDENCE_ROUTES = [[
  { x: 22.5, z: 777.75, height: 0 }, { x: 22.5, z: 770.5, height: 0 },
  { x: 54.5, z: 770.5, height: 0 }, { x: 54.5, z: 800, height: 0 },
  { x: 67.5, z: 800, height: 0 },
]];

export function addCoastalResidence(group, { box, sign, materials }) {
  for (const x of [-2.4, 2.4]) {
    box(group, materials.frame, [0.16, 2.6, 0.08], [x, 1.75, 9.65], 'coastal entrance light backing');
    box(group, materials.goldLight, [0.06, 2.35, 0.018], [x, 1.75, 9.699], 'coastal entrance light');
  }
  const cabinet = new THREE.Group(); cabinet.name = 'coastal residence parcel station'; group.add(cabinet);
  box(cabinet, materials.frame, [1.1, 2.2, 4.4], [9.43, 1.1, 1.8], 'parcel cabinet');
  for (let row = 0; row < 2; row += 1) for (let column = 0; column < 5; column += 1) {
    const y = 0.64 + row * 0.83, z = 0.12 + column * 0.84;
    box(cabinet, materials.steel, [0.055, 0.73, 0.76], [8.86, y, z], 'parcel locker door');
    box(cabinet, materials.frame, [0.025, 0.035, 0.20], [8.82, y + 0.23, z], 'parcel locker label');
    box(cabinet, materials.goldLight, [0.025, 0.04, 0.04], [8.82, y - 0.23, z - 0.24], 'parcel locker indicator');
  }
  box(cabinet, materials.frame, [0.08, 0.32, 1.65], [8.9, 2.3, 1.8], 'parcel station sign backing');
  const label = new THREE.Group(); label.position.set(8.855, 2.3, 1.8); label.rotation.y = -Math.PI / 2;
  sign(label, 'PARCEL', 0, 0, 0, 1.55, 0.25); cabinet.add(label);
  return { minX: 8.805, maxX: 9.98, minZ: -0.4, maxZ: 4, kind: 'building', cameraMaxY: 2.46, flightMaxY: 2.46 };
}
