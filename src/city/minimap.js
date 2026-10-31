import { BLOCK_SIZE, BASKETBALL_COURT, NORTH_EDGE_ROAD_Z, NORTH_EDGE_ROAD_WIDTH, insideReserved, roadWidth, riverCenter, RIVER_HALF_WIDTH, arterialZ, ARTERIAL_HALF_WIDTH } from './districts.js';
import { NORTH_COAST_LOOP } from './traffic-networks.js';
import { cityPlaces } from './city-places.js';
import { streetAt } from './street-names.js';

export function createMinimap(canvas, district, street, city, fullCanvas) {
  const ctx = canvas.getContext('2d');
  const full = fullCanvas.getContext('2d');
  if (!ctx || !full) throw new Error('城市地图无法创建：Canvas 2D 不可用');
  const terrain = document.createElement('canvas');
  const extent = city.map.extent;
  const places = cityPlaces(city);
  const side = extent * 2;
  terrain.width = terrain.height = side;
  const map = terrain.getContext('2d');
  if (!map) throw new Error('城市地图底图无法创建：Canvas 2D 不可用');
  const coord = (value) => value + extent;
  map.fillStyle = '#274b50';
  map.fillRect(0, 0, side, side);
  map.fillStyle = '#1d6471';
  map.fillRect(coord(city.map.coastX), 0, side, side);
  map.beginPath();
  city.map.bayCoast.forEach((point, index) => index === 0 ? map.moveTo(coord(point.x), coord(point.z)) : map.lineTo(coord(point.x), coord(point.z)));
  map.closePath(); map.fillStyle = '#769577'; map.fill();
  for (const route of city.map.bayRoadRoutes) {
    map.beginPath();
    route.forEach((point, index) => index === 0 ? map.moveTo(coord(point.x), coord(point.z)) : map.lineTo(coord(point.x), coord(point.z)));
    map.strokeStyle = '#657777'; map.lineWidth = 14; map.stroke();
  }
  for (const route of city.map.bayPaths) {
    map.beginPath();
    route.forEach((point, index) => index === 0 ? map.moveTo(coord(point.x), coord(point.z)) : map.lineTo(coord(point.x), coord(point.z)));
    map.strokeStyle = '#c6d1bf'; map.lineWidth = 4; map.stroke();
  }
  map.fillStyle = '#415c62';
  for (let x = -extent; x < city.map.coastX; x += BLOCK_SIZE) for (let z = -extent; z < extent; z += BLOCK_SIZE) {
    const start = z === -extent ? NORTH_EDGE_ROAD_Z - NORTH_EDGE_ROAD_WIDTH / 2 : z;
    if (!insideReserved(x, z + BLOCK_SIZE / 2)) map.fillRect(coord(x - roadWidth(x) / 2), coord(start), roadWidth(x), z + BLOCK_SIZE - start);
  }
  for (let z = -extent; z <= extent; z += BLOCK_SIZE) for (let x = -extent; x < city.map.coastX; x += BLOCK_SIZE) {
    const center = z === -extent ? NORTH_EDGE_ROAD_Z : z, width = z === -extent ? NORTH_EDGE_ROAD_WIDTH : roadWidth(z);
    const end = x + BLOCK_SIZE === city.map.coastX && z === -extent ? city.map.coastX - 20
      : x + BLOCK_SIZE === city.map.coastX && (z === NORTH_COAST_LOOP.north || z === NORTH_COAST_LOOP.south) ? city.map.coastX - 10 : x + BLOCK_SIZE;
    if (!insideReserved(x + BLOCK_SIZE / 2, z)) map.fillRect(coord(x), coord(center - width / 2), end - x, width);
  }
  map.fillRect(coord(NORTH_COAST_LOOP.east - 5), coord(NORTH_COAST_LOOP.north), 10, NORTH_COAST_LOOP.south - NORTH_COAST_LOOP.north);
  map.beginPath();
  for (let x = -extent; x <= city.map.coastX; x += 8) {
    if (x === -extent) map.moveTo(coord(x), coord(arterialZ(x))); else map.lineTo(coord(x), coord(arterialZ(x)));
  }
  map.strokeStyle = '#778a84';
  map.lineWidth = ARTERIAL_HALF_WIDTH * 2;
  map.stroke();
  map.strokeStyle = '#e0c08b';
  map.lineWidth = 1.5;
  map.stroke();
  const market = city.map.market;
  map.fillStyle = '#69837d';
  map.fillRect(coord(market.minX + 8.5), coord(market.minZ + 8.5), market.maxX - market.minX - 17, market.maxZ - market.minZ - 17);
  city.map.marketRoutes.forEach((route, index) => {
    map.beginPath();
    route.forEach((point, i) => {
      if (i === 0) map.moveTo(coord(point.x), coord(point.z));
      else map.lineTo(coord(point.x), coord(point.z));
    });
    map.strokeStyle = index < 2 ? '#a4b3a8' : '#d1d0bd';
    map.lineWidth = index < 2 ? 10 : 3;
    map.stroke();
  });
  const waterfront = city.map.waterfront;
  map.fillStyle = '#a2ada1';
  map.fillRect(coord(waterfront.minX + 8), coord(waterfront.minZ), waterfront.maxX - waterfront.minX - 8, waterfront.maxZ - waterfront.minZ);
  city.map.waterfrontRoutes.forEach((route) => {
    map.beginPath();
    route.forEach((point, i) => {
      if (i === 0) map.moveTo(coord(point.x), coord(point.z));
      else map.lineTo(coord(point.x), coord(point.z));
    });
    map.strokeStyle = '#d5d3b9';
    map.lineWidth = 3;
    map.stroke();
  });
  const garden = city.map.cityGarden;
  const gardenX = (garden.minX + garden.maxX) / 2, gardenZ = (garden.minZ + garden.maxZ) / 2;
  map.fillStyle = '#678b6d';
  map.fillRect(coord(garden.minX + 8), coord(garden.minZ + 5), garden.maxX - garden.minX - 16, garden.maxZ - garden.minZ - 10);
  for (const route of city.map.gardenRoutes) {
    map.beginPath();
    route.points.forEach((point, i) => {
      if (i === 0) map.moveTo(coord(point.x), coord(point.z));
      else map.lineTo(coord(point.x), coord(point.z));
    });
    map.strokeStyle = '#c2ccba';
    map.lineWidth = 5;
    map.stroke();
  }
  map.beginPath();
  map.ellipse(coord(gardenX), coord(gardenZ), 17, 12, 0, 0, Math.PI * 2);
  map.fillStyle = '#438a90';
  map.fill();
  map.fillStyle = '#b9a58a';
  map.fillRect(coord(gardenX - 20), coord(gardenZ - 2), 40, 4);
  map.fillStyle = '#b6aaa0';
  map.fillRect(0, coord(city.map.railZ - 2.5), coord(city.map.coastX), 5);
  map.fillStyle = '#4a5555';
  map.fillRect(0, coord(city.map.railZ - 0.8), coord(city.map.coastX), 1.6);
  map.fillStyle = '#e5bb52';
  for (const terminal of city.map.railTerminals) map.fillRect(coord(terminal.doorX - 5), coord(city.map.railZ - 5), 10, 10);
  const park = city.map.park;
  map.fillStyle = '#57876c';
  map.fillRect(coord(park.minX + 5), coord(park.minZ + 5), park.maxX - park.minX - 10, park.maxZ - park.minZ - 10);
  const reserve = city.map.reserve;
  map.fillStyle = '#527d62';
  map.fillRect(coord(reserve.minX + 5), coord(reserve.minZ + 5), reserve.maxX - reserve.minX - 10, reserve.maxZ - reserve.minZ - 10);
  for (const trail of city.map.reserveTrails) {
    map.beginPath();
    trail.forEach((point, index) => {
      if (index === 0) map.moveTo(coord(point.x), coord(point.z));
      else map.lineTo(coord(point.x), coord(point.z));
    });
    map.strokeStyle = '#d8d0ad';
    map.lineWidth = 4;
    map.stroke();
  }
  const airport = city.map.airport;
  map.fillStyle = '#70847f';
  map.fillRect(coord(airport.minX + 5), coord(airport.minZ + 5), airport.maxX - airport.minX - 10, airport.maxZ - airport.minZ - 10);
  map.fillStyle = '#394b50';
  map.fillRect(coord((airport.minX + airport.maxX) / 2 + 56 - 23), coord(airport.minZ + 20), 46, airport.maxZ - airport.minZ - 40);
  map.fillStyle = '#c5d1c3';
  for (let z = airport.minZ + 40; z < airport.maxZ - 20; z += 35) map.fillRect(coord((airport.minX + airport.maxX) / 2 + 56 - 1), coord(z), 2, 18);
  const stadium = city.map.stadium;
  map.fillStyle = '#6b8474';
  map.fillRect(coord(stadium.minX + 5), coord(stadium.minZ + 5), stadium.maxX - stadium.minX - 10, stadium.maxZ - stadium.minZ - 10);
  map.beginPath();
  map.ellipse(coord((stadium.minX + stadium.maxX) / 2), coord((stadium.minZ + stadium.maxZ) / 2), 95, 72, 0, 0, Math.PI * 2);
  map.fillStyle = '#b0b7a2';
  map.fill();
  map.beginPath();
  map.ellipse(coord((stadium.minX + stadium.maxX) / 2), coord((stadium.minZ + stadium.maxZ) / 2), 64, 42, 0, 0, Math.PI * 2);
  map.fillStyle = '#4c815f';
  map.fill();
  for (const route of city.map.stadiumConcourseRoutes) {
    map.beginPath();
    route.forEach((point, index) => index === 0 ? map.moveTo(coord(point.x), coord(point.z)) : map.lineTo(coord(point.x), coord(point.z)));
    map.strokeStyle = '#d4ded4';
    map.lineWidth = 3.5;
    map.stroke();
  }
  const station = city.map.station;
  map.fillStyle = '#a3aaa0';
  map.fillRect(coord(station.minX + 5), coord(station.minZ + 5), station.maxX - station.minX - 10, station.maxZ - station.minZ - 10);
  map.fillStyle = '#596a6e';
  map.fillRect(coord(station.minX + 10), coord(city.map.railZ - 3), station.maxX - station.minX - 20, 6);
  map.beginPath();
  for (let x = -extent; x <= city.map.coastX; x += 8) {
    const z = riverCenter(x) - RIVER_HALF_WIDTH;
    if (x === -extent) map.moveTo(coord(x), coord(z)); else map.lineTo(coord(x), coord(z));
  }
  for (let x = city.map.coastX; x >= -extent; x -= 8) map.lineTo(coord(x), coord(riverCenter(x) + RIVER_HALF_WIDTH));
  map.closePath();
  map.fillStyle = '#1d6471';
  map.fill();
  map.fillStyle = '#6b8382';
  for (let x = -Math.floor(extent / 135) * 135; x < city.map.coastX; x += 135) map.fillRect(coord(x - roadWidth(x) / 2), coord(riverCenter(x) - RIVER_HALF_WIDTH - 4), roadWidth(x), RIVER_HALF_WIDTH * 2 + 8);
  const pier = city.map.pier;
  map.fillStyle = '#b39d7b';
  map.fillRect(coord(pier.minX), coord((pier.minZ + pier.maxZ) / 2 - 6), 75, 12);
  map.fillRect(coord(pier.maxX - 15), coord(pier.minZ), 15, pier.maxZ - pier.minZ);
  for (const site of city.map.frontages) {
    map.fillStyle = site.type === 'frontageGarden' ? '#638b73' : site.type === 'frontageCharge' ? '#596d6b' : '#9aaba5';
    map.fillRect(coord(site.pad.x - site.pad.width / 2), coord(site.pad.z - site.pad.depth / 2), site.pad.width, site.pad.depth);
  }
  map.fillStyle = '#477e83';
  map.fillRect(coord((BASKETBALL_COURT.minX + BASKETBALL_COURT.maxX) / 2 - 8.5), coord((BASKETBALL_COURT.minZ + BASKETBALL_COURT.maxZ) / 2 - 8.5), 17, 17);
  for (const obstacle of city.obstacles) {
    if (obstacle.kind !== 'building' && obstacle.kind !== 'plaza') continue;
    map.fillStyle = obstacle.kind === 'plaza' ? '#7ab9a1' : '#91a8a3';
    map.fillRect(coord(obstacle.minX), coord(obstacle.minZ), obstacle.maxX - obstacle.minX, obstacle.maxZ - obstacle.minZ);
  }
  map.fillStyle = '#91a8a3';
  for (const { type, obstacle } of city.buildings) {
    if (!type?.startsWith('hotel')) continue;
    map.fillRect(coord(obstacle.minX), coord(obstacle.minZ), obstacle.maxX - obstacle.minX, obstacle.maxZ - obstacle.minZ);
  }
  for (const route of city.map.skyForumNavigationRoutes) {
    map.beginPath();
    route.forEach((point, index) => index === 0 ? map.moveTo(coord(point.x), coord(point.z)) : map.lineTo(coord(point.x), coord(point.z)));
    map.strokeStyle = '#d4ded4';
    map.lineWidth = 1.5;
    map.stroke();
  }

  function marker(target, x, y, yaw, scale = 1) {
    target.save();
    target.translate(x, y);
    target.rotate(-yaw);
    target.fillStyle = '#c1fff0';
    target.shadowColor = '#50f5d9';
    target.shadowBlur = 8;
    target.beginPath();
    target.moveTo(0, -8 * scale);
    target.lineTo(-5 * scale, 5 * scale);
    target.lineTo(0, 3 * scale);
    target.lineTo(5 * scale, 5 * scale);
    target.closePath();
    target.fill();
    target.restore();
  }

  function drawRoute(target, route, transform, width) {
    if (!route?.ok || route.path.length < 2) return;
    target.save();
    target.lineJoin = 'round';
    target.lineCap = 'round';
    target.beginPath();
    route.path.forEach((point, index) => {
      const [x, y] = transform(point);
      if (index === 0) target.moveTo(x, y); else target.lineTo(x, y);
    });
    target.strokeStyle = 'rgba(8, 43, 53, .9)';
    target.lineWidth = width + 3;
    target.stroke();
    target.strokeStyle = '#72f5dc';
    target.lineWidth = width;
    target.stroke();
    for (const anchor of [route.start, route.end]) {
      const [x, y] = transform(anchor.point);
      target.beginPath();
      target.arc(x, y, 3.5, 0, Math.PI * 2);
      target.fillStyle = '#142e38';
      target.fill();
      target.strokeStyle = '#72f5dc';
      target.lineWidth = 1.5;
      target.stroke();
    }
    target.restore();
  }

  function destinationMarker(target, x, y) {
    target.save();
    target.translate(x, y);
    target.fillStyle = '#ffd18d';
    target.strokeStyle = '#372b29';
    target.lineWidth = 2;
    target.beginPath();
    target.moveTo(0, -7); target.lineTo(7, 0); target.lineTo(0, 7); target.lineTo(-7, 0);
    target.closePath();
    target.fill(); target.stroke();
    target.restore();
  }

  function draw(position, yaw, route = null, destination = null) {
    const span = 240;
    const size = canvas.width;
    ctx.fillStyle = '#142e38';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(terrain, coord(position.x) - span / 2, coord(position.z) - span / 2, span, span, 0, 0, size, size);
    const transform = (point) => [size / 2 + (point.x - position.x) * size / span, size / 2 + (point.z - position.z) * size / span];
    drawRoute(ctx, route, transform, 3);
    if (destination) {
      let [x, y] = transform(destination);
      const factor = Math.max(1, Math.abs(x - size / 2) / (size / 2 - 11), Math.abs(y - size / 2) / (size / 2 - 11));
      x = size / 2 + (x - size / 2) / factor;
      y = size / 2 + (y - size / 2) / factor;
      destinationMarker(ctx, x, y);
    }
    marker(ctx, size / 2, size / 2, yaw);
    const districtName = city.districtAt(position.x, position.z);
    const road = position.y < 40 ? streetAt(position.x, position.z) : '';
    district.textContent = districtName;
    street.textContent = road && road !== districtName ? road : 'CURRENT LOCATION';
  }

  function drawFull(position, yaw, waypoint = null, route = null, destination = null, view) {
    const size = fullCanvas.width;
    const { x: centerX, z: centerZ } = view.center, span = view.span;
    full.drawImage(terrain, coord(centerX) - span / 2, coord(centerZ) - span / 2, span, span, 0, 0, size, size);
    const transform = (point) => { const p = view.project(point); return [p.x * size, p.y * size]; };
    const busStops = city.map.busStops;
    full.strokeStyle = '#f0c47d';
    full.lineWidth = 2.5;
    full.beginPath();
    full.moveTo(...transform({ x: busStops[0].road, z: Math.min(...busStops.map((stop) => stop.z)) }));
    full.lineTo(...transform({ x: busStops[0].road, z: Math.max(...busStops.map((stop) => stop.z)) }));
    full.stroke();
    full.fillStyle = '#f0c47d';
    for (const stop of busStops) {
      full.beginPath();
      full.arc(...transform(stop), 3, 0, Math.PI * 2);
      full.fill();
    }
    full.save();
    full.font = 'bold 15px sans-serif';
    full.textBaseline = 'middle';
    full.fillStyle = 'rgba(230,250,240,.95)';
    full.shadowColor = '#102b32';
    full.shadowBlur = 5;
    const occupied = [];
    for (const [label, x, z, point] of places) {
      const [px, py] = transform({ x, z });
      if (px < 0 || px > size || py < 0 || py > size) continue;
      if (point) { full.beginPath(); full.arc(px, py, 2.5, 0, Math.PI * 2); full.fill(); }
      const width = full.measureText(label).width, height = 18;
      const choices = [[8, -9], [8, 10], [-width - 8, -9], [-width - 8, 10], [-width / 2, -22], [-width / 2, 23]];
      for (const [dx, dy] of choices) {
        const box = { left: px + dx - 3, right: px + dx + width + 3, top: py + dy - height / 2, bottom: py + dy + height / 2 };
        if (box.left < 0 || box.right > size || box.top < 0 || box.bottom > size ||
            occupied.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
        if (point) {
          full.strokeStyle = 'rgba(230,250,240,.7)';
          full.lineWidth = 1;
          full.beginPath();
          full.moveTo(px, py);
          full.lineTo(Math.max(box.left, Math.min(box.right, px)), Math.max(box.top, Math.min(box.bottom, py)));
          full.stroke();
        }
        full.fillText(label, px + dx, py + dy);
        occupied.push(box);
        break;
      }
    }
    full.restore();
    drawRoute(full, route, transform, 3);
    if (destination) destinationMarker(full, ...transform(destination));
    marker(full, ...transform(position), yaw, 1.1);
    if (waypoint) {
      const [x, z] = transform(waypoint);
      full.strokeStyle = '#ffd18d';
      full.lineWidth = 2;
      full.beginPath();
      full.arc(x, z, 8, 0, Math.PI * 2);
      full.moveTo(x - 12, z); full.lineTo(x + 12, z);
      full.moveTo(x, z - 12); full.lineTo(x, z + 12);
      full.stroke();
    }
  }
  return { draw, drawFull, places };
}
