import 'dotenv/config';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createClient } from '@supabase/supabase-js';
import Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { prisma } from '../db/prisma';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || 'dummy_to_prevent_crash',
});

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder-key'
);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function readStore() {
  const integration = await prisma.integration.findUnique({ where: { provider: 'MOBBIN' } });
  if (integration && integration.config) {
    return integration.config as any;
  }
  return { mobbinClientConfig: {}, mobbinTokens: {} };
}

async function writeStore(data: any) {
  const store = await readStore();
  const merged = { ...store, ...data };
  await prisma.integration.upsert({
    where: { provider: 'MOBBIN' },
    update: { config: merged },
    create: { provider: 'MOBBIN', config: merged },
  });
}

async function refreshMobbinToken(store: any): Promise<any> {
  if (!store.mobbinTokens?.refreshToken) {
    throw new Error('No refresh token available. Please reconnect Mobbin in Admin Settings.');
  }

  const dcrMetaRes = await fetch('https://api.mobbin.com/.well-known/oauth-protected-resource/mcp');
  const dcrMeta = await dcrMetaRes.json();
  const authServerUrl = dcrMeta.authorization_servers?.[0] || 'https://api.mobbin.com';
  const authMetaRes = await fetch(`${authServerUrl}/.well-known/oauth-authorization-server`);
  const authMeta = await authMetaRes.json();

  const tokenRes = await fetch(authMeta.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: store.mobbinClientConfig?.clientId!,
      refresh_token: store.mobbinTokens.refreshToken,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Token refresh failed: ${errText}`);
  }

  const tokenData = await tokenRes.json();
  const newTokens = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || store.mobbinTokens.refreshToken,
  };

  await writeStore({ mobbinTokens: newTokens });
  return newTokens;
}

function isCreditError(error: any): boolean {
  const msg = (error?.message || '').toLowerCase();
  return (
    error?.status === 429 ||
    error?.status === 402 ||
    msg.includes('credit') ||
    msg.includes('balance') ||
    msg.includes('billing') ||
    msg.includes('quota') ||
    msg.includes('fund')
  );
}

async function checkClaudeCredits() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn('ANTHROPIC_API_KEY is not set. Skipping AI analysis.');
    return false;
  }
  try {
    await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 1,
      messages: [{ role: 'user', content: 'ping' }],
    });
    return true;
  } catch (error: any) {
    if (isCreditError(error)) {
      throw new Error('Claude AI credits expired! Please recharge your Anthropic account before uploading.');
    }
    throw error;
  }
}

async function callMobbinSearchFlows(store: any, appName: string, platform: string, limit: number, page = 1) {
  const runTool = async (accessToken: string) => {
    const transport = new StreamableHTTPClientTransport(new URL('https://api.mobbin.com/mcp'), {
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const client = new Client({ name: 'github-action-importer', version: '1.0.0' }, { capabilities: {} });
    try {
      await client.connect(transport);
      const result = await client.callTool({
        name: 'search_flows',
        arguments: { query: appName, platform, limit, page },
      });
      await client.close();
      return result.content as any[];
    } catch (err) {
      try {
        await client.close();
      } catch {}
      throw err;
    }
    if (aiJobs.length > 0) {
      console.log(`[AI Cost] Flow "${flowName}" (${aiJobs.length} screens): $${flowCost.toFixed(4)}`);
    }
  };

  try {
    return await runTool(store.mobbinTokens.accessToken);
  } catch (mcpError: any) {
    if (
      mcpError?.message?.includes('unauthorized') ||
      mcpError?.message?.includes('expired access token') ||
      mcpError?.code === 401
    ) {
      console.log('Mobbin access token expired. Attempting to refresh...');
      try {
        const newTokens = await refreshMobbinToken(store);
        return await runTool(newTokens.accessToken);
      } catch (refreshErr) {
        console.error('Refresh failed:', refreshErr);
        throw new Error('Mobbin session expired. Please disconnect and reconnect your Mobbin account in Admin Settings.');
      }
    }
    throw mcpError;
  }
}

async function downloadImageWithRetry(url: string): Promise<Buffer | null> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const imgRes = await fetch(url);
      if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status}`);
      const arrayBuffer = await imgRes.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (err) {
      if (attempt === 2) {
        console.error(`Failed to download image after 2 attempts: ${url}`, err);
        return null;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (aiJobs.length > 0) {
      console.log(`[AI Cost] Flow "${flowName}" (${aiJobs.length} screens): $${flowCost.toFixed(4)}`);
    }
  }
  return null;
}

async function main() {
  const appName = process.env.TARGET_APP_NAME?.trim();
  const platform = (process.env.TARGET_PLATFORM || 'web').trim();
  const limit = Math.min(Number(process.env.FLOW_LIMIT || 10), 10);

  if (!appName) {
    throw new Error('TARGET_APP_NAME environment variable is required.');
  }

  console.log(`Starting Mobbin full-app import for "${appName}" (${platform})...`);

  const store = await readStore();
  if (!store.mobbinTokens?.accessToken) {
    throw new Error('Not authenticated with Mobbin. Please connect Mobbin in Admin Settings first.');
  }

  const aiEnabled = await checkClaudeCredits();

  const startTime = Date.now();
  const maxDurationMs = Number(process.env.MAX_DURATION_MINUTES || 100) * 60 * 1000;

  const flowsMap = new Map<string, any>();
  for (let page = 1; page <= 20; page++) {
    if (Date.now() - startTime > maxDurationMs) {
      console.log('Time limit reached during pagination. Proceeding with discovered flows.');
      break;
    }

    const content = await callMobbinSearchFlows(store, appName, platform, limit, page);
    const flowsText = content?.[0]?.text;
    if (!flowsText) break;

    let parsed: any;
    try {
      parsed = JSON.parse(flowsText);
    } catch {
      throw new Error(`Mobbin returned non-JSON response on page ${page}: ${flowsText}`);
    }

    const pageFlows: any[] = parsed.flows || [];
    if (pageFlows.length === 0) break;

    let addedOnPage = 0;
    for (const f of pageFlows) {
      const key = slugify(f.name?.trim() || 'untitled');
      if (key && !flowsMap.has(key)) {
        flowsMap.set(key, f);
        addedOnPage++;
      }
    }

    console.log(`Page ${page}: fetched ${pageFlows.length} flows (${addedOnPage} new).`);
    if (flowsMap.size >= limit || pageFlows.length < limit) break;
    await new Promise((r) => setTimeout(r, 1500));
  }

  const flows: any[] = Array.from(flowsMap.values());
  if (flows.length === 0) {
    console.log(`No flows found on Mobbin for "${appName}".`);
    return;
  }

  console.log(`Found ${flows.length} total flows for "${appName}".`);

  // Find or create App
  let app = await prisma.app.findFirst({
    where: { name: { equals: appName, mode: 'insensitive' } },
  });

  if (!app) {
    const allCategories = await prisma.category.findMany({ select: { id: true, title: true, slug: true } });
    let category = allCategories[0] || null;

    if (aiEnabled && allCategories.length > 0) {
      try {
        const catNames = allCategories.map((c) => c.title).join(', ');
        const catMsg = await anthropic.messages.create({
          model: 'claude-3-haiku-20240307',
          max_tokens: 40,
          messages: [
            {
              role: 'user',
              content: `Which single category best fits the app "${appName}" (${platform})? Pick an exact match from: [${catNames}], or if none fit, reply with the standard App Store category name (e.g. "Health & Fitness"). Reply with ONLY the category name.`,
            },
          ],
        });
        const chosenTitle = (catMsg.content[0] as any)?.text?.trim();
        if (chosenTitle) {
          const matched = allCategories.find((c) => c.title.toLowerCase() === chosenTitle.toLowerCase());
          if (matched) {
            category = matched;
          } else {
            const catSlug = slugify(chosenTitle) || 'uncategorized';
            category =
              (await prisma.category.findUnique({ where: { slug: catSlug } })) ||
              (await prisma.category.create({ data: { title: chosenTitle, slug: catSlug, status: 'DRAFT' } }));
          }
        }
      } catch (catErr) {
        console.warn('Category auto-detection failed, falling back to default:', catErr);
      }
    }

    if (!category) {
      category = await prisma.category.create({
        data: { title: 'Uncategorized', slug: 'uncategorized', status: 'DRAFT' },
      });
    }
    const baseAppSlug = slugify(appName) || 'app';
    const existingSlug = await prisma.app.findUnique({ where: { slug: baseAppSlug } });
    const appSlug = existingSlug ? `${baseAppSlug}-${Math.random().toString(36).substring(2, 6)}` : baseAppSlug;

    app = await prisma.app.create({
      data: {
        name: appName,
        slug: appSlug,
        categoryId: category.id,
        appLogo: '',
        appThumbnail: '',
        platform: [platform],
        status: 'DRAFT',
      },
    });
    console.log(`Created new DRAFT App "${app.name}" (${app.id}).`);
  } else {
    console.log(`Using existing App "${app.name}" (${app.id}).`);
  }

  // Load AI context once
  const [uiElements, patterns] = await Promise.all([
    prisma.uiElement.findMany({ select: { id: true, title: true } }),
    prisma.pattern.findMany({ select: { id: true, title: true } }),
  ]);

  const uiElementsList = uiElements.map((e) => `- ${e.title} (ID: ${e.id})`).join('\n');
  const patternsList = patterns.map((p) => `- ${p.title} (ID: ${p.id})`).join('\n');
  const validUiElementIds = new Set(uiElements.map((e) => e.id));
  const validPatternIds = new Set(patterns.map((p) => p.id));

  const appContext = `
APP CONTEXT (Use this to deeply contextualize your analysis):
- App Name: ${app.name}
- Description: ${app.description || 'N/A'}
- Target Audience: ${app.targetAudience || 'N/A'}
- Market: ${app.market?.join(', ') || 'N/A'}
- Look & Feel: ${app.lookAndFeelTags?.join(', ') || 'N/A'}
- Ease of Use: ${app.easeOfUseTags?.join(', ') || 'N/A'}
`;

  let creditsExhausted = false;
  let totalImported = 0;

  for (const mFlow of flows) {
    if (Date.now() - startTime > maxDurationMs) {
      console.log(`Time limit reached (${Math.round(maxDurationMs / 60000)}m). Stopping gracefully.`);
      break;
    }

    const flowName = mFlow.name?.trim() || 'Untitled Flow';
    const flowSlug = slugify(flowName) || `flow-${Date.now()}`;

    const flow = await prisma.flow.upsert({
      where: { slug: flowSlug },
      update: {},
      create: { name: flowName, slug: flowSlug, status: 'DRAFT' },
    });

    const existingScreens = await prisma.screen.findMany({
      where: { appId: app.id, flowId: flow.id },
      select: { id: true },
    });

    if (existingScreens.length > 0) {
      console.log(`Skipping flow "${flowName}" — already has ${existingScreens.length} screens for this app.`);
      continue;
    }

    const rawScreens: any[] = mFlow.screens || [];
    const seenUrls = new Set<string>();
    const screensToImport: any[] = [];
    for (const s of rawScreens) {
      const url = s.image_url || s.imageUrl || s.url;
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        screensToImport.push({ ...s, image_url: url });
      }
    }

    if (screensToImport.length === 0) {
      console.log(`Skipping flow "${flowName}" — no valid screen URLs.`);
      continue;
    }

    console.log(`Importing ${screensToImport.length} screens for flow "${flowName}"...`);

    const aiJobs: { screenId: string; base64Image: string; mScreen: any }[] = [];

    for (let index = 0; index < screensToImport.length; index++) {
      const mScreen = screensToImport[index];
      const screenNo = index + 1;
      const screenName = `${app.name} - ${flow.name} - Screen ${screenNo}`;

      let finalImageUrl = mScreen.image_url;
      let processedBuffer: Buffer | null = null;

      try {
        const buffer = await downloadImageWithRetry(mScreen.image_url);
        if (buffer) {
          const metadata = await sharp(buffer).metadata();
          const watermarkHeight = Math.floor((metadata.height || 0) * 0.06);
          const cropHeight = Math.max(1, (metadata.height || 0) - watermarkHeight);

          processedBuffer = await sharp(buffer)
            .extract({ left: 0, top: 0, width: metadata.width || 0, height: cropHeight })
            .resize({ width: 600 })
            .webp({ quality: 80 })
            .toBuffer();

          const fileName = `screens/${Date.now()}_${Math.random().toString(36).substring(7)}.webp`;
          const { data, error } = await supabase.storage.from('apps').upload(fileName, processedBuffer, {
            contentType: 'image/webp',
          });

          if (error) {
            console.error(`Supabase upload failed for screen ${screenNo}:`, error.message);
          } else if (data) {
            finalImageUrl = `${process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL}/storage/v1/object/public/apps/${data.path}`;
          }
        }
      } catch (e) {
        console.error(`Failed processing image for screen ${screenNo}:`, e);
      }

      const baseSlug = slugify(screenName);
      const slug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;

      const newScreen = await prisma.screen.create({
        data: {
          appId: app.id,
          flowId: flow.id,
          name: screenName,
          slug,
          screenNo,
          imageUrl: finalImageUrl,
          status: 'DRAFT',
          uxAnalysis: mScreen.description || '',
          tonalityAndContent: '',
          keyHighlights: '',
          evidenceWhoWhy: '',
          whereToUse: '',
          whereNotToUse: '',
        },
      });

      totalImported++;

      if (processedBuffer && aiEnabled && !creditsExhausted) {
        aiJobs.push({
          screenId: newScreen.id,
          base64Image: processedBuffer.toString('base64'),
          mScreen,
        });
      }
    }

    // Link AppFlow
    const existingAppFlow = await prisma.appFlow.findUnique({
      where: { appId_flowId: { appId: app.id, flowId: flow.id } },
    });
    if (!existingAppFlow) {
      const flowCount = await prisma.appFlow.count({ where: { appId: app.id } });
      await prisma.appFlow.create({
        data: { appId: app.id, flowId: flow.id, sequence: flowCount + 1 },
      });
    }

    // Run AI analysis for this flow's screens
    let flowCost = 0;
    for (let i = 0; i < aiJobs.length; i++) {
      if (creditsExhausted) break;
      const job = aiJobs[i];
      try {
        console.log(`Analyzing "${flowName}" screen ${i + 1}/${aiJobs.length} with Claude...`);
        const message = await anthropic.messages.create({
          model: 'claude-sonnet-5',
          max_tokens: 4096,
          system: [
            {
              type: 'text',
              text: `You are an elite Senior UX Researcher and Product Designer. Your task is to analyze the provided screenshot of a mobile/web application screen and auto-generate comprehensive metadata for a UX library database.
Write high-quality, professional, descriptive, and actionable content. Be very insightful and focus on the deep psychological and usability reasons for the design. Use proper HTML formatting (e.g., <p>, <strong>, <ul>) for all text fields since they will be rendered in a Rich Text Editor.

${appContext}

Additionally, you must accurately categorize the screen by selecting the most relevant UI Elements and UX Patterns from the following available lists. Return an array of the corresponding IDs in uiElementIds and patternIds. Do not make up IDs.
If you identify a distinct, reusable UI Element or UX Pattern on the screen that is NOT in the lists below, include its concise title in newUiElements or newPatterns so it can be added to the database.

AVAILABLE UI ELEMENTS:
${uiElementsList}

AVAILABLE UX PATTERNS:
${patternsList}

IMPORTANT: You MUST use the submit_screen_data tool properly. Output a real JSON object with the generated data.`,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/webp', data: job.base64Image } },
                {
                  type: 'text',
                  text: 'Please analyze this UI screen and generate the structured screen data, including assigning relevant uiElementIds and patternIds.',
                },
              ],
            },
          ],
          tools: [
            {
              name: 'submit_screen_data',
              description: 'Submit the structured screen metadata and UX analysis',
              input_schema: {
                type: 'object',
                properties: {
                  uxAnalysis: { type: 'string' },
                  tonalityAndContent: { type: 'string' },
                  keyHighlights: { type: 'string' },
                  evidenceWhoWhy: { type: 'string' },
                  whereToUse: { type: 'string' },
                  whereNotToUse: { type: 'string' },
                  uiElementIds: { type: 'array', items: { type: 'string' } },
                  patternIds: { type: 'array', items: { type: 'string' } },
                  newUiElements: { type: 'array', items: { type: 'string' }, description: 'Concise titles of any new UI Elements not in AVAILABLE UI ELEMENTS.' },
                  newPatterns: { type: 'array', items: { type: 'string' }, description: 'Concise titles of any new UX Patterns not in AVAILABLE UX PATTERNS.' },
                },
                required: [
                  'uxAnalysis',
                  'tonalityAndContent',
                  'keyHighlights',
                  'evidenceWhoWhy',
                  'whereToUse',
                  'whereNotToUse',
                  'uiElementIds',
                  'patternIds',
                ],
              },
            },
          ],
          tool_choice: { type: 'tool', name: 'submit_screen_data' },
        });

        const usage = message.usage as any;
        const inputTokens = usage?.input_tokens || 0;
        const cacheWriteTokens = usage?.cache_creation_input_tokens || 0;
        const cacheReadTokens = usage?.cache_read_input_tokens || 0;
        const outputTokens = usage?.output_tokens || 0;
        const screenCost =
          (inputTokens * 3.0 +
            cacheWriteTokens * 3.75 +
            cacheReadTokens * 0.3 +
            outputTokens * 15.0) /
          1_000_000;
        flowCost += screenCost;

        if (cacheWriteTokens || cacheReadTokens) {
          console.log(`[Mobbin PromptCache] "${flowName}" screen ${i + 1}/${aiJobs.length} — Read: ${cacheReadTokens} tokens, Created: ${cacheWriteTokens} tokens, Uncached: ${inputTokens} tokens | Cost: $${screenCost.toFixed(4)}`);
        }

        const toolCall = message.content.find((block: any) => block.type === 'tool_use');
        if (toolCall && toolCall.type === 'tool_use') {
          const parsedAi = toolCall.input as any;
          const toSlug = (t: string) => t.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

          const uiElementIdSet = new Set<string>(
            Array.isArray(parsedAi.uiElementIds)
              ? parsedAi.uiElementIds.filter((id: string) => validUiElementIds.has(id))
              : []
          );
          if (Array.isArray(parsedAi.newUiElements)) {
            for (const rawTitle of parsedAi.newUiElements) {
              const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
              const slug = toSlug(title);
              if (!title || !slug) continue;
              let existing = await prisma.uiElement.findFirst({
                where: { OR: [{ slug }, { title: { equals: title, mode: 'insensitive' } }] },
              });
              if (!existing) {
                existing = await prisma.uiElement.create({ data: { title, slug } });
              }
              uiElementIdSet.add(existing.id);
            }
          }

          const patternIdSet = new Set<string>(
            Array.isArray(parsedAi.patternIds)
              ? parsedAi.patternIds.filter((id: string) => validPatternIds.has(id))
              : []
          );
          if (Array.isArray(parsedAi.newPatterns)) {
            for (const rawTitle of parsedAi.newPatterns) {
              const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
              const slug = toSlug(title);
              if (!title || !slug) continue;
              let existing = await prisma.pattern.findFirst({
                where: { OR: [{ slug }, { title: { equals: title, mode: 'insensitive' } }] },
              });
              if (!existing) {
                existing = await prisma.pattern.create({ data: { title, slug } });
              }
              patternIdSet.add(existing.id);
            }
          }

          await prisma.screen.update({
            where: { id: job.screenId },
            data: {
              uxAnalysis: parsedAi.uxAnalysis || job.mScreen.description || '',
              tonalityAndContent: parsedAi.tonalityAndContent || '',
              keyHighlights: parsedAi.keyHighlights || '',
              evidenceWhoWhy: parsedAi.evidenceWhoWhy || '',
              whereToUse: parsedAi.whereToUse || '',
              whereNotToUse: parsedAi.whereNotToUse || '',
              uiElements: uiElementIdSet.size > 0
                ? { connect: Array.from(uiElementIdSet).map((id) => ({ id })) }
                : undefined,
              patterns: patternIdSet.size > 0
                ? { connect: Array.from(patternIdSet).map((id) => ({ id })) }
                : undefined,
            },
          });
        }
      } catch (e: any) {
        console.error(`Claude analysis failed for screen ${job.screenId}:`, e);
        if (isCreditError(e)) {
          console.warn('Claude AI credits exhausted mid-batch. Remaining screens are saved and can be re-analyzed in "Logs & Incomplete".');
          creditsExhausted = true;
          break;
        }
      }
    }
    if (aiJobs.length > 0) {
      console.log(`[AI Cost] Flow "${flowName}" (${aiJobs.length} screens): $${flowCost.toFixed(4)}`);
    }
  }

  console.log(`Done! Imported ${totalImported} screens across "${app.name}".`);
}

main()
  .catch((err) => {
    console.error('Import failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
