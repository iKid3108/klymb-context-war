# Context War ⚔️

Klymb Vibe Code Hackathon — Problem 1: *Which five records, or fewer, prove whether a student qualifies?*

An authority-aware eligibility agent for a fictional campus placement office.
Given a question and up to 30 short records, it decides `eligible`,
`ineligible`, or `insufficient_info`, citing the **smallest set of records
(≤ 5) that proves the answer**.

## Live demo
Deployed on Vercel (Hobby, free tier). Open the URL and try the four preset
cases, or call the API directly.

## API

```
POST /api/context-war
{ "case_id": "demo",
  "question": "Is Asha eligible for the Nexa drive?",
  "documents": [ {"id": "D1", "text": "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs."},
                 {"id": "D3", "text": "Official record: Asha has a CGPA of 7.2."},
                 {"id": "D5", "text": "Official record: Asha has no active backlogs."} ] }
→ { "case_id": "demo", "decision": "eligible", "evidence": ["D1","D3","D5"], "explanation": "..." }
```

Input is tolerant: `caseId`/`id`, `docs`/`records`, and documents as
`{id,text|content|body}` or an id→text map are all accepted.

## How it reasons

1. **Authority first.** A final policy replaces its draft (a draft-only packet
   is `insufficient_info`). An official correction replaces the earlier record
   for that field. Claims, rumours and forwarded messages never override
   official records — and a claim alone is not proof.
2. **Minimal proof.** `eligible` cites the governing policy plus one record per
   requirement. `ineligible` cites the policy plus the single proven
   disqualifier — nothing else.
3. **Honest uncertainty.** Missing evidence, or two official records in
   conflict with equal authority and no correction, returns
   `insufficient_info` citing the records that show why.
4. **Deterministic.** No LLM in the loop, no API keys, no paid services:
   the same packet always yields the same answer, so paired cases that change
   one fact flip exactly when they should.

Criteria understood: CGPA/GPA, aggregate/10th/12th percentage, attendance,
credits, active backlogs (zero or ≤ N), education gap, batch year, branch,
degree, disciplinary action, already-placed, bond, relocation, internship.

## Run / test

```
node test/engine.test.js   # 14 cases, incl. the official demo (eligible, D1+D3+D5)
```

No dependencies. `lib/engine.js` is the whole brain; `api/context-war.js` is a
thin Vercel function; `public/index.html` is the demo UI.

## Disclosure
Built solo during the 48-hour hackathon window (18–20 Dec 2026) with AI coding
tools; see `PROMPTS.md` for the honest log. Nothing pre-built was reused.
Fictional data only; no keys or personal details in the repo.
