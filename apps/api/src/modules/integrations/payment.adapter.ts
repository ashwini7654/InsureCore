import crypto from "node:crypto";
import { AppError } from "../../utils/errors.js";

export interface PaymentPayoutRequest {
  claimId: string;
  amount: number;
  currency?: string;
  idempotencyKey: string;
}

export interface PaymentPayoutResult {
  transactionId: string;
  claimId: string;
  amount: number;
  currency: string;
  status: "paid" | "queued";
  idempotencyKey: string;
  attempts: number;
  mode: "sandbox";
}

export type PaymentGatewayExecutor = (
  req: PaymentPayoutRequest,
  attempt: number
) => Promise<{ transactionId: string; status: "paid" | "queued" }>;

export class TransientGatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransientGatewayError";
  }
}

export class PaymentSandboxAdapter {
  private readonly records = new Map<string, PaymentPayoutResult>();
  private readonly executor: PaymentGatewayExecutor;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;

  constructor(options?: {
    executor?: PaymentGatewayExecutor;
    timeoutMs?: number;
    maxRetries?: number;
    baseBackoffMs?: number;
  }) {
    this.timeoutMs = options?.timeoutMs ?? 2000;
    this.maxRetries = options?.maxRetries ?? 2;
    this.baseBackoffMs = options?.baseBackoffMs ?? 15;
    this.executor =
      options?.executor ??
      (async () => ({
        transactionId: `pay-sbx-${crypto.randomUUID()}`,
        status: "paid",
      }));
  }

  async initiatePayout(req: PaymentPayoutRequest): Promise<PaymentPayoutResult> {
    if (!req.idempotencyKey || req.idempotencyKey.trim().length === 0) {
      throw new AppError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "Payment initiation requires an idempotencyKey before retries are permitted."
      );
    }

    const existing = this.records.get(req.idempotencyKey);
    if (existing) {
      return existing;
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxRetries + 1; attempt++) {
      try {
        const res = await this.withTimeout(
          this.executor(req, attempt),
          this.timeoutMs
        );
        const result: PaymentPayoutResult = {
          transactionId: res.transactionId,
          claimId: req.claimId,
          amount: req.amount,
          currency: req.currency ?? "USD",
          status: res.status,
          idempotencyKey: req.idempotencyKey,
          attempts: attempt,
          mode: "sandbox",
        };
        this.records.set(req.idempotencyKey, result);
        return result;
      } catch (err) {
        lastError = err;
        const isTransient = err instanceof TransientGatewayError;
        if (!isTransient || attempt > this.maxRetries) {
          break;
        }
        const delayMs = this.baseBackoffMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    throw new AppError(
      502,
      "PAYMENT_SANDBOX_UNAVAILABLE",
      lastError instanceof Error
        ? "Payment sandbox temporarily unavailable after bounded retries."
        : "Payment sandbox error."
    );
  }

  getStats() {
    return {
      mode: "sandbox" as const,
      processedCount: this.records.size,
    };
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new TransientGatewayError("Payment gateway timeout")),
            ms
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
