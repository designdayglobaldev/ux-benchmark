import { Router } from 'express';
import {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  migrateCategory,
} from '../controllers/category.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getAllCategories);
router.get('/:id', getCategoryById);
router.post('/', requireAdmin, createCategory);
router.put('/:id', requireAdmin, updateCategory);
router.delete('/:id', requireAdmin, deleteCategory);
router.post('/:id/migrate', requireAdmin, migrateCategory);

export default router;
