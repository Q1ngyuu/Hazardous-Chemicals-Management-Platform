# 安全加固与越权测试记录

## 一、测试范围与环境

- 系统：基于 Next.js 全栈架构的实验室危险化学品管理平台
- 测试方式：服务层集成测试、Vitest 单元测试、静态代码检索、历史浏览器自动化走查
- 集成测试数据库：独立 PostgreSQL 数据库 `lab_chem_test`，由 `TEST_DATABASE_URL` 指定
- 测试账号：学生 `2023001001`（username `student01`）、teacher01、safety01、admin01；安全测试额外创建 `student_sec`。学生统一使用学号登录。
- 集成测试命令：`npm run test:integration`
- 单元测试命令：`npm test`
- 本轮执行结果：单元测试 10 个文件、55 个用例通过；集成测试 2 个文件、21 个用例通过

## 二、入口鉴权检查

### 2.1 Server Actions

| 文件 | 入口 | 服务端鉴权 | 说明 |
|---|---|---|---|
| admin-permissions.ts | saveRolePermissionsAction | `requirePermission("admin:role")` | 角色权限配置 |
| admin-rules.ts | saveApprovalRulesAction / saveQuotaRulesAction | `requirePermission("admin:rule")` | 审批链与额度规则 |
| admin-users.ts | createUserAction / toggleUserStatusAction / resetUserPasswordAction | `requirePermission("admin:user")` | 用户管理 |
| alerts.ts | handleAlertAction / syncWarningsAction | `requirePermission("warning:manage")` | 预警处理与扫描 |
| batches.ts | createBatchInboundAction / adjustBatchStockAction | `requirePermission("batch:inbound")` / `requireRole(ADMIN)` | 批次入库与库存调整 |
| chemicals.ts | createChemicalAction / updateChemicalAction / toggleChemicalAction | `requirePermission("chemical:manage")` | 化学品管理 |
| requisitions.ts | create / cancel / processApproval / issue / registerUsage | `requirePermission` 或 `requireUser`，服务层再次校验 | 领用与审批 |
| waste.ts | createWasteAction / advanceWasteAction / createBatchScrapWasteAction | `requirePermission("waste:create" / "waste:manage")` | 废液与报废 |
| auth.ts | loginAction / logoutAction | 公开入口（登录、退出） | 登录失败统一提示，退出清理会话 |

所有写操作入口均不直接调用 Prisma 的模型写方法，而是调用 `src/lib/services` 下的服务函数。

### 2.2 Route Handlers

| 路由 | 鉴权 | 说明 |
|---|---|---|
| `/api/reports/export` | `getCurrentUser()` + `report:export` 权限 | 未登录 401，无权限 403，导出写审计 |
| `/api/cron/warnings` | `CRON_SECRET` Bearer 校验 | 未配置、缺失、错误均为 401 |
| `/api/health` | 公开探活 | 不返回用户、密钥或业务数据 |
| `/api/auth/[...nextauth]` | NextAuth 内部处理 | 登录、会话与退出 |

## 三、越权与边界测试

以下场景的结果均来自实际执行，不使用 mock 替代数据库或状态流转。

| 编号 | 场景 | 步骤 | 预期 | 结果 |
|---|---|---|---|---|
| SEC-01 | 学生审批本人申请 | `student_sec` 提交高危领用后调用审批服务 | 被拒绝，提示审批人不能审批本人申请 | 通过（集成测试 security.test.ts） |
| SEC-02 | 教师跳过安全员复核 | 教师通过第一级后再次审批；在安全员复核前尝试确认领用 | 均被拒绝；状态保持待安全员复核 | 通过（集成测试 security.test.ts） |
| SEC-03 | 重复审批 | 教师在已通过后重复提交同意 | 被拒绝；审批记录不增加 | 通过（集成测试 workflow.test.ts、security.test.ts） |
| SEC-04 | 非本人查看申请 | `student_sec` 打开 student01 的 RQ-2026-001 详情 | `canView` 为 false，页面拒绝展示 | 通过（集成测试 security.test.ts） |
| SEC-05 | 非本人撤回申请 | `student_sec` 调用 student01 申请的撤回 | 被拒绝，提示只能撤回自己的申请 | 通过（集成测试 security.test.ts） |
| SEC-06 | 学生访问后台 | 学生访问 `/admin`、`/admin/users`、`/admin/permissions`、`/reports` | 均显示 403 无权访问页面，不渲染后台数据 | 通过（页面守卫 + 本次 Playwright 浏览器复核） |
| SEC-07 | 学生创建管理员用户 | `student_sec` 调用用户创建服务 | 被拒绝，提示没有用户管理权限 | 通过（集成测试 security.test.ts） |
| SEC-08 | 普通用户调用批次入库 | `student_sec` 调用批次入库服务 | 被拒绝，提示没有批次入库权限 | 通过（集成测试 security.test.ts） |
| SEC-09 | 非安全员处理预警 | 学生、教师调用预警处理服务 | 均被拒绝，提示无权处理预警 | 通过（集成测试 security.test.ts） |
| SEC-10 | 非安全员推进废液 | 教师、学生调用废液暂存 | 均被拒绝，提示无权推进废液处置状态 | 通过（集成测试 security.test.ts） |
| SEC-11 | 会话失效后操作 | 管理员重置用户密码；旧会话携带旧 `sessionVersion` 再次访问 | 旧版本会话校验失败并被重定向登录页 | 通过（session.test.ts + security.test.ts 会话版本 + 本次 Playwright 会话失效复核） |
| SEC-12 | L3 预警直接解决 | 安全员对 L3 OPEN 预警提交 RESOLVE | 被拒绝；必须走过期批次报废处置 | 通过（集成测试 security.test.ts） |
| SEC-13 | L3/过期锁定批次领用 | 学生对 `B-KCN-02`（EXPIRED_LOCKED）提交申请 | 被拒绝，提示批次已锁定或不可领用 | 通过（集成测试 workflow.test.ts） |
| SEC-14 | 已在库但已过期批次领用 | 学生对状态为 IN_STOCK 但有效期已过的测试批次提交申请 | 被拒绝，提示批次已过期禁止新建领用 | 通过（集成测试 security.test.ts） |
| SEC-15 | 超出单次额度 | 高危等级学生单次申请 0.200（上限 0.100） | 被拒绝，提示超过单次领用额度 | 通过（集成测试 workflow.test.ts、security.test.ts） |
| SEC-16 | 负数/零数量 | 提交负数量领用、负数量入库、零数量废液 | 均被拒绝，提示必须为正数或非负数 | 通过（集成测试 security.test.ts） |
| SEC-17 | 废液状态越级 | 未暂存直接移交；未移交直接处置 | 被拒绝，状态机只允许逐级流转 | 通过（waste.test.ts 状态链） |
| SEC-18 | 越权创建报废记录 | 教师、学生调用过期批次报废创建 | 被拒绝，提示没有过期批次报废权限 | 通过（集成测试 security.test.ts） |
| SEC-19 | 审计日志篡改 | 直接对 AuditLog 执行 UPDATE / DELETE | 数据库触发器拒绝，原始记录不变 | 通过（集成测试 security.test.ts + 迁移） |
| SEC-20 | 停用/重置密码后的会话 | 管理员停用用户或重置密码，`sessionVersion` 自增 | JWT 中旧版本不再有效 | 通过（security.test.ts + isSessionCurrent 单元测试） |

## 四、输入与查询参数校验

| 检查项 | 现状 | 结果 |
|---|---|---|
| 表单参数 | 登录、化学品、用户、批次、领用、审批、使用、废液、预警、角色权限、规则配置的 Server Action 均使用 zod 或服务层严格解析 | 通过 |
| 查询参数 | 报表、审计日志、用户、化学品、批次、领用、使用、废液筛选的日期、关键词、页码等使用 zod 收敛；枚举值通过白名单校验 | 通过 |
| 文本长度 | 用户名、姓名、密码、批次号、审批意见、废液备注等均设置长度上限 | 通过 |
| 数量 | 领用、入库、使用、废液数量要求非负/正数且最多三位小数；服务层二次校验库存、过期、额度与阈值 | 通过 |
| 字符串注入 | 全部数据库访问使用 Prisma 参数化查询，无拼接 SQL | 通过（静态检查） |
| 文件上传 | 本期未实现文件上传，不存在上传接口 | 不适用 |
| 危险操作二次确认 | 审批、驳回、领用、停用、报废、废液处置均有确认对话框 | 通过（第 17 步） |

## 五、会话与敏感信息

| 检查项 | 实现/证据 | 结果 |
|---|---|---|
| 会话 Cookie | `src/auth.ts` 配置 `httpOnly: true`、`sameSite: "lax"`、`secure: isProduction`、`path: "/"` | 通过（代码审查） |
| 登录失败提示 | 账号不存在、密码错误、账号停用均返回“用户名或密码错误”，不泄露账号是否存在 | 通过（第 15 步浏览器停用账号测试 + 代码审查） |
| 密码存储 | bcrypt 哈希，数据库只保存 `passwordHash`，session/JWT 不包含该字段 | 通过（代码审查） |
| 客户端敏感字段 | 全局检索 `passwordHash` 仅出现在 `src/auth.ts`、`src/lib/services/user.service.ts` 等服务端文件；页面和客户端组件不选择该字段 | 通过 |
| 退出登录 | `logoutAction` 调用 `signOut({ redirectTo: "/login" })`，清理会话 Cookie | 通过（代码审查 + 第 17 步退出按钮走查） |
| 停用/重置后旧会话 | `sessionVersion` 递增，`getCurrentUser` 每次请求与数据库比对 | 通过（单元/集成测试 + 历史浏览器 session-invalidation-check.mjs） |
| 隐藏密钥 | `AUTH_SECRET`、`CRON_SECRET` 仅从环境变量读取，不在客户端或响应中返回 | 通过（代码审查） |
| `.env` 入库 | `.gitignore` 忽略 `.env*`，仅保留 `.env.example` | 通过（`.gitignore` 检查） |
| 错误页 | 根/工作台错误边界仅显示通用提示，控制台只记录 `error.digest`，不输出堆栈 | 通过（代码审查） |
| 登录页/管理页数据 | 用户列表不选择 `passwordHash`，用户创建只返回状态或错误，不返回完整用户对象 | 通过（代码审查） |

## 六、审计日志不可修改或删除

1. 新增迁移 `prisma/migrations/20270102000000_audit_log_immutable/migration.sql`。
2. 在 PostgreSQL 的 `AuditLog` 表上创建 `BEFORE UPDATE` 和 `BEFORE DELETE` 触发器，命中时抛出异常。
3. 种子脚本从 `upsert` 改为“存在则跳过、缺失才插入”，以适配追加写约束。
4. 集成测试 SEC-19 实际执行 Prisma `update` 与 `delete`，均被数据库拒绝，原记录不变。

## 七、绕过 Service 的 Prisma 写操作检查

检查范围：`src/app`、`src/actions`、`src/components` 下所有 `.ts` / `.tsx` 文件（排除 `src/generated`）。

检查模式：

```text
prisma.<model>.(create|createMany|update|updateMany|upsert|delete|deleteMany)
tx.<model>.(create|createMany|update|updateMany|upsert|delete|deleteMany)
```

结果：无匹配。页面与 Server Action 均通过 `src/lib/services` 执行写操作；数据库写入集中在服务层。管理后台的权限、审批规则、额度规则、用户、化学品写入已从 Action 收敛到 `permission.service`、`rule.service`、`user.service`、`chemical.service`。

## 八、本轮安全加固改动

- 新增 `permission.service.ts`、`rule.service.ts`、`user.service.ts`，将后台写操作从 Server Action 收敛到服务层。
- `chemical.service.ts` 新增化学品创建、更新、停用/启用服务。
- `batch.service.ts` 的 `inboundBatch` 增加 `batch:inbound` 权限二次校验。
- `warning.service.ts` 的 `handleAlert` 增加 `warning:manage` 权限二次校验。
- `requisition.ts` 的 `cancelRequisition` 增加 `requisition:cancel` 权限二次校验。
- 新增 `src/lib/domain/session.ts`，集中判断账号状态与会话版本。
- 错误边界不输出完整错误对象。
- `/admin` 后台首页从 `requireUser` 改为 `requireAnyPermission(admin:user / admin:role / admin:rule)`，无后台权限的账号显示无权访问页。
- 审计日志数据库触发器。
- 角色权限、规则配置、批次、领用、使用、预警动作补充 zod 表单校验。
- 列表和筛选查询参数增加长度、页码、日期、枚举收敛。

## 九、结论

- 越权场景 SEC-01～SEC-18 全部被拒绝。
- L3 预警不能直接解决；L3/过期批次不能领用；负数、超量、重复审批均被拦截。
- 审计日志在数据库层只允许追加，修改/删除均被拒绝。
- 页面与 Server Action 未发现绕过服务层的 Prisma 写操作。
- 本步新增安全测试后，单元测试 55 个、集成测试 21 个全部通过。

## 十、残余说明

1. 学生访问 `/admin`、`/admin/users`、`/admin/permissions`、`/reports` 以及会话失效跳转，本轮通过临时 Playwright 脚本与实际登录会话复核通过，页面均显示 403 无权访问；脚本依赖 `playwright-core`，未纳入仓库依赖。
2. Next.js 16 的流式渲染下，`forbidden()` 展示 403 无权访问页面时 HTTP 响应头可能仍为 200；页面未渲染任何后台数据，服务端权限校验仍然生效。若部署环境要求严格 HTTP 403，可在代理层增加一层粗粒度路由守卫。
3. `/api/health` 为公开探活接口，按设计不鉴权，但只返回服务状态，不返回用户或密钥信息。
4. 本期未实现文件上传，因此不存在文件类型、大小、路径穿越相关风险；后续增加上传时需补充校验。
5. 管理后台的浏览器页面走查仍建议在答辩前按第 17 步截图环境再执行一遍，以覆盖最新 UI。
