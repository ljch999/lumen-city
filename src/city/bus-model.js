import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createTrafficDriver } from './vehicle-driver.js';

export const BUS_AXLES = { front: -4.8, rear: 3.45 };
export const BUS_WHEEL_RADIUS = 0.5;

const metal = new THREE.MeshStandardMaterial({ color: 0xb6cbc7, metalness: 0.55, roughness: 0.36 });
const body = new THREE.MeshStandardMaterial({ color: 0xe6efeb, metalness: 0.3, roughness: 0.45 });
const accent = new THREE.MeshStandardMaterial({ color: 0x238c87, metalness: 0.25, roughness: 0.46 });
const dark = new THREE.MeshStandardMaterial({ color: 0x263c42, metalness: 0.2, roughness: 0.65 });
const glass = new THREE.MeshStandardMaterial({ color: 0x92b7ba, metalness: 0.1, roughness: 0.25, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
const seat = new THREE.MeshStandardMaterial({ color: 0x416e76, roughness: 0.85 });
const upholstery = new THREE.MeshStandardMaterial({ color: 0x729b9a, roughness: 0.9 });
const safety = new THREE.MeshStandardMaterial({ color: 0xe1bb5e, metalness: 0.1, roughness: 0.62 });
const uniform = new THREE.MeshStandardMaterial({ color: 0x31545a, roughness: 0.85 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x1b2427, roughness: 0.95 });
const headlight = new THREE.MeshStandardMaterial({ color: 0xffeed0, emissive: 0x8a733f, emissiveIntensity: 0.75 });
const taillight = new THREE.MeshStandardMaterial({ color: 0xd74635, emissive: 0xb40000, emissiveIntensity: 0.55 });
headlight.userData.busLamp = 'head';
taillight.userData.busLamp = 'tail';
const cabinLight = new THREE.MeshStandardMaterial({ color: 0xfff1d3, emissive: 0xffd69c, emissiveIntensity: 1.1 });
const box = new THREE.BoxGeometry(1, 1, 1);
const wheelBolt = new THREE.CylinderGeometry(0.025, 0.025, 0.02, 8);

function batch(group, parts) {
  const merged = new Map();
  for (const { material, position, scale } of parts) {
    const geometry = box.clone();
    geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion(), new THREE.Vector3(...scale)));
    if (!merged.has(material)) merged.set(material, []);
    merged.get(material).push(geometry);
  }
  for (const [material, pieces] of merged) {
    const geometry = mergeGeometries(pieces);
    if (!geometry) throw new Error('城市公交模型无法合并');
    for (const piece of pieces) piece.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function serviceDisplay(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('城市公交线路屏幕无法创建');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  let previous = null;
  return { texture, update(...lines) {
    const key = lines.join('\n');
    if (key === previous) return;
    previous = key;
    draw(context, ...lines);
    texture.needsUpdate = true;
  } };
}

function makeWheel(x, z, front) {
  const steering = new THREE.Group();
  steering.position.set(x, BUS_WHEEL_RADIUS, z);
  const spin = new THREE.Group();
  steering.add(spin);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(BUS_WHEEL_RADIUS, BUS_WHEEL_RADIUS, 0.25, 20), rubber);
  tire.rotation.z = Math.PI / 2;
  spin.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.26, 20), metal);
  hub.rotation.z = Math.PI / 2;
  spin.add(hub);
  for (const angle of [0, Math.PI / 2]) {
    const spoke = new THREE.Mesh(box, dark);
    spoke.position.x = x < 0 ? -0.137 : 0.137;
    spoke.rotation.x = angle;
    spoke.scale.set(0.025, 0.42, 0.045);
    spin.add(spoke);
  }
  const bolts = new THREE.InstancedMesh(wheelBolt, dark, 6), transform = new THREE.Object3D();
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3;
    transform.position.set(x < 0 ? -0.145 : 0.145, Math.cos(angle) * 0.2, Math.sin(angle) * 0.2);
    transform.rotation.z = Math.PI / 2;
    transform.updateMatrix();
    bolts.setMatrixAt(index, transform.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  spin.add(bolts);
  return { steering, spin, front };
}

export function createBusModel() {
  const group = new THREE.Group();
  group.name = 'Lumen city bus';
  const parts = [];
  const add = (material, x, y, z, w, h, d) => parts.push({ material, position: [x, y, z], scale: [w, h, d] });
  const doorGaps = [[-4.2, -2.6], [0.6, 2.2]];
  const wheelGaps = Object.values(BUS_AXLES).map((z) => [z - 0.58, z + 0.58]);
  function addSpans(material, y, h, left, right, length, gaps) {
    let start = -length / 2;
    const end = length / 2;
    for (const [a, b] of gaps.slice().sort((p, q) => p[0] - q[0])) {
      if (a > start) add(material, (left + right) / 2, y, (start + Math.min(a, end)) / 2, right - left, h, Math.min(a, end) - start);
      start = Math.max(start, b);
      if (start >= end) return;
    }
    if (start < end) add(material, (left + right) / 2, y, (start + end) / 2, right - left, h, end - start);
  }
  function lower(material, y, h, width, length) {
    const left = -width / 2, right = width / 2, opening = 0.15;
    const bottom = y - h / 2, top = y + h / 2, archTop = 1.04;
    if (bottom < archTop && top > archTop) {
      lower(material, (bottom + archTop) / 2, archTop - bottom, width, length);
      lower(material, (archTop + top) / 2, top - archTop, width, length);
    } else if (top <= archTop) {
      add(material, (opening - 1) / 2, y, 0, opening + 1, h, length);
      addSpans(material, y, h, left, -1, length, wheelGaps);
      addSpans(material, y, h, opening, 1, length, doorGaps);
      addSpans(material, y, h, 1, right, length, doorGaps.concat(wheelGaps));
    } else {
      add(material, (left + opening) / 2, y, 0, opening - left, h, length);
      addSpans(material, y, h, opening, right, length, doorGaps);
    }
  }
  lower(dark, 0.5, 0.55, 2.25, 10.5);
  lower(body, 0.94, 0.65, 2.42, 10.85);
  lower(dark, 1.3, 0.1, 2.3, 10.65);
  add(body, 0, 3.55, 0, 2.45, 0.18, 10.85);
  add(accent, 0, 3.67, 0, 2.16, 0.06, 9.8);
  for (const side of [-1, 1]) add(cabinLight, side * 0.48, 3.445, 0, 0.1, 0.025, 8.8);
  for (const side of [-1, 1]) {
    addSpans(accent, 0.98, 0.22, side * 1.225 - 0.0175, side * 1.225 + 0.0175, 10.6,
      side > 0 ? doorGaps.concat(wheelGaps) : wheelGaps);
    add(body, side * 1.2, 3.31, 0, 0.09, 0.32, 10.7);
    const pillars = side < 0 ? [-5.3, -4.4, -2.3, -0.4, 1.6, 3.5, 5.3] : [-5.3, -4.2, -2.6, 0.6, 2.2, 3.5, 5.3];
    for (const z of pillars) add(dark, side * 1.22, 2.27, z, 0.09, 2.0, 0.075);
    const windows = side < 0 ? [[-3.4, 1.76], [-1.35, 1.76], [0.6, 1.76], [2.55, 1.76], [4.4, 1.76]] : [[-4.75, 1.05], [-1, 3.1], [3.75, 3]];
    for (const [z, width] of windows) add(glass, side * 1.22, 2.27, z, 0.04, 1.9, width);
    for (const z of side < 0 ? [-3.4, -1.35, 0.6, 2.55, 4.4] : [-1.35, 3.2, 4.4]) {
      add(seat, side * 0.78, 1.8, z, 0.65, 0.13, 0.9);
      add(seat, side * 0.78, 2.24, z + 0.4, 0.65, 0.76, 0.12);
      add(metal, side * 0.78, 1.55, z, 0.1, 0.4, 0.1);
      add(upholstery, side * 0.78, 1.876, z - 0.02, 0.54, 0.025, 0.74);
      add(upholstery, side * 0.78, 2.25, z + 0.325, 0.51, 0.58, 0.025);
      add(upholstery, side * 0.78, 2.25, z + 0.475, 0.51, 0.58, 0.025);
    }
    add(metal, side * 0.78, 3.27, 0, 0.06, 0.06, 9.9);
    for (const z of [-4, -2, 0, 2, 4]) add(metal, side * 0.78, 3.03, z, 0.06, 0.5, 0.06);
    for (const z of [-3.3, -1.7, -0.1, 1.5, 3.1]) add(safety, side * 0.78, 3.14, z, 0.035, 0.22, 0.035);
    for (const z of side < 0 ? [-4.15, -2.3, -0.4, 1.6, 4.4] : [-1.5, 3.75]) {
      add(dark, side * 1.221, 0.76, z, 0.012, 0.34, 0.018);
    }
  }
  add(glass, 0, 2.22, -5.46, 2.24, 1.94, 0.06);
  add(dark, 0, 2.22, -5.5, 0.08, 1.94, 0.035);
  add(glass, 0, 2.29, 5.46, 2.15, 1.79, 0.06);
  add(body, 0, 1.08, -5.45, 2.45, 0.58, 0.1);
  add(body, 0, 1.08, 5.45, 2.45, 0.58, 0.1);
  for (const side of [-1, 1]) {
    add(headlight, side * 0.87, 0.78, -5.52, 0.52, 0.17, 0.06);
    add(taillight, side * 0.96, 0.87, 5.52, 0.24, 0.38, 0.06);
    add(dark, side * 1.29, 2.2, -4.8, 0.16, 0.38, 0.42);
    add(metal, side * 1.375, 2.2, -4.8, 0.016, 0.29, 0.31);
    add(dark, side * 0.49, 1.43, -5.505, 0.83, 0.035, 0.035);
    add(dark, side * 0.87, 0.78, -5.505, 0.62, 0.25, 0.02);
  }
  add(dark, 0, 1.03, -5.51, 1.12, 0.25, 0.025);
  add(dark, 0, 1.05, 5.51, 1.13, 0.25, 0.025);
  for (const y of [0.97, 1.02, 1.07, 1.12]) {
    add(metal, 0, y, -5.528, 0.94, 0.012, 0.012);
    add(metal, 0, y, 5.528, 0.94, 0.012, 0.012);
  }
  add(body, 0, 0.72, 5.54, 0.52, 0.15, 0.02);
  add(dark, 0, 0.72, 5.552, 0.4, 0.055, 0.006);
  add(dark, 0, 0.55, -5.52, 2.4, 0.12, 0.12);
  add(dark, 0, 0.55, 5.52, 2.4, 0.12, 0.12);
  add(metal, 0, 3.73, 1.5, 1.6, 0.12, 2.8);
  for (const z of [0.5, 0.8, 1.1, 1.4, 1.7, 2, 2.3, 2.6]) add(dark, 0, 3.795, z, 1.32, 0.018, 0.045);
  add(dark, 0, 1.6, -5.0, 2.15, 0.18, 0.72);
  add(metal, -0.14, 1.7, -4.82, 0.52, 0.04, 0.34);
  add(accent, -0.14, 1.727, -4.82, 0.39, 0.018, 0.22);
  add(safety, 0.99, 2.04, -4.55, 0.07, 1.12, 0.07);
  add(dark, 0.89, 1.98, -4.54, 0.25, 0.31, 0.16);
  add(accent, 0.755, 2.01, -4.54, 0.018, 0.18, 0.11);
  add(seat, -0.72, 1.63, -4.0, 0.68, 0.18, 0.8);
  add(uniform, -0.72, 1.65, -4.42, 0.42, 0.18, 0.6);
  batch(group, parts);
  const handholds = new THREE.InstancedMesh(new THREE.TorusGeometry(0.13, 0.018, 6, 16), safety, 10);
  const handholdMatrix = new THREE.Matrix4();
  let handhold = 0;
  for (const side of [-1, 1]) for (const z of [-3.3, -1.7, -0.1, 1.5, 3.1]) {
    handholds.setMatrixAt(handhold++, handholdMatrix.makeTranslation(side * 0.78, 2.91, z));
  }
  handholds.instanceMatrix.needsUpdate = true;
  group.add(handholds);
  for (const z of [-3.4, 1.4]) {
    const ramp = new THREE.Mesh(box, dark);
    ramp.position.set(0.725, 0.675, z);
    ramp.scale.set(Math.hypot(1.15, 1.35), 0.08, 1.46);
    ramp.rotation.z = -Math.atan2(1.35, 1.15);
    ramp.receiveShadow = true;
    group.add(ramp);
  }
  for (const z of [-2.2, 2.2]) {
    const lamp = new THREE.PointLight(0xffe7bb, 0.7, 7);
    lamp.position.set(0, 2.9, z);
    group.add(lamp);
  }
  const doors = [];
  for (const z of [-3.4, 1.4]) for (const side of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(1.25, 0, z + side * 0.4);
    const lowerPanel = new THREE.Mesh(box, body);
    lowerPanel.position.set(0, 0.75, 0);
    lowerPanel.scale.set(0.06, 1.2, 0.8);
    leaf.add(lowerPanel);
    const stripe = new THREE.Mesh(box, accent);
    stripe.position.set(0.043, 0.98, 0);
    stripe.scale.set(0.025, 0.22, 0.8);
    leaf.add(stripe);
    for (const [y, zOffset, height, width] of [[1.5, 0, 0.34, 0.8], [3.12, 0, 0.06, 0.8], [2.25, -0.37, 1.7, 0.06], [2.25, 0.37, 1.7, 0.06]]) {
      const frame = new THREE.Mesh(box, dark);
      frame.position.set(0, y, zOffset);
      frame.scale.set(0.06, height, width);
      leaf.add(frame);
    }
    const window = new THREE.Mesh(box, glass);
    window.position.set(0.04, 2.35, 0);
    window.scale.set(0.035, 1.34, 0.7);
    leaf.add(window);
    const sill = new THREE.Mesh(box, metal);
    sill.position.set(0.06, 1.42, 0);
    sill.scale.set(0.04, 0.1, 0.7);
    leaf.add(sill);
    group.add(leaf);
    doors.push({ leaf, z, side });
  }
  const driver = createTrafficDriver();
  driver.name = 'bus driver';
  driver.position.set(-0.108, 0.123, -4.094);
  driver.scale.setScalar(1.8);
  group.add(driver);
  const destinationDisplay = serviceDisplay(512, 100, (context, direction, destination) => {
    context.fillStyle = '#14282d'; context.fillRect(0, 0, 512, 100);
    context.fillStyle = '#f9c86e'; context.font = 'bold 56px sans-serif'; context.fillText('C1', 18, 69);
    context.font = 'bold 35px sans-serif'; context.fillText(`${direction}  ${destination}`, 127, 65);
  });
  destinationDisplay.update('', '城市公交');
  const routeMaterial = new THREE.MeshBasicMaterial({ map: destinationDisplay.texture, side: THREE.DoubleSide });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.38), routeMaterial);
  screen.name = 'bus destination display';
  screen.position.set(0, 3.28, -5.53);
  screen.rotation.y = Math.PI;
  group.add(screen);
  for (const side of [-1, 1]) {
    const sideScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.22), routeMaterial);
    sideScreen.name = 'bus side destination display';
    sideScreen.position.set(side * 1.251, 3.3, -0.5);
    sideScreen.rotation.y = side * Math.PI / 2;
    group.add(sideScreen);
  }
  const onboardDisplay = serviceDisplay(768, 160, (context, status) => {
    context.fillStyle = '#193a40'; context.fillRect(0, 0, 768, 160);
    context.fillStyle = '#b2e8d8'; context.font = 'bold 38px sans-serif';
    context.fillText(`C1  /  ${status}`, 24, 54);
    context.fillStyle = '#fff2d5'; context.font = '30px sans-serif';
    context.fillText('北城东站  ·  中央东区  ·  河南区', 24, 117);
  });
  onboardDisplay.update('线路运行中');
  const insideScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.38), new THREE.MeshBasicMaterial({ map: onboardDisplay.texture }));
  insideScreen.name = 'bus onboard station display';
  insideScreen.position.set(0, 3.28, -5.36);
  group.add(insideScreen);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x172b30, transparent: true, opacity: 0.2, depthWrite: false }));
  shadow.position.y = 0.025;
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 5.25, 1);
  group.add(shadow);
  const wheels = [];
  const archGeometry = new THREE.TorusGeometry(0.55, 0.035, 8, 24, Math.PI);
  for (const z of Object.values(BUS_AXLES)) for (const x of [-1.15, 1.15]) {
    const wheel = makeWheel(x, z, z < 0);
    wheels.push(wheel);
    group.add(wheel.steering);
    const arch = new THREE.Mesh(archGeometry, dark);
    arch.position.set(Math.sign(x) * 1.225, BUS_WHEEL_RADIUS, z);
    arch.rotation.y = Math.PI / 2;
    group.add(arch);
  }
  return {
    group, wheels,
    setService(direction, destination, status) {
      destinationDisplay.update(direction > 0 ? '南行' : '北行', destination);
      onboardDisplay.update(status);
    },
    setDoors(openness) {
      const angle = openness * Math.PI / 2;
      for (const { leaf, z, side } of doors) {
        leaf.position.set(1.25 - 0.4 * Math.sin(angle), 0, z + side * (0.4 + 0.37 * (1 - Math.cos(angle))));
        leaf.rotation.y = side * angle;
      }
    },
  };
}
