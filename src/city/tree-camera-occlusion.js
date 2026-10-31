import * as THREE from 'three';

const tree = { focus: { value: new THREE.Vector3() }, enabled: { value: 0 }, rangeSquared: { value: 0 }, focusRadius: { value: 0 } };
const narrowProp = { focus: { value: new THREE.Vector3() }, enabled: { value: 0 }, rangeSquared: { value: 0 }, focusRadius: { value: 0 } };
const prepared = new WeakSet();

function setFocus(state, position, cameraPosition, radius) {
  state.enabled.value = position ? 1 : 0;
  if (position) {
    state.focus.value.copy(position);
    state.focusRadius.value = radius;
    state.rangeSquared.value = Math.max(3, state.focus.value.distanceTo(cameraPosition) + radius) ** 2;
  }
}

export function setTreeCameraFocus(position, cameraPosition, radius) { setFocus(tree, position, cameraPosition, radius); }
export function setNarrowPropCameraFocus(position, cameraPosition, radius) { setFocus(narrowProp, position, cameraPosition, radius); }

function prepareMaterial(material, state, fadeAroundCamera) {
  if (prepared.has(material)) return;
  prepared.add(material);
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey.bind(material);
  material.alphaToCoverage = true;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    const gl = renderer.getContext();
    const multisampled = gl.getParameter(gl.SAMPLES) > 1;
    const vertex = '#include <project_vertex>', fragment = '#include <clipping_planes_fragment>', output = '#include <opaque_fragment>';
    if (!shader.vertexShader.includes(vertex) || !shader.fragmentShader.includes(fragment) || !shader.fragmentShader.includes(output)) {
      throw new Error('城市树木材质缺少镜头遮挡所需的着色器片段');
    }
    shader.uniforms.cityTreeFocus = state.focus;
    shader.uniforms.cityTreeCameraEnabled = state.enabled;
    shader.uniforms.cityTreeCameraRangeSquared = state.rangeSquared;
    shader.uniforms.cityTreeFocusRadius = state.focusRadius;
    shader.vertexShader = `varying vec3 cityTreeWorldPosition;\n${shader.vertexShader}`.replace(vertex, `
      vec4 cityTreePosition = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        cityTreePosition = batchingMatrix * cityTreePosition;
      #endif
      #ifdef USE_INSTANCING
        cityTreePosition = instanceMatrix * cityTreePosition;
      #endif
      cityTreeWorldPosition = (modelMatrix * cityTreePosition).xyz;
      ${vertex}`);
    shader.fragmentShader = `uniform vec3 cityTreeFocus;\nuniform float cityTreeCameraEnabled;\nuniform float cityTreeCameraRangeSquared;\nuniform float cityTreeFocusRadius;\nvarying vec3 cityTreeWorldPosition;\n${shader.fragmentShader}`.replace(fragment, `${fragment}
      float cityTreeOpacity = 1.0;
      if (cityTreeCameraEnabled > 0.5) {
        vec3 cityTreeFromCamera = cityTreeWorldPosition - cameraPosition;
        float cityTreeDistanceSquared = dot(cityTreeFromCamera, cityTreeFromCamera);
        if (cityTreeDistanceSquared < cityTreeCameraRangeSquared) {
          vec3 cityTreeView = cameraPosition - cityTreeFocus;
          float cityTreeLengthSquared = dot(cityTreeView, cityTreeView);
          float cityTreeAlong = dot(cityTreeWorldPosition - cityTreeFocus, cityTreeView) / max(cityTreeLengthSquared, 0.0001);
          ${fadeAroundCamera ? 'cityTreeOpacity = smoothstep(1.1, 3.0, sqrt(cityTreeDistanceSquared));' : ''}
          if (cityTreeAlong > 0.0 && cityTreeAlong < 1.0) {
            float cityTreeRadius = cityTreeFocusRadius * (1.0 - cityTreeAlong);
            vec3 cityTreeNearest = cityTreeFocus + cityTreeAlong * cityTreeView;
            float cityTreeDistance = distance(cityTreeWorldPosition, cityTreeNearest);
            cityTreeOpacity = min(cityTreeOpacity, mix(0.12, 1.0, smoothstep(cityTreeRadius * 0.72, cityTreeRadius, cityTreeDistance)));
          }
          if (cityTreeOpacity < 0.001) discard;
          ${multisampled ? '' : `
            vec2 cityTreePixel = mod(floor(gl_FragCoord.xy), 4.0);
            float cityTreeThreshold = (mod(cityTreePixel.x, 2.0) * 8.0 + mod(cityTreePixel.y, 2.0) * 4.0 +
              mod(floor(cityTreePixel.x / 2.0) + floor(cityTreePixel.y / 2.0), 2.0) * 2.0 + floor(cityTreePixel.y / 2.0) + 0.5) / 16.0;
            if (cityTreeOpacity < cityTreeThreshold) discard;`}
        }
      }`).replace(output, `diffuseColor.a = ${multisampled ? 'cityTreeOpacity' : '1.0'};\n${output}`);
  };
  material.customProgramCacheKey = () => `${cacheKey()}|city-camera-${fadeAroundCamera ? 'tree' : 'narrow-prop'}`;
  material.needsUpdate = true;
}

export function prepareTreeCameraMaterial(material) { prepareMaterial(material, tree, true); }
export function prepareNarrowPropCameraMaterial(material) { prepareMaterial(material, narrowProp, false); }
