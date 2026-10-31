import * as THREE from 'three';

const X = -133, Z = 91;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = {
  apron: new THREE.MeshStandardMaterial({ color: 0x788b89, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xa3b0a9, roughness: 0.88 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xa2b2ad, roughness: 0.78, metalness: 0.18 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x667d80, roughness: 0.56, metalness: 0.55 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263d44, roughness: 0.62, metalness: 0.35 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x93c3c3, transparent: true, opacity: 0.48, roughness: 0.25, metalness: 0.1, depthWrite: false }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe6b847, roughness: 0.78 }),
  red: new THREE.MeshStandardMaterial({ color: 0x9b3e32, roughness: 0.52, metalness: 0.3 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe4e8df, roughness: 0.5, metalness: 0.2 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x297584, roughness: 0.5, metalness: 0.28 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x182629, roughness: 0.95 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffefd8, emissive: 0xffd9a6, emissiveIntensity: 0.5 }),
};

function sign() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('机场机库标识无法创建：Canvas 2D 不可用');
  context.fillStyle = '#203d45';
  context.fillRect(0, 0, 1024, 128);
  context.fillStyle = '#80d8ca';
  context.fillRect(22, 18, 10, 92);
  context.fillStyle = '#edf2e8';
  context.font = 'bold 57px sans-serif';
  context.fillText('LUMEN AIRCRAFT SERVICE', 56, 84);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(24, 2.1), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createAirportHangar() {
  const group = new THREE.Group();
  group.name = 'Lumen aircraft hangar';
  group.position.set(X, 0, Z);
  const colliders = [], batches = new Map();
  function block(material, x, y, z, width, height, depth, rotation = 0) {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push({ x, y, z, width, height, depth, rotation });
  }
  function solid(x, z, width, depth) {
    colliders.push({ minX: X + x - width / 2, maxX: X + x + width / 2, minZ: Z + z - depth / 2, maxZ: Z + z + depth / 2 });
  }

  block(M.apron, 3, 0.012, 0, 52, 0.025, 44);
  block(M.floor, 0, 0.028, 0, 39.8, 0.05, 33.2);
  for (let x = -18; x <= 18; x += 3) block(M.metal, x, 0.055, 0, 0.025, 0.008, 32.8);
  for (let z = -15; z <= 15; z += 3) block(M.metal, 0, 0.055, z, 39, 0.008, 0.025);
  for (let x = 10; x <= 26; x += 4) block(M.yellow, x, 0.045, 0, 2, 0.012, 0.14);

  for (const side of [-1, 1]) {
    block(M.wall, 0, 4.6, side * 16.8, 40, 9.2, 0.4);
    block(M.glass, 0, 10.8, side * 16.8, 39.4, 3.2, 0.12);
    block(M.metal, 0, 12.5, side * 16.8, 40, 0.25, 0.45);
    solid(0, side * 16.8, 40, 0.4);
    for (let x = -19.5; x <= 19.5; x += 3.9) {
      block(M.metal, x, 6.6, side * 16.8, 0.18, 13.1, 0.34);
    }
    block(M.wall, 19.8, 5.6, side * 14.5, 0.4, 11.2, 4.6);
    block(M.metal, 20.04, 5.2, side * 13.5, 0.2, 9.8, 2.4);
    solid(19.8, side * 14.5, 0.4, 4.6);
    for (let z = 12.6; z <= 14.4; z += 0.6) block(M.dark, 20.17, 5.2, side * z, 0.08, 9.6, 0.08);
  }
  block(M.wall, -19.8, 6.25, 0, 0.4, 12.5, 33.6);
  solid(-19.8, 0, 0.4, 33.6);
  for (let z = -15.6; z <= 15.6; z += 3.9) block(M.metal, -19.8, 6.25, z, 0.3, 12.4, 0.16);
  block(M.metal, 19.8, 11.6, 0, 0.5, 2.2, 33.5);
  block(M.dark, 0, 13, 0, 40.8, 0.6, 34.6);
  for (let x = -18; x <= 18; x += 6) {
    block(M.metal, x, 12.55, 0, 0.28, 0.55, 33);
    for (const side of [-1, 1]) block(M.light, x, 12.2, side * 7, 0.22, 0.08, 5);
  }
  for (let z = -14; z <= 14; z += 4) block(M.wall, 0, 13.32, z, 39, 0.08, 0.07);
  const title = sign();
  title.position.set(20.12, 11.65, 0);
  title.rotation.y = Math.PI / 2;
  group.add(title);

  for (const side of [-1, 1]) {
    block(M.dark, -17, 0.55, side * 8.5, 1.7, 1.05, 5.6);
    block(M.metal, -17, 1.1, side * 8.5, 1.9, 0.13, 5.8);
    solid(-17, side * 8.5, 1.9, 5.8);
    for (const z of [6.5, 8.5, 10.5]) {
      block(M.red, -17, 1.3, side * z, 0.75, 0.32, 0.6);
      block(M.metal, -17, 1.49, side * z, 0.38, 0.08, 0.25);
    }
    block(M.metal, -10, 1.9, side * 14.8, 6.5, 3.8, 0.8);
    block(M.dark, -10, 2.4, side * 14.3, 6, 0.15, 0.7);
    block(M.dark, -10, 1.2, side * 14.3, 6, 0.15, 0.7);
    solid(-10, side * 14.55, 6.5, 1.3);
    for (const x of [-12, -10, -8]) {
      block(M.blue, x, 1.65, side * 14.2, 1.1, 0.75, 0.7);
      block(M.yellow, x, 2.85, side * 14.2, 0.75, 0.6, 0.7);
    }
    block(M.red, -5, 0.65, side * 12.8, 1.3, 1.25, 1.1);
    block(M.metal, -5, 1.3, side * 12.8, 1.4, 0.12, 1.2);
    solid(-5, side * 12.8, 1.4, 1.2);
  }

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 9.1, 4, 16), M.white);
  body.name = 'maintenance aircraft fuselage';
  body.position.set(-1, 2.25, 0);
  body.rotation.z = -Math.PI / 2;
  group.add(body);
  const wing = new THREE.Shape();
  wing.moveTo(-2.35, -7.5);
  wing.lineTo(-0.35, -7.5);
  wing.lineTo(0.35, -1.5);
  wing.lineTo(0.35, 1.5);
  wing.lineTo(-0.35, 7.5);
  wing.lineTo(-2.35, 7.5);
  wing.closePath();
  const wingGeometry = new THREE.ExtrudeGeometry(wing, { depth: 0.24, bevelEnabled: false });
  wingGeometry.rotateX(-Math.PI / 2);
  const wingMesh = new THREE.Mesh(wingGeometry, M.white);
  wingMesh.name = 'maintenance aircraft wing';
  wingMesh.position.y = 2.33;
  group.add(wingMesh);
  block(M.blue, -1.35, 2.59, -7.2, 1.8, 0.06, 0.45);
  block(M.blue, -1.35, 2.59, 7.2, 1.8, 0.06, 0.45);
  block(M.white, -5.7, 2.4, 0, 1.5, 0.17, 5.5);
  const fin = new THREE.Shape();
  fin.moveTo(-7.1, 2.4);
  fin.lineTo(-5.0, 2.4);
  fin.lineTo(-6.0, 4.0);
  fin.lineTo(-7.1, 4.0);
  fin.closePath();
  const tail = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.16, bevelEnabled: false }), M.blue);
  tail.position.z = -0.08;
  group.add(tail);
  block(M.blue, -1, 2.15, -1.03, 8.7, 0.2, 0.06);
  block(M.blue, -1, 2.15, 1.03, 8.7, 0.2, 0.06);
  solid(-1, 0, 11.4, 2.2);
  solid(-1, 0, 2.7, 15);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), M.glass);
  canopy.position.set(0.2, 3.02, 0);
  canopy.scale.set(1.55, 0.65, 0.83);
  group.add(canopy);
  block(M.dark, 4.72, 2.25, 0, 0.14, 3.1, 0.18);
  block(M.dark, 4.72, 2.25, 0, 0.14, 0.18, 3.1);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.28, 12), M.metal);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(4.78, 2.25, 0);
  group.add(hub);
  for (const [x, z] of [[-2.8, -1.7], [-2.8, 1.7], [3, 0]]) {
    block(M.metal, x, 1.0, z, 0.12, 1.7, 0.12);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 16), M.tire);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.46, z);
    group.add(wheel);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 12), M.metal);
    wheelHub.rotation.x = Math.PI / 2;
    wheelHub.position.copy(wheel.position);
    group.add(wheelHub);
  }

  const object = new THREE.Object3D();
  for (const [material, parts] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, parts.length);
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      object.position.set(part.x, part.y, part.z);
      object.rotation.set(0, part.rotation, 0);
      object.scale.set(part.width, part.height, part.depth);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const lights = [-7, 7].map((z) => {
    const light = new THREE.PointLight(0xffe8c6, 0, 31, 2);
    light.position.set(0, 10, z);
    light.name = 'hangar interior light';
    light.visible = false;
    group.add(light);
    return light;
  });
  return {
    group,
    colliders,
    update(position, night) {
      for (const light of lights) {
        light.visible = night > 0.001 && Math.hypot(position.x - X, position.y - light.position.y, position.z - Z - light.position.z) < 38;
        light.intensity = 170 * night;
      }
    },
  };
}
