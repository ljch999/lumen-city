import * as THREE from 'three';
import { createBuilding, createCentralOfficeTower, createCentralBusinessOffice, createNovaTower, createCityHubBuilding, createCivicGalleryBuilding, createRibbonStudioBuilding, createVectorLabBuilding, createAetherMarketBuilding, createNorthHouseBuilding, createOneLumenBuilding, createHorizonFloristBuilding, createOrbitSoundBuilding, createGreenwayLabBuilding, createCanopyBooksBuilding, createAuroraCafeBuilding, setBuildingLighting } from './buildings.js';
import { createStreetLamp, createTree, createBench, createPlanter, createKiosk, createVehicle, STREET_LAMP_HEIGHT } from './street.js';
import { createDistricts, districtAt, insideArea, insideReserved, roadWidth, WORLD_LIMIT, NORTH_EDGE_ROAD_Z, NORTH_EDGE_ROAD_WIDTH, BLOCK_SIZE, CHUNK_SIZE, CROSSWALK_OFFSET, CROSSWALK_DEPTH, COAST_X, BAY_ISLAND, PIER, PARK, AIRPORT, RESERVE, STADIUM, SKYLINE, STATION, MARKET, WATERFRONT, CITY_GARDEN, LIBRARY, CITY_HOTEL, ECO_PAVILION, TERRACED_PARKING, MOBILITY_CENTER, SKY_FORUM, FUTURE_PAVILION, LIGHT_ART_CENTER, BASKETBALL_COURT, TRANSIT_HALL, PARCEL_CENTER, RESONANCE_HALL, NIGHT_DINER, NEON_ARCADE, NEXUS_SHOWROOM, INNOVATION_CENTER, PULSE_FITNESS, TIDE_QUARTER, RAIL_Z, riverCenter, isRiver, isArterial, railCrossingHeight } from './districts.js';
import { createSpatialIndex, createLayerSpatialIndex } from './spatial.js';
import { createLandmark } from './landmarks.js';
import { createTraffic } from './traffic.js';
import { NORTH_COAST_LOOP, NORTH_RETURN } from './traffic-networks.js';
import { createTrafficDrivers } from './vehicle-driver.js';
import { createTrafficContactShadows } from './traffic-contact-shadows.js';
import { addRiver, bridgeGroundHeight } from './waterways.js';
import { clipRiverRoadMarks } from './river-road-marks.js';
import { createRiverBridge } from './river-bridge.js';
import { createPedestrians } from './pedestrians.js';
import { createReserve, reserveHeight } from './reserve.js';
import { createCivicLandmark } from './civic-landmarks.js';
import { createStadiumActivity, stadiumPitchGround } from './stadium-activity.js';
import { createStadiumConcourse, stadiumConcourseArea, stadiumConcourseSurface } from './stadium-concourse.js';
import { addArterial } from './arterial.js';
import { createUrbanLandmark, setUrbanLighting } from './urban-landmarks.js';
import { addRailway, railGroundHeight } from './railway.js';
import { createRailLandmark } from './rail-landmark.js';
import { createRailService } from './rail-service.js';
import { createRailTerminals } from './rail-terminals.js';
import { createAtmosphere } from './atmosphere.js';
import { createPavingTexture } from './paving.js';
import { createStreetLighting } from './street-lighting.js';
import { createTrafficSignals } from './traffic-signals.js';
import { createMarketDistrict, marketOfficeLayeredArea, marketOfficeWalkSurface } from './market-district.js';
import { createWaterfront } from './waterfront.js';
import { createWaterfrontCyclists } from './waterfront-cyclists.js';
import { createOceanMaterial } from './ocean.js';
import { createWorldOutskirts } from './world-outskirts.js';
import { createBayIsland, bayGroundHeight, bayWaterObstacles } from './bay-island.js';
import { createBayVisitors } from './bay-visitors.js';
import { createBayPatrol } from './bay-patrol.js';
import { createBayCoastCenter } from './bay-coast-center.js';
import { createBayUrbanQuarter } from './bay-urban-quarter.js';
import { createShopLighting } from './shop-lighting.js';
import { createTransitStops } from './transit-stops.js';
import { createBusService } from './bus-service.js';
import { createLiveTransitDisplays } from './live-transit-displays.js';
import { createStreetCorners } from './street-corners.js';
import { createNeighborhoodWayfinding } from './neighborhood-wayfinding.js';
import { createAccessStreetWayfinding } from './access-street-wayfinding.js';
import { createEastStreetRest } from './east-street-rest.js';
import { createCityGarden, cityGardenGround } from './city-garden.js';
import { createCityWeather } from './weather.js';
import { configureRoadWeather } from './road-weather.js';
import { ecoPavilionGround } from './eco-pavilion.js';
import { terracedParkingGround } from './terraced-parking.js';
import { skyForumGround, skyForumNavigationRoutes } from './sky-forum.js';
import { mobilityCenterGround } from './mobility-center.js';
import { futurePavilionSurface, futurePavilionSlabs } from './future-pavilion.js';
import { futurePavilionVisitorRoutes } from './future-pavilion-visitors.js';
import { createCentralTowerLift, centralTowerLayeredArea } from './central-tower-lift.js';
import { basketballCourtGround } from './basketball-court.js';
import { createBasketballActivity } from './basketball-activity.js';
import { createLightArtInstallation, lightArtSurface, lightArtSlabs, LIGHT_ART_UPPER } from './light-art-center.js';
import { createHotelSkyLift, hotelCanopySlabs, hotelLayeredArea, HOTEL_LOBBY_HEIGHT, HOTEL_LOBBY_ROOF, HOTEL_SKY_HEIGHT } from './hotel-sky-lift.js';
import { libraryLayeredArea, libraryWalkSurface } from './library-landmark.js';
import { parcelLayeredArea, parcelWalkSurface } from './parcel-center.js';
import { resonanceLayeredArea, resonanceWalkSurface } from './resonance-hall.js';
import { tideQuarterLayeredArea, tideQuarterWalkSurface } from './tide-quarter.js';
import { ordinaryHotelWalkSurface } from './hotel-lobby.js';
import { ordinaryApartmentWalkSurface } from './apartment-lobby.js';
import { dinerLayeredArea, dinerWalkSurface } from './night-diner.js';
import { createArcadeActivity, arcadeLayeredArea, arcadeWalkSurface } from './neon-arcade.js';
import { createShowroomActivity, showroomLayeredArea, showroomWalkSurface } from './nexus-showroom.js';
import { PRISM_LAB, PRISM_NAVIGATION_AREA, PRISM_NAVIGATION_ROUTES, createPrismActivity, prismLayeredArea, prismWalkSurface } from './prism-lab.js';
import { HELIO_ENERGY, HELIO_NAVIGATION_AREA, HELIO_NAVIGATION_ROUTES, createHelioActivity, helioLayeredArea, helioWalkSurface } from './helio-energy.js';
import { ATELIER_STUDIO, ATELIER_NAVIGATION_AREA, ATELIER_NAVIGATION_ROUTES, ATELIER_VISITOR_ROUTES, createAtelierActivity, atelierArea, atelierSurface, atelierCameraSlabs } from './atelier-studio.js';
import { AQUA_HOUSE, AQUA_NAVIGATION_AREA, AQUA_NAVIGATION_ROUTES, AQUA_ROOFS, createAquaActivity } from './aqua-house.js';
import { NEST_HOME, NEST_NAVIGATION_AREA, NEST_NAVIGATION_ROUTES, NEST_FLOORS, NEST_ROOF, NEST_CANOPY, createNestActivity, nestArea, nestSurface } from './nest-home.js';
import { LOOP_WORKS, LOOP_NAVIGATION_AREA, LOOP_NAVIGATION_ROUTES, LOOP_ROOFS, createLoopActivity } from './loop-works.js';
import { WEST_MATERIAL_LAB, WEST_MATERIAL_NAVIGATION_AREA, WEST_MATERIAL_NAVIGATION_ROUTES, WEST_MATERIAL_ROOFS, createWestMaterialActivity } from './west-material-lab.js';
import { HARBOR_STATION, HARBOR_NAVIGATION_AREA, HARBOR_NAVIGATION_ROUTES, HARBOR_ROOFS, createHarborActivity } from './harbor-station.js';
import { DRIFT_ROBOTICS, DRIFT_NAVIGATION_AREA, DRIFT_NAVIGATION_ROUTES, DRIFT_ROOFS, createDriftActivity } from './drift-robotics.js';
import { COVE_CAFE, COVE_NAVIGATION_AREAS, COVE_NAVIGATION_ROUTES, COVE_ROOFS, createCoveActivity } from './cove-cafe.js';
import { createCoastalRest } from './coastal-rest.js';
import { SIGNAL_STUDIO, SIGNAL_NAVIGATION_AREAS, SIGNAL_NAVIGATION_ROUTES, SIGNAL_ROOFS, createSignalActivity } from './signal-studio.js';
import { WEAVE_WORKSHOP, WEAVE_NAVIGATION_AREAS, WEAVE_NAVIGATION_ROUTES, WEAVE_SLABS, weaveSurface, createWeaveActivity } from './weave-workshop.js';
import { SPOKE_CYCLE, SPOKE_NAVIGATION_AREAS, SPOKE_NAVIGATION_ROUTES, SPOKE_ROOFS, createSpokeActivity } from './spoke-cycle.js';
import { VIA_HALL, VIA_NAVIGATION_AREAS, VIA_NAVIGATION_ROUTES, VIA_ROOFS, createViaActivity } from './via-rest-hall.js';
import { VEIL_PAVILION, VEIL_NAVIGATION_AREAS, VEIL_NAVIGATION_ROUTES, VEIL_ROOFS, VEIL_VOLUMES, createVeilActivity } from './veil-pavilion.js';
import { ATLAS_TOWER, ATLAS_NAVIGATION_AREAS, ATLAS_NAVIGATION_ROUTES, ATLAS_SLABS, atlasSurface, createAtlasActivity } from './atlas-tower.js';
import { SHELL_STATION, SHELL_NAVIGATION_AREAS, SHELL_NAVIGATION_ROUTES, SHELL_ROOFS, createShellActivity } from './shell-station.js';
import { AERO_STATION, AERO_NAVIGATION_AREAS, AERO_NAVIGATION_ROUTES, AERO_ROOFS, AERO_ROTOR, createAeroActivity } from './aero-wind-station.js';
import { RINSE_LAUNDRY, RINSE_NAVIGATION_AREAS, RINSE_NAVIGATION_ROUTES, RINSE_ROOFS, RINSE_ROOF_PLANTERS, createRinseActivity } from './rinse-laundry.js';
import { COURT_RESIDENCE, COURT_NAVIGATION_AREAS, COURT_NAVIGATION_ROUTES, COURT_SLABS, COURT_TOWER, courtSurface, createCourtActivity } from './court-residence.js';
import { MOSAIC_MARKET, MOSAIC_NAVIGATION_AREAS, MOSAIC_NAVIGATION_ROUTES, MOSAIC_ROOFS, MOSAIC_ROOF_DETAILS, createMosaicActivity } from './mosaic-market.js';
import { ZENITH_PLANETARIUM, ZENITH_NAVIGATION_AREAS, ZENITH_NAVIGATION_ROUTES, ZENITH_ROOFS, ZENITH_ROOF_DETAILS, createZenithActivity } from './zenith-planetarium.js';
import { VERDE_NURSERY, VERDE_NAVIGATION_AREAS, VERDE_NAVIGATION_ROUTES, VERDE_ROOFS, VERDE_ROOF_DETAILS, createVerdeActivity } from './verde-nursery.js';
import { HOVER_DELIVERY, HOVER_NAVIGATION_AREAS, HOVER_NAVIGATION_ROUTES, HOVER_ROOFS, HOVER_ROOF_DETAILS, HOVER_DISPLAY_EXCLUSION, createHoverActivity } from './hover-delivery.js';
import { GRAIN_CANTEEN, GRAIN_NAVIGATION_AREAS, GRAIN_NAVIGATION_ROUTES, GRAIN_ROOFS, GRAIN_ROOF_DETAILS, createGrainActivity } from './grain-canteen.js';
import { VOLT_CENTER, VOLT_NAVIGATION_AREAS, VOLT_NAVIGATION_ROUTES, VOLT_ROOFS, VOLT_TOWER, createVoltActivity } from './volt-center.js';
import { LUME_SALON, LUME_NAVIGATION_AREAS, LUME_NAVIGATION_ROUTES, LUME_ROOFS, LUME_UPPER, createLumeActivity } from './lume-salon.js';
import { IRIS_OPTICS, IRIS_NAVIGATION_AREAS, IRIS_NAVIGATION_ROUTES, IRIS_ROOFS, IRIS_ROOF_DETAILS, createIrisActivity } from './iris-optics.js';
import { CIRCUIT_WORKSHOP, CIRCUIT_NAVIGATION_AREAS, CIRCUIT_NAVIGATION_ROUTES, CIRCUIT_ROOFS, CIRCUIT_UPPER, createCircuitActivity } from './circuit-workshop.js';
import { FORM_STUDIO, FORM_NAVIGATION_AREAS, FORM_NAVIGATION_ROUTES, FORM_SLABS, FORM_PRINTER_EXCLUSION, formSurface, createFormActivity } from './form-maker-studio.js';
import { RELAY_CENTER, RELAY_NAVIGATION_AREAS, RELAY_NAVIGATION_ROUTES, RELAY_ROOFS, RELAY_SKY, createRelayActivity } from './relay-center.js';
import { CORE_CENTER, CORE_NAVIGATION_AREAS, CORE_NAVIGATION_ROUTES, CORE_ROOFS, CORE_SKY, createCoreActivity } from './core-data-center.js';
import { GRID_STATION, GRID_NAVIGATION_AREAS, GRID_NAVIGATION_ROUTES, GRID_ROOFS, GRID_SKY, createGridActivity } from './grid-energy-station.js';
import { SWITCH_PAVILION, SWITCH_NAVIGATION_AREAS, SWITCH_NAVIGATION_ROUTES, SWITCH_ROOFS, SWITCH_VOLUMES, createSwitchActivity } from './switch-rail-pavilion.js';
import { ACCESS_CENTER, ACCESS_NAVIGATION_AREAS, ACCESS_NAVIGATION_ROUTES, ACCESS_ROOFS, ACCESS_VOLUMES, createAccessActivity } from './access-center.js';
import { PLUVIA_CENTER, PLUVIA_NAVIGATION_AREAS, PLUVIA_NAVIGATION_ROUTES, PLUVIA_ROOFS, PLUVIA_VOLUMES, createPluviaActivity } from './pluvia-flood-center.js';
import { PHARMACY, PHARMACY_NAVIGATION_AREAS, PHARMACY_NAVIGATION_ROUTES, PHARMACY_ROOFS, PHARMACY_VOLUMES } from './pharmacy.js';
import { MARKET_HALL, MARKET_HALL_NAVIGATION_AREAS, MARKET_HALL_NAVIGATION_ROUTES, MARKET_HALL_ROOFS, MARKET_HALL_VOLUMES } from './market-hall.js';
import { WORKSPACE_OFFICE, WORKSPACE_NAVIGATION_AREAS, WORKSPACE_NAVIGATION_ROUTES, WORKSPACE_ROOFS, WORKSPACE_VOLUMES } from './workspace-office.js';
import { NORTHLINE_OFFICE, NORTHLINE_NAVIGATION_AREAS, NORTHLINE_NAVIGATION_ROUTES, NORTHLINE_ROOFS, NORTHLINE_VOLUMES } from './northline-office.js';
import { HARBOR_PIER_AREAS, HARBOR_PIER_ROUTES, createHarborPierWayfinding } from './harbor-pier-wayfinding.js';
import { HARBOR_VISITOR_ROUTES } from './harbor-visitors.js';
import { DRIFT_VISITOR_ROUTES } from './drift-visitors.js';
import { COVE_VISITOR_ROUTES } from './cove-visitors.js';
import { SIGNAL_VISITOR_ROUTES } from './signal-visitors.js';
import { WEAVE_VISITOR_ROUTES } from './weave-visitors.js';
import { SPOKE_VISITOR_ROUTES } from './spoke-visitors.js';
import { VIA_VISITOR_ROUTES } from './via-visitors.js';
import { ATLAS_VISITOR_ROUTES } from './atlas-visitors.js';
import { SHELL_VISITOR_ROUTES } from './shell-visitors.js';
import { AERO_VISITOR_ROUTES } from './aero-visitors.js';
import { MOSAIC_VISITOR_ROUTES } from './mosaic-visitors.js';
import { HOVER_VISITOR_ROUTES } from './hover-visitors.js';
import { GRAIN_VISITOR_ROUTES } from './grain-visitors.js';
import { CIRCUIT_VISITOR_ROUTES } from './circuit-visitors.js';
import { createFitnessBag } from './fitness-bag.js';
import { createNeighborhoodMaker } from './neighborhood-maker.js';
import { createCafeCoffee } from './cafe-coffee.js';
import { createLibraryLoan } from './library-loan.js';
import { createTransitHallLive } from './transit-hall-live.js';
import { innovationLayeredArea, innovationWalkSurface } from './innovation-center.js';
import { CENTRAL_BUSINESS_OFFICE, businessOfficeLayeredArea } from './central-business-office.js';
import { BUSINESS_WORKSPACE, BUSINESS_LOBBY_ROOF } from './business-workspace.js';
import { NOVA_LOBBY, novaLobbyArea, novaLobbySurface } from './nova-city-lobby.js';
import { CITY_HUB, cityHubArea, cityHubSurface } from './city-hub.js';
import { CIVIC_GALLERY, civicGalleryArea, civicGallerySurface } from './civic-gallery.js';
import { RIBBON_STUDIO, ribbonStudioArea, ribbonStudioSurface } from './ribbon-studio.js';
import { VECTOR_LAB, vectorLabArea, vectorLabSurface } from './vector-lab.js';
import { AETHER_MARKET, aetherMarketArea, aetherMarketSurface } from './aether-market.js';
import { createAetherShopping } from './aether-shopping.js';
import { NORTH_HOUSE, northHouseArea } from './north-house.js';
import { NORTH_SKY_PANELS } from './north-house-sky.js';
import { ONE_LUMEN, oneLumenArea } from './one-lumen.js';
import { createOneLumenLift, createNorthHouseLift, createBusinessLift } from './one-lumen-lift.js';
import { HORIZON_FLORIST, horizonFloristArea, horizonFloristSurface } from './horizon-florist.js';
import { ORBIT_SOUND, orbitSoundArea, orbitSoundSurface } from './orbit-sound.js';
import { GREENWAY_LAB, greenwayLabArea, greenwayLabSurface } from './greenway-lab.js';
import { CANOPY_BOOKS, canopyBooksArea, canopyBooksSurface } from './canopy-books.js';
import { AURORA_CAFE, auroraCafeArea, auroraCafeSurface } from './aurora-cafe.js';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

const EXTENT = WORLD_LIMIT;
const ROAD_CENTERS = [-45, 0, 45];
const ROAD_WIDTH = roadWidth;
const TOWER_X = -22.5, TOWER_Z = -22.5;
const TOWER_VOLUMES = [
  [19.4, 17.5, 4.39, 4.75, 0.15],
  [14.8, 14.8, 4.75, 15.75, 0], [14.2, 14.2, 15.75, 26.25, 0],
  [13.6, 13.6, 26.25, 36.65, 0], [13, 13, 36.65, 44.08, 0],
  [11.6, 11.6, 44.08, 52.27, 0], [9, 9, 52.27, 56.27, 0],
  [12.4, 12.4, 56.27, 60.67, 0], [0.5, 0.5, 60.67, 63.15, 0],
].map(([width, depth, minY, maxY, dz]) => ({ minX: TOWER_X - width / 2, maxX: TOWER_X + width / 2,
  minZ: TOWER_Z + dz - depth / 2, maxZ: TOWER_Z + dz + depth / 2, minY, maxY }));
const TOWER_LAYER_OBSTACLES = TOWER_VOLUMES.map((volume) => ({ ...volume, kind: 'building',
  cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const businessVolume = ([x1, x2, z1, z2], minY, maxY) => ({
  minX: CENTRAL_BUSINESS_OFFICE.x - x2, maxX: CENTRAL_BUSINESS_OFFICE.x - x1,
  minZ: CENTRAL_BUSINESS_OFFICE.z - z2, maxZ: CENTRAL_BUSINESS_OFFICE.z - z1, minY, maxY,
});
const BUSINESS_ROOF = BUSINESS_LOBBY_ROOF.map((rect) => businessVolume(rect, CENTRAL_BUSINESS_OFFICE.ceiling, 4.75));
const BUSINESS_ROOM_ROOF = businessVolume([-7.9, 7.9, -6.6, 6.6], BUSINESS_WORKSPACE.ceiling, BUSINESS_WORKSPACE.ceiling + 0.18);
const BUSINESS_VOLUMES = [
  ...[[-7.9, -1.15, -6.81, 6.81], [1.15, 7.9, -6.81, 6.81], [-1.15, 1.15, -6.81, -5.5], [-1.15, 1.15, -3.1, 6.81]]
    .map((rect) => businessVolume(rect, 4.75, BUSINESS_WORKSPACE.floor - 0.22)),
  businessVolume([-7.9, 7.9, -6.81, 6.81], BUSINESS_WORKSPACE.ceiling + 0.18, 39.02),
  businessVolume([-5.9, 5.9, -5, 5], 39.02, 44.32), businessVolume([-6, 6, -5.1, 5.1], 44.32, 45.68),
];
const BUSINESS_LAYER_OBSTACLES = BUSINESS_VOLUMES.map((volume) => ({ ...volume, kind: 'building',
  cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const NOVA_ROOF = { minX: NOVA_LOBBY.x - 10.6, maxX: NOVA_LOBBY.x + 10.6, minZ: NOVA_LOBBY.z - 9.8, maxZ: NOVA_LOBBY.z + 9.8, minY: NOVA_LOBBY.ceiling, maxY: 4.7 };
const NOVA_CANOPIES = [
  { minX: NOVA_LOBBY.x - 2.9, maxX: NOVA_LOBBY.x + 2.9, minZ: NOVA_LOBBY.z + 9.695, maxZ: NOVA_LOBBY.z + 10.745, minY: 3.58, maxY: 3.82 },
  { minX: NOVA_LOBBY.x - 10.85, maxX: NOVA_LOBBY.x - 10.45, minZ: NOVA_LOBBY.z - 2.9, maxZ: NOVA_LOBBY.z + 2.9, minY: 3.58, maxY: 3.82 },
];
const NOVA_TOWER_VOLUMES = Array.from({ length: 16 }, (_, index) => {
  const radius = 8.3, minX = -radius + radius * 2 * index / 16, maxX = -radius + radius * 2 * (index + 1) / 16;
  const nearest = minX <= 0 && maxX >= 0 ? 0 : Math.min(Math.abs(minX), Math.abs(maxX));
  const extent = Math.sqrt(radius * radius - nearest * nearest);
  return { minX: NOVA_LOBBY.x + minX, maxX: NOVA_LOBBY.x + maxX, minZ: NOVA_LOBBY.z - extent, maxZ: NOVA_LOBBY.z + extent, minY: 4.7, maxY: 25.95 };
});
NOVA_TOWER_VOLUMES.push({ minX: NOVA_LOBBY.x - 3.9, maxX: NOVA_LOBBY.x + 3.9, minZ: NOVA_LOBBY.z - 3.9, maxZ: NOVA_LOBBY.z + 3.9, minY: 25.95, maxY: 27.72 });
const NOVA_LAYER_OBSTACLES = NOVA_TOWER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const HUB_ROOF = { minX: CITY_HUB.x - 10.6, maxX: CITY_HUB.x + 10.6, minZ: CITY_HUB.z - 9.8, maxZ: CITY_HUB.z + 9.8, minY: CITY_HUB.ceiling, maxY: 4.7 };
const HUB_CANOPY = { minX: CITY_HUB.x - 2.9, maxX: CITY_HUB.x + 2.9, minZ: CITY_HUB.z - 10.745, maxZ: CITY_HUB.z - 9.695, minY: 3.58, maxY: 3.82 };
const HUB_TOWER_VOLUMES = NOVA_TOWER_VOLUMES.map((volume) => ({ ...volume,
  minX: volume.minX + CITY_HUB.x - NOVA_LOBBY.x, maxX: volume.maxX + CITY_HUB.x - NOVA_LOBBY.x,
  minZ: volume.minZ + CITY_HUB.z - NOVA_LOBBY.z, maxZ: volume.maxZ + CITY_HUB.z - NOVA_LOBBY.z }));
const HUB_LAYER_OBSTACLES = HUB_TOWER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const CIVIC_ROOF = { minX: CIVIC_GALLERY.x - 10.75, maxX: CIVIC_GALLERY.x + 10.75, minZ: CIVIC_GALLERY.z - 9.95, maxZ: CIVIC_GALLERY.z + 9.95, minY: CIVIC_GALLERY.ceiling, maxY: 6.04 };
const CIVIC_CANOPIES = [
  { minX: CIVIC_GALLERY.x - 6.4, maxX: CIVIC_GALLERY.x + 6.4, minZ: CIVIC_GALLERY.z + 9.55, maxZ: CIVIC_GALLERY.z + 10.95, minY: 4.03, maxY: 4.33 },
  { minX: CIVIC_GALLERY.x - 10.84, maxX: CIVIC_GALLERY.x - 10.28, minZ: CIVIC_GALLERY.z - 2.6, maxZ: CIVIC_GALLERY.z + 2.6, minY: 4.02, maxY: 4.24 },
];
const CIVIC_UPPER_VOLUMES = [
  { minX: CIVIC_GALLERY.x - 8.5, maxX: CIVIC_GALLERY.x + 8.5, minZ: CIVIC_GALLERY.z - 7.6, maxZ: CIVIC_GALLERY.z + 7.6, minY: 6.04, maxY: 11.23 },
  { minX: CIVIC_GALLERY.x - 5.9, maxX: CIVIC_GALLERY.x + 5.9, minZ: CIVIC_GALLERY.z - 5.05, maxZ: CIVIC_GALLERY.z + 5.05, minY: 11.23, maxY: 13.33 },
];
const CIVIC_LAYER_OBSTACLES = CIVIC_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const RIBBON_ROOF = { minX: RIBBON_STUDIO.x - 9.6, maxX: RIBBON_STUDIO.x + 9.6, minZ: RIBBON_STUDIO.z - 9.2, maxZ: RIBBON_STUDIO.z + 9.2, minY: RIBBON_STUDIO.ceiling, maxY: 4.75 };
const RIBBON_CANOPY = { minX: RIBBON_STUDIO.x - 3.15, maxX: RIBBON_STUDIO.x + 3.15, minZ: RIBBON_STUDIO.z - 9.955, maxZ: RIBBON_STUDIO.z - 8.905, minY: 3.5, maxY: 3.71 };
const RIBBON_UPPER_VOLUMES = Array.from({ length: 4 }, (_, tier) => {
  const half = 7.28, angle = Math.abs((tier - 1.5) * 0.075), cos = Math.cos(angle), sin = Math.sin(angle);
  const edge = half * (cos + sin), inner = half / (cos + sin);
  return [[edge, inner], [inner, edge]].map(([x, z]) => ({
    minX: RIBBON_STUDIO.x - x, maxX: RIBBON_STUDIO.x + x, minZ: RIBBON_STUDIO.z - z, maxZ: RIBBON_STUDIO.z + z,
    minY: 4.75 + tier * 8.55, maxY: 4.75 + (tier + 1) * 8.55,
  }));
}).flat();
RIBBON_UPPER_VOLUMES.push({ minX: RIBBON_STUDIO.x - 5.5, maxX: RIBBON_STUDIO.x + 5.5,
  minZ: RIBBON_STUDIO.z - 5.5, maxZ: RIBBON_STUDIO.z + 5.5, minY: 38.95, maxY: 46.68 });
const RIBBON_LAYER_OBSTACLES = RIBBON_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const VECTOR_ROOF = { minX: VECTOR_LAB.x - 9.6, maxX: VECTOR_LAB.x + 9.6, minZ: VECTOR_LAB.z - 9.2, maxZ: VECTOR_LAB.z + 9.2, minY: VECTOR_LAB.ceiling, maxY: 4.75 };
const VECTOR_CANOPY = { minX: VECTOR_LAB.x - 3.15, maxX: VECTOR_LAB.x + 3.15, minZ: VECTOR_LAB.z + 8.9, maxZ: VECTOR_LAB.z + 10.2, minY: 3.5, maxY: 3.71 };
const VECTOR_UPPER_VOLUMES = RIBBON_UPPER_VOLUMES.map((volume) => ({ ...volume,
  minX: volume.minX + VECTOR_LAB.x - RIBBON_STUDIO.x, maxX: volume.maxX + VECTOR_LAB.x - RIBBON_STUDIO.x,
  minZ: volume.minZ + VECTOR_LAB.z - RIBBON_STUDIO.z, maxZ: volume.maxZ + VECTOR_LAB.z - RIBBON_STUDIO.z }));
const VECTOR_LAYER_OBSTACLES = VECTOR_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const AETHER_ROOF = { minX: AETHER_MARKET.x - 9.6, maxX: AETHER_MARKET.x + 9.6, minZ: AETHER_MARKET.z - 9.2, maxZ: AETHER_MARKET.z + 9.2, minY: AETHER_MARKET.ceiling, maxY: 4.75 };
const AETHER_CANOPY = { minX: AETHER_MARKET.x - 3.2, maxX: AETHER_MARKET.x + 3.2, minZ: AETHER_MARKET.z - 10.2, maxZ: AETHER_MARKET.z - 8.9, minY: 3.5, maxY: 3.71 };
const AETHER_UPPER_VOLUMES = RIBBON_UPPER_VOLUMES.map((volume) => ({ ...volume,
  minX: volume.minX + AETHER_MARKET.x - RIBBON_STUDIO.x, maxX: volume.maxX + AETHER_MARKET.x - RIBBON_STUDIO.x,
  minZ: volume.minZ + AETHER_MARKET.z - RIBBON_STUDIO.z, maxZ: volume.maxZ + AETHER_MARKET.z - RIBBON_STUDIO.z }));
const AETHER_LAYER_OBSTACLES = AETHER_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const NORTH_ROOF = [
  [-10.4, -1.15, -10.4, 10.4], [1.15, 10.4, -10.4, 10.4],
  [-1.15, 1.15, -7.1, 10.4], [-1.15, 1.15, -10.4, -9.5],
].map(([x1, x2, z1, z2]) => ({ minX: NORTH_HOUSE.x + x1, maxX: NORTH_HOUSE.x + x2,
  minZ: NORTH_HOUSE.z + z1, maxZ: NORTH_HOUSE.z + z2, minY: NORTH_HOUSE.ceiling, maxY: 4.75 }));
const NORTH_SKY_ROOFS = [...NORTH_SKY_PANELS, [-1.7, 1.7, -2.2, 2.2]].map(([x1, x2, z1, z2]) => ({
  minX: NORTH_HOUSE.x + x1, maxX: NORTH_HOUSE.x + x2, minZ: NORTH_HOUSE.z + z1, maxZ: NORTH_HOUSE.z + z2, minY: 25.01, maxY: 25.19,
}));
const NORTH_CANOPY = { minX: NORTH_HOUSE.x - 3.5, maxX: NORTH_HOUSE.x + 3.5, minZ: NORTH_HOUSE.z + 10.05, maxZ: NORTH_HOUSE.z + 11.55, minY: 3.5, maxY: 3.71 };
const NORTH_UPPER_VOLUMES = [
  [-5.2, 4.3, 5.6, 4.75, 43.31], [-5.2, 3.6, 4.9, 43.3, 50.02],
  [5.2, 4.3, 5.6, 4.75, 34.94], [5.2, 4.6, 4.6, 34.93, 39.09],
  [0, 1.75, 2.25, 21.99, 25.2],
].map(([dx, halfX, halfZ, minY, maxY]) => ({ minX: NORTH_HOUSE.x + dx - halfX, maxX: NORTH_HOUSE.x + dx + halfX,
  minZ: NORTH_HOUSE.z - halfZ, maxZ: NORTH_HOUSE.z + halfZ, minY, maxY }));
const NORTH_LAYER_OBSTACLES = NORTH_UPPER_VOLUMES.slice(0, 4).map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const ONE_ROOF = [
  [-10.4, -1.15, -10.4, 10.4], [1.15, 10.4, -10.4, 10.4],
  [-1.15, 1.15, -7.1, 10.4], [-1.15, 1.15, -10.4, -9.5],
].map(([x1, x2, z1, z2]) => ({ minX: ONE_LUMEN.x - x2, maxX: ONE_LUMEN.x - x1,
  minZ: ONE_LUMEN.z - z2, maxZ: ONE_LUMEN.z - z1, minY: ONE_LUMEN.ceiling, maxY: 4.75 }));
const ONE_CANOPY = { minX: ONE_LUMEN.x - 3.5, maxX: ONE_LUMEN.x + 3.5,
  minZ: ONE_LUMEN.z - 11.55, maxZ: ONE_LUMEN.z - 10.05, minY: 3.5, maxY: 3.71 };
const ONE_BRIDGE_ROOF = { minX: ONE_LUMEN.x - 1.7, maxX: ONE_LUMEN.x + 1.7,
  minZ: ONE_LUMEN.z - 2.2, maxZ: ONE_LUMEN.z + 7.11, minY: 25.01, maxY: 25.2 };
const ONE_OVERLOOK_ROOFS = [[-2.65, -1], [1, 2.65]].map(([x1, x2]) => ({
  minX: ONE_LUMEN.x - x2, maxX: ONE_LUMEN.x - x1, minZ: ONE_LUMEN.z + 5.95, maxZ: ONE_LUMEN.z + 9.5, minY: 25.01, maxY: 25.2 }));
const ONE_UPPER_VOLUMES = NORTH_UPPER_VOLUMES.slice(0, 4).map((volume) => ({ ...volume,
  minX: ONE_LUMEN.x - (volume.maxX - NORTH_HOUSE.x), maxX: ONE_LUMEN.x - (volume.minX - NORTH_HOUSE.x),
  minZ: ONE_LUMEN.z - (volume.maxZ - NORTH_HOUSE.z), maxZ: ONE_LUMEN.z - (volume.minZ - NORTH_HOUSE.z) }));
const ONE_LAYER_OBSTACLES = ONE_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const HORIZON_ROOF = { minX: HORIZON_FLORIST.x - 9.6, maxX: HORIZON_FLORIST.x + 9.6, minZ: HORIZON_FLORIST.z - 9.2, maxZ: HORIZON_FLORIST.z + 9.2, minY: HORIZON_FLORIST.ceiling, maxY: 4.75 };
const HORIZON_CANOPY = { minX: HORIZON_FLORIST.x - 3.15, maxX: HORIZON_FLORIST.x + 3.15, minZ: HORIZON_FLORIST.z + 8.9, maxZ: HORIZON_FLORIST.z + 10.2, minY: 3.5, maxY: 3.71 };
const HORIZON_UPPER_VOLUMES = [[6.5, 4.75, 37.96], [6.0, 37.96, 51]].map(([half, minY, maxY]) => ({
  minX: HORIZON_FLORIST.x - half, maxX: HORIZON_FLORIST.x + half,
  minZ: HORIZON_FLORIST.z - half, maxZ: HORIZON_FLORIST.z + half, minY, maxY,
}));
const HORIZON_LAYER_OBSTACLES = HORIZON_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const AURORA_ROOF = { minX: AURORA_CAFE.x - 9.6, maxX: AURORA_CAFE.x + 9.6, minZ: AURORA_CAFE.z - 9.2, maxZ: AURORA_CAFE.z + 9.2, minY: AURORA_CAFE.ceiling, maxY: 4.75 };
const AURORA_CANOPY = { minX: AURORA_CAFE.x - 3.3, maxX: AURORA_CAFE.x + 3.3, minZ: AURORA_CAFE.z + 8.9, maxZ: AURORA_CAFE.z + 10.2, minY: 3.5, maxY: 3.71 };
const AURORA_UPPER_VOLUMES = [[6.5, 4.75, 37.96], [6.0, 37.96, 51]].map(([half, minY, maxY]) => ({
  minX: AURORA_CAFE.x - half, maxX: AURORA_CAFE.x + half,
  minZ: AURORA_CAFE.z - half, maxZ: AURORA_CAFE.z + half, minY, maxY,
}));
const AURORA_LAYER_OBSTACLES = AURORA_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const ORBIT_ROOF = { minX: ORBIT_SOUND.x - 10.75, maxX: ORBIT_SOUND.x + 10.75, minZ: ORBIT_SOUND.z - 9.95, maxZ: ORBIT_SOUND.z + 9.95, minY: ORBIT_SOUND.ceiling, maxY: 6.04 };
const ORBIT_CANOPY = { minX: ORBIT_SOUND.x + 4.05, maxX: ORBIT_SOUND.x + 8.2, minZ: ORBIT_SOUND.z - 10.75, maxZ: ORBIT_SOUND.z - 9.35, minY: 4.03, maxY: 4.3 };
const ORBIT_UPPER_VOLUMES = [
  { minX: ORBIT_SOUND.x - 8.5, maxX: ORBIT_SOUND.x + 8.5, minZ: ORBIT_SOUND.z - 7.6, maxZ: ORBIT_SOUND.z + 7.6, minY: 6.04, maxY: 11.23 },
  { minX: ORBIT_SOUND.x - 5.9, maxX: ORBIT_SOUND.x + 5.9, minZ: ORBIT_SOUND.z - 5.05, maxZ: ORBIT_SOUND.z + 5.05, minY: 11.23, maxY: 13.33 },
];
for (const x of [-7.8, 7.8]) for (const z of [-8.1, 8.1]) ORBIT_UPPER_VOLUMES.push({
  minX: ORBIT_SOUND.x + x - 1.3, maxX: ORBIT_SOUND.x + x + 1.3,
  minZ: ORBIT_SOUND.z + z - 0.4, maxZ: ORBIT_SOUND.z + z + 0.4, minY: 6.07, maxY: 6.83,
});
const ORBIT_LAYER_OBSTACLES = ORBIT_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const GREENWAY_ROOF = { minX: GREENWAY_LAB.x - 10.2, maxX: GREENWAY_LAB.x + 10.2, minZ: GREENWAY_LAB.z - 9.3, maxZ: GREENWAY_LAB.z + 9.3, minY: GREENWAY_LAB.ceiling, maxY: 4.75 };
const GREENWAY_CANOPY = { minX: GREENWAY_LAB.x - 3.7, maxX: GREENWAY_LAB.x + 3.7, minZ: GREENWAY_LAB.z - 10.2, maxZ: GREENWAY_LAB.z - 8.9, minY: 3.5, maxY: 3.72 };
const GREENWAY_UPPER_VOLUMES = [[9.45, 10.1, 4.75, 20.04], [7.1, 7.8, 19.17, 30], [5, 5.75, 29.09, 37.25]].map(([halfX, halfZ, minY, maxY]) => ({
  minX: GREENWAY_LAB.x - halfX, maxX: GREENWAY_LAB.x + halfX,
  minZ: GREENWAY_LAB.z - halfZ, maxZ: GREENWAY_LAB.z + halfZ, minY, maxY,
}));
const GREENWAY_LAYER_OBSTACLES = GREENWAY_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const CANOPY_ROOF = { minX: CANOPY_BOOKS.x - 10.2, maxX: CANOPY_BOOKS.x + 10.2, minZ: CANOPY_BOOKS.z - 9.3, maxZ: CANOPY_BOOKS.z + 9.3, minY: CANOPY_BOOKS.ceiling, maxY: 4.75 };
const CANOPY_CANOPY = { minX: CANOPY_BOOKS.x - 3.7, maxX: CANOPY_BOOKS.x + 3.7, minZ: CANOPY_BOOKS.z + 8.9, maxZ: CANOPY_BOOKS.z + 10.2, minY: 3.5, maxY: 3.72 };
const CANOPY_UPPER_VOLUMES = [[9.45, 9.35, 4.75, 20.04], [7.1, 7.05, 19.17, 30], [5, 5.1, 29.09, 37.25]].map(([halfX, halfZ, minY, maxY]) => ({
  minX: CANOPY_BOOKS.x - halfX, maxX: CANOPY_BOOKS.x + halfX,
  minZ: CANOPY_BOOKS.z - halfZ, maxZ: CANOPY_BOOKS.z + halfZ, minY, maxY,
}));
const CANOPY_LAYER_OBSTACLES = CANOPY_UPPER_VOLUMES.map((volume) => ({ ...volume, kind: 'building', cameraMinY: volume.minY, cameraMaxY: volume.maxY, flightMaxY: volume.maxY }));
const materials = {
  asphalt: new THREE.MeshStandardMaterial({ color: 0x293944, roughness: 0.95 }),
  line: new THREE.MeshStandardMaterial({ color: 0xd3ded9, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd0ad6f, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x243b47, roughness: 0.52, metalness: 0.45 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8da2a4, roughness: 0.7 }),
  water: new THREE.MeshStandardMaterial({ color: 0x267e89, roughness: 0.22, metalness: 0.55, emissive: 0x0c3d46, emissiveIntensity: 0.3 }),
  trim: new THREE.MeshStandardMaterial({ color: 0xb2d8db, roughness: 0.35, metalness: 0.65 }),
  glow: new THREE.MeshStandardMaterial({ color: 0x94f4ed, emissive: 0x55d7cd, emissiveIntensity: 2 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xffe7bd, emissive: 0xffb66c, emissiveIntensity: 1.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x5c8c99, roughness: 0.24, metalness: 0.55, transparent: true, opacity: 0.58 }),
};

function asphaltTexture() {
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let value = 41;
  for (let i = 0; i < size * size; i += 1) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    const grain = (value >>> 8) % 32 === 0 ? 185 + value % 31 : 223 + value % 33;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = grain;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
materials.asphalt.map = asphaltTexture();
const setRoadWetness = configureRoadWeather(materials.asphalt);

function box(parent, width, height, depth, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radius, height, material, x, y, z, segments = 32) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function instancedBoxes(scene, material, items, chunks = null, { cellSize = CHUNK_SIZE, flat = false, visible = true } = {}) {
  const groups = new Map();
  for (const item of items) {
    const chunkX = item.length > 6 ? item[6] : item[0], chunkZ = item.length > 6 ? item[7] : item[2];
    const key = `${Math.floor((chunkX + EXTENT) / cellSize)},${Math.floor((chunkZ + EXTENT) / cellSize)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const geometry = flat ? new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) : new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  for (const [key, section] of groups) {
    const mesh = new THREE.InstancedMesh(geometry, material, section.length);
    section.forEach(([x, y, z, width, height, depth], index) => {
      dummy.position.set(x, flat ? y + height / 2 : y, z);
      dummy.scale.set(width, flat ? 1 : height, depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.receiveShadow = true;
    mesh.userData.spatialChunk = true;
    if (chunks) {
      if (!chunks.has(key)) {
        const [cx, cz] = key.split(',').map(Number);
        const group = new THREE.Group();
        group.userData.center = { x: -EXTENT + (cx + 0.5) * cellSize, z: -EXTENT + (cz + 0.5) * cellSize };
        group.visible = visible;
        chunks.set(key, group);
        scene.add(group);
      }
      chunks.get(key).add(mesh);
    } else scene.add(mesh);
  }
}

function addGround(scene) {
  const pavement = new THREE.Mesh(new THREE.PlaneGeometry(EXTENT * 2, EXTENT * 2), new THREE.MeshStandardMaterial({ map: createPavingTexture(EXTENT * 2, EXTENT * 2), roughness: 0.94, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 }));
  pavement.rotation.x = -Math.PI / 2;
  pavement.position.y = -0.025;
  pavement.receiveShadow = true;
  scene.add(pavement);
  const chunks = new Map(), farChunks = new Map();
  const vertical = [], horizontal = [], edges = [], dashes = [], crossings = [], curbs = [];
  const roadSurface = 0.005, markingSurface = 0.007;
  const hasVerticalRoad = (x, z) => x >= -EXTENT && x < COAST_X && z >= -EXTENT && z < EXTENT && !insideReserved(x, z + BLOCK_SIZE / 2);
  for (let x = -EXTENT; x < COAST_X; x += BLOCK_SIZE) for (let z = -EXTENT; z < EXTENT; z += BLOCK_SIZE) {
    const middle = z + BLOCK_SIZE / 2;
    if (insideReserved(x, middle)) continue;
    const width = roadWidth(x);
    const northStart = z === -EXTENT ? NORTH_EDGE_ROAD_Z - NORTH_EDGE_ROAD_WIDTH / 2 : z;
    const lineStart = z === -EXTENT ? NORTH_EDGE_ROAD_Z + NORTH_EDGE_ROAD_WIDTH / 2 + 1 : middle - (BLOCK_SIZE - Math.max(roadWidth(z), roadWidth(z + BLOCK_SIZE)) - 2) / 2;
    const lineEnd = z === -EXTENT ? z + BLOCK_SIZE - roadWidth(z + BLOCK_SIZE) / 2 - 1 : middle + (BLOCK_SIZE - Math.max(roadWidth(z), roadWidth(z + BLOCK_SIZE)) - 2) / 2;
    const lineMiddle = (lineStart + lineEnd) / 2, length = lineEnd - lineStart;
    vertical.push([x, roadSurface - 0.015, (northStart + z + BLOCK_SIZE) / 2, width, 0.03, z + BLOCK_SIZE - northStart]);
    for (const side of [-1, 1]) {
      edges.push([x + side * (width / 2 - 0.32), markingSurface - 0.006, lineMiddle, 0.09, 0.012, length]);
      curbs.push([x + side * (width / 2 + 0.12), 0.07, lineMiddle, 0.24, 0.14, length]);
    }
    for (const offset of [-length / 4, length / 4]) dashes.push([x, markingSurface - 0.007, lineMiddle + offset, 0.14, 0.014, 3.2]);
  }
  for (let z = -EXTENT; z <= EXTENT; z += BLOCK_SIZE) for (let x = -EXTENT; x < COAST_X; x += BLOCK_SIZE) {
    const middle = x + BLOCK_SIZE / 2;
    if (insideReserved(middle, z)) continue;
    const width = roadWidth(z);
    const length = BLOCK_SIZE - Math.max(roadWidth(x), roadWidth(x + BLOCK_SIZE)) - 2;
    if (z === -EXTENT) {
      const start = x + (hasVerticalRoad(x, z) ? roadWidth(x) / 2 : 0);
      const end = x + BLOCK_SIZE === COAST_X ? COAST_X - 20 : x + BLOCK_SIZE - (hasVerticalRoad(x + BLOCK_SIZE, z) ? roadWidth(x + BLOCK_SIZE) / 2 : 0);
      const center = (start + end) / 2;
      horizontal.push([center, roadSurface - 0.015, NORTH_EDGE_ROAD_Z, end - start, 0.03, NORTH_EDGE_ROAD_WIDTH, middle, z]);
      for (const side of [-1, 1]) {
        edges.push([center, markingSurface - 0.006, NORTH_EDGE_ROAD_Z + side * (NORTH_EDGE_ROAD_WIDTH / 2 - 0.32), end - start, 0.012, 0.09]);
        curbs.push([center, 0.07, NORTH_EDGE_ROAD_Z + side * (NORTH_EDGE_ROAD_WIDTH / 2 + 0.12), end - start - 2, 0.14, 0.24]);
      }
      continue;
    }
    const lower = [hasVerticalRoad(x, z - BLOCK_SIZE), hasVerticalRoad(x + BLOCK_SIZE, z - BLOCK_SIZE)];
    const upper = [hasVerticalRoad(x, z), hasVerticalRoad(x + BLOCK_SIZE, z)];
    const addRoad = (centerZ, depth, present) => {
      const start = x + (present[0] ? roadWidth(x) / 2 : 0);
      let end = x + BLOCK_SIZE - (present[1] ? roadWidth(x + BLOCK_SIZE) / 2 : 0);
      if (x + BLOCK_SIZE === COAST_X && (z === NORTH_COAST_LOOP.north || z === NORTH_COAST_LOOP.south)) end = COAST_X - 10;
      horizontal.push([(start + end) / 2, roadSurface - 0.015, centerZ, end - start, 0.03, depth, middle, z]);
    };
    // Split only where a reserved area removes one side of a crossing.
    if (lower[0] === upper[0] && lower[1] === upper[1]) addRoad(z, width, lower);
    else {
      addRoad(z - width / 4, width / 2, lower);
      addRoad(z + width / 4, width / 2, upper);
    }
    const coastJunction = x + BLOCK_SIZE === COAST_X && (z === NORTH_COAST_LOOP.north || z === NORTH_COAST_LOOP.south);
    const lineStart = coastJunction ? x + roadWidth(x) / 2 + 1 : middle - length / 2;
    const lineEnd = coastJunction ? NORTH_COAST_LOOP.east - 6 : middle + length / 2;
    const lineMiddle = (lineStart + lineEnd) / 2, lineLength = lineEnd - lineStart;
    for (const side of [-1, 1]) {
      edges.push([lineMiddle, markingSurface - 0.006, z + side * (width / 2 - 0.32), lineLength, 0.012, 0.09]);
      curbs.push([lineMiddle, 0.07, z + side * (width / 2 + 0.12), lineLength, 0.14, 0.24]);
    }
    for (const offset of [-lineLength / 4, lineLength / 4]) dashes.push([lineMiddle + offset, markingSurface - 0.007, z, 3.2, 0.014, 0.14]);
  }
  for (let x = -EXTENT; x < COAST_X; x += BLOCK_SIZE) for (let z = -EXTENT; z <= EXTENT; z += BLOCK_SIZE) {
    if (insideReserved(x, z)) continue;
    if (z === -EXTENT) {
      if (x === -EXTENT) continue;
      const width = roadWidth(x);
      for (let u = -width / 2 + 1.2; u < width / 2 - 1; u += 1.65) crossings.push([x + u, markingSurface - 0.008, NORTH_EDGE_ROAD_Z + NORTH_EDGE_ROAD_WIDTH / 2 + CROSSWALK_OFFSET, 0.8, 0.016, CROSSWALK_DEPTH]);
      for (const side of [-1,1]) for (let u = -NORTH_EDGE_ROAD_WIDTH / 2 + 1.2; u < NORTH_EDGE_ROAD_WIDTH / 2 - 1; u += 1.65) {
        const crossX = x === NORTH_RETURN.exit && side === 1 ? x + 9 : x + side * (width / 2 + CROSSWALK_OFFSET);
        crossings.push([crossX, markingSurface - 0.008, NORTH_EDGE_ROAD_Z + u, CROSSWALK_DEPTH, 0.016, 0.8]);
      }
      continue;
    }
    const width = roadWidth(x), depth = roadWidth(z);
    for (const side of [-1, 1]) {
      if (!insideReserved(x, z + side * BLOCK_SIZE / 2)) {
        for (let u = -width / 2 + 1.2; u < width / 2 - 1; u += 1.65) crossings.push([x + u, markingSurface - 0.008, z + side * (depth / 2 + CROSSWALK_OFFSET), 0.8, 0.016, CROSSWALK_DEPTH]);
      }
      if (!insideReserved(x + side * BLOCK_SIZE / 2, z)) {
        for (let u = -depth / 2 + 1.2; u < depth / 2 - 1; u += 1.65) crossings.push([x + side * (width / 2 + CROSSWALK_OFFSET), markingSurface - 0.008, z + u, CROSSWALK_DEPTH, 0.016, 0.8]);
      }
    }
  }
  const coastStart = NORTH_COAST_LOOP.north + roadWidth(NORTH_COAST_LOOP.north) / 2;
  const coastEnd = NORTH_COAST_LOOP.south - roadWidth(NORTH_COAST_LOOP.south) / 2;
  vertical.push([NORTH_COAST_LOOP.east, roadSurface - 0.015, (coastStart + coastEnd) / 2, 10, 0.03, coastEnd - coastStart]);
  for (const z of [coastStart + 1.5, coastEnd - 1.5]) vertical.push([429.5, roadSurface - 0.015, z, 1, 0.03, 3]);
  for (const side of [-1,1]) {
    edges.push([NORTH_COAST_LOOP.east + side * 4.68, markingSurface - 0.006, (coastStart + coastEnd) / 2, 0.09, 0.012, coastEnd - coastStart - 6]);
    curbs.push([NORTH_COAST_LOOP.east + side * 5.12, 0.07, (coastStart + coastEnd) / 2, 0.24, 0.14, coastEnd - coastStart - 6]);
  }
  for (const z of [-1021,-1004]) dashes.push([NORTH_COAST_LOOP.east, markingSurface - 0.007, z, 0.14, 0.014, 3.2]);
  for (const z of [NORTH_COAST_LOOP.north,NORTH_COAST_LOOP.south]) {
    const depth = roadWidth(z);
    const innerSide = z === NORTH_COAST_LOOP.north ? 1 : -1;
    for (let u = -3.8; u < 4; u += 1.65) {
      crossings.push([NORTH_COAST_LOOP.east + u, markingSurface - 0.008, z + innerSide * (depth / 2 + CROSSWALK_OFFSET), 0.8, 0.016, CROSSWALK_DEPTH]);
    }
    for (let u = -depth / 2 + 1.2; u < depth / 2 - 1; u += 1.65) {
      crossings.push([NORTH_COAST_LOOP.east - 5 - CROSSWALK_OFFSET, markingSurface - 0.008, z + u, CROSSWALK_DEPTH, 0.016, 0.8]);
    }
  }
  const layers = [
    [materials.asphalt, vertical.concat(horizontal), true],
    [materials.line, clipRiverRoadMarks(edges.concat(crossings)), true],
    [materials.gold, clipRiverRoadMarks(dashes), true],
    [materials.stone, clipRiverRoadMarks(curbs), false],
  ];
  const farCellSize = CHUNK_SIZE * 4;
  for (const [material, items, flat] of layers) {
    instancedBoxes(scene, material, items, chunks, { flat });
    instancedBoxes(scene, material, items, farChunks, { flat, cellSize: farCellSize, visible: false });
  }
  let last = '';
  return (position, cameraPosition) => {
    const range = Math.min(EXTENT * 2, 360 + position.y * 1.6);
    const distant = position.y >= 320;
    const cameraX = Math.floor(cameraPosition.x / CHUNK_SIZE), cameraZ = Math.floor(cameraPosition.z / CHUNK_SIZE);
    const key = `${Math.floor(position.x / CHUNK_SIZE)},${Math.floor(position.z / CHUNK_SIZE)},${Math.floor(range / 90)},${distant},${cameraX},${cameraZ}`;
    if (last === key) return;
    last = key;
    for (const group of chunks.values()) {
      const center = group.userData.center;
      const nearCamera = Math.abs(Math.floor(center.x / CHUNK_SIZE) - cameraX) <= 1 && Math.abs(Math.floor(center.z / CHUNK_SIZE) - cameraZ) <= 1;
      group.visible = !distant && (nearCamera || Math.abs(center.x - position.x) < range && Math.abs(center.z - position.z) < range);
    }
    for (const group of farChunks.values()) {
      const center = group.userData.center;
      group.visible = distant && Math.abs(center.x - position.x) < range + farCellSize / 2 && Math.abs(center.z - position.z) < range + farCellSize / 2;
    }
  };
}

function addCoast(scene, obstacles, skyUniforms) {
  const cutStart = NORTH_COAST_LOOP.north - roadWidth(NORTH_COAST_LOOP.north) / 2;
  const cutEnd = NORTH_COAST_LOOP.south + roadWidth(NORTH_COAST_LOOP.south) / 2;
  for (const [start, end, left] of [[-EXTENT, cutStart, COAST_X - 20], [cutStart, cutEnd, COAST_X - 10],
    [cutEnd, WATERFRONT.minZ, COAST_X - 20], [WATERFRONT.maxZ, EXTENT, COAST_X - 20]]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(COAST_X - left, 0.08, end - start), materials.stone);
    deck.position.set((left + COAST_X) / 2, 0.03, (start + end) / 2);
    deck.receiveShadow = true;
    scene.add(deck);
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 12000), createOceanMaterial(skyUniforms, COAST_X));
  water.rotation.x = -Math.PI / 2;
  water.position.set(COAST_X + 3000, 0.02, 0);
  scene.add(water);
  const rail = [];
  for (let z = -EXTENT; z <= EXTENT; z += 7.5) {
    if (z > PIER.minZ - 1 && z < PIER.maxZ + 1) continue;
    if (z >= WATERFRONT.minZ && z < WATERFRONT.maxZ) continue;
    if (z > BAY_ISLAND.bridgeZ - BAY_ISLAND.bridgeHalfWidth - 7.5 && z < BAY_ISLAND.bridgeZ + BAY_ISLAND.bridgeHalfWidth) continue;
    rail.push([COAST_X - 0.65, 0.6, z, 0.12, 1.2, 0.12]);
    if (z + 7.5 <= PIER.minZ || z >= PIER.maxZ) rail.push([COAST_X - 0.65, 1.12, z + 3.75, 0.1, 0.1, 7.5]);
  }
  instancedBoxes(scene, materials.trim, rail);
  const approach = [], railX = COAST_X - 0.65, pierCenter = (PIER.minZ + PIER.maxZ) / 2;
  const opening = [pierCenter - 6, pierCenter + 6];
  const joins = [Math.floor((PIER.minZ - 1) / 7.5) * 7.5, Math.ceil((PIER.maxZ + 1) / 7.5) * 7.5];
  for (const [start, end, outsidePost] of [[joins[0], opening[0], joins[0]], [opening[1], joins[1], joins[1]]]) {
    const count = Math.ceil((end - start) / 5.5);
    for (let i = 0; i <= count; i += 1) {
      const z = start + (end - start) * i / count;
      if (z !== outsidePost) approach.push([railX, 0.6, z, 0.12, 1.2, 0.12]);
    }
    for (const y of [0.55, 1.12]) approach.push([railX, y, (start + end) / 2, 0.1, 0.1, end - start]);
    obstacles.push({ minX: railX - 0.1, maxX: railX + 0.1, minZ: start, maxZ: end, kind: 'landmark', cameraMaxY: 1.2, flightMaxY: 1.2 });
  }
  for (const z of opening) {
    const pierRailStart = PIER.minX + 5, length = pierRailStart - railX;
    approach.push([(railX + pierRailStart) / 2, 0.6, z, 0.12, 1.2, 0.12]);
    for (const y of [0.55, 1.12]) approach.push([(railX + pierRailStart) / 2, y, z, length, 0.1, 0.1]);
    obstacles.push({ minX: railX, maxX: pierRailStart, minZ: z - 0.1, maxZ: z + 0.1, kind: 'landmark', cameraMaxY: 1.2, flightMaxY: 1.2 });
  }
  const approachGroup = new THREE.Group(); approachGroup.name = 'Pier approach railing';
  instancedBoxes(approachGroup, materials.trim, approach); scene.add(approachGroup);
  obstacles.push(...bayWaterObstacles());
  return water.material.uniforms.time;
}

function addLandmarks(scene, obstacles) {
  const park = createLandmark('park');
  park.group.position.set((PARK.minX + PARK.maxX) / 2, 0, (PARK.minZ + PARK.maxZ) / 2);
  scene.add(park.group);
  const pier = createLandmark('pier');
  pier.group.position.set((PIER.minX + PIER.maxX) / 2, 0, (PIER.minZ + PIER.maxZ) / 2);
  scene.add(pier.group);
  for (const landmark of [park, pier]) for (const collider of landmark.colliders) {
    obstacles.push({ ...collider, minX: landmark.group.position.x + collider.minX, maxX: landmark.group.position.x + collider.maxX, minZ: landmark.group.position.z + collider.minZ, maxZ: landmark.group.position.z + collider.maxZ, kind: 'landmark' });
  }
  for (const feature of park.group.userData.waterFeatures || []) {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(feature.width, feature.depth), materials.water);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(park.group.position.x + feature.x, feature.y, park.group.position.z + feature.z);
    scene.add(pool);
  }
}

function addCivicLandmarks(scene, obstacles) {
  const landmarks = [];
  for (const [type, area] of [['airport', AIRPORT], ['stadium', STADIUM]]) {
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    const model = createCivicLandmark(type);
    const root = new THREE.Group();
    model.group.position.set(x, 0, z);
    root.add(model.group);
    scene.add(root);
    for (const collider of model.colliders) obstacles.push({ ...collider, minX: x + collider.minX, maxX: x + collider.maxX, minZ: z + collider.minZ, maxZ: z + collider.maxZ, kind: 'landmark' });
    batchStaticMeshes(root);
    const routes = (model.routes || []).map((route) => {
      const points = (Array.isArray(route) ? route : route.points).map((point) => ({ x: x + point.x, z: z + point.z }));
      return Array.isArray(route) ? points : { ...route, points };
    });
    landmarks.push({ type, root, x, z, routes, update: model.update });
  }
  return landmarks;
}

function addPlaza(scene, obstacles) {
  const x = 22.5, z = 22.5;
  const plaza = new THREE.Group();
  plaza.position.set(x, 0, z);
  scene.add(plaza);
  cylinder(plaza, 8.0, 0.15, materials.stone, 0, 0.05, 0, 64);
  cylinder(plaza, 5.15, 0.42, materials.dark, 0, 0.28, 0, 64);
  cylinder(plaza, 4.76, 0.12, materials.water, 0, 0.53, 0, 64);
  const poolLight = new THREE.Mesh(new THREE.TorusGeometry(4.48, 0.04, 8, 64), materials.glow);
  poolLight.rotation.x = Math.PI / 2;
  poolLight.position.y = 0.62;
  plaza.add(poolLight);
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0x8cded7, transparent: true, opacity: 0.42 });
  for (const radius of [1.5, 2.3, 3.2]) {
    const ripple = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 6, 64), rippleMaterial);
    ripple.rotation.x = Math.PI / 2;
    ripple.position.y = 0.605;
    plaza.add(ripple);
  }
  const jetMaterial = new THREE.MeshStandardMaterial({ color: 0x9bdad8, roughness: 0.22, transparent: true, opacity: 0.64 });
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4;
    const point = (radius, y) => new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    const curve = new THREE.CubicBezierCurve3(point(3.55, 0.62), point(3.15, 1.7), point(2.6, 1.7), point(2.1, 0.62));
    plaza.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.027, 6), jetMaterial));
  }
  cylinder(plaza, 0.82, 1.1, materials.stone, 0, 0.83, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.13, 12, 64), materials.trim);
  ring.position.y = 3.2;
  ring.rotation.set(0.25, 0.2, 0.25);
  plaza.add(ring);
  const lightRing = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.045, 8, 64), materials.glow);
  lightRing.position.copy(ring.position);
  lightRing.rotation.copy(ring.rotation);
  plaza.add(lightRing);
  const second = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.10, 10, 48), materials.trim);
  second.position.y = 3.2;
  second.rotation.set(1.1, 0.35, -0.5);
  plaza.add(second);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), materials.glow);
  core.position.y = 3.2;
  plaza.add(core);
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4;
    cylinder(plaza, 0.075, 0.18, materials.warm, Math.sin(angle) * 6.1, 0.19, Math.cos(angle) * 6.1, 12);
  }
  obstacles.push({ minX: x - 5.2, maxX: x + 5.2, minZ: z - 5.2, maxZ: z + 5.2, kind: 'plaza' });
  return core;
}

function addSkylinePlaza(scene, obstacles) {
  const x = (SKYLINE.minX + SKYLINE.maxX) / 2;
  const z = (SKYLINE.minZ + SKYLINE.maxZ) / 2;
  const plaza = new THREE.Group();
  plaza.position.set(x, 0, z);
  scene.add(plaza);
  const paving = createPavingTexture(78, 78);
  const pavingMaterial = new THREE.MeshStandardMaterial({ map: paving, roughness: 0.9 });
  const surface = box(plaza, 78, 0.08, 78, pavingMaterial, 0, 0.04, 0);
  surface.receiveShadow = true;
  const tower = createUrbanLandmark('skyline');
  plaza.add(tower.group);
  obstacle(obstacles, x, z, tower.width, tower.depth, 'building', tower.height);
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const tx = side * 32, tz = end * 25;
    const tree = createTree();
    tree.position.set(tx, 0.08, tz);
    plaza.add(tree);
    obstacle(obstacles, x + tx, z + tz, 1.94, 1.94, 'prop', undefined, tree.position.y + tree.userData.cameraHeight * tree.scale.y);
    const bench = createBench();
    bench.position.set(side * 30, 0.08, end * 18);
    bench.rotation.y = side * Math.PI / 2;
    plaza.add(bench);
    obstacle(obstacles, x + side * 30, z + end * 18, 0.8, 2.1);
  }
}

function addSkybridge(scene) {
  const bridge = new THREE.Group();
  bridge.position.set(0, 15, -22.5);
  scene.add(bridge);
  box(bridge, 32, 0.5, 3.6, materials.dark, 0, 0, 0);
  box(bridge, 32, 0.32, 3.6, materials.dark, 0, 3.1, 0);
  for (const side of [-1, 1]) {
    box(bridge, 31.8, 2.7, 0.08, materials.glass, 0, 1.55, side * 1.75);
    box(bridge, 32, 0.07, 0.09, materials.glow, 0, 0.27, side * 1.8);
    for (let x = -15; x <= 15; x += 3) box(bridge, 0.12, 2.9, 0.15, materials.trim, x, 1.55, side * 1.8);
  }
}

function place(group, scene, x, z, rotation = 0) {
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  scene.add(group);
}

function obstacle(obstacles, x, z, width, depth, kind = 'prop', flightMaxY, cameraMaxY) {
  obstacles.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, ...(flightMaxY === undefined ? {} : { flightMaxY }), ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
}

function districtShelters(records) {
  const shelters = [];
  for (const record of records) {
    if (record.kind !== 'building') continue;
    const c = Math.cos(record.rotation), s = Math.sin(record.rotation);
    const scaleX = record.shelters ? record.scaleX : 1, scaleY = record.shelters ? record.scaleY : 1, scaleZ = record.shelters ? record.scaleZ : 1;
    for (const part of record.shelters || record.proxyParts) {
      const top = (part.y + part.h / 2) * scaleY;
      if (!record.shelters && (part.w < 3 || part.d < 3 || top < 2.5 || part.palette === 'foliage' || part.shape.startsWith('halo'))) continue;
      const x = record.x + c * part.x * scaleX + s * part.z * scaleZ, z = record.z - s * part.x * scaleX + c * part.z * scaleZ;
      const width = Math.abs(c) * part.w * scaleX + Math.abs(s) * part.d * scaleZ, depth = Math.abs(s) * part.w * scaleX + Math.abs(c) * part.d * scaleZ;
      shelters.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, flightMaxY: top + (record.shelters ? 0 : 0.5) });
    }
  }
  return shelters;
}

function addStreetFurniture(scene, obstacles) {
  const offsets = [-77, -65, -54, -33, -20, -12, 12, 20, 33, 54, 65, 77];
  for (const road of [-45, 0, 45]) {
    const sideDistance = ROAD_WIDTH(road) / 2 + 1.3;
    for (const side of [-1, 1]) for (let i = 0; i < offsets.length; i += 1) {
      const p = offsets[i];
      if (ROAD_CENTERS.some((cross) => Math.abs(p - cross) < ROAD_WIDTH(cross) / 2 + 2)) continue;
      const x = road + side * sideDistance;
      const prop = i % 2 === 0 ? createStreetLamp() : createTree();
      if (i % 2 !== 0) prop.traverse((object) => { if (object.isMesh && !object.material.transparent) object.castShadow = true; });
      place(prop, scene, x, p, side === 1 ? Math.PI : 0);
      obstacle(obstacles, x, p, i % 2 === 0 ? 0.56 : 1.94, i % 2 === 0 ? 0.56 : 1.94, i % 2 === 0 ? 'streetlight' : 'prop', undefined, prop.userData.cameraHeight);
    }
  }
  for (const road of ROAD_CENTERS) for (const side of [-1, 1]) for (const x of [-77, -57, -32, -13, 13, 32, 57, 77]) {
    if (ROAD_CENTERS.some((center) => Math.abs(x - center) < ROAD_WIDTH(center) / 2 + 2)) continue;
    const z = road + side * (ROAD_WIDTH(road) / 2 + 1.3);
    place(createStreetLamp(), scene, x, z, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    obstacle(obstacles, x, z, 0.56, 0.56, 'streetlight');
  }
  const furniture = [
    [createBench, 15.5, 28.4, Math.PI / 2, 0.8, 2.1],
    [createBench, 29.5, 16.5, -Math.PI / 2, 0.8, 2.1],
    [createPlanter, 16, 16, 0, 1.7, 0.95],
    [createPlanter, 29, 29, 0, 1.7, 0.95],
    [createKiosk, -11.5, 16, Math.PI / 2, 1.6, 1.2],
    [createKiosk, 13, -35, -Math.PI / 2, 1.6, 1.2],
    [createVehicle, -7.3, 53, 0, 2.2, 4.8],
    [createVehicle, 7.3, -55, Math.PI, 2.2, 4.8],
    [createVehicle, 55, 7.3, Math.PI / 2, 4.8, 2.2],
  ];
  for (const [factory, x, z, rotation, width, depth] of furniture) {
    const prop = factory();
    place(prop, scene, x, z, rotation);
    const cameraMaxY = factory === createKiosk ? new THREE.Box3().setFromObject(prop).max.y : undefined;
    obstacle(obstacles, x, z, width, depth, 'prop', undefined, cameraMaxY);
  }
}

function facadeSign(group, label, depth) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('建筑标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#1a3540';
  ctx.fillRect(0, 0, 512, 100);
  ctx.fillStyle = '#9ce4d9';
  ctx.fillRect(20, 23, 6, 54);
  ctx.font = '600 38px sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillStyle = '#dcf7ee';
  ctx.fillText(label, 45, 63);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 0.8), new THREE.MeshBasicMaterial({ map: texture }));
  sign.position.set(0, 4.18, (depth - 2.4) / 2 + 0.22);
  group.add(sign);
  return sign;
}

function addArchitecture(scene, obstacles) {
  const placements = [
    [-67.5, -67.5, 'twin'], [-22.5, -67.5, 'lantern'], [22.5, -67.5, 'terrace'], [67.5, -67.5, 'ribbon'],
    [-67.5, -22.5, 'gallery'], [TOWER_X, TOWER_Z, 'spire'], [22.5, -22.5, 'hub'], [67.5, -22.5, 'lantern'],
    [-67.5, 22.5, 'gallery'], [-22.5, 22.5, 'ribbon'], [67.5, 22.5, 'twin'],
    [CENTRAL_BUSINESS_OFFICE.x, CENTRAL_BUSINESS_OFFICE.z, 'office'], [-22.5, 67.5, 'terrace'], [22.5, 67.5, 'ribbon'], [67.5, 67.5, 'hub'],
  ];
  const names = ['NORTH HOUSE', 'AURORA', 'CANOPY', 'VECTOR', 'CIVIC GALLERY', 'LUMEN TOWER', 'NOVA', 'HORIZON', 'ORBIT ARTS', 'RIBBON', 'ONE LUMEN', 'CENTRAL', 'GREENWAY', 'AETHER', 'THE HUB'];
  const shelters = [];
  const flightTravelExclusions = [];
  const cameraSlabs = [], routes = [], localVisits = [], lobbyUpdates = [];
  let vectorLab, aetherShopping, greenwayLab;
  for (const [index, [x, z, type]] of placements.entries()) {
    const building = names[index] === 'LUMEN TOWER' ? createCentralOfficeTower()
      : names[index] === 'NOVA' ? createNovaTower()
      : names[index] === 'THE HUB' ? createCityHubBuilding()
      : names[index] === 'CIVIC GALLERY' ? createCivicGalleryBuilding()
      : names[index] === 'RIBBON' ? createRibbonStudioBuilding()
      : names[index] === 'VECTOR' ? createVectorLabBuilding()
      : names[index] === 'AETHER' ? createAetherMarketBuilding()
      : names[index] === 'NORTH HOUSE' ? createNorthHouseBuilding()
      : names[index] === 'ONE LUMEN' ? createOneLumenBuilding()
      : names[index] === 'HORIZON' ? createHorizonFloristBuilding()
      : names[index] === 'ORBIT ARTS' ? createOrbitSoundBuilding()
      : names[index] === 'GREENWAY' ? createGreenwayLabBuilding()
      : names[index] === 'CANOPY' ? createCanopyBooksBuilding()
      : names[index] === 'AURORA' ? createAuroraCafeBuilding()
      : names[index] === 'CENTRAL' ? createCentralBusinessOffice() : createBuilding(type);
    const sign = facadeSign(building.group, names[index] === 'RIBBON' ? 'RIBBON DESIGN LAB' : names[index] === 'VECTOR' ? 'VECTOR ROBOTICS' : names[index] === 'AETHER' ? 'AETHER MARKET' : names[index] === 'HORIZON' ? 'HORIZON FLORA' : names[index] === 'ORBIT ARTS' ? 'ORBIT SOUND' : names[index] === 'GREENWAY' ? 'GREENWAY LAB' : names[index] === 'CANOPY' ? 'CANOPY BOOKS' : names[index] === 'AURORA' ? 'AURORA COFFEE' : names[index], building.depth);
    if (names[index] === 'CIVIC GALLERY') sign.position.set(0, 4.83, 9.64);
    if (names[index] === 'THE HUB') sign.position.set(0, 4.12, 9.84);
    if (names[index] === 'RIBBON') sign.position.set(0, 4.12, 9.22);
    if (names[index] === 'VECTOR') sign.position.set(0, 4.12, 9.22);
    if (names[index] === 'AETHER') sign.position.set(0, 4.12, 9.22);
    if (names[index] === 'NORTH HOUSE') sign.position.set(0, 4.12, 10.42);
    if (names[index] === 'ONE LUMEN') sign.position.set(0, 4.12, 10.42);
    if (names[index] === 'HORIZON') sign.position.set(0, 4.12, 9.22);
    if (names[index] === 'ORBIT ARTS') sign.position.set(-6.12, 5.08, 9.64);
    if (names[index] === 'GREENWAY') sign.position.set(0, 4.12, 9.32);
    if (names[index] === 'CANOPY') sign.position.set(0, 4.12, 9.32);
    if (names[index] === 'AURORA') sign.position.set(0, 4.12, 9.22);
    building.group.traverse((object) => {
      if (object.isMesh && ['ExtrudeGeometry', 'CylinderGeometry'].includes(object.geometry.type)) object.castShadow = true;
    });
    const rotation = z < 0 ? 0 : Math.PI;
    place(building.group, scene, x, z, rotation);
    if (building.colliders) {
      const direction = rotation === 0 ? 1 : -1;
      for (const collider of building.colliders) {
        const x1 = x + direction * collider.minX, x2 = x + direction * collider.maxX;
        const z1 = z + direction * collider.minZ, z2 = z + direction * collider.maxZ;
        obstacles.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2),
          kind: collider.kind, cameraMaxY: collider.cameraMaxY,
          walkMaxY: names[index] === 'NORTH HOUSE' || names[index] === 'CENTRAL' ? collider.cameraMaxY : undefined,
          flightMaxY: names[index] === 'LUMEN TOWER' && collider.kind === 'building' ? building.height : collider.cameraMaxY });
      }
      if (names[index] === 'LUMEN TOWER') {
        shelters.push({ minX: x - building.width / 2, maxX: x + building.width / 2,
          minZ: z - building.depth / 2, maxZ: z + building.depth / 2, flightMaxY: 4.75 });
        shelters.push(...TOWER_VOLUMES.map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        flightTravelExclusions.push(...TOWER_VOLUMES);
      } else if (names[index] === 'NOVA') {
        shelters.push(...[NOVA_ROOF, ...NOVA_CANOPIES, ...NOVA_TOWER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(NOVA_ROOF, ...NOVA_CANOPIES);
        flightTravelExclusions.push(NOVA_ROOF, ...NOVA_CANOPIES, ...NOVA_TOWER_VOLUMES);
        routes.push(...building.routes.map((route) => ({ ...route,
          points: route.points.map((point) => ({ x: x + direction * point.x, z: z + direction * point.z })) })));
      } else if (names[index] === 'THE HUB') {
        shelters.push(...[HUB_ROOF, HUB_CANOPY, ...HUB_TOWER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(HUB_ROOF, HUB_CANOPY);
        flightTravelExclusions.push(HUB_ROOF, HUB_CANOPY, ...HUB_TOWER_VOLUMES);
        localVisits.push(building.visitPaths.map((path) => ({
          points: path.map((point) => ({ x: x + direction * point.x, z: z + direction * point.z })),
          capacity: 1, cycleGroup: 'hub-guide', pauseEnd: 7,
          detourBounds: { minX: x - 1, maxX: x + 11, minZ: z - 16.7, maxZ: z - 0.4 },
        })));
      } else if (names[index] === 'CIVIC GALLERY') {
        shelters.push(...[CIVIC_ROOF, ...CIVIC_CANOPIES, ...CIVIC_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(CIVIC_ROOF, ...CIVIC_CANOPIES);
        flightTravelExclusions.push(CIVIC_ROOF, ...CIVIC_CANOPIES, ...CIVIC_UPPER_VOLUMES);
      } else if (names[index] === 'RIBBON') {
        shelters.push(...[RIBBON_ROOF, RIBBON_CANOPY, ...RIBBON_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(RIBBON_ROOF, RIBBON_CANOPY);
        flightTravelExclusions.push(RIBBON_ROOF, RIBBON_CANOPY, ...RIBBON_UPPER_VOLUMES);
      } else if (names[index] === 'VECTOR') {
        vectorLab = building.activity;
        shelters.push(...[VECTOR_ROOF, VECTOR_CANOPY, ...VECTOR_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(VECTOR_ROOF, VECTOR_CANOPY);
        flightTravelExclusions.push(VECTOR_ROOF, VECTOR_CANOPY, ...VECTOR_UPPER_VOLUMES);
      } else if (names[index] === 'AETHER') {
        aetherShopping = createAetherShopping(building.activity.featured);
        shelters.push(...[AETHER_ROOF, AETHER_CANOPY, ...AETHER_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(AETHER_ROOF, AETHER_CANOPY);
        flightTravelExclusions.push(AETHER_ROOF, AETHER_CANOPY, ...AETHER_UPPER_VOLUMES);
        localVisits.push(building.activity.visitPaths.map((path) => ({
          points: path.map((point) => ({ x: x + direction * point.x, z: z + direction * point.z })),
          capacity: 1, cycleGroup: 'aether-market', pauseEnd: 7,
          detourBounds: { minX: x - 12, maxX: x + 1, minZ: z - 16.7, maxZ: z - 2 },
        })));
      } else if (names[index] === 'NORTH HOUSE') {
        shelters.push(...[...NORTH_ROOF, NORTH_CANOPY, ...NORTH_SKY_ROOFS, ...NORTH_UPPER_VOLUMES.slice(0, 4)].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(...NORTH_ROOF, NORTH_CANOPY, ...NORTH_SKY_ROOFS);
        flightTravelExclusions.push(...NORTH_ROOF, NORTH_CANOPY, ...NORTH_SKY_ROOFS, ...NORTH_UPPER_VOLUMES.slice(0, 4));
      } else if (names[index] === 'ONE LUMEN') {
        shelters.push(...[...ONE_ROOF, ONE_CANOPY, ONE_BRIDGE_ROOF, ...ONE_OVERLOOK_ROOFS, ...ONE_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(...ONE_ROOF, ONE_CANOPY, ONE_BRIDGE_ROOF, ...ONE_OVERLOOK_ROOFS);
        flightTravelExclusions.push(...ONE_ROOF, ONE_CANOPY, ONE_BRIDGE_ROOF, ...ONE_OVERLOOK_ROOFS, ...ONE_UPPER_VOLUMES);
      } else if (names[index] === 'HORIZON') {
        shelters.push(...[HORIZON_ROOF, HORIZON_CANOPY, ...HORIZON_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(HORIZON_ROOF, HORIZON_CANOPY);
        flightTravelExclusions.push(HORIZON_ROOF, HORIZON_CANOPY, ...HORIZON_UPPER_VOLUMES);
      } else if (names[index] === 'ORBIT ARTS') {
        shelters.push(...[ORBIT_ROOF, ORBIT_CANOPY, ...ORBIT_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(ORBIT_ROOF, ORBIT_CANOPY);
        flightTravelExclusions.push(ORBIT_ROOF, ORBIT_CANOPY, ...ORBIT_UPPER_VOLUMES);
      } else if (names[index] === 'GREENWAY') {
        greenwayLab = building.activity;
        shelters.push(...[GREENWAY_ROOF, GREENWAY_CANOPY, ...GREENWAY_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(GREENWAY_ROOF, GREENWAY_CANOPY);
        flightTravelExclusions.push(GREENWAY_ROOF, GREENWAY_CANOPY, ...GREENWAY_UPPER_VOLUMES);
      } else if (names[index] === 'CANOPY') {
        shelters.push(...[CANOPY_ROOF, CANOPY_CANOPY, ...CANOPY_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(CANOPY_ROOF, CANOPY_CANOPY);
        flightTravelExclusions.push(CANOPY_ROOF, CANOPY_CANOPY, ...CANOPY_UPPER_VOLUMES);
      } else if (names[index] === 'AURORA') {
        shelters.push(...[AURORA_ROOF, AURORA_CANOPY, ...AURORA_UPPER_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(AURORA_ROOF, AURORA_CANOPY);
        flightTravelExclusions.push(AURORA_ROOF, AURORA_CANOPY, ...AURORA_UPPER_VOLUMES);
      } else {
        const canopy = { minX: x - 2.9, maxX: x + 2.9, minZ: z - 8.87, maxZ: z - 7.77, minY: 3.6, maxY: 3.76 };
        shelters.push(...[...BUSINESS_ROOF, canopy, BUSINESS_ROOM_ROOF, ...BUSINESS_VOLUMES].map((volume) => ({ ...volume, flightMaxY: volume.maxY })));
        cameraSlabs.push(...BUSINESS_ROOF, canopy, BUSINESS_ROOM_ROOF);
        flightTravelExclusions.push(...BUSINESS_ROOF, canopy, BUSINESS_ROOM_ROOF, ...BUSINESS_VOLUMES);
        routes.push(...building.routes.map((route) => ({ ...route,
          points: route.points.map((point) => ({ x: x + direction * point.x, z: z + direction * point.z })) })));
      }
      lobbyUpdates.push((position, night, delta, player) => building.updateLobby(
        { x: (position.x - x) * direction, y: position.y, z: (position.z - z) * direction }, night, delta,
        { x: (player.x - x) * direction, y: player.y, z: (player.z - z) * direction }));
    } else obstacle(obstacles, x, z, building.width, building.depth, 'building', building.height);
  }
  return { placements, shelters, flightTravelExclusions, cameraSlabs, routes, localVisits, vectorLab, aetherShopping, greenwayLab,
    updateLobby(position, night, delta, player) { for (const update of lobbyUpdates) update(position, night, delta, player); } };
}

function batchStaticMeshes(scene) {
  scene.updateMatrixWorld(true);
  const buckets = [];
  scene.traverse((object) => {
    if (!object.isMesh || Array.isArray(object.material) || object.material.transparent || object.instanceColor || object.userData.spatialChunk) return;
    const matrix = object.matrixWorld.elements;
    const cell = scene.isScene && object.userData.spatialBatch && !object.isInstancedMesh
      ? `${Math.floor(matrix[12] / CHUNK_SIZE)},${Math.floor(matrix[14] / CHUNK_SIZE)}` : '';
    let bucket = buckets.find((entry) => entry.geometry === object.geometry && entry.material === object.material && entry.castShadow === object.castShadow && entry.receiveShadow === object.receiveShadow && entry.cell === cell);
    if (!bucket) {
      bucket = { geometry: object.geometry, material: object.material, castShadow: object.castShadow, receiveShadow: object.receiveShadow, cell, objects: [] };
      buckets.push(bucket);
    }
    bucket.objects.push(object);
  });
  const local = new THREE.Matrix4();
  const transform = new THREE.Matrix4();
  for (const bucket of buckets) {
    if (bucket.objects.length < 2) continue;
    const count = bucket.objects.reduce((sum, object) => sum + (object.isInstancedMesh ? object.count : 1), 0);
    const combined = new THREE.InstancedMesh(bucket.geometry, bucket.material, count);
    combined.castShadow = bucket.castShadow;
    combined.receiveShadow = bucket.receiveShadow;
    let index = 0;
    for (const object of bucket.objects) {
      if (object.isInstancedMesh) {
        for (let i = 0; i < object.count; i += 1) {
          object.getMatrixAt(i, local);
          transform.multiplyMatrices(object.matrixWorld, local);
          combined.setMatrixAt(index++, transform);
        }
      } else {
        combined.setMatrixAt(index++, object.matrixWorld);
      }
      object.parent.remove(object);
    }
    combined.instanceMatrix.needsUpdate = true;
    scene.add(combined);
  }
}

export function createCity(scene) {
  const obstacles = [];
  const environment = createAtmosphere(scene);
  const updateRoads = addGround(scene);
  scene.add(createWorldOutskirts());
  const waterTime = addCoast(scene, obstacles, environment.sky.material.uniforms);
  addRiver(scene, obstacles, waterTime, environment.sky.material.uniforms, materials.asphalt);
  const riverBridge = createRiverBridge();
  const riverBridgeZ = riverCenter(0);
  riverBridge.group.position.set(0, 0, riverBridgeZ);
  scene.add(riverBridge.group);
  for (const collider of riverBridge.colliders) obstacles.push({ ...collider, minZ: collider.minZ + riverBridgeZ, maxZ: collider.maxZ + riverBridgeZ });
  const architecture = addArchitecture(scene, obstacles);
  const sculpture = addPlaza(scene, obstacles);
  addSkylinePlaza(scene, obstacles);
  addSkybridge(scene);
  addStreetFurniture(scene, obstacles);
  addLandmarks(scene, obstacles);
  const harborPier = createHarborPierWayfinding();
  scene.add(harborPier.group); obstacles.push(...harborPier.colliders);
  const coastalRest = createCoastalRest();
  scene.add(coastalRest.group); obstacles.push(...coastalRest.colliders);
  const neighborhoodWayfinding = createNeighborhoodWayfinding();
  scene.add(neighborhoodWayfinding.group); obstacles.push(...neighborhoodWayfinding.colliders);
  const accessStreetWayfinding = createAccessStreetWayfinding();
  scene.add(accessStreetWayfinding.group); obstacles.push(...accessStreetWayfinding.colliders);
  const eastStreetRest = createEastStreetRest();
  scene.add(eastStreetRest.group); obstacles.push(...eastStreetRest.colliders);
  batchStaticMeshes(scene);
  const towerLift = createCentralTowerLift(TOWER_X, TOWER_Z);
  scene.add(towerLift.group);
  const oneLift = createOneLumenLift();
  scene.add(oneLift.group);
  const northLift = createNorthHouseLift();
  scene.add(northLift.group);
  const businessLift = createBusinessLift();
  scene.add(businessLift.group);
  const hotelX = (CITY_HOTEL.minX + CITY_HOTEL.maxX) / 2, hotelZ = (CITY_HOTEL.minZ + CITY_HOTEL.maxZ) / 2;
  const hotelLift = createHotelSkyLift(hotelX, hotelZ);
  scene.add(hotelLift.group);
  addArterial(scene, obstacles, batchStaticMeshes, materials.asphalt);
  addRailway(scene, obstacles);
  const civicLandmarks = addCivicLandmarks(scene, obstacles);
  const civicRoutes = civicLandmarks.flatMap((landmark) => landmark.routes);
  const bay = createBayIsland();
  scene.add(bay.group);
  obstacles.push(...bay.colliders);
  const bayVisitorRoutes = createBayVisitors(bay.group);
  civicLandmarks.push({ root: bay.group, x: 820, z: -450 });
  const bayCoastCenter = createBayCoastCenter(bayGroundHeight);
  scene.add(bayCoastCenter.group);
  obstacles.push(...bayCoastCenter.colliders);
  bay.paths[1].splice(1, 0, { x: 820, z: -300 });
  bay.paths.push(...bayCoastCenter.paths);
  civicLandmarks.push({ root: bayCoastCenter.group, x: 875, z: -300 });
  const bayUrban = createBayUrbanQuarter(bayGroundHeight);
  scene.add(bayUrban.group);
  obstacles.push(...bayUrban.colliders);
  bay.paths[0].splice(1, 0, { x: 820, z: -370 });
  bay.paths.push(...bayUrban.paths);
  civicLandmarks.push({ root: bayUrban.group, x: 880, z: -395 });
  const stadium = civicLandmarks.find((landmark) => landmark.type === 'stadium');
  const stadiumActivity = createStadiumActivity(stadium.x, stadium.z);
  stadium.root.add(stadiumActivity.group);
  const stadiumConcourse = createStadiumConcourse(stadium.x, stadium.z);
  stadium.root.add(stadiumConcourse.group);
  civicLandmarks.push({ root: riverBridge.group, x: 0, z: riverBridgeZ, update: riverBridge.update });
  const station = createRailLandmark();
  const stationX = (STATION.minX + STATION.maxX) / 2;
  const stationZ = (STATION.minZ + STATION.maxZ) / 2;
  station.group.position.set(stationX, 0, stationZ);
  scene.add(station.group);
  for (const collider of station.colliders) {
    obstacles.push({ minX: stationX + collider.minX, maxX: stationX + collider.maxX, minZ: stationZ + collider.minZ, maxZ: stationZ + collider.maxZ, kind: 'landmark' });
  }
  civicLandmarks.push({ root: station.group, x: stationX, z: stationZ });
  const market = createMarketDistrict();
  const marketX = (MARKET.minX + MARKET.maxX) / 2;
  const marketZ = (MARKET.minZ + MARKET.maxZ) / 2;
  batchStaticMeshes(market.group);
  market.group.position.set(marketX, 0, marketZ);
  scene.add(market.group);
  for (const collider of market.colliders) {
    obstacles.push({ ...collider, minX: marketX + collider.minX, maxX: marketX + collider.maxX, minZ: marketZ + collider.minZ, maxZ: marketZ + collider.maxZ });
  }
  const marketRoutes = market.routes.map((route) => route.map((point) => ({ x: marketX + point.x, z: marketZ + point.z })));
  const marketOfficeRoutes = market.officeRoutes.map((route) => ({ ...route,
    points: route.points.map((point) => ({ x: marketX + point.x, z: marketZ + point.z })),
  }));
  const marketOfficeVolumes = [
    { minX: marketX + 27.2, maxX: marketX + 54.8, minZ: marketZ - 53.8, maxZ: marketZ - 27.2, minY: 5.84, maxY: 6 },
    { minX: marketX + 27.5, maxX: marketX + 54.5, minZ: marketZ - 53.5, maxZ: marketZ - 27.5, minY: 5.85, maxY: 27.5 },
    { minX: marketX + 35.5, maxX: marketX + 52.5, minZ: marketZ - 52, maxZ: marketZ - 37, minY: 27.5, maxY: 30.7 },
    { minX: marketX + 34.5, maxX: marketX + 47.5, minZ: marketZ - 26.85, maxZ: marketZ - 23.15, minY: 4.41, maxY: 4.59 },
  ];
  const marketCustomerRoutes = market.customerRoutes.map((route) => ({ ...route,
    points: route.points.map((point) => ({ x: marketX + point.x, z: marketZ + point.z })),
    detourBounds: { minX: marketX + route.detourBounds.minX, maxX: marketX + route.detourBounds.maxX, minZ: marketZ + route.detourBounds.minZ, maxZ: marketZ + route.detourBounds.maxZ },
  }));
  civicLandmarks.push({ root: market.group, x: marketX, z: marketZ, update: market.update });
  const waterfront = createWaterfront();
  const waterfrontX = (WATERFRONT.minX + WATERFRONT.maxX) / 2;
  const waterfrontZ = (WATERFRONT.minZ + WATERFRONT.maxZ) / 2;
  batchStaticMeshes(waterfront.group);
  waterfront.group.position.set(waterfrontX, 0, waterfrontZ);
  scene.add(waterfront.group);
  for (const collider of waterfront.colliders) {
    obstacles.push({ ...collider, minX: waterfrontX + collider.minX, maxX: waterfrontX + collider.maxX, minZ: waterfrontZ + collider.minZ, maxZ: waterfrontZ + collider.maxZ });
  }
  const waterfrontRoutes = waterfront.routes.map((route) => route.map((point) => ({ x: waterfrontX + point.x, z: waterfrontZ + point.z })));
  civicLandmarks.push({ root: waterfront.group, x: waterfrontX, z: waterfrontZ });
  const garden = createCityGarden(environment.sky.material.uniforms, waterTime);
  const gardenX = (CITY_GARDEN.minX + CITY_GARDEN.maxX) / 2;
  const gardenZ = (CITY_GARDEN.minZ + CITY_GARDEN.maxZ) / 2;
  batchStaticMeshes(garden.group);
  garden.group.position.set(gardenX, 0, gardenZ);
  scene.add(garden.group);
  for (const box of garden.colliders) {
    obstacles.push({ ...box, minX: gardenX + box.minX, maxX: gardenX + box.maxX, minZ: gardenZ + box.minZ, maxZ: gardenZ + box.maxZ });
  }
  const gardenRoutes = garden.routes.map((route) => ({ ...route, points: route.points.map((point) => ({ x: gardenX + point.x, z: gardenZ + point.z })) }));
  const gardenTrails = garden.trails.map((trail) => trail.map(({ x, z }) => ({ x: x + gardenX, z: z + gardenZ })));
  civicLandmarks.push({ root: garden.group, x: gardenX, z: gardenZ, update: garden.update });
  const reserve = createReserve();
  const reserveX = (RESERVE.minX + RESERVE.maxX) / 2;
  const reserveZ = (RESERVE.minZ + RESERVE.maxZ) / 2;
  const reserveTrails = reserve.trails.map((trail) => trail.map(({ x, z }) => ({ x: x + reserveX, z: z + reserveZ })));
  reserve.group.position.set(reserveX, 0, reserveZ);
  scene.add(reserve.group);
  for (const collider of reserve.colliders) {
    obstacles.push({ ...collider, minX: reserveX + collider.minX, maxX: reserveX + collider.maxX, minZ: reserveZ + collider.minZ, maxZ: reserveZ + collider.maxZ, kind: 'reserve' });
  }
  const centralShelters = obstacles.filter((box) => box.kind === 'building' && Number.isFinite(box.flightMaxY)).concat(architecture.shelters, [...stadiumConcourse.slabs, ...marketOfficeVolumes, bay.roof, bayCoastCenter.roof, ...bayUrban.roofs].map((slab) => ({ ...slab, flightMaxY: slab.maxY })));
  const districts = createDistricts(scene, obstacles, batchStaticMeshes);
  const cafeSite = districts.records.find((record) => record.type === 'auraCafe');
  if (!cafeSite) throw new Error('城市缺少曙光咖啡馆');
  const cafe = createCafeCoffee(cafeSite);
  scene.add(cafe.group);
  const neighborhoodShops = districts.records.find((record) => record.type === 'neighborhoodShops');
  if (!neighborhoodShops) throw new Error('栖林社区缺少街角店铺');
  const shopDirection = neighborhoodShops.rotation === 0 ? 1 : -1;
  const shopVolumes = [-7.7, 7.7].flatMap((localX) => {
    const x = neighborhoodShops.x + shopDirection * localX * neighborhoodShops.scaleX;
    return [[-5.8, 12.8, 14.2, 3.8, 6.7], [2.15, 12.5, 1.8, 3.76, 3.94]].map(([localZ, width, depth, minY, maxY]) => {
      const z = neighborhoodShops.z + shopDirection * localZ * neighborhoodShops.scaleZ;
      return { minX: x - width * neighborhoodShops.scaleX / 2, maxX: x + width * neighborhoodShops.scaleX / 2,
        minZ: z - depth * neighborhoodShops.scaleZ / 2, maxZ: z + depth * neighborhoodShops.scaleZ / 2,
        minY: minY * neighborhoodShops.scaleY, maxY: maxY * neighborhoodShops.scaleY };
    });
  });
  const neighborhoodMaker = createNeighborhoodMaker(neighborhoodShops);
  scene.add(neighborhoodMaker.group);
  const neighborhoodHouses = districts.records.find((record) => record.type === 'neighborhoodTownhouses');
  if (!neighborhoodHouses || neighborhoodHouses.rotation !== 0 || neighborhoodHouses.scaleX !== 1 || neighborhoodHouses.scaleY !== 1 || neighborhoodHouses.scaleZ !== 1 ||
      neighborhoodHouses.x - 9 !== AQUA_HOUSE.x || neighborhoodHouses.z !== AQUA_HOUSE.z) throw new Error('栖林社区的雨水循环站地块不匹配');
  const aqua = createAquaActivity();
  scene.add(aqua.group);
  if (neighborhoodHouses.x + 9 !== NEST_HOME.x || neighborhoodHouses.z !== NEST_HOME.z) throw new Error('栖林社区智慧住宅地块不匹配');
  const nestHome = createNestActivity(), nestSlabs = [...NEST_FLOORS, NEST_ROOF, NEST_CANOPY];
  scene.add(nestHome.group);
  const loopSite = districts.records.find((record) => record.type === 'loopWorks');
  if (!loopSite || loopSite.x !== LOOP_WORKS.x || loopSite.z !== LOOP_WORKS.z || loopSite.rotation !== Math.PI ||
      loopSite.scaleX !== 1 || loopSite.scaleY !== 1 || loopSite.scaleZ !== 1) throw new Error('西港材料循环工坊地块不匹配');
  const loopWorks = createLoopActivity();
  scene.add(loopWorks.group);
  const materialSite = districts.records.find((record) => record.type === 'materialResearch');
  if (!materialSite || materialSite.x !== WEST_MATERIAL_LAB.x || materialSite.z !== WEST_MATERIAL_LAB.z || materialSite.rotation !== Math.PI ||
      materialSite.scaleX !== 1 || materialSite.scaleY !== WEST_MATERIAL_LAB.scaleY || materialSite.scaleZ !== 1) throw new Error('西港材料研究中心地块不匹配');
  const westMaterial = createWestMaterialActivity();
  scene.add(westMaterial.group);
  const harborSite = districts.records.find((record) => record.type === 'harborStation');
  if (!harborSite || harborSite.x !== HARBOR_STATION.x || harborSite.z !== HARBOR_STATION.z || harborSite.rotation !== Math.PI ||
      harborSite.scaleX !== 1 || harborSite.scaleY !== 1 || harborSite.scaleZ !== 1) throw new Error('海港公共服务站地块不匹配');
  const harbor = createHarborActivity();
  scene.add(harbor.group);
  const driftSite = districts.records.find((record) => record.type === 'driftRobotics');
  if (!driftSite || driftSite.x !== DRIFT_ROBOTICS.x || driftSite.z !== DRIFT_ROBOTICS.z || driftSite.rotation !== Math.PI ||
      driftSite.scaleX !== 1 || driftSite.scaleY !== 1 || driftSite.scaleZ !== 1) throw new Error('海洋机器人工作室地块不匹配');
  const drift = createDriftActivity();
  scene.add(drift.group);
  const coveSite = districts.records.find((record) => record.type === 'coveCafe');
  if (!coveSite || coveSite.x !== COVE_CAFE.x || coveSite.z !== COVE_CAFE.z || coveSite.rotation !== Math.PI ||
      coveSite.scaleX !== 1 || coveSite.scaleY !== 1 || coveSite.scaleZ !== 1) throw new Error('海风咖啡馆地块不匹配');
  const cove = createCoveActivity();
  scene.add(cove.group);
  const signalSite = districts.records.find((record) => record.type === 'signalStudio');
  if (!signalSite || signalSite.x !== SIGNAL_STUDIO.x || signalSite.z !== SIGNAL_STUDIO.z || signalSite.rotation !== Math.PI ||
      signalSite.scaleX !== 1 || signalSite.scaleY !== 1 || signalSite.scaleZ !== 1) throw new Error('滨海声音工作室地块不匹配');
  const signalStudio = createSignalActivity();
  scene.add(signalStudio.group);
  const weaveSite = districts.records.find((record) => record.type === 'weaveWorkshop');
  if (!weaveSite || weaveSite.x !== WEAVE_WORKSHOP.x || weaveSite.z !== WEAVE_WORKSHOP.z || weaveSite.rotation !== Math.PI ||
      weaveSite.scaleX !== 1 || weaveSite.scaleY !== 1 || weaveSite.scaleZ !== 1) throw new Error('滨海织补工坊地块不匹配');
  const weave = createWeaveActivity();
  scene.add(weave.group);
  const spokeSite = districts.records.find((record) => record.type === 'spokeCycle');
  if (!spokeSite || spokeSite.x !== SPOKE_CYCLE.x || spokeSite.z !== SPOKE_CYCLE.z || spokeSite.rotation !== Math.PI ||
      spokeSite.scaleX !== 1 || spokeSite.scaleY !== 1 || spokeSite.scaleZ !== 1) throw new Error('滨海单车服务所地块不匹配');
  const spoke = createSpokeActivity();
  scene.add(spoke.group);
  const viaSite = districts.records.find((record) => record.type === 'viaHall');
  if (!viaSite || viaSite.x !== VIA_HALL.x || viaSite.z !== VIA_HALL.z || viaSite.rotation !== Math.PI ||
      viaSite.scaleX !== 1 || viaSite.scaleY !== 1 || viaSite.scaleZ !== 1) throw new Error('滨海步行休息厅地块不匹配');
  const via = createViaActivity();
  scene.add(via.group);
  const veilSite = districts.records.find((record) => record.type === 'veilPavilion');
  if (!veilSite || veilSite.x !== VEIL_PAVILION.x || veilSite.z !== VEIL_PAVILION.z || veilSite.rotation !== Math.PI ||
      veilSite.scaleX !== 1 || veilSite.scaleY !== 1 || veilSite.scaleZ !== 1) throw new Error('滨海光控材料馆地块不匹配');
  const veil = createVeilActivity();
  scene.add(veil.group);
  const atlasSite = districts.records.find((record) => record.type === 'atlasTower');
  if (!atlasSite || atlasSite.x !== ATLAS_TOWER.x || atlasSite.z !== ATLAS_TOWER.z || atlasSite.rotation !== Math.PI ||
      atlasSite.scaleX !== 1 || atlasSite.scaleY !== 1 || atlasSite.scaleZ !== 1) throw new Error('滨海数字孪生中心地块不匹配');
  const atlas = createAtlasActivity();
  scene.add(atlas.group);
  const shellSite = districts.records.find((record) => record.type === 'shellStation');
  if (!shellSite || shellSite.x !== SHELL_STATION.x || shellSite.z !== SHELL_STATION.z || shellSite.rotation !== Math.PI ||
      shellSite.scaleX !== 1 || shellSite.scaleY !== 1 || shellSite.scaleZ !== 1) throw new Error('滨海储物更衣站地块不匹配');
  const shell = createShellActivity();
  scene.add(shell.group);
  const aeroSite = districts.records.find((record) => record.type === 'aeroStation');
  if (!aeroSite || aeroSite.x !== AERO_STATION.x || aeroSite.z !== AERO_STATION.z || aeroSite.rotation !== Math.PI ||
      aeroSite.scaleX !== 1 || aeroSite.scaleY !== 1 || aeroSite.scaleZ !== 1) throw new Error('滨海风环境观测站地块不匹配');
  const aero = createAeroActivity();
  scene.add(aero.group);
  const rinseSite = districts.records.find((record) => record.type === 'rinseLaundry');
  if (!rinseSite || rinseSite.x !== RINSE_LAUNDRY.x || rinseSite.z !== RINSE_LAUNDRY.z || rinseSite.rotation !== Math.PI ||
      rinseSite.scaleX !== 1 || rinseSite.scaleY !== 1 || rinseSite.scaleZ !== 1) throw new Error('滨海共享洗衣坊地块不匹配');
  const rinse = createRinseActivity();
  scene.add(rinse.group);
  const courtSite = districts.records.find((record) => record.type === 'courtResidence');
  if (!courtSite || courtSite.x !== COURT_RESIDENCE.x || courtSite.z !== COURT_RESIDENCE.z || courtSite.rotation !== Math.PI ||
      courtSite.scaleX !== 1 || courtSite.scaleY !== 1 || courtSite.scaleZ !== 1) throw new Error('滨海邻里公寓地块不匹配');
  const court = createCourtActivity();
  scene.add(court.group);
  const mosaicSite = districts.records.find((record) => record.type === 'mosaicMarket');
  if (!mosaicSite || mosaicSite.x !== MOSAIC_MARKET.x || mosaicSite.z !== MOSAIC_MARKET.z || mosaicSite.rotation !== Math.PI ||
      mosaicSite.scaleX !== 1 || mosaicSite.scaleY !== 1 || mosaicSite.scaleZ !== 1) throw new Error('滨海生鲜铺地块不匹配');
  const mosaic = createMosaicActivity();
  scene.add(mosaic.group);
  const zenithSite = districts.records.find((record) => record.type === 'zenithPlanetarium');
  if (!zenithSite || zenithSite.x !== ZENITH_PLANETARIUM.x || zenithSite.z !== ZENITH_PLANETARIUM.z || zenithSite.rotation !== Math.PI ||
      zenithSite.scaleX !== 1 || zenithSite.scaleY !== 1 || zenithSite.scaleZ !== 1) throw new Error('滨海星空馆地块不匹配');
  const zenith = createZenithActivity();
  scene.add(zenith.group);
  const verdeSite = districts.records.find((record) => record.type === 'verdeNursery');
  if (!verdeSite || verdeSite.x !== VERDE_NURSERY.x || verdeSite.z !== VERDE_NURSERY.z || verdeSite.rotation !== Math.PI ||
      verdeSite.scaleX !== 1 || verdeSite.scaleY !== 1 || verdeSite.scaleZ !== 1) throw new Error('滨海育苗室地块不匹配');
  const verde = createVerdeActivity();
  scene.add(verde.group);
  const hoverSite = districts.records.find((record) => record.type === 'hoverDelivery');
  if (!hoverSite || hoverSite.x !== HOVER_DELIVERY.x || hoverSite.z !== HOVER_DELIVERY.z || hoverSite.rotation !== Math.PI ||
      hoverSite.scaleX !== 1 || hoverSite.scaleY !== 1 || hoverSite.scaleZ !== 1) throw new Error('城市配送展示站地块不匹配');
  const hover = createHoverActivity();
  scene.add(hover.group);
  const grainSite = districts.records.find((record) => record.type === 'grainCanteen');
  if (!grainSite || grainSite.x !== GRAIN_CANTEEN.x || grainSite.z !== GRAIN_CANTEEN.z || grainSite.rotation !== Math.PI ||
      grainSite.scaleX !== 1 || grainSite.scaleY !== 1 || grainSite.scaleZ !== 1) throw new Error('社区食堂地块不匹配');
  const grain = createGrainActivity();
  scene.add(grain.group);
  const voltSite = districts.records.find((record) => record.type === 'voltCenter');
  if (!voltSite || voltSite.x !== VOLT_CENTER.x || voltSite.z !== VOLT_CENTER.z || voltSite.rotation !== Math.PI ||
      voltSite.scaleX !== 1 || voltSite.scaleY !== 1 || voltSite.scaleZ !== 1) throw new Error('城市低空出行中心地块不匹配');
  const volt = createVoltActivity();
  scene.add(volt.group);
  const lumeSite = districts.records.find((record) => record.type === 'lumeSalon');
  if (!lumeSite || lumeSite.x !== LUME_SALON.x || lumeSite.z !== LUME_SALON.z || lumeSite.rotation !== Math.PI ||
      lumeSite.scaleX !== 1 || lumeSite.scaleY !== 1 || lumeSite.scaleZ !== 1) throw new Error('理发工作室地块不匹配');
  const lume = createLumeActivity();
  scene.add(lume.group);
  const irisSite = districts.records.find((record) => record.type === 'irisOptics');
  if (!irisSite || irisSite.x !== IRIS_OPTICS.x || irisSite.z !== IRIS_OPTICS.z || irisSite.rotation !== Math.PI ||
      irisSite.scaleX !== 1 || irisSite.scaleY !== 1 || irisSite.scaleZ !== 1) throw new Error('社区眼镜店地块不匹配');
  const iris = createIrisActivity();
  scene.add(iris.group);
  const circuitSite = districts.records.find((record) => record.type === 'circuitWorkshop');
  if (!circuitSite || circuitSite.x !== CIRCUIT_WORKSHOP.x || circuitSite.z !== CIRCUIT_WORKSHOP.z || circuitSite.rotation !== Math.PI ||
      circuitSite.scaleX !== 1 || circuitSite.scaleY !== 1 || circuitSite.scaleZ !== 1) throw new Error('电子工作室地块不匹配');
  const circuit = createCircuitActivity();
  scene.add(circuit.group);
  const formSite = districts.records.find((record) => record.type === 'formStudio');
  if (!formSite || formSite.x !== FORM_STUDIO.x || formSite.z !== FORM_STUDIO.z || formSite.rotation !== Math.PI ||
      formSite.scaleX !== 1 || formSite.scaleY !== 1 || formSite.scaleZ !== 1) throw new Error('增材制造工作室地块不匹配');
  const form = createFormActivity();
  scene.add(form.group);
  const relaySite = districts.records.find((record) => record.type === 'relayCenter');
  if (!relaySite || relaySite.x !== RELAY_CENTER.x || relaySite.z !== RELAY_CENTER.z || relaySite.rotation !== Math.PI ||
      relaySite.scaleX !== 1 || relaySite.scaleY !== 1 || relaySite.scaleZ !== 1) throw new Error('城市通信中心地块不匹配');
  const relay = createRelayActivity();
  scene.add(relay.group);
  const coreSite = districts.records.find((record) => record.type === 'coreCenter');
  if (!coreSite || coreSite.x !== CORE_CENTER.x || coreSite.z !== CORE_CENTER.z || coreSite.rotation !== Math.PI ||
      coreSite.scaleX !== 1 || coreSite.scaleY !== 1 || coreSite.scaleZ !== 1) throw new Error('城市算力中心地块不匹配');
  const core = createCoreActivity();
  scene.add(core.group);
  const gridSite = districts.records.find((record) => record.type === 'gridStation');
  if (!gridSite || gridSite.x !== GRID_STATION.x || gridSite.z !== GRID_STATION.z || gridSite.rotation !== Math.PI ||
      gridSite.scaleX !== 1 || gridSite.scaleY !== 1 || gridSite.scaleZ !== 1) throw new Error('城市能源调度站地块不匹配');
  const grid = createGridActivity();
  scene.add(grid.group);
  const switchSite = districts.records.find((record) => record.type === 'switchPavilion');
  if (!switchSite || switchSite.x !== SWITCH_PAVILION.x || switchSite.z !== SWITCH_PAVILION.z || switchSite.rotation !== Math.PI ||
      switchSite.scaleX !== 1 || switchSite.scaleY !== 1 || switchSite.scaleZ !== 1) throw new Error('城市轨道体验馆地块不匹配');
  const railExhibit = createSwitchActivity();
  scene.add(railExhibit.group);
  const accessSite = districts.records.find((record) => record.type === 'accessCenter');
  if (!accessSite || accessSite.x !== ACCESS_CENTER.x || accessSite.z !== ACCESS_CENTER.z || accessSite.rotation !== Math.PI ||
      accessSite.scaleX !== 1 || accessSite.scaleY !== 1 || accessSite.scaleZ !== 1) throw new Error('无障碍导览中心地块不匹配');
  const access = createAccessActivity();
  scene.add(access.group);
  const pluviaSite = districts.records.find((record) => record.type === 'pluviaCenter');
  if (!pluviaSite || pluviaSite.x !== PLUVIA_CENTER.x || pluviaSite.z !== PLUVIA_CENTER.z || pluviaSite.rotation !== Math.PI ||
      pluviaSite.scaleX !== 1 || pluviaSite.scaleY !== 1 || pluviaSite.scaleZ !== 1) throw new Error('城市防涝体验馆地块不匹配');
  const pluvia = createPluviaActivity();
  scene.add(pluvia.group);
  obstacles.push(pluvia.waterObstacle);
  const courtX = (BASKETBALL_COURT.minX + BASKETBALL_COURT.maxX) / 2, courtZ = (BASKETBALL_COURT.minZ + BASKETBALL_COURT.maxZ) / 2;
  const basketball = createBasketballActivity(courtX, courtZ);
  scene.add(basketball.group);
  const artX = (LIGHT_ART_CENTER.minX + LIGHT_ART_CENTER.maxX) / 2, artZ = (LIGHT_ART_CENTER.minZ + LIGHT_ART_CENTER.maxZ) / 2;
  const lightArt = createLightArtInstallation(artX, artZ);
  scene.add(lightArt.group);
  const arcadeX = (NEON_ARCADE.minX + NEON_ARCADE.maxX) / 2, arcadeZ = (NEON_ARCADE.minZ + NEON_ARCADE.maxZ) / 2;
  const arcade = createArcadeActivity(arcadeX, arcadeZ);
  scene.add(arcade.group);
  const showroomX = (NEXUS_SHOWROOM.minX + NEXUS_SHOWROOM.maxX) / 2, showroomZ = (NEXUS_SHOWROOM.minZ + NEXUS_SHOWROOM.maxZ) / 2;
  const showroom = createShowroomActivity(showroomX, showroomZ);
  scene.add(showroom.group);
  if (!districts.records.some((record) => record.type === 'prismLab' && record.x === PRISM_LAB.x && record.z === PRISM_LAB.z)) {
    throw new Error('城市缺少 PRISM 城市科技中心');
  }
  const prism = createPrismActivity();
  scene.add(prism.group);
  if (!districts.records.some((record) => record.type === 'helioEnergy' && record.x === HELIO_ENERGY.x && record.z === HELIO_ENERGY.z)) {
    throw new Error('城市缺少 HELIO 城市能源体验中心');
  }
  const helio = createHelioActivity();
  scene.add(helio.group);
  if (!districts.records.some((record) => record.type === 'atelierStudio' && record.x === ATELIER_STUDIO.x && record.z === ATELIER_STUDIO.z)) {
    throw new Error('城市缺少 ATELIER 城市影像工坊');
  }
  const atelier = createAtelierActivity();
  scene.add(atelier.group);
  const fitnessX = (PULSE_FITNESS.minX + PULSE_FITNESS.maxX) / 2, fitnessZ = (PULSE_FITNESS.minZ + PULSE_FITNESS.maxZ) / 2;
  const fitness = createFitnessBag(fitnessX, fitnessZ);
  scene.add(fitness.group);
  const transitStops = createTransitStops(scene, obstacles, districts.records);
  const stopShelters = transitStops.stops.map((stop) => ({ minX: stop.x - 0.92, maxX: stop.x + 0.92, minZ: stop.z - 2.36, maxZ: stop.z + 2.36, flightMaxY: 2.86 }));
  const shelterIndex = createSpatialIndex(centralShelters.concat(districtShelters(districts.records), stopShelters));
  let pedestrians;
  const weather = createCityWeather(scene, (x, z, radius) => shelterIndex(x, z, radius).concat(pedestrians.umbrellaShelters(x, z, radius)));
  const trainCollider = station.train.colliders[0];
  const railTerminals = createRailTerminals(scene, obstacles, Math.max(Math.abs(trainCollider.minX), Math.abs(trainCollider.maxX)));
  const signalExclusions = districts.records.filter((record) => record.pad).map(({ pad }) => ({
    minX: pad.x - pad.width / 2, maxX: pad.x + pad.width / 2,
    minZ: pad.z - pad.depth / 2, maxZ: pad.z + pad.depth / 2,
  }));
  const signals = createTrafficSignals(scene, obstacles, signalExclusions);
  const updateStreetCorners = createStreetCorners(scene, obstacles, transitStops.stops);
  const updateStreetLighting = createStreetLighting(scene, obstacles);
  const updateShopLighting = createShopLighting(scene, districts.records);
  // All other streetlights are placed at y=0; raised models carry their own height.
  for (const box of obstacles) if (box.kind === 'streetlight' && box.cameraMaxY === undefined) box.cameraMaxY = STREET_LAMP_HEIGHT;
  const traffic = createTraffic(scene, obstacles, { limit: EXTENT - 1, coastX: COAST_X });
  const trafficDrivers = createTrafficDrivers(scene, traffic.vehicles);
  const fixed = createSpatialIndex(obstacles.filter((item) => item.kind !== 'vehicle'));
  const nearbyFlightObstacles = createSpatialIndex(districts.flightParents);
  const fixedLayerObstacles = createLayerSpatialIndex([...districts.layerObstacles, ...stadiumConcourse.layerObstacles, ...signals.layerObstacles, ...NOVA_LAYER_OBSTACLES, ...HUB_LAYER_OBSTACLES, ...CIVIC_LAYER_OBSTACLES, ...RIBBON_LAYER_OBSTACLES, ...VECTOR_LAYER_OBSTACLES, ...AETHER_LAYER_OBSTACLES, ...NORTH_LAYER_OBSTACLES, ...ONE_LAYER_OBSTACLES, ...HORIZON_LAYER_OBSTACLES, ...ORBIT_LAYER_OBSTACLES, ...GREENWAY_LAYER_OBSTACLES, ...CANOPY_LAYER_OBSTACLES, ...AURORA_LAYER_OBSTACLES]);
  const nearbyLayerObstacles = (x, z, minY, maxY) => {
    const nearby = fixedLayerObstacles(x, z, minY, maxY);
    if (Math.abs(x - TOWER_X) <= 24 && Math.abs(z - TOWER_Z) <= 24) nearby.push(...TOWER_LAYER_OBSTACLES, ...towerLift.layerObstacles());
    if (Math.abs(x - ONE_LUMEN.x) <= 24 && Math.abs(z - ONE_LUMEN.z) <= 24) nearby.push(...oneLift.layerObstacles());
    if (Math.abs(x - NORTH_HOUSE.x) <= 24 && Math.abs(z - NORTH_HOUSE.z) <= 24) nearby.push(...northLift.layerObstacles());
    if (Math.abs(x - hotelX) <= 24 && Math.abs(z - hotelZ) <= 24) nearby.push(...hotelLift.layerObstacles());
    if (Math.abs(x - CENTRAL_BUSINESS_OFFICE.x) <= 24 && Math.abs(z - CENTRAL_BUSINESS_OFFICE.z) <= 24) nearby.push(...BUSINESS_LAYER_OBSTACLES, ...businessLift.layerObstacles());
    return nearby;
  };
  const vehicles = obstacles.filter((item) => item.kind === 'vehicle');
  const nearbyObstacles = (x, z) => fixed(x, z).concat(vehicles);
  const warehouseSurfaces = districts.records
    .filter((record) => record.type === 'westFreightWarehouse' || record.type === 'westColdWarehouse')
    .map((record) => {
      const cos = Math.cos(record.rotation), sin = Math.sin(record.rotation);
      return { record, cos, sin, extentX: 13 * (Math.abs(cos) * record.scaleX + Math.abs(sin) * record.scaleZ), extentZ: 13 * (Math.abs(sin) * record.scaleX + Math.abs(cos) * record.scaleZ) };
    });
  function groundHeight(x, z) {
    const terminalHeight = railTerminals.groundHeight(x, z);
    if (terminalHeight !== null) return terminalHeight;
    const crossing = railCrossingHeight(x, z);
    if (crossing !== null) return crossing;
    if (isArterial(x, z)) return 0.17;
    const pavilionHeight = ecoPavilionGround(x - (ECO_PAVILION.minX + ECO_PAVILION.maxX) / 2, z - (ECO_PAVILION.minZ + ECO_PAVILION.maxZ) / 2);
    if (pavilionHeight !== null) return pavilionHeight;
    const parkingHeight = terracedParkingGround(x - (TERRACED_PARKING.minX + TERRACED_PARKING.maxX) / 2, z - (TERRACED_PARKING.minZ + TERRACED_PARKING.maxZ) / 2);
    if (parkingHeight !== null) return parkingHeight;
    const forumHeight = skyForumGround(x - (SKY_FORUM.minX + SKY_FORUM.maxX) / 2, z - (SKY_FORUM.minZ + SKY_FORUM.maxZ) / 2);
    if (forumHeight !== null) return forumHeight;
    const pavilionX = (FUTURE_PAVILION.minX + FUTURE_PAVILION.maxX) / 2, pavilionZ = (FUTURE_PAVILION.minZ + FUTURE_PAVILION.maxZ) / 2;
    const futureGround = futurePavilionSurface(x - pavilionX, z - pavilionZ, 0);
    if (futureGround !== null) return futureGround;
    const artGround = lightArtSurface(x - artX, z - artZ, 0);
    if (artGround !== null) return artGround;
    if (hotelLayeredArea(x - hotelX, z - hotelZ)) return HOTEL_LOBBY_HEIGHT;
    const mobilityHeight = mobilityCenterGround(x - (MOBILITY_CENTER.minX + MOBILITY_CENTER.maxX) / 2, z - (MOBILITY_CENTER.minZ + MOBILITY_CENTER.maxZ) / 2);
    if (mobilityHeight !== null) return mobilityHeight;
    const stadiumHeight = stadiumPitchGround(x - stadium.x, z - stadium.z);
    if (stadiumHeight !== null) return stadiumHeight;
    const courtHeight = basketballCourtGround(x - courtX, z - courtZ);
    if (courtHeight !== null) return courtHeight;
    for (const { record, cos, sin, extentX, extentZ } of warehouseSurfaces) {
      const dx = x - record.x, dz = z - record.z;
      if (Math.abs(dx) > extentX || Math.abs(dz) > extentZ) continue;
      const localX = (cos * dx - sin * dz) / record.scaleX, localZ = (sin * dx + cos * dz) / record.scaleZ;
      if (Math.abs(localX) > 13 || Math.abs(localZ) > 13) continue;
      // Match the shared warehouse floor, raised loading pads and surrounding yard.
      if (Math.abs(localX) <= 11.4 && localZ >= -12.3 && localZ <= -0.1) return 0.08 * record.scaleY;
      if (Math.abs(Math.abs(localX) - 6.2) <= 2.8 && localZ >= 0.15 && localZ <= 2.75) return 0.135 * record.scaleY;
      return 0.03 * record.scaleY;
    }
    if (insideArea(WATERFRONT, x, z) && x >= WATERFRONT.minX + roadWidth(WATERFRONT.minX) / 2 + 0.3) return 0.08;
    if (Math.abs(x - (SKYLINE.minX + SKYLINE.maxX) / 2) < 39 && Math.abs(z - (SKYLINE.minZ + SKYLINE.maxZ) / 2) < 39) return 0.08;
    if (Math.abs(x - ((AIRPORT.minX + AIRPORT.maxX) / 2 - 120)) <= 33 && Math.abs(z - ((AIRPORT.minZ + AIRPORT.maxZ) / 2 - 19)) <= 23) return 0.08;
    if (x >= (AIRPORT.minX + AIRPORT.maxX) / 2 - 125 && x <= (AIRPORT.minX + AIRPORT.maxX) / 2 - 105 && z >= (AIRPORT.minZ + AIRPORT.maxZ) / 2 - 52 && z <= (AIRPORT.minZ + AIRPORT.maxZ) / 2 - 40) return 0.05;
    const stationLocalX = x - stationX, stationLocalZ = z - stationZ;
    if (stationLocalX > -85 && stationLocalX < 82 && stationLocalZ > -40 && stationLocalZ < 37) {
      if (Math.abs(stationLocalX) < 80 && stationLocalZ >= -32.36 && stationLocalZ <= -28.55) return 0.16 + (-28.55 - stationLocalZ) * 1.34 / 3.81;
      if ((Math.abs(stationLocalX) < 30 && stationLocalZ > -5.8 && stationLocalZ < 13.8) || (Math.abs(stationLocalX) < 80 && stationLocalZ > -28.55 && stationLocalZ < -6.05)) return 0.16;
      if (Math.abs(stationLocalX) < 10 && stationLocalZ > 18 && stationLocalZ < 37) return 0.1025;
      if (stationLocalZ > -37.2 && stationLocalZ < -30.8) {
        if (Math.abs(Math.abs(stationLocalZ + 34) - 0.7175) < 0.05) return 0.33;
        const nearestSleeper = -84 + Math.round((stationLocalX + 84) / 1.2) * 1.2;
        if (Math.abs(stationLocalX - nearestSleeper) < 0.14 && Math.abs(stationLocalZ + 34) < 1.5) return 0.215;
        return 0.125;
      }
      return 0.08;
    }
    const railway = railGroundHeight(x, z);
    if (railway !== null) return railway;
    if (insideArea(CITY_GARDEN, x, z)) return cityGardenGround(x - gardenX, z - gardenZ);
    if (insideArea(RESERVE, x, z)) {
      const height = reserveHeight(x - reserveX, z - reserveZ);
      if (height !== null) return height;
    }
    const bridgeHeight = bridgeGroundHeight(x, z);
    if (bridgeHeight !== null) return bridgeHeight;
    const bayHeight = bayGroundHeight(x, z);
    if (bayHeight !== null) return bayHeight;
    if (isRiver(x, z)) return null;
    if (x > COAST_X) {
      const pierCenter = (PIER.minZ + PIER.maxZ) / 2;
      const halfWidth = x < PIER.maxX - 15 ? 6 : (PIER.maxZ - PIER.minZ) / 2;
      if (x >= PIER.maxX || Math.abs(z - pierCenter) >= halfWidth) return null;
      return 0.16;
    }
    return 0;
  }
  const pavilionX = (FUTURE_PAVILION.minX + FUTURE_PAVILION.maxX) / 2, pavilionZ = (FUTURE_PAVILION.minZ + FUTURE_PAVILION.maxZ) / 2;
  const isPavilionArea = (x, z) => Math.abs(x - pavilionX) <= 11.1 && Math.abs(z - pavilionZ) <= 11.1;
  const isArtArea = (x, z) => Math.abs(x - artX) <= 11.1 && Math.abs(z - artZ) <= 11.1;
  const libraryX = (LIBRARY.minX + LIBRARY.maxX) / 2, libraryZ = (LIBRARY.minZ + LIBRARY.maxZ) / 2;
  const library = createLibraryLoan(libraryX, libraryZ);
  scene.add(library.group);
  const isLibraryArea = (x, z) => libraryLayeredArea(libraryX - x, libraryZ - z);
  const parcelX = (PARCEL_CENTER.minX + PARCEL_CENTER.maxX) / 2, parcelZ = (PARCEL_CENTER.minZ + PARCEL_CENTER.maxZ) / 2;
  const isParcelArea = (x, z) => parcelLayeredArea(x - parcelX, z - parcelZ);
  const resonanceX = (RESONANCE_HALL.minX + RESONANCE_HALL.maxX) / 2, resonanceZ = (RESONANCE_HALL.minZ + RESONANCE_HALL.maxZ) / 2;
  const isResonanceArea = (x, z) => resonanceLayeredArea(x - resonanceX, z - resonanceZ);
  const dinerX = (NIGHT_DINER.minX + NIGHT_DINER.maxX) / 2, dinerZ = (NIGHT_DINER.minZ + NIGHT_DINER.maxZ) / 2;
  const isDinerArea = (x, z) => dinerLayeredArea(x - dinerX, z - dinerZ);
  const isArcadeArea = (x, z) => arcadeLayeredArea(x - arcadeX, z - arcadeZ);
  const isShowroomArea = (x, z) => showroomLayeredArea(x - showroomX, z - showroomZ);
  const isPrismArea = (x, z) => prismLayeredArea(x - PRISM_LAB.x, z - PRISM_LAB.z);
  const isWestMaterialArea = (x, z) => prismLayeredArea(WEST_MATERIAL_LAB.x - x, WEST_MATERIAL_LAB.z - z);
  const isHelioArea = (x, z) => helioLayeredArea(x - HELIO_ENERGY.x, z - HELIO_ENERGY.z);
  const isAtelierArea = (x, z) => atelierArea(x - ATELIER_STUDIO.x, z - ATELIER_STUDIO.z);
  const innovationX = (INNOVATION_CENTER.minX + INNOVATION_CENTER.maxX) / 2, innovationZ = (INNOVATION_CENTER.minZ + INNOVATION_CENTER.maxZ) / 2;
  const isInnovationArea = (x, z) => innovationLayeredArea(x - innovationX, z - innovationZ);
  const isBusinessArea = (x, z) => businessOfficeLayeredArea(CENTRAL_BUSINESS_OFFICE.x - x, CENTRAL_BUSINESS_OFFICE.z - z);
  const isNovaArea = (x, z) => novaLobbyArea(x - NOVA_LOBBY.x, z - NOVA_LOBBY.z);
  const isCityHub = (x, z) => cityHubArea(CITY_HUB.x - x, CITY_HUB.z - z);
  const isCivicGallery = (x, z) => civicGalleryArea(x - CIVIC_GALLERY.x, z - CIVIC_GALLERY.z);
  const isRibbonStudio = (x, z) => ribbonStudioArea(RIBBON_STUDIO.x - x, RIBBON_STUDIO.z - z);
  const isVectorLab = (x, z) => vectorLabArea(x - VECTOR_LAB.x, z - VECTOR_LAB.z);
  const isAetherMarket = (x, z) => aetherMarketArea(AETHER_MARKET.x - x, AETHER_MARKET.z - z);
  const isNorthHouse = (x, z) => northHouseArea(x - NORTH_HOUSE.x, z - NORTH_HOUSE.z);
  const isOneLumen = (x, z) => oneLumenArea(ONE_LUMEN.x - x, ONE_LUMEN.z - z);
  const isHorizonFlorist = (x, z) => horizonFloristArea(x - HORIZON_FLORIST.x, z - HORIZON_FLORIST.z);
  const isOrbitSound = (x, z) => orbitSoundArea(ORBIT_SOUND.x - x, ORBIT_SOUND.z - z);
  const isGreenwayLab = (x, z) => greenwayLabArea(GREENWAY_LAB.x - x, GREENWAY_LAB.z - z);
  const isCanopyBooks = (x, z) => canopyBooksArea(x - CANOPY_BOOKS.x, z - CANOPY_BOOKS.z);
  const isAuroraCafe = (x, z) => auroraCafeArea(x - AURORA_CAFE.x, z - AURORA_CAFE.z);
  const tideSites = districts.records.filter((record) => record.type?.startsWith('tide'));
  const tideSiteAt = (x, z) => insideArea(TIDE_QUARTER, x, z) && tideSites.find((record) => tideQuarterLayeredArea(record.x - x, record.z - z));
  const ordinaryHotels = districts.records.filter((record) => record.type?.startsWith('hotel')).map((record) => ({
    minX: record.obstacle.minX - PLAYER_RADIUS, maxX: record.obstacle.maxX + PLAYER_RADIUS,
    minZ: record.obstacle.minZ - PLAYER_RADIUS, maxZ: record.obstacle.maxZ + PLAYER_RADIUS, record,
  }));
  const nearbyOrdinaryHotels = createSpatialIndex(ordinaryHotels);
  const ordinaryHotelAt = (x, z) => nearbyOrdinaryHotels(x, z, 0).find((site) => x >= site.minX && x <= site.maxX && z >= site.minZ && z <= site.maxZ)?.record;
  const ordinaryApartments = districts.records.filter((record) => ['residential', 'residentialGarden', 'residentialRiver', 'residentialRiverCoastal'].includes(record.type)).map((record) => ({
    minX: record.obstacle.minX - PLAYER_RADIUS, maxX: record.obstacle.maxX + PLAYER_RADIUS,
    minZ: record.obstacle.minZ - PLAYER_RADIUS, maxZ: record.obstacle.maxZ + PLAYER_RADIUS, record,
  }));
  const nearbyOrdinaryApartments = createSpatialIndex(ordinaryApartments);
  const ordinaryApartmentAt = (x, z) => nearbyOrdinaryApartments(x, z, 0).find((site) => x >= site.minX && x <= site.maxX && z >= site.minZ && z <= site.maxZ)?.record;
  const isHotelArea = (x, z) => hotelLayeredArea(x - hotelX, z - hotelZ);
  const isTowerArea = (x, z) => centralTowerLayeredArea(x - TOWER_X, z - TOWER_Z);
  const isStadiumConcourse = (x, z) => stadiumConcourseArea(x - stadium.x, z - stadium.z);
  const isMarketOffice = (x, z) => marketOfficeLayeredArea(x - marketX, z - marketZ);
  const isNeighborhoodShop = (x, z) => shopVolumes.some((volume) => x >= volume.minX - PLAYER_RADIUS && x <= volume.maxX + PLAYER_RADIUS && z >= volume.minZ - PLAYER_RADIUS && z <= volume.maxZ + PLAYER_RADIUS);
  const isAquaRoof = (roof, x, z) => x >= roof.minX - PLAYER_RADIUS && x <= roof.maxX + PLAYER_RADIUS && z >= roof.minZ - PLAYER_RADIUS && z <= roof.maxZ + PLAYER_RADIUS;
  const isAquaArea = (x, z) => AQUA_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isNestArea = (x, z) => nestArea(x - NEST_HOME.x, z - NEST_HOME.z);
  const isLoopArea = (x, z) => LOOP_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isHarborArea = (x, z) => HARBOR_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isDriftArea = (x, z) => DRIFT_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isCoveArea = (x, z) => COVE_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isSignalArea = (x, z) => SIGNAL_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isViaArea = (x, z) => VIA_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isVeilArea = (x, z) => VEIL_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isAtlasArea = (x, z) => Math.abs(x - ATLAS_TOWER.x) <= 10 + PLAYER_RADIUS && Math.abs(z - ATLAS_TOWER.z) <= 10 + PLAYER_RADIUS;
  const isShellArea = (x, z) => SHELL_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isAeroArea = (x, z) => AERO_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isRinseArea = (x, z) => RINSE_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isMosaicArea = (x, z) => MOSAIC_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isZenithArea = (x, z) => ZENITH_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isVerdeArea = (x, z) => VERDE_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isHoverArea = (x, z) => Math.abs(x - HOVER_DELIVERY.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - HOVER_DELIVERY.z) <= 10.5 + PLAYER_RADIUS;
  const isRelayArea = (x, z) => Math.abs(x - RELAY_CENTER.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - RELAY_CENTER.z) <= 10.5 + PLAYER_RADIUS;
  const isCoreArea = (x, z) => Math.abs(x - CORE_CENTER.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - CORE_CENTER.z) <= 10.5 + PLAYER_RADIUS;
  const isPharmacyArea = (x, z) => Math.abs(x - PHARMACY.x) <= 9.3 + PLAYER_RADIUS && Math.abs(z - PHARMACY.z) <= 10.6 + PLAYER_RADIUS;
  const isWorkspaceArea = (x, z) => Math.abs(x - WORKSPACE_OFFICE.x) <= 9.4 + PLAYER_RADIUS && Math.abs(z - WORKSPACE_OFFICE.z) <= 10.6 + PLAYER_RADIUS;
  const isNorthlineArea = (x, z) => Math.abs(x - NORTHLINE_OFFICE.x) <= 9.4 + PLAYER_RADIUS && Math.abs(z - NORTHLINE_OFFICE.z) <= 10.6 + PLAYER_RADIUS;
  const isMarketHallArea = (x, z) => Math.abs(x - MARKET_HALL.x) <= 12.1 + PLAYER_RADIUS && Math.abs(z - MARKET_HALL.z) <= 10.6 + PLAYER_RADIUS;
  const isPluviaArea = (x, z) => Math.abs(x - PLUVIA_CENTER.x) <= 9.3 + PLAYER_RADIUS && Math.abs(z - PLUVIA_CENTER.z) <= 10.6 + PLAYER_RADIUS;
  const isAccessArea = (x, z) => Math.abs(x - ACCESS_CENTER.x) <= 9.3 + PLAYER_RADIUS && Math.abs(z - ACCESS_CENTER.z) <= 10.6 + PLAYER_RADIUS;
  const isSwitchArea = (x, z) => Math.abs(x - SWITCH_PAVILION.x) <= 9.4 + PLAYER_RADIUS && Math.abs(z - SWITCH_PAVILION.z) <= 10.6 + PLAYER_RADIUS;
  const isGridArea = (x, z) => Math.abs(x - GRID_STATION.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - GRID_STATION.z) <= 11.65 + PLAYER_RADIUS;
  const isFormArea = (x, z) => Math.abs(x - FORM_STUDIO.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - FORM_STUDIO.z) <= 10.5 + PLAYER_RADIUS;
  const isCircuitArea = (x, z) => Math.abs(x - CIRCUIT_WORKSHOP.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - CIRCUIT_WORKSHOP.z) <= 10.5 + PLAYER_RADIUS;
  const isIrisArea = (x, z) => Math.abs(x - IRIS_OPTICS.x) <= 8.5 + PLAYER_RADIUS && Math.abs(z - IRIS_OPTICS.z) <= 9.7 + PLAYER_RADIUS;
  const isLumeArea = (x, z) => Math.abs(x - LUME_SALON.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - LUME_SALON.z) <= 10.5 + PLAYER_RADIUS;
  const isVoltArea = (x, z) => Math.abs(x - VOLT_CENTER.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - VOLT_CENTER.z) <= 10.5 + PLAYER_RADIUS;
  const isGrainArea = (x, z) => Math.abs(x - GRAIN_CANTEEN.x) <= 9.6 + PLAYER_RADIUS && Math.abs(z - GRAIN_CANTEEN.z) <= 10.5 + PLAYER_RADIUS;
  const isCourtArea = (x, z) => Math.abs(x - COURT_RESIDENCE.x) <= 9.2 + PLAYER_RADIUS && Math.abs(z - COURT_RESIDENCE.z) <= 9.2 + PLAYER_RADIUS;
  const isSpokeArea = (x, z) => SPOKE_ROOFS.some((roof) => isAquaRoof(roof, x, z));
  const isWeaveArea = (x, z) => Math.abs(x - WEAVE_WORKSHOP.x) <= 10 + PLAYER_RADIUS && Math.abs(z - WEAVE_WORKSHOP.z) <= 10 + PLAYER_RADIUS;
  const isBayStation = (x, z) => x >= bay.roof.minX - PLAYER_RADIUS && x <= bay.roof.maxX + PLAYER_RADIUS && z >= bay.roof.minZ - PLAYER_RADIUS && z <= bay.roof.maxZ + PLAYER_RADIUS;
  const isBayCoastCenter = (x, z) => x >= bayCoastCenter.roof.minX - PLAYER_RADIUS && x <= bayCoastCenter.roof.maxX + PLAYER_RADIUS && z >= bayCoastCenter.roof.minZ - PLAYER_RADIUS && z <= bayCoastCenter.roof.maxZ + PLAYER_RADIUS;
  const isBayUrbanRoof = (roof, x, z) => x >= roof.minX - PLAYER_RADIUS && x <= roof.maxX + PLAYER_RADIUS && z >= roof.minZ - PLAYER_RADIUS && z <= roof.maxZ + PLAYER_RADIUS;
  const isBayUrban = (x, z) => bayUrban.roofs.some((roof) => isBayUrbanRoof(roof, x, z));
  const isLayeredArea = (x, z) => isWorkspaceArea(x, z) || isPharmacyArea(x, z) || isPluviaArea(x, z) || isAccessArea(x, z) || isSwitchArea(x, z) || isGridArea(x, z) || isCoreArea(x, z) || isRelayArea(x, z) || isFormArea(x, z) || isCircuitArea(x, z) || isIrisArea(x, z) || isLumeArea(x, z) || isVoltArea(x, z) || isGrainArea(x, z) || isHoverArea(x, z) || isVerdeArea(x, z) || isZenithArea(x, z) || isMosaicArea(x, z) || isCourtArea(x, z) || isRinseArea(x, z) || isAeroArea(x, z) || isShellArea(x, z) || isAtlasArea(x, z) || isVeilArea(x, z) || isViaArea(x, z) || isSpokeArea(x, z) || isWeaveArea(x, z) || isHarborArea(x, z) || isDriftArea(x, z) || isCoveArea(x, z) || isSignalArea(x, z) || isNestArea(x, z) || isWestMaterialArea(x, z) || isBayStation(x, z) || isBayCoastCenter(x, z) || isBayUrban(x, z) || isNeighborhoodShop(x, z) || isAquaArea(x, z) || isMarketOffice(x, z) || isStadiumConcourse(x, z) || isPavilionArea(x, z) || isArtArea(x, z) || isLibraryArea(x, z) || isParcelArea(x, z) || isResonanceArea(x, z) || isDinerArea(x, z) || isArcadeArea(x, z) || isShowroomArea(x, z) || isPrismArea(x, z) || isHelioArea(x, z) || isAtelierArea(x, z) || isInnovationArea(x, z) || isBusinessArea(x, z) || isNovaArea(x, z) || isCityHub(x, z) || isCivicGallery(x, z) || isRibbonStudio(x, z) || isVectorLab(x, z) || isAetherMarket(x, z) || isNorthHouse(x, z) || isOneLumen(x, z) || isHorizonFlorist(x, z) || isOrbitSound(x, z) || isGreenwayLab(x, z) || isCanopyBooks(x, z) || isAuroraCafe(x, z) || Boolean(tideSiteAt(x, z)) || Boolean(ordinaryHotelAt(x, z)) || Boolean(ordinaryApartmentAt(x, z)) || isHotelArea(x, z) || isTowerArea(x, z);
  const walkSurface = (x, z, referenceFeet) => {
    if (isWorkspaceArea(x, z)) return WORKSPACE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isNorthlineArea(x, z)) return NORTHLINE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isMarketHallArea(x, z)) return MARKET_HALL_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isPharmacyArea(x, z)) return PHARMACY_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isPluviaArea(x, z)) return PLUVIA_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isAccessArea(x, z)) return ACCESS_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isSwitchArea(x, z)) return SWITCH_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isGridArea(x, z)) return GRID_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isCoreArea(x, z)) return CORE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isRelayArea(x, z)) return RELAY_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isFormArea(x, z)) return formSurface(FORM_STUDIO.x - x, FORM_STUDIO.z - z, referenceFeet);
    if (isCircuitArea(x, z)) return CIRCUIT_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isIrisArea(x, z)) return IRIS_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isLumeArea(x, z)) return LUME_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isVoltArea(x, z)) return VOLT_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isGrainArea(x, z)) return GRAIN_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isHoverArea(x, z)) return HOVER_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isVerdeArea(x, z)) return VERDE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isZenithArea(x, z)) return ZENITH_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isMosaicArea(x, z)) return MOSAIC_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isCourtArea(x, z)) return courtSurface(COURT_RESIDENCE.x - x, COURT_RESIDENCE.z - z, referenceFeet);
    if (isRinseArea(x, z)) return RINSE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isAeroArea(x, z)) return AERO_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isShellArea(x, z)) return SHELL_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isAtlasArea(x, z)) return atlasSurface(ATLAS_TOWER.x - x, ATLAS_TOWER.z - z, referenceFeet);
    if (isVeilArea(x, z)) return VEIL_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isViaArea(x, z)) return VIA_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isSpokeArea(x, z)) return SPOKE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isWeaveArea(x, z)) return weaveSurface(WEAVE_WORKSHOP.x - x, WEAVE_WORKSHOP.z - z, referenceFeet);
    if (isNestArea(x, z)) return nestSurface(x - NEST_HOME.x, z - NEST_HOME.z, referenceFeet);
    if (isWestMaterialArea(x, z)) return prismWalkSurface(WEST_MATERIAL_LAB.x - x, WEST_MATERIAL_LAB.z - z, referenceFeet);
    if (isBayStation(x, z)) return referenceFeet + 0.2 >= bay.roof.minY ? null : groundHeight(x, z);
    if (isBayCoastCenter(x, z)) return referenceFeet + 0.2 >= bayCoastCenter.roof.minY ? null : groundHeight(x, z);
    if (isBayUrban(x, z)) return bayUrban.roofs.some((roof) => isBayUrbanRoof(roof, x, z) && referenceFeet + 0.2 >= roof.minY) ? null : groundHeight(x, z);
    if (isAquaArea(x, z)) return AQUA_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isLoopArea(x, z)) return LOOP_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isHarborArea(x, z)) return HARBOR_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isDriftArea(x, z)) return DRIFT_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isCoveArea(x, z)) return COVE_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    if (isSignalArea(x, z)) return SIGNAL_ROOFS.some((roof) => isAquaRoof(roof, x, z) && referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= roof.minY) ? null : groundHeight(x, z);
    const tide = tideSiteAt(x, z);
    const ordinaryHotel = ordinaryHotelAt(x, z);
    if (ordinaryHotel) {
      const direction = ordinaryHotel.rotation === 0 ? 1 : -1;
      const localX = (x - ordinaryHotel.x) * direction / ordinaryHotel.scaleX;
      const localZ = (z - ordinaryHotel.z) * direction / ordinaryHotel.scaleZ;
      const floor = ordinaryHotelWalkSurface(ordinaryHotel.type, localX, localZ, referenceFeet / ordinaryHotel.scaleY,
        PLAYER_RADIUS / ordinaryHotel.scaleX, PLAYER_RADIUS / ordinaryHotel.scaleZ);
      return floor === null ? null : groundHeight(x, z);
    }
    const ordinaryApartment = ordinaryApartmentAt(x, z);
    if (ordinaryApartment) {
      const direction = ordinaryApartment.rotation === 0 ? 1 : -1;
      const localX = (x - ordinaryApartment.x) * direction / ordinaryApartment.scaleX;
      const localZ = (z - ordinaryApartment.z) * direction / ordinaryApartment.scaleZ;
      const floor = ordinaryApartmentWalkSurface(localX, localZ, referenceFeet / ordinaryApartment.scaleY,
        PLAYER_RADIUS / ordinaryApartment.scaleX, PLAYER_RADIUS / ordinaryApartment.scaleZ);
      return floor === null ? null : groundHeight(x, z);
    }
    if (isNeighborhoodShop(x, z)) {
      const blocked = shopVolumes.some((volume) => x >= volume.minX - PLAYER_RADIUS && x <= volume.maxX + PLAYER_RADIUS && z >= volume.minZ - PLAYER_RADIUS && z <= volume.maxZ + PLAYER_RADIUS && referenceFeet + 0.2 >= volume.minY);
      return blocked ? null : groundHeight(x, z);
    }
    return isMarketOffice(x, z)
      ? marketOfficeWalkSurface(x - marketX, z - marketZ, referenceFeet)
      : isStadiumConcourse(x, z)
      ? stadiumConcourseSurface(x - stadium.x, z - stadium.z, referenceFeet)
      : isPavilionArea(x, z)
      ? futurePavilionSurface(x - pavilionX, z - pavilionZ, referenceFeet)
      : isArtArea(x, z) ? lightArtSurface(x - artX, z - artZ, referenceFeet)
      : isLibraryArea(x, z) ? libraryWalkSurface(libraryX - x, libraryZ - z, referenceFeet)
      : isParcelArea(x, z) ? parcelWalkSurface(x - parcelX, z - parcelZ, referenceFeet)
      : isResonanceArea(x, z) ? resonanceWalkSurface(x - resonanceX, z - resonanceZ, referenceFeet)
      : isDinerArea(x, z) ? dinerWalkSurface(x - dinerX, z - dinerZ, referenceFeet)
      : isArcadeArea(x, z) ? arcadeWalkSurface(x - arcadeX, z - arcadeZ, referenceFeet)
      : isShowroomArea(x, z) ? showroomWalkSurface(x - showroomX, z - showroomZ, referenceFeet)
      : isPrismArea(x, z) ? prismWalkSurface(x - PRISM_LAB.x, z - PRISM_LAB.z, referenceFeet)
      : isHelioArea(x, z) ? helioWalkSurface(x - HELIO_ENERGY.x, z - HELIO_ENERGY.z, referenceFeet)
      : isAtelierArea(x, z) ? atelierSurface(x - ATELIER_STUDIO.x, z - ATELIER_STUDIO.z, referenceFeet)
      : isInnovationArea(x, z) ? innovationWalkSurface(x - innovationX, z - innovationZ, referenceFeet)
      : isBusinessArea(x, z) ? businessLift.walkSurface(x, z, referenceFeet)
      : isNovaArea(x, z) ? novaLobbySurface(x - NOVA_LOBBY.x, z - NOVA_LOBBY.z, referenceFeet)
      : isCityHub(x, z) ? cityHubSurface(CITY_HUB.x - x, CITY_HUB.z - z, referenceFeet)
      : isCivicGallery(x, z) ? civicGallerySurface(x - CIVIC_GALLERY.x, z - CIVIC_GALLERY.z, referenceFeet)
      : isRibbonStudio(x, z) ? ribbonStudioSurface(RIBBON_STUDIO.x - x, RIBBON_STUDIO.z - z, referenceFeet)
      : isVectorLab(x, z) ? vectorLabSurface(x - VECTOR_LAB.x, z - VECTOR_LAB.z, referenceFeet)
      : isAetherMarket(x, z) ? aetherMarketSurface(AETHER_MARKET.x - x, AETHER_MARKET.z - z, referenceFeet)
      : isNorthHouse(x, z) ? northLift.walkSurface(x, z, referenceFeet)
      : isOneLumen(x, z) ? oneLift.walkSurface(x, z, referenceFeet)
      : isHorizonFlorist(x, z) ? horizonFloristSurface(x - HORIZON_FLORIST.x, z - HORIZON_FLORIST.z, referenceFeet)
      : isOrbitSound(x, z) ? orbitSoundSurface(ORBIT_SOUND.x - x, ORBIT_SOUND.z - z, referenceFeet)
      : isGreenwayLab(x, z) ? greenwayLabSurface(GREENWAY_LAB.x - x, GREENWAY_LAB.z - z, referenceFeet)
      : isCanopyBooks(x, z) ? canopyBooksSurface(x - CANOPY_BOOKS.x, z - CANOPY_BOOKS.z, referenceFeet)
      : isAuroraCafe(x, z) ? auroraCafeSurface(x - AURORA_CAFE.x, z - AURORA_CAFE.z, referenceFeet)
      : tide ? tideQuarterWalkSurface(tide.type, tide.x - x, tide.z - z, referenceFeet)
      : isHotelArea(x, z) ? hotelLift.walkSurface(x, z, referenceFeet)
      : isTowerArea(x, z) ? towerLift.walkSurface(x, z, referenceFeet) : groundHeight(x, z);
  };
  const trafficShadows = createTrafficContactShadows(scene, traffic.vehicles, groundHeight);
  const pedestrianObstaclesAt = (x, z) => isLayeredArea(x, z)
    ? nearbyObstacles(x, z).concat(nearbyLayerObstacles(x, z).filter((box) => box.minY < 1.8 && box.maxY > 0))
    : nearbyObstacles(x, z);
  pedestrians = createPedestrians(scene, {
    limit: EXTENT - 1,
    coastX: COAST_X,
    obstaclesAt: pedestrianObstaclesAt,
    trafficAspect: (axis, x, z) => traffic.aspect(axis, x, z),
    groundHeight,
    routes: [...marketRoutes, ...marketCustomerRoutes, ...marketOfficeRoutes, ...waterfrontRoutes, ...gardenRoutes, ...civicRoutes, ...districts.routes, ...transitStops.routes, ...futurePavilionVisitorRoutes(pavilionX, pavilionZ), ...architecture.routes, ...bayVisitorRoutes, ...bayUrban.routes], sheltersAt: shelterIndex,
    localVisits: [...architecture.localVisits, ATELIER_VISITOR_ROUTES, HARBOR_VISITOR_ROUTES, DRIFT_VISITOR_ROUTES, COVE_VISITOR_ROUTES, SIGNAL_VISITOR_ROUTES, WEAVE_VISITOR_ROUTES, SPOKE_VISITOR_ROUTES, VIA_VISITOR_ROUTES, ATLAS_VISITOR_ROUTES, SHELL_VISITOR_ROUTES, AERO_VISITOR_ROUTES, MOSAIC_VISITOR_ROUTES, HOVER_VISITOR_ROUTES, GRAIN_VISITOR_ROUTES, CIRCUIT_VISITOR_ROUTES],
    canSpawn: (x, z) => !insideReserved(x, z) && !isRiver(x, z) && !isArterial(x, z, 2),
  });
  traffic.setPedestrianObstacles(pedestrians.obstacles);
  const bayPatrol = createBayPatrol(scene, {
    groundHeight, obstaclesAt: nearbyObstacles, pedestrians: pedestrians.obstacles,
    registerObstacle(box) { obstacles.push(box); vehicles.push(box); traffic.addObstacle(box); },
  });
  const cyclists = createWaterfrontCyclists(scene, {
    centerX: waterfrontX + 4.5,
    minZ: WATERFRONT.minZ + 8,
    maxZ: WATERFRONT.maxZ - 8,
    obstaclesAt: nearbyObstacles,
    pedestrians: pedestrians.obstacles,
    groundHeight,
    registerObstacle(box) { obstacles.push(box); vehicles.push(box); traffic.addObstacle(box); },
  });
  const railService = createRailService(scene, station.train, {
    stationX, stationZ, fixedAt: fixed, vehicles, pedestrians: pedestrians.obstacles,
    registerObstacle(box) { obstacles.push(box); vehicles.push(box); traffic.addObstacle(box); },
  });
  const busService = createBusService(scene, { traffic, stops: transitStops.stops, obstaclesAt: nearbyObstacles, pedestrians: pedestrians.obstacles, groundHeight });
  const updateTransitDisplays = createLiveTransitDisplays(scene, transitStops.stops, busService.buses);
  const transitX = (TRANSIT_HALL.minX + TRANSIT_HALL.maxX) / 2, transitZ = (TRANSIT_HALL.minZ + TRANSIT_HALL.maxZ) / 2;
  const transitHall = createTransitHallLive(transitX, transitZ, busService.buses);
  scene.add(transitHall.group);
  pedestrians.connectBusService(busService);
  let shadowX = Infinity, shadowZ = Infinity;
  return {
    obstacles,
    pedestrianObstacles: pedestrians.obstacles,
    traffic,
    bayPatrol,
    bicycleSpawns: [{ x: bayUrban.mobilityEntry.x + 3.2, z: bayUrban.mobilityEntry.z, heading: Math.PI }],
    railService,
    busService,
    towerLift,
    hotelLift,
    oneLift,
    northLift,
    businessLift,
    lifts: [towerLift, hotelLift, oneLift, northLift, businessLift],
    basketball,
    lightArt,
    arcade,
    showroom,
    vectorLab: architecture.vectorLab,
    prism,
    aetherShopping: architecture.aetherShopping,
    greenwayLab: architecture.greenwayLab,
    helio,
    atelier,
    aqua,
    nestHome,
    loopWorks,
    westMaterial,
    harbor,
    drift,
    cove,
    signalStudio,
    weave,
    spoke,
    via,
    veil,
    atlas,
    shell,
    aero,
    rinse,
    court,
    mosaic,
    zenith,
    verde,
    hover,
    grain,
    volt,
    lume,
    iris,
    circuit,
    form,
    relay,
    core,
    grid,
    railExhibit,
    access,
    pluvia,
    coastalRest,
    coastLab: waterfront,
    bayCoastCenter,
    fitness,
    neighborhoodMaker,
    cafe,
    library,
    transitHall,
    buildings: [...architecture.placements, ...districts.records],
    flightTravelExclusions: [...NORTHLINE_VOLUMES, ...WORKSPACE_VOLUMES, ...MARKET_HALL_VOLUMES, ...PHARMACY_VOLUMES, ...PLUVIA_VOLUMES, ...ACCESS_VOLUMES, ...SWITCH_VOLUMES, ...GRID_ROOFS, ...GRID_SKY, ...CORE_ROOFS, ...CORE_SKY, ...RELAY_ROOFS, ...RELAY_SKY, FORM_PRINTER_EXCLUSION, ...FORM_SLABS, ...CIRCUIT_ROOFS, ...CIRCUIT_UPPER, ...IRIS_ROOFS, ...IRIS_ROOF_DETAILS, ...LUME_ROOFS, ...LUME_UPPER, ...VOLT_ROOFS, ...VOLT_TOWER, ...GRAIN_ROOFS, ...GRAIN_ROOF_DETAILS, HOVER_DISPLAY_EXCLUSION, ...HOVER_ROOFS, ...HOVER_ROOF_DETAILS, ...VERDE_ROOFS, ...VERDE_ROOF_DETAILS, ...ZENITH_ROOFS, ...ZENITH_ROOF_DETAILS, ...MOSAIC_ROOFS, ...MOSAIC_ROOF_DETAILS, ...COURT_SLABS, ...COURT_TOWER, ...RINSE_ROOFS, ...RINSE_ROOF_PLANTERS, ...AERO_ROOFS, AERO_ROTOR, ...SHELL_ROOFS, ...ATLAS_SLABS, ...VEIL_VOLUMES, ...VIA_ROOFS, ...SPOKE_ROOFS, ...WEAVE_SLABS, ...SIGNAL_ROOFS, ...COVE_ROOFS, ...DRIFT_ROOFS, ...HARBOR_ROOFS, ...nestSlabs, ...WEST_MATERIAL_ROOFS, ...LOOP_ROOFS, ...architecture.flightTravelExclusions, ...stadiumConcourse.slabs, ...marketOfficeVolumes, ...shopVolumes, ...AQUA_ROOFS, ...hotelCanopySlabs(hotelX, hotelZ), bay.roof, bayCoastCenter.roof, ...bayUrban.roofs, { minX: pavilionX - 11.1, maxX: pavilionX + 11.1, minZ: pavilionZ - 11.1, maxZ: pavilionZ + 11.1, minY: 4.1, maxY: 11.6 }, { minX: artX - 11.1, maxX: artX + 11.1, minZ: artZ - 11.1, maxZ: artZ + 11.1, minY: LIGHT_ART_UPPER - 0.18, maxY: 10.31 }, { minX: hotelX - 8.7, maxX: hotelX + 8.7, minZ: hotelZ - 8.2, maxZ: hotelZ + 6.8, minY: HOTEL_LOBBY_ROOF, maxY: HOTEL_SKY_HEIGHT - 0.18 }],
    cameraSlabs: [...NORTHLINE_VOLUMES, ...WORKSPACE_VOLUMES, ...MARKET_HALL_VOLUMES, ...PHARMACY_VOLUMES, ...PLUVIA_VOLUMES, ...ACCESS_VOLUMES, ...SWITCH_VOLUMES, ...GRID_ROOFS, ...GRID_SKY, ...CORE_ROOFS, ...CORE_SKY, ...RELAY_ROOFS, ...RELAY_SKY, FORM_PRINTER_EXCLUSION, ...FORM_SLABS, ...CIRCUIT_ROOFS, ...CIRCUIT_UPPER, ...IRIS_ROOFS, ...IRIS_ROOF_DETAILS, ...LUME_ROOFS, ...LUME_UPPER, ...VOLT_ROOFS, ...VOLT_TOWER, ...GRAIN_ROOFS, ...HOVER_ROOFS, ...VERDE_ROOFS, ...ZENITH_ROOFS, ...MOSAIC_ROOFS, ...COURT_SLABS, ...RINSE_ROOFS, ...AERO_ROOFS, ...SHELL_ROOFS, ...ATLAS_SLABS, ...VEIL_VOLUMES, ...VIA_ROOFS, ...SPOKE_ROOFS, ...WEAVE_SLABS, ...SIGNAL_ROOFS, ...COVE_ROOFS, ...DRIFT_ROOFS, ...HARBOR_ROOFS, ...nestSlabs, ...WEST_MATERIAL_ROOFS, ...LOOP_ROOFS, ...futurePavilionSlabs(pavilionX, pavilionZ), ...lightArtSlabs(artX, artZ), ...atelierCameraSlabs(ATELIER_STUDIO.x, ATELIER_STUDIO.z), ...towerLift.cameraSlabs(), ...hotelLift.cameraSlabs(), ...oneLift.cameraSlabs(), ...northLift.cameraSlabs(), ...businessLift.cameraSlabs(), ...stadiumConcourse.slabs, ...marketOfficeVolumes, ...shopVolumes, ...AQUA_ROOFS, bay.roof, bayCoastCenter.roof, ...bayUrban.roofs, ...architecture.cameraSlabs],
    limit: EXTENT - 1,
    map: { extent: EXTENT, coastX: COAST_X, park: PARK, cityGarden: CITY_GARDEN, gardenRoutes, gardenTrails, pier: PIER, airport: AIRPORT, reserve: RESERVE, reserveTrails, stadium: STADIUM, stadiumConcourseRoutes: stadiumConcourse.routes, stadiumNavigationRoutes: stadiumConcourse.navigationRoutes, skyForumNavigationArea: { ...SKY_FORUM, maxZ: SKY_FORUM.maxZ + 3 }, skyForumNavigationRoutes: skyForumNavigationRoutes((SKY_FORUM.minX + SKY_FORUM.maxX) / 2, (SKY_FORUM.minZ + SKY_FORUM.maxZ) / 2), prismNavigationArea: PRISM_NAVIGATION_AREA, prismNavigationRoutes: PRISM_NAVIGATION_ROUTES, helioNavigationArea: HELIO_NAVIGATION_AREA, helioNavigationRoutes: HELIO_NAVIGATION_ROUTES, atelierNavigationArea: ATELIER_NAVIGATION_AREA, atelierNavigationRoutes: ATELIER_NAVIGATION_ROUTES, aquaNavigationArea: AQUA_NAVIGATION_AREA, aquaNavigationRoutes: AQUA_NAVIGATION_ROUTES, nestNavigationArea: NEST_NAVIGATION_AREA, nestNavigationRoutes: NEST_NAVIGATION_ROUTES, loopNavigationArea: LOOP_NAVIGATION_AREA, loopNavigationRoutes: LOOP_NAVIGATION_ROUTES, westMaterialNavigationArea: WEST_MATERIAL_NAVIGATION_AREA, westMaterialNavigationRoutes: WEST_MATERIAL_NAVIGATION_ROUTES, harborNavigationArea: HARBOR_NAVIGATION_AREA, harborNavigationRoutes: HARBOR_NAVIGATION_ROUTES, driftNavigationArea: DRIFT_NAVIGATION_AREA, driftNavigationRoutes: DRIFT_NAVIGATION_ROUTES, coveNavigationAreas: COVE_NAVIGATION_AREAS, coveNavigationRoutes: COVE_NAVIGATION_ROUTES, signalNavigationAreas: SIGNAL_NAVIGATION_AREAS, signalNavigationRoutes: SIGNAL_NAVIGATION_ROUTES, weaveNavigationAreas: WEAVE_NAVIGATION_AREAS, weaveNavigationRoutes: WEAVE_NAVIGATION_ROUTES, spokeNavigationAreas: SPOKE_NAVIGATION_AREAS, spokeNavigationRoutes: SPOKE_NAVIGATION_ROUTES, atlasNavigationAreas: ATLAS_NAVIGATION_AREAS, atlasNavigationRoutes: ATLAS_NAVIGATION_ROUTES, shellNavigationAreas: SHELL_NAVIGATION_AREAS, shellNavigationRoutes: SHELL_NAVIGATION_ROUTES, aeroNavigationAreas: AERO_NAVIGATION_AREAS, aeroNavigationRoutes: AERO_NAVIGATION_ROUTES, rinseNavigationAreas: RINSE_NAVIGATION_AREAS, rinseNavigationRoutes: RINSE_NAVIGATION_ROUTES, courtNavigationAreas: COURT_NAVIGATION_AREAS, courtNavigationRoutes: COURT_NAVIGATION_ROUTES, mosaicNavigationAreas: MOSAIC_NAVIGATION_AREAS, mosaicNavigationRoutes: MOSAIC_NAVIGATION_ROUTES, zenithNavigationAreas: ZENITH_NAVIGATION_AREAS, zenithNavigationRoutes: ZENITH_NAVIGATION_ROUTES, verdeNavigationAreas: VERDE_NAVIGATION_AREAS, verdeNavigationRoutes: VERDE_NAVIGATION_ROUTES, hoverNavigationAreas: HOVER_NAVIGATION_AREAS, hoverNavigationRoutes: HOVER_NAVIGATION_ROUTES, grainNavigationAreas: GRAIN_NAVIGATION_AREAS, grainNavigationRoutes: GRAIN_NAVIGATION_ROUTES, voltNavigationAreas: VOLT_NAVIGATION_AREAS, voltNavigationRoutes: VOLT_NAVIGATION_ROUTES, lumeNavigationAreas: LUME_NAVIGATION_AREAS, lumeNavigationRoutes: LUME_NAVIGATION_ROUTES, irisNavigationAreas: IRIS_NAVIGATION_AREAS, irisNavigationRoutes: IRIS_NAVIGATION_ROUTES, circuitNavigationAreas: CIRCUIT_NAVIGATION_AREAS, circuitNavigationRoutes: CIRCUIT_NAVIGATION_ROUTES, formNavigationAreas: FORM_NAVIGATION_AREAS, formNavigationRoutes: FORM_NAVIGATION_ROUTES, relayNavigationAreas: RELAY_NAVIGATION_AREAS, relayNavigationRoutes: RELAY_NAVIGATION_ROUTES, coreNavigationAreas: CORE_NAVIGATION_AREAS, coreNavigationRoutes: CORE_NAVIGATION_ROUTES, gridNavigationAreas: GRID_NAVIGATION_AREAS, gridNavigationRoutes: GRID_NAVIGATION_ROUTES, switchNavigationAreas: SWITCH_NAVIGATION_AREAS, switchNavigationRoutes: SWITCH_NAVIGATION_ROUTES, accessNavigationAreas: ACCESS_NAVIGATION_AREAS, accessNavigationRoutes: ACCESS_NAVIGATION_ROUTES, pluviaNavigationAreas: PLUVIA_NAVIGATION_AREAS, pluviaNavigationRoutes: PLUVIA_NAVIGATION_ROUTES, pharmacyNavigationAreas: PHARMACY_NAVIGATION_AREAS, pharmacyNavigationRoutes: PHARMACY_NAVIGATION_ROUTES, marketHallNavigationAreas: MARKET_HALL_NAVIGATION_AREAS, marketHallNavigationRoutes: MARKET_HALL_NAVIGATION_ROUTES, workspaceNavigationAreas: WORKSPACE_NAVIGATION_AREAS, workspaceNavigationRoutes: WORKSPACE_NAVIGATION_ROUTES, northlineNavigationAreas: NORTHLINE_NAVIGATION_AREAS, northlineNavigationRoutes: NORTHLINE_NAVIGATION_ROUTES, veilNavigationAreas: VEIL_NAVIGATION_AREAS, veilNavigationRoutes: VEIL_NAVIGATION_ROUTES, viaNavigationAreas: VIA_NAVIGATION_AREAS, viaNavigationRoutes: VIA_NAVIGATION_ROUTES, harborPierNavigationAreas: HARBOR_PIER_AREAS, harborPierNavigationRoutes: HARBOR_PIER_ROUTES, bayNavigationArea: { minX: COAST_X - 2, maxX: BAY_ISLAND.maxX + 1, minZ: BAY_ISLAND.minZ - 1, maxZ: BAY_ISLAND.maxZ + 1 }, bayRoadRoutes: bay.roads, bayPaths: bay.paths, bayCoast: bay.coast, bayEntry: bay.entry, bayPlaza: bay.plaza, baySouthShore: bay.southShore, bayEastLookout: bay.eastLookout, bayCoastCenter: bayCoastCenter.entry, bayMobility: bayUrban.mobilityEntry, bayCafe: bayUrban.cafeEntry, skyline: SKYLINE, station: STATION, railTerminals: railTerminals.platforms, busStops: busService.buses.flatMap((bus) => bus.stops), market: MARKET, marketRoutes, waterfront: WATERFRONT, waterfrontRoutes, railZ: RAIL_Z, frontages: districts.records.filter((record) => record.type.startsWith('frontage')) },
    districtAt(x, z) { return isNestArea(x, z) ? 'NEST 智慧住宅' : isAquaArea(x, z) ? 'AQUA 雨水循环站' : isBusinessArea(x, z) ? '中央商务交流中心' : isNovaArea(x, z) ? 'NOVA 城市客厅' : isCityHub(x, z) ? 'THE HUB 城市信息中心' : isCivicGallery(x, z) ? '街心艺术馆' : isRibbonStudio(x, z) ? 'RIBBON 设计工作室' : isVectorLab(x, z) ? 'VECTOR 机器人体验馆' : isAetherMarket(x, z) ? 'AETHER 城市杂货店' : isNorthHouse(x, z) ? 'NORTH HOUSE 住宅大堂' : isOneLumen(x, z) ? 'ONE LUMEN 创新展厅' : isHorizonFlorist(x, z) ? 'HORIZON 城市花店' : isOrbitSound(x, z) ? 'ORBIT SOUND 唱片店' : isGreenwayLab(x, z) ? 'GREENWAY 生态实验展厅' : isCanopyBooks(x, z) ? 'CANOPY BOOKS 书店' : isAuroraCafe(x, z) ? 'AURORA 咖啡馆' : districtAt(x, z); },
    get hour() { return environment.hours; },
    get raining() { return weather.raining; },
    get rainStrength() { return weather.strength; },
    get underRainRoof() { return weather.underRoof; },
    enableDetailedPedestrians: pedestrians.enableDetails,
    honk: pedestrians.honk,
    advanceTime() { environment.advance(); },
    toggleWeather() { return weather.toggle(); },
    nearbyObstacles,
    nearbyFlightObstacles,
    nearbyLayerObstacles,
    movingFlightObstacles() {
      return [towerLift, hotelLift, oneLift, northLift, businessLift].map((lift) => lift.movingFlightBox()).filter(Boolean);
    },
    isLayeredArea,
    walkSurface,
    addDynamicObstacle(obstacle) { obstacles.push(obstacle); vehicles.push(obstacle); traffic.addObstacle(obstacle); },
    groundHeight,
    update(time, delta, position, cameraPosition, camera, visualPosition = position, walkingActivity = false, playerMode = 'walk', flightPath) {
      sculpture.rotation.y = time * 0.25;
      waterTime.value = time;
      towerLift.update(delta, position, pedestrians.obstacles, flightPath);
      hotelLift.update(delta, position, pedestrians.obstacles, visualPosition, flightPath);
      oneLift.update(delta, position, pedestrians.obstacles, visualPosition, flightPath);
      northLift.update(delta, position, pedestrians.obstacles, visualPosition, flightPath);
      businessLift.update(delta, position, pedestrians.obstacles, visualPosition, flightPath);
      environment.sky.position.copy(cameraPosition);
      const wetness = weather.update(delta, cameraPosition);
      setRoadWetness(wetness, time);
      const daylightChanged = environment.update(delta, wetness);
      traffic.setNight(Math.max(environment.night, wetness * 0.7));
      materials.asphalt.roughness = THREE.MathUtils.lerp(0.95, 0.48, wetness);
      materials.asphalt.metalness = wetness * 0.12;
      setBuildingLighting(environment.night);
      architecture.updateLobby(visualPosition, environment.night, delta, position);
      setUrbanLighting(environment.night);
      districts.setNight(environment.night, time);
      updateStreetLighting(visualPosition, environment.night);
      transitStops.update(visualPosition, environment.night);
      railTerminals.update(visualPosition, environment.night);
      updateShopLighting(visualPosition);
      updateStreetCorners(environment.night);
      bay.update(time, visualPosition, environment.night);
      bayCoastCenter.update(visualPosition, environment.night);
      bayUrban.update(visualPosition, environment.night);
      reserve.group.visible = Math.hypot(visualPosition.x - reserveX, visualPosition.z - reserveZ) < Math.min(EXTENT * 2 * Math.SQRT2, 500 + visualPosition.y * 2);
      if (reserve.group.visible) reserve.update(cameraPosition, environment.night);
      for (const landmark of civicLandmarks) {
        landmark.root.visible = Math.hypot(visualPosition.x - landmark.x, visualPosition.z - landmark.z) < Math.min(EXTENT * 2 * Math.SQRT2, 550 + visualPosition.y * 2);
        if (landmark.update && landmark.root.visible) landmark.update({ x: visualPosition.x - landmark.x, y: visualPosition.y, z: visualPosition.z - landmark.z }, environment.night);
      }
      scene.fog.density = THREE.MathUtils.lerp(0.0010, 0.00045, THREE.MathUtils.clamp(visualPosition.y / 350, 0, 1)) + wetness * 0.0022;
      railService.update(delta, position, visualPosition, flightPath);
      cyclists.update(delta, position, visualPosition);
      traffic.update(delta, position, camera);
      trafficDrivers.update(camera);
      trafficShadows.update(camera);
      busService.update(delta, position, camera);
      updateTransitDisplays(delta, cameraPosition);
      signals.update(traffic);
      pedestrians.update(time, delta, position, visualPosition, wetness);
      bayPatrol.update(delta, position, visualPosition, traffic.night);
      stadiumActivity.update(delta, position, pedestrians.obstacles);
      basketball.update(delta, position, pedestrians.obstacles, visualPosition, cameraPosition, environment.night);
      lightArt.update(delta, visualPosition, environment.night);
      arcade.update(delta, position, visualPosition, cameraPosition);
      updateRoads(visualPosition, cameraPosition);
      const loaded = districts.update(visualPosition, cameraPosition);
      showroom.update(delta, districts.hasDetailAt(showroomX, showroomZ));
      prism.update(delta, districts.hasDetailAt(PRISM_LAB.x, PRISM_LAB.z));
      helio.update(delta, districts.hasDetailAt(HELIO_ENERGY.x, HELIO_ENERGY.z));
      atelier.update(delta, districts.hasDetailAt(ATELIER_STUDIO.x, ATELIER_STUDIO.z));
      aqua.update(delta, districts.hasDetailAt(neighborhoodHouses.x, neighborhoodHouses.z));
      nestHome.update(delta, districts.hasDetailAt(neighborhoodHouses.x, neighborhoodHouses.z));
      loopWorks.update(delta, districts.hasDetailAt(loopSite.x, loopSite.z));
      westMaterial.update(delta, districts.hasDetailAt(materialSite.x, materialSite.z));
      harbor.update(delta, districts.hasDetailAt(harborSite.x, harborSite.z));
      drift.update(delta, districts.hasDetailAt(driftSite.x, driftSite.z));
      cove.update(delta, districts.hasDetailAt(coveSite.x, coveSite.z));
      signalStudio.update(delta, districts.hasDetailAt(signalSite.x, signalSite.z));
      weave.update(districts.hasDetailAt(weaveSite.x, weaveSite.z));
      spoke.update(districts.hasDetailAt(spokeSite.x, spokeSite.z));
      via.update(districts.hasDetailAt(viaSite.x, viaSite.z));
      veil.update(districts.hasDetailAt(veilSite.x, veilSite.z));
      atlas.update(districts.hasDetailAt(atlasSite.x, atlasSite.z));
      shell.update(districts.hasDetailAt(shellSite.x, shellSite.z));
      aero.update(delta, districts.hasDetailAt(aeroSite.x, aeroSite.z));
      rinse.update(delta, districts.hasDetailAt(rinseSite.x, rinseSite.z));
      court.update(delta, districts.hasDetailAt(courtSite.x, courtSite.z));
      mosaic.update(delta, districts.hasDetailAt(mosaicSite.x, mosaicSite.z));
      zenith.update(districts.hasDetailAt(zenithSite.x, zenithSite.z));
      verde.update(delta, districts.hasDetailAt(verdeSite.x, verdeSite.z));
      hover.update(delta, districts.hasDetailAt(hoverSite.x, hoverSite.z));
      grain.update(delta, districts.hasDetailAt(grainSite.x, grainSite.z));
      volt.update(districts.hasDetailAt(voltSite.x, voltSite.z));
      lume.update(delta, districts.hasDetailAt(lumeSite.x, lumeSite.z));
      iris.update(delta, districts.hasDetailAt(irisSite.x, irisSite.z));
      circuit.update(delta, districts.hasDetailAt(circuitSite.x, circuitSite.z));
      form.update(delta, districts.hasDetailAt(formSite.x, formSite.z));
      relay.update(delta, districts.hasDetailAt(relaySite.x, relaySite.z));
      core.update(delta, districts.hasDetailAt(coreSite.x, coreSite.z));
      grid.update(delta, districts.hasDetailAt(gridSite.x, gridSite.z));
      railExhibit.update(delta, districts.hasDetailAt(switchSite.x, switchSite.z));
      access.update(delta, districts.hasDetailAt(accessSite.x, accessSite.z));
      pluvia.update(delta, districts.hasDetailAt(pluviaSite.x, pluviaSite.z));
      coastalRest.update(delta, environment.night);
      neighborhoodWayfinding.update(environment.night);
      accessStreetWayfinding.update(environment.night);
      fitness.update(delta, position, districts.hasDetailAt(fitnessX, fitnessZ), walkingActivity);
      neighborhoodMaker.update(delta, position, districts.hasDetailAt(neighborhoodShops.x, neighborhoodShops.z), walkingActivity);
      cafe.update(delta, position, districts.hasDetailAt(cafeSite.x, cafeSite.z), walkingActivity, playerMode);
      architecture.aetherShopping.update(playerMode);
      library.update(districts.hasDetailAt(libraryX, libraryZ), playerMode);
      transitHall.update(delta, position, districts.hasDetailAt(transitX, transitZ), walkingActivity);
      const shift = Math.hypot(visualPosition.x - shadowX, visualPosition.z - shadowZ) > 35;
      if (shift || loaded || daylightChanged) {
        shadowX = visualPosition.x;
        shadowZ = visualPosition.z;
        environment.positionSun(visualPosition);
      }
      return shift || loaded || daylightChanged;
    },
  };
}
