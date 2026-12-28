import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LandingPage } from "@/components/LandingPage";

describe("LandingPage", () => {
  it("renders InsureCore branding, insurance products, and portal links without a login wall", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("heading", {
        name: /insurance operations built for clarity, speed, and accountability/i,
      })
    ).toBeInTheDocument();

    expect(screen.getByText("Auto Comprehensive Shield")).toBeInTheDocument();
    expect(screen.getByText("Commercial Property Guard")).toBeInTheDocument();
    expect(screen.getByText("Cyber & Data Resilience")).toBeInTheDocument();
    expect(screen.getByText("Essential Health & Life Plus")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /request or build a quote/i })
    ).toHaveAttribute("href", "/portal/agent");
    expect(
      screen.getByRole("link", { name: /open policyholder portal/i })
    ).toHaveAttribute("href", "/portal/policyholder");
  });
});
