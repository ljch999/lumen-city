import * as THREE from 'three';
import { GRAIN_CANTEEN, GRAIN_NAVIGATION_ROUTES } from './grain-canteen.js';
import { HOVER_DELIVERY } from './hover-delivery.js';

export const NEIGHBORHOOD_GUIDES = [
  { x: 349, z: 799.8 },
  { x: 348.8, z: 820.4 },
];
export const NEIGHBORHOOD_BENCH = { x: 331.5, z: 799.4 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  frame: new THREE.MeshStandardMaterial({ color: 0x314e53, metalness: 0.62, roughness: 0.43 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x172d34, metalness: 0.35, roughness: 0.56 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb0c4bd, metalness: 0.67, roughness: 0.34 }),
  timber: new THREE.MeshStandardMaterial({ color: 0xb38862, roughness: 0.77 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x294d56, metalness: 0.4, roughness: 0.35 }),
};

function mapTexture(position) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('滨海街区导览无法创建画布');
  ctx.fillStyle = '#122e36'; ctx.fillRect(0, 0, 768, 1024);
  ctx.fillStyle = '#78dfcf'; ctx.fillRect(35, 42, 9, 105);
  ctx.fillStyle = '#f1f8ee'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('滨海生活区', 62, 92);
  ctx.fillStyle = '#a6c9c2'; ctx.font = '25px sans-serif'; ctx.fillText('COASTAL NEIGHBORHOOD', 64, 135);
  ctx.fillStyle = '#1d4249'; ctx.fillRect(34, 174, 700, 666);
  const x = (value) => 68 + (value - 319) * 15.8;
  const z = (value) => 209 + (value - 770) * 7.7;
  ctx.fillStyle = '#617e80'; ctx.fillRect(x(319), z(805), x(361) - x(319), z(815) - z(805));
  ctx.fillRect(x(355), z(770), x(361) - x(355), z(846) - z(770));
  ctx.fillStyle = '#e0ebd9';
  for (let i = 0; i < 5; i += 1) ctx.fillRect(x(353.8), z(805.4 + i * 1.85), x(355.2)-x(353.8), 7);
  for (const [site,label,subtitle] of [[HOVER_DELIVERY,'HOVER','配送展示站'],[GRAIN_CANTEEN,'GRAIN','社区食堂']]) {
    const left=site.x-9.2, right=site.x+9.2, top=site.z-9.2, bottom=site.z+9.2;
    ctx.fillStyle = '#294f51'; ctx.fillRect(x(left), z(top), x(right)-x(left), z(bottom)-z(top));
    ctx.strokeStyle = '#8cb3a9'; ctx.lineWidth = 3; ctx.strokeRect(x(left), z(top), x(right)-x(left), z(bottom)-z(top));
    ctx.fillStyle = '#f1f8ee'; ctx.font = 'bold 31px sans-serif'; ctx.fillText(label, x(left)+27, z(top)+52);
    ctx.fillStyle = '#c6dcd0'; ctx.font = '25px sans-serif'; ctx.fillText(subtitle, x(left)+27, z(top)+91);
  }
  const path = GRAIN_NAVIGATION_ROUTES[1].map(({x,z})=>[x,z]);
  ctx.strokeStyle = '#85ecd2'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.beginPath();
  path.forEach(([px,pz],index) => index ? ctx.lineTo(x(px),z(pz)) : ctx.moveTo(x(px),z(pz))); ctx.stroke();
  for (const [px,pz] of [path[0],path.at(-1)]) {
    ctx.fillStyle = '#f5f6d4'; ctx.beginPath(); ctx.arc(x(px),z(pz),9,0,Math.PI*2); ctx.fill();
  }
  ctx.fillStyle = '#ffb879'; ctx.beginPath(); ctx.arc(x(position.x),z(position.z),12,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#f7f5da'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('N ↑', 625, 220);
  ctx.fillStyle = '#ffb879'; ctx.beginPath(); ctx.arc(61, 895, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e5f5e8'; ctx.font = 'bold 29px sans-serif'; ctx.fillText('你在这里  /  YOU ARE HERE', 82, 905);
  ctx.fillStyle = '#b7d8cc'; ctx.font = '25px sans-serif'; ctx.fillText('请沿标线过街  ·  USE MARKED CROSSING', 48, 960);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function box(parent, material, x, y, z, w, h, d, name) {
  const mesh = new THREE.Mesh(BOX, material); mesh.position.set(x,y,z); mesh.scale.set(w,h,d);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh); return mesh;
}

export function createNeighborhoodWayfinding() {
  const group = new THREE.Group(), colliders = [], lights = [];
  group.name = 'Coastal neighborhood wayfinding';
  const glow = new THREE.MeshStandardMaterial({ color: 0xd8fff3, emissive: 0x76e1cc, emissiveIntensity: 0.1, roughness: 0.4 });
  for (const [index, site] of NEIGHBORHOOD_GUIDES.entries()) {
    const guide = new THREE.Group(); guide.name = `Coastal guide ${index + 1}`; guide.position.set(site.x, 0, site.z); group.add(guide);
    box(guide, materials.dark, 0, 0.055, 0, 0.8, 0.11, 0.48);
    box(guide, materials.metal, 0, 0.11, 0, 0.58, 0.04, 0.36);
    for (const dx of [-0.27,0.27]) for (const dz of [-0.15,0.15]) box(guide, materials.dark, dx, 0.137, dz, 0.06, 0.014, 0.06);
    box(guide, materials.frame, 0, 0.50, 0, 0.36, 0.76, 0.30);
    box(guide, materials.dark, 0, 1.67, 0, 1.34, 1.58, 0.22);
    box(guide, materials.frame, 0, 1.67, 0, 1.27, 1.51, 0.24);
    const screen = new THREE.MeshBasicMaterial({ map: mapTexture(site) });
    for (const side of [-1,1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.14,1.44), screen);
      face.name = `Coastal guide ${index + 1} face`; face.position.set(0,1.67,side*0.123);
      face.rotation.y = side < 0 ? Math.PI : 0; guide.add(face);
      box(guide, glow, 0, 2.395, side*0.125, 1.14, 0.022, 0.02);
    }
    box(guide, materials.frame, 0, 2.51, 0, 1.52, 0.10, 0.58);
    box(guide, materials.solar, 0, 2.568, 0, 1.35, 0.016, 0.48);
    for (const dx of [-0.44,0,0.44]) box(guide, materials.metal, dx, 2.58, 0, 0.014, 0.006, 0.45);
    const light = new THREE.PointLight(0xa4f5df,0,5,2); light.position.set(0,2.35,0); guide.add(light); lights.push(light);
    colliders.push({minX:site.x-0.76,maxX:site.x+0.76,minZ:site.z-0.29,maxZ:site.z+0.29,
      kind:'street-information',cameraMaxY:2.59,flightMaxY:2.59,walkMaxY:2.59,flightSweep:true});
  }
  const bench = new THREE.Group(); bench.name = 'Coastal neighborhood bench'; bench.position.set(NEIGHBORHOOD_BENCH.x,0,NEIGHBORHOOD_BENCH.z); group.add(bench);
  for (const dx of [-1.02,1.02]) {
    box(bench, materials.dark, dx, 0.035, 0, 0.3, 0.07, 0.78);
    box(bench, materials.frame, dx, 0.26, 0, 0.10, 0.45, 0.56);
    box(bench, materials.frame, dx, 0.72, -0.34, 0.10, 0.8, 0.10);
    box(bench, materials.metal, dx, 0.70, 0, 0.07, 0.06, 0.68);
  }
  for (const dz of [-0.27,-0.09,0.09,0.27]) box(bench, materials.timber, 0, 0.52, dz, 2.52, 0.10, 0.14);
  for (const y of [0.72,0.9]) box(bench, materials.timber, 0, y, -0.34, 2.52, 0.12, 0.10);
  colliders.push({minX:NEIGHBORHOOD_BENCH.x-1.27,maxX:NEIGHBORHOOD_BENCH.x+1.27,
    minZ:NEIGHBORHOOD_BENCH.z-0.40,maxZ:NEIGHBORHOOD_BENCH.z+0.40,
    kind:'prop',cameraMaxY:1.12,flightMaxY:1.12,walkMaxY:1.12,flightSweep:true});
  return { group, colliders, update(night) { glow.emissiveIntensity = 0.1 + night * 0.9; for (const light of lights) light.intensity = night * 6; } };
}
