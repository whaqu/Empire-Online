// 🚂 사람이 타는 기차 (브라우저): 노선 캐시, 탄 사람 자리, 타기·내리기 버튼, 역에 서면 저절로 타고 내리기.
import { RAIL } from '../shared/data.js';
import { railNet, trainAt, carAt, lineWith, stopStation, arriveIn, CAR_BACK } from '../shared/rail.js';
import { S, now } from './state.js';

let ver = -1, cache = [];
export function lines() {
  if (ver !== S.parcelVer) { ver = S.parcelVer; cache = railNet(S.parcels).filter((l) => l.T); }
  return cache;
}
const me = () => S.players.get(S.you);
// 그 역에서 탄 사람이 지금 있는 곳 (객차 가운데)
export function rideView(st) {
  const line = lineWith(lines(), st);
  if (!line) return null;
  const tr = trainAt(line, now() / 1000);
  return { ...carAt(line, tr, CAR_BACK.coach), line, stop: tr.stop };
}
function nearStation(pos) {
  let best = null, bd = RAIL.reach;
  for (const line of lines()) for (const s of line.stations) {
    const d = Math.hypot(pos.x - s.x - 0.5, pos.y - s.y - 0.5);
    if (d <= bd) { bd = d; best = { line, st: { x: s.x, y: s.y } }; }
  }
  return best;
}
const same = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;

// 행동 바 버튼. 타는 중이면 true (다른 행동은 숨김)
export function trainActions(ui, add) {
  const p = me();
  if (p && p.tr) {
    const v = rideView(p.tr), at = v && stopStation(v.line, now() / 1000);
    if (at) add('alight', '🚉', '내리기', () => ui.send({ t: 'alight' }), '역에 섰어요');
    else add('alight', '🚉', ui.trainOff ? '다음 역에서 내려요' : '다음 역에서 내리기', () => { ui.trainOff = !ui.trainOff; }, ui.trainOff ? '누르면 취소' : '');
    return true;
  }
  const near = p && nearStation(ui.myPos());
  if (near) {
    const sec = Math.ceil(arriveIn(near.line, near.st, now() / 1000)), wait = same(ui.trainWait, near.st);
    add('board', '🚂', wait ? '기차 기다리는 중' : '기차 타기', () => { ui.trainWait = wait ? null : near.st; trainTick(ui); }, sec ? `${sec}초 뒤 도착${wait ? ' · 누르면 취소' : ''}` : '지금 탈 수 있어요');
  }
  return false;
}
// 기다리는 중이면 기차가 서는 순간 타고, 「다음 역에서 내리기」면 서는 순간 내린다
let sent = 0;
export function trainTick(ui) {
  const p = me(), t = now() / 1000;
  if (!p || performance.now() - sent < 1500) return;
  const say = (m) => { sent = performance.now(); ui.send(m); };
  if (p.tr) {
    ui.trainWait = null;
    const line = lineWith(lines(), p.tr);
    if (!line) return say({ t: 'alight' });   // 선로가 없어졌다
    const tr = trainAt(line, t);
    if (!tr.stop) ui.trainLeft = true;   // 탄 역을 떠난 뒤부터 「다음 역」
    if (ui.trainOff && ui.trainLeft && tr.stop && stopStation(line, t)) { ui.trainOff = false; say({ t: 'alight' }); }
    return;
  }
  ui.trainOff = false; ui.trainLeft = false;
  const w = ui.trainWait;
  if (!w) return;
  const line = lineWith(lines(), w), pos = ui.myPos();
  if (!line || Math.hypot(pos.x - w.x - 0.5, pos.y - w.y - 0.5) > RAIL.reach) { ui.trainWait = null; return; }
  const at = trainAt(line, t);
  if (at.stop && at.x === w.x + 0.5 && at.y === w.y + 0.5) say({ t: 'board', x: w.x, y: w.y });
}
