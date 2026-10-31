import * as THREE from 'three';
import { ACCESS_CENTER, ACCESS_NAVIGATION_ROUTES } from './access-center.js';
import { SWITCH_PAVILION } from './switch-rail-pavilion.js';
import { PLUVIA_CENTER, PLUVIA_NAVIGATION_ROUTES } from './pluvia-flood-center.js';

export const ACCESS_STREET_GUIDES = [{ x: 29, z: 821.1 }, { x: 60, z: 821.1 }];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  dark: new THREE.MeshStandardMaterial({ color: 0x172d34, metalness: 0.35, roughness: 0.56 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x314e53, metalness: 0.62, roughness: 0.43 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb0c4bd, metalness: 0.67, roughness: 0.34 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x294d56, metalness: 0.4, roughness: 0.35 }),
};

function mapTexture(position) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('场馆街区导览无法创建画布');
  ctx.fillStyle = '#122e36'; ctx.fillRect(0, 0, 768, 1024);
  ctx.fillStyle = '#78dfcf'; ctx.fillRect(35, 42, 9, 105);
  ctx.fillStyle = '#f1f8ee'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('滨海场馆导览', 62, 92);
  ctx.fillStyle = '#a6c9c2'; ctx.font = '25px sans-serif'; ctx.fillText('COASTAL EXHIBITS', 64, 135);
  ctx.fillStyle = '#1d4249'; ctx.fillRect(34, 174, 700, 666);
  const x = (value) => 70 + (value - 10) * 9;
  const z = (value) => 200 + (value - 776) * 9.8;
  ctx.fillStyle = '#617e80'; ctx.fillRect(x(10), z(802), x(80) - x(10), z(818) - z(802));
  ctx.fillRect(x(37), z(776), x(53) - x(37), z(841) - z(776));
  ctx.fillStyle = '#e0ebd9';
  for (let i = 0; i < 8; i += 1) ctx.fillRect(x(49.4), z(802.3 + i * 1.9), x(51.6) - x(49.4), 7);
  for (let i = 0; i < 8; i += 1) ctx.fillRect(x(37.3 + i * 1.9), z(817.4), 7, z(819.6) - z(817.4));
  for (const [site, label, subtitle] of [[ACCESS_CENTER, 'ACCESS', '无障碍导览'], [SWITCH_PAVILION, 'SWITCH', '轨道体验馆'], [PLUVIA_CENTER, 'PLUVIA', '防涝体验馆']]) {
    ctx.fillStyle = '#294f51'; ctx.fillRect(x(site.x - 9.2), z(site.z - 9.2), 18.4 * 9, 18.4 * 9.8);
    ctx.strokeStyle = '#8cb3a9'; ctx.lineWidth = 3; ctx.strokeRect(x(site.x - 9.2), z(site.z - 9.2), 18.4 * 9, 18.4 * 9.8);
    ctx.fillStyle = '#f1f8ee'; ctx.font = 'bold 25px sans-serif'; ctx.fillText(label, x(site.x - 8), z(site.z - 5));
    ctx.fillStyle = '#c6dcd0'; ctx.font = '20px sans-serif'; ctx.fillText(subtitle, x(site.x - 8), z(site.z - 2));
  }
  ctx.strokeStyle = '#85ecd2'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  for (const route of [ACCESS_NAVIGATION_ROUTES[0], PLUVIA_NAVIGATION_ROUTES[0]]) {
    ctx.beginPath(); route.forEach((point, index) => index ? ctx.lineTo(x(point.x), z(point.z)) : ctx.moveTo(x(point.x), z(point.z))); ctx.stroke();
  }
  ctx.fillStyle = '#ffb879'; ctx.beginPath(); ctx.arc(x(position.x), z(position.z), 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7f5da'; ctx.font = 'bold 27px sans-serif'; ctx.fillText('N ↑', 635, 215);
  ctx.fillStyle = '#ffb879'; ctx.beginPath(); ctx.arc(61, 895, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e5f5e8'; ctx.font = 'bold 29px sans-serif'; ctx.fillText('你在这里  /  YOU ARE HERE', 82, 905);
  ctx.fillStyle = '#b7d8cc'; ctx.font = '25px sans-serif'; ctx.fillText('请沿标线过街  ·  USE MARKED CROSSING', 48, 960);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function box(parent, material, name, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
}

export function createAccessStreetWayfinding() {
  const group = new THREE.Group(), colliders = [], lights = [];
  group.name = 'ACCESS SWITCH street wayfinding';
  const glow = new THREE.MeshStandardMaterial({ color: 0xd8fff3, emissive: 0x76e1cc, emissiveIntensity: 0.1, roughness: 0.4 });
  for (const [index, site] of ACCESS_STREET_GUIDES.entries()) {
    const guide = new THREE.Group(); guide.name = `ACCESS street guide ${index + 1}`; guide.position.set(site.x, 0, site.z); group.add(guide);
    box(guide, materials.dark, 'guide footing', 0, 0.055, 0, 0.8, 0.11, 0.48);
    box(guide, materials.metal, 'guide footing plate', 0, 0.11, 0, 0.58, 0.04, 0.36);
    for (const dx of [-0.27, 0.27]) for (const dz of [-0.15, 0.15]) box(guide, materials.dark, 'guide bolt', dx, 0.137, dz, 0.06, 0.014, 0.06);
    box(guide, materials.frame, 'guide support', 0, 0.50, 0, 0.36, 0.76, 0.30);
    box(guide, materials.dark, 'guide housing', 0, 1.67, 0, 1.34, 1.58, 0.22);
    box(guide, materials.frame, 'guide screen frame', 0, 1.67, 0, 1.27, 1.51, 0.24);
    const screen = new THREE.MeshBasicMaterial({ map: mapTexture(site) });
    for (const side of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.44), screen);
      face.name = 'guide map face'; face.position.set(0, 1.67, side * 0.123); face.rotation.y = side < 0 ? Math.PI : 0; guide.add(face);
      box(guide, glow, 'guide light strip', 0, 2.395, side * 0.125, 1.14, 0.022, 0.02);
    }
    box(guide, materials.frame, 'guide solar canopy', 0, 2.51, 0, 1.52, 0.10, 0.58);
    box(guide, materials.solar, 'guide solar cell', 0, 2.568, 0, 1.35, 0.016, 0.48);
    for (const dx of [-0.44, 0, 0.44]) box(guide, materials.metal, 'guide solar divider', dx, 2.58, 0, 0.014, 0.006, 0.45);
    const light = new THREE.PointLight(0xa4f5df, 0, 5, 2); light.position.set(0, 2.35, 0); guide.add(light); lights.push(light);
    colliders.push({ minX: site.x - 0.76, maxX: site.x + 0.76, minZ: site.z - 0.29, maxZ: site.z + 0.29,
      kind: 'street-information', cameraMaxY: 2.59, flightMaxY: 2.59, walkMaxY: 2.59, flightSweep: true });
  }
  return { group, colliders, update(night) { glow.emissiveIntensity = 0.1 + night * 0.9; for (const light of lights) light.intensity = night * 6; } };
}
