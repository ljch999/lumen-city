import * as THREE from 'three';

const POT = new THREE.CylinderGeometry(0.5, 0.4, 1, 12);
const LEAVES = new THREE.SphereGeometry(0.5, 10, 8);

export function createApartmentLobby(style, { box, sign, materials }) {
  const group = new THREE.Group(), colliders = [], layerColliders = [];
  const themes = {
    court: { title: 'NORTH COURT', wall: materials.stone, detail: materials.blue, furniture: materials.bronze },
    garden: { title: 'CANOPY HOUSE', wall: materials.brick, detail: materials.green, furniture: materials.darkGreen },
    river: { title: 'RIVER HOUSE', wall: materials.plaster, detail: materials.steel, furniture: materials.blue },
  };
  const theme = themes[style];
  const solid = (x, z, width, depth, top) => colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
    cameraMaxY: top, flightMaxY: top, kind: 'building' });
  const layer = (x, z, width, depth, minY, maxY) => layerColliders.push({ minX: x - width / 2, maxX: x + width / 2,
    minZ: z - depth / 2, maxZ: z + depth / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  function wall(material, x, z, width, depth) {
    box(group, material, [width, 4.3, depth], [x, 2.15, z], 'apartment lobby wall');
    solid(x, z, width, depth, 4.3);
  }

  box(group, materials.stone, [20.4, 0.05, 19.2], [0, -0.025, 0], 'lobby floor');
  for (let x = -9; x <= 9; x += 3) box(group, materials.steel, [0.025, 0.008, 18.8], [x, 0.004, 0], 'lobby floor joint');
  for (let z = -9; z <= 9; z += 3) box(group, materials.steel, [20.2, 0.008, 0.025], [0, 0.005, z], 'lobby floor joint');
  box(group, theme.detail, [3.2, 0.012, 10], [0, 0.012, 4.3], 'lobby entrance runner');
  wall(theme.wall, -10.08, 0, 0.24, 19.2);
  wall(theme.wall, 10.08, 0, 0.24, 19.2);
  wall(theme.wall, 0, -9.48, 20.4, 0.24);
  box(group, materials.lightConcrete, [20.4, 0.2, 19.2], [0, 4.4, 0], 'lobby ceiling');
  layer(0, 0, 20.4, 19.2, 4.3, 4.5);

  for (const side of [-1, 1]) {
    const x = side * 6;
    box(group, materials.shopGlass, [8.4, 3.4, 0.06], [x, 1.9, 9.58], 'apartment entrance glazing');
    box(group, materials.frame, [8.4, 0.3, 0.22], [x, 0.15, 9.6], 'apartment glazing base');
    box(group, materials.frame, [8.4, 0.18, 0.22], [x, 3.68, 9.6], 'apartment glazing header');
    for (const dx of [-4.1, 0, 4.1]) box(group, materials.frame, [0.12, 3.7, 0.22], [x + dx, 1.85, 9.6], 'apartment glazing mullion');
    solid(x, 9.6, 8.4, 0.24, 4.3);
    box(group, theme.wall, [0.26, 4.2, 0.26], [side * 10.08, 2.1, 9.55], 'apartment corner pier');
  }
  box(group, materials.frame, [3.6, 0.22, 0.3], [0, 3.72, 9.6], 'open apartment doorway header');
  box(group, theme.wall, [20.4, 0.62, 0.24], [0, 3.99, 9.6], 'apartment frontage fascia');
  layer(0, 9.6, 3.6, 0.3, 3.61, 3.83);
  layer(0, 9.6, 20.4, 0.24, 3.68, 4.3);
  for (const side of [-1, 1]) {
    box(group, materials.shopGlass, [0.32, 2.8, 0.05], [side * 1.98, 1.65, 9.72], 'open glass door leaf');
    box(group, materials.steel, [0.06, 2.8, 0.08], [side * 1.82, 1.65, 9.75], 'open glass door edge');
  }
  box(group, theme.detail, [7.0, 0.18, 1.25], [0, 3.95, 10.12], 'apartment entry canopy');
  box(group, materials.goldLight, [6.6, 0.04, 1.05], [0, 3.83, 10.12], 'apartment canopy light');
  sign(group, theme.title, 0, 3.32, 9.75, 3.3, 0.45);
  layer(0, 10.12, 7, 1.25, 3.86, 4.04);
  layer(0, 10.12, 6.6, 1.05, 3.81, 3.85);
  layer(0, 9.75, 3.3, 0.02, 3.095, 3.545);

  for (const x of [-4.6, 4.6]) {
    box(group, materials.frame, [3.0, 3.05, 0.1], [x, 1.55, -9.32], 'closed lift surround');
    for (const side of [-1, 1]) box(group, materials.steel, [1.33, 2.72, 0.05], [x + side * 0.68, 1.5, -9.25], 'closed lift door');
    box(group, materials.goldLight, [0.3, 0.25, 0.04], [x + 1.72, 1.65, -9.22], 'lift call panel');
  }
  const deskX = style === 'river' ? 6.7 : -6.7, benchX = -deskX;
  box(group, theme.furniture, [4.5, 1.02, 1.2], [deskX, 0.51, -4.8], 'lobby reception desk');
  box(group, materials.lightConcrete, [4.65, 0.13, 1.35], [deskX, 1.08, -4.8], 'lobby reception counter');
  box(group, materials.frame, [0.86, 0.53, 0.08], [deskX, 1.43, -4.9], 'lobby reception screen');
  box(group, materials.glassAlt, [0.7, 0.38, 0.025], [deskX, 1.43, -4.84], 'lobby reception screen face');
  solid(deskX, -4.8, 4.65, 1.35, 1.695);
  box(group, materials.frame, [0.16, 2.4, 5.8], [-9.82, 1.65, 1.2], 'apartment mailbox cabinet');
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 8; col += 1) {
    box(group, materials.steel, [0.08, 0.52, 0.58], [-9.7, 0.8 + row * 0.65, -1.25 + col * 0.7], 'individual mailbox');
    box(group, materials.frame, [0.05, 0.025, 0.27], [-9.64, 0.93 + row * 0.65, -1.25 + col * 0.7], 'mail slot');
  }
  solid(-9.78, 1.2, 0.34, 5.9, 2.85);

  for (const z of [-1, 2.2]) {
    box(group, theme.furniture, [3.6, 0.24, 1.2], [benchX, 0.5, z], 'lobby bench seat');
    box(group, theme.detail, [3.6, 0.9, 0.18], [benchX, 0.98, z - 0.52], 'lobby bench back');
    for (const dx of [-1.5, 1.5]) box(group, materials.frame, [0.12, 0.42, 1.0], [benchX + dx, 0.22, z], 'lobby bench leg');
    solid(benchX, z - 0.005, 3.6, 1.21, 1.43);
  }
  for (const x of [-8.8, 8.8]) {
    const pot = new THREE.Mesh(POT, theme.furniture);
    pot.position.set(x, 0.38, 7.6); pot.scale.set(0.85, 0.75, 0.85); pot.name = 'lobby planter';
    group.add(pot);
    for (const [dx, y, dz, size] of [[-0.16, 1.07, 0, 0.45], [0.16, 1.14, 0.06, 0.48], [0, 1.43, -0.05, 0.5]]) {
      const leaves = new THREE.Mesh(LEAVES, materials.green);
      leaves.position.set(x + dx, y, 7.6 + dz); leaves.scale.set(size, size * 1.2, size); leaves.name = 'lobby greenery';
      group.add(leaves);
    }
    solid(x, 7.6, 0.85, 0.85, 1.73);
  }
  for (const z of [-6, 0, 6]) {
    box(group, materials.frame, [9, 0.09, 0.3], [0, 4.27, z], 'lobby ceiling fixture');
    box(group, materials.goldLight, [8.6, 0.04, 0.22], [0, 4.21, z], 'lobby ceiling light');
    layer(0, z, 9, 0.3, 4.225, 4.315);
    layer(0, z, 8.6, 0.22, 4.19, 4.23);
  }
  if (style === 'garden') {
    box(group, materials.bronze, [1.15, 0.12, 1.0], [benchX, 0.62, 0.6], 'garden lounge table');
    box(group, materials.frame, [0.12, 0.55, 0.12], [benchX, 0.31, 0.6], 'garden table leg');
    solid(benchX, 0.6, 1.15, 1.0, 0.68);
    box(group, materials.frame, [3.2, 1.8, 0.08], [0, 2.5, -9.26], 'garden lobby wall frame');
    for (const x of [-1.15, -0.57, 0, 0.57, 1.15]) box(group, materials.green, [0.44, 1.35, 0.12], [x, 2.5, -9.18], 'garden lobby planting');
  } else if (style === 'river') {
    box(group, materials.blue, [2.6, 1.5, 0.05], [0, 2.3, -9.26], 'river lobby artwork');
    for (const y of [2.0, 2.3, 2.6]) box(group, materials.white, [2.1, 0.035, 0.04], [0, y, -9.22], 'river lobby artwork line');
  } else {
    box(group, materials.frame, [2.8, 1.45, 0.05], [0, 2.4, -9.26], 'building directory');
    for (const y of [2.0, 2.25, 2.5, 2.75]) box(group, materials.goldLight, [2.2, 0.025, 0.04], [0, y, -9.22], 'directory lettering');
  }
  return { group, colliders, layerColliders };
}

export function ordinaryApartmentWalkSurface(x, z, feet, radiusX, radiusZ) {
  if (Math.abs(x) <= 10.2 + radiusX && Math.abs(z) <= 9.6 + radiusZ && feet + 0.2 >= 4.5) return null;
  if (Math.abs(x) <= 3.5 + radiusX && z >= 9.495 - radiusZ && z <= 10.745 + radiusZ && feet + 0.2 >= 4.04) return null;
  return 0;
}
