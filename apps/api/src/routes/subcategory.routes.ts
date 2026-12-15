import { Router } from 'express';
import {
  getAllSubcategories,
  getSubcategoryById,
  createSubcategory,
  updateSubcategory,
  deleteSubcategory,
  migrateSubcategory,
} from '../controllers/subcategory.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getAllSubcategories);
router.get('/:id', getSubcategoryById);
router.post('/', requireAdmin, createSubcategory);
router.put('/:id', requireAdmin, updateSubcategory);
router.delete('/:id', requireAdmin, deleteSubcategory);
router.post('/:id/migrate', requireAdmin, migrateSubcategory);

export default router;
