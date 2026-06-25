/**
 * キオスク用 PIN を一括リセットする（緊急用）
 *
 * 例:
 *   npx tsx scripts/bulk-reset-pins.mts miyagishi:1234 inaba:5678
 *   npx tsx scripts/bulk-reset-pins.mts 宮岸:1234 稲葉:5678
 *
 * 従業員 ID または表示名（キオスク名）で指定できます。
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function parsePair(raw: string): { key: string; pin: string } | null {
  const separator = raw.includes(":") ? ":" : "=";
  const [key, pin] = raw.split(separator);
  if (!key?.trim() || !pin?.trim()) return null;
  if (!/^\d{4}$/.test(pin.trim())) return null;
  return { key: key.trim(), pin: pin.trim() };
}

async function resolveEmployee(key: string) {
  const byId = await prisma.employee.findUnique({
    where: { id: key },
    select: { id: true, name: true, fullName: true },
  });
  if (byId) return byId;

  return prisma.employee.findFirst({
    where: {
      OR: [{ name: key }, { fullName: { startsWith: key } }],
      isActive: true,
    },
    select: { id: true, name: true, fullName: true },
  });
}

async function main() {
  const pairs = process.argv.slice(2).map(parsePair);

  if (pairs.length === 0 || pairs.some((pair) => pair === null)) {
    console.error(
      "使い方: npx tsx scripts/bulk-reset-pins.mts <従業員IDまたは表示名>:<4桁PIN> ...",
    );
    console.error("例: npx tsx scripts/bulk-reset-pins.mts miyagishi:1234 inaba:5678");
    process.exit(1);
  }

  for (const pair of pairs as Array<{ key: string; pin: string }>) {
    const employee = await resolveEmployee(pair.key);
    if (!employee) {
      console.error(`従業員が見つかりません: ${pair.key}`);
      process.exit(1);
    }

    const pinHash = await bcrypt.hash(pair.pin, 10);
    await prisma.employee.update({
      where: { id: employee.id },
      data: { pinHash },
    });

    console.log(`PIN更新: ${employee.fullName} (${employee.name}) → ${pair.pin}`);
  }

  console.log("\n完了。キオスクで打刻できるか確認してください。");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
