import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config/env.js";
import type { InsuranceRepository } from "../repositories/store.js";
import type { PublicUser, UserRecord, UserRole } from "../types/domain.js";
import { AppError } from "../utils/errors.js";

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export class AuthService {
  constructor(
    private readonly repo: InsuranceRepository,
    private readonly config: AppConfig
  ) {}

  async signup(input: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<{ user: PublicUser; accessToken: string; refreshToken: string }> {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists.");
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user: UserRecord = {
      id: `usr-${crypto.randomUUID()}`,
      fullName: input.fullName,
      email: input.email.toLowerCase(),
      passwordHash,
      role: input.role,
      createdAt: new Date().toISOString(),
    };

    await this.repo.createUser(user);
    const tokens = await this.issueTokenPair(user);

    await this.repo.appendAuditLog({
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUserId: user.id,
      actorRole: user.role,
      action: "User signed up",
      entityType: "auth",
      entityId: user.id,
      outcome: "success",
    });

    return { user: toPublicUser(user), ...tokens };
  }

  async login(input: {
    email: string;
    password: string;
    role?: UserRole;
  }): Promise<{ user: PublicUser; accessToken: string; refreshToken: string }> {
    const user = await this.repo.findUserByEmail(input.email);
    if (!user) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    if (input.role && input.role !== user.role) {
      throw new AppError(
        403,
        "ROLE_MISMATCH",
        "Account role does not match the selected workspace role."
      );
    }

    const tokens = await this.issueTokenPair(user);
    return { user: toPublicUser(user), ...tokens };
  }

  async revokeRefreshToken(refreshToken?: string): Promise<void> {
    if (!refreshToken) return;
    try {
      const decoded = jwt.verify(refreshToken, this.config.jwtRefreshSecret) as {
        jti?: string;
      };
      if (decoded.jti) {
        await this.repo.revokeRefreshToken(decoded.jti);
      }
    } catch {
      // Ignore invalid refresh token during logout
    }
  }

  private async issueTokenPair(
    user: UserRecord
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenId = crypto.randomUUID();
    const accessToken = jwt.sign(
      { sub: user.id, role: user.role, type: "access" },
      this.config.jwtAccessSecret,
      { expiresIn: this.config.jwtAccessExpiresIn as jwt.SignOptions["expiresIn"] }
    );

    const refreshToken = jwt.sign(
      { sub: user.id, jti: tokenId, type: "refresh" },
      this.config.jwtRefreshSecret,
      { expiresIn: this.config.jwtRefreshExpiresIn as jwt.SignOptions["expiresIn"] }
    );

    await this.repo.saveRefreshToken({
      tokenId,
      userId: user.id,
      revoked: false,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    });

    return { accessToken, refreshToken };
  }
}
