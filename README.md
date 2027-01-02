# 基于 Next.js 全栈架构的实验室危险化学品管理平台设计与实现

> 本科毕业设计项目
>
> English Title: Design and Implementation of a Laboratory Hazardous Chemicals Management Platform Based on the Next.js Full-Stack Architecture

## 项目简介

本项目面向高校实验室危险化学品管理场景，设计并实现一套基于 Next.js 全栈架构的管理平台，覆盖“采购入库—领用审批—使用登记—废液回收—过期预警”的全生命周期，解决纸质台账与 Excel 登记模式下的四类痛点：

- **库存不清**：台账与实物脱节，存量、批次与去向难以对应；
- **过期无预警**：保质期依靠人工翻查，临期与过期试剂仍可能滞留；
- **领用无留痕**：领用、审批与使用记录不完整，责任难以追溯；
- **废液去向不明**：废液产生、暂存、移交与处置缺少闭环记录。

项目以**全生命周期状态机**串联业务环节，以**批次级保质期分级预警**控制风险，以**分类分级 RBAC**约束操作行为，目标是实现“来源可循、使用可见、去向可溯、状态可控”。

> 当前阶段：工程骨架、数据库模型与演示数据、登录认证、RBAC 后台管理、领用申请与动态多级审批、库存台账、废液、预警、报表等主要业务模块已完成并可端到端运行；化学品目录支持分类分级筛选、详情与停用保护，批次库存已建立每次出入库均有流水的库存台账，预警按 Asia/Shanghai 自然日分级并自动锁定过期批次，领用申请已支持额度校验、当日序号、审批留痕、确认领用、使用登记与余量回库闭环；废液登记已支持来源关联、暂存/移交/处置流转与过期批次报废闭环；状态流转已集中到统一状态机，关键写操作统一通过审计服务落库；四类角色登录后进入各自的数据工作台；统计报表支持多维筛选、分 Tab 展示与 CSV 导出；预警支持 CRON_SECRET 保护的定时扫描、工作台立即扫描与最近扫描时间展示；界面已统一侧边栏/顶部栏、语义徽章、表格、确认对话框、加载与错误边界；单元测试、独立测试库集成测试与黑盒测试用例文档已补齐；安全加固已完成入口鉴权、服务层二次校验、会话版本失效、审计日志数据库层只追加与越权安全测试；部署方面已补齐多阶段 Dockerfile、db+app 的 Compose 配置、本地/生产/Docker 三种启动方式与架构/数据库/状态机/RBAC 设计文档；中期材料已补齐演示脚本、验收清单与论文素材，可进入中期检查；登录页已使用实验室化学主题背景并居中显示登录框；学生改用学号登录，演示账号扩展至 12 个。

## 核心设计

以下三项为论文创新点，也是后续代码实现必须落到实处的设计约束。

### 1. 全生命周期状态机

将化学品从入库到废弃的全过程抽象为状态机，关键状态集中定义，禁止页面直接修改状态。

- **领用单状态**：`PENDING_TEACHER` → `PENDING_SAFETY` → `APPROVED` → `ISSUED` → `USED`
- **领用异常分支**：`REJECTED`、`CANCELLED`
- **批次状态**：`IN_STOCK`、`EXHAUSTED`、`EXPIRED_LOCKED`、`DISPOSED`

状态流转规则统一收口在领域层，由服务层在事务中执行，便于审计与测试。

### 2. 批次级三级保质期预警

以批次为最小管理单元，按自然日计算 `expiryDate` 距离当前日期的剩余天数：

| 等级 | 剩余天数 | 处理策略 |
|---|---|---|
| **L3 过期锁定** | 小于 0 天 | 批次锁定，禁止新建领用与出库 |
| **L2 临近过期预警** | 0～7 天 | 向安全员工作台预警，提示限期处置 |
| **L1 临期提示** | 8～30 天 | 列表提示，建议“先到期先用” |
| 正常 | 大于 30 天 | 正常库存 |

预警阈值默认 30/7 天，支持按化学品单独配置；过期批次在新建领用与出库时均需被服务端拦截。

### 3. 分类分级 RBAC

在“角色—功能”基础上增加危化品等级维度，形成“**角色 × 危化品等级 × 操作**”的三维约束。审批链由 `ApprovalRule` 表配置，默认规则如下：

| 危化品等级 | 默认审批链 |
|---|---|
| `NORMAL` 普通级 | 教师审批 |
| `CONTROLLED` 管制级 | 教师审批 → 安全员复核 |
| `HIGH_RISK` 高危级 | 教师审批 → 安全员复核，额度更严格 |

每个 Server Action 与 Route Handler 入口都必须执行服务端鉴权，不能只依赖界面隐藏按钮。

## 角色说明

| 角色 | 标识 | 主要职责（默认权限） |
|---|---|---|
| 学生 | `STUDENT` | 提交领用申请、进行使用登记、废液登记、查看预警只读提示 |
| 教师 | `TEACHER` | 审批领用申请、掌握使用情况 |
| 安全员 | `SAFETY_OFFICER` | 安全复核、预警处置、废液回收管理、化学品目录维护 |
| 管理员 | `ADMIN` | 用户与角色管理、化学品基础数据、审批规则等后台配置；默认不替代审批，规则显式配置后可审批 |

## 登录与测试账号

统一登录入口：`/login`。登录成功后进入 `/dashboard`，未登录访问受保护页面会跳转登录页。

> 学生统一使用**学号**登录；教师、安全员、管理员使用用户名登录。密码均为 `123456`。

| 登录账号 | 密码 | 姓名 | 角色 | 说明 |
|---|---|---|---|---|
| `2023001001` | `123456` | 张同学 | 学生 | username `student01` |
| `2023001002` | `123456` | 李同学 | 学生 | username `student02` |
| `2023001003` | `123456` | 陈同学 | 学生 | username `student03` |
| `2023001004` | `123456` | 刘同学 | 学生 | username `student04` |
| `2023001005` | `123456` | 周同学 | 学生 | username `student05` |
| `2023001006` | `123456` | 吴同学 | 学生 | username `student06` |
| `teacher01` | `123456` | 王老师 | 教师 |  |
| `teacher02` | `123456` | 李老师 | 教师 |  |
| `safety01` | `123456` | 赵安全 | 安全员 |  |
| `safety02` | `123456` | 钱安全 | 安全员 |  |
| `admin01` | `123456` | 系统管理员 | 管理员 |  |
| `admin02` | `123456` | 系统管理员二 | 管理员 |  |

> 以上账号仅用于本地演示，共 12 个。学生账号不能再使用 `student01`～`student06` 用户名登录；教师/安全员/管理员仍使用用户名。

### 演示数据

`npm run db:seed` 会写入以下可重复使用的演示基线：

- 12 个测试账号（6 名学生、2 名教师、2 名安全员、2 名管理员）、24 个权限码、65 条角色权限；
- 9 种化学品、18 个批次（含 `IN_STOCK`、`EXHAUSTED`、`EXPIRED_LOCKED`）；
- 5 条领用申请：待教师审批、待安全员复核、已通过、已领用、已完成；
- 4 条废液记录：已产生、已暂存、已移交、已处置；
- 3 条预警：L1 已确认、L2 OPEN、L3 OPEN；
- 3 条审批规则、12 条角色×等级额度规则，以及用于审计时间线展示的演示审计日志。

种子脚本使用固定 ID/编号并采用幂等方式写入。重复执行会恢复演示账号密码与演示业务数据，但不会修改或删除已有审计日志（审计日志为只追加）；因此生产环境不建议执行演示种子。

## 功能规划

1. **化学品与批次库存**：化学品分类分级登记、批次入库、库存实时查询与批次台账；
2. **保质期预警**：三级预警列表、预警处置与过期锁定；
3. **领用申请与多级审批**：领用申请、额度校验、教师审批、安全员复核与审批留痕；
4. **使用登记**：实际用量登记、剩余量回库与使用留痕；
5. **废液回收**：废液产生、暂存、移交与处置登记，形成从领用到废弃的闭环；
6. **安全审计与统计报表**：关键写操作审计日志，按化学品、批次、责任人、时间等维度查询统计；
7. **用户与权限管理**：账号管理、角色分配、审批规则与基础数据维护。

## 功能模块与角色权限矩阵

下表是**默认角色权限**；运行时以 `RolePermission` 表为准，管理员可在后台调整。`✓` 表示默认允许，`—` 表示默认不允许。

| 模块 / 能力 | 学生 | 教师 | 安全员 | 管理员 |
|---|:---:|:---:|:---:|:---:|
| 化学品查看 | ✓ | ✓ | ✓ | ✓ |
| 化学品管理（新增/编辑/启停） | — | — | ✓ | ✓ |
| 批次查看 | ✓ | ✓ | ✓ | ✓ |
| 批次入库 | — | — | ✓ | ✓ |
| 库存调整 | — | — | — | ✓ |
| 领用申请提交/撤回 | ✓ | ✓ | ✓ | ✓ |
| 教师步骤审批 | — | ✓ | — | ✓（需审批链显式配置） |
| 安全员步骤复核 | — | — | ✓ | ✓（需审批链显式配置） |
| 确认领用 | — | — | ✓ | ✓ |
| 使用登记 | ✓ | ✓ | ✓ | ✓ |
| 废液登记 | ✓ | ✓ | ✓ | ✓ |
| 废液暂存/移交/处置 | — | — | ✓ | ✓ |
| 预警查看 | ✓ | ✓ | ✓ | ✓ |
| 预警处理/扫描 | — | — | ✓ | ✓ |
| 统计报表查看 | — | ✓ | ✓ | ✓ |
| CSV 报表导出 | — | — | — | ✓ |
| 审计日志查看 | — | — | ✓ | ✓ |
| 用户管理 | — | — | — | ✓ |
| 角色权限配置 | — | — | — | ✓ |
| 审批链/额度规则配置 | — | — | — | ✓ |

说明：

- 管理员默认拥有全部权限码，但默认审批链只包含教师/安全员；只有把 `ADMIN` 显式加入某危险等级的审批链，管理员才进入该步骤审批。
- 确认领用由安全员/管理员执行；学生不能确认领用，非本人不能撤回他人申请。
- 详细权限码、危险等级审批链与额度矩阵见 [docs/design/rbac.md](docs/design/rbac.md)。

## 技术栈与架构

- **框架**：Next.js（App Router）+ React + TypeScript
- **样式与组件**：Tailwind CSS + shadcn/ui
- **数据访问**：Prisma ORM + PostgreSQL
- **认证与会话**：Auth.js v5（Credentials Provider + JWT）
- **服务端逻辑**：Server Actions + Route Handlers
- **测试**：Vitest
- **辅助库**：Zod、bcryptjs、date-fns、lucide-react、sonner、recharts

系统按四层组织：

1. **表现层**：App Router 页面与组件，按角色适配工作台；
2. **接口/动作层**：Server Actions 与 Route Handlers，统一校验与鉴权入口；
3. **服务层**：领用审批、库存扣减、预警判定、状态机流转、额度控制等业务规则；
4. **数据访问层**：Prisma Client 访问 PostgreSQL，事务保证库存与流水一致。

```mermaid
flowchart TB
  subgraph P["表现层"]
    UI["App Router 页面 / 布局 / 客户端组件"]
  end
  subgraph A["接口/动作层"]
    SA["Server Actions"]
    RH["Route Handlers<br/>CSV / Cron / Health / Auth"]
    PX["Proxy 路由会话保护"]
  end
  subgraph S["服务与领域层"]
    SVC["业务服务<br/>领用 / 批次 / 预警 / 废液 / 报表 / 用户 / 规则"]
    DOM["领域规则<br/>状态机 / 预警等级 / 额度 / 编号 / 会话"]
  end
  subgraph D["数据访问层"]
    PRISMA["Prisma Client<br/>事务 / 条件更新"]
    PG[("PostgreSQL 16")]
  end
  UI --> SA
  UI --> RH
  PX --> UI
  SA --> SVC
  RH --> SVC
  SVC --> DOM
  SVC --> PRISMA
  PRISMA --> PG
```

更详细的分层职责、请求时序与部署拓扑见 [docs/design/architecture.md](docs/design/architecture.md)。

## 认证与权限（已实现）

- 登录使用 Auth.js v5 的 Credentials Provider；密码通过 bcrypt 校验，登录失败统一提示“用户名或密码错误”。
- 会话采用 JWT，保存 `userId`（`sub`）、`role`、`name`、`username` 与 `sessionVersion`；会话 Cookie 设置 `httpOnly`、`sameSite=lax`，生产环境启用 `secure`。
- 管理员重置密码或停用账号时会递增 `sessionVersion`，旧会话在下一次请求时立即失效；重新登录后使用新的会话版本。
- 服务端统一封装位于 `src/lib/auth.ts`：`getCurrentUser()`、`requireUser()`、`requireRole(...roles)`、`requirePermission(code)`、`logout()`。
- 路由保护由 `src/proxy.ts`（Next.js 16 中 middleware 的替代机制）与 `(dashboard)/layout.tsx` 共同完成；`/admin` 额外要求拥有至少一个后台管理权限（`admin:user`、`admin:role`、`admin:rule`）。
- 左侧菜单按 `RolePermission` 权限码展示；真正的权限校验在服务端完成，不依赖菜单隐藏。
- RBAC 权限来源为 `Permission + RolePermission` 表，`src/lib/rbac.ts` 提供 `hasPermission()`、`can()`、`canRequisition()`、`canApproveStep()`、`getApprovalChain()`、`getInitialRequisitionStatus()` 与 `createRbac()`。
- 角色权限码在进程内缓存 30 秒；后台保存角色权限后会立即使缓存失效，菜单与页面权限在重新渲染后生效。
- 无权限访问页面时通过 `forbidden()` 渲染 403 页面，而不是静默失败或跳回工作台。
- 后续新增的每个业务 Server Action 与 Route Handler 入口都必须调用 `requireUser` / `requireRole` / `requirePermission`。
- 为兼容 Next.js 16.5.3 与 Auth.js 的会话读取及权限重定向行为，当前关闭 `cacheComponents`，采用常规动态服务端渲染。

> 当前化学品、批次、领用、审批、使用、废液、预警、报表、审计、后台管理与认证模块均已实现基础功能；后续可继续补充高级筛选、批量操作与更完整的自动化测试。

## 后台管理（已实现）

- `/admin/users`：用户搜索与分页、新增用户（用户名、姓名、学号、角色、院系/实验室、初始密码）、启用/禁用、重置密码；**学生账号必须填写学号**，学生统一使用学号登录；当前登录管理员不能被停用（前端禁用 + 服务端拦截），停用账号无法登录。
- `/admin/permissions`：按角色勾选/取消权限码，覆盖化学品管理、批次入库、领用申请、审批、使用登记、废液处置、预警处置、报表导出、审计查看、用户管理、权限配置、规则配置等；管理员必须保留“权限配置”权限，避免自我锁死。
- `/admin/rules`：维护 `ApprovalRule`（按危化品等级配置有序审批角色并预览审批链，角色支持教师、安全员与管理员）与 `QuotaRule`（等级 × 角色的单次/月度额度，校验普通级 ≥ 管制级 ≥ 高危级）。
- 后台所有写操作均写入 `AuditLog`，涉及新增/停用/启用用户、重置密码、更新角色权限、更新审批链与更新额度规则。
- 领用申请与审批页面已实现；`getApprovalChain()` / `canApproveStep()` 按 `ApprovalRule` 动态解析，修改审批链后新建申请会直接按新链条流转（已通过端到端测试验证）。

## 化学品目录（已实现）

- `/chemicals` 列表支持按名称、编码、CAS 搜索，并按类别、危险等级、启用状态筛选与分页；显示名称、CAS、类别、危险等级徽章、单位、默认阈值与启用状态。
- 新增/编辑通过 Server Action + Zod 校验，仅管理员与安全员可操作（`chemical:manage`）；编码唯一；`criticalExpiryDays` 必须严格小于 `nearExpiryDays`，默认值分别为 7 与 30。
- `/chemicals/[id]` 详情页展示基础信息、该化学品的批次列表（批次号、数量、有效期、状态、预警级别）以及历史领用概览。
- 停用前检查是否仍有可用或待处置批次（`availableQuantity > 0` 且状态为 `IN_STOCK` / `EXPIRED_LOCKED`），有则提示先处置；停用后不能新建该化学品的批次和领用。
- 化学品列表、新增、编辑、详情使用 sonner 统一成功 toast 与错误 toast，补齐空状态提示。

## 批次库存与库存台账（已实现）

- `/batches` 支持按化学品名称/编码、批次号、状态、预警级别筛选与分页，显示批次号、化学品、危险等级、可用量/初始量、单位、库位、有效期、剩余天数、状态与预警徽章。
- `/batches/new` 仅管理员与安全员可入库；选择化学品后自动带出单位与预警阈值，填写批次号、生产日期（可选）、有效期、入库数量、供应商、库位、保管人与备注。
- 入库校验：数量大于 0、有效期晚于生产日期、化学品已启用、同一化学品下批次号唯一；同一事务内创建 Batch（`availableQuantity = initialQuantity`，`status = IN_STOCK`）、写入 `INBOUND` 库存流水并写审计日志。
- `/batches/[id]` 展示批次信息、剩余天数与预警级别、库存流水时间线、关联领用记录与废液记录。
- `availableQuantity` 为唯一可用量口径；库存调整（`ADJUST`）仅管理员可操作，必须填写原因并写入流水与审计日志，页面不提供直接修改数量字段。
- 服务层位于 `src/lib/services/batch.service.ts` 与 `chemical.service.ts`，返回页面的是普通对象，金额/数量 Decimal 已转换为字符串；学生与教师只能查看批次。

## 过期预警与过期锁定（已实现）

- 领域逻辑位于 `src/lib/domain/warning.ts`：`getRemainingDays()` 与 `getWarningLevel()` 按 `Asia/Shanghai` 自然日计算并忽略时分秒；`< 0` 为 L3，`0 ≤ 剩余 ≤ criticalExpiryDays` 为 L2，`criticalExpiryDays < 剩余 ≤ nearExpiryDays` 为 L1，其余为 `NORMAL`（无预警）。
- `/warnings` 按 L1/L2/L3 分组展示化学品名、批次号、库位、数量、有效期、剩余天数、批次状态与预警状态；支持按等级、处理状态筛选。
- `syncWarnings()` 扫描可用量大于 0 且未处置的批次（`IN_STOCK` / `EXPIRED_LOCKED`），同批次同级别只创建一条 Alert；已存在记录保留其状态，级别变化时按新级别新建；L3 同步将批次设置为 `EXPIRED_LOCKED`。
- `/warnings` 提供“立即同步预警”按钮（管理员/安全员可用）；学生只读并显示只读提示，教师只读，确认与解决操作仅安全员/管理员可用。
- 预警“确认”与 L1/L2 “标记已解决”均要求填写备注/处理说明；L3 过期锁定预警不能在预警页直接解决，只能等待后续过期批次处置流程关闭。
- 新增领用申请与确认领用服务均同时按当前日期与批次状态双重校验过期，过期或锁定批次会被拒绝并给出原因。

## 领用申请与额度校验（已实现）

- `/requisitions/new`：选择化学品后只展示状态 `IN_STOCK`、`availableQuantity > 0` 且未过期的批次；展示当前库存、有效期、剩余天数、预警级别、单次额度、本月已用/月额度/剩余，以及项目和预计归还日期输入。
- 提交校验在 Serializable 事务内执行：`requisition:create` 权限、化学品已启用、批次状态/库存/日期（L3 直接拒绝）、数量大于 0、同危险等级本月非 `REJECTED`/`CANCELLED` 申请累计 + 本次数量 ≤ `maxPerMonth`、本次 ≤ `maxPerRequest`；未配置 `QuotaRule` 时按默认值（普通 1/5、管制 0.5/2、高危 0.1/0.5）校验并在页面提示。
- 申请号格式为 `RQ-YYYYMMDD-NNNN`（Asia/Shanghai 当日序号），事务内读取当日最大序号并依赖 `requisitionNo` 唯一约束，冲突时自动重试。
- 创建申请时按当前审批链首步计算初始状态（默认普通级为 `PENDING_TEACHER`），`currentStep=1`，并写审计日志。
- `/requisitions`：学生只看本人申请；教师看本人申请及审批链包含教师的申请；安全员/管理员看全部；支持搜索、状态筛选、分页、状态徽章与审批进度显示。
- `/requisitions/[id]`：展示申请信息、状态时间线与操作入口；仅申请人可撤回待审批申请（含 `PENDING_ADMIN`），越权查看返回 403，被驳回可查看原因。

## 多级审批与审批留痕（已实现）

- `/approvals` 只列出当前用户角色可审批且状态与审批链当前步骤匹配的待办，按提交时间升序；显示申请摘要、当前步骤与“当前待谁审批”。
- 审批动作在事务内读取 `ApprovalRule.approverRoles`，校验当前步骤角色、审批权限与“审批人不是申请人”；使用 `where id + status + currentStep` 条件更新防重复与并发审批。
- `APPROVE` 写 `ApprovalRecord`；若非最后一步则 `currentStep + 1` 并进入下一步对应状态，最后一步置为 `APPROVED`；`REJECT` 必须填写原因，状态置为 `REJECTED` 并终止后续审批。
- 审批链支持显式配置 `ADMIN`；管理员在默认链中只读、不能替代审批，规则包含管理员步骤时该步骤状态为 `PENDING_ADMIN`，由管理员审批。
- 批准/驳回表单使用 `useActionState` 显示校验错误或并发冲突信息。
- `/requisitions/[id]` 的审批时间线展示步骤、审批角色、审批人、动作、意见与时间；审批动作写审计日志。

## 确认领用、库存扣减与使用登记回库（已实现）

- `/requisitions/[id]` 对 `APPROVED` 申请展示“确认领用”按钮，申请人本人、管理员或安全员可操作；服务端在 Serializable 事务内再次校验状态、批次状态、有效期与可用量。
- 确认领用时扣减 `Batch.availableQuantity`，归零则置为 `EXHAUSTED`；写入负数 `REQUISITION_OUT` 库存流水与 `balanceAfter`，申请置为 `ISSUED` 并记录 `issuedAt`，同时写审计日志。
- `ISSUED` 申请在详情页展示使用登记表单：填写实际使用量、使用日期与备注；系统按“申请数量 - 实际使用量”计算回库量，实际用量为 0 时必须填写整单退回原因。
- 使用登记在同一事务内创建 `UsageRecord`；回库量大于 0 时加回批次可用量并写入正数 `RETURN` 流水；批次原为 `EXHAUSTED` 时，未过期恢复 `IN_STOCK`，已过期置为 `EXPIRED_LOCKED`。
- 领用确认与使用登记均使用条件更新防止重复操作，事务失败全部回滚；使用登记后申请置为 `USED` 并记录 `usedAt`。
- `/usage` 列出待登记使用的已领用申请与已登记记录，支持按化学品、时间范围筛选；学生查看本人记录，教师/安全员/管理员查看全部记录，安全员/管理员可进入详情代登记。

## 废液回收与过期批次处置（已实现）

- `/waste` 支持按状态、类别、产生日期范围筛选；展示废液编号、化学品/类别、数量、产生日期、暂存位置、状态、关联批次/申请与创建者。
- `/waste/new` 支持学生、教师、安全员登记废液/废固/废气/废弃试剂；可选择自己的使用记录或批次并自动带出化学品名称与单位，编号为 `WF-YYYYMMDD-NNNN` 当日序号，初始状态 `GENERATED`。
- 状态仅在服务端按 `GENERATED → TEMP_STORED → HANDED_OVER → DISPOSED` 顺序推进；暂存填写暂存位置与经办人，移交填写移交日期、处置单位与接收人，处置填写处置方式与处置日期并写入 `disposedAt`，每步写审计日志。
- 处置权限：暂存/移交/处置仅安全员或管理员可操作；创建者、教师及相关申请人可查看，普通学生不能修改处置状态。
- `/warnings` 的 L3 条目提供“报废处置”入口，安全员/管理员可创建或继续处理关联报废记录；记录 `DISPOSED` 时在同一事务中将过期批次置为 `DISPOSED`、可用量置 0、写入负数 `SCRAP` 流水并将该批次未解决/已确认预警置为 `RESOLVED`。非过期批次不自动改变批次状态。
- 申请详情与批次详情展示关联废液记录，形成“领用—使用—废液—处置”追溯。

## 状态机集中化与审计日志体系（已实现）

- `src/lib/domain/state-machine.ts` 集中定义领用、批次、废液与预警状态表，并提供 `canTransition(entity, from, to)` 与 `assertTransition()`；所有业务状态变更由服务层调用状态机校验。
- 领用单包含动态审批链所需的待审批状态间流转及 `PENDING_ADMIN`；批次覆盖库存、锁定、耗尽与报废通路；废液严格按 `GENERATED → TEMP_STORED → HANDED_OVER → DISPOSED`；预警严格按 `OPEN → ACKNOWLEDGED → RESOLVED`。
- `src/lib/services/audit.service.ts` 提供 `writeAudit(tx, { userId, userName, role, module, action, targetType, targetId, detail })` 与 `AUDIT_ACTIONS` 常量；化学品、批次、领用、审批、领用出库、使用登记、废液、预警、用户、权限与规则变更均统一调用。
- `/audit-logs` 仅管理员/安全员可访问，支持按时间、模块、操作、操作人筛选与分页，展示完整操作详情，页面只读、不提供修改或删除入口；安全员默认拥有 `audit:read`。
- 申请详情页“全流程时间线”合并提交、审批记录、库存流水、使用记录、废液记录与相关审计事件。
- 抽取共享校验：`isExpired()`、额度服务 `getMonthlyUsedQuantity()` / `assertQuotaForRequest()`、`canConfirmIssue()` / `canRegisterUsage()` / `canViewAllWaste()` / `canViewWasteRecord()`，减少页面与动作重复实现。

## 四类角色工作台（已实现）

- `/dashboard` 为服务端组件，统一调用 `getDashboardData()` 角色工作台服务；所有数据查询在 service 层完成，不直接查询数据库。
- 学生工作台：待审批/待领用/待使用登记统计、我的待处理申请、我相关的只读预警、我的最近申请，以及申请领用、使用登记、废液登记快捷入口。
- 教师工作台：待我审批数量与列表、我提交的申请、近期学生使用记录，以及审批/申请/使用/废液/报表快捷入口。
- 安全员工作台：待复核审批、待处置废液、过期锁定批次、OPEN 预警总数与 L1/L2/L3 分布，以及预警页、废液页、批次入库快捷入口。
- 管理员工作台：用户数、化学品数、在库批次数、OPEN 预警数、今日操作数统计卡片，最近审计日志，以及用户管理、权限配置、规则配置、审计日志、报表入口。
- 统计卡片全部链接到对应列表页；领用列表支持 `status=PENDING` 与 `mine=1`，废液列表支持 `status=PENDING`，预警/批次/审计页复用既有筛选。
- 侧边栏按权限动态渲染并高亮当前路由；未登录访问 `/dashboard` 由服务端鉴权重定向登录页。

## 统计报表与 CSV 导出（已实现）

- `/reports` 仅对拥有 `report:read` 的教师、安全员、管理员开放；学生无菜单入口且直接访问返回 403。
- 报表服务 `src/lib/services/report.service.ts` 统一解析筛选条件并返回 DTO；页面与导出接口不直接查询 Prisma，报表聚合使用 `groupBy`/`aggregate`。
- 筛选条件：日期范围、化学品、批次、申请人/负责人、危险等级；日期语义分别为库存入库日期、领用申请日期、预警检测日期、废液产生日期。
- 分 Tab 展示：库存统计（批次数、在库总量、临期/过期批次数）、领用统计（按月份/化学品的申请数、批准数、领用数量、驳回数）、预警统计（L1/L2/L3 × OPEN/ACKNOWLEDGED/RESOLVED）、废液统计（类别 × 状态记录数）。
- 库存的临期/过期批次按当前预警记录去重统计（L1/L2 与 L3/过期锁定），与预警页保持同一口径；领用“批准数”包含 `APPROVED/ISSUED/USED`，“领用数量”统计 `ISSUED/USED` 数量；废液按记录数统计。
- `GET /api/reports/export?type=inventory|requisition|warning|waste&start=&end=...` 支持全部筛选参数，服务端校验登录与 `report:export` 权限，生成 UTF-8 BOM CSV（Excel 可直接打开中文），并写入“导出报表”审计日志。
- 当前种子权限中导出权限默认授予管理员，教师/安全员可查看报表但默认不显示导出按钮；可在权限配置中调整 `report:export`。

## 预警定时扫描与演示数据（已实现）

- `GET|POST /api/cron/warnings` 使用 `Authorization: Bearer <CRON_SECRET>` 鉴权；`CRON_SECRET` 未配置或错误时统一返回 401。
- 接口调用 `runWarningSync()` → `syncWarnings()`，返回 `{ scanned, created, updated, locked }`，并写入“同步预警”审计日志（定时任务记录为“系统定时任务”）。
- `syncWarnings()` 按批次当前级别幂等同步：同一批次同级别只保留一条预警；已存在且未解决的预警会更新提示文案；已解决记录不重新打开；L3 批次会被置为 `EXPIRED_LOCKED`。
- 管理员/安全员工作台提供“立即扫描”入口，Server Action 调用同一同步服务；最近扫描时间与结果从审计日志读取并展示。`/warnings` 与 `/dashboard` 均显示最近扫描时间，并通过 toast 展示本次扫描结果。
- 演示数据：1 个 L1、1 个 L2、1 个 L3 批次（L1 为已确认、L2/L3 为 OPEN）；申请覆盖待教师审批、待安全员复核、已通过待领用、待使用登记、已完成各 1 条；废液覆盖 `GENERATED/TEMP_STORED/HANDED_OVER/DISPOSED` 各 1 条。
- 本地定时方案（本地部署为主，不依赖云平台）：
  - Windows 任务计划（每 10 分钟，可在管理员 cmd 中执行）：
    ```bat
    schtasks /Create /TN "LabChem Warning Scan" /SC MINUTE /MO 10 /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"D:\labchem\scripts\scan-warnings.ps1\""
    ```
  - Linux crontab（每 10 分钟）：
    ```bash
    */10 * * * * /opt/labchem/scripts/scan-warnings.sh >> /var/log/labchem-warning-scan.log 2>&1
    ```
  - 两个脚本均从项目根目录 `.env` 读取 `CRON_SECRET`，默认请求 `http://localhost:3000/api/cron/warnings`，可用 `LAB_CHEM_BASE_URL` 覆盖地址。
  - 也可用 `curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/warnings` 手动触发。
  - 可选 Vercel Cron：`vercel.json` 配置 `{ "crons": [{ "path": "/api/cron/warnings", "schedule": "*/10 * * * *" }] }`，并在 Vercel 配置同名 `CRON_SECRET`；Vercel Cron 会以 GET 调用并携带 Bearer 头。

## 界面统一与交互打磨（已实现）

- 布局：左侧侧边栏可折叠（展开 `w-64`、折叠 `w-16`），平台名、角色菜单与当前路由高亮保留；顶部栏提供面包屑、当前用户/角色与退出登录；主内容区 `max-w-[1600px]`、`min-w-0`，表格容器内部横向滚动。
- 移动端：侧边栏收起为左侧抽屉，遮罩/关闭按钮/导航点击均可关闭。
- 统一组件：领用、批次、废液、预警级别、预警状态、危险等级语义徽章；表格斑马纹、共享空状态、加载骨架与分页；破坏性操作确认对话框；提交按钮 pending 禁用与加载文案。
- 预警级别配色：L1 蓝、L2 橙、L3 红；危险等级普通级蓝、管制级橙、高危级红。
- 所有页面补齐 `loading.tsx`/`error.tsx`（Dashboard 路由组与根路由），表单使用统一错误展示与成功 toast。
- 中文文案清理，时间戳统一为 `YYYY-MM-DD HH:mm`，数量展示带单位；关键操作（审批、驳回、确认领用、撤回、使用登记、库存调整、停用用户/化学品、废液处置、报废处置等）均有二次确认。
- 登录页使用实验室化学主题背景图（`public/images/login-bg.jpg`），标题与登录卡片整体居中；`docs/screenshots/01-login.png` 已更新。
- 已在 1366×768 下逐页检查主流程无横向滚动；截图保存在 `docs/screenshots/`：
  - [登录页](docs/screenshots/01-login.png)
  - [学生工作台](docs/screenshots/02-student-dashboard.png)
  - [教师工作台](docs/screenshots/03-teacher-dashboard.png)
  - [安全员工作台](docs/screenshots/04-safety-dashboard.png)
  - [管理员工作台](docs/screenshots/05-admin-dashboard.png)
  - [过期预警页](docs/screenshots/06-warnings.png)
  - [统计报表页](docs/screenshots/07-reports.png)
  - [领用申请列表](docs/screenshots/08-requisitions.png)

## 自动化测试与测试用例（已实现）

- Vitest 已配置 `@/*` 路径别名、TypeScript 与 Node 环境；单元测试与集成测试分离。
- 单元测试共 10 个文件、55 个用例，覆盖：
  - 预警剩余天数边界 31/30/8/7/0/-1；
  - 集中状态机合法/非法流转；
  - 四类角色权限矩阵、审批步骤角色判定与废液可见范围；
  - 额度单次/月度边界与自然月归属；
  - 当日编号生成、上海自然日日期段；
  - 审批链状态、余量回库、废液状态链、化学品校验与健康检查。
- 集成测试使用独立数据库 `lab_chem_test`，由 `TEST_DATABASE_URL` 指定；`npm run test:integration` 会先重置测试库、执行迁移与种子，再运行 21 个用例（2 个文件：主流程与安全越权）。
- 集成测试覆盖：高危申请提交 → 教师审批 → 安全员复核 → 确认领用（库存扣减与流水）→ 使用登记（余量回库）→ 废液登记与处置；以及越权审批/领用/使用/废液推进、非本人查看/撤回、普通用户入库与预警处理、超单次额度、负数、过期批次、驳回回退与月度额度释放、重复审批拒绝、L3 直解拒绝、过期批次报废闭环、审计日志不可篡改与会话版本失效。
- 若测试库不可用，`test:integration` 会明确提示缺少 `TEST_DATABASE_URL` 或数据库连接失败，不以 mock 替代。
- 运行命令：`npm test`（当前 55 个单元用例）、`npm run test:unit`、`npm run test:integration`（当前 21 个集成用例）。
- 黑盒测试用例文档：[docs/test-cases.md](docs/test-cases.md)，共 30 条，覆盖四类角色与 5.1～5.8 模块；未实际执行的项目明确标注“待人工执行”。
- 本地 `.env` 可配置：
  ```bash
  TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lab_chem_test?schema=public
  ```
  测试脚本只允许操作该独立测试库，不应指向 `lab_chem` 开发库。

## 安全加固与越权防护（已实现）

- 入口鉴权：全部业务 Server Action 均执行 `requirePermission` / `requireRole` / `requireUser`，报表导出与 Cron 路由分别使用权限校验和 `CRON_SECRET`；登录、退出按设计公开。
- 服务层二次校验：批次入库、预警处理、领用撤回均补充权限码校验；领用、审批、确认领用、使用登记、废液处置在事务内继续校验状态、库存、过期、额度与申请人。
- 后台写操作收敛：权限配置、审批/额度规则、用户、化学品写操作从 Server Action 收敛到 `permission.service`、`rule.service`、`user.service`、`chemical.service`。
- 越权防护：学生访问后台、学生审批本人申请、教师跳过安全员、非本人查看/撤回、普通用户入库/处理预警/处置废液、非安全员创建报废记录均被拒绝。
- 会话安全：Cookie 使用 `httpOnly`、`sameSite: "lax"`、生产环境 `secure`；登录失败统一提示；会话版本在停用账号与重置密码时递增，旧 JWT 立即失效；退出登录调用 `signOut` 清理会话。
- 敏感信息：`passwordHash` 仅出现在服务端认证/用户服务中，页面与客户端不选择该字段；密钥只从环境变量读取；`.env*` 已被 `.gitignore` 忽略。
- 审计日志：新增数据库迁移在 `AuditLog` 上创建 `BEFORE UPDATE` / `BEFORE DELETE` 触发器，只允许追加；集成测试实际执行篡改/删除并被拒绝。
- 错误页：根与工作台错误边界只显示通用提示，控制台仅记录 `error.digest`，不输出堆栈。
- 输入校验：所有表单动作使用 zod 或服务层严格解析；查询参数的长度、页码、日期、枚举值统一收敛；数量、库存、过期、额度与 L3 状态在服务层二次校验。
- 静态检查：`src/app`、`src/actions`、`src/components` 下未发现直接调用 `prisma.<model>.create/update/...` 或 `tx.<model>.create/update/...` 的写操作。
- 安全测试记录：[docs/security-test.md](docs/security-test.md)，共 20 个越权/边界场景，覆盖本步验收项。
- 浏览器复核：学生访问 `/admin`、`/admin/users`、`/admin/permissions`、`/reports` 均显示 403 无权访问页面；重置密码后旧会话访问 `/dashboard` 被重定向登录页。

## 目录结构

```text
.
├─ src/
│  ├─ auth.ts                         # Auth.js 配置
│  ├─ proxy.ts                        # 路由保护（Proxy）
│  ├─ app/
│  │  ├─ forbidden.tsx                # 403 页面
│  │  ├─ (auth)/login/                # 登录页
│  │  ├─ (dashboard)/
│  │  │  ├─ layout.tsx                # 会话校验与后台布局
│  │  │  ├─ dashboard/                # 四类角色工作台
│  │  │  ├─ chemicals/
│  │  │  │  ├─ page.tsx               # 化学品列表（搜索/筛选/分页）
│  │  │  │  ├─ new/                   # 新增化学品
│  │  │  │  └─ [id]/                  # 详情与编辑
│  │  │  ├─ batches/
│  │  │  │  ├─ page.tsx               # 批次列表（筛选/分页）
│  │  │  │  ├─ new/                   # 批次入库
│  │  │  │  └─ [id]/                  # 批次详情与库存调整
│  │  │  ├─ requisitions/
│  │  │  │  ├─ page.tsx               # 领用列表（搜索/状态筛选/分页）
│  │  │  │  ├─ new/                   # 新建领用申请与额度展示
│  │  │  │  └─ [id]/                  # 详情、状态时间线与撤回
│  │  │  ├─ approvals/                # 审批待办（按角色/状态/步骤过滤）
│  │  │  ├─ usage/                    # 使用登记列表（筛选与记录）
│  │  │  ├─ waste/
│  │  │  │  ├─ page.tsx               # 废液列表（状态/类别/时间筛选）
│  │  │  │  ├─ new/                   # 废液登记与来源自动带出
│  │  │  │  └─ [id]/                  # 废液详情与状态推进
│  │  │  ├─ warnings/                 # 过期预警
│  │  │  ├─ reports/                  # 统计报表
│  │  │  ├─ audit-logs/               # 审计日志（筛选/分页/只读详情）
│  │  │  └─ admin/
│  │  │     ├─ page.tsx               # 后台管理入口
│  │  │     ├─ users/                 # 用户管理
│  │  │     ├─ permissions/           # 权限配置
│  │  │     └─ rules/                 # 审批链与额度规则
│  │  ├─ api/auth/[...nextauth]/      # Auth.js Route Handler
│  │  ├─ api/health/                  # 健康检查
│  │  ├─ api/cron/warnings/           # 预警定时扫描（Bearer CRON_SECRET）
│  │  └─ api/reports/export/          # 报表 CSV 导出
│  ├─ actions/
│  │  ├─ auth.ts                      # 登录 Server Action
│  │  ├─ admin-users.ts               # 用户管理写操作
│  │  ├─ admin-permissions.ts         # 权限配置写操作
│  │  ├─ admin-rules.ts               # 规则配置写操作
│  │  ├─ requisitions.ts              # 领用、撤回、审批、领用确认、使用登记
│  │  ├─ chemicals.ts                 # 化学品新增/编辑/启停与停用保护
│  │  ├─ batches.ts                   # 批次入库与库存调整
│  │  ├─ waste.ts                     # 废液登记、状态推进与 L3 报废入口
│  │  └─ alerts.ts                    # 预警确认、解决与同步
│  ├─ components/{ui,layout,shared,admin,chemicals,batches,requisitions,approvals,waste}/ # 组件
│  ├─ lib/
│  │  ├─ auth.ts                      # 当前用户与服务端鉴权封装
│  │  ├─ prisma.ts                    # Prisma Client 单例
│  │  ├─ rbac.ts                      # 权限码、权限判定与等级维度函数
│  │  ├─ audit.ts                     # 审计请求 IP 辅助
│  │  ├─ role-labels.ts               # 角色中文名
│  │  ├─ hazard-labels.ts             # 危化品等级中文名
│  │  ├─ status-labels.ts             # 业务状态中文名
│  │  ├─ waste-labels.ts              # 废液类别与报废类别
│  │  ├─ validators/chemical.ts       # 化学品表单 Zod 校验
│  │  ├─ validators/query.ts          # 列表查询参数长度/页码/日期收敛
│  │  ├─ domain/state-machine.ts      # 领用/批次/废液/预警集中状态机
│  │  ├─ domain/lifecycle.ts          # 领用审批链与批次回库状态辅助
│  │  ├─ domain/warning.ts            # Asia/Shanghai 自然日、过期判断与 L1/L2/L3
│  │  ├─ domain/quota.ts              # 默认额度、QuotaRule 解析与自然月归属
│  │  ├─ domain/numbering.ts          # 上海日期段与当日编号序号
│  │  ├─ domain/session.ts            # 账号状态与会话版本判定
│  │  ├─ domain/waste.ts              # 废液状态机兼容导出
│  │  └─ services/
│  │     ├─ requisition.ts            # 领用、撤回、审批、出库、使用回库服务
│  │     ├─ requisition-query.service.ts # 领用表单、列表与详情查询
│  │     ├─ batch.service.ts          # 批次入库、查询、流水与库存调整
│  │     ├─ warning.service.ts        # 预警同步、处理与 L3 批次锁定
│  │     ├─ waste.service.ts          # 废液登记、流转与过期批次报废
│  │     ├─ audit.service.ts          # 统一审计写入与动作常量
│  │     ├─ quota.service.ts          # 月度额度查询与额度校验
│  │     ├─ dashboard.service.ts      # 四类角色工作台查询
│  │     ├─ report.service.ts         # 四类报表筛选、聚合与 DTO
│  │     ├─ chemical.service.ts       # 化学品查询、创建、更新、启停
│  │     ├─ user.service.ts           # 用户创建、启停、重置密码
│  │     ├─ rule.service.ts           # 审批链与额度规则保存
│  │     ├─ permission.service.ts     # 角色权限保存
│  │     └─ business-error.ts         # 业务错误类型
│  └─ types/next-auth.d.ts            # Auth.js 类型扩展
├─ prisma/
│  ├─ schema.prisma                   # 14 张业务表与 10 个枚举
│  ├─ seed.ts                         # 可重复执行演示数据
│  └─ migrations/                     # Prisma 迁移（含 sessionVersion、Alert 唯一约束、PENDING_ADMIN、Waste 创建者/接收人、审计只追加触发器）
├─ scripts/                           # 预警扫描与集成测试运行脚本
├─ tests/                             # 单元测试（10 文件 55 用例）与 tests/integration 集成测试（2 文件 21 用例）
├─ docs/                              # 项目文档、docs/design 设计文档与 docs/screenshots 界面截图
├─ public/                            # Next.js 静态资源目录
├─ Dockerfile                         # 多阶段 deps → build → runner（next start）
├─ docker-compose.yml                 # db（postgres:16）+ app 完整部署
├─ .dockerignore                      # 构建上下文排除项
├─ prisma7.config.ts                  # Prisma 7 配置
└─ .env.example                       # 环境变量示例
```

## 关键业务规则（已落地）

- 领用申请需校验批次库存、领用额度与过期状态；申请号使用 `RQ-YYYYMMDD-NNNN` 当日序号并依赖唯一约束防重；
- 月度额度按本人同危险等级、非 `REJECTED`/`CANCELLED` 申请累计，未配置 `QuotaRule` 时按等级默认值校验并提示；
- 确认领用（`APPROVED` → `ISSUED`）时在 Serializable 事务中二次校验状态、批次有效期与库存，扣减可用量、归零置 `EXHAUSTED`，并写入负数 `REQUISITION_OUT` 流水与 `balanceAfter`；
- 使用登记（`ISSUED` → `USED`）时按申请数量减实际使用量自动计算回库量；回库量大于 0 时写入正数 `RETURN` 流水，批次由 `EXHAUSTED` 回库后按有效期恢复 `IN_STOCK` 或置 `EXPIRED_LOCKED`；
- 实际用量为 0 的整单退回必须填写原因；确认领用与使用登记均使用条件更新防止重复操作，任何一步失败全部回滚；
- 废液状态仅按 `GENERATED → TEMP_STORED → HANDED_OVER → DISPOSED` 顺序推进，跳步与已处置后继续推进均拒绝；暂存/移交/处置仅安全员或管理员可操作；
- 废液创建者、教师及相关申请人可查看记录；普通学生不能推进处置状态；
- L3 过期批次报废记录处置完成后，批次状态置 `DISPOSED`、可用量置 0、写入负数 `SCRAP` 流水并关闭该批次未解决/已确认预警；非过期批次不自动改变；
- `availableQuantity` 为唯一可用量口径；入库、领用出库、回库与库存调整均写入库存流水；
- 库存调整（`ADJUST`）仅管理员可操作，必须填写原因，并在同一事务中更新批次可用量、写流水与审计日志；
- 批次过期后自动锁定，禁止新建领用与出库；新增领用与确认领用服务会同时按当前日期与批次状态双重校验；
- 预警按 Asia/Shanghai 自然日计算，L3 需经后续过期批次处置流程关闭，不能在预警页直接解决；
- 停用化学品前检查是否仍有可用/待处置批次；停用后禁止新建该化学品的批次与领用；
- 审批动作使用条件更新防止重复审批，审批人不能审批本人申请，驳回必须填写原因，审批动作与并发冲突写审计日志；
- 审批链显式包含管理员时使用 `PENDING_ADMIN`；管理员默认仅查看，不能替代教师/安全员审批；
- 领用审批、库存变更、废液处置等关键写操作统一通过 `writeAudit()` 记录审计日志；
- 所有状态流转集中定义于 `state-machine.ts`，业务服务必须通过 `canTransition()` / `assertTransition()` 校验；
- `/audit-logs` 仅管理员与安全员可读，安全员默认具备 `audit:read`；页面只读，不提供修改或删除入口；
- 服务端鉴权覆盖每个 Server Action 与 Route Handler 入口。

## 环境要求

| 组件 | 要求 |
|---|---|
| Node.js | 24 LTS 或更高（本机验证 v26.4.0；Docker 镜像使用 `node:24-bookworm-slim`） |
| npm | 10 或更高（本机验证 11.17.0） |
| PostgreSQL | 16（本地安装或 Docker `postgres:16`） |
| Docker | 可选；仅 Docker 部署路径需要 Docker Engine/Desktop 正在运行 |
| 浏览器 | Chrome / Edge 现代浏览器 |
| 端口 | 应用默认 3000；PostgreSQL 默认 5432（Docker 可用 `POSTGRES_PORT`/`APP_PORT` 覆盖） |

## 环境变量

复制 `.env.example` 为 `.env`，并按本机环境替换占位符：

| 变量 | 用途 | 说明 |
|---|---|---|
| `DATABASE_URL` | 本地/生产直接运行时的 PostgreSQL 连接串 | 把示例中的 `change-me` 替换为实际密码；Docker 的 `app` 会使用容器内 `db:5432` 连接 |
| `TEST_DATABASE_URL` | 独立集成测试库 | 不能指向开发库，`test:integration` 会重置该库 |
| `AUTH_SECRET` | Auth.js JWT 签名密钥 | 不少于 32 字节随机字符串，生产环境必须固定设置 |
| `CRON_SECRET` | 预警 Cron 接口 Bearer 密钥 | 随机字符串；未设置时 Cron 接口返回 401 |
| `POSTGRES_USER` | Docker 数据库用户名 | 默认 `postgres` |
| `POSTGRES_PASSWORD` | Docker 数据库密码 | 必填，`.env.example` 中仅为占位符 `change-me` |
| `POSTGRES_DB` | Docker 数据库名 | 默认 `lab_chem` |
| `POSTGRES_PORT` | Docker 数据库映射到宿主机的端口 | 本地 PostgreSQL 已占用 5432 时可改为 5433 |
| `APP_PORT` | Docker 应用映射到宿主机的端口 | 默认 3000 |

`.env` 已被 `.gitignore` 忽略，不要提交到仓库；仓库中只保留 `.env.example`。使用 Docker Compose 时，`POSTGRES_PASSWORD`、`AUTH_SECRET`、`CRON_SECRET` 若未设置会直接报错，不会回退到硬编码密码。

## 快速开始

主路径：**本地 PostgreSQL + `npm run dev`**。Docker 作为可选路径，见[部署方式](#部署方式)。

```bash
# 1. 克隆仓库
git clone https://github.com/Q1ngyuu/Hazardous-Chemicals-Management-Platform.git
cd Hazardous-Chemicals-Management-Platform

# 2. 安装依赖并生成 Prisma Client
npm install
npx prisma generate

# 3. 配置环境变量（Windows PowerShell）
Copy-Item .env.example .env
# macOS / Linux: cp .env.example .env
# 把 .env 中的 change-me 替换为实际 PostgreSQL 密码

# 4. 创建数据库（只需一次；Windows 可用 psql / pgAdmin）
createdb -U postgres lab_chem
# 或在 psql 中执行：CREATE DATABASE lab_chem;

# 5. 执行迁移与演示种子
npm run db:migrate
npm run db:seed

# 6. 启动开发服务器
npm run dev
```

浏览器访问 `http://localhost:3000`，登录页为 `http://localhost:3000/login`，健康检查为 `http://localhost:3000/api/health`。

> 从空库验证时，`npm run db:migrate` 会依次应用 6 个迁移并创建 14 张业务表；`npm run db:seed` 写入 12 个账号和演示业务数据。种子使用固定 ID/编号的 upsert，可重复执行，但会恢复演示账号密码与演示业务数据，且不会修改已有审计日志。

### 生产模式（本地）

```bash
npm run build
npx prisma migrate deploy
npm run start
```

`npm run start` 等价于 `next start`，默认监听 3000；生产环境需配置 `AUTH_SECRET`、`CRON_SECRET`，并使用独立的 `DATABASE_URL`。Docker 镜像使用同一套 Next.js 生产构建，启动时自动执行 `prisma migrate deploy`。

## 部署方式

### 1. 本地 PostgreSQL + 开发服务器（主路径）

按[快速开始](#快速开始)执行：本地 PostgreSQL 16 → `npm install` → `npx prisma generate` → 配置 `.env` → `npm run db:migrate` → `npm run db:seed` → `npm run dev`。这是本机验证和最常用的路径，不依赖 Docker。

### 2. 本地生产模式

```bash
npm run build
npx prisma migrate deploy
npm run start
```

- 应用默认监听 3000；生产环境必须设置 `AUTH_SECRET`、`CRON_SECRET`；
- 本项目保持 `npm run start`（`next start`）兼容，不启用 Next.js standalone 输出；
- 本地生产模式不依赖 Docker，适合答辩现场直接演示。

### 3. Docker Compose（可选）

前置条件：Docker Engine / Docker Desktop 正在运行；项目根目录 `.env` 已设置 `POSTGRES_PASSWORD`、`AUTH_SECRET`、`CRON_SECRET`（建议同时设置 `POSTGRES_USER`、`POSTGRES_DB`）。

```bash
# 启动 db（postgres:16）与 app（当前项目构建镜像）
docker compose up -d --build

# 首次需要演示账号/数据时执行一次（会重置演示账号密码，生产环境不要执行）
docker compose run --rm app npm run db:seed

# 查看应用日志
docker compose logs -f app

# 访问
# http://localhost:3000   （APP_PORT 可覆盖宿主机端口）
```

工作流程：

- `db` 使用 `postgres:16`、命名卷 `lab_chem_pgdata` 与 `pg_isready` 健康检查；
- `app` 通过 `depends_on: db: condition: service_healthy` 等待数据库就绪；
- `app` 容器启动命令为 `npx --no-install prisma migrate deploy && npm run start`，即**先迁移再启动**；
- 镜像为多阶段 `deps → build → runner`，runner 包含 `.next` 构建产物、Prisma CLI、迁移与种子脚本；
- `app` 访问数据库使用 Compose 内网 `db:5432`，不要求宿主机端口；`POSTGRES_PORT` 只影响宿主机映射端口；
- 若宿主机 PostgreSQL 已占用 5432，设置 `POSTGRES_PORT=5433`（或修改 `.env`），并确保 `DATABASE_URL` 仅用于本地直连场景；
- 停止：`docker compose down`；保留数据卷；如需清空演示数据，显式删除卷。

> Docker 路径依赖本机 Docker 守护进程。若 Docker 未运行，请直接使用上面的“本地 PostgreSQL + 开发服务器”主路径；不要把 Docker 路径当作唯一启动方式。

## 常用脚本

| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run lint` | ESLint 检查 |
| `npm test` | 运行全部单元测试（当前 55 个用例） |
| `npm run test:unit` | 运行单元测试（与 `npm test` 相同） |
| `npm run test:integration` | 重置 `lab_chem_test`、执行迁移与种子后运行 21 个集成用例 |
| `npm run db:up` | 通过 Docker Compose 只启动 `db`（PostgreSQL 16，可选） |
| `npm run db:down` | 停止并移除 Docker Compose 服务 |
| `npm run db:migrate` | 本地开发执行 Prisma 迁移（`prisma migrate dev`） |
| `npm run db:seed` | 执行种子数据脚本 |
| `npm run db:studio` | 打开 Prisma Studio |
| `npm run docker:up` | 构建镜像并启动 `db + app` 完整栈（`docker compose up -d --build`） |
| `npm run docker:down` | 停止完整 Docker 栈 |
| `npm run docker:logs` | 跟踪 app 容器日志 |

## 常见问题

### 1. 端口被占用

- 应用默认 3000。开发时可临时改用：`npm run dev -- -p 3001`；生产可执行 `PORT=3001 npm run start`（Windows PowerShell 用 `$env:PORT=3001; npm run start`）。
- 本地 PostgreSQL 已占用 5432 时，Docker 的数据库可用 `POSTGRES_PORT=5433`；此时若要让本地应用直连该 Docker 数据库，需同步把 `.env` 的 `DATABASE_URL` 改为 `localhost:5433`。
- Docker 应用端口可用 `APP_PORT=3001`，它只改变宿主机映射，容器内仍为 3000。

### 2. Prisma 连接失败 / P1001

1. 确认 PostgreSQL 已启动，`DATABASE_URL` 的 host、port、user、password、database 与数据库实例一致；
2. 密码包含 `@`、`:`、`/` 等字符时需做 URL 编码，或改用字母数字密码；
3. 本地直连使用 `localhost:5432`；Docker 内的应用必须使用 `db:5432`，不能写 `localhost`；
4. 执行 `npx prisma migrate status` 检查迁移状态；新库执行 `npm run db:migrate`（本地开发）或 `npx prisma migrate deploy`（生产/Docker）；
5. Docker 中等待 `db` 健康检查通过后 `app` 才会启动；可用 `docker compose ps` / `docker compose logs db` 查看。

### 3. 种子脚本重复执行

`npm run db:seed` 使用固定 ID/编号的 upsert，可重复执行。它会恢复 4 个演示账号密码与演示业务数据，并清理已移除的演示申请/旧预警；审计日志是只追加的，种子只补充缺失记录，不会覆盖已有日志。因此：

- 本地演示可重复执行；
- 生产环境不建议执行，避免重置演示账号密码；
- 若需要干净环境，可删除并重建数据库后执行迁移与种子。

### 4. Next.js params / searchParams 等待

Next.js 16 的动态路由 `params` 与页面 `searchParams` 都是 Promise，页面和布局中必须 `await`：

```ts
const { id } = await params;
const query = await searchParams;
```

本项目的详情页与筛选页都遵循这一写法。若复制旧版 Next.js 代码出现 “params should be awaited” 或查询参数恒为空，请检查是否漏了 `await`。

### 5. Session 配置与登录失效

- `AUTH_SECRET` 必须固定且不少于 32 字节；修改后所有旧 JWT 会失效，需要重新登录；
- 生产环境 Cookie 自动启用 `secure`，应通过 HTTPS 访问；本地 `npm run dev` 使用非 secure Cookie；
- JWT 保存 `sessionVersion`，管理员停用账号或重置密码会递增版本，旧会话在下一次请求失效；
- 退出登录调用 `signOut({ redirectTo: "/login" })`，会清理会话 Cookie；
- 若登录后立即跳回登录页，检查 `AUTH_SECRET` 是否变化、账号是否启用、数据库中的 `sessionVersion` 是否与 JWT 一致。

### 6. Prisma Client / 构建问题

- 拉取代码后先执行 `npm install`，再执行 `npx prisma generate`；`src/generated/prisma` 已被 `.gitignore` 忽略，不随仓库提交；
- 修改 `prisma/schema.prisma` 后执行 `npm run db:migrate` 生成新迁移，并重新生成客户端；
- Docker 构建阶段会自动执行 `prisma generate` 与 `next build`，无需在宿主机生成；
- 若 `npm run build` 提示缺少 `DATABASE_URL`，确认 `.env` 已配置，Docker 构建则由 Dockerfile 注入构建期占位值。

### 7. Docker 守护进程未运行

`docker compose up -d` 之前需确认 Docker Engine/Desktop 已启动。CLI 存在但 daemon 未运行时会报 `failed to connect to the docker API` 或 `dockerDesktopLinuxEngine` 错误。此时请直接使用本地 PostgreSQL + `npm run dev` 主路径，不要阻塞演示。

## 项目进度

- [x] Next.js（App Router）+ TypeScript + Tailwind CSS 工程初始化
- [x] shadcn/ui 初始化与常用组件接入
- [x] Prisma 数据模型（14 张业务表、10 个枚举）与首次迁移
- [x] 可重复执行种子数据、测试账号（当前 12 个）与演示业务数据
- [x] `.env.example`、`docker-compose.yml` 与健康检查接口
- [x] Vitest 配置与健康检查测试
- [x] Git 初始化、远程仓库与持续推送
- [x] Auth.js v5 登录、JWT 会话、bcrypt 校验与退出
- [x] Proxy + Dashboard Layout 双重路由保护，`/admin` 需拥有后台管理权限
- [x] 角色权限菜单与按角色工作台
- [x] 权限码、角色权限、审批规则与额度规则初始化
- [x] RBAC 权限模型：30 秒权限缓存、`hasPermission` / `can` / `canRequisition` / `canApproveStep` 等服务端函数
- [x] `/admin/users` 用户管理页面（搜索、分页、新增、启用/禁用、重置密码、自停用拦截）
- [x] `/admin/permissions` 角色权限配置页面与权限即时失效
- [x] `/admin/rules` 审批链与额度规则配置页面
- [x] 403 页面、权限菜单与后台写操作审计日志
- [x] 分类分级业务规则在领用申请、额度校验、审批与出库服务中的落地
- [x] 新领用申请、动态审批链、确认领用、使用登记与剩余回库端到端流程
- [x] 集中式领用全生命周期状态机与批次三级保质期预警
- [x] 化学品、批次、领用、审批、使用、废液、预警、审计、报表业务模块
- [x] 密码重置/停用后旧会话立即失效，用户列表分页验证
- [x] 领用状态机单元测试（6 个用例，含管理员步骤与余量回库批次状态）
- [x] 化学品目录：搜索/筛选/分页、新增/编辑/停用、详情批次与领用概览、停用前库存检查、Toast 提示
- [x] 化学品表单校验单元测试（4 个用例）
- [x] 批次入库与库存台账：筛选/分页、入库事务与幂等防重、批次详情、库存流水时间线、管理员库存调整、服务层 Decimal 普通对象转换
- [x] 预警领域与过期锁定：Asia/Shanghai 自然日计算、L1/L2/L3 分组、预警同步去重、L3 自动锁定、确认/解决权限与 L3 关闭限制
- [x] 预警边界单元测试（31/30/8/7/0/-1 天与上海自然日）
- [x] 领用申请与额度校验：独立新建页、批次筛选与预警展示、事务内库存/额度校验、当日申请号、可见性控制、撤回与状态时间线
- [x] 多级审批与审批留痕：按角色/状态过滤待办、条件更新防并发、驳回原因必填、审批时间线、管理员显式审批步骤与只读默认
- [x] 确认领用、库存扣减与使用登记回库：详情页领用/使用表单、库存不足与过期拦截、并发重复拦截、余量回库与批次恢复、`/usage` 筛选
- [x] 废液回收与过期批次处置：`/waste` 筛选、`/waste/new` 自动带出、顺序状态流转、报废入口与 `SCRAP`/预警关闭、申请与批次追溯
- [x] 状态机集中化与审计日志体系：统一状态机、`writeAudit` 服务、审计日志筛选/分页、全流程时间线、共享过期/额度/角色校验
- [x] 四类角色工作台：学生/教师/安全员/管理员的角色数据卡片、列表、预警提示、快捷入口与角色化侧边栏
- [x] 统计报表与 CSV 导出：库存/领用/预警/废液四类报表、组合筛选、Tab 展示、BOM CSV 导出与导出审计
- [x] 预警定时扫描与演示数据：Bearer 鉴权 Cron 接口、幂等同步、工作台/预警页立即扫描与最近扫描时间、toast 结果、L1/L2/L3 与申请/废液状态演示数据
- [x] 界面统一与交互打磨：可折叠侧边栏/移动抽屉、面包屑顶部栏、语义徽章、斑马纹表格与分页、确认对话框、提交禁用、loading/error、1366 走查与论文截图
- [x] 自动化测试与测试用例文档：Vitest 别名/TypeScript、单元用例（当前 55 个）、独立 `lab_chem_test` 的集成用例（当前 21 个）、30 条黑盒用例文档
- [x] 安全加固与越权测试：入口鉴权、服务层二次校验、后台写操作收敛、会话与 Cookie 安全、密码哈希隔离、错误页脱敏、审计日志数据库触发器、20 个安全场景与 `docs/security-test.md`
- [x] 部署配置与设计文档：多阶段 Dockerfile、db+app Compose（健康检查/卷/启动迁移）、本地与生产模式说明、环境变量参数化、架构/数据库/状态机/RBAC 设计文档与全新数据库验证
- [x] 中期材料：12～15 分钟演示脚本、逐条验收清单、论文素材汇总、最终检查与 `v1.0-midterm` 标签
- [x] 登录页视觉调整：实验室化学主题背景、标题与登录卡片整体居中，更新登录截图
- [x] 学生学号登录与账号扩展：学生只能用学号登录、用户名登录被拒绝；种子账号扩展至 12 个（6 学生、2 教师、2 安全员、2 管理员）
- [x] 集中状态机单元测试（4 个用例）
- [x] 废液状态机单元测试（4 个用例）
- [x] 默认额度解析单元测试（2 个用例）
- [ ] 完整权限与业务端到端自动化测试脚本入库

## 更新记录

| 日期 | 更新内容 | 提交 |
|---|---|---|
| 2026-12-20 | 工程初始化：Next.js 16、TypeScript、Tailwind CSS、shadcn/ui、Prisma 7、健康检查与基础脚本 | `37978a0` |
| 2026-12-20 | 完成 Prisma 数据模型（14 张业务表、10 个枚举）与首次迁移 | `8c137c6` |
| 2026-12-20 | 完成可重复执行种子数据、四个测试账号与演示业务数据 | `864be95` |
| 2026-12-20 | 完成 Auth.js v5 登录、JWT 会话、退出、路由保护与按权限菜单 | `10d8175` |
| 2026-12-22 | 完成 RBAC 权限模型、30 秒权限缓存、403 页面与 `/admin/users`、`/admin/permissions`、`/admin/rules` 后台管理 | `b48ef6e` |
| 2026-12-22 | 修复并补齐：领用申请—审批—领用—使用—回库全流程与动态审批链；化学品/批次/废液/预警/审计/报表模块；会话失效与分页验证；状态机单元测试 | `6c0f13b` |
| 2026-12-22 | 完成化学品目录分类分级管理：搜索/筛选/分页、新增/编辑/停用、详情批次与领用概览、停用前可用批次检查、sonner toast；安全员默认获得 `chemical:manage` | `b8e6cec` |
| 2026-12-23 | 完成批次入库与库存台账：列表筛选/分页、入库事务与重复批次拦截、详情流水与关联记录、管理员库存调整（原因必填 + ADJUST 流水）、batch/chemical 服务层 | `cb714cb` |
| 2026-12-23 | 完成批次级三级保质期预警：Asia/Shanghai 自然日计算、L1/L2/L3 分组与筛选、`syncWarnings` 幂等同步与 L3 锁定、领用/出库双重过期校验、预警确认/解决权限与 L3 关闭限制、预警边界单测 | `3782664` |
| 2026-12-23 | 完成领用申请与额度校验：独立新建页、库存/额度/默认额度/当日序号事务校验、列表可见性与审批进度、详情状态时间线、撤回与被驳回原因、越权访问 403、额度单测 | `4dbc8fb` |
| 2026-12-24 | 完成多级审批与审批留痕：按角色/状态过滤待办、条件更新防并发、驳回原因必填、审批时间线、管理员显式 `PENDING_ADMIN` 审批步骤与默认只读、`useActionState` 错误提示 | `872a479` |
| 2026-12-27 | 完成确认领用与使用登记回库闭环：详情页领用/使用表单、Serializable 事务二次校验、库存扣减与批次耗尽、`REQUISITION_OUT`/`RETURN` 流水、整单退回原因、过期批次回库锁定、并发重复防护、`/usage` 筛选 | `0cffd40` |
| 2026-12-27 | 完成废液回收与过期批次处置：`/waste` 筛选、`/waste/new` 来源自动带出、`WF` 当日编号、顺序状态流转与权限、L3 报废入口、批次 `DISPOSED`/`SCRAP`/预警关闭、申请与批次追溯 | `7c53dd8` |
| 2026-12-28 | 完成状态机集中化与审计日志体系：统一状态机、`writeAudit` 服务与动作常量、审计日志筛选/分页/只读详情、全流程时间线、共享过期/额度/角色校验、安全员 `audit:read` | `fd17179` |
| 2026-12-28 | 强化预警状态链：OPEN 必须先确认再解决；报废处置对 OPEN/ACKNOWLEDGED 预警按顺序校验后关闭 | `6032745` |
| 2026-12-28 | 完成四类角色工作台：学生/教师/安全员/管理员差异化统计卡片、待办与列表、预警提示、快捷入口；补领用 `PENDING`/`mine` 与废液 `PENDING` 筛选 | `1da25f1` |
| 2027-01-01 | 完成统计报表与 CSV 导出：库存/领用/预警/废液四类报表、组合筛选与 Tab、UTF-8 BOM CSV、导出接口鉴权与审计 | `151c588` |
| 2027-01-01 | 完成预警定时扫描与演示数据：Bearer Cron 接口、幂等同步与过期锁定、工作台/预警页立即扫描与最近扫描时间、toast、L1/L2/L3 与申请/废液状态演示数据 | `70ad5d5` |
| 2027-01-02 | 完成界面统一与交互打磨：可折叠侧边栏与移动抽屉、面包屑顶部栏、语义徽章、斑马纹表格/分页、确认对话框、提交禁用、loading/error、1366 走查与 docs/screenshots 截图 | `9284a59` |
| 2027-01-02 | 完成自动化测试与测试用例文档：Vitest 单元测试 51 例、独立 lab_chem_test 集成测试 12 例、30 条黑盒测试用例表格与测试运行说明 | `f1f757e` |
| 2027-01-02 | 完成安全加固与越权测试：入口鉴权与服务层二次校验、后台写操作收敛、会话与密码安全、错误页脱敏、审计日志不可修改触发器、20 个安全场景与 docs/security-test.md | `085653c` |
| 2027-01-02 | 完成部署配置与设计文档：多阶段 Dockerfile、db+app Compose、环境变量参数化、本地/生产/Docker 部署说明、README 全文补齐与 docs/design 四份设计文档 | `9b314e2` |
| 2027-01-02 | 完成演示脚本、验收清单与论文素材：docs/demo-script.md、docs/acceptance-checklist.md、docs/thesis-assets.md，最终检查并打标签 v1.0-midterm | `595379d` |
| 2027-01-02 | 登录页使用实验室化学主题背景图并右置登录框，更新 docs/screenshots/01-login.png 与 README 截图说明 | `c2cebed` |
| 2027-01-02 | 登录页改为整体居中布局，更新 docs/screenshots/01-login.png | `36ee7b2` |
| 2027-01-02 | 学生改用学号登录，演示账号扩展至 12 个，更新登录页提示与截图 | `bf05156` |

## 项目截图

以下截图来自生产构建（1366×768），可直接用于论文插图；如更新界面后可重新截图并替换 `docs/screenshots/` 下文件。

### 登录页

![登录页](docs/screenshots/01-login.png)

### 四类角色工作台

![学生工作台](docs/screenshots/02-student-dashboard.png)

![教师工作台](docs/screenshots/03-teacher-dashboard.png)

![安全员工作台](docs/screenshots/04-safety-dashboard.png)

![管理员工作台](docs/screenshots/05-admin-dashboard.png)

### 预警、报表与领用列表

![过期预警页](docs/screenshots/06-warnings.png)

![统计报表页](docs/screenshots/07-reports.png)

![领用申请列表](docs/screenshots/08-requisitions.png)

## 文档与参考

- 项目文档目录：[docs/README.md](docs/README.md)
- 设计文档：[系统架构](docs/design/architecture.md)、[数据库](docs/design/database.md)、[状态机](docs/design/state-machine.md)、[RBAC](docs/design/rbac.md)
- 测试文档：[黑盒用例](docs/test-cases.md)、[安全测试](docs/security-test.md)
- 中期材料：[演示脚本](docs/demo-script.md)、[验收清单](docs/acceptance-checklist.md)、[论文素材](docs/thesis-assets.md)
- 需求依据：开题报告、任务书与开题答辩 PPT（以学校归档版本为准）
- 远程仓库：<https://github.com/Q1ngyuu/Hazardous-Chemicals-Management-Platform>

## 范围边界

本项目不包含 AI/RAG/LLM 问答、微信小程序、手机 App、区块链、微服务、大屏可视化与复杂 DevOps 内容，重点聚焦于面向毕业设计规模的全栈实现、状态机、批次预警与分级权限控制。
