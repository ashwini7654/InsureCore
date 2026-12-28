import crypto from "node:crypto";

export interface NotificationRecord {
  id: string;
  channel: "email" | "sms";
  maskedRecipient: string;
  template: string;
  entityId: string;
  queuedAt: string;
  mode: "sandbox";
}

function maskRecipient(recipient: string): string {
  const trimmed = recipient.trim();
  if (trimmed.includes("@")) {
    const [local, domain] = trimmed.split("@");
    const prefix = local.slice(0, 1);
    return `${prefix}***@${domain}`;
  }
  if (trimmed.length >= 4) {
    return `***${trimmed.slice(-4)}`;
  }
  return "***";
}

export class NotificationSandboxAdapter {
  private readonly deliveries: NotificationRecord[] = [];

  sendNotification(params: {
    channel: "email" | "sms";
    recipient: string;
    template: string;
    entityId: string;
  }): NotificationRecord {
    const record: NotificationRecord = {
      id: `ntf-sbx-${crypto.randomUUID()}`,
      channel: params.channel,
      maskedRecipient: maskRecipient(params.recipient),
      template: params.template,
      entityId: params.entityId,
      queuedAt: new Date().toISOString(),
      mode: "sandbox",
    };
    this.deliveries.push(record);
    return record;
  }

  listDeliveries(): NotificationRecord[] {
    return [...this.deliveries];
  }

  getStats() {
    return {
      mode: "sandbox" as const,
      queuedCount: this.deliveries.length,
    };
  }
}
