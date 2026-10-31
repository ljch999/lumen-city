import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COAST_X, WORLD_LIMIT, insideReserved, isArterial, isRailCorridor, riverCenter, roadWidth } from './districts.js';
import { isWalkable } from './navigation.js';
import { createSpatialIndex } from './spatial.js';

// Each location is beside a street segment, away from its crossings and building entrances.
const SITES = [
  ['z', 0, -1, 28], ['z', -45, -1, -28], ['z', 45, 1, 28],
  ['z', 135, -1, -28], ['z', -135, 1, 28], ['x', 0, -1, -28],
  ['x', 45, 1, 28], ['x', -135, 1, 60], ['z', -270, -1, 60], ['z', -405, 1, 60],
];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 8);
const TYRE = new THREE.TorusGeometry(1, 0.08, 6, 24);
const RIM = new THREE.TorusGeometry(1, 0.025, 6, 24);
const UP = new THREE.Vector3(0, 1, 0);

function merged(parts, label) {
  const geometry = mergeGeometries(parts);
  if (!geometry) throw new Error(`自行车停放点无法合并${label}`);
  for (const part of parts) part.dispose();
  return geometry;
}

function modelParts() {
  const rack = [], metal = [], dark = [], frames = [[], []], basket = [];
  const dummy = new THREE.Object3D();
  function shape(parts, geometry, x, y, z, width, height, depth) {
    dummy.position.set(x, y, z); dummy.quaternion.identity(); dummy.scale.set(width, height, depth); dummy.updateMatrix();
    parts.push(geometry.clone().applyMatrix4(dummy.matrix));
  }
  function rod(parts, a, b, radius) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
    dummy.position.copy(start).add(end).multiplyScalar(0.5);
    dummy.quaternion.setFromUnitVectors(UP, direction.clone().normalize());
    dummy.scale.set(radius, direction.length(), radius); dummy.updateMatrix();
    parts.push(TUBE.clone().applyMatrix4(dummy.matrix));
  }
  for (const x of [-0.4, 0.4]) rod(rack, [x, 0.02, 0], [x, 0.79, 0], 0.035);
  rod(rack, [-0.4, 0.79, 0], [0.4, 0.79, 0], 0.035);
  for (const x of [-0.4, 0.4]) shape(rack, BOX, x, 0.025, 0, 0.15, 0.05, 0.15);

  for (const x of [-0.62, 0.62]) {
    shape(dark, TYRE, x, 0.335, 0, 0.335, 0.335, 0.335);
    shape(metal, RIM, x, 0.335, 0, 0.302, 0.302, 0.302);
    for (let spoke = 0; spoke < 8; spoke += 1) {
      const a = spoke * Math.PI / 8, dx = Math.cos(a) * 0.3, dy = Math.sin(a) * 0.3;
      rod(metal, [x - dx, 0.335 - dy, 0], [x + dx, 0.335 + dy, 0], 0.004);
    }
    rod(metal, [x, 0.335, -0.07], [x, 0.335, 0.07], 0.025);
  }
  const rear = [-0.62, 0.335, 0], seat = [-0.24, 0.77, 0], crank = [0.02, 0.35, 0], head = [0.43, 0.76, 0], front = [0.62, 0.335, 0];
  for (const frame of frames) {
    for (const [a, b] of [[rear, seat], [seat, crank], [crank, rear], [crank, head], [head, front]]) rod(frame, a, b, 0.025);
  }
  rod(frames[0], seat, head, 0.024);
  rod(frames[1], [-0.18, 0.57, 0], [0.43, 0.68, 0], 0.024);
  rod(metal, seat, [-0.28, 0.93, 0], 0.018);
  shape(dark, BOX, -0.29, 0.95, 0, 0.27, 0.055, 0.14);
  rod(metal, head, [0.41, 0.98, 0], 0.018);
  rod(metal, [0.41, 0.98, -0.28], [0.41, 0.98, 0.28], 0.018);
  for (const z of [-0.25, 0.25]) shape(dark, BOX, 0.41, 0.98, z, 0.07, 0.045, 0.09);
  rod(metal, [0.02, 0.35, -0.11], [0.02, 0.35, 0.11], 0.03);
  rod(metal, [0.02, 0.35, 0.12], [0.15, 0.25, 0.12], 0.014);
  rod(metal, [0.02, 0.35, -0.12], [-0.11, 0.45, -0.12], 0.014);
  shape(dark, BOX, 0.15, 0.25, 0.17, 0.1, 0.035, 0.14);
  shape(dark, BOX, -0.11, 0.45, -0.17, 0.1, 0.035, 0.14);
  for (const y of [0.79, 1.02]) for (const z of [-0.18, 0.18]) rod(basket, [0.58, y, z], [0.91, y, z], 0.009);
  for (const y of [0.79, 1.02]) for (const x of [0.58, 0.91]) rod(basket, [x, y, -0.18], [x, y, 0.18], 0.009);
  for (const x of [0.59, 0.74, 0.90]) for (const z of [-0.18, 0.18]) rod(basket, [x, 0.79, z], [x, 1.02, z], 0.008);
  return {
    rack: merged(rack, '停放架'), metal: merged(metal, '金属部件'), dark: merged(dark, '轮胎和车座'),
    frames: frames.map((parts) => merged(parts, '车架')), basket: merged(basket, '车篮'),
  };
}

function signTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('自行车停放标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#245b61'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d9eee3'; ctx.lineWidth = 8;
  for (const x of [62, 155]) { ctx.beginPath(); ctx.arc(x, 150, 30, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(62, 150); ctx.lineTo(96, 98); ctx.lineTo(122, 150); ctx.lineTo(62, 150);
  ctx.moveTo(122, 150); ctx.lineTo(155, 150); ctx.lineTo(139, 93); ctx.lineTo(128, 93); ctx.stroke();
  ctx.fillStyle = '#eff7ec'; ctx.font = 'bold 50px sans-serif'; ctx.fillText('P', 177, 86);
  ctx.font = 'bold 22px sans-serif'; ctx.fillText('BIKE PARKING', 43, 226);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function allowed(x, z) {
  return x > -WORLD_LIMIT + 4 && x < COAST_X - 4 && Math.abs(z) < WORLD_LIMIT - 4 &&
    !insideReserved(x, z) && !isArterial(x, z, 5) && !isRailCorridor(x, z, 8) && Math.abs(z - riverCenter(x)) > 27;
}

function selectSites(obstacles, stops) {
  const nearby = createSpatialIndex(obstacles), sites = [];
  for (const [index, [axis, road, side, along]] of SITES.entries()) {
    const edge = roadWidth(road) / 2, lateral = road + side * (edge + 2.4);
    const x = axis === 'z' ? lateral : along, z = axis === 'z' ? along : lateral;
    const hx = axis === 'z' ? 0.55 : 2.5, hz = axis === 'z' ? 2.5 : 0.55;
    const corners = [-1, 1].every((sx) => [-1, 1].every((sz) => allowed(x + sx * hx, z + sz * hz)));
    if (!corners || stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < 8)) continue;
    const local = nearby(x, z, 4);
    if (local.some((box) => x - hx - 0.1 < box.maxX && x + hx + 0.1 > box.minX && z - hz - 0.1 < box.maxZ && z + hz + 0.1 > box.minZ)) continue;
    // Keep the normal pedestrian line and a player's walking radius clear for the whole rack.
    const walkway = road + side * (edge + 1.35);
    let clear = true;
    for (let t = -2.8; t <= 2.8; t += 0.2) {
      const px = axis === 'z' ? walkway : x + t, pz = axis === 'z' ? z + t : walkway;
      if (!allowed(px, pz) || !isWalkable(px, pz, nearby(px, pz), WORLD_LIMIT - 1)) { clear = false; break; }
    }
    if (!clear) continue;
    sites.push({ x, z, axis, index, angle: axis === 'z' ? Math.PI / 2 : 0 });
  }
  return sites;
}

function instances(group, name, geometry, material, transforms) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  mesh.name = name;
  const anchor = new THREE.Object3D();
  transforms.forEach(({ x, z, angle, color }, index) => {
    anchor.position.set(x, 0, z); anchor.rotation.set(0, angle, 0); anchor.updateMatrix();
    mesh.setMatrixAt(index, anchor.matrix);
    if (color !== undefined) mesh.setColorAt(index, new THREE.Color(color));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

export function createBicycleParking(scene, obstacles, stops) {
  const sites = selectSites(obstacles, stops);
  const group = new THREE.Group(); group.name = 'street bicycle parking';
  scene.add(group);
  if (!sites.length) return () => {};
  const parts = modelParts(), metal = new THREE.MeshStandardMaterial({ color: 0xaab7b3, metalness: 0.67, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x252e2e, roughness: 0.88 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.42 });
  const palette = [0xa65348, 0x4f8c88, 0xd6b46e, 0x707d98, 0x8b765e];
  const racks = [], cycles = [], frames = [[], []], baskets = [], signs = [];
  for (const site of sites) {
    const c = Math.cos(site.angle), s = Math.sin(site.angle);
    const point = (along, lateral = 0) => ({ x: site.x + c * along + s * lateral, z: site.z - s * along + c * lateral });
    for (const [slot, along] of [-1.05, 1.05].entries()) {
      const p = point(along);
      racks.push({ ...p, angle: site.angle });
      const hx = site.axis === 'z' ? 0.5 : 1.0, hz = site.axis === 'z' ? 1.0 : 0.5;
      obstacles.push({ minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz, kind: 'bike-parking' });
      if (slot === 1 && site.index % 3 === 1) continue;
      const bike = { ...point(along, 0.16), angle: site.angle + ((site.index + slot) % 2 ? Math.PI : 0), color: palette[(site.index * 2 + slot) % palette.length] };
      cycles.push(bike);
      const style = (site.index + slot) % 2;
      frames[style].push(bike);
      if (style) baskets.push(bike);
    }
    const sign = point(-2.17);
    signs.push({ ...sign, angle: site.angle });
    const signHalfX = site.axis === 'z' ? 0.09 : 0.25, signHalfZ = site.axis === 'z' ? 0.25 : 0.09;
    obstacles.push({ minX: sign.x - signHalfX, maxX: sign.x + signHalfX, minZ: sign.z - signHalfZ, maxZ: sign.z + signHalfZ, kind: 'bike-parking' });
  }
  instances(group, 'bicycle parking racks', parts.rack, metal, racks);
  instances(group, 'parked bicycle metalwork', parts.metal, metal, cycles);
  instances(group, 'parked bicycle tyres and saddles', parts.dark, dark, cycles);
  for (const style of [0, 1]) if (frames[style].length) instances(group, 'parked bicycle frames', parts.frames[style], paint, frames[style]);
  if (baskets.length) instances(group, 'parked bicycle baskets', parts.basket, metal, baskets);
  const post = new THREE.CylinderGeometry(0.035, 0.035, 1.65, 8).translate(0, 0.825, 0);
  instances(group, 'bicycle parking sign posts', post, metal, signs);
  const panel = new THREE.PlaneGeometry(0.48, 0.48).translate(0, 1.55, 0);
  const map = signTexture();
  const sign = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 0.7 });
  instances(group, 'bicycle parking signs', panel, sign, signs);
  return (night) => { sign.emissiveIntensity = night * 0.3; };
}
