import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRealisticTree } from './realistic-trees.js';
import { prepareNarrowPropCameraMaterial } from './tree-camera-occlusion.js';

export const STREET_LAMP_HEIGHT = 6.2;
export const STREET_LAMP_LENS_HEIGHT = 5.998;

const materials = {
  concrete: new THREE.MeshStandardMaterial({ color: 0x879493, roughness: 0.9 }),
  paving: new THREE.MeshStandardMaterial({ color: 0x4b5e62, roughness: 0.82 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x263a46, metalness: 0.65, roughness: 0.4 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x182c36, metalness: 0.45, roughness: 0.45 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xa0b5b7, metalness: 0.75, roughness: 0.35 }),
  brightSilver: new THREE.MeshStandardMaterial({ color: 0xc5d5d1, metalness: 0.62, roughness: 0.32 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9c6948, roughness: 0.72 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xb57d52, roughness: 0.72 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x5a5144, roughness: 1 }),
  leavesDark: new THREE.MeshStandardMaterial({ color: 0x426c53, roughness: 0.9 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x547f5d, roughness: 0.88 }),
  leavesLight: new THREE.MeshStandardMaterial({ color: 0x658b69, roughness: 0.84 }),
  transitSeat: new THREE.MeshStandardMaterial({ color: 0x6c9b92, metalness: 0.2, roughness: 0.54 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x302e29, roughness: 1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8dc7ca, metalness: 0.18, roughness: 0.2, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }),
  screen: new THREE.MeshStandardMaterial({ color: 0x102e3a, emissive: 0x0a2630, emissiveIntensity: 0.65, roughness: 0.4 }),
  screenGlow: new THREE.MeshBasicMaterial({ color: 0x86e7e0 }),
  screenMuted: new THREE.MeshBasicMaterial({ color: 0x6aa5a5 }),
  lampGlow: new THREE.MeshBasicMaterial({ color: 0xffe8b2 }),
  redGlow: new THREE.MeshBasicMaterial({ color: 0xff5550 }),
  amber: new THREE.MeshBasicMaterial({ color: 0xe2b56a }),
  carPaint: new THREE.MeshStandardMaterial({ color: 0x9eb9ba, metalness: 0.7, roughness: 0.27 }),
  carGlass: new THREE.MeshStandardMaterial({ color: 0x355563, metalness: 0.42, roughness: 0.22 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x171d21, roughness: 0.92 }),
};

const prefabs = new Map();
const lampMaterials = Object.fromEntries(['concrete', 'graphite', 'silver', 'brightSilver'].map((name) => [name, materials[name].clone()]));
lampMaterials.lampGlow = new THREE.MeshStandardMaterial({ color: 0xb5beb8, emissive: 0xffcf95, emissiveIntensity: 0, roughness: 0.7 });
for (const material of Object.values(lampMaterials)) prepareNarrowPropCameraMaterial(material);

export function setStreetLampLighting(night) {
  lampMaterials.lampGlow.emissiveIntensity = night * 1.8;
}

function add(group, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  return mesh;
}

function box(group, material, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  return add(group, new THREE.BoxGeometry(w, h, d), material, x, y, z, rx, ry, rz);
}

function rounded(group, material, w, h, d, radius, x, y, z) {
  return add(group, new RoundedBoxGeometry(w, h, d, 1, radius), material, x, y, z);
}

function cylinder(group, material, bottom, top, height, x, y, z, rx = 0, rz = 0, segments = 12) {
  return add(group, new THREE.CylinderGeometry(top, bottom, height, segments), material, x, y, z, rx, 0, rz);
}

function branch(group, material, from, to, radiusFrom, radiusTo) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const mesh = add(group, new THREE.CylinderGeometry(radiusTo, radiusFrom, direction.length(), 8), material);
  mesh.position.copy(a.add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
}

function combine(group) {
  group.updateMatrixWorld(true);
  const grouped = new Map();
  group.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    if (!grouped.has(object.material)) grouped.set(object.material, []);
    grouped.get(object.material).push(geometry);
  });
  const result = new THREE.Group();
  for (const [material, pieces] of grouped) {
    const geometry = mergeGeometries(pieces);
    if (!geometry) throw new Error('street model: could not merge geometry');
    for (const piece of pieces) piece.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    result.add(mesh);
  }
  return result;
}

function prefab(name, make) {
  if (!prefabs.has(name)) {
    const object = combine(make());
    object.name = name;
    prefabs.set(name, object);
  }
  return prefabs.get(name).clone();
}

export function createStreetLamp() {
  return prefab('street-lamp', () => {
    const g = new THREE.Group();
    rounded(g, lampMaterials.concrete, 0.56, 0.18, 0.56, 0.035, 0, 0.09, 0);
    cylinder(g, lampMaterials.graphite, 0.2, 0.16, 0.38, 0, 0.37, 0);
    cylinder(g, lampMaterials.silver, 0.105, 0.065, 5.05, 0, 3.08, 0);
    cylinder(g, lampMaterials.graphite, 0.12, 0.12, 0.08, 0, 1.0, 0);
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 5.55, 0), new THREE.Vector3(0.03, 6.0, 0),
      new THREE.Vector3(0.55, 6.12, 0), new THREE.Vector3(1.25, 6.12, 0),
    );
    add(g, new THREE.TubeGeometry(curve, 20, 0.065, 8), lampMaterials.silver);
    rounded(g, lampMaterials.graphite, 1.1, 0.14, 0.38, 0.065, 1.48, 6.08, 0);
    rounded(g, lampMaterials.lampGlow, 0.88, 0.025, 0.27, 0.01, 1.49, STREET_LAMP_LENS_HEIGHT, 0);
    box(g, lampMaterials.brightSilver, 0.022, 0.55, 0.012, 0.101, 1.6, 0);
    return g;
  });
}

export function createTree() {
  return createRealisticTree('broadleaf');
}

export function createPalm() {
  return createRealisticTree('palm');
}

export function createBench() {
  return prefab('bench', () => {
    const g = new THREE.Group();
    for (const x of [-0.82, 0.82]) {
      rounded(g, materials.graphite, 0.12, 0.42, 0.48, 0.03, x, 0.23, 0);
      rounded(g, materials.graphite, 0.19, 0.055, 0.59, 0.025, x, 0.035, 0);
      box(g, materials.silver, 0.07, 0.57, 0.07, x, 0.72, -0.24, -0.12);
      box(g, materials.silver, 0.1, 0.06, 0.53, x, 0.44, 0);
    }
    for (let i = 0; i < 5; i++) {
      rounded(g, i % 2 ? materials.wood : materials.woodLight, 1.94, 0.065, 0.085, 0.02, 0, 0.495, -0.19 + i * 0.095);
    }
    for (let i = 0; i < 4; i++) {
      const y = 0.62 + i * 0.1;
      const z = -0.27 - i * 0.012;
      const slat = rounded(g, i % 2 ? materials.woodLight : materials.wood, 1.94, 0.075, 0.06, 0.02, 0, y, z);
      slat.rotation.x = -0.12;
    }
    return g;
  });
}

export function createPlanter() {
  return prefab('planter', () => {
    const g = new THREE.Group();
    rounded(g, materials.paving, 1.64, 0.59, 0.86, 0.06, 0, 0.315, 0);
    rounded(g, materials.concrete, 1.7, 0.11, 0.92, 0.035, 0, 0.61, 0);
    rounded(g, materials.soil, 1.5, 0.035, 0.72, 0.02, 0, 0.678, 0);
    for (let i = 0; i < 5; i++) {
      const x = -0.58 + i * 0.29;
      const height = 0.38 + (i % 3) * 0.07;
      branch(g, materials.leavesDark, [x, 0.68, 0], [x, 0.68 + height, 0], 0.025, 0.014);
      for (let j = 0; j < 5; j++) {
        const angle = j * Math.PI * 2 / 5 + i * 0.45;
        const leaf = add(g, new THREE.SphereGeometry(1, 10, 8), j % 2 ? materials.leaves : materials.leavesLight,
          x + Math.cos(angle) * 0.12, 0.77 + j * 0.045, Math.sin(angle) * 0.12);
        leaf.scale.set(0.06, 0.2, 0.1);
        leaf.rotation.set(0.5 * Math.sin(angle), -angle, 0.5 * Math.cos(angle));
      }
    }
    return g;
  });
}

function screenDisc(group, material, radius, x, y, z) {
  add(group, new THREE.CircleGeometry(radius, 20), material, x, y, z);
}

export function createKiosk() {
  return prefab('information-kiosk', () => {
    const g = new THREE.Group();
    rounded(g, materials.concrete, 1.12, 0.12, 0.68, 0.05, 0, 0.06, 0);
    rounded(g, materials.graphite, 0.83, 2.08, 0.28, 0.065, 0, 1.15, 0);
    box(g, materials.brightSilver, 0.035, 1.92, 0.295, -0.405, 1.16, 0);
    box(g, materials.brightSilver, 0.035, 1.92, 0.295, 0.405, 1.16, 0);
    rounded(g, materials.screen, 0.7, 1.43, 0.015, 0.025, 0, 1.47, 0.15);
    box(g, materials.screenMuted, 0.61, 0.012, 0.008, 0, 1.87, 0.162);
    screenDisc(g, materials.screenGlow, 0.105, -0.22, 1.95, 0.163);
    box(g, materials.screen, 0.022, 0.085, 0.01, -0.22, 1.94, 0.17);
    screenDisc(g, materials.screen, 0.012, -0.22, 2.0, 0.171);
    box(g, materials.screenGlow, 0.3, 0.027, 0.008, 0.085, 1.985, 0.163);
    box(g, materials.screenMuted, 0.2, 0.014, 0.008, 0.035, 1.93, 0.163);
    box(g, materials.screenGlow, 0.018, 0.52, 0.008, -0.18, 1.48, 0.164);
    box(g, materials.screenGlow, 0.35, 0.018, 0.008, -0.005, 1.31, 0.164);
    box(g, materials.screenGlow, 0.018, 0.25, 0.008, 0.17, 1.435, 0.164);
    for (const [x, y] of [[-0.18, 1.68], [-0.18, 1.49], [-0.18, 1.31], [0.17, 1.31], [0.17, 1.56]]) {
      screenDisc(g, materials.lampGlow, 0.026, x, y, 0.171);
    }
    box(g, materials.screenMuted, 0.35, 0.012, 0.008, 0.05, 1.13, 0.164);
    box(g, materials.screenMuted, 0.23, 0.012, 0.008, -0.01, 1.09, 0.164);
    rounded(g, materials.dark, 0.55, 0.26, 0.014, 0.025, 0, 0.54, 0.15);
    box(g, materials.silver, 0.23, 0.02, 0.015, 0, 0.56, 0.163);
    box(g, materials.dark, 0.56, 1.56, 0.015, 0, 1.25, -0.15);
    box(g, materials.silver, 0.3, 0.015, 0.01, 0, 0.65, -0.161);
    return g;
  });
}

export function createTransitStop() {
  return prefab('transit-stop', () => {
    const g = new THREE.Group();
    rounded(g, materials.concrete, 4.85, 0.12, 1.95, 0.04, 0, 0.06, 0);
    box(g, materials.paving, 4.58, 0.012, 0.024, 0, 0.127, 0.82);
    for (let i = 0; i < 9; i++) {
      box(g, materials.brightSilver, 0.035, 0.014, 0.17, 1.08 + i * 0.105, 0.132, 0.68);
    }
    for (const x of [-2.2, 2.2]) {
      for (const z of [-0.73, 0.73]) {
        rounded(g, materials.graphite, 0.12, 2.76, 0.12, 0.025, x, 1.44, z);
        rounded(g, materials.silver, 0.23, 0.06, 0.23, 0.025, x, 0.15, z);
      }
      box(g, materials.silver, 0.055, 0.055, 1.46, x, 2.71, 0);
      box(g, materials.graphite, 0.08, 2.36, 0.08, x, 1.48, -0.84);
    }
    rounded(g, materials.graphite, 4.72, 0.13, 1.84, 0.05, 0, 2.84, 0);
    rounded(g, materials.brightSilver, 4.57, 0.04, 1.7, 0.02, 0, 2.925, 0);
    box(g, materials.graphite, 4.45, 0.09, 0.1, 0, 2.76, -0.84);
    box(g, materials.screenMuted, 4.48, 0.025, 0.02, 0, 2.84, 0.927);
    for (const x of [-1.35, 0, 1.35]) box(g, materials.silver, 0.045, 0.035, 1.52, x, 2.755, 0);
    box(g, materials.lampGlow, 3.5, 0.025, 0.09, 0, 2.745, 0.55);
    box(g, materials.lampGlow, 3.5, 0.025, 0.09, 0, 2.745, -0.53);
    box(g, materials.glass, 4.25, 2.26, 0.045, 0, 1.35, -0.73);
    box(g, materials.silver, 4.35, 0.055, 0.07, 0, 0.31, -0.73);
    box(g, materials.silver, 4.35, 0.055, 0.07, 0, 2.43, -0.73);
    for (const x of [-1.42, 0, 1.42]) box(g, materials.silver, 0.045, 2.2, 0.07, x, 1.36, -0.73);
    for (const x of [-2.2, 2.2]) {
      box(g, materials.glass, 0.04, 2.26, 1.35, x, 1.35, 0);
      box(g, materials.silver, 0.07, 0.055, 1.4, x, 2.43, 0);
      box(g, materials.silver, 0.07, 0.055, 1.4, x, 0.31, 0);
      box(g, materials.silver, 0.07, 2.2, 0.045, x, 1.36, 0);
    }
    rounded(g, materials.dark, 4.12, 0.44, 0.1, 0.03, 0, 2.42, 0.76);
    rounded(g, materials.dark, 0.94, 1.37, 0.075, 0.025, 1.45, 1.23, -0.74);
    for (const x of [-0.83, 0.83]) {
      rounded(g, materials.graphite, 0.12, 0.46, 0.4, 0.025, x, 0.36, -0.2);
      rounded(g, materials.silver, 0.22, 0.045, 0.48, 0.02, x, 0.14, -0.2);
      box(g, materials.silver, 0.1, 0.06, 0.48, x, 0.55, -0.2);
      box(g, materials.silver, 0.055, 0.25, 0.055, x, 0.72, -0.4);
      rounded(g, materials.graphite, 0.07, 0.055, 0.42, 0.02, x, 0.85, -0.22);
    }
    for (const x of [-0.63, 0, 0.63]) {
      rounded(g, materials.transitSeat, 0.59, 0.1, 0.5, 0.04, x, 0.61, -0.2);
      rounded(g, materials.transitSeat, 0.59, 0.48, 0.09, 0.04, x, 0.88, -0.465);
      box(g, materials.silver, 0.52, 0.025, 0.015, x, 0.92, -0.414);
    }
    g.rotation.y = Math.PI;
    return g;
  });
}

function profileGeometry(shape, width, bevel = 0.04) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, curveSegments: 10, steps: 1,
  });
  geometry.translate(0, 0, -width / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

export function createVehicle() {
  return prefab('electric-city-car', () => {
    const g = new THREE.Group();
    const body = new THREE.Shape();
    body.moveTo(-2.03, 0.36);
    body.bezierCurveTo(-2.05, 0.66, -1.98, 0.82, -1.63, 0.86);
    body.lineTo(-1.05, 0.91);
    body.lineTo(1.38, 0.91);
    body.bezierCurveTo(1.82, 0.89, 2.03, 0.76, 2.05, 0.55);
    body.lineTo(2.05, 0.36);
    body.quadraticCurveTo(1.95, 0.27, 1.75, 0.27);
    body.lineTo(-1.8, 0.27);
    body.quadraticCurveTo(-2.03, 0.27, -2.03, 0.36);
    add(g, profileGeometry(body, 1.73, 0.055), materials.carPaint);
    const cabin = new THREE.Shape();
    cabin.moveTo(-1.05, 0.91);
    cabin.lineTo(-0.57, 1.39);
    cabin.quadraticCurveTo(-0.48, 1.46, -0.35, 1.46);
    cabin.lineTo(0.55, 1.46);
    cabin.quadraticCurveTo(0.68, 1.45, 0.77, 1.37);
    cabin.lineTo(1.35, 0.91);
    cabin.closePath();
    add(g, profileGeometry(cabin, 1.56, 0.025), materials.carGlass);
    rounded(g, materials.carPaint, 1.59, 0.07, 1.04, 0.03, 0, 1.465, -0.08);
    box(g, materials.dark, 1.64, 0.18, 3.62, 0, 0.3, 0);
    for (const x of [-1, 1]) {
      for (const z of [-1.25, 1.25]) {
        cylinder(g, materials.rubber, 0.37, 0.37, 0.25, x * 0.9, 0.37, z, 0, Math.PI / 2, 24);
        cylinder(g, materials.silver, 0.225, 0.225, 0.026, x * 1.035, 0.37, z, 0, Math.PI / 2, 20);
        cylinder(g, materials.dark, 0.17, 0.17, 0.02, x * 1.055, 0.37, z, 0, Math.PI / 2, 20);
        cylinder(g, materials.brightSilver, 0.045, 0.045, 0.026, x * 1.069, 0.37, z, 0, Math.PI / 2, 16);
        for (let i = 0; i < 5; i++) {
          const angle = i * Math.PI * 2 / 5;
          box(g, materials.brightSilver, 0.018, 0.035, 0.16,
            x * 1.069, 0.37 - Math.sin(angle) * 0.075, z + Math.cos(angle) * 0.075, angle);
        }
        add(g, new THREE.TorusGeometry(0.385, 0.025, 8, 24, Math.PI), materials.graphite,
          x * 0.928, 0.37, z, 0, Math.PI / 2);
      }
      box(g, materials.silver, 0.025, 0.4, 0.04, x * 0.812, 1.15, 0.04, -0.04);
      box(g, materials.graphite, 0.018, 0.4, 0.014, x * 0.928, 0.62, 0.02);
      box(g, materials.silver, 0.018, 0.018, 2.16, x * 0.928, 0.42, 0);
      rounded(g, materials.brightSilver, 0.035, 0.025, 0.18, 0.012, x * 0.941, 0.78, 0.35);
      rounded(g, materials.carPaint, 0.18, 0.1, 0.27, 0.035, x * 0.91, 1.02, 0.73);
    }
    rounded(g, materials.graphite, 1.45, 0.12, 0.06, 0.025, 0, 0.53, 2.08);
    rounded(g, materials.lampGlow, 0.48, 0.065, 0.035, 0.018, -0.54, 0.72, 2.09);
    rounded(g, materials.lampGlow, 0.48, 0.065, 0.035, 0.018, 0.54, 0.72, 2.09);
    box(g, materials.lampGlow, 0.55, 0.025, 0.03, 0, 0.725, 2.1);
    rounded(g, materials.graphite, 1.45, 0.11, 0.06, 0.025, 0, 0.51, -2.09);
    rounded(g, materials.redGlow, 1.42, 0.055, 0.035, 0.018, 0, 0.73, -2.1);
    box(g, materials.brightSilver, 0.42, 0.1, 0.02, 0, 0.5, -2.13);
    g.rotation.y = Math.PI;
    return g;
  });
}
