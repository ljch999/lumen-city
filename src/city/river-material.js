import * as THREE from 'three';

export function createRiverMaterial(sky, time) {
  if (!sky?.zenith || !sky.middle || !sky.horizon || !sky.sunDirection || !sky.moonDirection || !sky.sunVisibility || !sky.moonVisibility || !time) {
    throw new Error('城市河流需要天空和时间数据');
  }
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time,
      zenith: sky.zenith,
      middle: sky.middle,
      horizon: sky.horizon,
      sunDirection: sky.sunDirection,
      moonDirection: sky.moonDirection,
      sunVisibility: sky.sunVisibility,
      moonVisibility: sky.moonVisibility,
    },
    fog: true,
    toneMapped: false,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 worldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        worldPosition = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float time, sunVisibility, moonVisibility;
      uniform vec3 zenith, middle, horizon, sunDirection, moonDirection;
      varying vec3 worldPosition;
      void main() {
        vec2 p = worldPosition.xz;
        float cameraDistance = length(cameraPosition.xz - p);
        float detail = 1.0 - smoothstep(65.0, 320.0, cameraDistance);
        float a = dot(p, vec2(0.18, 0.055)) - time * 0.43;
        float b = dot(p, vec2(0.36, -0.29)) - time * 0.72;
        float c = dot(p, vec2(0.75, 0.62)) - time * 1.03;
        vec2 slope = vec2(0.18, 0.055) * cos(a) * 0.22;
        slope += detail * (vec2(0.36, -0.29) * cos(b) * 0.09 + vec2(0.75, 0.62) * cos(c) * 0.025);
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 view = normalize(cameraPosition - worldPosition);
        vec3 reflection = reflect(-view, normal);
        vec3 sky = mix(horizon, middle, smoothstep(-0.04, 0.24, reflection.y));
        sky = mix(sky, zenith, smoothstep(0.18, 0.8, reflection.y));
        float daylight = clamp(dot(middle, vec3(0.24, 0.64, 0.12)) * 2.15, 0.0, 1.0);
        vec3 water = mix(vec3(0.024, 0.065, 0.075), vec3(0.04, 0.18, 0.18), daylight);
        water *= 1.0 + 0.075 * sin(a) + detail * (0.035 * sin(b) + 0.02 * sin(c));
        float fresnel = 0.10 + 0.55 * pow(1.0 - max(dot(view, normal), 0.0), 3.0);
        vec3 color = mix(water, sky, fresnel);
        float sun = pow(max(dot(normal, normalize(view + sunDirection)), 0.0), 96.0) * sunVisibility;
        float moon = pow(max(dot(normal, normalize(view + moonDirection)), 0.0), 85.0) * moonVisibility;
        color += sun * vec3(0.20, 0.15, 0.10) + moon * vec3(0.05, 0.07, 0.09);
        gl_FragColor = vec4(color, 1.0);
        #include <fog_fragment>
      }
    `,
  });
}
