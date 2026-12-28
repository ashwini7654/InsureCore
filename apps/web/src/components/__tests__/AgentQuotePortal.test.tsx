import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgentQuotePortal } from "@/components/portals/AgentQuotePortal";
import { insuranceApi } from "@/lib/api-client";
import { renderWithProviders } from "@/test-utils";
import type { AuthUser, Quote } from "@/types/insurance";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
  }),
}));

const TEST_AGENT: AuthUser = {
  id: "usr-ag-1",
  fullName: "Daniel Brooks",
  email: "d.brooks@insurecore.example",
  role: "agent",
};

describe("AgentQuotePortal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates invalid inputs before submitting a quote", async () => {
    vi.spyOn(insuranceApi, "listQuotes").mockResolvedValue([]);
    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal />, { user: TEST_AGENT });

    await user.click(screen.getByRole("button", { name: /generate quote/i }));

    expect(
      await screen.findByText(/applicant name must be at least 2 characters/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/please enter a valid applicant email/i)
    ).toBeInTheDocument();
  });

  it("creates a quote on valid submission and updates the quote list", async () => {
    const createdQuote: Quote = {
      id: "qt-1001",
      quoteNumber: "Q-2026-1001",
      productId: "prod-auto-comp",
      productName: "Auto Comprehensive Shield",
      applicantName: "Cascade Manufacturing",
      applicantEmail: "ops@cascade.example",
      coverageAmount: 100000,
      deductible: 1000,
      riskRegion: "low",
      effectiveDate: "2026-04-15",
      status: "quoted",
      riskScore: 28,
      breakdown: {
        basePremium: 2150,
        riskAdjustment: 0,
        deductibleCredit: 180,
        taxesAndFees: 118,
        totalAnnualPremium: 2088,
        monthlyInstallment: 174,
      },
      createdByRole: "agent",
      createdAt: "2026-04-01T10:00:00Z",
    };

    const listSpy = vi
      .spyOn(insuranceApi, "listQuotes")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([createdQuote]);
    vi.spyOn(insuranceApi, "createQuote").mockResolvedValue(createdQuote);

    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal />, { user: TEST_AGENT });

    await user.type(
      screen.getByLabelText(/applicant name/i),
      "Cascade Manufacturing"
    );
    await user.type(
      screen.getByLabelText(/applicant email/i),
      "ops@cascade.example"
    );

    await user.click(screen.getByRole("button", { name: /generate quote/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /quote q-2026-1001 created for cascade manufacturing/i
      );
    });

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText("Cascade Manufacturing")).toBeInTheDocument();
  });

  it("displays a safe error alert when quote generation fails", async () => {
    vi.spyOn(insuranceApi, "listQuotes").mockResolvedValue([]);
    vi.spyOn(insuranceApi, "createQuote").mockRejectedValue(
      new Error("Quote pricing service is temporarily unavailable. Please retry.")
    );

    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal simulateFailure />, {
      user: TEST_AGENT,
    });

    await user.type(screen.getByLabelText(/applicant name/i), "Apex Retail");
    await user.type(
      screen.getByLabelText(/applicant email/i),
      "risk@apex.example"
    );

    await user.click(screen.getByRole("button", { name: /generate quote/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      /quote pricing service is temporarily unavailable/i
    );
  });
});
