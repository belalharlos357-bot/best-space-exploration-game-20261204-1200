// 脉冲声呐扫描、天体回波应答与“发现改写路线”解锁引擎

import { ROUTE_UNLOCKS, SECTOR_CONFIG } from './sector-data.js';

/** 记录一条结构化发现日志并保持最新条目置顶 */
export function appendExpeditionLog(state, entry) {
  state.log.unshift({
    day: Math.max(1, Math.round(state.day)),
    kind: entry.kind ?? 'scan',
    headline: entry.headline,
    sub: entry.sub ?? '',
    gain: entry.gain ?? '',
  });
  if (state.log.length > 18) state.log.pop();
}

/** 展示顶部黄金发现落地横幅 */
export function announceDiscovery(state, eyebrow, title, effectText) {
  state.banner = {
    eyebrow,
    title,
    effect: effectText,
    timer: 7.5,
  };
}

/** 解锁一条改写下一步行动的关键技术/航道 */
export function applyDiscoveryUnlock(state, unlockId) {
  const def = ROUTE_UNLOCKS[unlockId];
  if (!def || state.unlocks[unlockId]) return false;

  state.unlocks[unlockId] = true;

  if (unlockId === 'deepEcho') {
    for (const w of state.worlds) {
      if (w.hiddenUntilDeepEcho) {
        w.discovered = true;
      }
    }
  }

  appendExpeditionLog(state, {
    kind: 'unlock',
    headline: def.shortLabel + ' UNLOCKED',
    sub: def.summary,
    gain: 'ROUTE+',
  });
  announceDiscovery(state, 'NEW DISCOVERY · ROUTE REWRITTEN', def.title, def.effect);
  return true;
}

/** 发射一次脉冲回波扫描波 */
export function triggerEchoScan(state, audio) {
  const maxRadius = state.unlocks.deepEcho ? 680 : 450;
  state.scanPulses.push({
    x: state.ship.x,
    y: state.ship.y,
    radius: 26,
    maxRadius,
    speed: 440,
    hits: new Set(),
  });
  if (audio) audio.playEchoPing();
}

/** 每帧推进所有扫描波并检测天体/信标回波应答 */
export function stepScanPulses(state, dt, audio) {
  for (let i = state.scanPulses.length - 1; i >= 0; i--) {
    const pulse = state.scanPulses[i];
    pulse.radius += pulse.speed * dt;

    // 检测信标回波
    for (const b of state.beacons) {
      if (pulse.hits.has(b.id)) continue;
      const dist = Math.hypot(b.x - pulse.x, b.y - pulse.y);
      if (Math.abs(dist - pulse.radius) < 34) {
        pulse.hits.add(b.id);
        state.echoRipples.push({ x: b.x, y: b.y, radius: 14, maxRadius: 110, label: b.name, color: '#58e1e8', alpha: 1 });
        if (!b.pinged) {
          b.pinged = true;
          state.data += b.data;
          appendExpeditionLog(state, {
            kind: 'scan',
            headline: `Echo Lock: ${b.name}`,
            sub: b.note,
            gain: `+${b.data}`,
          });
          if (b.dilemmaId && !state.resolvedDilemmas.has(b.dilemmaId)) {
            state.pendingDilemmaId = b.dilemmaId;
          } else if (b.unlockId) {
            applyDiscoveryUnlock(state, b.unlockId);
          } else {
            announceDiscovery(state, 'ECHO SCAN ANSWERED', b.name, `${b.note} (+${b.data} DATA)`);
          }
          if (audio) audio.playDiscoveryChord();
        }
      }
    }

    // 检测行星轨道测绘应答
    for (const w of state.worlds) {
      if (w.isHome || pulse.hits.has(w.id)) continue;
      if (w.hiddenUntilDeepEcho && !w.discovered) continue;
      const dist = Math.hypot(w.x - pulse.x, w.y - pulse.y);
      if (Math.abs(dist - pulse.radius) < w.radius + 26) {
        pulse.hits.add(w.id);
        state.echoRipples.push({
          x: w.x,
          y: w.y,
          radius: w.radius + 8,
          maxRadius: w.radius + 95,
          label: w.surveyed ? `${w.name} · CHARTED` : `${w.name} · SURVEYED`,
          color: '#f7d996',
          alpha: 1,
        });
        if (!w.surveyed) {
          surveyWorldInOrbit(state, w, audio);
        }
      }
    }

    if (pulse.radius >= pulse.maxRadius) {
      state.scanPulses.splice(i, 1);
    }
  }

  for (let i = state.echoRipples.length - 1; i >= 0; i--) {
    const r = state.echoRipples[i];
    r.radius += 110 * dt;
    r.alpha = Math.max(0, 1 - (r.radius / r.maxRadius));
    if (r.alpha <= 0.02) state.echoRipples.splice(i, 1);
  }
}

/** 完成一颗天体的轨道测绘，落地发现物与解锁条件 */
export function surveyWorldInOrbit(state, world, audio) {
  if (!world || world.surveyed) return false;
  if (world.requiresHeatShield && !state.unlocks.heatShield) {
    announceDiscovery(
      state,
      'THERMAL LIMIT EXCEEDED',
      `${world.name} CORONA HEAT TOO HIGH`,
      'Survey Vespera-IV rings first to unlock HEAT SHIELD LV.2'
    );
    return false;
  }

  world.surveyed = true;
  const gain = world.orbitFind.data;
  state.data += gain;
  state.voyageNodes.push({ x: world.x, y: world.y, name: world.name, day: Math.round(state.day), kind: 'orbit' });

  appendExpeditionLog(state, {
    kind: world.orbitFind.unlockId ? 'unlock' : 'scan',
    headline: `${world.name}: ${world.orbitFind.title}`,
    sub: world.orbitFind.detail,
    gain: `+${gain}`,
  });

  if (world.orbitFind.unlockId) {
    applyDiscoveryUnlock(state, world.orbitFind.unlockId);
  } else {
    announceDiscovery(state, 'ORBITAL SURVEY LANDED', `${world.name} · ${world.orbitFind.title}`, `${world.orbitFind.detail} (+${gain} DATA)`);
  }

  if (world.fuelSkimYield) {
    state.ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, state.ship.fuel + world.fuelSkimYield);
  }
  if (audio) audio.playDiscoveryChord();
  return true;
}
