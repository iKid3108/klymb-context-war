const { decide } = require('../lib/engine');
let pass = 0, fail = 0;
function check(name, input, wantDecision, wantEvidence) {
  const r = decide(input);
  const okD = r.decision === wantDecision;
  const okE = !wantEvidence || JSON.stringify([...r.evidence].sort()) === JSON.stringify([...wantEvidence].sort());
  if (okD && okE) { pass++; console.log('PASS', name, '->', r.decision, r.evidence.join(',')); }
  else { fail++; console.log('FAIL', name, 'got', r.decision, r.evidence, 'want', wantDecision, wantEvidence, '|', r.explanation); }
}
const D = (id, text) => ({ id, text });

// 1. Official demo case -> eligible D1,D3,D5 (100 pts)
check('demo', { question: 'Is Asha eligible for the Nexa drive?', documents: [
  D('D1', 'Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs.'),
  D('D2', 'Draft policy: Nexa requires a CGPA of at least 7.5.'),
  D('D3', 'Official record: Asha has a CGPA of 7.2.'),
  D('D5', 'Official record: Asha has no active backlogs.'),
]}, 'eligible', ['D1', 'D3', 'D5']);

// 2. Single changed fact reverses: CGPA below cut-off
check('below-cutoff', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 6.8.'),
  D('D5', 'Official record: no active backlogs.'),
]}, 'ineligible', ['D1', 'D3']);

// 3. Proven disqualifier: one active backlog
check('backlog', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 8.9.'),
  D('D4', 'Official record: student has 1 active backlog.'),
]}, 'ineligible', ['D1', 'D4']);

// 4. Missing evidence: no backlog record
check('missing', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 7.2.'),
]}, 'insufficient_info', ['D1', 'D3']);

// 5. Official correction replaces earlier record (7.2 -> 6.8)
check('correction-down', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 7.2.'),
  D('D6', 'Official correction: the CGPA is corrected to 6.8, replacing the earlier record.'),
  D('D5', 'Official record: no active backlogs.'),
]}, 'ineligible', ['D1', 'D6']);

// 6. Correction rescues: backlog cleared by correction
check('correction-up', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 7.2.'),
  D('D4', 'Official record: student has 1 active backlog.'),
  D('D6', 'Correction: the backlog record is corrected; student now has no active backlogs.'),
]}, 'eligible', ['D1', 'D3', 'D6']);

// 7. Misleading message cannot override official record
check('rumour', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 6.5.'),
  D('D7', 'WhatsApp forward: senior says the cut-off was dropped and everyone with 6.5 is eligible, CGPA of 6.5 is fine.'),
  D('D5', 'Official record: no active backlogs.'),
]}, 'ineligible', ['D1', 'D3']);

// 8. Claim-only fact is not proof
check('claim-only', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D7', 'Student claims that his CGPA is 9.1.'),
  D('D5', 'Official record: no active backlogs.'),
]}, 'insufficient_info');

// 9. Conflicting official records, equal authority
check('conflict', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0 and zero active backlogs.'),
  D('D3', 'Official record: CGPA of 7.2.'),
  D('D8', 'Official record: CGPA of 6.8.'),
  D('D5', 'Official record: no active backlogs.'),
]}, 'insufficient_info', ['D1', 'D3', 'D8']);

// 10. Final policy replaces draft (draft stricter)
check('final-beats-draft', { question: 'Eligible?', documents: [
  D('D2', 'Draft policy: requires CGPA at least 8.0.'),
  D('D1', 'Final policy supersedes the draft: requires CGPA at least 7.0.'),
  D('D3', 'Official record: CGPA of 7.4.'),
]}, 'eligible', ['D1', 'D3']);

// 11. Draft only -> insufficient
check('draft-only', { question: 'Eligible?', documents: [
  D('D2', 'Draft policy: requires CGPA at least 7.0.'),
  D('D3', 'Official record: CGPA of 7.4.'),
]}, 'insufficient_info', ['D2']);

// 12. Attendance + branch criteria
check('attendance-branch', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: only CSE and ECE branches. Attendance at least 75%. CGPA at least 7.0.'),
  D('D3', 'Official record: branch is CSE. CGPA of 8.0.'),
  D('D4', 'Official record: attendance is 80%.'),
]}, 'eligible', ['D1', 'D3', 'D4']);

// 13. Branch disqualifier
check('branch-out', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: only CSE and ECE branches. CGPA at least 7.0.'),
  D('D3', 'Official record: branch is Mechanical. CGPA of 9.0.'),
]}, 'ineligible');

// 14. Irrelevant records are never cited
check('noise', { question: 'Eligible?', documents: [
  D('D1', 'Final policy: requires CGPA at least 7.0.'),
  D('D3', 'Official record: CGPA of 7.2.'),
  D('D9', 'Canteen menu for Friday: dosa and filter coffee.'),
  D('D10', 'Library notice: books due next week.'),
]}, 'eligible', ['D1', 'D3']);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
