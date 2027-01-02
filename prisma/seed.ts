import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";

import {
  AlertStatus,
  ApprovalAction,
  BatchStatus,
  HazardLevel,
  InventoryTxType,
  Prisma,
  PrismaClient,
  RequisitionStatus,
  Role,
  UserStatus,
  WarningLevel,
  WasteStatus,
} from "../src/generated/prisma/client";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("缺少 DATABASE_URL，无法执行种子数据");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: DATABASE_URL }),
});

const DAY_MS = 24 * 60 * 60 * 1000;
const seedNow = new Date();

function daysAgo(days: number) {
  return new Date(seedNow.getTime() - days * DAY_MS);
}

function daysFromNow(days: number) {
  return new Date(seedNow.getTime() + days * DAY_MS);
}

function monthsBefore(date: Date, months: number) {
  const value = new Date(date);
  value.setMonth(value.getMonth() - months);
  return value;
}

function getOrThrow<T>(map: Map<string, T>, key: string, label: string): T {
  const value = map.get(key);
  if (value === undefined) {
    throw new Error(`未找到${label}：${key}`);
  }
  return value;
}

type UserSeed = {
  username: string;
  name: string;
  studentNo?: string;
  role: Role;
  department: string;
  lab?: string;
  phone: string;
};

type PermissionSeed = {
  code: string;
  name: string;
  module: string;
  description: string;
};

type ChemicalSeed = {
  code: string;
  name: string;
  casNo: string;
  category: string;
  hazardLevel: HazardLevel;
  unit: string;
  spec: string;
  storageCondition: string;
  shelfLifeMonths: number;
  nearExpiryDays: number;
  criticalExpiryDays: number;
  safeStock: string;
  remark: string;
};

type BatchSeed = {
  batchNo: string;
  chemicalCode: string;
  expiryInDays: number;
  initialQuantity: string;
  availableQuantity: string;
  storageLocation: string;
  status: BatchStatus;
  remark: string;
};

type RequisitionSeed = {
  requisitionNo: string;
  chemicalCode: string;
  batchNo: string;
  quantity: string;
  purpose: string;
  projectName: string;
  expectedReturnInDays: number;
  status: RequisitionStatus;
  currentStep: number;
  createdDaysAgo: number;
  issuedDaysAgo?: number;
  usedDaysAgo?: number;
};

type ApprovalSeed = {
  requisitionNo: string;
  step: number;
  approverRole: Role;
  approverUsername: string;
  action: ApprovalAction;
  comment: string;
  createdDaysAgo: number;
};

type AuditSeed = {
  id: string;
  actorUsername: string;
  module: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: Prisma.InputJsonValue;
  createdDaysAgo: number;
};

type SeedUser = {
  id: string;
  name: string;
  role: Role;
};

type SeedChemical = {
  id: string;
  name: string;
  unit: string;
  shelfLifeMonths: number;
  nearExpiryDays: number;
  criticalExpiryDays: number;
};

type SeedRequisition = {
  id: string;
  requisitionNo: string;
  issuedAt: Date | null;
  usedAt: Date | null;
};

const userSeeds: UserSeed[] = [
  {
    username: "student01",
    name: "张同学",
    studentNo: "2023001001",
    role: Role.STUDENT,
    department: "化学工程系",
    lab: "基础化学实验室",
    phone: "13800000001",
  },
  {
    username: "student02",
    name: "李同学",
    studentNo: "2023001002",
    role: Role.STUDENT,
    department: "化学工程系",
    lab: "基础化学实验室",
    phone: "13800000011",
  },
  {
    username: "student03",
    name: "陈同学",
    studentNo: "2023001003",
    role: Role.STUDENT,
    department: "应用化学系",
    lab: "分析化学实验室",
    phone: "13800000012",
  },
  {
    username: "student04",
    name: "刘同学",
    studentNo: "2023001004",
    role: Role.STUDENT,
    department: "应用化学系",
    lab: "分析化学实验室",
    phone: "13800000013",
  },
  {
    username: "student05",
    name: "周同学",
    studentNo: "2023001005",
    role: Role.STUDENT,
    department: "材料科学与工程系",
    lab: "材料制备实验室",
    phone: "13800000014",
  },
  {
    username: "student06",
    name: "吴同学",
    studentNo: "2023001006",
    role: Role.STUDENT,
    department: "材料科学与工程系",
    lab: "材料制备实验室",
    phone: "13800000015",
  },
  {
    username: "teacher01",
    name: "王老师",
    role: Role.TEACHER,
    department: "化学工程系",
    lab: "基础化学实验室",
    phone: "13800000002",
  },
  {
    username: "teacher02",
    name: "李老师",
    role: Role.TEACHER,
    department: "应用化学系",
    lab: "分析化学实验室",
    phone: "13800000021",
  },
  {
    username: "safety01",
    name: "赵安全",
    role: Role.SAFETY_OFFICER,
    department: "实验室安全管理中心",
    lab: "危化品库",
    phone: "13800000003",
  },
  {
    username: "safety02",
    name: "钱安全",
    role: Role.SAFETY_OFFICER,
    department: "实验室安全管理中心",
    lab: "危化品库",
    phone: "13800000022",
  },
  {
    username: "admin01",
    name: "系统管理员",
    role: Role.ADMIN,
    department: "实验室与设备管理处",
    phone: "13800000004",
  },
  {
    username: "admin02",
    name: "系统管理员二",
    role: Role.ADMIN,
    department: "实验室与设备管理处",
    phone: "13800000023",
  },
];

const permissionSeeds: PermissionSeed[] = [
  {
    code: "chemical:read",
    name: "查看化学品",
    module: "Chemical",
    description: "查看化学品基础数据",
  },
  {
    code: "chemical:manage",
    name: "维护化学品",
    module: "Chemical",
    description: "新增、修改或停用化学品基础数据",
  },
  {
    code: "batch:read",
    name: "查看批次库存",
    module: "Batch",
    description: "查看批次、库存与库位信息",
  },
  {
    code: "batch:inbound",
    name: "批次入库",
    module: "Batch",
    description: "登记新的批次入库",
  },
  {
    code: "batch:manage",
    name: "批次维护",
    module: "Batch",
    description: "批次调整、报废与处置",
  },
  {
    code: "requisition:read",
    name: "查看领用申请",
    module: "Requisition",
    description: "查看领用申请与流转状态",
  },
  {
    code: "requisition:create",
    name: "提交领用申请",
    module: "Requisition",
    description: "提交自己的领用申请",
  },
  {
    code: "requisition:cancel",
    name: "取消领用申请",
    module: "Requisition",
    description: "取消尚未完成的本人领用申请",
  },
  {
    code: "approval:read",
    name: "查看审批",
    module: "Approval",
    description: "查看审批记录与待办事项",
  },
  {
    code: "approval:teacher",
    name: "教师审批",
    module: "Approval",
    description: "教师审批领用申请",
  },
  {
    code: "approval:safety",
    name: "安全员复核",
    module: "Approval",
    description: "安全员复核管制级与高危级领用申请",
  },
  {
    code: "usage:read",
    name: "查看使用登记",
    module: "Usage",
    description: "查看化学品使用登记记录",
  },
  {
    code: "usage:create",
    name: "提交使用登记",
    module: "Usage",
    description: "登记领用后的实际使用与回库情况",
  },
  {
    code: "waste:read",
    name: "查看废液记录",
    module: "Waste",
    description: "查看废液产生、暂存、移交与处置记录",
  },
  {
    code: "waste:create",
    name: "登记废液",
    module: "Waste",
    description: "登记废液产生与基本信息",
  },
  {
    code: "waste:manage",
    name: "废液处置管理",
    module: "Waste",
    description: "维护废液暂存、移交与处置状态",
  },
  {
    code: "warning:read",
    name: "查看预警",
    module: "Warning",
    description: "查看批次保质期预警",
  },
  {
    code: "warning:manage",
    name: "处置预警",
    module: "Warning",
    description: "确认或解除批次保质期预警",
  },
  {
    code: "report:read",
    name: "查看报表",
    module: "Report",
    description: "查看库存、领用与废液统计报表",
  },
  {
    code: "report:export",
    name: "导出报表",
    module: "Report",
    description: "导出统计报表",
  },
  {
    code: "audit:read",
    name: "查看审计日志",
    module: "Audit",
    description: "查看关键操作审计日志",
  },
  {
    code: "admin:user",
    name: "用户管理",
    module: "Admin",
    description: "管理用户账号与角色",
  },
  {
    code: "admin:role",
    name: "角色权限管理",
    module: "Admin",
    description: "维护角色与权限分配",
  },
  {
    code: "admin:rule",
    name: "审批与额度配置",
    module: "Admin",
    description: "维护审批链与领用额度规则",
  },
];

const studentBasePermissions = [
  "chemical:read",
  "batch:read",
  "requisition:read",
  "requisition:create",
  "requisition:cancel",
  "usage:read",
  "usage:create",
  "waste:read",
  "waste:create",
  "warning:read",
];

const rolePermissionSeeds: Array<{ role: Role; permissionCodes: string[] }> = [
  { role: Role.STUDENT, permissionCodes: studentBasePermissions },
  {
    role: Role.TEACHER,
    permissionCodes: [
      ...studentBasePermissions,
      "approval:read",
      "approval:teacher",
      "warning:read",
      "report:read",
    ],
  },
  {
    role: Role.SAFETY_OFFICER,
    permissionCodes: [
      ...studentBasePermissions,
      "chemical:manage",
      "approval:read",
      "approval:safety",
      "batch:inbound",
      "warning:read",
      "warning:manage",
      "waste:manage",
      "report:read",
      "audit:read",
    ],
  },
  {
    role: Role.ADMIN,
    permissionCodes: permissionSeeds.map((permission) => permission.code),
  },
];

const approvalRuleSeeds = [
  {
    hazardLevel: HazardLevel.NORMAL,
    approverRoles: ["TEACHER"],
    remark: "普通级：教师审批",
  },
  {
    hazardLevel: HazardLevel.CONTROLLED,
    approverRoles: ["TEACHER", "SAFETY_OFFICER"],
    remark: "管制级：教师审批后安全员复核",
  },
  {
    hazardLevel: HazardLevel.HIGH_RISK,
    approverRoles: ["TEACHER", "SAFETY_OFFICER"],
    remark: "高危级：教师审批后安全员复核，额度从严",
  },
];

const quotaRuleSeeds: Array<{
  hazardLevel: HazardLevel;
  role: Role;
  maxPerRequest: string;
  maxPerMonth: string;
}> = [
  // 普通级：单位按化学品自身单位（L/kg/g）解释
  { hazardLevel: HazardLevel.NORMAL, role: Role.STUDENT, maxPerRequest: "1.000", maxPerMonth: "5.000" },
  { hazardLevel: HazardLevel.NORMAL, role: Role.TEACHER, maxPerRequest: "2.000", maxPerMonth: "10.000" },
  { hazardLevel: HazardLevel.NORMAL, role: Role.SAFETY_OFFICER, maxPerRequest: "5.000", maxPerMonth: "20.000" },
  { hazardLevel: HazardLevel.NORMAL, role: Role.ADMIN, maxPerRequest: "10.000", maxPerMonth: "50.000" },
  // 管制级
  { hazardLevel: HazardLevel.CONTROLLED, role: Role.STUDENT, maxPerRequest: "0.500", maxPerMonth: "2.000" },
  { hazardLevel: HazardLevel.CONTROLLED, role: Role.TEACHER, maxPerRequest: "1.000", maxPerMonth: "5.000" },
  { hazardLevel: HazardLevel.CONTROLLED, role: Role.SAFETY_OFFICER, maxPerRequest: "2.000", maxPerMonth: "10.000" },
  { hazardLevel: HazardLevel.CONTROLLED, role: Role.ADMIN, maxPerRequest: "5.000", maxPerMonth: "20.000" },
  // 高危级：额度更严
  { hazardLevel: HazardLevel.HIGH_RISK, role: Role.STUDENT, maxPerRequest: "0.100", maxPerMonth: "0.500" },
  { hazardLevel: HazardLevel.HIGH_RISK, role: Role.TEACHER, maxPerRequest: "0.500", maxPerMonth: "2.000" },
  { hazardLevel: HazardLevel.HIGH_RISK, role: Role.SAFETY_OFFICER, maxPerRequest: "1.000", maxPerMonth: "5.000" },
  { hazardLevel: HazardLevel.HIGH_RISK, role: Role.ADMIN, maxPerRequest: "2.000", maxPerMonth: "10.000" },
];

const chemicalSeeds: ChemicalSeed[] = [
  {
    code: "C-ETHANOL",
    name: "乙醇",
    casNo: "64-17-5",
    category: "有机溶剂",
    hazardLevel: HazardLevel.NORMAL,
    unit: "L",
    spec: "500mL/瓶（分析纯）",
    storageCondition: "阴凉、通风、远离火源",
    shelfLifeMonths: 36,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "10.000",
    remark: "常用有机溶剂",
  },
  {
    code: "C-NACL",
    name: "氯化钠",
    casNo: "7647-14-5",
    category: "无机盐",
    hazardLevel: HazardLevel.NORMAL,
    unit: "kg",
    spec: "500g/瓶（分析纯）",
    storageCondition: "干燥、密封保存",
    shelfLifeMonths: 60,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "5.000",
    remark: "基础无机试剂",
  },
  {
    code: "C-NA2CO3",
    name: "碳酸钠",
    casNo: "497-19-8",
    category: "无机盐",
    hazardLevel: HazardLevel.NORMAL,
    unit: "kg",
    spec: "500g/瓶（分析纯）",
    storageCondition: "干燥、密封保存",
    shelfLifeMonths: 36,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "3.000",
    remark: "基础无机试剂",
  },
  {
    code: "C-H2SO4",
    name: "浓硫酸",
    casNo: "7664-93-9",
    category: "腐蚀性试剂",
    hazardLevel: HazardLevel.CONTROLLED,
    unit: "L",
    spec: "500mL/瓶（分析纯）",
    storageCondition: "防腐蚀试剂柜、阴凉通风",
    shelfLifeMonths: 36,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "2.000",
    remark: "强腐蚀性，教师与安全员双审",
  },
  {
    code: "C-KMNO4",
    name: "高锰酸钾",
    casNo: "7722-64-7",
    category: "氧化剂",
    hazardLevel: HazardLevel.CONTROLLED,
    unit: "kg",
    spec: "500g/瓶（分析纯）",
    storageCondition: "氧化剂专柜、远离还原剂",
    shelfLifeMonths: 24,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "1.000",
    remark: "强氧化剂，管制级",
  },
  {
    code: "C-ACETONE",
    name: "丙酮",
    casNo: "67-64-1",
    category: "有机溶剂",
    hazardLevel: HazardLevel.CONTROLLED,
    unit: "L",
    spec: "500mL/瓶（分析纯）",
    storageCondition: "易燃试剂柜、阴凉通风",
    shelfLifeMonths: 24,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "5.000",
    remark: "易制毒管制类有机溶剂",
  },
  {
    code: "C-KCN",
    name: "氰化钾",
    casNo: "151-50-8",
    category: "剧毒化学品",
    hazardLevel: HazardLevel.HIGH_RISK,
    unit: "g",
    spec: "100g/瓶（分析纯）",
    storageCondition: "剧毒品专柜、双人双锁",
    shelfLifeMonths: 24,
    nearExpiryDays: 60,
    criticalExpiryDays: 15,
    safeStock: "50.000",
    remark: "剧毒，双人双锁保管",
  },
  {
    code: "C-NAN3",
    name: "叠氮化钠",
    casNo: "26628-22-8",
    category: "剧毒/易爆化学品",
    hazardLevel: HazardLevel.HIGH_RISK,
    unit: "g",
    spec: "25g/瓶（分析纯）",
    storageCondition: "剧毒品专柜、防撞击",
    shelfLifeMonths: 24,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "20.000",
    remark: "剧毒且易爆",
  },
  {
    code: "C-AS2O3",
    name: "三氧化二砷",
    casNo: "1327-53-3",
    category: "剧毒化学品",
    hazardLevel: HazardLevel.HIGH_RISK,
    unit: "g",
    spec: "50g/瓶（分析纯）",
    storageCondition: "剧毒品专柜、双人双锁",
    shelfLifeMonths: 24,
    nearExpiryDays: 30,
    criticalExpiryDays: 7,
    safeStock: "20.000",
    remark: "剧毒，俗称砒霜",
  },
];

const batchSeeds: BatchSeed[] = [
  {
    batchNo: "B-ETHANOL-01",
    chemicalCode: "C-ETHANOL",
    expiryInDays: 180,
    initialQuantity: "20.000",
    availableQuantity: "20.000",
    storageLocation: "试剂柜 A-1",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-ETHANOL-02",
    chemicalCode: "C-ETHANOL",
    expiryInDays: 20,
    initialQuantity: "8.000",
    availableQuantity: "8.000",
    storageLocation: "试剂柜 A-1",
    status: BatchStatus.IN_STOCK,
    remark: "L1 临期，建议优先使用",
  },
  {
    batchNo: "B-NACL-01",
    chemicalCode: "C-NACL",
    expiryInDays: 240,
    initialQuantity: "10.000",
    availableQuantity: "10.000",
    storageLocation: "试剂柜 A-2",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-NACL-02",
    chemicalCode: "C-NACL",
    expiryInDays: 200,
    initialQuantity: "1.000",
    availableQuantity: "0.000",
    storageLocation: "试剂柜 A-2",
    status: BatchStatus.EXHAUSTED,
    remark: "耗尽批次：已完成领用出库",
  },
  {
    batchNo: "B-NA2CO3-01",
    chemicalCode: "C-NA2CO3",
    expiryInDays: 200,
    initialQuantity: "8.000",
    availableQuantity: "8.000",
    storageLocation: "试剂柜 A-3",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-NA2CO3-02",
    chemicalCode: "C-NA2CO3",
    expiryInDays: 60,
    initialQuantity: "4.000",
    availableQuantity: "4.000",
    storageLocation: "试剂柜 A-3",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-H2SO4-01",
    chemicalCode: "C-H2SO4",
    expiryInDays: 150,
    initialQuantity: "6.000",
    availableQuantity: "6.000",
    storageLocation: "腐蚀性试剂柜 B-1",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-H2SO4-02",
    chemicalCode: "C-H2SO4",
    expiryInDays: 60,
    initialQuantity: "3.000",
    availableQuantity: "3.000",
    storageLocation: "腐蚀性试剂柜 B-1",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-KMNO4-01",
    chemicalCode: "C-KMNO4",
    expiryInDays: 90,
    initialQuantity: "2.000",
    availableQuantity: "1.500",
    storageLocation: "氧化剂柜 B-2",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存，已领用 0.500 kg",
  },
  {
    batchNo: "B-KMNO4-02",
    chemicalCode: "C-KMNO4",
    expiryInDays: 6,
    initialQuantity: "1.500",
    availableQuantity: "1.500",
    storageLocation: "氧化剂柜 B-2",
    status: BatchStatus.IN_STOCK,
    remark: "L2 临近过期",
  },
  {
    batchNo: "B-ACETONE-01",
    chemicalCode: "C-ACETONE",
    expiryInDays: 120,
    initialQuantity: "15.000",
    availableQuantity: "15.000",
    storageLocation: "易燃试剂柜 A-4",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-ACETONE-02",
    chemicalCode: "C-ACETONE",
    expiryInDays: 60,
    initialQuantity: "10.000",
    availableQuantity: "10.000",
    storageLocation: "易燃试剂柜 A-4",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-KCN-01",
    chemicalCode: "C-KCN",
    expiryInDays: 240,
    initialQuantity: "100.000",
    availableQuantity: "100.000",
    storageLocation: "剧毒品专柜 C-1",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-KCN-02",
    chemicalCode: "C-KCN",
    expiryInDays: -5,
    initialQuantity: "50.000",
    availableQuantity: "50.000",
    storageLocation: "剧毒品专柜 C-1",
    status: BatchStatus.EXPIRED_LOCKED,
    remark: "L3 已过期锁定，禁止领用与出库",
  },
  {
    batchNo: "B-NAN3-01",
    chemicalCode: "C-NAN3",
    expiryInDays: 200,
    initialQuantity: "50.000",
    availableQuantity: "50.000",
    storageLocation: "剧毒品专柜 C-2",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-NAN3-02",
    chemicalCode: "C-NAN3",
    expiryInDays: 60,
    initialQuantity: "20.000",
    availableQuantity: "20.000",
    storageLocation: "剧毒品专柜 C-2",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-AS2O3-01",
    chemicalCode: "C-AS2O3",
    expiryInDays: 90,
    initialQuantity: "60.000",
    availableQuantity: "60.000",
    storageLocation: "剧毒品专柜 C-3",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
  {
    batchNo: "B-AS2O3-02",
    chemicalCode: "C-AS2O3",
    expiryInDays: 60,
    initialQuantity: "30.000",
    availableQuantity: "30.000",
    storageLocation: "剧毒品专柜 C-3",
    status: BatchStatus.IN_STOCK,
    remark: "正常库存",
  },
];

const requisitionSeeds: RequisitionSeed[] = [
  {
    requisitionNo: "RQ-2026-001",
    chemicalCode: "C-ETHANOL",
    batchNo: "B-ETHANOL-02",
    quantity: "0.500",
    purpose: "有机合成实验溶剂",
    projectName: "有机化学综合实验",
    expectedReturnInDays: 7,
    status: RequisitionStatus.PENDING_TEACHER,
    currentStep: 1,
    createdDaysAgo: 2,
  },
  {
    requisitionNo: "RQ-2026-003",
    chemicalCode: "C-ACETONE",
    batchNo: "B-ACETONE-01",
    quantity: "0.500",
    purpose: "清洗玻璃仪器",
    projectName: "分析化学实验",
    expectedReturnInDays: 10,
    status: RequisitionStatus.PENDING_SAFETY,
    currentStep: 2,
    createdDaysAgo: 3,
  },
  {
    requisitionNo: "RQ-2026-004",
    chemicalCode: "C-H2SO4",
    batchNo: "B-H2SO4-02",
    quantity: "0.500",
    purpose: "酸碱滴定实验",
    projectName: "分析化学实验",
    expectedReturnInDays: 7,
    status: RequisitionStatus.APPROVED,
    currentStep: 3,
    createdDaysAgo: 4,
  },
  {
    requisitionNo: "RQ-2026-005",
    chemicalCode: "C-KMNO4",
    batchNo: "B-KMNO4-01",
    quantity: "0.500",
    purpose: "氧化还原滴定实验",
    projectName: "分析化学实验",
    expectedReturnInDays: 5,
    status: RequisitionStatus.ISSUED,
    currentStep: 3,
    createdDaysAgo: 5,
    issuedDaysAgo: 1,
  },
  {
    requisitionNo: "RQ-2026-006",
    chemicalCode: "C-NACL",
    batchNo: "B-NACL-02",
    quantity: "1.000",
    purpose: "配制饱和食盐水",
    projectName: "无机化学实验",
    expectedReturnInDays: -4,
    status: RequisitionStatus.USED,
    currentStep: 2,
    createdDaysAgo: 8,
    issuedDaysAgo: 6,
    usedDaysAgo: 5,
  },
];

const approvalSeeds: ApprovalSeed[] = [
  {
    requisitionNo: "RQ-2026-003",
    step: 1,
    approverRole: Role.TEACHER,
    approverUsername: "teacher01",
    action: ApprovalAction.APPROVE,
    comment: "同意领用，请做好通风与个人防护",
    createdDaysAgo: 2,
  },
  {
    requisitionNo: "RQ-2026-004",
    step: 1,
    approverRole: Role.TEACHER,
    approverUsername: "teacher01",
    action: ApprovalAction.APPROVE,
    comment: "实验方案合理，同意领用",
    createdDaysAgo: 3.5,
  },
  {
    requisitionNo: "RQ-2026-004",
    step: 2,
    approverRole: Role.SAFETY_OFFICER,
    approverUsername: "safety01",
    action: ApprovalAction.APPROVE,
    comment: "安全措施到位，复核通过",
    createdDaysAgo: 3,
  },
  {
    requisitionNo: "RQ-2026-005",
    step: 1,
    approverRole: Role.TEACHER,
    approverUsername: "teacher01",
    action: ApprovalAction.APPROVE,
    comment: "同意用于氧化还原滴定实验",
    createdDaysAgo: 4.5,
  },
  {
    requisitionNo: "RQ-2026-005",
    step: 2,
    approverRole: Role.SAFETY_OFFICER,
    approverUsername: "safety01",
    action: ApprovalAction.APPROVE,
    comment: "复核通过，领用时注意防尘",
    createdDaysAgo: 4,
  },
  {
    requisitionNo: "RQ-2026-006",
    step: 1,
    approverRole: Role.TEACHER,
    approverUsername: "teacher01",
    action: ApprovalAction.APPROVE,
    comment: "同意领用",
    createdDaysAgo: 7,
  },
];

const auditSeeds: AuditSeed[] = [];

function getWarningLevel(
  daysLeft: number,
  nearExpiryDays: number,
  criticalExpiryDays: number,
): WarningLevel | null {
  if (daysLeft < 0) {
    return WarningLevel.L3;
  }
  if (daysLeft <= criticalExpiryDays) {
    return WarningLevel.L2;
  }
  if (daysLeft <= nearExpiryDays) {
    return WarningLevel.L1;
  }
  return null;
}

async function upsertInventoryTransaction(input: {
  id: string;
  batchId: string;
  type: InventoryTxType;
  quantity: string;
  balanceAfter: string;
  refType: string;
  refId: string;
  operatorId: string;
  remark: string;
  createdAt: Date;
}) {
  const { id, ...data } = input;
  await prisma.inventoryTransaction.upsert({
    where: { id },
    update: data,
    create: { id, ...data },
  });
}

async function ensureAuditLog(seed: AuditSeed, user: SeedUser) {
  const data = {
    userId: user.id,
    userName: user.name,
    role: user.role,
    module: seed.module,
    action: seed.action,
    targetType: seed.targetType,
    targetId: seed.targetId,
    detail: seed.detail,
    ip: "127.0.0.1",
    createdAt: daysAgo(seed.createdDaysAgo),
  };

  // 审计日志不可修改，种子脚本只补充缺失记录，不覆盖已有记录。
  const existing = await prisma.auditLog.findUnique({
    where: { id: seed.id },
    select: { id: true },
  });
  if (!existing) {
    await prisma.auditLog.create({ data: { id: seed.id, ...data } });
  }
}

async function main() {
  const passwordHash = await hash("123456", 10);

  const userMap = new Map<string, SeedUser>();
  for (const seed of userSeeds) {
    const user = await prisma.user.upsert({
      where: { username: seed.username },
      update: {
        passwordHash,
        name: seed.name,
        studentNo: seed.studentNo ?? null,
        role: seed.role,
        department: seed.department,
        lab: seed.lab ?? null,
        phone: seed.phone,
        status: UserStatus.ACTIVE,
      },
      create: {
        username: seed.username,
        passwordHash,
        name: seed.name,
        studentNo: seed.studentNo ?? null,
        role: seed.role,
        department: seed.department,
        lab: seed.lab ?? null,
        phone: seed.phone,
        status: UserStatus.ACTIVE,
      },
      select: { id: true, name: true, role: true },
    });
    userMap.set(seed.username, user);
  }

  const student = getOrThrow(userMap, "student01", "用户");
  const teacher = getOrThrow(userMap, "teacher01", "用户");
  const safety = getOrThrow(userMap, "safety01", "用户");
  const admin = getOrThrow(userMap, "admin01", "用户");

  for (const permission of permissionSeeds) {
    await prisma.permission.upsert({
      where: { code: permission.code },
      update: {
        name: permission.name,
        module: permission.module,
        description: permission.description,
      },
      create: permission,
    });
  }

  for (const assignment of rolePermissionSeeds) {
    for (const permissionCode of assignment.permissionCodes) {
      await prisma.rolePermission.upsert({
        where: {
          role_permissionCode: {
            role: assignment.role,
            permissionCode,
          },
        },
        update: {},
        create: {
          role: assignment.role,
          permissionCode,
        },
      });
    }
  }

  for (const rule of approvalRuleSeeds) {
    await prisma.approvalRule.upsert({
      where: { hazardLevel: rule.hazardLevel },
      update: {
        approverRoles: rule.approverRoles,
        remark: rule.remark,
        enabled: true,
      },
      create: {
        hazardLevel: rule.hazardLevel,
        approverRoles: rule.approverRoles,
        remark: rule.remark,
        enabled: true,
      },
    });
  }

  for (const rule of quotaRuleSeeds) {
    await prisma.quotaRule.upsert({
      where: {
        hazardLevel_role: {
          hazardLevel: rule.hazardLevel,
          role: rule.role,
        },
      },
      update: {
        maxPerRequest: rule.maxPerRequest,
        maxPerMonth: rule.maxPerMonth,
      },
      create: {
        hazardLevel: rule.hazardLevel,
        role: rule.role,
        maxPerRequest: rule.maxPerRequest,
        maxPerMonth: rule.maxPerMonth,
      },
    });
  }

  const chemicalMap = new Map<string, SeedChemical>();
  for (const seed of chemicalSeeds) {
    const { code, ...fields } = seed;
    const chemical = await prisma.chemical.upsert({
      where: { code },
      update: { ...fields, enabled: true },
      create: { ...seed, enabled: true },
      select: {
        id: true,
        name: true,
        unit: true,
        shelfLifeMonths: true,
        nearExpiryDays: true,
        criticalExpiryDays: true,
      },
    });
    chemicalMap.set(code, {
      id: chemical.id,
      name: chemical.name,
      unit: chemical.unit,
      shelfLifeMonths: chemical.shelfLifeMonths ?? 24,
      nearExpiryDays: chemical.nearExpiryDays,
      criticalExpiryDays: chemical.criticalExpiryDays,
    });
  }

  const batchIdByNo = new Map<string, string>();
  for (const seed of batchSeeds) {
    const chemical = getOrThrow(chemicalMap, seed.chemicalCode, "化学品");
    const expiryDate = daysFromNow(seed.expiryInDays);
    const productionDate = monthsBefore(expiryDate, chemical.shelfLifeMonths);
    const inboundDate = new Date(productionDate.getTime() + 10 * DAY_MS);

    const batch = await prisma.batch.upsert({
      where: {
        chemicalId_batchNo: {
          chemicalId: chemical.id,
          batchNo: seed.batchNo,
        },
      },
      update: {
        productionDate,
        expiryDate,
        inboundDate,
        initialQuantity: seed.initialQuantity,
        availableQuantity: seed.availableQuantity,
        unit: chemical.unit,
        supplier: "校危化品集中采购中心",
        storageLocation: seed.storageLocation,
        keeperId: safety.id,
        status: seed.status,
        remark: seed.remark,
      },
      create: {
        batchNo: seed.batchNo,
        chemicalId: chemical.id,
        productionDate,
        expiryDate,
        inboundDate,
        initialQuantity: seed.initialQuantity,
        availableQuantity: seed.availableQuantity,
        unit: chemical.unit,
        supplier: "校危化品集中采购中心",
        storageLocation: seed.storageLocation,
        keeperId: safety.id,
        status: seed.status,
        remark: seed.remark,
      },
      select: { id: true },
    });

    batchIdByNo.set(seed.batchNo, batch.id);

    await upsertInventoryTransaction({
      id: `seed-tx-in-${seed.batchNo.toLowerCase()}`,
      batchId: batch.id,
      type: InventoryTxType.INBOUND,
      quantity: seed.initialQuantity,
      balanceAfter: seed.initialQuantity,
      refType: "BATCH",
      refId: batch.id,
      operatorId: safety.id,
      remark: "批次入库",
      createdAt: inboundDate,
    });
  }

  await prisma.requisition.deleteMany({
    where: { requisitionNo: "RQ-2026-002" },
  });

  const requisitionMap = new Map<string, SeedRequisition>();
  for (const seed of requisitionSeeds) {
    const chemical = getOrThrow(chemicalMap, seed.chemicalCode, "化学品");
    const batchId = getOrThrow(batchIdByNo, seed.batchNo, "批次");
    const issuedAt =
      seed.issuedDaysAgo !== undefined ? daysAgo(seed.issuedDaysAgo) : null;
    const usedAt =
      seed.usedDaysAgo !== undefined ? daysAgo(seed.usedDaysAgo) : null;

    const requisition = await prisma.requisition.upsert({
      where: { requisitionNo: seed.requisitionNo },
      update: {
        applicantId: student.id,
        chemicalId: chemical.id,
        batchId,
        quantity: seed.quantity,
        unit: chemical.unit,
        purpose: seed.purpose,
        projectName: seed.projectName,
        expectedReturnDate: daysFromNow(seed.expectedReturnInDays),
        status: seed.status,
        currentStep: seed.currentStep,
        issuedAt,
        usedAt,
        rejectReason: null,
        createdAt: daysAgo(seed.createdDaysAgo),
      },
      create: {
        requisitionNo: seed.requisitionNo,
        applicantId: student.id,
        chemicalId: chemical.id,
        batchId,
        quantity: seed.quantity,
        unit: chemical.unit,
        purpose: seed.purpose,
        projectName: seed.projectName,
        expectedReturnDate: daysFromNow(seed.expectedReturnInDays),
        status: seed.status,
        currentStep: seed.currentStep,
        issuedAt,
        usedAt,
        rejectReason: null,
        createdAt: daysAgo(seed.createdDaysAgo),
      },
      select: {
        id: true,
        requisitionNo: true,
        issuedAt: true,
        usedAt: true,
      },
    });

    requisitionMap.set(seed.requisitionNo, requisition);
  }

  for (const seed of approvalSeeds) {
    const requisition = getOrThrow(
      requisitionMap,
      seed.requisitionNo,
      "领用申请",
    );
    const approver = getOrThrow(userMap, seed.approverUsername, "用户");
    const createdAt = daysAgo(seed.createdDaysAgo);

    await prisma.approvalRecord.upsert({
      where: {
        requisitionId_step: {
          requisitionId: requisition.id,
          step: seed.step,
        },
      },
      update: {
        approverRole: seed.approverRole,
        approverId: approver.id,
        action: seed.action,
        comment: seed.comment,
        createdAt,
      },
      create: {
        requisitionId: requisition.id,
        step: seed.step,
        approverRole: seed.approverRole,
        approverId: approver.id,
        action: seed.action,
        comment: seed.comment,
        createdAt,
      },
    });
  }

  const usedRequisition = getOrThrow(
    requisitionMap,
    "RQ-2026-006",
    "领用申请",
  );
  const usageRecord = await prisma.usageRecord.upsert({
    where: { requisitionId: usedRequisition.id },
    update: {
      usedQuantity: "1.000",
      returnedQuantity: "0.000",
      usageDate: usedRequisition.usedAt ?? daysAgo(5),
      operatorId: student.id,
      remark: "全部用于配制饱和食盐水，无剩余回库",
      createdAt: daysAgo(5),
    },
    create: {
      requisitionId: usedRequisition.id,
      usedQuantity: "1.000",
      returnedQuantity: "0.000",
      usageDate: usedRequisition.usedAt ?? daysAgo(5),
      operatorId: student.id,
      remark: "全部用于配制饱和食盐水，无剩余回库",
      createdAt: daysAgo(5),
    },
    select: { id: true },
  });

  const wasteIdByNo = new Map<string, string>();
  const waste1 = await prisma.wasteRecord.upsert({
    where: { wasteNo: "WF-2026-001" },
    update: {
      requisitionId: usedRequisition.id,
      batchId: getOrThrow(batchIdByNo, "B-NACL-02", "批次"),
      chemicalName: "含氯化钠实验废液",
      category: "无机废液",
      quantity: "1.500",
      unit: "L",
      container: "废液桶 5L",
      generationDate: daysAgo(1),
      storageLocation: "废液暂存柜 B-2",
      status: WasteStatus.TEMP_STORED,
      handoverDate: null,
      disposalCompany: null,
      disposalMethod: null,
      disposedAt: null,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已贴标签，待移交",
      createdAt: daysAgo(1),
    },
    create: {
      wasteNo: "WF-2026-001",
      requisitionId: usedRequisition.id,
      batchId: getOrThrow(batchIdByNo, "B-NACL-02", "批次"),
      chemicalName: "含氯化钠实验废液",
      category: "无机废液",
      quantity: "1.500",
      unit: "L",
      container: "废液桶 5L",
      generationDate: daysAgo(1),
      storageLocation: "废液暂存柜 B-2",
      status: WasteStatus.TEMP_STORED,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已贴标签，待移交",
      createdAt: daysAgo(1),
    },
    select: { id: true },
  });
  wasteIdByNo.set("WF-2026-001", waste1.id);

  const waste2 = await prisma.wasteRecord.upsert({
    where: { wasteNo: "WF-2026-002" },
    update: {
      requisitionId: null,
      batchId: null,
      chemicalName: "废有机溶剂（乙醇、丙酮混合）",
      category: "有机废液",
      quantity: "2.000",
      unit: "L",
      container: "废液桶 10L",
      generationDate: daysAgo(10),
      storageLocation: "危废暂存间",
      status: WasteStatus.HANDED_OVER,
      handoverDate: daysAgo(3),
      disposalCompany: "演示环保科技有限公司",
      receiver: "演示环保科技有限公司 接收人",
      disposalMethod: "焚烧处置",
      disposedAt: null,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已移交处置单位，待处置完成",
      createdAt: daysAgo(10),
    },
    create: {
      wasteNo: "WF-2026-002",
      requisitionId: null,
      batchId: null,
      chemicalName: "废有机溶剂（乙醇、丙酮混合）",
      category: "有机废液",
      quantity: "2.000",
      unit: "L",
      container: "废液桶 10L",
      generationDate: daysAgo(10),
      storageLocation: "危废暂存间",
      status: WasteStatus.HANDED_OVER,
      handoverDate: daysAgo(3),
      disposalCompany: "演示环保科技有限公司",
      receiver: "演示环保科技有限公司 接收人",
      disposalMethod: "焚烧处置",
      disposedAt: null,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已移交处置单位，待处置完成",
      createdAt: daysAgo(10),
    },
    select: { id: true },
  });
  wasteIdByNo.set("WF-2026-002", waste2.id);

  const waste3 = await prisma.wasteRecord.upsert({
    where: { wasteNo: "WF-2026-003" },
    update: {
      requisitionId: null,
      batchId: getOrThrow(batchIdByNo, "B-AS2O3-01", "批次"),
      chemicalName: "含砷实验废液",
      category: "无机废液",
      quantity: "0.800",
      unit: "L",
      container: "废液桶 2L",
      generationDate: daysAgo(0.5),
      storageLocation: null,
      status: WasteStatus.GENERATED,
      handoverDate: null,
      disposalCompany: null,
      receiver: null,
      disposalMethod: null,
      disposedAt: null,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已收集，待转移至暂存柜",
      createdAt: daysAgo(0.5),
    },
    create: {
      wasteNo: "WF-2026-003",
      requisitionId: null,
      batchId: getOrThrow(batchIdByNo, "B-AS2O3-01", "批次"),
      chemicalName: "含砷实验废液",
      category: "无机废液",
      quantity: "0.800",
      unit: "L",
      container: "废液桶 2L",
      generationDate: daysAgo(0.5),
      status: WasteStatus.GENERATED,
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已收集，待转移至暂存柜",
      createdAt: daysAgo(0.5),
    },
    select: { id: true },
  });
  wasteIdByNo.set("WF-2026-003", waste3.id);

  const waste4 = await prisma.wasteRecord.upsert({
    where: { wasteNo: "WF-2026-004" },
    update: {
      requisitionId: null,
      batchId: null,
      chemicalName: "废活性炭",
      category: "废固",
      quantity: "3.000",
      unit: "kg",
      container: "危废袋",
      generationDate: daysAgo(15),
      storageLocation: "危废暂存间",
      status: WasteStatus.DISPOSED,
      handoverDate: daysAgo(8),
      disposalCompany: "演示环保科技有限公司",
      receiver: "演示环保科技有限公司 接收人",
      disposalMethod: "焚烧处置",
      disposedAt: daysAgo(2),
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已完成处置",
      createdAt: daysAgo(15),
    },
    create: {
      wasteNo: "WF-2026-004",
      requisitionId: null,
      batchId: null,
      chemicalName: "废活性炭",
      category: "废固",
      quantity: "3.000",
      unit: "kg",
      container: "危废袋",
      generationDate: daysAgo(15),
      storageLocation: "危废暂存间",
      status: WasteStatus.DISPOSED,
      handoverDate: daysAgo(8),
      disposalCompany: "演示环保科技有限公司",
      receiver: "演示环保科技有限公司 接收人",
      disposalMethod: "焚烧处置",
      disposedAt: daysAgo(2),
      handlerId: safety.id,
      createdById: safety.id,
      remark: "已完成处置",
      createdAt: daysAgo(15),
    },
    select: { id: true },
  });
  wasteIdByNo.set("WF-2026-004", waste4.id);

  const alertIdByBatchNo = new Map<string, string>();
  for (const seed of batchSeeds) {
    const chemical = getOrThrow(chemicalMap, seed.chemicalCode, "化学品");
    const level = getWarningLevel(
      seed.expiryInDays,
      chemical.nearExpiryDays,
      chemical.criticalExpiryDays,
    );
    if (!level) {
      continue;
    }

    const batchId = getOrThrow(batchIdByNo, seed.batchNo, "批次");
    const isAcknowledged = seed.batchNo === "B-ETHANOL-02";
    const alertId = `seed-alert-${seed.batchNo.toLowerCase()}`;
    const message =
      level === WarningLevel.L3
        ? `批次 ${seed.batchNo}（${chemical.name}）已过期 ${Math.abs(seed.expiryInDays)} 天，已锁定，禁止领用与出库`
        : `批次 ${seed.batchNo}（${chemical.name}）将在 ${seed.expiryInDays} 天后过期，请${level === WarningLevel.L2 ? "尽快处置" : "优先使用"}`;

    const data = {
      batchId,
      level,
      status: isAcknowledged ? AlertStatus.ACKNOWLEDGED : AlertStatus.OPEN,
      message,
      detectedAt: seed.expiryInDays < 0 ? daysAgo(1) : daysAgo(0.25),
      handledBy: isAcknowledged ? safety.id : null,
      handledAt: isAcknowledged ? daysAgo(0.5) : null,
      note: isAcknowledged ? "已通知实验室优先使用" : null,
    };

    await prisma.alert.upsert({
      where: { id: alertId },
      update: data,
      create: { id: alertId, ...data },
    });
    alertIdByBatchNo.set(seed.batchNo, alertId);
  }

  await prisma.alert.deleteMany({
    where: {
      batchId: { in: [...batchIdByNo.values()] },
      id: { notIn: [...alertIdByBatchNo.values()] },
    },
  });

  const requisitionForIssue = getOrThrow(
    requisitionMap,
    "RQ-2026-005",
    "领用申请",
  );
  await upsertInventoryTransaction({
    id: "seed-tx-out-rq-2026-005",
    batchId: getOrThrow(batchIdByNo, "B-KMNO4-01", "批次"),
    type: InventoryTxType.REQUISITION_OUT,
    quantity: "-0.500",
    balanceAfter: "1.500",
    refType: "REQUISITION",
    refId: requisitionForIssue.id,
    operatorId: safety.id,
    remark: "确认领用出库",
    createdAt: requisitionForIssue.issuedAt ?? daysAgo(1),
  });

  await upsertInventoryTransaction({
    id: "seed-tx-out-rq-2026-006",
    batchId: getOrThrow(batchIdByNo, "B-NACL-02", "批次"),
    type: InventoryTxType.REQUISITION_OUT,
    quantity: "-1.000",
    balanceAfter: "0.000",
    refType: "REQUISITION",
    refId: usedRequisition.id,
    operatorId: safety.id,
    remark: "确认领用出库",
    createdAt: usedRequisition.issuedAt ?? daysAgo(6),
  });

  const requisitionPendingSafety = getOrThrow(
    requisitionMap,
    "RQ-2026-003",
    "领用申请",
  );
  const requisitionApproved = getOrThrow(
    requisitionMap,
    "RQ-2026-004",
    "领用申请",
  );
  const requisitionIssued = getOrThrow(
    requisitionMap,
    "RQ-2026-005",
    "领用申请",
  );
  const alertL1Id = getOrThrow(
    alertIdByBatchNo,
    "B-ETHANOL-02",
    "预警",
  );
  const waste2Id = getOrThrow(wasteIdByNo, "WF-2026-002", "废液记录");
  const waste3Id = getOrThrow(wasteIdByNo, "WF-2026-003", "废液记录");
  const waste4Id = getOrThrow(wasteIdByNo, "WF-2026-004", "废液记录");

  auditSeeds.push(
    {
      id: "seed-audit-001",
      actorUsername: "admin01",
      module: "Admin",
      action: "初始化演示数据",
      targetType: "System",
      targetId: "seed",
      detail: {
        users: userSeeds.length,
        chemicals: chemicalSeeds.length,
        batches: batchSeeds.length,
        requisitions: requisitionSeeds.length,
      },
      createdDaysAgo: 9,
    },
    {
      id: "seed-audit-002",
      actorUsername: "teacher01",
      module: "Approval",
      action: "教师审批通过",
      targetType: "Requisition",
      targetId: requisitionPendingSafety.id,
      detail: {
        requisitionNo: requisitionPendingSafety.requisitionNo,
        step: 1,
        result: "APPROVE",
      },
      createdDaysAgo: 2,
    },
    {
      id: "seed-audit-003",
      actorUsername: "safety01",
      module: "Approval",
      action: "安全员复核通过",
      targetType: "Requisition",
      targetId: requisitionApproved.id,
      detail: {
        requisitionNo: requisitionApproved.requisitionNo,
        step: 2,
        result: "APPROVE",
      },
      createdDaysAgo: 3,
    },
    {
      id: "seed-audit-004",
      actorUsername: "teacher01",
      module: "Approval",
      action: "教师审批通过",
      targetType: "Requisition",
      targetId: requisitionIssued.id,
      detail: {
        requisitionNo: requisitionIssued.requisitionNo,
        step: 1,
        result: "APPROVE",
      },
      createdDaysAgo: 4.5,
    },
    {
      id: "seed-audit-005",
      actorUsername: "safety01",
      module: "Approval",
      action: "安全员复核通过",
      targetType: "Requisition",
      targetId: requisitionIssued.id,
      detail: {
        requisitionNo: requisitionIssued.requisitionNo,
        step: 2,
        result: "APPROVE",
      },
      createdDaysAgo: 4,
    },
    {
      id: "seed-audit-006",
      actorUsername: "safety01",
      module: "Requisition",
      action: "确认领用出库",
      targetType: "Requisition",
      targetId: requisitionIssued.id,
      detail: {
        requisitionNo: requisitionIssued.requisitionNo,
        batchNo: "B-KMNO4-01",
        quantity: "0.500",
      },
      createdDaysAgo: 1,
    },
    {
      id: "seed-audit-007",
      actorUsername: "teacher01",
      module: "Approval",
      action: "教师审批通过",
      targetType: "Requisition",
      targetId: usedRequisition.id,
      detail: {
        requisitionNo: usedRequisition.requisitionNo,
        step: 1,
        result: "APPROVE",
      },
      createdDaysAgo: 7,
    },
    {
      id: "seed-audit-008",
      actorUsername: "safety01",
      module: "Requisition",
      action: "确认领用出库",
      targetType: "Requisition",
      targetId: usedRequisition.id,
      detail: {
        requisitionNo: usedRequisition.requisitionNo,
        batchNo: "B-NACL-02",
        quantity: "1.000",
      },
      createdDaysAgo: 6,
    },
    {
      id: "seed-audit-009",
      actorUsername: "student01",
      module: "Usage",
      action: "提交使用登记",
      targetType: "UsageRecord",
      targetId: usageRecord.id,
      detail: {
        requisitionNo: usedRequisition.requisitionNo,
        usedQuantity: "1.000",
        returnedQuantity: "0.000",
      },
      createdDaysAgo: 5,
    },
    {
      id: "seed-audit-010",
      actorUsername: "safety01",
      module: "Warning",
      action: "确认预警",
      targetType: "Alert",
      targetId: alertL1Id,
      detail: {
        batchNo: "B-ETHANOL-02",
        level: "L1",
        note: "已通知实验室优先使用",
      },
      createdDaysAgo: 0.5,
    },
    {
      id: "seed-audit-011",
      actorUsername: "safety01",
      module: "Waste",
      action: "废液移交",
      targetType: "WasteRecord",
      targetId: waste2Id,
      detail: {
        wasteNo: "WF-2026-002",
        quantity: "2.000",
        disposalCompany: "演示环保科技有限公司",
      },
      createdDaysAgo: 3,
    },
    {
      id: "seed-audit-012",
      actorUsername: "safety01",
      module: "Waste",
      action: "废液登记",
      targetType: "WasteRecord",
      targetId: waste3Id,
      detail: {
        wasteNo: "WF-2026-003",
        chemicalName: "含砷实验废液",
        category: "无机废液",
      },
      createdDaysAgo: 0.5,
    },
    {
      id: "seed-audit-013",
      actorUsername: "safety01",
      module: "Waste",
      action: "废液处置",
      targetType: "WasteRecord",
      targetId: waste4Id,
      detail: {
        wasteNo: "WF-2026-004",
        quantity: "3.000",
        disposalMethod: "焚烧处置",
      },
      createdDaysAgo: 2,
    },
    {
      id: "seed-audit-014",
      actorUsername: "safety01",
      module: "Warning",
      action: "同步预警",
      targetType: "Alert",
      targetId: "batch",
      detail: {
        scanned: 17,
        created: 3,
        updated: 0,
        locked: 1,
        source: "seed",
      },
      createdDaysAgo: 0.1,
    },
  );

  for (const seed of auditSeeds) {
    const actor = getOrThrow(userMap, seed.actorUsername, "用户");
    await ensureAuditLog(seed, actor);
  }

  const [
    userCount,
    permissionCount,
    rolePermissionCount,
    chemicalCount,
    batchCount,
    requisitionCount,
    approvalRecordCount,
    usageRecordCount,
    wasteRecordCount,
    alertCount,
    inventoryTransactionCount,
    auditLogCount,
    approvalRuleCount,
    quotaRuleCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.permission.count(),
    prisma.rolePermission.count(),
    prisma.chemical.count(),
    prisma.batch.count(),
    prisma.requisition.count(),
    prisma.approvalRecord.count(),
    prisma.usageRecord.count(),
    prisma.wasteRecord.count(),
    prisma.alert.count(),
    prisma.inventoryTransaction.count(),
    prisma.auditLog.count(),
    prisma.approvalRule.count(),
    prisma.quotaRule.count(),
  ]);

  console.log("种子数据执行完成：");
  console.log({
    userCount,
    permissionCount,
    rolePermissionCount,
    chemicalCount,
    batchCount,
    requisitionCount,
    approvalRecordCount,
    usageRecordCount,
    wasteRecordCount,
    alertCount,
    inventoryTransactionCount,
    auditLogCount,
    approvalRuleCount,
    quotaRuleCount,
  });
  console.log(
    "学生账号：2023001001～2023001006（使用学号登录；对应 username student01～student06）",
  );
  console.log(
    "教师账号：teacher01 / teacher02；安全员：safety01 / safety02；管理员：admin01 / admin02；统一密码：123456",
  );
  console.log(
    `页面审批相关账号：教师 ${teacher.name}、安全员 ${safety.name}、管理员 ${admin.name}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("种子数据执行失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
