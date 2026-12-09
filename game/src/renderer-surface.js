// HELIOGRAPH V2 — 精雕潮汐锁星晨昏线地表渲染器（多边形熔岩台地 ↔ 晨昏脊 ↔ 蓝晶冰川 + 高精 6 轮钻探车）

import { createSeededRng } from './sector-data.js';
import { classifyTerminatorZone } from './surface-rover.js';

/** 绘制不规则多边形台地或晶岩（告别简单圆形） */
function drawJaggedMesa(ctx, cx, cy, r, seed, fill, stroke, shadowDir) {
  const rng = createSeededRng(seed);
  const sides = 7;
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rad = r * (0.74 + rng() * 0.42);
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad * 0.72 });
  }

  ctx.save();
  // 恒星位于最左侧，拉出方向性长投影
  ctx.fillStyle = 'rgba(4, 7, 15, 0.56)';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + shadowDir, p.y + 6) : ctx.lineTo(p.x + shadowDir, p.y + 6)));
  ctx.closePath();
  ctx.fill();

  // 岩体主层
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 顶层受光高光台面
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const tx = cx + (p.x - cx) * 0.58 - 3;
    const ty = cy + (p.y - cy) * 0.58 - 2;
    if (i === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
  });
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 渲染精雕版潮汐锁星晨昏线地表视口 */
export function renderSurfaceViewport(ctx, width, height, state) {
  const session = state.surface;
  if (!session) return;
  const { world, rover, lander, boulders, lavaCracks, iceRifts, pulseWave } = session;
  const playW = width - 334; // 完美避开右侧 322px 黄铜仪表栏

  // 1. 强烈冷暖对比地貌底图：左炙热永昼熔岩 ↔ 中晨昏走廊 ↔ 右深邃永夜冰渊
  const terrainGrad = ctx.createLinearGradient(0, 0, playW, 0);
  terrainGrad.addColorStop(0, '#5e1d12');
  terrainGrad.addColorStop(0.28, '#3b1915');
  terrainGrad.addColorStop(0.49, '#211f2c');
  terrainGrad.addColorStop(0.62, '#13243b');
  terrainGrad.addColorStop(1, '#071226');
  ctx.fillStyle = terrainGrad;
  ctx.fillRect(0, 0, width, height);

  // 右栏背后暗蓝延伸
  ctx.fillStyle = '#060c1a';
  ctx.fillRect(playW, 0, width - playW, height);

  // 2. 分层地质等高线（提升手绘天文地质测绘图质感）
  ctx.save();
  for (let i = 0; i < 12; i++) {
    const cx = playW * (0.12 + (i % 4) * 0.25);
    const cy = height * (0.22 + Math.floor(i / 4) * 0.28);
    const isDay = cx < playW * 0.5;
    ctx.strokeStyle = isDay ? 'rgba(255, 148, 72, 0.14)' : 'rgba(88, 225, 232, 0.14)';
    ctx.lineWidth = 1.3;
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * ring, 24 * ring, (i % 3) * 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. 永昼侧发光熔岩河网（双层辉光 + 亮金熔流 + 漂浮余烬）
  ctx.save();
  for (const pts of lavaCracks) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 84, 32, 0.32)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * playW, p.y * height) : ctx.lineTo(p.x * playW, p.y * height)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 138, 52, 0.72)';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.strokeStyle = '#ffe18c';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // 4. 永夜侧发光蓝晶冰川断层
  for (const pts of iceRifts) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(88, 225, 232, 0.24)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * playW, p.y * height) : ctx.lineTo(p.x * playW, p.y * height)));
    ctx.stroke();

    ctx.strokeStyle = '#a8f6ff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();

  // 5. 中央黄金晨昏分界线（TERMINATOR RIDGE）
  const termX = playW * 0.50;
  ctx.save();
  const bandGrad = ctx.createLinearGradient(termX - 65, 0, termX + 65, 0);
  bandGrad.addColorStop(0, 'rgba(255, 130, 60, 0)');
  bandGrad.addColorStop(0.5, 'rgba(247, 217, 150, 0.16)');
  bandGrad.addColorStop(1, 'rgba(88, 225, 232, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(termX - 65, 72, 130, height - 124);

  ctx.strokeStyle = 'rgba(247, 217, 150, 0.78)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.moveTo(termX, 78);
  ctx.lineTo(termX, height - 56);
  ctx.stroke();
  ctx.setLineDash([]);

  // 三个热力分区高对比铭牌（全在左侧主画布内，绝不碰右栏）
  drawZoneHeader(ctx, playW * 0.20, 178, 'DAYSIDE LAVA', '+SOLAR CHARGE · HIGH HEAT', '#ff8547');
  drawZoneHeader(ctx, playW * 0.50, 178, 'TERMINATOR RIDGE', 'SAFE THERMAL CORRIDOR', '#f7d996');
  drawZoneHeader(ctx, playW * 0.80, 178, 'NIGHTSIDE GLACIER', 'BATTERY DRAIN · ×2.5 RELICS', '#58e1e8');
  ctx.restore();

  // 6. 多边形层叠熔岩台地与蓝晶冰岩
  boulders.forEach((b, idx) => {
    const bx = b.x * playW;
    const by = b.y * height;
    const isDay = b.x < 0.5;
    drawJaggedMesa(
      ctx,
      bx,
      by,
      b.r,
      idx * 71 + state.seed * 19,
      isDay ? '#6a3829' : '#1f3652',
      isDay ? '#df8e57' : '#63a8cc',
      b.r * 0.65
    );
  });

  // 7. 漫游车清晰双履带车辙
  if (rover.tracks.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(247, 217, 150, 0.36)';
    ctx.lineWidth = 11;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    rover.tracks.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x * playW, p.y * height) : ctx.lineTo(p.x * playW, p.y * height)));
    ctx.stroke();
    ctx.restore();
  }

  // 8. 轨道着陆舱
  drawLander(ctx, lander.x * playW, lander.y * height);

  // 9. 三个地质/遗迹采样方尖碑
  for (const site of world.surfaceSites) {
    drawSurfaceSite(ctx, site.x * playW, site.y * height, site, rover.drillingSiteId === site.id);
  }

  // 10. 地表脉冲扫描回波
  if (pulseWave) {
    ctx.save();
    ctx.strokeStyle = `rgba(88, 225, 232, ${pulseWave.alpha.toFixed(3)})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(rover.x * playW, rover.y * height, pulseWave.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 11. 高精 MULE-IV 六轮带机械钻臂勘探车 + 钻探激光与金色火花
  drawMuleRoverV2(ctx, rover.x * playW, rover.y * height, rover, world, playW, height);

  // 左下地表区域状态牌（彻底避开顶部居中发现横幅，零遮挡）
  const zone = classifyTerminatorZone(rover.x);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 13, 24, 0.90)';
  ctx.strokeStyle = '#e2b568';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(14, height - 118, 286, 56, 6);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 15px Georgia, serif';
  ctx.fillStyle = '#f7d996';
  ctx.fillText(`${world.name} · TERMINATOR`, 26, height - 95);
  ctx.font = '800 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = zone === 'dayside' ? '#ff8547' : zone === 'nightside' ? '#58e1e8' : '#5ee39a';
  ctx.fillText(`ZONE: ${zone.toUpperCase()}  ·  BATTERY ${Math.round(rover.battery)}%`, 26, height - 74);
  ctx.restore();
}

function drawZoneHeader(ctx, x, y, title, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(7, 11, 20, 0.86)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 102, y - 16, 204, 38, 5);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = color;
  ctx.fillText(title, x, y - 1);
  ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#e6edf7';
  ctx.fillText(sub, x, y + 14);
  ctx.restore();
}

function drawLander(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(247, 217, 150, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = '#e2b568';
  ctx.lineWidth = 3.2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
    ctx.stroke();
  }

  ctx.fillStyle = '#f4efe3';
  ctx.strokeStyle = '#1b263b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#58e1e8';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '800 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#f7d996';
  ctx.textAlign = 'center';
  ctx.fillText('HELIOS LANDER · [L] LIFT OFF', 0, 44);
  ctx.restore();
}

function drawSurfaceSite(ctx, x, y, site, isDrilling) {
  ctx.save();
  ctx.translate(x, y);

  const color = site.sampled ? '#5ee39a' : site.unlockId ? '#ffd166' : '#58e1e8';
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, isDrilling ? 68 : 44);
  glow.addColorStop(0, site.unlockId ? 'rgba(255, 209, 102, 0.85)' : 'rgba(88, 225, 232, 0.62)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, isDrilling ? 68 : 44, 0, Math.PI * 2);
  ctx.fill();

  // 古代结晶方尖碑本体
  ctx.fillStyle = '#121b30';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(14, -4);
  ctx.lineTo(10, 16);
  ctx.lineTo(-10, 16);
  ctx.lineTo(-14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, -2, 5, 0, Math.PI * 2);
  ctx.fill();

  // 钻探迸溅的金色采样火花
  if (isDrilling) {
    ctx.strokeStyle = '#fff3b8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.stroke();
    }
  }

  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  const label = site.sampled ? `✓ ${site.name}` : `${site.name} · +${site.data}`;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(7, 11, 20, 0.90)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-tw * 0.5 - 8, 22, tw + 16, 22, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.fillText(label, 0, 37);
  ctx.restore();
}

function drawMuleRoverV2(ctx, x, y, rover, world, playW, height) {
  if (rover.drillingSiteId) {
    const target = world.surfaceSites.find((s) => s.id === rover.drillingSiteId);
    if (target) {
      const tx = target.x * playW;
      const ty = target.y * height;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.36)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = '#fff5c0';
      ctx.lineWidth = 3.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rover.angle);

  // 体积感双束车灯划破永夜冰渊
  const cone = ctx.createRadialGradient(16, 0, 6, 16, 0, 250);
  cone.addColorStop(0, 'rgba(255, 248, 212, 0.50)');
  cone.addColorStop(0.55, 'rgba(255, 224, 152, 0.18)');
  cone.addColorStop(1, 'rgba(255, 224, 152, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(16, -9);
  ctx.lineTo(255, -92);
  ctx.lineTo(255, 92);
  ctx.lineTo(16, 9);
  ctx.closePath();
  ctx.fill();

  // 六轮独立履带悬架
  ctx.fillStyle = '#141c2c';
  ctx.strokeStyle = '#b4c2d8';
  ctx.lineWidth = 1.3;
  for (const wx of [-15, 0, 15]) {
    ctx.fillRect(wx - 5, -18, 10, 6);
    ctx.strokeRect(wx - 5, -18, 10, 6);
    ctx.fillRect(wx - 5, 12, 10, 6);
    ctx.strokeRect(wx - 5, 12, 10, 6);
  }

  // 镀金装甲车体与光伏格栅背板
  ctx.fillStyle = '#e2b568';
  ctx.strokeStyle = '#fff3d1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-20, -12, 40, 24, 5);
  ctx.fill();
  ctx.stroke();

  // 太阳能光伏背板
  ctx.fillStyle = '#153a56';
  ctx.fillRect(-16, -8, 18, 16);
  ctx.strokeStyle = '#58e1e8';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-16, -8, 18, 16);

  // 驾驶穹顶与机械采样钻臂
  ctx.fillStyle = '#7cf2f7';
  ctx.fillRect(7, -7, 8, 14);
  ctx.strokeStyle = '#f7d996';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();

  ctx.restore();

  ctx.save();
  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff2cc';
  ctx.fillText('MULE-IV ROVER · DRILLING', x, y - 28);
  ctx.restore();
}
