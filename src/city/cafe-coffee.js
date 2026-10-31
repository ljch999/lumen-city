import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const COUNTER = { x: -5.3, z: -4.2 };
const TABLE = { x: 3.5, z: 0 };

export function createCafeCoffee(site) {
  const group = new THREE.Group();
  group.name = 'Aura cafe coffee station';
  group.position.set(site.x, 0, site.z);
  group.rotation.y = site.rotation;
  group.scale.set(site.scaleX, site.scaleY, site.scaleZ);
  const dark = new THREE.MeshStandardMaterial({ color: 0x283d39, roughness: 0.5, metalness: 0.42 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb3c4ba, roughness: 0.32, metalness: 0.75 });
  const black = new THREE.MeshStandardMaterial({ color: 0x182421, roughness: 0.48 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xeee4d0, roughness: 0.85 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x987356, roughness: 0.9 });
  const coffee = new THREE.MeshStandardMaterial({ color: 0x633e29, roughness: 0.35 });
  const light = new THREE.MeshBasicMaterial({ color: 0xa9f0d5 });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffce8b });
  const mesh = (parent, geometry, material, x, y, z) => {
    const result = new THREE.Mesh(geometry, material);
    result.position.set(x, y, z);
    parent.add(result);
    return result;
  };
  const box = (parent, material, x, y, z, w, h, d) => mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cylinder = (parent, material, x, y, z, top, bottom, h) => mesh(parent, new THREE.CylinderGeometry(top, bottom, h, 20), material, x, y, z);

  // A complete counter-top machine: cabinet, rails, display, two heads and a steam wand.
  box(group, dark, -5.3, 1.62, -6.06, 1.65, 0.86, 0.67);
  box(group, metal, -5.3, 2.07, -6.06, 1.72, 0.06, 0.72);
  for (const x of [-6.1, -4.5]) box(group, metal, x, 1.63, -5.71, 0.05, 0.82, 0.05);
  box(group, black, -5.3, 1.79, -5.708, 1.44, 0.27, 0.025);
  box(group, light, -5.3, 1.81, -5.69, 0.47, 0.12, 0.018);
  for (const x of [-5.84, -5.7, -4.9, -4.76]) cylinder(group, warm, x, 1.8, -5.68, 0.027, 0.027, 0.015).rotation.x = Math.PI / 2;
  box(group, metal, -5.3, 1.17, -5.53, 1.48, 0.06, 0.44);
  for (const x of [-5.8, -5.55, -5.3, -5.05, -4.8]) box(group, black, x, 1.205, -5.53, 0.035, 0.008, 0.32);
  for (const x of [-5.62, -4.98]) {
    box(group, metal, x, 1.65, -5.61, 0.26, 0.11, 0.27);
    cylinder(group, metal, x, 1.56, -5.52, 0.09, 0.07, 0.14);
    box(group, black, x + 0.15, 1.59, -5.49, 0.28, 0.055, 0.065);
  }
  box(group, metal, -4.62, 1.44, -5.51, 0.045, 0.42, 0.045);
  cylinder(group, black, -4.62, 1.21, -5.51, 0.055, 0.055, 0.08);

  function makeCup(lid) {
    const result = new THREE.Group();
    cylinder(result, paper, 0, 0.105, 0, 0.11, 0.075, 0.21);
    cylinder(result, sleeve, 0, 0.1, 0, 0.104, 0.09, 0.09);
    if (lid) cylinder(result, black, 0, 0.218, 0, 0.113, 0.113, 0.025);
    else cylinder(result, coffee, 0, 0.205, 0, 0.098, 0.098, 0.006);
    return result;
  }
  const stationCup = makeCup(false);
  stationCup.name = 'Aura cafe brewing cup';
  stationCup.position.set(-5.62, 1.21, -5.5);
  group.add(stationCup);
  const stream = cylinder(group, coffee, -5.62, 1.455, -5.5, 0.009, 0.009, 0.07);
  stream.name = 'Aura cafe espresso stream';
  const counterMark = mesh(group, new THREE.RingGeometry(0.46, 0.51, 32).rotateX(-Math.PI / 2), light, COUNTER.x, 0.04, COUNTER.z);
  counterMark.name = 'Aura cafe order marker';
  const tableMark = mesh(group, new THREE.RingGeometry(0.46, 0.51, 32).rotateX(-Math.PI / 2), warm, TABLE.x, 0.04, TABLE.z);
  tableMark.name = 'Aura cafe table marker';
  const cup = makeCup(true);
  cup.name = 'Aura cafe takeaway cup';
  cup.position.set(-0.38, 0.87, -0.1);
  cup.visible = false;

  const direction = site.rotation === 0 ? 1 : -1;
  let phase = 'idle', elapsed = 0, finished = 0, previousPosition = null;
  let wasAtCounter = false, wasAtTable = false, waitingAtCounter = false;
  function distance(position, target) {
    const x = direction * (position.x - site.x) / site.scaleX;
    const z = direction * (position.z - site.z) / site.scaleZ;
    return Math.hypot(x - target.x, z - target.z);
  }
  function onFloor(position) {
    return Math.abs(position.y / site.scaleY - PLAYER_EYE_HEIGHT) < 0.8;
  }
  function refresh(mode) {
    stationCup.visible = phase === 'brewing' || phase === 'ready';
    stream.visible = phase === 'brewing';
    counterMark.visible = phase !== 'carrying';
    tableMark.visible = phase === 'carrying';
    cup.visible = phase === 'carrying' && mode === 'walk';
  }
  refresh('walk');
  return {
    group, cup,
    hint(position) {
      if (!onFloor(position)) return '';
      if (finished > 0 && distance(position, TABLE) < 2) return '咖啡已饮用 · 可以回柜台再制作一杯';
      if (phase === 'carrying') return '已领取咖啡 · 走到桌旁的金色标记饮用';
      if (distance(position, COUNTER) > 2.3) return '';
      if (phase === 'brewing') return `咖啡正在制作 ${Math.round(elapsed / 8 * 100)}% · 稍候领取`;
      if (phase === 'ready') return '咖啡已做好 · 步行进入柜台标记领取';
      return '曙光咖啡馆 · 步行进入柜台标记制作咖啡';
    },
    update(delta, position, visible, walking, mode) {
      group.visible = visible;
      finished = Math.max(0, finished - delta);
      const atCounter = visible && onFloor(position) && distance(position, COUNTER) < 0.65;
      const atTable = visible && onFloor(position) && distance(position, TABLE) < 0.65;
      const moved = previousPosition ? Math.hypot(position.x - previousPosition.x, position.z - previousPosition.z) : 0;
      const stepped = walking && moved > 0.001 && moved <= delta * 10 + 0.05;
      if (!walking || !atCounter) waitingAtCounter = false;
      if (stepped && atCounter && !wasAtCounter) waitingAtCounter = true;
      if (phase === 'idle' && stepped && atCounter && !wasAtCounter) {
        phase = 'brewing'; elapsed = 0; finished = 0;
      } else if (phase === 'ready' && stepped && atCounter && !wasAtCounter) {
        phase = 'carrying';
      } else if (phase === 'carrying' && stepped && atTable && !wasAtTable) {
        phase = 'idle'; finished = 4;
      }
      if (phase === 'brewing') {
        elapsed = Math.min(8, elapsed + delta);
        if (elapsed === 8) phase = waitingAtCounter ? 'carrying' : 'ready';
      }
      wasAtCounter = walking && atCounter;
      wasAtTable = walking && atTable;
      previousPosition = walking ? { x: position.x, z: position.z } : null;
      refresh(mode);
    },
  };
}
