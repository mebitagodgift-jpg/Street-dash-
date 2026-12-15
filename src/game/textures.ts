import * as THREE from 'three';

export interface ProceduralTextures {
  trackBed: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  hazardOrange: THREE.CanvasTexture;
  hazardYellow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  buildingFacades: THREE.CanvasTexture[];
  trainLiveries: THREE.CanvasTexture[];
  skyDome: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createTrackBedCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crushed stone ballast base
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, 0, 512, 512);

  // Ballast gravel grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2.5;
    const shade = 38 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    ctx.fillRect(x, y, s, s);
  }

  // Subtle track corridor center shading
  const laneCenters = [85, 256, 427];
  for (const cx of laneCenters) {
    const grad = ctx.createLinearGradient(cx - 65, 0, cx + 65, 0);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.38)');
    grad.addColorStop(0.2, 'rgba(30, 41, 59, 0.08)');
    grad.addColorStop(0.5, 'rgba(51, 65, 85, 0.14)');
    grad.addColorStop(0.8, 'rgba(30, 41, 59, 0.08)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 65, 0, 130, 512);
  }

  // Timber/concrete railway sleeper ties across all 3 lanes
  const tieCount = 8;
  const stepY = 512 / tieCount;
  for (let i = 0; i < tieCount; i++) {
    const ty = i * stepY + 12;
    for (const cx of laneCenters) {
      ctx.fillStyle = '#3b2f26';
      ctx.fillRect(cx - 58, ty, 116, 18);
      ctx.fillStyle = '#4f3f33';
      ctx.fillRect(cx - 58, ty, 116, 5);
      ctx.fillStyle = '#1e1915';
      ctx.fillRect(cx - 58, ty + 16, 116, 3);
    }
  }

  // Steel rails for each lane (left & right rail)
  for (const cx of laneCenters) {
    for (const offset of [-38, 38]) {
      const rx = cx + offset;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(rx - 5, 0, 10, 512);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(rx - 3, 0, 6, 512);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(rx - 1, 0, 2, 512);
    }
  }

  // Bright subtle lane divider paint dashes on concrete curbs between tracks
  ctx.fillStyle = '#f59e0b';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(168, y + 8, 5, 34);
    ctx.fillRect(339, y + 8, 5, 34);
  }

  return canvas;
}

function createSidewalkCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);

  // Tile grid
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Safety yellow tactile curb edge
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillStyle = '#ca8a04';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(2, y + 4, 10, 6);
  }

  return canvas;
}

function createHazardStripeCanvas(colorA: string, colorB: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = colorB;
  const stripeW = 36;
  for (let x = -128; x < 384; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + stripeW, 128);
    ctx.lineTo(x + stripeW + 96, 0);
    ctx.lineTo(x + 96, 0);
    ctx.closePath();
    ctx.fill();
  }

  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(5, 10, 20, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 10, 20, 0.35)');
  grad.addColorStop(1, 'rgba(5, 10, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  return canvas;
}

function createBuildingFacadeCanvas(
  baseHex: string,
  mullionHex: string,
  litColorA: string,
  litColorB: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  const cols = 6;
  const rows = 14;
  const padX = 14;
  const padY = 14;
  const cellW = (256 - padX * 2) / cols;
  const cellH = (512 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal architectural spandrel band
    ctx.fillStyle = mullionHex;
    ctx.fillRect(0, padY + r * cellH - 3, 256, 4);

    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + 4;
      const wy = padY + r * cellH + 5;
      const ww = cellW - 8;
      const wh = cellH - 11;

      const roll = Math.random();
      if (roll > 0.62) {
        ctx.fillStyle = litColorA;
      } else if (roll > 0.42) {
        ctx.fillStyle = litColorB;
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillRect(wx, wy, ww, wh);

      // Glass highlight corner
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(wx, wy, ww, 4);
    }
  }

  return canvas;
}

function createTrainLiveryCanvas(
  bodyHex: string,
  stripeHex: string,
  accentHex: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Main brushed transit steel/painted body
  ctx.fillStyle = bodyHex;
  ctx.fillRect(0, 0, 512, 256);

  // Lower metallic skirt band
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 210, 512, 46);

  // Bold horizontal speed stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 148, 512, 26);

  // Thin crisp accent pinstripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 178, 512, 8);

  // Passenger windows
  const windows = [28, 100, 212, 284, 396, 444];
  for (const wx of windows) {
    const w = wx === 444 ? 44 : 58;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(wx, 48, w, 74);
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.25;
    ctx.fillRect(wx + 4, 52, w - 8, 22);
    ctx.globalAlpha = 1;
  }

  // Twin recessed sliding doors
  for (const dx of [166, 348]) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(dx, 44, 38, 166);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(dx + 5, 54, 12, 68);
    ctx.fillRect(dx + 21, 54, 12, 68);
    ctx.fillStyle = accentHex;
    ctx.fillRect(dx + 18, 44, 2, 166);
  }

  // Roof trim line
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 0, 512, 14);

  return canvas;
}

function createSkyDomeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1e3a8a'); // deep zenith blue
  grad.addColorStop(0.28, '#2563eb'); // crisp sky blue
  grad.addColorStop(0.46, '#60a5fa'); // airy mid-sky
  grad.addColorStop(0.56, '#fdba74'); // warm sunlit apricot
  grad.addColorStop(0.66, '#fb923c'); // golden-hour horizon glow
  grad.addColorStop(1.0, '#334155'); // lower ground bounce

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const trackBed = finalizeTexture(createTrackBedCanvas(), maxAnisotropy, 1, 4);
  const sidewalk = finalizeTexture(createSidewalkCanvas(), maxAnisotropy, 2, 8);
  const hazardOrange = finalizeTexture(createHazardStripeCanvas('#f97316', '#f8fafc'), maxAnisotropy);
  const hazardYellow = finalizeTexture(createHazardStripeCanvas('#eab308', '#18181b'), maxAnisotropy);

  const contactShadow = new THREE.CanvasTexture(createContactShadowCanvas());
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const buildingFacades = [
    finalizeTexture(createBuildingFacadeCanvas('#2c3e50', '#1e293b', '#fde68a', '#7dd3fc'), maxAnisotropy, 1, 2),
    finalizeTexture(createBuildingFacadeCanvas('#3b4252', '#2e3440', '#fcd34d', '#bae6fd'), maxAnisotropy, 1, 2),
    finalizeTexture(createBuildingFacadeCanvas('#4c3a4d', '#332535', '#fed7aa', '#93c5fd'), maxAnisotropy, 1, 2),
    finalizeTexture(createBuildingFacadeCanvas('#264653', '#1d3540', '#fef08a', '#a5f3fc'), maxAnisotropy, 1, 2),
  ];

  const trainLiveries = [
    finalizeTexture(createTrainLiveryCanvas('#e2e8f0', '#ef4444', '#f59e0b'), maxAnisotropy), // Metro Express Red/Silver
    finalizeTexture(createTrainLiveryCanvas('#f1f5f9', '#0284c7', '#38bdf8'), maxAnisotropy), // Skyline Blue/White
    finalizeTexture(createTrainLiveryCanvas('#1e293b', '#f59e0b', '#fef08a'), maxAnisotropy), // Nightline Amber/Charcoal
    finalizeTexture(createTrainLiveryCanvas('#ecfeff', '#0d9488', '#fbbf24'), maxAnisotropy), // Emerald Transit
  ];

  const skyDome = finalizeTexture(createSkyDomeCanvas(), 1);

  return {
    trackBed,
    sidewalk,
    hazardOrange,
    hazardYellow,
    contactShadow,
    buildingFacades,
    trainLiveries,
    skyDome,
    dispose: () => {
      trackBed.dispose();
      sidewalk.dispose();
      hazardOrange.dispose();
      hazardYellow.dispose();
      contactShadow.dispose();
      buildingFacades.forEach((t) => t.dispose());
      trainLiveries.forEach((t) => t.dispose());
      skyDome.dispose();
    },
  };
}
