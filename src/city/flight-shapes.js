export function interval(start, delta, minimum, maximum) {
  if (!delta) return start > minimum && start < maximum ? [-Infinity, Infinity] : null;
  const a = (minimum - start) / delta, b = (maximum - start) / delta;
  return [Math.min(a, b), Math.max(a, b)];
}

export function rectangleInterval(x, z, dx, dz, minX, maxX, minZ, maxZ) {
  const a = interval(x, dx, minX, maxX), b = interval(z, dz, minZ, maxZ);
  if (!a || !b) return null;
  const enter = Math.max(a[0], b[0]), exit = Math.min(a[1], b[1]);
  return enter < exit ? [enter, exit] : null;
}

export function horizontalInterval(position, delta, box, r) {
  const { x, z } = position, { x: dx, z: dz } = delta;
  const intervals = [rectangleInterval(x, z, dx, dz, box.minX - r, box.maxX + r, box.minZ, box.maxZ),
    rectangleInterval(x, z, dx, dz, box.minX, box.maxX, box.minZ - r, box.maxZ + r)];
  const length = dx * dx + dz * dz;
  for (const cx of [box.minX, box.maxX]) for (const cz of [box.minZ, box.maxZ]) {
    const rx = x - cx, rz = z - cz, c = rx * rx + rz * rz - r * r;
    if (!length) {
      if (c < 0) intervals.push([-Infinity, Infinity]);
      continue;
    }
    const b = rx * dx + rz * dz, discriminant = b * b - length * c;
    if (discriminant > 0) {
      const root = Math.sqrt(discriminant);
      intervals.push([(-b - root) / length, (-b + root) / length]);
    }
  }
  const hits = intervals.filter(Boolean);
  return hits.length ? [Math.min(...hits.map((part) => part[0])), Math.max(...hits.map((part) => part[1]))] : null;
}
