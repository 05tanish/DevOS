import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos_main';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

let server: http.Server;
let baseUrl = '';
let tokenA = '';
let tokenB = '';

const USER_A = { id: 'enq_user_a', email: 'enq-a@example.com', role: 'USER' };
const USER_B = { id: 'enq_user_b', email: 'enq-b@example.com', role: 'USER' };
const activeSessions = new Map<string, { userId: string; email: string; role: string; expiresAt: Date }>();

const store = {
  enquiries: new Map<string, any>(),
  jobs: new Map<string, any>(),
};

function resetStore() {
  store.enquiries.clear();
  store.jobs.clear();
}

function attachRelations(enquiry: any) {
  const convertedJob = enquiry.convertedJobId ? store.jobs.get(enquiry.convertedJobId) || null : null;
  return {
    ...enquiry,
    convertedJob: convertedJob
      ? {
          id: convertedJob.id,
          company: convertedJob.company,
          role: convertedJob.role,
          status: convertedJob.status,
          appliedDate: convertedJob.appliedDate,
        }
      : null,
  };
}

test.before(async () => {
  const { default: prisma } = await import('../src/config/database');

  prisma.session.findUnique = (async ({ where }: any) => {
    const s = activeSessions.get(where.token);
    return s ? { id: 'sess', token: where.token, ...s } : null;
  }) as any;

  prisma.user.findUnique = (async ({ where }: any) => {
    if (where.id === USER_A.id) return USER_A;
    if (where.id === USER_B.id) return USER_B;
    return null;
  }) as any;

  const emailEnquiryDelegate = {
    create: async ({ data }: any) => {
      const row = {
        id: `enq_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        convertedJobId: null,
        ...data,
      };
      store.enquiries.set(row.id, row);
      return attachRelations(row);
    },
    findMany: async ({ where }: any) => {
      let rows = Array.from(store.enquiries.values()).filter((e) => e.userId === where.userId);
      if (where.status && typeof where.status === 'string') {
        rows = rows.filter((e) => e.status === where.status);
      }
      if (where.OR) {
        const term = String(where.OR[0]?.companyName?.contains || '').toLowerCase();
        rows = rows.filter(
          (e) =>
            e.companyName.toLowerCase().includes(term) ||
            e.hrEmail.toLowerCase().includes(term) ||
            (e.resumeVersion || '').toLowerCase().includes(term) ||
            (e.notes || '').toLowerCase().includes(term)
        );
      }
      return rows.map(attachRelations);
    },
    count: async ({ where }: any) => {
      return Array.from(store.enquiries.values()).filter(
        (e) => e.userId === where.userId && (!where.status || typeof where.status !== 'string' || e.status === where.status)
      ).length;
    },
    findFirst: async ({ where }: any) => {
      const row = store.enquiries.get(where.id);
      if (!row || row.userId !== where.userId) return null;
      return attachRelations(row);
    },
    update: async ({ where, data }: any) => {
      const existing = store.enquiries.get(where.id);
      const next = { ...existing, ...data, updatedAt: new Date() };
      store.enquiries.set(where.id, next);
      return attachRelations(next);
    },
    delete: async ({ where }: any) => {
      const existing = store.enquiries.get(where.id);
      store.enquiries.delete(where.id);
      return existing;
    },
  };

  const jobDelegate = {
    create: async ({ data }: any) => {
      const row = {
        id: `job_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        resume: null,
        contact: null,
        ...data,
      };
      store.jobs.set(row.id, row);
      return row;
    },
    findMany: async ({ where }: any) => {
      return Array.from(store.jobs.values())
        .filter((j) => j.userId === where.userId)
        .map((j) => {
          const sourceEnquiry = Array.from(store.enquiries.values()).find((e) => e.convertedJobId === j.id) || null;
          return {
            ...j,
            sourceEnquiry: sourceEnquiry
              ? {
                  id: sourceEnquiry.id,
                  companyName: sourceEnquiry.companyName,
                  hrEmail: sourceEnquiry.hrEmail,
                  dateSent: sourceEnquiry.dateSent,
                  status: sourceEnquiry.status,
                }
              : null,
          };
        });
    },
    count: async ({ where }: any) =>
      Array.from(store.jobs.values()).filter((j) => j.userId === where.userId).length,
  };

  (prisma as any).emailEnquiry = emailEnquiryDelegate;
  (prisma as any).job = { ...(prisma as any).job, ...jobDelegate };
  (prisma as any).$transaction = async (fn: any) =>
    fn({
      emailEnquiry: emailEnquiryDelegate,
      job: jobDelegate,
      contact: { findFirst: async () => null },
      resume: { findFirst: async () => null },
    });

  // Stub dashboard dependencies for stats separation test
  prisma.task.count = (async () => 0) as any;
  prisma.dsaProblem.count = (async () => 0) as any;
  prisma.dsaRevision.count = (async () => 0) as any;
  prisma.book.findMany = (async () => []) as any;
  prisma.note.count = (async () => 0) as any;
  prisma.reminder.count = (async () => 0) as any;
  prisma.priority.findFirst = (async () => null) as any;
  prisma.profile.findUnique = (async () => ({ gfgUsername: null })) as any;
  prisma.githubActivity.findMany = (async () => []) as any;
  prisma.githubActivity.findFirst = (async () => null) as any;
  prisma.gitHubStats.findUnique = (async () => null) as any;

  const { signToken } = await import('../src/utils/jwt');
  tokenA = signToken({ userId: USER_A.id, email: USER_A.email, role: USER_A.role });
  tokenB = signToken({ userId: USER_B.id, email: USER_B.email, role: USER_B.role });
  activeSessions.set(tokenA, { userId: USER_A.id, email: USER_A.email, role: USER_A.role, expiresAt: new Date(Date.now() + 86400_000) });
  activeSessions.set(tokenB, { userId: USER_B.id, email: USER_B.email, role: USER_B.role, expiresAt: new Date(Date.now() + 86400_000) });

  const { default: app } = await import('../src/app');
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('Email Enquiries enforces auth and strict 9-field schema validation', async () => {
  resetStore();

  const unauthRes = await fetch(`${baseUrl}/api/email-enquiries`);
  assert.equal(unauthRes.status, 401);

  const extraFieldRes = await fetch(`${baseUrl}/api/email-enquiries`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenA}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      companyName: 'Acme Corp',
      hrEmail: 'hr@acme.com',
      extraFieldNotAllowed: 'should fail',
    }),
  });
  assert.equal(extraFieldRes.status, 400);

  const badEmailRes = await fetch(`${baseUrl}/api/email-enquiries`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenA}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      companyName: 'Acme Corp',
      hrEmail: 'not-an-email',
    }),
  });
  assert.equal(badEmailRes.status, 400);
});

test('Email Enquiries CRUD, user isolation, conversion to Job Application, duplicate guard, and separate dashboard stats', async () => {
  resetStore();

  // Create 2 enquiries for User A
  const create1 = await fetch(`${baseUrl}/api/email-enquiries`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Stripe',
      companyWebsite: 'https://stripe.com',
      hrEmail: 'recruiting@stripe.com',
      dateSent: '2026-12-01T00:00:00.000Z',
      resumeAttached: true,
      resumeVersion: 'Backend_v3',
      status: 'REPLIED',
      followUpDate: '2026-12-05T00:00:00.000Z',
      notes: 'HR asked to apply for Backend Intern role.',
    }),
  });
  assert.equal(create1.status, 201);
  const enq1 = ((await create1.json()) as any).data;
  assert.equal(enq1.companyName, 'Stripe');
  assert.equal(enq1.status, 'REPLIED');

  const create2 = await fetch(`${baseUrl}/api/email-enquiries`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Linear',
      hrEmail: 'jobs@linear.app',
      status: 'FOLLOW_UP_REQUIRED',
      resumeAttached: false,
    }),
  });
  assert.equal(create2.status, 201);

  // User B cannot view, update, convert, or delete User A's enquiry
  const getB = await fetch(`${baseUrl}/api/email-enquiries/${enq1.id}`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(getB.status, 404);

  const patchB = await fetch(`${baseUrl}/api/email-enquiries/${enq1.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes: 'hacked' }),
  });
  assert.equal(patchB.status, 404);

  const convertB = await fetch(`${baseUrl}/api/email-enquiries/${enq1.id}/convert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Backend Intern' }),
  });
  assert.equal(convertB.status, 404);

  // User A converts enq1 into a Job Application
  const convertRes = await fetch(`${baseUrl}/api/email-enquiries/${enq1.id}/convert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'Backend Engineering Intern',
      location: 'Remote',
      status: 'APPLIED',
    }),
  });
  assert.equal(convertRes.status, 201);
  const convertedData = ((await convertRes.json()) as any).data;
  assert.equal(convertedData.enquiry.status, 'CONVERTED_TO_APPLICATION');
  assert.equal(convertedData.enquiry.notes, 'HR asked to apply for Backend Intern role.');
  assert.equal(convertedData.enquiry.convertedJobId, convertedData.job.id);
  assert.equal(convertedData.job.company, 'Stripe');
  assert.equal(convertedData.job.jobUrl, 'https://stripe.com');
  assert.equal(convertedData.job.role, 'Backend Engineering Intern');

  // Duplicate conversion is blocked with 409 Conflict
  const dupRes = await fetch(`${baseUrl}/api/email-enquiries/${enq1.id}/convert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Duplicate Role' }),
  });
  assert.equal(dupRes.status, 409);

  // Jobs endpoint exposes traceable link back to sourceEnquiry
  const jobsRes = await fetch(`${baseUrl}/api/jobs`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(jobsRes.status, 200);
  const jobsJson = (await jobsRes.json()) as any;
  assert.equal(jobsJson.data.jobs.length, 1);
  assert.equal(jobsJson.data.jobs[0].sourceEnquiry.id, enq1.id);

  // Dashboard stats keep Job Applications and Email Enquiries strictly separate
  const statsRes = await fetch(`${baseUrl}/api/dashboard/stats`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(statsRes.status, 200);
  const stats = ((await statsRes.json()) as any).data;
  assert.equal(stats.totalJobApplications, 1);
  assert.equal(stats.emailEnquiries.total, 2);
  assert.equal(stats.emailEnquiries.repliesReceived, 0); // enq1 is now CONVERTED_TO_APPLICATION
  assert.equal(stats.emailEnquiries.followUpsRequired, 1);
});
