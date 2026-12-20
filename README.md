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

> 当前阶段：工程骨架已搭建，业务功能尚未实现。本文档为项目总体说明草稿，将随开发进度持续完善。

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

| 角色 | 标识 | 主要职责（规划） |
|---|---|---|
| 学生 | `STUDENT` | 提交领用申请、进行使用登记 |
| 教师 | `TEACHER` | 审批领用申请、掌握使用情况 |
| 安全员 | `SAFETY_OFFICER` | 安全复核、预警处置、废液回收管理 |
| 管理员 | `ADMIN` | 用户与角色管理、化学品基础数据、审批规则等后台配置 |

## 功能规划

1. **化学品与批次库存**：化学品分类分级登记、批次入库、库存实时查询与批次台账；
2. **保质期预警**：三级预警列表、预警处置与过期锁定；
3. **领用申请与多级审批**：领用申请、额度校验、教师审批、安全员复核与审批留痕；
4. **使用登记**：实际用量登记、剩余量回库与使用留痕；
5. **废液回收**：废液产生、暂存、移交与处置登记，形成从领用到废弃的闭环；
6. **安全审计与统计报表**：关键写操作审计日志，按化学品、批次、责任人、时间等维度查询统计；
7. **用户与权限管理**：账号管理、角色分配、审批规则与基础数据维护。

## 技术栈与架构

- **框架**：Next.js（App Router）+ React + TypeScript
- **样式与组件**：Tailwind CSS + shadcn/ui
- **数据访问**：Prisma ORM + PostgreSQL
- **服务端逻辑**：Server Actions + Route Handlers
- **测试**：Vitest
- **辅助库**：Zod、bcryptjs、date-fns、lucide-react、sonner、recharts

系统按四层组织：

1. **表现层**：App Router 页面与组件，按角色适配工作台；
2. **接口/动作层**：Server Actions 与 Route Handlers，统一校验与鉴权入口；
3. **服务层**：领用审批、库存扣减、预警判定、状态机流转、额度控制等业务规则；
4. **数据访问层**：Prisma Client 访问 PostgreSQL，事务保证库存与流水一致。

## 目录结构

```text
.
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login                 # 登录
│  │  ├─ (dashboard)/
│  │  │  ├─ chemicals/                # 化学品
│  │  │  ├─ batches/                  # 批次库存
│  │  │  ├─ requisitions/             # 领用申请
│  │  │  ├─ approvals/                # 审批
│  │  │  ├─ usage/                    # 使用登记
│  │  │  ├─ waste/                    # 废液回收
│  │  │  ├─ warnings/                 # 过期预警
│  │  │  ├─ reports/                  # 统计报表
│  │  │  ├─ audit-logs/               # 审计日志
│  │  │  └─ admin/                    # 后台管理
│  │  └─ api/health/                  # 健康检查
│  ├─ actions/                        # Server Actions
│  ├─ components/{ui,layout,shared}/  # 组件
│  └─ lib/{domain,services,validators}/ # 领域、服务与校验
├─ prisma/
│  ├─ schema.prisma                   # 数据模型（占位）
│  └─ seed.ts                         # 种子数据入口（占位）
├─ tests/                             # Vitest 测试
├─ docs/                              # 项目文档
├─ docker-compose.yml                 # 可选 PostgreSQL 部署
├─ prisma7.config.ts                  # Prisma 7 配置
└─ .env.example                       # 环境变量示例
```

## 关键业务规则（设计约定）

- 领用申请需校验批次库存、领用额度与过期状态；
- 确认领用（`APPROVED` → `ISSUED`）时，在 Prisma 事务中扣减批次可用量并写入库存流水；
- 使用登记时回库剩余量，并写入库存流水；
- 批次过期后自动锁定，禁止新建领用与出库；
- 领用审批、库存变更、废液处置等关键写操作记录审计日志；
- 所有状态流转集中定义，业务服务负责校验与执行；
- 服务端鉴权覆盖每个 Server Action 与 Route Handler 入口。

## 环境变量

复制 `.env.example` 为 `.env`，并按本机环境填写：

| 变量 | 说明 | 示例 |
|---|---|---|
| `DATABASE_URL` | PostgreSQL 连接串（本地库名 `lab_chem`） | `postgresql://postgres:postgres@localhost:5432/lab_chem?schema=public` |
| `AUTH_SECRET` | 会话签名密钥，不少于 32 字节随机字符串 | 使用密钥生成工具生成 |
| `CRON_SECRET` | 定时任务（过期预警）调用密钥 | 使用随机字符串 |

`.env` 已被 `.gitignore` 忽略，不要提交到仓库。使用 `docker-compose.yml` 时如宿主机 PostgreSQL 已占用 5432 端口，可通过 `POSTGRES_PORT=5433` 指定其他端口，并同步修改 `DATABASE_URL`。

## 快速开始

环境要求：Node.js 24 LTS 及以上（本机实测 v26.4.0）、npm、PostgreSQL（可选 Docker 提供 PostgreSQL 16）。

```bash
# 1. 克隆仓库
git clone https://github.com/Q1ngyuu/Hazardous-Chemicals-Management-Platform.git
cd Hazardous-Chemicals-Management-Platform

# 2. 安装依赖
npm install

# 3. 配置环境变量（Windows PowerShell）
Copy-Item .env.example .env
# macOS / Linux: cp .env.example .env

# 4. 确保本机 PostgreSQL 已创建 lab_chem 数据库，并填写 .env

# 5. 数据模型完成后执行迁移与种子
npm run db:migrate
npm run db:seed

# 6. 启动开发服务器
npm run dev
```

浏览器访问 `http://localhost:3000`，健康检查地址为 `http://localhost:3000/api/health`。

> 当前 `prisma/schema.prisma` 仅为占位文件，`db:migrate` 与 `db:seed` 需在后续步骤补充数据模型与种子数据后使用。

## 常用脚本

| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run lint` | ESLint 检查 |
| `npm test` | 运行 Vitest 测试 |
| `npm run db:up` | 通过 Docker Compose 启动 PostgreSQL（可选） |
| `npm run db:migrate` | 执行 Prisma 迁移 |
| `npm run db:seed` | 执行种子数据脚本 |
| `npm run db:studio` | 打开 Prisma Studio |

## 项目进度

- [x] Next.js（App Router）+ TypeScript + Tailwind CSS 工程初始化
- [x] shadcn/ui 初始化与常用组件接入
- [x] Prisma 配置、依赖与占位 schema
- [x] `.env.example`、`docker-compose.yml` 与健康检查接口
- [x] Vitest 配置与健康检查测试
- [x] Git 初始化、首次提交与远程仓库推送
- [ ] 数据库模型、迁移与种子数据
- [ ] 登录、会话与四类角色账号体系
- [ ] 分类分级 RBAC、审批规则配置与服务端鉴权
- [ ] 全生命周期状态机与批次保质期预警
- [ ] 化学品、批次、领用、审批、使用、废液、审计与报表模块
- [ ] 业务测试、权限测试与状态流转测试

## 文档与参考

- 项目文档目录：[docs/README.md](docs/README.md)
- 需求依据：开题报告、任务书与开题答辩 PPT（以学校归档版本为准）
- 远程仓库：<https://github.com/Q1ngyuu/Hazardous-Chemicals-Management-Platform>

## 范围边界

本项目不包含 AI/RAG/LLM 问答、微信小程序、手机 App、区块链、微服务、大屏可视化与复杂 DevOps 内容，重点聚焦于面向毕业设计规模的全栈实现、状态机、批次预警与分级权限控制。
