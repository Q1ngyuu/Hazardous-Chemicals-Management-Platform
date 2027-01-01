import "dotenv/config";

// 单元测试只覆盖纯函数，不连接数据库；这里仅保证导入 rbac/prisma 时
// 模块初始化可以读到连接串，不会产生数据库查询。
process.env.DATABASE_URL ??=
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/lab_chem?schema=public";
