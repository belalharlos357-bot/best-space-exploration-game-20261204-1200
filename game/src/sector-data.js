// HELIOGRAPH V2 — 星系天体目录（含冰彗星、小行星碎石带、3星域深度倍率与确定性 PRNG）

export const SECTOR_CONFIG = {
  starName: 'SOL-IX',
  basinName: 'ORRERY BASIN',
  shipName: 'SV HELIOS-4',
  roverName: 'MULE-IV',
  totalDays: 60,
  maxFuel: 120,
  maxHull: 100,
  maxHeat: 100,
  coronaStartRadius: 340,
  coronaEndRadius: 2150,
  targetDataGoal: 4200,
};

/** 确定性 32 位伪随机发生器，保证相同种子下像素级一致 */
export function createSeededRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 关键发现触发的全局路线/能力解锁定义 */
export const ROUTE_UNLOCKS = {
  heatShield: {
    id: 'heatShield',
    shortLabel: 'HEAT SHIELD LV.2',
    title: 'CRYO-VANE LATTICE · VESPERA RINGS',
    effect: 'HALVES CORONA HEAT — INNER WORLD PYROS-I (×2.5) NOW REACHABLE',
    summary: 'Halves solar corona heat & lets SV Helios-4 skim Pyros-I for ×2.5 finds.',
  },
  slingshotCap: {
    id: 'slingshotCap',
    shortLabel: 'SLINGSHOT CAPACITOR',
    title: 'SUNDIAL BUOY-3 · PHASE CAPACITOR',
    effect: '-30% GRAVITY-WELL BURN COST + RECOVERED +18 FUEL RESERVES',
    summary: 'Cuts thrust burn by 30% inside every gravity well and harvests +18 fuel.',
  },
  deepEcho: {
    id: 'deepEcho',
    shortLabel: 'DEEP ECHO LENS',
    title: 'UMBRAL BEARING · DEEP PHASE ARRAY',
    effect: 'REVEALS CLOAKED OUTER SANCTUARY UMBRAL-IX (×3.0 DATA)',
    summary: 'Doubles echo scan range and reveals cloaked Belt-III outer anomalies.',
  },
  coronaGate: {
    id: 'coronaGate',
    shortLabel: 'CORONA RETURN GATE',
    title: 'SOLAR RELAY CORE · CINDER-7 NIGHTSIDE',
    effect: 'EXPRESS RETURN CORRIDOR TO APSIS DOCK SAVES 38 FUEL (+520 DATA)',
    summary: 'Opens a low-fuel slingshot corridor straight home to Apsis Observatory.',
  },
};

/** 9 处性格迥异的星体、冰彗星与黄铜母站（覆盖内环、中环碎石带、外环深渊 3 大星域） */
export function createInitialWorlds() {
  return [
    {
      id: 'apsis-dock',
      name: 'APSIS RELAY',
      kind: 'station',
      belt: 'BELT I · HOME GATE',
      subtitle: 'Home Brass Ring · Refuel & File Atlas',
      orbitRadius: 720,
      angle: 1.92,
      radius: 46,
      gravityRadius: 170,
      gravityStrength: 0,
      palette: ['#e9c46a', '#2c3e50', '#58e1e8'],
      hasRings: false,
      landable: false,
      isHome: true,
      discovered: true,
      surveyed: true,
      hiddenUntilDeepEcho: false,
      heatTier: 0,
      rewardMultiplier: 1.0,
      orbitFind: {
        title: 'Charter Filed at Apsis Relay',
        detail: 'Fuel topped up, hull patched, survey telemetry banked.',
        data: 0,
      },
      surfaceSites: [],
    },
    {
      id: 'pyros',
      name: 'PYROS-I',
      kind: 'volcanic',
      belt: 'BELT I · ×2.5',
      subtitle: 'Scorched Corona World · ×2.5 Finds',
      orbitRadius: 560,
      angle: -2.42,
      radius: 52,
      gravityRadius: 220,
      gravityStrength: 9600,
      palette: ['#ff6b35', '#7a1c1c', '#ffd166'],
      hasRings: false,
      landable: true,
      requiresHeatShield: true,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 3,
      rewardMultiplier: 2.5,
      orbitFind: {
        title: 'Helio-Glass Fumaroles',
        detail: 'Solar winds melt iron spires into singing obsidian arches.',
        data: 540,
      },
      surfaceSites: [
        { id: 'pyros-1', name: 'Basalt Choir Vent', zone: 'dayside', x: 0.25, y: 0.40, data: 340, sampled: false },
        { id: 'pyros-2', name: 'Terminator Glass Arch', zone: 'terminator', x: 0.50, y: 0.62, data: 460, sampled: false },
        { id: 'pyros-3', name: 'Ash-Vault Prism', zone: 'nightside', x: 0.68, y: 0.46, data: 620, sampled: false },
      ],
    },
    {
      id: 'cinder-7',
      name: 'CINDER-7',
      kind: 'tidal',
      belt: 'BELT II · ×1.8',
      subtitle: 'Tidally Locked · Terminator Rover World',
      orbitRadius: 940,
      angle: 2.74,
      radius: 62,
      gravityRadius: 255,
      gravityStrength: 12200,
      palette: ['#e76f51', '#2c4a6e', '#58e1e8'],
      hasRings: false,
      landable: true,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 2,
      rewardMultiplier: 1.8,
      orbitFind: {
        title: 'Permanent Twilight Canyon',
        detail: 'Half molten magma, half blue glacier — ancient relay pings from the ice.',
        data: 360,
      },
      surfaceSites: [
        { id: 'cinder-1', name: 'Magma Sluice', zone: 'dayside', x: 0.21, y: 0.56, data: 260, sampled: false },
        { id: 'cinder-2', name: 'Twilight Cairn', zone: 'terminator', x: 0.49, y: 0.35, data: 350, sampled: false },
        {
          id: 'cinder-3',
          name: 'Solar Relay Obelisk',
          zone: 'nightside',
          x: 0.66,
          y: 0.52,
          data: 520,
          unlockId: 'coronaGate',
          sampled: false,
        },
      ],
    },
    {
      id: 'ochre-7',
      name: 'OCHRE-VII',
      kind: 'volcanic',
      belt: 'BELT II · ×2.0',
      subtitle: 'Iron Canyon Dwarf · Magnetic Storms',
      orbitRadius: 960,
      angle: -0.58,
      radius: 54,
      gravityRadius: 210,
      gravityStrength: 8900,
      palette: ['#c86b3c', '#51241a', '#f7b267'],
      hasRings: false,
      landable: true,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 1,
      rewardMultiplier: 2.0,
      orbitFind: {
        title: 'Magnetite Spire Fault',
        detail: 'Canyon iron walls deflect solar flares into emerald arcs.',
        data: 390,
      },
      surfaceSites: [
        { id: 'ochre-1', name: 'Rust Caldera', zone: 'dayside', x: 0.24, y: 0.44, data: 250, sampled: false },
        { id: 'ochre-2', name: 'Iron Meridian', zone: 'terminator', x: 0.50, y: 0.58, data: 340, sampled: false },
        { id: 'ochre-3', name: 'Silent Compass Vault', zone: 'nightside', x: 0.67, y: 0.42, data: 480, sampled: false },
      ],
    },
    {
      id: 'vespera-4',
      name: 'VESPERA-IV',
      kind: 'gas-giant',
      belt: 'BELT II · SLINGSHOT HUB',
      subtitle: 'Ringed Amber Giant · Fuel Skim + Slingshot',
      orbitRadius: 1220,
      angle: 0.72,
      radius: 108,
      gravityRadius: 365,
      gravityStrength: 23000,
      palette: ['#d99b52', '#7a3f24', '#f7dfa4'],
      hasRings: true,
      ringTilt: -0.14,
      landable: false,
      fuelSkimYield: 32,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 1,
      rewardMultiplier: 1.5,
      orbitFind: {
        title: 'Cryo-Vane Lattice',
        detail: 'Supercooled crystal vanes drifting inside the inner amber ring.',
        data: 480,
        unlockId: 'heatShield',
      },
      surfaceSites: [],
    },
    {
      id: 'comet-boreal',
      name: 'COMET BOREAL',
      kind: 'comet',
      belt: 'ICE +34 FUEL',
      subtitle: 'Active Cryo-Comet · Skim Tail for Fuel',
      orbitRadius: 1410,
      angle: -0.04,
      radius: 42,
      gravityRadius: 175,
      gravityStrength: 4200,
      palette: ['#8cf2ff', '#1c4f73', '#ffffff'],
      hasRings: false,
      landable: false,
      fuelSkimYield: 34,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 0,
      rewardMultiplier: 1.7,
      orbitFind: {
        title: 'Anti-Solar Ion Plume',
        detail: 'Fresh water-ice tail refills 34t cryo-fuel on a grazing pass.',
        data: 490,
      },
      surfaceSites: [],
    },
    {
      id: 'verdigris',
      name: 'VERDIGRIS-II',
      kind: 'verdant',
      belt: 'BELT II · ×1.4',
      subtitle: 'Bioluminescent Canopy · Landable',
      orbitRadius: 1360,
      angle: 2.15,
      radius: 64,
      gravityRadius: 240,
      gravityStrength: 10800,
      palette: ['#2a9d8f', '#184463', '#a8f0c6'],
      hasRings: false,
      landable: true,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 0,
      rewardMultiplier: 1.4,
      orbitFind: {
        title: 'Spore Aurora Bands',
        detail: 'Night-side forests pulse back in exact harmony with ship radar.',
        data: 310,
      },
      surfaceSites: [
        { id: 'verd-1', name: 'Sunlit Canopy Ridge', zone: 'dayside', x: 0.25, y: 0.42, data: 220, sampled: false },
        { id: 'verd-2', name: 'Amber Mycelium Bridge', zone: 'terminator', x: 0.50, y: 0.65, data: 310, sampled: false },
        { id: 'verd-3', name: 'Nocturne Bell Hollow', zone: 'nightside', x: 0.68, y: 0.44, data: 410, sampled: false },
      ],
    },
    {
      id: 'halcyon-ice',
      name: 'HALCYON DRIFT',
      kind: 'ice',
      belt: 'BELT III · ×2.2',
      subtitle: 'Fractured Cryo-Moon · Fuel Ice',
      orbitRadius: 1680,
      angle: -1.62,
      radius: 58,
      gravityRadius: 230,
      gravityStrength: 9400,
      palette: ['#72d5e8', '#1f3b5c', '#e0fbff'],
      hasRings: true,
      ringTilt: 0.22,
      landable: true,
      discovered: true,
      surveyed: false,
      hiddenUntilDeepEcho: false,
      heatTier: 0,
      rewardMultiplier: 2.2,
      orbitFind: {
        title: 'Singing Cryo-Geysers',
        detail: 'Subsurface water plumes freeze into harmonic spears.',
        data: 420,
      },
      surfaceSites: [
        { id: 'halc-1', name: 'Glacial Vent', zone: 'dayside', x: 0.26, y: 0.52, data: 240, sampled: false },
        { id: 'halc-2', name: 'Refraction Fault', zone: 'terminator', x: 0.50, y: 0.40, data: 330, sampled: false },
        { id: 'halc-3', name: 'Sunken Choir Vault', zone: 'nightside', x: 0.68, y: 0.58, data: 450, sampled: false },
      ],
    },
    {
      id: 'umbral-9',
      name: 'UMBRAL-IX',
      kind: 'relic',
      belt: 'BELT III · ×3.0 VAULT',
      subtitle: 'Cloaked Outer Sanctuary · ×3.0 Finds',
      orbitRadius: 1920,
      angle: -0.74,
      radius: 72,
      gravityRadius: 290,
      gravityStrength: 13800,
      palette: ['#7b5ea7', '#1a1438', '#f7d996'],
      hasRings: true,
      ringTilt: -0.28,
      landable: true,
      discovered: false,
      surveyed: false,
      hiddenUntilDeepEcho: true,
      heatTier: 0,
      rewardMultiplier: 3.0,
      orbitFind: {
        title: 'Clockwork Astrolabe Core',
        detail: 'An orbital brass sphere mapping Sol-IX across ten thousand cycles.',
        data: 780,
      },
      surfaceSites: [
        { id: 'umb-1', name: 'Gilded Trench', zone: 'dayside', x: 0.27, y: 0.45, data: 390, sampled: false },
        { id: 'umb-2', name: 'Meridian Sundial', zone: 'terminator', x: 0.50, y: 0.50, data: 540, sampled: false },
        { id: 'umb-3', name: 'Vault of Last Light', zone: 'nightside', x: 0.68, y: 0.48, data: 780, sampled: false },
      ],
    },
  ];
}

/** 3 座漂浮远古日晷信标（触发脉冲扫描回波与分支二选一抉择） */
export function createInitialBeacons() {
  return [
    {
      id: 'buoy-1',
      name: 'SUNDIAL BUOY-1',
      orbitRadius: 1060,
      angle: 1.28,
      pinged: false,
      data: 240,
      dilemmaId: 'buoy-1-core',
      note: 'Inner-rim calibration beacon; holds dormant heat-shield lattice.',
    },
    {
      id: 'buoy-2',
      name: 'SUNDIAL BUOY-2',
      orbitRadius: 1420,
      angle: 2.38,
      pinged: false,
      data: 280,
      dilemmaId: 'buoy-2-relay',
      note: 'Relays faint harmonic bounce from Cinder-7 nightside ice.',
    },
    {
      id: 'buoy-3',
      name: 'VESPER BEACON',
      orbitRadius: 1580,
      angle: -0.46,
      pinged: false,
      data: 520,
      unlockId: 'deepEcho',
      dilemmaId: 'vesper-phase-relay',
      note: 'Ancient brass triangulation lighthouse pointing toward Belt III Vault.',
    },
  ];
}

/** 生成环形小行星碎石带粒子（用于 2.5D 倾斜星系全景渲染） */
export function createDebrisBelt(seed = 7) {
  const rng = createSeededRng(seed * 733);
  const rocks = [];
  for (let i = 0; i < 150; i++) {
    const band = i < 95 ? 1080 + (rng() - 0.5) * 190 : 1540 + (rng() - 0.5) * 210;
    const angle = rng() * Math.PI * 2;
    rocks.push({
      orbitRadius: band,
      angle,
      size: 2.2 + rng() * 5.8,
      z: (rng() - 0.5) * 34,
      shade: 0.45 + rng() * 0.55,
      ice: i >= 95 && rng() > 0.55,
    });
  }
  return rocks;
}

/** 将极坐标轨道换算为世界直角坐标 */
export function syncWorldPositions(worlds, beacons, dayProgress) {
  for (const w of worlds) {
    const angularSpeed = w.isHome ? 0.012 : 0.036 / Math.sqrt(w.orbitRadius / 800);
    const theta = w.angle + dayProgress * angularSpeed * 0.16;
    w.x = Math.cos(theta) * w.orbitRadius;
    w.y = Math.sin(theta) * w.orbitRadius;
  }
  for (const b of beacons) {
    const theta = b.angle + dayProgress * 0.006;
    b.x = Math.cos(theta) * b.orbitRadius;
    b.y = Math.sin(theta) * b.orbitRadius;
  }
}
