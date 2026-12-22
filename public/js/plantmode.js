// 🌱⛏ 묘목·광맥 놓기: 내 땅 8x8 격자를 띄우고, 고른 칸에 딱 맞춰 놓는다. 판정은 서버(server/plant.js).
import { PLANT } from '../shared/data.js';
import { parcelIndex, parcelOrigin } from '../shared/world.js';
import { placeBlock, PLACE_WHY } from '../shared/plant.js';
import { S, myNation } from './state.js';

export class PlantMode {
  constructor(ui, scene) {
    this.ui = ui; this.scene = scene; this.active = false; this.kind = 'tree'; this.pick = null;
    this.el = document.createElement('div');
    this.el.id = 'plantbar'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-f]');
      if (!a) return;
      if (a.dataset.f === 'done') this.close(); else this.put();
    });
    window.addEventListener('keydown', (e) => { if (this.active && e.key === 'Escape') this.close(); });
  }
  get item() { return this.kind === 'vein' ? 'prospector' : 'sapling'; }
  open(kind) {
    this.kind = kind; this.active = true; this.pick = null; this.html = '';
    this.ui.select(null);
    this.scene.fx.plant = this;
    document.body.classList.add('fxmode');
    this.el.classList.remove('hidden');
    this.render();
    this.ui.toast('초록 칸을 누르면 그 칸에 놓아요', 'ok');
  }
  close() {
    this.active = false; this.scene.fx.plant = null;
    document.body.classList.remove('fxmode');
    this.el.classList.add('hidden');
  }
  why(tx, ty) {
    const v = S.parcels.get(parcelIndex(tx + 0.5, ty + 0.5)), me = this.ui.myPos(), n = myNation();
    const d = Math.hypot(tx + 0.5 - me.x, ty + 0.5 - me.y);
    const gone = (id) => !!(S.nodes.get(id) || {}).g;
    return placeBlock(tx, ty, v, S.you, n && n.id, gone, this.kind === 'vein') || (d < PLANT.tooClose || d > PLANT.reach ? 'far' : null);
  }
  // 격자에 보여줄 8x8 (서 있는 땅)과, 고른 칸: 가리킨 칸 > 바라보는 쪽에 가장 가까운 빈 칸
  view() {
    const me = this.ui.myPos(), i = parcelIndex(me.x, me.y), o = parcelOrigin(i);
    const f = this.ui.facing ? this.ui.facing() : { dx: 0, dy: 0 };
    const wx = me.x + f.dx * 1.5, wy = me.y + f.dy * 1.5;
    const cells = [];
    let best = null, bd = Infinity;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const tx = o.x + x, ty = o.y + y, why = this.why(tx, ty);
      cells.push({ tx, ty, why });
      const d = Math.hypot(tx + 0.5 - wx, ty + 0.5 - wy);
      if (!why && d < bd) { bd = d; best = { tx, ty }; }
    }
    if (this.pick && (parcelIndex(this.pick.tx, this.pick.ty) !== i || this.why(this.pick.tx, this.pick.ty))) this.pick = null;
    this.sel = this.pick || best;
    return { cells, sel: this.sel };
  }
  hover(x, z) { if (this.active) { const tx = Math.floor(x), ty = Math.floor(z); this.pick = this.why(tx, ty) ? null : { tx, ty }; } }
  tap(x, z) {
    const tx = Math.floor(x), ty = Math.floor(z), why = this.why(tx, ty);
    if (why) { this.ui.toast(PLACE_WHY[why] || '이 땅 안의 가까운 칸을 눌러 주세요.', 'err'); return; }
    this.send(tx, ty);
  }
  put() {
    this.view();
    if (!this.sel) { this.ui.toast('여기엔 놓을 빈 칸이 없어요. 내(나라) 땅의 빈 곳으로 가 보세요.', 'err'); return; }
    this.send(this.sel.tx, this.sel.ty);
  }
  send(tx, ty) { this.pick = null; this.ui.send({ t: this.kind === 'vein' ? 'prospect' : 'planttree', x: tx, y: ty }); }
  render() {
    if (!this.active) return;
    const n = (S.me && S.me.bag[this.item]) || 0;
    if (!n || S.inside) { this.close(); return; }
    const vein = this.kind === 'vein';
    const html = `<b>${vein ? '⛏ 광맥 탐사' : '🌱 묘목 심기'}</b><small>${vein ? `탐사기 ${n}개 · 랜덤 광맥` : `묘목 ${n}개 · ${Math.round(PLANT.chance * 100)}% 확률`} · 초록=가능 빨강=불가</small>
      <button class="btn primary" data-f="put">${vein ? '여기 탐사' : '여기 심기'}</button><button class="btn" data-f="done">완료</button>`;
    if (html !== this.html) { this.html = html; this.el.innerHTML = html; }
  }
}
