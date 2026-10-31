import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CABLE = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.58, 1.52, 0.08), new THREE.Vector3(0.9, 1.25, 0.16),
  new THREE.Vector3(1.02, 0.57, 0.13), new THREE.Vector3(0.84, 0.38, 0.03),
  new THREE.Vector3(0.66, 0.75, -0.08), new THREE.Vector3(0.68, 1.2, -0.14),
]), 24, 0.035, 6, false);
const arrowShape = new THREE.Shape();
arrowShape.moveTo(0, 1.2);
arrowShape.lineTo(-0.85, 0.25);
arrowShape.lineTo(-0.25, 0.25);
arrowShape.lineTo(-0.25, -1.1);
arrowShape.lineTo(0.25, -1.1);
arrowShape.lineTo(0.25, 0.25);
arrowShape.lineTo(0.85, 0.25);
arrowShape.closePath();
const ARROW = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x697b79, roughness: 0.94 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc1c6b8, roughness: 0.82 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe2e4d7, roughness: 0.82, emissive: 0x8a998b, emissiveIntensity: 0.02 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263c43, roughness: 0.56, metalness: 0.26 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaab9b4, roughness: 0.42, metalness: 0.55 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x168c83, roughness: 0.52, metalness: 0.25 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe7bd54, roughness: 0.65 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xdddac2, roughness: 0.92 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x98775b, roughness: 0.88 }),
  goods: new THREE.MeshStandardMaterial({ color: 0xc88459, roughness: 0.78 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5d8870, roughness: 0.95 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb7dcd7, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xf6efcf, emissive: 0xffdaa0, emissiveIntensity: 0.35, roughness: 0.45 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x78c8bf, emissive: 0x54afa4, emissiveIntensity: 0.24, roughness: 0.5 }),
};
let signMaterial, marketSignMaterial;

export function setNovaServiceLighting(night) {
  M.wall.emissiveIntensity = 0.02 + night * 0.13;
  M.glow.emissiveIntensity = 0.35 + night * 1.15;
  M.screen.emissiveIntensity = 0.24 + night * 0.8;
  if (signMaterial) signMaterial.emissiveIntensity = 0.12 + night * 0.8;
  if (marketSignMaterial) marketSignMaterial.emissiveIntensity = 0.08 + night * 0.55;
}

function builder(group) {
  const buckets = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, width, height, depth) {
    if (!buckets.has(geometry)) buckets.set(geometry, new Map());
    const materials = buckets.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.scale.set(width, height, depth);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const round = (material, x, y, z, w, h, d) => part(ROUND, material, x, y, z, w, h, d);
  const cable = (x, z) => part(CABLE, M.dark, x, 0, z, 1, 1, 1);
  const arrow = (x, z) => part(ARROW, M.stripe, x, 0.02, z, 1, 1, 1);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of buckets) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, round, cable, arrow, solid, finish };
}

function addSigns(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('汽车服务站标识无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#173f42'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#80d9bf'; ctx.fillRect(24, 26, 12, 140);
    ctx.fillStyle = '#f4f4df'; ctx.font = 'bold 78px sans-serif'; ctx.fillText('NOVA  /  SERVICE', 62, 102);
    ctx.fillStyle = '#bdd8ca'; ctx.font = '28px sans-serif'; ctx.fillText('ENERGY     ·     MARKET', 68, 155);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.72 });
  }
  for (const [z, rotation] of [[9.04, 0], [-9.04, Math.PI]]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 0.95), signMaterial);
    sign.name = 'Nova station sign'; sign.position.set(-5.1, 5.14, z); sign.rotation.y = rotation; group.add(sign);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.62), signMaterial);
  sign.name = 'Nova market sign'; sign.position.set(7.7, 3.68, 6.23); group.add(sign);
  const pylon = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.74), signMaterial);
  pylon.name = 'Nova roadside sign'; pylon.position.set(10.7, 2.47, 10.34); group.add(pylon);
  if (!marketSignMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('便利店标识无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#173f42'; ctx.fillRect(0, 0, 1024, 160);
    ctx.fillStyle = '#e8e9d7'; ctx.font = 'bold 64px sans-serif'; ctx.fillText('NOVA MARKET', 38, 72);
    ctx.fillStyle = '#99d1bd'; ctx.font = '25px sans-serif'; ctx.fillText('DRINKS   ·   SNACKS   ·   EVERYDAY', 42, 126);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    marketSignMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.75 });
  }
  const interior = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 0.85), marketSignMaterial);
  interior.name = 'Nova market interior sign'; interior.position.set(8.2, 3.26, -7.87); group.add(interior);
}

function canopy(b) {
  b.box(M.paving, 0, -0.02, 0, 26, 0.04, 26);
  for (const x of [-7.1, -1.5]) for (const z of [-9.4, -5.9, -2.4, 1.1, 4.6, 8.1]) b.box(M.stripe, x, 0.008, z, 0.08, 0.016, 1.7);
  for (const z of [-6, 1.5, 9]) b.arrow(-4.3, z);
  b.box(M.wall, -5.1, 5.13, 0, 13.8, 0.46, 18);
  b.box(M.dark, -5.1, 5.4, 0, 14, 0.1, 18.2);
  b.box(M.teal, -5.1, 4.94, 8.98, 13.8, 0.24, 0.12);
  b.box(M.teal, -5.1, 4.94, -8.98, 13.8, 0.24, 0.12);
  for (const x of [-11.97, 1.77]) b.box(M.teal, x, 4.98, 0, 0.12, 0.16, 18);
  for (const z of [-7, -2.5, 2.5, 7]) b.box(M.metal, -5.1, 4.88, z, 13.5, 0.035, 0.06);
  for (const x of [-10.7, -8.5, -6.3, -4.1, -1.9, 0.3]) for (const z of [-5.5, 0, 5.5]) {
    b.box(M.metal, x, 5.46, z, 1.95, 0.04, 4.9);
    b.box(M.dark, x, 5.49, z, 1.82, 0.025, 4.78);
  }
  for (const x of [-11.45, 1.1]) for (const z of [-7.8, 7.8]) {
    b.box(M.metal, x, 2.48, z, 0.38, 4.96, 0.38);
    b.box(M.dark, x, 0.38, z, 0.62, 0.76, 0.62);
    b.box(M.teal, x, 0.65, z, 0.64, 0.08, 0.64);
    for (const dx of [-0.22, 0.22]) for (const dz of [-0.22, 0.22]) b.round(M.metal, x + dx, 0.77, z + dz, 0.07, 0.03, 0.07);
    b.solid(x, z, 0.62, 0.62, 4.96);
  }
  for (const x of [-9, -4.3, 0]) for (const z of [-5, 0, 5]) b.box(M.glow, x, 4.88, z, 1.55, 0.04, 0.16);
  b.box(M.dark, -9.2, 0.12, 0, 2.4, 0.24, 13.2);
  b.box(M.stripe, -9.2, 0.25, 0, 2.45, 0.05, 13.25);
  b.solid(-9.2, 0, 2.45, 13.25, 0.3);
  for (const x of [-10.05, -8.35]) for (const z of [-6.15, 6.15]) {
    b.round(M.yellow, x, 0.7, z, 0.32, 0.9, 0.32);
    b.round(M.dark, x, 0.95, z, 0.34, 0.1, 0.34);
  }
  for (const z of [-3.6, 3.6]) {
    b.box(M.dark, -9.2, 0.34, z, 1.42, 0.18, 1.18);
    b.box(M.wall, -9.2, 1.12, z, 1.28, 1.8, 1.05);
    b.box(M.teal, -9.2, 1.75, z + 0.53, 1.13, 0.38, 0.035);
    b.box(M.dark, -9.2, 1.34, z + 0.55, 0.82, 0.62, 0.04);
    b.box(M.screen, -9.2, 1.37, z + 0.58, 0.64, 0.4, 0.025);
    for (const x of [-9.46, -9.2, -8.94]) b.round(M.metal, x, 1.11, z + 0.58, 0.07, 0.04, 0.07);
    for (const y of [0.64, 0.74, 0.84]) b.box(M.metal, -9.2, y, z + 0.54, 0.65, 0.025, 0.025);
    b.cable(-9.2, z);
    b.box(M.dark, -8.48, 1.2, z - 0.14, 0.17, 0.34, 0.18);
    b.box(M.teal, -8.47, 1.3, z - 0.14, 0.19, 0.08, 0.19);
    b.solid(-9.2, z, 1.4, 1.15, 2.05);
    for (const dz of [-1.5, 1.5]) {
      b.round(M.teal, -9.2, 0.4, z + dz, 0.26, 0.8, 0.26);
    }
  }
  b.box(M.dark, 10.7, 0.22, 10.2, 0.9, 0.44, 0.7);
  b.box(M.metal, 10.7, 1.32, 10.2, 0.28, 2.2, 0.28);
  b.box(M.dark, 10.7, 2.47, 10.2, 2.3, 0.9, 0.22);
  b.solid(10.7, 10.2, 0.9, 0.7, 2.92);
}

function market(b) {
  b.box(M.floor, 7.7, 0.006, -2, 9.2, 0.012, 12);
  for (const z of [-7, -5, -3, -1, 1, 3]) b.box(M.metal, 7.7, 0.014, z, 9.1, 0.004, 0.018);
  b.box(M.wall, 7.7, 2.08, -8, 9.2, 4.16, 0.2); b.solid(7.7, -8, 9.2, 0.2, 4.16);
  for (const x of [3.1, 12.3]) {
    b.box(M.wall, x, 0.5, -2, 0.2, 1, 12);
    b.box(M.wall, x, 3.73, -2, 0.2, 0.86, 12);
    for (const z of [-6.5, 2.5]) b.box(M.wall, x, 2.15, z, 0.2, 2.3, 3);
    b.box(M.glass, x, 2.15, -2, 0.08, 2.3, 6);
    for (const z of [-5, -2, 1]) b.box(M.dark, x, 2.15, z, 0.24, 2.3, 0.07);
    for (const y of [1, 3.3]) b.box(M.dark, x, y, -2, 0.24, 0.07, 6.1);
    b.solid(x, -2, 0.2, 12, 4.16);
  }
  for (const [x, width] of [[4.6, 2.8], [10.85, 2.9]]) {
    b.box(M.glass, x, 1.7, 4, width, 3.4, 0.08);
    b.box(M.dark, x, 0.12, 4, width, 0.24, 0.2);
    b.solid(x, 4, width, 0.2, 3.7);
  }
  for (const x of [3.2, 6, 9.4, 12.2]) b.box(M.dark, x, 1.76, 4, 0.1, 3.52, 0.2);
  b.box(M.dark, 7.7, 3.68, 4, 9.4, 0.45, 0.24);
  b.box(M.wall, 7.7, 4.2, -2, 9.5, 0.22, 12.3);
  b.box(M.dark, 7.7, 4.34, -2, 9.7, 0.08, 12.5);
  b.box(M.dark, 7.7, 3.65, 5.1, 9.6, 0.16, 2.2);
  b.box(M.glow, 7.7, 3.55, 5.1, 8.3, 0.035, 0.08);
  for (const x of [4.3, 7.7, 11.1]) for (const z of [-6, -2, 2]) b.box(M.glow, x, 4.06, z, 1.15, 0.035, 0.12);
  b.box(M.wood, 10.3, 0.57, -0.7, 2.5, 1.14, 1.6);
  b.box(M.wall, 10.3, 1.17, -0.7, 2.6, 0.1, 1.7);
  b.box(M.teal, 10.3, 0.68, 0.11, 2.2, 0.08, 0.035);
  b.box(M.dark, 10.3, 1.46, -0.7, 0.62, 0.5, 0.28);
  b.box(M.screen, 10.3, 1.47, -0.53, 0.48, 0.35, 0.02);
  b.box(M.dark, 11.1, 1.25, -0.35, 0.36, 0.12, 0.26);
  b.box(M.metal, 11.1, 1.32, -0.35, 0.28, 0.04, 0.19);
  b.solid(10.3, -0.7, 2.6, 1.7, 1.22);
  b.box(M.dark, 4.35, 1.15, -3.15, 1.65, 2.3, 5.4);
  b.solid(4.35, -3.15, 1.65, 5.4, 2.3);
  for (const [i, z] of [-5.2, -3.8, -2.4, -1].entries()) for (const [j, y] of [0.65, 1.25, 1.85].entries()) {
    b.box(M.wood, 5.2, y, z, 0.12, 0.08, 1.1);
    for (const dz of [-0.28, 0.12]) b.box([M.goods, M.wall, M.teal][(i + j + (dz > 0 ? 1 : 0)) % 3], 5.25, y + 0.18, z + dz, 0.2, 0.32, 0.28);
  }
  b.box(M.dark, 8.5, 1.3, -7.78, 6.5, 2.6, 0.12);
  for (const x of [5.3, 11.7]) b.box(M.metal, x, 1.3, -7.12, 0.1, 2.6, 1.45);
  for (const y of [0.08, 2.52]) b.box(M.metal, 8.5, y, -7.12, 6.5, 0.16, 1.45);
  b.box(M.glass, 8.5, 1.3, -6.34, 6.2, 2.3, 0.04);
  b.solid(8.5, -7.12, 6.5, 1.45, 2.6);
  for (const y of [0.28, 0.88, 1.48, 2.08]) b.box(M.metal, 8.5, y, -7.05, 6.1, 0.055, 1.25);
  for (const x of [5.55, 7, 8.5, 10, 11.45]) {
    b.box(M.metal, x, 1.3, -6.3, 0.06, 2.3, 0.12);
    if (x < 11) b.box(M.dark, x + 0.6, 1.25, -6.22, 0.06, 0.54, 0.1);
  }
  for (const [i, x] of [6, 7.2, 8.4, 9.6, 10.8].entries()) for (const [j, y] of [0.5, 1.1, 1.7].entries()) for (const [k, dx] of [-0.3, 0, 0.3].entries()) {
    const material = [M.goods, M.wall, M.teal][(i + j + k) % 3];
    if (j === 2 && k === 1) {
      b.round(M.teal, x + dx, y, -6.7, 0.17, 0.35, 0.17);
      b.round(M.metal, x + dx, y + 0.2, -6.7, 0.09, 0.05, 0.09);
    } else b.box(material, x + dx, y, -6.7, 0.18, 0.35, 0.16);
  }
  b.round(M.dark, 11.25, 0.27, 5.55, 0.7, 0.54, 0.7);
  b.round(M.leaf, 11.25, 0.78, 5.55, 0.82, 0.65, 0.82);
  b.solid(11.25, 5.55, 0.82, 0.82, 1.1);
}

export function createNovaServiceStation() {
  const group = new THREE.Group(); group.name = 'Nova service station';
  const b = builder(group);
  canopy(b); market(b); addSigns(group);
  const canopyLight = new THREE.PointLight(0xd8fff0, 48, 19, 2);
  canopyLight.name = 'Nova canopy light'; canopyLight.position.set(-4.5, 4.35, 0); group.add(canopyLight);
  const marketLight = new THREE.PointLight(0xffe4b9, 38, 15, 2);
  marketLight.name = 'Nova market light'; marketLight.position.set(7.7, 3.5, -2); group.add(marketLight);
  return {
    group, colliders: b.finish(), width: 26, depth: 26, height: 5.65,
    shelters: [{ x: -5.1, y: 5.13, z: 0, w: 13.8, h: 0.46, d: 18 }, { x: 7.7, y: 4.2, z: -2, w: 9.5, h: 0.22, d: 12.3 }, { x: 7.7, y: 3.65, z: 5.1, w: 9.6, h: 0.16, d: 2.2 }],
    entrances: [{ axis: 'z', side: 1, offset: 4, width: 3.4, lateralOffset: 7.7 }, { axis: 'z', side: 1, offset: 9, width: 5.5, lateralOffset: -4.3 }, { axis: 'z', side: -1, offset: 9, width: 5.5, lateralOffset: -4.3 }],
    routes: [{ points: [{ x: 7.7, z: 13.8 }, { x: 7.7, z: 3 }, { x: 7.7, z: -2.5 }], capacity: 1, pauseEnd: 8 }],
  };
}

export function createNovaServiceProxy() {
  const volume = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [volume('forecourt', 0, -0.02, 0, 26, 0.04, 26), volume('neutral', 7.7, 2.1, -2, 9.2, 4.2, 12), volume('roof', 7.7, 4.28, -2, 9.7, 0.24, 12.5), volume('roof', -5.1, 5.13, 0, 13.8, 0.46, 18), ...[-11.45, 1.1].flatMap((x) => [-7.8, 7.8].map((z) => volume('neutral', x, 2.5, z, 0.38, 5, 0.38))), volume('innovationAccent', -9.2, 1.1, -3.6, 1.3, 1.8, 1.1), volume('innovationAccent', -9.2, 1.1, 3.6, 1.3, 1.8, 1.1)];
}
