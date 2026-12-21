import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth.middleware';
import { extensionOrSessionAuth } from '../../middleware/extension-auth.middleware';
import { aiLimiter } from '../../middleware/rateLimit.middleware';
import { AppError } from '../../middleware/error.middleware';
import * as ctrl from './autofill.controller';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Unsupported document format. Allowed: PDF, DOCX, TXT.', 400));
    }
  },
});

// Endpoints accessible both by DevOS Web (cookie JWT) and Chrome Extension (X-Extension-Token)
router.get('/extension-bundle', extensionOrSessionAuth, ctrl.getExtensionBundle);
router.post('/mappings', extensionOrSessionAuth, ctrl.upsertMapping);
router.post('/site-policies', extensionOrSessionAuth, ctrl.upsertSitePolicy);
router.get('/documents/:id/file', extensionOrSessionAuth, ctrl.downloadDocument);
router.post('/audit/fill', extensionOrSessionAuth, ctrl.recordFillAudit);
router.post('/ai/draft-answer', extensionOrSessionAuth, aiLimiter, ctrl.draftAnswer);

// Endpoints strictly for authenticated DevOS Web session
router.use(authenticate);

router.get('/profile', ctrl.getProfile);
router.put('/profile', ctrl.saveProfile);
router.post('/profile/import-devos', ctrl.importFromDevOS);
router.get('/export', ctrl.exportAll);
router.delete('/all', ctrl.deleteAll);

router.get('/answers', ctrl.listAnswers);
router.post('/answers', ctrl.upsertAnswer);
router.delete('/answers/:id', ctrl.deleteAnswer);

router.get('/mappings', ctrl.listMappings);
router.delete('/mappings/:id', ctrl.deleteMapping);

router.get('/site-policies', ctrl.listSitePolicies);
router.delete('/site-policies/:id', ctrl.deleteSitePolicy);

router.get('/documents', ctrl.listDocuments);
router.post('/documents', upload.single('file'), ctrl.uploadDocument);
router.patch('/documents/:id/default', ctrl.setDocumentDefault);
router.delete('/documents/:id', ctrl.deleteDocument);

router.get('/audit', ctrl.listAuditHistory);

export default router;
