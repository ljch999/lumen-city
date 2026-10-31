export function createMapViewport(extent) {
  let zoom = 1, x = 0, z = 0;
  const span = () => extent * 2 / zoom;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function centerOn(point) {
    const limit = extent - span() / 2;
    x = clamp(point.x, -limit, limit);
    z = clamp(point.z, -limit, limit);
  }
  function worldAt(u, v) {
    return { x: x + (u - 0.5) * span(), z: z + (v - 0.5) * span() };
  }
  function project(point) {
    return { x: (point.x - x) / span() + 0.5, y: (point.z - z) / span() + 0.5 };
  }
  return {
    get zoom() { return zoom; },
    get span() { return span(); },
    get center() { return { x, z }; },
    worldAt,
    project,
    centerOn,
    zoomAt(value, u = 0.5, v = 0.5) {
      const anchor = worldAt(u, v);
      zoom = clamp(value, 1, 16);
      centerOn({ x: anchor.x - (u - 0.5) * span(), z: anchor.z - (v - 0.5) * span() });
    },
    reveal(point) {
      const p = project(point), margin = 0.08;
      const shiftX = p.x < margin ? p.x - margin : p.x > 1 - margin ? p.x - (1 - margin) : 0;
      const shiftZ = p.y < margin ? p.y - margin : p.y > 1 - margin ? p.y - (1 - margin) : 0;
      centerOn({ x: x + shiftX * span(), z: z + shiftZ * span() });
    },
  };
}
