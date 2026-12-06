import { z } from "zod";

// Clause types (SPEC 7.2). The LLM and the keyword rules each pick one; a mismatch
// lowers the item to 🟡 (SPEC 8.3 유형 교차 확인).
export const ClauseType = z.enum([
  "deposit_payment", // 보증금, 계약금, 잔금, 월세 지급
  "maintenance_fee", // 관리비
  "repairs", // 수리, 수선
  "restoration", // 원상복구
  "cleaning_fee", // 청소비
  "options", // 옵션 가전, 시설
  "early_termination", // 중도해지
  "renewal", // 갱신, 묵시적 갱신
  "rent_arrears", // 월세 연체와 계약 해지
  "rent_change", // 차임·보증금 증액
  "move_in_report", // 전입신고, 확정일자
  "mortgage", // 근저당, 담보권 설정
  "pets", // 반려동물
  "brokerage", // 중개보수
  "other",
]);
export type ClauseType = z.infer<typeof ClauseType>;

// One clause or special term as the LLM segments it (SPEC 8.2 조항 읽기).
export const ParsedClause = z.object({
  id: z.string().min(1),
  kind: z.enum(["clause", "special_term"]),
  text: z.string().min(1),
  type: ClauseType,
});
export type ParsedClause = z.infer<typeof ParsedClause>;
