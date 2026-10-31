import * as THREE from 'three';
import { createSpatialIndex } from './spatial.js';
import { setStreetLampLighting, STREET_LAMP_HEIGHT, STREET_LAMP_LENS_HEIGHT } from './street.js';

export function createStreetLighting(scene, obstacles) {
  const nearby = createSpatialIndex(obstacles.filter((obstacle) => obstacle.kind === 'streetlight'));
  const lights = Array.from({ length: 6 }, () => {
    const light = new THREE.PointLight(0xffd6a4, 0, 24, 2);
    scene.add(light);
    return light;
  });
  let lastX = Infinity, lastZ = Infinity;
  const assigned = new Array(lights.length).fill(false);
  return (position, night) => {
    setStreetLampLighting(night);
    if (Math.hypot(position.x - lastX, position.z - lastZ) > 7) {
      lastX = position.x;
      lastZ = position.z;
      const candidates = nearby(position.x, position.z, 45).map((obstacle) => {
        const x = (obstacle.minX + obstacle.maxX) / 2, z = (obstacle.minZ + obstacle.maxZ) / 2;
        return { x, y: obstacle.cameraMaxY - STREET_LAMP_HEIGHT + STREET_LAMP_LENS_HEIGHT, z, distance: (x - position.x) ** 2 + (z - position.z) ** 2 };
      }).filter((light) => light.distance < 45 ** 2).sort((a, b) => a.distance - b.distance);
      lights.forEach((light, index) => {
        const source = candidates[index];
        assigned[index] = Boolean(source);
        if (source) light.position.set(source.x, source.y, source.z);
      });
    }
    lights.forEach((light, index) => {
      light.visible = night > 0.001;
      light.intensity = assigned[index] ? 55 * night : 0;
    });
  };
}
