import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const CANOPY_BOOKS = { x: 22.5, z: -67.5, ceiling: 4.42, entranceX: 22.5, entranceZ: -57.2 };
export const CANOPY_DISPLAY = { x: 0, z: 3.5, width: 3.1, depth: 1.8 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 20);
const LEAF = new THREE.SphereGeometry(1, 10, 6);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb8a489, roughness: 0.82 }),
  floorJoint: new THREE.MeshStandardMaterial({ color: 0x776757, roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xd4d0bf, roughness: 0.92 }),
  oak: new THREE.MeshStandardMaterial({ color: 0x947354, roughness: 0.77 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x293b3c, roughness: 0.56, metalness: 0.16 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb99a6b, metalness: 0.58, roughness: 0.39 }),
  green: new THREE.MeshStandardMaterial({ color: 0x536f5e, roughness: 0.95 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xe3d9bd, roughness: 0.85 }),
  pages: new THREE.MeshStandardMaterial({ color: 0xe6ddc8, roughness: 0.96 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x5b805f, roughness: 0.94 }),
};
const bookColors = [0x3f6663, 0x9c6757, 0xc8a676, 0x6d7882, 0x496853, 0x925f65, 0xc9c2aa, 0x434e58]
  .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));

export function canopyBooksArea(x, z) {
  return Math.abs(x) <= 10.5 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS;
}

export function canopyBooksSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.2 + PLAYER_RADIUS && Math.abs(z) <= 9.3 + PLAYER_RADIUS && feet + 0.2 >= CANOPY_BOOKS.ceiling;
  const canopy = Math.abs(x) <= 3.7 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function graphic(title, subtitle, colors, cover = false) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = cover ? 640 : 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANOPY BOOKS 无法创建书店图文：Canvas 2D 不可用');
  ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (cover) {
    ctx.fillStyle = colors[1];
    ctx.fillRect(38, 120, 436, 8);
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath(); ctx.arc(256, 350, 42 + 26 * i, Math.PI * 1.03, Math.PI * 1.97); ctx.lineWidth = 8; ctx.strokeStyle = colors[1]; ctx.stroke();
    }
    ctx.fillStyle = colors[2]; ctx.fillRect(38, 485, 436, 8);
    ctx.font = 'bold 42px sans-serif'; ctx.fillText(title, 38, 86);
    ctx.font = '24px sans-serif'; ctx.fillText(subtitle, 38, 558);
  } else {
    ctx.fillStyle = colors[1]; ctx.fillRect(25, 28, 7, 120);
    ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, 52, 80);
    ctx.fillStyle = colors[2]; ctx.font = '24px sans-serif'; ctx.fillText(subtitle, 54, 132);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.86 });
}

export function createCanopyBooks(palette) {
  const group = new THREE.Group(), colliders = [], bookBatches = bookColors.map(() => []);
  group.name = 'Canopy books shop';
  const { frame, lobbyGlass: glazing, warm, cool } = palette;
  function box(material, name, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(BOX, material);
    mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function cylinder(material, name, x, y, z, radius, height) {
    const mesh = new THREE.Mesh(CYLINDER, material);
    mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(radius, height, radius); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function solid(x, z, w, d, top = CANOPY_BOOKS.ceiling, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: top });
  }
  function spine(x, y, z, width, height, depth, variant) {
    bookBatches[((variant % bookColors.length) + bookColors.length) % bookColors.length].push([x, y, z, width, height, depth]);
  }
  function shelf(x, z) {
    box(materials.oak, 'bookcase base', x, 0.12, z, 1.35, 0.24, 6.8);
    box(materials.oak, 'bookcase center partition', x, 1.3, z, 0.12, 2.4, 6.8);
    for (const end of [-1, 1]) box(materials.oak, 'bookcase end panel', x, 1.3, z + end * 3.35, 1.35, 2.4, 0.1);
    for (const level of [0.35, 0.86, 1.37, 1.88, 2.39]) {
      box(materials.oak, 'bookcase shelf', x, level, z, 1.35, 0.07, 6.7);
      if (level > 2) continue;
      for (const side of [-1, 1]) for (let i = 0; i < 29; i += 1) {
        const height = 0.27 + (i * 13 % 11) * 0.012;
        const depth = 0.15 + (i * 7 % 5) * 0.018;
        spine(x + side * 0.35, level + 0.035 + height / 2, z - 3.15 + i * 0.225, 0.46, height, depth, i + Math.round(level * 4) + (side + 1));
      }
    }
    solid(x, z, 1.35, 6.8, 2.5, 'landmark');
  }
  function plant(x, z) {
    cylinder(materials.cream, 'bookshop plant pot', x, 0.35, z, 0.38, 0.7);
    cylinder(materials.oak, 'bookshop plant stem', x, 1.12, z, 0.045, 0.9);
    const foliage = new THREE.InstancedMesh(LEAF, materials.leaves, 24), transform = new THREE.Object3D();
    foliage.name = 'bookshop foliage';
    for (let i = 0; i < 24; i += 1) {
      const level = Math.floor(i / 6), angle = i * Math.PI / 3 + level * 0.28;
      transform.position.set(x + Math.cos(angle) * 0.23, 0.9 + level * 0.19, z + Math.sin(angle) * 0.23);
      transform.rotation.set(0, -angle, 0.25); transform.scale.set(0.38, 0.09, 0.15); transform.updateMatrix();
      foliage.setMatrixAt(i, transform.matrix);
    }
    foliage.instanceMatrix.needsUpdate = true; group.add(foliage);
    solid(x, z, 0.8, 0.8, 1.9, 'landmark');
  }

  box(materials.floor, 'bookshop floor', 0, -0.04, 0, 20.4, 0.08, 18.6);
  for (let x = -9; x <= 9; x += 1.5) box(materials.floorJoint, 'floor board joint', x, 0.006, 0, 0.015, 0.008, 18.4);
  box(materials.plaster, 'bookshop ceiling', 0, 4.57, 0, 20.4, 0.3, 18.6);
  box(materials.dark, 'bookshop rear wall', 0, 2.2, -9.2, 20.4, 4.4, 0.2); solid(0, -9.2, 20.4, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 10.1;
    box(materials.plaster, 'bookshop side wall', x, 2.2, 0, 0.2, 4.4, 18.4); solid(x, 0, 0.2, 18.4);
    box(glazing, 'bookshop front window', side * 6.1, 2.1, 9.2, 8, 3.9, 0.08);
    box(materials.dark, 'bookshop front sill', side * 6.1, 0.19, 9.2, 8, 0.38, 0.18); solid(side * 6.1, 9.2, 8, 0.18);
    for (const dx of [-3.9, -1.95, 0, 1.95, 3.9]) box(frame, 'bookshop window mullion', side * 6.1 + dx, 2.1, 9.2, 0.09, 4.2, 0.18);
    box(frame, 'bookshop open door edge', side * 2.06, 1.75, 9.24, 0.15, 3.5, 0.14);
    box(materials.brass, 'bookshop door pull', side * 1.92, 1.25, 9.32, 0.06, 0.52, 0.07);
  }
  box(materials.dark, 'bookshop fascia', 0, 4.14, 9.2, 20.4, 0.58, 0.22);
  box(materials.oak, 'bookshop entrance canopy', 0, 3.62, 9.55, 7.4, 0.2, 1.3);
  box(warm, 'bookshop canopy light', 0, 3.5, 9.55, 7.1, 0.04, 1.1);
  for (const x of [-8.8, -7.4, 7.4, 8.8]) box(materials.brass, 'bookshop facade fin', x, 2.1, 9.34, 0.08, 3.7, 0.16);

  const wallSign = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 2.88), graphic('CANOPY BOOKS', 'READ  /  THINK  /  DISCOVER', ['#294140', '#f1e4c9', '#c6aa7c']));
  wallSign.name = 'Canopy books wall graphic'; wallSign.position.set(0, 2.88, -9.08); group.add(wallSign);
  for (const x of [-3.25, 3.25]) {
    shelf(x, -2.1);
    const section = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.38), graphic(x < 0 ? 'DESIGN' : 'CULTURE', 'BOOKS  /  IDEAS', ['#34544c', '#f1e4c9', '#d0b684']));
    section.name = 'bookcase section label'; section.position.set(x, 1.92, 1.36); group.add(section);
    for (const y of [0.7, 1.05, 1.4]) box(materials.brass, 'bookcase end trim', x, y, 1.365, 0.86, 0.025, 0.02);
  }
  for (const side of [-1, 1]) {
    const x = side * 9.4;
    box(materials.oak, 'wall bookcase back', x, 1.43, -3.6, 0.86, 2.65, 9.4);
    for (const level of [0.3, 0.82, 1.34, 1.86, 2.38]) {
      box(materials.oak, 'wall bookcase shelf', x, level, -3.6, 1, 0.07, 9.3);
      if (level > 2) continue;
      for (let i = 0; i < 39; i += 1) {
        const height = 0.28 + (i * 11 % 10) * 0.013;
        spine(x - side * 0.22, level + 0.035 + height / 2, -8 + i * 0.225, 0.45, height, 0.15 + (i % 4) * 0.025, i + Math.round(level * 5) + side);
      }
    }
    solid(x, -3.6, 1, 9.4, 2.8, 'landmark');
  }

  box(materials.green, 'bookshop display rug', 0, 0.014, 3.5, 4.5, 0.018, 2.8);
  for (const x of [-2.1, 2.1]) box(materials.cream, 'rug stitched edge', x, 0.025, 3.5, 0.025, 0.004, 2.55);
  for (const z of [2.23, 4.77]) box(materials.cream, 'rug stitched edge', 0, 0.025, z, 4.2, 0.004, 0.025);
  box(materials.oak, 'curated display table', CANOPY_DISPLAY.x, 0.69, CANOPY_DISPLAY.z, CANOPY_DISPLAY.width, 0.14, CANOPY_DISPLAY.depth);
  for (const x of [-1.25, 1.25]) for (const z of [2.85, 4.15]) box(materials.dark, 'display table leg', x, 0.31, z, 0.09, 0.62, 0.09);
  solid(CANOPY_DISPLAY.x, CANOPY_DISPLAY.z, CANOPY_DISPLAY.width, CANOPY_DISPLAY.depth, 1.1, 'landmark');
  const covers = [
    ['FORM / SPACE', 'ARCHITECTURE IN THE CITY', ['#365c58', '#e9d5a9', '#d29472']],
    ['AFTER RAIN', 'STORIES FOR A QUIET EVENING', ['#8d655d', '#f1e5c7', '#c1d7c7']],
    ['LUMEN CITY', 'A FIELD GUIDE TO THE STREETS', ['#364959', '#d5b47a', '#a9d4c8']],
    ['GREEN LINES', 'GARDENS AND NEW IDEAS', ['#73845d', '#f0e1b8', '#cf9c76']],
  ].map(([title, subtitle, colors]) => graphic(title, subtitle, colors, true));
  for (let i = 0; i < covers.length; i += 1) {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.06), covers[i]);
    cover.name = 'featured book cover'; cover.position.set(-1.02 + i * 0.68, 1.13, 3.22); cover.rotation.x = -0.1; group.add(cover);
    box(materials.pages, 'featured book pages', -1.02 + i * 0.68, 0.79, 3.95, 0.57, 0.08, 0.75);
  }

  box(materials.dark, 'bookshop checkout counter', -6.55, 0.62, 6.1, 3.6, 1.24, 1.5);
  box(materials.oak, 'bookshop checkout surface', -6.55, 1.27, 6.1, 3.72, 0.08, 1.62); solid(-6.55, 6.1, 3.72, 1.62, 1.65, 'landmark');
  box(materials.dark, 'bookshop payment terminal', -5.5, 1.51, 5.98, 0.55, 0.38, 0.12);
  box(cool, 'bookshop payment display', -5.5, 1.51, 5.9, 0.46, 0.27, 0.02);
  for (let i = 0; i < 3; i += 1) box(materials.pages, 'checkout book stack', -7.3, 1.34 + i * 0.075, 6, 0.7, 0.06, 0.48);
  box(materials.green, 'reading sofa seat', 6.4, 0.48, 6.1, 3.3, 0.24, 1.2);
  box(materials.green, 'reading sofa back', 6.4, 1, 6.64, 3.3, 0.85, 0.16);
  for (const x of [5.1, 7.7]) box(materials.dark, 'reading sofa leg', x, 0.22, 6.1, 0.12, 0.44, 0.9);
  solid(6.4, 6.1, 3.3, 1.2, 1.45, 'landmark');
  plant(-8.7, 7.8); plant(8.7, 7.8);

  const transform = new THREE.Object3D();
  bookBatches.forEach((parts, index) => {
    const batch = new THREE.InstancedMesh(BOX, bookColors[index], parts.length);
    batch.name = 'bookshop book spines'; batch.receiveShadow = true;
    parts.forEach(([x, y, z, sx, sy, sz], slot) => {
      transform.position.set(x, y, z); transform.scale.set(sx, sy, sz); transform.updateMatrix(); batch.setMatrixAt(slot, transform.matrix);
    });
    batch.instanceMatrix.needsUpdate = true; group.add(batch);
  });
  for (const x of [-7.5, 0, 7.5]) {
    box(materials.dark, 'bookshop ceiling rail', x, 4.34, 0, 0.08, 0.08, 15.2);
    for (const z of [-6, 0, 6]) {
      cylinder(materials.dark, 'bookshop spotlight', x, 4.18, z, 0.13, 0.25);
      cylinder(warm, 'bookshop spotlight lens', x, 4.04, z, 0.1, 0.04);
    }
  }
  const light = new THREE.PointLight(0xffe2be, 50, 26, 2); light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  return { group, colliders, update(visual, night) {
    light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 50 + night * 18;
  } };
}
