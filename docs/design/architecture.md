# 系统架构设计

## 1. 设计目标

平台面向高校实验室危险化学品管理，目标是把“采购入库—领用审批—使用登记—废液回收—过期预警”的全生命周期纳入统一系统，并满足以下非功能要求：

- **一致性**：库存扣减、回库、报废与状态变化必须在数据库事务内完成；
- **可追溯**：关键写操作统一写入只追加的审计日志；
- **安全性**：服务端鉴权、服务层二次校验、会话版本失效、输入校验；
- **可维护性**：状态机、权限、预警和额度规则集中到领域层；
- **可验证性**：纯函数单元测试、独立测试库集成测试与黑盒用例文档。

## 2. 四层架构

| 层次 | 主要职责 | 代表文件 |
|---|---|---|
| 表现层 | App Router 页面、布局、工作台、表单、表格、状态徽章与加载/错误边界 | `src/app/**/page.tsx`、`src/components/**` |
| 接口/动作层 | Server Actions、Route Handlers、Proxy；认证、权限入口校验、zod 参数校验 | `src/actions/*.ts`、`src/app/api/**/route.ts`、`src/proxy.ts` |
| 服务与领域层 | 领用、审批、库存、预警、废液、报表、权限、用户、审计；状态机、额度、预警、编号、会话判定 | `src/lib/services/*`、`src/lib/domain/*`、`src/lib/rbac.ts` |
| 数据访问层 | Prisma Client 单例、事务、迁移、种子；PostgreSQL 约束与触发器 | `src/lib/prisma.ts`、`prisma/schema.prisma`、`prisma/migrations/*` |

```mermaid
flowchart TB
  subgraph P["表现层"]
    UI["页面 / 布局 / 客户端组件<br/>化学、批次、领用、审批、使用、废液、预警、报表、后台"]
  end

  subgraph A["接口与动作层"]
    SA["Server Actions<br/>表单写操作"]
    RH["Route Handlers<br/>CSV 导出 / Cron / 健康检查 / Auth"]
    PX["Proxy<br/>路由会话保护"]
  end

  subgraph S["服务与领域层"]
    SVC["业务服务<br/>Requisition / Batch / Warning / Waste / Report / User / Rule / Permission"]
    DOM["领域规则<br/>State Machine / Warning Level / Quota / Numbering / Session"]
    SEC["安全边界<br/>requireUser / requirePermission / 服务层二次校验"]
  end

  subgraph D["数据访问层"]
    PRISMA["Prisma Client<br/>Serializable 事务 / 条件更新"]
    PG[("PostgreSQL 16<br/>库存、流水、申请、日志、配置")]
  end

  UI --> SA
  UI --> RH
  PX --> UI
  SA --> SEC
  RH --> SEC
  SEC --> SVC
  SVC --> DOM
  SVC --> PRISMA
  PRISMA --> PG
```

## 3. 一次业务请求的调用链

以“安全员确认领用”为例：

1. 浏览器提交 Server Action `issueRequisitionAction`；
2. 入口执行 `requireUser()`，再读取申请与批次；
3. 服务层在 `Serializable` 事务中再次校验：机构权限、申请人、申请状态 `APPROVED`、批次 `IN_STOCK`、有效期未过、可用量足够；
4. 使用条件更新 `updateMany({ id, status })` 防止重复操作；
5. 扣减批次可用量、必要时置 `EXHAUSTED`，写入负数 `REQUISITION_OUT` 库存流水；
6. 写入审批/领用审计日志；
7. 事务提交后重新验证页面缓存并跳转。

```mermaid
sequenceDiagram
  actor U as 安全员
  participant Page as 页面/表单
  participant Action as Server Action
  participant Auth as requireUser/requirePermission
  participant Svc as Requisition Service
  participant DB as PostgreSQL

  U->>Page: 点击确认领用
  Page->>Action: 提交 formData
  Action->>Auth: 校验会话与权限
  Auth-->>Action: 当前用户
  Action->>Svc: issueRequisition(actor, id)
  Svc->>DB: 事务内读取申请与批次
  Svc->>Svc: 校验角色/状态/有效期/库存
  Svc->>DB: 条件更新申请、批次
  Svc->>DB: 写 REQUISITION_OUT 流水与审计日志
  DB-->>Svc: 提交
  Svc-->>Action: 成功
  Action-->>Page: revalidate + redirect
```

## 4. 目录与分层对应

```text
src/
├─ app/                 # 表现层 + Route Handlers
├─ actions/             # 接口/动作层（只做认证、zod、调用 service）
├─ components/          # 表现层组件
├─ lib/
│  ├─ auth.ts           # 会话与入口鉴权
│  ├─ rbac.ts           # 角色/权限/等级判定
│  ├─ domain/           # 状态机、预警、额度、编号、会话
│  ├─ services/         # 业务服务与事务边界
│  ├─ validators/       # 表单与查询参数 zod schema
│  └─ prisma.ts         # 数据访问单例
└─ proxy.ts             # 路由会话保护
```

## 5. 关键架构决策

### 5.1 写操作集中在服务层

- Server Action 不直接调用 Prisma 写模型；页面与 Action 只负责入口鉴权和参数收敛。
- 化学品的启停保护、用户创建/停用/重置密码、审批规则、额度规则、角色权限等后台写操作均收敛到服务层。
- 每次写操作同时写 `AuditLog`，便于论文中说明“操作留痕”。

### 5.2 事务与条件更新

- 领用出库、使用回库、废液报废等跨表写操作使用 Prisma 事务。
- 申请状态更新使用 `updateMany` 附带旧状态条件，避免并发重复审批/重复领用。
- 库存变化与流水在同一事务内写入，`balanceAfter` 作为对账字段。

### 5.3 认证与会话

- Auth.js v5 Credentials + JWT；Cookie 设置 `httpOnly`、`sameSite=lax`，生产环境启用 `secure`。
- JWT 保存 `sessionVersion`；管理员停用账号或重置密码时递增，旧会话在下一次请求失效。
- 入口使用 `requireUser` / `requireRole` / `requirePermission` / `requireAnyPermission`；服务层再校验权限码与业务状态。

### 5.4 审计与错误边界

- 审计日志通过 `writeAudit` 统一写入，数据库触发器禁止 `UPDATE` / `DELETE`。
- 页面错误边界只显示通用提示，客户端日志只记录 `error.digest`，不输出堆栈。

### 5.5 测试分层

| 层级 | 工具 | 范围 |
|---|---|---|
| 领域纯函数 | Vitest | 预警边界、状态机、额度、RBAC、编号、会话 |
| 服务集成 | Vitest + 独立 `lab_chem_test` | 领用审批全流程、库存、废液、越权、审计 |
| 黑盒用例 | 手工/浏览器走查 | 四角色、页面流程、截图与安全场景 |

## 6. 部署拓扑

```mermaid
flowchart LR
  U["浏览器"] -->|3000| APP["Next.js 应用容器"]
  APP -->|5432 内网| DB[("PostgreSQL 16 容器")]
  DB --> VOL[("pgdata 卷")]
  APP -->|migrate deploy| DB
```

- 本地开发：本地 PostgreSQL + `npm run dev`；
- 本地生产验证：`npm run build && npm start`；
- Docker：`docker compose up -d --build`，`db` 先健康检查，`app` 再执行 `prisma migrate deploy` 后启动。

## 7. 论文写作提示

- 第 2 章可引用“四层架构图”和“一次确认领用请求时序图”说明系统设计；
- 第 4 章可引用服务层事务、条件更新、审计与测试分层说明实现；
- 架构图中的层次与 `src/` 目录一一对应，便于答辩时从代码定位到设计。
