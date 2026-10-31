import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';
import { COURT_FLOOR, HOOP_HEIGHT, HOOP_X, HOOP_Z, basketballCourtGround } from './basketball-court.js';
import { CHUNK_SIZE, WORLD_LIMIT } from './districts.js';

const BALL_RADIUS = 0.12;
const RIM_RADIUS = 0.23;
const GRAVITY = 9.81;

function scoreboard(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('篮球广场无法创建记分牌：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.7, 0.15), new THREE.MeshStandardMaterial({ color: 0x253b42, roughness: 0.6 }));
  frame.position.set(4.9, 4.4, -10.9);
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.55, 0.14), frame.material);
  support.position.set(4.9, 1.78, -10.9);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.45), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'basketball live scoreboard';
  screen.position.set(4.9, 4.4, -10.81);
  group.add(support, frame, screen);
  return (made, attempts) => {
    context.fillStyle = '#173d45'; context.fillRect(0, 0, 512, 192);
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#9fded1'; context.font = 'bold 21px sans-serif';
    context.fillText('ARC  /  CITY COURT', 256, 29);
    context.fillStyle = '#ecf4e8'; context.font = 'bold 23px sans-serif';
    context.fillText('MADE', 130, 71); context.fillText('SHOTS', 382, 71);
    context.font = 'bold 77px sans-serif';
    context.fillText(String(made), 130, 131); context.fillText(String(attempts), 382, 131);
    texture.needsUpdate = true;
  };
}

export function createBasketballActivity(centerX, centerZ) {
  const group = new THREE.Group();
  group.name = 'basketball activity';
  group.position.set(centerX, 0, centerZ);
  const ball = new THREE.Group();
  ball.name = 'basketball';
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 16), new THREE.MeshStandardMaterial({ color: 0xd47737, roughness: 0.85 })));
  const seamGeometry = new THREE.TorusGeometry(BALL_RADIUS + 0.001, 0.0025, 4, 32);
  const seamMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2921, roughness: 0.9 });
  for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const seam = new THREE.Mesh(seamGeometry, seamMaterial);
    seam.rotation.y = angle;
    ball.add(seam);
  }
  group.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x12251c, transparent: true, opacity: 0.23, depthWrite: false }));
  group.add(shadow);
  const light = new THREE.PointLight(0xc5eddf, 0, 25, 2);
  light.position.set(0, 6, 0);
  group.add(light);
  const drawScore = scoreboard(group), velocity = new THREE.Vector3();
  let made = 0, attempts = 0, carrying = false, shotActive = false, releaseGrace = 0, outsideTime = 0;
  let lastX = 0, lastZ = 0, heading = 0;
  ball.position.set(0, COURT_FLOOR + BALL_RADIUS, 5.5);
  drawScore(made, attempts);

  function drop() {
    if (!carrying) return;
    carrying = false;
    velocity.set(0, 0, 0);
    releaseGrace = 0.25;
  }

  function interact(player, yaw) {
    const px = player.x - centerX, pz = player.z - centerZ;
    if (carrying) {
      if (Math.abs(px) > 11.3 || pz > 10.4 || pz < -10.3) { drop(); return null; }
      heading = yaw;
      ball.position.set(px - Math.sin(yaw) * 0.55, player.y - 0.45, pz - Math.cos(yaw) * 0.55);
      const distance = Math.hypot(ball.position.x - HOOP_X, ball.position.z - HOOP_Z);
      const duration = THREE.MathUtils.clamp(1.1 + distance * 0.065, 1.25, 2.1);
      velocity.set(-Math.sin(yaw) * distance / duration, (HOOP_HEIGHT - ball.position.y + GRAVITY * duration * duration / 2) / duration, -Math.cos(yaw) * distance / duration);
      carrying = false;
      shotActive = true;
      releaseGrace = 0.3;
      attempts += 1;
      drawScore(made, attempts);
      return { action: 'shot', message: '已投篮 · 靠近球按 E / 互动拾球' };
    }
    const floor = basketballCourtGround(px, pz);
    if (floor === null || Math.abs(player.y - PLAYER_EYE_HEIGHT - floor) > 0.7 || ball.position.y > 1.5 || Math.hypot(ball.position.x - px, ball.position.z - pz) > 1.2) return null;
    carrying = true;
    shotActive = false;
    velocity.set(0, 0, 0);
    heading = yaw;
    lastX = px; lastZ = pz;
    return { action: 'pickup', message: '已拿球 · 转动镜头让篮筐在正前方 · E / 互动投篮' };
  }

  function displacePerson(x, z, radius) {
    const dx = ball.position.x - x, dz = ball.position.z - z, distance = Math.hypot(dx, dz);
    if (distance >= radius) return;
    const nx = distance > 0.00001 ? dx / distance : 1, nz = distance > 0.00001 ? dz / distance : 0;
    ball.position.x = x + nx * radius; ball.position.z = z + nz * radius;
    const toward = velocity.x * nx + velocity.z * nz;
    if (toward < 0) { velocity.x -= 1.3 * toward * nx; velocity.z -= 1.3 * toward * nz; }
  }

  const chunk = (value) => Math.max(0, Math.min(Math.ceil(WORLD_LIMIT * 2 / CHUNK_SIZE) - 1, Math.floor((value + WORLD_LIMIT) / CHUNK_SIZE)));
  const courtChunkX = chunk(centerX), courtChunkZ = chunk(centerZ);
  const nearCourt = (position) => Math.abs(chunk(position.x) - courtChunkX) <= 1 && Math.abs(chunk(position.z) - courtChunkZ) <= 1;
  function update(delta, player, pedestrians, visualPosition, cameraPosition, night) {
    group.visible = nearCourt(visualPosition) || nearCourt(cameraPosition);
    light.intensity = night * 30;
    const px = player.x - centerX, pz = player.z - centerZ;
    if (carrying) {
      const dx = px - lastX, dz = pz - lastZ, distance = Math.hypot(dx, dz);
      if (distance > 4 || Math.abs(px) > 11.3 || pz > 10.4 || pz < -10.3) drop();
      else {
        if (distance > 0.0001) heading = Math.atan2(-dx, -dz);
        ball.position.set(px + Math.cos(heading) * 0.42 - Math.sin(heading) * 0.18, player.y - 0.55, pz - Math.sin(heading) * 0.42 - Math.cos(heading) * 0.18);
        lastX = px; lastZ = pz;
      }
    }
    if (!carrying && delta > 0) {
      releaseGrace = Math.max(0, releaseGrace - delta);
      const steps = Math.max(1, Math.ceil(delta / 0.012)), step = delta / steps;
      for (let i = 0; i < steps; i += 1) {
        const before = ball.position.clone();
        velocity.y -= GRAVITY * step;
        ball.position.addScaledVector(velocity, step);
        if (shotActive && before.y > HOOP_HEIGHT && ball.position.y <= HOOP_HEIGHT && velocity.y < 0) {
          const t = (before.y - HOOP_HEIGHT) / (before.y - ball.position.y);
          const x = THREE.MathUtils.lerp(before.x, ball.position.x, t), z = THREE.MathUtils.lerp(before.z, ball.position.z, t);
          if (Math.hypot(x - HOOP_X, z - HOOP_Z) < RIM_RADIUS - BALL_RADIUS - 0.018) {
            made += 1; shotActive = false; drawScore(made, attempts);
          }
        }
        if (before.z >= -7.90 + BALL_RADIUS && ball.position.z < -7.90 + BALL_RADIUS && Math.abs(ball.position.x) < 0.94 + BALL_RADIUS && ball.position.y > 2.74 - BALL_RADIUS && ball.position.y < 3.86 + BALL_RADIUS) {
          ball.position.z = -7.90 + BALL_RADIUS;
          velocity.z = Math.abs(velocity.z) * 0.65;
        }
        if (before.z <= -8.08 - BALL_RADIUS && ball.position.z > -8.08 - BALL_RADIUS && Math.abs(ball.position.x) < 0.94 + BALL_RADIUS && ball.position.y > 2.74 - BALL_RADIUS && ball.position.y < 3.86 + BALL_RADIUS) {
          ball.position.z = -8.08 - BALL_RADIUS;
          velocity.z = -Math.abs(velocity.z) * 0.65;
        }
        const rx = ball.position.x - HOOP_X, rz = ball.position.z - HOOP_Z, radial = Math.hypot(rx, rz);
        if (radial > 0.00001) {
          const nx = rx / radial, nz = rz / radial, dx = (radial - RIM_RADIUS) * nx, dz = (radial - RIM_RADIUS) * nz, dy = ball.position.y - HOOP_HEIGHT;
          const distance = Math.hypot(dx, dy, dz), contact = BALL_RADIUS + 0.018;
          if (distance < contact && distance > 0.00001) {
            const ux = dx / distance, uy = dy / distance, uz = dz / distance;
            ball.position.x += ux * (contact - distance); ball.position.y += uy * (contact - distance); ball.position.z += uz * (contact - distance);
            const toward = velocity.x * ux + velocity.y * uy + velocity.z * uz;
            if (toward < 0) velocity.addScaledVector(new THREE.Vector3(ux, uy, uz), -1.55 * toward);
          }
        }
        if (ball.position.y < 2.4) {
          if (Math.abs(ball.position.x) > 12.25 - BALL_RADIUS && Math.abs(ball.position.z) < 11) {
            ball.position.x = Math.sign(ball.position.x) * (12.25 - BALL_RADIUS); velocity.x *= -0.55;
          }
          if (ball.position.z < -11 + BALL_RADIUS) { ball.position.z = -11 + BALL_RADIUS; velocity.z = Math.abs(velocity.z) * 0.55; }
          if (ball.position.z > 11 - BALL_RADIUS && before.z <= 11 && Math.abs(ball.position.x) > 2.15 - BALL_RADIUS) {
            ball.position.z = 11 - BALL_RADIUS; velocity.z = -Math.abs(velocity.z) * 0.55;
          }
        }
        if (ball.position.y < 1.8) {
          if (releaseGrace === 0 && Math.abs(player.y - PLAYER_EYE_HEIGHT) < 1) displacePerson(px, pz, 0.46);
          for (const person of pedestrians) {
            const x = (person.minX + person.maxX) / 2 - centerX, z = (person.minZ + person.maxZ) / 2 - centerZ;
            if (Math.abs(x - ball.position.x) < 0.5 && Math.abs(z - ball.position.z) < 0.5) displacePerson(x, z, 0.46);
          }
        }
        const floor = basketballCourtGround(ball.position.x, ball.position.z);
        const ground = floor === null ? 0 : floor;
        if (ball.position.y < ground + BALL_RADIUS) {
          ball.position.y = ground + BALL_RADIUS;
          if (velocity.y < -0.7) velocity.y *= -0.55; else velocity.y = 0;
          velocity.x *= Math.exp(-2.4 * step); velocity.z *= Math.exp(-2.4 * step);
        }
        ball.rotation.x += velocity.z * step / BALL_RADIUS;
        ball.rotation.z -= velocity.x * step / BALL_RADIUS;
      }
      if (Math.abs(ball.position.x) > 13 || Math.abs(ball.position.z) > 12) outsideTime += delta; else outsideTime = 0;
      if (outsideTime > 2) {
        ball.position.set(0, COURT_FLOOR + BALL_RADIUS, 5.5);
        velocity.set(0, 0, 0); outsideTime = 0; shotActive = false;
      }
    }
    const floor = basketballCourtGround(ball.position.x, ball.position.z);
    shadow.position.set(ball.position.x, (floor === null ? 0 : floor) + 0.018, ball.position.z);
    shadow.material.opacity = Math.max(0.05, 0.23 - (ball.position.y - (floor === null ? 0 : floor)) * 0.025);
  }
  function hint(player) {
    if (carrying) return '转动镜头让篮筐在正前方 · E / 互动投篮';
    return basketballCourtGround(player.x - centerX, player.z - centerZ) === null ? '' : '篮球场：靠近球按 E / 互动拾球';
  }
  return { group, interact, drop, update, hint };
}
