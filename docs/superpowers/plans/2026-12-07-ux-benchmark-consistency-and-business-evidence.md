# UX Benchmark Consistency & Business Evidence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make UX Benchmark scores 100% deterministic across repeat runs and add a Business-language evidence view backed by UX library peer comparisons and curated research citations.

**Architecture:** Replace free-form AI numeric scoring with a versioned, discrete rubric (`PASS` / `PARTIAL` / `FAIL` at `temperature: 0`), compute `0–10` / `0–100` scores deterministically in TypeScript, and cache results in PostgreSQL by `(imageHash, rubricVersion)`. Layer a Business Evidence translator on top of the existing `DEMO_BENCHMARK_REPORT` structure (`marketStandardParity`, `provenPatternAdherence`, `informationDensityMatch`, `competitiveEdge`) and render Business / Designer / Developer views in `BenchmarkReportView.tsx`.

**Tech Stack:** TypeScript, Express, Prisma (PostgreSQL), Anthropic SDK (`claude-sonnet-5`), React, Zustand, Vitest/tsx.

**Spec:** [ux-benchmark-design.md](file:///C:/Users/shyam/.gemini/antigravity/brain/4ea4edbb-dde9-42d8-be9d-779a277d2ba5/ux-benchmark-design.md)

## Global Constraints
- AI must never output raw `0–10` or `0–100` numeric scores; all numeric scores are computed deterministically in code from `PASS` (1.0), `PARTIAL` (0.5), `FAIL` (0.0).
- AI evaluation calls must use `temperature: 0`.
- Identical `(imageHash, rubricVersion)` inputs must return cached results from PostgreSQL without calling Anthropic.
- Business view copy must use plain business outcomes (Conversion, Trust, Speed-to-Value, Drop-off Risk) without UX jargon.

## Review Focus
- Re-uploading the exact same screenshot twice must return the exact same scores and hit the DB cache.
- Unknown or missing flow types must fall back cleanly to the `general` rubric without throwing.
- Empty or missing category peers in the UX library must fall back to curated research citations without crashing.
- Partial/malformed AI tool-use responses must fail with a clear error rather than storing corrupt scores.
- Switching between Business, Designer, and Developer tabs in `BenchmarkReportView.tsx` must preserve state without re-fetching.

---

### Task 1: Deterministic Rubric & Score Calculator (`apps/api`)

**Files:**
- Create: `apps/api/src/services/benchmark-rubric.ts`
- Create: `apps/api/src/services/__tests__/benchmark-rubric.test.ts`

- [ ] **Step 1: Write the failing test**
  Test `computeRubricScores(checks, rubric)` for:
  - All `PASS` → `100` overall, `10` per metric
  - Mixed `PASS` / `PARTIAL` / `FAIL` → deterministic weighted average
  - `general` fallback when flow type is unknown
- [ ] **Step 2: Run test to verify it fails**
  Run: `apps/api/node_modules/.bin/tsx.cmd --test apps/api/src/services/__tests__/benchmark-rubric.test.ts`
- [ ] **Step 3: Implement `benchmark-rubric.ts`**
  Define `RUBRIC_VERSION = 'v1'`, core + flow-specific rubric items (`Onboarding`, `Checkout`, `Login`, `General`), each with `id`, `metric` (`marketStandardParity` | `provenPatternAdherence` | `informationDensityMatch` | `competitiveEdge`), `weight`, `question`, `businessRisk`, `researchCitation`, and `computeRubricScores()`.
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**
  `git commit -m "feat(benchmark): add deterministic versioned rubric and score calculator"`

---

### Task 2: SHA-256 Benchmark Cache Model & Service (`apps/api`)

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (add `BenchmarkCache` model keyed by `@@unique([imageHash, rubricVersion])`)
- Create: `apps/api/src/services/benchmark-cache.service.ts`

- [ ] **Step 1: Add `BenchmarkCache` to `schema.prisma` and run `prisma generate`**
- [ ] **Step 2: Implement `hashImageBuffer(buffer)` + `getCachedBenchmark(imageHash, rubricVersion)` + `saveCachedBenchmark(...)`**
- [ ] **Step 3: Verify TypeScript compilation**
  Run: `apps/api/node_modules/.bin/tsc.cmd -p apps/api/tsconfig.json --noEmit`
- [ ] **Step 4: Commit**
  `git commit -m "feat(benchmark): add SHA-256 BenchmarkCache model and service"`

---

### Task 3: Library Peer Comparison & Business Evidence Builder (`apps/api`)

**Files:**
- Create: `apps/api/src/services/benchmark-evidence.service.ts`

- [ ] **Step 1: Implement `getCategoryPeerStats(categoryId, flowName)`**
  Query `prisma.screen` / `prisma.app` for average screen count per flow and top-5 peer scores in the same category (with graceful fallback when empty).
- [ ] **Step 2: Implement `buildBusinessSummary(rubricResults, peerStats)`**
  Compute `conversionReadiness`, `trustScore`, `speedToValue`, `topRisks` (top 3 failed/partial checks translated to plain business language + `researchCitation`), and `quickWins`.
- [ ] **Step 3: Verify TypeScript compilation**
- [ ] **Step 4: Commit**
  `git commit -m "feat(benchmark): add library peer comparison and business evidence builder"`

---

### Task 4: Benchmark API Endpoint (`apps/api`)

**Files:**
- Create: `apps/api/src/routes/benchmark.routes.ts`
- Modify: `apps/api/src/index.ts` (mount `/api/v1/benchmark`)

- [ ] **Step 1: Implement `POST /api/v1/benchmark/analyze`**
  Accepts uploaded image + `categoryId` + `flowName`:
  1. Computes `imageHash = sha256(buffer)`.
  2. Checks `getCachedBenchmark(imageHash, RUBRIC_VERSION)` — returns immediately on hit.
  3. Calls Claude (`claude-sonnet-5`, `temperature: 0`) with `submit_rubric_evaluation` tool (`PASS` / `PARTIAL` / `FAIL` per rubric item).
  4. Computes deterministic scores + business summary + peer stats, caches in DB, and returns JSON.
- [ ] **Step 2: Verify TypeScript compilation**
- [ ] **Step 3: Commit**
  `git commit -m "feat(benchmark): add deterministic /api/v1/benchmark/analyze endpoint"`

---

### Task 5: Business / Designer / Developer Tabs in `BenchmarkReportView.tsx` (`apps/client`)

**Files:**
- Modify: `apps/client/src/components/benchmark/BenchmarkReportView.tsx`
- Modify: `apps/client/src/Pages/Benchmark.tsx` (wire `POST /api/v1/benchmark/analyze`)

- [ ] **Step 1: Add Stakeholder View switcher (`Business` | `Designer` | `Developer`) to `BenchmarkReportView.tsx`**
  - **Business tab (default):** Conversion/Trust/Speed-to-Value cards vs. library peers, Top 3 Drop-off/Revenue Risks with research citations, and Quick Wins.
  - **Designer tab:** Existing `commonPatterns` + `designDifferences` + library reference screens.
  - **Developer tab:** Actionable checklist of failed/partial items grouped by UI state/component.
- [ ] **Step 2: Wire `Benchmark.tsx` to call `/api/v1/benchmark/analyze`**
- [ ] **Step 3: Verify client build**
  Run: `pnpm --filter client build`
- [ ] **Step 4: Commit**
  `git commit -m "feat(client): add Business, Designer, Developer views to BenchmarkReportView"`
