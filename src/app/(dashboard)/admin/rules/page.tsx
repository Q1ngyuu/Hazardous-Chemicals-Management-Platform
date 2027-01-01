import type { Metadata } from "next";
import { Fragment } from "react";
import { ListChecks, Scale } from "lucide-react";

import {
  saveApprovalRulesAction,
  saveQuotaRulesAction,
} from "@/actions/admin-rules";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Role } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVELS,
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import { parseApproverRoles, PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "规则配置 | 实验室危险化学品管理平台",
};

const ROLES = Object.values(Role);

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "approval-saved") {
    return { tone: "success", text: "审批链已保存" };
  }
  if (message === "quota-saved") {
    return { tone: "success", text: "额度规则已保存" };
  }
  if (error === "chain") {
    return {
      tone: "error",
      text: "审批链配置无效：第 1 步必选，第 2 步可选且不能与第 1 步重复",
    };
  }
  if (error === "quota") {
    return { tone: "error", text: "额度必须为不小于 0 的有效数字" };
  }
  if (error === "quota-order") {
    return {
      tone: "error",
      text: "额度需满足：普通级 ≥ 管制级 ≥ 高危级（单次和月度均需满足）",
    };
  }
  return null;
}

export default async function AdminRulesPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  await requirePermission(PERMISSIONS.ADMIN_RULE);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);

  const [approvalRules, quotaRules] = await Promise.all([
    prisma.approvalRule.findMany({
      orderBy: { hazardLevel: "asc" },
      select: { hazardLevel: true, approverRoles: true, enabled: true },
    }),
    prisma.quotaRule.findMany({
      select: {
        hazardLevel: true,
        role: true,
        maxPerRequest: true,
        maxPerMonth: true,
      },
    }),
  ]);

  const approvalMap = new Map(
    approvalRules.map((rule) => [
      rule.hazardLevel,
      rule.enabled ? parseApproverRoles(rule.approverRoles) : [],
    ]),
  );
  const quotaMap = new Map(
    quotaRules.map((rule) => [
      `${rule.hazardLevel}:${rule.role}`,
      rule,
    ]),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">规则配置</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          配置各危化品等级的审批链与角色领用额度。审批链按从上到下的顺序执行。
        </p>
      </div>

      {flash ? (
        <div
          role="alert"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            flash.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          {flash.text}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>当前审批链预览</CardTitle>
          <CardDescription>
            新建领用申请时将读取这里的审批链决定初始审批步骤。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {HAZARD_LEVELS.map((hazardLevel) => {
            const chain = approvalMap.get(hazardLevel) ?? [];
            return (
              <div
                key={hazardLevel}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <Badge variant="outline">
                  {HAZARD_LEVEL_LABELS[hazardLevel]}
                </Badge>
                <span className="text-muted-foreground">
                  {chain.length > 0
                    ? chain.map((role) => ROLE_LABELS[role]).join(" → ")
                    : "未配置"}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <form action={saveApprovalRulesAction}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ListChecks className="size-4" />
              审批链配置
            </CardTitle>
            <CardDescription>
              审批角色支持教师、安全员与管理员；第 2 步可以留空表示单级审批。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {HAZARD_LEVELS.map((hazardLevel) => {
              const chain = approvalMap.get(hazardLevel) ?? [];
              return (
                <div
                  key={hazardLevel}
                  className="grid gap-3 rounded-lg border p-3 md:grid-cols-[110px_1fr_1fr]"
                >
                  <div className="flex items-center">
                    <Badge variant="secondary">
                      {HAZARD_LEVEL_LABELS[hazardLevel]}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`step1-${hazardLevel}`}>
                      第 1 步（必选）
                    </Label>
                    <select
                      id={`step1-${hazardLevel}`}
                      name={`step1_${hazardLevel}`}
                      defaultValue={chain[0] ?? Role.TEACHER}
                      className={cn(selectClassName)}
                    >
                      <option value={Role.TEACHER}>教师</option>
                      <option value={Role.SAFETY_OFFICER}>安全员</option>
                      <option value={Role.ADMIN}>管理员</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`step2-${hazardLevel}`}>
                      第 2 步（可选）
                    </Label>
                    <select
                      id={`step2-${hazardLevel}`}
                      name={`step2_${hazardLevel}`}
                      defaultValue={chain[1] ?? ""}
                      className={cn(selectClassName)}
                    >
                      <option value="">无（结束审批）</option>
                      <option value={Role.TEACHER}>教师</option>
                      <option value={Role.SAFETY_OFFICER}>安全员</option>
                      <option value={Role.ADMIN}>管理员</option>
                    </select>
                  </div>
                </div>
              );
            })}

            <div className="flex justify-end border-t pt-4">
              <FormSubmitButton pendingText="保存中...">
                保存审批链
              </FormSubmitButton>
            </div>
          </CardContent>
        </Card>
      </form>

      <form action={saveQuotaRulesAction}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="size-4" />
              额度规则
            </CardTitle>
            <CardDescription>
              额度单位为化学品自身单位。需满足普通级 ≥ 管制级 ≥ 高危级，高危级额度更严。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {HAZARD_LEVELS.map((hazardLevel) => (
              <div
                key={hazardLevel}
                className="rounded-lg border p-3"
              >
                <Badge variant="secondary">
                  {HAZARD_LEVEL_LABELS[hazardLevel]}
                </Badge>
                <div className="mt-3 grid gap-x-3 gap-y-2 md:grid-cols-[80px_1fr_1fr]">
                  <div className="text-xs font-medium text-muted-foreground">
                    角色
                  </div>
                  <div className="text-xs font-medium text-muted-foreground">
                    单次额度
                  </div>
                  <div className="text-xs font-medium text-muted-foreground">
                    月度额度
                  </div>

                  {ROLES.map((role) => {
                    const quota = quotaMap.get(`${hazardLevel}:${role}`);
                    return (
                      <Fragment key={role}>
                        <Label
                          htmlFor={`maxPerRequest-${hazardLevel}-${role}`}
                          className="flex items-center text-sm"
                        >
                          {ROLE_LABELS[role]}
                        </Label>
                        <Input
                          id={`maxPerRequest-${hazardLevel}-${role}`}
                          name={`maxPerRequest_${hazardLevel}_${role}`}
                          type="number"
                          min="0"
                          step="0.001"
                          defaultValue={
                            quota ? quota.maxPerRequest.toFixed(3) : "0.000"
                          }
                          aria-label={`${HAZARD_LEVEL_LABELS[hazardLevel]}${ROLE_LABELS[role]}单次额度`}
                        />
                        <Input
                          id={`maxPerMonth-${hazardLevel}-${role}`}
                          name={`maxPerMonth_${hazardLevel}_${role}`}
                          type="number"
                          min="0"
                          step="0.001"
                          defaultValue={
                            quota ? quota.maxPerMonth.toFixed(3) : "0.000"
                          }
                          aria-label={`${HAZARD_LEVEL_LABELS[hazardLevel]}${ROLE_LABELS[role]}月度额度`}
                        />
                      </Fragment>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex justify-end border-t pt-4">
              <FormSubmitButton pendingText="保存中...">
                保存额度规则
              </FormSubmitButton>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
