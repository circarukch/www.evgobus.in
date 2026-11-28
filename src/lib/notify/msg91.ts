import type { Channel, OutgoingMessage, Provider } from "./provider";

/**
 * MSG91 (https://msg91.com) for SMS, WhatsApp and email.
 *
 * Setup, all in the MSG91 dashboard:
 * - SMS: register DLT templates, create a Flow per template, and put each
 *   flow's template ID in MSG91_SMS_TEMPLATE_<NAME>. Variables are sent as
 *   var1, var2, ... in the order listed in notify/index.ts.
 * - WhatsApp: connect a WhatsApp Business number (MSG91_WHATSAPP_NUMBER) and
 *   get Meta-approved templates named like ours (e.g. ticket_confirmed) with
 *   body variables in the same order.
 * - Email: verify a sending domain (MSG91_EMAIL_DOMAIN, MSG91_EMAIL_FROM) and
 *   create templates; IDs go in MSG91_EMAIL_TEMPLATE_<NAME>.
 *
 * Languages: for Telugu or Hindi, add the same template in that language and
 * set e.g. MSG91_SMS_TEMPLATE_TICKET_CONFIRMED_TE; without it the default
 * (English) template is used. WhatsApp templates are looked up by name and
 * language code (en, te, hi).
 *
 * Request shapes follow MSG91's v5 API docs; re-check them against the
 * dashboard's API samples when the account is created.
 */
const env = (k: string) => process.env[k]?.trim() || undefined;
/** Language-specific template (e.g. ..._TICKET_CONFIRMED_TE) when set, else the default one. */
const templateEnv = (prefix: string, template: string, locale = "en") =>
  (locale !== "en" ? env(`${prefix}_${template.toUpperCase()}_${locale.toUpperCase()}`) : undefined) ??
  env(`${prefix}_${template.toUpperCase()}`);

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { authkey: env("MSG91_AUTH_KEY")!, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`MSG91 ${res.status}: ${text.slice(0, 300)}`);
  try {
    const json = JSON.parse(text);
    if (json?.type === "error") throw new Error(`MSG91 error: ${json.message ?? text.slice(0, 300)}`);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("MSG91")) throw e;
  }
}

function orderedVars(vars: Record<string, string>) {
  return Object.values(vars);
}

export const msg91Provider: Provider = {
  name: "msg91",
  channels() {
    if (!env("MSG91_AUTH_KEY")) return [];
    const list: Channel[] = ["sms"];
    if (env("MSG91_WHATSAPP_NUMBER")) list.push("whatsapp");
    if (env("MSG91_EMAIL_DOMAIN") && env("MSG91_EMAIL_FROM")) list.push("email");
    return list;
  },

  async send(msg: OutgoingMessage) {
    const values = orderedVars(msg.vars);

    if (msg.channel === "sms") {
      const templateId = templateEnv("MSG91_SMS_TEMPLATE", msg.template, msg.locale);
      if (!templateId) throw new Error(`No MSG91 SMS template configured for ${msg.template}`);
      const recipient: Record<string, string> = { mobiles: `91${msg.to}` };
      values.forEach((v, i) => (recipient[`var${i + 1}`] = v));
      await post("https://control.msg91.com/api/v5/flow", {
        template_id: templateId,
        short_url: "0",
        recipients: [recipient],
      });
      return;
    }

    if (msg.channel === "whatsapp") {
      const components: Record<string, { type: string; value: string }> = {};
      values.forEach((v, i) => (components[`body_${i + 1}`] = { type: "text", value: v }));
      await post("https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/", {
        integrated_number: env("MSG91_WHATSAPP_NUMBER"),
        content_type: "template",
        payload: {
          messaging_product: "whatsapp",
          type: "template",
          template: {
            name: msg.template,
            language: { code: msg.locale ?? "en", policy: "deterministic" },
            to_and_components: [{ to: [`91${msg.to}`], components }],
          },
        },
      });
      return;
    }

    const templateId = templateEnv("MSG91_EMAIL_TEMPLATE", msg.template, msg.locale);
    if (!templateId) throw new Error(`No MSG91 email template configured for ${msg.template}`);
    await post("https://control.msg91.com/api/v5/email/send", {
      recipients: [{ to: [{ email: msg.to }], variables: msg.vars }],
      from: { email: env("MSG91_EMAIL_FROM"), name: "EVGO Bus" },
      domain: env("MSG91_EMAIL_DOMAIN"),
      template_id: templateId,
    });
  },
};
