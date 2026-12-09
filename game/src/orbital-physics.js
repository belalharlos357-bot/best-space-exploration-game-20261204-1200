// 2D 轨道引力物理、太阳帆推进漂移与双轨借力求解器

import { SECTOR_CONFIG } from './sector-data.js';

/** 根据当前天数计算恒星日冕火墙外缘半径 */
export function computeCoronaRadius(day) {
  const t = Math.max(0, Math.min(1, day / SECTOR_CONFIG.totalDays));
  return SECTOR_CONFIG.coronaStartRadius + (SECTOR_CONFIG.coronaEndRadius - SECTOR_CONFIG.coronaStartRadius) * (t * t * 0.65 + t * 0.35);
}

/** 查找距离飞船最近的引力井天体及引力占比 */
export function findDominantGravityWell(ship, worlds) {
  let nearest = null;
  let bestDist = Infinity;
  for (const w of worlds) {
    if (w.hiddenUntilDeepEcho && !w.discovered) continue;
    const dx = w.x - ship.x;
    const dy = w.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = w;
    }
  }
  return { world: nearest, distance: bestDist };
}

/** 计算实时返航燃料缺口与日冕逼近预警（给右上 FORECAST 卡片提供真实战略压迫感） */
export function computeReturnForecast(state) {
  const home = state.worlds.find((w) => w.isHome);
  if (!home) return { needHome: 18, shortfall: 0, coronaDaysToBelt: 6.2, safe: true };
  const distHome = Math.hypot(home.x - state.ship.x, home.y - state.ship.y);
  const gateMul = state.unlocks.coronaGate ? 0.56 : 1.0;
  const capMul = state.unlocks.slingshotCap ? 0.72 : 1.0;
  const needHome = Math.max(8, Math.round((distHome / 34) * gateMul * capMul));
  const shortfall = Math.max(0, needHome - Math.round(state.ship.fuel));
  const coronaR = computeCoronaRadius(state.day);
  const shipR = Math.hypot(state.ship.x, state.ship.y);
  const radialMargin = Math.max(0, shipR - coronaR);
  const coronaDaysToBelt = Number(Math.max(0.8, radialMargin / 48).toFixed(1));
  return {
    needHome,
    shortfall,
    coronaDaysToBelt,
    safe: shortfall === 0,
  };
}

/**
 * 实时比较前往目标天体的两条决策路线：
 * 1) SLINGSHOT ARC：贴近当前或邻近巨行星引力井边缘滑行，燃料省 ~60%，但产生热量；
 * 2) DIRECT BURN：直线点火冲刺，燃料消耗高，热量低。
 */
export function computeRouteComparison(ship, targetWorld, pivotWorld, unlocks) {
  if (!targetWorld) return null;
  const dist = Math.hypot(targetWorld.x - ship.x, targetWorld.y - ship.y);
  const directFuel = Math.max(8, Math.round(dist / 36));
  const directDays = Math.max(0.8, Number((dist / 240).toFixed(1)));

  const hasPivot = Boolean(pivotWorld && pivotWorld.id !== targetWorld.id && pivotWorld.gravityStrength > 0);
  const gateDiscount = targetWorld.isHome && unlocks.coronaGate ? 0.48 : 1.0;
  const capDiscount = unlocks.slingshotCap ? 0.72 : 1.0;
  const slingshotRatio = hasPivot ? 0.38 : 0.62;
  const slingshotFuel = Math.max(5, Math.round(directFuel * slingshotRatio * gateDiscount * capDiscount));
  const savedFuel = Math.max(0, directFuel - slingshotFuel);
  const savedPct = Math.round((savedFuel / Math.max(1, directFuel)) * 100);
  const slingshotDays = Number((directDays * 1.18).toFixed(1));
  const heatRisk = unlocks.heatShield ? '+14° HEAT' : '+28° HEAT';

  // 生成用于主画面绘制的两条贝塞尔采样点（弧线弯曲方向绕过中心天体）
  const mx = (ship.x + targetWorld.x) * 0.5;
  const my = (ship.y + targetWorld.y) * 0.5;
  const vx = targetWorld.x - ship.x;
  const vy = targetWorld.y - ship.y;
  const len = Math.max(1, Math.hypot(vx, vy));
  const nx = -vy / len;
  const ny = vx / len;

  let ctrlX = mx + nx * Math.min(220, len * 0.34);
  let ctrlY = my + ny * Math.min(220, len * 0.34);

  if (hasPivot) {
    // 借力控制点贴近引力巨星外缘
    const px = pivotWorld.x - mx;
    const py = pivotWorld.y - my;
    const pd = Math.max(1, Math.hypot(px, py));
    const offset = pivotWorld.radius + 72;
    ctrlX = pivotWorld.x - (px / pd) * offset * 0.25 + nx * 65;
    ctrlY = pivotWorld.y - (py / pd) * offset * 0.25 + ny * 65;
  }

  const slingshotArc = [];
  const directArc = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    slingshotArc.push({
      x: inv * inv * ship.x + 2 * inv * t * ctrlX + t * t * targetWorld.x,
      y: inv * inv * ship.y + 2 * inv * t * ctrlY + t * t * targetWorld.y,
    });
    directArc.push({
      x: ship.x + vx * t,
      y: ship.y + vy * t,
    });
  }

  return {
    target: targetWorld,
    pivot: hasPivot ? pivotWorld : null,
    distance: Math.round(dist),
    directFuel,
    directDays,
    slingshotFuel,
    slingshotDays,
    savedFuel,
    savedPct,
    heatRisk,
    slingshotArc,
    directArc,
    canAffordSlingshot: ship.fuel >= slingshotFuel,
    canAffordDirect: ship.fuel >= directFuel,
  };
}

/** 每帧更新飞船推力、引力井拉扯、惯性漂移、尾焰粒子与日冕热量 */
export function stepOrbitalPhysics(state, input, dt) {
  const { ship, worlds, unlocks } = state;

  // 转向与推力控制
  const turnSpeed = 2.65;
  if (input.left) ship.angle -= turnSpeed * dt;
  if (input.right) ship.angle += turnSpeed * dt;

  ship.thrusting = false;
  ship.braking = false;
  ship.slingshotActive = false;

  // 自动驾驶引导（点击目标星球或按 Enter 启用借力航路）
  if (ship.autopilotTargetId && !input.up && !input.down && !input.left && !input.right) {
    const target = worlds.find((w) => w.id === ship.autopilotTargetId);
    if (target) {
      const dx = target.x - ship.x;
      const dy = target.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < target.radius + 78) {
        ship.autopilotTargetId = null;
        ship.vx *= 0.45;
        ship.vy *= 0.45;
      } else {
        const desired = Math.atan2(dy, dx);
        let diff = desired - ship.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ship.angle += Math.max(-turnSpeed * dt, Math.min(turnSpeed * dt, diff * 3.5 * dt));
        if (Math.abs(diff) < 0.45 && ship.fuel > 0.2) {
          const thrustAcc = ship.autopilotMode === 'slingshot' ? 165 : 225;
          const fuelRate = ship.autopilotMode === 'slingshot' ? 1.85 : 3.9;
          ship.vx += Math.cos(ship.angle) * thrustAcc * dt;
          ship.vy += Math.sin(ship.angle) * thrustAcc * dt;
          ship.fuel = Math.max(0, ship.fuel - fuelRate * dt);
          ship.thrusting = true;
        }
      }
    }
  }

  // 手动推进
  if (input.up && ship.fuel > 0.1) {
    ship.autopilotTargetId = null;
    const boost = input.shift ? 1.55 : 1.0;
    const acc = 215 * boost;
    ship.vx += Math.cos(ship.angle) * acc * dt;
    ship.vy += Math.sin(ship.angle) * acc * dt;
    ship.fuel = Math.max(0, ship.fuel - (input.shift ? 5.2 : 2.9) * dt);
    ship.thrusting = true;
  }

  // 逆向制动
  if (input.down) {
    ship.autopilotTargetId = null;
    const brake = Math.max(0, 1 - 2.6 * dt);
    ship.vx *= brake;
    ship.vy *= brake;
    ship.braking = true;
  }

  // 星体引力井拉扯 + 借力加速判定
  let heatDelta = -6.5 * dt;
  for (const w of worlds) {
    if (w.hiddenUntilDeepEcho && !w.discovered) continue;
    const dx = w.x - ship.x;
    const dy = w.y - ship.y;
    const dist = Math.hypot(dx, dy);

    if (w.gravityStrength > 0 && dist < w.gravityRadius && dist > w.radius + 14) {
      const pull = w.gravityStrength / (dist * dist);
      ship.vx += (dx / dist) * pull * dt;
      ship.vy += (dy / dist) * pull * dt;

      // 贴近引力井做切向高速滑行 = 借力加速（获得切向冲量 + 升温）
      const speed = Math.hypot(ship.vx, ship.vy);
      const radialDot = Math.abs((ship.vx * dx + ship.vy * dy) / (Math.max(1, speed) * dist));
      if (speed > 85 && radialDot < 0.58 && dist < w.radius + 135) {
        ship.slingshotActive = true;
        const slingBoost = 1 + 0.12 * dt;
        ship.vx *= slingBoost;
        ship.vy *= slingBoost;
        heatDelta += (unlocks.heatShield ? 5.5 : 11.5) * dt;
      }

      // 气态巨星高层掠吸燃料
      if (w.fuelSkimYield && dist < w.radius + 64 && ship.fuel < SECTOR_CONFIG.maxFuel) {
        ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, ship.fuel + 6.5 * dt);
      }
    }

    // 柔和轨道排斥防穿模
    const minDist = w.radius + 20;
    if (dist < minDist && dist > 0.01) {
      const nx = dx / dist;
      const ny = dy / dist;
      ship.x = w.x - nx * minDist;
      ship.y = w.y - ny * minDist;
      ship.vx *= 0.45;
      ship.vy *= 0.45;
      ship.hull = Math.max(0, ship.hull - 3 * dt);
    }
  }

  // 日冕火墙侵蚀与内圈热压
  const starDist = Math.hypot(ship.x, ship.y);
  const coronaR = computeCoronaRadius(state.day);
  if (starDist < coronaR + 120) {
    const intensity = Math.max(0, 1 - (starDist - coronaR) / 140);
    const shieldMul = unlocks.heatShield ? 0.45 : 1.0;
    heatDelta += (12 + 24 * intensity) * shieldMul * dt;
  }

  ship.heat = Math.max(12, Math.min(SECTOR_CONFIG.maxHeat, ship.heat + heatDelta));
  if (ship.heat > 86) {
    ship.hull = Math.max(0, ship.hull - 4.2 * dt);
  }

  // 最高速度限制与微弱真空阻力（保持清晰惯性漂移手感）
  const maxSpeed = ship.slingshotActive ? 390 : 320;
  const spd = Math.hypot(ship.vx, ship.vy);
  if (spd > maxSpeed) {
    ship.vx = (ship.vx / spd) * maxSpeed;
    ship.vy = (ship.vy / spd) * maxSpeed;
  }
  ship.vx *= 1 - 0.09 * dt;
  ship.vy *= 1 - 0.09 * dt;

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // 推进天数（随移动缓慢推进，迫使路线规划）
  const travelRate = 0.24 + (spd / 320) * 0.55;
  state.day = Math.min(SECTOR_CONFIG.totalDays, state.day + travelRate * dt);

  // 记录真实航迹点（供主画面漂移弧和最终图谱回放）
  ship.trailTimer = (ship.trailTimer || 0) + dt;
  if (ship.trailTimer >= 0.08) {
    ship.trailTimer = 0;
    ship.trail.push({ x: ship.x, y: ship.y, sling: ship.slingshotActive });
    if (ship.trail.length > 90) ship.trail.shift();
  }

  // 生成推进离子尾焰粒子
  if (ship.thrusting) {
    for (let i = 0; i < 2; i++) {
      const spread = (Math.random() - 0.5) * 0.45;
      const backAngle = ship.angle + Math.PI + spread;
      const pSpeed = 70 + Math.random() * 90;
      state.particles.push({
        x: ship.x - Math.cos(ship.angle) * 20,
        y: ship.y - Math.sin(ship.angle) * 20,
        vx: ship.vx * 0.35 + Math.cos(backAngle) * pSpeed,
        vy: ship.vy * 0.35 + Math.sin(backAngle) * pSpeed,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        color: ship.slingshotActive ? '#ffd166' : '#58e1e8',
        size: 2.5 + Math.random() * 2.5,
      });
    }
  }

  // 更新尾焰粒子
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // 抵达 Apsis Observatory 自动补给与入账
  const home = worlds.find((w) => w.isHome);
  if (home && Math.hypot(home.x - ship.x, home.y - ship.y) < home.radius + 74) {
    if (ship.fuel < SECTOR_CONFIG.maxFuel - 2 || ship.hull < SECTOR_CONFIG.maxHull - 2) {
      ship.fuel = SECTOR_CONFIG.maxFuel;
      ship.hull = SECTOR_CONFIG.maxHull;
      ship.heat = 16;
    }
  }
}
