import test from 'node:test';
import assert from 'node:assert/strict';
import { formatContentDisposition, isPrivateHost, sanitizeConversionOptions, resolvePublicAddress, fetchPublicUrl } from './urlSafety';
import { isEmailDeliveryConfigured } from './mailer';

test('isPrivateHost blocks loopback, private IPv4/IPv6, CGNAT, link-local, and brackets', () => {
  const blocked = [
    '',
    'localhost',
    'api.localhost',
    'localhost.',
    'printer.local',
    'metadata.internal',
    '0.0.0.0',
    '127.0.0.1',
    '10.20.30.40',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '100.127.255.254',
    '224.0.0.1',
    '::',
    '::1',
    '[::1]',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '[::ffff:169.254.169.254]',
    '::ffff:7f00:1',
  ];

  for (const host of blocked) {
    assert.equal(isPrivateHost(host), true, `Expected ${host} to be blocked`);
  }

  const allowed = ['www.convertb.com', 'convertb.com', '1.1.1.1', '8.8.8.8', '172.32.0.1', '100.63.255.254'];
  for (const host of allowed) {
    assert.equal(isPrivateHost(host), false, `Expected ${host} to be allowed`);
  }
});

test('public URL transport rejects private DNS targets, mixed DNS answers and IPv6 tunnels', async () => {
  await assert.rejects(resolvePublicAddress('host.example', async () => [{ address: '127.0.0.1', family: 4 }]), /private/);
  await assert.rejects(resolvePublicAddress('host.example', async () => [
    { address: '8.8.8.8', family: 4 }, { address: '192.168.0.1', family: 4 },
  ]), /private/);
  await assert.rejects(resolvePublicAddress('host.example', async () => [{ address: '2002:7f00:1::', family: 6 }]), /non-public/);
  await assert.rejects(fetchPublicUrl('http://127.0.0.1/'), /private/i);
  await assert.rejects(fetchPublicUrl('https://user:password@example.com/'), /credentials/);
  assert.deepEqual(await resolvePublicAddress('host.example', async () => [{ address: '8.8.8.8', family: 4 }]), { address: '8.8.8.8', family: 4 });
});

test('formatContentDisposition neutralizes control characters and quotes while encoding UTF-8', () => {
  const header = formatContentDisposition('attachment', 'تقرير "مالي"\r\nX-Inject: 1.pdf');
  assert.equal(/[\r\n]/.test(header), false);
  assert.ok(header.startsWith('attachment; filename="'));
  assert.ok(header.includes("filename*=UTF-8''"));
  assert.ok(header.includes('%D8%AA%D9%82%D8%B1%D9%8A%D8%B1'));
});

test('sanitizeConversionOptions clamps numeric bounds and filters allowlisted enums', () => {
  assert.deepEqual(sanitizeConversionOptions(null), {});
  assert.deepEqual(sanitizeConversionOptions(['bad']), {});

  const cleaned = sanitizeConversionOptions({
    quality: 999,
    width: -50,
    height: 12000,
    grayscale: true,
    rotate: 90,
    stripMetadata: 'yes',
    videoCodec: 'evil-codec',
    resolution: '720p',
    fps: 500,
    crf: -10,
    audioBitrate: '192k',
    sampleRate: 44100,
    channels: 7,
    pageSize: 'Letter',
    dpi: 1200,
    trimStart: '00:05',
    trimEnd: '00:18.5',
  });

  assert.deepEqual(cleaned, {
    quality: 100,
    width: 1,
    height: 8000,
    grayscale: true,
    rotate: 90,
    resolution: '720p',
    fps: 120,
    crf: 0,
    audioBitrate: '192k',
    sampleRate: 44100,
    pageSize: 'Letter',
    dpi: 600,
    trimStart: '5',
    trimEnd: '18.5',
  });

  const invalidTrim = sanitizeConversionOptions({
    trimStart: '20',
    trimEnd: '10', // end <= start must be dropped
  });
  assert.deepEqual(invalidTrim, { trimStart: '20' });

  const injectedTrim = sanitizeConversionOptions({
    trimStart: '5;whoami',
    trimEnd: '-3',
  });
  assert.deepEqual(injectedTrim, {});
});

test('isEmailDeliveryConfigured disables local OTP fallback under serverless Vercel unless Resend or SMTP is set', () => {
  const prevVercel = process.env.VERCEL;
  const prevLambda = process.env.AWS_LAMBDA_FUNCTION_NAME;
  const prevResend = process.env.RESEND_API_KEY;
  const prevSmtpHost = process.env.SMTP_HOST;
  const prevSmtpUser = process.env.SMTP_USER;
  const prevSmtpPass = process.env.SMTP_PASS;

  try {
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.AWS_LAMBDA_FUNCTION_NAME;

    process.env.VERCEL = '1';
    assert.equal(isEmailDeliveryConfigured(), false);

    process.env.RESEND_API_KEY = 're_test_key';
    assert.equal(isEmailDeliveryConfigured(), true);

    delete process.env.RESEND_API_KEY;
    delete process.env.VERCEL;
    assert.equal(isEmailDeliveryConfigured(), true);
  } finally {
    const restore = (key: string, val: string | undefined) => {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    };
    restore('VERCEL', prevVercel);
    restore('AWS_LAMBDA_FUNCTION_NAME', prevLambda);
    restore('RESEND_API_KEY', prevResend);
    restore('SMTP_HOST', prevSmtpHost);
    restore('SMTP_USER', prevSmtpUser);
    restore('SMTP_PASS', prevSmtpPass);
  }
});
