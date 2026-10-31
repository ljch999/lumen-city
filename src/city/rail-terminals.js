import * as THREE from 'three';
import { COAST_X, RAIL_Z, WORLD_LIMIT } from './districts.js';

const WIDTH = 5;
const NEAR_TRACK = 1.64;
const STREET_EDGE = 5.45;
const FLOOR_HEIGHT = 1.5;
const BOX = new THREE.BoxGeometry(1, 1, 1);

function platformHeight(z) {
  return THREE.MathUtils.clamp(FLOOR_HEIGHT * (STREET_EDGE - z) / (STREET_EDGE - NEAR_TRACK), 0, FLOOR_HEIGHT);
}

function rampGeometry() {
  const half = WIDTH / 2, a = NEAR_TRACK, b = STREET_EDGE, y = FLOOR_HEIGHT;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -half, 0, b, half, 0, b, -half, y, a, half, y, a,
    -half, -0.04, b, half, -0.04, b, -half, -0.04, a, half, -0.04, a,
  ], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7, 0, 4, 1, 1, 4, 5, 2, 3, 6, 3, 7, 6, 0, 2, 4, 2, 6, 4, 1, 5, 3, 3, 5, 7]);
  geometry.computeVertexNormals();
  return geometry;
}

function labelTexture(english, chinese) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('铁路终点站牌无法创建：Canvas 2D 不可用');
  context.fillStyle = '#17343c';
  context.fillRect(0, 0, 1024, 256);
  context.fillStyle = '#7fe4db';
  context.fillRect(34, 28, 11, 200);
  context.fillStyle = '#dcefe9';
  context.font = '700 75px sans-serif';
  context.fillText(english, 72, 103);
  context.font = '500 48px sans-serif';
  context.fillText(`${chinese}  ·  LUMEN RAIL`, 74, 183);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function boxes(group, material, items) {
  const mesh = new THREE.InstancedMesh(BOX, material, items.length);
  const object = new THREE.Object3D();
  items.forEach(([x, y, z, width, height, depth], index) => {
    object.position.set(x, y, z);
    object.scale.set(width, height, depth);
    object.updateMatrix();
    mesh.setMatrixAt(index, object.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function terminal(scene, obstacles, doorX, trainX, english, chinese, materials, ramp) {
  const platform = {
    name: chinese,
    trainX,
    doorX,
    minX: doorX - WIDTH / 2,
    maxX: doorX + WIDTH / 2,
    minZ: RAIL_Z + NEAR_TRACK,
    maxZ: RAIL_Z + STREET_EDGE,
  };
  const conflict = obstacles.find((box) => box.kind !== 'vehicle' && box.kind !== 'player-vehicle' &&
    platform.minX < box.maxX && platform.maxX > box.minX && platform.minZ < box.maxZ && platform.maxZ > box.minZ);
  if (conflict) throw new Error(`${chinese}站台与既有 ${conflict.kind} 障碍物重叠`);
  const group = new THREE.Group();
  group.name = `${chinese} railway terminal`;
  group.position.set(doorX, 0, RAIL_Z);
  scene.add(group);
  const surface = new THREE.Mesh(ramp, materials.paving);
  surface.name = 'accessible terminal ramp';
  surface.receiveShadow = true;
  group.add(surface);

  const angle = Math.atan2(FLOOR_HEIGHT, STREET_EDGE - NEAR_TRACK);
  const safetyLine = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 0.2, 0.2), materials.yellow);
  safetyLine.rotation.x = -Math.PI / 2 + angle;
  safetyLine.position.set(0, platformHeight(1.94) + 0.015, 1.94);
  group.add(safetyLine);

  const posts = [], bases = [];
  for (const x of [-2.22, 2.22]) for (const z of [2.35, 4.88]) {
    const foot = platformHeight(z), height = 4.25 - foot;
    posts.push([x, foot + height / 2, z, 0.14, height, 0.14]);
    bases.push([x, foot + 0.09, z, 0.32, 0.18, 0.32]);
    obstacles.push({ minX: doorX + x - 0.16, maxX: doorX + x + 0.16, minZ: RAIL_Z + z - 0.16, maxZ: RAIL_Z + z + 0.16, kind: 'rail-terminal' });
  }
  const railPosts = [];
  const middle = (NEAR_TRACK + STREET_EDGE) / 2;
  const railLength = Math.hypot(STREET_EDGE - NEAR_TRACK, FLOOR_HEIGHT);
  for (const side of [-1, 1]) {
    const x = side * 2.45;
    for (const z of [1.8, 2.65, 3.55, 4.45, 5.3]) railPosts.push([x, platformHeight(z) + 0.51, z, 0.09, 1.02, 0.09]);
    for (const height of [0.52, 1.0]) {
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, railLength), materials.metal);
      handrail.position.set(x, platformHeight(middle) + height, middle);
      handrail.rotation.x = angle;
      group.add(handrail);
    }
    obstacles.push({ minX: doorX + x - 0.08, maxX: doorX + x + 0.08, minZ: RAIL_Z + 1.72, maxZ: RAIL_Z + STREET_EDGE, kind: 'rail-terminal' });
  }
  boxes(group, materials.frame, posts);
  boxes(group, materials.frame, railPosts);
  boxes(group, materials.metal, bases);
  boxes(group, materials.roof, [[0, 4.3, 3.63, 5.18, 0.16, 3.12]]);
  boxes(group, materials.frame, [
    [0, 4.41, 2.1, 5.15, 0.08, 0.12], [0, 4.41, 5.15, 5.15, 0.08, 0.12],
    [-2.5, 4.41, 3.63, 0.12, 0.08, 3.1], [2.5, 4.41, 3.63, 0.12, 0.08, 3.1],
    [0, 3.8, 4.95, 4.55, 0.67, 0.12],
  ]);
  boxes(group, materials.strip, [[0, 4.19, 2.8, 3.8, 0.035, 0.1], [0, 4.19, 4.22, 3.8, 0.035, 0.1]]);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 0.58), new THREE.MeshBasicMaterial({ map: labelTexture(english, chinese) }));
  label.position.set(0, 3.8, 5.02);
  group.add(label);
  const light = new THREE.PointLight(0xffe4b4, 0, 13, 2);
  light.position.set(0, 3.95, 3.6);
  light.name = `${chinese} terminal light`;
  group.add(light);
  return { ...platform, group, light };
}

export function createRailTerminals(scene, obstacles, trainHalfLength) {
  if (!scene?.isScene || !Array.isArray(obstacles) || !Number.isFinite(trainHalfLength) || trainHalfLength <= 0) {
    throw new Error('铁路终点站需要场景、障碍物与有效的列车长度');
  }
  const first = -WORLD_LIMIT + trainHalfLength + 6, last = COAST_X - trainHalfLength - 6;
  if (first >= last) throw new Error('铁路长度不足以设置列车终点站');
  const materials = {
    paving: new THREE.MeshStandardMaterial({ color: 0xb5c1bd, roughness: 0.9 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe5bb52, roughness: 0.8 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x2d454c, metalness: 0.55, roughness: 0.48 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xabbcb9, metalness: 0.6, roughness: 0.38 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x95b6b6, metalness: 0.25, roughness: 0.4 }),
    strip: new THREE.MeshStandardMaterial({ color: 0xe7f1e5, emissive: 0xffe8c2, emissiveIntensity: 0 }),
  };
  const ramp = rampGeometry();
  const platforms = [
    terminal(scene, obstacles, first + 6.9, first, 'WEST TERMINAL', '西城终点', materials, ramp),
    terminal(scene, obstacles, last + 6.9, last, 'EAST TERMINAL', '东城终点', materials, ramp),
  ];
  return {
    platforms,
    groundHeight(x, z) {
      if (!platforms.some((platform) => x >= platform.minX && x <= platform.maxX && z >= platform.minZ && z <= platform.maxZ)) return null;
      return platformHeight(z - RAIL_Z);
    },
    update(position, night) {
      materials.strip.emissiveIntensity = night;
      for (const platform of platforms) {
        const distance = Math.hypot(position.x - platform.doorX, position.z - RAIL_Z);
        platform.group.visible = distance < Math.min(WORLD_LIMIT * 2 * Math.SQRT2, 550 + Math.max(0, position.y) * 2);
        platform.light.visible = platform.group.visible && distance < 45 && night > 0.001;
        platform.light.intensity = 45 * night;
      }
    },
  };
}
