// 자원 땅: 숲·광산 땅을 산 주인 쪽만 캐고, 나무·바위를 철거(다 베어 없애기)할 수 있다. Game 에 붙는다.
import { NODES, NATION } from '../public/shared/data.js';
import { nodeById, parcelIndex, posAt } from '../public/shared/world.js';

const rankOf = (fame) => { let r = 0; NATION.ranks.forEach((x, k) => { if (fame >= x.min) r = k; }); return r; };

export const landRes = {
  // 이 노드를 캘 수 있나: 주인 없는 땅이면 누구나, 개인 땅이면 주인, 나라 땅이면 그 나라 사람
  canGatherNode(p, nd) {
    const pc = this.parcels.get(parcelIndex(nd.x, nd.y));
    if (!pc) return true;
    if (pc.o === 'p:' + p.id) return true;
    return !!(p.nation && pc.o === 'n:' + p.nation);
  },
  // 땅을 고칠 수 있는 사람(철거·기계): 개인 땅 주인, 나라 땅은 황제·기사 이상·건축 허락 받은 사람
  canWorkLand(p, pc) {
    if (!pc) return false;
    if (pc.o === 'p:' + p.id) return true;
    const n = p.nation && this.nations.get(p.nation);
    if (!n || pc.o !== 'n:' + n.id) return false;
    return n.emperor === p.id || rankOf(p.fame) >= NATION.buildRankMin || (n.fbok || []).includes(p.id);
  },
  nodeGone(id) { const st = this.nodes.get(id); return !!(st && st.g); },

  // 철거: 남은 양을 가방에(넘치면 버림) 넣고 영영 없앤다
  c_clearnode(p, m, now, conn) {
    const nd = nodeById(m.node);
    if (!nd || this.nodeGone(nd.id)) return;
    const i = parcelIndex(nd.x, nd.y), pc = this.parcels.get(i);
    if (!this.canWorkLand(p, pc)) return '내 땅(또는 나라 땅)의 나무·바위만 철거할 수 있어요.';
    const pos = posAt(conn.att.mv, now);
    if (Math.hypot(pos.x - nd.x, pos.y - nd.y) > 3 + 0.8) return '더 가까이 가야 해요.';
    const { a, def } = this.nodeState(nd.id, now);
    const room = Math.max(0, this.capOf(p, now) - Object.values(p.bag).reduce((s, v) => s + v, 0));
    const got = Math.min(Math.floor(a), room);
    if (got > 0) { p.bag[def.res] = (p.bag[def.res] || 0) + got; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    const old = this.nodes.get(nd.id);
    this.nodes.set(nd.id, { a: 0, t: now, g: 1, ...(old && old.pl ? { pl: 1, by: old.by } : {}) });
    this.mark('nd:' + nd.id);
    this.broadcast({ t: 'nd', id: nd.id, a: 0, at: now, g: 1 });
    this.toast(p.id, `${NODES[nd.kind].name}을(를) 철거했어요${got ? ` (+${got})` : ''}.`);
  },
};
