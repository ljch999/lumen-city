export function configureRoadWeather(material) {
  const wetness = { value: 0 };
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cityRoadWetness = wetness;
    shader.uniforms.cityRoadTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCityRoadPosition;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec4 asphaltPosition = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          asphaltPosition = instanceMatrix * asphaltPosition;
        #endif
        vCityRoadPosition = (modelMatrix * asphaltPosition).xz;
        vMapUv = vCityRoadPosition / 6.0;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCityRoadPosition;\nuniform float cityRoadWetness;\nuniform float cityRoadTime;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cityPuddle = 0.0;
        if (cityRoadWetness > 0.001) {
          vec2 p = vCityRoadPosition * 0.11;
          float field = sin(p.x + 0.55 * sin(p.y * 1.35))
            + sin(p.y * 1.23 + 0.7 * cos(p.x * 0.82))
            + 0.45 * sin((p.x + p.y) * 1.87);
          cityPuddle = smoothstep(0.35, 1.05, field) * cityRoadWetness;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.84, 0.9), cityPuddle * 0.65);
          vec2 grid = vCityRoadPosition * 1.1;
          float footprint = max(fwidth(grid.x), fwidth(grid.y));
          if (cityPuddle > 0.01) {
            vec2 cell = floor(grid);
            vec2 center = vec2(sin(cell.x * 0.87 + cell.y * 1.35), cos(cell.x * 1.72 - cell.y * 0.91)) * 0.22;
            float phase = fract(cityRoadTime * 0.7 + sin(cell.x * 2.7 + cell.y * 4.1) * 0.5 + 0.5);
            float edge = max(0.012, footprint * 0.7);
            float ring = (1.0 - smoothstep(edge, edge * 2.0, abs(length(fract(grid) - 0.5 - center) - phase * 0.5)))
              * (1.0 - smoothstep(0.04, 0.18, footprint));
            diffuseColor.rgb += vec3(0.018, 0.026, 0.03) * ring * (1.0 - phase) * cityPuddle;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.12, cityPuddle * 0.85);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
        reflectedLight.indirectSpecular += vec3(0.025, 0.038, 0.047) * cityPuddle * grazing;`);
  };
  return (value, elapsed) => { wetness.value = value; time.value = elapsed; };
}
