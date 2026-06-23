/**
 * 本番用: 管理ログイン3名を初期設定する（1回実行）
 * npx tsx scripts/provision-admin-users.mts
 */
import { EmploymentType, PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const TEMP_PASSWORD = "Neutral2026!";

async function main() {
  const passwordHash = await bcrypt.hash(TEMP_PASSWORD, 10);

  // 伊関（オーナー）— メールのみ更新、パスワードは現状維持
  const isekiUser = await prisma.user.findUnique({
    where: { id: "user-iseki" },
  });
  if (isekiUser) {
    await prisma.user.update({
      where: { id: "user-iseki" },
      data: { email: "lionpero603@ybb.ne.jp" },
    });
    console.log("伊関: lionpero603@ybb.ne.jp（パスワードは変更なし）");
  }

  // 宮岸（富士見台店長）
  await prisma.employee.update({
    where: { id: "miyagishi" },
    data: { role: UserRole.MANAGER },
  });

  await prisma.user.upsert({
    where: { employeeId: "miyagishi" },
    create: {
      id: "user-miyagishi",
      email: "miyagishi@neutral.local",
      passwordHash,
      role: UserRole.MANAGER,
      employeeId: "miyagishi",
      storeId: "fujimidai",
    },
    update: {
      role: UserRole.MANAGER,
      storeId: "fujimidai",
      passwordHash,
    },
  });
  console.log("宮岸: miyagishi@neutral.local /", TEMP_PASSWORD);

  // 坂巻（経理・オーナー権限）
  const sakumakiPinHash = await bcrypt.hash("8888", 10);
  await prisma.employee.upsert({
    where: { id: "sakumaki" },
    create: {
      id: "sakumaki",
      name: "坂巻",
      fullName: "坂巻",
      pinHash: sakumakiPinHash,
      role: UserRole.OWNER,
      employmentType: EmploymentType.MONTHLY,
      homeStoreId: "sakuradai",
    },
    update: {
      role: UserRole.OWNER,
      name: "坂巻",
      fullName: "坂巻",
    },
  });

  await prisma.user.upsert({
    where: { employeeId: "sakumaki" },
    create: {
      id: "user-sakumaki",
      email: "sakumaki@neutral.local",
      passwordHash,
      role: UserRole.OWNER,
      employeeId: "sakumaki",
      storeId: null,
    },
    update: {
      role: UserRole.OWNER,
      storeId: null,
      passwordHash,
    },
  });
  console.log("坂巻: sakumaki@neutral.local /", TEMP_PASSWORD);
  console.log("\n※ メール・パスワードは /admin/employees の編集画面から変更できます");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
