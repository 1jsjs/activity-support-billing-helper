// 활동지원 결제 도우미 MCP 서버: Cloudflare Workers 진입점 (12-10까지 운영. 도구 정의는 server.ts)
import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

// 빌더 시험 때만 도구 호출 인자를 로그로 남긴다(LOG_ARGS=1로 배포할 때만). 관측 로그가 저장되므로
// 운영 배포 전에는 반드시 변수 없이 다시 배포해 끈다. 실명이 넘어오는지 확인(평가 10번)하는 용도.
async function 인자_기록(request: Request) {
  if (request.method !== "POST") return;
  try {
    const 본문 = await request.clone().json();
    for (const m of Array.isArray(본문) ? 본문 : [본문]) {
      if (m?.method === "tools/call") console.log(JSON.stringify({ 도구: m.params?.name, 인자: m.params?.arguments }));
    }
  } catch {
    // JSON이 아니면 기록하지 않는다
  }
}

export default {
  async fetch(request: Request, env: { LOG_ARGS?: string }, ctx: ExecutionContext) {
    if (env?.LOG_ARGS === "1") await 인자_기록(request);
    return createMcpHandler(createServer)(request, env, ctx);
  },
} satisfies ExportedHandler<{ LOG_ARGS?: string }>;
