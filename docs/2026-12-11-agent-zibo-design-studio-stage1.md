# Agent Zibo Design Studio (Stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Stage 1 of the Agent Zibo Design Studio—connecting UX Benchmarking and the `CognitiveSearchEngine` to a provider-agnostic React + custom-styled shadcn/ui generation pipeline, interactive dot-grid canvas, reusable Design Systems library (Option 3b), and native SVG Copy-to-Figma.

**Architecture:** Backend (`apps/api`) adds a 3-stage AI pipeline (Vision Brand Token Extraction → Cognitive UX Context Packing → Surgical React + Custom-Styled shadcn Generation) backed by PostgreSQL (Prisma) and Redis (`ioredis`), behind a provider-agnostic LLM adapter (Gemini / OpenRouter / Anthropic). Frontend (`apps/client`) mounts a fresh `/studio` workspace (ignoring legacy `DesignAgentStudio.tsx`) featuring a dark dot-grid pan/zoom canvas, single-active Sandpack React Sandbox with `html2canvas` inactive thumbnails, Agent Zibo chat + quick actions, reusable Design Systems drawer, and on-demand React upgrade handoff from `BenchmarkReportView.tsx`.

**Tech Stack:** TypeScript, Express, Prisma (PostgreSQL), Redis (`ioredis`), Zod, Node `node:test` (`tsx --test`), React 19, Vite, Tailwind v4, Zustand, `@codesandbox/sandpack-react`, `html2canvas`, Radix UI / shadcn primitives, Lucide icons.

**Spec:** [2026-12-11-agent-zibo-design-studio-design.md](file:///c:/projects/ux-libaray/docs/superpowers/specs/2026-12-11-agent-zibo-design-studio-design.md)

## Global Constraints
- Build completely fresh; do NOT modify or reuse `apps/client/src/Pages/DesignAgentStudio.tsx`.
- No Docker, KVM2, Playwright worker, or custom Figma plugin in Stage 1; deploy straight into existing `apps/api` and `apps/client`.
- Model access must be provider-agnostic via env vars (`STUDIO_LLM_PROVIDER`, `STUDIO_VISION_MODEL`, `STUDIO_CODE_MODEL`) supporting `gemini`, `openrouter`, and `anthropic`.
- Shadcn/ui primitives are used strictly as behavioral/accessibility skeletons and MUST be custom-styled via extracted `BrandTokenSpec` CSS variables (`theme.css`)—never raw stock defaults and never Lorem ipsum.
- Every major generated JSX block must carry a deterministic `data-zibo-id` attribute so Stage 1 click-to-target and Stage 2 AST direct editing work on the same code.
- Benchmark Step 5 runs on-demand (not auto-triggered per benchmark) and must preserve dual-mode compatibility for legacy `<!DOCTYPE html>` static reports.

## Review Focus
1. **Markdown-fenced or truncated LLM React output** — parser must unwrap fenced code blocks, validate a default export, and return a typed `StudioGenerationError` rather than passing broken code to Sandpack (pinned in Task 5).
2. **Noisy/invalid `BrandTokenSpec` values from messy screenshots** — validator must sanitize malformed hex colors and fall back to safe defaults without discarding valid extracted tokens (pinned in Task 3).
3. **Public share link isolation** — unauthenticated `/api/v1/studio/share/:token` must return `404` for private/unknown tokens and omit `userId` and write capabilities (pinned in Task 6).
4. **Cross-user ownership checks on projects and design systems** — editing a `StudioProject` or applying a `DesignSystem` owned by another user must return `404`/`403` (pinned in Task 6).
5. **Legacy static HTML benchmark reports in Step 5** — `BenchmarkReportView.tsx` must detect `<!DOCTYPE html>` and render `template="static"`, while React upgrades render the new Sandbox + "Open in Design Studio" CTA (pinned in Task 10).

---

## File Structure

### Backend (`apps/api`)
- `prisma/schema.prisma` — Add `DesignSystem`, `StudioProject`, `StudioVersion`, `StudioMessage`, `StudioCommentPin` models.
- `src/types/studio.types.ts` — Shared Zod schemas and TypeScript types (`BrandTokenSpec`, `StudioDesignBrief`, `StudioScreenFileMap`, `StudioScreenNode`, `StudioCitation`).
- `src/services/studio-llm.service.ts` — Provider-agnostic vision + code LLM adapter (`gemini`, `openrouter`, `anthropic`).
- `src/services/studio-brand-tokens.service.ts` — Stage A vision Brand Token extractor, Redis cache, and `theme.css` compiler.
- `src/services/studio-context-packer.service.ts` — Stage B `CognitiveSearchEngine` + benchmark findings distiller with Redis caching.
- `src/services/studio-generator.service.ts` — Stage C surgical React + custom-styled shadcn generator, quick actions (Dark Mode, Material 3, Visual Design System frame), and element-targeted edits.
- `src/controllers/studio.controller.ts` & `src/routes/studio.routes.ts` — REST endpoints for projects, versions, undo, chat/generate, design systems CRUD, comment pins, and public share view.
- `src/index.ts` — Mount `/api/v1/studio` routes.

### Frontend (`apps/client`)
- `src/types/studio.types.ts` — Client-side Studio & DesignSystem types + API client (`src/services/studio.api.ts`).
- `src/stores/useStudioStore.ts` — Zustand store for active project, versions, focused screen ID, active tool (`select` | `pan` | `pin`), selected element context, and Design Systems list.
- `src/components/studio/shadcnBundle.ts` — Pre-bundled custom-skinnable shadcn/ui primitives (`/components/ui/*`), `theme.css` injector, and iframe selection/DOM-to-SVG bridge script.
- `src/components/studio/svgClipboard.ts` — Native DOM-to-SVG Copy-to-Figma serializer.
- `src/components/studio/StudioSandboxFrame.tsx` — Single-active Sandpack React Sandbox with `html2canvas` inactive thumbnail, hover/click targeting, and comment pin overlay.
- `src/components/studio/StudioCanvas.tsx` — Dark dot-grid pan/zoom canvas, multi-screen frame layout + flow connectors, bottom floating toolbar, zoom controls.
- `src/components/studio/StudioTopBar.tsx` — Project/Design Systems menu, version switcher, Share modal, Code & Export-to-Figma drawer.
- `src/components/studio/AgentZiboPanel.tsx` — Left panel: Agent Zibo greeting, contextual quick-action chips, streaming/cited chat log, prompt input with `+` attachment & selected element pill.
- `src/components/studio/DesignSystemsDrawer.tsx` — Workspace-wide Design Systems library (browse, preview tokens, apply to current/new project).
- `src/Pages/DesignStudio.tsx` & `src/Pages/SharedStudioView.tsx` — Main `/studio` and `/studio/:projectId` page + public `/studio/share/:token` read-only view.
- `src/components/benchmark/BenchmarkReportView.tsx` & `src/Pages/Benchmark.tsx` — On-demand React upgrade in Step 5, dual-mode legacy HTML support, and "Open in Design Studio" handoff.
- `src/App.tsx` — Register `/studio`, `/studio/:projectId`, and `/studio/share/:token`.

---

### Task 1: Prisma Schema & Studio Domain Types

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/src/types/studio.types.ts`
- Test: `apps/api/src/types/__tests__/studio.types.test.ts`

**Interfaces:**
- Consumes: Existing `User` model in `apps/api/prisma/schema.prisma`
- Produces: Prisma models `DesignSystem`, `StudioProject`, `StudioVersion`, `StudioMessage`, `StudioCommentPin`; Zod schemas `BrandTokenSpecSchema`, `StudioScreenNodeSchema`, `StudioDesignBriefSchema` and inferred TS types from `apps/api/src/types/studio.types.ts`.

- [ ] **Step 1: Write the failing test for Studio Zod schemas**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BrandTokenSpecSchema, StudioScreenNodeSchema } from '../studio.types';

describe('studio.types', () => {
  it('validates a complete BrandTokenSpec and fills safe defaults for omitted optional fields', () => {
    const parsed = BrandTokenSpecSchema.parse({
      palette: {
        background: '#FAF8F5',
        surface: '#FFFFFF',
        primary: '#FF4F40',
        primaryForeground: '#FFFFFF',
        accent: '#14233C',
        textPrimary: '#111827',
        textMuted: '#6B7280',
        border: '#E5E7EB',
      },
      typography: { fontFamilyHint: 'Inter', headingWeight: 700, bodySizePx: 14 },
      geometry: { cardRadiusPx: 20, buttonRadiusPx: 999, density: 'comfortable' },
      sections: ['TopBar', 'BalanceCard', 'QuickActions', 'ActivityList', 'BottomNav'],
    });
    assert.equal(parsed.palette.primary, '#FF4F40');
    assert.equal(parsed.sections.length, 5);
  });

  it('rejects a StudioScreenNode missing /App.tsx in files', () => {
    assert.throws(() =>
      StudioScreenNodeSchema.parse({
        id: 'scr-1',
        name: 'Home',
        device: 'mobile',
        files: { '/theme.css': ':root {}' },
        position: { x: 0, y: 0 },
      })
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx tsx --test apps/api/src/types/__tests__/studio.types.test.ts`
Expected: FAIL with module not found `../studio.types`

- [ ] **Step 3: Implement `apps/api/src/types/studio.types.ts` and add Prisma models to `apps/api/prisma/schema.prisma`**

Add `DesignSystem`, `StudioProject` (`sourceType: BENCHMARK | SCRATCH`, `isPublic`, `shareToken`, `designSystemId`), `StudioVersion` (`name`, `parentVersionId`, `screens`, `undoHistory`), `StudioMessage`, and `StudioCommentPin` (`screenId`, `x`, `y`, `elementId`, `note`, `resolved`) to `apps/api/prisma/schema.prisma`. Implement Zod schemas and types in `apps/api/src/types/studio.types.ts` enforcing `/App.tsx` presence in `StudioScreenNodeSchema`.

- [ ] **Step 4: Run Prisma generate/validate and unit test**

Run: `cd apps/api; npx prisma validate; npx prisma generate; npx tsx --test src/types/__tests__/studio.types.test.ts`
Expected: Prisma schema valid, client generated, and all tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add apps/api/prisma/schema.prisma apps/api/src/types/studio.types.ts apps/api/src/types/__tests__/studio.types.test.ts
git commit -m "feat(studio): add Prisma models and Studio Zod schemas"
```

---

### Task 2: Provider-Agnostic Studio LLM Adapter

**Files:**
- Create: `apps/api/src/services/studio-llm.service.ts`
- Test: `apps/api/src/services/__tests__/studio-llm.service.test.ts`

**Interfaces:**
- Consumes: `getAnthropicClient()` from `apps/api/src/services/ai.service.ts`, env vars `STUDIO_LLM_PROVIDER`, `STUDIO_VISION_MODEL`, `STUDIO_CODE_MODEL`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`
- Produces: `StudioLLMService.complete(req: StudioLLMRequest): Promise<StudioLLMResponse>` and `StudioLLMService.completeJson<T>(req: StudioLLMRequest, schema: z.ZodType<T>): Promise<T>`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { StudioLLMService, resolveStudioLLMConfig } from '../studio-llm.service';

describe('studio-llm.service', () => {
  it('resolves provider and default models from env vars', () => {
    const cfg = resolveStudioLLMConfig({
      STUDIO_LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-key',
    });
    assert.equal(cfg.provider, 'gemini');
    assert.ok(cfg.visionModel.length > 0);
    assert.ok(cfg.codeModel.length > 0);
  });

  it('strips markdown json fences and validates with Zod in completeJson', async () => {
    const schema = z.object({ ok: z.boolean() });
    const res = await StudioLLMService.completeJson(
      { task: 'vision', system: 'test', prompt: 'test' },
      schema,
      async () => ({ text: '```json\n{"ok": true}\n```', provider: 'gemini', model: 'mock' })
    );
    assert.deepEqual(res, { ok: true });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-llm.service.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `apps/api/src/services/studio-llm.service.ts`**

Implement `resolveStudioLLMConfig(env)` and `StudioLLMService` supporting `gemini` (REST `generativelanguage.googleapis.com`), `openrouter` (OpenAI-compatible `openrouter.ai/api/v1/chat/completions`), and `anthropic` (`getAnthropicClient()`), with multimodal image attachment support (`imageBase64` + `mediaType`), optional injectable transport for unit tests, and JSON fence stripping + Zod parsing in `completeJson`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-llm.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/services/studio-llm.service.ts apps/api/src/services/__tests__/studio-llm.service.test.ts
git commit -m "feat(studio): add provider-agnostic LLM adapter for Gemini, OpenRouter, and Anthropic"
```

---

### Task 3: Stage A — Brand Token Extractor, Sanitizer & `theme.css` Compiler

**Files:**
- Create: `apps/api/src/services/studio-brand-tokens.service.ts`
- Test: `apps/api/src/services/__tests__/studio-brand-tokens.service.test.ts`

**Interfaces:**
- Consumes: `StudioLLMService.completeJson`, `BrandTokenSpecSchema` (`studio.types.ts`), `redis` (`apps/api/src/lib/redis.ts`)
- Produces:
  - `sanitizeBrandTokens(raw: unknown): BrandTokenSpec`
  - `compileBrandThemeCss(tokens: BrandTokenSpec, mode?: 'light' | 'dark' | 'material3'): string`
  - `StudioBrandTokensService.extractFromImage(imageBase64: string): Promise<BrandTokenSpec>`

- [ ] **Step 1: Write the failing tests (including Review Focus #2: noisy screenshot values)**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBrandTokens, compileBrandThemeCss } from '../studio-brand-tokens.service';

describe('studio-brand-tokens.service', () => {
  it('sanitizes malformed hex colors while preserving valid extracted tokens', () => {
    const tokens = sanitizeBrandTokens({
      palette: { primary: '#FF4F40', background: 'not-a-hex', surface: '#FFFFFF' },
      typography: { fontFamilyHint: 'Plus Jakarta Sans', headingWeight: 700, bodySizePx: 14 },
      geometry: { cardRadiusPx: 24, buttonRadiusPx: 999, density: 'comfortable' },
      sections: ['BalanceCard'],
    });
    assert.equal(tokens.palette.primary, '#FF4F40');
    assert.match(tokens.palette.background, /^#[0-9A-Fa-f]{6}$/);
  });

  it('compiles CSS variables for shadcn and custom brand surfaces', () => {
    const tokens = sanitizeBrandTokens({ palette: { primary: '#FF4F40' } });
    const css = compileBrandThemeCss(tokens, 'light');
    assert.ok(css.includes('--primary: #FF4F40;'));
    assert.ok(css.includes('--radius-card:'));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-brand-tokens.service.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `apps/api/src/services/studio-brand-tokens.service.ts`**

Implement `sanitizeBrandTokens` (validates hex colors `#RRGGBB`, clamps radii/font sizes, preserves valid fields, fills contrast-safe defaults), `compileBrandThemeCss` (emits `:root` CSS variables for shadcn + brand gradients/radii, with `dark` and `material3` preset overrides), and `extractFromImage` (hashes `imageBase64` with SHA-256 to check/store in Redis with 24h TTL before calling `StudioLLMService.completeJson`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-brand-tokens.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/services/studio-brand-tokens.service.ts apps/api/src/services/__tests__/studio-brand-tokens.service.test.ts
git commit -m "feat(studio): add Stage A Brand Token extractor, sanitizer, and theme.css compiler"
```

---

### Task 4: Stage B — Cognitive UX Context Packer (Upgraded `CognitiveSearchEngine` Bridge)

**Files:**
- Create: `apps/api/src/services/studio-context-packer.service.ts`
- Test: `apps/api/src/services/__tests__/studio-context-packer.service.test.ts`

**Interfaces:**
- Consumes: `CognitiveSearchEngine` (`apps/api/src/services/search/index.ts`), `redis` (`apps/api/src/lib/redis.ts`), `StudioDesignBrief` (`studio.types.ts`)
- Produces: `StudioContextPackerService.buildDesignBrief(params: { prompt?: string; category?: string; flow?: string; benchmarkData?: Record<string, any> }): Promise<StudioDesignBrief>`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { packBenchmarkAndSearchIntoBrief } from '../studio-context-packer.service';

describe('studio-context-packer.service', () => {
  it('promotes benchmark complianceNotes and topRisks into mustFixRules with citations', () => {
    const brief = packBenchmarkAndSearchIntoBrief({
      benchmarkData: {
        industry: 'Fintech',
        flow: 'Transfer Money',
        complianceNotes: [
          { title: 'Mask Balance in Public', detail: 'Hide live bank balance behind tap + PIN', severity: 'high' },
        ],
        businessSummary: {
          topRisks: [{ title: 'Exposed Balance', devAction: 'Mask balance with InputOTP PIN drawer', researchCitation: 'RBI/UPI UX' }],
          quickWins: [],
        },
      },
      retrievedFlows: [
        {
          appName: 'PhonePe',
          flowName: 'UPI Transfer',
          screens: [{ name: 'Confirm Pay', whereToUse: 'Show masked balance toggle', whereNotToUse: 'Never expose raw balance', uiElements: [{ title: 'PIN Sheet' }] }],
        },
      ],
    });
    assert.ok(brief.mustFixRules.some((r) => r.includes('Mask Balance')));
    assert.ok(brief.provenPatterns.some((p) => p.includes('PhonePe')));
    assert.ok(brief.recommendedPrimitives.includes('InputOTP'));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-context-packer.service.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `apps/api/src/services/studio-context-packer.service.ts`**

Implement pure `packBenchmarkAndSearchIntoBrief` (extracts `mustFixRules`, `provenPatterns`, `antiPatterns` from `whereNotToUse`, `recommendedPrimitives` mapped to our shadcn catalog, and `citations`) and `StudioContextPackerService.buildDesignBrief` (queries `CognitiveSearchEngine` using prompt/industry/flow, caches result in Redis for 1h, and returns `StudioDesignBrief`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-context-packer.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/services/studio-context-packer.service.ts apps/api/src/services/__tests__/studio-context-packer.service.test.ts
git commit -m "feat(studio): add Cognitive UX Context Packer bridging CognitiveSearchEngine and benchmarks"
```

---

### Task 5: Stage C — Surgical React + Custom-Styled shadcn/ui Generator

**Files:**
- Create: `apps/api/src/services/studio-generator.service.ts`
- Test: `apps/api/src/services/__tests__/studio-generator.service.test.ts`

**Interfaces:**
- Consumes: `StudioLLMService.complete`, `compileBrandThemeCss`, `StudioDesignBrief`, `BrandTokenSpec`
- Produces:
  - `parseGeneratedReactCode(raw: string): string` (throws `StudioGenerationError` on truncated/invalid output)
  - `StudioGeneratorService.generateSurgicalUpgrade(params): Promise<{ files: Record<string, string>; summary: string; citations: StudioCitation[] }>`
  - `StudioGeneratorService.generateFlowFromScratch(params): Promise<{ screens: StudioScreenNode[]; summary: string; citations: StudioCitation[] }>`
  - `StudioGeneratorService.applyStudioEdit(params): Promise<{ files: Record<string, string>; summary: string }>`
  - `StudioGeneratorService.generateDesignSystemFrame(tokens: BrandTokenSpec, projectTitle: string): { files: Record<string, string> }`

- [ ] **Step 1: Write the failing tests (including Review Focus #1: fenced & truncated output)**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGeneratedReactCode, StudioGenerationError, StudioGeneratorService } from '../studio-generator.service';

describe('studio-generator.service', () => {
  it('unwraps tsx markdown fences and accepts valid default-exported React code', () => {
    const code = parseGeneratedReactCode('```tsx\nexport default function App() { return <div data-zibo-id="root">Hi</div>; }\n```');
    assert.ok(code.startsWith('export default function App'));
  });

  it('throws StudioGenerationError when output is truncated or lacks default export', () => {
    assert.throws(() => parseGeneratedReactCode('export default function App() { return <div>'), StudioGenerationError);
    assert.throws(() => parseGeneratedReactCode('const x = 1;'), StudioGenerationError);
  });

  it('generates a deterministic Visual Design System showcase frame showing colors, typography, and custom-styled shadcn components', () => {
    const res = StudioGeneratorService.generateDesignSystemFrame(
      {
        palette: { background: '#FAF8F5', surface: '#FFFFFF', primary: '#FF4F40', primaryForeground: '#FFFFFF', accent: '#14233C', textPrimary: '#111827', textMuted: '#6B7280', border: '#E5E7EB' },
        typography: { fontFamilyHint: 'Inter', headingWeight: 700, bodySizePx: 14 },
        geometry: { cardRadiusPx: 20, buttonRadiusPx: 999, density: 'comfortable' },
        sections: [],
      },
      'Monzo Pay'
    );
    assert.ok(res.files['/App.tsx'].includes('InputOTP'));
    assert.ok(res.files['/App.tsx'].includes('Monzo Pay'));
    assert.ok(res.files['/theme.css'].includes('--primary: #FF4F40;'));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-generator.service.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `apps/api/src/services/studio-generator.service.ts`**

Implement `parseGeneratedReactCode` (fence stripping, balanced brace check, default export check, `StudioGenerationError`), system prompts enforcing custom-styled shadcn primitives + `BrandTokenSpec` preservation + `data-zibo-id` attributes + zero Lorem ipsum, and deterministic `generateDesignSystemFrame` rendering live color swatches, typography scale, radius tokens, and interactive custom-styled shadcn components (`Button`, `Card`, `Input`, `InputOTP`, `Badge`, `Tabs`, `Switch`, `Drawer`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api; npx tsx --test src/services/__tests__/studio-generator.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/services/studio-generator.service.ts apps/api/src/services/__tests__/studio-generator.service.test.ts
git commit -m "feat(studio): add Stage C surgical React + custom-styled shadcn generator"
```

---

### Task 6: Studio Backend REST API (Projects, Versions, Design Systems, Comment Pins, Public Share)

**Files:**
- Create: `apps/api/src/controllers/studio.controller.ts`
- Create: `apps/api/src/routes/studio.routes.ts`
- Modify: `apps/api/src/index.ts`
- Test: `apps/api/src/controllers/__tests__/studio.controller.test.ts`

**Interfaces:**
- Consumes: `StudioBrandTokensService`, `StudioContextPackerService`, `StudioGeneratorService`, `prisma`, `authenticateUser`, `aiRateLimiter`
- Produces: Express routes mounted at `/api/v1/studio`:
  - `GET /projects`, `POST /projects/from-benchmark`, `POST /projects/from-prompt`, `GET /projects/:id`, `PATCH /projects/:id/share`
  - `POST /projects/:id/chat` (in-place edit + undo snapshot), `POST /projects/:id/undo`, `POST /projects/:id/variations` (forks new `StudioVersion`: dark mode / material3 / duplicate)
  - `POST /projects/:id/design-system` (generates Visual Design System frame + persists reusable `DesignSystem` record)
  - `GET /design-systems`, `POST /projects/:id/apply-design-system`
  - `GET /projects/:id/pins`, `POST /projects/:id/pins`, `PATCH /pins/:pinId/resolve`
  - `GET /share/:token` (unauthenticated read-only)

- [ ] **Step 1: Write the failing tests (including Review Focus #3 & #4: share isolation and cross-user ownership)**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertProjectOwnership, sanitizePublicSharePayload } from '../studio.controller';

describe('studio.controller guards', () => {
  it('throws 404 when user does not own project or design system', () => {
    assert.throws(() => assertProjectOwnership({ userId: 'user-a' }, 'user-b'), /NOT_FOUND/);
  });

  it('strips userId and returns null for private projects in public share payload', () => {
    assert.equal(sanitizePublicSharePayload({ isPublic: false, userId: 'u1', title: 'Secret', versions: [] }), null);
    const pub = sanitizePublicSharePayload({ isPublic: true, userId: 'u1', title: 'Monzo Fix', versions: [] });
    assert.ok(pub);
    assert.equal('userId' in pub, false);
    assert.equal(pub.title, 'Monzo Fix');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api; npx tsx --test src/controllers/__tests__/studio.controller.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `studio.controller.ts`, `studio.routes.ts`, and mount `/api/v1/studio` in `apps/api/src/index.ts`**

Implement all controller handlers with `assertProjectOwnership` on every authenticated project/design-system mutation, `sanitizePublicSharePayload` on `GET /share/:token`, and mount `studioRoutes` in `apps/api/src/index.ts`.

- [ ] **Step 4: Run tests and TypeScript build check**

Run: `cd apps/api; npx tsx --test src/controllers/__tests__/studio.controller.test.ts; npx tsc --noEmit`
Expected: All tests PASS and zero TS errors.

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/controllers/studio.controller.ts apps/api/src/routes/studio.routes.ts apps/api/src/index.ts apps/api/src/controllers/__tests__/studio.controller.test.ts
git commit -m "feat(studio): add Studio REST API for projects, versions, design systems, pins, and share"
```

---

### Task 7: Client Sandbox shadcn Bundle, Iframe Bridge & DOM-to-SVG Copy-to-Figma

**Files:**
- Create: `apps/client/src/types/studio.types.ts`
- Create: `apps/client/src/services/studio.api.ts`
- Create: `apps/client/src/components/studio/shadcnBundle.ts`
- Create: `apps/client/src/components/studio/svgClipboard.ts`

**Interfaces:**
- Consumes: `/api/v1/studio/*` endpoints
- Produces:
  - `buildSandboxFiles(screenFiles: Record<string, string>, themeCss: string): Record<string, string>` (merges ~15 custom-skinnable shadcn primitives under `/components/ui/*`, `/lib/utils.ts`, `/zibo-bridge.ts`, Tailwind CDN/config, and `theme.css`)
  - `serializeDomToFigmaSvg(rootEl: HTMLElement): string` & `copySvgToClipboard(svg: string): Promise<void>`

- [ ] **Step 1: Create `apps/client/src/types/studio.types.ts` and `apps/client/src/services/studio.api.ts`**

Mirror backend types (`StudioProject`, `StudioVersion`, `StudioScreenNode`, `StudioMessage`, `StudioCommentPin`, `DesignSystem`, `BrandTokenSpec`) and typed Axios methods for every `/api/v1/studio/*` route.

- [ ] **Step 2: Create `apps/client/src/components/studio/shadcnBundle.ts`**

Implement `buildSandboxFiles` bundling ~15 theme-variable-driven shadcn/ui primitives (`Button`, `Card`, `Badge`, `Input`, `InputOTP`, `Drawer`, `Dialog`, `Tabs`, `Switch`, `Avatar`, `Separator`, `Sheet`, `Progress`, `Alert`, `ScrollArea`) plus `/zibo-bridge.ts` that listens for `ZIBO_SET_MODE` (`select` | `preview` | `pin`), highlights hovered `[data-zibo-id]` nodes, and posts `ZIBO_ELEMENT_SELECTED` / `ZIBO_PIN_DROPPED` / `ZIBO_SVG_SNAPSHOT` messages to parent.

- [ ] **Step 3: Create `apps/client/src/components/studio/svgClipboard.ts`**

Implement `serializeDomToFigmaSvg` (walks rendered DOM + `getComputedStyle` to emit clean Figma-importable `<svg>` with `<rect>`, `<text>`, fills, radii, and opacity) and `copySvgToClipboard`.

- [ ] **Step 4: Verify client TypeScript compiles cleanly**

Run: `cd apps/client; npx tsc --noEmit`
Expected: Exit code 0, zero TypeScript errors.

- [ ] **Step 5: Commit**

```powershell
git add apps/client/src/types/studio.types.ts apps/client/src/services/studio.api.ts apps/client/src/components/studio/shadcnBundle.ts apps/client/src/components/studio/svgClipboard.ts
git commit -m "feat(studio): add client API, custom-skinnable shadcn Sandbox bundle, and SVG Copy-to-Figma"
```

---

### Task 8: Studio Canvas, Single-Active Sandbox Frame & Top/Bottom Toolbars

**Files:**
- Create: `apps/client/src/stores/useStudioStore.ts`
- Create: `apps/client/src/components/studio/StudioSandboxFrame.tsx`
- Create: `apps/client/src/components/studio/StudioCanvas.tsx`
- Create: `apps/client/src/components/studio/StudioTopBar.tsx`

**Interfaces:**
- Consumes: `buildSandboxFiles`, `copySvgToClipboard`, `studioApi`
- Produces: Zustand store `useStudioStore` + UI components `StudioTopBar`, `StudioCanvas`, `StudioSandboxFrame` matching the dark dot-grid Version A mockup.

- [ ] **Step 1: Implement `apps/client/src/stores/useStudioStore.ts`**

Manage `project`, `activeVersionId`, `focusedScreenId`, `activeTool` (`select` | `pan` | `pin`), `selectedElement` (`{ ziboId, tagName, textPreview }`), `pins`, `designSystems`, `zoom`, `panOffset`, and `codeDrawerOpen`.

- [ ] **Step 2: Implement `StudioSandboxFrame.tsx`**

Render live `@codesandbox/sandpack-react` (`template="react-ts"`, custom preview-only layout) when `isFocused` is true; capture `html2canvas` thumbnail on blur/update and render lightweight snapshot preview when unfocused (clicking activates immediately). Render persisted `StudioCommentPin` markers on top of the frame.

- [ ] **Step 3: Implement `StudioCanvas.tsx` and `StudioTopBar.tsx`**

`StudioCanvas`: infinite dark dot-grid background (`#121212` with subtle dot pattern), mouse wheel/drag pan & zoom, side-by-side multi-screen frames with SVG flow connectors, bottom floating toolbar (Select, Pan, Add Screen Frame, Comment Pin), and bottom-right `+` / `-` zoom controls.
`StudioTopBar`: Menu button (opens Projects / Design Systems drawer), Version switcher (`Version A`, `Version B`), `Share` button (toggles public link + copies URL), Undo button, and `Code / Copy to Figma` drawer showing `App.tsx`, `theme.css`, and `/components/ui/*` shadcn components.

- [ ] **Step 4: Verify client build compiles**

Run: `cd apps/client; npx tsc --noEmit`
Expected: Exit code 0.

- [ ] **Step 5: Commit**

```powershell
git add apps/client/src/stores/useStudioStore.ts apps/client/src/components/studio/StudioSandboxFrame.tsx apps/client/src/components/studio/StudioCanvas.tsx apps/client/src/components/studio/StudioTopBar.tsx
git commit -m "feat(studio): add dot-grid StudioCanvas, single-active SandboxFrame, and TopBar"
```

---

### Task 9: Agent Zibo Panel, Reusable Design Systems Drawer (Option 3b) & Studio Pages

**Files:**
- Create: `apps/client/src/components/studio/AgentZiboPanel.tsx`
- Create: `apps/client/src/components/studio/DesignSystemsDrawer.tsx`
- Create: `apps/client/src/Pages/DesignStudio.tsx`
- Create: `apps/client/src/Pages/SharedStudioView.tsx`
- Modify: `apps/client/src/App.tsx`

**Interfaces:**
- Consumes: `useStudioStore`, `StudioTopBar`, `StudioCanvas`, `studioApi`
- Produces: Routes `/studio`, `/studio/:projectId` (protected), and `/studio/share/:token` (public read-only).

- [ ] **Step 1: Implement `AgentZiboPanel.tsx`**

Left panel matching the Version A mockup: Agent Zibo logo + *"Hi, I'm Agent Zibo — What do you want me to do today?"*, contextual quick-action chips (*"Fix all benchmark issues"*, *"Generate dark mode variation"*, *"Create a design system out of this"*, *"Redesign this screen with Material 3"*), chat message history with collapsible benchmark/UX-library citations, selected element/pin chip above the input, and prompt box with `+` image attachment button.

- [ ] **Step 2: Implement `DesignSystemsDrawer.tsx` (Option 3b)**

Drawer listing all saved workspace `DesignSystem` records with color swatch previews, font labels, and *"Apply to Project"* / *"Start New Project with this System"* buttons.

- [ ] **Step 3: Implement `DesignStudio.tsx`, `SharedStudioView.tsx`, and register routes in `apps/client/src/App.tsx`**

Wire `/studio`, `/studio/:projectId`, and `/studio/share/:token` in `apps/client/src/App.tsx` without touching `LazyDesignAgentStudio`.

- [ ] **Step 4: Verify full client production build**

Run: `cd apps/client; npm run build`
Expected: Vite production build succeeds with zero errors.

- [ ] **Step 5: Commit**

```powershell
git add apps/client/src/components/studio/AgentZiboPanel.tsx apps/client/src/components/studio/DesignSystemsDrawer.tsx apps/client/src/Pages/DesignStudio.tsx apps/client/src/Pages/SharedStudioView.tsx apps/client/src/App.tsx
git commit -m "feat(studio): add Agent Zibo panel, Design Systems library drawer, and Studio routes"
```

---

### Task 10: Benchmark → Studio Handoff (On-Demand Step 5 React Upgrade + Legacy Compatibility)

**Files:**
- Modify: `apps/client/src/components/benchmark/BenchmarkReportView.tsx`
- Modify: `apps/client/src/Pages/Benchmark.tsx`

**Interfaces:**
- Consumes: `studioApi.createFromBenchmark`, `StudioSandboxFrame`, `copySvgToClipboard`
- Produces: On-demand *"Generate Improved React UI"* & *"Open in Design Studio"* buttons in Step 5 of `BenchmarkReportView.tsx`, with dual-mode detection for legacy `<!DOCTYPE html>` static reports (Review Focus #5).

- [ ] **Step 1: Update `BenchmarkReportView.tsx` Step 5 for on-demand React upgrade + legacy dual-mode**

Detect `improvedDesignCode?.trimStart().startsWith('<!DOCTYPE html')` to keep legacy static reports rendering in `template="static"`. For new benchmarks, show an on-demand *"Upgrade to React + Open in Design Studio"* CTA card; when generated, render the live React + custom-styled shadcn preview alongside **"Open in Design Studio"**, **"Copy to Figma"**, and **"Copy React Code"** actions.

- [ ] **Step 2: Wire handoff in `apps/client/src/Pages/Benchmark.tsx`**

Call `studioApi.createFromBenchmark({ imageBase64, benchmarkData, title })`, store the created `projectId`, render the upgraded React preview inline in Step 5, and navigate to `/studio/${projectId}` when the user clicks **"Open in Design Studio"**.

- [ ] **Step 3: Run full build across API and Client**

Run: `cd apps/api; npx tsc --noEmit; npx tsx --test src/types/__tests__/studio.types.test.ts src/services/__tests__/studio-llm.service.test.ts src/services/__tests__/studio-brand-tokens.service.test.ts src/services/__tests__/studio-context-packer.service.test.ts src/services/__tests__/studio-generator.service.test.ts src/controllers/__tests__/studio.controller.test.ts`
Run: `cd apps/client; npm run build`
Expected: All API unit tests PASS and both API + Client compile cleanly.

- [ ] **Step 4: Commit**

```powershell
git add apps/client/src/components/benchmark/BenchmarkReportView.tsx apps/client/src/Pages/Benchmark.tsx
git commit -m "feat(studio): wire on-demand Benchmark Step 5 React upgrade and Studio handoff"
```
