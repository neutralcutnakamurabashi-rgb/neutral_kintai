import {
  requireAdminSession,
  getClosingPeriod,
} from "@/lib/admin/context";
import { getAdminStores, getPlSummaries } from "@/lib/admin/queries";
import { PlExportButton } from "@/components/admin/pl-export-button";
import {
  AdminShell,
  DataTable,
  SectionBlock,
} from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";

export default async function PlPage() {
  const session = await requireAdminSession();
  const [period, plResult, stores] = await Promise.all([
    getClosingPeriod(),
    getPlSummaries(session),
    getAdminStores(session),
  ]);

  const { rows: plSummaries, source } = plResult;

  const byStore = stores.map((store) => ({
    store,
    rows: plSummaries.filter((row) => row.storeName === store.name),
  }));

  return (
    <AdminShell
      title="PL用店舗別出力"
      description="人件費配分用 — 店舗稼働時間と移動時間"
      periodLabel={period.label}
      actions={
        <PlExportButton rows={plSummaries} periodLabel={period.label} />
      }
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>締め期間 {period.label} の店舗別稼働時間。</span>
          <Badge variant={source === "closed" ? "success" : "outline"}>
            {source === "closed" ? "確定データ" : "リアルタイム集計"}
          </Badge>
          {source === "live" && period.status === "open" && (
            <span>月次確定後は確定値に切り替わります。</span>
          )}
        </div>

        <SectionBlock title="全データ一覧">
          <DataTable
            headers={["従業員", "店舗", "稼働時間", "移動時間", "合計"]}
            rows={
              plSummaries.length > 0
                ? plSummaries.map((row) => [
                    row.employeeName,
                    row.storeName,
                    `${row.workHours}h`,
                    `${row.moveHours}h`,
                    `${Math.round((row.workHours + row.moveHours) * 10) / 10}h`,
                  ])
                : [["（データなし）", "—", "—", "—", "—"]]
            }
          />
        </SectionBlock>

        {byStore.map(({ store, rows }) => (
          <SectionBlock key={store.id} title={store.name}>
            <DataTable
              headers={["従業員", "稼働", "移動", "合計"]}
              rows={
                rows.length > 0
                  ? rows.map((row) => [
                      row.employeeName,
                      `${row.workHours}h`,
                      `${row.moveHours}h`,
                      `${Math.round((row.workHours + row.moveHours) * 10) / 10}h`,
                    ])
                  : [["（データなし）", "—", "—", "—"]]
              }
            />
          </SectionBlock>
        ))}
      </div>
    </AdminShell>
  );
}
