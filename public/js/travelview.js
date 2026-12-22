// 🐎⛴ 교통 그리기: 마차 상인, 항구(부두·정박한 배)와 항구 자리 표지판, 말 탄 사람, 페리·크루즈.
import { hex } from './models.js';
import { travelModels } from './travelmodels.js';
import { WATER_Y, groundH } from './terrain.js';
import { MERCHANT, harborList } from '../shared/travel.js';
import { S } from './state.js';

export class TravelView {
  constructor(r) {
    this.r = r; this.m = {};
    for (const [k, geo] of Object.entries(travelModels())) this.m[k] = r.mesh(geo, 4);
  }
  // 매 프레임: 고정물부터 채우고, 사람 그리기 동안 rider/ship 이 더 넣은 뒤 end()
  begin(t, inView, colorOf) {
    const r = this.r, m = this.m;
    for (const k in m) r.begin(m[k]);
    if (inView(MERCHANT.x, MERCHANT.y)) {
      const y = groundH(MERCHANT.x, MERCHANT.y);
      r.add(m.stall, MERCHANT.x, y, MERCHANT.y, -0.5, 1, 1, 1, 0.95);
      r.add(m.horse, MERCHANT.x + 0.2, groundH(MERCHANT.x + 0.2, MERCHANT.y + 1.6), MERCHANT.y + 1.6, -1.2, 0.8, 0.6, 0.3, 0.95);
    }
    harborList().forEach((h, k) => {
      const lv = S.ports[k] || 0, v = S.parcels.get(h.parcel), col = v && v.o.startsWith('n:') ? colorOf(v.o.slice(2)) : hex('#8f7f62');
      for (const [land, sea] of [[h.isle, h.isleSea], [h.main, h.mainSea]]) {
        if (!inView(land.x, land.y)) continue;
        const rot = Math.atan2(sea.x - land.x, sea.y - land.y);
        if (!lv) { if (land === h.isle) r.add(m.sign, land.x, groundH(land.x, land.y), land.y, rot, 1, 1, 1, 1); continue; }
        const y = Math.max(WATER_Y + 0.22, groundH(land.x, land.y) + 0.05);
        r.add(m.pier, land.x, y, land.y, rot, col[0], col[1], col[2], 1);
        // 정박한 배: 부두 옆 물 위
        const sx = sea.x + Math.cos(rot) * 1.6, sz = sea.y - Math.sin(rot) * 1.6, bob = Math.sin(t * 1.7 + k) * 0.03;
        if (lv > 1) r.add(m[lv > 2 ? 'cruise' : 'ferry'], sx, WATER_Y + bob, sz, rot, col[0], col[1], col[2], 0.8);
      }
    });
  }
  // 말 탄 사람: 말(과 마차)을 그리고 사람이 올라갈 높이를 돌려준다
  rider(p, y, col, t) {
    const r = this.r, amp = p.amp || 0;
    r.add(this.m.horse, p.sx, y, p.sy, p.rot, col[0], col[1], col[2], 1, t * 11, amp, 0);
    if (p.rk === 'cart') r.add(this.m.cart, p.sx, y, p.sy, p.rot, col[0], col[1], col[2], 1);
    return y + 0.52 + Math.abs(Math.sin(t * 11)) * 0.06 * Math.min(1, amp);
  }
  // 항구에서 탄 배 (sh = 항구 단계). 1단계(나룻배)는 평소 돛배를 쓴다 → false
  ship(p, col, bob) {
    const lv = p.mv.sh;
    if (!(lv > 1)) return false;
    this.r.add(this.m[lv > 2 ? 'cruise' : 'ferry'], p.sx, WATER_Y + bob, p.sy, p.rot, col[0], col[1], col[2], 1);
    return true;
  }
  end() { for (const k in this.m) this.r.upload(this.m[k]); }
  draw() { for (const k in this.m) this.r.draw(this.m[k]); }
}
