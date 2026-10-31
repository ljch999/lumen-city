import * as THREE from 'three';

const X = -120, Z = -19;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc4d0ca, roughness: 0.86 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x98aaa5, roughness: 0.95 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x324951, roughness: 0.6, metalness: 0.28 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9eafac, roughness: 0.42, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa3c9ca, transparent: true, opacity: 0.38, depthWrite: false, roughness: 0.3, metalness: 0.1 }),
  counter: new THREE.MeshStandardMaterial({ color: 0xe4e8e1, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d6b50, roughness: 0.8 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x517986, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x243b44, roughness: 0.65 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x96d4d0, emissive: 0x2d6262, emissiveIntensity: 0.45 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffeed6, emissive: 0xffd49a, emissiveIntensity: 0.5 }),
  green: new THREE.MeshStandardMaterial({ color: 0x5a8069, roughness: 0.9 }),
};

function sign(title, rows, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('机场航站楼标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#17343d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#79dcd0';
  ctx.fillRect(22, 20, 8, 280);
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(title, 58, 85);
  ctx.font = '33px sans-serif';
  ctx.fillStyle = '#e2f1e9';
  rows.forEach((row, index) => ctx.fillText(row, 58, 150 + index * 52));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.name = `airport sign ${title}`;
  return mesh;
}

export function createAirportTerminal() {
  const group = new THREE.Group();
  group.name = 'Lumen airport terminal';
  group.position.set(X, 0, Z);
  const colliders = [], batches = new Map();
  function box(material, x, y, z, w, h, d) {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push([x, y, z, w, h, d]);
  }
  function solid(x, z, w, d) {
    colliders.push({ minX: X + x - w / 2, maxX: X + x + w / 2, minZ: Z + z - d / 2, maxZ: Z + z + d / 2 });
  }

  box(M.floor, 0, 0.04, 0, 66, 0.08, 46);
  box(M.floor, 5, 0.025, -27, 20, 0.05, 12);
  for (const x of [-3, 1, 5, 9, 13]) box(M.joint, x, 0.055, -27, 0.025, 0.01, 11.5);
  for (let x = -30; x <= 30; x += 3) box(M.joint, x, 0.085, 0, 0.025, 0.01, 45.5);
  for (let z = -21; z <= 21; z += 3) box(M.joint, 0, 0.086, z, 65.5, 0.01, 0.025);

  for (const side of [-1, 1]) {
    for (const x of [-18.25, 18.25]) {
      box(M.glass, x, 4.8, side * 22, 27.5, 9.3, 0.10);
      box(M.frame, x, 0.35, side * 22, 27.5, 0.65, 0.35);
      box(M.frame, x, 9.45, side * 22, 27.5, 0.25, 0.35);
      solid(x, side * 22, 27.5, 0.4);
    }
    for (const x of [-32, -28, -24, -20, -16, -12, -8, -4.5, 4.5, 8, 12, 16, 20, 24, 28, 32]) {
      box(M.metal, x, 4.75, side * 22, 0.15, 9.4, 0.24);
    }
    box(M.frame, 0, 5.5, side * 22, 9, 0.34, 0.38);
    box(M.light, 0, 5.26, side * 22.13, 8.2, 0.06, 0.08);
    box(M.glass, side * 32, 4.8, 0, 0.1, 9.3, 44);
    box(M.frame, side * 32, 0.35, 0, 0.35, 0.65, 44);
    box(M.frame, side * 32, 9.45, 0, 0.35, 0.25, 44);
    for (let z = -20; z <= 20; z += 4) box(M.metal, side * 32, 4.75, z, 0.24, 9.4, 0.15);
    solid(side * 32, 0, 0.4, 44);
  }
  box(M.metal, 0, 10.04, 0, 65, 0.45, 45);
  for (const x of [-24, -12, 0, 12, 24]) box(M.frame, x, 9.77, 0, 0.22, 0.18, 43);
  for (const x of [-21, -7, 7, 21]) for (const z of [-15, 0, 15]) box(M.light, x, 9.72, z, 8, 0.05, 0.16);
  box(M.frame, -2, 12.7, -4, 42, 4.8, 28);
  for (const side of [-1, 1]) {
    for (let x = -19; x <= 15; x += 4) box(M.glass, x, 12.7, -4 + side * 14.05, 3.7, 3.9, 0.1);
    for (let z = -16; z <= 8; z += 4) box(M.glass, -2 + side * 21.05, 12.7, z, 0.1, 3.9, 3.7);
  }
  box(M.metal, -2, 15.2, -4, 44, 0.4, 30);

  for (const side of [-1, 1]) for (const x of [8, 16, 24]) {
    const cx = side * x;
    box(M.counter, cx, 0.62, 9.0, 5.2, 1.2, 1.9);
    box(M.wood, cx, 1.26, 9.0, 5.4, 0.12, 2.05);
    box(M.dark, cx, 1.78, 8.68, 1.05, 0.75, 0.12);
    box(M.screen, cx, 1.8, 8.76, 0.9, 0.58, 0.03);
    box(M.frame, cx - side * 1.5, 3.0, 8.8, 1.1, 0.55, 0.1);
    box(M.screen, cx - side * 1.5, 3.0, 8.86, 0.92, 0.35, 0.03);
    solid(cx, 9.0, 5.4, 2.05);
  }
  for (const side of [-1, 1]) {
    box(M.dark, side * 28, 0.45, 8, 2.3, 0.85, 8);
    box(M.metal, side * 28, 0.91, 8, 2.5, 0.12, 8.2);
    solid(side * 28, 8, 2.5, 8.2);
    for (const z of [-15, -10, -5]) {
      box(M.upholstery, side * 18, 0.58, z, 5.5, 0.18, 1.0);
      box(M.upholstery, side * 18, 1.03, z - 0.46, 5.5, 0.8, 0.12);
      for (const dx of [-2.3, 2.3]) box(M.metal, side * 18 + dx, 0.34, z, 0.16, 0.55, 0.8);
      solid(side * 18, z, 5.5, 1.0);
    }
    for (const z of [-18, 16]) {
      box(M.counter, side * 6, 0.43, z, 1.4, 0.8, 1.4);
      box(M.green, side * 6, 1.18, z, 1.3, 0.85, 1.3);
      solid(side * 6, z, 1.4, 1.4);
    }
    for (const x of [-24, -12, 12, 24]) box(M.metal, x, 3.05, side * 25, 0.24, 6.1, 0.24);
    for (const x of [-24, -12, 12, 24]) solid(x, side * 25, 0.3, 0.3);
    box(M.metal, 0, 6.2, side * 24, 56, 0.28, 4);
  }

  const departures = sign('DEPARTURES', ['06:40  LI 201   EAST BAY     ON TIME', '07:15  LI 406   NORTH COAST  BOARDING', '08:05  LI 118   SKYLINE      ON TIME'], 13, 4);
  departures.position.set(0, 7.4, -8.8);
  group.add(departures);
  const entrance = sign('LUMEN INTERNATIONAL', ['TERMINAL 01  ·  CHECK-IN  ·  DEPARTURES'], 30, 2.8);
  entrance.position.set(0, 8.0, 22.18);
  group.add(entrance);
  const apron = sign('ARRIVALS  /  APRON', ['CITY SERVICES  ·  AIRSIDE ACCESS'], 14, 2.1);
  apron.position.set(0, 8.0, -22.18);
  apron.rotation.y = Math.PI;
  group.add(apron);

  const dummy = new THREE.Object3D();
  for (const [material, parts] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, parts.length);
    for (let i = 0; i < parts.length; i += 1) {
      const [x, y, z, w, h, d] = parts[i];
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const lights = [-16, 16].map((x) => {
    const light = new THREE.PointLight(0xffe7c3, 0, 30, 2);
    light.position.set(x, 7.5, 0);
    light.name = 'airport terminal light';
    light.visible = false;
    group.add(light);
    return light;
  });
  return {
    group,
    colliders,
    routes: [-2.9, 2.9].map((dx) => [{ x: X + dx, z: Z + 51 }, { x: X + dx, z: Z - 30 }, { x: X + 10, z: Z - 30 }]),
    update(position, night) {
      for (const light of lights) {
        const distance = Math.hypot(position.x - X - light.position.x, position.y - light.position.y, position.z - Z - light.position.z);
        light.visible = distance < 38 && night > 0.001;
        light.intensity = 140 * night;
      }
    },
  };
}
