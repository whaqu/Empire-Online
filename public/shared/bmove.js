// 건물 위치 옮기기: 놓을 수 있는 자리인지 (서버·브라우저 공통). 권한·거리는 부르는 쪽에서.
import { BUILDINGS } from './data.js';
import { regionSlots } from './freebuild.js';
import { slotCenter, tileAt, T } from './world.js';

export const isMovable = (b) => !!(b && BUILDINGS[b.k] && BUILDINGS[b.k].movable);
export const sizeOfB = (b) => (BUILDINGS[b.k].walkin && b.x && b.x.sz) || null;
const slotsOf = (b, s) => (sizeOfB(b) ? regionSlots(sizeOfB(b), s) : [s]);
// 누른 칸이 들어가는 배치 (여러 칸 건물은 왼쪽 위 칸을 찾는다)
export function regionAt(b, slot) {
  for (const s0 of [slot, slot - 1, slot - 2, slot - 3]) {
    const sl = s0 >= 0 && slotsOf(b, s0);
    if (sl && sl.includes(slot)) return { s0, slots: sl };
  }
  return null;
}
// (i,s) 의 건물을 (ti,ts) 로 → { slots } 또는 { err }
export function moveCheck(parcels, i, s, ti, ts) {
  const pc = parcels.get(i), b = pc && pc.b[s], to = parcels.get(ti);
  if (!isMovable(b)) return { err: '옮길 수 없는 건물이에요.' };
  if (!to || to.o !== pc.o) return { err: pc.o.startsWith('n:') ? '우리 나라 땅에만 옮길 수 있어요.' : '내 땅에만 옮길 수 있어요.' };
  if (pc.au || to.au) return { err: '경매 중인 땅이에요.' };
  if (b.own ? (to.h ? to.h.p !== b.own : to !== pc && to.o !== 'p:' + b.own) : !!to.h) return { err: b.own ? '내 땅에만 옮길 수 있어요.' : '분양한 땅에는 나라 건물을 둘 수 없어요.' };
  const slots = slotsOf(b, ts);
  if (!slots) return { err: '그 자리에는 이 크기로 놓을 수 없어요.' };
  if (ti === i && ts === s) return { err: '지금 있는 자리예요.' };
  const old = ti === i ? slotsOf(b, s) : [];
  if (slots.some((q) => to.b[q] && !old.includes(q))) return { err: '이미 건물이 있어요.' };
  if (slots.some((q) => { const c = slotCenter(ti, q); return tileAt(c.x, c.y) === T.WATER; })) return { err: '물 위에는 놓을 수 없어요.' };
  if (to.fx && to.fx.m.some((mm) => mm[2] !== 'field' && slots.includes((mm[0] >> 2) + 2 * (mm[1] >> 2)))) return { err: '공장 기계가 있는 칸이에요.' };
  return { slots };
}
