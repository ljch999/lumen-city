import * as THREE from 'three';

// The central opening is the lift shaft; the two side wings are the lounge.
export const NORTH_SKY_PANELS = [
  [-8, -1.15, -10, -5.62], [1.15, 8, -10, -5.62],
  [-1.15, 1.15, -10, -9.5], [-1.15, 1.15, -7.1, -2.2],
];
export const NORTH_SKY_LIGHTS = [
  { name: 'North House lounge ceiling light', x: -4.5, y: 25, z: -7.8, width: 2.4, height: 0.03, depth: 0.12 },
  { name: 'North House lounge ceiling light', x: 4.5, y: 25, z: -7.8, width: 2.4, height: 0.03, depth: 0.12 },
  { name: 'North House skybridge light', x: 0, y: 25, z: -0.4, width: 1.45, height: 0.03, depth: 0.12 },
];
export const NORTH_SKY_CORRIDOR_FRAMES = [-1, 1].flatMap((side) => [-5.6, -4.4, -3.3, -2.2].map((z) => ({
  x: side * 1.04, y: 23.6, z, width: 0.1, height: 2.8, depth: 0.1,
})));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT = {
  wood: new THREE.MeshStandardMaterial({ color: 0x95785e, roughness: 0.72 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263d3d, roughness: 0.46, metalness: 0.42 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x789284, roughness: 0.95 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe5dfcd, roughness: 0.6 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xb99b73, roughness: 0.4, metalness: 0.65 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffedd1, emissive: 0xffc98c, emissiveIntensity: 0.8 }),
};

export function createNorthHouseSky(shared) {
  const group = new THREE.Group(); group.name = 'North House sky lounge';
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  for (const [x1, x2, z1, z2] of NORTH_SKY_PANELS) {
    const width = x2 - x1, depth = z2 - z1, x = (x1 + x2) / 2, z = (z1 + z2) / 2;
    box(shared.frame, 'North House sky lounge deck', x, 22.1, z, width, 0.22, depth);
    box(shared.frame, 'North House sky lounge roof', x, 25.1, z, width, 0.18, depth);
  }
  for (const side of [-1, 1]) {
    const x = side * 4.575;
    box(shared.lobbyGlass, 'North House lounge front glazing', x, 23.6, -5.65, 6.85, 2.7, 0.06);
    box(shared.lobbyGlass, 'North House lounge rear glazing', x, 23.6, -10, 6.85, 2.7, 0.06);
    box(shared.lobbyGlass, 'North House lounge side glazing', side * 8, 23.6, -7.81, 0.06, 2.7, 4.38);
    for (const z of [-10, -7.8, -5.65]) box(MAT.bronze, 'North House lounge window frame', side * 8, 23.6, z, 0.12, 2.8, 0.12);
    for (const frameX of [1.15, 3.4, 5.7, 8]) for (const z of [-10, -5.65]) box(MAT.bronze, 'North House lounge window frame', side * frameX, 23.6, z, 0.1, 2.8, 0.1);
    box(MAT.wood, 'North House lounge sofa base', side * 4.5, 22.47, -9.25, 3, 0.4, 0.85);
    box(MAT.fabric, 'North House lounge sofa cushion', side * 4.5, 22.7, -9.25, 2.9, 0.14, 0.8);
    box(MAT.fabric, 'North House lounge sofa back', side * 4.5, 23.05, -9.65, 3, 0.8, 0.13);
    for (const offset of [-0.5, 0.5]) box(MAT.wood, 'North House lounge cushion seam', side * 4.5 + offset, 22.78, -9.25, 0.02, 0.01, 0.75);
    box(MAT.stone, 'North House lounge coffee table', side * 4.5, 22.76, -7.55, 1.1, 0.08, 0.75);
    box(MAT.bronze, 'North House lounge table pedestal', side * 4.5, 22.48, -7.55, 0.13, 0.55, 0.13);
    box(MAT.dark, 'North House lounge structural column', side * 7.95, 13.4, -9.95, 0.18, 17.2, 0.18);
  }
  for (const x of [-1.04, 1.04]) {
    box(shared.lobbyGlass, 'North House sky corridor glazing', x, 23.6, -3.9, 0.06, 2.7, 3.4);
  }
  for (const { x, y, z, width, height, depth } of NORTH_SKY_CORRIDOR_FRAMES) {
    box(MAT.bronze, 'North House corridor frame', x, y, z, width, height, depth);
  }
  for (const { name, x, y, z, width, height, depth } of NORTH_SKY_LIGHTS) box(MAT.light, name, x, y, z, width, height, depth);
  box(shared.lobbyGlass, 'North House skybridge end window', 0, 23.6, 2.12, 2.05, 2.7, 0.06);
  return group;
}
