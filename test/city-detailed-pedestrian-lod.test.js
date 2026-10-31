import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadPlayerAvatarModel } from '../src/city/realistic-player-avatar.js';
import { createDetailedPedestrians, loadDetailedPedestrianModels } from '../src/city/detailed-pedestrians.js';
import { createPedestrians } from '../src/city/pedestrians.js';

// An in-memory skinned rig exercises the real selection and animation code without loading assets.
function makeModel() {
  const group = new THREE.Group(), bones = [];
  function bone(name, parent, x, y, z = 0) {
    const node = new THREE.Bone();
    node.name = name;
    node.position.set(x, y, z);
    parent.add(node);
    bones.push(node);
    return node;
  }
  const pelvis = bone('pelvis', group, 0, 0.85);
  const spine = bone('spine_03', pelvis, 0, 0.3);
  bone('head', spine, 0, 0.4);
  for (const [side, sign] of [['l', 1], ['r', -1]]) {
    const thigh = bone(`thigh_${side}`, pelvis, sign * 0.1, 0);
    const calf = bone(`calf_${side}`, thigh, 0, -0.4);
    bone(`foot_${side}`, calf, 0, -0.4);
    const upper = bone(`upperarm_${side}`, spine, sign * 0.22, 0.15);
    const lower = bone(`lowerarm_${side}`, upper, 0, -0.3);
    const hand = bone(`hand_${side}`, lower, 0, -0.25);
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      let parent = hand;
      for (let i = 1; i <= 3; i += 1) parent = bone(`${finger}_0${i}_${side}`, parent, 0, -0.02);
    }
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones), geometry = new THREE.BoxGeometry(0.24, 0.08, 0.22);
  const count = geometry.attributes.position.count;
  const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) weights[i * 4] = 1;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  for (const name of ['skin', 'shoes05', 'male_casualsuit01', 'short01', 'male_casualsuit03', 'short03',
    'female_casualsuit01', 'ponytail01', 'female_sportsuit01', 'bob01', 'male_worksuit01']) {
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
    mesh.name = name;
    mesh.bind(skeleton, new THREE.Matrix4());
    group.add(mesh);
  }
  return group;
}

const originalLoad = GLTFLoader.prototype.loadAsync;
globalThis.document = { baseURI: 'file:///virtual-city/' };
GLTFLoader.prototype.loadAsync = async () => ({ scene: makeModel() });
try { await Promise.all([loadPlayerAvatarModel(), loadDetailedPedestrianModels()]); }
finally { GLTFLoader.prototype.loadAsync = originalLoad; }

function person(x, z, opacity = 1) {
  return { x, z, ground: 0, active: true, opacity, moving: false, yaw: 0, height: 1, build: 1,
    phoneTime: 0, phoneBlend: 0, seatBlend: 0, umbrellaBlend: 0, umbrellaGrip: new THREE.Vector3(), glanceYaw: 0, route: { segments: [{ dx: 0, dz: -1 }], seat: true }, workwear: false, transit: null,
    top: 0x557587, skin: 0xd8a782, hair: 0x25211f, shoes: 0x272b2c };
}

function fixture(people) {
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  camera.position.set(0, 1.7, 0);
  camera.lookAt(0, 1, -10);
  camera.updateProjectionMatrix();
  return { group, camera, viewer: { x: 0, y: 1.7, z: 0 }, details: createDetailedPedestrians(group, people, () => 0, camera) };
}

test('a nearby approaching person is prepared before the camera turns toward them', () => {
  const behind = [[0, 8], [2, 8], [-2, 9], [2, 10]].map(([x, z]) => person(x, z));
  const approaching = person(12, -5); approaching.active = false;
  const { group, camera, viewer, details } = fixture([...behind, approaching]);
  let blends = details.update(1 / 60, viewer);
  assert.equal(behind.filter((p) => blends.has(p)).length, 4);
  approaching.active = true;
  blends = details.update(1 / 60, viewer);
  assert.equal(blends.has(approaching), true, 'offscreen slots were not reassigned ahead of the camera');
  const actor = group.children.find((child) => child.position.x === approaching.x && child.position.z === approaching.z);
  assert.ok(actor && !actor.visible, 'the approaching person was not prepared outside the view');
  for (let frame = 0; frame < 40; frame += 1) {
    viewer.x += 0.04; camera.position.x = viewer.x;
    camera.lookAt(approaching.x, 1, approaching.z);
    blends = details.update(1 / 60, viewer);
    assert.equal(blends.has(approaching), true, 'the approaching person lost the slot');
    assert.ok(actor.visible, 'the prepared person did not remain visible during the turn');
  }
});

test('a wide follow camera prepares an offscreen person near the camera without changing a visible person', () => {
  const visible = person(100, -12, 0.1), approaching = person(100, 8);
  const nearPlayer = [1, 2, 3].map((x) => person(x, 8));
  for (const p of [approaching, ...nearPlayer]) p.active = false;
  const { group, camera, viewer, details } = fixture([visible, approaching, ...nearPlayer]);
  camera.position.set(100, 1.7, 0); camera.lookAt(100, 1, -10);
  viewer.x = 100;
  let blends = details.update(1 / 60, viewer);
  const actor = group.children.find((child) => child.visible && child.position.x === visible.x);
  assert.ok(actor && blends.has(visible), 'the initial visible person had no detailed actor');
  const head = actor.getObjectByName('head'), clothes = actor.getObjectByName('male_casualsuit01');
  visible.opacity = 1;
  viewer.x = 0;
  for (const p of [approaching, ...nearPlayer]) p.active = true;
  blends = details.update(1 / 60, viewer);
  assert.ok(blends.has(approaching), 'the person near the camera was not prepared while offscreen');
  assert.ok(actor.visible && actor.getObjectByName('head') === head && actor.getObjectByName('male_casualsuit01') === clothes && clothes.visible,
    'a visible person changed appearance while the camera-near person was prepared');
  const approachingActor = group.children.find((child) => child.position.x === approaching.x && child.position.z === approaching.z);
  assert.ok(approachingActor && !approachingActor.visible);
  camera.lookAt(100, 1, 10);
  assert.ok(details.update(1 / 60, viewer).has(approaching));
  assert.ok(approachingActor.visible, 'the prepared person did not remain detailed when the camera turned');
});

test('the camera can prepare someone nearby only when their height also matches', () => {
  const p = person(100, 8), { camera, viewer, details } = fixture([p]);
  camera.position.set(100, 30, 0); camera.lookAt(100, 30, -10);
  assert.equal(details.update(1 / 60, viewer).has(p), false, 'the overhead camera used a person on the faraway ground');
  camera.position.y = 1.7; camera.lookAt(100, 1, -10);
  assert.equal(details.update(1 / 60, viewer).has(p), true, 'the person near the lowered camera was not prepared');
});

test('a person fading into view can use an invisible slot without changing visible people', () => {
  const behind = [[0, 8], [2, 8], [-2, 9], [2, 10]].map(([x, z]) => person(x, z));
  const incoming = person(0, -7, 0.1); incoming.active = false;
  const { group, viewer, details } = fixture([...behind, incoming]);
  details.update(1 / 60, viewer);
  incoming.active = true;
  const blends = details.update(1 / 60, viewer);
  assert.equal(blends.has(incoming), true, 'a visible fade-in did not take an offscreen slot');
  assert.equal(behind.filter((p) => blends.has(p)).length, 3);
  assert.ok(group.children.some((actor) => actor.visible && actor.position.z === incoming.z));
});

test('nearby offscreen assignments stay stable until another person is clearly closer', () => {
  const existing = [8, 9, 10, 11].map((x) => person(x, 0));
  const newcomer = person(10.2, 0); newcomer.active = false;
  const { viewer, details } = fixture([...existing, newcomer]);
  details.update(1 / 60, viewer);
  newcomer.active = true;
  for (let frame = 0; frame < 120; frame += 1) {
    newcomer.x = 10.2 + Math.sin(frame / 10) * 0.5;
    assert.equal(details.update(1 / 60, viewer).has(newcomer), false, 'similarly distant people exchanged slots repeatedly');
  }
  newcomer.x = 4.5;
  assert.equal(details.update(1 / 60, viewer).has(newcomer), true, 'a clearly closer offscreen person was not prepared');
});

test('visible seated and bus passengers keep their identity when nearer people appear', () => {
  const seated = person(-1.5, -7, 0.1); seated.seatBlend = 1;
  const busGroup = new THREE.Group(), bus = { model: { group: busGroup } };
  const passenger = person(-0.5, -7, 0.1); passenger.transit = { bus, phase: 'ride' }; passenger.seatBlend = 1;
  const others = [person(0.5, -7, 0.1), person(1.5, -7, 0.1)];
  const arriving = person(0, -3, 0.1); arriving.active = false;
  const { group, viewer, details } = fixture([seated, passenger, ...others, arriving]);
  let blends = details.update(1 / 60, viewer);
  const seatedActor = group.children.find((child) => child.visible && child.position.x === seated.x);
  const passengerActor = group.children.find((child) => child.visible && child.position.x === passenger.x);
  assert.ok(seatedActor && passengerActor);
  for (const p of [seated, passenger, ...others]) p.opacity = 1;
  arriving.active = true;
  for (let frame = 0; frame < 30; frame += 1) {
    busGroup.position.x += 0.01; passenger.x += 0.01;
    blends = details.update(1 / 60, viewer);
    assert.equal(blends.has(arriving), false, 'a visible person was replaced to make room');
    assert.equal(blends.has(seated), true);
    assert.equal(blends.has(passenger), true);
    assert.ok(seatedActor.visible && passengerActor.visible, 'a visible seated person or passenger disappeared');
    assert.ok(Math.abs(passengerActor.position.x - passenger.x) < 1e-6, 'the passenger did not follow the bus');
  }
});

test('a fully visible low-detail person does not change appearance when a slot opens', () => {
  const people = [person(0, -5, 1)];
  const { viewer, details } = fixture(people);
  assert.equal(details.update(1 / 60, viewer).has(people[0]), false);
  assert.equal(details.update(1 / 60, viewer).has(people[0]), false);
});

test('a visitor retains their selected outfit when the detailed model is prepared', () => {
  const shopper = person(0, -7, 0.1); shopper.visualVariant = 2;
  const { group, viewer, details } = fixture([shopper]);
  assert.ok(details.update(1 / 60, viewer).has(shopper));
  const actor = group.children.find((child) => child.visible && child.position.z === shopper.z);
  assert.ok(actor?.getObjectByName('female_casualsuit01')?.visible, 'the selected outfit is not shown');
  assert.ok(actor.getObjectByName('ponytail01')?.visible, 'the selected hairstyle is not shown');
  assert.equal(actor.getObjectByName('male_casualsuit01').visible, false);
});

test('a person already fading in keeps their appearance until leaving the view', () => {
  const visible = [-1.5, -0.5, 0.5, 1.5].map((x) => person(x, -7, 0.1));
  const arriving = person(0, -3, 0.05); arriving.active = false;
  const { camera, viewer, details } = fixture([...visible, arriving]);
  details.update(1 / 60, viewer);
  visible.forEach((p) => { p.opacity = 1; });
  arriving.active = true;
  assert.equal(details.update(1 / 60, viewer).has(arriving), false);
  visible[0].x = 100;
  arriving.opacity = 0.1;
  assert.equal(details.update(1 / 60, viewer).has(arriving), false, 'the fading person changed model in view');
  camera.lookAt(0, 1, 10);
  assert.equal(details.update(1 / 60, viewer).has(arriving), true, 'the offscreen person was not prepared');
  camera.lookAt(0, 1, arriving.z);
  arriving.opacity = 1;
  assert.equal(details.update(1 / 60, viewer).has(arriving), true);
});

test('a detailed pedestrian turns toward the nearby player and keeps the same appearance', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  camera.position.set(0, 1.7, 0); camera.lookAt(-20, 1, 0); camera.updateProjectionMatrix();
  const player = { x: 0, y: 1.7, z: 0 }, visitors = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -12 }, { x: 20, z: 12 }], capacity: 1, pauseEnd: 30 }],
  });
  visitors.enableDetails(camera);
  const torso = scene.getObjectByName('pedestrians torso'), matrix = new THREE.Matrix4();
  let index = -1, time = 0;
  for (; time < 80 && index < 0; time += 0.05) {
    visitors.update(time, 0.05, player);
    for (let i = 0; i < torso.count; i += 1) {
      torso.getMatrixAt(i, matrix);
      if (Math.abs(matrix.elements[12] - 20) < 0.01 && Math.abs(matrix.elements[14] - 12) < 0.01) index = i;
    }
  }
  assert.ok(index >= 0, 'visitor did not reach the waiting point');
  camera.position.set(20, 2.5, 22); camera.lookAt(20, 1, 12);
  visitors.update(time, 0.05, player, camera.position);
  const group = scene.getObjectByName('city pedestrians');
  const actor = group.children.find((child) => child.name === 'detailed pedestrian' && child.visible);
  assert.ok(actor, 'the visitor did not retain a detailed model');
  torso.getMatrixAt(index, matrix);
  const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
  const forward = new THREE.Vector3(0, 0, -1).transformDirection(matrix);
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  player.x = origin.x + forward.x * 1.8 + side.x * 1.2;
  player.z = origin.z + forward.z * 1.8 + side.z * 1.2;
  const target = new THREE.Vector3(player.x - origin.x, 0, player.z - origin.z).normalize();
  const face = () => {
    actor.updateWorldMatrix(true, true);
    const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(actor.getObjectByName('head').getWorldQuaternion(new THREE.Quaternion()));
    direction.y = 0;
    return direction.normalize();
  };
  const initial = face();
  for (let i = 0; i < 20; i += 1) visitors.update(time + (i + 1) * 0.05, 0.05, player, camera.position);
  assert.ok(actor.visible && face().dot(target) > initial.dot(target) + 0.1, 'the detailed visitor did not glance toward the player');
  assert.ok(face().angleTo(forward) < 0.61, 'the detailed head turned beyond a natural range');
  for (let i = 20; i < 90; i += 1) visitors.update(time + (i + 1) * 0.05, 0.05, player, camera.position);
  assert.ok(actor.visible && face().angleTo(forward) < 0.05, 'the visitor did not return to looking forward');
});
