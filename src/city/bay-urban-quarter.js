import * as THREE from 'three';
import { createBayPlanting } from './bay-planting.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 12);
const RING = new THREE.TorusGeometry(1, 0.075, 6, 32);
const UP = new THREE.Vector3(0, 1, 0);

function pavement(name, bounds, groundAt, material) {
  const columns = Math.ceil((bounds.maxX - bounds.minX) / 2), rows = Math.ceil((bounds.maxZ - bounds.minZ) / 2);
  const positions = [], indices = [];
  for (let row = 0; row <= rows; row += 1) for (let col = 0; col <= columns; col += 1) {
    const x = THREE.MathUtils.lerp(bounds.minX, bounds.maxX, col / columns);
    const z = THREE.MathUtils.lerp(bounds.minZ, bounds.maxZ, row / rows);
    const y = groundAt(x, z);
    if (y === null) throw new Error(`海屿街区铺装没有地面：${name} (${x}, ${z})`);
    positions.push(x, y + 0.055, z);
    if (row && col) {
      const a = (row - 1) * (columns + 1) + col - 1, b = row * (columns + 1) + col - 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.receiveShadow = true;
  return mesh;
}

function board(title, subtitle, width, height, background = '#17494b') {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海屿街区无法绘制标识 ${title}：Canvas 2D 不可用`);
  context.fillStyle = background; context.fillRect(0, 0, 1024, 256);
  context.fillStyle = '#e0faf1'; context.font = 'bold 78px sans-serif'; context.fillText(title, 40, 105);
  context.fillStyle = '#b8d9cd'; context.font = '35px sans-serif'; context.fillText(subtitle, 42, 169);
  context.fillStyle = '#8ed5be'; context.fillRect(42, 201, 450, 6);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.22, side: THREE.DoubleSide }));
}

export function createBayUrbanQuarter(groundAt) {
  const group = new THREE.Group(), colliders = [], roofs = [], batches = new Map(), transform = new THREE.Object3D();
  group.name = 'Bay Island urban quarter';
  group.add(createBayPlanting(groundAt));
  const m = {
    walk: new THREE.MeshStandardMaterial({ color: 0xb1c1b7, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xd6ddd3, roughness: 0.87 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x233d43, roughness: 0.55, metalness: 0.3 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x73908a, roughness: 0.5, metalness: 0.45 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe5e9df, roughness: 0.74 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x80beba, transparent: true, opacity: 0.25, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9b765a, roughness: 0.82 }),
    green: new THREE.MeshStandardMaterial({ color: 0x47765a, roughness: 1 }),
    light: new THREE.MeshStandardMaterial({ color: 0xb9f6e3, emissive: 0x6ecfb7, emissiveIntensity: 0.6 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe0a3, emissive: 0xe8a866, emissiveIntensity: 0.55 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x8de5d2, emissive: 0x4da997, emissiveIntensity: 0.35 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb75849, metalness: 0.32, roughness: 0.5 }),
    teal: new THREE.MeshStandardMaterial({ color: 0x459892, metalness: 0.32, roughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x232f31, roughness: 0.94 }),
    coffee: new THREE.MeshStandardMaterial({ color: 0x6f4731, roughness: 0.65 }),
  };
  function instance(geometry, material, position, scale, quaternion) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    transform.position.set(...position); transform.scale.set(...scale);
    if (quaternion) transform.quaternion.copy(quaternion); else transform.quaternion.identity();
    transform.updateMatrix(); materials.get(material).push(transform.matrix.clone());
  }
  const box = (material, x, y, z, width, height, depth) => instance(BOX, material, [x, y, z], [width, height, depth]);
  const cylinder = (material, x, y, z, radius, height) => instance(CYLINDER, material, [x, y, z], [radius, height, radius]);
  function rod(material, a, b, radius) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
    instance(CYLINDER, material, start.clone().add(end).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius], new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()));
  }
  function solid(x, z, width, depth, top, kind = 'prop') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top, flightMaxY: top });
  }
  function wall(x, z, width, depth, roofY, material) {
    const base = Math.min(groundAt(x - width / 2, z - depth / 2), groundAt(x + width / 2, z + depth / 2)) - 0.08;
    const middle = (base + roofY) / 2;
    box(material, x, middle, z, width, roofY - base, depth);
    box(m.frame, x, base + 0.23, z, width, 0.46, depth);
    box(m.frame, x, roofY - 0.06, z, width, 0.12, depth);
    const horizontal = width > depth, length = horizontal ? width : depth, count = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i <= count; i += 1) {
      const offset = -length / 2 + length * i / count;
      box(m.frame, x + (horizontal ? offset : 0), middle, z + (horizontal ? 0 : offset), 0.1, roofY - base, 0.1);
    }
    solid(x, z, width, depth, roofY + 0.25, 'building');
  }
  function building(name, bounds, doorX, height, sideMaterial) {
    group.add(pavement(`${name} floor`, bounds, groundAt, m.floor));
    const { minX, maxX, minZ, maxZ } = bounds, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const roofY = Math.max(...[[minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]].map(([x, z]) => groundAt(x, z))) + height;
    const roof = { minX: minX - 0.6, maxX: maxX + 0.6, minZ: minZ - 0.6, maxZ: maxZ + 0.6, minY: roofY, maxY: roofY + 0.25 };
    roofs.push(roof);
    box(m.dark, cx, roofY + 0.125, cz, maxX - minX + 1.2, 0.25, maxZ - minZ + 1.2);
    wall(cx, minZ, maxX - minX, 0.14, roofY, m.dark);
    wall(minX, cz, 0.14, maxZ - minZ, roofY, sideMaterial);
    wall(maxX, cz, 0.14, maxZ - minZ, roofY, m.glass);
    const left = doorX - 2.2, right = doorX + 2.2;
    wall((minX + left) / 2, maxZ, left - minX, 0.14, roofY, m.glass);
    wall((right + maxX) / 2, maxZ, maxX - right, 0.14, roofY, m.glass);
    for (const x of [left, right]) box(m.frame, x, (groundAt(x, maxZ) + roofY) / 2, maxZ, 0.18, roofY - groundAt(x, maxZ), 0.18);
    return { roofY, bounds, doorX };
  }
  function sign(text, subtitle, x, y, z, width, color) {
    box(m.dark, x, y, z - 0.09, width + 0.3, 1.1, 0.18);
    const mesh = board(text, subtitle, width, 0.93, color); mesh.position.set(x, y, z + 0.015); group.add(mesh);
  }
  function planter(x, z) {
    const y = groundAt(x, z);
    box(m.dark, x, y + 0.38, z, 1.5, 0.76, 1.5);
    cylinder(m.wood, x, y + 1, z, 0.08, 0.5);
    for (const [dx, dy, dz, radius] of [[0, 1.55, 0, 0.7], [-0.42, 1.35, 0.1, 0.48], [0.42, 1.4, -0.15, 0.52], [0, 1.28, 0.42, 0.46]]) cylinder(m.green, x + dx, y + dy, z + dz, radius, 0.46);
    solid(x, z, 1.6, 1.6, y + 1.9);
  }
  function bicycle(x, z, frame) {
    const y = groundAt(x, z);
    for (const wx of [x - 0.67, x + 0.67]) {
      instance(RING, m.rubber, [wx, y + 0.38, z], [0.38, 0.38, 0.38]);
      instance(RING, m.frame, [wx, y + 0.38, z + 0.012], [0.33, 0.33, 0.33]);
      for (let i = 0; i < 8; i += 1) {
        const angle = i * Math.PI / 8, dx = Math.cos(angle) * 0.32, dy = Math.sin(angle) * 0.32;
        rod(m.frame, [wx - dx, y + 0.38 - dy, z], [wx + dx, y + 0.38 + dy, z], 0.006);
      }
    }
    const rear = [x - 0.67, y + 0.38, z], seat = [x - 0.28, y + 0.84, z], crank = [x, y + 0.38, z], head = [x + 0.48, y + 0.83, z], front = [x + 0.67, y + 0.38, z];
    for (const [a, b] of [[rear, seat], [seat, crank], [crank, rear], [crank, head], [head, seat], [head, front]]) rod(frame, a, b, 0.03);
    rod(m.frame, seat, [x - 0.32, y + 1.02, z], 0.025);
    box(m.rubber, x - 0.35, y + 1.03, z, 0.3, 0.06, 0.16);
    rod(m.frame, head, [x + 0.48, y + 1.05, z], 0.024);
    rod(m.frame, [x + 0.48, y + 1.05, z - 0.3], [x + 0.48, y + 1.05, z + 0.3], 0.024);
    solid(x, z, 1.8, 0.9, y + 1.15);
  }

  const paths = [
    [{ x: 820, z: -370 }, { x: 862, z: -370 }, { x: 898, z: -370 }],
    [{ x: 862, z: -370 }, { x: 862, z: -389 }],
    [{ x: 898, z: -370 }, { x: 898, z: -387 }],
  ];
  group.add(pavement('Bay quarter central walk', { minX: 820, maxX: 901, minZ: -372.5, maxZ: -367.5 }, groundAt, m.walk));
  group.add(pavement('Bay quarter mobility approach', { minX: 859.5, maxX: 864.5, minZ: -393, maxZ: -372.5 }, groundAt, m.walk));
  group.add(pavement('Bay quarter cafe approach', { minX: 895.5, maxX: 900.5, minZ: -391, maxZ: -372.5 }, groundAt, m.walk));
  const mobility = building('Bay mobility hub', { minX: 853, maxX: 871, minZ: -409, maxZ: -393 }, 862, 5.3, m.white);
  const cafe = building('Bay terrace cafe', { minX: 887, maxX: 909, minZ: -409, maxZ: -391 }, 898, 5.8, m.glass);
  sign('BAY CYCLE', 'REPAIR  /  CHARGING  /  CITY MOBILITY', 862, mobility.roofY - 0.75, -392.85, 12.5, '#185459');
  sign('TIDAL TABLE', 'COFFEE  /  COAST  /  COMMUNITY', 898, cafe.roofY - 0.75, -390.85, 14.5, '#5b4738');

  const mobilityY = groundAt(866, -405.5);
  box(m.wood, 866, mobilityY + 0.62, -405.5, 6, 1.24, 1.5);
  box(m.white, 866, mobilityY + 1.26, -405.5, 6.2, 0.08, 1.7);
  box(m.dark, 867, mobilityY + 1.72, -405.5, 1.2, 0.75, 0.1);
  box(m.screen, 867, mobilityY + 1.72, -405.43, 1.05, 0.58, 0.025);
  box(m.frame, 857, mobilityY + 2.35, -408.78, 5, 2.05, 0.1);
  box(m.dark, 857, mobilityY + 2.35, -408.7, 4.8, 1.85, 0.04);
  for (const x of [855.25, 856.15, 857.05, 857.95, 858.85]) {
    box(m.light, x, mobilityY + 3.05, -408.65, 0.12, 0.12, 0.04);
  }
  for (const x of [855.25, 856.15, 857.05]) {
    rod(m.frame, [x, mobilityY + 1.95, -408.58], [x, mobilityY + 2.68, -408.58], 0.035);
    rod(m.frame, [x, mobilityY + 2.68, -408.58], [x - 0.18, mobilityY + 2.86, -408.58], 0.035);
    rod(m.frame, [x, mobilityY + 2.68, -408.58], [x + 0.18, mobilityY + 2.86, -408.58], 0.035);
  }
  rod(m.red, [857.95, mobilityY + 1.98, -408.58], [857.95, mobilityY + 2.54, -408.58], 0.055);
  rod(m.frame, [857.95, mobilityY + 2.54, -408.58], [857.95, mobilityY + 2.87, -408.58], 0.025);
  box(m.screen, 858.85, mobilityY + 2.4, -408.59, 0.45, 0.7, 0.06);
  box(m.wood, 857, mobilityY + 0.63, -406.35, 5.8, 1.26, 1.45);
  box(m.white, 857, mobilityY + 1.3, -406.35, 6, 0.08, 1.6);
  box(m.dark, 858.5, mobilityY + 1.47, -406.35, 0.55, 0.28, 0.45);
  rod(m.frame, [858.3, mobilityY + 1.62, -406.35], [858.7, mobilityY + 1.62, -406.35], 0.045);
  solid(857, -406.35, 6, 1.6, mobilityY + 1.7);
  solid(866, -405.5, 6.2, 1.7, mobilityY + 2.15);
  bicycle(857, -400, m.red); bicycle(868, -399, m.teal);
  for (const x of [855.5, 868.5]) box(m.light, x, mobility.roofY - 0.07, -401, 4.5, 0.08, 0.12);
  for (const x of [855, 858, 861, 864, 867, 870]) box(m.frame, x, mobility.roofY + 0.32, -403, 2.4, 0.12, 6.5);
  roofs[0].maxY = mobility.roofY + 0.38;

  const cafeY = groundAt(903, -405.6);
  box(m.wood, 903, cafeY + 0.65, -405.6, 8, 1.3, 1.7);
  box(m.white, 903, cafeY + 1.32, -405.6, 8.2, 0.08, 1.9);
  solid(903, -405.6, 8.2, 1.9, cafeY + 1.4);
  box(m.dark, 904.5, cafeY + 1.72, -405.7, 1.65, 0.72, 0.65);
  box(m.frame, 904.5, cafeY + 2.11, -405.7, 1.75, 0.06, 0.7);
  box(m.screen, 904.5, cafeY + 1.9, -405.35, 0.62, 0.12, 0.025);
  for (const x of [904.15, 904.85]) {
    cylinder(m.frame, x, cafeY + 1.55, -405.3, 0.08, 0.2);
    cylinder(m.white, x, cafeY + 1.4, -405.16, 0.12, 0.2);
  }
  for (const x of [899.7, 900.05, 900.4, 900.75]) {
    cylinder(m.white, x, cafeY + 1.46, -405.5, 0.11, 0.2);
    cylinder(m.coffee, x, cafeY + 1.57, -405.5, 0.09, 0.02);
  }
  for (const y of [2.0, 2.8, 3.6]) {
    box(m.wood, 902.5, cafeY + y, -408.76, 8.5, 0.08, 0.35);
    for (const x of [899, 900.5, 902, 903.5, 905]) cylinder(m.white, x, cafeY + y + 0.18, -408.65, 0.12, 0.3);
  }
  const menu = board('TODAY AT TIDAL', 'COFFEE  /  TEA  /  LIGHT BITES', 5.5, 1.5, '#4b3c32');
  menu.position.set(890.5, cafeY + 3.2, -408.82); group.add(menu);
  function table(x, z, outdoor) {
    const y = groundAt(x, z);
    cylinder(m.frame, x, y + 0.42, z, 0.08, 0.84);
    cylinder(outdoor ? m.wood : m.white, x, y + 0.87, z, 0.95, 0.12);
    for (const dx of [-1.35, 1.35]) {
      cylinder(m.frame, x + dx, y + 0.22, z, 0.06, 0.44);
      cylinder(m.wood, x + dx, y + 0.47, z, 0.35, 0.1);
    }
    solid(x, z, 3.7, 2.2, y + 1);
  }
  table(892, -398, false); table(891, -382, true); table(906, -382, true);
  planter(855, -394.5); planter(908, -394.5); planter(878, -380);
  for (const x of [891, 898, 905]) {
    const y = groundAt(x, -388);
    box(m.wood, x, cafe.roofY - 0.45, -388.4, 6.8, 0.16, 4.8);
    box(m.warm, x, cafe.roofY - 0.55, -388.4, 5, 0.06, 0.08);
    if (x !== 898) { box(m.frame, x, (y + cafe.roofY - 0.45) / 2, -386, 0.12, cafe.roofY - 0.45 - y, 0.12); solid(x, -386, 0.2, 0.2, cafe.roofY); }
  }
  roofs.push({ minX: 887.6, maxX: 908.4, minZ: -390.8, maxZ: -386, minY: cafe.roofY - 0.53, maxY: cafe.roofY - 0.37 });
  for (const x of [891, 898, 905]) box(m.warm, x, cafe.roofY - 0.07, -401, 4.5, 0.08, 0.12);
  for (const x of [839, 875]) {
    const y = groundAt(x, -365);
    box(m.frame, x, y + 0.35, -365, 3.6, 0.5, 1);
    box(m.wood, x, y + 0.65, -365, 3.8, 0.12, 1.1);
    solid(x, -365, 3.8, 1.1, y + 0.8);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const mobilityLight = new THREE.PointLight(0xb7f4e2, 55, 28, 2), cafeLight = new THREE.PointLight(0xffd09a, 55, 30, 2);
  mobilityLight.position.set(862, mobility.roofY - 0.55, -401); cafeLight.position.set(898, cafe.roofY - 0.55, -400);
  group.add(mobilityLight, cafeLight);
  return {
    group, colliders, roofs, paths,
    mobilityEntry: { x: 862, z: -389 }, cafeEntry: { x: 898, z: -387 },
    routes: [
      { points: [{ x: 820, z: -370 }, { x: 862, z: -370 }, { x: 862, z: -389 }, { x: 862, z: -400 }], capacity: 1, pauseEnd: 9 },
      { points: [{ x: 820, z: -370 }, { x: 898, z: -370 }, { x: 898, z: -387 }, { x: 898, z: -394 }, { x: 897, z: -401 }], capacity: 1, pauseEnd: 9 },
    ],
    update(position, night) {
      mobilityLight.visible = Math.hypot(position.x - 862, position.z + 401) < 42;
      cafeLight.visible = Math.hypot(position.x - 898, position.z + 400) < 42;
      mobilityLight.intensity = 45 + 25 * night; cafeLight.intensity = 45 + 35 * night;
    },
  };
}
