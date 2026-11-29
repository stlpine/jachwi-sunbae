// Won amounts the way the SPEC writes them: 570000 -> "57만 원", 75000 -> "7만 5,000원".
export function formatWon(won: number): string {
  const man = Math.floor(won / 10_000);
  const rest = won % 10_000;
  if (man === 0) return `${rest.toLocaleString("ko-KR")}원`;
  if (rest === 0) return `${man.toLocaleString("ko-KR")}만 원`;
  return `${man.toLocaleString("ko-KR")}만 ${rest.toLocaleString("ko-KR")}원`;
}
