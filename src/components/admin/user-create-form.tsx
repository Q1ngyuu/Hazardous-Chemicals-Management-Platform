"use client";

import { useActionState } from "react";
import { LoaderCircle, UserPlus } from "lucide-react";

import { createUserAction, type CreateUserState } from "@/actions/admin-users";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const initialState: CreateUserState = {};

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="text-xs text-destructive">
      {message}
    </p>
  );
}

export function UserCreateForm() {
  const [state, formAction, isPending] = useActionState(
    createUserAction,
    initialState,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="size-4" />
          新增用户
        </CardTitle>
        <CardDescription>
          创建新的实验室账号并设置初始密码，新账号默认为启用状态。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-username">用户名</Label>
              <Input
                id="new-username"
                name="username"
                placeholder="字母、数字、下划线"
                autoComplete="off"
                aria-invalid={Boolean(state.fieldErrors?.username)}
                aria-describedby={
                  state.fieldErrors?.username ? "new-username-error" : undefined
                }
              />
              <FieldError
                id="new-username-error"
                message={state.fieldErrors?.username?.[0]}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-name">姓名</Label>
              <Input
                id="new-name"
                name="name"
                placeholder="请输入姓名"
                autoComplete="off"
                aria-invalid={Boolean(state.fieldErrors?.name)}
                aria-describedby={
                  state.fieldErrors?.name ? "new-name-error" : undefined
                }
              />
              <FieldError
                id="new-name-error"
                message={state.fieldErrors?.name?.[0]}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-student-no">学号</Label>
              <Input
                id="new-student-no"
                name="studentNo"
                placeholder="学生填写，其他角色可留空"
                autoComplete="off"
                aria-invalid={Boolean(state.fieldErrors?.studentNo)}
                aria-describedby={
                  state.fieldErrors?.studentNo
                    ? "new-student-no-error"
                    : undefined
                }
              />
              <FieldError
                id="new-student-no-error"
                message={state.fieldErrors?.studentNo?.[0]}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-role">角色</Label>
              <select
                id="new-role"
                name="role"
                defaultValue="STUDENT"
                className={cn(selectClassName)}
              >
                <option value="STUDENT">学生</option>
                <option value="TEACHER">教师</option>
                <option value="SAFETY_OFFICER">安全员</option>
                <option value="ADMIN">管理员</option>
              </select>
              <FieldError
                id="new-role-error"
                message={state.fieldErrors?.role?.[0]}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-department">院系</Label>
              <Input
                id="new-department"
                name="department"
                placeholder="如：化学工程系"
                autoComplete="off"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-lab">实验室</Label>
              <Input
                id="new-lab"
                name="lab"
                placeholder="如：基础化学实验室"
                autoComplete="off"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-password">初始密码</Label>
              <Input
                id="new-password"
                name="password"
                type="password"
                placeholder="至少 6 位"
                autoComplete="new-password"
                aria-invalid={Boolean(state.fieldErrors?.password)}
                aria-describedby={
                  state.fieldErrors?.password ? "new-password-error" : undefined
                }
              />
              <FieldError
                id="new-password-error"
                message={state.fieldErrors?.password?.[0]}
              />
            </div>

            <div className="flex items-end">
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <>
                    <LoaderCircle className="animate-spin" />
                    创建中...
                  </>
                ) : (
                  "创建用户"
                )}
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
