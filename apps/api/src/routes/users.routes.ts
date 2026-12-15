import { Router } from 'express';
import { getClientUsers, updateClientTier } from '../controllers/users.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.use(requireAdmin);
router.get('/', getClientUsers);
router.put('/:id/tier', updateClientTier);

export default router;
