import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const VECTOR_LAB = { x: 67.5, z: -67.5, ceiling: 4.42 };
const CONSOLE = { x: 2.6, z: 0.9 };
const GRIP_X = 0.9, LOW = 0.18, HIGH = 0.86;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 24);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0x52656a, roughness: 0.85 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xc4d0cc, roughness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x172d39, roughness: 0.5, metalness: 0.35 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xa8bfc1, roughness: 0.42, metalness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe1e8e3, roughness: 0.35, metalness: 0.2 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x4ad7d7, emissive: 0x29acbd, emissiveIntensity: 0.65, roughness: 0.4 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xf5bd62, emissive: 0xcc7c24, emissiveIntensity: 0.35, roughness: 0.5 }),
};

export function vectorLabArea(x, z) {
  return Math.abs(x) <= 9.8 + PLAYER_RADIUS && Math.abs(z) <= 10.2 + PLAYER_RADIUS;
}

export function vectorLabSurface(x, z, feet) {
  const roof = Math.abs(x) <= 9.6 + PLAYER_RADIUS && Math.abs(z) <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= VECTOR_LAB.ceiling;
  const canopy = Math.abs(x) <= 3.15 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

export function nearVectorConsole(position) {
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.hypot(position.x - VECTOR_LAB.x - CONSOLE.x, position.z - VECTOR_LAB.z - CONSOLE.z) < 1.8;
}

function screenMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('VECTOR 机器人体验馆无法创建展屏：Canvas 2D 不可用');
  ctx.fillStyle = '#102b38'; ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = '#285967'; ctx.lineWidth = 2;
  for (let x = 32; x < 1024; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  for (let y = 32; y < 512; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke(); }
  ctx.fillStyle = '#d6faf2'; ctx.font = 'bold 65px sans-serif'; ctx.fillText('VECTOR / ROBOTICS', 42, 82);
  ctx.fillStyle = '#79d3d4'; ctx.font = '28px sans-serif'; ctx.fillText('MOTION  ·  SENSING  ·  HUMAN INTERACTION', 44, 132);
  ctx.strokeStyle = '#86e9df'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(188, 390); ctx.lineTo(230, 295);
  ctx.lineTo(364, 240); ctx.lineTo(467, 165); ctx.lineTo(530, 190); ctx.stroke();
  for (const [x, y] of [[188, 390], [230, 295], [364, 240], [467, 165]]) {
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#e8c88d'; ctx.font = 'bold 32px sans-serif'; ctx.fillText('01 / MOVE', 654, 236);
  ctx.fillText('02 / SENSE', 654, 300); ctx.fillText('03 / RESPOND', 654, 364);
  ctx.fillStyle = '#a8cfcc'; ctx.font = '24px sans-serif'; ctx.fillText('PUBLIC DEMONSTRATION LAB', 42, 472);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 });
}

function consoleMaterial(title) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('VECTOR 机器人体验馆无法创建展台屏幕：Canvas 2D 不可用');
  ctx.fillStyle = '#10313c'; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#b9f4eb'; ctx.font = 'bold 27px sans-serif'; ctx.fillText(title, 24, 43);
  ctx.fillStyle = '#65aeb4'; ctx.font = '18px sans-serif'; ctx.fillText('VECTOR / PUBLIC DEMO', 24, 70);
  ctx.strokeStyle = '#68d7d3'; ctx.lineWidth = 4; ctx.strokeRect(24, 89, 280, 128);
  for (let x = 48; x <= 280; x += 58) { ctx.beginPath(); ctx.moveTo(x, 89); ctx.lineTo(x, 217); ctx.stroke(); }
  ctx.strokeStyle = '#e6ba6b'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(40, 192);
  ctx.lineTo(100, 155); ctx.lineTo(170, 172); ctx.lineTo(230, 115); ctx.lineTo(285, 135); ctx.stroke();
  ctx.fillStyle = '#a5e8df'; ctx.font = '18px sans-serif'; ctx.fillText('SYSTEMS', 335, 110);
  ctx.fillText('DESIGN', 335, 144); ctx.fillText('RESEARCH', 335, 178);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6 });
}

export function createVectorLab(shared) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Vector robotics demonstration lab';
  const { frame, lobbyGlass: glass, warm } = shared;
  function box(material, name, x, y, z, width, height, depth, parent = group) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; parent.add(mesh);
    if (parent !== group) mesh.userData.spatialChunk = true;
    return mesh;
  }
  function cylinder(material, name, x, y, z, radius, height, parent = group) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(radius, height, radius); mesh.receiveShadow = true; parent.add(mesh);
    if (parent !== group) mesh.userData.spatialChunk = true;
    return mesh;
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }

  box(materials.floor, 'robotics lab floor', 0, -0.04, 0, 19.2, 0.08, 18.4);
  box(materials.wall, 'robotics lab ceiling', 0, 4.56, 0, 19.2, 0.28, 18.4);
  box(materials.dark, 'robotics lab back wall', 0, 2.2, -9.1, 19.2, 4.4, 0.2); solid(0, -9.1, 19.2, 0.2, 4.42);
  for (const x of [-8, -4, 0, 4, 8]) box(materials.dark, 'floor seam', x, 0.006, 0, 0.018, 0.012, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(materials.dark, 'floor seam', 0, 0.008, z, 19, 0.012, 0.018);
  for (const x of [-1.9, 1.9]) box(materials.cyan, 'entrance guidance strip', x, 0.018, 6.6, 0.04, 0.02, 4.8);
  for (const side of [-1, 1]) {
    box(materials.wall, 'lab side panel', side * 9.5, 2.2, -5.8, 0.2, 4.4, 6.6);
    box(glass, 'lab side window', side * 9.5, 2.1, 3.25, 0.08, 3.8, 11.5);
    box(frame, 'lab side sill', side * 9.5, 0.18, 3.25, 0.18, 0.36, 11.5); solid(side * 9.5, 0, 0.2, 18.2, 4.42);
    for (const z of [-8, -5, -2, 1, 4, 7, 9]) box(materials.silver, 'facade side fin', side * 9.63, 2.15, z, 0.22, 4.1, 0.1);
    const x = side * 5.75;
    box(glass, 'lab front window', x, 2.12, 9.1, 7.5, 3.82, 0.08);
    box(materials.dark, 'lab front sill', x, 0.18, 9.1, 7.5, 0.36, 0.18); solid(x, 9.1, 7.5, 0.2, 4.42);
    for (const offset of [-3.7, -1.85, 0, 1.85, 3.7]) box(materials.silver, 'facade front fin', x + offset, 2.15, 9.15, 0.1, 4.1, 0.22);
    box(glass, 'open door leaf', side * 2.08, 1.7, 9.18, 0.22, 3.2, 0.07);
    box(materials.cyan, 'door handle', side * 1.96, 1.2, 9.23, 0.05, 0.48, 0.07);
  }
  box(materials.dark, 'robotics entrance fascia', 0, 4.13, 9.1, 19.2, 0.58, 0.2);
  box(materials.silver, 'robotics entrance canopy', 0, 3.62, 9.55, 6.3, 0.18, 1.3);
  box(materials.cyan, 'canopy light', 0, 3.51, 9.55, 5.9, 0.04, 1.08);

  box(materials.dark, 'main display surround', 0, 2.55, -8.96, 9.5, 3.3, 0.12);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(9.15, 2.95), screenMaterial());
  screen.name = 'Vector robotics information wall'; screen.position.set(0, 2.55, -8.87); group.add(screen);
  for (const x of [-8.4, -7.7, -7, 7, 7.7, 8.4]) {
    box(materials.silver, 'rear technical rib', x, 2.25, -8.95, 0.12, 3.9, 0.12);
    for (let y = 0.8; y < 4; y += 0.48) box(materials.cyan, 'rear status lamp', x, y, -8.87, 0.035, 0.1, 0.035);
  }

  cylinder(materials.dark, 'robot pedestal base', 0, 0.23, -1.4, 1.65, 0.46);
  cylinder(materials.silver, 'robot pedestal rim', 0, 0.48, -1.4, 1.62, 0.08);
  cylinder(materials.dark, 'robot turntable', 0, 0.6, -1.4, 1.12, 0.18);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.035, 8, 48), materials.cyan);
  ring.name = 'robot platform light ring'; ring.position.set(0, 0.55, -1.4); ring.rotation.x = Math.PI / 2; group.add(ring);
  solid(0, -1.4, 3.35, 3.35, 3.6, 'landmark');
  for (const x of [-GRIP_X, GRIP_X]) cylinder(materials.silver, 'robot sample pad', x, 0.7, -1.4, 0.20, 0.02);
  const sample = box(materials.amber, 'Vector sample block', GRIP_X, 0.69 + LOW, -1.4, 0.32, 0.32, 0.24);
  sample.userData.spatialChunk = true;
  const robot = new THREE.Group(); robot.name = 'Vector demonstration robot'; robot.position.set(0, 0.69, -1.4); group.add(robot);
  cylinder(materials.silver, 'robot swivel', 0, 0.18, 0, 0.52, 0.36, robot);
  cylinder(materials.dark, 'robot base collar', 0, 0.4, 0, 0.42, 0.12, robot);
  const shoulder = new THREE.Group(); shoulder.name = 'Vector robot shoulder'; shoulder.position.y = 0.52; robot.add(shoulder);
  cylinder(materials.silver, 'robot shoulder joint', 0, 0, 0, 0.38, 0.45, shoulder).rotation.x = Math.PI / 2;
  cylinder(materials.dark, 'robot shoulder bearing', 0, 0, 0.24, 0.25, 0.04, shoulder).rotation.x = Math.PI / 2;
  cylinder(materials.cyan, 'robot shoulder indicator', 0, 0, 0.27, 0.13, 0.025, shoulder).rotation.x = Math.PI / 2;
  box(materials.white, 'robot upper arm', 0, 0.52, 0, 0.42, 1.05, 0.4, shoulder);
  box(materials.cyan, 'robot upper arm light', 0, 0.52, 0.207, 0.12, 0.68, 0.025, shoulder);
  for (const y of [0.23, 0.81]) box(materials.silver, 'robot arm brace', 0, y, 0.215, 0.35, 0.045, 0.025, shoulder);
  const elbow = new THREE.Group(); elbow.name = 'Vector robot elbow'; elbow.position.y = 1.05; shoulder.add(elbow);
  cylinder(materials.dark, 'robot elbow joint', 0, 0, 0, 0.32, 0.44, elbow).rotation.x = Math.PI / 2;
  cylinder(materials.silver, 'robot elbow bearing', 0, 0, 0.24, 0.2, 0.04, elbow).rotation.x = Math.PI / 2;
  cylinder(materials.amber, 'robot elbow indicator', 0, 0, 0.27, 0.1, 0.025, elbow).rotation.x = Math.PI / 2;
  box(materials.white, 'robot forearm', 0, 0.43, 0, 0.32, 0.86, 0.32, elbow);
  box(materials.cyan, 'robot forearm light', 0, 0.43, 0.17, 0.1, 0.55, 0.02, elbow);
  const wrist = new THREE.Group(); wrist.name = 'Vector robot wrist'; wrist.position.y = 0.88; elbow.add(wrist);
  cylinder(materials.silver, 'robot wrist joint', 0, 0, 0, 0.2, 0.2, wrist);
  box(materials.dark, 'robot gripper bridge', 0, 0.16, 0, 0.7, 0.12, 0.28, wrist);
  const fingers = [-1, 1].map((side) => box(materials.silver, 'robot gripper finger', side * 0.32, 0.31, 0, 0.11, 0.3, 0.18, wrist));

  box(materials.dark, 'robot control base', CONSOLE.x, 0.06, CONSOLE.z, 0.78, 0.12, 0.78);
  box(materials.silver, 'robot control stand', CONSOLE.x, 0.55, CONSOLE.z, 0.25, 1.0, 0.25);
  box(materials.dark, 'robot control panel', CONSOLE.x, 1.13, CONSOLE.z, 0.8, 0.3, 0.58);
  const controlScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.19), consoleMaterial('PRESS E  /  START'));
  controlScreen.name = 'robot control screen'; controlScreen.position.set(CONSOLE.x, 1.15, CONSOLE.z + 0.3); group.add(controlScreen);
  const controlLampMaterial = materials.cyan.clone();
  const controlLamp = box(controlLampMaterial, 'robot control status', CONSOLE.x, 1.3, CONSOLE.z + 0.05, 0.12, 0.04, 0.12);
  controlLamp.userData.spatialChunk = true;
  solid(CONSOLE.x, CONSOLE.z, 0.8, 0.8, 1.45, 'landmark');

  for (const side of [-1, 1]) {
    const x = side * 6.25, z = -1.6;
    box(materials.dark, 'interactive exhibit pedestal', x, 0.5, z, 2.4, 1.0, 3.4);
    box(materials.silver, 'interactive exhibit top', x, 1.03, z, 2.5, 0.08, 3.5);
    box(materials.cyan, 'exhibit front accent', x, 0.62, z + 1.72, 1.8, 0.045, 0.025);
    box(materials.dark, 'interactive exhibit display frame', x, 1.45, z - 0.8, 1.85, 0.8, 0.12);
    const display = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.6), consoleMaterial(side < 0 ? 'ADAPTIVE GRIP' : 'AUTONOMOUS SENSING'));
    display.name = 'robotics exhibit display'; display.position.set(x, 1.45, z - 0.73); group.add(display);
    if (side < 0) {
      box(materials.silver, 'gripper sample base', x, 1.13, z + 0.55, 1.5, 0.12, 0.85);
      cylinder(materials.dark, 'gripper sample joint', x, 1.28, z + 0.5, 0.2, 0.25);
      box(materials.white, 'gripper sample bridge', x, 1.47, z + 0.5, 0.95, 0.14, 0.32);
      for (const dx of [-0.42, 0.42]) {
        box(materials.silver, 'gripper sample finger', x + dx, 1.62, z + 0.5, 0.14, 0.3, 0.24);
        box(materials.amber, 'gripper sample pad', x + dx * 0.8, 1.72, z + 0.5, 0.08, 0.12, 0.25);
      }
    } else {
      box(materials.dark, 'sensor rover chassis', x, 1.22, z + 0.5, 1.1, 0.25, 0.75);
      box(materials.white, 'sensor rover body', x, 1.4, z + 0.45, 0.85, 0.24, 0.55);
      for (const dx of [-0.48, 0.48]) for (const dz of [-0.3, 0.3]) {
        cylinder(materials.dark, 'sensor rover wheel', x + dx, 1.19, z + 0.5 + dz, 0.16, 0.12).rotation.z = Math.PI / 2;
      }
      box(materials.silver, 'sensor rover mast', x, 1.65, z + 0.43, 0.08, 0.35, 0.08);
      cylinder(materials.cyan, 'sensor rover scanner', x, 1.85, z + 0.43, 0.18, 0.12);
    }
    solid(x, z, 2.5, 3.5, 2.0, 'landmark');
  }
  box(materials.dark, 'lab reception desk', -6.6, 0.58, -6.7, 4.0, 1.16, 1.15);
  box(materials.white, 'lab reception desk top', -6.6, 1.2, -6.7, 4.1, 0.08, 1.25);
  box(materials.cyan, 'reception display', -6.5, 1.48, -6.65, 0.85, 0.48, 0.08);
  solid(-6.6, -6.7, 4.1, 1.25, 1.75, 'landmark');
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) {
    box(materials.dark, 'lab ceiling track', x, 4.36, z, 2.0, 0.1, 0.22);
    box(warm, 'lab ceiling light', x, 4.3, z, 1.72, 0.04, 0.12);
  }
  const light = new THREE.PointLight(0xd8f7f3, 52, 26, 2); light.name = 'Vector lab light';
  light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  let elapsed = 0, running = false, side = 1;
  const smooth = (value) => { const t = THREE.MathUtils.clamp(value, 0, 1); return t * t * (3 - 2 * t); };
  function pose(height, yaw, gap) {
    const wristY = height + 0.31 - 0.52;
    const cosine = (GRIP_X ** 2 + wristY ** 2 - 1.05 ** 2 - 0.88 ** 2) / (2 * 1.05 * 0.88);
    elbow.rotation.z = -Math.acos(THREE.MathUtils.clamp(cosine, -1, 1));
    shoulder.rotation.z = Math.atan2(-GRIP_X, wristY) - Math.atan2(0.88 * Math.sin(elbow.rotation.z), 1.05 + 0.88 * Math.cos(elbow.rotation.z));
    wrist.rotation.z = -Math.PI - shoulder.rotation.z - elbow.rotation.z;
    robot.rotation.y = yaw;
    fingers.forEach((finger, index) => { finger.position.x = (index ? 1 : -1) * gap; });
  }
  pose(HIGH, 0, 0.32);
  return {
    group, colliders,
    hint(position) {
      if (!nearVectorConsole(position)) return '';
      return running ? 'VECTOR 机械臂演示中 · 完成后可再次操作' : 'VECTOR 控制台 · 按 E 或点击互动搬运方块';
    },
    start() {
      if (running) return false;
      elapsed = 0; running = true;
      return true;
    },
    update(visual, night, delta) {
      light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
      light.intensity = 52 + night * 18;
      controlLampMaterial.emissiveIntensity = running ? 1.7 : 0.65;
      if (!running) return;
      elapsed = Math.min(8.8, elapsed + delta);
      const startYaw = side > 0 ? 0 : -Math.PI;
      const targetYaw = side > 0 ? -Math.PI : 0;
      let height = HIGH, yaw = startYaw, gap = 0.32;
      if (elapsed < 1.5) height = THREE.MathUtils.lerp(HIGH, LOW, smooth(elapsed / 1.5));
      else if (elapsed < 2.1) { height = LOW; gap = THREE.MathUtils.lerp(0.32, 0.215, smooth((elapsed - 1.5) / 0.6)); }
      else if (elapsed < 3.6) { height = THREE.MathUtils.lerp(LOW, HIGH, smooth((elapsed - 2.1) / 1.5)); gap = 0.215; }
      else if (elapsed < 5.4) { yaw = THREE.MathUtils.lerp(startYaw, targetYaw, smooth((elapsed - 3.6) / 1.8)); gap = 0.215; }
      else if (elapsed < 6.9) { yaw = targetYaw; height = THREE.MathUtils.lerp(HIGH, LOW, smooth((elapsed - 5.4) / 1.5)); gap = 0.215; }
      else if (elapsed < 7.4) { yaw = targetYaw; height = LOW; gap = THREE.MathUtils.lerp(0.215, 0.32, smooth((elapsed - 6.9) / 0.5)); }
      else { yaw = targetYaw; height = THREE.MathUtils.lerp(LOW, HIGH, smooth((elapsed - 7.4) / 1.4)); }
      pose(height, yaw, gap);
      if (elapsed >= 2.1 && elapsed < 6.9) {
        sample.position.set(GRIP_X * Math.cos(yaw), 0.69 + height, -1.4 - GRIP_X * Math.sin(yaw));
        sample.rotation.y = yaw;
      } else if (elapsed >= 6.9) {
        sample.position.set(-side * GRIP_X, 0.69 + LOW, -1.4);
        sample.rotation.y = targetYaw;
      }
      if (elapsed >= 8.8) {
        side = -side; running = false;
        pose(HIGH, side > 0 ? 0 : -Math.PI, 0.32);
      }
    },
  };
}
