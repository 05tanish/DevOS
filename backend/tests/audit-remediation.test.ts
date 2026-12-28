import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.AUTOFILL_ENCRYPTION_KEY =
  process.env.AUTOFILL_ENCRYPTION_KEY || 'test-dedicated-autofill-encryption-key-32-bytes';
process.env.NODE_ENV = 'test';

const PNG_MAGIC = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function makeFile(name: string, mime: string, buf: Buffer): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: name,
    encoding: '7bit',
    mimetype: mime,
    size: buf.length,
    buffer: buf,
    stream: Readable.from(buf),
    destination: '',
    filename: name,
    path: '',
  };
}

test('Capture AI consent policy blocks AUTO, DOCUMENT, JOB, NOTE, TASK, and DSA without consent and audits private-only saves', async () => {
  const [{ default: prisma }, captureSvc] = await Promise.all([
    import('../src/config/database'),
    import('../src/modules/capture/capture.service'),
  ]);

  const audits: any[] = [];
  const captures = new Map<string, any>();

  (prisma as any).auditEvent.create = async ({ data }: any) => {
    audits.push(data);
    return { id: `aud_${audits.length}`, ...data };
  };
  (prisma as any).$transaction = async (fn: any) => fn({
    $queryRaw: async () => [],
    captureAttachment: { aggregate: async () => ({ _sum: { size: 0 } }) },
    capture: {
      create: async ({ data }: any) => {
        const rec = {
          id: `cap_${captures.size + 1}`,
          ...data,
          attachments: [
            {
              id: `att_${captures.size + 1}`,
              userId: data.userId,
              storageProvider: data.attachments.create.storageProvider,
              storageKey: data.attachments.create.storageKey,
              originalName: data.attachments.create.originalName,
              mimeType: data.attachments.create.mimeType,
              size: data.attachments.create.size,
              sha256: data.attachments.create.sha256,
            },
          ],
          createdAt: new Date(),
        };
        captures.set(rec.id, rec);
        return rec;
      },
    },
  });
  (prisma as any).capture.update = async ({ where, data }: any) => {
    const existing = captures.get(where.id);
    const next = { ...existing, ...data };
    captures.set(where.id, next);
    return next;
  };
  (prisma as any).capture.findFirst = async ({ where }: any) => {
    const rec = captures.get(where.id);
    return rec && rec.userId === where.userId ? rec : null;
  };

  let externalAiCalled = false;
  const origFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => {
    externalAiCalled = true;
    throw new Error('External AI should not have been called');
  };

  try {
    for (const category of ['AUTO', 'DOCUMENT', 'JOB', 'NOTE', 'TASK', 'DSA'] as const) {
      const cap = await captureSvc.createCaptureAndExtract({
        userId: 'user_consent_1',
        file: makeFile(`private-${category}.png`, 'image/png', PNG_MAGIC),
        category,
        aiConsentGranted: false,
      });

      assert.equal(externalAiCalled, false, `Category ${category} bypassed AI consent!`);
      assert.equal(cap.provider, 'private_only');
      assert.equal(cap.status, 'DRAFT');
      assert.equal(cap.aiConsentGranted, false);

      await assert.rejects(
        () => captureSvc.retryCaptureExtraction('user_consent_1', cap.id),
        /Explicit AI consent is required/
      );
    }

    assert.equal(
      audits.filter((a) => a.action === 'capture.created_private_only').length,
      6
    );
    assert.equal(
      audits.filter((a) => a.action === 'capture.retry_blocked_no_consent').length,
      6
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Capture extractor executes Gemini -> OpenAI fallback when Gemini fails transiently', async () => {
  const [{ env }, extractor] = await Promise.all([
    import('../src/config/env'),
    import('../src/modules/capture/capture.extractor.service'),
  ]);

  const origGemini = env.GEMINI_API_KEY;
  const origOpenAI = env.OPENAI_API_KEY;
  const origFetch = globalThis.fetch;

  env.GEMINI_API_KEY = 'test-gemini-key';
  env.OPENAI_API_KEY = 'test-openai-key';

  let geminiCalls = 0;
  let openaiCalls = 0;
  (globalThis as any).fetch = async (url: string) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      geminiCalls++;
      return new Response('unavailable', { status: 503 });
    }
    if (String(url).includes('api.openai.com')) {
      openaiCalls++;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  detectedCategory: 'NOTE',
                  confidence: 0.9,
                  title: 'Architecture Diagram',
                  summary: 'Captured architecture overview',
                  note: { title: 'Architecture Diagram', content: '- Service mesh', category: 'Arch', tags: ['arch'] },
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    return new Response('not found', { status: 404 });
  };

  try {
    const res = await extractor.extractCaptureContent(PNG_MAGIC, 'image/png', 'AUTO');
    assert.equal(geminiCalls, 2); // 1 initial + 1 transient retry
    assert.equal(openaiCalls, 1); // OpenAI fallback ran after Gemini failed
    assert.equal(res.success, true);
    assert.ok(res.provider.startsWith('openai:'));
    assert.equal(res.envelope?.detectedCategory, 'NOTE');
  } finally {
    env.GEMINI_API_KEY = origGemini;
    env.OPENAI_API_KEY = origOpenAI;
    globalThis.fetch = origFetch;
  }
});

test('AI HTTP resilience aborts timeouts and never retries non-retryable 401 responses', async () => {
  const { fetchAiWithResilience } = await import('../src/utils/aiHttp');
  const origFetch = globalThis.fetch;

  let attempts401 = 0;
  (globalThis as any).fetch = async () => {
    attempts401++;
    return new Response('bad key', { status: 401 });
  };

  try {
    await assert.rejects(
      () => fetchAiWithResilience('https://ai.example.test', {}, { provider: 'test', maxRetries: 2 }),
      /HTTP 401/
    );
    assert.equal(attempts401, 1);

    (globalThis as any).fetch = (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          const e: any = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        });
      });

    await assert.rejects(
      () => fetchAiWithResilience('https://ai.example.test', {}, { provider: 'test', timeoutMs: 25, maxRetries: 0 }),
      /timed out/
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Password reset and password change revoke extension tokens atomically and record audit logs', async () => {
  const [{ default: prisma }, authService, { comparePassword, hashPassword }, { hashToken }] = await Promise.all([
    import('../src/config/database'),
    import('../src/modules/auth/auth.service'),
    import('../src/utils/hash'),
    import('../src/utils/jwt'),
  ]);

  const userPassHash = await hashPassword('OldPassword123!');
  const userState: any = {
    id: 'user_auth_1',
    email: 'auth@example.com',
    password: userPassHash,
    passwordResetToken: hashToken('reset_tok_123'),
    passwordResetExpiry: new Date(Date.now() + 3600_000),
  };

  let extTokens = [
    { id: 'et1', userId: 'user_auth_1', token: 'h1' },
    { id: 'et2', userId: 'user_other', token: 'h2' },
  ];
  const audits: any[] = [];

  (prisma as any).user.findUnique = async ({ where }: any) =>
    where.id === userState.id ? userState : null;
  (prisma as any).user.findFirst = async () => userState;
  (prisma as any).session.findMany = async () => [];
  (prisma as any).auditEvent.create = async ({ data }: any) => {
    audits.push(data);
    return data;
  };
  (prisma as any).$transaction = async (fn: any) =>
    fn({
      user: {
        update: async ({ data }: any) => {
          Object.assign(userState, data);
          return userState;
        },
      },
      session: { deleteMany: async () => ({ count: 0 }) },
      extensionToken: {
        deleteMany: async ({ where }: any) => {
          const before = extTokens.length;
          extTokens = extTokens.filter((t) => t.userId !== where.userId);
          return { count: before - extTokens.length };
        },
      },
    });

  await authService.changePassword('user_auth_1', {
    currentPassword: 'OldPassword123!',
    newPassword: 'NewPassword456!',
  });

  assert.equal(extTokens.some((t) => t.userId === 'user_auth_1'), false);
  assert.equal(extTokens.some((t) => t.userId === 'user_other'), true);
  assert.equal(await comparePassword('NewPassword456!', userState.password), true);
  assert.ok(audits.some((a) => a.action === 'auth.password_changed'));

  // Re-add extension token, then resetPassword must revoke it again
  extTokens.push({ id: 'et3', userId: 'user_auth_1', token: 'h3' });
  await authService.resetPassword({ token: 'reset_tok_123', password: 'ResetPassword789!' });
  assert.equal(extTokens.some((t) => t.userId === 'user_auth_1'), false);
  assert.ok(audits.some((a) => a.action === 'auth.password_reset'));
});

test('Autofill crypto supports versioned v2 encryption, key rotation, legacy v1 compatibility, and rejects prod JWT fallback', async () => {
  const [{ env }, afCrypto] = await Promise.all([
    import('../src/config/env'),
    import('../src/modules/autofill/autofill.crypto'),
  ]);

  // Simulate legacy v1 text encrypted with old JWT_SECRET
  const v1Key = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(env.JWT_SECRET, 'utf8'),
      Buffer.from('devos-autofill-salt-v1', 'utf8'),
      Buffer.from('devos-autofill-aes256gcm-v1', 'utf8'),
      32
    )
  );
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', v1Key, iv);
  const enc = Buffer.concat([cipher.update('{"fullName":"Legacy User"}', 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const legacyPayload = `v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;

  const decodedLegacy = afCrypto.decryptTextWithMeta(legacyPayload);
  assert.equal(decodedLegacy.value, '{"fullName":"Legacy User"}');
  assert.equal(decodedLegacy.keyVersion, 1);
  assert.equal(decodedLegacy.needsReencrypt, true);

  // New encryption produces v2 with dedicated key & DEV2 binary envelope
  const v2Text = afCrypto.encryptText('sensitive-secret');
  assert.equal(v2Text.startsWith('v2:'), true);
  assert.equal(afCrypto.decryptTextWithMeta(v2Text).needsReencrypt, false);

  const v2Buf = afCrypto.encryptBuffer(Buffer.from('PDF-BYTES'));
  assert.equal(v2Buf.subarray(0, 4).toString('ascii'), 'DEV2');
  assert.equal(afCrypto.decryptBuffer(v2Buf).toString('utf8'), 'PDF-BYTES');

  // Key rotation test: encrypt under keyId k1, then rotate active key to k3 with k1 in previous list
  const origKey = env.AUTOFILL_ENCRYPTION_KEY;
  const origId = env.AUTOFILL_KEY_ID;
  const origPrev = env.AUTOFILL_PREVIOUS_ENCRYPTION_KEYS;
  const origEnv = env.NODE_ENV;
  try {
    env.AUTOFILL_KEY_ID = 'k1';
    env.AUTOFILL_ENCRYPTION_KEY = 'old-rotated-autofill-key-at-least-32-chars';
    const encryptedUnderK1 = afCrypto.encryptText('rotated-data');

    env.AUTOFILL_KEY_ID = 'k3';
    env.AUTOFILL_ENCRYPTION_KEY = 'new-active-autofill-key-at-least-32-chars!';
    env.AUTOFILL_PREVIOUS_ENCRYPTION_KEYS = 'k1:old-rotated-autofill-key-at-least-32-chars';

    const rotatedDec = afCrypto.decryptTextWithMeta(encryptedUnderK1);
    assert.equal(rotatedDec.value, 'rotated-data');
    assert.equal(rotatedDec.needsReencrypt, true);

    env.NODE_ENV = 'production';
    env.AUTOFILL_ENCRYPTION_KEY = '';
    assert.throws(() => afCrypto.encryptText('fail-in-prod'), /AUTOFILL_ENCRYPTION_KEY/);
  } finally {
    env.AUTOFILL_ENCRYPTION_KEY = origKey;
    env.AUTOFILL_KEY_ID = origId;
    env.AUTOFILL_PREVIOUS_ENCRYPTION_KEYS = origPrev;
    env.NODE_ENV = origEnv;
  }
});

test('Assistant action leases recover stale EXECUTING actions safely without re-executing destructive tools', async () => {
  const [{ default: prisma }, assistantSvc] = await Promise.all([
    import('../src/config/database'),
    import('../src/modules/assistant/assistant.service'),
  ]);

  const actions = new Map<string, any>([
    [
      'act_stale_1',
      {
        id: 'act_stale_1',
        userId: 'user_lease_1',
        toolName: 'delete_task',
        riskLevel: 'HIGH',
        status: 'EXECUTING',
        lockedUntil: new Date(Date.now() - 10_000),
        updatedAt: new Date(Date.now() - 120_000),
      },
    ],
  ]);
  const audits: any[] = [];

  (prisma as any).assistantAction.findMany = async () => Array.from(actions.values());
  (prisma as any).assistantAction.updateMany = async ({ where, data }: any) => {
    const rec = actions.get(where.id);
    if (!rec || rec.status !== where.status) return { count: 0 };
    Object.assign(rec, data);
    return { count: 1 };
  };
  (prisma as any).auditEvent.create = async ({ data }: any) => {
    audits.push(data);
    return data;
  };

  const res = await assistantSvc.recoverStaleAssistantActions('user_lease_1');
  assert.equal(res.recovered, 1);
  assert.equal(actions.get('act_stale_1').status, 'FAILED');
  assert.ok(actions.get('act_stale_1').errorMessage?.includes('lease expired'));
  assert.ok(audits.some((a) => a.action === 'assistant.action_lease_expired'));
});

test('Private storage enforces durable storage requirement in production unless local persistent volume opt-in is set', async () => {
  const [{ env }, privateStorage] = await Promise.all([
    import('../src/config/env'),
    import('../src/services/private-storage.service'),
  ]);

  const origEnv = env.NODE_ENV;
  const origAllow = env.ALLOW_LOCAL_PRIVATE_STORAGE;
  const origBucket = env.PRIVATE_SUPABASE_BUCKET;

  try {
    env.NODE_ENV = 'production';
    env.ALLOW_LOCAL_PRIVATE_STORAGE = undefined;
    env.PRIVATE_SUPABASE_BUCKET = undefined;

    await assert.rejects(
      () =>
        privateStorage.storePrivateCaptureFile(
          'user_prod_1',
          makeFile('resume.png', 'image/png', PNG_MAGIC),
          ['image/png']
        ),
      /Durable private storage/
    );
  } finally {
    env.NODE_ENV = origEnv;
    env.ALLOW_LOCAL_PRIVATE_STORAGE = origAllow;
    env.PRIVATE_SUPABASE_BUCKET = origBucket;
  }
});
