import * as THREE from 'three';

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const sphereGeometry = new THREE.SphereGeometry(1, 16, 10);
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 16);
const materials = {
  shell: new THREE.MeshStandardMaterial({ color: 0xd9d2bc, roughness: 0.48, metalness: 0.28 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x303d3b, roughness: 0.46, metalness: 0.48 }),
  apron: new THREE.MeshStandardMaterial({ color: 0x4b6356, roughness: 0.86 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xbda275, roughness: 0.38, metalness: 0.65 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x1a3937, roughness: 0.24, metalness: 0.38 }),
  light: new THREE.MeshStandardMaterial({ color: 0x9ef0d6, emissive: 0x58d0ad, emissiveIntensity: 1.2 }),
};

export function createAuroraBarista() {
  const group = new THREE.Group();
  group.name = 'Aurora barista';
  group.position.set(-0.7, 0, -6.55);

  function part(parent, geometry, material, name, position, scale) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    // Animated descendants must remain separate from the city's static mesh batches.
    mesh.userData.spatialChunk = true;
    parent.add(mesh);
    return mesh;
  }
  function ball(parent, material, name, x, y, z, sx, sy, sz) {
    return part(parent, sphereGeometry, material, name, [x, y, z], [sx, sy, sz]);
  }
  function panel(parent, material, name, x, y, z, sx, sy, sz) {
    return part(parent, boxGeometry, material, name, [x, y, z], [sx, sy, sz]);
  }

  for (const side of [-1, 1]) {
    ball(group, materials.joint, 'barista shoe', side * 0.15, 0.07, 0.045, 0.14, 0.07, 0.22);
    panel(group, materials.shell, 'barista lower leg', side * 0.15, 0.32, 0, 0.18, 0.46, 0.19);
    ball(group, materials.joint, 'barista knee', side * 0.15, 0.58, 0, 0.105, 0.105, 0.105);
    panel(group, materials.shell, 'barista upper leg', side * 0.15, 0.76, 0, 0.22, 0.34, 0.22);
  }
  ball(group, materials.joint, 'barista hip', 0, 0.95, 0, 0.31, 0.15, 0.17);
  ball(group, materials.shell, 'barista torso', 0, 1.25, 0, 0.34, 0.4, 0.22);
  panel(group, materials.apron, 'barista apron', 0, 1.17, 0.205, 0.49, 0.55, 0.025);
  panel(group, materials.brass, 'barista apron badge', 0, 1.39, 0.222, 0.18, 0.045, 0.016);
  panel(group, materials.brass, 'barista apron pocket', 0, 1.02, 0.224, 0.27, 0.09, 0.012);
  part(group, cylinderGeometry, materials.joint, 'barista neck', [0, 1.61, 0], [0.105, 0.13, 0.105]);

  const head = new THREE.Group();
  head.name = 'barista head'; head.position.set(0, 1.77, 0); group.add(head);
  ball(head, materials.shell, 'barista head shell', 0, 0, 0, 0.22, 0.23, 0.2);
  ball(head, materials.visor, 'barista faceplate', 0, 0.01, 0.15, 0.18, 0.115, 0.06);
  for (const side of [-1, 1]) ball(head, materials.light, 'barista eye', side * 0.075, 0.025, 0.205, 0.023, 0.025, 0.008);
  panel(head, materials.brass, 'barista headset', 0, 0.205, 0, 0.28, 0.025, 0.14);

  const shoulders = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'barista left shoulder' : 'barista right shoulder';
    shoulder.position.set(side * 0.37, 1.46, 0); group.add(shoulder);
    ball(shoulder, materials.joint, 'barista shoulder joint', 0, 0, 0, 0.12, 0.12, 0.12);
    panel(shoulder, materials.shell, 'barista upper arm', 0, -0.19, 0, 0.18, 0.34, 0.18);
    const elbow = new THREE.Group(); elbow.name = 'barista elbow'; elbow.position.y = -0.38; shoulder.add(elbow);
    ball(elbow, materials.joint, 'barista elbow joint', 0, 0, 0, 0.1, 0.1, 0.1);
    panel(elbow, materials.shell, 'barista forearm', 0, -0.16, 0, 0.15, 0.29, 0.15);
    ball(elbow, materials.joint, 'barista hand', 0, -0.34, 0.02, 0.09, 0.1, 0.075);
    shoulders.push({ shoulder, elbow });
  }
  let time = 0, working = 0;
  return {
    group,
    update(delta, brewing) {
      time += delta;
      working += ((brewing ? 1 : 0) - working) * Math.min(1, delta * 2);
      shoulders[0].shoulder.rotation.x = -0.15 - working * (0.68 + 0.08 * Math.sin(time * 2));
      shoulders[0].elbow.rotation.x = -0.2 - working * 0.52;
      shoulders[1].shoulder.rotation.x = -0.14 - working * (0.4 + 0.1 * Math.sin(time * 2 + 1));
      shoulders[1].elbow.rotation.x = -0.18 - working * 0.38;
      head.rotation.y = Math.sin(time * 0.7) * 0.08 - working * 0.17;
    },
  };
}
