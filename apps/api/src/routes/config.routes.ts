import { Router } from 'express';
import { getTierConfigs, updateTierConfig } from '../controllers/config.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.use(requireAdmin);
router.get('/tiers', getTierConfigs);
router.put('/tiers/:tier', updateTierConfig);

export default router;
