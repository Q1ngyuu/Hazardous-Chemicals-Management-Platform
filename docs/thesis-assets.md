# 论文素材汇总

本文档把论文第 2、4、5 章可直接使用的表结构、状态图、权限矩阵、测试统计与截图位置集中列出。详细设计见 `docs/design/`，测试证据见 `docs/test-cases.md`、`docs/security-test.md`。

## 1. 表结构清单

数据库共 14 张业务表、10 个枚举，完整字段见 `prisma/schema.prisma` 与 `docs/design/database.md`。

| 序号 | 表名 | 中文名称 | 主要字段 | 关系 |
|---|---|---|---|---|
| 1 | `User` | 用户 | `username`、`passwordHash`、`role`、`status`、`sessionVersion` | 申请、审批、使用、废液、流水、预警、审计 |
| 2 | `Chemical` | 化学品 | `code`、`name`、`hazardLevel`、`unit`、预警阈值、`enabled` | 1:N 批次、领用 |
| 3 | `Batch` | 批次库存 | `batchNo`、`expiryDate`、`initialQuantity`、`availableQuantity`、`status` | 属于化学品；流水、领用、预警、废液 |
| 4 | `InventoryTransaction` | 库存流水 | `type`、`quantity`、`balanceAfter`、`refType/refId` | 属于批次、操作人 |
| 5 | `Requisition` | 领用申请 | `requisitionNo`、`status`、`currentStep`、数量、用途、驳回原因 | 申请人、化学品、批次；审批/使用/废液 |
| 6 | `ApprovalRecord` | 审批记录 | `step`、`approverRole`、`action`、`comment` | 属于申请、审批人；`(requisitionId, step)` 唯一 |
| 7 | `UsageRecord` | 使用登记 | `usedQuantity`、`returnedQuantity`、`usageDate` | 1:1 申请；操作人 |
| 8 | `WasteRecord` | 废液/报废记录 | `wasteNo`、`category`、`quantity`、`status`、处置字段 | 可选关联申请、批次；创建人/处理人 |
| 9 | `AuditLog` | 审计日志 | `module`、`action`、`targetType/targetId`、`detail` | 可选关联用户；只追加 |
| 10 | `Alert` | 过期预警 | `batchId`、`level`、`status`、`message`、`handledBy` | 批次；`(batchId, level)` 唯一 |
| 11 | `ApprovalRule` | 审批链规则 | `hazardLevel`、`approverRoles`、`enabled` | 按危险等级唯一 |
| 12 | `QuotaRule` | 领用额度规则 | `hazardLevel`、`role`、`maxPerRequest`、`maxPerMonth` | `(hazardLevel, role)` 唯一 |
| 13 | `Permission` | 权限码字典 | `code`、`name`、`module`、`description` | 1:N `RolePermission` |
| 14 | `RolePermission` | 角色权限 | `role`、`permissionCode` | `(role, permissionCode)` 联合主键 |

枚举：`Role`、`HazardLevel`、`UserStatus`、`BatchStatus`、`RequisitionStatus`、`ApprovalAction`、`InventoryTxType`、`WasteStatus`、`WarningLevel`、`AlertStatus`。

## 2. 状态流转图

### 2.1 领用申请

```mermaid
stateDiagram-v2
  [*] --> PENDING_TEACHER: 提交申请
  PENDING_TEACHER --> PENDING_SAFETY: 教师通过（下一级安全员）
  PENDING_TEACHER --> PENDING_ADMIN: 教师通过（下一级管理员）
  PENDING_TEACHER --> APPROVED: 教师单级通过
  PENDING_TEACHER --> REJECTED: 教师驳回
  PENDING_TEACHER --> CANCELLED: 申请人撤回
  PENDING_SAFETY --> PENDING_ADMIN: 安全员通过（下一级管理员）
  PENDING_SAFETY --> APPROVED: 安全员复核通过
  PENDING_SAFETY --> REJECTED: 安全员驳回
  PENDING_SAFETY --> CANCELLED: 申请人撤回
  PENDING_ADMIN --> APPROVED: 管理员通过
  PENDING_ADMIN --> REJECTED: 管理员驳回
  PENDING_ADMIN --> CANCELLED: 申请人撤回
  APPROVED --> ISSUED: 确认领用
  ISSUED --> USED: 使用登记
  REJECTED --> [*]
  CANCELLED --> [*]
  USED --> [*]
```

### 2.2 批次库存

```mermaid
stateDiagram-v2
  [*] --> IN_STOCK: 入库
  IN_STOCK --> EXHAUSTED: 领用后可用量归零
  IN_STOCK --> EXPIRED_LOCKED: 过期扫描锁定
  IN_STOCK --> DISPOSED: 过期报废处置完成
  EXHAUSTED --> IN_STOCK: 余量回库且未过期
  EXHAUSTED --> EXPIRED_LOCKED: 回库时已过期
  EXHAUSTED --> DISPOSED: 过期报废处置完成
  EXPIRED_LOCKED --> IN_STOCK: 未过期回库（兼容路径）
  EXPIRED_LOCKED --> DISPOSED: 过期报废处置完成
  DISPOSED --> [*]
```

### 2.3 废液与预警

```mermaid
stateDiagram-v2
  state 废液 {
    [*] --> GENERATED: 登记
    GENERATED --> TEMP_STORED: 暂存
    TEMP_STORED --> HANDED_OVER: 移交
    HANDED_OVER --> DISPOSED: 处置
    DISPOSED --> [*]
  }
  state 预警 {
    [*] --> OPEN: 扫描
    OPEN --> ACKNOWLEDGED: 确认
    ACKNOWLEDGED --> RESOLVED: 解决
    RESOLVED --> [*]
  }
```

## 3. 权限矩阵

默认角色权限（`✓` 默认拥有，`—` 默认没有；实际以 `RolePermission` 表为准）：

| 能力 | 学生 | 教师 | 安全员 | 管理员 |
|---|:---:|:---:|:---:|:---:|
| 查看化学品/批次 | ✓ | ✓ | ✓ | ✓ |
| 管理化学品 | — | — | ✓ | ✓ |
| 批次入库 | — | — | ✓ | ✓ |
| 库存调整 | — | — | — | ✓ |
| 提交/撤回领用 | ✓ | ✓ | ✓ | ✓ |
| 教师步骤审批 | — | ✓ | — | ✓（需配置审批链） |
| 安全员步骤复核 | — | — | ✓ | ✓（需配置审批链） |
| 确认领用 | ✓（本人申请） | — | ✓ | ✓ |
| 使用登记 | ✓ | ✓ | ✓ | ✓ |
| 废液登记 | ✓ | ✓ | ✓ | ✓ |
| 废液暂存/移交/处置 | — | — | ✓ | ✓ |
| 预警查看 | ✓ | ✓ | ✓ | ✓ |
| 预警处理/扫描 | — | — | ✓ | ✓ |
| 报表查看 | — | ✓ | ✓ | ✓ |
| CSV 报表导出 | — | — | — | ✓ |
| 审计日志 | — | — | ✓ | ✓ |
| 用户/权限/规则管理 | — | — | — | ✓ |

审批链默认矩阵：

| 危险等级 | 审批链 |
|---|---|
| `NORMAL` 普通级 | 教师 |
| `CONTROLLED` 管制级 | 教师 → 安全员 |
| `HIGH_RISK` 高危级 | 教师 → 安全员 |

额度默认矩阵（种子 `QuotaRule`，单位继承化学品）：

| 危险等级 | 学生单次/月度 | 教师单次/月度 | 安全员单次/月度 | 管理员单次/月度 |
|---|---:|---:|---:|---:|
| 普通级 | 1 / 5 | 2 / 10 | 5 / 20 | 10 / 50 |
| 管制级 | 0.5 / 2 | 1 / 5 | 2 / 10 | 5 / 20 |
| 高危级 | 0.1 / 0.5 | 0.5 / 2 | 1 / 5 | 2 / 10 |

完整 24 个权限码见 `docs/design/rbac.md`。

## 4. 测试用例统计

| 类别 | 数量 | 位置 | 最新结果 |
|---|---:|---|---|
| 单元测试 | 55 个用例 / 10 个文件 | `tests/*.test.ts` | `npm test` 通过 |
| 集成测试 | 21 个用例 / 2 个文件 | `tests/integration/workflow.test.ts`、`security.test.ts` | `npm run test:integration` 通过 |
| 黑盒测试用例 | 30 条 | `docs/test-cases.md` | 23 条通过、7 条“待人工执行” |
| 安全越权测试 | 20 个场景 | `docs/security-test.md` | 通过（集成 + 浏览器复核） |
| 自动化用例合计 | 76 个 | 单元 + 集成 | 全部通过 |

测试覆盖：

- 预警边界 31/30/8/7/0/-1；
- 状态机合法/非法流转；
- 四角色权限矩阵、审批步骤角色判定；
- 额度单次/月度边界与自然月归属；
- 当日编号、上海自然日；
- 领用审批全流程、库存扣减/回库、废液闭环、过期报废；
- 越权、超量、负数、L2/L3、重复审批、非本人查看/撤回、会话失效、审计不可篡改。

## 5. 关键截图位置

以下截图保存在 `docs/screenshots/`，均为生产构建、1366×768：

| 文件 | 内容 | 建议使用章节 |
|---|---|---|
| `docs/screenshots/01-login.png` | 登录页 | 系统实现/登录认证 |
| `docs/screenshots/02-student-dashboard.png` | 学生工作台 | 四类角色工作台 |
| `docs/screenshots/03-teacher-dashboard.png` | 教师工作台 | 审批角色 |
| `docs/screenshots/04-safety-dashboard.png` | 安全员工作台 | 预警/废液/复核 |
| `docs/screenshots/05-admin-dashboard.png` | 管理员工作台 | 后台管理 |
| `docs/screenshots/06-warnings.png` | 三级预警页 | 创新点 2 |
| `docs/screenshots/07-reports.png` | 统计报表页 | 报表与导出 |
| `docs/screenshots/08-requisitions.png` | 领用申请列表 | 领用与状态机 |

## 6. 论文素材与章节对应

| 论文位置 | 建议素材 | 来源 |
|---|---|---|
| 第 2 章 需求/总体设计 | 四层架构图、用例图（四角色）、审批链矩阵 | `docs/design/architecture.md`、`docs/design/rbac.md` |
| 第 2 章 数据库设计 | ER 图、14 张表清单、枚举 | `docs/design/database.md`、本文第 1 节 |
| 第 2 章 状态机设计 | 领用/批次/废液/预警状态图 | 本文第 2 节、`docs/design/state-machine.md` |
| 第 4 章 系统实现 | 服务层事务、条件更新、库存流水、审计不可变 | `docs/design/architecture.md`、`src/lib/services/` |
| 第 4 章 角色权限 | 角色×权限矩阵、角色×等级审批链、额度矩阵 | 本文第 3 节、`docs/design/rbac.md` |
| 第 5 章 测试 | 55 单元、21 集成、30 黑盒、20 安全场景 | 本文第 4 节、`docs/test-cases.md`、`docs/security-test.md` |
| 第 5 章 运行截图 | 登录、四角色工作台、预警、报表、领用列表 | `docs/screenshots/` |
| 答辩演示 | 12～15 分钟演示脚本 | `docs/demo-script.md` |

## 7. 文档与证据索引

- 架构：`docs/design/architecture.md`
- 数据库：`docs/design/database.md`
- 状态机：`docs/design/state-machine.md`
- RBAC：`docs/design/rbac.md`
- 黑盒用例：`docs/test-cases.md`
- 安全测试：`docs/security-test.md`
- 验收清单：`docs/acceptance-checklist.md`
- 演示脚本：`docs/demo-script.md`
- 截图：`docs/screenshots/01-login.png`～`08-requisitions.png`
- 测试源码：`tests/*.test.ts`、`tests/integration/*.test.ts`
