// 🌱 나무 묘목 심기: 가방의 묘목 1개를 써서 내 앞 빈 칸에 PLANT.chance 확률로 나무를 자라게 한다. Game 에 붙는다.
// 심은 나무 = 노드 상태 { a, t, pl: 1, by: 심은 사람 } (id가 타일이라 위치·크기는 world.js가 같은 해시로 만든다).
import { PLANT, NODES, PLAYER } from '../public/shared/data.js';
import {
  posAt, tileAt, T, nodeAtTile, nodeIdAt, addPlanted, buildingAt, builtAt, nodeBlockAt, parcelIndex, parcelInfo, walkable,
} from '../public/shared/world.js';

export const plant = {
  // 칸(tx,ty)에 나무를 심을 수 있나: 마른 땅, 건물·기계·살아 있는 노드 없음, 내가 캘 수 있는 땅(주인 없음·내 땅·우리 나라 땅)
  plantable(p, tx, ty) {
    const t = tileAt(tx + 0.5, ty + 0.5);
    if (t !== T.GRASS && t !== T.FOREST && t !== T.SAND) return false;
    const cx = tx + 0.5, cy = ty + 0.5;
    if (!walkable(cx, cy) || builtAt(cx, cy)) return false;
    for (const [ax, ay] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (buildingAt(cx + ax, cy + ay)) return false;
    const nd = nodeAtTile(tx, ty);
    if (nd && !(nd.kind === 'tree' && this.nodeGone(nd.id))) return false;   // 베어 낸 나무 자리는 다시 심을 수 있다
    const i = parcelIndex(cx, cy), pc = this.parcels.get(i);
    if (pc) {
      if (pc.au) return false;
      if (!this.canGatherNode(p, { x: cx, y: cy })) return false;
    } else if (parcelInfo(i).kind === 'town') return false;
    return true;
  },

  c_planttree(p, m, now, conn) {
    if (conn.att.in) return '건물 안에서는 심을 수 없어요.';
    if ((p.bag.sapling || 0) < 1) return '나무 묘목이 없어요. 중앙 시장에서 살 수 있어요.';
    let mine = 0;
    for (const v of this.nodes.values()) if (v.pl && v.by === p.id && !v.g) mine++;
    if (mine >= PLANT.maxPerPlayer) return `심어 둔 나무가 너무 많아요 (최대 ${PLANT.maxPerPlayer}그루).`;
    this.settleGather(p, conn, now);
    const pos = posAt(conn.att.mv, now);
    // 바라보는 쪽(m.dx,m.dy)의 한 칸 앞을 우선, 없으면 가까운 칸
    let fx = Number(m.dx), fy = Number(m.dy);
    const fl = Math.hypot(fx, fy);
    if (Number.isFinite(fl) && fl > 0.01) { fx /= fl; fy /= fl; } else { fx = 0; fy = 0; }
    const want = { x: pos.x + fx * 1.8, y: pos.y + fy * 1.8 };
    let best = null, bd = Infinity;
    const R = Math.ceil(PLANT.reachMax);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const tx = Math.floor(pos.x) + dx, ty = Math.floor(pos.y) + dy;
      const d = Math.hypot(tx + 0.5 - pos.x, ty + 0.5 - pos.y);
      if (d < PLANT.reachMin || d > PLANT.reachMax) continue;
      const sc = Math.hypot(tx + 0.5 - want.x, ty + 0.5 - want.y);
      if (sc >= bd || !this.plantable(p, tx, ty)) continue;
      best = [tx, ty]; bd = sc;
    }
    if (!best) return '여기엔 심을 빈 땅이 없어요. 풀밭의 빈 곳으로 가 보세요.';
    p.bag.sapling -= 1; if (!p.bag.sapling) delete p.bag.sapling;
    this.mark('p:' + p.id);
    const rnd = (this.rand || Math.random)();
    if (rnd >= PLANT.chance) {
      this.toast(p.id, '🥀 묘목이 뿌리를 못 내리고 말라 버렸어요...');
      this.sendTo(p.id, this.me(p));
      return;
    }
    const id = nodeIdAt(best[0], best[1]);
    const fresh = addPlanted(id);
    this.nodes.set(id, { a: PLANT.startAmt, t: now, pl: 1, by: p.id });
    this.mark('nd:' + id);
    this.broadcast({ t: 'nd', id, a: PLANT.startAmt, at: now, ...(fresh ? { pl: 1 } : {}) });
    this.addXp(p, 3);
    this.toast(p.id, '🌳 나무가 자라기 시작했어요! (다 자라면 캘 수 있어요)');
    this.sendTo(p.id, this.me(p));
  },
};
