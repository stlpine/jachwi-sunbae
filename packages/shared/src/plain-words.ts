// 쉬운 말 사전 (SPEC 5.3): legal terms and the plain words to use instead. Used in
// the LLM system prompt, the UI's tap-a-term explanations, and the tone checker.
//
// strict: the term is legal jargon and may appear only in parentheses after the
// plain word, as in "세입자(임차인)". Non-strict terms are everyday renting words
// that can stand alone; the UI still explains them on tap. aliases are other names
// people use for the term; the tone checker treats them like the term. pattern
// replaces the term in the checker when the bare word also occurs inside other words.
export type PlainWord = {
  term: string;
  plain: string;
  strict: boolean;
  aliases?: string[];
  pattern?: string;
};

export const PLAIN_WORDS: readonly PlainWord[] = [
  { term: "임대인", plain: "집주인", strict: true },
  { term: "임차인", plain: "세입자 (나)", strict: true },
  { term: "차임", plain: "월세", strict: true },
  { term: "보증금", plain: "집주인에게 맡겨두고 나갈 때 돌려받는 돈", strict: false },
  { term: "가계약금", plain: "미리 걸어두는 돈", strict: false },
  { term: "잔금", plain: "마지막에 내는 남은 돈", strict: false },
  { term: "특약", plain: "계약서에 따로 덧붙인 약속", strict: false },
  {
    term: "원상복구",
    plain: "나갈 때 방을 처음 상태로 돌려놓기 (살면서 자연스럽게 낡은 부분은 빼고)",
    strict: true,
  },
  { term: "통상의 손모", plain: "살면서 자연스럽게 생기는 낡음", strict: true },
  { term: "수선의무", plain: "고장 난 곳을 고쳐줄 책임", strict: true },
  { term: "중도해지", plain: "계약 기간이 끝나기 전에 나가기", strict: true },
  {
    term: "묵시적 갱신",
    plain: "아무도 말하지 않으면 같은 조건으로 계약이 자동 연장되는 것",
    strict: true,
  },
  {
    term: "계약갱신요구권", // 주택임대차보호법 제6조의3
    plain:
      "세입자가 한 번, 2년 더 살겠다고 요구할 수 있는 권리 (집주인은 정해진 이유가 있을 때만 거절할 수 있어요)",
    strict: true,
    aliases: ["계약갱신청구권"],
  },
  { term: "전입신고", plain: "이 집에 산다고 주민센터에 알리는 것", strict: false },
  {
    term: "확정일자",
    plain: '계약서에 "이 날짜에 계약했다"는 공식 날짜 도장 받기',
    strict: false,
  },
  { term: "대항력", plain: "집주인이 바뀌어도 계속 살고 보증금을 요구할 수 있는 힘", strict: true },
  {
    term: "우선변제권",
    plain: "집이 경매로 넘어가도 정해진 순서대로 보증금을 먼저 받을 권리",
    strict: true,
  },
  { term: "근저당권", plain: "집주인이 이 집을 담보로 은행에서 빌린 빚", strict: true },
  { term: "채권최고액", plain: "은행이 이 집에서 최대로 받아갈 수 있는 금액", strict: true },
  { term: "선순위", plain: "나보다 먼저 돈을 돌려받는 사람이나 권리", strict: true },
  { term: "가압류", plain: "법원이 집주인의 재산을 마음대로 못 팔게 묶어둔 상태", strict: true },
  {
    term: "신탁등기",
    plain: "집의 소유권이 신탁회사에 맡겨진 상태 (집주인 혼자 계약하면 안 될 수 있어요)",
    strict: true,
  },
  {
    term: "다가구주택",
    plain: "건물 전체가 집주인 한 명 소유인 원룸 건물 (다른 세입자 보증금이 등기부에 안 보여요)",
    strict: false,
  },
  {
    term: "해지",
    plain: "계약을 끝내기",
    strict: true,
    aliases: ["해약"],
    // Not the 해지 of 따뜻해지다 or 깨끗해지다.
    pattern: "(?<![가-힣])해지|계약해지",
  },
  { term: "연체", plain: "내야 할 돈이 밀리는 것", strict: true },
  { term: "변상", plain: "망가진 것을 물어 주기", strict: true },
];
