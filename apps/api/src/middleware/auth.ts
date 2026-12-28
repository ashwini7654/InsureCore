import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config/env.js";
import type { InsuranceRepository } from "../repositories/store.js";
import type { UserRole } from "../types/domain.js";
import { AppError } from "../utils/errors.js";
import { recordSecurityAudit } from "../utils/security.js";

export const ACCESS_COOKIE_NAME = "insurecore_access_token";
export const REFRESH_COOKIE_NAME = "insurecore_refresh_token";

export interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  type: "access";
}

export function createAuthMiddleware(config: AppConfig, repo: InsuranceRepository) {
  const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
      const authHeader = req.header("authorization");
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : undefined;

      const token = cookieToken || bearerToken;
      if (!token) {
        await recordSecurityAudit(repo, {
          actorUserId: "anonymous",
          actorRole: "anonymous",
          action: `Unauthenticated access attempt to ${req.method} ${req.originalUrl}`,
          entityType: "auth",
          entityId: req.path,
          outcome: "denied",
          requestId: req.requestId,
        }).catch(() => {});
        return next(new AppError(401, "UNAUTHORIZED", "Authentication is required."));
      }

      const decoded = jwt.verify(token, config.jwtAccessSecret) as JwtAccessPayload;
      if (decoded.type !== "access" || !decoded.sub) {
        return next(new AppError(401, "UNAUTHORIZED", "Invalid authentication token."));
      }

      const user = await repo.findUserById(decoded.sub);
      if (!user) {
        return next(new AppError(401, "UNAUTHORIZED", "Account session is no longer valid."));
      }

      req.authUser = {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      };
      return next();
    } catch {
      return next(new AppError(401, "UNAUTHORIZED", "Authentication token is invalid or expired."));
    }
  };

  const requireRole =
    (...allowedRoles: UserRole[]) =>
    async (req: Request, _res: Response, next: NextFunction) => {
      if (!req.authUser) {
        return next(new AppError(401, "UNAUTHORIZED", "Authentication is required."));
      }
      if (!allowedRoles.includes(req.authUser.role)) {
        await recordSecurityAudit(repo, {
          actorUserId: req.authUser.id,
          actorRole: req.authUser.role,
          action: `Role denied for ${req.method} ${req.originalUrl}`,
          entityType: "auth",
          entityId: req.path,
          outcome: "denied",
          requestId: req.requestId,
        }).catch(() => {});
        return next(
          new AppError(
            403,
            "FORBIDDEN",
            "You do not have permission to perform this action."
          )
        );
      }
      return next();
    };

  return { requireAuth, requireRole };
}
