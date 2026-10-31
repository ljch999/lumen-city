import * as THREE from 'three';
import { createVehicle } from './street.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  concrete: new THREE.MeshStandardMaterial({ color: 0x82928f, roughness: 0.88 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x465355, roughness: 0.94 }),
  paint: new THREE.MeshStandardMaterial({ color: 0xdce2d5, roughness: 0.84 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe3ba61, roughness: 0.82 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x2d4145, roughness: 0.52, metalness: 0.5 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x96a9a8, roughness: 0.38, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x87b5b4, transparent: true, opacity: 0.35, depthWrite: false, roughness: 0.26 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x294b60, roughness: 0.38, metalness: 0.42 }),
  light: new THREE.MeshStandardMaterial({ color: 0xc9f5e9, emissive: 0x7bdac8, emissiveIntensity: 0.35, roughness: 0.45 }),
};
let signMaterial;

const BASE = 0.05;
const UPPER = 2.8;
const RAMP_TOP = -6;
const RAMP_BOTTOM = 8;

export function terracedParkingGround(x, z) {
  if (Math.abs(x) > 15 || Math.abs(z) > 15) return null;
  if (x >= -12 && x <= 13 && z >= -14 && z <= RAMP_TOP) return UPPER;
  if (x >= -12 && x <= -4 && z >= RAMP_TOP && z <= RAMP_BOTTOM) {
    return BASE + (UPPER - BASE) * (RAMP_BOTTOM - z) / (RAMP_BOTTOM - RAMP_TOP);
  }
  return BASE;
}

export function setTerracedParkingLighting(night) {
  materials.light.emissiveIntensity = 0.35 + night * 1.2;
  if (signMaterial) signMaterial.emissiveIntensity = 0.16 + night * 0.75;
}

function makeSign(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('城市停车中心无法创建标识：Canvas 2D 不可用');
    ctx.fillStyle = '#183a3d'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#9be5d0'; ctx.fillRect(24, 25, 8, 142);
    ctx.font = 'bold 70px sans-serif'; ctx.fillText('P  /  CITY PARK', 58, 91);
    ctx.fillStyle = '#d4e6dd'; ctx.font = '28px sans-serif';
    ctx.fillText('PARKING  ·  EV CHARGING  ·  ROOFTOP', 61, 144);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.7 });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.25), signMaterial);
  sign.name = 'parking entrance sign';
  sign.position.set(4.8, 4.28, 13.91);
  group.add(sign);
}

export function createTerracedParking() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), dummy = new THREE.Object3D();
  group.name = 'terraced parking center';
  function box(material, x, y, z, width, height, depth, rotationX = 0) {
    if (!batches.has(material)) batches.set(material, []);
    dummy.position.set(x, y, z); dummy.rotation.set(rotationX, 0, 0); dummy.scale.set(width, height, depth);
    dummy.updateMatrix(); batches.get(material).push(dummy.matrix.clone());
  }
  function solid(x, z, width, depth, height, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
      kind, cameraMaxY: height, flightMaxY: height });
  }
  function column(x, z) {
    box(materials.concrete, x, 1.85, z, 0.42, 3.7, 0.42);
    box(materials.amber, x, 0.56, z, 0.46, 0.36, 0.46);
    solid(x, z, 0.46, 0.46, 3.7);
  }
  function rail(x, z, width, depth, y) {
    box(materials.concrete, x, y + 0.26, z, width, 0.52, depth);
    box(materials.metal, x, y + 1.12, z, width, 0.12, depth);
    const length = Math.max(width, depth), count = Math.ceil(length / 2.1);
    for (let i = 0; i <= count; i += 1) {
      const t = i / count - 0.5;
      box(materials.frame, x + (width > depth ? t * width : 0), y + 0.83,
        z + (depth > width ? t * depth : 0), 0.09, 0.65, 0.09);
    }
    solid(x, z, width, depth, y + 1.18);
  }

  box(materials.floor, 0, BASE / 2, 0, 30, BASE, 30);
  box(materials.concrete, 0.5, UPPER / 2, -10, 25, UPPER, 8);
  box(materials.floor, 0.5, UPPER - 0.025, -10, 25, 0.05, 8);
  const slope = Math.atan2(UPPER - BASE, RAMP_BOTTOM - RAMP_TOP);
  const length = Math.hypot(RAMP_BOTTOM - RAMP_TOP, UPPER - BASE);
  const rampGeometry = new THREE.BufferGeometry();
  rampGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -12, BASE, 8, -4, BASE, 8, -12, BASE, -6, -4, BASE, -6, -12, UPPER, -6, -4, UPPER, -6,
  ], 3));
  rampGeometry.setIndex([0, 1, 5, 0, 5, 4, 0, 4, 2, 1, 3, 5, 2, 4, 5, 2, 5, 3, 0, 2, 3, 0, 3, 1]);
  rampGeometry.computeVertexNormals();
  const ramp = new THREE.Mesh(rampGeometry, materials.floor);
  ramp.name = 'parking access ramp'; ramp.castShadow = true; ramp.receiveShadow = true; group.add(ramp);

  // Retaining walls keep the single-height ground model from crossing a level edge.
  rail(-12.15, -10, 0.3, 8, UPPER);
  rail(13.15, -10, 0.3, 8, UPPER);
  rail(0.5, -14.15, 25, 0.3, UPPER);
  rail(4.5, -5.85, 17.3, 0.3, UPPER);
  for (let z = -5.5; z < 8; z += 1.35) {
    const end = Math.min(8, z + 1.35), mid = (z + end) / 2;
    const y = BASE + (UPPER - BASE) * (RAMP_BOTTOM - mid) / (RAMP_BOTTOM - RAMP_TOP);
    for (const x of [-12.15, -3.85]) {
      box(materials.concrete, x, y / 2, mid, 0.3, y, end - z);
      box(materials.metal, x, y + 1.02, mid, 0.14, 0.12, end - z, slope);
      box(materials.frame, x, y + 0.65, mid, 0.1, 0.75, 0.1);
      solid(x, mid, 0.3, end - z, y + 1.2);
    }
  }

  // The lower canopy is separate from the reachable rooftop, so neither level overlaps.
  box(materials.concrete, 4.9, 3.58, 4, 16.8, 0.28, 19.6);
  box(materials.frame, 4.9, 3.78, 13.72, 17, 0.38, 0.3);
  box(materials.frame, 13.2, 3.78, 4, 0.3, 0.38, 19.5);
  for (const x of [-3.2, 13]) for (const z of [-5.2, 4.2, 13.2]) column(x, z);
  for (const z of [-2.5, 3, 8.5]) {
    box(materials.light, 4.8, 3.41, z, 11.8, 0.04, 0.12);
    box(materials.metal, 4.8, 3.33, z, 12.1, 0.08, 0.18);
  }
  for (const x of [-0.7, 2.1, 4.9, 7.7, 10.5]) for (const z of [-3, 0, 3, 6, 9, 12]) {
    box(materials.solar, x, 3.78, z, 2.55, 0.08, 2.75);
    box(materials.metal, x, 3.84, z, 2.58, 0.03, 0.04);
  }
  box(materials.frame, 12.65, 2.0, 4, 0.12, 2.4, 17.6);
  box(materials.glass, 12.72, 2, 4, 0.05, 2.25, 17.4);
  for (let z = -4; z <= 12; z += 2) box(materials.metal, 12.75, 2, z, 0.13, 2.6, 0.08);
  solid(12.72, 4, 0.2, 17.8, 3.25);

  for (let x = -0.4; x <= 10.8; x += 2.8) {
    box(materials.paint, x, UPPER + 0.012, -11.6, 0.08, 0.024, 4.8);
    box(materials.paint, x, BASE + 0.012, -3.2, 0.08, 0.024, 4.6);
  }
  for (const x of [-11.55, -4.45]) {
    box(materials.amber, x, (UPPER + BASE) / 2 + 0.024, 1, 0.1, 0.025, length, slope);
  }
  for (const z of [-5, -2, 1, 4, 7]) {
    const y = BASE + (UPPER - BASE) * (RAMP_BOTTOM - z) / (RAMP_BOTTOM - RAMP_TOP);
    box(materials.paint, -8, y + 0.02, z, 0.12, 0.024, 1.05, slope);
  }

  for (const x of [6.6, 9.4]) {
    box(materials.frame, x, 0.82, -5.55, 0.48, 1.55, 0.45);
    box(materials.light, x, 1.1, -5.3, 0.33, 0.42, 0.03);
    box(materials.metal, x + 0.21, 0.82, -5.45, 0.06, 0.9, 0.06);
    solid(x, -5.55, 0.48, 0.45, 1.6, 'prop');
  }
  for (const [x, y, z] of [[9.4, BASE, -2.9], [9.4, UPPER, -11.5]]) {
    const car = createVehicle();
    car.position.set(x, y, z);
    group.add(car);
    solid(x, z, 2.15, 4.2, y + 1.55, 'prop');
  }
  makeSign(group);

  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const light = new THREE.PointLight(0xc7f3dc, 55, 24, 2);
  light.name = 'parking canopy light';
  light.position.set(4.8, 3.1, 3.5); group.add(light);
  return {
    group, colliders, width: 30, depth: 30, height: 5.1,
    entrances: [{ axis: 'z', side: 1, offset: 14.8, width: 23 }],
    shelters: [{ x: 4.9, y: 1.86, z: 4, w: 16.8, h: 3.72, d: 19.6 }],
  };
}

export function createTerracedParkingProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [
    box('forecourt', 0, 0.025, 0, 30, 0.05, 30),
    box('neutral', 0.5, 1.4, -10, 25, 2.8, 8),
    box('roof', 4.9, 3.58, 4, 16.8, 0.28, 19.6),
    ...[-3.2, 13].flatMap((x) => [-5.2, 4.2, 13.2].map((z) => box('neutral', x, 1.85, z, 0.42, 3.7, 0.42))),
    box('innovationAccent', 4.8, 4.28, 13.9, 8.2, 1.25, 0.12),
  ];
}
