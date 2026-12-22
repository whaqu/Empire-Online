// 왕위 물려주기와 노예 상태. Game 에 붙는다.
// 노예: 황제가 평민에게 거는 상태. 정한 자원을 기한 안에 다 바치면 저절로 풀리고, 못 바치면 황제가 풀어 줄 때까지 남는다.
//       노예는 스스로 나라를 떠날 수 없다. p.sl = { n(나라), res, amt, paid, until }  — 그 나라에 있는 동안만 유효.
import { SLAVE, RES, NATION } from '../public/shared/data.js';

const int = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : null);
const isCommoner = (fame) => fame < NATION.ranks[1].min;

export const slave = {
  slaveOf(p) { return p && p.sl && p.sl.n === p.nation ? p.sl : null; },
  // 황제와 그 나라의 다른 백성을 함께 확인
  royal(p, pid) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || n.emperor !== p.id) return { err: '황제만 할 수 있어요.' };
    const q = this.players.get(pid);
    if (!q || q.id === p.id || !n.members.includes(q.id)) return { err: '우리 나라 백성을 골라 주세요.' };
    return { n, q };
  },
  slaveChanged(n, q, now) {
    this.mark('p:' + q.id); this.mark('n:' + n.id);
    this.sendTo(q.id, this.me(q));
    this.sendNation(n, now);
  },
  c_abdicate(p, m, now) {
    const { n, q, err } = this.royal(p, m.p);
    if (err) return err;
    if (q.ai) return 'AI 주민에게는 물려줄 수 없어요.';
    if (this.slaveOf(q)) return '노예에게는 물려줄 수 없어요. 먼저 풀어 주세요.';
    n.emperor = q.id;
    this.slaveChanged(n, q, now);
    this.sendTo(p.id, this.me(p));
    this.broadcast({ t: 'news', m: `👑 「${n.name}」의 새 황제는 ${q.name}님이에요. (${p.name}님이 물려줌)` });
  },
  c_enslave(p, m, now) {
    const { n, q, err } = this.royal(p, m.p);
    if (err) return err;
    if (q.ai) return 'AI 주민은 노예로 만들 수 없어요.';
    if (this.slaveOf(q)) return '이미 노예예요.';
    if (!isCommoner(q.fame)) return '평민만 노예로 만들 수 있어요.';
    const res = m.res, amt = int(m.n, 1, SLAVE.maxAmount), hours = int(m.h, 1, SLAVE.maxHours);
    if (!RES[res] || amt === null || hours === null) return '상납할 자원·개수·기간을 골라 주세요.';
    q.sl = { n: n.id, res, amt, paid: 0, until: now + hours * 3600000 };
    this.slaveChanged(n, q, now);
    this.toast(q.id, `⛓ 노예가 되었어요. ${hours}시간 안에 ${RES[res].name} ${amt}개를 상납해야 풀려요.`);
    this.broadcast({ t: 'news', m: `⛓ 「${n.name}」의 ${q.name}님이 노예가 되었어요.` });
  },
  c_free(p, m, now) {
    const { n, q, err } = this.royal(p, m.p);
    if (err) return err;
    if (!this.slaveOf(q)) return '노예가 아니에요.';
    delete q.sl;
    this.slaveChanged(n, q, now);
    this.toast(q.id, '🕊 황제가 노예 상태를 풀어 줬어요.');
  },
  c_tribute(p, m, now) {
    const s = this.slaveOf(p), n = s && this.nations.get(s.n);
    if (!s || !n) return '상납할 것이 없어요.';
    if (now > s.until) return '기한이 지났어요. 황제가 풀어 줄 때까지 기다려야 해요.';
    if (!this.nearNationDepot(p, n, now)) return '궁전이나 창고 근처에서 상납할 수 있어요.';
    const give = Math.min(p.bag[s.res] || 0, s.amt - s.paid);
    if (give <= 0) return `가방에 ${RES[s.res].name}이(가) 없어요.`;
    this.settleNation(n, now);
    p.bag[s.res] -= give; if (!p.bag[s.res]) delete p.bag[s.res];
    n.stock[s.res] = (n.stock[s.res] || 0) + give;   // 국고가 가득 차도 받는다 (못 바쳐서 노예로 남는 일이 없게)
    s.paid += give;
    const done = s.paid >= s.amt;
    if (done) delete p.sl;
    this.slaveChanged(n, p, now);
    this.toast(p.id, done ? '🕊 상납을 마쳐 노예에서 풀렸어요!' : `${RES[s.res].name} ${give}개를 상납했어요 (${s.paid}/${s.amt}).`);
    if (done) this.toast(n.emperor, `${p.name}님이 상납을 마쳤어요.`);
  },
};
