// 화면 배치 정리: 실제 크기를 재서 버튼끼리 겹치지 않게 놓는다 (CSS만으로는 기기마다 겹침).
// - 퀘스트 카드는 위쪽 표시줄 바로 아래
// - 1인칭(👁) 버튼은 미니맵 바로 아래 (미니맵이 없으면 표시줄 아래 오른쪽)
// - 시트(패널)가 열려 있으면 문 버튼·👁 버튼은 숨김
// - 문 버튼이 아래 메뉴·조이스틱과 겹치면 그 위로 올림
const $ = (id) => document.getElementById(id);
const vis = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
const hit = (a, b, pad = 4) => a.left < b.right + pad && b.left < a.right + pad && a.top < b.bottom + pad && b.top < a.bottom + pad;

let last = '';
export function layoutUI() {
  const body = document.body, hud = $('hud'), mini = $('mini'), quest = $('quest'), eye = $('eyebtn'), door = $('doorbtn');
  body.classList.toggle('sheet-open', !!vis($('sheet')));
  if (!hud) return;
  // 위쪽 표시줄 높이 (미니맵 제외) → 퀘스트 카드 위치
  let hb = 0;
  for (const el of hud.children) if (el !== mini && vis(el)) hb = Math.max(hb, el.getBoundingClientRect().bottom);
  const qTop = Math.round(hb + 6);
  if (quest && quest.style.top !== qTop + 'px') quest.style.top = qTop + 'px';
  // 자원 모으기 현황판: 퀘스트 카드 바로 아래, 같은 너비
  const goal = $('goal');
  if (vis(goal)) {
    const q = vis(quest) ? quest.getBoundingClientRect() : null;
    const t = Math.round(q ? q.bottom + 6 : qTop) + 'px', w = q ? Math.round(q.width) + 'px' : '';
    if (goal.style.top !== t) goal.style.top = t;
    if (goal.style.width !== w) goal.style.width = w;
  }
  // 실내 위쪽 바: 표시줄과 겹치면 그 아래로
  const itop = $('itop');
  if (vis(itop)) {
    itop.style.top = '';
    const r = itop.getBoundingClientRect();
    for (const el of hud.children) if (el !== mini && vis(el) && hit(r, el.getBoundingClientRect(), 2)) { itop.style.top = Math.round(hb + 6) + 'px'; break; }
  }
  // 👁 버튼: 미니맵 아래
  if (eye) {
    const m = vis(mini) ? mini.getBoundingClientRect() : null;
    const top = Math.round(m ? m.bottom + 8 : hb + 8), right = Math.round(m ? innerWidth - m.right + (m.width - 40) / 2 : 10);
    const key = top + ',' + right;
    if (key !== last) { last = key; eye.style.top = top + 'px'; eye.style.right = right + 'px'; eye.style.bottom = 'auto'; }
    // 아래 메뉴(세로로 긴 휴대폰 가로 화면)와 겹치면 미니맵 왼쪽으로
    const dock = $('dock');
    if (m && vis(dock) && vis(eye) && hit(eye.getBoundingClientRect(), dock.getBoundingClientRect())) { eye.style.top = Math.round(m.top) + 'px'; eye.style.right = Math.round(innerWidth - m.left + 8) + 'px'; last = ''; }
  }
  // 살펴보기 카드와 👁 버튼이 겹치면 👁를 카드 아래로
  const ctx0 = $('ctx');
  if (eye && vis(eye) && vis(ctx0) && hit(eye.getBoundingClientRect(), ctx0.getBoundingClientRect())) { eye.style.top = Math.round(ctx0.getBoundingClientRect().bottom + 8) + 'px'; }
  // 카드가 열려 있으면 서랍 탭은 숨김 (카드에 ✕가 있음)
  const tab = $('ctxtab'), ctx = $('ctx');
  if (tab && ctx) tab.style.visibility = ctx.classList.contains('drawer-out') && vis(ctx) ? 'hidden' : '';
  // 세계 소식: 👁 버튼(없으면 미니맵) 아래 오른쪽, 최근 1분 4개
  const feed = $('feed');
  if (feed) {
    const S = window.__eo && window.__eo.S;
    const items = S ? S.feed.filter((f) => Date.now() - f.at < 60000).slice(-4) : [];
    const html = items.map((f) => `<div class="fi" style="opacity:${Math.max(0.35, 1 - (Date.now() - f.at) / 60000)}">${f.m.replace(/[<>&]/g, '')}</div>`).join('');
    if (feed.dataset.h !== html) { feed.dataset.h = html; feed.innerHTML = html; }
    const anchor = vis(eye) ? eye.getBoundingClientRect() : vis(mini) ? mini.getBoundingClientRect() : null;
    if (anchor) { feed.style.top = Math.round(anchor.bottom + 8) + 'px'; }
    feed.classList.toggle('hidden', !items.length || document.body.classList.contains('inside') || innerWidth < 560);
  }
  // 행동 바: 아래 메뉴·조이스틱과 겹치면 위로
  const act = $('actbar');
  if (act && vis(act) && act.children.length) {
    act.style.bottom = '';
    let r = act.getBoundingClientRect();
    for (const id of ['dock', 'joy']) {
      const o = $(id);
      if (!vis(o)) continue;
      const q = o.getBoundingClientRect();
      if (hit(r, q)) { act.style.bottom = Math.round(innerHeight - q.top + 8) + 'px'; r = act.getBoundingClientRect(); }
    }
  }
  // 문 버튼: 아래 메뉴·조이스틱·실내 버튼과 겹치면 위로
  if (door && vis(door)) {
    door.style.bottom = '';
    let r = door.getBoundingClientRect();
    for (const id of ['dock', 'joy', 'iact']) {
      const o = $(id);
      if (!vis(o)) continue;
      const q = o.getBoundingClientRect();
      if (hit(r, q)) { door.style.bottom = Math.round(innerHeight - q.top + 10) + 'px'; r = door.getBoundingClientRect(); }
    }
  }
}

// 개발용: 보이는 UI 요소끼리 겹치는 곳 (검사 스크립트에서 부른다)
export function overlaps() {
  const ids = ['quest', 'goal', 'ctxtab', 'ctx', 'dock', 'joy', 'actbar', 'eyebtn', 'itop', 'iact', 'mini', 'tip', 'treaspill', 'bagpill', 'slowpill'];
  const els = ids.map((id) => [id, $(id)]).filter(([, el]) => vis(el) && el.style.visibility !== 'hidden');
  for (const p of document.querySelectorAll('#hud > .pill')) if (vis(p) && !p.id) els.push(['pill:' + p.textContent.trim().slice(0, 6), p]);
  const out = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i][1].getBoundingClientRect(), b = els[j][1].getBoundingClientRect();
    if (hit(a, b, -1)) out.push(els[i][0] + '×' + els[j][0]);
  }
  // 화면 밖으로 나간 것
  for (const [id, el] of els) { const r = el.getBoundingClientRect(); if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) out.push(id + ' 화면밖'); }
  return out;
}
