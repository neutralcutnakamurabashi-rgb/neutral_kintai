/**
 * 客層データ（「客層データ」シート）の共通パース
 * fetch-demographics.js（LINE月次）と fetch-dashboard.js（経営ボード）で共有
 */

export const AGE_GROUPS = ['キッズ', '10代', '20代', '30代', '40代', '50代', '60代', '70代'];

export const STORE_MAP = {
  富士見台: 'fujimidai',
  中村橋: 'nakamurashi',
  桜台: 'sakuradai',
};

/** 構成比の変化がこのpt以上なら「目立つ」 */
const SHARE_PT_THRESHOLD = 3;
/** 構成比変化とセットで見る人数差の下限（ノイズ除外） */
const COUNT_DIFF_MIN = 10;
/** 男女比の変化がこのpt以上なら取り上げる */
const GENDER_PT_THRESHOLD = 3;
/** レポートに出す変化の上限 */
const MAX_CHANGES = 3;

/** 店間の構成比差がこのpt以上なら取り上げる */
const STORE_COMPARE_PT = 5;
/** 店間比較で出す行の上限 */
const STORE_COMPARE_MAX = 2;

const GENDER_SPECS = [
  { key: 'male', label: '男性', totalKey: 'maleTotal' },
  { key: 'female', label: '女性', totalKey: 'femaleTotal' },
];

export function parseDemoNum(val) {
  const n = parseInt(String(val ?? '').trim(), 10);
  return isNaN(n) ? 0 : n;
}

export function rowToSnapshot(month, row) {
  const ageGroups = AGE_GROUPS.map((label, i) => ({
    label,
    male: parseDemoNum(row[2 + i * 2]),
    female: parseDemoNum(row[3 + i * 2]),
  }));
  const maleTotal = ageGroups.reduce((s, g) => s + g.male, 0);
  const femaleTotal = ageGroups.reduce((s, g) => s + g.female, 0);
  const total = maleTotal + femaleTotal;
  return { month, ageGroups, maleTotal, femaleTotal, total };
}

export function topLabel(ageGroups, gender) {
  return [...ageGroups].sort((a, b) => b[gender] - a[gender])[0]?.label ?? null;
}

export function sharePct(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

/** "2026-07" の直前月か（欠月がある場合は変化検出しない） */
export function isImmediatePrevMonth(currentMonth, previousMonth) {
  const [cy, cm] = currentMonth.split('-').map(Number);
  const prev = cm === 1
    ? `${cy - 1}-12`
    : `${cy}-${String(cm - 1).padStart(2, '0')}`;
  return previousMonth === prev;
}

/**
 * 前月比で目立つ変化だけを日本語メッセージで返す（最大 MAX_CHANGES 件）
 */
export function detectNotableChanges(current, previous) {
  if (!previous || !current?.total || !previous.total) return [];
  if (!isImmediatePrevMonth(current.month, previous.month)) return [];

  const candidates = [];

  const malePctNow = sharePct(current.maleTotal, current.total);
  const malePctPrev = sharePct(previous.maleTotal, previous.total);
  const genderDiff = malePctNow - malePctPrev;
  if (Math.abs(genderDiff) >= GENDER_PT_THRESHOLD) {
    const dir = genderDiff > 0 ? '上がっ' : '下がっ';
    candidates.push({
      score: Math.abs(genderDiff),
      text: `男性比率が前月より${genderDiff > 0 ? '+' : ''}${genderDiff.toFixed(1)}pt（${malePctPrev}%→${malePctNow}%）に${dir}た`,
    });
  }

  for (let i = 0; i < AGE_GROUPS.length; i++) {
    const cur = current.ageGroups[i];
    const prev = previous.ageGroups[i];
    const curCount = cur.male + cur.female;
    const prevCount = prev.male + prev.female;
    const curShare = sharePct(curCount, current.total);
    const prevShare = sharePct(prevCount, previous.total);
    const shareDiff = curShare - prevShare;
    const countDiff = curCount - prevCount;

    if (Math.abs(shareDiff) >= SHARE_PT_THRESHOLD && Math.abs(countDiff) >= COUNT_DIFF_MIN) {
      const sign = shareDiff > 0 ? '+' : '';
      candidates.push({
        score: Math.abs(shareDiff) + Math.abs(countDiff) / 100,
        text: `${cur.label}の割合が前月より${sign}${shareDiff.toFixed(1)}pt（${prevShare}%→${curShare}%・${countDiff > 0 ? '+' : ''}${countDiff}名）`,
      });
    }
  }

  const topMaleNow = topLabel(current.ageGroups, 'male');
  const topMalePrev = topLabel(previous.ageGroups, 'male');
  if (topMaleNow && topMalePrev && topMaleNow !== topMalePrev) {
    candidates.push({
      score: 5,
      text: `男性の最多年代が${topMalePrev}から${topMaleNow}に変わった`,
    });
  }
  const topFemaleNow = topLabel(current.ageGroups, 'female');
  const topFemalePrev = topLabel(previous.ageGroups, 'female');
  if (topFemaleNow && topFemalePrev && topFemaleNow !== topFemalePrev) {
    candidates.push({
      score: 5,
      text: `女性の最多年代が${topFemalePrev}から${topFemaleNow}に変わった`,
    });
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CHANGES)
    .map(c => c.text);
}

/** シート生データ → 店舗ごとの月行（月昇順・同月は後勝ち） */
export function collectStoreMonths(rawRows) {
  const dataRows = rawRows.slice(1).filter(row => {
    if (!row[0] || !row[1]) return false;
    const nums = row.slice(2).map(v => parseDemoNum(v));
    return nums.some(n => n > 0);
  });

  const storeMonths = {};
  for (const row of dataRows) {
    const month = String(row[0]).trim();
    const storeName = String(row[1]).trim();
    const storeId = STORE_MAP[storeName];
    if (!storeId) continue;

    if (!storeMonths[storeId]) storeMonths[storeId] = [];
    const existing = storeMonths[storeId].findIndex(x => x.month === month);
    if (existing >= 0) storeMonths[storeId][existing] = { month, row };
    else storeMonths[storeId].push({ month, row });
  }

  for (const list of Object.values(storeMonths)) {
    list.sort((a, b) => a.month.localeCompare(b.month));
  }
  return storeMonths;
}

function monthShortLabel(month) {
  return `${parseInt(month.split('-')[1], 10)}月`;
}

function topGroup(ageGroups, gender) {
  const label = topLabel(ageGroups, gender);
  if (!label) return null;
  const g = ageGroups.find(x => x.label === label);
  return { label, count: g?.[gender] ?? 0 };
}

/**
 * 経営ダッシュボード用：指定6ヶ月に揃えた店舗客層
 * 欠月は人数を null（グラフは隙間）。当月が未入力なら窓内の最新月を表示する。
 */
export function buildDashboardStoreDemo(list, months) {
  const byMonth = {};
  for (const item of list || []) {
    byMonth[item.month] = rowToSnapshot(item.month, item.row);
  }

  const history = months.map(m => {
    const snap = byMonth[m];
    if (!snap) {
      return {
        month: m,
        label: monthShortLabel(m),
        ageGroups: AGE_GROUPS.map(label => ({ label, male: null, female: null })),
        maleTotal: null,
        femaleTotal: null,
        total: null,
      };
    }
    return { ...snap, label: monthShortLabel(m) };
  });

  const dashboardMonth = months[months.length - 1];
  const available = history.filter(h => h.total != null);
  const display = byMonth[dashboardMonth] || available[available.length - 1] || null;
  const previous = display ? byMonth[prevImmediate(display.month)] || null : null;
  const consecutive = !!(previous && isImmediatePrevMonth(display.month, previous.month));

  return {
    latestMonth: display?.month ?? null,
    alignedToDashboardMonth: display?.month === dashboardMonth,
    history,
    current: display,
    previous: consecutive ? previous : null,
    consecutive,
    notableChanges: detectNotableChanges(display, consecutive ? previous : null),
    topMale: display ? topGroup(display.ageGroups, 'male') : null,
    topFemale: display ? topGroup(display.ageGroups, 'female') : null,
  };
}

function prevImmediate(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 1
    ? `${y - 1}-12`
    : `${y}-${String(m - 1).padStart(2, '0')}`;
}

function shortStoreName(name) {
  return String(name || '').replace(/店$/, '');
}

function compareAgeLayers() {
  const singles = AGE_GROUPS.map(label => ({ labels: [label] }));
  const bands = [];
  for (let i = 0; i < AGE_GROUPS.length - 1; i++) {
    bands.push({ labels: [AGE_GROUPS[i], AGE_GROUPS[i + 1]] });
  }
  return [...singles, ...bands];
}

function layerCount(snapshot, genderKey, labels) {
  let n = 0;
  for (const label of labels) {
    const g = snapshot.ageGroups.find(x => x.label === label);
    n += g?.[genderKey] || 0;
  }
  return n;
}

function agesOverlap(a, b) {
  return a.some(x => b.includes(x));
}

function pickCompareCohort(entries) {
  const withData = entries.filter(e => e.current?.month && e.current.ageGroups);
  const byMonth = {};
  for (const e of withData) {
    const m = e.current.month;
    if (!byMonth[m]) byMonth[m] = [];
    byMonth[m].push(e);
  }
  let best = null;
  for (const m of Object.keys(byMonth).sort()) {
    const group = byMonth[m];
    if (
      !best
      || group.length > best.entries.length
      || (group.length === best.entries.length && m > best.month)
    ) {
      best = { month: m, entries: group };
    }
  }
  const compared = best?.entries || [];
  const comparedIds = new Set(compared.map(e => e.storeId));
  const excluded = entries
    .filter(e => !comparedIds.has(e.storeId))
    .map(e => ({
      storeId: e.storeId,
      name: shortStoreName(e.name),
      month: e.current?.month || null,
    }));
  return { month: best?.month || null, compared, excluded };
}

function excludedNote(excluded) {
  if (!excluded.length) return null;
  if (excluded.length === 1) {
    const e = excluded[0];
    if (e.month) return `${e.name}は${monthShortLabel(e.month)}のため比較対象外`;
    return `${e.name}は客層データがないため比較対象外`;
  }
  const parts = excluded.map(e => (
    e.month ? `${e.name}は${monthShortLabel(e.month)}` : `${e.name}はデータなし`
  ));
  return `${parts.join('、')}のため比較対象外`;
}

function formatCompareLine(winner, compared, ageLabels, genderLabel) {
  const store = shortStoreName(winner.name);
  const ages = ageLabels.join('・');
  if (compared.length >= 3) {
    return `${store}の${genderLabel}は、3店のなかで${ages}の構成比が厚い`;
  }
  const other = compared
    .map(e => shortStoreName(e.name))
    .find(n => n !== store);
  return `${store}の${genderLabel}は、${other}より${ages}の構成比が厚い`;
}

/**
 * 同じ月の店だけで、男女別構成比の差が大きい層を1〜2行にする。
 * 分母は男性合計 / 女性合計。隣り合う2年代は、その差が各年代より大きいときだけまとめる。
 */
export function detectStoreShareDifferences(storeEntries, opts = {}) {
  const threshold = opts.threshold ?? STORE_COMPARE_PT;
  const maxLines = opts.maxLines ?? STORE_COMPARE_MAX;
  const { compared, excluded, month } = pickCompareCohort(storeEntries || []);
  const note = excludedNote(excluded);
  const empty = {
    month,
    lines: [],
    note,
    comparedStoreIds: compared.map(e => e.storeId),
  };
  if (compared.length < 2) return empty;

  const candidates = [];
  for (const gender of GENDER_SPECS) {
    for (const layer of compareAgeLayers()) {
      const rows = compared
        .filter(e => e.current[gender.totalKey] > 0)
        .map(e => ({
          entry: e,
          share: sharePct(
            layerCount(e.current, gender.key, layer.labels),
            e.current[gender.totalKey]
          ),
        }));
      if (rows.length < 2) continue;
      rows.sort((a, b) => b.share - a.share);
      const gap = Math.round((rows[0].share - rows[1].share) * 10) / 10;
      if (gap < threshold) continue;
      candidates.push({
        score: gap,
        storeId: rows[0].entry.storeId,
        name: rows[0].entry.name,
        gender: gender.key,
        genderLabel: gender.label,
        labels: layer.labels,
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.labels.length - b.labels.length;
  });

  const selected = [];
  for (const c of candidates) {
    const overlaps = selected.some(s =>
      s.storeId === c.storeId
      && s.gender === c.gender
      && agesOverlap(s.labels, c.labels)
    );
    if (overlaps) continue;
    selected.push(c);
    if (selected.length >= maxLines) break;
  }

  return {
    month,
    lines: selected.map(c => formatCompareLine(c, compared, c.labels, c.genderLabel)),
    note,
    comparedStoreIds: compared.map(e => e.storeId),
  };
}
