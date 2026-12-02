# MeridianVC — Unified Institutional VC Operating System

MeridianVC is a closed-loop venture capital operating system unifying **Pre-Investment IC Diligence** and **Post-Investment Portfolio Intelligence & Follow-On Reserve Optimization**. Instead of treating investment memos as static writeups, MeridianVC locks every committed deal's `UnderwritingBaseline` into portfolio tracking and feeds post-investment thesis-drift lessons (`activePortfolioLessons`) directly back into pre-investment IC screening as cited precedent warnings (`[E6]`).

- **Architecture Diagram:** Open [`docs/architecture.html`](./docs/architecture.html) in any browser.
- **Evaluation Report:** See [`docs/EVALUATION_REPORT.md`](./docs/EVALUATION_REPORT.md) and [`src/data/eval-results.json`](./src/data/eval-results.json).
- **Live Walkthrough Script:** See [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md).

---

## Core Capabilities

### 1. Pre-Investment 7-Node IC Diligence Engine (`src/lib/vc/diligence.ts`)
1. **Node 1 — Live Site & Traction Signal Extractor (`scraper.ts`):** SSRF-hardened 4-second live startup website fetcher extracting title, meta description, headings, and commercial signals (pricing transparency, SOC 2/enterprise posture, repeat refill cues, marketplace footprint) with clean fallback.
2. **Node 2 — Bottom-Up TAM & Pricing-Wall Auditor:** Computes `targetBuyersCount × acvUsd` against founder-claimed top-down vendor TAMs (`INFLATED_VENDOR_TAM` when inflation ratio `> 5x`) and detects emerging-market psychological **Pricing Walls** on high-ticket domestic consumer hardware (e.g., ₹39,999 one-off appliances facing a forced "US Pivot").
3. **Node 3 — Unit Economics, GMV Aggregator Trap & Moat Auditor:** Audits GMV-to-Net-Revenue distortion, gross & net contribution margins, LTV:CAC, CAC payback, burn multiple, and runway. Flags **GMV Aggregator Traps**, rejects weak moats (`"first-mover"`, `"better UI"`, `"high quality"`, `"premium materials"`, `"synergy"`), enforces `fund.negativeThesis` exclusions, and surfaces closed-loop `portfolioPrecedentWarnings`.
4. **Node 4 — Fund-Returner Power-Law Model:** Models entry ownership, stage-appropriate multi-round dilution, Revenue vs. EBITDA exit multiples, required exit valuation for 10x and returning the entire fund, and a 4-scenario exit waterfall.
5. **Node 5 — 3-Partner Adversarial IC Debate:** Structured debate across *Lead Champion Partner*, *Skeptical Bear Partner*, and *Fund Economist Partner* with `[E1..E6]` evidence citations and explicit rebuttals.
6. **Node 6 — Bounded Red-Team Rigor Critic Loop (1–3 passes):** Audits drafts for MBA consultant jargon (`synergy`, `disruptive`, `paradigm shift`, `game-changer`), ungrounded TAM/MOIC claims, and missing citations — rewriting iteratively until rigor score `>= 85/100`.
7. **Node 7 — IC Deliverable Packager & OTel Telemetry:** Outputs institutional Markdown + printable HTML IC Memo (`exporter.ts`), Slack brief, Affinity CRM JSON, `UnderwritingBaseline`, and 7 OpenTelemetry `TraceSpan` records.

### 2. Closed-Loop Portfolio Health, Thesis-Drift & Follow-On Reserve Engine (`src/lib/vc/portfolio.ts`)
- **Founder Update Email NLP:** Extracts MRR, MoM growth, net burn, cash on hand, NRR, and gross margin; detects subtle distress cues (`bridge`, `pivoting ICP`, `delayed receivables`, `layoff`, `down round`, `churned`, `manual ops`); flags **Missing Liquidity Disclosures** when celebratory emails omit burn or cash.
- **Underwriting Thesis-Drift Auditor:** Diffs actual gross margin, net contribution margin, canonical David Sacks Burn Multiple, and MoM ARR growth against each holding's entry `UnderwritingBaseline`, computing a `0–100` `thesisDriftScore`, Paul Graham `defaultAlive` simulation, and `activePortfolioLessons` tags.
- **Power-Law Follow-On Reserve Optimizer:** Interactive `winnerWeightPct` (`30–95%`) reserve allocation ranking companies into `DOUBLE_DOWN_LEAD`, `PRO_RATA_ONLY`, `MILESTONE_BRIDGE`, and `DO_NOT_FOLLOW_ON` (`$0` follow-on) — quantifying `baselineTvpi` vs `optimizedTvpi`, `projectedDpi`, `projectedNetIrrPct`, and top-2 power-law concentration.
- **Institutional Exports:** Printable Quarterly LP Portfolio Letter HTML, Partner Watchlist Slack brief, and RFC-4180 Carta CSV import/export.

### 3. Security, BYOK Multi-Provider LLM & Zero-Key Fallback
- **SSRF Defense (`security.ts`):** Blocks loopback (`127.0.0.1`, `::1`, `localhost`), RFC1918 private networks (`10/8`, `172.16/12`, `192.168/16`), cloud metadata (`169.254.169.254`, `metadata.google.internal`), embedded credentials, and non-HTTP(S) schemes (`file:`, `gopher:`, `javascript:`), plus live `dns.lookup(..., { all: true })` rebinding verification and `redirect: 'error'` on live webhook dispatches.
- **HMAC-SHA256 Webhooks:** Signs Slack Block Kit, Affinity CRM, and Notion payloads with `X-Meridian-Signature` and `X-Meridian-Timestamp` headers (`timingSafeEqual` verification).
- **BYOK LLM Client (`llm.ts`):** Supports `gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-haiku-latest`, and `local` with automatic deterministic local-quant fallback when no key is configured.

---

## 28-Case 3-Arm Controlled Ablation Benchmark

Reproduced directly via `npm run eval` across 28 adversarial VC cases (14 Pre-Investment IC, 10 Portfolio/Drift/Reserve, 4 SSRF/Webhook Security):

| Evaluation Arm | Overall Pass Rate | TAM / Pricing Wall | GMV Aggregator Trap | Weak Moat & Critic | Thesis Drift | Missing Disclosures | Avg Latency |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Arm 1: Single-Shot Summary Baseline** | **7.1%** | 0% | 0% | 0% | 0% | 0% | 0.2 ms |
| **Arm 2: Rule-Only Financial Screener** | **21.4%** | 0% | 50% | 0% | 25% | 0% | 0.2 ms |
| **Arm 3: MeridianVC Closed-Loop Engine** | **100%** | **100%** | **100%** | **100%** | **100%** | **100%** | **3.24 ms** |

---

## API Reference

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/diligence` | `POST` | Runs 7-node IC pipeline (`{ deal, fundProfile, activePortfolioLessons?, llmConfig? }`) -> `DiligenceResult` |
| `/api/portfolio` | `POST` | Runs portfolio health, drift, email NLP ingest & reserve optimizer (`{ fundProfile, companies, winnerWeightPct?, rawUpdateEmail?, targetCompanyId?, llmConfig? }`) -> `PortfolioAnalysisResult` |
| `/api/webhook` | `POST` | SSRF-validated, HMAC-SHA256 signed Slack / Affinity / Notion dispatch or dry-run (`{ url, format, payload, dryRun }`) |
| `/api/test-model` | `POST` | Tests Gemini / OpenAI / Anthropic / Local Quant connectivity |
| `/api/health` | `GET` | Service status, version, and engine capabilities |

---

## Quickstart

```bash
npm install
npm test          # 16 unit & API route tests (Node test runner + tsx)
npm run eval      # 28-case 3-arm ablation benchmark -> updates eval-results.json & EVALUATION_REPORT.md
npm run dev       # Start local Next.js server at http://localhost:3000
npm run build     # Production Next.js build
```
