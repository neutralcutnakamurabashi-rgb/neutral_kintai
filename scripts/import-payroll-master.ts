import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { EmploymentType, PrismaClient } from "@prisma/client";

/**
 * ローカル DB 専用。GAS「従業員マスタ」を給与マスタへ転記する。
 *
 * 列: キー, 氏名, type(full/hourly), 月給, 時給, 残業単価, 健保, 厚生, 雇用保険加入, 住民税
 *
 *   npx dotenv -e .env.local -- env DB_TARGET=local REQUIRE_DEV_DB=1 \
 *     npx tsx scripts/import-payroll-master.ts
 *   npx dotenv -e .env.local -- env DB_TARGET=local REQUIRE_DEV_DB=1 \
 *     npx tsx scripts/import-payroll-master.ts --from=master.tsv
 *   ... --from=master.tsv --apply
 *
 * 既存従業員だけ更新する。新規作成しない。本番 DB には書かない。
 */

type IncomingMaster = {
  key: string;
  fullName: string;
  employmentType: EmploymentType;
  monthlySalary: number | null;
  hourlyRate: number | null;
  overtimeRate: number | null;
  healthInsuranceYen: number;
  pensionInsuranceYen: number;
  employmentInsuranceEnrolled: boolean;
  residentTaxYen: number;
  dependents: number;
};

const PROD_HOST = "ep-summer-cell-aq07kxn3";

function requireLocalDatabase() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL が未設定です。.env.local を指定してください。");
    process.exit(1);
  }
  if (url.includes(PROD_HOST)) {
    console.error("本番 Neon には書き込みません。.env.local の開発 DB を使ってください。");
    process.exit(1);
  }
  if (process.env.REQUIRE_DEV_DB !== "1") {
    console.error("REQUIRE_DEV_DB=1 が必要です。");
    process.exit(1);
  }
}

function argValue(name: string): string | null {
  const prefix = `${name}=`;
  const found = process.argv.find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

function parseYen(value: string): number {
  const cleaned = value.replace(/[,¥￥\s]/g, "");
  if (!cleaned || cleaned === "—" || cleaned === "-") return 0;
  const number = Number(cleaned);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}

function parseEmploymentType(value: string): EmploymentType | null {
  const normalized = value.trim().toLowerCase();
  if (["full", "monthly", "正社員", "月給"].includes(normalized)) {
    return EmploymentType.MONTHLY;
  }
  if (["hourly", "アルバイト", "時給"].includes(normalized)) {
    return EmploymentType.HOURLY;
  }
  return null;
}

function parseEnrolled(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return ["true", "1", "yes", "加入", "加入あり"].includes(normalized);
}

function splitRow(line: string): string[] {
  if (line.includes("\t")) {
    return line.split("\t").map((cell) => cell.trim());
  }
  return line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));
}

function parseMasterFile(path: string): IncomingMaster[] {
  const text = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  const rows: IncomingMaster[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const cells = splitRow(line);
    if (cells.length < 10) continue;
    if (cells[0] === "キー" || cells[0].toLowerCase() === "key") continue;

    const employmentType = parseEmploymentType(cells[2] ?? "");
    if (!employmentType) {
      throw new Error(`雇用形態が読めません: ${cells[0]} / ${cells[2]}`);
    }

    rows.push({
      key: cells[0],
      fullName: cells[1],
      employmentType,
      monthlySalary:
        employmentType === EmploymentType.MONTHLY ? parseYen(cells[3]) : null,
      hourlyRate:
        employmentType === EmploymentType.HOURLY ? parseYen(cells[4]) : null,
      overtimeRate: parseYen(cells[5]) || null,
      healthInsuranceYen: parseYen(cells[6]),
      pensionInsuranceYen: parseYen(cells[7]),
      employmentInsuranceEnrolled: parseEnrolled(cells[8] ?? ""),
      residentTaxYen: parseYen(cells[9]),
      dependents: cells[10] ? parseYen(cells[10]) : 0,
    });
  }

  return rows;
}

function sameNumber(a: number | null, b: number | null): boolean {
  return (a ?? null) === (b ?? null);
}

async function main() {
  requireLocalDatabase();
  const prisma = new PrismaClient();
  const apply = process.argv.includes("--apply");
  const from = argValue("--from");

  try {
    const employees = await prisma.employee.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        fullName: true,
        gasSheetName: true,
        employmentType: true,
        hourlyRate: true,
        monthlySalary: true,
        overtimeRate: true,
        healthInsuranceYen: true,
        pensionInsuranceYen: true,
        employmentInsuranceEnrolled: true,
        residentTaxYen: true,
        dependents: true,
      },
    });

    console.log("現在のローカル給与マスタ");
    for (const employee of employees) {
      console.log(
        [
          employee.name,
          employee.employmentType === "MONTHLY" ? "正社員" : "アルバイト",
          `月給=${employee.monthlySalary ?? "—"}`,
          `時給=${employee.hourlyRate ?? "—"}`,
          `残業=${employee.overtimeRate ?? "—"}`,
          `健保=${employee.healthInsuranceYen}`,
          `厚生=${employee.pensionInsuranceYen}`,
          `雇用=${employee.employmentInsuranceEnrolled ? "加入" : "なし"}`,
          `住民税=${employee.residentTaxYen}`,
        ].join("  "),
      );
    }

    if (!from) {
      console.log("");
      console.log("転記するには GAS 従業員マスタを TSV/CSV で渡し、先に差分確認してください。");
      console.log("npx dotenv -e .env.local -- env DB_TARGET=local REQUIRE_DEV_DB=1 \\");
      console.log("  npx tsx scripts/import-payroll-master.ts --from=master.tsv");
      return;
    }

    const abs = resolve(process.cwd(), from);
    if (!existsSync(abs)) {
      console.error(`ファイルがありません: ${abs}`);
      process.exit(1);
    }

    const incoming = parseMasterFile(abs);
    if (incoming.length === 0) {
      console.error("取り込める行がありません。列は キー, 氏名, type, 月給, 時給, 残業単価, 健保, 厚生, 雇用保険加入, 住民税 です。");
      process.exit(1);
    }

    const unmatched: string[] = [];
    let changed = 0;

    console.log("");
    console.log(apply ? "適用します（ローカルのみ）" : "差分プレビュー（まだ書いていません）");

    for (const row of incoming) {
      const matches = employees.filter(
        (employee) =>
          employee.gasSheetName === row.key || employee.name === row.key,
      );
      if (matches.length !== 1) {
        unmatched.push(`${row.key} / ${row.fullName}`);
        continue;
      }

      const employee = matches[0];
      const next = {
        employmentType: row.employmentType,
        monthlySalary: row.monthlySalary,
        hourlyRate: row.hourlyRate,
        overtimeRate: row.overtimeRate,
        healthInsuranceYen: row.healthInsuranceYen,
        pensionInsuranceYen: row.pensionInsuranceYen,
        employmentInsuranceEnrolled: row.employmentInsuranceEnrolled,
        residentTaxYen: row.residentTaxYen,
        dependents: row.dependents,
      };
      const unchanged =
        employee.employmentType === next.employmentType &&
        sameNumber(employee.monthlySalary, next.monthlySalary) &&
        sameNumber(employee.hourlyRate, next.hourlyRate) &&
        sameNumber(employee.overtimeRate, next.overtimeRate) &&
        employee.healthInsuranceYen === next.healthInsuranceYen &&
        employee.pensionInsuranceYen === next.pensionInsuranceYen &&
        employee.employmentInsuranceEnrolled ===
          next.employmentInsuranceEnrolled &&
        employee.residentTaxYen === next.residentTaxYen &&
        employee.dependents === next.dependents;

      if (unchanged) {
        console.log(`= ${employee.fullName}`);
        continue;
      }

      changed += 1;
      console.log(`* ${employee.fullName}`);
      console.log(
        `    月給 ${employee.monthlySalary ?? "—"} → ${next.monthlySalary ?? "—"} / 時給 ${employee.hourlyRate ?? "—"} → ${next.hourlyRate ?? "—"} / 残業 ${employee.overtimeRate ?? "—"} → ${next.overtimeRate ?? "—"}`,
      );
      console.log(
        `    健保 ${employee.healthInsuranceYen} → ${next.healthInsuranceYen} / 厚生 ${employee.pensionInsuranceYen} → ${next.pensionInsuranceYen} / 雇用 ${employee.employmentInsuranceEnrolled} → ${next.employmentInsuranceEnrolled} / 住民税 ${employee.residentTaxYen} → ${next.residentTaxYen}`,
      );

      if (apply) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: next,
        });
      }
    }

    if (unmatched.length > 0) {
      console.log("");
      console.log("一致しない行（書き込みません）:");
      for (const item of unmatched) console.log(`  - ${item}`);
    }

    console.log("");
    console.log(apply ? `更新 ${changed} 件` : `差分 ${changed} 件。問題なければ --apply を付けて再実行`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
