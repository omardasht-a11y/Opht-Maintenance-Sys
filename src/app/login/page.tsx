"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { AlertBanner } from "@/components/ui/card";
import { buttonClass, inputClass, labelClass } from "@/lib/form-state";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (result?.error) {
      setError("Invalid email or password, or account awaiting approval.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Access your engineering workspace or client service portal."
      footer={
        <>
          Clinic or hospital without an account?{" "}
          <Link
            href="/register"
            className="font-medium text-[#0F766E] underline underline-offset-4 hover:text-[#0B2545]"
          >
            Register for the client portal
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="email" className={labelClass}>
            Work email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="engineer@clinic.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pe-11 ps-3.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 transition focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {error && <AlertBanner tone="error">{error}</AlertBanner>}

        <button
          type="submit"
          disabled={loading}
          className={`${buttonClass} min-h-[44px] w-full`}
        >
          <span>{loading ? "Signing in…" : "Sign in"}</span>
          {!loading && <ArrowRight className="h-4 w-4 rtl:rotate-180" />}
        </button>
      </form>
    </AuthShell>
  );
}
