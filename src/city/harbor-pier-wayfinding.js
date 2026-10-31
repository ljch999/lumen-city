import * as THREE from 'three';
import { HARBOR_STATION } from './harbor-station.js';
import { DRIFT_NAVIGATION_ROUTES } from './drift-robotics.js';
import { COVE_NAVIGATION_ROUTES } from './cove-cafe.js';

export const HARBOR_PIER_ENTRY = { x: 450, z: 202.5, height: 0 };
export const HARBOR_PIER_LOOKOUT = { x: 535, z: 202.5, height: 0.16 };

export const HARBOR_PIER_AREAS = [
  { minX: 379.5, maxX: 385.5, minZ: 184, maxZ: 193.3 },
  { minX: 381, maxX: 441.5, minZ: 184, maxZ: 187 },
  { minX: 438.5, maxX: 441.5, minZ: 184, maxZ: 204 },
  { minX: 438.5, maxX: 537, minZ: 199.5, maxZ: 205.5 },
  { minX: 438.5, maxX: 441.5, minZ: 202, maxZ: 220.5 },
  { minX: 412, maxX: 441.5, minZ: 218.5, maxZ: 220.5 },
  { minX: 412, maxX: 415, minZ: 218.5, maxZ: 231.5 },
  { minX: 381.5, maxX: 417, minZ: 229.5, maxZ: 231.5 },
  { minX: 412, maxX: 417, minZ: 229.5, maxZ: 241.2 },
  { minX: 412, maxX: 415, minZ: 239.3, maxZ: 295.5 },
  { minX: 424, maxX: 441.5, minZ: 229.5, maxZ: 231.5 },
  { minX: 438.5, maxX: 441.5, minZ: 229.5, maxZ: 245.5 },
];

export const HARBOR_PIER_ROUTES = [[
  { x: HARBOR_STATION.entranceX, z: HARBOR_STATION.entranceZ, height: 0 }, { x: HARBOR_STATION.entranceX, z: 185.5, height: 0 },
  { x: 440, z: 185.5, height: 0 }, { x: 440, z: 202.5, height: 0 },
  HARBOR_PIER_ENTRY, { x: 452, z: 202.5, height: 0.16 }, HARBOR_PIER_LOOKOUT,
], [
  DRIFT_NAVIGATION_ROUTES[0][0], { x: 413.5, z: 230.5, height: 0 },
], [
  { x: 440, z: 202.5, height: 0 }, { x: 440, z: 219.5, height: 0 },
  { x: 413.5, z: 219.5, height: 0 }, { x: 413.5, z: 230.5, height: 0 },
  // The street-side palm occupies the straight sidewalk; go around it on the seaward side.
  { x: 415.8, z: 230.5, height: 0 }, { x: 415.8, z: 240.2, height: 0 },
  { x: 413.5, z: 240.2, height: 0 }, { x: 413.5, z: 295, height: 0 },
], [
  COVE_NAVIGATION_ROUTES[0][1], { x: 440, z: 230.5, height: 0 }, COVE_NAVIGATION_ROUTES[0].at(-1),
]];

function signTexture(title, detail) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海港码头导览牌无法绘制：${title}`);
  context.fillStyle = '#183d44'; context.fillRect(0, 0, 768, 256);
  context.fillStyle = '#86e2cd'; context.fillRect(24, 24, 9, 208);
  context.fillStyle = '#f0f6ec'; context.font = 'bold 64px sans-serif'; context.fillText(title, 57, 105);
  context.fillStyle = '#b8ded3'; context.font = '32px sans-serif'; context.fillText(detail, 59, 170);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

export function createHarborPierWayfinding() {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Harbor to pier wayfinding';
  const metal = new THREE.MeshStandardMaterial({ color: 0x446465, metalness: 0.45, roughness: 0.48 });
  const postGeometry = new THREE.CylinderGeometry(0.07, 0.08, 1, 12), panelGeometry = new THREE.BoxGeometry(1, 1, 1);
  for (const sign of [
    { x: 394.7, z: 188.4, angle: Math.PI, title: '← 观景码头', detail: 'PIER  /  海港站 HARBOR →', width: 2.8 },
    { x: 443, z: 199.5, angle: -Math.PI / 2, title: '↑ 观景码头', detail: 'PIER  /  COASTAL WALK', width: 2.6 },
  ]) {
    const post = new THREE.Mesh(postGeometry, metal); post.position.set(sign.x, 1.25, sign.z); post.scale.set(1, 2.5, 1); post.castShadow = true; group.add(post);
    const panel = new THREE.Mesh(panelGeometry, metal); panel.position.set(sign.x, 2.15, sign.z); panel.scale.set(sign.width, 0.8, 0.09); panel.rotation.y = sign.angle; group.add(panel);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(sign.width - 0.08, 0.72), new THREE.MeshBasicMaterial({ map: signTexture(sign.title, sign.detail) }));
    face.position.set(sign.x + Math.sin(sign.angle) * 0.05, 2.15, sign.z + Math.cos(sign.angle) * 0.05);
    face.rotation.y = sign.angle; group.add(face);
    const horizontal = Math.abs(Math.cos(sign.angle)) > 0.5;
    const halfX = horizontal ? sign.width / 2 : 0.09, halfZ = horizontal ? 0.09 : sign.width / 2;
    colliders.push({ minX: sign.x - halfX, maxX: sign.x + halfX, minZ: sign.z - halfZ, maxZ: sign.z + halfZ, kind: 'prop', cameraMaxY: 2.55, flightMaxY: 2.55, walkMaxY: 2.55 });
  }
  return { group, colliders };
}
