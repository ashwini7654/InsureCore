import { Queue, type ConnectionOptions } from "bullmq";
import { Redis } from "ioredis";

export const NOTIFICATIONS_QUEUE_NAME = "insurecore-notifications";
export const DOCUMENTS_QUEUE_NAME = "insurecore-documents";

export interface NotificationJobPayload {
  channel: "email" | "sms";
  recipient: string;
  template: string;
  entityId: string;
  idempotencyKey: string;
}

export interface DocumentJobPayload {
  claimId: string;
  evidenceId: string;
  objectKey: string;
  mimeType: string;
}

export function createRedisConnection(redisUrl: string): ConnectionOptions {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  }) as unknown as ConnectionOptions;
}

export class JobDispatcher {
  private readonly notifQueue?: Queue<NotificationJobPayload>;
  private readonly docQueue?: Queue<DocumentJobPayload>;
  private readonly inMemoryLog: Array<{ queue: string; jobId: string; payload: unknown }> = [];

  constructor(redisUrl?: string) {
    if (redisUrl) {
      const connection = createRedisConnection(redisUrl);
      this.notifQueue = new Queue<NotificationJobPayload>(NOTIFICATIONS_QUEUE_NAME, {
        connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: 100,
          removeOnFail: false,
        },
      });
      this.docQueue = new Queue<DocumentJobPayload>(DOCUMENTS_QUEUE_NAME, {
        connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: 100,
          removeOnFail: false,
        },
      });
    }
  }

  async enqueueNotification(payload: NotificationJobPayload): Promise<string> {
    const jobId = `ntf-${payload.idempotencyKey}`;
    if (this.notifQueue) {
      await this.notifQueue.add("send-notification", payload, { jobId });
      return jobId;
    }
    this.inMemoryLog.push({ queue: NOTIFICATIONS_QUEUE_NAME, jobId, payload });
    return jobId;
  }

  async enqueueDocumentScan(payload: DocumentJobPayload): Promise<string> {
    const jobId = `doc-${payload.evidenceId}`;
    if (this.docQueue) {
      await this.docQueue.add("verify-document", payload, { jobId });
      return jobId;
    }
    this.inMemoryLog.push({ queue: DOCUMENTS_QUEUE_NAME, jobId, payload });
    return jobId;
  }

  getInMemoryJobs() {
    return [...this.inMemoryLog];
  }

  async close(): Promise<void> {
    await Promise.all([this.notifQueue?.close(), this.docQueue?.close()]);
  }
}
