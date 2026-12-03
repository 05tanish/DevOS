import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth.middleware';
import { aiLimiter } from '../../middleware/rateLimit.middleware';
import { env } from '../../config/env';
import * as controller from './capture.controller';

const router = Router();

const captureUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_CAPTURE_BYTES || 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported capture file type. Allowed: JPEG, PNG, WebP, GIF, PDF.'));
    }
  },
});

const handleCaptureUpload = (req: Request, res: Response, next: NextFunction) => {
  captureUpload.single('file')(req, res, (err: any) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'File upload validation failed',
      });
    }
    return next();
  });
};

router.use(authenticate);

router.get('/', controller.list);
router.post('/', aiLimiter, handleCaptureUpload, controller.uploadAndExtract);
router.get('/:id', controller.getOne);
router.get('/:id/media', controller.streamMedia);
router.post('/:id/retry', aiLimiter, controller.retryExtraction);
router.post('/:id/confirm', controller.confirmSave);
router.delete('/:id', controller.remove);

export default router;
