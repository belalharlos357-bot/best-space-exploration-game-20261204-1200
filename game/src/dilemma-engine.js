// 分支发现二选一抉择引擎（让每次重要发现直接改写后续航线、油耗或隐藏星域）

import { SECTOR_CONFIG } from './sector-data.js';
import { announceDiscovery, appendExpeditionLog, applyDiscoveryUnlock } from './scan-and-discover.js';

/** 6 场原创分支发现抉择定义 */
export const DISCOVERY_DILEMMAS = {
  'vesper-phase-relay': {
    id: 'vesper-phase-relay',
    eyebrow: 'DISCOVERY LANDED · VESPER BEACON (BELT III)',
    title: 'VESPER BEACON PHASE RELAY',
    body: 'The brass lighthouse still hums on tidal induction — strip its Slingshot Capacitor to save your tanks now, or decode its triangulation bearing to expose the cloaked ×3.0 outer sanctuary.',
    optionA: {
      key: '1',
      title: 'INSTALL SLINGSHOT CAPACITOR',
      tag: 'REFIT · -30% GRAVITY BURN',
      pills: ['+18 FUEL', 'SLINGSHOT CAP', '+320 DATA'],
      desc: 'Cut thrust burn by 30% inside every gravity well and siphon +18 fuel from the relay cells.',
      apply(state) {
        state.ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, state.ship.fuel + 18);
        state.data += 320;
        applyDiscoveryUnlock(state, 'slingshotCap');
      },
    },
    optionB: {
      key: '2',
      title: 'DECODE UMBRAL VAULT BEARING',
      tag: 'REVEAL BELT III · ×3.0 DATA',
      pills: ['+6 FUEL', 'DEEP ECHO LENS', '+680 DATA'],
      desc: 'Lock triangulation bearing onto cloaked UMBRAL-IX and unlock Deep Echo Lens across the basin.',
      apply(state) {
        state.ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, state.ship.fuel + 6);
        state.data += 680;
        applyDiscoveryUnlock(state, 'deepEcho');
      },
    },
  },
  'buoy-1-core': {
    id: 'buoy-1-core',
    eyebrow: 'DISCOVERY LANDED · SUNDIAL BUOY-1 (BELT I)',
    title: 'CRYO-VANE THERMAL SHUTTER',
    body: 'Buoy-1 carries intact cryo-vanes from an older survey ship — mount them onto your hull to survive Pyros-I corona heat, or vent their coolant straight into your fuel manifold.',
    optionA: {
      key: '1',
      title: 'FIT HEAT SHIELD LV.2',
      tag: 'UNLOCK INNER PYROS-I ×2.5',
      pills: ['HEAT SHIELD LV.2', '+280 DATA'],
      desc: 'Halves solar corona heating and opens scorched Pyros-I for high-yield orbital and rover digs.',
      apply(state) {
        state.data += 280;
        applyDiscoveryUnlock(state, 'heatShield');
      },
    },
    optionB: {
      key: '2',
      title: 'SIPHON CRYO-FUEL CELLS',
      tag: 'IMMEDIATE SURVIVAL',
      pills: ['+32 FUEL', '+15% HULL', '+140 DATA'],
      desc: 'Convert shutter coolant directly into reaction mass and patch hull plating.',
      apply(state) {
        state.ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, state.ship.fuel + 32);
        state.ship.hull = Math.min(SECTOR_CONFIG.maxHull, state.ship.hull + 15);
        state.data += 140;
      },
    },
  },
  'buoy-2-relay': {
    id: 'buoy-2-relay',
    eyebrow: 'DISCOVERY LANDED · SUNDIAL BUOY-2 (BELT II)',
    title: 'TERMINATOR TRANSPONDER',
    body: 'A crystal transponder echoes off Cinder-7’s dark glacier — boost your rover’s battery capacitors or beam the telemetry immediately to Apsis Relay.',
    optionA: {
      key: '1',
      title: 'OVERCLOCK ROVER CELLS',
      tag: 'NIGHTSIDE ENDURANCE',
      pills: ['+24 FUEL', '+260 DATA'],
      desc: 'Extends MULE-IV range into deep nightside ice vaults and adds +24 reserve fuel.',
      apply(state) {
        state.ship.fuel = Math.min(SECTOR_CONFIG.maxFuel, state.ship.fuel + 24);
        state.data += 260;
      },
    },
    optionB: {
      key: '2',
      title: 'RELAY CORONA GATE CODE',
      tag: 'EXPRESS RETURN HOME',
      pills: ['CORONA GATE', '+420 DATA'],
      desc: 'Pre-aligns the Apsis return gate, slashing homebound burn cost by 58%.',
      apply(state) {
        state.data += 420;
        applyDiscoveryUnlock(state, 'coronaGate');
      },
    },
  },
};

/** 触发一场分支发现二选一抉择 */
export function openDiscoveryDilemma(state, dilemmaId) {
  const def = DISCOVERY_DILEMMAS[dilemmaId];
  if (!def || state.resolvedDilemmas.has(dilemmaId)) return false;
  state.activeDilemma = def;
  return true;
}

/** 玩家按 [1]/[2] 或点击卡片做出分支抉择并立即改写后续局势 */
export function resolveDiscoveryDilemma(state, choiceKey, audio) {
  const d = state.activeDilemma;
  if (!d) return false;
  const opt = choiceKey === '1' ? d.optionA : d.optionB;
  if (!opt) return false;

  opt.apply(state);
  state.resolvedDilemmas.add(d.id);
  state.dilemmasResolvedCount += 1;
  state.activeDilemma = null;

  appendExpeditionLog(state, {
    kind: 'unlock',
    headline: `Decision: ${opt.title}`,
    sub: `${d.title} · ${opt.tag}`,
    gain: 'CHOICE',
  });
  announceDiscovery(state, 'DECISION LOCKED · ROUTE REWRITTEN', opt.title, opt.desc);
  if (audio) audio.playDiscoveryChord();
  return true;
}
