import { Router } from 'express';
import { createWorkspace, getWorkspaces, inviteToWorkspace, deleteWorkspace } from '../controllers/workspace.controller';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAuth);

router.post('/', createWorkspace);
router.get('/user/:userId', getWorkspaces);
router.post('/:id/invite', inviteToWorkspace);
router.delete('/:id', deleteWorkspace);

export default router;
