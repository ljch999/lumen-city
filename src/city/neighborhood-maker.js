import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export function createNeighborhoodMaker(record) {
  const group = new THREE.Group();
  group.name = 'neighborhood maker printer';
  group.position.set(record.x, 0, record.z);
  group.rotation.y = record.rotation;
  group.scale.set(record.scaleX, record.scaleY, record.scaleZ);
  const dark = new THREE.MeshStandardMaterial({ color: 0x30464c, roughness: 0.65, metalness: 0.25 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xa8bcb7, roughness: 0.4, metalness: 0.65 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x65d5c5, emissive: 0x267b70, emissiveIntensity: 0.25, roughness: 0.55 });
  const output = new THREE.MeshStandardMaterial({ color: 0xd6ad71, roughness: 0.6 });
  function box(material, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z); group.add(mesh); return mesh;
  }
  const x = 3.9, z = -8.8;
  box(dark, x, 1.47, z, 1.65, 0.16, 1.2);
  box(metal, x, 1.58, z, 1.32, 0.06, 0.88);
  for (const dx of [-0.72, 0.72]) for (const dz of [-0.48, 0.48]) box(metal, x + dx, 2.15, z + dz, 0.08, 1.32, 0.08);
  for (const dz of [-0.48, 0.48]) box(metal, x, 2.81, z + dz, 1.55, 0.08, 0.08);
  for (const dx of [-0.72, 0.72]) box(metal, x + dx, 2.81, z, 0.08, 0.08, 1.04);
  const head = box(dark, x, 1.82, z, 0.28, 0.23, 0.28);
  head.name = 'maker printer nozzle';
  const vase = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.1, 0), new THREE.Vector2(0.25, 0.08), new THREE.Vector2(0.28, 0.23),
    new THREE.Vector2(0.18, 0.5), new THREE.Vector2(0.19, 0.65), new THREE.Vector2(0.23, 0.7),
  ], 28), output);
  vase.name = 'maker printed vase'; vase.position.set(x, 1.61, z); group.add(vase);
  box(dark, x + 1.05, 1.8, z + 0.39, 0.38, 0.4, 0.1);
  const bar = box(teal, x + 1.05, 1.81, z + 0.45, 0.28, 0.05, 0.025);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 32).rotateX(-Math.PI / 2), teal);
  mark.position.set(6.8, 0.08, -6.8); group.add(mark);
  let progress = 1, printing = false, armed = true, previous = false, previousPosition = null;
  const direction = record.rotation === 0 ? 1 : -1;
  function nearby(position) {
    const x = direction * (position.x - record.x) / record.scaleX;
    const z = direction * (position.z - record.z) / record.scaleZ;
    return Math.abs(position.y / record.scaleY - PLAYER_EYE_HEIGHT) < 0.8 && x > 6.1 && x < 8.2 && z > -7.6 && z < -5.4;
  }
  function show() {
    vase.scale.y = Math.max(0.02, progress);
    head.position.y = 1.8 + progress * 0.7;
    head.position.x = x + (printing ? Math.sin(progress * 74) * 0.32 : 0);
    bar.scale.x = Math.max(0.02, progress);
  }
  show();
  return {
    group,
    hint(position) {
      if (!nearby(position)) return '';
      return printing ? `创客工作室：正在打印花器 ${Math.round(progress * 100)}%` : '创客工作室：花器已完成，退开后可重新制作';
    },
    update(delta, position, visible, walking) {
      group.visible = visible;
      if (!visible) { previous = false; previousPosition = null; return; }
      const close = nearby(position);
      if (!close) armed = true;
      const distance = previousPosition ? Math.hypot(position.x - previousPosition.x, position.z - previousPosition.z) : 0;
      if (walking && close && !previous && armed && !printing && distance > 0.001 && distance <= delta * 10 + 0.05) {
        progress = 0; printing = true; armed = false;
      }
      previous = walking && close;
      previousPosition = walking ? { x: position.x, z: position.z } : null;
      if (printing) {
        progress = Math.min(1, progress + delta / 12);
        if (progress === 1) printing = false;
      }
      show();
    },
  };
}
