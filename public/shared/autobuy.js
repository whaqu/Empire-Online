// 나라 땅에 지을 때 모자란 재료 자동 구매 (서버·브라우저 공통 계산). 나라 상점이 NATMARKET.autoRange 안에 있을 때.
import { RES, NATMARKET } from './data.js';
import { slotCenter } from './world.js';

// 내 위치 pos 에서 가까운, 다 지은 우리 나라 상점이 있는가
export function shopNear(parcels, nid, pos, now, slack = 0) {
  for (const [i, v] of parcels) {
    if (v.o !== 'n:' + nid) continue;
    for (let s = 0; s < v.b.length; s++) {
      const b = v.b[s];
      if (!b || b.k !== 'shop' || b.done > now) continue;
      const c = slotCenter(i, s);
      if (Math.hypot(pos.x - c.x, pos.y - c.y) <= NATMARKET.autoRange + slack) return true;
    }
  }
  return false;
}

// src 'nation': 국고 재료로 짓고 모자란 건 중앙 시장 값으로 국고 골드에서.
// src 'bag': 가방 재료로 짓고 모자란 건 국고(나라 판매가) → 나머지는 중앙 시장 값으로 내 골드에서.
export function autoPlan(cost, src, { bag = {}, stock = {}, price = () => 0, gold = 0 }) {
  const have = src === 'nation' ? stock : bag;
  const use = {}, nat = {}, market = {};
  let natPay = 0, marketPay = 0;
  for (const [r, n] of Object.entries(cost)) {
    use[r] = Math.min(n, Math.floor(have[r] || 0));
    let miss = n - use[r];
    if (miss > 0 && src === 'bag' && price(r) > 0) {
      const k = Math.min(miss, Math.floor(stock[r] || 0));
      if (k > 0) { nat[r] = k; natPay += k * price(r); miss -= k; }
    }
    if (miss > 0) { market[r] = miss; marketPay += miss * RES[r].buy; }
  }
  const total = natPay + marketPay;
  return { use, nat, market, natPay, total, short: total > 0, ok: total <= gold };
}
