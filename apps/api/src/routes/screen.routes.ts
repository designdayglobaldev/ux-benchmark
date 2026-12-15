import { Router } from 'express';
import {
  getAllScreens,
  getScreenById,
  createScreen,
  updateScreen,
  deleteScreen,
  getUnprocessedScreens,
  analyzeScreen,
  batchAnalyzeScreens,
} from '../controllers/screen.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/unprocessed', requireAdmin, getUnprocessedScreens);
router.post('/batch-analyze', requireAdmin, batchAnalyzeScreens);
router.post('/:id/analyze', requireAdmin, analyzeScreen);
router.get('/', getAllScreens);
router.get('/:id', getScreenById);
router.post('/', requireAdmin, createScreen);
router.put('/:id', requireAdmin, updateScreen);
router.delete('/:id', requireAdmin, deleteScreen);

export default router;
