// 程序化离屏高精行星球面纹理生成器（真实球面法线光照、云带/大陆/熔岩/冰裂与大气辉光）

import { createSeededRng } from './sector-data.js';

const textureCache = new Map();

/** 二维值噪声与分形布朗运动（确定性，用于星球地表与大气云带） */
function makeNoise2D(seed) {
  const rng = createSeededRng(seed);
  const size = 64;
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();

  function sample(x, y) {
    const xi = ((Math.floor(x) % size) + size) % size;
    const yi = ((Math.floor(y) % size) + size) % size;
    const x1 = (xi + 1) % size;
    const y1 = (yi + 1) % size;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = grid[yi * size + xi];
    const b = grid[yi * size + x1];
    const c = grid[y1 * size + xi];
    const d = grid[y1 * size + x1];
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  }

  return function fbm(x, y, octaves = 4) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let o = 0; o < octaves; o++) {
      val += sample(x * freq, y * freq) * amp;
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

/** 生成或取出某颗天体的离屏高精球面贴图（支持按真实光照角带晨昏阴影） */
export function getPlanetSprite(world, seed = 7) {
  const key = `${world.id}-${seed}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const diameter = Math.max(128, Math.round(world.radius * 2.5));
  const canvas = document.createElement('canvas');
  canvas.width = diameter;
  canvas.height = diameter;
  const ctx = canvas.getContext('2d');

  if (world.kind === 'station') {
    renderBrassStationSprite(ctx, diameter);
    textureCache.set(key, canvas);
    return canvas;
  }

  if (world.kind === 'comet') {
    renderCryoCometSprite(ctx, diameter);
    textureCache.set(key, canvas);
    return canvas;
  }

  const img = ctx.createImageData(diameter, diameter);
  const data = img.data;
  const half = diameter * 0.5;
  const sphereR = diameter * 0.43;
  const fbm = makeNoise2D(seed * 97 + world.id.length * 53 + world.orbitRadius);

  const cA = hexToRgb(world.palette[0]);
  const cB = hexToRgb(world.palette[1]);
  const cC = hexToRgb(world.palette[2]);

  // 光源来自恒星方向（主视口恒星整体在右上方/右方）
  const lx = 0.62;
  const ly = -0.34;
  const lz = 0.70;

  for (let py = 0; py < diameter; py++) {
    for (let px = 0; px < diameter; px++) {
      const dx = (px - half) / sphereR;
      const dy = (py - half) / sphereR;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1.0) continue;

      const dz = Math.sqrt(Math.max(0, 1 - r2));
      // 球面经纬度映射
      const lon = Math.atan2(dx, dz) * 1.8;
      const lat = Math.asin(Math.max(-1, Math.min(1, dy))) * 2.1;

      let base;
      if (world.kind === 'gas-giant') {
        const swirl = fbm(lon * 1.4 + 2.2, lat * 2.4, 4);
        const band = Math.sin(lat * 6.8 + swirl * 3.4) * 0.5 + 0.5;
        base = mixRgb(cB, cA, band);
        if (band > 0.72) base = mixRgb(base, cC, (band - 0.72) * 2.4);
        // 大琥珀风暴眼
        const eyeDist = Math.hypot((dx + 0.24) * 1.2, (dy - 0.18) * 2.1);
        if (eyeDist < 0.28) {
          base = mixRgb(base, [242, 134, 68], (1 - eyeDist / 0.28) * 0.85);
        }
      } else if (world.kind === 'tidal') {
        // 潮汐锁定世界：左半炙热熔岩、中线晨昏脊、右半冰蓝夜面
        const n = fbm(lon * 2.6 + 4, lat * 2.6 + 2, 4);
        const split = dx + (n - 0.5) * 0.26;
        if (split < -0.05) {
          const lava = fbm(lon * 6.5, lat * 6.5, 3);
          base = lava > 0.63 ? [255, 198, 92] : mixRgb(cA, [92, 22, 18], lava);
        } else if (split > 0.08) {
          const ice = fbm(lon * 4.5 + 9, lat * 4.5, 3);
          base = mixRgb(cB, cC, ice * 0.85);
        } else {
          base = mixRgb([214, 152, 86], [92, 180, 206], (split + 0.05) / 0.13);
        }
      } else if (world.kind === 'volcanic') {
        const ridge = fbm(lon * 3.4, lat * 3.4, 4);
        const crack = Math.abs(fbm(lon * 7.2 + 3, lat * 7.2, 3) - 0.5);
        base = mixRgb(cB, cA, ridge);
        if (crack < 0.055) base = [255, 224, 118];
      } else if (world.kind === 'verdant') {
        const cont = fbm(lon * 2.3 + 1.5, lat * 2.3, 4);
        const cloud = fbm(lon * 3.8 + 8, lat * 3.2 - 3, 3);
        base = cont > 0.49 ? mixRgb(cA, cC, (cont - 0.49) * 1.9) : cB;
        if (cloud > 0.65) base = mixRgb(base, [238, 248, 255], (cloud - 0.65) * 2.2);
      } else if (world.kind === 'ice') {
        const fault = Math.abs(fbm(lon * 4.8 + 6, lat * 4.8, 4) - 0.48);
        base = mixRgb(cB, cA, fbm(lon * 2.4, lat * 2.4, 3));
        if (fault < 0.045) base = cC;
      } else {
        // 古代遗迹星体：深紫星体 + 隐约黄铜经纬线
        const n = fbm(lon * 3.1, lat * 3.1, 4);
        base = mixRgb(cB, cA, n);
        const latRing = Math.abs(Math.sin(lat * 4.0));
        if (latRing < 0.045) base = mixRgb(base, cC, 0.78);
      }

      // 真实球面漫反射 + 柔光环境 + 边缘大气菲涅尔散射
      const ndotl = dx * lx + dy * ly + dz * lz;
      const diffuse = Math.max(0.14, Math.min(1.18, ndotl * 0.92 + 0.28));
      const fresnel = Math.pow(1 - dz, 2.8);
      const rimColor = world.kind === 'volcanic' ? [255, 165, 84] : cC;

      const idx = (py * diameter + px) * 4;
      data[idx] = Math.min(255, Math.round(base[0] * diffuse + rimColor[0] * fresnel * 0.52));
      data[idx + 1] = Math.min(255, Math.round(base[1] * diffuse + rimColor[1] * fresnel * 0.52));
      data[idx + 2] = Math.min(255, Math.round(base[2] * diffuse + rimColor[2] * fresnel * 0.52));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // 叠加一层柔和的大气外散射光晕
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  const glow = ctx.createRadialGradient(half, half, sphereR * 0.88, half, half, half);
  glow.addColorStop(0, `${world.palette[2]}66`);
  glow.addColorStop(0.65, `${world.palette[0]}22`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  textureCache.set(key, canvas);
  return canvas;
}

/** 绘制黄铜环形天文母站 Apsis Observatory */
function renderBrassStationSprite(ctx, size) {
  const c = size * 0.5;
  const r = size * 0.34;
  ctx.save();
  ctx.translate(c, c);

  const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, size * 0.48);
  glow.addColorStop(0, 'rgba(88, 225, 232, 0.45)');
  glow.addColorStop(0.55, 'rgba(247, 217, 150, 0.22)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // 双层黄铜天文环
  ctx.strokeStyle = '#f7d996';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#58e1e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // 4 条对称辐条与灯塔核心
  ctx.strokeStyle = '#e2b568';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
    ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
    ctx.stroke();
  }

  ctx.fillStyle = '#58e1e8';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 绘制发光冰核彗星 Comet Boreal（提供可掠尾补燃料的视觉识别） */
function renderCryoCometSprite(ctx, size) {
  const c = size * 0.5;
  const r = size * 0.28;
  ctx.save();
  ctx.translate(c, c);

  const coma = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, size * 0.48);
  coma.addColorStop(0, 'rgba(240, 253, 255, 0.98)');
  coma.addColorStop(0.35, 'rgba(118, 232, 252, 0.72)');
  coma.addColorStop(0.7, 'rgba(42, 134, 186, 0.28)');
  coma.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coma;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // 结晶冰核多边形
  ctx.fillStyle = '#d9fbff';
  ctx.strokeStyle = '#6fe8ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.88, -r * 0.22);
  ctx.lineTo(r * 0.52, r * 0.85);
  ctx.lineTo(-r * 0.68, r * 0.65);
  ctx.lineTo(-r * 0.92, -r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 亮白冰脊反光
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.3);
  ctx.lineTo(r * 0.25, r * 0.15);
  ctx.stroke();
  ctx.restore();
}
