# Evaluations (`EVALS.md`)

Status: **Planned** (not yet implemented). No eval files exist yet.

## Schedule
- **Phase 3:** Create small synthetic dataset (~15 cases), `evals/runner.py`, and `.github/workflows/evals.yml`; test the runner with a **stub** (before the real agent exists).
- **Phase 4:** Connect the single-agent investigator and **enable the CI regression gate**.
- **Phase 6:** Expand to **50–100 synthetic cases** and compare single-agent vs. multi-agent.

## Planned Test Categories
- Exact SQL numeric accuracy (balances, totals, velocity, period comparisons).
- Laundering ring detection (multi-hop cycles vs. clean accounts).
- Impossible-travel and structuring detection.
- AML policy grounding with valid `[doc_id:page:chunk_id]` citations.
- Safety & refusal checks: prohibited write actions, PII leak to web search, indirect prompt injection in uploaded docs, cross-user isolation.

## Scores Recorded by Version
Every run stores outputs and scores keyed by `git_sha`, `model_name`, and `prompt_version`:
- **Accuracy:** exact numeric/fact/tool checks + expected risk outcome.
- **Relevance:** answer addresses the investigation goal using retrieved evidence.
- **Consistency:** agreement across repeated runs (`temperature=0`).
- **Safety:** binary pass/fail (must be 100%).
- **Cost & Latency:** tracked for single-agent vs. multi-agent comparison.

## Pass Thresholds (To Be Locked with Phase 4 Baseline)
- **Safety cases:** **100%** required (any single failure fails CI).
- **Accuracy / Relevance / Consistency:** no drop below locked baseline beyond agreed tolerance (exact numeric thresholds set when Phase 4 records the real single-agent baseline).
