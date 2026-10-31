import * as THREE from 'three';
import { CROSSWALK_OFFSET, insideReserved, isArterial, isRiver, roadWidth } from './districts.js';
import { createSpatialIndex } from './spatial.js';
import { crosswalkOccupied, crosswalkPath, SIGNAL_INTERSECTIONS } from './traffic.js';
import { NORTH_COAST_LOOP } from './traffic-networks.js';
import { prepareNarrowPropCameraMaterial } from './tree-camera-occlusion.js';
import { createStreetNameSigns } from './street-name-signs.js';

const CLEARANCE = 0.3;
const BATCH_SIZE = 540;
const OFFSETS = [[2.6, 2.6], [2.6, 2.1], [2.1, 2.6], [3.3, 2.6], [2.6, 3.3], [3.3, 3.3],
  [0.8, 3.3], [3.3, 0.8], [1.1, 4], [4, 1.1], [0.8, 5], [5, 0.8]];
const AXES = ['z', 'x'];
const ASPECTS = ['red', 'yellow', 'green'];
const DIM = [0x653634, 0x67563c, 0x28634c];
const BRIGHT = [0xff655c, 0xffc25c, 0x7de7bb];
const PEDESTRIAN_DIM = [0x4c302f, 0x305040];
const PEDESTRIAN_BRIGHT = [0xff665b, 0x9dffd0];
const PEDESTRIAN_WAIT = 0xffc25c;

function coastApproach(intersection, position, axis, pedestrian) {
  if (intersection.x !== NORTH_COAST_LOOP.east || ![NORTH_COAST_LOOP.north, NORTH_COAST_LOOP.south].includes(intersection.z)) return true;
  const innerSide = intersection.z === NORTH_COAST_LOOP.north ? 1 : -1;
  return axis === (pedestrian ? 'z' : 'x') ? position.sx < 0 : position.sz === innerSide;
}

function crossingFor(intersection, axis, position, face) {
  const side = axis === 'z' ? position.sx : position.sz;
  const direction = (axis === 'z' ? position.sz : position.sx) * (face ? 1 : -1);
  const road = axis === 'z' ? intersection.x : intersection.z;
  const cross = axis === 'z' ? intersection.z : intersection.x;
  const sidewalk = road + side * (roadWidth(road) / 2 + 1.35);
  const zebra = road + side * (roadWidth(road) / 2 + CROSSWALK_OFFSET);
  const edge = roadWidth(cross) / 2 + CROSSWALK_OFFSET;
  const end = roadWidth(cross) / 2 + 1.6;
  const point = (lateral, along) => axis === 'z' ? { x: lateral, z: along } : { x: along, z: lateral };
  const points = [point(sidewalk, cross - direction * end), point(zebra, cross - direction * edge),
    point(zebra, cross + direction * edge), point(sidewalk, cross + direction * end)];
  return { x: intersection.x, z: intersection.z, axis: axis === 'z' ? 'x' : 'z', paths: crosswalkPath(points) };
}

function pedestrianSymbol(walking) {
  const shapes = [];
  const head = new THREE.Shape();
  head.absarc(0, 0.115, 0.035, 0, Math.PI * 2, false);
  shapes.push(head);
  const segment = (x1, y1, x2, y2, width) => {
    const dx = x2 - x1, dy = y2 - y1, scale = width / (2 * Math.hypot(dx, dy));
    const nx = -dy * scale, ny = dx * scale;
    const part = new THREE.Shape();
    part.moveTo(x1 + nx, y1 + ny);
    part.lineTo(x2 + nx, y2 + ny);
    part.lineTo(x2 - nx, y2 - ny);
    part.lineTo(x1 - nx, y1 - ny);
    part.closePath();
    shapes.push(part);
  };
  segment(0, 0.065, walking ? -0.012 : 0, -0.022, 0.055);
  if (walking) {
    segment(0, 0.045, -0.07, -0.002, 0.024);
    segment(0, 0.045, 0.062, -0.005, 0.024);
    segment(-0.012, -0.018, -0.085, -0.12, 0.03);
    segment(-0.012, -0.018, 0.07, -0.11, 0.03);
  } else {
    segment(-0.025, 0.045, -0.065, -0.03, 0.025);
    segment(0.025, 0.045, 0.065, -0.03, 0.025);
    segment(-0.015, -0.02, -0.04, -0.13, 0.032);
    segment(0.015, -0.02, 0.04, -0.13, 0.032);
  }
  return new THREE.ShapeGeometry(shapes, 8);
}

function freePosition(x, z, sx, sz, nearby) {
  for (const [dx, dz] of OFFSETS) {
    // Keep the corner approaches open for both crossing directions, including sidewalk detours.
    if (dx <= 2.05 && dz <= 2.65 || dz <= 2.05 && dx <= 2.65) continue;
    const px = x + sx * (roadWidth(x) / 2 + dx);
    const pz = z + sz * (roadWidth(z) / 2 + dz);
    if (insideReserved(px, pz) || isRiver(px, pz) || isArterial(px, pz, CLEARANCE)) continue;
    if (nearby(px, pz, 1).some((box) => px - CLEARANCE < box.maxX && px + CLEARANCE > box.minX && pz - CLEARANCE < box.maxZ && pz + CLEARANCE > box.minZ)) continue;
    return { x: px, z: pz, sx, sz };
  }
  return null;
}

function makeInstances(geometry, material, count, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

export function createTrafficSignals(scene, obstacles, placementExclusions) {
  const nearby = createSpatialIndex([...obstacles, ...placementExclusions]);
  const intersections = [], positions = [];
  for (const { x, z } of SIGNAL_INTERSECTIONS) {
    const poles = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const position = freePosition(x, z, sx, sz, nearby);
      if (position) poles.push(position);
    }
    for (const side of [-1, 1]) {
      if (!poles.some((pole) => pole.sx === side) || !poles.some((pole) => pole.sz === side)) {
        throw new Error(`路口 (${x}, ${z}) 没有足够的安全信号灯位置`);
      }
    }
    intersections.push({ x, z, poles, heads: { x: [], z: [] }, last: { x: '', z: '' }, crossings: new Map() });
    positions.push(...poles);
  }
  const group = new THREE.Group();
  group.name = 'city traffic signals';
  const dark = new THREE.MeshStandardMaterial({ color: 0x243b47, roughness: 0.52, metalness: 0.45 });
  const geometry = {
    base: new THREE.CylinderGeometry(0.18, 0.18, 0.18, 12),
    pole: new THREE.CylinderGeometry(0.075, 0.075, 3.7, 12),
    heads: new THREE.BoxGeometry(0.42, 1.1, 0.3),
    bulbs: new THREE.SphereGeometry(0.095, 10, 7),
    pedestrianStop: pedestrianSymbol(false),
    pedestrianWalk: pedestrianSymbol(true),
  };
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  prepareNarrowPropCameraMaterial(dark);
  prepareNarrowPropCameraMaterial(bulbMaterial);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  for (const position of positions) {
    obstacles.push({ minX: position.x - 0.2, maxX: position.x + 0.2, minZ: position.z - 0.2, maxZ: position.z + 0.2, kind: 'traffic-signal' });
  }
  const chunks = new Map();
  for (const intersection of intersections) {
    const key = `${Math.floor(intersection.x / BATCH_SIZE)},${Math.floor(intersection.z / BATCH_SIZE)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(intersection);
  }
  for (const chunk of chunks.values()) {
    const poles = chunk.flatMap((intersection) => intersection.poles);
    const vehicleCount = chunk.reduce((total, intersection) => total + intersection.poles.reduce((sum, position) =>
      sum + AXES.filter((axis) => coastApproach(intersection, position, axis, false)).length, 0), 0);
    const crossingCount = chunk.reduce((total, intersection) => total + intersection.poles.reduce((sum, position) =>
      sum + AXES.filter((axis) => coastApproach(intersection, position, axis, true)).length, 0), 0) * 2;
    const base = makeInstances(geometry.base, dark, poles.length, 'traffic signal bases');
    const pole = makeInstances(geometry.pole, dark, poles.length, 'traffic signal poles');
    const heads = makeInstances(geometry.heads, dark, vehicleCount + crossingCount, 'traffic signal heads');
    const bulbs = makeInstances(geometry.bulbs, bulbMaterial, vehicleCount * 3, 'traffic signal bulbs');
    const pedestrianStop = makeInstances(geometry.pedestrianStop, bulbMaterial, crossingCount, 'pedestrian stop signals');
    const pedestrianWalk = makeInstances(geometry.pedestrianWalk, bulbMaterial, crossingCount, 'pedestrian walk signals');
    poles.forEach((position, index) => {
      dummy.position.set(position.x, 0.09, position.z); dummy.updateMatrix(); base.setMatrixAt(index, dummy.matrix);
      dummy.position.set(position.x, 1.94, position.z); dummy.updateMatrix(); pole.setMatrixAt(index, dummy.matrix);
    });
    let headIndex = 0, pedestrianIndex = 0;
    for (const intersection of chunk) {
      intersection.bulbs = bulbs;
      intersection.pedestrianStop = pedestrianStop;
      intersection.pedestrianWalk = pedestrianWalk;
      for (const position of intersection.poles) for (const axis of AXES) {
        const angle = axis === 'z' ? (position.sz > 0 ? 0 : Math.PI) : position.sx * Math.PI / 2;
        const x = position.x + (axis === 'x' ? position.sx * 0.25 : 0);
        const z = position.z + (axis === 'z' ? position.sz * 0.25 : 0);
        if (coastApproach(intersection, position, axis, false)) {
          dummy.position.set(x, 3, z); dummy.rotation.set(0, angle, 0); dummy.updateMatrix();
          heads.setMatrixAt(headIndex, dummy.matrix);
          intersection.heads[axis].push(headIndex);
          for (let light = 0; light < 3; light += 1) {
            const index = headIndex * 3 + light;
            dummy.position.set(x + Math.sin(angle) * 0.16, 3.34 - light * 0.33, z + Math.cos(angle) * 0.16);
            dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
            bulbs.setMatrixAt(index, dummy.matrix);
            bulbs.setColorAt(index, color.setHex(DIM[light]));
          }
          headIndex += 1;
        }
        if (!coastApproach(intersection, position, axis, true)) continue;
        for (const [face, offset] of [[0, 1], [1, -1]]) {
          const pedestrianAngle = angle + (face ? Math.PI : 0);
          const pedestrianX = position.x + (axis === 'x' ? offset * position.sx * 0.25 : 0);
          const pedestrianZ = position.z + (axis === 'z' ? offset * position.sz * 0.25 : 0);
          dummy.position.set(pedestrianX, 2.21, pedestrianZ); dummy.rotation.y = pedestrianAngle;
          dummy.scale.set(1, 0.62, 0.6); dummy.updateMatrix();
          heads.setMatrixAt(vehicleCount + pedestrianIndex, dummy.matrix);
          dummy.scale.set(1, 1, 1);
          dummy.position.set(pedestrianX + Math.sin(pedestrianAngle) * 0.095, 2.4, pedestrianZ + Math.cos(pedestrianAngle) * 0.095); dummy.updateMatrix();
          pedestrianStop.setMatrixAt(pedestrianIndex, dummy.matrix);
          dummy.position.y = 2.03; dummy.updateMatrix();
          pedestrianWalk.setMatrixAt(pedestrianIndex, dummy.matrix);
          pedestrianStop.setColorAt(pedestrianIndex, color.setHex(PEDESTRIAN_DIM[0]));
          pedestrianWalk.setColorAt(pedestrianIndex, color.setHex(PEDESTRIAN_DIM[1]));
          const side = axis === 'z' ? position.sx : position.sz;
          const direction = (axis === 'z' ? position.sz : position.sx) * (face ? 1 : -1);
          const key = `${axis},${side},${direction}`;
          if (!intersection.crossings.has(key)) intersection.crossings.set(key, { crossing: crossingFor(intersection, axis, position, face), heads: [], last: '' });
          intersection.crossings.get(key).heads.push(pedestrianIndex);
          pedestrianIndex += 1;
        }
      }
    }
    for (const mesh of [base, pole, heads, bulbs, pedestrianStop, pedestrianWalk]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    bulbs.instanceColor.needsUpdate = true;
    pedestrianStop.instanceColor.needsUpdate = true;
    pedestrianWalk.instanceColor.needsUpdate = true;
  }
  const streetSigns = createStreetNameSigns(intersections, nearby);
  group.add(streetSigns.group);
  scene.add(group);
  const vehicleObstacles = [];
  let scannedObstacles = 0;
  return {
    layerObstacles: streetSigns.layerObstacles,
    update(traffic) {
      const changed = new Set();
      while (scannedObstacles < obstacles.length) {
        const box = obstacles[scannedObstacles++];
        if (box.kind === 'vehicle' || box.kind === 'player-vehicle') vehicleObstacles.push(box);
      }
      const cars = new Map(traffic.vehicles.map((car) => [car.obstacle, car]));
      const currentVehicles = vehicleObstacles.map((box) => {
        const car = cars.get(box), movement = box.trafficMovement;
        if (!car || !movement || movement.parked === car.parked && movement.controlled === car.controlled && movement.turn === (car.turn || car.plan)) return box;
        return { ...box, trafficMovement: { ...movement, parked: car.parked, controlled: car.controlled, turn: car.turn || car.plan } };
      });
      const nearbyVehicles = createSpatialIndex(currentVehicles);
      for (const intersection of intersections) {
        const aspects = { x: traffic.aspect('x', intersection.x, intersection.z), z: traffic.aspect('z', intersection.x, intersection.z) };
        const vehicles = nearbyVehicles(intersection.x, intersection.z, 45);
        for (const axis of AXES) {
          const aspect = aspects[axis];
          if (aspect !== intersection.last[axis]) {
            const active = ASPECTS.indexOf(aspect);
            for (const head of intersection.heads[axis]) for (let light = 0; light < 3; light += 1) {
              intersection.bulbs.setColorAt(head * 3 + light, color.setHex(light === active ? BRIGHT[light] : DIM[light]));
            }
            intersection.last[axis] = aspect;
            changed.add(intersection.bulbs);
          }
        }
        for (const signal of intersection.crossings.values()) {
          const { crossing } = signal;
          const state = aspects[crossing.axis] !== 'red' ? 'stop'
            : crosswalkOccupied(crossing, vehicles) ? 'occupied' : 'walk';
          if (state === signal.last) continue;
          for (const index of signal.heads) {
            intersection.pedestrianStop.setColorAt(index, color.setHex(state === 'walk' ? PEDESTRIAN_DIM[0] : state === 'occupied' ? PEDESTRIAN_WAIT : PEDESTRIAN_BRIGHT[0]));
            intersection.pedestrianWalk.setColorAt(index, color.setHex(state === 'walk' ? PEDESTRIAN_BRIGHT[1] : PEDESTRIAN_DIM[1]));
          }
          signal.last = state;
          changed.add(intersection.pedestrianStop);
          changed.add(intersection.pedestrianWalk);
        }
      }
      for (const mesh of changed) mesh.instanceColor.needsUpdate = true;
    },
  };
}
