import { LIBRARY, CITY_HOTEL, TERRACED_PARKING, AURA_CAFE, NOVA_SERVICE_STATION, PULSE_FITNESS, SKY_FORUM, FUTURE_PAVILION, LIGHT_ART_CENTER, BASKETBALL_COURT, TRANSIT_HALL, PARCEL_CENTER, RESONANCE_HALL, NIGHT_DINER, NEON_ARCADE, NEXUS_SHOWROOM, POLICE_STATION, FIRE_STATION, MEDICAL_CENTER, INNOVATION_CENTER, CINEMA } from './districts.js';
import { CENTRAL_BUSINESS_OFFICE } from './central-business-office.js';
import { NOVA_LOBBY } from './nova-city-lobby.js';
import { CITY_HUB } from './city-hub.js';
import { CIVIC_GALLERY } from './civic-gallery.js';
import { RIBBON_STUDIO } from './ribbon-studio.js';
import { VECTOR_LAB } from './vector-lab.js';
import { AETHER_MARKET } from './aether-market.js';
import { NORTH_HOUSE } from './north-house.js';
import { ONE_LUMEN } from './one-lumen.js';
import { HORIZON_FLORIST } from './horizon-florist.js';
import { ORBIT_SOUND } from './orbit-sound.js';
import { GREENWAY_LAB } from './greenway-lab.js';
import { CANOPY_BOOKS } from './canopy-books.js';
import { AURORA_CAFE } from './aurora-cafe.js';
import { PRISM_LAB } from './prism-lab.js';
import { HELIO_ENERGY } from './helio-energy.js';
import { ATELIER_STUDIO } from './atelier-studio.js';
import { AQUA_HOUSE } from './aqua-house.js';
import { NEST_HOME } from './nest-home.js';
import { LOOP_WORKS } from './loop-works.js';
import { WEST_MATERIAL_LAB } from './west-material-lab.js';
import { HARBOR_STATION } from './harbor-station.js';
import { DRIFT_ROBOTICS } from './drift-robotics.js';
import { COVE_CAFE } from './cove-cafe.js';
import { SIGNAL_STUDIO } from './signal-studio.js';
import { WEAVE_WORKSHOP } from './weave-workshop.js';
import { SPOKE_CYCLE } from './spoke-cycle.js';
import { VIA_HALL } from './via-rest-hall.js';
import { VEIL_PAVILION } from './veil-pavilion.js';
import { ATLAS_TOWER } from './atlas-tower.js';
import { SHELL_STATION } from './shell-station.js';
import { AERO_STATION } from './aero-wind-station.js';
import { RINSE_LAUNDRY } from './rinse-laundry.js';
import { COURT_RESIDENCE } from './court-residence.js';
import { MOSAIC_MARKET } from './mosaic-market.js';
import { ZENITH_PLANETARIUM } from './zenith-planetarium.js';
import { VERDE_NURSERY } from './verde-nursery.js';
import { HOVER_DELIVERY } from './hover-delivery.js';
import { GRAIN_CANTEEN } from './grain-canteen.js';
import { VOLT_CENTER } from './volt-center.js';
import { LUME_SALON } from './lume-salon.js';
import { IRIS_OPTICS } from './iris-optics.js';
import { CIRCUIT_WORKSHOP } from './circuit-workshop.js';
import { FORM_STUDIO } from './form-maker-studio.js';
import { RELAY_CENTER } from './relay-center.js';
import { CORE_CENTER } from './core-data-center.js';
import { GRID_STATION } from './grid-energy-station.js';
import { SWITCH_PAVILION } from './switch-rail-pavilion.js';
import { ACCESS_CENTER } from './access-center.js';
import { PLUVIA_CENTER } from './pluvia-flood-center.js';
import { PHARMACY } from './pharmacy.js';
import { MARKET_HALL } from './market-hall.js';
import { WORKSPACE_OFFICE } from './workspace-office.js';
import { NORTHLINE_OFFICE } from './northline-office.js';
import { COASTAL_PARK_HOTEL } from './coastal-park-hotel.js';
import { COASTAL_MARKET } from './coastal-market.js';
import { COASTAL_RESIDENCE } from './coastal-residence.js';
import { HARBOR_PIER_ENTRY, HARBOR_PIER_LOOKOUT } from './harbor-pier-wayfinding.js';

export function cityPlaces(city) {
  const [forestMain, forestLookout, forestRest] = city.map.reserveTrails;
  const [, gardenBridge, gardenNorth, gardenSouth] = city.map.gardenTrails;
  const [marketEastWest, , galleryPath, marketPath, officePath] = city.map.marketRoutes;
  const [boardwalk, coastNorth, coastCentre, coastSouth] = city.map.waterfrontRoutes;
  const [stadiumWest, stadiumEast] = city.map.stadiumConcourseRoutes;
  const stadiumDeck = city.map.stadiumNavigationRoutes.at(-1)[2];
  const [forumEntry, forumGallery, forumTerrace] = city.map.skyForumNavigationRoutes;
  const shops = city.buildings.find((record) => record.type === 'neighborhoodShops');
  if (!shops) throw new Error('栖林社区缺少街角店铺');
  const shopDirection = shops.rotation === 0 ? 1 : -1;
  return [
    ['星枢未来馆·入口', (FUTURE_PAVILION.minX + FUTURE_PAVILION.maxX) / 2, FUTURE_PAVILION.maxZ - 1.4, true],
    ['光场艺术馆·入口', (LIGHT_ART_CENTER.minX + LIGHT_ART_CENTER.maxX) / 2, LIGHT_ART_CENTER.maxZ - 1.2, true],
    ['PRISM 城市科技中心·入口', PRISM_LAB.x, PRISM_LAB.z + 9.6, true],
    ['HELIO 城市能源体验中心·入口', HELIO_ENERGY.entranceX, HELIO_ENERGY.entranceZ, true],
    ['ATELIER 城市影像工坊·入口', ATELIER_STUDIO.entranceX, ATELIER_STUDIO.entranceZ, true],
    ['LUMEN TOWER·入口', -22.5, -13.7, true],
    ['NOVA 城市客厅·入口', NOVA_LOBBY.x, NOVA_LOBBY.z + 10.8, true],
    ['THE HUB 城市信息中心·入口', CITY_HUB.x, CITY_HUB.z - 10.8, true],
    ['街心艺术馆·入口', CIVIC_GALLERY.x, CIVIC_GALLERY.z + 10.8, true],
    ['中央商务交流中心·入口', CENTRAL_BUSINESS_OFFICE.x, CENTRAL_BUSINESS_OFFICE.z - 9.1, true],
    ['RIBBON 设计工作室·入口', RIBBON_STUDIO.x, RIBBON_STUDIO.z - 10.3, true],
    ['VECTOR 机器人体验馆·入口', VECTOR_LAB.x, VECTOR_LAB.z + 10.5, true],
    ['AETHER 城市杂货店·入口', AETHER_MARKET.entranceX, AETHER_MARKET.entranceZ, true],
    ['NORTH HOUSE 住宅大堂·入口', NORTH_HOUSE.entranceX, NORTH_HOUSE.entranceZ, true],
    ['ONE LUMEN 创新展厅·入口', ONE_LUMEN.entranceX, ONE_LUMEN.entranceZ, true],
    ['HORIZON 城市花店·入口', HORIZON_FLORIST.x, HORIZON_FLORIST.z + 10.6, true],
    ['ORBIT SOUND 唱片店·入口', ORBIT_SOUND.entranceX, ORBIT_SOUND.entranceZ, true],
    ['GREENWAY 生态实验展厅·入口', GREENWAY_LAB.entranceX, GREENWAY_LAB.entranceZ, true],
    ['CANOPY BOOKS 书店·入口', CANOPY_BOOKS.entranceX, CANOPY_BOOKS.entranceZ, true],
    ['AURORA 咖啡馆·入口', AURORA_CAFE.entranceX, AURORA_CAFE.entranceZ, true],
    ['国际机场', -900, -810], ['栖林社区', -620, -790], ['中央车站', -415, -565],
    ['栖林社区·AQUA 雨水循环站入口', AQUA_HOUSE.entranceX, AQUA_HOUSE.entranceZ, true],
    ['栖林社区·NEST 智慧住宅入口', NEST_HOME.entranceX, NEST_HOME.entranceZ, true],
    ['栖林社区·面包店入口', shops.x - shopDirection * 7.7 * shops.scaleX, shops.z + shopDirection * 3.4 * shops.scaleZ, true],
    ['栖林社区·创客工作室入口', shops.x + shopDirection * 7.7 * shops.scaleX, shops.z + shopDirection * 3.4 * shops.scaleZ, true],
    ['西山森林', -900, -180],
    ['西山森林·北入口', forestMain[0].x, forestMain[0].z, true],
    ['西山森林·南入口', forestMain.at(-1).x, forestMain.at(-1).z, true],
    ['西山森林·观景亭', forestLookout.at(-1).x, forestLookout.at(-1).z, true],
    ['西山森林·护林休憩点', forestRest.at(-1).x, forestRest.at(-1).z, true],
    ['云廊里', -380, -250],
    ['云廊里·中央广场', marketEastWest[4].x, marketEastWest[4].z, true],
    ['云廊里·画廊入口', galleryPath[4].x, galleryPath[4].z, true],
    ['云廊里·露天市集', marketPath[5].x, marketPath[5].z, true],
    ['云廊里·NOVA LAB 工作室入口', officePath.at(-1).x, officePath.at(-1).z, true],
    ['北苑住宅区', -380, -360],
    ['东岸商业区', 200, -290], ['中央绿洲', -340, -65], ['城市体育中心', -390, 390],
    ['体育中心·观赛步道入口', stadiumWest[0].x, stadiumWest[0].z, true],
    ['体育中心·东侧观赛步道入口', stadiumEast[0].x, stadiumEast[0].z, true],
    ['体育中心·高位观赛走廊', stadiumDeck.x, stadiumDeck.z, true, stadiumDeck.height],
    ['西港货运中心·分拣仓入口', -600.1, 651, true], ['西港工业区', -500, 650],
    ['西港·LOOP 材料循环工坊入口', LOOP_WORKS.entranceX, LOOP_WORKS.entranceZ, true],
    ['西港·LATTICE 精密材料研究中心入口', WEST_MATERIAL_LAB.entranceX, WEST_MATERIAL_LAB.entranceZ, true], ['南岸水景公园', 158, 302],
    ['南岸水景公园·北入口', gardenNorth[0].x, gardenNorth[0].z, true],
    ['南岸水景公园·南入口', gardenSouth[0].x, gardenSouth[0].z, true],
    ['南岸水景公园·步行桥', gardenBridge[3].x, gardenBridge[3].z, true],
    ['西港出行中心', -472.5, 607.5, true],
    ['滨海长廊', 405, 30], ['探索长廊', 380, 380],
    ['滨海·HARBOR 海港公共服务站入口', HARBOR_STATION.entranceX, HARBOR_STATION.entranceZ, true],
    ['滨海·DRIFT 海洋机器人工作室入口', DRIFT_ROBOTICS.entranceX, DRIFT_ROBOTICS.entranceZ, true],
    ['滨海·COVE 海风咖啡入口', COVE_CAFE.entranceX, COVE_CAFE.entranceZ, true],
    ['滨海·SIGNAL 声音工作室入口', SIGNAL_STUDIO.entranceX, SIGNAL_STUDIO.entranceZ, true],
    ['滨海·WEAVE 织补工坊入口', WEAVE_WORKSHOP.entranceX, WEAVE_WORKSHOP.entranceZ, true],
    ['滨海·SPOKE 单车服务所入口', SPOKE_CYCLE.entranceX, SPOKE_CYCLE.entranceZ, true],
    ['滨海·VIA 步行休息厅入口', VIA_HALL.entranceX, VIA_HALL.entranceZ, true],
    ['滨海·VEIL 光控材料馆入口', VEIL_PAVILION.entranceX, VEIL_PAVILION.entranceZ, true],
    ['滨海·ATLAS 数字孪生中心入口', ATLAS_TOWER.entranceX, ATLAS_TOWER.entranceZ, true],
    ['滨海·SHELL 储物更衣站入口', SHELL_STATION.entranceX, SHELL_STATION.entranceZ, true],
    ['滨海·AERO 风环境观测站入口', AERO_STATION.entranceX, AERO_STATION.entranceZ, true],
    ['滨海·RINSE 共享洗衣坊入口', RINSE_LAUNDRY.entranceX, RINSE_LAUNDRY.entranceZ, true],
    ['滨海·COURT 邻里公寓入口', COURT_RESIDENCE.entranceX, COURT_RESIDENCE.entranceZ, true],
    ['滨海·MOSAIC 生鲜铺入口', MOSAIC_MARKET.entranceX, MOSAIC_MARKET.entranceZ, true],
    ['滨海·ZENITH 星空馆入口', ZENITH_PLANETARIUM.entranceX, ZENITH_PLANETARIUM.entranceZ, true],
    ['滨海·VERDE 育苗室入口', VERDE_NURSERY.entranceX, VERDE_NURSERY.entranceZ, true],
    ['滨海·HOVER 配送展示站入口', HOVER_DELIVERY.entranceX, HOVER_DELIVERY.entranceZ, true],
    ['滨海·GRAIN 社区食堂入口', GRAIN_CANTEEN.entranceX, GRAIN_CANTEEN.entranceZ, true],
    ['滨海·VOLT 低空出行中心入口', VOLT_CENTER.entranceX, VOLT_CENTER.entranceZ, true],
    ['滨海·LUME 理发工作室入口', LUME_SALON.entranceX, LUME_SALON.entranceZ, true],
    ['滨海·IRIS 眼镜店入口', IRIS_OPTICS.entranceX, IRIS_OPTICS.entranceZ, true],
    ['滨海·CIRCUIT 电子维修工作室入口', CIRCUIT_WORKSHOP.entranceX, CIRCUIT_WORKSHOP.entranceZ, true],
    ['滨海·FORM 增材制造工作室入口', FORM_STUDIO.entranceX, FORM_STUDIO.entranceZ, true],
    ['滨海·RELAY 城市通信中心入口', RELAY_CENTER.entranceX, RELAY_CENTER.entranceZ, true],
    ['滨海·CORE 城市算力中心入口', CORE_CENTER.entranceX, CORE_CENTER.entranceZ, true],
    ['滨海·GRID 城市能源调度站入口', GRID_STATION.entranceX, GRID_STATION.entranceZ, true],
    ['滨海·SWITCH 城市轨道体验馆入口', SWITCH_PAVILION.entranceX, SWITCH_PAVILION.entranceZ, true],
    ['滨海·ACCESS 无障碍导览中心入口', ACCESS_CENTER.entranceX, ACCESS_CENTER.entranceZ, true],
    ['滨海·VITA 社区药房入口', PHARMACY.entranceX, PHARMACY.entranceZ, true],
    ['滨海·RIVER HOUSE 住宅大堂入口', COASTAL_RESIDENCE.entranceX, COASTAL_RESIDENCE.entranceZ, true],
    ['滨海·MESH 共享办公入口', WORKSPACE_OFFICE.entranceX, WORKSPACE_OFFICE.entranceZ, true],
    ['滨海·NORTHLINE 办公中心入口', NORTHLINE_OFFICE.entranceX, NORTHLINE_OFFICE.entranceZ, true],
    ['滨海·PARK HOTEL 酒店入口', COASTAL_PARK_HOTEL.entranceX, COASTAL_PARK_HOTEL.entranceZ, true],
    ['滨海·TIDELINE 日用品店入口', COASTAL_MARKET.entranceX, COASTAL_MARKET.entranceZ, true],
    ['滨海·COMMONS 社区商廊入口', MARKET_HALL.entranceX, MARKET_HALL.entranceZ, true],
    ['滨海·PLUVIA 城市防涝体验馆入口', PLUVIA_CENTER.entranceX, PLUVIA_CENTER.entranceZ, true],
    ['滨海·观景码头入口', HARBOR_PIER_ENTRY.x, HARBOR_PIER_ENTRY.z, true],
    ['滨海·码头观景平台', HARBOR_PIER_LOOKOUT.x, HARBOR_PIER_LOOKOUT.z, true, HARBOR_PIER_LOOKOUT.height],
    ['滨海探索长廊·北入口', coastNorth[0].x, coastNorth[0].z, true],
    ['滨海探索长廊·南入口', coastSouth[0].x, coastSouth[0].z, true],
    ['滨海探索长廊·公共中心入口', coastCentre[2].x, coastCentre[2].z, true],
    ['滨海探索长廊·观海栈道', boardwalk[3].x, boardwalk[3].z, true],
    ['海屿生态湾·研究中心入口', city.map.bayEntry.x, city.map.bayEntry.z, true],
    ['海屿生态湾·公共广场', city.map.bayPlaza.x, city.map.bayPlaza.z, true],
    ['海屿生态湾·南岸观景台', city.map.baySouthShore.x, city.map.baySouthShore.z, true],
    ['海屿生态湾·东岸观景台', city.map.bayEastLookout.x, city.map.bayEastLookout.z, true],
    ['海屿生态湾·海岸访客中心', city.map.bayCoastCenter.x, city.map.bayCoastCenter.z, true],
    ['海屿生态湾·微出行展厅', city.map.bayMobility.x, city.map.bayMobility.z, true],
    ['海屿生态湾·潮桌咖啡', city.map.bayCafe.x, city.map.bayCafe.z, true],
    ['霓光大桥', -25, 160],
    ['极光酒店·入口', (CITY_HOTEL.minX + CITY_HOTEL.maxX) / 2, CITY_HOTEL.maxZ - 1, true],
    ['警察局·入口', (POLICE_STATION.minX + POLICE_STATION.maxX) / 2 - 5.7, POLICE_STATION.maxZ + 0.1, true],
    ['消防站·入口', (FIRE_STATION.minX + FIRE_STATION.maxX) / 2 - 7.6, FIRE_STATION.maxZ + 0.1, true],
    ['医疗中心·入口', (MEDICAL_CENTER.minX + MEDICAL_CENTER.maxX) / 2 - 6.5, MEDICAL_CENTER.maxZ + 0.1, true],
    ['灵枢创新中心·入口', (INNOVATION_CENTER.minX + INNOVATION_CENTER.maxX) / 2, INNOVATION_CENTER.maxZ + 1, true],
    ['霓光影城·入口', (CINEMA.minX + CINEMA.maxX) / 2, CINEMA.minZ + 1.3, true],
    ['霓光图书馆·入口', (LIBRARY.minX + LIBRARY.maxX) / 2, (LIBRARY.minZ + LIBRARY.maxZ) / 2 - 9.35, true], ['天际中心', -70, -15],
    ['星弧篮球广场·入口', (BASKETBALL_COURT.minX + BASKETBALL_COURT.maxX) / 2, BASKETBALL_COURT.maxZ, true],
    ['东城出行服务厅·入口', (TRANSIT_HALL.minX + TRANSIT_HALL.maxX) / 2, (TRANSIT_HALL.minZ + TRANSIT_HALL.maxZ) / 2 + 8.75, true],
    ['星递城市驿站·入口', (PARCEL_CENTER.minX + PARCEL_CENTER.maxX) / 2, (PARCEL_CENTER.minZ + PARCEL_CENTER.maxZ) / 2 + 9, true],
    ['星律音乐现场馆·入口', (RESONANCE_HALL.minX + RESONANCE_HALL.maxX) / 2, (RESONANCE_HALL.minZ + RESONANCE_HALL.maxZ) / 2 + 10, true],
    ['星港夜餐厅·入口', (NIGHT_DINER.minX + NIGHT_DINER.maxX) / 2, (NIGHT_DINER.minZ + NIGHT_DINER.maxZ) / 2 + 9, true],
    ['霓虹街机馆·入口', (NEON_ARCADE.minX + NEON_ARCADE.maxX) / 2, (NEON_ARCADE.minZ + NEON_ARCADE.maxZ) / 2 + 9.8, true],
    ['星联科技体验馆·入口', (NEXUS_SHOWROOM.minX + NEXUS_SHOWROOM.maxX) / 2, (NEXUS_SHOWROOM.minZ + NEXUS_SHOWROOM.maxZ) / 2 + 9.8, true],
    ['潮汐工坊·入口', 292.5, 369.2, true], ['潮汐餐饮厅·入口', 337.5, 369.2, true],
    ['潮汐公共庭院·入口', 292.5, 414.2, true], ['潮汐海岸展厅·入口', 337.5, 414.2, true],
    ['潮汐创新街区', 315, 405],
    ['星岸廊街', 157.5, -202.5, true], ['绿境生态馆', 247.5, -202.5, true],
    ['曙光咖啡馆', (AURA_CAFE.minX + AURA_CAFE.maxX) / 2, (AURA_CAFE.minZ + AURA_CAFE.maxZ) / 2 + 10.5, true],
    ['星跃服务站', (NOVA_SERVICE_STATION.minX + NOVA_SERVICE_STATION.maxX) / 2, (NOVA_SERVICE_STATION.minZ + NOVA_SERVICE_STATION.maxZ) / 2, true],
    ['脉动健身中心·入口', (PULSE_FITNESS.minX + PULSE_FITNESS.maxX) / 2 + 1, (PULSE_FITNESS.minZ + PULSE_FITNESS.maxZ) / 2 + 9, true],
    ['云阶展望中心', (SKY_FORUM.minX + SKY_FORUM.maxX) / 2, (SKY_FORUM.minZ + SKY_FORUM.maxZ) / 2, true],
    ['云阶展望中心·入口', forumEntry[0].x, forumEntry[0].z, true],
    ['云阶展望中心·城市展厅', forumGallery.at(-1).x, forumGallery.at(-1).z, true, forumGallery.at(-1).height],
    ['云阶展望中心·高位观景台', forumTerrace.at(-1).x, forumTerrace.at(-1).z, true, forumTerrace.at(-1).height],
    ['星环停车中心', (TERRACED_PARKING.minX + TERRACED_PARKING.maxX) / 2, (TERRACED_PARKING.minZ + TERRACED_PARKING.maxZ) / 2, true],
    ...city.map.railTerminals.map((terminal) => [terminal.name, terminal.doorX, city.map.railZ - 20]),
  ];
}
