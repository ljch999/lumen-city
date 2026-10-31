import * as THREE from 'three';
import { BLOCK_SIZE, COAST_X, WORLD_LIMIT, districtAt, insideReserved, isArterial, isRailCorridor, riverCenter, roadWidth } from './districts.js';
import { createSpatialIndex } from './spatial.js';
import { SIGNAL_INTERSECTIONS, STOP_LINE } from './traffic.js';
import { NORTH_COAST_LOOP } from './traffic-networks.js';
import { createBicycleParking } from './bicycle-parking.js';
import { streetName } from './street-names.js';

const SIGN_SITES = [
  [0, 0], [0, 45], [0, -45], [45, 0], [-45, 0],
  [135, 0], [-135, 0], [0, -135], [135, -135], [-135, -135],
  [-270, 0], [-405, -135], [-540, 0], [-675, 135], [-810, 0], [-945, 405],
  [270, 0], [270, -135], [270, -270], [135, -405], [270, 270], [135, 405],
  [-270, 270], [-405, 405], [-540, 270], [-675, 405], [-810, 270], [-945, 675],
];

function outsideSpecialAreas(x, z) {
  return x > -WORLD_LIMIT + 4 && x < COAST_X - 4 && Math.abs(z) < WORLD_LIMIT - 4 &&
    !insideReserved(x, z) && !isArterial(x, z, 5) && !isRailCorridor(x, z, 8) &&
    Math.abs(z - riverCenter(x)) > 27;
}

function clearRectangle(x, z, halfX, halfZ, nearby) {
  for (const dx of [-halfX, halfX]) for (const dz of [-halfZ, halfZ]) {
    if (!outsideSpecialAreas(x + dx, z + dz)) return false;
  }
  return !nearby(x, z, Math.max(halfX, halfZ) + 1).some((box) =>
    x - halfX < box.maxX && x + halfX > box.minX && z - halfZ < box.maxZ && z + halfZ > box.minZ);
}

function texture(width, height, purpose, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`街角${purpose}无法创建：Canvas 2D 不可用`);
  draw(context, width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function signTexture(signs) {
  const columns = 8, tileWidth = 256, tileHeight = 512;
  const rows = Math.max(1, Math.ceil(signs.length / columns));
  const colors = ['#d2b28c', '#9cbcc2', '#b5c7a0', '#e2b7a4'];
  return texture(columns * tileWidth, rows * tileHeight, '导览牌', (ctx) => {
    signs.forEach((sign, index) => {
      ctx.save();
      ctx.translate(index % columns * tileWidth, Math.floor(index / columns) * tileHeight);
      ctx.fillStyle = '#142f39'; ctx.fillRect(0, 0, tileWidth, tileHeight);
      ctx.fillStyle = '#9bded3'; ctx.fillRect(16, 18, 5, 34);
      ctx.fillStyle = '#edf6ec'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('LUMEN CITY', 30, 34);
      ctx.fillStyle = '#93aaa9'; ctx.font = '10px sans-serif'; ctx.fillText('STREET INFORMATION', 30, 51);
      ctx.fillStyle = colors[sign.theme]; ctx.font = 'bold 19px sans-serif'; ctx.fillText(districtAt(sign.x, sign.z), 16, 88);
      ctx.fillStyle = '#e8f1e5'; ctx.font = 'bold 22px sans-serif';
      ctx.fillText(streetName('x', sign.roadX), 16, 130);
      ctx.fillText(streetName('z', sign.roadZ), 16, 169);
      ctx.fillStyle = '#244a51'; ctx.fillRect(16, 194, 224, 190);
      ctx.strokeStyle = '#71918b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(128, 289, 60, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, 228); ctx.lineTo(128, 350); ctx.moveTo(67, 289); ctx.lineTo(189, 289); ctx.stroke();
      ctx.fillStyle = '#f2c484'; ctx.beginPath(); ctx.moveTo(128, 238); ctx.lineTo(120, 273); ctx.lineTo(136, 273); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e7f0e8'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('北 N', 113, 223); ctx.fillText('南 S', 113, 374);
      ctx.fillText('西 W', 28, 294); ctx.fillText('东 E', 201, 294);
      ctx.fillStyle = '#9ebdb5'; ctx.font = '12px sans-serif'; ctx.fillText('南北向', 16, 420); ctx.fillText('东西向', 16, 463);
      ctx.fillStyle = '#edf6ec'; ctx.font = 'bold 17px sans-serif';
      ctx.fillText(streetName('x', sign.roadX), 76, 420);
      ctx.fillText(streetName('z', sign.roadZ), 76, 463);
      ctx.restore();
    });
  });
}

function tactileTexture() {
  return texture(128, 128, '触觉铺装', (ctx, w, h) => {
    ctx.fillStyle = '#d0ad6c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ae8b50';
    for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) {
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function grateTexture() {
  return texture(64, 128, '排水格栅', (ctx, w, h) => {
    ctx.fillStyle = '#46595b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e3035';
    for (let y = 8; y < h - 4; y += 16) ctx.fillRect(7, y, w - 14, 7);
  });
}

function themeAt(x, z) {
  if (Math.abs(x) < 180 && Math.abs(z) < 180) return 0;
  if (z < -180) return 1;
  if (x < -180) return 2;
  return 3;
}

function signsAtCorners(obstacles, stops, nearby) {
  const signs = [];
  for (const [roadX, roadZ] of SIGN_SITES) {
    let chosen = null;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const dx of [2, 3, 4, 5]) for (const dz of [2, 3, 4, 5]) {
      const x = roadX + sx * (roadWidth(roadX) / 2 + dx);
      const z = roadZ + sz * (roadWidth(roadZ) / 2 + dz);
      if (chosen || !clearRectangle(x, z, 1.4, 1.4, nearby) || stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < 8) || signs.some((sign) => Math.hypot(sign.x - x, sign.z - z) < 20)) continue;
      chosen = { x, z, roadX, roadZ, angle: sz > 0 ? Math.PI : 0, theme: themeAt(x, z) };
    }
    if (!chosen) continue;
    signs.push(chosen);
    obstacles.push({ minX: chosen.x - 0.5, maxX: chosen.x + 0.5, minZ: chosen.z - 0.28, maxZ: chosen.z + 0.28, kind: 'street-information' });
  }
  return signs;
}

function instancedParts(group, name, geometry, material, signs, local) {
  const mesh = new THREE.InstancedMesh(geometry, material, signs.length);
  mesh.name = name;
  const anchor = new THREE.Object3D();
  signs.forEach((sign, index) => {
    anchor.position.set(sign.x, -0.025, sign.z); anchor.rotation.y = sign.angle; anchor.updateMatrix();
    mesh.setMatrixAt(index, anchor.matrix.clone().multiply(typeof local === 'function' ? local(sign) : local));
  });
  mesh.receiveShadow = true;
  group.add(mesh);
}

function matrix(x, y, z, width, height, depth, angle = 0) {
  const object = new THREE.Object3D();
  object.position.set(x, y, z); object.rotation.y = angle; object.scale.set(width, height, depth); object.updateMatrix();
  return object.matrix;
}

function informationDisplays(group, signs) {
  const map = signTexture(signs);
  const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.72, side: THREE.DoubleSide });
  const positions = [], normals = [], uvs = [], indices = [];
  const anchor = new THREE.Object3D(), point = new THREE.Vector3(), normal = new THREE.Vector3();
  const columns = 8, rows = Math.max(1, Math.ceil(signs.length / columns));
  const corners = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
  signs.forEach((sign, index) => {
    anchor.position.set(sign.x, -0.025, sign.z); anchor.rotation.y = sign.angle; anchor.updateMatrix();
    const u0 = (index % columns + 2 / 256) / columns, u1 = (index % columns + 1 - 2 / 256) / columns;
    const v0 = 1 - (Math.floor(index / columns) + 1 - 2 / 512) / rows, v1 = 1 - (Math.floor(index / columns) + 2 / 512) / rows;
    for (const side of [-1, 1]) {
      const transform = anchor.matrix.clone().multiply(matrix(0, 1.22, side * 0.14, 0.72, 1.66, 1, side < 0 ? Math.PI : 0));
      normal.set(0, 0, 1).transformDirection(transform);
      const base = positions.length / 3;
      for (const [i, [x, y]] of corners.entries()) {
        point.set(x, y, 0).applyMatrix4(transform);
        positions.push(point.x, point.y, point.z); normals.push(normal.x, normal.y, normal.z);
        uvs.push(i % 2 ? u1 : u0, i < 2 ? v1 : v0);
      }
      indices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const display = new THREE.Mesh(geometry, material);
  display.name = 'information displays'; display.receiveShadow = true; group.add(display);
  return material;
}

function coverTexture() {
  return texture(256, 256, '市政井盖', (ctx, w, h) => {
    ctx.fillStyle = '#566565'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2f4142'; ctx.lineWidth = 8;
    for (const radius of [120, 102, 69]) { ctx.beginPath(); ctx.arc(128, 128, radius, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = '#84908b'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      const offset = i * 20;
      ctx.beginPath(); ctx.moveTo(70, 128 + offset); ctx.lineTo(186, 128 + offset); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128 + offset, 70); ctx.lineTo(128 + offset, 186); ctx.stroke();
    }
    ctx.fillStyle = '#b1b8a9'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CITY UTILITIES', 128, 28);
  });
}

function arrowGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, -0.5); shape.lineTo(0.08, -0.5);
  shape.lineTo(0.08, -0.04); shape.lineTo(0.31, -0.04);
  shape.lineTo(0.31, -0.15); shape.lineTo(0.5, 0.02); shape.lineTo(0.31, 0.19);
  shape.lineTo(0.31, 0.08); shape.lineTo(0.08, 0.08); shape.lineTo(0.08, 0.22);
  shape.lineTo(0.25, 0.22); shape.lineTo(0, 0.5); shape.lineTo(-0.25, 0.22);
  shape.lineTo(-0.08, 0.22); shape.lineTo(-0.08, 0.08); shape.lineTo(-0.31, 0.08);
  shape.lineTo(-0.31, 0.19); shape.lineTo(-0.5, 0.02); shape.lineTo(-0.31, -0.15);
  shape.lineTo(-0.31, -0.04); shape.lineTo(-0.08, -0.04); shape.closePath();
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

function roadInstances(scene, name, geometry, material, entries) {
  const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  entries.forEach(({ x, z, width, depth, angle = 0 }, index) => {
    dummy.position.set(x, 0.008, z); dummy.rotation.set(0, angle, 0); dummy.scale.set(width, 1, depth); dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function roadInfrastructure(scene) {
  const stopLines = [], arrows = [], covers = [];
  const clearRoad = (x, z, hx, hz) => [-hx, hx].every((dx) => [-hz, hz].every((dz) => outsideSpecialAreas(x + dx, z + dz)));
  for (const { x, z } of SIGNAL_INTERSECTIONS) for (const axis of ['z', 'x']) for (const direction of [-1, 1]) {
    const coastCorner = x === NORTH_COAST_LOOP.east && (z === NORTH_COAST_LOOP.north || z === NORTH_COAST_LOOP.south);
    if (coastCorner && (axis === 'x' ? direction < 0 : direction !== (z === NORTH_COAST_LOOP.north ? -1 : 1))) continue;
    const road = axis === 'z' ? x : z, cross = axis === 'z' ? z : x;
    const middle = cross - direction * BLOCK_SIZE / 2;
    if (insideReserved(axis === 'z' ? road : middle, axis === 'z' ? middle : road)) continue;
    const width = roadWidth(road), laneWidth = width / 2 - 0.7;
    const lateral = road - direction * (width / 4 + 0.025);
    const distance = STOP_LINE - 2.1;
    const along = cross - direction * distance;
    const lineX = axis === 'z' ? lateral : along, lineZ = axis === 'z' ? along : lateral;
    const hx = axis === 'z' ? laneWidth / 2 : 0.14, hz = axis === 'z' ? 0.14 : laneWidth / 2;
    if (!clearRoad(lineX, lineZ, hx, hz)) continue;
    stopLines.push({ x: lineX, z: lineZ, width: laneWidth, depth: 0.28, angle: axis === 'z' ? 0 : Math.PI / 2 });
    if (coastCorner) continue;
    const arrowAlong = cross - direction * 19;
    const arrowLateral = road - direction * 3.4;
    const arrowX = axis === 'z' ? arrowLateral : arrowAlong, arrowZ = axis === 'z' ? arrowAlong : arrowLateral;
    const ahx = axis === 'z' ? 1.2 : 2.1, ahz = axis === 'z' ? 2.1 : 1.2;
    if (clearRoad(arrowX, arrowZ, ahx, ahz)) arrows.push({
      x: arrowX, z: arrowZ, width: 2.4, depth: 4.2,
      angle: axis === 'z' ? (direction > 0 ? Math.PI : 0) : (direction > 0 ? -Math.PI / 2 : Math.PI / 2),
    });
  }
  for (let x = -WORLD_LIMIT; x < COAST_X; x += BLOCK_SIZE) for (let z = -WORLD_LIMIT; z < WORLD_LIMIT; z += BLOCK_SIZE) {
    const ix = (x + WORLD_LIMIT) / BLOCK_SIZE, iz = (z + WORLD_LIMIT) / BLOCK_SIZE;
    const middleZ = z + BLOCK_SIZE / 2, middleX = x + BLOCK_SIZE / 2;
    if ((ix * 3 + iz * 7) % 5 === 0 && !insideReserved(x, middleZ)) {
      const px = x + (iz % 2 ? 2.3 : -2.3);
      if (clearRoad(px, middleZ, 0.6, 0.6)) covers.push({ x: px, z: middleZ, width: 1, depth: 1 });
    }
    if ((ix * 5 + iz * 3) % 7 === 0 && !insideReserved(middleX, z)) {
      const pz = z + (ix % 2 ? 2.3 : -2.3);
      if (clearRoad(middleX, pz, 0.6, 0.6)) covers.push({ x: middleX, z: pz, width: 1, depth: 1 });
    }
  }
  const paint = new THREE.MeshStandardMaterial({ color: 0xc6d0ca, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 });
  const iron = new THREE.MeshStandardMaterial({ map: coverTexture(), roughness: 0.84, metalness: 0.25, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 });
  roadInstances(scene, 'signal stop lines', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paint, stopLines);
  roadInstances(scene, 'road direction arrows', arrowGeometry(), paint, arrows);
  roadInstances(scene, 'street utility covers', new THREE.CircleGeometry(0.53, 24).rotateX(-Math.PI / 2), iron, covers);
}

export function createStreetCorners(scene, obstacles, stops) {
  const signs = signsAtCorners(obstacles, stops, createSpatialIndex(obstacles));
  const group = new THREE.Group();
  group.name = 'city street information';
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const metal = new THREE.MeshStandardMaterial({ color: 0x7f9693, roughness: 0.4, metalness: 0.62 });
  const base = new THREE.MeshStandardMaterial({ color: 0x394d50, roughness: 0.75, metalness: 0.2 });
  const bezel = new THREE.MeshStandardMaterial({ color: 0x102930, roughness: 0.52 });
  instancedParts(group, 'information bases', unit, base, signs, matrix(0, 0.07, 0, 1, 0.14, 0.56));
  instancedParts(group, 'information cases', unit, metal, signs, matrix(0, 1.18, 0, 0.9, 2.1, 0.24));
  const faces = signs.flatMap((sign) => [-1, 1].map((side) => ({ ...sign, side })));
  instancedParts(group, 'information bezels', unit, bezel, faces, ({ side }) => matrix(0, 1.22, side * 0.125, 0.78, 1.78, 0.025));
  instancedParts(group, 'information top caps', unit, base, signs, matrix(0, 2.27, 0, 0.96, 0.1, 0.29));
  const posterMaterial = informationDisplays(group, signs);
  scene.add(group);

  const intersections = [];
  for (let x = -945; x <= 405; x += 135) for (let z = -945; z <= 945; z += 135) intersections.push([x, z]);
  for (const x of [-45, 0, 45]) for (const z of [-45, 0, 45]) if (x || z) intersections.push([x, z]);
  const nearby = createSpatialIndex(obstacles);
  const tactile = [], grates = [];
  for (const [x, z] of intersections) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wx = roadWidth(x) / 2, wz = roadWidth(z) / 2;
    const px = x + sx * (wx + 1.05), pz = z + sz * (wz + 1.05);
    if (clearRectangle(px, pz, 0.75, 0.75, nearby)) tactile.push({ x: px, z: pz, width: 1.5, depth: 1.5 });
    const gx = x + sx * (wx - 0.55), gz = z + sz * (wz + 4);
    if (clearRectangle(gx, gz, 0.22, 0.65, nearby)) grates.push({ x: gx, z: gz, width: 0.44, depth: 1.3 });
  }
  function groundDetails(name, entries, material, height) {
    const mesh = new THREE.InstancedMesh(unit, material, entries.length);
    mesh.name = name;
    const dummy = new THREE.Object3D();
    entries.forEach(({ x, z, width, depth }, index) => {
      dummy.position.set(x, height, z); dummy.scale.set(width, 0.012, depth); dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  groundDetails('tactile crossing paving', tactile, new THREE.MeshStandardMaterial({ map: tactileTexture(), roughness: 0.94 }), -0.019);
  groundDetails('street drainage grates', grates, new THREE.MeshStandardMaterial({ map: grateTexture(), roughness: 0.8, metalness: 0.2 }), 0.011);
  roadInfrastructure(scene);
  const updateBicycleParking = createBicycleParking(scene, obstacles, stops);
  return (night) => {
    posterMaterial.emissiveIntensity = night * 0.65;
    updateBicycleParking(night);
  };
}
