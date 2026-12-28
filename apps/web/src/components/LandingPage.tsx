import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Car,
  CheckCircle2,
  FileCheck2,
  HeartPulse,
  Lock,
  Shield,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { INSURANCE_PRODUCTS } from "@/lib/mock-data";

const PRODUCT_ICONS = {
  auto: Car,
  property: Building2,
  cyber: ShieldAlert,
  health: HeartPulse,
} as const;

export function LandingPage() {
  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-slate-950 via-brand-950 to-slate-900 text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-500/10 px-3.5 py-1 text-xs font-medium text-brand-200">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unified Policy, Underwriting &amp; Claims Infrastructure</span>
            </div>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Insurance operations built for clarity, speed, and accountability.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
              InsureCore connects policyholders, agents, underwriters, claims
              officers, and finance teams on one auditable platform—from instant
              quote modeling to evidence-verified claim settlements.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/portal/agent"
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-950/40 transition hover:bg-brand-500"
              >
                Request or Build a Quote
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/portal/policyholder"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-900/60 px-6 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-400 hover:bg-slate-800"
              >
                Open Policyholder Portal
              </Link>
            </div>
            <dl className="mt-12 grid grid-cols-3 gap-6 border-t border-slate-800 pt-8">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Avg. Claim Cycle
                </dt>
                <dd className="mt-1 text-2xl font-bold text-white">4.2 days</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Active Policies
                </dt>
                <dd className="mt-1 text-2xl font-bold text-white">1,480+</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Audit Traceability
                </dt>
                <dd className="mt-1 text-2xl font-bold text-white">100%</dd>
              </div>
            </dl>
          </div>

          {/* Product Imagery / Platform Preview Visual */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-brand-300">
                    Live Underwriting &amp; Claims Snapshot
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    Policy Lifecycle Control Center
                  </p>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                  Operational
                </span>
              </div>

              <div className="mt-5 space-y-3.5">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400">
                      Quote Q-2026-0903 · Auto Shield
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      Approved
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-lg font-bold text-white">\$835 / yr</span>
                    <span className="text-xs text-slate-400">Risk Score: 24/100</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400">
                      Claim CLM-2026-7002 · Property Guard
                    </span>
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      Pending Payout
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-lg font-bold text-white">\$25,900</span>
                    <span className="text-xs text-slate-400">2 verified evidence files</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-brand-500/30 bg-brand-950/50 p-3.5 text-xs text-brand-100">
                  <Lock className="h-4 w-4 shrink-0 text-brand-400" aria-hidden="true" />
                  <span>
                    Every quote approval, claim decision, and payout is recorded in an
                    immutable audit log.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Coverage Products */}
      <section id="products" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-brand-600">
            Insurance Products
          </h2>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Transparent coverage tailored to personal and commercial risk
          </p>
          <p className="mt-3 text-base text-slate-600">
            Compare coverage limits, deductibles, and real-time premium estimates
            before binding a policy.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {INSURANCE_PRODUCTS.map((product) => {
            const Icon = PRODUCT_ICONS[product.category];
            return (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-300 hover:shadow-md"
              >
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">
                    {product.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {product.summary}
                  </p>
                  <ul className="mt-4 space-y-2">
                    {product.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-xs text-slate-600"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Up to \${(product.maxCoverage / 1000000).toFixed(1)}M</span>
                    <span>Base rate {product.baseRatePercent}%</span>
                  </div>
                  <Link
                    href={`/portal/agent?product=${product.id}`}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
                  >
                    Estimate Premium
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Role-Based Workflows */}
      <section
        id="workflows"
        className="border-t border-slate-200 bg-slate-50 py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-brand-600">
              Dedicated Role Portals
            </h2>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Purpose-built workspaces for every insurance function
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: "Policyholder Portal",
                description:
                  "Review active policies, request quotes, submit first-notice-of-loss claims with supporting evidence, and track adjudication status.",
                href: "/portal/policyholder",
                icon: Shield,
              },
              {
                title: "Agent Quote Desk",
                description:
                  "Configure coverage limits and deductibles, preview itemized premium breakdowns, and route high-value quotes to underwriting.",
                href: "/portal/agent",
                icon: TrendingUp,
              },
              {
                title: "Underwriter Workbench",
                description:
                  "Evaluate risk scores, regional exposure, and coverage thresholds with traceable approval or decline actions.",
                href: "/portal/underwriter",
                icon: FileCheck2,
              },
              {
                title: "Claims & Settlement Review",
                description:
                  "Inspect uploaded claim evidence, record structured adjudication decisions, and authorize verified treasury payouts.",
                href: "/portal/claims",
                icon: CheckCircle2,
              },
              {
                title: "Executive & Audit Reporting",
                description:
                  "Monitor portfolio loss ratios, monthly premium volume, claim cycle times, and security access audit logs.",
                href: "/portal/admin",
                icon: Lock,
              },
            ].map((portal) => {
              const Icon = portal.icon;
              return (
                <Link
                  key={portal.href}
                  href={portal.href}
                  className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-400 hover:shadow-md"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700 group-hover:bg-brand-600 group-hover:text-white transition-colors">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">
                    {portal.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {portal.description}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 group-hover:underline">
                    Open Workspace
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
