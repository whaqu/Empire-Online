// 직급별 권한 (서버·브라우저 공통). 황제는 항상 전부, 노예는 없음. n.perm[직급번호] 가 있으면 기본값 대신 쓴다.
import { NATION } from './data.js';

export const rankIndex = (fame) => { let r = 0; NATION.ranks.forEach((x, k) => { if (fame >= x.min) r = k; }); return r; };
export const rankPerms = (n, r) => (n.perm && n.perm[r]) || NATION.perms.filter((q) => q.min !== undefined && r >= q.min).map((q) => q.k);
export function hasPerm(n, pid, fame, k) {
  if (!n) return false;
  if ((n.emp ?? n.emperor) === pid) return true;
  return rankPerms(n, rankIndex(fame || 0)).includes(k);
}
