import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';

export interface DetectedFileSignature {
  mimeType: string;
  extension: string;
}

/**
 * Inspect actual magic bytes of an uploaded buffer to prevent MIME/extension spoofing.
 */
export function detectFileSignature(buffer: Buffer): DetectedFileSignature | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { mimeType: 'image/gif', extension: 'gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: 'application/pdf', extension: 'pdf' };
  }

  return null;
}

export function sanitizeOriginalName(name: string): string {
  const base = path.basename(name || 'capture');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'capture';
}

const privateSupabase =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY && env.PRIVATE_SUPABASE_BUCKET
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY)
    : null;

function getPrivateRootDir(): string {
  const root = path.resolve(process.cwd(), env.PRIVATE_STORAGE_DIR || 'private_uploads');
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  }
  return root;
}

function resolveSafeLocalKey(storageKey: string): string {
  const root = getPrivateRootDir();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new AppError('Invalid storage key', 400);
  }
  return resolved;
}

export interface StoredPrivateFile {
  storageProvider: 'local_private' | 'supabase_private';
  storageKey: string;
  mimeType: string;
  size: number;
  sha256: string;
  originalName: string;
}

export async function storePrivateCaptureFile(
  userId: string,
  file: Express.Multer.File,
  allowedMimes: readonly string[]
): Promise<StoredPrivateFile> {
  if (!file?.buffer || file.buffer.length === 0) {
    throw new AppError('Uploaded file is empty.', 400);
  }

  const maxBytes = env.MAX_CAPTURE_BYTES || 10 * 1024 * 1024;
  if (file.size > maxBytes || file.buffer.length > maxBytes) {
    throw new AppError(`File exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB.`, 400);
  }

  const detected = detectFileSignature(file.buffer);
  if (!detected || !allowedMimes.includes(detected.mimeType)) {
    throw new AppError('Unsupported or invalid file signature. Allowed: PNG, JPEG, WebP, GIF, PDF.', 400);
  }

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const now = new Date();
  const monthDir = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const randomId = crypto.randomUUID();
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const storageKey = `${safeUserId}/${monthDir}/${randomId}.${detected.extension}`;
  const originalName = sanitizeOriginalName(file.originalname);

  if (privateSupabase && env.PRIVATE_SUPABASE_BUCKET) {
    const { error } = await privateSupabase.storage
      .from(env.PRIVATE_SUPABASE_BUCKET)
      .upload(storageKey, file.buffer, {
        contentType: detected.mimeType,
        upsert: false,
      });

    if (!error) {
      return {
        storageProvider: 'supabase_private',
        storageKey,
        mimeType: detected.mimeType,
        size: file.buffer.length,
        sha256,
        originalName,
      };
    }
    console.warn('Private Supabase upload failed; checking local private vault fallback.');
  }

  if (env.NODE_ENV === 'production' && env.ALLOW_LOCAL_PRIVATE_STORAGE !== 'true') {
    throw new AppError(
      'Durable private storage (PRIVATE_SUPABASE_BUCKET) is required in production unless ALLOW_LOCAL_PRIVATE_STORAGE=true with a mounted persistent volume.',
      503
    );
  }

  const targetPath = resolveSafeLocalKey(storageKey);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(targetPath, file.buffer, { mode: 0o600 });

  return {
    storageProvider: 'local_private',
    storageKey,
    mimeType: detected.mimeType,
    size: file.buffer.length,
    sha256,
    originalName,
  };
}

export async function readPrivateCaptureFile(
  storageProvider: string,
  storageKey: string
): Promise<Buffer> {
  if (storageProvider === 'supabase_private') {
    if (!privateSupabase || !env.PRIVATE_SUPABASE_BUCKET) throw new AppError('Private media provider is unavailable.', 503);
    const { data, error } = await privateSupabase.storage
      .from(env.PRIVATE_SUPABASE_BUCKET)
      .download(storageKey);
    if (error || !data) {
      throw new AppError('Private media unavailable', 404);
    }
    return Buffer.from(await data.arrayBuffer());
  }

  if (storageProvider !== 'local_private') throw new AppError('Unsupported private media provider.', 503);
  const filePath = resolveSafeLocalKey(storageKey);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Media file not found', 404);
  }
  return fs.readFileSync(filePath);
}

export async function deletePrivateCaptureFile(
  storageProvider: string,
  storageKey: string
): Promise<void> {
  if (storageProvider === 'supabase_private') {
    if (!privateSupabase || !env.PRIVATE_SUPABASE_BUCKET) throw new AppError('Private media provider is unavailable.', 503);
    const { error } = await privateSupabase.storage.from(env.PRIVATE_SUPABASE_BUCKET).remove([storageKey]);
    if (error) throw new AppError('Private media could not be deleted', 503);
    return;
  }

  if (storageProvider !== 'local_private') throw new AppError('Unsupported private media provider.', 503);
  const filePath = resolveSafeLocalKey(storageKey);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
