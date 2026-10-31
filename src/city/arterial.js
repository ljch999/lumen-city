import * as THREE from 'three';
import { createStreetLamp, STREET_LAMP_HEIGHT } from './street.js';
import { WORLD_LIMIT, COAST_X, BLOCK_SIZE, CHUNK_SIZE, roadWidth, arterialZ, ARTERIAL_HALF_WIDTH } from './districts.js';

function crossSection(x, offset) {
  const slope = (arterialZ(x + 0.1) - arterialZ(x - 0.1)) / 0.2;
  const length = Math.hypot(1, slope);
  return { x: x - slope / length * offset, z: arterialZ(x) + offset / length, angle: Math.atan2(1, slope) };
}

function stripGeometry(width) {
  const vertices = [], uvs = [], indices = [];
  const steps = Math.ceil((COAST_X + WORLD_LIMIT) / 8);
  for (let i = 0; i <= steps; i += 1) {
    const x = -WORLD_LIMIT + (COAST_X + WORLD_LIMIT) * i / steps;
    const a = crossSection(x, -width / 2), b = crossSection(x, width / 2);
    vertices.push(a.x, 0.17, a.z, b.x, 0.17, b.z);
    uvs.push(a.x / 6, a.z / 6, b.x / 6, b.z / 6);
    if (i < steps) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addArterial(scene, obstacles, batchStaticMeshes, roadMaterial) {
  const road = new THREE.Mesh(stripGeometry(ARTERIAL_HALF_WIDTH * 2), roadMaterial);
  road.receiveShadow = true;
  scene.add(road);
  const marks = [];
  for (let x = -WORLD_LIMIT + 8; x < COAST_X; x += 9) {
    for (const offset of [-13.0, -4.6, 0, 4.6, 13.0]) {
      if ((Math.abs(offset) === 4.6 || offset === 0) && Math.floor((x + WORLD_LIMIT) / 9) % 2) continue;
      const point = crossSection(x, offset);
      marks.push({ ...point, yellow: offset === 0 });
    }
  }
  const geometry = new THREE.BoxGeometry(0.12, 0.015, 7.5);
  const dummy = new THREE.Object3D();
  for (const yellow of [false, true]) {
    const items = marks.filter((item) => item.yellow === yellow);
    const material = new THREE.MeshStandardMaterial({ color: yellow ? 0xd2b676 : 0xd7dfd6, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((item, index) => {
      dummy.position.set(item.x, 0.195, item.z);
      dummy.rotation.set(0, item.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    scene.add(mesh);
  }
  const groups = new Map();
  for (let x = -WORLD_LIMIT + 24; x < COAST_X - 12; x += 45) for (const side of [-1, 1]) {
    const point = crossSection(x, side * (ARTERIAL_HALF_WIDTH + 1.4));
    const roadX = Math.round(point.x / BLOCK_SIZE) * BLOCK_SIZE;
    const roadZ = Math.round(point.z / BLOCK_SIZE) * BLOCK_SIZE;
    if (Math.abs(point.x - roadX) < roadWidth(roadX) / 2 + 0.6 || Math.abs(point.z - roadZ) < roadWidth(roadZ) / 2 + 0.6) continue;
    const key = Math.floor((x + WORLD_LIMIT) / CHUNK_SIZE);
    if (!groups.has(key)) {
      const group = new THREE.Group();
      groups.set(key, group);
      scene.add(group);
    }
    const lamp = createStreetLamp();
    lamp.position.set(point.x, 0.17, point.z);
    lamp.rotation.y = point.angle + (side < 0 ? -Math.PI / 2 : Math.PI / 2);
    groups.get(key).add(lamp);
    obstacles.push({ minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind: 'streetlight', cameraMaxY: lamp.position.y + STREET_LAMP_HEIGHT });
  }
  for (const group of groups.values()) batchStaticMeshes(group);
}
