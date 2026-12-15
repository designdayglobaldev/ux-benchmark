import { Router } from 'express';
import { getAllApps, getAppById, createApp, updateApp, deleteApp } from '../controllers/app.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getAllApps);
router.get('/:id', getAppById);
router.post('/', requireAdmin, createApp);
router.put('/:id', requireAdmin, updateApp);
router.delete('/:id', requireAdmin, deleteApp);

export default router;
