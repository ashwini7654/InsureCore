import { Worker } from "bullmq";
import { NotificationSandboxAdapter } from "./modules/integrations/notification.adapter.js";
import { ObjectStorageSandboxAdapter } from "./modules/integrations/storage.adapter.js";
import {
  createRedisConnection,
  DOCUMENTS_QUEUE_NAME,
  NOTIFICATIONS_QUEUE_NAME,
  type DocumentJobPayload,
  type NotificationJobPayload,
} from "./modules/jobs/queue.js";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const storageBucket = process.env.STORAGE_BUCKET || "insurecore-claims-sandbox";
const storageSecret = process.env.STORAGE_SIGNING_SECRET || "dev-only-storage-signing-secret";

const storage = new ObjectStorageSandboxAdapter(storageBucket, storageSecret);
const notifications = new NotificationSandboxAdapter();
const connection = createRedisConnection(redisUrl);

const notificationWorker = new Worker<NotificationJobPayload>(
  NOTIFICATIONS_QUEUE_NAME,
  async (job) => {
    const record = notifications.sendNotification({
      channel: job.data.channel,
      recipient: job.data.recipient,
      template: job.data.template,
      entityId: job.data.entityId,
    });
    console.log(
      JSON.stringify({
        event: "notification_processed",
        jobId: job.id,
        maskedRecipient: record.maskedRecipient,
        template: record.template,
      })
    );
  },
  { connection }
);

const documentWorker = new Worker<DocumentJobPayload>(
  DOCUMENTS_QUEUE_NAME,
  async (job) => {
    const meta = storage.putObjectMetadata({
      objectKey: job.data.objectKey,
      mimeType: job.data.mimeType,
      sizeKb: 1,
    });
    console.log(
      JSON.stringify({
        event: "document_verified",
        jobId: job.id,
        objectKey: meta.objectKey,
        bucket: meta.bucket,
      })
    );
  },
  { connection }
);

notificationWorker.on("failed", (job, err) => {
  console.error(
    JSON.stringify({
      event: "notification_job_failed",
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      reason: err.message,
    })
  );
});

documentWorker.on("failed", (job, err) => {
  console.error(
    JSON.stringify({
      event: "document_job_failed",
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      reason: err.message,
    })
  );
});

console.log(`InsureCore BullMQ workers started (queues=${NOTIFICATIONS_QUEUE_NAME},${DOCUMENTS_QUEUE_NAME})`);

async function shutdown(signal: string) {
  console.log(`Worker received ${signal}. Closing BullMQ workers gracefully...`);
  await Promise.all([notificationWorker.close(), documentWorker.close()]);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
