import { Router } from 'express';
import {
  getAllPatterns,
  getPatternById,
  createPattern,
  updatePattern,
  deletePattern,
  migratePattern,
} from '../controllers/pattern.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getAllPatterns);
router.get('/:id', getPatternById);
router.post('/', requireAdmin, createPattern);
router.put('/:id', requireAdmin, updatePattern);
router.delete('/:id', requireAdmin, deletePattern);
router.post('/:id/migrate', requireAdmin, migratePattern);

export default router;
