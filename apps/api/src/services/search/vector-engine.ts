import { prisma } from '../../db/prisma';
import type { RetrievedApp } from './types';

const getVoyageApiKey = () => process.env.VOYAGE_API_KEY || '';

export interface DenseSeedScreen {
  id: string;
  name: string;
  appName: string;
  similarity: number;
}

export class VectorEngine {
  /**
   * Embed query text using Voyage Multimodal 3 to match the ScreenEmbedding multimodal space
   */
  public static async embedQuery(queryText: string): Promise<number[]> {
    const apiKey = getVoyageApiKey();
    if (!apiKey) {
      throw new Error('VOYAGE_API_KEY is not configured');
    }

    // Call multimodalembeddings to match the indexed vectors in ScreenEmbedding
    for (let attempt = 1; attempt <= 4; attempt++) {
      const res = await fetch('https://api.voyageai.com/v1/multimodalembeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'voyage-multimodal-3',
          inputs: [
            {
              content: [{ type: 'text', text: queryText.trim() }],
            },
          ],
        }),
      });

      if (res.status === 429 && attempt < 4) {
        await new Promise((r) => setTimeout(r, 25000));
        continue;
      }

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Voyage AI multimodal embedding error: ${err}`);
      }

      const data = await res.json();
      return data.data[0].embedding;
    }

    throw new Error('Voyage AI multimodal embedding error: exceeded 429 retries');
  }

  /**
   * Dense vector search on AppEmbedding
   */
  public static async searchApps(vectorJson: string, limit: number = 8): Promise<RetrievedApp[]> {
    try {
      const rows: any = await prisma.$queryRawUnsafe(
        `
        SELECT 
          a."id",
          a."name",
          a."slug",
          COALESCE(c."title", 'Finance & Banking') as "category",
          1 - (ae."embedding" <=> $1::vector) AS "similarity"
        FROM "AppEmbedding" ae
        JOIN "App" a ON ae."appId" = a."id"
        LEFT JOIN "Category" c ON a."categoryId" = c."id"
        ORDER BY ae."embedding" <=> $1::vector ASC
        LIMIT $2;
        `,
        vectorJson,
        limit
      );

      return (rows || []).map((a: any) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        category: a.category,
        similarity: Number(a.similarity) || 0,
      }));
    } catch (err) {
      console.warn('[VectorEngine.searchApps] Error:', err);
      return [];
    }
  }

  /**
   * Dense vector search on ScreenEmbedding to find initial anchor screens
   */
  public static async searchAnchorScreens(vectorJson: string, limit: number = 16): Promise<DenseSeedScreen[]> {
    try {
      const rows: any = await prisma.$queryRawUnsafe(
        `
        SELECT 
          s."id",
          s."name",
          a."name" as "appName",
          1 - (se."embedding" <=> $1::vector) AS "similarity"
        FROM "ScreenEmbedding" se
        JOIN "Screen" s ON se."screenId" = s."id"
        JOIN "App" a ON s."appId" = a."id"
        ORDER BY se."embedding" <=> $1::vector ASC
        LIMIT $2;
        `,
        vectorJson,
        limit
      );

      return (rows || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        appName: s.appName,
        similarity: Number(s.similarity) || 0,
      }));
    } catch (err) {
      console.warn('[VectorEngine.searchAnchorScreens] Error:', err);
      return [];
    }
  }
}

