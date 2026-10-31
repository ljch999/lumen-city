import * as THREE from 'three';

// The ridge runs along Z so the roof matches the near rowhouse model.
export function createGableGeometry() {
  const a = [-0.5, -0.5, -0.5], b = [0.5, -0.5, -0.5], c = [0, 0.5, -0.5];
  const d = [-0.5, -0.5, 0.5], e = [0.5, -0.5, 0.5], f = [0, 0.5, 0.5];
  const triangles = [a, d, f, a, f, c, b, c, f, b, f, e, d, e, f, a, c, b, a, b, e, a, e, d];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createRowFacadeTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('排屋远景立面无法创建：Canvas 2D 不可用');
  ctx.fillStyle = kind === 'brick' ? '#80665b' : '#aaa99a';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = kind === 'brick' ? '#9c7b69' : '#c4c0ae';
  for (const y of [42, 194, 346]) ctx.fillRect(0, y, 256, 6);
  for (const y of [65, 216]) for (const x of [28, 143]) {
    ctx.fillStyle = '#323f40';
    ctx.fillRect(x, y, 85, 102);
    ctx.fillStyle = '#4c666b';
    ctx.fillRect(x + 7, y + 7, 71, 88);
    ctx.fillStyle = '#303c3c';
    ctx.fillRect(x + 40, y + 7, 5, 88);
    ctx.fillRect(x + 7, y + 49, 71, 5);
    ctx.fillStyle = '#b3aaa0';
    ctx.fillRect(x - 4, y + 102, 93, 7);
  }
  ctx.fillStyle = '#303e41';
  ctx.fillRect(16, 368, 224, 129);
  ctx.fillStyle = '#536b6b';
  ctx.fillRect(24, 376, 98, 112);
  ctx.fillRect(130, 376, 102, 112);
  ctx.fillStyle = '#263536';
  ctx.fillRect(16, 359, 224, 11);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBuildingProxy(record) {
  const { type, width: w, depth: d, height: h } = record;
  const parts = [];
  const add = (shape, palette, x, y, z, width, height, depth) => {
    parts.push({ shape, palette, x: x * w, y: y * h, z: z * d, w: width * w, h: height * h, d: depth * d });
  };
  const box = (palette, x, bottom, z, width, height, depth) => add('box', palette, x, bottom + height / 2, z, width, height, depth);
  const stripe = (x, bottom, z, width, height) => add('stripe', 'roofStripe', x, bottom + height / 2, z, width, height, 1 / d);
  const cylinder = (palette, x, bottom, z, width, height, depth) => add('cylinder', palette, x, bottom + height / 2, z, width, height, depth);

  if (type.startsWith('rowhouse')) {
    const awning = type === 'rowhouseCafe' ? 'fireTrim' : type === 'rowhouseStudio' ? 'foliage' : 'roof';
    for (let unit = -1; unit <= 1; unit += 1) {
      const x = unit * 7.1 / 22, top = (unit === 0 ? 12.25 : 11.45) / 14.45;
      box(unit === 0 ? 'rowPlaster' : 'rowBrick', x, 0, 0, 6.85 / 22, top, 17.4 / 20);
      add('gable', 'roof', x, top + 1.1 / 14.45, 0, 6.6 / 22, 2.2 / 14.45, 17.1 / 20);
      box(unit === 0 ? awning : 'roof', x, 3.66 / 14.45, 9.35 / 20, 6.1 / 22, 0.14 / 14.45, 1.25 / 20);
    }
    return parts;
  }

  if (type === 'industrial') {
    box('industrialWall', 0, 0, 0, 26.2 / 28, 8.3 / 24.2, 19.6 / 22);
    box('roof', 0, 8.3 / 24.2, 0, 26.5 / 28, 0.25 / 24.2, 19.9 / 22);
    for (const x of [-10, -5, 0, 5, 10]) box('roof', x / 28, 8.55 / 24.2, -1 / 22, 4 / 28, 1.35 / 24.2, 8 / 22);
    for (const [x, height] of [[-10, 16], [9, 13.5]]) {
      cylinder('industrialWall', x / 28, 7.9 / 24.2, -6 / 22, 1.5 / 28, height / 24.2, 1.5 / 22);
      cylinder('roof', x / 28, (height + 7.9) / 24.2, -6 / 22, 1.3 / 28, 0.25 / 24.2, 1.3 / 22);
    }
    for (const x of [-8.7, 8.7]) box('forecourt', x / 28, 0.3 / 24.2, 9.86 / 22, 6 / 28, 4.5 / 24.2, 0.18 / 22);
    box('glass', 0, 5 / 24.2, 9.86 / 22, 21 / 28, 1.35 / 24.2, 0.1 / 22);
    return parts;
  }

  if (type === 'garage') {
    for (let floor = 0; floor <= 5; floor += 1) box('roof', 0, (0.175 + floor * 3.05) / 15.75, 0, 21 / 22, 0.25 / 15.75, 20 / 22);
    for (const x of [-9.9, -3.3, 3.3, 9.9]) for (const z of [-9.4, 9.4]) box('roof', x / 22, 0.4 / 15.75, z / 22, 0.55 / 22, 15.25 / 15.75, 0.55 / 22);
    for (let floor = 1; floor < 5; floor += 1) for (const side of [-1, 1]) {
      const bottom = (1.46 + floor * 3.05) / 15.75;
      box('forecourt', 0, bottom, side * 9.85 / 22, 19.6 / 22, 0.12 / 15.75, 0.13 / 22);
      box('forecourt', side * 10.35 / 22, bottom, 0, 0.13 / 22, 0.12 / 15.75, 18.6 / 22);
    }
    for (let floor = 1; floor < 5; floor += 2) for (const x of [-6.6, 3]) {
      box('forecourt', x / 22, (0.625 + floor * 3.05) / 15.75, 5 / 22, 2 / 22, 0.7 / 15.75, 3.5 / 22);
      box('glass', x / 22, (1.29 + floor * 3.05) / 15.75, 5 / 22, 1.8 / 22, 0.45 / 15.75, 1.7 / 22);
    }
    return parts;
  }

  if (type.startsWith('residential')) {
    box('neutral', 0, 0, 0, 20.4 / 22, 4.5 / 42.55, 19.2 / 22);
    box('neutral', 0, 4.5 / 42.55, 0, 18 / 22, 36.6 / 42.55, 18 / 22);
    box('roof', 0, 41.1 / 42.55, 0, 18.4 / 22, 0.4 / 42.55, 18.4 / 22);
    box('roof', 0, 41.5 / 42.55, 0, 7 / 22, 1.05 / 42.55, 6 / 22);
    for (let floor = 0; floor < 12; floor += 2) for (const side of [-1, 1]) {
      const bottom = (4.65 + floor * 3.05) / 42.55;
      box('roof', 0, bottom, side * 9.52 / 22, 17.6 / 22, 0.16 / 42.55, 1.05 / 22);
      box('roof', side * 9.52 / 22, bottom, 0, 1.05 / 22, 0.16 / 42.55, 17.6 / 22);
    }
    return parts;
  }

  if (type.startsWith('hotel')) {
    box('neutral', 0, 0, 0, 20.2 / 22, 4.8 / 44.25, 19 / 22);
    box(type === 'hotelHarbor' ? 'neutral' : 'brick', 0, 4.8 / 44.25, 0, 18.2 / 22, 37.8 / 44.25, 16.2 / 22);
    box('roof', 0, 42.6 / 44.25, 0, 18.6 / 22, 0.45 / 44.25, 16.6 / 22);
    box('roof', 0, 43.05 / 44.25, 8.2 / 22, 9.6 / 22, 1.2 / 44.25, 0.25 / 22);
    const fins = type === 'hotel' ? [-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8] : [-7.8, 0, 7.8];
    for (const x of fins) for (const side of [-1, 1]) {
      stripe(x / 22, 4.8 / 44.25, side * 8.23 / 22, 0.16 / 22, 37.8 / 44.25);
    }
    if (type === 'hotelHarbor') for (let floor = 0; floor < 12; floor += 2) for (const side of [-1, 1]) for (const x of [-5.5, 5.5]) {
      const bottom = (4.95 + floor * 3.15) / 44.25;
      box('roof', x / 22, bottom, side * 8.65 / 22, 4.2 / 22, 0.14 / 44.25, 1.2 / 22);
      box('roof', x / 22, bottom + 1.08 / 44.25, side * 9.2 / 22, 4 / 22, 0.06 / 44.25, 0.07 / 22);
    }
    if (type === 'hotelPark' || type === 'hotelParkCoastal') for (let floor = 1; floor < 12; floor += 3) for (const side of [-1, 1]) {
      const bottom = (4.7 + floor * 3.15) / 44.25;
      box('foliage', 0, bottom, side * 8.42 / 22, 17.8 / 22, 0.48 / 44.25, 0.75 / 22);
    }
    return parts;
  }

  if (type === 'office') {
    box('neutral', 0, 0, 0, 0.96, 4.75 / 45.68, 0.9);
    box('glass', 0, 4.75 / 45.68, 0, 15.8 / 20, 34.1 / 45.68, 13.2 / 18);
    box('glass', 0, 39.02 / 45.68, 0, 11.8 / 20, 5.3 / 45.68, 10 / 18);
    box('roof', 0, 44.32 / 45.68, 0, 12 / 20, 1.36 / 45.68, 10.2 / 18);
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const side of [-1, 1]) {
      stripe(x / 20, 5.9 / 45.68, side * 6.68 / 18, 0.16 / 20, 32.2 / 45.68);
    }
    return parts;
  }

  if (type === 'lantern') {
    box('neutral', 0, 0, 0, 0.96, 4.75 / 51, 0.9);
    box('glass', 0, 4.75 / 51, 0, 12.4 / 20, 33.05 / 51, 12.4 / 20);
    box('glass', 0, 37.96 / 51, 0, 9.4 / 20, 5.2 / 51, 9.4 / 20);
    for (const x of [-5.7, 5.7]) for (const z of [-5.7, 5.7]) {
      box('roof', x / 20, 37.8 / 51, z / 20, 0.32 / 20, 8.7 / 51, 0.32 / 20);
    }
    add('crown', 'roof', 0, 47.8 / 51, 0, 11.8 / 20, 2.4 / 51, 11.8 / 20);
    cylinder('roof', 0, 49 / 51, 0, 0.44 / 20, 2 / 51, 0.44 / 20);
    return parts;
  }

  if (type === 'ribbon') {
    box('neutral', 0, 0, 0, 0.96, 4.75 / 46.68, 0.9);
    for (let tier = 0; tier < 4; tier += 1) {
      const bottom = (4.75 + tier * 8.55) / 46.68, width = tier % 2 ? 14.2 / 20 : 14 / 20;
      box('glass', 0, bottom, 0, width, 8.48 / 46.68, width);
      box('roof', 0, bottom + 8.48 / 46.68, 0, 14.4 / 20, 0.12 / 46.68, 14.4 / 20);
    }
    box('glass', 0, 39.12 / 46.68, 0, 10.8 / 20, 6.2 / 46.68, 10.8 / 20);
    box('roof', 0, 45.32 / 46.68, 0, 11 / 20, 1.36 / 46.68, 11 / 20);
    return parts;
  }

  if (type === 'mall') {
    box('neutral', 0, 0, 0, 26.4 / 28, 4.7 / 11.75, 19.1 / 22);
    box('neutral', 0, 4.7 / 11.75, 0, 25.4 / 28, 5.4 / 11.75, 18.6 / 22);
    box('roof', 0, 10.1 / 11.75, 0, 25.8 / 28, 0.3 / 11.75, 19 / 22);
    box('glass', 0, 10.4 / 11.75, 0, 10 / 28, 0.35 / 11.75, 6 / 22);
    box('roof', 0, 10.75 / 11.75, 0, 3 / 28, 1 / 11.75, 3 / 22);
    return parts;
  }

  if (type === 'gallery') {
    box('glass', 0, 0, 0, 20.6 / 22, 5.71 / 13.33, 19 / 22);
    box('roof', 0, 5.71 / 13.33, 0, 21.5 / 22, 0.3 / 13.33, 19.9 / 22);
    box('glass', 0, 6.04 / 13.33, 0, 16.2 / 22, 5 / 13.33, 14.4 / 22);
    box('glass', 0, 11.23 / 13.33, 0, 11.2 / 22, 1.9 / 13.33, 9.5 / 22);
    box('roof', 0, 13.13 / 13.33, 0, 11.8 / 22, 0.2 / 13.33, 10.1 / 22);
    return parts;
  }

  return null;
}
