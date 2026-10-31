import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPlayerAvatar } from './realistic-player-avatar.js';
import { createPedestrianPoses } from './detailed-pedestrian-poses.js';

const MAX_NEARBY = 4;
const ENTER_DISTANCE = 36;
const LEAVE_DISTANCE = 44;
const helmetCap = new THREE.SphereGeometry(0.125, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
const helmetBrim = new THREE.CylinderGeometry(0.14, 0.14, 0.018, 24);
const helmetMaterial = new THREE.MeshStandardMaterial({ color: 0xf3c52a, roughness: 0.58 });
let models, loading;

export function loadDetailedPedestrianModels() {
  if (!loading) {
    const names = ['pedestrian-female', 'pedestrian-male-striped', 'pedestrian-female-sport', 'pedestrian-worker'];
    loading = Promise.all(names.map((name) => {
      const url = new URL(`city-assets/characters/${name}.glb`, document.baseURI).href;
      return new GLTFLoader().loadAsync(url).then((gltf) => {
        if (!gltf.scene) throw new Error(`行人模型缺少场景：${url}`);
        return gltf.scene;
      });
    })).then(([female, striped, sport, worker]) => { models = { female, striped, sport, worker }; }).catch((error) => {
      loading = undefined;
      throw new Error(`城市行人模型加载失败：${error.message}`, { cause: error });
    });
  }
  return loading;
}

function addOutfit(avatar, model, clothes, hair, skinMaterial) {
  const original = avatar.getObjectByName('skin');
  const source = ['skin', clothes, hair].filter(Boolean).map((name) => model.getObjectByName(name));
  if (!original?.isSkinnedMesh || source.some((mesh) => !mesh?.isSkinnedMesh)) {
    throw new Error(`城市行人服装缺少蒙皮网格：${clothes} / ${hair}`);
  }
  const skeleton = original.skeleton;
  const sameBones = source.every((mesh) => mesh.skeleton.bones.length === skeleton.bones.length &&
    mesh.skeleton.bones.every((bone, i) => bone.name === skeleton.bones[i].name &&
      mesh.skeleton.boneInverses[i].elements.every((value, j) => Math.abs(value - skeleton.boneInverses[i].elements[j]) < 1e-5)));
  if (!sameBones) throw new Error(`城市行人服装骨架不匹配：${clothes} / ${hair}`);
  return source.map((mesh, index) => {
    const replacement = new THREE.SkinnedMesh(mesh.geometry, index === 0 ? skinMaterial : mesh.material);
    replacement.name = index === 0 ? 'skin-alternate' : mesh.name;
    replacement.position.copy(mesh.position);
    replacement.quaternion.copy(mesh.quaternion);
    replacement.scale.copy(mesh.scale);
    replacement.frustumCulled = false;
    replacement.bind(skeleton, mesh.bindMatrix);
    replacement.visible = false;
    original.parent.add(replacement);
    return replacement;
  });
}

function createActor(group, groundAt) {
  let person;
  const vehicleSpace = new THREE.Matrix4(), probe = new THREE.Vector3();
  const avatar = createPlayerAvatar((x, z) => {
    const state = person.transit;
    if (!state || !['board', 'exit', 'withdraw'].includes(state.phase)) return groundAt(x, z);
    const e = vehicleSpace.elements;
    const localX = e[0] * x + e[8] * z + e[12];
    const ramp = localX >= 0.15 && localX <= 1.3;
    const floor = localX >= -1.15 && localX < 0.15;
    if (!ramp && !floor) return groundAt(x, z);
    const localHeight = ramp ? (1.3 - localX) * 1.35 / 1.15 + 0.0616 : 1.35;
    const y = (localHeight - e[1] * x - e[9] * z - e[13]) / e[5];
    const localZ = probe.set(x, y, z).applyMatrix4(vehicleSpace).z;
    if (ramp && Math.min(Math.abs(localZ + 3.4), Math.abs(localZ - 1.4)) > 0.73 || floor && Math.abs(localZ) > 5.3) return groundAt(x, z);
    return y;
  });
  avatar.group.name = 'detailed pedestrian';
  const baseSkin = avatar.group.getObjectByName('skin');
  const femaleSkin = models.female.getObjectByName('skin');
  if (!baseSkin?.isSkinnedMesh || !femaleSkin?.isSkinnedMesh) throw new Error('城市行人模型缺少皮肤');
  const variants = [
    [baseSkin, avatar.group.getObjectByName('male_casualsuit01'), avatar.group.getObjectByName('short01')],
    addOutfit(avatar.group, models.striped, 'male_casualsuit03', 'short03', baseSkin.material),
    addOutfit(avatar.group, models.female, 'female_casualsuit01', 'ponytail01', femaleSkin.material),
    addOutfit(avatar.group, models.sport, 'female_sportsuit01', 'bob01', femaleSkin.material),
    [...addOutfit(avatar.group, models.worker, 'male_worksuit01', null, baseSkin.material), avatar.group.getObjectByName('short01')],
  ];
  if (variants[0].some((mesh) => !mesh?.isSkinnedMesh)) throw new Error('城市行人模型缺少默认服装');
  const helmet = new THREE.Group();
  helmet.name = 'worker helmet';
  const cap = new THREE.Mesh(helmetCap, helmetMaterial), brim = new THREE.Mesh(helmetBrim, helmetMaterial);
  cap.scale.set(1.08, 0.72, 1.08); brim.scale.z = 1.12;
  helmet.add(cap, brim);
  helmet.position.y = 0.115;
  helmet.visible = false;
  avatar.group.getObjectByName('head').add(helmet);
  const poses = createPedestrianPoses(avatar.group);
  const materials = [];
  avatar.group.traverse((object) => {
    if (!object.isMesh) return;
    object.material = object.material.clone();
    object.material.transparent = true;
    materials.push({ name: object.name, material: object.material });
  });
  avatar.group.visible = false;
  group.add(avatar.group);
  return {
    avatar, materials, variants, poses, helmet,
    assign(value) { person = value; },
    prepare() {
      if (person.transit) {
        person.transit.bus.model.group.updateWorldMatrix(true, false);
        vehicleSpace.copy(person.transit.bus.model.group.matrixWorld).invert();
      }
    },
  };
}

function styleActor(actor, person) {
  const white = new THREE.Color(0xffffff);
  for (const { name, material } of actor.materials) {
    if (name === 'skin' || name === 'skin-alternate') material.color.setHex(person.skin).lerp(white, 0.56);
    else if (name.startsWith('male_casualsuit') || name.startsWith('female_')) material.color.setHex(person.top).lerp(white, 0.62);
    else if (name === 'short01' || name === 'short03' || name === 'ponytail01' || name === 'bob01' || name === 'eyebrows') material.color.setHex(person.hair).lerp(white, 0.7);
    else if (name === 'shoes05') material.color.setHex(person.shoes).lerp(white, 0.75);
  }
}

function eligible(person) {
  return person.active && person.opacity > 0.02;
}

export function createDetailedPedestrians(group, people, groundAt, camera) {
  if (!models) throw new Error('城市行人模型尚未加载');
  if (!camera?.isCamera) throw new Error('城市近景行人需要漫游相机');
  const slots = Array.from({ length: MAX_NEARBY }, () => ({ actor: createActor(group, groundAt), person: null }));
  const blends = new Map();
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4(), sphere = new THREE.Sphere(), visual = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3(), cameraForward = new THREE.Vector3();
  const vehicleRotation = new THREE.Quaternion(), relativeYaw = new THREE.Quaternion();
  const busAngle = new THREE.Euler(), axisY = new THREE.Vector3(0, 1, 0);
  let visibleLow = new Set();

  function visualPosition(person, target) {
    target.set(person.x, person.ground, person.z);
    if (person.seatBlend > 0 && (!person.transit || person.transit.phase === 'stand')) {
      const segment = person.route.segments[person.route.segments.length - 1];
      target.x += segment.dx * 0.72 * person.seatBlend;
      target.z += segment.dz * 0.72 * person.seatBlend;
    }
    return target;
  }

  function inView(person) {
    visualPosition(person, sphere.center);
    sphere.center.y += person.height * 0.9;
    sphere.radius = person.height * 1.2 * Math.max(1, person.build);
    return frustum.intersectsSphere(sphere);
  }

  function assign(slot, person, index) {
    slot.person = person;
    slot.actor.assign(person);
    slot.actor.prepare();
    const enabled = new Set(slot.actor.variants[person.workwear ? 4 : (person.visualVariant ?? index) % 4]);
    for (const variant of slot.actor.variants) for (const mesh of variant) mesh.visible = enabled.has(mesh);
    const { avatar } = slot.actor;
    slot.actor.poses.assign(index);
    slot.actor.helmet.visible = Boolean(person.workwear);
    styleActor(slot.actor, person);
    avatar.group.position.set(person.x, person.ground, person.z);
    avatar.group.rotation.set(0, person.yaw, 0);
    avatar.group.scale.set(person.height * person.build, person.height, person.height);
    avatar.update(false, 0, 'fly');
    avatar.update(false, 0, 'walk');
  }

  return {
    extendFlightBounds(person, bounds) {
      const slot = slots.find((candidate) => candidate.person === person);
      if (!slot || !slot.actor.avatar.group.visible) return;
      const avatar = slot.actor.avatar.group;
      avatar.updateWorldMatrix(true, false);
      avatar.updateMatrixWorld(true);
      avatar.traverseVisible((object) => {
        if (object.isMesh && object.name !== 'contact shadow') bounds.expandByObject(object, true);
      });
    },
    update(delta, viewer) {
      blends.clear();
      camera.updateWorldMatrix(true, false);
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      camera.getWorldPosition(cameraPosition);
      camera.getWorldDirection(cameraForward);
      const current = new Set(slots.filter((slot) => slot.person).map((slot) => slot.person));
      const keep = new Set(), candidates = [], visibleWithoutDetail = [];
      people.forEach((person, index) => {
        if (!eligible(person)) return;
        const held = current.has(person);
        const viewerDistance = Math.hypot(person.x - viewer.x, person.z - viewer.z);
        const cameraDistance = Math.hypot(person.x - cameraPosition.x, person.z - cameraPosition.z);
        const limit = held ? LEAVE_DISTANCE : ENTER_DISTANCE;
        const nearViewer = viewerDistance < limit && Math.abs(person.ground - viewer.y) < 8;
        const nearCamera = cameraDistance < limit && Math.abs(person.ground - cameraPosition.y) < 8;
        const visible = inView(person);
        if (held && visible) { keep.add(person); return; }
        if (!held && visible) visibleWithoutDetail.push(person);
        if ((!nearViewer && !nearCamera) ||
            !held && visible && (person.opacity > 0.15 || visibleLow.has(person))) return;
        const ahead = (person.x - cameraPosition.x) * cameraForward.x + (person.z - cameraPosition.z) * cameraForward.z;
        // Prefer approaching people; keep nearby offscreen assignments stable when scores are close.
        const score = cameraDistance + Math.max(0, -ahead) * 1.5 - (held ? 4 : 0) - (visible ? 100 : 0);
        candidates.push({ person, index, held, score });
      });
      candidates.sort((a, b) => a.score - b.score || a.index - b.index);
      const selected = candidates.slice(0, MAX_NEARBY - keep.size);
      for (const candidate of selected) keep.add(candidate.person);
      visibleLow = new Set(visibleWithoutDetail.filter((person) => !keep.has(person)));
      for (const slot of slots) {
        if (slot.person && !keep.has(slot.person)) {
          slot.person = null;
          slot.actor.avatar.group.visible = false;
        }
      }
      const incoming = selected.filter((candidate) => !candidate.held);
      for (const slot of slots) {
        if (!slot.person && incoming.length) {
          const candidate = incoming.shift();
          assign(slot, candidate.person, candidate.index);
        }
        const person = slot.person;
        if (!person) continue;
        const visible = inView(person);
        const { avatar, materials, poses } = slot.actor;
        avatar.group.visible = visible;
        blends.set(person, 1);
        if (avatar.group.visible) {
          slot.actor.prepare();
          visualPosition(person, visual);
          if (person.transit?.phase === 'ride') {
            avatar.moveReference(visual.x - avatar.group.position.x, visual.y - avatar.group.position.y, visual.z - avatar.group.position.z);
          }
          avatar.group.position.copy(visual);
          if (person.transit && person.transit.phase !== 'stand') {
            person.transit.bus.model.group.getWorldQuaternion(vehicleRotation);
            avatar.group.quaternion.copy(vehicleRotation);
            if (!['ride', 'unseat'].includes(person.transit.phase)) {
              busAngle.setFromQuaternion(vehicleRotation, 'YXZ');
              relativeYaw.setFromAxisAngle(axisY, person.yaw - busAngle.y);
              avatar.group.quaternion.multiply(relativeYaw);
            }
          } else avatar.group.rotation.set(0, person.yaw, 0);
          avatar.group.scale.set(person.height * person.build, person.height, person.height);
          const ramp = person.transit && ['board', 'exit', 'withdraw'].includes(person.transit.phase);
          avatar.update(person.moving, delta, person.transit && !ramp ? 'bus' : 'walk');
          if (person.transit) avatar.group.getObjectByName('contact shadow').visible = false;
          poses.update(person, delta);
          if (person.umbrellaBlend > 0.01) poses.umbrellaGrip(person.umbrellaGrip);
          for (const { material } of materials) material.opacity = person.opacity;
        }
      }
      return blends;
    },
  };
}
