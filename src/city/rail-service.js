import * as THREE from 'three';
import { WORLD_LIMIT, COAST_X, RAIL_Z } from './districts.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE, TRAIN_FLIGHT_RADIUS } from './flight-train-collision.js';
import { isWalkable } from './navigation.js';
import { flightPathMeetsMotion } from './dynamic-flight-collision.js';

const SPEED = 14;
const ACCELERATION = 1.8;
const BRAKING = 4;
const CLEARANCE = 1.25;
const STATION_DWELL = 9;
const END_DWELL = 3;
const REVERSE_AFTER = 8;
const CAR_CENTERS = [-38.7, -12.9, 12.9, 38.7];
const DOOR_OFFSETS = [-6, 6];
const CABIN_FLOOR = 1.5;
const DOOR_TIME = 0.7;

export function createRailService(scene, model, { stationX, stationZ, fixedAt, vehicles, pedestrians, registerObstacle }) {
  if (!model.group?.isGroup || model.colliders.length !== 1 || !Number.isFinite(stationX) || !Number.isFinite(stationZ) ||
      typeof model.setDoors !== 'function' || typeof fixedAt !== 'function' || !Array.isArray(vehicles) || !Array.isArray(pedestrians) || typeof registerObstacle !== 'function') {
    throw new Error('城市列车需要有效的模型、站点和动态碰撞数据');
  }
  const collider = model.colliders[0];
  const halfLength = Math.max(Math.abs(collider.minX), Math.abs(collider.maxX));
  const minZ = stationZ + collider.minZ - 0.1, maxZ = stationZ + collider.maxZ + 0.1;
  if (![halfLength, minZ, maxZ].every(Number.isFinite) || halfLength <= 0 || Math.abs((minZ + maxZ) / 2 - RAIL_Z) > 0.1) {
    throw new Error('城市列车碰撞体与铁路不匹配');
  }
  const first = -WORLD_LIMIT + halfLength + 6, last = COAST_X - halfLength - 6;
  const modelBounds = new THREE.Box3().setFromObject(model.group);
  const obstacle = { minX: stationX - halfLength, maxX: stationX + halfLength, minY: modelBounds.min.y, maxY: modelBounds.max.y, minZ, maxZ, kind: 'vehicle', role: 'train' };
  const wheels = model.group.getObjectByName('train wheels');
  if (!wheels?.isInstancedMesh) throw new Error('城市列车模型缺少可旋转车轮');
  const cabinLights = model.group.children.filter((object) => object.isPointLight);
  const wheelMatrices = Array.from({ length: wheels.count }, (_, index) => {
    const matrix = new THREE.Matrix4();
    wheels.getMatrixAt(index, matrix);
    return matrix;
  });
  const rotation = new THREE.Matrix4(), transform = new THREE.Matrix4();
  let x = stationX, direction = 1, speed = 0, dwell = STATION_DWELL, blocked = 0, wheelAngle = 0, renderedWheelAngle = 0;
  let doors = 0, passenger = null;
  model.group.position.set(x, 0, stationZ);
  scene.add(model.group);
  registerObstacle(obstacle);

  function atStop() {
    return Math.abs(x - stationX) < 0.001 || Math.abs(x - first) < 0.001 || Math.abs(x - last) < 0.001;
  }
  function atTerminus() { return Math.abs(x - first) < 0.001 || Math.abs(x - last) < 0.001; }
  function nearestDoor(worldX) {
    let nearest = null;
    CAR_CENTERS.forEach((center) => {
      for (const offset of DOOR_OFFSETS) {
        const doorX = x + center + offset, distance = Math.abs(worldX - doorX);
        if (!nearest || distance < nearest.distance) nearest = { x: doorX, distance };
      }
    });
    return nearest;
  }
  function clearDoorPath(from, to, obstaclesAt, limit) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2));
    for (let i = 0; i <= steps; i += 1) {
      const px = from.x + (to.x - from.x) * i / steps, pz = from.z + (to.z - from.z) * i / steps;
      if (!isWalkable(px, pz, obstaclesAt(px, pz).filter((box) => box !== obstacle), limit)) return false;
    }
    return true;
  }

  function advance(step, player, flightPath, startTime, endTime) {
    if (dwell > 0) {
      dwell = Math.max(0, dwell - step);
      const opening = atStop() && dwell > DOOR_TIME;
      doors = THREE.MathUtils.clamp(doors + (opening ? 1 : -1) * step / DOOR_TIME, 0, 1);
      return;
    }
    const front = x + direction * halfLength;
    let nearest = Infinity;
    const inspect = (box) => {
      if (box === obstacle || box.maxZ <= minZ || box.minZ >= maxZ) return;
      const distance = direction > 0 ? box.minX - front : front - box.maxX;
      if (direction > 0 ? box.maxX <= x - halfLength : box.minX >= x + halfLength) return;
      nearest = Math.min(nearest, Math.max(0, distance));
    };
    for (const box of fixedAt(x, RAIL_Z, halfLength + 45)) inspect(box);
    for (const box of vehicles) inspect(box);
    for (const box of pedestrians) inspect(box);
    if (player !== passenger && player.y + PLAYER_HEAD_ABOVE_EYE >= obstacle.minY && player.y - PLAYER_EYE_HEIGHT <= obstacle.maxY) inspect({ minX: player.x - 0.5, maxX: player.x + 0.5, minZ: player.z - 0.5, maxZ: player.z + 0.5 });

    const available = Math.max(0, nearest - CLEARANCE);
    const stationDistance = (stationX - x) * direction;
    const endDistance = direction > 0 ? last - x : x - first;
    const nextStop = stationDistance > 0.001 ? Math.min(endDistance, stationDistance) : endDistance;
    const target = Math.min(SPEED, Math.sqrt(2 * BRAKING * available), Math.sqrt(2 * BRAKING * nextStop));
    speed = Math.min(target, speed + ACCELERATION * step);
    let distance = Math.min(speed * step, available);
    let next = x + direction * distance;
    const reachesStation = direction > 0 ? x < stationX && next >= stationX : x > stationX && next <= stationX;
    const reachesEnd = next <= first || next >= last;
    if (reachesStation) next = stationX;
    else if (reachesEnd) next = Math.max(first, Math.min(last, next));
    let blockedByFlight = false;
    if (flightPath && player !== passenger && next !== x) {
      const shifted = { ...obstacle, minX: obstacle.minX + next - x, maxX: obstacle.maxX + next - x };
      blockedByFlight = flightPathMeetsMotion(flightPath, obstacle, shifted, TRAIN_FLIGHT_RADIUS, false,
        startTime, endTime, Math.abs(next - x) / (speed * step));
    }
    if (blockedByFlight) {
      next = x; speed = 0;
    } else if (reachesStation) {
      speed = 0;
      dwell = passenger ? 16 : STATION_DWELL;
    } else if (reachesEnd) {
      direction *= -1;
      speed = 0;
      dwell = passenger ? 16 : END_DWELL;
    }
    const movement = next - x;
    distance = Math.abs(movement);
    wheelAngle = (wheelAngle - movement / 0.5) % (Math.PI * 2);
    x = next;
    model.group.position.x = x;
    obstacle.minX = x - halfLength;
    obstacle.maxX = x + halfLength;
    blocked = distance < 0.0001 && !dwell ? blocked + step : 0;
    if (blocked >= REVERSE_AFTER) {
      direction *= -1;
      speed = 0;
      dwell = END_DWELL;
      blocked = 0;
    }
  }

  return {
    get stopName() {
      if (!dwell || !atStop()) return null;
      if (Math.abs(x - stationX) < 0.001) return '中央车站';
      return x < stationX ? '西城终点' : '东岸终点';
    },
    get nextStop() {
      if ((stationX - x) * direction > 0.001) return '中央车站';
      return direction > 0 ? '东岸终点' : '西城终点';
    },
    get doorsOpen() { return atStop() && dwell > DOOR_TIME && doors >= 0.95; },
    tryBoard(position, obstaclesAt, limit) {
      const distanceFromTrack = Math.abs(position.z - RAIL_Z);
      if (Math.abs(position.x - x) > halfLength || distanceFromTrack < 1.9 || distanceFromTrack > 3.6) return null;
      if (position.z < RAIL_Z) return { ok: false, reason: '请从站台一侧上车' };
      if (!atStop() || dwell <= DOOR_TIME || doors < 0.95) return { ok: false, reason: '请等列车停稳、车门打开后上车' };
      const door = nearestDoor(position.x);
      if (door.distance > 1.1) return { ok: false, reason: '请走到列车车门附近' };
      if (atTerminus() && Math.abs(door.x - (x + 6.9)) > 0.1) return { ok: false, reason: '终点站台位于车厢中部的车门旁' };
      const side = Math.sign(position.z - RAIL_Z);
      if (!clearDoorPath(position, { x: door.x, z: RAIL_Z + side * 1.2 }, obstaclesAt, limit)) return { ok: false, reason: '列车车门前的通道被阻挡' };
      passenger = position;
      position.set(door.x, CABIN_FLOOR + PLAYER_EYE_HEIGHT, RAIL_Z);
      return { ok: true };
    },
    movePassenger(position, dx, dz) {
      if (position !== passenger) throw new Error('列车乘客位置未注册');
      position.x = THREE.MathUtils.clamp(position.x + dx, x - 50.8, x + 50.8);
      position.z = THREE.MathUtils.clamp(position.z + dz, RAIL_Z - 0.4, RAIL_Z + 0.4);
    },
    tryExit(position, groundAt, obstaclesAt, limit) {
      if (position !== passenger) throw new Error('列车乘客位置未注册');
      if (!atStop() || dwell <= DOOR_TIME || doors < 0.95) return { ok: false, reason: '请等列车停稳、车门打开后下车' };
      const door = nearestDoor(position.x);
      if (door.distance > 1.1) return { ok: false, reason: '请走到列车车门附近' };
      if (atTerminus() && Math.abs(door.x - (x + 6.9)) > 0.1) return { ok: false, reason: '终点站台位于车厢中部的车门旁' };
      const z = RAIL_Z + 3.2, y = groundAt(door.x, z);
      if (y === null || !isWalkable(door.x, z, obstaclesAt(door.x, z), limit) ||
          !clearDoorPath({ x: door.x, z: RAIL_Z + 1.2 }, { x: door.x, z }, obstaclesAt, limit)) {
        return { ok: false, reason: '车门附近没有安全的下车位置' };
      }
      passenger = null;
      position.set(door.x, y + PLAYER_EYE_HEIGHT, z);
      return { ok: true };
    },
    update(delta, player, viewer = player, flightPath) {
      const previousX = x;
      const steps = Math.max(1, Math.ceil(delta / 0.05)), step = delta / steps;
      for (let i = 0; i < steps; i += 1) advance(step, player, flightPath, i / steps, (i + 1) / steps);
      if (passenger) passenger.x += x - previousX;
      model.setDoors(doors, atTerminus(), true);
      const distance = Math.max(0, Math.abs(viewer.x - x) - halfLength);
      model.group.visible = Math.hypot(distance, viewer.z - RAIL_Z) < Math.min(WORLD_LIMIT * 2 * Math.SQRT2, 550 + Math.max(0, viewer.y) * 2);
      for (const light of cabinLights) {
        light.visible = model.group.visible && Math.hypot(viewer.x - x - light.position.x, viewer.y - light.position.y, viewer.z - stationZ - light.position.z) < 20;
      }
      if (model.group.visible && renderedWheelAngle !== wheelAngle) {
        rotation.makeRotationY(wheelAngle);
        wheelMatrices.forEach((matrix, index) => wheels.setMatrixAt(index, transform.multiplyMatrices(matrix, rotation)));
        wheels.instanceMatrix.needsUpdate = true;
        renderedWheelAngle = wheelAngle;
      }
    },
  };
}
