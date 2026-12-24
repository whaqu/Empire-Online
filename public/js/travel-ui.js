// 🐎⛴ 교통 화면: 행동 바(마차 상인·항구), 말 타기/먹이 버튼, 배 도착 알리기. 판정은 서버(ride.js·port.js).
import { RIDE, HORSE, PORT, RES, PLAYER, EXCAVATOR } from '../shared/data.js';
import { excPlan } from '../shared/excavator.js';
import { posAt, parcelIndex } from '../shared/world.js';
import { MERCHANT, harborList, restedStamina } from '../shared/travel.js';
import { S, now, myNation, myCan } from './state.js';

// 🚜 서 있는 땅에서 굴착기를 쓰면 치워질 것
function planHere(p) {
  const n = myNation(), mine = (v) => v.o === 'p:' + S.you || (!!n && v.o === 'n:' + n.id && myCan('land'));
  return excPlan(S.parcels, parcelIndex(p.x, p.y), mine, (id) => !!(S.nodes.get(id) || {}).g);
}
function excActions(add, ui, p) {
  if (!S.me.exc) { ui.excArm = null; return; }
  const here = parcelIndex(p.x, p.y), plan = planHere(p);
  if (ui.excArm && (ui.excArm.i !== here || !plan.ids.length)) ui.excArm = null;   // 자리를 옮기면 취소
  if (!plan.ids.length) return;
  const sub = `땅 ${plan.list.length}곳 · 나무 ${plan.tree} · 바위 ${plan.rock}`;
  if (!ui.excArm) add('exc', '🚜', '굴착기 쓰기', () => { ui.excArm = { i: here, list: plan.list }; }, sub);
  else {
    ui.excArm.list = plan.list;
    add('excgo', '✅', '빨간 테두리 안 치우기', () => { ui.send({ t: 'excuse', i: here }); ui.excArm = null; }, sub + ' · 되돌릴 수 없어요');
    add('excno', '✖', '취소', () => { ui.excArm = null; });
  }
}

const cost = (def) => [`국고 ${def.gold}골드`, ...Object.entries(def.res).map(([k, v]) => `${RES[k].name} ${v}`)].join(' · ');

export function travelActions(add, ui, p) {
  const rd = S.me.rd;
  if (Math.hypot(p.x - MERCHANT.x, p.y - MERCHANT.y) <= PLAYER.interactRange) {
    if (!rd) add('horse', '🐎', '말 사기', () => ui.send({ t: 'horsebuy', k: 'horse' }), `마차 상인 · ${RIDE.horse.cost}골드`);
    else if (rd.k === 'horse') add('cart', '🛞', '마차 사기', () => ui.send({ t: 'horsebuy', k: 'cart' }), `마차 상인 · ${RIDE.cart.cost}골드 · 더 멀리`);
    if (!S.me.exc) add('excbuy', '🚜', '굴착기 빌리기', () => ui.send({ t: 'excbuy' }), `1회용 · ${EXCAVATOR.cost}골드 · 땅 ${EXCAVATOR.parcels}곳 나무·바위 치움`);
  }
  excActions(add, ui, p);
  harborList().forEach((h, k) => {
    const lv = S.ports[k] || 0, atIsle = Math.hypot(p.x - h.isle.x, p.y - h.isle.y), atMain = Math.hypot(p.x - h.main.x, p.y - h.main.y);
    if (lv && (atIsle <= 5 || atMain <= 5)) add('sail', '⛴', atIsle <= 5 ? '육지로 가기' : `${h.name}로 가기`, () => ui.send({ t: 'sail', k }), `${PORT.levels[lv - 1].name} 타기`);
    const n = myNation(), v = S.parcels.get(h.parcel), next = PORT.levels[lv];
    if (atIsle <= 10 && next && n && v && v.o === 'n:' + n.id) add('port', '⚓', lv ? `${next.name}로 키우기` : '항구 건설', () => ui.send({ t: 'port', k }), cost(next));
  });
}

export class RideBar {
  constructor(ui) {
    this.ui = ui; this.docked = null;
    this.el = document.createElement('div');
    this.el.id = 'ridebar'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      if (b.dataset.r === 'mount') this.toggle(); else ui.send({ t: 'feed', res: b.dataset.k });
    });
    window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h' && e.target.tagName !== 'INPUT' && S.me && S.me.rd) this.toggle(); });
  }
  toggle() { this.ui.send({ t: 'mount', on: !(S.me.rd && S.me.rd.on) }); }
  // 화면용 체력: 타는 중엔 빠르게 간 만큼 줄고, 쉬는 중엔 시간만큼 찬다
  stamina(rd) {
    if (this.rd !== rd) { this.rd = rd; this.used = 0; this.last = null; }
    if (!rd.on) return restedStamina(rd.k, rd.st, rd.t, rd.fed, now());
    const me = S.players.get(S.you);
    if (me && me.mv) {
      const q = posAt(me.mv, now());
      const step = this.last ? Math.hypot(q.x - this.last.x, q.y - this.last.y) : 0;
      if (me.mv.sp > PLAYER.speed && step < 20) this.used += step;
      this.last = q;
    }
    return Math.max(0, rd.st - this.used);
  }
  render() {
    const me = S.players.get(S.you), rd = S.me && S.me.rd;
    // 배가 다 왔으면 내려 달라고 알린다
    if (me && me.mv && me.mv.sh && !posAt(me.mv, now()).moving && this.docked !== me.mv) { this.docked = me.mv; this.ui.send({ t: 'dock' }); }
    const show = !!rd && !S.inside;
    this.el.classList.toggle('hidden', !show);
    if (!show) return;
    const max = RIDE[rd.k].stamina, pct = Math.round(this.stamina(rd) / max * 100);
    const food = !rd.on && pct < 100 ? HORSE.foods.find((k) => S.me.bag[k] >= 1) : null;
    const html = `<button class="btn ${rd.on ? '' : 'primary'}" data-r="mount" ${!rd.on && pct < HORSE.minStart * 100 ? 'disabled' : ''}>${rd.k === 'cart' ? '🛞' : '🐎'} ${rd.on ? '내리기' : '타기'}</button>
      <div class="rbar"><i style="width:${pct}%"></i></div><small>체력 ${pct}%${!rd.on && pct < 100 ? (rd.fed > now() ? ' · 🥕 빠른 회복' : ' · 쉬는 중') : ''}</small>
      ${food ? `<button class="btn small" data-r="feed" data-k="${food}">🥕 ${RES[food].name} 먹이기 (${S.me.bag[food]})</button>` : ''}`;
    if (html !== this.html) { this.html = html; this.el.innerHTML = html; }
  }
}
