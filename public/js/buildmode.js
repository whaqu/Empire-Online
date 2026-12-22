// 건설 모드: 종류별 건물 목록 → 고르면 땅 칸 위에 실제 모양이 반투명하게 → 칸을 누르고 「여기에 짓기」.
// 판정은 서버(c_build). 여기서는 고르기·미리보기·명령만.
import { FACTORY, BUILDINGS, FREEBUILD, WALKIN, NATION, RES, PLANT, PORT } from '../shared/data.js';
import { parcelIndex, parcelOrigin, slotCenter } from '../shared/world.js';
import { harborList } from '../shared/travel.js';
import { walkinGeo } from '../shared/interior.js';
import { regionSlots } from '../shared/freebuild.js';
import { S, myNation, now } from './state.js';
import { goalBtn } from './goal.js';
import { autoPlan, shopNear } from '../shared/autobuy.js';

const CATS = [
  ['grow', '🌱 묘목·광맥', []],
  ['home', '🏠 주거', ['house', 'farm']],
  ['make', '⚒ 생산', ['warehouse', 'sawmill', 'smelter', 'workshop', 'mill']],
  ['shop', '🛒 상업', ['shop', 'tavern']],
  ['war', '⚔ 군사', ['barracks', 'tower', 'cannon', 'guard', 'wall']],
  ['etc', '✨ 특수', []],
  ['bp', '📜 설계도', []],
];
const ICON = { house: '🏠', farm: '🌾', warehouse: '📦', sawmill: '🪵', smelter: '🔥', workshop: '⚙', mill: '🌬', shop: '🛒', tavern: '🍺', barracks: '🪖', tower: '🗼', cannon: '💣', guard: '🛡', wall: '🧱' };
const rankOf = (fame) => { let r = 0; NATION.ranks.forEach((x, k) => { if (fame >= x.min) r = k; }); return r; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class BuildMode {
  constructor(ui, scene) {
    this.ui = ui; this.scene = scene;
    this.active = false; this.cat = 'home'; this.k = 'house'; this.sz = '1'; this.slot = null;
    this.el = document.createElement('div');
    this.el.id = 'buildbar'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.click(e));
    window.addEventListener('keydown', (e) => { if (this.active && e.key === 'Escape') this.close(); });
  }
  harbor() { return harborList().findIndex((h) => h.parcel === this.i); }
  // 이 땅에서 내가 지을 수 있는 종류와 재료 출처
  rules() {
    const v = S.parcels.get(this.i), n = myNation();
    const held = v && v.h && v.h.p === S.you;
    const ours = n && v && v.o === 'n:' + n.id;
    const mine = v && v.o === 'p:' + S.you;
    const canNation = ours && (n.emp === S.you || rankOf(S.me.fame) >= NATION.buildRankMin);
    return { v, n, held, ours, mine, canNation };
  }
  allowed(k) {
    const { held, ours, mine, canNation } = this.rules(), def = BUILDINGS[k];
    if (held) return def.holdable ? 'bag' : null;
    if (mine) return def.personal ? 'bag' : null;
    if (ours) return def.personal && !canNation ? null : canNation ? 'nation' : null;
    return null;
  }
  open(i, slot) {
    this.active = true; this.i = i; this.slot = slot ?? null;
    document.body.classList.add('buildmode');
    this.el.classList.remove('hidden');
    // 처음 고를 것: 지을 수 있는 첫 건물
    const first = CATS.flatMap((c) => c[2]).find((k) => this.allowed(k));
    if (first && !this.allowed(this.k)) { this.k = first; this.cat = CATS.find((c) => c[2].includes(first))[0]; }
    this.updateGhost();
    this.render(true);
  }
  close() {
    this.active = false; this.scene.ghost = null;
    document.body.classList.remove('buildmode');
    this.el.classList.add('hidden');
  }
  slotOf(x, z) {
    if (parcelIndex(x, z) !== this.i) return null;
    const o = parcelOrigin(this.i), half = 4;
    return Math.min(1, Math.floor((x - o.x) / half)) + 2 * Math.min(1, Math.floor((z - o.y) / half));
  }
  hover(x, z) { if (!this.active) return; const s = this.slotOf(x, z); if (this.cat !== 'grow' && this.cat !== 'bp' && s !== null && s !== this.slot) { this.hoverSlot = s; this.updateGhost(s); } }
  tap(x, z) {
    const s = this.slotOf(x, z);
    if (s === null) { this.ui.toast('이 땅 안의 칸을 눌러 주세요.', 'err'); return; }
    if (s === this.slot && this.can().ok) { this.build(); return; }   // 같은 칸 두 번 = 짓기
    this.slot = s; this.updateGhost(); this.render(true);
  }
  // 고른 크기에서 실제로 쓰는 칸들 (왼쪽 위 칸 s0)
  region(slot = this.slot) {
    const def = BUILDINGS[this.k];
    if (slot === null || slot === undefined) return null;
    if (!def.walkin) return { s0: slot, slots: [slot] };
    for (const s0 of [slot, slot - 1, slot - 2, slot - 3, 0]) {
      if (s0 < 0) continue;
      const sl = regionSlots(this.sz, s0);
      if (sl && sl.includes(slot)) return { s0, slots: sl };
    }
    return null;
  }
  can() {
    const src = this.allowed(this.k), def = BUILDINGS[this.k];
    if (!src) return { ok: false, why: '이 땅에서는 지을 수 없는 건물이에요.' };
    const rg = this.region();
    if (!rg) return { ok: false, why: '칸을 골라 주세요.' };
    const v = S.parcels.get(this.i);
    if (rg.slots.some((q) => v.b[q])) return { ok: false, why: '고른 칸에 이미 건물이 있어요.' };
    if (v.fx && v.fx.m.some((mm) => mm[2] !== 'field' && rg.slots.includes((mm[0] >> 2) + 2 * (mm[1] >> 2)))) return { ok: false, why: '공장 기계가 있는 칸이에요.' };
    const mult = def.walkin ? WALKIN.costMult[this.sz] : 1;
    const box = src === 'bag' ? S.me.bag : (S.nx ? S.nx.stock : {});
    const plan = this.plan(def, mult, src);
    if (plan.short && !plan.auto) for (const [k, x] of Object.entries(def.cost)) if ((box[k] || 0) < x * mult) return { ok: false, why: `${src === 'bag' ? '가방' : '국고'}에 ${RES[k].name}이(가) 부족해요 (${x * mult}).` };
    if (plan.short && !plan.ok) return { ok: false, why: `${src === 'bag' ? '' : '국고 '}골드가 부족해요 (재료 사는 데 ${plan.total}골드).` };
    return { ok: true, rg, mult, src, buy: plan.short ? plan.total : 0 };
  }
  // 모자란 재료 자동 구매 계산 (나라 땅 + 가까운 나라 상점)
  plan(def, mult, src) {
    const { n, v } = this.rules(), nx = S.nx;
    const cost = Object.fromEntries(Object.entries(def.cost).map(([r, x]) => [r, x * mult]));
    const plan = autoPlan(cost, src, { bag: S.me.bag, stock: nx ? nx.stock : {}, price: (r) => (nx && nx.mk ? nx.mk[r] || 0 : 0), gold: src === 'bag' ? S.me.gold : (nx ? nx.gold : 0) });
    const pos = this.ui.myPos();
    plan.auto = !!(n && nx && v && v.o === 'n:' + n.id && pos && shopNear(S.parcels, n.id, pos, now()));
    return plan;
  }
  updateGhost(slot = this.slot) {
    const def = BUILDINGS[this.k], rg = this.region(slot);
    if (!rg) { this.scene.ghost = null; return; }
    const v = S.parcels.get(this.i);
    const free = !rg.slots.some((q) => v && v.b[q]);
    const ok = free && !!this.allowed(this.k);
    if (def.walkin) {
      const g = walkinGeo(this.i, rg.s0, { k: this.k, x: { sz: this.sz } });
      this.scene.ghost = { walkin: true, k: this.k, sz: this.sz, x: g.cx, z: g.cy, K: g.K, g, ok };
    } else {
      const c = slotCenter(this.i, rg.s0);
      this.scene.ghost = { walkin: false, k: this.k, x: c.x, z: c.y, ok };
    }
  }
  build() {
    const c = this.can();
    if (!c.ok) { this.ui.toast(c.why, 'err'); return; }
    this.ui.send({ t: 'build', i: this.i, s: c.rg.s0, k: this.k, size: BUILDINGS[this.k].walkin ? this.sz : undefined });
    this.slot = null; this.scene.ghost = null;
    this.render(true);
  }
  click(e) {
    const b = e.target.closest('[data-b]');
    if (!b) return;
    const a = b.dataset.b;
    if (a === 'cat') { this.cat = b.dataset.c; const k = CATS.find((c) => c[0] === this.cat)[2].find((x) => this.allowed(x)); if (k) this.k = k; }
    else if (a === 'k') this.k = b.dataset.k;
    else if (a === 'sz') this.sz = b.dataset.z;
    else if (a === 'go') { this.build(); return; }
    else if (a === 'done') { this.close(); return; }
    else if (a === 'place') {
      const key = b.dataset.k === 'vein' ? 'prospector' : 'sapling';
      if (!(S.me.bag[key] > 0)) { this.ui.toast('중앙 마을 시장에서 먼저 사세요.', 'err'); return; }
      this.close(); this.ui.pm.open(b.dataset.k); return;
    }
    else if (a === 'port') { this.ui.send({ t: 'port', k: this.harbor() }); return; }
    else if (a === 'bpuse') { const k = b.dataset.k; this.close(); this.ui.fxe.open(this.i); this.ui.fxe.k = k; this.ui.fxe.render(true); return; }
    else if (a === 'fx') { this.close(); this.ui.fxe.open(this.i); return; }
    else if (a === 'fb') { this.close(); this.ui.sel = { type: 'parcel', i: this.i, slot: this.slot ?? 0 }; this.ui.open('build'); return; }
    this.updateGhost(); this.render(true);
  }
  render(force) {
    if (!this.active) return;
    const v = S.parcels.get(this.i);
    if (!v) { this.close(); return; }
    const { n } = this.rules();
    const cats = CATS.map(([c, name]) => `<button class="bcat ${this.cat === c ? 'on' : ''}" data-b="cat" data-c="${c}">${name}</button>`).join('');
    let cards = '';
    if (this.cat === 'bp') {
      const have = Object.entries(S.me.bp || {}).filter(([k, c]) => c > 0 && FACTORY.kinds[k]);
      cards = have.map(([k, c]) => `<button class="bcard" data-b="bpuse" data-k="${k}"><span class="bi">${FACTORY.kinds[k].icon}</span><b>${FACTORY.kinds[k].name}</b><small>📜 ${c}장 · 🔁 교환해서 놓기</small></button>`).join('')
        || '<small class="desc">보관한 설계도가 없어요. 놓인 기계를 눌러 「📥 보관」하면 여기에 생겨요.</small>';
    } else if (this.cat === 'grow') {
      const card = (kind, key, icon, name, sub) => { const c = S.me.bag[key] || 0; return `<button class="bcard ${c ? '' : 'locked'}" data-b="place" data-k="${kind}"><span class="bi">${icon}</span><b>${name}</b><small>${c ? `<i class="ri ri-${key}"></i>${c}개 · ${sub}` : '중앙 시장에서 사요'}</small></button>`; };
      cards = card('tree', 'sapling', '🌱', '묘목 심기', `${Math.round(PLANT.chance * 100)}% 확률`) + card('vein', 'prospector', '⛏', '광맥 탐사', '랜덤 광맥');
    } else if (this.cat === 'etc') {
      const fbOk = !n || n.emp === S.you || (n.fbok || []).includes(S.you);
      cards = `<button class="bcard" data-b="fx"><span class="bi">🏭</span><b>공장·농장·철도</b><small>채굴기·컨베이어·밭·선로·역</small></button>
        ${this.harbor() >= 0 ? `<button class="bcard" data-b="port"><span class="bi">⚓</span><b>항구</b><small>${PORT.levels[S.ports[this.harbor()] || 0] ? `${PORT.levels[S.ports[this.harbor()] || 0].name} · 항구 표지판 근처에서` : '가장 큰 항구예요'}</small></button>` : ''}
        ${fbOk ? '<button class="bcard" data-b="fb"><span class="bi">🧱</span><b>자유 건축</b><small>블록으로 원하는 모양</small></button>' : ''}`;
    } else {
      for (const k of CATS.find((c) => c[0] === this.cat)[2]) {
        const def = BUILDINGS[k], src = this.allowed(k);
        const box = src === 'bag' ? S.me.bag : (S.nx ? S.nx.stock : {});
        const mult = def.walkin ? WALKIN.costMult[this.sz] : 1;
        const enough = src && Object.entries(def.cost).every(([r, x]) => (box[r] || 0) >= x * mult);
        const cost = Object.entries(def.cost).map(([r, x]) => `<i class="ri ri-${r}"></i>${x * mult}`).join(' ');
        cards += `<button class="bcard ${this.k === k ? 'on' : ''} ${src ? (enough ? '' : 'poor') : 'locked'}" data-b="k" data-k="${k}" title="${esc(this.ui.kindDesc(k))}">
          <span class="bi">${ICON[k] || '🏗'}</span><b>${def.name}</b><small>${src ? cost : '🔒 ' + (def.personal ? '내 땅' : '나라 땅·기사 이상')}</small></button>`;
      }
    }
    const def = BUILDINGS[this.k], c = this.can();
    const plain = this.cat === 'etc' || this.cat === 'grow' || this.cat === 'bp';   // 건물이 아닌 칸
    const sizes = def.walkin && !plain ? `<div class="bsz">${Object.keys(FREEBUILD.sizes).map((z) => `<button class="btn small ${this.sz === z ? 'primary' : ''}" data-b="sz" data-z="${z}">${FREEBUILD.sizes[z].name.replace(/ \(.*\)/, '')} ×${WALKIN.costMult[z]}</button>`).join('')}</div>` : '';
    const info = plain ? '' : `<div class="binfo"><b>${ICON[this.k] || ''} ${def.name}</b> · ${this.ui.kindDesc(this.k) || ''} · ${def.time}초 · ${c.src === 'nation' || (!c.ok && this.allowed(this.k) === 'nation') ? '국고' : '내 가방'}${c.buy ? ' + 모자란 재료 자동 구매' : ''}</div>`;
    const go = plain ? '' : `<button class="btn ${c.ok ? 'primary' : ''} bgo" data-b="go" ${c.ok ? '' : 'disabled'}>${c.ok ? c.buy ? `🛒 재료 ${c.buy}골드에 사서 짓기` : '🔨 여기에 짓기' : this.slot === null ? '👆 땅의 칸을 누르세요' : esc(c.why)}</button>`;
    const src = this.allowed(this.k), mult = def.walkin ? WALKIN.costMult[this.sz] : 1;
    const gather = plain || !src ? '' : goalBtn(def.name + ' 짓기', Object.fromEntries(Object.entries(def.cost).map(([r, x]) => [r, x * mult])), src);
    const html = `<div class="bhead"><b>🔨 건설</b><div class="bcats">${cats}</div><button class="btn small" data-b="done">닫기</button></div>
      <div class="bcards">${cards}</div>${info}${sizes}<div class="brow">${go}</div>${gather}`;
    if (force || html !== this.html) { this.html = html; this.el.innerHTML = html; }
  }
}
