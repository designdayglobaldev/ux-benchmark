import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '../db/prisma';
import { CognitiveSearchEngine } from './ux-search-engine.service';

let anthropicClient: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY || 'dummy_key_to_prevent_startup_crash',
    });
  }
  return anthropicClient;
}

export interface InspectParams {
  prompt: string;
  imageBase64: string;
  region?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface InsightsParams {
  imageBase64: string;
  screenId?: string;
  appName?: string;
}

export interface CompareParams {
  originalImageBase64: string;
  userImageBase64: string;
}

export interface DetectContextParams {
  imageBase64: string;
}

export interface BenchmarkParams {
  imageBase64: string;
  categoryId: string;
  subcategoryId: string;
  flowId: string;
  screenType?: string;
}

export interface GenerateScreenDataParams {
  imageBase64: string;
  appId?: string;
}

export interface BenchmarkChatParams {
  message: string;
  chatHistory?: Array<{ role: string; content: string }>;
  benchmarkData: Record<string, any>;
}

export interface ImproveDesignParams {
  imageBase64: string;
  benchmarkResult: Record<string, any>;
}

export interface DesignAgentGenerateParams {
  prompt: string;
  category?: string;
  flow?: string;
  device?: string;
}

export interface WorkspaceChatParams {
  prompt: string;
  conversationHistory?: Array<{ role: string; content: string }>;
  useCognitive?: boolean;
}

const extractImageDetails = (base64Str: string) => {
  const match = base64Str.match(/^data:(image\/(png|jpeg|jpg|webp|gif));base64,/);
  if (match) {
    let mediaType = match[1] as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
    if (mediaType === ('image/jpg' as any)) mediaType = 'image/jpeg';
    return { mediaType, data: base64Str.replace(match[0], '') };
  }
  return { mediaType: 'image/jpeg' as const, data: base64Str };
};

export class AIService {
  /**
   * Performs real-time vision inspection on a screenshot region
   */
  public static async inspectScreen(params: InspectParams): Promise<string> {
    const { prompt, region, imageBase64 } = params;

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not configured in the server');
    }

    const anthropic = getAnthropicClient();

    let regionContext = '';
    if (region && typeof region.x === 'number') {
      regionContext = `The user has highlighted a specific region of this screen (x: ${Math.round(region.x)}, y: ${Math.round(region.y)}, width: ${Math.round(region.width)}, height: ${Math.round(region.height)}). `;
    }

    const match = imageBase64.match(/^data:(image\/(png|jpeg|jpg|webp));base64,/);
    const mediaType = match ? (match[1] === 'image/jpg' ? 'image/jpeg' : match[1]) : 'image/jpeg';
    const base64Data = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 1024,
      system: "You are an expert UX/UI designer and software engineer. Analyze the provided screenshot and answer the user's question. If they highlighted a region, focus specifically on that region and its context within the broader screen.",
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType as 'image/jpeg' | 'image/png' | 'image/webp',
                data: base64Data,
              },
            },
            {
              type: 'text',
              text: `${regionContext}User's Question: ${prompt}`,
            }
          ],
        },
      ],
    });

    return message.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n');
  }

  /**
   * Generates surgical UX hotspots and product critiques with 0-1000 bounding boxes
   */
  public static async generateInsights(params: InsightsParams): Promise<any> {
    const { imageBase64, screenId, appName } = params;

    const screenMetadata: { name?: string; flowName?: string; appName?: string } = { appName };
    if (screenId) {
      const existingScreen: any = await (prisma.screen as any).findUnique({
        where: { id: screenId },
        select: {
          name: true,
          hotspots: true,
          flow: { select: { name: true } },
          app: { select: { name: true } }
        }
      });

      if (existingScreen) {
        screenMetadata.name = existingScreen.name;
        screenMetadata.flowName = existingScreen.flow?.name;
        screenMetadata.appName = existingScreen.app?.name || appName;

        if (existingScreen.hotspots && Array.isArray((existingScreen.hotspots as any).insights) && (existingScreen.hotspots as any).insights.length > 0) {
          return existingScreen.hotspots;
        }
      }
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not configured in the server');
    }

    const anthropic = getAnthropicClient();
    const match = imageBase64.match(/^data:(image\/(png|jpeg|jpg|webp));base64,/);
    const mediaType = match ? (match[1] === 'image/jpg' ? 'image/jpeg' : match[1]) : 'image/jpeg';
    const base64Data = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

    const screenContextStr = [
      screenMetadata.appName ? `App: "${screenMetadata.appName}"` : '',
      screenMetadata.flowName ? `User Flow: "${screenMetadata.flowName}"` : '',
      screenMetadata.name ? `Screen Name: "${screenMetadata.name}"` : ''
    ].filter(Boolean).join(' | ');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 3000,
      system: `You are the lead product designer & growth teardown critic at a tier-1 product studio (Figma, Linear, Apple, Mobbin caliber).
Analyze the provided mobile UI screenshot with intense product critique and surgical spatial accuracy.
${screenContextStr ? `Context: ${screenContextStr}.` : ''}

=== PART 1: COMPUTER GRAPHICS (CG) BOUNDING BOX GROUNDING (0 to 1000 Grid) ===
To position the inspection pin with exact mathematical precision, you MUST define the physical bounding box of the visual element on a normalized 1000 x 1000 coordinate grid:
- "ymin": Top edge of the element (0 = top of screen, 1000 = bottom of screen)
- "xmin": Left edge of the element (0 = left border, 1000 = right border)
- "ymax": Bottom edge of the element
- "xmax": Right edge of the element

=== PART 2: TEARDOWN CONTENT STANDARDS (SHORT, PUNCHY & SHARP) ===
STRICTLY FORBIDDEN:
❌ Do NOT write long paragraphs. Keep each description strictly to 1 or 2 concise, punchy sentences (UNDER 35 WORDS TOTAL).
❌ Do NOT use generic textbook clichés: "reduces cognitive load", "applies Hick's law", "uses progressive disclosure", "creates visual hierarchy".

REQUIRED TEARDOWN FRAMEWORK:
State the deliberate trade-off and the conversion lever in under 35 words.
Example: "Spotify promotes 'Wrapped' to a solid white campaign button instead of a neutral chip, guaranteeing seasonal engagement at the expense of regular feed navigation."

=== PART 3: DYNAMIC DENSITY COUNT ===
- Minimal / Splash / Single-Action screens: Return ONLY 1 or 2 high-impact teardowns. NEVER invent weak filler points!
- Rich Feeds / Complex Dashboards: Return 3 or 4 deep teardowns.`,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType as 'image/jpeg' | 'image/png' | 'image/webp',
                data: base64Data,
              },
            },
            {
              type: 'text',
              text: 'Perform an elite product design teardown with exact CG bounding boxes (0-1000 scale).',
            }
          ],
        },
      ],
      tools: [
        {
          name: 'submit_hotspots',
          description: 'Submit structured UX hotspot insights with exact 0-1000 CG bounding boxes',
          input_schema: {
            type: 'object',
            properties: {
              insights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    targetElement: { type: 'string', description: 'Brief element name' },
                    visibleReference: { type: 'string', description: 'Exact text or visual snippet' },
                    title: { type: 'string', description: 'Punchy growth critique title' },
                    category: { 
                      type: 'string', 
                      enum: ['Heuristic', 'Microcopy', 'Hierarchy', 'Conversion', 'Friction'] 
                    },
                    description: { type: 'string', description: 'Two crisp sentences with deliberate sacrifice and psychological mechanism' },
                    box_2d: {
                      type: 'array',
                      items: { type: 'number' },
                      description: '[ymin, xmin, ymax, xmax] on a 0-1000 grid'
                    }
                  },
                  required: ['targetElement', 'title', 'category', 'description', 'box_2d']
                }
              }
            },
            required: ['insights']
          }
        }
      ],
      tool_choice: { type: 'tool', name: 'submit_hotspots' }
    });

    const toolCall = message.content.find((block: any) => block.type === 'tool_use');
    if (!toolCall || toolCall.type !== 'tool_use') {
      throw new Error('Claude did not return structured hotspot data');
    }

    const parsedData = toolCall.input as any;

    if (parsedData.insights && Array.isArray(parsedData.insights)) {
      parsedData.insights = parsedData.insights.map((item: any) => {
        let x = typeof item.x === 'number' ? item.x : 50;
        let y = typeof item.y === 'number' ? item.y : 50;

        if (Array.isArray(item.box_2d) && item.box_2d.length === 4) {
          const [ymin, xmin, ymax, xmax] = item.box_2d.map(Number);
          const isFloatScale = (xmax <= 1.0 && ymax <= 1.0 && xmin <= 1.0 && ymin <= 1.0);
          const scaleMultiplier = isFloatScale ? 100 : 0.1;

          const centroidX = ((xmin + xmax) / 2) * scaleMultiplier;
          const centroidY = ((ymin + ymax) / 2) * scaleMultiplier;

          if (!isNaN(centroidX) && !isNaN(centroidY)) {
            x = Math.round(Math.max(5, Math.min(95, centroidX)) * 10) / 10;
            y = Math.round(Math.max(5, Math.min(95, centroidY)) * 10) / 10;
          }
        }

        return {
          title: item.title,
          description: item.description,
          category: item.category || 'Heuristic',
          x,
          y,
          targetElement: item.targetElement,
          visibleReference: item.visibleReference
        };
      });
    }

    if (screenId && parsedData.insights && Array.isArray(parsedData.insights)) {
      try {
        await (prisma.screen as any).update({
          where: { id: screenId },
          data: { hotspots: parsedData }
        });
      } catch (dbErr) {
        console.warn('Could not cache hotspots in DB:', dbErr);
      }
    }

    return parsedData;
  }

  /**
   * Compares two screens (Original vs User redesign) across 5 UX heuristics
   */
  public static async compareScreens(params: CompareParams): Promise<any> {
    const { originalImageBase64, userImageBase64 } = params;

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not configured in the server');
    }

    const originalImg = extractImageDetails(originalImageBase64);
    const userImg = extractImageDetails(userImageBase64);
    const anthropic = getAnthropicClient();

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 4096,
      system: `You are an elite Senior UX Researcher. You are conducting a blind comparison between two UI screens: Screen A (Original) and Screen B (User Redesign).
CRITICAL: Do not assume either screen is better. Be ruthless, objective, and highly critical of both designs equally based strictly on UX heuristics.

Judge each category holistically across the entire screen — don't just point to one or two UI elements as your evidence. Your originalText/userText should describe the overall page-level accessibility/usability/etc., using specific elements only as supporting examples, not as the entire basis for the verdict.

Do NOT just describe the UI line-by-line. You must evaluate the *holistic UX impact* of the designs according to these exact parameters:
1. Accessibility: Is contrast sufficient across the entire screen? Are all interactive elements distinguishable without relying on color alone? Is text legible at a glance? Is the reading order logical top to bottom?
2. Usability: Does the whole flow make sense? Can a first-time user tell what to do next? Is the primary action obvious? Is there wasted or confusing structure anywhere?
3. Content Language: Evaluate page-level microcopy, scannability, tone, and clarity of information architecture.
4. Visual Language: Evaluate aesthetic consistency, overall visual hierarchy, spacing, and modern UI patterns across the entire screen.
5. Dependability: Evaluate predictable interaction patterns, layout stability, and how the entire design builds user trust.

IMPORTANT: You MUST use the submit_comparison tool properly. Do NOT stringify the metrics array. Output a real JSON array of 5 objects, and output the scores as real integers.`,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Image 1: Screen A' },
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: originalImg.mediaType,
                data: originalImg.data,
              },
            },
            { type: 'text', text: 'Image 2: Screen B' },
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: userImg.mediaType,
                data: userImg.data,
              },
            },
            { type: 'text', text: 'Please compare the two UI screens and provide the structured analysis.' }
          ],
        },
      ],
      tools: [
        {
          name: "submit_comparison",
          description: "Submit the structured UI comparison result",
          input_schema: {
            type: "object",
            properties: {
              accessibility: {
                type: "object",
                properties: { originalText: { type: "string" }, userText: { type: "string" } },
                required: ["originalText", "userText"]
              },
              usability: {
                type: "object",
                properties: { originalText: { type: "string" }, userText: { type: "string" } },
                required: ["originalText", "userText"]
              },
              contentLanguage: {
                type: "object",
                properties: { originalText: { type: "string" }, userText: { type: "string" } },
                required: ["originalText", "userText"]
              },
              visualLanguage: {
                type: "object",
                properties: { originalText: { type: "string" }, userText: { type: "string" } },
                required: ["originalText", "userText"]
              },
              dependability: {
                type: "object",
                properties: { originalText: { type: "string" }, userText: { type: "string" } },
                required: ["originalText", "userText"]
              },
              originalScore: { type: "integer", description: "Score out of 10" },
              userScore: { type: "integer", description: "Score out of 10" },
              verdict: { type: "string" }
            },
            required: ["accessibility", "usability", "contentLanguage", "visualLanguage", "dependability", "originalScore", "userScore", "verdict"]
          }
        }
      ],
      tool_choice: { type: "tool", name: "submit_comparison" }
    });

    const toolCall = message.content.find((block) => block.type === 'tool_use');
    if (toolCall && toolCall.type === 'tool_use') {
      const input = toolCall.input as any;

      return {
        metrics: [
          { name: "Accessibility", ...input.accessibility },
          { name: "Usability", ...input.usability },
          { name: "Content Language", ...input.contentLanguage },
          { name: "Visual Language", ...input.visualLanguage },
          { name: "Dependability", ...input.dependability }
        ],
        originalScore: input.originalScore,
        userScore: input.userScore,
        verdict: input.verdict
      };
    }

    throw new Error("Model did not return the expected tool call");
  }

  /**
   * Detects the best category, flow, and screen type for an uploaded screenshot
   */
  public static async detectContext(params: DetectContextParams): Promise<any> {
    const { imageBase64 } = params;

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not configured in the server');
    }

    const img = extractImageDetails(imageBase64);
    const anthropic = getAnthropicClient();

    const [categories, subcategories, flows] = await Promise.all([
      prisma.category.findMany({ select: { id: true, title: true } }),
      prisma.subcategory.findMany({ select: { id: true, title: true, categoryId: true } }),
      prisma.flow.findMany({ select: { id: true, name: true } })
    ]);

    const categoriesList = categories.map(c => `- ${c.title} (ID: ${c.id})`).join('\n');
    const subcategoriesList = subcategories.map(s => `- ${s.title} (ID: ${s.id}, CategoryID: ${s.categoryId})`).join('\n');
    const flowsList = flows.map(f => `- ${f.name} (ID: ${f.id})`).join('\n');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 1024,
      system: `You are an elite AI UX analyzer. Analyze the provided screenshot of a mobile/web application screen.
Your job is to categorize this screen into ONE Category and ONE Flow from our database, and also provide a generic name for the Screen Type (e.g., "Account Switcher", "Login", "Dashboard").

AVAILABLE CATEGORIES:
${categoriesList}

AVAILABLE SUBCATEGORIES (pick one matching the chosen CategoryID if applicable, otherwise omit):
${subcategoriesList}

AVAILABLE FLOWS:
${flowsList}

IMPORTANT: You MUST use the submit_detected_context tool to output the JSON response. Do not guess IDs that don't exist in the list. Pick the closest matching ones. If absolutely none match, just pick the closest approximation.`,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } },
            { type: 'text', text: 'Please analyze this UI screen and submit the detected context using the tool.' }
          ]
        }
      ],
      tools: [
        {
          name: "submit_detected_context",
          description: "Submit the detected category, flow, and screen type",
          input_schema: {
            type: "object",
            properties: {
              categoryId: { type: "string", description: "The ID of the best matching category from the available list." },
              subcategoryId: { type: "string", description: "Optional ID of the best matching subcategory belonging to the chosen category, if any exist." },
              flowId: { type: "string", description: "The ID of the best matching flow from the available list." },
              screenType: { type: "string", description: "A rich, descriptive summary of the screen type, key UI elements, and user action (e.g., 'Enter Amount screen with numeric keypad, currency display, account selector, and Proceed to Pay button')." }
            },
            required: ["categoryId", "flowId", "screenType"]
          }
        }
      ],
      tool_choice: { type: "tool", name: "submit_detected_context" }
    });

    const toolCall = message.content.find((block) => block.type === 'tool_use');
    if (toolCall && toolCall.type === 'tool_use') {
      return toolCall.input;
    }
    throw new Error("Model did not return the expected tool call");
  }

  /**
   * Generates a multi-competitor UX benchmark report comparing user design against live library benchmarks
   */
  public static async benchmarkScreen(params: BenchmarkParams): Promise<any> {
    const { imageBase64, categoryId, subcategoryId, flowId, screenType } = params;

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not configured in the server');
    }

    const userImg = extractImageDetails(imageBase64);
    const anthropic = getAnthropicClient();

    // 1. Fetch all candidate apps in the category (no Claude vision call needed here)
    const availableApps = await prisma.app.findMany({
      where: { categoryId },
      select: { id: true }
    });

    if (availableApps.length === 0) {
      throw new Error('No apps found in this category.');
    }

    const selectedAppIds = availableApps.map(a => a.id);

    // 2. Fetch screens for chosen flow, ranked by CognitiveSearchEngine
    const [candidateScreensRaw, cogResult] = await Promise.all([
      prisma.screen.findMany({
        where: {
          appId: { in: selectedAppIds },
          flowId: flowId
        },
        include: { app: { select: { name: true } } }
      }),
      CognitiveSearchEngine.search({ prompt: screenType || 'main screen', limit: 50 }).catch(() => null),
    ]);

    const cogRankMap = new Map<string, number>();
    if (cogResult?.flows) {
      let rank = 0;
      for (const fl of cogResult.flows) {
        for (const sc of fl.screens || []) {
          if (sc.id && !cogRankMap.has(sc.id)) cogRankMap.set(sc.id, rank++);
        }
      }
    }

    const candidateScreens = [...candidateScreensRaw].sort((a, b) => {
      const rA = cogRankMap.has(a.id) ? cogRankMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const rB = cogRankMap.has(b.id) ? cogRankMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return rA - rB;
    });

    if (candidateScreens.length === 0) {
      throw new Error('No screens found for this flow in similar apps.');
    }

    // Pick top 1 screen per unique app matched by CognitiveSearchEngine (up to 7)
    const seenApps = new Set<string>();
    const finalScreenIds: string[] = [];
    for (const s of candidateScreens) {
      if (cogRankMap.has(s.id) && !seenApps.has(s.appId)) {
        seenApps.add(s.appId);
        finalScreenIds.push(s.id);
        if (finalScreenIds.length >= 7) break;
      }
    }
    if (finalScreenIds.length < 3) {
      for (const s of candidateScreens) {
        if (!seenApps.has(s.appId)) {
          seenApps.add(s.appId);
          finalScreenIds.push(s.id);
          if (finalScreenIds.length >= 5) break;
        }
      }
    }

    const benchmarkScreens = candidateScreens.filter(s => finalScreenIds.includes(s.id));

    const fetchImageBase64 = async (url: string) => {
      try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const mimeType = response.headers.get('content-type') || 'image/jpeg';
        return { data: buffer.toString('base64'), mediaType: mimeType };
      } catch (err) {
        console.error(`Failed to fetch image ${url}:`, err);
        return null;
      }
    };

    const benchmarkImages = await Promise.all(benchmarkScreens.map(async (screen) => {
      const img = await fetchImageBase64(screen.imageUrl);
      return { ...screen, img };
    }));

    const validBenchmarkImages = benchmarkImages.filter((s): s is typeof s & { img: NonNullable<typeof s.img> } => !!s.img);

    const imageContents = validBenchmarkImages.map((s, index) => [
      { type: 'text' as const, text: `Competitor Benchmark Image ${index + 2}: ${s.app?.name || 'Competitor App'} - ${s.name}` },
      { type: 'image' as const, source: { type: 'base64' as const, media_type: s.img.mediaType as any, data: s.img.data } }
    ]).flat();

    const systemPrompt = `You are a Principal UX Researcher analyzing a user's design against top market competitors in the ${screenType || 'given'} screen context.
You will be provided with:
1. The User's Design (Image 1)
2. Up to 5 competitor benchmark designs (Images 2-6)

Your goal is to conduct a highly structured, Principal Product Designer-level UX audit by outputting the specific requested JSON structure using the tool.
Write with clarity, specificity, and concrete UX/conversion impact. Reference exact UI elements from the uploaded screen and the competitor benchmarks.
STRICT STYLE RULE: NEVER use em-dashes (—) or en-dashes (–) anywhere in your output. Use commas, periods, colons, or parentheses instead.
CRITICAL INSTRUCTION FOR EVIDENCE & CONFIDENCE:
When providing 'evidence', you MUST count the exact number of benchmark screens that exhibit this pattern (e.g. '4/5 benchmark apps use a floating action button'). Do NOT invent numbers outside the provided benchmarks.
When calculating 'confidence', base it mathematically on the consistency across the provided benchmark screens. For example:
- High: [Percentage]% (80-100% adherence among benchmarks + strong UX principle)
- Medium: [Percentage]% (50-80% adherence)
- Low: [Percentage]% (Under 50% adherence or conflicting patterns)

CRITICAL INSTRUCTION FOR METRICS:
The four metrics for commonPatterns are out of 10. For each metric, you MUST provide the integer score AND a 'reasoning' string explaining exactly why you gave that score.

CRITICAL INSTRUCTION FOR OPPORTUNITIES AND PATTERNS:
You MUST fully populate the 'opportunities' array with at least 3 detailed, actionable items. Do NOT return an empty array.
You MUST fully populate the 'commonPatterns' array with at least 3 patterns.`;

    const liveWebResearch = await this.runWebSearchAgent(
      anthropic,
      `UX design benchmarks, conversion metrics, and best practices for "${screenType || 'screen'}"`
    ).catch(() => '');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8192,
      system: [
        {
          type: 'text',
          text: systemPrompt,
          cache_control: { type: 'ephemeral' }
        }
      ],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Image 1: User Design' },
            { type: 'image', source: { type: 'base64', media_type: userImg.mediaType, data: userImg.data } },
            ...imageContents,
            ...(liveWebResearch ? [{ type: 'text' as const, text: `LIVE WEB UX RESEARCH & BENCHMARKS (cite relevant findings/URLs in your report):\n${liveWebResearch}` }] : []),
            { type: 'text', text: 'Please generate the UX benchmark report JSON via the tool.' }
          ]
        }
      ],
      tools: [
        {
          name: "submit_benchmark_report",
          description: "Submit the structured benchmark UX report",
          input_schema: {
            type: "object",
            properties: {
              overallAlignment: { type: "string" },
              snapshot: {
                type: "object",
                properties: {
                  strongConventions: { type: "array", items: { type: "string" } },
                  notableDifferences: { type: "array", items: { type: "string" } },
                  keyOpportunities: { type: "array", items: { type: "string" } }
                },
                required: ["strongConventions", "notableDifferences", "keyOpportunities"]
              },
              commonPatterns: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    evidence: { type: "string", description: "e.g. 4/5 relevant products use red. Calculate exactly." },
                    confidence: { type: "string", description: "e.g. High — 80%" },
                    whyItMatters: { type: "string", description: "Why this pattern works." },
                    exceptions: { type: "string", description: "When this pattern breaks or is not used." },
                    benchmarkExamples: { type: "array", items: { type: "string" }, description: "List of app names from the benchmarks that use this." },
                    metrics: {
                      type: "object",
                      properties: {
                        marketStandardParity: { type: "object", properties: { score: { type: "integer" }, reasoning: { type: "string" } }, required: ["score", "reasoning"] },
                        provenPatternAdherence: { type: "object", properties: { score: { type: "integer" }, reasoning: { type: "string" } }, required: ["score", "reasoning"] },
                        informationDensityMatch: { type: "object", properties: { score: { type: "integer" }, reasoning: { type: "string" } }, required: ["score", "reasoning"] },
                        competitiveEdge: { type: "object", properties: { score: { type: "integer" }, reasoning: { type: "string" } }, required: ["score", "reasoning"] }
                      },
                      required: ["marketStandardParity", "provenPatternAdherence", "informationDensityMatch", "competitiveEdge"]
                    }
                  },
                  required: ["title", "evidence", "confidence", "whyItMatters", "exceptions", "benchmarkExamples", "metrics"]
                }
              },
              designDifferences: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    yourDesign: { type: "string" },
                    benchmark: { type: "string" },
                    difference: { type: "string" },
                    potentialImpact: { type: "string" }
                  },
                  required: ["title", "yourDesign", "benchmark", "difference", "potentialImpact"]
                }
              },
              opportunities: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    observation: { type: "string" },
                    recommendation: { type: "string" },
                    evidence: { type: "string", description: "e.g. 4/5 relevant products use red. Calculate exactly." },
                    confidence: { type: "string", description: "e.g. High — 80%" },
                    exceptions: { type: "string", description: "When this pattern breaks or is not used." },
                    benchmarkExamples: { type: "array", items: { type: "string" }, description: "List of app names from the benchmarks that use this." }
                  },
                  required: ["title", "observation", "recommendation", "evidence", "confidence", "exceptions", "benchmarkExamples"]
                }
              }
            },
            required: ["overallAlignment", "snapshot", "commonPatterns", "designDifferences", "opportunities"]
          }
        }
      ],
      tool_choice: { type: "tool", name: "submit_benchmark_report" }
    }, {
      headers: { 'anthropic-beta': 'max-tokens-3-5-sonnet-2024-07-15' }
    });

    const toolCall = message.content.find((block) => block.type === 'tool_use');

    if (message.stop_reason === "max_tokens") {
      console.warn("WARNING: Claude reached max_tokens. Output might be truncated.");
    }

    if (toolCall && toolCall.type === 'tool_use') {
      return {
        report: toolCall.input,
        benchmarkScreens: validBenchmarkImages.map(s => ({
          id: s.id,
          name: s.name,
          app: s.app,
          imageUrl: s.imageUrl,
          uxAnalysis: s.uxAnalysis,
          keyHighlights: s.keyHighlights,
          tonalityAndContent: s.tonalityAndContent
        }))
      };
    }

    throw new Error("Model did not return the expected tool call");
  }

  public static async generateScreenData(params: GenerateScreenDataParams) {
    const { imageBase64, appId } = params;
    const client = getAnthropicClient();
    const img = extractImageDetails(imageBase64);

    const [uiElements, patterns] = await Promise.all([
      prisma.uiElement.findMany({ select: { id: true, title: true } }),
      prisma.pattern.findMany({ select: { id: true, title: true } })
    ]);

    const uiElementsList = uiElements.map(e => `- ${e.title} (ID: ${e.id})`).join('\n');
    const patternsList = patterns.map(p => `- ${p.title} (ID: ${p.id})`).join('\n');

    let appContext = '';
    if (appId) {
      const app = await prisma.app.findUnique({
        where: { id: appId },
        select: {
          name: true,
          description: true,
          targetAudience: true,
          market: true,
          lookAndFeelTags: true,
          easeOfUseTags: true
        }
      });
      if (app) {
        appContext = `
APP CONTEXT (Use this to deeply contextualize your analysis):
- App Name: ${app.name}
- Description: ${app.description || 'N/A'}
- Target Audience: ${app.targetAudience || 'N/A'}
- Market: ${app.market?.join(', ') || 'N/A'}
- Look & Feel: ${app.lookAndFeelTags?.join(', ') || 'N/A'}
- Ease of Use: ${app.easeOfUseTags?.join(', ') || 'N/A'}
`;
      }
    }

    const message = await client.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8192,
      system: `You are an elite Senior UX Researcher and Product Designer. Your task is to analyze the provided screenshot of a mobile/web application screen and auto-generate comprehensive metadata for a UX library database.
Write high-quality, professional, descriptive, and actionable content. Be very insightful and focus on the deep psychological and usability reasons for the design. Use proper HTML formatting (e.g., <p>, <strong>, <ul>) for all text fields since they will be rendered in a Rich Text Editor.

${appContext}

Additionally, you must accurately categorize the screen by selecting the most relevant UI Elements and UX Patterns from the following available lists. Return an array of the corresponding IDs. Do not make up IDs.

AVAILABLE UI ELEMENTS:
${uiElementsList}

AVAILABLE UX PATTERNS:
${patternsList}

IMPORTANT: You MUST use the submit_screen_data tool properly. Output a real JSON object with the generated data.`,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: img.mediaType,
                data: img.data,
              },
            },
            {
              type: 'text',
              text: 'Please analyze this UI screen and generate the structured screen data, including assigning relevant uiElementIds and patternIds.',
            }
          ],
        },
      ],
      tools: [
        {
          name: "submit_screen_data",
          description: "Submit the structured screen metadata and UX analysis",
          input_schema: {
            type: "object",
            properties: {
              name: { type: "string", description: "A concise, descriptive name for this screen (e.g., 'Onboarding Step 2: Permissions', 'Crypto Portfolio Dashboard')" },
              uxAnalysis: { type: "string", description: "Deep analysis of the overall user experience and layout. Format as HTML." },
              tonalityAndContent: { type: "string", description: "Analysis of the copywriting, tone of voice, and messaging strategy. Format as HTML." },
              keyHighlights: { type: "string", description: "The most brilliant or noteworthy UX/UI decisions on this screen. Format as HTML." },
              evidenceWhoWhy: { type: "string", description: "Analysis of the target demographic this screen serves and the psychological triggers it relies on. Format as HTML." },
              whereToUse: { type: "string", description: "Recommendations on when a designer should steal or adapt this pattern. Format as HTML." },
              whereNotToUse: { type: "string", description: "Warnings on when this pattern would fail or be inappropriate. Format as HTML." },
              uiElementIds: { 
                type: "array", 
                items: { type: "string" }, 
                description: "Array of UI Element IDs present on this screen, selected ONLY from the provided list." 
              },
              patternIds: { 
                type: "array", 
                items: { type: "string" }, 
                description: "Array of UX Pattern IDs present on this screen, selected ONLY from the provided list." 
              }
            },
            required: ["name", "uxAnalysis", "tonalityAndContent", "keyHighlights", "evidenceWhoWhy", "whereToUse", "whereNotToUse", "uiElementIds", "patternIds"]
          }
        }
      ],
      tool_choice: { type: "tool", name: "submit_screen_data" }
    });

    const toolCall = message.content.find((block) => block.type === 'tool_use');
    if (toolCall && toolCall.type === 'tool_use') {
      return toolCall.input;
    }
    throw new Error("Model did not return the expected tool call");
  }

  public static async chatBenchmark(params: BenchmarkChatParams) {
    const { message, chatHistory = [], benchmarkData } = params;
    const client = getAnthropicClient();

    let messages = chatHistory.map((msg) => ({
      role: msg.role === 'user' ? ('user' as const) : ('assistant' as const),
      content: msg.content
    }));

    while (messages.length > 0 && messages[0].role === 'assistant') {
      messages.shift();
    }

    messages.push({
      role: 'user',
      content: message
    });

    const response = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 1024,
      system: `You are an expert UX/UI designer and AI assistant. The user is asking a follow-up question about a Benchmark UX Analysis report that was just generated for them. 

Here is the context of the generated Benchmark Report:
${JSON.stringify(benchmarkData, null, 2)}

Answer the user's question clearly, concisely, and professionally based on the provided report context. If they ask about something not in the report, use your general expert knowledge.`,
      messages: messages,
    });

    let textContent = 'Could not generate text.';
    if (response && response.content) {
      const textBlock = response.content.find((block: any) => block.type === 'text');
      if (textBlock && 'text' in textBlock) {
        textContent = textBlock.text;
      }
    }

    return {
      role: 'assistant',
      content: textContent
    };
  }

  public static async improveDesign(params: ImproveDesignParams) {
    const { imageBase64, benchmarkResult } = params;
    const client = getAnthropicClient();
    const img = extractImageDetails(imageBase64);

    const message = await client.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8192,
      system: `You are an expert UX/UI designer and frontend developer. Based on the attached UI screenshot and the following benchmark feedback, generate a fully functional HTML page using Tailwind CSS that implements the improved design fixing the UX issues.

CRITICAL INSTRUCTIONS:
- Return ONLY the raw HTML code. Do NOT wrap it in markdown blocks.
- Start directly with <!DOCTYPE html> and end with </html>.
- Include the Tailwind CSS CDN script: <script src="https://cdn.tailwindcss.com"></script> in the <head>.
- Use default HTML elements and inline SVGs for icons.
- Ensure the design is complete, self-contained, and looks beautiful.
- AESTHETICS ARE CRITICAL: Use modern, premium design trends (e.g. glassmorphism, subtle soft drop shadows, sleek gradients, Apple-like rounded corners, perfect padding/margins, and high-contrast readable typography). Make it look like a state-of-the-art Dribbble mockup or an iOS 18 app. Do NOT output a basic, flat, generic UI.
- VERY IMPORTANT: Be extremely concise to prevent truncation. Use placeholder text (Lorem ipsum) if it saves space. Do NOT let the output cut off.

Benchmark Feedback:
${JSON.stringify(benchmarkResult, null, 2)}
`,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: img.mediaType,
                data: img.data,
              },
            },
            {
              type: 'text',
              text: 'Please generate the improved HTML code now. Remember, output ONLY valid HTML code, no markdown blocks.',
            }
          ],
        },
      ],
    }, {
      headers: {
        "anthropic-beta": "max-tokens-3-5-sonnet-2024-07-15"
      }
    });

    const aiResponse = message.content
      .filter((block) => block.type === 'text')
      .map((block: any) => block.text)
      .join('\n');

    let cleanedResponse = aiResponse;
    const htmlBlockMatch = aiResponse.match(/```(?:html)?\n([\s\S]*?)```/);
    if (htmlBlockMatch) {
      cleanedResponse = htmlBlockMatch[1];
    }
    return { code: cleanedResponse.trim() };
  }

  public static async getDesignAgentFilters() {
    const categories = await prisma.category.findMany({
      where: {
        apps: {
          some: {
            screens: {
              some: {}
            }
          }
        }
      },
      select: {
        id: true,
        title: true,
        slug: true,
        _count: {
          select: {
            apps: true
          }
        }
      },
      orderBy: {
        title: 'asc'
      }
    });

    const flows = await prisma.flow.findMany({
      where: {
        screens: {
          some: {}
        }
      },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: {
          select: {
            screens: true
          }
        }
      },
      orderBy: {
        name: 'asc'
      }
    });

    return { categories, flows };
  }

  public static async generateDesignAgentScreen(params: DesignAgentGenerateParams) {
    const { prompt, category, flow, device = 'mobile' } = params;
    const client = getAnthropicClient();

    let referenceScreen: any = null;
    let benchmarkContext = '';

    try {
      const searchWords = prompt.split(/\s+/).filter((w) => w.length > 2);
      const potentialScreens = await prisma.screen.findMany({
        where: {
          imageUrl: { not: '' },
          OR: [
            ...(category ? [{ app: { category: { slug: category } } }] : []),
            ...(flow ? [{ flow: { slug: flow } }] : []),
            ...searchWords.slice(0, 4).map((word: string) => ({
              OR: [
                { app: { name: { contains: word, mode: 'insensitive' as const } } },
                { name: { contains: word, mode: 'insensitive' as const } },
                { flow: { name: { contains: word, mode: 'insensitive' as const } } }
              ]
            }))
          ]
        },
        include: {
          app: {
            select: { name: true, category: { select: { title: true } } }
          },
          flow: {
            select: { name: true }
          }
        },
        take: 3
      });

      if (potentialScreens.length > 0) {
        referenceScreen = potentialScreens[0];
        benchmarkContext = `Here are benchmark reference screens from our curated library:
${potentialScreens.map((s: any) => `- App: ${s.app?.name}, Screen: "${s.name}", Flow: "${s.flow?.name || 'General'}"`).join('\n')}`;
      }
    } catch (dbErr) {
      console.warn('Benchmark RAG fallback:', dbErr);
    }

    const systemPrompt = `You are a Principal Product Designer at Apple / Linear with world-class UX taste.
Your task is to design a state-of-the-art UI screen based on the user's prompt and our real UX library benchmark.

${benchmarkContext}

CRITICAL RULES:
1. Output MUST be valid, parseable JSON only. Do NOT wrap in markdown \`\`\`json.
2. Return an object matching this EXACT schema:
{
  "title": "Short descriptive screen title",
  "subtitle": "Clear UX rationale or purpose",
  "category": "${category || 'general'}",
  "badge": "Short badge e.g. STEP 1 or PRO",
  "flowStep": "Step indicator e.g. Step 1 of 3",
  "referenceApp": "${referenceScreen?.app?.name || ''}",
  "referenceScreen": "${referenceScreen?.name || ''}",
  "layoutType": "pricing-tiers" | "feature-list" | "card-grid",
  "elements": {
    "heroTitle": "Punchy, modern headline (max 7 words)",
    "heroSubtitle": "Clean supporting copy (max 15 words)",
    "pricingTiers": [
      {
        "id": "tier-1",
        "name": "Standard",
        "price": "Free",
        "period": "",
        "highlight": false,
        "features": ["Feature 1", "Feature 2"]
      },
      {
        "id": "tier-2",
        "name": "Metal",
        "price": "$14.99",
        "period": "/mo",
        "badge": "MOST POPULAR",
        "highlight": true,
        "features": ["18g Metal card", "Unlimited free withdrawals", "5% Vault interest"]
      }
    ],
    "features": [
      { "title": "Feature title", "desc": "Brief 1-line description", "icon": "layers", "tag": "optional tag" },
      { "title": "Feature title", "desc": "Brief 1-line description", "icon": "star", "tag": "optional tag" },
      { "title": "Feature title", "desc": "Brief 1-line description", "icon": "wand", "tag": "optional tag" }
    ],
    "primaryCTA": "Actionable button label",
    "secondaryCTA": "Optional secondary action",
    "disclaimer": "Optional subtext disclaimer"
  },
  "styleTokens": {
    "theme": "dark",
    "accentColor": "#6366F1",
    "bgGradient": "from-[#0F0F14] via-[#09090C] to-[#040406]",
    "cardBg": "bg-white/[0.04] border-white/[0.08]",
    "roundness": "rounded-2xl"
  }
}

3. HIGH TASTE REQUIREMENT:
- If the user prompt asks for tiers / plans / pricing comparison (e.g. Standard vs Metal), set "layoutType": "pricing-tiers" and populate "pricingTiers" with clear contrasting plans!
- Clean copy, zero boilerplate jargon.
- Accent colors must be curated hex values (#6366F1, #0075FF, #10B981, #EC4899, #8B5CF6).`;

    const userContent: any[] = [];
    if (referenceScreen?.imageUrl && (referenceScreen.imageUrl.startsWith('http://') || referenceScreen.imageUrl.startsWith('https://'))) {
      userContent.push({
        type: 'image',
        source: {
          type: 'url',
          url: referenceScreen.imageUrl
        }
      });
      userContent.push({
        type: 'text',
        text: `Inspect the visual hierarchy, component layout, and spacing from this benchmark screen (${referenceScreen.app?.name} - ${referenceScreen.name}). Ground your design in its layout mechanics. User Prompt: "${prompt}" for device: ${device}.`
      });
    } else {
      userContent.push({
        type: 'text',
        text: `Generate a screen spec for device: ${device}. User Prompt: "${prompt}"`
      });
    }

    const message = await client.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: userContent
        }
      ]
    });

    const aiText = message.content
      .filter((block) => block.type === 'text')
      .map((block: any) => block.text)
      .join('\n');

    let cleanJson = aiText.trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanJson = jsonMatch[0];
    }

    const screenData = JSON.parse(cleanJson);
    return {
      screen: screenData,
      referenceScreen: referenceScreen ? {
        id: referenceScreen.id,
        appName: referenceScreen.app?.name,
        screenName: referenceScreen.name,
        imageUrl: referenceScreen.imageUrl
      } : null
    };
  }

  /**
   * Main Dispatcher for Workspace Chat.
   * If useCognitive === true: runs the new Voyage-3 + 2-hop Graph Walk associative search.
   * Otherwise: runs the 100% UNTOUCHED legacy code path so production and teammates are never affected.
   */
  public static async chatWorkspace(params: WorkspaceChatParams) {
    if (params.useCognitive !== false) {
      return this.chatWorkspaceCognitive(params);
    }
    return this.chatWorkspaceLegacy(params);
  }

  /**
   * Resolves vague follow-up prompts (e.g. "show me more examples") into a standalone
   * search query using conversationHistory via a fast Haiku tool_use call.
   */
  private static async contextualizeFollowUpQuery(
    client: Anthropic,
    prompt: string,
    conversationHistory: Array<{ role: string; content: any }>
  ): Promise<string> {
    if (!Array.isArray(conversationHistory) || conversationHistory.length === 0) {
      return prompt;
    }
    try {
      const recentTurns = conversationHistory
        .slice(-4)
        .map((m) => `${m.role}: ${typeof m.content === 'string' ? m.content.slice(0, 300) : ''}`)
        .join('\n');

      const res = await client.messages.create({
        model: 'claude-haiku-4-5',
        max_tokens: 256,
        tools: [
          {
            name: 'rewrite_search_query',
            description: 'Rewrite a follow-up user message into a standalone UX search query.',
            input_schema: {
              type: 'object',
              properties: {
                standaloneQuery: { type: 'string' },
              },
              required: ['standaloneQuery'],
            },
          },
        ],
        tool_choice: { type: 'tool', name: 'rewrite_search_query' },
        messages: [
          {
            role: 'user',
            content: `Conversation so far:\n${recentTurns}\n\nLatest user message: "${prompt}"\n\nRewrite the latest message into a standalone UX search query preserving the topic/domain.`,
          },
        ],
      });

      const toolBlock = res.content.find((b: any) => b.type === 'tool_use') as any;
      const rewritten = toolBlock?.input?.standaloneQuery?.trim();
      if (rewritten) {
        console.log(`[QueryContextualizer] "${prompt}" -> "${rewritten}"`);
        return rewritten;
      }
      return prompt;
    } catch (err) {
      console.warn('[QueryContextualizer] Failed, using raw prompt:', err);
      return prompt;
    }
  }

  /**
   * Dedicated LLM Web Search Agent: gathers live external UX info and context
   * in parallel with the internal CognitiveSearchEngine.
   */
  private static async runWebSearchAgent(client: Anthropic, prompt: string): Promise<string> {
    try {
      const response = await client.messages.create({
        model: 'claude-haiku-4-5',
        max_tokens: 1024,
        tools: [
          {
            type: 'web_search_20250305',
            name: 'web_search',
            max_uses: 2,
          } as any,
        ],
        system:
          'You are a Product, Compliance & Business Strategy Web Search Agent. Infer the domain, region, and intent of the user query, then use web_search to find the most relevant external facts from authoritative sources: applicable regulatory/security/platform rules, market or regional conventions, and quantitative business metrics (conversion %, drop-off, retention, revenue). Only include dimensions that genuinely apply to the query. Never invent numbers or cite low-quality SEO blogs.',
        messages: [{ role: 'user', content: prompt.trim() }],
      });

      const sources: Array<{ title: string; url: string }> = [];
      const seenUrls = new Set<string>();

      for (const block of response.content as any[]) {
        if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
          for (const item of block.content) {
            if (item?.url && !seenUrls.has(item.url)) {
              seenUrls.add(item.url);
              sources.push({ title: item.title || item.url, url: item.url });
            }
          }
        }
        if (block.type === 'text' && Array.isArray(block.citations)) {
          for (const cit of block.citations) {
            if (cit?.url && !seenUrls.has(cit.url)) {
              seenUrls.add(cit.url);
              sources.push({ title: cit.title || cit.url, url: cit.url });
            }
          }
        }
      }

      const rawText = response.content
        .filter((block) => block.type === 'text')
        .map((block: any) => block.text)
        .join('\n')
        .replace(/<\/?cite[^>]*>/gi, '')
        .trim();

      if (sources.length === 0) return rawText;

      const sourceList = sources
        .map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`)
        .join('\n');

      return `${rawText}\n\nWEB SOURCES:\n${sourceList}`;
    } catch (err) {
      console.warn('[WebSearchAgent] Failed, continuing with internal cognitive results only:', err);
      return '';
    }
  }

  /**
   * COGNITIVE ASSOCIATIVE RETRIEVAL ENGINE (Experimental / Stealth Mode)
   */
  public static async chatWorkspaceCognitive(params: WorkspaceChatParams) {
    const { prompt, conversationHistory = [] } = params;
    const client = getAnthropicClient();

    // =========================================================================
    // 1. MULTI-AGENT PARALLEL RETRIEVAL: Cognitive Engine + LLM Web Search Agent
    // =========================================================================
    let cognitiveResults: any = { apps: [], flows: [], rawAnchors: [] };
    let webSearchFindings = '';
    let retrievedScreens: any[] = [];
    let retrievedApps: any[] = [];

    const effectiveQuery = await this.contextualizeFollowUpQuery(client, prompt, conversationHistory);

    const [cogOutcome, webOutcome] = await Promise.allSettled([
      CognitiveSearchEngine.search({ prompt: effectiveQuery, limit: 15 }),
      this.runWebSearchAgent(client, effectiveQuery),
    ]);

    if (cogOutcome.status === 'fulfilled') {
      cognitiveResults = cogOutcome.value;
      console.log(`[chatWorkspace] Cognitive retrieval found ${cognitiveResults.flows?.length || 0} flows, ${cognitiveResults.apps?.length || 0} apps`);
    } else {
      console.warn('[chatWorkspace] Cognitive search warning, falling back:', cogOutcome.reason);
    }

    if (webOutcome.status === 'fulfilled' && webOutcome.value) {
      webSearchFindings = webOutcome.value;
      console.log(`[chatWorkspace] WebSearchAgent returned ${webSearchFindings.length} chars`);
    }

    try {
      // 1B. Fallback keyword search if cognitive search yielded no flows
      if (!cognitiveResults.flows || cognitiveResults.flows.length === 0) {
        const promptKeywords = prompt
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 2 && !['what', 'how', 'does', 'show', 'the', 'and', 'for', 'app', 'apps', 'screen', 'screens', 'with', 'best', 'more', 'about'].includes(w));

        const expandedTerms = new Set<string>(promptKeywords);
        if (promptKeywords.some((w) => w === 'kyc' || w === 'kyb' || w.includes('verif') || w.includes('ident'))) {
          ['verify', 'verifying', 'verification', 'document', 'identity'].forEach((t) => expandedTerms.add(t));
        }
        if (promptKeywords.some((w) => w.includes('pay') || w.includes('transfer') || w.includes('send'))) {
          ['transfer', 'transferring', 'send', 'payment'].forEach((t) => expandedTerms.add(t));
        }
        if (promptKeywords.some((w) => w.includes('splash') || w.includes('launch') || w.includes('start'))) {
          ['pre-onboarding', 'onboarding', 'splash', 'welcome'].forEach((t) => expandedTerms.add(t));
        }

        const searchKeywords = Array.from(expandedTerms).slice(0, 8);
        const searchOrConditions: any[] = [];
        for (const kw of searchKeywords) {
          searchOrConditions.push({ name: { contains: kw, mode: 'insensitive' } });
          searchOrConditions.push({ app: { name: { contains: kw, mode: 'insensitive' } } });
          searchOrConditions.push({ flow: { name: { contains: kw, mode: 'insensitive' } } });
        }

        if (searchOrConditions.length > 0) {
          retrievedScreens = await prisma.screen.findMany({
            where: {
              OR: searchOrConditions,
              imageUrl: { not: '' }
            },
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrl: true,
              screenNo: true,
              uxAnalysis: true,
              keyHighlights: true,
              appId: true,
              flowId: true,
              app: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  appLogo: true,
                  appThumbnail: true,
                  category: { select: { title: true } }
                }
              },
              flow: {
                select: {
                  id: true,
                  name: true,
                  slug: true
                }
              }
            },
            take: 12
          });
        }
      }

      // App fallback / supplement
      retrievedApps = cognitiveResults.apps && cognitiveResults.apps.length > 0
        ? cognitiveResults.apps
        : await prisma.app.findMany({
            select: {
              id: true,
              name: true,
              slug: true,
              appLogo: true,
              appThumbnail: true,
              category: { select: { title: true } }
            },
            take: 20
          });
    } catch (dbErr) {
      console.warn('[chatWorkspace] Non-blocking RAG pre-fetch error:', dbErr);
    }

    // Build verified flow context from cognitive graph reconstruction
    const verifiedFlowsContext = (cognitiveResults.flows || []).map((f: any) => ({
      appName: f.appName,
      appSlug: f.appSlug,
      flowName: f.flowName,
      flowSlug: f.flowSlug,
      description: f.description,
      screens: (f.screens || []).map((s: any) => ({
        screenId: s.id,
        screenName: s.name,
        screenNo: s.screenNo,
        uxAnalysis: s.uxAnalysis?.replace(/<[^>]*>?/gm, '').slice(0, 140) || '',
        keyHighlights: s.keyHighlights?.replace(/<[^>]*>?/gm, '').slice(0, 90) || '',
        isAnchor: s.isAnchor || false
      }))
    }));

    const verifiedAppsContext = retrievedApps.slice(0, 25).map((a: any) => ({
      name: a.name,
      slug: a.slug,
      category: a.category?.title || a.category || 'General',
    }));

    const systemPrompt = `You are Zibo AI, a world-class Staff Product Designer.
Adapt your response structure to fit the user's specific question instead of repeating a fixed template:
- For **flow / journey** requests: lead with 1-3 "interactive_flow" sections and brief step-level notes.
- For **compare** requests: compare apps directly (trade-offs, differences, strengths) using "text" + "interactive_flow" + tailored "insight_card" titles.
- For **situational / critique / security / compliance** requests: give specific, opinionated UX, edge-case, security, and compliance analysis first (and only include "interactive_flow" where it genuinely illustrates the point).

VERIFIED RETRIEVED FLOWS (Chronologically Ordered & Graph-Linked):
${JSON.stringify(verifiedFlowsContext, null, 1)}

MATCHING APPS:
${JSON.stringify(verifiedAppsContext, null, 1)}

COMPONENTS AVAILABLE (mix, reorder, and repeat freely as needed):
1. "text": Concise, specific UX analysis, comparison, or critique (tailored to the question, not generic filler).
2. "interactive_flow": Real app flow with sequential screen cards and the "interactive flow" inspector button.
   - "flowName": The real flow name
   - "appName": Real app name
   - "appSlug": Real app slug
   - "description": 1-sentence overview
   - "screens": Array of screen objects [{ "screenId": "...", "name": "...", "uxAnalysis": "..." }] using the exact screenId values from VERIFIED RETRIEVED FLOWS above.
3. "insight_card": Focused takeaways, trade-offs, or compliance/security checks with a specific, question-relevant title (avoid generic "Key Takeaways" every time).

CRITICAL RULES:
- YOU MUST RETURN VALID JSON MATCHING THE SCHEMA BELOW.
- NEVER return conversational filler or prose outside the JSON.
- Do NOT force every response into the same fixed order of sections; however, ALWAYS include at least 2 rich "sections" (combining "text", "interactive_flow", and/or "insight_card") — NEVER return an empty "sections" array.
- Use the "web_search" tool when helpful to verify live industry benchmarks, compliance/security rules (e.g., NPCI, RBI, GDPR, WCAG), or patterns not covered by the private library, and cite any web sources clearly at the end of your response or in an "insight_card".
- Reference real screenId values AND preserve their exact screen "name" from VERIFIED RETRIEVED FLOWS above. NEVER rename or fabricate "uxAnalysis" to claim a screen shows something it does not (e.g., do not label a notification or card-activation screen as "Document Upload" or "Selfie Liveness Check").
- Only include "interactive_flow" when the retrieved screens genuinely depict the requested topic; for purely conceptual questions where retrieved flows do not match, rely on "text", "insight_card", and "web_search" instead of forcing irrelevant screens.
- Output RAW JSON ONLY without markdown backticks or commentary.

SCHEMA:
{
  "introText": "Crisp 1-2 sentence direct answer.",
  "sections": [
    { "type": "text", "content": "..." },
    { "type": "interactive_flow", "flowName": "...", "appName": "...", "appSlug": "...", "description": "...", "screens": [{ "screenId": "...", "name": "...", "uxAnalysis": "..." }] },
    { "type": "insight_card", "title": "<Specific Title>", "points": ["..."] }
  ],
  "recommendedApps": [{ "name": "...", "slug": "...", "category": "...", "reason": "..." }],
  "suggestedFollowUps": ["Follow-up 1?", "Follow-up 2?"]
}`;

    const editorialRules = [
      'COMPLETENESS RULE: When multiple relevant apps and flows are retrieved, include a rich variety (aim for 6–10 interactive_flow sections and 6–10 recommendedApps) rather than stopping at 2–4.',
      'FAST HYDRATION RULE: For every interactive_flow section, output "screens": [] (empty array) — the backend automatically hydrates the verified screens for each flowName/appSlug.',
      'WRITING & SYNTHESIS RULES: Write like a Principal Product Designer & Strategist — crisp, scannable, and free of textbook clichés. Use short bulleted lists instead of long paragraphs. Never say "your internal library", "in our library", or "category benchmarks" — name the apps directly. Pair the UI/UX execution from the retrieved screens (uxAnalysis, keyHighlights, whereToUse, whereNotToUse, uiElements, patterns) with concrete business metrics/numbers (%, $, drop-off, conversion, retention) from external web context, always wrapped in <cite url="EXACT_URL" title="SOURCE_TITLE">claim with number</cite>. Cite each web source once per bullet/group.',
    ].join('\n');

    const finalSystemPrompt = webSearchFindings
      ? `${systemPrompt}\n\n${editorialRules}\n\nEXTERNAL WEB CONTEXT (combine with the retrieved app flows above; when citing a web source, wrap the cited claim in <cite url="EXACT_URL" title="SOURCE_TITLE">claim</cite> with a space before and after the tag, and NEVER use <cite index="...">):\n${webSearchFindings}`
      : `${systemPrompt}\n\n${editorialRules}`;

    // Formatted messages with multi-turn prompt caching support
    const formattedMessages: any[] = [];
    if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      for (const msg of conversationHistory) {
        if (msg.role && msg.content) {
          formattedMessages.push({
            role: msg.role === 'user' ? ('user' as const) : ('assistant' as const),
            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
          });
        }
      }
    }

    // Cache the previous conversation context breakpoint if thread is multi-turn
    if (formattedMessages.length >= 2) {
      const priorTurn = formattedMessages[formattedMessages.length - 2];
      if (typeof priorTurn.content === 'string') {
        priorTurn.content = [
          {
            type: 'text',
            text: priorTurn.content,
            cache_control: { type: 'ephemeral' }
          }
        ];
      }
    }

    formattedMessages.push({
      role: 'user',
      content: prompt.trim()
    });

    // Invoke Claude with Ephemeral Prompt Caching on verified system RAG context
    const message = await client.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8192,
      tools: [
        {
          name: 'emit_ux_research_response',
          description: 'Emit the structured UX research response with introText, sections, recommendedApps, and suggestedFollowUps.',
          input_schema: {
            type: 'object',
            properties: {
              introText: { type: 'string' },
              sections: { type: 'array', items: { type: 'object' } },
              recommendedApps: { type: 'array', items: { type: 'object' } },
              suggestedFollowUps: { type: 'array', items: { type: 'string' } },
            },
            required: ['introText', 'sections', 'recommendedApps', 'suggestedFollowUps'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'emit_ux_research_response' },
      system: [
        {
          type: 'text',
          text: finalSystemPrompt,
          cache_control: { type: 'ephemeral' }
        }
      ],
      messages: formattedMessages,
    });

    const cacheCreationTokens = (message.usage as any)?.cache_creation_input_tokens || 0;
    const cacheReadTokens = (message.usage as any)?.cache_read_input_tokens || 0;
    if (cacheCreationTokens > 0 || cacheReadTokens > 0) {
      console.log(`[Anthropic PromptCache] Hit! Read: ${cacheReadTokens} tokens (90% cost saved), Created: ${cacheCreationTokens} tokens, Input: ${message.usage.input_tokens} tokens`);
    }

    const toolUseBlock = message.content.find(
      (block: any) => block.type === 'tool_use' && block.name === 'emit_ux_research_response'
    ) as any;

    const aiText = message.content
      .filter((block) => block.type === 'text')
      .map((block: any) => block.text)
      .join('\n');

    let parsedResult: any = toolUseBlock?.input || null;
    if (!parsedResult && aiText) {
      try {
        parsedResult = JSON.parse(aiText.trim());
      } catch (_) {}
    }

    if (!parsedResult) {
      const jsonMatch = aiText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedResult = JSON.parse(jsonMatch[0]);
        } catch (_) {
          try {
            let unclosed = jsonMatch[0];
            const openBrackets = (unclosed.match(/\[/g) || []).length;
            const closeBrackets = (unclosed.match(/\]/g) || []).length;
            const openBraces = (unclosed.match(/\{/g) || []).length;
            const closeBraces = (unclosed.match(/\}/g) || []).length;
            for (let i = 0; i < openBrackets - closeBrackets; i++) unclosed += ']';
            for (let i = 0; i < openBraces - closeBraces; i++) unclosed += '}';
            parsedResult = JSON.parse(unclosed);
          } catch (_) {}
        }
      }
    }

    if (!parsedResult) {
      // Strip any raw schema leak or section markers from intro text
      let cleanIntro = aiText
        .replace(/^\{[\s\S]*?"introText"\s*:\s*"/, '')
        .replace(/"[\s\S]*$/, '')
        .replace(/sections\s*:\s*[\s\S]*$/i, '')
        .replace(/\d+\.\s*type:\s*text[\s\S]*$/i, '')
        .replace(/\\n/g, '\n')
        .trim();

      parsedResult = {
        introText: cleanIntro || aiText,
        sections: [],
        recommendedApps: [],
        uxInsights: "",
        suggestedFollowUps: []
      };
    }

    // Enforce real database screen names and descriptions in chatWorkspaceCognitive
    const realScreenById = new Map<string, { name: string; uxAnalysis: string }>(
      (retrievedScreens || []).map((sc: any) => [
        String(sc.id),
        { name: String(sc.name || ''), uxAnalysis: String(sc.uxAnalysis || '') },
      ])
    );
    if (typeof parsedResult.sections === 'string') {
      try {
        parsedResult.sections = JSON.parse(parsedResult.sections);
      } catch (_) {
        parsedResult.sections = [];
      }
    }
    if (!Array.isArray(parsedResult.sections)) {
      parsedResult.sections = [];
    }
    parsedResult.sections.forEach((s: any) => {
      if (s.screens && Array.isArray(s.screens)) {
        s.screens = s.screens.filter((sc: any) => sc.screenId && realScreenById.has(String(sc.screenId)));
        s.screens.forEach((sc: any) => {
          const real = realScreenById.get(String(sc.screenId))!;
          sc.name = real.name;
          if (real.uxAnalysis) sc.uxAnalysis = real.uxAnalysis;
        });
      }
    });

    const allSlugsOrNames = new Set<string>();
    (parsedResult.recommendedApps || []).forEach((a: any) => {
      if (a.slug) allSlugsOrNames.add(a.slug);
      if (a.name) allSlugsOrNames.add(a.name);
    });
    (parsedResult.comparisonFlows || []).forEach((f: any) => {
      if (f.slug) allSlugsOrNames.add(f.slug);
      if (f.appName) allSlugsOrNames.add(f.appName);
    });
    if (typeof parsedResult.sections === 'string') {
      try {
        parsedResult.sections = JSON.parse(parsedResult.sections);
      } catch (_) {
        parsedResult.sections = [];
      }
    }
    if (!Array.isArray(parsedResult.sections)) {
      parsedResult.sections = [];
    }
    parsedResult.sections.forEach((s: any) => {
      if (s.appName) allSlugsOrNames.add(s.appName);
      if (s.screens && Array.isArray(s.screens)) {
        s.screens.forEach((sc: any) => {
          if (sc.appName) allSlugsOrNames.add(sc.appName);
          if (sc.appSlug) allSlugsOrNames.add(sc.appSlug);
        });
      }
      if (s.headers && Array.isArray(s.headers)) {
        s.headers.slice(1).forEach((h: string) => allSlugsOrNames.add(h));
      }
    });

    const queryList = Array.from(allSlugsOrNames);
    const matchedDbApps = await prisma.app.findMany({
      where: {
        OR: [
          { slug: { in: queryList } },
          { name: { in: queryList } }
        ]
      },
      select: {
        id: true,
        name: true,
        slug: true,
        appLogo: true,
        appThumbnail: true,
        category: { select: { title: true } },
        subcategory: { select: { title: true } },
        screens: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            screenNo: true,
            uxAnalysis: true,
            flow: {
              select: {
                id: true,
                name: true,
                slug: true
              }
            }
          }
        }
      }
    });

    // Collect all candidate screen IDs and app identifiers from Claude's response
    const candidateScreenIds = new Set<string>();
    if (typeof parsedResult.sections === 'string') {
      try {
        parsedResult.sections = JSON.parse(parsedResult.sections);
      } catch (_) {
        parsedResult.sections = [];
      }
    }
    if (!Array.isArray(parsedResult.sections)) {
      parsedResult.sections = [];
    }
    parsedResult.sections.forEach((s: any) => {
      if (s.type === 'single_screen' && s.screenId) {
        candidateScreenIds.add(s.screenId);
      }
      if (s.screens && Array.isArray(s.screens)) {
        s.screens.forEach((sc: any) => {
          if (sc.screenId) candidateScreenIds.add(sc.screenId);
        });
      }
    });

    // Fetch verified screens directly by ID if referenced by Claude
    let directScreens: any[] = [];
    if (candidateScreenIds.size > 0) {
      try {
        directScreens = await prisma.screen.findMany({
          where: { id: { in: Array.from(candidateScreenIds) } },
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            screenNo: true,
            uxAnalysis: true,
            keyHighlights: true,
            app: { select: { name: true, slug: true } },
            flow: { select: { id: true, name: true, slug: true } }
          }
        });
      } catch (e) {
        console.warn('Failed to fetch direct screens by ID:', e);
      }
    }
    const directScreenMap = new Map(directScreens.map((s) => [s.id, s]));

    const enrichedSections = (parsedResult.sections || []).map((sec: any) => {
      // 1. Handle Single Screen Card
      if (sec.type === 'single_screen') {
        const found = (sec.screenId && directScreenMap.get(sec.screenId)) ||
          retrievedScreens.find((rs: any) => rs.id === sec.screenId || (sec.screenName && rs.name.toLowerCase().includes(sec.screenName.toLowerCase())));

        if (found) {
          return {
            ...sec,
            screenId: found.id,
            screenName: found.name || sec.screenName,
            imageUrl: found.imageUrl,
            appName: found.app?.name || sec.appName,
            appSlug: found.app?.slug || sec.appSlug,
            flowName: found.flow?.name || sec.flowName,
            uxAnalysis: sec.uxAnalysis || found.uxAnalysis || '',
            keyHighlights: sec.keyHighlights || found.keyHighlights || ''
          };
        }
      }

      // 2. Handle Interactive Flow
      if (sec.type === 'interactive_flow' || sec.type === 'screen_gallery') {
        const dbApp = matchedDbApps.find(
          (m: any) =>
            (sec.appSlug && m.slug.toLowerCase() === sec.appSlug.toLowerCase()) ||
            (sec.appName && m.name.toLowerCase() === sec.appName.toLowerCase())
        );

        const allAppScreens = dbApp?.screens || [];
        let flowScreens: any[] = [];

        // First check if screens have explicit verified screenIds from prompt
        if (sec.screens && Array.isArray(sec.screens)) {
          const matchedByIds = sec.screens
            .map((sc: any) => (sc.screenId && directScreenMap.get(sc.screenId)) || allAppScreens.find((as: any) => as.id === sc.screenId))
            .filter(Boolean);

          if (matchedByIds.length > 0) {
            flowScreens = matchedByIds;
          }
        }

        // Second check: match by flowName
        if (flowScreens.length === 0 && sec.flowName) {
          flowScreens = allAppScreens.filter((s: any) =>
            s.flow?.name?.toLowerCase().includes(sec.flowName.toLowerCase()) ||
            s.flow?.slug?.toLowerCase().includes(sec.flowName.toLowerCase())
          );
        }

        // Third check: match by screen names
        if (flowScreens.length === 0 && sec.screens && sec.screens.length > 0) {
          const aiScreenNames = sec.screens.map((sc: any) => (sc.name || '').toLowerCase()).filter(Boolean);
          flowScreens = allAppScreens.filter((s: any) =>
            aiScreenNames.some((name: string) => s.name?.toLowerCase().includes(name))
          );
        }

        // Fallback: If still empty, check retrievedScreens matching this app
        if (flowScreens.length === 0) {
          flowScreens = retrievedScreens.filter((rs: any) => rs.app?.slug === sec.appSlug || rs.app?.name === sec.appName);
        }

        flowScreens.sort((a: any, b: any) => (a.screenNo || 0) - (b.screenNo || 0));

        const enrichedScreens = flowScreens.slice(0, 10).map((screen: any, idx: number) => {
          const aiScreenDesc = sec.screens && sec.screens[idx];
          return {
            id: screen.id,
            imageUrl: screen.imageUrl,
            name: screen.name || aiScreenDesc?.name || `Screen ${idx + 1}`,
            uxAnalysis: screen.uxAnalysis || aiScreenDesc?.uxAnalysis || "",
            screenNo: screen.screenNo || idx + 1,
            slug: screen.slug
          };
        });

        return {
          ...sec,
          appSlug: dbApp?.slug || sec.appSlug || sec.appName?.toLowerCase().replace(/\s+/g, '-'),
          screens: enrichedScreens.filter((s: any) => !!s.imageUrl)
        };
      }
      return sec;
    });

    const enrichedComparisonFlows = (parsedResult.comparisonFlows || []).map((flow: any) => {
      const dbMatch = matchedDbApps.find(
        (m: any) =>
          (flow.slug && m.slug.toLowerCase() === flow.slug.toLowerCase()) ||
          (flow.appName && m.name.toLowerCase() === flow.appName.toLowerCase())
      );
      const dbScreens = dbMatch?.screens || [];

      const enrichedSteps = (flow.steps || []).map((step: any, sIdx: number) => {
        const screen = dbScreens[sIdx] || dbScreens[sIdx % (dbScreens.length || 1)] || null;
        return {
          ...step,
          screenImageUrl: screen?.imageUrl || null,
          screenName: screen?.name || null,
          screenId: screen?.id || null,
        };
      });

      return {
        ...flow,
        appLogo: dbMatch?.appLogo || null,
        appThumbnail: dbMatch?.appThumbnail || null,
        slug: dbMatch?.slug || flow.slug,
        appName: dbMatch?.name || flow.appName,
        steps: enrichedSteps,
        totalScreens: dbScreens.length
      };
    });

    const enrichedApps = (parsedResult.recommendedApps || []).map((rec: any) => {
      const dbMatch = matchedDbApps.find(
        (m: any) => m.slug.toLowerCase() === (rec.slug || '').toLowerCase() || m.name.toLowerCase() === rec.name.toLowerCase()
      );
      return {
        id: dbMatch?.id || rec.slug || rec.name,
        name: rec.name,
        slug: dbMatch?.slug || rec.slug,
        category: dbMatch?.subcategory?.title || dbMatch?.category?.title || rec.category || 'Finance',
        reason: rec.reason,
        appLogo: dbMatch?.appLogo || null,
        appThumbnail: dbMatch?.appThumbnail || null,
      };
    });

    return {
      success: true,
      data: {
        introText: parsedResult.introText || "Here are the top recommended apps matching your request.",
        sections: enrichedSections,
        comparisonFlows: enrichedComparisonFlows,
        apps: enrichedApps,
        uxInsights: parsedResult.uxInsights || "",
        suggestedFollowUps: parsedResult.suggestedFollowUps || []
      }
    };
  }

  /**
   * 100% UNTOUCHED ORIGINAL LIVE CHAT CODE (LEGACY PATH)
   * This is executed by default for all standard users and teammates.
   */
  public static async chatWorkspaceLegacy(params: WorkspaceChatParams) {
    const { prompt, conversationHistory = [] } = params;
    const client = getAnthropicClient();

    let appsContextList: any[] = [];
    try {
      const allApps = await prisma.app.findMany({
        select: {
          name: true,
          slug: true,
          appFlows: {
            select: {
              flow: {
                select: {
                  name: true,
                  slug: true,
                }
              }
            },
            take: 10,
          }
        },
        take: 30,
      });

      appsContextList = allApps.map((a: any) => ({
        name: a.name,
        slug: a.slug,
        availableFlows: (a.appFlows || []).map((af: any) => af.flow?.name).filter(Boolean)
      }));
    } catch (dbErr) {
      console.warn('Non-blocking: could not fetch full apps list, continuing with AI generation:', dbErr);
    }

    const systemPrompt = `You are Zibo AI, a world-class Staff Product Designer and interactive canvas AI researcher (like ChatGPT Canvas, Perplexity Pro, and Mobbin AI).
The user is working in an interactive design workspace. Instead of returning a plain wall of text or rigid hardcoded layouts, you dynamically structure your response into an expressive, modular Generative UI (GenUI) array of sections.

Available apps in the UX library:
${JSON.stringify(appsContextList)}

You have the following modular UI components available in your palette:
1. "text": Markdown formatted analysis, explanations, and breakdowns. Use standard markdown formatting (**bold**, lists, etc.).
2. "comparison_table": A structured matrix table comparing UX dimensions, patterns, or heuristics across apps (columns: headers, rows: 2D array of string cells).
3. "timeline": A step-by-step user journey or onboarding flow for an app (with step numbers, titles, badges, and descriptions).
4. "insight_card": High-impact takeaway bullet points or psychological heuristics.
5. "interactive_flow": A full multi-screen app flow (e.g., "Purchasing & Ordering", "Onboarding", "Transfer Money") featuring sequential screen cards and an "interactive flow" inspector button.

DO NOT use "screen_gallery" anymore; always use "interactive_flow" for showing screens.

Respond in valid JSON ONLY with the following schema:
{
  "introText": "A warm, high-level 1-2 sentence executive summary of your findings.",
  "sections": [
    {
      "type": "text",
      "content": "### Detailed Breakdown\\nHere is why this flow works..."
    },
    {
      "type": "interactive_flow",
      "flowName": "Purchasing & Ordering",
      "appName": "Apple Wallet",
      "appSlug": "apple-wallet",
      "description": "Screens for the Purchasing & Ordering flow. Use the interactive flow button to inspect.",
      "screens": [
        { "name": "Card Balance", "uxAnalysis": "Biometric trigger with instant tactile feedback." },
        { "name": "Double-Click to Pay", "uxAnalysis": "Physical button confirmation reducing accidental spend." },
        { "name": "Done / Success", "uxAnalysis": "Haptic chime and checkmark confirming transaction." }
      ]
    },
    {
      "type": "timeline",
      "appName": "Duolingo",
      "steps": [
        {
          "number": 1,
          "title": "Language Selection",
          "badge": "Low friction",
          "description": "Users immediately pick a target language before any registration wall."
        },
        {
          "number": 2,
          "title": "Motivation Framing",
          "badge": "Goal-gradient priming",
          "description": "Asks why you are learning to personalize the journey."
        }
      ]
    },
    {
      "type": "comparison_table",
      "title": "UX Comparison Matrix",
      "headers": ["UX Dimension", "Duolingo", "Cleo"],
      "rows": [
        ["Onboarding Tone", "Gamified, playful & cartoonish", "Witty, conversational AI chat"],
        ["Time to Value", "Instant lesson in < 30 seconds", "Fast chat rapport before bank link"],
        ["Conversion Gate", "Delayed until after 1st lesson completed", "Delayed until value & trust established"]
      ]
    },
    {
      "type": "insight_card",
      "title": "Key UX Takeaways",
      "points": [
        "Delayed registration (soft wall) boosts activation by over 20% compared to upfront auth.",
        "Micro-commitments create cognitive momentum through consistency bias before asking for sensitive bank credentials."
      ]
    }
  ],
  "recommendedApps": [
    {
      "name": "Duolingo",
      "slug": "duolingo",
      "category": "Gamified Education",
      "reason": "Masterclass in gamified commitment escalation"
    }
  ],
  "suggestedFollowUps": [
    "What onboarding patterns work best for financial trust-building?",
    "How does progressive disclosure differ between gamified apps and fintech apps?"
  ]
}

CRITICAL RULES:
1. FOCUS ON THE CURRENT USER PROMPT: 
   - Answer ONLY the user's latest request! Do NOT blend, drag, or copy topics from previous questions unless the user explicitly refers back to them (e.g. "compare those two" or "tell me more about that").
   - If the user switches topics (e.g. from "Venmo retention" to "dashboard design for my finance app"), do NOT re-hash the old topic. Focus 100% on the new subject!
2. FLOW MATCHING & IDENTIFICATION: When generating "interactive_flow", you MUST match the flow directly to the current question!
   - Inspect the app's 'availableFlows' in the context list above and select the exact real flow name that answers the user's prompt (e.g., if the user asks for dashboard inspiration, pick "Dashboard", "Home", or "Account Overview"; do NOT return social feed or onboarding unless asked).
   - Use the exact flowName from 'availableFlows' whenever possible so the database can fetch the real verified screens!
3. PREFER "interactive_flow": When comparing flows, app features, or step-by-step journeys, use "interactive_flow" for each app.
4. Always compose a rich, multi-component visual answer! Combine "text", "interactive_flow", "comparison_table", and "insight_card". Never use "screen_gallery".
5. Keep markdown text concise and readable.
6. Output RAW JSON ONLY without markdown backticks or explanations.`;

    const formattedMessages: any[] = [];
    if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      for (const msg of conversationHistory) {
        if (msg.role && msg.content) {
          formattedMessages.push({
            role: msg.role === 'user' ? ('user' as const) : ('assistant' as const),
            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
          });
        }
      }
    }

    formattedMessages.push({
      role: 'user',
      content: prompt.trim()
    });

    const message = await client.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8192,
      system: systemPrompt,
      messages: formattedMessages,
    });

    const toolUseBlock = message.content.find(
      (block: any) => block.type === 'tool_use' && block.name === 'emit_ux_research_response'
    ) as any;

    const aiText = message.content
      .filter((block) => block.type === 'text')
      .map((block: any) => block.text)
      .join('\n');

    let parsedResult: any = toolUseBlock?.input || null;
    if (!parsedResult && aiText) {
      try {
        parsedResult = JSON.parse(aiText.trim());
      } catch (_) {}
    }

    if (!parsedResult) {
      const jsonMatch = aiText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedResult = JSON.parse(jsonMatch[0]);
        } catch (_) {
          try {
            let unclosed = jsonMatch[0];
            const openBrackets = (unclosed.match(/\[/g) || []).length;
            const closeBrackets = (unclosed.match(/\]/g) || []).length;
            const openBraces = (unclosed.match(/\{/g) || []).length;
            const closeBraces = (unclosed.match(/\}/g) || []).length;
            for (let i = 0; i < openBrackets - closeBrackets; i++) unclosed += ']';
            for (let i = 0; i < openBraces - closeBraces; i++) unclosed += '}';
            parsedResult = JSON.parse(unclosed);
          } catch (_) {}
        }
      }
    }

    if (!parsedResult) {
      // Strip any raw schema leak or section markers from intro text
      let cleanIntro = aiText
        .replace(/^\{[\s\S]*?"introText"\s*:\s*"/, '')
        .replace(/"[\s\S]*$/, '')
        .replace(/sections\s*:\s*[\s\S]*$/i, '')
        .replace(/\d+\.\s*type:\s*text[\s\S]*$/i, '')
        .replace(/\\n/g, '\n')
        .trim();

      parsedResult = {
        introText: cleanIntro || aiText,
        sections: [],
        recommendedApps: [],
        uxInsights: "",
        suggestedFollowUps: []
      };
    }

    const allSlugsOrNames = new Set<string>();
    (parsedResult.recommendedApps || []).forEach((a: any) => {
      if (a.slug) allSlugsOrNames.add(a.slug);
      if (a.name) allSlugsOrNames.add(a.name);
    });
    (parsedResult.comparisonFlows || []).forEach((f: any) => {
      if (f.slug) allSlugsOrNames.add(f.slug);
      if (f.appName) allSlugsOrNames.add(f.appName);
    });
    if (typeof parsedResult.sections === 'string') {
      try {
        parsedResult.sections = JSON.parse(parsedResult.sections);
      } catch (_) {
        parsedResult.sections = [];
      }
    }
    if (!Array.isArray(parsedResult.sections)) {
      parsedResult.sections = [];
    }
    parsedResult.sections.forEach((s: any) => {
      if (s.appName) allSlugsOrNames.add(s.appName);
      if (s.screens && Array.isArray(s.screens)) {
        s.screens.forEach((sc: any) => {
          if (sc.appName) allSlugsOrNames.add(sc.appName);
          if (sc.appSlug) allSlugsOrNames.add(sc.appSlug);
        });
      }
      if (s.headers && Array.isArray(s.headers)) {
        s.headers.slice(1).forEach((h: string) => allSlugsOrNames.add(h));
      }
    });

    const queryList = Array.from(allSlugsOrNames);
    const matchedDbApps = await prisma.app.findMany({
      where: {
        OR: [
          { slug: { in: queryList } },
          { name: { in: queryList } }
        ]
      },
      select: {
        id: true,
        name: true,
        slug: true,
        appLogo: true,
        appThumbnail: true,
        category: { select: { title: true } },
        subcategory: { select: { title: true } },
        screens: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            screenNo: true,
            uxAnalysis: true,
            flow: {
              select: {
                id: true,
                name: true,
                slug: true
              }
            }
          }
        }
      }
    });

    const enrichedSections = (parsedResult.sections || []).map((sec: any) => {
      if (sec.type === 'interactive_flow' || sec.type === 'screen_gallery') {
        const dbApp = matchedDbApps.find(
          (m: any) =>
            (sec.appSlug && m.slug.toLowerCase() === sec.appSlug.toLowerCase()) ||
            (sec.appName && m.name.toLowerCase() === sec.appName.toLowerCase())
        );

        const allAppScreens = dbApp?.screens || [];
        let flowScreens: any[] = [];

        if (sec.flowName) {
          flowScreens = allAppScreens.filter((s: any) =>
            s.flow?.name?.toLowerCase().includes(sec.flowName.toLowerCase()) ||
            s.flow?.slug?.toLowerCase().includes(sec.flowName.toLowerCase())
          );
        }

        if (flowScreens.length === 0 && sec.screens && sec.screens.length > 0) {
          const aiScreenNames = sec.screens.map((sc: any) => sc.name.toLowerCase());
          flowScreens = allAppScreens.filter((s: any) =>
            aiScreenNames.some((name: string) => s.name?.toLowerCase().includes(name))
          );
        }

        if (flowScreens.length === 0) {
          flowScreens = allAppScreens.slice(0, (sec.screens && sec.screens.length > 0) ? sec.screens.length : 5);
        }

        flowScreens.sort((a: any, b: any) => (a.screenNo || 0) - (b.screenNo || 0));

        const enrichedScreens = flowScreens.slice(0, 10).map((screen: any, idx: number) => {
          const aiScreenDesc = sec.screens && sec.screens[idx];
          return {
            id: screen.id,
            imageUrl: screen.imageUrl,
            name: aiScreenDesc?.name || screen.name || `Screen ${idx + 1}`,
            uxAnalysis: aiScreenDesc?.uxAnalysis || screen.uxAnalysis || "",
            screenNo: screen.screenNo || idx + 1,
            slug: screen.slug
          };
        });

        return {
          ...sec,
          appSlug: dbApp?.slug || sec.appSlug || sec.appName?.toLowerCase().replace(/\s+/g, '-'),
          screens: enrichedScreens.filter((s: any) => !!s.imageUrl)
        };
      }
      return sec;
    });

    const enrichedComparisonFlows = (parsedResult.comparisonFlows || []).map((flow: any) => {
      const dbMatch = matchedDbApps.find(
        (m: any) =>
          (flow.slug && m.slug.toLowerCase() === flow.slug.toLowerCase()) ||
          (flow.appName && m.name.toLowerCase() === flow.appName.toLowerCase())
      );
      const dbScreens = dbMatch?.screens || [];

      const enrichedSteps = (flow.steps || []).map((step: any, sIdx: number) => {
        const screen = dbScreens[sIdx] || dbScreens[sIdx % (dbScreens.length || 1)] || null;
        return {
          ...step,
          screenImageUrl: screen?.imageUrl || null,
          screenName: screen?.name || null,
          screenId: screen?.id || null,
        };
      });

      return {
        ...flow,
        appLogo: dbMatch?.appLogo || null,
        appThumbnail: dbMatch?.appThumbnail || null,
        slug: dbMatch?.slug || flow.slug,
        appName: dbMatch?.name || flow.appName,
        steps: enrichedSteps,
        totalScreens: dbScreens.length
      };
    });

    const enrichedApps = (parsedResult.recommendedApps || []).map((rec: any) => {
      const dbMatch = matchedDbApps.find(
        (m: any) => m.slug.toLowerCase() === (rec.slug || '').toLowerCase() || m.name.toLowerCase() === rec.name.toLowerCase()
      );
      return {
        id: dbMatch?.id || rec.slug || rec.name,
        name: rec.name,
        slug: dbMatch?.slug || rec.slug,
        category: dbMatch?.subcategory?.title || dbMatch?.category?.title || rec.category || 'Finance',
        reason: rec.reason,
        appLogo: dbMatch?.appLogo || null,
        appThumbnail: dbMatch?.appThumbnail || null,
      };
    });

    return {
      success: true,
      data: {
        introText: parsedResult.introText || "Here are the top recommended apps matching your request.",
        sections: enrichedSections,
        comparisonFlows: enrichedComparisonFlows,
        apps: enrichedApps,
        uxInsights: parsedResult.uxInsights || "",
        suggestedFollowUps: parsedResult.suggestedFollowUps || []
      }
    };
  }
}
