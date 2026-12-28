"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, X } from "lucide-react";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { insuranceApi } from "@/lib/api-client";
import { formatSafeError } from "@/lib/safe-error";

export function UnderwriterPortal() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const quotesQuery = useQuery({
    queryKey: ["quotes"],
    queryFn: () => insuranceApi.listQuotes(),
  });

  const decisionMutation = useMutation({
    mutationFn: async ({
      quoteId,
      decision,
    }: {
      quoteId: string;
      decision: "approved" | "declined";
    }) => {
      if (!user) throw new Error("Authentication required.");
      return insuranceApi.reviewQuote(
        quoteId,
        decision,
        notesById[quoteId] ?? "",
        user
      );
    },
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
    onError: (err) => {
      setActionError(formatSafeError(err));
    },
  });

  const quotes = quotesQuery.data ?? [];

  return (
    <RoleGuard
      allowedRoles={["underwriter", "administrator"]}
      portalTitle="Underwriter Workbench"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-bold text-slate-900">Underwriter Workbench</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review referred quotes, evaluate risk indicators, and record traceable underwriting decisions.
          </p>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            {actionError}
          </div>
        )}

        {quotesQuery.isLoading ? (
          <div className="mt-8 space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : quotes.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No quotes awaiting underwriting review.
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            {quotes.map((quote) => {
              const highRisk = quote.riskScore >= 70;
              return (
                <article
                  key={quote.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-semibold text-slate-500">
                          {quote.quoteNumber}
                        </span>
                        <StatusBadge status={quote.status} />
                        {highRisk && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Elevated Risk
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 text-lg font-semibold text-slate-900">
                        {quote.applicantName} — {quote.productName}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Effective {quote.effectiveDate} · Region: {quote.riskRegion}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">Annual Premium</p>
                      <p className="text-xl font-bold text-slate-900">
                        \${quote.breakdown.totalAnnualPremium.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500">
                        Coverage: \${quote.coverageAmount.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Risk Indicator Bar */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">
                        Composite Risk Score
                      </span>
                      <span className="font-semibold text-slate-900">
                        {quote.riskScore} / 100
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          quote.riskScore >= 70
                            ? "bg-rose-500"
                            : quote.riskScore >= 45
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${quote.riskScore}%` }}
                      />
                    </div>
                  </div>

                  {quote.status === "pending_underwriting" || quote.status === "quoted" ? (
                    <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        aria-label={`Underwriting notes for ${quote.quoteNumber}`}
                        value={notesById[quote.id] ?? ""}
                        onChange={(e) =>
                          setNotesById((prev) => ({
                            ...prev,
                            [quote.id]: e.target.value,
                          }))
                        }
                        placeholder="Add underwriting rationale or conditions..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              quoteId: quote.id,
                              decision: "approved",
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              quoteId: quote.id,
                              decision: "declined",
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Decline
                        </button>
                      </div>
                    </div>
                  ) : (
                    quote.underwriterNotes && (
                      <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                        <strong>Underwriter Decision:</strong> {quote.underwriterNotes}
                      </p>
                    )
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
