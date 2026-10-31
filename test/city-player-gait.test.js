import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerAvatar } from '../src/city/realistic-player-avatar.js';

await preloadTestAvatar();

function fixture() {
  const avatar = createPlayerAvatar(() => 0);
  const samples = shoeSamples(avatar.group);
  const feet = () => samples.bottoms();
  return { avatar, feet };
}

test('multiple avatars have independent animated skeletons', () => {
  const first = fixture().avatar, second = fixture().avatar;
  const firstHip = first.group.getObjectByName('thigh_l'), secondHip = second.group.getObjectByName('thigh_l');
  assert.notEqual(firstHip, secondHip);
  const before = secondHip.quaternion.clone();
  first.update(false, 1 / 60, 'walk');
  for (let tick = 0; tick < 30; tick += 1) {
    first.group.position.z -= 5.2 / 60;
    first.update(true, 1 / 60, 'walk');
  }
  assert.ok(secondHip.quaternion.angleTo(before) < 1e-8, 'animating one player changed the other skeleton');
});

test('footfall events follow planted strides and stop when idle, jumping or riding', () => {
  const { avatar, feet } = fixture(), dt = 1 / 60, events = [];
  avatar.group.addEventListener('footstep', (event) => events.push({ speed: event.speed, mode: event.mode }));
  avatar.update(false, dt, 'walk');
  let before = feet();
  for (let i = 0; i < 180; i += 1) {
    const count = events.length;
    avatar.group.position.z -= 5.2 * dt;
    avatar.update(true, dt, 'walk');
    const after = feet();
    if (events.length > count) {
      assert.ok(after.some((point, side) => before[side].y > 0.001 && Math.abs(point.y) < 0.002),
        `footstep at frame ${i} did not coincide with a shoe landing`);
    }
    before = after;
  }
  assert.ok(events.length >= 5 && events.length <= 12, 'walking did not produce one event per planted foot');
  assert.ok(events.every((event) => event.mode === 'walk' && Math.abs(event.speed - 5.2) < 0.001));
  const landed = events.length;
  for (let i = 0; i < 60; i += 1) avatar.update(false, dt, 'walk');
  for (let i = 0; i < 60; i += 1) {
    avatar.group.position.z -= 5.2 * dt;
    avatar.update(true, dt, 'walk', 0.5, true);
  }
  for (let i = 0; i < 60; i += 1) {
    avatar.group.position.z -= 5.2 * dt;
    avatar.update(true, dt, 'bike');
  }
  for (let i = 0; i < 60; i += 1) {
    avatar.group.position.z -= 0.2;
    avatar.moveReference(0, 0, -0.2);
    avatar.update(false, dt, 'bus');
  }
  assert.equal(events.length, landed, 'footsteps continued without the player walking');
});

for (const speed of [1.8, 5.2, 9.62]) test(`moving at ${speed} m/s leaves grounded shoes in place until they lift`, () => {
  const { avatar, feet } = fixture(), dt = 1 / 60;
  avatar.update(false, dt, 'walk');
  let previous = null, contactFrames = 0, totalSlip = 0;
  for (let tick = 0; tick < 360; tick += 1) {
    avatar.group.position.z -= speed * dt;
    avatar.update(true, dt, 'walk');
    avatar.group.updateMatrixWorld(true);
    const positions = feet();
    if (tick > 60 && previous) for (let i = 0; i < 2; i += 1) {
      const point = positions[i], before = previous[i];
      if (point.y < 0.015 && before.y < 0.015) {
        totalSlip += Math.hypot(point.x - before.x, point.z - before.z);
        contactFrames += 1;
      }
    }
    previous = positions;
  }
  assert.ok(contactFrames > 25, 'the gait never planted a shoe');
  assert.ok(totalSlip / contactFrames < 0.025, `grounded shoes drifted ${totalSlip / contactFrames} m per frame`);
});

test('stopping, turning and jumping keep both feet above the floor with finite poses', () => {
  const { avatar, feet } = fixture(), dt = 1 / 60;
  avatar.update(false, dt, 'walk');
  for (let tick = 0; tick < 360; tick += 1) {
    const moving = tick < 110 || tick >= 145 && tick < 275;
    const jumping = tick >= 275 && tick < 310;
    const yaw = tick < 145 ? 0 : Math.min(Math.PI, (tick - 145) / 30 * Math.PI / 2);
    avatar.group.rotation.y = yaw;
    if (moving) {
      avatar.group.position.x -= Math.sin(yaw) * 5.2 * dt;
      avatar.group.position.z -= Math.cos(yaw) * 5.2 * dt;
    }
    avatar.group.position.y = jumping ? 0.7 : 0;
    avatar.update(moving, dt, 'walk', jumping ? 0.7 : 0, jumping);
    avatar.group.updateMatrixWorld(true);
    for (const point of feet()) {
      assert.ok([point.x, point.y, point.z].every(Number.isFinite));
      assert.ok(point.y >= -0.025, `a shoe went beneath the floor by ${-point.y} m`);
    }
  }
});

test('the feet settle without jumping when the player stops at different parts of a stride', () => {
  const dt = 1 / 60;
  for (let stop = 80; stop < 110; stop += 1) {
    const { avatar, feet } = fixture();
    avatar.update(false, dt, 'walk');
    for (let tick = 0; tick < stop; tick += 1) {
      avatar.group.position.z -= 5.2 * dt;
      avatar.update(true, dt, 'walk');
    }
    avatar.group.updateMatrixWorld(true);
    const before = feet();
    avatar.update(false, dt, 'walk');
    avatar.group.updateMatrixWorld(true);
    const after = feet();
    for (let i = 0; i < 2; i += 1) assert.ok(before[i].distanceTo(after[i]) < 0.08, 'a foot jumped when stopping');
  }
});

test('the first stride lifts the foot gradually when motion starts', () => {
  const { avatar, feet } = fixture(), dt = 1 / 60;
  avatar.update(false, dt, 'walk');
  avatar.group.updateMatrixWorld(true);
  const before = feet();
  avatar.group.position.z -= 5.2 * dt;
  avatar.update(true, dt, 'walk');
  avatar.group.updateMatrixWorld(true);
  const after = feet();
  for (let i = 0; i < 2; i += 1) assert.ok(after[i].y - before[i].y < 0.04, 'a foot abruptly lifted when starting');
});

test('jumping from a stride blends without teleporting either shoe', () => {
  const dt = 1 / 60;
  for (let launch = 80; launch < 110; launch += 1) {
    const { avatar, feet } = fixture();
    avatar.update(false, dt, 'walk');
    for (let tick = 0; tick < launch; tick += 1) {
      avatar.group.position.z -= 5.2 * dt;
      avatar.update(true, dt, 'walk');
    }
    avatar.group.updateMatrixWorld(true);
    const before = feet();
    avatar.group.position.z -= 5.2 * dt;
    avatar.group.position.y += 0.05;
    avatar.update(true, dt, 'walk', 0.05, true);
    avatar.group.updateMatrixWorld(true);
    const after = feet();
    for (let i = 0; i < 2; i += 1) assert.ok(before[i].distanceTo(after[i]) < 0.2, 'a foot jumped at takeoff');
  }
});

test('slow analog movement keeps steps smaller than a sprint', () => {
  const maxHeight = (speed) => {
    const { avatar, feet } = fixture(), dt = 1 / 60;
    let highest = 0;
    avatar.update(false, dt, 'walk');
    for (let tick = 0; tick < 900; tick += 1) {
      avatar.group.position.z -= speed * dt;
      avatar.update(true, dt, 'walk');
      avatar.group.updateMatrixWorld(true);
      highest = Math.max(highest, ...feet().map((point) => point.y));
    }
    return highest;
  };
  assert.ok(maxHeight(0.4) < maxHeight(9.62) * 0.6, 'slow movement used the same exaggerated foot lift as a sprint');
});

test('turning preserves the planted foot in world space', () => {
  const { avatar, feet } = fixture(), dt = 1 / 60;
  let previous = null, contactFrames = 0, totalSlip = 0;
  avatar.update(false, dt, 'walk');
  for (let tick = 0; tick < 180; tick += 1) {
    const yaw = Math.min(Math.PI, tick / 120 * Math.PI);
    avatar.group.rotation.y = yaw;
    avatar.group.position.x -= Math.sin(yaw) * 5.2 * dt;
    avatar.group.position.z -= Math.cos(yaw) * 5.2 * dt;
    avatar.update(true, dt, 'walk');
    avatar.group.updateMatrixWorld(true);
    const positions = feet();
    if (tick > 15 && previous) for (let i = 0; i < 2; i += 1) {
      if (positions[i].y < 0.015 && previous[i].y < 0.015) {
        totalSlip += Math.hypot(positions[i].x - previous[i].x, positions[i].z - previous[i].z);
        contactFrames += 1;
      }
    }
    previous = positions;
  }
  assert.ok(contactFrames > 20, 'no foot stayed planted while turning');
  assert.ok(totalSlip / contactFrames < 0.025, `turning dragged the planted foot ${totalSlip / contactFrames} m per frame`);
});
