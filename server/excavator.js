// 🚜 1회용 굴착기: 마차 상인에게서 빌려(p.exc), 내 땅에서 한 번 쓰면 나무·바위를 없앤다 (자원은 안 생김). Game 에 붙는다.
import { EXCAVATOR, PLAYER } from '../public/shared/data.js';
import { posAt, parcelIndex, nodeTile, nodeAtTile, removePlanted } from '../public/shared/world.js';
import { MERCHANT } from '../public/shared/travel.js';
import { excPlan } from '../public/shared/excavator.js';

export const excavator = {
  c_excbuy(p, m, now, conn) {
    const pos = posAt(conn.att.mv, now);
    if (conn.att.in || Math.hypot(pos.x - MERCHANT.x, pos.y - MERCHANT.y) > PLAYER.interactRange) return '마을 동쪽의 마차 상인에게 가야 빌릴 수 있어요.';
    if (p.exc) return '이미 빌린 굴착기가 있어요. 먼저 써 주세요.';
    if (p.gold < EXCAVATOR.cost) return `골드가 부족해요 (${EXCAVATOR.cost}골드).`;
    p.gold -= EXCAVATOR.cost; p.exc = 1;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, '🚜 굴착기를 빌렸어요! 내 땅에 서서 「굴착기 쓰기」를 누르세요.');
  },
  c_excuse(p, m, now, conn) {
    if (!p.exc) return '빌린 굴착기가 없어요. 마차 상인에게서 빌릴 수 있어요.';
    if (conn.att.in || conn.att.tr || conn.att.sail) return;
    const pos = posAt(conn.att.mv, now);
    if (!Number.isInteger(m.i) || parcelIndex(pos.x, pos.y) !== m.i) return '치울 땅 위에 서 주세요.';
    const n = p.nation && this.nations.get(p.nation);
    const mine = (v) => v.o === 'p:' + p.id || (!!n && v.o === 'n:' + n.id && this.can(p, n, 'land'));
    const plan = excPlan(this.parcels, m.i, mine, (id) => this.nodeGone(id));
    if (!plan.ids.length) return '없앨 나무나 바위가 있는 내 땅이 없어요.';
    const ids = new Set(plan.ids);
    for (const [pid, c] of this.online) {
      const q = this.players.get(pid);
      if (q && c.att.g && ids.has(c.att.g.node) && this.settleGather(q, c, now)) this.broadcast({ t: 'g', id: pid, node: null });
    }
    const gone = [], rm = [];
    for (const id of plan.ids) {
      const t = nodeTile(id);
      if ((this.nodes.get(id) || {}).pl) { removePlanted(id); rm.push(id); }   // 심은 것
      if (nodeAtTile(t.x, t.y)) { this.nodes.set(id, { a: 0, t: now, g: 1 }); gone.push(id); } else this.nodes.delete(id);
      this.mark('nd:' + id);
    }
    p.exc = 0;
    this.mark('p:' + p.id);
    this.broadcast({ t: 'clear', rm, gone, at: now });
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🚜 땅 ${plan.list.length}곳에서 나무 ${plan.tree}그루, 바위 ${plan.rock}개를 치웠어요.`);
  },
};
