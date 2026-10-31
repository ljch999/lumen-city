import * as THREE from 'three';

export function createRowhouseFlightShapes(group) {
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
      if (object.name === 'pitched roof') {
        const roof = geometry.boundingBox;
        for (let slice = 0; slice < 32; slice += 1) {
          const x0 = roof.min.x + (roof.max.x - roof.min.x) * slice / 32;
          const x1 = roof.min.x + (roof.max.x - roof.min.x) * (slice + 1) / 32;
          const center = (roof.min.x + roof.max.x) / 2;
          const near = Math.max(0, Math.min(1, 1 - Math.max(0, Math.abs((x0 + x1) / 2 - center) - (x1 - x0) / 2) / ((roof.max.x - roof.min.x) / 2)));
          const box = new THREE.Box3(new THREE.Vector3(x0, roof.min.y, roof.min.z), new THREE.Vector3(x1, roof.min.y + (roof.max.y - roof.min.y) * near, roof.max.z)).applyMatrix4(transform);
          shapes.push({ minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z });
        }
      } else {
        const box = geometry.boundingBox.clone().applyMatrix4(transform);
        shapes.push({ minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z });
      }
    }
  });
  if (!shapes.length) throw new Error('街角商铺没有可用于飞行避障的几何');
  return shapes;
}
