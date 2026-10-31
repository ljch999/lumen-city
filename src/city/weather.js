import * as THREE from 'three';

const COUNT = 1200;
const WIDTH = 54;
const HEIGHT = 25;
const WIND_X = 1.2;
const WIND_Z = 0.35;

const wrap = (value, size) => ((value % size) + size) % size;

export function createCityWeather(scene, sheltersAt) {
  const positions = new Float32Array(COUNT * 6);
  const drops = new Float32Array(COUNT * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.LineBasicMaterial({ color: 0xc1d7de, transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(geometry, material);
  rain.name = 'city rainfall';
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  let seed = 7421, active = false, strength = 0, shelter = 0, underRoof = false, nextRoofCheck = 0, initialized = false;
  let roofs = [], roofX = Infinity, roofZ = Infinity;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.05, 200);
  const roofMeshes = [];

  function covered(x, y, z) {
    for (const roof of roofs) if (x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ && y < roof.flightMaxY) return true;
    return false;
  }

  function sheltered(position) {
    roofMeshes.length = 0;
    scene.traverseVisible((object) => {
      if (!object.isMesh || Array.isArray(object.material) || (!object.castShadow && !object.material.transparent)) return;
      for (let parent = object; parent; parent = parent.parent) if (parent.name === 'city explorer') return;
      roofMeshes.push(object);
    });
    ray.ray.origin.copy(position);
    return ray.intersectObjects(roofMeshes, false).length > 0;
  }

  function placeDrops(position, delta) {
    for (let i = 0; i < COUNT; i += 1) {
      const d = i * 4, p = i * 6;
      if (!initialized) {
        drops[d] = position.x + (random() - 0.5) * WIDTH;
        drops[d + 1] = position.y - 5 + random() * HEIGHT;
        drops[d + 2] = position.z + (random() - 0.5) * WIDTH;
        drops[d + 3] = 15 + random() * 8;
      }
      const x = position.x - WIDTH / 2 + wrap(drops[d] - position.x + WIDTH / 2 + WIND_X * delta, WIDTH);
      const y = position.y - 5 + wrap(drops[d + 1] - position.y + 5 - drops[d + 3] * delta, HEIGHT);
      const z = position.z - WIDTH / 2 + wrap(drops[d + 2] - position.z + WIDTH / 2 + WIND_Z * delta, WIDTH);
      drops[d] = x; drops[d + 1] = y; drops[d + 2] = z;
      positions[p] = x; positions[p + 1] = y; positions[p + 2] = z;
      const blocked = covered(x, y, z);
      positions[p + 3] = x - (blocked ? 0 : 0.06);
      positions[p + 4] = y + (blocked ? 0 : 0.8);
      positions[p + 5] = z - (blocked ? 0 : 0.02);
    }
    initialized = true;
    geometry.attributes.position.needsUpdate = true;
  }

  return {
    get raining() { return active; },
    get strength() { return strength; },
    get underRoof() { return underRoof; },
    toggle() { active = !active; nextRoofCheck = 0; return active; },
    update(delta, cameraPosition) {
      strength = THREE.MathUtils.damp(strength, active ? 1 : 0, 1.3, delta);
      nextRoofCheck -= delta;
      if (nextRoofCheck <= 0 || Math.hypot(cameraPosition.x - roofX, cameraPosition.z - roofZ) > 8) {
        roofs = sheltersAt(cameraPosition.x, cameraPosition.z, WIDTH / 2 + 9);
        roofX = cameraPosition.x; roofZ = cameraPosition.z;
        const knownRoof = covered(cameraPosition.x, cameraPosition.y, cameraPosition.z);
        shelter = !knownRoof && cameraPosition.y < 200 && sheltered(cameraPosition) ? 1 : 0;
        underRoof = knownRoof || Boolean(shelter);
        nextRoofCheck = 0.4;
      }
      if (!active && strength < 0.002) { strength = 0; rain.visible = false; return strength; }
      material.opacity = THREE.MathUtils.damp(material.opacity, strength * (shelter ? 0 : 0.42), 6, delta);
      rain.visible = material.opacity > 0.002;
      if (rain.visible) placeDrops(cameraPosition, delta);
      return strength;
    },
  };
}
