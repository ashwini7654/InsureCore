import type { Request, Response } from "express";
import { redactSensitiveFields } from "./security.js";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function sendSuccess<T>(
  res: Response,
  req: Request,
  statusCode: number,
  data: T,
  meta?: PaginationMeta
): void {
  res.status(statusCode).json({
    success: true,
    requestId: req.requestId,
    data: redactSensitiveFields(data),
    ...(meta ? { meta } : {}),
  });
}

export function paginate<T>(
  items: T[],
  page = 1,
  limit = 20
): { items: T[]; meta: PaginationMeta } {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const start = (safePage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}
