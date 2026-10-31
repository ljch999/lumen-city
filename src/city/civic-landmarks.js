import * as THREE from 'three';
import { createStreetLamp, createTree, createBench, createPlanter, createKiosk } from './street.js';
import { createAirportTerminal } from './airport-terminal.js';
import { createAirportHangar } from './airport-hangar.js';
import { createStadiumLighting } from './stadium-lighting.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = {
  grass: new THREE.MeshStandardMaterial({ color: 0x6f8063, roughness: 1 }),
  turf: new THREE.MeshStandardMaterial({ color: 0x4c7755, roughness: 1 }),
  turfAlt: new THREE.MeshStandardMaterial({ color: 0x567e5d, roughness: 1 }),
  pavement: new THREE.MeshStandardMaterial({ color: 0x929c98, roughness: 0.91 }),
  road: new THREE.MeshStandardMaterial({ color: 0x303e43, roughness: 0.98 }),
  taxiway: new THREE.MeshStandardMaterial({ color: 0x56615f, roughness: 0.95 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe3e5da, roughness: 0.72 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe0c268, roughness: 0.78 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xa8b1aa, roughness: 0.86 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x253941, roughness: 0.5, metalness: 0.32 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x8c9b9d, roughness: 0.42, metalness: 0.52 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x577b83, roughness: 0.28, metalness: 0.3 }),
  glassAlt: new THREE.MeshStandardMaterial({ color: 0x78949a, roughness: 0.27, metalness: 0.3 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffe6b8, emissive: 0xd69b54, emissiveIntensity: 1.15 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x8fd5d1, emissive: 0x397b77, emissiveIntensity: 0.7 }),
  red: new THREE.MeshStandardMaterial({ color: 0x9f4c43, roughness: 0.7 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x376c83, roughness: 0.46, metalness: 0.22 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x1f272a, roughness: 0.95 }),
  seatA: new THREE.MeshStandardMaterial({ color: 0x567b84, roughness: 0.8 }),
  seatB: new THREE.MeshStandardMaterial({ color: 0x7c9b9a, roughness: 0.8 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x173d4b }),
};
const tmp = new THREE.Object3D();

function box(parent, material, sx, sy, sz, x, y, z, name = '') {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function boxes(parent, material, elements, name = '') {
  if (!elements.length) return;
  const mesh = new THREE.InstancedMesh(BOX, material, elements.length);
  mesh.name = name;
  elements.forEach(({ x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0 }, i) => {
    tmp.position.set(x, y, z);
    tmp.rotation.set(rx, ry, rz);
    tmp.scale.set(sx, sy, sz);
    tmp.updateMatrix();
    mesh.setMatrixAt(i, tmp.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, material, radiusTop, radiusBottom, height, x, y, z, segments = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function strip(parent, material, width, depth, x, z, y = 0.065) {
  return box(parent, material, width, 0.015, depth, x, y, z);
}

function collider(colliders, x, z, width, depth, cameraMaxY) {
  colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
}

const GLYPHS = {
  A: [14,17,17,31,17,17,17], D: [30,17,17,17,17,17,30], E: [31,16,16,30,16,16,31],
  I: [31,4,4,4,4,4,31], L: [16,16,16,16,16,16,31], M: [17,27,21,21,17,17,17],
  N: [17,25,21,19,17,17,17], O: [14,17,17,17,17,17,14], P: [30,17,17,30,16,16,16],
  R: [30,17,17,30,20,18,17], S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4],
  U: [17,17,17,17,17,17,14], 0: [14,17,19,21,25,17,14],
};

function label(parent, text, centerX, centerY, z, scale, material = M.cyan) {
  const pixels = [];
  const origin = centerX - text.length * 3 * scale;
  for (let i = 0; i < text.length; i += 1) {
    const rows = GLYPHS[text[i]];
    if (!rows) continue;
    for (let row = 0; row < 7; row += 1) for (let col = 0; col < 5; col += 1) {
      if (rows[row] & (1 << (4 - col))) pixels.push({ x: origin + (i * 6 + col) * scale, y: centerY + (3 - row) * scale, z, sx: scale * 0.8, sy: scale * 0.8, sz: 0.06 });
    }
  }
  boxes(parent, material, pixels, `${text.toLowerCase()} lettering`);
}

function runwayNumbers(parent, x, z, digits, flip = false) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = flip ? Math.PI : 0;
  parent.add(group);
  const strokes = [
    [0, -2.7, 3.2, 0.4], [1.45, -1.35, 0.4, 2.5], [1.45, 1.35, 0.4, 2.5],
    [0, 2.7, 3.2, 0.4], [-1.45, 1.35, 0.4, 2.5], [-1.45, -1.35, 0.4, 2.5], [0, 0, 3.2, 0.4],
  ];
  const segments = { 1: [1, 2], 3: [0, 1, 2, 3, 6], 6: [0, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 4, 5, 6] };
  digits.forEach((digit, index) => {
    for (const part of segments[digit]) {
      const [dx, dz, width, depth] = strokes[part];
      strip(group, M.white, width, depth, dx + (index ? 2.5 : -2.5), dz, 0.077);
    }
  });
}

function runway(parent) {
  box(parent, M.grass, 350, 0.04, 350, 0, -0.02, 0, 'airfield');
  box(parent, M.taxiway, 94, 0.035, 250, -64, 0.018, 0, 'apron');
  box(parent, M.road, 42, 0.04, 330, 56, 0.023, 0, 'runway');
  box(parent, M.taxiway, 14, 0.038, 300, -7, 0.026, 0, 'taxiway');
  box(parent, M.road, 70, 0.04, 12, -140, 0.035, 30, 'airport access road');
  box(parent, M.road, 12, 0.04, 25, -120, 0.036, 20.5, 'terminal drop-off road');
  box(parent, M.pavement, 70, 0.06, 3, -140, 0.04, 39, 'airport sidewalk');
  for (let x = -170; x <= -130; x += 9) strip(parent, M.white, 5, 0.15, x, 30, 0.07);
  for (const z of [-95, 65]) box(parent, M.taxiway, 48, 0.04, 13, 16, 0.028, z, 'taxiway connector');
  const center = [], edges = [], bars = [], yellow = [];
  for (let z = -137; z <= 137; z += 15) center.push({ x: 56, y: 0.058, z, sx: 0.65, sy: 0.015, sz: 7 });
  for (let z = -150; z <= 150; z += 15) for (const x of [36.4, 75.6]) edges.push({ x, y: 0.059, z, sx: 0.34, sy: 0.015, sz: 7 });
  for (const direction of [-1, 1]) for (let i = 0; i < 8; i += 1) bars.push({ x: 41 + i * 4.25, y: 0.06, z: direction * 142, sx: 2.4, sy: 0.015, sz: 9 });
  for (let z = -141; z <= 141; z += 12) yellow.push({ x: -7, y: 0.061, z, sx: 0.28, sy: 0.015, sz: 7 });
  for (const z of [-95, 65]) yellow.push({ x: 16, y: 0.062, z, sx: 42, sy: 0.015, sz: 0.3 });
  boxes(parent, M.white, center, 'runway center line');
  boxes(parent, M.white, edges, 'runway edge markings');
  boxes(parent, M.white, bars, 'runway thresholds');
  boxes(parent, M.yellow, yellow, 'taxiway center line');
  runwayNumbers(parent, 56, -123, [1, 8]);
  runwayNumbers(parent, 56, 123, [3, 6], true);
}

function terminal(parent, colliders) {
  const model = createAirportTerminal(), group = model.group;
  parent.add(group);
  colliders.push(...model.colliders);
  for (let z = -10; z <= 10; z += 10) {
    box(group, M.dark, 10, 3.5, 3.8, 36, 5.4, z, 'boarding jetway');
    box(group, M.glassAlt, 9.6, 2.6, 0.1, 36, 5.45, z + 1.97, 'jetway glazing');
    box(group, M.metal, 0.3, 4.4, 0.3, 40, 2.3, z, 'jetway support');
    collider(colliders, -80, -19 + z, 0.35, 0.35);
  }
  return model;
}

function controlTower(parent, colliders) {
  const x = -139, z = -93;
  box(parent, M.concrete, 12, 1.4, 12, x, 0.7, z, 'tower base');
  const stem = cylinder(parent, M.concrete, 3.6, 5.2, 37, x, 19.9, z, 12);
  stem.castShadow = true;
  const rim = cylinder(parent, M.dark, 8, 5, 4, x, 40.4, z, 12);
  rim.castShadow = true;
  cylinder(parent, M.glassAlt, 7.7, 7.7, 4.5, x, 44.6, z, 12);
  cylinder(parent, M.metal, 8, 8, 0.6, x, 47.1, z, 12);
  cylinder(parent, M.metal, 0.16, 0.28, 5, x, 49.9, z, 8);
  const frame = [];
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6;
    frame.push({ x: x + Math.sin(angle) * 7.65, y: 44.6, z: z + Math.cos(angle) * 7.65, sx: 0.25, sy: 4.4, sz: 0.25 });
  }
  boxes(parent, M.metal, frame, 'control room frames');
  collider(colliders, x, z, 12, 12);
}

function wing(parent, side) {
  const shape = new THREE.Shape();
  shape.moveTo(side * 1.6, 2);
  shape.lineTo(side * 16.8, -5.2);
  shape.lineTo(side * 16.8, -7.9);
  shape.lineTo(side * 1.6, -5.6);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, M.white);
  mesh.position.y = 3.25;
  mesh.name = 'aircraft swept wing';
  mesh.castShadow = true;
  parent.add(mesh);
  box(parent, M.blue, 0.25, 0.45, 2, side * 16.65, 3.52, 6.4, 'wingtip');
}

function tailFin(parent) {
  const shape = new THREE.Shape();
  shape.moveTo(-10.5, 4.3);
  shape.lineTo(-15.5, 9.2);
  shape.lineTo(-17, 9.2);
  shape.lineTo(-16.2, 4.3);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false });
  geometry.rotateY(Math.PI / 2);
  const fin = new THREE.Mesh(geometry, M.blue);
  fin.position.x = -0.16;
  parent.add(fin);
  for (const side of [-1, 1]) {
    const stabilizer = box(parent, M.white, 7, 0.16, 2.4, side * 3.3, 4.4, 13.7, 'tailplane');
    stabilizer.rotation.y = side * 0.24;
  }
}

function engine(parent, x) {
  const shell = cylinder(parent, M.white, 0.92, 1.02, 4, x, 2.25, 3.5, 16);
  shell.rotation.x = Math.PI / 2;
  const intake = cylinder(parent, M.dark, 0.73, 0.73, 0.07, x, 2.25, 1.45, 16);
  intake.rotation.x = Math.PI / 2;
  const spinner = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), M.metal);
  spinner.position.set(x, 2.25, 1.36);
  parent.add(spinner);
  const blades = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4;
    blades.push({ x: x + Math.sin(angle) * 0.42, y: 2.25 + Math.cos(angle) * 0.42, z: 1.4, sx: 0.11, sy: 0.5, sz: 0.04, rz: -angle });
  }
  boxes(parent, M.metal, blades, 'engine fan detail');
}

function aircraft(parent, colliders, x, z, rotation = 0) {
  const plane = new THREE.Group();
  plane.position.set(x, 0, z);
  plane.rotation.y = rotation;
  parent.add(plane);
  const body = cylinder(plane, M.white, 2, 2, 25, 0, 3.8, 0, 24);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2, 6.2, 24), M.white);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 3.8, -15.5);
  plane.add(nose);
  const rear = new THREE.Mesh(new THREE.ConeGeometry(2, 6.2, 24), M.white);
  rear.rotation.x = Math.PI / 2;
  rear.position.set(0, 3.8, 15.5);
  plane.add(rear);
  for (const side of [-1, 1]) wing(plane, side);
  tailFin(plane);
  engine(plane, -8);
  engine(plane, 8);
  const windows = [];
  for (const side of [-1, 1]) for (let p = -9.5; p <= 10; p += 1.4) {
    windows.push({ x: side * 1.97, y: 4.26, z: p, sx: 0.055, sy: 0.42, sz: 0.55 });
  }
  boxes(plane, M.glass, windows, 'cabin windows');
  box(plane, M.glass, 2.4, 0.45, 1.2, 0, 5.12, -13.4, 'cockpit glazing');
  box(plane, M.blue, 0.09, 0.22, 20, 2.0, 3.3, 0, 'livery stripe');
  box(plane, M.blue, 0.09, 0.22, 20, -2.0, 3.3, 0, 'livery stripe');
  for (const [wheelX, wheelZ] of [[0, -10], [-2.1, 7], [2.1, 7]]) {
    cylinder(plane, M.metal, 0.12, 0.12, 1.7, wheelX, 1.4, wheelZ, 8);
    const wheel = cylinder(plane, M.tire, 0.56, 0.56, 0.36, wheelX, 0.56, wheelZ, 16);
    wheel.rotation.z = Math.PI / 2;
    const hub = cylinder(plane, M.metal, 0.24, 0.24, 0.37, wheelX, 0.56, wheelZ, 12);
    hub.rotation.z = Math.PI / 2;
  }
  collider(colliders, x, z, rotation ? 37 : 4.4, rotation ? 4.4 : 37);
}

function groundVehicle(parent, colliders, x, z) {
  box(parent, M.yellow, 4.2, 1.4, 2.3, x, 1.15, z, 'airport tug body');
  box(parent, M.glass, 1.7, 0.8, 2.0, x + 0.95, 2.15, z, 'tug cab');
  for (const sx of [-1.3, 1.3]) for (const sz of [-1.1, 1.1]) {
    const wheel = cylinder(parent, M.tire, 0.42, 0.42, 0.26, x + sx, 0.42, z + sz, 12);
    wheel.rotation.x = Math.PI / 2;
  }
  collider(colliders, x, z, 4.2, 2.3);
}

function airport() {
  const group = new THREE.Group();
  const colliders = [];
  runway(group);
  const terminalModel = terminal(group, colliders);
  controlTower(group, colliders);
  const hangarModel = createAirportHangar();
  group.add(hangarModel.group);
  colliders.push(...hangarModel.colliders);
  aircraft(group, colliders, -57, 58);
  aircraft(group, colliders, -62, -82);
  groundVehicle(group, colliders, -82, 46);
  const lights = [];
  for (let z = -150; z <= 150; z += 25) for (const x of [33.8, 78.2]) lights.push({ x, y: 0.16, z, sx: 0.35, sy: 0.25, sz: 0.35 });
  boxes(group, M.cyan, lights, 'runway edge lights');
  return {
    group, colliders, routes: terminalModel.routes,
    update(position, night) {
      terminalModel.update(position, night);
      hangarModel.update(position, night);
    },
  };
}

function pitch(parent, colliders) {
  box(parent, M.pavement, 260, 0.1, 215, 0, -0.06, 0, 'stadium plaza');
  box(parent, M.turf, 105, 0.08, 68, 0, 0.035, 0, 'stadium field');
  const stripes = [];
  for (let i = 0; i < 10; i += 1) stripes.push({ x: -47.25 + i * 10.5, y: 0.084, z: 0, sx: 10.5, sy: 0.015, sz: 68 });
  boxes(parent, M.turfAlt, stripes.filter((_, i) => i % 2 === 0), 'mown field stripes');
  for (const z of [-34, 34]) strip(parent, M.white, 105, 0.13, 0, z, 0.1);
  for (const x of [-52.5, 0, 52.5]) strip(parent, M.white, 0.13, 68, x, 0, 0.1);
  const center = new THREE.Mesh(new THREE.RingGeometry(9.1, 9.25, 72), M.white);
  center.rotation.x = -Math.PI / 2;
  center.position.y = 0.105;
  parent.add(center);
  for (const side of [-1, 1]) {
    const goalX = side * 52.5, penaltyX = side * 36;
    for (const z of [-20.15, 20.15]) strip(parent, M.white, 16.5, 0.13, side * 44.25, z, 0.1);
    strip(parent, M.white, 0.13, 40.3, penaltyX, 0, 0.1);
    for (const z of [-9.15, 9.15]) strip(parent, M.white, 5.5, 0.13, side * 49.75, z, 0.1);
    strip(parent, M.white, 0.13, 18.3, side * 47, 0, 0.1);
    for (const z of [-3.66, 3.66]) {
      cylinder(parent, M.white, 0.09, 0.09, 2.44, goalX, 1.22, z, 10);
      cylinder(parent, M.white, 0.09, 0.09, 2.44, goalX + side * 2.2, 1.22, z, 10);
      collider(colliders, goalX, z, 0.2, 0.2);
      collider(colliders, goalX + side * 2.2, z, 0.2, 0.2);
    }
    const cross = cylinder(parent, M.white, 0.09, 0.09, 7.32, goalX, 2.44, 0, 10);
    cross.rotation.x = Math.PI / 2;
    const rear = cylinder(parent, M.white, 0.09, 0.09, 7.32, goalX + side * 2.2, 2.44, 0, 10);
    rear.rotation.x = Math.PI / 2;
  }
  const net = [];
  const line = (x1, y1, z1, x2, y2, z2) => net.push(x1, y1, z1, x2, y2, z2);
  for (const side of [-1, 1]) {
    const front = side * 52.5, back = side * 54.7;
    for (let z = -3.6; z <= 3.61; z += 0.45) {
      line(back, 0.08, z, back, 2.44, z);
      line(front, 2.44, z, back, 2.44, z);
    }
    for (let y = 0.08; y <= 2.45; y += 0.295) {
      line(back, y, -3.66, back, y, 3.66);
      for (const z of [-3.66, 3.66]) line(front, y, z, back, y, z);
    }
    for (let distance = 0; distance <= 2.21; distance += 0.44) {
      const x = front + side * distance;
      for (const z of [-3.66, 3.66]) line(x, 0.08, z, x, 2.44, z);
      line(x, 2.44, -3.66, x, 2.44, 3.66);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(net, 3));
  const mesh = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xc9d4cc, transparent: true, opacity: 0.65 }));
  mesh.name = 'stadium goal nets';
  parent.add(mesh);
}

function standBase(parent, width, near, far, x, side, rotation = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-side * near, 0);
  shape.lineTo(-side * far, 0);
  shape.lineTo(-side * far, 6.82);
  shape.lineTo(-side * near, 0.94);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.rotateY(Math.PI / 2);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, M.concrete);
  mesh.position.x = -width / 2;
  mesh.name = 'solid structure beneath stands';
  mesh.castShadow = true;
  group.add(mesh);
  group.position.x = x;
  group.rotation.y = rotation;
  parent.add(group);
}

function stadiumStands(parent, colliders) {
  const steps = [], seatsA = [], seatsB = [], roof = [], columns = [];
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      const cx = half * 38;
      standBase(parent, 60, 34.875, 57.25, cx, side);
      for (let tier = 0; tier < 8; tier += 1) {
        const z = side * (36.2 + tier * 2.65), y = 0.47 + tier * 0.84;
        steps.push({ x: cx, y, z, sx: 60, sy: 0.94, sz: 2.65 });
        for (let i = 0; i < 45; i += 1) {
          const seat = { x: cx - 29 + i * 1.31, y: y + 0.71, z, sx: 0.76, sy: 0.45, sz: 0.68 };
          ((i + tier * 3 + (side > 0 ? 1 : 0)) % 5 ? seatsA : seatsB).push(seat);
        }
      }
      roof.push({ x: cx, y: 15.1, z: side * 48, sx: 60, sy: 0.32, sz: 24 });
      for (const x of [cx - 28, cx + 28]) {
        columns.push({ x, y: 7.65, z: side * 58.5, sx: 0.5, sy: 15.3, sz: 0.5 });
        collider(colliders, x, side * 58.5, 0.5, 0.5);
      }
      collider(colliders, cx, side * 46.26, 60, 23.0);
    }
    standBase(parent, 70, 53.675, 76.05, 0, 1, side * Math.PI / 2);
    for (let tier = 0; tier < 8; tier += 1) {
      const x = side * (55 + tier * 2.65), y = 0.47 + tier * 0.84;
      steps.push({ x, y, z: 0, sx: 2.65, sy: 0.94, sz: 70 });
      for (let i = 0; i < 53; i += 1) {
        const seat = { x, y: y + 0.71, z: -34 + i * 1.3, sx: 0.68, sy: 0.45, sz: 0.76 };
        ((i * 3 + tier + (side > 0 ? 1 : 0)) % 5 ? seatsA : seatsB).push(seat);
      }
    }
    roof.push({ x: side * 67, y: 15.1, z: 0, sx: 24, sy: 0.32, sz: 70 });
    for (const z of [-33, 33]) {
      columns.push({ x: side * 78, y: 7.65, z, sx: 0.5, sy: 15.3, sz: 0.5 });
      collider(colliders, side * 78, z, 0.5, 0.5);
    }
    collider(colliders, side * 65.15, 0, 23.0, 70);
  }
  boxes(parent, M.concrete, steps, 'stadium seating terraces').castShadow = true;
  boxes(parent, M.seatA, seatsA, 'stadium seats');
  boxes(parent, M.seatB, seatsB, 'stadium accent seats');
  boxes(parent, M.metal, columns, 'stadium canopy columns').castShadow = true;
  boxes(parent, M.white, roof, 'stadium canopy').castShadow = true;
}

function stadiumDetails(parent, colliders) {
  const facade = [], windows = [], columns = [], beams = [];
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      const x = half * 38, z = side * 57.39;
      facade.push({ x, y: 3.45, z, sx: 59, sy: 6.3, sz: 0.2 });
      for (let i = 0; i < 10; i += 1) {
        const px = x - 27 + i * 6;
        windows.push({ x: px, y: 3.7, z: z + side * 0.13, sx: 5.3, sy: 3.7, sz: 0.08 });
        columns.push({ x: px - 2.9, y: 3.45, z: z + side * 0.2, sx: 0.24, sy: 6.4, sz: 0.25 });
      }
    }
    facade.push({ x: side * 76.2, y: 3.45, z: 0, sx: 0.2, sy: 6.3, sz: 69 });
    for (let i = 0; i < 12; i += 1) {
      const z = -31.5 + i * 5.7;
      windows.push({ x: side * 76.33, y: 3.7, z, sx: 0.08, sy: 3.7, sz: 5.0 });
      columns.push({ x: side * 76.4, y: 3.45, z: z - 2.7, sx: 0.25, sy: 6.4, sz: 0.24 });
    }
  }
  boxes(parent, M.dark, facade, 'stadium outer wall');
  boxes(parent, M.glass, windows, 'stadium concourse glazing');
  boxes(parent, M.metal, columns, 'stadium facade columns');
  for (const side of [-1, 1]) {
    for (const x of [-66, -38, -10, 10, 38, 66]) beams.push({ x, y: 14.85, z: side * 48, sx: 0.18, sy: 0.28, sz: 23 });
    for (const z of [-30, 0, 30]) beams.push({ x: side * 67, y: 14.85, z, sx: 23, sy: 0.28, sz: 0.18 });
  }
  boxes(parent, M.metal, beams, 'canopy roof beams');
  for (const x of [-92, 92]) for (const z of [-68, 68]) {
    cylinder(parent, M.metal, 0.5, 0.8, 21, x, 10.5, z, 12);
    box(parent, M.dark, 7.6, 2.4, 0.6, x, 22, z, 'floodlight rack');
    const lamps = [];
    for (let i = 0; i < 6; i += 1) lamps.push({ x: x - 3 + i * 1.2, y: 22, z: z + (z < 0 ? 0.35 : -0.35), sx: 0.9, sy: 1.6, sz: 0.08 });
    boxes(parent, M.light, lamps, 'floodlights');
    collider(colliders, x, z, 1.6, 1.6);
  }
  box(parent, M.dark, 19, 7.4, 1.0, 0, 21.3, -61, 'stadium scoreboard');
  box(parent, M.screen, 18, 6.2, 0.08, 0, 21.3, -60.46, 'scoreboard display');
  for (const x of [-6, 6]) {
    box(parent, M.metal, 0.35, 14.5, 0.35, x, 7.25, -61, 'scoreboard support');
    collider(colliders, x, -61, 0.35, 0.35);
  }
  for (const x of [-7.5, 7.5]) {
    box(parent, M.metal, 0.65, 5, 0.65, x, 2.5, 68, 'stadium entrance column');
    collider(colliders, x, 68, 0.7, 0.7);
  }
  box(parent, M.dark, 15.6, 1.3, 0.7, 0, 5.2, 68, 'entrance header');
  label(parent, 'LUMEN STADIUM', 0, 5.2, 68.4, 0.11, M.white);
  for (const x of [-35, -20, 20, 35]) {
    const seating = Math.abs(x) === 20 ? createBench() : createPlanter();
    seating.position.set(x, 0, 76);
    seating.rotation.y = Math.abs(x) === 20 ? Math.PI : 0;
    parent.add(seating);
    collider(colliders, x, 76, Math.abs(x) === 20 ? 2 : 1.7, Math.abs(x) === 20 ? 0.7 : 0.95);
  }
  for (const x of [-13, 13]) {
    const ticket = createKiosk();
    ticket.position.set(x, 0, 78);
    parent.add(ticket);
    collider(colliders, x, 78, 1.2, 0.8);
  }
  for (const x of [-112, -98, 98, 112]) for (const z of [-84, 84]) {
    const tree = createTree();
    tree.position.set(x, 0.02, z);
    parent.add(tree);
    collider(colliders, x, z, 1.94, 1.94, tree.position.y + tree.userData.cameraHeight * tree.scale.y);
  }
  for (const x of [-112, -90, 90, 112]) for (const z of [-94, 94]) {
    const lamp = createStreetLamp();
    lamp.position.set(x, 0.02, z);
    lamp.rotation.y = z > 0 ? Math.PI / 2 : -Math.PI / 2;
    parent.add(lamp);
    collider(colliders, x, z, 0.56, 0.56);
  }
}

function stadium() {
  const group = new THREE.Group();
  const colliders = [];
  pitch(group, colliders);
  stadiumStands(group, colliders);
  stadiumDetails(group, colliders);
  const routes = [
    ...[88.5, 91.5].map((z) => ({ points: [{ x: -60, z }, { x: 60, z }], capacity: 1, pauseEnd: 1 })),
    ...[-2, 2].map((x) => ({ points: [{ x, z: 95 }, { x, z: 25 }], capacity: 1, pauseEnd: 1 })),
  ];
  return { group, colliders, routes, update: createStadiumLighting(group) };
}

export function createCivicLandmark(type) {
  if (type === 'airport') return airport();
  if (type === 'stadium') return stadium();
  throw new Error(`Unknown civic landmark: ${type}`);
}
