import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = {
  structure: new THREE.MeshStandardMaterial({ color: 0xb1c3bd, roughness: 0.6, metalness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x344f57, roughness: 0.5, metalness: 0.55 }),
  walkway: new THREE.MeshStandardMaterial({ color: 0xa7b5ae, roughness: 0.9 }),
  paint: new THREE.MeshStandardMaterial({ color: 0xdbe4d7, roughness: 0.9 }),
  cable: new THREE.MeshStandardMaterial({ color: 0xb4cbc7, roughness: 0.38, metalness: 0.7 }),
  beacon: new THREE.MeshStandardMaterial({ color: 0xffb38a, emissive: 0xf26047, emissiveIntensity: 0.15 }),
};

function instances(group, geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const object = new THREE.Object3D();
  items.forEach(({ x, y, z, sx, sy, sz, rotation = 0 }, i) => {
    object.position.set(x, y, z);
    object.rotation.set(0, rotation, 0);
    object.scale.set(sx, sy, sz);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function bridgeSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('跨河桥标识无法创建：Canvas 2D 不可用');
  context.fillStyle = '#294b51';
  context.fillRect(0, 0, 1024, 160);
  context.fillStyle = '#a5e4d9';
  context.fillRect(25, 30, 9, 100);
  context.fillStyle = '#e9f3e8';
  context.font = 'bold 76px sans-serif';
  context.fillText('LUMEN RIVER BRIDGE', 60, 105);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createRiverBridge() {
  const group = new THREE.Group();
  group.name = 'Lumen river bridge';
  const columns = [-1, 1].map((side) => ({ x: side * 9.85, y: 11.6, z: 0, sx: 1, sy: 1, sz: 1 }));
  const towers = instances(group, new THREE.CylinderGeometry(0.48, 0.85, 22.8, 8), M.structure, columns);
  towers.name = 'bridge towers';
  instances(group, BOX, M.dark, [
    { x: 0, y: 21.8, z: 0, sx: 20.8, sy: 0.65, sz: 1.15 },
    { x: 0, y: 19.0, z: 0, sx: 20.4, sy: 0.35, sz: 0.75 },
    ...[-1, 1].map((side) => ({ x: side * 9.85, y: 0.34, z: 0, sx: 2, sy: 0.3, sz: 2 })),
  ]);
  const walkways = [], joints = [];
  for (const side of [-1, 1]) {
    walkways.push({ x: side * 7.3, y: 0.235, z: 0, sx: 1.5, sy: 0.025, sz: 46 });
    for (let z = -21; z <= 21; z += 3) joints.push({ x: side * 7.3, y: 0.251, z, sx: 1.46, sy: 0.008, sz: 0.035 });
  }
  instances(group, BOX, M.walkway, walkways);
  instances(group, BOX, M.paint, joints);

  const anchors = [], cables = [];
  const up = new THREE.Vector3(0, 1, 0), object = new THREE.Object3D();
  for (const side of [-1, 1]) for (const direction of [-1, 1]) for (const distance of [5.5, 11, 16.5, 22]) {
    const start = new THREE.Vector3(side * 9.85, 20.9, 0), end = new THREE.Vector3(side * 9.6, 0.65, direction * distance);
    cables.push({ start, end });
    anchors.push({ x: end.x, y: 0.42, z: end.z, sx: 0.45, sy: 0.42, sz: 0.45 });
  }
  instances(group, BOX, M.dark, anchors);
  const cableMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), M.cable, cables.length);
  cableMesh.name = 'bridge stay cables';
  cables.forEach(({ start, end }, index) => {
    const delta = end.clone().sub(start);
    object.position.copy(start).add(end).multiplyScalar(0.5);
    object.quaternion.setFromUnitVectors(up, delta.clone().normalize());
    object.scale.set(0.055, delta.length(), 0.055);
    object.updateMatrix();
    cableMesh.setMatrixAt(index, object.matrix);
  });
  cableMesh.instanceMatrix.needsUpdate = true;
  group.add(cableMesh);
  instances(group, BOX, M.beacon, [-1, 1].map((side) => ({ x: side * 9.85, y: 23.2, z: 0, sx: 0.45, sy: 0.35, sz: 0.45 })));

  const material = bridgeSign();
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.5), material);
    sign.position.set(0, 20.4, side * 0.62);
    if (side < 0) sign.rotation.y = Math.PI;
    group.add(sign);
  }
  const lights = [-1, 1].map((side) => {
    const light = new THREE.PointLight(0xd2fff4, 0, 22, 2);
    light.position.set(side * 9.2, 5, 0);
    light.visible = false;
    group.add(light);
    return light;
  });
  const colliders = [-1, 1].map((side) => ({ minX: side * 9.85 - 0.95, maxX: side * 9.85 + 0.95, minZ: -0.95, maxZ: 0.95, kind: 'bridge' }));
  return {
    group,
    colliders,
    update(position, night) {
      M.beacon.emissiveIntensity = 0.15 + night * 1.2;
      for (const light of lights) {
        light.visible = night > 0.001 && Math.hypot(position.x - light.position.x, position.y - light.position.y, position.z) < 32;
        light.intensity = 85 * night;
      }
    },
  };
}
