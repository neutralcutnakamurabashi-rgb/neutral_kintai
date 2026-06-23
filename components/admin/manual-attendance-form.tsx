"use client";

import { ManualAttendanceEditor } from "@/components/admin/manual-attendance-editor";
import type { AdminEmployee, AdminStore } from "@/lib/admin/types";
import { useState } from "react";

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
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const employee = employees.find((item) => item.id === employeeId);

  function handleEmployeeChange(nextEmployeeId: string) {
    setEmployeeId(nextEmployeeId);
  }

  if (!employee) return null;

  return (
    <div className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <div>
        <p className="text-sm font-medium">勤怠の手動登録</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {periodLabel}（{periodStart} 〜 {periodEnd}）の範囲で登録できます。
        </p>
      </div>

      <label className="block max-w-xs space-y-1 text-xs">
        <span className="text-muted-foreground">従業員</span>
        <select
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          value={employeeId}
          onChange={(e) => handleEmployeeChange(e.target.value)}
          required
        >
          {employees.map((item) => (
            <option key={item.id} value={item.id}>
              {item.fullName}
            </option>
          ))}
        </select>
      </label>

      <ManualAttendanceEditor
        key={employeeId}
        employeeId={employee.id}
        defaultStoreId={employee.homeStoreId}
        stores={stores}
        periodStart={periodStart}
        periodEnd={periodEnd}
        initialWorkDate={periodStart}
        submitLabel="勤怠を登録"
        compact
      />
    </div>
  );
}
