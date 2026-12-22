// 건물 꾹 눌러 옮기기: 눌러서 들고 → 끌거나 눌러 자리 고르기 → 「여기에 놓기」. 판정은 서버(c_bmove).
import { BUILDINGS, BUILD_MOVE, WORLD } from '../shared/data.js';
import { parcelIndex, parcelOrigin, slotCenter } from '../shared/world.js';
import { walkinGeo, headOf, buildingDist } from '../shared/interior.js';
import { moveCheck, regionAt, isMovable, sizeOfB } from '../shared/bmove.js';
import { groundH } from './terrain.js';
import { S, myCan, myNation } from './state.js';

export class BMove {
  constructor(ui, scene) {
    this.ui = ui; this.scene = scene; this.active = false;
    this.el = document.createElement('div');
    this.el.id = 'movebar'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      if (b.dataset.m === 'go') this.place(); else this.close();
    });
    window.addEventListener('keydown', (e) => { if (this.active && e.key === 'Escape') this.close(); });
  }
  // 화면의 점이 가리키는 건물. 지붕·벽을 눌러도 잡히게 몇 가지 높이에서 땅 위치를 본다
  find(sx, sy, cam, w, h) {
    const base = cam.pick(sx, sy, w, h, 0), g = groundH(base.x, base.z);
    for (const up of [2.2, 1.2, 0.3]) {
      const p = cam.pick(sx, sy, w, h, g + up), i = parcelIndex(p.x, p.z), v = S.parcels.get(i);
      if (!v) continue;
      const o = parcelOrigin(i), half = WORLD.parcel / 2;
      const slot = Math.min(1, Math.floor((p.x - o.x) / half)) + 2 * Math.min(1, Math.floor((p.z - o.y) / half));
      const hd = headOf(v, slot);
      if (!hd) continue;
      const { s, b } = hd;
      if (isMovable(b) && buildingDist(i, s, b, { x: p.x, y: p.z }) <= 0.3) return { i, s, b, v };
    }
    return null;
  }
  // 꾹 누름 → 들기. 들었으면 true
  lift(sx, sy, cam, w, h) {
    const f = this.find(sx, sy, cam, w, h);
    if (!f || (this.active && f.i === this.i && f.s === this.s)) return this.active && !!f;
    const n = myNation(), { i, s, b, v } = f;
    const ok = b.own ? b.own === S.you : n && v.o === 'n:' + n.id && myCan('build');
    if (!ok) { if (v.o === 'p:' + S.you || (n && v.o === 'n:' + n.id)) this.ui.toast('이 건물을 옮길 권한이 없어요.', 'err'); return false; }
    if (b.done > Date.now() + S.offset) { this.ui.toast('다 지은 뒤에 옮길 수 있어요.', 'err'); return false; }
    if (buildingDist(i, s, b, this.ui.myPos()) > BUILD_MOVE.pickRange) { this.ui.toast('옮길 건물 가까이 가서 꾹 누르세요.', 'err'); return false; }
    this.active = true; this.i = i; this.s = s; this.b = b; this.ti = i; this.ts = s;
    this.ui.select(null);
    document.body.classList.add('buildmode');
    this.el.classList.remove('hidden');
    navigator.vibrate?.(30);
    this.update();
    return true;
  }
  // 땅의 점으로 놓을 자리 옮기기
  aim(x, z) {
    if (!this.active) return;
    const i = parcelIndex(x, z), o = parcelOrigin(i), half = WORLD.parcel / 2;
    const slot = Math.min(1, Math.floor((x - o.x) / half)) + 2 * Math.min(1, Math.floor((z - o.y) / half));
    const rg = regionAt(this.b, slot);
    if (!rg || (i === this.ti && rg.s0 === this.ts)) return;
    this.ti = i; this.ts = rg.s0;
    this.update();
  }
  why() {
    const c = moveCheck(S.parcels, this.i, this.s, this.ti, this.ts);
    if (c.err) return c.err;
    if (buildingDist(this.ti, this.ts, this.b, this.ui.myPos()) > BUILD_MOVE.range) return `내 위치에서 ${BUILD_MOVE.range}칸 안에만 놓을 수 있어요.`;
    return '';
  }
  update() {
    const b = this.b, why = this.why(), here = this.ti === this.i && this.ts === this.s, sz = sizeOfB(b);
    if (sz) {
      const g = walkinGeo(this.ti, this.ts, { k: b.k, x: { sz } });
      this.scene.ghost = { walkin: true, k: b.k, sz, x: g.cx, z: g.cy, K: g.K, g, ok: !why || here };
    } else {
      const c = slotCenter(this.ti, this.ts);
      this.scene.ghost = { walkin: false, k: b.k, x: c.x, z: c.y, ok: !why || here };
    }
    this.el.innerHTML = `<div class="mh"><b>✋ ${BUILDINGS[b.k].name} 옮기기</b><small>${here ? '끌거나 땅의 칸을 눌러 자리를 고르세요' : why || '여기에 놓을 수 있어요'}</small></div>
      <button class="btn" data-m="cancel">취소</button><button class="btn primary" data-m="go" ${why ? 'disabled' : ''}>✔ 여기에 놓기</button>`;
  }
  place() {
    if (this.why()) return;
    this.ui.send({ t: 'bmove', i: this.i, s: this.s, ti: this.ti, ts: this.ts });
    this.close();
  }
  close() {
    this.active = false; this.scene.ghost = null;
    document.body.classList.remove('buildmode');
    this.el.classList.add('hidden');
  }
}
