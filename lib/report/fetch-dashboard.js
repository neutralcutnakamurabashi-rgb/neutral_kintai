#!/usr/bin/env node
/**
 * fetch-dashboard.js
 * Neutral 経営ダッシュボード用データを集約する
 *
 * - 全社営業利益・経営者向けPL抜粋（全社シート・科目名で探索）
 * - 店舗KPI（レポートデータ）
 * - 店舗営業利益（店舗PL）
 * - 営業日数・日売上（日次売上シート：入力がある日をカウント）
 * - 基本3ルールのフラグ
 * - 実行中の試作メモ（試作メモシート）
 * - 客層6ヶ月（客層データシート）
 */

import { google } from 'googleapis';
import { getReportMonth, prevMonth, toSheetName, monthRange } from './report-month.js';
import { AGE_GROUPS, buildDashboardStoreDemo, collectStoreMonths, detectStoreShareDifferences } from './demographics-lib.js';

const DEFAULT_PL_SPREADSHEET_ID = '1CE-gr-XCkHv5HSuE4SQStvaTo1Z5jsgzEoMq6O9KrFo';
const DEFAULT_DEMOGRAPHICS_ID = '1LsTJo1H8AIuqxtMd8mdqWSGdBP4WNvlGrZNy3BWFJ14';
const DEFAULT_STORE_SALES_IDS = {
  fujimidai: '1dTNQNKP2Ti_m3TP-pqhRltTIklftkqaopEfy44N8-f8',
  nakamurashi: '1tMRtIEz3GFhWBTgjcuXtU_dVSmPQ7wNzXF_i_SFfJpE',
  sakuradai: '1m4ssQ6TeL-R5WilLx8hhg1tql2iwjAAwm1FU5XN7T_E',
};

function resolvePlSpreadsheetId() {
  return (
    process.env.REPORT_SPREADSHEET_ID?.trim() ||
    process.env.SPREADSHEET_ID?.trim() ||
    DEFAULT_PL_SPREADSHEET_ID
  );
}

function resolveDemographicsId() {
  return (
    process.env.DEMOGRAPHICS_SPREADSHEET_ID?.trim() ||
    DEFAULT_DEMOGRAPHICS_ID
  );
}

const SPREADSHEET_ID = resolvePlSpreadsheetId();
const DEMOGRAPHICS_SPREADSHEET_ID = resolveDemographicsId();

const TRIAL_SHEET = '試作メモ';
const TRIAL_HEADERS = ['id', 'text', 'status', 'startedAt', 'endedAt'];

/** ルール閾値（grill-me で決定） */
const RULES = {
  highlightPct: 5,       // 前月比 ±5% で色付け
  dailyFlatPct: 2,       // 日売上 ±2% 以内は横ばい
};

const COL = {
  MONTH: 0,
  FUJIMIDAI_SALES: 1, FUJIMIDAI_CUSTOMERS: 2, FUJIMIDAI_LABOR_RATE: 3,
  FUJIMIDAI_SALES_HOUR: 4, FUJIMIDAI_LABOR_PROD: 5,
  NAKAMURASHI_SALES: 6, NAKAMURASHI_CUSTOMERS: 7, NAKAMURASHI_LABOR_RATE: 8,
  NAKAMURASHI_SALES_HOUR: 9, NAKAMURASHI_LABOR_PROD: 10,
  SAKURADAI_SALES: 11, SAKURADAI_CUSTOMERS: 12, SAKURADAI_LABOR_RATE: 13,
  SAKURADAI_SALES_HOUR: 14, SAKURADAI_LABOR_PROD: 15,
};

const STORES = [
  {
    id: 'fujimidai', name: '富士見台店', plSheet: '富士見台',
    envKey: 'FUJIMIDAI_SALES_ID',
    cols: {
      sales: COL.FUJIMIDAI_SALES, customers: COL.FUJIMIDAI_CUSTOMERS,
      rate: COL.FUJIMIDAI_LABOR_RATE, hour: COL.FUJIMIDAI_SALES_HOUR,
      prod: COL.FUJIMIDAI_LABOR_PROD,
    },
  },
  {
    id: 'nakamurashi', name: '中村橋店', plSheet: '中村橋',
    envKey: 'NAKAMURASHI_SALES_ID',
    cols: {
      sales: COL.NAKAMURASHI_SALES, customers: COL.NAKAMURASHI_CUSTOMERS,
      rate: COL.NAKAMURASHI_LABOR_RATE, hour: COL.NAKAMURASHI_SALES_HOUR,
      prod: COL.NAKAMURASHI_LABOR_PROD,
    },
  },
  {
    id: 'sakuradai', name: '桜台店', plSheet: '桜台',
    envKey: 'SAKURADAI_SALES_ID',
    cols: {
      sales: COL.SAKURADAI_SALES, customers: COL.SAKURADAI_CUSTOMERS,
      rate: COL.SAKURADAI_LABOR_RATE, hour: COL.SAKURADAI_SALES_HOUR,
      prod: COL.SAKURADAI_LABOR_PROD,
    },
  },
];

/** 店舗KPIカードのスパークライン用。format は generate-dashboard.js の plFormatter と対応 */
const STORE_METRIC_SPECS = [
  { id: 'sales', label: '売上合計', format: 'yenMan' },
  { id: 'dailySales', label: '日売上', format: 'yenExact' },
  { id: 'salesPerHour', label: '時間売上', format: 'yenExact' },
  { id: 'laborRate', label: '人件費率', format: 'pct', invertGood: true },
  { id: 'laborProductivity', label: '労働生産性', format: 'yenExact' },
  { id: 'operatingProfit', label: '営業利益', format: 'yenMan' },
];

function getServiceAccountCredentials() {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !privateKey) {
    throw new Error('Google Sheets 認証情報が不足しています');
  }
  return { client_email: email, private_key: privateKey };
}

function getAuthClient(readonly = true) {
  const credentials = getServiceAccountCredentials();
  const scope = readonly
    ? 'https://www.googleapis.com/auth/spreadsheets.readonly'
    : 'https://www.googleapis.com/auth/spreadsheets';
  return new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: [scope],
  });
}

function resolveStoreSalesId(store) {
  const envKeys = {
    fujimidai: ['STORE_SALES_FUJIMIDAI_ID', 'FUJIMIDAI_SALES_ID'],
    nakamurashi: ['STORE_SALES_NAKAMURABASHI_ID', 'NAKAMURASHI_SALES_ID'],
    sakuradai: ['STORE_SALES_SAKURADAI_ID', 'SAKURADAI_SALES_ID'],
  };
  for (const key of envKeys[store.id] || []) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return DEFAULT_STORE_SALES_IDS[store.id] || null;
}

function parseNum(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = parseFloat(String(val).replace(/,/g, '').replace(/%/g, '').replace(/¥/g, '').trim());
  return isNaN(num) ? null : num;
}

/**
 * レポートデータシートは未入力が 0 で入ってくることがある（例：桜台の時間売上）。
 * 売上・時間売上・人件費率・労働生産性は 0 になり得ない指標なので未入力として扱う。
 * 営業利益は 0 も負も正当な値なのでここには通さない。
 */
function positiveOrNull(val) {
  const n = parseNum(val);
  return (n != null && n > 0) ? n : null;
}

function normalizeMonth(str) {
  if (!str) return null;
  const m = String(str).trim().match(/^(20\d{2})[.\-\/](\d{1,2})$/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${m[1]}-${String(month).padStart(2, '0')}`;
}

function pctChange(current, prev) {
  if (current == null || prev == null || prev === 0) return null;
  return ((current - prev) / Math.abs(prev)) * 100;
}

function hasInput(cell) {
  if (cell === undefined || cell === null) return false;
  return String(cell).trim() !== '';
}

const DOW_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 月〜日

/** 曜日の「地の形」をつくる月数。当月は比べる側なので入れない */
const WEEKDAY_BASELINE_MONTHS = 3;

/** これ未満の日数しかない曜日は平均として出さない。1〜2日は平均と呼べない */
const WEEKDAY_BASELINE_MIN_DAYS = 3;

/** JS Date に依存しない曜日計算（0=日）。タイムゾーンでずれない */
function weekdaySakamoto(year, month, day) {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  let y = year;
  if (month < 3) y -= 1;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[month - 1] + day) % 7;
}

/** 既知の暦。計算エンジン自体が壊れていないかの錨 */
const WEEKDAY_ANCHORS = [
  { y: 2024, m: 1, d: 1, dow: 1, label: '月' },
  { y: 2025, m: 1, d: 1, dow: 3, label: '水' },
  { y: 2026, m: 1, d: 1, dow: 4, label: '木' },
  { y: 2026, m: 7, d: 1, dow: 3, label: '水' },
];

function parseSheetMonth(title) {
  const m = String(title || '').match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
  if (!m) return null;
  return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}`;
}

function runAnchorCheck() {
  const issues = [];
  for (const a of WEEKDAY_ANCHORS) {
    const js = new Date(a.y, a.m - 1, a.d).getDay();
    const sak = weekdaySakamoto(a.y, a.m, a.d);
    if (js !== a.dow || sak !== a.dow) {
      issues.push(`錨 ${a.y}-${String(a.m).padStart(2, '0')}-${String(a.d).padStart(2, '0')} 期待${a.label}曜 / JS=${DOW_LABELS[js]} / 独立計算=${DOW_LABELS[sak]}`);
    }
  }
  return { ok: issues.length === 0, issues };
}

function emptyCalendarCheck(month, extraIssues = []) {
  return {
    ok: false,
    assumedMonth: month ?? null,
    sheetMonth: null,
    titleMatch: false,
    engineMatch: false,
    anchorOk: false,
    sample: null,
    issues: extraIssues,
  };
}

function emptyWeekday() {
  return DOW_ORDER.map(dow => ({
    dow,
    label: DOW_LABELS[dow],
    avg: null,
    count: 0,
    total: null,
    customersTotal: null,
    customersAvg: null,
  }));
}

/**
 * 日次売上シート 1ヶ月分。
 * - 営業日: B〜E（現金/PayPay/square/人数）のいずれかに入力
 * - 日売上: N列（施術＋商品。月合計 N35 と同じ定義）
 */
async function fetchDailyMonth(sheets, spreadsheetId, month) {
  if (!spreadsheetId || !month) {
    return {
      operatingDays: null,
      weekday: emptyWeekday(),
      calendarCheck: emptyCalendarCheck(month, ['日次シート未設定']),
    };
  }
  const sheetName = toSheetName(month);
  const [year, mo] = month.split('-').map(Number);
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A1:N34`,
    });
    const allRows = res.data.values ?? [];
    const title = allRows[0]?.[0] ?? '';
    const sheetMonth = parseSheetMonth(title);
    const rows = allRows.slice(3); // A4 以降

    const issues = [];
    const titleMatch = sheetMonth === month;
    if (!sheetMonth) issues.push('シート見出しから年月を読めない');
    else if (!titleMatch) issues.push(`シート見出しは ${sheetMonth}、集計月は ${month}`);

    const anchor = runAnchorCheck();
    if (!anchor.ok) issues.push(...anchor.issues);

    let operatingDays = 0;
    let engineMismatch = 0;
    let sample = null;
    const buckets = Array.from({ length: 7 }, () => ({ total: 0, count: 0, customers: 0 }));

    for (const row of rows) {
      const day = parseNum(row[0]);
      if (day == null || day < 1 || day > 31) continue;
      const date = new Date(year, mo - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== mo - 1) continue;

      const jsDow = date.getDay();
      const sakDow = weekdaySakamoto(year, mo, day);
      if (jsDow !== sakDow) engineMismatch += 1;
      if (!sample) {
        sample = {
          date: `${year}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          day,
          label: DOW_LABELS[sakDow],
        };
      }

      const entered = [1, 2, 3, 4].some(i => hasInput(row[i]));
      if (entered) operatingDays += 1;

      const sales = parseNum(row[13]); // N列
      if (sales == null || sales <= 0) continue;
      buckets[sakDow].total += sales;
      buckets[sakDow].count += 1;
      buckets[sakDow].customers += parseNum(row[4]) ?? 0;
    }

    const engineMatch = engineMismatch === 0;
    if (!engineMatch) issues.push(`日付計算の不一致が ${engineMismatch}日`);

    const weekday = DOW_ORDER.map(dow => {
      const b = buckets[dow];
      return {
        dow,
        label: DOW_LABELS[dow],
        avg: b.count ? Math.round(b.total / b.count) : null,
        count: b.count,
        total: b.count ? Math.round(b.total) : null,
        customersTotal: b.count ? Math.round(b.customers) : null,
        customersAvg: b.count ? Math.round(b.customers / b.count) : null,
      };
    });

    const calendarCheck = {
      ok: issues.length === 0,
      assumedMonth: month,
      sheetMonth,
      titleMatch,
      engineMatch,
      anchorOk: anchor.ok,
      sample,
      issues,
    };

    return { operatingDays, weekday, calendarCheck };
  } catch (e) {
    console.warn(`  ⚠️  日次取得失敗 (${sheetName}): ${e.message}`);
    return {
      operatingDays: null,
      weekday: emptyWeekday(),
      calendarCheck: emptyCalendarCheck(month, [e.message]),
    };
  }
}

async function fetchDemographics(sheets, months) {
  const empty = {
    ageGroups: AGE_GROUPS,
    months,
    stores: {},
    compareFacts: { month: null, lines: [], note: null, comparedStoreIds: [] },
  };
  if (!DEMOGRAPHICS_SPREADSHEET_ID) {
    console.warn('⚠️  DEMOGRAPHICS_SPREADSHEET_ID 未設定。客層は空で出します。');
    return empty;
  }
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: DEMOGRAPHICS_SPREADSHEET_ID,
      range: '客層データ!A1:R200',
    });
    const storeMonths = collectStoreMonths(res.data.values ?? []);
    const stores = {};
    for (const store of STORES) {
      stores[store.id] = buildDashboardStoreDemo(storeMonths[store.id] || [], months);
      const demo = stores[store.id];
      if (demo.current) {
        const note = demo.alignedToDashboardMonth ? '' : `（窓内の最新 ${demo.latestMonth}）`;
        console.log(`  客層 ${store.name}: ${demo.latestMonth} 合計${demo.current.total}名${note}`);
      } else {
        console.log(`  客層 ${store.name}: 対象6ヶ月にデータなし`);
      }
    }
    const compareFacts = detectStoreShareDifferences(
      STORES.map(s => ({
        storeId: s.id,
        name: s.name,
        current: stores[s.id]?.current || null,
      }))
    );
    if (compareFacts.lines.length) {
      compareFacts.lines.forEach(line => console.log(`  店間: ${line}`));
    }
    if (compareFacts.note) console.log(`  店間: ${compareFacts.note}`);
    return { ageGroups: AGE_GROUPS, months, stores, compareFacts };
  } catch (e) {
    console.warn(`⚠️  客層データ取得失敗: ${e.message}`);
    return empty;
  }
}

/**
 * 複数月をまとめた曜日別平均。各曜日は1ヶ月に4〜5回しかなく単月ではブレるので、
 * 当月と比べる相手はこちらを使う。月ごとの平均を平均するのではなく、
 * 日数でならした平均（合計 ÷ 日数）。
 * 日次シートは年間1ファイル・月タブなので、見出し年月が集計月と違う月は
 * 別の年のタブを読んでいる可能性があるため平均に入れない。
 */
function weekdayBaseline(dailyByMonth, months) {
  const buckets = Array.from({ length: 7 }, () => ({ total: 0, count: 0, customers: 0 }));
  const used = [];
  const skipped = [];
  for (const m of months) {
    const daily = dailyByMonth[m];
    const entries = (daily?.weekday || []).filter(e => e.total != null && e.count > 0);
    if (!daily?.calendarCheck?.titleMatch || !entries.length) {
      skipped.push(m);
      continue;
    }
    for (const e of entries) {
      buckets[e.dow].total += e.total;
      buckets[e.dow].count += e.count;
      buckets[e.dow].customers += e.customersTotal ?? 0;
    }
    used.push(m);
  }
  const weekday = DOW_ORDER.map(dow => {
    const b = buckets[dow];
    const enough = b.count >= WEEKDAY_BASELINE_MIN_DAYS;
    return {
      dow,
      label: DOW_LABELS[dow],
      avg: enough ? Math.round(b.total / b.count) : null,
      count: b.count,
      total: enough ? Math.round(b.total) : null,
      customersTotal: enough ? Math.round(b.customers) : null,
      customersAvg: enough ? Math.round(b.customers / b.count) : null,
      thin: b.count > 0 && !enough,
    };
  });
  return { weekday, months: used, skipped, minDays: WEEKDAY_BASELINE_MIN_DAYS };
}

function weekdayHighlight(weekday) {
  const filled = (weekday || []).filter(d => d.avg != null && d.count > 0);
  if (!filled.length) return { peak: null, trough: null };
  let peak = filled[0];
  let trough = filled[0];
  for (const d of filled) {
    if (d.avg > peak.avg) peak = d;
    if (d.avg < trough.avg) trough = d;
  }
  return { peak, trough };
}

/** 経営者向け抜粋。探すのはプログラム（科目名）。全社ブロック内だけ。 */
const COMPANY_PL_ITEMS = [
  { id: 'operatingProfit', label: '営業利益', aliases: ['営業利益'], format: 'yen' },
  { id: 'sales', label: '売上', aliases: ['売上合計'], format: 'yen' },
  { id: 'laborRate', label: '人件費率', aliases: ['人件費率'], format: 'pct', invertGood: true },
  { id: 'laborCost', label: '人件費', aliases: ['人件費'], format: 'yen', invertGood: true },
  { id: 'fixedTotal', label: '固定費合計', aliases: ['固定費合計'], format: 'yen', invertGood: true },
  { id: 'supplies', label: '消耗品・備品', aliases: ['消耗品・備品', '消耗品備品'], format: 'yen', invertGood: true },
  { id: 'welfare', label: '厚生費', aliases: ['厚生費', '福利厚生'], format: 'yen', invertGood: true },
  { id: 'entertainment', label: '交際費', aliases: ['交際費'], format: 'yen', invertGood: true },
];

function normalizeLabel(s) {
  return String(s ?? '').replace(/\s+/g, '').trim();
}

function isMonthHeaderRow(row) {
  let n = 0;
  for (const cell of (row || []).slice(1)) {
    if (normalizeMonth(cell)) n += 1;
  }
  return n >= 3;
}

/** 見出し行の最初の連続した月列（右隣の店舗ブロックを拾わない） */
function firstMonthRun(row) {
  const map = {};
  let started = false;
  for (let i = 1; i < (row || []).length; i++) {
    const m = normalizeMonth(row[i]);
    if (m) {
      started = true;
      if (map[m] === undefined) map[m] = i;
    } else if (started) {
      break;
    }
  }
  return map;
}

function findCompanyPlBlock(rows) {
  const entIdx = rows.findIndex(r => normalizeLabel(r?.[0]) === '交際費');
  const issues = [];
  if (entIdx < 0) {
    issues.push('全社シートに「交際費」行がない');
    return { headerIdx: -1, bodyStart: 0, bodyEnd: 0, monthColMap: {}, issues };
  }
  let headerIdx = -1;
  for (let i = entIdx; i >= 0; i--) {
    if (isMonthHeaderRow(rows[i])) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) {
    issues.push('交際費の上に月見出し行がない');
    return { headerIdx: -1, bodyStart: 0, bodyEnd: 0, monthColMap: {}, issues };
  }
  let bodyEnd = rows.length;
  for (let i = headerIdx + 1; i < rows.length; i++) {
    if (isMonthHeaderRow(rows[i])) {
      bodyEnd = i;
      break;
    }
  }
  const monthColMap = firstMonthRun(rows[headerIdx]);
  if (!Object.keys(monthColMap).length) {
    issues.push('全社ブロックの月列が読めない');
  }
  return {
    headerIdx,
    bodyStart: headerIdx + 1,
    bodyEnd,
    monthColMap,
    issues,
  };
}

function findLabelHits(rows, start, end, aliases) {
  const want = aliases.map(normalizeLabel);
  const hits = [];
  for (let i = start; i < end; i++) {
    const lab = normalizeLabel(rows[i]?.[0]);
    if (want.includes(lab)) hits.push(i);
  }
  return hits;
}

async function fetchCompanyPl(sheets, month, prev) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: '全社!A1:AZ80',
  });
  const rows = res.data.values ?? [];
  const block = findCompanyPlBlock(rows);
  const issues = [...(block.issues || [])];
  const colCur = block.monthColMap[month];
  const colPrev = block.monthColMap[prev];
  if (colCur === undefined) issues.push(`全社ブロックに ${month} の列がない`);
  const historyMonths = monthRange(month, 6);

  function valueAt(rowIdx, col) {
    if (rowIdx < 0 || col === undefined) return null;
    return parseNum(rows[rowIdx]?.[col]);
  }

  const items = COMPANY_PL_ITEMS.map(spec => {
    const hits = findLabelHits(rows, block.bodyStart, block.bodyEnd, spec.aliases);
    const itemIssues = [];
    if (hits.length === 0) itemIssues.push(`「${spec.aliases[0]}」が見つからない`);
    if (hits.length > 1) itemIssues.push(`「${spec.aliases[0]}」が${hits.length}行ある`);
    const rowIdx = hits.length === 1 ? hits[0] : -1;
    const current = valueAt(rowIdx, colCur);
    const prevVal = valueAt(rowIdx, colPrev);
    if (rowIdx >= 0 && colCur !== undefined && current == null) {
      itemIssues.push(`${spec.label}（${month}）が数値でない`);
    }
    issues.push(...itemIssues);
    const history = historyMonths.map(m => ({
      month: m,
      label: `${parseInt(m.split('-')[1], 10)}月`,
      value: valueAt(rowIdx, block.monthColMap[m]),
    }));
    return {
      id: spec.id,
      label: spec.label,
      sheetLabel: rowIdx >= 0 ? String(rows[rowIdx][0]).trim() : spec.aliases[0],
      row: rowIdx >= 0 ? rowIdx + 1 : null,
      format: spec.format,
      ok: itemIssues.length === 0 && rowIdx >= 0,
      issues: itemIssues,
      history,
      ...buildMetric(current, prevVal, { invertGood: !!spec.invertGood }),
    };
  });

  const check = {
    ok: issues.length === 0,
    headerRow: block.headerIdx >= 0 ? block.headerIdx + 1 : null,
    assumedMonth: month,
    monthFound: colCur !== undefined,
    sample: items.find(i => i.ok)
      ? { label: items.find(i => i.ok).sheetLabel, row: items.find(i => i.ok).row }
      : null,
    issues,
  };

  const opItem = items.find(i => i.id === 'operatingProfit');
  return {
    operatingProfit: {
      current: opItem?.current ?? null,
      prevMonth: opItem?.prev ?? null,
    },
    items,
    check,
  };
}

async function fetchStoreOperatingProfit(sheets, plSheet, month, prev, historyMonths = []) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${plSheet}!A3:AZ24`,
  });
  const rows = res.data.values ?? [];
  const headerRow = rows[0] ?? [];
  const monthColMap = {};
  headerRow.forEach((cell, i) => {
    if (i === 0) return;
    const m = normalizeMonth(cell);
    if (m && monthColMap[m] === undefined) monthColMap[m] = i;
  });

  // 行20 = 営業利益 → index 20-3 = 17
  const OP_ROW = 20 - 3;
  const getOp = (m) => {
    const col = monthColMap[m];
    if (col === undefined) return null;
    return parseNum(rows[OP_ROW]?.[col]);
  };

  return {
    current: getOp(month),
    prevMonth: getOp(prev),
    history: historyMonths.map(m => ({ month: m, value: getOp(m) })),
  };
}

async function ensureTrialSheet(sheets) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const exists = meta.data.sheets.some(s => s.properties.title === TRIAL_SHEET);
  if (!exists) {
    console.log(`📝 「${TRIAL_SHEET}」シートを作成中...`);
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{ addSheet: { properties: { title: TRIAL_SHEET } } }],
      },
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${TRIAL_SHEET}!A1:E1`,
      valueInputOption: 'RAW',
      requestBody: { values: [TRIAL_HEADERS] },
    });
  }
}

async function fetchTrials(sheets) {
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${TRIAL_SHEET}!A2:E100`,
    });
    const rows = res.data.values ?? [];
    return rows
      .filter(r => r[0])
      .map(r => ({
        id: String(r[0]),
        text: String(r[1] ?? ''),
        status: String(r[2] ?? 'active'),
        startedAt: String(r[3] ?? ''),
        endedAt: String(r[4] ?? ''),
      }));
  } catch {
    return [];
  }
}

function buildMetric(current, prev, { invertGood = false } = {}) {
  const change = pctChange(current, prev);
  const highlight = change != null && Math.abs(change) >= RULES.highlightPct;
  let dir = 'flat';
  if (change != null) {
    if (change > 0.05) dir = invertGood ? 'down' : 'up';
    else if (change < -0.05) dir = invertGood ? 'up' : 'down';
  }
  // For display: up = improved direction for color of delta text
  // Actually dir for UI: 'up' means value increased, 'down' means decreased
  let valueDir = 'flat';
  if (change != null) {
    if (change > 0.05) valueDir = 'up';
    else if (change < -0.05) valueDir = 'down';
  }
  return {
    current,
    prev,
    changePct: change == null ? null : Math.round(change * 10) / 10,
    highlight,
    dir: valueDir,
    invertGood,
  };
}

function applyRules(store) {
  const flags = [];
  const sales = store.metrics.sales;
  const daily = store.metrics.dailySales;
  const labor = store.metrics.laborRate;

  // ルール②: 売上↓ かつ 日売上が横ばい(±2%)または↑
  if (
    sales.current != null && sales.prev != null &&
    sales.current < sales.prev &&
    daily.current != null && daily.prev != null
  ) {
    const dailyCh = pctChange(daily.current, daily.prev);
    if (dailyCh != null && dailyCh >= -RULES.dailyFlatPct) {
      flags.push({
        rule: 2,
        type: 'apparent',
        label: '見かけの悪化',
        message: `売上は下がったが日売上は${dailyCh >= RULES.dailyFlatPct ? '上昇' : 'ほぼ横ばい'}。`,
      });
    }
  }

  // ルール③: 人件費率が前月より改善（低下）→ 要確認
  if (
    labor.current != null && labor.prev != null &&
    labor.current < labor.prev
  ) {
    flags.push({
      rule: 3,
      type: 'labor',
      label: '要確認',
      message: '人件費率が改善に見える。特殊要因の可能性として要確認。',
    });
  }

  return flags;
}

export async function fetchDashboardData() {
  if (!SPREADSHEET_ID) {
    throw new Error('損益スプレッドシートIDが未設定です');
  }

  const month = process.env.REPORT_MONTH || getReportMonth();
  const prev = prevMonth(month);

  console.log(`📅 対象月: ${month}（前月: ${prev}）\n`);

  const authRead = getAuthClient(true);
  const sheetsRead = google.sheets({ version: 'v4', auth: authRead });

  const authWrite = getAuthClient(false);
  const sheetsWrite = google.sheets({ version: 'v4', auth: authWrite });
  try {
    await ensureTrialSheet(sheetsWrite);
  } catch (error) {
    console.warn(`試作メモシートの確認をスキップ: ${error instanceof Error ? error.message : error}`);
  }

  console.log('📖 レポートデータシートを読み込み中...');
  const reportRes = await sheetsRead.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: 'レポートデータ!A1:P100',
  });
  const rawRows = reportRes.data.values ?? [];
  const dataRows = rawRows.slice(1).filter(row => row[0] && row[0] !== '年月');
  const dataMap = {};
  for (const row of dataRows) dataMap[row[0]] = row;

  console.log('📖 全社損益（営業利益＋抜粋）を取得中...');
  const companyPlFetch = await fetchCompanyPl(sheetsRead, month, prev);
  const companyOp = companyPlFetch.operatingProfit;
  if (companyPlFetch.check.ok) {
    console.log(`  科目照合 OK（見出し行 ${companyPlFetch.check.headerRow} / ${companyPlFetch.items.filter(i => i.ok).length}科目）`);
  } else {
    console.warn(`  ⚠️  科目照合: ${companyPlFetch.check.issues.join(' / ')}`);
  }
  for (const item of companyPlFetch.items) {
    const v = item.current == null ? '—' : String(item.current);
    console.log(`  ${item.label}: ${v}` + (item.row ? `（${item.row}行目 ${item.sheetLabel}）` : ''));
  }

  const trials = await fetchTrials(sheetsWrite);
  console.log(`📝 試作メモ: ${trials.filter(t => t.status === 'active').length}件（実行中）`);

  const stores = await Promise.all(STORES.map(async (store) => {
    console.log(`🏪 ${store.name} を処理中...`);
    const row = dataMap[month];
    const prevRow = dataMap[prev];
    const c = store.cols;

    const salesCur = row ? positiveOrNull(row[c.sales]) : null;
    const salesPrev = prevRow ? positiveOrNull(prevRow[c.sales]) : null;
    const rateCur = row ? positiveOrNull(row[c.rate]) : null;
    const ratePrev = prevRow ? positiveOrNull(prevRow[c.rate]) : null;
    const hourCur = row ? positiveOrNull(row[c.hour]) : null;
    const hourPrev = prevRow ? positiveOrNull(prevRow[c.hour]) : null;
    const prodCur = row ? positiveOrNull(row[c.prod]) : null;
    const prodPrev = prevRow ? positiveOrNull(prevRow[c.prod]) : null;

    // 日売上の6ヶ月推移に営業日数が必要なので、履歴分の日次シートをまとめて読む
    const historyMonths = monthRange(month, 6);
    const dailyByMonth = {};
    await Promise.all(
      historyMonths.map(async (m) => {
        dailyByMonth[m] = await fetchDailyMonth(
          sheetsRead,
          resolveStoreSalesId(store),
          m,
        );
      }),
    );
    const dailyMonthCur = dailyByMonth[month];
    const dailyMonthPrev = dailyByMonth[prev];
    const daysCur = dailyMonthCur.operatingDays;
    const daysPrev = dailyMonthPrev.operatingDays;
    const baseline = weekdayBaseline(dailyByMonth, monthRange(prev, WEEKDAY_BASELINE_MONTHS));
    const baselineUsable = baseline.months.length > 0;
    const weekdayHL = weekdayHighlight(baselineUsable ? baseline.weekday : dailyMonthCur.weekday);
    console.log(`  営業日数: ${daysCur ?? '—'}日（前月 ${daysPrev ?? '—'}日）`);
    if (weekdayHL.peak) {
      const basis = baselineUsable ? `直近${baseline.months.length}ヶ月平均` : '当月';
      console.log(`  曜日（${basis}）: 強 ${weekdayHL.peak.label} ¥${weekdayHL.peak.avg.toLocaleString('ja-JP')} / 弱 ${weekdayHL.trough.label} ¥${weekdayHL.trough.avg.toLocaleString('ja-JP')}`);
    }
    if (baseline.skipped.length) {
      console.warn(`  ⚠️  曜日平均から除外: ${baseline.skipped.join(' / ')}`);
    }
    const cal = dailyMonthCur.calendarCheck;
    if (cal?.ok) {
      console.log(`  曜日照合: OK（見出し ${cal.sheetMonth} / ${cal.sample?.date}=${cal.sample?.label}曜）`);
    } else {
      console.warn(`  ⚠️  曜日照合: ${(cal?.issues || []).join(' / ') || '不明'}`);
    }

    const dailyCur = (salesCur != null && daysCur) ? Math.round(salesCur / daysCur) : null;
    const dailyPrevAmt = (salesPrev != null && daysPrev) ? Math.round(salesPrev / daysPrev) : null;

    const op = await fetchStoreOperatingProfit(
      sheetsRead, store.plSheet, month, prev, historyMonths
    );

    const cellAt = (m, col) => (dataMap[m] ? positiveOrNull(dataMap[m][col]) : null);

    const salesHistory = historyMonths.map(m => ({
      month: m,
      label: `${parseInt(m.split('-')[1], 10)}月`,
      sales: cellAt(m, c.sales),
    }));

    const opByMonth = {};
    (op.history || []).forEach(h => { opByMonth[h.month] = h.value; });
    const historyValue = {
      sales: m => cellAt(m, c.sales),
      salesPerHour: m => cellAt(m, c.hour),
      laborRate: m => cellAt(m, c.rate),
      laborProductivity: m => cellAt(m, c.prod),
      operatingProfit: m => opByMonth[m] ?? null,
      dailySales: (m) => {
        const s = cellAt(m, c.sales);
        const d = dailyByMonth[m]?.operatingDays;
        return (s != null && d) ? Math.round(s / d) : null;
      },
    };
    const metricHistories = STORE_METRIC_SPECS.map(spec => ({
      id: spec.id,
      label: spec.label,
      format: spec.format,
      invertGood: !!spec.invertGood,
      history: historyMonths.map(m => ({
        month: m,
        label: `${parseInt(m.split('-')[1], 10)}月`,
        value: historyValue[spec.id](m),
      })),
    }));

    const storeData = {
      storeId: store.id,
      storeName: store.name,
      operatingDays: { current: daysCur, prev: daysPrev },
      metrics: {
        sales: buildMetric(salesCur, salesPrev),
        dailySales: buildMetric(dailyCur, dailyPrevAmt),
        salesPerHour: buildMetric(hourCur, hourPrev),
        laborRate: buildMetric(rateCur, ratePrev, { invertGood: true }),
        laborProductivity: buildMetric(prodCur, prodPrev),
        operatingProfit: buildMetric(op.current, op.prevMonth),
      },
      salesHistory,
      metricHistories,
      weekdaySales: {
        current: dailyMonthCur.weekday,
        baseline: baseline.weekday,
        baselineMonths: baseline.months,
        baselineSkipped: baseline.skipped,
        baselineMinDays: baseline.minDays,
        peak: weekdayHL.peak,
        trough: weekdayHL.trough,
        peakBasis: baselineUsable ? 'baseline' : 'current',
        calendarCheck: dailyMonthCur.calendarCheck,
      },
      flags: [],
    };
    storeData.flags = applyRules(storeData);
    return storeData;
  }));

  const company = {
    operatingProfit: buildMetric(companyOp.current, companyOp.prevMonth),
    pl: {
      items: companyPlFetch.items,
      check: companyPlFetch.check,
    },
  };

  const companyFlags = stores.flatMap(s =>
    s.flags.map(f => ({ ...f, storeId: s.storeId, storeName: s.storeName }))
  );

  const calendarChecks = stores.map(s => ({
    storeId: s.storeId,
    storeName: s.storeName,
    ...(s.weekdaySales?.calendarCheck || emptyCalendarCheck(month)),
  }));
  const calendarCheck = {
    ok: calendarChecks.every(c => c.ok),
    issues: calendarChecks.flatMap(c =>
      (c.issues || []).map(issue => `${c.storeName}: ${issue}`)
    ),
    sample: calendarChecks.find(c => c.sample)?.sample ?? null,
    stores: calendarChecks,
  };

  console.log('\n📖 客層データ（6ヶ月）を取得中...');
  const demoMonths = monthRange(month, 6);
  const demographics = await fetchDemographics(sheetsRead, demoMonths);
  if (calendarCheck.ok) {
    console.log(`\n✅ 曜日照合 OK（${calendarCheck.sample?.date} = ${calendarCheck.sample?.label}曜）`);
  } else {
    console.warn(`\n⚠️  曜日照合 NG: ${calendarCheck.issues.join(' / ')}`);
  }

  const output = {
    fetchedAt: new Date().toISOString(),
    month,
    prevMonth: prev,
    rules: RULES,
    calendarCheck,
    company,
    companyFlags,
    stores,
    trials,
    demographics,
  };

  return output;
}
