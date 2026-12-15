import { Router } from 'express';
import { initiateMobbinAuth, mobbinCallback, searchMobbinScreens, getMobbinStatus } from '../controllers/mobbin.controller';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

// Start the OAuth flow
router.get('/auth', requireAdmin, initiateMobbinAuth);

// OAuth callback to receive the authorization code (validated via PKCE state)
router.get('/callback', mobbinCallback);

// Get connection status
router.get('/status', requireAdmin, getMobbinStatus);

// Example endpoint to use the MCP connection after authentication
router.post('/search', requireAdmin, searchMobbinScreens);

export default router;
