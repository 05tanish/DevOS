import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import * as c from './email-enquiries.controller';

const router = Router();

router.use(authenticate);

router.get('/', c.list);
router.post('/', c.create);
router.get('/:id', c.getOne);
router.patch('/:id', c.update);
router.delete('/:id', c.remove);
router.post('/:id/convert', c.convert);

export default router;
