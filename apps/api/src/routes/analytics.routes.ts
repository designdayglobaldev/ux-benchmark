import { Router } from 'express';
import { getAnalyticsOverview } from '../controllers/analytics.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', requireAdmin, getAnalyticsOverview);

export default router;
