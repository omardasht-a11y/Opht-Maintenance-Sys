import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Edge-safe: authConfig has no Node-only imports (the credentials provider
// lives in auth.ts, used only by route handlers and server actions).
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/offline",
];
const PUBLIC_API_PREFIXES = ["/api/auth", "/api/cron/", "/api/health"];

export default auth((req) => {
  const { nextUrl } = req;
  const { pathname } = nextUrl;
  const isLoggedIn = !!req.auth;

  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return;
  }

  const isPublicPage = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (isPublicPage) {
    if (isLoggedIn && pathname.startsWith("/login")) {
      const role = req.auth?.user?.role;
      const dest = role === "client" ? "/portal" : "/";
      return Response.redirect(new URL(dest, nextUrl));
    }
    return;
  }

  if (!isLoggedIn) {
    if (pathname.startsWith("/api/")) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    return Response.redirect(new URL("/login", nextUrl));
  }
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)",
  ],
};
