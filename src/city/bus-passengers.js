import * as THREE from 'three';
import { BLOCK_SIZE, roadWidth } from './districts.js';
import { isWalkable } from './navigation.js';

const DOOR = -3.4;
const REAR_DOOR = 1.4;
const FLOOR = 1.35;
const SEATS = [{ x: -0.78, z: -1.35 }, { x: -0.78, z: 2.55 }];
const STEP = 0.12;
const EYE_HEIGHT = 1.7;
const point = (x, y, z) => new THREE.Vector3(x, y, z);
const nearestDoor = (z) => Math.abs(z - DOOR) < Math.abs(z - REAR_DOOR) ? DOOR : REAR_DOOR;

function atBus(bus, local) {
  bus.model.group.updateWorldMatrix(true, false);
  return local.clone().applyMatrix4(bus.model.group.matrixWorld);
}

function boardingPath(bus, person, seat) {
  const local = localPerson(bus, person);
  const door = nearestDoor(local.z);
  return [point(3, 0, local.z), point(3, 0, door), point(1.3, 0, door), point(0.15, FLOOR, door),
    point(0, FLOOR, door), point(0, FLOOR, seat.z), point(seat.x, FLOOR, seat.z)];
}

function localPerson(bus, person) {
  bus.model.group.updateWorldMatrix(true, false);
  return bus.model.group.worldToLocal(point(person.x, person.ground, person.z));
}

function doorPath(door) {
  return [point(0, FLOOR, door), point(0.15, FLOOR, door), point(1.3, 0, door), point(3, 0, door)];
}

function exitPath(bus, person, door) {
  const local = localPerson(bus, person), path = [];
  if (local.y < FLOOR - 0.05 && Math.abs(local.z - door) < 0.1) return [point(1.3, 0, door), point(3, 0, door)];
  if (local.y < FLOOR - 0.05) path.push(point(0.15, FLOOR, local.z));
  path.push(point(0, FLOOR, local.z), ...doorPath(door));
  return path;
}

export function createBusPassengers(people, { obstaclesAt, groundAt, limit }) {
  let service;
  const approachingWait = new WeakMap();
  function clear(person, bus, x, y, z, player) {
    const nearby = obstaclesAt(x, z).filter((box) => box !== bus.car.obstacle);
    if (!isWalkable(x, z, nearby, limit) || groundAt(x, z) === null || nearby.some((box) =>
      (box.kind === 'vehicle' || box.kind === 'player-vehicle') && x + 0.25 > box.minX && x - 0.25 < box.maxX && z + 0.25 > box.minZ && z - 0.25 < box.maxZ)) return false;
    const clearance = bus.car.passenger === player ? 0.64 : 0.8;
    const playerDistance = Math.hypot(player.x - x, player.z - z);
    if (Math.abs(player.y - EYE_HEIGHT - y) < 1.6 && playerDistance < clearance && playerDistance <= Math.hypot(player.x - person.x, player.z - person.z)) return false;
    return people.every((other) => {
      if (other === person || !other.active || other.opacity < 0.01 || Math.abs(other.ground - y) >= 1.6) return true;
      const clearance = other.transit?.bus === bus && ['settle', 'ride'].includes(other.transit.phase) ? 0.64 : 0.8;
      const distance = Math.hypot(other.x - x, other.z - z);
      return distance >= clearance || distance > Math.hypot(other.x - person.x, other.z - person.z);
    });
  }

  function begin(person) {
    if (!service || !person.route?.capacityGroup || person.detour) return false;
    const waiting = person.progress >= person.route.length - 0.01 && person.turnWait >= 1.2;
    const approaching = person.direction > 0 && person.route.length - person.progress < 6 && person.seatBlend < 0.01;
    if (!waiting && !approaching) return false;
    const bus = service.buses.find((item) => item.phase === 'dwell' && item.doors >= 0.95 && !item.exchange &&
      item.riders.length < SEATS.length && !item.riders.some((rider) => rider.transit.destination === item.target) &&
      item.target !== item.stops.at(-1) && person.route.capacityGroup === `${item.target.road}:${item.target.z}:${item.target.side}`);
    if (!bus) return false;
    const seat = SEATS.find((place) => !bus.riders.some((rider) => rider.transit.seat === place));
    const stopIndex = bus.stops.indexOf(bus.target);
    const destination = bus.stops[Math.min(stopIndex + person.transitHops, bus.stops.length - 1)];
    person.transit = { bus, phase: 'stand', destination, seat, points: boardingPath(bus, person, seat), index: 0, blocked: 0, seated: true, anchor: point(seat.x, FLOOR, seat.z) };
    person.turnWait = 0;
    bus.riders.push(person);
    bus.exchange = person;
    return true;
  }

  function waitForApproachingBus(person, delta) {
    if (!service || !person.route?.capacityGroup || person.detour || person.progress < person.route.length - 0.01 || person.turnWait <= 0) {
      approachingWait.delete(person);
      return;
    }
    const bus = service.buses.find((item) => {
      const stop = item.target;
      if (!stop || item.riders.length >= SEATS.length || item.phase === 'leaving' || stop === item.stops.at(-1) ||
        person.route.capacityGroup !== `${stop.road}:${stop.z}:${stop.side}`) return false;
      const distance = (stop.z - item.car.along) * item.car.direction;
      return distance >= -0.15 && distance <= 30;
    });
    if (!bus || person.turnWait > 3) return;
    const elapsed = approachingWait.get(person) || 0;
    const extension = Math.min(delta, 30 - elapsed);
    if (extension <= 0) return;
    person.turnWait += extension;
    approachingWait.set(person, elapsed + extension);
  }

  function move(person, state, delta, player) {
    let remaining = person.speed * delta, moved = false;
    while (remaining > 0.000001 && state.index < state.points.length) {
      const destination = atBus(state.bus, state.points[state.index]);
      const dx = destination.x - person.x, dy = destination.y - person.ground, dz = destination.z - person.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance < 0.000001) { state.index += 1; continue; }
      const amount = Math.min(remaining, distance, STEP), ratio = amount / distance;
      const x = person.x + dx * ratio, y = person.ground + dy * ratio, z = person.z + dz * ratio;
      if (!clear(person, state.bus, x, y, z, player)) break;
      person.x = x; person.ground = y; person.z = z;
      if (Math.hypot(dx, dz) > 0.000001) person.targetYaw = Math.atan2(-dx, -dz);
      remaining -= amount;
      moved = true;
      if (amount >= distance - 0.000001) state.index += 1;
    }
    return moved;
  }

  function leave(person, bus) {
    const block = Math.floor(person.z / BLOCK_SIZE) * BLOCK_SIZE;
    Object.assign(person, {
      transit: null, route: null, crossing: null, detour: null, axis: 'z', road: bus.car.road, side: -bus.car.direction,
      min: block + roadWidth(block) / 2 + 1.6, max: block + BLOCK_SIZE - roadWidth(block + BLOCK_SIZE) / 2 - 1.6,
      along: person.z, lateral: person.x, direction: bus.car.direction, turnWait: 0, turnChoice: null, phoneTime: 0,
      phoneWait: person.phoneInterval * 0.35,
    });
    bus.riders.splice(bus.riders.indexOf(person), 1);
    if (bus.exchange === person) bus.exchange = null;
  }

  function insideVehicle(person) {
    if (!person.transit) return false;
    const box = person.transit.bus.car.obstacle;
    return person.x + 0.25 > box.minX && person.x - 0.25 < box.maxX && person.z + 0.25 > box.minZ && person.z - 0.25 < box.maxZ;
  }

  function onSidewalk(person, bus, player) {
    const ground = groundAt(person.x, person.z);
    const offset = -bus.car.direction * (person.x - bus.car.road);
    // Hand off only after the passenger is grounded beyond the curb and clear of the doorway crowd.
    return !insideVehicle(person) && offset >= roadWidth(bus.car.road) / 2 + 0.5 && ground !== null &&
      Math.abs(person.ground - ground) < 0.05 && clear(person, bus, person.x, person.ground, person.z, player);
  }

  function startExit(person, state, door = nearestDoor(localPerson(state.bus, person).z)) {
    state.phase = 'exit';
    state.door = door;
    state.points = exitPath(state.bus, person, door);
    state.index = 0;
    state.blocked = 0;
  }

  function continueTrip(person, state, afterExit) {
    const { bus } = state;
    state.anchor = localPerson(bus, person);
    state.seated = false;
    state.phase = 'ride';
    state.blocked = 0;
    if (afterExit) state.destination = bus.stops[(bus.stops.indexOf(bus.target) + 1) % bus.stops.length];
    if (bus.exchange === person) bus.exchange = null;
  }

  function withdraw(person, state, afterExit, player) {
    const local = localPerson(state.bus, person);
    const rampHeight = (x) => THREE.MathUtils.clamp((1.3 - x) * FLOOR / 1.15, 0, FLOOR);
    const canMove = (x) => {
      const p = atBus(state.bus, point(x, rampHeight(x), local.z));
      return clear(person, state.bus, p.x, p.y, p.z, player);
    };
    const outward = local.x + 0.1, inward = local.x - 0.1;
    const canGoOut = canMove(outward), canGoIn = canMove(inward);
    state.afterExit = afterExit;
    state.blocked = 0;
    state.index = 0;
    if (canGoOut) {
      state.phase = 'withdraw';
      state.withdrawOutside = true;
      state.points = local.x < 1.3 ? [point(1.3, 0, local.z), point(3, 0, local.z)] : [point(3, 0, local.z)];
    } else if (canGoIn) {
      state.phase = 'withdraw';
      state.withdrawOutside = false;
      state.points = local.x > 1.3 ? [point(1.3, 0, local.z), point(0.75, rampHeight(0.75), local.z)] : [point(0.75, rampHeight(0.75), local.z)];
    } else state.phase = 'withdrawWait';
  }

  return {
    connect(value) { service = value; },
    update(person, delta, player) {
      if (!person.transit && !begin(person)) {
        waitForApproachingBus(person, delta);
        return null;
      }
      const state = person.transit, bus = state.bus;
      if (state.phase === 'stand') {
        if (person.seatBlend < 0.01) state.phase = 'board';
        return false;
      }
      if (state.phase === 'settle') {
        person.targetYaw = bus.model.group.rotation.y;
        if (person.seatBlend >= 0.95) { state.phase = 'ride'; if (bus.exchange === person) bus.exchange = null; }
        return false;
      }
      if (state.phase === 'ride') {
        const seat = atBus(bus, state.anchor);
        person.x = seat.x; person.ground = seat.y; person.z = seat.z;
        person.targetYaw = bus.model.group.rotation.y;
        if (bus.phase === 'dwell' && bus.target === state.destination && bus.doors >= 0.95 && !bus.exchange) {
          bus.exchange = person;
          if (state.seated) state.phase = 'unseat';
          else { state.switched = false; startExit(person, state); }
        }
        return false;
      }
      if (state.phase === 'unseat') {
        if (person.seatBlend < 0.01) { state.switched = false; startExit(person, state); }
        return false;
      }
      if (state.phase === 'withdrawWait') {
        state.blocked += delta;
        if (state.blocked >= 1) withdraw(person, state, state.afterExit, player);
        return false;
      }
      const moved = move(person, state, delta, player);
      state.blocked = moved ? 0 : state.blocked + delta;
      if ((state.phase === 'exit' || state.phase === 'withdraw' && state.withdrawOutside) && onSidewalk(person, bus, player)) {
        leave(person, bus);
        return moved;
      }
      if (state.phase === 'withdraw' && state.blocked >= 2) {
        withdraw(person, state, state.afterExit, player);
        return moved;
      }
      if (state.phase === 'exit' && state.blocked >= 2 && !state.switched) {
        state.switched = true;
        const local = localPerson(bus, person);
        if (local.x < -0.1 && Math.abs(local.z - state.seat.z) < 0.4) {
          const forward = local.z + Math.sign(state.door - local.z) * Math.min(1.05, Math.max(0, Math.abs(state.door - local.z) - 0.5));
          state.points = [point(local.x, FLOOR, forward), point(0, FLOOR, forward), ...doorPath(state.door)];
          state.index = 0;
          state.blocked = 0;
        } else startExit(person, state, state.door === DOOR ? REAR_DOOR : DOOR);
        return moved;
      }
      if (state.phase === 'board' && state.blocked >= 8 && onSidewalk(person, bus, player)) {
        leave(person, bus);
        return false;
      }
      if ((state.phase === 'board' || state.phase === 'exit') && state.blocked >= 8) {
        const afterExit = state.phase === 'exit', local = localPerson(bus, person);
        if (!insideVehicle(person)) { withdraw(person, state, afterExit, player); return moved; }
        if (local.x <= 0.75) continueTrip(person, state, afterExit);
        else withdraw(person, state, afterExit, player);
        return moved;
      }
      if (state.index === state.points.length) {
        if (state.phase === 'board') state.phase = 'settle';
        else if (state.phase === 'withdraw' && !state.withdrawOutside) continueTrip(person, state, state.afterExit);
      }
      return moved;
    },
    insideVehicle,
  };
}
