import * as THREE from 'three';
import { createOfficeFlightShapes } from './office-flight-shapes.js';

// The long diagonal braces need short boxes; one box per brace would block open air.
const BRACE_SLICES = 24;
const CROWN_SLICES = 12;

export function createLanternFlightShapes(group) {
  group.updateMatrixWorld(true);
  const braces = group.getObjectByName('structural diagonal braces');
  const crown = group.getObjectByName('lantern tapered crown');
  if (!braces || !crown) throw new Error('灯塔楼缺少飞行碰撞所需的斜撑或冠顶');
  const shell = group.clone();
  shell.getObjectByName('structural diagonal braces').removeFromParent();
  shell.getObjectByName('lantern tapered crown').removeFromParent();
  const shapes = createOfficeFlightShapes(shell);
  const instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  braces.geometry.computeBoundingBox();
  for (let i = 0; i < braces.count; i += 1) {
    braces.getMatrixAt(i, instance);
    transform.multiplyMatrices(braces.matrixWorld, instance);
    const total = braces.geometry.boundingBox.max.y - braces.geometry.boundingBox.min.y;
    for (let slice = 0; slice < BRACE_SLICES; slice += 1) {
      const bounds = braces.geometry.boundingBox.clone();
      bounds.min.y = braces.geometry.boundingBox.min.y + total * slice / BRACE_SLICES;
      bounds.max.y = braces.geometry.boundingBox.min.y + total * (slice + 1) / BRACE_SLICES;
      bounds.applyMatrix4(transform);
      shapes.push({ minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y, minZ: bounds.min.z, maxZ: bounds.max.z });
    }
  }
  // Bound each taper slice using its actual transformed ring vertices.
  const { radiusBottom, radiusTop, height, radialSegments, thetaStart, thetaLength } = crown.geometry.parameters;
  const point = new THREE.Vector3();
  for (let slice = 0; slice < CROWN_SLICES; slice += 1) {
    const bounds = new THREE.Box3();
    for (const t of [slice / CROWN_SLICES, (slice + 1) / CROWN_SLICES]) {
      const radius = THREE.MathUtils.lerp(radiusBottom, radiusTop, t);
      for (let i = 0; i <= radialSegments; i += 1) {
        const angle = thetaStart + thetaLength * i / radialSegments;
        bounds.expandByPoint(point.set(radius * Math.sin(angle), height * (t - 0.5), radius * Math.cos(angle)).applyMatrix4(crown.matrixWorld));
      }
    }
    shapes.push({ minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y, minZ: bounds.min.z, maxZ: bounds.max.z });
  }
  return shapes;
}
