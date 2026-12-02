# MeridianVC — System Architecture

**Date:** 2026-12-02

## High-Level Architecture Diagram
```mermaid
graph TB
  subgraph Client["Next.js 15 App Router Frontend"]
    CoreUI["MeridianVC Primary Workspace"]
    StudioUI["Ascension Domain Studio"]
    Dock["AscensionPlatformDock (Exec/Ops/Adv + Assistant + Evidence + Control Plane + Auth)"]
  end

  subgraph API["Server API Layer (23 Routes)"]
    AuthAPI["/api/auth/* & /api/org"]
    CPAPI["/api/control-plane/runs*"]
    MemAPI["/api/memory & /api/evidence"]
    OutAPI["/api/outcomes & /api/monitor/tick & /api/assistant"]
    DomainAPI["MeridianVC Domain API Routes"]
  end

  subgraph Core["Platform & Domain Engines (src/lib/)"]
    AuthMod["auth.ts (HMAC Cookie + scrypt + RBAC)"]
    CPMod["controlPlane.ts (Bounded Loops A-G + DLQ)"]
    MemMod["memory.ts (4-Layer + TF-IDF Cosine + Entity Graph)"]
    EvMod["evidence.ts (9 Classes + Cycle/Stale Audit)"]
    GWMod["modelGateway.ts (Task Router + Cache + Fallback)"]
    DomMod["MeridianVC Domain Modules"]
  end

  subgraph Storage["Dual-Mode Durable Persistence"]
    PG["PostgreSQL 15+ (pg.Pool via DATABASE_URL)"]
    FS["Atomic JSON-WAL (.ascension-data / /tmp)"]
  end

  Client --> API
  API --> AuthMod
  API --> CPMod
  API --> MemMod
  API --> EvMod
  API --> DomMod
  DomMod --> GWMod
  AuthMod --> Storage
  CPMod --> Storage
  MemMod --> Storage
  EvMod --> Storage
```

## Implemented Domain Modules
- `src/lib/vc/frameworks.ts` — 6 sector-specific diligence frameworks (B2B SaaS, Consumer/D2C, Marketplace, Fintech, AI Infra/Applied AI, Deep Tech/Healthcare)
- `src/lib/vc/financials.ts` — Deterministic Financial Lab: 20+ unit economics metrics, cap table dilution, 5x5 MOIC/IRR sensitivity matrix, Bottom-Up vs Top-Down TAM audit, formula inspection
- `src/lib/vc/intakeReconciler.ts` — Multi-document intake (pitch deck, audited CSV/TSV, founder email, transcript) with currency/period normalization and cross-document discrepancy detection
- `src/lib/vc/hypotheses.ts` — Hypothesis Management Engine, 6-perspective AI-Simulated Virtual IC (AI never approves), section-by-section Memo Studio (8 export formats), Portfolio Interventions, Anti-Hindsight Decision Retrospectives
- `src/lib/vc/handoff.ts` — Cross-product ThesisRadar <-> MeridianVC handoff import & feedback contract (ascension-handoff-1.0)
- `src/lib/vc/engine.ts` — Core closed-loop IC diligence engine (TAM auditor, pricing-wall auditor, aggregator-trap auditor, negative thesis guard, critic loop)
- `src/lib/vc/portfolio.ts` — Founder update NLP, thesis drift diffing, follow-on reserve TVPI optimizer
- `src/lib/vc/pitchParser.ts` — Quick-mode raw pitch note parser with server-side enrichment

## Deployment & Isolation Guarantees
- Each of the 5 Ascension products is an independently deployable Next.js 15 application with zero shared runtime memory or cross-product database leakage.
- Cross-product data flow (specifically ThesisRadar ↔ MeridianVC) occurs exclusively via explicit, schema-validated `ascension-handoff-1.0` packets with user authorization.
