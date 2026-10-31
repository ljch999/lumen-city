import * as THREE from 'three';

export function createStadiumLighting(group) {
  const lights = [];
  for (const x of [-40, 40]) {
    const light = new THREE.PointLight(0xffe8c8, 0, 150, 2);
    light.name = 'stadium pitch light';
    light.position.set(x, 35, 0);
    light.visible = false;
    group.add(light);
    lights.push(light);
  }
  return (position, night) => {
    const distance = Math.hypot(position.x, position.y - 15, position.z);
    const strength = night * (1 - THREE.MathUtils.smoothstep(distance, 160, 220));
    for (const light of lights) {
      light.visible = strength > 0.001;
      light.intensity = 2000 * strength;
    }
  };
}
