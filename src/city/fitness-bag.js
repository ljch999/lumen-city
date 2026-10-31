import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export function createFitnessBag(centerX, centerZ) {
  const group = new THREE.Group();
  group.name = 'fitness punching bag activity';
  group.position.set(centerX, 0, centerZ);
  const metal = new THREE.MeshStandardMaterial({ color: 0x91aaa4, roughness: 0.4, metalness: 0.68 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x754c46, roughness: 0.82 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0x91d8c4, roughness: 0.6, emissive: 0x245449, emissiveIntensity: 0.2 });
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.55), metal);
  mount.position.set(0, 4.77, -8.1);
  group.add(mount);

  const pivot = new THREE.Group();
  pivot.name = 'fitness bag pivot';
  pivot.position.set(0, 4.7, -8.1);
  group.add(pivot);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.14, 10), metal);
  chain.position.y = -1.07;
  pivot.add(chain);
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.2, 6, 20), leather);
  bag.name = 'fitness punching bag';
  bag.position.y = -3.06;
  bag.castShadow = true;
  pivot.add(bag);
  const bandGeometry = new THREE.TorusGeometry(0.321, 0.022, 6, 28);
  for (const y of [-3.47, -2.65]) {
    const band = new THREE.Mesh(bandGeometry, stripe);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    pivot.add(band);
  }
  const floorMark = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.49, 32).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x48bda6, emissive: 0x245e51, emissiveIntensity: 0.15, roughness: 0.75 }));
  floorMark.position.set(0, 0.05, -7.0);
  group.add(floorMark);

  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('健身中心沙袋计数屏无法创建：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.35, 0.1), metal);
  frame.position.set(-2.0, 2.8, -8.83); group.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.2), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'fitness bag counter'; screen.position.set(-2.0, 2.8, -8.76); group.add(screen);
  let hits = 0, angle = 0, velocity = 0, armed = true, previous = null;
  function draw() {
    ctx.fillStyle = '#17383b'; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#9be4d1'; ctx.font = 'bold 39px sans-serif'; ctx.fillText('PULSE / BAG', 28, 57);
    ctx.fillStyle = '#f1f5e8'; ctx.font = 'bold 78px sans-serif'; ctx.fillText(String(hits), 30, 145);
    ctx.fillStyle = '#b2d6cc'; ctx.font = '23px sans-serif'; ctx.fillText('TOUCH  /  STEP BACK', 30, 211);
    texture.needsUpdate = true;
  }
  draw();
  function update(delta, player, visible, walking) {
    group.visible = visible;
    const x = player.x - centerX, z = player.z - centerZ + 8.1;
    const onFloor = Math.abs(player.y - PLAYER_EYE_HEIGHT) < 0.8;
    if (!onFloor || Math.abs(x) > 1.5 || z > 1.8) armed = true;
    if (walking && armed && previous && onFloor && Math.abs(x) < 0.55 && z >= 0 && z < 1.31) {
      const moved = Math.hypot(player.x - previous.x, player.z - previous.z);
      if (previous.z > player.z && moved <= delta * 10 + 0.05) {
        hits += 1; armed = false;
        velocity = Math.min(0.34, velocity + 0.30);
        draw();
      }
    }
    previous = walking ? { x: player.x, z: player.z } : null;
    const steps = Math.max(1, Math.ceil(delta / 0.025)), step = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      velocity += (-5 * Math.sin(angle) - 1.4 * velocity) * step;
      angle = THREE.MathUtils.clamp(angle + velocity * step, -0.1, 0.1);
    }
    pivot.rotation.x = angle;
  }
  function hint(player) {
    const x = player.x - centerX, z = player.z - centerZ + 8.1;
    return Math.abs(player.y - PLAYER_EYE_HEIGHT) < 0.8 && Math.abs(x) < 1.6 && z > 0 && z < 3
      ? `沙袋训练：走近触碰，退开后可再次触碰 · ${hits} 次` : '';
  }
  return { group, update, hint };
}
