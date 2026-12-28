import React from "react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 text-white">
              <img
                src="/insurecore-logo.png"
                alt="InsureCore logo"
                width={32}
                height={32}
                className="h-8 w-8 rounded-lg object-cover"
              />
              <span className="text-base font-bold tracking-tight">InsureCore</span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              End-to-end digital insurance infrastructure for policy issuance,
              underwriting governance, evidence-backed claims adjudication, and
              auditable settlements.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Portals
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/portal/policyholder" className="hover:text-white">
                  Policyholder Portal
                </Link>
              </li>
              <li>
                <Link href="/portal/agent" className="hover:text-white">
                  Agent Quote Desk
                </Link>
              </li>
              <li>
                <Link href="/portal/underwriter" className="hover:text-white">
                  Underwriter Workbench
                </Link>
              </li>
              <li>
                <Link href="/portal/claims" className="hover:text-white">
                  Claims & Settlements
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Access & Governance
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/login" className="hover:text-white">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-white">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/portal/admin" className="hover:text-white">
                  Executive Reporting
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} InsureCore Technologies. All rights reserved.</p>
          <p>Enterprise Policy &amp; Claims Infrastructure · Encrypted &amp; Audited</p>
        </div>
      </div>
    </footer>
  );
}
