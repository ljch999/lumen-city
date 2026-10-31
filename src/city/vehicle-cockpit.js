import * as THREE from 'three';
import { STEERING_WHEEL, vehicleCabinOffset } from './vehicle-cabin.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const DARK = new THREE.MeshStandardMaterial({ color: 0x252e32, roughness: 0.82 });
const TRIM = new THREE.MeshStandardMaterial({ color: 0x49575a, roughness: 0.65, metalness: 0.18 });
const SCREEN = new THREE.MeshStandardMaterial({ color: 0x0b2026, roughness: 0.45, emissive: 0x143c43, emissiveIntensity: 0.4 });
const DISPLAY = new THREE.MeshBasicMaterial({ color: 0x70d6cf });
const RED = new THREE.MeshBasicMaterial({ color: 0xe77b65 });

function fixedDetails(group) {
  const parts = new Map(), dummy = new THREE.Object3D();
  function box(material, x, y, z, w, h, d) {
    if (!parts.has(material)) parts.set(material, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    parts.get(material).push(dummy.matrix.clone());
  }
  box(DARK, 0, 0.99, -0.70, 1.58, 0.19, 0.34);
  box(DARK, 0, 0.98, 0.12, 1.56, 0.04, 1.45);
  box(TRIM, 0, 1.075, -0.70, 1.56, 0.035, 0.34);
  box(DARK, -0.34, 1.10, -0.70, 0.53, 0.19, 0.07);
  box(SCREEN, -0.34, 1.105, -0.66, 0.46, 0.125, 0.012);
  box(DARK, 0.28, 1.10, -0.70, 0.42, 0.24, 0.07);
  box(SCREEN, 0.28, 1.10, -0.66, 0.36, 0.18, 0.012);
  box(DISPLAY, 0.28, 1.14, -0.652, 0.28, 0.008, 0.003);
  box(DISPLAY, 0.19, 1.08, -0.652, 0.075, 0.035, 0.003);
  box(TRIM, 0.31, 1.08, -0.652, 0.12, 0.025, 0.003);
  for (const x of [-0.67, 0.61]) {
    box(DARK, x, 1.045, -0.51, 0.18, 0.075, 0.012);
    for (const y of [1.025, 1.045, 1.065]) box(TRIM, x, y, -0.502, 0.15, 0.004, 0.004);
  }
  box(TRIM, -0.76, 0.96, 0.08, 0.08, 0.12, 1.36);
  box(TRIM, 0.76, 0.96, 0.08, 0.08, 0.12, 1.36);
  for (const [material, matrices] of parts) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
}

function steeringWheel(group) {
  const wheel = new THREE.Group();
  wheel.name = 'steering wheel';
  wheel.position.set(STEERING_WHEEL.x, STEERING_WHEEL.y, STEERING_WHEEL.z);
  wheel.rotation.x = STEERING_WHEEL.pitch;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(STEERING_WHEEL.radius, 0.02, 10, 40), DARK);
  wheel.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 20), TRIM);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (const [x, angle] of [[-0.07, -0.2], [0.07, 0.2]]) {
    const spoke = new THREE.Mesh(BOX, TRIM);
    spoke.position.set(x, -0.018, 0);
    spoke.scale.set(0.12, 0.03, 0.025);
    spoke.rotation.z = angle;
    wheel.add(spoke);
  }
  const lower = new THREE.Mesh(BOX, TRIM);
  lower.position.y = -0.07;
  lower.scale.set(0.03, 0.12, 0.025);
  wheel.add(lower);
  group.add(wheel);
  return wheel;
}

function speedDisplay(group) {
  const bars = new THREE.InstancedMesh(BOX, DISPLAY, 8), dummy = new THREE.Object3D();
  bars.name = 'dashboard speed bars';
  for (let i = 0; i < 8; i += 1) {
    dummy.position.set(-0.44 + i * 0.028, 1.135, -0.652);
    dummy.scale.set(0.018, 0.026 + i * 0.005, 0.004);
    dummy.updateMatrix();
    bars.setMatrixAt(i, dummy.matrix);
  }
  bars.instanceMatrix.needsUpdate = true;
  bars.frustumCulled = false;
  bars.count = 0;
  group.add(bars);
  const indicator = new THREE.Mesh(BOX, RED);
  indicator.position.set(-0.53, 1.15, -0.652);
  indicator.scale.set(0.025, 0.009, 0.004);
  group.add(indicator);
  return bars;
}

export function createVehicleCockpit(scene) {
  const group = new THREE.Group();
  const offset = new THREE.Vector3();
  group.name = 'player vehicle cockpit';
  group.visible = false;
  fixedDetails(group);
  const wheel = steeringWheel(group), bars = speedDisplay(group);
  scene.add(group);
  return {
    get steeringAngle() { return wheel.rotation.z; },
    show(vehicle) { group.visible = true; this.update(vehicle, 0, 0); },
    hide() { group.visible = false; },
    update(vehicle, speed, steering) {
      const cabin = vehicleCabinOffset(vehicle);
      offset.set(0, cabin.y, cabin.z).multiply(vehicle.scale).applyQuaternion(vehicle.quaternion);
      group.position.copy(vehicle.position).add(offset);
      group.quaternion.copy(vehicle.quaternion);
      group.scale.copy(vehicle.scale);
      wheel.rotation.z = -steering * 0.9;
      bars.count = Math.min(8, Math.ceil(Math.abs(speed) * 3.6 / 13));
    },
  };
}
