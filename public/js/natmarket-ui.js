// 나라 시장(국고 판매·회원 매물)과 나라 땅 분양/경매/회수 화면. 판정은 서버.
import { buildingDist } from '../shared/interior.js';
import { RES, RES_KEYS, LAND, NATMARKET } from '../shared/data.js';
import { slotCenter } from '../shared/world.js';
import { myCan, S, myNation } from './state.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 나라 상점 근처인지 (서버 판정과 같은 거리)
export function nearNatShop(ui) {
  const n = myNation();
  if (!n) return 'none';
  if (S.inside && S.inside.k === 'shop') { const v = S.parcels.get(S.inside.i); if (v && v.o === 'n:' + n.id) return 'ok'; }
  const me = ui.myPos();
  let any = false;
  for (const [i, v] of S.parcels) {
    if (v.o !== 'n:' + n.id) continue;
    v.b.forEach((b, s) => {
      if (!b || b.k !== 'shop' || b.done > Date.now()) return;
      any = true;
      if (buildingDist(i, s, b, me) <= NATMARKET.shopRange) any = 'ok';
    });
    if (any === 'ok') return 'ok';
  }
  return any ? 'far' : 'none';
}

export function natMarketHtml(ui) {
  const n = myNation(), nx = S.nx, me = S.me;
  if (!n || !nx) return '<p class="desc">나라에 들어가면 나라 시장을 쓸 수 있어요.</p>';
  const emp = myCan('market');
  const where = nearNatShop(ui);
  let h = '';
  if (where === 'none') h += '<p class="desc">나라에 <b>상점</b>을 지으면 나라 시장이 열려요. 국고 재료(건축 부자재)를 사고, 나라 사람끼리 물건을 사고팔 수 있어요.</p>';
  else if (where === 'far') h += '<p class="desc">나라 상점 가까이(또는 안)에 가야 사고팔 수 있어요. 목록은 어디서든 볼 수 있어요.</p>';
  const can = where === 'ok';
  h += `<h4>국고에서 사기 <small>골드는 국고로</small></h4><div class="list">`;
  for (const k of RES_KEYS) {
    const pr = nx.mk ? nx.mk[k] : 0, have = nx.stock[k] || 0;
    if (!pr && !emp) continue;
    h += `<div class="item"><i class="ri ri-${k}"></i><div class="grow"><div class="name">${RES[k].name} <small>국고 ${have}</small></div>
      <small>${pr ? `개당 ${pr}골드` : '팔지 않음'}${emp ? ` · <button class="btn small" data-s="natprice" data-k="${k}" data-p="${pr}">가격</button>` : ''}</small></div>
      ${pr ? `<button class="btn small" data-s="natbuyres" data-k="${k}" data-n="1" ${can && have ? '' : 'disabled'}>1</button><button class="btn small primary" data-s="natbuyres" data-k="${k}" data-n="10" ${can && have ? '' : 'disabled'}>10</button>` : ''}</div>`;
  }
  h += '</div><h4>나라 사람 매물</h4><div class="list">';
  const ord = nx.ord || [];
  if (!ord.length) h += '<div class="item desc">올라온 매물이 없어요.</div>';
  for (const o of ord) {
    const mine = o.p === S.you;
    h += `<div class="item"><i class="ri ri-${o.res}"></i><div class="grow"><div class="name">${RES[o.res].name} ${o.n}개</div><small>개당 ${o.pr}골드 · ${esc(o.pn)}${mine ? ' (나)' : ''}</small></div>
      ${mine || emp ? `<button class="btn small" data-s="natcancel" data-id="${o.id}">내리기</button>` : ''}
      ${mine ? '' : `<button class="btn small primary" data-s="natfill" data-id="${o.id}" data-n="${o.n}" ${can && me.gold >= o.pr ? '' : 'disabled'}>사기</button>`}</div>`;
  }
  h += '</div>';
  const keys = RES_KEYS.filter((k) => me.bag[k]);
  if (can && keys.length) {
    h += `<h4>내 물건 올리기 <small>수수료 ${Math.round(NATMARKET.feeRate * 100)}% 국고로</small></h4><div class="row" style="display:flex;gap:6px;flex-wrap:wrap">
      <select id="nores">${keys.map((k) => `<option value="${k}">${RES[k].name} (${me.bag[k]})</option>`).join('')}</select>
      <input id="non" type="number" min="1" value="1" style="width:70px" placeholder="개수">
      <input id="nopr" type="number" min="1" value="${RES[keys[0]].buy}" style="width:80px" placeholder="개당 골드">
      <button class="btn primary" data-s="natorder">올리기</button></div>`;
  }
  // 분양 중인 나라 땅
  const lands = [];
  for (const [i, v] of S.parcels) if (v.o === 'n:' + n.id && (v.ns || (v.au && v.au.nat))) lands.push([i, v]);
  h += '<h4>나라 땅 분양·경매</h4><div class="list">';
  if (!lands.length) h += `<div class="item desc">분양 중인 땅이 없어요.${myCan('estate') ? ' 나라 땅을 누르고 「분양」이나 「나라 경매」로 내놓을 수 있어요.' : ''}</div>`;
  for (const [i, v] of lands) {
    const c = slotCenter(i, 0);
    h += `<div class="item"><div class="grow"><div class="name">땅 (${Math.round(c.x)}, ${Math.round(c.y)})</div><small>${v.ns ? `분양가 ${v.ns}골드` : `나라 경매 · ${v.au.by ? `현재 ${v.au.bid}골드` : `시작 ${v.au.st}골드`}`}</small></div>
      ${v.ns && n.emp !== S.you ? `<button class="btn small primary" data-s="natbuyland" data-i="${i}" ${me.gold >= v.ns ? '' : 'disabled'}>분양받기</button>` : ''}
      <button class="btn small" data-s="aucgo" data-i="${i}">보기</button></div>`;
  }
  return h + '</div>';
}

// 땅 카드에 붙는 나라 분양 정보·버튼
export function natLandHtml(v) {
  const n = myNation();
  if (!n || v.o !== 'n:' + n.id) return v.h ? `<div class="desc">🏡 ${esc(v.h.pn)}님의 땅 (나라 분양)</div>` : '';
  const emp = n.emp === S.you, est = myCan('estate');
  let h = '';
  if (v.h) {
    h += `<div class="desc">🏡 ${v.h.p === S.you ? '<b>내가 분양받은 땅</b> · 집·상점·주점을 내 재료로 지을 수 있어요' : `${esc(v.h.pn)}님이 분양받은 땅`}</div>`;
    if (est && v.h.p !== S.you) h += `<div class="row"><button class="btn small danger" data-a="natreclaim">회수 (${v.h.pr || 0}골드 돌려줌)</button></div>`;
  } else if (v.ns) {
    h += `<div class="desc">🏷 분양 중 · ${v.ns}골드</div><div class="row">`;
    if (!emp) h += `<button class="btn small primary" data-a="natbuyland">분양받기</button>`;
    if (est) h += '<button class="btn small" data-a="natunlist">분양 취소</button>';
    h += '</div>';
  } else if (est && !v.au && !v.b.some((b) => b && b.k === 'capital')) {
    h += `<div class="row"><button class="btn small" data-a="natlist">🏷 분양</button><button class="btn small" data-a="natauc">🔨 나라 경매</button></div>`;
  }
  return h;
}

// 버튼 처리 (시트: data-s, 카드: data-a). 처리했으면 true
export function natAction(ui, name, d, sel) {
  const send = (m) => ui.send(m);
  switch (name) {
    case 'natbuyres': send({ t: 'natbuyres', res: d.k, n: +d.n }); return true;
    case 'natprice': {
      const v = prompt(`${RES[d.k].name} 국고 판매가 (개당 골드, 0 = 팔지 않음)`, d.p);
      if (v !== null) send({ t: 'natprice', res: d.k, price: Math.max(0, Math.floor(+v || 0)) });
      return true;
    }
    case 'natcancel': send({ t: 'natcancel', id: +d.id }); return true;
    case 'natfill': {
      const v = prompt('몇 개 살까요?', d.n);
      if (v) send({ t: 'natfill', id: +d.id, n: Math.max(1, Math.floor(+v || 1)) });
      return true;
    }
    case 'natorder': {
      const res = document.getElementById('nores').value, n = +document.getElementById('non').value, price = +document.getElementById('nopr').value;
      send({ t: 'natorder', res, n, price });
      return true;
    }
    case 'natbuyland': {
      const i = d.i != null ? +d.i : sel && sel.i;
      const v = S.parcels.get(i);
      if (v && confirm(`${v.ns}골드에 이 땅을 분양받을까요? 나라가 회수하면 산 값을 돌려받아요.`)) send({ t: 'natbuyland', i });
      return true;
    }
    case 'natlist': {
      const v = prompt(`분양가 (골드, 최소 ${LAND.held.minPrice})`, '100');
      if (v) send({ t: 'natlist', i: sel.i, price: Math.floor(+v || 0) });
      return true;
    }
    case 'natunlist': send({ t: 'natlist', i: sel.i, off: true }); return true;
    case 'natauc': {
      const v = prompt('나라 경매 시작가 (골드) — 나라 사람만 입찰해요', '50');
      if (v) send({ t: 'natauction', i: sel.i, start: Math.floor(+v || 0), min: 60 });
      return true;
    }
    case 'natreclaim': if (confirm('이 땅을 회수할까요? 산 값을 국고에서 돌려주고, 그 위 개인 건물은 나라 것이 돼요.')) send({ t: 'natreclaim', i: sel.i }); return true;
  }
  return false;
}
