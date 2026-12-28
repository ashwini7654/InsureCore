"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Clock, FileCheck2, Shield, TrendingUp } from "lucide-react";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { insuranceApi } from "@/lib/api-client";
import { ROLE_LABELS } from "@/lib/constants";

const PRODUCT_MIX = [
  { label: "Commercial Property", sharePercent: 38, color: "bg-brand-600" },
  { label: "Auto Comprehensive", sharePercent: 29, color: "bg-emerald-500" },
  { label: "Cyber & Data", sharePercent: 19, color: "bg-indigo-500" },
  { label: "Health & Life", sharePercent: 14, color: "bg-amber-500" },
];

export function AdminPortal() {
  const summaryQuery = useQuery({
    queryKey: ["admin-summary"],
    queryFn: () => insuranceApi.getAdminSummary(),
  });

  const kpis = summaryQuery.data?.kpis;
  const auditLogs = summaryQuery.data?.auditLogs ?? [];

  return (
    <RoleGuard allowedRoles={["administrator"]} portalTitle="Executive & Audit Reporting">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Executive Reporting &amp; Audit Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Portfolio-wide KPIs, premium &amp; claims distribution, and security audit trail.
          </p>
        </div>

        {summaryQuery.isLoading || !kpis ? (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Active Policies
                  </span>
                  <Shield className="h-4 w-4 text-brand-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {kpis.activePolicies.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-emerald-600">
                  {kpis.openQuotes} open quotes in pipeline
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Monthly Premium
                  </span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  \${kpis.monthlyPremiumVolume.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-500">Written across 4 product lines</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Loss Ratio
                  </span>
                  <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {kpis.lossRatioPercent}%
                </p>
                <p className="mt-1 text-xs text-slate-500">Target ceiling: 65.0%</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Avg. Claim Cycle
                  </span>
                  <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {kpis.avgClaimCycleDays} days
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {kpis.pendingClaims} claims currently open
                </p>
              </div>
            </div>

            {/* Summary Charts */}
            <section
              aria-labelledby="portfolio-mix-heading"
              className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-brand-600" aria-hidden="true" />
                <h2 id="portfolio-mix-heading" className="text-lg font-semibold text-slate-900">
                  Policy Premium Distribution by Product Line
                </h2>
              </div>
              <div className="mt-5 space-y-4">
                {PRODUCT_MIX.map((item) => (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{item.label}</span>
                      <span>{item.sharePercent}%</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${item.sharePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Audit Trail */}
            <section aria-labelledby="audit-log-heading" className="mt-8">
              <h2 id="audit-log-heading" className="text-lg font-semibold text-slate-900">
                Recent Audit Trail
              </h2>
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">{entry.actor}</td>
                        <td className="px-4 py-3 text-slate-600">{ROLE_LABELS[entry.role]}</td>
                        <td className="px-4 py-3 text-slate-700">{entry.action}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={entry.outcome} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </RoleGuard>
  );
}
