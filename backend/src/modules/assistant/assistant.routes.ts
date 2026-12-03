import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { aiLimiter } from '../../middleware/rateLimit.middleware';
import * as controller from './assistant.controller';

const router = Router();

router.use(authenticate);

router.get('/tools', controller.listTools);
router.get('/actions', controller.listActions);
router.get('/conversations', controller.listConversations);
router.get('/conversations/:id', controller.getConversation);
router.delete('/conversations/:id', controller.deleteConversation);
router.post('/message', aiLimiter, controller.sendMessage);
router.post('/actions/:actionId/resolve', controller.resolveAction);

export default router;
