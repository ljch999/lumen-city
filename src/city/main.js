import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCity } from './world.js';
import { createControls } from './controls.js';
import { renderCityScene } from './camera.js';
import { createMinimap } from './minimap.js';
import { createMapViewport } from './map-viewport.js';
import { createRoadRouter, createNavigationTracker, roadGuidance, relativeTurn, walkingNavigationAreas } from './road-routing.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';
import { loadTreeModels } from './realistic-trees.js';
import { loadPlayerAvatarModel } from './realistic-player-avatar.js';
import { loadDetailedPedestrianModels } from './detailed-pedestrians.js';
import { loadUrbanLandmarks } from './urban-landmarks.js';
import { createCityAudio } from './city-audio.js';
import { createPointLightStabilizer } from './point-light-stability.js';
import { CITY_START } from './districts.js';
import { canReadCanopyBooks } from './canopy-reading.js';
import { cityHubGuideAt } from './city-hub.js';

function element(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`城市界面缺少必要元素：#${id}`);
  return node;
}

function showError(error) {
  console.error(error);
  element('loading').hidden = true;
  element('error-message').textContent = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  element('error').hidden = false;
}

function compassDirection(dx, dz) {
  const directions = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return directions[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
}

const BUS_STOP_NAMES = { 'NORTH EAST': '北城东站', 'CENTRAL EAST': '中央东区', 'RIVER SOUTH': '河南区', '线路终点': '线路终点' };

function connectInterface(controls, map, city, sound, camera) {
  // Minimap click to enlarge/restore
  const minimapPanel = document.getElementById("minimap-panel");
  if (minimapPanel) {
    minimapPanel.addEventListener("click", (e) => {
      e.stopPropagation();
      minimapPanel.classList.toggle("enlarged");
    });
  }


  const mapOverlay = element('world-map');
  const mapButton = element('map-toggle');
  const flyButton = element('fly-toggle');
  const observeButton = element('observe-toggle');
  const observeTravelButton = element('observe-travel');
  const horizontalFlightButton = element('flight-horizontal-toggle');
  const flightOverviewButton = element('flight-overview-toggle');
  const viewButton = element('view-toggle');
  const driveButton = element('drive-toggle');
  const libraryButton = element('library-read');
  const libraryBook = element('library-book');
  const canopyReader = element('canopy-reader');
  const canopyClose = element('canopy-reader-close');
  const canopySelections = [...canopyReader.querySelectorAll('[data-canopy-selection]')];
  const canopyPages = [...canopyReader.querySelectorAll('[data-canopy-page]')];
  const timeButton = element('time-toggle');
  const weatherButton = element('weather-toggle');
  const soundButton = element('sound-toggle');
  const clock = element('city-clock');
  const altitude = element('touch-altitude');
  const touchJump = element('touch-jump');
  const touchHorn = element('touch-horn');
  const touchAdjust = element('touch-adjust');
  const touchLess = element('touch-adjust-less');
  const touchMore = element('touch-adjust-more');
  const touchValue = element('touch-adjust-value');
  const status = element('mode-status');
  const notice = element('flight-notice');
  const instructions = element('hud').querySelector('.hud-instructions');
  const crosshair = element('crosshair');
  const minimap = element('minimap');
  const mapCanvas = element('world-map-canvas');
  const zoomIn = element('map-zoom-in');
  const zoomOut = element('map-zoom-out');
  const zoomLevel = element('map-zoom-level');
  const placeSelect = element('map-place');
  const placeSearch = element('map-search');
  const searchResult = element('map-search-result');
  const travelButton = element('map-travel');
  const observeAboveButton = element('map-observe-above');
  const lookAtButton = element('map-look-at');
  const markButton = element('map-mark');
  const clearButton = element('map-clear');
  const selection = element('map-selection');
  const navigationStatus = element('navigation-status');
  const destinationArrow = element('destination-arrow');
  const destinationName = element('destination-name');
  const destinationDistance = element('destination-distance');
  const navigationDetail = element('navigation-detail');
  let waypoint = null, waypointName = null, destinationLabel = null;
  let tracker = null, navigation = null;
  const mapView = createMapViewport(city.map.extent);
  let matchingPlaces = [];
  function filterPlaces() {
    const selected = placeSelect.value;
    const terms = placeSearch.value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
    const groups = [document.createElement('optgroup'), document.createElement('optgroup')];
    groups[0].label = '地标与入口'; groups[1].label = '区域与交通';
    const groupedIndices = [[], []];
    map.places.forEach(([name, , , point], index) => {
      const normalized = name.normalize('NFKC').toLowerCase();
      if (!terms.every((term) => normalized.includes(term))) return;
      const option = document.createElement('option');
      option.value = String(index); option.textContent = name;
      const group = point ? 0 : 1;
      groups[group].append(option);
      groupedIndices[group].push(index);
    });
    matchingPlaces = groupedIndices.flat();
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = '选择地点';
    placeSelect.replaceChildren(placeholder, ...groups.filter((group) => group.children.length));
    if (matchingPlaces.some((index) => String(index) === selected)) placeSelect.value = selected;
    placeSelect.disabled = !matchingPlaces.length;
    searchResult.textContent = terms.length ? matchingPlaces.length ? `找到 ${matchingPlaces.length} 处` : '没有匹配地点' : '';
  }
  filterPlaces();
  const mapPointers = new Map();
  let mapDrag = null, mapPinch = null, mapMulti = false, suppressMapClick = false, zoomToSelection = false;
  const drawFullMap = () => {
    const observing = controls.state.observing;
    map.drawFull(controls.focusPosition, controls.state.yaw, waypoint, observing ? null : navigation?.route, observing ? null : navigation?.destination, mapView);
    zoomLevel.textContent = `${mapView.zoom.toFixed(1).replace(/\.0$/, '')}×`;
    zoomIn.disabled = mapView.zoom >= 16;
    zoomOut.disabled = mapView.zoom <= 1;
  };
  const flyLabel = flyButton.querySelector('span');
  const observeLabel = observeButton.querySelector('span');
  const viewLabel = viewButton.querySelector('span');
  const driveLabel = driveButton.querySelector('span');
  const soundLabel = soundButton.querySelector('span');
  if (!flyLabel || !observeLabel || !viewLabel || !driveLabel || !soundLabel || !instructions) throw new Error('城市界面缺少漫游控制或操作提示');
  function pauseSound(promise) {
    void promise.catch((error) => {
      soundLabel.textContent = '声音暂停失败';
      soundButton.setAttribute('aria-label', `环境声暂停失败，点击${sound.enabled ? '关闭' : '开启'}环境声`);
      soundButton.title = error.message;
      console.error(error);
    });
  }
  function soundError(error) {
    pauseSound(sound.disable());
    soundLabel.textContent = '重试声音';
    soundButton.setAttribute('aria-pressed', 'false');
    soundButton.setAttribute('aria-label', '环境声播放失败，点击重试');
    soundButton.title = error.message;
    console.error(error);
  }
  async function enableSound() {
    soundButton.disabled = true;
    try {
      await sound.enable();
      if (document.hidden) pauseSound(sound.suspend());
      if (!sound.enabled) return;
      soundLabel.textContent = '声音';
      soundButton.setAttribute('aria-pressed', 'true');
      soundButton.setAttribute('aria-label', '关闭环境声');
      soundButton.title = '关闭环境声（U）';
    } catch (error) { soundError(error); }
    finally { soundButton.disabled = false; }
  }
  function toggleSound() {
    if (!sound.enabled) { void enableSound(); return; }
    pauseSound(sound.disable());
    soundLabel.textContent = '声音';
    soundButton.setAttribute('aria-pressed', 'false');
    soundButton.setAttribute('aria-label', '开启环境声');
    soundButton.title = '开启环境声（U）';
  }
  element('start').addEventListener('click', () => { void enableSound(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      controls.clearInput();
      pauseSound(sound.suspend());
    }
    else void sound.resume().then(() => {
      if (sound.enabled) {
        soundLabel.textContent = '声音';
        soundButton.setAttribute('aria-label', '关闭环境声');
        soundButton.title = '关闭环境声（U）';
      }
    }).catch(soundError);
  });
  function toggleMap() {
    const opening = mapOverlay.hidden;
    mapOverlay.hidden = !opening;
    controls.state.started = !opening;
    element('hud').inert = opening;
    element('touch-controls').inert = opening;
    if (opening) {
      controls.clearInput();
      if (document.pointerLockElement) document.exitPointerLock();
      if (mapView.zoom > 1) mapView.centerOn(controls.focusPosition);
      waypoint = null;
      waypointName = null;
      placeSelect.value = '';
      placeSearch.value = '';
      filterPlaces();
      zoomToSelection = false;
      travelButton.disabled = true;
      observeAboveButton.disabled = true;
      lookAtButton.disabled = true;
      markButton.disabled = true;
      travelButton.textContent = controls.state.observing ? '镜头前往选点' : '前往选点';
      markButton.textContent = controls.state.observing ? '设为角色目的地' : '设为目的地';
      selection.textContent = '点击地图或使用方向键选点';
      drawFullMap();
      element('close-map').focus();
    } else {
      mapButton.focus();
    }
  }
  function toggleLibraryBook() {
    if (!city.library.borrowed) return;
    const opening = libraryBook.hidden;
    libraryBook.hidden = !opening;
    controls.state.started = !opening;
    element('hud').inert = opening;
    element('touch-controls').inert = opening;
    if (opening) {
      controls.clearInput();
      if (document.pointerLockElement) document.exitPointerLock();
      element('library-close').focus();
    } else libraryButton.focus();
  }
  function selectCanopyBook(index) {
    canopySelections.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    canopyPages.forEach((page, i) => { page.hidden = i !== index; });
  }
  function closeCanopyReader() {
    canopyReader.hidden = true;
    element('hud').inert = false;
    element('touch-controls').inert = false;
    controls.state.started = true;
    driveButton.focus();
  }
  function openCanopyReader() {
    if (!controls.state.started || controls.state.observing || controls.state.mode !== 'walk') return;
    selectCanopyBook(0);
    canopyReader.hidden = false;
    controls.state.started = false;
    controls.clearInput();
    if (document.pointerLockElement) document.exitPointerLock();
    element('hud').inert = true;
    element('touch-controls').inert = true;
    canopyClose.focus();
  }
  window.addEventListener('city-canopy-reading', openCanopyReader);
  window.addEventListener('city-vector-demonstrate', () => city.vectorLab.start());
  window.addEventListener('city-aether-shopping', () => city.aetherShopping.interact(controls.position));
  canopyClose.addEventListener('click', closeCanopyReader);
  canopySelections.forEach((button, index) => button.addEventListener('click', () => selectCanopyBook(index)));
  function selectWaypoint(x, z, name = null, height) {
    waypoint = { x: THREE.MathUtils.clamp(x, -city.limit, city.limit), z: THREE.MathUtils.clamp(z, -city.limit, city.limit), ...(height === undefined ? {} : { height }) };
    waypointName = name;
    if (!name) placeSelect.value = '';
    zoomToSelection = true;
    selection.textContent = `已选：${name || city.districtAt(waypoint.x, waypoint.z)} (${Math.round(waypoint.x)}, ${Math.round(waypoint.z)})`;
    travelButton.disabled = false;
    observeAboveButton.disabled = false;
    lookAtButton.disabled = false;
    markButton.disabled = false;
    drawFullMap();
  }
  function selectPlace(index) {
    const [name, x, z, , height] = map.places[index];
    placeSelect.value = String(index);
    mapView.zoomAt(Math.max(4, mapView.zoom));
    mapView.centerOn({ x, z });
    selectWaypoint(x, z, name, height);
  }
  window.addEventListener('city-hub-guide', (event) => {
    if (!controls.state.started || controls.state.observing || controls.state.mode !== 'walk') return;
    const index = map.places.findIndex(([name]) => name === event.detail);
    if (index < 0) throw new Error(`城市导览缺少地点：${event.detail}`);
    toggleMap();
    selectPlace(index);
  });
  placeSelect.addEventListener('change', () => {
    if (placeSelect.value) selectPlace(Number(placeSelect.value));
  });
  placeSearch.addEventListener('input', filterPlaces);
  placeSearch.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    if (placeSearch.value.trim() && matchingPlaces.length) selectPlace(matchingPlaces[0]);
    event.preventDefault();
  });
  function mapPosition(event) {
    const bounds = mapCanvas.getBoundingClientRect();
    return { u: (event.clientX - bounds.left) / bounds.width, v: (event.clientY - bounds.top) / bounds.height };
  }
  function pinchGeometry() {
    const [a, b] = [...mapPointers.values()];
    return { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  mapCanvas.addEventListener('click', (event) => {
    if (suppressMapClick) { suppressMapClick = false; return; }
    const { u, v } = mapPosition(event), point = mapView.worldAt(u, v);
    selectWaypoint(point.x, point.z);
  });
  mapCanvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    mapCanvas.setPointerCapture(event.pointerId);
    if (mapPointers.size === 1) {
      mapMulti = false;
      suppressMapClick = false;
      mapDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, center: mapView.center, span: mapView.span, moved: false };
    } else {
      mapMulti = true;
      mapDrag = null;
      mapPinch = pinchGeometry();
      suppressMapClick = true;
    }
  });
  mapCanvas.addEventListener('pointermove', (event) => {
    if (!mapPointers.has(event.pointerId)) return;
    mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (mapPinch && mapPointers.size >= 2) {
      const next = pinchGeometry();
      if (mapPinch.distance > 0 && next.distance > 0) {
        const before = mapPosition(mapPinch), after = mapPosition(next), anchor = mapView.worldAt(before.u, before.v);
        mapView.zoomAt(mapView.zoom * next.distance / mapPinch.distance, before.u, before.v);
        const moved = mapView.worldAt(after.u, after.v), center = mapView.center;
        mapView.centerOn({ x: center.x + anchor.x - moved.x, z: center.z + anchor.z - moved.z });
        zoomToSelection = false;
        drawFullMap();
      }
      mapPinch = next;
      return;
    }
    if (!mapDrag || event.pointerId !== mapDrag.id) return;
    const dx = event.clientX - mapDrag.x, dy = event.clientY - mapDrag.y;
    if (!mapDrag.moved && Math.hypot(dx, dy) < 5) return;
    mapDrag.moved = true;
    zoomToSelection = false;
    const bounds = mapCanvas.getBoundingClientRect();
    mapView.centerOn({ x: mapDrag.center.x - dx / bounds.width * mapDrag.span, z: mapDrag.center.z - dy / bounds.height * mapDrag.span });
    drawFullMap();
  });
  function finishMapDrag(event) {
    if (!mapPointers.delete(event.pointerId)) return;
    if (mapMulti) suppressMapClick = true;
    else if (mapDrag && event.pointerId === mapDrag.id) suppressMapClick = mapDrag.moved;
    if (mapPointers.size >= 2) mapPinch = pinchGeometry();
    else mapPinch = null;
    if (!mapPointers.size || mapMulti) mapDrag = null;
  }
  mapCanvas.addEventListener('pointerup', finishMapDrag);
  mapCanvas.addEventListener('pointercancel', finishMapDrag);
  mapCanvas.addEventListener('lostpointercapture', finishMapDrag);
  mapCanvas.addEventListener('wheel', (event) => {
    const { u, v } = mapPosition(event);
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
    mapView.zoomAt(mapView.zoom * Math.exp(-pixels * 0.002), u, v);
    zoomToSelection = false;
    drawFullMap();
    event.preventDefault();
  }, { passive: false });
  zoomIn.addEventListener('click', () => {
    mapView.zoomAt(mapView.zoom * 2);
    if (zoomToSelection) mapView.centerOn(waypoint);
    zoomToSelection = false;
    drawFullMap();
  });
  zoomOut.addEventListener('click', () => { mapView.zoomAt(mapView.zoom / 2); zoomToSelection = false; drawFullMap(); });
  element('map-recenter').addEventListener('click', () => { mapView.centerOn(controls.focusPosition); zoomToSelection = false; drawFullMap(); });
  element('map-reset').addEventListener('click', () => { mapView.zoomAt(1); zoomToSelection = false; drawFullMap(); });
  mapCanvas.addEventListener('keydown', (event) => {
    const directions = { ArrowLeft: [-45, 0], ArrowRight: [45, 0], ArrowUp: [0, -45], ArrowDown: [0, 45] };
    if (!directions[event.code]) return;
    const [dx, dz] = directions[event.code];
    const point = waypoint || controls.focusPosition;
    mapView.reveal({ x: point.x + dx / mapView.zoom, z: point.z + dz / mapView.zoom });
    selectWaypoint(point.x + dx / mapView.zoom, point.z + dz / mapView.zoom);
    event.preventDefault();
  });
  travelButton.addEventListener('click', () => {
    const height = controls.state.mode === 'walk' && waypoint?.height !== undefined ? waypoint.height + PLAYER_EYE_HEIGHT : undefined;
    if (waypoint && controls.travelTo(waypoint.x, waypoint.z, height)) toggleMap();
    else selection.textContent = controls.state.travelNotice || controls.state.driveNotice || '该位置附近没有安全落脚点';
  });
  observeAboveButton.addEventListener('click', () => {
    if (waypoint && controls.observeFromAbove(waypoint.x, waypoint.z)) toggleMap();
    else selection.textContent = controls.state.travelNotice || controls.state.driveNotice || '无法开启观察镜头';
  });
  lookAtButton.addEventListener('click', () => {
    if (waypoint && controls.lookAtWaypoint(waypoint.x, waypoint.z, waypoint.height)) toggleMap();
    else selection.textContent = controls.state.travelNotice || controls.state.driveNotice || '无法开启观察镜头';
  });
  markButton.addEventListener('click', () => {
    if (!waypoint) return;
    if (!tracker) tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
    destinationLabel = waypointName || city.districtAt(waypoint.x, waypoint.z);
    tracker.setDestination(waypoint);
    navigation = tracker.update(controls.position, controls.state.mode);
    clearButton.disabled = false;
    toggleMap();
  });
  clearButton.addEventListener('click', () => {
    tracker.clear();
    destinationLabel = null;
    navigation = null;
    navigationStatus.hidden = true;
    clearButton.disabled = true;
    selection.textContent = '目的地已清除，可重新选点';
    drawFullMap();
  });
  mapButton.addEventListener('click', toggleMap);
  element('close-map').addEventListener('click', toggleMap);
  const toggleWeather = () => weatherButton.setAttribute('aria-pressed', String(city.toggleWeather()));
  function honk() {
    if (!controls.state.started || controls.state.observing || controls.state.mode !== 'drive') return;
    city.honk(controls.position);
    try { sound.horn(); } catch (error) { soundError(error); }
  }
  window.addEventListener('keydown', (event) => {
    if (!canopyReader.hidden) {
      if (event.code === 'Escape') {
        closeCanopyReader();
        event.preventDefault();
      } else if (event.key === 'Tab') {
        const first = canopyClose, last = canopySelections[canopySelections.length - 1];
        if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
        else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
      }
      return;
    }
    if (event.target === placeSelect || event.target === placeSearch) return;
    if (event.code === 'KeyG' && !event.defaultPrevented && !event.repeat && !controls.state.observing && city.library.borrowed && (controls.state.started || !libraryBook.hidden)) {
      toggleLibraryBook();
      event.preventDefault();
    } else if (event.code === 'Escape' && !libraryBook.hidden) {
      toggleLibraryBook();
      event.preventDefault();
    } else if (event.code === 'KeyM' && !event.repeat && (controls.state.started || !mapOverlay.hidden)) {
      toggleMap();
      event.preventDefault();
    } else if (event.code === 'KeyT' && !event.repeat && controls.state.started) {
      city.advanceTime();
      event.preventDefault();
    } else if (event.code === 'KeyR' && !event.repeat && controls.state.started) {
      toggleWeather();
      event.preventDefault();
    } else if (event.code === 'KeyU' && !event.repeat && controls.state.started && !soundButton.disabled) {
      toggleSound();
      event.preventDefault();
    } else if (event.code === 'KeyH' && !event.repeat && controls.state.started && !controls.state.observing && controls.state.mode === 'drive') {
      honk();
      event.preventDefault();
    }
  });
  flyButton.addEventListener('click', () => controls.toggleFlight());
  observeButton.addEventListener('click', () => controls.toggleObservation());
  observeTravelButton.addEventListener('click', () => { if (controls.travelToObservation()) observeButton.focus(); });
  horizontalFlightButton.addEventListener('click', () => controls.toggleHorizontalFlight());
  flightOverviewButton.addEventListener('click', () => controls.toggleFlightOverview());
  viewButton.addEventListener('click', () => controls.toggleView());
  driveButton.addEventListener('click', () => controls.toggleDrive());
  const touchInteract = document.getElementById('touch-interact');
  if (touchInteract) touchInteract.addEventListener('click', () => controls.toggleDrive());
  libraryButton.addEventListener('click', toggleLibraryBook);
  element('library-close').addEventListener('click', toggleLibraryBook);
  timeButton.addEventListener('click', () => city.advanceTime());
  weatherButton.addEventListener('click', toggleWeather);
  soundButton.addEventListener('click', toggleSound);
  touchLess.addEventListener('click', () => controls.adjustPerspective(-1));
  touchMore.addEventListener('click', () => controls.adjustPerspective(1));
  touchJump.addEventListener('click', () => controls.jump());
  touchHorn.addEventListener('click', honk);
  for (const [id, value] of [['touch-up', 1], ['touch-down', -1]]) {
    const button = element(id);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      controls.setVertical(value);
    });
    const release = () => controls.setVertical(0);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }
  let lastMode = '', lastAdjustment = '';
  function update() {
    const { mode, view, observing, landingBlocked, driveNotice, driveSpeed } = controls.state;
    libraryButton.hidden = !city.library.borrowed || observing;
    crosshair.classList.toggle('far-player', !observing && view === 'third' && controls.state.pitch <= 0 &&
      camera.position.distanceToSquared(controls.position) > 40 ** 2);
    const rail = city.railService;
    const bus = city.busService;
    const current = `${mode},${view},${observing},${controls.state.dragLook},${controls.state.horizontalFlight},${controls.state.flightOverview},${controls.state.groundOverview}`;
    if (current !== lastMode) {
      const flying = mode === 'fly' || observing;
      altitude.hidden = !flying;
      horizontalFlightButton.hidden = !flying;
      horizontalFlightButton.setAttribute('aria-pressed', String(controls.state.horizontalFlight));
      flightOverviewButton.hidden = !flying && !(view === 'third' && ['walk', 'drive', 'bike'].includes(mode));
      flightOverviewButton.setAttribute('aria-pressed', String(controls.state.flightOverview || controls.state.groundOverview));
      touchJump.hidden = mode !== 'walk' || observing;
      touchHorn.hidden = mode !== 'drive' || observing;
      touchAdjust.hidden = !flying && view !== 'third';
      touchLess.setAttribute('aria-label', flying ? '降低飞行速度' : '缩短镜头距离');
      touchMore.setAttribute('aria-label', flying ? '提高飞行速度' : '拉远镜头距离');
      flyButton.hidden = observing || mode === 'lift';
      viewButton.hidden = driveButton.hidden = observing;
      observeTravelButton.hidden = !observing;
      observeLabel.textContent = observing ? '返回角色' : '观察';
      observeButton.setAttribute('aria-pressed', String(observing));
      minimap.setAttribute('aria-label', observing ? '附近街区和观察镜头位置' : '附近街区和玩家位置');
      flyLabel.textContent = mode === 'fly' ? '着陆' : '飞行';
      viewLabel.textContent = view === 'third' ? '第一人称' : '第三人称';
      driveLabel.textContent = mode === 'lift' ? '电梯' : mode === 'drive' || mode === 'bike' || mode === 'train' || mode === 'bus' ? '下车' : '互动';
      flyButton.setAttribute('aria-pressed', String(mode === 'fly'));
      instructions.textContent = observing
        ? `W A S D 移动镜头 · I J K L 环视 · Space / C 升降 · B 俯瞰 · H ${controls.state.horizontalFlight ? '视向移动' : '水平移动'} · 滚轮或 − / = 调速 · G 前往观察位置 · O 返回角色 · M 地图`
        : mode === 'lift'
        ? 'W A S D 在轿厢内移动 · I J K L 环视 · V 视角 · E 控制电梯 · 到站开门后步行离开'
        : mode === 'bike' || mode === 'drive'
        ? `W 前进 · S 刹车 / 倒车 · A D 转向 · I J K L 环视 · Shift 加速${mode === 'drive' ? ' · H 鸣笛' : ''} · V 视角${view === 'third' ? ' · [ ] 调距离 · B 俯瞰' : ''} · O 观察 · E 下车 · M 地图 · R 降雨`
        : mode === 'fly'
        ? `W A S D 飞行 · I J K L 环视 · Space / C 升降 · B 俯瞰 / 恢复 · H ${controls.state.horizontalFlight ? '切换视向飞行' : '切换水平飞行'} · 滚轮或 − / = 调速 · Alt 慢速 · Shift 加速${view === 'third' ? ' · [ ] 或 Shift + 滚轮调距离' : ''} · V 视角 · O 观察 · R 降雨`
        : `W A S D 移动 · ${mode === 'walk' ? 'Alt 慢行 · Space 跳跃 · ' : ''}${controls.state.dragLook ? '拖动或 I J K L 环视' : '鼠标或 I J K L 环视'}${view === 'third' ? ' · 滚轮或 [ ] 调距离' : ''} · V 视角${mode === 'walk' && view === 'third' ? ' · B 俯瞰' : ''} · F 飞行 · O 观察 · E 互动 / 上下车 · M 地图 · T 时段 · R 降雨`;
      lastMode = current;
    }
    const terminalHint = !observing && (mode === 'train' && rail.doorsOpen && rail.stopName !== '中央车站' || mode === 'bus' && bus.doorsOpen && bus.terminal);
    const hubGuide = cityHubGuideAt(controls.position);
    const activityHint = !observing && mode === 'walk' ? (canReadCanopyBooks(controls.position) ? '精选书桌 · 按 E 或点击互动阅读' : '') || city.vectorLab.hint(controls.position) || city.greenwayLab.hint(controls.position) || city.prism.hint(controls.position) || city.helio.hint(controls.position) || city.atelier.hint(controls.position) || city.aqua.hint(controls.position) || city.nestHome.hint(controls.position) || city.loopWorks.hint(controls.position) || city.westMaterial.hint(controls.position) || city.harbor.hint(controls.position) || city.drift.hint(controls.position) || city.cove.hint(controls.position) || city.signalStudio.hint(controls.position) || city.weave.hint(controls.position) || city.spoke.hint(controls.position) || city.via.hint(controls.position) || city.veil.hint(controls.position) || city.atlas.hint(controls.position) || city.shell.hint(controls.position) || city.aero.hint(controls.position) || city.rinse.hint(controls.position) || city.court.hint(controls.position) || city.mosaic.hint(controls.position) || city.zenith.hint(controls.position) || city.verde.hint(controls.position) || city.hover.hint(controls.position) || city.grain.hint(controls.position) || city.volt.hint(controls.position) || city.lume.hint(controls.position) || city.iris.hint(controls.position) || city.circuit.hint(controls.position) || city.form.hint(controls.position) || city.relay.hint(controls.position) || city.core.hint(controls.position) || city.grid.hint(controls.position) || city.railExhibit.hint(controls.position) || city.access.hint(controls.position) || city.pluvia.hint(controls.position) || city.coastalRest.hint(controls.position) || city.coastLab.hint(controls.position) || city.bayCoastCenter.hint(controls.position) || city.aetherShopping.hint(controls.position) || (hubGuide ? `城市导览 · ${hubGuide.label} · 按 E 或点击互动查看地图` : '') || city.basketball.hint(controls.position) || city.lightArt.hint(controls.position) || city.arcade.hint(controls.position) || city.showroom.hint(controls.position) || city.library.hint(controls.position) || city.fitness.hint(controls.position) || city.transitHall.hint(controls.position) || city.neighborhoodMaker.hint(controls.position) || city.cafe.hint(controls.position) : '';
    notice.hidden = !(landingBlocked && !observing) && !driveNotice && !terminalHint && !activityHint;
    notice.textContent = landingBlocked && !observing ? '附近没有安全的落脚位置' : driveNotice || (terminalHint ? mode === 'bus' ? '公交已到终点，请走到车门按 E 下车' : '终点站台位于车厢中部的车门旁，按 E 下车' : activityHint);
    const height = Math.max(0, controls.focusPosition.y - (observing ? 0 : 1.7));
    const trainActivity = rail.stopName ? `停靠 ${rail.stopName} · 车门${rail.doorsOpen ? '已开' : '关闭'}` : `乘坐列车 · 下一站 ${rail.nextStop}`;
    const busActivity = bus.stopName ? `停靠 ${BUS_STOP_NAMES[bus.stopName] || bus.stopName} · 车门${bus.doorsOpen ? '已开' : '关闭'}` : `乘坐公交 · 下一站 ${BUS_STOP_NAMES[bus.nextStop] || bus.nextStop}`;
    const speed = observing ? controls.state.observeSpeed : controls.state.flySpeed;
    const flySpeed = speed < 10 ? speed.toFixed(1) : Math.round(speed);
    const activity = observing ? `自由观察 ${Math.round(height)} 米 · ${flySpeed} m/s` : mode === 'fly' ? `飞行 ${Math.round(height)} 米 · ${flySpeed} m/s` : mode === 'drive' ? `驾驶 ${Math.round(driveSpeed)} 公里/小时` : mode === 'bike' ? `骑行 ${Math.round(driveSpeed)} 公里/小时` : mode === 'train' ? trainActivity : mode === 'bus' ? busActivity : mode === 'lift' ? `观景电梯 · ${Math.round(height)} 米` : '步行';
    status.textContent = observing ? activity : `${activity} · ${view === 'third' ? '第三人称' : '第一人称'}`;
    const adjustment = observing || mode === 'fly' ? `速度 ${flySpeed}m/s` : `距离 ${controls.state.followDistance.toFixed(1)}m`;
    if (adjustment !== lastAdjustment) {
      touchValue.textContent = adjustment;
      lastAdjustment = adjustment;
    }
    const hour = city.hour;
    const minutes = Math.floor(hour * 60);
    const label = hour >= 5 && hour < 8 ? '清晨' : hour >= 8 && hour < 17 ? '白天' : hour >= 17 && hour < 20 ? '黄昏' : '夜间';
    clock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')} · ${label}${city.raining ? ' · 雨' : ''}`;
    if (tracker && navigation) navigation = tracker.update(controls.position, mode);
    navigationStatus.hidden = !navigation || observing;
    if (navigation && !observing) {
      const { destination, route } = navigation;
      const dx = destination.x - controls.position.x, dz = destination.z - controls.position.z;
      const heightDifference = mode === 'walk' && route?.ok && route.end.connected && route.end.point.height !== undefined ? controls.position.y - PLAYER_EYE_HEIGHT - route.end.point.height : 0;
      const distance = Math.hypot(dx, dz, heightDifference);
      const guidance = route?.ok && mode !== 'lift' ? roadGuidance(controls.position, route.path, { mode, areas: walkingNavigationAreas(city.map), start: route.start, end: route.end }) : null;
      const nearRoadEnd = guidance && Math.hypot(controls.position.x - route.end.point.x, controls.position.z - route.end.point.z) < 8;
      const offRouteEnd = route?.ok && !route.end.connected && route.end.distance > (route.end.walkArea ? 1.5 : 5);
      const reached = distance < 8 && Math.abs(heightDifference) < 1.5 && !guidance?.joining && !guidance?.joiningEnd && !offRouteEnd;
      const target = !guidance || reached || nearRoadEnd && offRouteEnd ? destination : guidance.target;
      const bearing = Math.atan2(controls.position.x - target.x, controls.position.z - target.z);
      destinationArrow.style.transform = `rotate(${controls.state.yaw - bearing}rad)`;
      destinationName.textContent = `目的地 · ${destinationLabel}`;
      destinationDistance.textContent = `直线距离 ${distance >= 1000 ? `${(distance / 1000).toFixed(1)} 公里` : `${Math.round(distance)} 米`}`;
      if (mode === 'fly') navigationDetail.textContent = '飞行方向提示，未规划道路路线';
      else if (mode === 'lift') navigationDetail.textContent = '电梯到站后继续规划道路路线';
      else if (mode === 'train' || mode === 'bus') navigationDetail.textContent = `乘坐${mode === 'train' ? '列车' : '公交'}中，下车后继续规划道路路线`;
      else if (!route.ok) navigationDetail.textContent = `${route.reason}；仅显示直线方向`;
      else if (reached) navigationDetail.textContent = '已到达目的地附近';
      else {
        const notes = [];
        const network = mode === 'walk' ? '路线' : '道路';
        if (guidance.rejoining) {
          const rx = guidance.road.point.x - controls.position.x, rz = guidance.road.point.z - controls.position.z;
          notes.push(`附近${network}在${compassDirection(rx, rz)}约 ${Math.round(guidance.road.distance)} 米，${guidance.inWalkArea ? '接近路线请自行绕开障碍' : '路线外请自行寻找通道'}`);
        } else if (nearRoadEnd && offRouteEnd) notes.push(`已到目的地附近${network}，路线外请自行寻找通道并绕开障碍`);
        else if (guidance.joining) notes.push('沿路线前往步道，注意周围障碍');
        else if (guidance.turn) {
          const next = guidance.turn.distance < 8 ? relativeTurn(controls.state.yaw, controls.position, target) : guidance.turn.direction;
          const action = next === 'left' ? '左转' : next === 'right' ? '右转' : next === 'uturn' ? '掉头' : '前行';
          notes.push(guidance.turn.distance < 8 ? `沿箭头${action}` : `沿路线前行约 ${Math.round(guidance.turn.distance / 5) * 5} 米后${action}`);
        } else notes.push(`沿${network}前行`);
        if (offRouteEnd && !nearRoadEnd) notes.push(`目的地附近${network}在${compassDirection(route.end.point.x - destination.x, route.end.point.z - destination.z)}约 ${Math.round(route.end.distance)} 米`);
        navigationDetail.textContent = notes.join('；');
      }
    }
    return observing ? null : navigation;
  }
  return { soundError, update };
}

async function startCity() {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const app = element('app');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 3000);
  camera.position.set(CITY_START.x, PLAYER_EYE_HEIGHT, CITY_START.z);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const reflectionRoom = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(reflectionRoom, 0.04).texture;
  reflectionRoom.dispose();
  pmrem.dispose();
  app.appendChild(renderer.domElement);
  // 加载进度百分比
  const loadPercent = document.getElementById("load-percent");
  let progress = 0;
  const progressTimer = setInterval(() => {
    progress = Math.min(progress + Math.random() * 8 + 2, 92);
    if (loadPercent) loadPercent.textContent = Math.floor(progress) + "%";
  }, 180);

  await Promise.all([loadTreeModels(), loadUrbanLandmarks(), loadPlayerAvatarModel(), loadDetailedPedestrianModels()]);

  const city = createCity(scene);
  const synchronizeLights = createPointLightStabilizer(scene, camera);
  city.enableDetailedPedestrians(camera);
  const controls = createControls({
    canvas: renderer.domElement,
    camera,
    scene,
    city,
    intro: element('intro'),
    start: element('start'),
    hud: element('hud'),
    touchControls: element('touch-controls'),
    joystick: element('joystick'),
    knob: element('joystick-knob'),
  });
  const map = createMinimap(element('minimap'), element('district'), element('street-location'), city, element('world-map-canvas'));
  const sound = createCityAudio(element('city-traffic-audio'), element('city-rain-audio'), element('city-orbit-audio'), city);
  const explorer = scene.getObjectByName('city explorer');
  if (!explorer) throw new Error('城市缺少漫游人物，无法连接脚步声音');
  explorer.addEventListener('footstep', ({ speed }) => sound.step(speed));
  explorer.add(city.library.book);
  explorer.add(city.cafe.cup);
  explorer.add(city.aetherShopping.carried);
  const updateInterface = connectInterface(controls, map, city, sound, camera);
  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  element('start').disabled = false;
  element('loading').hidden = true;
  clearInterval(progressTimer);
  if (loadPercent) loadPercent.textContent = "100%";


  let lastTime = 0;
  function frame(time) {
    try {
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
      lastTime = time;
      controls.update(delta);
      const walkingActivity = controls.state.started && controls.state.mode === 'walk' && !controls.state.observing;
      if (city.update(time / 1000, delta, controls.position, camera.position, camera, controls.focusPosition, walkingActivity, controls.state.mode, controls.flightPath)) renderer.shadowMap.needsUpdate = true;
      sound.update(delta, camera.position, controls.position);
      try { sound.drive(delta, controls.state.started && controls.state.mode === 'drive' && !controls.state.observing, controls.state.driveSpeed / 3.6, controls.vehicle.powertrain); }
      catch (error) { updateInterface.soundError(error); }
      if ((controls.state.mode === 'fly' || controls.state.observing) && controls.focusPosition.y > 350) {
        const overview = THREE.MathUtils.clamp((controls.focusPosition.y - 350) / 500, 0, 1);
        scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, 0.00045, overview);
      }
      controls.syncPassengerCamera(delta);
      synchronizeLights();
      if (controls.state.started) {
        const navigation = updateInterface.update();
        map.draw(controls.focusPosition, controls.state.yaw, navigation?.route, navigation?.destination);
      }
      renderCityScene(renderer, scene, camera);
      requestAnimationFrame(frame);
    } catch (error) {
      showError(error);
    }
  }
  requestAnimationFrame(frame);
}

startCity().catch(showError);
