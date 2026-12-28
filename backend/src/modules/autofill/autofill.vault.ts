import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { decryptBuffer, encryptBuffer } from './autofill.crypto';

export const ALLOWED_AUTOFILL_DOC_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const;

const privateSupabase =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY && env.PRIVATE_SUPABASE_BUCKET
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY)
    : null;

function getAutofillVaultDir(): string {
  const root = path.resolve(process.cwd(), env.PRIVATE_STORAGE_DIR || 'private_uploads', 'autofill');
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  }
  return root;
}

function resolveSafeKey(storageKey: string): string {
  const root = getAutofillVaultDir();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new AppError('Invalid autofill storage key', 400);
  }
  return resolved;
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name || 'document');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
}

/**
 * Inspect magic bytes strictly before trusting file MIME type or extension.
 */
export function detectDocumentType(
  buffer: Buffer,
  declaredMime?: string,
  originalName?: string
): { mimeType: string; extension: string } | null {
  if (!buffer || buffer.length < 5) return null;

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: 'application/pdf', extension: 'pdf' };
  }

  // DOCX: ZIP PK\x03\x04 containing Word OOXML markers (word/ or [Content_Types].xml)
  if (
    buffer.length >= 30 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    const snippet = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1');
    if (snippet.includes('word/') || snippet.includes('[Content_Types].xml')) {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        extension: 'docx',
      };
    }
  }

  // Plain text cover letters / notes (.txt): disallow null bytes and HTML/SVG tags
  const ext = path.extname(originalName || '').toLowerCase();
  if ((declaredMime === 'text/plain' || ext === '.txt') && !buffer.includes(0x00)) {
    const textPreview = buffer.subarray(0, Math.min(buffer.length, 2048)).toString('utf8').toLowerCase();
    if (!textPreview.includes('<script') && !textPreview.includes('<svg') && !textPreview.includes('<html')) {
      return { mimeType: 'text/plain', extension: 'txt' };
    }
  }

  return null;
}

export interface StoredVaultDoc {
  storageProvider: 'local_private' | 'supabase_private';
  storageKey: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  fileName: string;
  isEncrypted: boolean;
}

export async function storeEncryptedDocument(
  userId: string,
  file: Express.Multer.File
): Promise<StoredVaultDoc> {
  if (!file?.buffer || file.buffer.length === 0) {
    throw new AppError('Uploaded document is empty.', 400);
  }
  const maxBytes = 8 * 1024 * 1024; // 8MB max for portal compatibility
  if (file.size > maxBytes || file.buffer.length > maxBytes) {
    throw new AppError('Document exceeds maximum size of 8MB.', 400);
  }

  const detected = detectDocumentType(file.buffer, file.mimetype, file.originalname);
  if (!detected || !ALLOWED_AUTOFILL_DOC_MIMES.includes(detected.mimeType as any)) {
    throw new AppError('Unsupported or spoofed file. Allowed formats: PDF, DOCX, TXT.', 400);
  }

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const encryptedBytes = encryptBuffer(file.buffer);
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const storageKey = `${safeUserId}/${crypto.randomUUID()}.${detected.extension}.enc`;
  const fileName = sanitizeFileName(file.originalname);

  if (privateSupabase && env.PRIVATE_SUPABASE_BUCKET) {
    const { error } = await privateSupabase.storage
      .from(env.PRIVATE_SUPABASE_BUCKET)
      .upload(`autofill/${storageKey}`, encryptedBytes, {
        contentType: 'application/octet-stream',
        upsert: false,
      });
    if (!error) {
      return {
        storageProvider: 'supabase_private',
        storageKey: `autofill/${storageKey}`,
        mimeType: detected.mimeType,
        fileSize: file.buffer.length,
        sha256,
        fileName,
        isEncrypted: true,
      };
    }
  }

  if (env.NODE_ENV === 'production' && env.ALLOW_LOCAL_PRIVATE_STORAGE !== 'true') {
    throw new AppError(
      'Durable private vault storage (PRIVATE_SUPABASE_BUCKET) is required in production unless ALLOW_LOCAL_PRIVATE_STORAGE=true with a mounted persistent volume.',
      503
    );
  }

  const targetPath = resolveSafeKey(storageKey);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(targetPath, encryptedBytes, { mode: 0o600 });

  return {
    storageProvider: 'local_private',
    storageKey,
    mimeType: detected.mimeType,
    fileSize: file.buffer.length,
    sha256,
    fileName,
    isEncrypted: true,
  };
}

export async function readVaultDocument(
  storageProvider: string,
  storageKey: string,
  isEncrypted: boolean
): Promise<Buffer> {
  let raw: Buffer;

  if (storageProvider === 'supabase_private') {
    if (!privateSupabase || !env.PRIVATE_SUPABASE_BUCKET) throw new AppError('Vault storage provider is unavailable.', 503);
    const { data, error } = await privateSupabase.storage
      .from(env.PRIVATE_SUPABASE_BUCKET)
      .download(storageKey);
    if (error || !data) {
      throw new AppError('Document not found in private vault.', 404);
    }
    raw = Buffer.from(await data.arrayBuffer());
  } else {
    if (storageProvider !== 'local_private') throw new AppError('Unsupported vault storage provider.', 503);
    const localPath = resolveSafeKey(storageKey);
    if (!fs.existsSync(localPath)) {
      throw new AppError('Document file missing on server.', 404);
    }
    raw = fs.readFileSync(localPath);
  }

  return isEncrypted ? decryptBuffer(raw) : raw;
}

export async function deleteVaultDocument(
  storageProvider: string,
  storageKey: string
): Promise<void> {
  if (storageProvider === 'supabase_private') {
    if (!privateSupabase || !env.PRIVATE_SUPABASE_BUCKET) throw new AppError('Vault storage provider is unavailable.', 503);
    const { error } = await privateSupabase.storage.from(env.PRIVATE_SUPABASE_BUCKET).remove([storageKey]);
    if (error) throw new AppError('Vault document could not be deleted.', 503);
    return;
  }
  if (storageProvider !== 'local_private') throw new AppError('Unsupported vault storage provider.', 503);
  const localPath = resolveSafeKey(storageKey);
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}
