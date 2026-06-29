import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadDatabaseUrl(source: "env" | "local"): string | null {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }

  const file =
    source === "local"
      ? ".env.local"
      : ".env";
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return null;

  const match = readFileSync(path, "utf8").match(
    /^DATABASE_URL=(?:\"([^\"]+)\"|'([^']+)'|(\S+))/m,
  );
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

const source = process.env.DB_TARGET === "local" ? "local" : "env";
const url = loadDatabaseUrl(source);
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
const isPlaceholder = host.includes("ep-xxxx-dev") || url.includes("USER:PASSWORD");
const label = isProdHost ? "本番 Neon" : "開発/other";

console.log(`DB接続先: ${label}`);
console.log(`  host: ${host}`);
console.log(`  database: ${database}`);

if (isPlaceholder) {
  console.error("");
  console.error("DATABASE_URL がサンプルのままです。");
  console.error("Neon の dev ブランチ → Connection string → Pooled connection を .env.local に貼ってください。");
  process.exit(1);
}

if (isProdHost && process.env.REQUIRE_DEV_DB === "1") {
  console.error("");
  console.error("このコマンドは開発 DB (.env.local) 専用です。");
  console.error("Neon で dev ブランチを作成し、.env.local に DATABASE_URL を設定してください。");
  process.exit(1);
}
