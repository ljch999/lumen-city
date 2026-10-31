import * as THREE from 'three';
import { COAST_X, WORLD_LIMIT } from './districts.js';

function section(start, end, count) {
  return Array.from({ length: count + 1 }, (_, index) => THREE.MathUtils.lerp(start, end, index / count));
}

export function createWorldOutskirts() {
  const xValues = [
    ...section(-4500, -WORLD_LIMIT, 38),
    ...section(-WORLD_LIMIT, COAST_X, 17).slice(1),
    ...section(COAST_X, 2200, 20).slice(1),
  ];
  const zValues = [
    ...section(-4500, -WORLD_LIMIT, 38),
    ...section(-WORLD_LIMIT, WORLD_LIMIT, 24).slice(1),
    ...section(WORLD_LIMIT, 4500, 38).slice(1),
  ];
  const positions = [], colors = [], indices = [], trees = [];
  const cityEdge = new THREE.Color(0x76877d), grass = new THREE.Color(0x526d58), highland = new THREE.Color(0x829183);
  const color = new THREE.Color();
  for (const z of zValues) for (const x of xValues) {
    const distance = Math.max(0, -WORLD_LIMIT - x, Math.abs(z) - WORLD_LIMIT);
    const fade = THREE.MathUtils.smoothstep(distance, 0, 550);
    const ridge = Math.max(0, Math.sin(x / 490 + z / 710) * Math.cos(z / 580 - x / 830));
    const hills = 14 + 23 * (1 + Math.sin(x / 360) * Math.cos(z / 510)) + 90 * ridge ** 3;
    const shoreline = COAST_X + fade * (180 + 75 * Math.sin(z / 380) + 35 * Math.sin(z / 145));
    const coast = THREE.MathUtils.smoothstep(shoreline - x, -70, 90);
    const dry = x <= COAST_X ? 1 : fade * coast;
    const height = THREE.MathUtils.lerp(-5, -0.026 + fade * hills, dry);
    positions.push(x, height, z);
    color.copy(cityEdge).lerp(grass, fade).lerp(highland, fade * ridge * 0.45);
    colors.push(color.r, color.g, color.b);
    const variation = Math.sin(x * 0.017 + z * 0.041) * Math.cos(x * 0.023 - z * 0.013);
    if (distance > 100 && distance < 2500 && x < shoreline - 100 && dry > 0.98 && variation > 0.16) {
      trees.push({ x, z, y: height, height: 10 + 8 * variation });
    }
  }
  const width = xValues.length;
  for (let row = 0; row < zValues.length - 1; row += 1) for (let column = 0; column < width - 1; column += 1) {
    const x = xValues[column], z0 = zValues[row], z1 = zValues[row + 1];
    if (x >= -WORLD_LIMIT && z0 >= -WORLD_LIMIT && z1 <= WORLD_LIMIT) continue;
    const a = row * width + column, b = a + 1, c = a + width, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  terrain.name = 'distant land beyond playable city';
  terrain.receiveShadow = true;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.42, 1, 5), new THREE.MeshStandardMaterial({ color: 0x51463b, roughness: 1 }), trees.length);
  const foliage = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({ color: 0x536e55, roughness: 1 }), trees.length);
  const object = new THREE.Object3D();
  trees.forEach(({ x, y, z, height }, index) => {
    object.position.set(x, y + height * 0.2, z); object.scale.set(1, height * 0.4, 1); object.updateMatrix();
    trunks.setMatrixAt(index, object.matrix);
    object.position.set(x, y + height * 0.62, z); object.scale.set(height * 0.2, height * 0.78, height * 0.2); object.updateMatrix();
    foliage.setMatrixAt(index, object.matrix);
  });
  trunks.instanceMatrix.needsUpdate = foliage.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.name = 'distant countryside';
  group.add(terrain, trunks, foliage);
  return group;
}
