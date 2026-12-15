import { Router } from 'express';
import {
  createAppRequest,
  getAppRequests,
  updateAppRequest,
  deleteAppRequest,
} from '../controllers/app-request.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

// Public route to submit an app request
router.post('/', createAppRequest);

// Admin routes to manage app requests
router.get('/', requireAdmin, getAppRequests);
router.put('/:id', requireAdmin, updateAppRequest);
router.delete('/:id', requireAdmin, deleteAppRequest);

export default router;
