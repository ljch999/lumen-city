import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';
import { busStopStatus } from './live-transit-displays.js';

const STATIONS = [
  { name: 'NORTH EAST', label: '北城东站', marker: 'NORTH', x: -1.45 },
  { name: 'CENTRAL EAST', label: '中央东区', marker: 'EAST', x: 0 },
  { name: 'RIVER SOUTH', label: '河南区', marker: 'SOUTH', x: 1.45 },
];

export function createTransitHallLive(centerX, centerZ, buses) {
  const lines = [1, -1].map((direction) => {
    const bus = buses.find((item) => item.car.direction === direction);
    if (!bus) throw new Error(`出行服务厅缺少 C1 ${direction > 0 ? '南行' : '北行'}公交`);
    const stops = STATIONS.map((station) => {
      const stop = bus.stops.find((item) => item.name === station.name);
      if (!stop) throw new Error(`出行服务厅缺少 C1 站点 ${station.name}`);
      return stop;
    });
    return { bus, stops, direction: direction > 0 ? '南行' : '北行' };
  });
  const group = new THREE.Group();
  group.name = 'transit hall live board';
  group.position.set(centerX, 0, centerZ);

  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('出行服务厅无法创建实时线路屏：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'transit hall live display';
  screen.position.set(3.25, 3.3, -8.60);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(5.35, 2.75, 0.1), new THREE.MeshStandardMaterial({ color: 0x283f44, metalness: 0.45, roughness: 0.5 }));
  frame.position.set(3.25, 3.3, -8.68);
  group.add(frame, screen);

  const kioskScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.83, 0.62), new THREE.MeshBasicMaterial({ map: texture }));
  kioskScreen.name = 'transit hall kiosk screen'; kioskScreen.position.set(0, 1.25, -6.54); group.add(kioskScreen);
  const markerMaterial = new THREE.MeshBasicMaterial({ color: 0x7bd8c4, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  const markerGeometry = new THREE.RingGeometry(0.34, 0.39, 32).rotateX(-Math.PI / 2);
  const markers = STATIONS.map((station) => {
    const marker = new THREE.Mesh(markerGeometry, markerMaterial.clone());
    marker.position.set(station.x, 0.035, -5.35); group.add(marker);
    const labelCanvas = document.createElement('canvas'); labelCanvas.width = 256; labelCanvas.height = 80;
    const label = labelCanvas.getContext('2d');
    if (!label) throw new Error(`出行服务厅无法创建 ${station.name} 地面标识：Canvas 2D 不可用`);
    label.fillStyle = '#284c4a'; label.fillRect(0, 0, 256, 80);
    label.fillStyle = '#d8f6e5'; label.textAlign = 'center'; label.font = 'bold 42px sans-serif'; label.fillText(station.marker, 128, 56);
    const map = new THREE.CanvasTexture(labelCanvas); map.colorSpace = THREE.SRGBColorSpace;
    const caption = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    caption.position.set(station.x, 0.036, -5.91); group.add(caption);
    return marker;
  });
  let selected = 1, elapsed = 0, last = '', summaries = [];
  const reachable = (position) => Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.abs(position.x - centerX) < 2.2 && position.z - centerZ > -6.3 && position.z - centerZ < -4.3;
  function draw() {
    const statuses = lines.map(({ bus, stops }) => busStopStatus(bus, stops[selected]));
    const next = `${selected}|${statuses.map((status) => status.join('|')).join('|')}`;
    if (next === last) return;
    last = next;
    summaries = lines.map(({ direction }, index) => `${direction} ${statuses[index].join(' ')}`);
    ctx.fillStyle = '#132e35'; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = '#70e0cd'; ctx.fillRect(28, 24, 9, 464);
    ctx.fillStyle = '#7fe0d0'; ctx.font = 'bold 46px sans-serif'; ctx.fillText('C1  /  LIVE BUS', 58, 73);
    ctx.fillStyle = '#eef5e9'; ctx.font = 'bold 40px sans-serif'; ctx.fillText(STATIONS[selected].label, 58, 137);
    lines.forEach((line, index) => {
      const y = 218 + index * 118;
      ctx.fillStyle = '#8fe0cf'; ctx.font = 'bold 32px sans-serif'; ctx.fillText(line.direction, 58, y);
      ctx.fillStyle = '#f4f6ed'; ctx.font = 'bold 32px sans-serif'; ctx.fillText(statuses[index][0], 180, y);
      ctx.fillStyle = '#f3c581'; ctx.font = '28px sans-serif'; ctx.fillText(statuses[index][1], 180, y + 42);
    });
    ctx.fillStyle = '#b2d7cc'; ctx.font = '25px sans-serif'; ctx.fillText('站在地面圆环前选择站点', 58, 479);
    texture.needsUpdate = true;
    markers.forEach((marker, index) => { marker.material.opacity = index === selected ? 0.95 : 0.35; });
  }
  draw();
  return {
    group,
    hint(position) {
      if (!reachable(position)) return '';
      return `C1 ${STATIONS[selected].label} · ${summaries.join(' · ')} · 左右移动切换`;
    },
    update(delta, position, visible, walking) {
      group.visible = visible;
      if (!visible) return;
      if (walking && reachable(position)) {
        const x = position.x - centerX;
        const next = x < -0.72 ? 0 : x > 0.72 ? 2 : 1;
        if (next !== selected) { selected = next; last = ''; }
      }
      elapsed += delta;
      if (!last || elapsed >= 0.5) { elapsed = 0; draw(); }
    },
  };
}
