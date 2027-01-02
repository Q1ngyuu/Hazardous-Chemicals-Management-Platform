import { compare } from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";

import { Role, UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

const isProduction = process.env.NODE_ENV === "production";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: isProduction
        ? "__Secure-authjs.session-token"
        : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProduction,
      },
    },
  },
  logger: {
    error(error) {
      if ("type" in error && error.type === "CredentialsSignin") {
        return;
      }
      console.error("[auth][error]", error);
    },
  },
  providers: [
    Credentials({
      name: "账号密码",
      credentials: {
        username: { label: "用户名/学号", type: "text" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const identifier = parsed.data.username;
        const user = await prisma.user.findFirst({
          where: {
            OR: [{ username: identifier }, { studentNo: identifier }],
          },
          select: {
            id: true,
            username: true,
            name: true,
            studentNo: true,
            role: true,
            status: true,
            sessionVersion: true,
            passwordHash: true,
          },
        });

        if (!user || user.status !== UserStatus.ACTIVE) {
          return null;
        }
        // 学生统一使用学号登录；教师/安全员/管理员使用用户名。
        if (user.role === Role.STUDENT && user.studentNo !== identifier) {
          return null;
        }

        const passwordValid = await compare(
          parsed.data.password,
          user.passwordHash,
        );
        if (!passwordValid) {
          return null;
        }

        return {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    authorized({ auth: session }) {
      return Boolean(session?.user?.id);
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.username = user.username;
        token.role = user.role;
        token.name = user.name;
        token.sessionVersion = user.sessionVersion;
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.username = token.username ?? "";
        session.user.role = token.role ?? Role.STUDENT;
        session.user.name = token.name ?? "";
        session.user.sessionVersion = token.sessionVersion ?? 0;
      }

      return session;
    },
  },
});
