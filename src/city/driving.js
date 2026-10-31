import * as THREE from 'three';
import { createPlayerCarModel, PLAYER_CAR_AXLE_OFFSET, PLAYER_CAR_WHEEL_RADIUS } from './player-car-model.js';
import { registerModelFlightBounds } from './flight-obstacle-bounds.js';
import { TRAFFIC_WHEEL_AXLES, TRAFFIC_WHEEL_TRACK } from './traffic-vehicles.js';
import { isWalkable } from './navigation.js';
import { createVehicleLighting } from './vehicle-lighting.js';
import { createVehicleCockpit } from './vehicle-cockpit.js';

const HALF_WIDTH = 1.12;
const HALF_LENGTH = 2.27;
const EYE_HEIGHT = 1.7;

function overlapsVehicle(x, z, heading, box, halfWidth, halfLength) {
  const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
  const forwardX = -Math.sin(heading), forwardZ = -Math.cos(heading);
  const boxX = (box.minX + box.maxX) / 2, boxZ = (box.minZ + box.maxZ) / 2;
  const boxWidth = (box.maxX - box.minX) / 2, boxDepth = (box.maxZ - box.minZ) / 2;
  const dx = boxX - x, dz = boxZ - z, margin = 0.05;
  if (Math.abs(dx) >= boxWidth + Math.abs(rightX) * halfWidth + Math.abs(forwardX) * halfLength + margin) return false;
  if (Math.abs(dz) >= boxDepth + Math.abs(rightZ) * halfWidth + Math.abs(forwardZ) * halfLength + margin) return false;
  if (Math.abs(dx * rightX + dz * rightZ) >= halfWidth + Math.abs(rightX) * boxWidth + Math.abs(rightZ) * boxDepth + margin) return false;
  if (Math.abs(dx * forwardX + dz * forwardZ) >= halfLength + Math.abs(forwardX) * boxWidth + Math.abs(forwardZ) * boxDepth + margin) return false;
  return true;
}

function createShadow() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let z = 0; z < 64; z += 1) for (let x = 0; x < 64; x += 1) {
    const radius = Math.hypot((x - 31.5) / 31.5, (z - 31.5) / 31.5);
    pixels[(z * 64 + x) * 4 + 3] = Math.round(Math.max(0, 1 - radius) ** 1.5 * 100);
  }
  const texture = new THREE.DataTexture(pixels, 64, 64, THREE.RGBAFormat);
  texture.needsUpdate = true;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 5.8), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.08;
  return shadow;
}

export function createDriving(scene, city, groundAt) {
  if (typeof city.addDynamicObstacle !== 'function') throw new Error('城市缺少动态障碍注册，无法启用驾驶');
  if (!Array.isArray(city.pedestrianObstacles)) throw new Error('城市缺少行人碰撞数据，无法启用驾驶');
  if (!city.traffic) throw new Error('城市缺少交通车辆，无法启用驾驶');
  let group = createPlayerCarModel();
  group.name = 'player vehicle';
  const wheels = [];
  group.traverse((object) => {
    if (object.isMesh) object.castShadow = false;
    if (object.isGroup && object.name.startsWith('wheel-')) wheels.push(object);
  });
  group.add(createShadow());
  const startHeight = groundAt(7, 35);
  if (startHeight === null) throw new Error('玩家车辆出生点不在可通行地面');
  group.position.set(7, startHeight, 35);
  group.rotation.order = 'YXZ';
  scene.add(group);
  let obstacle = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'player-vehicle', parked: true };
  const homeGroup = group, homeObstacle = obstacle;
  registerModelFlightBounds(homeObstacle, homeGroup);
  let heading = 0, speed = 0, steeringInput = 0, halfWidth = HALF_WIDTH, halfLength = HALF_LENGTH, surfaceOffset = 0, activeTraffic = null, activePatrol = false;
  const lighting = createVehicleLighting(scene);
  const cockpit = createVehicleCockpit(scene);
  const previousPosition = new THREE.Vector3(), beforeWheel = new THREE.Vector3(), afterWheel = new THREE.Vector3(), direction = new THREE.Vector3();
  const previousRotation = new THREE.Quaternion(), middleRotation = new THREE.Quaternion();

  const obstaclesAt = (x, z, ignored = obstacle) => (city.nearbyObstacles ? city.nearbyObstacles(x, z) : city.obstacles).concat(city.pedestrianObstacles).filter((box) => box !== ignored);
  function updateObstacle() {
    const width = Math.abs(Math.cos(heading)) * halfWidth + Math.abs(Math.sin(heading)) * halfLength;
    const depth = Math.abs(Math.sin(heading)) * halfWidth + Math.abs(Math.cos(heading)) * halfLength;
    Object.assign(obstacle, { minX: group.position.x - width, maxX: group.position.x + width, minZ: group.position.z - depth, maxZ: group.position.z + depth });
  }
  function surfaceAt(x, z, angle) {
    const rightX = Math.cos(angle), rightZ = -Math.sin(angle), frontX = -Math.sin(angle), frontZ = -Math.cos(angle);
    const values = [];
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const px = x + side * rightX * halfWidth + end * frontX * halfLength;
      const pz = z + side * rightZ * halfWidth + end * frontZ * halfLength;
      if (Math.abs(px) > city.limit || Math.abs(pz) > city.limit) return null;
      const y = groundAt(px, pz);
      if (y === null) return null;
      values.push(y);
    }
    const center = groundAt(x, z);
    if (center === null || Math.max(...values) - Math.min(...values) > 1.5) return null;
    const axles = activeTraffic ? TRAFFIC_WHEEL_AXLES[activeTraffic.vehicleType] : [-PLAYER_CAR_AXLE_OFFSET, PLAYER_CAR_AXLE_OFFSET];
    const scale = activeTraffic ? activeTraffic.size.z : 1;
    const frontLength = -axles[0] * scale, rearLength = axles[1] * scale;
    const track = activeTraffic ? TRAFFIC_WHEEL_TRACK * activeTraffic.size.x : 0.91;
    const contacts = [];
    for (const side of [-1, 1]) for (const end of [-rearLength, frontLength]) {
      const y = groundAt(x + side * rightX * track + end * frontX, z + side * rightZ * track + end * frontZ);
      if (y === null) return null;
      contacts.push(y);
    }
    const front = (contacts[1] + contacts[3]) / 2, rear = (contacts[0] + contacts[2]) / 2;
    const left = (contacts[0] + contacts[1]) / 2, right = (contacts[2] + contacts[3]) / 2;
    return {
      height: (front * rearLength + rear * frontLength) / (frontLength + rearLength),
      pitch: Math.atan2(front - rear, frontLength + rearLength),
      roll: Math.atan2(right - left, track * 2),
    };
  }
  function tryMove(x, z, angle) {
    const surface = surfaceAt(x, z, angle);
    if (!surface || obstaclesAt(x, z).some((box) => overlapsVehicle(x, z, angle, box, halfWidth, halfLength))) return false;
    surfaceOffset = Math.sign(surfaceOffset) * Math.max(0, Math.abs(surfaceOffset) - Math.hypot(x - group.position.x, z - group.position.z) * 0.2);
    group.position.set(x, surface.height + surfaceOffset, z);
    group.rotation.set(surface.pitch, angle, surface.roll, 'YXZ');
    heading = angle;
    updateObstacle();
    return true;
  }
  function moveAlongContact(x, z) {
    const startX = group.position.x, startZ = group.position.z;
    if (tryMove(x, z, heading)) return true;
    const dx = x - startX, dz = z - startZ;
    const minimum = Math.hypot(dx, dz) * 0.2;
    const axes = Math.abs(dx) > Math.abs(dz) ? [[dx, 0], [0, dz]] : [[0, dz], [dx, 0]];
    for (const [axisX, axisZ] of axes) {
      const length = Math.abs(axisX) + Math.abs(axisZ);
      if (length > 1e-8 && length >= minimum && tryMove(startX + axisX, startZ + axisZ, heading)) return true;
    }
    return false;
  }
  function clearPath(startX, startZ, endX, endZ, ignored = obstacle) {
    const count = Math.max(1, Math.ceil(Math.hypot(endX - startX, endZ - startZ) / 0.2));
    const others = obstaclesAt(endX, endZ, ignored);
    for (let i = 0; i <= count; i += 1) {
      const x = startX + (endX - startX) * i / count;
      const z = startZ + (endZ - startZ) * i / count;
      if (groundAt(x, z) === null || !isWalkable(x, z, others, city.limit)) return false;
    }
    return true;
  }
  function findExit() {
    const rightX = Math.cos(heading), rightZ = -Math.sin(heading);
    const forwardX = -Math.sin(heading), forwardZ = -Math.cos(heading);
    for (const radius of [2, 2.8, 3.6, 4.4]) for (const side of [-1, 1]) for (const front of [0, -1.2, 1.2]) {
      const x = group.position.x + side * rightX * radius + forwardX * front;
      const z = group.position.z + side * rightZ * radius + forwardZ * front;
      const height = groundAt(x, z);
      if (height === null || !isWalkable(x, z, city.nearbyObstacles ? city.nearbyObstacles(x, z) : city.obstacles, city.limit)) continue;
      if (clearPath(group.position.x, group.position.z, x, z)) return { x, y: height + EYE_HEIGHT, z };
    }
    return null;
  }
  if (!tryMove(group.position.x, group.position.z, heading)) throw new Error('玩家车辆出生点被阻挡或位于不可通行地面');
  city.addDynamicObstacle(obstacle);
  return {
    get group() { return group; },
    get obstacle() { return obstacle; },
    get heading() { return heading; },
    get speed() { return speed; },
    get steeringAngle() { return cockpit.steeringAngle; },
    get powertrain() { return activeTraffic ? 'combustion' : 'electric'; },
    setCockpitView(firstPerson) {
      if (activeTraffic) activeTraffic.interiorView = firstPerson;
    },
    canEnter(player) {
      return Math.hypot(player.x - group.position.x, player.z - group.position.z) <= 4 && Math.abs(player.y - EYE_HEIGHT - group.position.y) < 2 && clearPath(player.x, player.z, group.position.x, group.position.z);
    },
    enter(player) {
      const candidates = [];
      let movingNearby = false, blockedNearby = false, busNearby = false;
      const consider = (car, model, box) => {
        const distance = Math.hypot(player.x - model.position.x, player.z - model.position.z);
        if (distance > 4 || Math.abs(player.y - EYE_HEIGHT - model.position.y) >= 2) return;
        if (!clearPath(player.x, player.z, model.position.x, model.position.z, box)) { blockedNearby = true; return; }
        candidates.push({ car, model, box, distance });
      };
      consider(null, homeGroup, homeObstacle);
      for (const car of city.traffic.vehicles) {
        if (car.controlled) continue;
        const x = (car.obstacle.minX + car.obstacle.maxX) / 2, z = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
        if (car.role === 'bus') {
          const nearX = Math.max(car.obstacle.minX, Math.min(player.x, car.obstacle.maxX));
          const nearZ = Math.max(car.obstacle.minZ, Math.min(player.z, car.obstacle.maxZ));
          if (Math.hypot(player.x - nearX, player.z - nearZ) <= 2) busNearby = true;
          continue;
        }
        if (Math.hypot(player.x - x, player.z - z) > 4) continue;
        if (!car.parked && Math.abs(car.travelSpeed) > 0.05) { movingNearby = true; continue; }
        consider(car, city.traffic.pose(car), car.obstacle);
      }
      const patrol = city.bayPatrol;
      if (patrol && !patrol.controlled && Math.hypot(player.x - patrol.group.position.x, player.z - patrol.group.position.z) <= 4 && Math.abs(player.y - EYE_HEIGHT - patrol.group.position.y) < 2) {
        if (!patrol.parked && Math.abs(patrol.travelSpeed) > 0.05) movingNearby = true;
        else consider(patrol, patrol.group, patrol.obstacle);
      }
      candidates.sort((a, b) => a.distance - b.distance);
      const candidate = candidates[0];
      if (!candidate) return { ok: false, reason: busNearby ? '请从站台一侧等公交停稳后上车' : movingNearby ? '请等待附近车辆停稳后上车' : blockedNearby ? '附近车辆没有安全的上车路径' : '附近没有可上车的车辆' };
      if (candidate.car) {
        const claimed = candidate.car === patrol ? patrol.takeControl() : city.traffic.takeControl(candidate.car);
        if (!claimed) return { ok: false, reason: '请等待附近车辆停稳后上车' };
      }
      activeTraffic = candidate.car;
      activePatrol = Boolean(activeTraffic && activeTraffic === patrol);
      if (!activeTraffic) homeObstacle.parked = false;
      group = candidate.model;
      group.userData.serviceVan = Boolean(activeTraffic && activeTraffic.vehicleType === 2);
      obstacle = candidate.box;
      heading = group.rotation.y;
      halfWidth = activeTraffic ? 1.1 * activeTraffic.size.x : HALF_WIDTH;
      halfLength = activeTraffic ? 2.3 * activeTraffic.size.z : HALF_LENGTH;
      const surface = surfaceAt(group.position.x, group.position.z, heading);
      surfaceOffset = group.position.y - (surface ? surface.height : groundAt(group.position.x, group.position.z));
      speed = 0;
      steeringInput = 0;
      lighting.update(group, halfWidth, halfLength, activeTraffic, city.hour, false);
      cockpit.show(group);
      return { ok: true };
    },
    park() {
      if (activePatrol) activeTraffic.releaseControl();
      else if (activeTraffic) city.traffic.releaseControl(activeTraffic);
      else homeObstacle.parked = true;
      activeTraffic = null;
      activePatrol = false;
      group = homeGroup;
      obstacle = homeObstacle;
      heading = homeGroup.rotation.y;
      halfWidth = HALF_WIDTH;
      halfLength = HALF_LENGTH;
      surfaceOffset = 0;
      speed = 0;
      steeringInput = 0;
      lighting.hide();
      cockpit.hide();
    },
    findExit,
    update(delta, throttle, steering, boost, stopping = false, wetness = 0) {
      const oldHeading = heading;
      const input = stopping ? 0 : Math.max(-1, Math.min(1, throttle));
      const turn = stopping ? 0 : Math.max(-1, Math.min(1, steering));
      steeringInput = stopping ? 0 : THREE.MathUtils.damp(steeringInput, turn, 18, delta);
      let braking = stopping || speed * input < 0;
      const grip = 1 - wetness * 0.3;
      const maximum = boost ? 28 : 20;
      if (stopping || input === 0) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - (stopping ? 12 : 2.8) * grip * delta);
      else if (input > 0) {
        if (speed < maximum) speed = Math.min(maximum, speed + (speed < 0 ? 12 : 6) * grip * input * delta);
      }
      else speed = Math.max(-8, speed + (speed > 0 ? 12 : 4) * grip * input * delta);
      if (speed > maximum) speed = Math.max(maximum, speed - 4 * grip * delta);
      const turnRate = -steeringInput * 0.95 * grip * Math.min(1, Math.abs(speed) / 5) * Math.sign(speed);
      const curvature = -steeringInput * 0.95 * grip / Math.max(5, Math.abs(speed));
      if (activeTraffic) activeTraffic.wheelSteer = Math.atan(2.5 * activeTraffic.size.z * curvature);
      else for (const wheel of wheels) if (wheel.name.startsWith('wheel-front')) {
        wheel.rotation.y = Math.atan(2 * PLAYER_CAR_AXLE_OFFSET * curvature / (1 + wheel.position.x * curvature));
      }
      if (speed === 0) {
        if (activePatrol) activeTraffic.braking = braking;
        lighting.update(group, halfWidth, halfLength, activeTraffic, city.hour, braking);
        cockpit.update(group, speed, steeringInput);
        return 0;
      }
      const steps = Math.max(1, Math.ceil(Math.abs(speed * delta) / 0.25), Math.ceil(Math.abs(turnRate * delta) / 0.04));
      const dt = delta / steps;
      for (let i = 0; i < steps; i += 1) {
        const angle = heading + turnRate * dt;
        const startX = group.position.x, startZ = group.position.z;
        previousPosition.copy(group.position);
        previousRotation.copy(group.quaternion);
        const x = startX - Math.sin(angle) * speed * dt;
        const z = startZ - Math.cos(angle) * speed * dt;
        if (!tryMove(x, z, angle)) {
          braking = true;
          if (!moveAlongContact(x, z)) { speed = 0; break; }
          speed *= Math.exp(-2.4 * dt);
        }
        if (!activeTraffic) {
          middleRotation.slerpQuaternions(previousRotation, group.quaternion, 0.5);
          for (const wheel of wheels) {
            beforeWheel.copy(wheel.position).applyQuaternion(previousRotation).add(previousPosition);
            afterWheel.copy(wheel.position).applyQuaternion(group.quaternion).add(group.position);
            direction.set(-Math.sin(wheel.rotation.y), 0, -Math.cos(wheel.rotation.y)).applyQuaternion(middleRotation);
            wheel.rotation.x -= afterWheel.sub(beforeWheel).dot(direction) / PLAYER_CAR_WHEEL_RADIUS;
          }
        }
      }
      if (activePatrol) activeTraffic.braking = braking;
      lighting.update(group, halfWidth, halfLength, activeTraffic, city.hour, braking);
      cockpit.update(group, speed, steeringInput);
      return heading - oldHeading;
    },
  };
}
