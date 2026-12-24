// 🚜 1회용 굴착기: 마차 상인에게서 빌려(p.exc), 내 땅에서 한 번 쓰면 나무·바위를 없앤다 (자원은 안 생김). Game 에 붙는다.
import { EXCAVATOR, PLAYER } from '../public/shared/data.js';
import { posAt, parcelCenter, nodeTile, nodeAtTile, removePlanted } from '../public/shared/world.js';
import { MERCHANT } from '../public/shared/travel.js';
import { excSum, needsClear } from '../public/shared/excavator.js';

export const excavator = {
  c_excbuy(p, m, now, conn) {
    const pos = posAt(conn.att.mv, now), k = m.n ?? 1;
    if (conn.att.in || Math.hypot(pos.x - MERCHANT.x, pos.y - MERCHANT.y) > PLAYER.interactRange) return '마을 동쪽의 마차 상인에게 가야 빌릴 수 있어요.';
    if (!Number.isInteger(k) || k < 1 || k > EXCAVATOR.max) return;
    const have = p.exc || 0;
    if (have + k > EXCAVATOR.max) return `굴착기는 ${EXCAVATOR.max}대까지 빌려 둘 수 있어요 (지금 ${have}대).`;
    if (p.gold < EXCAVATOR.cost * k) return `골드가 부족해요 (${EXCAVATOR.cost * k}골드).`;
    p.gold -= EXCAVATOR.cost * k; p.exc = have + k;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🚜 굴착기 ${k}대를 빌렸어요! (모두 ${p.exc}대) 내 땅에서 「굴착기 쓰기」를 누르세요.`);
  },
  c_excuse(p, m, now, conn) {
    if (!p.exc) return '빌린 굴착기가 없어요. 마차 상인에게서 빌릴 수 있어요.';
    if (conn.att.in || conn.att.tr || conn.att.sail) return;
    const list = m.list;
    if (!Array.isArray(list) || !list.length || list.length > EXCAVATOR.parcels || new Set(list).size !== list.length) return;
    const n = p.nation && this.nations.get(p.nation);
    const mine = (v) => v.o === 'p:' + p.id || (!!n && v.o === 'n:' + n.id && this.can(p, n, 'land'));
    const pos = posAt(conn.att.mv, now), gonef = (id) => this.nodeGone(id);
    for (const i of list) {
      const v = Number.isInteger(i) && this.parcels.get(i);
      if (!v || !mine(v)) return '내 땅(나라 땅은 땅 권한 필요)만 밀 수 있어요.';
      const c = parcelCenter(i);
      if (Math.hypot(pos.x - c.x, pos.y - c.y) > EXCAVATOR.reach) return '너무 먼 땅이에요. 가까이 가서 골라 주세요.';
      if (!needsClear(i, v, gonef)) return '이미 다 민 땅이 있어요.';
    }
    const plan = excSum(this.parcels, list, gonef), ids = new Set(plan.ids);
    for (const [pid, c] of this.online) {
      const q = this.players.get(pid);
      if (q && c.att.g && ids.has(c.att.g.node) && this.settleGather(q, c, now)) this.broadcast({ t: 'g', id: pid, node: null });
    }
    const gone = [], rm = [];
    for (const id of plan.ids) {
      const t = nodeTile(id);
      if ((this.nodes.get(id) || {}).pl) { removePlanted(id); rm.push(id); }   // 심은 것·탐사한 광맥
      if (nodeAtTile(t.x, t.y)) { this.nodes.set(id, { a: 0, t: now, g: 1 }); gone.push(id); } else this.nodes.delete(id);
      this.mark('nd:' + id);
    }
    p.exc -= 1;
    this.mark('p:' + p.id);
    this.broadcast({ t: 'clear', rm, gone, at: now });
    for (const i of list) {   // 덤불·자갈도 밀린 땅
      this.parcels.get(i).clr = 1;
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🚜 땅 ${list.length}곳을 밀었어요 (나무 ${plan.tree} · 바위 ${plan.rock} · 광맥 ${plan.vein}). 남은 굴착기 ${p.exc}대`);
  },
};
