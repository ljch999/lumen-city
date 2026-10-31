import * as THREE from 'three';

// A whole ramp's axis-aligned box would close the open space above and below it.
const RAMP_SLICES = 40;

export function createGarageFlightShapes(group) {
  const shapes = [], instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    geometry.computeBoundingBox();
    const count = object.isInstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(i, instance); else instance.identity();
      transform.multiplyMatrices(object.matrixWorld, instance);
      const slices = object.name === 'parking ramps' ? RAMP_SLICES : 1;
      for (let slice = 0; slice < slices; slice += 1) {
        const bounds = geometry.boundingBox.clone();
        if (slices > 1) {
          const depth = geometry.boundingBox.max.z - geometry.boundingBox.min.z;
          bounds.min.z = geometry.boundingBox.min.z + depth * slice / slices;
          bounds.max.z = geometry.boundingBox.min.z + depth * (slice + 1) / slices;
        }
        bounds.applyMatrix4(transform);
        shapes.push({ minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y, minZ: bounds.min.z, maxZ: bounds.max.z });
      }
    }
  });
  if (!shapes.length) throw new Error('停车楼没有可用于飞行避障的几何');
  return shapes;
}
