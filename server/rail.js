// 철도 화물: '보내기' 역 땅 창고 → '받기' 역 땅 창고. 기차 한 바퀴(T초)에 RAIL.cap 개씩.
// 주기 저장 없음: 철도에 걸린 땅을 누가 건드릴 때(railSettle) 지난 시간만큼 한꺼번에 옮긴다.
import { RAIL, RES } from '../public/shared/data.js';
import { railNet } from '../public/shared/rail.js';
import { storeCap } from '../public/shared/factory.js';

export const rail = {
  railNetCached() {
    if (this.railVer !== this.parcelEpoch || !this.railLines) { this.railLines = railNet(this.parcels); this.railVer = this.parcelEpoch; }
    return this.railLines;
  },
  // 역 보내기/받기 바꾸기
  c_stmode(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const mm = r.pc.fx && r.pc.fx.m.find((q) => q[0] === m.x && q[1] === m.y && q[2] === 'station');
    if (!mm) return;
    this.railSettle(now);
    mm[4] = mm[4] === 'unload' ? 'load' : 'unload';
    mm[5] = now;
    this.mark('pc:' + r.i); this.sendParcel(r.i);
    this.toast(p.id, mm[4] === 'load' ? '🚉 보내기 역: 이 땅 창고 물건을 기차에 실어요.' : '🚉 받기 역: 기차 짐을 이 땅 창고에 내려요.');
  },
  railSettle(now) {
    this.parcelEpoch = (this.parcelEpoch || 0) + 1;   // 선로가 바뀌었을 수도 있으니 다시 계산
    for (const line of this.railNetCached()) {
      if (!line.T) continue;
      const loads = line.stations.filter((s) => s.st.mode !== 'unload'), unloads = line.stations.filter((s) => s.st.mode === 'unload');
      if (!loads.length || !unloads.length) { for (const s of line.stations) s.st.m[5] = now; continue; }
      // 받는 쪽 남은 자리
      const room = unloads.map((s) => {
        const pc = this.parcels.get(s.st.i); this.settleFx(s.st.i, pc, now);
        const st = pc.fx.st || (pc.fx.st = {});
        const used = Object.entries(st).reduce((a, [k, v]) => (k === 'gold' ? a : a + v), 0);
        return { s, pc, st, room: Math.max(0, storeCap(pc.fx) + RAIL.stationCap - used) };
      });
      const rate = RAIL.cap / line.T / loads.length;
      for (const L of loads) {
        const pc = this.parcels.get(L.st.i);
        this.settleFx(L.st.i, pc, now);
        const dt = Math.max(0, Math.min(12 * 3600, (now - (L.st.m[5] || now)) / 1000));
        L.st.m[5] = now;
        let can = rate * dt;
        const src = pc.fx.st || {};
        for (const k of Object.keys(src)) {
          if (k === 'gold' || can <= 0) continue;
          for (const R of room) {
            const mv = Math.floor(Math.min(src[k], can, R.room));
            if (mv < 1) continue;
            src[k] -= mv; R.st[k] = (R.st[k] || 0) + mv; R.room -= mv; can -= mv;
            this.mark('pc:' + R.s.st.i);
          }
          if (src[k] < 1e-6) delete src[k];
        }
        this.mark('pc:' + L.st.i);
      }
      for (const R of room) R.s.st.m[5] = now;
    }
  },
};
export { RES };
