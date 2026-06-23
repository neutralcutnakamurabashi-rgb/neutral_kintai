/**
 * 管理画面パスワードをリセットする（緊急用）
 *
 * 例:
 *   npx tsx scripts/reset-admin-password.mts lionpero603@ybb.ne.jp iseki1234
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.argv[3];

  if (!email || !password) {
    console.error("使い方: npx tsx scripts/reset-admin-password.mts <email> <new-password>");
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("パスワードは8文字以上にしてください");
    process.exit(1);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { employee: { select: { fullName: true } } },
  });

  if (!user) {
    console.error(`ユーザーが見つかりません: ${email}`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  console.log(`パスワードをリセットしました: ${email}`);
  console.log(`氏名: ${user.employee?.fullName ?? "—"}`);
  console.log(`ロール: ${user.role}`);
  console.log(`新パスワード: ${password}`);
  console.log("\n/admin/login からログインし、必要なら /admin/employees で変更してください。");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
