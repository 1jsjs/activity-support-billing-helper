# 활동지원 결제 도우미 MCP 서버

카카오 「Be My Agent」 공모전 출품작(팀 Gopaak) 「활동지원 결제 도우미」가 쓰는 MCP 도구 서버입니다.
판정은 `src/logic.ts`(순수 함수)와 `src/rules.ts`(2026 장애인활동지원 사업안내 규칙표)가 하고, 도구 정의는 `src/server.ts`에 있습니다.

- 도구: check_segments, calc_billable, check_anomaly, check_backdate, record_fields (모두 읽기 전용, 외부 호출·저장 없음)
- 진입점: `src/node.ts`(Be My Agent 플랫폼 Git 소스 빌드, 포트 8000, 경로 `/mcp`), `src/index.ts`(Cloudflare Workers, 12-10까지)
- 테스트: `npm test`
