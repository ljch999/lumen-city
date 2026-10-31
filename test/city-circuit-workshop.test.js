import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CIRCUIT_WORKSHOP, CIRCUIT_NAVIGATION_ROUTES, createCircuitWorkshop, createCircuitActivity, nearCircuitConsole } from '../src/city/circuit-workshop.js';
import { GRAIN_CANTEEN } from '../src/city/grain-canteen.js';
import { LUME_SALON } from '../src/city/lume-salon.js';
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
  camera.position.set(CIRCUIT_WORKSHOP.x - 3, 6, CIRCUIT_WORKSHOP.z - 18); camera.lookAt(CIRCUIT_WORKSHOP.x, 1, CIRCUIT_WORKSHOP.z);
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
const local = (x, z) => [CIRCUIT_WORKSHOP.x - x, CIRCUIT_WORKSHOP.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the entrance leads to the diagnostic bench and the real control starts and stops the simulation', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·CIRCUIT 电子维修工作室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'circuitWorkshop');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [292.5, 832.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7], [0, 1], [4.75, -2.5]]) walkTo(controls, ...local(...point));
  assert.ok(nearCircuitConsole(controls.position)); camera.position.copy(controls.position);
  city.update(0, 0.1, controls.position, camera.position, camera);
  assert.equal(city.circuit.group.visible, false);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /启动/);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  assert.equal(city.circuit.group.visible, true);
  const scan = scene.getObjectByName('CIRCUIT scan indicator'), before = scan.position.x;
  city.update(0.6, 0.5, controls.position, camera.position, camera);
  assert.notEqual(scan.position.x, before, 'the simulated scan indicator did not move');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /停止/);
  city.update(0.7, 0.1, controls.position, camera.position, camera);
  assert.equal(city.circuit.group.visible, false);
  for (const point of [[0, 1], [0, 7], [0, 9.75]]) walkTo(controls, ...local(...point));
});

test('the workshop and GRAIN connect both ways on the marked crossing', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  const inspect = (path) => {
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 315) <= 5 + PLAYER_RADIUS) assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `unmarked crossing at ${x},${z}`);
      }
    }
  };
  CIRCUIT_NAVIGATION_ROUTES.forEach(inspect);
  const workshop = { x: CIRCUIT_WORKSHOP.entranceX, z: CIRCUIT_WORKSHOP.entranceZ };
  const canteen = { x: GRAIN_CANTEEN.entranceX, z: GRAIN_CANTEEN.entranceZ };
  for (const [start, end] of [[workshop, canteen], [canteen, workshop]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
  assert.ok(city.buildings.some((item) => item.type === 'lumeSalon' && item.x === LUME_SALON.x && item.z === LUME_SALON.z));
});

test('workshop and LUME use the sidewalk and the actual marked crossing in both directions', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index,matrix); const e=matrix.elements;
      marks.push({x:e[12],z:e[14],width:Math.abs(e[0]),depth:Math.abs(e[10])});
    }
  });
  assert.ok(marks.some(({x,z,width,depth})=>Math.abs(z-818.5)<0.01 && Math.abs(x-315)<8 && Math.abs(width-0.8)<0.01 && Math.abs(depth-2.2)<0.01), 'missing GRAIN crossing');
  assert.ok(marks.some(({x,z,width,depth})=>Math.abs(x-309.5)<0.01 && Math.abs(z-855)<5 && Math.abs(width-2.2)<0.01 && Math.abs(depth-0.8)<0.01), 'missing LUME crossing');
  assert.ok(marks.some(({x,z,width,depth})=>Math.abs(x-354.5)<0.01 && Math.abs(z-810)<8 && Math.abs(width-2.2)<0.01 && Math.abs(depth-0.8)<0.01), 'missing HOVER crossing');
  const start={x:CIRCUIT_WORKSHOP.entranceX,z:CIRCUIT_WORKSHOP.entranceZ}, end={x:LUME_SALON.entranceX,z:LUME_SALON.entranceZ};
  for(const [a,b] of [[start,end],[end,start]]) {
    const route=router.route(a,b,'walk'); assert.equal(route.ok,true,route.reason);
    let crossed=false;
    for(let index=1;index<route.path.length;index+=1) {
      const from=route.path[index-1],to=route.path[index],steps=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/0.1);
      for(let i=0;i<=steps && steps;i+=1) {
        const x=THREE.MathUtils.lerp(from.x,to.x,i/steps), z=THREE.MathUtils.lerp(from.z,to.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit), `static obstacle at ${x},${z}`);
        if(Math.abs(z-855)<=5+PLAYER_RADIUS) {
          crossed=true; assert.ok(Math.abs(x-309.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=855 at ${x},${z}`);
        }
        assert.ok(Math.abs(x-315)>5+PLAYER_RADIUS,`route follows x=315 road at ${x},${z}`);
        assert.ok(Math.abs(x-270)>8+PLAYER_RADIUS,`route follows x=270 road at ${x},${z}`);
        assert.ok(Math.abs(z-810)>8+PLAYER_RADIUS,`route follows z=810 road at ${x},${z}`);
      }
    }
    assert.ok(crossed,'LUME route did not cross z=855');
    assert.equal(controls.travelTo(a.x,a.z),true);
    for(const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('the equipment, boards and instruments are supported with connected parts', () => {
  const model = createCircuitWorkshop(); model.group.updateMatrixWorld(true);
  const bounds = (name) => new THREE.Box3().setFromObject(model.group.getObjectByName(`CIRCUIT ${name}`)).expandByScalar(0.00001);
  for (const [a, b] of [
    ['repair bench cabinet','repair bench top'], ['repair bench top','repair board'], ['repair board','repair chip'],
    ['repair bench top','scope housing'], ['scope housing','scope screen'], ['diagnostic cabinet','diagnostic tabletop'],
    ['diagnostic tabletop','diagnostic device base'], ['diagnostic device base','diagnostic test board'],
    ['diagnostic test board','diagnostic chip'], ['diagnostic tabletop','diagnostic support'], ['diagnostic support','diagnostic screen housing'],
    ['diagnostic screen housing','diagnostic screen face'],
  ]) assert.ok(bounds(a).intersectsBox(bounds(b)), `${a} does not support ${b}`);
  for (const [name, y] of [['REPAIR BENCH / 维修工位',3.3], ['TEST BENCH / 模拟检测',3.75]]) {
    const sign = model.group.getObjectByName(`CIRCUIT sign ${name}`);
    const hits = new THREE.Raycaster(new THREE.Vector3(sign.position.x,y,-6.5),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
    const surfaces = hits.filter((hit,index)=>index===0 || Math.abs(hit.distance-hits[index-1].distance)>0.0001);
    assert.equal(surfaces[0].object, sign, `${name} is hidden`);
    assert.ok(surfaces[1].distance - surfaces[0].distance > 0.01, `${name} is coplanar with backing`);
  }
  const activity = createCircuitActivity(); activity.group.position.set(0,0,0); activity.group.rotation.y=0; activity.group.updateMatrixWorld(true);
  assert.ok(bounds('diagnostic screen face').intersectsBox(new THREE.Box3().setFromObject(activity.group.getObjectByName('CIRCUIT diagnostic trace')).expandByScalar(0.02)));
});

test('door, facade, roof and fixtures agree with walk, flight and shelter collision', () => {
  const model = createCircuitWorkshop(), { city, camera, controls } = fixture(); model.group.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x >= -model.width / 2 - 0.001 && size.max.x <= model.width / 2 + 0.001 &&
    size.min.z >= -model.depth / 2 - 0.001 && size.max.z <= model.depth / 2 + 0.001 && size.max.y <= model.height + 0.001);
  const door = new THREE.Raycaster(new THREE.Vector3(0,2,11),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
  assert.ok(!door.some((hit) => hit.point.z > 8.8 && hit.point.z < 9.2), 'doorway is blocked by visible geometry');
  assert.ok(isWalkable(...local(0,9),fixed(city,...local(0,9)),city.limit));
  for (const [origin,direction] of [
    [[5,2,11],[0,0,-1]], [[0,4.12,11],[0,0,-1]], [[10,2,1],[-1,0,0]], [[-10,2,1],[1,0,0]],
    [[0,2,-10],[0,0,1]], [[4.75,1.2,-2.8],[0,0,-1]], [[-4.9,15,-4.3],[0,-1,0]], [[0,15,0],[0,-1,0]],
    [[0,7.55,11],[0,0,-1]], [[10,7.55,2.1],[-1,0,0]],
  ]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit, `missing visible geometry at ${origin}`);
    const [x,z] = local(hit.point.x,hit.point.z), y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box)=>box.kind==='building' && x>=box.minX-0.001 && x<=box.maxX+0.001 && z>=box.minZ-0.001 && z<=box.maxZ+0.001 &&
      y>=(box.minY??-Infinity)-0.001 && y<=(box.maxY??box.flightMaxY??Infinity)+0.001), `visible geometry lacks collision at ${hit.point.toArray()}`);
  }
  city.toggleWeather();
  for (const [x,y,z,sheltered] of [[CIRCUIT_WORKSHOP.x,1.7,CIRCUIT_WORKSHOP.z,true],[CIRCUIT_WORKSHOP.x,1.7,CIRCUIT_WORKSHOP.z-9.65,true],[CIRCUIT_WORKSHOP.x,1.7,CIRCUIT_WORKSHOP.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered, `rain shelter at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(),true);
  function flyIn(localX) {
    const [x,z]=local(localX,11); assert.equal(controls.travelTo(x,z,2.5),true);
    controls.state.yaw=Math.PI; key('keydown','KeyW');
    for(let tick=0;tick<140;tick+=1){controls.state.yaw=Math.PI; controls.update(0.02);}
    key('keyup','KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0)>CIRCUIT_WORKSHOP.z-8,'flight could not enter through the door');
  assert.ok(flyIn(5)<CIRCUIT_WORKSHOP.z-9-PLAYER_RADIUS+0.02,'flight crossed front glazing');
  assert.equal(controls.travelTo(CIRCUIT_WORKSHOP.x,CIRCUIT_WORKSHOP.z,15),true);
  controls.state.flySpeed=120; controls.setVertical(-1); controls.update(0.05); controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>10.39,`flight crossed roof at ${controls.position.y}`);
});

test('nearby pedestrians do not enter the new workshop walls', () => {
  const { city, camera, controls }=fixture(), site=CIRCUIT_WORKSHOP;
  controls.position.set(site.x,1.7,site.z-12.5); camera.position.set(site.x-3,6,site.z-18); camera.lookAt(site.x,1,site.z);
  let observed=0;
  for(let tick=0;tick<2400;tick+=1){
    city.update(tick*0.1,0.1,controls.position,camera.position,camera);
    for(const person of city.pedestrianObstacles){
      const x=(person.minX+person.maxX)/2,z=(person.minZ+person.maxZ)/2;
      if(Math.hypot(x-site.x,z-site.z)>15) continue;
      observed+=1;
      const solids=fixed(city,x,z).filter((box)=>box.kind==='building' && box.minX<site.x+9.6 && box.maxX>site.x-9.6 && box.minZ<site.z+10.5 && box.maxZ>site.z-10.5);
      assert.ok(!solids.some((box)=>overlap(box,person)),`pedestrian intersects workshop at ${x},${z}`);
    }
  }
  assert.ok(observed>0,'no pedestrian was observed nearby');
});
