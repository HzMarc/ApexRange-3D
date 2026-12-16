import * as THREE from 'three';
import { MapThemeId } from '../types/game';

export function createFloorTileTexture(
  maxAnisotropy: number,
  theme: MapThemeId = 'studio',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'tactical_dark') {
    ctx.fillStyle = '#151d2b';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 3, 3);
    }

    ctx.strokeStyle = '#253247';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, size, size);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    ctx.strokeStyle = '#384b68';
    ctx.lineWidth = 2;
    [
      [size / 2, size / 2],
      [0, 0],
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 8);
      ctx.stroke();
    });
  } else if (theme === 'grid_blueprint') {
    ctx.fillStyle = '#1f2b3d';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const step = size / 8;
    for (let i = 1; i < 8; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = '#47658c';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, size, size);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#d4d8df';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const shade =
        Math.random() > 0.5
          ? 'rgba(255,255,255,0.06)'
          : 'rgba(70,80,95,0.045)';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 3, 3);
    }

    ctx.strokeStyle = '#b4bac4';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, size, size);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    ctx.strokeStyle = '#9aa2af';
    ctx.lineWidth = 2;
    const corners = [
      [size / 2, size / 2],
      [0, 0],
    ];
    corners.forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 8);
      ctx.stroke();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 13);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWallPanelTexture(
  maxAnisotropy: number,
  theme: MapThemeId = 'studio',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'tactical_dark') {
    ctx.fillStyle = '#1b2434';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1200; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = '#2b384e';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();

    ctx.fillStyle = '#3d4f6d';
    for (let i = 1; i < 8; i++) {
      ctx.fillRect(i * (size / 8) - 1, size * 0.5 - 6, 2, 12);
    }
  } else if (theme === 'grid_blueprint') {
    ctx.fillStyle = '#253347';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    const step = size / 8;
    for (let i = 1; i < 8; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = '#47658c';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#eceff3';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle =
        Math.random() > 0.5
          ? 'rgba(255,255,255,0.22)'
          : 'rgba(120,130,145,0.05)';
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = '#cfd5de';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();

    ctx.fillStyle = '#b9c0cc';
    for (let i = 1; i < 8; i++) {
      ctx.fillRect(i * (size / 8) - 1, size * 0.5 - 6, 2, 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGripStipplingBumpMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    for (let x = 0; x < size; x += 6) {
      const offset = (y / 6) % 2 === 0 ? 0 : 3;
      const v = 160 + Math.floor(Math.random() * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((x + offset) % size, y, 3, 3);
      ctx.fillStyle = 'rgb(45,45,45)';
      ctx.fillRect((x + offset + 3) % size, y + 3, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createBrushedSteelBumpMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 112 + Math.floor(Math.random() * 32);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

export function createGloveFabricBumpMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#757575';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const isWarp = (x + y) % 8 === 0;
      ctx.fillStyle = isWarp ? '#9c9c9c' : '#585858';
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export function createRealisticSkinTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const baseGrad = actx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#c89172');
  baseGrad.addColorStop(0.45, '#d6a080');
  baseGrad.addColorStop(0.82, '#cfa082');
  baseGrad.addColorStop(1, '#c9886b');
  actx.fillStyle = baseGrad;
  actx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    actx.fillStyle =
      Math.random() > 0.5
        ? 'rgba(255, 224, 200, 0.08)'
        : 'rgba(138, 76, 54, 0.07)';
    actx.fillRect(x, y, 2, 2);
  }

  actx.strokeStyle = 'rgba(105, 118, 138, 0.14)';
  actx.lineWidth = 3;
  for (let v = 0; v < 4; v++) {
    const vx = 44 + v * 52;
    actx.beginPath();
    actx.moveTo(vx, 0);
    actx.bezierCurveTo(vx + 10, size * 0.35, vx - 12, size * 0.65, vx + 6, size);
    actx.stroke();
  }

  [0.32, 0.64].forEach((ky) => {
    for (let c = -2; c <= 2; c++) {
      actx.strokeStyle = 'rgba(120, 66, 46, 0.18)';
      actx.lineWidth = 1.4;
      actx.beginPath();
      actx.moveTo(20, size * ky + c * 3.5);
      actx.quadraticCurveTo(
        size * 0.5,
        size * ky + c * 3.5 + (Math.random() - 0.5) * 4,
        size - 20,
        size * ky + c * 3.5,
      );
      actx.stroke();
    }
  });

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 105 + Math.floor(Math.random() * 45);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }

  [0.32, 0.64].forEach((ky) => {
    for (let c = -2; c <= 2; c++) {
      bctx.strokeStyle = 'rgba(45, 45, 45, 0.45)';
      bctx.lineWidth = 1.5;
      bctx.beginPath();
      bctx.moveTo(10, size * ky + c * 3.5);
      bctx.lineTo(size - 10, size * ky + c * 3.5);
      bctx.stroke();
    }
  });

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

export function createWalnutGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c331c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const y = Math.random() * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(36, 18, 8, 0.35)' : 'rgba(130, 78, 46, 0.25)';
    ctx.lineWidth = 1 + Math.random() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33,
      y + (Math.random() - 0.5) * 18,
      size * 0.66,
      y + (Math.random() - 0.5) * 18,
      size,
      y + (Math.random() - 0.5) * 8,
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
