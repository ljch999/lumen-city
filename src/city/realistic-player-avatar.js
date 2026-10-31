import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { RIDE_RIGS } from '../standing-ride/ride-rig.js';
import { BICYCLE_MODEL_SCALE, bicycleGrip } from './bicycle.js';
import { DRIVER_SEAT, STEERING_WHEEL } from './vehicle-cabin.js';

const BIKE = RIDE_RIGS.tall.bike;
const MODEL_YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const REQUIRED_BONES = ['l', 'r'].flatMap((side) =>
  ['thigh', 'calf', 'foot', 'upperarm', 'lowerarm', 'hand'].map((name) => `${name}_${side}`));

function validateCharacter(model) {
  const shoe = model.getObjectByName('shoes05');
  if (!shoe?.isSkinnedMesh || !shoe.geometry.attributes.position || !shoe.skeleton) {
    throw new Error('城市人物模型缺少可蒙皮鞋子 shoes05 或顶点数据');
  }
  const boundBones = new Set(shoe.skeleton.bones.map((bone) => bone.name));
  const missing = REQUIRED_BONES.filter((name) => !model.getObjectByName(name)?.isBone || !boundBones.has(name));
  if (missing.length) throw new Error(`城市人物模型缺少已绑定骨骼：${missing.join(', ')}`);
}

function createContactShadow() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
    const radius = Math.hypot((x - 31.5) / 31.5, (y - 31.5) / 31.5);
    pixels[(y * 64 + x) * 4 + 3] = Math.round(Math.max(0, 1 - radius) ** 2 * 105);
  }
  const texture = new THREE.DataTexture(pixels, 64, 64, THREE.RGBAFormat);
  texture.needsUpdate = true;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.85, 0.64),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  shadow.name = 'contact shadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  return shadow;
}

function createPlayerMotion(model, groundAt) {
  const group = new THREE.Group();
  group.name = 'city explorer';
  const shadow = createContactShadow();
  const body = new THREE.Group();
  body.name = 'animated body';
  group.add(shadow, body);
  body.add(model);
  model.rotation.y = Math.PI;

  const shoe = model.getObjectByName('shoes05');
  const bone = (name) => model.getObjectByName(name);
  const legs = ['l', 'r'].map((side, i) => ({
    side: i ? 1 : -1, hip: bone(`thigh_${side}`), knee: bone(`calf_${side}`),
    foot: bone(`foot_${side}`), sole: [],
  }));
  const arms = ['l', 'r'].map((side) => ({
    upper: bone(`upperarm_${side}`), lower: bone(`lowerarm_${side}`), hand: bone(`hand_${side}`),
  }));
  const positions = shoe.geometry.attributes.position;
  let minY = Infinity;
  for (let i = 0; i < positions.count; i += 1) minY = Math.min(minY, positions.getY(i));
  for (let i = 0; i < positions.count; i += 1) {
    if (positions.getY(i) < minY + 0.018) legs[positions.getX(i) > 0 ? 0 : 1].sole.push(i);
  }
  if (legs.some((leg) => !leg.sole.length)) throw new Error('城市人物模型缺少左右鞋底顶点');

  group.updateWorldMatrix(true, true);
  shoe.updateMatrixWorld(true);
  for (const leg of legs) {
    const ankle = leg.foot.getWorldPosition(new THREE.Vector3());
    const wanted = ankle.clone().add(new THREE.Vector3(0, -0.091, -0.06));
    const point = new THREE.Vector3();
    let closest = Infinity;
    for (const vertex of leg.sole) {
      shoe.getVertexPosition(vertex, point);
      shoe.localToWorld(point);
      const distance = point.distanceToSquared(wanted);
      if (distance < closest) {
        closest = distance;
        leg.pedalOffset = point.clone().sub(ankle);
      }
    }
  }

  const vec = new THREE.Vector3();
  const worldQ = new THREE.Quaternion();
  const footHeight = 0.091;
  let stride = 0, running = 0, walking = false, startTime = 0, previousMode = null;
  let previousX = 0, previousZ = 0, wasJumping = false, takeoff = null, landing = null, settling = null;
  const planted = [null, null], liftoff = [null, null], previousFoot = [null, null], startingFoot = [null, null];

  function placeFoot(leg, target, desiredRotation = null) {
    leg.hip.parent.updateWorldMatrix(true, false);
    const direction = leg.hip.parent.worldToLocal(target.clone()).sub(leg.hip.position);
    const upper = leg.knee.position, lower = leg.foot.position;
    const cosineTerm = upper.y * lower.y + upper.z * lower.z;
    const sineTerm = -upper.y * lower.z + upper.z * lower.y;
    const radius = Math.hypot(cosineTerm, sineTerm), angle = Math.atan2(sineTerm, cosineTerm);
    const maxLength = upper.clone().add(lower).length() - 0.00001;
    const distance = clamp(direction.length(), 0.13, maxLength);
    const cosine = clamp((distance ** 2 - upper.lengthSq() - lower.lengthSq() - 2 * upper.x * lower.x) / (2 * radius), -1, 1);
    leg.knee.rotation.set(clamp(angle + Math.acos(cosine), 0, 2.4), 0, 0);
    const rest = lower.clone().applyAxisAngle(X_AXIS, leg.knee.rotation.x).add(upper).normalize();
    leg.hip.quaternion.setFromUnitVectors(rest, direction.normalize());
    leg.foot.parent.updateWorldMatrix(true, false);
    leg.foot.parent.getWorldQuaternion(worldQ).invert();
    const facing = desiredRotation || group.getWorldQuaternion(new THREE.Quaternion()).multiply(MODEL_YAW);
    leg.foot.quaternion.copy(worldQ.multiply(facing));
    leg.foot.updateWorldMatrix(true, false);
  }

  function soleHeight(leg) {
    shoe.updateWorldMatrix(true, false);
    shoe.updateMatrixWorld(true);
    let height = Infinity;
    for (const vertex of leg.sole) {
      shoe.getVertexPosition(vertex, vec);
      shoe.localToWorld(vec);
      height = Math.min(height, vec.y);
    }
    return height;
  }

  function terrainAt(target, floor) {
    const center = groundAt(target.x, target.z);
    if (center === null || Math.abs(center - floor) > 0.5) return null;
    const radius = 0.12;
    const sample = (x, z) => {
      const value = groundAt(x, z);
      return value === null || Math.abs(value - center) > 0.25 ? center : value;
    };
    const dx = (sample(target.x + radius, target.z) - sample(target.x - radius, target.z)) / (2 * radius);
    const dz = (sample(target.x, target.z + radius) - sample(target.x, target.z - radius)) / (2 * radius);
    const normal = new THREE.Vector3(-dx, 1, -dz).normalize();
    const rotation = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, normal)
      .multiply(group.getWorldQuaternion(new THREE.Quaternion()).multiply(MODEL_YAW));
    return { x: target.x, z: target.z, height: center, dx, dz, rotation };
  }

  function soleClearance(leg, surface) {
    shoe.updateWorldMatrix(true, false);
    shoe.updateMatrixWorld(true);
    let clearance = Infinity;
    for (const vertex of leg.sole) {
      shoe.getVertexPosition(vertex, vec);
      shoe.localToWorld(vec);
      const height = surface.height + surface.dx * (vec.x - surface.x) + surface.dz * (vec.z - surface.z);
      clearance = Math.min(clearance, vec.y - height);
    }
    return clearance;
  }

  function targetFoot(leg, target, height, rotation = null, walkFloor = null) {
    const surface = walkFloor === null ? null : terrainAt(target, walkFloor);
    const adjusted = target.clone();
    if (surface) adjusted.y += surface.height - walkFloor;
    for (let i = 0; i < 2; i += 1) {
      placeFoot(leg, adjusted, rotation || surface?.rotation);
      adjusted.y += surface ? height - walkFloor - soleClearance(leg, surface) : height - soleHeight(leg);
    }
    placeFoot(leg, adjusted, rotation || surface?.rotation);
    return leg.foot.getWorldPosition(new THREE.Vector3());
  }

  function placeHand(arm, target) {
    arm.upper.parent.updateWorldMatrix(true, false);
    const direction = arm.upper.parent.worldToLocal(target.clone()).sub(arm.upper.position);
    const upper = arm.lower.position, lower = arm.hand.position;
    const cosineTerm = upper.y * lower.y + upper.z * lower.z;
    const sineTerm = -upper.y * lower.z + upper.z * lower.y;
    const angle = Math.atan2(sineTerm, cosineTerm), radius = Math.hypot(cosineTerm, sineTerm);
    const distance = clamp(direction.length(), 0.1, upper.length() + lower.length() - 0.001);
    const cosine = clamp((distance ** 2 - upper.lengthSq() - lower.lengthSq() - 2 * upper.x * lower.x) / (2 * radius), -1, 1);
    const candidates = [angle + Math.acos(cosine), angle - Math.acos(cosine)].filter((value) => value >= -2.1 && value <= 2.1);
    const bend = candidates.length ? candidates.sort((a, b) => Math.abs(a - 0.8) - Math.abs(b - 0.8))[0] : clamp(angle - Math.acos(cosine), -2.1, 2.1);
    arm.lower.rotation.set(bend, 0, 0);
    const rest = lower.clone().applyAxisAngle(X_AXIS, bend).add(upper).normalize();
    arm.upper.quaternion.setFromUnitVectors(rest, direction.normalize());
  }

  function baseArms(phase = 0, speedFactor = 0) {
    const runBlend = Math.min(1, speedFactor * 1.8);
    arms.forEach((arm, i) => {
      const sign = i ? -1 : 1;
      arm.upper.rotation.set(phase * sign * (0.14 + 0.55 * runBlend), 0, sign * -0.3);
      arm.lower.rotation.set(0.8 - 1.1 * runBlend, 0, 0);
    });
  }

  function applyBikePose(bicyclePhase, steeringAngle) {
    walking = false;
    planted.fill(null);
    liftoff.fill(null);
    const lean = -0.9;
    const hipY = BIKE.saddle.max[1] * BICYCLE_MODEL_SCALE + 0.10;
    const hipZ = -BIKE.seatTop[0] * BICYCLE_MODEL_SCALE;
    const pelvisY = 0.884, pelvisZ = -0.012;
    body.rotation.set(lean, 0, 0);
    body.position.set(0, hipY - pelvisY * Math.cos(lean) + pelvisZ * Math.sin(lean), hipZ - pelvisY * Math.sin(lean) - pelvisZ * Math.cos(lean));
    body.updateWorldMatrix(true, true);
    legs.forEach((leg, i) => {
      const angle = bicyclePhase + (leg.side < 0 ? Math.PI : 0);
      const pedalY = (BIKE.bottomBracket[1] + Math.sin(angle) * BIKE.crankLength + BIKE.pedalHalfThickness) * BICYCLE_MODEL_SCALE;
      const pedalZ = -(BIKE.bottomBracket[0] + Math.cos(angle) * BIKE.crankLength) * BICYCLE_MODEL_SCALE;
      const pedalX = leg.side * BIKE.pedalZ * BICYCLE_MODEL_SCALE;
      const pedal = group.localToWorld(new THREE.Vector3(pedalX, pedalY, pedalZ));
      const offset = leg.pedalOffset.clone().applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
      placeFoot(leg, pedal.sub(offset));
      const handle = group.localToWorld(bicycleGrip(leg.side, steeringAngle));
      placeHand(arms[i], handle);
    });
  }

  function applyDrivingPose(steeringAngle) {
    walking = false;
    planted.fill(null);
    liftoff.fill(null);
    body.rotation.set(0, 0, 0);
    body.position.set(0, -0.29, -0.1);
    legs.forEach((leg) => {
      leg.hip.rotation.set(-1.18, 0, 0);
      leg.knee.rotation.set(1.3, 0, 0);
      leg.foot.rotation.set(-0.12, 0, 0);
    });
    body.updateWorldMatrix(true, true);
    const wheel = new THREE.Euler(STEERING_WHEEL.pitch, 0, steeringAngle);
    arms.forEach((arm, index) => {
      const target = new THREE.Vector3(index ? 0.11 : -0.11, 0, 0).applyEuler(wheel);
      target.add(new THREE.Vector3(STEERING_WHEEL.x - DRIVER_SEAT.x, STEERING_WHEEL.y, STEERING_WHEEL.z - DRIVER_SEAT.z));
      group.localToWorld(target);
      placeHand(arm, target);
    });
  }

  function applyWalkingPose(speed, delta, dx, dz, jumpHeight, mode) {
    const length = 0.4 + speed * 0.44, reach = Math.min(0.27, length * 0.31), stance = reach * 2 / length;
    if (!walking) {
      settling = null;
      stride = stance / 2;
      legs.forEach((leg, i) => {
        startingFoot[i] = leg.foot.getWorldPosition(new THREE.Vector3());
        startingFoot[i].x -= dx;
        startingFoot[i].z -= dz;
      });
      planted[0] = startingFoot[0].clone();
      planted[1] = null;
      liftoff.fill(null);
      startTime = 0;
      walking = true;
    } else {
      stride = (stride + Math.hypot(dx, dz) / length) % 1;
    }
    const blend = THREE.MathUtils.smoothstep(startTime += delta, 0, 0.09);
    const phase = Math.sin(stride * Math.PI * 2);
    body.rotation.set(-0.14 * Math.min(1, running * 1.8), phase * 0.025, 0);
    body.position.set(0, -0.035 - reach * 0.2 + 0.015 * running * Math.cos(stride * Math.PI * 4), 0);
    let landingBlend = 1;
    if (landing) {
      landingBlend = THREE.MathUtils.smoothstep(landing.time += delta, 0, 0.3);
      body.position.lerpVectors(landing.position, body.position.clone(), landingBlend);
      body.quaternion.slerpQuaternions(landing.rotation, body.quaternion.clone(), landingBlend);
    }
    body.updateWorldMatrix(true, true);
    baseArms(phase, running);
    if (landing) arms.forEach((arm, i) => {
      arm.upper.quaternion.slerpQuaternions(landing.arms[i][0], arm.upper.quaternion.clone(), landingBlend);
      arm.lower.quaternion.slerpQuaternions(landing.arms[i][1], arm.lower.quaternion.clone(), landingBlend);
    });
    if (landingBlend === 1) landing = null;
    const floor = group.getWorldPosition(new THREE.Vector3()).y - jumpHeight;
    legs.forEach((leg, i) => {
      const cycle = (stride + i * 0.5) % 1;
      let target, lift = 0;
      if (cycle < stance) {
        if (!planted[i]) {
          planted[i] = previousFoot[i].clone();
          group.dispatchEvent({ type: 'footstep', speed, mode: previousMode });
        }
        liftoff[i] = null;
        target = planted[i].clone();
        target.y = floor + footHeight;
      } else {
        if (planted[i]) liftoff[i] = planted[i].clone();
        planted[i] = null;
        const t = (cycle - stance) / (1 - stance), smooth = t * t * (3 - 2 * t);
        lift = Math.sin(Math.PI * t) * (0.025 + running * 0.115);
        target = group.localToWorld(new THREE.Vector3(leg.side * 0.12, footHeight + lift, reach * (1 - 2 * smooth)));
        if (liftoff[i]) {
          const factor = THREE.MathUtils.smoothstep(t, 0.03, 0.18);
          target.x = THREE.MathUtils.lerp(liftoff[i].x, target.x, factor);
          target.z = THREE.MathUtils.lerp(liftoff[i].z, target.z, factor);
        }
        if (blend < 1) target.lerpVectors(startingFoot[i], target, blend);
      }
      previousFoot[i] = targetFoot(leg, target, floor + lift, null, mode === 'walk' ? floor : null);
    });
  }

  function captureFeet() {
    return legs.map((leg) => ({
      position: leg.foot.getWorldPosition(new THREE.Vector3()),
      soleY: soleHeight(leg),
      rotation: leg.foot.getWorldQuaternion(new THREE.Quaternion()),
    }));
  }

  function blendArms(from, blend) {
    arms.forEach((arm, i) => {
      arm.upper.quaternion.slerpQuaternions(from[i][0], arm.upper.quaternion.clone(), blend);
      arm.lower.quaternion.slerpQuaternions(from[i][1], arm.lower.quaternion.clone(), blend);
    });
  }

  function applyJumpPose(delta) {
    legs.forEach((leg, i) => {
      leg.hip.rotation.set(i ? -0.25 : 0.15, 0, leg.side * 0.1);
      leg.knee.rotation.set(0.55, 0, 0);
      leg.foot.rotation.set(-0.3, 0, 0);
      arms[i].upper.rotation.x = -0.25;
    });
    const blend = THREE.MathUtils.smoothstep(takeoff.time += delta, 0, 0.16);
    body.position.lerpVectors(takeoff.position, body.position.clone(), blend);
    body.quaternion.slerpQuaternions(takeoff.rotation, body.quaternion.clone(), blend);
    legs.forEach((leg, i) => [leg.hip, leg.knee, leg.foot].forEach((joint, j) =>
      joint.quaternion.slerpQuaternions(takeoff.legs[i][j], joint.quaternion.clone(), blend)));
    blendArms(takeoff.arms, blend);
  }

  function applyGroundPose(delta, jumpHeight, mode) {
    const floor = group.getWorldPosition(new THREE.Vector3()).y - jumpHeight;
    let landingBlend = 1, settleBlend = 1;
    if (!landing && settling) {
      settleBlend = THREE.MathUtils.smoothstep(settling.time += delta, 0, 0.3);
      body.position.lerpVectors(settling.position, body.position.clone(), settleBlend);
      body.quaternion.slerpQuaternions(settling.rotation, body.quaternion.clone(), settleBlend);
      blendArms(settling.arms, settleBlend);
      group.updateWorldMatrix(true, true);
    }
    if (landing) {
      landingBlend = THREE.MathUtils.smoothstep(landing.time += delta, 0, 0.3);
      body.position.lerpVectors(landing.position, body.position.clone(), landingBlend);
      body.quaternion.slerpQuaternions(landing.rotation, body.quaternion.clone(), landingBlend);
      blendArms(landing.arms, landingBlend);
      group.updateWorldMatrix(true, true);
    }
    legs.forEach((leg, i) => {
      const target = group.localToWorld(new THREE.Vector3(leg.side * 0.12, footHeight, 0));
      let desiredY = floor, desiredRotation = null;
      if (landing) {
        target.lerpVectors(landing.feet[i].position, target, landingBlend);
        desiredY = THREE.MathUtils.lerp(Math.max(floor, landing.feet[i].soleY), floor, landingBlend);
        const facing = group.getWorldQuaternion(new THREE.Quaternion()).multiply(MODEL_YAW);
        desiredRotation = landing.feet[i].rotation.clone().slerp(facing, landingBlend);
      } else if (settling) {
        target.lerpVectors(settling.feet[i].position, target, settleBlend);
        desiredY = THREE.MathUtils.lerp(Math.max(floor, settling.feet[i].soleY), floor, settleBlend) + Math.sin(Math.PI * settleBlend) * 0.025;
      }
      targetFoot(leg, target, desiredY, desiredRotation, mode === 'walk' ? floor : null);
    });
    if (landingBlend === 1) landing = null;
    if (settleBlend === 1) settling = null;
  }

  function update(moving, delta, mode, jumpHeight = 0, jumping = false, bicyclePhase = 0, steeringAngle = 0) {
    shadow.visible = mode === 'walk';
    shadow.position.y = 0.035 - jumpHeight;
    shadow.material.opacity = Math.max(0.3, 1 - jumpHeight * 0.45);
    const dx = group.position.x - previousX, dz = group.position.z - previousZ;
    const distance = Math.hypot(dx, dz);
    previousX = group.position.x;
    previousZ = group.position.z;
    const locomotion = mode === 'walk' || mode === 'train' || mode === 'bus' || mode === 'lift';
    if (previousMode !== mode || distance > delta * 12) {
      walking = false;
      settling = null;
      if (!jumping) { landing = null; takeoff = null; }
      planted.fill(null);
      liftoff.fill(null);
    }
    const speed = moving && locomotion && previousMode === mode && delta > 0 && distance <= delta * 12 ? distance / delta : 0;
    previousMode = mode;
    group.updateWorldMatrix(true, true);
    if (jumping && !wasJumping) {
      takeoff = {
        time: 0, position: body.position.clone(), rotation: body.quaternion.clone(),
        legs: legs.map((leg) => [leg.hip.quaternion.clone(), leg.knee.quaternion.clone(), leg.foot.quaternion.clone()]),
        arms: arms.map((arm) => [arm.upper.quaternion.clone(), arm.lower.quaternion.clone()]),
      };
      landing = null;
    } else if (!jumping && wasJumping) {
      landing = {
        time: 0, position: body.position.clone(), rotation: body.quaternion.clone(), feet: captureFeet(),
        arms: arms.map((arm) => [arm.upper.quaternion.clone(), arm.lower.quaternion.clone()]),
      };
      takeoff = null;
    }
    wasJumping = jumping;
    if (mode === 'bike') {
      applyBikePose(bicyclePhase, steeringAngle);
      return;
    }
    if (mode === 'drive') {
      applyDrivingPose(steeringAngle);
      return;
    }
    running = THREE.MathUtils.damp(running, clamp((speed - 2.2) / 3.5, 0, 1), 7, delta);
    if (speed > 0 && !jumping) {
      applyWalkingPose(speed, delta, dx, dz, jumpHeight, mode);
      return;
    }
    if (walking && locomotion && !jumping) {
      settling = {
        time: 0, position: body.position.clone(), rotation: body.quaternion.clone(),
        feet: legs.map((leg, i) => ({ position: previousFoot[i].clone(), soleY: soleHeight(leg) })),
        arms: arms.map((arm) => [arm.upper.quaternion.clone(), arm.lower.quaternion.clone()]),
      };
    }
    walking = false;
    planted.fill(null);
    liftoff.fill(null);
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    baseArms();
    body.updateWorldMatrix(true, true);
    if (jumping) applyJumpPose(delta);
    else applyGroundPose(delta, jumpHeight, mode);
  }

  function moveReference(dx, dy, dz) {
    previousX += dx;
    previousZ += dz;
    const offset = new THREE.Vector3(dx, dy, dz);
    for (const transition of [settling, landing]) if (transition) for (const foot of transition.feet) {
      foot.position.add(offset);
      foot.soleY += dy;
    }
    for (const feet of [planted, liftoff, previousFoot, startingFoot]) for (const foot of feet) {
      if (foot) foot.add(offset);
    }
  }

  return { group, update, moveReference };
}

let prototype, explorerPrototype;
let loading;
export function loadPlayerAvatarModel() {
  if (!loading) {
    loading = Promise.all(['city-human', 'city-explorer'].map((name) => {
      const url = new URL(`city-assets/characters/${name}.glb`, document.baseURI).href;
      return new GLTFLoader().loadAsync(url).then((gltf) => {
        if (!gltf.scene) throw new Error(`城市人物模型缺少场景：${url}`);
        validateCharacter(gltf.scene);
        return gltf.scene;
      });
    })).then(([base, explorer]) => {
      prototype = base;
      explorerPrototype = explorer;
    }).catch((error) => {
      loading = undefined;
      throw new Error(`城市人物模型加载失败：${error.message}`, { cause: error });
    });
  }
  return loading;
}

export function createPlayerAvatar(groundAt) {
  if (!prototype) throw new Error('城市人物模型尚未加载，请先等待 loadPlayerAvatarModel()');
  const model = cloneSkeleton(prototype);
  model.traverse((object) => { if (object.isSkinnedMesh) object.frustumCulled = false; });
  return createPlayerMotion(model, groundAt);
}

export function createExplorerAvatar(groundAt) {
  if (!explorerPrototype) throw new Error('城市主角模型尚未加载，请先等待 loadPlayerAvatarModel()');
  const model = cloneSkeleton(explorerPrototype);
  model.traverse((object) => { if (object.isSkinnedMesh) object.frustumCulled = false; });
  return createPlayerMotion(model, groundAt);
}
