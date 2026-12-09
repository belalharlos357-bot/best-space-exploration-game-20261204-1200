// 潮汐锁定行星晨昏线地表漫游车引擎（永昼熔岩充能/过热 ↔ 永夜冰渊耗电/×2.5遗迹）

import { createSeededRng } from './sector-data.js';
import { announceDiscovery, appendExpeditionLog, applyDiscoveryUnlock } from './scan-and-discover.js';

/** 为指定行星创建确定性的晨昏线地表场景与 MULE-IV 漫游车状态 */
export function createSurfaceSession(world, seed = 7) {
  const rng = createSeededRng(seed * 131 + world.name.length * 37);

  // 生成程序化岩石障碍、熔岩裂隙（永昼左侧）与冰晶脊（永夜右侧）
  const boulders = [];
  for (let i = 0; i < 24; i++) {
    boulders.push({
      x: 0.08 + rng() * 0.84,
      y: 0.16 + rng() * 0.72,
      r: 10 + rng() * 22,
      shade: rng(),
    });
  }

  const lavaCracks = [];
  for (let i = 0; i < 9; i++) {
    const startY = 0.12 + rng() * 0.78;
    const pts = [];
    let cx = 0.02 + rng() * 0.14;
    let cy = startY;
    for (let s = 0; s < 6; s++) {
      pts.push({ x: cx, y: cy });
      cx += 0.05 + rng() * 0.055;
      cy += (rng() - 0.5) * 0.11;
    }
    lavaCracks.push(pts);
  }

  const iceRifts = [];
  for (let i = 0; i < 10; i++) {
    const pts = [];
    let cx = 0.54 + rng() * 0.12;
    let cy = 0.12 + rng() * 0.78;
    for (let s = 0; s < 5; s++) {
      pts.push({ x: cx, y: cy });
      cx += 0.06 + rng() * 0.06;
      cy += (rng() - 0.5) * 0.12;
    }
    iceRifts.push(pts);
  }

  return {
    world,
    lander: { x: 0.48, y: 0.66 },
    rover: {
      x: 0.48,
      y: 0.58,
      angle: -0.35,
      speed: 0,
      battery: 88,
      heat: 34,
      hull: 96,
      drillingSiteId: null,
      drillProgress: 0,
      tracks: [
        { x: 0.48, y: 0.65 },
        { x: 0.49, y: 0.61 },
        { x: 0.48, y: 0.58 },
      ],
      trackTimer: 0,
      autoTarget: null,
    },
    boulders,
    lavaCracks,
    iceRifts,
    pulseWave: null,
  };
}

/** 根据归一化横坐标判断当前所处的晨昏线热力带 */
export function classifyTerminatorZone(normX) {
  if (normX < 0.39) return 'dayside';
  if (normX > 0.56) return 'nightside';
  return 'terminator';
}

/** 每帧更新漫游车驾驶、永昼/永夜热量与电量权衡、钻探采样 */
export function stepSurfaceRover(state, input, dt, audio) {
  const session = state.surface;
  if (!session) return;
  const { rover, world } = session;

  // 转向与前后驱动
  if (input.left) rover.angle -= 2.45 * dt;
  if (input.right) rover.angle += 2.45 * dt;

  const manualDrive = input.up || input.down || input.left || input.right;
  if (manualDrive) rover.autoTarget = null;

  let throttle = 0;
  if (input.up) throttle = 1;
  else if (input.down) throttle = -0.65;

  // 点击站点自动驶向采样点
  if (rover.autoTarget && !manualDrive) {
    const dx = rover.autoTarget.x - rover.x;
    const dy = rover.autoTarget.y - rover.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.03) {
      rover.autoTarget = null;
      throttle = 0;
    } else {
      const desired = Math.atan2(dy, dx);
      let diff = desired - rover.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rover.angle += Math.max(-3.0 * dt, Math.min(3.0 * dt, diff * 4.5 * dt));
      throttle = Math.abs(diff) < 0.7 ? 0.92 : 0.25;
    }
  }

  const maxSpeed = rover.battery > 4 ? 0.145 : 0.055;
  rover.speed += (throttle * maxSpeed - rover.speed) * Math.min(1, 6 * dt);

  rover.x = Math.max(0.06, Math.min(0.94, rover.x + Math.cos(rover.angle) * rover.speed * dt));
  rover.y = Math.max(0.14, Math.min(0.86, rover.y + Math.sin(rover.angle) * rover.speed * dt));

  // 记录车辙印
  rover.trackTimer += dt;
  if (Math.abs(rover.speed) > 0.015 && rover.trackTimer > 0.08) {
    rover.trackTimer = 0;
    rover.tracks.push({ x: rover.x, y: rover.y });
    if (rover.tracks.length > 70) rover.tracks.shift();
  }

  // 核心风险/收益规则：永昼充太阳能但高温烧蚀 ↔ 永夜耗电快但有 ×2.5 高价值遗迹
  const zone = classifyTerminatorZone(rover.x);
  const heatMul = state.unlocks.heatShield ? 0.52 : 1.0;
  if (zone === 'dayside') {
    rover.battery = Math.min(100, rover.battery + 9.5 * dt);
    rover.heat = Math.min(100, rover.heat + 11.5 * heatMul * dt);
  } else if (zone === 'nightside') {
    rover.battery = Math.max(0, rover.battery - (4.8 + Math.abs(rover.speed) * 26) * dt);
    rover.heat = Math.max(12, rover.heat - 14.0 * dt);
  } else {
    rover.battery = Math.min(100, rover.battery + 1.4 * dt - Math.abs(rover.speed) * 8 * dt);
    rover.heat += (32 - rover.heat) * 1.4 * dt;
  }

  if (rover.heat > 84) {
    rover.hull = Math.max(0, rover.hull - 5.5 * dt);
  }

  // 检测附近采样点与钻探逻辑
  let nearestSite = null;
  let minDist = Infinity;
  for (const s of world.surfaceSites) {
    if (s.sampled) continue;
    const d = Math.hypot(s.x - rover.x, s.y - rover.y);
    if (d < minDist) {
      minDist = d;
      nearestSite = s;
    }
  }

  if (nearestSite && minDist < 0.075 && (input.action || rover.drillingSiteId === nearestSite.id)) {
    rover.drillingSiteId = nearestSite.id;
    rover.drillProgress = Math.min(1, rover.drillProgress + 0.55 * dt);
    if (rover.drillProgress >= 1) {
      completeSurfaceSample(state, world, nearestSite, audio);
      rover.drillingSiteId = null;
      rover.drillProgress = 0;
    }
  } else if (!input.action) {
    rover.drillingSiteId = null;
    rover.drillProgress = Math.max(0, rover.drillProgress - 0.8 * dt);
  }

  // 更新地表扫描回波
  if (session.pulseWave) {
    session.pulseWave.r += 420 * dt;
    session.pulseWave.alpha = Math.max(0, 1 - session.pulseWave.r / 520);
    if (session.pulseWave.alpha <= 0.02) session.pulseWave = null;
  }

  state.day = Math.min(60, state.day + 0.14 * dt);
}

/** 完成一处行星地表样本钻探，更新日志与解锁改写路线 */
export function completeSurfaceSample(state, world, site, audio) {
  if (!site || site.sampled) return false;
  site.sampled = true;
  state.data += site.data;
  state.samplesCollected += 1;
  state.voyageNodes.push({ x: world.x, y: world.y, name: site.name, day: Math.round(state.day), kind: 'rover' });

  appendExpeditionLog(state, {
    kind: site.unlockId ? 'unlock' : 'rover',
    headline: `Sampled ${site.name} (${world.name})`,
    sub: `${site.zone.toUpperCase()} specimen logged aboard MULE-IV`,
    gain: `+${site.data}`,
  });

  if (site.unlockId) {
    applyDiscoveryUnlock(state, site.unlockId);
  } else {
    announceDiscovery(
      state,
      'SURFACE SAMPLE SECURED',
      `${site.name.toUpperCase()} · ${world.name}`,
      `${site.zone.toUpperCase()} core recovered (+${site.data} DATA)`
    );
  }

  if (audio) audio.playDiscoveryChord();
  return true;
}
