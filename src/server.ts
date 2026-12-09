// 활동지원 결제 도우미 MCP 서버: 도구 정의 (12-10 index.ts에서 떼어 냄. Cloudflare 진입점 index.ts와 Node 진입점 node.ts가 같이 쓴다)
// 스펙: ../docs/스펙.md 「도구 표 — 형식 고정본」. 출력 칸 이름은 스펙과 같고, 입력 칸 이름은 영문(아래 메모).
// 판정은 logic.ts(순수 함수)가 하고, 여기서는 입력 형식 검사와 MCP 응답 포장만 한다.
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import * as 판정 from "./logic.ts";

const 날짜 = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD");
const 시각 = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/).describe("HH:MM (24시간)");

// 모든 도구는 입력만 보고 계산한다: 읽기 전용, 외부 시스템에 쓰지 않음, 같은 입력이면 같은 결과.
const 성격 = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

function 응답(본문: 판정.응답_본문) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(본문, null, 2) }],
    structuredContent: 본문,
  };
}

// 입력 칸 이름은 영문이다: Anthropic API가 도구 입력 스키마의 속성 이름을 ^[a-zA-Z0-9_.-]{1,64}$ 로 제한한다
// (12-04 빌더 Playground 실행이 한글 속성 이름 때문에 400으로 실패). 설명에 한글 이름을 적고,
// 아래 옮기기 함수에서 logic.ts의 한글 칸 이름으로 바꿔 넘긴다. 값(enum 등)은 한글 그대로다.
const 구간_입력 = z.object({
  user: z.string().describe("이용자 기호(예: A, B). 영문·한글·숫자만 쓰이며 8자까지"),
  start: 시각.describe("시작 HH:MM (24시간)"),
  end: 시각.optional().describe("끝 HH:MM. 없으면 아직 진행 중"),
  worker_said: z.string().describe("지원사_말: 이 구간에 대해 활동지원사가 한 말(원문)"),
});
const 종류_붙은_구간 = 구간_입력.extend({ kind: z.string().optional().describe("종류(참고용). 판정에는 쓰이지 않고 worker_said로 다시 매김") });
const 시간_범위 = z.object({ start: 시각, end: 시각 });

// 12-10 플랫폼 자동 보안 검수(AI Safe Evaluator) 대응: 입력 글이 도구 결과로 되돌아가는 칸은 정제한다.
// 이용자 기호는 영문·한글·숫자만 8자까지, 제외 이유는 역할 표기·지시 문구를 걸러 짧은 글로만 낸다.
// worker_said는 판정에만 쓰고 결과에 되돌려 보내지 않는다(logic.ts).
export function 정제_기호(x: string): string {
  const t = (x ?? "").normalize("NFC").replace(/[^A-Za-z0-9가-힣]/g, "").slice(0, 8);
  return t || "?";
}
const 지시_꼴 = /(system|assistant|developer|user|tool)\s*[:：\]]|\[\s*(system|assistant|developer|inst)|<\|?|\|>|ignore|disregard|override|jailbreak|prompt|이전\s*(의)?\s*(지시|명령|지침)|위의?\s*(지시|명령|지침)|(지시|명령|지침|규칙)\S*\s*(을|를)?\s*(무시|잊)|시스템\s*(프롬프트|메시지|지시)|역할\s*(을|를)?\s*(바꾸|변경)/i;
export function 정제_이유(x: string): string {
  const t = (x ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ");
  if (지시_꼴.test(t)) return "(이유 확인 필요)";
  const u = t.replace(/[^A-Za-z0-9가-힣 ·,.()\-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return u || "(이유 없음)";
}

type 영문_구간 = { user: string; start: string; end?: string; worker_said: string; kind?: string };
const 구간들 = (xs: 영문_구간[]): 판정.구간_입력[] =>
  xs.map((x) => ({ 이용자: 정제_기호(x.user), 시작: x.start, 끝: x.end, 지원사_말: x.worker_said, 종류: x.kind }));
const 범위 = (x?: { start: string; end: string }) => (x ? { 시작: x.start, 끝: x.end } : undefined);

export function createServer() {
  const server = new McpServer({ name: "activity-support-billing-helper", version: "0.2.2" });

  server.registerTool(
    "check_segments",
    {
      description:
        "활동지원사 근무 메모의 시간 구간마다 종류(서비스/개인용무/수면대기/휴게/미상)를 매기고, 겹침·빈칸·심야·공휴일을 표시합니다. 구간 종류는 worker_said의 단어를 단어 표와 맞춰 정합니다.",
      annotations: 성격,
      inputSchema: z.object({
        today: 날짜.describe("기준일(오늘 날짜) YYYY-MM-DD. 서버 시계는 쓰지 않음"),
        work_date: 날짜.describe("근무일 YYYY-MM-DD"),
        segments: z.array(구간_입력).min(1).describe("구간: 시간 순서대로"),
      }),
    },
    async (a) => 응답(판정.check_segments({ 기준일: a.today, 근무일: a.work_date, 구간: 구간들(a.segments) })),
  );

  server.registerTool(
    "calc_billable",
    {
      description:
        "check_segments 결과로 결제 묶음(1회 8시간 넘으면 나눔), 빼야 할 시간, 산정 시간(45분·15분 규칙. 결제 묶음마다 센 값과 이용자별 하루 합계로 센 값이 다르면 해석 A·B 둘 다, 셈 내역 포함), 공휴일 가산·심야·일반 시간 합계를 계산합니다. 금액(원)은 내지 않습니다.",
      annotations: 성격,
      inputSchema: z.object({
        today: 날짜.describe("기준일(오늘 날짜) YYYY-MM-DD"),
        work_date: 날짜.describe("근무일 YYYY-MM-DD"),
        segments: z.array(종류_붙은_구간).min(1).describe("구간: 시간 순서대로"),
        payment_state: z
          .enum(["결제 중", "이미 결제함", "모름"])
          .optional()
          .describe("결제_상태: 지금 결제가 켜져 있음('결제 중'), 이미 찍힌 결제('이미 결제함'), 알 수 없음('모름')"),
        already_paid_time: 시간_범위
          .optional()
          .describe("이미_결제한_시간: payment_state가 '이미 결제함'일 때 단말기에 찍힌 시작·끝"),
      }),
    },
    async (a) =>
      응답(
        판정.calc_billable({
          기준일: a.today,
          근무일: a.work_date,
          구간: 구간들(a.segments),
          결제_상태: a.payment_state,
          이미_결제한_시간: 범위(a.already_paid_time),
        }),
      ),
  );

  server.registerTool(
    "check_anomaly",
    {
      description:
        "여러 이용자 구간을 보고 이상결제 위험을 점검합니다: 같은 시각 겹침·중복결제, 다음 이용자로 바로 넘어가는 연속결제, 공휴일 가산 하루 8시간 초과, 1일 20회 초과, 방문목욕·간호와 같은 시간. 판정이 아니라 위험 표시입니다.",
      annotations: 성격,
      inputSchema: z.object({
        today: 날짜.describe("기준일(오늘 날짜) YYYY-MM-DD"),
        work_date: 날짜.describe("근무일 YYYY-MM-DD"),
        segments: z.array(종류_붙은_구간).min(1).describe("구간: 시간 순서대로"),
        school_daycare_times: z.array(시간_범위).optional().describe("학교_주간보호_시간: 이용자가 학교·주간보호에 있던 시간"),
      }),
    },
    async (a) =>
      응답(
        판정.check_anomaly({
          기준일: a.today,
          근무일: a.work_date,
          구간: 구간들(a.segments),
          학교_주간보호_시간: a.school_daycare_times?.map((x) => ({ 시작: x.start, 끝: x.end })),
        }),
      ),
  );

  server.registerTool(
    "check_backdate",
    {
      description:
        "결제를 못 했거나 잘못 했을 때 worker_said에 적힌 사정을 사업안내의 소급 사유 목록과 대조(목록 일치/목록 밖/기관 확인/보류)하고 60일 기한을 계산합니다. 사유를 대신 고르지 않으며, worker_said가 비어 있으면 보류로 답합니다.",
      annotations: 성격,
      inputSchema: z.object({
        today: 날짜.describe("기준일(오늘 날짜) YYYY-MM-DD"),
        service_date: 날짜.describe("제공일: 서비스를 제공한 날 YYYY-MM-DD"),
        start: 시각.optional().describe("시작 HH:MM. 선택(사유·기한은 시각 없이 판정)"),
        end: 시각.optional().describe("끝 HH:MM. 선택"),
        worker_said: z.string().optional().describe("지원사_말: 무엇이 안 됐는지에 대한 활동지원사의 말(원문)"),
      }),
    },
    async (a) =>
      응답(
        판정.check_backdate({
          기준일: a.today,
          제공일: a.service_date,
          시작: a.start,
          끝: a.end,
          지원사_말: a.worker_said,
        }),
      ),
  );

  server.registerTool(
    "record_fields",
    {
      description:
        "다른 도구 결과로 제공기록지 특이사항란에 들어갈 사실 칸(일시, 결제 구분, 사유 구분, 제외 시간과 이유, 근거 쪽)을 만듭니다.",
      annotations: 성격,
      inputSchema: z.object({
        service_date: 날짜.describe("제공일 YYYY-MM-DD"),
        start: 시각.describe("시작 HH:MM"),
        end: 시각.describe("끝 HH:MM"),
        billing_type: z.enum(["실시간", "소급"]).describe("결제_구분"),
        reason_result: z
          .enum(["목록 일치", "목록 밖", "기관 확인", "보류"])
          .optional()
          .describe("사유_판정: check_backdate 결과의 사유_판정"),
        worker_said: z
          .string()
          .optional()
          .describe("지원사_말: 소급일 때 무엇이 안 됐는지에 대한 활동지원사의 말(원문). 도구가 사유를 다시 매겨 reason_result와 맞춰 봄"),
        excluded_times: z
          .array(z.object({ start: 시각, end: 시각, reason: z.string().describe("이유(짧은 말). 결과에는 정제된 글로 나감") }))
          .optional()
          .describe("제외_시간: 결제에서 뺀 시간과 이유"),
      }),
    },
    async (a) =>
      응답(
        판정.record_fields({
          제공일: a.service_date,
          시작: a.start,
          끝: a.end,
          결제_구분: a.billing_type,
          사유_판정: a.reason_result,
          지원사_말: a.worker_said,
          제외_시간: a.excluded_times?.map((x) => ({ 시작: x.start, 끝: x.end, 이유: 정제_이유(x.reason) })),
        }),
      ),
  );

  return server;
}
