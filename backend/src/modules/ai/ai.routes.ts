import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { extensionOrSessionAuth } from '../../middleware/extension-auth.middleware';
import { aiLimiter } from '../../middleware/rateLimit.middleware';
import {
  summarizeNote,
  generateMockInterview,
  generateReadme,
  explainDsaConcept,
  suggestSchedule,
  classifyLink,
} from './ai.controller';

const router = Router();

// Extension-compatible link classification endpoint (requires explicit client consent + rate limit)
router.post('/classify-link', extensionOrSessionAuth, aiLimiter, classifyLink);

router.use(authenticate);
router.use(aiLimiter);

router.post('/summarize-note', summarizeNote);
router.post('/mock-interview', generateMockInterview);
router.post('/generate-readme', generateReadme);
router.post('/explain-dsa', explainDsaConcept);
router.post('/schedule', suggestSchedule);

export default router;
