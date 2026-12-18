import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// 화면 코드 한 줄 문법 오류로 게임 전체가 안 뜨는 일 막기 (브라우저 파일도 모두 문법 검사)
test('모든 브라우저·서버 파일 문법 검사', () => {
  const files = [];
  for (const d of ['public/js', 'public/shared', 'server']) for (const f of readdirSync(d)) if (f.endsWith('.js')) files.push(`${d}/${f}`);
  const bad = [];
  for (const f of files) { try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad.push(f + ': ' + String(e.stderr).split('\n').slice(0, 4).join(' ')); } }
  assert.deepEqual(bad, []);
});
