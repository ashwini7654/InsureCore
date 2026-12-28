import React from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { Providers } from "@/components/Providers";
import type { AuthUser } from "@/types/insurance";

export function renderWithProviders(
  ui: React.ReactElement,
  options?: { user?: AuthUser | null } & Omit<RenderOptions, "wrapper">
) {
  const { user = null, ...renderOptions } = options ?? {};
  return render(ui, {
    wrapper: ({ children }) => <Providers initialUser={user}>{children}</Providers>,
    ...renderOptions,
  });
}
