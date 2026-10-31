import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLiveTransitDisplays } from '../src/city/live-transit-displays.js';

test('station boards follow the correct bus and distinguish arrival, departure and the next loop', () => {
  globalThis.document = {
    createElement() {
      const canvas = { text: [] };
      const context = {
        fillRect() { canvas.text = []; },
        fillText(text) { canvas.text.push(text); },
      };
      canvas.getContext = () => context;
      return canvas;
    },
  };
  const southStop = { name: 'CENTRAL', x: 125, z: 0, rotation: Math.PI / 2 };
  const northStop = { name: 'CENTRAL', x: 145, z: 0, rotation: -Math.PI / 2 };
  const terminal = { name: 'SOUTH', x: 125, z: 200, rotation: Math.PI / 2 };
  const unserved = { name: 'OTHER', x: 200, z: 0, rotation: 0 };
  const south = { stops: [southStop, terminal], phase: 'running', target: southStop, served: null, car: { direction: 1, along: -100, wrapPending: false } };
  const north = { stops: [northStop], phase: 'running', target: northStop, served: null, car: { direction: -1, along: 160, wrapPending: false } };
  const scene = new THREE.Scene();
  const update = createLiveTransitDisplays(scene, [southStop, northStop, terminal, unserved], [south, north]);
  const group = scene.getObjectByName('city live transit displays');
  assert.equal(group.children.length, 3, 'an unserved stop should not show a C1 display');
  const canvasAt = (stop) => group.children.find((root) => root.position.x === stop.x && root.position.z === stop.z)
    .getObjectByName('C1 live transit display').material.map.image;
  const read = (stop) => canvasAt(stop).text.join(' / ');
  assert.match(read(southStop), /南行.*车辆距本站.*100 米/);
  assert.match(read(northStop), /北行.*车辆距本站.*160 米/);

  south.car.along = -72;
  update(0.5, { x: 1000, y: 2, z: 1000 });
  assert.match(read(southStop), /100 米/, 'a distant board should not needlessly redraw');
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /80 米/, 'a nearby board should reflect the actual vehicle position');

  south.car.along = 0;
  south.phase = 'dwell';
  south.doors = 0;
  south.wait = 8;
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /车辆已到站.*等待车门开启/);
  south.doors = 1;
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /车辆已到站.*站台侧上车/);
  south.phase = 'leaving';
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /车辆正在驶离.*下一班/);
  south.phase = 'running';
  south.served = southStop;
  south.target = terminal;
  south.car.along = 4;
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /车辆已驶过.*下一循环/);
  south.car.along = -1000;
  south.served = null;
  update(0.5, { x: southStop.x, y: 1.6, z: southStop.z });
  assert.match(read(southStop), /车辆距本站.*1000 米/);
  south.car.along = terminal.z;
  south.target = terminal;
  south.phase = 'dwell';
  update(0.5, { x: terminal.x, y: 1.6, z: terminal.z });
  assert.match(read(terminal), /车辆已到站.*本方向终点/);
});
