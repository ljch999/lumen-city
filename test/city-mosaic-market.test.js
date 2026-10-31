import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MOSAIC_MARKET, MOSAIC_NAVIGATION_ROUTES, MOSAIC_ROOFS, MOSAIC_ROOF_DETAILS, createMosaicMarket, nearMosaicCheckout, nearMosaicGrow } from '../src/city/mosaic-market.js';
import { COURT_RESIDENCE } from '../src/city/court-residence.js';
import { roadWidth, CROSSWALK_DEPTH, CROSSWALK_OFFSET } from '../src/city/districts.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
import { cityPlaces } from '../src/city/city-places.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x},${z} was blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [MOSAIC_MARKET.x - x, MOSAIC_MARKET.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the former shop site remains a walkable store with a working simulated scanner', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·MOSAIC 生鲜铺入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'mosaicMarket');
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5,652.5,Math.PI,1,1,1]);
  for (const point of [[0,6], [-5,6], [-5,4.35]]) walkTo(controls, ...local(...point));
  assert.ok(nearMosaicCheckout(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const sample = city.mosaic.group.getObjectByName('MOSAIC moving sample');
  assert.ok(city.mosaic.group.visible && sample); const start = sample.position.x;
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /扫码演示开始.*模拟/);
  for (let tick = 0; tick < 30; tick += 1) city.update(tick * 0.1, 0.1, controls.position, camera.position, camera);
  assert.ok(sample.position.x > start + 2, 'the product did not pass across the scanner');
  assert.equal(controls.toggleDrive(), true); assert.ok(Math.abs(sample.position.x - start) < 0.001, 'the next demonstration did not reset');
  for (const point of [[-5,6], [0,6], [0,10.25]]) walkTo(controls, ...local(...point));
});

test('the entire scanner demonstration stays on the conveyor and clears its display', () => {
  const { city, camera, controls } = fixture(), model = createMosaicMarket();
  model.group.position.set(MOSAIC_MARKET.x, 0, MOSAIC_MARKET.z); model.group.rotation.y = Math.PI;
  model.group.updateMatrixWorld(true);
  const bounds = (name) => new THREE.Box3().setFromObject(model.group.getObjectByName(name), true);
  const conveyor = bounds('MOSAIC checkout conveyor'), support = bounds('MOSAIC checkout support'), display = bounds('MOSAIC checkout display');
  assert.equal(controls.travelTo(MOSAIC_MARKET.entranceX, MOSAIC_MARKET.entranceZ), true);
  for (const point of [[0,6], [-5,6], [-5,4.35]]) walkTo(controls, ...local(...point));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const sample = city.mosaic.group.getObjectByName('MOSAIC moving sample');
  assert.equal(controls.toggleDrive(), true);
  let firstX;
  for (let tick = 0; tick <= 150; tick += 1) {
    city.update(tick * 0.02, 0.02, controls.position, camera.position, camera);
    city.mosaic.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(sample, true);
    if (tick === 0) firstX = box.min.x;
    assert.ok(Math.abs(box.min.y - conveyor.max.y) < 0.0001, `sample lost support at frame ${tick}`);
    assert.ok(box.min.x >= conveyor.min.x - 0.0001 && box.max.x <= conveyor.max.x + 0.0001 &&
      box.min.z >= conveyor.min.z - 0.0001 && box.max.z <= conveyor.max.z + 0.0001, `sample left the belt at frame ${tick}`);
    assert.ok(!box.intersectsBox(support) && !box.intersectsBox(display), `sample crossed the display at frame ${tick}`);
    if (tick === 150) assert.ok(Math.abs(box.min.x - firstX) > 2, 'sample did not travel across the conveyor');
  }
});

test('checkout, produce, chilled case and growing rack have solid footprints with reachable aisles', () => {
  const { city, controls } = fixture(); assert.equal(controls.travelTo(MOSAIC_MARKET.entranceX, MOSAIC_MARKET.entranceZ), true);
  for (const point of [[0,6], [3.8,5], [3.8,-6], [0,-6], [-3.8,-6], [-3.8,0], [0,5], [0,10.25]]) walkTo(controls, ...local(...point));
  for (const point of [[0,-2.5], [-5,2.5], [-5.1,-8.05], [5.1,-8.05], [-8.05,-1.5], [8.05,-1.5]]) {
    const [x,z] = local(...point); assert.equal(isWalkable(x, z, fixed(city,x,z), city.limit), false, `fixture missing collision at ${point}`);
  }
});

test('the cultivation console switches the visible rack lights through three simulated modes', () => {
  const { city, camera, controls } = fixture();
  assert.equal(controls.travelTo(MOSAIC_MARKET.entranceX, MOSAIC_MARKET.entranceZ), true);
  for (const point of [[0,6], [5,6], [5,4.35]]) walkTo(controls, ...local(...point));
  assert.ok(nearMosaicGrow(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const lights = city.mosaic.group.getObjectByName('MOSAIC cultivation lights');
  assert.ok(lights && lights.children.length === 4 && city.mosaic.group.visible);
  for (const [name,color] of [['生长',0x91bffc], ['成熟',0xf6b994], ['育苗',0x88d9bd]]) {
    assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,new RegExp(`${name}.*模拟`));
    assert.ok(lights.children.every((light) => light.material.color.getHex() === color), `${name} did not update all rack lights`);
  }
  for (const point of [[5,6], [0,6], [0,10.25]]) walkTo(controls, ...local(...point));
});

test('the former FRESH entrance remains accessible after the storefront is replaced', () => {
  const { city, controls } = fixture();
  const oldX = MOSAIC_MARKET.x - 2.1;
  assert.equal(controls.travelTo(oldX, MOSAIC_MARKET.z - 10.5), true);
  assert.ok(Math.abs(controls.position.x - oldX) < 0.02);
  for (const z of [10.25, 9.2, 8.7, 6]) {
    const [x, worldZ] = local(2.1, z);
    assert.ok(isWalkable(x, worldZ, fixed(city,x,worldZ),city.limit), `former entry blocked at local z ${z}`);
    walkTo(controls,x,worldZ);
  }
  assert.ok(controls.position.z > MOSAIC_MARKET.z - 7, 'the old doorway did not reach the interior');
});

test('COURT and MOSAIC connect both ways through the marked crossing', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city), crossingX = 405 - roadWidth(405) / 2 - CROSSWALK_OFFSET;
  const roadMin = 630 - roadWidth(630) / 2 - PLAYER_RADIUS, roadMax = 630 + roadWidth(630) / 2 + PLAYER_RADIUS;
  function inspect(path) {
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      if (!count) continue;
      for (let step = 0; step <= count; step += 1) {
        const x = THREE.MathUtils.lerp(a.x,b.x,step/count), z = THREE.MathUtils.lerp(a.z,b.z,step/count);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit), `fixed obstacle blocks ${x},${z}`);
        if (z >= roadMin && z <= roadMax) assert.ok(Math.abs(x - crossingX) + PLAYER_RADIUS <= CROSSWALK_DEPTH / 2 + 1e-6,
          `road outside crosswalk at ${x},${z}`);
      }
    }
  }
  for (const path of MOSAIC_NAVIGATION_ROUTES) inspect(path);
  const court = { x: COURT_RESIDENCE.entranceX, z: COURT_RESIDENCE.entranceZ }, market = { x: MOSAIC_MARKET.entranceX, z: MOSAIC_MARKET.entranceZ };
  for (const [start, end] of [[court,market], [market,court]]) {
    const route = router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason);
    assert.ok(route.path.some(({ x,z }) => Math.abs(x-crossingX)<0.15 && Math.abs(z-630)<1), 'route missed the crossing');
    inspect(route.path); assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('roof, equipment and front glazing have matching height-limited collision', () => {
  const model = createMosaicMarket(), { city } = fixture(); model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= model.height + 0.001);
  const cases = [
    [[-5.9,2,10.5],[0,0,-1]], [[0,4.8,10.5],[0,0,-1]], [[-7.4,7.3,11],[0,0,-1]],
    [[-5.8,9,-5.9],[0,-1,0]], [[5.6,9,-5.8],[0,-1,0]], [[0.5,9,1.2],[0,-1,0]],
  ];
  for (const [origin,direction] of cases) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit, `no visual geometry at ${origin}`);
    const [x,z] = local(hit.point.x,hit.point.z), y=hit.point.y;
    const boxes = [...city.nearbyObstacles(x,z), ...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box) => box.kind === 'building' && x >= box.minX-1e-4 && x <= box.maxX+1e-4 && z >= box.minZ-1e-4 && z <= box.maxZ+1e-4 &&
      y >= (box.minY ?? -Infinity)-1e-4 && y <= (box.maxY ?? box.flightMaxY ?? Infinity)+1e-4), `geometry missing collision at ${hit.point.toArray()}`);
  }
  assert.ok(MOSAIC_ROOFS.length === 2 && MOSAIC_ROOF_DETAILS.length >= 3);
});

test('front glazing stops third-person camera without filling the entrance', () => {
  const { scene,city,camera } = fixture(), [px,pz] = local(-5.9,7), [,wallZ] = local(0,9.2);
  const obstaclesAt = (x,z,minY,maxY) => city.nearbyObstacles(x,z).concat(city.nearbyLayerObstacles(x,z,minY,maxY))
    .filter((box) => !['water','pedestrian','lift-moving','lift-empty-shaft'].includes(box.kind));
  const rig = createCameraRig(scene,camera,obstaclesAt,city.limit,city.groundHeight,undefined,city.cameraSlabs,city.walkSurface);
  const state = { view:'third',mode:'fly',yaw:Math.PI,pitch:0,bodyYaw:Math.PI,followDistance:5 };
  const player = new THREE.Vector3(px,2.5,pz); rig.update(player,state,false,0);
  assert.ok(camera.position.z >= wallZ+0.3, `camera crossed glass: ${camera.position.toArray()}`);
  rig.reset(); player.x = MOSAIC_MARKET.x; rig.update(player,state,false,0);
  assert.ok(camera.position.z < wallZ-0.5, 'open entrance pushed the camera away');
});

test('both console screens block flight selection and a camera at their upper edges', () => {
  const { scene, city, camera, controls } = fixture(), model = createMosaicMarket();
  model.group.position.set(MOSAIC_MARKET.x, 0, MOSAIC_MARKET.z); model.group.rotation.y = Math.PI;
  model.group.updateMatrixWorld(true);
  const obstaclesAt = (x,z,minY,maxY) => city.nearbyObstacles(x,z).concat(city.nearbyLayerObstacles(x,z,minY,maxY))
    .filter((box) => !['water','pedestrian','lift-moving','lift-empty-shaft'].includes(box.kind));
  const rig = createCameraRig(scene,camera,obstaclesAt,city.limit,city.groundHeight,undefined,city.cameraSlabs,city.walkSurface);
  const state = { view:'third',mode:'fly',yaw:0,pitch:0,bodyYaw:0,followDistance:5 };
  assert.equal(controls.toggleFlight(), true);
  for (const [name, screenX, clearX] of [['checkout',-4.6,-6.1], ['grow',5,6.1]]) {
    const visual = new THREE.Box3().setFromObject(model.group.getObjectByName(`MOSAIC ${name} display`), true);
    for (const x of [visual.min.x+0.001, visual.max.x-0.001]) for (const z of [visual.min.z+0.001, visual.max.z-0.001]) {
      assert.ok(city.nearbyLayerObstacles(x,z,visual.max.y-0.01,visual.max.y).some((box) => box.kind === 'building' &&
        x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && box.maxY >= visual.max.y-0.0001), `${name} upper edge missing collision`);
    }
    const [x,z] = local(screenX,2.3);
    assert.equal(controls.travelTo(x,z,3.65),true);
    assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.1, `${name} accepted a flight point inside its screen`);
    const [openX,openZ] = local(clearX,2.3);
    assert.equal(controls.travelTo(openX,openZ,3.65),true);
    assert.ok(Math.hypot(controls.position.x-openX,controls.position.z-openZ)<0.02, `${name} blocked a clear flight point`);
    const [px,pz] = local(screenX,4);
    const player = new THREE.Vector3(px,2.44,pz); rig.reset(); rig.update(player,state,false,0);
    assert.ok(camera.position.z < visual.min.z-0.1, `${name} camera crossed the upper edge: ${camera.position.toArray()}`);
    player.x = openX; rig.reset(); rig.update(player,state,false,0);
    assert.ok(camera.position.z > visual.max.z+0.1, `${name} camera was blocked beside the display: ${camera.position.toArray()}`);
  }
});

test('rain, roof and rooftop details respect flight placement and landing', () => {
  const { city,camera,controls } = fixture(), site=MOSAIC_MARKET; city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x,1.7,site.z-9.7,true],[site.x,1.7,site.z-11.5,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`shelter at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(),true);
  for (const [x,z,y] of [[0,0,5.7],[-7.4,9.365,7.3],[5.6,-5.8,6.3],[0.5,1.2,6]]) {
    const [wx,wz] = local(x,z); assert.equal(controls.travelTo(wx,wz,y),true);
    assert.ok(Math.hypot(controls.position.x-wx,controls.position.z-wz)>0.01, `selection entered roof at ${x},${y},${z}`);
  }
  controls.position.set(site.x,20,site.z); assert.equal(controls.toggleFlight(),true);
  assert.ok(!(Math.abs(controls.position.x-site.x)<9 && Math.abs(controls.position.z-site.z)<9 && controls.position.y<5.55), 'landed through roof');
});
