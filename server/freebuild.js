// 자유 건축: 땅 크기 고르기(만들기) → 블록 저장(재료 차액 정산) → 철거(재료 반환). Game 클래스에 붙는다.
import { NATION, PLAYER, RES, WORLD } from '../public/shared/data.js';
import { regionSlots, checkBlocks, costOf, countMats } from '../public/shared/freebuild.js';
import { parcelOrigin } from '../public/shared/world.js';

const rankOf = (fame) => { let r = 0; NATION.ranks.forEach((x, i) => { if (fame >= x.min) r = i; }); return r; };

export const freeBuild = {
  // 이 땅에 자유 건축을 할 수 있는지 → { own: 개인 소유면 pid } 또는 { err }
  fbRights(p, pc) {
    const n = p.nation && this.nations.get(p.nation);
    if (pc.o === 'p:' + p.id) return { own: p.id };
    if (!n || pc.o !== 'n:' + n.id) return { err: '내 땅(또는 우리 나라 땅)에만 지을 수 있어요.' };
    if (pc.h) return pc.h.p === p.id ? { own: p.id } : { err: `${pc.h.pn}님이 분양받은 땅이에요.` };
    if (n.emperor !== p.id && rankOf(p.fame) < NATION.buildRankMin) return { err: '나라 땅 자유 건축은 황제나 기사 이상만 할 수 있어요.' };
    return { own: null };
  },
  fbHead(pc, s) {
    const b = pc && pc.b[s];
    if (!b || b.k !== 'custom') return null;
    const s0 = b.cb ? s : b.ref;
    const head = pc.b[s0];
    return head && head.cb ? { head, s0 } : null;
  },
  fbCanEdit(p, pc, head) {
    if (head.own) return head.own === p.id;
    const n = p.nation && this.nations.get(p.nation);
    return !!n && pc.o === 'n:' + n.id && !pc.h && (n.emperor === p.id || rankOf(p.fame) >= NATION.buildRankMin);
  },
  fbNear(p, i, s0, now) {
    const o = parcelOrigin(i), half = WORLD.parcel / 2;
    return this.near(p, { x: o.x + (s0 % 2) * half + half / 2, y: o.y + Math.floor(s0 / 2) * half + half / 2 }, WORLD.parcel + PLAYER.interactRange + 4, now);
  },

  c_fbnew(p, m, now) {
    const pc = this.parcels.get(m.i);
    if (!pc) return '먼저 땅을 사야 해요.';
    if (pc.au) return '경매 중인 땅이에요.';
    const r = this.fbRights(p, pc);
    if (r.err) return r.err;
    const slots = regionSlots(String(m.size), m.s);
    if (!slots) return '그 자리에는 그 크기로 지을 수 없어요.';
    if (slots.some((s) => pc.b[s])) return '고른 칸에 이미 건물이 있어요.';
    if (!this.fbNear(p, m.i, m.s, now)) return '지을 곳 가까이 가야 해요.';
    const base = { k: 'custom', lv: 1, done: 0, ...(r.own ? { own: r.own } : {}) };
    for (const s of slots) pc.b[s] = s === m.s ? { ...base, cb: { sz: String(m.size), v: [] } } : { ...base, ref: m.s };
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
    this.addXp(p, 10);
  },

  c_fbsave(p, m, now) {
    const pc = this.parcels.get(m.i);
    const h = this.fbHead(pc, m.s);
    if (!h) return '자유 건축 자리가 아니에요.';
    if (!this.fbCanEdit(p, pc, h.head)) return '이 건물을 고칠 권한이 없어요.';
    if (!this.fbNear(p, m.i, h.s0, now)) return '건물 가까이에서 고칠 수 있어요.';
    const chk = checkBlocks(h.head.cb.sz, m.v);
    if (chk.err) return chk.err;
    // 재료 차액: 늘어난 만큼 가방에서, 줄어든 만큼 가방으로
    const need = costOf(chk.mats), had = costOf(countMats(h.head.cb.v));
    const diff = {};
    for (const k of new Set([...Object.keys(need), ...Object.keys(had)])) diff[k] = (need[k] || 0) - (had[k] || 0);
    for (const [k, d] of Object.entries(diff)) if (d > 0 && (p.bag[k] || 0) < d) return `${RES[k].name}이(가) ${d - (p.bag[k] || 0)}개 부족해요.`;
    for (const [k, d] of Object.entries(diff)) {
      if (!d) continue;
      p.bag[k] = (p.bag[k] || 0) - d;
      if (!p.bag[k]) delete p.bag[k];
    }
    h.head.cb = { sz: h.head.cb.sz, v: chk.blocks };
    this.mark('p:' + p.id); this.mark('pc:' + m.i);
    this.sendParcel(m.i);
    this.sendTo(p.id, this.me(p));
    const used = Object.entries(diff).filter(([, d]) => d).map(([k, d]) => `${RES[k].name} ${d > 0 ? '-' : '+'}${Math.abs(d)}`).join(', ');
    this.toast(p.id, `자유 건축을 저장했어요.${used ? ' (' + used + ')' : ''}`);
    this.quest(p, 'build', 1);
  },

  // 철거: 모든 칸을 비우고 블록 재료를 철거한 사람에게 돌려준다
  fbDemolish(p, i, s) {
    const pc = this.parcels.get(i);
    const h = this.fbHead(pc, s);
    if (!h) return;
    const back = costOf(countMats(h.head.cb.v));
    for (const [k, v] of Object.entries(back)) p.bag[k] = (p.bag[k] || 0) + v;
    for (const q of regionSlots(h.head.cb.sz, h.s0) || [h.s0]) pc.b[q] = null;
    this.mark('p:' + p.id); this.mark('pc:' + i);
    this.sendParcel(i);
    this.sendTo(p.id, this.me(p));
  },
};
