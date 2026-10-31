import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const RELAY_CENTER = { x: 202.5, z: 832.5, entranceX: 202.5, entranceZ: 822.25 };
export const RELAY_NAVIGATION_AREAS = [{ minX: 201, maxX: 249, minZ: 817, maxZ: 824 }];
export const RELAY_NAVIGATION_ROUTES = [[
  { x: 202.5, z: 822.25, height: 0 }, { x: 202.5, z: 818.5, height: 0 },
  { x: 247.5, z: 818.5, height: 0 }, { x: 247.5, z: 822.25, height: 0 },
]];
const podium = { x: 0, z: 0, w: 18.8, d: 18.8, minY: 5.4, maxY: 5.7 };
const canopy = { x: 0, z: 9.7, w: 7.8, d: 1.6, minY: 3.7, maxY: 3.94 };
const towers = [
  { x: -4.65, z: -1, w: 7, d: 13.6, minY: 5.7, maxY: 34.5 },
  { x: 4.65, z: -1, w: 7, d: 13.6, minY: 5.7, maxY: 43.5 },
];
const bridges = [
  { x: 0, z: -1, w: 3, d: 8.4, minY: 18.4, maxY: 20.6 },
  { x: 0, z: -1, w: 3, d: 8.4, minY: 30.2, maxY: 32.4 },
];
const equipment = [
  { x: -4.65, z: -1, w: 7.1, d: 13.7, minY: 34.5, maxY: 34.85 },
  { x: 4.65, z: -1, w: 7.1, d: 13.7, minY: 43.5, maxY: 43.85 },
  { x: 4.65, z: -1, w: 1.15, d: 1.15, minY: 43.85, maxY: 50.1 },
  { x: 2.5, z: 2.2, w: 2.05, d: 2.05, minY: 43.85, maxY: 46.7 },
];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({
  minX: RELAY_CENTER.x - x - w / 2, maxX: RELAY_CENTER.x - x + w / 2,
  minZ: RELAY_CENTER.z - z - d / 2, maxZ: RELAY_CENTER.z - z + d / 2, minY, maxY,
});
export const RELAY_ROOFS = [podium, canopy].map(toWorld);
export const RELAY_SKY = [...towers, ...bridges, ...equipment].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 16, 12);
const DISC = CYLINDER.clone().rotateX(Math.PI / 2);
const RING = new THREE.TorusGeometry(0.5, 0.025, 8, 40);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc1cecc, roughness: 0.83 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x819b9c, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd3dbd6, roughness: 0.72 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x182f3b, metalness: 0.55, roughness: 0.38 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x294c57, metalness: 0.7, roughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc0d2d1, metalness: 0.75, roughness: 0.28 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb2dcda, transparent: true, opacity: 0.23, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x20505f, metalness: 0.55, roughness: 0.27 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x367888, metalness: 0.52, roughness: 0.3 }),
  shade: new THREE.MeshStandardMaterial({ color: 0x295d69, metalness: 0.52, roughness: 0.34 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe9a45c, metalness: 0.35, roughness: 0.4 }),
  display: new THREE.MeshStandardMaterial({ color: 0x112f3b, emissive: 0x0b2d32, emissiveIntensity: 0.35, roughness: 0.35 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd0ffff, emissive: 0x75dce3, emissiveIntensity: 0.35 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x6c9885, roughness: 0.88 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`通信中心无法创建标识：${title}`);
  ctx.fillStyle = '#163a48'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#e8f9f6'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#aad9d5'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createRelayCenter() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'RELAY urban communications center';
  const evening = M.light.clone();
  const occupied = new THREE.MeshStandardMaterial({ color: 0x507d82, emissive: 0x8d6e47, emissiveIntensity: 0, metalness: 0.45, roughness: 0.35 });
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0) => part(BOX, material, x, y, z, w, h, d, rz);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `RELAY ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function sign(title, subtitle, x, y, z, w, h, angle = 0) {
    const face = label(title, subtitle, w, h); face.name = `RELAY sign ${title}`;
    face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }
  box(M.floor, 0, -0.025, 0, 19, 0.05, 19);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  for (const x of [-5.75, 5.75]) {
    box(M.stone, x, 0.32, 9, 6.9, 0.64, 0.24);
    box(M.glass, x, 2.85, 9, 6.8, 4.4, 0.08);
    for (const dx of [-3.4, 0, 3.4]) box(M.frame, x + dx, 2.7, 9, 0.12, 5.4, 0.16);
    solid(x, 9, 6.9, 0.3, 5.4);
  }
  for (const x of [-2.3, 2.3]) {
    box(M.steel, x, 1.9, 9.02, 0.13, 3.8, 0.22);
    layer({ x, z: 9.02, w: 0.14, d: 0.25, minY: 0, maxY: 3.8 });
  }
  box(M.dark, 0, 4.6, 9.1, 18.4, 1.6, 0.24);
  layer({ x: 0, z: 9.1, w: 18.4, d: 0.28, minY: 3.8, maxY: 5.4 });
  sign('RELAY / 城市通信中心', 'CONNECTED CITY  ·  SIGNAL LAB', 0, 4.62, 9.24, 15.8, 0.85);
  box(M.frame, 0, 3.82, 9.7, 7.8, 0.24, 1.6);
  box(evening, 0, 3.686, 9.7, 7.1, 0.028, 1.3);
  for (const side of [-1, 1]) {
    box(M.stone, side * 9, 0.32, 0, 0.24, 0.64, 18);
    box(M.glass, side * 9, 2.85, 0, 0.08, 4.4, 18);
    for (const z of [-8.9, -6, -3, 0, 3, 6, 8.9]) box(M.frame, side * 9, 2.7, z, 0.17, 5.4, 0.12);
    box(M.frame, side * 9, 5.3, 0, 0.24, 0.2, 18);
    solid(side * 9, 0, 0.32, 18, 5.4);
  }
  box(M.stone, 0, 2.7, -9, 18, 5.4, 0.24); solid(0, -9, 18, 0.32, 5.4);
  named('podium roof', BOX, M.dark, 0, 5.55, 0, 18.8, 0.3, 18.8);
  for (const slab of [podium, canopy, ...towers, ...bridges, ...equipment]) layer(slab);
  for (const [index, tower] of towers.entries()) {
    const { x, z, w, d, minY, maxY } = tower;
    named(`tower core ${index + 1}`, BOX, M.tower, x, (minY + maxY) / 2, z, w - 0.2, maxY - minY, d - 0.2);
    const floors = Math.round((maxY - minY) / 3), floorHeight = (maxY - minY) / floors;
    for (let floor = 0; floor < floors; floor += 1) {
      const y = minY + (floor + 0.5) * floorHeight;
      for (let panel = 0; panel < 3; panel += 1) for (const side of [-1, 1]) {
        const px = x - w / 2 + (panel + 0.5) * w / 3;
        box((floor + panel * 2 + index) % 7 === 0 ? occupied : (floor + panel) % 3 === 0 ? M.shade : M.panel,
          px, y, z + side * (d / 2 - 0.04), w / 3 - 0.13, floorHeight - 0.18, 0.08);
      }
      for (let panel = 0; panel < 5; panel += 1) for (const side of [-1, 1]) {
        const pz = z - d / 2 + (panel + 0.5) * d / 5;
        box((floor + panel + index) % 7 === 0 ? occupied : (floor + panel) % 3 === 0 ? M.shade : M.panel,
          x + side * (w / 2 - 0.04), y, pz, 0.08, floorHeight - 0.18, d / 5 - 0.13);
      }
      for (const side of [-1, 1]) {
        box(M.steel, x, minY + (floor + 1) * floorHeight - 0.06, z + side * (d / 2 - 0.04), w, 0.08, 0.08);
        box(M.steel, x + side * (w / 2 - 0.04), minY + (floor + 1) * floorHeight - 0.06, z, 0.08, 0.08, d);
      }
    }
    for (const side of [-1, 1]) for (const corner of [-1, 1]) {
      box(M.frame, x + side * (w / 2 - 0.1), (minY + maxY) / 2, z + corner * (d / 2 - 0.1), 0.2, maxY - minY, 0.2);
    }
  }
  for (const [index, bridge] of bridges.entries()) {
    named(`sky bridge ${index + 1}`, BOX, M.dark, bridge.x, (bridge.minY + bridge.maxY) / 2, bridge.z, bridge.w, bridge.maxY - bridge.minY, bridge.d);
    for (const side of [-1, 1]) {
      box(M.panel, 0, (bridge.minY + bridge.maxY) / 2, bridge.z + side * (bridge.d / 2 - 0.02), 2.8, 1.55, 0.04);
      box(evening, 0, bridge.minY + 0.14, bridge.z + side * (bridge.d / 2 - 0.02), 2.8, 0.08, 0.04);
    }
  }
  for (const [index, slab] of equipment.slice(0, 2).entries()) named(`tower crown ${index + 1}`, BOX, M.frame, slab.x, (slab.minY + slab.maxY) / 2, slab.z, slab.w, slab.maxY - slab.minY, slab.d);
  named('antenna foot', BOX, M.steel, 4.65, 44.05, -1, 0.9, 0.4, 0.9);
  named('antenna mast', CYLINDER, M.frame, 4.65, 46.95, -1, 0.22, 5.8, 0.22);
  for (const y of [45.1, 46.5, 47.9, 49.3]) {
    part(CYLINDER, M.steel, 4.65, y, -1, 0.58, 0.08, 0.58);
    for (const x of [4.28, 5.02]) box(M.steel, x, y, -1, 0.16, 0.52, 0.12);
  }
  part(BALL, evening, 4.65, 49.94, -1, 0.28, 0.28, 0.28);
  named('dish stand', BOX, M.frame, 2.5, 44.5, 2.2, 0.2, 1.3, 0.2);
  named('dish', DISC, M.steel, 2.5, 45.6, 2.2, 1.7, 1.7, 0.12);
  part(RING, M.frame, 2.5, 45.6, 2.28, 1.7, 1.7, 1);
  named('dish feed', BOX, M.frame, 2.5, 45.6, 2.55, 0.09, 0.09, 0.58);
  part(BALL, M.amber, 2.5, 45.6, 2.84, 0.16, 0.16, 0.16);

  named('coverage panel frame', BOX, M.frame, -4.45, 2.85, -8.78, 5.2, 2.45, 0.16);
  named('coverage panel screen', BOX, M.display, -4.45, 2.85, -8.68, 4.92, 2.16, 0.05);
  for (const x of [-6.25, -5.35, -4.45, -3.55, -2.65]) box(M.frame, x, 2.85, -8.65, 0.018, 1.8, 0.006);
  for (const y of [2.1, 2.5, 2.9, 3.3, 3.7]) box(M.frame, -4.45, y, -8.65, 4.4, 0.018, 0.006);
  for (const [x, y] of [[-6.0, 2.35], [-5.65, 3.3], [-3.3, 2.25], [-2.95, 3.45]]) box(M.steel, x, y, -8.643, 0.08, 0.08, 0.008);
  sign('网络覆盖 / 模拟', 'PRESS E TO CHANGE BAND', -4.45, 4.6, -8.84, 4.8, 0.5);
  named('exhibit pedestal', BOX, M.dark, -4.8, 0.49, -2.1, 2.45, 0.98, 2.45);
  named('exhibit top', BOX, M.steel, -4.8, 1.02, -2.1, 2.35, 0.08, 2.35);
  named('exhibit mast', CYLINDER, M.frame, -4.8, 1.83, -2.1, 0.16, 1.58, 0.16);
  for (const y of [1.36, 1.75, 2.14]) {
    part(CYLINDER, M.steel, -4.8, y, -2.1, 0.68, 0.08, 0.68);
    for (const dx of [-0.46, 0.46]) box(M.frame, -4.8 + dx, y, -2.1, 0.28, 0.1, 0.1);
  }
  part(BALL, evening, -4.8, 2.65, -2.1, 0.18, 0.18, 0.18);
  solid(-4.8, -2.1, 2.5, 2.5, 1.08);
  layer({ x: -4.8, z: -2.1, w: 1.25, d: 1.25, minY: 1.08, maxY: 2.75 });
  named('control desk', BOX, M.dark, 4.8, 0.52, 4.35, 2.65, 1.04, 1.25);
  named('desk top', BOX, M.stone, 4.8, 1.08, 4.35, 2.75, 0.08, 1.35);
  named('monitor stand', BOX, M.steel, 4.8, 1.34, 4.15, 0.12, 0.46, 0.12);
  named('monitor', BOX, M.display, 4.8, 1.67, 4.15, 1.45, 0.68, 0.14);
  for (const x of [4.2, 4.5, 4.8, 5.1, 5.4]) part(DISC, M.amber, x, 1.42, 4.23, 0.08, 0.08, 0.03);
  solid(4.8, 4.35, 2.75, 1.35, 1.12);
  layer({ x: 4.8, z: 4.2, w: 1.55, d: 0.34, minY: 1.12, maxY: 2.03 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'RELAY coverage demonstration marker'; marker.position.set(2.65, 0.025, 4.5); group.add(marker);
  named('fiber display case', BOX, M.frame, 5.4, 0.52, -6.8, 4.2, 1.04, 1.2);
  named('fiber display top', BOX, M.stone, 5.4, 1.08, -6.8, 4.3, 0.08, 1.3);
  for (const x of [4.15, 5.4, 6.65]) {
    part(DISC, M.amber, x, 1.395, -6.78, 0.55, 0.55, 0.18);
    part(DISC, M.dark, x, 1.395, -6.66, 0.16, 0.16, 0.06);
  }
  solid(5.4, -6.8, 4.3, 1.3, 1.75);
  sign('光纤与城市连接', 'FIBER  ·  BACKBONE  ·  ACCESS', 5.4, 3.35, -8.83, 5.7, 0.65);
  for (const x of [-6, -2, 2, 6]) for (const z of [-6.5, 0, 6.5]) {
    box(evening, x, 5.33, z, 1.3, 0.04, 0.11);
    layer({ x, z, w: 1.3, d: 0.11, minY: 5.31, maxY: 5.35 });
  }
  for (const x of [-8, 8]) {
    box(M.dark, x, 0.28, 8.25, 1.15, 0.56, 0.95);
    for (const dx of [-0.26, 0, 0.26]) part(BALL, M.leaf, x + dx, 0.82, 8.25, 0.5, 0.86, 0.5);
    solid(x, 8.25, 1.2, 1, 1.25);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'RELAY architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc3ffff, 55, 22, 2); light.position.set(0, 4.95, 0); group.add(light);
  return { group, colliders, layerColliders, width: 19.2, depth: 20.4, height: 50.1,
    shelters: [podium, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.6 }],
    setNight(night) { evening.emissiveIntensity = 0.35 + night * 0.9; occupied.emissiveIntensity = night * 0.6; } };
}

export function nearRelayConsole(position) {
  const x = RELAY_CENTER.x - position.x, z = RELAY_CENTER.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 2.65, z - 4.5) < 1.35;
}

export function createRelayActivity() {
  const group = new THREE.Group(); group.name = 'RELAY simulated coverage display';
  group.position.set(RELAY_CENTER.x, 0, RELAY_CENTER.z); group.rotation.y = Math.PI;
  const colors = [0x8fe4db, 0xf2b275, 0x9fbfff], bands = ['低频广覆盖', '中频平衡', '高频短距'];
  const lights = colors.map((color, index) => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.26 + index * 0.25, 0.29 + index * 0.25, 48), new THREE.MeshBasicMaterial({ color }));
    mesh.name = `RELAY coverage ring ${index + 1}`; mesh.position.set(-4.45, 2.85, -8.645); group.add(mesh); return mesh;
  });
  const dot = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: 0xd8fffb }));
  dot.position.set(-4.45, 2.85, -8.63); dot.scale.set(0.16, 0.16, 0.16); group.add(dot);
  const indicator = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: colors[0] }));
  indicator.name = 'RELAY monitor indicator'; indicator.position.set(4.8, 1.69, 4.23); indicator.scale.set(0.98, 0.32, 0.02); group.add(indicator);
  let band = 0, time = 0;
  function sync(detailed) { group.visible = detailed; lights.forEach((light, index) => { light.visible = index === 2 - band; light.material.color.setHex(colors[2 - index]); }); indicator.material.color.setHex(colors[band]); }
  sync(false);
  return {
    group,
    hint(position) { return nearRelayConsole(position) ? `覆盖展示 · 按 E 切换模拟频段（${bands[band]}）` : ''; },
    interact() { band = (band + 1) % bands.length; sync(true); return { message: `模拟频段：${bands[band]}` }; },
    update(delta, detailed) { time += delta; lights[2 - band].material.opacity = 0.75 + 0.25 * Math.sin(time * 2); lights[2 - band].material.transparent = true; sync(detailed); },
  };
}
