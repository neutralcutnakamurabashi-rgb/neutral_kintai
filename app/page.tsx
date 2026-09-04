import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  LayoutDashboard,
  Smartphone,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getClosingPeriod } from "@/lib/admin/context";
import { formatPeriodRange } from "@/lib/monthly/period";
import { OWNER_DASHBOARD_URL } from "@/lib/report/owner-dashboard";

const screens = [
  {
    href: "/kiosk",
    title: "タブレット打刻（キオスク）",
    description: "従業員選択 → PIN → 出勤/退勤/休憩/店舗移動",
    icon: Smartphone,
    tag: "店舗タブレット",
  },
  {
    href: "/admin",
    title: "管理ダッシュボード",
    description: "本日の出勤状況・サマリー",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/daily",
    title: "日次勤怠一覧",
    description: "日ごとの出退勤・セグメント・労働時間",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/corrections",
    title: "修正申請・承認",
    description: "休憩・出退勤の修正申請フロー",
    icon: ClipboardCheck,
    tag: "店長",
  },
  {
    href: "/admin/paid-leave",
    title: "有給管理",
    description: "付与・取得・残数の管理",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/monthly",
    title: "月次勤怠・確定",
    description: "21日〜20日締め → GAS連携",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/payroll",
    title: "給与計算",
    description: "時間から金額を計算・明細表示",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/permissions",
    title: "権限設定",
    description: "店長の月次確定・給与シート連携の切り替え",
    icon: LayoutDashboard,
    tag: "オーナー",
  },
  {
    href: OWNER_DASHBOARD_URL,
    title: "経営レポート",
    description: "損益・店舗概観（別タブ・月選択あり）",
    icon: LayoutDashboard,
    tag: "店長・オーナー",
  },
  {
    href: "/admin/pl",
    title: "PL用店舗別出力",
    description: "従業員×店舗の稼働時間・移動時間",
    icon: LayoutDashboard,
    tag: "オーナー",
  },
  {
    href: "/admin/employees",
    title: "従業員管理",
    description: "PIN・雇用形態・時給の管理",
    icon: LayoutDashboard,
    tag: "オーナー",
  },
  {
    href: "/admin/stores",
    title: "店舗管理",
    description: "店舗・タブレット端末の紐づけ",
    icon: LayoutDashboard,
    tag: "オーナー",
  },
  {
    href: "/admin/audit",
    title: "監査ログ",
    description: "打刻・修正・承認の履歴",
    icon: LayoutDashboard,
    tag: "オーナー",
  },
];

export default async function HomePage() {
  const period = await getClosingPeriod();

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-10">
          <Badge variant="secondary" className="mb-3">
            Neutral 勤怠管理
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight">
            Neutral 勤怠管理
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            店舗タブレット打刻 → DB → 月次確定 → GAS給与シート連携。
            締め期間: {period.label}（
            {formatPeriodRange(period.startDate, period.endDate)}）
            {period.status === "closed" ? " — 確定済" : ""}
          </p>
        </div>

        <div className="grid gap-3">
          {screens.map((screen) => {
            const Icon = screen.icon;
            return (
              <Link
                key={screen.href}
                href={screen.href}
                target={screen.href === OWNER_DASHBOARD_URL ? "_blank" : undefined}
                rel={screen.href === OWNER_DASHBOARD_URL ? "noreferrer" : undefined}
              >
                <Card className="transition-shadow hover:shadow-md">
                  <CardHeader className="flex-row items-center gap-4 space-y-0">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base">{screen.title}</CardTitle>
                        <Badge variant="outline" className="text-[10px]">
                          {screen.tag}
                        </Badge>
                      </div>
                      <CardDescription>{screen.description}</CardDescription>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>

        <Card className="mt-8 border-dashed">
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-sm font-medium">まずはこちらから</p>
              <p className="text-xs text-muted-foreground">
                タブレット打刻UIと管理画面を確認できます
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/kiosk">
                <Button variant="outline">キオスク</Button>
              </Link>
              <Link href="/admin">
                <Button>管理画面</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
