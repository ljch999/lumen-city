import * as THREE from 'three';
import { createTransitStop } from './street.js';
import { AIRPORT, BAY_COAST, BAY_ISLAND, COAST_X, MARKET, PARK, STADIUM, STATION, WORLD_LIMIT, insideReserved, isArterial, isRailCorridor, isRiver, riverCenter, roadWidth } from './districts.js';
import { createSpatialIndex } from './spatial.js';

const SITES = [
  [135, -22.5, 'CENTRAL EAST'],
  [135, -472.5, 'NORTH EAST', true],
  [135, 382.5, 'RIVER SOUTH', true],
  [-135, 22.5, 'CITY GALLERY'],
  [-270, 67.5, 'CENTRAL PARK'],
  [-405, -517.5, 'CENTRAL STATION'],
  [-135, 292.5, 'STADIUM EAST'],
  [360, 337.5, 'BAYSIDE SOUTH'],
  [-540, -112.5, 'WEST END'],
  [270, -202.5, 'EAST DISTRICT'],
];
const SEARCH_OFFSETS = [0, -45, 45, -90, 90, -135, 135];
const SEARCH_ROADS = [0, -45, 45, -90, 90];
const WIDTH = 4.85;
const DEPTH = 1.95;
const STOP_NAMES = {
  'CENTRAL EAST': '中央东区站', 'NORTH EAST': '北城东站', 'RIVER SOUTH': '河南区站',
  'CITY GALLERY': '街心艺术馆', 'CENTRAL PARK': '中央绿洲站', 'CENTRAL STATION': '中央车站',
  'STADIUM EAST': '体育中心东', 'BAYSIDE SOUTH': '海湾南岸', 'WEST END': '西城', 'EAST DISTRICT': '东城',
};

function overlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function canvas(width, height, purpose) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error(`公交候车亭无法创建${purpose}：Canvas 2D 不可用`);
  return { element, context };
}

function panelTexture(stop) {
  const { element, context: ctx } = canvas(1024, 100, '站牌');
  ctx.fillStyle = '#17333a';
  ctx.fillRect(0, 0, 1024, 100);
  ctx.fillStyle = '#70d8c5';
  ctx.fillRect(22, 13, 102, 74);
  ctx.fillStyle = '#15383c';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(stop.road === 135 ? 'C1' : 'BUS', stop.road === 135 ? 44 : 31, 64);
  ctx.fillStyle = '#e8f2e9';
  ctx.font = 'bold 29px sans-serif';
  ctx.fillText(STOP_NAMES[stop.name], 156, 46);
  ctx.font = 'bold 21px sans-serif';
  ctx.fillStyle = '#a7d6cd';
  ctx.fillText(stop.name, 156, 76);
  ctx.fillStyle = '#e8f2e9';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('LUMEN', 772, 45);
  ctx.fillStyle = '#a7d6cd';
  ctx.font = '19px sans-serif';
  ctx.fillText('CITY TRANSIT', 772, 73);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mapTexture(stop, stops) {
  const { element, context: ctx } = canvas(384, 576, '城市导览图');
  ctx.fillStyle = '#e7ede3';
  ctx.fillRect(0, 0, 384, 576);
  ctx.fillStyle = '#173b40';
  ctx.fillRect(0, 0, 384, 80);
  ctx.fillStyle = '#f2f6eb';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText('城市导览  /  CITY MAP', 20, 34);
  ctx.fillStyle = '#9fd9ce';
  ctx.font = '18px sans-serif';
  ctx.fillText(STOP_NAMES[stop.name], 20, 62);
  const left = 28, top = 102, scale = 0.152;
  const sx = (value) => left + (value + WORLD_LIMIT) * scale;
  const sz = (value) => top + (value + WORLD_LIMIT) * scale;
  ctx.fillStyle = '#d0ded4';
  ctx.fillRect(left, top, WORLD_LIMIT * 2 * scale, WORLD_LIMIT * 2 * scale);
  ctx.fillStyle = '#a7ced1';
  ctx.fillRect(sx(COAST_X), top, (WORLD_LIMIT - COAST_X) * scale, WORLD_LIMIT * 2 * scale);
  ctx.fillStyle = '#c6dccb';
  ctx.beginPath();
  BAY_COAST.forEach(({ x, z }, index) => {
    if (index === 0) ctx.moveTo(sx(x), sz(z)); else ctx.lineTo(sx(x), sz(z));
  });
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b0c4ba';
  ctx.lineWidth = 0.8;
  for (let coordinate = -WORLD_LIMIT; coordinate <= WORLD_LIMIT; coordinate += 135) {
    if (coordinate <= COAST_X) {
      ctx.beginPath(); ctx.moveTo(sx(coordinate), top); ctx.lineTo(sx(coordinate), sz(1080)); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(left, sz(coordinate)); ctx.lineTo(sx(COAST_X), sz(coordinate)); ctx.stroke();
  }
  ctx.strokeStyle = '#708b89';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx(COAST_X - 45), sz(BAY_ISLAND.bridgeZ));
  ctx.lineTo(sx(BAY_ISLAND.minX + BAY_ISLAND.bridgeOverlap), sz(BAY_ISLAND.bridgeZ));
  ctx.stroke();
  for (const [area, color] of [[PARK, '#95bd99'], [AIRPORT, '#a8bab2'], [STADIUM, '#d4c8a7'], [STATION, '#9dbbb3'], [MARKET, '#d9c9a5']]) {
    ctx.fillStyle = color;
    ctx.fillRect(sx(area.minX), sz(area.minZ), (area.maxX - area.minX) * scale, (area.maxZ - area.minZ) * scale);
  }
  ctx.fillStyle = '#365b57';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  for (const [area, label] of [[PARK, '公园'], [AIRPORT, '机场'], [STADIUM, '体育馆'], [STATION, '车站'], [MARKET, '市集']]) {
    ctx.fillText(label, sx((area.minX + area.maxX) / 2), sz((area.minZ + area.maxZ) / 2));
  }
  ctx.fillText('海屿', sx((BAY_ISLAND.minX + BAY_ISLAND.maxX) / 2), sz((BAY_ISLAND.minZ + BAY_ISLAND.maxZ) / 2));
  ctx.textAlign = 'left';
  ctx.strokeStyle = '#92c6ca';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let px = -WORLD_LIMIT; px <= COAST_X; px += 20) {
    const pz = riverCenter(px);
    if (px === -WORLD_LIMIT) ctx.moveTo(sx(px), sz(pz)); else ctx.lineTo(sx(px), sz(pz));
  }
  ctx.stroke();
  const lineStops = stops.filter((item) => item.road === 135 && item.side === 1).sort((a, b) => a.z - b.z);
  ctx.strokeStyle = '#167e7b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  lineStops.forEach((item, index) => {
    if (index === 0) ctx.moveTo(sx(item.road), sz(item.z)); else ctx.lineTo(sx(item.road), sz(item.z));
  });
  ctx.stroke();
  for (const item of lineStops) {
    ctx.fillStyle = '#f7f8ee';
    ctx.beginPath(); ctx.arc(sx(item.road), sz(item.z), 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#167e7b'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = '#d65a40';
  ctx.beginPath();
  ctx.arc(sx(stop.road), sz(stop.z), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f9f4de';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#244e50';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('N ↑', 316, 126);
  ctx.fillStyle = '#d65a40';
  ctx.beginPath(); ctx.arc(35, 465, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#244e50';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('当前位置  YOU ARE HERE', 48, 472);
  ctx.fillStyle = '#167e7b';
  ctx.fillRect(30, 494, 17, 4);
  ctx.fillStyle = '#244e50';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('C1  北城东站  ·  中央东区  ·  河南区', 55, 502);
  ctx.font = '16px sans-serif';
  ctx.fillText('公园  ·  车站  ·  机场  ·  海屿', 30, 536);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function transformedBox(stop, minX, maxX, minZ, maxZ) {
  const sin = Math.sin(stop.rotation), cos = Math.cos(stop.rotation);
  const points = [[minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]].map(([x, z]) => ({
    x: stop.x + cos * x + sin * z,
    z: stop.z - sin * x + cos * z,
  }));
  return {
    minX: Math.min(...points.map((p) => p.x)), maxX: Math.max(...points.map((p) => p.x)),
    minZ: Math.min(...points.map((p) => p.z)), maxZ: Math.max(...points.map((p) => p.z)), kind: 'transit-stop',
  };
}

function shelterPoint(stop, x, z) {
  const sin = Math.sin(stop.rotation), cos = Math.cos(stop.rotation);
  return { x: stop.x + cos * x + sin * z, z: stop.z - sin * x + cos * z };
}

function canPlace(stop, nearby, footprints) {
  const bounds = transformedBox(stop, -WIDTH / 2 - 0.25, WIDTH / 2 + 0.25, -DEPTH / 2 - 0.25, DEPTH / 2 + 0.25);
  for (const x of [bounds.minX, bounds.maxX]) for (const z of [bounds.minZ, bounds.maxZ]) {
    if (insideReserved(x, z) || isRiver(x, z) || isArterial(x, z, 2) || isRailCorridor(x, z, 5)) return false;
  }
  return !nearby(stop.x, stop.z, 6).some((box) => overlap(bounds, box)) && !footprints.some((box) => overlap(bounds, box));
}

function chooseStops(obstacles, records) {
  const nearby = createSpatialIndex(obstacles);
  const footprints = records.flatMap((record) => {
    const boxes = record.obstacle ? [record.obstacle] : [];
    if (record.pad) boxes.push({ minX: record.pad.x - record.pad.width / 2, maxX: record.pad.x + record.pad.width / 2, minZ: record.pad.z - record.pad.depth / 2, maxZ: record.pad.z + record.pad.depth / 2 });
    if (record.entrancePassages) boxes.push(...record.entrancePassages);
    return boxes;
  });
  const stops = [];
  for (const [desiredRoad, desiredZ, name, fixedRoad] of SITES) {
    const label = STOP_NAMES[name];
    if (!label) throw new Error(`城市公交站 ${name} 缺少站名`);
    let pair;
    for (const offset of SEARCH_OFFSETS) {
      const z = desiredZ + offset;
      for (const roadOffset of fixedRoad ? [0] : SEARCH_ROADS) {
        const road = desiredRoad + roadOffset;
        const candidates = [-1, 1].map((side) => ({
          road, name, label, side, x: road + side * (roadWidth(road) / 2 + 2.8), z,
          rotation: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        }));
        if (candidates.every((stop) => canPlace(stop, nearby, footprints)) &&
            stops.every((stop) => candidates.every((other) => Math.hypot(stop.x - other.x, stop.z - other.z) > 20))) {
          pair = candidates;
          break;
        }
      }
      if (pair) break;
    }
    if (!pair) throw new Error(`城市公交候车亭 ${name} 附近没有安全位置`);
    stops.push(...pair);
  }
  return stops;
}

function placement(stop) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(stop.x, 0, stop.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), stop.rotation),
    new THREE.Vector3(1, 1, 1),
  );
}

function addInstances(group, geometry, material, stops, localMatrix) {
  const mesh = new THREE.InstancedMesh(geometry, material, stops.length);
  stops.forEach((stop, i) => mesh.setMatrixAt(i, placement(stop).multiply(localMatrix)));
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return mesh;
}

function centralEastEquipment(stop) {
  const group = new THREE.Group();
  group.name = '中央东区候车亭供电与固定设施';
  group.position.set(stop.x, 0, stop.z); group.rotation.y = stop.rotation;
  const metal = new THREE.MeshStandardMaterial({ color: 0x9db6b5, metalness: 0.7, roughness: 0.34 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20383f, metalness: 0.55, roughness: 0.42 });
  const cell = new THREE.MeshStandardMaterial({ color: 0x214e68, metalness: 0.38, roughness: 0.3 });
  const status = new THREE.MeshBasicMaterial({ color: 0x91e9d2 });
  const box = (name, material, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  };
  const instances = (name, material, size, positions) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(...size), material, positions.length);
    const matrix = new THREE.Matrix4();
    positions.forEach(([x, y, z], index) => mesh.setMatrixAt(index, matrix.makeTranslation(x, y, z)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  };
  // The roof panel fits within the existing canopy and its shelter height.
  box('候车亭太阳能板底座', dark, 0, 2.85, 0, 1.94, 0.01, 0.90);
  instances('候车亭太阳能电池片', cell, [0.45, 0.002, 0.39],
    [-0.72, -0.24, 0.24, 0.72].flatMap((x) => [-0.21, 0.21].map((z) => [x, 2.856, z])));
  for (const x of [-0.98, 0.98]) box('太阳能板边框', metal, x, 2.853, 0, 0.02, 0.014, 0.94);
  for (const z of [-0.46, 0.46]) box('太阳能板边框', metal, 0, 2.853, z, 1.98, 0.014, 0.02);
  box('站牌电源接线盒', dark, -2.2, 2.15, -0.73, 0.10, 0.22, 0.10);
  box('站牌电源状态灯', status, -2.2, 2.15, -0.674, 0.04, 0.04, 0.008);
  box('站牌电源走线', metal, -2.2, 2.49, -0.73, 0.025, 0.46, 0.025);
  for (const x of [-2.2, 2.2]) box('候车亭侧扶手', metal, x, 1.17, 0, 0.055, 0.055, 1.35);
  instances('支柱底座固定螺栓', dark, [0.024, 0.008, 0.024],
    [-2.2, 2.2].flatMap((x) => [-0.73, 0.73].flatMap((z) =>
      [-0.065, 0.065].flatMap((dx) => [-0.065, 0.065].map((dz) => [x + dx, 0.084, z + dz])))));
  for (const x of [-1.91, -0.33]) {
    box('实时屏幕固定夹', metal, x, 1.57, -0.70, 0.10, 0.25, 0.07);
    for (const y of [1.49, 1.65]) box('实时屏幕固定螺栓', dark, x, y, -0.659, 0.027, 0.027, 0.012);
  }
  return group;
}

export function createTransitStops(scene, obstacles, records) {
  const stops = chooseStops(obstacles, records);
  const group = new THREE.Group();
  group.name = 'city transit stops';
  const model = createTransitStop();
  model.position.y = -0.1;
  model.rotation.y = Math.PI;
  model.updateMatrixWorld(true);
  model.traverse((part) => {
    if (!part.isMesh) return;
    const mesh = addInstances(group, part.geometry, part.material, stops, part.matrixWorld);
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
  });
  const centralEast = stops.find((stop) => stop.name === 'CENTRAL EAST' && stop.side === 1);
  if (centralEast) group.add(centralEastEquipment(centralEast));
  for (let i = 0; i < stops.length; i += 2) {
    const pair = stops.slice(i, i + 2);
    const header = new THREE.MeshBasicMaterial({ map: panelTexture(pair[0]) });
    const headerMatrix = new THREE.Matrix4().makeTranslation(0, 2.42, 0.82);
    addInstances(group, new THREE.PlaneGeometry(3.75, 0.36), header, pair, headerMatrix);
    const map = new THREE.MeshBasicMaterial({ map: mapTexture(pair[0], stops) });
    const mapMatrix = new THREE.Matrix4().makeTranslation(1.45, 1.23, -0.69);
    addInstances(group, new THREE.PlaneGeometry(0.85, 1.275), map, pair, mapMatrix);
  }
  for (const stop of stops) {
    for (const box of [
      transformedBox(stop, -2.22, 2.22, -0.80, -0.66),
      transformedBox(stop, -2.26, -2.14, -0.80, 0.80),
      transformedBox(stop, 2.14, 2.26, -0.80, 0.80),
      transformedBox(stop, -1.02, 1.02, -0.55, 0.07),
    ]) obstacles.push(box);
  }
  const lights = Array.from({ length: 2 }, () => {
    const light = new THREE.PointLight(0xffe2b6, 0, 9, 2);
    group.add(light);
    return light;
  });
  scene.add(group);
  return {
    stops,
    routes: stops.filter((stop) => stop.road === 135).flatMap((stop) => [-7, 10].map((start) => ({
      points: [[start, 1.45], [0, 1.45], [0, 0.42]].map(([x, z]) => shelterPoint(stop, x, z)),
      capacity: 1, capacityGroup: `${stop.road}:${stop.z}:${stop.side}`, pauseEnd: 24, seat: true,
    }))),
    update(position, night) {
      const closest = stops.map((stop) => ({ stop, distance: Math.hypot(position.x - stop.x, position.y - 2.5, position.z - stop.z) }))
        .filter(({ distance }) => distance < 30).sort((a, b) => a.distance - b.distance);
      lights.forEach((light, i) => {
        const target = closest[i]?.stop;
        light.visible = Boolean(target) && night > 0.001;
        light.intensity = target ? 20 * night : 0;
        if (target) light.position.set(target.x, 2.6, target.z);
      });
    },
  };
}
