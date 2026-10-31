import * as THREE from 'three';
import { findWalkablePosition, isWalkable, movePlayer, PLAYER_RADIUS } from './navigation.js';
import { createCameraRig, HIGH_OVERVIEW_HEIGHT } from './camera.js';
import { createDriving } from './driving.js';
import { createBicycle } from './bicycle.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';
import { createFlightBuildingSweep } from './flight-building-collision.js';
import { findObserverMapPosition } from './observer-map-framing.js';
import { canReadCanopyBooks } from './canopy-reading.js';
import { nearVectorConsole } from './vector-lab.js';
import { nearGreenwayConsole } from './greenway-lab.js';
import { prismConsoleAt } from './prism-lab.js';
import { nearHelioConsole } from './helio-energy.js';
import { nearAtelierConsole } from './atelier-studio.js';
import { nearAquaConsole } from './aqua-house.js';
import { nearNestSwitch } from './nest-home.js';
import { nearLoopConsole } from './loop-works.js';
import { nearWestMaterialConsole } from './west-material-lab.js';
import { nearHarborConsole } from './harbor-station.js';
import { nearDriftConsole } from './drift-robotics.js';
import { nearCoveCoffee } from './cove-cafe.js';
import { nearSignalConsole } from './signal-studio.js';
import { nearWeaveSample } from './weave-workshop.js';
import { nearSpokeCheck } from './spoke-cycle.js';
import { nearViaLight } from './via-rest-hall.js';
import { nearVeilControl } from './veil-pavilion.js';
import { nearAtlasControl } from './atlas-tower.js';
import { nearShellLocker } from './shell-station.js';
import { nearAeroControl } from './aero-wind-station.js';
import { nearRinseMachine } from './rinse-laundry.js';
import { nearCourtDispenser } from './court-residence.js';
import { nearMosaicCheckout, nearMosaicGrow } from './mosaic-market.js';
import { nearZenithConsole } from './zenith-planetarium.js';
import { nearVerdeControl } from './verde-nursery.js';
import { nearHoverControl } from './hover-delivery.js';
import { nearGrainWater } from './grain-canteen.js';
import { nearVoltControl } from './volt-center.js';
import { nearLumeWash } from './lume-salon.js';
import { nearIrisChoice } from './iris-optics.js';
import { nearCircuitConsole } from './circuit-workshop.js';
import { nearFormConsole } from './form-maker-studio.js';
import { nearRelayConsole } from './relay-center.js';
import { nearCoreConsole } from './core-data-center.js';
import { nearGridConsole } from './grid-energy-station.js';
import { nearSwitchControl } from './switch-rail-pavilion.js';
import { nearAccessConsole } from './access-center.js';
import { nearPluviaConsole } from './pluvia-flood-center.js';
import { nearCoastalRefill } from './coastal-rest.js';
import { nearCoastLabConsole } from './coast-lab-exhibit.js';
import { nearTideConsole } from './bay-tide-exhibit.js';
import { nearAetherDisplay, nearAetherCheckout } from './aether-shopping.js';
import { cityHubGuideAt } from './city-hub.js';
import { createSpatialIndex } from './spatial.js';
import { flightBoundsFor, hasFlightBounds } from './flight-obstacle-bounds.js';

const EYE_HEIGHT = PLAYER_EYE_HEIGHT;
const WALK_SPEED = 5.2;
const VEHICLE_BLOCK_NOTICE = '前方车辆挡路，请后退或绕行';
const JUMP_SPEED = 7.5;
const GRAVITY = 20;
const MAX_FLIGHT_HEIGHT = 850;
const MAX_OBSERVATION_HEIGHT = 2200;
const LOOK_SPEED = 0.0024;
const KEYBOARD_LOOK_SPEED = 1.4;
const LOOK_LIMIT = Math.PI / 2 - 0.01;
const MIN_FLIGHT_SPEED = 0.5;
const MAX_FLIGHT_SPEED = 120;
const MIN_CAMERA_DISTANCE = 2.5;
const MAX_CAMERA_DISTANCE = 300;
const GROUND_OVERVIEW_DISTANCE = 45;
const HELD_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'Space', 'KeyC', 'KeyQ', 'KeyE', 'ControlLeft', 'ControlRight'];

function segmentMeetsRectangle(x, z, dx, dz, minX, maxX, minZ, maxZ) {
  let entry = 0, exit = 1;
  for (const [start, delta, min, max] of [[x, dx, minX, maxX], [z, dz, minZ, maxZ]]) {
    if (delta === 0) { if (start <= min || start >= max) return false; continue; }
    const first = (min - start) / delta, last = (max - start) / delta;
    entry = Math.max(entry, Math.min(first, last)); exit = Math.min(exit, Math.max(first, last));
    if (entry >= exit) return false;
  }
  return entry < 1 && exit > 0;
}

function landingSweepBlocked(x, z, targetX, targetZ, box) {
  const dx = targetX - x, dz = targetZ - z, radius = PLAYER_RADIUS;
  const initialOverlap = !isWalkable(x, z, [box], Infinity);
  if (initialOverlap) {
    if (!isWalkable(targetX, targetZ, [box], Infinity)) return true;
    const nearestX = Math.max(box.minX, Math.min(x, box.maxX));
    const nearestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    if (x !== nearestX || z !== nearestZ) return dx * (x - nearestX) + dz * (z - nearestZ) < -1e-10;
    const faces = [x - box.minX, box.maxX - x, z - box.minZ, box.maxZ - z];
    const nearest = Math.min(...faces);
    let overlap = 0, clear = 1;
    for (let i = 0; i < 40; i += 1) {
      const middle = (overlap + clear) / 2;
      if (isWalkable(x + dx * middle, z + dz * middle, [box], Infinity)) clear = middle;
      else overlap = middle;
    }
    const exitX = x + dx * clear, exitZ = z + dz * clear;
    const exits = [exitX < box.minX, exitX > box.maxX, exitZ < box.minZ, exitZ > box.maxZ];
    return exits.some((leaving, index) => leaving && faces[index] > nearest + 1e-8);
  }
  if (segmentMeetsRectangle(x, z, dx, dz, box.minX - radius, box.maxX + radius, box.minZ, box.maxZ) ||
      segmentMeetsRectangle(x, z, dx, dz, box.minX, box.maxX, box.minZ - radius, box.maxZ + radius)) return true;
  const lengthSquared = dx * dx + dz * dz;
  for (const cx of [box.minX, box.maxX]) for (const cz of [box.minZ, box.maxZ]) {
    const t = Math.max(0, Math.min(1, ((cx - x) * dx + (cz - z) * dz) / lengthSquared));
    if ((x + t * dx - cx) ** 2 + (z + t * dz - cz) ** 2 < radius ** 2) return true;
  }
  return false;
}

export function createControls({ canvas, camera, scene, city, intro, start, hud, touchControls, joystick, knob }) {
  if (!city.railService || !city.busService || !city.lifts || !city.lifts.length || !city.basketball || !city.lightArt || !city.arcade || !city.showroom || !city.library) throw new Error('城市缺少交通、电梯或互动场馆服务，无法启用漫游');
  const keys = new Set();
  const position = camera.position.clone();
  const normalFar = camera.far;
  const overviewFar = Math.max(normalFar, Math.hypot(MAX_OBSERVATION_HEIGHT, city.limit * 2, city.limit * 2) + 100);
  const state = { started: false, yaw: 0, pitch: -0.15, bodyYaw: 0, stickX: 0, stickY: 0, mode: 'walk', view: 'third', followDistance: 6.5, flySpeed: 18, observeSpeed: 18, observing: false, horizontalFlight: false, flightOverview: false, groundOverview: false, dragLook: false, landingBlocked: false, travelNotice: '', driveNotice: '', driveExitPending: false, driveSpeed: 0, vehicleHeading: 0, bicyclePhase: 0, bicyclePitch: 0, bicycleRoll: 0, bicycleLean: 0, bicycleSteering: 0, jumping: false, jumpHeight: 0 };
  let walkingInput = false, manualWalkLook = false, flightPath = null, vehicleBlockedTime = 0;
  const obstaclesAt = (x, z) => (city.nearbyObstacles ? city.nearbyObstacles(x, z) : city.obstacles).concat(city.pedestrianObstacles);
  const groundAt = (x, z) => {
    const height = city.groundHeight ? city.groundHeight(x, z) : 0;
    if (height !== null && !Number.isFinite(height)) throw new Error(`城市地面高度无效：(${x}, ${z})`);
    return height;
  };
  const walkSurfaceAt = (x, z, feet) => {
    const height = city.walkSurface ? city.walkSurface(x, z, feet) : groundAt(x, z);
    if (height !== null && !Number.isFinite(height)) throw new Error(`城市步行支撑面无效：(${x}, ${z}, ${feet})`);
    return height;
  };
  const walkObstaclesAt = (x, z, feet) => obstaclesAt(x, z).filter((box) => box.walkMaxY === undefined || feet < box.walkMaxY - 0.02).concat((city.nearbyLayerObstacles ? city.nearbyLayerObstacles(x, z, feet, feet + EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE) : [])
    .filter((box) => (box.kind !== 'stair-step' || box.maxY > feet + 0.201) && feet < box.maxY - 0.02 && feet + EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE > box.minY + 0.02));
  const canStand = (x, z) => groundAt(x, z) !== null;
  const flightFloor = (x, z) => (groundAt(x, z) ?? 0) + (state.view === 'third' ? EYE_HEIGHT : 0.5);
  const vehicle = createDriving(scene, city, groundAt);
  const bicycle = createBicycle(scene, city, groundAt);
  const trainObstacle = city.obstacles.find((box) => box.role === 'train');
  const moveFlying = createFlightBuildingSweep(city, trainObstacle);
  const cameraObstaclesAt = (x, z, minY, maxY) => {
    const busObstacle = state.mode === 'bus' ? city.busService.buses.find((bus) => bus.car.passenger === position).car.obstacle : null;
    return obstaclesAt(x, z).concat(city.nearbyLayerObstacles ? city.nearbyLayerObstacles(x, z, minY, maxY) : []).filter((box) => box.kind !== 'water' && box.kind !== 'pedestrian' && box.kind !== 'lift-moving' && box.kind !== 'lift-empty-shaft' && box !== busObstacle &&
      (state.mode !== 'train' || box !== trainObstacle) && (state.mode !== 'drive' || box !== vehicle.obstacle) && (state.mode !== 'bike' || box !== bicycle.obstacle));
  };
  const rig = createCameraRig(scene, camera, cameraObstaclesAt, city.limit, groundAt, vehicle, city.cameraSlabs, walkSurfaceAt);
  const landingSlabsAt = createSpatialIndex(city.cameraSlabs ?? []);
  let lastWalk = { x: position.x, z: position.z }, activeLift = null;
  let walkView = state.view, walkDistance = state.followDistance, walkPitch = state.pitch;
  let overviewPitch = state.pitch, overviewHorizontal = state.horizontalFlight;
  let groundOverviewPitch = state.pitch, groundOverviewDistance = state.followDistance;
  let savedObservation = null;
  const observationAngle = new THREE.Euler(0, 0, 0, 'YXZ');
  let lookPointer = null, stickPointer = null, lastX = 0, lastY = 0, verticalTouch = 0;
  const touches = new Map();
  let pinchDistance = 0;
  let lockUnavailable = false;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let jumpVelocity = 0, jumpSafe = null, jumpMeshes = [];
  const ceilingRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0, 3);
  const meshSphere = new THREE.Sphere(), jumpArea = new THREE.Sphere();
  const instanceMatrix = new THREE.Matrix4(), instanceWorld = new THREE.Matrix4();

  function supported(x, z, feet = position.y - EYE_HEIGHT) {
    const center = walkSurfaceAt(x, z, feet);
    if (center === null) return false;
    return [[0, 0], [-PLAYER_RADIUS, 0], [PLAYER_RADIUS, 0], [0, -PLAYER_RADIUS], [0, PLAYER_RADIUS]]
      .every(([dx, dz]) => {
        const height = walkSurfaceAt(x + dx, z + dz, feet);
        return height !== null && (!city.isLayeredArea?.(x, z) || Math.abs(height - center) <= 0.24);
      });
  }
  function resetJump() {
    state.jumping = false;
    state.jumpHeight = 0;
    jumpVelocity = 0;
    jumpSafe = null;
    jumpMeshes = [];
  }
  function jump() {
    if (!state.started || state.observing || state.mode !== 'walk' || state.jumping || !supported(position.x, position.z)) return false;
    state.jumping = true;
    jumpVelocity = JUMP_SPEED;
    jumpSafe = { x: position.x, z: position.z };
    jumpArea.set(position, 12);
    scene.updateMatrixWorld(true);
    jumpMeshes = [];
    for (const root of scene.children) {
      if (root.name === 'city explorer') continue;
      root.traverseVisible((object) => {
        if (!object.isMesh) return;
        if (object.isInstancedMesh) {
          if (!object.boundingSphere) object.computeBoundingSphere();
          meshSphere.copy(object.boundingSphere).applyMatrix4(object.matrixWorld);
          if (!meshSphere.intersectsSphere(jumpArea)) return;
          if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
          for (let i = 0; i < object.count; i += 1) {
            object.getMatrixAt(i, instanceMatrix);
            instanceWorld.multiplyMatrices(object.matrixWorld, instanceMatrix);
            meshSphere.copy(object.geometry.boundingSphere).applyMatrix4(instanceWorld);
            if (!meshSphere.intersectsSphere(jumpArea)) continue;
            const instance = new THREE.Mesh(object.geometry, object.material);
            instance.matrixWorld.copy(instanceWorld);
            jumpMeshes.push(instance);
          }
        } else {
          if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
          meshSphere.copy(object.geometry.boundingSphere).applyMatrix4(object.matrixWorld);
          if (meshSphere.intersectsSphere(jumpArea)) jumpMeshes.push(object);
        }
      });
    }
    return true;
  }
  function ceilingAt(x, z) {
    const ground = walkSurfaceAt(x, z, position.y - EYE_HEIGHT);
    let limit = Infinity;
    for (const [dx, dz] of [[0, 0], [-0.1, 0], [0.1, 0], [0, -0.1], [0, 0.1]]) {
      ceilingRay.ray.origin.set(x + dx, ground + EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE, z + dz);
      const hit = ceilingRay.intersectObjects(jumpMeshes, false)[0];
      if (hit) limit = Math.min(limit, hit.point.y - PLAYER_WALK_HEAD_ABOVE_EYE - 0.03);
    }
    return Math.max(ground + EYE_HEIGHT, limit);
  }
  function canJumpThrough(x, z, obstacles, feet) {
    const blockers = obstacles.filter((box) => !isWalkable(x, z, [box], city.limit));
    for (const box of blockers) {
      if (box.kind !== 'landmark' || !Number.isFinite(box.cameraMaxY) || feet <= box.cameraMaxY + 0.04) return false;
      const alongX = x !== position.x, direction = Math.sign(alongX ? x - position.x : z - position.z);
      if (!direction) return false;
      const margin = PLAYER_RADIUS + 0.05;
      const exitX = alongX ? (direction > 0 ? box.maxX + margin : box.minX - margin) : x;
      const exitZ = alongX ? z : (direction > 0 ? box.maxZ + margin : box.minZ - margin);
      if (Math.hypot(exitX - position.x, exitZ - position.z) > 2 || !supported(exitX, exitZ) ||
          Math.abs(walkSurfaceAt(exitX, exitZ, feet) - walkSurfaceAt(position.x, position.z, feet)) > 0.6 ||
          !isWalkable(exitX, exitZ, walkObstaclesAt(exitX, exitZ, feet), city.limit)) return false;
    }
    return true;
  }

  function scaleSpeed(factor) {
    const name = state.observing ? 'observeSpeed' : 'flySpeed';
    state[name] = Math.max(MIN_FLIGHT_SPEED, Math.min(MAX_FLIGHT_SPEED, state[name] * factor));
  }
  function scaleDistance(factor) {
    const distance = Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, state.followDistance * factor));
    if (distance !== state.followDistance && state.mode === 'walk' && state.view === 'third' && !state.observing) manualWalkLook = true;
    state.followDistance = distance;
  }
  function adjustPerspective(steps) {
    if (state.observing || state.mode === 'fly') scaleSpeed(1.35 ** steps);
    else if (state.view === 'third') scaleDistance(1.13 ** steps);
  }
  function touchDistance() {
    const [a, b] = touches.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }
  function resetTouchReference() {
    if (touches.size >= 2) {
      lookPointer = null;
      pinchDistance = touchDistance();
    } else if (touches.size === 1) {
      const [id, point] = touches.entries().next().value;
      lookPointer = id;
      lastX = point.x;
      lastY = point.y;
      pinchDistance = 0;
    } else {
      lookPointer = null;
      pinchDistance = 0;
    }
  }
  function clearInput() {
    keys.clear();
    verticalTouch = 0;
    state.stickX = state.stickY = 0;
    knob.style.transform = '';
    stickPointer = lookPointer = null;
    touches.clear();
    pinchDistance = 0;
  }
  function look(dx, dy, sensitivity = LOOK_SPEED) {
    const yaw = state.yaw - dx * sensitivity;
    const pitch = Math.max(-LOOK_LIMIT, Math.min(LOOK_LIMIT, state.pitch - dy * sensitivity));
    if ((yaw !== state.yaw || pitch !== state.pitch) && state.mode === 'walk' && state.view === 'third' && !state.observing) manualWalkLook = true;
    state.yaw = yaw;
    if (pitch !== state.pitch) { state.flightOverview = false; state.groundOverview = false; }
    state.pitch = pitch;
  }
  function useDragLook(error) {
    lockUnavailable = true;
    state.dragLook = true;
    const hint = hud.querySelector('.hud-instructions');
    if (!hint) throw new Error('城市界面缺少漫游操作提示');
    hint.textContent = 'W A S D 移动 · Alt 慢行 · Space 跳跃 · 拖动 / I J K L 环视 · V 视角 · F 飞行 · E 上下车 · M 地图 · T 时段';
    if (error) console.warn('鼠标锁定不可用，已切换为拖动环视：', error);
  }
  function lockPointer() {
    if (lockUnavailable) return;
    if (!canvas.requestPointerLock) { useDragLook(); return; }
    try {
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(useDragLook);
    } catch (error) {
      useDragLook(error);
    }
  }
  function leaveGroundOverview() {
    if (!state.groundOverview) return;
    state.pitch = groundOverviewPitch;
    state.followDistance = groundOverviewDistance;
    state.groundOverview = false;
  }
  function toggleView() {
    if (state.observing) return false;
    const nextView = state.view === 'first' ? 'third' : 'first';
    if (state.mode === 'fly' && nextView === 'third') {
      const y = (groundAt(position.x, position.z) ?? 0) + EYE_HEIGHT;
      if (position.y < y) {
        const original = position.clone();
        moveFlying(position, { x: position.x, y, z: position.z });
        if (position.y < y - 0.001) {
          position.copy(original);
          state.driveNotice = '上方空间不足，暂不能切换第三人称';
          return false;
        }
      }
    }
    leaveGroundOverview();
    state.view = nextView;
    if (state.driveNotice === '上方空间不足，暂不能切换第三人称') state.driveNotice = '';
    rig.reset();
  }
  function toggleHorizontalFlight() {
    if (!state.observing && state.mode !== 'fly') return false;
    if (state.observing) savedObservation.movementChanged = true;
    state.flightOverview = false;
    state.horizontalFlight = !state.horizontalFlight;
    return true;
  }
  function toggleFlightOverview() {
    if (!state.observing && state.mode !== 'fly') {
      if (state.view !== 'third' || !['walk', 'drive', 'bike'].includes(state.mode)) return false;
      if (state.groundOverview) leaveGroundOverview();
      else {
        groundOverviewPitch = state.pitch;
        groundOverviewDistance = state.followDistance;
        state.pitch = -LOOK_LIMIT;
        state.followDistance = Math.max(state.followDistance, GROUND_OVERVIEW_DISTANCE);
        state.groundOverview = true;
      }
      return true;
    }
    if (state.observing) savedObservation.movementChanged = true;
    if (state.flightOverview) {
      state.pitch = overviewPitch;
      state.horizontalFlight = overviewHorizontal;
      state.flightOverview = false;
    } else {
      overviewPitch = state.pitch;
      overviewHorizontal = state.horizontalFlight;
      state.pitch = -LOOK_LIMIT;
      state.horizontalFlight = true;
      state.flightOverview = true;
    }
    return true;
  }
  function toggleObservation() {
    if (state.observing) {
      Object.assign(state, savedObservation.view);
      overviewPitch = savedObservation.overviewPitch;
      overviewHorizontal = savedObservation.overviewHorizontal;
      savedObservation = null;
      state.observing = false;
      state.driveNotice = '';
      if (state.mode === 'walk' && state.view === 'third') manualWalkLook = true;
      clearInput();
      rig.reset();
      return true;
    }
    if (state.mode === 'lift') { state.driveNotice = '请先等电梯到站并走出轿厢，再开启观察镜头'; return false; }
    if (state.jumping) { state.driveNotice = '请先落地，再开启观察镜头'; return false; }
    if (state.driveExitPending || state.mode === 'drive' && Math.abs(vehicle.speed) > 0.05 || state.mode === 'bike' && Math.abs(bicycle.speed) > 0.05) {
      state.driveNotice = '请先停稳车辆，再开启观察镜头';
      return false;
    }
    savedObservation = { view: { yaw: state.yaw, pitch: state.pitch, horizontalFlight: state.horizontalFlight, flightOverview: state.flightOverview, groundOverview: state.groundOverview }, overviewPitch, overviewHorizontal, movementChanged: false };
    observationAngle.setFromQuaternion(camera.quaternion, 'YXZ');
    state.yaw = observationAngle.y;
    state.pitch = observationAngle.x;
    state.horizontalFlight = true;
    state.flightOverview = false;
    state.groundOverview = false;
    state.observing = true;
    state.driveNotice = '';
    clearInput();
    return true;
  }
  function exitVehicle() {
    const safe = vehicle.findExit();
    if (!safe) {
      state.driveExitPending = false;
      state.driveNotice = '附近没有安全的下车位置';
      return false;
    }
    position.set(safe.x, safe.y, safe.z);
    lastWalk = { x: safe.x, z: safe.z };
    leaveGroundOverview();
    state.mode = 'walk';
    state.view = walkView;
    state.followDistance = walkDistance;
    state.pitch = walkPitch;
    state.driveNotice = '';
    state.driveExitPending = false;
    state.driveSpeed = 0;
    vehicle.park();
    rig.reset();
    return true;
  }
  function exitBicycle() {
    const safe = bicycle.findExit();
    if (!safe) {
      state.driveExitPending = false;
      state.driveNotice = '附近没有安全的下车位置';
      return false;
    }
    bicycle.park();
    position.set(safe.x, safe.y, safe.z);
    lastWalk = { x: safe.x, z: safe.z };
    leaveGroundOverview();
    state.mode = 'walk';
    state.view = walkView;
    state.followDistance = walkDistance;
    state.pitch = walkPitch;
    state.driveNotice = '';
    state.driveExitPending = false;
    state.driveSpeed = 0;
    rig.reset();
    return true;
  }
  function toggleDrive() {
    if (!state.started) return false;
    if (state.observing) { state.driveNotice = '请先返回角色，再上下车'; return false; }
    if (state.mode === 'walk') {
      if (state.jumping) { state.driveNotice = '请先落地，再上车'; return false; }
      if (canReadCanopyBooks(position)) {
        state.driveNotice = '';
        window.dispatchEvent(new Event('city-canopy-reading'));
        return true;
      }
      if (nearVectorConsole(position)) {
        state.driveNotice = '';
        window.dispatchEvent(new Event('city-vector-demonstrate'));
        return true;
      }
      if (nearGreenwayConsole(position)) {
        state.driveNotice = city.greenwayLab.advance().message;
        return true;
      }
      const prismConsole = prismConsoleAt(position);
      if (prismConsole !== null) {
        state.driveNotice = city.prism.interact(prismConsole).message;
        return true;
      }
      if (nearHelioConsole(position)) {
        state.driveNotice = city.helio.advance().message;
        return true;
      }
      if (nearAtelierConsole(position)) {
        state.driveNotice = city.atelier.interact().message;
        return true;
      }
      if (nearAquaConsole(position)) {
        state.driveNotice = city.aqua.interact().message;
        return true;
      }
      if (nearNestSwitch(position)) {
        state.driveNotice = city.nestHome.interact().message;
        return true;
      }
      if (nearLoopConsole(position)) {
        state.driveNotice = city.loopWorks.interact().message;
        return true;
      }
      if (nearWestMaterialConsole(position)) {
        state.driveNotice = city.westMaterial.interact().message;
        return true;
      }
      if (nearHarborConsole(position)) {
        state.driveNotice = city.harbor.interact().message;
        return true;
      }
      if (nearDriftConsole(position)) {
        state.driveNotice = city.drift.interact().message;
        return true;
      }
      if (nearCoveCoffee(position)) {
        state.driveNotice = city.cove.interact().message;
        return true;
      }
      if (nearSignalConsole(position)) {
        state.driveNotice = city.signalStudio.interact().message;
        return true;
      }
      if (nearWeaveSample(position)) {
        state.driveNotice = city.weave.interact().message;
        return true;
      }
      if (nearSpokeCheck(position)) {
        state.driveNotice = city.spoke.interact().message;
        return true;
      }
      if (nearViaLight(position)) {
        state.driveNotice = city.via.interact().message;
        return true;
      }
      if (nearVeilControl(position)) {
        state.driveNotice = city.veil.interact().message;
        return true;
      }
      if (nearAtlasControl(position)) {
        state.driveNotice = city.atlas.interact().message;
        return true;
      }
      if (nearShellLocker(position)) {
        state.driveNotice = city.shell.interact().message;
        return true;
      }
      if (nearAeroControl(position)) {
        state.driveNotice = city.aero.interact().message;
        return true;
      }
      if (nearRinseMachine(position)) {
        state.driveNotice = city.rinse.interact().message;
        return true;
      }
      if (nearPluviaConsole(position)) {
        state.driveNotice = city.pluvia.interact().message;
        return true;
      }
      if (nearAccessConsole(position)) {
        state.driveNotice = city.access.interact().message;
        return true;
      }
      if (nearSwitchControl(position)) {
        state.driveNotice = city.railExhibit.interact().message;
        return true;
      }
      if (nearGridConsole(position)) {
        state.driveNotice = city.grid.interact().message;
        return true;
      }
      if (nearCoreConsole(position)) {
        state.driveNotice = city.core.interact().message;
        return true;
      }
      if (nearRelayConsole(position)) {
        state.driveNotice = city.relay.interact().message;
        return true;
      }
      if (nearFormConsole(position)) {
        state.driveNotice = city.form.interact().message;
        return true;
      }
      if (nearCircuitConsole(position)) {
        state.driveNotice = city.circuit.interact().message;
        return true;
      }
      if (nearIrisChoice(position)) {
        state.driveNotice = city.iris.interact().message;
        return true;
      }
      if (nearLumeWash(position)) {
        state.driveNotice = city.lume.interact().message;
        return true;
      }
      if (nearVoltControl(position)) {
        state.driveNotice = city.volt.interact().message;
        return true;
      }
      if (nearGrainWater(position)) {
        state.driveNotice = city.grain.interact().message;
        return true;
      }
      if (nearHoverControl(position)) {
        state.driveNotice = city.hover.interact().message;
        return true;
      }
      if (nearVerdeControl(position)) {
        state.driveNotice = city.verde.interact().message;
        return true;
      }
      if (nearZenithConsole(position)) {
        state.driveNotice = city.zenith.interact().message;
        return true;
      }
      if (nearMosaicCheckout(position) || nearMosaicGrow(position)) {
        state.driveNotice = city.mosaic.interact(position).message;
        return true;
      }
      if (nearCourtDispenser(position)) {
        state.driveNotice = city.court.interact().message;
        return true;
      }
      if (nearCoastalRefill(position)) {
        state.driveNotice = city.coastalRest.interact().message;
        return true;
      }
      if (nearCoastLabConsole(position)) {
        state.driveNotice = city.coastLab.interact().message;
        return true;
      }
      if (nearTideConsole(position, city.groundHeight)) {
        state.driveNotice = city.bayCoastCenter.interact().message;
        return true;
      }
      if (nearAetherDisplay(position) || nearAetherCheckout(position)) {
        state.driveNotice = '';
        window.dispatchEvent(new Event('city-aether-shopping'));
        return true;
      }
      const cityGuide = cityHubGuideAt(position);
      if (cityGuide) {
        state.driveNotice = '';
        window.dispatchEvent(new CustomEvent('city-hub-guide', { detail: cityGuide.destination }));
        return true;
      }
      const play = city.basketball.interact(position, state.yaw);
      if (play) {
        if (play.action === 'shot') state.bodyYaw = state.yaw;
        state.driveNotice = play.message;
        return true;
      }
      const artwork = city.lightArt.interact(position);
      if (artwork) { state.driveNotice = artwork.message; return true; }
      const game = city.arcade.interact(position);
      if (game) { state.driveNotice = game.message; return true; }
      const exhibit = city.showroom.interact(position);
      if (exhibit) { state.driveNotice = exhibit.message; return true; }
      const loan = city.library.interact(position);
      if (loan) { state.driveNotice = loan.message; return true; }
      for (const service of city.lifts) {
        const lift = service.interact(position);
        if (!lift) continue;
        state.driveNotice = lift.message;
        if (lift.action === 'board') {
          activeLift = service;
          city.basketball.drop();
          lastWalk = { x: position.x, z: position.z };
          leaveGroundOverview();
          walkView = state.view;
          walkDistance = state.followDistance;
          walkPitch = state.pitch;
          state.mode = 'lift';
          state.view = 'first';
          rig.reset();
        }
        return true;
      }
      const trainBoarding = city.railService.tryBoard(position, obstaclesAt, city.limit);
      const boarding = trainBoarding || city.busService.tryBoard(position, obstaclesAt, city.limit);
      if (boarding) {
        if (!boarding.ok) { state.driveNotice = boarding.reason; return false; }
        city.basketball.drop();
        lastWalk = { x: position.x, z: position.z };
        leaveGroundOverview();
        walkView = state.view;
        walkDistance = state.followDistance;
        walkPitch = state.pitch;
        state.mode = trainBoarding ? 'train' : 'bus';
        state.view = 'first';
        state.driveNotice = '';
        rig.reset();
        return true;
      }
      const cycle = bicycle.enter(position);
      if (cycle) {
        if (!cycle.ok) { state.driveNotice = cycle.reason; return false; }
        city.basketball.drop();
        lastWalk = { x: position.x, z: position.z };
        leaveGroundOverview();
        walkView = state.view;
        walkDistance = state.followDistance;
        walkPitch = state.pitch;
        state.mode = 'bike';
        state.view = 'third';
        state.followDistance = 5.5;
        state.yaw = state.bodyYaw = state.vehicleHeading = bicycle.heading;
        state.bicyclePitch = bicycle.group.rotation.x;
        state.bicycleRoll = bicycle.group.rotation.z;
        state.bicycleLean = bicycle.lean;
        state.bicyclePhase = bicycle.pedalPhase;
        state.bicycleSteering = bicycle.steeringAngle;
        state.pitch = -0.18;
        state.driveNotice = '';
        state.driveExitPending = false;
        position.set(bicycle.group.position.x, bicycle.group.position.y + EYE_HEIGHT, bicycle.group.position.z);
        rig.reset();
        return true;
      }
      const result = vehicle.enter(position);
      if (!result.ok) { state.driveNotice = result.reason; return false; }
      city.basketball.drop();
      lastWalk = { x: position.x, z: position.z };
      leaveGroundOverview();
      walkView = state.view;
      walkDistance = state.followDistance;
      walkPitch = state.pitch;
      state.mode = 'drive';
      state.view = 'third';
      state.followDistance = 9;
      state.yaw = state.vehicleHeading = vehicle.heading;
      state.pitch = -0.22;
      state.driveNotice = '';
      state.driveExitPending = false;
      position.set(vehicle.group.position.x, vehicle.group.position.y + 1.25, vehicle.group.position.z);
      rig.reset();
      return true;
    }
    if (state.mode === 'lift') {
      const result = activeLift.interact(position);
      state.driveNotice = result.message;
      return true;
    }
    if (state.mode === 'train' || state.mode === 'bus') {
      const service = state.mode === 'train' ? city.railService : city.busService;
      const result = service.tryExit(position, groundAt, obstaclesAt, city.limit);
      if (!result.ok) { state.driveNotice = result.reason; return false; }
      lastWalk = { x: position.x, z: position.z };
      state.mode = 'walk';
      state.view = walkView;
      state.followDistance = walkDistance;
      state.pitch = walkPitch;
      state.driveNotice = '';
      rig.reset();
      return true;
    }
    if (state.mode !== 'drive' && state.mode !== 'bike') return false;
    if (Math.abs(state.mode === 'bike' ? bicycle.speed : vehicle.speed) > 0.05) {
      state.driveExitPending = true;
      state.driveNotice = '正在停车，停稳后下车';
      return true;
    }
    return state.mode === 'bike' ? exitBicycle() : exitVehicle();
  }
  function toggleFlight() {
    if (state.observing) { state.driveNotice = '请先返回角色，再切换飞行'; return false; }
    if (state.mode === 'lift') { state.driveNotice = '请先等电梯到站并走出轿厢，再开启飞行'; return false; }
    if (state.mode === 'train' || state.mode === 'bus') {
      state.driveNotice = `请先等${state.mode === 'train' ? '列车' : '公交'}停靠并下车，再开启飞行`;
      return false;
    }
    if (state.mode === 'drive' || state.mode === 'bike') {
      state.driveNotice = '请先按 E 下车，再开启飞行';
      return false;
    }
    if (state.mode === 'walk') {
      city.basketball.drop();
      if (state.jumping) resetJump();
      else lastWalk = { x: position.x, z: position.z };
      leaveGroundOverview();
      walkView = state.view;
      walkDistance = state.followDistance;
      walkPitch = state.pitch;
      state.view = 'first';
      state.mode = 'fly';
      state.landingBlocked = false;
      rig.reset();
      return true;
    }
    const landingSurface = (x, z) => {
      const ground = groundAt(x, z);
      if (ground === null) return null;
      const flightFeet = position.y - EYE_HEIGHT, flightHead = position.y + PLAYER_WALK_HEAD_ABOVE_EYE;
      const flightCenter = (flightFeet + flightHead) / 2;
      const vertical = landingSlabsAt(x, z, PLAYER_RADIUS).concat(city.nearbyLayerObstacles ? city.nearbyLayerObstacles(x, z) : []);
      const references = [Math.max(ground, flightFeet)];
      for (const box of vertical) {
        if (box.minY > flightCenter && box.minY < flightHead && !isWalkable(x, z, [box], city.limit)) {
          const reference = box.minY - EYE_HEIGHT - PLAYER_WALK_HEAD_ABOVE_EYE - 0.02;
          if (reference >= ground) references.push(reference);
        }
      }
      references.sort((a, b) => b - a);
      for (const reference of references) {
        const surface = walkSurfaceAt(x, z, reference);
        if (surface === null) continue;
        const landingHead = surface + EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE;
        const roofs = vertical.filter((box) => box.minY > landingHead - 0.01 && box.minY <= flightCenter + 0.01);
        if (isWalkable(x, z, roofs, city.limit)) return surface;
      }
      return null;
    };
    const landingObstacles = (x, z) => {
      const height = landingSurface(x, z);
      return height === null ? obstaclesAt(x, z) : walkObstaclesAt(x, z, height);
    };
    let horizontalBlockers, lowerFlightEye;
    const dynamicHeights = new Map();
    const clearLandingPath = (x, z) => {
      if (x === position.x && z === position.z) return true;
      if (!horizontalBlockers) {
        const boxes = new Set();
        for (const dx of [-64, -32, 0, 32, 64]) for (const dz of [-64, -32, 0, 32, 64]) {
          const px = position.x + dx, pz = position.z + dz;
          for (const box of landingSlabsAt(px, pz)) boxes.add(box);
          for (const box of obstaclesAt(px, pz)) boxes.add(box);
          for (const box of city.nearbyLayerObstacles ? city.nearbyLayerObstacles(px, pz) : []) boxes.add(box);
        }
        horizontalBlockers = [...boxes].filter((box) => box.kind !== 'water' &&
          (!['pedestrian', 'vehicle', 'player-vehicle'].includes(box.kind) || Number.isFinite(box.minY) && Number.isFinite(box.maxY) || hasFlightBounds(box)));
      }
      const minX = Math.min(position.x, x) - PLAYER_RADIUS, maxX = Math.max(position.x, x) + PLAYER_RADIUS;
      const minZ = Math.min(position.z, z) - PLAYER_RADIUS, maxZ = Math.max(position.z, z) + PLAYER_RADIUS;
      const clearAt = (eye) => !horizontalBlockers.some((box) => {
        if (box.minX >= maxX || box.maxX <= minX || box.minZ >= maxZ || box.maxZ <= minZ) return false;
        const dynamic = hasFlightBounds(box);
        if (dynamic && !landingSweepBlocked(position.x, position.z, x, z, box)) return false;
        if (dynamic && !dynamicHeights.has(box)) dynamicHeights.set(box, flightBoundsFor(box));
        const height = dynamicHeights.get(box);
        return eye - EYE_HEIGHT < (height?.maxY ?? box.flightMaxY ?? box.maxY ?? box.cameraMaxY ?? Infinity) &&
          eye + PLAYER_WALK_HEAD_ABOVE_EYE > (height?.minY ?? box.minY ?? -Infinity) &&
          (dynamic || landingSweepBlocked(position.x, position.z, x, z, box));
      });
      if (clearAt(position.y)) return true;
      if (lowerFlightEye === undefined) {
        lowerFlightEye = null;
        const floor = landingSurface(position.x, position.z);
        if (floor !== null && floor + EYE_HEIGHT < position.y && supported(position.x, position.z, floor) &&
            isWalkable(position.x, position.z, walkObstaclesAt(position.x, position.z, floor), city.limit)) {
          lowerFlightEye = floor + EYE_HEIGHT;
        }
      }
      return lowerFlightEye !== null && landingSurface(x, z) + EYE_HEIGHT <= lowerFlightEye + 0.2 && clearAt(lowerFlightEye);
    };
    const nearbyGround = (x, z) => {
      const height = landingSurface(x, z);
      return Math.hypot(x - position.x, z - position.z) <= 64 && height !== null && supported(x, z, height) &&
        isWalkable(x, z, walkObstaclesAt(x, z, height), city.limit) && clearLandingPath(x, z);
    };
    let safe = findWalkablePosition(position.x, position.z, landingObstacles, city.limit, nearbyGround);
    if (!safe && nearbyGround(lastWalk.x, lastWalk.z) && isWalkable(lastWalk.x, lastWalk.z, landingObstacles(lastWalk.x, lastWalk.z), city.limit)) safe = lastWalk;
    if (!safe) { state.landingBlocked = true; return false; }
    state.landingBlocked = false;
    if (state.flightOverview) toggleFlightOverview();
    position.set(safe.x, landingSurface(safe.x, safe.z) + EYE_HEIGHT, safe.z);
    lastWalk = safe;
    state.mode = 'walk';
    state.view = walkView;
    state.followDistance = walkDistance;
    state.pitch = walkPitch;
    manualWalkLook = true;
    rig.reset();
    return true;
  }

  function travelTo(x, z, observerHeight) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new TypeError('地图定位需要有效的世界坐标');
    if (state.observing) {
      if (Math.abs(x) > city.limit || Math.abs(z) > city.limit) { state.travelNotice = '目的地超出地图范围'; return false; }
      const safe = findObserverMapPosition(x, z, { camera, city, yaw: state.yaw, pitch: state.pitch, groundAt, obstaclesAt: cameraObstaclesAt });
      if (!safe) { state.travelNotice = '附近没有可用的镜头位置'; return false; }
      camera.position.set(safe.x, safe.y, safe.z);
      state.travelNotice = '';
      return true;
    }
    if (state.mode === 'lift') {
      state.travelNotice = '';
      state.driveNotice = '请先等电梯到站并走出轿厢，再使用地图快速定位';
      return false;
    }
    if (state.mode === 'drive' || state.mode === 'bike' || state.mode === 'train' || state.mode === 'bus') {
      state.travelNotice = '';
      state.driveNotice = '请先下车，再使用地图快速定位';
      return false;
    }
    if (Math.abs(x) > city.limit || Math.abs(z) > city.limit) {
      state.travelNotice = '目的地超出地图范围';
      return false;
    }
    if (state.mode === 'fly') {
      const altitude = observerHeight === undefined ? position.y : Math.min(observerHeight, MAX_FLIGHT_HEIGHT);
      const floorAt = observerHeight === undefined ? flightFloor : (px, pz) => Math.max(...[[0, 0], [-PLAYER_RADIUS, 0], [PLAYER_RADIUS, 0], [0, -PLAYER_RADIUS], [0, PLAYER_RADIUS]]
        .map(([dx, dz]) => groundAt(px + dx, pz + dz) ?? 0.1)) + EYE_HEIGHT;
      const solidObstacles = (px, pz) => {
        const height = Math.max(altitude, floorAt(px, pz));
        const feet = height - EYE_HEIGHT;
        const supportedTop = (top) => {
          if (!Number.isFinite(top) || Math.abs(feet - top) > 1e-6) return false;
          const surface = walkSurfaceAt(px, pz, feet);
          return surface !== null && Math.abs(surface - top) <= 1e-6;
        };
        const solids = obstaclesAt(px, pz).concat(city.nearbyLayerObstacles ? city.nearbyLayerObstacles(px, pz) : []).filter((box) => {
          if (box.kind === 'water') return false;
          const top = box.flightMaxY ?? box.maxY ?? box.cameraMaxY;
          return (!Number.isFinite(top) || feet <= top + 0.1) && (box.minY === undefined || height + PLAYER_HEAD_ABOVE_EYE >= box.minY) && !supportedTop(top);
        });
        for (const volume of city.flightTravelExclusions ?? []) {
          if (height + PLAYER_HEAD_ABOVE_EYE >= volume.minY && feet <= volume.maxY + 0.1 && !supportedTop(volume.maxY)) solids.push(volume);
        }
        return solids;
      };
      const safe = findWalkablePosition(x, z, solidObstacles, city.limit,
        (px, pz) => Math.hypot(px - x, pz - z) <= 64 && (observerHeight === undefined || floorAt(px, pz) <= MAX_FLIGHT_HEIGHT));
      if (!safe) { state.travelNotice = '附近没有可用的镜头位置'; return false; }
      position.set(safe.x, Math.min(MAX_FLIGHT_HEIGHT, Math.max(altitude, floorAt(safe.x, safe.z))), safe.z);
      state.travelNotice = '';
      state.landingBlocked = false;
      rig.reset();
      return true;
    }
    const destinationFloor = (px, pz) => {
      const ground = groundAt(px, pz);
      if (ground === null || observerHeight === undefined) return ground;
      // A support surface may be up to 0.2 m above its reference foot height.
      return walkSurfaceAt(px, pz, Math.max(ground, observerHeight - 0.2));
    };
    const safeGround = (px, pz) => {
      if (Math.hypot(px - x, pz - z) > 64) return false;
      const center = destinationFloor(px, pz);
      if (center === null) return false;
      for (const [dx, dz] of [[0, 0], [-0.38, 0], [0.38, 0], [0, -0.38], [0, 0.38]]) {
        const height = destinationFloor(px + dx, pz + dz);
        if (height === null || (observerHeight !== undefined && city.isLayeredArea?.(px, pz) && Math.abs(height - center) > 0.24)) return false;
      }
      return true;
    };
    const groundObstacles = (px, pz) => {
      const height = destinationFloor(px, pz);
      return height === null ? obstaclesAt(px, pz) : walkObstaclesAt(px, pz, height);
    };
    const safe = findWalkablePosition(x, z, groundObstacles, city.limit, safeGround);
    if (!safe) {
      state.travelNotice = '附近没有安全的步行位置';
      return false;
    }
    city.basketball.drop();
    position.set(safe.x, destinationFloor(safe.x, safe.z) + EYE_HEIGHT, safe.z);
    manualWalkLook = true;
    resetJump();
    lastWalk = { x: safe.x, z: safe.z };
    state.travelNotice = '';
    state.landingBlocked = false;
    rig.reset();
    return true;
  }

  function observeFromAbove(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new TypeError('地图观察需要有效的世界坐标');
    if (Math.abs(x) > city.limit || Math.abs(z) > city.limit) { state.travelNotice = '目的地超出地图范围'; return false; }
    state.travelNotice = '';
    if (!state.observing && !toggleObservation()) return false;
    let height = Math.max(220, (groundAt(x, z) ?? 0) + 150);
    for (const box of cameraObstaclesAt(x, z)) {
      if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) continue;
      for (const top of [box.maxY, box.flightMaxY, box.cameraMaxY]) {
        if (Number.isFinite(top)) height = Math.max(height, top + 80);
      }
    }
    camera.position.set(x, Math.min(MAX_OBSERVATION_HEIGHT, height), z);
    if (!state.flightOverview) toggleFlightOverview();
    state.travelNotice = '';
    return true;
  }

  function lookAtWaypoint(x, z, height) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || height !== undefined && !Number.isFinite(height)) throw new TypeError('地图观察需要有效的世界坐标');
    if (Math.abs(x) > city.limit || Math.abs(z) > city.limit) { state.travelNotice = '目的地超出地图范围'; return false; }
    const targetY = height === undefined ? groundAt(x, z) ?? 0 : height;
    const dx = x - camera.position.x, dy = targetY - camera.position.y, dz = z - camera.position.z;
    const horizontal = Math.hypot(dx, dz);
    if (Math.hypot(horizontal, dy) < 0.001) { state.travelNotice = '镜头已位于选点'; return false; }
    state.travelNotice = '';
    if (!state.observing && !toggleObservation()) return false;
    if (horizontal > 0.001) state.yaw = Math.atan2(-dx, -dz);
    const pitch = THREE.MathUtils.clamp(Math.atan2(dy, horizontal), -LOOK_LIMIT, LOOK_LIMIT);
    if (pitch !== state.pitch) state.flightOverview = false;
    state.pitch = pitch;
    state.driveNotice = '';
    return true;
  }

  function travelToObservation() {
    if (!state.started || !state.observing) return false;
    if (state.mode === 'drive' || state.mode === 'bike' || state.mode === 'train' || state.mode === 'bus') {
      state.driveNotice = '请先返回角色并下车，再前往观察位置';
      return false;
    }
    let arrived;
    state.observing = false;
    try { arrived = travelTo(camera.position.x, camera.position.z, camera.position.y); }
    finally { state.observing = true; }
    if (!arrived) {
      state.driveNotice = state.mode === 'fly' && state.travelNotice === '附近没有可用的镜头位置'
        ? '观察位置附近没有安全的飞行位置' : state.travelNotice;
      return false;
    }
    const heading = state.yaw, pitch = state.pitch, observedOverview = state.flightOverview, observedHorizontal = state.horizontalFlight;
    const movementChanged = savedObservation.movementChanged;
    const observedOverviewPitch = overviewPitch, observedOverviewHorizontal = overviewHorizontal;
    toggleObservation();
    state.yaw = heading;
    if (state.mode === 'fly' && observedOverview) {
      state.flightOverview = state.horizontalFlight = true;
      overviewPitch = observedOverviewPitch;
      overviewHorizontal = observedOverviewHorizontal;
    } else if (state.mode === 'fly' && movementChanged) {
      state.flightOverview = false;
      state.horizontalFlight = observedHorizontal;
    } else if (state.flightOverview && Math.abs(state.pitch - pitch) > 0.000001) state.flightOverview = false;
    if (state.groundOverview && Math.abs(state.pitch - pitch) > 0.000001) state.groundOverview = false;
    state.pitch = pitch;
    return true;
  }

  start.addEventListener('click', () => {
    state.started = true;
    intro.hidden = true;
    hud.hidden = false;
    touchControls.hidden = !coarse;
    if (!coarse) lockPointer();
  });
  window.addEventListener('keydown', (event) => {
    if (!state.started) return;
    if (event.code === 'KeyO') {
      if (!event.repeat) toggleObservation();
      event.preventDefault();
    } else if (event.code === 'KeyG' && state.observing) {
      if (!event.repeat) travelToObservation();
      event.preventDefault();
    } else if (event.code === 'KeyE' && state.mode !== 'fly' && !state.observing) {
      if (!event.repeat) toggleDrive();
      event.preventDefault();
    } else if (event.code === 'KeyH' && (state.mode === 'fly' || state.observing)) {
      if (!event.repeat) toggleHorizontalFlight();
      event.preventDefault();
    } else if (event.code === 'KeyB' && (state.mode === 'fly' || state.observing || state.view === 'third' && ['walk', 'drive', 'bike'].includes(state.mode))) {
      if (!event.repeat) toggleFlightOverview();
      event.preventDefault();
    } else if (event.code === 'KeyV' || event.code === 'KeyF') {
      if (!event.repeat) {
        if (event.code === 'KeyV') toggleView();
        else toggleFlight();
      }
      event.preventDefault();
    } else if (event.code === 'Space' && state.mode === 'walk' && !state.observing) {
      if (!event.repeat) jump();
      event.preventDefault();
    } else if ((event.code === 'BracketLeft' || event.code === 'BracketRight') && !state.observing && state.view === 'third' && !event.ctrlKey && !event.metaKey) {
      scaleDistance(1.13 ** (event.code === 'BracketRight' ? 1 : -1));
      event.preventDefault();
    } else if (['Minus', 'Equal', 'NumpadSubtract', 'NumpadAdd'].includes(event.code) && (state.observing || state.mode === 'fly') && !event.ctrlKey && !event.metaKey) {
      scaleSpeed(1.35 ** (event.code === 'Equal' || event.code === 'NumpadAdd' ? 1 : -1));
      event.preventDefault();
    } else if (HELD_KEYS.includes(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', clearInput);

  canvas.addEventListener('pointerdown', (event) => {
    if (!state.started) return;
    if (event.pointerType === 'touch') {
      touchControls.hidden = false;
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      resetTouchReference();
      return;
    }
    if (document.pointerLockElement !== canvas) {
      lookPointer = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === 'mouse') lockPointer();
    }
  });
  window.addEventListener('pointermove', (event) => {
    if (!state.started) return;
    if (event.pointerType === 'touch' && touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size >= 2) {
        const distance = touchDistance(), ratio = distance / pinchDistance;
        if (state.observing) scaleSpeed(ratio);
        else if (state.view === 'third') scaleDistance(1 / ratio);
        else if (state.mode === 'fly') scaleSpeed(ratio);
        pinchDistance = distance;
      } else if (event.pointerId === lookPointer) {
        look(event.clientX - lastX, event.clientY - lastY);
        lastX = event.clientX;
        lastY = event.clientY;
      }
    } else if (document.pointerLockElement === canvas && event.pointerType === 'mouse') {
      look(event.movementX, event.movementY);
    } else if (event.pointerId === lookPointer) {
      look(event.clientX - lastX, event.clientY - lastY);
      lastX = event.clientX;
      lastY = event.clientY;
    }
  });
  function releaseLook(event) {
    if (touches.delete(event.pointerId)) resetTouchReference();
    else if (event.pointerId === lookPointer) lookPointer = null;
  }
  window.addEventListener('pointerup', releaseLook);
  window.addEventListener('pointercancel', releaseLook);
  canvas.addEventListener('lostpointercapture', releaseLook);
  canvas.addEventListener('wheel', (event) => {
    if (!state.started) return;
    const raw = event.shiftKey && event.deltaY === 0 ? event.deltaX : event.deltaY;
    const pixels = raw * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
    if (!state.observing && state.mode === 'fly' && state.view === 'third' && event.shiftKey) scaleDistance(1.13 ** (pixels / 100));
    else adjustPerspective((state.observing || state.mode === 'fly' ? -pixels : pixels) / 100);
    event.preventDefault();
  }, { passive: false });

  function moveStick(event) {
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * 0.35;
    const x = (event.clientX - rect.left - rect.width / 2) / radius;
    const y = (event.clientY - rect.top - rect.height / 2) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    state.stickX = x / length;
    state.stickY = y / length;
    knob.style.transform = `translate(${state.stickX * radius}px, ${state.stickY * radius}px)`;
  }
  function releaseStick(event) {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null;
    state.stickX = state.stickY = 0;
    knob.style.transform = '';
  }
  joystick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    moveStick(event);
  });
  joystick.addEventListener('pointermove', (event) => { if (event.pointerId === stickPointer) moveStick(event); });
  joystick.addEventListener('pointerup', releaseStick);
  joystick.addEventListener('pointercancel', releaseStick);
  joystick.addEventListener('lostpointercapture', releaseStick);

  function updateJump(delta, dx, dz) {
    const steps = Math.max(1, Math.ceil(delta / 0.025));
    const dt = delta / steps;
    for (let i = 0; i < steps && state.jumping; i += 1) {
      const oldX = position.x, oldZ = position.z, oldY = position.y;
      let nextY = oldY + jumpVelocity * dt - GRAVITY * dt * dt / 2;
      jumpVelocity -= GRAVITY * dt;
      const feet = Math.min(oldY, nextY) - EYE_HEIGHT;
      const obstacles = walkObstaclesAt(oldX, oldZ, feet);
      movePlayer(position, dx / steps, dz / steps, obstacles, city.limit, supported,
        (x, z) => canJumpThrough(x, z, obstacles, feet));
      let ceiling = ceilingAt(position.x, position.z);
      if (ceiling < oldY - 0.001) {
        position.x = oldX;
        position.z = oldZ;
        ceiling = ceilingAt(oldX, oldZ);
      }
      if (nextY > ceiling) {
        nextY = ceiling;
        jumpVelocity = Math.min(0, jumpVelocity);
      }
      const landing = walkSurfaceAt(position.x, position.z, Math.max(oldY, nextY) - EYE_HEIGHT);
      if (landing !== null && jumpVelocity <= 0 && oldY >= landing + EYE_HEIGHT - 0.02 && nextY <= landing + EYE_HEIGHT &&
          isWalkable(position.x, position.z, walkObstaclesAt(position.x, position.z, landing), city.limit)) {
        position.y = landing + EYE_HEIGHT;
        lastWalk = { x: position.x, z: position.z };
        resetJump();
        continue;
      }
      const here = walkObstaclesAt(position.x, position.z, feet);
      const inObstacle = !isWalkable(position.x, position.z, here, city.limit);
      const railTop = Math.max(-Infinity, ...here.filter((box) => !isWalkable(position.x, position.z, [box], city.limit)).map((box) => box.cameraMaxY ?? Infinity));
      if (inObstacle && nextY - EYE_HEIGHT <= railTop + 0.04) {
        const safe = findWalkablePosition(jumpSafe.x, jumpSafe.z, (x, z) => walkObstaclesAt(x, z, feet), city.limit,
          (x, z) => Math.hypot(x - jumpSafe.x, z - jumpSafe.z) <= 2 && supported(x, z));
        if (safe) { position.x = safe.x; position.z = safe.z; }
        else { jumpVelocity = 0; nextY = oldY; }
      } else if (!inObstacle) {
        jumpSafe = { x: position.x, z: position.z };
        lastWalk = jumpSafe;
      }
      const ground = walkSurfaceAt(position.x, position.z, Math.max(oldY, nextY) - EYE_HEIGHT);
      if (ground !== null && nextY <= ground + EYE_HEIGHT && jumpVelocity <= 0 && isWalkable(position.x, position.z, walkObstaclesAt(position.x, position.z, ground), city.limit)) {
        position.y = ground + EYE_HEIGHT;
        resetJump();
      } else {
        position.y = nextY;
        state.jumpHeight = Math.max(0, position.y - EYE_HEIGHT - (ground ?? 0));
      }
    }
  }

  function updateMovement(delta) {
    if (state.mode !== 'walk' || state.observing || state.jumping) {
      vehicleBlockedTime = 0;
      if (state.driveNotice === VEHICLE_BLOCK_NOTICE) state.driveNotice = '';
    }
    let side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + state.stickX;
    let forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) - state.stickY;
    walkingInput = side !== 0 || forward !== 0;
    if (state.mode !== 'walk' || walkingInput && !state.observing) manualWalkLook = false;
    const flying = state.observing || state.mode === 'fly';
    let vertical = flying ? Number(keys.has('Space') || keys.has('KeyE')) - Number(keys.has('KeyC') || keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight')) + verticalTouch : 0;
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const precision = keys.has('AltLeft') || keys.has('AltRight');
    if (state.mode === 'drive' && !state.observing) {
      const turn = vehicle.update(delta, forward, side, sprint, state.driveExitPending, city.rainStrength);
      state.yaw += turn;
      state.vehicleHeading = vehicle.heading;
      state.driveSpeed = Math.abs(vehicle.speed) * 3.6;
      position.set(vehicle.group.position.x, vehicle.group.position.y + 1.25, vehicle.group.position.z);
      if (state.driveExitPending && Math.abs(vehicle.speed) <= 0.05) exitVehicle();
      return Math.abs(vehicle.speed) > 0.1;
    }
    if (state.mode === 'bike' && !state.observing) {
      const turn = bicycle.update(delta, forward, side, sprint, state.driveExitPending);
      state.yaw += turn;
      state.bodyYaw = state.vehicleHeading = bicycle.heading;
      state.bicyclePhase = bicycle.pedalPhase;
      state.bicyclePitch = bicycle.group.rotation.x;
      state.bicycleRoll = bicycle.group.rotation.z;
      state.bicycleLean = bicycle.lean;
      state.bicycleSteering = bicycle.steeringAngle;
      state.driveSpeed = Math.abs(bicycle.speed) * 3.6;
      position.set(bicycle.group.position.x, bicycle.group.position.y + EYE_HEIGHT, bicycle.group.position.z);
      if (state.driveExitPending && Math.abs(bicycle.speed) <= 0.05) exitBicycle();
      return Math.abs(bicycle.speed) > 0.1;
    }
    const magnitude = Math.hypot(side, forward, vertical);
    if (magnitude > 1) { side /= magnitude; forward /= magnitude; vertical /= magnitude; }
    const speed = flying ? (state.observing ? state.observeSpeed : state.flySpeed) * (precision ? 0.2 : sprint ? 3 : 1) : WALK_SPEED * (precision ? 0.35 : sprint ? 1.85 : 1);
    const viewFlight = flying && !state.horizontalFlight;
    const pitchFactor = viewFlight ? Math.cos(state.pitch) : 1;
    const dx = (Math.cos(state.yaw) * side - Math.sin(state.yaw) * forward * pitchFactor) * speed * delta;
    const dz = (-Math.sin(state.yaw) * side - Math.cos(state.yaw) * forward * pitchFactor) * speed * delta;
    if (state.observing) {
      const x = THREE.MathUtils.clamp(camera.position.x + dx, -city.limit, city.limit);
      const z = THREE.MathUtils.clamp(camera.position.z + dz, -city.limit, city.limit);
      const y = THREE.MathUtils.clamp(camera.position.y + (vertical + (viewFlight ? forward * Math.sin(state.pitch) : 0)) * speed * delta, (groundAt(x, z) ?? 0) + 0.3, MAX_OBSERVATION_HEIGHT);
      camera.position.set(x, y, z);
      camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
      return false;
    }
    const oldX = position.x, oldZ = position.z;
    let vehicleCausedBlock = false;
    if (state.mode === 'train') {
      city.railService.movePassenger(position, dx, dz);
    } else if (state.mode === 'bus') {
      city.busService.movePassenger(position, dx, dz);
    } else if (state.mode === 'lift') {
      const exited = activeLift.movePassenger(position, dx, dz, (x, z, feet) => {
        const ground = walkSurfaceAt(x, z, feet);
        return ground !== null && Math.abs(ground - feet) < 0.1 && isWalkable(x, z, walkObstaclesAt(x, z, feet), city.limit);
      });
      if (exited) {
        lastWalk = { x: position.x, z: position.z };
        activeLift = null;
        state.mode = 'walk';
        state.view = walkView;
        state.followDistance = walkDistance;
        state.pitch = walkPitch;
        state.driveNotice = '';
        rig.reset();
      }
    } else if (state.mode === 'fly') {
      const x = Math.max(-city.limit, Math.min(city.limit, position.x + dx));
      const z = Math.max(-city.limit, Math.min(city.limit, position.z + dz));
      const y = Math.max(flightFloor(x, z), Math.min(MAX_FLIGHT_HEIGHT, position.y + (vertical + (viewFlight ? forward * Math.sin(state.pitch) : 0)) * speed * delta));
      moveFlying(position, { x, y, z }, flightPath);
    } else {
      if (state.jumping) updateJump(delta, dx, dz);
      else {
        const feet = position.y - EYE_HEIGHT;
        const validStep = (x, z) => {
          const height = walkSurfaceAt(x, z, feet);
          if (height === null) return false;
          return !(city.isLayeredArea?.(x, z) || city.isLayeredArea?.(position.x, position.z)) || Math.abs(height - feet) <= 0.201;
        };
        movePlayer(position, dx, dz, obstaclesAt(position.x, position.z), city.limit, validStep,
          (x, z) => isWalkable(x, z, walkObstaclesAt(x, z, walkSurfaceAt(x, z, feet)), city.limit));
        position.y = walkSurfaceAt(position.x, position.z, feet) + EYE_HEIGHT;
        lastWalk = { x: position.x, z: position.z };
        const requested = Math.hypot(dx, dz);
        if (requested > 0.0001 && Math.hypot(position.x - oldX, position.z - oldZ) < requested * 0.1) {
          const scale = Math.min(0.25, requested) / requested;
          const nearby = walkObstaclesAt(position.x, position.z, position.y - EYE_HEIGHT);
          const vehicleAhead = nearby.some((box) => box.kind === 'vehicle' &&
            !isWalkable(position.x + dx * scale, position.z + dz * scale, [box], Infinity));
          if (vehicleAhead) {
            const probe = { x: position.x, z: position.z };
            movePlayer(probe, dx, dz, nearby, city.limit, validStep,
              (x, z) => isWalkable(x, z, walkObstaclesAt(x, z, walkSurfaceAt(x, z, feet)).filter((box) => box.kind !== 'vehicle'), city.limit));
            vehicleCausedBlock = Math.hypot(probe.x - position.x, probe.z - position.z) >= requested * 0.9;
          }
        }
      }
    }
    const distanceMoved = Math.hypot(position.x - oldX, position.z - oldZ);
    const moved = distanceMoved > 0.0001;
    if (moved) state.driveNotice = '';
    vehicleBlockedTime = vehicleCausedBlock ? vehicleBlockedTime + delta : 0;
    if (vehicleBlockedTime >= 1 && !state.driveNotice) state.driveNotice = VEHICLE_BLOCK_NOTICE;
    if (state.driveNotice === VEHICLE_BLOCK_NOTICE) {
      const nearVehicle = walkObstaclesAt(position.x, position.z, position.y - EYE_HEIGHT).some((box) => {
        if (box.kind !== 'vehicle') return false;
        const x = Math.max(box.minX, Math.min(position.x, box.maxX));
        const z = Math.max(box.minZ, Math.min(position.z, box.maxZ));
        return Math.hypot(position.x - x, position.z - z) < PLAYER_RADIUS + 0.8;
      });
      if (!nearVehicle) state.driveNotice = '';
    }
    if (moved) {
      const target = Math.atan2(-(position.x - oldX), -(position.z - oldZ));
      const diff = Math.atan2(Math.sin(target - state.bodyYaw), Math.cos(target - state.bodyYaw));
      state.bodyYaw += diff * Math.min(1, delta * 12);
    }
    return moved;
  }

  return {
    position,
    state,
    vehicle,
    bicycle,
    toggleFlight,
    toggleHorizontalFlight,
    toggleFlightOverview,
    toggleObservation,
    travelToObservation,
    toggleView,
    toggleDrive,
    jump,
    travelTo,
    observeFromAbove,
    lookAtWaypoint,
    adjustPerspective,
    clearInput,
    setVertical(value) { verticalTouch = value; },
    get focusPosition() { return state.observing ? camera.position : position; },
    get flightPath() { return flightPath; },
    syncPassengerCamera(delta) {
      if (state.mode === 'train' || state.mode === 'bus' || state.mode === 'lift') rig.update(position, state, false, delta, true);
    },
    update(delta) {
      flightPath = state.mode === 'fly' ? [] : null;
      const flightStart = flightPath ? { x: position.x, y: position.y, z: position.z } : null;
      if (state.started) {
        const horizontalLook = Number(keys.has('KeyL')) - Number(keys.has('KeyJ'));
        const verticalLook = Number(keys.has('KeyK')) - Number(keys.has('KeyI'));
        if (horizontalLook || verticalLook) look(horizontalLook, verticalLook, KEYBOARD_LOOK_SPEED * delta);
      }
      if (!state.started) walkingInput = false;
      const moving = state.started ? updateMovement(delta) : false;
      if (flightPath && !flightPath.length) flightPath.push({ from: flightStart, to: { x: position.x, y: position.y, z: position.z }, t0: 0, t1: 1 });
      vehicle.setCockpitView(state.mode === 'drive' && state.view === 'first' && !state.observing);
      rig.update(position, state, moving, delta, false, state.mode === 'walk' && !state.observing && (!state.started || walkingInput || manualWalkLook));
      const far = camera.position.y > HIGH_OVERVIEW_HEIGHT ? overviewFar : normalFar;
      if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    },
  };
}
