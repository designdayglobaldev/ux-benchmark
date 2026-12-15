import { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { getAiUsage } from '../services/ai-usage.service';

export const getMyQuota = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id as string | undefined;
    
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { limit, usage } = await getAiUsage(userId);
    
    // Also fetch their tier
    const user = await prisma.clientUser.findUnique({
      where: { id: userId }
    });

    res.status(200).json({
      tier: user?.tier || 'FREE',
      limit,
      usage: usage ? usage.promptsUsed : 0
    });
  } catch (error) {
    console.error('Error fetching my quota:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
