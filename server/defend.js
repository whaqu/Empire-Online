// 시민의 손 방어: 우리 땅에 쳐들어온(우리 땅을 노리는) 적 군대 곁에서 직접 때려 물리친다. Game 에 붙는다.
import { HAND, UNIT_KEYS } from '../public/shared/data.js';
import { parcelIndex, posAt } from '../public/shared/world.js';

export const defend = {
  c_strike(p, m, now, conn) {
    const n = p.nation && this.nations.get(p.nation);
    const a = this.armies.get(m.id);
    if (!n || !a || !this.atWar(n, this.nations.get(a.n))) return '전쟁 중인 적 군대만 물리칠 수 있어요.';
    if (conn.att.in) return '건물 밖으로 나가야 싸울 수 있어요.';
    const q = this.armyPos(a, now);
    const ours = (i) => { const pc = this.parcels.get(i); return !!pc && pc.o === 'n:' + n.id; };
    if (!ours(a.ti) && !ours(parcelIndex(q.x, q.y))) return '우리 땅에 쳐들어온 군대만 물리칠 수 있어요.';
    if (!this.near(p, q, HAND.range, now)) return '적 군대에 더 가까이 가야 해요.';
    if ((conn.handCd || 0) > now) return;
    conn.handCd = now + HAND.cdMs;
    const tot = UNIT_KEYS.reduce((s, k) => s + a.hp[k], 0);
    if (tot <= 0) return;
    for (const k of UNIT_KEYS) a.hp[k] = Math.max(0, a.hp[k] - HAND.dmg * (a.hp[k] / tot));
    a.struck = now;   // 시민이 싸우는 동안은 점령이 멈춘다
    const me = this.posOfConn(conn, now);
    this.broadcast({ t: 'shot', k: 'guard', x0: me.x, y0: me.y, x1: q.x, y1: q.y, by: p.id });
    this.addXp(p, HAND.xp);
    this.sendTo(p.id, this.me(p));
    if (!this.afterHurt(a, now)) this.sendArmy(a);
  },
  posOfConn(conn, now) { return posAt(conn.att.mv, now); },
};
