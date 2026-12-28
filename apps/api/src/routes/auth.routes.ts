import { Router } from "express";
import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env.js";
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from "../middleware/auth.js";
import type { AuthService } from "../services/auth.service.js";
import { sendSuccess } from "../utils/response.js";
import { loginSchema, signupSchema } from "../validators/schemas.js";

export function createAuthRouter(
  authService: AuthService,
  requireAuth: RequestHandler,
  config: AppConfig
): Router {
  const router = Router();
  const isProd = config.nodeEnv === "production";

  const setAuthCookies = (
    res: Parameters<typeof sendSuccess>[0],
    accessToken: string,
    refreshToken: string
  ) => {
    res.cookie(ACCESS_COOKIE_NAME, accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      maxAge: 15 * 60 * 1000,
      path: "/",
    });
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/api/v1/auth",
    });
  };

  router.post("/signup", async (req, res, next) => {
    try {
      const parsed = signupSchema.parse(req.body);
      const result = await authService.signup(parsed);
      setAuthCookies(res, result.accessToken, result.refreshToken);
      sendSuccess(res, req, 201, { user: result.user });
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", async (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const result = await authService.login(parsed);
      setAuthCookies(res, result.accessToken, result.refreshToken);
      sendSuccess(res, req, 200, { user: result.user });
    } catch (err) {
      next(err);
    }
  });

  router.post("/logout", async (req, res, next) => {
    try {
      const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await authService.revokeRefreshToken(refreshToken);
      res.clearCookie(ACCESS_COOKIE_NAME, { path: "/" });
      res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
      sendSuccess(res, req, 200, { loggedOut: true });
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", requireAuth, (req, res) => {
    sendSuccess(res, req, 200, { user: req.authUser });
  });

  return router;
}
