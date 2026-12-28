import React from "react";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  settled: "bg-emerald-50 text-emerald-700 border-emerald-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  quoted: "bg-blue-50 text-blue-700 border-blue-200",
  bound: "bg-indigo-50 text-indigo-700 border-indigo-200",
  under_review: "bg-amber-50 text-amber-800 border-amber-200",
  pending_underwriting: "bg-amber-50 text-amber-800 border-amber-200",
  pending_renewal: "bg-amber-50 text-amber-800 border-amber-200",
  pending_payout: "bg-amber-50 text-amber-800 border-amber-200",
  completeness_check: "bg-orange-50 text-orange-800 border-orange-200",
  submitted: "bg-slate-100 text-slate-700 border-slate-200",
  declined: "bg-rose-50 text-rose-700 border-rose-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
  denied: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  const style =
    STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const label = status.replace(/_/g, " ");

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${style}`}
    >
      {label}
    </span>
  );
}
