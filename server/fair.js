// 공정한 전쟁·따라잡기. Game 에 붙는다.
//  - 보호: 세워진 지 1시간이 안 된 나라, 접속한 백성이 3명 이하인 나라는 공격할 수 없다.
//  - 따라잡기: 쉬었다 온 사람은 한동안 더 빨리 캐고, 약한 나라는 훈련이 빠르고, 군대가 커질수록 훈련이 느려진다.
import { NATION, CATCHUP, UNITS, UNIT_KEYS, LEVEL_EFFECT_MULT, shieldReason, powerReason } from '../public/shared/data.js';

const lvMult = (lv) => 1 + LEVEL_EFFECT_MULT * ((lv || 1) - 1);

export const fair = {
  // 접속한 백성 수 (AI 제외). graceMs 안에 나간 사람도 아직 있는 것으로 셀 수 있다
  nationOnline(o, now, graceMs = 0) {
    let k = 0;
    for (const id of o.members) {
      const p = this.players.get(id);
      if (!p || p.ai) continue;
      if (this.online.has(id) || (graceMs && p.off && now - p.off < graceMs)) k++;
    }
    return k;
  },
  // 공격할 수 없는 까닭 (없으면 null). ongoing: 이미 나가 있는 군대 → 잠깐 끊긴 사람은 접속 중으로 봐서,
  // 접속이 깜빡이거나 점령 직전에 일부러 나가는 것으로 전투가 바로 취소되지 않는다
  shieldOf(o, now, ongoing = false) {
    return shieldReason(o.created, this.nationOnline(o, now, ongoing ? NATION.onlineGraceSec * 1000 : 0), now);
  },

  // 군사력 = 수비군 + 나가 있는 군대의 공격력 합 (훈련 중인 것은 아직 아님)
  militaryPower(n) {
    let s = UNIT_KEYS.reduce((a, k) => a + (n.garrison[k] || 0) * UNITS[k].atk, 0);
    for (const a of this.armies.values()) if (a.n === n.id) for (const k of UNIT_KEYS) s += Math.ceil((a.hp[k] || 0) / UNITS[k].hp - 1e-6) * UNITS[k].atk;
    for (const m of this.marches.values()) if (m.from === n.id) for (const k of UNIT_KEYS) s += ((m.army && m.army[k]) || 0) * UNITS[k].atk;
    return s;
  },
  unevenReason(n, o, now) {
    if (this.anyPower) return null;   // 시험용
    this.settleNation(n, now); this.settleNation(o, now);
    return powerReason(this.militaryPower(n), this.militaryPower(o));
  },

  // ---------- 쉬고 온 보너스 ----------
  restOnEnter(p, now) {
    if (p.ai) return;
    if (p.off) {
      const away = (now - p.off) / 1000;
      if (away >= CATCHUP.restMinAwaySec) p.rest = Math.min(CATCHUP.restMaxSec, Math.round((p.rest || 0) + away * CATCHUP.restRate));
      delete p.off;
      this.mark('p:' + p.id);
    }
  },

  // ---------- 훈련 속도 ----------
  armyTotal(n) {
    let s = UNIT_KEYS.reduce((a, k) => a + (n.garrison[k] || 0), 0);
    for (const q of n.train || []) s += q.n - (q.got || 0);
    for (const a of this.armies.values()) if (a.n === n.id) for (const k of UNIT_KEYS) s += Math.ceil((a.hp[k] || 0) / UNITS[k].hp);
    for (const m of this.marches.values()) if (m.from === n.id) for (const k of UNIT_KEYS) s += (m.army && m.army[k]) || 0;
    return s;
  },
  // 훈련 시간 배수: 병영 단계가 높을수록 빠르고, 큰 군대는 느리고, 가장 강한 나라의 절반도 안 되면 빠르다
  trainMult(n, now) {
    const size = this.armyTotal(n);
    let top = 0;
    for (const o of this.nations.values()) if (o.id !== n.id) top = Math.max(top, this.armyTotal(o));
    let m = Math.min(CATCHUP.bigArmyMax, 1 + Math.max(0, size - CATCHUP.bigArmyFrom) / CATCHUP.bigArmyStep);
    const weak = size < top * CATCHUP.weakUnder;
    if (weak) m *= CATCHUP.weakTrain;
    return +(m / lvMult(Math.max(1, this.hasBuilding(n, 'barracks', now)))).toFixed(3);
  },

  // ---------- 없어진 건물 안에 있던 사람은 밖으로 ----------
  evictGone(i, now) {
    for (const [pid, c] of [...this.online]) {
      const at = c.att && c.att.in;
      if (!at || at.i !== i) continue;
      const p = this.players.get(pid), pc = this.parcels.get(i), b = pc && pc.b[at.s];
      if (b && b.k !== 'part' && b.k !== 'wing' && this.canEnter(p, pc, b, now)) continue;
      this.c_exit(p, {}, now, c);
      this.toast(pid, b ? '이제 들어갈 수 없는 건물이라 밖으로 나왔어요.' : '건물이 없어져서 밖으로 나왔어요.');
    }
  },
};
