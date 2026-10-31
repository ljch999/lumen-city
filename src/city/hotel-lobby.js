import * as THREE from 'three';

const POT = new THREE.CylinderGeometry(0.5, 0.42, 1, 12);
const LEAVES = new THREE.SphereGeometry(0.5, 10, 8);

export function createHotelLobby(style, { box, sign, materials, instances }) {
  const group = new THREE.Group(), colliders = [];
  const theme = {
    city: { title: 'CITY HOTEL', wall: materials.stone, accent: materials.bronze, seat: materials.darkRed },
    harbor: { title: 'HARBOR HOTEL', wall: materials.lightConcrete, accent: materials.blue, seat: materials.blue },
    park: { title: 'PARK HOTEL', wall: materials.plaster, accent: materials.darkGreen, seat: materials.darkGreen },
  }[style];
  const solid = (x, z, w, d, height) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', flightMaxY: height });
  function wall(material, x, z, w, d) {
    box(group, material, [w, 4.5, d], [x, 2.25, z], 'hotel lobby wall');
    solid(x, z, w, d, 4.5);
  }
  box(group, materials.stone, [20.2, 0.04, 19], [0, -0.02, 0], 'hotel lobby floor');
  const joints = [];
  for (let x = -9; x <= 9; x += 1.5) joints.push({ x, y: 0.006, z: 0, sx: 0.018, sy: 0.008, sz: 18.6 });
  for (let z = -9; z <= 9; z += 1.5) joints.push({ x: 0, y: 0.007, z, sx: 19.8, sy: 0.008, sz: 0.018 });
  instances(group, materials.steel, joints, 'hotel floor joints');
  box(group, materials.frame, [3.62, 0.01, 9.8], [0, 0.008, 4.45], 'hotel runner border');
  box(group, theme.accent, [3.4, 0.014, 9.6], [0, 0.014, 4.45], 'hotel entry runner');
  for (const x of [-1.45, 1.45]) box(group, materials.goldLight, [0.025, 0.006, 9.2], [x, 0.024, 4.45], 'runner inlay');
  wall(theme.wall, -9.98, 0, 0.24, 19);
  wall(theme.wall, 9.98, 0, 0.24, 19);
  wall(theme.wall, 0, -9.38, 20.2, 0.24);
  box(group, materials.lightConcrete, [20.2, 0.2, 19], [0, 4.6, 0], 'hotel lobby ceiling');

  for (const side of [-1, 1]) {
    const x = side * 6;
    box(group, materials.shopGlass, [8.2, 3.3, 0.06], [x, 1.93, 9.45], 'hotel entrance glazing');
    box(group, materials.frame, [8.2, 0.25, 0.2], [x, 0.125, 9.48], 'hotel glazing base');
    box(group, materials.frame, [8.2, 0.18, 0.2], [x, 3.68, 9.48], 'hotel glazing header');
    for (const dx of [-4.03, -2.015, 0, 2.015, 4.03]) box(group, theme.accent, [0.09, 3.55, 0.22], [x + dx, 1.86, 9.5], 'hotel glazing mullion');
    box(group, materials.frame, [8.2, 0.075, 0.12], [x, 2.9, 9.52], 'hotel glazing transom');
    solid(x, 9.48, 8.2, 0.24, 4.55);
    box(group, materials.shopGlass, [1.8, 2.9, 0.06], [side * 2.9, 1.6, 9.58], 'open hotel glass door');
    box(group, materials.steel, [0.05, 2.9, 0.08], [side * 2.0, 1.6, 9.62], 'open hotel door edge');
    box(group, materials.steel, [0.045, 0.55, 0.08], [side * 2.2, 1.55, 9.64], 'hotel door handle');
  }
  box(group, materials.frame, [3.7, 0.22, 0.22], [0, 3.72, 9.48], 'open hotel doorway header');
  box(group, theme.wall, [20.2, 0.82, 0.24], [0, 4.14, 9.48], 'hotel frontage fascia');
  const canopyWidth = style === 'harbor' ? 10.6 : style === 'park' ? 8.8 : 7.4;
  box(group, theme.accent, [canopyWidth, 0.18, 1.2], [0, 3.92, 10.12], 'hotel entry canopy');
  box(group, materials.goldLight, [canopyWidth - 0.3, 0.035, 0.95], [0, 3.80, 10.12], 'hotel canopy light');
  sign(group, theme.title, 0, 4.22, 10.76, 6.2, 0.55);

  for (const x of [-4.7, 4.7]) {
    box(group, materials.frame, [3, 3.05, 0.1], [x, 1.57, -9.2], 'hotel lift surround');
    for (const side of [-1, 1]) box(group, materials.steel, [1.3, 2.72, 0.05], [x + side * 0.66, 1.51, -9.13], 'closed hotel lift door');
    box(group, materials.frame, [0.04, 2.65, 0.035], [x, 1.51, -9.09], 'hotel lift door seam');
    box(group, materials.goldLight, [2.65, 0.055, 0.045], [x, 3.04, -9.08], 'hotel lift indicator');
    box(group, materials.goldLight, [0.3, 0.25, 0.05], [x + 1.7, 1.65, -9.1], 'hotel lift call panel');
    for (const y of [1.6, 1.7]) box(group, materials.frame, [0.06, 0.04, 0.03], [x + 1.7, y, -9.065], 'hotel lift button');
  }
  const deskX = style === 'harbor' ? 5.8 : -5.8, loungeX = -deskX;
  const deskSide = Math.sign(deskX);
  box(group, materials.frame, [0.06, 2.8, 6.4], [deskSide * 9.83, 2.55, -4.7], 'reception wall panel');
  const slats = [];
  for (let z = -7.5; z <= -2; z += 0.5) slats.push({ x: deskSide * 9.77, y: 2.55, z, sx: 0.08, sy: 2.6, sz: 0.11 });
  instances(group, theme.accent, slats, 'reception wall slats');
  box(group, theme.accent, [4.4, 1.04, 1.35], [deskX, 0.52, -4.8], 'hotel reception desk');
  box(group, materials.lightConcrete, [4.6, 0.12, 1.48], [deskX, 1.1, -4.8], 'hotel reception counter');
  box(group, materials.goldLight, [4.1, 0.035, 0.04], [deskX, 0.23, -4.1], 'reception desk light');
  sign(group, 'CHECK IN', deskX, 0.67, -4.09, 2.5, 0.3);
  box(group, materials.frame, [0.9, 0.5, 0.1], [deskX, 1.45, -4.9], 'hotel reception display');
  box(group, materials.glassAlt, [0.75, 0.34, 0.03], [deskX, 1.45, -4.84], 'hotel reception display face');
  box(group, materials.white, [0.5, 0.025, 0.36], [deskX + 1.25, 1.18, -4.55], 'reception guest book');
  box(group, materials.bronze, [0.18, 0.06, 0.18], [deskX - 1.25, 1.22, -4.55], 'reception bell');
  const deskTrim = [];
  for (let x = -1.8; x <= 1.8; x += 0.3) deskTrim.push({ x: deskX + x, y: 0.38, z: -4.105, sx: 0.025, sy: 0.22, sz: 0.025 });
  instances(group, materials.bronze, deskTrim, 'reception desk fluting');
  solid(deskX, -4.8, 4.6, 1.48, 1.7);
  const cushions = [], arms = [];
  for (const z of [-1, 2.2]) {
    box(group, theme.seat, [3.6, 0.25, 1.15], [loungeX, 0.5, z], 'hotel lounge seat');
    box(group, theme.seat, [3.6, 0.75, 0.17], [loungeX, 0.98, z - 0.49], 'hotel lounge back');
    for (const dx of [-1.1, 0, 1.1]) cushions.push({ x: loungeX + dx, y: 0.69, z: z + 0.02, sx: 1.02, sy: 0.12, sz: 0.94 });
    for (const dx of [-1.72, 1.72]) arms.push({ x: loungeX + dx, y: 0.83, z, sx: 0.16, sy: 0.48, sz: 1.15 });
    for (const dx of [-1.45, 1.45]) box(group, materials.frame, [0.1, 0.42, 0.9], [loungeX + dx, 0.22, z], 'hotel lounge leg');
    solid(loungeX, z, 3.6, 1.15, 1.36);
  }
  instances(group, theme.seat, cushions, 'hotel seat cushions');
  instances(group, theme.seat, arms, 'hotel lounge arms');
  const loungeSide = Math.sign(loungeX);
  for (const z of [-3.5, 4.7]) {
    box(group, materials.frame, [0.07, 2.1, 2.7], [loungeSide * 9.82, 2.35, z], 'lounge artwork frame');
    box(group, theme.accent, [0.035, 1.85, 2.44], [loungeSide * 9.76, 2.35, z], 'lounge artwork');
    if (style === 'harbor') {
      for (const y of [1.85, 2.12, 2.39, 2.66]) box(group, materials.white, [0.025, 0.035, 2.0], [loungeSide * 9.72, y, z], 'harbor artwork line');
    } else if (style === 'city') {
      for (const dz of [-0.7, -0.35, 0, 0.35, 0.7]) box(group, materials.goldLight, [0.025, 1.35 - Math.abs(dz) * 0.5, 0.045], [loungeSide * 9.72, 2.35, z + dz], 'city artwork line');
    } else {
      for (const dz of [-0.7, -0.35, 0, 0.35, 0.7]) box(group, materials.green, [0.06, 0.8 + (1 - Math.abs(dz)) * 0.55, 0.22], [loungeSide * 9.71, 2.35, z + dz], 'park artwork planting');
    }
  }
  box(group, materials.bronze, [1.5, 0.12, 0.9], [loungeX, 0.57, 0.65], 'hotel lounge table');
  box(group, materials.white, [0.55, 0.04, 0.38], [loungeX - 0.25, 0.65, 0.65], 'hotel lounge magazine');
  box(group, theme.accent, [0.36, 0.025, 0.25], [loungeX - 0.25, 0.685, 0.65], 'hotel magazine cover');
  for (const dx of [-0.6, 0.6]) for (const dz of [-0.3, 0.3]) box(group, materials.frame, [0.07, 0.5, 0.07], [loungeX + dx, 0.26, 0.65 + dz], 'hotel table leg');
  solid(loungeX, 0.65, 1.5, 0.9, 0.7);
  for (const x of [-8.8, 8.8]) {
    const pot = new THREE.Mesh(POT, theme.accent);
    pot.position.set(x, 0.35, 7.1); pot.scale.set(0.85, 0.7, 0.85); group.add(pot);
    for (const [dx, y, dz, size] of [[-0.18, 1.04, 0, 0.46], [0.15, 1.14, 0.06, 0.48], [0, 1.43, -0.05, 0.52]]) {
      const leaves = new THREE.Mesh(LEAVES, materials.green);
      leaves.position.set(x + dx, y, 7.1 + dz); leaves.scale.set(size, size * 1.2, size); group.add(leaves);
    }
    solid(x, 7.1, 0.85, 0.85, 1.75);
  }
  for (const z of [-6, 0, 6]) {
    box(group, materials.frame, [8.8, 0.09, 0.28], [0, 4.48, z], 'hotel ceiling fixture');
    box(group, materials.goldLight, [8.5, 0.04, 0.2], [0, 4.42, z], 'hotel ceiling light');
  }
  for (const x of [-5.2, 5.2]) box(group, theme.accent, [0.08, 0.07, 15.0], [x, 4.38, 0], 'hotel ceiling border');
  for (const z of [-7.5, 7.5]) box(group, theme.accent, [10.4, 0.07, 0.08], [0, 4.38, z], 'hotel ceiling border');
  if (style === 'city') {
    box(group, materials.frame, [3.2, 1.5, 0.06], [0, 2.4, -9.17], 'hotel directory');
    for (const y of [1.95, 2.2, 2.45, 2.7]) box(group, materials.goldLight, [2.5, 0.025, 0.03], [0, y, -9.12], 'directory row');
  } else if (style === 'harbor') {
    box(group, materials.blue, [4.8, 1.7, 0.08], [0, 2.4, -9.17], 'harbor wall artwork');
    for (const y of [2.0, 2.3, 2.6]) box(group, materials.white, [3.9, 0.04, 0.04], [0, y, -9.11], 'harbor artwork line');
  } else {
    box(group, materials.frame, [4.8, 1.8, 0.08], [0, 2.4, -9.17], 'hotel green wall frame');
    for (const x of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) box(group, materials.green, [0.44, 1.35, 0.1], [x, 2.4, -9.1], 'hotel green wall');
  }
  const volumes = [
    { minX: -10.1, maxX: 10.1, minZ: -9.5, maxZ: 9.5, minY: 4.5, maxY: 4.7 },
    { minX: -9.1, maxX: 9.1, minZ: -8.1, maxZ: 8.1, minY: 4.8, maxY: 42.6 },
    { minX: -canopyWidth / 2, maxX: canopyWidth / 2, minZ: 9.52, maxZ: 10.72, minY: 3.83, maxY: 4.01 },
  ];
  const layerColliders = volumes.map((volume) => ({ ...volume, cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY, kind: 'building' }));
  return { group, colliders, layerColliders, routes: [{
    points: [{ x: 0, z: 12.15 }, { x: 0, z: 8.5 }, { x: 0, z: -3.3 }, { x: deskX, z: -3.3 }, { x: deskX, z: -3.65 }],
    capacity: 1, pauseEnd: 8,
  }], shelters: [
    { x: 0, y: 4.6, z: 0, w: 20.2, h: 0.2, d: 19 },
    { x: 0, y: 3.92, z: 10.12, w: canopyWidth, h: 0.18, d: 1.2 },
  ] };
}

export function ordinaryHotelWalkSurface(type, x, z, feet, radiusX, radiusZ) {
  const canopyHalf = type === 'hotelHarbor' ? 5.3 : type === 'hotelPark' || type === 'hotelParkCoastal' ? 4.4 : 3.7;
  if (Math.abs(x) <= 10.1 + radiusX && Math.abs(z) <= 9.5 + radiusZ && feet + 0.2 >= 4.7) return null;
  if (Math.abs(x) <= canopyHalf + radiusX && z >= 9.52 - radiusZ && z <= 10.72 + radiusZ && feet + 0.2 >= 4.01) return null;
  return 0;
}
