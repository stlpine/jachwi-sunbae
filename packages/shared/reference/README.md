# Reference sources

Official documents the structured data in `src/reference/` was transcribed from. Keep the originals here so anyone can re-check the transcription.

## moj-standard-lease-contract-2023-10.pdf

- 법무부 주택임대차표준계약서, downloaded 2026-11-29 from https://www.moj.go.kr/moj/314/subview.do
- PDF metadata: created 2023-10-16 by Hwp 2018 (the official posting, 원본게시용)
- SHA-256: `9b514b8497bd2cde78969a1111718b1aea2bd9911c49710d7ac676e0683468d5`
- Structured as `src/reference/standard-contract.ts`: 제1조~제13조, the printed 특약사항, the blanks, and 별지1 (중요확인사항). 별지2 (계약갱신 거절통지서) is a separate form and is not included.

### How the transcription was checked

Every clause, special term, and notice text was compared against `pdftotext -layout` output with all whitespace removed (the PDF wraps lines mid-word). All match verbatim except `std-4-3`, where the PDF's table labels (임대인부담, 임차인부담) sit inside the parenthetical in reading order; each piece of that paragraph matches on its own.

When the ministry publishes a new edition, add the new PDF next to this one, update the data and `edition`, and re-run the same check.

## Statutes

PDF exports from 국가법령정보센터 (law.go.kr), downloaded 2026-11-29, body text only (no 별표/서식).

| File | Law | Edition | SHA-256 |
|---|---|---|---|
| `civil-lease-2026-03-17.pdf` | 민법, 제3편 제2장 제7절 임대차 only | 법률 제21454호, 시행 2026-03-17 | `f02f1861797076252e8f3a3cf98efd94c95c18c03492040d31a5adf23c4bedbf` |
| `hlpa-2026-01-02.pdf` | 주택임대차보호법 | 법률 제21065호, 시행 2026-01-02 | `37d16b4804b347ecc4753e463b852bd7e05e66415d68f2f5484c6464f15981fc` |
| `hlpa-decree-2026-07-01.pdf` | 주택임대차보호법 시행령 | 대통령령 제36423호, 시행 2026-07-01 | `d32c174913a6167159e549f98c90129c673f67ffaf22e0538739e86c93e0d066` |

`scripts/parse-statutes.ts` turns these into `src/reference/statutes/*.json` (`pnpm --filter @jachwi/shared reference:statutes`; needs `pdftotext` from poppler). It drops page headers, 부칙, deleted articles, and amendment notes (`<개정 ...>`, `[전문개정 ...]`), and splits articles into 항 with 호/목 on their own lines.

### Line breaks

The PDF text loses whether a wrapped line broke at a space or inside a word. The script decides from a vocabulary of words that appear whole elsewhere in these documents, and `OVERRIDES` in the script fixes the cases it gets wrong. To review after regenerating, run `node scripts/parse-statutes.ts --joins` (from `packages/shared`): it prints every decision and the rule behind it. All decisions for the current editions were reviewed by hand on 2026-11-29.

Every paragraph was then checked against the PDF text with whitespace removed; all 245 match.

### Updating a law

Download the new PDF from law.go.kr, replace the file (keep the naming pattern), update `SOURCES` in the script, regenerate, review the `--joins` output, and run the tests. Watch `hlpa-decree` 제10조 and 제11조 in particular: the 소액임차인 amounts change every few years.
