import * as THREE from 'three';
import { arterialZ, roadWidth } from './districts.js';

// Use the outer painted lane in each direction, keeping opposing collision envelopes apart.
const LANE_OFFSET = 6.9;
const BRAKING = 4;
const ACCELERATION = 3;
const WRAP_DISTANCE = 140;

function overlap(a, b, margin = 0) {
  return a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
}

function near(box, point, margin) {
  const x = Math.max(box.minX, Math.min(point.x, box.maxX));
  const z = Math.max(box.minZ, Math.min(point.z, box.maxZ));
  return Math.hypot(point.x - x, point.z - z) < margin;
}

export function arterialPose(along, direction, size) {
  const slope = 0.25 + Math.cos(along / 240) / 6;
  const length = Math.hypot(1, slope), offset = direction * LANE_OFFSET;
  const x = along - slope / length * offset, z = arterialZ(along) + offset / length;
  const heading = Math.atan2(-direction, -direction * slope);
  const c = Math.abs(Math.cos(heading)), s = Math.abs(Math.sin(heading));
  const halfX = c * 1.1 * size.x + s * 2.3 * size.z;
  const halfZ = s * 1.1 * size.x + c * 2.3 * size.z;
  return { x, z, heading, bounds: { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ } };
}

function rootFor(z, first, last) {
  if (z < arterialZ(first) || z > arterialZ(last)) return null;
  let low = first, high = last;
  for (let i = 0; i < 45; i += 1) {
    const middle = (low + high) / 2;
    if (arterialZ(middle) < z) low = middle; else high = middle;
  }
  return (low + high) / 2;
}

function crossings(first, last, vertical, horizontal) {
  const result = [];
  for (const road of vertical) {
    if (road <= first || road >= last) continue;
    const reach = roadWidth(road) / 2 + 7, z = arterialZ(road);
    result.push({ lo: road - reach, hi: road + reach, crossRoad: road,
      box: { minX: road - reach, maxX: road + reach, minZ: z - 19, maxZ: z + 19 }, owner: null, members: new Set(), admitUntil: 0, retreatTargets: null, requester: null, queue: new Map(), wait: 0, cooldown: 0, interchange: null });
  }
  for (const road of horizontal) {
    // At a shallow angle the opposing lanes cross over a long stretch, not one point.
    const reach = Math.abs(LANE_OFFSET - 3.4) + 5.3;
    const lo = rootFor(road - reach, first, last), hi = rootFor(road + reach, first, last);
    if (lo === null || hi === null) continue;
    result.push({ lo, hi, axis: 'x', road, box: { minX: lo - 4, maxX: hi + 4, minZ: road - roadWidth(road) / 2 - 4, maxZ: road + roadWidth(road) / 2 + 4 }, owner: null, members: new Set(), admitUntil: 0, retreatTargets: null, requester: null, queue: new Map(), wait: 0, cooldown: 0 });
  }
  return result.sort((a, b) => a.lo - b.lo);
}

export function createArterialTraffic({ vehicles, obstacles, fixedAt, limit, coastX, vertical, horizontal, sizes, colorCount }) {
  const first = -limit + 14, last = Math.min(limit, coastX) - 14;
  const zones = crossings(first, last, vertical, horizontal), cars = [];
  let time = 0;
  const span = last - first - 40;
  for (const direction of [-1, 1]) for (let slot = 0; slot < 4; slot += 1) {
    const id = vehicles.length, size = sizes[id % sizes.length];
    const car = { axis: 'arterial', road: 0, direction, size, id, vehicleType: id % 3, colorIndex: id % colorCount,
      begin: first, end: last, speed: 10.5 + id % 4 * 0.5, travelSpeed: 0, turnCount: 0,
      wrapOpacity: 1, wrapPending: false, wrapHiddenFrame: 0, model: new THREE.Object3D(),
      obstacle: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, kind: 'vehicle' } };
    let found = false;
    for (let attempt = 0; attempt < 160; attempt += 1) {
      const along = first + 20 + ((slot * span / 4 + (direction > 0 ? span / 8 : 0) + attempt * 19) % span);
      const pose = arterialPose(along, direction, size);
      if (zones.some((zone) => along >= zone.lo - 20 && along <= zone.hi + 20) ||
          vehicles.some((other) => overlap(pose.bounds, other.obstacle, 7)) || fixedAt(pose.x, pose.z).some((box) => overlap(pose.bounds, box, 2))) continue;
      car.along = along;
      Object.assign(car.obstacle, pose.bounds);
      car.model.position.set(pose.x, 0.17, pose.z);
      car.model.rotation.y = pose.heading;
      car.model.scale.set(size.x, size.y, size.z);
      found = true;
      break;
    }
    if (!found) throw new Error(`主干道车辆无法找到安全起点：${direction}, ${slot}`);
    cars.push(car);
    vehicles.push(car);
    obstacles.push(car.obstacle);
  }

  function release(car) {
    for (const zone of zones) {
      if (zone.interchange === car) { zone.interchange = null; zone.interchangeBox = null; zone.cooldown = 2; }
      zone.members.delete(car);
      if (zone.owner === car) {
        zone.owner = zone.members.values().next().value || null;
        if (!zone.owner) { zone.cooldown = 2; zone.retreatTargets = null; }
      }
      if (zone.requester === car) { zone.requester = null; zone.wait = 0; }
      zone.queue.delete(car);
    }
  }
  // Do not reserve a shared stretch for a lane that a parked vehicle already blocks.
  function pathBlocked(zone, car, external, aheadOnly = false) {
    const parked = vehicles.filter((other) => other !== car && other.parked).map((other) => other.obstacle)
      .concat(external.filter((box) => box.parked || box.kind === 'player-vehicle'));
    return parked.some((box) => {
      if (box.maxX < zone.lo - 4 || box.minX > zone.hi + 4) return false;
      const x = Math.max(zone.lo - 4, Math.min((box.minX + box.maxX) / 2, zone.hi + 4));
      if (aheadOnly && (x - car.along) * car.direction < -3) return false;
      const firstPose = arterialPose(x, car.direction, car.size);
      const pose = arterialPose(x + (x - firstPose.x), car.direction, car.size);
      return overlap(pose.bounds, box, 1);
    });
  }
  function tick(delta, external) {
    time += delta;
    for (const zone of zones) {
      zone.cooldown = Math.max(0, zone.cooldown - delta);
      if (zone.owner && zone.retreatTargets && !pathBlocked(zone, zone.owner, external, true)) zone.retreatTargets = null;
      if (zone.owner && !zone.retreatTargets && pathBlocked(zone, zone.owner, external, true)) {
        // Move the rear of the platoon farther back so every car can clear the entrance safely.
        const members = [...zone.members].sort((a, b) => b.along * b.direction - a.along * a.direction);
        zone.retreatTargets = new Map(members.map((member, index) => [member,
          member.direction > 0 ? zone.lo - 12 - index * 9 : zone.hi + 12 + index * 9]));
      }
      for (const member of zone.members) {
        const cleared = !zone.retreatTargets && (member.direction > 0 ? member.along > zone.hi + 5 : member.along < zone.lo - 5);
        if (member.parked || !vehicles.includes(member) || cleared) zone.members.delete(member);
      }
      if (zone.retreatTargets && [...zone.members].every((member) => (member.along - zone.retreatTargets.get(member)) * member.direction <= 0)) zone.members.clear();
      if (zone.owner && !zone.members.has(zone.owner)) {
        zone.owner = zone.members.values().next().value || null;
        if (!zone.owner) { zone.cooldown = 2; zone.retreatTargets = null; }
      }
      if (zone.requester && (zone.requester.parked || !vehicles.includes(zone.requester) || pathBlocked(zone, zone.requester, external))) { zone.requester = null; zone.wait = 0; }
      for (const car of zone.queue.keys()) if (car.parked || !vehicles.includes(car)) zone.queue.delete(car);
      if (!zone.interchange && !zone.owner && !zone.requester && zone.queue.size) {
        const distance = (car) => car.direction > 0 ? zone.lo - car.along : car.along - zone.hi;
        const ranked = [...zone.queue].filter(([car]) => !pathBlocked(zone, car, external))
          .sort((a, b) => a[1] - b[1] || distance(a[0]) - distance(b[0]) || a[0].id - b[0].id);
        if (ranked.length) zone.requester = ranked[0][0];
      }
      if (zone.requester && !zone.owner) zone.wait += delta;
    }
  }
  function reserveInterchange(car, road, bounds, clear) {
    const zone = zones.find((item) => item.crossRoad === road);
    if (!zone) return false;
    const box = { minX: Math.min(zone.box.minX, bounds.minX), maxX: Math.max(zone.box.maxX, bounds.maxX),
      minZ: Math.min(zone.box.minZ, bounds.minZ), maxZ: Math.max(zone.box.maxZ, bounds.maxZ) };
    if (zone.interchange || zone.retreatTargets || zone.cooldown ||
        zone.owner && (zone.owner !== car || zone.members.size !== 1) ||
        zone.requester && zone.requester !== car ||
        !zone.owner && zone.queue.size && !zone.queue.has(car) || !clear(box)) return false;
    zone.members.delete(car);
    if (zone.owner === car) zone.owner = null;
    if (zone.requester === car) zone.requester = null;
    zone.queue.delete(car);
    zone.wait = 0;
    zone.interchange = car;
    zone.interchangeBox = box;
    return true;
  }
  function reserved(zone) { return zone.interchange || zone.owner || zone.requester; }
  // A following grid car may join the current direction until opposing traffic is waiting.
  function followsOwner(zone, car) {
    const leader = zone.owner || zone.requester;
    if (!leader || zone.retreatTargets || zone.axis !== car.axis || zone.road !== car.road || leader.direction !== car.direction) return false;
    if ((car.along - leader.along) * car.direction > 0) return true;
    if (!zone.owner) return false;
    if (zone.requester && zone.requester.direction !== car.direction) return false;
    for (const waiting of zone.queue.keys()) if (waiting.direction !== car.direction) return false;
    return true;
  }
  function blocksGrid(car, bounds) {
    return zones.some((zone) => {
      const box = zone.interchangeBox || zone.box;
      return reserved(zone) && zone.interchange !== car && !followsOwner(zone, car) && !overlap(car.obstacle, box, 0.1) && overlap(bounds, box, 0.1);
    });
  }
  function gridReservations(car) { return zones.filter((zone) => reserved(zone) && zone.interchange !== car && !followsOwner(zone, car) && !overlap(car.obstacle, zone.interchangeBox || zone.box, 0.1)).map((zone) => zone.interchangeBox || zone.box); }
  function gridClear(zone, car) {
    const margin = zone.wait >= 8 ? 0 : 15;
    // Parked and controlled cars still block the sampled vehicle path; they need not lock an entire road.
    return !vehicles.some((other) => other !== car && other.axis !== 'arterial' && !other.parked && overlap(zone.box, other.obstacle, margin));
  }
  function update(car, delta, player, camera, pedestrians, external, fadeAt, frame) {
    let nearest = Infinity;
    for (const zone of zones) {
      const lo = zone.interchangeBox?.minX ?? zone.lo, hi = zone.interchangeBox?.maxX ?? zone.hi;
      const distance = (car.direction > 0 ? lo - car.along : car.along - hi);
      if (distance > 24 || distance < -(hi - lo) - 5) continue;
      if (!zone.members.has(car) && !zone.queue.has(car)) zone.queue.set(car, time);
      if (!zone.interchange && !zone.owner && zone.requester === car && zone.cooldown === 0 && gridClear(zone, car)) {
        zone.owner = car;
        zone.members.add(car);
        zone.admitUntil = time + 3;
        zone.requester = null;
        zone.queue.delete(car);
        zone.wait = 0;
      }
      if (zone.owner && !zone.retreatTargets && zone.owner.direction === car.direction && time <= zone.admitUntil && !zone.members.has(car)) {
        zone.members.add(car);
        zone.queue.delete(car);
      }
      // Leave room for the vehicle's projected nose outside the reservation boundary.
      if (!zone.members.has(car)) nearest = Math.min(nearest, Math.max(0, distance - 10));
    }
    const current = arterialPose(car.along, car.direction, car.size);
    const search = { minX: current.x - 31, maxX: current.x + 31, minZ: current.z - 31, maxZ: current.z + 31 };
    const candidates = vehicles.filter((other) => other !== car && overlap(search, other.obstacle)).map((other) => other.obstacle)
      .concat(external.filter((box) => overlap(search, box)), pedestrians.filter((box) => overlap(search, box)), fixedAt(current.x, current.z, 31).filter((box) => overlap(search, box)));
    const retreat = zones.find((zone) => zone.retreatTargets && zone.members.has(car));
    if (retreat) {
      // Reverse along the same path only while its swept collision envelope is clear.
      if (!car.retreating) { car.retreating = true; car.travelSpeed = 0; }
      const remaining = (car.along - retreat.retreatTargets.get(car)) * car.direction;
      if (remaining <= 0) { car.travelSpeed = 0; return; }
      let distance = 0;
      for (; distance <= 10; distance += 1) {
        const pose = arterialPose(car.along - car.direction * distance, car.direction, car.size);
        if (candidates.some((box) => overlap(pose.bounds, box, 0.9)) || player.y <= 5 && near(pose.bounds, player, 0.8)) break;
      }
      const target = Math.min(3, Math.sqrt(2 * BRAKING * Math.max(0, distance - 1)));
      car.travelSpeed = Math.min(target, car.travelSpeed + ACCELERATION * delta);
      const next = car.along - car.direction * Math.min(remaining, car.travelSpeed * delta);
      const pose = arterialPose(next, car.direction, car.size);
      if (candidates.some((box) => overlap(pose.bounds, box, 0.9)) || player.y <= 5 && near(pose.bounds, player, 0.8)) { car.travelSpeed = 0; return; }
      car.along = next;
      Object.assign(car.obstacle, pose.bounds);
      return;
    }
    if (car.retreating) { car.retreating = false; car.travelSpeed = 0; }
    for (let distance = 0; distance <= 26 && distance < nearest; distance += 1) {
      const pose = arterialPose(car.along + car.direction * distance, car.direction, car.size);
      if (candidates.some((box) => overlap(pose.bounds, box, 0.9)) || player.y <= 5 && near(pose.bounds, player, 0.8)) { nearest = distance; break; }
    }
    const target = Math.min(car.speed, Math.sqrt(2 * BRAKING * Math.max(0, nearest - 1)));
    car.travelSpeed = Math.min(target, car.travelSpeed + ACCELERATION * delta);
    let next = car.along + car.direction * car.travelSpeed * delta;
    const wrapping = car.wrapPending || next < first || next > last;
    if (wrapping) {
      car.wrapPending = true;
      next = car.direction > 0 ? first : last;
      const targetPose = arterialPose(next, car.direction, car.size);
      const blocked = near(car.obstacle, player, WRAP_DISTANCE) || near(targetPose.bounds, player, WRAP_DISTANCE) ||
        near(car.obstacle, camera.position, WRAP_DISTANCE) || near(targetPose.bounds, camera.position, WRAP_DISTANCE) ||
        vehicles.some((other) => other !== car && overlap(targetPose.bounds, other.obstacle, 2)) ||
        external.some((box) => overlap(targetPose.bounds, box, 2)) || pedestrians.some((box) => overlap(targetPose.bounds, box, 2)) ||
        fixedAt(targetPose.x, targetPose.z).some((box) => overlap(targetPose.bounds, box, 1));
      if (blocked) { car.travelSpeed = 0; return; }
      if (fadeAt(car.obstacle) > 0 && car.wrapOpacity > 0) {
        car.wrapOpacity = Math.max(0, car.wrapOpacity - delta / 2);
        if (car.wrapOpacity === 0) car.wrapHiddenFrame = frame + 1;
        car.travelSpeed = 0;
        return;
      }
      if (car.wrapHiddenFrame > frame) { car.travelSpeed = 0; return; }
      if (fadeAt(targetPose.bounds) > 0) car.wrapOpacity = 0;
      car.wrapPending = false;
      car.wrapHiddenFrame = 0;
      release(car);
    } else if (near(car.obstacle, player, WRAP_DISTANCE) || near(car.obstacle, camera.position, WRAP_DISTANCE)) car.wrapOpacity = 1;
    else car.wrapOpacity = Math.min(1, car.wrapOpacity + delta / 2);
    const pose = arterialPose(next, car.direction, car.size);
    if (!wrapping && (candidates.some((box) => overlap(pose.bounds, box, 0.9)) || player.y <= 5 && near(pose.bounds, player, 0.8))) { car.travelSpeed = 0; return; }
    car.along = next;
    Object.assign(car.obstacle, pose.bounds);
  }
  return { cars, update, tick, release, reserveInterchange, blocksGrid, gridReservations };
}
