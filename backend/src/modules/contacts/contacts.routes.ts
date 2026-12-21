import { Router } from 'express';
import { extensionOrSessionAuth } from '../../middleware/extension-auth.middleware';
import { contactsController } from './contacts.controller';

const router = Router();

// All routes accept session cookie/JWT or Chrome extension X-Extension-Token
router.use(extensionOrSessionAuth);

// Contact CRUD
router.post('/', contactsController.create);
router.get('/', contactsController.list);
router.get('/check-duplicate', contactsController.checkDuplicate);
router.post('/extract-linkedin', contactsController.extractFromLinkedIn);
router.get('/:id', contactsController.getOne);
router.put('/:id', contactsController.update);
router.delete('/:id', contactsController.remove);

export default router;
