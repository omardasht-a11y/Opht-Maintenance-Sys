import type { NextAuthConfig } from "next-auth";
import type { UserRole } from "@/db/schema";

/**
 * Edge-safe auth config (no Node-only imports). The credentials provider is
 * added in auth.ts, which runs in the Node runtime.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 12 * 60 * 60, // 12-hour sessions for a maintenance system
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role as typeof token.role;
        token.active = user.active;
        token.clientId = (user as { clientId?: string | null }).clientId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role as UserRole;
      session.user.clientId = (token.clientId as string | null) ?? null;
      return session;
    },
  },
  providers: [], // extended in auth.ts
} satisfies NextAuthConfig;
