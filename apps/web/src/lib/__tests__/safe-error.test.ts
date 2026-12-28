import { describe, expect, it } from "vitest";
import { formatSafeError } from "@/lib/safe-error";

describe("formatSafeError", () => {
  it("preserves safe user-facing messages", () => {
    expect(
      formatSafeError(new Error("Invalid email or password. Please check your credentials."))
    ).toBe("Invalid email or password. Please check your credentials.");
  });

  it("redacts stack traces, file paths, and database/secret details", () => {
    const unsafe = new Error(
      "Postgres connection failed at Object.<anonymous> (E:\\Assesment\\12_InsureCore\\server.ts:42:10)"
    );
    expect(formatSafeError(unsafe)).toBe(
      "Unable to complete your request. Please try again."
    );
  });
});
