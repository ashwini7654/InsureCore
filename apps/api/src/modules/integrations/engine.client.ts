import type { PremiumBreakdown } from "../../types/domain.js";
import { AppError } from "../../utils/errors.js";

export interface EngineQuoteRequest {
  product_code: string;
  coverage_amount: number;
  deductible: number;
  risk_region: "low" | "moderate" | "elevated";
  profile_tier?: "standard" | "preferred" | "high_risk";
}

export interface EngineQuoteResult {
  ruleVersion: string;
  breakdown: PremiumBreakdown;
}

export class PythonEngineClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 2000,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async rateQuote(input: EngineQuoteRequest): Promise<EngineQuoteResult> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/v1/rating/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new AppError(
        502,
        "RATING_ENGINE_UNAVAILABLE",
        "Rating engine service is temporarily unavailable."
      );
    }

    if (!response.ok) {
      let detail = "Rating engine rejected quote parameters.";
      try {
        const errBody = (await response.json()) as { detail?: string };
        if (errBody?.detail && typeof errBody.detail === "string") {
          detail = errBody.detail;
        }
      } catch {
        // Ignore unparseable body
      }
      throw new AppError(response.status === 400 || response.status === 422 ? 400 : 502, "RATING_ENGINE_ERROR", detail);
    }

    const payload = (await response.json()) as {
      rule_version: string;
      base_premium: string;
      risk_adjustment: string;
      deductible_discount: string;
      taxes_and_fees: string;
      total_annual_premium: string;
      monthly_installment: string;
    };

    return {
      ruleVersion: payload.rule_version,
      breakdown: {
        basePremium: Number(payload.base_premium),
        riskAdjustment: Number(payload.risk_adjustment),
        deductibleCredit: Number(payload.deductible_discount),
        taxesAndFees: Number(payload.taxes_and_fees),
        totalAnnualPremium: Number(payload.total_annual_premium),
        monthlyInstallment: Number(payload.monthly_installment),
      },
    };
  }
}
