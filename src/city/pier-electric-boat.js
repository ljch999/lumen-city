import * as THREE from 'three';

// Coordinates are relative to the existing pier's (495, 202.5) origin.
const PIER_BOAT = { x: 37, z: -21.7, top: 3.85 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const PROFILE = [[-6.2, 0.78], [-5.5, 1.35], [-4.4, 1.72], [-2.5, 1.96], [0, 2.05], [2.8, 1.88], [4.6, 1.44], [5.7, 0.85], [6.5, 0.06]];
const MATERIALS = {
  hull: new THREE.MeshStandardMaterial({ color: 0xe2e9e2, roughness: 0.48, metalness: 0.15, side: THREE.DoubleSide }),
  accent: new THREE.MeshStandardMaterial({ color: 0x388e89, roughness: 0.54, metalness: 0.28, side: THREE.DoubleSide }),
  deck: new THREE.MeshStandardMaterial({ color: 0xc1ccc1, roughness: 0.92, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x203c42, roughness: 0.65, metalness: 0.22 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa8beb9, roughness: 0.4, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8fd5d0, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
  solar: new THREE.MeshStandardMaterial({ color: 0x275264, roughness: 0.35, metalness: 0.45 }),
  cushion: new THREE.MeshStandardMaterial({ color: 0x678f8b, roughness: 0.9 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe67a55, roughness: 0.72 }),
  red: new THREE.MeshStandardMaterial({ color: 0xea6a5f, emissive: 0xb82116, emissiveIntensity: 0.65 }),
  green: new THREE.MeshStandardMaterial({ color: 0xa4ed98, emissive: 0x29932d, emissiveIntensity: 0.65 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xe7f8f0, emissive: 0xb9ffe2, emissiveIntensity: 0.65 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xc8b88e, roughness: 1 }),
};

function hullSurface(bottomY, topY, bottomScale, topScale) {
  const points = [], indices = [];
  for (const [y, scale] of [[bottomY, bottomScale], [topY, topScale]]) {
    for (const [x, halfWidth] of PROFILE) points.push(x, y, -halfWidth * scale, x, y, halfWidth * scale);
  }
  const offset = PROFILE.length * 2;
  for (let i = 0; i < PROFILE.length - 1; i += 1) {
    const a = i * 2, b = (i + 1) * 2;
    indices.push(a, b, offset + a, b, offset + b, offset + a);
    indices.push(a + 1, offset + a + 1, b + 1, b + 1, offset + a + 1, offset + b + 1);
  }
  for (const i of [0, PROFILE.length - 1]) {
    const a = i * 2;
    indices.push(a, offset + a, a + 1, a + 1, offset + a, offset + a + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function deckSurface() {
  const points = [0, 1.06, 0], indices = [];
  for (const [x, halfWidth] of PROFILE) points.push(x, 1.06, -halfWidth);
  for (const [x, halfWidth] of [...PROFILE].reverse()) points.push(x, 1.06, halfWidth);
  const count = PROFILE.length * 2;
  for (let i = 0; i < count; i += 1) indices.push(0, 1 + i, 1 + (i + 1) % count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function quad(points, material, name) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; return mesh;
}

function label(text, z, facing) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('电动巡检船无法创建船名：Canvas 2D 不可用');
  context.fillStyle = '#21464b'; context.fillRect(0, 0, 512, 128);
  context.fillStyle = '#d9f6e8'; context.font = 'bold 76px sans-serif'; context.fillText(text, 22, 92);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.4), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  face.name = 'Electric boat nameplate'; face.position.set(-1.35, 1.33, z); face.rotation.y = facing; return face;
}

function detailedBoat() {
  const group = new THREE.Group(); group.name = 'Electric boat near model';
  const batches = new Map(), transform = new THREE.Object3D();
  function part(geometry, material, position, scale, quaternion = null) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    transform.position.set(...position); transform.scale.set(...scale);
    transform.quaternion.copy(quaternion ?? new THREE.Quaternion()); transform.updateMatrix();
    byMaterial.get(material).push(transform.matrix.clone());
  }
  function box(material, x, y, z, width, height, depth) { part(BOX, material, [x, y, z], [width, height, depth]); }
  function pipe(material, a, b, diameter) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    part(CYLINDER, material, start.add(end).multiplyScalar(0.5).toArray(), [diameter, direction.length(), diameter], rotation);
  }
  const hull = new THREE.Mesh(hullSurface(-0.52, 1.05, 0.62, 1), MATERIALS.hull); hull.name = 'Electric boat hull'; group.add(hull);
  const waterline = new THREE.Mesh(hullSurface(0.19, 0.30, 0.80, 0.83), MATERIALS.accent); waterline.name = 'Electric boat waterline stripe'; group.add(waterline);
  const deck = new THREE.Mesh(deckSurface(), MATERIALS.deck); deck.name = 'Electric boat deck'; group.add(deck);
  box(MATERIALS.dark, -5.8, 0.18, 0, 0.55, 0.72, 1.25);
  box(MATERIALS.dark, -6.33, -0.12, 0, 0.38, 0.55, 0.48);
  for (const z of [-1.2, 1.2]) {
    box(MATERIALS.hull, -1.25, 1.34, z, 3.55, 0.56, 0.1);
    box(MATERIALS.metal, -1.25, 1.64, z, 3.55, 0.07, 0.1);
  }
  box(MATERIALS.hull, -3.02, 1.35, 0, 0.12, 0.58, 2.4);
  box(MATERIALS.dark, -1.15, 2.9, 0, 4.1, 0.16, 3.0);
  box(MATERIALS.solar, -1.15, 3.02, 0, 3.9, 0.08, 2.82);
  for (const x of [-2.45, -1.8, -1.15, -0.5, 0.15]) box(MATERIALS.metal, x, 3.066, 0, 0.025, 0.012, 2.7);
  for (const z of [-0.7, 0, 0.7]) box(MATERIALS.metal, -1.15, 3.068, z, 3.8, 0.012, 0.025);
  for (const z of [-1.22, 1.22]) {
    const side = quad([[-3.0, 1.67, z], [1.0, 1.67, z], [0.45, 2.83, z], [-3.0, 2.83, z]], MATERIALS.glass, 'Electric boat side window'); group.add(side);
    pipe(MATERIALS.metal, [-3.0, 1.65, z], [-3.0, 2.85, z], 0.065);
    pipe(MATERIALS.metal, [-1.15, 1.65, z], [-1.15, 2.85, z], 0.055);
    pipe(MATERIALS.metal, [1.0, 1.65, z], [0.45, 2.85, z], 0.065);
    pipe(MATERIALS.metal, [-3.0, 2.85, z], [0.45, 2.85, z], 0.065);
  }
  group.add(quad([[1.0, 1.67, -1.22], [1.0, 1.67, 1.22], [0.45, 2.83, 1.22], [0.45, 2.83, -1.22]], MATERIALS.glass, 'Electric boat windshield'));
  group.add(quad([[-3.0, 1.67, 1.22], [-3.0, 1.67, -1.22], [-3.0, 2.83, -1.22], [-3.0, 2.83, 1.22]], MATERIALS.glass, 'Electric boat rear window'));
  pipe(MATERIALS.metal, [1.0, 1.65, 0], [0.45, 2.85, 0], 0.05);
  box(MATERIALS.dark, 0.28, 1.76, -0.45, 0.7, 0.2, 0.9);
  box(MATERIALS.accent, 0.28, 1.87, -0.45, 0.55, 0.025, 0.65);
  box(MATERIALS.cushion, -1.25, 1.47, -0.4, 0.7, 0.18, 0.8);
  box(MATERIALS.cushion, -1.65, 1.85, -0.4, 0.12, 0.7, 0.8);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 8, 24), MATERIALS.dark);
  wheel.name = 'Electric boat steering wheel'; wheel.rotation.y = Math.PI / 2; wheel.position.set(0.65, 2.0, -0.45); group.add(wheel);
  for (const z of [-0.85, 0.85]) {
    box(MATERIALS.cushion, -4.25, 1.39, z, 1.3, 0.15, 0.7);
    box(MATERIALS.dark, -4.85, 1.68, z, 0.12, 0.65, 0.7);
  }
  for (const x of [-5.2, -3.6, -1.6, 0.6, 2.8, 4.4]) for (const side of [-1, 1]) {
    const width = x < -4.5 ? 1.4 : x > 4 ? 1.35 : x > 2 ? 1.7 : 1.85;
    pipe(MATERIALS.metal, [x, 1.05, side * width], [x, 1.68, side * width], 0.055);
  }
  for (const side of [-1, 1]) {
    pipe(MATERIALS.metal, [-5.2, 1.68, side * 1.4], [-3.6, 1.68, side * 1.85], 0.06);
    pipe(MATERIALS.metal, [-3.6, 1.68, side * 1.85], [2.8, 1.68, side * 1.7], 0.06);
    pipe(MATERIALS.metal, [2.8, 1.68, side * 1.7], [4.4, 1.68, side * 1.35], 0.06);
  }
  for (const x of [-4.35, -0.4, 2.5]) {
    const z = x < -3 ? 1.73 : x > 2 ? 1.82 : 2.02;
    pipe(MATERIALS.dark, [x, 0.38, z + 0.09], [x, 1.03, z + 0.09], 0.24);
  }
  for (const [x, z] of [[-3.7, 1.8], [3.5, 1.67]]) box(MATERIALS.metal, x, 1.11, z, 0.3, 0.1, 0.16);
  box(MATERIALS.red, 4.4, 1.47, -1.36, 0.18, 0.18, 0.18);
  box(MATERIALS.green, 4.4, 1.47, 1.36, 0.18, 0.18, 0.18);
  pipe(MATERIALS.metal, [-1.15, 3.05, 0], [-1.15, 3.72, 0], 0.06);
  box(MATERIALS.lamp, -1.15, 3.76, 0, 0.18, 0.14, 0.18);
  for (const [geometry, byMaterial] of batches) for (const [material, matrices] of byMaterial) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  group.add(label('ECO / 01', 1.255, 0), label('ECO / 01', -1.255, Math.PI));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 8, 24), MATERIALS.orange);
  ring.name = 'Electric boat lifebuoy'; ring.position.set(-4.45, 1.4, 1.78); group.add(ring);
  return group;
}

function distantBoat() {
  const group = new THREE.Group(); group.name = 'Electric boat distant model';
  group.add(new THREE.Mesh(hullSurface(-0.52, 1.05, 0.62, 1), MATERIALS.hull));
  const cabin = new THREE.Mesh(BOX, MATERIALS.dark); cabin.position.set(-1.15, 2.0, 0); cabin.scale.set(4.1, 1.8, 2.4); group.add(cabin);
  const roof = new THREE.Mesh(BOX, MATERIALS.solar); roof.position.set(-1.15, 3.02, 0); roof.scale.set(4.1, 0.16, 3); group.add(roof);
  const mast = new THREE.Mesh(CYLINDER, MATERIALS.metal); mast.position.set(-1.15, 3.4, 0); mast.scale.set(0.06, 0.68, 0.06); group.add(mast);
  for (const [material, x, y, z] of [[MATERIALS.red, 4.4, 1.47, -1.36], [MATERIALS.green, 4.4, 1.47, 1.36], [MATERIALS.lamp, -1.15, 3.76, 0]]) {
    const light = new THREE.Mesh(BOX, material); light.position.set(x, y, z); light.scale.setScalar(0.18); group.add(light);
  }
  return group;
}

export function createPierElectricBoat() {
  const group = new THREE.Group(); group.name = 'Pier electric patrol boat';
  const lod = new THREE.LOD(); lod.name = 'Electric boat detail levels';
  lod.position.set(PIER_BOAT.x, 0, PIER_BOAT.z);
  lod.addLevel(detailedBoat(), 0); lod.addLevel(distantBoat(), 180); group.add(lod);
  for (const [dx, sideZ] of [[-3.7, 1.8], [3.5, 1.67]]) {
    const x = PIER_BOAT.x + dx;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 1.12, PIER_BOAT.z + sideZ),
      new THREE.Vector3(x, 0.35, -18.9),
      new THREE.Vector3(x, 0.24, -17.72),
    ]);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 6, false), MATERIALS.rope);
    rope.name = 'Electric boat mooring line'; group.add(rope);
    const cleat = new THREE.Mesh(BOX, MATERIALS.metal); cleat.name = 'Electric boat mooring cleat';
    cleat.position.set(x, 0.21, -17.72); cleat.scale.set(0.36, 0.12, 0.18); group.add(cleat);
  }
  const colliders = [
    { minX: PIER_BOAT.x - 6.55, maxX: PIER_BOAT.x + 6.5, minZ: PIER_BOAT.z - 2.16, maxZ: PIER_BOAT.z + 2.25, cameraMaxY: 1.8, flightMaxY: 1.8 },
    { minX: PIER_BOAT.x - 3.25, maxX: PIER_BOAT.x + 1.1, minZ: PIER_BOAT.z - 1.5, maxZ: PIER_BOAT.z + 1.5, cameraMaxY: PIER_BOAT.top, flightMaxY: PIER_BOAT.top },
  ];
  return { group, colliders };
}
