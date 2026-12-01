import nodemailer from 'nodemailer';

export class EmailDeliveryNotConfiguredError extends Error {
  statusCode = 503;
  constructor(
    message = 'Email verification delivery is not configured on this server (SMTP or RESEND_API_KEY required).'
  ) {
    super(message);
    this.name = 'EmailDeliveryNotConfiguredError';
  }
}

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  if (hasResend || hasSmtp) return true;
  // In stateless serverless production without outbound email credentials,
  // signal unconfigured so AuthPages uses the configured Supabase Auth email flow.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return false;
  }
  return true;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>\"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] || char);
}

/** Sends a support inquiry without persisting its contents on the app server. */
export async function sendContactEmail(params: {
  name: string;
  email: string;
  message: string;
}): Promise<{ provider: 'resend' | 'smtp' }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (!resendKey && !(smtpHost && smtpUser && smtpPass)) {
    throw new EmailDeliveryNotConfiguredError('Contact email delivery is not configured on this server.');
  }

  const to = process.env.SUPPORT_EMAIL?.trim() || 'support@convertb.com';
  const from = process.env.SMTP_FROM?.trim() || process.env.RESEND_FROM?.trim() || smtpUser || 'noreply@convertb.com';
  const subject = `Convert Bytes support inquiry from ${params.name}`;
  const text = `Name: ${params.name}\nEmail: ${params.email}\n\n${params.message}`;
  const html = `<p><strong>Name:</strong> ${escapeHtml(params.name)}</p><p><strong>Email:</strong> ${escapeHtml(params.email)}</p><p>${escapeHtml(params.message).replace(/\r?\n/g, '<br>')}</p>`;

  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], reply_to: params.email, subject, text, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) throw new Error(`Contact email provider returned HTTP ${resp.status}.`);
    return { provider: 'resend' };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: Number.isFinite(port) ? port : 587,
    secure: port === 465,
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
  });
  await transporter.sendMail({ from, to, replyTo: params.email, subject, text, html });
  return { provider: 'smtp' };
}

export async function sendVerificationEmail(params: {
  to: string;
  username: string;
  code: string;
  verifyUrl: string;
}): Promise<{ provider: 'resend' | 'smtp' | 'built-in-dev' }> {
  const { to, username, code, verifyUrl } = params;
  const fromAddress =
    process.env.SMTP_FROM?.trim() ||
    process.env.RESEND_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'noreply@convertb.com';

  const subject = `Verify your Convert Bytes email (${code})`;
  const text = [
    `Hi ${username},`,
    '',
    `Your verification code is: ${code}`,
    '',
    `Or click this link to verify your email address (expires in 15 minutes):`,
    verifyUrl,
    '',
    'If you did not create a Convert Bytes account, you can ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; background: #141414; color: #f5f5f5; border-radius: 10px; border: 1px solid #2a2a2a;">
      <h2 style="margin: 0 0 12px; color: #ffffff; font-size: 20px;">Verify your email address</h2>
      <p style="margin: 0 0 18px; color: #b5b5b5; font-size: 14px; line-height: 1.5;">
        Hi ${username.replace(/[<>&"]/g, '')}, use the 6-digit verification code below or click the button to activate your free Convert Bytes account.
      </p>
      <div style="background: #1f1f1f; border: 1px solid #333; border-radius: 8px; padding: 14px 20px; text-align: center; font-family: monospace; font-size: 28px; letter-spacing: 6px; font-weight: 700; color: #ffffff; margin-bottom: 18px;">
        ${code}
      </div>
      <a href="${verifyUrl}" style="display: inline-block; background: #b5302d; color: #ffffff; text-decoration: none; padding: 11px 22px; border-radius: 6px; font-weight: 600; font-size: 14px;">
        Verify Email Address
      </a>
      <p style="margin: 18px 0 0; color: #737373; font-size: 12px;">
        This code and link expire in 15 minutes.
      </p>
    </div>
  `;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`Failed to send verification email via Resend (${resp.status}): ${detail.slice(0, 140)}`);
    }
    return { provider: 'resend' };
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number.isFinite(port) ? port : 587,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text,
      html,
    });
    return { provider: 'smtp' };
  }

  // Built-in free dev fallback (zero-config out of the box)
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { resolveWritableDataDir } = await import('./dataDir');
    const dataDir = resolveWritableDataDir();
    fs.mkdirSync(dataDir, { recursive: true });
    const debugFile = path.join(dataDir, 'cc-otp-debug.json');
    const payload = {
      to,
      code,
      verifyUrl,
      timestamp: Date.now(),
    };
    fs.writeFileSync(debugFile, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`\n========================================`);
    console.log(`[BUILT-IN FREE OTP] Verification Code for ${to}: ${code}`);
    console.log(`Verify URL: ${verifyUrl}`);
    console.log(`========================================\n`);
  } catch (err) {
    console.error('Failed to write built-in OTP debug file:', err);
  }

  return { provider: 'built-in-dev' };
}
