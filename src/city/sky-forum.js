import * as THREE from 'three';

const BASE = 0.05;
const GALLERY = 2.4;
const LANDING = 4.8;
const TERRACE = 7.2;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const FOLIAGE = new THREE.SphereGeometry(1, 12, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x899b98, roughness: 0.92 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x657d7c, roughness: 0.82 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb5c7bf, roughness: 0.82 }),
  ramp: new THREE.MeshStandardMaterial({ color: 0x76948f, roughness: 0.88 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x2a444b, roughness: 0.48, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa6c2bc, roughness: 0.34, metalness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9bd8cf, transparent: true, opacity: 0.26, depthWrite: false, roughness: 0.2, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263c41, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x937760, roughness: 0.83 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x527d67, roughness: 1 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8ce3d5, emissive: 0x4fbeaf, emissiveIntensity: 0.34, roughness: 0.4 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd9f8e8, emissive: 0x90e2cf, emissiveIntensity: 0.25, roughness: 0.48 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xd5ac6c, emissive: 0x906d39, emissiveIntensity: 0.2, roughness: 0.6 }),
};
let signMaterial, wayfindingMaterial, exhibitMaterials;

// Each terrace occupies a different part of the plot, so ground height remains unambiguous.
export function skyForumGround(x, z) {
  if (Math.abs(x) > 13 || Math.abs(z) > 15) return null;
  if (x >= -11 && x <= 1 && z >= -14 && z <= 1) return GALLERY;
  if (x >= -11 && x <= -7 && z >= 1 && z <= 11) return BASE + (GALLERY - BASE) * (11 - z) / 10;
  if (x >= -3 && x <= 1 && z >= 1 && z <= 11) return GALLERY + (LANDING - GALLERY) * (z - 1) / 10;
  if (x >= -3 && x <= 11 && z >= 11 && z <= 14) return LANDING;
  if (x >= 7 && x <= 11 && z >= 1 && z <= 11) return LANDING + (TERRACE - LANDING) * (11 - z) / 10;
  if (x >= 3 && x <= 11 && z >= -14 && z <= 1) return TERRACE;
  return BASE;
}

export function skyForumNavigationRoutes(centerX, centerZ) {
  const point = (x, z) => ({ x: centerX + x, z: centerZ + z, height: skyForumGround(x, z) ?? 0 });
  return [
    [[-9, 16.2], [-9, 11], [-9, 1], [-9, 0], [-5, 0]],
    [[-5, 0], [-5, -7]],
    [[-5, 0], [-1, 0], [-1, 1], [-1, 11], [-1, 12.5], [9, 12.5], [9, 11], [9, 1], [9, 0], [7, 0], [7, -6]],
  ].map((path) => path.map(([x, z]) => point(x, z)));
}

export function setSkyForumLighting(night) {
  M.screen.emissiveIntensity = 0.34 + night * 1.0;
  M.light.emissiveIntensity = 0.25 + night * 1.1;
  M.warm.emissiveIntensity = 0.2 + night * 0.6;
  if (signMaterial) signMaterial.emissiveIntensity = 0.15 + night * 0.85;
  if (wayfindingMaterial) wayfindingMaterial.emissiveIntensity = 0.2 + night * 0.8;
  if (exhibitMaterials) for (const material of exhibitMaterials) material.emissiveIntensity = 0.25 + night * 0.65;
}

function ramp(group, x0, x1, z0, z1, y0, y1, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    x0, BASE, z0, x1, BASE, z0, x0, BASE, z1, x1, BASE, z1,
    x0, y0, z0, x1, y0, z0, x0, y1, z1, x1, y1, z1,
  ], 3));
  geometry.setIndex([4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, M.ramp);
  mesh.name = name;
  mesh.castShadow = true; mesh.receiveShadow = true;
  group.add(mesh);
}

function sign(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('城市观景中心无法创建标识：Canvas 2D 不可用');
    context.fillStyle = '#193b42'; context.fillRect(0, 0, 1024, 256);
    context.fillStyle = '#91e2d1'; context.fillRect(30, 31, 10, 192);
    context.font = 'bold 72px sans-serif'; context.fillText('SKY FORUM', 67, 111);
    context.fillStyle = '#dcece2'; context.font = '30px sans-serif';
    context.fillText('CITY  /  IDEAS  /  OBSERVATION', 70, 175);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.68 });
  }
  const gallery = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1), signMaterial);
  gallery.name = 'sky forum gallery sign'; gallery.position.set(-5, 7.25, -2.86); group.add(gallery);
  const entry = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), signMaterial);
  entry.name = 'sky forum street sign'; entry.position.set(-9, 3.5, 13.15); group.add(entry);
}

function addExhibitScreens(group) {
  if (!exhibitMaterials) {
    const titles = ['CITY NETWORK', 'CLEAN ENERGY', 'PUBLIC SPACE'];
    exhibitMaterials = titles.map((title, index) => {
      const canvas = document.createElement('canvas');
      canvas.width = 768; canvas.height = 384;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('城市观景中心无法创建展览屏幕：Canvas 2D 不可用');
      ctx.fillStyle = '#173c43'; ctx.fillRect(0, 0, 768, 384);
      ctx.fillStyle = '#99e3d5'; ctx.font = 'bold 40px sans-serif'; ctx.fillText(title, 30, 58);
      ctx.fillStyle = '#b6d3ca'; ctx.font = '23px sans-serif'; ctx.fillText('LUMEN CITY  /  FUTURE VISION', 31, 97);
      ctx.fillStyle = '#43877f'; ctx.fillRect(30, 115, 708, 3);
      if (index === 0) {
        ctx.strokeStyle = '#51928b'; ctx.lineWidth = 9;
        for (const x of [104, 204, 304, 404, 504, 604]) { ctx.beginPath(); ctx.moveTo(x, 155); ctx.lineTo(x, 329); ctx.stroke(); }
        for (const y of [170, 235, 300]) { ctx.beginPath(); ctx.moveTo(74, y); ctx.lineTo(650, y); ctx.stroke(); }
        ctx.strokeStyle = '#a2f1de'; ctx.lineWidth = 15;
        ctx.beginPath(); ctx.moveTo(74, 300); ctx.lineTo(204, 300); ctx.lineTo(204, 235); ctx.lineTo(404, 235); ctx.lineTo(404, 170); ctx.lineTo(650, 170); ctx.stroke();
        for (const [x, y] of [[204, 300], [204, 235], [404, 235], [404, 170]]) { ctx.fillStyle = '#d1fff0'; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); }
      } else if (index === 1) {
        ctx.fillStyle = '#e5d69f'; ctx.beginPath(); ctx.arc(133, 225, 47, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#477e77'; ctx.fillRect(221, 202, 135, 105); ctx.fillRect(381, 175, 135, 132); ctx.fillRect(541, 144, 135, 163);
        ctx.fillStyle = '#a0ead4'; ctx.fillRect(232, 268, 113, 29); ctx.fillRect(392, 241, 113, 56); ctx.fillRect(552, 210, 113, 87);
        ctx.fillStyle = '#c4e0d5'; ctx.font = '22px sans-serif'; ctx.fillText('SOLAR', 230, 342); ctx.fillText('STORAGE', 389, 342); ctx.fillText('MOBILITY', 545, 342);
      } else {
        ctx.fillStyle = '#487c68'; ctx.fillRect(70, 155, 230, 156); ctx.fillRect(409, 155, 235, 156);
        ctx.strokeStyle = '#b6e8c7'; ctx.lineWidth = 13;
        ctx.beginPath(); ctx.moveTo(70, 264); ctx.lineTo(300, 185); ctx.lineTo(410, 264); ctx.lineTo(644, 185); ctx.stroke();
        ctx.fillStyle = '#ccebdc'; ctx.font = '24px sans-serif'; ctx.fillText('PARKS', 70, 345); ctx.fillText('WALKABLE STREETS', 408, 345);
      }
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.68 });
    });
  }
  const geometry = new THREE.PlaneGeometry(2.42, 1.25);
  for (const [index, x] of [-8.2, -5, -1.8].entries()) {
    const screen = new THREE.Mesh(geometry, exhibitMaterials[index]);
    screen.name = 'sky forum city exhibit'; screen.position.set(x, 4.7, -13.665); group.add(screen);
  }
}

function addWayfinding(group) {
  if (!wayfindingMaterial) {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('城市观景中心无法创建导览牌：Canvas 2D 不可用');
    ctx.fillStyle = '#173c43'; ctx.fillRect(0, 0, 768, 192);
    ctx.fillStyle = '#a3e8d8'; ctx.font = 'bold 65px sans-serif'; ctx.fillText('SKY DECK', 35, 105);
    ctx.font = '27px sans-serif'; ctx.fillText('OBSERVATION  /  7 M', 38, 153);
    ctx.strokeStyle = '#b1f1de'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(563, 93); ctx.lineTo(706, 93);
    ctx.lineTo(663, 55); ctx.moveTo(706, 93); ctx.lineTo(663, 131); ctx.stroke();
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    wayfindingMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), wayfindingMaterial);
  sign.name = 'sky forum deck direction'; sign.position.set(-1, 4.9, -0.65); group.add(sign);
}

export function createSkyForum() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), object = new THREE.Object3D();
  group.name = 'Sky Forum observation center';
  function part(geometry, material, x, y, z, w, h, d, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    object.position.set(x, y, z); object.rotation.set(rx, 0, 0); object.scale.set(w, h, d); object.updateMatrix();
    byMaterial.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rx = 0) => part(BOX, material, x, y, z, w, h, d, rx);
  const round = (material, x, y, z, w, h, d) => part(ROUND, material, x, y, z, w, h, d);
  function solid(x, z, w, d, top, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind, cameraMaxY: top, flightMaxY: top });
  }
  function rail(x, z, w, d, y) {
    box(M.frame, x, y + 0.14, z, w, 0.28, d);
    box(M.metal, x, y + 1.1, z, w, 0.1, d);
    const count = Math.max(1, Math.ceil(Math.max(w, d) / 1.6));
    for (let i = 0; i <= count; i += 1) {
      const fraction = i / count - 0.5;
      box(M.frame, x + (w > d ? fraction * w : 0), y + 0.72,
        z + (d > w ? fraction * d : 0), 0.09, 0.85, 0.09);
    }
    solid(x, z, w, d, y + 1.17);
  }
  function rampRails(x0, x1, low, high) {
    const slope = -Math.atan2(high - low, 10);
    for (let index = 0; index < 10; index += 1) {
      const z = 1.5 + index, y = THREE.MathUtils.lerp(low, high, (z - 1) / 10);
      for (const x of [x0, x1]) {
        box(M.frame, x, y + 0.18, z, 0.18, 0.36, 1.03, slope);
        box(M.metal, x, y + 1.08, z, 0.1, 0.1, 1.03, slope);
        if (index % 2 === 0) box(M.frame, x, y + 0.66, z, 0.08, 0.85, 0.08);
        solid(x, z, 0.18, 1.03, y + 1.24);
      }
    }
  }

  // All three ramps are solid volumes; their tops meet the adjoining terraces exactly.
  box(M.paving, 0, 0.025, 0, 26, 0.05, 30);
  box(M.concrete, -5, (GALLERY - 0.05) / 2, -6.5, 12, GALLERY - 0.05, 15);
  box(M.floor, -5, GALLERY - 0.025, -6.5, 12, 0.05, 15);
  box(M.concrete, 4, (LANDING - 0.05) / 2, 12.5, 14, LANDING - 0.05, 3);
  box(M.floor, 4, LANDING - 0.025, 12.5, 14, 0.05, 3);
  box(M.concrete, 7, (TERRACE - 0.05) / 2, -6.5, 8, TERRACE - 0.05, 15);
  box(M.floor, 7, TERRACE - 0.025, -6.5, 8, 0.05, 15);
  for (const x of [4.5, 6.5, 8.5, 10.5]) box(M.paving, x, TERRACE + 0.008, -6.5, 0.025, 0.01, 14.8);
  for (const z of [-12, -10, -8, -6, -4, -2, 0]) box(M.paving, 7, TERRACE + 0.01, z, 7.8, 0.01, 0.025);
  // Recessed panels and light strips give the raised public platform a street-facing facade.
  box(M.frame, 4, 0.45, 14.015, 13.8, 0.12, 0.03);
  box(M.frame, 4, 4.32, 14.015, 13.8, 0.12, 0.03);
  for (const x of [-2.2, 0.3, 2.8, 5.3, 7.8, 10.3]) {
    box(M.frame, x, 2.4, 14.02, 0.08, 3.8, 0.04);
    box(M.light, x + 0.12, 2.4, 14.045, 0.035, 3.35, 0.025);
  }
  ramp(group, -11, -7, 1, 11, GALLERY, BASE, 'sky forum lower ramp');
  ramp(group, -3, 1, 1, 11, GALLERY, LANDING, 'sky forum middle ramp');
  ramp(group, 7, 11, 1, 11, TERRACE, LANDING, 'sky forum upper ramp');
  rampRails(-11, -7, GALLERY, BASE);
  rampRails(-3, 1, GALLERY, LANDING);
  rampRails(7, 11, TERRACE, LANDING);

  // Protect every exposed change in height, leaving only the ramp connections open.
  rail(-11.08, -1, 0.16, 4, GALLERY);
  rail(1.08, -1, 0.16, 4, GALLERY);
  rail(-5, 1.08, 4, 0.16, GALLERY);
  rail(-3.08, 12.5, 0.16, 3, LANDING);
  rail(11.08, 12.5, 0.16, 3, LANDING);
  rail(4, 14.08, 14, 0.16, LANDING);
  rail(4, 10.92, 6, 0.16, LANDING);
  rail(3.08, -6.5, 0.16, 15, TERRACE);
  rail(11.08, -6.5, 0.16, 15, TERRACE);
  rail(7, -14.08, 8, 0.16, TERRACE);
  rail(5, 1.08, 4, 0.16, TERRACE);

  // The gallery occupies the first terrace and opens onto its landing.
  box(M.floor, -5, GALLERY + 0.015, -8.5, 11.8, 0.03, 10.8);
  for (const x of [-10, -8, -6, -4, -2, 0]) box(M.paving, x, GALLERY + 0.035, -8.5, 0.025, 0.01, 10.6);
  for (const z of [-13, -11, -9, -7, -5]) box(M.paving, -5, GALLERY + 0.035, z, 11.6, 0.01, 0.025);
  for (const x of [-11, 1]) {
    box(M.glass, x, 4.45, -8.5, 0.1, 4.1, 11);
    box(M.frame, x, 2.68, -8.5, 0.22, 0.55, 11);
    for (const z of [-14, -11.25, -8.5, -5.75, -3]) box(M.frame, x, 4.5, z, 0.18, 4.25, 0.14);
    solid(x, -8.5, 0.22, 11, 6.7);
  }
  box(M.glass, -5, 4.45, -14, 12, 4.1, 0.1);
  box(M.frame, -5, 2.68, -14, 12, 0.55, 0.22);
  solid(-5, -14, 12, 0.22, 6.7);
  for (const [x, w] of [[-8.9, 4.2], [-1.1, 4.2]]) {
    box(M.glass, x, 4.45, -3, w, 4.1, 0.1);
    box(M.frame, x, 2.68, -3, w, 0.55, 0.22);
    solid(x, -3, w, 0.22, 6.7);
  }
  for (const x of [-11, -6.8, -3.2, 1]) box(M.frame, x, 4.45, -3, 0.16, 4.1, 0.2);
  box(M.frame, -5, 6.55, -8.5, 12.2, 0.24, 11.2);
  box(M.metal, -5, 6.7, -8.5, 12.4, 0.08, 11.4);
  for (const z of [-11.7, -8.3, -4.9]) box(M.light, -5, 6.41, z, 9.8, 0.05, 0.11);

  // Reception, city model, digital exhibits and seating sit away from the clear central route.
  box(M.wood, -9.1, 3.12, -11.5, 2.3, 1.35, 1.15);
  box(M.floor, -9.1, 3.82, -11.5, 2.45, 0.08, 1.3);
  box(M.dark, -9.2, 4.05, -11.5, 0.72, 0.4, 0.08);
  box(M.screen, -9.2, 4.06, -11.45, 0.62, 0.3, 0.025);
  solid(-9.1, -11.5, 2.45, 1.3, 3.9);
  box(M.dark, -2.4, 3.0, -10.2, 2.2, 1.2, 2.1);
  box(M.metal, -2.4, 3.65, -10.2, 2.3, 0.08, 2.2);
  for (let i = 0; i < 5; i += 1) for (let j = 0; j < 4; j += 1) {
    const h = 0.18 + ((i * 3 + j * 5) % 6) * 0.12;
    box((i + j) % 3 ? M.screen : M.metal, -3.22 + i * 0.4, 3.69 + h / 2, -10.92 + j * 0.42, 0.22, h, 0.22);
  }
  solid(-2.4, -10.2, 2.3, 2.2, 4.5);
  for (const x of [-8.2, -5, -1.8]) {
    box(M.dark, x, 4.7, -13.78, 2.6, 1.45, 0.12);
    box(M.screen, x, 4.7, -13.7, 2.42, 1.25, 0.04);
    box(M.light, x, 4.25, -13.67, 1.9, 0.04, 0.02);
  }
  addExhibitScreens(group);
  box(M.wood, -9.55, 2.95, -6.3, 1.25, 0.15, 2.1);
  box(M.frame, -9.55, 2.72, -6.3, 1.05, 0.45, 0.14);
  solid(-9.55, -6.3, 1.25, 2.1, 3.05, 'prop');

  // Upper deck: viewing markers, low benches, greenery and a distinct illuminated crown.
  for (const x of [4.2, 9.8]) {
    box(M.dark, x, 7.6, -12.4, 1.0, 0.75, 1.0);
    for (const [dx, dz, dy] of [[-0.27, -0.23, 0], [0.27, -0.23, 0.08], [-0.22, 0.24, 0.06], [0.22, 0.24, 0], [0, 0, 0.25]]) {
      part(FOLIAGE, M.leaf, x + dx, 8.15 + dy, -12.4 + dz, 0.36, 0.32, 0.36);
    }
    solid(x, -12.4, 1.05, 1.05, 8.52, 'prop');
  }
  box(M.wood, 4.2, 7.74, -5.2, 0.9, 0.13, 2.7);
  box(M.frame, 4.2, 7.5, -5.2, 0.75, 0.45, 0.12);
  solid(4.2, -5.2, 0.9, 2.7, 7.8, 'prop');
  const guideGeometry = new THREE.PlaneGeometry(0.45, 0.5);
  for (const z of [-10.6, -7.6, -4.6]) {
    box(M.frame, 10.25, 7.9, z, 0.38, 1.3, 0.45);
    box(M.screen, 10.23, 8.56, z, 0.52, 0.1, 0.58);
    const display = new THREE.Mesh(guideGeometry, exhibitMaterials[0]);
    display.name = 'sky forum viewing guide'; display.rotation.x = -Math.PI / 2;
    display.position.set(10.23, 8.615, z); group.add(display);
    solid(10.25, z, 0.52, 0.58, 8.65, 'prop');
  }
  for (const z of [-13.5, -9.5, -5.5, -1.5]) {
    box(M.frame, 12.35, 6.7, z, 0.28, 13.4, 0.28);
    box(M.light, 12.18, 7.5, z, 0.08, 8.2, 0.1);
    solid(12.35, z, 0.28, 0.28, 13.4, 'prop');
  }
  box(M.frame, 12.35, 13.4, -7.5, 0.3, 0.3, 12.4);
  box(M.screen, 12.15, 13.48, -7.5, 0.06, 0.12, 12.1);

  // A person-wide entry makes the walkway accessible while excluding cars.
  for (const x of [-10.25, -7.75]) {
    round(M.frame, x, 0.52, 12.7, 0.32, 1, 0.32);
    round(M.warm, x, 0.9, 12.7, 0.34, 0.14, 0.34);
    solid(x, 12.7, 0.34, 0.34, 1.05, 'prop');
  }
  for (const x of [-11, -7]) {
    box(M.frame, x, 1.86, 13.1, 0.18, 3.7, 0.18);
    solid(x, 13.1, 0.18, 0.18, 3.7);
  }
  box(M.frame, -9, 3.56, 13.05, 4.2, 1.18, 0.15);
  box(M.light, -9, 3.0, 13.18, 3.9, 0.06, 0.06);
  sign(group);
  addWayfinding(group);

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true;
    group.add(mesh);
  }
  const light = new THREE.PointLight(0xd5f6e7, 65, 20, 2);
  light.name = 'sky forum gallery light'; light.position.set(-5, 6.1, -8.5); group.add(light);
  const routes = [
    [{ x: -9, z: 16.2 }, { x: -9, z: 11 }, { x: -9, z: 0 }, { x: -5, z: 0 }, { x: -5, z: -7 }],
    [{ x: -9, z: 16.2 }, { x: -9, z: 11 }, { x: -9, z: 0 }, { x: -1, z: 0 }, { x: -1, z: 12.5 }, { x: 9, z: 12.5 }, { x: 9, z: 0 }, { x: 7, z: -6 }],
  ].map((points) => ({ points, capacity: 1, pauseEnd: 8 }));
  return { group, colliders, routes, width: 26, depth: 30, height: 13.6,
    entrances: [{ axis: 'z', side: 1, offset: 14.7, lateralOffset: -9, width: 1.5 }],
    shelters: [{ x: -5, y: 4.55, z: -8.5, w: 12.2, h: 4.3, d: 11.2 }] };
}

export function createSkyForumProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [
    box('forecourt', 0, 0.025, 0, 26, 0.05, 30),
    box('neutral', -5, 1.2, -6.5, 12, 2.4, 15),
    box('glass', -5, 4.5, -8.5, 12, 4.2, 11),
    box('roof', -5, 6.7, -8.5, 12.4, 0.16, 11.4),
    box('neutral', 7, 3.6, -6.5, 8, 7.2, 15),
    box('neutral', 4, 2.4, 12.5, 14, 4.8, 3),
    ...[[-9, 1.2], [-1, 3.6], [9, 6]].map(([x, y]) => box('neutral', x, y / 2, 6, 4, y, 10)),
    box('innovationAccent', 12.25, 13.4, -7.5, 0.3, 0.3, 12.4),
  ];
}
