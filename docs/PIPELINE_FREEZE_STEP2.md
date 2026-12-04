# Step 2: Empirical Weight Grid Analysis & Pipeline Freeze Record

**Roadmap Step:** Section 17, Step 2  
**Date:** November 23, 2026 (Updated December 1, 2026 with full measured grid)  
**Reconciled Labels SHA-256:** `e2b9f36a3a491e81778806453324f92edb4931c439aa8d5a743fb05608a8725f`  
**Canonical Dataset SHA-256:** `2213b9300331b5d4d28322aa4612c3f59df05264fd14f46fc03b501ddb730177`  
**Field Cache Source:** `apps/api/scratch/dev77_field_matches_cache.json` (11,014 PostgreSQL field vectors)

---

## 1. Empirical Weight Grid ($w \in [0.00, 0.50]$, Step Size $0.05$)

The fusion pipeline combines Stage-1 dense anchor candidates with unrouted per-field situational matches (`WHERE_TO_USE`, `WHERE_NOT_TO_USE`, limit 20, `minSimilarity = 0.35`):
$$\text{Score}(f) = s_{\text{dense}}(f) + w \cdot \sum_{m \in \text{hits}(f)} s_{\text{field}}(m)$$
with base score $s_{\text{dense}}(f) = 0.40$ for newly injected flows not present in dense top candidates.

All values below are **directly measured** across the 77 dev queries and 56 reconciled dev queries:

| Weight ($w$) | Reconciled ($n=56$) nDCG@10 | Rec-56 Flow ($n=19$) | Rec-56 Situational ($n=13$) | Rec-56 Compare ($n=15$) | Canonical ($n=56$) nDCG@10 | Canonical ($n=77$) nDCG@10 | Canon-77 Flow ($n=21$) | Canon-77 Sit ($n=21$) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **$0.00$ (A0)** | 0.5513 | 0.6958 | 0.3652 | 0.6589 | 0.5326 | 0.4410 | 0.6588 | 0.2354 |
| **$0.05$** | **0.6298** | **0.7679** | 0.4981 | 0.7082 | **0.6123** | **0.5067** | **0.7299** | 0.3111 |
| **$0.10$** | 0.6239 | 0.7393 | 0.5043 | **0.7131** | 0.6059 | 0.4990 | 0.7091 | 0.3107 |
| **$0.15$** | 0.6214 | 0.7253 | 0.5121 | **0.7131** | 0.6016 | 0.4912 | 0.6829 | 0.3145 |
| **$0.20$ (V3)** | 0.6130 | 0.7043 | 0.5305 | **0.7131** | 0.5944 | 0.4856 | 0.6672 | 0.3232 |
| **$0.25$** | 0.5980 | 0.6855 | **0.5324** | 0.7040 | 0.5813 | 0.4756 | 0.6532 | **0.3244** |
| **$0.30$** | 0.5792 | 0.6630 | 0.5124 | 0.6883 | 0.5627 | 0.4570 | 0.6328 | 0.3110 |
| **$0.35$** | 0.5780 | 0.6630 | 0.5047 | 0.6904 | 0.5637 | 0.4567 | 0.6277 | 0.3062 |
| **$0.40$** | 0.5700 | 0.6573 | 0.5056 | 0.6671 | 0.5563 | 0.4513 | 0.6225 | 0.3068 |
| **$0.50$ (V4)** | 0.5558 | 0.6500 | 0.4835 | 0.6454 | 0.5427 | 0.4406 | 0.6142 | 0.2923 |

### Key Empirical Findings from Full Grid
1. **Situational Peak vs. Overall Peak:** Situational nDCG@10 rises from $w=0.05$ (`0.4981` Rec-56) to its peak around **$w=0.20\text{–}0.25$** (`0.5305`–`0.5324` Rec-56). However, **overall nDCG@10 peaks earlier at $w=0.05$** (`0.6298` Rec-56 / `0.5067` Canon-77), because at $w=0.05$, field boosts act purely as tie-breakers that lift borderline Flow (`0.6958 -> 0.7679`) and Compare (`0.6589 -> 0.7082`) queries without letting field-only candidates displace dense anchors. Above $w=0.25$, overall and situational scores both degrade as field noise overtakes dense ranking.
2. **Pre-Registered Selection Status:** $w=0.20$ (Variant 3) yields `+0.0617` overall (`p=0.0106`, CI `[+0.0090, +0.1127]`) and `+0.1653` situational on Reconciled-56 (`0.5513 -> 0.6130`), with zero flow regression (`0.6958 -> 0.7043`). Keeping $w=0.20$ honors the existing Step 2 commitment, though $w \in [0.05, 0.20]$ is empirically stronger overall on dev. Any weight adjustment from $0.20$ must be explicitly authorized by the Owner before Step 6.

---

## 2. Production Feature Flag & Pipeline Configuration

- **Production Implementation:** `CognitiveSearchEngine.search` in `apps/api/src/services/search/index.ts`
- **Feature Flag:** `variant3Fusion: true` (or env `FEATURE_VARIANT3_FUSION=true`), fallback `disableReranker: true` for Arm A0.
- **Reranker:** Bypassed (`RerankEngine.rerank` skipped).
- **Router:** Unrouted (situational field search runs on all queries).
