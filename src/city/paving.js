import * as THREE from 'three';

const PAVING_TEXTURE_METERS = 16;

export function createPavingTexture(width, depth) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('城市地面纹理无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#85999a';
  ctx.fillRect(0, 0, size, size);
  for (let row = 0; row < 16; row += 1) {
    const stagger = row % 2 ? 32 : 0;
    for (let column = -1; column < 8; column += 1) {
      const x = column * 64 + stagger, y = row * 32;
      const tile = (row * 13 + ((column + 8) % 8) * 7) % 9;
      ctx.fillStyle = tile < 3 ? 'rgba(39,54,51,.035)' : tile > 5 ? 'rgba(245,238,213,.035)' : 'rgba(0,0,0,0)';
      ctx.fillRect(x, y, 64, 32);
    }
  }
  let speckle = 91;
  for (let i = 0; i < 8800; i += 1) {
    speckle = (Math.imul(speckle, 1664525) + 1013904223) >>> 0;
    const x = speckle % size;
    const y = (speckle >>> 8) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(49,65,64,.09)' : 'rgba(226,231,217,.06)';
    ctx.fillRect(x, y, 2, 1);
  }
  ctx.strokeStyle = 'rgba(36,60,65,.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
    for (let x = (y / 32 % 2) * 32; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y);
      ctx.lineTo(x + 0.5, y + 32);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(width / PAVING_TEXTURE_METERS, depth / PAVING_TEXTURE_METERS);
  texture.anisotropy = 4;
  return texture;
}
