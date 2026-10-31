import * as THREE from 'three';

export function createVehicleLighting(scene) {
  const rig = new THREE.Group();
  rig.name = 'driven vehicle lighting';
  rig.visible = false;
  scene.add(rig);
  const headlights = [-1, 1].map((side) => {
    const target = new THREE.Object3D();
    const light = new THREE.SpotLight(0xffefcf, 0, 45, 0.34, 0.55, 2);
    light.name = 'vehicle headlight';
    light.target = target;
    target.position.set(side * 1.05, 0.05, -17);
    rig.add(light, target);
    return { side, light };
  });
  const brakeMaterial = new THREE.MeshBasicMaterial({ color: 0xff3025, toneMapped: false });
  const brake = new THREE.Group();
  brake.name = 'vehicle brake lights';
  brake.visible = false;
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.085), brakeMaterial);
    lamp.userData.side = side;
    brake.add(lamp);
  }
  rig.add(brake);
  return {
    update(vehicle, width, length, trafficCar, hour, braking) {
      const night = THREE.MathUtils.clamp(hour < 12 ? (7 - hour) / 2 : (hour - 17) / 3, 0, 1);
      rig.position.copy(vehicle.position);
      rig.quaternion.copy(vehicle.quaternion);
      rig.visible = true;
      for (const { side, light } of headlights) {
        light.position.set(side * width * 0.5, 0.7, -length + 0.08);
        light.visible = night > 0.001;
        light.intensity = 1200 * night;
      }
      const rear = trafficCar ? ([2.1, 1.91, 2.08, 2.12, 2.08][trafficCar.vehicleType] + 0.045) * trafficCar.size.z : 2.245;
      const rearSide = trafficCar ? 0.6 * trafficCar.size.x : 0.67;
      const rearHeight = trafficCar ? 0.67 * trafficCar.size.y : 0.70;
      for (const lamp of brake.children) lamp.position.set(lamp.userData.side * rearSide, rearHeight, rear);
      brake.visible = braking;
    },
    hide() { rig.visible = false; },
  };
}
