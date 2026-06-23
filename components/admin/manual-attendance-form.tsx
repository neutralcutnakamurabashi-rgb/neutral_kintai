"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminEmployee, AdminStore } from "@/lib/admin/types";

export function ManualAttendanceForm({
  employees,
  stores,
  periodLabel,
  periodStart,
  periodEnd,
}: {
  employees: AdminEmployee[];
  stores: AdminStore[];
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
}) {
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [storeId, setStoreId] = useState(
    employees[0]?.homeStoreId ?? stores[0]?.id ?? "",
  );
  const [workDate, setWorkDate] = useState(periodStart);
  const [clockIn, setClockIn] = useState("09:00");
  const [clockOut, setClockOut] = useState("18:00");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleEmployeeChange(nextEmployeeId: string) {
    setEmployeeId(nextEmployeeId);
    const employee = employees.find((item) => item.id === nextEmployeeId);
    if (employee) {
      setStoreId(employee.homeStoreId);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/attendance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          storeId,
          workDate,
          clockIn,
          clockOut,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        workHours?: string;
        actualDecimal?: number;
      };

      if (!res.ok) {
        setFeedback(data.error ?? "登録に失敗しました");
        return;
      }

      const detail =
        data.workHours != null && data.actualDecimal != null
          ? `（労働 ${data.workHours} / 実働 ${data.actualDecimal}h）`
          : "";
      setFeedback(`${data.message ?? "登録しました"}${detail}`);
      router.refresh();
    } catch {
      setFeedback("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      <div>
        <p className="text-sm font-medium">勤怠の手動登録</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {periodLabel}（{periodStart} 〜 {periodEnd}）の範囲で登録できます。
          同日の既存打刻・修正申請は上書きされます。休憩は1時間自動控除。
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">日付</span>
          <Input
            type="date"
            value={workDate}
            min={periodStart}
            max={periodEnd}
            onChange={(e) => setWorkDate(e.target.value)}
            required
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">従業員</span>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={employeeId}
            onChange={(e) => handleEmployeeChange(e.target.value)}
            required
          >
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">店舗</span>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            required
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">出社</span>
          <Input
            type="time"
            value={clockIn}
            onChange={(e) => setClockIn(e.target.value)}
            required
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">退社</span>
          <Input
            type="time"
            value={clockOut}
            onChange={(e) => setClockOut(e.target.value)}
            required
          />
        </label>
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "登録中…" : "勤怠を登録"}
        </Button>
      </div>

      {feedback && (
        <p
          className={`text-xs ${feedback.includes("失敗") || feedback.includes("エラー") ? "text-destructive" : "text-muted-foreground"}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
