import * as THREE from 'three';

const RADIUS = 0.54;
const COLORS = [0x2e5a69, 0x784944, 0x465b65, 0x88795f, 0x465e52, 0x5c536b];
const UP = new THREE.Vector3(0, 1, 0);

export function createPedestrianUmbrellas(group, people) {
  const canopyProfile = [[RADIUS, -0.1], [0.48, -0.04], [0.32, 0.04], [0.16, 0.09], [0, 0.105]].map(([x, y]) => new THREE.Vector2(x, y));
  const canopy = new THREE.InstancedMesh(new THREE.LatheGeometry(canopyProfile, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, side: THREE.DoubleSide }), people.length);
  const shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8),
    new THREE.MeshStandardMaterial({ color: 0x71838a, roughness: 0.4, metalness: 0.55 }), people.length);
  canopy.name = 'pedestrians umbrella canopies';
  shaft.name = 'pedestrians umbrella shafts';
  canopy.frustumCulled = shaft.frustumCulled = false;
  canopy.visible = shaft.visible = false;
  const item = new THREE.Object3D(), top = new THREE.Vector3(), direction = new THREE.Vector3(), color = new THREE.Color();
  const shelters = people.map(() => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, flightMaxY: -Infinity }));
  let wasVisible = false;
  people.forEach((person, i) => canopy.setColorAt(i, color.setHex(COLORS[i % COLORS.length])));
  group.add(canopy, shaft);

  return {
    shelters(x, z, radius) {
      return shelters.filter((roof) => roof.flightMaxY > -Infinity && roof.maxX >= x - radius && roof.minX <= x + radius && roof.maxZ >= z - radius && roof.minZ <= z + radius);
    },
    update() {
      if (!people.some((person) => person.active && person.umbrellaBlend * person.opacity >= 0.01)) {
        if (wasVisible) {
          canopy.visible = shaft.visible = false;
          shelters.forEach((roof) => { roof.flightMaxY = -Infinity; });
          wasVisible = false;
        }
        return;
      }
      let visible = false;
      people.forEach((person, i) => {
        const size = person.active ? person.umbrellaBlend * person.opacity : 0;
        const roof = shelters[i];
        if (size < 0.01) {
          item.position.set(0, -10000, 0); item.rotation.set(0, 0, 0); item.scale.setScalar(0.0001); item.updateMatrix();
          canopy.setMatrixAt(i, item.matrix); shaft.setMatrixAt(i, item.matrix);
          roof.flightMaxY = -Infinity;
          return;
        }
        visible = true;
        const cos = Math.cos(person.yaw), sin = Math.sin(person.yaw);
        const side = Math.sign((person.umbrellaGrip.x - person.x) * cos - (person.umbrellaGrip.z - person.z) * sin) || (i % 2 ? -1 : 1);
        const offset = side * 0.32 * person.height;
        top.set(person.x + cos * offset, person.ground + 2.16 * person.height, person.z - sin * offset);
        item.position.copy(top); item.rotation.set(0, person.yaw, 0); item.scale.set(size * person.height, size * person.height, size * person.height); item.updateMatrix();
        canopy.setMatrixAt(i, item.matrix);
        direction.copy(top).sub(person.umbrellaGrip);
        const length = direction.length();
        item.position.copy(top).add(person.umbrellaGrip).multiplyScalar(0.5);
        item.quaternion.setFromUnitVectors(UP, direction.multiplyScalar(1 / length));
        item.scale.set(size, length, size); item.updateMatrix();
        shaft.setMatrixAt(i, item.matrix);
        const radius = RADIUS * person.height * size;
        Object.assign(roof, { minX: top.x - radius, maxX: top.x + radius, minZ: top.z - radius, maxZ: top.z + radius,
          flightMaxY: size > 0.8 ? top.y + 0.105 * person.height * size : -Infinity });
      });
      canopy.visible = shaft.visible = visible;
      wasVisible = visible;
      canopy.instanceMatrix.needsUpdate = shaft.instanceMatrix.needsUpdate = true;
    },
  };
}
