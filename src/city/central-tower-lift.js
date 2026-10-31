import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { flightPathMeetsMotion } from './dynamic-flight-collision.js';

export const TOWER_DECK_HEIGHT = 53;
const EYE_HEIGHT = 1.7;
const LIFT_X = 2.9;
const LIFT_MIN_X = 1.7;
const LIFT_MAX_X = 4.1;
const LIFT_FRONT = -8.6;
const LIFT_BACK = -10.8;
const DECK_LEFT = -7.2;
const DECK_RIGHT = 7.2;
const DECK_FRONT = -4.8;
const OPEN_SECONDS = 1.1;
const LIFT_SPEED = 7;

const BOX = new THREE.BoxGeometry(1, 1, 1);
const TUBE = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const MAT = {
  dark: new THREE.MeshStandardMaterial({ color: 0x243c46, roughness: 0.53, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa3b8ba, roughness: 0.32, metalness: 0.72 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb1c3bf, roughness: 0.78 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8b725c, roughness: 0.82 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb4dfdb, transparent: true, opacity: 0.26, roughness: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xa0eee2, emissive: 0x73d5c7, emissiveIntensity: 0.7 }),
};

function makeBox(parent, material, name, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function beam(parent, from, to, thickness) {
  const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to);
  const axis = end.clone().sub(start);
  const mesh = new THREE.Mesh(TUBE, MAT.metal);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
  mesh.scale.set(thickness, axis.length(), thickness);
  parent.add(mesh);
}

function signMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('观景电梯无法创建指示牌：Canvas 2D 不可用');
  ctx.fillStyle = '#18353e'; ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#93e6d7'; ctx.fillRect(22, 22, 8, 148);
  ctx.fillStyle = '#e4f6f2'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('SKY DECK', 50, 78);
  ctx.fillStyle = '#a6d7ce'; ctx.font = '27px sans-serif'; ctx.fillText('E  /  CALL & RIDE', 52, 133);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.24, roughness: 0.72 });
}

function addSign(parent, material, y) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.82), material);
  sign.position.set(LIFT_X, y + 3.6, LIFT_FRONT + 0.11);
  parent.add(sign);
}

function batchFixedDetails(group) {
  for (const geometry of [BOX, TUBE]) for (const material of [MAT.dark, MAT.metal, MAT.wood]) {
    const parts = group.children.filter((object) => object.isMesh && object.geometry === geometry && object.material === material);
    if (parts.length < 2) continue;
    const batch = new THREE.InstancedMesh(geometry, material, parts.length);
    batch.name = 'scenic lift fixed detail';
    batch.receiveShadow = parts[0].receiveShadow;
    parts.forEach((part, index) => {
      part.updateMatrix();
      batch.setMatrixAt(index, part.matrix);
      group.remove(part);
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    group.add(batch);
  }
}

function makeDoors(parent, y, depth, name) {
  const leaves = [];
  for (const side of [-1, 1]) {
    const leaf = makeBox(parent, MAT.metal, name, LIFT_X + side * 0.59, y + 1.52, depth, 1.16, 3.04, 0.06);
    leaves.push({ leaf, side });
  }
  return (amount) => {
    for (const { leaf, side } of leaves) leaf.position.x = LIFT_X + side * (0.59 + amount * 1.15);
  };
}

function boxAt(centerX, centerZ, minX, maxX, minZ, maxZ, minY, maxY, kind = 'building') {
  return { minX: centerX + minX, maxX: centerX + maxX, minZ: centerZ + minZ, maxZ: centerZ + maxZ,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind };
}

export function centralTowerLayeredArea(x, z) {
  return x >= DECK_LEFT - 0.5 && x <= DECK_RIGHT + 0.5 && z >= LIFT_BACK - 0.4 && z <= DECK_FRONT + 0.5;
}

export function createCentralTowerLift(centerX, centerZ) {
  const group = new THREE.Group();
  group.name = 'Lumen Tower scenic lift and sky deck';
  group.position.set(centerX, 0, centerZ);
  const sign = signMaterial();
  const deck = TOWER_DECK_HEIGHT;
  makeBox(group, MAT.floor, 'sky deck floor', 0, deck - 0.1, (LIFT_FRONT + DECK_FRONT) / 2, DECK_RIGHT - DECK_LEFT, 0.2, DECK_FRONT - LIFT_FRONT);
  for (const x of [-6, -3, 0, 3, 6]) makeBox(group, MAT.metal, 'sky deck floor seam', x, deck + 0.006, -6.7, 0.025, 0.012, 3.76);
  for (const x of [-6.9, 6.9]) beam(group, [x * 0.55, 48.4, -4.5], [x, deck - 0.18, -8.4], 0.16);

  function rail(x, z, width, depth) {
    makeBox(group, MAT.glass, 'sky deck glass railing', x, deck + 0.54, z, width, 1.04, depth);
    makeBox(group, MAT.metal, 'sky deck handrail', x, deck + 1.1, z, width, 0.09, depth);
  }
  rail(0, DECK_FRONT, 14.4, 0.12);
  rail(DECK_LEFT, -6.7, 0.12, 3.8); rail(DECK_RIGHT, -6.7, 0.12, 3.8);
  rail((DECK_LEFT + LIFT_MIN_X) / 2, LIFT_FRONT, LIFT_MIN_X - DECK_LEFT, 0.12);
  rail((LIFT_MAX_X + DECK_RIGHT) / 2, LIFT_FRONT, DECK_RIGHT - LIFT_MAX_X, 0.12);
  for (const x of [-6.8, -5, -3, -1, 1, 4.5, 6.8]) for (const z of [LIFT_FRONT, DECK_FRONT]) {
    makeBox(group, MAT.dark, 'sky deck railing post', x, deck + 0.55, z, 0.08, 1.1, 0.08);
  }
  makeBox(group, MAT.wood, 'sky deck bench seat', -4.4, deck + 0.46, -5.55, 2.3, 0.15, 0.65);
  makeBox(group, MAT.wood, 'sky deck bench back', -4.4, deck + 0.84, -5.25, 2.3, 0.65, 0.12);
  for (const x of [-5.3, -3.5]) makeBox(group, MAT.dark, 'sky deck bench legs', x, deck + 0.22, -5.55, 0.12, 0.44, 0.55);
  for (const x of [LIFT_MIN_X - 0.13, LIFT_MAX_X + 0.13]) for (const z of [LIFT_FRONT - 0.15, LIFT_BACK]) {
    makeBox(group, MAT.dark, 'scenic lift guide rail', x, deck / 2 + 1.6, z, 0.14, deck + 3.2, 0.14);
  }
  for (const y of [0, deck]) {
    makeBox(group, MAT.dark, 'scenic lift landing header', LIFT_X, y + 3.18, LIFT_FRONT, 2.68, 0.18, 0.20);
    addSign(group, sign, y);
  }
  batchFixedDetails(group);
  const groundDoors = makeDoors(group, 0, LIFT_FRONT + 0.015, 'ground landing lift door');
  const deckDoors = makeDoors(group, deck, LIFT_FRONT + 0.015, 'deck landing lift door');
  const cabin = new THREE.Group();
  cabin.name = 'scenic lift cabin';
  group.add(cabin);
  makeBox(cabin, MAT.floor, 'lift cabin floor', LIFT_X, -0.05, (LIFT_FRONT + LIFT_BACK) / 2, 2.4, 0.1, LIFT_FRONT - LIFT_BACK);
  const roof = makeBox(cabin, MAT.dark, 'lift cabin ceiling', LIFT_X, 3.05, (LIFT_FRONT + LIFT_BACK) / 2, 2.4, 0.15, LIFT_FRONT - LIFT_BACK);
  roof.castShadow = true;
  makeBox(cabin, MAT.light, 'lift cabin ceiling light', LIFT_X, 2.96, -9.65, 1.7, 0.025, 0.9);
  for (const x of [LIFT_MIN_X, LIFT_MAX_X]) {
    makeBox(cabin, MAT.glass, 'lift cabin side glass', x, 1.55, -9.7, 0.07, 2.95, 2.2);
    for (const z of [LIFT_FRONT - 0.03, LIFT_BACK + 0.03]) makeBox(cabin, MAT.dark, 'lift cabin frame', x, 1.55, z, 0.12, 3.1, 0.12);
  }
  makeBox(cabin, MAT.glass, 'lift cabin back glass', LIFT_X, 1.55, LIFT_BACK, 2.4, 2.95, 0.07);
  makeBox(cabin, MAT.metal, 'lift cabin back rail', LIFT_X, 1.03, LIFT_BACK + 0.08, 2.2, 0.08, 0.08);
  const cabinDoors = makeDoors(cabin, 0, LIFT_FRONT - 0.055, 'cabin lift door');

  let height = 0, destination = 0, openness = 1, phase = 'open', passenger = null;
  const cabinAt = (y) => boxAt(centerX, centerZ, LIFT_MIN_X, LIFT_MAX_X, LIFT_BACK, LIFT_FRONT, y, y + 3.1, 'lift-moving');
  const floorAt = (feet) => Math.abs(feet) < 0.35 ? 0 : Math.abs(feet - deck) < 0.35 ? deck : null;
  const insideCabin = (x, z) => x >= LIFT_MIN_X + PLAYER_RADIUS && x <= LIFT_MAX_X - PLAYER_RADIUS &&
    z >= LIFT_BACK + PLAYER_RADIUS && z <= LIFT_FRONT - PLAYER_RADIUS - 0.18;
  function nearby(x, z) {
    return x >= LIFT_MIN_X - 0.8 && x <= LIFT_MAX_X + 0.8 && z >= LIFT_BACK - 0.4 && z <= LIFT_FRONT + 1.8;
  }
  function updateDoors() {
    cabin.position.y = height;
    cabinDoors(openness);
    groundDoors(height === 0 ? openness : 0);
    deckDoors(height === deck ? openness : 0);
  }
  function doorBlocked(player, pedestrians) {
    const minX = centerX + LIFT_MIN_X, maxX = centerX + LIFT_MAX_X;
    const minZ = centerZ + LIFT_FRONT - 0.12, maxZ = centerZ + LIFT_FRONT + 0.12;
    if (player.y - EYE_HEIGHT < height + 3.1 && player.y + 0.13 > height) {
      const x = THREE.MathUtils.clamp(player.x, minX, maxX), z = THREE.MathUtils.clamp(player.z, minZ, maxZ);
      if (Math.hypot(player.x - x, player.z - z) < PLAYER_RADIUS + 0.04) return true;
    }
    return height === 0 && pedestrians.some((box) => box.minX < maxX && box.maxX > minX && box.minZ < maxZ && box.maxZ > minZ);
  }
  updateDoors();

  return {
    group,
    movingFlightBox() { return phase === 'travel' ? cabinAt(height) : null; },
    get phase() { return phase; },
    get height() { return height; },
    get openness() { return openness; },
    interact(position) {
      const x = position.x - centerX, z = position.z - centerZ;
      if (passenger === position) {
        if (phase === 'closing') {
          destination = height;
          phase = 'opening';
          return { action: 'wait', message: '已取消发车，电梯正在开门' };
        }
        if (phase === 'open') {
          destination = height === 0 ? deck : 0;
          phase = 'closing';
          return { action: 'wait', message: destination ? '电梯前往观景平台' : '电梯返回大厅' };
        }
        return { action: 'wait', message: phase === 'travel' ? '电梯运行中' : '电梯正在开门' };
      }
      const floor = floorAt(position.y - EYE_HEIGHT);
      if (floor === null || !nearby(x, z)) return null;
      if (phase === 'open' && height === floor) {
        if (!insideCabin(x, z)) return { action: 'wait', message: '请走进电梯后按 E 前往另一层' };
        passenger = position;
        destination = floor === 0 ? deck : 0;
        phase = 'closing';
        return { action: 'board', message: destination ? '电梯前往观景平台' : '电梯返回大厅' };
      }
      if (phase === 'open' && height !== floor) {
        destination = floor;
        phase = 'closing';
        return { action: 'wait', message: '电梯正在前来，请等待开门' };
      }
      return { action: 'wait', message: '电梯运行中，请等待开门' };
    },
    movePassenger(position, dx, dz, canExit) {
      if (position !== passenger) throw new Error('观景电梯乘客位置未注册');
      const x = THREE.MathUtils.clamp(position.x - centerX + dx, LIFT_MIN_X + PLAYER_RADIUS, LIFT_MAX_X - PLAYER_RADIUS);
      const front = phase === 'open' ? LIFT_FRONT + PLAYER_RADIUS + 0.05 : LIFT_FRONT - PLAYER_RADIUS;
      let z = THREE.MathUtils.clamp(position.z - centerZ + dz, LIFT_BACK + PLAYER_RADIUS, front);
      if (phase === 'open' && z > LIFT_FRONT - PLAYER_RADIUS) {
        if (!canExit(centerX + x, centerZ + LIFT_FRONT + PLAYER_RADIUS + 0.05, height)) z = LIFT_FRONT - PLAYER_RADIUS;
        else if (z >= LIFT_FRONT + PLAYER_RADIUS) {
          position.set(centerX + x, height + EYE_HEIGHT, centerZ + z);
          passenger = null;
          return true;
        }
      }
      position.x = centerX + x;
      position.z = centerZ + z;
      return false;
    },
    update(delta, player, pedestrians, flightPath) {
      if (phase === 'closing') {
        if (doorBlocked(player, pedestrians)) {
          destination = height;
          phase = 'opening';
        } else {
          openness = Math.max(0, openness - delta / OPEN_SECONDS);
          if (openness === 0) phase = destination === height ? 'opening' : 'travel';
        }
      } else if (phase === 'travel') {
        const previous = height;
        const next = height + Math.sign(destination - height) * Math.min(Math.abs(destination - height), LIFT_SPEED * delta);
        if (passenger === player || !flightPath || next === height ||
            !flightPathMeetsMotion(flightPath, cabinAt(height), cabinAt(next), PLAYER_RADIUS, true, 0, 1, Math.abs(next - height) / (LIFT_SPEED * delta))) height = next;
        if (passenger) passenger.y += height - previous;
        if (height === destination) phase = 'opening';
      } else if (phase === 'opening') {
        openness = Math.min(1, openness + delta / OPEN_SECONDS);
        if (openness === 1) phase = 'open';
      }
      updateDoors();
    },
    walkSurface(x, z, referenceFeet) {
      x -= centerX; z -= centerZ;
      if (!centralTowerLayeredArea(x, z)) return null;
      const onDeck = x >= DECK_LEFT && x <= DECK_RIGHT && z >= LIFT_FRONT && z <= DECK_FRONT;
      const inCabin = x >= LIFT_MIN_X && x <= LIFT_MAX_X && z >= LIFT_BACK && z <= LIFT_FRONT;
      if ((onDeck || inCabin && height === deck) && referenceFeet + 0.2 >= deck) return deck;
      return 0;
    },
    layerObstacles() {
      const obstacles = [
        boxAt(centerX, centerZ, DECK_LEFT, DECK_RIGHT, DECK_FRONT - 0.06, DECK_FRONT + 0.06, deck, deck + 1.15),
        boxAt(centerX, centerZ, DECK_LEFT - 0.06, DECK_LEFT + 0.06, LIFT_FRONT, DECK_FRONT, deck, deck + 1.15),
        boxAt(centerX, centerZ, DECK_RIGHT - 0.06, DECK_RIGHT + 0.06, LIFT_FRONT, DECK_FRONT, deck, deck + 1.15),
        boxAt(centerX, centerZ, DECK_LEFT, LIFT_MIN_X, LIFT_FRONT - 0.06, LIFT_FRONT + 0.06, deck, deck + 1.15),
        boxAt(centerX, centerZ, LIFT_MAX_X, DECK_RIGHT, LIFT_FRONT - 0.06, LIFT_FRONT + 0.06, deck, deck + 1.15),
        boxAt(centerX, centerZ, -5.55, -3.25, -5.9, -5.15, deck, deck + 1.2, 'landmark'),
      ];
      for (const floor of [0, deck]) {
        if (height !== floor || openness < 0.98) {
          obstacles.push(boxAt(centerX, centerZ, LIFT_MIN_X, LIFT_MAX_X, LIFT_FRONT - 0.09, LIFT_FRONT + 0.09, floor, floor + 3.1));
        }
        if (height !== floor) {
          obstacles.push(boxAt(centerX, centerZ, LIFT_MIN_X, LIFT_MAX_X, LIFT_BACK, LIFT_FRONT, floor, floor + 3.1, 'lift-empty-shaft'));
        }
        if (height === floor) {
          obstacles.push(boxAt(centerX, centerZ, LIFT_MIN_X - 0.05, LIFT_MIN_X + 0.05, LIFT_BACK, LIFT_FRONT, floor, floor + 3.1),
            boxAt(centerX, centerZ, LIFT_MAX_X - 0.05, LIFT_MAX_X + 0.05, LIFT_BACK, LIFT_FRONT, floor, floor + 3.1),
            boxAt(centerX, centerZ, LIFT_MIN_X, LIFT_MAX_X, LIFT_BACK - 0.05, LIFT_BACK + 0.05, floor, floor + 3.1));
        }
      }
      if (height > 0 && height < deck) {
        obstacles.push(boxAt(centerX, centerZ, LIFT_MIN_X, LIFT_MAX_X, LIFT_BACK, LIFT_FRONT, height, height + 3.1, 'lift-moving'));
      }
      return obstacles;
    },
    cameraSlabs() {
      return [{ minX: centerX + DECK_LEFT, maxX: centerX + DECK_RIGHT, minZ: centerZ + LIFT_FRONT, maxZ: centerZ + DECK_FRONT,
        minY: deck - 0.2, maxY: deck }];
    },
  };
}
