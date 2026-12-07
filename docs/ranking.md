# Ranking

Score 0–100 per tool **per task**. Method versions live in `content/scoring.json`; exactly one is active and a version's weights are immutable (change = new version).

Method v1 weights: usefulness 35 · quality 25 · ease 15 · value 15 · maturity 10. Total = weighted average of component scores, normalised by the weights present, rounded to one decimal.

- Each evaluation stores component scores, rationale, evidence URLs, `evaluated_at` and `method_version`. Evidence links are checked before an evaluation is published; otherwise it is held and re-validated on the next run.
- Trend is shown only when the same tool × task has an earlier evaluation.
- A pick without an evaluation is shown as "טרם דורג" and sorted after rated tools.
- Attention signals (e.g. GitHub stars) are measured and dated separately and never feed the score.
- After a run publishes evaluations, `/api/rankings/version` changes; open ranking pages poll it every 60s and refresh.
- Current evaluations are editorial and documentation-based (stated on the site); none claim run-verified benchmarks.
