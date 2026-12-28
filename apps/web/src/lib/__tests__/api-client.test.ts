import { afterEach, describe, expect, it, vi } from "vitest";
import { insuranceApi } from "@/lib/api-client";
import type { AuthUser } from "@/types/insurance";

const TEST_FINANCE_OFFICER: AuthUser = {
  id: "usr-fo-1",
  fullName: "Elena Rostova",
  email: "e.rostova@insurecore.example",
  role: "finance_officer",
};

describe("insuranceApi live backend envelope integration", () => {
  const originalUseApi = process.env.NEXT_PUBLIC_USE_API;

  afterEach(() => {
    process.env.NEXT_PUBLIC_USE_API = originalUseApi;
    vi.restoreAllMocks();
  });

  it("unwraps { success, data } envelope and sends credentials: include on listQuotes", async () => {
    process.env.NEXT_PUBLIC_USE_API = "true";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          requestId: "req-1",
          data: [{ id: "qt-live-1", quoteNumber: "Q-LIVE-1" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const quotes = await insuranceApi.listQuotes();
    expect(quotes).toHaveLength(1);
    expect(quotes[0]?.quoteNumber).toBe("Q-LIVE-1");
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/quotes"),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("forwards Idempotency-Key header when settling a claim via API", async () => {
    process.env.NEXT_PUBLIC_USE_API = "true";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { id: "stl-1" } }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { id: "clm-1", status: "settled" } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    const settled = await insuranceApi.markClaimSettled(
      "clm-1",
      TEST_FINANCE_OFFICER
    );
    expect(settled.status).toBe("settled");
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/settlements"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Idempotency-Key": "web-stl-clm-1",
        }),
      })
    );
  });
});
