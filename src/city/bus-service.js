import * as THREE from 'three';
import { BUS_AXLES, BUS_WHEEL_RADIUS, createBusModel } from './bus-model.js';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { isWalkable } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const ROAD = 135;
const HALF_WIDTH = 1.55;
const HALF_LENGTH = 5.65;
const CRUISE = 6.5;
const BRAKING = 4;
const STOP_SECONDS = 8;
const LANE_OFFSET = 3.4;
const CURB_OFFSET = 6.35;
const DOORS = [-3.4, 1.4];
const DOOR_SECONDS = 0.7;
const EXCHANGE_BUFFER = 3;
const FLOOR_HEIGHT = 1.35;
const WHEELBASE = BUS_AXLES.rear - BUS_AXLES.front;

function bounds(x, z) {
  return { minX: x - HALF_WIDTH, maxX: x + HALF_WIDTH, minZ: z - HALF_LENGTH, maxZ: z + HALF_LENGTH };
}

function overlap(a, b, margin = 0) {
  return a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
}

function nearPlayer(box, player, margin) {
  const x = Math.max(box.minX, Math.min(player.x, box.maxX));
  const z = Math.max(box.minZ, Math.min(player.z, box.maxZ));
  return player.y <= 5 && Math.hypot(player.x - x, player.z - z) < margin;
}

function prepareFade(group) {
  const uniform = { value: 1, lamps: {} }, materials = new Map();
  group.traverse((part) => {
    if (!part.isMesh) return;
    if (!materials.has(part.material)) {
      const material = part.material.clone();
      material.onBeforeCompile = (shader) => {
        shader.uniforms.busFade = uniform;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float busFade;')
          .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
            if (busFade < 0.999) {
              vec2 p = mod(floor(gl_FragCoord.xy), 4.0);
              float threshold = (mod(p.x, 2.0) * 8.0 + mod(p.y, 2.0) * 4.0 +
                mod(floor(p.x / 2.0) + floor(p.y / 2.0), 2.0) * 2.0 + floor(p.y / 2.0) + 0.5) / 16.0;
              if (busFade < threshold) discard;
            }`);
      };
      material.customProgramCacheKey = () => 'city-bus-fade';
      materials.set(part.material, material);
    }
    part.material = materials.get(part.material);
    if (part.material.userData.busLamp) uniform.lamps[part.material.userData.busLamp] = part.material;
  });
  return uniform;
}

export function createBusService(scene, { traffic, stops, obstaclesAt, pedestrians, groundHeight }) {
  if (!scene?.isScene || !traffic || !Array.isArray(traffic.vehicles) || !Array.isArray(stops) ||
      typeof obstaclesAt !== 'function' || !Array.isArray(pedestrians) || typeof groundHeight !== 'function') {
    throw new Error('公交服务需要车流、站点、地面和碰撞数据');
  }
  function clear(car, box, player = null) {
    const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
    if (player && car.passenger !== player && nearPlayer(box, player, 0.8)) return false;
    if (obstaclesAt(x, z).some((other) => other !== car.obstacle && overlap(box, other, other.kind === 'vehicle' || other.kind === 'player-vehicle' ? 1 : 0.1))) return false;
    if (pedestrians.some((other) => overlap(box, other, 0.25))) return false;
    return [[box.minX, box.minZ], [box.minX, box.maxZ], [box.maxX, box.minZ], [box.maxX, box.maxZ]].every(([px, pz]) => groundHeight(px, pz) !== null);
  }
  const buses = [-1, 1].map((direction) => {
    const lineStops = stops.filter((stop) => stop.road === ROAD && stop.side === -direction).sort((a, b) => direction * (a.z - b.z));
    if (lineStops.length < 3) throw new Error(`公交线路缺少 ${direction > 0 ? '南行' : '北行'}站点`);
    const candidates = traffic.vehicles.filter((car) => car.axis === 'z' && car.road === ROAD && car.direction === direction);
    const car = candidates.find((candidate) => clear(candidate, bounds(candidate.fixed, candidate.along)));
    if (!car) throw new Error(`公交线路无法找到安全的${direction > 0 ? '南行' : '北行'}出生位置`);
    const model = createBusModel();
    const fade = prepareFade(model.group);
    car.size = { x: HALF_WIDTH / 1.1, y: 1, z: HALF_LENGTH / 2.3 };
    car.role = 'bus';
    car.obstacle.role = 'bus';
    car.speed = CRUISE;
    car.model.scale.set(0, 0, 0);
    Object.assign(car.obstacle, bounds(car.fixed, car.along));
    scene.add(model.group);
    const frontGround = groundHeight(car.fixed, car.along - car.direction * BUS_AXLES.front);
    const backGround = groundHeight(car.fixed, car.along - car.direction * BUS_AXLES.rear);
    if (frontGround === null || backGround === null || !Number.isFinite(frontGround) || !Number.isFinite(backGround)) throw new Error('公交车轮下方没有可通行地面');
    model.group.position.set(car.fixed, (frontGround * BUS_AXLES.rear - backGround * BUS_AXLES.front) / WHEELBASE, car.along);
    model.group.rotation.set(Math.atan2(frontGround - backGround, WHEELBASE), direction > 0 ? Math.PI : 0, 0, 'YXZ');
    registerModelFlightBounds(car.obstacle, model.group);
    model.setService(direction, lineStops.at(-1).label ?? lineStops.at(-1).name, '线路运行中');
    return { car, model, fade, stops: lineStops, phase: 'running', target: null, served: null, wait: 0, doors: 0, wheel: 0, lastX: car.fixed, lastZ: car.along, riders: [], exchange: null, wasExchanging: false };
  });
  let active = null, passenger = null;
  const passengerLocal = new THREE.Vector3();

  function worldPoint(bus, local) {
    bus.model.group.updateWorldMatrix(true, false);
    return local.clone().applyMatrix4(bus.model.group.matrixWorld);
  }
  function localPoint(bus, world) {
    bus.model.group.updateWorldMatrix(true, false);
    return bus.model.group.worldToLocal(world.clone());
  }
  function nearestDoor(z) {
    return DOORS.reduce((best, door) => Math.abs(z - door) < Math.abs(z - best) ? door : best);
  }
  function clearDoorPath(bus, from, to, getObstacles, limit) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2));
    for (let i = 0; i <= steps; i += 1) {
      const x = from.x + (to.x - from.x) * i / steps, z = from.z + (to.z - from.z) * i / steps;
      if (!isWalkable(x, z, getObstacles(x, z).filter((box) => box !== bus.car.obstacle), limit)) return false;
      if (bus.riders.some((rider) => Math.abs(rider.ground - (from.y - PLAYER_EYE_HEIGHT)) < 1.6 && Math.hypot(rider.x - x, rider.z - z) < 0.8)) return false;
    }
    return true;
  }
  function inTerminal(bus) { return bus.target === bus.stops[bus.stops.length - 1]; }
  function doorsOpen(bus) { return bus.phase === 'dwell' && bus.wait > DOOR_SECONDS && bus.doors >= 0.95; }

  function shift(bus, desired, delta, player) {
    const car = bus.car, difference = desired - car.fixed;
    if (Math.abs(difference) < 0.001) return true;
    const next = car.fixed + Math.sign(difference) * Math.min(Math.abs(difference), delta * 1.25);
    const box = bounds(next, car.along);
    if (!clear(car, box, player)) return false;
    car.fixed = next;
    Object.assign(car.obstacle, box);
    return Math.abs(desired - next) < 0.001;
  }

  function updateBus(bus, delta, player, camera) {
    const { car } = bus;
    if (car.axis !== 'z' || car.road !== ROAD) throw new Error('公交车离开已配置的线路');
    if (car.bypass || car.turn || car.plan) {
      car.speed = CRUISE;
    } else if (bus.phase === 'dwell') {
      if (bus.wasExchanging && !bus.exchange) bus.wait = Math.max(bus.wait, DOOR_SECONDS + EXCHANGE_BUFFER);
      bus.wasExchanging = Boolean(bus.exchange);
      if (bus.exchange || bus.car.passenger && inTerminal(bus)) bus.wait = Math.max(bus.wait - delta, DOOR_SECONDS + 0.5);
      else bus.wait = Math.max(0, bus.wait - delta);
      if (bus.wait === 0) bus.phase = 'leaving';
    } else if (bus.phase === 'leaving') {
      if (shift(bus, ROAD - car.direction * LANE_OFFSET, delta, player)) {
        car.parked = false;
        if (car.obstacle.trafficMovement) car.obstacle.trafficMovement.parked = false;
        car.speed = CRUISE;
        bus.served = bus.target;
        bus.target = null;
        bus.phase = 'running';
      }
    } else {
      if (Math.abs(car.along - bus.lastZ) > 100) { bus.target = null; bus.served = null; }
      const target = bus.stops.find((stop) => stop !== bus.served && (stop.z - car.along) * car.direction >= -0.15);
      bus.target = target || null;
      if (!target) car.speed = CRUISE;
      else {
        const distance = (target.z - car.along) * car.direction;
        const curb = ROAD + target.side * CURB_OFFSET;
        if (distance < 35) shift(bus, curb, delta, player);
        car.speed = Math.min(CRUISE, Math.sqrt(2 * BRAKING * Math.max(0, distance)));
        if (distance <= 0.3 && distance >= -0.2) {
          car.speed = car.travelSpeed = 0;
          if (Math.abs(car.fixed - curb) < 0.15 && clear(car, bounds(car.fixed, target.z), player)) {
            car.along = target.z;
            Object.assign(car.obstacle, bounds(car.fixed, car.along));
            traffic.pose(car);
            car.parked = true;
            if (car.obstacle.trafficMovement) car.obstacle.trafficMovement.parked = true;
            bus.phase = 'dwell';
            bus.wait = car.passenger ? 14 : STOP_SECONDS;
          }
        }
      }
    }
    const ground = groundHeight(car.fixed, car.along);
    if (ground === null || !Number.isFinite(ground)) throw new Error('公交车驶入不可通行地面');
    const frontGround = groundHeight(car.fixed, car.along - car.direction * BUS_AXLES.front);
    const backGround = groundHeight(car.fixed, car.along - car.direction * BUS_AXLES.rear);
    if (frontGround === null || backGround === null || !Number.isFinite(frontGround) || !Number.isFinite(backGround)) throw new Error('公交车轮下方没有可通行地面');
    const height = (frontGround * BUS_AXLES.rear - backGround * BUS_AXLES.front) / WHEELBASE;
    const position = new THREE.Vector3(car.fixed, height, car.along);
    const dx = position.x - bus.lastX, dz = position.z - bus.lastZ;
    const distance = Math.hypot(dx, dz);
    const heading = car.direction > 0 ? Math.PI : 0;
    const motionAngle = Math.atan2(-dx, -dz) - heading;
    const steering = Math.abs(dz) > 0.001 && distance < 100 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(motionAngle), Math.cos(motionAngle)), -0.03, 0.03) : 0;
    const yaw = car.bypass ? car.bypass.heading : heading + steering;
    if (distance < 100) bus.wheel -= (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / BUS_WHEEL_RADIUS;
    bus.lastX = position.x;
    bus.lastZ = position.z;
    bus.model.group.position.copy(position);
    bus.model.group.rotation.set(Math.atan2(frontGround - backGround, WHEELBASE), yaw, 0, 'YXZ');
    const open = bus.phase === 'dwell' && bus.wait > DOOR_SECONDS;
    bus.doors = THREE.MathUtils.clamp(bus.doors + (open ? 1 : -1) * delta / DOOR_SECONDS, 0, 1);
    bus.model.setDoors(bus.doors);
    const target = bus.phase === 'leaving' ? bus.stops[bus.stops.indexOf(bus.target) + 1] : bus.target;
    const name = target ? target.label ?? target.name : null;
    const status = bus.phase === 'dwell' ? `${inTerminal(bus) ? '终点站' : '停靠站'}：${name}`
      : name ? `下一站：${name}` : '本次行程结束';
    const destination = bus.stops.at(-1);
    bus.model.setService(car.direction, destination.label ?? destination.name, status);
    if (active === bus) passenger.copy(worldPoint(bus, passengerLocal));
    for (const wheel of bus.model.wheels) {
      wheel.spin.rotation.x = bus.wheel;
      wheel.steering.rotation.y = wheel.front ? car.wheelSteer : 0;
    }
    const visibility = Math.max(Math.min(1000, 360 + Math.max(0, player.y) * 1.6) + 30, Math.max(0, camera.position.y) * 3);
    const cameraDistance = Math.hypot(camera.position.x - position.x, camera.position.z - position.z);
    bus.fade.value = Math.max(0, Math.min(1, (visibility - cameraDistance) / 60)) * car.wrapOpacity;
    bus.model.group.visible = bus.fade.value > 0;
    const braking = bus.phase === 'dwell' || car.travelSpeed < 0.15 || car.travelSpeed < (bus.previousLightSpeed ?? car.travelSpeed) - 0.01;
    bus.fade.lamps.head.emissiveIntensity = traffic.night * 5;
    bus.fade.lamps.tail.emissiveIntensity = traffic.night * 2.5 + (braking ? 6 : 0);
    bus.previousLightSpeed = car.travelSpeed;
  }

  return {
    buses,
    get stopName() { return active?.phase === 'dwell' ? active.target.name : null; },
    get nextStop() {
      if (!active) return null;
      const current = active.stops.indexOf(active.target);
      return (active.phase === 'leaving' ? active.stops[current + 1] : active.target)?.name || '线路终点';
    },
    get doorsOpen() { return active ? doorsOpen(active) : false; },
    get terminal() { return active ? inTerminal(active) : false; },
    tryBoard(position, getObstacles, limit) {
      for (const bus of buses) {
        const local = localPoint(bus, position);
        if (Math.abs(local.x) > 4.5 || Math.abs(local.z) > 6.3 || Math.abs(local.y - PLAYER_EYE_HEIGHT) > 2) continue;
        if (local.x < 1.5) return { ok: false, reason: '请从公交站台一侧上车' };
        if (!doorsOpen(bus)) return { ok: false, reason: '请等待公交停稳、车门打开后上车' };
        if (inTerminal(bus)) return { ok: false, reason: '该方向已到终点，请乘坐对向公交' };
        const door = nearestDoor(local.z);
        if (Math.abs(local.z - door) > 1.1) return { ok: false, reason: '请走到公交车门附近' };
        const inside = worldPoint(bus, new THREE.Vector3(0, local.y, door));
        if (!clearDoorPath(bus, position, inside, getObstacles, limit)) return { ok: false, reason: '公交车门前的通道被阻挡' };
        active = bus;
        passenger = position;
        bus.car.passenger = position;
        passengerLocal.set(0, FLOOR_HEIGHT + PLAYER_EYE_HEIGHT, door);
        position.copy(worldPoint(bus, passengerLocal));
        return { ok: true };
      }
      return null;
    },
    movePassenger(position, dx, dz) {
      if (position !== passenger) throw new Error('公交乘客位置未注册');
      const moved = localPoint(active, position.clone().add(new THREE.Vector3(dx, 0, dz)));
      const next = new THREE.Vector3(THREE.MathUtils.clamp(moved.x, -0.1, 0.1), passengerLocal.y, THREE.MathUtils.clamp(moved.z, -4.2, 4.9));
      const world = worldPoint(active, next);
      for (const rider of active.riders) {
        if (Math.abs(rider.ground - (world.y - PLAYER_EYE_HEIGHT)) >= 1.6) continue;
        const clearance = ['settle', 'ride'].includes(rider.transit.phase) ? 0.64 : 0.8;
        const distance = Math.hypot(rider.x - world.x, rider.z - world.z);
        if (distance < clearance && distance <= Math.hypot(rider.x - position.x, rider.z - position.z)) return;
      }
      passengerLocal.copy(next);
      position.copy(worldPoint(active, passengerLocal));
    },
    tryExit(position, groundAt, getObstacles, limit) {
      if (position !== passenger) throw new Error('公交乘客位置未注册');
      if (!doorsOpen(active)) return { ok: false, reason: '请等公交停稳、车门打开后下车' };
      const door = nearestDoor(passengerLocal.z);
      if (Math.abs(passengerLocal.z - door) > 1.1) return { ok: false, reason: '请走到公交车门附近' };
      let exit, y;
      for (const x of [2.4, 2]) {
        const candidate = worldPoint(active, new THREE.Vector3(x, passengerLocal.y, door));
        const ground = groundAt(candidate.x, candidate.z);
        if (ground === null || !isWalkable(candidate.x, candidate.z, getObstacles(candidate.x, candidate.z), limit) || !clearDoorPath(active, position, candidate, getObstacles, limit)) continue;
        exit = candidate;
        y = ground;
        break;
      }
      if (!exit) return { ok: false, reason: '公交车门附近没有安全的下车位置' };
      active.car.passenger = null;
      active = null;
      passenger = null;
      position.set(exit.x, y + PLAYER_EYE_HEIGHT, exit.z);
      return { ok: true };
    },
    update(delta, player, camera) {
      if (!camera?.isCamera) throw new Error('公交服务缺少摄像机');
      for (const bus of buses) updateBus(bus, delta, player, camera);
    },
  };
}
