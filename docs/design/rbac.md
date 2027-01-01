# RBAC 与危险等级权限设计

## 1. 角色

| 角色 | 标识 | 职责 |
|---|---|---|
| 学生 | `STUDENT` | 查看目录/批次、提交与撤回领用、登记使用与废液、查看预警 |
| 教师 | `TEACHER` | 学生默认能力 + 教师步骤审批 + 查看报表 |
| 安全员 | `SAFETY_OFFICER` | 学生默认能力 + 化学品/批次入库/安全复核/预警/废液管理/报表/审计 |
| 管理员 | `ADMIN` | 全部权限 + 用户/权限/规则配置；默认不自动出现在审批链中，规则显式配置后可审批 |

角色权限不是只写在代码里：`Permission` 保存权限码，`RolePermission` 保存角色与权限码的关联，管理员可在 `/admin/permissions` 修改；`DEFAULT_ROLE_PERMISSIONS` 仅作为种子初始化与默认矩阵参考。权限在服务端通过 `hasPermission()` 查询数据库，进程内缓存 30 秒，后台保存后立即失效。

## 2. 权限码

| 模块 | 权限码 | 说明 |
|---|---|---|
| 化学品 | `chemical:read` | 查看化学品目录、详情 |
| 化学品 | `chemical:manage` | 新增、编辑、停用/启用化学品 |
| 批次 | `batch:read` | 查看批次与库存流水 |
| 批次 | `batch:inbound` | 批次入库 |
| 批次 | `batch:manage` | 批次管理（库存调整由 `requireRole(ADMIN)` 额外约束） |
| 领用 | `requisition:read` | 查看领用申请 |
| 领用 | `requisition:create` | 提交领用申请 |
| 领用 | `requisition:cancel` | 撤回本人待审批申请 |
| 审批 | `approval:read` | 查看审批待办 |
| 审批 | `approval:teacher` | 教师步骤审批 |
| 审批 | `approval:safety` | 安全员复核 |
| 使用 | `usage:read` | 查看使用记录 |
| 使用 | `usage:create` | 登记使用与余量回库 |
| 废液 | `waste:read` | 查看废液记录 |
| 废液 | `waste:create` | 登记废液 |
| 废液 | `waste:manage` | 暂存、移交、处置、过期报废 |
| 预警 | `warning:read` | 查看预警 |
| 预警 | `warning:manage` | 确认/解决预警、触发扫描 |
| 报表 | `report:read` | 查看四类报表 |
| 报表 | `report:export` | 导出 CSV（默认仅管理员） |
| 审计 | `audit:read` | 查看审计日志 |
| 后台 | `admin:user` | 用户管理 |
| 后台 | `admin:role` | 角色权限配置 |
| 后台 | `admin:rule` | 审批链与额度规则配置 |

## 3. 角色 × 权限矩阵（默认值）

符号：`✓` 默认拥有，`—` 默认没有；实际以 `RolePermission` 表为准。

| 权限码 | 学生 | 教师 | 安全员 | 管理员 |
|---|:---:|:---:|:---:|:---:|
| `chemical:read` | ✓ | ✓ | ✓ | ✓ |
| `chemical:manage` | — | — | ✓ | ✓ |
| `batch:read` | ✓ | ✓ | ✓ | ✓ |
| `batch:inbound` | — | — | ✓ | ✓ |
| `batch:manage` | — | — | — | ✓ |
| `requisition:read` | ✓ | ✓ | ✓ | ✓ |
| `requisition:create` | ✓ | ✓ | ✓ | ✓ |
| `requisition:cancel` | ✓ | ✓ | ✓ | ✓ |
| `approval:read` | — | ✓ | ✓ | ✓ |
| `approval:teacher` | — | ✓ | — | ✓ |
| `approval:safety` | — | — | ✓ | ✓ |
| `usage:read` | ✓ | ✓ | ✓ | ✓ |
| `usage:create` | ✓ | ✓ | ✓ | ✓ |
| `waste:read` | ✓ | ✓ | ✓ | ✓ |
| `waste:create` | ✓ | ✓ | ✓ | ✓ |
| `waste:manage` | — | — | ✓ | ✓ |
| `warning:read` | ✓ | ✓ | ✓ | ✓ |
| `warning:manage` | — | — | ✓ | ✓ |
| `report:read` | — | ✓ | ✓ | ✓ |
| `report:export` | — | — | — | ✓ |
| `audit:read` | — | — | ✓ | ✓ |
| `admin:user` | — | — | — | ✓ |
| `admin:role` | — | — | — | ✓ |
| `admin:rule` | — | — | — | ✓ |

补充：

- 库存调整没有单独权限码，由 `requireRole(ADMIN)` + 服务层 `actor.role === ADMIN` 双重限制；
- 管理员默认拥有全部权限码，但默认审批链只包含教师/安全员，管理员只有在 `ApprovalRule.approverRoles` 显式包含 `ADMIN` 时才进入对应步骤；
- 学生、教师不能通过修改前端或绕过菜单获得后台权限，所有写入口在 `requirePermission` 与服务层再次校验。

## 4. 角色 × 危险等级 × 审批链

危险等级 `NORMAL`、`CONTROLLED`、`HIGH_RISK` 是领用审批与额度控制的第三维。默认审批链：

| 危险等级 | 默认审批链 | 说明 |
|---|---|---|
| `NORMAL` 普通级 | 教师 | 单级审批 |
| `CONTROLLED` 管制级 | 教师 → 安全员 | 两级审批 |
| `HIGH_RISK` 高危级 | 教师 → 安全员 | 两级审批，额度更严格 |

`getApprovalStepRole()`/`canApproveStep()` 的作用：

1. 读取 `ApprovalRule` 是否启用；
2. 从 `approverRoles` 中按 `currentStep - 1` 取所需角色；
3. 校验当前用户角色与所需角色一致；
4. 校验角色是否拥有 `approval:teacher`、`approval:safety` 或 `approval:read`（管理员）；
5. 服务层再校验 `currentStep` 对应的申请状态，防止跳步或重复审批。

后台可把某等级的审批链改为 `[TEACHER, ADMIN]`、`[SAFETY_OFFICER]` 等，但只能从教师、安全员、管理员中选择，且不能重复同一角色；改动后新建申请按新链流转。

## 5. 额度矩阵（种子 QuotaRule）

额度按“危险等级 × 角色”配置，单位继承化学品单位；下表为种子数据：

| 危险等级 | 角色 | 单次上限 | 月度上限 |
|---|---|---:|---:|
| 普通级 | 学生 | 1.000 | 5.000 |
| 普通级 | 教师 | 2.000 | 10.000 |
| 普通级 | 安全员 | 5.000 | 20.000 |
| 普通级 | 管理员 | 10.000 | 50.000 |
| 管制级 | 学生 | 0.500 | 2.000 |
| 管制级 | 教师 | 1.000 | 5.000 |
| 管制级 | 安全员 | 2.000 | 10.000 |
| 管制级 | 管理员 | 5.000 | 20.000 |
| 高危级 | 学生 | 0.100 | 0.500 |
| 高危级 | 教师 | 0.500 | 2.000 |
| 高危级 | 安全员 | 1.000 | 5.000 |
| 高危级 | 管理员 | 2.000 | 10.000 |

未配置 `QuotaRule` 时，`resolveQuota()` 按危险等级回退：

| 危险等级 | 单次默认 | 月度默认 |
|---|---:|---:|
| 普通级 | 1.000 | 5.000 |
| 管制级 | 0.500 | 2.000 |
| 高危级 | 0.100 | 0.500 |

额度校验在申请创建事务中执行：先校验单次上限，再校验“本月已用 + 本次申请 ≤ 月度上限”；已驳回/已取消申请不计入月度已用。管理员在 `/admin/rules` 修改额度时必须满足“普通级 ≥ 管制级 ≥ 高危级”，并写入审计日志。

## 6. 可见范围

- 学生只能查看本人提交的领用申请；教师可查看自己提交及审批链包含教师的申请；安全员、管理员可查看全部；
- 废液记录：创建者、关联申请人可查看；教师/安全员/管理员可查看全部；
- 教师审批步骤只能处理当前步骤为教师且状态匹配的申请；安全员同理；
- 非本人撤回、非当前步骤审批、非安全员处置废液/预警、非管理员调整库存均被服务层拒绝。

## 7. 论文写作提示

- 第 2 章可用“角色 × 权限矩阵”和“角色 × 危险等级 × 审批链”说明分类分级 RBAC；
- 第 4 章可用 `RolePermission`、`ApprovalRule`、`QuotaRule` 三张表说明权限可配置性；
- 安全测试见 `docs/security-test.md`，黑盒用例见 `docs/test-cases.md`。
