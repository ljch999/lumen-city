import * as THREE from 'three';
import { WORLD_LIMIT, COAST_X, BLOCK_SIZE, STATION, RAIL_Z, RAIL_CROSSING_HALF_LENGTH, RAIL_CROSSING_FLAT_HALF_LENGTH, roadWidth, railCrossingHeight } from './districts.js';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const RAIL_POLE_HEIGHT = 7.1;

function instances(parent, material, items) {
  const mesh = new THREE.InstancedMesh(UNIT_BOX, material, items.length);
  const object = new THREE.Object3D();
  items.forEach(([x, y, z, width, height, depth], index) => {
    object.position.set(x, y, z);
    object.scale.set(width, height, depth);
    object.updateMatrix();
    mesh.setMatrixAt(index, object.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function ballastTexture() {
  const pixels = new Uint8Array(64 * 64 * 4);
  let value = 71;
  for (let i = 0; i < 64 * 64; i += 1) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    const gray = 145 + value % 75;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = gray;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, 64, 64, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 2);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function onStation(x) { return x >= STATION.minX && x <= STATION.maxX; }
function nearRoad(x, extra = 0) {
  const road = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE;
  return Math.abs(x - road) < roadWidth(road) / 2 + extra;
}

export function railGroundHeight(x, z) {
  if (x < -WORLD_LIMIT || x > COAST_X || onStation(x)) return null;
  const offset = Math.abs(z - RAIL_Z);
  if (Math.abs(offset - 0.7175) <= 0.06) return 0.33;
  const sleeper = -WORLD_LIMIT + 2 + Math.round((x + WORLD_LIMIT - 2) / 2.6) * 2.6;
  if (sleeper >= -WORLD_LIMIT + 2 && sleeper < COAST_X && !onStation(sleeper) && !nearRoad(sleeper, 0.3) && Math.abs(x - sleeper) <= 0.11 && offset <= 1.6) return 0.21;
  const block = -WORLD_LIMIT + Math.floor((x + WORLD_LIMIT) / BLOCK_SIZE) * BLOCK_SIZE;
  if (block >= COAST_X || onStation(block + BLOCK_SIZE / 2) || offset > 2.6) return null;
  const left = block + roadWidth(block) / 2;
  const right = Math.min(COAST_X, block + BLOCK_SIZE - roadWidth(block + BLOCK_SIZE) / 2);
  return x >= left && x <= right ? 0.07 : null;
}

function addCrossings(parent) {
  const vertices = [], indices = [];
  const offsets = [-RAIL_CROSSING_HALF_LENGTH, -RAIL_CROSSING_FLAT_HALF_LENGTH, RAIL_CROSSING_FLAT_HALF_LENGTH, RAIL_CROSSING_HALF_LENGTH];
  for (let road = -WORLD_LIMIT; road < COAST_X; road += BLOCK_SIZE) {
    if (railCrossingHeight(road, RAIL_Z) === null) continue;
    const left = Math.max(-WORLD_LIMIT, road - roadWidth(road) / 2);
    const right = Math.min(COAST_X, road + roadWidth(road) / 2);
    const start = vertices.length / 3;
    for (const offset of offsets) {
      const z = RAIL_Z + offset, y = railCrossingHeight(road, z);
      vertices.push(left, y, z, right, y, z);
    }
    for (let section = 0; section < offsets.length - 1; section += 1) {
      const i = start + section * 2;
      indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const crossing = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x293944, roughness: 0.95 }));
  crossing.name = 'railway road crossings';
  crossing.receiveShadow = true;
  parent.add(crossing);
}

export function addRailway(scene, obstacles) {
  const group = new THREE.Group();
  group.name = 'east-west railway';
  const ballast = [], sleepers = [], rails = [], poles = [], crossbars = [], cables = [];
  for (let x = -WORLD_LIMIT; x < COAST_X; x += BLOCK_SIZE) {
    const middle = x + BLOCK_SIZE / 2;
    if (onStation(middle)) continue;
    const left = x + roadWidth(x) / 2, right = Math.min(COAST_X, x + BLOCK_SIZE - roadWidth(x + BLOCK_SIZE) / 2);
    if (right > left) ballast.push([(left + right) / 2, 0.035, RAIL_Z, right - left, 0.07, 5.2]);
  }
  for (let x = -WORLD_LIMIT + 2; x < COAST_X; x += 2.6) {
    if (!onStation(x) && !nearRoad(x, 0.3)) sleepers.push([x, 0.13, RAIL_Z, 0.22, 0.16, 3.2]);
  }
  for (const [left, right] of [[-WORLD_LIMIT, STATION.minX + 5], [STATION.maxX - 5, COAST_X]]) {
    const length = right - left, middle = (left + right) / 2;
    for (const side of [-1, 1]) rails.push([middle, 0.27, RAIL_Z + side * 0.7175, length, 0.12, 0.12]);
    cables.push([middle, 7.0, RAIL_Z, length, 0.035, 0.035]);
  }
  for (let x = -WORLD_LIMIT + 17; x < COAST_X - 10; x += 30) {
    if (onStation(x) || nearRoad(x, 1.5)) continue;
    for (const side of [-1, 1]) {
      const z = RAIL_Z + side * 5.1;
      poles.push([x, RAIL_POLE_HEIGHT / 2, z, 0.22, RAIL_POLE_HEIGHT, 0.22]);
      obstacles.push({ minX: x - 0.18, maxX: x + 0.18, minZ: z - 0.18, maxZ: z + 0.18, kind: 'prop', flightMaxY: RAIL_POLE_HEIGHT });
    }
    crossbars.push([x, 7.1, RAIL_Z, 0.18, 0.18, 10.4]);
  }
  instances(group, new THREE.MeshStandardMaterial({ color: 0x8b8c80, map: ballastTexture(), roughness: 1 }), ballast);
  instances(group, new THREE.MeshStandardMaterial({ color: 0x60584e, roughness: 0.95 }), sleepers);
  const metal = new THREE.MeshStandardMaterial({ color: 0x849295, metalness: 0.65, roughness: 0.5 });
  instances(group, metal, rails);
  instances(group, metal, poles);
  instances(group, metal, crossbars);
  instances(group, new THREE.MeshStandardMaterial({ color: 0x4b5558, metalness: 0.55, roughness: 0.55 }), cables);
  addCrossings(group);
  scene.add(group);
}
