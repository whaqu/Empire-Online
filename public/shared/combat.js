// 자동 전투: 결정적(같은 입력 → 같은 결과). 서버가 판정하고 기록을 보낸다.
// 공격측은 먼저 수비군을 상대하고, 수비군이 없으면 건물(궁전·요새)을 부순다.
import { UNITS, UNIT_KEYS, COMBAT } from './data.js';

export function armySize(army) { return UNIT_KEYS.reduce((s, k) => s + (army[k] || 0), 0); }
export function armyPower(army) {
  return UNIT_KEYS.reduce((s, k) => s + (army[k] || 0) * UNITS[k].atk * UNITS[k].hp, 0);
}

// a: 공격군, d: 수비군, defense: { towerDmg, hpMult, structHp }
export function resolveBattle(a, d, defense = {}) {
  const towerDmg = defense.towerDmg || 0;
  const hpMult = defense.hpMult || 1;
  const struct0 = defense.structHp || 0;
  let struct = struct0;
  const hpA = {}, hpD = {};
  for (const k of UNIT_KEYS) {
    hpA[k] = (a[k] || 0) * UNITS[k].hp;
    hpD[k] = (d[k] || 0) * UNITS[k].hp * hpMult;
  }
  const cnt = (hp, k, m) => Math.max(0, Math.ceil(hp[k] / (UNITS[k].hp * m) - 1e-9));
  const left = (hp, m) => Object.fromEntries(UNIT_KEYS.map((k) => [k, cnt(hp, k, m)]));
  const size = (hp, m) => UNIT_KEYS.reduce((s, k) => s + cnt(hp, k, m), 0);

  function attack(fromHp, fromM, toHp) {
    const out = { struct: 0 };
    for (const k of UNIT_KEYS) out[k] = 0;
    const targets = UNIT_KEYS.filter((k) => toHp[k] > 0);
    const tw = targets.reduce((s, k) => s + toHp[k], 0);
    for (const k of UNIT_KEYS) {
      const n = cnt(fromHp, k, fromM);
      if (!n) continue;
      const dmg = n * UNITS[k].atk;
      if (!targets.length) { out.struct += dmg; continue; }
      for (const t of targets) {
        const mult = UNITS[k].beats === t ? COMBAT.counterMult : UNITS[t].beats === k ? 1 / COMBAT.counterMult : 1;
        out[t] += dmg * (toHp[t] / tw) * mult;
      }
    }
    return out;
  }

  const log = [];
  let round = 0;
  for (; round < COMBAT.rounds; round++) {
    if (size(hpA, 1) === 0) break;
    if (size(hpD, hpMult) === 0 && struct <= 0) break;
    const toD = attack(hpA, 1, hpD);
    const toA = attack(hpD, hpMult, hpA);
    const twA = UNIT_KEYS.reduce((s, k) => s + hpA[k], 0) || 1;
    for (const k of UNIT_KEYS) toA[k] += towerDmg * (hpA[k] / twA);
    for (const k of UNIT_KEYS) {
      hpD[k] = Math.max(0, hpD[k] - toD[k]);
      hpA[k] = Math.max(0, hpA[k] - toA[k]);
    }
    struct = Math.max(0, struct - toD.struct);
    log.push({ a: left(hpA, 1), d: left(hpD, hpMult), s: Math.round(struct) });
  }
  const aLeft = left(hpA, 1), dLeft = left(hpD, hpMult);
  const defWiped = armySize(dLeft) === 0;
  const alive = armySize(aLeft) > 0;
  return {
    aLeft, dLeft, rounds: round, log,
    defWiped: alive && defWiped,          // 수비군 전멸 → 약탈
    captured: alive && defWiped && struct0 > 0 && struct <= 0, // 건물 파괴 → 점령
    structLeft: Math.round(struct),
  };
}
