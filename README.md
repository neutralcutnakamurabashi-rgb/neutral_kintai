# Neutral 勤怠管理（neutral_kintai）

自社向け勤怠管理システム。店舗タブレット打刻 → Neon DB → 月次確定 → GAS給与シート連携。

## 起動

```bash
npm install
cp .env.example .env   # DATABASE_URL / SESSION_SECRET を設定
npm run db:push        # 初回: スキーマ反映
npm run db:seed        # 店舗・従業員の初期データ
npm run dev
```

http://localhost:3000

本番: https://neutral-kintai.vercel.app

## 環境変数

| 変数 | 用途 |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL |
| `SESSION_SECRET` | 管理画面セッション署名 |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | GAS給与シートID（任意） |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Sheets API 認証（任意） |

Sheets 関連が未設定の場合、月次確定は DB のみ実行され Sheets 書き込みはスキップされます。

## 確定事項

| 項目 | 決定 |
|---|---|
| 休憩 | **1時間固定**（自動控除） |
| 有給 | **v1は記録のみ**（GAS連携は後日拡張可） |
| 締め | 21日〜翌20日 |
| 既存データ移行 | 未決（後日） |

## データベース

- **Neon** (PostgreSQL) + **Prisma**
- スキーマ: `prisma/schema.prisma`
- シード: `prisma/seed.ts`（3店舗・6従業員・管理ユーザー2名）

```bash
npm run db:generate
npm run db:push
npm run db:seed
npm run db:studio
```

## 開発用ログイン

| ユーザー | メール | パスワード | ロール |
|---------|--------|-----------|--------|
| 清水 | `shimizu@neutral.local` | `shimizu1234` | 店長（桜台） |
| 伊関 | `iseki@neutral.local` | `iseki1234` | オーナー |

## 画面一覧

| パス | 内容 |
|---|---|
| `/` | 画面ハブ |
| `/kiosk` | タブレット打刻（キオスク） |
| `/admin` | ダッシュボード |
| `/admin/daily` | 日次勤怠 |
| `/admin/corrections` | 修正申請・承認 |
| `/admin/monthly` | 月次集計・GAS連携 |
| `/admin/payroll` | 給与計算サマリー・明細（PDF保存あり） |
| `/admin/pl` | PL用店舗別出力 |
| `/admin/employees` | 従業員管理 |
| `/admin/stores` | 店舗管理 |
| `/admin/audit` | 監査ログ |

## 実装ステップ

1. ✅ UIモック
2. ✅ DBスキーマ（Prisma）
3. ✅ 認証・ロール
4. ✅ 打刻 API + キオスク接続
5. ✅ 時間計算・修正申請
6. ✅ 管理画面 DB 連携
7. ✅ 月次確定 + GAS連携
8. ✅ PL用出力

## 関連

- 給与連携先: 既存 GAS 給与システム
