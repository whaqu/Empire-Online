// 상점·군사 건물 위치 옮기기. Game 에 붙는다.
import { BUILD_MOVE } from '../public/shared/data.js';
import { buildingDist } from '../public/shared/interior.js';
import { moveCheck, isMovable } from '../public/shared/bmove.js';

const MILITARY = new Set(['barracks', 'tower', 'cannon', 'guard', 'wall']);

export const bmove = {
  c_bmove(p, m, now) {
    const { i, s, ti, ts } = m;
    if (![i, s, ti, ts].every(Number.isInteger) || s < 0 || s > 3 || ts < 0 || ts > 3) return;
    const pc = this.parcels.get(i), b = pc && pc.b[s];
    if (!isMovable(b)) return '옮길 수 없는 건물이에요.';
    const n = p.nation && this.nations.get(p.nation);
    if (b.own) { if (b.own !== p.id) return '내 건물만 옮길 수 있어요.'; }
    else if (!n || pc.o !== 'n:' + n.id) return '우리 나라 건물만 옮길 수 있어요.';
    else if (!this.can(p, n, 'build')) return this.noPerm('build');
    if (b.done > now) return '다 지은 뒤에 옮길 수 있어요.';
    if (n && pc.o === 'n:' + n.id && MILITARY.has(b.k) && this.underAttack(n)) return '적이 쳐들어오는 동안에는 군사 건물을 옮길 수 없어요.';
    const chk = moveCheck(this.parcels, i, s, ti, ts);
    if (chk.err) return chk.err;
    const pos = this.posOf(p, null, now);
    if (buildingDist(i, s, b, pos) > BUILD_MOVE.pickRange) return '옮길 건물 가까이 가야 해요.';
    if (buildingDist(ti, ts, b, pos) > BUILD_MOVE.range) return `내 위치에서 ${BUILD_MOVE.range}칸 안에만 놓을 수 있어요.`;
    // 안에 있던 사람은 밖으로
    for (const w of this.whoInside(i, s)) { const c = this.online.get(w.id), q = this.players.get(w.id); if (c && q) { this.c_exit(q, {}, now, c); this.toast(w.id, '건물을 옮기는 중이라 밖에 나왔어요.'); } }
    const to = this.parcels.get(ti);
    pc.b = pc.b.map((q, k) => (k === s || (q && q.k === 'part' && q.ref === s) ? null : q));
    for (const q of chk.slots) to.b[q] = q === ts ? b : { k: 'part', ref: ts, lv: 1, done: 0 };
    // 침대 시작점·임대는 새 자리를 따라간다 (방 안 좌표는 그대로)
    for (const q of this.players.values()) if (q.home && q.home.i === i && q.home.s === s) { q.home = { ...q.home, i: ti, s: ts }; this.mark('p:' + q.id); this.sendTo(q.id, { t: 'home', home: q.home }); }
    for (const r of b.rs || []) this.leases.set(r.p, { i: ti, s: ts });
    this.mark('pc:' + i); this.sendParcel(i);
    if (ti !== i) { this.mark('pc:' + ti); this.sendParcel(ti); }
    this.toast(p.id, '건물을 옮겼어요.');
  },
};
