import { BLOCK_SIZE, COAST_X, WORLD_LIMIT, bridgeAt, insideReserved, isArterial, isRiver, roadWidth } from './districts.js';

export function streetName(axis, coordinate) {
  if (coordinate === 0) return axis === 'x' ? '中央大道' : '中央横街';
  const direction = axis === 'x' ? (coordinate < 0 ? '西' : '东') : (coordinate < 0 ? '北' : '南');
  return `${direction}${Math.abs(coordinate / BLOCK_SIZE)}${axis === 'x' ? '大道' : '街'}`;
}

export function streetAt(x, z) {
  if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT || x >= COAST_X || insideReserved(x, z)) return '';
  if (isArterial(x, z)) return '斜向主干道';
  if (isRiver(x, z) && !bridgeAt(x)) return '';
  const roadX = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE, roadZ = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
  const vertical = roadX < COAST_X && Math.abs(x - roadX) <= roadWidth(roadX) / 2 + 2 && !insideReserved(roadX, z);
  const horizontal = Math.abs(z - roadZ) <= roadWidth(roadZ) / 2 + 2 && !insideReserved(x, roadZ) && !isRiver(x, roadZ);
  return [vertical && streetName('x', roadX), horizontal && streetName('z', roadZ)].filter(Boolean).join(' · ');
}
