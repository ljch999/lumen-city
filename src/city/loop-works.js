import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const LOOP_WORKS = { x: -652.5, z: 697.5, entranceX: -652.5, entranceZ: 684.5 };
export const LOOP_NAVIGATION_AREA = { minX: -655, maxX: -650, minZ: 680, maxZ: 694 };
export const LOOP_NAVIGATION_ROUTES = [[{ x: LOOP_WORKS.x, z: 680, height: 0 }, { x: LOOP_WORKS.entranceX, z: LOOP_WORKS.entranceZ, height: 0 }]];
export const LOOP_ROOFS = [
  { minX: -664.3, maxX: -640.7, minZ: 691.5, maxZ: 708.5, minY: 6.35, maxY: 6.85 },
  { minX: -658, maxX: -647, minZ: 689.5, maxZ: 691.7, minY: 3.8, maxY: 3.98 },
  { minX: -662, maxX: -643, minZ: 691.3, maxZ: 691.6, minY: 4.8, maxY: 5.65 },
  { minX: -664.05, maxX: -640.95, minZ: 691.57, maxZ: 691.9, minY: 4.6, maxY: 6.1 },
  { minX: -660.3, maxX: -657.7, minZ: 701.9, maxZ: 704.9, minY: 6.75, maxY: 7.6 },
];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xa6b6af, roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xcbd4cc, roughness: 0.8 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x81999b, roughness: 0.7, metalness: 0.24 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x253d43, roughness: 0.56, metalness: 0.32 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaec0b7, roughness: 0.35, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9cd8ce, transparent: true, opacity: 0.23, roughness: 0.25, depthWrite: false, side: THREE.DoubleSide }),
  teal: new THREE.MeshStandardMaterial({ color: 0x398b81, roughness: 0.55, metalness: 0.25 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe0b45d, roughness: 0.8 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd6f4dc, emissive: 0x8ccdb7, emissiveIntensity: 0.5 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x245261, roughness: 0.32, metalness: 0.42 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x547b91, roughness: 0.7 }),
};

function sign(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`循环材料工坊无法创建标识：${title} 缺少 Canvas 2D`);
  context.fillStyle = '#20383e'; context.fillRect(0, 0, 1024, 192);
  context.fillStyle = '#e4b967'; context.fillRect(25, 25, 10, 142);
  context.fillStyle = '#f1f5e9'; context.font = 'bold 62px sans-serif'; context.fillText(title, 60, 87);
  context.fillStyle = '#aed9cb'; context.font = '29px sans-serif'; context.fillText(subtitle, 62, 145);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createLoopWorks() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), dummy = new THREE.Object3D();
  group.name = 'LOOP WORKS materials workshop';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    dummy.position.set(x, y, z); dummy.rotation.set(0, 0, rotation); dummy.scale.set(w, h, d); dummy.updateMatrix();
    materials.get(material).push(dummy.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', flightMaxY: height, cameraMaxY: height });
  }

  box(M.floor, 0, -0.018, 0, 26, 0.04, 26);
  box(M.wall, 0, -0.016, -2.5, 23.2, 0.04, 16.6);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.008, -2.5, 0.018, 0.006, 16.2);
  for (const x of [-1.8, 1.8]) box(M.amber, x, 0.008, 8.7, 0.08, 0.006, 8.4);
  for (const side of [-1, 1]) {
    box(M.wall, side * 11.45, 3.2, -2.5, 0.2, 6.4, 16.8); solid(side * 11.45, -2.5, 0.2, 16.8, 6.4);
    box(M.glass, side * 6.8, 2.5, 5.85, 9.2, 4.2, 0.1);
    box(M.dark, side * 6.8, 0.25, 5.85, 9.2, 0.5, 0.2); solid(side * 6.8, 5.85, 9.2, 0.2, 5.1);
    for (const x of [2.2, 5.3, 8.4, 11.4]) box(M.dark, side * x, 2.6, 5.85, 0.1, 5.2, 0.2);
    box(M.panel, side * 11.58, 4.95, -2.5, 0.12, 0.75, 15.6);
    for (const z of [-8.4, -4.5, -0.6, 3.3]) box(M.metal, side * 11.59, 3.1, z, 0.1, 5.8, 0.12);
  }
  box(M.wall, 0, 3.2, -10.8, 23, 6.4, 0.2); solid(0, -10.8, 23, 0.2, 6.4);
  box(M.dark, 0, 5.35, 5.82, 23.1, 1.5, 0.22);
  box(M.dark, 0, 6.46, -2.5, 23.5, 0.22, 17);
  box(M.panel, 0, 6.6, -2.5, 23.8, 0.08, 17.2);
  for (const x of [-7.5, 0, 7.5]) {
    box(M.solar, x, 6.71, -2.8, 5.8, 0.12, 7.6);
    for (const dx of [-1.9, -0.95, 0, 0.95, 1.9]) box(M.metal, x + dx, 6.78, -2.8, 0.025, 0.018, 7.3);
  }
  box(M.panel, 6.5, 7.12, -5.9, 2.6, 0.75, 3);
  for (const x of [5.6, 6.05, 6.5, 6.95, 7.4]) box(M.dark, x, 7.51, -5.9, 0.13, 0.04, 2.4);
  box(M.dark, 0, 3.89, 6.9, 11, 0.18, 2.2);
  box(M.light, 0, 3.78, 6.9, 9.4, 0.03, 1.35);
  const facade = sign('LOOP / WORKS', 'RECOVER  ·  SORT  ·  REMAKE', 18.4, 0.72);
  facade.name = 'Loop Works entrance sign'; facade.position.set(0, 5.25, 5.95); group.add(facade);

  for (const z of [-8, -3, 2]) {
    box(M.metal, 0, 6.24, z, 20, 0.12, 0.18);
    box(M.light, -5.7, 6.15, z, 3.2, 0.04, 0.16);
    box(M.light, 5.7, 6.15, z, 3.2, 0.04, 0.16);
  }
  const process = sign('MATERIALS IN MOTION', 'SORTING  /  RESEARCH  /  REMANUFACTURE', 8, 1.15);
  process.name = 'Loop Works process sign'; process.position.set(0, 4.75, -10.66); group.add(process);

  // The sorter and sample bins sit beside the clear visitor aisle.
  box(M.dark, -6.8, 0.75, -3.5, 4.3, 1.25, 6.4); solid(-6.8, -3.5, 4.3, 6.4, 2.5);
  box(M.panel, -6.8, 1.43, -3.5, 4.2, 0.16, 6.2);
  box(M.dark, -6.8, 1.54, -3.5, 3.6, 0.1, 5.6);
  for (const z of [-5.8, -4.8, -3.8, -2.8, -1.8, -0.8]) cylinder(M.metal, -6.8, 1.61, z, 0.14, 3.45, Math.PI / 2);
  for (const [x, color] of [[-8.3, M.blue], [-6.8, M.teal], [-5.3, M.amber]]) {
    box(color, x, 1.95, -5.35, 1.15, 0.6, 1.05);
    box(M.wall, x, 2.29, -5.35, 1.18, 0.08, 1.08);
  }
  for (const x of [-8.8, -4.8]) {
    box(M.glass, x, 2.6, -3.5, 0.08, 2, 6.2);
    for (const z of [-6.55, -3.5, -0.45]) box(M.dark, x, 2.6, z, 0.14, 2, 0.12);
    box(M.amber, x, 3.62, -3.5, 0.16, 0.08, 6.2);
  }
  const sorter = sign('01 / SORT', 'MATERIALS ARE SEPARATED BY TYPE', 4.2, 0.65);
  sorter.name = 'Loop sorting label'; sorter.position.set(-6.8, 3.95, -6.82); group.add(sorter);

  // A screened fabrication cell faces the aisle from the opposite wall.
  box(M.panel, 6.7, 0.45, -4.0, 5.2, 0.9, 6.0); solid(6.7, -4, 5.2, 6, 5.0);
  for (const x of [4.15, 9.25]) box(M.panel, x, 2.22, -4, 0.14, 2.65, 6.0);
  box(M.panel, 6.7, 2.22, -6.93, 5.2, 2.65, 0.14);
  box(M.dark, 6.7, 3.65, -4.0, 5.35, 0.3, 6.15);
  box(M.glass, 6.7, 2.35, -0.96, 4.5, 1.9, 0.08);
  for (const x of [4.55, 6.7, 8.85]) box(M.metal, x, 2.35, -0.9, 0.1, 2.05, 0.12);
  box(M.dark, 6.7, 1.08, -4, 4, 0.24, 4.2);
  box(M.metal, 6.7, 1.24, -4, 3.8, 0.1, 4);
  for (const x of [5.1, 8.3]) {
    box(M.dark, x, 2.2, -5.2, 0.18, 2, 0.18);
    box(M.metal, x, 2.2, -5.08, 0.06, 1.8, 0.08);
  }
  box(M.dark, 6.7, 3.2, -5.15, 3.4, 0.26, 0.3);
  box(M.teal, 6.7, 2.7, -5.0, 0.85, 0.75, 0.75);
  cylinder(M.dark, 6.7, 2.26, -5, 0.18, 0.32);
  cylinder(M.amber, 6.7, 1.45, -4.7, 1.1, 0.32);
  box(M.light, 6.7, 3.45, -3.25, 3.3, 0.04, 0.16);
  for (const z of [-5.9, -4.9, -3.9, -2.9, -1.9]) box(M.dark, 9.34, 2.2, z, 0.06, 0.1, 0.7);
  box(M.dark, 6.7, 1.0, -0.88, 4.2, 0.9, 0.12);
  for (const x of [5.2, 6, 6.8, 7.6, 8.4]) box(M.light, x, 1.03, -0.8, 0.3, 0.18, 0.04);
  cylinder(M.metal, 6.7, 4.22, -5.5, 1.15, 1.0);
  cylinder(M.teal, 6.7, 4.78, -5.5, 0.65, 0.22);
  const fabrication = sign('03 / REMAKE', 'LOW-WASTE FABRICATION CELL', 4.7, 0.65);
  fabrication.name = 'Loop fabrication label'; fabrication.position.set(6.7, 4.25, -0.78); group.add(fabrication);

  box(M.dark, 0, 0.55, -7.2, 4.2, 1.05, 2.8); solid(0, -7.2, 4.2, 2.8, 1.25);
  box(M.metal, 0, 1.1, -7.2, 4.3, 0.12, 2.9);
  for (const x of [-1.95, 1.95]) box(M.teal, x, 1.5, -7.2, 0.1, 0.8, 2.6);
  const research = sign('02 / INSPECT', 'SAMPLE TURNTABLE  ·  DEMONSTRATION', 4.2, 0.64);
  research.name = 'Loop research label'; research.position.set(0, 2.6, -9.2); group.add(research);
  box(M.dark, 3.1, 0.7, -2.4, 1.4, 1.4, 1.1); solid(3.1, -2.4, 1.4, 1.1, 1.6);
  box(M.metal, 3.1, 1.43, -2.4, 1.5, 0.08, 1.2);
  box(M.panel, 2.75, 1.65, -2.4, 0.08, 0.35, 0.75);
  for (const z of [-2.7, -2.4, -2.1]) box(M.light, 2.69, 1.65, z, 0.04, 0.12, 0.1);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.47, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Loop Works interaction marker'; marker.position.set(1.35, 0.012, -2.4); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'Loop Works architecture';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xd2fff0, 95, 25, 2); light.name = 'Loop Works interior light'; light.position.set(0, 5.5, -3); group.add(light);
  return { group, colliders, width: 26, depth: 26, height: 7.6,
    shelters: [{ x: 0, y: 6.46, z: -2.5, w: 23.5, h: 0.22, d: 17 }, { x: 0, y: 3.89, z: 6.9, w: 11, h: 0.18, d: 2.2 }] };
}

export function nearLoopConsole(position) {
  const x = LOOP_WORKS.x - position.x, z = LOOP_WORKS.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 1.35, z + 2.4) < 1.4;
}

export function createLoopActivity() {
  const group = new THREE.Group(); group.name = 'Loop Works sample activity';
  group.position.set(LOOP_WORKS.x, 0, LOOP_WORKS.z); group.rotation.y = Math.PI;
  const rotor = new THREE.Group(); rotor.name = 'Loop Works rotating sample table'; rotor.position.set(0, 1.18, -7.2); group.add(rotor);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 32), M.metal); disc.position.y = 0.06; rotor.add(disc);
  for (const [x, z, material] of [[-0.55, 0, M.blue], [0.35, -0.5, M.teal], [0.35, 0.5, M.amber]]) {
    const sample = new THREE.Mesh(BOX, material); sample.position.set(x, 0.27, z); sample.scale.set(0.42, 0.3, 0.42); rotor.add(sample);
  }
  const spindle = new THREE.Group(); spindle.name = 'Loop Works machining spindle'; spindle.position.set(6.7, 2.12, -5); group.add(spindle);
  const shaft = new THREE.Mesh(CYLINDER, M.metal); shaft.scale.set(0.32, 0.6, 0.32); spindle.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 16), M.metal); tip.position.y = -0.39; tip.rotation.z = Math.PI; spindle.add(tip);
  const samples = [M.blue, M.teal, M.amber].map((material, index) => {
    const sample = new THREE.Mesh(BOX, material); sample.name = 'Loop Works sorting sample';
    sample.scale.set(0.55, 0.22, 0.4); sample.position.set(-7.7 + index * 0.9, 1.8, -3.3 + 0.75 * Math.sin(index * Math.PI * 2 / 3));
    group.add(sample); return sample;
  });
  let running = true, time = 0; group.visible = false;
  return {
    group,
    hint(position) { return nearLoopConsole(position) ? '材料循环演示 · 按 E 或点击互动暂停 / 运行' : ''; },
    interact() { running = !running; return { message: running ? '材料循环演示继续运行' : '材料循环演示已暂停' }; },
    update(delta, visible) {
      group.visible = visible;
      if (!visible || !running) return;
      time += delta; rotor.rotation.y += delta * 0.55;
      spindle.position.y = 2.12 - 0.24 * (1 - Math.cos(time * 1.3)) / 2;
      samples.forEach((sample, index) => { sample.position.z = -3.3 + 0.75 * Math.sin(time * 0.8 + index * Math.PI * 2 / 3); });
    },
  };
}
