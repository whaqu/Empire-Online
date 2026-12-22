// 직급별 권한: 판정과 황제의 설정 명령. Game 에 붙는다.
import { NATION } from '../public/shared/data.js';
import { hasPerm, rankPerms, rankIndex } from '../public/shared/perms.js';

export const perms = {
  can(p, n, k) { return !!n && p.nation === n.id && !this.slaveOf(p) && hasPerm(n, p.id, p.fame, k); },
  noPerm(k) { return `「${NATION.perms.find((q) => q.k === k).name}」 권한이 없어요. 황제만 직급 권한을 정해요.`; },
  titleOf(n, p) { return n.emperor === p.id ? '황제' : NATION.ranks[rankIndex(p.fame)].name; },
  c_perm(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || n.emperor !== p.id) return '황제만 직급 권한을 정할 수 있어요.';
    const r = m.r;
    if (!Number.isInteger(r) || !NATION.ranks[r] || !NATION.perms.some((q) => q.k === m.k)) return;
    const set = new Set(rankPerms(n, r));
    if (m.on) set.add(m.k); else set.delete(m.k);
    n.perm = { ...(n.perm || {}), [r]: NATION.perms.map((q) => q.k).filter((k) => set.has(k)) };
    this.mark('n:' + n.id);
    this.sendNation(n, now);
  },
};
