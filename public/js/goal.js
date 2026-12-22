// 「자원 모으기」: 건국·건설·업그레이드에 재료가 모자라면 그 옆 버튼을 눌러, 퀘스트 카드 아래에 모은 양을 계속 띄운다.
// 보여주기만 한다 (판정·결제는 서버). 새로고침해도 남게 이 기기에 저장.
import { RES, NODES } from '../shared/data.js';
import { nodeById, chunk, CHUNKS_PER_ROW, CENTER } from '../shared/world.js';
import { S, nodeAmount } from './state.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NODE_OF = Object.fromEntries(Object.entries(NODES).map(([k, d]) => [d.res, k]));   // 자원 → 캐는 곳
const HINT = { wood: '숲의 나무', stone: '바위지대 바위', coal: '바위지대 석탄', ore: '바위지대·산가 철광맥', plank: '제재소·시장', iron: '제련소·시장', parts: '공방·시장', gold: '시장에서 자원 팔기' };

// 가진 양 (캐는 중인 것은 gathering 에 담아 더한다)
export function haveOf(k, src, me, nx) {
  if (src === 'nation') return Math.floor((nx && (k === 'gold' ? nx.gold : nx.stock[k])) || 0);
  return Math.floor((me && (k === 'gold' ? me.gold : me.bag[k])) || 0);
}
export function progress(goal, me, nx, gathering = {}) {
  return Object.entries(goal.cost).map(([k, need]) => {
    const have = haveOf(k, goal.src, me, nx) + (goal.src === 'bag' ? gathering[k] || 0 : 0);
    return { k, need, have, left: Math.max(0, need - have) };
  });
}
// 재료 목록 옆에 붙이는 버튼. 모자란 것이 없으면 빈 글
export function goalBtn(title, cost, src = 'bag', extra = {}) {
  const goal = { title, cost, src, ...extra };
  if (!progress(goal, S.me, S.nx).some((r) => r.left)) return '';
  return `<div class="goalrow"><button type="button" class="btn small" data-goal="${esc(JSON.stringify(goal))}">🧺 자원 모으기</button></div>`;
}

export class Goal {
  constructor(ui) {
    this.ui = ui; this.goal = null; this.html = ''; this.done = false;
    try { this.goal = JSON.parse(localStorage.getItem('eo_goal')); } catch { /* 저장 없음 */ }
    this.el = document.createElement('div'); this.el.id = 'goal'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    // 어느 창의 버튼이든 여기서 먼저 받는다 (작은 카드가 펼쳐지는 것 등 다른 동작은 안 하게)
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-goal]');
      if (!b) return;
      e.stopPropagation(); e.preventDefault();
      this.set(JSON.parse(b.dataset.goal));
    }, true);
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return this.clear();
      const r = e.target.closest('[data-r]');
      if (r) this.show(r.dataset.r);
    });
  }
  set(goal) {
    this.goal = { ...goal, who: S.you };
    this.done = false;
    try { localStorage.setItem('eo_goal', JSON.stringify(this.goal)); } catch { /* 저장 안 됨 */ }
    const ui = this.ui;
    ui.close(); if (ui.bm.active) ui.bm.close(); if (ui.fxe.active) ui.fxe.close(); ui.drawerOpen = false; ui.ctxMore = false; ui.lastCtx = '';
    ui.toast(`「${goal.title}」 재료를 모아요. 자원 이름을 누르면 있는 곳을 보여줘요.`);
    this.render();
  }
  clear() {
    this.goal = null;
    try { localStorage.removeItem('eo_goal'); } catch { /* 무시 */ }
    this.render();
  }
  // 그 자원이 있는 가장 가까운 곳으로 화면을 돌린다
  show(k) {
    const ui = this.ui, p = ui.myPos(), kind = NODE_OF[k];
    if (k === 'gold' || (!kind && RES[k])) { ui.cam.panTo(CENTER.x, CENTER.y); return ui.toast(`${k === 'gold' ? '골드' : RES[k].name}: ${HINT[k] || '시장에서 사기'}`); }
    let best = null, bd = 1e9;
    const cx0 = Math.floor(p.x / 64), cy0 = Math.floor(p.y / 64);
    for (let cy = cy0 - 2; cy <= cy0 + 2; cy++) for (let cx = cx0 - 2; cx <= cx0 + 2; cx++) {
      if (cx < 0 || cy < 0 || cx >= CHUNKS_PER_ROW || cy >= CHUNKS_PER_ROW) continue;
      for (const n of chunk(cx, cy).nodes) {
        const d = Math.hypot(n.x - p.x, n.y - p.y);
        if (n.kind === kind && d < bd && nodeAmount(n.id) >= 3) { bd = d; best = n; }
      }
    }
    if (!best) return ui.toast('가까운 곳에 없어요. 지도에서 다른 곳을 찾아보세요.', 'err');
    ui.cam.panTo(best.x, best.y);
    ui.toast(`${NODES[kind].name}: ${Math.round(bd)}칸 떨어진 곳을 보여줘요. 움직이면 돌아와요.`);
  }
  // 캐는 중인 양
  gathering() {
    const mp = S.players.get(S.you);
    if (!mp || mp.g == null || !nodeById(mp.g)) return {};
    const est = this.ui.gatherEstimate(mp.g);
    return { [est.def.res]: est.got };
  }
  render() {
    const g = this.goal, me = S.me;
    if (g && me && g.found && me.n) return this.clear();   // 건국했으면 끝
    const show = !!(g && me && g.who === S.you);
    this.el.classList.toggle('hidden', !show);
    if (!show) { this.html = ''; return; }
    const rows = progress(g, me, S.nx, this.gathering());
    const land = g.found ? [...S.parcels.values()].some((v) => v.o === 'p:' + S.you) : true;
    const all = land && rows.every((r) => !r.left);
    if (all && !this.done) this.ui.toast(`✅ 「${g.title}」 재료를 다 모았어요!`, 'news');
    this.done = all;
    const html = `<div class="gh"><b>🧺 ${esc(g.title)}</b><button type="button" data-x aria-label="닫기">✕</button></div>
      ${g.src === 'nation' ? '<small>국고 재료 (캐서 기부하면 늘어요)</small>' : ''}
      ${g.found && !land ? '<div class="gr lack"><span>내 땅</span><b>먼저 사기</b></div>' : ''}
      ${rows.map((r) => `<button type="button" class="gr ${r.left ? 'lack' : 'ok'}" data-r="${r.k}" title="${HINT[r.k] || ''}">
        <span><i class="ri ri-${r.k}"></i>${r.k === 'gold' ? '골드' : RES[r.k].name}</span><b>${r.have}/${r.need}${r.left ? ` <em>-${r.left}</em>` : ' ✔'}</b>
        <u><i style="width:${Math.min(100, (r.have / r.need) * 100)}%"></i></u></button>`).join('')}
      ${all ? '<div class="gdone">다 모았어요!</div>' : ''}`;
    if (html !== this.html) { this.html = html; this.el.innerHTML = html; }
  }
}
