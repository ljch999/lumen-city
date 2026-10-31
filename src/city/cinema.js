import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = {
  shell: new THREE.MeshStandardMaterial({ color: 0x777e80, roughness: 0.86 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x26343d, roughness: 0.68, metalness: 0.24 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x9caaa8, roughness: 0.5, metalness: 0.45 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x566169, roughness: 0.9 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x613c42, roughness: 1 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x9a4b53, roughness: 0.93 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x97c9cb, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.24, side: THREE.DoubleSide }),
  teal: new THREE.MeshStandardMaterial({ color: 0x5eb7b7, emissive: 0x2d9c9b, emissiveIntensity: 0.28 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xffe2ad, emissive: 0xffba6d, emissiveIntensity: 0.25 }),
};
const screenTime = { value: 0 };

export function updateCinema(night, time) {
  M.teal.emissiveIntensity = 0.28 + night * 0.9;
  M.warm.emissiveIntensity = 0.25 + night * 0.8;
  screenTime.value = time;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function box(material, x, y, z, width, height, depth) {
    if (!batches.has(material)) batches.set(material, []);
    object.position.set(x, y, z);
    object.scale.set(width, height, depth);
    object.updateMatrix();
    batches.get(material).push(object.matrix.clone());
  }
  function solid(x, z, width, depth) {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind: 'building' });
  }
  function finish() {
    for (const [material, matrices] of batches) {
      const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, solid, finish };
}

function graphic(group, title, subtitle, x, y, z, width, height, poster = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = poster ? 1280 : 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`影城标识无法创建：${title} 缺少 Canvas 2D`);
  ctx.fillStyle = poster ? '#152e3d' : '#1d333b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#5cc5be';
  ctx.fillRect(32, 28, 12, canvas.height - 56);
  if (poster) {
    ctx.fillStyle = '#bd7780';
    ctx.beginPath(); ctx.arc(600, 460, 220, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#233f4c';
    for (let i = 0; i < 9; i += 1) {
      const x0 = 80 + i * 106, h = 160 + (i * 47 % 180);
      ctx.fillRect(x0, 800 - h, 78, h);
    }
    ctx.fillStyle = '#dce8dc'; ctx.font = 'bold 76px sans-serif';
    ctx.fillText(title, 86, 1000);
    ctx.font = '34px sans-serif'; ctx.fillText(subtitle, 90, 1085);
  } else {
    ctx.fillStyle = '#e8f2e9'; ctx.font = 'bold 104px sans-serif';
    ctx.fillText(title, 74, 128);
    ctx.fillStyle = '#a9d6d1'; ctx.font = '32px sans-serif'; ctx.fillText(subtitle, 80, 195);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  panel.position.set(x, y, z);
  group.add(panel);
}

function movieScreen() {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: screenTime },
    vertexShader: 'varying vec2 uvPosition; void main() { uvPosition = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 uvPosition;
      uniform float time;
      void main() {
        vec2 uv = uvPosition;
        vec3 color = mix(vec3(0.08, 0.22, 0.28), vec3(0.025, 0.055, 0.14), uv.y);
        float sunDistance = length((uv - vec2(0.68, 0.63)) * vec2(15.2 / 5.1, 1.0));
        float sun = 1.0 - smoothstep(0.115, 0.12, sunDistance);
        color = mix(color, vec3(0.9, 0.48, 0.38), sun * 0.85);
        float tower = floor(uv.x * 18.0);
        float top = 0.16 + 0.22 * (0.5 + 0.5 * sin(tower * 4.7));
        float building = 1.0 - step(top, uv.y);
        vec2 panes = fract(vec2(uv.x * 90.0, uv.y * 42.0));
        float window = step(0.24, panes.x) * step(panes.x, 0.63) * step(0.28, panes.y) * step(panes.y, 0.64);
        color = mix(color, vec3(0.035, 0.075, 0.12) + window * vec3(0.13, 0.27, 0.29), building);
        float moving = abs(fract(uv.x - time * 0.055) - 0.5);
        float light = (1.0 - smoothstep(0.012, 0.07, moving)) * (1.0 - smoothstep(0.004, 0.014, abs(uv.y - 0.47)));
        color += light * vec3(0.46, 0.78, 0.72);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    toneMapped: false,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 5.1), material);
  screen.name = 'cinema animated screen';
  screen.position.set(0, 4.65, -10.63);
  return screen;
}

export function createCinema() {
  const group = new THREE.Group();
  group.name = 'city cinema';
  const b = builder(group);
  b.box(M.floor, 0, 0.005, 0, 24, 0.01, 23);
  b.box(M.carpet, 0, 0.012, -3.7, 21.8, 0.012, 13.6);
  b.box(M.dark, 0, 9.05, -0.85, 22.5, 0.3, 19.9);

  for (const side of [-1, 1]) {
    b.box(M.shell, side * 11.1, 4.5, -0.9, 0.24, 9, 19.8);
    b.solid(side * 11.1, -0.9, 0.24, 19.8);
    b.box(M.shell, side * 6.55, 4.5, 9, 9.1, 9, 0.24);
    b.solid(side * 6.55, 9, 9.1, 0.24);
    b.box(M.glass, side * 6.45, 2.05, 9.14, 7.8, 3.25, 0.08);
    for (const x of [3.1, 5.4, 7.7, 10]) b.box(M.trim, side * x, 2.05, 9.23, 0.09, 3.3, 0.12);
    b.box(M.dark, side * 11.2, 4.5, -0.9, 0.2, 9.1, 19.9);
    b.box(M.dark, side * 6.55, 2.45, 3.2, 9.1, 4.9, 0.22);
    b.solid(side * 6.55, 3.2, 9.1, 0.22);
    b.box(M.trim, side * 2.05, 2.35, 9.1, 0.16, 4.7, 0.24);
    b.box(M.teal, side * 10.4, 5.45, 9.3, 0.16, 4.0, 0.15);
  }
  b.box(M.dark, 0, 4.5, -10.8, 22.4, 9, 0.24);
  b.solid(0, -10.8, 22.4, 0.24);
  b.box(M.dark, 0, 7.15, 9, 22.4, 3.7, 0.24);
  b.box(M.dark, 0, 5.1, 3.2, 22.4, 0.4, 0.22);
  b.box(M.dark, 0, 4.95, 9.75, 21.9, 0.22, 2.6);
  b.box(M.teal, 0, 4.83, 11.02, 21.6, 0.07, 0.08);
  for (const x of [-8.5, -4.2, 0, 4.2, 8.5]) b.box(M.warm, x, 4.8, 10.3, 0.55, 0.05, 0.35);
  graphic(group, 'LUMEN CINEMA', 'FILMS  /  STORIES  /  CITY LIGHTS', 0, 6.5, 9.16, 15.8, 2.0);
  graphic(group, 'SKYWARD', 'NOW SHOWING', -7.25, 2.3, 9.28, 2.0, 2.5, true);
  graphic(group, 'NEON TRAIL', 'COMING SOON', 7.25, 2.3, 9.28, 2.0, 2.5, true);

  b.box(M.dark, -6.5, 0.72, 5.5, 5.8, 1.42, 1.25);
  b.box(M.trim, -6.5, 1.48, 5.5, 6, 0.12, 1.4);
  b.solid(-6.5, 5.5, 6, 1.4);
  b.box(M.teal, -6.5, 1.85, 5.16, 1.2, 0.65, 0.12);
  b.box(M.dark, 6.5, 1.0, 5.5, 1.7, 2, 1.3);
  b.box(M.teal, 6.5, 1.35, 6.17, 1.25, 0.95, 0.06);
  b.solid(6.5, 5.5, 1.7, 1.3);
  for (const x of [-8, 8]) b.box(M.warm, x, 4.4, 6.1, 2.5, 0.08, 0.22);

  b.box(M.trim, 0, 4.65, -10.72, 15.65, 5.55, 0.14);
  group.add(movieScreen());
  for (const z of [-7.0, -4.8, -2.6, -0.4]) for (const side of [-1, 1]) {
    for (const x of [2.4, 3.9, 5.4, 6.9, 8.4]) {
      b.box(M.seat, side * x, 0.58, z, 1.15, 0.25, 0.9);
      b.box(M.seat, side * x, 1.07, z + 0.38, 1.15, 1.0, 0.2);
      b.box(M.dark, side * x, 0.29, z, 0.2, 0.55, 0.55);
      b.box(M.dark, side * (x + 0.64), 0.77, z, 0.1, 0.1, 0.9);
    }
    b.solid(side * 5.4, z, 7.2, 1.1);
  }
  for (const z of [-8.7, -6.5, -4.3, -2.1, 0.1, 2.3]) for (const side of [-1, 1]) {
    b.box(M.warm, side * 1.65, 0.035, z, 0.1, 0.035, 0.48);
  }
  for (const side of [-1, 1]) for (const z of [-8, -4, 0]) b.box(M.teal, side * 10.95, 3.1, z, 0.06, 1.4, 0.12);
  for (const x of [-7, 0, 7]) b.box(M.dark, x, 9.32, -4, 2.6, 0.45, 2.2);

  const lobbyLight = new THREE.PointLight(0xffd7aa, 65, 18, 2);
  lobbyLight.name = 'cinema lobby light';
  lobbyLight.position.set(0, 4, 6);
  group.add(lobbyLight);
  const screenLight = new THREE.PointLight(0x82d1d4, 48, 19, 2);
  screenLight.name = 'cinema screen light';
  screenLight.position.set(0, 4.2, -8.8);
  group.add(screenLight);

  return {
    group,
    colliders: b.finish(),
    routes: [{ points: [{ x: 0, z: 11.2 }, { x: 0, z: -8.6 }], capacity: 1, workwear: false }],
    width: 24, depth: 23, height: 9.6,
  };
}
