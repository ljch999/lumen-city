import * as THREE from 'three';

const pose = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const SEATED_CALF = pose(1.3, 0, 0);
const SEATED_UPPER = [-1, 1].map((sign) => pose(-0.4, 0, sign * 0.5));
const SEATED_LOWER = pose(0.6, 0, 0);
const PHONE_UPPER = [-1, 1].map((sign) => pose(-0.75, 0, sign * 0.8));
const PHONE_LOWER = [-1, 1].map((sign) => pose(-0.5, -sign * 0.4, 0));
const PHONE_WRIST = [-1, 1].map((sign) => pose(0.4, sign * 0.4, sign * 0.8));
const PHONE_ROTATION = [-1, 1].map((sign) => new THREE.Quaternion(-0.37955, -sign * 0.55091, sign * 0.00072, 0.74326)
  .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)));
const FINGER_CURL = [0.2, 0.14, 0.1];
const X_AXIS = new THREE.Vector3(1, 0, 0);
const phoneBody = new THREE.BoxGeometry(0.07, 0.135, 0.012);
const phoneScreen = new THREE.PlaneGeometry(0.06, 0.12);
const caseMaterial = new THREE.MeshStandardMaterial({ color: 0x202a30, roughness: 0.4 });
const screenMaterial = new THREE.MeshBasicMaterial({ color: 0x85aebd });

export function createPedestrianPoses(avatar) {
  const body = avatar.getObjectByName('animated body');
  const head = avatar.getObjectByName('head');
  const spine = avatar.getObjectByName('spine_03');
  const shoe = avatar.getObjectByName('shoes05');
  const arms = ['l', 'r'].map((side) => ({
    upper: avatar.getObjectByName(`upperarm_${side}`),
    lower: avatar.getObjectByName(`lowerarm_${side}`),
    hand: avatar.getObjectByName(`hand_${side}`),
    fingers: ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((finger) =>
      [1, 2, 3].map((joint) => avatar.getObjectByName(`${finger}_0${joint}_${side}`))),
  }));
  const legs = ['l', 'r'].map((side) => ({
    thigh: avatar.getObjectByName(`thigh_${side}`),
    calf: avatar.getObjectByName(`calf_${side}`),
    foot: avatar.getObjectByName(`foot_${side}`),
  }));
  const device = new THREE.Group();
  device.name = 'detailed phone';
  const casing = new THREE.Mesh(phoneBody, caseMaterial);
  const screen = new THREE.Mesh(phoneScreen, screenMaterial);
  screen.position.z = 0.0062;
  device.add(casing, screen);
  device.visible = false;
  arms[0].hand.add(device);
  const positions = shoe.geometry.attributes.position;
  let minY = Infinity;
  for (let i = 0; i < positions.count; i += 1) minY = Math.min(minY, positions.getY(i));
  const sole = [[], []], feet = [[], []];
  for (let i = 0; i < positions.count; i += 1) {
    const side = positions.getX(i) > 0 ? 0 : 1;
    feet[side].push(i);
    if (positions.getY(i) < minY + 0.018) sole[side].push(i);
  }
  const vertex = new THREE.Vector3();
  const vehicleSpace = new THREE.Matrix4();
  const angle = new THREE.Euler(), thighPose = new THREE.Quaternion(), footPose = new THREE.Quaternion();
  const target = new THREE.Vector3(), direction = new THREE.Vector3(), normal = new THREE.Vector3();
  const rest = new THREE.Vector3(), worldRotation = new THREE.Quaternion(), footRotation = new THREE.Quaternion();
  const previousFoot = [null, null], smoothPosition = new THREE.Vector3();
  let time = 0, side = 0, previousBus;

  function placeFoot(leg, position) {
    leg.thigh.parent.updateWorldMatrix(true, false);
    direction.copy(position);
    leg.thigh.parent.worldToLocal(direction).sub(leg.thigh.position);
    const upper = leg.calf.position, lower = leg.foot.position;
    const c = upper.y * lower.y + upper.z * lower.z;
    const s = -upper.y * lower.z + upper.z * lower.y;
    const radius = Math.hypot(c, s), offset = Math.atan2(s, c);
    const distance = THREE.MathUtils.clamp(direction.length(), 0.13, rest.copy(upper).add(lower).length() - 0.00001);
    const cosine = THREE.MathUtils.clamp((distance ** 2 - upper.lengthSq() - lower.lengthSq() - 2 * upper.x * lower.x) / (2 * radius), -1, 1);
    leg.calf.rotation.set(THREE.MathUtils.clamp(offset + Math.acos(cosine), 0, 2.4), 0, 0);
    rest.copy(lower).applyAxisAngle(X_AXIS, leg.calf.rotation.x).add(upper).normalize();
    leg.thigh.quaternion.setFromUnitVectors(rest, direction.normalize());
    leg.foot.parent.updateWorldMatrix(true, false);
    leg.foot.parent.getWorldQuaternion(worldRotation).invert();
    leg.foot.quaternion.copy(worldRotation.multiply(footRotation));
  }

  function correctRamp(person, delta) {
    const bus = person.transit.bus.model.group;
    if (bus !== previousBus) { previousFoot.fill(null); previousBus = bus; }
    bus.updateWorldMatrix(true, false);
    vehicleSpace.copy(bus.matrixWorld).invert();
    vertex.copy(avatar.position).applyMatrix4(vehicleSpace);
    // The toe can reach the ramp before the person's origin crosses its edge.
    const reach = person.height * Math.max(1, person.build);
    if (vertex.x < 0.15 - reach || vertex.x > 1.3 + reach || Math.min(Math.abs(vertex.z + 3.4), Math.abs(vertex.z - 1.4)) > 0.73 + reach) { previousFoot.fill(null); return; }
    bus.getWorldQuaternion(worldRotation);
    normal.set(1.35 / 1.15, 1, 0).normalize().applyQuaternion(worldRotation);
    for (let i = 0; i < legs.length; i += 1) {
      const leg = legs[i];
      leg.foot.getWorldQuaternion(footRotation);
      leg.foot.getWorldPosition(target);
      // Keep the corrected ankle continuous in bus space as the walking solver changes surfaces.
      if (previousFoot[i] && delta > 0) {
        smoothPosition.copy(previousFoot[i]).applyMatrix4(bus.matrixWorld);
        const distance = smoothPosition.distanceTo(target);
        if (distance > delta * 3 && distance < 1) {
          target.lerpVectors(smoothPosition, target, delta * 3 / distance);
          placeFoot(leg, target);
        }
      }
      for (let iteration = 0; iteration < 4; iteration += 1) {
        avatar.updateWorldMatrix(true, true);
        shoe.updateMatrixWorld(true);
        let clearance = Infinity;
        for (const index of feet[i]) {
          shoe.getVertexPosition(index, vertex).applyMatrix4(shoe.matrixWorld).applyMatrix4(vehicleSpace);
          if (vertex.x < 0.15 || vertex.x > 1.3 || Math.min(Math.abs(vertex.z + 3.4), Math.abs(vertex.z - 1.4)) > 0.73) continue;
          clearance = Math.min(clearance, (vertex.y - ((1.3 - vertex.x) * 1.35 / 1.15 + 0.0616)) / Math.hypot(1, 1.35 / 1.15));
        }
        if (clearance >= -0.005) break;
        leg.foot.getWorldPosition(target).addScaledVector(normal, -clearance);
        placeFoot(leg, target);
      }
      previousFoot[i] ||= new THREE.Vector3();
      leg.foot.getWorldPosition(previousFoot[i]).applyMatrix4(vehicleSpace);
    }
  }

  return {
    assign(index) {
      previousFoot.fill(null); previousBus = null;
      side = index % 2;
      arms[side].hand.add(device);
      device.quaternion.copy(PHONE_ROTATION[side]);
      device.position.set((side ? 1 : -1) * 0.03, -0.045, 0.015).applyQuaternion(device.quaternion).add(new THREE.Vector3(0, -0.05, 0.075));
      device.visible = false;
    },
    update(person, delta) {
      time += delta;
      const sitting = person.seatBlend, checking = person.phoneBlend;
      spine.rotation.x = Math.sin(time * 1.5) * 0.008;
      head.rotation.x = checking * 0.38 + sitting * 0.025;
      head.rotation.y = person.glanceYaw;
      for (let i = 0; i < arms.length; i += 1) {
        const arm = arms[i];
        if (sitting > 0) {
          arm.upper.quaternion.slerp(SEATED_UPPER[i], sitting);
          arm.lower.quaternion.slerp(SEATED_LOWER, sitting);
        }
        const strength = i === side ? checking : person.umbrellaBlend;
        arm.upper.quaternion.slerp(PHONE_UPPER[i], strength);
        arm.lower.quaternion.slerp(PHONE_LOWER[i], strength);
        arm.hand.quaternion.identity().slerp(PHONE_WRIST[i], strength);
        arm.fingers.forEach((finger, joint) => { finger.rotation.x = (joint < 3 ? 0.1 : FINGER_CURL[joint % 3]) * strength; });
      }
      device.visible = checking > 0.65;
      device.scale.setScalar(THREE.MathUtils.smoothstep(checking, 0.65, 1));
      if (sitting) {
        body.position.y -= 0.29 * sitting;
        const hip = person.height < 1 ? -1.18 - (person.height - 1) * 2.3 : -1.18 - (person.height - 1) * 1.5;
        thighPose.setFromEuler(angle.set(hip, 0, 0));
        footPose.setFromEuler(angle.set(-hip - 1.3, 0, 0));
        for (const leg of legs) {
          leg.thigh.quaternion.slerp(thighPose, sitting);
          leg.calf.quaternion.slerp(SEATED_CALF, sitting);
          leg.foot.quaternion.slerp(footPose, sitting);
        }
      }
      const state = person.transit;
      const onBusFloor = state && ['settle', 'ride', 'unseat'].includes(state.phase);
      if (!sitting && !onBusFloor) {
        if (state && ['board', 'exit', 'withdraw'].includes(state.phase)) correctRamp(person, delta);
        else { previousFoot.fill(null); previousBus = null; }
        return;
      }
      previousFoot.fill(null); previousBus = null;
      if (onBusFloor) {
        state.bus.model.group.updateWorldMatrix(true, false);
        vehicleSpace.copy(state.bus.model.group.matrixWorld).invert();
      }
      avatar.updateWorldMatrix(true, true);
      shoe.updateMatrixWorld(true);
      let clearance = Infinity;
      for (const foot of sole) for (const index of foot) {
        shoe.getVertexPosition(index, vertex).applyMatrix4(shoe.matrixWorld);
        if (onBusFloor) vertex.applyMatrix4(vehicleSpace);
        clearance = Math.min(clearance, vertex.y - (onBusFloor ? 1.35 : person.ground));
      }
      body.position.y -= clearance / avatar.scale.y;
    },
    umbrellaGrip(target) {
      arms[1 - side].hand.updateWorldMatrix(true, false);
      arms[1 - side].hand.getWorldPosition(target);
    },
  };
}
