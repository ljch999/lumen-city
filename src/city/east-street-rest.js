import * as THREE from 'three';
import { createBench } from './street.js';

export const EAST_STREET_REST = { bench: { x: 167, z: 799 }, bin: { x: 169.5, z: 799 } };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  frame: new THREE.MeshStandardMaterial({ color: 0x31474a, metalness: 0.55, roughness: 0.48 }),
  panel: new THREE.MeshStandardMaterial({ color: 0xc6d5cf, metalness: 0.32, roughness: 0.58 }),
  lid: new THREE.MeshStandardMaterial({ color: 0x728883, metalness: 0.5, roughness: 0.48 }),
};

function box(parent, material, name, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
}

function label(text, color) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('分类垃圾桶无法创建标签画布');
  ctx.fillStyle = color; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f7fbf6'; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(text, 128, 79);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createEastStreetRest() {
  const group = new THREE.Group(); group.name = 'MESH street rest area';
  const bench = createBench(); bench.name = 'street resting bench';
  bench.position.set(EAST_STREET_REST.bench.x, -0.0325, EAST_STREET_REST.bench.z); group.add(bench);
  const bin = new THREE.Group(); bin.name = 'three compartment street bin';
  bin.position.set(EAST_STREET_REST.bin.x, -0.025, EAST_STREET_REST.bin.z); group.add(bin);
  box(bin, materials.frame, 'bin footing', 0, 0.055, 0, 1.34, 0.11, 0.58);
  const labels = [['可回收', '#407d94'], ['厨余', '#5c856b'], ['其他', '#68716e']];
  labels.forEach(([text, color], index) => {
    const x = (index - 1) * 0.44;
    const compartment = new THREE.Group(); compartment.name = 'bin compartment'; compartment.position.x = x; bin.add(compartment);
    box(compartment, materials.panel, 'bin bottom', 0, 0.115, 0, 0.41, 0.03, 0.54);
    for (const dx of [-0.19, 0.19]) box(compartment, materials.panel, 'bin side', dx, 0.52, 0, 0.03, 0.84, 0.54);
    for (const dz of [-0.255, 0.255]) box(compartment, materials.panel, 'bin wall', 0, 0.52, dz, 0.35, 0.84, 0.03);
    const lid = new THREE.Group(); lid.name = 'bin lid'; lid.position.x = x; bin.add(lid);
    for (const dx of [-0.1625, 0.1625]) box(lid, materials.lid, 'lid side', dx, 0.97, 0, 0.105, 0.06, 0.58);
    for (const dz of [-0.17, 0.17]) box(lid, materials.lid, 'lid rim', 0, 0.97, dz, 0.22, 0.06, 0.24);
    box(bin, materials.frame, 'bin door seam', x, 0.20, 0.273, 0.32, 0.012, 0.008);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), label(text, color));
    sign.name = 'bin category'; sign.position.set(x, 0.70, 0.272); bin.add(sign);
  });
  const colliders = [
    { minX: 166, maxX: 168, minZ: 798.65, maxZ: 799.35, kind: 'street-furniture', walkMaxY: 1.02, cameraMaxY: 1.02, flightMaxY: 1.02, flightSweep: true },
    { minX: 168.83, maxX: 170.17, minZ: 798.71, maxZ: 799.29, kind: 'street-furniture', walkMaxY: 0.985, cameraMaxY: 0.985, flightMaxY: 0.985, flightSweep: true },
  ];
  return { group, colliders };
}
