import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x9caaa4, roughness: 0.94 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc8d4cc, roughness: 0.8 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x899f9c, roughness: 0.85 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xb2c0bb, roughness: 0.82 }),
  body: new THREE.MeshStandardMaterial({ color: 0x304b55, roughness: 0.43, metalness: 0.42 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x20383e, roughness: 0.58, metalness: 0.25 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa4bcb7, roughness: 0.38, metalness: 0.64 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc3e3db, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22 }),
  window: new THREE.MeshStandardMaterial({ color: 0x648e96, emissive: 0x29464b, emissiveIntensity: 0.06, roughness: 0.3, metalness: 0.25 }),
  windowWarm: new THREE.MeshStandardMaterial({ color: 0x648e96, emissive: 0xf1b679, emissiveIntensity: 0.04, roughness: 0.3, metalness: 0.25 }),
  windowCool: new THREE.MeshStandardMaterial({ color: 0x648e96, emissive: 0x8bd4c7, emissiveIntensity: 0.04, roughness: 0.3, metalness: 0.25 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x56b6ac, emissive: 0x46b8a9, emissiveIntensity: 0.15, roughness: 0.45 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x9fded3, emissive: 0x66c6b5, emissiveIntensity: 0.25, roughness: 0.42 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x52756c, roughness: 0.92 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x568269, roughness: 1 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe5f8e9, emissive: 0xc4ebd8, emissiveIntensity: 0.22, roughness: 0.5 }),
};
let entranceSign, routeSign, pylonSign;

export function setTransitHallLighting(night) {
  M.window.emissiveIntensity = 0.06 + night * 0.08;
  M.windowWarm.emissiveIntensity = 0.04 + night * 0.8;
  M.windowCool.emissiveIntensity = 0.04 + night * 0.42;
  M.accent.emissiveIntensity = 0.15 + night * 0.95;
  M.screen.emissiveIntensity = 0.25 + night * 0.75;
  M.light.emissiveIntensity = 0.22 + night * 1.2;
  if (entranceSign) entranceSign.emissiveIntensity = 0.12 + night * 0.72;
  if (routeSign) routeSign.emissiveIntensity = 0.14 + night * 0.64;
  if (pylonSign) pylonSign.emissiveIntensity = 0.14 + night * 0.64;
}

function makeSign(width, height, purpose, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`城市出行服务厅无法创建${purpose}：Canvas 2D 不可用`);
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.68 });
}

function signs(group) {
  if (!entranceSign) entranceSign = makeSign(1024, 192, '入口标识', (ctx) => {
    ctx.fillStyle = '#193a40'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#75dbca'; ctx.fillRect(28, 25, 12, 142);
    ctx.fillStyle = '#eef4e8'; ctx.font = 'bold 72px sans-serif'; ctx.fillText('EAST  /  TRANSIT', 68, 100);
    ctx.fillStyle = '#b7ded0'; ctx.font = '27px sans-serif'; ctx.fillText('CITY MOBILITY  ·  INFORMATION  ·  SERVICE', 72, 153);
  });
  if (!routeSign) routeSign = makeSign(1024, 512, '线路导览', (ctx) => {
    ctx.fillStyle = '#183940'; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = '#6cdbcb'; ctx.fillRect(32, 34, 105, 74);
    ctx.fillStyle = '#133438'; ctx.font = 'bold 46px sans-serif'; ctx.fillText('C1', 53, 86);
    ctx.fillStyle = '#e6f2e8'; ctx.font = 'bold 38px sans-serif'; ctx.fillText('CITY BUS  /  ROUTE GUIDE', 165, 83);
    ctx.strokeStyle = '#76d5c2'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(105, 190); ctx.lineTo(105, 400); ctx.stroke();
    for (const [y, name] of [[190, 'NORTH EAST'], [295, 'CENTRAL EAST'], [400, 'RIVER SOUTH']]) {
      ctx.fillStyle = '#e7f0df'; ctx.beginPath(); ctx.arc(105, y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eef4e8'; ctx.font = 'bold 36px sans-serif'; ctx.fillText(name, 158, y + 12);
    }
    ctx.fillStyle = '#a9d5c7'; ctx.font = '24px sans-serif'; ctx.fillText('ROUTE INFORMATION  /  NOT A LIVE TIMETABLE', 165, 474);
  });
  if (!pylonSign) pylonSign = makeSign(256, 160, '站点标识', (ctx) => {
    ctx.fillStyle = '#53bcae'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#173a3d'; ctx.font = 'bold 106px sans-serif'; ctx.fillText('C1', 45, 116);
  });
  const exterior = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.65), entranceSign);
  exterior.name = 'transit hall entrance sign'; exterior.position.set(0, 5.31, 8.89); group.add(exterior);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.75), routeSign);
  board.name = 'C1 route guide'; board.position.set(-3.7, 3.15, -8.62); group.add(board);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.2), entranceSign);
  side.name = 'transit hall side entrance sign'; side.position.set(-9.41, 4.8, 5); side.rotation.y = -Math.PI / 2; group.add(side);
  const pylon = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), pylonSign);
  pylon.name = 'C1 wayfinding sign'; pylon.position.set(7.6, 3.85, 10.031); group.add(pylon);
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function push(geometry, material) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.updateMatrix(); materials.get(material).push(object.matrix.clone());
  }
  function part(geometry, material, x, y, z, w, h, d, ry = 0) {
    object.position.set(x, y, z); object.rotation.set(0, ry, 0); object.scale.set(w, h, d); push(geometry, material);
  }
  const box = (m, x, y, z, w, h, d, ry = 0) => part(BOX, m, x, y, z, w, h, d, ry);
  const column = (m, x, y, z, w, h, d) => part(COLUMN, m, x, y, z, w, h, d);
  function beam(material, from, to, width) {
    const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to), vector = end.clone().sub(start);
    object.position.copy(start.add(end).multiplyScalar(0.5));
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.clone().normalize());
    object.scale.set(width, vector.length(), width); push(COLUMN, material);
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
  }
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
    }
    return colliders;
  }
  return { box, column, beam, solid, finish, part };
}

function shell(b) {
  b.box(M.paving, 0, -0.025, 0, 20.4, 0.05, 22);
  b.box(M.floor, 0, 0.008, 0, 18.6, 0.016, 17.5);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.seam, x, 0.018, 0, 0.018, 0.004, 17.4);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.seam, 0, 0.018, z, 18.5, 0.004, 0.018);

  b.box(M.concrete, 0, 3.15, -8.75, 18.8, 6.3, 0.22);
  b.solid(0, -8.75, 18.8, 0.22, 6.3);
  b.box(M.glass, 9.3, 3.15, 0, 0.1, 6.3, 17.5);
  b.solid(9.3, 0, 0.22, 17.5, 6.3);
  for (const z of [-7, -3.5, 0, 3.5, 7]) b.box(M.metal, 9.32, 3.15, z, 0.16, 6.3, 0.1);

  // The west opening connects to the C1 sidewalk beyond the end of the shelter.
  for (const [z, depth] of [[-2.625, 12.25], [7.625, 2.25]]) {
    b.box(M.glass, -9.3, 3.15, z, 0.1, 6.3, depth);
    b.solid(-9.3, z, 0.22, depth, 6.3);
  }
  b.box(M.glass, -9.3, 4.85, 5, 0.1, 2.9, 3);
  for (const z of [-8.65, -5.2, -1.75, 1.7, 3.5, 6.5, 8.65]) b.box(M.metal, -9.32, 3.15, z, 0.16, 6.3, 0.1);
  b.box(M.metal, -9.32, 3.45, 5, 0.16, 0.16, 3);

  for (const x of [-5.8, 5.8]) {
    b.box(M.glass, x, 3.15, 8.75, 7, 6.3, 0.1);
    b.solid(x, 8.75, 7, 0.22, 6.3);
  }
  b.box(M.glass, 0, 4.85, 8.75, 4.6, 2.9, 0.1);
  for (const x of [-9.25, -6.9, -4.6, -2.3, 2.3, 4.6, 6.9, 9.25]) b.box(M.metal, x, 3.15, 8.77, 0.11, 6.3, 0.16);
  b.box(M.dark, 0, 3.43, 8.77, 4.6, 0.16, 0.2);
  b.box(M.dark, 0, 6.34, 0, 18.9, 0.28, 17.8);
  b.box(M.metal, 0, 6.53, 0, 19.05, 0.1, 17.95);
  b.box(M.dark, 0, 4.25, 9.85, 11.4, 0.17, 2.2);
  b.box(M.accent, 0, 4.16, 10.91, 11.2, 0.07, 0.08);
  for (const x of [-5.4, 5.4]) {
    b.column(M.metal, x, 2.1, 10.65, 0.18, 4.2, 0.18);
    b.solid(x, 10.65, 0.24, 0.24, 4.25);
  }
  for (const x of [-5.5, 0, 5.5]) for (const z of [-6.5, -2, 2.5, 7]) b.box(M.light, x, 6.15, z, 1.9, 0.04, 0.13);
}

function tower(b) {
  let seed = 16742;
  const glass = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = seed >>> 24;
    return value < 45 ? M.windowWarm : value < 70 ? M.windowCool : M.window;
  };
  b.box(M.body, 0, 32, -1, 13, 51.2, 11.4);
  for (let floor = 0; floor < 18; floor += 1) {
    const y = 8.05 + floor * 2.8;
    for (const x of [-5.1, -3.06, -1.02, 1.02, 3.06, 5.1]) for (const side of [-1, 1]) {
      b.box(glass(), x, y, -1 + side * 5.71, 1.85, 2.12, 0.03);
    }
    for (const z of [-5.5, -3.7, -1.9, -0.1, 1.7, 3.5]) for (const side of [-1, 1]) {
      b.box(glass(), side * 6.51, y, z, 0.03, 2.12, 1.62);
    }
    b.box(M.metal, 0, y - 1.35, 4.73, 13.1, 0.07, 0.06);
  }
  for (const x of [-6.5, -2.2, 2.2, 6.5]) b.box(M.metal, x, 32, 4.77, 0.09, 51.2, 0.09);
  for (const z of [-6.7, -2.9, 0.9, 4.7]) for (const side of [-1, 1]) b.box(M.metal, side * 6.55, 32, z, 0.09, 51.2, 0.09);
  for (const y of [15.15, 29.15, 43.15]) for (const x of [-4.1, 0, 4.1]) {
    b.box(M.dark, x, y, 4.96, 3.75, 0.3, 0.45);
    b.box(M.foliage, x, y + 0.31, 4.97, 3.35, 0.4, 0.4);
  }
  b.box(M.dark, 0, 57.68, -1, 13.3, 0.3, 11.7);
  b.box(M.body, 1.1, 60.35, -1.2, 9.6, 5.1, 9.5);
  for (const x of [-2.5, 0, 2.5, 5]) b.box(glass(), x, 60.35, 3.56, 2.1, 4.1, 0.04);
  b.box(M.dark, 1.1, 63.0, -1.2, 9.9, 0.2, 9.8);
  b.box(M.accent, 1.1, 63.16, 3.61, 9.8, 0.12, 0.1);
  b.beam(M.accent, [-3.6, 58, 3.68], [1.1, 62.9, 3.68], 0.12);
  b.beam(M.accent, [5.8, 58, 3.68], [1.1, 62.9, 3.68], 0.12);
  b.column(M.metal, 4.4, 63.95, -3.8, 0.14, 1.8, 0.14);
  b.column(M.accent, 4.4, 64.75, -3.8, 0.28, 0.22, 0.28);
}

function furnishings(b) {
  // The unobstructed middle aisle links both street entrances with the counter and guide.
  for (let z = 0.7; z <= 8.5; z += 0.42) for (const x of [-0.18, 0, 0.18]) b.box(M.accent, x, 0.022, z, 0.055, 0.008, 0.28);
  b.box(M.dark, -5.2, 0.57, -5.65, 5.4, 1.14, 1.25);
  b.box(M.concrete, -5.2, 1.18, -5.65, 5.6, 0.1, 1.4);
  b.box(M.accent, -5.2, 0.68, -4.98, 4.8, 0.1, 0.04);
  b.box(M.dark, -4.2, 1.43, -5.65, 0.8, 0.42, 0.15);
  b.box(M.screen, -4.2, 1.43, -5.55, 0.65, 0.3, 0.03);
  b.solid(-5.2, -5.65, 5.6, 1.4, 1.48);
  for (const z of [-5.6, -3.55]) {
    b.box(M.concrete, 7, 0.85, z, 0.9, 1.7, 1.15);
    b.box(M.dark, 6.52, 1.25, z, 0.06, 0.74, 0.83);
    b.box(M.screen, 6.48, 1.25, z, 0.025, 0.58, 0.67);
    b.box(M.metal, 6.48, 0.67, z, 0.04, 0.06, 0.45);
    b.solid(7, z, 0.9, 1.15, 1.72);
  }
  for (const x of [-6.8, 6.8]) {
    b.box(M.fabric, x, 0.49, 1.15, 1.05, 0.18, 3.1);
    b.box(M.fabric, x + (x < 0 ? -0.46 : 0.46), 0.94, 1.15, 0.14, 0.78, 3.1);
    for (const z of [-0.05, 2.35]) b.box(M.metal, x, 0.24, z, 0.7, 0.48, 0.12);
    b.solid(x, 1.15, 1.05, 3.1, 1.33);
  }
  for (const [x, z] of [[-8.1, -7.5], [8.1, 7.3]]) {
    b.column(M.concrete, x, 0.42, z, 0.9, 0.84, 0.9);
    b.column(M.foliage, x, 1.15, z, 0.75, 0.75, 0.75);
    b.part(LEAF, M.foliage, x, 1.65, z, 0.62, 0.5, 0.62);
    b.solid(x, z, 0.9, 0.9, 1.9);
  }
  b.box(M.dark, 0, 0.95, -7.15, 1.2, 1.9, 1.05);
  b.box(M.metal, 0, 0.08, -7.15, 1.3, 0.16, 1.15);
  b.box(M.accent, 0, 1.79, -6.59, 1.0, 0.06, 0.04);
  b.box(M.metal, 0, 1.25, -6.59, 0.98, 0.76, 0.04);
  b.box(M.dark, 0, 1.25, -6.56, 0.88, 0.66, 0.025);
  b.box(M.accent, -0.38, 0.75, -6.58, 0.12, 0.06, 0.03);
  b.box(M.metal, 0.24, 0.75, -6.58, 0.24, 0.04, 0.03);
  b.box(M.dark, 0.23, 0.74, -6.55, 0.15, 0.015, 0.025);
  for (const x of [-0.17, -0.04, 0.09]) for (const y of [0.55, 0.63, 0.71]) b.box(M.metal, x, y, -6.55, 0.08, 0.045, 0.02);
  b.solid(0, -7.15, 1.2, 1.05, 1.9);

  b.column(M.dark, 7.6, 2.15, 9.65, 0.6, 4.3, 0.6);
  b.box(M.accent, 7.6, 3.85, 9.98, 1.1, 0.75, 0.08);
  b.box(M.light, 7.6, 2.4, 9.98, 0.7, 1.7, 0.05);
  b.solid(7.6, 9.65, 0.75, 0.75, 4.3);
}

export function createTransitHall() {
  const group = new THREE.Group(); group.name = 'East Transit Hall';
  const b = builder(group);
  shell(b); tower(b); furnishings(b); signs(group);
  const light = new THREE.PointLight(0xdaf8e6, 62, 23, 2);
  light.name = 'transit hall interior light'; light.position.set(0, 5.5, 0); group.add(light);
  const routes = [
    { points: [{ x: -0.9, z: 12.8 }, { x: -0.9, z: 6.7 }, { x: -3.5, z: 5.6 }, { x: -3.5, z: -3.9 }], capacity: 1, pauseEnd: 9 },
    { points: [{ x: 0.9, z: 12.8 }, { x: 0.9, z: 6.8 }, { x: 4.5, z: 5.4 }, { x: 4.5, z: -2.9 }], capacity: 1, pauseEnd: 8 },
    { points: [{ x: -13.3, z: 5 }, { x: -8.4, z: 5 }, { x: -4.3, z: 5 }, { x: -3, z: 2.7 }], capacity: 1, pauseEnd: 7 },
  ];
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  const layerColliders = [
    layer(0, 0, 19.05, 17.95, 6.2, 6.58),
    layer(0, 9.85, 11.4, 2.2, 4.125, 4.335),
    layer(0, -0.9675, 13.2, 11.575, 6.4, 57.6),
    ...[15.15, 29.15, 43.15].map((y) => layer(0, 4.96, 11.95, 0.45, y - 0.15, y + 0.51)),
    layer(0, -1, 13.3, 11.7, 57.53, 57.83),
    layer(1.1, -1.105, 9.6, 9.69, 57.8, 62.9),
    layer(1.1, -1.2, 9.9, 9.8, 62.9, 63.22),
    layer(4.4, -3.8, 0.28, 0.28, 63.05, 64.86),
  ];
  return {
    group, colliders: b.finish(), layerColliders, routes,
    entrances: [{ axis: 'z', side: 1, offset: 8.75, width: 4.6 }, { axis: 'x', side: -1, offset: 9.3, width: 3, lateralOffset: 5 }],
    shelters: [{ x: 0, y: 6.34, z: 0, w: 18.9, h: 0.28, d: 17.8 }, { x: 0, y: 4.25, z: 9.85, w: 11.4, h: 0.17, d: 2.2 }],
    width: 20.4, depth: 22, height: 64.86,
  };
}

export function createTransitHallProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [
    box('forecourt', 0, -0.025, 0, 20.4, 0.05, 22),
    box('glass', 0, 3.15, 0, 18.6, 6.3, 17.5),
    box('roof', 0, 6.34, 0, 18.9, 0.28, 17.8),
    box('glass', 0, 32, -1, 13, 51.2, 11.4),
    box('roof', 0, 57.68, -1, 13.3, 0.3, 11.7),
    box('glass', 1.1, 60.35, -1.2, 9.6, 5.1, 9.5),
    box('innovationAccent', 1.1, 63.16, 3.61, 9.8, 0.12, 0.1),
    box('roof', 0, 4.25, 9.85, 11.4, 0.17, 2.2),
  ];
}
