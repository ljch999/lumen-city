import * as THREE from 'three';
import { bayGroundHeight } from './bay-island.js';

const point = (x, z) => ({ x, z });

export function createBayVisitors(scene) {
  // The inner edge of the ring is a pedestrian strip, separated from the road by the paving.
  const arc = (start, end) => Array.from({ length: 13 }, (_, i) => {
    const angle = THREE.MathUtils.lerp(start, end, i / 12);
    return point(820 - 132.5 * Math.cos(angle), -450 - 102.5 * Math.sin(angle));
  });
  const southArc = arc(-Math.PI / 24, -Math.PI / 2);
  const eastArc = arc(Math.PI, Math.PI * 1.5);
  const lab = [point(820, -340), point(820, -433), point(820, -442), point(825, -442), point(825, -450)];
  const routes = [
    { points: [point(450, -440), point(630, -440), point(675, -440), ...southArc, ...lab.slice(1)], capacity: 2, capacityGroup: 'bay-lab', pauseEnd: 10 },
    { points: [point(820, -265), ...lab], capacity: 2, capacityGroup: 'bay-lab', pauseEnd: 10 },
    { points: [point(990, -450), point(960, -450), ...eastArc, point(820, -340), point(820, -265)], capacity: 2, pauseEnd: 8 },
    { points: [point(820, -300), point(858, -300), point(875, -300), point(883, -300)], capacity: 1, pauseEnd: 10 },
  ];
  const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.02, 0.6), new THREE.MeshStandardMaterial({ color: 0xd9dfcf, roughness: 0.9 }), 14);
  stripes.name = 'Bay Island pedestrian crossings';
  const transform = new THREE.Object3D();
  for (let i = 0; i < 7; i += 1) {
    const offset = (i - 3) * 1.8;
    transform.position.set(820, bayGroundHeight(820, -340 + offset) + 0.09, -340 + offset);
    transform.rotation.y = 0; transform.updateMatrix(); stripes.setMatrixAt(i, transform.matrix);
    transform.position.set(960 + offset, bayGroundHeight(960 + offset, -450) + 0.09, -450);
    transform.rotation.y = Math.PI / 2; transform.updateMatrix(); stripes.setMatrixAt(i + 7, transform.matrix);
  }
  stripes.instanceMatrix.needsUpdate = true;
  stripes.receiveShadow = true;
  scene.add(stripes);
  return routes;
}
