// HELIOGRAPH V2 — 2.5D 倾斜透视天球仪渲染器（同框恒星/日冕火墙/小行星碎石带/冰彗星/高精双翼太阳帆飞船）

import { createSeededRng } from './sector-data.js';
import { computeCoronaRadius } from './orbital-physics.js';
import { getPlanetSprite } from './planet-textures.js';

let cachedStars = null;

function getStarfield(seed = 7) {
  if (cachedStars) return cachedStars;
  const rng = createSeededRng(seed * 419);
  const stars = [];
  for (let i = 0; i < 320; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      r: 0.6 + rng() * 1.8,
      color: rng() > 0.78 ? '#f7d996' : rng() > 0.52 ? '#9be7ff' : '#eef3ff',
      alpha: 0.28 + rng() * 0.72,
    });
  }
  cachedStars = stars;
  return stars;
}

/**
 * 2.5D 倾斜透视天球仪投影：
 * 将星系轨道平面 (wx, wy, wz) 映射为带远近透视缩放的斜俯视屏幕坐标。
 */
export function projectOrreryPoint(wx, wy, wz, view) {
  const dx = wx - view.focusX;
  const dy = wy - view.focusY;
  // 旋转与倾斜压缩（倾角营造宏大天文仪纵深感）
  const cosR = Math.cos(view.rot);
  const sinR = Math.sin(view.rot);
  const rx = dx * cosR - dy * sinR;
  const ry = dx * sinR + dy * cosR;

  const tilt = view.tilt; // y 轴俯视压缩比（约 0.46）
  const depth = ry * 0.00042; // 远处缩小、前景放大
  const persp = Math.max(0.42, Math.min(1.85, 1 / (1 - depth * view.perspStrength)));

  const sx = view.originX + rx * view.scale * persp;
  const sy = view.originY + (ry * tilt - wz) * view.scale * persp;
  return { sx, sy, persp, depth: ry };
}

/** 构造 2.5D 相机投影参数 */
export function buildOrreryView(width, height, state) {
  const playW = width - 334; // 避开右侧 322px 黄铜仪表侧栏
  const cam = state.camera;
  return {
    originX: playW * 0.48,
    originY: height * 0.50,
    focusX: cam.x,
    focusY: cam.y,
    scale: cam.zoom * 0.36,
    rot: cam.rot ?? -0.18,
    tilt: cam.tilt ?? 0.50,
    perspStrength: 0.62,
    playW,
  };
}

/** 渲染 2.5D 倾斜天球仪太空全景视口 */
export function renderSpaceViewport(ctx, width, height, state, routeComp, forecast) {
  const view = buildOrreryView(width, height, state);
  const { ship, worlds, beacons, debrisBelt, scanPulses, echoRipples, particles } = state;

  // 1. 深空多层体积星云底图（恒星侧暖琥珀光晕 + 深空靛蓝星云带）
  const starProj = projectOrreryPoint(0, 0, 0, view);
  const bg = ctx.createRadialGradient(
    starProj.sx,
    starProj.sy,
    25,
    view.playW * 0.48,
    height * 0.52,
    width * 0.95
  );
  bg.addColorStop(0, '#361e16');
  bg.addColorStop(0.24, '#181a34');
  bg.addColorStop(0.58, '#091020');
  bg.addColorStop(1, '#040710');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 银河尘埃斜光带
  ctx.save();
  const dust = ctx.createLinearGradient(0, height * 0.12, view.playW, height * 0.88);
  dust.addColorStop(0, 'rgba(88, 225, 232, 0.03)');
  dust.addColorStop(0.45, 'rgba(232, 174, 88, 0.08)');
  dust.addColorStop(0.75, 'rgba(90, 128, 224, 0.06)');
  dust.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. 高精多色星场
  const stars = getStarfield(state.seed);
  for (const s of stars) {
    ctx.fillStyle = s.color;
    ctx.globalAlpha = s.alpha;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 3. 2.5D 倾斜轨道同心黄铜环 + 日冕火墙椭圆警戒圈 + 碎石带光带
  renderOrreryPlaneRings(ctx, view, state);

  // 4. 2.5D 脉冲扫描椭圆波
  renderScanEllipses(ctx, view, scanPulses, echoRipples);

  // 5. 返航燃料缺口红线（仅非弹窗状态下绘制，连接飞船 → APSIS RELAY 母站）
  const home = worlds.find((w) => w.isHome);
  if (home && forecast && !state.activeDilemma) {
    renderHomeShortfallLine(ctx, view, ship, home, forecast);
  }

  // 6. 双轨借力决策弧线（2.5D 投影版）
  if (routeComp) {
    renderSlingshotArcs25D(ctx, view, routeComp);
  }

  // 7. 飞船惯性漂移尾迹点阵（2.5D 投影）
  renderShipTrail25D(ctx, view, ship, particles);

  // 8. 深度排序渲染所有 2.5D 实体（小行星碎石、恒星、行星、彗星、信标、飞船）
  const drawables = [];

  // 小行星带岩石
  for (const rock of debrisBelt) {
    const wx = Math.cos(rock.angle + state.day * 0.002) * rock.orbitRadius;
    const wy = Math.sin(rock.angle + state.day * 0.002) * rock.orbitRadius;
    const p = projectOrreryPoint(wx, wy, rock.z, view);
    if (p.sx < -40 || p.sx > width + 40 || p.sy < -40 || p.sy > height + 40) continue;
    drawables.push({
      depth: p.depth,
      draw: () => drawAsteroidRock(ctx, p.sx, p.sy, rock.size * p.persp, rock.shade, rock.ice),
    });
  }

  // 炽热恒星 SOL-IX
  drawables.push({
    depth: starProj.depth,
    draw: () => drawCoronaStar(ctx, starProj.sx, starProj.sy, 68 * starProj.persp),
  });

  // 9 颗行星/母站/冰彗星
  for (const w of worlds) {
    if (w.hiddenUntilDeepEcho && !w.discovered) continue;
    const p = projectOrreryPoint(w.x, w.y, 0, view);
    drawables.push({
      depth: p.depth,
      draw: () => drawWorld25D(ctx, w, p, view, state),
    });
  }

  // 3 座远古日晷信标
  for (const b of beacons) {
    const p = projectOrreryPoint(b.x, b.y, 12, view);
    drawables.push({
      depth: p.depth,
      draw: () => drawBeacon25D(ctx, b, p),
    });
  }

  // 高精镀金太阳帆飞船 SV HELIOS-4
  const shipP = projectOrreryPoint(ship.x, ship.y, 16, view);
  drawables.push({
    depth: shipP.depth + 25,
    draw: () => drawDetailedHeliosShip(ctx, shipP.sx, shipP.sy, ship, shipP.persp, state.unlocks, routeComp),
  });

  drawables.sort((a, b) => a.depth - b.depth);
  for (const item of drawables) item.draw();

  // 9. 在最顶层绘制世界空间战术标牌（保证 0 遮挡、高对比）
  if (routeComp && !state.activeDilemma) {
    renderSlingshotWorldBanner(ctx, view, shipP, routeComp);
  }
}

/** 绘制 2.5D 倾斜轨道同心黄铜环、小行星带光晕与逼近中的日冕红火墙 */
function renderOrreryPlaneRings(ctx, view, state) {
  const coronaR = computeCoronaRadius(state.day);

  // 小行星主带柔和琥珀尘埃环（BELT II）
  ctx.save();
  drawProjectedCircle(ctx, view, 0, 0, 1080, 96);
  ctx.strokeStyle = 'rgba(226, 168, 86, 0.14)';
  ctx.lineWidth = 34;
  ctx.stroke();

  // 外环冰尘带
  drawProjectedCircle(ctx, view, 0, 0, 1540, 96);
  ctx.strokeStyle = 'rgba(88, 225, 232, 0.08)';
  ctx.lineWidth = 22;
  ctx.stroke();

  // 恒星日冕扩张区域柔和赤橙填色
  drawProjectedCircle(ctx, view, 0, 0, coronaR, 88);
  const starP = projectOrreryPoint(0, 0, 0, view);
  const cGrad = ctx.createRadialGradient(starP.sx, starP.sy, 22, starP.sx, starP.sy, coronaR * view.scale * 1.25);
  cGrad.addColorStop(0, 'rgba(255, 214, 118, 0.34)');
  cGrad.addColorStop(0.65, 'rgba(255, 92, 42, 0.16)');
  cGrad.addColorStop(1, 'rgba(255, 62, 36, 0.04)');
  ctx.fillStyle = cGrad;
  ctx.fill();

  // 日冕锋面高对比红色警戒环
  ctx.strokeStyle = 'rgba(255, 86, 54, 0.90)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([14, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 日冕内光弧
  drawProjectedCircle(ctx, view, 0, 0, coronaR - 22, 88);
  ctx.strokeStyle = 'rgba(255, 198, 108, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 各行星轨道细黄铜刻线
  for (const w of state.worlds) {
    if (w.hiddenUntilDeepEcho && !w.discovered) continue;
    drawProjectedCircle(ctx, view, 0, 0, w.orbitRadius, 88);
    ctx.strokeStyle = w.isHome ? 'rgba(88, 225, 232, 0.28)' : 'rgba(226, 181, 104, 0.18)';
    ctx.lineWidth = w.isHome ? 1.5 : 1.0;
    ctx.stroke();
  }

  // 天球放射方位刻线
  ctx.strokeStyle = 'rgba(226, 181, 104, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const p1 = projectOrreryPoint(Math.cos(a) * 260, Math.sin(a) * 260, 0, view);
    const p2 = projectOrreryPoint(Math.cos(a) * 1950, Math.sin(a) * 1950, 0, view);
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.stroke();
  }

  // 星域倍率浮水印标注
  const beltLabelP = projectOrreryPoint(520, -820, 0, view);
  ctx.font = '800 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(247, 217, 150, 0.72)';
  ctx.textAlign = 'center';
  ctx.fillText('BELT II · DEBRIS RING · ×2.0 DATA', beltLabelP.sx, beltLabelP.sy);
  ctx.restore();
}

function drawProjectedCircle(ctx, view, cx, cy, radius, steps = 72) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const p = projectOrreryPoint(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0, view);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.closePath();
}

/** 渲染 2.5D 脉冲声呐椭圆扩散波与回波环 */
function renderScanEllipses(ctx, view, scanPulses, echoRipples) {
  for (const p of scanPulses) {
    const alpha = Math.max(0.14, 1 - p.radius / p.maxRadius);
    ctx.save();
    drawProjectedCircle(ctx, view, p.x, p.y, p.radius, 72);
    ctx.fillStyle = `rgba(88, 225, 232, ${(alpha * 0.08).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(110, 242, 248, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 3.0;
    ctx.stroke();

    drawProjectedCircle(ctx, view, p.x, p.y, Math.max(24, p.radius - 26), 64);
    ctx.strokeStyle = `rgba(247, 217, 150, ${(alpha * 0.5).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.restore();
  }

  for (const r of echoRipples) {
    ctx.save();
    drawProjectedCircle(ctx, view, r.x, r.y, r.radius, 48);
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = r.alpha;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }
}

/** 绘制飞船到母站 APSIS RELAY 的实时返航缺口预警线 */
function renderHomeShortfallLine(ctx, view, ship, home, forecast) {
  const p1 = projectOrreryPoint(ship.x, ship.y, 12, view);
  const p2 = projectOrreryPoint(home.x, home.y, 6, view);
  ctx.save();
  ctx.strokeStyle = forecast.shortfall > 0 ? 'rgba(255, 95, 70, 0.78)' : 'rgba(94, 227, 154, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  const mx = p1.sx * 0.28 + p2.sx * 0.72 - 44;
  const my = p1.sy * 0.28 + p2.sy * 0.72 + 12;
  const label = forecast.shortfall > 0
    ? `HOME LINE · -${forecast.shortfall} FUEL SHORTFALL`
    : `HOME LINE · SAFE (${forecast.needHome} FUEL)`;
  drawWorldPill(
    ctx,
    mx,
    my,
    label,
    forecast.shortfall > 0 ? '#ff7b61' : '#5ee39a',
    forecast.shortfall > 0 ? 'rgba(42, 12, 12, 0.92)' : 'rgba(9, 24, 18, 0.90)'
  );
  ctx.restore();
}

/** 2.5D 借力弧与直航弧投影渲染 */
function renderSlingshotArcs25D(ctx, view, comp) {
  ctx.save();
  // 冰青虚线：高耗油直航线
  ctx.strokeStyle = 'rgba(88, 225, 232, 0.48)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  comp.directArc.forEach((pt, idx) => {
    const p = projectOrreryPoint(pt.x, pt.y, 8, view);
    if (idx === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  ctx.stroke();

  // 亮橙金双层光弧：省油引力借力弧
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 190, 85, 0.28)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  comp.slingshotArc.forEach((pt, idx) => {
    const p = projectOrreryPoint(pt.x, pt.y, 10, view);
    if (idx === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  ctx.stroke();

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.0;
  ctx.stroke();
  ctx.restore();
}

/** 渲染飞船 2.5D 惯性漂移尾迹节点与离子粒子 */
function renderShipTrail25D(ctx, view, ship, particles) {
  if (ship.trail.length > 1) {
    ctx.save();
    for (let i = 1; i < ship.trail.length; i++) {
      const a = projectOrreryPoint(ship.trail[i - 1].x, ship.trail[i - 1].y, 14, view);
      const b = projectOrreryPoint(ship.trail[i].x, ship.trail[i].y, 14, view);
      const ratio = i / ship.trail.length;
      ctx.strokeStyle = ship.trail[i].sling
        ? `rgba(255, 192, 88, ${(ratio * 0.92).toFixed(3)})`
        : `rgba(88, 225, 232, ${(ratio * 0.72).toFixed(3)})`;
      ctx.lineWidth = 1.6 + ratio * 3.4;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();

      // 等距导航点珠（强化物理轨迹可读性）
      if (i % 3 === 0) {
        ctx.fillStyle = ship.trail[i].sling ? '#ffd87a' : '#8bf5ff';
        ctx.fillRect(b.sx - 2, b.sy - 2, 4, 4);
      }
    }
    ctx.restore();
  }

  for (const pt of particles) {
    const p = projectOrreryPoint(pt.x, pt.y, 14, view);
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, pt.size * p.persp, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** 绘制炽热恒星 SOL-IX（带纹理日球表面与日珥弧） */
function drawCoronaStar(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);

  // 多层日冕光晕
  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.8);
  halo.addColorStop(0, 'rgba(255, 248, 208, 1)');
  halo.addColorStop(0.28, 'rgba(255, 174, 66, 0.85)');
  halo.addColorStop(0.55, 'rgba(255, 96, 36, 0.38)');
  halo.addColorStop(1, 'rgba(255, 72, 24, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2);
  ctx.fill();

  // 日珥磁环
  ctx.strokeStyle = 'rgba(255, 208, 112, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-r * 0.65, -r * 0.12, r * 0.56, Math.PI * 0.6, Math.PI * 1.45);
  ctx.stroke();

  // 炽热光球主体
  const core = ctx.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r);
  core.addColorStop(0, '#fffbe0');
  core.addColorStop(0.55, '#ffc857');
  core.addColorStop(0.88, '#f47429');
  core.addColorStop(1, '#c93b1a');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // 恒星表面米粒斑纹
  ctx.strokeStyle = 'rgba(255, 245, 205, 0.36)';
  ctx.lineWidth = 2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(0, i * r * 0.22, r * 0.72, -0.5, 0.5);
    ctx.stroke();
  }

  ctx.font = '700 12px Georgia, serif';
  ctx.fillStyle = '#ffdf9e';
  ctx.textAlign = 'center';
  ctx.fillText('SOL-IX', 0, r + 18);
  ctx.restore();
}

/** 绘制 2.5D 小行星碎石多边形（带恒星受光面） */
function drawAsteroidRock(ctx, x, y, r, shade, isIce) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = isIce
    ? `rgba(${Math.round(130 * shade)}, ${Math.round(210 * shade)}, ${Math.round(235 * shade)}, 0.85)`
    : `rgba(${Math.round(115 * shade)}, ${Math.round(88 * shade)}, ${Math.round(64 * shade)}, 0.9)`;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.85, -r * 0.25);
  ctx.lineTo(r * 0.55, r * 0.78);
  ctx.lineTo(-r * 0.72, r * 0.55);
  ctx.lineTo(-r * 0.9, -r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 渲染 2.5D 透视行星、彗星离子尾、双层光环、引力井与精致标注牌 */
function drawWorld25D(ctx, world, proj, view, state) {
  const sprite = getPlanetSprite(world, state.seed);
  const scaleR = world.radius * view.scale * proj.persp * 1.48;

  // 1) 冰彗星反太阳方向离子尾（极高辨识度！）
  if (world.kind === 'comet') {
    const starP = projectOrreryPoint(0, 0, 0, view);
    const awayA = Math.atan2(proj.sy - starP.sy, proj.sx - starP.sx);
    ctx.save();
    ctx.translate(proj.sx, proj.sy);
    ctx.rotate(awayA);
    const tailLen = 175 * proj.persp;
    const tGrad = ctx.createLinearGradient(0, 0, tailLen, 0);
    tGrad.addColorStop(0, 'rgba(182, 248, 255, 0.88)');
    tGrad.addColorStop(0.45, 'rgba(88, 225, 232, 0.42)');
    tGrad.addColorStop(1, 'rgba(88, 225, 232, 0)');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.moveTo(0, -scaleR * 0.45);
    ctx.lineTo(tailLen, -scaleR * 1.45);
    ctx.lineTo(tailLen, scaleR * 1.45);
    ctx.lineTo(0, scaleR * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 2) 2.5D 椭圆引力井标识（仅巨星或选中天体显示）
  if (world.kind === 'gas-giant' || world.id === state.selectedWorldId) {
    ctx.save();
    drawProjectedCircle(ctx, view, world.x, world.y, world.gravityRadius * 0.85, 64);
    ctx.strokeStyle = world.kind === 'gas-giant' ? 'rgba(247, 217, 150, 0.36)' : 'rgba(88, 225, 232, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(proj.sx, proj.sy);

  // 后半行星环
  if (world.hasRings) {
    drawRingHalf25D(ctx, scaleR, world.ringTilt || -0.14, true);
  }

  // 球面高精离屏贴图
  const drawSize = scaleR * 2.32;
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);

  // 前半行星环（形成真实 3D 包裹立体感）
  if (world.hasRings) {
    drawRingHalf25D(ctx, scaleR, world.ringTilt || -0.14, false);
  }

  // 天体精致双行信息牌（巨星置于正下方避开借力标牌，其余置于上方）
  const tagY = world.kind === 'gas-giant' ? scaleR + 28 : -scaleR - 20;
  const sub = world.isHome
    ? 'RETURN GATE'
    : world.kind === 'comet'
      ? 'ICE +34 FUEL · 490'
      : world.kind === 'gas-giant'
        ? 'ICE +32 · SLINGSHOT HUB'
        : world.surveyed
          ? `SURVEYED ✓ · ${world.belt}`
          : `${world.belt}`;
  drawPlanetCallout(ctx, 0, tagY, world.name, sub, world.surveyed ? '#5ee39a' : world.kind === 'comet' ? '#7cf2f7' : '#f7d996');
  ctx.restore();
}

function drawRingHalf25D(ctx, r, tilt, isBack) {
  ctx.save();
  ctx.rotate(tilt);
  const startA = isBack ? Math.PI : 0;
  const endA = isBack ? Math.PI * 2 : Math.PI;
  const layers = [
    { s: 2.22, w: Math.max(4, r * 0.16), c: 'rgba(218, 174, 106, 0.44)' },
    { s: 1.92, w: Math.max(3, r * 0.11), c: 'rgba(247, 222, 164, 0.68)' },
    { s: 1.64, w: Math.max(2, r * 0.07), c: 'rgba(130, 206, 232, 0.38)' },
  ];
  for (const l of layers) {
    ctx.strokeStyle = l.c;
    ctx.lineWidth = l.w;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * l.s, r * l.s * 0.32, 0, startA, endA);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlanetCallout(ctx, x, y, title, sub, accent) {
  ctx.save();
  ctx.font = '800 11.5px "JetBrains Mono", Consolas, monospace';
  const w1 = ctx.measureText(title).width;
  ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
  const w2 = ctx.measureText(sub).width;
  const boxW = Math.max(w1, w2) + 18;
  const boxH = 31;

  ctx.fillStyle = 'rgba(8, 12, 24, 0.86)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x - boxW * 0.5, y - boxH * 0.5, boxW, boxH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '800 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#f8f2e4';
  ctx.fillText(title, x, y - 3);
  ctx.font = '700 9.2px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = accent;
  ctx.fillText(sub, x, y + 10);
  ctx.restore();
}

/** 渲染 2.5D 黄铜日晷信标 */
function drawBeacon25D(ctx, b, proj) {
  const s = 12 * proj.persp;
  ctx.save();
  ctx.translate(proj.sx, proj.sy);

  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 2.8);
  glow.addColorStop(0, b.pinged ? 'rgba(94, 227, 154, 0.72)' : 'rgba(255, 209, 102, 0.78)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 2.8, 0, Math.PI * 2);
  ctx.fill();

  // 球形黄铜灯塔壳 + 发光条纹
  ctx.fillStyle = '#202636';
  ctx.strokeStyle = b.pinged ? '#5ee39a' : '#f7d996';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ffbe55';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.55, s * 0.45, -0.18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = b.pinged ? '#5ee39a' : '#58e1e8';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
  ctx.fill();

  drawPlanetCallout(ctx, 0, -s - 22, b.name, b.pinged ? 'LOCKED ✓' : `SIGNAL · +${b.data}`, b.pinged ? '#5ee39a' : '#ffd166');
  ctx.restore();
}

/** 绘制高精多部件镀金太阳帆测绘船 SV HELIOS-4（独立太阳能晶格双翼 + 双离子引擎 + 镀金热盾） */
function drawDetailedHeliosShip(ctx, x, y, ship, persp, unlocks) {
  const sc = Math.max(0.95, Math.min(1.45, persp * 1.05));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.rotate(ship.angle);

  // 抗热盾 Lv.2 展开时的镀金等离子前弧
  if (unlocks.heatShield) {
    ctx.strokeStyle = 'rgba(255, 214, 122, 0.88)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(10, 0, 34, -0.88, 0.88);
    ctx.stroke();
  }

  // 双引擎长离子推进羽流（高动态冲击力）
  const flameLen = ship.thrusting ? 68 : 34;
  for (const ey of [-6, 6]) {
    const grad = ctx.createLinearGradient(-20, ey, -20 - flameLen, ey);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, '#ffd87a');
    grad.addColorStop(0.62, ship.slingshotActive ? '#ff8e3c' : '#58e1e8');
    grad.addColorStop(1, 'rgba(88, 225, 232, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-20, ey - 3.6);
    ctx.lineTo(-20 - flameLen, ey);
    ctx.lineTo(-20, ey + 3.6);
    ctx.closePath();
    ctx.fill();
  }

  // 精细光伏太阳能双翼（带蓝金电池格栅纹，一帧即显工业质感）
  for (const dir of [-1, 1]) {
    ctx.save();
    const wingLen = dir === -1 ? 42 : 34;
    ctx.fillStyle = '#1b4965';
    ctx.strokeStyle = '#f7d996';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2, dir * 8);
    ctx.lineTo(-6, dir * wingLen);
    ctx.lineTo(-20, dir * (wingLen - 6));
    ctx.lineTo(-14, dir * 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 光伏翼横纵金丝格栅
    ctx.strokeStyle = 'rgba(124, 242, 247, 0.52)';
    ctx.lineWidth = 0.85;
    for (let g = 1; g <= 3; g++) {
      const gy = dir * (8 + ((wingLen - 12) * g) / 4);
      ctx.beginPath();
      ctx.moveTo(-1 - g * 1.8, gy);
      ctx.lineTo(-15 - g * 1.1, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 象牙白与黄铜铆接主舰体
  ctx.fillStyle = '#f4efe3';
  ctx.strokeStyle = '#202b40';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(12, -9);
  ctx.lineTo(-18, -9);
  ctx.lineTo(-22, -4);
  ctx.lineTo(-22, 4);
  ctx.lineTo(-18, 9);
  ctx.lineTo(12, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 中脊黄铜加强筋与蓝宝石观测穹顶
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-16, -2.5, 28, 5);

  ctx.fillStyle = '#58e1e8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(10, 0, 7, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/** 绘制前景借力增益高对比世界标牌（置于飞船左上方，彻底零重叠） */
function renderSlingshotWorldBanner(ctx, view, shipP, routeComp) {
  const txt = `SLINGSHOT +164 m/s · SAVED ${routeComp.savedFuel} FUEL (-${routeComp.savedPct}%)`;
  drawWorldPill(ctx, shipP.sx + 10, shipP.sy - 56, txt, '#58e1e8', 'rgba(8, 22, 34, 0.94)');
}

function drawWorldPill(ctx, x, y, text, borderColor, bgColor) {
  ctx.save();
  ctx.font = '800 12px "JetBrains Mono", Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const padX = 11;
  const h = 25;
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - tw * 0.5 - padX, y - h * 0.5, tw + padX * 2, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = borderColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}
