# 数据库设计

## 1. 概述

平台使用 PostgreSQL 16 与 Prisma ORM。数据库共 14 张业务表、10 个枚举，围绕“化学品—批次—领用—使用—废液—预警”建立关系，并以 `AuditLog` 记录关键操作。

设计原则：

- 批次是库存与保质期管理的最小单元，化学品与批次一对多；
- 领用申请关联申请人、化学品、批次，审批、使用、废液分别形成从属记录；
- 库存变化必须有 `InventoryTransaction` 流水，`balanceAfter` 保存变化后余额；
- 角色权限拆分为 `Permission` 与 `RolePermission`，支持后台动态配置；
- 状态字段只在领域状态机允许的取值集合内流转（由服务层校验）；
- 审计日志只追加，数据库触发器禁止修改与删除。

## 2. 表清单

| 表 | 说明 | 关键字段 | 主要关系 |
|---|---|---|---|
| `User` | 用户账号 | `username` 唯一、`passwordHash`、`role`、`status`、`sessionVersion` | 与批次、申请、审批、使用、废液、流水、预警、审计关联 |
| `Chemical` | 化学品目录 | `code` 唯一、`hazardLevel`、`unit`、预警阈值、`enabled` | 一对多批次、领用 |
| `Batch` | 批次库存 | `batchNo`、`chemicalId`、`expiryDate`、`initialQuantity`、`availableQuantity`、`status` | 属于化学品；一对多流水、领用、预警、废液 |
| `InventoryTransaction` | 库存流水 | `type`、带符号 `quantity`、`balanceAfter`、`refType/refId` | 属于批次、操作人 |
| `Requisition` | 领用申请 | `requisitionNo` 唯一、`status`、`currentStep`、数量、用途、驳回原因 | 属于申请人、化学品、批次；审批/使用/废液 |
| `ApprovalRecord` | 审批记录 | `step`、`approverRole`、`action`、`comment` | 属于申请、审批人；`(requisitionId, step)` 唯一 |
| `UsageRecord` | 使用登记 | `usedQuantity`、`returnedQuantity`、`usageDate` | 与申请一对一；属于操作人 |
| `WasteRecord` | 废液/报废记录 | `wasteNo` 唯一、`category`、`quantity`、`status`、处置字段 | 可选关联申请、批次；创建人/处理人 |
| `AuditLog` | 审计日志 | `userName`、`role`、`module`、`action`、`targetType/targetId`、`detail` JSON | 可选关联用户；只追加 |
| `Alert` | 过期预警 | `batchId`、`level`、`status`、`message`、`handledBy` | 属于批次、处理人；`(batchId, level)` 唯一 |
| `ApprovalRule` | 审批链配置 | `hazardLevel` 唯一、`approverRoles` JSON、`enabled` | 按危险等级独立 |
| `QuotaRule` | 领用额度配置 | `hazardLevel`、`role`、`maxPerRequest`、`maxPerMonth` | `(hazardLevel, role)` 唯一 |
| `Permission` | 权限码字典 | `code` 主键、`name`、`module`、`description` | 一对多 `RolePermission` |
| `RolePermission` | 角色权限关联 | `role`、`permissionCode` 联合主键 | 属于权限码 |

## 3. ER 图

```mermaid
erDiagram
  User ||--o{ Batch : "保管"
  User ||--o{ Requisition : "申请"
  User ||--o{ ApprovalRecord : "审批"
  User ||--o{ UsageRecord : "登记"
  User ||--o{ InventoryTransaction : "操作"
  User ||--o{ WasteRecord : "创建"
  User ||--o{ WasteRecord : "处理"
  User ||--o{ Alert : "处理"
  User ||--o{ AuditLog : "产生"

  Chemical ||--o{ Batch : "包含"
  Chemical ||--o{ Requisition : "被申请"

  Batch ||--o{ InventoryTransaction : "流水"
  Batch ||--o{ Requisition : "被领用"
  Batch ||--o{ Alert : "预警"
  Batch ||--o{ WasteRecord : "报废来源"

  Requisition ||--o{ ApprovalRecord : "审批记录"
  Requisition ||--o| UsageRecord : "使用记录"
  Requisition ||--o{ WasteRecord : "废液来源"

  Permission ||--o{ RolePermission : "授予"

  User {
    string id PK
    string username UK
    string passwordHash
    Role role
    UserStatus status
    int sessionVersion
  }
  Chemical {
    string id PK
    string code UK
    string name
    HazardLevel hazardLevel
    string unit
    boolean enabled
  }
  Batch {
    string id PK
    string batchNo
    string chemicalId FK
    date expiryDate
    decimal availableQuantity
    BatchStatus status
  }
  InventoryTransaction {
    string id PK
    string batchId FK
    InventoryTxType type
    decimal quantity
    decimal balanceAfter
    string operatorId FK
  }
  Requisition {
    string id PK
    string requisitionNo UK
    string applicantId FK
    string chemicalId FK
    string batchId FK
    decimal quantity
    RequisitionStatus status
    int currentStep
  }
  ApprovalRecord {
    string id PK
    string requisitionId FK
    int step
    Role approverRole
    string approverId FK
    ApprovalAction action
  }
  UsageRecord {
    string id PK
    string requisitionId UK
    decimal usedQuantity
    decimal returnedQuantity
    string operatorId FK
  }
  WasteRecord {
    string id PK
    string wasteNo UK
    string requisitionId FK
    string batchId FK
    WasteStatus status
    string createdById FK
    string handlerId FK
  }
  Alert {
    string id PK
    string batchId FK
    WarningLevel level
    AlertStatus status
    string handledBy FK
  }
  AuditLog {
    string id PK
    string userId FK
    string module
    string action
    json detail
  }
  ApprovalRule {
    string id PK
    HazardLevel hazardLevel UK
    json approverRoles
    boolean enabled
  }
  QuotaRule {
    string id PK
    HazardLevel hazardLevel
    Role role
    decimal maxPerRequest
    decimal maxPerMonth
  }
  Permission {
    string code PK
    string name
    string module
  }
  RolePermission {
    Role role PK
    string permissionCode PK
  }
```

## 4. 关键关系说明

- **化学品 1:N 批次**：一个化学品可以有多个批次，批次号在化学品内唯一（`@@unique([chemicalId, batchNo])`）。
- **批次 1:N 库存流水**：入库、领用出库、回库、报废、库存调整都生成流水；流水带 `balanceAfter`，与批次可用量对账。
- **申请 1:N 审批记录**：按 `step` 记录教师/安全员/管理员审批动作；`(requisitionId, step)` 唯一，防止同一步重复审批。
- **申请 1:0..1 使用记录**：只有已领用的申请才能登记使用，余量回库在同一事务中写入。
- **批次/申请 1:N 废液记录**：废液可关联来源申请或批次，报废记录可关联过期批次。
- **批次 1:N 预警**：同一批次同一级别只保留一条预警（`@@unique([batchId, level])`），扫描更新提示文案而不重复创建。
- **权限 N:M 角色**：`RolePermission` 以 `(role, permissionCode)` 为主键；角色本身是枚举，不单独建角色表。
- **配置表独立**：`ApprovalRule` 与 `QuotaRule` 通过危险等级/角色映射业务规则，不依赖具体申请。

## 5. 枚举

| 枚举 | 取值 |
|---|---|
| `Role` | `STUDENT`、`TEACHER`、`SAFETY_OFFICER`、`ADMIN` |
| `HazardLevel` | `NORMAL`、`CONTROLLED`、`HIGH_RISK` |
| `UserStatus` | `ACTIVE`、`DISABLED` |
| `BatchStatus` | `IN_STOCK`、`EXHAUSTED`、`EXPIRED_LOCKED`、`DISPOSED` |
| `RequisitionStatus` | `PENDING_TEACHER`、`PENDING_SAFETY`、`PENDING_ADMIN`、`APPROVED`、`ISSUED`、`USED`、`REJECTED`、`CANCELLED` |
| `ApprovalAction` | `APPROVE`、`REJECT` |
| `InventoryTxType` | `INBOUND`、`REQUISITION_OUT`、`RETURN`、`SCRAP`、`ADJUST` |
| `WasteStatus` | `GENERATED`、`TEMP_STORED`、`HANDED_OVER`、`DISPOSED` |
| `WarningLevel` | `L1`、`L2`、`L3` |
| `AlertStatus` | `OPEN`、`ACKNOWLEDGED`、`RESOLVED` |

## 6. 约束与可追溯性

- 主键使用 `cuid()`；用户名、化学品编码、申请号、废液号等业务编号唯一。
- 申请号/废液号按 `RQ-YYYYMMDD-NNNN`、`WF-YYYYMMDD-NNNN` 生成，服务层在事务中取当日最大序号并依赖唯一约束防并发。
- 审批记录 `(requisitionId, step)` 唯一；预警 `(batchId, level)` 唯一；额度规则 `(hazardLevel, role)` 唯一。
- 批次与流水、用户与审批等外键大多使用 `Restrict` 或 `SetNull`，避免误删历史数据。
- `AuditLog` 迁移 `20270102000000_audit_log_immutable` 创建 `BEFORE UPDATE`、`BEFORE DELETE` 触发器；数据库层拒绝修改和删除，种子脚本只补充缺失记录。
- 审计日志的 `detail` 使用 JSON 保存当时状态、数量、角色、备注等快照，便于论文中展示操作留痕。

## 7. 初始化与迁移

迁移执行顺序：

```text
20261220135756_init
20261222153723_add_session_version
20261223233000_add_alert_batch_level_unique
20261223235500_add_pending_admin_status
20261227210000_add_waste_creator_receiver
20270102000000_audit_log_immutable
```

从空库初始化：

```bash
npx prisma migrate deploy
npm run db:seed
```

种子脚本写入 12 个测试账号（6 名学生、2 名教师、2 名安全员、2 名管理员；学生使用学号登录）、24 个权限码、65 条角色权限、9 种化学品、18 个批次、5 条领用申请（覆盖待教师、待安全员、已通过、已领用、已完成）、4 条废液记录（覆盖四种废液状态）和 3 条 L1/L2/L3 预警，并写入演示审计日志。种子使用固定 ID/编号的 upsert，可重复执行；审计日志只补充缺失记录。

## 8. 论文写作提示

- 第 2 章可使用 ER 图与表清单说明概念结构设计；
- 第 4 章可引用库存流水、审批记录、预警唯一约束、审计触发器说明实现细节；
- 表清单中的 14 张表与 `prisma/schema.prisma` 一一对应，答辩时可直接展开。
