import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const GREENWAY_LAB = { x: -22.5, z: 67.5, ceiling: 4.42, entranceX: -22.5, entranceZ: 57.2 };
const SCENARIOS = [
  { label: '街区原型', title: 'URBAN BASELINE', color: '#e4bd79', dots: 18, speed: 0.7 },
  { label: '绿化演示', title: 'GREEN NETWORK', color: '#8ee6b2', dots: 12, speed: 1.1 },
  { label: '清洁能源演示', title: 'CLEAN ENERGY', color: '#9ddfe9', dots: 8, speed: 0.9 },
];

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const stemGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const leafGeometry = new THREE.SphereGeometry(0.5, 8, 6);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb3bdb3, roughness: 0.88 }),
  path: new THREE.MeshStandardMaterial({ color: 0x719888, roughness: 0.86 }),
  white: new THREE.MeshStandardMaterial({ color: 0xd7ded2, roughness: 0.78 }),
  charcoal: new THREE.MeshStandardMaterial({ color: 0x29413f, metalness: 0.2, roughness: 0.62 }),
  green: new THREE.MeshStandardMaterial({ color: 0x46735c, roughness: 0.83 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x76a47b, roughness: 0.9 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xba9367, metalness: 0.52, roughness: 0.4 }),
  halo: new THREE.MeshStandardMaterial({ color: 0x9ef3cf, emissive: 0x5cb79d, emissiveIntensity: 1.4, roughness: 0.4 }),
  vessel: new THREE.MeshStandardMaterial({ color: 0x9bd4c0, transparent: true, opacity: 0.2, roughness: 0.18, metalness: 0.08, depthWrite: false, side: THREE.DoubleSide }),
};

export function greenwayLabArea(x, z) {
  return Math.abs(x) <= 10.5 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS;
}

export function greenwayLabSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.2 + PLAYER_RADIUS && Math.abs(z) <= 9.3 + PLAYER_RADIUS && feet + 0.2 >= GREENWAY_LAB.ceiling;
  const canopy = Math.abs(x) <= 3.7 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

export function nearGreenwayConsole(position) {
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.hypot(position.x - GREENWAY_LAB.x, position.z - (GREENWAY_LAB.z - 1.65)) < 1.9;
}

function scenarioDisplay() {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('GREENWAY 情景演示无法创建屏幕：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture });
  function draw(index) {
    const scenario = SCENARIOS[index];
    ctx.fillStyle = '#102d2a'; ctx.fillRect(0, 0, 768, 384);
    ctx.fillStyle = '#b4d7c5'; ctx.font = 'bold 25px sans-serif'; ctx.fillText('GREENWAY  /  ECO SCENARIOS', 28, 40);
    ctx.fillStyle = scenario.color; ctx.font = 'bold 43px sans-serif'; ctx.fillText(scenario.title, 28, 100);
    ctx.fillStyle = '#d1e8d9'; ctx.font = '21px sans-serif'; ctx.fillText('ILLUSTRATIVE MODEL  /  NOT LIVE DATA', 30, 133);
    ctx.fillStyle = '#264b42'; ctx.fillRect(28, 161, 450, 119);
    for (let i = 0; i < 12; i += 1) {
      const height = 24 + (i * 19 % 63);
      ctx.fillStyle = i % 3 === index ? scenario.color : '#6f9c87';
      ctx.fillRect(43 + i * 35, 262 - height, 20, height);
    }
    for (let i = 0; i < SCENARIOS.length; i += 1) {
      ctx.fillStyle = i === index ? scenario.color : '#527366';
      ctx.fillRect(520, 168 + i * 38, 20, 20);
      ctx.fillStyle = i === index ? '#e5f6e9' : '#88a99a';
      ctx.font = '19px sans-serif'; ctx.fillText(SCENARIOS[i].title, 552, 185 + i * 38);
    }
    ctx.fillStyle = '#b4d7c5'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('PRESS E  /  CYCLE EXHIBIT', 30, 344);
    texture.needsUpdate = true;
  }
  draw(0);
  return { material, draw };
}

function displayMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('GREENWAY 生态展厅无法创建信息屏：Canvas 2D 不可用');
  ctx.fillStyle = '#203e39'; ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#a8e4c5'; ctx.font = 'bold 44px sans-serif'; ctx.fillText('GREENWAY  /  CLIMATE LAB', 30, 61);
  ctx.fillStyle = '#e5ede1'; ctx.font = '26px sans-serif'; ctx.fillText('URBAN AIR   ·   GREEN INFRASTRUCTURE   ·   CLEAN ENERGY', 32, 108);
  for (let i = 0; i < 15; i += 1) {
    const height = 22 + (i * 23 % 55);
    ctx.fillStyle = i % 3 === 0 ? '#e4bd79' : '#7cc8a4';
    ctx.fillRect(37 + i * 39, 215 - height, 18, height);
  }
  ctx.strokeStyle = '#c6e8d3'; ctx.lineWidth = 4; ctx.beginPath();
  ctx.moveTo(645, 203); ctx.bezierCurveTo(730, 105, 812, 220, 984, 136); ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createGreenwayLab(palette) {
  const group = new THREE.Group(), colliders = [], plants = [];
  group.name = 'Greenway climate lab';
  const { frame, lobbyGlass: glazing, warm, cool } = palette;
  function box(material, name, x, y, z, w, h, d) {
    const item = new THREE.Mesh(boxGeometry, material);
    item.name = name; item.position.set(x, y, z); item.scale.set(w, h, d); item.receiveShadow = true; group.add(item);
    return item;
  }
  function cylinder(material, name, x, y, z, top, bottom, height, segments = 24) {
    const item = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);
    item.name = name; item.position.set(x, y, z); item.receiveShadow = true; group.add(item); return item;
  }
  function solid(x, z, w, d, height = GREENWAY_LAB.ceiling, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: height });
  }
  function plant(x, y, z, size, variant) {
    const angleOffset = variant * 0.51;
    for (let i = 0; i < 5; i += 1) {
      const a = angleOffset + i * Math.PI * 2 / 5;
      plants.push({ geometry: stemGeometry, material: materials.green, x: x + Math.cos(a) * size * 0.09, y: y + size * 0.38, z: z + Math.sin(a) * size * 0.09,
        sx: size * 0.035, sy: size * 0.6, sz: size * 0.035, ry: 0, rz: 0 });
      plants.push({ geometry: leafGeometry, material: i % 2 ? materials.green : materials.leaf, x: x + Math.cos(a) * size * 0.2, y: y + size * (0.39 + i % 2 * 0.15), z: z + Math.sin(a) * size * 0.2,
        sx: size * 0.42, sy: size * 0.12, sz: size * 0.2, ry: -a, rz: 0.22 });
    }
  }

  box(materials.floor, 'climate lab floor', 0, -0.04, 0, 20.4, 0.08, 18.6);
  box(materials.path, 'climate lab entrance path', 0, 0.006, 4.8, 3.8, 0.012, 8.8);
  for (const x of [-8, -4, 4, 8]) box(materials.charcoal, 'floor seam', x, 0.008, 0, 0.012, 0.008, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) box(materials.charcoal, 'floor seam', 0, 0.01, z, 20.2, 0.008, 0.012);
  box(materials.white, 'climate lab ceiling', 0, 4.57, 0, 20.4, 0.3, 18.6);
  box(materials.charcoal, 'climate lab rear wall', 0, 2.2, -9.2, 20.4, 4.4, 0.2); solid(0, -9.2, 20.4, 0.2);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 3.05), displayMaterial());
  sign.name = 'climate lab information display'; sign.position.set(0, 2.52, -9.08); group.add(sign);
  for (const side of [-1, 1]) {
    const x = side * 10.1;
    box(glazing, 'climate lab side glass', x, 2.12, 0, 0.08, 3.85, 18.4);
    box(frame, 'climate lab side sill', x, 0.18, 0, 0.18, 0.36, 18.4); solid(x, 0, 0.18, 18.4);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'climate lab side mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(glazing, 'climate lab front glass', side * 6.1, 2.12, 9.2, 8, 3.85, 0.08);
    box(frame, 'climate lab front base', side * 6.1, 0.18, 9.2, 8, 0.36, 0.18); solid(side * 6.1, 9.2, 8, 0.18);
    for (const dx of [-3.9, -1.95, 0, 1.95, 3.9]) box(frame, 'climate lab front mullion', side * 6.1 + dx, 2.1, 9.2, 0.09, 4.2, 0.18);
    box(glazing, 'climate lab open door', side * 2.02, 1.7, 9.25, 0.22, 3.2, 0.07);
    box(materials.copper, 'climate lab door handle', side * 1.9, 1.16, 9.3, 0.06, 0.56, 0.08);
    for (const z of [-7.2, -3.6, 0, 3.6, 7.2]) {
      box(materials.white, 'living facade planter', side * 9.45, 0.5, z, 0.9, 0.8, 2.4);
      for (const dz of [-0.7, 0, 0.7]) plant(side * 9.45, 0.91, z + dz, 1.25, dz + side);
      solid(side * 9.45, z, 0.9, 2.4, 1.9, 'landmark');
    }
  }
  box(materials.charcoal, 'climate lab fascia', 0, 4.13, 9.2, 20.4, 0.58, 0.2);
  box(materials.green, 'climate lab canopy', 0, 3.62, 9.55, 7.4, 0.2, 1.3);
  box(warm, 'climate lab canopy light', 0, 3.5, 9.55, 7.1, 0.04, 1.1);
  for (const x of [-8.8, -7.4, 7.4, 8.8]) {
    box(materials.copper, 'facade vertical fin', x, 2.1, 9.32, 0.07, 3.7, 0.18);
  }

  cylinder(materials.charcoal, 'air column base', 0, 0.27, 0, 1.62, 1.72, 0.54, 32);
  cylinder(materials.copper, 'air column lower ring', 0, 0.57, 0, 1.42, 1.42, 0.09, 32);
  cylinder(materials.vessel, 'air column glass', 0, 2.05, 0, 1.26, 1.26, 2.92, 32);
  cylinder(materials.charcoal, 'air column central shaft', 0, 2.03, 0, 0.17, 0.17, 2.8, 16);
  cylinder(materials.copper, 'air column upper ring', 0, 3.56, 0, 1.42, 1.42, 0.11, 32);
  for (const y of [0.95, 1.75, 2.55, 3.25]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.035, 6, 32), materials.halo);
    ring.name = 'air column illuminated ring'; ring.position.set(0, y, 0); ring.rotation.x = Math.PI / 2; group.add(ring);
  }
  const orbit = new THREE.Group(); orbit.name = 'air column moving nodes'; group.add(orbit);
  for (let i = 0; i < 3; i += 1) {
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), i === 1 ? materials.copper : materials.halo);
    node.name = 'air column sensor node'; node.position.set(Math.cos(i * Math.PI * 2 / 3) * 0.77, 1.15 + i * 0.7, Math.sin(i * Math.PI * 2 / 3) * 0.77);
    node.userData.spatialChunk = true; orbit.add(node);
  }
  const particles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.045, 1), materials.halo, 18);
  particles.name = 'Greenway simulated air particles'; particles.userData.spatialChunk = true;
  const particleTransform = new THREE.Object3D();
  for (let i = 0; i < particles.count; i += 1) {
    const angle = i * 2.4, radius = 0.38 + (i % 3) * 0.19;
    particleTransform.position.set(Math.cos(angle) * radius, 0.78 + (i % 9) * 0.29, Math.sin(angle) * radius);
    particleTransform.updateMatrix(); particles.setMatrixAt(i, particleTransform.matrix);
  }
  particles.instanceMatrix.needsUpdate = true; orbit.add(particles);
  box(materials.charcoal, 'Greenway scenario console frame', 0, 1.38, 1.61, 1.62, 0.88, 0.1);
  box(materials.copper, 'Greenway scenario console trim', 0, 0.93, 1.62, 1.65, 0.05, 0.12);
  const display = scenarioDisplay();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.74), display.material);
  screen.name = 'Greenway scenario screen'; screen.position.set(0, 1.39, 1.67); screen.userData.spatialChunk = true; group.add(screen);
  const control = box(materials.halo, 'Greenway scenario control', 0.63, 0.9, 1.64, 0.18, 0.08, 0.13);
  control.userData.spatialChunk = true;
  solid(0, 0, 3.45, 3.45, 3.7, 'landmark');

  for (const side of [-1, 1]) {
    const x = side * 6.2;
    box(materials.white, 'climate lab exhibit base', x, 0.68, -2.15, 4.2, 1.36, 1.65);
    box(materials.copper, 'climate lab exhibit top', x, 1.39, -2.15, 4.3, 0.08, 1.75);
    box(materials.charcoal, 'climate lab exhibit screen', x, 1.75, -2.55, 2.4, 0.6, 0.1);
    box(cool, 'climate lab exhibit screen face', x, 1.75, -2.48, 2.2, 0.42, 0.025);
    for (let i = 0; i < 3; i += 1) {
      cylinder(materials.white, 'sample vessel', x - 1.35 + i * 1.35, 1.62, -1.9, 0.19, 0.16, 0.42, 12);
      plant(x - 1.35 + i * 1.35, 1.83, -1.9, 0.62, i + side);
    }
    solid(x, -2.15, 4.3, 1.75, 2.1, 'landmark');
    box(materials.white, 'climate lab bench', side * 6, 0.43, 4.4, 3.8, 0.2, 0.95);
    box(materials.green, 'climate lab bench cushion', side * 6, 0.56, 4.4, 3.65, 0.1, 0.82);
    for (const dx of [-1.5, 1.5]) box(frame, 'climate lab bench leg', side * 6 + dx, 0.2, 4.4, 0.1, 0.4, 0.8);
    solid(side * 6, 4.4, 3.8, 0.95, 0.7, 'landmark');
  }
  // Curved planted balconies distinguish this tower from the neighboring glass blocks.
  for (const [face, width, levels] of [
    [9.1, 16, [8, 11.2, 14.4, 17.5]],
    [6.8, 12, [22, 25.2]],
    [4.75, 8, [31.7, 34.2]],
  ]) {
    for (const y of levels) {
      const balcony = cylinder(materials.white, 'curved living balcony', 0, y, face + 0.26, 1, 1, 0.34, 32);
      balcony.scale.set(width / 2, 1, 0.72);
      const soil = cylinder(materials.green, 'living balcony planting bed', 0, y + 0.2, face + 0.26, 1, 1, 0.12, 32);
      soil.scale.set(width * 0.47, 1, 0.62);
      box(materials.halo, 'living balcony light', 0, y - 0.15, face + 0.91, width * 0.68, 0.045, 0.04);
      for (let i = -3; i <= 3; i += 1) {
        const x = i * width / 8;
        plant(x, y + 0.28, face + 0.26, 0.8, i + y);
        if (i % 2 === 0) box(materials.green, 'living balcony trailing vine', x, y - 0.6, face + 0.84, 0.09, 1.1, 0.08);
      }
    }
  }
  for (const x of [-7, -3.5, 3.5, 7]) box(materials.copper, 'solar facade blade', x, 11.5, 9.18, 0.1, 12.6, 0.2);
  const batches = [];
  for (const part of plants) {
    let batch = batches.find((item) => item.geometry === part.geometry && item.material === part.material);
    if (!batch) { batch = { geometry: part.geometry, material: part.material, parts: [] }; batches.push(batch); }
    batch.parts.push(part);
  }
  const transform = new THREE.Object3D();
  for (const batch of batches) {
    const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.parts.length); mesh.name = 'climate lab plant details'; mesh.receiveShadow = true;
    batch.parts.forEach((part, index) => {
      transform.position.set(part.x, part.y, part.z); transform.rotation.set(0, part.ry, part.rz); transform.scale.set(part.sx, part.sy, part.sz); transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
  }
  for (const x of [-7, 0, 7]) for (const z of [-6, 0, 6]) box(warm, 'climate lab ceiling light', x, 4.39, z, 1.8, 0.04, 0.18);
  const light = new THREE.PointLight(0xd8ffe7, 45, 25, 2); light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  let scenario = 0;
  return {
    group, colliders,
    routes: [],
    advance() {
      scenario = (scenario + 1) % SCENARIOS.length;
      particles.count = SCENARIOS[scenario].dots;
      display.draw(scenario);
      return { message: `生态情景 · ${SCENARIOS[scenario].label}（模拟展示）` };
    },
    hint(position) { return nearGreenwayConsole(position) ? '生态情景演示 · 按 E 或点击互动切换模拟场景' : ''; },
    update(visual, night, delta, player) {
      light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
      light.intensity = 45 + night * 18;
      if (player.y < 4 && Math.hypot(player.x, player.z) < 5) orbit.rotation.y += delta * SCENARIOS[scenario].speed;
    },
  };
}
