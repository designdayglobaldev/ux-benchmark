import { Router } from 'express';
import { benchmarkRAGHandler } from '../controllers/ai-rag.controller';
import { validateRequest, AIBenchmarkRAGSchema } from '../middleware/validate';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// Multimodal RAG Benchmark Audit
router.post('/benchmark-rag', requireAuth, validateRequest(AIBenchmarkRAGSchema), benchmarkRAGHandler);

export default router;
