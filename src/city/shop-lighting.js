import * as THREE from 'three';

export function createShopLighting(scene, records) {
  const shops = records.filter((record) => record.type.startsWith('rowhouse') || record.type.startsWith('residential') || record.type.startsWith('hotel'));
  const light = new THREE.PointLight(0xffddb0, 45, 18, 2);
  light.visible = false;
  scene.add(light);
  let active = null;
  return (position) => {
    const shop = position.y < 4.2 && shops.find((record) => {
      const direction = record.rotation === 0 ? 1 : -1;
      const x = (position.x - record.x) * direction / record.scaleX;
      const z = (position.z - record.z) * direction / record.scaleZ;
      return record.type.startsWith('residential') || record.type.startsWith('hotel')
        ? Math.abs(x) < 9.9 && z > -9.3 && z < 9.5
        : Math.abs(x) < 3.2 && z > -8.5 && z < 8.5;
    });
    light.visible = Boolean(shop);
    if (shop && shop !== active) {
      light.position.set(shop.x, 2.8 * shop.scaleY, shop.z);
      active = shop;
    }
  };
}
