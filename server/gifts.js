// 🎁 운영자 선물 (data.js GIFTS): 서버가 시작할 때와 접속할 때, 아직 안 받은 선물을 한 번만 준다.
// 가방 칸 한도와 상관없이 넣는다 (운영자가 주는 것).
import { GIFTS, NATION, BAG_TIERS } from '../public/shared/data.js';

export const gifts = {
  giveGifts(p) {
    if (!p || p.ai) return;
    for (const g of GIFTS) {
      if (g.name !== p.name || (p.gifts || []).includes(g.id)) continue;
      const add = g.found ? NATION.foundCost : (g.give || {});
      const got = [];
      if (g.bagMax) p.bagLv = BAG_TIERS.length;
      for (const [k, v] of Object.entries(add)) {
        if (k === 'gold') p.gold += v; else p.bag[k] = (p.bag[k] || 0) + v;
        got.push(`${k} ${v}`);
      }
      p.gifts = [...(p.gifts || []), g.id];
      this.mark('p:' + p.id);
      if (this.online && this.online.has(p.id)) { this.sendTo(p.id, this.me(p)); this.toast(p.id, `🎁 선물이 도착했어요! ${g.msg || '나라를 세울 재료예요.'}`); }
    }
  },
  giveAllGifts() { for (const p of this.players.values()) this.giveGifts(p); },
};
