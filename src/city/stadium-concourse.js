import * as THREE from 'three';

const DECK_HEIGHT = 8.6;
const DECK = { minX: -64, maxX: 64, minZ: 84, maxZ: 87.5 };
const RAMPS = [{ minX: -6.8, maxX: -3.2 }, { minX: 40.2, maxX: 43.8 }];
const RAMP_START = 61.5, RAMP_END = 84, RAMP_LENGTH = RAMP_END - RAMP_START;
const rampHeight = (z) => DECK_HEIGHT * (z - RAMP_START) / RAMP_LENGTH;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0x748b87, roughness: 0.82 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xc3d5cd, roughness: 0.8 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x27444b, roughness: 0.45, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa8c0bb, roughness: 0.38, metalness: 0.65 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9b8064, roughness: 0.83 }),
  light: new THREE.MeshStandardMaterial({ color: 0xb6f1dc, emissive: 0x57bda3, emissiveIntensity: 0.65 }),
};

export function stadiumConcourseArea(x, z) {
  return x >= DECK.minX - 1 && x <= DECK.maxX + 1 && z >= RAMP_START - 1 && z <= DECK.maxZ + 1;
}

export function stadiumConcourseSurface(x, z, referenceFeet) {
  const surfaces = [0];
  if (z >= RAMP_START && z <= RAMP_END && RAMPS.some((ramp) => x >= ramp.minX && x <= ramp.maxX)) surfaces.push(rampHeight(z));
  if (x >= DECK.minX && x <= DECK.maxX && z >= DECK.minZ && z <= DECK.maxZ) surfaces.push(DECK_HEIGHT);
  const reachable = surfaces.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

function signMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('体育场观赛步道无法创建导览牌：Canvas 2D 不可用');
  context.fillStyle = '#163a42'; context.fillRect(0, 0, 768, 192);
  context.fillStyle = '#83dcca'; context.fillRect(24, 22, 10, 148);
  context.fillStyle = '#e2f5e9'; context.font = 'bold 62px sans-serif'; context.fillText('VIEW DECK', 56, 89);
  context.fillStyle = '#9fd8ca'; context.font = '25px sans-serif'; context.fillText('STADIUM  /  WALKWAY', 58, 145);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.24, roughness: 0.7 });
}

export function createStadiumConcourse(centerX, centerZ) {
  const group = new THREE.Group(), layerObstacles = [], slabs = [];
  group.name = 'stadium public viewing concourse';
  group.position.set(centerX, 0, centerZ);
  const object = new THREE.Object3D(), batches = new Map();
  function part(material, x, y, z, width, height, depth, rx = 0) {
    if (!batches.has(material)) batches.set(material, []);
    object.position.set(x, y, z); object.rotation.set(rx, 0, 0); object.scale.set(width, height, depth); object.updateMatrix();
    batches.get(material).push(object.matrix.clone());
  }
  function volume(x, z, width, depth, minY, maxY) {
    return { minX: centerX + x - width / 2, maxX: centerX + x + width / 2,
      minZ: centerZ + z - depth / 2, maxZ: centerZ + z + depth / 2, minY, maxY };
  }
  function layer(x, z, width, depth, minY, maxY) {
    layerObstacles.push({ ...volume(x, z, width, depth, minY, maxY), cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'landmark' });
  }

  part(materials.floor, 0, DECK_HEIGHT - 0.16, (DECK.minZ + DECK.maxZ) / 2, DECK.maxX - DECK.minX, 0.32, DECK.maxZ - DECK.minZ);
  for (let x = -62; x <= 62; x += 4) part(materials.stripe, x, DECK_HEIGHT + 0.006, 85.75, 0.035, 0.012, 3.35);
  slabs.push(volume(0, 85.75, 128, 3.5, DECK_HEIGHT - 0.32, DECK_HEIGHT));

  for (const { minX: x0, maxX: x1 } of RAMPS) {
    const w = x1 - x0, z0 = RAMP_START, z1 = RAMP_END;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      x0, 0, z0, x1, 0, z0, x0, DECK_HEIGHT, z1, x1, DECK_HEIGHT, z1,
      x0, -0.2, z0, x1, -0.2, z0, x0, DECK_HEIGHT - 0.2, z1, x1, DECK_HEIGHT - 0.2, z1,
    ], 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]);
    geometry.computeVertexNormals();
    const ramp = new THREE.Mesh(geometry, materials.floor);
    ramp.name = 'stadium viewing ramp'; ramp.castShadow = true; ramp.receiveShadow = true; group.add(ramp);
    const angle = -Math.atan(DECK_HEIGHT / RAMP_LENGTH);
    const slopeLength = Math.hypot(RAMP_LENGTH, DECK_HEIGHT);
    for (const x of [x0, x1]) {
      part(materials.metal, x, DECK_HEIGHT / 2 + 1.08, (z0 + z1) / 2, 0.09, 0.09, slopeLength, angle);
      part(materials.frame, x, DECK_HEIGHT / 2 + 0.52, (z0 + z1) / 2, 0.06, 0.06, slopeLength, angle);
      for (let i = 0; i <= 15; i += 1) {
        const z = z0 + RAMP_LENGTH * i / 15;
        part(materials.frame, x, rampHeight(z) + 0.55, z, 0.10, 1.1, 0.10);
      }
      for (let i = 0; i < 15; i += 1) {
        const a = z0 + RAMP_LENGTH * i / 15, b = z0 + RAMP_LENGTH * (i + 1) / 15;
        layer(x, (a + b) / 2, 0.12, b - a, rampHeight(a), rampHeight(b) + 1.2);
        if (x === x0) slabs.push(volume((x0 + x1) / 2, (a + b) / 2, w, b - a, rampHeight(a) - 0.2, rampHeight(b)));
      }
    }
    for (let z = z0 + 1; z < z1 - 0.4; z += 1) part(materials.stripe, (x0 + x1) / 2, rampHeight(z) + 0.018, z, w - 0.18, 0.015, 0.03);
    const beamZ = 67, beamY = rampHeight(beamZ);
    part(materials.frame, (x0 + x1) / 2, beamY - 0.29, beamZ, w, 0.18, 0.14);
    // The low beam prevents walking into the sloped underside from below.
    layer((x0 + x1) / 2, beamZ, w, 0.14, beamY - 0.38, beamY - 0.2);
  }

  const guard = (x, z, width, depth) => {
    part(materials.metal, x, DECK_HEIGHT + 1.08, z, width, 0.09, depth);
    part(materials.frame, x, DECK_HEIGHT + 0.5, z, width, 0.06, depth);
    const count = Math.ceil(Math.max(width, depth) / 3);
    for (let i = 0; i <= count; i += 1) {
      const t = i / count - 0.5;
      part(materials.frame, x + (width > depth ? width * t : 0), DECK_HEIGHT + 0.55,
        z + (depth > width ? depth * t : 0), 0.09, 1.1, 0.09);
    }
    layer(x, z, width, depth, DECK_HEIGHT, DECK_HEIGHT + 1.2);
  };
  guard(0, DECK.maxZ, 128, 0.1);
  let cursor = DECK.minX;
  for (const ramp of RAMPS) {
    guard((cursor + ramp.minX) / 2, DECK.minZ, ramp.minX - cursor, 0.1);
    cursor = ramp.maxX;
  }
  guard((cursor + DECK.maxX) / 2, DECK.minZ, DECK.maxX - cursor, 0.1);
  guard(DECK.minX, 85.75, 0.1, 3.5);
  guard(DECK.maxX, 85.75, 0.1, 3.5);

  for (const x of [-60, -40, -20, 0, 20, 40, 60]) {
    part(materials.frame, x, DECK_HEIGHT / 2 - 0.12, 85.75, 0.45, DECK_HEIGHT - 0.24, 0.45);
    layer(x, 85.75, 0.45, 0.45, 0, DECK_HEIGHT - 0.32);
  }
  for (const x of [-48, -24, 24, 48]) {
    part(materials.wood, x, DECK_HEIGHT + 0.44, 84.75, 2.2, 0.12, 0.58);
    part(materials.wood, x, DECK_HEIGHT + 0.84, 84.49, 2.2, 0.7, 0.10);
    for (const dx of [-0.9, 0.9]) part(materials.frame, x + dx, DECK_HEIGHT + 0.22, 84.75, 0.1, 0.44, 0.52);
    layer(x, 84.75, 2.3, 0.72, DECK_HEIGHT, DECK_HEIGHT + 1.25);
  }
  for (const x of [-60, -40, -20, 0, 20, 40, 60]) part(materials.light, x, DECK_HEIGHT + 0.07, 87.32, 0.7, 0.04, 0.035);
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  }
  const signSurface = signMaterial();
  for (const x of [-9.2, 37.8]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), signSurface);
    sign.name = 'stadium viewing concourse sign'; sign.position.set(x, 2.1, 62.5); group.add(sign);
  }
  const deckZ = centerZ + (DECK.minZ + DECK.maxZ) / 2;
  const routes = RAMPS.map(({ minX, maxX }) => {
    const x = centerX + (minX + maxX) / 2;
    return [{ x, z: centerZ + RAMP_START }, { x, z: centerZ + RAMP_END }, { x, z: deckZ }];
  });
  routes.push([{ x: centerX + DECK.minX, z: deckZ }, { x: centerX + DECK.maxX, z: deckZ }]);
  const point = (x, z, height = 0) => ({ x: centerX + x, z: centerZ + z, height });
  const deckCenter = (DECK.minZ + DECK.maxZ) / 2;
  const west = (RAMPS[0].minX + RAMPS[0].maxX) / 2, east = (RAMPS[1].minX + RAMPS[1].maxX) / 2;
  const navigationRoutes = [
    [point(-2, 95), point(-2, deckCenter), point(-2, 60), point(-2, 25), point(-2, 0)],
    [point(-2, 60), point(west, 60), point(west, RAMP_START)],
    [point(-2, 60), point(east, 60), point(east, RAMP_START)],
    ...[west, east].map((x) => [point(x, RAMP_START), point(x, RAMP_END, DECK_HEIGHT), point(x, deckCenter, DECK_HEIGHT)]),
    [DECK.minX + 1, west, -2, east, DECK.maxX - 1].map((x) => point(x, deckCenter, DECK_HEIGHT)),
  ];
  return { group, layerObstacles, slabs, routes, navigationRoutes };
}
