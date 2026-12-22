// UI 시스템 v2
//  - 행동 바: 지금 내 주변에서 할 수 있는 일을 저절로 큰 버튼으로 (E = 첫째, 1~4)
//  - 모드 바: ☰ 메뉴 · 🔨 건설 · 🏭 공장 · ⚔ 지휘 · 💬 대화
//  - 지휘 모드: 내 군대 목록, 땅을 눌러 목표 → 출격·이리로·돌아오기
//  - 메뉴 허브: 탭 하나짜리 창 (나·가방·나라·군사·시장·지도·접속자·대화·소식)
import { powerReason, HAND, shieldReason, PLAYER, PLANT, NODES, RES, RES_KEYS, CROPS, FACTORY, BUILDINGS, NATION, UNITS, UNIT_KEYS, WAR } from '../shared/data.js';
import { parcelIndex, parcelInfo, parcelCenter, posAt, CENTER, TOWN_R, islandAt } from '../shared/world.js';
import { fieldGrowth } from '../shared/factory.js';
import { S, now, myNation, nodeAmount, onlineOf } from './state.js';
import { growOf } from './fxscene.js';
import { fxStore } from './fxedit.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rankOf = (fame) => { let r = 0; NATION.ranks.forEach((x, k) => { if (fame >= x.min) r = k; }); return r; };
export const HUB_TABS = [['me', '👤', '나'], ['bag', '🎒', '가방'], ['nation', '👑', '나라'], ['army', '⚔', '군사'], ['market', '🪙', '시장'], ['map', '🗺', '지도'], ['online', '👥', '접속자'], ['chat', '💬', '대화'], ['news', '📰', '소식']];

// ---------- 지금 할 수 있는 일 ----------
// 일반 병력은 바다를 못 건넘 (서버 war.js와 같은 규칙)
function seaBlock(n, ti) { const f = parcelCenter(n.cap), t = parcelCenter(ti); return islandAt(f.x, f.y) !== islandAt(t.x, t.y) && !(S.nx && S.nx.gar.navy > 0); }   // 해군이 있으면 출격 화면에서 해군만 고르면 됨

const shieldNow = (o) => (o ? shieldReason(o.created, onlineOf(o.id), now()) || powerReason((myNation() || {}).mp || 0, o.mp || 0) : null);
// 손으로 물리칠 수 있는 가까운 적 군대 (우리 땅에 있거나 우리 땅을 노리는 것)
function raider(n, p) {
  const ours = (i) => { const v = S.parcels.get(i); return !!v && v.o === 'n:' + n.id; };
  let best = null, bd = HAND.range;
  for (const a of S.armies.values()) {
    if (a.sx === undefined || a.n === n.id || !n.wars || n.wars[a.n] === undefined) continue;
    const d = Math.hypot(a.sx - p.x, a.sy - p.y);
    if (d <= bd && (ours(a.ti) || ours(parcelIndex(a.sx, a.sy)))) { bd = d; best = a; }
  }
  return best;
}
export function computeActions(ui) {
  const me = S.me, out = [];
  if (!me || S.inside) return out;
  const p = ui.myPos(), n = myNation();
  const add = (id, icon, label, run, sub = '') => out.push({ id, icon, label, sub, run });
  // 손 방어: 맨 앞 (E)
  const foe = n && raider(n, p);
  if (foe) add('strike', '⚔', '적 물리치기', () => ui.send({ t: 'strike', id: foe.id }), `${foe.nm || ''} ${Object.values(foe.u).reduce((s, v) => s + (v || 0), 0)}명 · 연타`);
  // 문
  if (ui.doorAt && ui.goIn) add('door', '🚪', `${ui.doorAt.name} 들어가기`, () => ui.goIn());
  // 캐기 / 멈추기
  const mp = S.players.get(S.you);
  if (mp && mp.g != null) add('stop', '✋', '그만 캐기', () => ui.send({ t: 'stop' }));
  else {
    let nd = null, bd = PLAYER.gatherRange + 0.6;
    for (const x of ui.scene.nodeList) { const d = Math.hypot(x.x - p.x, x.y - p.y); if (d < bd && nodeAmount(x.id) >= 1) { bd = d; nd = x; } }
    if (nd) {
      const pv = S.parcels.get(parcelIndex(nd.x, nd.y));
      const ok = !pv || pv.o === 'p:' + S.you || (n && pv.o === 'n:' + n.id);
      if (ok) add('gather', nd.kind === 'tree' ? '🪓' : '⛏', `${NODES[nd.kind].name} 캐기`, () => ui.doGather(nd.id), `${Math.floor(nodeAmount(nd.id))}개 남음`);
    }
  }
  // 묘목 심기·광맥 탐사: 누르면 내 땅에 8x8 격자 (plantmode.js)
  if ((me.bag.sapling || 0) > 0 && Math.hypot(p.x - CENTER.x, p.y - CENTER.y) >= TOWN_R) add('plant', '🌱', '묘목 심기', () => ui.pm.open('tree'), `묘목 ${me.bag.sapling}개 · ${Math.round(PLANT.chance * 100)}% 확률`);
  if ((me.bag.prospector || 0) > 0 && Math.hypot(p.x - CENTER.x, p.y - CENTER.y) >= TOWN_R) add('prospect', '⛏', '광맥 탐사', () => ui.pm.open('vein'), `탐사기 ${me.bag.prospector}개`);
  // 시장: E = 시장 열기
  if (Math.hypot(p.x - CENTER.x, p.y - CENTER.y) < TOWN_R) {
    add('market', '🪙', '시장 열기', () => ui.open('market'), '사고팔기·경매·거래');
    const sell = RES_KEYS.filter((k) => me.bag[k] && !RES[k].tool);   // 묘목·탐사기는 전부 팔기에서 제외
    if (sell.length) add('sellall', '💰', '전부 팔기', () => { for (const k of sell) ui.send({ t: 'sell', res: k, n: me.bag[k] }); }, `+${sell.reduce((s, k) => s + me.bag[k] * RES[k].sell, 0)}골드`);
  }
  // 내가 서 있는 땅
  const i = parcelIndex(p.x, p.y), v = S.parcels.get(i);
  const mine = v && (v.o === 'p:' + S.you || (n && v.o === 'n:' + n.id));
  if (v && mine && v.fx) {
    const grow = growOf(v);
    const ripe = v.fx.m.filter((q) => q[2] === 'field' && q[4] && fieldGrowth(q, now(), grow) >= 1).length;
    if (ripe) add('harvest', '🌾', `거두기 ${ripe}칸`, () => ui.send({ t: 'harvest', i }));
    const st = fxStore(i, v, ui.scene.fx.solOf(i, v));
    const have = Object.entries(st).filter(([, x]) => x >= 1);
    if (have.length) add('take', '📦', '창고 가져가기', () => ui.send({ t: 'fxtake', i }), have.slice(0, 2).map(([k, x]) => `${k === 'gold' ? '골드' : RES[k].name} ${Math.floor(x)}`).join(' · '));
  }
  // 가까운 건물 (대포·가게)
  const nb = ui.nearBuilding();
  if (nb && nb.d < 1.6) {
    const b = nb.b;
    if (b.k === 'cannon' && n && nb.v.o === 'n:' + n.id && b.done <= now()) {
      const cd = (ui.cannonCd || {})[nb.i + ':' + nb.s] || 0;
      add('fire', '💥', cd > now() ? `장전 중 ${Math.ceil((cd - now()) / 1000)}초` : '대포 쏘기', () => ui.send({ t: 'fire', i: nb.i, s: nb.s }));
    }
    if ((b.sl || []).length) add('stall', '🛒', `${BUILDINGS[b.k].name} 가게 (${b.sl.length})`, () => ui.open('stall', `${nb.i}:${nb.s}`));
  }

  // 노예 상납
  if (me.sl && now() <= me.sl.until && me.bag[me.sl.res] && ui.nearDepot()) add('tribute', '⛓', '상납하기', () => ui.send({ t: 'tribute' }), `${RES[me.sl.res].name} ${me.sl.paid}/${me.sl.amt}`);
  // 기부
  if (n && ui.nearDepot()) add('donate', '🎁', '국고에 기부', () => ui.open('bag'));
  // 땅
  if (!v) {
    const inf = parcelInfo(i);
    if (inf.buyable) add('buyland', '🏷', `땅 사기 ${inf.price}골드`, () => ui.send({ t: 'land', i }), inf.res ? (inf.kind === 'forest' ? '숲 땅' : '광산 땅') : '');
  } else if (mine) {
    if (!v.au) add('build', '🔨', '건설', () => ui.bm.open(i, null));
    if (!v.au && !v.b.some((b) => b && b.k === 'capital') && !n && S.parcels.size) add('found', '🏰', '나라 세우기', () => ui.open('found'));
  } else if (v.o.startsWith('n:') && n && n.emp === S.you && n.wars && n.wars[v.o.slice(2)] !== undefined && !seaBlock(n, i) && !shieldNow(S.nations.get(v.o.slice(2)))) {
    add('sortie', '⚔', '여기로 출격', () => ui.cmd.open(i));
  }
  return out.slice(0, 4);
}

export class Hud {
  constructor(ui) {
    this.ui = ui;
    // 행동 바
    this.bar = document.createElement('div'); this.bar.id = 'actbar'; document.body.appendChild(this.bar);
    this.bar.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) this.run(+b.dataset.x); });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || this.busy()) return;
      if (e.key === 'e' || e.key === 'E') { this.run(0); e.preventDefault(); }
      else if (/^[1-4]$/.test(e.key)) this.run(+e.key - 1);
      else if (e.key === 'Escape') { if (ui.panel) ui.close(); else if (ui.cmd.active) ui.cmd.close(); else if (ui.sel) ui.select(null); }
    });
    this.acts = [];
  }
  busy() { return S.inside || this.ui.bm.active || this.ui.fxe.active || this.ui.cmd.active || (this.ui.fb && this.ui.fb.active); }
  run(k) { const a = this.acts[k]; if (a) { a.run(); this.key = ''; } }
  tick() {
    const hide = this.busy() || !S.me;
    this.bar.classList.toggle('hidden', !!hide);
    if (hide) return;
    this.acts = computeActions(this.ui);
    const key = this.acts.map((a) => a.id + a.label + a.sub).join('|');
    if (key === this.key) return;
    this.key = key;
    this.bar.innerHTML = this.acts.map((a, k) => `<button class="act ${k === 0 ? 'main' : ''}" data-x="${k}"><span class="ai">${a.icon}</span><span class="al"><b>${esc(a.label)}</b>${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</span><kbd>${k === 0 ? 'E' : k + 1}</kbd></button>`).join('');
  }
}

// ---------- 지휘 모드 ----------
export class Command {
  constructor(ui) {
    this.ui = ui; this.active = false; this.ti = null;
    this.el = document.createElement('div'); this.el.id = 'cmdbar'; this.el.className = 'hidden'; document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => { if (e.target.id) e.target.dataset.touched = 1; });
  }
  open(ti = null) {
    const n = myNation();
    if (!n) { this.ui.toast('나라가 있어야 군대를 지휘할 수 있어요.', 'err'); return; }
    this.active = true; this.ti = ti;
    this.zoom0 = this.ui.cam.zoom; this.ui.cam.zoom = Math.max(this.ui.cam.zoom, 18);
    document.body.classList.add('cmdmode'); this.el.classList.remove('hidden');
    this.ui.scene.selected = ti != null ? { parcel: ti, slot: null } : null; this.ui.scene.selKey = '';
    this.render(true);
  }
  close() {
    this.active = false; document.body.classList.remove('cmdmode'); this.el.classList.add('hidden');
    if (this.zoom0) this.ui.cam.zoom = this.zoom0;
    this.ui.scene.selected = null; this.ui.scene.selKey = '';
  }
  tap(x, z) {
    // 내 군대를 눌렀으면 그 군대로 화면, 아니면 땅을 목표로
    this.ti = parcelIndex(x, z);
    this.ui.scene.selected = { parcel: this.ti, slot: null }; this.ui.scene.selKey = '';
    this.render(true);
  }
  click(e) {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const a = b.dataset.c, ui = this.ui;
    if (a === 'done') { this.close(); return; }
    if (a === 'go') { const ar = S.armies.get(b.dataset.id); if (ar) { const p = posAt(ar.mv, now()); ui.cam.panTo ? ui.cam.panTo(p.x, p.y) : 0; } return; }
    if (a === 'back') { ui.send({ t: 'army', id: b.dataset.id, cmd: 'back' }); return; }
    if (a === 'to') { ui.send({ t: 'army', id: b.dataset.id, cmd: 'go', ti: this.ti }); return; }
    if (a === 'sortie') {
      const u = {};
      for (const k of UNIT_KEYS) u[k] = Math.max(0, Math.floor(+($('cmd-' + k) || {}).value || 0));
      ui.send({ t: 'sortie', u, ti: this.ti });
      return;
    }
    if (a === 'train') { ui.open('army'); return; }
  }
  render(force) {
    if (!this.active) return;
    const n = myNation(), nx = S.nx;
    if (!n) { this.close(); return; }
    const emp = n.emp === S.you;
    const mine = [...S.armies.values()].filter((a) => a.n === n.id);
    const st = (a) => ({ go: '가는 중', hold: a.cp ? `점령 ${Math.min(WAR.captureSec, Math.floor(a.cp + (performance.now() - (a.recv || 0)) / 1000))}/${WAR.captureSec}초` : '싸우는 중', back: '돌아오는 중', idle: '대기' }[a.st] || a.st);
    const size = (u) => UNIT_KEYS.reduce((s, k) => s + (u[k] || 0), 0);
    let tgt = '';
    if (this.ti != null) {
      const v = S.parcels.get(this.ti), o = v && v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null;
      const enemy = o && o.id !== n.id && n.wars && n.wars[o.id] !== undefined;
      const shield = enemy && shieldNow(o);
      const ready = enemy && !shield && now() >= n.wars[o.id] + NATION.warDelaySec * 1000;
      tgt = `<div class="ctgt">🎯 목표: ${o ? `「${esc(o.name)}」 땅${v.b.some((b) => b && b.k === 'capital') ? ' 👑궁전' : ''}` : v ? '개인 땅' : '빈 땅'}
        ${!o || o.id === n.id ? '<small>적 나라 땅을 눌러 주세요.</small>' : !enemy ? `<small>먼저 선전포고해야 해요 (군사 메뉴).</small>` : shield ? `<small>🛡 ${shield}</small>` : !ready ? '<small>전쟁 준비 중…</small>' : ''}</div>`;
      if (emp && ready && nx) tgt += `<div class="crow">${UNIT_KEYS.map((k) => `<label>${UNITS[k].name}<input id="cmd-${k}" type="number" min="0" max="${nx.gar[k]}" value="${nx.gar[k]}"></label>`).join('')}<button class="btn danger" data-c="sortie">⚔ 출격</button></div>`;
    } else tgt = '<div class="ctgt"><small>지도에서 땅을 눌러 목표를 고르세요.</small></div>';
    const list = mine.length ? mine.map((a) => `<div class="carmy"><b>⚔ ${size(a.u)}명</b><small>${st(a)}</small>
      <button class="btn small" data-c="go" data-id="${a.id}">보기</button>${emp && this.ti != null && a.st !== 'back' ? `<button class="btn small danger" data-c="to" data-id="${a.id}">이리로</button>` : ''}${emp && a.st !== 'back' ? `<button class="btn small" data-c="back" data-id="${a.id}">돌아오기</button>` : ''}</div>`).join('') : '<div class="carmy"><small>나가 있는 군대가 없어요.</small></div>';
    const gar = nx ? UNIT_KEYS.map((k) => `${UNITS[k].name} ${nx.gar[k]}`).join(' · ') : '';
    const html = `<div class="chead"><b>⚔ 지휘</b><small>수비군: ${gar}</small><button class="btn small" data-c="train">훈련·외교</button><button class="btn small primary" data-c="done">닫기</button></div>
      <div class="clist">${list}</div>${tgt}`;
    if (!force && performance.now() - (this.press || 0) < 450) return;
    if (force || html !== this.html) {
      const vals = {};
      for (const el of this.el.querySelectorAll('input[id]')) if (el.dataset.touched) vals[el.id] = el.value;
      this.html = html; this.el.innerHTML = html;
      for (const [id, x] of Object.entries(vals)) { const el = $(id); if (el) { el.value = x; el.dataset.touched = 1; } }
    }
  }
}

// ---------- 모드 바 (아래 메뉴 대신) ----------
export function setupModeBar(ui) {
  const dock = $('dock');
  dock.innerHTML = `
    <button data-m="menu"><i class="ic ic-menu"></i>메뉴</button>
    <button data-m="build" id="buildbtn"><i class="ic ic-hammer"></i>건설</button>
    <button data-m="fx"><i class="ic ic-gear"></i>공장</button>
    <button data-m="cmd"><i class="ic ic-sword"></i>지휘</button>
    <button data-m="chat"><i class="ic ic-chat"></i>대화</button>`;
  dock.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    const here = () => { const p = ui.myPos(), i = parcelIndex(p.x, p.y), v = S.parcels.get(i), n = myNation(); return v && (v.o === 'p:' + S.you || (n && v.o === 'n:' + n.id)) ? i : null; };
    if (m === 'menu') { if (ui.panel) ui.close(); else ui.open(ui.lastTab || 'bag'); }
    else if (m === 'chat') ui.open('chat');
    else if (m === 'build') { if (ui.bm.active) { ui.bm.close(); return; } const i = here(); if (i == null) ui.toast('내 땅(또는 우리 나라 땅) 위에서 건설할 수 있어요. 빈 땅에서는 행동 바의 「땅 사기」!', 'err'); else ui.bm.open(i, null); }
    else if (m === 'fx') { if (ui.fxe.active) { ui.fxe.close(); return; } const i = here(); if (i == null) ui.toast('내 땅 위에서 공장·농장·철도를 만들 수 있어요.', 'err'); else ui.fxe.open(i); }
    else if (m === 'cmd') { if (ui.cmd.active) ui.cmd.close(); else ui.cmd.open(); }
  });
}

// 허브 탭 줄
export function hubTabs(cur) {
  return `<div class="hubtabs">${HUB_TABS.map(([k, ic, name]) => `<button class="htab ${cur === k ? 'on' : ''}" data-tab="${k}"><span>${ic}</span>${name}</button>`).join('')}</div>`;
}
export function newsHtml(ui) {
  const items = [...S.feed].reverse();
  let h = '<h4>📰 세계 소식</h4><div class="list">';
  h += items.length ? items.map((f) => `<div class="item"><div class="grow">${esc(f.m)}</div><small>${new Date(f.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</small></div>`).join('') : '<div class="item desc">아직 소식이 없어요.</div>';
  h += '</div>';
  if (ui.battles.length) h += '<h4>⚔ 최근 전투</h4><div class="list">' + ui.battles.slice(-8).reverse().map((b) => `<div class="item"><div class="grow">${esc(b.report)}</div><small>${b.when}</small></div>`).join('') + '</div>';
  return h;
}
export { CROPS, FACTORY, rankOf };
