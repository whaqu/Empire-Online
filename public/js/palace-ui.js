// 🏰 궁전 카드: 업그레이드(층·필지)와 이사 버튼
import { PALACE, BUILDINGS, levelCost, sizeInfo } from '../shared/data.js';
import { S, now } from './state.js';
import { goalBtn } from './goal.js';

const lots = (sz) => { const z = sizeInfo(sz); return Math.ceil(z.cols / 2) * Math.ceil(z.rows / 2); };
const movingRow = (n) => `<div class="desc">🚚 궁전 이사 중 · <span class="cd" data-end="${n.move.at}"></span></div>`;

export function palaceBox(b, n, ui) {
  if (n.move) return movingRow(n);
  if (b.done > now()) return '';
  let h = `<div class="desc">🏰 ${PALACE.tiers[Math.min(3, b.lv)].name} · ${Math.min(3, b.lv)}층 · ${lots(PALACE.tiers[Math.min(3, b.lv)].sz)}필지</div>`;
  if (b.lv < BUILDINGS.capital.maxLevel) {
    const t = PALACE.tiers[b.lv + 1], cost = levelCost('capital', b.lv);
    h += `<div class="cost">업그레이드(국고): ${ui.costHtml(cost, S.nx ? S.nx.stock : {})}</div>
      <div class="row"><button class="btn primary" data-a="upgrade">⬆ ${t.name}으로 (${b.lv + 1}층·${lots(t.sz)}필지)</button></div>
      <small class="desc">우리 나라의 빈 ${lots(t.sz)}필지가 궁전 땅에 붙어 있어야 해요.</small><br>${goalBtn(t.name + ' 업그레이드', cost, 'nation')}`;
  }
  return h + '<small class="desc">이사하려면 옮길 우리 나라 땅을 누르세요.</small>';
}
export function moveButton(n, i) {
  if (n.move) return movingRow(n);
  return `<div class="row"><button class="btn small" data-a="pmove" data-n="${i}">🏰 궁전을 여기로 이사 (${PALACE.moveSec}초)</button></div>`;
}
