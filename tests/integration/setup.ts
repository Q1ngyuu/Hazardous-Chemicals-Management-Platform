import "dotenv/config";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error(
    "缺少 TEST_DATABASE_URL。请在 .env 中指向独立测试数据库，例如 postgresql://postgres:postgres@localhost:5432/lab_chem_test?schema=public",
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
