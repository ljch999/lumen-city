import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareTreeCameraMaterial } from './tree-camera-occlusion.js';

const DEFINITIONS = {
  broadleaf: { file: 'broadleaf.glb', height: 5.8 },
  palm: { file: 'palm.glb', height: 6.8 },
};
const BOX = new THREE.BoxGeometry(1, 1, 1);
const soil = new THREE.MeshStandardMaterial({ color: 0x443c32, roughness: 1 });
const concrete = new THREE.MeshStandardMaterial({ color: 0x89938d, roughness: 0.86 });
const grate = new THREE.MeshStandardMaterial({ color: 0x3f514d, roughness: 0.6, metalness: 0.45 });
let prototypes;
let loading;

function piece(group, material, x, z, width, depth, y = 0.06, height = 0.12) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.receiveShadow = true;
  group.add(mesh);
}

function treeGrate(group) {
  piece(group, soil, 0, 0, 1.7, 1.7, 0.035, 0.07);
  for (const side of [-1, 1]) {
    piece(group, concrete, side * 0.91, 0, 0.12, 1.94);
    piece(group, concrete, 0, side * 0.91, 1.70, 0.12);
  }
  for (const offset of [-0.66, -0.44, 0.44, 0.66]) {
    for (const side of [-1, 1]) {
      piece(group, grate, side * 0.59, offset, 0.47, 0.035, 0.09, 0.025);
      piece(group, grate, offset, side * 0.59, 0.035, 0.47, 0.09, 0.025);
    }
  }
}

async function loadTree(loader, kind, definition) {
  const url = new URL(`city-assets/${definition.file}`, document.baseURI).href;
  let gltf;
  try {
    gltf = await loader.loadAsync(url);
  } catch (error) {
    throw new Error(`加载城市${kind === 'palm' ? '棕榈' : '阔叶树'}模型失败：${url}`, { cause: error });
  }
  if (!gltf.scene) throw new Error(`城市树模型缺少场景：${url}`);
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const height = bounds.max.y - bounds.min.y;
  if (!Number.isFinite(height) || height <= 0) throw new Error(`城市树模型尺寸无效：${url}`);
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.userData.spatialBatch = true;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      material.side = THREE.DoubleSide;
      prepareTreeCameraMaterial(material);
    }
  });
  return { scene: gltf.scene, scale: definition.height / height, baseY: bounds.min.y };
}

export function loadTreeModels() {
  if (!loading) {
    const loader = new GLTFLoader();
    loading = Promise.all(Object.entries(DEFINITIONS).map(async ([kind, definition]) => [kind, await loadTree(loader, kind, definition)]))
      .then((entries) => { prototypes = Object.fromEntries(entries); })
      .catch((error) => { loading = undefined; throw error; });
  }
  return loading;
}

export function createRealisticTree(kind) {
  if (!Object.hasOwn(DEFINITIONS, kind)) throw new Error(`未知城市树种：${kind}`);
  if (!prototypes) throw new Error('城市树模型尚未加载，请先等待 loadTreeModels()');
  const { scene, scale, baseY } = prototypes[kind];
  const group = new THREE.Group();
  group.name = `city ${kind} tree`;
  group.userData.cameraHeight = DEFINITIONS[kind].height;
  const tree = scene.clone(true);
  tree.scale.multiplyScalar(scale);
  tree.position.y -= baseY * scale;
  group.add(tree);
  treeGrate(group);
  return group;
}
