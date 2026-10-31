import * as THREE from 'three';

const BEDS = [
  { x: 851, z: -378, rx: 3.1, rz: 2.2 },
  { x: 873, z: -378, rx: 2.7, rz: 2.1 },
  { x: 888, z: -377, rx: 3.0, rz: 1.7 },
  { x: 908, z: -377, rx: 3.0, rz: 1.7 },
];

function leavesGeometry() {
  const positions = [], indices = [];
  for (let i = 0; i < 7; i += 1) {
    const angle = i * Math.PI * 2 / 7, c = Math.cos(angle), s = Math.sin(angle);
    const height = 0.65 + 0.08 * (i % 3), offset = positions.length / 3;
    for (const [r, y, width] of [[0, 0, 0.026], [0.12, height * 0.57, 0.045], [0.34, height, 0]]) {
      for (const side of [-1, 1]) positions.push(c * r - s * width * side, y, s * r + c * width * side);
    }
    indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2,
      offset + 2, offset + 3, offset + 4, offset + 3, offset + 5, offset + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export function createBayPlanting(groundAt) {
  const group = new THREE.Group();
  group.name = 'Bay quarter perennial gardens';
  const soil = new THREE.MeshStandardMaterial({ color: 0x696955, roughness: 1 });
  const foliage = new THREE.MeshStandardMaterial({ color: 0x738d5a, roughness: 1, side: THREE.DoubleSide });
  const stems = new THREE.MeshStandardMaterial({ color: 0x63794d, roughness: 1 });
  const bloom = new THREE.MeshStandardMaterial({ color: 0xb69bab, roughness: 1 });
  const points = [], flowers = [], rings = 4, segments = 36;
  for (const bed of BEDS) {
    const positions = [], indices = [];
    for (let ring = 0; ring <= rings; ring += 1) for (let i = 0; i <= segments; i += 1) {
      const angle = i * Math.PI * 2 / segments, radius = ring / rings;
      const x = bed.x + Math.cos(angle) * bed.rx * radius, z = bed.z + Math.sin(angle) * bed.rz * radius;
      const y = groundAt(x, z);
      if (y === null) throw new Error(`海屿种植区缺少地面：${x}, ${z}`);
      positions.push(x, y + 0.04, z);
      if (ring && i) {
        const a = (ring - 1) * (segments + 1) + i - 1, b = ring * (segments + 1) + i - 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const surface = new THREE.Mesh(geometry, soil); surface.receiveShadow = true; group.add(surface);

    const count = Math.round(bed.rx * bed.rz * 6);
    for (let i = 0; i < count; i += 1) {
      const angle = i * 2.3999632297, radius = Math.sqrt((i + 0.5) / count) * 0.92;
      const x = bed.x + Math.cos(angle) * bed.rx * radius, z = bed.z + Math.sin(angle) * bed.rz * radius;
      const y = groundAt(x, z);
      if (y === null) throw new Error(`海屿植物缺少地面：${x}, ${z}`);
      const point = { x, y: y + 0.04, z, angle: angle * 0.43, size: 0.72 + 0.12 * (i % 4), tint: i % 3 };
      points.push(point);
      if (i % 5 === 0) flowers.push(point);
    }
  }
  const plants = new THREE.InstancedMesh(leavesGeometry(), foliage, points.length);
  plants.name = 'Bay quarter ornamental grasses';
  const stalks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.022, 1, 5), stems, flowers.length);
  const blossoms = new THREE.InstancedMesh(new THREE.ConeGeometry(0.105, 0.26, 7), bloom, flowers.length);
  blossoms.name = 'Bay quarter flower spikes';
  const transform = new THREE.Object3D(), color = new THREE.Color();
  points.forEach((point, index) => {
    transform.position.set(point.x, point.y, point.z); transform.rotation.set(0, point.angle, 0);
    transform.scale.setScalar(point.size); transform.updateMatrix(); plants.setMatrixAt(index, transform.matrix);
    color.set([0xe3efda, 0xc8e2be, 0xf0f0d5][point.tint]); plants.setColorAt(index, color);
  });
  flowers.forEach((point, index) => {
    const height = point.size * 0.82;
    transform.rotation.set(0, point.angle, 0); transform.scale.set(point.size, height, point.size);
    transform.position.set(point.x, point.y + height / 2, point.z); transform.updateMatrix(); stalks.setMatrixAt(index, transform.matrix);
    transform.scale.setScalar(point.size); transform.position.y = point.y + height; transform.updateMatrix(); blossoms.setMatrixAt(index, transform.matrix);
  });
  plants.instanceMatrix.needsUpdate = stalks.instanceMatrix.needsUpdate = blossoms.instanceMatrix.needsUpdate = true;
  plants.instanceColor.needsUpdate = true;
  group.add(plants, stalks, blossoms);
  return group;
}
