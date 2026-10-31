import * as THREE from 'three';

const frameGeometry = new THREE.BoxGeometry(1.72, 0.64, 0.08);
const screenGeometry = new THREE.PlaneGeometry(1.60, 0.52);
const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x202f32, roughness: 0.52, metalness: 0.35 });

export function busStopStatus(bus, stop) {
  if (bus.target === stop && bus.phase === 'dwell') {
    const detail = stop === bus.stops.at(-1) ? '本方向终点'
      : bus.doors >= 0.95 && bus.wait > 0.7 ? '请从站台侧上车' : '等待车门开启';
    return ['车辆已到站', detail];
  }
  if (bus.target === stop && bus.phase === 'leaving') return ['车辆正在驶离', '请候下一班'];
  const distance = (stop.z - bus.car.along) * bus.car.direction;
  if (bus.car.wrapPending || bus.served === stop || distance < -0.15) return ['车辆已驶过', '等待下一循环'];
  return ['车辆距本站', `约 ${Math.ceil(Math.max(0, distance) / 10) * 10} 米`];
}

function makeScreen(stop, bus) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`公交站 ${stop.name} 无法创建实时站牌：Canvas 2D 不可用`);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const frame = new THREE.Mesh(frameGeometry, frameMaterial);
  frame.position.set(-1.12, 1.57, -0.64);
  const screen = new THREE.Mesh(screenGeometry, material);
  screen.position.set(-1.12, 1.57, -0.59);
  screen.name = 'C1 live transit display';
  const root = new THREE.Group();
  root.position.set(stop.x, 0, stop.z);
  root.rotation.y = stop.rotation;
  root.add(frame, screen);
  let last = '';
  function draw() {
    const [message, detail] = busStopStatus(bus, stop);
    const next = `${message}|${detail}`;
    if (next === last) return;
    last = next;
    ctx.fillStyle = '#102329';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#70e0cd';
    ctx.fillRect(14, 14, 5, 100);
    ctx.fillStyle = '#89e6d7';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(`C1  ${bus.car.direction > 0 ? '南行' : '北行'}`, 30, 36);
    ctx.fillStyle = '#f2f5e9';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(message, 30, 73);
    ctx.fillStyle = '#f6c77a';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(detail, 30, 106);
    texture.needsUpdate = true;
  }
  draw();
  return { root, draw, stop };
}

export function createLiveTransitDisplays(scene, stops, buses) {
  const group = new THREE.Group();
  group.name = 'city live transit displays';
  const screens = stops.flatMap((stop) => {
    const bus = buses.find((item) => item.stops.includes(stop));
    if (!bus) return [];
    const screen = makeScreen(stop, bus);
    group.add(screen.root);
    return [screen];
  });
  scene.add(group);
  let elapsed = 0;
  return (delta, cameraPosition) => {
    elapsed += delta;
    if (elapsed < 0.5) return;
    elapsed = 0;
    for (const screen of screens) {
      if (Math.hypot(cameraPosition.x - screen.stop.x, cameraPosition.y - 1.57, cameraPosition.z - screen.stop.z) < 40) screen.draw();
    }
  };
}
