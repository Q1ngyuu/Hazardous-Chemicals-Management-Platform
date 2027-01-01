import "dotenv/config";

import { spawnSync } from "node:child_process";
import { Client } from "pg";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  console.error(
    [
      "缺少 TEST_DATABASE_URL，无法运行集成测试。",
      "请在 .env 中配置独立测试数据库，例如：",
      "TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lab_chem_test?schema=public",
    ].join("\n"),
  );
  process.exit(1);
}

function run(command, args, env) {
  const result =
    process.platform === "win32"
      ? spawnSync(
          process.env.ComSpec ?? "cmd.exe",
          ["/d", "/s", "/c", `${command} ${args.join(" ")}`],
          {
            stdio: "inherit",
            env,
            windowsVerbatimArguments: true,
          },
        )
      : spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function ensureDatabase() {
  const url = new URL(testDatabaseUrl);
  const databaseName = url.pathname.replace(/^\//, "");
  if (!databaseName) {
    throw new Error("TEST_DATABASE_URL 缺少数据库名");
  }
  const adminUrl = new URL(testDatabaseUrl);
  adminUrl.pathname = "/postgres";
  adminUrl.search = "";
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const existing = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName],
    );
    if (existing.rowCount === 0) {
      const identifier = databaseName.replaceAll('"', '""');
      await client.query(`CREATE DATABASE "${identifier}"`);
      console.log(`已创建测试数据库：${databaseName}`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  await ensureDatabase();
  const env = { ...process.env, DATABASE_URL: testDatabaseUrl };
  // 该库仅用于集成测试，重置后重新写入演示账号、规则与批次。
  run("npx", ["prisma", "migrate", "reset", "--force"], env);
  run("npx", ["prisma", "db", "seed"], env);
  run(
    "npx",
    ["vitest", "run", "--config", "vitest.integration.config.mts"],
    env,
  );
}

main().catch((error) => {
  console.error("集成测试准备失败：", error);
  process.exit(1);
});
