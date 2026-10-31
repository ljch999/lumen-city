import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const X = 886.6, Z = -305;
const BOX = new THREE.BoxGeometry(1, 1, 1);

export function nearTideConsole(position, groundAt) {
  if (position.x < 882.9 || position.x > 884.55 || position.z < -306.4 || position.z > -303.6) return false;
  const ground = groundAt(position.x, position.z);
  return ground !== null && Math.abs(position.y - ground - PLAYER_EYE_HEIGHT) < 0.7;
}

export function createTideExhibit(groundAt) {
  const group = new THREE.Group(); group.name = 'TIDELINE tidal landscape exhibit';
  const base = groundAt(X, Z) + 1.18;
  const materials = {
    rim: new THREE.MeshStandardMaterial({ color: 0x536c6b, metalness: 0.62, roughness: 0.35 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x987f60, roughness: 0.8 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x557d59, roughness: 0.95 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe7f1e6, roughness: 0.7 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd9564e, roughness: 0.55 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xb5e5df, transparent: true, opacity: 0.2, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  };
  const batches = new Map(), transform = new THREE.Object3D();
  function box(material, x, y, z, width, height, depth, angle = 0) {
    if (!batches.has(material)) batches.set(material, []);
    transform.position.set(x, y, z); transform.rotation.set(0, angle, 0);
    transform.scale.set(width, height, depth); transform.updateMatrix();
    batches.get(material).push(transform.matrix.clone());
  }

  box(materials.rim, X, base, Z, 2.6, 0.08, 2.35);
  for (const side of [-1, 1]) {
    for (const y of [0.05, 0.68]) {
      box(materials.rim, X + side * 1.27, base + y, Z, 0.06, 0.06, 2.35);
      box(materials.rim, X, base + y, Z + side * 1.145, 2.6, 0.06, 0.06);
    }
    for (const end of [-1, 1]) box(materials.rim, X + side * 1.27, base + 0.35, Z + end * 1.145, 0.06, 0.7, 0.06);
    box(materials.glass, X + side * 1.24, base + 0.36, Z, 0.025, 0.64, 2.23);
    box(materials.glass, X, base + 0.36, Z + side * 1.11, 2.48, 0.64, 0.025);
  }

  const points = [], colors = [], indices = [], columns = 16, rows = 18;
  const sand = new THREE.Color(0xcbbd94), marsh = new THREE.Color(0x648b67), seabed = new THREE.Color(0x7fa6a0);
  function terrainHeight(dx, dz) {
    return Math.max(0.035, 0.48 - (dz + 1.05) * 0.25 + 0.055 * Math.sin(dx * 4 + dz * 1.7));
  }
  for (let row = 0; row <= rows; row += 1) for (let col = 0; col <= columns; col += 1) {
    const dx = -1.18 + 2.36 * col / columns, dz = -1.05 + 2.1 * row / rows;
    const height = terrainHeight(dx, dz);
    points.push(X + dx, base + height, Z + dz);
    const color = height > 0.36 ? marsh : height > 0.14 ? sand : seabed;
    colors.push(color.r, color.g, color.b);
    if (row && col) {
      const a = (row - 1) * (columns + 1) + col - 1, b = row * (columns + 1) + col - 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  terrain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrain.setIndex(indices); terrain.computeVertexNormals();
  const landscape = new THREE.Mesh(terrain, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide }));
  landscape.name = 'Tide exhibit shoreline'; landscape.receiveShadow = true; group.add(landscape);

  const water = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: 0x68bec0, metalness: 0.12, roughness: 0.28, transparent: true, opacity: 0.58, depthWrite: false }));
  water.name = 'Tide exhibit water'; water.scale.set(2.34, 0.018, 2.08); water.position.set(X, base, Z); group.add(water);

  // A raised boardwalk and planting remain visible above all three simulated water levels.
  for (let i = 0; i < 9; i += 1) {
    const dx = -0.92 + i * 0.18;
    box(materials.deck, X + dx, base + 0.55, Z - 0.66, 0.16, 0.05, 0.38);
  }
  for (const dx of [-0.85, -0.14, 0.57]) {
    box(materials.rim, X + dx, base + 0.37, Z - 0.79, 0.035, 0.35, 0.035);
    box(materials.rim, X + dx, base + 0.37, Z - 0.53, 0.035, 0.35, 0.035);
  }
  for (const dz of [-0.79, -0.53]) box(materials.rim, X - 0.16, base + 0.61, Z + dz, 1.62, 0.035, 0.035);
  for (const [dx, dz] of [[-0.94, -0.9], [-0.61, -0.95], [0.42, -0.94], [0.79, -0.82], [0.98, -0.58], [-0.98, -0.3]]) {
    const y = base + terrainHeight(dx, dz);
    for (const [offset, height] of [[-0.04, 0.19], [0, 0.27], [0.04, 0.22]]) {
      box(materials.plant, X + dx + offset, y + height / 2, Z + dz, 0.028, height, 0.028);
    }
  }
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true; group.add(mesh);
  }

  const buoy = new THREE.Group(); buoy.name = 'Tide exhibit floating buoy';
  const buoyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.07, 12), materials.white);
  const buoyMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 10), materials.red);
  buoyMast.position.y = 0.12; buoy.add(buoyBase, buoyMast); buoy.position.set(X + 0.65, base, Z + 0.72); group.add(buoy);

  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('海岸访客中心无法创建潮汐展示屏：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.56), new THREE.MeshBasicMaterial({ map: texture }));
  display.name = 'Tide exhibit control display'; display.position.set(X - 1.61, base - 0.57, Z); display.rotation.y = -Math.PI / 2; group.add(display);
  const modes = [
    { title: '01  /  LOW TIDE', subtitle: 'EXPOSED SHORE  ·  MODEL', level: 0.11, message: '潮汐模型：低潮，露出海岸' },
    { title: '02  /  MID TIDE', subtitle: 'TRANSITION  ·  MODEL', level: 0.25, message: '潮汐模型：中潮，海水逐渐上涨' },
    { title: '03  /  HIGH TIDE', subtitle: 'FLOODED SHORE  ·  MODEL', level: 0.40, message: '潮汐模型：高潮，海水覆盖低地' },
  ];
  let selected = 0;
  function show() {
    const mode = modes[selected];
    ctx.fillStyle = '#173d42'; ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = '#9fe0d1'; ctx.font = 'bold 31px sans-serif'; ctx.fillText('TIDELINE  /  TIDAL LANDSCAPE', 32, 48);
    ctx.fillStyle = '#f2f7e7'; ctx.font = 'bold 64px sans-serif'; ctx.fillText(mode.title, 32, 131);
    ctx.fillStyle = '#b7d7cb'; ctx.font = '28px sans-serif'; ctx.fillText(mode.subtitle, 34, 183);
    for (let i = 0; i < modes.length; i += 1) { ctx.fillStyle = i === selected ? '#79dcc9' : '#4a716b'; ctx.fillRect(34 + i * 120, 217, 96, 8); }
    texture.needsUpdate = true;
    water.position.y = base + mode.level; buoy.position.y = water.position.y + 0.055;
  }
  show();
  return {
    group,
    hint(position) { return nearTideConsole(position, groundAt) ? '潮汐沙盘 · 按 E 或点击互动切换低潮 / 中潮 / 高潮' : ''; },
    interact() { selected = (selected + 1) % modes.length; show(); return { message: modes[selected].message }; },
  };
}
