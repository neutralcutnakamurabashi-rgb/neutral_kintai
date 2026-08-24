/**
 * generate-dashboard.js
 * dashboard.json → Neutral風 2ペイン（Menu | Detail）HTML
 */

import { monthLabel } from './report-month.js';
import { detectStoreShareDifferences } from './demographics-lib.js';

export function generateDashboardHtml(data) {
  if (data.demographics?.stores) {
    data.demographics.compareFacts = detectStoreShareDifferences(
      (data.stores || []).map(s => ({
        storeId: s.storeId,
        name: s.storeName,
        current: data.demographics.stores[s.storeId]?.current || null,
      }))
    );
  }

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Neutral 経営ダッシュボード — ${monthLabel(data.month)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<style>
  :root {
    --bg0: #eef3f1;
    --bg1: #f7faf8;
    --panel: rgba(255,255,255,.82);
    --ink: #0b1520;
    --ink2: #334155;
    --muted: #64748b;
    --line: rgba(15, 23, 42, .08);
    --teal: #0d9488;
    --teal-deep: #0f766e;
    --teal-soft: rgba(13, 148, 136, .12);
    --sky: #0284c7;
    --amber: #d97706;
    --amber-soft: rgba(217, 119, 6, .12);
    --rose: #e11d48;
    --rose-soft: rgba(225, 29, 72, .1);
    --radius: 18px;
    --shadow: 0 18px 50px rgba(15, 23, 42, .08);
    --font-ui: "Sora", "Noto Sans JP", sans-serif;
    --font-body: "Noto Sans JP", sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0;
    color: var(--ink);
    font-family: var(--font-body);
    background:
      radial-gradient(900px 480px at 8% -10%, #c7f0e6 0%, transparent 55%),
      radial-gradient(700px 420px at 95% 0%, #dbeafe 0%, transparent 50%),
      radial-gradient(600px 400px at 70% 100%, #e2e8f0 0%, transparent 45%),
      linear-gradient(180deg, var(--bg1), var(--bg0));
    overflow: hidden;
  }
  .app {
    height: 100%;
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 14px;
    padding: 14px 16px 16px;
    max-width: 1480px;
    margin: 0 auto;
  }
  .topbar {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 12px 16px; background: rgba(255,255,255,.65); backdrop-filter: blur(16px);
    border: 1px solid var(--line); border-radius: 16px;
    box-shadow: 0 8px 30px rgba(15,23,42,.04); flex-wrap: wrap;
  }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .hamburger {
    display: none;
    width: 40px; height: 40px; padding: 0;
    border: 1px solid var(--line); border-radius: 12px;
    background: #fff; cursor: pointer; flex-shrink: 0;
    flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  }
  .hamburger span {
    display: block; width: 16px; height: 2px; border-radius: 2px;
    background: var(--ink); transition: transform .2s ease, opacity .2s ease;
  }
  body.menu-open .hamburger span:nth-child(1) { transform: translateY(6px) rotate(45deg); }
  body.menu-open .hamburger span:nth-child(2) { opacity: 0; }
  body.menu-open .hamburger span:nth-child(3) { transform: translateY(-6px) rotate(-45deg); }
  .logo {
    width: 38px; height: 38px; border-radius: 12px;
    background: linear-gradient(145deg, #0f766e, #134e4a);
    display: grid; place-items: center; color: #fff;
    font-family: var(--font-ui); font-weight: 700; font-size: 14px; flex-shrink: 0;
  }
  .brand h1 { margin: 0; font-family: var(--font-ui); font-size: 16px; font-weight: 700; letter-spacing: -.02em; }
  .brand .tagline { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
  .brand .current-view {
    display: none; margin: 2px 0 0; font-size: 12px; font-weight: 700; color: var(--teal-deep);
  }
  .menu-close { display: none; }
  .menu-backdrop { display: none; }
  .top-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .month-pill {
    font-family: var(--font-ui); font-size: 12px; font-weight: 600;
    color: var(--teal-deep); background: var(--teal-soft);
    border: 1px solid rgba(13,148,136,.18); padding: 8px 12px; border-radius: 999px;
  }
  .check-pill {
    font-family: var(--font-ui); font-size: 12px; font-weight: 600;
    padding: 8px 12px; border-radius: 999px; border: 1px solid transparent;
  }
  .check-pill.ok {
    color: var(--teal-deep); background: var(--teal-soft);
    border-color: rgba(13,148,136,.18);
  }
  .check-pill.ng {
    color: var(--amber); background: var(--amber-soft);
    border-color: rgba(217,119,6,.25);
  }
  .panes {
    min-height: 0;
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 14px;
  }
  .pane {
    min-height: 0; background: var(--panel); backdrop-filter: blur(18px);
    border: 1px solid rgba(255,255,255,.7); border-radius: var(--radius);
    box-shadow: var(--shadow); display: flex; flex-direction: column; overflow: hidden;
  }
  .pane-head {
    padding: 16px 18px 12px; border-bottom: 1px solid var(--line);
    display: flex; align-items: baseline; justify-content: space-between; gap: 10px;
  }
  .pane-head h2 {
    margin: 0; font-family: var(--font-ui); font-size: 13px; font-weight: 700;
    letter-spacing: .04em; text-transform: uppercase; color: var(--muted);
  }
  .pane-head .hint { font-size: 11px; color: #94a3b8; }
  .pane-body { padding: 12px; overflow: auto; flex: 1; }

  .alerts {
    margin: 0 0 12px; padding: 12px; border-radius: 14px;
    background: linear-gradient(135deg, rgba(13,148,136,.1), rgba(2,132,199,.08));
    border: 1px solid rgba(13,148,136,.15);
  }
  .alerts .label {
    margin: 0 0 8px; font-size: 11px; font-weight: 700;
    letter-spacing: .06em; text-transform: uppercase; color: var(--teal-deep);
  }
  .alert-item {
    padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,.75);
    border: 1px solid transparent; font-size: 12px; line-height: 1.45;
    cursor: pointer; margin-bottom: 6px; color: var(--ink2); width: 100%;
    text-align: left; font-family: inherit;
  }
  .alert-item:last-child { margin-bottom: 0; }
  .alert-item:hover { border-color: rgba(13,148,136,.25); }
  .alert-item strong { color: var(--ink); }

  .menu { display: flex; flex-direction: column; gap: 6px; }
  .menu-btn {
    width: 100%; text-align: left; border: 1px solid var(--line);
    background: #fff; border-radius: 14px; padding: 12px 12px 11px;
    cursor: pointer; font-family: inherit; color: inherit; transition: .15s ease;
  }
  .menu-btn:hover { border-color: rgba(13,148,136,.3); }
  .menu-btn.active {
    border-color: rgba(13,148,136,.45);
    box-shadow: 0 0 0 2px rgba(13,148,136,.12);
    background: linear-gradient(180deg, #fff, #f0fdfa);
  }
  .menu-btn .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .menu-btn .title { font-size: 13px; font-weight: 700; }
  .menu-btn .desc { margin: 5px 0 0; font-size: 11px; color: var(--muted); line-height: 1.45; }
  .badge {
    font-size: 10px; font-weight: 700; padding: 3px 7px; border-radius: 999px;
    background: #f1f5f9; color: var(--muted); white-space: nowrap;
  }
  .badge.ok { background: var(--teal-soft); color: var(--teal-deep); }
  .badge.warn { background: var(--amber-soft); color: var(--amber); }
  .badge.rose { background: var(--rose-soft); color: var(--rose); }
  .badge.info { background: rgba(2,132,199,.12); color: var(--sky); }

  .section-title { margin: 0 0 4px; font-family: var(--font-ui); font-size: 20px; font-weight: 700; }
  .section-sub { margin: 0 0 14px; font-size: 13px; color: var(--muted); line-height: 1.6; }
  .section-label {
    margin: 0 0 6px; font-size: 11px; font-weight: 700;
    letter-spacing: .08em; text-transform: uppercase; color: var(--muted);
  }
  .company-card {
    padding: 16px;
    border-radius: 16px;
    background: linear-gradient(135deg, rgba(13,148,136,.12), rgba(2,132,199,.08));
    border: 1px solid rgba(13,148,136,.16); margin-bottom: 14px;
  }
  .company-card .k { margin: 0; font-size: 12px; font-weight: 700; color: var(--muted); }
  .company-card .v {
    margin: 6px 0 0; font-family: var(--font-ui); font-size: 34px; font-weight: 700; letter-spacing: -.03em;
  }
  .company-card .d { margin: 8px 0 0; font-size: 13px; font-weight: 600; }
  .company-card .note { margin: 10px 0 0; font-size: 12px; color: var(--ink2); line-height: 1.55; }
  .op-hero {
    display: flex; align-items: flex-end; justify-content: space-between; gap: 14px;
    cursor: pointer; border-radius: 12px; margin: 0 -4px; padding: 4px;
  }
  .op-hero:hover, .op-hero.open, .op-hero:focus-visible { outline: none; }
  .op-hero .spark-wrap { display: flex; flex-direction: column; flex-shrink: 0; align-items: flex-end; gap: 2px; padding-bottom: 4px; }
  .up, .good { color: var(--teal-deep); }
  .down, .bad { color: var(--rose); }
  .flat { color: var(--muted); }
  .flags { display: flex; flex-direction: column; gap: 8px; justify-content: center; }
  .flag {
    padding: 10px 12px; border-radius: 12px; background: #fff;
    border: 1px solid var(--line); font-size: 12px; line-height: 1.5;
  }
  .flag strong { display: block; margin-bottom: 2px; }
  .flag.amber { border-color: rgba(217,119,6,.25); background: var(--amber-soft); }
  .flag.rose { border-color: rgba(225,29,72,.2); background: var(--rose-soft); }
  .flag.teal { border-color: rgba(13,148,136,.2); background: var(--teal-soft); }

  .store-grid {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px;
  }
  .store-card {
    background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 12px;
    cursor: pointer; transition: .15s ease; text-align: left; width: 100%;
    font-family: inherit; color: inherit;
  }
  .store-card:hover { border-color: rgba(13,148,136,.35); }
  .store-card h3 {
    margin: 0 0 10px; font-family: var(--font-ui); font-size: 14px; font-weight: 700;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .days { margin: 0 0 8px; font-size: 11px; color: var(--muted); }
  .metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .metric { padding: 8px 9px; border-radius: 10px; background: #f8fafc; }
  .metric.hl { background: var(--teal-soft); }
  .metric .k { margin: 0; font-size: 10px; font-weight: 700; color: var(--muted); }
  .metric .v { margin: 3px 0 0; font-family: var(--font-ui); font-size: 15px; font-weight: 700; }
  .metric .d { margin: 2px 0 0; font-size: 11px; font-weight: 600; }

  .chart-wrap {
    background: #fff; border: 1px solid var(--line); border-radius: 14px;
    padding: 14px; margin-bottom: 10px;
  }
  .chart-wrap .chart-label {
    margin: 0 0 10px; font-size: 11px; font-weight: 700;
    letter-spacing: .06em; text-transform: uppercase; color: var(--muted);
  }
  .chart-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    margin-bottom: 10px; flex-wrap: wrap;
  }
  .chart-head .chart-label { margin: 0; }
  .chart-head .demo-tabs { margin: 0; }
  /* Chart.js は maintainAspectRatio:false のとき親の高さで描く。
     canvas に max-height をかけると描画バッファとズレて棒が間延びする */
  .chart-box { position: relative; height: 210px; }
  .chart-box canvas { display: block; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
  .card .k { margin: 0; font-size: 11px; font-weight: 700; color: var(--muted); }
  .card .v { margin: 6px 0 0; font-family: var(--font-ui); font-size: 22px; font-weight: 700; }
  .card .d { margin: 4px 0 0; font-size: 12px; font-weight: 600; }
  .card-val {
    display: flex; align-items: flex-end; justify-content: space-between; gap: 8px;
  }
  .card-val .pl-spark { flex-shrink: 0; margin-bottom: 3px; }
  .hint-6m {
    margin: 6px 0 0;
    font-size: 10px; font-weight: 700; letter-spacing: .04em;
    color: #94a3b8;
  }
  .nav-go {
    margin: 10px 0 0;
    font-size: 11px; font-weight: 700; color: var(--teal-deep);
  }
  .card.nav-card {
    appearance: none; -webkit-appearance: none;
    cursor: pointer; text-align: left; width: 100%;
    font-family: inherit; color: inherit;
    transition: border-color .15s ease;
  }
  .card.nav-card:hover { border-color: rgba(13,148,136,.35); }
  .card[data-pl-id] {
    cursor: pointer;
    transition: border-color .15s ease, box-shadow .15s ease;
  }
  .card[data-pl-id]:hover, .card[data-pl-id].open {
    border-color: rgba(13,148,136,.45);
    box-shadow: 0 2px 12px rgba(13,148,136,.12);
  }
  .card[data-pl-id]:focus-visible {
    outline: 2px solid var(--teal); outline-offset: 2px;
  }
  .footnote { margin: 10px 0 0; font-size: 12px; color: var(--muted); line-height: 1.55; }

  .trials { display: flex; flex-direction: column; gap: 8px; }
  .trial {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px; border-radius: 12px; background: #fff;
    border: 1px solid var(--line); font-size: 13px; line-height: 1.5;
  }
  .trial .meta { margin-top: 4px; font-size: 11px; color: var(--muted); }
  .trial-form { display: flex; gap: 6px; margin-top: 12px; flex-wrap: wrap; }
  .trial-form input {
    flex: 1; min-width: 180px; border: 1px solid var(--line); border-radius: 10px;
    padding: 9px 11px; font-family: inherit; font-size: 13px;
  }
  .btn {
    border: 0; border-radius: 10px; padding: 9px 12px;
    font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer;
  }
  .btn.primary { background: var(--teal-deep); color: #fff; }
  .btn.ghost { background: #f1f5f9; color: var(--ink2); }
  .btn:disabled { opacity: .5; cursor: wait; }
  .msg { margin-top: 8px; font-size: 12px; color: var(--muted); min-height: 1.2em; }
  .msg.err { color: var(--rose); }
  .msg.ok { color: #059669; }
  .legend {
    margin: 0; padding: 12px; border-radius: 12px;
    background: #f8fafc; border: 1px solid var(--line);
    font-size: 13px; color: var(--ink2); line-height: 1.65;
  }
  .pill {
    font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 999px;
    background: #f1f5f9; color: var(--muted);
  }
  .pill.amber { background: var(--amber-soft); color: var(--amber); }
  .pill.rose { background: var(--rose-soft); color: var(--rose); }
  .pill.teal { background: var(--teal-soft); color: var(--teal-deep); }
  .coming {
    padding: 24px; border-radius: 14px; background: #fff; border: 1px dashed var(--line);
    color: var(--muted); font-size: 13px; line-height: 1.6;
  }
  .demo-controls {
    display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; align-items: center;
  }
  .demo-controls select {
    border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;
    font-family: inherit; font-size: 13px; background: #fff;
  }
  .pyramid-axis {
    margin: 0 0 8px; font-size: 11px; font-weight: 700;
    display: flex; justify-content: space-between;
  }
  .pyramid-axis .male { color: #0284c7; }
  .pyramid-axis .female { color: #db2777; }
  .pyramid-body { height: 240px; position: relative; }
  .pyramid-body.mini { height: 210px; }
  .pyramid-row {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px; margin-bottom: 12px;
  }
  .change-box {
    margin: 10px 0 0; padding: 12px; border-radius: 12px;
    background: var(--teal-soft); border: 1px solid rgba(13,148,136,.2);
  }
  .change-box > p { margin: 0 0 8px; font-size: 12px; font-weight: 700; color: var(--teal-deep); }
  .change-box ul { margin: 0; padding-left: 18px; font-size: 12px; color: var(--ink2); line-height: 1.6; }
  .change-box.compare-facts { margin: 0 0 12px; }
  .change-box.compare-facts ul { padding-left: 18px; }
  .demo-tabs { display: flex; gap: 6px; margin-bottom: 12px; flex-wrap: wrap; }
  .demo-tabs .tab {
    border: 1px solid var(--line); background: #fff; border-radius: 999px;
    padding: 7px 12px; font-family: inherit; font-size: 12px; font-weight: 700;
    color: var(--ink2); cursor: pointer;
  }
  .demo-tabs .tab.active {
    background: var(--teal-soft); border-color: rgba(13,148,136,.35); color: var(--teal-deep);
  }
  .demo-summary {
    background: #fff; border: 1px solid var(--line); border-radius: 14px;
    padding: 12px; margin-bottom: 12px;
  }
  .demo-summary-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .btn.tiny { padding: 6px 10px; font-size: 11px; }
  .age-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .age-chip {
    border: 1px solid var(--line); background: #fff; border-radius: 999px;
    padding: 6px 10px; font-family: inherit; font-size: 12px; font-weight: 700;
    color: var(--ink2); cursor: pointer;
  }
  .age-chip.on {
    background: var(--teal-soft); border-color: rgba(13,148,136,.35); color: var(--teal-deep);
  }
  .pl-list { display: flex; flex-direction: column; gap: 8px; }
  .pl-item {
    display: grid; grid-template-columns: minmax(0,1.15fr) 96px minmax(0,.95fr) auto;
    gap: 10px; align-items: center;
    background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px;
    cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease;
  }
  .pl-item:hover, .pl-item.open, .pl-item:focus-visible {
    border-color: rgba(13,148,136,.4);
    outline: none;
  }
  .pl-item.hl { box-shadow: 0 0 0 2px rgba(13,148,136,.16); }
  .pl-item.lead {
    background: linear-gradient(135deg, rgba(13,148,136,.1), rgba(2,132,199,.06));
    border-color: rgba(13,148,136,.22);
  }
  .pl-item .name { margin: 0; font-size: 14px; font-weight: 700; }
  .pl-item .sheet { margin: 3px 0 0; font-size: 11px; color: var(--muted); }
  .pl-item .spark-wrap { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .pl-item .spark-wrap .spark-cap {
    margin: 0; font-size: 9px; font-weight: 700; letter-spacing: .06em;
    text-transform: uppercase; color: #94a3b8;
  }
  .pl-spark { display: block; }
  .pl-item .amt {
    margin: 0; font-family: var(--font-ui); font-size: 22px; font-weight: 700; text-align: right;
  }
  .pl-item .d { margin: 0; font-size: 12px; font-weight: 600; text-align: right; min-width: 96px; }
  .pl-pop {
    position: fixed; z-index: 80; width: 300px;
    background: #fff; border: 1px solid var(--line); border-radius: 16px;
    box-shadow: 0 22px 60px rgba(15,23,42,.16); padding: 14px;
  }
  .pl-pop.hidden { display: none; }
  .pl-pop .pop-k {
    margin: 0 0 8px; font-size: 11px; font-weight: 700;
    letter-spacing: .06em; text-transform: uppercase; color: var(--muted);
  }
  .pl-pop .pop-rows { display: flex; flex-direction: column; gap: 2px; margin: 0 0 12px; }
  .pl-pop .pop-row {
    display: flex; justify-content: space-between; align-items: center;
    font-size: 12px; color: var(--ink2); padding: 3px 8px; border-radius: 8px;
  }
  .pl-pop .pop-row.now {
    font-weight: 700; color: var(--ink); background: var(--teal-soft);
  }
  .pl-pop .pop-row .v { font-family: var(--font-ui); font-weight: 600; }
  .pl-pop .pop-chart { height: 110px; }

  @media (max-width: 960px) {
    .app { height: 100%; }
    .topbar { position: relative; z-index: 30; }
    .hamburger { display: flex; }
    .brand .tagline { display: none; }
    .brand .current-view { display: block; }
    .panes {
      grid-template-columns: 1fr;
      position: relative;
      overflow: hidden;
    }
    .menu-backdrop {
      display: block;
      position: absolute;
      inset: 0;
      z-index: 10;
      background: rgba(15, 23, 42, .38);
      opacity: 0;
      pointer-events: none;
      transition: opacity .22s ease;
      border-radius: var(--radius);
    }
    body.menu-open .menu-backdrop {
      opacity: 1;
      pointer-events: auto;
    }
    .menu-pane {
      position: absolute;
      top: 0; left: 0; bottom: 0;
      width: min(320px, 88vw);
      z-index: 20;
      transform: translateX(calc(-100% - 20px));
      transition: transform .25s ease;
      max-height: none;
      pointer-events: none;
    }
    body.menu-open .menu-pane {
      transform: translateX(0);
      pointer-events: auto;
    }
    .menu-close {
      display: grid; place-items: center;
      width: 32px; height: 32px; margin-left: auto;
      border: 1px solid var(--line); border-radius: 10px;
      background: #fff; color: var(--ink2); cursor: pointer;
      font-size: 18px; line-height: 1;
    }
    .menu-pane .hint { display: none; }
    .pane-head { align-items: center; }
    .company-card, .store-grid, .grid-2 { grid-template-columns: 1fr; }
    .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .pyramid-row { grid-template-columns: 1fr; }
    .pl-item { grid-template-columns: 1fr auto; }
    .pl-item .spark-wrap { grid-column: 2; grid-row: 1 / span 2; }
    .pl-item .amt { grid-column: 1; }
    .pl-item .d { grid-column: 1; }
    .pl-pop { width: min(300px, calc(100vw - 24px)); }
  }
  /* スマホ幅では線だけ隠す。「6ヶ月」の印は残して、押すと推移が出ると分かるようにする */
  @media (max-width: 560px) {
    .card-val .pl-spark { display: none; }
  }
</style>
</head>
<body>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <button type="button" class="hamburger" id="menuToggle" aria-label="メニューを開く" aria-expanded="false" aria-controls="menuPane">
          <span></span><span></span><span></span>
        </button>
        <div class="logo">N</div>
        <div>
          <h1>Neutral 経営ダッシュボード</h1>
          <p class="tagline">蓄積データを自動で揃え、判断しやすくする</p>
          <p class="current-view" id="currentViewTitle">全社・店舗概観</p>
        </div>
      </div>
      <div class="top-controls">
        <span class="check-pill" id="plPill"></span>
        <span class="check-pill" id="calPill"></span>
        <span class="month-pill" id="monthPill"></span>
      </div>
    </header>

    <main class="panes">
      <div class="menu-backdrop" id="menuBackdrop"></div>
      <section class="pane menu-pane" id="menuPane">
        <div class="pane-head">
          <h2>Menu</h2>
          <span class="hint">選ぶ → 深掘り</span>
          <button type="button" class="menu-close" id="menuClose" aria-label="メニューを閉じる">×</button>
        </div>
        <div class="pane-body">
          <div class="alerts" id="alerts"></div>
          <nav class="menu" id="menu"></nav>
        </div>
      </section>

      <section class="pane detail-pane">
        <div class="pane-head">
          <h2>Detail</h2>
          <span class="hint" id="dataHint">深掘り</span>
        </div>
        <div class="pane-body" id="dataPane"></div>
      </section>
    </main>
  </div>

<script>
const DATA = ${JSON.stringify(data)};

const charts = {};
function killCharts() {
  Object.keys(charts).forEach((k) => { charts[k].destroy(); delete charts[k]; });
  hidePlPop();
}
function makeChart(id, config) {
  const el = document.getElementById(id);
  if (!el) return;
  charts[id] = new Chart(el, config);
}
/** 高さを親で決めるチャート枠。maintainAspectRatio:false と対で使う */
function chartBox(id) {
  return '<div class="chart-box"><canvas id="' + id + '"></canvas></div>';
}
function drawHomeWeekdayChart() {
  const el = document.getElementById('homeWeekdayChart');
  if (!el) return;
  if (charts.homeWeekdayChart) {
    charts.homeWeekdayChart.destroy();
    delete charts.homeWeekdayChart;
  }
  const dowLabels = DATA.stores[0]?.weekdaySales?.current?.map(d => d.label) || ['月','火','水','木','金','土','日'];
  const common = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { labels: { font: { family: 'Noto Sans JP', size: 11 } } } },
    scales: {
      y: { title: { display: true, text: '万円', font: { size: 10 } }, grid: { color: 'rgba(15,23,42,.06)' } },
      x: { grid: { display: false } },
    },
  };
  if (homeWeekdayMode === 'total') {
    const totals = dowLabels.map((_, i) => {
      let sum = 0;
      let any = false;
      DATA.stores.forEach(s => {
        const v = s.weekdaySales?.current?.[i]?.avg;
        if (v != null) { sum += v; any = true; }
      });
      return any ? Math.round(sum / 1000) / 10 : null;
    });
    const nums = totals.filter(v => v != null);
    const min = nums.length ? Math.min.apply(null, nums) : null;
    makeChart('homeWeekdayChart', {
      type: 'bar',
      data: {
        labels: dowLabels,
        datasets: [{
          label: '3店合計',
          data: totals,
          backgroundColor: totals.map(v => v != null && v === min ? 'rgba(13,148,136,.75)' : 'rgba(13,148,136,.35)'),
          borderRadius: 6,
        }],
      },
      options: common,
    });
    return;
  }
  makeChart('homeWeekdayChart', {
    type: 'bar',
    data: {
      labels: dowLabels,
      datasets: DATA.stores.map((s, i) => ({
        label: shortName(s.storeName),
        data: (s.weekdaySales?.current || []).map(d => d.avg == null ? null : Math.round(d.avg / 1000) / 10),
        backgroundColor: ['rgba(13,148,136,.55)', 'rgba(2,132,199,.45)', 'rgba(217,119,6,.45)'][i],
        borderRadius: 6,
      })),
    },
    options: common,
  });
}

function yen(n) {
  if (n == null || Number.isNaN(n)) return '—';
  const abs = Math.abs(Math.round(n));
  const neg = n < 0 ? '-' : '';
  if (abs >= 10000) {
    const man = Math.round(Math.abs(n) / 1000) / 10;
    return neg + '¥' + man.toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '万';
  }
  return neg + '¥' + abs.toLocaleString('ja-JP');
}
function yenExact(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return '¥' + Math.round(n).toLocaleString('ja-JP');
}
function pct(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return (Math.round(n * 10) / 10).toFixed(1) + '%';
}
function deltaText(m) {
  if (m.changePct == null) return '前月比 —';
  const sign = m.changePct > 0 ? '+' : '';
  return '前月比 ' + sign + m.changePct + '%';
}
function dirClass(m) {
  if (m.dir === 'up') return m.invertGood ? 'bad' : 'good';
  if (m.dir === 'down') return m.invertGood ? 'good' : 'bad';
  return 'flat';
}
function plFormatter(item) {
  if (item.format === 'pct') return pct;
  if (item.format === 'yenMan') return yen;
  return yenExact;
}
/** 全社PL科目と店舗KPIを同じ「履歴アイテム」として引けるようにする */
function histItemMap() {
  const map = {};
  (DATA.company?.pl?.items || []).forEach(i => { map[i.id] = i; });
  (DATA.stores || []).forEach(s => {
    (s.metricHistories || []).forEach(i => { map[storeHistId(s.storeId, i.id)] = i; });
  });
  return map;
}
function storeHistId(storeId, metricId) {
  return 'st:' + storeId + ':' + metricId;
}
function sparkTrendColor(values, invertGood) {
  const nums = (values || []).filter(v => v != null && !Number.isNaN(v));
  if (nums.length < 2) return '#94a3b8';
  const first = nums[0];
  const last = nums[nums.length - 1];
  if (last > first) return invertGood ? '#e11d48' : '#0f766e';
  if (last < first) return invertGood ? '#0f766e' : '#e11d48';
  return '#94a3b8';
}
function sparklineSVG(values, invertGood, size) {
  const w = (size && size.w) || 88;
  const h = (size && size.h) || 32;
  const pad = 2.5;
  const list = values || [];
  const nums = list.filter(v => v != null && !Number.isNaN(v));
  if (nums.length < 2) {
    return '<svg class="pl-spark" width="' + w + '" height="' + h + '" aria-hidden="true"></svg>';
  }
  const min = Math.min.apply(null, nums);
  const max = Math.max.apply(null, nums);
  const span = max - min || 1;
  const pts = [];
  list.forEach((v, i) => {
    if (v == null || Number.isNaN(v)) return;
    const x = pad + (i / Math.max(list.length - 1, 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / span) * (h - pad * 2);
    pts.push([x, y]);
  });
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const last = pts[pts.length - 1];
  const first = pts[0];
  const area = d + ' L' + last[0].toFixed(1) + ',' + (h - pad) + ' L' + first[0].toFixed(1) + ',' + (h - pad) + ' Z';
  const color = sparkTrendColor(list, invertGood);
  return '<svg class="pl-spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
    '<path d="' + area + '" fill="' + color + '" opacity=".14"></path>' +
    '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"></path>' +
    '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.3" fill="' + color + '"></circle>' +
    '</svg>';
}
let plPopPinned = null;
let plPopTimer = 0;
let plPopDocBound = false;
function hidePlPop() {
  clearTimeout(plPopTimer);
  plPopPinned = null;
  const pop = document.getElementById('plPopover');
  if (pop) pop.classList.add('hidden');
  if (charts.plPopChart) { charts.plPopChart.destroy(); delete charts.plPopChart; }
  clearPlOpen();
}
function clearPlOpen() {
  document.querySelectorAll('[data-pl-id].open').forEach(el => {
    el.classList.remove('open');
    el.setAttribute('aria-expanded', 'false');
  });
}
function positionPlPop(pop, anchor) {
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth || 300;
  const ph = pop.offsetHeight || 280;
  let left = r.left;
  let top = r.bottom + 8;
  if (left + pw > window.innerWidth - 12) left = window.innerWidth - pw - 12;
  if (left < 12) left = 12;
  if (top + ph > window.innerHeight - 12) top = r.top - ph - 8;
  if (top < 12) top = 12;
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}
function showPlPop(item, anchor) {
  let pop = document.getElementById('plPopover');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'plPopover';
    pop.className = 'pl-pop hidden';
    document.body.appendChild(pop);
  }
  if (charts.plPopChart) { charts.plPopChart.destroy(); delete charts.plPopChart; }
  const hist = item.history || [];
  const formatter = plFormatter(item);
  const rows = hist.map(h => {
    const now = h.month === DATA.month;
    return '<div class="pop-row' + (now ? ' now' : '') + '">' +
      '<span>' + escapeHtml(h.label) + '</span>' +
      '<span class="v">' + (h.value == null ? '—' : formatter(h.value)) + '</span></div>';
  }).join('');
  pop.innerHTML = '<p class="pop-k">' + escapeHtml(item.label) + ' · 6ヶ月</p>' +
    '<div class="pop-rows">' + (rows || '<p class="note">推移データがありません</p>') + '</div>' +
    '<div class="pop-chart"><canvas id="plPopChart"></canvas></div>';
  pop.classList.remove('hidden');
  clearPlOpen();
  anchor.classList.add('open');
  anchor.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => {
    positionPlPop(pop, anchor);
    const labels = hist.map(h => h.label);
    const dataVals = hist.map(h => h.value);
    const color = sparkTrendColor(dataVals, item.invertGood);
    makeChart('plPopChart', {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          data: dataVals,
          borderColor: color,
          backgroundColor: color === '#e11d48' ? 'rgba(225,29,72,.12)' : (color === '#0f766e' ? 'rgba(15,118,110,.12)' : 'rgba(148,163,184,.12)'),
          fill: true,
          tension: .35,
          pointRadius: 3,
          pointBackgroundColor: color,
          borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            ticks: {
              font: { size: 10, family: 'Noto Sans JP' },
              callback: function(v) {
                if (item.format === 'pct') return v + '%';
                const n = Number(v);
                if (Math.abs(n) >= 10000) return (Math.round(n / 1000) / 10) + '万';
                return n.toLocaleString('ja-JP');
              }
            },
            grid: { color: 'rgba(15,23,42,.06)' }
          },
          x: { grid: { display: false }, ticks: { font: { size: 10, family: 'Noto Sans JP' } } }
        }
      }
    });
  });
}
function bindPlHistory() {
  let pop = document.getElementById('plPopover');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'plPopover';
    pop.className = 'pl-pop hidden';
    document.body.appendChild(pop);
  }
  const items = histItemMap();
  const coarse = window.matchMedia('(hover: none)').matches;
  document.querySelectorAll('[data-pl-id]').forEach(el => {
    const item = items[el.dataset.plId];
    if (!item) return;
    el.addEventListener('mouseenter', () => {
      if (coarse) return;
      clearTimeout(plPopTimer);
      plPopTimer = setTimeout(() => {
        if (plPopPinned && plPopPinned !== item.id) return;
        showPlPop(item, el);
      }, 80);
    });
    el.addEventListener('mouseleave', () => {
      if (coarse) return;
      clearTimeout(plPopTimer);
      if (plPopPinned === item.id) return;
      plPopTimer = setTimeout(() => {
        if (plPopPinned) return;
        hidePlPop();
      }, 140);
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (plPopPinned === item.id) {
        hidePlPop();
        return;
      }
      plPopPinned = item.id;
      showPlPop(item, el);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    });
  });
  pop.onmouseenter = () => {
    if (coarse) return;
    clearTimeout(plPopTimer);
  };
  pop.onmouseleave = () => {
    if (coarse) return;
    if (plPopPinned) return;
    hidePlPop();
  };
  if (!plPopDocBound) {
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-pl-id]') || e.target.closest('#plPopover')) return;
      hidePlPop();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hidePlPop();
    });
    window.addEventListener('resize', hidePlPop);
    plPopDocBound = true;
  }
}
/** 店舗詳細のKPIカード。6ヶ月分あればスパークライン＋ホバーで数字を出す */
function storeKpiCardHTML(store, metricId, label, formatter) {
  const m = store.metrics[metricId];
  const hist = (store.metricHistories || []).find(h => h.id === metricId);
  const vals = (hist?.history || []).map(h => h.value);
  const hasHist = vals.filter(v => v != null && !Number.isNaN(v)).length >= 2;
  const attrs = hasHist
    ? ' data-pl-id="' + storeHistId(store.storeId, metricId) + '"' +
      ' tabindex="0" role="button" aria-expanded="false"' +
      ' title="6ヶ月の推移。合わせるかタップすると数字が出ます"'
    : '';
  return '<div class="card' + (m.highlight ? ' hl' : '') + '"' + attrs + '>' +
    '<p class="k">' + label + '</p>' +
    '<div class="card-val"><p class="v">' + formatter(m.current) + '</p>' +
    (hasHist ? sparklineSVG(vals, m.invertGood, { w: 76, h: 28 }) : '') +
    '</div>' +
    '<p class="d ' + dirClass(m) + '">' + deltaText(m) + '</p>' +
    (hasHist ? '<p class="hint-6m">6ヶ月</p>' : '') +
    '</div>';
}
function metricHTML(label, m, formatter) {
  return '<div class="metric ' + (m.highlight ? 'hl' : '') + '">' +
    '<p class="k">' + label + '</p>' +
    '<p class="v">' + formatter(m.current) + '</p>' +
    '<p class="d ' + dirClass(m) + '">' + deltaText(m) + '</p></div>';
}
function storeBadge(s) {
  if (s.flags.some(f => f.type === 'apparent')) return '<span class="pill rose">見かけの悪化</span>';
  if (s.flags.some(f => f.type === 'labor')) return '<span class="pill amber">要確認</span>';
  return '<span class="pill teal">安定</span>';
}
function storeBadgeClass(s) {
  if (s.flags.some(f => f.type === 'apparent')) return 'rose';
  if (s.flags.some(f => f.type === 'labor')) return 'warn';
  return 'ok';
}
function storeBadgeLabel(s) {
  if (s.flags.some(f => f.type === 'apparent')) return '見かけの悪化';
  if (s.flags.some(f => f.type === 'labor')) return '要確認';
  return '安定';
}
function shortName(name) {
  return String(name).replace(/店$/, '');
}
function monthLabelJa(m) {
  const [y, mo] = m.split('-');
  return y + '年' + parseInt(mo, 10) + '月';
}
/** 合っているときは黙る。ズレたときだけ出す */
function calendarNoteHTML(store) {
  const cal = store?.weekdaySales?.calendarCheck || DATA.calendarCheck;
  if (!cal || cal.ok) return '';
  const issues = (cal.issues || []).map(escapeHtml).join(' / ');
  return '<div class="flag amber" style="margin-top:10px"><strong>曜日照合 要確認</strong>' +
    (issues || 'シートの年と集計月が一致していません。年が変わったあと、見出しかファイルを確認してください。') +
    '</div>';
}
function demoShare(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}
function pyramidValues(ageGroups, unit) {
  const total = (ageGroups || []).reduce((s, g) => s + (g.male || 0) + (g.female || 0), 0);
  return (ageGroups || []).map(g => {
    const male = g.male || 0;
    const female = g.female || 0;
    if (unit === 'share') {
      return {
        male: total ? male / total * 100 : 0,
        female: total ? female / total * 100 : 0,
      };
    }
    return { male: male, female: female };
  });
}
function pyramidSharedMax(storeIds, unit) {
  let max = 1;
  storeIds.forEach(id => {
    const ages = DATA.demographics?.stores?.[id]?.current?.ageGroups || [];
    pyramidValues(ages, unit).forEach(v => {
      max = Math.max(max, v.male, v.female);
    });
  });
  if (unit === 'share') return Math.max(8, Math.ceil(max * 1.2));
  return Math.ceil(max * 1.15 / 10) * 10;
}
/** 軸の上限は端数なので、目盛りは丸めた値だけ置く。狭い画面で端の数字が重ならない */
function pyramidTickStep(max) {
  const raw = Math.abs(max) / 2;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 5, 10].map(f => f * pow).find(c => c >= raw) || raw;
}
function makePyramidChart(id, ageGroups, opts) {
  const unit = (opts && opts.unit) || 'count';
  const axisMax = (opts && opts.axisMax) || pyramidSharedMax([currentStore], unit);
  const vals = pyramidValues(ageGroups, unit);
  makeChart(id, {
    type: 'bar',
    data: {
      labels: (ageGroups || []).map(g => g.label),
      datasets: [
        { label: '男性', data: vals.map(v => -v.male), backgroundColor: '#63b3ed', borderRadius: 3, barPercentage: 0.75 },
        { label: '女性', data: vals.map(v => v.female), backgroundColor: '#f687b3', borderRadius: 3, barPercentage: 0.75 },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function(ctx) {
              const abs = Math.abs(ctx.raw);
              if (unit === 'share') return ctx.dataset.label + ': ' + abs.toFixed(1) + '%';
              return ctx.dataset.label + ': ' + Math.round(abs) + '名';
            }
          }
        }
      },
      scales: {
        x: {
          min: -axisMax,
          max: axisMax,
          ticks: {
            callback: function(v) { return unit === 'share' ? Math.abs(v) + '%' : Math.abs(v); },
            font: { family: 'Noto Sans JP', size: 9 },
            stepSize: pyramidTickStep(axisMax),
            includeBounds: false,
            maxTicksLimit: 5
          },
          grid: { color: 'rgba(15,23,42,.06)' }
        },
        y: { ticks: { font: { family: 'Noto Sans JP', size: 10 } }, grid: { display: false } }
      }
    }
  });
}
function demoPtText(now, prev) {
  if (now == null) return '人数ベース';
  if (prev == null) return '人数ベース';
  const d = Math.round((now - prev) * 10) / 10;
  const sign = d > 0 ? '+' : '';
  return '前月比 ' + sign + d + 'pt';
}
function demoCountText(now, prev) {
  if (now == null) return '';
  if (prev == null) return '人数ベース';
  const d = now - prev;
  const sign = d > 0 ? '+' : '';
  return '前月比 ' + sign + d + '名';
}
function parseTrialLayer(text) {
  const ages = DATA.demographics?.ageGroups || ['キッズ', '10代', '20代', '30代', '40代', '50代', '60代', '70代'];
  const found = ages.filter(a => String(text).includes(a));
  if (!found.length) return null;
  const hasF = /女性/.test(text);
  const hasM = /男性/.test(text);
  let gender = 'female';
  if (hasM && !hasF) gender = 'male';
  else if (/男/.test(text) && !/女/.test(text)) gender = 'male';
  else if (hasF || (/女/.test(text) && !/男/.test(text))) gender = 'female';
  return { ages: found, age: found[0], gender };
}
function pickDemoTarget(demo, trials) {
  for (const t of trials || []) {
    const parsed = parseTrialLayer(t.text);
    if (parsed) return parsed;
  }
  if (demo?.topFemale?.label) return { ages: [demo.topFemale.label], age: demo.topFemale.label, gender: 'female' };
  return { ages: ['30代'], age: '30代', gender: 'female' };
}
function pickCompareTarget(trials) {
  for (const t of trials || []) {
    const parsed = parseTrialLayer(t.text);
    if (parsed) return parsed;
  }
  return { ages: ['30代'], age: '30代', gender: 'female' };
}
function targetAges(target) {
  return (target.ages && target.ages.length) ? target.ages : [target.age];
}
function agesLabel(ages) {
  return ages.length ? ages.join('+') : '年代未選択';
}
function ageChipsHTML(id, selectedAges, ageGroups) {
  const selected = new Set(selectedAges);
  return '<div class="age-chips" id="' + id + '">' +
    (ageGroups || []).map(a =>
      '<button type="button" class="age-chip' + (selected.has(a) ? ' on' : '') + '" data-age="' + a + '">' + a + '</button>'
    ).join('') +
    '</div>';
}
function selectedAgesFrom(el) {
  return [...el.querySelectorAll('.age-chip.on')].map(b => b.dataset.age);
}
function monthLayerSum(historyItem, ages, gender) {
  let any = false;
  let sum = 0;
  for (const age of ages) {
    const n = layerCountAt((historyItem.ageGroups || []).find(x => x.label === age), gender);
    if (n == null) continue;
    any = true;
    sum += n;
  }
  return any ? sum : null;
}
function genderLabel(gender) {
  if (gender === 'female') return '女性';
  if (gender === 'male') return '男性';
  return '男女';
}
function genderOptionsHTML(selected) {
  return ['female', 'male', 'both'].map(g =>
    '<option value="' + g + '"' + (selected === g ? ' selected' : '') + '>' + genderLabel(g) + '</option>'
  ).join('');
}
function layerCountAt(group, gender) {
  if (!group) return null;
  if (gender === 'both') {
    if (group.male == null && group.female == null) return null;
    return (group.male || 0) + (group.female || 0);
  }
  return group[gender];
}
function demoTabsHTML(mode) {
  return '<div class="demo-tabs">' +
    '<button type="button" class="tab' + (mode === 'compare' ? ' active' : '') + '" data-demo-tab="compare">3店舗比較</button>' +
    '<button type="button" class="tab' + (mode === 'store' ? ' active' : '') + '" data-demo-tab="store">1店舗深掘り</button>' +
    '</div>';
}
function compareFactsHTML(facts) {
  if (!facts || (!facts.lines?.length && !facts.note)) return '';
  const list = facts.lines?.length
    ? '<div class="change-box compare-facts"><ul>' +
      facts.lines.map(t => '<li>' + escapeHtml(t) + '</li>').join('') +
      '</ul></div>'
    : '';
  const note = facts.note
    ? '<p class="footnote" style="margin:-4px 0 12px">' + escapeHtml(facts.note) + '</p>'
    : '';
  return list + note;
}
function storeDemoSummaryHTML(storeId) {
  const demo = DATA.demographics?.stores?.[storeId];
  const head =
    '<div class="demo-summary-head">' +
    '<p class="section-label" style="margin:0">客層（要約）</p>' +
    '<button type="button" class="btn ghost tiny" data-go="demographics" data-demo-mode="store" data-store="' + storeId + '">詳しく見る</button>' +
    '</div>';
  if (!demo?.current) {
    return '<div class="demo-summary">' + head +
      '<p class="footnote" style="margin:8px 0 0">対象期間に客層データがありません</p></div>';
  }
  const cur = demo.current;
  const malePct = demoShare(cur.maleTotal, cur.total);
  const femalePct = demoShare(cur.femaleTotal, cur.total);
  const change = demo.notableChanges?.[0]
    || (demo.consecutive ? '前月比で目立つ変化なし' : '直前月データなし');
  const monthNote = demo.alignedToDashboardMonth
    ? ''
    : ' · ' + monthLabelJa(cur.month) + '（窓内の最新）';
  const go = ' class="card nav-card" data-go="demographics" data-demo-mode="store" data-store="' + storeId + '"';
  return '<div class="demo-summary">' + head +
    '<div class="grid-2" style="margin-top:10px">' +
    '<button type="button"' + go + '><p class="k">男性</p><p class="v">' + (malePct ?? '—') + '%</p>' +
    '<p class="d flat">' + cur.maleTotal + '名</p><p class="nav-go">見る →</p></button>' +
    '<button type="button"' + go + '><p class="k">女性</p><p class="v">' + (femalePct ?? '—') + '%</p>' +
    '<p class="d flat">' + cur.femaleTotal + '名</p><p class="nav-go">見る →</p></button>' +
    '<button type="button"' + go + '><p class="k">男性最多</p><p class="v">' + escapeHtml(demo.topMale?.label || '—') + '</p>' +
    '<p class="d flat">' + (demo.topMale ? demo.topMale.count + '名' : '') + '</p><p class="nav-go">見る →</p></button>' +
    '<button type="button"' + go + '><p class="k">女性最多</p><p class="v">' + escapeHtml(demo.topFemale?.label || '—') + '</p>' +
    '<p class="d flat">' + (demo.topFemale ? demo.topFemale.count + '名' : '') + '</p><p class="nav-go">見る →</p></button>' +
    '</div>' +
    '<p class="footnote" style="margin:8px 0 0">' + escapeHtml(change) + monthNote + '</p>' +
    '</div>';
}

function monthsSpanLabel(months) {
  if (!months || !months.length) return '';
  const first = parseInt(months[0].split('-')[1], 10);
  const last = parseInt(months[months.length - 1].split('-')[1], 10);
  return months.length === 1 ? first + '月' : first + '〜' + last + '月';
}
function weekdayBaselineOn(s) {
  const wd = s?.weekdaySales || {};
  return wd.peakBasis === 'baseline' && (wd.baselineMonths || []).length > 0;
}
function weekdayBaselineLabel(s) {
  const months = s?.weekdaySales?.baselineMonths || [];
  return weekdayBaselineOn(s) ? '直近' + months.length + 'ヶ月平均' : '当月平均';
}
function weekdayChartTitle(s) {
  return weekdayBaselineOn(s) ? '当月 vs ' + weekdayBaselineLabel(s) : '当月';
}
function weekdayBaselineNoteHTML(s) {
  const wd = s?.weekdaySales || {};
  const notes = [];
  const skipped = wd.baselineSkipped || [];
  if (skipped.length) {
    notes.push('平均に入れなかった月: ' + skipped.map(m => monthLabelJa(m)).join(' / ') +
      '（日次シートの見出し年月が合わない、または売上の入力がない月は外します）');
  }
  const thin = (wd.baseline || []).filter(d => d.thin);
  if (thin.length) {
    const minDays = wd.baselineMinDays || 3;
    notes.push(thin.map(d => d.label + '曜（' + d.count + '日）').join(' / ') +
      'は営業が' + minDays + '日未満のため、平均を出していません。');
  }
  if (!notes.length) return '';
  return notes.map(n => '<p class="footnote">' + n + '</p>').join('');
}
function weekdayCardsHTML(s) {
  const wd = s.weekdaySales || {};
  const peak = wd.peak;
  const trough = wd.trough;
  if (!peak || !trough) return '';
  const months = wd.baselineMonths || [];
  const basis = weekdayBaselineOn(s)
    ? '直近' + months.length + 'ヶ月（' + monthsSpanLabel(months) + '）をまとめた平均'
    : '当月の平均（まとめる月のデータがありません）';
  const peakDays = peak.count != null ? peak.count + '日分' : '';
  const troughDays = trough.count != null ? trough.count + '日分' : '';
  return '<p class="section-sub" style="margin-bottom:6px">強い曜日・弱い曜日は' + basis + 'で見ています。</p>' +
    '<div class="grid-2" style="margin-bottom:12px">' +
    '<div class="card"><p class="k">一番強い曜日</p><p class="v">' + peak.label + '曜</p>' +
    '<p class="d good">平均 ' + yenExact(peak.avg) + (peakDays ? ' · ' + peakDays : '') + '</p></div>' +
    '<div class="card"><p class="k">一番弱い曜日</p><p class="v">' + trough.label + '曜</p>' +
    '<p class="d">平均 ' + yenExact(trough.avg) + (troughDays ? ' · ' + troughDays : '') + '</p></div>' +
    '</div>';
}

let currentView = 'home';
let currentStore = DATA.stores[0]?.storeId || 'fujimidai';
let demoMode = 'compare';
let pyramidUnit = 'share';
let homeWeekdayMode = 'stores';
const STORE_COLORS = ['#0d9488', '#0284c7', '#d97706'];

function renderMenu() {
  const alerts = document.getElementById('alerts');
  const activeTrials = (DATA.trials || []).filter(t => t.status === 'active');
  if (activeTrials.length) {
    alerts.style.display = '';
    alerts.innerHTML = '<p class="label">注目</p>' +
      '<button type="button" class="alert-item" data-go="trials"><strong>実行中の試作</strong> · ' +
      activeTrials.length + '件</button>';
  } else {
    alerts.innerHTML = '';
    alerts.style.display = 'none';
  }

  const menu = document.getElementById('menu');
  let html = '';
  html += '<button type="button" class="menu-btn" data-view="home">' +
    '<div class="row"><span class="title">全社・店舗概観</span></div>' +
    '<p class="desc">営業利益 → 店舗の稼ぐ力</p></button>';
  html += '<button type="button" class="menu-btn" data-view="companyPl">' +
    '<div class="row"><span class="title">全社の中身</span></div>' +
    '<p class="desc">売上→人件費→固定費→消耗品→厚生→交際</p></button>';

  DATA.stores.forEach(s => {
    html += '<button type="button" class="menu-btn" data-view="store" data-store="' + s.storeId + '">' +
      '<div class="row"><span class="title">' + shortName(s.storeName) + '</span>' +
      '<span class="badge ' + storeBadgeClass(s) + '">' + storeBadgeLabel(s) + '</span></div>' +
      '<p class="desc">' + (s.flags[0]?.message?.slice(0, 28) || '稼ぐ力指標を確認') + '</p></button>';
  });

  html += '<button type="button" class="menu-btn" data-view="demographics">' +
    '<div class="row"><span class="title">客層</span><span class="badge info">比較</span></div>' +
    '<p class="desc">3店舗並べ比較 ＋ 1店舗深掘り</p></button>';
  html += '<button type="button" class="menu-btn" data-view="trials">' +
    '<div class="row"><span class="title">実行中の試作</span><span class="badge">' + activeTrials.length + '件</span></div>' +
    '<p class="desc">忘れないための1行メモ</p></button>';
  html += '<button type="button" class="menu-btn" data-view="rules">' +
    '<div class="row"><span class="title">基本3ルール</span></div>' +
    '<p class="desc">前月比・見かけの悪化・人件費率↓</p></button>';

  menu.innerHTML = html;
  setActiveMenu();
}

function setActiveMenu() {
  document.querySelectorAll('#menu .menu-btn').forEach(btn => {
    const match = btn.dataset.view === currentView &&
      (!btn.dataset.store || btn.dataset.store === currentStore);
    btn.classList.toggle('active', match);
  });
}

function viewTitle() {
  if (currentView === 'store') {
    const s = DATA.stores.find(x => x.storeId === currentStore);
    return s ? shortName(s.storeName) : '店舗';
  }
  const titles = {
    home: '全社・店舗概観',
    companyPl: '全社の中身',
    demographics: '客層',
    trials: '実行中の試作',
    rules: '基本3ルール',
  };
  return titles[currentView] || (views[currentView] && views[currentView].hint) || '';
}

function isMobileNav() {
  return window.matchMedia('(max-width: 960px)').matches;
}

function setMenuOpen(open) {
  document.body.classList.toggle('menu-open', open);
  const toggle = document.getElementById('menuToggle');
  const pane = document.getElementById('menuPane');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  const hide = isMobileNav() && !open;
  pane.setAttribute('aria-hidden', String(hide));
  pane.toggleAttribute('inert', hide);
}

function closeMenu() {
  setMenuOpen(false);
}

function selectView(view, storeId, opts) {
  currentView = view;
  if (storeId) currentStore = storeId;
  if (view === 'demographics') {
    if (opts?.demoMode) demoMode = opts.demoMode;
    else if (!storeId) demoMode = 'compare';
  }
  setActiveMenu();
  renderDetail();
  if (isMobileNav()) closeMenu();
}

const views = {
  home: {
    hint: '全社・店舗概観',
    render() {
      const c = DATA.company.operatingProfit;
      const opItem = (DATA.company.pl?.items || []).find(i => i.id === 'operatingProfit');
      const opHist = (opItem?.history || []).map(h => h.value);

      return '<p class="section-label">全社</p>' +
        '<div class="company-card">' +
        '<div class="op-hero" data-pl-id="operatingProfit" tabindex="0" role="button" aria-expanded="false"' +
        ' title="6ヶ月の推移。合わせるかタップすると数字が出ます">' +
        '<div><p class="k">営業利益（全社）</p>' +
        '<p class="v">' + yen(c.current) + '</p>' +
        '<p class="d ' + dirClass(c) + '">' + deltaText(c) + '</p></div>' +
        '<div class="spark-wrap">' + sparklineSVG(opHist, false, { w: 128, h: 44 }) +
        '<p class="spark-cap">6ヶ月</p></div></div>' +
        '<button type="button" class="btn ghost tiny" style="margin-top:10px" data-go="companyPl">全社の中身を見る</button>' +
        '</div>' +
        '<p class="section-label" style="margin-bottom:10px">店舗の稼ぐ力</p>' +
        '<div class="store-grid" id="homeStores"></div>' +
        '<div class="chart-wrap"><p class="chart-label">店舗別・売上推移（6ヶ月）</p>' + chartBox('homeChart') + '</div>' +
        '<div class="chart-wrap">' +
        '<div class="chart-head">' +
        '<p class="chart-label" id="homeWeekdayLabel">' + (homeWeekdayMode === 'total' ? '曜日別・3店合計（当月）' : '曜日別・平均売上（当月）') + '</p>' +
        '<div class="demo-tabs" id="homeWeekdaySeg">' +
        '<button type="button" class="tab' + (homeWeekdayMode === 'stores' ? ' active' : '') + '" data-weekday-mode="stores">店舗別</button>' +
        '<button type="button" class="tab' + (homeWeekdayMode === 'total' ? ' active' : '') + '" data-weekday-mode="total">合計</button>' +
        '</div></div>' +
        chartBox('homeWeekdayChart') + '</div>' +
        '<p class="footnote">営業日＝日次売上表で現金・PayPay・square・人数のいずれかに入力がある日。曜日別はN列（施術＋商品）の営業日平均。合計は3店の平均日売上を足したもの。</p>' +
        calendarNoteHTML();
    },
    after() { // home after
      const grid = document.getElementById('homeStores');
      grid.innerHTML = DATA.stores.map(s =>
        '<button type="button" class="store-card" data-go-store="' + s.storeId + '">' +
        '<h3><span>' + shortName(s.storeName) + '</span>' + storeBadge(s) + '</h3>' +
        '<p class="days">営業日数 ' + (s.operatingDays.current ?? '—') + '日</p>' +
        '<div class="metrics">' +
        metricHTML('売上合計', s.metrics.sales, yen) +
        metricHTML('日売上', s.metrics.dailySales, yenExact) +
        metricHTML('時間売上', s.metrics.salesPerHour, yenExact) +
        metricHTML('人件費率', s.metrics.laborRate, pct) +
        metricHTML('労働生産性', s.metrics.laborProductivity, yenExact) +
        metricHTML('営業利益', s.metrics.operatingProfit, yen) +
        '</div>' +
        '<p class="nav-go">' + shortName(s.storeName) + 'を見る →</p></button>'
      ).join('');

      const labels = DATA.stores[0]?.salesHistory?.map(h => h.label) || [];
      makeChart('homeChart', {
        type: 'line',
        data: {
          labels,
          datasets: DATA.stores.map((s, i) => ({
            label: shortName(s.storeName),
            data: (s.salesHistory || []).map(h => h.sales == null ? null : Math.round(h.sales / 10000)),
            borderColor: ['#0d9488', '#0284c7', '#d97706'][i],
            tension: 0.35,
            pointRadius: 3,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { font: { family: 'Noto Sans JP', size: 11 } } } },
          scales: {
            y: { title: { display: true, text: '万円', font: { size: 10 } }, grid: { color: 'rgba(15,23,42,.06)' } },
            x: { grid: { display: false } },
          },
        },
      });

      drawHomeWeekdayChart();
      document.getElementById('homeWeekdaySeg')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-weekday-mode]');
        if (!btn) return;
        homeWeekdayMode = btn.dataset.weekdayMode;
        document.querySelectorAll('#homeWeekdaySeg .tab').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        const label = document.getElementById('homeWeekdayLabel');
        if (label) {
          label.textContent = homeWeekdayMode === 'total' ? '曜日別・3店合計（当月）' : '曜日別・平均売上（当月）';
        }
        drawHomeWeekdayChart();
      });
      bindPlHistory();
    },
  },

  companyPl: {
    hint: '全社の中身 · 経営者',
    render() {
      const pl = DATA.company?.pl;
      const items = pl?.items || [];
      const check = pl?.check;
      const checkHtml = (check && !check.ok)
        ? '<div class="flag amber" style="margin-bottom:12px"><strong>科目照合 要確認</strong>' +
          (check.issues || []).map(escapeHtml).join(' / ') + '</div>'
        : '';
      const list = items.length
        ? items.map(item => {
            const formatter = plFormatter(item);
            const miss = !item.ok || item.current == null;
            const histVals = (item.history || []).map(h => h.value);
            const lead = item.id === 'operatingProfit' ? ' lead' : '';
            // シート上の科目名は、表示名と違うときだけ添える
            const sheetParts = [];
            if (item.sheetLabel && item.sheetLabel !== item.label) sheetParts.push(escapeHtml(item.sheetLabel));
            if (!item.ok) sheetParts.push('未取得');
            return '<div class="pl-item' + (item.highlight ? ' hl' : '') + lead +
              '" data-pl-id="' + escapeHtml(item.id) + '" tabindex="0" role="button" aria-expanded="false"' +
              ' title="6ヶ月の推移。合わせるかタップすると数字が出ます">' +
              '<div><p class="name">' + escapeHtml(item.label) + '</p>' +
              (sheetParts.length ? '<p class="sheet">' + sheetParts.join(' · ') + '</p>' : '') +
              '</div>' +
              '<div class="spark-wrap">' + sparklineSVG(histVals, item.invertGood) +
              '<p class="spark-cap">6ヶ月</p></div>' +
              '<p class="amt">' + (miss ? '—' : formatter(item.current)) + '</p>' +
              '<p class="d ' + (miss ? 'flat' : dirClass(item)) + '">' + (miss ? (item.issues || []).join(' / ') : deltaText(item)) + '</p>' +
              '</div>';
          }).join('')
        : '<div class="coming">全社の抜粋データがありません。再取得してください。</div>';
      return '<p class="section-label">経営者</p>' +
        '<h3 class="section-title">全社の中身</h3>' +
        '<p class="section-sub">行に合わせるかタップすると、6ヶ月の数字と推移が出ます。</p>' +
        checkHtml +
        '<div class="pl-list">' + list + '</div>' +
        '<p class="footnote">全社シートを科目名で読んでいます。±' + DATA.rules.highlightPct + '% 以上は枠を強調。線の色は6ヶ月の方向（人件費などは下がると緑）。</p>';
    },
    after() { bindPlHistory(); },
  },

  store: {
    hint: '店舗の稼ぐ力',
    render() {
      const s = DATA.stores.find(x => x.storeId === currentStore);
      if (!s) return '<p>店舗データがありません</p>';
      let flags = '';
      s.flags.forEach(f => {
        flags += '<div class="flag ' + (f.type === 'apparent' ? 'rose' : 'amber') + '" style="margin-bottom:12px">' +
          '<strong>' + f.label + '</strong> ' + f.message + '</div>';
      });
      return '<p class="section-label">店舗深掘り</p>' +
        '<h3 class="section-title">' + s.storeName + '</h3>' +
        '<p class="section-sub">営業日数 ' + (s.operatingDays.current ?? '—') + '日（前月 ' + (s.operatingDays.prev ?? '—') + '日）</p>' +
        '<div class="grid-3" style="margin-bottom:12px">' +
        storeKpiCardHTML(s, 'sales', '売上合計', yen) +
        storeKpiCardHTML(s, 'dailySales', '日売上', yenExact) +
        storeKpiCardHTML(s, 'salesPerHour', '時間売上', yenExact) +
        storeKpiCardHTML(s, 'laborRate', '人件費率', pct) +
        storeKpiCardHTML(s, 'laborProductivity', '労働生産性', yenExact) +
        storeKpiCardHTML(s, 'operatingProfit', '営業利益', yen) +
        '</div>' + flags +
        storeDemoSummaryHTML(s.storeId) +
        weekdayCardsHTML(s) +
        '<div class="chart-wrap"><p class="chart-label">曜日別・平均売上（' + weekdayChartTitle(s) + '）</p>' + chartBox('weekdayChart') + '</div>' +
        '<p class="footnote">6ヶ月の推移は各KPIカードに合わせる（タップする）と数字で出ます。曜日別は日次表N列（施術＋商品）の営業日平均。各曜日は月に4〜5回なので単月はブレます。' +
        (weekdayBaselineOn(s)
          ? 'だから比べる相手は' + weekdayBaselineLabel(s) + 'にしています。'
          : 'まとめる月のデータがまだないため、当月だけ出しています。') + '</p>' +
        weekdayBaselineNoteHTML(s) +
        calendarNoteHTML(s);
    },
    after() {
      const s = DATA.stores.find(x => x.storeId === currentStore);
      if (!s) return;
      const wd = s.weekdaySales || {};
      const cur = wd.current || [];
      const base = wd.baseline || [];
      const curLabel = monthLabelJa(DATA.month).split('年').pop();
      const datasets = [{
        label: curLabel,
        data: cur.map(d => d.avg == null ? null : Math.round(d.avg / 1000) / 10),
        backgroundColor: cur.map(d =>
          wd.peak && d.label === wd.peak.label ? 'rgba(13,148,136,.7)' : 'rgba(13,148,136,.35)'
        ),
        borderRadius: 8,
      }];
      if (weekdayBaselineOn(s)) {
        datasets.push({
          label: weekdayBaselineLabel(s),
          data: base.map(d => d.avg == null ? null : Math.round(d.avg / 1000) / 10),
          backgroundColor: 'rgba(100,116,139,.22)',
          borderRadius: 8,
        });
      }
      makeChart('weekdayChart', {
        type: 'bar',
        data: {
          labels: cur.map(d => d.label),
          datasets: datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { font: { family: 'Noto Sans JP', size: 11 } } } },
          scales: {
            y: { title: { display: true, text: '万円', font: { size: 10 } }, grid: { color: 'rgba(15,23,42,.06)' } },
            x: { grid: { display: false } },
          },
        },
      });
      bindPlHistory();
    },
  },

  demographics: {
    hint: '客層',
    render() {
      return demoMode === 'compare' ? this.renderCompare() : this.renderStore();
    },
    renderCompare() {
      const pack = DATA.demographics || {};
      const trials = (DATA.trials || []).filter(t => t.status === 'active');
      const target = pickCompareTarget(trials);
      const selected = targetAges(target);
      const trialPills = trials.length
        ? trials.map(t => '<span class="pill teal">' + escapeHtml(t.text) + '</span>').join('')
        : '<span class="pill">実行中の試作なし</span>';

      const cards = DATA.stores.map(s => {
        const demo = pack.stores?.[s.storeId];
        if (!demo?.current) {
          return '<button type="button" class="store-card" data-go="demographics" data-demo-mode="store" data-store="' + s.storeId + '">' +
            '<h3><span>' + escapeHtml(shortName(s.storeName)) + '</span></h3>' +
            '<p class="days">客層データなし</p>' +
            '<p class="nav-go">客層を見る →</p></button>';
        }
        const cur = demo.current;
        const malePct = demoShare(cur.maleTotal, cur.total);
        const femalePct = demoShare(cur.femaleTotal, cur.total);
        const change = demo.notableChanges?.[0] || (demo.consecutive ? '目立つ変化なし' : '直前月なし');
        const monthNote = demo.alignedToDashboardMonth ? monthLabelJa(cur.month) : monthLabelJa(cur.month) + '（最新）';
        return '<button type="button" class="store-card" data-go="demographics" data-demo-mode="store" data-store="' + s.storeId + '">' +
          '<h3><span>' + escapeHtml(shortName(s.storeName)) + '</span><span class="pill">' + monthNote + '</span></h3>' +
          '<div class="metrics">' +
          '<div class="metric"><p class="k">男性</p><p class="v">' + (malePct ?? '—') + '%</p><p class="d flat">' + cur.maleTotal + '名</p></div>' +
          '<div class="metric"><p class="k">女性</p><p class="v">' + (femalePct ?? '—') + '%</p><p class="d flat">' + cur.femaleTotal + '名</p></div>' +
          '<div class="metric"><p class="k">男性最多</p><p class="v">' + escapeHtml(demo.topMale?.label || '—') + '</p><p class="d flat">' + (demo.topMale ? demo.topMale.count + '名' : '') + '</p></div>' +
          '<div class="metric"><p class="k">女性最多</p><p class="v">' + escapeHtml(demo.topFemale?.label || '—') + '</p><p class="d flat">' + (demo.topFemale ? demo.topFemale.count + '名' : '') + '</p></div>' +
          '</div>' +
          '<p class="days" style="margin-top:8px">' + escapeHtml(change) + '</p>' +
          '<p class="nav-go">客層を見る →</p></button>';
      }).join('');

      return '<p class="section-label">客層</p>' +
        '<h3 class="section-title">3店舗を並べて見る</h3>' +
        demoTabsHTML('compare') +
        '<div class="demo-controls">' + trialPills +
        '<div class="demo-tabs" style="margin:0" id="pyramidUnitSeg">' +
        '<button type="button" class="tab' + (pyramidUnit === 'share' ? ' active' : '') + '" data-pyramid-unit="share">構成比</button>' +
        '<button type="button" class="tab' + (pyramidUnit === 'count' ? ' active' : '') + '" data-pyramid-unit="count">人数</button>' +
        '</div></div>' +
        '<div class="pyramid-row">' + DATA.stores.map(s => {
          const demo = pack.stores?.[s.storeId];
          if (!demo?.current) {
            return '<div class="chart-wrap pyramid"><p class="chart-label">' + escapeHtml(shortName(s.storeName)) + '</p>' +
              '<p class="footnote">客層データなし</p></div>';
          }
          const monthNote = demo.alignedToDashboardMonth
            ? monthLabelJa(demo.current.month)
            : monthLabelJa(demo.current.month) + '（最新）';
          return '<div class="chart-wrap pyramid" style="margin:0">' +
            '<p class="chart-label">' + escapeHtml(shortName(s.storeName)) + '</p>' +
            '<div class="pyramid-axis"><span class="male">← 男性</span><span class="female">女性 →</span></div>' +
            '<div class="pyramid-body mini"><canvas id="comparePyramid_' + s.storeId + '"></canvas></div>' +
            '<p class="footnote" style="margin-top:8px">' + monthNote + ' · ' + demo.current.total + '名</p></div>';
        }).join('') + '</div>' +
        compareFactsHTML(pack.compareFacts) +
        '<div class="store-grid">' + cards + '</div>' +
        '<div class="chart-wrap">' +
        '<p class="chart-label" id="compareTrendLabel">' + agesLabel(selected) + genderLabel(target.gender) + ' · 店舗別6ヶ月</p>' +
        '<div class="demo-controls" style="margin-bottom:8px;align-items:flex-start">' +
        ageChipsHTML('compareAgeChips', selected, pack.ageGroups) +
        '<select id="compareGenderSelect">' + genderOptionsHTML(target.gender) + '</select></div>' +
        chartBox('compareTrendChart') + '</div>' +
        '<p class="footnote">ピラミッドの軸は3店で同じ。構成比は各店の合計に対する割合。年代は複数選べます（例：キッズ＋10代）。カードを押すと1店舗深掘りへ。</p>';
    },
    renderStore() {
      const pack = DATA.demographics || {};
      const demo = pack.stores?.[currentStore];
      const store = DATA.stores.find(x => x.storeId === currentStore);
      const storeName = store ? shortName(store.storeName) : '';
      const trials = (DATA.trials || []).filter(t => t.status === 'active');
      const target = pickDemoTarget(demo, trials);
      const selected = targetAges(target);
      const storeOpts = DATA.stores.map(s =>
        '<option value="' + s.storeId + '"' + (s.storeId === currentStore ? ' selected' : '') + '>' +
        escapeHtml(shortName(s.storeName)) + '</option>'
      ).join('');
      const trialPills = trials.length
        ? trials.map(t => '<span class="pill teal">' + escapeHtml(t.text) + '</span>').join('')
        : '<span class="pill">実行中の試作なし</span>';

      const head =
        '<p class="section-label">客層</p>' +
        '<h3 class="section-title">' + escapeHtml(storeName) + 'の客層</h3>' +
        demoTabsHTML('store') +
        '<div class="demo-controls">' +
        '<select id="demoStoreSelect">' + storeOpts + '</select>' +
        trialPills +
        '</div>';

      if (!demo?.current) {
        return head +
          '<div class="coming">この店舗の対象6ヶ月に客層データがありません。客層データ入力アプリで入れてから、ダッシュボードを再取得してください。</div>';
      }

      const cur = demo.current;
      const prev = demo.previous;
      const malePct = demoShare(cur.maleTotal, cur.total);
      const femalePct = demoShare(cur.femaleTotal, cur.total);
      const prevMalePct = prev ? demoShare(prev.maleTotal, prev.total) : null;
      const prevFemalePct = prev ? demoShare(prev.femaleTotal, prev.total) : null;
      const monthNote = demo.alignedToDashboardMonth
        ? monthLabelJa(cur.month)
        : monthLabelJa(cur.month) + '（ダッシュボード月は未入力のため、窓内の最新月）';

      const changes = demo.notableChanges?.length
        ? '<div class="change-box"><p>前月比で目立った変化</p><ul>' +
          demo.notableChanges.map(t => '<li>' + escapeHtml(t) + '</li>').join('') +
          '</ul></div>'
        : '';

      return head +
        '<p class="footnote" style="margin-top:0">' + monthNote +
        (demo.consecutive ? ' · 前月と比較中' : ' · 直前月データなし（変化検出なし）') + '</p>' +
        '<div class="grid-2" style="margin-bottom:12px;grid-template-columns:repeat(3,1fr)">' +
        '<div class="card"><p class="k">男性</p><p class="v">' + (malePct ?? '—') + '%</p>' +
        '<p class="d flat">' + cur.maleTotal + '名 · ' + demoPtText(malePct, prevMalePct) + '</p></div>' +
        '<div class="card"><p class="k">女性</p><p class="v">' + (femalePct ?? '—') + '%</p>' +
        '<p class="d flat">' + cur.femaleTotal + '名 · ' + demoPtText(femalePct, prevFemalePct) + '</p></div>' +
        '<div class="card"><p class="k">合計</p><p class="v">' + cur.total + '</p>' +
        '<p class="d flat">名 · ' + demoCountText(cur.total, prev ? prev.total : null) + '</p></div>' +
        '</div>' +
        '<div class="grid-2" style="margin-bottom:12px">' +
        '<div class="card"><p class="k">男性最多</p><p class="v">' + escapeHtml(demo.topMale?.label || '—') + '</p>' +
        '<p class="d flat">' + (demo.topMale ? demo.topMale.count + '名' : '') + '</p></div>' +
        '<div class="card"><p class="k">女性最多</p><p class="v">' + escapeHtml(demo.topFemale?.label || '—') + '</p>' +
        '<p class="d flat">' + (demo.topFemale ? demo.topFemale.count + '名' : '') + '</p></div>' +
        '</div>' +
        '<div class="grid-2">' +
        '<div class="chart-wrap pyramid" style="margin:0">' +
        '<p class="chart-label">当月の年代ピラミッド</p>' +
        '<div class="pyramid-axis"><span class="male">← 男性</span><span class="female">女性 →</span></div>' +
        '<div class="pyramid-body"><canvas id="pyramidChart"></canvas></div></div>' +
        '<div class="chart-wrap" style="margin:0">' +
        '<p class="chart-label" id="trendChartLabel">' + agesLabel(selected) + genderLabel(target.gender) + ' · 6ヶ月推移</p>' +
        '<div class="demo-controls" style="margin-bottom:8px;align-items:flex-start">' +
        ageChipsHTML('demoAgeChips', selected, pack.ageGroups) +
        '<select id="demoGenderSelect">' + genderOptionsHTML(target.gender) + '</select></div>' +
        chartBox('trendChart') + '</div>' +
        '</div>' +
        changes +
        '<p class="footnote">年代は複数選べます（例：キッズ＋10代）。欠月はグラフを途切れさせます。試作メモから初期選択します。</p>';
    },
    after() {
      document.querySelectorAll('[data-demo-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          demoMode = btn.dataset.demoTab;
          renderDetail();
        });
      });
      if (demoMode === 'compare') this.afterCompare();
      else this.afterStore();
    },
    afterCompare() {
      const chips = document.getElementById('compareAgeChips');
      const genderSel = document.getElementById('compareGenderSelect');
      const labelEl = document.getElementById('compareTrendLabel');
      const labels = DATA.demographics?.months?.map(m => parseInt(m.split('-')[1], 10) + '月')
        || DATA.stores[0] && DATA.demographics?.stores?.[DATA.stores[0].storeId]?.history?.map(h => h.label)
        || [];
      function drawPyramids() {
        const ids = DATA.stores.map(s => s.storeId);
        const axisMax = pyramidSharedMax(ids, pyramidUnit);
        DATA.stores.forEach(s => {
          const canvasId = 'comparePyramid_' + s.storeId;
          if (charts[canvasId]) { charts[canvasId].destroy(); delete charts[canvasId]; }
          const ages = DATA.demographics?.stores?.[s.storeId]?.current?.ageGroups;
          if (!ages || !document.getElementById(canvasId)) return;
          makePyramidChart(canvasId, ages, { unit: pyramidUnit, axisMax: axisMax });
        });
      }
      document.querySelectorAll('[data-pyramid-unit]').forEach(btn => {
        btn.addEventListener('click', () => {
          pyramidUnit = btn.dataset.pyramidUnit;
          document.querySelectorAll('[data-pyramid-unit]').forEach(b => {
            b.classList.toggle('active', b.dataset.pyramidUnit === pyramidUnit);
          });
          drawPyramids();
        });
      });
      drawPyramids();
      function layerCount(storeId, ages, gender) {
        const hist = DATA.demographics?.stores?.[storeId]?.history || [];
        return hist.map(h => monthLayerSum(h, ages, gender));
      }
      function drawCompare() {
        const ages = selectedAgesFrom(chips);
        const gender = genderSel.value;
        if (labelEl) labelEl.textContent = agesLabel(ages) + genderLabel(gender) + ' · 店舗別6ヶ月';
        if (charts.compareTrendChart) { charts.compareTrendChart.destroy(); delete charts.compareTrendChart; }
        makeChart('compareTrendChart', {
          type: 'line',
          data: {
            labels,
            datasets: DATA.stores.map((s, i) => ({
              label: shortName(s.storeName),
              data: layerCount(s.storeId, ages, gender),
              borderColor: STORE_COLORS[i],
              tension: 0.35,
              pointRadius: 3,
              spanGaps: false,
            })),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { font: { family: 'Noto Sans JP', size: 11 } } } },
            scales: {
              y: { beginAtZero: true, title: { display: true, text: '人', font: { size: 10 } }, grid: { color: 'rgba(15,23,42,.06)' } },
              x: { grid: { display: false } },
            },
          },
        });
      }
      chips?.addEventListener('click', (e) => {
        const btn = e.target.closest('.age-chip');
        if (!btn) return;
        const on = btn.classList.contains('on');
        if (on && selectedAgesFrom(chips).length === 1) return;
        btn.classList.toggle('on');
        drawCompare();
      });
      genderSel?.addEventListener('change', drawCompare);
      if (chips && genderSel) drawCompare();
    },
    afterStore() {
      const demo = DATA.demographics?.stores?.[currentStore];
      const select = document.getElementById('demoStoreSelect');
      if (select) {
        select.value = currentStore;
        select.addEventListener('change', () => {
          currentStore = select.value;
          setActiveMenu();
          renderDetail();
        });
      }
      if (!demo?.current) return;

      const ages = demo.current.ageGroups;
      const axisMax = pyramidSharedMax([currentStore], 'count');
      makePyramidChart('pyramidChart', ages, { unit: 'count', axisMax: axisMax });

      const chips = document.getElementById('demoAgeChips');
      const genderSel = document.getElementById('demoGenderSelect');
      const labelEl = document.getElementById('trendChartLabel');
      function drawTrend() {
        const ages = selectedAgesFrom(chips);
        const gender = genderSel.value;
        if (labelEl) labelEl.textContent = agesLabel(ages) + genderLabel(gender) + ' · 6ヶ月推移';
        if (charts.trendChart) { charts.trendChart.destroy(); delete charts.trendChart; }
        const color = gender === 'female' ? '#db2777' : gender === 'male' ? '#0284c7' : '#0d9488';
        const fill = gender === 'female' ? 'rgba(219,39,121,.12)' : gender === 'male' ? 'rgba(2,132,199,.12)' : 'rgba(13,148,136,.12)';
        makeChart('trendChart', {
          type: 'line',
          data: {
            labels: demo.history.map(h => h.label),
            datasets: [{
              data: demo.history.map(h => monthLayerSum(h, ages, gender)),
              borderColor: color,
              backgroundColor: fill,
              fill: true,
              tension: 0.35,
              pointRadius: 4,
              spanGaps: false,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false } },
              y: { beginAtZero: true, grid: { color: 'rgba(15,23,42,.06)' }, ticks: { callback: (v) => v + '人' } },
            },
          },
        });
      }
      chips?.addEventListener('click', (e) => {
        const btn = e.target.closest('.age-chip');
        if (!btn) return;
        const on = btn.classList.contains('on');
        if (on && selectedAgesFrom(chips).length === 1) return;
        btn.classList.toggle('on');
        drawTrend();
      });
      genderSel?.addEventListener('change', drawTrend);
      drawTrend();
    },
  },

  trials: {
    hint: '実行中の試作 · メモ',
    render() {
      const active = (DATA.trials || []).filter(t => t.status === 'active');
      const ended = (DATA.trials || []).filter(t => t.status === 'ended').slice(-5);
      let list = active.length
        ? active.map(t =>
            '<div class="trial" data-id="' + t.id + '"><div><div>' + escapeHtml(t.text) + '</div>' +
            '<div class="meta">開始 ' + escapeHtml(t.startedAt || '—') + '</div></div>' +
            '<button type="button" class="btn ghost" data-end="' + t.id + '">終了</button></div>'
          ).join('')
        : '<div class="trial"><div>実行中の試作はありません</div></div>';
      return '<p class="section-label">試作メモ</p>' +
        '<h3 class="section-title">今なにを試しているか</h3>' +
        '<div class="trials" id="trialList">' + list + '</div>' +
        '<form class="trial-form" id="trialForm">' +
        '<input type="text" id="trialText" placeholder="例: Instagram：30代女性の来店" required maxlength="120" autocomplete="off">' +
        '<button class="btn primary" type="submit">追加</button></form>' +
        '<p class="msg" id="trialMsg"></p>' +
        (ended.length
          ? '<p class="footnote">終了済み: ' + ended.map(t => escapeHtml(t.text)).join(' / ') + '</p>'
          : '');
    },
    after() {
      const form = document.getElementById('trialForm');
      const msg = document.getElementById('trialMsg');
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('trialText');
        const text = input.value.trim();
        if (!text) return;
        const btn = form.querySelector('button');
        btn.disabled = true;
        msg.textContent = '保存中…';
        msg.className = 'msg';
        try {
          const res = await fetch('/api/trials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          });
          const body = await res.json();
          if (!res.ok) throw new Error(body.error || '保存に失敗');
          msg.textContent = '追加しました。再読み込みします…';
          msg.className = 'msg ok';
          location.reload();
        } catch (err) {
          msg.textContent = err.message || 'エラー';
          msg.className = 'msg err';
          btn.disabled = false;
        }
      });
      document.getElementById('trialList')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-end]');
        if (!btn) return;
        btn.disabled = true;
        msg.textContent = '終了処理中…';
        try {
          const res = await fetch('/api/trials/' + encodeURIComponent(btn.dataset.end) + '/end', { method: 'POST' });
          const body = await res.json();
          if (!res.ok) throw new Error(body.error || '終了に失敗');
          msg.textContent = '終了しました。再読み込みします…';
          msg.className = 'msg ok';
          location.reload();
        } catch (err) {
          msg.textContent = err.message || 'エラー';
          msg.className = 'msg err';
          btn.disabled = false;
        }
      });
    },
  },

  rules: {
    hint: '基本3ルール',
    render() {
      return '<p class="section-label">プログラム</p>' +
        '<h3 class="section-title">基本3ルール</h3>' +
        '<div class="legend">' +
        '<p><strong>① 前月比ハイライト</strong><br>主要指標が ±' + DATA.rules.highlightPct + '% 以上動いたら色付け。</p>' +
        '<p><strong>② 見かけの悪化</strong><br>売上↓ かつ 日売上がほぼ横ばい（±' + DATA.rules.dailyFlatPct + '%）または↑ → フラグ。</p>' +
        '<p><strong>③ 人件費率↓ は要確認</strong><br>改善に見えても特殊要因の可能性。</p>' +
        '</div>';
    },
    after() {},
  },
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderDetail() {
  killCharts();
  const view = views[currentView] || views.home;
  let hint = view.hint;
  if (currentView === 'demographics') {
    hint = demoMode === 'compare' ? '客層 · 3店舗比較' : '客層 · 1店舗深掘り';
  }
  document.getElementById('dataHint').textContent = hint;
  document.getElementById('currentViewTitle').textContent = viewTitle();
  document.getElementById('dataPane').innerHTML = view.render();
  view.after();
}

document.getElementById('monthPill').textContent = monthLabelJa(DATA.month);
/** 照合は合っていれば出さない。ズレたときだけ出す */
function setCheckPill(id, label, check) {
  const el = document.getElementById(id);
  if (check && check.ok) { el.style.display = 'none'; return; }
  el.style.display = '';
  el.className = 'check-pill ng';
  el.textContent = label + (check ? ' 要確認' : ' 未取得');
  el.title = check ? (check.issues || []).join(' / ') : '';
}
setCheckPill('calPill', '曜日照合', DATA.calendarCheck);
setCheckPill('plPill', '科目照合', DATA.company?.pl?.check);

document.getElementById('menuToggle').addEventListener('click', () => {
  setMenuOpen(!document.body.classList.contains('menu-open'));
});
document.getElementById('menuClose').addEventListener('click', closeMenu);
document.getElementById('menuBackdrop').addEventListener('click', closeMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});
window.matchMedia('(max-width: 960px)').addEventListener('change', (e) => {
  if (!e.matches) closeMenu();
  document.getElementById('menuPane').setAttribute('aria-hidden', String(e.matches && !document.body.classList.contains('menu-open')));
  document.getElementById('menuPane').toggleAttribute('inert', e.matches && !document.body.classList.contains('menu-open'));
});

document.getElementById('menu').addEventListener('click', (e) => {
  const btn = e.target.closest('.menu-btn');
  if (!btn) return;
  selectView(btn.dataset.view, btn.dataset.store);
});

document.getElementById('alerts').addEventListener('click', (e) => {
  const goStore = e.target.closest('[data-go-store]');
  if (goStore?.dataset.goStore) {
    selectView('store', goStore.dataset.goStore);
    return;
  }
  const go = e.target.closest('[data-go]');
  if (go?.dataset.go) selectView(go.dataset.go);
});

document.getElementById('dataPane').addEventListener('click', (e) => {
  const goDemo = e.target.closest('[data-go="demographics"]');
  if (goDemo) {
    selectView('demographics', goDemo.dataset.store, { demoMode: goDemo.dataset.demoMode || 'store' });
    return;
  }
  const go = e.target.closest('[data-go]');
  if (go?.dataset.go) {
    selectView(go.dataset.go);
    return;
  }
  const goStore = e.target.closest('[data-go-store]');
  if (goStore?.dataset.goStore) selectView('store', goStore.dataset.goStore);
});

setMenuOpen(false);
renderMenu();
renderDetail();
</script>
</body>
</html>`;
  return html;
}
