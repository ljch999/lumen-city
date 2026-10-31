import * as THREE from 'three';
import { TRAFFIC_WHEEL_AXLES, TRAFFIC_WHEEL_TRACK } from './traffic-vehicles.js';

const SEGMENTS = 4;
const VERTICES_PER_PATCH = (SEGMENTS + 1) ** 2;
const INDICES_PER_PATCH = SEGMENTS * SEGMENTS * 6;
const SURFACE_OFFSET = 0.012;

export function createTrafficContactShadows(scene, vehicles, groundHeight) {
  const capacity = vehicles.length * 5;
  const positions = new Float32Array(capacity * VERTICES_PER_PATCH * 3);
  const strengths = new Float32Array(capacity * VERTICES_PER_PATCH);
  const uvs = new Float32Array(capacity * VERTICES_PER_PATCH * 2);
  const indices = new Uint16Array(capacity * INDICES_PER_PATCH);
  for (let patch = 0; patch < capacity; patch += 1) {
    const base = patch * VERTICES_PER_PATCH;
    for (let row = 0; row <= SEGMENTS; row += 1) for (let col = 0; col <= SEGMENTS; col += 1) {
      const uv = (base + row * (SEGMENTS + 1) + col) * 2;
      uvs[uv] = col / SEGMENTS; uvs[uv + 1] = row / SEGMENTS;
    }
    for (let row = 0; row < SEGMENTS; row += 1) for (let col = 0; col < SEGMENTS; col += 1) {
      const a = base + row * (SEGMENTS + 1) + col, at = patch * INDICES_PER_PATCH + (row * SEGMENTS + col) * 6;
      indices.set([a, a + SEGMENTS + 1, a + 1, a + 1, a + SEGMENTS + 1, a + SEGMENTS + 2], at);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('strength', new THREE.BufferAttribute(strengths, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float strength; varying float vStrength; varying vec2 vUv; void main() { vStrength = strength; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vStrength; varying vec2 vUv; void main() { float r = length(vUv * 2.0 - 1.0); float alpha = pow(max(0.0, 1.0 - r), 1.25) * vStrength * 0.62; if (alpha < 0.001) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, alpha); }',
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'traffic wheel contact shadows';
  mesh.frustumCulled = false;
  scene.add(mesh);
  const point = new THREE.Vector3(), samplePositions = new Float32Array(VERTICES_PER_PATCH * 3);

  function appendPatch(slot, angle, width, length, opacity, requirePlane) {
    const ground = groundHeight(point.x, point.z);
    if (ground === null) return false;
    if (!Number.isFinite(ground)) throw new Error('车辆接触阴影地面高度无效');
    const gap = point.y - ground;
    if (gap < -0.08 || gap > 0.1) return false;
    const strength = opacity * THREE.MathUtils.clamp((0.1 - Math.max(0, gap)) / 0.08, 0, 1);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    let low = Infinity, high = -Infinity;
    for (let row = 0; row <= SEGMENTS; row += 1) for (let col = 0; col <= SEGMENTS; col += 1) {
      const localX = (col / SEGMENTS - 0.5) * width, localZ = (row / SEGMENTS - 0.5) * length;
      const px = point.x + cos * localX + sin * localZ, pz = point.z - sin * localX + cos * localZ;
      const height = groundHeight(px, pz);
      if (height === null) return false;
      if (!Number.isFinite(height)) throw new Error('车辆接触阴影地面高度无效');
      low = Math.min(low, height); high = Math.max(high, height);
      const at = (row * (SEGMENTS + 1) + col) * 3;
      samplePositions[at] = px; samplePositions[at + 1] = height + SURFACE_OFFSET; samplePositions[at + 2] = pz;
    }
    if (high - low > (requirePlane ? 1 : 0.3)) return false;
    if (requirePlane) {
      const y = (row, col) => samplePositions[(row * (SEGMENTS + 1) + col) * 3 + 1];
      for (let row = 0; row <= SEGMENTS; row += 1) for (let col = 0; col <= SEGMENTS; col += 1) {
        const u = col / SEGMENTS, v = row / SEGMENTS;
        const expected = (1 - v) * ((1 - u) * y(0, 0) + u * y(0, SEGMENTS)) + v * ((1 - u) * y(SEGMENTS, 0) + u * y(SEGMENTS, SEGMENTS));
        if (Math.abs(y(row, col) - expected) > 0.003) return false;
      }
    }
    const base = slot * VERTICES_PER_PATCH;
    positions.set(samplePositions, base * 3);
    strengths.fill(strength, base, base + VERTICES_PER_PATCH);
    return true;
  }

  return {
    update(camera) {
      let count = 0;
      for (const car of vehicles) {
        if (car.role === 'bus' || car.visualFade <= 0) continue;
        const distance = camera.position.distanceTo(car.model.position);
        const fade = car.visualFade * THREE.MathUtils.clamp((45 - distance) / 15, 0, 1);
        if (fade <= 0) continue;
        const axles = TRAFFIC_WHEEL_AXLES[car.vehicleType];
        for (const [axle, z] of axles.entries()) for (const x of [-TRAFFIC_WHEEL_TRACK, TRAFFIC_WHEEL_TRACK]) {
          point.set(x, 0, z).applyMatrix4(car.model.matrix);
          const angle = car.model.rotation.y + (axle === 0 ? car.wheelSteer : 0);
          if (appendPatch(count, angle, 0.48 * car.size.x, 0.6 * car.size.z, fade, false)) count += 1;
        }
        point.set(0, 0, 0).applyMatrix4(car.model.matrix);
        if (appendPatch(count, car.model.rotation.y, 2.2 * car.size.x, 3.6 * car.size.z, fade * 0.75, true)) count += 1;
      }
      geometry.setDrawRange(0, count * INDICES_PER_PATCH);
      mesh.visible = count > 0;
      if (count) {
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.strength.needsUpdate = true;
      }
    },
  };
}
