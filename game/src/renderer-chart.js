// HELIOGRAPH V2 — 2.5D 航程天文图谱与胜利结算总览（第 4 张拼图）

import { computeCoronaRadius } from './orbital-physics.js';
import { getPlanetSprite } from './planet-textures.js';
import { ROUTE_UNLOCKS, SECTOR_CONFIG } from './sector-data.js';

/** 渲染 2.5D 倾斜视角全航程天文图谱、4 大改写路线发现徽章与总成绩结算 */
export function renderVoyageAtlasViewport(ctx, width, height, state) {
  const bg = ctx.createRadialGradient(width * 0.45, height * 0.45, 50, width * 0.5, height * 0.5, width * 0.82);
  bg.addColorStop(0, '#19233e');
  bg.addColorStop(1, '#060a14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const padX = 24;
  const topY = 78;
  const panelW = width - padX * 2;
  const panelH = height - topY - 58;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 15, 28, 0.94)';
  ctx.strokeStyle = '#e2b568';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(padX, topY, panelW, panelH, 8);
  ctx.fill();
  ctx.stroke();

  const surveyedCount = state.worlds.filter((w) => !w.isHome && w.surveyed).length;
  const totalWorlds = state.worlds.filter((w) => !w.isHome).length;
  const pingedBeacons = state.beacons.filter((b) => b.pinged).length;

  ctx.textAlign = 'center';
  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#5ee39a';
  ctx.fillText(
    'EXPEDITION CHARTER FULFILLED · RETURNED BEFORE SOL-IX CORONA COLLAPSE',
    width * 0.5,
    topY + 26
  );

  ctx.font = '700 32px Georgia, serif';
  ctx.fillStyle = '#f7d996';
  ctx.fillText('THE ORRERY ATLAS FILED', width * 0.5, topY + 62);

  // 左侧：2.5D 倾斜视角全星系环游轨迹回放图
  const mapX = padX + 24;
  const mapY = topY + 84;
  const mapW = 606;
  const mapH = panelH - 108;

  ctx.fillStyle = '#060a14';
  ctx.strokeStyle = 'rgba(226, 181, 104, 0.58)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 6);
  ctx.fill();
  ctx.stroke();

  const mcx = mapX + mapW * 0.49;
  const mcy = mapY + mapH * 0.54;
  const rxScale = 0.132;
  const ryScale = 0.088; // 倾斜椭圆透视比例

  // 同心椭圆轨道
  ctx.strokeStyle = 'rgba(226, 181, 104, 0.16)';
  ctx.lineWidth = 1;
  for (const w of state.worlds) {
    ctx.beginPath();
    ctx.ellipse(mcx, mcy, w.orbitRadius * rxScale, w.orbitRadius * ryScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 三道渐进日冕年轮
  for (const ringDay of [18, 36, state.day]) {
    const cr = computeCoronaRadius(ringDay);
    const isOuter = ringDay === state.day;
    ctx.strokeStyle = isOuter ? '#ff7b3b' : 'rgba(255, 138, 76, 0.34)';
    ctx.lineWidth = isOuter ? 2.2 : 1.1;
    ctx.setLineDash(isOuter ? [8, 6] : [4, 6]);
    ctx.beginPath();
    ctx.ellipse(mcx, mcy, cr * rxScale, cr * ryScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 中心恒星光辉
  const sGlow = ctx.createRadialGradient(mcx, mcy, 4, mcx, mcy, 88);
  sGlow.addColorStop(0, 'rgba(255, 245, 200, 0.98)');
  sGlow.addColorStop(0.4, 'rgba(255, 146, 56, 0.46)');
  sGlow.addColorStop(1, 'rgba(255, 92, 42, 0)');
  ctx.fillStyle = sGlow;
  ctx.beginPath();
  ctx.arc(mcx, mcy, 88, 0, Math.PI * 2);
  ctx.fill();

  // 黄金环游轨迹线
  const nodes = state.voyageNodes;
  if (nodes.length > 1) {
    ctx.strokeStyle = 'rgba(255, 190, 85, 0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    nodes.forEach((n, idx) => {
      const nx = mcx + n.x * rxScale;
      const ny = mcy + n.y * ryScale;
      if (idx === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    });
    ctx.stroke();

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // 行星缩略球与已测绘标识
  for (const w of state.worlds) {
    const wx = mcx + w.x * rxScale;
    const wy = mcy + w.y * ryScale;
    const sprite = getPlanetSprite(w, state.seed);
    const dr = Math.max(11, w.radius * 0.19);
    ctx.drawImage(sprite, wx - dr, wy - dr, dr * 2, dr * 2);

    ctx.font = '800 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = w.isHome ? '#58e1e8' : '#5ee39a';
    ctx.textAlign = 'center';
    ctx.fillText(w.name, wx, wy + dr + 12);
  }

  ctx.textAlign = 'left';
  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#f7d996';
  ctx.fillText('2.5D LOGGED SLINGSHOT TRAJECTORY · 3 BELTS · 8 WORLDS', mapX + 14, mapY + 22);

  // 右侧：成绩总卡 + 4 大发现解锁徽章 + MASTER HELIOGRAPHER 印章
  const rightX = mapX + mapW + 24;
  const rightW = panelW - mapW - 72;

  const stats = [
    { label: 'TOTAL ARCHIVE DATA', val: `${state.data.toLocaleString()} CR`, color: '#f7d996' },
    { label: 'WORLDS & COMETS', val: `${surveyedCount} / ${totalWorlds}`, color: '#5ee39a' },
    { label: 'BEACONS & CHOICES', val: `${pingedBeacons}/3 · ${state.dilemmasResolvedCount} DECISIONS`, color: '#58e1e8' },
    { label: 'DAYS ELAPSED', val: `${Math.round(state.day)} / ${SECTOR_CONFIG.totalDays}`, color: '#ff9f43' },
  ];

  const cardW = (rightW - 12) * 0.5;
  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = rightX + col * (cardW + 12);
    const sy = mapY + row * 74;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.strokeStyle = 'rgba(226, 181, 104, 0.44)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(sx, sy, cardW, 64, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = '#a9b4c9';
    ctx.fillText(st.label, sx + 12, sy + 21);
    ctx.font = '800 19px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = st.color;
    ctx.fillText(st.val, sx + 12, sy + 49);
  });

  // 4 大改写路线的核心发现徽章
  const unlockTopY = mapY + 168;
  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#f7d996';
  ctx.fillText('DISCOVERIES & CHOICES THAT REWROTE THE ROUTE', rightX, unlockTopY);

  const unlockList = Object.values(ROUTE_UNLOCKS);
  unlockList.forEach((u, idx) => {
    const unlocked = Boolean(state.unlocks[u.id]);
    const uy = unlockTopY + 14 + idx * 72;
    ctx.fillStyle = unlocked ? 'rgba(94, 227, 154, 0.11)' : 'rgba(255, 255, 255, 0.03)';
    ctx.strokeStyle = unlocked ? '#5ee39a' : 'rgba(169, 180, 201, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rightX, uy, rightW, 62, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = unlocked ? '#5ee39a' : '#8b97ad';
    ctx.fillText(`${unlocked ? '✓' : '○'} ${u.shortLabel}`, rightX + 12, uy + 20);

    ctx.font = '700 11.5px Georgia, serif';
    ctx.fillStyle = unlocked ? '#f7e6c4' : '#7b879e';
    ctx.fillText(u.title, rightX + 12, uy + 38);

    ctx.font = '600 10.8px "Inter", sans-serif';
    ctx.fillStyle = '#c4d0e3';
    ctx.fillText(u.summary, rightX + 12, uy + 54);
  });

  // 底部荣誉印章
  const stampY = unlockTopY + 14 + unlockList.length * 72 + 12;
  ctx.fillStyle = 'rgba(226, 181, 104, 0.14)';
  ctx.strokeStyle = '#f7d996';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(rightX, stampY, rightW, 34, 4);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '800 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#f7d996';
  ctx.fillText('★ RANK ACHIEVED: MASTER HELIOGRAPHER · CHARTER SEALED ★', rightX + rightW * 0.5, stampY + 21);

  ctx.restore();
}
