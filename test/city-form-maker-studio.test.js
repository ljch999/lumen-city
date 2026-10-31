import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FORM_STUDIO, FORM_NAVIGATION_ROUTES, createFormStudio, createFormActivity, nearFormConsole, formSurface } from '../src/city/form-maker-studio.js';
import { CIRCUIT_WORKSHOP } from '../src/city/circuit-workshop.js';
import { createCameraRig } from '../src/city/camera.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(FORM_STUDIO.x - 3, 6, FORM_STUDIO.z - 18); camera.lookAt(FORM_STUDIO.x, 1, FORM_STUDIO.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [FORM_STUDIO.x - x, FORM_STUDIO.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the printer console and the supported gallery are reachable and the simulation can be stopped', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·FORM 增材制造工作室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'formStudio');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [247.5, 832.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7.5], [2.55, 4.5]]) walkTo(controls, ...local(...point));
  assert.ok(nearFormConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const product = scene.getObjectByName('FORM simulated printed object'), gantry = scene.getObjectByName('FORM moving gantry');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /模拟打印已启动/);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  const before = product.scale.y, y = gantry.position.y;
  city.update(0.6, 0.5, controls.position, camera.position, camera);
  assert.ok(product.scale.y > before && gantry.position.y > y, 'printer simulation did not advance');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /模拟打印已停止/);
  const stopped = product.scale.y;
  city.update(1.1, 0.5, controls.position, camera.position, camera);
  assert.equal(product.scale.y, stopped);
  for (const point of [[0, 7.2], [-6.7, 7.25], [-7.4, 6.6], [-7.4, -5.2], [-4.7, -6], [5.5, -6], [6.2, 5.8]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 4.9) < 0.02, `gallery height: ${controls.position.y}`);
  for (const point of [[5.5, -6], [-4.7, -6], [-7.4, -5.2], [-7.4, 6.6], [-6.7, 7.25], [0, 7.2], [0, 10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, `exit height: ${controls.position.y}`);
});

test('every stair tread, the structural supports and the machine have consistent support and clearance', () => {
  const model = createFormStudio(); model.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const object = model.group.getObjectByName(`FORM ${name}`); assert.ok(object, `missing ${name}`);
    return new THREE.Box3().setFromObject(object);
  };
  const building = new THREE.Box3().setFromObject(model.group);
  assert.ok(building.max.y <= model.height + 1e-5 && building.min.x >= -model.width / 2 - 1e-5 && building.max.x <= model.width / 2 + 1e-5);
  for (const [x,z] of [[-4.2,-8.4], [3.7,-3.65], [3.7,3.2], [8.4,7.4]]) {
    const column = bounds(`gallery column ${x} ${z}`);
    assert.ok(Math.abs(column.min.y) < 1e-6 && Math.abs(column.max.y - 3.02) < 1e-6, 'gallery support is detached');
  }
  for (let i = 0; i < 20; i += 1) {
    const z = 7 - (i + 0.5) * 0.55, top = (i + 1) * 0.16, tread = bounds(`stair tread ${i + 1}`);
    assert.ok(Math.abs(tread.max.y - top) < 1e-5 && Math.abs(formSurface(-7.4,z,top) - top) < 1e-5);
    assert.ok(7.6 - top >= 1.83, `insufficient stair headroom on tread ${i + 1}`);
  }
  const handrail = model.group.getObjectByName('FORM stair handrail');
  for (const i of [0,4,8,12,16,19]) {
    const post = model.group.getObjectByName(`FORM stair post ${i+1}`), postBounds = new THREE.Box3().setFromObject(post);
    const beamY = handrail.position.y - Math.tan(handrail.rotation.x) * (post.position.z - handrail.position.z);
    assert.ok(Math.abs(postBounds.max.y-beamY) < 0.001, `handrail detached from stair post ${i+1}`);
  }
  assert.equal(formSurface(0,0,3.2), 0, 'open atrium unexpectedly supports the player');
  const pedestal = bounds('printer pedestal'), bed = bounds('print bed');
  assert.ok(pedestal.max.y < bed.max.y && bed.min.y <= 1.02, 'missing printer bed');
  for (const x of [-1.9,1.9]) for (const z of [-2.9,0.5]) {
    const upright = bounds(`printer upright ${x} ${z}`);
    assert.ok(upright.min.y <= bed.max.y && upright.max.y >= 4.1, 'detached printer upright');
  }
  const activity = createFormActivity(); activity.group.position.set(0,0,0); activity.group.rotation.y=0; activity.update(0,true); activity.group.updateMatrixWorld(true);
  const part = (name) => new THREE.Box3().setFromObject(activity.group.getObjectByName(`FORM ${name}`)).expandByScalar(1e-5);
  const printed = part('simulated printed object'), beam = part('gantry beam'), housing = part('print head housing'), nozzle = part('print nozzle');
  assert.ok(Math.abs(printed.min.y-bed.max.y) < 2e-5, 'print model is detached from the bed');
  assert.ok(beam.intersectsBox(housing) && housing.intersectsBox(nozzle), 'print head is detached from the moving beam');
  assert.ok(nozzle.min.y-printed.max.y > 0 && nozzle.min.y-printed.max.y < 0.05, 'nozzle is too far from the print model');
  for (const x of [-1.9,1.9]) {
    const guide = bounds(`printer vertical guide ${x}`).expandByScalar(1e-5), rail = bounds(`printer top rail ${x}`).expandByScalar(1e-5), bearing = part(`gantry bearing ${x}`);
    assert.ok(guide.intersectsBox(pedestal) && guide.intersectsBox(rail), `vertical guide ${x} is detached`);
    assert.ok(guide.intersectsBox(bearing) && bearing.intersectsBox(beam), `gantry bearing ${x} is detached`);
  }
});

test('the CIRCUIT route crosses the actual 16-metre-road zebra safely in both directions', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.ok(marks.some(({x,z,width,depth}) => Math.abs(z-818.5) < 0.01 && Math.abs(x-270) < 8 && Math.abs(width-0.8) < 0.01 && Math.abs(depth-2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index-1], b = path[index], steps = Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps), z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x-270) <= 8 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z-818.5)+PLAYER_RADIUS <= 1.1+1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=270');
  };
  FORM_NAVIGATION_ROUTES.forEach(inspect);
  const form={x:FORM_STUDIO.entranceX,z:FORM_STUDIO.entranceZ}, circuit={x:CIRCUIT_WORKSHOP.entranceX,z:CIRCUIT_WORKSHOP.entranceZ};
  for (const [start,end] of [[form,circuit],[circuit,form]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('flight, third-person camera and rain respect the glass facade and roof', () => {
  const { scene, city, camera, controls } = fixture(), site = FORM_STUDIO;
  assert.equal(controls.travelTo(site.entranceX,site.entranceZ),true);
  assert.equal(controls.toggleFlight(),true);
  function flyIn(localX) {
    const [x,z]=local(localX,11); assert.equal(controls.travelTo(x,z,2.5),true);
    controls.state.yaw=Math.PI; key('keydown','KeyW');
    for(let tick=0;tick<140;tick+=1){controls.state.yaw=Math.PI; controls.update(0.02);}
    key('keyup','KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0)>site.z-8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5)<site.z-9-PLAYER_RADIUS+0.02, 'flight crossed the glazing');
  assert.equal(controls.travelTo(site.x,site.z,15),true);
  controls.state.flySpeed=120; controls.setVertical(-1); controls.update(0.05); controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>7.99, `flight crossed roof at ${controls.position.y}`);
  const obstaclesAt=(x,z,minY,maxY)=>city.nearbyObstacles(x,z).concat(city.nearbyLayerObstacles(x,z,minY,maxY)).filter((box)=>!['water','pedestrian','lift-moving','lift-empty-shaft'].includes(box.kind));
  const rig=createCameraRig(scene,camera,obstaclesAt,city.limit,city.groundHeight,undefined,city.cameraSlabs,city.walkSurface);
  const [px,pz]=local(6.2,5), [,railZ]=local(6.2,8);
  const state={view:'third',mode:'fly',yaw:Math.PI,pitch:0,bodyYaw:Math.PI,followDistance:5};
  rig.update(new THREE.Vector3(px,4.9,pz),state,false,0);
  assert.ok(camera.position.z>=railZ+0.2, `camera crossed gallery rail: ${camera.position.toArray()}`);
  city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x,1.7,site.z-9.65,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered, `rain shelter at ${x},${y},${z}`);
  }
});
