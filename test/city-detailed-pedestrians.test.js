import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadPlayerAvatarModel } from '../src/city/realistic-player-avatar.js';
import { createDetailedPedestrians, loadDetailedPedestrianModels } from '../src/city/detailed-pedestrians.js';
import { createPedestrians } from '../src/city/pedestrians.js';

const originalLoad = GLTFLoader.prototype.loadAsync;
globalThis.document = { baseURI: new URL('../', import.meta.url).href };
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
try { await Promise.all([loadPlayerAvatarModel(), loadDetailedPedestrianModels()]); }
finally { GLTFLoader.prototype.loadAsync = originalLoad; }

function person(x, z = -5) {
  return { x, z, ground: 0, active: true, opacity: 0.1, moving: false, yaw: 0, height: 1, build: 1,
    phoneTime: 0, phoneBlend: 0, seatBlend: 0, umbrellaBlend: 0, umbrellaGrip: new THREE.Vector3(), glanceYaw: 0, route: { segments: [{ dx: 0, dz: -1 }], seat: true }, workwear: false, transit: null,
    top: 0x557587, skin: 0xd8a782, hair: 0x25211f, shoes: 0x272b2c };
}

function camera(position = [0, 1.7, 0], target = [0, 1, -5]) {
  const result = new THREE.PerspectiveCamera(70, 2, 0.1, 300);
  result.position.set(...position);
  result.lookAt(...target);
  result.updateProjectionMatrix();
  result.updateMatrixWorld(true);
  return result;
}

function feetOn(actor, space = null) {
  actor.updateWorldMatrix(true, true);
  const shoe = actor.getObjectByName('shoes05');
  shoe.updateMatrixWorld(true);
  const position = shoe.geometry.attributes.position;
  let min = Infinity;
  for (let i = 0; i < position.count; i += 1) min = Math.min(min, position.getY(i));
  const feet = [Infinity, Infinity], vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) if (position.getY(i) < min + 0.018) {
    shoe.getVertexPosition(i, vertex).applyMatrix4(shoe.matrixWorld);
    if (space) vertex.applyMatrix4(space);
    const side = position.getX(i) > 0 ? 0 : 1;
    feet[side] = Math.min(feet[side], vertex.y);
  }
  return feet;
}

function visibleClothes(actor) {
  const clothes = [];
  actor.traverseVisible((node) => {
    if (node.name.startsWith('male_casualsuit') || node.name.startsWith('female_')) clothes.push(node.name);
  });
  return clothes;
}

test('nearby people have distinct independently animated outfits within the detail budget', () => {
  const group = new THREE.Group(), people = [-1.5, -0.5, 0.5, 1.5, 2.5].map((x) => person(x));
  const view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
  const details = createDetailedPedestrians(group, people, () => 0, view);
  details.update(1 / 60, viewer);
  people.forEach((p) => { p.opacity = 1; });
  const visible = group.children.filter((child) => child.visible);
  assert.equal(visible.length, 4);
  assert.deepEqual(visible.flatMap(visibleClothes).sort(), ['female_casualsuit01', 'female_sportsuit01', 'male_casualsuit01', 'male_casualsuit03']);
  const first = visible.find((child) => child.position.x === people[0].x).getObjectByName('thigh_l');
  const second = visible.find((child) => child.position.x === people[1].x).getObjectByName('thigh_l');
  assert.notEqual(first, second, 'people share an animated bone');
  const stationary = second.quaternion.clone(), start = first.quaternion.clone();
  people[0].moving = true;
  for (let i = 0; i < 90; i += 1) { people[0].z -= 1.2 / 60; details.update(1 / 60, viewer); }
  assert.ok(second.quaternion.angleTo(stationary) < 1e-7);
  assert.ok(first.quaternion.angleTo(start) > 0.01, 'the detailed pedestrian did not walk');
});

test('visible pedestrians keep their appearance during detail selection and eviction', () => {
  const group = new THREE.Group(), p = person(0), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
  p.opacity = 1;
  const details = createDetailedPedestrians(group, [p], () => 0, view);
  assert.equal(details.update(1 / 60, viewer).has(p), false, 'a visible person changed model');
  view.lookAt(0, 1, 5);
  assert.equal(details.update(1 / 60, viewer).get(p), 1, 'an offscreen person was not prepared');
  view.lookAt(0, 1, -5);
  details.update(1 / 60, viewer);
  const actor = group.children.find((child) => child.visible);
  assert.ok(actor, 'the prepared person was not visible');
  p.z = -50;
  assert.equal(details.update(1 / 60, viewer).get(p), 1, 'a person changed model while still in view');
  assert.equal(actor.visible, true);
  p.x = 100;
  assert.equal(details.update(1 / 60, viewer).has(p), false, 'a distant offscreen person retained the slot');
});

test('a worker on the actual work route keeps a detailed uniform and helmet while moving', () => {
  const scene = new THREE.Scene(), view = camera([0, 1.7, 0], [-10, 1, 0]);
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -20 }, { x: 20, z: 20 }], capacity: 1, workwear: true }],
  });
  pedestrians.enableDetails(view);
  const group = scene.getObjectByName('city pedestrians');
  for (let i = 0; i < 20; i += 1) pedestrians.update(i * 0.05, 0.05, { x: 0, y: 1.7, z: 0 });
  assert.equal(pedestrians.obstacles.length, 1, 'worker route did not spawn');
  const box = pedestrians.obstacles[0], x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
  view.lookAt(x, 1, z);
  pedestrians.update(1.05, 0.05, { x: 0, y: 1.7, z: 0 });
  const actor = group.children.find((child) => child.name === 'detailed pedestrian' && child.visible);
  assert.ok(actor, 'worker stayed low-detail after appearing');
  assert.ok(actor.getObjectByName('male_worksuit01').visible, 'worker lost the uniform');
  assert.ok(actor.getObjectByName('worker helmet').visible, 'worker lost the helmet');
  assert.ok(actor.getObjectByName('short01').visible, 'worker lost the hair under the helmet');
  const start = actor.position.clone();
  for (let i = 0; i < 30; i += 1) pedestrians.update(1.1 + i * 0.05, 0.05, { x: 0, y: 1.7, z: 0 });
  assert.ok(actor.position.distanceTo(start) > 0.5, 'worker remained static on the route');
});

test('phone and seated transitions keep the same mesh, skeleton and planted shoes', () => {
  for (const height of [0.9, 1, 1.08]) {
    const group = new THREE.Group(), p = person(0), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
    p.height = height;
    const details = createDetailedPedestrians(group, [p], () => 0, view);
    details.update(1 / 60, viewer); p.opacity = 1;
    const actor = group.children.find((child) => child.visible), bone = actor.getObjectByName('thigh_l');
    const clothes = visibleClothes(actor), phone = actor.getObjectByName('detailed phone');
    const before = actor.getObjectByName('upperarm_l').quaternion.clone();
    for (let frame = 0; frame <= 120; frame += 1) {
      p.phoneBlend = frame <= 60 ? frame / 60 : (120 - frame) / 60;
      p.phoneTime = p.phoneBlend > 0 ? 2 : 0;
      const blends = details.update(1 / 60, viewer);
      assert.equal(blends.get(p), 1);
      assert.equal(actor.visible, true);
      assert.equal(actor.getObjectByName('thigh_l'), bone);
      assert.deepEqual(visibleClothes(actor), clothes);
      if (frame === 60) {
        assert.ok(phone.visible && phone.scale.x > 0.99, 'phone was not held');
        assert.ok(actor.getObjectByName('upperarm_l').quaternion.angleTo(before) > 0.4, 'the arm did not move');
        assert.ok(actor.getObjectByName('head').rotation.x > 0.2, 'the person did not look at the phone');
      }
    }
    for (let frame = 0; frame <= 120; frame += 1) {
      p.seatBlend = frame <= 60 ? frame / 60 : (120 - frame) / 60;
      const blends = details.update(1 / 60, viewer);
      assert.equal(blends.get(p), 1);
      assert.equal(actor.getObjectByName('thigh_l'), bone);
      assert.deepEqual(visibleClothes(actor), clothes);
      for (const y of feetOn(actor)) assert.ok(Math.abs(y) < 0.02, `shoe lost floor contact at seat blend ${p.seatBlend}: ${y}`);
      if (frame === 60) {
        const pelvis = actor.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3());
        assert.ok(pelvis.y > 0.55 && pelvis.y < 0.72, `pelvis missed the bench: ${pelvis.y}`);
        assert.ok(bone.rotation.x < -0.8, 'the person did not bend into a sitting pose');
      }
    }
  }
});

test('a detailed pedestrian holds an umbrella with the opposite hand while using a phone', () => {
  const group = new THREE.Group(), p = person(0), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
  const details = createDetailedPedestrians(group, [p], () => 0, view);
  details.update(1 / 60, viewer);
  p.opacity = 1; p.umbrellaBlend = 1; p.phoneBlend = 1; p.phoneTime = 1;
  for (let i = 0; i < 20; i += 1) details.update(1 / 60, viewer);
  const actor = group.children.find((child) => child.visible);
  assert.ok(actor.getObjectByName('detailed phone').visible);
  const hand = actor.getObjectByName('hand_r').getWorldPosition(new THREE.Vector3());
  assert.ok(hand.distanceTo(p.umbrellaGrip) < 0.001, 'the umbrella is not attached to the opposite hand');
  const left = actor.getObjectByName('hand_l').getWorldPosition(new THREE.Vector3());
  assert.ok(left.distanceTo(hand) > 0.1, 'the two held items use the same hand');
});

test('both hands keep the phone against the palm during raising and lowering', () => {
  const people = [person(-0.5), person(0.5)], group = new THREE.Group(), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
  const details = createDetailedPedestrians(group, people, () => 0, view);
  details.update(1 / 60, viewer);
  const actors = people.map((p) => group.children.find((child) => child.visible && child.position.x === p.x));
  people.forEach((p) => { p.opacity = 1; });
  for (let frame = 0; frame <= 72; frame += 1) {
    const blend = frame <= 36 ? frame / 36 : (72 - frame) / 36;
    people.forEach((p) => { p.phoneBlend = blend; p.phoneTime = blend > 0 ? 2 : 0; });
    details.update(1 / 60, viewer);
    for (let side = 0; side < actors.length; side += 1) {
      const actor = actors[side], device = actor.getObjectByName('detailed phone');
      if (!device.visible) continue;
      actor.updateWorldMatrix(true, true);
      const meshes = [];
      actor.traverseVisible((object) => { if (object.isSkinnedMesh && object.name.startsWith('skin')) meshes.push(object); });
      const skin = meshes[0], hand = side ? 'r' : 'l';
      skin.updateMatrixWorld(true);
      const jointIndices = new Set(skin.skeleton.bones.map((bone, index) =>
        bone.name === `hand_${hand}` || /^(thumb|index|middle|ring|pinky)_0[123]_/.test(bone.name) && bone.name.endsWith(`_${hand}`) ? index : -1));
      const geometry = skin.geometry, joints = geometry.attributes.skinIndex, weights = geometry.attributes.skinWeight;
      const inverse = device.matrixWorld.clone().invert(), vertex = new THREE.Vector3();
      let sampled = 0, nearest = Infinity;
      for (let i = 0; i < joints.count; i += 1) {
        const indices = [joints.getX(i), joints.getY(i), joints.getZ(i), joints.getW(i)];
        const values = [weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)];
        const influence = indices.reduce((sum, joint, j) => sum + (jointIndices.has(joint) ? values[j] : 0), 0);
        if (influence < 0.5) continue;
        skin.getVertexPosition(i, vertex).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse);
        sampled += 1;
        nearest = Math.min(nearest, Math.hypot(Math.max(0, Math.abs(vertex.x) - 0.035), Math.max(0, Math.abs(vertex.y) - 0.0675), Math.max(0, Math.abs(vertex.z) - 0.006)));
        assert.ok(!(Math.abs(vertex.x) < 0.0349 && Math.abs(vertex.y) < 0.0674 && Math.abs(vertex.z) < 0.0059),
          `a hand vertex entered the phone at blend ${blend.toFixed(2)}, side ${hand}, vertex ${i}, point ${vertex.toArray().map((value) => value.toFixed(4))}`);
      }
      assert.ok(sampled > 500, 'too few hand vertices were checked');
      if ([25, 30, 35, 36].includes(frame)) {
        const triangle = new THREE.Triangle(), box = new THREE.Box3(new THREE.Vector3(-0.035, -0.0675, -0.006), new THREE.Vector3(0.035, 0.0675, 0.006));
        const index = geometry.index, transformed = new Map();
        const transformedVertex = (i) => {
          if (!transformed.has(i)) transformed.set(i, skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse));
          return transformed.get(i);
        };
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
          const hasHand = [a, b, c].some((n) => [joints.getX(n), joints.getY(n), joints.getZ(n), joints.getW(n)].some((joint) => jointIndices.has(joint)));
          if (!hasHand) continue;
          triangle.set(transformedVertex(a), transformedVertex(b), transformedVertex(c));
          assert.equal(box.intersectsTriangle(triangle), false, `a hand triangle crossed the phone at blend ${blend.toFixed(2)}`);
        }
      }
      if (frame === 36) {
        assert.ok(nearest < 0.015, `phone detached from the hand: ${nearest}`);
        const screen = device.children[1];
        const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(screen.getWorldQuaternion(new THREE.Quaternion()));
        const eyes = actor.getObjectByName('head').getWorldPosition(new THREE.Vector3());
        const towardEyes = eyes.sub(device.getWorldPosition(new THREE.Vector3())).normalize();
        assert.ok(normal.dot(towardEyes) > 0.85, 'the screen faces away from the reader');
      }
    }
  }
});

test('a rider follows a moving and tilted bus with feet on the vehicle floor', () => {
  const busGroup = new THREE.Group(), bus = { model: { group: busGroup } };
  const anchor = new THREE.Vector3(-0.78, 1.35, -1.35), p = person(0, 0);
  p.transit = { bus, phase: 'ride', seated: true, anchor };
  p.seatBlend = 1;
  const group = new THREE.Group(), view = camera([5, 4, 5], [0, 1.8, 0]), viewer = { x: 0, y: 1.7, z: 0 };
  const details = createDetailedPedestrians(group, [p], () => 0, view);
  const pelvisLocal = new THREE.Vector3(), origin = new THREE.Vector3();
  let actor, baseline;
  for (let frame = 0; frame <= 90; frame += 1) {
    busGroup.position.set(frame * 0.02, 0.1 * Math.sin(frame / 40), frame * 0.01);
    busGroup.rotation.set(0.04 * Math.sin(frame / 25), frame * 0.005, 0, 'YXZ');
    busGroup.updateMatrixWorld(true);
    const world = anchor.clone().applyMatrix4(busGroup.matrixWorld);
    p.x = world.x; p.ground = world.y; p.z = world.z; p.yaw = busGroup.rotation.y;
    viewer.x = world.x; viewer.y = world.y + 1.7; viewer.z = world.z + 3;
    view.position.set(world.x + 4, world.y + 3, world.z + 5); view.lookAt(world.x, world.y + 0.6, world.z);
    const blends = details.update(1 / 60, viewer);
    p.opacity = 1;
    assert.equal(blends.get(p), 1);
    actor ||= group.children.find((child) => child.visible);
    assert.ok(actor && actor.visible);
    actor.updateWorldMatrix(true, true);
    const inverse = busGroup.matrixWorld.clone().invert();
    origin.copy(actor.position).applyMatrix4(inverse);
    assert.ok(origin.distanceTo(anchor) < 1e-5, 'the rider detached from the bus');
    pelvisLocal.copy(actor.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3())).applyMatrix4(inverse);
    baseline ||= pelvisLocal.clone();
    assert.ok(pelvisLocal.distanceTo(baseline) < 0.015, 'the seated body drifted in the bus');
    for (const y of feetOn(actor, inverse)) assert.ok(Math.abs(y - 1.35) < 0.02, `shoe missed the bus floor: ${y}`);
  }
});

test('feet stay near the middle of the bus ramp in both directions', () => {
  const observations = [];
  for (const door of [-3.4, 1.4]) for (const heading of [0, Math.PI]) {
    const busGroup = new THREE.Group();
    busGroup.rotation.set(0.04, heading, 0, 'YXZ');
    busGroup.updateMatrixWorld(true);
    const bus = { model: { group: busGroup } }, p = person(0, 0);
    p.transit = { bus, phase: 'board' }; p.moving = true;
    const group = new THREE.Group(), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
    const details = createDetailedPedestrians(group, [p], () => 0, view);
    let actor;
    for (let frame = 0; frame <= 160; frame += 1) {
      const inward = frame <= 80, progress = inward ? frame / 80 : (160 - frame) / 80;
      const x = 1.28 - 1.08 * progress, y = (1.3 - x) * 1.35 / 1.15;
      const world = new THREE.Vector3(x, y, door).applyMatrix4(busGroup.matrixWorld);
      p.x = world.x; p.ground = world.y; p.z = world.z;
      p.yaw = heading + (inward ? Math.PI / 2 : -Math.PI / 2);
      p.transit.phase = inward ? 'board' : 'exit';
      const eye = new THREE.Vector3(4, 3, door + 4).applyMatrix4(busGroup.matrixWorld);
      view.position.copy(eye); view.lookAt(world.x, world.y + 0.8, world.z);
      Object.assign(viewer, { x: world.x, y: world.y + 1.7, z: world.z + 3 });
      details.update(1 / 60, viewer); p.opacity = 1;
      actor ||= group.children.find((child) => child.visible);
      assert.ok(actor?.visible, 'rider became invisible on the ramp');
      if (frame < 8 || frame > 152 || frame >= 76 && frame <= 84) continue;
      actor.updateWorldMatrix(true, true);
      const shoe = actor.getObjectByName('shoes05'), position = shoe.geometry.attributes.position;
      shoe.updateMatrixWorld(true);
      let restMin = Infinity;
      for (let i = 0; i < position.count; i += 1) restMin = Math.min(restMin, position.getY(i));
      const inverse = busGroup.matrixWorld.clone().invert(), minima = [Infinity, Infinity], point = new THREE.Vector3();
      for (let i = 0; i < position.count; i += 1) if (position.getY(i) < restMin + 0.018) {
        shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).applyMatrix4(inverse);
        if (point.x < 0.16 || point.x > 1.29 || Math.abs(point.z - door) > 0.7) continue;
        const clearance = (point.y - ((1.3 - point.x) * 1.35 / 1.15 + 0.0616)) / Math.hypot(1, 1.35 / 1.15);
        const side = position.getX(i) > 0 ? 0 : 1;
        minima[side] = Math.min(minima[side], clearance);
      }
      observations.push(...minima.filter(Number.isFinite));
    }
  }
  assert.ok(observations.length > 400, 'too few ramp foot samples');
  const minimum = Math.min(...observations), maximum = Math.max(...observations);
  assert.ok(minimum > -0.01 && maximum < 0.07, `ramp contact error ${minimum.toFixed(3)} to ${maximum.toFixed(3)} metres`);
});

for (const blockDoor of [false, true]) test(`a passenger keeps one detailed model while boarding, riding and leaving${blockDoor ? ' with a blocked exit' : ''}`, () => {
  const scene = new THREE.Scene(), first = { road: 135, z: -22.5, side: -1 }, next = { road: 135, z: 22.5, side: -1 };
  const bus = { model: { group: new THREE.Group() }, phase: 'dwell', doors: 1, target: first, stops: [first, next],
    car: { road: 135, direction: 1, obstacle: { minX: 127.1, maxX: 130.2, minZ: -28.15, maxZ: -16.85 } }, riders: [], exchange: null };
  bus.model.group.position.set(128.65, 0, -22.5); bus.model.group.rotation.y = Math.PI;
  const barriers = [-18.5, -23.3].map((z) => ({ minX: 126.2, maxX: 126.8, minZ: z, maxZ: z + 0.2 }));
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => barriers, trafficAspect: () => 'red',
    canSpawn: (x, z) => x > 124.5 && x < 127 && z > -30 && z < -13,
    routes: [{ points: [{ x: 125.65, z: 2.5 }, { x: 125.65, z: -22.92 }], capacity: 1, pauseEnd: 20, seat: true, capacityGroup: '135:-22.5:-1' }],
  });
  const view = camera([147, 1.7, -22.5], [157, 1, -22.5]), player = new THREE.Vector3(147, 1.7, -22.5);
  pedestrians.enableDetails(view);
  pedestrians.connectBusService({ buses: [bus] });
  const group = scene.getObjectByName('city pedestrians'), torso = scene.getObjectByName('pedestrians torso');
  const matrix = new THREE.Matrix4(), phases = new Set();
  let actor, bone, tracked, lastPosition, lastRotation, exited = false, blocked = false, rerouted = false, sidewalkReversed = false, afterExit = 0;
  for (let tick = 0; tick < 3000 && !exited; tick += 1) {
    const current = tracked ? (bus.riders.includes(tracked) ? tracked : null) : bus.riders[0];
    if (current) {
      const p = current;
      view.position.set(p.x + 6, p.ground + 2.5, p.z + 7);
      view.lookAt(p.x, p.ground + 0.8, p.z);
      if (blockDoor && !blocked && p.transit.phase === 'exit') {
        const local = bus.model.group.worldToLocal(new THREE.Vector3(p.x, p.ground, p.z));
        if (local.x > 1.65 && Math.abs(local.z + 3.4) < 0.1) {
          player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.65, 1.7, -3.4)));
          blocked = true;
        }
      }
    }
    pedestrians.update(tick * 0.1, 0.1, player);
    const rider = tracked ? (bus.riders.includes(tracked) ? tracked : null) : bus.riders[0];
    if (!rider) {
      if (phases.has('ride')) {
        if (tracked.direction < 0) sidewalkReversed = true;
        assert.ok(actor.visible && Math.hypot(actor.position.x - tracked.x, actor.position.z - tracked.z) < 0.02, 'the passenger lost their model after alighting');
        assert.ok(actor.position.distanceTo(lastPosition) < 0.3, 'the passenger jumped after alighting');
        assert.ok(actor.quaternion.angleTo(lastRotation) < 0.8, 'the passenger turned abruptly after alighting');
        lastPosition = actor.position.clone(); lastRotation = actor.quaternion.clone();
        exited = ++afterExit >= 10;
      }
      continue;
    }
    tracked = rider;
    const phase = rider.transit.phase;
    phases.add(phase);
    if (phase === 'exit' && rider.transit.switched) rerouted = true;
    if (phase !== 'stand') {
      const matching = group.children.find((child) => child.name === 'detailed pedestrian' && child.visible &&
        Math.hypot(child.position.x - rider.x, child.position.z - rider.z) < 0.02);
      if (!matching && !actor) continue;
      assert.ok(matching, `rider lost its detailed model during ${phase}`);
      actor ||= matching; bone ||= matching.getObjectByName('thigh_l');
      assert.equal(matching, actor, `rider changed identity during ${phase}`);
      assert.equal(matching.getObjectByName('thigh_l'), bone);
      if (lastPosition) {
        assert.ok(matching.position.distanceTo(lastPosition) < 0.3, `rider jumped during ${phase}`);
        assert.ok(matching.quaternion.angleTo(lastRotation) < 0.8, `rider turned abruptly during ${phase}`);
      }
      lastPosition = matching.position.clone(); lastRotation = matching.quaternion.clone();
      let originalHidden = false;
      for (let i = 0; i < torso.count; i += 1) {
        torso.getMatrixAt(i, matrix);
        if (Math.hypot(matrix.elements[12] - rider.x, matrix.elements[14] - rider.z) < 0.01 && torso.geometry.getAttribute('instanceFade').getX(i) < 0.05) originalHidden = true;
      }
      assert.ok(originalHidden, `a second body appeared during ${phase}`);
    }
    if (phase === 'ride') bus.target = next;
  }
  for (const phase of ['board', 'settle', 'ride', 'unseat', 'exit']) assert.ok(phases.has(phase), `passenger did not reach ${phase}`);
  assert.ok(actor, 'no detailed rider came into view');
  assert.ok(exited, 'the passenger did not leave the bus');
  assert.ok(sidewalkReversed, 'the passenger never encountered the sidewalk obstruction');
  if (blockDoor) assert.ok(blocked && rerouted, 'the blocked passenger did not change doors');
});

test('shoe geometry clears both ramp ends while boarding and exiting at either door', () => {
  let sampled = 0;
  for (const height of [0.9, 1.08]) for (const door of [-3.4, 1.4]) for (const heading of [0, Math.PI]) {
    const busGroup = new THREE.Group(); busGroup.rotation.set(0.04, heading, 0, 'YXZ'); busGroup.updateMatrixWorld(true);
    const bus = { model: { group: busGroup } }, p = person(0, 0);
    p.height = height; p.transit = { bus, phase: 'board' }; p.moving = true;
    const group = new THREE.Group(), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
    const details = createDetailedPedestrians(group, [p], () => 0, view);
    const observations = Object.fromEntries(['board', 'exit'].map((phase) => [phase, { outside: 0, lower: 0, upper: 0, inside: 0 }]));
    let actor, previous = null;
    for (let frame = 0; frame <= 400; frame += 1) {
      const inward = frame <= 200, progress = inward ? frame / 200 : (400 - frame) / 200;
      const x = 1.8 - 2 * progress;
      const y = THREE.MathUtils.clamp((1.3 - x) * 1.35 / 1.15, 0, 1.35);
      const world = new THREE.Vector3(x, y, door).applyMatrix4(busGroup.matrixWorld);
      Object.assign(p, { x: world.x, ground: world.y, z: world.z, yaw: heading + (inward ? Math.PI / 2 : -Math.PI / 2) });
      p.transit.phase = inward ? 'board' : 'exit';
      const eye = new THREE.Vector3(4, 3, door + 4).applyMatrix4(busGroup.matrixWorld);
      view.position.copy(eye); view.lookAt(world.x, world.y + 0.8, world.z);
      Object.assign(viewer, { x: world.x, y: world.y + 1.7, z: world.z + 3 });
      details.update(1 / 60, viewer); p.opacity = 1;
      actor ||= group.children.find((child) => child.visible);
      assert.ok(actor?.visible, 'rider became invisible while crossing doorway');
      actor.updateWorldMatrix(true, true);
      const current = ['foot_l', 'foot_r'].map((name) => actor.getObjectByName(name).getWorldPosition(new THREE.Vector3()));
      if (previous && previous.phase === p.transit.phase) for (let i = 0; i < 2; i += 1) {
        const step = current[i].distanceTo(previous.feet[i]);
        assert.ok(step < 0.11, `${p.transit.phase}, x ${x}: ankle jumped ${step} m`);
      }
      previous = { phase: p.transit.phase, feet: current };
      const shoe = actor.getObjectByName('shoes05'), position = shoe.geometry.attributes.position;
      shoe.updateMatrixWorld(true);
      const inverse = busGroup.matrixWorld.clone().invert(), point = new THREE.Vector3();
      const region = x > 1.3 ? 'outside' : x > 1.05 ? 'lower' : x < 0.15 ? 'inside' : x < 0.4 ? 'upper' : null;
      let minimum = Infinity;
      for (let i = 0; i < position.count; i += 1) {
        shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).applyMatrix4(inverse);
        if (point.x < 0.15 || point.x > 1.3 || Math.abs(point.z - door) > 0.73) continue;
        minimum = Math.min(minimum, (point.y - ((1.3 - point.x) * 1.35 / 1.15 + 0.0616)) / Math.hypot(1, 1.35 / 1.15));
      }
      if (!Number.isFinite(minimum)) continue;
      sampled += 1;
      if (region) observations[p.transit.phase][region] += 1;
      assert.ok(minimum > -0.01, `${p.transit.phase}, height ${height}, door ${door}, heading ${heading}, x ${x}: penetration ${minimum}`);
    }
    for (const [phase, regions] of Object.entries(observations)) for (const [region, count] of Object.entries(regions)) {
      assert.ok(count >= 5, `${phase}, door ${door}, heading ${heading}: missing shoe samples at ${region}`);
    }
  }
  assert.ok(sampled > 2000, 'too few shoe samples on the doorway surfaces');
});

test('seated shoe and clothing at the camera edge retain the same detailed person', () => {
  const group = new THREE.Group(), p = person(0), view = camera(), viewer = { x: 0, y: 1.7, z: 0 };
  p.seatBlend = 1; p.route.segments[0] = { dx: 1, dz: 0 }; p.yaw = -Math.PI / 2;
  const details = createDetailedPedestrians(group, [p], () => 0, view);
  for (let i = 0; i < 30; i++) { details.update(1 / 60, viewer); p.opacity = 1; }
  const actor = group.children.find((child) => child.visible), bone = actor.getObjectByName('thigh_l');
  const center = new THREE.Vector3(p.x, p.ground + p.height * 0.9, p.z);
  const oldBound = new THREE.Sphere(center, p.height * 1.2), frustum = new THREE.Frustum();
  const horizontal = Math.atan(Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * view.aspect);
  for (const name of ['shoes05', 'male_casualsuit01']) {
    const mesh = actor.getObjectByName(name), vertex = new THREE.Vector3();
    actor.updateWorldMatrix(true, true); mesh.updateMatrixWorld(true);
    let farthest = 0, point, vertexIndex;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      const distance = vertex.distanceTo(center);
      if (distance > farthest) { farthest = distance; point = vertex.clone(); vertexIndex = i; }
    }
    assert.ok(farthest > oldBound.radius, `${name} does not reach beyond the original standing bound`);
    let found = false;
    search: for (const radius of [1, 1.5, 2, 3, 4]) for (let azimuth = 0; azimuth < 24; azimuth++) for (const sign of [-1, 1]) for (const axis of ['x', 'y']) {
      const angle = azimuth * Math.PI / 12;
      view.position.set(point.x + radius * Math.cos(angle), 1.7, point.z + radius * Math.sin(angle));
      view.lookAt(point);
      if (axis === 'y') view.rotateY(sign * horizontal * 0.99);
      else view.rotateX(sign * THREE.MathUtils.degToRad(view.fov / 2) * 0.99);
      view.updateMatrixWorld(true);
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      const projected = point.clone().project(view);
      if (!frustum.intersectsSphere(oldBound) && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && projected.z > -1 && projected.z < 1) {
        found = true; break search;
      }
    }
    assert.ok(found, `could not place a camera edge over ${name}`);
    const edge = point.clone().project(view);
    assert.ok(Math.max(Math.abs(edge.x), Math.abs(edge.y)) > 0.75, `${name} was not near an image edge`);
    details.update(1 / 60, viewer);
    assert.ok(actor.visible, `a seated person vanished while ${name} was in view`);
    assert.equal(actor.getObjectByName('thigh_l'), bone, 'the seated person changed skeleton');
    actor.updateWorldMatrix(true, true); mesh.updateMatrixWorld(true);
    const projected = mesh.getVertexPosition(vertexIndex, vertex).applyMatrix4(mesh.matrixWorld).project(view);
    assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && projected.z > -1 && projected.z < 1, `${name} moved out of the frame`);
    const notAssigned = createDetailedPedestrians(new THREE.Group(), [p], () => 0, view);
    assert.equal(notAssigned.update(1 / 60, viewer).has(p), false, `a visible seated person was upgraded at the ${name} edge`);
  }
});

