import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RIDE_RIGS } from '../standing-ride/ride-rig.js';
import { BICYCLE_MODEL_SCALE } from './bicycle.js';

function clothTexture() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  let seed = 4179;
  for (let i = 0; i < size * size; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = 239 + (seed >>> 28);
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = shade;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const CLOTH = clothTexture();
const MATERIAL = {
  jacket: new THREE.MeshStandardMaterial({ color: 0x345861, map: CLOTH, roughness: 0.83 }),
  jacketDark: new THREE.MeshStandardMaterial({ color: 0x243d45, roughness: 0.82 }),
  jacketAccent: new THREE.MeshStandardMaterial({ color: 0x476c72, roughness: 0.87 }),
  shirt: new THREE.MeshStandardMaterial({ color: 0xaaa9a0, roughness: 0.96 }),
  trousers: new THREE.MeshStandardMaterial({ color: 0x303a43, map: CLOTH, roughness: 0.92 }),
  trouserSeam: new THREE.MeshStandardMaterial({ color: 0x535d61, roughness: 0.94 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xbb8c70, roughness: 0.84 }),
  lip: new THREE.MeshStandardMaterial({ color: 0x8f6255, roughness: 0.92 }),
  hair: new THREE.MeshStandardMaterial({ color: 0x252421, roughness: 0.96 }),
  hairDetail: new THREE.MeshStandardMaterial({ color: 0x353330, roughness: 0.96 }),
  eye: new THREE.MeshStandardMaterial({ color: 0xe7ded4, roughness: 0.64 }),
  pupil: new THREE.MeshStandardMaterial({ color: 0x272e30, roughness: 0.58 }),
  shoe: new THREE.MeshStandardMaterial({ color: 0x303b3e, roughness: 0.8 }),
  sole: new THREE.MeshStandardMaterial({ color: 0xb5b5ac, roughness: 0.94 }),
};

const SPHERE = new THREE.SphereGeometry(1, 20, 14);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new RoundedBoxGeometry(1, 1, 1, 3, 0.08);
const SNEAKER = new RoundedBoxGeometry(0.11, 0.10, 0.23, 4, 0.025);
const SOLE = new RoundedBoxGeometry(0.113, 0.026, 0.24, 4, 0.012);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 16);
const UPPER_SLEEVE = new THREE.CylinderGeometry(0.066, 0.054, 0.32, 20);
const LOWER_SLEEVE = new THREE.CylinderGeometry(0.054, 0.043, 0.27, 20);
const THIGH = new THREE.CylinderGeometry(0.079, 0.068, 0.49, 20);
const SHIN = new THREE.CylinderGeometry(0.068, 0.053, 0.45, 20);
const TORSO = new THREE.LatheGeometry([
  [0.145, 1.00], [0.17, 1.03], [0.175, 1.10], [0.18, 1.19],
  [0.20, 1.31], [0.212, 1.39], [0.185, 1.43], [0.12, 1.465],
].map(([x, y]) => new THREE.Vector2(x, y)), 24);
const HAIR = (() => {
  const vertices = [], indices = [], around = 32, down = 12;
  for (let i = 0; i <= around; i += 1) {
    const angle = i * Math.PI * 2 / around;
    const end = 1.1 + 1.15 * (Math.sin(angle) + 1) / 2;
    for (let j = 0; j <= down; j += 1) {
      const theta = end * j / down;
      vertices.push(Math.sin(theta) * Math.cos(angle), Math.cos(theta), Math.sin(theta) * Math.sin(angle));
      if (i < around && j < down) {
        const a = i * (down + 1) + j, b = a + down + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
})();
const HEAD = (() => {
  const geometry = new THREE.SphereGeometry(1, 24, 20);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const jaw = y < -0.22 ? 1 - Math.min(0.13, (-y - 0.22) * 0.17) : 1;
    positions.setXYZ(i, x * jaw, y, z * (y < -0.45 ? 0.95 : 1));
  }
  geometry.computeVertexNormals();
  return geometry;
})();

function part(parent, geometry, material, name, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function line(parent, material, name, from, to, radius) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const mesh = part(parent, CYLINDER, material, name, a.add(b).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function contactShadow(group) {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
    const radius = Math.hypot((x - 31.5) / 31.5, (y - 31.5) / 31.5);
    pixels[(y * 64 + x) * 4 + 3] = Math.round(Math.max(0, 1 - radius) ** 2 * 105);
  }
  const texture = new THREE.DataTexture(pixels, 64, 64, THREE.RGBAFormat);
  texture.needsUpdate = true;
  const shadow = part(group, new THREE.PlaneGeometry(0.85, 0.64), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 'contact shadow', [0, 0.035, 0]);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

function addHead(body) {
  const head = new THREE.Group();
  head.name = 'head';
  body.add(head);
  part(head, CYLINDER, MATERIAL.skin, 'neck', [0, 1.51, 0], [0.058, 0.14, 0.058]);
  part(head, HEAD, MATERIAL.skin, 'face', [0, 1.67, 0], [0.086, 0.12, 0.095]);
  part(head, HAIR, MATERIAL.hair, 'short hair', [0, 1.67, 0], [0.089, 0.123, 0.098]);
  for (let i = -3; i <= 3; i += 1) {
    const x = i * 0.019;
    const width = Math.sqrt(1 - (x / 0.094) ** 2);
    line(head, MATERIAL.hairDetail, 'hair texture', [x, 1.757 + width * 0.006, 0.069 * width], [x * 0.94, 1.693, 0.097 * width], 0.0016);
  }
  for (const side of [-1, 1]) {
    part(head, SPHERE, MATERIAL.skin, 'ear', [side * 0.086, 1.665, 0], [0.017, 0.026, 0.011]);
    part(head, SPHERE, MATERIAL.eye, 'eye', [side * 0.033, 1.683, -0.087], [0.014, 0.008, 0.006]);
    part(head, SPHERE, MATERIAL.pupil, 'pupil', [side * 0.033, 1.683, -0.093], [0.0045, 0.005, 0.003]);
    const brow = part(head, ROUND, MATERIAL.hair, 'eyebrow', [side * 0.033, 1.699, -0.085], [0.027, 0.005, 0.005]);
    brow.rotation.z = side * -0.08;
  }
  part(head, SPHERE, MATERIAL.skin, 'nose', [0, 1.654, -0.096], [0.013, 0.021, 0.016]);
  part(head, ROUND, MATERIAL.lip, 'mouth', [0, 1.621, -0.089], [0.028, 0.004, 0.005]);
  return head;
}

function addClothing(body) {
  const torso = part(body, TORSO, MATERIAL.jacket, 'jacket', [0, 0, 0]);
  torso.scale.z = 0.72;
  part(body, SPHERE, MATERIAL.trousers, 'hips', [0, 0.97, 0], [0.159, 0.13, 0.10]);
  part(body, CYLINDER, MATERIAL.jacketDark, 'jacket hem', [0, 1.025, 0], [0.17, 0.052, 0.122]);
  part(body, CYLINDER, MATERIAL.jacketDark, 'collar', [0, 1.448, 0], [0.115, 0.055, 0.084]);
  part(body, ROUND, MATERIAL.shirt, 'shirt at collar', [0, 1.42, -0.073], [0.09, 0.075, 0.012]);
  const hood = part(body, SPHERE, MATERIAL.jacketDark, 'folded hood', [0, 1.414, 0.071], [0.105, 0.055, 0.072]);
  hood.rotation.x = 0.25;
  line(body, MATERIAL.jacketDark, 'front zipper', [0, 1.055, -0.126], [0, 1.40, -0.143], 0.004);
  for (const side of [-1, 1]) {
    line(body, MATERIAL.jacketAccent, 'back yoke', [side * 0.155, 1.33, 0.090], [side * 0.08, 1.33, 0.132], 0.003);
    line(body, MATERIAL.jacketAccent, 'back yoke', [side * 0.08, 1.33, 0.132], [0, 1.33, 0.145], 0.003);
  }
  line(body, MATERIAL.jacketDark, 'back center seam', [0, 1.06, 0.122], [0, 1.32, 0.144], 0.002);
  for (const side of [-1, 1]) {
    line(body, MATERIAL.jacketDark, 'jacket pocket seam', [side * 0.055, 1.13, -0.125], [side * 0.135, 1.105, -0.115], 0.003);
    line(body, MATERIAL.jacketDark, 'shoulder seam', [side * 0.115, 1.425, -0.073], [side * 0.205, 1.39, -0.040], 0.004);
    line(body, MATERIAL.jacketDark, 'back shoulder seam', [side * 0.07, 1.42, 0.085], [side * 0.15, 1.32, 0.103], 0.003);
    line(body, MATERIAL.trouserSeam, 'back pocket', [side * 0.035, 0.965, 0.097], [side * 0.12, 0.955, 0.071], 0.0025);
  }
}

function addArm(body, side) {
  const arm = new THREE.Group();
  arm.name = side < 0 ? 'left upper arm' : 'right upper arm';
  arm.position.set(side * 0.205, 1.398, 0);
  body.add(arm);
  part(arm, SPHERE, MATERIAL.jacket, 'shoulder', [side * 0.018, 0, 0], [0.069, 0.048, 0.064]);
  part(arm, UPPER_SLEEVE, MATERIAL.jacket, 'upper sleeve', [side * 0.02, -0.145, 0], [1, 1, 0.95]);
  const elbow = new THREE.Group();
  elbow.name = side < 0 ? 'left elbow' : 'right elbow';
  elbow.position.set(side * 0.02, -0.28, 0);
  arm.add(elbow);
  part(elbow, SPHERE, MATERIAL.jacket, 'elbow joint', [0, 0, 0], [0.053, 0.06, 0.052]);
  part(elbow, LOWER_SLEEVE, MATERIAL.jacket, 'lower sleeve', [0, -0.12, 0], [1, 1, 0.95]);
  part(elbow, CYLINDER, MATERIAL.jacketDark, 'sleeve cuff', [0, -0.247, 0], [0.045, 0.03, 0.043]);
  part(elbow, SPHERE, MATERIAL.skin, 'hand', [0, -0.285, -0.004], [0.040, 0.065, 0.033]);
  part(elbow, SPHERE, MATERIAL.skin, 'thumb', [side * -0.035, -0.266, -0.012], [0.014, 0.033, 0.016]);
  for (let i = 0; i < 4; i += 1) {
    part(elbow, ROUND, MATERIAL.skin, 'finger', [(i - 1.5) * 0.017, -0.337 + Math.abs(i - 1.5) * 0.002, -0.006], [0.015, 0.035, 0.022]);
  }
  return { arm, elbow };
}

function addLeg(body, side) {
  const hip = new THREE.Group();
  hip.name = side < 0 ? 'left thigh' : 'right thigh';
  hip.position.set(side * 0.091, 0.94, 0);
  body.add(hip);
  part(hip, THIGH, MATERIAL.trousers, 'upper trouser leg', [0, -0.22, 0]);
  line(hip, MATERIAL.trouserSeam, 'outer trouser seam', [side * 0.078, -0.08, 0], [side * 0.071, -0.42, 0], 0.0025);
  const knee = new THREE.Group();
  knee.name = side < 0 ? 'left knee' : 'right knee';
  knee.position.y = -0.44;
  hip.add(knee);
  part(knee, SPHERE, MATERIAL.trousers, 'knee joint', [0, 0, 0], [0.068, 0.06, 0.068]);
  part(knee, SHIN, MATERIAL.trousers, 'lower trouser leg', [0, -0.20, 0]);
  line(knee, MATERIAL.trouserSeam, 'lower trouser seam', [side * 0.063, -0.03, 0], [side * 0.059, -0.37, 0], 0.0025);
  const foot = new THREE.Group();
  foot.name = side < 0 ? 'left ankle' : 'right ankle';
  foot.position.y = -0.40;
  knee.add(foot);
  part(foot, SNEAKER, MATERIAL.shoe, 'sneaker', [0, -0.038, -0.035]);
  part(foot, SPHERE, MATERIAL.shoe, 'sneaker toe', [0, -0.045, -0.105], [0.055, 0.045, 0.056]);
  part(foot, SOLE, MATERIAL.sole, 'shoe sole', [0, -0.087, -0.035]);
  for (const z of [-0.09, -0.055, -0.02]) part(foot, BOX, MATERIAL.sole, 'lace', [0, 0.008, z], [0.052, 0.004, 0.006]);
  return { hip, knee, foot };
}

function batchDetails(parent) {
  for (const child of [...parent.children]) if (child.isGroup) batchDetails(child);
  const batches = new Map();
  for (const child of parent.children) {
    if (!child.isMesh || child.material.transparent) continue;
    let byMaterial = batches.get(child.geometry);
    if (!byMaterial) { byMaterial = new Map(); batches.set(child.geometry, byMaterial); }
    if (!byMaterial.has(child.material)) byMaterial.set(child.material, []);
    byMaterial.get(child.material).push(child);
  }
  for (const [geometry, materials] of batches) for (const [material, meshes] of materials) {
    if (meshes.length < 2) continue;
    const combined = new THREE.InstancedMesh(geometry, material, meshes.length);
    meshes.forEach((mesh, index) => {
      mesh.updateMatrix();
      combined.setMatrixAt(index, mesh.matrix);
      parent.remove(mesh);
    });
    combined.instanceMatrix.needsUpdate = true;
    parent.add(combined);
  }
}

function placeFoot(body, leg, target) {
  const position = body.worldToLocal(target).sub(leg.hip.position);
  const distance = THREE.MathUtils.clamp(position.length(), 0.041, 0.839);
  const knee = -Math.acos(THREE.MathUtils.clamp((distance * distance - 0.44 ** 2 - 0.40 ** 2) / (2 * 0.44 * 0.40), -1, 1));
  const rest = new THREE.Vector3(0, -0.44 - 0.40 * Math.cos(knee), -0.40 * Math.sin(knee)).normalize();
  leg.hip.quaternion.setFromUnitVectors(rest, position.normalize());
  leg.knee.rotation.set(knee, 0, 0);
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), body.rotation.y);
  leg.foot.quaternion.copy(body.quaternion).multiply(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(yaw);
}

function blendTakeoff(takeoff, body, head, legs, arms, delta) {
  const blend = THREE.MathUtils.smoothstep(takeoff.time += delta, 0, 0.16);
  if (blend === 1) return;
  body.position.lerpVectors(takeoff.position, body.position.clone(), blend);
  const mix = (rotation, start) => rotation.slerpQuaternions(start, rotation.clone(), blend);
  mix(body.quaternion, takeoff.rotation);
  mix(head.quaternion, takeoff.head);
  for (let i = 0; i < 2; i += 1) {
    mix(legs[i].hip.quaternion, takeoff.legs[i][0]);
    mix(legs[i].knee.quaternion, takeoff.legs[i][1]);
    mix(legs[i].foot.quaternion, takeoff.legs[i][2]);
    mix(arms[i].arm.quaternion, takeoff.arms[i][0]);
    mix(arms[i].elbow.quaternion, takeoff.arms[i][1]);
  }
}

export function createPlayerAvatar() {
  const group = new THREE.Group();
  group.name = 'city explorer';
  const body = new THREE.Group();
  body.name = 'animated body';
  group.add(body);
  addClothing(body);
  const head = addHead(body);
  const arms = [-1, 1].map((side) => addArm(body, side));
  const legs = [-1, 1].map((side) => addLeg(body, side));
  batchDetails(body);
  const shadow = contactShadow(group);
  let stride = 0, weight = 0, running = 0, idle = 0, walking = false, settling = null, startTime = 0, takeoff = null;
  const planted = [null, null], liftoff = [null, null], previousFoot = [null, null];
  const startingFoot = [null, null];
  let previousX = group.position.x, previousZ = group.position.z, previousMode = null;
  return {
    group,
    moveReference(dx, dy, dz) {
      previousX += dx;
      previousZ += dz;
      for (const feet of [planted, liftoff, previousFoot, startingFoot]) for (const foot of feet) {
        if (foot) { foot.x += dx; foot.y += dy; foot.z += dz; }
      }
      if (settling) for (const foot of settling.feet) { foot.x += dx; foot.y += dy; foot.z += dz; }
    },
    update(moving, delta, mode, jumpHeight = 0, jumping = false, bicyclePhase = 0) {
      shadow.visible = mode === 'walk';
      shadow.position.y = 0.035 - jumpHeight;
      shadow.material.opacity = Math.max(0.3, 1 - jumpHeight * 0.45);
      const dx = group.position.x - previousX, dz = group.position.z - previousZ;
      const distance = Math.hypot(dx, dz);
      previousX = group.position.x;
      previousZ = group.position.z;
      if (mode === 'bike') {
        walking = false;
        settling = null;
        takeoff = null;
        planted.fill(null);
        liftoff.fill(null);
        const bike = RIDE_RIGS.tall.bike;
        const lean = -0.4, hipY = bike.saddle.max[1] * BICYCLE_MODEL_SCALE, hipZ = -bike.seatTop[0] * BICYCLE_MODEL_SCALE, thigh = 0.44, shin = 0.40;
        body.rotation.set(lean, 0, 0);
        body.position.set(0, hipY - 0.94 * Math.cos(lean), hipZ - 0.94 * Math.sin(lean));
        head.rotation.y = 0;
        legs.forEach((leg, index) => {
          const side = index === 0 ? -1 : 1;
          const angle = bicyclePhase + (side < 0 ? Math.PI : 0);
          const pedalY = (bike.bottomBracket[1] + Math.sin(angle) * bike.crankLength) * BICYCLE_MODEL_SCALE;
          const pedalZ = -(bike.bottomBracket[0] + Math.cos(angle) * bike.crankLength) * BICYCLE_MODEL_SCALE;
          const dy = hipY - pedalY - 0.10, dz = hipZ - pedalZ;
          const distance = Math.min(thigh + shin - 0.001, Math.max(0.05, Math.hypot(dy, dz)));
          const bend = Math.acos(THREE.MathUtils.clamp((thigh * thigh + distance * distance - shin * shin) / (2 * thigh * distance), -1, 1));
          const hip = Math.atan2(dz, dy) + bend - lean;
          const knee = -Math.acos(THREE.MathUtils.clamp((distance * distance - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
          leg.hip.rotation.set(hip, 0, side * 0.12);
          leg.knee.rotation.x = knee;
          leg.foot.rotation.set(-lean - hip - knee, 0, 0);
          arms[index].arm.rotation.set(1.3, 0, side * 0.06);
          arms[index].elbow.rotation.x = 0.4;
        });
        previousMode = mode;
        return;
      }
      const walkingMode = mode === 'walk' || mode === 'train' || mode === 'bus';
      if (previousMode !== mode || distance > delta * 12) {
        walking = false;
        settling = null;
        takeoff = null;
        planted.fill(null);
        liftoff.fill(null);
      }
      const speed = moving && walkingMode && previousMode === mode && delta > 0 && distance <= delta * 12 ? distance / delta : 0;
      previousMode = mode;
      weight = THREE.MathUtils.damp(weight, speed > 0 ? 1 : 0, 9, delta);
      running = THREE.MathUtils.damp(running, THREE.MathUtils.clamp((speed - 2.2) / 3.5, 0, 1), 7, delta);
      idle += delta;
      if (speed > 0 && !jumping) {
        takeoff = null;
        const length = 0.4 + speed * 0.44, reach = Math.min(0.27, length * 0.31), stance = reach * 2 / length;
        if (!walking) {
          settling = null;
          stride = stance / 2;
          for (let i = 0; i < 2; i += 1) {
            startingFoot[i] = legs[i].foot.getWorldPosition(new THREE.Vector3());
            startingFoot[i].x -= dx;
            startingFoot[i].z -= dz;
          }
          planted[0] = startingFoot[0].clone();
          planted[1] = null;
          liftoff.fill(null);
          startTime = 0;
          walking = true;
        } else stride = (stride + distance / length) % 1;
        const startBlend = THREE.MathUtils.smoothstep(startTime += delta, 0, 0.09);
        const phase = Math.sin(stride * Math.PI * 2), lean = -0.08 * running;
        body.rotation.set(lean, phase * 0.025, 0);
        body.position.set(0, -0.035 - reach * 0.2 + 0.015 * running * Math.cos(stride * Math.PI * 4), 0);
        body.updateWorldMatrix(true, false);
        for (let i = 0; i < 2; i += 1) {
          const side = i === 0 ? -1 : 1;
          const cycle = (stride + i * 0.5) % 1;
          let target;
          if (cycle < stance) {
            if (!planted[i]) {
              planted[i] = previousFoot[i].clone();
              group.dispatchEvent({ type: 'footstep', speed, mode });
            }
            liftoff[i] = null;
            target = planted[i].clone();
            target.y = group.localToWorld(new THREE.Vector3(0, 0.1, 0)).y;
          } else {
            if (planted[i]) liftoff[i] = planted[i].clone();
            planted[i] = null;
            const t = (cycle - stance) / (1 - stance), smooth = t * t * (3 - 2 * t);
            target = group.localToWorld(new THREE.Vector3(side * 0.091, 0.1 + Math.sin(Math.PI * t) * (0.025 + running * 0.115), reach * (1 - 2 * smooth)));
            if (liftoff[i]) {
              const lift = THREE.MathUtils.smoothstep(t, 0.03, 0.18);
              target.x = THREE.MathUtils.lerp(liftoff[i].x, target.x, lift);
              target.z = THREE.MathUtils.lerp(liftoff[i].z, target.z, lift);
            }
            if (startBlend < 1) target.lerpVectors(startingFoot[i], target, startBlend);
          }
          placeFoot(body, legs[i], target);
          previousFoot[i] = legs[i].foot.getWorldPosition(new THREE.Vector3());
          arms[i].arm.rotation.set(-phase * -side * THREE.MathUtils.lerp(0.15, 0.6, running), 0, side * (0.075 + running * 0.035));
          arms[i].elbow.rotation.x = 0.12 + running * 0.6 + Math.max(0, phase * -side) * 0.12;
        }
        head.rotation.y = -phase * 0.02;
        return;
      }
      if (walking && walkingMode && !jumping) {
        settling = {
          time: 0,
          y: body.position.y, pitch: body.rotation.x, yaw: body.rotation.y, head: head.rotation.y,
          feet: previousFoot.map((foot) => foot.clone()),
          arms: arms.map(({ arm, elbow }) => ({ x: arm.rotation.x, z: arm.rotation.z, elbow: elbow.rotation.x })),
        };
      }
      walking = false;
      planted.fill(null);
      liftoff.fill(null);
      if (jumping && !takeoff) {
        takeoff = {
          time: 0, position: body.position.clone(), rotation: body.quaternion.clone(), head: head.quaternion.clone(),
          legs: legs.map(({ hip, knee, foot }) => [hip.quaternion.clone(), knee.quaternion.clone(), foot.quaternion.clone()]),
          arms: arms.map(({ arm, elbow }) => [arm.quaternion.clone(), elbow.quaternion.clone()]),
        };
      } else if (!jumping) takeoff = null;
      if (settling && walkingMode && !jumping) {
        const t = Math.min(1, (settling.time += delta) / 0.3), blend = t * t * (3 - 2 * t);
        body.position.set(0, settling.y * (1 - blend), 0);
        body.rotation.set(settling.pitch * (1 - blend), settling.yaw * (1 - blend), 0);
        body.updateWorldMatrix(true, false);
        for (let i = 0; i < 2; i += 1) {
          const side = i === 0 ? -1 : 1;
          const rest = group.localToWorld(new THREE.Vector3(side * 0.091, 0.1, 0));
          const target = settling.feet[i].clone().lerp(rest, blend);
          target.y = Math.max(target.y, rest.y) + Math.sin(Math.PI * t) * 0.025;
          placeFoot(body, legs[i], target);
          arms[i].arm.rotation.set(settling.arms[i].x * (1 - blend), 0, THREE.MathUtils.lerp(settling.arms[i].z, side * 0.075, blend));
          arms[i].elbow.rotation.x = THREE.MathUtils.lerp(settling.arms[i].elbow, 0.12, blend);
        }
        head.rotation.y = settling.head * (1 - blend);
        if (t === 1) settling = null;
        return;
      }
      settling = null;
      const phase = Math.sin(stride * Math.PI * 2);
      const lean = -0.10 * running * weight;
      body.rotation.x = lean;
      body.position.z = 0;
      let lowestFoot = Infinity;
      for (let i = 0; i < 2; i += 1) {
        const side = i === 0 ? -1 : 1;
        const swing = phase * -side * weight;
        const hip = jumping ? side * 0.14 : swing * THREE.MathUtils.lerp(0.36, 0.58, running);
        const knee = jumping ? -0.3 : -Math.max(0, swing) * THREE.MathUtils.lerp(0.45, 0.78, running);
        legs[i].hip.rotation.set(hip, 0, 0);
        legs[i].knee.rotation.set(knee, 0, 0);
        legs[i].foot.rotation.set(-lean - hip - knee, 0, 0);
        arms[i].arm.rotation.x = jumping ? -0.28 : -swing * THREE.MathUtils.lerp(0.28, 0.6, running);
        arms[i].arm.rotation.z = side * (jumping ? 0.35 : 0.075 + running * weight * 0.035);
        arms[i].elbow.rotation.x = 0.12 + running * weight * 0.6 + Math.max(0, swing) * 0.12;
        const soleHeight = 0.94 * Math.cos(lean) - 0.44 * Math.cos(lean + hip) - 0.40 * Math.cos(lean + hip + knee) - 0.10;
        lowestFoot = Math.min(lowestFoot, soleHeight);
      }
      const flight = running * weight * 0.04 * Math.max(0, Math.cos(stride * 2)) ** 2;
      body.position.y = jumping ? 0 : -lowestFoot + flight;
      body.rotation.y = phase * weight * 0.035 + Math.sin(idle * 1.2) * (1 - weight) * 0.008;
      head.rotation.y = -phase * weight * 0.02;
      if (takeoff) blendTakeoff(takeoff, body, head, legs, arms, delta);
    },
  };
}
