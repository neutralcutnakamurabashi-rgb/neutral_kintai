/**
 * 令和8年分以降 — 月額表甲欄の電算機計算の特例
 * 出典: 国税庁「月額表の甲欄を適用する給与等に対する税額の電算機計算の特例について」
 * https://www.nta.go.jp/publication/pamph/gensen/zeigakuhyo2026/data/denshi_01.pdf
 *
 * A = その月の社会保険料等控除後の給与等の金額
 * dependents = 扶養親族等の数（源泉控除対象配偶者を含む、月額表と同じ数え方）
 */

function ceilYen(value: number): number {
  return Math.ceil(Math.round(value * 1_000_000) / 1_000_000);
}

function roundYenTo10(value: number): number {
  return Math.round(value / 10) * 10;
}

function salaryIncomeDeduction(afterSocialYen: number): number {
  const a = afterSocialYen;
  if (a <= 158_333) return 54_167;
  if (a <= 299_999) return ceilYen(a * 0.3 + 6_667);
  if (a <= 549_999) return ceilYen(a * 0.2 + 36_667);
  if (a <= 708_330) return ceilYen(a * 0.1 + 91_667);
  return 162_500;
}

function basicDeduction(afterSocialYen: number): number {
  if (afterSocialYen <= 2_120_833) return 48_334;
  if (afterSocialYen <= 2_162_499) return 40_000;
  if (afterSocialYen <= 2_204_166) return 26_667;
  if (afterSocialYen <= 2_245_833) return 13_334;
  return 0;
}

function taxFromTaxableIncome(taxableYen: number): number {
  const b = taxableYen;
  if (b <= 0) return 0;

  let raw: number;
  if (b <= 162_500) raw = b * 0.05105;
  else if (b <= 275_000) raw = b * 0.1021 - 8_296;
  else if (b <= 579_166) raw = b * 0.2042 - 36_374;
  else if (b <= 750_000) raw = b * 0.23483 - 54_113;
  else if (b <= 1_500_000) raw = b * 0.33693 - 130_688;
  else if (b <= 3_333_333) raw = b * 0.4084 - 237_893;
  else raw = b * 0.45945 - 408_061;

  return Math.max(0, roundYenTo10(raw));
}

/** 甲欄。A が 0 以下なら 0 円。 */
export function withholdingTaxReiwa8(
  afterSocialYen: number,
  dependents: number,
): number {
  const a = Math.max(0, Math.floor(afterSocialYen));
  if (a <= 0) return 0;

  const people = Math.max(0, Math.floor(dependents));
  const taxable = Math.max(
    0,
    a - salaryIncomeDeduction(a) - 31_667 * people - basicDeduction(a),
  );
  return taxFromTaxableIncome(taxable);
}
