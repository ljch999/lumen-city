import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

// The library faces the street after a half turn; these are building-local coordinates.
const DESK_X = -4.3, DESK_Z = 7.55;

function makeBook() {
  const book = new THREE.Group();
  book.name = 'library borrowed city atlas';
  const cover = new THREE.MeshStandardMaterial({ color: 0x236b70, roughness: 0.75 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe2d7bf, roughness: 0.95 });
  const print = new THREE.MeshBasicMaterial({ color: 0xc6e7cf });
  const part = (material, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    book.add(mesh);
  };
  part(paper, 0, 0, 0, 0.27, 0.035, 0.37);
  part(cover, 0, 0.022, 0, 0.29, 0.009, 0.39);
  part(cover, 0, -0.022, 0, 0.29, 0.009, 0.39);
  part(cover, -0.14, 0, 0, 0.012, 0.05, 0.39);
  for (const z of [-0.11, -0.08, 0.10]) part(print, 0.01, 0.027, z, z === 0.10 ? 0.16 : 0.20, 0.001, 0.007);
  return book;
}

function stationScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('图书馆借还屏无法创建：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.22), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'library loan status';
  screen.position.set(DESK_X, 1.52, 7.681);
  function draw(borrowed) {
    context.fillStyle = '#173e45'; context.fillRect(0, 0, 512, 192);
    context.fillStyle = '#a3e7d6'; context.font = 'bold 30px sans-serif';
    context.fillText('LUMEN LIBRARY', 24, 45);
    context.fillStyle = '#f2f5df'; context.font = 'bold 42px sans-serif';
    context.fillText(borrowed ? 'PLEASE RETURN' : 'CITY ATLAS', 24, 105);
    context.fillStyle = '#a3e7d6'; context.font = '25px sans-serif';
    context.fillText(borrowed ? 'E / RETURN' : 'E / BORROW', 24, 157);
    texture.needsUpdate = true;
  }
  return { screen, draw };
}

export function createLibraryLoan(centerX, centerZ) {
  const group = new THREE.Group();
  group.name = 'library loan station details';
  group.position.set(centerX, 0, centerZ);
  group.rotation.y = Math.PI;
  const stationBook = makeBook();
  stationBook.name = 'library available city atlas';
  stationBook.position.set(DESK_X, 1.382, 7.84);
  group.add(stationBook);
  const { screen, draw } = stationScreen();
  group.add(screen);
  const steel = new THREE.MeshStandardMaterial({ color: 0x819997, metalness: 0.5, roughness: 0.45 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xa5f1d8 });
  for (const x of [DESK_X - 0.48, DESK_X + 0.48]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.50), steel);
    rail.position.set(x, 1.373, 7.82); group.add(rail);
  }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.025, 0.026), glow);
  lamp.position.set(DESK_X + 0.39, 1.39, 7.99); group.add(lamp);
  const book = makeBook();
  book.position.set(0.38, 0.87, -0.10);
  book.rotation.set(Math.PI / 2, 0, 0.15);
  book.visible = false;
  let borrowed = false;
  draw(borrowed);

  function nearby(player) {
    const x = centerX - player.x, z = centerZ - player.z;
    return Math.abs(player.y - PLAYER_EYE_HEIGHT) < 0.8 && Math.hypot(x - DESK_X, z - DESK_Z) < 1.7;
  }
  function interact(player) {
    if (!nearby(player)) return null;
    borrowed = !borrowed;
    stationBook.visible = !borrowed;
    book.visible = borrowed;
    draw(borrowed);
    return { message: borrowed ? '已借出《霓光城图鉴》 · 按 G / 图鉴阅读，返回借还机可归还' : '已归还《霓光城图鉴》' };
  }
  function hint(player) {
    if (!nearby(player)) return '';
    return borrowed ? '图书馆借还机 · 按 E / 互动归还图鉴' : '图书馆借还机 · 按 E / 互动借阅城市图鉴';
  }
  return {
    group, book, interact, hint,
    get borrowed() { return borrowed; },
    update(near, mode) { group.visible = near; book.visible = borrowed && mode === 'walk'; },
  };
}
