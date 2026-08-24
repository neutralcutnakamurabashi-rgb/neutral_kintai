/**
 * 報告対象月のユーティリティ
 * 実行日の「前月」を報告対象とする（6月実行 → 2026-05）
 */

/** @returns {string} "2026-05" 形式 */
export function getReportMonth(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** @param {string} month "2026-05" */
export function prevMonth(month) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 終端月を含む直近 count ヶ月を返す */
export function monthRange(endMonth, count) {
  const [y, m] = endMonth.split('-').map(Number);
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

/** 日別売上シート名 "5月" */
export function toSheetName(month) {
  const [, mo] = month.split('-');
  return `${parseInt(mo, 10)}月`;
}

export function monthLabel(month) {
  const [y, mo] = month.split('-');
  return `${y}年${parseInt(mo, 10)}月`;
}

/** グラフ用ラベル "2026/5" */
export function chartMonthLabel(month) {
  const [y, mo] = month.split('-');
  return `${y}/${parseInt(mo, 10)}`;
}

/** グラフ用ラベル（スマホ向け2行表示） */
export function chartMonthLabelParts(month) {
  const [y, mo] = month.split('-');
  return {
    year: String(parseInt(y, 10)).slice(-2),
    month: `${parseInt(mo, 10)}月`,
  };
}
