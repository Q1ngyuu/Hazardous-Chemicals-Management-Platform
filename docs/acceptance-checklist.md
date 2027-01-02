# 中期验收清单

## 验收范围与判定口径

- 对照对象：开题报告功能模块 5.1～5.8、三大创新点、四类角色、三级预警、审批矩阵与测试要求。
- 状态定义：
  - **已实现**：功能、页面、服务端规则与验证证据齐全；
  - **部分实现**：核心能力已实现，但存在明确边界或未在仓库内固化的验证；
  - **未实现**：当前版本未提供，并在“说明/后续”中给出原因与处理计划。
- 证据位置：页面源码、服务层、`tests/`、`docs/`、`docs/screenshots/`。
- 版本：`v1.0-midterm`。

## 1. 开题报告功能模块 5.1～5.8

| 模块 | 验收点 | 状态 | 页面 / 文件 | 验证方式 | 说明 |
|---|---|---|---|---|---|
| 5.1 登录与权限 | 用户名密码登录、bcrypt 校验、统一失败提示 | 已实现 | `/login`、`src/auth.ts`、`src/actions/auth.ts` | 手工/浏览器登录、`tests/security` 历史浏览器检查 | 账号不存在/密码错误/停用统一“用户名或密码错误” |
| 5.1 登录与权限 | 四类角色与 Session/JWT | 已实现 | `src/lib/auth.ts`、`src/lib/domain/session.ts` | 55 个单元测试中的会话测试、浏览器四角色登录 | 含 `sessionVersion`，停用/重置密码后旧会话失效 |
| 5.1 登录与权限 | 权限码、角色权限、后台可配置 | 已实现 | `/admin/permissions`、`src/lib/rbac.ts`、`RolePermission` | `rbac.test.ts`、安全浏览器检查、页面走查 | 默认 24 个权限码、65 条角色权限 |
| 5.1 登录与权限 | 路由保护、403 页面、后台入口保护 | 已实现 | `src/proxy.ts`、`src/app/forbidden.tsx`、`src/app/(dashboard)/admin/page.tsx` | 安全浏览器检查：学生访问 `/admin`、`/admin/users` 等均显示 403 | 403 页面内容正确；Next 16 流式渲染下 HTTP 状态可能为 200，见 `security-test.md` 说明 |
| 5.1 登录与权限 | 退出登录与会话清理 | 已实现 | 顶部栏退出、`src/actions/auth.ts` | 代码审查、第 17 步走查 | `signOut({ redirectTo: "/login" })` |
| 5.2 化学品与批次 | 化学品分类分级、增改、停用保护 | 已实现 | `/chemicals`、`/chemicals/new`、`/chemicals/[id]/edit` | 页面走查、`chemical-validator.test.ts`、历史模块冒烟 | 停用前检查可用/待处置批次 |
| 5.2 化学品与批次 | 批次入库、批次号唯一、流水、库存调整 | 已实现 | `/batches/new`、`/batches/[id]`、`batch.service.ts` | 集成测试 `workflow.test.ts`（入库、扣减、回库、流水）、页面走查 | 管理员库存调整需原因与 `ADJUST` 流水 |
| 5.2 化学品与批次 | 批次状态：在库/耗尽/过期锁定/已处置 | 已实现 | `state-machine.ts`、`batch.service.ts` | `state-machine.test.ts`、集成测试、页面截图 | 过期批次禁止领用与出库 |
| 5.3 领用申请 | 提交申请、当日编号、库存/过期/额度校验 | 已实现 | `/requisitions/new`、`requisition.ts` | 集成测试 `workflow.test.ts`、`security.test.ts`、`quota.test.ts` | 申请号 `RQ-YYYYMMDD-NNNN` |
| 5.3 领用申请 | 学生/教师/安全员/管理员默认可见范围与撤回 | 已实现 | `/requisitions`、`/requisitions/[id]`、`requisition-query.service.ts` | 集成测试非本人查看/撤回、历史浏览器可见性检查 | 学生仅本人；教师按审批链；安全员/管理员全部 |
| 5.3 领用申请 | 驳回回退与额度释放 | 已实现 | `/approvals`、`requisition.ts` | 集成测试“教师驳回后申请回退、释放月度额度” | 驳回原因必填 |
| 5.4 多级审批 | 普通级教师单级、管制/高危教师→安全员 | 已实现 | `/approvals`、`lifecycle.ts`、`ApprovalRule` | `lifecycle.test.ts`、集成测试、浏览器审批走查 | 默认审批矩阵见 `design/rbac.md` |
| 5.4 多级审批 | 动态审批链、管理员显式步骤、审批留痕 | 已实现 | `/admin/rules`、`ApprovalRecord` | 集成测试、后台规则页面走查 | 审批记录 `(requisitionId, step)` 唯一 |
| 5.4 多级审批 | 越权审批、跳步、重复审批、本人审批拦截 | 已实现 | `requisition.ts`、`rbac.ts` | 集成测试 `security.test.ts`、`workflow.test.ts` | 条件更新与角色/步骤校验 |
| 5.5 确认领用与库存 | 确认领用、库存扣减、`REQUISITION_OUT` 流水 | 已实现 | `/requisitions/[id]`、`requisition.ts` | 集成测试、页面走查 | 申请人/安全员/管理员可确认；过期或库存不足拒绝 |
| 5.5 确认领用与库存 | 批次耗尽 `EXHAUSTED` 与库存不足拦截 | 已实现 | `requisition.ts`、`batch.service.ts` | 集成测试库存校验、状态机测试 | 事务内二次校验 |
| 5.6 使用登记 | 实际使用量、自动余量回库、`RETURN` 流水 | 已实现 | `/requisitions/[id]`、`requisition.ts` | 集成测试“使用登记余量回库”、页面走查 | 回库量 = 申请量 - 使用量；0 用量必须填写原因 |
| 5.6 使用登记 | 使用日期、备注、使用记录追溯 | 已实现 | `/usage`、`/requisitions/[id]` | 页面走查、集成测试 | 使用记录关联申请与操作人 |
| 5.7 过期预警 | 30/7 天阈值与 L1/L2/L3 边界 | 已实现 | `src/lib/domain/warning.ts`、`/warnings` | `warning.test.ts`（31/30/8/7/0/-1） | 按 Asia/Shanghai 自然日计算 |
| 5.7 过期预警 | 预警扫描、去重、过期批次锁定 | 已实现 | `/api/cron/warnings`、`warning.service.ts` | 集成测试、第 16 步接口幂等验证、页面走查 | 同批次同级别唯一；L3 自动锁定 |
| 5.7 过期预警 | 确认/解决状态链、L3 禁止直解 | 已实现 | `/warnings`、`warning.service.ts` | `state-machine.test.ts`、集成测试 `security.test.ts` | L3 必须走过期批次报废 |
| 5.7 过期预警 | 定时任务 Bearer 鉴权与最近扫描时间 | 已实现 | `/api/cron/warnings`、工作台扫描卡片 | 第 16 步验证、代码审查 | 未配置 `CRON_SECRET` 返回 401 |
| 5.8 废液回收 | 废液登记、来源关联、`WF` 编号 | 已实现 | `/waste/new`、`/waste` | 页面走查、集成测试 | 关联使用记录/批次自动带出 |
| 5.8 废液回收 | 暂存→移交→处置顺序状态流转 | 已实现 | `/waste/[id]`、`waste.service.ts` | `waste.test.ts`、集成测试、页面走查 | 跳步拒绝；仅安全员/管理员推进 |
| 5.8 废液回收 | 过期批次报废、`DISPOSED`/`SCRAP`/预警关闭 | 已实现 | `/warnings`、`/waste/[id]` | 集成测试 `workflow.test.ts`、`security.test.ts`、页面走查 | 非过期批次不自动改变 |
| 5.8 废液回收 | 统计报表、CSV 导出、审计日志 | 已实现 | `/reports`、`/audit-logs`、`/api/reports/export` | 页面走查、第 15 步导出验证、集成测试审计不可变 | 报表查看默认教师/安全员/管理员；导出默认管理员 |

## 2. 三大创新点

| 创新点 | 验收点 | 状态 | 证据 | 说明 |
|---|---|---|---|---|
| 创新点 1：全生命周期状态机 | 领用/批次/废液/预警状态集中定义 | 已实现 | `src/lib/domain/state-machine.ts`、`docs/design/state-machine.md` | 状态机测试与集成测试验证合法/非法流转 |
| 创新点 1：全生命周期状态机 | 条件更新防并发、事务内副作用 | 已实现 | `requisition.ts`、`batch.service.ts`、`waste.service.ts` | 重复审批/领用、库存流水一致性 |
| 创新点 2：批次级三级预警 | 30/7 天阈值、L1 蓝/L2 橙/L3 红 | 已实现 | `warning.ts`、`/warnings`、截图 `06-warnings.png` | 单元测试覆盖全部边界 |
| 创新点 2：批次级三级预警 | 过期自动锁定、L3 必须处置关闭 | 已实现 | `warning.service.ts`、`syncWarnings`、集成测试 | 与领用/出库/报废联动 |
| 创新点 3：分类分级 RBAC | 角色×权限×危险等级、动态审批链 | 已实现 | `rbac.ts`、`ApprovalRule`、`QuotaRule`、`/admin/rules` | 管理员默认不自动进入审批链 |
| 创新点 3：分类分级 RBAC | 服务端强制、服务层二次校验 | 已实现 | `requirePermission`、各 service、`docs/security-test.md` | 页面隐藏按钮不作为安全边界 |

## 3. 四类角色

| 角色 | 验收点 | 状态 | 验证 |
|---|---|---|---|
| 学生 | 提交/撤回领用、使用登记、废液登记、预警只读 | 已实现 | 集成测试、四角色登录、页面截图 |
| 教师 | 学生能力 + 教师步骤审批 + 报表查看 | 已实现 | 集成测试教师审批、工作台、审批待办 |
| 安全员 | 化学品管理、批次入库、安全复核、预警、废液、报表、审计 | 已实现 | 集成测试安全复核、预警处置、废液推进、页面截图 |
| 管理员 | 全权限、用户/权限/规则配置、库存调整、报表导出 | 已实现 | 后台页面、集成测试、导出验证 |

## 4. 三级预警与审批矩阵

| 验收项 | 状态 | 证据 | 说明 |
|---|---|---|---|
| L1：8～30 天蓝色提示 | 已实现 | `warning.test.ts`、预警页 L1 分组 | 30 天包含在 L1 |
| L2：0～7 天橙色预警 | 已实现 | `warning.test.ts`、预警页 L2 分组 | 0 天仍在 L2 |
| L3：小于 0 天红色锁定 | 已实现 | `warning.test.ts`、L3 批次锁定 | L3 不可直接解决 |
| 普通级：教师单级审批 | 已实现 | `lifecycle.test.ts`、集成测试 | 默认规则 |
| 管制级/高危级：教师→安全员 | 已实现 | 集成测试 `workflow.test.ts`、审批页 | 高危额度更严 |
| 管理员显式加入审批链 | 已实现 | `/admin/rules`、`PENDING_ADMIN` | 默认不自动进入 |
| 自定义额度：角色×危险等级 | 已实现 | `/admin/rules`、12 条种子规则 | 普通级 ≥ 管制级 ≥ 高危级 |

## 5. 测试要求

| 验收项 | 状态 | 证据 | 说明 |
|---|---|---|---|
| 单元测试 | 已实现 | `npm test`：10 文件、55 用例 | 与 21 个集成用例合计 76 个自动化用例 |
| 集成测试 | 已实现 | `npm run test:integration`：2 文件、21 用例 | 独立 `lab_chem_test` |
| 黑盒测试用例 | 已实现 | `docs/test-cases.md`：30 条 | 部分场景标注“待人工执行”，未伪造 |
| 安全越权测试 | 已实现 | `docs/security-test.md`：20 个场景 | 集成测试 + 浏览器复核 |
| Playwright E2E 脚本入库 | 部分实现 | 临时浏览器走查记录 | 浏览器脚本曾用于验收，但未作为依赖/脚本纳入仓库；后续补 `test:e2e` |
| 数据库集成测试不 mock | 已实现 | `tests/integration/`、`lab_chem_test` | 真实 PostgreSQL，`TEST_DATABASE_URL` |

## 6. 部署与文档

| 验收项 | 状态 | 证据 | 说明 |
|---|---|---|---|
| 本地 PostgreSQL + `npm run dev` | 已实现 | README 快速开始、空库 `lab_chem_fresh` 验证 | 主路径 |
| 本地生产 `npm run build && npm start` | 已实现 | 空库生产启动、四角色登录 | 未启用 standalone |
| Dockerfile 多阶段 | 已实现（配置） | `Dockerfile`、`docker compose config --quiet` 通过 | 镜像构建未执行：本机 Docker Desktop 守护进程不可用（WSL2 未安装） |
| Compose db+app | 已实现（配置） | `docker-compose.yml`：postgres:16、健康检查、卷、depends_on、启动迁移、环境变量强制 | 同上，未实际 `docker compose up` |
| 空数据库迁移→seed→启动 | 已实现 | `lab_chem_fresh`：6 迁移、seed、四角色登录 | 生产启动使用 `next start` |
| README 完整 | 已实现 | 项目简介、架构图、环境、快速开始、账号/演示数据、脚本、矩阵、目录、预警、部署、FAQ、截图 | 见 `README.md` |
| 设计文档 | 已实现 | `docs/design/architecture.md`、`database.md`、`state-machine.md`、`rbac.md` | 含 mermaid |
| 演示脚本 | 已实现 | `docs/demo-script.md` | 12～15 分钟顺序 |
| 论文素材 | 已实现 | `docs/thesis-assets.md` | 表清单、状态图、权限矩阵、测试统计、截图 |
| 项目截图 | 已实现 | `docs/screenshots/01-login.png`～`08-requisitions.png` | 生产构建 1366×768 |

## 7. 未实现 / 部分实现与后续

以下项目未实现或有环境限制，均给出原因与后续处理，不留未解释缺口。

| 项目 | 状态 | 原因/影响 | 后续 |
|---|---|---|---|
| 仓库内 Playwright E2E 脚本 | 部分实现 | 浏览器走查使用临时脚本，未纳入项目依赖；当前已有 55 单元 + 21 集成 + 30 黑盒 + 20 安全场景 | 增加 `playwright` 依赖、`scripts/e2e` 与 `test:e2e`，覆盖演示脚本 14 步 |
| Docker 实际镜像构建/Compose 启动 | 部分实现 | 本机 Docker Desktop 守护进程不可用（WSL2 未安装，`hypervisor not installed`）；`docker compose config --quiet` 已通过 | 在 Docker 可用机器执行 `docker compose up -d --build`，首次 seed，再补验收记录 |
| 短信/邮件/微信外部通知 | 未实现 | 预警通知为站内工作台 + 预警页 + Cron 扫描，未接第三方通道 | 论文可说明“站内预警 + 定时扫描”边界；后续接 SMTP/Webhook |
| 移动端 App / 原生客户端 | 未实现 | 本项目是响应式 Web，侧边栏移动端为抽屉；未开发原生 App | 后续做 PWA 或小程序；当前验收以 PC 浏览器 + 移动端 Web 抽屉为准 |
| 文件上传/附件 | 未实现 | 本期范围不含检测报告、MSDS 附件 | 后续增加对象存储与文件类型/大小校验 |
| AI/RAG/LLM 问答 | 未实现 | 明确不在本项目范围，避免与状态机/库存安全边界混淆 | 不纳入中期验收；可作为毕业后扩展 |
| 多实验室/多租户隔离 | 未实现 | 当前为单实验室部署，`User.lab` 仅作信息字段，不做租户隔离 | 后续增加 `labId` 维度与数据权限 |
| 暗色模式 | 未实现 | 需求标注为可选，未投入时间 | 后续基于 `next-themes` 开启 |
| 高可用/微服务/大屏 | 未实现 | 毕业设计范围外的复杂 DevOps 内容 | 不纳入中期验收 |

## 8. 验收结论

- 开题报告 5.1～5.8 功能模块、三大创新点、四类角色、三级预警与审批矩阵均已实现核心功能，并有页面、服务层、单元/集成测试与文档证据。
- 已明确标注的部分实现/未实现项均有原因与后续计划：E2E 脚本入库、Docker 实机验证、外部通知、原生移动端、附件、AI、多租户、暗色模式与复杂 DevOps。
- 自动化测试：55 个单元 + 21 个集成；黑盒用例 30 条；安全场景 20 个；构建通过。
- 空库验证：`lab_chem_fresh` 从零执行 6 个迁移、seed、生产启动；四类角色登录通过。
- 结论：**中期验收通过（存在已说明的部分实现项）**。

## 9. 验收签署

| 项目 | 内容 |
|---|---|
| 验收版本 | `v1.0-midterm` |
| 验收日期 | 2027-01-02 |
| 验收范围 | 功能模块、创新点、角色、预警、审批、测试、部署、文档 |
| 验收结论 | 通过，部分实现项已解释 |
