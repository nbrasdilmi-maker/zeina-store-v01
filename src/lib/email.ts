/**
 * 📧 خدمة البريد الداخلية (Nodemailer → SMTP)
 * - محلياً: Mailpit (SMTP_HOST=mailpit) — ترى كل رسالة على http://localhost:8025
 * - إنتاجاً: Postfix داخل نفس السيرفر (SMTP_HOST=mail) → relay إلى Hostinger Mail أو خدمة خارجية
 * نفس التوقيع المستخدم في كل المسارات ⇒ تغيير صفر في بقية الكود.
 */
import nodemailer, { type Transporter } from "nodemailer";

export interface EmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

const SMTP_HOST = process.env.SMTP_HOST || "localhost";
const SMTP_PORT = Number(process.env.SMTP_PORT || 25);
const SMTP_SECURE = process.env.SMTP_SECURE === "true";
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASSWORD = process.env.SMTP_PASSWORD || "";
const FROM_EMAIL =
  process.env.SMTP_FROM || process.env.BREVO_SENDER_EMAIL || "no-reply@zeina-store.com";
const FROM_NAME = process.env.SMTP_FROM_NAME || process.env.BREVO_SENDER_NAME || "زينة ستور";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    // بدون مصادقة في التطوير (Mailpit) — مع مصادقة في الإنتاج (Hostinger Mail أو خدمة خارجية)
    ...(SMTP_USER && SMTP_PASSWORD
      ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } }
      : {}),
    pool: true,
    maxConnections: 3,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
    requireTLS: !SMTP_SECURE && SMTP_PORT === 587,
  });

  return transporter;
}

export async function sendEmail(options: EmailOptions): Promise<SendResult> {
  try {
    const info = await getTransporter().sendMail({
      from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, " "),
    });

    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ فشل إرسال البريد:", error?.message || error);
    return {
      success: false,
      error: error?.message || "تعذر الاتصال بخدمة البريد",
    };
  }
}

/** ZS-20: تهريب قيم المستخدم عند الإخراج في HTML فقط (التخزين كما هو — لا تغيير بيانات قائمة) */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** قالب فاخر موحّد لرسائل زينة */
function emailShell(title: string, bodyHtml: string, footerNote?: string) {
  return `<!doctype html>
<html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#FAF7F2;font-family:'Al Jazeera 360 New',Arial,Helvetica,sans-serif;color:#3D3021;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF7F2;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #EDE5DA;box-shadow:0 18px 40px -24px rgba(61,48,33,.45);">
        <tr><td style="background:linear-gradient(135deg,#3D3021,#4A3D2E);padding:26px 24px;text-align:center;">
          <div style="color:#C9A962;font-size:12px;letter-spacing:.35em;margin-bottom:6px;">Z E I N A</div>
          <h1 style="margin:0;color:#fff;font-size:20px;font-weight:700;">${title}</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;line-height:1.9;font-size:15px;color:#4A3D2E;">
          ${bodyHtml}
        </td></tr>
        <tr><td style="background:#FAF7F2;padding:18px 24px;text-align:center;font-size:12px;color:#A69B8D;">
          ${footerNote || "متجر زينة — Yankee beauty, Yemen"}
          <div style="margin-top:6px;">للطلب والاستفسار: +967 780 655 615</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export async function sendVerificationEmail(
  email: string,
  code: string,
  name: string,
): Promise<SendResult> {
  return sendEmail({
    to: email,
    subject: `زينة — كود التحقق: ${code}`,
    html: emailShell(
      "تأكيد حسابك",
      `<p style="margin:0 0 14px;">مرحباً <strong>${escapeHtml(name)}</strong> 👋</p>
       <p style="margin:0 0 10px;">إليك كود التحقق الخاص بك:</p>
       <div style="direction:ltr;text-align:center;background:#FAF7F2;border:2px solid #C9A962;border-radius:16px;padding:16px;font-size:30px;letter-spacing:.35em;color:#3D3021;font-weight:700;">${code}</div>
       <p style="margin:14px 0 0;font-size:13px;color:#A69B8D;">الكود صالح لمدة 5 دقائق. إذا لم تطلبه أنت فتجاهل هذه الرسالة.</p>`,
    ),
    text: `مرحباً ${name}، كود التحقق الخاص بك: ${code} (صالح 5 دقائق)`,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  code: string,
  name: string,
): Promise<SendResult> {
  return sendEmail({
    to: email,
    subject: "زينة — إعادة تعيين كلمة المرور",
    html: emailShell(
      "إعادة تعيين كلمة المرور",
      `<p style="margin:0 0 14px;">مرحباً <strong>${escapeHtml(name)}</strong>،</p>
       <p style="margin:0 0 10px;">استلمنا طلب إعادة تعيين كلمة المرور. استخدم الكود التالي:</p>
       <div style="direction:ltr;text-align:center;background:#FAF7F2;border:2px solid #C9A962;border-radius:16px;padding:16px;font-size:30px;letter-spacing:.35em;color:#3D3021;font-weight:700;">${code}</div>
       <p style="margin:14px 0 0;font-size:13px;color:#A69B8D;">إذا لم تطلب ذلك، تجاهل الرسالة وستبقى كلمة مرورك كما هي.</p>`,
    ),
    text: `مرحباً ${name}، كود إعادة تعيين كلمة المرور: ${code}`,
  });
}

/** يُرسل رمز إعادة التعيين (لا كلمة مرور) إلى بريد صاحب الحساب. */
export async function sendPasswordResetTokenEmail(
  email: string,
  token: string,
  name: string,
): Promise<SendResult> {
  return sendEmail({
    to: email,
    subject: "زينة — كود إعادة تعيين كلمة المرور",
    html: emailShell(
      "إعادة تعيين كلمة المرور",
      `<p style="margin:0 0 14px;">مرحباً <strong>${escapeHtml(name)}</strong>،</p>
       <p style="margin:0 0 10px;">استلمنا طلب إعادة تعيين كلمة المرور لحسابك. انسخ الكود التالي والصقه في نافذة الاستعادة:</p>
       <div dir="ltr" style="text-align:center;background:#FAF7F2;border:2px solid #C9A962;border-radius:16px;padding:18px;font-size:26px;letter-spacing:.18em;color:#3D3021;font-weight:700;font-family:monospace;">${token}</div>
       <p style="margin:14px 0 0;font-size:13px;color:#A69B8D;">الكود صالح لمدة 30 دقيقة واستخدام واحد فقط. إذا لم تطلب ذلك، تجاهل هذه الرسالة وستبقى كلمة مرورك كما هي.</p>`,
    ),
    text: `مرحباً ${name}، كود إعادة تعيين كلمة المرور: ${token} (صالح 30 دقيقة، استخدام واحد فقط)`,
  });
}

export async function sendWelcomeEmail(
  email: string,
  name: string,
): Promise<SendResult> {
  return sendEmail({
    to: email,
    subject: "أهلاً بكِ في زينة ستور ✨",
    html: emailShell(
      "أهلاً بكِ في زينة",
      `<p style="margin:0 0 12px;">تم تفعيل حسابك بنجاح يا <strong>${escapeHtml(name)}</strong> ✨</p>
       <p style="margin:0;">اكتشفي تشكيلتنا من العطور والمكياج ومنتجات العناية، واطلبي مباشرةً عبر واتساب.</p>`,
    ),
    text: `أهلاً بكِ ${name} في زينة ستور`,
  });
}

/** إشعار الأدمن بطلب جديد (يُستدعى من مسار الطلبات) */
export async function sendAdminOrderNotification(input: {
  orderId: string;
  customerName: string;
  customerPhone: string;
  itemsCount: number;
  total: number;
  adminEmail: string;
  paymentMethod?: string | null;
}): Promise<SendResult> {
  const rows = input.itemsCount;
  return sendEmail({
    to: input.adminEmail,
    subject: `🛍️ طلب جديد #${input.orderId} — ${input.customerName}`,
    html: emailShell(
      "طلب جديد في متجرك",
      `<table role="presentation" width="100%" cellpadding="8" cellspacing="0" style="background:#FAF7F2;border-radius:16px;">
         <tr><td style="color:#8B7355;font-size:13px;">رقم الطلب</td><td style="font-weight:700;color:#3D3021;" dir="ltr">#${input.orderId}</td></tr>
         <tr><td style="color:#8B7355;font-size:13px;">اسم العميل</td><td style="font-weight:700;color:#3D3021;">${escapeHtml(input.customerName)}</td></tr>
         <tr><td style="color:#8B7355;font-size:13px;">الجوال</td><td style="font-weight:700;color:#3D3021;" dir="ltr">${escapeHtml(input.customerPhone)}</td></tr>
         <tr><td style="color:#8B7355;font-size:13px;">عدد المنتجات</td><td style="font-weight:700;color:#3D3021;">${rows}</td></tr>
         <tr><td style="color:#8B7355;font-size:13px;">طريقة الدفع</td><td style="font-weight:700;color:#3D3021;">${escapeHtml(input.paymentMethod || "—")}</td></tr>
         <tr><td style="color:#8B7355;font-size:13px;">الإجمالي</td><td style="font-weight:700;color:#8B7355;">${input.total.toLocaleString("en-US")} ر.ي</td></tr>
       </table>`,
      "افتح لوحة الإدارة لمتابعة الطلب وتأكيده.",
    ),
    text: `طلب جديد #${input.orderId} من ${input.customerName} — الإجمالي ${input.total} ر.ي`,
  });
}

/** فحص سريع لإعدادات البريد (للتشخيص) */
export function getEmailConfig() {
  return {
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    authenticated: Boolean(SMTP_USER && SMTP_PASSWORD),
    from: FROM_EMAIL,
  };
}
