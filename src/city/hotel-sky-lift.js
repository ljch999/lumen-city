import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { flightPathMeetsMotion } from './dynamic-flight-collision.js';

export const HOTEL_LOBBY_HEIGHT = 0.09;
export const HOTEL_LOBBY_ROOF = 6.24;
export const HOTEL_SKY_HEIGHT = 46.6;
export const HOTEL_ROOF_HEIGHT = 51.25;
export const HOTEL_CROWN_HEIGHT = 55.27;
const EYE_HEIGHT = 1.7;
const LIFT_X = 2, LEFT = 0.8, RIGHT = 3.2, FRONT = -6.8, BACK = -9.0;
const ROOM_LEFT = -4.4, ROOM_RIGHT = 4.4, ROOM_BACK = -4.7, ROOM_FRONT = 3.7;
const DOOR_SECONDS = 1.1, LIFT_SPEED = 6.5;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT = {
  dark: new THREE.MeshStandardMaterial({ color: 0x263b3d, roughness: 0.57, metalness: 0.35 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xa18965, roughness: 0.4, metalness: 0.7 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc9c4b3, roughness: 0.76 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x80624f, roughness: 0.8 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x69817a, roughness: 0.93 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb9deda, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22 }),
  light: new THREE.MeshStandardMaterial({ color: 0xfbe5b8, emissive: 0xecc487, emissiveIntensity: 0.65 }),
};

function box(parent, material, name, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function signMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('酒店观景电梯无法创建指示牌：Canvas 2D 不可用');
  ctx.fillStyle = '#263b3d'; ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#cbb089'; ctx.fillRect(22, 22, 8, 148);
  ctx.fillStyle = '#f1eadc'; ctx.font = 'bold 46px sans-serif'; ctx.fillText('AURORA LOUNGE', 50, 78);
  ctx.fillStyle = '#d7cbb5'; ctx.font = '27px sans-serif'; ctx.fillText('E  /  CALL & RIDE', 52, 133);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 });
}

function batchFixed(group) {
  for (const material of Object.values(MAT)) {
    const parts = group.children.filter((object) => object.isMesh && object.geometry === BOX && object.material === material);
    if (parts.length < 2) continue;
    const batch = new THREE.InstancedMesh(BOX, material, parts.length);
    batch.name = 'hotel sky lounge fixed detail'; batch.receiveShadow = true;
    parts.forEach((part, index) => { part.updateMatrix(); batch.setMatrixAt(index, part.matrix); group.remove(part); });
    batch.instanceMatrix.needsUpdate = true; batch.computeBoundingSphere(); group.add(batch);
  }
}

function worldBox(centerX, centerZ, minX, maxX, minZ, maxZ, minY, maxY, kind = 'building') {
  return { minX: centerX + minX, maxX: centerX + maxX, minZ: centerZ + minZ, maxZ: centerZ + maxZ,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind };
}

export function hotelCanopySlabs(centerX, centerZ) {
  return [-1, 1].flatMap((side) => [
    worldBox(centerX, centerZ, -4.3, 4.3, Math.min(side * 9.18, side * 11.38), Math.max(side * 9.18, side * 11.38), 3.64, 3.9),
    worldBox(centerX, centerZ, Math.min(side * 10.225, side * 11.475), Math.max(side * 10.225, side * 11.475), -4.25, 4.25, 3.64, 3.9),
  ]);
}

export function hotelLayeredArea(x, z) {
  return Math.abs(x) <= 10.5 && Math.abs(z) <= 9.6;
}

export function createHotelSkyLift(centerX, centerZ) {
  const group = new THREE.Group();
  group.name = 'Aurora Hotel sky lounge and lift';
  group.position.set(centerX, 0, centerZ);
  const deck = HOTEL_SKY_HEIGHT, ground = HOTEL_LOBBY_HEIGHT;
  box(group, MAT.floor, 'hotel lounge floor', 0, deck - 0.09, (ROOM_BACK + ROOM_FRONT) / 2, ROOM_RIGHT - ROOM_LEFT, 0.18, ROOM_FRONT - ROOM_BACK);
  box(group, MAT.floor, 'hotel lounge entrance floor', LIFT_X, deck - 0.09, (FRONT + ROOM_BACK) / 2, RIGHT - LEFT, 0.18, ROOM_BACK - FRONT);
  for (const x of [-3.5, -1.75, 0, 1.75, 3.5]) box(group, MAT.bronze, 'hotel lounge floor seam', x, deck + 0.006, -0.5, 0.025, 0.012, 8.2);
  for (const z of [-3.7, -1.7, 0.3, 2.3]) box(group, MAT.bronze, 'hotel lounge floor seam', 0, deck + 0.006, z, 8.6, 0.012, 0.025);

  function glazing(x, z, width, depth) {
    box(group, MAT.glass, 'hotel lounge glazing', x, deck + 2.1, z, width, 4.2, depth);
    box(group, MAT.bronze, 'hotel lounge window rail', x, deck + 1.0, z, width, 0.08, depth);
    box(group, MAT.dark, 'hotel lounge window header', x, deck + 4.15, z, width, 0.15, depth);
  }
  glazing(ROOM_LEFT, -0.5, 0.1, 8.4); glazing(ROOM_RIGHT, -0.5, 0.1, 8.4);
  glazing(0, ROOM_FRONT, 8.8, 0.1);
  glazing((ROOM_LEFT + LEFT) / 2, ROOM_BACK, LEFT - ROOM_LEFT, 0.1);
  glazing((RIGHT + ROOM_RIGHT) / 2, ROOM_BACK, ROOM_RIGHT - RIGHT, 0.1);
  glazing(LEFT, (FRONT + ROOM_BACK) / 2, 0.1, ROOM_BACK - FRONT);
  glazing(RIGHT, (FRONT + ROOM_BACK) / 2, 0.1, ROOM_BACK - FRONT);
  for (const x of [-3.6, -1.8, 0, 1.8, 3.6]) for (const z of [ROOM_BACK, ROOM_FRONT]) {
    if (z === ROOM_BACK && x > LEFT && x < RIGHT) continue;
    box(group, MAT.bronze, 'hotel lounge window post', x, deck + 2.1, z, 0.08, 4.2, 0.1);
  }
  for (const x of [ROOM_LEFT, ROOM_RIGHT]) for (const z of [-3.6, -1.7, 0.2, 2.1]) box(group, MAT.bronze, 'hotel lounge window post', x, deck + 2.1, z, 0.1, 4.2, 0.08);
  box(group, MAT.fabric, 'hotel lounge sofa seat', -3.0, deck + 0.48, 0.4, 2.8, 0.22, 0.95);
  box(group, MAT.fabric, 'hotel lounge sofa back', -3.0, deck + 0.86, 0.82, 2.8, 0.68, 0.14);
  box(group, MAT.dark, 'hotel lounge sofa base', -3.0, deck + 0.22, 0.4, 2.4, 0.42, 0.7);
  box(group, MAT.wood, 'hotel lounge coffee table', 0, deck + 0.5, 1.2, 1.6, 0.12, 0.9);
  for (const x of [-0.62, 0.62]) box(group, MAT.bronze, 'hotel lounge coffee table legs', x, deck + 0.25, 1.2, 0.08, 0.5, 0.7);
  box(group, MAT.wood, 'hotel lounge drinks counter', 3.6, deck + 0.62, 1.35, 1.25, 1.2, 2.8);
  box(group, MAT.floor, 'hotel lounge counter top', 3.6, deck + 1.25, 1.35, 1.4, 0.08, 3.0);
  box(group, MAT.dark, 'hotel coffee machine', 3.83, deck + 1.53, 1.42, 0.55, 0.48, 0.55);
  box(group, MAT.bronze, 'hotel coffee machine trim', 3.83, deck + 1.78, 1.42, 0.57, 0.035, 0.57);
  for (const z of [1.25, 1.42, 1.59]) box(group, MAT.light, 'hotel coffee machine button', 3.54, deck + 1.66, z, 0.025, 0.045, 0.045);
  box(group, MAT.bronze, 'hotel coffee machine spout', 3.52, deck + 1.43, 1.42, 0.16, 0.08, 0.12);
  box(group, MAT.dark, 'hotel counter menu', 3.28, deck + 1.46, 0.15, 0.04, 0.34, 0.42);
  for (const y of [1.37, 1.45, 1.53]) box(group, MAT.bronze, 'hotel counter menu line', 3.25, deck + y, 0.15, 0.012, 0.018, 0.29);
  const cups = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.095, 0.07, 0.18, 12), MAT.floor, 2);
  cups.name = 'hotel coffee cups';
  const cupTransform = new THREE.Object3D();
  for (const [index, z] of [0.72, 2.06].entries()) {
    cupTransform.position.set(3.26, deck + 1.38, z); cupTransform.updateMatrix(); cups.setMatrixAt(index, cupTransform.matrix);
    for (const [x, y, width, height] of [[3.14, 1.38, 0.035, 0.10], [3.18, 1.43, 0.09, 0.025], [3.18, 1.33, 0.09, 0.025]]) {
      box(group, MAT.floor, 'hotel coffee cup handle', x, deck + y, z, width, height, 0.025);
    }
  }
  cups.instanceMatrix.needsUpdate = true; cups.computeBoundingSphere(); group.add(cups);
  box(group, MAT.wood, 'hotel counter plant pot', 3.83, deck + 1.41, 2.46, 0.28, 0.24, 0.28);
  for (const [x, z, tilt] of [[3.76, 2.46, 0.45], [3.9, 2.46, -0.45], [3.83, 2.39, 0.18], [3.83, 2.53, -0.18]]) {
    const leaf = box(group, MAT.fabric, 'hotel counter plant leaf', x, deck + 1.66, z, 0.07, 0.35, 0.07);
    leaf.rotation.z = tilt;
  }
  for (const x of [-3.5, 0, 3.5]) box(group, MAT.light, 'hotel lounge ceiling light', x, deck + 4.19, -0.7, 1.8, 0.035, 0.15);
  function roofGuard(width, back, front, floor) {
    for (const x of [-width, width]) {
      box(group, MAT.glass, 'hotel roof glass guard', x, floor + 0.53, (back + front) / 2, 0.1, 1.06, front - back);
      box(group, MAT.bronze, 'hotel roof handrail', x, floor + 1.09, (back + front) / 2, 0.12, 0.08, front - back);
    }
    for (const z of [back, front]) {
      box(group, MAT.glass, 'hotel roof glass guard', 0, floor + 0.53, z, width * 2, 1.06, 0.1);
      box(group, MAT.bronze, 'hotel roof handrail', 0, floor + 1.09, z, width * 2, 0.08, 0.12);
    }
  }
  roofGuard(5.2, -4.5, 3.1, HOTEL_ROOF_HEIGHT);
  roofGuard(5.5, -4.5, 3.1, HOTEL_CROWN_HEIGHT);
  const light = new THREE.PointLight(0xffddb0, 28, 13, 2);
  light.name = 'hotel sky lounge light'; light.position.set(0, deck + 3.7, -0.7); group.add(light);

  const sign = signMaterial();
  for (const y of [ground, deck]) {
    box(group, MAT.dark, 'hotel lift header', LIFT_X, y + 3.15, FRONT, 2.75, 0.22, 0.2);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.82), sign);
    label.position.set(LIFT_X, y + 3.6, FRONT + 0.12); group.add(label);
  }
  for (const x of [LEFT - 0.12, RIGHT + 0.12]) for (const z of [BACK, FRONT]) {
    box(group, MAT.bronze, 'hotel lift guide rail', x, (ground + deck) / 2 + 1.5, z, 0.14, deck - ground + 3, 0.14);
  }
  box(group, MAT.dark, 'hotel lift shaft roof', LIFT_X, deck + 3.35, (FRONT + BACK) / 2, RIGHT - LEFT, 0.16, FRONT - BACK);
  box(group, MAT.dark, 'hotel lift corridor roof', LIFT_X, deck + 4.2, (FRONT + ROOM_BACK) / 2, RIGHT - LEFT, 0.16, ROOM_BACK - FRONT);
  box(group, MAT.dark, 'hotel lift roof transom', LIFT_X, deck + 3.775, FRONT, RIGHT - LEFT, 0.69, 0.12);
  batchFixed(group);
  function makeDoors(parent, y, z, name) {
    const leaves = [-1, 1].map((side) => ({ side, mesh: box(parent, MAT.bronze, name, LIFT_X + side * 0.59, y + 1.5, z, 1.16, 3, 0.07) }));
    return (amount) => { for (const { side, mesh } of leaves) mesh.position.x = LIFT_X + side * (0.59 + amount * 1.15); };
  }
  const groundDoors = makeDoors(group, ground, FRONT + 0.02, 'hotel ground lift door');
  const deckDoors = makeDoors(group, deck, FRONT + 0.02, 'hotel lounge lift door');
  const cabin = new THREE.Group(); cabin.name = 'hotel lift cabin'; group.add(cabin);
  box(cabin, MAT.floor, 'hotel lift cabin floor', LIFT_X, -0.05, (FRONT + BACK) / 2, RIGHT - LEFT, 0.1, FRONT - BACK);
  box(cabin, MAT.dark, 'hotel lift cabin ceiling', LIFT_X, 3.06, (FRONT + BACK) / 2, RIGHT - LEFT, 0.15, FRONT - BACK);
  box(cabin, MAT.light, 'hotel lift cabin light', LIFT_X, 2.96, -7.9, 1.7, 0.025, 0.9);
  for (const x of [LEFT, RIGHT]) box(cabin, MAT.glass, 'hotel lift side glass', x, 1.55, -7.9, 0.07, 2.95, 2.2);
  box(cabin, MAT.glass, 'hotel lift back glass', LIFT_X, 1.55, BACK, 2.4, 2.95, 0.07);
  box(cabin, MAT.bronze, 'hotel lift back rail', LIFT_X, 1.03, BACK + 0.08, 2.2, 0.08, 0.08);
  const cabinDoors = makeDoors(cabin, 0, FRONT - 0.05, 'hotel cabin lift door');

  let height = ground, destination = ground, openness = 1, phase = 'open', passenger = null;
  const cabinAt = (y) => worldBox(centerX, centerZ, LEFT, RIGHT, BACK, FRONT, y, y + 3.1, 'lift-moving');
  const floorAt = (feet) => Math.abs(feet - ground) < 0.35 ? ground : Math.abs(feet - deck) < 0.35 ? deck : null;
  const insideCabin = (x, z) => x >= LEFT + PLAYER_RADIUS && x <= RIGHT - PLAYER_RADIUS && z >= BACK + PLAYER_RADIUS && z <= FRONT - PLAYER_RADIUS - 0.18;
  const nearby = (x, z) => x >= LEFT - 0.8 && x <= RIGHT + 0.8 && z >= BACK - 0.4 && z <= FRONT + 1.8;
  function syncDoors() {
    cabin.position.y = height;
    cabinDoors(openness);
    groundDoors(height === ground ? openness : 0);
    deckDoors(height === deck ? openness : 0);
  }
  function doorBlocked(player, pedestrians) {
    const minX = centerX + LEFT, maxX = centerX + RIGHT, minZ = centerZ + FRONT - 0.12, maxZ = centerZ + FRONT + 0.12;
    if (player.y - EYE_HEIGHT < height + 3.1 && player.y + 0.13 > height) {
      const x = THREE.MathUtils.clamp(player.x, minX, maxX), z = THREE.MathUtils.clamp(player.z, minZ, maxZ);
      if (Math.hypot(player.x - x, player.z - z) < PLAYER_RADIUS + 0.04) return true;
    }
    return height === ground && pedestrians.some((part) => part.minX < maxX && part.maxX > minX && part.minZ < maxZ && part.maxZ > minZ);
  }
  syncDoors();
  return {
    group,
    movingFlightBox() { return phase === 'travel' ? cabinAt(height) : null; },
    get phase() { return phase; },
    get height() { return height; },
    get openness() { return openness; },
    interact(position) {
      const x = position.x - centerX, z = position.z - centerZ;
      if (passenger === position) {
        if (phase === 'closing') { destination = height; phase = 'opening'; return { action: 'wait', message: '已取消发车，电梯正在开门' }; }
        if (phase === 'open') {
          destination = height === ground ? deck : ground; phase = 'closing';
          return { action: 'wait', message: destination === deck ? '电梯前往酒店观景厅' : '电梯返回酒店大厅' };
        }
        return { action: 'wait', message: phase === 'travel' ? '酒店电梯运行中' : '酒店电梯正在开门' };
      }
      const floor = floorAt(position.y - EYE_HEIGHT);
      if (floor === null || !nearby(x, z)) return null;
      if (phase === 'open' && height === floor) {
        if (!insideCabin(x, z)) return { action: 'wait', message: '请走进酒店电梯后按 E' };
        passenger = position; destination = floor === ground ? deck : ground; phase = 'closing';
        return { action: 'board', message: destination === deck ? '电梯前往酒店观景厅' : '电梯返回酒店大厅' };
      }
      if (phase === 'open' && height !== floor) { destination = floor; phase = 'closing'; return { action: 'wait', message: '酒店电梯正在前来' }; }
      return { action: 'wait', message: '酒店电梯运行中，请等待开门' };
    },
    movePassenger(position, dx, dz, canExit) {
      if (position !== passenger) throw new Error('酒店电梯乘客位置未注册');
      const x = THREE.MathUtils.clamp(position.x - centerX + dx, LEFT + PLAYER_RADIUS, RIGHT - PLAYER_RADIUS);
      const front = phase === 'open' ? FRONT + PLAYER_RADIUS + 0.05 : FRONT - PLAYER_RADIUS;
      let z = THREE.MathUtils.clamp(position.z - centerZ + dz, BACK + PLAYER_RADIUS, front);
      if (phase === 'open' && z > FRONT - PLAYER_RADIUS) {
        if (!canExit(centerX + x, centerZ + FRONT + PLAYER_RADIUS + 0.05, height)) z = FRONT - PLAYER_RADIUS;
        else if (z >= FRONT + PLAYER_RADIUS) {
          position.set(centerX + x, height + EYE_HEIGHT, centerZ + z); passenger = null; return true;
        }
      }
      position.x = centerX + x; position.z = centerZ + z; return false;
    },
    update(delta, player, pedestrians, viewPosition, flightPath) {
      group.visible = Math.hypot(viewPosition.x - centerX, Math.max(0, viewPosition.y - 25), viewPosition.z - centerZ) < 350;
      if (phase === 'closing') {
        if (doorBlocked(player, pedestrians)) { destination = height; phase = 'opening'; }
        else { openness = Math.max(0, openness - delta / DOOR_SECONDS); if (openness === 0) phase = destination === height ? 'opening' : 'travel'; }
      } else if (phase === 'travel') {
        const previous = height;
        const next = height + Math.sign(destination - height) * Math.min(Math.abs(destination - height), LIFT_SPEED * delta);
        if (passenger === player || !flightPath || next === height ||
            !flightPathMeetsMotion(flightPath, cabinAt(height), cabinAt(next), PLAYER_RADIUS, true, 0, 1, Math.abs(next - height) / (LIFT_SPEED * delta))) height = next;
        if (passenger) passenger.y += height - previous;
        if (height === destination) phase = 'opening';
      } else if (phase === 'opening') {
        openness = Math.min(1, openness + delta / DOOR_SECONDS); if (openness === 1) phase = 'open';
      }
      syncDoors();
    },
    walkSurface(x, z, referenceFeet) {
      x -= centerX; z -= centerZ;
      if (!hotelLayeredArea(x, z)) return null;
      const underCrown = (x / 7.55) ** 2 + ((z + 0.7) / 6.55) ** 2 <= 1;
      const underRoof = (x / 6.9) ** 2 + ((z + 0.7) / 5.9) ** 2 <= 1;
      if (underCrown && referenceFeet + 0.2 >= HOTEL_CROWN_HEIGHT) {
        return Math.abs(x) <= 5.5 && z >= -4.5 && z <= 3.1 ? HOTEL_CROWN_HEIGHT : null;
      }
      if (underRoof && referenceFeet + 0.2 >= HOTEL_ROOF_HEIGHT) {
        return Math.abs(x) <= 5.2 && z >= -4.5 && z <= 3.1 ? HOTEL_ROOF_HEIGHT : null;
      }
      const onRoom = x >= ROOM_LEFT && x <= ROOM_RIGHT && z >= ROOM_BACK && z <= ROOM_FRONT;
      const onCorridor = x >= LEFT && x <= RIGHT && z >= FRONT && z <= ROOM_BACK;
      const inCabin = x >= LEFT && x <= RIGHT && z >= BACK && z <= FRONT;
      if (onCorridor && referenceFeet + 0.2 >= deck + 4.28 || inCabin && referenceFeet + 0.2 >= deck + 3.43) return null;
      if ((onRoom || onCorridor || inCabin && height === deck) && referenceFeet + 0.2 >= deck) return deck;
      const terrace = (x / 9.25) ** 2 + ((z + 0.7) / 8.1) ** 2;
      if (referenceFeet + 0.2 >= 32.5 && terrace >= 0.82 && terrace <= 1.2) return null;
      if (referenceFeet + 0.2 >= HOTEL_LOBBY_ROOF) {
        const tower = (x / 8.75) ** 2 + ((z + 0.7) / 7.55) ** 2;
        if (!inCabin && tower > 1.2) return HOTEL_LOBBY_ROOF;
        return null;
      }
      return ground;
    },
    layerObstacles() {
      const out = [
        worldBox(centerX, centerZ, ROOM_LEFT - 0.05, ROOM_LEFT + 0.05, ROOM_BACK, ROOM_FRONT, deck, deck + 4.2),
        worldBox(centerX, centerZ, ROOM_RIGHT - 0.05, ROOM_RIGHT + 0.05, ROOM_BACK, ROOM_FRONT, deck, deck + 4.2),
        worldBox(centerX, centerZ, ROOM_LEFT, ROOM_RIGHT, ROOM_FRONT - 0.05, ROOM_FRONT + 0.05, deck, deck + 4.2),
        worldBox(centerX, centerZ, ROOM_LEFT, LEFT, ROOM_BACK - 0.05, ROOM_BACK + 0.05, deck, deck + 4.2),
        worldBox(centerX, centerZ, RIGHT, ROOM_RIGHT, ROOM_BACK - 0.05, ROOM_BACK + 0.05, deck, deck + 4.2),
        worldBox(centerX, centerZ, LEFT - 0.05, LEFT + 0.05, FRONT, ROOM_BACK, deck, deck + 4.2),
        worldBox(centerX, centerZ, RIGHT - 0.05, RIGHT + 0.05, FRONT, ROOM_BACK, deck, deck + 4.2),
        worldBox(centerX, centerZ, -4.4, -1.6, -0.1, 0.95, deck, deck + 1.25, 'landmark'),
        worldBox(centerX, centerZ, -0.8, 0.8, 0.75, 1.65, deck, deck + 0.9, 'landmark'),
        worldBox(centerX, centerZ, 2.9, 4.3, -0.15, 2.85, deck, deck + 1.4, 'landmark'),
      ];
      for (const [width, floor] of [[5.2, HOTEL_ROOF_HEIGHT], [5.5, HOTEL_CROWN_HEIGHT]]) {
        out.push(worldBox(centerX, centerZ, -width - 0.05, -width + 0.05, -4.5, 3.1, floor, floor + 1.14),
          worldBox(centerX, centerZ, width - 0.05, width + 0.05, -4.5, 3.1, floor, floor + 1.14),
          worldBox(centerX, centerZ, -width, width, -4.55, -4.45, floor, floor + 1.14),
          worldBox(centerX, centerZ, -width, width, 3.05, 3.15, floor, floor + 1.14));
      }
      out.push(worldBox(centerX, centerZ, -2.7, 2.7, -4.4, -1.0, HOTEL_ROOF_HEIGHT, 52.2, 'landmark'));
      for (const floor of [ground, deck]) {
        if (height !== floor || openness < 0.98) out.push(worldBox(centerX, centerZ, LEFT, RIGHT, FRONT - 0.09, FRONT + 0.09, floor, floor + 3.1));
        if (height !== floor) out.push(worldBox(centerX, centerZ, LEFT, RIGHT, BACK, FRONT, floor, floor + 3.1, 'lift-empty-shaft'));
        else out.push(worldBox(centerX, centerZ, LEFT - 0.05, LEFT + 0.05, BACK, FRONT, floor, floor + 3.1),
          worldBox(centerX, centerZ, RIGHT - 0.05, RIGHT + 0.05, BACK, FRONT, floor, floor + 3.1),
          worldBox(centerX, centerZ, LEFT, RIGHT, BACK - 0.05, BACK + 0.05, floor, floor + 3.1));
      }
      if (height > ground && height < deck) out.push(worldBox(centerX, centerZ, LEFT, RIGHT, BACK, FRONT, height, height + 3.1, 'lift-moving'));
      return out;
    },
    cameraSlabs() {
      return [
        ...hotelCanopySlabs(centerX, centerZ),
        { minX: centerX - 10.5, maxX: centerX + LEFT, minZ: centerZ - 9.6, maxZ: centerZ + 9.6, minY: 5.96, maxY: 6.24 },
        { minX: centerX + RIGHT, maxX: centerX + 10.5, minZ: centerZ - 9.6, maxZ: centerZ + 9.6, minY: 5.96, maxY: 6.24 },
        { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ + FRONT, maxZ: centerZ + 9.6, minY: 5.96, maxY: 6.24 },
        { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ - 9.6, maxZ: centerZ + BACK, minY: 5.96, maxY: 6.24 },
        { minX: centerX + ROOM_LEFT, maxX: centerX + ROOM_RIGHT, minZ: centerZ + ROOM_BACK, maxZ: centerZ + ROOM_FRONT, minY: deck - 0.18, maxY: deck },
        { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ + FRONT, maxZ: centerZ + ROOM_BACK, minY: deck - 0.18, maxY: deck },
        { minX: centerX + ROOM_LEFT, maxX: centerX + ROOM_RIGHT, minZ: centerZ + ROOM_BACK, maxZ: centerZ + ROOM_FRONT, minY: 50.71, maxY: 51.25 },
        { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ + BACK, maxZ: centerZ + FRONT, minY: deck + 3.27, maxY: deck + 3.43 },
        { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ + FRONT, maxZ: centerZ + ROOM_BACK, minY: deck + 4.12, maxY: deck + 4.28 },
        { minX: centerX - 5.5, maxX: centerX + 5.5, minZ: centerZ - 4.5, maxZ: centerZ + 3.1, minY: 55.05, maxY: HOTEL_CROWN_HEIGHT },
      ];
    },
  };
}
