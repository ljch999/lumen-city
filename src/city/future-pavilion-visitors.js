// Visitors share the street entrance and pause facing one of the three exhibits.
export function futurePavilionVisitorRoutes(centerX, centerZ) {
  return [0, 4, 8].map((x, index) => {
    const lane = [-1.2, 0, 1.2][index];
    return {
      points: [
        { x: centerX, z: centerZ + 16.3 },
        { x: centerX + lane, z: centerZ + 14.6 },
        { x: centerX + lane, z: centerZ + 3.5 },
        { x: centerX + x, z: centerZ + 3.5 },
        { x: centerX + x, z: centerZ + 1.35 },
      ],
      capacity: 1,
      cycleGroup: 'future-pavilion',
      pauseEnd: [7, 9, 8][index],
    };
  });
}
