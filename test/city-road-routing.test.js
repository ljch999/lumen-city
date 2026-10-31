import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { arterialZ, bridgeAt, insideArea, insideReserved, isRiver } from '../src/city/districts.js';
import { createRoadRouter, createNavigationTracker, nearestRoutePoint, roadGuidance, relativeTurn } from '../src/city/road-routing.js';
import { createSpatialIndex } from '../src/city/spatial.js';
import { isWalkable } from '../src/city/navigation.js';
import { cityPlaces } from '../src/city/city-places.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from '../src/city/flight-train-collision.js';

// Build the real city and its collision boxes in Node, using the actual local
// geometry; canvas and image uploads are irrelevant to road traversal.
const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (type) => type === 'canvas' ? { width: 0, height: 0, getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const file = fileURLToPath(url).replace('/city-assets/', '/public/city-assets/');
  const bytes = fs.readFileSync(file);
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const city = createCity(new THREE.Scene());
const router = createRoadRouter(city);
const fixed = city.obstacles.filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
const nearby = createSpatialIndex(fixed);

function verifyPath(result, extra = []) {
  assert.equal(result.ok, true, result.reason);
  const samples = [];
  for (let index = 1; index < result.path.length; index += 1) {
    const a = result.path[index - 1], b = result.path[index];
    const arterial = Math.abs(a.x - b.x) > 0.001 && Math.abs(a.z - b.z) > 0.001;
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.75);
    for (let i = 0; i <= steps; i += 1) {
      const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
      if (arterial) assert.ok(Math.abs(z - arterialZ(x)) < 0.05, `route left the arterial at ${x},${z}`);
      assert.ok(!insideReserved(x, z), `route entered reserved area at ${x},${z}`);
      assert.ok(!isRiver(x, z) || bridgeAt(x), `route crossed river off bridge at ${x},${z}`);
      assert.notEqual(city.groundHeight(x, z), null, `route entered water at ${x},${z}`);
      for (const box of [...nearby(x, z, 2), ...extra]) {
        assert.ok(x < box.minX - 1.2 || x > box.maxX + 1.2 || z < box.minZ - 1.2 || z > box.maxZ + 1.2,
          `route intersects ${box.kind} at ${x},${z}`);
      }
      samples.push({ x, z });
    }
  }
  return samples;
}

test('routes follow the arterial across the city and connect to its intersecting streets', () => {
  const from = { x: -900, z: arterialZ(-900) }, to = { x: 315, z: arterialZ(315) };
  const route = router.route(from, to);
  verifyPath(route);
  assert.ok(route.start.distance < 0.1 && route.end.distance < 0.1, 'arterial endpoints were snapped to a different road');
  const length = route.path.slice(1).reduce((total, point, i) => total + Math.hypot(point.x - route.path[i].x, point.z - route.path[i].z), 0);
  assert.ok(length < 1300, `route detours instead of using the arterial: ${length.toFixed(1)}m`);
  assert.ok(route.path.some((point, i) => i > 0 && Math.abs(point.x - route.path[i - 1].x) > 0.001 && Math.abs(point.z - route.path[i - 1].z) > 0.001));
  for (const [street, junction] of [
    [{ x: -135, z: -360 }, { x: -135, z: arterialZ(-135) }],
    [{ x: -90, z: -405 }, { x: -134.79, z: -405 }],
  ]) {
    const connection = router.route(street, { x: -270, z: arterialZ(-270) });
    verifyPath(connection);
    assert.ok(connection.path.some((point) => Math.hypot(point.x - junction.x, point.z - junction.z) < 0.1), `junction ${JSON.stringify(junction)} missing from ${JSON.stringify(connection.path)}`);
  }
});

test('arterial routing avoids a closure and reaches the safe shoreline end', () => {
  const z = arterialZ(-550);
  const barrier = { minX: -553, maxX: -547, minZ: z - 18, maxZ: z + 18, kind: 'building' };
  const from = { x: -675, z: arterialZ(-675) }, to = { x: -405, z: arterialZ(-405) };
  const blocked = createRoadRouter({ ...city, obstacles: [...city.obstacles, barrier] }).route(from, to);
  verifyPath(blocked, [barrier]);
  assert.ok(blocked.path.some((point) => Math.abs(point.z - arterialZ(point.x)) > 8), 'the route did not leave the blocked arterial');
  const nearCoast = { x: 448, z: arterialZ(448) };
  const coastalRoute = router.route(nearCoast, { x: 405, z: arterialZ(405) });
  verifyPath(coastalRoute);
  assert.ok(coastalRoute.start.distance < 0.1, `safe arterial end was omitted: ${coastalRoute.start.distance.toFixed(1)}m`);
});

test('real city route crosses the river on a bridge and avoids fixed obstacles', () => {
  const route = router.route({ x: 0, z: 45 }, { x: 0, z: 225 });
  const samples = verifyPath(route);
  assert.ok(samples.some(({ x, z }) => isRiver(x, z) && bridgeAt(x)), 'route did not actually cross the river');
});

test('real city route goes around the forest reserve instead of cutting through it', () => {
  const route = router.route({ x: -765, z: -450 }, { x: -765, z: 45 });
  verifyPath(route);
  assert.ok(route.path.some((point) => point.x <= -990 || point.x >= -630));
});

test('an obstacle forces a detour and a complete barrier reports disconnected roads', () => {
  const obstruction = { minX: -2, maxX: 2, minZ: 65, maxZ: 70, kind: 'building' };
  const detour = createRoadRouter({ ...city, obstacles: [...city.obstacles, obstruction] });
  const from = { x: 0, z: 45 }, to = { x: 0, z: 90 };
  const route = detour.route(from, to);
  verifyPath(route, [obstruction]);
  assert.ok(route.path.some((point) => point.x !== 0), 'obstruction did not produce a detour');
  const wall = { minX: -32, maxX: -28, minZ: -1100, maxZ: 1100, kind: 'building' };
  assert.equal(router.route(from, { x: -90, z: 45 }).ok, true);
  const disconnected = createRoadRouter({ ...city, obstacles: [...city.obstacles, wall] }).route(from, { x: -90, z: 45 });
  assert.equal(disconnected.ok, false);
  assert.match(disconnected.reason, /未连通/);
});

test('water destinations are rejected and off-road endpoints do not become fake connectors', () => {
  assert.equal(router.route({ x: 0, z: 45 }, { x: 800, z: 0 }).ok, false);
  assert.equal(router.route({ x: 0, z: 45 }, { x: 45, z: 120 }).ok, false);
  const destination = { x: -800, z: -150 };
  const result = router.route({ x: 4, z: 35 }, destination);
  verifyPath(result);
  assert.ok(result.end.distance > 5);
  assert.notDeepEqual(result.path.at(-1), destination);
});

test('navigation replans after deviation and suspends road routes during flight or public transit', () => {
  const tracker = createNavigationTracker(router, city.districtAt);
  tracker.setDestination({ x: 45, z: 800 });
  const first = tracker.update({ x: 45, z: 500 }, 'walk');
  verifyPath(first.route);
  const deviated = tracker.update({ x: 63, z: 500 }, 'walk');
  assert.notEqual(first.route, deviated.route);
  assert.notDeepEqual(first.route.path[0], deviated.route.path[0]);
  verifyPath(deviated.route);
  const flying = tracker.update({ x: 63, z: 500 }, 'fly');
  assert.equal(flying.route, null);
  for (const mode of ['train', 'bus']) {
    const riding = tracker.update({ x: 63, z: 500 }, mode);
    assert.equal(riding.route, null, `road routing should pause while riding ${mode}`);
  }
  const resumed = tracker.update({ x: 63, z: 500 }, 'walk');
  verifyPath(resumed.route);
  const moved = tracker.update({ x: -200, z: 500 }, 'walk');
  assert.notEqual(resumed.route, moved.route);
  verifyPath(moved.route);
  tracker.clear();
  assert.equal(tracker.update({ x: -200, z: 500 }, 'walk'), null);
});

test('distance to the route updates while approaching it between replans', () => {
  const tracker = createNavigationTracker(router, city.districtAt);
  tracker.setDestination({ x: 45, z: 800 });
  const first = tracker.update({ x: 63, z: 503 }, 'walk');
  const closer = tracker.update({ x: 63, z: 499 }, 'walk');
  assert.equal(first.route, closer.route);
  assert.ok(nearestRoutePoint({ x: 63, z: 503 }, first.route.path).distance > 5);
  assert.ok(nearestRoutePoint({ x: 63, z: 499 }, closer.route.path).distance < 5);
});

test('guidance follows the next street turn rather than pointing through the block', () => {
  for (const [endX, direction] of [[-60, 'left'], [60, 'right']]) {
    const path = [{ x: 0, z: 0 }, { x: 0, z: -40 }, { x: endX, z: -40 }];
    const approaching = roadGuidance({ x: 3, z: -20 }, path);
    assert.equal(approaching.turn.direction, direction);
    assert.ok(Math.abs(approaching.turn.distance - 20) < 0.01);
    assert.deepEqual(approaching.target, { x: 0, z: -40 });
    const atCorner = roadGuidance({ x: 0, z: -38 }, path);
    assert.ok(Math.sign(atCorner.target.x) === Math.sign(endX) && atCorner.target.z === -40);
    const passed = roadGuidance({ x: endX / 3, z: -38 }, path);
    assert.equal(passed.turn, null);
    assert.ok(Math.sign(passed.target.x) === Math.sign(endX) && Math.abs(passed.target.x) > Math.abs(endX / 3));
  }
});

test('gentle bends in a road do not become turn instructions', () => {
  const path = [{ x: 0, z: 0 }, { x: 0, z: -20 }, { x: 2, z: -40 }, { x: 6, z: -60 }, { x: 12, z: -80 }];
  assert.equal(roadGuidance({ x: 0, z: -5 }, path).turn, null);
});

test('the immediate turn matches the view when facing toward or away from the route', () => {
  const position = { x: 0, z: 0 }, target = { x: -20, z: 0 };
  assert.equal(relativeTurn(0, position, target), 'left');
  assert.equal(relativeTurn(Math.PI, position, target), 'right');
  assert.equal(relativeTurn(Math.PI / 2, position, target), 'straight');
});

test('walking navigation connects the forest trails to the street without routing cars through them', () => {
  const [main, lookout, rest] = city.map.reserveTrails;
  const street = { x: -810, z: -405 };
  const southStreet = { x: -810, z: 45 };
  const trips = [
    [street, lookout.at(-1)], [street, rest.at(-1)], [street, main.at(-1)],
    [southStreet, lookout.at(-1)], [rest.at(-1), southStreet],
  ];
  for (const [start, destination] of trips) {
    const route = router.route(start, destination, 'walk');
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.end.distance < 0.05, 'the destination was snapped away from its trail');
    assert.ok(route.path.some(({ x, z }) => insideReserved(x, z)), 'the forest path was not used');
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let i = 0; i <= steps; i += 1) {
        const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
        assert.notEqual(city.groundHeight(x, z), null, `forest route entered water at ${x},${z}`);
        assert.ok(isWalkable(x, z, nearby(x, z, 2), city.limit), `forest route is blocked at ${x},${z}`);
        if (insideReserved(x, z)) {
          const distance = Math.min(...city.map.reserveTrails.map((trail) => nearestRoutePoint({ x, z }, trail).distance));
          const nearEntrance = [main[0], main.at(-1)].some((entry) => Math.hypot(x - entry.x, z - entry.z) < 12);
          assert.ok(distance < 5 || nearEntrance, `route left the forest trails at ${x},${z}`);
        }
      }
    }
  }
  const byCar = router.route(street, lookout.at(-1), 'drive');
  verifyPath(byCar);
  assert.ok(byCar.end.distance > 10, 'a driving route used the pedestrian trail');
  const tracker = createNavigationTracker(router, city.districtAt);
  tracker.setDestination(rest.at(-1));
  const walking = tracker.update(street, 'walk');
  assert.ok(walking.route.ok && walking.route.end.distance < 0.05, 'walking tracker did not use the trail');
  const driving = tracker.update(street, 'drive');
  assert.ok(driving.route.ok && driving.route.end.distance > 10, 'driving tracker used the trail');
});

test('walking navigation connects the garden entrances and pedestrian bridge to the streets', () => {
  const [, bridge, north, south] = city.map.gardenTrails;
  const center = bridge[3];
  const streets = [
    { x: city.map.cityGarden.minX, z: center.z }, { x: city.map.cityGarden.maxX, z: center.z },
    { x: center.x, z: city.map.cityGarden.minZ }, { x: center.x, z: city.map.cityGarden.maxZ },
  ];
  for (const [from, to] of [...streets.map((street) => [street, center]), [streets[0], streets[1]], [center, streets[2]], [center, streets[3]]]) {
    const route = router.route(from, to, 'walk');
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.start.distance < 0.05 && route.end.distance < 0.05, 'an entrance or bridge was snapped away');
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let i = 0; i <= steps; i += 1) {
        const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
        assert.notEqual(city.groundHeight(x, z), null, `garden route entered water at ${x},${z}`);
        assert.ok(isWalkable(x, z, nearby(x, z, 2), city.limit), `garden route is blocked at ${x},${z}`);
      }
    }
  }
  const across = router.route(streets[0], streets[1], 'walk');
  assert.ok(across.path.some(({ x, z }) => Math.hypot(x - center.x, z - center.z) < 0.05), 'the route did not cross the pedestrian bridge');
  for (const mode of ['drive', 'bike']) {
    const route = router.route(streets[0], center, mode);
    verifyPath(route);
    assert.ok(route.end.distance > 10, `${mode} was routed onto the pedestrian bridge`);
  }
  for (const [name, point] of [['南岸水景公园·北入口', north[0]], ['南岸水景公园·南入口', south[0]], ['南岸水景公园·步行桥', center]]) {
    const place = cityPlaces(city).find(([label]) => label === name);
    assert.deepEqual(place.slice(1, 3), [point.x, point.z]);
    assert.ok(isWalkable(point.x, point.z, nearby(point.x, point.z, 2), city.limit), `${name} is blocked`);
    assert.notEqual(city.groundHeight(point.x, point.z), null, `${name} is over water`);
  }
  assert.ok(city.groundHeight(center.x, center.z) > 0, 'the bridge destination is not on the raised deck');
});

test('walking navigation connects the market and waterfront paths to the surrounding city', () => {
  const [eastWest, northSouth, gallery, market] = city.map.marketRoutes;
  const [boardwalk, coastNorth, coastCentre, coastSouth] = city.map.waterfrontRoutes;
  const marketStreets = [
    { x: city.map.market.minX, z: eastWest[0].z }, { x: city.map.market.maxX, z: eastWest.at(-1).z },
    { x: northSouth[0].x, z: city.map.market.minZ }, { x: northSouth.at(-1).x, z: city.map.market.maxZ },
  ];
  const coastStreets = [
    { x: city.map.waterfront.minX, z: coastNorth[0].z },
    { x: city.map.waterfront.minX, z: coastSouth[0].z },
  ];
  const trips = [
    ...marketStreets.map((street) => [street, eastWest[4]]),
    [marketStreets[0], gallery[4]], [market[5], marketStreets[3]],
    [coastStreets[0], coastCentre[2]], [coastStreets[1], boardwalk[3]],
    [boardwalk[0], coastStreets[1]], [coastStreets[0], boardwalk.at(-1)],
    [gallery[4], coastCentre[2]],
  ];
  for (const [from, to] of trips) {
    const route = router.route(from, to, 'walk');
    assert.equal(route.ok, true, `${JSON.stringify(from)} to ${JSON.stringify(to)}: ${route.reason}`);
    assert.ok(route.start.distance < 0.05 && route.end.distance < 0.05, `route snapped away from ${JSON.stringify(from)} or ${JSON.stringify(to)}`);
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let i = 0; i <= steps; i += 1) {
        const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
        assert.notEqual(city.groundHeight(x, z), null, `pedestrian route entered water at ${x},${z}`);
        assert.ok(isWalkable(x, z, nearby(x, z, 2), city.limit), `pedestrian route is blocked at ${x},${z}`);
      }
    }
  }
  const areas = [city.map.reserve, city.map.cityGarden, city.map.market, city.map.waterfront];
  const atDestination = router.route(eastWest[4], eastWest[4], 'walk');
  assert.equal(atDestination.path.length, 1);
  assert.deepEqual(roadGuidance(eastWest[4], atDestination.path, { mode: 'walk', areas, start: atDestination.start, end: atDestination.end }).target, eastWest[4]);
  const [forest, lookout] = city.map.reserveTrails, [, bridge, gardenNorth] = city.map.gardenTrails;
  const guidanceTrips = [[eastWest[4], gallery[4]], [eastWest[4], market[5]], [coastStreets[0], coastCentre[2]],
    [coastStreets[1], boardwalk[0]], [forest[0], lookout.at(-1)], [gardenNorth[0], bridge[3]]];
  for (const [from, to] of guidanceTrips) {
    const route = router.route(from, to, 'walk');
    assert.equal(route.ok, true, route.reason);
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(length / 3));
      const fractions = [...Array.from({ length: steps + 1 }, (_, i) => i / steps), ...[0.1, 0.25, 0.39].filter((distance) => distance < length).map((distance) => 1 - distance / length)];
      for (const fraction of fractions) {
        const position = { x: a.x + (b.x - a.x) * fraction, z: a.z + (b.z - a.z) * fraction };
        if (!areas.some((area) => insideArea(area, position.x, position.z))) continue;
        const { target } = roadGuidance(position, route.path, { mode: 'walk', areas, start: route.start, end: route.end });
        const count = Math.max(1, Math.ceil(Math.hypot(target.x - position.x, target.z - position.z) / 0.25));
        for (let j = 0; j <= count; j += 1) {
          const x = position.x + (target.x - position.x) * j / count, z = position.z + (target.z - position.z) * j / count;
          assert.notEqual(city.groundHeight(x, z), null, `guidance points over water at ${x},${z}`);
          assert.ok(isWalkable(x, z, nearby(x, z, 2), city.limit), `guidance points through an obstacle at ${x},${z}`);
        }
      }
    }
  }
  for (const [name, point] of [
    ['云廊里·中央广场', eastWest[4]], ['云廊里·画廊入口', gallery[4]], ['云廊里·露天市集', market[5]],
    ['滨海探索长廊·北入口', coastNorth[0]], ['滨海探索长廊·南入口', coastSouth[0]],
    ['滨海探索长廊·公共中心入口', coastCentre[2]], ['滨海探索长廊·观海栈道', boardwalk[3]],
  ]) {
    const place = cityPlaces(city).find(([label]) => label === name);
    assert.deepEqual(place.slice(1, 3), [point.x, point.z]);
    assert.ok(isWalkable(point.x, point.z, nearby(point.x, point.z, 2), city.limit), `${name} is blocked`);
    assert.notEqual(city.groundHeight(point.x, point.z), null, `${name} is over water`);
  }
  for (const mode of ['drive', 'bike']) for (const destination of [gallery[4], coastCentre[2]]) {
    const route = router.route({ x: 45, z: 225 }, destination, mode);
    verifyPath(route);
    assert.ok(route.end.distance > 10, `${mode} was routed onto a pedestrian path`);
  }
});

test('stadium navigation distinguishes the viewing deck from the ground below it', () => {
  const stadium = city.map.stadium, cx = (stadium.minX + stadium.maxX) / 2, cz = (stadium.minZ + stadium.maxZ) / 2;
  const [west, east] = city.map.stadiumConcourseRoutes;
  const street = { x: cx, z: stadium.maxZ };
  const upper = { x: cx - 2, y: PLAYER_EYE_HEIGHT + 8.6, z: cz + 85.75 };
  const upperWest = { x: cx - 62, y: upper.y, z: upper.z }, upperEast = { x: cx + 62, y: upper.y, z: upper.z };
  const upperPositions = [upper, upperWest, upperEast];
  const below = { x: upper.x, z: upper.z };
  const deck = { ...below, height: 8.6 };
  for (const [from, to] of [[street, west[0]], [street, east[0]], [upper, below], [upper, street], [upperWest, street], [upperEast, street], [below, west[0]], [below, deck], [street, deck]]) {
    const route = router.route(from, to, 'walk');
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.start.distance < 0.05 && route.end.distance < 0.05, 'stadium endpoints were snapped away');
    if (upperPositions.includes(from)) {
      assert.ok(route.path[0].height > 8.5, 'the upper player was matched to the ground');
      assert.ok(route.path.some(({ x, z, height }) => height === 0 && [west[0], east[0]].some((ramp) => Math.hypot(x - ramp.x, z - ramp.z) < 0.01)), 'the route did not descend a ramp');
      assert.ok(nearestRoutePoint(from, route.path).point.height > 8.5, 'guidance snapped to the ground below the deck');
    }
    if (to === deck) assert.ok(route.path.at(-1).height > 8.5, 'the destination was matched to the ground below the deck');
    for (let index = 1; index < route.path.length; index += 1) {
      const a = route.path[index - 1], b = route.path[index];
      if (a.height === undefined && b.height === undefined) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        const feet = (a.height ?? 0) + ((b.height ?? 0) - (a.height ?? 0)) * t;
        const surface = city.walkSurface(x, z, feet);
        assert.notEqual(surface, null, `route has no stadium support at ${x},${z},${feet}`);
        assert.ok(Math.abs(surface - feet) <= 0.24, `route crosses stadium floors at ${x},${z},${feet}`);
        const layers = city.nearbyLayerObstacles(x, z).filter((box) => feet < box.maxY - 0.02 && feet + PLAYER_EYE_HEIGHT + PLAYER_HEAD_ABOVE_EYE > box.minY + 0.02);
        assert.ok(isWalkable(x, z, nearby(x, z, 2).concat(layers), city.limit), `stadium route intersects an obstacle at ${x},${z},${feet}`);
      }
    }
  }
  const toGround = router.route(upper, below, 'walk');
  const distance = toGround.path.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - toGround.path[index].x, point.z - toGround.path[index].z), 0);
  assert.ok(distance > 30, 'the route skipped the ramps between the overlapping levels');
  const alongDeck = router.route(upperWest, { x: upperEast.x, z: upperEast.z, height: 8.6 }, 'walk');
  assert.equal(alongDeck.ok, true, alongDeck.reason);
  assert.ok(alongDeck.path.every(({ height }) => height > 8.5), 'a journey across the deck descended to ground level');
  const tracker = createNavigationTracker(router, city.districtAt);
  tracker.setDestination(deck);
  const tracked = tracker.update({ ...below, y: PLAYER_EYE_HEIGHT }, 'walk');
  assert.equal(tracked.destination.height, 8.6, 'the tracker discarded the destination level');
  assert.ok(tracked.route.path.at(-1).height > 8.5);
  const layerRing = [
    { minX: upper.x - 1.1, maxX: upper.x + 1.1, minZ: upper.z - 1.1, maxZ: upper.z - 0.95 },
    { minX: upper.x - 1.1, maxX: upper.x + 1.1, minZ: upper.z + 0.95, maxZ: upper.z + 1.1 },
    { minX: upper.x - 1.1, maxX: upper.x - 0.95, minZ: upper.z - 1.1, maxZ: upper.z + 1.1 },
    { minX: upper.x + 0.95, maxX: upper.x + 1.1, minZ: upper.z - 1.1, maxZ: upper.z + 1.1 },
  ].map((box) => ({ ...box, minY: 8.6, maxY: 10.5, kind: 'landmark' }));
  const trapped = createRoadRouter({ ...city, nearbyLayerObstacles: (x, z) => city.nearbyLayerObstacles(x, z).concat(layerRing) }).route(upper, street, 'walk');
  assert.equal(trapped.ok, true, trapped.reason);
  assert.equal(trapped.start.connected, false, 'a trapped upper player was connected through the floor to the route below');
  for (const mode of ['drive', 'bike']) {
    const result = router.route(street, west[0], mode);
    verifyPath(result);
    assert.ok(result.end.distance > 10, `${mode} was routed into the pedestrian concourse`);
  }
});

test('forest navigation joins an accessible trail and checks alternate joins around trees', () => {
  const south = city.map.reserveTrails[0].at(-1);
  const samplesAreWalkable = (a, b, index = nearby) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.1));
    for (let i = 0; i <= steps; i += 1) {
      const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
      if (!isWalkable(x, z, index(x, z, 2), city.limit) || city.groundHeight(x, z) === null) return false;
    }
    return true;
  };
  const clearStart = { x: -802.9082200368185, z: -310 };
  const clearRoute = router.route(clearStart, south, 'walk');
  assert.equal(clearRoute.ok, true);
  assert.equal(clearRoute.start.connected, true, 'the open join was not included');
  assert.deepEqual(clearRoute.path[0], clearStart);
  assert.deepEqual(clearRoute.path[1], clearRoute.start.point);
  assert.ok(samplesAreWalkable(clearStart, clearRoute.start.point), 'the chosen join crosses an obstacle');
  const guidance = roadGuidance(clearStart, clearRoute.path, { mode: 'walk', areas: [city.map.reserve, city.map.cityGarden], start: clearRoute.start, end: clearRoute.end });
  assert.equal(guidance.joining, true, 'guidance skipped the verified connector');
  assert.deepEqual(guidance.target, clearRoute.start.point, 'guidance looked ahead through trees instead of joining the trail');
  const reverse = router.route(south, clearStart, 'walk');
  assert.equal(reverse.end.connected, true, 'the return journey omitted its safe connector');
  assert.deepEqual(reverse.path.at(-1), clearStart);
  assert.ok(samplesAreWalkable(reverse.path.at(-2), clearStart));
  const previous = reverse.path.at(-3), junction = reverse.end.point;
  const approach = { x: (previous.x + junction.x) / 2, z: (previous.z + junction.z) / 2 };
  const endGuidance = roadGuidance(approach, reverse.path, { mode: 'walk', areas: [city.map.reserve, city.map.cityGarden], start: reverse.start, end: reverse.end });
  assert.equal(endGuidance.joiningEnd, true, 'guidance skipped the destination connector');
  assert.deepEqual(endGuidance.target, reverse.end.point);

  const blockedStart = { x: -803.1511093104784, z: -330 };
  const nearest = nearestRoutePoint(blockedStart, city.map.reserveTrails[0]).point;
  assert.equal(samplesAreWalkable(blockedStart, nearest), false, 'the real blocked projection was not reproduced');
  const alternate = router.route(blockedStart, south, 'walk');
  assert.equal(alternate.ok, true);
  assert.equal(alternate.start.connected, true, 'no accessible alternate join was found');
  assert.ok(Math.hypot(alternate.start.point.x - nearest.x, alternate.start.point.z - nearest.z) > 0.1,
    'the route retained the tree-blocked projection');
  assert.ok(samplesAreWalkable(blockedStart, alternate.start.point), 'the alternate join is obstructed');

  const ring = [
    { minX: clearStart.x - 1.4, maxX: clearStart.x + 1.4, minZ: clearStart.z - 1.4, maxZ: clearStart.z - 1.2 },
    { minX: clearStart.x - 1.4, maxX: clearStart.x + 1.4, minZ: clearStart.z + 1.2, maxZ: clearStart.z + 1.4 },
    { minX: clearStart.x - 1.4, maxX: clearStart.x - 1.2, minZ: clearStart.z - 1.4, maxZ: clearStart.z + 1.4 },
    { minX: clearStart.x + 1.2, maxX: clearStart.x + 1.4, minZ: clearStart.z - 1.4, maxZ: clearStart.z + 1.4 },
  ].map((box) => ({ ...box, kind: 'building' }));
  const trappedCity = { ...city, obstacles: [...city.obstacles, ...ring] };
  const trappedRouter = createRoadRouter(trappedCity);
  const trappedRoute = trappedRouter.route(clearStart, south, 'walk');
  assert.equal(trappedRoute.ok, true);
  assert.equal(trappedRoute.start.connected, false, 'an inaccessible connector was presented as a route');
  assert.notDeepEqual(trappedRoute.path[0], clearStart, 'the blocked connector was drawn into the route');
  const trappedGuidance = roadGuidance(clearStart, trappedRoute.path, { mode: 'walk', areas: [city.map.reserve, city.map.cityGarden], start: trappedRoute.start, end: trappedRoute.end });
  assert.equal(trappedGuidance.rejoining, true, 'the player was not told to approach the route manually');
  assert.deepEqual(trappedGuidance.target, trappedGuidance.road.point);
  const trappedDestination = trappedRouter.route(south, clearStart, 'walk');
  assert.equal(trappedDestination.end.connected, false, 'an inaccessible destination connector was added');
  assert.equal(trappedDestination.end.walkArea, true);
  assert.notDeepEqual(trappedDestination.path.at(-1), clearStart, 'the blocked destination connector was drawn into the route');

  const trailStart = city.map.reserveTrails[0][20];
  const onTrail = router.route(trailStart, south, 'walk');
  const onTrailGuidance = roadGuidance(trailStart, onTrail.path, { mode: 'walk', areas: [city.map.reserve, city.map.cityGarden], start: onTrail.start, end: onTrail.end });
  assert.equal(onTrailGuidance.rejoining, false);
  assert.equal(onTrailGuidance.joining, false, 'on-trail movement remained stuck at a connector');
  const car = router.route({ x: -810, z: -405 }, south, 'drive');
  assert.equal(car.start.connected, false);
  assert.equal(car.end.connected, false, 'a car was routed onto a forest connector');
  verifyPath(car);
  const bicycle = router.route({ x: -810, z: -405 }, south, 'bike');
  assert.equal(bicycle.end.connected, false, 'a bicycle was routed onto a forest connector');
  verifyPath(bicycle);

  const outside = { x: 56, z: 500 }, streetDestination = { x: 45, z: 800 };
  const street = router.route(outside, streetDestination, 'walk');
  const ordinary = roadGuidance(outside, street.path);
  const ordinaryWithContext = roadGuidance(outside, street.path, { mode: 'walk', areas: [city.map.reserve, city.map.cityGarden], start: street.start, end: street.end });
  assert.equal(ordinaryWithContext.rejoining, false, 'ordinary roadside walking was treated as an off-trail connector');
  assert.deepEqual(ordinaryWithContext.target, ordinary.target);
  const distant = { x: 67.5, z: 517.5 }, farRoad = router.route(distant, streetDestination, 'drive');
  const carGuidance = roadGuidance(distant, farRoad.path, { mode: 'drive', areas: [city.map.reserve, city.map.cityGarden], start: farRoad.start, end: farRoad.end });
  assert.equal(carGuidance.rejoining, true, 'driving no longer approaches a distant road');
  assert.deepEqual(carGuidance.target, carGuidance.road.point);
});
