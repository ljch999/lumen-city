import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { ONE_LUMEN } from './one-lumen.js';
import { NORTH_HOUSE, northHouseSurface } from './north-house.js';
import { NORTH_SKY_PANELS, NORTH_SKY_LIGHTS, NORTH_SKY_CORRIDOR_FRAMES } from './north-house-sky.js';
import { CENTRAL_BUSINESS_OFFICE, businessOfficeWalkSurface } from './central-business-office.js';
import { BUSINESS_WORKSPACE, BUSINESS_FLOOR_PANELS, BUSINESS_FURNITURE } from './business-workspace.js';
import { PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';
import { flightPathMeetsMotion } from './dynamic-flight-collision.js';

const HALF = 1.0;
const EYE = 1.7, SPEED = 6, OPEN_SECONDS = 1.1;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1e3c43, roughness: 0.5, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaac3c1, roughness: 0.34, metalness: 0.68 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x96afaa, roughness: 0.76 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb4e8e0, transparent: true, opacity: 0.24, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xa4f3e6, emissive: 0x72d7c9, emissiveIntensity: 0.7 }),
};

function box(parent, material, name, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
  mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function liftSign(kind, deck) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建观景电梯标识：Canvas 2D 不可用');
  ctx.fillStyle = '#1d3d43'; ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#91e5d7'; ctx.fillRect(24, 24, 8, 145);
  ctx.fillStyle = '#f1f7ee'; ctx.font = 'bold 48px sans-serif'; ctx.fillText(kind === 'business' ? 'WORKSPACE' : kind === 'north' ? 'SKY LOUNGE' : 'SKY LINK', 55, 80);
  ctx.fillStyle = '#b8ded3'; ctx.font = '28px sans-serif'; ctx.fillText(`${Math.round(deck)} M  /  E  TO RIDE`, 56, 136);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.22 });
}
function makeDoors(parent, y, z, name) {
  const leaves = [];
  for (const side of [-1, 1]) {
    const leaf = box(parent, MAT.metal, name, side * 0.49, y + 1.5, z, 0.96, 3, 0.06);
    leaves.push({ leaf, side });
  }
  return (amount) => { for (const { leaf, side } of leaves) leaf.position.x = side * (0.49 + amount * 0.96); };
}

export function createOneLumenLift() { return createSkyLift(ONE_LUMEN, 'one'); }
export function createNorthHouseLift() { return createSkyLift(NORTH_HOUSE, 'north'); }
export function createBusinessLift() { return createSkyLift(CENTRAL_BUSINESS_OFFICE, 'business'); }

function createSkyLift(site, kind) {
  const north = kind === 'north', business = kind === 'business';
  const direction = north ? 1 : -1;
  const DECK = site.bridgeHeight;
  const FRONT = business ? BUSINESS_WORKSPACE.liftFront : -7.1, BACK = business ? BUSINESS_WORKSPACE.liftBack : -9.5;
  const midpoint = (FRONT + BACK) / 2;
  const group = new THREE.Group(); group.name = business ? 'Central exchange workspace lift' : north ? 'North House sky lounge lift' : 'One Lumen sky link lift';
  group.position.set(site.x, 0, site.z); group.rotation.y = north ? 0 : Math.PI;
  const sign = liftSign(kind, DECK);
  const volume = (x1, x2, z1, z2, minY, maxY, kind = 'building') => ({
    minX: site.x + Math.min(direction * x1, direction * x2), maxX: site.x + Math.max(direction * x1, direction * x2),
    minZ: site.z + Math.min(direction * z1, direction * z2), maxZ: site.z + Math.max(direction * z1, direction * z2),
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind,
  });
  for (const x of [-1.05, 1.05]) {
    box(group, MAT.glass, 'One Lumen lift shaft side glass', x, DECK / 2 + 1.5, (FRONT + BACK) / 2, 0.06, DECK + 3, FRONT - BACK);
    for (const z of [FRONT, BACK]) box(group, MAT.dark, 'One Lumen lift guide', x, DECK / 2 + 1.5, z, 0.12, DECK + 3, 0.12);
  }
  box(group, MAT.glass, 'One Lumen lift shaft back glass', 0, DECK / 2 + 1.5, BACK, 2.1, DECK + 3, 0.06);
  for (const y of [0, DECK]) {
    box(group, MAT.dark, 'One Lumen lift landing header', 0, y + 3.1, FRONT, 2.2, 0.2, 0.18);
    const sideSign = business && y === DECK;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(sideSign ? 1.25 : 1.9, sideSign ? 0.47 : 0.71), sign);
    label.name = 'One Lumen sky link sign'; label.position.set(sideSign ? 1.8 : 0, y + (sideSign ? 2.05 : 3.67), FRONT + 0.1); group.add(label);
  }
  const groundDoors = makeDoors(group, 0, FRONT + 0.015, 'One Lumen ground lift door');
  const deckDoors = makeDoors(group, DECK, FRONT + 0.015, 'One Lumen bridge lift door');
  const cabin = new THREE.Group(); cabin.name = 'One Lumen lift cabin'; group.add(cabin);
  box(cabin, MAT.floor, 'One Lumen lift cabin floor', 0, -0.05, (FRONT + BACK) / 2, 2, 0.1, FRONT - BACK);
  const roof = box(cabin, MAT.dark, 'One Lumen lift cabin ceiling', 0, 3.05, (FRONT + BACK) / 2, 2, 0.15, FRONT - BACK);
  roof.castShadow = true;
  box(cabin, MAT.light, 'One Lumen lift cabin light', 0, 2.96, midpoint, 1.5, 0.025, 1.6);
  for (const x of [-HALF, HALF]) box(cabin, MAT.glass, 'One Lumen cabin side glass', x, 1.55, midpoint, 0.07, 2.95, FRONT - BACK);
  box(cabin, MAT.glass, 'One Lumen cabin back glass', 0, 1.55, BACK, 2, 2.95, 0.07);
  box(cabin, MAT.metal, 'One Lumen cabin handrail', 0, 1.03, BACK + 0.08, 1.8, 0.08, 0.08);
  const cabinDoors = makeDoors(cabin, 0, FRONT - 0.055, 'One Lumen cabin lift door');
  const bridgeLight = new THREE.PointLight(0xc4fff5, 32, 15, 2);
  bridgeLight.name = 'One Lumen bridge light'; bridgeLight.position.set(0, business ? DECK + 2.2 : 24.4, business ? FRONT + 1.6 : -5.5); bridgeLight.visible = false; group.add(bridgeLight);
  if (kind !== 'one') group.traverse((object) => { object.name = object.name.replace('One Lumen', business ? 'Central exchange' : 'North House'); });
  let height = 0, destination = 0, openness = 1, phase = 'open', passenger = null;
  const local = (position) => ({ x: direction * (position.x - site.x), z: direction * (position.z - site.z) });
  const cabinAt = (y) => volume(-HALF, HALF, BACK, FRONT, y, y + 3.1, 'lift-moving');
  const floorAt = (feet) => Math.abs(feet) < 0.35 ? 0 : Math.abs(feet - DECK) < 0.35 ? DECK : null;
  const inside = (x, z) => Math.abs(x) <= HALF - PLAYER_RADIUS && z >= BACK + PLAYER_RADIUS && z <= FRONT - PLAYER_RADIUS - 0.18;
  const nearby = (x, z) => Math.abs(x) <= HALF + 0.8 && z >= BACK - 0.4 && z <= FRONT + 1.8;
  function updateDoors() {
    cabin.position.y = height;
    cabinDoors(openness); groundDoors(height === 0 ? openness : 0); deckDoors(height === DECK ? openness : 0);
  }
  function doorBlocked(player, pedestrians) {
    const door = volume(-HALF, HALF, FRONT - 0.12, FRONT + 0.12, height, height + 3.1);
    if (player.y - EYE < height + 3.1 && player.y + PLAYER_WALK_HEAD_ABOVE_EYE > height) {
      const x = THREE.MathUtils.clamp(player.x, door.minX, door.maxX), z = THREE.MathUtils.clamp(player.z, door.minZ, door.maxZ);
      if (Math.hypot(player.x - x, player.z - z) < PLAYER_RADIUS + 0.04) return true;
    }
    return height === 0 && pedestrians.some((item) => item.minX < door.maxX && item.maxX > door.minX && item.minZ < door.maxZ && item.maxZ > door.minZ);
  }
  updateDoors();
  return {
    group,
    get phase() { return phase; },
    get height() { return height; },
    get openness() { return openness; },
    movingFlightBox() { return phase === 'travel' ? cabinAt(height) : null; },
    interact(position) {
      const { x, z } = local(position);
      if (passenger === position) {
        if (phase === 'closing') { destination = height; phase = 'opening'; return { action: 'wait', message: '已取消发车，电梯正在开门' }; }
        if (phase === 'open') {
          destination = height === 0 ? DECK : 0; phase = 'closing';
          return { action: 'wait', message: destination ? (business ? '电梯前往共享办公层' : north ? '电梯前往高层休息室' : '电梯前往空中连廊') : (business ? '电梯返回商务大厅' : north ? '电梯返回住宅大堂' : '电梯返回展厅') };
        }
        return { action: 'wait', message: phase === 'travel' ? '电梯运行中' : '电梯正在开门' };
      }
      const floor = floorAt(position.y - EYE);
      if (floor === null || !nearby(x, z)) return null;
      if (phase === 'open' && height === floor) {
        if (!inside(x, z)) return { action: 'wait', message: '请走进电梯后按 E 前往另一层' };
        passenger = position; destination = floor === 0 ? DECK : 0; phase = 'closing';
        return { action: 'board', message: destination ? (business ? '电梯前往共享办公层' : north ? '电梯前往高层休息室' : '电梯前往空中连廊') : (business ? '电梯返回商务大厅' : north ? '电梯返回住宅大堂' : '电梯返回展厅') };
      }
      if (phase === 'open' && height !== floor) { destination = floor; phase = 'closing'; return { action: 'wait', message: '电梯正在前来，请等待开门' }; }
      return { action: 'wait', message: '电梯运行中，请等待开门' };
    },
    movePassenger(position, dx, dz, canExit) {
      if (position !== passenger) throw new Error('观景电梯乘客位置未注册');
      const start = local(position);
      const x = THREE.MathUtils.clamp(start.x + direction * dx, -HALF + PLAYER_RADIUS, HALF - PLAYER_RADIUS);
      const front = phase === 'open' ? FRONT + PLAYER_RADIUS + 0.05 : FRONT - PLAYER_RADIUS;
      let z = THREE.MathUtils.clamp(start.z + direction * dz, BACK + PLAYER_RADIUS, front);
      if (phase === 'open' && z > FRONT - PLAYER_RADIUS) {
        if (!canExit(site.x + direction * x, site.z + direction * (FRONT + PLAYER_RADIUS + 0.05), height)) z = FRONT - PLAYER_RADIUS;
        else if (z >= FRONT + PLAYER_RADIUS) {
          position.set(site.x + direction * x, height + EYE, site.z + direction * z); passenger = null; return true;
        }
      }
      position.x = site.x + direction * x; position.z = site.z + direction * z; return false;
    },
    update(delta, player, pedestrians, visual = player, flightPath) {
      if (phase === 'closing') {
        if (doorBlocked(player, pedestrians)) { destination = height; phase = 'opening'; }
        else { openness = Math.max(0, openness - delta / OPEN_SECONDS); if (openness === 0) phase = destination === height ? 'opening' : 'travel'; }
      } else if (phase === 'travel') {
        const previous = height;
        const next = height + Math.sign(destination - height) * Math.min(Math.abs(destination - height), SPEED * delta);
        if (passenger === player || !flightPath || next === height ||
            !flightPathMeetsMotion(flightPath, cabinAt(height), cabinAt(next), PLAYER_RADIUS, true, 0, 1, Math.abs(next - height) / (SPEED * delta))) height = next;
        if (passenger) passenger.y += height - previous;
        if (height === destination) phase = 'opening';
      } else if (phase === 'opening') {
        openness = Math.min(1, openness + delta / OPEN_SECONDS); if (openness === 1) phase = 'open';
      }
      bridgeLight.visible = visual.y > DECK - 5 && Math.hypot(visual.x - site.x, visual.z - site.z) < 24;
      updateDoors();
    },
    walkSurface(x, z, referenceFeet) {
      x = direction * (x - site.x); z = direction * (z - site.z);
      if (business) {
        const inShaft = Math.abs(x) <= BUSINESS_WORKSPACE.liftHalf && z >= BACK && z <= FRONT;
        const inRoom = Math.abs(x) <= 7.9 && Math.abs(z) <= 6.6;
        const inCabin = Math.abs(x) <= HALF && z >= BACK && z <= FRONT;
        if (inRoom && (!inShaft || inCabin && height === DECK) && referenceFeet + 0.2 >= DECK &&
          referenceFeet + EYE + PLAYER_WALK_HEAD_ABOVE_EYE <= BUSINESS_WORKSPACE.ceiling + 0.01) return DECK;
        return businessOfficeWalkSurface(x, z, referenceFeet);
      }
      const onBridge = Math.abs(x) <= (north ? 1.15 : HALF) && z >= FRONT && z <= 2.12;
      const onOverlook = north
        ? Math.abs(x) >= 1.15 && Math.abs(x) <= 8 && z >= -10 && z <= -5.62
        : Math.abs(x) >= HALF && Math.abs(x) <= 2.65 && z >= BACK && z <= -5.95;
      const inCabin = Math.abs(x) <= HALF && z >= BACK && z <= FRONT;
      const ceiling = onBridge || onOverlook ? 25.01 : DECK + 2.975;
      if ((onBridge || onOverlook || inCabin && height === DECK) && referenceFeet + 0.2 >= DECK &&
        referenceFeet + EYE + PLAYER_WALK_HEAD_ABOVE_EYE <= ceiling + 0.01) return DECK;
      return north ? northHouseSurface(x, z, referenceFeet) : referenceFeet + 0.2 >= site.ceiling ? null : 0;
    },
    layerObstacles() {
      const items = [
        volume(-1.08, -1.01, BACK, FRONT, 0, DECK + 3.1), volume(1.01, 1.08, BACK, FRONT, 0, DECK + 3.1),
        volume(-1.08, 1.08, BACK - 0.05, BACK + 0.05, 0, DECK + 3.1),
      ];
      items.push(...(business ? [
        ...BUSINESS_FLOOR_PANELS.map(([x1, x2, z1, z2]) => volume(x1, x2, z1, z2, DECK - 0.22, DECK)),
        volume(-7.9, 7.9, -6.6, 6.6, BUSINESS_WORKSPACE.ceiling, BUSINESS_WORKSPACE.ceiling + 0.18),
        volume(-8, -7.8, -6.81, 6.81, DECK, BUSINESS_WORKSPACE.ceiling), volume(7.8, 8, -6.81, 6.81, DECK, BUSINESS_WORKSPACE.ceiling),
        volume(-8, 8, -6.81, -6.5, DECK, BUSINESS_WORKSPACE.ceiling), volume(-8, 8, 6.5, 6.81, DECK, BUSINESS_WORKSPACE.ceiling),
        ...BUSINESS_FURNITURE.map(({ x, z, width, depth, height }) => volume(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2, DECK, DECK + height, 'landmark')),
      ] : north ? [
        ...NORTH_SKY_PANELS.flatMap(([x1, x2, z1, z2]) => [volume(x1, x2, z1, z2, DECK - 0.22, DECK), volume(x1, x2, z1, z2, 25.01, 25.19)]),
        ...[...NORTH_SKY_LIGHTS, ...NORTH_SKY_CORRIDOR_FRAMES].map(({ x, y, z, width, height, depth }) =>
          volume(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2, y - height / 2, y + height / 2)),
        volume(-1.7, 1.7, -2.2, 2.2, DECK - 0.22, DECK), volume(-1.7, 1.7, -2.2, 2.2, 25.01, 25.19),
        volume(-1.08, -1.01, -5.65, 2.12, DECK, DECK + 2.9), volume(1.01, 1.08, -5.65, 2.12, DECK, DECK + 2.9),
        volume(-1.08, 1.08, 2.06, 2.18, DECK, DECK + 2.9),
        volume(-8.1, -7.9, -10.1, -5.55, DECK - 0.02, DECK + 2.9), volume(7.9, 8.1, -10.1, -5.55, DECK - 0.02, DECK + 2.9),
        volume(-8.1, 8.1, -10.1, -9.9, DECK - 0.02, DECK + 2.9),
        volume(-8.1, -1.1, -5.75, -5.55, DECK - 0.02, DECK + 2.9), volume(1.1, 8.1, -5.75, -5.55, DECK - 0.02, DECK + 2.9),
        ...[-1, 1].flatMap((side) => [
          volume(Math.min(side * 3, side * 6), Math.max(side * 3, side * 6), -9.75, -8.8, DECK - 0.02, DECK + 1.3, 'landmark'),
          volume(Math.min(side * 3.95, side * 5.05), Math.max(side * 3.95, side * 5.05), -7.95, -7.15, DECK - 0.02, DECK + 0.65, 'landmark'),
          volume(Math.min(side * 7.86, side * 8.04), Math.max(side * 7.86, side * 8.04), -10.04, -9.86, 4.75, DECK),
        ]),
      ] : [
        volume(-1.08, -1.01, -5.95, 2.12, DECK, DECK + 2.9), volume(1.01, 1.08, -5.95, 2.12, DECK, DECK + 2.9),
        volume(-1.08, 1.08, 2.06, 2.18, DECK, DECK + 2.9),
        volume(-2.7, -2.6, BACK, -5.95, DECK, DECK + 1.3), volume(2.6, 2.7, BACK, -5.95, DECK, DECK + 1.3),
        volume(-2.7, -1.08, BACK - 0.05, BACK + 0.05, DECK, DECK + 1.2), volume(1.08, 2.7, BACK - 0.05, BACK + 0.05, DECK, DECK + 1.2),
        volume(-2.7, -1.08, -6, -5.9, DECK, DECK + 1.2), volume(1.08, 2.7, -6, -5.9, DECK, DECK + 1.2),
      ]));
      for (const floor of [0, DECK]) {
        if (height !== floor || openness < 0.98) items.push(volume(-HALF, HALF, FRONT - 0.09, FRONT + 0.09, floor, floor + 3.1));
        if (height !== floor) items.push(volume(-HALF, HALF, BACK, FRONT, floor, floor + 3.1, 'lift-empty-shaft'));
      }
      if (height > 0 && height < DECK) items.push(volume(-HALF, HALF, BACK, FRONT, height, height + 3.1, 'lift-moving'));
      return items;
    },
    cameraSlabs() {
      if (business) return [
        ...BUSINESS_FLOOR_PANELS.map(([x1, x2, z1, z2]) => volume(x1, x2, z1, z2, DECK - 0.22, DECK)),
        volume(-7.9, 7.9, -6.6, 6.6, BUSINESS_WORKSPACE.ceiling, BUSINESS_WORKSPACE.ceiling + 0.18),
      ];
      if (north) return [
        ...NORTH_SKY_PANELS.flatMap(([x1, x2, z1, z2]) => [volume(x1, x2, z1, z2, DECK - 0.22, DECK), volume(x1, x2, z1, z2, 25.01, 25.19)]),
        volume(-1.7, 1.7, -2.2, 2.2, DECK - 0.22, DECK), volume(-1.7, 1.7, -2.2, 2.2, 25.01, 25.19),
      ];
      return [volume(-1.1, 1.1, FRONT, 2.2, DECK - 0.22, DECK), volume(-1.1, 1.1, FRONT, 2.2, 25.0, 25.2),
        volume(-2.65, -1, BACK, -5.95, DECK - 0.22, DECK), volume(1, 2.65, BACK, -5.95, DECK - 0.22, DECK)];
    },
  };
}
