import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { loadConfig, type AppConfig } from "./config/env.js";
import { createPgPool, verifyDatabaseConnection, type DbPoolLike } from "./db/pool.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { MetricsRegistry } from "./utils/metrics.js";
import { PostgresInsuranceRepository } from "./repositories/postgres.repository.js";
import {
  InMemoryInsuranceRepository,
  type InsuranceRepository,
} from "./repositories/store.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createInsuranceRouter } from "./routes/insurance.routes.js";
import { createIntegrationsRouter } from "./routes/integrations.routes.js";
import { IdentityVerificationMockAdapter } from "./modules/integrations/identity.adapter.js";
import { NotificationSandboxAdapter } from "./modules/integrations/notification.adapter.js";
import { PaymentSandboxAdapter } from "./modules/integrations/payment.adapter.js";
import { PythonEngineClient } from "./modules/integrations/engine.client.js";
import { ObjectStorageSandboxAdapter } from "./modules/integrations/storage.adapter.js";
import { WebhookService } from "./modules/integrations/webhook.service.js";
import { JobDispatcher } from "./modules/jobs/queue.js";
import { AuthService } from "./services/auth.service.js";
import { ClaimService } from "./services/claim.service.js";
import { PolicyService } from "./services/policy.service.js";
import { QuoteService } from "./services/quote.service.js";

export function createApp(options?: {
  config?: AppConfig;
  repo?: InsuranceRepository;
  dbPool?: DbPoolLike;
  engineClient?: PythonEngineClient;
  jobDispatcher?: JobDispatcher;
}) {
  const config = options?.config ?? loadConfig();
  const dbPool =
    options?.dbPool ?? (config.databaseUrl ? createPgPool(config.databaseUrl) : undefined);
  const repo =
    options?.repo ??
    (dbPool ? new PostgresInsuranceRepository(dbPool) : new InMemoryInsuranceRepository());

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );
  const metrics = new MetricsRegistry();
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(requestIdMiddleware);
  app.use(metrics.middleware());

  app.get("/metrics", (_req, res) => {
    res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    res.status(200).send(metrics.renderPrometheus());
  });

  // Root & Health / Readiness Probes
  app.get("/", (req, res) => {
    res.status(200).json({
      service: "insurecore-api",
      status: "ok",
      health: "/health",
      ready: "/ready",
      metrics: "/metrics",
      apiBase: "/api/v1",
      requestId: req.requestId,
    });
  });

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      service: "insurecore-api",
      requestId: req.requestId,
    });
  });

  app.get("/ready", async (req, res) => {
    if (dbPool) {
      const ok = await verifyDatabaseConnection(dbPool);
      if (!ok) {
        res.status(503).json({
          status: "unavailable",
          service: "insurecore-api",
          database: "disconnected",
          requestId: req.requestId,
        });
        return;
      }
    }

    res.status(200).json({
      status: "ready",
      service: "insurecore-api",
      database: dbPool ? "connected" : "in-memory",
      requestId: req.requestId,
    });
  });

  const engineClient =
    options?.engineClient ??
    (config.pythonEngineUrl ? new PythonEngineClient(config.pythonEngineUrl) : undefined);
  const jobDispatcher =
    options?.jobDispatcher ?? new JobDispatcher(config.redisUrl);

  const authService = new AuthService(repo, config);
  const quoteService = new QuoteService(repo, engineClient);
  const policyService = new PolicyService(repo);
  const claimService = new ClaimService(repo);
  const { requireAuth, requireRole } = createAuthMiddleware(config, repo);

  const webhookService = new WebhookService(config.webhookSecret);
  const paymentAdapter = new PaymentSandboxAdapter();
  const storageAdapter = new ObjectStorageSandboxAdapter(
    config.storageBucket,
    config.storageSigningSecret
  );
  const identityAdapter = new IdentityVerificationMockAdapter();
  const notificationAdapter = new NotificationSandboxAdapter();

  app.use("/api/v1/auth", createAuthRouter(authService, requireAuth, config));
  app.use(
    "/api/v1",
    createIntegrationsRouter({
      webhookService,
      paymentAdapter,
      storageAdapter,
      identityAdapter,
      notificationAdapter,
      requireAuth,
      requireRole,
    })
  );
  app.use(
    "/api/v1",
    createInsuranceRouter({
      quoteService,
      policyService,
      claimService,
      listAuditLogs: () => repo.listAuditLogs(),
      requireAuth,
      requireRole,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, repo, config, jobDispatcher };
}
