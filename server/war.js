// 필드 전쟁: 출격한 군대가 실제로 걸어가서 적 땅에 60초 버티면 점령. Game 에 붙는다.
// 군대 a = { id, n(나라), by, nm(나라 이름), hp: {inf,cav,art} (병사 체력 합), mv, st, ti(목표 땅), cp(점령 초), last }
//   st: 'go'(가는 중) · 'hold'(목표 땅에 서 있음: 싸우거나 점령) · 'back'(돌아가는 중) · 'idle'(쉬는 중)
// 틱(1초)은 움직이거나 싸우는 군대가 있을 때만 돈다 → 알람 요청은 전쟁 중에만.
import { WAR, UNITS, UNIT_KEYS, BUILDINGS, LEVEL_EFFECT_MULT, NATION, COMBAT } from '../public/shared/data.js';
import { parcelCenter, parcelIndex, slotCenter, posAt, parcelsAdjacent, islandAt } from '../public/shared/world.js';

// 섬: 일반 병력은 바다를 못 건넌다 (섬으로도, 섬에서 밖으로도). 같은 섬 안은 괜찮음.
const SEA_MSG = '🏝 섬(바다 건너 땅)에는 일반 병력이 갈 수 없어요. ⚓ 해군만으로 꾸린 군대만 가요.';
// units: {병종: 수} — 바다를 건너려면 해군(UNITS.sea)만 있어야 한다
function seaBlocked(fx, fy, tx, ty, units) {
  if (islandAt(fx, fy) === islandAt(tx, ty)) return false;
  return UNIT_KEYS.some((k) => !UNITS[k].sea && (units[k] || 0) > 0);
}
import { isWalkin, walkinGeo } from '../public/shared/interior.js';

const lvMult = (lv) => 1 + LEVEL_EFFECT_MULT * ((lv || 1) - 1);
const cnt = (hp, k) => Math.max(0, Math.ceil(hp[k] / UNITS[k].hp - 1e-6));
export const armyCount = (a) => UNIT_KEYS.reduce((s, k) => s + cnt(a.hp, k), 0);
const armyUnits = (a) => Object.fromEntries(UNIT_KEYS.map((k) => [k, cnt(a.hp, k)]));
const armyAtk = (a) => UNIT_KEYS.reduce((s, k) => s + cnt(a.hp, k) * UNITS[k].atk, 0);
// 상성 배수: 우리 병종(units)이 상대 병종(foe, 체력 비율)을 칠 때 평균 배수. 보병 > 기병 > 포병 > 보병
const garHp = (g) => Object.fromEntries(UNIT_KEYS.map((k) => [k, (g[k] || 0) * UNITS[k].hp]));
export function counterMult(units, foeHp) {
  const tot = UNIT_KEYS.reduce((s, k) => s + (foeHp[k] || 0), 0);
  let atk = 0, sum = 0;
  for (const k of UNIT_KEYS) {
    const a = (units[k] || 0) * UNITS[k].atk;
    if (!a) continue;
    atk += a;
    let m = tot ? 0 : 1;
    if (tot) for (const f of UNIT_KEYS) m += ((foeHp[f] || 0) / tot) * (UNITS[k].beats === f ? COMBAT.counterMult : UNITS[f].beats === k ? 1 / COMBAT.counterMult : 1);
    sum += a * m;
  }
  return atk ? sum / atk : 1;
}
// 피해를 병종 체력 비율대로 나눔
function hurt(a, dmg) {
  const tot = UNIT_KEYS.reduce((s, k) => s + a.hp[k], 0);
  if (tot <= 0) return;
  for (const k of UNIT_KEYS) a.hp[k] = Math.max(0, a.hp[k] - dmg * (a.hp[k] / tot));
}
const bCenter = (i, s, b) => (isWalkin(b) ? (({ cx, cy }) => ({ x: cx, y: cy }))(walkinGeo(i, s, b)) : slotCenter(i, s));

export const war = {
  pubArmy(a) {
    return { id: a.id, n: a.n, nm: a.nm, by: a.by, u: armyUnits(a), mv: a.mv, st: a.st, ti: a.ti, cp: Math.floor(a.cp || 0), cpAt: a.cpAt || 0, ai: a.ai ? 1 : 0 };
  },
  sendArmy(a) { this.broadcast({ t: 'ar', a: this.pubArmy(a) }); },
  armyPos(a, now) { return posAt(a.mv, now); },
  atWar(n1, n2) { return !!(n1 && n2 && n1.id !== n2.id && n1.wars && n1.wars[n2.id] !== undefined); },
  warReady(n, o, now) {
    if (!this.atWar(n, o)) return '먼저 선전포고해야 해요.';
    if (now < n.wars[o.id] + NATION.warDelaySec * 1000) return '아직 전쟁 준비 시간이에요.';
    return this.shieldOf(o, now) || this.unevenReason(n, o, now);   // 1시간 안 된 나라 · 접속 3명 이하 · 군사력 차이
  },
  walkTo(a, now, x, y) {
    const p = this.armyPos(a, now);
    a.mv = { fx: p.x, fy: p.y, tx: x, ty: y, t0: now, sp: WAR.speed };
  },
  // 출격: 수비군(병영 병사)에서 떼어 목표 땅으로
  c_sortie(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return;
    if (!this.can(p, n, 'army')) return this.noPerm('army');
    return this.sortie(n, p.id, m.u || m.army, m.ti, now);
  },
  sortie(n, by, units, ti, now) {
    const pc = this.parcels.get(ti);
    if (!pc || !pc.o.startsWith('n:')) return '적 나라 땅을 목표로 골라 주세요.';
    const o = this.nations.get(pc.o.slice(2));
    if (!o || o.id === n.id) return '적 나라 땅을 목표로 골라 주세요.';
    const err = this.warReady(n, o, now);
    if (err) return err;
    if ([...this.armies.values()].filter((a) => a.n === n.id).length >= WAR.maxArmies) return `군대는 동시에 ${WAR.maxArmies}개까지 나갈 수 있어요.`;
    { const f = parcelCenter(n.capital), t = parcelCenter(ti), want = {}; for (const k of UNIT_KEYS) want[k] = Math.max(0, Math.min(n.garrison[k] || 0, Math.floor(Number(units && units[k]) || 0))); if (seaBlocked(f.x, f.y, t.x, t.y, want)) return SEA_MSG; }
    this.settleNation(n, now);
    const hp = {};
    let any = 0;
    for (const k of UNIT_KEYS) {
      const c = Math.max(0, Math.min(n.garrison[k] || 0, Math.floor(Number(units && units[k]) || 0)));
      n.garrison[k] -= c; hp[k] = c * UNITS[k].hp; any += c;
    }
    if (!any) return '보낼 병사를 골라 주세요.';
    const from = parcelCenter(n.capital), to = parcelCenter(ti);
    const id = this.newId('a');
    const jit = (this.meta.seq % 5) - 2;
    const a = { id, n: n.id, nm: n.name, by, hp, st: 'go', ti, cp: 0, mv: { fx: from.x, fy: from.y, tx: to.x + jit * 0.6, ty: to.y + jit * 0.4, t0: now, sp: WAR.speed }, last: now, saved: now };
    if (this.players.get(by) && this.players.get(by).ai) a.ai = 1;
    this.armies.set(id, a);
    this.mark('a:' + id); this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.sendArmy(a);
    for (const pid of o.members) this.toast(pid, `⚔ 「${n.name}」 군대 ${any}명이 우리 땅으로 와요! 가까이 가서 「적 물리치기」로 직접 싸우거나 포탑·대포·근위대로 막으세요.`);
    this.news(`⚔ 「${n.name}」 군대 ${any}명이 「${o.name}」 땅으로 출격!`);
    this.warLast = this.warLast || now;
    return null;
  },
  // 군대 명령: 돌아오기 / 다른 땅으로
  c_army(p, m, now) {
    const a = this.armies.get(m.id), n = p.nation && this.nations.get(p.nation);
    if (!a || !n || a.n !== n.id || !this.can(p, n, 'army')) return;
    if (m.cmd === 'back') { this.armyBack(a, now); return; }
    if (m.cmd === 'go') {
      const pc = this.parcels.get(m.ti), o = pc && pc.o.startsWith('n:') ? this.nations.get(pc.o.slice(2)) : null;
      if (!o || o.id === n.id) return '적 나라 땅을 골라 주세요.';
      const err = this.warReady(n, o, now);
      if (err) return err;
      const to = parcelCenter(m.ti), cur = this.armyPos(a, now);
      if (seaBlocked(cur.x, cur.y, to.x, to.y, a.hp)) return SEA_MSG;
      a.ti = m.ti; a.st = 'go'; a.cp = 0; this.walkTo(a, now, to.x, to.y);
      this.mark('a:' + a.id); this.sendArmy(a);
    }
  },
  armyBack(a, now) {
    const n = this.nations.get(a.n);
    if (!n) { this.armies.delete(a.id); this.mark('a:' + a.id); this.broadcast({ t: 'ardel', id: a.id }); return; }
    const c = parcelCenter(n.capital);
    a.st = 'back'; a.cp = 0; this.walkTo(a, now, c.x, c.y);
    this.mark('a:' + a.id); this.sendArmy(a);
  },
  disband(a, now, home) {
    const n = this.nations.get(a.n);
    if (home && n) {
      this.settleNation(n, now);
      for (const k of UNIT_KEYS) n.garrison[k] = (n.garrison[k] || 0) + cnt(a.hp, k);
      this.mark('n:' + n.id); this.sendNation(n, now);
    }
    this.armies.delete(a.id); this.mark('a:' + a.id);
    this.broadcast({ t: 'ardel', id: a.id });
  },
  // 대포 쏘기: 사람이 대포 옆(3칸)에서, 사거리 안 적 군대 하나
  c_fire(p, m, now) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b || b.k !== 'cannon' || b.done > now) return;
    const n = p.nation && this.nations.get(p.nation);
    if (!n || pc.o !== 'n:' + n.id) return '우리 나라 대포만 쏠 수 있어요.';
    const c = slotCenter(m.i, m.s);
    if (!this.near(p, c, 3, now)) return '대포 옆에 서야 쏠 수 있어요.';
    if ((b.cd || 0) > now) return `장전 중 (${Math.ceil((b.cd - now) / 1000)}초)`;
    const a = this.armies.get(m.id);
    let target = a && this.atWar(n, this.nations.get(a.n)) ? a : null;
    if (!target) {
      let bd = WAR.cannonRange;
      for (const x of this.armies.values()) {
        if (!this.atWar(n, this.nations.get(x.n))) continue;
        const q = this.armyPos(x, now), d = Math.hypot(q.x - c.x, q.y - c.y);
        if (d < bd) { bd = d; target = x; }
      }
    }
    if (!target) return '사거리 안에 적 군대가 없어요.';
    const q = this.armyPos(target, now);
    if (Math.hypot(q.x - c.x, q.y - c.y) > WAR.cannonRange) return '너무 멀어요.';
    hurt(target, WAR.cannonDmg * lvMult(b.lv));
    b.cd = now + WAR.cannonCd * 1000;
    this.broadcast({ t: 'shot', k: 'cannon', x0: c.x, y0: c.y, x1: q.x, y1: q.y, by: p.id });
    this.sendTo(p.id, { t: 'firecd', i: m.i, s: m.s, cd: b.cd });
    this.quest && this.addXp(p, 5);
    this.afterHurt(target, now);
    this.sendArmy(target);
  },
  afterHurt(a, now) {
    if (armyCount(a) > 0) return false;
    const n = this.nations.get(a.n);
    this.news(`💥 「${a.nm}」 군대가 전멸했어요.`);
    if (n) for (const pid of n.members) this.toast(pid, '우리 군대가 전멸했어요…');
    this.disband(a, now, false);
    return true;
  },

  // 1초마다 (싸우거나 움직이는 군대가 있을 때만)
  warTick(now) {
    if (!this.armies.size) { this.warLast = now; return; }
    const last = this.warLast || now;
    if (now - last < WAR.tickMs) return;
    const dt = Math.min(5, (now - last) / 1000);
    this.warLast = now;
    // 방어 시설 목록 (나라별)
    const defs = new Map();
    const defOf = (nid) => {
      if (defs.has(nid)) return defs.get(nid);
      const L = { towers: [], guards: [], cannons: [] };
      for (const [i, pc] of this.parcels) {
        if (pc.o !== 'n:' + nid) continue;
        pc.b.forEach((b, s) => {
          if (!b || b.done > now) return;
          if (b.k === 'tower') L.towers.push({ i, s, b, c: bCenter(i, s, b) });
          else if (b.k === 'guard') L.guards.push({ i, s, b, c: slotCenter(i, s) });
        });
      }
      defs.set(nid, L);
      return L;
    };
    const touched = new Set();
    const armies = [...this.armies.values()];
    for (const a of armies) {
      if (!this.armies.has(a.id)) continue;
      const pos = this.armyPos(a, now);
      const pi = parcelIndex(pos.x, pos.y), pc = this.parcels.get(pi);
      const land = pc && pc.o.startsWith('n:') ? this.nations.get(pc.o.slice(2)) : null;
      const me = this.nations.get(a.n);
      if (!me) { this.disband(a, now, false); continue; }
      // 도착
      if (a.st === 'back' && !pos.moving) { this.disband(a, now, true); continue; }
      if (a.st === 'go' && !pos.moving) { a.st = 'hold'; touched.add(a); }
      let dmgIn = 0;
      const shots = [];
      // 가던(싸우던) 나라가 보호받게 되면 돌아온다 (접속 3명 이하 · 새로 생긴 나라)
      if ((a.st === 'go' || a.st === 'hold') && a.ti != null) {
        const tpc = this.parcels.get(a.ti), to = tpc && tpc.o.startsWith('n:') ? this.nations.get(tpc.o.slice(2)) : null;
        const why = to && to.id !== me.id && this.shieldOf(to, now, true);
        if (why) {
          this.armyBack(a, now);
          for (const pid of me.members) this.toast(pid, `🛡 「${to.name}」: ${why} 군대가 돌아와요.`);
          continue;
        }
      }
      const foes = Object.keys(me.wars || {}).filter((nid) => { const o = this.nations.get(nid); return o && !this.shieldOf(o, now, true); });
      // 1) 적 자동 포탑: 우리와 전쟁 중인 나라의 포탑이 사거리 안이면 쏜다
      for (const nid of foes) {
        const L = defOf(nid);
        for (const t of L.towers) {
          if (Math.hypot(t.c.x - pos.x, t.c.y - pos.y) > WAR.towerRange) continue;
          dmgIn += WAR.towerDps * lvMult(t.b.lv) * dt;
          if (Math.random() < 0.6) shots.push(['tower', t.c.x, t.c.y]);
        }
      }
      // 2) 근위대 초소: 사거리 안이면 근위병이 나와 싸운다 (초소 체력이 남아 있는 동안)
      let myAtk = armyAtk(a) * WAR.atkRate * dt;
      for (const nid of foes) {
        for (const g of defOf(nid).guards) {
          const maxHp = WAR.guardHp * lvMult(g.b.lv);
          if (g.b.gh === undefined) g.b.gh = maxHp;
          if (g.b.gh <= 0 || Math.hypot(g.c.x - pos.x, g.c.y - pos.y) > WAR.guardRange) continue;
          dmgIn += WAR.guardDps * lvMult(g.b.lv) * dt;
          const hit = Math.min(myAtk, g.b.gh);
          g.b.gh -= hit; myAtk -= hit;
          g.b.gt = now;
          shots.push(['guard', g.c.x, g.c.y]);
          this.mark('pc:' + g.i);
          if (g.b.gh <= 0) this.sendParcel(g.i);
        }
      }
      // 3) 적 군대와 맞붙기
      for (const e of armies) {
        if (e === a || !this.armies.has(e.id) || !this.atWar(me, this.nations.get(e.n))) continue;
        const q = this.armyPos(e, now);
        if (Math.hypot(q.x - pos.x, q.y - pos.y) > WAR.armyRange) continue;
        dmgIn += armyAtk(e) * counterMult(armyUnits(e), a.hp) * WAR.atkRate * dt * 0.5;   // 양쪽이 서로 한 번씩 처리되므로 절반
        const use = myAtk * 0.5, hit = use * counterMult(armyUnits(a), e.hp); myAtk -= use;
        hurt(e, hit); touched.add(e);
      }
      // 4) 목표 땅에 서 있음: 궁전 땅이면 수비군, 성벽, 그다음 점령
      let canCap = false;
      if (a.st === 'hold' && pi === a.ti && land && this.atWar(me, land)) {
        canCap = true;
        if (pi === land.capital) {
          this.settleNation(land, now);
          const gAtk = UNIT_KEYS.reduce((s, k) => s + (land.garrison[k] || 0) * UNITS[k].atk, 0);
          if (gAtk > 0) {
            canCap = false;
            dmgIn += gAtk * counterMult(land.garrison, a.hp) * WAR.atkRate * dt;
            // 수비군 피해: 병종 수 비율대로
            const tot = UNIT_KEYS.reduce((s, k) => s + (land.garrison[k] || 0) * UNITS[k].hp, 0);
            const cm = counterMult(armyUnits(a), garHp(land.garrison));
            const take = Math.min(tot, myAtk * cm); myAtk -= take / cm;
            land.ghp = (land.ghp || 0) + take;   // 받은 피해를 병사 수로 (많은 병종부터)
            for (;;) {
              const k = UNIT_KEYS.filter((u) => (land.garrison[u] || 0) > 0).sort((x, y) => land.garrison[y] - land.garrison[x])[0];
              if (!k) { land.ghp = 0; break; }
              if (land.ghp < UNITS[k].hp) break;
              land.ghp -= UNITS[k].hp; land.garrison[k]--;
            }
            this.mark('n:' + land.id);
          }
        }
        // 그 땅 성벽
        if (canCap || myAtk > 0) {
          for (const [s, b] of pc.b.entries()) {
            if (!b || b.k !== 'wall' || b.done > now) continue;
            const maxHp = WAR.wallHp * lvMult(b.lv);
            if (b.wh === undefined) b.wh = maxHp;
            canCap = false;
            const hit = Math.min(myAtk, b.wh);
            b.wh -= hit; myAtk -= hit;
            if (b.wh <= 0) { pc.b[s] = null; this.news(`🧱 「${land.name}」 성벽이 무너졌어요!`); this.sendParcel(pi); }
            this.mark('pc:' + pi);
            break;
          }
        }
        // 근위병이 근처에서 싸우는 동안은 점령이 멈춘다
        if (canCap && (shots.some((x) => x[0] === 'guard') || now - (a.struck || 0) < 3000)) canCap = false;   // 시민이 직접 싸워도 멈춤
      }
      if (dmgIn > 0) { hurt(a, dmgIn); touched.add(a); }
      for (const [k, x, y] of shots.slice(0, 3)) this.broadcast({ t: 'shot', k, x0: x, y0: y, x1: pos.x, y1: pos.y });
      if (this.afterHurt(a, now)) continue;
      if (canCap) {
        if (!a.cp) { a.cpAt = now; touched.add(a); }
        a.cp = (a.cp || 0) + dt;
        if (a.cp >= WAR.captureSec) { this.capture(a, pi, land, now); touched.add(a); }
      } else if (a.cp && (pi !== a.ti || a.st !== 'hold')) { a.cp = 0; touched.add(a); }
    }
    // 근위대 초소 회복 (싸움 없을 때)
    for (const [i, pc] of this.parcels) for (const b of pc.b) {
      if (!b || b.k !== 'guard' || b.gh === undefined) continue;
      if (now - (b.gt || 0) < 10000) continue;
      const maxHp = WAR.guardHp * lvMult(b.lv);
      b.gh = Math.min(maxHp, b.gh + WAR.guardRegen * dt * 5);
      if (b.gh >= maxHp) { delete b.gh; delete b.gt; this.mark('pc:' + i); }
    }
    for (const a of touched) {
      if (!this.armies.has(a.id)) continue;
      this.sendArmy(a);
      if (now - (a.saved || 0) > WAR.saveEverySec * 1000) { a.saved = now; this.mark('a:' + a.id); }
    }
  },
  // 점령: 그 땅은 우리 나라 땅. 궁전 땅이면 나라 전체가 넘어온다
  capture(a, pi, land, now) {
    const me = this.nations.get(a.n), pc = this.parcels.get(pi);
    a.cp = 0;
    if (pi === land.capital) {
      this.news(`👑 「${me.name}」이(가) 「${land.name}」의 궁전 땅을 점령했어요!`);
      this.conquer(me, land, { id: a.id, loot: {} }, now);
      // 약탈한 국고는 바로 점령국 국고로
      a.st = 'idle'; this.mark('a:' + a.id);
      return;
    }
    pc.o = 'n:' + me.id;
    delete pc.h;
    pc.b = pc.b.map((b) => (b && b.k === 'wall' ? null : b));
    this.mark('pc:' + pi); this.sendParcel(pi);
    a.st = 'idle'; this.mark('a:' + a.id);
    this.news(`🚩 「${me.name}」이(가) 「${land.name}」 땅 하나를 점령했어요!`);
    for (const pid of land.members) this.toast(pid, `🚩 「${me.name}」에게 땅을 빼앗겼어요!`);
    for (const pid of me.members) this.toast(pid, '🚩 땅을 점령했어요! 군대를 다른 땅으로 보내거나 돌려보내세요.');
  },
  warAwake() {
    for (const a of this.armies.values()) if (a.st !== 'idle') return true;
    // 쉬는 군대라도 적 군대가 근처에 오면 틱이 필요 → 움직이는 군대가 있으면 위에서 true
    return false;
  },
  news(m) { this.broadcast({ t: 'news', m }); if (this.pushFeed) this.pushFeed(m); },
};
export { armyUnits, parcelsAdjacent };
