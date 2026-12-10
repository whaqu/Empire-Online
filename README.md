# Empire Online

넓은 지속 월드에서 땅을 사고, 공용 숲·광산에서 자원을 모아 나라를 세우고, 공장을 돌리고, 전쟁으로 점령하는 3D 웹게임.

- 클라이언트: 외부 라이브러리 없는 WebGL2 렌더러 (`public/js`)
- 서버: 순수 JS 게임 로직 (`server/game.js`) + Cloudflare Durable Object 어댑터 (`server/worker.js`)
- 수치: `public/shared/data.js` 한 곳

## 로컬 실행
```
npm run dev          # http://localhost:8787
EMPIRE_DEV=1 npm run dev   # 테스트용 치트 명령 켜기 (로컬 전용)
npm test
```

## 배포 (Cloudflare 무료)
Cloudflare 대시보드 → Workers & Pages → Create → Import a repository → 이 저장소 선택.
빌드 명령은 비워 두고, 배포 명령 `npx wrangler deploy`. 이후 main 에 올리면 자동 배포.

## 사용량 안전장치
하루 무료 한도의 70% → 이동 전송 간격을 늘림, 90% → 새 입장 막음 (UTC 0시 = 한국 오전 9시 리셋).
