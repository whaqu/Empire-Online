// 웹소켓 연결. 숨긴 탭에서는 1분 뒤 연결을 끊어 서버 사용량을 아낀다.
export class Net {
  constructor(onMsg, onState) {
    this.onMsg = onMsg;
    this.onState = onState;
    this.ws = null;
    this.retry = 0;
    this.hello = null;
    this.fresh = true;   // 페이지를 새로 연 뒤 첫 입장이면 리스폰 규칙대로 선다
    this.hiddenTimer = null;
    this.paused = false;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // 캐거나 짓는 중이면 끊지 않는다 (조용한 연결은 서버가 잠들어 사용량이 들지 않음)
        const nap = () => {
          if (this.busy && this.busy()) { this.hiddenTimer = setTimeout(nap, 60000); return; }
          this.paused = true; if (this.ws) this.ws.close(1000, 'hidden');
        };
        this.hiddenTimer = setTimeout(nap, 60000);
      } else {
        clearTimeout(this.hiddenTimer);
        if (this.paused) { this.paused = false; this.connect(); }
      }
    });
  }
  url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }
  connect(hello) {
    if (hello) this.hello = hello;
    if (this.ws && this.ws.readyState <= 1) return;
    this.onState('connecting');
    const ws = new WebSocket(this.url());
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; ws.send(JSON.stringify({ ...this.hello, fresh: this.fresh ? 1 : 0 })); this.onState('open'); };
    ws.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.t === 'auth') return this.onAuth && this.onAuth(m);
        if (m.t === 'session') this.onSession && this.onSession(m);
        if (m.t === 'welcome') this.fresh = false;
        this.onMsg(m);
      } catch (err) { console.error(err); }
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.paused) return this.onState('paused');
      if (e.code === 4001 || e.code === 4002) return this.onState(e.code === 4001 ? 'full' : 'replaced');
      if (e.code === 4004 && e.reason === 'deleted' && this.onDeleted) this.onDeleted();
      if (e.code === 4003 || e.code === 4004) return this.onState('login');
      this.onState('closed');
      const wait = Math.min(15000, 1000 * Math.pow(1.7, this.retry++));
      setTimeout(() => this.connect(), wait);
    };
  }
  send(obj) {
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(obj)); return true; }
    return false;
  }
}
