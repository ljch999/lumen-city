import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const HANDLE = new THREE.TorusGeometry(0.12, 0.018, 6, 12);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa4b0ac, roughness: 0.92 }),
  pavingLight: new THREE.MeshStandardMaterial({ color: 0xc8ceca, roughness: 0.88 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x879591, roughness: 0.95 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xd0d4cf, roughness: 0.8 }),
  charcoal: new THREE.MeshStandardMaterial({ color: 0x263a43, roughness: 0.64, metalness: 0.25 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9daead, roughness: 0.38, metalness: 0.56 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x648b95, roughness: 0.3, metalness: 0.18, transparent: true, opacity: 0.67, depthWrite: false }),
  roofGlass: new THREE.MeshStandardMaterial({ color: 0xa4c6c4, roughness: 0.32, metalness: 0.2 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x25647d, roughness: 0.5, metalness: 0.28 }),
  train: new THREE.MeshStandardMaterial({ color: 0xe3e8e5, roughness: 0.42, metalness: 0.26 }),
  window: new THREE.MeshStandardMaterial({ color: 0x284955, roughness: 0.26, metalness: 0.27 }),
  trainGlass: new THREE.MeshStandardMaterial({ color: 0x9ac3ca, roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  seat: new THREE.MeshStandardMaterial({ color: 0x4c7883, roughness: 0.88 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xa3b5b3, roughness: 0.95 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x283237, roughness: 0.95 }),
  gravel: new THREE.MeshStandardMaterial({ color: 0x596361, roughness: 1 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe5bb52, roughness: 0.86 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x597c62, roughness: 1 }),
  leavesLight: new THREE.MeshStandardMaterial({ color: 0x75977a, roughness: 1 }),
  light: new THREE.MeshStandardMaterial({ color: 0xf6eed5, emissive: 0xb4a278, emissiveIntensity: 0.55 }),
  screen: new THREE.MeshStandardMaterial({ color: 0xb3e4e3, emissive: 0x54999e, emissiveIntensity: 0.45 }),
};

const GLYPHS = {
  A: [14,17,17,31,17,17,17], C: [14,17,16,16,16,17,14], E: [31,16,16,30,16,16,31],
  I: [31,4,4,4,4,4,31], L: [16,16,16,16,16,16,31], M: [17,27,21,21,17,17,17], N: [17,25,21,19,17,17,17],
  O: [14,17,17,17,17,17,14], P: [30,17,17,30,16,16,16], R: [30,17,17,30,20,18,17],
  S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14], V: [17,17,17,17,17,10,4],
  Y: [17,17,10,4,4,4,4], 0: [14,17,19,21,25,17,14], 1: [4,12,4,4,4,4,14],
};

function assembly() {
  const group = new THREE.Group(), colliders = [], batches = new Map();
  const dummy = new THREE.Object3D();
  function add(geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    let byMaterial = batches.get(geometry);
    if (!byMaterial) { byMaterial = new Map(); batches.set(geometry, byMaterial); }
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    byMaterial.get(material).push(dummy.matrix.clone());
  }
  function box(material, x, y, z, sx, sy, sz, rz = 0) { add(BOX, material, x, y, z, sx, sy, sz, 0, 0, rz); }
  function cylinder(material, x, y, z, diameter, height, rx = 0) { add(CYLINDER, material, x, y, z, diameter, height, diameter, rx); }
  function sphere(material, x, y, z, sx, sy, sz) { add(SPHERE, material, x, y, z, sx, sy, sz); }
  function handle(x, y, z) { add(HANDLE, M.metal, x, y, z, 1, 1, 1, 0, Math.PI / 2); }
  function solid(x, z, width, depth) { colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 }); }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, matrices] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return { group, colliders };
  }
  return { group, colliders, box, cylinder, sphere, handle, solid, finish };
}

function label(a, text, x, y, z, size, material = M.screen) {
  const left = x - text.length * 3 * size;
  for (let i = 0; i < text.length; i += 1) {
    const rows = GLYPHS[text[i]];
    if (!rows) continue;
    for (let row = 0; row < 7; row += 1) for (let column = 0; column < 5; column += 1) {
      if (rows[row] & (1 << (4 - column))) a.box(material, left + (i * 6 + column) * size, y + (3 - row) * size, z, size * 0.82, size * 0.82, 0.035);
    }
  }
}

function plaza(a) {
  a.box(M.paving, -1.5, 0.04, -1.5, 167, 0.08, 77);
  a.box(M.pavingLight, 0, 0.09, 27.5, 20, 0.025, 19);
  for (let x = -80; x <= 80; x += 5) a.box(M.joint, x, 0.085, 28, 0.035, 0.012, 18);
  for (const z of [20, 25, 30, 35, 37]) a.box(M.joint, -1.5, 0.086, z, 166, 0.012, 0.035);
  for (const side of [-1, 1]) {
    for (const x of [42, 55]) {
      a.box(M.concrete, side * x, 0.36, 28, 5, 0.62, 2.2);
      a.solid(side * x, 28, 5, 2.2);
      for (const dx of [-1.3, 0, 1.3]) a.sphere(dx === 0 ? M.leavesLight : M.leaves, side * x + dx, 1.0, 28, 2.0, 1.45, 1.7);
    }
    for (const x of [17, 31]) {
      a.box(M.charcoal, side * x, 0.46, 31, 4.2, 0.18, 0.85);
      a.box(M.concrete, side * x, 0.31, 31, 3.8, 0.5, 0.18);
      a.box(M.metal, side * x, 0.92, 31.36, 4.2, 0.66, 0.1);
      a.solid(side * x, 31, 4.2, 0.9);
    }
    for (const x of [66, 77]) {
      a.cylinder(M.charcoal, side * x, 2.65, 33, 0.24, 5.2);
      a.box(M.metal, side * x, 5.35, 33, 2.2, 0.18, 0.25);
      a.box(M.light, side * x, 5.24, 33, 1.6, 0.04, 0.18);
      a.solid(side * x, 33, 0.4, 0.4);
    }
  }
}

function hall(a) {
  a.box(M.pavingLight, 0, 0.12, 4, 60, 0.08, 19.6);
  for (const side of [-1, 1]) {
    for (const z of [-5.8, 13.8]) {
      for (const x of [9, 15, 21, 27]) {
        a.box(M.glass, side * x, 5.0, z, 5.8, 8.5, 0.14);
        a.box(M.concrete, side * x, 0.48, z, 5.8, 0.72, 0.35);
      }
      for (const x of [6, 12, 18, 24, 30]) a.box(M.metal, side * x, 5.15, z, 0.2, 9.8, 0.24);
      a.box(M.metal, side * 18, 4.9, z, 24, 0.16, 0.25);
      a.solid(side * 18, z, 24, 0.4);
    }
    a.box(M.glass, side * 30, 5, 4, 0.14, 8.5, 19.4);
    a.box(M.concrete, side * 30, 0.48, 4, 0.35, 0.72, 19.4);
    for (const z of [-5.6, -1.7, 2.2, 6.1, 10, 13.8]) a.box(M.metal, side * 30, 5.15, z, 0.24, 9.8, 0.2);
    a.box(M.metal, side * 30, 4.9, 4, 0.24, 0.16, 19.4);
    a.solid(side * 30, 4, 0.4, 19.6);
    a.box(M.concrete, side * 19, 0.65, 2.5, 10, 1.25, 1.6);
    a.box(M.charcoal, side * 19, 1.31, 2.5, 10.3, 0.12, 1.9);
    a.solid(side * 19, 2.5, 10.3, 1.9);
    a.box(M.charcoal, side * 21, 4.2, -0.4, 7, 2.1, 0.15);
    a.box(M.screen, side * 21, 4.3, -0.29, 6.4, 1.5, 0.04);
  }
  a.box(M.charcoal, 0, 10.25, 13.88, 32, 2.5, 0.3);
  label(a, 'LUMEN CENTRAL', 0, 10.25, 14.06, 0.22, M.light);
  a.box(M.concrete, 0, 11.65, 4, 63, 0.65, 21.8);
  a.box(M.metal, 0, 12.12, 4, 58, 0.28, 18.5);
  for (const x of [-24, -12, 0, 12, 24]) a.box(M.charcoal, x, 12.3, 4, 0.25, 0.18, 18.4);
  a.box(M.roofGlass, 0, 7.95, 17.45, 64, 0.3, 7.2);
  a.box(M.metal, 0, 8.16, 20.95, 64, 0.18, 0.2);
  for (const x of [-28, -14, 14, 28]) {
    a.box(M.metal, x, 4.05, 20.6, 0.38, 7.8, 0.38);
    a.solid(x, 20.6, 0.4, 0.4);
  }
  a.cylinder(M.charcoal, 0, 13.8, 14.3, 3.6, 0.32, Math.PI / 2);
  a.cylinder(M.concrete, 0, 13.8, 14.5, 3.2, 0.1, Math.PI / 2);
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6;
    a.box(M.charcoal, Math.sin(angle) * 1.32, 13.8 + Math.cos(angle) * 1.32, 14.57, 0.12, 0.26, 0.04, -angle);
  }
  a.box(M.charcoal, -0.23, 14.15, 14.59, 0.12, 0.9, 0.05, -0.58);
  a.box(M.charcoal, 0.34, 13.91, 14.60, 0.1, 0.8, 0.05, 1.25);
  a.cylinder(M.blue, 0, 13.8, 14.64, 0.18, 0.08, Math.PI / 2);
}

function platformRamp(a) {
  const nearZ = -28.55, farZ = -32.36, nearY = 0.16, farY = 1.5;
  let geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -80, nearY, nearZ, 80, nearY, nearZ, 80, farY, farZ, -80, farY, farZ,
    -80, 0.08, nearZ, 80, 0.08, nearZ, 80, 0.08, farZ, -80, 0.08, farZ,
  ], 3));
  geometry.setIndex([
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7,
    0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2,
  ]);
  geometry = geometry.toNonIndexed();
  geometry.computeVertexNormals();
  const ramp = new THREE.Mesh(geometry, M.concrete);
  ramp.name = 'station platform boarding ramp';
  ramp.receiveShadow = true;
  a.group.add(ramp);
  const angle = Math.atan2(farY - nearY, nearZ - farZ);
  const lineZ = -31.65;
  const lineY = nearY + (nearZ - lineZ) * (farY - nearY) / (nearZ - farZ);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(159, 0.28), M.yellow);
  line.rotation.x = -Math.PI / 2 + angle;
  line.position.set(0, lineY + Math.cos(angle) * 0.012, lineZ + Math.sin(angle) * 0.012);
  line.name = 'station platform safety line';
  a.group.add(line);
}

function platform(a) {
  a.box(M.concrete, 0, 0.12, -17.3, 160, 0.08, 22.5);
  platformRamp(a);
  a.box(M.roofGlass, 0, 7.45, -20.4, 154, 0.3, 12.8);
  for (const z of [-26.65, -14.15]) a.box(M.metal, 0, 7.65, z, 154, 0.18, 0.22);
  for (const x of [-72, -54, -36, -18, 18, 36, 54, 72]) {
    a.box(M.metal, x, 7.25, -20.4, 0.22, 0.32, 12.8);
    for (const z of [-25, -15.7]) {
      a.box(M.charcoal, x, 3.8, z, 0.28, 7.2, 0.28);
      a.box(M.concrete, x, 0.3, z, 0.65, 0.35, 0.65);
      a.solid(x, z, 0.65, 0.65);
    }
  }
  for (const x of [-56, -32, 32, 56]) {
    a.box(M.charcoal, x, 0.68, -19.1, 5, 0.16, 0.9);
    for (const dx of [-1.8, 1.8]) a.box(M.metal, x + dx, 0.41, -19.1, 0.18, 0.55, 0.8);
    a.box(M.metal, x, 1.1, -19.5, 5, 0.7, 0.12);
    a.solid(x, -19.1, 5, 1.0);
  }
  for (const x of [-24, 24]) {
    a.box(M.charcoal, x, 5.65, -16.4, 10, 1.8, 0.2);
    label(a, 'CITY 01', x, 5.65, -16.28, 0.18, M.screen);
    for (const dx of [-4.5, 4.5]) a.box(M.metal, x + dx, 6.65, -16.4, 0.08, 0.9, 0.08);
  }
  for (const x of [-60, -40, -20, 20, 40, 60]) a.box(M.light, x, 7.24, -20.4, 8, 0.05, 0.2);
}

function cab(a, side) {
  const shape = new THREE.Shape();
  shape.moveTo(side * 50.8, 0.85);
  shape.lineTo(side * 58.5, 0.85);
  shape.lineTo(side * 58.1, 1.65);
  shape.lineTo(side * 54.5, 3.65);
  shape.lineTo(side * 50.8, 4.0);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 3.05, bevelEnabled: false });
  const mesh = new THREE.Mesh(geometry, M.train);
  mesh.position.z = -35.525;
  a.group.add(mesh);
  const windshield = new THREE.Shape();
  windshield.moveTo(side * 52.0, 2.7);
  windshield.lineTo(side * 55.2, 2.7);
  windshield.lineTo(side * 53.8, 3.55);
  windshield.lineTo(side * 52.0, 3.72);
  windshield.closePath();
  const windowGeometry = new THREE.ShapeGeometry(windshield);
  for (const z of [-35.54, -32.46]) {
    const window = new THREE.Mesh(windowGeometry, M.window);
    window.material.side = THREE.DoubleSide;
    window.position.z = z;
    a.group.add(window);
  }
  for (const z of [-34.95, -33.05]) a.box(M.light, side * 58.47, 1.42, z, 0.10, 0.23, 0.3);
}

function stationTrack(a) {
  a.box(M.gravel, 0, 0.085, -34, 170, 0.08, 6.4);
  for (let x = -84; x <= 84; x += 1.2) a.box(M.charcoal, x, 0.15, -34, 0.28, 0.13, 3.0);
  for (const z of [-34.7175, -33.2825]) a.box(M.metal, 0, 0.25, z, 170, 0.16, 0.10);
}

function train(a) {
  for (const x of [-38.7, -12.9, 12.9, 38.7]) {
    const interiorLight = new THREE.PointLight(0xe4f2ee, 5, 20, 1);
    interiorLight.position.set(x, 3.0, -34);
    a.group.add(interiorLight);
    a.box(M.rubber, x, 1.02, -34, 24.8, 0.85, 2.8);
    a.box(M.floor, x, 1.44, -34, 25.2, 0.12, 3.1);
    a.box(M.metal, x, 4.08, -34, 25.2, 0.16, 3.1);
    a.box(M.concrete, x, 4.0, -34, 25.2, 0.04, 2.9);
    for (const side of [-1, 1]) {
      const wallZ = -34 + side * 1.51, outerZ = -34 + side * 1.56;
      for (const [offset, width] of [[-9.725, 5.75], [0, 10.3], [9.725, 5.75]]) {
        a.box(M.train, x + offset, 2.0, wallZ, width, 1.0, 0.08);
        a.box(M.trainGlass, x + offset, 2.95, wallZ, width - 0.08, 0.9, 0.06);
        a.box(M.blue, x + offset, 1.70, outerZ, width, 0.25, 0.035);
      }
      a.box(M.train, x, 3.7, wallZ, 25.2, 0.6, 0.08);
      for (const dx of [-11.9, -9, -7.0, -5.0, -3.1, 0, 3.1, 5.0, 7.0, 9, 11.9]) {
        a.box(M.metal, x + dx, 2.95, outerZ, 0.07, 0.9, 0.05);
      }
      for (const dx of [-10.2, -8.2, -3.1, 0, 3.1, 8.2, 10.2]) {
        const seatZ = -34 + side * 1.08;
        a.box(M.seat, x + dx, 1.96, seatZ, 1.55, 0.14, 0.6);
        a.box(M.seat, x + dx, 2.31, -34 + side * 1.36, 1.55, 0.7, 0.1);
        for (const leg of [-0.55, 0.55]) a.box(M.metal, x + dx + leg, 1.72, seatZ, 0.07, 0.43, 0.44);
      }
      a.box(M.metal, x, 3.75, -34 + side * 0.65, 23.5, 0.06, 0.06);
      for (const dx of [-10, -8, -4, -2, 2, 4, 8, 10]) {
        a.box(M.metal, x + dx, 3.56, -34 + side * 0.65, 0.035, 0.33, 0.035);
        a.handle(x + dx, 3.27, -34 + side * 0.65);
      }
      for (const dx of [-9, -3, 3, 9]) a.box(M.light, x + dx, 3.95, -34 + side * 0.85, 4.5, 0.04, 0.14);
    }
    for (const dx of [-12.5, 12.5]) {
      for (const side of [-1, 1]) a.box(M.train, x + dx, 2.75, -34 + side * 1.34, 0.14, 2.5, 0.42);
      a.box(M.train, x + dx, 3.78, -34, 0.14, 0.44, 2.9);
    }
    for (const dx of [-8, -6.3, 6.3, 8]) for (const z of [-34.7175, -33.2825]) a.cylinder(M.rubber, x + dx, 0.83, z, 1.0, 0.28, Math.PI / 2);
  }
  for (const x of [-25.8, 0, 25.8]) {
    a.box(M.floor, x, 1.44, -34, 0.65, 0.12, 2.5);
    for (const side of [-1, 1]) a.box(M.charcoal, x, 2.75, -34 + side * 1.22, 0.65, 2.5, 0.15);
    a.box(M.charcoal, x, 3.94, -34, 0.65, 0.12, 2.5);
  }
  cab(a, -1);
  cab(a, 1);
  a.solid(0, -34, 117.4, 3.2);
}

function createDoors(group) {
  const descriptors = [];
  for (const car of [-38.7, -12.9, 12.9, 38.7]) for (const side of [-1, 1]) for (const door of [-6, 6]) for (const leaf of [-1, 1]) {
    descriptors.push({ x: car + door + leaf * 0.4, z: -34 + side * 1.59, side, leaf, terminal: car === 12.9 && door === -6 && side === 1 });
  }
  const pieces = [
    { material: M.train, y: 2.04, w: 0.8, h: 1.08, d: 0.06 },
    { material: M.trainGlass, y: 3.05, w: 0.7, h: 0.88, d: 0.05 },
    { material: M.metal, y: 3.05, w: 0.06, h: 0.98, d: 0.07, dx: -0.37 },
    { material: M.metal, y: 3.05, w: 0.06, h: 0.98, d: 0.07, dx: 0.37 },
    { material: M.metal, y: 3.56, w: 0.8, h: 0.07, d: 0.07 },
    { material: M.blue, y: 1.70, w: 0.8, h: 0.25, d: 0.025, outer: true },
  ];
  const batches = new Map();
  for (const piece of pieces) {
    if (!batches.has(piece.material)) batches.set(piece.material, []);
    for (const door of descriptors) batches.get(piece.material).push({ ...door, ...piece });
  }
  const dummy = new THREE.Object3D();
  const meshes = [...batches].map(([material, entries]) => {
    const mesh = new THREE.InstancedMesh(BOX, material, entries.length);
    mesh.name = 'train sliding doors';
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, entries };
  });
  let previous = -1, previousTerminalOnly = false, previousPlatformSideOnly = false;
  function setDoors(openness, terminalOnly = false, platformSideOnly = false) {
    if (openness === previous && terminalOnly === previousTerminalOnly && platformSideOnly === previousPlatformSideOnly) return;
    previous = openness;
    previousTerminalOnly = terminalOnly;
    previousPlatformSideOnly = platformSideOnly;
    for (const { mesh, entries } of meshes) {
      entries.forEach((part, index) => {
        const canOpen = terminalOnly ? part.terminal : !platformSideOnly || part.side === 1;
        const travel = canOpen ? openness : 0;
        dummy.position.set(part.x + part.leaf * 0.82 * travel + (part.dx || 0), part.y, part.z + (part.outer ? part.side * 0.045 : 0));
        dummy.scale.set(part.w, part.h, part.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  setDoors(0);
  return setDoors;
}

export function createRailLandmark() {
  const a = assembly();
  plaza(a);
  hall(a);
  platform(a);
  stationTrack(a);
  const rollingStock = assembly();
  train(rollingStock);
  a.group.name = 'Lumen Central railway station';
  const trainModel = rollingStock.finish();
  trainModel.group.name = 'Lumen Central train';
  trainModel.setDoors = createDoors(trainModel.group);
  const wheels = trainModel.group.children.find((object) => object.isInstancedMesh && object.geometry === CYLINDER && object.material === M.rubber);
  if (!wheels) throw new Error('城市列车模型缺少车轮');
  wheels.name = 'train wheels';
  return { ...a.finish(), train: trainModel };
}
