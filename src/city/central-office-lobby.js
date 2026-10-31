import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANTER = new THREE.CylinderGeometry(0.42, 0.34, 0.65, 16);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const CEILING_BOTTOM = 4.39;
let receptionSign, directorySign;

function makeSign(purpose, draw) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`Lumen Tower 无法创建${purpose}：Canvas 2D 不可用`);
  draw(context);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createCentralOfficeLobby(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Lumen Tower public lobby';
  const dark = materials.dark, frame = materials.frame, wall = materials.lobbyWall;
  const wood = materials.lobbyWood, stone = materials.stone, glass = materials.lobbyGlass;
  const bright = materials.warm, cool = materials.cool, leavesMaterial = materials.foliageLight;
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }

  // The floor is flush with the surrounding street, so the entrance is step-free.
  box(stone, 'office lobby floor', 0, -0.035, 0, 20, 0.07, 20);
  for (let n = -8; n <= 8; n += 2) {
    box(frame, 'floor joint', n, 0.003, 0, 0.018, 0.006, 17.35);
    box(frame, 'floor joint', 0, 0.003, n, 18.9, 0.006, 0.018);
  }
  box(materials.blueAlt, 'entrance runner', 0, 0.008, 5, 2.8, 0.012, 7.6);
  box(wall, 'office lobby ceiling', 0, CEILING_BOTTOM + 0.13, 0.15, 19.4, 0.26, 17.5);
  for (const [material, name, y, height] of [[frame, 'office podium cornice', 4.69, 0.12], [cool, 'office podium light band', 4.78, 0.04]]) {
    box(material, name, 0, y, 0.2, 19.5, height, 17.6);
    box(material, name, -4.025, y, -8.8, 11.45, height, 0.4);
    box(material, name, 6.925, y, -8.8, 5.65, height, 0.4);
  }

  for (const side of [-1, 1]) {
    box(wall, 'office lobby side wall', side * 9.5, 2.16, 0, 0.2, 4.32, 17.6);
    solid(side * 9.5, 0, 0.2, 17.6, 4.4);
    for (let z = -7.3; z <= 7.3; z += 2.1) {
      box(materials.blueGlass, 'side facade panel', side * 9.62, 2.1, z, 0.04, 3.35, 1.87);
      box(frame, 'side facade transom', side * 9.66, 2.8, z, 0.035, 0.05, 1.85);
    }
  }
  for (const [left, right] of [[-9.6, 1.7], [4.1, 9.6]]) {
    box(wall, 'office lobby back wall', (left + right) / 2, 2.16, -8.7, right - left, 4.32, 0.2);
    solid((left + right) / 2, -8.7, right - left, 0.2, 4.4);
  }
  box(wall, 'scenic lift doorway header', 2.9, 3.68, -8.7, 2.4, 1.36, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 5.7;
    box(glass, 'office entrance glazing', x, 1.95, 8.8, 7.8, 3.55, 0.06);
    box(dark, 'office glazing base', x, 0.14, 8.8, 7.8, 0.28, 0.22);
    solid(x, 8.8, 7.8, 0.22, 4.4);
    for (const offset of [-3.8, -1.9, 0, 1.9, 3.8]) box(frame, 'office glazing mullion', x + offset, 2, 8.83, 0.07, 3.9, 0.12);
    box(glass, 'open office glass door', side * 1.82, 1.7, 8.04, 0.05, 3.1, 1.48);
    for (const z of [7.3, 8.78]) box(frame, 'office door stile', side * 1.82, 1.7, z, 0.08, 3.1, 0.07);
    for (const y of [0.17, 3.23]) box(frame, 'office door rail', side * 1.82, y, 8.04, 0.08, 0.07, 1.5);
    box(frame, 'office door handle', side * 1.75, 1.33, 7.53, 0.08, 0.46, 0.07);
  }
  box(frame, 'office entrance header', 0, 3.77, 8.8, 3.6, 0.18, 0.25);
  box(dark, 'office entrance fascia', 0, 4.18, 8.8, 19.2, 0.65, 0.25);
  box(frame, 'office entrance canopy', 0, 3.72, 9.42, 5.3, 0.18, 1.08);
  box(bright, 'office canopy lighting', 0, 3.61, 9.42, 4.9, 0.035, 0.9);

  // The reception desk is to the side of the entrance rather than blocking it.
  box(wood, 'office reception feature wall', -4.1, 2.14, -8.54, 7.8, 3.85, 0.08);
  for (let i = 0; i < 12; i += 1) box(frame, 'reception wall slat', -7.6 + i * 0.63, 2.12, -8.47, 0.035, 3.45, 0.045);
  if (!receptionSign) receptionSign = makeSign('大厅标识', (ctx) => {
    ctx.fillStyle = '#263e45'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#7bd4cf';
    for (const [x, h] of [[46, 75], [82, 125], [118, 165]]) ctx.fillRect(x, 189 - h, 23, h);
    ctx.fillStyle = '#f2f5e9'; ctx.font = 'bold 75px sans-serif'; ctx.fillText('LUMEN  /  TOWER', 187, 118);
    ctx.fillStyle = '#a8d4cd'; ctx.font = '31px sans-serif'; ctx.fillText('PUBLIC LOBBY   ·   SKY DECK  53 M', 190, 179);
  });
  const welcome = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), receptionSign);
  welcome.name = 'Lumen Tower lobby directory'; welcome.position.set(-4.45, 2.83, -8.40); group.add(welcome);
  box(stone, 'office reception desk', -4.5, 0.57, -3.1, 4.5, 1.14, 1.15);
  box(wood, 'office reception counter', -4.5, 1.18, -3.1, 4.65, 0.10, 1.25);
  box(cool, 'reception desk light', -4.5, 0.28, -2.49, 3.8, 0.055, 0.04);
  solid(-4.5, -3.1, 4.65, 1.25, 1.23, 'landmark');
  box(frame, 'reception monitor stand', -4.5, 1.34, -3.1, 0.06, 0.23, 0.06);
  box(dark, 'reception monitor', -4.5, 1.51, -3.1, 0.68, 0.35, 0.07);
  box(cool, 'reception monitor display', -4.5, 1.51, -3.055, 0.60, 0.27, 0.015);
  box(dark, 'reception keyboard', -4.5, 1.245, -2.8, 0.62, 0.025, 0.22);
  box(frame, 'reception information stand', -5.55, 1.27, -2.88, 0.42, 0.09, 0.18);

  if (!directorySign) directorySign = makeSign('楼层导览', (ctx) => {
    ctx.fillStyle = '#1d343b'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#82dad0'; ctx.fillRect(30, 28, 8, 200);
    ctx.fillStyle = '#e5f3ea'; ctx.font = 'bold 44px sans-serif'; ctx.fillText('VISITOR DIRECTORY', 65, 78);
    ctx.fillStyle = '#a9dfd2'; ctx.font = 'bold 37px sans-serif'; ctx.fillText('G   LOBBY', 65, 143);
    ctx.fillText('SKY DECK  53 M', 540, 143);
    ctx.fillStyle = '#c5d9d1'; ctx.font = '25px sans-serif'; ctx.fillText('SCENIC LIFT  /  PUBLIC ACCESS', 65, 210);
  });
  const directory = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), directorySign);
  directory.name = 'Lumen Tower visitor directory';
  directory.position.set(9.37, 2.55, -3.2); directory.rotation.y = -Math.PI / 2; group.add(directory);
  for (const side of [-1, 1]) for (const z of [-6.7, 0, 6.7]) {
    box(frame, 'lobby wall relief', side * 9.37, 2.05, z, 0.035, 3.5, 0.13);
  }

  // The second office lift remains closed; the scenic lift is modelled separately.
  for (const x of [6.1]) {
    box(frame, 'closed lift surround', x, 1.7, -8.55, 2.7, 3.3, 0.16);
    for (const side of [-1, 1]) box(materials.silverAlt, 'closed lift door', x + side * 0.59, 1.56, -8.43, 1.15, 2.9, 0.07);
    box(dark, 'lift floor indicator', x, 3.45, -8.42, 0.55, 0.22, 0.06);
    box(cool, 'lift indicator light', x, 3.45, -8.38, 0.31, 0.08, 0.025);
    box(dark, 'lift call panel', x + 1.48, 1.35, -8.43, 0.20, 0.32, 0.06);
    box(cool, 'lift call button', x + 1.48, 1.35, -8.39, 0.08, 0.08, 0.025);
  }

  for (const x of [4.0, 6.3]) {
    box(wood, 'office waiting bench base', x, 0.31, 2.4, 1.9, 0.46, 1.0);
    box(materials.blueAlt, 'office waiting bench seat', x, 0.59, 2.4, 1.96, 0.12, 1.04);
    box(materials.blueAlt, 'office waiting bench back', x, 0.96, 2.84, 1.96, 0.70, 0.15);
    solid(x, 2.4, 1.96, 1.04, 1.31, 'landmark');
  }
  box(frame, 'office coffee table', 5.15, 0.42, 0.5, 2.3, 0.08, 1.0);
  for (const x of [4.2, 6.1]) for (const z of [0.16, 0.84]) box(frame, 'coffee table leg', x, 0.2, z, 0.06, 0.4, 0.06);
  box(wood, 'office coffee table magazine', 5.15, 0.47, 0.5, 0.7, 0.025, 0.4);
  solid(5.15, 0.5, 2.3, 1.0, 0.49, 'landmark');

  const plants = [[-7.8, 5.8], [7.9, 5.8], [-7.9, -6.4]];
  const leaves = new THREE.InstancedMesh(LEAF, leavesMaterial, plants.length * 8);
  leaves.name = 'office lobby leaves';
  const leaf = new THREE.Object3D();
  for (const [index, [x, z]] of plants.entries()) {
    const pot = new THREE.Mesh(PLANTER, frame);
    pot.name = 'office lobby planter'; pot.position.set(x, 0.325, z); group.add(pot);
    box(wood, 'office plant trunk', x, 1.12, z, 0.10, 1.0, 0.10);
    for (let n = 0; n < 8; n += 1) {
      const angle = n * Math.PI / 4;
      leaf.position.set(x + Math.sin(angle) * 0.24, 1.58 + (n % 2) * 0.12, z + Math.cos(angle) * 0.24);
      leaf.rotation.set(0.27 * Math.cos(angle), angle, -0.46 * Math.sin(angle));
      leaf.scale.set(0.19, 0.39, 0.12); leaf.updateMatrix();
      leaves.setMatrixAt(index * 8 + n, leaf.matrix);
    }
    solid(x, z, 0.85, 0.85, 2.2, 'landmark');
  }
  leaves.instanceMatrix.needsUpdate = true; group.add(leaves);
  for (const x of [-6, 0, 6]) for (const z of [-5.4, 0, 5.4]) box(bright, 'office ceiling light', x, 4.35, z, 1.35, 0.04, 0.18);
  const light = new THREE.PointLight(0xffe5c5, 52, 25, 2);
  light.name = 'office lobby light'; light.position.set(0, 3.45, 0); light.visible = false; group.add(light);
  return {
    group, colliders, ceilingBottom: CEILING_BOTTOM,
    update(position, night) {
      light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 38;
      light.intensity = 52 + night * 18;
    },
  };
}
