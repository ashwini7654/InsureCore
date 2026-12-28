import crypto from "node:crypto";
import { AppError } from "../../utils/errors.js";

export interface WebhookEventPayload {
  eventId: string;
  eventType: string;
  entityId: string;
  status: string;
}

export class WebhookService {
  private readonly processedEvents = new Map<string, { processedAt: string; eventType: string }>();

  constructor(
    private readonly secret: string,
    private readonly toleranceSeconds = 300
  ) {}

  verifySignature(params: {
    signatureHeader: string | undefined;
    rawBody: string;
    nowSeconds?: number;
  }): void {
    const { signatureHeader, rawBody, nowSeconds } = params;
    if (!signatureHeader || signatureHeader.trim().length === 0) {
      throw new AppError(401, "WEBHOOK_SIGNATURE_MISSING", "Missing webhook signature header.");
    }

    const parts = new Map<string, string>();
    for (const segment of signatureHeader.split(",")) {
      const [k, v] = segment.split("=");
      if (k && v) {
        parts.set(k.trim(), v.trim());
      }
    }

    const timestampStr = parts.get("t");
    const providedHex = parts.get("v1");
    if (!timestampStr || !providedHex) {
      throw new AppError(401, "WEBHOOK_SIGNATURE_INVALID", "Malformed webhook signature header.");
    }

    const timestamp = Number(timestampStr);
    const now = nowSeconds ?? Math.floor(Date.now() / 1000);
    if (Number.isNaN(timestamp) || Math.abs(now - timestamp) > this.toleranceSeconds) {
      throw new AppError(401, "WEBHOOK_SIGNATURE_EXPIRED", "Webhook signature timestamp is expired.");
    }

    const expectedHex = crypto
      .createHmac("sha256", this.secret)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");

    const providedBuf = Buffer.from(providedHex, "hex");
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (
      providedBuf.length === 0 ||
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new AppError(401, "WEBHOOK_SIGNATURE_INVALID", "Webhook signature verification failed.");
    }
  }

  processIdempotentEvent(payload: WebhookEventPayload): {
    processed: boolean;
    duplicate: boolean;
    eventId: string;
  } {
    if (this.processedEvents.has(payload.eventId)) {
      return {
        processed: false,
        duplicate: true,
        eventId: payload.eventId,
      };
    }

    this.processedEvents.set(payload.eventId, {
      processedAt: new Date().toISOString(),
      eventType: payload.eventType,
    });

    return {
      processed: true,
      duplicate: false,
      eventId: payload.eventId,
    };
  }

  getProcessedCount(): number {
    return this.processedEvents.size;
  }
}

export function signWebhookPayload(
  secret: string,
  rawBody: string,
  timestampSeconds?: number
): string {
  const ts = timestampSeconds ?? Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${rawBody}`)
    .digest("hex");
  return `t=${ts},v1=${sig}`;
}
