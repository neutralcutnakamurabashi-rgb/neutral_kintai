/**
 * 給与スプレッドシートから指定タブを削除する。
 *
 * 使い方:
 *   GOOGLE_SERVICE_ACCOUNT_JSON='...' npx tsx scripts/delete-gas-sheet-tab.mts <spreadsheetId> <tabName>
 *
 * 例（2026年6-7月給与シートから「三谷」タブを削除）:
 *   npx tsx scripts/delete-gas-sheet-tab.mts 1FHAELtMlymZ2xY8ibhHqjOtMgeHzQC_YCgH381sR89M 三谷
 */
import { deleteGasSheetTab } from "../lib/sheets/gas-export";
import { hasSheetsCredentials } from "../lib/sheets/client";

async function main() {
  const spreadsheetId = process.argv[2]?.trim();
  const tabName = process.argv[3]?.trim();

  if (!spreadsheetId || !tabName) {
    console.error(
      "Usage: npx tsx scripts/delete-gas-sheet-tab.mts <spreadsheetId> <tabName>",
    );
    process.exit(1);
  }

  if (!hasSheetsCredentials()) {
    console.error("GOOGLE_SERVICE_ACCOUNT_JSON が未設定です。");
    process.exit(1);
  }

  const deleted = await deleteGasSheetTab(spreadsheetId, tabName);
  if (!deleted) {
    console.error(`タブ「${tabName}」は見つかりませんでした。`);
    process.exit(1);
  }

  console.log(`タブ「${tabName}」を削除しました (${spreadsheetId})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
