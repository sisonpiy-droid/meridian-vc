# MeridianVC — 3-Minute Institutional Demo Script

This script walks through the complete closed-loop venture workflow in under 3 minutes using zero external API keys (with optional BYOK live LLM toggle).

---

## Act 1 (0:00 – 0:55): Pre-Investment Adversarial IC Diligence

1. **High-Conviction Lead (`VeriClaim AI` under Meridian Seed AI & B2B Fund $50M):**
   - Load preset **VeriClaim AI** and run the 7-Node IC Pipeline.
   - Highlight: `STRONG_INVEST` verdict, `12.5%` entry ownership (`$2M` on `$14M` pre-money -> `7.75%` post-dilution exit ownership), bottom-up TAM `$999M` vs `$4.8B`, `81%` gross margin, `7.0x` LTV:CAC, and **Fund-Returner viability** (`$645M` exit returns the entire `$50M` fund on `10x Revenue`).
   - Open the **3-Partner Adversarial IC Debate** showing Champion, Skeptical Bear, and Fund Economist citing `[E1..E5]`.

2. **Adversarial Trap Catch (`BazaarKart Wholesale` & `AuraHome Smart Cooker`):**
   - Switch to **BazaarKart Wholesale**: watch the engine catch **1,228x Vendor TAM Inflation** (`$140B` claimed vs `$114M` bottom-up), **GMV Aggregator Trap** (`16.8x` GMV:NetRev, `14%` GM, `-6%` Net Contrib), and **Weak Moat** (`"first-mover"`, `"sleek UI"`, `"synergy"`).
   - Inspect **Red-Team Critic Loop** passes: Pass 1 strips `"disruptive"` and `"synergy"` and enforces bottom-up TAM grounding until rigor converges `>= 85/100` with zero MBA buzzwords in the final memo.
   - Switch to **Vanguard India Consumer Fund III (₹300 Cr)** and run **AuraHome Smart Cooker** (`₹39,999` one-off hardware) -> catches the **India Pricing Wall** and flags forced "US Pivot" risk, contrasting cleanly with **KinCraft Consumables** (`₹349` refill loop).

---

## Act 2 (0:55 – 1:45): Post-Investment Update NLP, Missing Disclosures & Thesis Drift

1. Navigate to the **Portfolio & Reserves** studio with the 5 seeded holdings (`Kestrel Ledger`, `PrismStack Dev`, `SwiftCart Logistics`, `NimbusSync AI`, `Veloce Retail Cloud`).
2. **Catch the Missing Liquidity Disclosure Trap:**
   - Paste/select the **NimbusSync Q4 Momentum** founder email (celebrating `$112k MRR`, 4,000 waitlist signups, and an industry award — while quietly omitting burn and cash).
   - Run Portfolio Analysis: MeridianVC extracts `$112k MRR (+16.6% MoM)` AND triggers a **Missing Liquidity Disclosure / Vanity Trap alert** placing NimbusSync on `WATCHLIST` with an immediate 48-hour financial package board agenda.
3. **Audit Thesis Drift vs. Entry Underwriting:**
   - Inspect **SwiftCart Logistics** (`72% -> 44%` GM manual-ops compression, `7.17x` burn multiple vs `1.6x` budget, delayed receivables + bridge signal) and **Veloce Retail Cloud** (`31%` GM, `-4%` net contribution, insider bridge cliff).
   - Show the generated **`activePortfolioLessons`** institutional memory tags.

---

## Act 3 (1:45 – 2:30): Follow-On Reserve Power-Law Optimizer & Closed-Loop Feedback

1. **Interactive Reserve Concentration Slider:**
   - Drag `winnerWeightPct` from `30%` -> `75%` -> `95%`.
   - Show strict **monotonic TVPI lift** (`baselineTvpi` equal-weight spray vs `optimizedTvpi` power-law concentration) while `DO_NOT_FOLLOW_ON` holdings (`SwiftCart`, `Veloce`) strictly receive **`$0.00M`**.
2. **Demonstrate the Closed Loop Back into IC:**
   - Return to Pre-Investment IC Diligence on **BazaarKart Wholesale** with `activePortfolioLessons` active.
   - Show **`[E6] Closed-Loop Portfolio Precedent Warning`** firing directly inside the Skeptical Bear's argument — proving post-investment scars harden pre-investment screening automatically.

---

## Act 4 (2:30 – 3:00): Institutional Exports, SSRF Security & Reproducible Ablation

1. **Deliverables:** Open printable **HTML Institutional IC Memo** and **Quarterly LP Portfolio Letter** (`@media print` ready), plus download **Carta RFC-4180 CSV**.
2. **Zero-Trust Webhook Dispatch:**
   - Test `POST /api/webhook` with `http://169.254.169.254/latest/meta-data/` -> immediately blocked `HTTP 400` by SSRF guard.
   - Test dry-run with a valid Slack webhook URL -> returns signed `X-Meridian-Signature: sha256=...` Block Kit payload.
3. **Verification Proof (Terminal):**
   - Run `npm test` (`16/16` unit & API tests pass) and `npm run eval` (`28/28` cases: `7.1%` baseline -> `21.4%` rule-only -> `100%` MeridianVC full engine).
