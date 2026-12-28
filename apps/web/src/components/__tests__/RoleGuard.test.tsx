import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { RoleGuard } from "@/components/RoleGuard";
import { SYNTHETIC_USERS } from "@/lib/mock-data";
import { renderWithProviders } from "@/test-utils";

describe("RoleGuard authorization boundaries", () => {
  it("prompts unauthenticated users to sign in", () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: null }
    );

    expect(
      screen.getByRole("heading", { name: /sign in to access underwriter workbench/i })
    ).toBeInTheDocument();
    expect(screen.queryByText("Secret Underwriting Queue")).not.toBeInTheDocument();
  });

  it("blocks a policyholder from accessing the underwriter portal", () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: SYNTHETIC_USERS.policyholder }
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/access restricted/i);
    expect(screen.queryByText("Secret Underwriting Queue")).not.toBeInTheDocument();
  });

  it("renders protected content for an authorized underwriter", () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: SYNTHETIC_USERS.underwriter }
    );

    expect(screen.getByText("Secret Underwriting Queue")).toBeInTheDocument();
  });
});
