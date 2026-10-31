import * as THREE from 'three';

const STRIP = 0.125;
const EPSILON = 1e-6;

function clipZ(polygon, boundary, keepAbove) {
  const result = [];
  let previous = polygon[polygon.length - 1];
  for (const point of polygon) {
    const wasInside = keepAbove ? previous.z >= boundary : previous.z <= boundary;
    const inside = keepAbove ? point.z >= boundary : point.z <= boundary;
    if (wasInside !== inside) {
      const t = (boundary - previous.z) / (point.z - previous.z);
      result.push({ x: previous.x + (point.x - previous.x) * t, z: boundary });
    }
    if (inside) result.push(point);
    previous = point;
  }
  return result;
}

// Office walls are vertical extrusions; slicing their footprint preserves the recessed entrance and chamfered corners.
function extrusionShapes(geometry, transform) {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox.clone().applyMatrix4(transform);
  const position = geometry.getAttribute('position'), indices = geometry.index;
  const vertices = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(transform));
  const count = indices ? indices.count : position.count, stripCount = Math.ceil((bounds.max.z - bounds.min.z) / STRIP);
  const strips = Array.from({ length: stripCount }, () => []);
  for (let i = 0; i < count; i += 3) {
    const triangle = [0, 1, 2].map((offset) => vertices[indices ? indices.getX(i + offset) : i + offset]);
    const minZ = Math.min(...triangle.map((point) => point.z)), maxZ = Math.max(...triangle.map((point) => point.z));
    const first = Math.max(0, Math.min(stripCount - 1, Math.floor((minZ - bounds.min.z) / STRIP)));
    const last = Math.max(0, Math.min(stripCount - 1, Math.floor((maxZ - bounds.min.z) / STRIP)));
    for (let index = first; index <= last; index += 1) {
      const low = bounds.min.z + index * STRIP, high = Math.min(bounds.max.z, low + STRIP);
      let polygon = clipZ(triangle, low, true);
      if (!polygon.length) continue;
      polygon = clipZ(polygon, high, false);
      if (!polygon.length) continue;
      strips[index].push({ minX: Math.min(...polygon.map((point) => point.x)), maxX: Math.max(...polygon.map((point) => point.x)),
        minZ: Math.min(...polygon.map((point) => point.z)), maxZ: Math.max(...polygon.map((point) => point.z)) });
    }
  }
  const shapes = [];
  let previous = [];
  for (const strip of strips) {
    strip.sort((a, b) => a.minX - b.minX);
    const intervals = [];
    for (const item of strip) {
      const last = intervals[intervals.length - 1];
      if (last && item.minX <= last.maxX + EPSILON) {
        last.maxX = Math.max(last.maxX, item.maxX);
        last.minZ = Math.min(last.minZ, item.minZ); last.maxZ = Math.max(last.maxZ, item.maxZ);
      } else intervals.push({ ...item });
    }
    const used = new Set(), next = [];
    for (const item of intervals) {
      const existing = previous.find((candidate) => !used.has(candidate) && item.minZ <= candidate.maxZ + EPSILON &&
        Math.abs(candidate.minX - item.minX) <= EPSILON && Math.abs(candidate.maxX - item.maxX) <= EPSILON);
      if (existing) { existing.maxZ = Math.max(existing.maxZ, item.maxZ); used.add(existing); next.push(existing); }
      else {
        const shape = { ...item, minY: bounds.min.y, maxY: bounds.max.y };
        shapes.push(shape); next.push(shape);
      }
    }
    previous = next;
  }
  return shapes;
}

export function createOfficeFlightShapes(group, curved = false) {
  const shapes = [], instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    if (geometry.type === 'ExtrudeGeometry' || (curved && (geometry.type === 'CylinderGeometry' || geometry.type === 'TorusGeometry'))) {
      shapes.push(...extrusionShapes(geometry, object.matrixWorld));
      return;
    }
    geometry.computeBoundingBox();
    const count = object.isInstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(i, instance); else instance.identity();
      transform.multiplyMatrices(object.matrixWorld, instance);
      const box = geometry.boundingBox.clone().applyMatrix4(transform);
      shapes.push({ minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z });
    }
  });
  if (!shapes.length) throw new Error('普通办公楼没有可用于飞行避障的几何');
  return shapes;
}
