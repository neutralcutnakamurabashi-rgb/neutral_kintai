import { readFile } from "node:fs/promises";
import path from "node:path";

import { fetchDashboardData } from "./fetch-dashboard.js";
import { generateDashboardHtml } from "./generate-dashboard.js";

const CACHE_TTL_MS = 10 * 60 * 1000;

let cache: { html: string; expiresAt: number } | null = null;

export async function getFallbackDashboardHtml(): Promise<string> {
  return readFile(
    path.join(process.cwd(), "content", "neutral-dashboard.html"),
    "utf-8",
  );
}

export async function getLiveDashboardHtml(refresh = false): Promise<string> {
  if (!refresh && cache && Date.now() < cache.expiresAt) {
    return cache.html;
  }

  const data = await fetchDashboardData();
  const html = generateDashboardHtml(data);
  cache = { html, expiresAt: Date.now() + CACHE_TTL_MS };
  return html;
}
