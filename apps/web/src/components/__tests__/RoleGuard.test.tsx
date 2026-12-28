import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { RoleGuard } from "@/components/RoleGuard";
import { renderWithProviders } from "@/test-utils";
import type { AuthUser } from "@/types/insurance";

const TEST_POLICYHOLDER: AuthUser = {
  id: "usr-ph-1",
  fullName: "Maya Lin",
  email: "maya.lin@example.com",
  role: "policyholder",
};

const TEST_UNDERWRITER: AuthUser = {
  id: "usr-uw-1",
  fullName: "Priya Nair",
  email: "p.nair@insurecore.example",
  role: "underwriter",
};

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

describe("RoleGuard authorization boundaries", () => {
  beforeEach(() => {
    replaceMock.mockReset();
  });

  it("redirects unauthenticated users to /login without rendering protected content", async () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: null }
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByText("Secret Underwriting Queue")).not.toBeInTheDocument();
  });

  it("blocks a policyholder from accessing the underwriter portal", () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: TEST_POLICYHOLDER }
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/access restricted/i);
    expect(screen.queryByText("Secret Underwriting Queue")).not.toBeInTheDocument();
  });

  it("renders protected content for an authorized underwriter", () => {
    renderWithProviders(
      <RoleGuard allowedRoles={["underwriter"]} portalTitle="Underwriter Workbench">
        <div>Secret Underwriting Queue</div>
      </RoleGuard>,
      { user: TEST_UNDERWRITER }
    );

    expect(screen.getByText("Secret Underwriting Queue")).toBeInTheDocument();
  });
});
