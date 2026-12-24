// 철도 화물: '보내기' 역 땅 창고 → '받기' 역 땅 창고. 기차 한 바퀴(T초)에 RAIL.cap 개씩.
// 주기 저장 없음: 철도에 걸린 땅을 누가 건드릴 때(railSettle) 지난 시간만큼 한꺼번에 옮긴다.
import { RAIL, RES, PLAYER } from '../public/shared/data.js';
import { railNet, trainAt, lineWith, stopStation, SEATS } from '../public/shared/rail.js';
import { posAt, freeNear } from '../public/shared/world.js';
import { storeCap } from '../public/shared/factory.js';

export const rail = {
  railNetCached() {
    if (this.railVer !== this.parcelEpoch || !this.railLines) { this.railLines = railNet(this.parcels); this.railVer = this.parcelEpoch; }
    return this.railLines;
  },
  // 🚂 기차 타기: 역 곁에서, 기차가 서 있을 때. 누구나 무료. 타는 동안 conn.att.tr = 탄 역
  lineNow(st) {
    this.parcelEpoch = (this.parcelEpoch || 0) + 1;
    return lineWith(this.railNetCached(), st);
  },
  c_board(p, m, now, conn) {
    if (conn.att.in || conn.att.sail || conn.att.tr) return;
    if (!Number.isInteger(m.x) || !Number.isInteger(m.y)) return;
    const st = { x: m.x, y: m.y }, line = this.lineNow(st);
    if (!line) return '기차가 다니지 않는 역이에요. 같은 선로에 역이 둘 이상이어야 해요.';
    const pos = posAt(conn.att.mv, now);
    if (Math.hypot(pos.x - st.x - 0.5, pos.y - st.y - 0.5) > RAIL.reach) return '역에 더 가까이 가야 탈 수 있어요.';
    const at = stopStation(line, now / 1000);
    if (!at || at.x !== st.x || at.y !== st.y) return '기차가 아직 안 왔어요.';
    this.settleGather(p, conn, now);
    this.dismount(p, now);
    conn.att.tr = st;
    conn.att.seat = null;
    conn.saveAtt();
    this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) });
  },
  c_alight(p, m, now, conn) {
    if (!this.leaveTrain(p, conn, now)) return '기차가 역에 섰을 때 내릴 수 있어요.';
  },
  // 자리에 앉기(k = 자리 번호) / 일어서기(k = null). 걸어 다니는 것은 화면에서만
  c_seat(p, m, now, conn) {
    const tr = conn.att.tr;
    if (!tr) return;
    const k = m.k === null ? null : m.k;
    if (k !== null && !(Number.isInteger(k) && SEATS[k])) return;
    if ((conn.att.seat ?? null) === k) return;
    if (k !== null) {
      const line = this.lineNow(tr);
      if (!line) return;
      for (const [pid, c] of this.online) if (pid !== p.id && c.att.tr && c.att.seat === k && lineWith(this.railLines, c.att.tr) === line) return '다른 사람이 앉은 자리예요.';
    }
    conn.att.seat = k;
    conn.saveAtt();
    this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) });
  },
  // 내려놓기. force(접속 끊김·선로 없어짐)면 달리는 중에도 가장 가까운 역에
  leaveTrain(p, conn, now, force = false) {
    const tr = conn.att && conn.att.tr;
    if (!tr) return true;
    const line = this.lineNow(tr);
    let at = line && stopStation(line, now / 1000);
    if (!at && line && !force) return false;
    if (!at && line) {
      const q = trainAt(line, now / 1000), d = (s) => Math.hypot(s.x - q.x, s.y - q.y);
      at = line.stations.reduce((a, b) => (d(b) < d(a) ? b : a));
    }
    at = at || tr;
    const q = freeNear(at.x + 0.5, at.y + 0.5);
    conn.att.tr = null;
    conn.att.seat = null;
    conn.att.mv = { fx: q.x, fy: q.y, tx: q.x, ty: q.y, t0: now, sp: PLAYER.speed };
    conn.att.rp = [q.x, q.y];
    conn.saveAtt();
    conn.send({ t: 'fix', tp: 1, mv: conn.att.mv });
    this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) });
    return true;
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
