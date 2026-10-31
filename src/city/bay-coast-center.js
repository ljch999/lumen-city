import * as THREE from 'three';
import { createTideExhibit } from './bay-tide-exhibit.js';

const CENTER_X = 875, CENTER_Z = -300;
const MIN_X = 861, MAX_X = 889, MIN_Z = -309, MAX_Z = -291;
const BOX = new THREE.BoxGeometry(1, 1, 1);

function groundSurface(name, bounds, groundAt, material) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const columns = Math.ceil((maxX - minX) / 2), rows = Math.ceil((maxZ - minZ) / 2);
  const points = [], indices = [];
  for (let row = 0; row <= rows; row += 1) for (let column = 0; column <= columns; column += 1) {
    const x = THREE.MathUtils.lerp(minX, maxX, column / columns);
    const z = THREE.MathUtils.lerp(minZ, maxZ, row / rows);
    points.push(x, groundAt(x, z) + 0.045, z);
    if (row && column) {
      const a = (row - 1) * (columns + 1) + column - 1, b = row * (columns + 1) + column - 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.receiveShadow = true;
  return mesh;
}

function informationBoard(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海屿访客中心无法绘制 ${title}：Canvas 2D 不可用`);
  context.fillStyle = '#123a40'; context.fillRect(0, 0, 768, 256);
  context.fillStyle = '#b5f3df'; context.font = 'bold 46px sans-serif'; context.fillText(title, 28, 70);
  context.fillStyle = '#c8ddd2'; context.font = '26px sans-serif'; context.fillText(subtitle, 28, 118);
  context.strokeStyle = '#80cdbb'; context.lineWidth = 7; context.beginPath();
  context.moveTo(32, 194); context.lineTo(230, 194); context.lineTo(280, 153);
  context.lineTo(520, 153); context.lineTo(610, 194); context.lineTo(735, 194); context.stroke();
  for (const [x, y] of [[32, 194], [280, 153], [520, 153], [735, 194]]) {
    context.beginPath(); context.arc(x, y, 9, 0, Math.PI * 2); context.fillStyle = '#d6fff0'; context.fill();
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.18 }));
}

function floorSeams(groundAt, material) {
  const points = [], indices = [];
  function quad(x1, z1, x2, z2) {
    const first = points.length / 3;
    for (const [x, z] of [[x1, z1], [x2, z1], [x1, z2], [x2, z2]]) points.push(x, groundAt(x, z) + 0.075, z);
    indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
  }
  for (let x = MIN_X + 1; x < MAX_X; x += 3) for (let z = MIN_Z; z < MAX_Z; z += 2) {
    quad(x - 0.02, z, x + 0.02, Math.min(z + 2, MAX_Z));
  }
  for (let z = MIN_Z + 1; z < MAX_Z; z += 3) for (let x = MIN_X; x < MAX_X; x += 2) {
    quad(x, z - 0.02, Math.min(x + 2, MAX_X), z + 0.02);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

export function createBayCoastCenter(groundAt) {
  const group = new THREE.Group(), colliders = [], batches = new Map(), transform = new THREE.Object3D();
  group.name = 'Bay coast visitor center';
  const materials = {
    paving: new THREE.MeshStandardMaterial({ color: 0xa7b7ae, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xd0d7ca, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x987b61, roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x213c42, roughness: 0.65, metalness: 0.2 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x6e8780, roughness: 0.45, metalness: 0.45 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe4e9df, roughness: 0.76 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x84c3bd, roughness: 0.2, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
    screen: new THREE.MeshStandardMaterial({ color: 0x82e5ca, emissive: 0x44a894, emissiveIntensity: 0.4, roughness: 0.5 }),
    solar: new THREE.MeshStandardMaterial({ color: 0x244f61, roughness: 0.42, metalness: 0.35 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x477658, roughness: 0.95 }),
    seam: new THREE.MeshStandardMaterial({ color: 0xa9bbb1, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x4b9ea5, roughness: 0.3, metalness: 0.15 }),
  };
  function box(material, x, y, z, width, height, depth, angle = 0) {
    if (!batches.has(material)) batches.set(material, []);
    transform.position.set(x, y, z); transform.rotation.set(0, angle, 0);
    transform.scale.set(width, height, depth); transform.updateMatrix();
    batches.get(material).push(transform.matrix.clone());
  }
  function solid(x, z, width, depth, top, kind = 'prop') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top, flightMaxY: top });
  }
  const paths = [
    [{ x: 820, z: -300 }, { x: 858, z: -300 }, { x: CENTER_X, z: CENTER_Z }],
    [{ x: CENTER_X, z: CENTER_Z }, { x: CENTER_X, z: -288 }, { x: CENTER_X, z: -265 }, { x: 820, z: -265 }],
  ];
  group.add(groundSurface('Bay visitor center west walk', { minX: 820, maxX: MIN_X, minZ: -302, maxZ: -298 }, groundAt, materials.paving));
  group.add(groundSurface('Bay visitor center floor', { minX: MIN_X, maxX: MAX_X, minZ: MIN_Z, maxZ: MAX_Z }, groundAt, materials.floor));
  group.add(groundSurface('Bay visitor center shore walk', { minX: 873, maxX: 877, minZ: MAX_Z, maxZ: -265 }, groundAt, materials.paving));
  group.add(groundSurface('Bay visitor center boardwalk extension', { minX: 855, maxX: 881, minZ: -271, maxZ: -259 }, groundAt, materials.wood));

  const roofY = Math.max(...[[MIN_X, MIN_Z], [MIN_X, MAX_Z], [MAX_X, MIN_Z], [MAX_X, MAX_Z]].map(([x, z]) => groundAt(x, z))) + 4.5;
  const roof = { minX: MIN_X - 0.8, maxX: MAX_X + 0.8, minZ: MIN_Z - 0.8, maxZ: MAX_Z + 0.8, minY: roofY, maxY: roofY + 0.25 };
  box(materials.dark, CENTER_X, roofY + 0.125, CENTER_Z, 29.6, 0.25, 19.6);
  for (const x of [866, 875, 884]) for (const z of [-305, -295]) {
    box(materials.screen, x, roofY - 0.045, z, 5.4, 0.08, 0.12);
  }
  for (const x of [865, 869, 873, 877, 881, 885]) for (const z of [-305, -301, -297, -293]) {
    box(materials.solar, x, roofY + 0.32, z, 3.6, 0.12, 3.1);
    box(materials.frame, x, roofY + 0.39, z, 0.04, 0.02, 3.05);
  }
  function wall(x, z, width, depth) {
    const base = Math.min(groundAt(x - width / 2, z - depth / 2), groundAt(x + width / 2, z + depth / 2)) - 0.1;
    box(materials.glass, x, (base + roofY) / 2, z, width, roofY - base, depth);
    box(materials.frame, x, base + 0.28, z, width, 0.56, depth + (width > depth ? 0.04 : 0));
    box(materials.frame, x, roofY - 0.06, z, width, 0.12, depth + (width > depth ? 0.04 : 0));
    const horizontal = width > depth, length = horizontal ? width : depth;
    const count = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i <= count; i += 1) {
      const shift = -length / 2 + length * i / count;
      box(materials.frame, x + (horizontal ? shift : 0), (base + roofY) / 2, z + (horizontal ? 0 : shift), 0.11, roofY - base, 0.11);
    }
    solid(x, z, width, depth, roofY + 0.25, 'building');
  }
  wall(CENTER_X, MIN_Z, 28, 0.16);
  wall(MAX_X, CENTER_Z, 0.16, 18);
  wall(MIN_X, -305.5, 0.16, 7);
  wall(MIN_X, -294.5, 0.16, 7);
  wall(867, MAX_Z, 12, 0.16);
  wall(883, MAX_Z, 12, 0.16);
  for (const z of [-302, -298]) box(materials.frame, MIN_X, (groundAt(MIN_X, z) + roofY) / 2, z, 0.2, roofY - groundAt(MIN_X, z), 0.2);
  for (const x of [873, 877]) box(materials.frame, x, (groundAt(x, MAX_Z) + roofY) / 2, MAX_Z, 0.2, roofY - groundAt(x, MAX_Z), 0.2);
  box(materials.dark, MIN_X - 0.12, roofY - 0.64, CENTER_Z, 0.22, 1.04, 11);
  const entrance = informationBoard('TIDELINE', 'BAY COAST VISITOR CENTER', 10.4, 0.9);
  entrance.position.set(MIN_X - 0.25, roofY - 0.64, CENTER_Z); entrance.rotation.y = -Math.PI / 2; group.add(entrance);

  group.add(floorSeams(groundAt, materials.seam));

  const deskY = groundAt(873, -305);
  box(materials.wood, 873, deskY + 0.62, -305, 6, 1.24, 1.7);
  box(materials.white, 873, deskY + 1.27, -305, 6.2, 0.08, 1.9);
  box(materials.frame, 872, deskY + 1.44, -305, 0.4, 0.3, 0.32);
  box(materials.dark, 872, deskY + 1.9, -305, 1.15, 0.75, 0.1);
  box(materials.screen, 872, deskY + 1.9, -304.93, 0.98, 0.58, 0.025);
  box(materials.dark, 872, deskY + 1.33, -304.45, 1.05, 0.045, 0.34);
  for (let i = -4; i <= 4; i += 1) box(materials.frame, 872 + i * 0.1, deskY + 1.36, -304.45, 0.06, 0.012, 0.23);
  box(materials.white, 875.1, deskY + 1.34, -304.7, 0.85, 0.04, 0.55, 0.2);
  for (const x of [874.5, 874.7, 874.9]) {
    box(materials.frame, x, deskY + 1.48, -305.2, 0.14, 0.35, 0.35);
    box(materials.screen, x, deskY + 1.52, -305.01, 0.1, 0.21, 0.014);
  }
  solid(873, -305, 6.2, 1.9, deskY + 2.3);
  for (const z of [-305, -295]) {
    const y = groundAt(866, z);
    box(materials.frame, 866, y + 0.25, z, 3.5, 0.45, 1.1);
    box(materials.wood, 866, y + 0.53, z, 3.8, 0.12, 1.2);
    box(materials.wood, 866, y + 1, z - 0.52, 3.8, 0.85, 0.12);
    for (const x of [864.7, 866, 867.3]) {
      box(materials.dark, x, y + 0.57, z, 0.025, 0.014, 1.08);
      box(materials.frame, x, y + 0.24, z + 0.4, 0.12, 0.48, 0.12);
    }
    solid(866, z, 3.8, 1.2, y + 1.45);
  }
  for (const [z, title, subtitle] of [[-305, 'TIDAL LANDSCAPE', 'SHORELINE / LOW TO HIGH TIDE'], [-295, 'BAY ECOLOGY', 'TIDES / HABITATS / RESEARCH']]) {
    const y = groundAt(886.6, z);
    box(materials.dark, 886.6, y + 0.48, z, 3.2, 0.96, 3.1);
    box(materials.white, 886.6, y + 1.00, z, 3.4, 0.08, 3.3);
    box(materials.frame, 886.6, y + 1.09, z, 2.7, 0.1, 2.4);
    for (const dz of [-0.7, 0, 0.7]) box(materials.screen, 886.6, y + 1.15, z + dz, 2.15, 0.03, 0.08);
    solid(886.6, z, 3.4, 3.3, y + 2.2);
    const board = informationBoard(title, subtitle, 6, 2);
    board.position.set(MAX_X - 0.16, y + 3, z); board.rotation.y = -Math.PI / 2; group.add(board);
  }
  const tide = createTideExhibit(groundAt); group.add(tide.group);
  const tankY = groundAt(886.6, -295) + 1.18;
  box(materials.dark, 886.6, tankY + 0.05, -295, 2.35, 0.1, 1.8);
  box(materials.water, 886.6, tankY + 0.36, -295, 2.05, 0.5, 1.5);
  for (const x of [885.5, 887.7]) box(materials.glass, x, tankY + 0.5, -295, 0.06, 0.9, 1.8);
  for (const z of [-295.85, -294.15]) box(materials.glass, 886.6, tankY + 0.5, z, 2.2, 0.9, 0.06);
  for (const x of [885.5, 887.7]) for (const z of [-295.85, -294.15]) {
    box(materials.frame, x, tankY + 0.5, z, 0.07, 0.94, 0.07);
  }
  for (const z of [-295.85, -294.15]) box(materials.frame, 886.6, tankY + 0.96, z, 2.25, 0.06, 0.06);
  box(materials.frame, 887.45, tankY + 0.72, -294.27, 0.06, 0.52, 0.06);
  box(materials.screen, 887.45, tankY + 0.94, -294.27, 0.13, 0.08, 0.13);
  for (const [x, z, height] of [[886.05, -295.4, 0.55], [886.65, -294.75, 0.72], [887.15, -295.3, 0.42]]) {
    box(materials.plant, x, tankY + 0.1 + height / 2, z, 0.08, height, 0.08);
    box(materials.plant, x + 0.13, tankY + 0.15 + height / 2, z, 0.35, 0.06, 0.1, 0.35);
  }
  const foliage = new THREE.SphereGeometry(0.5, 12, 8);
  for (const [x, z] of [[864, -307], [884, -293], [850, -296]]) {
    const y = groundAt(x, z);
    box(materials.dark, x, y + 0.4, z, 1.2, 0.8, 1.2);
    box(materials.wood, x, y + 1.05, z, 0.1, 0.6, 0.1);
    for (const [dx, dy, dz, scale] of [[0, 1.65, 0, 0.95], [-0.42, 1.32, 0.1, 0.8], [0.42, 1.38, -0.1, 0.85], [0, 1.24, 0.4, 0.7], [0, 1.32, -0.4, 0.75]]) {
      const leaf = new THREE.Mesh(foliage, materials.plant); leaf.position.set(x + dx, y + dy, z + dz);
      leaf.scale.set(scale, scale * 0.75, scale); group.add(leaf);
    }
    solid(x, z, 1.3, 1.3, y + 1.9);
  }
  for (const x of [860, 865, 870, 875, 880]) {
    const y = groundAt(x, -259);
    box(materials.frame, x, y + 0.65, -259, 0.15, 1.3, 0.15);
    if (x < 880) box(materials.frame, x + 2.5, y + 1.15, -259, 5.1, 0.12, 0.12);
  }
  solid(868, -259, 26, 0.3, groundAt(868, -259) + 1.4, 'building');
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const lamp = new THREE.PointLight(0xb9ffe4, 65, 35, 2);
  lamp.position.set(CENTER_X, roofY - 0.65, CENTER_Z); group.add(lamp);
  return {
    group, colliders, roof, paths, entry: { x: 858, z: CENTER_Z }, hint: tide.hint, interact: tide.interact,
    update(position, night) { lamp.visible = Math.hypot(position.x - CENTER_X, position.z - CENTER_Z) < 50; lamp.intensity = 45 + 35 * night; },
  };
}
