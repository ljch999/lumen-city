import * as THREE from 'three';
import { streetAt, streetName } from './street-names.js';

const SIGN_WIDTH = 1.9, SIGN_HEIGHT = 0.42, SIGN_DEPTH = 0.08;
const TILE_WIDTH = 256, TILE_HEIGHT = 64, COLUMNS = 4;
const CHUNK_SIZE = 540;

function labelTexture(labels) {
  const rows = Math.ceil(labels.length / COLUMNS);
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * TILE_WIDTH; canvas.height = rows * TILE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('街道路牌无法创建：Canvas 2D 不可用');
  labels.forEach((label, index) => {
    const x = index % COLUMNS * TILE_WIDTH, y = Math.floor(index / COLUMNS) * TILE_HEIGHT;
    context.fillStyle = '#245a55'; context.fillRect(x, y, TILE_WIDTH, TILE_HEIGHT);
    context.fillStyle = '#bed9c7'; context.fillRect(x + 3, y + 3, TILE_WIDTH - 6, TILE_HEIGHT - 6);
    context.fillStyle = '#245a55'; context.fillRect(x + 6, y + 6, TILE_WIDTH - 12, TILE_HEIGHT - 12);
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#f5f4e8'; context.font = 'bold 31px sans-serif'; context.fillText(label, x + TILE_WIDTH / 2, y + 35);
    context.fillStyle = '#b6d2c5'; context.font = '9px sans-serif'; context.fillText('LUMEN CITY', x + TILE_WIDTH / 2, y + 11);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function rectangle(board) {
  const halfX = board.axis === 'x' ? SIGN_DEPTH / 2 : SIGN_WIDTH / 2;
  const halfZ = board.axis === 'x' ? SIGN_WIDTH / 2 : SIGN_DEPTH / 2;
  return { minX: board.x - halfX, maxX: board.x + halfX, minZ: board.z - halfZ, maxZ: board.z + halfZ };
}

function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function createStreetNameSigns(intersections, nearby) {
  const boards = [], poles = [];
  for (const intersection of intersections) {
    const available = streetAt(intersection.x, intersection.z).split(' · ');
    for (const pole of intersection.poles) {
      let mounted = false;
      for (const axis of ['z', 'x']) {
        const name = streetName(axis, intersection[axis]);
        if (!available.includes(name)) continue;
        const board = { x: pole.x, z: pole.z, y: axis === 'z' ? 4.02 : 4.54, axis, name };
        const bounds = rectangle(board);
        if (nearby(pole.x, pole.z, SIGN_WIDTH).some((other) => overlaps(bounds, other))) continue;
        boards.push(board); mounted = true;
      }
      if (mounted) poles.push(pole);
    }
  }
  const group = new THREE.Group(); group.name = 'street name signs';
  if (!boards.length) return { group, layerObstacles: [] };
  const labels = [...new Set(boards.map((board) => board.name))], rows = Math.ceil(labels.length / COLUMNS);
  const labelIndex = new Map(labels.map((label, index) => [label, index]));
  const texture = labelTexture(labels);
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a6461, roughness: 0.65, metalness: 0.4 });
  const faceMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.8 });
  const postGeometry = new THREE.CylinderGeometry(0.075, 0.075, 1.05, 8), backingGeometry = new THREE.BoxGeometry(SIGN_WIDTH, SIGN_HEIGHT, SIGN_DEPTH);
  const chunks = new Map();
  function chunkAt(point) {
    const key = `${Math.floor(point.x / CHUNK_SIZE)},${Math.floor(point.z / CHUNK_SIZE)}`;
    if (!chunks.has(key)) chunks.set(key, { poles: [], boards: [] });
    return chunks.get(key);
  }
  for (const pole of poles) chunkAt(pole).poles.push(pole);
  for (const board of boards) chunkAt(board).boards.push(board);
  const object = new THREE.Object3D(), point = new THREE.Vector3(), normal = new THREE.Vector3();
  for (const chunk of chunks.values()) {
    const posts = new THREE.InstancedMesh(postGeometry, metal, chunk.poles.length);
    const backing = new THREE.InstancedMesh(backingGeometry, metal, chunk.boards.length);
    posts.name = 'street sign post extensions'; backing.name = 'street sign backings';
    chunk.poles.forEach((pole, index) => {
      object.position.set(pole.x, 4.3, pole.z); object.rotation.set(0, 0, 0); object.updateMatrix(); posts.setMatrixAt(index, object.matrix);
    });
    const positions = [], normals = [], uvs = [], indices = [];
    chunk.boards.forEach((board, index) => {
      const angle = board.axis === 'x' ? Math.PI / 2 : 0;
      object.position.set(board.x, board.y, board.z); object.rotation.set(0, angle, 0); object.updateMatrix();
      backing.setMatrixAt(index, object.matrix);
      const tile = labelIndex.get(board.name), col = tile % COLUMNS, row = Math.floor(tile / COLUMNS);
      const u0 = (col + 4 / TILE_WIDTH) / COLUMNS, u1 = (col + 1 - 4 / TILE_WIDTH) / COLUMNS;
      const v0 = 1 - (row + 1 - 4 / TILE_HEIGHT) / rows, v1 = 1 - (row + 4 / TILE_HEIGHT) / rows;
      for (const side of [0, Math.PI]) {
        object.rotation.set(0, angle + side, 0); object.updateMatrix();
        normal.set(0, 0, 1).transformDirection(object.matrix);
        const base = positions.length / 3;
        for (const [i, [x, y]] of [[-1, 1], [1, 1], [-1, -1], [1, -1]].entries()) {
          point.set(x * SIGN_WIDTH / 2, y * SIGN_HEIGHT / 2, SIGN_DEPTH / 2 + 0.001).applyMatrix4(object.matrix);
          positions.push(point.x, point.y, point.z); normals.push(normal.x, normal.y, normal.z);
          uvs.push(i % 2 ? u1 : u0, i < 2 ? v1 : v0);
        }
        indices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
      }
    });
    const faces = new THREE.BufferGeometry();
    faces.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    faces.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    faces.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    faces.setIndex(indices);
    const signFaces = new THREE.Mesh(faces, faceMaterial); signFaces.name = 'street name faces';
    for (const mesh of [posts, backing]) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.receiveShadow = true; }
    group.add(posts, backing, signFaces);
  }
  const layerObstacles = boards.map((board) => ({ ...rectangle(board), minY: board.y - SIGN_HEIGHT / 2, maxY: board.y + SIGN_HEIGHT / 2,
    cameraMinY: board.y - SIGN_HEIGHT / 2, cameraMaxY: board.y + SIGN_HEIGHT / 2, flightMaxY: board.y + SIGN_HEIGHT / 2, kind: 'street-name-sign' }));
  return { group, layerObstacles };
}
