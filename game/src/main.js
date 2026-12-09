// HELIOGRAPH V2 — 主循环、2.5D 倾斜天球仪交互、分支发现抉择与实时返航缺口预警

import {
  createDebrisBelt,
  createInitialBeacons,
  createInitialWorlds,
  ROUTE_UNLOCKS,
  SECTOR_CONFIG,
  syncWorldPositions,
} from './sector-data.js';
import {
  computeReturnForecast,
  computeRouteComparison,
  findDominantGravityWell,
  stepOrbitalPhysics,
} from './orbital-physics.js';
import {
  announceDiscovery,
  appendExpeditionLog,
  stepScanPulses,
  surveyWorldInOrbit,
  triggerEchoScan,
} from './scan-and-discover.js';
import {
  openDiscoveryDilemma,
  resolveDiscoveryDilemma,
} from './dilemma-engine.js';
import {
  classifyTerminatorZone,
  createSurfaceSession,
  stepSurfaceRover,
} from './surface-rover.js';
import { buildOrreryView, projectOrreryPoint, renderSpaceViewport } from './renderer-space.js';
import { renderSurfaceViewport } from './renderer-surface.js';
import { renderVoyageAtlasViewport } from './renderer-chart.js';
import { SpaceAudioSynth } from './audio-synth.js';

const canvas = document.getElementById('viewport');
const ctx = canvas.getContext('2d');
const shell = document.getElementById('observatory-shell');
const audio = new SpaceAudioSynth();

const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  shift: false,
  action: false,
};

let state = createFreshGameState(7);
let lastTime = performance.now();

/** 创建一局全新的 V2 探索游戏状态 */
export function createFreshGameState(seed = 7) {
  const worlds = createInitialWorlds();
  const beacons = createInitialBeacons();
  syncWorldPositions(worlds, beacons, 1);

  const home = worlds.find((w) => w.isHome);
  const startX = home.x + 120;
  const startY = home.y + 80;

  return {
    seed,
    mode: 'orbit', // 'orbit' | 'surface' | 'atlas'
    paused: false,
    started: false,
    expeditionComplete: false,
    day: 1,
    data: 0,
    samplesCollected: 0,
    dilemmasResolvedCount: 0,
    selectedWorldId: 'vespera-4',
    worlds,
    beacons,
    debrisBelt: createDebrisBelt(seed),
    ship: {
      x: startX,
      y: startY,
      vx: 45,
      vy: 18,
      angle: 0.35,
      fuel: SECTOR_CONFIG.maxFuel,
      hull: SECTOR_CONFIG.maxHull,
      heat: 20,
      thrusting: false,
      braking: false,
      slingshotActive: false,
      autopilotTargetId: null,
      autopilotMode: 'slingshot',
      trail: [{ x: startX, y: startY, sling: false }],
      trailTimer: 0,
    },
    camera: { x: 180, y: 120, zoom: 0.84, rot: -0.18, tilt: 0.50 },
    unlocks: {
      heatShield: false,
      slingshotCap: false,
      deepEcho: false,
      coronaGate: false,
    },
    activeDilemma: null,
    pendingDilemmaId: null,
    resolvedDilemmas: new Set(),
    scanPulses: [],
    echoRipples: [],
    particles: [],
    surface: null,
    voyageNodes: [{ x: home.x, y: home.y, name: home.name, day: 1, kind: 'home' }],
    banner: null,
    log: [
      {
        day: 1,
        kind: 'scan',
        headline: 'Departed Apsis Relay',
        sub: '60 days before Sol-IX corona swallows the basin.',
        gain: 'START',
      },
    ],
  };
}

/**
 * 构建真实游戏引擎运行至 4 个核心高潮帧的确定性状态（供 ?shot= 实机渲染验证）
 */
function applyDeterministicScenario(shotName, seed) {
  state = createFreshGameState(seed);
  state.started = true;
  document.getElementById('title-overlay').classList.add('hidden');

  const home = state.worlds.find((w) => w.isHome);
  const pyros = state.worlds.find((w) => w.id === 'pyros');
  const cinder = state.worlds.find((w) => w.id === 'cinder-7');
  const ochre = state.worlds.find((w) => w.id === 'ochre-7');
  const vespera = state.worlds.find((w) => w.id === 'vespera-4');
  const comet = state.worlds.find((w) => w.id === 'comet-boreal');
  const verdigris = state.worlds.find((w) => w.id === 'verdigris');
  const halcyon = state.worlds.find((w) => w.id === 'halcyon-ice');
  const umbral = state.worlds.find((w) => w.id === 'umbral-9');

  if (shotName === 'orbit') {
    state.day = 24;
    syncWorldPositions(state.worlds, state.beacons, state.day);

    verdigris.surveyed = true;
    cinder.surveyed = true;
    vespera.surveyed = true;
    state.beacons[0].pinged = true;
    state.beacons[1].pinged = true;
    state.unlocks.heatShield = true;
    state.unlocks.slingshotCap = false;
    state.data = 2730;

    // 精调 2.5D 全景星位，让恒星 SOL-IX、APSIS 母站、PYROS、OCHRE、CINDER-7、COMET BOREAL、VESPERA-IV 与信标全部零重叠
    home.x = -410; home.y = 140;
    pyros.x = -620; pyros.y = -470;
    ochre.x = 360; ochre.y = -270;
    cinder.x = -960; cinder.y = 320;
    verdigris.x = -930; verdigris.y = 890;
    vespera.x = 290; vespera.y = 890;
    comet.x = 970; comet.y = 110;
    state.beacons[0].x = 960; state.beacons[0].y = 820;
    state.beacons[1].x = -760; state.beacons[1].y = -980;
    state.beacons[2].x = 890; state.beacons[2].y = -620;

    // 飞船在前景巨星 VESPERA-IV 左侧划出华丽借力冲刺弧，正朝 COMET BOREAL 掠尾补油解决燃料缺口！
    state.ship.x = -210;
    state.ship.y = 950;
    state.ship.vx = 225;
    state.ship.vy = -52;
    state.ship.angle = -0.14;
    state.ship.fuel = 18; // 制造真实 SHORTFALL -4 FUEL 战略张力！
    state.ship.hull = 88;
    state.ship.heat = 42;
    state.ship.thrusting = true;
    state.ship.slingshotActive = true;
    state.selectedWorldId = 'comet-boreal';

    // 弯曲的 2.5D 引力借力惯性尾迹点阵
    state.ship.trail = [];
    for (let i = 26; i >= 0; i--) {
      const t = i / 26;
      state.ship.trail.push({
        x: state.ship.x - t * 620,
        y: state.ship.y + Math.sin(t * 2.1) * 95 + t * 55,
        sling: i < 16,
      });
    }

    // 推进尾焰粒子
    for (let i = 0; i < 18; i++) {
      state.particles.push({
        x: state.ship.x - 42 - i * 11,
        y: state.ship.y + ((i % 5) - 2) * 5,
        vx: 0,
        vy: 0,
        life: 0.7 - i * 0.032,
        maxLife: 0.75,
        color: i % 2 === 0 ? '#ffd87a' : '#7cf2f7',
        size: 3.4 - i * 0.12,
      });
    }

    // 2.5D 椭圆脉冲扫描波掠过前景巨星与冰彗星
    state.scanPulses.push({
      x: vespera.x - 160,
      y: vespera.y + 40,
      radius: 760,
      maxRadius: 1120,
      speed: 0,
      hits: new Set(),
    });
    state.echoRipples.push({
      x: comet.x,
      y: comet.y,
      radius: 115,
      maxRadius: 240,
      color: '#58e1e8',
      alpha: 0.85,
    });

    // 镜头对准整个星系全景黄金构图
    state.camera.x = 65;
    state.camera.y = 260;
    state.camera.zoom = 0.82;
    state.camera.rot = -0.06;
    state.camera.tilt = 0.50;

    state.banner = null; // 封面大图不挡恒星与星系，由右侧 FORECAST + LOG + 世界标牌完整表达
    state.log = [
      { day: 24, kind: 'unlock', headline: 'Gravity Slingshot Engaged (+164 m/s)', sub: 'Saved 16 fuel skimming Vespera-IV amber rings.', gain: '-16 FUEL' },
      { day: 22, kind: 'scan', headline: 'HEAT SHIELD LV.2 Installed', sub: 'Cryo-Vane Lattice fitted · Pyros-I now reachable.', gain: 'ROUTE+' },
      { day: 18, kind: 'rover', headline: 'MULE-IV Drilled Cinder-7 Nightside', sub: 'Twilight Cairn & Relay Obelisk cores banked.', gain: '+520' },
      { day: 12, kind: 'scan', headline: 'Comet Boreal Ice Tail Located', sub: 'Skim anti-solar plume for +34 fuel to erase shortfall.', gain: '+34 FUEL' },
    ];
  } else if (shotName === 'dilemma') {
    state.day = 31;
    syncWorldPositions(state.worlds, state.beacons, state.day);
    state.unlocks.heatShield = true;
    state.data = 3140;
    verdigris.surveyed = true;
    cinder.surveyed = true;
    vespera.surveyed = true;
    comet.surveyed = true;
    state.beacons[0].pinged = true;
    state.beacons[1].pinged = true;

    // 2.5D 外环清晰构图：飞船悬停在 VESPER BEACON 旁，四周 COMET BOREAL、UMBRAL-IX、VESPERA-IV 零碰触错落分布
    home.x = -520; home.y = 320;
    pyros.x = -680; pyros.y = -620;
    ochre.x = 240; ochre.y = -660;
    cinder.x = -1250; cinder.y = 520;
    verdigris.x = -1120; verdigris.y = 1080;
    vespera.x = -460; vespera.y = -40;
    comet.x = 290; comet.y = -320;
    state.beacons[0].x = -960; state.beacons[0].y = -980;
    state.beacons[1].x = 1280; state.beacons[1].y = 760;
    state.beacons[2].x = 640; state.beacons[2].y = 110;
    umbral.discovered = true;
    umbral.x = 980; umbral.y = -340;

    state.ship.x = 380;
    state.ship.y = 120;
    state.ship.vx = 68;
    state.ship.vy = -12;
    state.ship.angle = -0.15;
    state.ship.fuel = 20;
    state.ship.hull = 84;
    state.ship.heat = 31;
    state.ship.thrusting = false;
    state.selectedWorldId = 'umbral-9';

    state.ship.trail = [];
    for (let i = 18; i >= 0; i--) {
      state.ship.trail.push({
        x: state.ship.x - i * 32,
        y: state.ship.y + i * 7,
        sling: false,
      });
    }

    state.echoRipples.push({
      x: state.beacons[2].x,
      y: state.beacons[2].y,
      radius: 165,
      maxRadius: 260,
      color: '#ffd166',
      alpha: 0.9,
    });
    state.echoRipples.push({
      x: umbral.x,
      y: umbral.y,
      radius: 130,
      maxRadius: 230,
      color: '#b388ff',
      alpha: 0.85,
    });

    // 相机抬高聚焦于上方星域，把下半画面优雅留给分支发现二选一抉择弹窗
    state.camera.x = 360;
    state.camera.y = 320;
    state.camera.zoom = 1.05;
    state.camera.rot = -0.04;
    state.camera.tilt = 0.48;

    openDiscoveryDilemma(state, 'vesper-phase-relay');

    state.log = [
      { day: 31, kind: 'unlock', headline: 'Vesper Beacon Phase Relay Docked', sub: 'Decision pending: Slingshot Cap OR Belt III Vault.', gain: 'CHOICE' },
      { day: 28, kind: 'scan', headline: 'Comet Boreal Plume Skimmed', sub: 'Harvested +34 cryo-fuel from anti-solar ion tail.', gain: '+490' },
      { day: 24, kind: 'scan', headline: 'Vespera-IV Ring Slingshot', sub: 'Saved 16 fuel grazing amber gravity well.', gain: '+480' },
      { day: 18, kind: 'rover', headline: 'Cinder-7 Terminator Cores Logged', sub: 'MULE-IV returned safely from nightside ice.', gain: '+520' },
    ];
  } else if (shotName === 'surface') {
    state.day = 29;
    syncWorldPositions(state.worlds, state.beacons, state.day);
    state.unlocks.heatShield = true;
    state.unlocks.coronaGate = true;
    state.data = 2860;
    state.beacons[0].pinged = true;
    state.beacons[1].pinged = true;
    verdigris.surveyed = true;
    vespera.surveyed = true;
    cinder.surveyed = true;

    state.mode = 'surface';
    state.surface = createSurfaceSession(cinder, seed);
    cinder.surfaceSites[1].sampled = true;
    cinder.surfaceSites[2].sampled = false;

    const rover = state.surface.rover;
    rover.x = 0.59;
    rover.y = 0.51;
    rover.angle = 0.08;
    rover.battery = 62;
    rover.heat = 28;
    rover.hull = 94;
    rover.drillingSiteId = 'cinder-3';
    rover.drillProgress = 0.82;
    rover.tracks = [
      { x: 0.48, y: 0.66 },
      { x: 0.49, y: 0.52 },
      { x: 0.50, y: 0.36 },
      { x: 0.54, y: 0.45 },
      { x: 0.59, y: 0.51 },
    ];
    state.surface.pulseWave = { r: 190, alpha: 0.64 };

    announceDiscovery(
      state,
      'NIGHTSIDE RELIC DRILLING · ROUTE REWRITTEN',
      ROUTE_UNLOCKS.coronaGate.title,
      ROUTE_UNLOCKS.coronaGate.effect
    );

    state.log = [
      { day: 29, kind: 'unlock', headline: 'CORONA RETURN GATE ACTIVATED', sub: 'Express slingshot corridor straight to Apsis Relay.', gain: '-38 FUEL' },
      { day: 29, kind: 'rover', headline: 'Drilling Solar Relay Obelisk', sub: 'Nightside glacier ×2.5 relic · battery draining.', gain: '+520' },
      { day: 28, kind: 'rover', headline: 'Sampled Twilight Cairn', sub: 'Safe thermal corridor checkpoint completed.', gain: '+350' },
      { day: 24, kind: 'unlock', headline: 'HEAT SHIELD LV.2 UNLOCKED', sub: 'Vespera ring cryo-vanes fitted to hull.', gain: 'ROUTE+' },
    ];
  } else if (shotName === 'atlas') {
    state.day = 52;
    syncWorldPositions(state.worlds, state.beacons, state.day);
    state.mode = 'atlas';
    state.expeditionComplete = true;
    state.dilemmasResolvedCount = 3;
    state.unlocks.heatShield = true;
    state.unlocks.slingshotCap = true;
    state.unlocks.deepEcho = true;
    state.unlocks.coronaGate = true;
    umbral.discovered = true;
    for (const w of state.worlds) w.surveyed = true;
    for (const b of state.beacons) b.pinged = true;
    state.data = 5840;
    state.ship.fuel = 120;
    state.ship.hull = 100;
    state.ship.heat = 16;

    state.voyageNodes = [
      { x: home.x, y: home.y, name: home.name, day: 1, kind: 'home' },
      { x: verdigris.x, y: verdigris.y, name: verdigris.name, day: 9, kind: 'orbit' },
      { x: cinder.x, y: cinder.y, name: cinder.name, day: 16, kind: 'rover' },
      { x: vespera.x, y: vespera.y, name: vespera.name, day: 24, kind: 'orbit' },
      { x: comet.x, y: comet.y, name: comet.name, day: 28, kind: 'orbit' },
      { x: ochre.x, y: ochre.y, name: ochre.name, day: 34, kind: 'orbit' },
      { x: pyros.x, y: pyros.y, name: pyros.name, day: 39, kind: 'orbit' },
      { x: halcyon.x, y: halcyon.y, name: halcyon.name, day: 44, kind: 'rover' },
      { x: umbral.x, y: umbral.y, name: umbral.name, day: 49, kind: 'rover' },
      { x: home.x, y: home.y, name: home.name, day: 52, kind: 'home' },
    ];
  }
}

/** 切换降落行星地表或从地表升空返回轨道 */
function toggleLanding() {
  if (state.mode === 'surface') {
    state.mode = 'orbit';
    state.surface = null;
    announceDiscovery(state, 'ORBITAL LIFT-OFF', 'MULE-IV DOCKED IN BAY', 'Surface samples transferred to SV Helios-4');
    return;
  }
  const { world, distance } = findDominantGravityWell(state.ship, state.worlds);
  if (world && world.landable && distance < world.radius + 220) {
    if (world.requiresHeatShield && !state.unlocks.heatShield) {
      announceDiscovery(state, 'LANDING BLOCKED', `${world.name} TOO HOT`, 'Unlock HEAT SHIELD LV.2 at Vespera-IV rings first');
      return;
    }
    state.mode = 'surface';
    state.surface = createSurfaceSession(world, state.seed);
    appendExpeditionLog(state, {
      kind: 'rover',
      headline: `Touchdown on ${world.name}`,
      sub: 'MULE-IV deployed along terminator ridge.',
      gain: 'ROVER',
    });
    announceDiscovery(state, 'PLANETFALL COMPLETE', `${world.name} TERMINATOR RIDGE`, 'Drive left for solar charge (+Heat) · Drive right for ×2.5 nightside relics');
  } else {
    // 方便快捷试玩：若不在行星近轨，自动着陆最近的可着陆潮汐锁星 Cinder-7
    const fallback = state.worlds.find((w) => w.id === 'cinder-7');
    if (fallback) {
      state.mode = 'surface';
      state.surface = createSurfaceSession(fallback, state.seed);
    }
  }
}

/** 同步顶部 HUD、右侧返航缺口预警卡、发现日志与分支抉择弹窗 */
function syncHudDom(routeComp, forecast) {
  shell.className = `mode-${state.mode}`;

  const isSurface = state.mode === 'surface' && state.surface;
  const fuelVal = isSurface ? Math.round(state.surface.rover.battery) : Math.round(state.ship.fuel);
  const fuelMax = isSurface ? 100 : SECTOR_CONFIG.maxFuel;
  const hullVal = isSurface ? Math.round(state.surface.rover.hull) : Math.round(state.ship.hull);
  const heatVal = isSurface ? Math.round(state.surface.rover.heat) : Math.round(state.ship.heat);

  document.getElementById('vessel-subtitle').textContent = isSurface
    ? `${SECTOR_CONFIG.roverName} ROVER · ${state.surface.world.name}`
    : `${SECTOR_CONFIG.shipName} · ${SECTOR_CONFIG.basinName}`;
  document.getElementById('lbl-fuel').textContent = isSurface ? 'BATTERY' : 'FUEL';
  document.getElementById('val-fuel').textContent = isSurface ? `${fuelVal}%` : `${fuelVal} / ${fuelMax}`;
  document.getElementById('bar-fuel').style.width = `${Math.max(0, Math.min(100, (fuelVal / fuelMax) * 100))}%`;

  document.getElementById('val-hull').textContent = `${hullVal}%`;
  document.getElementById('bar-hull').style.width = `${Math.max(0, Math.min(100, hullVal))}%`;

  document.getElementById('val-heat').textContent = `${heatVal}°`;
  document.getElementById('bar-heat').style.width = `${Math.max(0, Math.min(100, heatVal))}%`;

  document.getElementById('val-day').textContent = `DAY ${Math.round(state.day)} / ${SECTOR_CONFIG.totalDays}`;
  document.getElementById('bar-day').style.width = `${Math.max(0, Math.min(100, (state.day / SECTOR_CONFIG.totalDays) * 100))}%`;

  document.getElementById('val-data').textContent = state.data.toLocaleString();
  const pinged = state.beacons.filter((b) => b.pinged).length;
  document.getElementById('val-beacons').textContent = `${pinged} / ${state.beacons.length}`;
  const surveyed = state.worlds.filter((w) => !w.isHome && w.surveyed).length;
  const totalW = state.worlds.filter((w) => !w.isHome).length;
  document.getElementById('val-worlds').textContent = `${surveyed} / ${totalW}`;

  // 右上：返航燃料缺口与日冕预警卡（或地表热电平衡）
  const fTitle = document.getElementById('forecast-title');
  const fBadge = document.getElementById('forecast-badge');
  const fAlert = document.getElementById('forecast-alert');

  if (isSurface) {
    const zone = classifyTerminatorZone(state.surface.rover.x);
    fTitle.textContent = 'TERMINATOR THERMAL BALANCE';
    fBadge.textContent = zone.toUpperCase();
    fBadge.className = `panel-badge ${zone === 'dayside' ? 'badge-danger' : 'badge-safe'}`;
    fAlert.textContent = zone === 'nightside'
      ? 'NIGHTSIDE GLACIER — BATTERY DRAINING · ×2.5 RELICS'
      : zone === 'dayside'
        ? 'DAYSIDE LAVA — +9.5%/s SOLAR · HULL OVERHEATING'
        : 'TERMINATOR RIDGE — SAFE THERMAL CORRIDOR';
    fAlert.className = `alert-strip ${zone === 'dayside' ? 'alert-danger' : 'alert-safe'}`;
    document.getElementById('lbl-mini-1').textContent = 'ROVER BATTERY';
    document.getElementById('lbl-mini-2').textContent = 'HULL THERMAL';
    document.getElementById('lbl-mini-3').textContent = 'RELIC YIELD';
    document.getElementById('lbl-mini-4').textContent = 'ACTIVE UNLOCKS';
    document.getElementById('val-need-home').textContent = `${Math.round(state.surface.rover.battery)}% BAT`;
    document.getElementById('val-corona-eta').textContent = `${Math.round(state.surface.rover.heat)}° HULL`;
    document.getElementById('val-sling-gain').textContent = '×2.5 NIGHT';
    document.getElementById('val-unlock-count').textContent = `${Object.values(state.unlocks).filter(Boolean).length} / 4 FIT`;
  } else if (forecast) {
    fTitle.textContent = 'RETURN & CORONA FORECAST';
    const hasShortfall = forecast.shortfall > 0;
    fBadge.textContent = hasShortfall ? 'SHORTFALL' : 'HOME SAFE';
    fBadge.className = `panel-badge ${hasShortfall ? 'badge-danger' : 'badge-safe'}`;
    fAlert.textContent = hasShortfall
      ? `SHORTFALL -${forecast.shortfall} FUEL — SKIM COMET OR SLINGSHOT`
      : `RESERVE +${Math.max(0, Math.round(state.ship.fuel) - forecast.needHome)} FUEL ABOVE RETURN LINE`;
    fAlert.className = `alert-strip ${hasShortfall ? 'alert-danger' : 'alert-safe'}`;
    document.getElementById('lbl-mini-1').textContent = 'NEED HOME';
    document.getElementById('lbl-mini-2').textContent = 'CORONA → BELT II';
    document.getElementById('lbl-mini-3').textContent = 'SLINGSHOT GAIN';
    document.getElementById('lbl-mini-4').textContent = 'ACTIVE UNLOCKS';
    document.getElementById('val-need-home').textContent = `${forecast.needHome} FUEL`;
    document.getElementById('val-corona-eta').textContent = `${forecast.coronaDaysToBelt} DAYS`;
    document.getElementById('val-sling-gain').textContent = routeComp
      ? `+164 m/s · -${routeComp.savedFuel}F`
      : '+164 m/s';
    document.getElementById('val-unlock-count').textContent = `${Object.values(state.unlocks).filter(Boolean).length} / 4 FIT`;
  }

  // 发现横幅
  const bannerEl = document.getElementById('discovery-banner');
  if (state.banner && state.banner.timer > 0 && !state.activeDilemma) {
    bannerEl.classList.remove('hidden');
    document.getElementById('banner-eyebrow').textContent = state.banner.eyebrow;
    document.getElementById('banner-title').textContent = state.banner.title;
    document.getElementById('banner-effect').textContent = state.banner.effect;
  } else {
    bannerEl.classList.add('hidden');
  }

  // 分支发现二选一弹窗
  const dModal = document.getElementById('dilemma-modal');
  if (state.activeDilemma) {
    const d = state.activeDilemma;
    dModal.classList.remove('hidden');
    document.getElementById('dilemma-eyebrow').textContent = d.eyebrow;
    document.getElementById('dilemma-title').textContent = d.title;
    document.getElementById('dilemma-body').textContent = d.body;

    document.getElementById('choice-a-tag').textContent = d.optionA.tag;
    document.getElementById('choice-a-title').textContent = d.optionA.title;
    document.getElementById('choice-a-desc').textContent = d.optionA.desc;
    document.getElementById('choice-a-pills').innerHTML = d.optionA.pills
      .map((p) => `<span class="choice-pill">${p}</span>`)
      .join('');

    document.getElementById('choice-b-tag').textContent = d.optionB.tag;
    document.getElementById('choice-b-title').textContent = d.optionB.title;
    document.getElementById('choice-b-desc').textContent = d.optionB.desc;
    document.getElementById('choice-b-pills').innerHTML = d.optionB.pills
      .map((p) => `<span class="choice-pill">${p}</span>`)
      .join('');
  } else {
    dModal.classList.add('hidden');
  }

  // 右侧发现日志
  document.getElementById('log-count').textContent = `${state.log.length} ENTRIES`;
  document.getElementById('discovery-log').innerHTML = state.log
    .slice(0, 4)
    .map(
      (item) => `
      <li class="log-item kind-${item.kind}">
        <div class="log-line-top">
          <span class="log-day">DAY ${String(item.day).padStart(2, '0')}</span>
          <span class="log-gain">${item.gain}</span>
        </div>
        <div class="log-headline">${item.headline}</div>
        <div class="log-sub">${item.sub}</div>
      </li>`
    )
    .join('');

  // 解锁芯片条
  document.getElementById('unlock-chips').innerHTML = Object.values(ROUTE_UNLOCKS)
    .map((u) => {
      const ok = Boolean(state.unlocks[u.id]);
      return `<span class="unlock-chip ${ok ? '' : 'locked'}">${ok ? '✓' : '○'} ${u.shortLabel}</span>`;
    })
    .join('');

  // 底部键盘操作提示
  const controls = document.getElementById('controls-strip');
  controls.innerHTML = state.activeDilemma
    ? `<kbd>1</kbd> Option A <kbd>2</kbd> Option B · Click either card to commit your route change`
    : isSurface
      ? `<kbd>W/S</kbd> Drive <kbd>A/D</kbd> Steer <kbd>E</kbd> Drill <kbd>SPACE</kbd> Ping <kbd>L</kbd> Lift Off <kbd>G</kbd> Atlas`
      : `<kbd>W</kbd> Thrust <kbd>A/D</kbd> Turn <kbd>S</kbd> Brake <kbd>SPACE</kbd> Scan <kbd>ENTER</kbd> Slingshot <kbd>L</kbd> Land <kbd>Click</kbd> World`;
  document.getElementById('btn-land').textContent = isSurface ? 'L · LIFT OFF' : 'L · LAND ROVER';
}

/** 绑定键盘、鼠标和命令按钮交互 */
function bindInteractions() {
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if (!state.started && (k === 'enter' || k === ' ')) {
      state.started = true;
      document.getElementById('title-overlay').classList.add('hidden');
      audio.playEchoPing();
      return;
    }
    if (state.activeDilemma && (k === '1' || k === '2')) {
      resolveDiscoveryDilemma(state, k, audio);
      return;
    }
    if (k === 'w' || k === 'arrowup') input.up = true;
    if (k === 's' || k === 'arrowdown') input.down = true;
    if (k === 'a' || k === 'arrowleft') input.left = true;
    if (k === 'd' || k === 'arrowright') input.right = true;
    if (k === 'shift') input.shift = true;
    if (k === 'e') {
      input.action = true;
      if (state.mode === 'orbit') {
        const { world, distance } = findDominantGravityWell(state.ship, state.worlds);
        if (world && !world.isHome && distance < world.radius + 200) {
          surveyWorldInOrbit(state, world, audio);
        }
      } else if (state.mode === 'surface' && state.surface) {
        audio.playDrillPulse();
      }
    }
    if (k === ' ') {
      ev.preventDefault();
      if (state.mode === 'orbit') triggerEchoScan(state, audio);
      else if (state.mode === 'surface' && state.surface) {
        state.surface.pulseWave = { r: 22, alpha: 1 };
        audio.playEchoPing();
      }
    }
    if (k === 'enter' && state.mode === 'orbit' && state.selectedWorldId) {
      state.ship.autopilotTargetId = state.selectedWorldId;
      state.ship.autopilotMode = 'slingshot';
    }
    if (k === 'l') toggleLanding();
    if (k === 'f') {
      if (state.activeDilemma) state.activeDilemma = null;
      else openDiscoveryDilemma(state, 'vesper-phase-relay');
    }
    if (k === 'g' || k === 'm') state.mode = state.mode === 'atlas' ? 'orbit' : 'atlas';
    if (k === 'p') state.paused = !state.paused;
    if (k === 'v') audio.toggleMute();
    if (k === 'r') {
      state = createFreshGameState(state.seed + 1);
      state.started = true;
    }
  });

  window.addEventListener('keyup', (ev) => {
    const k = ev.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.up = false;
    if (k === 's' || k === 'arrowdown') input.down = false;
    if (k === 'a' || k === 'arrowleft') input.left = false;
    if (k === 'd' || k === 'arrowright') input.right = false;
    if (k === 'shift') input.shift = false;
    if (k === 'e') input.action = false;
  });

  canvas.addEventListener('click', (ev) => {
    if (state.activeDilemma) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;

    if (state.mode === 'surface' && state.surface) {
      const playW = window.innerWidth - 334;
      if (mx < playW) {
        state.surface.rover.autoTarget = { x: mx / playW, y: my / window.innerHeight };
      }
      return;
    }

    if (state.mode === 'orbit') {
      const view = buildOrreryView(window.innerWidth, window.innerHeight, state);
      for (const w of state.worlds) {
        if (w.hiddenUntilDeepEcho && !w.discovered) continue;
        const p = projectOrreryPoint(w.x, w.y, 0, view);
        if (Math.hypot(mx - p.sx, my - p.sy) < 55) {
          state.selectedWorldId = w.id;
          state.ship.autopilotTargetId = w.id;
          state.ship.autopilotMode = 'slingshot';
          return;
        }
      }
    }
  });

  canvas.addEventListener('wheel', (ev) => {
    if (state.mode !== 'orbit') return;
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 0.92 : 1.09;
    state.camera.zoom = Math.max(0.55, Math.min(1.45, state.camera.zoom * factor));
  }, { passive: false });

  document.getElementById('btn-launch').addEventListener('click', () => {
    state.started = true;
    document.getElementById('title-overlay').classList.add('hidden');
    audio.playEchoPing();
  });
  document.getElementById('btn-choice-a').addEventListener('click', () => resolveDiscoveryDilemma(state, '1', audio));
  document.getElementById('btn-choice-b').addEventListener('click', () => resolveDiscoveryDilemma(state, '2', audio));
  document.getElementById('btn-scan').addEventListener('click', () => {
    if (state.mode === 'orbit') triggerEchoScan(state, audio);
    else if (state.mode === 'surface' && state.surface) {
      state.surface.pulseWave = { r: 22, alpha: 1 };
      audio.playEchoPing();
    }
  });
  document.getElementById('btn-land').addEventListener('click', toggleLanding);
  document.getElementById('btn-choice').addEventListener('click', () => {
    if (state.activeDilemma) state.activeDilemma = null;
    else openDiscoveryDilemma(state, 'vesper-phase-relay');
  });
  document.getElementById('btn-atlas').addEventListener('click', () => {
    state.mode = state.mode === 'atlas' ? 'orbit' : 'atlas';
  });
  document.getElementById('btn-mute').addEventListener('click', () => {
    const muted = audio.toggleMute();
    document.getElementById('btn-mute').textContent = muted ? 'V · MUTED' : 'V · AUDIO';
  });
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderFrame(routeComp, forecast) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (state.mode === 'orbit') {
    renderSpaceViewport(ctx, w, h, state, routeComp, forecast);
  } else if (state.mode === 'surface') {
    renderSurfaceViewport(ctx, w, h, state);
  } else {
    renderVoyageAtlasViewport(ctx, w, h, state);
  }
  syncHudDom(routeComp, forecast);
}

function gameLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const params = new URLSearchParams(window.location.search);
  const isShotMode = params.has('shot');

  if (state.started && !state.paused && !state.activeDilemma && !isShotMode) {
    syncWorldPositions(state.worlds, state.beacons, state.day);
    if (state.mode === 'orbit') {
      stepOrbitalPhysics(state, input, dt);
      stepScanPulses(state, dt, audio);
      if (state.pendingDilemmaId) {
        openDiscoveryDilemma(state, state.pendingDilemmaId);
        state.pendingDilemmaId = null;
      }
      state.camera.x += (state.ship.x * 0.35 - state.camera.x) * Math.min(1, 2.5 * dt);
      state.camera.y += (state.ship.y * 0.35 - state.camera.y) * Math.min(1, 2.5 * dt);
    } else if (state.mode === 'surface') {
      stepSurfaceRover(state, input, dt, audio);
    }
    if (state.banner && state.banner.timer > 0) {
      state.banner.timer = Math.max(0, state.banner.timer - dt);
    }
  }

  const targetWorld = state.worlds.find((w) => w.id === state.selectedWorldId) || state.worlds[4];
  const dominant = findDominantGravityWell(state.ship, state.worlds);
  const routeComp = computeRouteComparison(state.ship, targetWorld, dominant.world, state.unlocks);
  const forecast = computeReturnForecast(state);
  renderFrame(routeComp, forecast);

  if (!isShotMode) {
    requestAnimationFrame(gameLoop);
  }
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);
bindInteractions();

const urlParams = new URLSearchParams(window.location.search);
const shotParam = urlParams.get('shot');
const seedParam = Number(urlParams.get('seed') ?? 7) || 7;

if (shotParam) {
  applyDeterministicScenario(shotParam, seedParam);
  const targetWorld = state.worlds.find((w) => w.id === state.selectedWorldId) || state.worlds[4];
  const dominant = findDominantGravityWell(state.ship, state.worlds);
  const routeComp = computeRouteComparison(state.ship, targetWorld, dominant.world, state.unlocks);
  const forecast = computeReturnForecast(state);
  renderFrame(routeComp, forecast);
  window.__HELIOGRAPH_READY__ = true;
} else {
  document.getElementById('title-overlay').classList.remove('hidden');
  requestAnimationFrame(gameLoop);
}
