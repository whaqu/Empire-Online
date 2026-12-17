// 자유 건축 편집기: 땅 위에서 빙 둘러보며 블록을 쌓고 지우고 칠한다. 저장할 때 재료 차액을 서버가 정산.
import { lookAt, mul } from './gl.js';
import { FREEBUILD, RES } from '../shared/data.js';
import { packBlock, unpackBlock, regionDims, regionOrigin, regionSlots, checkBlocks, costOf, countMats } from '../shared/freebuild.js';
import { parcelOrigin } from '../shared/world.js';
import { addBlocks, matColor, ROOF } from './scene.js';
import { S } from './state.js';
import { B, hex } from './models.js';
import { sfx } from './fx.js';

const $ = (id) => document.getElementById(id);
const FOV = 55 * Math.PI / 180;
const C = FREEBUILD.cell;
const key = (x, z, y) => (x * 32 + z) * 32 + y;

function persp(out, fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}
// 바닥 격자선
function gridGeo(W, D) {
  const b = new B();
  b.P(8);
  const col = [1, 1, 1], t = 0.045;
  for (let x = 0; x <= W; x++) b.box(x * C, 0.02, D * C / 2, t * (x % 8 ? 1 : 2.5), 0.02, D * C, col);
  for (let z = 0; z <= D; z++) b.box(W * C / 2, 0.02, z * C, W * C, 0.02, t * (z % 8 ? 1 : 2.5), col);
  return b.done();
}
function cursorGeo(col) {
  const b = new B();
  b.P(8);
  const t = 0.04;
  for (const y of [0, 1]) for (const z of [-0.5, 0.5]) b.box(0, y - t / 2, z, 1 + t, t, t, col);
  for (const y of [0, 1]) for (const x of [-0.5, 0.5]) b.box(x, y - t / 2, 0, t, t, 1 + t, col);
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) b.box(x, 0, z, t, 1, t, col);
  return b.done();
}

export class FreeBuild {
  constructor(r, scene, net, ui) {
    this.r = r; this.scene = scene; this.net = net; this.ui = ui;
    this.st = null;
    this.cam = { vp: new Float32Array(16), tx: 0, tz: 0, fogR: 90, dv: [0, 1, 0], dir() { return this.dv; } };
    this.proj = new Float32Array(16);
    this.cur = { ok: r.mesh(cursorGeo(hex('#ffffff')), 1), del: r.mesh(cursorGeo(hex('#ff5a4a')), 1) };
    const el = document.createElement('div');
    el.id = 'fbview'; el.className = 'hidden';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) this.act(b.dataset.f, b.dataset.v); });
    this.bindInput();
  }
  get active() { return !!this.st; }

  // 편집 시작: 그 자리의 자유 건축(머리 칸)을 연다
  open(i, s) {
    const pc = S.parcels.get(i), b = pc && pc.b[s];
    if (!b || b.k !== 'custom') return;
    const s0 = b.cb ? s : b.ref, head = pc.b[s0];
    if (!head || !head.cb) return;
    const dims = regionDims(head.cb.sz), org = regionOrigin(parcelOrigin(i), head.cb.sz, s0);
    this.st = { i, s0, sz: head.cb.sz, W: dims.W, D: dims.D, org, base: head.cb.v.slice() };
    this.blocks = new Map();
    for (const v of head.cb.v) { const q = unpackBlock(v); this.blocks.set(key(q.x, q.z, q.y), q); }
    this.undo = [];
    this.tool = 'add'; this.mat = this.mat || 1; this.shape = 0; this.rot = 0;
    const team = this.team();
    this.y0 = addBlocks({ add() {} }, this.scene.m, i, s0, { sz: head.cb.sz, v: [] }, team);
    this.view = { yaw: 0.7, pitch: 0.75, dist: Math.max(dims.W, dims.D) * C * 1.9 + 3 };
    this.grid = this.r.mesh(gridGeo(dims.W, dims.D), 1);
    this.r.begin(this.grid); this.r.add(this.grid, org.x, this.y0, org.y, 0, 1, 1, 1, 1); this.r.upload(this.grid);
    this.prevShadows = this.r.shadows; this.r.shadows = false;
    this.dirty = true;
    document.body.classList.add('fbedit');
    $('fbview').classList.remove('hidden');
    this.render(true);
  }
  close() {
    if (!this.st) return;
    this.r.free(this.grid);
    this.r.shadows = this.prevShadows !== undefined ? this.prevShadows : true;
    this.st = null;
    document.body.classList.remove('fbedit');
    $('fbview').classList.add('hidden');
    S.parcelVer++;   // 바깥 장면을 다시 그리게
  }
  onMsg(m) {
    // 방금 만든 자유 건축 자리가 생기면 바로 편집기 열기
    if (this.pending && m.t === 'pc' && m.i === this.pending.i && m.v && m.v.b[this.pending.s0] && m.v.b[this.pending.s0].cb) {
      const p = this.pending; this.pending = null; this.open(p.i, p.s0); return;
    }
    if (!this.st) return;
    if (m.t === 'pc' && m.i === this.st.i && this.saving) {
      this.saving = false;
      const b = m.v && m.v.b[this.st.s0];
      if (b && b.cb && JSON.stringify(b.cb.v.slice().sort()) === JSON.stringify(this.list().sort())) this.close();
    } else if (m.t === 'err' && this.saving) { this.saving = false; this.render(true); }
  }
  team() {
    const pc = S.parcels.get(this.st ? this.st.i : -1);
    const n = pc && pc.o.startsWith('n:') && S.nations.get(pc.o.slice(2));
    return n ? hex(n.color) : ROOF;
  }
  list() { return [...this.blocks.values()].map((q) => packBlock(q.x, q.z, q.y, q.mat, q.shape, q.rot)); }

  // ---------- 그리기 ----------
  frame(dt, t) {
    const r = this.r, st = this.st, v = this.view, w = innerWidth, h = innerHeight;
    const cx = st.org.x + st.W * C / 2, cz = st.org.y + st.D * C / 2, cy = this.y0 + 0.8;
    const cp = Math.cos(v.pitch);
    const eye = [cx + Math.sin(v.yaw) * cp * v.dist, cy + Math.sin(v.pitch) * v.dist, cz + Math.cos(v.yaw) * cp * v.dist];
    persp(this.proj, FOV, w / h, 0.1, 300);
    mul(this.cam.vp, this.proj, lookAt(eye, [cx, cy, cz], [0, 1, 0]));
    this.eye = eye; this.center = [cx, cy, cz];
    const l = Math.hypot(eye[0] - cx, eye[1] - cy, eye[2] - cz);
    this.cam.dv = [(eye[0] - cx) / l, (eye[1] - cy) / l, (eye[2] - cz) / l];
    this.cam.tx = cx; this.cam.tz = cz;
    r.frame(this.cam, t);
    // 주변 땅과 건물 (바깥 장면에서 이미 채워 둔 인스턴스)
    const sc = this.scene, m = sc.m;
    for (const ch of sc.chunks.values()) r.draw(ch.ground, 4);
    for (const k of sc.buildingKeys) r.draw(m[k]);
    for (const k of ['post', 'site', 'fort', 'town']) r.draw(m[k]);
    // 내 블록 (편집 중인 것) + 다른 자유 건축
    if (this.dirty) this.fill();
    for (const k of Object.keys(m)) if (k.startsWith('blk')) r.draw(m[k]);
    r.draw(this.grid, 0, 0.85, false);
    // 커서: 쌓기는 실제 블록 모양 미리보기, 지우기·칠하기는 테두리
    if (this.hover) {
      const hv = this.hover, add = this.tool === 'add', q = add ? hv.place : hv.hit;
      if (q) {
        const px = st.org.x + (q.x + 0.5) * C, py = this.y0 + q.y * C, pz = st.org.y + (q.z + 0.5) * C;
        const cm = this.tool === 'del' ? this.cur.del : this.cur.ok;
        r.begin(cm); r.add(cm, px, py, pz, 0, 1, 1, 1, C); r.upload(cm);
        r.draw(cm, 0, 0.9, false);
        if (add) {
          const mt = FREEBUILD.mats[this.mat], gm = this.ghost || (this.ghost = {});
          const k = (mt.glass ? 'blkg' : 'blk') + this.shape;
          const g = gm[k] || (gm[k] = r.mesh(this.scene.blockGeo[k], 1));
          const col = mt.team ? this.team() : matColor(this.mat);
          r.begin(g); r.add(g, px, py, pz, this.rot * Math.PI / 2, col[0], col[1], col[2], C * 0.98); r.upload(g);
          r.draw(g, 0, 0.6);
        }
      }
    }
    for (const ch of sc.chunks.values()) if (ch.water) r.draw(ch.water, 1);
  }
  fill() {
    this.dirty = false;
    const r = this.r, m = this.scene.m, st = this.st;
    for (const k of Object.keys(m)) if (k.startsWith('blk')) r.begin(m[k]);
    // 다른 자유 건축
    for (const [i, v] of S.parcels) v.b.forEach((b, s) => {
      if (b && b.k === 'custom' && b.cb && !(i === st.i && s === st.s0)) {
        const col = v.o.startsWith('n:') ? this.scene.colorOf(v.o.slice(2)) : ROOF;
        addBlocks(r, m, i, s, b.cb, col);
      }
    });
    addBlocks(r, m, st.i, st.s0, { sz: st.sz, v: this.list() }, this.team(), this.y0);
    for (const k of Object.keys(m)) if (k.startsWith('blk')) r.upload(m[k]);
  }

  // ---------- 광선으로 블록 고르기 ----------
  ray(px, py) {
    const w = innerWidth, h = innerHeight, e = this.eye, c = this.center;
    const f = [c[0] - e[0], c[1] - e[1], c[2] - e[2]], fl = Math.hypot(...f);
    f[0] /= fl; f[1] /= fl; f[2] /= fl;
    // 오른쪽 = f × 위(0,1,0), 위 = 오른쪽 × f
    const rt = [-f[2], 0, f[0]];
    const rl = Math.hypot(...rt); rt[0] /= rl; rt[2] /= rl;
    const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
    const t = Math.tan(FOV / 2), nx = (px / w * 2 - 1) * t * (w / h), ny = (1 - py / h * 2) * t;
    const d = [f[0] + rt[0] * nx + up[0] * ny, f[1] + rt[1] * nx + up[1] * ny, f[2] + rt[2] * nx + up[2] * ny];
    // 격자 좌표로
    const st = this.st;
    const o = [(e[0] - st.org.x) / C, (e[1] - this.y0) / C, (e[2] - st.org.y) / C];
    return this.march(o, d);
  }
  march(o, d) {
    const st = this.st;
    let ix = Math.floor(o[0]), iy = Math.floor(o[1]), iz = Math.floor(o[2]);
    const step = d.map((v) => (v > 0 ? 1 : -1));
    const tD = d.map((v) => (Math.abs(v) < 1e-9 ? 1e9 : Math.abs(1 / v)));
    const tM = [0, 1, 2].map((a) => { const p = o[a], cell = [ix, iy, iz][a]; return (d[a] > 0 ? cell + 1 - p : p - cell) * tD[a]; });
    let prev = null;
    for (let n = 0; n < 600; n++) {
      if (iy < 0) {
        // 땅에 닿음 → 땅 위 첫 칸에 놓기
        if (prev && prev.x >= 0 && prev.z >= 0 && prev.x < st.W && prev.z < st.D && prev.y === 0) return { place: prev, hit: null };
        return null;
      }
      const inside = ix >= 0 && iz >= 0 && ix < st.W && iz < st.D && iy < FREEBUILD.maxH;
      if (inside && this.blocks.has(key(ix, iz, iy))) {
        const ok = prev && prev.x >= 0 && prev.z >= 0 && prev.x < st.W && prev.z < st.D && prev.y >= 0 && prev.y < FREEBUILD.maxH;
        return { hit: { x: ix, z: iz, y: iy }, place: ok ? prev : null };
      }
      prev = { x: ix, y: iy, z: iz };
      if (tM[0] < tM[1] && tM[0] < tM[2]) { ix += step[0]; tM[0] += tD[0]; }
      else if (tM[1] < tM[2]) { iy += step[1]; tM[1] += tD[1]; }
      else { iz += step[2]; tM[2] += tD[2]; }
    }
    return null;
  }
  apply(hv) {
    if (!hv) return;
    const before = new Map(this.blocks);
    if (this.tool === 'add' && hv.place) {
      if (this.blocks.size >= FREEBUILD.maxBlocks) return this.ui.toast(`블록은 최대 ${FREEBUILD.maxBlocks}개예요.`, 'err');
      const q = hv.place;
      this.blocks.set(key(q.x, q.z, q.y), { ...q, mat: this.mat, shape: this.shape, rot: this.rot });
      sfx.pop();
    } else if (this.tool === 'del' && hv.hit) { this.blocks.delete(key(hv.hit.x, hv.hit.z, hv.hit.y)); sfx.click(); }
    else if (this.tool === 'paint' && hv.hit) {
      const q = this.blocks.get(key(hv.hit.x, hv.hit.z, hv.hit.y));
      this.blocks.set(key(q.x, q.z, q.y), { ...q, mat: this.mat });
      sfx.click();
    } else return;
    this.undo.push(before);
    if (this.undo.length > 60) this.undo.shift();
    this.dirty = true;
    this.render(true);
  }

  // ---------- 입력 ----------
  bindInput() {
    const cv = this.r.canvas;
    const ptr = new Map();
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.st) return;
      cv.setPointerCapture(e.pointerId);
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, btn: e.button };
      else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.view.dist }; drag = null; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.st) return;
      if (e.pointerType === 'mouse' && !drag) { this.hover = this.ray(e.clientX, e.clientY); }
      if (!ptr.has(e.pointerId)) return;
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()]; this.view.dist = Math.max(3, Math.min(40, pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))); return; }
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
      if (drag.moved) {
        this.view.yaw -= (e.clientX - drag.x) * 0.006;
        this.view.pitch = Math.max(0.12, Math.min(1.45, this.view.pitch + (e.clientY - drag.y) * 0.005));
        drag.x = e.clientX; drag.y = e.clientY;
      }
    });
    const end = (e) => {
      if (!this.st || !ptr.has(e.pointerId)) return;
      ptr.delete(e.pointerId);
      if (ptr.size < 2) pinch = null;
      if (drag && !drag.moved && e.type === 'pointerup') {
        const hv = this.ray(e.clientX, e.clientY);
        // 오른쪽 클릭은 지우기
        if (drag.btn === 2) { const t = this.tool; this.tool = 'del'; this.apply(hv); this.tool = t; } else this.apply(hv);
        this.hover = e.pointerType === 'mouse' ? this.ray(e.clientX, e.clientY) : null;
      }
      drag = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('contextmenu', (e) => { if (this.st) e.preventDefault(); });
    cv.addEventListener('wheel', (e) => { if (!this.st) return; e.preventDefault(); this.view.dist = Math.max(3, Math.min(40, this.view.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.st || e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'r') this.act('rot');
      else if (k === 'z' && (e.ctrlKey || e.metaKey)) this.act('undo');
      else if (k === 'escape') this.act('cancel');
      else if (k === 'q') this.act('tool', 'add');
      else if (k === 'e') this.act('tool', 'del');
      else if (/^[1-9]$/.test(k)) this.act('mat', String(+k - 1));
    });
  }
  act(a, v) {
    if (!this.st) return;
    if (a === 'tool') this.tool = v;
    else if (a === 'mat') { this.mat = +v; if (this.tool === 'del') this.tool = 'add'; }
    else if (a === 'shape') this.shape = +v;
    else if (a === 'rot') this.rot = (this.rot + 1) % 4;
    else if (a === 'undo') { const u = this.undo.pop(); if (u) { this.blocks = u; this.dirty = true; } }
    else if (a === 'clear') { if (confirm('블록을 모두 지울까요? (저장해야 재료를 돌려받아요)')) { this.undo.push(new Map(this.blocks)); this.blocks.clear(); this.dirty = true; } }
    else if (a === 'save') {
      const chk = checkBlocks(this.st.sz, this.list());
      if (chk.err) return this.ui.toast(chk.err, 'err');
      this.saving = true;
      this.net.send({ t: 'fbsave', i: this.st.i, s: this.st.s0, v: this.list() });
    } else if (a === 'cancel') { if (!this.undo.length || confirm('저장하지 않고 나갈까요?')) this.close(); return; }
    sfx.click();
    this.render(true);
  }

  // ---------- 화면 UI ----------
  render() {
    if (!this.st) return;
    const me = S.me || { bag: {} };
    const need = costOf(countMats(this.list())), had = costOf(countMats(this.st.base));
    const diff = {};
    for (const k of new Set([...Object.keys(need), ...Object.keys(had)])) { const d = (need[k] || 0) - (had[k] || 0); if (d) diff[k] = d; }
    const lack = Object.entries(diff).some(([k, d]) => d > 0 && (me.bag[k] || 0) < d);
    const diffTxt = Object.entries(diff).map(([k, d]) => `<span class="${d > 0 && (me.bag[k] || 0) < d ? 'lack' : ''}">${RES[k].name} ${d > 0 ? '-' : '+'}${Math.abs(d)}</span>`).join(' ') || '변경 없음';
    const mats = FREEBUILD.mats.map((mt, i) => {
      const col = mt.team ? (() => { const c = this.team(); return `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`; })() : mt.col;
      const cost = Object.entries(mt.cost).map(([k, n]) => `${RES[k].name}${n}`).join('+');
      return `<button class="fbm ${this.mat === i && this.tool !== 'del' ? 'on' : ''}" data-f="mat" data-v="${i}" title="${mt.name} (${cost})"><i style="background:${col}${mt.glass ? ';opacity:.6' : ''}"></i><span>${mt.name}<small>${cost}</small></span></button>`;
    }).join('');
    const shapes = FREEBUILD.shapes.map((n, i) => `<button class="btn small ${this.shape === i ? 'primary' : ''}" data-f="shape" data-v="${i}">${n}</button>`).join('');
    $('fbview').innerHTML = `<div class="fbtop"><b>🧱 자유 건축</b><small>${FREEBUILD.sizes[this.st.sz].name} · 블록 ${this.blocks.size}/${FREEBUILD.maxBlocks}</small>
        <span class="grow"></span><button class="btn small" data-f="cancel">나가기</button></div>
      <div class="fbpanel">
        <div class="fbrow">
          <button class="btn small ${this.tool === 'add' ? 'primary' : ''}" data-f="tool" data-v="add">➕ 쌓기 <small>Q</small></button>
          <button class="btn small ${this.tool === 'del' ? 'primary' : ''}" data-f="tool" data-v="del">➖ 지우기 <small>E</small></button>
          <button class="btn small ${this.tool === 'paint' ? 'primary' : ''}" data-f="tool" data-v="paint">🖌 칠하기</button>
          <button class="btn small" data-f="rot">⟳ 돌리기 ${this.rot * 90}° <small>R</small></button>
          <button class="btn small" data-f="undo" ${this.undo.length ? '' : 'disabled'}>↶ 되돌리기</button>
          <button class="btn small danger" data-f="clear">모두 지우기</button>
        </div>
        <div class="fbrow">${shapes}</div>
        <div class="fbmats">${mats}</div>
        <div class="fbrow"><small class="grow">재료: ${diffTxt}</small>
          <button class="btn primary" data-f="save" ${lack || this.saving ? 'disabled' : ''}>${this.saving ? '저장 중…' : '저장'}</button></div>
        <small class="desc">화면 끌기: 둘러보기 · 두 손가락/휠: 확대 · 누르기: ${this.tool === 'add' ? '블록 쌓기(블록 면에 붙음)' : this.tool === 'del' ? '블록 지우기' : '재료 바꾸기'} · 오른쪽 클릭: 지우기${lack ? ' · <b class="lack">재료가 부족해요 (나라 시장·중앙 시장에서 살 수 있어요)</b>' : ''}</small>
      </div>`;
  }
}
// 자유 건축 크기 고르기 패널에서 쓰는 도움 함수
export function fbSizesFor(pc, s) {
  return Object.keys(FREEBUILD.sizes).map((sz) => {
    let s0 = s;
    if (sz === 'h') s0 = s - (s % 2);
    if (sz === 'v') s0 = s % 2;
    if (sz === 'all') s0 = 0;
    const slots = regionSlots(sz, s0);
    return { sz, s0, ok: !!slots && slots.every((q) => !pc.b[q]) };
  });
}
export { matColor };
