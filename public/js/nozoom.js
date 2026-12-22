// 📱 모바일 확대 막기: 아이폰 사파리는 user-scalable=no 를 무시해서 직접 막는다.
// (두 번 눌러 확대는 style.css 의 touch-action: manipulation 이 막고, 게임 확대·축소는 카메라가 처리)
const stop = (e) => e.preventDefault();
for (const k of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(k, stop, { passive: false });
document.addEventListener('selectstart', (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault(); });
