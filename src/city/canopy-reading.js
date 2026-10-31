import { CANOPY_BOOKS, CANOPY_DISPLAY } from './canopy-books.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export function canReadCanopyBooks(position) {
  const x = Math.max(0, Math.abs(position.x - CANOPY_BOOKS.x - CANOPY_DISPLAY.x) - CANOPY_DISPLAY.width / 2);
  const z = Math.max(0, Math.abs(position.z - CANOPY_BOOKS.z - CANOPY_DISPLAY.z) - CANOPY_DISPLAY.depth / 2);
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 && Math.hypot(x, z) < 1.55;
}
