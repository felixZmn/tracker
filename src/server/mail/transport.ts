import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

export type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type SendMailResult = {
  status: "sent" | "logged" | "failed";
  error?: string;
};

export type MailTransport = {
  sendMail(input: SendMailInput): Promise<SendMailResult>;
};

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_URL?.trim() || process.env.SMTP_HOST?.trim());
}

function createSmtpTransporter(): Transporter {
  const url = process.env.SMTP_URL?.trim();
  if (url) {
    return nodemailer.createTransport(url);
  }

  const host = process.env.SMTP_HOST!.trim();
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user ? { user, pass } : undefined,
  });
}

let cachedTransporter: Transporter | null | undefined;

function getTransporter(): Transporter {
  if (cachedTransporter === undefined) {
    cachedTransporter = createSmtpTransporter();
  }
  return cachedTransporter!;
}

/** Reset cached transporter (for tests). */
export function resetMailTransportCache(): void {
  cachedTransporter = undefined;
}

export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  if (!smtpConfigured()) {
    console.info("[mail] delivery logged (SMTP not configured)", {
      to: input.to,
      subject: input.subject,
      textLength: input.text.length,
      hasHtml: Boolean(input.html),
    });
    return { status: "logged" };
  }

  try {
    const from = process.env.SMTP_FROM?.trim() ?? "noreply@tracker.local";
    await getTransporter().sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return { status: "sent" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "send failed";
    console.error("[mail] delivery failed", { to: input.to, subject: input.subject, error: message });
    return { status: "failed", error: message };
  }
}
