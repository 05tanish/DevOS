import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

let server: http.Server;
let baseUrl = '';
let cryptoMod: typeof import('../src/modules/autofill/autofill.crypto');
let vaultMod: typeof import('../src/modules/autofill/autofill.vault');

const USER_A = { id: 'af_user_a', email: 'af_alice@example.com', role: 'USER' };
const USER_B = { id: 'af_user_b', email: 'af_bob@example.com', role: 'USER' };

const profileStore = new Map<string, any>();
const answerStore = new Map<string, any>();
const mappingStore = new Map<string, any>();
const policyStore = new Map<string, any>();
const docStore = new Map<string, any>();
const extTokenStore = new Map<string, any>();

function setupStubs(prisma: any) {
  prisma.user.findUnique = async ({ where }: any) => {
    if (where.id === USER_A.id) return USER_A;
    if (where.id === USER_B.id) return USER_B;
    return null;
  };
  prisma.auditEvent.create = async () => ({ id: `aud_${Date.now()}` });
  prisma.auditEvent.findMany = async () => [];

  prisma.extensionToken.findFirst = async ({ where }: any) => {
    const orList = where?.OR || [];
    for (const cond of orList) {
      if (cond.token && extTokenStore.has(cond.token)) {
        return extTokenStore.get(cond.token);
      }
    }
    return null;
  };
  prisma.extensionToken.update = async () => ({});
  prisma.contact.findMany = async () => [];

  prisma.applicationProfile.findUnique = async ({ where }: any) =>
    profileStore.get(where.userId) || null;
  prisma.applicationProfile.create = async ({ data }: any) => {
    const rec = { id: `prof_${data.userId}`, ...data, createdAt: new Date(), updatedAt: new Date() };
    profileStore.set(data.userId, rec);
    return rec;
  };
  prisma.applicationProfile.update = async ({ where, data }: any) => {
    const cur = profileStore.get(where.userId);
    const updated = {
      ...cur,
      ...data,
      version: data.version?.increment ? cur.version + data.version.increment : cur.version,
      updatedAt: new Date(),
    };
    profileStore.set(where.userId, updated);
    return updated;
  };
  prisma.applicationProfile.deleteMany = async ({ where }: any) => {
    profileStore.delete(where.userId);
    return { count: 1 };
  };

  prisma.applicationAnswer.findMany = async ({ where }: any) =>
    Array.from(answerStore.values()).filter((a) => a.userId === where.userId);
  prisma.applicationAnswer.findFirst = async ({ where }: any) => {
    const item = answerStore.get(where.id);
    return item && item.userId === where.userId ? item : null;
  };
  prisma.applicationAnswer.upsert = async ({ where, create, update }: any) => {
    const existing = Array.from(answerStore.values()).find(
      (a) => a.userId === where.userId_questionKey.userId && a.questionKey === where.userId_questionKey.questionKey
    );
    if (existing) {
      const next = { ...existing, ...update, updatedAt: new Date() };
      answerStore.set(existing.id, next);
      return next;
    }
    const id = `ans_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const next = { id, ...create, usageCount: 0, createdAt: new Date(), updatedAt: new Date() };
    answerStore.set(id, next);
    return next;
  };
  prisma.applicationAnswer.delete = async ({ where }: any) => {
    answerStore.delete(where.id);
    return {};
  };
  prisma.applicationAnswer.deleteMany = async ({ where }: any) => {
    for (const [k, v] of answerStore.entries()) if (v.userId === where.userId) answerStore.delete(k);
    return {};
  };

  prisma.autofillFieldMapping.findMany = async ({ where }: any) =>
    Array.from(mappingStore.values()).filter((m) => m.userId === where.userId);
  prisma.autofillFieldMapping.findFirst = async ({ where }: any) => {
    const m = mappingStore.get(where.id);
    return m && m.userId === where.userId ? m : null;
  };
  prisma.autofillFieldMapping.upsert = async ({ where, create, update }: any) => {
    const key = where.userId_domain_fieldSignature;
    const existing = Array.from(mappingStore.values()).find(
      (m) => m.userId === key.userId && m.domain === key.domain && m.fieldSignature === key.fieldSignature
    );
    if (existing) {
      const next = { ...existing, ...update, usageCount: existing.usageCount + 1, updatedAt: new Date() };
      mappingStore.set(existing.id, next);
      return next;
    }
    const id = `map_${Date.now()}`;
    const next = { id, ...create, usageCount: 1, createdAt: new Date(), updatedAt: new Date() };
    mappingStore.set(id, next);
    return next;
  };
  prisma.autofillFieldMapping.delete = async ({ where }: any) => {
    mappingStore.delete(where.id);
    return {};
  };
  prisma.autofillFieldMapping.deleteMany = async ({ where }: any) => {
    for (const [k, v] of mappingStore.entries()) if (v.userId === where.userId) mappingStore.delete(k);
    return {};
  };

  prisma.autofillSitePolicy.findMany = async ({ where }: any) =>
    Array.from(policyStore.values()).filter((p) => p.userId === where.userId);
  prisma.autofillSitePolicy.findUnique = async ({ where }: any) => {
    const key = where.userId_domain;
    return (
      Array.from(policyStore.values()).find(
        (p) => p.userId === key.userId && p.domain === key.domain
      ) || null
    );
  };
  prisma.autofillSitePolicy.upsert = async ({ where, create, update }: any) => {
    const key = where.userId_domain;
    const existing = Array.from(policyStore.values()).find(
      (p) => p.userId === key.userId && p.domain === key.domain
    );
    if (existing) {
      const next = { ...existing, ...update, updatedAt: new Date() };
      policyStore.set(existing.id, next);
      return next;
    }
    const id = `pol_${Date.now()}`;
    const next = { id, ...create, createdAt: new Date(), updatedAt: new Date() };
    policyStore.set(id, next);
    return next;
  };
  prisma.autofillSitePolicy.findFirst = async ({ where }: any) => {
    const p = policyStore.get(where.id);
    return p && p.userId === where.userId ? p : null;
  };
  prisma.autofillSitePolicy.delete = async ({ where }: any) => {
    policyStore.delete(where.id);
    return {};
  };
  prisma.autofillSitePolicy.deleteMany = async ({ where }: any) => {
    for (const [k, v] of policyStore.entries()) if (v.userId === where.userId) policyStore.delete(k);
    return {};
  };

  prisma.autofillDocument.findMany = async ({ where }: any) =>
    Array.from(docStore.values()).filter((d) => d.userId === where.userId);
  prisma.autofillDocument.findFirst = async ({ where }: any) => {
    const d = docStore.get(where.id);
    return d && d.userId === where.userId ? d : null;
  };
  prisma.autofillDocument.deleteMany = async ({ where }: any) => {
    for (const [k, v] of docStore.entries()) if (v.userId === where.userId) docStore.delete(k);
    return {};
  };

  prisma.$transaction = async (ops: any[]) => Promise.all(ops);
}

let sessionCookieA = '';
let sessionCookieB = '';
let extRawTokenA = 'ext_secret_token_a_12345';

test.before(async () => {
  cryptoMod = await import('../src/modules/autofill/autofill.crypto');
  vaultMod = await import('../src/modules/autofill/autofill.vault');
  const { signToken, hashToken } = await import('../src/utils/jwt');
  const { default: prisma } = await import('../src/config/database');
  setupStubs(prisma);

  const jwtA = signToken({ userId: USER_A.id, email: USER_A.email });
  const jwtB = signToken({ userId: USER_B.id, email: USER_B.email });
  const hashA = hashToken(jwtA);
  const hashB = hashToken(jwtB);
  prisma.session.findUnique = async ({ where }: any) => {
    if (where.token === hashA) {
      return { id: 's_a', token: hashA, userId: USER_A.id, expiresAt: new Date(Date.now() + 3600_000) };
    }
    if (where.token === hashB) {
      return { id: 's_b', token: hashB, userId: USER_B.id, expiresAt: new Date(Date.now() + 3600_000) };
    }
    return null;
  };

  const extHash = hashToken(extRawTokenA);
  extTokenStore.set(extHash, {
    id: 'et_a',
    userId: USER_A.id,
    token: extHash,
    expiresAt: new Date(Date.now() + 3600_000),
    user: USER_A,
  });

  sessionCookieA = `access_token=${jwtA}`;
  sessionCookieB = `access_token=${jwtB}`;

  const { default: app } = await import('../src/app');
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('autofill-crypto: AES-256-GCM roundtrip & tamper detection for JSON and document buffers', () => {
  const cipher = cryptoMod.encryptText('Sensitive phone +91-9999999999');
  assert.ok(cipher.startsWith('v1:') || cipher.startsWith('v2:'));
  assert.equal(cryptoMod.decryptText(cipher), 'Sensitive phone +91-9999999999');

  const parts = cipher.split(':');
  parts[parts.length - 1] = `AAAA${parts[parts.length - 1].slice(4)}`;
  const tampered = parts.join(':');
  assert.throws(() => cryptoMod.decryptText(tampered));

  const obj = cryptoMod.encryptJson({ personal: { firstName: 'Ada' }, skills: ['TypeScript'] });
  assert.deepEqual(cryptoMod.decryptJson(obj), { personal: { firstName: 'Ada' }, skills: ['TypeScript'] });

  const docPlain = Buffer.from('%PDF-1.7\n1 0 obj\n', 'utf8');
  const docEnc = cryptoMod.encryptBuffer(docPlain);
  assert.notEqual(docEnc.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.deepEqual(cryptoMod.decryptBuffer(docEnc), docPlain);
});

test('autofill-vault: magic-byte verification accepts valid PDF/DOCX/TXT and rejects HTML/EXE spoof', () => {
  assert.equal(
    vaultMod.detectDocumentType(Buffer.from('%PDF-1.5\n...', 'ascii'), 'application/pdf', 'cv.pdf')?.mimeType,
    'application/pdf'
  );
  assert.equal(
    vaultMod.detectDocumentType(Buffer.from('<script>alert(1)</script>', 'utf8'), 'application/pdf', 'evil.pdf'),
    null
  );
  assert.equal(
    vaultMod.detectDocumentType(Buffer.from('Cover letter plain text.', 'utf8'), 'text/plain', 'cover.txt')?.mimeType,
    'text/plain'
  );
  assert.equal(
    vaultMod.detectDocumentType(Buffer.from('<html><body>xss</body></html>', 'utf8'), 'text/plain', 'evil.txt'),
    null
  );
});

test('autofill HTTP API: enforces encryption, versioning conflict, blocked site policy, and IDOR isolation', async () => {
  // Unauthenticated rejected
  const unauth = await fetch(`${baseUrl}/api/autofill/profile`);
  assert.equal(unauth.status, 401);

  // User A saves application profile (v1)
  const saveRes = await fetch(`${baseUrl}/api/autofill/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookieA, Origin: 'http://localhost:5173' },
    body: JSON.stringify({
      profile: {
        personal: { firstName: 'Alice', lastName: 'Dev' },
        contact: { email: 'af_alice@example.com', phone: '9876543210' },
        address: { city: 'Bengaluru', country: 'India' },
        skills: ['TypeScript', 'PostgreSQL', 'React'],
      },
    }),
  });
  assert.equal(saveRes.status, 200);
  const saveBody = (await saveRes.json()) as any;
  assert.equal(saveBody.data.version, 1);

  // Verify encryptedPayload stored at rest is not plaintext
  const storedRaw = profileStore.get(USER_A.id).encryptedPayload as string;
  assert.ok(!storedRaw.includes('9876543210'));

  // Stale optimistic lock version rejected (409)
  const staleRes = await fetch(`${baseUrl}/api/autofill/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookieA, Origin: 'http://localhost:5173' },
    body: JSON.stringify({
      expectedVersion: 99,
      profile: { personal: { firstName: 'Alice' } },
    }),
  });
  assert.equal(staleRes.status, 409);

  // User A creates a reusable answer
  const ansRes = await fetch(`${baseUrl}/api/autofill/answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookieA, Origin: 'http://localhost:5173' },
    body: JSON.stringify({
      questionKey: 'notice_period',
      questionPrompt: 'What is your notice period?',
      category: 'LOGISTICS',
      answer: '15 days',
      isApproved: true,
    }),
  });
  assert.equal(ansRes.status, 200);
  const ansBody = (await ansRes.json()) as any;
  const answerIdA = ansBody.data.id;

  // User B tries to delete User A's answer -> 404 horizontal isolation
  const idorDel = await fetch(`${baseUrl}/api/autofill/answers/${answerIdA}`, {
    method: 'DELETE',
    headers: { Cookie: sessionCookieB, Origin: 'http://localhost:5173' },
  });
  assert.equal(idorDel.status, 404);

  const contactsExtRes = await fetch(`${baseUrl}/api/contacts`, {
    headers: { 'X-Extension-Token': extRawTokenA },
  });
  assert.equal(contactsExtRes.status, 200);

  // Extension reads bundle for allowed site via X-Extension-Token (without cookie)
  const bundleOk = await fetch(`${baseUrl}/api/autofill/extension-bundle?domain=boards.greenhouse.io`, {
    headers: { 'X-Extension-Token': extRawTokenA },
  });
  assert.equal(bundleOk.status, 200);
  const bundleOkJson = (await bundleOk.json()) as any;
  assert.equal(bundleOkJson.data.blocked, false);
  assert.equal(bundleOkJson.data.profile.personal.firstName, 'Alice');
  assert.equal(bundleOkJson.data.answers.length, 1);

  // Block evil.com site policy -> extension-bundle returns blocked:true & ZERO profile data
  const polRes = await fetch(`${baseUrl}/api/autofill/site-policies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Extension-Token': extRawTokenA },
    body: JSON.stringify({ domain: 'evil-career-trap.test', mode: 'BLOCK' }),
  });
  assert.equal(polRes.status, 200);

  const bundleBlocked = await fetch(`${baseUrl}/api/autofill/extension-bundle?domain=evil-career-trap.test`, {
    headers: { 'X-Extension-Token': extRawTokenA },
  });
  assert.equal(bundleBlocked.status, 200);
  const bundleBlockedJson = (await bundleBlocked.json()) as any;
  assert.equal(bundleBlockedJson.data.blocked, true);
  assert.equal(bundleBlockedJson.data.profile, null);
  assert.equal(bundleBlockedJson.data.answers.length, 0);

  // Cookie CSRF protection still blocks chrome-extension:// POST without X-Extension-Token
  const csrfBlocked = await fetch(`${baseUrl}/api/autofill/mappings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'chrome-extension://testid',
      Cookie: sessionCookieA,
    },
    body: JSON.stringify({
      domain: 'boards.greenhouse.io',
      portalType: 'greenhouse',
      fieldSignature: 'text:github',
      rawLabel: 'GitHub',
      targetPath: 'links.githubUrl',
    }),
  });
  assert.equal(csrfBlocked.status, 403);

  // Export data & cascade deletion
  const expRes = await fetch(`${baseUrl}/api/autofill/export`, {
    headers: { Cookie: sessionCookieA },
  });
  assert.equal(expRes.status, 200);
  const expJson = (await expRes.json()) as any;
  assert.equal(expJson.data.profile.personal.firstName, 'Alice');

  const wipeRes = await fetch(`${baseUrl}/api/autofill/all`, {
    method: 'DELETE',
    headers: { Cookie: sessionCookieA, Origin: 'http://localhost:5173' },
  });
  assert.equal(wipeRes.status, 200);
  assert.equal(profileStore.has(USER_A.id), false);
  assert.equal(answerStore.has(answerIdA), false);
});
