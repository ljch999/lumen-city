import * as THREE from 'three';
import { AETHER_MARKET, aetherMarketArea } from './aether-market.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const DISPLAY = { x: 0, z: 0, width: 2.6, depth: 2.2 };
const CHECKOUT = { x: -6.5, z: 5.05, width: 4.7, depth: 1.6 };

function near(position, fixture) {
  if (Math.abs(position.y - PLAYER_EYE_HEIGHT) >= 0.8) return false;
  const x = AETHER_MARKET.x - position.x, z = AETHER_MARKET.z - position.z;
  const dx = Math.max(0, Math.abs(x - fixture.x) - fixture.width / 2);
  const dz = Math.max(0, Math.abs(z - fixture.z) - fixture.depth / 2);
  return Math.hypot(dx, dz) < 1.3;
}

export const nearAetherDisplay = (position) => near(position, DISPLAY);
export const nearAetherCheckout = (position) => near(position, CHECKOUT);

export function createAetherShopping(featured) {
  const carried = new THREE.Group();
  carried.name = 'Aether shopping item';
  carried.position.set(0.48, 0.62, 0.3);
  const product = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.34, 0.32), featured.material);
  product.name = 'Aether selected grocery';
  carried.add(product);
  const bag = new THREE.Group();
  bag.name = 'Aether shopping bag';
  const paper = new THREE.MeshStandardMaterial({ color: 0xc8af7c, roughness: 0.9 });
  const ink = new THREE.MeshStandardMaterial({ color: 0x315b4f, roughness: 0.75 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.18), paper);
  bag.add(body);
  for (const z of [-0.093, 0.093]) {
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.11, 0.006), ink);
    label.position.set(0, -0.01, z); bag.add(label);
  }
  for (const z of [-0.055, 0.055]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.012, 6, 16, Math.PI), ink);
    handle.position.set(0, 0.19, z); bag.add(handle);
  }
  carried.add(bag);
  let phase = 'empty', mode = 'walk';

  function refresh() {
    featured.visible = phase !== 'selected';
    carried.visible = mode === 'walk' && phase !== 'empty';
    product.visible = phase === 'selected';
    bag.visible = phase === 'paid';
  }
  refresh();
  return {
    carried,
    interact(position) {
      if (nearAetherDisplay(position)) phase = phase === 'selected' ? 'empty' : 'selected';
      else if (nearAetherCheckout(position) && phase === 'selected') phase = 'paid';
      refresh();
    },
    hint(position) {
      if (nearAetherDisplay(position)) return phase === 'selected' ? '已选商品 · 前往收银台结账，或按 E 放回' : '精选展台 · 按 E / 互动挑选商品';
      if (nearAetherCheckout(position)) return phase === 'selected' ? '收银台 · 按 E / 互动完成模拟结账' : phase === 'paid' ? '已完成模拟结账 · 商品装入购物袋' : '收银台 · 先到中央展台挑选商品';
      if (phase === 'selected' && Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 && aetherMarketArea(AETHER_MARKET.x - position.x, AETHER_MARKET.z - position.z)) return '已选商品 · 请到收银台模拟结账';
      return '';
    },
    update(playerMode) { mode = playerMode; refresh(); },
  };
}
