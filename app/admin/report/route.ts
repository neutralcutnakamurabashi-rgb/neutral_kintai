import { NextResponse } from "next/server";

import { requireAdminSession } from "@/lib/admin/context";
import {
  getFallbackDashboardHtml,
  getLiveDashboardHtml,
} from "@/lib/report/build-report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  await requireAdminSession();

  const refresh = new URL(request.url).searchParams.get("refresh") === "1";

  try {
    const html = await getLiveDashboardHtml(refresh);
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("経営レポートの最新取得に失敗したため、保存済み画面を出します", error);
    const html = await getFallbackDashboardHtml();
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Report-Fallback": "1",
      },
    });
  }
}
