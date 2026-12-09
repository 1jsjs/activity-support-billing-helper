// 판정 로직 (12-04). MCP·zod에 기대지 않는 순수 함수라 node --test로 바로 시험한다.
// 원칙: 등급·쪽은 규칙표(rules.ts)에서만, 갈래는 단어 표(words.ts)에서만 온다. 금액(원)은 내지 않는다.
import type { 등급, 출처 } from "./rules.ts";
import { 규칙표 } from "./rules.ts";
import { 공휴일_2026 } from "./holidays.ts";
import type { 구간_종류, 사유_판정 } from "./words.ts";
import { 구간_종류_매기기, 사유_매기기, 방문목욕_간호 } from "./words.ts";

export const 고정_문구 =
  "참고용. 최종 판단은 센터(전담인력). 기준: 2026 장애인활동지원 사업안내(2026-06-17 게시본).";
export const 등급_순서: 등급[] = ["기관 확인", "보류", "경고", "확정"];

export interface 결론 {
  코드: string;
  등급: 등급;
  근거_쪽: string | null;
  출처_종류: 출처;
  뜻: string;
  센터_질문?: string;
  해석?: { A: unknown; B: unknown };
  값?: unknown;
}
export interface 더_필요한_값 {
  이름: string;
  물을_말: string;
}
export interface 응답_본문 {
  도구: string;
  전체_등급: 등급;
  결론: 결론[];
  더_필요한_값: 더_필요한_값[];
  고정_문구: string;
  [칸: string]: unknown;
}

function 결(코드: string, 덧: { 해석?: { A: unknown; B: unknown }; 값?: unknown } = {}): 결론 {
  const r = 규칙표[코드];
  if (!r) throw new Error(`규칙표에 없는 코드: ${코드}`);
  const c: 결론 = { 코드, 등급: r.등급, 근거_쪽: r.근거_쪽, 출처_종류: r.출처_종류, 뜻: r.뜻 };
  if (r.센터_질문) c.센터_질문 = r.센터_질문;
  if (덧.해석) c.해석 = 덧.해석;
  if (덧.값 !== undefined) c.값 = 덧.값;
  return c;
}

export function 가장_낮은_등급(결론들: { 등급: 등급 }[]): 등급 {
  if (!결론들.length) return "기관 확인";
  return 결론들.map((c) => c.등급).sort((a, b) => 등급_순서.indexOf(a) - 등급_순서.indexOf(b))[0];
}

export function 묶기(도구: string, 결론들: 결론[], 더: 더_필요한_값[] = [], 추가: Record<string, unknown> = {}): 응답_본문 {
  const 본 = new Set<string>();
  const 결론 = 결론들.filter((c) => {
    const k = `${c.코드}|${JSON.stringify(c.값 ?? null)}|${JSON.stringify(c.해석 ?? null)}`;
    if (본.has(k)) return false;
    본.add(k);
    return true;
  });
  const 더_한번 = 더.filter((d, i) => 더.findIndex((x) => x.물을_말 === d.물을_말) === i);
  // 결론이 하나도 없으면(구간만 나누고 걸린 것 없음 등) 등급을 낮추지 않는다. 되물을 값이 있으면 보류. (12-04 평가 12·17번)
  const 전체_등급: 등급 = 결론.length ? 가장_낮은_등급(결론) : 더_한번.length ? "보류" : "확정";
  return { 도구, 전체_등급, 결론, ...추가, 더_필요한_값: 더_한번, 고정_문구 };
}

// ---------- 시간·날짜 ----------
export function 분(t: string): number {
  const [h, m] = t.split(":").map(Number);
  if (!(h >= 0 && h <= 24 && m >= 0 && m <= 59) || (h === 24 && m !== 0)) throw new Error(`시각 형식 오류: ${t}`);
  return h * 60 + m;
}
export function 시각_글(m: number): string {
  const 날 = Math.floor(m / 1440);
  const r = m - 날 * 1440;
  const t = `${String(Math.floor(r / 60)).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`;
  return 날 > 0 ? `${t}(다음 날)` : t;
}
export function 시간_글(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}시간 ${r}분`;
  if (h) return `${h}시간`;
  return `${r}분`;
}
function 날수(d: string): number {
  const [y, mo, da] = d.split("-").map(Number);
  return Date.UTC(y, mo - 1, da) / 86400000;
}
function 날짜_더하기(d: string, n: number): string {
  return new Date((날수(d) + n) * 86400000).toISOString().slice(0, 10);
}
function 요일(d: string): number {
  return new Date(날수(d) * 86400000).getUTCDay(); // 0 일, 6 토
}

// 22:00~06:00과 겹친 분
export function 심야_분(s: number, e: number): number {
  let 합 = 0;
  for (let k = -1; k <= 2; k++) {
    const a = k * 1440 - 120;
    const b = k * 1440 + 360;
    합 += Math.max(0, Math.min(e, b) - Math.max(s, a));
  }
  return 합;
}

// 45분 이상 1시간, 15분 이상 45분 미만 30분 (63(97)). 15분 미만 나머지는 원문 미확인 → 0으로 두고 표시.
export function 산정(m: number): { 분: number; 미만_나머지: boolean } {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (r >= 45) return { 분: (h + 1) * 60, 미만_나머지: false };
  if (r >= 15) return { 분: h * 60 + 30, 미만_나머지: false };
  return { 분: h * 60, 미만_나머지: r > 0 };
}

function 날짜_결론(근무일: string): { 결론들: 결론[]; 공휴일: boolean; 밖: boolean } {
  if (!근무일.startsWith("2026-")) return { 결론들: [결("규칙_기준일_밖", { 값: { 날짜: 근무일 } })], 공휴일: false, 밖: true };
  const 이름 = 공휴일_2026[근무일];
  if (이름) return { 결론들: [결("공휴일", { 값: { 날짜: 근무일, 이름 } })], 공휴일: true, 밖: false };
  const w = 요일(근무일);
  if (w === 6) return { 결론들: [결("토요일_공휴일_아님", { 값: { 날짜: 근무일, 요일: "토" } })], 공휴일: false, 밖: false };
  if (w === 0) return { 결론들: [결("일요일_가산_확인", { 값: { 날짜: 근무일, 요일: "일" } })], 공휴일: false, 밖: false };
  return { 결론들: [], 공휴일: false, 밖: false };
}

// ---------- 구간 ----------
export interface 구간_입력 {
  이용자: string;
  시작: string;
  끝?: string;
  지원사_말: string;
  종류?: string; // 받아도 쓰지 않는다. 종류는 언제나 지원사_말로 다시 매긴다.
}
interface 구간 {
  번호: number;
  이용자: string;
  s: number;
  e: number | null; // null = 진행 중
  종류: 구간_종류;
  동행_대기: boolean;
  말: string;
}

function 구간_읽기(입력: 구간_입력[]): { 구간들: 구간[]; 오류: 결론[] } {
  const 구간들: 구간[] = [];
  const 오류: 결론[] = [];
  let 앞_시작 = -Infinity;
  let 하루_밀기 = 0;
  입력.forEach((g, i) => {
    let s = 분(g.시작) + 하루_밀기;
    if (s < 앞_시작) {
      하루_밀기 += 1440; // 입력은 시간 순서. 앞 구간보다 이른 시작은 다음 날로 본다.
      s += 1440;
    }
    let e: number | null = null;
    if (g.끝) {
      e = 분(g.끝) + 하루_밀기;
      if (e < s) e += 1440;
      if (e === s) 오류.push(결("구간_순서_오류", { 값: { 구간: i + 1, 이유: "시작과 끝이 같음" } }));
    }
    앞_시작 = s;
    const 판 = 구간_종류_매기기(g.지원사_말 ?? "");
    구간들.push({ 번호: i + 1, 이용자: g.이용자, s, e, 종류: 판.종류, 동행_대기: 판.동행_대기, 말: g.지원사_말 ?? "" });
  });
  // 같은 이용자 구간끼리 겹치면 순서 오류
  for (let i = 0; i < 구간들.length; i++)
    for (let j = i + 1; j < 구간들.length; j++) {
      const a = 구간들[i], b = 구간들[j];
      if (a.이용자 !== b.이용자) continue;
      const ae = a.e ?? Infinity, be = b.e ?? Infinity;
      if (a.s < be && b.s < ae) 오류.push(결("구간_순서_오류", { 값: { 구간: [a.번호, b.번호], 이유: "같은 이용자 구간이 겹침" } }));
    }
  return { 구간들, 오류 };
}

const 범위 = (g: { s: number; e: number | null }) => `${시각_글(g.s)}–${g.e === null ? "(진행 중)" : 시각_글(g.e)}`;

function 종류_결론(구간들: 구간[]): { 결론들: 결론[]; 더: 더_필요한_값[] } {
  const 결론들: 결론[] = [];
  const 더: 더_필요한_값[] = [];
  const 모음 = (종류: 구간_종류) => 구간들.filter((g) => g.종류 === 종류).map((g) => ({ 이용자: g.이용자, 시간: 범위(g), 길이: g.e === null ? null : 시간_글(g.e - g.s) }));
  const 개인 = 모음("개인용무");
  if (개인.length) 결론들.push(결("개인용무_제외", { 값: 개인 }));
  const 수면 = 모음("수면대기");
  if (수면.length) 결론들.push(결("수면대기_제외", { 값: 수면 }));
  const 동행 = 구간들.filter((g) => g.동행_대기).map((g) => ({ 이용자: g.이용자, 시간: 범위(g) }));
  if (동행.length) 결론들.push(결("동행_대기_제공시간", { 값: 동행 }));
  const 휴 = 모음("휴게");
  if (휴.length) 결론들.push(결("휴게_두_값", { 값: 휴 }));
  for (const g of 구간들.filter((g) => g.종류 === "미상")) {
    결론들.push(결("종류_미상", { 값: { 이용자: g.이용자, 시간: 범위(g) } }));
    더.push({ 이름: `구간${g.번호}_종류`, 물을_말: `${범위(g)}에는 이용자와 함께 있으며 서비스를 했나요, 아니면 자리를 비웠나요?` });
  }
  return { 결론들, 더 };
}

// 같은 이용자의 이어진 서비스 구간을 합친 덩어리
function 서비스_덩어리(구간들: 구간[]): { 이용자: string; s: number; e: number }[] {
  const 끝난 = 구간들.filter((g) => g.종류 === "서비스" && g.e !== null).sort((a, b) => a.s - b.s);
  const 덩어리: { 이용자: string; s: number; e: number }[] = [];
  for (const g of 끝난) {
    const 앞 = [...덩어리].reverse().find((d) => d.이용자 === g.이용자);
    if (앞 && 앞.e === g.s) 앞.e = g.e as number;
    else 덩어리.push({ 이용자: g.이용자, s: g.s, e: g.e as number });
  }
  return 덩어리;
}

function 결제_묶음(덩어리: { 이용자: string; s: number; e: number }[]) {
  const 묶음: { 이용자: string; 시작: string; 끝: string; 길이: string; 분: number }[] = [];
  const 나눈: { 이용자: string; 원래: string; 나눈_곳: string[] }[] = [];
  for (const d of 덩어리) {
    const 곳: string[] = [];
    for (let a = d.s; a < d.e; a += 480) {
      const b = Math.min(a + 480, d.e);
      묶음.push({ 이용자: d.이용자, 시작: 시각_글(a), 끝: 시각_글(b), 길이: 시간_글(b - a), 분: b - a });
      if (b < d.e) 곳.push(시각_글(b));
    }
    if (곳.length) 나눈.push({ 이용자: d.이용자, 원래: `${시각_글(d.s)}–${시각_글(d.e)}`, 나눈_곳: 곳 });
  }
  return { 묶음, 나눈 };
}

// ---------- 도구 1: check_segments ----------
export function check_segments(a: { 기준일: string; 근무일: string; 구간: 구간_입력[] }): 응답_본문 {
  const { 구간들, 오류 } = 구간_읽기(a.구간);
  const 날 = 날짜_결론(a.근무일);
  const 종 = 종류_결론(구간들);
  const 결론들 = [...날.결론들, ...오류, ...종.결론들];
  const 더 = [...종.더];

  const 심야 = 구간들.filter((g) => g.종류 === "서비스" && g.e !== null).reduce((t, g) => t + 심야_분(g.s, g.e as number), 0);
  if (심야 > 0) 결론들.push(결("심야_시간", { 값: { 심야: 시간_글(심야) } }));

  const 빈칸: { 이용자: string; 시간: string }[] = [];
  for (const u of new Set(구간들.map((g) => g.이용자))) {
    const 내 = 구간들.filter((g) => g.이용자 === u).sort((x, y) => x.s - y.s);
    for (let i = 1; i < 내.length; i++) {
      const 앞 = 내[i - 1];
      if (앞.e !== null && 내[i].s > 앞.e) {
        const 칸 = { s: 앞.e, e: 내[i].s };
        빈칸.push({ 이용자: u, 시간: 범위(칸) });
        더.push({ 이름: `빈칸_${u}_${시각_글(칸.s)}`, 물을_말: `${범위(칸)}에는 무엇을 했나요?` });
      }
    }
  }
  const 겹침: { 이용자: string[]; 시간: string }[] = [];
  for (let i = 0; i < 구간들.length; i++)
    for (let j = i + 1; j < 구간들.length; j++) {
      const x = 구간들[i], y = 구간들[j];
      if (x.이용자 === y.이용자) continue;
      const xe = x.e ?? Infinity, ye = y.e ?? Infinity;
      if (x.s < ye && y.s < xe) 겹침.push({ 이용자: [x.이용자, y.이용자], 시간: 범위({ s: Math.max(x.s, y.s), e: Math.min(xe, ye) === Infinity ? null : Math.min(xe, ye) }) });
    }

  return 묶기("check_segments", 결론들, 더, {
    구간: 구간들.map((g) => ({ 번호: g.번호, 이용자: g.이용자, 시작: 시각_글(g.s), 끝: g.e === null ? null : 시각_글(g.e), 진행_중: g.e === null, 길이: g.e === null ? null : 시간_글(g.e - g.s), 종류: g.종류 })),
    빈칸,
    겹침,
  });
}

// ---------- 도구 2: calc_billable ----------
export type 결제_상태 = "결제 중" | "이미 결제함" | "모름";
export function calc_billable(a: {
  기준일: string;
  근무일: string;
  구간: 구간_입력[];
  결제_상태?: 결제_상태;
  이미_결제한_시간?: { 시작: string; 끝: string };
}): 응답_본문 {
  const { 구간들, 오류 } = 구간_읽기(a.구간);
  const 날 = 날짜_결론(a.근무일);
  const 종 = 종류_결론(구간들);
  const 결론들 = [...날.결론들, ...오류, ...종.결론들];
  const 더 = [...종.더];

  const 덩어리 = 서비스_덩어리(구간들);
  const { 묶음, 나눈 } = 결제_묶음(덩어리);
  if (나눈.length) 결론들.push(결("8시간_분할", { 값: 나눈 }));

  // 산정: A 결제 묶음마다 / B 이용자별 하루 합계
  let 미만 = false;
  const A = 묶음.reduce((t, b) => {
    const r = 산정(b.분);
    미만 ||= r.미만_나머지;
    return t + r.분;
  }, 0);
  const 이용자별 = new Map<string, number>();
  for (const b of 묶음) 이용자별.set(b.이용자, (이용자별.get(b.이용자) ?? 0) + b.분);
  let B = 0;
  for (const m of 이용자별.values()) {
    const r = 산정(m);
    미만 ||= r.미만_나머지;
    B += r.분;
  }
  if (묶음.length) {
    // 셈 내역을 같이 내보내 모델이 계산 방식을 지어내지 않게 한다. (12-04 평가 12번: 해석 B를 '두 구간 합친 89분'으로 잘못 풀어 씀)
    const 내역 = {
      해석_A_결제_묶음마다: 묶음.map((b) => ({ 이용자: b.이용자, 시각: `${b.시작}–${b.끝}`, 실제: 시간_글(b.분), 산정: 시간_글(산정(b.분).분) })),
      해석_B_이용자별_하루_합계: [...이용자별].map(([이용자, m]) => ({ 이용자, 실제_합계: 시간_글(m), 산정: 시간_글(산정(m).분) })),
    };
    if (A === B) 결론들.push(결("산정_시간", { 값: { 산정: 시간_글(A), 셈_내역: 내역 } }));
    else 결론들.push(결("산정_단위_두_해석", { 해석: { A: 시간_글(A), B: 시간_글(B) }, 값: { 셈_내역: 내역 } }));
  }
  if (미만) 결론들.push(결("15분_미만_나머지"));

  // 가산·심야·일반 합계 (지원사 하루 합산)
  const 서비스_분 = 덩어리.reduce((t, d) => t + d.e - d.s, 0);
  const 휴게_구간 = 구간들.filter((g) => g.종류 === "휴게" && g.e !== null);
  const 휴게_분 = 휴게_구간.reduce((t, g) => t + (g.e as number) - g.s, 0);
  const 심야_서비스 = 덩어리.reduce((t, d) => t + 심야_분(d.s, d.e), 0);
  const 심야_휴게 = 휴게_구간.reduce((t, g) => t + 심야_분(g.s, g.e as number), 0);
  const 합계 = (총: number, 심야: number) => {
    const 가산 = 날.공휴일 ? Math.min(총, 480) : 0;
    return { 합계: 시간_글(총), 공휴일_가산: 시간_글(가산), 일반: 시간_글(총 - 가산), 심야: 시간_글(심야) };
  };
  if (날.공휴일 && 서비스_분 > 0) {
    결론들.push(결("공휴일_가산_하루_8시간", { 값: 합계(서비스_분, 심야_서비스) }));
    if (서비스_분 + 휴게_분 > 480) 결론들.push(결("가산_구간_배분_미확인"));
    if (서비스_분 + 휴게_분 > 480 && 심야_서비스 + 심야_휴게 > 0) 결론들.push(결("상한_넘은_공휴일_심야"));
  }
  if (심야_서비스 > 0) 결론들.push(결("심야_시간", { 값: { 심야: 시간_글(심야_서비스) } }));
  const 가산_시간_합계 = 휴게_분
    ? { 휴게_뺀_값: 합계(서비스_분, 심야_서비스), 휴게_안_뺀_값: 합계(서비스_분 + 휴게_분, 심야_서비스 + 심야_휴게) }
    : 합계(서비스_분, 심야_서비스);
  // 공휴일이면 '공휴일_가산_하루_8시간' 결론이 같은 합계를 이미 싣는다(휴게가 있으면 두 값은 이 결론에만).
  if (서비스_분 > 0 && (!날.공휴일 || 휴게_분)) 결론들.push(결("단가_구분_합계", { 값: 가산_시간_합계 }));

  // 제외 시간과 결제 상태
  // 진행 중(끝 없음)인 개인용무·대기도 넣는다. 빼면 결제 끊기 질문이 사라짐(12-04 빌더 평가 1번: 은행 구간을 끝 없이 넘긴 2회).
  const 제외 = 구간들.filter((g) => g.종류 === "개인용무" || g.종류 === "수면대기" || (g.종류 === "휴게" && g.e !== null));
  const 빼야_함 = 제외.filter((g) => g.종류 !== "휴게");
  const 제외_시간 = 제외.map((g) => ({
    이용자: g.이용자,
    시간: 범위(g),
    길이: g.e === null ? null : 시간_글(g.e - g.s),
    이유: g.종류 === "개인용무" ? "개인 용무" : g.종류 === "수면대기" ? "서비스 없는 대기" : "휴게(빼는지 미확인)",
    근거_쪽: g.종류 === "휴게" ? null : 규칙표.개인용무_제외.근거_쪽,
  }));
  if (빼야_함.length) {
    if (a.결제_상태 === "결제 중") 결론들.push(결("결제_끊기_방법_기관확인"));
    else if (a.결제_상태 === "이미 결제함") 결론들.push(결("정정_방법_기관확인"));
    else 더.push({ 이름: "payment_state", 물을_말: "지금 결제가 켜져 있나요, 아니면 이미 결제를 마쳤나요?" });
  }
  if (a.결제_상태 === "이미 결제함") {
    if (a.이미_결제한_시간) {
      const ps = 분(a.이미_결제한_시간.시작);
      let pe = 분(a.이미_결제한_시간.끝);
      if (pe < ps) pe += 1440;
      const 실제 = 덩어리.reduce((t, d) => t + Math.max(0, Math.min(d.e, pe) - Math.max(d.s, ps)), 0);
      결론들.push(결("찍힌_결제와_차이", { 값: { 찍힌_결제: 시간_글(pe - ps), 실제_제공시간: 시간_글(실제), 차이: 시간_글(pe - ps - 실제) } }));
    } else 더.push({ 이름: "already_paid_time", 물을_말: "결제가 몇 시부터 몇 시까지 찍혔나요?" });
  }

  return 묶기("calc_billable", 결론들, 더, {
    결제_묶음: 묶음.map(({ 분: _분, ...b }) => b),
    제외_시간,
    산정_시간: { A_결제_묶음마다: 묶음.length ? 시간_글(A) : null, B_이용자별_하루_합계: 묶음.length ? 시간_글(B) : null },
    진행_중_구간: 구간들.filter((g) => g.e === null).map((g) => ({ 이용자: g.이용자, 시작: 시각_글(g.s) })),
  });
}

// ---------- 도구 3: check_anomaly ----------
export function check_anomaly(a: {
  기준일: string;
  근무일: string;
  구간: 구간_입력[];
  학교_주간보호_시간?: { 시작: string; 끝: string }[];
}): 응답_본문 {
  const { 구간들, 오류 } = 구간_읽기(a.구간);
  const 날 = 날짜_결론(a.근무일);
  const 결론들: 결론[] = [...(날.밖 ? 날.결론들 : []), ...오류];
  const 더: 더_필요한_값[] = [];
  const 대상 = 구간들.filter((g) => g.종류 === "서비스" || g.종류 === "미상").sort((x, y) => x.s - y.s);

  const 겹친: { 이용자: string[]; 시간: string }[] = [];
  for (let i = 0; i < 대상.length; i++)
    for (let j = i + 1; j < 대상.length; j++) {
      const x = 대상[i], y = 대상[j];
      if (x.이용자 === y.이용자) continue;
      const xe = x.e ?? Infinity, ye = y.e ?? Infinity;
      if (x.s < ye && y.s < xe) {
        const e = Math.min(xe, ye);
        겹친.push({ 이용자: [x.이용자, y.이용자], 시간: 범위({ s: Math.max(x.s, y.s), e: e === Infinity ? null : e }) });
      }
    }
  if (겹친.length) {
    결론들.push(결("겹침", { 값: 겹친 }));
    결론들.push(결("중복결제_위험"));
  }

  for (let i = 1; i < 대상.length; i++) {
    const 앞 = 대상[i - 1], 뒤 = 대상[i];
    if (앞.이용자 === 뒤.이용자 || 앞.e === null) continue;
    const 간격 = 뒤.s - 앞.e;
    if (간격 < 0) continue; // 겹침으로 이미 잡음
    const 값 = { 앞_이용자: 앞.이용자, 앞_끝: 시각_글(앞.e), 다음_이용자: 뒤.이용자, 다음_시작: 시각_글(뒤.s), 간격_분: 간격 };
    if (간격 === 0) {
      결론들.push(결("연속결제_위험", { 값 }));
      더.push({ 이름: `이동시간_${앞.이용자}_${뒤.이용자}`, 물을_말: `${앞.이용자}님 댁에서 ${뒤.이용자}님 댁까지 실제로 이동하는 데 몇 분 걸렸나요?` });
    } else 결론들.push(결("연속_간격", { 값 }));
  }

  const 덩어리 = 서비스_덩어리(구간들);
  const 서비스_분 = 덩어리.reduce((t, d) => t + d.e - d.s, 0);
  if (날.공휴일 && 서비스_분 > 480) 결론들.push(결("공휴일_가산_상한_넘음", { 값: { 하루_합계: 시간_글(서비스_분), 상한: "8시간" } }));

  const { 묶음 } = 결제_묶음(덩어리);
  const 횟수 = new Map<string, number>();
  for (const b of 묶음) 횟수.set(b.이용자, (횟수.get(b.이용자) ?? 0) + 1);
  for (const [u, n] of 횟수) if (n > 20) 결론들.push(결("1일_20회_초과", { 값: { 이용자: u, 횟수: n } }));

  for (const t of a.학교_주간보호_시간 ?? []) {
    const ts = 분(t.시작), te = 분(t.끝);
    const 걸린 = 대상.filter((g) => g.s < te && ts < (g.e ?? Infinity));
    if (걸린.length) 결론들.push(결("학교_주간보호_겹침", { 값: { 학교_주간보호: `${t.시작}–${t.끝}`, 구간: 걸린.map(범위) } }));
  }
  if (구간들.some((g) => 방문목욕_간호.test(g.말))) 결론들.push(결("방문목욕_간호_같은_시간"));

  if (!결론들.some((c) => c.등급 !== "확정")) 결론들.push(결("점검_항목_해당_없음"));
  return 묶기("check_anomaly", 결론들, 더);
}

// ---------- 도구 4: check_backdate ----------
function 사유_결론(판정: 사유_판정, 코드: string, 항목: string | null, 갈래_수: number): { 결론들: 결론[]; 더: 더_필요한_값[] } {
  if (판정 === "보류")
    return {
      결론들: [결("사유_보류")],
      더: [{ 이름: "무엇이_안_됐나", 물을_말: 갈래_수 > 1 ? "말씀에 여러 사정이 섞여 있어요. 결제를 못 한 바로 그 이유는 무엇이었나요?" : "결제를 시도했나요? 무엇이 안 됐나요?" }],
    };
  if (판정 === "목록 일치") return { 결론들: [결(코드, { 값: { 항목 } })], 더: [] };
  return { 결론들: [결(코드)], 더: [] };
}

export function check_backdate(a: { 기준일: string; 제공일: string; 시작?: string; 끝?: string; 지원사_말?: string }): 응답_본문 {
  if (!a.제공일.startsWith("2026-"))
    return 묶기("check_backdate", [결("규칙_기준일_밖", { 값: { 제공일: a.제공일 } })], [], { 사유_판정: null, 경과일: null, 기한: null });
  const 경과 = 날수(a.기준일) - 날수(a.제공일);
  const 기한 = { A_제공일_0일째: 날짜_더하기(a.제공일, 60), B_제공일_1일째: 날짜_더하기(a.제공일, 59) };
  const 결론들: 결론[] = [];
  const 더: 더_필요한_값[] = [];
  if (경과 < 0) 결론들.push(결("제공일_미래", { 값: { 기준일: a.기준일, 제공일: a.제공일 } }));
  else if (경과 <= 59) 결론들.push(결("60일_기한_안", { 값: { 경과일: 경과 }, 해석: { A: 기한.A_제공일_0일째, B: 기한.B_제공일_1일째 } }));
  else if (경과 === 60)
    결론들.push(결("60일_기한_두_해석", { 값: { 경과일: 경과 }, 해석: { A: `${기한.A_제공일_0일째}까지(오늘, 기한 안)`, B: `${기한.B_제공일_1일째}까지(어제로 지남)` } }));
  else 결론들.push(결("60일_기한_넘김", { 값: { 경과일: 경과 }, 해석: { A: 기한.A_제공일_0일째, B: 기한.B_제공일_1일째 } }));

  const r = 사유_매기기(a.지원사_말);
  const 사 = 사유_결론(r.판정, r.코드, r.항목, r.걸린_갈래_수);
  결론들.push(...사.결론들);
  더.push(...사.더);

  // 시각은 심야 소급 점검과 기록지 문안에만 쓴다. 사유·기한 판정에는 필요 없어 빠져도 판정한다(12-05 새 문장 H5·H6).
  if (a.시작 && a.끝) {
    let s = 분(a.시작), e = 분(a.끝);
    if (e < s) e += 1440;
    const 심야 = 심야_분(s, e);
    if (심야 > 0) 결론들.push(결("심야_소급_위험", { 값: { 심야: 시간_글(심야) } }));
  } else if (경과 >= 0 && 경과 <= 60 && (r.판정 === "목록 일치" || r.판정 === "기관 확인")) {
    더.push({ 이름: "근무_시각", 물을_말: "몇 시부터 몇 시까지 근무했는지 알려 주시면 심야 소급인지와 기록지 특이사항란 문안까지 봐 드릴게요." });
  }

  return 묶기("check_backdate", 결론들, 더, {
    사유_판정: r.판정,
    사유_항목: r.항목,
    경과일: 경과,
    기한,
  });
}

// ---------- 도구 5: record_fields ----------
export function record_fields(a: {
  제공일: string;
  시작: string;
  끝: string;
  결제_구분: "실시간" | "소급";
  사유_판정?: 사유_판정;
  지원사_말?: string;
  제외_시간?: { 시작: string; 끝: string; 이유: string }[];
}): 응답_본문 {
  const 결론들: 결론[] = [];
  const 더: 더_필요한_값[] = [];
  const 쪽 = new Set<string>();
  if (!a.제공일.startsWith("2026-")) 결론들.push(결("규칙_기준일_밖", { 값: { 제공일: a.제공일 } }));

  let 사유_구분: string | null = null;
  if (a.결제_구분 === "소급") {
    쪽.add(규칙표.사유_목록_일치.근거_쪽 as string);
    const r = a.지원사_말 ? 사유_매기기(a.지원사_말) : null;
    if (r && a.사유_판정 && r.판정 !== a.사유_판정) {
      결론들.push(결("사유_구분_불일치", { 값: { 넘겨받은: a.사유_판정, 다시_매긴: r.판정 } }));
    } else {
      const 판정: 사유_판정 = r?.판정 ?? a.사유_판정 ?? "보류";
      const 코드 = r?.코드 ?? { "목록 일치": "사유_목록_일치", "목록 밖": "사유_목록_밖", "기관 확인": "사유_기관_확인_일반", 보류: "사유_보류" }[판정];
      const 사 = 사유_결론(판정, 코드, r?.항목 ?? null, r?.걸린_갈래_수 ?? 0);
      결론들.push(...사.결론들);
      더.push(...사.더);
      if (판정 === "목록 일치" && !r?.항목) 더.push({ 이름: "무엇이_안_됐나", 물을_말: "무엇이 안 돼서 결제를 못 했는지 그대로 말해 주세요." });
      if (판정 === "목록 밖") 쪽.add(규칙표.연속결제_위험.근거_쪽 as string);
      사유_구분 = 판정 === "목록 일치" && r?.항목 ? `목록 일치(${r.항목})` : 판정;
    }
    결론들.push(결("기록지_일시_사유_점검"));
  }
  const 제외 = (a.제외_시간 ?? []).map((x) => ({ ...x, 근거_쪽: 규칙표.개인용무_제외.근거_쪽 }));
  if (제외.length) 쪽.add(규칙표.개인용무_제외.근거_쪽 as string);
  결론들.push(결("특이사항_구체_기재"));

  return 묶기("record_fields", 결론들, 더, {
    특이사항란_칸: {
      일시: `${a.제공일} ${a.시작}–${a.끝}`,
      결제_구분: a.결제_구분,
      사유_구분,
      제외_시간: 제외,
      근거_쪽: [...쪽],
    },
  });
}

