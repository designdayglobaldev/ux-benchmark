import { Router } from 'express';
import { getAllFlows, getFlowById, createFlow, updateFlow, deleteFlow, reorderScreens, reorderAppFlows, publishFlowScreens } from '../controllers/flow.controller';
import { authenticateUser, requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticateUser);

router.get('/', getAllFlows);
router.get('/:id', getFlowById);
router.post('/', requireAdmin, createFlow);
router.put('/:id', requireAdmin, updateFlow);
router.delete('/:id', requireAdmin, deleteFlow);
router.put('/:id/publish-screens', requireAdmin, publishFlowScreens);
router.put('/:id/reorder', requireAdmin, reorderScreens);
router.put('/app/:appId/reorder', requireAdmin, reorderAppFlows);

export default router;
