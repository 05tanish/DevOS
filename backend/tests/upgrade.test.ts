import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Ensure required env vars exist for module imports that validate env on load
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';

test('private-storage: magic byte detection accepts valid image/PDF signatures and rejects spoofed files', async () => {
  const { detectFileSignature, sanitizeOriginalName } = await import('../src/services/private-storage.service');

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  assert.deepEqual(detectFileSignature(png), { mimeType: 'image/png', extension: 'png' });

  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.deepEqual(detectFileSignature(jpg), { mimeType: 'image/jpeg', extension: 'jpg' });

  const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n', 'ascii');
  assert.deepEqual(detectFileSignature(pdf), { mimeType: 'application/pdf', extension: 'pdf' });

  const webp = Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP', 'ascii')]);
  assert.deepEqual(detectFileSignature(webp), { mimeType: 'image/webp', extension: 'webp' });

  const spoofedShell = Buffer.from('#!/bin/sh\nrm -rf /\n', 'utf8');
  assert.equal(detectFileSignature(spoofedShell), null);

  assert.equal(sanitizeOriginalName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeOriginalName('my resume (final).pdf'), 'my_resume__final_.pdf');
});

test('capture schemas: validate extraction envelope and save confirmation payloads', async () => {
  const { ExtractionEnvelopeSchema, ConfirmCaptureSaveSchema } = await import('../src/modules/capture/capture.schema');

  const validEnvelope = ExtractionEnvelopeSchema.safeParse({
    detectedCategory: 'DSA',
    confidence: 0.9,
    title: 'Two Sum',
    dsa: {
      problemTitle: 'Two Sum',
      platform: null,
      difficulty: 'EASY',
      sourceUrl: null,
    },
  });
  assert.equal(validEnvelope.success, true);

  const invalidSave = ConfirmCaptureSaveSchema.safeParse({
    targetType: 'JOB',
    company: '',
    role: 'SWE',
  });
  assert.equal(invalidSave.success, false);

  const validTaskSave = ConfirmCaptureSaveSchema.safeParse({
    targetType: 'TASK',
    title: 'Follow up with recruiter',
    priority: 'MEDIUM',
  });
  assert.equal(validTaskSave.success, true);
});

test('notifications: timezone validation, overnight quiet hours, and minimal generic push payloads', async () => {
  const {
    isValidTimeZone,
    isWithinQuietHours,
    buildGenericPushPayload,
  } = await import('../src/modules/notifications/timezone.util');

  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Invalid/Zone'), false);

  // 23:00 UTC is inside 22:30 -> 07:30 overnight quiet window
  const lateUtc = new Date('2026-12-03T23:00:00Z');
  assert.equal(isWithinQuietHours(lateUtc, 'UTC', '22:30', '07:30'), true);

  // 12:00 UTC is outside 22:30 -> 07:30
  const noonUtc = new Date('2026-12-03T12:00:00Z');
  assert.equal(isWithinQuietHours(noonUtc, 'UTC', '22:30', '07:30'), false);

  // Generic push payload never exposes sensitive paths or arbitrary external URLs
  const payload = buildGenericPushPayload('INTERVIEW_DATE', 'https://evil.example/phish');
  assert.equal(payload.url, '/jobs');
  assert.match(payload.title, /^DevOS/);
});

test('assistant registry: allowlist, confirmation gates, and strict Zod argument validation', async () => {
  const { ASSISTANT_TOOLS } = await import('../src/modules/assistant/assistant.registry');

  // High-impact actions must require confirmation
  assert.equal(ASSISTANT_TOOLS.delete_task.requiresConfirmation, true);
  assert.equal(ASSISTANT_TOOLS.delete_task.riskLevel, 'WRITE_HIGH');
  assert.equal(ASSISTANT_TOOLS.update_job_stage.requiresConfirmation, true);
  assert.equal(ASSISTANT_TOOLS.update_job_stage.riskLevel, 'WRITE_HIGH');

  // Read-only tools do not require confirmation
  assert.equal(ASSISTANT_TOOLS.list_tasks.requiresConfirmation, false);
  assert.equal(ASSISTANT_TOOLS.get_dsa_revisions.requiresConfirmation, false);

  // Arbitrary unlisted tools do not exist
  assert.equal((ASSISTANT_TOOLS as Record<string, unknown>)['execute_sql'], undefined);
  assert.equal((ASSISTANT_TOOLS as Record<string, unknown>)['run_shell'], undefined);

  // Reject invalid tool input
  const badTask = ASSISTANT_TOOLS.create_task.inputSchema.safeParse({ title: '' });
  assert.equal(badTask.success, false);

  const badStage = ASSISTANT_TOOLS.update_job_stage.inputSchema.safeParse({
    id: 'job_1',
    status: 'HACKED',
  });
  assert.equal(badStage.success, false);
});

test('PWA artifacts: manifest, icons, offline page, and safe service worker rules', () => {
  const publicDir = path.resolve(process.cwd(), '../frontend/public');
  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'site.webmanifest'), 'utf8'));

  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  assert.ok(manifest.icons.some((i: any) => i.purpose === 'maskable' && i.sizes === '512x512'));
  assert.ok(manifest.icons.some((i: any) => i.sizes === '192x192'));

  for (const iconPath of [
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png',
    'offline.html',
    'sw.js',
  ]) {
    assert.equal(fs.existsSync(path.join(publicDir, iconPath)), true, `Missing ${iconPath}`);
  }

  const swSource = fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8');
  assert.match(swSource, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(swSource, /url\.pathname\.startsWith\('\/uploads\/'\)/);
  assert.match(swSource, /SKIP_WAITING/);
  assert.match(swSource, /notificationclick/);
  assert.match(swSource, /function safeAppUrl/);
  assert.match(swSource, /url\.origin !== self\.location\.origin/);
  assert.match(swSource, /value\.startsWith\('\/\/'\)/);
});
