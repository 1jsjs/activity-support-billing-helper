// 활동지원 결제 도우미 MCP 서버: Node 진입점 (12-10, Be My Agent 플랫폼 「MCP Server 배포」(Git 소스 빌드)용)
// 도구 정의는 server.ts, HTTP 처리는 Cloudflare 진입점과 같은 createMcpHandler(무상태 Streamable HTTP)를 쓴다.
// 경로는 /mcp. 그 밖의 GET은 상태 확인용으로 200을 돌려준다. 인자·입력은 로그에 남기지 않는다.
import http from "node:http";
import { Readable } from "node:stream";
import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

const 포트 = Number(process.env.PORT ?? 8000);
const 처리 = createMcpHandler(createServer);
const 빈_컨텍스트 = { waitUntil() {}, passThroughOnException() {}, props: {} };

http
  .createServer(async (req, res) => {
    try {
      const 주소 = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      if (!주소.pathname.startsWith("/mcp")) {
        res.writeHead(req.method === "GET" ? 200 : 404, { "content-type": "text/plain; charset=utf-8" });
        res.end(req.method === "GET" ? "ok" : "not found");
        return;
      }
      const 머리 = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) v.forEach((x) => 머리.append(k, x));
        else if (v !== undefined) 머리.set(k, v);
      }
      const 본문있음 = req.method !== "GET" && req.method !== "HEAD";
      const 요청 = new Request(주소, {
        method: req.method,
        headers: 머리,
        body: 본문있음 ? (Readable.toWeb(req) as ReadableStream) : undefined,
        // @ts-expect-error Node fetch는 스트림 본문에 duplex가 필요하다
        duplex: 본문있음 ? "half" : undefined,
      });
      const 응답 = await 처리(요청, {}, 빈_컨텍스트 as never);
      const 응답머리: Record<string, string> = {};
      응답.headers.forEach((v, k) => (응답머리[k] = v));
      res.writeHead(응답.status, 응답머리);
      if (!응답.body) return void res.end();
      Readable.fromWeb(응답.body as never).pipe(res);
    } catch (e) {
      console.error("요청 처리 실패:", (e as Error).message);
      if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end("internal error");
    }
  })
  .listen(포트, () => console.log(`MCP 서버 듣는 중: 포트 ${포트}, 경로 /mcp`));
