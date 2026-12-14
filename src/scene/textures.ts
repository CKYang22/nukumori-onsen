import * as THREE from 'three';

function setupTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createForestFloorTexture(anisotropy: number, repeatX = 18, repeatY = 20): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#485444';
  cctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 2 + Math.random() * 14;
    const roll = Math.random();
    cctx.fillStyle =
      roll < 0.35
        ? 'rgba(54,72,46,0.28)'
        : roll < 0.7
          ? 'rgba(84,76,62,0.22)'
          : 'rgba(110,126,96,0.18)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();

    bctx.fillStyle = roll < 0.5 ? 'rgba(50,50,50,0.25)' : 'rgba(195,195,195,0.22)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: setupTexture(colorCanvas, true, anisotropy, repeatX, repeatY),
    bumpMap: setupTexture(bumpCanvas, false, anisotropy, repeatX, repeatY),
  };
}

export function createHinokiWoodTexture(anisotropy: number, repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c89b68';
  ctx.fillRect(0, 0, 256, 256);

  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255,235,205,0.08)' : 'rgba(95,60,28,0.08)';
    ctx.fillRect(0, y0, 256, 64);

    ctx.fillStyle = 'rgba(72,45,22,0.32)';
    ctx.fillRect(0, y0, 256, 2);

    for (let i = 0; i < 28; i++) {
      const gy = y0 + 4 + Math.random() * 56;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(130,84,42,0.22)' : 'rgba(240,210,170,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + (Math.random() - 0.5) * 4, 170, gy + (Math.random() - 0.5) * 4, 256, gy);
      ctx.stroke();
    }
  }

  return setupTexture(canvas, true, anisotropy, repeatX, repeatY);
}

export function createDarkTimberTexture(anisotropy: number, repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b2c23';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 60; i++) {
    const y = Math.random() * 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(20,14,10,0.38)' : 'rgba(90,68,52,0.22)';
    ctx.lineWidth = 1 + Math.random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + (Math.random() - 0.5) * 3);
    ctx.stroke();
  }

  return setupTexture(canvas, true, anisotropy, repeatX, repeatY);
}

export function createFlagstoneTexture(anisotropy: number, repeatX = 8, repeatY = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#37423a';
  cctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, 256, 256);

  const tiles = [
    [4, 4, 118, 76],
    [130, 4, 122, 116],
    [4, 88, 118, 84],
    [130, 128, 122, 124],
    [4, 180, 118, 72],
  ];

  tiles.forEach(([x, y, w, h], idx) => {
    const shade = 88 + (idx % 3) * 10;
    cctx.fillStyle = `rgb(${shade - 6}, ${shade}, ${shade + 5})`;
    cctx.beginPath();
    cctx.roundRect(x, y, w, h, 8);
    cctx.fill();

    bctx.fillStyle = `rgb(${175 + (idx % 3) * 18}, ${175 + (idx % 3) * 18}, ${175 + (idx % 3) * 18})`;
    bctx.beginPath();
    bctx.roundRect(x, y, w, h, 8);
    bctx.fill();

    for (let s = 0; s < 35; s++) {
      const sx = x + 6 + Math.random() * (w - 12);
      const sy = y + 6 + Math.random() * (h - 12);
      cctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,24,28,0.14)';
      cctx.fillRect(sx, sy, 2, 2);
    }
  });

  return {
    map: setupTexture(colorCanvas, true, anisotropy, repeatX, repeatY),
    bumpMap: setupTexture(bumpCanvas, false, anisotropy, repeatX, repeatY),
  };
}

export function createVolcanicRockTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  // Warm deep grey-brown basalt base (clearly separated from dark hair even at dusk/night)
  cctx.fillStyle = '#6d645d';
  cctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, 256, 256);

  // Soft watercolor washes
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 18 + Math.random() * 28;
    cctx.fillStyle = i % 2 === 0 ? 'rgba(134,122,112,0.22)' : 'rgba(78,71,66,0.24)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
  }

  // Hand-painted mineral grain & porous basalt stipples
  for (let i = 0; i < 460; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1.6 + Math.random() * 7.5;
    const tone = i % 3;
    cctx.fillStyle =
      tone === 0
        ? 'rgba(62,56,52,0.30)'
        : tone === 1
          ? 'rgba(148,136,124,0.26)'
          : 'rgba(166,154,138,0.18)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();

    bctx.fillStyle = tone === 0 ? 'rgba(36,36,36,0.38)' : 'rgba(218,218,218,0.32)';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: setupTexture(colorCanvas, true, anisotropy, 2, 2),
    bumpMap: setupTexture(bumpCanvas, false, anisotropy, 2, 2),
  };
}

export function createWashiTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2ead9';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = 'rgba(180,164,138,0.22)';
    ctx.lineWidth = 1;
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 18);
    ctx.stroke();
  }

  return setupTexture(canvas, true, anisotropy, 1, 1);
}

export function createBambooLanternTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 256;
  emissiveCanvas.height = 256;
  const ectx = emissiveCanvas.getContext('2d')!;

  // Aged golden-olive weathered bamboo culm base
  const grad = cctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#727947');
  grad.addColorStop(0.25, '#8c9258');
  grad.addColorStop(0.55, '#7e864e');
  grad.addColorStop(0.85, '#969a5d');
  grad.addColorStop(1, '#727947');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 256, 256);

  // Fine vertical bamboo fiber streaks
  for (let x = 0; x < 256; x += 3) {
    cctx.fillStyle = x % 6 === 0 ? 'rgba(42, 48, 24, 0.14)' : 'rgba(225, 224, 170, 0.08)';
    cctx.fillRect(x, 0, 1, 256);
  }

  // Dark horizontal bamboo node bands
  [78, 186].forEach((ny) => {
    cctx.fillStyle = 'rgba(48, 44, 24, 0.55)';
    cctx.fillRect(0, ny - 3, 256, 6);
    cctx.fillStyle = 'rgba(220, 210, 155, 0.25)';
    cctx.fillRect(0, ny + 3, 256, 2);
  });

  // Emissive mask starts completely dark; carved slits & pinprick constellations glow warm amber
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  const carveHole = (cx: number, cy: number, r: number) => {
    cctx.fillStyle = '#382a16';
    cctx.beginPath();
    cctx.arc(cx, cy, r + 1.2, 0, Math.PI * 2);
    cctx.fill();
    cctx.fillStyle = '#ffd58a';
    cctx.beginPath();
    cctx.arc(cx, cy, r, 0, Math.PI * 2);
    cctx.fill();

    const g = ectx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.45);
    g.addColorStop(0, '#fff2c2');
    g.addColorStop(0.65, '#ffbe5c');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = g;
    ectx.beginPath();
    ectx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
    ectx.fill();
  };

  // 4 artistic carved faces around the cylinder circumference
  for (let f = 0; f < 4; f++) {
    const baseX = 32 + f * 64;
    // Vertical carved light slit in middle internode
    cctx.fillStyle = '#3a2b17';
    cctx.beginPath();
    cctx.roundRect(baseX - 3.5, 96, 7, 68, 3.5);
    cctx.fill();
    cctx.fillStyle = '#ffcf7d';
    cctx.beginPath();
    cctx.roundRect(baseX - 2.2, 98, 4.4, 64, 2.2);
    cctx.fill();

    ectx.fillStyle = '#ffc766';
    ectx.beginPath();
    ectx.roundRect(baseX - 3, 97, 6, 66, 3);
    ectx.fill();

    // Flanking pierced sakura/starlight pinholes
    carveHole(baseX - 14, 114, 3.2);
    carveHole(baseX + 14, 114, 3.2);
    carveHole(baseX - 11, 134, 2.4);
    carveHole(baseX + 11, 134, 2.4);
    carveHole(baseX - 15, 152, 3.0);
    carveHole(baseX + 15, 152, 3.0);

    // Lower subtle constellation dots
    carveHole(baseX, 212, 3.4);
    carveHole(baseX - 12, 224, 2.2);
    carveHole(baseX + 12, 224, 2.2);
  }

  return {
    map: setupTexture(colorCanvas, true, anisotropy, 1, 1),
    emissiveMap: setupTexture(emissiveCanvas, true, anisotropy, 1, 1),
  };
}

export function createCandleGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 240, 195, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 198, 108, 0.62)');
  grad.addColorStop(0.62, 'rgba(255, 165, 68, 0.18)');
  grad.addColorStop(1, 'rgba(255, 145, 45, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTatamiTexture(
  anisotropy: number,
  repeatX = 4,
  repeatY = 3,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm sun-kissed igusa rush green-straw base
  ctx.fillStyle = '#b9bd8e';
  ctx.fillRect(0, 0, 256, 256);

  // Fine horizontal & vertical reed weave lines
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,250,224,0.12)' : 'rgba(92,98,58,0.10)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 6) {
    ctx.fillStyle = 'rgba(110,114,72,0.06)';
    ctx.fillRect(x, 0, 1, 256);
  }

  // Alternating half-mat split & dark indigo-green brocade border (heri)
  ctx.fillStyle = '#2d3b32';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 246, 256, 10);
  ctx.fillRect(0, 124, 256, 8);
  ctx.fillStyle = '#4f624e';
  ctx.fillRect(0, 0, 8, 256);
  ctx.fillRect(248, 0, 8, 256);

  // Subtle gold diamond thread accent on heri border
  ctx.fillStyle = 'rgba(216, 188, 120, 0.35)';
  for (let x = 16; x < 248; x += 24) {
    ctx.fillRect(x, 4, 4, 2);
    ctx.fillRect(x, 127, 4, 2);
  }

  return setupTexture(canvas, true, anisotropy, repeatX, repeatY);
}

export function createNorenTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#263447';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y, 256, 1);
  }

  ctx.strokeStyle = '#ece4d4';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 48, 0.25, Math.PI * 1.9);
  ctx.stroke();

  ctx.fillStyle = '#ece4d4';
  ctx.font = 'bold 42px "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('湯', 128, 130);

  return setupTexture(canvas, true, anisotropy, 1, 1);
}

export function createCorridorNorenTexture(
  anisotropy: number,
  variant: 'cream' | 'indigo',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const isCream = variant === 'cream';
  ctx.fillStyle = isCream ? '#f1e9d8' : '#26384d';
  ctx.fillRect(0, 0, 256, 256);

  // Fine linen weave lines
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = isCream ? 'rgba(130, 114, 92, 0.05)' : 'rgba(255, 255, 255, 0.035)';
    ctx.fillRect(0, y, 256, 1);
  }

  const ink = isCream ? '#27394f' : '#efe7d6';
  const accent = isCream ? 'rgba(54, 80, 108, 0.55)' : 'rgba(235, 224, 202, 0.52)';

  // Minimalist round crest with「湯」
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 102, 42, 0.25, Math.PI * 1.9);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = 'bold 38px "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('湯', 128, 104);

  // Gentle Japanese wave ripple motif along lower hem
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  [184, 206, 228].forEach((wy, rowIdx) => {
    ctx.beginPath();
    for (let x = 18; x <= 238; x += 6) {
      const yOff = Math.sin((x / 256) * Math.PI * 4 + rowIdx * 0.9) * 7;
      if (x === 18) ctx.moveTo(x, wy + yOff);
      else ctx.lineTo(x, wy + yOff);
    }
    ctx.stroke();
  });

  return setupTexture(canvas, true, anisotropy, 1, 1);
}

export function createWovenBambooTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c49b63';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 12) {
    for (let x = 0; x < 128; x += 12) {
      const flip = ((x / 12 + y / 12) | 0) % 2 === 0;
      ctx.fillStyle = flip ? '#d6b078' : '#a97e48';
      ctx.fillRect(x + 1, y + 1, 10, 10);
      ctx.fillStyle = 'rgba(72, 48, 22, 0.22)';
      ctx.fillRect(x, y, 12, 1);
      ctx.fillRect(x, y, 1, 12);
    }
  }

  return setupTexture(canvas, true, anisotropy, 2, 1);
}

export function createTanzakuTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#fcf7ec');
  bg.addColorStop(0.68, '#f8ebd9');
  bg.addColorStop(1, '#e89d8e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 96, 256);

  // Subtle gold flecks
  ctx.fillStyle = 'rgba(218, 178, 92, 0.35)';
  [
    [22, 36, 2.5],
    [68, 62, 2],
    [34, 118, 2.8],
    [72, 174, 2],
    [20, 212, 2.4],
  ].forEach(([fx, fy, fr]) => {
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Minimalist vertical ink brushstroke & sakura accent
  ctx.strokeStyle = 'rgba(56, 68, 86, 0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(48, 34);
  ctx.quadraticCurveTo(44, 88, 50, 140);
  ctx.stroke();

  ctx.fillStyle = '#e88b9c';
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(48 + Math.cos(a) * 8, 192 + Math.sin(a) * 8, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return setupTexture(canvas, true, anisotropy, 1, 1);
}

export function createSignboardResources(anisotropy: number): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 640;
  const texture = setupTexture(canvas, true, anisotropy, 1, 1);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  updateSignboardCanvas(canvas, texture, 0, 30, []);
  return { canvas, texture };
}

export function updateSignboardCanvas(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  count: number,
  maxPlayers: number,
  names: string[],
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#332419';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,180,0.03)' : 'rgba(15,10,6,0.12)';
    ctx.fillRect(i * 10, 0, 3, h);
  }

  ctx.strokeStyle = '#9c7c54';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'bold 40px "Noto Serif SC", "Shippori Mincho", serif';
  ctx.textAlign = 'center';
  const titleChars = ['暖', '泉', '小', '筑'];
  titleChars.forEach((ch, idx) => {
    ctx.fillText(ch, w - 68, 86 + idx * 54);
  });

  ctx.fillStyle = '#a83c32';
  ctx.fillRect(w - 86, 305, 36, 36);
  ctx.fillStyle = '#f5ebe0';
  ctx.font = 'bold 18px serif';
  ctx.fillText('泉', w - 68, 329);

  ctx.strokeStyle = 'rgba(220,198,164,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w - 122, 46);
  ctx.lineTo(w - 122, h - 46);
  ctx.stroke();

  ctx.fillStyle = '#e8c488';
  ctx.font = 'bold 28px "Noto Serif SC", serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${count} / ${maxPlayers} 人`, 40, 84);
  ctx.fillStyle = '#d4cbb8';
  ctx.font = '20px "Noto Serif SC", serif';
  ctx.fillText('入浴名录', 40, 118);

  ctx.fillStyle = '#ebe3d3';
  ctx.font = '20px "Noto Serif SC", sans-serif';
  const visible = names.slice(0, 11);
  if (visible.length === 0) {
    ctx.fillStyle = 'rgba(235,227,211,0.55)';
    ctx.fillText('静候旅人入筑', 40, 178);
  } else {
    visible.forEach((name, idx) => {
      ctx.fillStyle = idx === 0 ? '#f4e1b8' : '#dcd3c2';
      ctx.fillText(`· ${name}`, 40, 174 + idx * 38);
    });
    if (names.length > 11) {
      ctx.fillStyle = 'rgba(235,227,211,0.7)';
      ctx.fillText(`… 余 ${names.length - 11} 位`, 40, 174 + 11 * 38);
    }
  }

  texture.needsUpdate = true;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10,12,15,0.62)');
  grad.addColorStop(0.6, 'rgba(10,12,15,0.22)');
  grad.addColorStop(1, 'rgba(10,12,15,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.38)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

const sakuraTextureCache = new Map<string, THREE.CanvasTexture>();
const asanohaTextureCache = new Map<string, THREE.CanvasTexture>();

function drawSakuraBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  petalColor: string,
  centerTint: string,
  outlineTint: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.fillStyle = petalColor;
    ctx.strokeStyle = outlineTint;
    ctx.lineWidth = Math.max(1.2, radius * 0.06);
    ctx.beginPath();
    // Classic notched 5-petal sakura silhouette
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-radius * 0.46, -radius * 0.28, -radius * 0.5, -radius * 0.92, -radius * 0.13, -radius * 1.0);
    ctx.lineTo(0, -radius * 0.80);
    ctx.lineTo(radius * 0.13, -radius * 1.0);
    ctx.bezierCurveTo(radius * 0.5, -radius * 0.92, radius * 0.46, -radius * 0.28, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft blush veining near blossom heart
    ctx.fillStyle = centerTint;
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.28, radius * 0.15, radius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Golden stamen crown dots
  ctx.fillStyle = '#f0ba48';
  for (let s = 0; s < 5; s++) {
    const a = (s * Math.PI * 2) / 5 + 0.3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * radius * 0.23, Math.sin(a) * radius * 0.23, Math.max(1.5, radius * 0.095), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#dc758c';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.8, radius * 0.12), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Generates a high-resolution offscreen canvas texture for the female sakura yukata:
 * soft watercolor base + scattered white/pale-peach 5-petal sakura blossoms & golden stamens.
 */
export function createSakuraYukataTexture(
  baseHex = '#f5c4d0',
  anisotropy = 4,
): THREE.CanvasTexture {
  const key = `${baseHex.toLowerCase()}-v2`;
  const cached = sakuraTextureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(8407);

  // Soft storybook watercolor wash ground
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const isLight = hexLuminance(baseHex) > 0.55;
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, isLight ? 'rgba(255,246,249,0.22)' : 'rgba(255,230,238,0.12)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, isLight ? 'rgba(222,138,162,0.24)' : 'rgba(18,16,24,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate cotton weave micro-grain
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(120,75,85,0.03)';
    ctx.fillRect(0, y, size, 1);
  }

  // Scattered 5-petal sakura blossoms across bodice, front skirt (u~0.5), back skirt (u~0/1), & sleeves
  const blossoms: Array<{ x: number; y: number; r: number; rot: number; white: boolean }> = [
    // Upper bodice / sleeve face blossoms
    { x: 64, y: 108, r: 26, rot: 0.2, white: true },
    { x: 186, y: 112, r: 24, rot: 0.8, white: false },
    { x: 264, y: 158, r: 25, rot: -0.3, white: true },
    { x: 356, y: 116, r: 26, rot: 0.55, white: true },
    { x: 452, y: 142, r: 23, rot: -0.45, white: false },
    { x: 122, y: 214, r: 27, rot: 0.35, white: false },
    { x: 318, y: 232, r: 25, rot: 0.9, white: true },
    // Lower skirt & sleeve bloom band (v near 0..0.5 -> canvas y 260..480)
    { x: 48, y: 312, r: 30, rot: 0.15, white: true },
    { x: 140, y: 382, r: 34, rot: 0.72, white: false },
    { x: 224, y: 318, r: 29, rot: -0.35, white: true },
    { x: 292, y: 404, r: 35, rot: 0.44, white: true },
    { x: 376, y: 326, r: 30, rot: 1.15, white: false },
    { x: 454, y: 396, r: 32, rot: -0.22, white: true },
    { x: 90, y: 456, r: 25, rot: 0.9, white: false },
    { x: 208, y: 462, r: 27, rot: 0.1, white: true },
    { x: 352, y: 460, r: 26, rot: -0.65, white: true },
    { x: 478, y: 456, r: 24, rot: 0.55, white: false },
  ];

  blossoms.forEach((b) => {
    const petalColor = b.white ? 'rgba(255, 253, 254, 0.98)' : 'rgba(255, 212, 224, 0.98)';
    const centerTint = b.white ? 'rgba(242, 146, 170, 0.65)' : 'rgba(230, 108, 138, 0.65)';
    const outlineTint = 'rgba(208, 114, 138, 0.42)';
    for (const dx of [-size, 0, size]) {
      const px = b.x + dx;
      if (px > -b.r * 1.4 && px < size + b.r * 1.4) {
        drawSakuraBlossom(ctx, px, b.y, b.r, b.rot, petalColor, centerTint, outlineTint);
      }
    }
  });

  // Drifting single petals & delicate golden sprinkles
  for (let i = 0; i < 40; i++) {
    const px = rand() * size;
    const py = 36 + rand() * (size - 56);
    const rot = rand() * Math.PI * 2;
    const pr = 6 + rand() * 6;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,253,0.92)' : 'rgba(252,196,212,0.92)';
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 0.54, pr, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = setupTexture(canvas, true, anisotropy, 1, 1);
  sakuraTextureCache.set(key, tex);
  return tex;
}

/**
 * Generates a crisp seamless geometric Japanese Asanoha (麻叶纹) hemp-leaf yukata texture
 * on an offscreen canvas. Uses 7x8 staggered diamond/triangle cells for exact seamless tiling.
 */
export function createAsanohaYukataTexture(
  baseHex = '#273f61',
  anisotropy = 4,
): THREE.CanvasTexture {
  const key = baseHex.toLowerCase();
  const cached = asanohaTextureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven kasuri/cotton shading
  const isLight = hexLuminance(baseHex) > 0.55;
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(10,16,28,0.05)';
    ctx.fillRect(0, y, size, 1);
  }

  const cols = 7;
  const rows = 8; // Even row count guarantees exact vertical periodic tiling
  const cellW = size / cols;
  const cellH = size / rows;

  const mainStroke = isLight ? 'rgba(66, 80, 98, 0.72)' : 'rgba(222, 234, 248, 0.78)';
  const spokeStroke = isLight ? 'rgba(84, 98, 118, 0.52)' : 'rgba(182, 208, 238, 0.58)';

  const drawSubTriangle = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
  ) => {
    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;

    // Inner hemp-leaf spokes from triangle vertices to centroid
    ctx.strokeStyle = spokeStroke;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(mx, my);
    ctx.moveTo(bx, by);
    ctx.lineTo(mx, my);
    ctx.moveTo(cx, cy);
    ctx.lineTo(mx, my);
    ctx.stroke();

    // Outer equilateral lattice ribs
    ctx.strokeStyle = mainStroke;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.stroke();
  };

  // Vertex grid where odd rows shift right by +0.5 cellW
  const vert = (col: number, row: number): [number, number] => {
    const offset = (((row % 2) + 2) % 2) * 0.5 * cellW;
    return [col * cellW + offset, row * cellH];
  };

  for (let r = -1; r < rows + 1; r++) {
    for (let c = -1; c < cols + 1; c++) {
      const [ax, ay] = vert(c, r);
      const [bx, by] = vert(c + 1, r);
      if ((((r % 2) + 2) % 2) === 0) {
        const [cx, cy] = vert(c, r + 1);
        const [dx, dy] = vert(c + 1, r + 1);
        drawSubTriangle(ax, ay, bx, by, cx, cy);
        drawSubTriangle(bx, by, dx, dy, cx, cy);
      } else {
        const [cx, cy] = vert(c + 1, r + 1);
        const [dx, dy] = vert(c + 2, r + 1);
        drawSubTriangle(ax, ay, bx, by, cx, cy);
        drawSubTriangle(bx, by, dx, dy, cx, cy);
      }
    }
  }

  const tex = setupTexture(canvas, true, anisotropy, 1, 1);
  asanohaTextureCache.set(key, tex);
  return tex;
}

export function createDjSignTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm hinoki wood plank background
  ctx.fillStyle = '#c89b66';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 5) {
    ctx.fillStyle = y % 10 === 0 ? 'rgba(255,240,210,0.09)' : 'rgba(92,58,28,0.08)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Dark walnut double border
  ctx.strokeStyle = '#3c2a1e';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.strokeStyle = 'rgba(246, 224, 182, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 464, 208);

  // Tiny warm vinyl emblem on the left
  ctx.save();
  ctx.translate(82, 128);
  ctx.fillStyle = '#262322';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,235,200,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0.2, Math.PI * 1.4);
  ctx.stroke();
  ctx.fillStyle = '#d96b52';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f6ebd4';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Japanese & English title: 山间电台 · LO-FI ONSEN
  ctx.fillStyle = '#2b1e16';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Noto Serif SC", "Shippori Mincho", serif';
  ctx.fillText('山间电台', 300, 102);

  ctx.fillStyle = '#5c3c24';
  ctx.font = 'bold 26px "Noto Serif SC", Georgia, serif';
  ctx.fillText('·  LO-FI ONSEN  ·', 300, 168);

  const tex = setupTexture(canvas, true, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createVinylRecordTexture(anisotropy = 4, labelColor = '#d87c62'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#1d1c1e';
  ctx.fillRect(0, 0, size, size);

  // Vinyl micro-grooves
  for (let r = 46; r < 122; r += 4) {
    ctx.strokeStyle = r % 8 === 0 ? 'rgba(255,244,225,0.09)' : 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm paper center label + cue mark so rotation reads clearly
  ctx.fillStyle = labelColor;
  ctx.beginPath();
  ctx.arc(c, c, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f7ebd5';
  ctx.beginPath();
  ctx.arc(c + 22, c, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2b2420';
  ctx.beginPath();
  ctx.arc(c, c, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = setupTexture(canvas, true, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createDjScreenResources(anisotropy = 4): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const texture = setupTexture(canvas, true, anisotropy, 1, 1);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  updateDjScreenCanvas(canvas, texture, 0, false, false, '山间电台 · 待机中');
  return { canvas, texture };
}

export function updateDjScreenCanvas(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  elapsed: number,
  djPlaying: boolean,
  djEdmParty: boolean,
  trackTitle: string,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  // Warm dark amber-walnut OLED screen background
  ctx.fillStyle = '#18130f';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, djEdmParty && djPlaying ? 'rgba(220, 128, 44, 0.22)' : 'rgba(180, 136, 76, 0.12)');
  grad.addColorStop(1, 'rgba(12, 9, 7, 0.3)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = djPlaying ? '#d9a456' : '#6c5840';
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Top status badge
  ctx.fillStyle = djEdmParty && djPlaying ? '#ffbe55' : '#cdb48c';
  ctx.font = 'bold 14px "Noto Serif SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const badge = !djPlaying ? 'LO-FI ONSEN · STANDBY' : djEdmParty ? '🔥 YOUTUBE · EDM PARTY' : '🎵 MOUNTAIN RADIO';
  ctx.fillText(badge, 14, 24);

  // Track title
  ctx.fillStyle = djPlaying ? '#fff1d6' : '#9c907d';
  ctx.font = 'bold 17px "Noto Serif SC", sans-serif';
  const cleanTitle = (trackTitle || '山间电台').slice(0, 16);
  ctx.fillText(cleanTitle, 14, 54);

  // Warm amber equalizer bars
  const barCount = 12;
  const startX = 16;
  const barW = 14;
  const gap = 5;
  const baseY = h - 18;
  for (let i = 0; i < barCount; i++) {
    let level = 0.14;
    if (djPlaying) {
      const speed = djEdmParty ? 11.5 : 4.2;
      const wave =
        0.5 +
        0.35 * Math.sin(elapsed * speed + i * 0.72) +
        0.15 * Math.cos(elapsed * (speed * 1.7) - i * 1.1);
      level = Math.max(0.18, Math.min(1.0, wave));
    }
    const bh = Math.round(level * 50);
    ctx.fillStyle =
      djEdmParty && djPlaying
        ? i % 2 === 0
          ? '#ffcb6b'
          : '#f08c45'
        : djPlaying
          ? '#d9ad68'
          : '#4e4234';
    ctx.fillRect(startX + i * (barW + gap), baseY - bh, barW, bh);
  }

  texture.needsUpdate = true;
}

