import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadDatabaseUrl(): string | null {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }

  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;

    const match = readFileSync(path, "utf8").match(
      /^DATABASE_URL=(?:\"([^\"]+)\"|'([^']+)'|(\S+))/m,
    );
    const value = match?.[1] ?? match?.[2] ?? match?.[3];
    if (value) return value;
  }

  return null;
}

const url = loadDatabaseUrl();
if (!url) {
  console.error("DATABASE_URL が見つかりません");
  process.exit(1);
}

let host = "(unknown)";
let database = "(unknown)";
try {
  const parsed = new URL(url.replace(/^postgresql:\/\//, "https://"));
  host = parsed.hostname;
  database = parsed.pathname.replace(/^\//, "").split("?")[0] || database;
} catch {
  console.error("DATABASE_URL の形式が不正です");
  process.exit(1);
}

const isProdHost = host.includes("ep-summer-cell-aq07kxn3");
const label = isProdHost ? "本番 Neon" : "開発/other";

console.log(`DB接続先: ${label}`);
console.log(`  host: ${host}`);
console.log(`  database: ${database}`);

if (isProdHost && process.env.REQUIRE_DEV_DB === "1") {
  console.error("");
  console.error("このコマンドは開発 DB (.env.local) 専用です。");
  console.error("Neon で dev ブランチを作成し、.env.local に DATABASE_URL を設定してください。");
  process.exit(1);
}
