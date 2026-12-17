// 손맛: 효과음(WebAudio로 즉석 합성, 파일 없음) + 화면 축하 연출
let ctx = null, master = null;
let muted = localStorage.getItem('eo_mute') === '1';

function ac() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// 첫 터치/클릭 때 오디오 열기 (브라우저 정책)
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => ac(), { once: true });

export function setMuted(v) { muted = v; localStorage.setItem('eo_mute', v ? '1' : '0'); }
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slide = 0, attack = 0.005 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.3, at = 0, hp = 400, lp = 4000 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + at;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = a.createBufferSource(); s.buffer = buf;
  const f1 = a.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
  const f2 = a.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
  const g = a.createGain(); g.gain.value = vol;
  s.connect(f1); f1.connect(f2); f2.connect(g); g.connect(master); s.start(t);
}

export const sfx = {
  chop() { noise(0.12, { vol: 0.35, hp: 200, lp: 1800 }); tone(140, 0.12, { type: 'triangle', vol: 0.3, slide: 0.6 }); },
  pick() { tone(1500 + Math.random() * 300, 0.18, { type: 'square', vol: 0.06 }); tone(2400, 0.12, { vol: 0.08 }); noise(0.06, { vol: 0.2, hp: 2000 }); },
  pop() { tone(660 + Math.random() * 120, 0.09, { type: 'sine', vol: 0.16, slide: 1.5 }); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.07 }); tone(1319, 0.3, { type: 'square', vol: 0.07, at: 0.07 }); },
  jackpot() { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.25, { type: 'square', vol: 0.06, at: i * 0.06 })); noise(0.5, { vol: 0.08, hp: 5000, at: 0.1 }); },
  quest() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.22, at: i * 0.09 })); tone(1047, 0.8, { type: 'sine', vol: 0.12, at: 0.36 }); },
  level() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { type: 'square', vol: 0.06, at: i * 0.07 })); tone(1568, 0.9, { type: 'triangle', vol: 0.15, at: 0.42 }); noise(0.8, { vol: 0.06, hp: 6000, at: 0.4 }); },
  build() { for (let i = 0; i < 3; i++) { noise(0.07, { vol: 0.3, hp: 300, lp: 2500, at: i * 0.16 }); tone(220, 0.08, { type: 'triangle', vol: 0.2, at: i * 0.16 }); } },
  click() { tone(900, 0.04, { type: 'sine', vol: 0.08 }); },
  note(f) { tone(f, 0.9, { type: 'triangle', vol: 0.2 }); tone(f * 2, 0.5, { type: 'sine', vol: 0.05 }); },
  chime() { [784, 659, 523].forEach((f, i) => tone(f, 1.2, { type: 'sine', vol: 0.16, at: i * 0.45 })); },
  error() { tone(220, 0.15, { type: 'square', vol: 0.06 }); tone(180, 0.2, { type: 'square', vol: 0.06, at: 0.1 }); },
  fanfare() { [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i === 7 ? 0.9 : 0.18, { type: 'square', vol: 0.07, at: [0, 0.12, 0.24, 0.36, 0.6, 0.72, 0.84, 1.0][i] })); },
  drum() { tone(90, 0.3, { type: 'sine', vol: 0.5, slide: 0.5 }); noise(0.15, { vol: 0.2, lp: 800 }); },
  fall() { tone(110, 0.6, { type: 'triangle', vol: 0.35, slide: 0.4 }); noise(0.5, { vol: 0.25, lp: 900, at: 0.15 }); },
};

// ---------- 화면 연출 ----------
const layer = () => document.getElementById('labels');

export function confetti(n = 70) {
  const cols = ['#e3b341', '#e0505a', '#3e7cc9', '#3fa66b', '#a66ad8', '#ffffff', '#ff9a2e'];
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i');
    el.className = 'confetti';
    el.style.left = (50 + (Math.random() - 0.5) * 30) + 'vw';
    el.style.background = cols[i % cols.length];
    const dx = (Math.random() - 0.5) * 90, dy = 40 + Math.random() * 60, rot = Math.random() * 1080;
    el.style.setProperty('--dx', dx + 'vw'); el.style.setProperty('--dy', dy + 'vh'); el.style.setProperty('--r', rot + 'deg');
    el.style.animationDelay = Math.random() * 0.15 + 's';
    el.style.animationDuration = 1.3 + Math.random() * 0.9 + 's';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }
}

export function banner(title, sub, kind = '') {
  const el = document.createElement('div');
  el.className = 'banner ' + kind;
  el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2300);
  setTimeout(() => el.remove(), 2900);
}

// 화면 위치에서 HUD 골드로 동전이 날아감
export function coinsFly(x, y, n = 8) {
  const tgt = document.getElementById('gold').getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i');
    el.className = 'flycoin';
    el.style.left = x + 'px'; el.style.top = y + 'px';
    document.body.appendChild(el);
    const sx = (Math.random() - 0.5) * 80, sy = -30 - Math.random() * 50;
    el.animate([
      { transform: 'translate(0,0) scale(0.6)', opacity: 1 },
      { transform: `translate(${sx}px, ${sy}px) scale(1.1)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${tgt.left + tgt.width / 2 - x}px, ${tgt.top + tgt.height / 2 - y}px) scale(0.5)`, opacity: 0.9 },
    ], { duration: 750 + i * 45, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
    setTimeout(() => el.remove(), 800 + i * 45);
  }
  const pill = document.getElementById('gold').parentElement;
  setTimeout(() => { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }, 700);
}

export function floatAt(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'float ' + cls;
  el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  layer().appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

export function shake(px = 6) {
  const c = document.getElementById('c');
  c.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${px}px,${-px / 2}px)` }, { transform: `translate(${-px}px,${px / 2}px)` }, { transform: 'translate(0,0)' }], { duration: 180 });
}
