"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, FileText, PlusCircle, Upload } from "lucide-react";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { insuranceApi } from "@/lib/api-client";
import { formatSafeError } from "@/lib/safe-error";
import { claimSubmissionSchema } from "@/lib/schemas";

export function PolicyholderPortal() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [policyId, setPolicyId] = useState("pol-5001");
  const [incidentDate, setIncidentDate] = useState("2026-03-20");
  const [incidentType, setIncidentType] = useState("");
  const [claimedAmount, setClaimedAmount] = useState("");
  const [description, setDescription] = useState("");
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const policiesQuery = useQuery({
    queryKey: ["policies"],
    queryFn: () => insuranceApi.listPolicies(),
  });

  const claimsQuery = useQuery({
    queryKey: ["claims"],
    queryFn: () => insuranceApi.listClaims(),
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please sign in to submit a claim.");
      return insuranceApi.submitClaim(
        {
          policyId,
          incidentDate,
          incidentType,
          claimedAmount: Number(claimedAmount),
          description,
        },
        evidenceFiles,
        user
      );
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["claims"] });
      setIncidentType("");
      setClaimedAmount("");
      setDescription("");
      setEvidenceFiles([]);
      setSubmitMessage(
        `Claim ${created.claimNumber} submitted successfully (${created.evidence.length} document(s) attached).`
      );
    },
  });

  const handleClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitMessage(null);

    const parsed = claimSubmissionSchema.safeParse({
      policyId,
      incidentDate,
      incidentType,
      claimedAmount,
      description,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    claimMutation.mutate();
  };

  return (
    <RoleGuard allowedRoles={["policyholder", "administrator"]} portalTitle="Policyholder Portal">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Policyholder Portal</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage your active policies, request new coverage quotes, and track claim decisions.
            </p>
          </div>
          <Link
            href="/portal/agent"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Request New Quote
          </Link>
        </div>

        {/* Policies Section */}
        <section aria-labelledby="policies-heading" className="mt-8">
          <h2 id="policies-heading" className="text-lg font-semibold text-slate-900">
            My Policies
          </h2>

          {policiesQuery.isLoading ? (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : policiesQuery.isError ? (
            <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {formatSafeError(policiesQuery.error, "Unable to load your policies.")}
            </div>
          ) : !policiesQuery.data?.length ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No policies found on your account yet.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
              {policiesQuery.data.map((policy) => (
                <article
                  key={policy.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500">{policy.policyNumber}</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">
                        {policy.productName}
                      </h3>
                    </div>
                    <StatusBadge status={policy.status} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                    <div>
                      <dt className="text-slate-500">Coverage Limit</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        \${policy.coverageAmount.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Annual Premium</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        \${policy.annualPremium.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Deductible</dt>
                      <dd className="mt-0.5 font-medium text-slate-700">
                        \${policy.deductible.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Expires</dt>
                      <dd className="mt-0.5 font-medium text-slate-700">{policy.expiryDate}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Submit Claim + Claims Tracker */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <section
            aria-labelledby="submit-claim-heading"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5"
          >
            <h2 id="submit-claim-heading" className="text-lg font-semibold text-slate-900">
              Submit a Claim
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Provide incident details and upload supporting receipts, photos, or reports.
            </p>

            {submitMessage && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{submitMessage}</span>
              </div>
            )}

            {claimMutation.isError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{formatSafeError(claimMutation.error)}</span>
              </div>
            )}

            <form onSubmit={handleClaimSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label htmlFor="claim-policy" className="block text-xs font-medium text-slate-700">
                  Policy
                </label>
                <select
                  id="claim-policy"
                  value={policyId}
                  onChange={(e) => setPolicyId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(policiesQuery.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.policyNumber} — {p.productName}
                    </option>
                  ))}
                </select>
                {fieldErrors.policyId && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.policyId}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="claim-date" className="block text-xs font-medium text-slate-700">
                    Incident Date
                  </label>
                  <input
                    id="claim-date"
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  {fieldErrors.incidentDate && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.incidentDate}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="claim-amount" className="block text-xs font-medium text-slate-700">
                    Claimed Amount (USD)
                  </label>
                  <input
                    id="claim-amount"
                    type="number"
                    min="1"
                    value={claimedAmount}
                    onChange={(e) => setClaimedAmount(e.target.value)}
                    placeholder="2500"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  {fieldErrors.claimedAmount && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.claimedAmount}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="claim-type" className="block text-xs font-medium text-slate-700">
                  Incident Type
                </label>
                <input
                  id="claim-type"
                  type="text"
                  value={incidentType}
                  onChange={(e) => setIncidentType(e.target.value)}
                  placeholder="e.g., Rear bumper collision"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.incidentType && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.incidentType}</p>
                )}
              </div>

              <div>
                <label htmlFor="claim-description" className="block text-xs font-medium text-slate-700">
                  Incident Description
                </label>
                <textarea
                  id="claim-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, location, and immediate damage..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
                )}
              </div>

              <div>
                <label htmlFor="claim-evidence" className="block text-xs font-medium text-slate-700">
                  Upload Evidence Documents
                </label>
                <label
                  htmlFor="claim-evidence"
                  className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>
                    {evidenceFiles.length > 0
                      ? `${evidenceFiles.length} file(s) selected`
                      : "Attach PDF, JPG, PNG, or CSV"}
                  </span>
                  <input
                    id="claim-evidence"
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.csv"
                    onChange={(e) => setEvidenceFiles(Array.from(e.target.files ?? []))}
                    className="sr-only"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={claimMutation.isPending}
                className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {claimMutation.isPending ? "Submitting Claim..." : "Submit Claim"}
              </button>
            </form>
          </section>

          <section aria-labelledby="claims-history-heading" className="lg:col-span-7">
            <h2 id="claims-history-heading" className="text-lg font-semibold text-slate-900">
              Claim Decisions &amp; Status
            </h2>

            {claimsQuery.isLoading ? (
              <div className="mt-4 space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : !claimsQuery.data?.length ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No claims submitted yet.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {claimsQuery.data.map((claim) => (
                  <article
                    key={claim.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {claim.claimNumber} · {claim.policyNumber}
                        </p>
                        <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                          {claim.incidentType}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={claim.status} />
                        {claim.settlementStatus !== "not_applicable" && (
                          <StatusBadge status={claim.settlementStatus} />
                        )}
                      </div>
                    </div>

                    <p className="mt-2 text-sm text-slate-600">{claim.description}</p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <div className="flex items-center gap-4">
                        <span>
                          Claimed: <strong>\${claim.claimedAmount.toLocaleString()}</strong>
                        </span>
                        {claim.approvedAmount !== undefined && (
                          <span>
                            Approved: <strong>\${claim.approvedAmount.toLocaleString()}</strong>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{claim.evidence.length} evidence file(s)</span>
                      </div>
                    </div>

                    {claim.reviewerNotes && (
                      <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <strong>Decision note:</strong> {claim.reviewerNotes}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </RoleGuard>
  );
}
