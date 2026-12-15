import { Router } from 'express';
import {
  getAllUiElements,
  getUiElementById,
  createUiElement,
  updateUiElement,
  deleteUiElement,
  migrateUiElement,
} from '../controllers/uiElement.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', getAllUiElements);
router.get('/:id', getUiElementById);
router.post('/', requireAdmin, createUiElement);
router.put('/:id', requireAdmin, updateUiElement);
router.delete('/:id', requireAdmin, deleteUiElement);
router.post('/:id/migrate', requireAdmin, migrateUiElement);

export default router;
