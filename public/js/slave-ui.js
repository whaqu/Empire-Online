// 노예 상태·왕위 물려주기 화면 조각 (판정은 server/slave.js)
import { RES, RES_KEYS, SLAVE, NATION } from '../shared/data.js';
import { now } from './state.js';
import { goalBtn } from './goal.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const left = (s) => (now() > s.until ? '기한 지남' : `<span class="cd" data-end="${s.until}"></span> 남음`);

export const slaveTag = (s) => `<span class="tag war">⛓ 노예 · ${RES[s.res].name} ${s.paid}/${s.amt} · ${left(s)}</span>`;

export function royalButtons(m) {
  const b = (act, text, cls = '') => `<button class="btn small ${cls}" data-s="${act}" data-p="${m.id}" data-n="${esc(m.name)}">${text}</button>`;
  if (m.sl) return b('free', '🕊 풀어주기', 'primary');
  return b('abdicate', '👑 물려주기') + (m.fame < NATION.ranks[1].min ? b('enslaveform', '⛓ 노예') : '');
}

export function enslaveForm(m) {
  return `<div class="row stallform"><label>상납 자원<select id="slres">${RES_KEYS.map((k) => `<option value="${k}">${RES[k].name}</option>`).join('')}</select></label>
    <label>개수<input id="sln" type="number" min="1" max="${SLAVE.maxAmount}" value="50"></label>
    <label>기간(시간)<input id="slh" type="number" min="1" max="${SLAVE.maxHours}" value="24"></label>
    <button class="btn danger" data-s="enslave" data-p="${m.id}" data-n="${esc(m.name)}">⛓ 노예로 만들기</button></div>`;
}

export function slaveBox(me, nearDepot) {
  const s = me.sl, over = now() > s.until, have = me.bag[s.res] || 0;
  return `<div class="item" style="flex-wrap:wrap"><div class="grow"><div class="name">⛓ 노예 상태</div>
      <small>${RES[s.res].name} ${s.paid}/${s.amt} · ${left(s)} · 가방에 ${have}개</small>
      <div class="progress"><i style="width:${Math.min(100, (s.paid / s.amt) * 100)}%"></i></div>
      <small>${over ? '기한 안에 못 바쳤어요. 황제가 풀어 줄 때까지 노예예요.' : '기한 안에 다 바치면 풀려요. 궁전·창고 근처에서 상납하세요.'}</small></div>
    ${over ? '' : `<button class="btn primary" data-s="tribute" ${have && nearDepot ? '' : 'disabled'}>상납하기</button>${goalBtn('상납 채우기', { [s.res]: s.amt - s.paid })}`}</div>`;
}
