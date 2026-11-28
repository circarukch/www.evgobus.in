/**
 * Messaging providers. MSG91 is the default; anything with the same shape
 * (Gupshup, Twilio, AWS SNS/SES) can replace it by implementing Provider.
 */
export type Channel = "sms" | "whatsapp" | "email";

export type OutgoingMessage = {
  channel: Channel;
  /** 10-digit Indian mobile for sms/whatsapp, address for email. */
  to: string;
  /** Our internal template name, e.g. "ticket_confirmed". */
  template: string;
  /** Customer's language (en, te, hi); providers pick the matching template. */
  locale?: string;
  /** Values for the provider template, in order. */
  vars: Record<string, string>;
  /** Plain-text rendering, used for logs and the log-only provider. */
  text: string;
  subject?: string;
};

export interface Provider {
  name: string;
  /** Which channels are configured and can actually send. */
  channels(): Channel[];
  send(msg: OutgoingMessage): Promise<void>;
}

/** Writes messages to the server log instead of sending them. */
export const logProvider: Provider = {
  name: "log",
  channels: () => ["sms", "whatsapp", "email"],
  async send(msg) {
    console.info(`[notify:${msg.channel}] to=${msg.to} template=${msg.template}\n${msg.text}`);
  },
};
