import * as THREE from 'three';
import { detailedBuildingFactories, facadeTextures, setDetailedWindowLighting } from './building-details.js';
import { createFireStation } from './fire-station.js';
import { createLibraryLandmark } from './library-landmark.js';
import { createPoliceStation } from './police-station.js';
import { createMedicalCenter, setMedicalCenterLighting } from './medical-center.js';
import { createCentralOfficeLobby } from './central-office-lobby.js';
import { createCentralBusinessLobby } from './central-business-office.js';
import { BUSINESS_WORKSPACE, createBusinessWorkspace } from './business-workspace.js';
import { createNovaCityLobby } from './nova-city-lobby.js';
import { createCityHub } from './city-hub.js';
import { createCivicGallery } from './civic-gallery.js';
import { createRibbonStudio } from './ribbon-studio.js';
import { createVectorLab } from './vector-lab.js';
import { createAetherMarket } from './aether-market.js';
import { createNorthHouse } from './north-house.js';
import { createNorthHouseSky } from './north-house-sky.js';
import { createOneLumenLobby } from './one-lumen.js';
import { createHorizonFlorist } from './horizon-florist.js';
import { createOrbitSound } from './orbit-sound.js';
import { createGreenwayLab } from './greenway-lab.js';
import { createCanopyBooks } from './canopy-books.js';
import { createAuroraCafe } from './aurora-cafe.js';
import { createPrismLobby } from './prism-lab.js';
import { createWestMaterialLobby } from './west-material-lab.js';
import { createHelioLobby } from './helio-energy.js';
import { createAtelierLobby } from './atelier-studio.js';
import { createOfficeFlightShapes } from './office-flight-shapes.js';
import { createLanternFlightShapes } from './lantern-flight-shapes.js';

// The building kit uses metres. All parts, including entrance canopies, fit
// within the returned footprint so the street layout can use it for collisions.
const M = {
  foundation: new THREE.MeshStandardMaterial({ color: 0x343f45, roughness: 0.82, metalness: 0.16 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x929e9e, roughness: 0.74, metalness: 0.15 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x182c37, roughness: 0.4, metalness: 0.48 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x849ba1, roughness: 0.33, metalness: 0.75 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x42626b, roughness: 0.27, metalness: 0.3, emissive: 0x0a1b20, emissiveIntensity: 0.4 }),
  glassAlt: new THREE.MeshStandardMaterial({ color: 0x68838a, roughness: 0.29, metalness: 0.28, emissive: 0x102025, emissiveIntensity: 0.35 }),
  blueGlass: new THREE.MeshStandardMaterial({ color: 0x466d7e, roughness: 0.25, metalness: 0.32, emissive: 0x0a1b24, emissiveIntensity: 0.35 }),
  blueAlt: new THREE.MeshStandardMaterial({ color: 0x7393a0, roughness: 0.28, metalness: 0.3, emissive: 0x12262d, emissiveIntensity: 0.35 }),
  greenGlass: new THREE.MeshStandardMaterial({ color: 0x54776d, roughness: 0.29, metalness: 0.3, emissive: 0x10221b, emissiveIntensity: 0.35 }),
  greenAlt: new THREE.MeshStandardMaterial({ color: 0x79988b, roughness: 0.3, metalness: 0.28, emissive: 0x15271e, emissiveIntensity: 0.35 }),
  silverGlass: new THREE.MeshStandardMaterial({ color: 0x607981, roughness: 0.28, metalness: 0.32, emissive: 0x172429, emissiveIntensity: 0.3 }),
  silverAlt: new THREE.MeshStandardMaterial({ color: 0x8a9da0, roughness: 0.27, metalness: 0.3, emissive: 0x1a292c, emissiveIntensity: 0.3 }),
  lit: new THREE.MeshStandardMaterial({ color: 0x728c8c, roughness: 0.42, metalness: 0.12, emissive: 0x5c4935, emissiveIntensity: 0.38 }),
  cool: new THREE.MeshStandardMaterial({ color: 0x8acdd2, roughness: 0.28, metalness: 0.36, emissive: 0x226976, emissiveIntensity: 0.75 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xffe4b8, roughness: 0.36, metalness: 0.12, emissive: 0xa8703c, emissiveIntensity: 1 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x365d4b, roughness: 0.9 }),
  foliageLight: new THREE.MeshStandardMaterial({ color: 0x5e8766, roughness: 0.88 }),
  lobbyGlass: new THREE.MeshStandardMaterial({ color: 0xb1cbd0, roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.25, depthWrite: false }),
  lobbyWall: new THREE.MeshStandardMaterial({ color: 0xb5bbb3, emissive: 0xd0ba96, emissiveIntensity: 0, roughness: 0.84 }),
  lobbyWood: new THREE.MeshStandardMaterial({ color: 0x876e59, emissive: 0x7c5736, emissiveIntensity: 0, roughness: 0.75 }),
};
M.foundation.map = facadeTextures.concrete;
M.stone.map = facadeTextures.concrete;
const dayWindows = new THREE.Color(0x728c8c), nightWindows = new THREE.Color(0xb49d82);

export function setBuildingLighting(night) {
  setMedicalCenterLighting(night);
  M.lit.color.copy(dayWindows).lerp(nightWindows, night);
  M.lit.emissiveIntensity = 0.38 + night * 2.1;
  M.cool.emissiveIntensity = 0.75 + night * 0.6;
  M.warm.emissiveIntensity = 1 + night * 0.6;
  M.lobbyWall.emissiveIntensity = night * 0.24;
  M.lobbyWood.emissiveIntensity = night * 0.16;
  setDetailedWindowLighting(night);
}

const PALETTES = {
  blue: [M.blueGlass, M.blueAlt, M.lit],
  green: [M.greenGlass, M.greenAlt, M.lit],
  silver: [M.silverGlass, M.silverAlt, M.lit],
  teal: [M.glass, M.glassAlt, M.lit],
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const LOBBY_POT = new THREE.CylinderGeometry(0.32, 0.25, 0.48, 12);
const LOBBY_LEAF = new THREE.SphereGeometry(1, 10, 7);
const TMP = new THREE.Object3D();

function box(parent, material, size, position, name = '') {
  const obj = new THREE.Mesh(UNIT_BOX, material);
  obj.scale.set(...size);
  obj.position.set(...position);
  obj.name = name;
  parent.add(obj);
  return obj;
}

function chamfered(parent, material, width, depth, height, bottom, corner = 0.6, recess = 0, opening = null) {
  const x = width / 2, z = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + corner, -z);
  if (recess) {
    shape.lineTo(-3.3, -z);
    shape.lineTo(-3.3, -z + recess);
    shape.lineTo(3.3, -z + recess);
    shape.lineTo(3.3, -z);
  }
  shape.lineTo(x - corner, -z);
  shape.lineTo(x, -z + corner);
  shape.lineTo(x, z - corner);
  shape.lineTo(x - corner, z);
  shape.lineTo(-x + corner, z);
  shape.lineTo(-x, z - corner);
  shape.lineTo(-x, -z + corner);
  shape.closePath();
  if (opening) {
    const hole = new THREE.Path();
    hole.moveTo(opening.minX, -opening.minZ);
    hole.lineTo(opening.maxX, -opening.minZ);
    hole.lineTo(opening.maxX, -opening.maxZ);
    hole.lineTo(opening.minX, -opening.maxZ);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const obj = new THREE.Mesh(geometry, material);
  obj.position.y = bottom;
  parent.add(obj);
  return obj;
}

function instances(parent, material, items, name = '') {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(UNIT_BOX, material, items.length);
  mesh.name = name;
  for (let i = 0; i < items.length; i++) {
    const { x, y, z, sx, sy, sz, angle = 0 } = items[i];
    TMP.position.set(x, y, z);
    TMP.rotation.set(0, angle, 0);
    TMP.scale.set(sx, sy, sz);
    TMP.updateMatrix();
    mesh.setMatrixAt(i, TMP.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
}

function addFacade(parent, width, depth, bottom, height, seed = 0, palette = PALETTES.teal, opening = 0) {
  // Individual window panes are grouped into three instanced meshes, retaining
  // depth and intentional light variation without one draw call per window.
  const panes = [[], [], []];
  const mullions = [];
  const floors = Math.max(1, Math.floor(height / 3.2));
  const floorHeight = height / floors;
  for (let side = 0; side < 4; side++) {
    const front = side < 2;
    const span = (front ? width : depth) - 1.5;
    const cols = Math.max(2, Math.floor(span / 1.45));
    const unit = span / cols;
    for (let row = 0; row < floors; row++) {
      for (let col = 0; col < cols; col++) {
        const index = (row * 17 + col * 37 + side * 29 + seed * 13 + row * col * 3) % 23;
        const collection = index < 3 ? panes[2] : index < 13 ? panes[1] : panes[0];
        let p = -span / 2 + (col + 0.5) * unit;
        let paneWidth = unit - 0.11;
        if (side === 0 && opening) {
          const left = p - paneWidth / 2, right = p + paneWidth / 2;
          if (left < opening && right > -opening) {
            if (left >= -opening && right <= opening) continue;
            const edge = p < 0 ? Math.min(right, -opening) : Math.max(left, opening);
            paneWidth = p < 0 ? edge - left : right - edge;
            if (paneWidth < 0.08) continue;
            p = p < 0 ? (left + edge) / 2 : (edge + right) / 2;
          }
        }
        const y = bottom + (row + 0.5) * floorHeight;
        if (front) {
          const z = (side === 0 ? 1 : -1) * (depth / 2 + 0.018);
          collection.push({ x: p, y, z, sx: paneWidth, sy: floorHeight - 0.22, sz: 0.035 });
          mullions.push({ x: p, y: y + floorHeight * 0.16, z: z + Math.sign(z) * 0.03, sx: Math.max(0.03, paneWidth - 0.02), sy: 0.045, sz: 0.03 });
        } else {
          const x = (side === 2 ? 1 : -1) * (width / 2 + 0.018);
          collection.push({ x, y, z: p, sx: 0.035, sy: floorHeight - 0.22, sz: unit - 0.11 });
          mullions.push({ x: x + Math.sign(x) * 0.03, y: y + floorHeight * 0.16, z: p, sx: 0.03, sy: 0.045, sz: unit - 0.13 });
        }
      }
    }
  }
  instances(parent, palette[0], panes[0], 'cool curtain wall');
  instances(parent, palette[1], panes[1], 'reflective curtain wall');
  instances(parent, palette[2], panes[2], 'lit offices');
  instances(parent, M.frame, mullions, 'window transoms');
}

function wall(parent, width, depth, bottom, height, seed = 0, palette = PALETTES.teal) {
  chamfered(parent, M.dark, width, depth, height, bottom);
  addFacade(parent, width, depth, bottom, height, seed, palette);
}

function band(parent, width, depth, y, color = M.frame, thickness = 0.16) {
  box(parent, color, [width, thickness, depth], [0, y, 0]);
}

function addCorners(parent, width, depth, bottom, height, material = M.frame, inset = 0.5) {
  const pieces = [];
  for (const x of [-width / 2 + inset, width / 2 - inset]) {
    for (const z of [-depth / 2 + inset, depth / 2 - inset]) {
      pieces.push({ x, y: bottom + height / 2, z, sx: 0.22, sy: height, sz: 0.22 });
    }
  }
  instances(parent, material, pieces, 'corner mullions');
}

function addPodiumCharacter(parent, width, depth, style) {
  const face = (depth - 2.4) / 2;
  const flank = (width - 0.8) / 2 - 2.7;
  const trim = [], panels = [], lights = [];
  if (style === 1) {
    const shrubs = [];
    for (const x of [-flank, flank]) for (const y of [1.0, 2.55]) {
      panels.push({ x, y, z: face + 0.22, sx: 3.6, sy: 0.27, sz: 0.48 });
      for (const dx of [-1.45, 1.45]) trim.push({ x: x + dx, y: y - 0.2, z: face + 0.12, sx: 0.08, sy: 0.2, sz: 0.3 });
      for (let i = 0; i < 9; i += 1) {
        shrubs.push([x - 1.5 + i * 0.375, y + 0.27 + (i % 3) * 0.04, face + 0.22 + (i % 2 ? 0.06 : -0.06), 0.22 + (i % 3) * 0.025]);
      }
    }
    const plants = new THREE.InstancedMesh(LOBBY_LEAF, M.foliageLight, shrubs.length);
    plants.name = 'planted facade shrubs';
    shrubs.forEach(([x, y, z, size], index) => {
      TMP.position.set(x, y, z); TMP.rotation.set(0, 0, 0); TMP.scale.set(size * 1.2, size, 0.23); TMP.updateMatrix();
      plants.setMatrixAt(index, TMP.matrix);
    });
    plants.instanceMatrix.needsUpdate = true;
    parent.add(plants);
  } else if (style === 2 || style === 5) {
    for (const x of [-flank, flank]) {
      for (let i = -2; i <= 2; i += 1) {
        trim.push({ x: x + i * 0.7, y: 2.24, z: face + 0.18, sx: style === 5 ? 0.18 : 0.1, sy: 3.22, sz: 0.4 });
      }
      panels.push({ x, y: 0.61, z: face + 0.10, sx: 3.5, sy: 0.20, sz: 0.22 });
      lights.push({ x, y: 3.86, z: face + 0.12, sx: 3.5, sy: 0.05, sz: 0.13 });
    }
  } else {
    for (const x of [-flank, flank]) {
      for (const y of [1.0, 1.65, 2.3, 2.95, 3.6]) {
        trim.push({ x, y, z: face + 0.17, sx: 3.7, sy: 0.08, sz: 0.38 });
      }
      for (const dx of [-1.85, 1.85]) panels.push({ x: x + dx, y: 2.3, z: face + 0.10, sx: 0.13, sy: 2.85, sz: 0.22 });
      lights.push({ x, y: 0.68, z: face + 0.13, sx: 3.6, sy: 0.05, sz: 0.12 });
    }
  }
  instances(parent, M.frame, trim, 'podium architectural trim');
  instances(parent, style === 1 ? M.stone : M.dark, panels, 'podium facade panels');
  instances(parent, style === 6 ? M.warm : M.cool, lights, 'podium facade lighting');
}

function addPodium(parent, width, depth, palette = PALETTES.teal, style = 0) {
  const w = width - 0.8;
  const d = depth - 2.4;
  chamfered(parent, M.foundation, width, depth, 0.36, 0, 0.55);
  chamfered(parent, M.dark, w, d, 4.15, 0.36, 0.55, 2.5);
  addFacade(parent, w, d, 0.5, 3.62, 3, palette, 3.3);
  band(parent, w + 0.2, d + 0.2, 4.56, M.frame, 0.22);
  band(parent, w + 0.22, d + 0.22, 4.73, M.cool, 0.055);
  // The glazed vestibule is a closed display behind the building's existing collision.
  const face = d / 2;
  box(parent, M.lobbyWall, [6.55, 0.07, 2.45], [0, 0.39, face - 1.25], 'vestibule floor');
  box(parent, M.lobbyWall, [6.45, 3.8, 0.07], [0, 2.25, face - 2.46], 'vestibule back wall');
  const feature = [M.lobbyWood, M.foliage, M.stone][style % 3];
  box(parent, feature, [3.35, 2.1, 0.07], [-1.35, 2.0, face - 2.4], 'reception wall');
  const accents = [];
  for (let i = 0; i < 7; i += 1) accents.push({ x: -2.8 + i * 0.45, y: 2, z: face - 2.35, sx: 0.045, sy: 2.0, sz: 0.04 });
  instances(parent, M.frame, accents, 'reception wall slats');
  const deskX = style % 2 ? -1.25 : 1.25;
  box(parent, style % 3 === 0 ? M.lobbyWood : M.stone, [2.15, 1.05, 0.72], [deskX, 0.96, face - 1.73], 'reception desk');
  box(parent, M.frame, [2.25, 0.09, 0.8], [deskX, 1.53, face - 1.73], 'reception desk top');
  box(parent, M.frame, [1.8, 0.05, 0.04], [deskX, 0.65, face - 1.34], 'desk accent');
  box(parent, M.frame, [0.05, 0.16, 0.05], [deskX, 1.59, face - 1.86], 'reception screen stand');
  box(parent, M.dark, [0.45, 0.30, 0.06], [deskX, 1.73, face - 1.86], 'reception screen');
  box(parent, M.cool, [0.38, 0.21, 0.012], [deskX, 1.73, face - 1.815], 'reception screen face');
  const displayX = style % 2 ? 1.95 : -1.95;
  const pot = new THREE.Mesh(LOBBY_POT, M.frame);
  pot.position.set(displayX, 0.68, face - 1.34);
  pot.name = 'lobby planter';
  parent.add(pot);
  box(parent, M.lobbyWood, [0.055, 0.95, 0.055], [displayX, 1.3, face - 1.34], 'lobby plant stem');
  const leaves = new THREE.InstancedMesh(LOBBY_LEAF, M.foliageLight, 9);
  const foliage = [
    [-0.26, 1.25, 0, -0.45], [0.24, 1.35, 0.05, 0.45], [-0.21, 1.51, 0.09, -0.55],
    [0.23, 1.6, -0.04, 0.55], [-0.17, 1.74, 0.02, -0.5], [0.17, 1.84, 0.03, 0.5],
    [0, 1.43, -0.18, 0], [0.02, 1.7, -0.18, 0], [0, 1.95, 0, 0],
  ];
  foliage.forEach(([x, y, z, angle], index) => {
    TMP.position.set(displayX + x, y, face - 1.34 + z);
    TMP.rotation.set(0, 0, angle);
    TMP.scale.set(0.24, 0.10, 0.10);
    TMP.updateMatrix();
    leaves.setMatrixAt(index, TMP.matrix);
  });
  leaves.instanceMatrix.needsUpdate = true;
  leaves.name = 'lobby plant leaves';
  parent.add(leaves);
  const emblem = style % 3 === 1 ? M.warm : M.cool;
  for (let i = 0; i < 3; i += 1) box(parent, emblem, [0.10, 0.28 + i * 0.14, 0.06], [1.55 + i * 0.28, 2.5, face - 2.35], 'lobby emblem');
  box(parent, M.warm, [3.8, 0.06, 0.06], [0, 3.49, face - 0.72], 'vestibule ceiling light');
  box(parent, M.lobbyGlass, [6.42, 2.96, 0.04], [0, 1.95, face - 0.07], 'vestibule glazing');
  for (const x of [-3.26, -1.85, 0, 1.85, 3.26]) box(parent, M.frame, [0.07, 3.16, 0.08], [x, 1.98, face + 0.01], 'vestibule mullion');
  for (const y of [0.42, 3.49]) box(parent, M.frame, [6.58, 0.08, 0.08], [0, y, face + 0.01], 'vestibule frame');
  for (const x of [-0.18, 0.18]) box(parent, M.frame, [0.05, 0.55, 0.08], [x, 1.55, face + 0.07], 'door handle');
  box(parent, M.frame, [5.3, 0.18, 1.05], [0, 3.62, face + 0.52], 'entrance canopy');
  box(parent, M.cool, [5.12, 0.045, 0.9], [0, 3.51, face + 0.51], 'canopy lighting');
  for (const x of [-3.5, 3.5]) {
    box(parent, M.frame, [0.12, 2.9, 0.14], [x, 1.8, face + 0.06], 'entrance column');
  }
  for (let i = 0; i < 3; i += 1) box(parent, M.cool, [0.10, 0.25 + i * 0.12, 0.06], [-0.24 + i * 0.24, 4.12, face + 0.06], 'facade emblem');
  addPodiumCharacter(parent, width, depth, style);
}

function addRoofDetails(parent, y, width, depth) {
  band(parent, width, depth, y + 0.13, M.foundation, 0.26);
  box(parent, M.stone, [width * 0.30, 1.05, depth * 0.2], [-width * 0.17, y + 0.78, -depth * 0.13], 'plant enclosure');
  box(parent, M.dark, [width * 0.24, 0.85, depth * 0.19], [width * 0.16, y + 0.68, -depth * 0.14], 'rooftop equipment');
  const vents = [];
  for (let i = 0; i < 5; i++) vents.push({ x: -width * 0.27 + i * width * 0.05, y: y + 1.32, z: -depth * 0.13, sx: 0.08, sy: 0.08, sz: depth * 0.17 });
  instances(parent, M.frame, vents, 'ventilation grilles');
}

function addTerrace(parent, y, width, depth) {
  // A planted parapet provides a visible purpose to the setbacks.
  band(parent, width + 0.3, depth + 0.3, y + 0.11, M.stone, 0.22);
  const planters = [];
  const planting = [];
  for (const z of [-depth / 2 + 0.55, depth / 2 - 0.55]) {
    for (const x of [-width * 0.28, width * 0.28]) {
      planters.push({ x, y: y + 0.38, z, sx: width * 0.28, sy: 0.42, sz: 0.65 });
      planting.push({ x, y: y + 0.72, z, sx: width * 0.25, sy: 0.48, sz: 0.62 });
    }
  }
  instances(parent, M.foundation, planters, 'terrace planters');
  instances(parent, M.foliage, planting, 'terrace planting');
  const railing = [];
  for (const z of [-depth / 2 + 0.15, depth / 2 - 0.15]) {
    railing.push({ x: 0, y: y + 1.05, z, sx: width - 0.35, sy: 0.07, sz: 0.07 });
    for (let x = -width / 2 + 0.25; x <= width / 2 - 0.2; x += 2.0) {
      railing.push({ x, y: y + 0.61, z, sx: 0.07, sy: 0.88, sz: 0.07 });
    }
  }
  for (const x of [-width / 2 + 0.15, width / 2 - 0.15]) {
    railing.push({ x, y: y + 1.05, z: 0, sx: 0.07, sy: 0.07, sz: depth - 0.35 });
    for (let z = -depth / 2 + 0.25; z <= depth / 2 - 0.2; z += 2.0) {
      railing.push({ x, y: y + 0.61, z, sx: 0.07, sy: 0.88, sz: 0.07 });
    }
  }
  instances(parent, M.frame, railing, 'terrace railing');
}

function addLumenTowerFacade(parent, sections) {
  const ribs = [], accents = [];
  for (const [size, bottom, height] of sections) {
    const edge = size / 2 + 0.06;
    for (const side of [-1, 1]) for (const offset of [-size * 0.27, size * 0.27]) {
      ribs.push({ x: offset, y: bottom + height / 2, z: side * edge, sx: 0.13, sy: height - 0.18, sz: 0.12 });
      ribs.push({ x: side * edge, y: bottom + height / 2, z: offset, sx: 0.12, sy: height - 0.18, sz: 0.13 });
      accents.push({ x: offset, y: bottom + height / 2, z: side * (edge + 0.065), sx: 0.034, sy: height - 0.5, sz: 0.025 });
      accents.push({ x: side * (edge + 0.065), y: bottom + height / 2, z: offset, sx: 0.025, sy: height - 0.5, sz: 0.034 });
    }
  }
  instances(parent, M.frame, ribs, 'Lumen Tower facade ribs');
  instances(parent, M.cool, accents, 'Lumen Tower facade lights');
  const geometry = new THREE.CylinderGeometry(0.055, 0.055, 1, 8);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const bottom = new THREE.Vector3(x * 4.4, 56.3, z * 4.4), top = new THREE.Vector3(x * 1.15, 60.65, z * 1.15);
    const direction = top.clone().sub(bottom);
    const brace = new THREE.Mesh(geometry, M.frame);
    brace.name = 'Lumen Tower crown rib';
    brace.position.copy(bottom).add(top).multiplyScalar(0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    brace.scale.y = direction.length(); parent.add(brace);
  }
}

let spireFlightShapes;
function spire(openLobby = false) {
  const group = new THREE.Group();
  const width = 20, depth = 20;
  const lobby = openLobby ? createCentralOfficeLobby(M) : null;
  if (lobby) group.add(lobby.group);
  else addPodium(group, width, depth, PALETTES.blue, 0);
  const sections = [
    [14.8, 4.75, 11.0], [14.2, 15.75, 10.5],
    [13.6, 26.25, 10.4], [13.0, 36.65, 7.3],
  ];
  sections.forEach(([size, bottom, height], index) => {
    wall(group, size, size, bottom, height, index + 1, PALETTES.blue);
    addCorners(group, size, size, bottom, height, M.frame, 0.48);
    if (index) band(group, size + 0.16, size + 0.16, bottom + 0.04, M.frame, 0.1);
  });
  band(group, 13.2, 13.2, 44.0, M.frame);
  wall(group, 11.6, 11.6, 44.08, 8.0, 6, PALETTES.blue);
  addCorners(group, 11.6, 11.6, 44.08, 8, M.cool, 0.48);
  band(group, 11.8, 11.8, 52.18, M.frame);
  wall(group, 9, 9, 52.27, 4, 9, PALETTES.blue);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 6.2, 4.4, 4), M.frame);
  crown.rotation.y = Math.PI / 4;
  crown.position.y = 58.47;
  group.add(crown);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.24, 2.5, 8), M.cool);
  pin.position.y = 61.9;
  group.add(pin);
  if (openLobby) addLumenTowerFacade(group, sections);
  if (!lobby && !spireFlightShapes) spireFlightShapes = createOfficeFlightShapes(group, true);
  return { group, width, depth, height: 63.15, ...(lobby ? { colliders: lobby.colliders, ceilingBottom: lobby.ceilingBottom, updateLobby: lobby.update } : { flightLayers: spireFlightShapes }) };
}

let terraceFlightShapes;
function terrace(interior = null) {
  const group = new THREE.Group();
  const width = 22, depth = 22;
  const lab = interior === 'greenway' ? createGreenwayLab(M) : interior === 'canopy' ? createCanopyBooks(M) : null;
  if (lab) group.add(lab.group);
  else addPodium(group, width, depth, PALETTES.green, 1);
  wall(group, 18.4, 18.2, 4.75, 14.2, 4, PALETTES.green);
  addCorners(group, 18.4, 18.2, 4.75, 14.2, M.frame);
  addTerrace(group, 18.95, 18.6, 18.4);
  wall(group, 13.7, 13.6, 19.17, 9.7, 7, PALETTES.green);
  addCorners(group, 13.7, 13.6, 19.17, 9.7, M.frame);
  addTerrace(group, 28.87, 13.9, 13.8);
  wall(group, 9.2, 9.5, 29.09, 6.8, 2, PALETTES.green);
  addRoofDetails(group, 35.89, 9.4, 9.7);
  if (interior === 'canopy') {
    for (const x of [-7.4, -3.7, 0, 3.7, 7.4]) {
      box(group, M.frame, [0.12, 11.8, 0.18], [x, 11.2, 9.22], 'bookshop tower vertical fin');
    }
    for (const y of [7.1, 10.3, 13.5, 16.7]) {
      box(group, M.warm, [16, 0.055, 0.055], [0, y, 9.3], 'bookshop tower light band');
    }
  }
  if (!lab && !terraceFlightShapes) terraceFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 37.25, ...(lab ? { colliders: lab.colliders, routes: lab.routes, updateLobby: lab.update } : { flightLayers: terraceFlightShapes }),
    ...(interior === 'greenway' ? { activity: lab } : {}) };
}

function addRibbon(parent, width, depth, bottom, height) {
  for (const face of [-1, 1]) {
    const y = bottom + 1.0;
    const points = [
      new THREE.Vector3(-width / 2 + 0.9, y, face * (depth / 2 + 0.09)),
      new THREE.Vector3(-width * 0.18, y + height * 0.22, face * (depth / 2 + 0.09)),
      new THREE.Vector3(width * 0.18, y + height * 0.48, face * (depth / 2 + 0.09)),
      new THREE.Vector3(width / 2 - 0.9, y + height * 0.73, face * (depth / 2 + 0.09)),
    ];
    const curve = new THREE.CatmullRomCurve3(points);
    const geometry = new THREE.TubeGeometry(curve, 24, 0.18, 8, false);
    const stripe = new THREE.Mesh(geometry, M.frame);
    stripe.name = 'diagonal facade ribbon';
    parent.add(stripe);
  }
}

let ribbonFlightShapes;
function ribbon(interior = null) {
  const group = new THREE.Group();
  const width = 20, depth = 20;
  const studio = interior === 'studio' ? createRibbonStudio(M) : interior === 'vector' ? createVectorLab(M) : interior === 'market' ? createAetherMarket(M) : null;
  if (studio) group.add(studio.group);
  else addPodium(group, width, depth, PALETTES.silver, 2);
  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Group();
    tier.rotation.y = (i - 1.5) * 0.075;
    const bottom = 4.75 + i * 8.55;
    wall(tier, 14, 14, bottom, 8.55, 11 + i, PALETTES.silver);
    addCorners(tier, 14, 14, bottom, 8.55, M.frame);
    addRibbon(tier, 14, 14, bottom, 8.55);
    if (interior === 'market') for (const face of [-1, 1]) for (const x of [-4.6, 0, 4.6]) {
      box(tier, M.cool, [0.08, 7.4, 0.08], [x, bottom + 4.15, face * 7.06], 'market tower light fin');
    }
    band(tier, 14.2, 14.2, bottom + 8.48, M.cool, 0.12);
    group.add(tier);
  }
  wall(group, 10.8, 10.8, 39.12, 6.2, 12, PALETTES.silver);
  addCorners(group, 10.8, 10.8, 39.12, 6.2, M.cool);
  addRoofDetails(group, 45.32, 11, 11);
  if (!studio && !ribbonFlightShapes) ribbonFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 46.68, ...(studio ? { colliders: studio.colliders, updateLobby: studio.update } : { flightLayers: ribbonFlightShapes }), ...(['vector', 'market'].includes(interior) ? { activity: studio } : {}) };
}

function addRoundFacade(parent, radius, bottom, height) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, 32, 1);
  const body = new THREE.Mesh(geometry, M.dark);
  body.position.y = bottom + height / 2;
  parent.add(body);
  const panes = [[], [], []];
  const cols = 32, floors = Math.floor(height / 3);
  const unitHeight = height / floors;
  const unitWidth = 2 * radius * Math.sin(Math.PI / cols) * 0.91;
  for (let row = 0; row < floors; row++) {
    for (let col = 0; col < cols; col++) {
      const angle = (col + 0.5) * Math.PI * 2 / cols;
      const item = {
        x: Math.cos(angle) * (radius + 0.025), y: bottom + (row + 0.5) * unitHeight,
        z: Math.sin(angle) * (radius + 0.025), sx: unitWidth, sy: unitHeight - 0.2, sz: 0.06,
        angle: -angle - Math.PI / 2,
      };
      const pattern = (col * 7 + row * 11 + row * col) % 19;
      panes[pattern < 3 ? 2 : pattern < 10 ? 1 : 0].push(item);
    }
  }
  instances(parent, M.glass, panes[0], 'curved curtain wall');
  instances(parent, M.glassAlt, panes[1], 'curved reflective windows');
  instances(parent, M.lit, panes[2], 'lit curved offices');
}

let hubFlightShapes;
function hub(interior = null) {
  const group = new THREE.Group();
  const width = 22, depth = 22;
  const lobby = interior === 'nova' ? createNovaCityLobby(M) : interior === 'guide' ? createCityHub(M) : interior === 'atelier' ? createAtelierLobby(M) : null;
  if (lobby) group.add(lobby.group);
  else addPodium(group, width, depth, PALETTES.teal, 3);
  if (interior === 'atelier') addRoundFacade(group, 8.1, 8.55, 15.9);
  else addRoundFacade(group, 8.1, 4.75, 19.7);
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8.15, i === 6 ? 0.15 : 0.07, 6, 48), i === 6 ? M.cool : M.frame);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 4.82 + i * 3.27;
    group.add(ring);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 8.1, 1.5, 32), M.frame);
  top.position.y = 25.2;
  group.add(top);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 1.6, 24), M.glassAlt);
  lantern.position.y = 26.75;
  group.add(lantern);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.14, 6, 32), M.cool);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 27.58;
  group.add(rim);
  if (!lobby && !hubFlightShapes) hubFlightShapes = createOfficeFlightShapes(group, true);
  return { group, width, depth, height: 27.72, ...(lobby ? { colliders: lobby.colliders, routes: lobby.routes, updateLobby: lobby.update } : { flightLayers: hubFlightShapes }),
    ...(interior === 'guide' ? { visitPaths: lobby.visitPaths } : {}),
    ...(interior === 'atelier' ? { layerColliders: lobby.layerColliders, shelters: lobby.shelters,
      entrances: [{ axis: 'z', side: 1, offset: 10.3, width: 3.8 }] } : {}) };
}

let officeFlightShapes;
function office(openLobby = false) {
  const group = new THREE.Group();
  const width = 20, depth = 18;
  const lobby = openLobby === 'prism' ? createPrismLobby(M) : openLobby === 'westMaterial' ? createWestMaterialLobby(M) : openLobby ? createCentralBusinessLobby(M) : null;
  const workspace = openLobby === true ? createBusinessWorkspace(M) : null;
  if (lobby) group.add(lobby.group);
  else addPodium(group, width, depth, PALETTES.silver, 4);
  if (workspace) {
    const lowerTop = BUSINESS_WORKSPACE.floor - 0.22, upperBottom = BUSINESS_WORKSPACE.ceiling + 0.18;
    chamfered(group, M.dark, 15.8, 13.2, lowerTop - 4.75, 4.75, 0.6, 0, {
      minX: -BUSINESS_WORKSPACE.liftHalf, maxX: BUSINESS_WORKSPACE.liftHalf,
      minZ: BUSINESS_WORKSPACE.liftBack, maxZ: BUSINESS_WORKSPACE.liftFront,
    });
    addFacade(group, 15.8, 13.2, 4.75, lowerTop - 4.75, 15, PALETTES.silver);
    wall(group, 15.8, 13.2, upperBottom, 38.85 - upperBottom, 15, PALETTES.silver);
    group.add(workspace.group);
  } else wall(group, 15.8, 13.2, 4.75, 34.1, 15, PALETTES.silver);
  addCorners(group, 15.8, 13.2, 4.75, 34.1, M.frame);
  // Deep projecting vertical fins give the office a different silhouette.
  const fins = [];
  for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) {
    for (const z of [-6.68, 6.68]) fins.push({ x, y: 22.0, z, sx: 0.16, sy: 32.2, sz: 0.26 });
  }
  instances(group, M.frame, fins, 'vertical sun fins');
  band(group, 16, 13.4, 38.94, M.cool, 0.14);
  wall(group, 11.8, 10, 39.02, 5.3, 18, PALETTES.silver);
  addRoofDetails(group, 44.32, 12, 10.2);
  let updateLobby;
  if (lobby) updateLobby = workspace ? (position, night) => { lobby.update(position, night); workspace.update(position, night); } : lobby.update;
  if (!lobby && !officeFlightShapes) officeFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 45.68, ...(lobby ? { colliders: lobby.colliders, routes: lobby.routes, updateLobby, ...(lobby.layerColliders ? { layerColliders: lobby.layerColliders } : {}) } : { flightLayers: officeFlightShapes }) };
}

function galleryWindows(parent, width, depth) {
  const panes = [[], []];
  for (let side = 0; side < 4; side++) {
    const front = side < 2;
    const span = (front ? width : depth) - 1.5;
    const cols = Math.floor(span / 3.2);
    const unit = span / cols;
    for (let col = 0; col < cols; col++) {
      const p = -span / 2 + (col + 0.5) * unit;
      const pane = front
        ? { x: p, y: 3.1, z: (side === 0 ? 1 : -1) * (depth / 2 + 0.02), sx: unit - 0.13, sy: 4.55, sz: 0.04 }
        : { x: (side === 2 ? 1 : -1) * (width / 2 + 0.02), y: 3.1, z: p, sx: 0.04, sy: 4.55, sz: unit - 0.13 };
      panes[(col + side) % 3 === 0 ? 1 : 0].push(pane);
    }
  }
  instances(parent, M.silverAlt, panes[0], 'gallery glazing');
  instances(parent, M.lit, panes[1], 'gallery interior glazing');
}

let galleryFlightShapes;
function gallery(openPublic = false, openSound = false) {
  const group = new THREE.Group();
  const width = 22, depth = 22;
  const exhibition = openPublic ? createCivicGallery(M) : openSound ? createOrbitSound(M) : null;
  if (exhibition) group.add(exhibition.group);
  else {
    chamfered(group, M.foundation, width, depth, 0.36, 0, 0.55);
    chamfered(group, M.dark, 20.6, 19, 5.35, 0.36);
    galleryWindows(group, 20.6, 19);
  }
  addCorners(group, 20.6, 19, 0.36, 5.35, M.stone, 0.53);
  band(group, 21.5, 19.9, 5.83, M.stone, 0.24);
  band(group, 21.5, 19.9, 6.01, M.cool, 0.055);

  // The broad projecting canopy and tall panes mark the public entrance.
  if (!exhibition) {
    const face = 9.5;
    box(group, M.frame, [6.3, 3.45, 0.12], [0, 2.22, face + 0.07], 'gallery entrance frame');
    box(group, M.dark, [6.04, 3.18, 0.12], [0, 2.20, face + 0.14]);
    for (const x of [-1.34, 1.34]) {
      box(group, M.glassAlt, [2.48, 2.72, 0.05], [x, 1.98, face + 0.22], 'gallery entrance door');
      box(group, M.frame, [0.05, 0.6, 0.08], [x < 0 ? -0.16 : 0.16, 1.7, face + 0.26]);
    }
    box(group, M.stone, [12.8, 0.25, 1.4], [0, 4.2, 10.25], 'gallery cantilever canopy');
    box(group, M.warm, [12.4, 0.045, 1.2], [0, 4.055, 10.25], 'gallery canopy light');
    box(group, M.cool, [2.8, 0.1, 0.06], [0, 4.78, face + 0.06], 'gallery emblem');
    box(group, M.cool, [0.1, 0.46, 0.06], [0, 4.78, face + 0.06]);
  }

  wall(group, 16.2, 14.4, 6.04, 5.0, 23, PALETTES.silver);
  addCorners(group, 16.2, 14.4, 6.04, 5.0, M.frame);
  band(group, 17, 15.2, 11.13, M.stone, 0.2);
  wall(group, 11.2, 9.5, 11.23, 1.9, 24, [M.glassAlt, M.cool, M.warm]);
  band(group, 11.8, 10.1, 13.23, M.frame, 0.2);
  const planters = [];
  const plants = [];
  for (const x of [-7.8, 7.8]) {
    for (const z of [-8.1, 8.1]) {
      planters.push({ x, y: 6.28, z, sx: 2.6, sy: 0.42, sz: 0.8 });
      plants.push({ x, y: 6.62, z, sx: 2.45, sy: 0.42, sz: 0.7 });
    }
  }
  instances(group, M.foundation, planters, 'gallery roof planters');
  instances(group, M.foliageLight, plants, 'gallery roof planting');
  if (!exhibition && !galleryFlightShapes) galleryFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 13.33, ...(exhibition ? { colliders: exhibition.colliders, updateLobby: exhibition.update } : { flightLayers: galleryFlightShapes }) };
}

function twin(interior = null) {
  const group = new THREE.Group();
  const width = 22, depth = 22;
  const lobby = interior === 'north' ? createNorthHouse(M) : interior === 'one' ? createOneLumenLobby(M) : interior === 'helio' ? createHelioLobby(M) : null;
  if (lobby) group.add(lobby.group);
  else addPodium(group, width, depth, PALETTES.silver, 5);

  const taller = new THREE.Group();
  taller.position.x = -5.2;
  wall(taller, 8.2, 10.8, 4.75, 38.4, 26, PALETTES.blue);
  addCorners(taller, 8.2, 10.8, 4.75, 38.4, M.frame, 0.42);
  band(taller, 8.35, 10.95, 43.23, M.cool, 0.14);
  wall(taller, 6.8, 9.4, 43.3, 5.35, 27, PALETTES.blue);
  addCorners(taller, 6.8, 9.4, 43.3, 5.35, M.frame, 0.42);
  addRoofDetails(taller, 48.65, 7, 9.6);
  group.add(taller);

  const shorter = new THREE.Group();
  shorter.position.x = 5.2;
  wall(shorter, 8.2, 10.8, 4.75, 30.0, 28, PALETTES.silver);
  addCorners(shorter, 8.2, 10.8, 4.75, 30.0, M.frame, 0.42);
  band(shorter, 8.4, 11, 34.84, M.frame, 0.18);
  wall(shorter, 6.4, 8.4, 34.93, 2.7, 29, PALETTES.silver);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 4.5, 1.45, 4), M.frame);
  crown.position.y = 38.355;
  shorter.add(crown);
  group.add(shorter);

  if (interior === 'helio') {
    for (const x of [-7.6, -6.0, -4.4, -2.8, 2.8, 4.4, 6.0, 7.6]) {
      for (let y = 7.5; y < (x < 0 ? 41 : 32); y += 4.2) {
        box(group, M.blueAlt, [0.72, 3.3, 0.10], [x, y, 5.42], 'Helio photovoltaic facade');
        box(group, M.frame, [0.76, 0.06, 0.12], [x, y - 1.68, 5.42], 'Helio facade panel edge');
      }
    }
  }

  // The elevated glazed bridge penetrates both shafts and rests on its deck.
  box(group, M.frame, [3.4, 0.22, 4.4], [0, 22.1, 0], 'skybridge deck');
  if (interior === 'north') {
    group.add(createNorthHouseSky(M));
  } else if (interior === 'one') {
    for (const x of [-1.63, 1.63]) box(group, M.lobbyGlass, [0.06, 2.38, 4.2], [x, 23.61, 0], 'One Lumen skybridge side glazing');
    box(group, M.lobbyGlass, [3.34, 2.38, 0.06], [0, 23.61, 2.12], 'One Lumen skybridge window');
    for (const x of [-1.38, 1.38]) box(group, M.lobbyGlass, [0.58, 2.38, 0.06], [x, 23.61, -2.12], 'One Lumen skybridge doorway glazing');
    box(group, M.frame, [2.04, 0.22, 5.0], [0, 22.1, -4.61], 'One Lumen skywalk deck');
    box(group, M.frame, [2.04, 0.18, 5.0], [0, 25.1, -4.61], 'One Lumen skywalk roof');
    for (const x of [-1.03, 1.03]) {
      box(group, M.lobbyGlass, [0.06, 2.6, 3.85], [x, 23.6, -4.03], 'One Lumen skywalk glazing');
      for (const z of [-5.95, -4.7, -3.45, -2.2]) box(group, M.frame, [0.1, 2.8, 0.1], [x, 23.6, z], 'One Lumen skywalk mullion');
      box(group, M.frame, [0.08, 0.08, 3.85], [x, 23.32, -4.03], 'One Lumen skywalk handrail');
    }
    for (const side of [-1, 1]) {
      const x = side * 1.82;
      box(group, M.frame, [1.64, 0.22, 3.55], [x, 22.1, -7.725], 'One Lumen overlook deck');
      box(group, M.frame, [1.64, 0.18, 3.55], [x, 25.1, -7.725], 'One Lumen overlook canopy');
      box(group, M.lobbyGlass, [0.06, 1.15, 3.55], [side * 2.64, 22.84, -7.725], 'One Lumen overlook side rail');
      box(group, M.lobbyGlass, [1.64, 1.15, 0.06], [x, 22.84, -9.5], 'One Lumen overlook rear rail');
      box(group, M.lobbyGlass, [1.64, 1.15, 0.06], [x, 22.84, -5.95], 'One Lumen overlook front rail');
      box(group, M.frame, [0.08, 0.08, 3.55], [side * 2.64, 23.43, -7.725], 'One Lumen overlook handrail');
    }
    for (const x of [-1.1, 1.1]) box(group, M.frame, [0.1, 2.52, 0.1], [x, 23.61, -2.16], 'One Lumen skybridge doorway frame');
    box(group, M.cool, [1.45, 0.035, 0.12], [0, 24.98, -0.4], 'One Lumen skybridge light');
  } else {
    box(group, M.dark, [3.4, 2.8, 4.2], [0, 23.61, 0], 'skybridge');
    for (const z of [-2.12, 2.12]) {
      box(group, M.glassAlt, [3.34, 2.38, 0.06], [0, 23.61, z], 'skybridge glazing');
      box(group, M.frame, [0.12, 2.52, 0.1], [0, 23.61, z * 1.02], 'skybridge mullion');
    }
  }
  box(group, M.frame, [3.4, 0.18, 4.4], [0, 25.1, 0], 'skybridge roof');
  return { group, width, depth, height: 50.02, ...(lobby ? { colliders: lobby.colliders, updateLobby: lobby.update } : {}) };
}

function addExoskeleton(parent) {
  const beams = [];
  for (let i = 0; i < 4; i++) {
    const bottom = 5.0 + i * 8.2;
    const top = bottom + 8.2;
    for (const side of [-1, 1]) {
      const face = side * 6.32;
      beams.push([[-5.8, bottom, face], [5.8, top, face]]);
      beams.push([[5.8, bottom, face], [-5.8, top, face]]);
      beams.push([[face, bottom, -5.8], [face, top, 5.8]]);
      beams.push([[face, bottom, 5.8], [face, top, -5.8]]);
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), M.frame, beams.length);
  mesh.name = 'structural diagonal braces';
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < beams.length; i++) {
    const a = new THREE.Vector3(...beams[i][0]);
    const b = new THREE.Vector3(...beams[i][1]);
    const direction = b.clone().sub(a);
    TMP.position.copy(a).add(b).multiplyScalar(0.5);
    TMP.quaternion.setFromUnitVectors(up, direction.clone().normalize());
    TMP.scale.set(0.13, direction.length(), 0.13);
    TMP.updateMatrix();
    mesh.setMatrixAt(i, TMP.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
}

let lanternFlightShapes;
function lantern(openFlorist = false, openCafe = false) {
  const group = new THREE.Group();
  const width = 20, depth = 20;
  const shop = openFlorist ? createHorizonFlorist(M) : openCafe ? createAuroraCafe(M) : null;
  if (shop) group.add(shop.group);
  else addPodium(group, width, depth, PALETTES.blue, 6);
  wall(group, 12.4, 12.4, 4.75, 33.05, 30, PALETTES.blue);
  addCorners(group, 12.4, 12.4, 4.75, 33.05, M.frame, 0.42);
  addExoskeleton(group);
  band(group, 12.8, 12.8, 37.88, M.frame, 0.16);
  wall(group, 9.4, 9.4, 37.96, 5.2, 31, [M.cool, M.blueAlt, M.warm]);
  addCorners(group, 9.4, 9.4, 37.96, 5.2, M.frame, 0.4);
  band(group, 9.65, 9.65, 43.23, M.cool, 0.14);

  const frame = [];
  for (const x of [-5.7, 5.7]) {
    for (const z of [-5.7, 5.7]) frame.push({ x, y: 42.15, z, sx: 0.32, sy: 8.7, sz: 0.32 });
    frame.push({ x, y: 46.48, z: 0, sx: 0.32, sy: 0.24, sz: 11.7 });
  }
  for (const z of [-5.7, 5.7]) frame.push({ x: 0, y: 46.48, z, sx: 11.7, sy: 0.24, sz: 0.32 });
  instances(group, M.frame, frame, 'lantern crown frame');
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 5.9, 2.4, 4), M.frame);
  crown.name = 'lantern tapered crown';
  crown.rotation.y = Math.PI / 4;
  crown.position.y = 47.8;
  group.add(crown);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.22, 2, 8), M.cool);
  beacon.position.y = 50;
  group.add(beacon);
  if (!shop && !lanternFlightShapes) lanternFlightShapes = createLanternFlightShapes(group);
  return { group, width, depth, height: 51, ...(shop ? { colliders: shop.colliders, updateLobby: shop.update } : { flightLayers: lanternFlightShapes }) };
}

const BUILDERS = {
  spire, terrace, ribbon, hub, office, gallery, twin, lantern,
  fireStation: () => ({ ...createFireStation(), width: 23, depth: 23, height: 10 }),
  library: createLibraryLandmark,
  policeStation: createPoliceStation,
  medicalCenter: createMedicalCenter,
  ...detailedBuildingFactories,
};

export function createBuilding(type) {
  if (!Object.hasOwn(BUILDERS, type)) throw new Error(`Unknown city building type: ${type}`);
  const building = BUILDERS[type]();
  building.group.name = `${type} building`;
  return building;
}

export function createCentralOfficeTower() {
  const building = spire(true);
  building.group.name = 'Lumen Tower building';
  return building;
}

export function createCentralBusinessOffice() {
  const building = office(true);
  building.group.name = 'Central business office building';
  return building;
}

export function createPrismOffice() {
  return officeWithOpenLobby('prism', 'Prism city technology tower');
}

export function createWestMaterialOffice() {
  return officeWithOpenLobby('westMaterial', 'Lattice precision materials tower');
}

function officeWithOpenLobby(type, name) {
  const building = office(type);
  building.group.name = name;
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  building.layerColliders = [...(building.layerColliders || []), layer(0, 0, 19.2, 15.6, 4.42, 4.75), layer(0, 8.32, 5.8, 1.1, 3.6, 3.76),
    ...(type === 'prism' ? [] : [layer(0, 0, 16.2, 13.75, 4.75, 39.02), layer(0, 0, 12.2, 10.4, 39.02, 45.68)])];
  if (type === 'prism') {
    const upperShapes = createOfficeFlightShapes(building.group).filter((shape) => shape.minY >= 4.75 - 1e-6);
    building.layerColliders.push(...upperShapes.map((shape) => ({ ...shape, cameraMinY: shape.minY, cameraMaxY: shape.maxY,
      flightMaxY: shape.maxY, kind: 'building' })));
  }
  building.shelters = [{ x: 0, y: 4.585, z: 0, w: 19.2, h: 0.33, d: 15.6 },
    { x: 0, y: 3.68, z: 8.32, w: 5.8, h: 0.16, d: 1.1 },
    { x: 0, y: 21.885, z: 0, w: 16.2, h: 34.27, d: 13.75 },
    { x: 0, y: 42.35, z: 0, w: 12.2, h: 6.66, d: 10.4 }];
  building.entrances = [{ axis: 'z', side: 1, offset: 7.8, width: 3.6 }];
  return building;
}

export function createHelioTower() {
  const building = twin('helio');
  building.group.name = 'Helio clean energy tower';
  const volumes = [
    [0, 0, 20.8, 20.8, 4.42, 4.75], [0, 10.8, 7, 1.5, 3.5, 3.71],
    [-5.2, 0, 8.6, 11.2, 4.75, 43.31], [-5.2, 0, 7.0, 9.6, 43.3, 48.91],
    [5.2, 0, 8.6, 11.2, 4.75, 34.94], [5.2, 0, 6.5, 8.6, 34.93, 37.63],
    [0, 0, 3.5, 4.5, 21.99, 25.2],
  ];
  const shelterVolumes = volumes.slice();
  // Bound the tapered crown in narrower slices for flight than for rain shelter.
  function addCrown(target, levels, density) {
    for (let level = 0; level < levels; level += 1) {
      const minY = 37.63 + level * 1.45 / levels, maxY = 37.63 + (level + 1) * 1.45 / levels;
      const radius = 4.5 - 1.4 * (minY - 37.63) / 1.45, count = Math.ceil(radius * density);
      for (let i = 0; i < count; i += 1) {
        const left = -radius + i * radius * 2 / count, right = -radius + (i + 1) * radius * 2 / count;
        const nearest = left <= 0 && right >= 0 ? 0 : Math.min(Math.abs(left), Math.abs(right));
        target.push([5.2 + (left + right) / 2, 0, right - left, 2 * (radius - nearest), minY, maxY]);
      }
    }
  }
  addCrown(shelterVolumes, 6, 4);
  addCrown(volumes, 24, 24);
  building.layerColliders = volumes.filter((_, index) => index < 2 || index > 5).map(([x, z, w, d, minY, maxY]) => ({ minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' }));
  building.group.updateMatrixWorld(true);
  for (const [index, tower] of building.group.children.slice(1, 3).entries()) {
    const shapes = createOfficeFlightShapes(tower).filter((shape) => index === 0 || shape.minY < 37.63 - 1e-6);
    building.layerColliders.push(...shapes.map((shape) => ({ ...shape, cameraMinY: shape.minY, cameraMaxY: shape.maxY,
      flightMaxY: shape.maxY, kind: 'building' })));
  }
  const lobbyDetails = new Set(['Helio front glazing', 'Helio side glass', 'Helio side mullion', 'Helio front mullion',
    'Helio open glass door', 'Helio door handle', 'Helio entrance fascia', 'Helio canopy light', 'Helio exhibit edge light',
    'Helio ceiling light', 'Helio photovoltaic facade', 'Helio facade panel edge', 'Helio entry sign', 'Helio energy diagram',
    'plant enclosure', 'rooftop equipment']);
  building.group.traverse((object) => {
    if (!object.isMesh || !lobbyDetails.has(object.name)) return;
    const bounds = new THREE.Box3().setFromObject(object);
    building.layerColliders.push({ minX: bounds.min.x, maxX: bounds.max.x, minZ: bounds.min.z, maxZ: bounds.max.z,
      minY: bounds.min.y, maxY: bounds.max.y, cameraMinY: bounds.min.y, cameraMaxY: bounds.max.y,
      flightMaxY: bounds.max.y, kind: 'building' });
  });
  const transomMatrix = new THREE.Matrix4(), transomWorld = new THREE.Matrix4();
  building.group.traverse((object) => {
    if (!object.isInstancedMesh || !['window transoms', 'ventilation grilles'].includes(object.name)) return;
    object.geometry.computeBoundingBox();
    for (let i = 0; i < object.count; i += 1) {
      object.getMatrixAt(i, transomMatrix); transomWorld.multiplyMatrices(object.matrixWorld, transomMatrix);
      const b = object.geometry.boundingBox.clone().applyMatrix4(transomWorld);
      if (object.name === 'window transoms' && (b.min.y < 34.93 || b.max.y > 37.63 || b.min.x < 1.8 || b.max.x > 8.6)) continue;
      building.layerColliders.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z,
        minY: b.min.y, maxY: b.max.y, cameraMinY: b.min.y, cameraMaxY: b.max.y, flightMaxY: b.max.y, kind: 'building' });
    }
  });
  building.shelters = shelterVolumes.map(([x, z, w, d, minY, maxY]) => ({ x, y: (minY + maxY) / 2, z, w, h: maxY - minY, d }));
  building.entrances = [{ axis: 'z', side: 1, offset: 10.3, width: 3.8 }];
  return building;
}

export function createNovaTower() {
  const building = hub('nova');
  building.group.name = 'NOVA tower building';
  return building;
}

export function createAtelierTower() {
  const building = hub('atelier');
  building.group.name = 'Atelier city image studio';
  return building;
}

export function createCityHubBuilding() {
  const building = hub('guide');
  building.group.name = 'THE HUB information center building';
  return building;
}

export function createCivicGalleryBuilding() {
  const building = gallery(true);
  building.group.name = 'Civic gallery building';
  return building;
}

export function createRibbonStudioBuilding() {
  const building = ribbon('studio');
  building.group.name = 'Ribbon studio building';
  return building;
}

export function createVectorLabBuilding() {
  const building = ribbon('vector');
  building.group.name = 'Vector robotics building';
  return building;
}

export function createAetherMarketBuilding() {
  const building = ribbon('market');
  building.group.name = 'Aether market building';
  return building;
}

export function createNorthHouseBuilding() {
  const building = twin('north');
  building.group.name = 'North House building';
  return building;
}

export function createOneLumenBuilding() {
  const building = twin('one');
  building.group.name = 'One Lumen innovation gallery building';
  return building;
}

export function createHorizonFloristBuilding() {
  const building = lantern(true);
  building.group.name = 'Horizon florist building';
  return building;
}

export function createOrbitSoundBuilding() {
  const building = gallery(false, true);
  building.group.name = 'Orbit sound building';
  return building;
}

export function createGreenwayLabBuilding() {
  const building = terrace('greenway');
  building.group.name = 'Greenway climate lab building';
  return building;
}

export function createCanopyBooksBuilding() {
  const building = terrace('canopy');
  building.group.name = 'Canopy books building';
  return building;
}

export function createAuroraCafeBuilding() {
  const building = lantern(false, true);
  building.group.name = 'Aurora coffee house building';
  return building;
}
