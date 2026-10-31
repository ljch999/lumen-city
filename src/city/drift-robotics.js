import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const DRIFT_ROBOTICS = { x: 382.5, z: 247.5, entranceX: 382.5, entranceZ: 237.3 };
export const DRIFT_NAVIGATION_AREA = { minX: 379.5, maxX: 385.5, minZ: 229.5, maxZ: 238.6 };
export const DRIFT_NAVIGATION_ROUTES = [[{ x: DRIFT_ROBOTICS.x, z: 230.5, height: 0 }, { x: DRIFT_ROBOTICS.entranceX, z: DRIFT_ROBOTICS.entranceZ, height: 0 }]];

const structure = [
  { x: 0, z: 0, w: 21.6, d: 19.2, minY: 6.38, maxY: 7.0 },
  { x: 0, z: 10, w: 9.8, d: 2.2, minY: 3.95, maxY: 4.15 },
  { x: 0, z: 9.2, w: 21.2, d: 0.25, minY: 5.35, maxY: 6.38 },
  { x: 6, z: -4, w: 6.8, d: 6.8, minY: 6.72, maxY: 24.43 },
  { x: 6, z: -4, w: 0.36, d: 0.36, minY: 24.43, maxY: 25.55 },
  { x: -5.7, z: -3.8, w: 6.2, d: 0.35, minY: 3.44, maxY: 3.81 },
  { x: -5.7, z: -3.8, w: 0.34, d: 0.2, minY: 2.45, maxY: 3.52 },
];
export const DRIFT_ROOFS = structure.map(({ x, z, w, d, minY, maxY }) => ({
  minX: DRIFT_ROBOTICS.x - x - w / 2, maxX: DRIFT_ROBOTICS.x - x + w / 2,
  minZ: DRIFT_ROBOTICS.z - z - d / 2, maxZ: DRIFT_ROBOTICS.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SENSOR_BARREL = CYLINDER.clone().rotateX(Math.PI / 2);
const SPHERE = new THREE.SphereGeometry(0.5, 20, 12);
const DUCT = new THREE.CylinderGeometry(0.395, 0.395, 0.3, 24, 1, true).rotateX(Math.PI / 2);
const DUCT_RIM = new THREE.TorusGeometry(0.37, 0.025, 8, 24);
const BLADE = (() => {
  const outline = new THREE.Shape();
  outline.moveTo(0.05, -0.035); outline.lineTo(0.16, -0.075);
  outline.quadraticCurveTo(0.29, -0.075, 0.31, -0.015); outline.lineTo(0.31, 0.015);
  outline.quadraticCurveTo(0.22, 0.065, 0.1, 0.045); outline.closePath();
  return new THREE.ExtrudeGeometry(outline, { depth: 0.035, bevelEnabled: false }).translate(0, 0, -0.0175);
})();
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xadbcb6, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xcbd6d1, roughness: 0.85 }),
  white: new THREE.MeshStandardMaterial({ color: 0xd7e4df, roughness: 0.78 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b343d, roughness: 0.54, metalness: 0.3 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x92a8a9, roughness: 0.36, metalness: 0.7 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x3f978e, roughness: 0.49, metalness: 0.35 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x385f70, roughness: 0.32, metalness: 0.45 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe8a057, roughness: 0.66 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1e2a2d, roughness: 0.68 }),
  duct: new THREE.MeshStandardMaterial({ color: 0x293e43, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa2d9d7, transparent: true, opacity: 0.25, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xd2f5e8, emissive: 0x70c7b1, emissiveIntensity: 0.6 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海洋机器人工作室无法创建标识：${title}`);
  context.fillStyle = '#193841'; context.fillRect(0, 0, 1024, 192);
  context.fillStyle = '#e9a85d'; context.fillRect(24, 24, 10, 145);
  context.fillStyle = '#f3f7ed'; context.font = 'bold 60px sans-serif'; context.fillText(title, 58, 86);
  context.fillStyle = '#b9dfd4'; context.font = '28px sans-serif'; context.fillText(detail, 60, 145);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createDriftRobotics() {
  const group = new THREE.Group(), colliders = [], flightDetails = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'DRIFT marine robotics workshop';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const detailBox = (material, x, y, z, w, h, d) => {
    box(material, x, y, z, w, h, d);
    flightDetails.push({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  };
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  const detailCylinder = (material, x, y, z, diameter, height) => {
    cylinder(material, x, y, z, diameter, height);
    flightDetails.push({ x, z, w: diameter, d: diameter, minY: y - height / 2, maxY: y + height / 2 });
  };
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', flightMaxY: height, cameraMaxY: height, walkMaxY: height });
  }
  function label(title, detail, x, y, z, w, h) {
    const face = sign(title, detail, w, h); face.name = title; face.position.set(x, y, z); group.add(face);
  }

  box(M.paving, 0, -0.026, 0, 23, 0.05, 22);
  box(M.floor, 0, -0.004, 0, 20.7, 0.012, 18.2);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.007, 0, 0.025, 0.008, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.007, z, 20.4, 0.008, 0.025);
  for (const x of [-2.2, 2.2]) box(M.orange, x, 0.009, 9.9, 0.07, 0.008, 2.0);

  // Glass wall sections leave a full-width opening aligned to the pavement.
  for (const side of [-1, 1]) {
    box(M.glass, side * 6.5, 2.75, 9.2, 8.0, 5.5, 0.12);
    solid(side * 6.5, 9.2, 8.0, 0.22, 6.4);
    box(M.dark, side * 6.5, 0.28, 9.2, 8, 0.56, 0.2);
    for (const x of [2.5, 6.5, 10.5]) detailBox(M.dark, side * x, 2.9, 9.2, 0.14, 5.8, 0.22);
    box(M.glass, side * 10.5, 2.8, 2.2, 0.12, 5.4, 13.6);
    solid(side * 10.5, 0, 0.22, 18.4, 6.4);
    box(M.white, side * 10.5, 3.0, -7.0, 0.2, 6, 4.4);
    for (const z of [-4.6, 0, 4.6, 9.1]) box(M.dark, side * 10.5, 2.9, z, 0.22, 5.8, 0.14);
  }
  box(M.white, 0, 3.2, -9.2, 21, 6.4, 0.2); solid(0, -9.2, 21, 0.2, 6.4);
  box(M.dark, 0, 5.87, 9.2, 21.2, 1.02, 0.25);
  box(M.dark, 0, 6.48, 0, 21.6, 0.2, 19.2);
  box(M.white, 0, 6.65, 0, 21.6, 0.14, 19.2);
  box(M.dark, 0, 4.05, 10, 9.8, 0.2, 2.2);
  detailBox(M.light, 0, 3.93, 10, 8.8, 0.03, 1.7);
  label('DRIFT / 海洋机器人工作室', 'MARINE ROBOTICS  ·  INSPECTION  ·  RESEARCH', 0, 5.85, 9.34, 18.6, 0.85);

  // The upper tower houses non-enterable equipment rooms.
  box(M.blue, 6, 15.4, -4, 6.4, 17.4, 6.4);
  for (const y of [8.2, 11.6, 15, 18.4, 21.8, 24.2]) {
    box(M.metal, 6, y, -0.78, 6.55, 0.14, 0.12);
    box(M.metal, 9.28, y, -4, 0.12, 0.14, 6.45);
    box(M.metal, 2.72, y, -4, 0.12, 0.14, 6.45);
    box(M.metal, 6, y, -7.22, 6.55, 0.14, 0.12);
  }
  for (const x of [3.0, 4.5, 6, 7.5, 9.0]) box(M.teal, x, 15.7, -0.71, 0.08, 16.3, 0.08);
  box(M.dark, 6, 24.2, -4, 6.8, 0.22, 6.8);
  box(M.white, 6, 24.37, -4, 6.8, 0.12, 6.8);
  cylinder(M.metal, 6, 24.9, -4, 0.2, 1.0);
  cylinder(M.orange, 6, 25.45, -4, 0.36, 0.2);
  for (const [x, z] of [[-6.5, -6], [-6.5, 0], [-0.3, -6], [-0.3, 0]]) {
    box(M.blue, x, 6.83, z, 4.6, 0.18, 4.2);
    for (const dx of [-1.4, 0, 1.4]) box(M.metal, x + dx, 6.93, z, 0.035, 0.02, 3.9);
  }

  for (const z of [-6, 0, 6]) {
    detailBox(M.dark, 0, 6.26, z, 19.8, 0.1, 0.16);
    for (const x of [-6.4, 0, 6.4]) detailBox(M.light, x, 6.19, z, 3.0, 0.04, 0.2);
  }
  label('01 / ROV 维修与测试台', 'SUBSEA VEHICLE  ·  THRUSTERS  ·  MANIPULATOR', -5.6, 5.25, -9.06, 9.3, 0.9);
  label('02 / 电池与传感器', 'POWER  ·  SONAR  ·  CAMERA MODULES', 5.2, 5.25, -9.06, 8.5, 0.9);
  detailBox(M.blue, -5.7, 2.8, -9.04, 7.8, 2.8, 0.08);
  for (const y of [1.7, 2.3, 2.9, 3.5, 4.1]) detailBox(M.metal, -5.7, y, -8.98, 7.5, 0.035, 0.035);
  for (const x of [-8.8, -7.7, -6.6, -5.5, -4.4, -3.3]) {
    detailBox(M.metal, x, 2.95, -8.91, 0.12, 1.55, 0.1);
    detailBox(M.orange, x, 3.73, -8.9, 0.3, 0.18, 0.12);
    detailBox(M.dark, x, 2.24, -8.9, 0.28, 0.12, 0.12);
  }
  // The test bench holds the vehicle, leaving an aisle from the entrance to the control station.
  box(M.dark, -5.7, 0.88, -3.8, 6.6, 0.24, 4.2); solid(-5.7, -3.8, 6.6, 4.2, 2.5);
  box(M.metal, -5.7, 1.03, -3.8, 6.4, 0.08, 4);
  for (const x of [-8.5, -2.9]) for (const z of [-5.4, -2.2]) box(M.dark, x, 0.42, z, 0.18, 0.84, 0.18);
  for (const x of [-8.1, -7.3, -6.5, -5.7, -4.9, -4.1, -3.3]) box(M.teal, x, 1.08, -3.8, 0.025, 0.015, 3.8);
  for (const z of [-5.3, -4.3, -3.3, -2.3]) box(M.teal, -5.7, 1.08, z, 6.2, 0.015, 0.025);
  box(M.dark, -5.7, 1.36, -3.8, 3.6, 0.16, 1.8);
  for (const x of [-7.2, -4.2]) box(M.orange, x, 1.46, -3.8, 0.12, 0.12, 1.6);
  for (const x of [-8.7, -2.7]) {
    box(M.metal, x, 2.35, -3.8, 0.16, 2.7, 0.16); solid(x, -3.8, 0.2, 0.2, 3.81);
    box(M.dark, x, 1.2, -3.8, 0.38, 0.25, 0.38);
  }
  box(M.dark, -5.7, 3.7, -3.8, 6.2, 0.22, 0.26);
  box(M.orange, -5.7, 3.52, -3.8, 1.2, 0.16, 0.35);
  cylinder(M.metal, -5.7, 3.0, -3.8, 0.06, 0.9);
  box(M.orange, -5.7, 2.55, -3.8, 0.34, 0.2, 0.18);
  const stand = sign('ROV / 01', '静态平台 · 推进器演示', 2.1, 0.5);
  stand.name = 'ROV test stand label'; stand.position.set(-5.7, 0.75, -1.67); group.add(stand);
  for (const x of [-7.3, -4.5]) {
    cylinder(M.dark, x, 0.53, 0.5, 0.78, 0.14); solid(x, 0.5, 0.85, 0.85, 1.0);
    cylinder(M.teal, x, 0.62, 0.5, 0.72, 0.08);
    cylinder(M.metal, x, 0.27, 0.5, 0.1, 0.48);
    for (const dx of [-0.28, 0.28]) for (const dz of [-0.28, 0.28]) box(M.dark, x + dx, 0.055, 0.5 + dz, 0.18, 0.1, 0.18);
  }

  box(M.dark, 7.8, 1.5, -6.6, 3.8, 3, 1.4); solid(7.8, -6.6, 3.8, 1.4, 3);
  detailBox(M.white, 7.8, 2.05, -5.87, 3.6, 1.8, 0.06);
  for (const x of [6.5, 7.4, 8.3, 9.2]) {
    detailBox(M.blue, x, 2.0, -5.82, 0.64, 1.3, 0.08);
    detailBox(M.orange, x, 2.45, -5.75, 0.26, 0.12, 0.06);
  }
  box(M.dark, 5.8, 0.7, -2.2, 5.4, 1.4, 2.2); solid(5.8, -2.2, 5.4, 2.2, 2.1);
  box(M.metal, 5.8, 1.44, -2.2, 5.5, 0.08, 2.3);
  // Three distinct equipment models stay within the bench's existing collision.
  box(M.blue, 4.1, 1.73, -2.2, 0.88, 0.5, 0.76);
  box(M.dark, 4.1, 1.74, -1.81, 0.68, 0.32, 0.04);
  for (const x of [3.9, 4.1, 4.3]) box(M.light, x, 1.78, -1.785, 0.09, 0.06, 0.012);
  for (const x of [3.91, 4.29]) box(M.orange, x, 1.99, -2.2, 0.08, 0.1, 0.12);
  box(M.orange, 4.1, 2.045, -2.2, 0.46, 0.06, 0.12);

  box(M.metal, 5.8, 1.525, -2.2, 0.8, 0.09, 0.8);
  for (const x of [5.48, 6.12]) box(M.metal, x, 1.7, -2.2, 0.1, 0.3, 0.55);
  part(SENSOR_BARREL, M.dark, 5.8, 1.8, -2.2, 0.56, 0.56, 0.56);
  part(SENSOR_BARREL, M.teal, 5.8, 1.8, -1.9, 0.48, 0.48, 0.04);
  part(SENSOR_BARREL, M.dark, 5.8, 1.8, -1.87, 0.25, 0.25, 0.02);

  box(M.metal, 7.5, 1.525, -2.2, 0.86, 0.09, 0.8);
  box(M.blue, 7.5, 1.76, -2.23, 0.76, 0.38, 0.62);
  box(M.dark, 7.5, 1.76, -1.91, 0.72, 0.34, 0.04);
  part(SENSOR_BARREL, M.metal, 7.5, 1.76, -1.85, 0.48, 0.48, 0.12);
  part(SENSOR_BARREL, M.dark, 7.5, 1.76, -1.78, 0.36, 0.36, 0.025);
  part(SENSOR_BARREL, M.teal, 7.5, 1.76, -1.76, 0.26, 0.26, 0.012);
  for (const [x, title, detail] of [[4.1, 'POWER / 电源', 'BATTERY MODULE'], [5.8, 'SONAR / 声呐', 'SONAR MODULE'], [7.5, 'CAMERA / 相机', 'CAMERA MODULE']]) {
    label(title, detail, x, 1.04, -1.08, 1.45, 0.32);
  }
  box(M.dark, 2.8, 0.66, 2.0, 1.5, 1.32, 1.3); solid(2.8, 2, 1.5, 1.3, 1.6);
  box(M.metal, 2.8, 1.36, 2, 1.6, 0.08, 1.4);
  box(M.blue, 2.8, 1.48, 2, 1.2, 0.18, 0.9);
  for (const z of [1.7, 2, 2.3]) detailBox(M.light, 2.3, 1.59, z, 0.15, 0.04, 0.14);
  label('ROV TEST / 互动测试', '启动 / 暂停模型推进器', 2.8, 0.68, 2.68, 1.4, 0.44);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.45, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Drift robotics interaction marker'; marker.position.set(1.0, 0.015, 2.0); group.add(marker);
  for (const x of [-8.2, 8.3]) {
    box(M.white, x, 0.28, 6.1, 1, 0.56, 1); solid(x, 6.1, 1.2, 1.2, 1.7);
    detailCylinder(M.teal, x, 1.15, 6.1, 0.6, 1.2);
    detailBox(M.orange, x, 1.76, 6.1, 0.5, 0.08, 0.5);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'DRIFT workshop architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xd8fff3, 95, 25, 2); light.position.set(0, 5.6, 0); group.add(light);
  const layerColliders = [...structure, ...flightDetails].map(({ x, z, w, d, minY, maxY }) => ({
    minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY,
    cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building',
  }));
  return { group, colliders, layerColliders, width: 23, depth: 22.2, height: 25.6,
    shelters: structure.slice(0, 2).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 5 }] };
}

export function nearDriftConsole(position) {
  const x = DRIFT_ROBOTICS.x - position.x, z = DRIFT_ROBOTICS.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 1.0, z - 2.0) < 1.3;
}

export function createDriftActivity() {
  const group = new THREE.Group(); group.name = 'DRIFT ROV demonstration';
  group.position.set(DRIFT_ROBOTICS.x, 0, DRIFT_ROBOTICS.z); group.rotation.y = Math.PI;
  const rov = new THREE.Group(); rov.name = 'DRIFT inspection ROV'; rov.position.set(-5.7, 1.82, -3.8); group.add(rov);
  const box = (parent, material, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(BOX, material); mesh.position.set(x, y, z); mesh.scale.set(w, h, d); parent.add(mesh); return mesh;
  };
  const hull = new THREE.Mesh(SPHERE, M.teal); hull.scale.set(2.65, 0.7, 1.35); rov.add(hull);
  box(rov, M.blue, -0.1, 0.28, 0, 1.35, 0.3, 0.84);
  box(rov, M.dark, 0, -0.35, 0, 2.2, 0.12, 1.15);
  const frame = [];
  for (const z of [-0.67, 0.67]) frame.push([0, -0.29, z, 2.4, 0.08, 0.08]);
  for (const x of [-1.15, 1.15]) frame.push([x, -0.29, 0, 0.08, 0.08, 1.4]);
  for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) box(rov, M.metal, x, 0.0, z, 0.08, 0.7, 0.08);
  for (const z of [-0.3, 0.3]) {
    const lamp = new THREE.Mesh(SPHERE, M.light); lamp.position.set(1.25, 0.04, z); lamp.scale.set(0.22, 0.22, 0.22); rov.add(lamp);
  }
  const cameraHousing = new THREE.Mesh(CYLINDER, M.metal);
  cameraHousing.name = 'DRIFT ROV camera housing'; cameraHousing.position.set(1.34, 0.16, 0); cameraHousing.rotation.z = Math.PI / 2;
  cameraHousing.scale.set(0.32, 0.24, 0.32); rov.add(cameraHousing);
  const cameraLens = new THREE.Mesh(CYLINDER, M.black);
  cameraLens.name = 'DRIFT ROV camera lens'; cameraLens.position.set(1.48, 0.16, 0); cameraLens.rotation.z = Math.PI / 2;
  cameraLens.scale.set(0.235, 0.045, 0.235); rov.add(cameraLens);
  const cameraGlass = new THREE.Mesh(CYLINDER, M.blue);
  cameraGlass.position.set(1.505, 0.16, 0); cameraGlass.rotation.z = Math.PI / 2;
  cameraGlass.scale.set(0.16, 0.012, 0.16); rov.add(cameraGlass);
  box(rov, M.dark, 1.32, -0.13, 0, 0.26, 0.24, 0.34);
  box(rov, M.metal, 1.55, -0.25, 0, 0.4, 0.09, 0.09);
  for (const z of [-0.16, 0.16]) box(rov, M.orange, 1.79, -0.25, z, 0.3, 0.08, 0.08,);
  const rotors = [], housings = new THREE.InstancedMesh(DUCT, M.duct, 4), rims = new THREE.InstancedMesh(DUCT_RIM, M.metal, 8), guards = new THREE.InstancedMesh(BOX, M.metal, 8);
  housings.name = 'DRIFT ROV thruster housings'; rims.name = 'DRIFT ROV thruster rims'; guards.name = 'DRIFT ROV thruster guards';
  const piece = new THREE.Object3D(); let housingIndex = 0, rimIndex = 0, guardIndex = 0;
  for (const x of [-0.82, 0.82]) for (const z of [-0.86, 0.86]) {
    piece.position.set(x, 0, z); piece.scale.set(1, 1, 1); piece.updateMatrix(); housings.setMatrixAt(housingIndex++, piece.matrix);
    for (const side of [-1, 1]) {
      piece.position.set(x, 0, z + side * 0.15); piece.updateMatrix(); rims.setMatrixAt(rimIndex++, piece.matrix);
      piece.position.set(x, side * 0.18, z + 0.18); piece.scale.set(0.6, 0.025, 0.03); piece.updateMatrix(); guards.setMatrixAt(guardIndex++, piece.matrix);
      piece.scale.set(1, 1, 1);
    }
    frame.push([x, -0.04, Math.sign(z) * 0.72, 0.2, 0.12, 0.28]);
    const rotor = new THREE.Group(); rotor.name = 'DRIFT ROV thruster'; rotor.position.set(x, 0, z); rov.add(rotor);
    const blades = new THREE.InstancedMesh(BLADE, M.metal, 3); blades.name = 'DRIFT ROV thruster blades';
    for (let i = 0; i < 3; i += 1) {
      piece.position.set(0, 0, 0); piece.rotation.z = i * Math.PI * 2 / 3; piece.scale.set(1, 1, 1); piece.updateMatrix(); blades.setMatrixAt(i, piece.matrix);
    }
    piece.rotation.z = 0; blades.instanceMatrix.needsUpdate = true;
    const hub = new THREE.Mesh(SPHERE, M.orange); hub.scale.set(0.16, 0.16, 0.16); rotor.add(blades, hub); rotors.push(rotor);
  }
  housings.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = guards.instanceMatrix.needsUpdate = true;
  const frameMesh = new THREE.InstancedMesh(BOX, M.metal, frame.length);
  frameMesh.name = 'DRIFT ROV frame and thruster mounts';
  frame.forEach(([x, y, z, width, height, depth], i) => {
    piece.position.set(x, y, z); piece.scale.set(width, height, depth); piece.updateMatrix(); frameMesh.setMatrixAt(i, piece.matrix);
  });
  const fasteners = new THREE.InstancedMesh(CYLINDER, M.metal, 4); fasteners.name = 'DRIFT ROV hatch fasteners';
  let fastenerIndex = 0;
  for (const x of [-0.57, 0.37]) for (const z of [-0.31, 0.31]) {
    piece.position.set(x, 0.44, z); piece.scale.set(0.07, 0.035, 0.07); piece.updateMatrix(); fasteners.setMatrixAt(fastenerIndex++, piece.matrix);
  }
  frameMesh.instanceMatrix.needsUpdate = fasteners.instanceMatrix.needsUpdate = true;
  rov.add(housings, rims, guards, frameMesh, fasteners);
  let running = true; group.visible = false;
  return {
    group,
    hint(position) { return nearDriftConsole(position) ? '水下机器人推进器演示 · 按 E 或点击互动暂停 / 运行' : ''; },
    interact() { running = !running; return { message: running ? '机器人推进器演示继续运行' : '机器人推进器演示已暂停' }; },
    update(delta, visible) { group.visible = visible; if (visible && running) for (const rotor of rotors) rotor.rotation.z += delta * 2.2; },
  };
}
