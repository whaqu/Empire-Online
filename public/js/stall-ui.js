// 가게 화면: 어느 건물에서나 진열된 물건을 보고 사고, 내 물건(황제는 국고 물건)을 올린다. 판정은 서버.
import { RES, RES_KEYS, STALL, BUILDINGS } from '../shared/data.js';
import { myCan, S } from './state.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (k) => `<i class="ri ri-${k}"></i>`;

// 여러 칸 건물은 머리 칸으로
export function stallHead(i, s) {
  const v = S.parcels.get(i), b = v && v.b[s];
  if (!b) return null;
  if (b.k === 'part' || (b.k === 'custom' && !b.cb)) return { v, b: v.b[b.ref], s: b.ref };
  return { v, b, s };
}
// 내가 이 건물에 물건을 올릴 수 있는가 (서버 canStall 과 같은 규칙)
export function canStallHere(v, b) {
  const me = S.me;
  if (!me || !v || !b) return false;
  const n = me.n && S.nations.get(me.n);
  const resident = (b.rs || []).some((r) => r.p === S.you);
  if (b.k === 'house') return b.own ? b.own === S.you || resident : (n && v.o === 'n:' + n.id && n.emp === S.you) || resident;
  if (b.own) return b.own === S.you || resident;
  if (v.o === 'p:' + S.you) return true;
  return !!(n && v.o === 'n:' + n.id);
}
// 지은 사람 / 주인 한 줄
export function builderLine(v, b) {
  if (!b) return '';
  const nat = v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null;
  const who = b.bn ? `🔨 ${esc(b.bn)}` : '';
  const own = b.own ? '개인 건물' : nat ? `「${esc(nat.name)}」 나라 건물` : '';
  return [who, own].filter(Boolean).join(' · ');
}

export function stallPanel(arg, st) {
  const [i, s0] = String(arg || '').split(':').map(Number);
  const h = stallHead(i, s0);
  if (!h || !h.b) return ['가게', '<p class="desc">건물이 없어요.</p>'];
  const { v, b, s } = h, me = S.me, def = BUILDINGS[b.k];
  const sl = b.sl || [];
  const canSell = canStallHere(v, b);
  const n = me.n && S.nations.get(me.n);
  const emp = n && myCan('market') && v.o === 'n:' + n.id;
  const ownerCtl = b.own ? b.own === S.you : v.o === 'p:' + S.you || emp;
  let html = `<div class="desc">${def.name} · ${builderLine(v, b) || '주인 없음'}${v.o.startsWith('n:') && !emp ? ` · 수수료 ${Math.round(STALL.fee * 100)}%는 나라 국고로` : ''}</div>`;
  html += '<div class="list stall">';
  if (!sl.length) html += `<div class="item desc">아직 진열된 물건이 없어요.${canSell ? ' 아래에서 올려 보세요!' : ''}</div>`;
  for (const it of sl) {
    const mine = it.p === S.you || (emp && it.p === 'n:' + n.id);
    const maxBuy = Math.max(0, Math.min(it.n, Math.floor(me.gold / it.pr)));
    html += `<div class="item"><div class="grow"><div class="name">${ico(it.r)}${RES[it.r].name} <b>${it.n}</b>개</div><small>개당 <b>${it.pr}</b>골드 · ${esc(it.pn)}</small></div>
      ${mine || ownerCtl ? `<button class="btn small" data-s="stalltake" data-k="${it.id}" data-i="${i}" data-z="${s}">${mine ? '거두기' : '내리기'}</button>` : ''}
      ${mine ? '' : `<span class="buyset"><button class="btn small primary" data-s="stallbuy" data-k="${it.id}" data-i="${i}" data-z="${s}" data-n="1" ${maxBuy ? '' : 'disabled'}>1개 ${it.pr}</button>${maxBuy > 1 ? `<button class="btn small primary" data-s="stallbuy" data-k="${it.id}" data-i="${i}" data-z="${s}" data-n="${maxBuy}">${maxBuy}개 ${maxBuy * it.pr}</button>` : ''}</span>`}</div>`;
  }
  html += '</div>';
  if (canSell) {
    const src = st.src === 'nat' && emp ? 'nat' : 'bag';
    const box = src === 'nat' ? (S.nx && S.nx.stock) || {} : me.bag;
    const have = RES_KEYS.filter((k) => (box[k] || 0) > 0);
    const r = have.includes(st.r) ? st.r : have[0];
    html += `<h4>🏷 물건 올리기 <small>${sl.length}/${STALL.max}칸</small></h4>`;
    if (emp) html += `<div class="row seg"><button class="btn small ${src === 'bag' ? 'primary' : ''}" data-s="stallsrc" data-v="bag">내 가방</button><button class="btn small ${src === 'nat' ? 'primary' : ''}" data-s="stallsrc" data-v="nat">국고</button></div>`;
    if (!have.length) html += `<p class="desc">${src === 'nat' ? '국고' : '가방'}에 팔 물건이 없어요.</p>`;
    else {
      html += `<div class="ipal stallpick">${have.map((k) => `<button class="pal ${k === r ? 'on' : ''}" data-s="stallres" data-v="${k}">${ico(k)}${RES[k].name}<small>${box[k]}개</small></button>`).join('')}</div>
        <div class="row stallform"><label>개수 <input id="stn" type="number" min="1" max="${Math.min(STALL.maxN, box[r])}" value="${Math.min(box[r], st.n || box[r])}"></label>
        <label>개당 값 (골드)<input id="stpr" type="number" min="1" max="${STALL.priceMax}" value="${st.pr || RES[r].sell + 1 || 2}"></label>
        <button class="btn primary" data-s="stallput" data-i="${i}" data-z="${s}" data-r="${r}" data-nat="${src === 'nat' ? 1 : ''}">올리기</button></div>
        <small class="desc">시장에서 팔면 개당 ${RES[r].sell}골드 · 손님은 건물 안이나 앞에서 살 수 있어요.</small>`;
    }
  } else html += '<p class="desc">이 건물의 주인·입주자·그 나라 사람만 물건을 올릴 수 있어요.</p>';
  return [`🛒 ${def.name} 가게`, html];
}

// 가게 화면의 버튼 처리. 처리했으면 true
export function stallClick(ui, b) {
  const a = b.dataset.s, st = (ui.stall = ui.stall || {});
  if (a === 'stallsrc') { st.src = b.dataset.v; st.r = null; ui.renderPanel(true); return true; }
  if (a === 'stallres') { st.r = b.dataset.v; st.n = 0; ui.renderPanel(true); return true; }
  if (a === 'stallput') {
    const n = Math.floor(+document.getElementById('stn').value || 0), pr = Math.floor(+document.getElementById('stpr').value || 0);
    if (n < 1 || pr < 1) { ui.toast('개수와 값을 적어 주세요.', 'err'); return true; }
    st.pr = pr;
    ui.send({ t: 'stallput', i: +b.dataset.i, s: +b.dataset.z, r: b.dataset.r, n, pr, nat: !!b.dataset.nat });
    return true;
  }
  if (a === 'stallbuy') { ui.send({ t: 'stallbuy', i: +b.dataset.i, s: +b.dataset.z, k: +b.dataset.k, n: +b.dataset.n }); return true; }
  if (a === 'stalltake') { ui.send({ t: 'stalltake', i: +b.dataset.i, s: +b.dataset.z, k: +b.dataset.k }); return true; }
  return false;
}
