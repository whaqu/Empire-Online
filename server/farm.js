// 농사: 밭에 씨 뿌리기·거두기. 밭 칸은 공장 칸(pc.fx.m)과 같고 [x, y, 'field', dir, 작물, 심은 시각].
import { CROPS, FARM, RES } from '../public/shared/data.js';
import { solve, fieldGrowth } from '../public/shared/factory.js';

const bagCount = (bag) => Object.keys(RES).reduce((s, k) => s + (bag[k] || 0), 0);

export const farm = {
  growOf(pc) { return pc.b.some((b) => b && b.k === 'farm' && b.done <= (this.now || Date.now())) ? 1 + FARM.farmBoost : 1; },
  c_plant(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const c = CROPS[m.c];
    if (!c) return;
    const cells = (r.pc.fx ? r.pc.fx.m : []).filter((q) => q[2] === 'field' && (m.all ? !q[4] || q[4] !== m.c : q[0] === m.x && q[1] === m.y));
    if (!cells.length) return m.all ? '심을 빈 밭이 없어요.' : '밭이 아니에요.';
    let n = 0;
    this.settleFx(r.i, r.pc, now);
    for (const q of cells) { if (p.gold < c.seed) break; p.gold -= c.seed; q[4] = m.c; q[5] = now; n++; }
    if (!n) return `씨앗 값이 모자라요 (${c.seed}골드).`;
    this.mark('pc:' + r.i); this.mark('p:' + p.id);
    this.sendParcel(r.i); this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🌱 ${c.name} ${n}칸을 심었어요 (-${n * c.seed}골드).`);
  },
  // 다 자란 손 농사 밭 거두기 (그 땅 전부). 거두면 같은 작물을 다시 심는다 (씨앗 값)
  c_harvest(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const fx = r.pc.fx;
    if (!fx) return;
    const grow = this.growOf(r.pc);
    const sol = solve(fx, this.fxNodeAt(r.i), { grow });
    let room = this.capOf(p, now) - bagCount(p.bag), got = {}, n = 0;
    for (const q of fx.m) {
      if (q[2] !== 'field' || !CROPS[q[4]]) continue;
      const st = sol.mach.get(q[1] * 8 + q[0]);
      if (st && st.auto) continue;
      if (fieldGrowth(q, now, grow) < 1) continue;
      const c = CROPS[q[4]];
      if (room < c.yield) break;
      p.bag[q[4]] = (p.bag[q[4]] || 0) + c.yield; room -= c.yield; got[q[4]] = (got[q[4]] || 0) + c.yield; n++;
      if (p.gold >= c.seed) { p.gold -= c.seed; q[5] = now; } else { q[4] = null; q[5] = 0; }
    }
    if (!n) return '다 자란 밭이 없거나 가방이 가득 찼어요.';
    this.addXp(p, n * 2);
    this.mark('pc:' + r.i); this.mark('p:' + p.id);
    this.sendParcel(r.i); this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🌾 ${Object.entries(got).map(([k, v]) => `${RES[k].name} ${v}`).join(', ')} 거뒀어요! (다시 심음)`);
  },
};
