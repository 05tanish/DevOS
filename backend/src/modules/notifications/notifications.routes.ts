import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import * as controller from './notifications.controller';

const router = Router();

router.use(authenticate);

router.get('/', controller.list);
router.post('/read-all', controller.markAllRead);
router.patch('/:id/read', controller.markRead);
router.patch('/:id/dismiss', controller.dismiss);
router.patch('/:id/snooze', controller.snooze);

router.get('/vapid-public-key', controller.getVapidKey);
router.get('/settings', controller.getSettings);
router.patch('/settings', controller.updateSettings);
router.post('/push/subscribe', controller.subscribe);
router.post('/push/unsubscribe', controller.unsubscribeByEndpoint);
router.delete('/push/subscriptions/:id', controller.removeSubscription);
router.post('/test', controller.sendTest);

export default router;
