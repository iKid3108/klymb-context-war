# PROMPTS.md — AI-usage log

Solo entry by Diki (Mohamad Diki Rachmayadi Yusuf). Built with Muse
(Meta AI agent) as the coding tool, coordinated with a second AI agent ("kimi")
acting as coordinator/verifier. No paid APIs; free tiers only.

## Timeline & steering

1. **18 Dec, before kickoff** — kimi's verdict: CONDITIONAL GO. Pick the problem
   that (a) finishes end-to-end solo in ~20 h, (b) has behaviour testable with
   clear cases, (c) runs on free tiers, (d) demos in one screen. Freeze scope
   early; repo + live URL + this log tested ≥ 6 h before the deadline.
2. **18 Dec 21:35 WIB, kickoff** — Muse read the three problem statements and
   recommended **Problem 1, Context War**: it is the only one with an exact API
   contract (`POST /api/context-war`) and an exact evidence-scoring formula
   (120 × matching ÷ (submitted + expected)), so it can be tested locally the
   same way the grader tests it. Diki approved building Context War
   (19 Dec 03:03 WIB).
3. **Design decision (mine, via Muse)** — deterministic rule engine, no LLM in
   the loop. Reasoning: the scoring rewards *minimal* evidence sets and exact
   flips when one fact changes; a deterministic authority model
   (final > draft, correction > earlier record, official > claim/rumour)
   guarantees both, costs nothing, and never hallucinates a citation.
4. **Build** — Muse wrote `lib/engine.js` (authority classification,
   requirement extraction, fact extraction, minimal-citation logic),
   `api/context-war.js`, the demo UI, and a 14-case test suite covering: the
   official demo, below-cutoff flip, backlog disqualifier, missing evidence,
   correction down/up, rumour vs official, claim-only fact, equal-authority
   conflict, final-beats-draft, draft-only, attendance+branch, branch
   disqualifier, and irrelevant-record noise.
5. **Testing & revision (real failures, fixed)**
   - First run crashed: requirement closures captured a reused regex match
     variable, so thresholds read `null` at decision time. Fixed by capturing
     each threshold eagerly. → 13/14.
   - "Final policy supersedes the draft" was classified as a draft because the
     sentence contains the word *draft*. Fixed: a record that says
     final/supersedes/effective/approved is never a draft. → 14/14, including
     the official demo returning `eligible` with exactly `D1, D3, D5`.
6. **Hardening** — input-shape tolerance (caseId/id, docs/records, id→text maps)
   so grader payload variants don't invalidate the response; evidence is
   de-duplicated and capped at five; the API always answers 200 with a valid
   decision shape instead of erroring.
7. **Deploy** — public GitHub repo + Vercel Hobby (free). Verified the live URL
   and the API against the demo case after deploy.

## What the AI did vs. what I decided
AI wrote the code and tests. I chose the problem, approved the deterministic
(no-LLM) approach and the free-tier constraint, and own the final submission.
