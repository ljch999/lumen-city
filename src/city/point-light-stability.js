import * as THREE from 'three';

function skipUnlitPoints() {
  // Zero-intensity padding keeps common light counts stable without adding light calculations.
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const startMarker = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
  const endMarker = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )';
  const start = chunk.indexOf(startMarker);
  const end = chunk.indexOf(endMarker, start);
  if (start < 0 || end < 0 || start !== chunk.lastIndexOf(startMarker) || end !== chunk.lastIndexOf(endMarker)) {
    throw new Error('无法定位 Three.js 的点光源着色器');
  }

  const section = chunk.slice(start, end);
  const entry = 'pointLight = pointLights[ i ];';
  const exit = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const marker = '// city-skip-unlit-point';
  const guardedEntry = `${entry}\n${marker}\nif ( any( notEqual( pointLight.color, vec3( 0.0 ) ) ) ) {`;
  const guardedExit = `${exit}\n}`;
  if (section.indexOf(entry) < 0 || section.indexOf(entry) !== section.lastIndexOf(entry) ||
      section.indexOf(exit) < 0 || section.indexOf(exit) !== section.lastIndexOf(exit) || section.indexOf(entry) > section.indexOf(exit)) {
    throw new Error('Three.js 的点光源着色器格式已改变');
  }
  if (section.includes(marker)) {
    if (section.indexOf(marker) !== section.lastIndexOf(marker) || !section.includes(guardedEntry) || !section.includes(guardedExit)) {
      throw new Error('Three.js 的点光源着色器保护不完整');
    }
    return;
  }
  const guarded = section
    .replace(entry, guardedEntry)
    .replace(exit, guardedExit);
  THREE.ShaderChunk.lights_fragment_begin = chunk.slice(0, start) + guarded + chunk.slice(end);
}

export function createPointLightStabilizer(scene, camera) {
  skipUnlitPoints();
  const group = new THREE.Group();
  group.name = 'city light stabilization';
  const padding = Array.from({ length: 32 }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 1, 2);
    light.position.set(0, 1000000, 0);
    group.add(light);
    return light;
  });
  scene.add(group);

  return () => {
    let real = 0;
    scene.traverseVisible((object) => {
      if (object.isPointLight && object.parent !== group && object.layers.test(camera.layers)) real += 1;
    });
    const target = real <= 24 ? 24 : 32;
    const needed = Math.max(0, target - real);
    for (let i = 0; i < padding.length; i += 1) {
      padding[i].layers.mask = camera.layers.mask;
      padding[i].visible = i < needed;
    }
  };
}
