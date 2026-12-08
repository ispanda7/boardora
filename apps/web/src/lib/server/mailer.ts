/**
 * Provider-agnostic mailer. SMTP driver for local Mailpit (no auth / no TLS);
 * `log` driver when SMTP_HOST is unset. Never log message bodies that may
 * contain tokens when NODE_ENV === "production".
 */
import nodemailer from "nodemailer";

export type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type Mailer = {
  sendMail(input: SendMailInput): Promise<void>;
};

function isProd(): boolean {
  return process.env.NODE_ENV === "production";
}

function logDriver(): Mailer {
  return {
    async sendMail(input) {
      if (isProd()) {
        console.info("[mailer:log]", { to: input.to, subject: input.subject });
      } else {
        console.info("[mailer:log]", {
          to: input.to,
          subject: input.subject,
          text: input.text.slice(0, 500),
        });
      }
    },
  };
}

function smtpDriver(host: string, port: number): Mailer {
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: false,
    tls: { rejectUnauthorized: false },
    auth: undefined,
  });
  return {
    async sendMail(input) {
      await transport.sendMail({
        from: process.env.SMTP_FROM || "Boardora <noreply@boardora.local>",
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      if (!isProd()) {
        console.info("[mailer:smtp]", { to: input.to, subject: input.subject });
      }
    },
  };
}

let cached: Mailer | null = null;

export function getMailer(): Mailer {
  if (cached) return cached;
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    cached = logDriver();
    return cached;
  }
  const port = Number(process.env.SMTP_PORT || 1025);
  cached = smtpDriver(host, port);
  return cached;
}

/** Test helper — reset cached driver. */
export function _resetMailerForTests(): void {
  cached = null;
}

export type MailLocale = "en" | "th";

export function inviteEmail(
  locale: MailLocale,
  opts: { workspaceName: string; inviter: string; role: string; joinUrl: string; message?: string | null },
): Omit<SendMailInput, "to"> {
  const roleLabel = opts.role;
  if (locale === "th") {
    const msg = opts.message?.trim()
      ? `\n\nข้อความจากผู้เชิญ:\n${opts.message.trim()}\n`
      : "";
    return {
      subject: `เชิญเข้าร่วม ${opts.workspaceName} บน Boardora`,
      text: `${opts.inviter} เชิญคุณเข้าร่วมเวิร์กสเปซ “${opts.workspaceName}” ในบทบาท ${roleLabel}.${msg}\n\nเปิดลิงก์นี้เพื่อเข้าร่วม:\n${opts.joinUrl}\n\nลิงก์หมดอายุใน 7 วัน.`,
      html: `<p><strong>${escapeHtml(opts.inviter)}</strong> เชิญคุณเข้าร่วมเวิร์กสเปซ “${escapeHtml(opts.workspaceName)}” ในบทบาท <em>${escapeHtml(roleLabel)}</em>.</p>${
        opts.message?.trim()
          ? `<blockquote>${escapeHtml(opts.message.trim())}</blockquote>`
          : ""
      }<p><a href="${escapeAttr(opts.joinUrl)}">เข้าร่วมเวิร์กสเปซ</a></p><p style="color:#666;font-size:13px">ลิงก์หมดอายุใน 7 วัน</p>`,
    };
  }
  const msg = opts.message?.trim() ? `\n\nMessage from inviter:\n${opts.message.trim()}\n` : "";
  return {
    subject: `You're invited to ${opts.workspaceName} on Boardora`,
    text: `${opts.inviter} invited you to join “${opts.workspaceName}” as ${roleLabel}.${msg}\n\nOpen this link to join:\n${opts.joinUrl}\n\nThis link expires in 7 days.`,
    html: `<p><strong>${escapeHtml(opts.inviter)}</strong> invited you to join “${escapeHtml(opts.workspaceName)}” as <em>${escapeHtml(roleLabel)}</em>.</p>${
      opts.message?.trim() ? `<blockquote>${escapeHtml(opts.message.trim())}</blockquote>` : ""
    }<p><a href="${escapeAttr(opts.joinUrl)}">Join workspace</a></p><p style="color:#666;font-size:13px">This link expires in 7 days.</p>`,
  };
}

export function mentionEmail(
  locale: MailLocale,
  opts: { workspaceName: string; actor: string; docTitle: string; snippet: string; url: string },
): Omit<SendMailInput, "to"> {
  if (locale === "th") {
    return {
      subject: `${opts.actor} กล่าวถึงคุณใน ${opts.docTitle}`,
      text: `${opts.actor} กล่าวถึงคุณใน “${opts.docTitle}” (${opts.workspaceName}):\n\n${opts.snippet}\n\n${opts.url}`,
      html: `<p><strong>${escapeHtml(opts.actor)}</strong> กล่าวถึงคุณใน “${escapeHtml(opts.docTitle)}” (${escapeHtml(opts.workspaceName)}):</p><blockquote>${escapeHtml(opts.snippet)}</blockquote><p><a href="${escapeAttr(opts.url)}">เปิดเอกสาร</a></p>`,
    };
  }
  return {
    subject: `${opts.actor} mentioned you in ${opts.docTitle}`,
    text: `${opts.actor} mentioned you in “${opts.docTitle}” (${opts.workspaceName}):\n\n${opts.snippet}\n\n${opts.url}`,
    html: `<p><strong>${escapeHtml(opts.actor)}</strong> mentioned you in “${escapeHtml(opts.docTitle)}” (${escapeHtml(opts.workspaceName)}):</p><blockquote>${escapeHtml(opts.snippet)}</blockquote><p><a href="${escapeAttr(opts.url)}">Open doc</a></p>`,
  };
}

export function commentNotifyEmail(
  locale: MailLocale,
  opts: { workspaceName: string; actor: string; docTitle: string; snippet: string; url: string },
): Omit<SendMailInput, "to"> {
  if (locale === "th") {
    return {
      subject: `${opts.actor} แสดงความคิดเห็นใน ${opts.docTitle}`,
      text: `${opts.actor} แสดงความคิดเห็นใน “${opts.docTitle}” (${opts.workspaceName}):\n\n${opts.snippet}\n\n${opts.url}`,
      html: `<p><strong>${escapeHtml(opts.actor)}</strong> แสดงความคิดเห็นใน “${escapeHtml(opts.docTitle)}” (${escapeHtml(opts.workspaceName)}):</p><blockquote>${escapeHtml(opts.snippet)}</blockquote><p><a href="${escapeAttr(opts.url)}">เปิดเอกสาร</a></p>`,
    };
  }
  return {
    subject: `${opts.actor} commented on ${opts.docTitle}`,
    text: `${opts.actor} commented on “${opts.docTitle}” (${opts.workspaceName}):\n\n${opts.snippet}\n\n${opts.url}`,
    html: `<p><strong>${escapeHtml(opts.actor)}</strong> commented on “${escapeHtml(opts.docTitle)}” (${escapeHtml(opts.workspaceName)}):</p><blockquote>${escapeHtml(opts.snippet)}</blockquote><p><a href="${escapeAttr(opts.url)}">Open doc</a></p>`,
  };
}

/** Used in M4 — password reset. */
export function passwordResetEmail(
  locale: MailLocale,
  opts: { resetUrl: string },
): Omit<SendMailInput, "to"> {
  if (locale === "th") {
    return {
      subject: "รีเซ็ตรหัสผ่าน Boardora",
      text: `ใช้ลิงก์นี้เพื่อตั้งรหัสผ่านใหม่:\n${opts.resetUrl}\n\nหากคุณไม่ได้ขอรีเซ็ต ให้เพิกเฉยต่ออีเมลนี้.`,
      html: `<p>ใช้ลิงก์นี้เพื่อตั้งรหัสผ่านใหม่:</p><p><a href="${escapeAttr(opts.resetUrl)}">รีเซ็ตรหัสผ่าน</a></p><p style="color:#666;font-size:13px">หากคุณไม่ได้ขอรีเซ็ต ให้เพิกเฉยต่ออีเมลนี้</p>`,
    };
  }
  return {
    subject: "Reset your Boardora password",
    text: `Use this link to set a new password:\n${opts.resetUrl}\n\nIf you did not request a reset, ignore this email.`,
    html: `<p>Use this link to set a new password:</p><p><a href="${escapeAttr(opts.resetUrl)}">Reset password</a></p><p style="color:#666;font-size:13px">If you did not request a reset, ignore this email.</p>`,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/'/g, "&#39;");
}

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL || "http://localhost:3100").replace(/\/$/, "");
}
