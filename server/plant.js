// 🌱 묘목 심기 · ⛏ 광맥 탐사기 · 심은 것 철거. Game 에 붙는다.
// 놓은 것 = 노드 상태 { a, t, pl: 종류(1 나무 2 바위 3 석탄 4 철광), by: 놓은 사람 } (id가 타일이라 위치·크기는 world.js가 같은 해시로 만든다).
import { PLANT, PROSPECT, NODES } from '../public/shared/data.js';
import { posAt, nodeIdAt, addPlanted, removePlanted, nodeAtTile, parcelIndex, nodeTile, NODE_KINDS } from '../public/shared/world.js';
import { placeBlock, PLACE_WHY } from '../public/shared/plant.js';

export const plant = {
  // 칸을 골라 놓기 전 공통 검사. 문제가 있으면 안내 문장
  placeCheck(p, m, now, conn, item, vein) {
    if (conn.att.in) return '건물 안에서는 할 수 없어요.';
    if ((p.bag[item] || 0) < 1) return vein ? '광맥 탐사기가 없어요. 중앙 시장에서 살 수 있어요.' : '나무 묘목이 없어요. 중앙 시장에서 살 수 있어요.';
    const tx = m.x, ty = m.y;
    if (!Number.isInteger(tx) || !Number.isInteger(ty)) return '격자에서 칸을 골라 주세요.';
    const pos = posAt(conn.att.mv, now), d = Math.hypot(tx + 0.5 - pos.x, ty + 0.5 - pos.y);
    if (d > PLANT.reach) return '더 가까이 가야 해요.';
    if (d < PLANT.tooClose) return '내가 서 있는 칸에는 놓을 수 없어요.';
    const why = placeBlock(tx, ty, this.parcels.get(parcelIndex(tx + 0.5, ty + 0.5)), p.id, p.nation, (id) => this.nodeGone(id), vein);
    if (why) return PLACE_WHY[why];
    // 광맥은 땅마다, 나무는 사람마다 한도
    const at = parcelIndex(tx + 0.5, ty + 0.5);
    let n = 0;
    for (const [id, v] of this.nodes) {
      if (!v.pl || v.g || (v.pl > 1) !== vein) continue;
      if (vein) { const t = nodeTile(id); if (parcelIndex(t.x + 0.5, t.y + 0.5) === at) n++; }
      else if (v.by === p.id) n++;
    }
    if (vein && n >= PROSPECT.maxPerParcel) return `한 땅에 광맥은 ${PROSPECT.maxPerParcel}개까지예요. 다른 땅에 놓아 보세요.`;
    if (!vein && n >= PLANT.maxPerPlayer) return `심어 둔 나무가 너무 많아요 (최대 ${PLANT.maxPerPlayer}개).`;
    return null;
  },
  useItem(p, item) { p.bag[item] -= 1; if (!p.bag[item]) delete p.bag[item]; this.mark('p:' + p.id); },
  putPlaced(p, tx, ty, pl, amount, now) {
    const id = nodeIdAt(tx, ty);
    removePlanted(id);
    addPlanted(id, pl);
    this.nodes.set(id, { a: amount, t: now, pl, by: p.id });
    this.mark('nd:' + id);
    this.broadcast({ t: 'nd', id, a: amount, at: now, pl, by: p.id });
  },

  c_planttree(p, m, now, conn) {
    const err = this.placeCheck(p, m, now, conn, 'sapling', false);
    if (err) return err;
    this.useItem(p, 'sapling');
    if ((this.rand || Math.random)() >= PLANT.chance) this.toast(p.id, '🥀 묘목이 뿌리를 못 내리고 말라 버렸어요...');
    else {
      this.putPlaced(p, m.x, m.y, 1, PLANT.startAmt, now);
      this.addXp(p, 3);
      this.toast(p.id, '🌳 나무가 자라기 시작했어요! (다 자라면 캘 수 있어요)');
    }
    this.sendTo(p.id, this.me(p));
  },

  c_prospect(p, m, now, conn) {
    const err = this.placeCheck(p, m, now, conn, 'prospector', true);
    if (err) return err;
    this.useItem(p, 'prospector');
    let r = (this.rand || Math.random)(), kind = 'ore';
    for (const [k, w] of Object.entries(PROSPECT.kinds)) { if (r < w) { kind = k; break; } r -= w; }
    this.putPlaced(p, m.x, m.y, NODE_KINDS.indexOf(kind) + 1, PROSPECT.startAmt, now);
    this.addXp(p, 3);
    this.toast(p.id, `⛏ ${NODES[kind].name}을(를) 찾았어요!`);
    this.sendTo(p.id, this.me(p));
  },

  // 놓은 것을 월드에서 없앤다: 캐던 사람은 먼저 정산, 밑에 자연 노드가 있던 칸이면 '베어 냄'으로 남긴다
  dropPlaced(id, tx, ty, now) {
    for (const [pid, c] of this.online) {
      const q = this.players.get(pid);
      if (q && c.att.g && c.att.g.node === id && this.settleGather(q, c, now)) this.broadcast({ t: 'g', id: pid, node: null });
    }
    removePlanted(id);
    const under = !!nodeAtTile(tx, ty);
    if (under) this.nodes.set(id, { a: 0, t: now, g: 1 }); else this.nodes.delete(id);
    this.mark('nd:' + id);
    this.broadcast({ t: 'nd', id, rm: 1, at: now, ...(under ? { g: 1 } : {}) });
  },
};
