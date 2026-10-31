import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const FIELD_Y = 0.075;
const BALL_RADIUS = 0.26;
const GOAL_LINE = 52.5;
const GOAL_HALF_WIDTH = 3.66;
const PLAYER_CONTACT = 0.6;
const PERSON_CONTACT = 0.51;

export function stadiumPitchGround(x, z) {
  return Math.abs(x) <= GOAL_LINE && Math.abs(z) <= 34 ? FIELD_Y : null;
}

function ballPatches() {
  const phi = (1 + Math.sqrt(5)) / 2, points = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    points.push(new THREE.Vector3(0, a, b * phi), new THREE.Vector3(a, b * phi, 0), new THREE.Vector3(a * phi, 0, b));
  }
  const positions = [], normals = [];
  for (const point of points) {
    const normal = point.normalize();
    const first = new THREE.Vector3(0, 1, 0).cross(normal).normalize();
    const second = normal.clone().cross(first);
    const rim = [];
    for (let i = 0; i < 5; i += 1) {
      const angle = i * Math.PI * 2 / 5;
      rim.push(normal.clone().multiplyScalar(Math.cos(0.35)).addScaledVector(first, Math.sin(0.35) * Math.cos(angle)).addScaledVector(second, Math.sin(0.35) * Math.sin(angle)).normalize());
    }
    const detail = 4;
    const append = (vertex) => {
      positions.push(vertex.x * BALL_RADIUS * 1.005, vertex.y * BALL_RADIUS * 1.005, vertex.z * BALL_RADIUS * 1.005);
      normals.push(vertex.x, vertex.y, vertex.z);
    };
    for (let side = 0; side < 5; side += 1) {
      const pointAt = (u, v) => normal.clone().multiplyScalar(1 - (u + v) / detail)
        .addScaledVector(rim[side], u / detail).addScaledVector(rim[(side + 1) % 5], v / detail).normalize();
      for (let u = 0; u < detail; u += 1) for (let v = 0; u + v < detail; v += 1) {
        for (const vertex of [pointAt(u, v), pointAt(u + 1, v), pointAt(u, v + 1)]) append(vertex);
        if (u + v < detail - 1) for (const vertex of [pointAt(u + 1, v), pointAt(u + 1, v + 1), pointAt(u, v + 1)]) append(vertex);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

function makeScoreboard(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 176;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('体育场记分牌无法创建：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(17.8, 6.0), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'stadium live scoreboard';
  screen.position.set(0, 21.3, -60.4);
  group.add(screen);
  return (home, away) => {
    context.fillStyle = '#173d4b'; context.fillRect(0, 0, 512, 176);
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#9fded9'; context.font = 'bold 20px sans-serif';
    context.fillText('HOME', 105, 34); context.fillText('GUEST', 407, 34);
    context.fillStyle = '#f1faf0'; context.font = 'bold 104px sans-serif';
    context.fillText(String(home), 105, 110); context.fillText(String(away), 407, 110);
    context.fillStyle = '#9fded9'; context.font = 'bold 70px sans-serif'; context.fillText(':', 256, 103);
    texture.needsUpdate = true;
  };
}

export function createStadiumActivity(centerX, centerZ) {
  const group = new THREE.Group();
  group.position.set(centerX, 0, centerZ);
  const ball = new THREE.Group();
  ball.name = 'stadium football';
  const white = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe7e8df, roughness: 0.72 }));
  const patches = new THREE.Mesh(ballPatches(), new THREE.MeshStandardMaterial({ color: 0x1b2529, roughness: 0.78, side: THREE.DoubleSide }));
  ball.add(white, patches);
  group.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x12251c, transparent: true, opacity: 0.22, depthWrite: false }));
  shadow.position.y = FIELD_Y + 0.018;
  group.add(shadow);
  const drawScore = makeScoreboard(group), velocity = new THREE.Vector2(), previous = new THREE.Vector2();
  let previousValid = false, home = 0, away = 0, resetTimer = 0;
  ball.position.set(0, FIELD_Y + BALL_RADIUS, 0);
  drawScore(home, away);

  function displaceFrom(x, z, minimum, bounce) {
    const dx = ball.position.x - x, dz = ball.position.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance >= minimum) return;
    const speed = velocity.length();
    const nx = distance > 0.00001 ? dx / distance : speed > 0.00001 ? -velocity.x / speed : 1;
    const nz = distance > 0.00001 ? dz / distance : speed > 0.00001 ? -velocity.y / speed : 0;
    const towards = velocity.x * nx + velocity.y * nz;
    ball.position.x = x + nx * minimum;
    ball.position.z = z + nz * minimum;
    if (towards < 0) velocity.addScaledVector(new THREE.Vector2(nx, nz), -(1 + bounce) * towards);
  }

  function update(delta, player, pedestrians) {
    const px = player.x - centerX, pz = player.z - centerZ;
    const dx = previousValid ? px - previous.x : 0, dz = previousValid ? pz - previous.y : 0;
    previous.set(px, pz); previousValid = true;
    if (delta <= 0) return;
    if (resetTimer > 0) {
      resetTimer = Math.max(0, resetTimer - delta);
      if (resetTimer === 0) {
        ball.position.set(0, FIELD_Y + BALL_RADIUS, 0);
        ball.rotation.set(0, 0, 0);
      }
      shadow.position.set(ball.position.x, FIELD_Y + 0.018, ball.position.z);
      return;
    }
    const beforeContact = ball.position.x;
    const grounded = Math.abs(player.y - PLAYER_EYE_HEIGHT - FIELD_Y) < 0.7;
    const distance = Math.hypot(ball.position.x - px, ball.position.z - pz);
    if (grounded && distance < PLAYER_CONTACT) {
      const travelled = Math.hypot(dx, dz);
      const nx = distance > 0.00001 ? (ball.position.x - px) / distance : travelled > 0.00001 ? dx / travelled : 1;
      const nz = distance > 0.00001 ? (ball.position.z - pz) / distance : travelled > 0.00001 ? dz / travelled : 0;
      const approach = travelled <= 1.2 ? Math.max(0, (dx * nx + dz * nz) / delta) : 0;
      const projected = velocity.x * nx + velocity.y * nz;
      ball.position.x = px + nx * PLAYER_CONTACT;
      ball.position.z = pz + nz * PLAYER_CONTACT;
      if (approach > 0 || projected < 0) {
        const kick = Math.min(10, approach * 1.15 + 0.8);
        velocity.addScaledVector(new THREE.Vector2(nx, nz), Math.max(0, kick - projected));
      }
    }
    const steps = Math.max(1, Math.ceil(velocity.length() * delta / 0.1));
    const step = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      const before = i === 0 ? beforeContact : ball.position.x;
      ball.position.x += velocity.x * step;
      ball.position.z += velocity.y * step;
      for (const side of [-1, 1]) for (const end of [-1, 1]) displaceFrom(side * GOAL_LINE, end * GOAL_HALF_WIDTH, BALL_RADIUS + 0.1, 0.55);
      for (const person of pedestrians) {
        const x = (person.minX + person.maxX) / 2 - centerX, z = (person.minZ + person.maxZ) / 2 - centerZ;
        if (Math.abs(x - ball.position.x) < PERSON_CONTACT && Math.abs(z - ball.position.z) < PERSON_CONTACT) displaceFrom(x, z, PERSON_CONTACT, 0.25);
      }
      if (Math.abs(ball.position.z) > 34 - BALL_RADIUS) {
        ball.position.z = Math.sign(ball.position.z) * (34 - BALL_RADIUS);
        if (ball.position.z * velocity.y > 0) velocity.y *= -0.55;
      }
      const goal = Math.abs(ball.position.z) < GOAL_HALF_WIDTH - BALL_RADIUS;
      if (!goal && Math.abs(ball.position.x) > GOAL_LINE - BALL_RADIUS) {
        ball.position.x = Math.sign(ball.position.x) * (GOAL_LINE - BALL_RADIUS);
        if (ball.position.x * velocity.x > 0) velocity.x *= -0.55;
      } else if (goal && Math.abs(before) <= GOAL_LINE && Math.abs(ball.position.x) > GOAL_LINE) {
        if (ball.position.x > 0) home += 1; else away += 1;
        drawScore(home, away);
        velocity.set(0, 0);
        resetTimer = 2.5;
        break;
      }
      ball.rotation.x += velocity.y * step / BALL_RADIUS;
      ball.rotation.z -= velocity.x * step / BALL_RADIUS;
    }
    velocity.multiplyScalar(Math.exp(-1.25 * delta));
    if (velocity.lengthSq() < 0.0025) velocity.set(0, 0);
    shadow.position.set(ball.position.x, FIELD_Y + 0.018, ball.position.z);
  }
  return { group, update };
}
