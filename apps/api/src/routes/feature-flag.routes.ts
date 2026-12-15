import { Router } from 'express';
import { getFeatureFlags, updateFeatureFlag } from '../controllers/feature-flag.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getFeatureFlags);
router.patch('/:key', requireAdmin, updateFeatureFlag);

export default router;
