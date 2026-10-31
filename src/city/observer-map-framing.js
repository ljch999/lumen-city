import * as THREE from 'three';
import { findWalkablePosition, isWalkable, PLAYER_RADIUS } from './navigation.js';

const SEARCH_DISTANCE = 64;
const VIEW_ANGLES = [0, -10, 10, -20, 20, -25, 25, -30, 30].map(THREE.MathUtils.degToRad);

function distanceToBox(x, z, box) {
  return Math.hypot(Math.max(box.minX - x, 0, x - box.maxX), Math.max(box.minZ - z, 0, z - box.maxZ));
}

export function findObserverMapPosition(x, z, { camera, city, yaw, pitch, groundAt, obstaclesAt }) {
  const heightAt = (px, pz) => Math.max((groundAt(px, pz) ?? 0) + 0.3, camera.position.y);
  const nearbyAt = (px, pz) => obstaclesAt(px, pz).concat(city.cameraSlabs ?? []);
  const bottom = (box) => box.cameraMinY ?? box.minY ?? -100000;
  const top = (box) => box.cameraMaxY ?? box.flightMaxY ?? box.maxY ?? 100000;
  const solidAt = (px, pz) => {
    const y = heightAt(px, pz);
    return nearbyAt(px, pz).filter((box) => y + 0.1 >= bottom(box) && y - 0.1 <= top(box));
  };
  const selected = solidAt(x, z).filter((box) => !isWalkable(x, z, [box], city.limit));
  if (!selected.length) return { x, y: heightAt(x, z), z };
  const framingDistance = selected.some((box) => !Number.isFinite(box.cameraMaxY ?? box.flightMaxY ?? box.maxY)) ? 15 : SEARCH_DISTANCE;

  const inverse = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).invert();
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const viewDirection = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const ray = new THREE.Ray(), bounds = new THREE.Box3(), hit = new THREE.Vector3(), relative = new THREE.Vector3();
  const targetY = heightAt(x, z);
  function nearestHit(origin, direction, distance, boxes) {
    ray.set(origin, direction);
    let nearest = Infinity;
    for (const box of boxes) {
      bounds.min.set(box.minX, bottom(box), box.minZ);
      bounds.max.set(box.maxX, top(box), box.maxZ);
      if (ray.intersectBox(bounds, hit)) nearest = Math.min(nearest, hit.distanceTo(origin));
    }
    return nearest <= distance ? nearest : Infinity;
  }
  function boxesAlong(origin, direction, distance) {
    const boxes = new Set(city.cameraSlabs ?? []);
    const steps = Math.max(1, Math.ceil(distance / 20));
    for (let i = 0; i <= steps; i += 1) {
      const along = distance * i / steps;
      for (const box of obstaclesAt(origin.x + direction.x * along, origin.z + direction.z * along)) boxes.add(box);
    }
    return boxes;
  }
  function framed(px, pz, gap) {
    if (Math.abs(px) > city.limit || Math.abs(pz) > city.limit) return null;
    if (selected.some((box) => distanceToBox(px, pz, box) < gap)) return null;
    if (solidAt(px, pz).some((box) => distanceToBox(px, pz, box) < 1.5)) return null;
    const origin = new THREE.Vector3(px, heightAt(px, pz), pz);
    relative.set(x - px, targetY - origin.y, z - pz).applyQuaternion(inverse);
    if (relative.z >= 0 || Math.abs(relative.x) > -relative.z * verticalTangent * camera.aspect || Math.abs(relative.y) > -relative.z * verticalTangent) return null;
    const toTarget = new THREE.Vector3(x - px, targetY - origin.y, z - pz);
    const distance = toTarget.length(); toTarget.normalize();
    const targetHit = nearestHit(origin, toTarget, distance, selected);
    const otherHit = nearestHit(origin, toTarget, distance, boxesAlong(origin, toTarget, distance));
    if (!Number.isFinite(targetHit) || otherHit < targetHit - 0.3) return null;
    const foreground = Math.min(8, gap);
    if (Number.isFinite(nearestHit(origin, viewDirection, foreground, boxesAlong(origin, viewDirection, foreground)))) return null;
    return origin;
  }
  for (const gap of [12, 4]) for (let distance = 1; distance <= framingDistance; distance += 1) for (const angle of VIEW_ANGLES) {
    const point = framed(x + Math.sin(yaw + angle) * distance, z + Math.cos(yaw + angle) * distance, gap);
    if (point) return point;
  }
  const canUse = (px, pz) => {
    if (Math.abs(px) > city.limit || Math.abs(pz) > city.limit || Math.hypot(px - x, pz - z) > SEARCH_DISTANCE) return false;
    const y = heightAt(px, pz);
    return !selected.some((box) => y + 0.1 >= bottom(box) && y - 0.1 <= top(box) && distanceToBox(px, pz, box) < PLAYER_RADIUS);
  };
  const safe = findWalkablePosition(x, z, solidAt, city.limit, canUse);
  return safe ? { ...safe, y: heightAt(safe.x, safe.z) } : null;
}
