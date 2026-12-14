import * as THREE from 'three';

interface SubPool {
  points: THREE.Points;
  geom: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  positions: Float32Array;
  colors: Float32Array;
  velocities: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  active: Uint8Array;
  count: number;
  cursor: number;
}

export interface BathParticlePool {
  emitSteamBurst: (x: number, y: number, z: number) => void;
  emitSplashBurst: (x: number, y: number, z: number, dirX: number, dirZ: number) => void;
  emitYuzuAroma: (x: number, y: number, z: number) => void;
  emitMusicNote: (x: number, y: number, z: number) => void;
  emitHeadSteamWisp: (x: number, y: number, z: number) => void;
  emitSoapBubbles: (x: number, y: number, z: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(24, 24, 2, 24, 24, 22);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.5, 'rgba(248, 252, 255, 0.58)');
  grad.addColorStop(1, 'rgba(248, 252, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMusicNoteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  // Soft golden aura halo
  const halo = ctx.createRadialGradient(32, 34, 2, 32, 34, 28);
  halo.addColorStop(0, 'rgba(255, 224, 138, 0.55)');
  halo.addColorStop(0.55, 'rgba(248, 198, 96, 0.18)');
  halo.addColorStop(1, 'rgba(248, 198, 96, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 64, 64);

  // Crisp glowing eighth note silhouette
  ctx.fillStyle = 'rgba(255, 240, 186, 0.98)';
  ctx.strokeStyle = 'rgba(255, 240, 186, 0.98)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(25, 43, 8.5, 6.2, -0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(32, 41);
  ctx.lineTo(32, 16);
  ctx.quadraticCurveTo(44, 18, 46, 27);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoapBubbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const fill = ctx.createRadialGradient(26, 24, 4, 32, 32, 26);
  fill.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  fill.addColorStop(0.68, 'rgba(232, 248, 255, 0.22)');
  fill.addColorStop(0.9, 'rgba(255, 255, 255, 0.88)');
  fill.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();

  // Crisp translucent soap rim + warm highlight glint
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(32, 32, 23, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(23, 21, 5.5, 3.2, -0.55, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSubPool(scene: THREE.Scene, spriteTex: THREE.CanvasTexture, count: number, size: number, opacity: number): SubPool {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count);
  const active = new Uint8Array(count);
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999;

  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('color', colAttr);

  const mat = new THREE.PointsMaterial({
    size,
    map: spriteTex,
    transparent: true,
    opacity,
    vertexColors: true,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  scene.add(points);

  return { points, geom, mat, positions, colors, velocities, life, maxLife, active, count, cursor: 0 };
}

function allocSubSlot(pool: SubPool): number {
  for (let k = 0; k < pool.count; k++) {
    const idx = (pool.cursor + k) % pool.count;
    if (pool.active[idx] === 0) {
      pool.cursor = (idx + 1) % pool.count;
      return idx;
    }
  }
  const idx = pool.cursor;
  pool.cursor = (pool.cursor + 1) % pool.count;
  return idx;
}

export function createBathParticlePool(scene: THREE.Scene): BathParticlePool {
  const spriteTex = createSoftParticleTexture();
  const noteTex = createMusicNoteTexture();
  const bubbleTex = createSoapBubbleTexture();
  const steamPool = makeSubPool(scene, spriteTex, 80, 0.28, 0.44);
  const headSteamPool = makeSubPool(scene, spriteTex, 64, 0.32, 0.68);
  const splashPool = makeSubPool(scene, spriteTex, 96, 0.13, 0.86);
  const aromaPool = makeSubPool(scene, spriteTex, 64, 0.088, 0.92);
  const notePool = makeSubPool(scene, noteTex, 48, 0.26, 0.95);
  const bubblePool = makeSubPool(scene, bubbleTex, 72, 0.16, 0.92);

  return {
    emitSteamBurst(x: number, y: number, z: number) {
      for (let i = 0; i < 22; i++) {
        const idx = allocSubSlot(steamPool);
        const angle = Math.random() * Math.PI * 2;
        const rad = 0.08 + Math.random() * 0.24;
        steamPool.active[idx] = 1;
        steamPool.life[idx] = 0;
        steamPool.maxLife[idx] = 1.1 + Math.random() * 0.65;
        steamPool.positions[idx * 3] = x + Math.cos(angle) * rad;
        steamPool.positions[idx * 3 + 1] = y + Math.random() * 0.18;
        steamPool.positions[idx * 3 + 2] = z + Math.sin(angle) * rad;
        steamPool.velocities[idx * 3] = Math.cos(angle) * (0.14 + Math.random() * 0.14);
        steamPool.velocities[idx * 3 + 1] = 0.48 + Math.random() * 0.36;
        steamPool.velocities[idx * 3 + 2] = Math.sin(angle) * (0.14 + Math.random() * 0.14);
        steamPool.colors[idx * 3] = 0.98;
        steamPool.colors[idx * 3 + 1] = 0.98;
        steamPool.colors[idx * 3 + 2] = 1.0;
      }
      steamPool.geom.attributes.position.needsUpdate = true;
      steamPool.geom.attributes.color.needsUpdate = true;
    },

    emitSplashBurst(x: number, y: number, z: number, dirX: number, dirZ: number) {
      const len = Math.hypot(dirX, dirZ) || 1;
      const fx = dirX / len;
      const fz = dirZ / len;
      for (let i = 0; i < 32; i++) {
        const idx = allocSubSlot(splashPool);
        const spread = (Math.random() - 0.5) * 1.4;
        const speed = 1.2 + Math.random() * 2.1;
        const cs = Math.cos(spread);
        const sn = Math.sin(spread);
        splashPool.active[idx] = 1;
        splashPool.life[idx] = 0;
        splashPool.maxLife[idx] = 0.48 + Math.random() * 0.28;
        splashPool.positions[idx * 3] = x + fx * 0.25 + (Math.random() - 0.5) * 0.22;
        splashPool.positions[idx * 3 + 1] = y + 0.06 + Math.random() * 0.1;
        splashPool.positions[idx * 3 + 2] = z + fz * 0.25 + (Math.random() - 0.5) * 0.22;
        splashPool.velocities[idx * 3] = (fx * cs - fz * sn) * speed;
        splashPool.velocities[idx * 3 + 1] = 1.9 + Math.random() * 1.45;
        splashPool.velocities[idx * 3 + 2] = (fx * sn + fz * cs) * speed;
        splashPool.colors[idx * 3] = 0.9;
        splashPool.colors[idx * 3 + 1] = 0.97;
        splashPool.colors[idx * 3 + 2] = 1.0;
      }
      splashPool.geom.attributes.position.needsUpdate = true;
      splashPool.geom.attributes.color.needsUpdate = true;
    },

    emitYuzuAroma(x: number, y: number, z: number) {
      for (let i = 0; i < 16; i++) {
        const idx = allocSubSlot(aromaPool);
        const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
        const rad = 0.08 + Math.random() * 0.14;
        aromaPool.active[idx] = 1;
        aromaPool.life[idx] = 0;
        aromaPool.maxLife[idx] = 1.2 + Math.random() * 0.55;
        aromaPool.positions[idx * 3] = x + Math.cos(angle) * rad;
        aromaPool.positions[idx * 3 + 1] = y + Math.random() * 0.1;
        aromaPool.positions[idx * 3 + 2] = z + Math.sin(angle) * rad;
        aromaPool.velocities[idx * 3] = Math.cos(angle) * 0.24;
        aromaPool.velocities[idx * 3 + 1] = 0.34 + Math.random() * 0.24;
        aromaPool.velocities[idx * 3 + 2] = Math.sin(angle) * 0.24;
        aromaPool.colors[idx * 3] = 1.0;
        aromaPool.colors[idx * 3 + 1] = 0.89;
        aromaPool.colors[idx * 3 + 2] = 0.45;
      }
      aromaPool.geom.attributes.position.needsUpdate = true;
      aromaPool.geom.attributes.color.needsUpdate = true;
    },

    emitMusicNote(x: number, y: number, z: number) {
      const idx = allocSubSlot(notePool);
      const angle = Math.random() * Math.PI * 2;
      notePool.active[idx] = 1;
      notePool.life[idx] = 0;
      notePool.maxLife[idx] = 1.95 + Math.random() * 0.75;
      notePool.positions[idx * 3] = x + (Math.random() - 0.5) * 0.45;
      notePool.positions[idx * 3 + 1] = y + Math.random() * 0.15;
      notePool.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.95;
      notePool.velocities[idx * 3] = Math.cos(angle) * 0.14 - 0.08;
      notePool.velocities[idx * 3 + 1] = 0.44 + Math.random() * 0.22;
      notePool.velocities[idx * 3 + 2] = Math.sin(angle) * 0.14;
      notePool.colors[idx * 3] = 1.0;
      notePool.colors[idx * 3 + 1] = 0.88;
      notePool.colors[idx * 3 + 2] = 0.52;
      notePool.geom.attributes.position.needsUpdate = true;
      notePool.geom.attributes.color.needsUpdate = true;
    },

    emitHeadSteamWisp(x: number, y: number, z: number) {
      for (let i = 0; i < 3; i++) {
        const idx = allocSubSlot(headSteamPool);
        const angle = Math.random() * Math.PI * 2;
        const rad = 0.04 + Math.random() * 0.12;
        headSteamPool.active[idx] = 1;
        headSteamPool.life[idx] = 0;
        headSteamPool.maxLife[idx] = 1.45 + Math.random() * 0.65;
        headSteamPool.positions[idx * 3] = x + Math.cos(angle) * rad;
        headSteamPool.positions[idx * 3 + 1] = y + Math.random() * 0.08;
        headSteamPool.positions[idx * 3 + 2] = z + Math.sin(angle) * rad;
        headSteamPool.velocities[idx * 3] = Math.cos(angle) * (0.04 + Math.random() * 0.06);
        headSteamPool.velocities[idx * 3 + 1] = 0.36 + Math.random() * 0.18;
        headSteamPool.velocities[idx * 3 + 2] = Math.sin(angle) * (0.04 + Math.random() * 0.06);
        headSteamPool.colors[idx * 3] = 1.0;
        headSteamPool.colors[idx * 3 + 1] = 0.99;
        headSteamPool.colors[idx * 3 + 2] = 0.99;
      }
      headSteamPool.geom.attributes.position.needsUpdate = true;
      headSteamPool.geom.attributes.color.needsUpdate = true;
    },

    emitSoapBubbles(x: number, y: number, z: number) {
      for (let i = 0; i < 4; i++) {
        const idx = allocSubSlot(bubblePool);
        const angle = Math.random() * Math.PI * 2;
        const rad = 0.05 + Math.random() * 0.18;
        bubblePool.active[idx] = 1;
        bubblePool.life[idx] = 0;
        bubblePool.maxLife[idx] = 1.25 + Math.random() * 0.75;
        bubblePool.positions[idx * 3] = x + Math.cos(angle) * rad;
        bubblePool.positions[idx * 3 + 1] = y + (Math.random() - 0.35) * 0.18;
        bubblePool.positions[idx * 3 + 2] = z + Math.sin(angle) * rad;
        bubblePool.velocities[idx * 3] = Math.cos(angle) * (0.14 + Math.random() * 0.14);
        bubblePool.velocities[idx * 3 + 1] = 0.34 + Math.random() * 0.22;
        bubblePool.velocities[idx * 3 + 2] = Math.sin(angle) * (0.14 + Math.random() * 0.14);
        // Translucent white soap foam & soft warm pastel glint
        bubblePool.colors[idx * 3] = 1.0;
        bubblePool.colors[idx * 3 + 1] = i === 0 ? 0.96 : 0.99;
        bubblePool.colors[idx * 3 + 2] = i === 0 ? 0.86 : 1.0;
      }
      bubblePool.geom.attributes.position.needsUpdate = true;
      bubblePool.geom.attributes.color.needsUpdate = true;
    },

    update(dt: number) {
      const clampedDt = Math.min(dt, 0.05);

      // 1. Steam
      let sDirty = false;
      for (let i = 0; i < steamPool.count; i++) {
        if (steamPool.active[i] === 0) continue;
        sDirty = true;
        steamPool.life[i] += clampedDt;
        const t = steamPool.life[i] / steamPool.maxLife[i];
        if (t >= 1) {
          steamPool.active[i] = 0;
          steamPool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        steamPool.velocities[i3] *= 0.97;
        steamPool.velocities[i3 + 2] *= 0.97;
        steamPool.positions[i3] += steamPool.velocities[i3] * clampedDt;
        steamPool.positions[i3 + 1] += steamPool.velocities[i3 + 1] * clampedDt;
        steamPool.positions[i3 + 2] += steamPool.velocities[i3 + 2] * clampedDt;
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        steamPool.colors[i3] = fade;
        steamPool.colors[i3 + 1] = fade;
        steamPool.colors[i3 + 2] = fade;
      }
      if (sDirty) {
        steamPool.geom.attributes.position.needsUpdate = true;
        steamPool.geom.attributes.color.needsUpdate = true;
      }

      // 1b. Head thermal steam wisps
      let hsDirty = false;
      for (let i = 0; i < headSteamPool.count; i++) {
        if (headSteamPool.active[i] === 0) continue;
        hsDirty = true;
        headSteamPool.life[i] += clampedDt;
        const t = headSteamPool.life[i] / headSteamPool.maxLife[i];
        if (t >= 1) {
          headSteamPool.active[i] = 0;
          headSteamPool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        headSteamPool.positions[i3] +=
          (headSteamPool.velocities[i3] + Math.sin(headSteamPool.life[i] * 3.2 + i) * 0.08) * clampedDt;
        headSteamPool.positions[i3 + 1] += headSteamPool.velocities[i3 + 1] * clampedDt;
        headSteamPool.positions[i3 + 2] +=
          (headSteamPool.velocities[i3 + 2] + Math.cos(headSteamPool.life[i] * 2.6 + i) * 0.06) * clampedDt;
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        headSteamPool.colors[i3] = fade;
        headSteamPool.colors[i3 + 1] = fade;
        headSteamPool.colors[i3 + 2] = fade;
      }
      if (hsDirty) {
        headSteamPool.geom.attributes.position.needsUpdate = true;
        headSteamPool.geom.attributes.color.needsUpdate = true;
      }

      // 2. Splash droplets
      let wDirty = false;
      for (let i = 0; i < splashPool.count; i++) {
        if (splashPool.active[i] === 0) continue;
        wDirty = true;
        splashPool.life[i] += clampedDt;
        const t = splashPool.life[i] / splashPool.maxLife[i];
        if (t >= 1) {
          splashPool.active[i] = 0;
          splashPool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        splashPool.velocities[i3 + 1] -= 7.8 * clampedDt;
        splashPool.positions[i3] += splashPool.velocities[i3] * clampedDt;
        splashPool.positions[i3 + 1] += splashPool.velocities[i3 + 1] * clampedDt;
        splashPool.positions[i3 + 2] += splashPool.velocities[i3 + 2] * clampedDt;
        if (splashPool.positions[i3 + 1] < 0.01) {
          splashPool.positions[i3 + 1] = 0.01;
          splashPool.velocities[i3 + 1] *= -0.2;
        }
        const fade = Math.max(0.15, 1 - t * 0.85);
        splashPool.colors[i3] = 0.88 * fade;
        splashPool.colors[i3 + 1] = 0.97 * fade;
        splashPool.colors[i3 + 2] = 1.0 * fade;
      }
      if (wDirty) {
        splashPool.geom.attributes.position.needsUpdate = true;
        splashPool.geom.attributes.color.needsUpdate = true;
      }

      // 3. Yuzu golden aroma sparkles
      let aDirty = false;
      for (let i = 0; i < aromaPool.count; i++) {
        if (aromaPool.active[i] === 0) continue;
        aDirty = true;
        aromaPool.life[i] += clampedDt;
        const t = aromaPool.life[i] / aromaPool.maxLife[i];
        if (t >= 1) {
          aromaPool.active[i] = 0;
          aromaPool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        const vx = aromaPool.velocities[i3];
        const vz = aromaPool.velocities[i3 + 2];
        aromaPool.velocities[i3] = (vx - vz * 1.5 * clampedDt) * 0.985;
        aromaPool.velocities[i3 + 2] = (vz + vx * 1.5 * clampedDt) * 0.985;
        aromaPool.positions[i3] += aromaPool.velocities[i3] * clampedDt;
        aromaPool.positions[i3 + 1] += aromaPool.velocities[i3 + 1] * clampedDt;
        aromaPool.positions[i3 + 2] += aromaPool.velocities[i3 + 2] * clampedDt;
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        aromaPool.colors[i3] = 1.0 * fade;
        aromaPool.colors[i3 + 1] = 0.89 * fade;
        aromaPool.colors[i3 + 2] = 0.44 * fade;
      }
      if (aDirty) {
        aromaPool.geom.attributes.position.needsUpdate = true;
        aromaPool.geom.attributes.color.needsUpdate = true;
      }

      // 4. Golden Lo-Fi DJ musical note particles
      let nDirty = false;
      for (let i = 0; i < notePool.count; i++) {
        if (notePool.active[i] === 0) continue;
        nDirty = true;
        notePool.life[i] += clampedDt;
        const t = notePool.life[i] / notePool.maxLife[i];
        if (t >= 1) {
          notePool.active[i] = 0;
          notePool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        notePool.positions[i3] += (notePool.velocities[i3] + Math.sin(notePool.life[i] * 3.4 + i) * 0.14) * clampedDt;
        notePool.positions[i3 + 1] += notePool.velocities[i3 + 1] * clampedDt;
        notePool.positions[i3 + 2] += (notePool.velocities[i3 + 2] + Math.cos(notePool.life[i] * 2.8 + i) * 0.12) * clampedDt;
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        notePool.colors[i3] = 1.0 * fade;
        notePool.colors[i3 + 1] = 0.88 * fade;
        notePool.colors[i3 + 2] = 0.52 * fade;
      }
      if (nDirty) {
        notePool.geom.attributes.position.needsUpdate = true;
        notePool.geom.attributes.color.needsUpdate = true;
      }

      // 5. Floating translucent soap bubbles & warm sparkles (scrubbing)
      let bDirty = false;
      for (let i = 0; i < bubblePool.count; i++) {
        if (bubblePool.active[i] === 0) continue;
        bDirty = true;
        bubblePool.life[i] += clampedDt;
        const t = bubblePool.life[i] / bubblePool.maxLife[i];
        if (t >= 1) {
          bubblePool.active[i] = 0;
          bubblePool.positions[i * 3 + 1] = -999;
          continue;
        }
        const i3 = i * 3;
        bubblePool.positions[i3] +=
          (bubblePool.velocities[i3] + Math.sin(bubblePool.life[i] * 4.2 + i) * 0.11) * clampedDt;
        bubblePool.positions[i3 + 1] += bubblePool.velocities[i3 + 1] * clampedDt;
        bubblePool.positions[i3 + 2] +=
          (bubblePool.velocities[i3 + 2] + Math.cos(bubblePool.life[i] * 3.6 + i) * 0.11) * clampedDt;
        const fade = Math.sin(Math.min(1, t) * Math.PI);
        bubblePool.colors[i3] = fade;
        bubblePool.colors[i3 + 1] = fade;
        bubblePool.colors[i3 + 2] = fade;
      }
      if (bDirty) {
        bubblePool.geom.attributes.position.needsUpdate = true;
        bubblePool.geom.attributes.color.needsUpdate = true;
      }
    },

    dispose() {
      for (const p of [steamPool, headSteamPool, splashPool, aromaPool, notePool, bubblePool]) {
        scene.remove(p.points);
        p.geom.dispose();
        p.mat.dispose();
      }
      spriteTex.dispose();
      noteTex.dispose();
      bubbleTex.dispose();
    },
  };
}
