// 🏰 궁전: 단계(1·2·3층, 1·2·4필지)와 자리 고르기. 서버 판정과 화면이 같이 쓴다.
import { PALACE, WORLD, sizeInfo } from './data.js';
import { tileAt, T } from './world.js';

const P = WORLD.parcel, ROW = WORLD.size / P;
export const tierOf = (lv) => PALACE.tiers[Math.max(1, Math.min(PALACE.tiers.length - 1, lv || 1))];
const span = (sz) => { const z = sizeInfo(sz); return [Math.ceil(z.cols / 2), Math.ceil(z.rows / 2)]; };
// anchor(왼쪽 위 필지)에서 그 크기가 덮는 필지들. 지도 밖이면 null
export function coverOf(anchor, sz) {
  const [w, h] = span(sz), ax = anchor % ROW, ay = Math.floor(anchor / ROW);
  if (anchor < 0 || ax + w > ROW || ay + h > ROW) return null;
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(anchor + x + y * ROW);
  return out;
}
export const palaceSlot = (pc, b) => !!b && (b.k === 'capital' || b.k === 'wing' || (b.k === 'part' && !!pc.b[b.ref] && pc.b[b.ref].k === 'capital'));

const whyNot = (v, nid) => {
  if (!v || v.o !== 'n:' + nid) return '우리 나라 땅이 모자라요';
  if (v.au) return '경매 중인 땅이 있어요';
  if (v.h) return '분양한 땅이 있어요';
  if (v.b.some((b) => b && !palaceSlot(v, b))) return '다른 건물이 있어요';
  if (v.fx && v.fx.m.length) return '공장 기계가 있어요';
  return null;
};
// 필지 i 를 포함하는 sz 크기 궁전 터를 찾는다. 되면 { anchor, cover }, 안 되면 { err }
export function findSite(parcels, nid, i, sz) {
  const [w, h] = span(sz);
  let err = null;
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const anchor = i - dx - dy * ROW;
    if (Math.floor(anchor / ROW) !== Math.floor((anchor + dx) / ROW)) continue;
    const cover = coverOf(anchor, sz);
    if (!cover) continue;
    let why = null;
    for (const j of cover) {
      why = whyNot(parcels.get(j), nid);
      const ox = (j % ROW) * P, oy = Math.floor(j / ROW) * P;
      for (let y = 0; !why && y < P; y++) for (let x = 0; !why && x < P; x++) if (tileAt(ox + x, oy + y) === T.WATER) why = '물이 섞여 있어요';
      if (why) break;
    }
    if (!why) return { anchor, cover };
    err = err || why;
  }
  return { err: err || '터가 없어요' };
}
