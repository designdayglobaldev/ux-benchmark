import { Router } from 'express';
import { 
  registerWaitlist, 
  approveUser, 
  getWaitlist, 
  rejectUser,
  getApprovalSettings,
  updateApprovalSettings
} from '../controllers/auth.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.post('/waitlist', registerWaitlist);
router.get('/waitlist', requireAdmin, getWaitlist);
router.post('/approve', requireAdmin, approveUser);
router.post('/reject', requireAdmin, rejectUser);
router.get('/approval-settings', requireAdmin, getApprovalSettings);
router.post('/approval-settings', requireAdmin, updateApprovalSettings);

export default router;
