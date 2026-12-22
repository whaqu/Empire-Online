// 자원 땅: 숲·광산 땅을 산 주인 쪽만 캐고, 나무·바위를 철거(다 베어 없애기)할 수 있다. Game 에 붙는다.
import { PLANT, NODES, NATION } from '../public/shared/data.js';
import { nodeById, parcelIndex, parcelOrigin, posAt } from '../public/shared/world.js';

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
    const old = this.nodes.get(nd.id), placed = old && old.pl;
    const planter = placed && old.by === p.id && this.canGatherNode(p, nd);
    if (!planter && !this.canWorkLand(p, pc)) return '내 땅(또는 나라 땅)의 나무·바위만 철거할 수 있어요.';
    const tx = Math.floor(nd.x), ty = Math.floor(nd.y), o = parcelOrigin(i);
    if (pc && pc.fx && pc.fx.m.some((q) => q[0] === tx - o.x && q[1] === ty - o.y)) return '기계를 먼저 치우세요.';
    const pos = posAt(conn.att.mv, now);
    if (Math.hypot(pos.x - nd.x, pos.y - nd.y) > 3 + 0.8) return '더 가까이 가야 해요.';
    const { a, def } = this.nodeState(nd.id, now);
    const room = Math.max(0, this.capOf(p, now) - Object.values(p.bag).reduce((s, v) => s + v, 0));
    if (placed === 1) {   // 심은 나무: 자원 없이, 확률로 묘목만 회수
      this.dropPlaced(nd.id, tx, ty, now);
      const back = (this.rand || Math.random)() < PLANT.refund && room >= 1;
      if (back) { p.bag.sapling = (p.bag.sapling || 0) + 1; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
      this.toast(p.id, back ? '🌱 나무를 철거하고 묘목을 돌려받았어요.' : room < 1 ? '나무를 철거했어요 (가방이 가득 차 묘목은 못 챙겼어요).' : '🥀 나무를 철거했지만 묘목은 건지지 못했어요.');
      return;
    }
    const got = Math.min(Math.floor(a), room);
    if (got > 0) { p.bag[def.res] = (p.bag[def.res] || 0) + got; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    if (placed) this.dropPlaced(nd.id, tx, ty, now);
    else {
      this.nodes.set(nd.id, { a: 0, t: now, g: 1 });
      this.mark('nd:' + nd.id);
      this.broadcast({ t: 'nd', id: nd.id, a: 0, at: now, g: 1 });
    }
    this.toast(p.id, `${NODES[nd.kind].name}을(를) 철거했어요${got ? ` (+${got})` : ''}.`);
  },
};
