import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadPlayerAvatarModel } from '../src/city/realistic-player-avatar.js';

export async function preloadTestAvatar() {
  const originalDocument = globalThis.document;
  const originalLoad = GLTFLoader.prototype.loadAsync;
  globalThis.document = { baseURI: new URL('../', import.meta.url).href };
  GLTFLoader.prototype.loadAsync = async (url) => {
    const filename = new URL(url).pathname.split('/').pop();
    const bytes = fs.readFileSync(new URL(`../public/city-assets/characters/${filename}`, import.meta.url));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  try {
    await loadPlayerAvatarModel();
  } finally {
    GLTFLoader.prototype.loadAsync = originalLoad;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
}

export function shoeSamples(avatar) {
  const shoe = avatar.getObjectByName('shoes05');
  const positions = shoe.geometry.attributes.position;
  const { skinIndex, skinWeight } = shoe.geometry.attributes;
  const boneSides = shoe.skeleton.bones.map((bone) => bone.name.endsWith('_l') ? 0 : bone.name.endsWith('_r') ? 1 : -1);
  const vertices = [[], []];
  let minY = Infinity;
  for (let i = 0; i < positions.count; i += 1) {
    minY = Math.min(minY, positions.getY(i));
    const weight = [0, 0];
    for (let component = 0; component < 4; component += 1) {
      const side = boneSides[skinIndex.getComponent(i, component)];
      if (side >= 0) weight[side] += skinWeight.getComponent(i, component);
    }
    if (weight[0] === weight[1]) throw new Error('鞋子顶点无法区分左右脚');
    vertices[weight[0] > weight[1] ? 0 : 1].push(i);
  }
  const pedalSamples = vertices.map((foot) => foot.filter((i) => positions.getY(i) < minY + 0.018));
  const point = new THREE.Vector3();
  const update = () => {
    avatar.updateWorldMatrix(true, true);
  };
  const worldVertex = (index) => shoe.localToWorld(shoe.getVertexPosition(index, point));
  return {
    bottoms() {
      update();
      return vertices.map((foot) => {
        const lowest = new THREE.Vector3(0, Infinity, 0);
        for (const index of foot) if (worldVertex(index).y < lowest.y) lowest.copy(point);
        return lowest;
      });
    },
    nearestSoleSampleDistanceTo(target, side) {
      update();
      let distance = Infinity;
      for (const index of pedalSamples[side]) distance = Math.min(distance, worldVertex(index).distanceTo(target));
      return distance;
    },
  };
}
