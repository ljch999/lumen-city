import * as THREE from 'three';
import { createBuilding, createPrismOffice, createWestMaterialOffice, createHelioTower, createAtelierTower } from './buildings.js';
import { COASTAL_PARK_HOTEL } from './coastal-park-hotel.js';
import { COASTAL_MARKET } from './coastal-market.js';
import { PRISM_LAB } from './prism-lab.js';
import { HELIO_ENERGY } from './helio-energy.js';
import { ATELIER_STUDIO } from './atelier-studio.js';
import { LOOP_WORKS, createLoopWorks } from './loop-works.js';
import { WEST_MATERIAL_LAB } from './west-material-lab.js';
import { HARBOR_STATION, createHarborStation } from './harbor-station.js';
import { DRIFT_ROBOTICS, createDriftRobotics } from './drift-robotics.js';
import { COVE_CAFE, createCoveCafe } from './cove-cafe.js';
import { SIGNAL_STUDIO, createSignalStudio } from './signal-studio.js';
import { WEAVE_WORKSHOP, createWeaveWorkshop } from './weave-workshop.js';
import { SPOKE_CYCLE, createSpokeCycle } from './spoke-cycle.js';
import { VIA_HALL, createViaHall } from './via-rest-hall.js';
import { VEIL_PAVILION, createVeilPavilion, createVeilRoofGeometry, createVeilGableGeometry } from './veil-pavilion.js';
import { ATLAS_TOWER, createAtlasTower } from './atlas-tower.js';
import { SHELL_STATION, createShellStation, createShellRoofGeometry } from './shell-station.js';
import { AERO_STATION, createAeroStation } from './aero-wind-station.js';
import { RINSE_LAUNDRY, createRinseLaundry, createRinseRoofGeometry } from './rinse-laundry.js';
import { COURT_RESIDENCE, createCourtResidence } from './court-residence.js';
import { MOSAIC_MARKET, createMosaicMarket } from './mosaic-market.js';
import { ZENITH_PLANETARIUM, createZenithPlanetarium } from './zenith-planetarium.js';
import { VERDE_NURSERY, createVerdeNursery } from './verde-nursery.js';
import { HOVER_DELIVERY, createHoverDelivery } from './hover-delivery.js';
import { GRAIN_CANTEEN, createGrainCanteen } from './grain-canteen.js';
import { VOLT_CENTER, VOLT_FACADE_FINS, createVoltCenter } from './volt-center.js';
import { LUME_SALON, createLumeSalon } from './lume-salon.js';
import { IRIS_OPTICS, createIrisOptics } from './iris-optics.js';
import { CIRCUIT_WORKSHOP, createCircuitWorkshop } from './circuit-workshop.js';
import { FORM_STUDIO, createFormStudio } from './form-maker-studio.js';
import { RELAY_CENTER, createRelayCenter } from './relay-center.js';
import { CORE_CENTER, createCoreCenter } from './core-data-center.js';
import { GRID_STATION, createGridStation } from './grid-energy-station.js';
import { SWITCH_PAVILION, createSwitchPavilion, createSwitchRoofGeometry, createSwitchGableGeometry } from './switch-rail-pavilion.js';
import { ACCESS_CENTER, createAccessCenter } from './access-center.js';
import { PLUVIA_CENTER, PLUVIA_TANKS, createPluviaCenter } from './pluvia-flood-center.js';
import { PHARMACY, createPharmacy } from './pharmacy.js';
import { MARKET_HALL, createMarketHall } from './market-hall.js';
import { WORKSPACE_OFFICE, createWorkspaceOffice } from './workspace-office.js';
import { NORTHLINE_OFFICE, createNorthlineOffice } from './northline-office.js';
import { createUrbanLandmark } from './urban-landmarks.js';
import { createStreetLamp, createTree, createPalm, createBench, createPlanter, createVehicle } from './street.js';
import { createArterialForecourt, createArterialFrontage, FRONTAGE_TREE_BASE, FRONTAGE_TREE_SCALE } from './arterial-frontage.js';
import { createBuildingProxy, createGableGeometry, createRowFacadeTexture } from './building-proxies.js';
import { createSpatialIndex } from './spatial.js';
import { createNeighborhoodBuilding, setNeighborhoodLighting } from './residential-neighborhood.js';
import { COASTAL_RESIDENCE } from './coastal-residence.js';
import { createInnovationCenter, setInnovationLighting } from './innovation-center.js';
import { createWestportFreight, setWestportLighting } from './westport-freight.js';
import { createCinema, updateCinema } from './cinema.js';
import { createCityHotel, createCityHotelProxy, setHotelLighting } from './city-hotel.js';
import { createShoppingArcade, createShoppingArcadeProxy, setShoppingArcadeLighting } from './shopping-arcade.js';
import { createEcoPavilion, createEcoPavilionProxy, setEcoPavilionLighting } from './eco-pavilion.js';
import { createTerracedParking, createTerracedParkingProxy, setTerracedParkingLighting } from './terraced-parking.js';
import { createMobilityCenter, createMobilityCenterProxy, createMobilityRoofProxyGeometry, setMobilityCenterLighting } from './mobility-center.js';
import { createAuraCafe, createAuraCafeProxy, setAuraCafeLighting } from './aura-cafe.js';
import { createNovaServiceStation, createNovaServiceProxy, setNovaServiceLighting } from './nova-service-station.js';
import { createPulseFitness, createPulseFitnessProxy, setPulseFitnessLighting, updatePulseFitnessScreen } from './pulse-fitness.js';
import { createSkyForum, createSkyForumProxy, setSkyForumLighting } from './sky-forum.js';
import { createFuturePavilion, createFuturePavilionProxy, setFuturePavilionLighting } from './future-pavilion.js';
import { createBasketballCourt, createBasketballCourtProxy, setBasketballCourtLighting } from './basketball-court.js';
import { createTransitHall, createTransitHallProxy, setTransitHallLighting } from './transit-hall.js';
import { createLightArtCenter, createLightArtCenterProxy, setLightArtLighting } from './light-art-center.js';
import { createParcelCenter, createParcelCenterProxy, setParcelCenterLighting } from './parcel-center.js';
import { createResonanceHall, createResonanceHallProxy, setResonanceHallLighting } from './resonance-hall.js';
import { createTideQuarter, createTideQuarterProxy, setTideQuarterLighting } from './tide-quarter.js';
import { createNightDiner, createNightDinerProxy, setNightDinerLighting } from './night-diner.js';
import { createNeonArcade, createNeonArcadeProxy, setArcadeLighting } from './neon-arcade.js';
import { createNexusShowroom, createNexusShowroomProxy, setShowroomLighting } from './nexus-showroom.js';

export const WORLD_LIMIT = 1080;
export const NORTH_EDGE_ROAD_Z = -WORLD_LIMIT + 5.5;
export const NORTH_EDGE_ROAD_WIDTH = 7;
export const BLOCK_SIZE = 45;
export const CHUNK_SIZE = 90;
export const CITY_START = { x: 10.5, z: 35 };
export const CROSSWALK_OFFSET = 0.5;
export const CROSSWALK_DEPTH = 2.2;
export const COAST_X = 450;
const FLIGHT_SWEEP_TYPES = new Set(['helioEnergy', 'prismLab', 'harborStation', 'coveCafe', 'driftRobotics', 'signalStudio', 'spokeCycle', 'weaveWorkshop', 'viaHall', 'atlasTower', 'veilPavilion', 'shellStation', 'residential', 'residentialGarden', 'residentialRiver', 'residentialRiverCoastal', 'hotel', 'hotelHarbor', 'hotelPark', 'hotelParkCoastal', 'aeroStation', 'rinseLaundry', 'courtResidence', 'mosaicMarket', 'zenithPlanetarium', 'verdeNursery', 'hoverDelivery', 'grainCanteen', 'voltCenter', 'lumeSalon', 'irisOptics', 'circuitWorkshop', 'formStudio', 'relayCenter', 'coreCenter', 'gridStation', 'switchPavilion', 'accessCenter', 'pluviaCenter', 'pharmacy', 'marketHall', 'workspaceOffice', 'northlineOffice']);
export const BAY_ISLAND = { minX: 630, maxX: 1010, minZ: -600, maxZ: -240, bridgeZ: -450, bridgeHalfWidth: 12, bridgeOverlap: 4 };
const BAY_CENTER = { x: (BAY_ISLAND.minX + BAY_ISLAND.maxX) / 2, z: (BAY_ISLAND.minZ + BAY_ISLAND.maxZ) / 2 };
const BAY_HALF_X = (BAY_ISLAND.maxX - BAY_ISLAND.minX) / 2;
const BAY_HALF_Z = (BAY_ISLAND.maxZ - BAY_ISLAND.minZ) / 2;
const BAY_COAST_SEGMENTS = 144;
const angleDistance = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// A single coastline is shared by the walkable surface, its visible mesh and the map.
export const BAY_COAST = Array.from({ length: BAY_COAST_SEGMENTS }, (_, index) => {
  const angle = index * Math.PI * 2 / BAY_COAST_SEGMENTS, dx = Math.cos(angle), dz = Math.sin(angle);
  const rounded = 1 / (Math.abs(dx / BAY_HALF_X) ** 6 + Math.abs(dz / BAY_HALF_Z) ** 6) ** (1 / 6);
  const clearFacilities = Math.min(angleDistance(angle, -2.985), angleDistance(angle, -0.166), angleDistance(angle, Math.PI / 2));
  const naturalShore = THREE.MathUtils.smoothstep(clearFacilities, 0.2, 0.5);
  const ripple = 3.5 * Math.sin(angle * 3 + 0.4) + 2 * Math.sin(angle * 7 - 0.8);
  const coves = 22 * (1 - THREE.MathUtils.smoothstep(angleDistance(angle, 0.35), 0, 0.25))
    + 16 * (1 - THREE.MathUtils.smoothstep(angleDistance(angle, -1.3), 0, 0.24))
    + 16 * (1 - THREE.MathUtils.smoothstep(angleDistance(angle, 2.45), 0, 0.22));
  const bounds = Math.min(BAY_HALF_X / Math.abs(dx), BAY_HALF_Z / Math.abs(dz));
  const distance = Math.min(rounded + naturalShore * (ripple - coves), bounds);
  return { x: BAY_CENTER.x + dx * distance, z: BAY_CENTER.z + dz * distance };
});
export const PIER = { minX: 450, maxX: 540, minZ: 184.5, maxZ: 220.5 };
export const PARK = { minX: -360, maxX: -225, minZ: -135, maxZ: 0 };
export const AIRPORT = { minX: -990, maxX: -630, minZ: -990, maxZ: -630 };
export const RESERVE = { minX: -990, maxX: -630, minZ: -360, maxZ: 0 };
export const STADIUM = { minX: -450, maxX: -180, minZ: 270, maxZ: 495 };
export const SKYLINE = { minX: -180, maxX: -90, minZ: -90, maxZ: 0 };
export const STATION = { minX: -450, maxX: -270, minZ: -630, maxZ: -540 };
export const MARKET = { minX: -405, maxX: -270, minZ: -315, maxZ: -180 };
export const WATERFRONT = { minX: 405, maxX: 450, minZ: 270, maxZ: 450 };
export const FIRE_STATION = { minX: 11, maxX: 34, minZ: -124, maxZ: -101 };
export const LIBRARY = { minX: 236, maxX: 259, minZ: 11, maxZ: 34 };
export const POLICE_STATION = { minX: -34, maxX: -11, minZ: -124, maxZ: -101 };
export const MEDICAL_CENTER = { minX: 146, maxX: 169, minZ: -124, maxZ: -101 };
export const INNOVATION_CENTER = { minX: 101, maxX: 124, minZ: -124, maxZ: -101 };
export const CINEMA = { minX: 101, maxX: 124, minZ: 11, maxZ: 34 };
export const CITY_HOTEL = { minX: 191, maxX: 214, minZ: -214, maxZ: -191 };
export const SHOPPING_ARCADE = { minX: 145, maxX: 170, minZ: -215, maxZ: -190 };
export const ECO_PAVILION = { minX: 235, maxX: 260, minZ: -215, maxZ: -190 };
export const TERRACED_PARKING = { minX: 52.5, maxX: 82.5, minZ: -217.5, maxZ: -187.5 };
export const MOBILITY_CENTER = { minX: -485, maxX: -460, minZ: 595, maxZ: 620 };
export const AURA_CAFE = { minX: 145.5, maxX: 169.5, minZ: -169.5, maxZ: -145.5 };
export const NOVA_SERVICE_STATION = { minX: 189.5, maxX: 215.5, minZ: -170.5, maxZ: -144.5 };
export const PULSE_FITNESS = { minX: -124.5, maxX: -100.5, minZ: -124.5, maxZ: -100.5 };
export const SKY_FORUM = { minX: 99.5, maxX: 125.5, minZ: -217.5, maxZ: -187.5 };
export const FUTURE_PAVILION = { minX: 145, maxX: 170, minZ: -260, maxZ: -235 };
export const LIGHT_ART_CENTER = { minX: 190.2, maxX: 214.8, minZ: -79.8, maxZ: -55.2 };
export const BASKETBALL_COURT = { minX: 144.9, maxX: 170.1, minZ: 11, maxZ: 34 };
export const TRANSIT_HALL = { minX: 147.3, maxX: 167.7, minZ: -33.5, maxZ: -11.5 };
export const PARCEL_CENTER = { minX: -214, maxX: -191, minZ: -484, maxZ: -461 };
export const RESONANCE_HALL = { minX: 280, maxX: 305, minZ: -125, maxZ: -100 };
export const NIGHT_DINER = { minX: -34, maxX: -11, minZ: -214, maxZ: -191 };
export const NEON_ARCADE = { minX: -170, maxX: -145, minZ: -170, maxZ: -145 };
export const NEXUS_SHOWROOM = { minX: 55, maxX: 80, minZ: -170, maxZ: -145 };
export const TIDE_QUARTER = { minX: 270, maxX: 360, minZ: 360, maxZ: 450 };
export const NEIGHBORHOOD = { minX: -630, maxX: -540, minZ: -900, maxZ: -810 };
export const WESTPORT_FREIGHT = { minX: -630, maxX: -540, minZ: 630, maxZ: 720 };
export const CITY_GARDEN = { minX: 135, maxX: 270, minZ: 225, maxZ: 360 };
export const RAIL_Z = -619;
export const RAIL_CROSSING_HALF_LENGTH = 5.5;
export const RAIL_CROSSING_FLAT_HALF_LENGTH = 1.2;
export const SPECIAL_AREAS = [PARK, AIRPORT, RESERVE, STADIUM, SKYLINE, STATION, MARKET, WATERFRONT, CITY_GARDEN];
export const RIVER_HALF_WIDTH = 19;
export const arterialZ = (x) => -350 + x * 0.25 + 40 * Math.sin(x / 240);
export const ARTERIAL_HALF_WIDTH = 14;
export const isArterial = (x, z, margin = 0) => x >= -WORLD_LIMIT && x < COAST_X && Math.abs(z - arterialZ(x)) < ARTERIAL_HALF_WIDTH + margin;
export const isRailCorridor = (x, z, margin = 0) => x >= -WORLD_LIMIT && x < COAST_X && Math.abs(z - RAIL_Z) < 4 + margin;
export const riverCenter = (x) => 120 + 27 * Math.sin((x + 90) / 260) + 10 * Math.sin(x / 95);
export const isRiver = (x, z) => x >= -WORLD_LIMIT && x < COAST_X && Math.abs(z - riverCenter(x)) < RIVER_HALF_WIDTH;
export function bridgeAt(x) {
  const center = Math.round(x / 135) * 135;
  return center >= -WORLD_LIMIT && center < COAST_X && Math.abs(x - center) < roadWidth(center) / 2 - 0.8;
}

export const roadWidth = (center) => center === 0 ? 18 : Math.abs(center) % 135 === 0 ? 16 : 10;
export const insidePark = (x, z) => x > PARK.minX && x < PARK.maxX && z > PARK.minZ && z < PARK.maxZ;
export const insideArea = (area, x, z) => x > area.minX && x < area.maxX && z > area.minZ && z < area.maxZ;
export function isBayIsland(x, z) {
  const area = BAY_ISLAND;
  if (x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ) return false;
  let angle = Math.atan2(z - BAY_CENTER.z, x - BAY_CENTER.x);
  if (angle < 0) angle += Math.PI * 2;
  const index = Math.floor(angle * BAY_COAST_SEGMENTS / (Math.PI * 2)) % BAY_COAST_SEGMENTS;
  const a = BAY_COAST[index], b = BAY_COAST[(index + 1) % BAY_COAST_SEGMENTS];
  return (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) >= -0.000001;
}
export const isBayBridge = (x, z) => x >= COAST_X && x <= BAY_ISLAND.minX + BAY_ISLAND.bridgeOverlap && Math.abs(z - BAY_ISLAND.bridgeZ) <= BAY_ISLAND.bridgeHalfWidth;
export const insideReserved = (x, z) => SPECIAL_AREAS.some((area) => insideArea(area, x, z));

export function railCrossingHeight(x, z) {
  const distance = Math.abs(z - RAIL_Z);
  if (x < -WORLD_LIMIT || x >= COAST_X || distance > RAIL_CROSSING_HALF_LENGTH) return null;
  const road = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE;
  if (road < -WORLD_LIMIT || road >= COAST_X || Math.abs(x - road) > roadWidth(road) / 2 || insideArea(STATION, road, RAIL_Z)) return null;
  const slope = Math.min(1, (RAIL_CROSSING_HALF_LENGTH - distance) / (RAIL_CROSSING_HALF_LENGTH - RAIL_CROSSING_FLAT_HALF_LENGTH));
  return 0.005 + 0.32 * slope;
}

export function districtAt(x, z) {
  if (x > COAST_X) {
    if (isBayIsland(x, z)) return '海屿生态湾';
    if (isBayBridge(x, z)) return '海屿大桥';
    const pierCenter = (PIER.minZ + PIER.maxZ) / 2;
    const pierHalfWidth = x < PIER.maxX - 15 ? 6 : (PIER.maxZ - PIER.minZ) / 2;
    if (x < PIER.maxX && Math.abs(z - pierCenter) < pierHalfWidth) return '滨海观景码头';
    return '东岸海域';
  }
  if (insidePark(x, z)) return '中央绿洲公园';
  if (insideArea(AIRPORT, x, z)) return '霓光国际机场';
  if (insideArea(RESERVE, x, z)) return '西山森林公园';
  if (insideArea(STADIUM, x, z)) return '城市体育中心';
  if (insideArea(SKYLINE, x, z)) return '云际塔广场';
  if (insideArea(STATION, x, z)) return '霓光中央车站';
  if (insideArea(MARKET, x, z)) return '云廊里街区';
  if (insideArea(WATERFRONT, x, z)) return '滨海探索长廊';
  if (insideArea(FIRE_STATION, x, z)) return '霓光消防站';
  if (insideArea(LIBRARY, x, z)) return '霓光图书馆';
  if (insideArea(POLICE_STATION, x, z)) return '霓光警察局';
  if (insideArea(MEDICAL_CENTER, x, z)) return '霓光医疗中心';
  if (insideArea(INNOVATION_CENTER, x, z)) return '灵枢创新中心';
  if (insideArea(CINEMA, x, z)) return '霓光影城';
  if (insideArea(CITY_HOTEL, x, z)) return '极光酒店';
  if (insideArea(SHOPPING_ARCADE, x, z)) return '星岸商业廊街';
  if (insideArea(ECO_PAVILION, x, z)) return '绿境生态展览馆';
  if (insideArea(TERRACED_PARKING, x, z)) return '星环停车中心';
  if (insideArea(MOBILITY_CENTER, x, z)) return '西港出行体验中心';
  if (insideArea(AURA_CAFE, x, z)) return '曙光咖啡馆';
  if (insideArea(NOVA_SERVICE_STATION, x, z)) return '星跃汽车服务站';
  if (insideArea(PULSE_FITNESS, x, z)) return '脉动健身中心';
  if (insideArea(SKY_FORUM, x, z)) return '云阶城市展望中心';
  if (insideArea(FUTURE_PAVILION, x, z)) return '星枢城市未来馆';
  if (insideArea(LIGHT_ART_CENTER, x, z)) return '光场数字艺术馆';
  if (insideArea(BASKETBALL_COURT, x, z)) return '星弧城市篮球广场';
  if (insideArea(TRANSIT_HALL, x, z)) return '东城出行服务厅';
  if (insideArea(PARCEL_CENTER, x, z)) return '星递城市驿站';
  if (insideArea(RESONANCE_HALL, x, z)) return '星律音乐现场馆';
  if (insideArea(NIGHT_DINER, x, z)) return '星港夜餐厅';
  if (insideArea(NEON_ARCADE, x, z)) return '霓虹街机馆';
  if (insideArea(NEXUS_SHOWROOM, x, z)) return '星联科技体验馆';
  if (Math.abs(x - PRISM_LAB.x) < 11 && Math.abs(z - PRISM_LAB.z) < 10) return 'PRISM 城市科技中心';
  if (Math.abs(x - HELIO_ENERGY.x) < 11 && Math.abs(z - HELIO_ENERGY.z) < 12) return 'HELIO 城市能源体验中心';
  if (Math.abs(x - ATELIER_STUDIO.x) < 11 && Math.abs(z - ATELIER_STUDIO.z) < 12) return 'ATELIER 城市影像工坊';
  if (Math.abs(x - HARBOR_STATION.x) < 11 && Math.abs(z - HARBOR_STATION.z) < 10) return 'HARBOR 海港公共服务站';
  if (Math.abs(x - DRIFT_ROBOTICS.x) < 11 && Math.abs(z - DRIFT_ROBOTICS.z) < 10) return 'DRIFT 海洋机器人工作室';
  if (Math.abs(x - COVE_CAFE.x) < 8.5 && Math.abs(z - COVE_CAFE.z) < 8.2) return 'COVE 海风咖啡';
  if (Math.abs(x - SIGNAL_STUDIO.x) < 11 && Math.abs(z - SIGNAL_STUDIO.z) < 10) return 'SIGNAL 滨海声音工作室';
  if (Math.abs(x - WEAVE_WORKSHOP.x) < 10 && Math.abs(z - WEAVE_WORKSHOP.z) < 10) return 'WEAVE 滨海织补工坊';
  if (Math.abs(x - SPOKE_CYCLE.x) < 10 && Math.abs(z - SPOKE_CYCLE.z) < 10) return 'SPOKE 滨海单车服务所';
  if (Math.abs(x - VIA_HALL.x) < 10 && Math.abs(z - VIA_HALL.z) < 10) return 'VIA 滨海步行休息厅';
  if (Math.abs(x - VEIL_PAVILION.x) < 10 && Math.abs(z - VEIL_PAVILION.z) < 10) return 'VEIL 滨海光控材料馆';
  if (Math.abs(x - ATLAS_TOWER.x) < 10 && Math.abs(z - ATLAS_TOWER.z) < 10) return 'ATLAS 滨海数字孪生中心';
  if (Math.abs(x - SHELL_STATION.x) < 10 && Math.abs(z - SHELL_STATION.z) < 10) return 'SHELL 滨海储物与更衣站';
  if (Math.abs(x - AERO_STATION.x) < 10 && Math.abs(z - AERO_STATION.z) < 10) return 'AERO 滨海风环境观测站';
  if (Math.abs(x - RINSE_LAUNDRY.x) < 10 && Math.abs(z - RINSE_LAUNDRY.z) < 10) return 'RINSE 滨海共享洗衣坊';
  if (Math.abs(x - COURT_RESIDENCE.x) < 10 && Math.abs(z - COURT_RESIDENCE.z) < 10) return 'COURT 滨海邻里公寓';
  if (Math.abs(x - MOSAIC_MARKET.x) < 10 && Math.abs(z - MOSAIC_MARKET.z) < 10) return 'MOSAIC 滨海生鲜铺';
  if (Math.abs(x - ZENITH_PLANETARIUM.x) < 10 && Math.abs(z - ZENITH_PLANETARIUM.z) < 10) return 'ZENITH 滨海星空馆';
  if (Math.abs(x - VERDE_NURSERY.x) < 10 && Math.abs(z - VERDE_NURSERY.z) < 10) return 'VERDE 滨海育苗室';
  if (Math.abs(x - HOVER_DELIVERY.x) < 10 && Math.abs(z - HOVER_DELIVERY.z) < 10) return 'HOVER 城市配送展示站';
  if (Math.abs(x - GRAIN_CANTEEN.x) < 10 && Math.abs(z - GRAIN_CANTEEN.z) < 10) return 'GRAIN 社区食堂';
  if (Math.abs(x - VOLT_CENTER.x) < 10 && Math.abs(z - VOLT_CENTER.z) < 10) return 'VOLT 城市低空出行中心';
  if (Math.abs(x - LUME_SALON.x) < 10 && Math.abs(z - LUME_SALON.z) < 10) return 'LUME 社区理发工作室';
  if (Math.abs(x - IRIS_OPTICS.x) < 9 && Math.abs(z - IRIS_OPTICS.z) < 9) return 'IRIS 社区眼镜店';
  if (Math.abs(x - CIRCUIT_WORKSHOP.x) < 10 && Math.abs(z - CIRCUIT_WORKSHOP.z) < 10) return 'CIRCUIT 电子维修工作室';
  if (Math.abs(x - FORM_STUDIO.x) < 10 && Math.abs(z - FORM_STUDIO.z) < 10) return 'FORM 增材制造工作室';
  if (Math.abs(x - RELAY_CENTER.x) < 10 && Math.abs(z - RELAY_CENTER.z) < 10) return 'RELAY 城市通信中心';
  if (Math.abs(x - CORE_CENTER.x) < 10 && Math.abs(z - CORE_CENTER.z) < 10) return 'CORE 城市算力中心';
  if (Math.abs(x - GRID_STATION.x) < 10 && Math.abs(z - GRID_STATION.z) < 10) return 'GRID 城市能源调度站';
  if (Math.abs(x - SWITCH_PAVILION.x) < 10 && Math.abs(z - SWITCH_PAVILION.z) < 10) return 'SWITCH 城市轨道体验馆';
  if (Math.abs(x - ACCESS_CENTER.x) < 10 && Math.abs(z - ACCESS_CENTER.z) < 10) return 'ACCESS 无障碍导览中心';
  if (Math.abs(x - PLUVIA_CENTER.x) < 10 && Math.abs(z - PLUVIA_CENTER.z) < 10) return 'PLUVIA 城市防涝体验馆';
  if (insideArea(TIDE_QUARTER, x, z)) return '潮汐创新街区';
  if (insideArea(NEIGHBORHOOD, x, z)) return '栖林生活社区';
  if (Math.abs(x - LOOP_WORKS.x) < 12 && z > LOOP_WORKS.z - 6 && z < LOOP_WORKS.z + 11) return 'LOOP 材料循环工坊';
  if (Math.abs(x - WEST_MATERIAL_LAB.x) < 9.7 && Math.abs(z - WEST_MATERIAL_LAB.z) < 8.9) return 'LATTICE 精密材料研究中心';
  if (insideArea(WESTPORT_FREIGHT, x, z)) return '西港货运中心';
  if (insideArea(CITY_GARDEN, x, z)) return '南岸水景公园';
  if (x > 405) return '滨海长廊';
  if (Math.abs(x - 22.5) < 13 && Math.abs(z - 22.5) < 13) return '星环广场';
  if (Math.abs(x) < 90 && Math.abs(z) < 90) return Math.abs(x) < 10 || Math.abs(z) < 10 ? '中央大道' : '天际中心';
  if (x < -600 && z < -300) return '山麓住宅区';
  if (x < -600 && z > 300) return '西港仓储区';
  if (x < -600) return '西城生活区';
  if (x < -180 && z > 180) return '西港工业区';
  if (x < -135 && z < -180) return '北苑住宅区';
  if (x > 135 && z < -180) return '东岸商业区';
  if (x > 135 && z > 135) return '滨海生活区';
  if (z > 225) return '南城街区';
  if (z < -225) return '北城街区';
  if (x < -180) return '西岸社区';
  return '都会街区';
}

function overlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function facadeTexture(tint) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('城市远景立面无法创建：Canvas 2D 不可用');
  ctx.fillStyle = tint === 'glass' ? '#304e5c' : tint === 'brick' ? '#786e64' : '#64777a';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 16; y < 480; y += 34) for (let x = 10; x < 248; x += 30) {
    const lit = (x * 7 + y * 3) % 13 < 3;
    ctx.fillStyle = lit ? '#cfb795' : tint === 'glass' ? '#58838c' : '#405c65';
    ctx.fillRect(x, y, 22, 26);
  }
  ctx.fillStyle = '#2f3d42';
  ctx.fillRect(0, 482, 256, 30);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeParking() {
  const group = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b4850, roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xc2c9be, roughness: 0.8 });
  const surface = new THREE.Mesh(new THREE.BoxGeometry(23, 0.035, 20), asphalt);
  surface.position.y = 0.02;
  group.add(surface);
  for (let i = -2; i <= 2; i += 1) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 8), paint);
    line.position.set(i * 3.4, 0.05, -3);
    group.add(line);
  }
  const car = createVehicle();
  car.position.set(-3.4, 0, -3);
  group.add(car);
  return group;
}

function makePocketSquare() {
  const group = new THREE.Group();
  const grass = new THREE.MeshStandardMaterial({ color: 0x617e69, roughness: 1 });
  const pavement = new THREE.MeshStandardMaterial({ color: 0xa4b3ad, roughness: 0.85 });
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(21, 0.06, 21), grass);
  lawn.position.y = 0.03;
  group.add(lawn);
  const path = new THREE.Mesh(new THREE.BoxGeometry(4, 0.075, 21), pavement);
  path.position.y = 0.075;
  group.add(path);
  for (const [x, z] of [[-6, -6], [6, 6]]) {
    const tree = createTree();
    tree.position.set(x, 0.08, z);
    group.add(tree);
  }
  const bench = createBench();
  bench.position.set(3.1, 0.08, -1);
  bench.rotation.y = -Math.PI / 2;
  group.add(bench);
  const planter = createPlanter();
  planter.position.set(-3.3, 0.08, 2);
  group.add(planter);
  return group;
}

function poolsFor(x, z) {
  if (x > 405) return ['rowhouse', 'gallery'];
  if (x < -600 && z < -300) return ['rowhouse', 'residential', 'terrace', 'hotel'];
  if (x < -600 && z > 300) return ['industrial', 'garage', 'industrial', 'office'];
  if (x < -600) return ['rowhouse', 'residential', 'gallery', 'terrace', 'hotel'];
  if (x < -180 && z > 180) return ['industrial', 'industrial', 'garage', 'office', 'mall'];
  if (x < -135 && z < -180) return ['rowhouse', 'residential', 'residential', 'terrace', 'hotel'];
  if (x > 135 && z < -180) return ['mall', 'hotel', 'hospital', 'office', 'residential', 'lantern', 'tower', 'blade', 'midrise'];
  if (x > 135 && z > 135) return ['residential', 'hotel', 'rowhouse', 'mall', 'terrace', 'midrise', 'lowrise'];
  if (Math.abs(x) < 180 && Math.abs(z) < 180) return ['spire', 'twin', 'lantern', 'office', 'ribbon', 'hub', 'tower', 'blade'];
  return ['residential', 'office', 'rowhouse', 'hotel', 'terrace', 'garage', 'gallery', 'midrise', 'lowrise'];
}

function frontageLocation(x0, z0, nearby) {
  const left = x0 + roadWidth(x0) / 2 + 2.4, right = x0 + BLOCK_SIZE - roadWidth(x0 + BLOCK_SIZE) / 2 - 2.4;
  const bottom = z0 + roadWidth(z0) / 2 + 2.4, top = z0 + BLOCK_SIZE - roadWidth(z0 + BLOCK_SIZE) / 2 - 2.4;
  function clear(bounds) {
    if (bounds.minX < left || bounds.maxX > right || bounds.minZ < bottom || bounds.maxZ > top) return false;
    if (SPECIAL_AREAS.some((area) => overlap(bounds, area))) return false;
    if (bounds.minZ < RAIL_Z + 7 && bounds.maxZ > RAIL_Z - 7) return false;
    for (let sample = bounds.minX; sample <= bounds.maxX; sample += 2) {
      const arterial = arterialZ(sample), river = riverCenter(sample);
      if (bounds.minZ < arterial + ARTERIAL_HALF_WIDTH + 2 && bounds.maxZ > arterial - ARTERIAL_HALF_WIDTH - 2 ||
          bounds.minZ < river + RIVER_HALF_WIDTH + 3 && bounds.maxZ > river - RIVER_HALF_WIDTH - 3) return false;
    }
    const x = (bounds.minX + bounds.maxX) / 2, z = (bounds.minZ + bounds.maxZ) / 2;
    const radius = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2 + 0.6;
    return !nearby(x, z, radius).some((item) => overlap({ minX: bounds.minX - 0.6, maxX: bounds.maxX + 0.6, minZ: bounds.minZ - 0.6, maxZ: bounds.maxZ + 0.6 }, item));
  }
  let best = null;
  for (let x = left + 5; x <= right - 5; x += 2) for (let z = bottom + 4; z <= top - 4; z += 2) {
    const bounds = { minX: x - 5, maxX: x + 5, minZ: z - 4, maxZ: z + 4 };
    if (!clear(bounds)) continue;
    const distance = Math.abs(z - arterialZ(x));
    if (!best || distance > best.distance) best = { x, z, distance };
  }
  if (!best) return null;
  let pad = { minX: best.x - 5, maxX: best.x + 5, minZ: best.z - 4, maxZ: best.z + 4 }, changed = true;
  while (changed) {
    changed = false;
    for (const [key, direction] of [['minX', -1], ['maxX', 1], ['minZ', -1], ['maxZ', 1]]) {
      const next = { ...pad, [key]: pad[key] + direction * 2 };
      if (clear(next)) { pad = next; changed = true; }
    }
  }
  best.pad = { x: (pad.minX + pad.maxX) / 2, z: (pad.minZ + pad.maxZ) / 2, width: pad.maxX - pad.minX, depth: pad.maxZ - pad.minZ };
  return best;
}

function forecourtTrees(site) {
  const { pad } = site, trees = [];
  for (const x of [pad.x - pad.width / 2 + 2, pad.x + pad.width / 2 - 2]) for (const z of [pad.z - pad.depth / 2 + 2, pad.z + pad.depth / 2 - 2]) {
    if (Math.abs(x - site.x) < 7 && Math.abs(z - site.z) < 6) continue;
    if (trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 5)) continue;
    trees.push({ x, z });
    if (trees.length === 2) return trees;
  }
  return trees;
}

export function createDistricts(scene, obstacles, batchStaticMeshes) {
  const prototypes = new Map([['loopWorks', createLoopWorks()], ['harborStation', createHarborStation()], ['driftRobotics', createDriftRobotics()], ['coveCafe', createCoveCafe()], ['signalStudio', createSignalStudio()], ['weaveWorkshop', createWeaveWorkshop()], ['spokeCycle', createSpokeCycle()], ['viaHall', createViaHall()], ['veilPavilion', createVeilPavilion()], ['atlasTower', createAtlasTower()], ['shellStation', createShellStation()], ['aeroStation', createAeroStation()], ['rinseLaundry', createRinseLaundry()], ['courtResidence', createCourtResidence()], ['mosaicMarket', createMosaicMarket()], ['zenithPlanetarium', createZenithPlanetarium()], ['verdeNursery', createVerdeNursery()], ['hoverDelivery', createHoverDelivery()], ['grainCanteen', createGrainCanteen()], ['voltCenter', createVoltCenter()], ['lumeSalon', createLumeSalon()], ['irisOptics', createIrisOptics()], ['circuitWorkshop', createCircuitWorkshop()], ['formStudio', createFormStudio()], ['relayCenter', createRelayCenter()], ['coreCenter', createCoreCenter()], ['gridStation', createGridStation()], ['switchPavilion', createSwitchPavilion()], ['accessCenter', createAccessCenter()], ['pluviaCenter', createPluviaCenter()], ['pharmacy', createPharmacy()]]);
  const fixedNearby = createSpatialIndex(obstacles);
  prototypes.set('marketHall', createMarketHall());
  prototypes.set('workspaceOffice', createWorkspaceOffice());
  prototypes.set('northlineOffice', createNorthlineOffice());
  const propTypes = new Map([
    ['lamp', createStreetLamp()], ['tree', createTree()], ['palm', createPalm()],
    ['parking', makeParking()], ['square', makePocketSquare()],
  ]);
  const getBuilding = (type) => {
    if (!prototypes.has(type)) {
      const model = type === 'materialResearch' ? createWestMaterialOffice() : type === 'atelierStudio' ? createAtelierTower() : type === 'helioEnergy' ? createHelioTower() : type === 'prismLab' ? createPrismOffice() : type === 'nexusShowroom' ? createNexusShowroom() : type === 'neonArcade' ? createNeonArcade() : type.startsWith('tide') ? createTideQuarter(type) : type === 'nightDiner' ? createNightDiner() : type === 'resonanceHall' ? createResonanceHall() : type === 'parcelCenter' ? createParcelCenter() : type === 'lightArtCenter' ? createLightArtCenter() : type === 'transitHall' ? createTransitHall() : type === 'basketballCourt' ? createBasketballCourt() : type === 'innovationCenter' ? createInnovationCenter() : type === 'cityCinema' ? createCinema() : type === 'cityHotel' ? createCityHotel() : type === 'shoppingArcade' ? createShoppingArcade() : type === 'ecoPavilion' ? createEcoPavilion() : type === 'terracedParking' ? createTerracedParking() : type === 'mobilityCenter' ? createMobilityCenter() : type === 'auraCafe' ? createAuraCafe() : type === 'novaServiceStation' ? createNovaServiceStation() : type === 'pulseFitness' ? createPulseFitness() : type === 'skyForum' ? createSkyForum() : type === 'futurePavilion' ? createFuturePavilion() : type.startsWith('west') ? createWestportFreight(type) : type.startsWith('neighborhood') ? createNeighborhoodBuilding(type) : type.startsWith('frontage') ? createArterialFrontage(type)
        : ['tower', 'blade', 'midrise', 'lowrise'].includes(type) ? createUrbanLandmark(type) : createBuilding(type);
      model.group.traverse((object) => {
        if (object.isMesh && ['ExtrudeGeometry', 'CylinderGeometry'].includes(object.geometry.type)) object.castShadow = true;
      });
      prototypes.set(type, model);
    }
    return prototypes.get(type);
  };
  const chunks = new Map();
  const records = [];
  const routes = [];
  const layerObstacles = [], flightParents = [];
  const addChunkRecord = (record) => {
    const key = `${Math.floor((record.x + WORLD_LIMIT) / CHUNK_SIZE)},${Math.floor((record.z + WORLD_LIMIT) / CHUNK_SIZE)}`;
    if (!chunks.has(key)) chunks.set(key, { records: [], group: null });
    chunks.get(key).records.push(record);
  };
  for (let x0 = -WORLD_LIMIT; x0 < COAST_X; x0 += BLOCK_SIZE) for (let z0 = -WORLD_LIMIT; z0 < WORLD_LIMIT; z0 += BLOCK_SIZE) {
    let x = x0 + BLOCK_SIZE / 2;
    const z = z0 + BLOCK_SIZE / 2;
    if ((Math.abs(x) < 90 && Math.abs(z) < 90) || insideReserved(x, z) || Math.abs(z - riverCenter(x)) < RIVER_HALF_WIDTH + 18 || isRailCorridor(x, z, 17)) continue;
    const ix = (x0 + WORLD_LIMIT) / BLOCK_SIZE;
    const iz = (z0 + WORLD_LIMIT) / BLOCK_SIZE;
    const variation = Math.abs((ix * 43 + iz * 71 + ix * iz * 7) % 101);
    if (isArterial(x, z, 18)) {
      const site = frontageLocation(x0, z0, fixedNearby);
      if (!site) continue;
      const type = ['frontageCharge', 'frontageInfo', 'frontageGarden'][(ix + iz * 2) % 3];
      const model = getBuilding(type), rotation = site.z > arterialZ(site.x) ? 0 : Math.PI;
      const direction = rotation === 0 ? 1 : -1;
      const part = { minX: site.x - 5, maxX: site.x + 5, minZ: site.z - 4, maxZ: site.z + 4, kind: 'building' };
      const trees = type === 'frontageGarden' ? forecourtTrees(site) : [];
      const record = { kind: 'building', type, x: site.x, z: site.z, rotation, width: model.width, depth: model.depth, height: model.height, scaleX: 1, scaleY: 1, scaleZ: 1, obstacle: part, pad: site.pad, trees };
      records.push(record);
      for (const box of model.colliders) {
        const x1 = site.x + direction * box.minX, x2 = site.x + direction * box.maxX;
        const z1 = site.z + direction * box.minZ, z2 = site.z + direction * box.maxZ;
        obstacles.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), kind: box.kind, flightMaxY: model.height });
      }
      for (const tree of trees) obstacles.push({ minX: tree.x - 0.3, maxX: tree.x + 0.3, minZ: tree.z - 0.3, maxZ: tree.z + 0.3, kind: 'prop', cameraMaxY: FRONTAGE_TREE_BASE + propTypes.get('tree').userData.cameraHeight * FRONTAGE_TREE_SCALE });
      addChunkRecord(record);
      continue;
    }
    const widthLimit = Math.min(45 - Math.max(roadWidth(x0), roadWidth(x0 + BLOCK_SIZE)) - 3, x > 405 ? 22 : 31);
    const depthLimit = 45 - Math.max(roadWidth(z0), roadWidth(z0 + BLOCK_SIZE)) - 3;
    const pool = poolsFor(x, z).filter((type) => {
      const model = getBuilding(type);
      return model.width <= widthLimit && model.depth <= depthLimit;
    });
    if (!pool.length) throw new Error(`街区没有合适的建筑：(${x}, ${z})`);
    if (x > 405) x = 423.5;
    const coveType = x === 423.5 && z === COVE_CAFE.z ? 'coveCafe' : null;
    if (coveType) x = COVE_CAFE.x;
    const neighborhoodType = insideArea(NEIGHBORHOOD, x, z)
      ? (x < -585 ? (z < -855 ? 'neighborhoodTownhouses' : 'neighborhoodShops') : (z < -855 ? 'neighborhoodApartments' : 'neighborhoodCenter')) : null;
    const westportType = insideArea(WESTPORT_FREIGHT, x, z)
      ? (x < -585 ? (z < 675 ? 'westFreightWarehouse' : 'westColdWarehouse') : (z < 675 ? 'westContainerYard' : 'westDispatch')) : null;
    const tideType = insideArea(TIDE_QUARTER, x, z)
      ? (x < 315 ? (z < 405 ? 'tideLab' : 'tidePlaza') : (z < 405 ? 'tideCafe' : 'tideGallery')) : null;
    const prismType = x === PRISM_LAB.x && z === PRISM_LAB.z ? 'prismLab' : null;
    const helioType = x === HELIO_ENERGY.x && z === HELIO_ENERGY.z ? 'helioEnergy' : null;
    const atelierType = x === ATELIER_STUDIO.x && z === ATELIER_STUDIO.z ? 'atelierStudio' : null;
    const loopType = x === LOOP_WORKS.x && z === LOOP_WORKS.z ? 'loopWorks' : null;
    const materialType = x === WEST_MATERIAL_LAB.x && z === WEST_MATERIAL_LAB.z ? 'materialResearch' : null;
    const harborType = x === HARBOR_STATION.x && z === HARBOR_STATION.z ? 'harborStation' : null;
    const driftType = x === DRIFT_ROBOTICS.x && z === DRIFT_ROBOTICS.z ? 'driftRobotics' : null;
    const signalType = x === SIGNAL_STUDIO.x && z === SIGNAL_STUDIO.z ? 'signalStudio' : null;
    const weaveType = x === WEAVE_WORKSHOP.x && z === WEAVE_WORKSHOP.z ? 'weaveWorkshop' : null;
    const spokeType = x === SPOKE_CYCLE.x && z === SPOKE_CYCLE.z ? 'spokeCycle' : null;
    const viaType = x === VIA_HALL.x && z === VIA_HALL.z ? 'viaHall' : null;
    const veilType = x === VEIL_PAVILION.x && z === VEIL_PAVILION.z ? 'veilPavilion' : null;
    const atlasType = x === ATLAS_TOWER.x && z === ATLAS_TOWER.z ? 'atlasTower' : null;
    const shellType = x === SHELL_STATION.x && z === SHELL_STATION.z ? 'shellStation' : null;
    const aeroType = x === AERO_STATION.x && z === AERO_STATION.z ? 'aeroStation' : null;
    const rinseType = x === RINSE_LAUNDRY.x && z === RINSE_LAUNDRY.z ? 'rinseLaundry' : null;
    const courtType = x === COURT_RESIDENCE.x && z === COURT_RESIDENCE.z ? 'courtResidence' : null;
    const mosaicType = x === MOSAIC_MARKET.x && z === MOSAIC_MARKET.z ? 'mosaicMarket' : null;
    const zenithType = x === ZENITH_PLANETARIUM.x && z === ZENITH_PLANETARIUM.z ? 'zenithPlanetarium' : null;
    const verdeType = x === VERDE_NURSERY.x && z === VERDE_NURSERY.z ? 'verdeNursery' : null;
    const hoverType = x === HOVER_DELIVERY.x && z === HOVER_DELIVERY.z ? 'hoverDelivery' : null;
    const grainType = x === GRAIN_CANTEEN.x && z === GRAIN_CANTEEN.z ? 'grainCanteen' : null;
    const voltType = x === VOLT_CENTER.x && z === VOLT_CENTER.z ? 'voltCenter' : null;
    const lumeType = x === LUME_SALON.x && z === LUME_SALON.z ? 'lumeSalon' : null;
    const irisType = x === IRIS_OPTICS.x && z === IRIS_OPTICS.z ? 'irisOptics' : null;
    const circuitType = x === CIRCUIT_WORKSHOP.x && z === CIRCUIT_WORKSHOP.z ? 'circuitWorkshop' : null;
    const formType = x === FORM_STUDIO.x && z === FORM_STUDIO.z ? 'formStudio' : null;
    const relayType = x === RELAY_CENTER.x && z === RELAY_CENTER.z ? 'relayCenter' : null;
    const coreType = x === CORE_CENTER.x && z === CORE_CENTER.z ? 'coreCenter' : null;
    const gridType = x === GRID_STATION.x && z === GRID_STATION.z ? 'gridStation' : null;
    const switchType = x === SWITCH_PAVILION.x && z === SWITCH_PAVILION.z ? 'switchPavilion' : null;
    const accessType = x === ACCESS_CENTER.x && z === ACCESS_CENTER.z ? 'accessCenter' : null;
    const pluviaType = x === PLUVIA_CENTER.x && z === PLUVIA_CENTER.z ? 'pluviaCenter' : null;
    const pharmacyType = x === PHARMACY.x && z === PHARMACY.z ? 'pharmacy' : null;
    const marketHallType = x === MARKET_HALL.x && z === MARKET_HALL.z ? 'marketHall' : null;
    const workspaceOfficeType = x === WORKSPACE_OFFICE.x && z === WORKSPACE_OFFICE.z ? 'workspaceOffice' : null;
    const northlineOfficeType = x === NORTHLINE_OFFICE.x && z === NORTHLINE_OFFICE.z ? 'northlineOffice' : null;
    const landmarkType = northlineOfficeType || workspaceOfficeType || marketHallType || pharmacyType || pluviaType || accessType || switchType || gridType || coreType || relayType || formType || circuitType || irisType || lumeType || voltType || grainType || hoverType || verdeType || zenithType || mosaicType || courtType || rinseType || aeroType || shellType || atlasType || veilType || viaType || spokeType || weaveType || signalType || coveType || driftType || harborType || materialType || loopType || atelierType || helioType || prismType || tideType || neighborhoodType || westportType || (insideArea(NEXUS_SHOWROOM, x, z) ? 'nexusShowroom' : insideArea(NEON_ARCADE, x, z) ? 'neonArcade' : insideArea(NIGHT_DINER, x, z) ? 'nightDiner' : insideArea(RESONANCE_HALL, x, z) ? 'resonanceHall' : insideArea(PARCEL_CENTER, x, z) ? 'parcelCenter' : insideArea(LIGHT_ART_CENTER, x, z) ? 'lightArtCenter' : insideArea(TRANSIT_HALL, x, z) ? 'transitHall' : insideArea(BASKETBALL_COURT, x, z) ? 'basketballCourt' : insideArea(FIRE_STATION, x, z) ? 'fireStation' : insideArea(LIBRARY, x, z) ? 'library' : insideArea(POLICE_STATION, x, z) ? 'policeStation' : insideArea(MEDICAL_CENTER, x, z) ? 'medicalCenter' : insideArea(INNOVATION_CENTER, x, z) ? 'innovationCenter' : insideArea(CINEMA, x, z) ? 'cityCinema' : insideArea(CITY_HOTEL, x, z) ? 'cityHotel' : insideArea(SHOPPING_ARCADE, x, z) ? 'shoppingArcade' : insideArea(ECO_PAVILION, x, z) ? 'ecoPavilion' : insideArea(TERRACED_PARKING, x, z) ? 'terracedParking' : insideArea(MOBILITY_CENTER, x, z) ? 'mobilityCenter' : insideArea(AURA_CAFE, x, z) ? 'auraCafe' : insideArea(NOVA_SERVICE_STATION, x, z) ? 'novaServiceStation' : insideArea(PULSE_FITNESS, x, z) ? 'pulseFitness' : insideArea(SKY_FORUM, x, z) ? 'skyForum' : insideArea(FUTURE_PAVILION, x, z) ? 'futurePavilion' : null);
    const kind = !landmarkType && variation % 23 === 0 ? (variation % 2 ? 'square' : 'parking') : 'building';
    let footprint;
    if (kind === 'building') {
      const baseType = landmarkType || pool[variation % pool.length];
      const template = getBuilding(baseType);
      if (!neighborhoodType && (template.width > widthLimit || template.depth > depthLimit)) throw new Error(`建筑超出地块：${baseType} (${x}, ${z})`);
      const paired = baseType === 'rowhouse' && x <= 405 && roadWidth(x0) <= 10 && roadWidth(x0 + BLOCK_SIZE) <= 10;
      const locations = paired ? [-7.6, 7.6] : [0];
      const scaleX = neighborhoodType ? Math.min(1, widthLimit / template.width) : paired ? 0.62 : x > 405 && !coveType ? 0.5 : 1;
      const scaleZ = neighborhoodType ? Math.min(1, depthLimit / template.depth) : paired ? 0.80 : 1;
      const width = template.width * scaleX, depth = template.depth * scaleZ;
      const footprints = [];
      for (const [number, offset] of locations.entries()) {
        let type = baseType === 'rowhouse' ? ['rowhouse', 'rowhouseCafe', 'rowhouseStudio'][(ix + iz * 2 + number) % 3]
          : baseType === 'residential' ? ['residential', 'residentialGarden', 'residentialRiver'][(ix * 2 + iz) % 3]
          : baseType === 'hotel' ? ['hotel', 'hotelHarbor', 'hotelPark'][(ix * 2 + iz) % 3] : baseType;
        if (x === COASTAL_RESIDENCE.x && z === COASTAL_RESIDENCE.z) {
          if (type !== 'residentialRiver') throw new Error('滨海住宅地块类型已改变');
          type = 'residentialRiverCoastal';
        }
        if (x === COASTAL_PARK_HOTEL.x && z === COASTAL_PARK_HOTEL.z) {
          if (type !== 'hotelPark') throw new Error('滨海酒店地块类型已改变');
          type = 'hotelParkCoastal';
        }
        if (x === COASTAL_MARKET.x && z === COASTAL_MARKET.z) {
          if (type !== 'rowhouse' || paired) throw new Error('滨海商铺地块类型已改变');
          type = 'rowhouseCoastalMarket';
        }
        const model = getBuilding(type);
        const scaleY = prismType ? PRISM_LAB.scaleY : materialType ? WEST_MATERIAL_LAB.scaleY : landmarkType ? 1 : [0.88, 1, 1.12, 1.05][(variation + number) % 4];
        const part = { minX: x + offset - width / 2, maxX: x + offset + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind: 'building', flightMaxY: model.height * scaleY };
        const record = { kind, type, x: x + offset, z, rotation: type === 'basketballCourt' || z < 0 ? 0 : Math.PI, width, depth, height: model.height * scaleY, scaleX, scaleY, scaleZ, obstacle: part, shelters: model.shelters };
        const direction = record.rotation === 0 ? 1 : -1;
        if (model.entrances) record.entrancePassages = model.entrances.map((entry) => {
          const alongX = entry.axis === 'x', center = alongX ? record.x : record.z;
          const near = center + direction * entry.side * entry.offset * (alongX ? scaleX : scaleZ);
          const far = center + direction * entry.side * BLOCK_SIZE / 2;
          const halfWidth = entry.width * (alongX ? scaleZ : scaleX) / 2;
          const lateralCenter = (alongX ? record.z : record.x) + direction * (entry.lateralOffset ?? 0) * (alongX ? scaleZ : scaleX);
          return alongX
            ? { minX: Math.min(near, far), maxX: Math.max(near, far), minZ: lateralCenter - halfWidth, maxZ: lateralCenter + halfWidth }
            : { minX: lateralCenter - halfWidth, maxX: lateralCenter + halfWidth, minZ: Math.min(near, far), maxZ: Math.max(near, far) };
        });
        records.push(record);
        for (const route of model.routes || []) {
          if (type.startsWith('hotel') && variation % 4 !== 0) continue;
          const points = route.points.map((point) => ({ x: record.x + direction * point.x * scaleX, z: record.z + direction * point.z * scaleZ }));
          if (type.startsWith('hotel')) points[0].z = record.z + direction * (BLOCK_SIZE / 2 - roadWidth(z + direction * BLOCK_SIZE / 2) / 2 - 1.35);
          routes.push({ ...route, points });
        }
        const flightSweep = FLIGHT_SWEEP_TYPES.has(type);
        if (model.colliders) {
          if (model.flightLayers) {
            part.flightSweep = true;
            part.flightShapes = model.flightLayers;
            part.flightTransform = { x: record.x, z, scaleX: direction * scaleX, scaleY, scaleZ: direction * scaleZ };
            flightParents.push(part);
          }
          for (const box of model.colliders) {
            const x1 = record.x + direction * box.minX * scaleX, x2 = record.x + direction * box.maxX * scaleX;
            const z1 = z + direction * box.minZ * scaleZ, z2 = z + direction * box.maxZ * scaleZ;
            obstacles.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), kind: landmarkType ? 'building' : box.kind,
              flightMaxY: (box.flightMaxY ?? model.height) * scaleY, ...(flightSweep ? { flightSweep: true } : {}), ...(box.cameraMaxY === undefined ? {} : { cameraMaxY: box.cameraMaxY * scaleY }),
              ...(box.walkMaxY === undefined ? {} : { walkMaxY: box.walkMaxY * scaleY }) });
          }
        } else {
          if (model.flightLayers) {
            part.flightSweep = true;
            part.flightShapes = model.flightLayers;
            part.flightTransform = { x: record.x, z, scaleX: direction * scaleX, scaleY, scaleZ: direction * scaleZ };
          }
          obstacles.push(part);
        }
        for (const box of model.layerColliders || []) {
          const x1 = record.x + direction * box.minX * scaleX, x2 = record.x + direction * box.maxX * scaleX;
          const z1 = z + direction * box.minZ * scaleZ, z2 = z + direction * box.maxZ * scaleZ;
          layerObstacles.push({ ...box, minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2),
            minY: box.minY * scaleY, maxY: box.maxY * scaleY, cameraMinY: box.cameraMinY * scaleY, cameraMaxY: box.cameraMaxY * scaleY, flightMaxY: box.flightMaxY * scaleY,
            ...(flightSweep ? { flightSweep: true } : {}) });
        }
        footprints.push(part);
        addChunkRecord(record);
      }
      footprint = { minX: Math.min(...footprints.map((part) => part.minX)), maxX: Math.max(...footprints.map((part) => part.maxX)), minZ: z - depth / 2, maxZ: z + depth / 2 };
    } else {
      footprint = { minX: x - 11.5, maxX: x + 11.5, minZ: z - 10, maxZ: z + 10 };
      addChunkRecord({ kind, x, z, rotation: 0 });
      if (kind === 'parking') obstacles.push({ minX: x - 4.5, maxX: x - 2.3, minZ: z - 5.4, maxZ: z - 0.6, kind: 'prop' });
      else {
        for (const [dx, dz] of [[-6, -6], [6, 6]]) obstacles.push({ minX: x + dx - 0.8, maxX: x + dx + 0.8, minZ: z + dz - 0.8, maxZ: z + dz + 0.8, kind: 'prop', cameraMaxY: 0.08 + propTypes.get('tree').userData.cameraHeight });
      }
    }
    for (const side of [-1, 1]) {
      const road = side < 0 ? x0 : x0 + BLOCK_SIZE;
      const px = road - side * (roadWidth(road) / 2 + 1.15);
      const pz = z + (side * 9);
      const prop = side < 0 && variation % 3 !== 0 && landmarkType !== 'medicalCenter' && landmarkType !== 'innovationCenter' && landmarkType !== 'cityCinema' && landmarkType !== 'cityHotel' && landmarkType !== 'shoppingArcade' && landmarkType !== 'ecoPavilion' && landmarkType !== 'terracedParking' && landmarkType !== 'mobilityCenter' && !neighborhoodType && !westportType ? (x > 270 ? 'palm' : 'tree') : 'lamp';
      const size = prop === 'lamp' ? 0.56 : 1.94;
      const box = { minX: px - size / 2, maxX: px + size / 2, minZ: pz - size / 2, maxZ: pz + size / 2, kind: prop === 'lamp' ? 'streetlight' : 'prop' };
      if (prop !== 'lamp') box.cameraMaxY = propTypes.get(prop).userData.cameraHeight;
      if (px >= COAST_X - 1 || isRiver(px, pz) || isArterial(px, pz, 2) || overlap(box, footprint)) continue;
      obstacles.push(box);
      addChunkRecord({ kind: prop, x: px, z: pz, rotation: side < 0 ? 0 : Math.PI });
    }
  }

  const farGroups = new Map();
  const paletteFor = (record) => record.type.startsWith('rowhouse') || record.type.startsWith('residential') || record.type.startsWith('hotel') ? 'brick' : ['industrial', 'garage', 'mall'].includes(record.type) ? 'neutral' : 'glass';
  const proxyMaterial = (tint, roughness, metalness = 0) => {
    const texture = facadeTexture(tint);
    return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0, roughness, metalness });
  };
  const rowMaterial = (kind) => {
    const texture = createRowFacadeTexture(kind);
    return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.86 });
  };
  const proxyMaterials = {
    glass: proxyMaterial('glass', 0.58, 0.27),
    brick: proxyMaterial('brick', 0.86),
    neutral: proxyMaterial('neutral', 0.75),
    roof: new THREE.MeshStandardMaterial({ color: 0x637878, roughness: 0.7, metalness: 0.25 }),
    roofStripe: new THREE.MeshStandardMaterial({ color: 0x637878, roughness: 0.7, metalness: 0.25, side: THREE.DoubleSide }),
    lawn: new THREE.MeshStandardMaterial({ color: 0x6d8e70, roughness: 1 }),
    forecourt: new THREE.MeshStandardMaterial({ color: 0x424f51, roughness: 0.94 }),
    foliage: new THREE.MeshStandardMaterial({ color: 0x486b50, roughness: 1 }),
    fireTrim: new THREE.MeshStandardMaterial({ color: 0xa6312b, roughness: 0.75 }),
    policeTrim: new THREE.MeshStandardMaterial({ color: 0x27475c, roughness: 0.75 }),
    industrialWall: new THREE.MeshStandardMaterial({ color: 0x6c554d, roughness: 0.9 }),
    innovationAccent: new THREE.MeshStandardMaterial({ color: 0x77c9be, emissive: 0x3fa89b, emissiveIntensity: 0.18, roughness: 0.5 }),
    freightBlue: new THREE.MeshStandardMaterial({ color: 0x547985, roughness: 0.8 }),
    freightRust: new THREE.MeshStandardMaterial({ color: 0xa85e4b, roughness: 0.85 }),
    freightTeal: new THREE.MeshStandardMaterial({ color: 0x4f8580, roughness: 0.85 }),
    freightYellow: new THREE.MeshStandardMaterial({ color: 0xd7ae4d, roughness: 0.8 }),
    freightWhite: new THREE.MeshStandardMaterial({ color: 0xd0d9d3, roughness: 0.85 }),
    accessCopper: new THREE.MeshStandardMaterial({ color: 0xc28a4a, metalness: 0.6, roughness: 0.35 }),
    accessWindow: new THREE.MeshStandardMaterial({ color: 0x365b62, metalness: 0.55, roughness: 0.3 }),
    pluviaBand: new THREE.MeshStandardMaterial({ color: 0x3c8190, metalness: 0.45, roughness: 0.32 }),
    rowBrick: rowMaterial('brick'),
    rowPlaster: rowMaterial('plaster'),
  };
  const proxyGeometry = {
    box: new THREE.BoxGeometry(1, 1, 1),
    stripe: new THREE.PlaneGeometry(1, 1),
    cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
    pluviaCylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 32),
    crown: new THREE.CylinderGeometry(0.12, 0.5, 1, 4),
    gable: createGableGeometry(),
    halo: new THREE.TorusGeometry(0.5, 0.025, 8, 24),
    horizontalHalo: new THREE.TorusGeometry(0.5, 0.012, 8, 32).rotateX(Math.PI / 2),
    haloTurned: new THREE.TorusGeometry(0.5, 0.018, 8, 24).rotateY(Math.PI / 3),
    sawtooth: createMobilityRoofProxyGeometry(),
    switchRoof: createSwitchRoofGeometry(),
    switchGable: createSwitchGableGeometry(),
    veilArch: createVeilRoofGeometry(),
    veilGable: createVeilGableGeometry(),
    shellRoof: createShellRoofGeometry(),
    rinseRoof: createRinseRoofGeometry(),
  };
  function proxyParts(record) {
    const { width: w, depth: d, height: h, type } = record;
    const detailed = createBuildingProxy(type === 'materialResearch' ? { ...record, type: 'office' } : record);
    if (detailed) return detailed;
    if (type === 'cityHotel') return createCityHotelProxy();
    if (type === 'shoppingArcade') return createShoppingArcadeProxy();
    if (type === 'ecoPavilion') return createEcoPavilionProxy();
    if (type === 'terracedParking') return createTerracedParkingProxy();
    if (type === 'mobilityCenter') return createMobilityCenterProxy();
    if (type === 'auraCafe') return createAuraCafeProxy();
    if (type === 'novaServiceStation') return createNovaServiceProxy();
    if (type === 'pulseFitness') return createPulseFitnessProxy();
    if (type === 'skyForum') return createSkyForumProxy();
    if (type === 'futurePavilion') return createFuturePavilionProxy();
    if (type === 'lightArtCenter') return createLightArtCenterProxy();
    if (type === 'basketballCourt') return createBasketballCourtProxy();
    if (type === 'transitHall') return createTransitHallProxy();
    if (type.startsWith('tide')) return createTideQuarterProxy(type);
    if (type === 'resonanceHall') return createResonanceHallProxy();
    if (type === 'nightDiner') return createNightDinerProxy();
    if (type === 'neonArcade') return createNeonArcadeProxy();
    if (type === 'nexusShowroom') return createNexusShowroomProxy();
    if (type === 'parcelCenter') return createParcelCenterProxy();
    if (type === 'harborStation') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 3, z: 0, w: 20.8, h: 6, d: 18.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.11, z: 0, w: 21.2, h: 0.26, d: 19 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.7, z: 9.3, w: 20, h: 4.8, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.07, z: 10, w: 10, h: 0.18, d: 2 },
    ];
    if (type === 'driftRobotics') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 3.2, z: 0, w: 21, h: 6.4, d: 18.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.5, z: 0, w: 21.6, h: 0.3, d: 19.2 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.8, z: 9.3, w: 20.6, h: 5.4, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.05, z: 10, w: 9.8, h: 0.2, d: 2.2 },
      { shape: 'box', palette: 'glass', x: 6, y: 15.4, z: -4, w: 6.4, h: 17.4, d: 6.4 },
      { shape: 'box', palette: 'roof', x: 6, y: 24.2, z: -4, w: 6.8, h: 0.22, d: 6.8 },
    ];
    if (type === 'coveCafe') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 2.65, z: 0, w: 16.4, h: 5.3, d: 16.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.46, z: 0, w: 16.8, h: 0.3, d: 16.6 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 8.1, w: 16.3, h: 4.7, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.04, z: 8.7, w: 8, h: 0.18, d: 1.4 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.98, z: 8.19, w: 13.8, h: 0.55, d: 0.1 },
    ];
    if (type === 'signalStudio') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 2.9, z: 0, w: 20.9, h: 5.8, d: 18.2 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.9, z: 0, w: 21.5, h: 0.26, d: 19 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.6, z: 9.2, w: 20.6, h: 5.1, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.04, z: 10, w: 9, h: 0.18, d: 2 },
      { shape: 'box', palette: 'glass', x: 6.2, y: 15.7, z: -4, w: 6.4, h: 19, d: 6.4 },
      { shape: 'box', palette: 'roof', x: 6.2, y: 25.3, z: -4, w: 6.8, h: 0.22, d: 6.8 },
      { shape: 'box', palette: 'innovationAccent', x: 6.2, y: 27, z: -4, w: 0.18, h: 3.2, d: 0.18 },
    ];
    if (type === 'shellStation') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.4, z: 0, w: 18.4, h: 4.8, d: 18.4 },
      { shape: 'shellRoof', palette: 'roof', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 },
      { shape: 'box', palette: 'glass', x: 0, y: 1.9, z: 9.23, w: 17.8, h: 2.6, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.25, z: 9.3, w: 18.4, h: 1.1, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.44, z: 9.65, w: 7.2, h: 0.2, d: 1.3 },
    ];
    if (type === 'northlineOffice') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.1, h: 4.8, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4.975, z: 0, w: 18.6, h: 0.25, d: 18.4 },
      { shape: 'box', palette: 'glass', x: -2.6, y: 15.6, z: 0.6, w: 8.4, h: 21, d: 13.8 },
      { shape: 'box', palette: 'glass', x: 3.3, y: 12.6, z: 0.6, w: 5.8, h: 15, d: 11.6 },
      { shape: 'box', palette: 'roof', x: -2.6, y: 26.225, z: 0.6, w: 8.6, h: 0.25, d: 14 },
      { shape: 'box', palette: 'roof', x: 3.3, y: 20.225, z: 0.6, w: 6, h: 0.25, d: 11.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: -9.75, w: 7.4, h: 0.22, d: 1.7 },
    ];
    if (type === 'workspaceOffice') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.1, h: 4.8, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4.975, z: 0, w: 18.6, h: 0.25, d: 18.4 },
      { shape: 'box', palette: 'glass', x: -1, y: 13.55, z: 0.5, w: 14.4, h: 16.9, d: 13.8 },
      { shape: 'box', palette: 'roof', x: -1, y: 22.125, z: 0.5, w: 14.8, h: 0.25, d: 14.2 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: -9.75, w: 7.4, h: 0.22, d: 1.7 },
    ];
    if (type === 'marketHall') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.3, z: 0, w: 23.2, h: 4.6, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4.725, z: 0, w: 23.6, h: 0.25, d: 18.6 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.55, z: 0, w: 2.8, h: 0.2, d: 18.6 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.6, z: -9.7, w: 8, h: 0.2, d: 1.5 },
    ];
    if (type === 'pharmacy') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.1, h: 4.8, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4.975, z: 0, w: 18.4, h: 0.25, d: 18.4 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 7.75, z: 0.9, w: 15.2, h: 5.3, d: 14 },
      { shape: 'box', palette: 'roof', x: 2, y: 10.75, z: 2, w: 4, h: 0.7, d: 3 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: -9.75, w: 7.2, h: 0.22, d: 1.7 },
    ];
    if (type === 'pluviaCenter') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.1, h: 4.8, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4.975, z: 0, w: 18.4, h: 0.25, d: 18.4 },
      ...PLUVIA_TANKS.flatMap(({ x, z, radius, top }) => [
        { shape: 'pluviaCylinder', palette: 'freightWhite', x, y: 5.65, z, w: 2 * radius, h: 1.1, d: 2 * radius },
        { shape: 'pluviaCylinder', palette: 'pluviaBand', x, y: 8.6, z, w: 2 * radius, h: 4.8, d: 2 * radius },
        { shape: 'pluviaCylinder', palette: 'freightWhite', x, y: (11 + top - 0.2) / 2, z, w: 2 * radius, h: top - 11.2, d: 2 * radius },
        { shape: 'pluviaCylinder', palette: 'roof', x, y: top - 0.1, z, w: 2 * radius + 0.24, h: 0.2, d: 2 * radius + 0.24 },
        { shape: 'pluviaCylinder', palette: 'roof', x, y: top + 0.5, z, w: 0.24, h: 1.0, d: 0.24 },
      ]),
      { shape: 'box', palette: 'roof', x: 0.15, y: 7.2, z: 0, w: 4.44, h: 0.18, d: 0.18 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: -9.75, w: 7.2, h: 0.22, d: 1.7 },
      { shape: 'box', palette: 'roof', x: -3.35, y: 1.7, z: -10.25, w: 0.14, h: 3.4, d: 0.14 },
      { shape: 'box', palette: 'roof', x: 3.35, y: 1.7, z: -10.25, w: 0.14, h: 3.4, d: 0.14 },
    ];
    if (type === 'accessCenter') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.1, h: 4.8, d: 18.1 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 5, z: 0, w: 18.4, h: 0.3, d: 18.4 },
      { shape: 'box', palette: 'freightWhite', x: -0.7, y: 8.275, z: -0.4, w: 16.4, h: 6.25, d: 15.7 },
      ...[-7.2, -4.8, -2.4, 0, 2.4, 4.8, 6.5].flatMap((x) => [
        { shape: 'box', palette: 'accessWindow', x, y: 8.25, z: 7.47, w: 1.65, h: 4.65, d: 0.04 },
        { shape: 'box', palette: 'accessCopper', x: x + 0.93, y: 8.25, z: 7.54, w: 0.1, h: 4.95, d: 0.22 },
      ]),
      ...[-6.5, -4, -1.5, 1, 3.5, 6].flatMap((z) => [
        { shape: 'box', palette: 'accessWindow', x: -8.91, y: 8.25, z, w: 0.04, h: 4.65, d: 1.75 },
        { shape: 'box', palette: 'accessCopper', x: -9.01, y: 8.25, z: z + 0.99, w: 0.22, h: 4.95, d: 0.1 },
      ]),
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: 9.75, w: 7.2, h: 0.22, d: 1.7 },
      { shape: 'box', palette: 'roof', x: -3.35, y: 1.7, z: 10.25, w: 0.14, h: 3.4, d: 0.14 },
      { shape: 'box', palette: 'roof', x: 3.35, y: 1.7, z: 10.25, w: 0.14, h: 3.4, d: 0.14 },
    ];
    if (type === 'switchPavilion') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.4, z: 0, w: 18.2, h: 4.8, d: 18.2 },
      { shape: 'switchRoof', palette: 'roof', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 },
      { shape: 'switchGable', palette: 'glass', x: 0, y: 0, z: 9.2, w: 1, h: 1, d: 1 },
      { shape: 'box', palette: 'roof', x: -0.7, y: 3.57, z: 9.75, w: 7.2, h: 0.22, d: 1.7 },
    ];
    if (type === 'gridStation') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.6, z: 0, w: 18, h: 5.2, d: 18 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.35, z: 0, w: 19.2, h: 0.3, d: 18.8 },
      { shape: 'box', palette: 'freightTeal', x: -2, y: 11.25, z: -1, w: 12, h: 11.5, d: 13 },
      { shape: 'box', palette: 'freightTeal', x: -2, y: 20.5, z: -2, w: 9, h: 7, d: 10 },
      { shape: 'box', palette: 'roof', x: -2, y: 24.085, z: -2, w: 8.8, h: 0.17, d: 9.6 },
      { shape: 'box', palette: 'roof', x: -2, y: 24.16, z: 2.55, w: 0.5, h: 0.32, d: 0.5 },
      { shape: 'halo', palette: 'innovationAccent', x: -2, y: 25.8, z: 2.55, w: 2.8, h: 2.8, d: 3.2 },
      { shape: 'box', palette: 'innovationAccent', x: -2, y: 25.8, z: 2.55, w: 2.8, h: 0.1, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 1.6, y: 3.82, z: 10.15, w: 9, h: 0.24, d: 3 },
      { shape: 'box', palette: 'freightBlue', x: 1.6, y: 3.98, z: 10.15, w: 8.2, h: 0.08, d: 2.5 },
      { shape: 'box', palette: 'roof', x: -2.65, y: 1.85, z: 11.4, w: 0.2, h: 3.7, d: 0.2 },
      { shape: 'box', palette: 'roof', x: 5.85, y: 1.85, z: 11.4, w: 0.2, h: 3.7, d: 0.2 },
    ];
    if (type === 'coreCenter') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.6, z: 0, w: 18, h: 5.2, d: 18 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.35, z: 0, w: 19.2, h: 0.3, d: 18.8 },
      { shape: 'box', palette: 'freightTeal', x: -0.5, y: 13, z: -1, w: 17.2, h: 15, d: 14.2 },
      { shape: 'box', palette: 'freightTeal', x: 1, y: 25, z: -1.5, w: 12.2, h: 9, d: 11.2 },
      { shape: 'box', palette: 'roof', x: -2, y: 30, z: -1.5, w: 2, h: 1, d: 2.8 },
      { shape: 'box', palette: 'roof', x: 1, y: 30, z: -1.5, w: 2, h: 1, d: 2.8 },
      { shape: 'box', palette: 'roof', x: 4, y: 30, z: -1.5, w: 2, h: 1, d: 2.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.82, z: 9.7, w: 8.2, h: 0.24, d: 1.6 },
    ];
    if (type === 'relayCenter') return [
      { shape: 'box', palette: 'glass', x: 0, y: 2.7, z: 0, w: 18, h: 5.4, d: 18 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.55, z: 0, w: 18.8, h: 0.3, d: 18.8 },
      { shape: 'box', palette: 'freightTeal', x: -4.65, y: 20.1, z: -1, w: 7, h: 28.8, d: 13.6 },
      { shape: 'box', palette: 'freightTeal', x: 4.65, y: 24.6, z: -1, w: 7, h: 37.8, d: 13.6 },
      { shape: 'box', palette: 'roof', x: 0, y: 19.5, z: -1, w: 3, h: 2.2, d: 8.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 31.3, z: -1, w: 3, h: 2.2, d: 8.4 },
      { shape: 'box', palette: 'innovationAccent', x: 4.65, y: 46.95, z: -1, w: 0.22, h: 5.8, d: 0.22 },
    ];
    if (type === 'formStudio') return [
      { shape: 'box', palette: 'glass', x: 0, y: 3.8, z: 0, w: 18, h: 7.6, d: 18 },
      { shape: 'box', palette: 'freightTeal', x: -1.8, y: 6.8, z: 9.16, w: 10.6, h: 0.95, d: 0.22 },
      { shape: 'box', palette: 'roof', x: 0, y: 7.73, z: 0, w: 19.2, h: 0.26, d: 18.8 },
      { shape: 'box', palette: 'roof', x: -0.1, y: 3.86, z: 9.7, w: 7.4, h: 0.28, d: 1.6 },
      { shape: 'box', palette: 'roof', x: 5.1, y: 8.455, z: -3.7, w: 5.5, h: 1.19, d: 5.2 },
      { shape: 'box', palette: 'innovationAccent', x: 5.1, y: 9.08, z: -3.7, w: 5.7, h: 0.1, d: 5.4 },
    ];
    if (type === 'circuitWorkshop') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.3, z: 0, w: 18, h: 4.6, d: 18 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.2, z: 9.02, w: 17.8, h: 3.05, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.12, z: 9.05, w: 18.4, h: 0.96, d: 0.2 },
      { shape: 'box', palette: 'glass', x: 0, y: 7.475, z: 0, w: 18.2, h: 5.35, d: 18.2 },
      { shape: 'box', palette: 'roof', x: 0, y: 10.27, z: 0, w: 19, h: 0.24, d: 19 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.66, z: 9.65, w: 7, h: 0.24, d: 1.7 },
      { shape: 'box', palette: 'roof', x: -4.9, y: 10.85, z: -4.3, w: 3, h: 0.92, d: 2 },
    ];
    if (type === 'irisOptics') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.225, z: 0, w: 16.2, h: 4.45, d: 16.2 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.12, z: 8.12, w: 16.2, h: 3, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.02, z: 8.14, w: 16.4, h: 0.85, d: 0.24 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.585, z: 0, w: 16.8, h: 0.27, d: 16.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.57, z: 8.75, w: 7.2, h: 0.22, d: 1.9 },
      { shape: 'box', palette: 'roof', x: -4.8, y: 5.185, z: -3.8, w: 2.3, h: 0.93, d: 1.6 },
    ];
    if (type === 'lumeSalon') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.3, z: 0, w: 18.4, h: 4.6, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.1, z: 9.22, w: 17.8, h: 3.1, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.12, z: 9.22, w: 18.4, h: 0.96, d: 0.24 },
      { shape: 'box', palette: 'freightWhite', x: 0, y: 7.36, z: 0, w: 18.4, h: 5.12, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 7.4, z: 9.26, w: 15, h: 2.9, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 10.06, z: 0, w: 19, h: 0.22, d: 19 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.7, z: 9.75, w: 7.2, h: 0.24, d: 1.5 },
    ];
    if (type === 'voltCenter') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.65, z: 0, w: 18.4, h: 5.3, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.15, z: 9.23, w: 17.8, h: 3.1, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.48, z: 9.22, w: 18.4, h: 1.64, d: 0.24 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.45, z: 0, w: 18.8, h: 0.3, d: 18.8 },
      { shape: 'box', palette: 'glass', x: -0.8, y: 14, z: -1.4, w: 15.2, h: 16.8, d: 14.2 },
      { shape: 'box', palette: 'glass', x: 0.4, y: 27.8, z: -1.8, w: 11.4, h: 10.8, d: 11 },
      { shape: 'box', palette: 'roof', x: 0.4, y: 33.6, z: -1.8, w: 10.6, h: 0.8, d: 10.2 },
      ...VOLT_FACADE_FINS.map(({x,z,w,d,minY,maxY})=>({shape:'box',palette:'roof',x,y:(minY+maxY)/2,z,w,h:maxY-minY,d})),
      { shape: 'box', palette: 'roof', x: -2.5, y: 34.6, z: 2, w: 2.6, h: 1.2, d: 1.6 },
      { shape: 'box', palette: 'roof', x: 2.9, y: 34.6, z: 2, w: 2.6, h: 1.2, d: 1.6 },
      { shape: 'box', palette: 'roof', x: 0.4, y: 34.7, z: 3.05, w: 9.8, h: 1.4, d: 0.16 },
      { shape: 'box', palette: 'roof', x: 0.4, y: 36.05, z: -1.8, w: 0.22, h: 4.1, d: 0.22 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.76, z: 9.75, w: 7.6, h: 0.22, d: 1.5 },
    ];
    if (type === 'grainCanteen') {
      const parts = [];
      for (let i = 0; i < 8; i += 1) {
        const x = -9.2 + (i + 0.5) * 2.3, h = 4.95 + (x + 9.2) * 2.75 / 18.4;
        parts.push({ shape: 'box', palette: 'freightWhite', x, y: h / 2, z: 0, w: 2.3, h, d: 18.4 });
        parts.push({ shape: 'box', palette: 'roof', x, y: h + 0.09, z: 0, w: 2.3, h: 0.18, d: 18.8 });
      }
      parts.push({ shape: 'box', palette: 'freightRust', x: 0, y: 4.38, z: 9.24, w: 18.4, h: 1.14, d: 0.08 });
      parts.push({ shape: 'box', palette: 'roof', x: 0, y: 3.66, z: 9.75, w: 7.2, h: 0.22, d: 1.5 });
      return parts;
    }
    if (type === 'hoverDelivery') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.7, z: 0, w: 18.4, h: 5.4, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.25, z: 9.2, w: 17.8, h: 3.2, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.55, z: 9.22, w: 18.5, h: 1.7, d: 0.24 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.56, z: 0, w: 18.8, h: 0.32, d: 18.8 },
      { shape: 'box', palette: 'glass', x: -5.2, y: 13.81, z: -5.1, w: 6.4, h: 16.18, d: 6.5 },
      { shape: 'box', palette: 'roof', x: -5.2, y: 22.025, z: -5.1, w: 6.8, h: 0.25, d: 6.9 },
      { shape: 'box', palette: 'roof', x: -5.2, y: 23.2, z: -5.1, w: 0.14, h: 2.1, d: 0.14 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.76, z: 9.72, w: 7.6, h: 0.22, d: 1.5 },
    ];
    if (type === 'verdeNursery') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.6, z: 0, w: 18.4, h: 5.2, d: 18.4 },
      { shape: 'gable', palette: 'glass', x: 0, y: 6.4, z: 0, w: 18.4, h: 2.4, d: 18.8 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.45, z: 9.2, w: 17.8, h: 3.6, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.55, z: 9.22, w: 18.5, h: 1.1, d: 0.24 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.76, z: 9.75, w: 7.4, h: 0.22, d: 1.5 },
    ];
    if (type === 'zenithPlanetarium') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.675, z: 0, w: 18.4, h: 5.35, d: 18.4 },
      { shape: 'box', palette: 'policeTrim', x: 0, y: 2.72, z: -9.23, w: 17.2, h: 4.62, d: 0.06 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.15, z: 9.2, w: 17.8, h: 3.1, d: 0.1 },
      { shape: 'box', palette: 'innovationAccent', x: 0, y: 4.95, z: 9.2, w: 18.4, h: 1.2, d: 0.24 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.515, z: 0, w: 18.8, h: 0.33, d: 18.8 },
      { shape: 'box', palette: 'glass', x: 0, y: 6.79, z: 4.5, w: 11.5, h: 2.22, d: 8.6 },
      { shape: 'box', palette: 'roof', x: 0, y: 8.025, z: 4.5, w: 11.8, h: 0.25, d: 8.8 },
      { shape: 'box', palette: 'innovationAccent', x: -6.5, y: 7.5, z: 9.2, w: 3, h: 4.3, d: 0.5 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.66, z: 9.75, w: 7.4, h: 0.22, d: 1.5 },
    ];
    if (type === 'mosaicMarket') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.78, z: 0, w: 18.4, h: 5.55, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.0, z: 9.22, w: 17.8, h: 3.2, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.92, z: 9.23, w: 18.4, h: 1.25, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.76, z: 9.75, w: 8.6, h: 0.22, d: 1.5 },
      { shape: 'box', palette: 'roof', x: 0, y: 5.74, z: 0, w: 19.15, h: 0.38, d: 18.95 },
      { shape: 'box', palette: 'innovationAccent', x: -7.4, y: 7.3, z: 9.32, w: 2.1, h: 3, d: 0.3 },
      { shape: 'box', palette: 'foliage', x: -5.8, y: 6.3, z: -5.9, w: 3.4, h: 0.54, d: 1.5 },
    ];
    if (type === 'courtResidence') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 3.6, z: 0, w: 18.4, h: 7.2, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 3.6, z: 9.22, w: 17.8, h: 6.7, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 7.325, z: 0, w: 19, h: 0.25, d: 18.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.15, z: 9.7, w: 7.6, h: 0.2, d: 1.4 },
      { shape: 'box', palette: 'neutral', x: 1, y: 15.625, z: -1, w: 14.2, h: 16.35, d: 13.2 },
      { shape: 'box', palette: 'glass', x: 1, y: 15.625, z: 5.66, w: 13.7, h: 15.5, d: 0.1 },
      ...Array.from({ length: 5 }, (_, floor) => ({ shape: 'box', palette: 'roof', x: 1, y: 7.6 + floor * 3.05, z: 6.55, w: 12.2, h: 0.24, d: 2.15 })),
      { shape: 'box', palette: 'roof', x: 1, y: 23.95, z: -1, w: 14.6, h: 0.3, d: 13.6 },
      { shape: 'box', palette: 'foliage', x: 1, y: 24.55, z: -4.4, w: 12.1, h: 0.55, d: 1.4 },
    ];
    if (type === 'rinseLaundry') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2.7, z: 0, w: 18.4, h: 5.4, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.05, z: 9.22, w: 17.8, h: 3, d: 0.1 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 4.55, z: 9.3, w: 18.4, h: 1.45, d: 0.1 },
      { shape: 'rinseRoof', palette: 'roof', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.66, z: 9.65, w: 7.4, h: 0.22, d: 1.3 },
      { shape: 'box', palette: 'foliage', x: 5.5, y: 6.8, z: -5.2, w: 4.7, h: 0.6, d: 1.3 },
    ];
    if (type === 'aeroStation') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 3.04, z: 0, w: 18.4, h: 6.08, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 2.1, z: 9.22, w: 17.8, h: 3.1, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.2, z: 0, w: 18.8, h: 0.24, d: 18.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 4.9, z: 9.3, w: 18.4, h: 1.25, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.72, z: 9.65, w: 7.6, h: 0.2, d: 1.3 },
      { shape: 'box', palette: 'glass', x: 5.8, y: 8.25, z: -5.5, w: 3.6, h: 3.8, d: 3.6 },
      { shape: 'box', palette: 'roof', x: 5.8, y: 10.25, z: -5.5, w: 3.8, h: 0.2, d: 3.8 },
      { shape: 'box', palette: 'innovationAccent', x: 5.8, y: 12.35, z: -5.5, w: 0.25, h: 4.4, d: 0.25 },
      { shape: 'box', palette: 'innovationAccent', x: 5.8, y: 12.35, z: -5.5, w: 4.4, h: 0.2, d: 0.25 },
    ];
    if (type === 'atlasTower') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 4, z: 0, w: 18.4, h: 8, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 0, y: 4, z: 9.22, w: 18.0, h: 6.8, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 8.225, z: 0, w: 19.2, h: 0.25, d: 18.6 },
      { shape: 'box', palette: 'glass', x: 1, y: 14.925, z: -1, w: 15, h: 13.15, d: 14 },
      { shape: 'box', palette: 'glass', x: 1.8, y: 25.5, z: -1.5, w: 12, h: 8, d: 11 },
      { shape: 'box', palette: 'glass', x: 2.3, y: 31.75, z: -1.8, w: 8, h: 4.5, d: 8 },
      { shape: 'box', palette: 'roof', x: 2.3, y: 34.125, z: -1.8, w: 8.3, h: 0.25, d: 8.3 },
      { shape: 'horizontalHalo', palette: 'innovationAccent', x: 2.3, y: 36.1, z: -1.8, w: 6.4, h: 6.4, d: 6.4 },
      { shape: 'box', palette: 'innovationAccent', x: 2.3, y: 37.2, z: -1.8, w: 0.16, h: 2.2, d: 0.16 },
    ];
    if (type === 'veilPavilion') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 2, z: 0, w: 18.4, h: 4, d: 18.4 },
      { shape: 'veilArch', palette: 'roof', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 },
      { shape: 'veilGable', palette: 'glass', x: 0, y: 0, z: 9.18, w: 1, h: 1, d: 1 },
      { shape: 'box', palette: 'glass', x: 0, y: 2, z: 9.22, w: 17.6, h: 2.6, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.51, z: 9.5, w: 6.6, h: 0.18, d: 1 },
    ];
    if (type === 'viaHall') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 3.03, z: 0, w: 18.4, h: 6.05, d: 18.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.185, z: 0, w: 18.6, h: 0.27, d: 18.4 },
      { shape: 'box', palette: 'freightWhite', x: -2.4, y: 6.65, z: -2, w: 8.2, h: 0.66, d: 11.8 },
      { shape: 'box', palette: 'roof', x: -2.4, y: 7.1, z: -2, w: 8.4, h: 0.1, d: 12 },
      { shape: 'box', palette: 'freightRust', x: 5.9, y: 8.22, z: -5.4, w: 2.8, h: 3.8, d: 2.8 },
      { shape: 'box', palette: 'glass', x: 0, y: 1.8, z: 9.2, w: 17.6, h: 2.8, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.55, z: 9.45, w: 8, h: 0.2, d: 1.1 },
      { shape: 'box', palette: 'freightRust', x: 0, y: 4.2, z: 9.3, w: 18.4, h: 1.2, d: 0.12 },
    ];
    if (type === 'spokeCycle') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 3.08, z: 0, w: 18.4, h: 6.16, d: 18.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.265, z: 0, w: 18.6, h: 0.23, d: 18.4 },
      { shape: 'box', palette: 'freightWhite', x: -3.5, y: 6.83, z: -1.4, w: 9.4, h: 0.9, d: 13.8 },
      { shape: 'box', palette: 'roof', x: -3.5, y: 7.47, z: -1.4, w: 9.8, h: 0.16, d: 14.2 },
      { shape: 'box', palette: 'glass', x: 0, y: 2, z: 9.2, w: 17.6, h: 3, d: 0.12 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.65, z: 9.45, w: 7.4, h: 0.2, d: 1.1 },
      { shape: 'box', palette: 'freightRust', x: 0, y: 5.45, z: 9.32, w: 17.5, h: 0.84, d: 0.12 },
    ];
    if (type === 'weaveWorkshop') return [
      { shape: 'box', palette: 'freightWhite', x: 0, y: 3.8, z: 0, w: 18.4, h: 7.6, d: 18.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 7.77, z: 0, w: 19.2, h: 0.25, d: 18.4 },
      { shape: 'box', palette: 'glass', x: 5.65, y: 1.6, z: 9.2, w: 7.5, h: 3.1, d: 0.12 },
      { shape: 'box', palette: 'glass', x: 2.7, y: 5.28, z: 9.32, w: 6.8, h: 1.75, d: 0.10 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.11, z: 9.5, w: 7.2, h: 0.18, d: 1.0 },
      { shape: 'box', palette: 'innovationAccent', x: -6.5, y: 5.35, z: 9.3, w: 3.6, h: 3.3, d: 0.15 },
    ];
    if (type === 'loopWorks') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 3.2, z: -2.5, w: 23, h: 6.4, d: 16.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 6.46, z: -2.5, w: 23.5, h: 0.22, d: 17 },
      { shape: 'box', palette: 'freightTeal', x: 0, y: 5.25, z: 5.96, w: 18.4, h: 0.72, d: 0.1 },
      { shape: 'box', palette: 'roof', x: 0, y: 3.89, z: 6.9, w: 11, h: 0.18, d: 2.2 },
    ];
    if (type.startsWith('west')) {
      const ground = { shape: 'box', palette: 'forecourt', x: 0, y: 0.02, z: 0, w, h: 0.04, d };
      const volume = (palette, x, y, z, width, height, depth, shape = 'box') => ({ shape, palette, x, y, z, w: width, h: height, d: depth });
      if (type === 'westFreightWarehouse') return [ground,
        volume('industrialWall', 0, 3.65, -6.2, 23, 7.2, 12.4),
        volume('roof', 0, 8.2, -6.2, 23.4, 2, 12.8, 'gable'),
        ...[-6.2, 6.2].map((x) => volume('forecourt', x, 2.3, 0.2, 5, 4.2, 0.2)),
      ];
      if (type === 'westColdWarehouse') return [ground,
        volume('freightWhite', 0, 3.6, -6.15, 23, 7.1, 12.3),
        volume('freightBlue', 0, 6.25, 0.1, 23.1, 1.1, 0.13),
        volume('roof', 0, 7.25, -6.15, 23.4, 0.2, 12.7),
        ...[-6.2, 6.2].map((x) => volume('forecourt', x, 2.3, 0.2, 5, 4.2, 0.2)),
        volume('freightWhite', 0, 1.3, 8.3, 6, 2.55, 2.55),
      ];
      if (type === 'westContainerYard') return [ground,
        ...[-8.3, 8.3].flatMap((x) => [-8.3, -4.8].map((z) => volume(x < 0 ? (z < -6 ? 'freightBlue' : 'freightRust') : (z < -6 ? 'freightTeal' : 'freightWhite'), x, 1.325, z, 6, 2.55, 2.55))),
        ...[-8.3, 8.3].map((x) => volume(x < 0 ? 'freightRust' : 'freightBlue', x, 3.925, -8.3, 6, 2.55, 2.55)),
        ...[-11.7, 11.7].map((x) => volume('freightYellow', x, 5, -1.8, 0.5, 10, 0.7)),
        volume('freightYellow', 0, 10, -1.8, 24, 0.65, 0.8),
      ];
      return [ground, volume('freightBlue', 0, 2.8, -5, 23, 5.4, 14), volume('roof', 0, 5.55, -5, 23.4, 0.25, 14.4)];
    }
    if (type === 'cityCinema') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 4.5, z: -0.9, w: 22.4, h: 9, d: 19.8 },
      { shape: 'box', palette: 'roof', x: 0, y: 9.05, z: -0.9, w: 22.5, h: 0.3, d: 19.9 },
      { shape: 'box', palette: 'forecourt', x: 0, y: 4.95, z: 9.75, w: 21.9, h: 0.22, d: 2.6 },
      { shape: 'box', palette: 'innovationAccent', x: 0, y: 5.1, z: 11, w: 21.6, h: 0.12, d: 0.1 },
    ];
    if (type === 'innovationCenter') return [
      { shape: 'box', palette: 'forecourt', x: 0, y: 0.02, z: 0, w: 23, h: 0.04, d: 23 },
      { shape: 'box', palette: 'neutral', x: 0, y: 3.1, z: -0.7, w: 20.8, h: 6.2, d: 19 },
      { shape: 'box', palette: 'glass', x: -0.6, y: 18.3, z: -1.4, w: 18.4, h: 24, d: 15.6 },
      { shape: 'box', palette: 'glass', x: 0.7, y: 40.8, z: -1.9, w: 15.4, h: 21, d: 13.8 },
      { shape: 'box', palette: 'glass', x: 1.8, y: 60.3, z: -2.4, w: 12.2, h: 18, d: 11 },
      { shape: 'box', palette: 'roof', x: 1.8, y: 69.6, z: -2.4, w: 12.6, h: 0.4, d: 11.4 },
      ...[-1.5, 5.1].map((x) => ({ shape: 'box', palette: 'roof', x, y: 73.4, z: -2.4, w: 0.25, h: 7.2, d: 0.25 })),
      { shape: 'box', palette: 'innovationAccent', x: 1.8, y: 77, z: -2.4, w: 7, h: 0.18, d: 0.2 },
      { shape: 'halo', palette: 'innovationAccent', x: 1.8, y: 73.4, z: -2.25, w: 6.8, h: 6.8, d: 6.8 },
      { shape: 'haloTurned', palette: 'roof', x: 1.8, y: 73.4, z: -2.25, w: 6.8, h: 6.8, d: 6.8 },
    ];
    if (type.startsWith('neighborhood')) {
      const sx = record.scaleX, sz = record.scaleZ;
      const ground = { shape: 'box', palette: type === 'neighborhoodShops' ? 'forecourt' : 'lawn', x: 0, y: 0.02, z: 0, w, h: 0.04, d };
      const volume = (x, y, z, width, height, depth, palette) => ({ shape: 'box', palette, x: x * sx, y, z: z * sz, w: width * sx, h: height, d: depth * sz });
      if (type === 'neighborhoodTownhouses') return [ground,
        volume(-9, 3.6, -6, 8, 7.2, 12, 'rowBrick'), volume(0, 3.6, -6, 8, 7.2, 12, 'rowPlaster'),
        volume(9, 3.55, -6, 8, 7.1, 12, 'neutral'), volume(9, 5, 0.08, 7.8, 3.2, 0.1, 'glass'),
        volume(9, 3, 0.62, 4.4, 0.14, 1.24, 'roof')];
      if (type === 'neighborhoodApartments') return [ground, ...[-7.7, 7.7].map((x) => volume(x, 5.55, -6.1, 12.6, 11, 12.8, 'neutral'))];
      if (type === 'neighborhoodShops') return [ground, ...[-7.7, 7.7].map((x, i) => volume(x, 3.35, -5.8, 12.8, 6.7, 14.2, i ? 'rowPlaster' : 'rowBrick'))];
      return [ground, volume(0, 3.45, -7, 26, 6.9, 14, 'neutral'), volume(8.3, 0.03, 8.5, 11.5, 0.06, 11.5, 'forecourt')];
    }
    if (type === 'fireStation') return [
      { shape: 'box', palette: 'neutral', x: 4.15, y: 2.6, z: 0, w: 14.2, h: 5.2, d: 21.6 },
      { shape: 'box', palette: 'neutral', x: -7.15, y: 4.7, z: 0, w: 8.4, h: 9.4, d: 21.6 },
      { shape: 'box', palette: 'fireTrim', x: 0, y: 5.08, z: 10.65, w: 22.6, h: 0.7, d: 0.5 },
      { shape: 'box', palette: 'roof', x: -7.15, y: 9.45, z: 0, w: 8.8, h: 0.2, d: 22 },
    ];
    if (type === 'library') return [
      { shape: 'box', palette: 'neutral', x: 0, y: 2.1, z: 0, w: 22, h: 4.2, d: 21 },
      { shape: 'box', palette: 'glass', x: 0, y: 6.1, z: 0, w: 20.4, h: 3.8, d: 19.4 },
      { shape: 'box', palette: 'roof', x: 0, y: 8.72, z: -0.9, w: 21.8, h: 0.14, d: 20 },
      ...[-5, 0, 5].flatMap((x) => [-0.6, 3.3].map((z) => ({ shape: 'box', palette: 'forecourt', x, y: 9.02, z, w: 2.6, h: 0.16, d: 1.9 }))),
      { shape: 'box', palette: 'roof', x: -6, y: 9.24, z: -7.4, w: 2.3, h: 0.78, d: 1.8 },
      { shape: 'box', palette: 'roof', x: 5.5, y: 9.24, z: -7.4, w: 2, h: 0.78, d: 1.8 },
    ];
    if (type === 'policeStation') return [
      { shape: 'box', palette: 'neutral', x: -4.35, y: 4.75, z: 0, w: 13.9, h: 9.5, d: 21.2 },
      { shape: 'box', palette: 'neutral', x: 6.75, y: 2.5, z: 0, w: 8.6, h: 5, d: 21.2 },
      { shape: 'box', palette: 'policeTrim', x: 0, y: 5.27, z: 10.54, w: 22.6, h: 0.75, d: 0.48 },
      { shape: 'box', palette: 'roof', x: -4.35, y: 9.66, z: 0, w: 14.2, h: 0.17, d: 21.6 },
      { shape: 'box', palette: 'roof', x: -7.5, y: 9.95, z: -7.8, w: 3, h: 0.4, d: 2.6 },
    ];
    if (type === 'medicalCenter') return [
      { shape: 'box', palette: 'neutral', x: -4.5, y: 8.95, z: -0.1, w: 13.6, h: 17.9, d: 20.9 },
      { shape: 'box', palette: 'neutral', x: 6.55, y: 2.4, z: 0, w: 8.4, h: 4.8, d: 20.9 },
      { shape: 'box', palette: 'glass', x: 6.55, y: 6.65, z: -4.65, w: 8.4, h: 3.2, d: 11.6 },
      { shape: 'box', palette: 'roof', x: -4.5, y: 18.12, z: -0.1, w: 13.8, h: 0.12, d: 21.1 },
      { shape: 'box', palette: 'roof', x: -8, y: 18.48, z: -7.6, w: 3.4, h: 0.6, d: 2.5 },
      { shape: 'box', palette: 'policeTrim', x: -4.5, y: 5.28, z: 10.6, w: 13.5, h: 0.52, d: 0.45 },
      { shape: 'box', palette: 'fireTrim', x: 6.55, y: 5.28, z: 10.6, w: 8.6, h: 0.52, d: 0.45 },
      { shape: 'box', palette: 'neutral', x: 8.7, y: 9.7, z: 1.14, w: 2.2, h: 2.6, d: 0.18 },
      { shape: 'box', palette: 'fireTrim', x: 8.7, y: 9.7, z: 1.25, w: 1.7, h: 0.45, d: 0.08 },
      { shape: 'box', palette: 'fireTrim', x: 8.7, y: 9.7, z: 1.25, w: 0.45, h: 1.7, d: 0.08 },
    ];
    if (type.startsWith('frontage')) {
      const direction = record.rotation === 0 ? 1 : -1;
      const parts = [
        { shape: 'box', palette: type === 'frontageGarden' ? 'lawn' : type === 'frontageCharge' ? 'forecourt' : 'neutral', x: direction * (record.pad.x - record.x), y: 0.01, z: direction * (record.pad.z - record.z), w: record.pad.width, h: 0.02, d: record.pad.depth },
        { shape: 'box', palette: 'roof', x: type === 'frontageGarden' ? -2.2 : 0, y: type === 'frontageGarden' ? 3.1 : type === 'frontageInfo' ? 3.35 : 3.8, z: type === 'frontageGarden' ? 0.45 : 0, w: type === 'frontageGarden' ? 5.3 : 9.6, h: 0.2, d: type === 'frontageGarden' ? 4.7 : 7.6 },
      ];
      if (type === 'frontageCharge') parts.push({ shape: 'box', palette: 'neutral', x: -2.85, y: 1.45, z: 1.65, w: 3, h: 2.9, d: 2.65 });
      else if (type === 'frontageInfo') parts.push({ shape: 'box', palette: 'glass', x: 0, y: 1.6, z: 3.15, w: 8.5, h: 2.55, d: 0.12 });
      else parts.push({ shape: 'cylinder', palette: 'foliage', x: 2.45, y: 3.35, z: 0.75, w: 2.4, h: 1.3, d: 2.4 });
      for (const tree of record.trees) parts.push({ shape: 'cylinder', palette: 'foliage', x: direction * (tree.x - record.x), y: 2.6, z: direction * (tree.z - record.z), w: 2.4, h: 1.3, d: 2.4 });
      return parts;
    }
    const palette = paletteFor(record);
    const podium = Math.min(4.8, h * 0.32);
    const parts = [{ shape: 'box', palette: 'neutral', x: 0, y: podium / 2, z: 0, w: w * 0.96, h: podium, d: d * 0.90 }];
    const add = (shape, x, bottom, z, width, height, depth, material = palette) => parts.push({ shape, palette: material, x, y: bottom + height / 2, z, w: width, h: height, d: depth });
    if (type === 'twin') {
      add('box', -w * 0.21, podium, 0, w * 0.36, h * 0.79 - podium, d * 0.64);
      add('box', w * 0.20, podium, 0, w * 0.34, h - podium, d * 0.58);
      add('box', w * 0.20, h - 0.35, 0, w * 0.36, 0.7, d * 0.60, 'roof');
    } else if (type === 'spire') {
      add('box', 0, podium, 0, w * 0.73, h * 0.68 - podium, d * 0.73);
      add('box', 0, h * 0.68, 0, w * 0.58, h * 0.21, d * 0.58);
      add('crown', 0, h * 0.89, 0, w * 0.50, h * 0.11, d * 0.50, 'roof');
    } else if (type === 'terrace') {
      add('box', 0, podium, 0, w * 0.82, h * 0.49 - podium, d * 0.82);
      add('box', 0, h * 0.49, 0, w * 0.62, h * 0.28, d * 0.62);
      add('box', 0, h * 0.77, 0, w * 0.40, h * 0.23, d * 0.42);
    } else if (type === 'hub' || type === 'atelierStudio') {
      add('cylinder', 0, podium, 0, w * 0.74, h - podium - 1, d * 0.74);
      add('cylinder', 0, h - 1, 0, w * 0.76, 1, d * 0.76, 'roof');
    } else if (type === 'hospital') {
      add('box', -w * 0.18, podium, 0, w * 0.50, h - podium, d * 0.72);
      add('box', w * 0.24, podium, 0, w * 0.34, h * 0.68 - podium, d * 0.62);
      add('box', -w * 0.18, h - 0.3, 0, w * 0.52, 0.6, d * 0.74, 'roof');
    } else if (type === 'industrial' || type === 'mall' || type === 'garage') {
      add('box', 0, podium, 0, w * 0.88, h - podium - 0.6, d * 0.82);
      add('box', 0, h - 0.6, 0, w * 0.90, 0.6, d * 0.84, 'roof');
      if (type === 'industrial') add('cylinder', -w * 0.24, h, -d * 0.14, w * 0.12, h * 0.18, w * 0.12, 'roof');
    } else {
      add('box', 0, podium, 0, w * 0.74, h - podium - 0.7, d * 0.74);
      add('box', 0, h - 0.7, 0, w * 0.77, 0.7, d * 0.77, 'roof');
    }
    return parts;
  }
  for (const record of records) {
    record.proxyParts = proxyParts(record);
    for (const part of record.proxyParts) {
      const key = `${part.shape}:${part.palette}`;
      if (!farGroups.has(key)) farGroups.set(key, []);
      farGroups.get(key).push({ record, part });
    }
  }
  for (const [key, items] of farGroups) {
    const [shape, palette] = key.split(':');
    const mesh = new THREE.InstancedMesh(proxyGeometry[shape], proxyMaterials[palette], items.length);
    items.forEach(({ part }, index) => { part.proxy = mesh; part.index = index; });
    farGroups.set(key, mesh);
    scene.add(mesh);
  }
  const dummy = new THREE.Object3D();
  function setProxy(record, visible) {
    const c = Math.cos(record.rotation), s = Math.sin(record.rotation);
    for (const part of record.proxyParts) {
      dummy.position.set(record.x + c * part.x + s * part.z, visible ? part.y : -1000, record.z - s * part.x + c * part.z);
      dummy.rotation.set(0, record.rotation + (part.shape === 'crown' ? Math.PI / 4 : 0), 0);
      dummy.scale.set(visible ? part.w : 0.0001, visible ? part.h : 0.0001, visible ? part.d : 0.0001);
      dummy.updateMatrix();
      part.proxy.setMatrixAt(part.index, dummy.matrix);
      part.proxy.instanceMatrix.needsUpdate = true;
    }
  }
  for (const record of records) setProxy(record, true);
  for (const mesh of farGroups.values()) mesh.computeBoundingSphere();
  const fitnessRecord = records.find((record) => record.type === 'pulseFitness');
  const fitnessChunk = [...chunks.values()].find((chunk) => chunk.records.includes(fitnessRecord));
  if (!fitnessRecord || !fitnessChunk) throw new Error('健身中心未加入城市街区');

  function loadChunk(chunk) {
    const group = new THREE.Group();
    scene.add(group);
    for (const record of chunk.records) {
      const object = record.kind === 'building' ? getBuilding(record.type).group.clone(true) : propTypes.get(record.kind).clone(true);
      if (record.type?.startsWith('frontage')) group.add(createArterialForecourt(record));
      object.position.set(record.x, 0, record.z);
      object.rotation.y = record.rotation;
      if (record.kind === 'building') { object.scale.set(record.scaleX, record.scaleY, record.scaleZ); setProxy(record, false); }
      group.add(object);
    }
    batchStaticMeshes(group);
    chunk.group = group;
  }
  function unloadChunk(chunk) {
    for (const record of chunk.records) if (record.kind === 'building') setProxy(record, true);
    chunk.group.traverse((object) => { if (object.isInstancedMesh) object.dispose(); });
    scene.remove(chunk.group);
    chunk.group = null;
  }
  let fitnessNearby = false, lastX = -1, lastZ = -1, lastCameraX = Infinity, lastCameraZ = Infinity;
  const chunkCoordinate = (value) => Math.max(0, Math.min(Math.ceil(WORLD_LIMIT * 2 / CHUNK_SIZE) - 1, Math.floor((value + WORLD_LIMIT) / CHUNK_SIZE)));
  let loadedChunks = new Set();
  function update(position, cameraPosition) {
    fitnessNearby = Math.hypot(cameraPosition.x - fitnessRecord.x, Math.max(0, cameraPosition.y - 5), cameraPosition.z - fitnessRecord.z) < 80;
    const x = chunkCoordinate(position.x), z = chunkCoordinate(position.z);
    if (x === lastX && z === lastZ && cameraPosition.x === lastCameraX && cameraPosition.z === lastCameraZ) return false;
    lastX = x; lastZ = z; lastCameraX = cameraPosition.x; lastCameraZ = cameraPosition.z;
    const cameraX = chunkCoordinate(cameraPosition.x), cameraZ = chunkCoordinate(cameraPosition.z);
    const desired = new Set();
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
      const playerKey = `${x + dx},${z + dz}`;
      if (chunks.has(playerKey)) desired.add(playerKey);
      const cx = cameraX + dx, cz = cameraZ + dz;
      const minX = cx * CHUNK_SIZE - WORLD_LIMIT, minZ = cz * CHUNK_SIZE - WORLD_LIMIT;
      const distanceX = Math.max(minX - cameraPosition.x, 0, cameraPosition.x - minX - CHUNK_SIZE);
      const distanceZ = Math.max(minZ - cameraPosition.z, 0, cameraPosition.z - minZ - CHUNK_SIZE);
      const cameraKey = `${cx},${cz}`;
      if (distanceX * distanceX + distanceZ * distanceZ <= 45 * 45 && chunks.has(cameraKey)) desired.add(cameraKey);
    }
    let changed = false;
    for (const key of loadedChunks) if (!desired.has(key)) { unloadChunk(chunks.get(key)); changed = true; }
    for (const key of desired) if (!loadedChunks.has(key)) { loadChunk(chunks.get(key)); changed = true; }
    loadedChunks = desired;
    return changed;
  }
  const initialPosition = new THREE.Vector3(CITY_START.x, 1.7, CITY_START.z);
  update(initialPosition, initialPosition);
  return {
    records,
    routes,
    layerObstacles,
    flightParents,
    update,
    hasDetailAt(x, z) { return loadedChunks.has(`${chunkCoordinate(x)},${chunkCoordinate(z)}`); },
    setNight(night, time) {
      for (const name of ['glass', 'brick', 'neutral', 'rowBrick', 'rowPlaster']) proxyMaterials[name].emissiveIntensity = night * 0.28;
      proxyMaterials.innovationAccent.emissiveIntensity = 0.18 + night * 1.1;
      prototypes.get('atlasTower').setNight(night);
      prototypes.get('aeroStation').setNight(night);
      prototypes.get('rinseLaundry').setNight(night);
      prototypes.get('courtResidence').setNight(night);
      prototypes.get('mosaicMarket').setNight(night);
      prototypes.get('zenithPlanetarium').setNight(night);
      prototypes.get('verdeNursery').setNight(night);
      prototypes.get('hoverDelivery').setNight(night);
      prototypes.get('grainCanteen').setNight(night);
      prototypes.get('voltCenter').setNight(night);
      prototypes.get('lumeSalon').setNight(night);
      prototypes.get('irisOptics').setNight(night);
      prototypes.get('circuitWorkshop').setNight(night);
      prototypes.get('formStudio').setNight(night);
      prototypes.get('relayCenter').setNight(night);
      prototypes.get('coreCenter').setNight(night);
      prototypes.get('gridStation').setNight(night);
      prototypes.get('switchPavilion').setNight(night);
      prototypes.get('accessCenter').setNight(night);
      prototypes.get('pluviaCenter').setNight(night);
      prototypes.get('pharmacy').setNight(night);
      prototypes.get('marketHall').setNight(night);
      prototypes.get('workspaceOffice').setNight(night);
      prototypes.get('northlineOffice').setNight(night);
      setNeighborhoodLighting(night);
      setInnovationLighting(night);
      setHotelLighting(night);
      setShoppingArcadeLighting(night);
      setEcoPavilionLighting(night);
      setTerracedParkingLighting(night);
      setMobilityCenterLighting(night);
      setAuraCafeLighting(night);
      setNovaServiceLighting(night);
      setPulseFitnessLighting(night);
      setSkyForumLighting(night);
      setFuturePavilionLighting(night);
      setBasketballCourtLighting(night);
      setTransitHallLighting(night);
      setLightArtLighting(night);
      setParcelCenterLighting(night);
      setResonanceHallLighting(night);
      setNightDinerLighting(night);
      setArcadeLighting(night);
      setShowroomLighting(night);
      setTideQuarterLighting(night);
      if (fitnessChunk.group && fitnessNearby) updatePulseFitnessScreen(time);
      setWestportLighting(night);
      updateCinema(night, time);
    },
  };
}
