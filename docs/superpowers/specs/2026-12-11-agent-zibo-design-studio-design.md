# Agent Zibo Design Studio — Design Document

**Date:** 2026-12-11  
**Status:** Ready for User Approval  
**Scope:** Project (Multi-stage build: Stage 1 Core Studio + Stage 2 AST-Synced Direct Editing)

---

## 1. Intent & Why

UX benchmarking alone is a diagnostic tool, not a sticky enough selling point. Users upload a screen, read a list of UX and compliance issues, and then have to fix everything manually in Figma or code. Meanwhile, generic AI UI generators like **Google Stitch** produce generic prompt-to-UI screens that ignore real industry patterns, miss domain-specific compliance/privacy bugs, and discard the user's actual brand identity.

**Agent Zibo Design Studio** closes the loop from **Benchmark → Evidence-Backed React Upgrade → Interactive Studio → Reusable Design System & Figma/Code Handoff**. Its competitive moat is our proprietary UX library (`App`, `Flow`, `Screen`, `ScreenJourney`, `uxAnalysis`, `whereToUse`, `whereNotToUse`, `trustTags`, `accessibilityTags`), our structured `benchmark-rubric.ts` checks, and our `CognitiveSearchEngine`.

Concrete example of what makes this beat Google Stitch:
- A user uploads a UPI / money-transfer screen that exposes the user's live bank balance directly on the screen.
- Our benchmark flags this as a **privacy/compliance and real-world usability issue** (in public places, bystanders can see the user's balance—a security and embarrassment risk).
- Instead of replacing the screen with a generic Dribbble/SaaS template, Agent Zibo **extracts and preserves the user's own colors, fonts, spacing, and layout**, and **surgically upgrades** the screen in live React (e.g., masking the balance by default with a tap-to-reveal + PIN entry drawer using interactive shadcn primitives).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Benchmark → Surgical React Upgrade:** Replace the static HTML/CSS preview in Step 5 of `BenchmarkReportView.tsx` with an on-demand live React + Tailwind + shadcn/ui upgrade that preserves the user's brand tokens and fixes every flagged benchmark/compliance issue.
2. **Seamless Studio Handoff:** Users can jump directly from the Benchmark Report into the new **Agent Zibo Design Studio** (built completely fresh; ignoring existing `DesignAgentStudio.tsx`) with their uploaded screen, benchmark report, brand tokens, and generated React screen pre-loaded.
3. **Grounded Flow Creation from Scratch:** Users can also start in the Studio without a benchmark upload and generate single screens or multi-screen app flows grounded in our UX library via an enhanced `CognitiveSearchEngine`.
4. **Interactive React + Custom-Designed shadcn/ui:** Use shadcn/ui as the **behavioral/accessibility skeleton** (modals, bottom drawers, `InputOTP`, tabs, sheets) to keep code clean and reliable, **never as raw stock defaults**. Agent Zibo custom-designs and skins every component to match the user's extracted Brand Tokens (gradients, radii, typography, elevation, mobile-native surfaces) so consumer apps retain their real visual craft. Users can **see all custom-styled components** live in their Design System showcase frame and inspect/export the full React code in the Code view.
5. **Reusable Design Systems (Option 3b):** Clicking *"Create a design system out of this"* both renders a visual Design System frame on the canvas (showing extracted colors, fonts, typography scale, spacing, and live styled shadcn components) **and** saves it as a reusable workspace-wide `DesignSystem` that users can browse and apply to other projects.
6. **Copy-to-Figma & Clean Code Export:** Users can one-click copy the generated design to Figma via native DOM-to-SVG clipboard paste (letting designers add Auto-Layout in Figma if desired) or copy/download clean React + Tailwind + shadcn code.
7. **Both AI Editing & Direct Canvas Editing (Phased):** Ship click-to-target AI editing in Stage 1; layer AST-synced layout-safe direct editing (inline text, colors, spacing, section reorder) in Stage 2 without re-architecting the canvas.

### Non-Goals
- **No self-hosted LLM inference on Hostinger KVM2:** KVM2 (CPU-only, 2 vCPU, 8 GB RAM) cannot run a vision+code model capable of beating Google Stitch.
- **No Docker migration or Playwright verification worker in Stage 1:** Build directly into the existing non-Dockerized `apps/api` and `apps/client` staging/dev setup.
- **No custom Figma plugin in Stage 1:** Native DOM-to-SVG clipboard copy is sufficient for Stage 1; designers can apply Auto-Layout in Figma if needed.
- **No freeform Figma vector drawing engine:** We are not building pen tools, boolean vector paths, or arbitrary `position: absolute` canvas dragging that destroys responsive React code.
- **No reuse of legacy `DesignAgentStudio.tsx`:** The new Studio is built cleanly from scratch.
- **No "Lorem ipsum" or Dribbble-style generic overhauls:** Current `improveDesign()` instructions in `apps/api/src/services/ai.service.ts` that encourage Dribbble aesthetics and Lorem ipsum must be replaced, not carried over.

### Anti-Goals (What would make this a failure even if it technically works)
- **Generic shadcn/SaaS look:** If a consumer fintech app (like Monzo or a UPI app) comes out looking like a default black-and-white Vercel dashboard, we failed.
- **Destructive redesigns:** If fixing a single compliance bug (like masking a balance) alters the user's brand colors, typography, or layout unnecessarily, designers will reject it.
- **Broken or truncated code previews:** If generated React code frequently fails to compile or cuts off mid-file, trust collapses immediately.

---

## 3. Constraints

1. **Compute & Model Budget:**
   - Testing and early production must work with **free or low-cost cloud vision + code APIs** (e.g., Gemini API free tier, OpenRouter vision/code models, or existing Anthropic API keys).
   - Model access must be behind a **provider-agnostic LLM adapter** so we can swap or route models (fast/cheap model for token extraction & small edits; stronger model for initial surgical React generation) via environment config without touching Studio logic.
2. **Existing Infrastructure Alignment (No Docker in Stage 1):**
   - Deploy straight into the existing `apps/api` and `apps/client` staging and dev environments.
   - Frontend: React 19, Vite, Tailwind v4, Zustand, `@codesandbox/sandpack-react`, `html2canvas` (all already installed in `apps/client/package.json`), Radix UI / shadcn primitives, Lucide icons.
   - Backend: Express, TypeScript, Prisma (PostgreSQL), Redis (`ioredis`), `socket.io`, `zod`.

---

## 4. Approaches Considered

| Approach | Summary | Tradeoffs | Verdict |
|---|---|---|---|
| **1. AST-Synced React + shadcn Studio (Day 1)** | Live React+shadcn sandbox with JSX element IDs mapped to source AST for inline text/style/reorder editing + AI chat from the start. | Delivers both editing modes immediately, but delays proving the core AI/benchmark quality behind weeks of AST editor complexity. | Strong target architecture, high upfront risk. |
| **2. JSON Scene Graph Canvas → React & Figma Compiler** | AI outputs a custom JSON UI tree; canvas renders JSON for Figma-like dragging; deterministic compiler outputs React + Figma. | Best freeform dragging and 1-to-1 Figma export, but AI is much weaker at rich interactive flows (e.g. tap-to-reveal PIN drawer) inside a custom JSON schema, and takes 3–5× longer to build. | Rejected (hurts interactivity & speed). |
| **3. Validate AI Edge First (Stage 1), Layer AST Direct Edit Second (Stage 2)** | Build on Approach 1's exact React + shadcn + Brand Token + `CognitiveSearchEngine` foundation, shipping click-to-target AI editing + Figma SVG export + reusable Design Systems in Stage 1, then adding AST-synced direct editing in Stage 2. | Direct inline editing arrives in Stage 2 rather than day one, but nothing is thrown away and we validate "better than Stitch" with real designs fastest. | **Selected by user.** |

---

## 5. System Architecture & Key Decisions

### 5.1 User Flows & Studio UI (Matching the "Version A" Mockup)
- **Layout:**
  - **Top bar:** Menu/projects & Design Systems drawer, version switcher (`Version A`, `Version B`, etc.), right-side `Share`, user avatar, and `Code / Export to Figma` toggle.
  - **Left panel (Agent Zibo):** Greeting ("Hi, I'm Agent Zibo — What do you want me to do today?"), contextual quick-action chips (e.g., *"Fix all benchmark issues"*, *"Generate dark mode variation"*, *"Create a design system out of this"*, *"Redesign this screen with Material 3"*), chat history with collapsible reasoning/evidence citations from the benchmark & UX library, and prompt input with `+` attachment button.
  - **Center canvas:** Infinite dark dot-grid canvas (`pan` + `zoom` controls in bottom-right) hosting one or more **Sandbox** device frames (mobile default `390×844`, plus desktop option for web apps). Multi-screen flows render frames side-by-side with simple visual flow connectors.
  - **Multi-Screen Canvas Performance `[Assistant Call]`:** Every screen always stores and exports 100% real React + Tailwind + shadcn code. To keep multi-screen flows fast in the browser, only the **currently focused frame** runs an active Sandpack bundler; unfocused frames show a lightweight preview thumbnail (`html2canvas`) and wake up into live interactive React the moment you click them.
  - **Bottom floating toolbar:**
    - *Stage 1:* Select/Target Element (click any component inside the Sandbox to attach it as context to Agent Zibo), Pan (Hand), Add Frame / New Screen in Flow, Comment Pin.
    - *Stage 2:* Text tool & inline Inspector panel powered by AST sync.
  - **Share & Comment Pin Semantics `[Assistant Call]`:**
    - `Share`: Public read-only link backed by `shareToken` + `isPublic` on `StudioProject` (renders the canvas/frames in read-only mode without requiring login).
    - `Comment Pin`: Persisted spatial annotations on the project (`screenId`, `x`, `y`, `elementId`, `note`, `resolved`) so designers can pin feedback on specific spots and trigger Agent Zibo to resolve them.
  - **Backend Caching & Persistence:** Use existing PostgreSQL (Prisma) for all projects, versions, messages, design systems, and comment pins, and existing **Redis (`ioredis`)** to cache `CognitiveSearchEngine` context briefs and repeated token extractions for low latency.

### 5.2 Three-Stage AI Generation Pipeline (Provider-Agnostic)
*`[Assistant Call]`* Split generation into structured extraction + cognitive context packing + grounded React generation rather than a single monolithic prompt.

1. **LLM Provider Adapter (`apps/api/src/services/studio-llm.service.ts`):**
   - Unified interface supporting **Gemini** (free tier for testing/prototyping), **OpenRouter**, and **Anthropic** (already in `ai.service.ts`), configured via env vars (`STUDIO_LLM_PROVIDER`, `STUDIO_VISION_MODEL`, `STUDIO_CODE_MODEL`).
   - Streaming support for Agent Zibo chat + structured JSON output (`zod`-validated) for `BrandTokenSpec`.

2. **Stage A — Brand Token & Layout Extraction (Vision):**
   - When coming from Benchmark (or an uploaded reference screenshot), the vision model extracts a strict `BrandTokenSpec` JSON:
     - Palette (`background`, `surface`, `primary`, `primaryForeground`, `accent`, `textPrimary`, `textMuted`, `border`, gradients)
     - Typography (`fontFamilyHint`, heading/body weight & scale)
     - Geometry (`cardRadius`, `buttonRadius`, `density`: compact/comfortable)
     - Structural inventory (ordered list of sections/components currently on the screen, e.g., top bar, balance card, quick actions, activity list, bottom nav)
   - **Brand Logos & Imagery `[Assistant Call]`:** In Stage 1, generated React screens use Lucide icons, inline SVGs, and styled brand badges/initials unless the user explicitly attaches custom images via `+` (avoids bounding-box cropping + CDN hosting complexity in Stage 1).

3. **Stage B — Cognitive UX Context Packing (Upgraded `CognitiveSearchEngine`):**
   - Add a `StudioContextPacker` on top of `apps/api/src/services/search/index.ts`.
   - Distills retrieved flows (`uxAnalysis`, `keyHighlights`, `evidenceWhoWhy`, `whereToUse`, `whereNotToUse`, `uiElements`) + benchmark findings into a compact, high-signal **Design Brief**:
     - **Must-Fix Rules** (from Benchmark `topRisks`, `quickWins`, `complianceNotes`, e.g., *"Mask account balance by default; reveal only after tap + 4-digit PIN modal"*).
     - **Proven Pattern Guidelines** (synthesized from top-ranked reference screens in our DB).
     - **Component Checklist** (mapped to available shadcn/ui primitives + Lucide icons).

4. **Stage C — Surgical React + shadcn/ui Generation:**
   - Generates a clean, modular React component tree (`App.tsx` + `theme.css` CSS variables from `BrandTokenSpec` + optional subcomponents) using pre-bundled shadcn/ui primitives (`Button`, `Card`, `Drawer`, `Dialog`, `InputOTP`, `Tabs`, `Badge`, `Switch`, `Sheet`, `Avatar`, `ScrollArea`, etc.).
   - **Strict prompt rules:** Preserve all original copy, brand colors, layout structure, and realistic domain data; never use Lorem ipsum; implement real interactive states for every UX fix (e.g., clicking eye icon / blurred balance opens the PIN `Drawer` with `InputOTP`, and entering any 4 digits unblurs the balance).
   - Every major JSX block includes a deterministic `data-zibo-id` attribute so Stage 1 click-to-target and Stage 2 AST editing work seamlessly on the same generated code.

### 5.3 Live React Sandbox & Component Visibility
*`[Assistant Call]`* Use `@codesandbox/sandpack-react` (`template="react-ts"`) in Stage 1 with a pre-configured virtual filesystem containing Tailwind CSS, `lucide-react`, `theme.css` (Brand Tokens), and a curated set of shadcn/ui components under `/components/ui/*`.
- **Component Visibility to Users:**
  - Inside the normal **Canvas view**, designers see the clean live UI without code clutter.
  - Inside the **Design System frame** (created via *"Create a design system out of this"*), users see **live interactive previews of all extracted colors, typography scales, spacing, and styled shadcn components** rendered in their brand.
  - Inside the **Code / Export drawer**, users have full visibility into `App.tsx`, `theme.css`, and the `/components/ui/*` shadcn components used so they can copy or download working, self-contained React code.
- Inject a tiny bridge script inside the Sandbox iframe that communicates via `postMessage` with the Studio canvas:
  - Highlights hovered elements when the Select tool is active.
  - Reports clicked `data-zibo-id`, tag name, bounding box, and current text/classes back to Agent Zibo.
  - Supports DOM-to-SVG serialization for Copy-to-Figma.

### 5.4 Reusable Design Systems (Option 3b)
- Clicking *"Create a design system out of this"* performs two things:
  1. Generates a **Visual Design System frame** on the canvas showcasing the project's extracted palette swatches, typography scale, spacing/radius tokens, and live interactive shadcn components (`Button`, `Card`, `Input`, `InputOTP`, `Badge`, `Tabs`, `Switch`, `Drawer`) styled with those tokens.
  2. Persists a reusable `DesignSystem` record linked to the user's account (`name`, `tokens` JSON, `themeCss`, `previewSnapshotUrl`).
- Users can browse their saved Design Systems in a **"Design Systems"** drawer/tab and apply any saved Design System when starting a new Studio project or switching themes on an existing screen.

### 5.5 Benchmark → Studio Handoff & Route Cutover
- **On-Demand Step 5 Generation `[Assistant Call]`:** In `BenchmarkReportView.tsx` Step 5, generating the upgraded React UI runs **on-demand** via a button (e.g., *"Generate Improved React UI"* / *"Open in Design Studio"*) rather than automatically on every benchmark run, keeping benchmark latency and LLM costs low.
- **Legacy Report Compatibility `[Assistant Call]`:** `BenchmarkReportView.tsx` renders dual-mode: if an older saved report has static `<!DOCTYPE html>` in `improvedDesignCode`, it continues rendering via `template="static"`; new upgrades render via the React + shadcn Sandbox.
- **Route Cutover `[Assistant Call]`:** Mount the new Studio at a clean new route (e.g., `/studio` and `/studio/:projectId`), leaving legacy `DesignAgentStudio.tsx` untouched and isolated until deprecated.
- Clicking **"Open in Design Studio"** creates (or opens) a persisted `StudioProject` pre-seeded with the uploaded screenshot, `BenchmarkReportData`, extracted `BrandTokenSpec`, and generated React files (`Version A`).

### 5.6 Copy-to-Figma Pipeline
- **Stage 1:** One-click **"Copy to Figma"** serializes the live rendered Sandbox DOM + computed styles into a clean layered **SVG** directly onto the system clipboard. Pasting (`Ctrl/Cmd+V`) straight into Figma produces editable frames, shapes, and text layers with zero plugin installation; designers can apply Auto-Layout in Figma as needed.

### 5.7 Versioning Semantics & Data Model (Prisma)
- **Versioning `[Assistant Call]`:** Regular AI chat edits update the active `StudioVersion` in place (keeping a lightweight undo stack of previous `screens` snapshots). Explicit variation actions (*"Generate dark mode variation"*, *"Redesign with Material 3"*, *"Duplicate as Version B"*) fork a new `StudioVersion` (`Version B`, `Version C`, etc.).
- Add new tables to `apps/api/prisma/schema.prisma`:
  - `DesignSystem` (`id`, `userId`, `name`, `sourceProjectId`, `tokens` JSON (`BrandTokenSpec`), `themeCss`, `previewSnapshotUrl`, `createdAt`, `updatedAt`)
  - `StudioProject` (`id`, `userId`, `title`, `sourceType` (`BENCHMARK` | `SCRATCH`), `benchmarkData` JSON, `originalImageUrl`, `brandTokens` JSON, `designSystemId` nullable FK → `DesignSystem`, `isPublic` Boolean default false, `shareToken` String? unique, `createdAt`, `updatedAt`)
  - `StudioVersion` (`id`, `projectId`, `name` e.g. `"Version A"`, `parentVersionId`, `screens` JSON array of `{ id, name, device, files, position, snapshotDataUrl, connections }`, `undoHistory` JSON, `createdAt`, `updatedAt`)
  - `StudioMessage` (`id`, `projectId`, `versionId`, `role`, `content`, `selectedElementId`, `pinPosition` JSON, `citations` JSON, `createdAt`)

### 5.8 Stage 2 Preview (AST-Synced Direct Editing — Out of Scope for Stage 1 Build, Designed For Now)
Because Stage 1 enforces `data-zibo-id` on JSX nodes and keeps each screen's code in a clean virtual filesystem:
- Stage 2 adds a client-side Babel/TSX AST patcher (`@babel/parser` + `@babel/traverse` + `@babel/generator` or `recast`) that maps inline text edits, Tailwind class swaps (color, padding, radius), and sibling section reorders directly onto the matching `data-zibo-id` JSX node—zero throwaway work from Stage 1.

---

## 6. What's Left to the Builder
- Exact Sandpack bundler configuration, Tailwind v4 vs CDN injection inside the Sandbox iframe, and curated list of initial shadcn/ui primitives to pre-bundle (start with ~15 high-frequency mobile/web primitives: `Button`, `Card`, `Badge`, `Input`, `InputOTP`, `Drawer`, `Dialog`, `Tabs`, `Switch`, `Avatar`, `Separator`, `Sheet`, `Progress`, `Alert`, `ScrollArea`).
- Specific prompts and few-shot examples for Brand Token extraction, Surgical React generation, and Visual Design System frame generation.
- Exact UI polish, animations, and responsive breakpoints for the Studio shell matching the Version A mockup.
- Rate-limiting / quota integration with existing `require-ai-quota.ts` and `ai-usage.service.ts`.
