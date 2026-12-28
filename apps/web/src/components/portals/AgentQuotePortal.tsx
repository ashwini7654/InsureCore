"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Calculator, CheckCircle2 } from "lucide-react";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { insuranceApi } from "@/lib/api-client";
import { calculatePreviewBreakdown, INSURANCE_PRODUCTS } from "@/lib/mock-data";
import { formatSafeError } from "@/lib/safe-error";
import { quoteRequestSchema } from "@/lib/schemas";

export function AgentQuotePortal({
  initialProductId = INSURANCE_PRODUCTS[0].id,
  simulateFailure = false,
}: {
  initialProductId?: string;
  simulateFailure?: boolean;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [productId, setProductId] = useState(initialProductId);
  const [applicantName, setApplicantName] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [coverageAmount, setCoverageAmount] = useState("100000");
  const [deductible, setDeductible] = useState("1000");
  const [riskRegion, setRiskRegion] = useState<"low" | "moderate" | "elevated">("low");
  const [effectiveDate, setEffectiveDate] = useState("2026-04-15");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => INSURANCE_PRODUCTS.find((p) => p.id === productId) ?? INSURANCE_PRODUCTS[0],
    [productId]
  );

  const preview = useMemo(() => {
    const cov = Number(coverageAmount) || selectedProduct.minCoverage;
    const ded = Number(deductible) || selectedProduct.defaultDeductible;
    return calculatePreviewBreakdown(selectedProduct, cov, ded, riskRegion);
  }, [selectedProduct, coverageAmount, deductible, riskRegion]);

  const quotesQuery = useQuery({
    queryKey: ["quotes"],
    queryFn: () => insuranceApi.listQuotes(),
  });

  const createQuoteMutation = useMutation({
    mutationFn: async () => {
      return insuranceApi.createQuote(
        {
          productId,
          applicantName,
          applicantEmail,
          coverageAmount: Number(coverageAmount),
          deductible: Number(deductible),
          riskRegion,
          effectiveDate,
        },
        user?.role ?? "agent",
        { simulateFailure }
      );
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["quotes"] });
      setSuccessBanner(
        `Quote ${created.quoteNumber} created for ${created.applicantName} (\$${created.breakdown.totalAnnualPremium.toLocaleString()}/yr).`
      );
      setApplicantName("");
      setApplicantEmail("");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSuccessBanner(null);

    const parsed = quoteRequestSchema.safeParse({
      productId,
      applicantName,
      applicantEmail,
      coverageAmount,
      deductible,
      riskRegion,
      effectiveDate,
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

    createQuoteMutation.mutate();
  };

  return (
    <RoleGuard
      allowedRoles={["agent", "policyholder", "administrator"]}
      portalTitle="Agent Quote Desk"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-2xl font-bold text-slate-900">Agent Quote Desk</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure coverage, model itemized premiums, and issue customer quotes or route to underwriting.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Quote Builder Form */}
        <section
          aria-labelledby="quote-builder-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          <h2 id="quote-builder-heading" className="text-lg font-semibold text-slate-900">
            Create Customer Quote
          </h2>

          {successBanner && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{successBanner}</span>
            </div>
          )}

          {createQuoteMutation.isError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{formatSafeError(createQuoteMutation.error)}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="quote-product" className="block text-sm font-medium text-slate-700">
                Insurance Product
              </label>
              <select
                id="quote-product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
              >
                {INSURANCE_PRODUCTS.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} (Base {product.baseRatePercent}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="quote-applicant-name" className="block text-sm font-medium text-slate-700">
                  Applicant Name
                </label>
                <input
                  id="quote-applicant-name"
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.applicantName)}
                  placeholder="Northwind Logistics LLC"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
                {fieldErrors.applicantName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.applicantName}</p>
                )}
              </div>

              <div>
                <label htmlFor="quote-applicant-email" className="block text-sm font-medium text-slate-700">
                  Applicant Email
                </label>
                <input
                  id="quote-applicant-email"
                  type="email"
                  value={applicantEmail}
                  onChange={(e) => setApplicantEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.applicantEmail)}
                  placeholder="risk@northwind.example"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
                {fieldErrors.applicantEmail && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.applicantEmail}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="quote-coverage" className="block text-sm font-medium text-slate-700">
                  Coverage Amount (USD)
                </label>
                <input
                  id="quote-coverage"
                  type="number"
                  value={coverageAmount}
                  onChange={(e) => setCoverageAmount(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.coverageAmount)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
                {fieldErrors.coverageAmount && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.coverageAmount}</p>
                )}
              </div>

              <div>
                <label htmlFor="quote-deductible" className="block text-sm font-medium text-slate-700">
                  Deductible (USD)
                </label>
                <input
                  id="quote-deductible"
                  type="number"
                  value={deductible}
                  onChange={(e) => setDeductible(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.deductible)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
                {fieldErrors.deductible && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.deductible}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="quote-region" className="block text-sm font-medium text-slate-700">
                  Risk Region Tier
                </label>
                <select
                  id="quote-region"
                  value={riskRegion}
                  onChange={(e) =>
                    setRiskRegion(e.target.value as "low" | "moderate" | "elevated")
                  }
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  <option value="low">Low Exposure (Standard)</option>
                  <option value="moderate">Moderate Exposure (+12%)</option>
                  <option value="elevated">Elevated Exposure (+28%)</option>
                </select>
              </div>

              <div>
                <label htmlFor="quote-effective-date" className="block text-sm font-medium text-slate-700">
                  Effective Date
                </label>
                <input
                  id="quote-effective-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
                {fieldErrors.effectiveDate && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.effectiveDate}</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={createQuoteMutation.isPending}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              {createQuoteMutation.isPending ? "Generating Quote..." : "Generate Quote"}
            </button>
          </form>
        </section>

        {/* Live Premium Breakdown Preview */}
        <aside
          aria-label="Premium breakdown preview"
          className="rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white shadow-sm lg:col-span-5"
        >
          <div className="flex items-center gap-2 text-brand-300">
            <Calculator className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">
              Premium Breakdown Preview
            </h2>
          </div>

          <p className="mt-3 text-xs text-slate-400">{selectedProduct.name}</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-white">
              \${preview.totalAnnualPremium.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">/ year</span>
          </div>
          <p className="mt-1 text-xs text-brand-200">
            Est. \${preview.monthlyInstallment.toLocaleString()} / month
          </p>

          <dl className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-400">Base Premium</dt>
              <dd className="font-medium">\${preview.basePremium.toLocaleString()}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Regional Risk Adjustment</dt>
              <dd className="font-medium text-amber-300">
                +\${preview.riskAdjustment.toLocaleString()}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Deductible Credit</dt>
              <dd className="font-medium text-emerald-400">
                -\${preview.deductibleCredit.toLocaleString()}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Statutory Taxes &amp; Fees (6%)</dt>
              <dd className="font-medium">\${preview.taxesAndFees.toLocaleString()}</dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Quotes Table */}
      <section aria-labelledby="recent-quotes-heading" className="mt-10">
        <h2 id="recent-quotes-heading" className="text-lg font-semibold text-slate-900">
          Recent Customer Quotes
        </h2>

        {quotesQuery.isLoading ? (
          <div className="mt-4 h-40 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Quote #</th>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Coverage</th>
                  <th className="px-4 py-3">Annual Premium</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(quotesQuery.data ?? []).map((quote) => (
                  <tr key={quote.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{quote.quoteNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{quote.applicantName}</td>
                    <td className="px-4 py-3 text-slate-600">{quote.productName}</td>
                    <td className="px-4 py-3 text-slate-700">
                      \${quote.coverageAmount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      \${quote.breakdown.totalAnnualPremium.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={quote.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </div>
    </RoleGuard>
  );
}
