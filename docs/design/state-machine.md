# 状态机设计

平台把领用、批次、废液、预警的状态集中定义在 `src/lib/domain/state-machine.ts`，业务服务必须通过 `canTransition()` / `assertTransition()` 校验；审批链的下一状态由 `src/lib/domain/lifecycle.ts` 动态计算。页面与 Server Action 不能直接修改状态字段。

## 1. 领用申请状态机

```mermaid
stateDiagram-v2
  [*] --> PENDING_TEACHER: 学生提交申请

  PENDING_TEACHER --> PENDING_SAFETY: 教师通过，下一级为安全员
  PENDING_TEACHER --> PENDING_ADMIN: 教师通过，下一级为管理员
  PENDING_TEACHER --> APPROVED: 教师单级通过
  PENDING_TEACHER --> REJECTED: 教师驳回
  PENDING_TEACHER --> CANCELLED: 申请人撤回

  PENDING_SAFETY --> PENDING_ADMIN: 安全员通过，下一级为管理员
  PENDING_SAFETY --> APPROVED: 安全员复核通过
  PENDING_SAFETY --> REJECTED: 安全员驳回
  PENDING_SAFETY --> CANCELLED: 申请人撤回

  PENDING_ADMIN --> APPROVED: 管理员通过
  PENDING_ADMIN --> REJECTED: 管理员驳回
  PENDING_ADMIN --> CANCELLED: 申请人撤回

  APPROVED --> ISSUED: 安全员/管理员确认领用
  ISSUED --> USED: 使用登记

  REJECTED --> [*]
  CANCELLED --> [*]
  USED --> [*]
```

### 状态说明

| 状态 | 含义 | 允许触发 |
|---|---|---|
| `PENDING_TEACHER` | 待教师审批 | 教师通过/驳回、申请人撤回 |
| `PENDING_SAFETY` | 待安全员复核 | 安全员通过/驳回、申请人撤回 |
| `PENDING_ADMIN` | 待管理员审批（审批链显式包含管理员） | 管理员通过/驳回、申请人撤回 |
| `APPROVED` | 审批完成，待领用 | 确认领用 |
| `ISSUED` | 已领用，待使用登记 | 使用登记 |
| `USED` | 使用完成 | 终态 |
| `REJECTED` | 已驳回 | 终态 |
| `CANCELLED` | 已撤回 | 终态 |

### 审批链与状态

- 默认普通级：`[TEACHER]`；
- 默认管制级/高危级：`[TEACHER, SAFETY_OFFICER]`；
- 规则可在后台改为包含 `ADMIN` 的两级链；
- `getStatusForCurrentStep()` 根据审批链第 `currentStep` 的角色返回待审批状态；
- `PENDING_SAFETY → PENDING_TEACHER` 等状态机表中的回调边主要用于审批链配置变更后的兼容，正常流转仍按当前链推进。

### 并发与重复审批

- 审批更新使用 `updateMany({ id, status, currentStep })` 条件更新；
- 同一申请同一 `step` 只有一条 `ApprovalRecord`（数据库唯一约束）；
- 条件更新影响 0 行时抛出“申请已被其他审批人处理或状态已变化”。

## 2. 批次状态机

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

说明：

- `availableQuantity` 是唯一可用量口径，入库、出库、回库、调整都在同一事务更新批次并写流水；
- 领用出库要求 `IN_STOCK` 且未过期；过期扫描会把可用量大于 0 的过期批次置为 `EXPIRED_LOCKED`；
- 过期批次报废记录完成处置后，批次置 `DISPOSED`、可用量 0，并写入负数 `SCRAP` 流水；
- 非过期批次处置废液不会自动改变批次状态。

## 3. 废液状态机

```mermaid
stateDiagram-v2
  [*] --> GENERATED: 废液登记/报废创建
  GENERATED --> TEMP_STORED: 安全员确认暂存
  TEMP_STORED --> HANDED_OVER: 安全员登记移交
  HANDED_OVER --> DISPOSED: 安全员登记处置完成
  DISPOSED --> [*]
```

- 暂存必须填写暂存位置；
- 移交必须填写移交日期、处置单位与接收人；
- 处置必须填写处置方式与处置日期；
- 跳步、已处置后继续推进均被状态机拒绝；
- 过期批次报废记录处置完成后会联动批次 `DISPOSED`、库存清零、`SCRAP` 流水和未解决预警关闭。

## 4. 预警状态机

```mermaid
stateDiagram-v2
  [*] --> OPEN: 扫描生成预警
  OPEN --> ACKNOWLEDGED: 安全员确认
  ACKNOWLEDGED --> RESOLVED: 安全员填写处理说明并解决
  RESOLVED --> [*]
```

- `OPEN → RESOLVED` 不允许直接跳步；
- L3 预警不能通过预警页直接解决，必须走过期批次报废处置流程；
- 预警扫描按 `(batchId, level)` 唯一，重复扫描不会重复创建 OPEN 预警。

## 5. 事务与审计

状态更新与关联副作用在同一事务中完成，例如：

| 操作 | 状态更新 | 同事务副作用 |
|---|---|---|
| 教师/安全员审批 | 申请 `status`、`currentStep` | 写入 `ApprovalRecord`、审计日志 |
| 确认领用 | `APPROVED → ISSUED` | 批次可用量扣减/状态、负数 `REQUISITION_OUT` 流水、审计 |
| 使用登记 | `ISSUED → USED` | 使用记录、正数 `RETURN` 流水、批次回库状态、审计 |
| 废液处置 | `HANDED_OVER → DISPOSED` | 废液处置字段、过期批次报废、`SCRAP` 流水、预警关闭、审计 |
| 库存调整 | 批次可用量 | `ADJUST` 流水、审计（仅管理员） |

审计日志由 `writeAudit` 写入；数据库触发器保证 `AuditLog` 不可修改或删除。

## 6. 论文写作提示

- 第 2 章可使用三个主状态图说明业务对象生命周期；
- 第 4 章可引用条件更新、唯一约束和事务副作用表说明并发与一致性实现；
- 状态定义与 `STATE_TRANSITIONS`、`lifecycle.ts` 一一对应。
