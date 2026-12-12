/**
 * storage.service.ts
 *
 * Upload/delete strategy (in order):
 *   1. Supabase Storage  — primary
 *   2. Cloudinary        — secondary fallback
 *   3. Local disk        — last-resort fallback
 *
 * Each URL is prefixed with a provider tag so deleteFile knows
 * which SDK to use: "supabase:<url>", "cloudinary:<publicId>", or the
 * raw local path URL (no prefix needed — it matches the backend origin).
 */

import { createClient } from '@supabase/supabase-js';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import fs from 'fs';
import path from 'path';

// ─── WebSocket polyfill for Supabase in Node < 22 ────────────────────────────
if (typeof globalThis.WebSocket === 'undefined') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  globalThis.WebSocket = require('ws') as unknown as typeof WebSocket;
}

// ─── Supabase client ─────────────────────────────────────────────────────────
const supabase =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY)
    : null;

// ─── Cloudinary client ───────────────────────────────────────────────────────
const cloudinaryReady =
  !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

if (cloudinaryReady) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

// ─── Startup logs ────────────────────────────────────────────────────────────
console.log(
  supabase
    ? '⚡ Storage: Supabase primary ready'
    : '⚠️  Storage: Supabase NOT configured (will skip)',
);
console.log(
  cloudinaryReady
    ? '⚡ Storage: Cloudinary secondary ready'
    : '⚠️  Storage: Cloudinary NOT configured (will skip)',
);

// ─── Helpers ─────────────────────────────────────────────────────────────────
const SAFE_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
};

function sanitizeFolderName(folder: string): string {
  const cleaned = folder.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'misc';
}

function uniqueFilename(_originalname: string, mimetype?: string): string {
  const ext = (mimetype && SAFE_MIME_EXTENSIONS[mimetype]) || 'bin';
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
}

function getBackendBase(): string {
  if (env.BACKEND_URL) return env.BACKEND_URL;
  if (env.NODE_ENV === 'production' && process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  }
  return `http://localhost:${env.PORT || 4000}`;
}

// ─── Provider: Supabase ───────────────────────────────────────────────────────
async function uploadToSupabase(
  file: Express.Multer.File,
  folder: string,
): Promise<string | null> {
  if (!supabase) return null;

  const bucket = env.SUPABASE_STORAGE_BUCKET ?? 'devos-files';
  const safeFolder = sanitizeFolderName(folder);
  const filename = uniqueFilename(file.originalname, file.mimetype);
  const fullPath = `${safeFolder}/${filename}`;

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(fullPath, file.buffer, {
        contentType: file.mimetype,
        upsert: true,
      });

    if (error) throw error;

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(fullPath);

    const url = publicUrlData.publicUrl;
    console.log(`✅ [Supabase] Uploaded → ${url}`);
    return url; // raw Supabase URL — no prefix needed, detected by domain
  } catch (err: any) {
    console.warn(`⚠️  [Supabase] Upload failed: ${err?.message ?? err}`);
    return null;
  }
}

// ─── Provider: Cloudinary ─────────────────────────────────────────────────────
async function uploadToCloudinary(
  file: Express.Multer.File,
  folder: string,
): Promise<string | null> {
  if (!cloudinaryReady) return null;

  try {
    const result = await new Promise<{ secure_url: string; public_id: string }>(
      (resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: `devos/${folder}`,
            resource_type: 'raw', // PDFs / arbitrary files
            use_filename: false,
          },
          (err, result) => {
            if (err || !result) return reject(err ?? new Error('No result'));
            resolve(result as { secure_url: string; public_id: string });
          },
        );
        uploadStream.end(file.buffer);
      },
    );

    // Prefix publicId so deleteFile can identify Cloudinary URLs
    const url = `cloudinary:${result.public_id}||${result.secure_url}`;
    console.log(`✅ [Cloudinary] Uploaded → ${result.secure_url} (id: ${result.public_id})`);
    return url;
  } catch (err: any) {
    console.warn(`⚠️  [Cloudinary] Upload failed: ${err?.message ?? err}`);
    return null;
  }
}

// ─── Provider: Local disk ─────────────────────────────────────────────────────
async function uploadToLocal(
  file: Express.Multer.File,
  folder: string,
): Promise<string> {
  const safeFolder = sanitizeFolderName(folder);
  const filename = uniqueFilename(file.originalname, file.mimetype);
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const uploadDir = path.resolve(uploadsRoot, safeFolder);
  if (!uploadDir.startsWith(uploadsRoot + path.sep)) {
    throw new Error('Invalid upload folder');
  }
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(path.join(uploadDir, filename), file.buffer);
  const url = `${getBackendBase()}/uploads/${safeFolder}/${filename}`;
  console.log(`✅ [Local] Saved → ${url}`);
  return url;
}

// ─── Public: uploadFile ───────────────────────────────────────────────────────
export const uploadFile = async (
  file: Express.Multer.File,
  folder: string,
  _requireSupabase: boolean = false, // kept for API compat — no longer throws
): Promise<string> => {
  // 1. Try Supabase
  const supabaseUrl = await uploadToSupabase(file, folder);
  if (supabaseUrl) return supabaseUrl;

  // 2. Try Cloudinary
  const cloudinaryUrl = await uploadToCloudinary(file, folder);
  if (cloudinaryUrl) return cloudinaryUrl;

  // 3. Local disk (always succeeds)
  return uploadToLocal(file, folder);
};

function parseCloudinaryTarget(fileUrl: string): { publicId: string; resourceTypes: Array<'raw' | 'image' | 'video'> } | null {
  if (fileUrl.startsWith('cloudinary:')) {
    const rest = fileUrl.slice('cloudinary:'.length);
    const [rawPublicId, secureUrl = ''] = rest.split('||');
    if (!rawPublicId) return null;
    if (secureUrl.includes('/image/upload/')) return { publicId: rawPublicId, resourceTypes: ['image', 'raw'] };
    if (secureUrl.includes('/video/upload/')) return { publicId: rawPublicId, resourceTypes: ['video', 'raw'] };
    return { publicId: rawPublicId, resourceTypes: ['raw', 'image'] };
  }

  try {
    const parsed = new URL(fileUrl);
    if (!parsed.hostname.endsWith('res.cloudinary.com')) return null;
    const match = parsed.pathname.match(/\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/i);
    if (!match) return null;
    const detectedType = match[1].toLowerCase() as 'image' | 'raw' | 'video';
    const rawIdWithExt = decodeURIComponent(match[2]);
    const publicId = detectedType === 'raw' ? rawIdWithExt : rawIdWithExt.replace(/\.[^/.]+$/, '');
    return {
      publicId,
      resourceTypes: detectedType === 'raw' ? ['raw', 'image'] : [detectedType],
    };
  } catch {
    return null;
  }
}

// ─── Public: deleteFile ───────────────────────────────────────────────────────
export const deleteFile = async (fileUrl: string): Promise<void> => {
  if (!fileUrl) return;

  // ── Cloudinary (both "cloudinary:<id>||<url>" and direct res.cloudinary.com URLs) ──
  const cloudinaryTarget = parseCloudinaryTarget(fileUrl);
  if (cloudinaryTarget) {
    for (const resourceType of cloudinaryTarget.resourceTypes) {
      try {
        const res = await cloudinary.uploader.destroy(cloudinaryTarget.publicId, {
          resource_type: resourceType,
          invalidate: true,
        });
        if (res?.result === 'ok') {
          console.log(`🗑️  [Cloudinary] Deleted (${resourceType}): ${cloudinaryTarget.publicId}`);
          return;
        }
      } catch (err: any) {
        console.error(`❌ [Cloudinary] Delete failed (${resourceType}): ${err?.message ?? err}`);
      }
    }
    return;
  }

  // ── Supabase — URL contains supabase.co domain ──
  if (supabase && fileUrl.includes('supabase.co')) {
    try {
      const bucket = env.SUPABASE_STORAGE_BUCKET ?? 'devos-files';
      const prefix = `/storage/v1/object/public/${bucket}/`;
      const urlObj = new URL(fileUrl);
      const pathname = decodeURIComponent(urlObj.pathname);
      if (pathname.includes(prefix)) {
        const filePath = pathname.split(prefix)[1];
        const { error } = await supabase.storage.from(bucket).remove([filePath]);
        if (error) throw error;
        console.log(`🗑️  [Supabase] Deleted: ${filePath}`);
      }
    } catch (err: any) {
      console.error(`❌ [Supabase] Delete failed: ${err?.message ?? err}`);
    }
    return;
  }

  // ── Local disk ──
  try {
    const backendBase = getBackendBase();
    if (fileUrl.startsWith(backendBase)) {
      const relativePath = fileUrl.replace(backendBase, '').replace(/^\/+/, '');
      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const localPath = path.resolve(process.cwd(), relativePath);
      if (localPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(localPath)) {
        fs.unlinkSync(localPath);
        console.log(`🗑️  [Local] Deleted: ${localPath}`);
      }
    }
  } catch (err: any) {
    console.error(`❌ [Local] Delete failed: ${err?.message ?? err}`);
  }
};

/**
 * Extracts the actual public URL from a stored fileUrl.
 * Cloudinary URLs are stored as "cloudinary:<id>||<url>" — this unwraps them.
 * Supabase and local URLs are returned as-is.
 */
export const resolveFileUrl = (fileUrl: string): string => {
  if (fileUrl?.startsWith('cloudinary:')) {
    return fileUrl.split('||')[1] ?? fileUrl;
  }
  return fileUrl;
};
