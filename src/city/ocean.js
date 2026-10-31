import * as THREE from 'three';

// The sky uniforms are shared so the reflection follows the same day/night cycle.
export function createOceanMaterial(skyUniforms, coastX) {
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    time: { value: 0 },
    coastX: { value: coastX },
    zenith: skyUniforms.zenith,
    middle: skyUniforms.middle,
    horizon: skyUniforms.horizon,
    sunDirection: skyUniforms.sunDirection,
    moonDirection: skyUniforms.moonDirection,
    sunVisibility: skyUniforms.sunVisibility,
    moonVisibility: skyUniforms.moonVisibility,
  };
  return new THREE.ShaderMaterial({
    uniforms,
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
      uniform float time, coastX, sunVisibility, moonVisibility;
      uniform vec3 zenith, middle, horizon, sunDirection, moonDirection;
      varying vec3 worldPosition;

      vec3 reflectedSky(vec3 direction) {
        float height = direction.y;
        vec3 color = mix(horizon, middle, smoothstep(-0.04, 0.24, height));
        return mix(color, zenith, smoothstep(0.18, 0.8, height));
      }

      void main() {
        vec2 p = worldPosition.xz;
        float distanceToCamera = length(cameraPosition.xz - p);
        float detail = 1.0 - smoothstep(70.0, 420.0, distanceToCamera);
        vec2 direction0 = vec2(0.105, 0.054);
        vec2 direction1 = vec2(-0.19, 0.24);
        vec2 direction2 = vec2(0.48, 0.36);
        vec2 direction3 = vec2(-0.72, 0.91);
        vec2 direction4 = vec2(1.41, 1.02);
        vec2 direction5 = vec2(-1.57, 1.12);
        vec2 warped = p + 3.0 * vec2(
          sin(dot(p, vec2(0.027, -0.035)) + time * 0.11),
          sin(dot(p, vec2(0.022, 0.031)) - time * 0.14)
        );
        float wave0 = dot(warped, direction0) - time * 0.40;
        float wave1 = dot(warped, direction1) - time * 0.61;
        float wave2 = dot(warped, direction2) - time * 0.83;
        float wave3 = dot(warped, direction3) - time * 1.10;
        float wave4 = dot(warped, direction4) + 0.45 * sin(wave1) - time * 1.24;
        float wave5 = dot(warped, direction5) + 0.35 * sin(wave0) - time * 1.43;
        vec2 slope = 0.42 * direction0 * cos(wave0) + 0.17 * direction1 * cos(wave1);
        slope += detail * (0.08 * direction2 * cos(wave2) + 0.04 * direction3 * cos(wave3));
        slope += detail * (0.018 * direction4 * cos(wave4) + 0.014 * direction5 * cos(wave5));
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 view = normalize(cameraPosition - worldPosition);
        vec3 sky = reflectedSky(reflect(-view, normal));
        float daylight = clamp(dot(middle, vec3(0.24, 0.64, 0.12)) * 2.15, 0.0, 1.0);
        vec3 body = mix(vec3(0.014, 0.042, 0.055), vec3(0.028, 0.145, 0.18), daylight);
        body *= 1.0 + 0.07 * sin(wave0) + 0.035 * sin(wave1);
        float fresnel = 0.09 + 0.63 * pow(1.0 - max(dot(view, normal), 0.0), 3.0);
        vec3 color = mix(body, sky, fresnel);

        vec3 sunHalf = normalize(view + sunDirection);
        vec3 moonHalf = normalize(view + moonDirection);
        float sunAngle = max(dot(normal, sunHalf), 0.0);
        float moonAngle = max(dot(normal, moonHalf), 0.0);
        float sunGlint = (pow(sunAngle, 180.0) * 0.58 + pow(sunAngle, 36.0) * 0.08) * sunVisibility;
        float moonGlint = (pow(moonAngle, 160.0) * 0.22 + pow(moonAngle, 32.0) * 0.035) * moonVisibility;
        color += sunGlint * vec3(1.0, 0.75, 0.52) + moonGlint * vec3(0.47, 0.66, 0.82);

        float shoreline = 1.0 - smoothstep(0.4, 4.0, max(0.0, p.x - coastX));
        float crest = smoothstep(0.76, 0.97, sin(p.y * 0.28 + wave1 * 0.35 + time * 0.38));
        color += shoreline * crest * mix(vec3(0.008, 0.014, 0.015), vec3(0.05, 0.065, 0.06), daylight);
        gl_FragColor = vec4(color, 1.0);
        #include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, horizon, 0.8 * smoothstep(450.0, 1800.0, distanceToCamera));
      }
    `,
  });
}
