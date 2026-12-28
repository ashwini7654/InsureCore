"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, DollarSign, FileText, ShieldCheck } from "lucide-react";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { insuranceApi } from "@/lib/api-client";
import { formatSafeError } from "@/lib/safe-error";
import { claimDecisionSchema } from "@/lib/schemas";
import type { Claim } from "@/types/insurance";

export function ClaimsPortal() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedClaimId, setSelectedClaimId] = useState<string>("clm-7001");
  const [decision, setDecision] = useState<"approved" | "rejected" | "completeness_check">("approved");
  const [approvedAmount, setApprovedAmount] = useState("");
  const [rationale, setRationale] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const claimsQuery = useQuery({
    queryKey: ["claims"],
    queryFn: () => insuranceApi.listClaims(),
  });

  const decideMutation = useMutation({
    mutationFn: async (claim: Claim) => {
      if (!user) throw new Error("Authentication required.");
      return insuranceApi.decideClaim(
        claim.id,
        {
          decision,
          approvedAmount: approvedAmount ? Number(approvedAmount) : claim.claimedAmount,
          rationale,
        },
        user
      );
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["claims"] });
      setRationale("");
      setApprovedAmount("");
      setFormError(null);
      setStatusMessage(`Claim ${updated.claimNumber} updated to ${updated.status}.`);
    },
    onError: (err) => {
      setFormError(formatSafeError(err));
    },
  });

  const settleMutation = useMutation({
    mutationFn: async (claimId: string) => {
      if (!user) throw new Error("Authentication required.");
      return insuranceApi.markClaimSettled(claimId, user);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["claims"] });
      setFormError(null);
      setStatusMessage(`Settlement released for ${updated.claimNumber}.`);
    },
    onError: (err) => {
      setFormError(formatSafeError(err));
    },
  });

  const claims = claimsQuery.data ?? [];
  const selectedClaim =
    claims.find((c) => c.id === selectedClaimId) ?? claims[0] ?? null;

  const canAdjudicate =
    user?.role === "claims_officer" || user?.role === "administrator";
  const canSettle =
    user?.role === "finance_officer" || user?.role === "administrator";

  const handleDecisionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClaim) return;
    setFormError(null);
    setStatusMessage(null);

    const parsed = claimDecisionSchema.safeParse({
      decision,
      approvedAmount: approvedAmount ? Number(approvedAmount) : undefined,
      rationale,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid decision input.");
      return;
    }

    decideMutation.mutate(selectedClaim);
  };

  return (
    <RoleGuard
      allowedRoles={["claims_officer", "finance_officer", "administrator"]}
      portalTitle="Claims & Settlement Review"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Claims &amp; Settlement Operations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect claim evidence, record adjudication decisions, and authorize verified treasury payouts.
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="mt-6 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            {formError}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Claims Queue */}
          <section aria-label="Claims queue" className="space-y-3 lg:col-span-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Claims Queue ({claims.length})
            </h2>
            {claimsQuery.isLoading ? (
              <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
            ) : (
              claims.map((claim) => {
                const isSelected = selectedClaim?.id === claim.id;
                return (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => setSelectedClaimId(claim.id)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      isSelected
                        ? "border-brand-500 bg-brand-50/40 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        {claim.claimNumber}
                      </span>
                      <StatusBadge status={claim.status} />
                    </div>
                    <p className="mt-1.5 font-semibold text-slate-900">
                      {claim.incidentType}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                      <span>{claim.holderName}</span>
                      <span className="font-semibold text-slate-900">
                        \${claim.claimedAmount.toLocaleString()}
                      </span>
                    </div>
                    {claim.anomalyFlag && claim.anomalyFlag !== "none" && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>Flag: {claim.anomalyFlag.replace(/_/g, " ")}</span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </section>

          {/* Evidence Viewer & Decision / Settlement Panel */}
          <section
            aria-label="Claim detail and adjudication"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
          >
            {!selectedClaim ? (
              <p className="text-sm text-slate-500">Select a claim from the queue to inspect.</p>
            ) : (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {selectedClaim.claimNumber} · Policy {selectedClaim.policyNumber}
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-slate-900">
                      {selectedClaim.incidentType}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Claimant: {selectedClaim.holderName} · Incident Date:{" "}
                      {selectedClaim.incidentDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selectedClaim.status} />
                    {selectedClaim.settlementStatus !== "not_applicable" && (
                      <StatusBadge status={selectedClaim.settlementStatus} />
                    )}
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-700">
                  {selectedClaim.description}
                </p>

                {/* Evidence Viewer */}
                <div className="mt-6">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Evidence Documents ({selectedClaim.evidence.length})
                  </h3>
                  {selectedClaim.evidence.length === 0 ? (
                    <p className="mt-2 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                      No supporting documents uploaded yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {selectedClaim.evidence.map((ev) => (
                        <li
                          key={ev.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
                            <div>
                              <p className="font-medium text-slate-900">{ev.fileName}</p>
                              <p className="text-slate-500">
                                {ev.fileType} · {ev.fileSizeKb} KB
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Verified
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Claims Officer Decision Panel */}
                {canAdjudicate &&
                  selectedClaim.status !== "settled" &&
                  selectedClaim.status !== "approved" && (
                    <form
                      onSubmit={handleDecisionSubmit}
                      className="mt-6 space-y-4 border-t border-slate-200 pt-5"
                    >
                      <h3 className="text-sm font-semibold text-slate-900">
                        Claims Officer Decision
                      </h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="claim-decision" className="block text-xs font-medium text-slate-700">
                            Decision
                          </label>
                          <select
                            id="claim-decision"
                            value={decision}
                            onChange={(e) =>
                              setDecision(
                                e.target.value as "approved" | "rejected" | "completeness_check"
                              )
                            }
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                          >
                            <option value="approved">Approve Claim</option>
                            <option value="completeness_check">Request More Evidence</option>
                            <option value="rejected">Reject Claim</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor="approved-amount" className="block text-xs font-medium text-slate-700">
                            Approved Payout (USD)
                          </label>
                          <input
                            id="approved-amount"
                            type="number"
                            value={approvedAmount}
                            onChange={(e) => setApprovedAmount(e.target.value)}
                            placeholder={String(selectedClaim.claimedAmount)}
                            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="decision-rationale" className="block text-xs font-medium text-slate-700">
                          Decision Rationale
                        </label>
                        <textarea
                          id="decision-rationale"
                          rows={2}
                          value={rationale}
                          onChange={(e) => setRationale(e.target.value)}
                          placeholder="Document policy eligibility, deductible applied, and evidence check..."
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={decideMutation.isPending}
                        className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                      >
                        {decideMutation.isPending ? "Recording Decision..." : "Record Decision"}
                      </button>
                    </form>
                  )}

                {/* Finance Officer Settlement Panel */}
                {selectedClaim.status === "approved" && (
                  <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                          Settlement Authorization
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          Approved Payout: \$
                          {(
                            selectedClaim.approvedAmount ?? selectedClaim.claimedAmount
                          ).toLocaleString()}
                        </p>
                      </div>
                      {canSettle ? (
                        <button
                          type="button"
                          disabled={settleMutation.isPending}
                          onClick={() => settleMutation.mutate(selectedClaim.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <DollarSign className="h-4 w-4" aria-hidden="true" />
                          {settleMutation.isPending ? "Releasing..." : "Release Settlement Payout"}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-amber-800">
                          Awaiting Finance Officer payout release
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </RoleGuard>
  );
}
