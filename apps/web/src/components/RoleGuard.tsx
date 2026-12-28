"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABELS, ROLE_PORTAL_ROUTES } from "@/lib/mock-data";
import type { UserRole } from "@/types/insurance";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  portalTitle: string;
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, portalTitle, children }: RoleGuardProps) {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16" aria-busy="true">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-64 rounded bg-slate-200" />
          <div className="h-32 rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <section
        role="alert"
        aria-label="Access denied"
        className="mx-auto max-w-xl px-4 py-16 text-center"
      >
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your current role (<strong>{ROLE_LABELS[user.role]}</strong>) does not
            have permission to view <strong>{portalTitle}</strong>. Required role:{" "}
            {allowedRoles.map((r) => ROLE_LABELS[r]).join(", ")}.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={ROLE_PORTAL_ROUTES[user.role]}
              className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Return to My Portal
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Switch Account
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
