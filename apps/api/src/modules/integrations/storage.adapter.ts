import crypto from "node:crypto";
import { AppError } from "../../utils/errors.js";

export interface StoredObjectMetadata {
  objectKey: string;
  bucket: string;
  mimeType: string;
  sizeKb: number;
  uploadedAt: string;
}

export class ObjectStorageSandboxAdapter {
  private readonly objects = new Map<string, StoredObjectMetadata>();

  constructor(
    private readonly bucket: string,
    private readonly signingSecret: string
  ) {}

  sanitizeObjectKey(rawKey: string): string {
    const trimmed = rawKey.trim();
    if (
      !trimmed ||
      trimmed.startsWith("/") ||
      trimmed.includes("..") ||
      trimmed.includes("\\") ||
      !/^[a-zA-Z0-9._\-/]+$/.test(trimmed)
    ) {
      throw new AppError(
        400,
        "INVALID_OBJECT_KEY",
        "Object key contains invalid or unsafe path characters."
      );
    }
    return trimmed;
  }

  putObjectMetadata(params: {
    objectKey: string;
    mimeType: string;
    sizeKb: number;
  }): StoredObjectMetadata {
    const safeKey = this.sanitizeObjectKey(params.objectKey);
    const meta: StoredObjectMetadata = {
      objectKey: safeKey,
      bucket: this.bucket,
      mimeType: params.mimeType,
      sizeKb: params.sizeKb,
      uploadedAt: new Date().toISOString(),
    };
    this.objects.set(safeKey, meta);
    return meta;
  }

  createSignedUrl(objectKey: string, ttlSeconds = 300): {
    url: string;
    token: string;
    expiresAt: number;
  } {
    const safeKey = this.sanitizeObjectKey(objectKey);
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${this.bucket}:${safeKey}:${expiresAt}`;
    const sig = crypto
      .createHmac("sha256", this.signingSecret)
      .update(payload)
      .digest("hex");
    const token = Buffer.from(`${expiresAt}.${sig}`).toString("base64url");
    return {
      url: `/api/v1/integrations/storage/${encodeURIComponent(safeKey)}?token=${token}`,
      token,
      expiresAt,
    };
  }

  verifySignedToken(objectKey: string, token: string, nowSeconds?: number): boolean {
    const safeKey = this.sanitizeObjectKey(objectKey);
    let decoded = "";
    try {
      decoded = Buffer.from(token, "base64url").toString("utf8");
    } catch {
      return false;
    }

    const [expStr, providedSig] = decoded.split(".");
    const expiresAt = Number(expStr);
    if (!expStr || !providedSig || Number.isNaN(expiresAt)) {
      return false;
    }

    const now = nowSeconds ?? Math.floor(Date.now() / 1000);
    if (expiresAt < now) {
      return false;
    }

    const payload = `${this.bucket}:${safeKey}:${expiresAt}`;
    const expectedSig = crypto
      .createHmac("sha256", this.signingSecret)
      .update(payload)
      .digest("hex");

    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  getStats() {
    return {
      mode: "sandbox" as const,
      bucket: this.bucket,
      storedObjects: this.objects.size,
    };
  }
}
