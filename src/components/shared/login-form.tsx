"use client";

import { useActionState, useState } from "react";
import { LoaderCircle, LockKeyhole, UserRound } from "lucide-react";

import { loginAction, type LoginState } from "@/actions/auth";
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

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState,
  );
  const [username, setUsername] = useState("");

  return (
    <Card className="border-white/50 bg-white/95 shadow-2xl shadow-slate-950/30 backdrop-blur-md">
      <CardHeader>
        <CardTitle className="text-lg">账号登录</CardTitle>
        <CardDescription>
          学生请使用学号登录，教师/安全员/管理员使用用户名
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-5" noValidate>
          {state.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="username">用户名 / 学号</Label>
            <div className="relative">
              <UserRound
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoFocus
                placeholder="请输入用户名或学号"
                className="pl-8"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                aria-invalid={Boolean(state.fieldErrors?.username)}
                aria-describedby={
                  state.fieldErrors?.username ? "username-error" : undefined
                }
              />
            </div>
            {state.fieldErrors?.username ? (
              <p id="username-error" className="text-xs text-destructive">
                {state.fieldErrors.username[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <div className="relative">
              <LockKeyhole
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="请输入密码"
                className="pl-8"
                aria-invalid={Boolean(state.fieldErrors?.password)}
                aria-describedby={
                  state.fieldErrors?.password ? "password-error" : undefined
                }
              />
            </div>
            {state.fieldErrors?.password ? (
              <p id="password-error" className="text-xs text-destructive">
                {state.fieldErrors.password[0]}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <LoaderCircle className="animate-spin" />
                登录中...
              </>
            ) : (
              "登录"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
