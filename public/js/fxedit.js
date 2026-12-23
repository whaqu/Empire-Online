// 공장 만들기 화면: 땅 위 칸을 눌러 기계를 놓고, 같은 칸을 다시 누르면 방향을 돌리고, 치우기 도구로 치운다.
// 판정은 서버(server/factory.js). 여기서는 미리보기(놓을 수 있나)와 명령만.
import { FACTORY, RES, NODES, CROPS } from '../shared/data.js';
import { solve, storeCap, fieldGrowth, DIRS, factoryGroup, goldCapOf, addGold } from '../shared/factory.js';
import { growOf } from './fxscene.js';
import { parcelIndex, parcelOrigin, nodeAtTile, buildingAt, tileAt, T } from '../shared/world.js';
import { S, now, myNation } from './state.js';
import { autoPlan, shopNear } from '../shared/autobuy.js';
import { goalBtn } from './goal.js';
import { fxTips } from './fxtips.js';

const ico = (k) => `<i class="ri ri-${k}"></i>`;
const fmtRate = (r) => (r >= 1 ? r.toFixed(1) : (r * 60).toFixed(0) + '/분').replace(/\.0$/, '') + (r >= 1 ? '/초' : '');

// 땅의 창고 내용 (서버 정산 이후 흐름만큼 더한 예상치)
export function fxStore(i, v, sol) {
  const fx = v.fx;
  if (!fx) return {};
  const st = { ...(fx.st || {}) }, dt = Math.min(FACTORY.maxCatchSec, Math.max(0, (now() - (fx.t || now())) / 1000));
  const cap = storeCap(fx);
  let used = Object.entries(st).reduce((s, [k, x]) => (k === 'gold' ? s : s + x), 0);
  for (const [r, rate] of Object.entries(sol.store)) { const add = Math.min(rate * dt, Math.max(0, cap - used)); st[r] = (st[r] || 0) + add; used += add; }
  if (sol.gold) st.gold = addGold(st.gold || 0, sol.gold * dt, goldCapOf(v));
  return st;
}
// 금고에 모인 돈: 주인이 같은 땅들의 판매 예상치 합
function vaultGold(v, scene) {
  let g = 0;
  for (const [j, u] of S.parcels) if (u.o === v.o && u.fx && u.fx.m) g += fxStore(j, u, scene.fx.solOf(j)).gold || 0;
  return g;
}
// 🏦 정산고: 판매대가 있는 땅의 골드 한도와 업그레이드 버튼
export function siloRow(v, canUp) {
  if (!v.fx || !v.fx.m.some((q) => q[2] === 'sell')) return '';
  const lv = v.gl || 0, cost = FACTORY.goldUpCost[lv], won = (x) => x.toLocaleString();
  const btn = cost && canUp ? `<div class="row"><button class="btn small" data-a="fxsilo">⬆ 정산고 업그레이드 (${v.o.startsWith('n:') ? '국고' : '내 골드'} ${won(cost)} → 한도 ${won(FACTORY.goldCaps[lv + 1])})</button></div>` : '';
  return `<div class="desc">🏦 정산고 ${lv + 1}단계 · 최대 ${won(goldCapOf(v))}골드 · 접속 안 하면 수익 ${FACTORY.offlineRate * 100}%</div>${btn}`;
}
export function fxSummary(i, v, scene) {
  if (!v.fx || !v.fx.m.length) return '';
  const sol = scene.fx.solOf(i), st = fxStore(i, v, sol);
  const items = Object.entries(st).filter(([, n]) => n >= 1).map(([k, n]) => (k === 'gold' ? `💰 ${Math.floor(n)}골드` : `${RES[k].name} ${Math.floor(n)}`));
  // 이어진 땅은 모두 합친 속도를 보여 준다
  const group = factoryGroup(S.parcels, i), sum = { store: {}, gold: 0 };
  for (const j of group) {
    const s = scene.fx.solOf(j);
    for (const [k, r] of Object.entries(s.store)) sum.store[k] = (sum.store[k] || 0) + r;
    sum.gold += s.gold;
  }
  const flow = [...Object.entries(sum.store).map(([k, r]) => `${RES[k].name} ${fmtRate(r)}`), ...(sum.gold ? [`💰 ${fmtRate(sum.gold)}`] : [])];
  const joined = group.length > 1 ? ` · 🔗 이어진 땅 ${group.length}곳 합계` : '';
  const fields = v.fx.m.filter((q) => q[2] === 'field');
  const ripe = fields.filter((q) => q[4] && !(sol.mach.get(q[1] * 8 + q[0]) || {}).auto && fieldGrowth(q, now(), growOf(v)) >= 1).length;
  const rails = v.fx.m.filter((q) => q[2] === 'rail' || q[2] === 'station');
  const railTxt = rails.length ? ` · 🛤 선로 ${rails.length}칸${rails.some((q) => q[2] === 'station') ? ` (역 ${rails.filter((q) => q[2] === 'station').map((q) => (q[4] === 'unload' ? '받기' : '보내기')).join('·')})` : ''}` : '';
  const vault = v.fx.m.some((q) => q[2] === 'vault') ? ` · 🏦 금고 💰 ${Math.floor(vaultGold(v, scene))}골드` : '';
  const farmTxt = fields.length ? ` · 🌾 밭 ${fields.length}칸${ripe ? ` (다 자람 ${ripe})` : ''}` : '';
  return `🏭 기계 ${v.fx.m.length - fields.length - rails.length}개${vault}${farmTxt}${railTxt}${joined}${flow.length ? ' · ' + flow.join(', ') : ''}${items.length ? `<br>📦 ${items.join(', ')}` : ''}`;
}

export class FxEdit {
  constructor(ui, scene) {
    this.ui = ui; this.scene = scene;
    this.active = false; this.i = -1; this.k = 'belt'; this.d = 0; this.tool = 'put'; this.crop = 'wheat';
    this.el = document.createElement('div');
    this.el.id = 'fxbar'; this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.hideTip = fxTips(this.el);   // 누르기보다 먼저 붙인다 (꾹 누름은 누르기가 아님)
    this.el.addEventListener('click', (e) => this.click(e));
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'r') { this.d = (this.d + 1) & 3; this.refreshGhost(); this.render(true); }
      else if (k === 'escape') this.close();
      else if (k === 'x') { this.tool = 'del'; this.render(true); }
      else if (/^[0-9]$/.test(k)) { this.k = Object.keys(FACTORY.kinds).filter((q) => !FACTORY.kinds[q].hidden)[(+k + 9) % 10]; this.tool = 'put'; this.refreshGhost(); this.render(true); }
    });
  }
  open(i) {
    this.active = true; this.i = i; this.tool = 'put'; this.sel = null;
    this.scene.fx.edit = { i, ghost: null };
    this.scene.parcelVer = -1; this.scene.fx.ver = -1;
    document.body.classList.add('fxmode');
    this.el.classList.remove('hidden');
    this.render(true);
    this.ui.toast('컨베이어는 손가락으로 끌어서 깔아요 · 옆으로 뻗으면 갈라지고, 다른 줄에 닿으면 합쳐져요', 'ok');
  }
  close() {
    this.active = false; this.hideTip();
    this.scene.fx.edit = null; this.scene.fx.ver = -1;
    document.body.classList.remove('fxmode');
    this.el.classList.add('hidden');
  }
  // 옆에 있는 같은 주인 땅을 누르면 그 땅으로 편집을 옮긴다
  hop(x, z) {
    const j = parcelIndex(x, z), a = S.parcels.get(this.i), b = S.parcels.get(j);
    if (j === this.i || !a || !b || a.o !== b.o) return;
    this.i = j; this.sel = null; this.last = null;
    this.scene.fx.edit = { i: j, ghost: null };
    this.scene.fx.ver = -1;
  }
  cellOf(x, z) {
    if (parcelIndex(x, z) !== this.i) return null;
    const o = parcelOrigin(this.i);
    return { x: Math.floor(x - o.x), y: Math.floor(z - o.y) };
  }
  machineAt(c) { const v = S.parcels.get(this.i); return v && v.fx ? v.fx.m.find((mm) => mm[0] === c.x && mm[1] === c.y) : null; }
  canPut(c) {
    const def = FACTORY.kinds[this.k], o = parcelOrigin(this.i), wx = o.x + c.x + 0.5, wy = o.y + c.y + 0.5;
    const under = this.machineAt(c);
    if (def.onBelt) return !!under && under[2] === 'belt';
    if (under) return false;
    if (tileAt(wx, wy) === T.WATER || tileAt(wx, wy) === T.MOUNT || buildingAt(wx, wy)) return false;
    const n = nodeAtTile(o.x + c.x, o.y + c.y), st = n && S.nodes.get(n.id), live = n && !(st && st.g) ? n : null;
    return def.on ? !!(live && def.on.includes(live.kind)) : !live;
  }
  // 재료가 모자랄 때: 나라 땅 + 가까운 나라 상점이면 사서 놓을 수 있다
  plan(def) {
    const n = myNation(), nx = S.nx, v = S.parcels.get(this.i);
    const plan = autoPlan(def.cost, 'bag', { bag: S.me.bag, stock: nx ? nx.stock : {}, price: (r) => (nx && nx.mk ? nx.mk[r] || 0 : 0), gold: S.me.gold });
    plan.auto = !!(n && nx && v && v.o === 'n:' + n.id && shopNear(S.parcels, n.id, this.ui.myPos(), now()));
    return plan;
  }
  // 컨베이어 끌어서 깔기: 시작 칸 → 지나간 칸들 (대각선은 두 칸으로, 되돌아가면 지움)
  canDrag() { return this.active && this.tool === 'put' && this.k === 'belt'; }
  dragStart(x, z) {
    this.hop(x, z); this.out = null;
    const c = this.cellOf(x, z);
    this.path = c ? [c] : null;
    return !!c;
  }
  dragTo(x, z) {
    if (this.moving) return this.carry(x, z);
    const c = this.cellOf(x, z), path = this.path;
    if (!path) return;
    if (!c) {   // 땅 밖으로 나감 → 끝 칸이 그쪽을 보게 (옆 땅 컨베이어와 이어짐)
      const last = path[path.length - 1], o = parcelOrigin(this.i), dx = x - (o.x + last.x + 0.5), dy = z - (o.y + last.y + 0.5);
      const q = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3);
      const nx = last.x + DIRS[q][0], ny = last.y + DIRS[q][1];
      if (nx < 0 || ny < 0 || nx > 7 || ny > 7) this.out = q;
      return;
    }
    this.out = null;
    for (let guard = 0; guard < 16; guard++) {
      const last = path[path.length - 1], dx = c.x - last.x, dy = c.y - last.y;
      if (!dx && !dy) break;
      const next = Math.abs(dx) >= Math.abs(dy) ? { x: last.x + Math.sign(dx), y: last.y } : { x: last.x, y: last.y + Math.sign(dy) };
      const at = path.findIndex((q) => q.x === next.x && q.y === next.y);
      if (at >= 0) path.length = at + 1; else path.push(next);
    }
    this.showPath();
  }
  showPath() {
    const e = this.scene.fx.edit, path = this.path;
    if (!e) return;
    if (!path || path.length < 2) { e.path = null; return; }
    e.ghost = null;
    e.path = path.map((c, n) => {
      const a = path[Math.min(n, path.length - 2)], b = path[Math.min(n, path.length - 2) + 1];
      return { x: c.x, y: c.y, d: DIRS.findIndex(([dx, dy]) => dx === b.x - a.x && dy === b.y - a.y), ok: !!this.machineAt(c) || this.canPut(c) };
    });
  }
  // 손을 뗌 → 두 칸 이상 끌었으면 서버에 보낸다 (true)
  dragEnd(send) {
    const m = this.moving;
    if (m) {
      const go = send && (m.to.x !== m.from.x || m.to.y !== m.from.y) && this.canMove(m.to);
      this.moving = null;
      if (go) {
        this.ui.send({ t: 'fxmove', i: this.i, x: m.from.x, y: m.from.y, tx: m.to.x, ty: m.to.y });
        this.sel = { x: m.to.x, y: m.to.y };
      }
      this.refreshGhost(); this.render(true);
      return true;
    }
    const path = this.path;
    this.path = null;
    if (this.scene.fx.edit) this.scene.fx.edit.path = null;
    if (!path || path.length < 2) return false;
    if (send) this.ui.send({ t: 'fxpath', i: this.i, path: path.map((c) => [c.x, c.y]), ...(this.out === null ? {} : { out: this.out }) });
    return true;
  }
  // 꾹 눌러 기계 들기 → 끌어서 옮기기. 놓은 뒤에는 방향 버튼이 뜬다
  lift(x, z) {
    const c = this.cellOf(x, z), mm = c && this.machineAt(c);
    if (!mm || this.tool === 'del') return false;
    this.path = null;
    this.moving = { from: c, to: c, k: mm[2], d: mm[3] & 3 };
    this.sel = { x: c.x, y: c.y };
    navigator.vibrate?.(30);
    this.carry(x, z); this.render(true);
    return true;
  }
  canMove(c) {
    const m = this.moving, under = this.machineAt(c);
    if (c.x === m.from.x && c.y === m.from.y) return true;
    if (under) return !!FACTORY.kinds[m.k].onBelt && under[2] === 'belt';
    const k = this.k; this.k = FACTORY.kinds[m.k].onBelt ? 'belt' : m.k;
    const ok = this.canPut(c);
    this.k = k;
    return ok;
  }
  carry(x, z) {
    const c = this.cellOf(x, z), e = this.scene.fx.edit, m = this.moving;
    if (!c || !e) return;
    m.to = c;
    e.path = null; e.sel = this.sel;
    e.ghost = { x: c.x, y: c.y, k: m.k, d: m.d, ok: this.canMove(c) };
  }
  hover(x, z) {
    if (!this.active) return;
    const c = this.cellOf(x, z);
    this.last = c;
    this.refreshGhost();
  }
  refreshGhost() {
    const c = this.last, e = this.scene.fx.edit;
    if (!e) return;
    e.sel = this.sel;
    const under = c && this.machineAt(c), onBelt = FACTORY.kinds[this.k].onBelt;
    e.ghost = c && this.tool === 'put' && (!under || (onBelt && under[2] === 'belt')) ? { x: c.x, y: c.y, k: this.k, d: under ? under[3] : this.d, ok: this.canPut(c) } : null;
  }
  tap(x, z) {
    this.hop(x, z);
    const c = this.cellOf(x, z);
    if (!c) { this.ui.toast('이 땅이나 옆의 내 땅 칸을 눌러 주세요.', 'err'); return; }
    this.last = c;
    const mm = this.machineAt(c);
    if (this.tool === 'del') { if (mm) this.ui.send({ t: 'fxdel', i: this.i, x: c.x, y: c.y }); return; }
    // 컨베이어 위에 얹는 것: 컨베이어 칸을 누르면 바로 설치
    const install = !!(mm && mm[2] === 'belt' && FACTORY.kinds[this.k].onBelt);
    const again = mm && this.sel && this.sel.x === c.x && this.sel.y === c.y;
    this.sel = mm ? { x: c.x, y: c.y } : null;
    this.refreshGhost(); this.render(true);
    if (mm && mm[2] === 'station' && this.k === 'station') { this.ui.send({ t: 'stmode', i: this.i, x: c.x, y: c.y }); return; }
    if (mm && mm[2] === 'field' && this.k === 'field') { this.ui.send({ t: 'plant', i: this.i, x: c.x, y: c.y, c: this.crop }); return; }
    if (mm && !install) { if (again) this.ui.send({ t: 'fxrot', i: this.i, x: c.x, y: c.y }); return; }   // 처음 누르면 고르기, 다시 누르면 돌리기
    if (!this.canPut(c)) {
      const def = FACTORY.kinds[this.k];
      this.ui.toast(def.onBelt ? `${def.name}은(는) 컨베이어 위에 설치해요. 컨베이어를 먼저 까세요.` : def.on ? `${def.name}은(는) ${def.on.map((k) => NODES[k].name).join('·')} 위에 놓아요.` : '빈 칸에 놓아요 (나무·바위는 먼저 철거).', 'err');
      return;
    }
    const def = FACTORY.kinds[this.k];
    const p = this.plan(def);
    if (!((S.me.bp || {})[this.k] > 0) && p.short) {
      if (!p.auto) { const [k, v] = Object.entries(def.cost).find(([r, x]) => (S.me.bag[r] || 0) < x); this.ui.toast(`${RES[k].name}이(가) 부족해요 (${v}개).`, 'err'); return; }
      if (!p.ok) { this.ui.toast(`골드가 부족해요 (모자란 재료 사는 데 ${p.total}골드).`, 'err'); return; }
    }
    this.ui.send({ t: 'fxput', i: this.i, x: c.x, y: c.y, k: this.k, d: this.d });
  }
  click(e) {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    const a = b.dataset.f;
    if (a === 'k') { this.k = b.dataset.k; this.tool = 'put'; }
    else if (a === 'rot') this.d = (this.d + 1) & 3;
    else if (a === 'del') this.tool = this.tool === 'del' ? 'put' : 'del';
    else if (a === 'take') this.ui.send({ t: 'fxtake', i: this.i });
    else if (a === 'crop') this.crop = b.dataset.c;
    else if (a === 'plantall') this.ui.send({ t: 'plant', i: this.i, all: 1, c: this.crop });
    else if (a === 'harvest') this.ui.send({ t: 'harvest', i: this.i });
    else if (a === 'done') { this.close(); return; }
    else if (a === 'dir' && this.sel) this.ui.send({ t: 'fxrot', i: this.i, x: this.sel.x, y: this.sel.y, d: +b.dataset.d });
    else if (a === 'store' && this.sel) { this.ui.send({ t: 'fxstore', i: this.i, x: this.sel.x, y: this.sel.y }); this.sel = null; }
    else if (a === 'unsel') this.sel = null;
    this.refreshGhost();
    this.render(true);
  }
  render(force) {
    if (!this.active) return;
    const v = S.parcels.get(this.i);
    if (!v) { this.close(); return; }
    const bag = S.me.bag;
    const arrows = ['→', '↓', '←', '↑'];
    const tools = Object.entries(FACTORY.kinds).filter(([k, d]) => !d.hidden || (S.me.bp || {})[k] > 0).map(([k, d], n) => {
      const bp = (S.me.bp || {})[k] || 0;
      const pl = this.plan(d);
      const can = bp > 0 || !pl.short || (pl.auto && pl.ok);
      const cost = bp ? `📜 설계도 ${bp}장` : Object.entries(d.cost).map(([r, x]) => `${ico(r)}${x}`).join(' ');
      return `<button class="fxk ${this.tool === 'put' && this.k === k ? 'on' : ''} ${can ? '' : 'poor'}" data-f="k" data-k="${k}" aria-label="${d.desc} (${n + 1})"><span class="fi">${d.icon}</span><b>${d.name}</b><small>${cost}</small></button>`;
    }).join('');
    const cur = FACTORY.kinds[this.k], cp = this.plan(cur);
    let supply = '';
    if (this.tool === 'put' && cp.short && !((S.me.bp || {})[this.k] > 0)) {
      const note = cp.auto ? `<small class="desc">${cp.ok ? `🛒 칸을 누르면 모자란 재료를 ${cp.total}골드에 사서 놓아요 (국고 → 시장, 내 골드)` : `🛒 사서 놓으려면 ${cp.total}골드가 필요해요`}</small>` : '';
      supply = `<div class="fxrow">${note}${goalBtn(cur.name + ' 놓기', cur.cost, 'bag')}</div>`;
    }
    const sum = fxSummary(this.i, v, this.scene) || '아직 기계가 없어요. 나무·바위 위에 채굴기를 놓고 컨베이어로 상자까지 이어 보세요!';
    const sm = this.sel && this.machineAt(this.sel);
    if (this.sel && !sm) this.sel = null;
    const picked = sm ? `<div class="fxrow"><b>${FACTORY.kinds[sm[2]].icon} ${FACTORY.kinds[sm[2]].name}</b>
      ${arrows.map((a, d) => `<button class="btn small ${(sm[3] & 3) === d ? 'primary' : ''}" data-f="dir" data-d="${d}">${a}</button>`).join('')}
      <button class="btn small" data-f="store">🗑 치우기 (설계도)</button><button class="btn small" data-f="unsel">✖</button></div>` : '';
    const html = `<div class="fxhead"><b>🏭 공장 만들기</b><span class="fxsum">${sum}</span>
      <button class="btn small" data-f="take">📦 가져가기</button><button class="btn small primary" data-f="done">완료</button></div>
      ${picked}<div class="fxtools">${tools}</div>
      ${supply}
      <div class="fxrow"><button class="btn small" data-f="rot">↻ 방향 ${arrows[this.d]}</button>
      <button class="btn small ${this.tool === 'del' ? 'danger' : ''}" data-f="del">🗑 치우기${this.tool === 'del' ? ' (켜짐)' : ''}</button>
      <button class="btn small" data-f="harvest">🌾 다 자란 것 거두기</button>
      <small class="desc">${FACTORY.kinds[this.k].desc} · 같은 칸 다시 누르면 ${this.k === 'field' ? '씨 뿌리기' : '고른 뒤 한 번 더 = 돌리기'}</small></div>
      ${this.k === 'field' ? `<div class="fxrow">${Object.entries(CROPS).map(([k, c]) => `<button class="btn small ${this.crop === k ? 'primary' : ''}" data-f="crop" data-c="${k}">${c.name} <small>${Math.round(c.grow / 60 * 10) / 10}분 · ${c.yield}개 · 씨 ${c.seed}골드</small></button>`).join('')}<button class="btn small" data-f="plantall">🌱 빈 밭 모두 심기</button></div>` : ''}`;
    if (force || html !== this.html) { this.html = html; this.el.innerHTML = html; }
  }
}
export { solve };
