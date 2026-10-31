import * as THREE from 'three';

const providers = new WeakMap();
const modelBounds = new THREE.Box3();

export function registerFlightBounds(obstacle, provider) {
  providers.set(obstacle, provider);
}

export function hasFlightBounds(obstacle) {
  return providers.has(obstacle);
}

export function flightBoundsFor(obstacle) {
  const bounds = providers.get(obstacle)();
  if (!Number.isFinite(bounds.minY) || !Number.isFinite(bounds.maxY) || bounds.minY > bounds.maxY) {
    throw new Error(`无法读取 ${obstacle.kind} 的飞行碰撞高度`);
  }
  return bounds;
}

export function registerModelFlightBounds(obstacle, model, update) {
  registerFlightBounds(obstacle, () => {
    if (update) update();
    modelBounds.setFromObject(model);
    return { minY: modelBounds.min.y, maxY: modelBounds.max.y };
  });
}
