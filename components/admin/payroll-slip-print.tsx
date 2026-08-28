"use client";

import Link from "next/link";
import { useEffect } from "react";

import { PayrollSlip } from "@/components/admin/payroll-slip";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PayrollRow } from "@/lib/payroll/queries";

export function PayrollSlipPrint({
  row,
  periodLabel,
  backHref,
  autoPrint,
}: {
  row: PayrollRow;
  periodLabel: string;
  backHref: string;
  autoPrint: boolean;
}) {
  useEffect(() => {
    if (!autoPrint) return;
    const timer = window.setTimeout(() => window.print(), 200);
    return () => window.clearTimeout(timer);
  }, [autoPrint]);

  return (
    <div className="min-h-screen bg-neutral-100 print:bg-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <p className="text-sm text-neutral-600">
            印刷ダイアログから「PDFに保存」を選んでください。
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={backHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              給与計算へ戻る
            </Link>
            <Button size="sm" onClick={() => window.print()}>
              PDFを保存
            </Button>
          </div>
        </div>
        <PayrollSlip row={row} periodLabel={periodLabel} />
      </div>
    </div>
  );
}
