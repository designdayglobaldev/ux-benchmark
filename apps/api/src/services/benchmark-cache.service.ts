import crypto from 'crypto';
import { prisma } from '../db/prisma';

export function hashImageBuffer(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function getCachedBenchmark(imageHash: string, rubricVersion: string) {
  try {
    const cached = await prisma.benchmarkCache.findUnique({
      where: {
        imageHash_rubricVersion: { imageHash, rubricVersion },
      },
    });
    return cached?.result ?? null;
  } catch (err) {
    console.warn('BenchmarkCache read failed (continuing without cache):', err);
    return null;
  }
}

export async function saveCachedBenchmark(params: {
  imageHash: string;
  rubricVersion: string;
  flowType: string;
  categoryId?: string;
  result: any;
}) {
  try {
    await prisma.benchmarkCache.upsert({
      where: {
        imageHash_rubricVersion: {
          imageHash: params.imageHash,
          rubricVersion: params.rubricVersion,
        },
      },
      update: {
        result: params.result,
        flowType: params.flowType,
        categoryId: params.categoryId ?? null,
      },
      create: {
        imageHash: params.imageHash,
        rubricVersion: params.rubricVersion,
        flowType: params.flowType,
        categoryId: params.categoryId ?? null,
        result: params.result,
      },
    });
  } catch (err) {
    console.warn('BenchmarkCache write failed:', err);
  }
}
