// 공장 만들기 설명 풍선: 마우스를 올리면(터치는 꾹 누르면) 쓰는 법과 쓰임을 보여 준다.
import { FACTORY, RES, CROPS } from '../shared/data.js';

const onBelt = '고른 뒤, 깔려 있는 컨베이어 칸을 누르면 얹혀요. 다른 물건은 그냥 지나가요.';
const auto = '고른 뒤 「방향」을 정하고 빈 칸을 눌러요. 컨베이어로 재료를 넣으면 화살표 쪽으로 만들어 내보내요.';
const recipe = (k) => {
  const d = FACTORY.kinds[k], r = d.recipe || { in: { [d.conv.from]: d.conv.per }, out: { [d.conv.to]: 1 } };
  const side = (o) => Object.entries(o).map(([x, n]) => `${RES[x].name} ${n}`).join(' + ');
  return `${side(r.in)} → ${side(r.out)}`;
};

// [쓰임, 사용법]
export const TIPS = {
  drill: ['돌·석탄·철광석 캐기', '바위·광맥 위 칸을 눌러 놓고, 화살표 앞에서부터 컨베이어를 끌어요.'],
  lumber: ['나무 베기', '나무 위 칸을 눌러 놓고, 화살표 앞에서부터 컨베이어를 끌어요.'],
  belt: ['물건 옮기기·나누기·합치기', '손가락·마우스로 끌어서 깔아요. 줄에서 바깥으로 끌면 나뉘고, 다른 줄로 끌면 합쳐져요.'],
  woodp: [`${recipe('woodp')} (건설 재료)`, onBelt],
  orep: [`${recipe('orep')} (석탄 없이)`, onBelt],
  ironp: [`${recipe('ironp')} (포병·해군·크루즈에 필요)`, onBelt],
  split: ['옛 분배기', onBelt],
  saw: [recipe('saw'), auto],
  smelt: [recipe('smelt'), auto],
  asm: [`${recipe('asm')}`, auto],
  bake: [`${recipe('bake')} (말 먹이·기부·판매)`, auto],
  box: [`물건 모아 두기 (최대 ${FACTORY.storeCap}개)`, '컨베이어 끝에 놓고 「가져가기」로 꺼내요.'],
  sell: ['들어온 물건을 바로 팔아 골드 벌기', '컨베이어 끝에 놓고, 번 돈은 「가져가기」나 금고로 받아요.'],
  vault: [`자원 모으기 (최대 ${FACTORY.vaultCap}개) + 판매대 돈 한 번에 받기`, '아무 방향에서나 컨베이어를 이어요. 판매대는 저절로 연결돼요.'],
  rail: ['기차가 다니는 길', '빈 칸에 이어 놓아요. 밟고 지나갈 수 있어요.'],
  station: ['기차로 다른 땅 창고에 물건 나르기', '선로 위에 둘 이상 놓고, 역을 고른 채 눌러 보내기·받기를 바꿔요.'],
  field: ['밀·감자·호박 기르기', '밭을 고르고 작물을 정해 밭 칸을 누르면 씨를 뿌려요. 앞에 컨베이어가 있으면 저절로 거둬요.'],
  rot: ['놓을 기계의 방향', '누를 때마다 돌아가요 (키보드 R).'],
  del: ['기계 치우기', `켠 뒤 기계를 누르면 없애고 재료를 ${Math.round(FACTORY.refund * 100)}% 돌려받아요 (키보드 X).`],
  harvest: ['손으로 거두기', '다 자란 밭을 한꺼번에 거둬요.'],
  take: ['모인 것 받기', '상자·금고의 자원과 판매한 골드를 가져가요 (나라 땅 자원은 국고로).'],
  done: ['공장 만들기 끝내기', '누르면 평소 화면으로 돌아가요 (키보드 Esc).'],
  plantall: ['빈 밭에 한 번에 심기', '고른 작물의 씨를 모든 빈 밭에 뿌려요.'],
};

const nameOf = (k, el) => FACTORY.kinds[k]?.name || (k === 'crop' ? CROPS[el.dataset.c].name : el.textContent.trim());

// root 안의 [data-f] 버튼에 설명 풍선을 붙인다 (root 내용이 다시 그려져도 유지)
export function fxTips(root) {
  const tip = document.createElement('div');
  tip.id = 'fxtip'; tip.className = 'hidden';
  document.body.appendChild(tip);
  let timer = 0, held = false;
  const hide = () => { clearTimeout(timer); tip.classList.add('hidden'); };
  const show = (el) => {
    const f = el.dataset.f, k = f === 'k' ? el.dataset.k : f;
    const t = f === 'crop' ? ['작물 고르기', `씨 ${CROPS[el.dataset.c].seed}골드, ${Math.round(CROPS[el.dataset.c].grow / 6) / 10}분 뒤 ${CROPS[el.dataset.c].yield}개`] : TIPS[k];
    if (!t || !el.isConnected) return hide();
    tip.innerHTML = `<b>${nameOf(k, el)}</b><p><em>쓰임</em> ${t[0]}</p><p><em>방법</em> ${t[1]}</p>`;
    tip.classList.remove('hidden');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - h - 8)}px`;
  };
  const btn = (e) => e.target.closest('[data-f]');
  root.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const el = btn(e); if (el) show(el); else hide(); } });
  root.addEventListener('pointerleave', hide);
  root.addEventListener('pointerdown', (e) => {
    held = false; hide();
    const el = btn(e);
    if (el && e.pointerType !== 'mouse') timer = setTimeout(() => { held = true; show(el); }, 450);
  });
  for (const ev of ['pointerup', 'pointercancel']) root.addEventListener(ev, (e) => { clearTimeout(timer); if (e.pointerType !== 'mouse') setTimeout(() => tip.classList.add('hidden'), held ? 2500 : 0); });
  // 꾹 눌러 설명을 본 것은 누르기로 치지 않는다
  root.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  return hide;
}
