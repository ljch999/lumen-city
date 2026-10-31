import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SKIN = 0xbf9272;
const HAIR = 0x292626;
const SHIRT = 0x3b5860;

function colored(geometry, color, matrix, rig = 0, forearm = false) {
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const movement = new Float32Array(geometry.attributes.position.count);
  const shade = new THREE.Color(color);
  for (let i = 0; i < colors.length; i += 3) shade.toArray(colors, i);
  for (let i = 0; i < movement.length; i += 1) {
    movement[i] = forearm ? rig * (geometry.attributes.position.getY(i) + 0.5) : rig;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('driverRig', new THREE.BufferAttribute(movement, 1));
  geometry.applyMatrix4(matrix);
  return geometry;
}

function driverGeometry() {
  const parts = [], object = new THREE.Object3D();
  function piece(geometry, color, x, y, z, sx, sy, sz, rig = 0) {
    object.position.set(x, y, z);
    object.rotation.set(0, 0, 0);
    object.scale.set(sx, sy, sz);
    object.updateMatrix();
    parts.push(colored(geometry, color, object.matrix, rig));
  }
  function limb(from, to, radius, color, rig = 0) {
    const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to), axis = end.clone().sub(start);
    object.position.copy(start).add(end).multiplyScalar(0.5);
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
    object.scale.set(radius, axis.length(), radius);
    object.updateMatrix();
    parts.push(colored(new THREE.CylinderGeometry(1, 1, 1, 10), color, object.matrix, rig, rig !== 0));
  }
  const sphere = () => new THREE.SphereGeometry(1, 16, 10);
  piece(sphere(), SHIRT, -0.34, 1.04, 0.01, 0.205, 0.235, 0.115);
  piece(sphere(), SKIN, -0.34, 1.22, -0.015, 0.045, 0.07, 0.045);
  piece(sphere(), SKIN, -0.34, 1.315, -0.02, 0.084, 0.113, 0.085);
  piece(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), HAIR, -0.34, 1.37, -0.012, 0.087, 0.064, 0.087);
  piece(new THREE.BoxGeometry(1, 1, 1), SKIN, -0.34, 1.31, -0.105, 0.017, 0.036, 0.014);
  piece(new THREE.BoxGeometry(1, 1, 1), 0x815c50, -0.34, 1.282, -0.101, 0.028, 0.004, 0.003);
  for (const side of [-1, 1]) {
    piece(sphere(), SKIN, -0.34 + side * 0.085, 1.315, -0.013, 0.014, 0.025, 0.018);
    piece(sphere(), 0xe8e4d6, -0.34 + side * 0.031, 1.335, -0.101, 0.014, 0.007, 0.004);
    piece(sphere(), HAIR, -0.34 + side * 0.031, 1.335, -0.105, 0.004, 0.004, 0.003);
    piece(new THREE.BoxGeometry(1, 1, 1), HAIR, -0.34 + side * 0.031, 1.351, -0.099, 0.025, 0.004, 0.003);
    limb([-0.34 + side * 0.17, 1.13, -0.02], [-0.34 + side * 0.17, 1.035, -0.24], 0.06, SHIRT);
    limb([-0.34 + side * 0.17, 1.035, -0.24], [-0.34 + side * 0.11, 1.10, -0.43], 0.038, SKIN, side);
    piece(sphere(), SKIN, -0.34 + side * 0.11, 1.10, -0.43, 0.037, 0.04, 0.033, side);
  }
  object.position.set(-0.34, 1.1, -0.46);
  object.rotation.set(-0.18, 0, 0);
  object.scale.set(1, 1, 1);
  object.updateMatrix();
  parts.push(colored(new THREE.TorusGeometry(0.14, 0.015, 8, 24), HAIR, object.matrix, 2));
  const wheelCenter = new THREE.Vector3(-0.34, 1.1, -0.46);
  const wheelTilt = new THREE.Euler(-0.18, 0, 0);
  for (const [x, y, width, height] of [[0, 0, 0.07, 0.045], [-0.07, 0, 0.14, 0.018], [0.07, 0, 0.14, 0.018], [0, -0.065, 0.018, 0.13]]) {
    object.position.set(x, y, 0).applyEuler(wheelTilt).add(wheelCenter);
    object.rotation.copy(wheelTilt);
    object.scale.set(width, height, 0.02);
    object.updateMatrix();
    parts.push(colored(new THREE.BoxGeometry(1, 1, 1), HAIR, object.matrix, 2));
  }
  const geometry = mergeGeometries(parts);
  if (!geometry) throw new Error('无法合并交通车辆驾驶员模型');
  parts.forEach((part) => part.dispose());
  return geometry;
}

const GEOMETRY = driverGeometry();
const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });

export function createTrafficDriver() {
  const driver = new THREE.Mesh(GEOMETRY, MATERIAL);
  driver.name = 'traffic driver';
  return driver;
}

export function createTrafficDrivers(scene, cars) {
  const geometry = GEOMETRY.clone();
  geometry.setAttribute('instanceFade', new THREE.InstancedBufferAttribute(new Float32Array(cars.length), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('instanceSteering', new THREE.InstancedBufferAttribute(new Float32Array(cars.length), 1).setUsage(THREE.DynamicDrawUsage));
  const material = MATERIAL.clone();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float instanceFade;
        attribute float instanceSteering;
        attribute float driverRig;
        varying float vInstanceFade;
        vec3 rotateDriverWheel(vec3 point, float angle) {
          float c = cos(-0.18), s = sin(-0.18);
          vec3 wheelPlane = vec3(point.x, c * point.y + s * point.z, -s * point.y + c * point.z);
          float ca = cos(angle), sa = sin(angle);
          wheelPlane.xy = vec2(ca * wheelPlane.x - sa * wheelPlane.y, sa * wheelPlane.x + ca * wheelPlane.y);
          return vec3(wheelPlane.x, c * wheelPlane.y - s * wheelPlane.z, s * wheelPlane.y + c * wheelPlane.z);
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if (driverRig > 1.5) objectNormal = rotateDriverWheel(objectNormal, instanceSteering);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (driverRig > 1.5) {
          vec3 center = vec3(-0.34, 1.1, -0.46);
          transformed = center + rotateDriverWheel(transformed - center, instanceSteering);
        } else if (abs(driverRig) > 0.0001) {
          vec3 grip = vec3(sign(driverRig) * 0.11, 0.0, 0.03);
          transformed += (rotateDriverWheel(grip, instanceSteering) - grip) * abs(driverRig);
        }
        vInstanceFade = instanceFade;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceFade;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        if (vInstanceFade < 0.999) {
          vec2 p = mod(floor(gl_FragCoord.xy), 4.0);
          float threshold = (mod(p.x, 2.0) * 8.0 + mod(p.y, 2.0) * 4.0 +
            mod(floor(p.x / 2.0) + floor(p.y / 2.0), 2.0) * 2.0 + floor(p.y / 2.0) + 0.5) / 16.0;
          if (vInstanceFade < threshold) discard;
        }`);
  };
  material.customProgramCacheKey = () => 'city-traffic-driver-fade';
  const mesh = new THREE.InstancedMesh(geometry, material, cars.length);
  mesh.name = 'traffic drivers';
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4(), offset = new THREE.Matrix4(), position = new THREE.Vector3();
  const colors = [new THREE.Color(1, 1, 1), new THREE.Color(0.85, 0.78, 0.72), new THREE.Color(0.68, 0.58, 0.5)];
  return {
    update(camera) {
      let count = 0;
      for (const car of cars) {
        if (car.parked || car.controlled || car.role === 'bus' || car.visualFade <= 0) continue;
        position.setFromMatrixPosition(car.model.matrix);
        const distance = camera.position.distanceTo(position);
        const fade = car.visualFade * (1 - THREE.MathUtils.smoothstep(distance, 36, 48));
        if (fade <= 0) continue;
        offset.makeTranslation(0, car.vehicleType === 2 ? 0.1 : 0, car.vehicleType === 2 ? -0.6 : 0);
        matrix.multiplyMatrices(car.model.matrix, offset);
        mesh.setMatrixAt(count, matrix);
        mesh.setColorAt(count, colors[car.id % colors.length]);
        geometry.getAttribute('instanceFade').setX(count, fade);
        geometry.getAttribute('instanceSteering').setX(count, THREE.MathUtils.clamp(car.wheelSteer * 2.4, -1.1, 1.1));
        count += 1;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        geometry.getAttribute('instanceFade').needsUpdate = true;
        geometry.getAttribute('instanceSteering').needsUpdate = true;
      }
    },
  };
}
