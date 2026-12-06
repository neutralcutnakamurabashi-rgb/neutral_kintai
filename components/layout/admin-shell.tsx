"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  Wallet,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Palmtree,
  SlidersHorizontal,
  TrendingUp,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { OWNER_DASHBOARD_URL } from "@/lib/report/owner-dashboard";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";

type AdminUser = {
  displayName: string;
  role: "EMPLOYEE" | "MANAGER" | "OWNER";
  roleLabel: string;
  email: string;
  storeId: string | null;
};

const navItems = [
  { href: "/admin", label: "ダッシュボード", icon: LayoutDashboard },
  { href: "/admin/daily", label: "日次勤怠", icon: CalendarDays },
  { href: "/admin/monthly", label: "月次勤怠", icon: BarChart3 },
  { href: "/admin/payroll", label: "給与計算", icon: Wallet },
  { href: "/admin/sales", label: "売上管理", icon: TrendingUp },
  { href: "/admin/register-sales", label: "売上登録管理", icon: ClipboardList, storeManager: true },
  {
    href: OWNER_DASHBOARD_URL,
    label: "経営レポート",
    icon: LineChart,
    newTab: true,
  },
  { href: "/admin/pl", label: "PL用出力", icon: FileSpreadsheet },
  { href: "/admin/corrections", label: "修正申請", icon: ClipboardCheck },
  { href: "/admin/employees", label: "従業員", icon: Users },
  {
    href: "/admin/permissions",
    label: "権限",
    icon: SlidersHorizontal,
    ownerOnly: true,
  },
  { href: "/admin/paid-leave", label: "有給管理", icon: Palmtree },
  { href: "/admin/stores", label: "店舗", icon: Building2 },
  { href: "/admin/audit", label: "監査ログ", icon: History },
];

export function AdminShell({
  title,
  description,
  periodLabel,
  children,
  actions,
}: {
  title: string;
  description?: string;
  periodLabel?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { user: AdminUser | null }) => setUser(data.user))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  return (
    <div className="flex min-h-screen bg-background">
      {navOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setNavOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 md:static md:translate-x-0 md:transition-none",
          navOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-sidebar-border px-4 py-4">
          <div>
            <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
              Neutral
            </p>
            <h1 className="text-sm font-semibold">勤怠管理</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {periodLabel ?? "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNavOpen(false)}
            className="rounded-md p-1 text-sidebar-foreground hover:bg-sidebar-accent/60 md:hidden"
            aria-label="メニューを閉じる"
          >
            <X className="size-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 p-2">
          {navItems
            .filter(
              (item) =>
                "storeManager" in item
                  ? user?.role === "OWNER" || (user?.role === "MANAGER" && Boolean(user.storeId))
                  : !("ownerOnly" in item && item.ownerOnly) || user?.role === "OWNER",
            )
            .map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/admin" && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                target={"newTab" in item && item.newTab ? "_blank" : undefined}
                rel={"newTab" in item && item.newTab ? "noreferrer" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60",
                )}
              >
                <Icon className="size-4 shrink-0 opacity-70" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <Link
            href={
              user?.storeId
                ? `/kiosk?storeId=${encodeURIComponent(user.storeId)}`
                : "/kiosk"
            }
            className="flex items-center justify-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            キオスク画面を開く →
          </Link>
          <Link
            href="/"
            className="mt-2 block text-center text-[11px] text-muted-foreground hover:text-foreground"
          >
            画面一覧
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border bg-background px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              className="rounded-md p-1.5 text-foreground hover:bg-muted md:hidden"
              aria-label="メニューを開く"
            >
              <Menu className="size-5" />
            </button>
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              {description && (
                <p className="text-xs text-muted-foreground">{description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {actions && <div className="flex items-center gap-2">{actions}</div>}
            {user && (
              <div className="flex items-center gap-2 border-l border-border pl-3">
                <div className="text-right">
                  <p className="text-sm font-medium">{user.displayName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {user.roleLabel}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  className="gap-1.5"
                >
                  <LogOut className="size-3.5" />
                  ログアウト
                </Button>
              </div>
            )}
          </div>
        </header>
        <main className="flex-1 overflow-auto bg-canvas p-6">{children}</main>
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function DataTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: (string | React.ReactNode)[][];
}) {
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              {headers.map((h) => (
                <th
                  key={h}
                  className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className="border-b border-border/60 last:border-0 hover:bg-muted/20"
              >
                {row.map((cell, j) => (
                  <td key={j} className="px-4 py-2.5">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SectionBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
        <Separator className="flex-1" />
      </div>
      {children}
    </section>
  );
}
