import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Material mapping and UV orientation follow Pelican 429; see city-assets/skyline/SOURCES.md.
const MODELS = {
  skyline: { file: 'T01.glb', lot: Infinity },
  tower: { file: 'T02.glb', lot: 25 },
  blade: { file: 'T05.glb', lot: 25 },
  midrise: { file: 'N4.glb', lot: 25 },
  lowrise: { file: 'LR-A.glb', lot: 25 },
};
const SURFACES = {
  'tower-glass': { size: 30.4, roughness: 0.14, metalness: 0.4, glow: 0.36 },
  'spire-glass': { size: 34, roughness: 0.1, metalness: 0.45, glow: 0.2 },
  plaza: { size: 9, roughness: 0.9, metalness: 0, glow: 0.2 },
  roof: { size: 32, roughness: 0.85, metalness: 0.05, glow: 0.2 },
};
const TEXTURE_FILES = [
  'tower-glass-day', 'tower-glass-night', 'spire-glass-day', 'spire-glass-night',
  'plaza-day', 'plaza-night', 'roof-day', 'roof-night', 'concrete',
];
let prototypes;
let loading;
let lightingMaterials;

function assetUrl(file) {
  return new URL(`city-assets/skyline/${file}`, document.baseURI).href;
}

async function loadAsset(loader, file, description) {
  const url = assetUrl(file);
  try {
    return await loader.loadAsync(url);
  } catch (error) {
    throw new Error(`加载城市地标${description}失败：${url}`, { cause: error });
  }
}

function createMaterials(textures) {
  const materials = {};
  for (const [name, settings] of Object.entries(SURFACES)) {
    for (const phase of ['day', 'night']) {
      const texture = textures[`${name}-${phase}`];
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(1 / settings.size, 1 / settings.size);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
    }
    materials[name] = new THREE.MeshStandardMaterial({
      name: `urban-landmark-${name}`, map: textures[`${name}-day`], emissiveMap: textures[`${name}-night`],
      emissive: 0xffffff, emissiveIntensity: settings.glow, roughness: settings.roughness, metalness: settings.metalness,
    });
  }
  const concrete = textures.concrete;
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  concrete.repeat.set(1 / 15.2, 1 / 15.2);
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.anisotropy = 8;
  concrete.needsUpdate = true;
  materials.concrete = new THREE.MeshStandardMaterial({ color: '#d6dde4', map: concrete, roughness: 0.75 });
  const solid = (color, roughness, metalness, emissive = 0, emissiveIntensity = 1) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
  materials.metal = solid('#c6ccd4', 0.32, 0.75);
  materials.parapet = solid('#eef1f4', 0.6, 0);
  materials.road = solid('#5f666e', 0.85, 0);
  materials.band = solid('#2b4a74', 0.35, 0.4);
  materials.green = solid('#4a7038', 0.95, 0);
  materials.amber = solid('#9d8466', 0.5, 0.1, '#ffa64d', 0.8);
  materials.cyan = solid('#7fa6b8', 0.35, 0.2, '#39d4ff', 0.65);
  materials.beacon = solid('#a8352c', 0.5, 0, '#ff3a24', 1.2);
  return materials;
}

function prepareModel(type, gltf, definition, materials) {
  if (!gltf.scene) throw new Error(`城市地标模型缺少场景：${definition.file}`);
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry.clone();
    const uv = geometry.getAttribute('uv');
    if (!uv) throw new Error(`城市地标 ${definition.file} 缺少贴图坐标`);
    for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
    uv.needsUpdate = true;
    object.geometry = geometry;
    const replace = (original) => {
      if (!Object.hasOwn(materials, original.name)) throw new Error(`城市地标 ${definition.file} 存在未知材质：${original.name}`);
      return materials[original.name];
    };
    object.material = Array.isArray(object.material) ? object.material.map(replace) : replace(object.material);
    object.castShadow = true;
    object.receiveShadow = true;
  });
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const size = bounds.getSize(new THREE.Vector3());
  if (![size.x, size.y, size.z].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error(`城市地标 ${definition.file} 尺寸无效`);
  }
  const scale = Math.min(1, definition.lot / Math.max(size.x, size.z));
  return {
    scene: gltf.scene, scale,
    centerX: (bounds.min.x + bounds.max.x) / 2,
    centerZ: (bounds.min.z + bounds.max.z) / 2,
    baseY: bounds.min.y,
    width: size.x * scale, depth: size.z * scale, height: size.y * scale,
  };
}

export function loadUrbanLandmarks() {
  if (!loading) {
    const gltfLoader = new GLTFLoader();
    const textureLoader = new THREE.TextureLoader();
    loading = Promise.all([
      Promise.all(TEXTURE_FILES.map(async (name) => [name, await loadAsset(textureLoader, `${name}.jpg`, '贴图')])),
      Promise.all(Object.entries(MODELS).map(async ([type, definition]) => [type, await loadAsset(gltfLoader, definition.file, '模型')])),
    ]).then(([textureEntries, modelEntries]) => {
      const materials = createMaterials(Object.fromEntries(textureEntries));
      lightingMaterials = materials;
      prototypes = Object.fromEntries(modelEntries.map(([type, model]) => [type, prepareModel(type, model, MODELS[type], materials)]));
    }).catch((error) => { loading = undefined; throw error; });
  }
  return loading;
}

export function setUrbanLighting(night) {
  if (!lightingMaterials) throw new Error('城市地标材质尚未加载');
  for (const [name, settings] of Object.entries(SURFACES)) lightingMaterials[name].emissiveIntensity = settings.glow * (0.5 + night * 2);
}

// Clip model surfaces into narrow strips and keep disconnected sections separate, so open gaps remain flyable.
function makeFlightLayers(group, height, depth) {
  const levels = [0];
  for (let y = 0.25; y <= 5 && y < height; y += 0.25) levels.push(y);
  for (let y = 6; y < height; y += 1) levels.push(y);
  levels.push(height);
  const stripWidth = 0.25, stripCount = Math.ceil(depth / stripWidth), zMin = -depth / 2;
  const layers = levels.slice(0, -1).map((low, index) => ({
    low, high: levels[index + 1], strips: Array.from({ length: stripCount }, () => []),
  }));
  const clip = (polygon, axis, boundary, above) => {
    const result = [];
    let previous = polygon[polygon.length - 1];
    for (const point of polygon) {
      const oldInside = above ? previous[axis] >= boundary : previous[axis] <= boundary;
      const inside = above ? point[axis] >= boundary : point[axis] <= boundary;
      if (oldInside !== inside) {
        const t = (boundary - previous[axis]) / (point[axis] - previous[axis]);
        result.push({ x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t, z: previous.z + (point.z - previous.z) * t });
      }
      if (inside) result.push(point);
      previous = point;
    }
    return result;
  };
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry, position = geometry.getAttribute('position'), index = geometry.index;
    const vertices = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld));
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const triangle = [0, 1, 2].map((offset) => vertices[index ? index.getX(i + offset) : i + offset]);
      const bottom = Math.min(...triangle.map((point) => point.y)), top = Math.max(...triangle.map((point) => point.y));
      for (const layer of layers) {
        if (top < layer.low || bottom > layer.high) continue;
        let polygon = clip(triangle, 'y', layer.low, true);
        if (!polygon.length) continue;
        polygon = clip(polygon, 'y', layer.high, false);
        if (!polygon.length) continue;
        const first = Math.min(stripCount - 1, Math.max(0, Math.floor((Math.min(...polygon.map((point) => point.z)) - zMin) / stripWidth)));
        const last = Math.min(stripCount - 1, Math.floor((Math.max(...polygon.map((point) => point.z)) - zMin) / stripWidth));
        for (let strip = first; strip <= last; strip += 1) {
          const low = zMin + strip * stripWidth, high = Math.min(zMin + depth, low + stripWidth);
          let section = clip(polygon, 'z', low, true);
          if (!section.length) continue;
          section = clip(section, 'z', high, false);
          if (!section.length) continue;
          const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
          for (const point of section) {
            box.minX = Math.min(box.minX, point.x); box.maxX = Math.max(box.maxX, point.x);
            box.minY = Math.min(box.minY, point.y); box.maxY = Math.max(box.maxY, point.y);
            box.minZ = Math.min(box.minZ, point.z); box.maxZ = Math.max(box.maxZ, point.z);
          }
          layer.strips[strip].push(box);
        }
      }
    }
  });
  const bounds = [];
  const extend = (a, b) => {
    a.minX = Math.min(a.minX, b.minX); a.maxX = Math.max(a.maxX, b.maxX);
    a.minY = Math.min(a.minY, b.minY); a.maxY = Math.max(a.maxY, b.maxY);
    a.minZ = Math.min(a.minZ, b.minZ); a.maxZ = Math.max(a.maxZ, b.maxZ);
  };
  for (const layer of layers) {
    let previous = [];
    for (const strip of layer.strips) {
      strip.sort((a, b) => a.minX - b.minX || a.minY - b.minY);
      const intervals = [];
      for (const box of strip) {
        const last = intervals[intervals.length - 1];
        if (last && box.minX <= last.maxX + 1e-6 && box.minY <= last.maxY + 1e-6 && box.maxY >= last.minY - 1e-6) extend(last, box);
        else intervals.push({ ...box });
      }
      const next = [];
      for (const box of intervals) {
        const match = previous.find((old) => box.minZ <= old.maxZ + 1e-6 &&
          ['minX', 'maxX', 'minY', 'maxY'].every((key) => Math.abs(box[key] - old[key]) <= 0.01));
        if (match) { extend(match, box); next.push(match); }
        else { bounds.push(box); next.push(box); }
      }
      previous = next;
    }
  }
  if (!bounds.length) throw new Error('城市地标模型没有可用于飞行避障的几何');
  return bounds;
}

export function createUrbanLandmark(type) {
  if (!Object.hasOwn(MODELS, type)) throw new Error(`未知城市地标类型：${type}`);
  if (!prototypes) throw new Error('城市地标模型尚未加载，请先等待 loadUrbanLandmarks()');
  const source = prototypes[type];
  const group = new THREE.Group();
  group.name = `urban landmark ${type}`;
  const building = source.scene.clone(true);
  building.scale.multiplyScalar(source.scale);
  building.position.set(-source.centerX * source.scale, -source.baseY * source.scale, -source.centerZ * source.scale);
  group.add(building);
  if (type !== 'skyline' && !source.flightLayers) source.flightLayers = makeFlightLayers(group, source.height, source.depth);
  return { group, width: source.width, depth: source.depth, height: source.height, flightLayers: source.flightLayers };
}
