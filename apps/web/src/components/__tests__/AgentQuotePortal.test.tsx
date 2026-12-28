import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
  }),
}));
import userEvent from "@testing-library/user-event";
import { AgentQuotePortal } from "@/components/portals/AgentQuotePortal";
import { resetSyntheticStore } from "@/lib/api-client";
import { SYNTHETIC_USERS } from "@/lib/mock-data";
import { renderWithProviders } from "@/test-utils";

describe("AgentQuotePortal", () => {
  beforeEach(() => {
    resetSyntheticStore();
  });

  it("validates invalid inputs before submitting a quote", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal />, { user: SYNTHETIC_USERS.agent });

    await user.click(screen.getByRole("button", { name: /generate quote/i }));

    expect(
      await screen.findByText(/applicant name must be at least 2 characters/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/please enter a valid applicant email/i)
    ).toBeInTheDocument();
  });

  it("creates a quote on valid submission and updates the quote list", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal />, { user: SYNTHETIC_USERS.agent });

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
        /quote q-2026-\d+ created for cascade manufacturing/i
      );
    });

    expect(screen.getByText("Cascade Manufacturing")).toBeInTheDocument();
  });

  it("displays a safe error alert when quote generation fails", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AgentQuotePortal simulateFailure />, {
      user: SYNTHETIC_USERS.agent,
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
