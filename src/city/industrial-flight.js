import * as THREE from 'three';

function clipX(polygon, boundary, greater) {
  const result = [];
  let previous = polygon[polygon.length - 1];
  for (const point of polygon) {
    const previousInside = greater ? previous.x >= boundary : previous.x <= boundary;
    const inside = greater ? point.x >= boundary : point.x <= boundary;
    if (inside !== previousInside) {
      const t = (boundary - previous.x) / (point.x - previous.x);
      result.push({ x: boundary, y: previous.y + (point.y - previous.y) * t });
    }
    if (inside) result.push(point);
    previous = point;
  }
  return result;
}

function monitorShapes(object, bounds) {
  const polygon = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => {
    const point = new THREE.Vector3(x, y, 0).applyMatrix4(object.matrixWorld);
    return { x: point.x, y: point.y };
  });
  const shapes = [];
  for (let low = bounds.min.x; low < bounds.max.x - 1e-9; low += 0.2) {
    const high = Math.min(bounds.max.x, low + 0.2);
    let section = clipX(polygon, low, true);
    if (!section.length) continue;
    section = clipX(section, high, false);
    if (!section.length) continue;
    shapes.push({ minX: Math.min(...section.map((point) => point.x)), maxX: Math.max(...section.map((point) => point.x)),
      minY: Math.min(...section.map((point) => point.y)), maxY: Math.max(...section.map((point) => point.y)),
      minZ: bounds.min.z, maxZ: bounds.max.z });
  }
  return shapes;
}

// Factory stacks and caps are upright, unscaled local cylinders.
function cylinderShapes(object) {
  const { radiusTop, radiusBottom, height } = object.geometry.parameters;
  const bottom = object.position.y - height / 2, top = object.position.y + height / 2, shapes = [];
  for (let low = bottom; low < top - 1e-9; low += 1) {
    const high = Math.min(top, low + 1);
    const radiusAt = (y) => radiusBottom + (radiusTop - radiusBottom) * ((y - bottom) / height);
    const radius = Math.max(radiusAt(low), radiusAt(high));
    for (let zLow = -radius; zLow < radius - 1e-9; zLow += 0.1) {
      const zHigh = Math.min(radius, zLow + 0.1);
      const nearest = zLow <= 0 && zHigh >= 0 ? 0 : Math.min(Math.abs(zLow), Math.abs(zHigh));
      const halfWidth = Math.sqrt(Math.max(0, radius * radius - nearest * nearest));
      shapes.push({ minX: object.position.x - halfWidth, maxX: object.position.x + halfWidth,
        minY: low, maxY: high, minZ: object.position.z + zLow, maxZ: object.position.z + zHigh });
    }
  }
  return shapes;
}

export function createIndustrialFlightLayers(group) {
  const shapes = [], instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.computeBoundingBox();
    if (object.geometry.type === 'CylinderGeometry' && !object.isInstancedMesh) {
      shapes.push(...cylinderShapes(object));
      return;
    }
    const count = object.isInstancedMesh ? object.count : 1;
    for (let index = 0; index < count; index += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(index, instance); else instance.identity();
      transform.multiplyMatrices(object.matrixWorld, instance);
      const bounds = object.geometry.boundingBox.clone().applyMatrix4(transform);
      if (object.name === 'roof monitor') shapes.push(...monitorShapes(object, bounds));
      else shapes.push({ minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y,
        minZ: bounds.min.z, maxZ: bounds.max.z });
    }
  });
  return shapes;
}
