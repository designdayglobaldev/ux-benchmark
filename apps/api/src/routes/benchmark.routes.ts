import { Router, Request, Response } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { requireAuth } from '../middleware/auth.middleware';
import { aiRateLimiter } from '../middleware/rate-limiter';
import {
  RUBRIC_VERSION,
  getRubricForFlow,
  computeRubricScores,
  type RubricCheckResult,
} from '../services/benchmark-rubric';
import {
  hashImageBuffer,
  getCachedBenchmark,
  saveCachedBenchmark,
} from '../services/benchmark-cache.service';
import {
  getCategoryPeerStats,
  buildBusinessSummary,
} from '../services/benchmark-evidence.service';

const router = Router();

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || 'dummy_to_prevent_crash',
});

function parseBase64Image(input: string): { buffer: Buffer; mediaType: 'image/png' | 'image/jpeg' | 'image/webp' } {
  const match = input.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/i);
  if (match) {
    const rawType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    return {
      buffer: Buffer.from(match[3], 'base64'),
      mediaType: rawType as 'image/png' | 'image/jpeg' | 'image/webp',
    };
  }
  return {
    buffer: Buffer.from(input, 'base64'),
    mediaType: 'image/png',
  };
}

router.post('/analyze', requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const { imageBase64, categoryId, flowName } = req.body as {
      imageBase64?: string;
      categoryId?: string;
      flowName?: string;
    };

    if (!imageBase64) {
      return res.status(400).json({ error: 'imageBase64 is required' });
    }

    const { buffer, mediaType } = parseBase64Image(imageBase64);
    const imageHash = hashImageBuffer(buffer);

    const cached = await getCachedBenchmark(imageHash, RUBRIC_VERSION);
    if (cached) {
      return res.json({ ...(cached as object), cached: true, imageHash });
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({ error: 'ANTHROPIC_API_KEY is not configured' });
    }

    const rubric = getRubricForFlow(flowName);
    const rubricPromptList = rubric
      .map((item) => `- ID: "${item.id}" | Question: ${item.question}`)
      .join('\n');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 2048,
      system: `You are a strict, objective UX auditor. Evaluate the provided UI screenshot against EACH rubric item below.
For each item, return status "PASS", "PARTIAL", or "FAIL" and a brief 1-sentence factual observation.
Do NOT invent scores or numbers. Only evaluate the exact items listed.`,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: buffer.toString('base64'),
              },
            },
            {
              type: 'text',
              text: `Evaluate this screen against these rubric items:\n${rubricPromptList}`,
            },
          ],
        },
      ],
      tools: [
        {
          name: 'submit_rubric_evaluation',
          description: 'Submit the deterministic rubric evaluation',
          input_schema: {
            type: 'object',
            properties: {
              checks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    status: { type: 'string', enum: ['PASS', 'PARTIAL', 'FAIL'] },
                    observation: { type: 'string' },
                  },
                  required: ['id', 'status', 'observation'],
                },
              },
            },
            required: ['checks'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'submit_rubric_evaluation' },
    });

    const toolCall = message.content.find((b: any) => b.type === 'tool_use');
    if (!toolCall || toolCall.type !== 'tool_use') {
      return res.status(502).json({ error: 'AI did not return structured rubric evaluation' });
    }

    const checks: RubricCheckResult[] = (toolCall.input as any).checks || [];
    const scores = computeRubricScores(checks, rubric);
    const peerStats = await getCategoryPeerStats(categoryId, flowName);
    const businessSummary = buildBusinessSummary(scores, checks, rubric, peerStats);

    // Guarded Web Search for Compliance, Security & Regional Standards (max 3 searches)
    let complianceNotes: Array<{ title: string; detail: string; severity: 'high' | 'medium' | 'info' }> = [];
    let citedSources: Array<{ title: string; url: string }> = [];
    try {
      const complianceMsg = await anthropic.messages.create({
        model: 'claude-sonnet-5',
        max_tokens: 1500,
        system: `You are a product compliance & security reviewer. Using web search, check for any regulatory, security, or regional UX rules (e.g., NPCI/UPI, PCI-DSS, GDPR, HIPAA, WCAG) relevant to this "${flowName || 'general'}" screen in "${peerStats.categoryName}".
Return ONLY valid JSON: { "notes": [{ "title": string, "detail": string, "severity": "high"|"medium"|"info" }] }. Max 3 concise notes.`,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: buffer.toString('base64'),
                },
              },
              {
                type: 'text',
                text: `Identify up to 3 concrete compliance, security, or regional standard risks on this screen (for example: exposing account balance upfront, missing recipient confirmation, missing consent/terms).`,
              },
            ],
          },
        ],
        tools: [
          {
            type: 'web_search_20250305',
            name: 'web_search',
            max_uses: 3,
          } as any,
        ],
      });

      const seenUrls = new Set<string>();
      for (const block of complianceMsg.content as any[]) {
        if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
          for (const item of block.content) {
            if (item.url && !seenUrls.has(item.url)) {
              seenUrls.add(item.url);
              citedSources.push({ title: item.title || item.url, url: item.url });
            }
          }
        }
        if (block.type === 'text' && block.text) {
          if (Array.isArray(block.citations)) {
            for (const c of block.citations) {
              if (c.url && !seenUrls.has(c.url)) {
                seenUrls.add(c.url);
                citedSources.push({ title: c.title || c.url, url: c.url });
              }
            }
          }
          const jsonMatch = block.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[0]);
              if (Array.isArray(parsed.notes)) {
                complianceNotes = parsed.notes.slice(0, 3);
              }
            } catch {}
          }
        }
      }
    } catch (webErr) {
      console.warn('Guarded compliance web search skipped:', webErr);
    }

    const payload = {
      rubricVersion: RUBRIC_VERSION,
      flowType: flowName || 'general',
      scores,
      businessSummary,
      peerStats,
      checks,
      complianceNotes,
      citedSources,
    };

    await saveCachedBenchmark({
      imageHash,
      rubricVersion: RUBRIC_VERSION,
      flowType: flowName || 'general',
      categoryId,
      result: payload,
    });

    return res.json({ ...payload, cached: false, imageHash });
  } catch (error: any) {
    console.error('Benchmark analyze error:', error);
    return res.status(500).json({ error: error.message || 'Benchmark analysis failed' });
  }
});

export default router;
