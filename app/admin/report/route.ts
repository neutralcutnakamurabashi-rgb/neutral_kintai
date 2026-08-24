import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { requireAdminSession } from "@/lib/admin/context";

export async function GET() {
  await requireAdminSession();

  const filePath = path.join(
    process.cwd(),
    "content",
    "neutral-dashboard.html",
  );
  const html = await readFile(filePath, "utf-8");

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}
