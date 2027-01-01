import type { Metadata } from "next";
import Link from "next/link";
import { endOfDay, format, isValid, parseISO, startOfDay } from "date-fns";
import { ClipboardList, FilePenLine } from "lucide-react";

import { ActionToast } from "@/components/shared/action-toast";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  RequisitionStatus,
  Role,
  type Prisma,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import {
  dateTextParamSchema,
  searchTextParamSchema,
} from "@/lib/validators/query";

export const metadata: Metadata = {
  title: "使用登记 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "used") {
    return { tone: "success", text: "使用登记已完成" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function parseDateFilter(value?: string): Date | null {
  if (!value) {
    return null;
  }
  const date = parseISO(value);
  return isValid(date) ? date : null;
}

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{
    message?: string;
    error?: string;
    chemical?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.USAGE_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canViewAll =
    user.role === Role.TEACHER ||
    user.role === Role.SAFETY_OFFICER ||
    user.role === Role.ADMIN;
  const canOperateOthers =
    user.role === Role.ADMIN || user.role === Role.SAFETY_OFFICER;
  const chemical = searchTextParamSchema.parse(params.chemical) ?? "";
  const fromDate = parseDateFilter(dateTextParamSchema.parse(params.from));
  const toDate = parseDateFilter(dateTextParamSchema.parse(params.to));

  const issuedWhere: Prisma.RequisitionWhereInput = {
    status: RequisitionStatus.ISSUED,
    ...(canViewAll ? {} : { applicantId: user.id }),
  };
  const issuedAnd: Prisma.RequisitionWhereInput[] = [];
  if (chemical) {
    issuedAnd.push({
      OR: [
        { chemical: { name: { contains: chemical, mode: "insensitive" } } },
        { chemical: { code: { contains: chemical, mode: "insensitive" } } },
      ],
    });
  }
  if (fromDate || toDate) {
    issuedAnd.push({
      issuedAt: {
        ...(fromDate ? { gte: startOfDay(fromDate) } : {}),
        ...(toDate ? { lte: endOfDay(toDate) } : {}),
      },
    });
  }
  if (issuedAnd.length > 0) {
    issuedWhere.AND = issuedAnd;
  }

  const usageWhere: Prisma.UsageRecordWhereInput = canViewAll
    ? {}
    : { requisition: { applicantId: user.id } };
  const usageAnd: Prisma.UsageRecordWhereInput[] = [];
  if (chemical) {
    usageAnd.push({
      requisition: {
        chemical: {
          OR: [
            { name: { contains: chemical, mode: "insensitive" } },
            { code: { contains: chemical, mode: "insensitive" } },
          ],
        },
      },
    });
  }
  if (fromDate || toDate) {
    usageAnd.push({
      usageDate: {
        ...(fromDate ? { gte: startOfDay(fromDate) } : {}),
        ...(toDate ? { lte: endOfDay(toDate) } : {}),
      },
    });
  }
  if (usageAnd.length > 0) {
    usageWhere.AND = usageAnd;
  }

  const [issued, history] = await Promise.all([
    prisma.requisition.findMany({
      where: issuedWhere,
      orderBy: { issuedAt: "desc" },
      select: {
        id: true,
        requisitionNo: true,
        quantity: true,
        unit: true,
        purpose: true,
        issuedAt: true,
        applicant: { select: { name: true } },
        chemical: { select: { name: true } },
        batch: { select: { batchNo: true } },
      },
    }),
    prisma.usageRecord.findMany({
      where: usageWhere,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        usedQuantity: true,
        returnedQuantity: true,
        usageDate: true,
        remark: true,
        createdAt: true,
        operator: { select: { name: true } },
        requisition: {
          select: {
            id: true,
            requisitionNo: true,
            unit: true,
            applicant: { select: { name: true } },
            chemical: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      {flash ? (
        <ActionToast
          key={`${flash.tone}-${flash.text}`}
          tone={flash.tone}
          message={flash.text}
        />
      ) : null}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">使用登记</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {canOperateOthers
            ? "查看全部待登记使用的已领用申请与已登记记录；可进入申请详情代申请人登记使用。"
            : canViewAll
              ? "查看全部学生的待登记使用申请与已登记记录；使用登记由申请人或安全员/管理员在申请详情中完成。"
              : "查看本人待登记使用的已领用申请与已登记记录；进入申请详情完成使用登记。"}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>筛选</CardTitle>
          <CardDescription>
            按化学品名称/编码与领用或使用日期范围筛选。重新提交会重置分页范围。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="usage-filter-chemical">化学品</Label>
              <Input
                id="usage-filter-chemical"
                name="chemical"
                defaultValue={chemical}
                placeholder="名称或编码"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usage-filter-from">时间从</Label>
              <Input
                id="usage-filter-from"
                name="from"
                type="date"
                defaultValue={params.from ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usage-filter-to">时间到</Label>
              <Input
                id="usage-filter-to"
                name="to"
                type="date"
                defaultValue={params.to ?? ""}
              />
            </div>
            <div className="flex items-end gap-2">
              <FormSubmitButton pendingText="筛选中...">筛选</FormSubmitButton>
              <Link
                href="/usage"
                className={buttonVariants({ variant: "outline" })}
              >
                重置
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FilePenLine className="size-4" />
            待登记使用
          </CardTitle>
          <CardDescription>
            已领用但尚未完成使用登记的申请。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  <TableHead>申请人</TableHead>
                  <TableHead>化学品</TableHead>
                  <TableHead>批次</TableHead>
                  <TableHead>领用量</TableHead>
                  <TableHead>领用时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {issued.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      当前没有已领用待使用的申请
                    </TableCell>
                  </TableRow>
                ) : (
                  issued.map((requisition) => (
                    <TableRow key={requisition.id}>
                      <TableCell className="font-mono text-xs">
                        {requisition.requisitionNo}
                      </TableCell>
                      <TableCell>{requisition.applicant.name}</TableCell>
                      <TableCell>
                        {requisition.chemical.name}
                      </TableCell>
                      <TableCell>{requisition.batch.batchNo}</TableCell>
                      <TableCell>
                        {requisition.quantity.toFixed(3)}{" "}
                        {requisition.unit}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {requisition.issuedAt
                          ? format(
                              requisition.issuedAt,
                              "yyyy-MM-dd HH:mm",
                            )
                          : "-"}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/requisitions/${requisition.id}`}
                          className={buttonVariants({ size: "sm" })}
                        >
                          {user.role === Role.TEACHER ? "查看" : "去登记"}
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-4" />
            已登记记录
          </CardTitle>
          <CardDescription>
            回库量由申请数量减去实际使用量计算。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  <TableHead>化学品</TableHead>
                  <TableHead>申请人</TableHead>
                  <TableHead>登记人</TableHead>
                  <TableHead>使用量</TableHead>
                  <TableHead>回库量</TableHead>
                  <TableHead>使用日期</TableHead>
                  <TableHead>备注</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无使用记录
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          href={`/requisitions/${record.requisition.id}`}
                          className="hover:underline"
                        >
                          {record.requisition.requisitionNo}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {record.requisition.chemical.name}
                      </TableCell>
                      <TableCell>
                        {record.requisition.applicant.name}
                      </TableCell>
                      <TableCell>{record.operator.name}</TableCell>
                      <TableCell>
                        {record.usedQuantity.toFixed(3)}{" "}
                        {record.requisition.unit}
                      </TableCell>
                      <TableCell>
                        {record.returnedQuantity.toFixed(3)}{" "}
                        {record.requisition.unit}
                      </TableCell>
                      <TableCell>
                        {format(record.usageDate, "yyyy-MM-dd")}
                      </TableCell>
                      <TableCell className="max-w-48 truncate text-muted-foreground">
                        {record.remark ?? "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
