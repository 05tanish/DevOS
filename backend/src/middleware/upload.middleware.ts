import multer from 'multer';
import path from 'path';
import { AppError } from './error.middleware';

const ALLOWED_MIME_TO_EXTS: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt', '.md'],
  'text/markdown': ['.md', '.markdown'],
  'text/html': ['.html', '.htm'],
};

function validateUploadFile(file: Express.Multer.File, cb: multer.FileFilterCallback) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const validExts = ALLOWED_MIME_TO_EXTS[file.mimetype];
  if (!validExts || (ext && !validExts.includes(ext))) {
    return cb(new Error(`Invalid or mismatched file type (${file.mimetype}).`));
  }
  return cb(null, true);
}

// Keep files in memory until the route validates and explicitly persists them.
// Provider-backed Multer storage caused premature uploads and left routes without `buffer`.
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => validateUploadFile(file, cb),
});

// Helper for single file upload — rejects invalid/failed uploads with 400 instead of silently continuing
export const uploadSingle = (fieldName: string) => {
  const multerMiddleware = upload.single(fieldName);

  return (req: any, res: any, next: any) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) {
        req.file = undefined;
        return next(new AppError(err.message || 'File upload validation failed.', 400));
      }
      next();
    });
  };
};

// Helper for multiple files upload — rejects invalid/failed uploads cleanly
export const uploadArray = (fieldName: string, maxCount: number = 5) => {
  const multerMiddleware = upload.array(fieldName, maxCount);

  return (req: any, res: any, next: any) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) {
        (req as any).files = [];
        return next(new AppError(err.message || 'File upload validation failed.', 400));
      }
      next();
    });
  };
};

/**
 * Memory-only multer upload (bypasses Cloudinary entirely).
 * Use this for routes that handle storage via Supabase/local storage service.
 * The file will be available as req.file with a .buffer property.
 */
export const uploadSingleMemory = (fieldName: string) => upload.single(fieldName);

