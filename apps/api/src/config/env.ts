export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigin: string;
  databaseUrl?: string;
  redisUrl?: string;
  pythonEngineUrl?: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  webhookSecret: string;
  storageBucket: string;
  storageSigningSecret: string;
  paymentSandboxUrl: string;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV || "development";
  return {
    port: Number(process.env.PORT || 4000),
    nodeEnv,
    corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
    databaseUrl: process.env.DATABASE_URL || undefined,
    redisUrl: process.env.REDIS_URL || undefined,
    pythonEngineUrl: process.env.PYTHON_ENGINE_URL || undefined,
    jwtAccessSecret:
      process.env.JWT_ACCESS_SECRET || "dev-only-insurecore-access-key-change-me",
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET || "dev-only-insurecore-refresh-key-change-me",
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
    webhookSecret:
      process.env.WEBHOOK_SECRET || "dev-only-insurecore-webhook-secret-change-me",
    storageBucket: process.env.STORAGE_BUCKET || "insurecore-claims-sandbox",
    storageSigningSecret:
      process.env.STORAGE_SIGNING_SECRET || "dev-only-storage-signing-secret",
    paymentSandboxUrl:
      process.env.PAYMENT_SANDBOX_URL || "https://sandbox-payments.insurecore.invalid",
  };
}
