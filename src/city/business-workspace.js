import * as THREE from 'three';

export const BUSINESS_WORKSPACE = { floor: 15.2, ceiling: 18.4, liftBack: -5.5, liftFront: -3.1, liftHalf: 1.15 };
export const BUSINESS_LOBBY_ROOF = [
  [-9.6, -1.15, -7.8, 7.8], [1.15, 9.6, -7.8, 7.8],
  [-1.15, 1.15, -7.8, -5.5], [-1.15, 1.15, -3.1, 7.8],
];
export const BUSINESS_FLOOR_PANELS = [
  [-7.9, -1.15, -6.6, 6.6], [1.15, 7.9, -6.6, 6.6],
  [-1.15, 1.15, -6.6, -5.5], [-1.15, 1.15, -3.1, 6.6],
];
export const BUSINESS_FURNITURE = [
  ...[-1, 1].flatMap((side) => [-1.5, 2].map((z) => ({ x: side * 4.7, z: z + 0.4, width: 2.7, depth: 2.05, height: 1.75 }))),
  { x: 0, z: 4.35, width: 3.6, depth: 2.35, height: 1.36 },
  ...[-1, 1].map((side) => ({ x: side * 6.9, z: -5.7, width: 1.15, depth: 0.95, height: 2.05 })),
];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const LEAF = new THREE.SphereGeometry(0.5, 10, 8);
const MAT = {
  floor: new THREE.MeshStandardMaterial({ color: 0xbac6c3, roughness: 0.82 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x967c60, roughness: 0.72 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x536c70, roughness: 0.9 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x667d7d, roughness: 0.98 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xe4e7dd, roughness: 0.9 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8adbd1, emissive: 0x459e98, emissiveIntensity: 0.55, roughness: 0.35 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x4f8064, roughness: 0.9 }),
};

export function createBusinessWorkspace(shared) {
  const group = new THREE.Group(); group.name = 'Central exchange workspace';
  const floor = BUSINESS_WORKSPACE.floor;
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function cylinder(material, name, x, y, z, width, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, width); group.add(mesh); return mesh;
  }
  for (const [x1, x2, z1, z2] of BUSINESS_FLOOR_PANELS) {
    box(MAT.floor, 'workspace floor', (x1 + x2) / 2, floor - 0.11, (z1 + z2) / 2, x2 - x1, 0.22, z2 - z1);
    for (const x of [-6, -3, 0, 3, 6]) if (x > x1 && x < x2) box(shared.frame, 'workspace floor joint', x, floor + 0.004, (z1 + z2) / 2, 0.012, 0.008, z2 - z1);
    for (const z of [-6, -3, 0, 3, 6]) if (z > z1 && z < z2) box(shared.frame, 'workspace floor joint', (x1 + x2) / 2, floor + 0.006, z, x2 - x1, 0.008, 0.012);
  }
  for (const side of [-1, 1]) box(MAT.rug, 'workspace desk carpet', side * 4.7, floor + 0.014, 0.25, 3.4, 0.018, 6.3);
  box(MAT.rug, 'workspace meeting carpet', 0, floor + 0.014, 4.1, 4.4, 0.018, 2.4);
  box(shared.frame, 'workspace ceiling', 0, 18.49, 0, 15.8, 0.18, 13.2);
  for (const side of [-1, 1]) {
    box(shared.lobbyGlass, 'workspace end glazing', 0, floor + 1.57, side * 6.6, 15.7, 2.9, 0.06);
    box(shared.lobbyGlass, 'workspace side glazing', side * 7.9, floor + 1.57, 0, 0.06, 2.9, 13.1);
    for (const x of [-7.3, -4.9, -2.45, 0, 2.45, 4.9, 7.3]) box(shared.frame, 'workspace window mullion', x, floor + 1.6, side * 6.6, 0.08, 3.0, 0.1);
    for (const z of [-6, -3.6, -1.2, 1.2, 3.6, 6]) box(shared.frame, 'workspace side mullion', side * 7.9, floor + 1.6, z, 0.1, 3.0, 0.08);
    for (const z of [-1.5, 2]) {
      const x = side * 4.7;
      box(MAT.wood, 'workspace desk top', x, floor + 0.76, z, 2.7, 0.1, 1.1);
      for (const dx of [-1.18, 1.18]) box(shared.frame, 'workspace desk leg', x + dx, floor + 0.38, z, 0.08, 0.76, 0.9);
      box(shared.dark, 'workspace monitor casing', x, floor + 1.18, z - 0.3, 0.94, 0.56, 0.09);
      box(MAT.screen, 'workspace monitor screen', x, floor + 1.18, z - 0.245, 0.82, 0.44, 0.02);
      box(shared.frame, 'workspace monitor stand', x, floor + 0.89, z - 0.3, 0.08, 0.2, 0.12);
      box(shared.dark, 'workspace keyboard', x, floor + 0.83, z + 0.22, 0.76, 0.025, 0.23);
      box(MAT.paper, 'workspace notebook', x + 0.87, floor + 0.83, z + 0.12, 0.38, 0.025, 0.28);
      cylinder(shared.warm, 'workspace coffee cup', x - 0.9, floor + 0.92, z + 0.12, 0.13, 0.17);
      box(MAT.fabric, 'workspace chair seat', x, floor + 0.47, z + 1.0, 0.68, 0.14, 0.64);
      box(MAT.fabric, 'workspace chair back', x, floor + 0.85, z + 1.28, 0.68, 0.72, 0.12);
      cylinder(shared.frame, 'workspace chair pedestal', x, floor + 0.23, z + 1.0, 0.08, 0.46);
      cylinder(shared.dark, 'workspace chair base', x, floor + 0.035, z + 1.0, 0.52, 0.07);
    }
    cylinder(shared.frame, 'workspace planter', side * 6.9, floor + 0.32, -5.7, 0.65, 0.64);
    cylinder(MAT.wood, 'workspace plant trunk', side * 6.9, floor + 0.94, -5.7, 0.08, 0.7);
    for (const [dx, y, dz] of [[-0.19, 1.38, 0], [0.19, 1.47, 0.06], [0, 1.68, -0.1]]) {
      const leaf = new THREE.Mesh(LEAF, MAT.leaf); leaf.name = 'workspace plant foliage';
      leaf.position.set(side * 6.9 + dx, floor + y, -5.7 + dz); leaf.scale.set(0.65, 0.65, 0.6); group.add(leaf);
    }
    box(shared.warm, 'workspace ceiling light', side * 4.5, 18.35, 0, 2.8, 0.035, 0.12);
  }
  box(MAT.wood, 'workspace meeting table', 0, floor + 0.74, 4.1, 3.5, 0.1, 1.45);
  for (const x of [-1.45, 1.45]) box(shared.frame, 'workspace meeting table leg', x, floor + 0.37, 4.1, 0.1, 0.74, 1.1);
  box(shared.dark, 'workspace meeting laptop keyboard', 0, floor + 0.81, 4.0, 0.8, 0.04, 0.48);
  box(shared.dark, 'workspace meeting laptop screen', 0, floor + 1.08, 3.8, 0.8, 0.52, 0.06);
  box(MAT.screen, 'workspace meeting laptop display', 0, floor + 1.08, 3.84, 0.7, 0.4, 0.02);
  for (const x of [-1, 1]) {
    box(MAT.fabric, 'workspace meeting chair', x, floor + 0.5, 5.2, 0.7, 0.16, 0.65);
    box(MAT.fabric, 'workspace meeting chair back', x, floor + 0.88, 5.48, 0.7, 0.72, 0.12);
  }
  const light = new THREE.PointLight(0xd9fff3, 36, 22, 2); light.name = 'Central exchange workspace light';
  light.position.set(0, 18, 0); light.visible = false; group.add(light);
  return { group, update(visual, night) {
    light.visible = visual.y > floor - 3 && visual.y < 24 && Math.hypot(visual.x, visual.z) < 24;
    light.intensity = 36 + night * 12;
  } };
}
