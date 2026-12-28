"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { insuranceApi } from "@/lib/api-client";
import { ROLE_LABELS, ROLE_PORTAL_ROUTES } from "@/lib/mock-data";
import { formatSafeError } from "@/lib/safe-error";
import { loginSchema } from "@/lib/schemas";
import type { UserRole } from "@/types/insurance";

const ROLES: UserRole[] = [
  "policyholder",
  "agent",
  "underwriter",
  "claims_officer",
  "finance_officer",
  "administrator",
];

export default function LoginPage() {
  const router = useRouter();
  const { setSessionUser, switchDemoRole } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("policyholder");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password, role });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await insuranceApi.login(parsed.data);
      setSessionUser(user);
      router.push(ROLE_PORTAL_ROUTES[user.role]);
    } catch (err) {
      setFormError(formatSafeError(err, "Unable to sign in. Please verify your credentials."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickRole = (selectedRole: UserRole) => {
    switchDemoRole(selectedRole);
    router.push(ROLE_PORTAL_ROUTES[selectedRole]);
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6 lg:flex-row lg:py-16">
      <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Sign in to InsureCore</h1>
            <p className="text-xs text-slate-500">Access your role-authorized workspace</p>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
              placeholder="name@company.example"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {fieldErrors.email && (
              <p id="login-email-error" className="mt-1.5 text-xs text-rose-600">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
              placeholder="At least 8 characters"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {fieldErrors.password && (
              <p id="login-password-error" className="mt-1.5 text-xs text-rose-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-role" className="block text-sm font-medium text-slate-700">
              Workspace role
            </label>
            <select
              id="login-role"
              name="role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Need an account?{" "}
          <Link href="/signup" className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </p>
      </div>

      <aside className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-6 lg:w-80">
        <h2 className="text-sm font-semibold text-slate-900">
          Quick Sandbox Role Switch
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          Preview any role-restricted portal using synthetic accounts before connecting
          external identity providers.
        </p>
        <div className="mt-4 space-y-2">
          {ROLES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => handleQuickRole(r)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span>{ROLE_LABELS[r]}</span>
              <span className="text-brand-700">Open →</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
