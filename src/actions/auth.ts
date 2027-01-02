"use server";

import { CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";

import { signIn, signOut } from "@/auth";
import { getCurrentUser } from "@/lib/auth";

export type LoginState = {
  error?: string;
  fieldErrors?: {
    username?: string[];
    password?: string[];
  };
};

const loginSchema = z.object({
  username: z.string().trim().min(1, "请输入用户名或学号"),
  password: z.string().min(1, "请输入密码"),
});

function getSignInErrorCode(result: unknown): string | null {
  if (typeof result !== "string") {
    return null;
  }

  const queryIndex = result.indexOf("?");
  if (queryIndex === -1) {
    return null;
  }

  return new URLSearchParams(result.slice(queryIndex + 1)).get("error");
}

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const currentUser = await getCurrentUser();
  if (currentUser) {
    redirect("/dashboard");
  }

  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: "请输入用户名/学号与密码",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await signIn("credentials", {
      username: parsed.data.username,
      password: parsed.data.password,
      redirect: false,
      redirectTo: "/dashboard",
    });

    const errorCode = getSignInErrorCode(result);
    if (errorCode === "CredentialsSignin") {
      return { error: "用户名或密码错误" };
    }
    if (errorCode) {
      throw new Error(`登录失败：${errorCode}`);
    }
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      return { error: "用户名或密码错误" };
    }
    throw error;
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
