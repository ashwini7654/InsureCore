import { NotificationSandboxAdapter } from "./modules/integrations/notification.adapter.js";
import { ObjectStorageSandboxAdapter } from "./modules/integrations/storage.adapter.js";

const storageBucket = process.env.STORAGE_BUCKET || "insurecore-claims-sandbox";
const storageSecret = process.env.STORAGE_SIGNING_SECRET || "dev-only-storage-signing-secret";
const pollIntervalMs = Number(process.env.WORKER_POLL_INTERVAL_MS || 15000);

const storage = new ObjectStorageSandboxAdapter(storageBucket, storageSecret);
const notifications = new NotificationSandboxAdapter();

let running = true;

console.log(
  `InsureCore worker started (bucket=${storage.getStats().bucket}, intervalMs=${pollIntervalMs})`
);

const timer = setInterval(() => {
  if (!running) return;
  console.log(
    JSON.stringify({
      event: "worker_heartbeat",
      timestamp: new Date().toISOString(),
      queuedNotifications: notifications.getStats().queuedCount,
    })
  );
}, pollIntervalMs);

function shutdown(signal: string) {
  console.log(`Worker received ${signal}. Shutting down gracefully...`);
  running = false;
  clearInterval(timer);
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
