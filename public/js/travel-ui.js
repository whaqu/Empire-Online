// 🐎⛴ 교통 화면: 행동 바(마차 상인·항구), 말 타기/먹이 버튼, 배 도착 알리기. 판정은 서버(ride.js·port.js).
import { RIDE, HORSE, PORT, RES, PLAYER, EXCAVATOR } from '../shared/data.js';
import { excSum, needsClear } from '../shared/excavator.js';
import { posAt, parcelIndex, parcelCenter } from '../shared/world.js';
import { MERCHANT, harborList, restedStamina } from '../shared/travel.js';
import { S, now, myNation, myCan } from './state.js';

// 🚜 굴착기: 「쓰기」를 누르면 지도에서 내 땅을 하나씩 눌러 고른다 (ui.excArm = 고르는 중)
const myLand = (v) => { const n = myNation(); return !!v && (v.o === 'p:' + S.you || (!!n && v.o === 'n:' + n.id && myCan('land'))); };
const gone = (id) => !!(S.nodes.get(id) || {}).g;
export function excTap(ui, wx, wy) {
  const list = ui.excArm.list, i = parcelIndex(wx, wy), v = S.parcels.get(i), k = list.indexOf(i);
  if (k >= 0) { list.splice(k, 1); return; }   // 다시 누르면 빼기
  if (!myLand(v)) return ui.toast('내 땅(나라 땅은 땅 권한 필요)만 고를 수 있어요.', 'err');
  if (!needsClear(i, v, gone)) return ui.toast('이미 다 민 땅이에요.', 'err');
  const p = ui.myPos(), c = parcelCenter(i);
  if (Math.hypot(p.x - c.x, p.y - c.y) > EXCAVATOR.reach) return ui.toast('너무 먼 땅이에요. 가까이 가서 골라 주세요.', 'err');
  if (list.length >= EXCAVATOR.parcels) return ui.toast(`한 대로 ${EXCAVATOR.parcels}곳까지예요. 빼려면 고른 땅을 다시 누르세요.`, 'err');
  list.push(i);
}
// 고르는 중이면 true (다른 행동은 숨김)
export function excPicking(ui, add) {
  if (!ui.excArm) return false;
  if (!S.me.exc) { ui.excArm = null; return false; }
  const list = ui.excArm.list;
  if (list.length) {
    const s = excSum(S.parcels, list, gone);
    add('excgo', '✅', `땅 ${list.length}곳 밀기`, () => { ui.send({ t: 'excuse', list: [...list] }); ui.excArm = null; }, `나무 ${s.tree} · 바위 ${s.rock} · 광맥 ${s.vein} · 되돌릴 수 없어요`);
  }
  add('excno', '✖', '취소', () => { ui.excArm = null; }, list.length ? `${list.length}/${EXCAVATOR.parcels}곳 고름` : `밀 땅을 눌러 고르세요 (최대 ${EXCAVATOR.parcels}곳)`);
  return true;
}
function excActions(add, ui, p) {
  if (S.me.exc && myLand(S.parcels.get(parcelIndex(p.x, p.y)))) add('exc', '🚜', '굴착기 쓰기', () => { ui.select(null); ui.excArm = { list: [] }; }, `남은 ${S.me.exc}대 · 밀 땅 고르기`);
}

export function travelActions(add, ui, p) {
  const rd = S.me.rd;
  if (Math.hypot(p.x - MERCHANT.x, p.y - MERCHANT.y) <= PLAYER.interactRange) {
    if (!rd) add('horse', '🐎', '말 사기', () => ui.send({ t: 'horsebuy', k: 'horse' }), `마차 상인 · ${RIDE.horse.cost}골드`);
    else if (rd.k === 'horse') add('cart', '🛞', '마차 사기', () => ui.send({ t: 'horsebuy', k: 'cart' }), `마차 상인 · ${RIDE.cart.cost}골드 · 더 멀리`);
    const have = S.me.exc || 0;
    for (const k of [1, 5]) if (have + k <= EXCAVATOR.max) add('excbuy' + k, '🚜', `굴착기 ${k}대 빌리기`, () => ui.send({ t: 'excbuy', n: k }), `${EXCAVATOR.cost * k}골드 · 1대 = 땅 ${EXCAVATOR.parcels}곳${have ? ` · 지금 ${have}대` : ''}`);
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
