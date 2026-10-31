const STANDARD = Object.freeze({ y: 0, z: 0 });
const VAN = Object.freeze({ y: 0.1, z: -0.6 });
export const DRIVER_SEAT = Object.freeze({ x: -0.34, y: 0, z: 0.1 });
export const STEERING_WHEEL = Object.freeze({ x: -0.34, y: 1.1, z: -0.46, pitch: -0.18, radius: 0.14 });

export function vehicleCabinOffset(vehicle) {
  return vehicle.userData.serviceVan ? VAN : STANDARD;
}
