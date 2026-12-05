import type { UserRole } from "@/db/schema";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role: UserRole;
    active: boolean;
    clientId: string | null;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      clientId: string | null;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    active: boolean;
    clientId: string | null;
  }
}
