// Context War engine: deterministic, authority-aware eligibility reasoning.
// Rules (from the problem statement):
//  - A final policy replaces its draft. An official correction replaces the earlier record.
//  - Cite the smallest set of records that proves the answer (max 5).
//  - A proven disqualifier is enough to rule the student out.
//  - Missing evidence or conflicting records of equal authority => insufficient_info.
//  - Misleading messages (claims, rumours, forwards) never override official records.

const LOW_AUTHORITY = /\b(whatsapp|forwarded|rumou?r|senior (says|said)|student claims?|claims? that|heard that|unofficial|social media|group chat|message from (a |the )?(student|senior|friend)|placement (cell )?(rumou?r|gossip))\b/i;
const DRAFT = /\b(draft|proposed|tentative|under review|not (yet )?(final|approved)|subject to (change|approval))\b/i;
const FINAL = /\b(final|official|approved|effective|supersedes?|replaces?|revised policy|updated policy|policy update|amended)\b/i;
const CORRECTION = /\b(correction|corrected|rectified|amended record|revised record|update[sd]? record|supersedes?|replaces? (the )?(earlier|previous)|in place of)\b/i;
const POLICY_HINT = /\b(policy|criteria|eligib|requires?|requirement|cut-?off|drive|placement (rule|guideline)|qualif)/i;

function docText(d) {
  if (typeof d === 'string') return d;
  return [d.title, d.type, d.source, d.text, d.content, d.body, d.description]
    .filter(Boolean).join('. ');
}
function docId(d, i) {
  if (d && typeof d === 'object') return String(d.id ?? d.document_id ?? d.doc_id ?? d.name ?? ('D' + (i + 1)));
  return 'D' + (i + 1);
}

function classify(text) {
  const low = LOW_AUTHORITY.test(text);
  const isPolicy = POLICY_HINT.test(text) && /(requires?|at least|minimum|cut-?off|eligible|only|must|no more than|maximum|zero|no active)/i.test(text)
    && !/\b(has|have|scored|obtained|is \d|cgpa of|gpa of)\b/i.test(text.replace(/requires?[^.]*/gi, ''));
  return {
    low,
    draft: DRAFT.test(text) && !/\b(final|supersedes?|replaces?|effective|approved)\b/i.test(text),
    final: FINAL.test(text),
    correction: CORRECTION.test(text),
    policy: isPolicy || /\b(policy|criteria)\b/i.test(text),
  };
}

// ---- field extraction -------------------------------------------------------
// Each field: extract(text) -> value | undefined
const num = (re) => (t) => { const m = t.match(re); return m ? parseFloat(m[1]) : undefined; };

const FIELDS = {
  cgpa: num(/\b(?:cgpa|gpa|cumulative grade point average)\b[^0-9]{0,25}(\d+(?:\.\d+)?)/i),
  percentage: num(/\b(?:percentage|aggregate|marks?)\b[^0-9]{0,25}(\d+(?:\.\d+)?)\s*%/i),
  tenth: num(/\b(?:10th|tenth|class x|ssc)\b[^0-9]{0,30}(\d+(?:\.\d+)?)\s*%/i),
  twelfth: num(/\b(?:12th|twelfth|class xii|hsc|intermediate)\b[^0-9]{0,30}(\d+(?:\.\d+)?)\s*%/i),
  attendance: num(/\battendance\b[^0-9]{0,25}(\d+(?:\.\d+)?)\s*%/i),
  credits: num(/\b(\d+(?:\.\d+)?)\s*(?:credits?|credit hours?)\b/i),
  backlogs: (t) => {
    if (/\b(no|zero|nil|without( any)?)\s+(active\s+)?(backlogs?|arrears?|standing arrears?)\b/i.test(t)) return 0;
    if (/\ball (subjects?|papers?|semesters?) (are )?cleared\b/i.test(t)) return 0;
    const m = t.match(/\b(\d+)\s+(active\s+)?(backlogs?|arrears?)\b/i) || t.match(/\b(active\s+)?(backlogs?|arrears?)\b[^0-9]{0,15}(\d+)/i);
    if (m) return parseInt(m[1] && /^\d+$/.test(m[1]) ? m[1] : m[3], 10);
    if (/\b(has|have|with) an? (active )?(backlog|arrear)\b/i.test(t)) return 1;
    return undefined;
  },
  gapYears: (t) => {
    if (/\bno (education(al)? )?gap\b/i.test(t)) return 0;
    const m = t.match(/\bgap\b[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(years?|yrs?)/i) || t.match(/(\d+(?:\.\d+)?)[ -]year (education(al)? )?gap/i);
    return m ? parseFloat(m[1]) : undefined;
  },
  batch: (t) => { const m = t.match(/\b(?:batch|graduat\w+|class) (?:of )?(20\d{2})\b/i); return m ? m[1] : undefined; },
  branch: (t) => {
    const m = t.match(/\b(?:branch|department|stream|major)(?: is|:)?\s+([A-Za-z&/ ]{2,40}?)(?=[.,;]|$)/i);
    if (m) return m[1].trim().toUpperCase();
    const known = ['CSE', 'ECE', 'EEE', 'MECHANICAL', 'CIVIL', 'IT', 'COMPUTER SCIENCE', 'ELECTRONICS', 'ELECTRICAL', 'INFORMATION TECHNOLOGY', 'AI', 'DATA SCIENCE', 'CHEMICAL', 'BIOTECHNOLOGY'];
    for (const k of known) if (new RegExp('\\b' + k.replace(/ /g, '\\s+') + '\\b').test(t.toUpperCase())) return k;
    return undefined;
  },
  degree: (t) => {
    const m = t.toUpperCase().match(/\b(B\.?TECH|M\.?TECH|B\.?E\.?|M\.?E\.?|BCA|MCA|B\.?SC|M\.?SC|MBA|PH\.?D)\b/);
    return m ? m[1].replace(/\./g, '') : undefined;
  },
  disciplinary: (t) => {
    if (/\bno disciplinary\b/i.test(t)) return false;
    if (/\bdisciplinary (action|case|record|proceedings?)\b/i.test(t)) return true;
    return undefined;
  },
  placed: (t) => {
    if (/\b(not (yet )?placed|no (job )?offer|unplaced)\b/i.test(t)) return false;
    if (/\b(already placed|placed at|accepted an offer|holds? an offer|ppo|pre-placement offer)\b/i.test(t)) return true;
    return undefined;
  },
  bond: (t) => {
    if (/\b(not willing|refuses?|unwilling)[^.]{0,30}\bbond\b/i.test(t)) return false;
    if (/\b(willing|agrees?|signed|accepts?)[^.]{0,30}\bbond\b/i.test(t)) return true;
    return undefined;
  },
  relocate: (t) => {
    if (/\b(not willing|refuses?|unwilling)[^.]{0,30}\brelocat/i.test(t)) return false;
    if (/\bwilling to relocate\b/i.test(t)) return true;
    return undefined;
  },
  internship: (t) => {
    if (/\bno internship\b/i.test(t)) return false;
    if (/\b(completed|did|done|underwent) an? internship\b/i.test(t) || /\binternship (completed|at)\b/i.test(t)) return true;
    return undefined;
  },
};

// ---- requirement extraction from the governing policy -----------------------
function requirements(policyText, questionText) {
  const t = policyText || '';
  const reqs = [];
  const add = (field, test, label) => { if (!reqs.some(r => r.field === field)) reqs.push({ field, test, label }); };

  let m;
  if ((m = t.match(/\b(?:cgpa|gpa)\b[^0-9]{0,30}(?:at least|minimum|>=|≥|of|above)?\s*(\d+(?:\.\d+)?)/i)))
    add('cgpa', (x=>v=>v>=x)(parseFloat(m[1])), `CGPA ≥ ${m[1]}`);
  if ((m = t.match(/\b(?:percentage|aggregate)\b[^0-9]{0,30}(?:at least|minimum|>=|≥|of)?\s*(\d+(?:\.\d+)?)\s*%/i)))
    add('percentage', (x=>v=>v>=x)(parseFloat(m[1])), `percentage ≥ ${m[1]}%`);
  if ((m = t.match(/\b(?:10th|tenth|ssc)\b[^0-9%]{0,35}(\d+(?:\.\d+)?)\s*%/i)))
    add('tenth', (x=>v=>v>=x)(parseFloat(m[1])), `10th ≥ ${m[1]}%`);
  if ((m = t.match(/\b(?:12th|twelfth|hsc)\b[^0-9%]{0,35}(\d+(?:\.\d+)?)\s*%/i)))
    add('twelfth', (x=>v=>v>=x)(parseFloat(m[1])), `12th ≥ ${m[1]}%`);
  if ((m = t.match(/\battendance\b[^0-9]{0,30}(\d+(?:\.\d+)?)\s*%/i)))
    add('attendance', (x=>v=>v>=x)(parseFloat(m[1])), `attendance ≥ ${m[1]}%`);
  if ((m = t.match(/\b(\d+(?:\.\d+)?)\s*(?:credits?|credit hours?)\b/i)))
    add('credits', (x=>v=>v>=x)(parseFloat(m[1])), `credits ≥ ${m[1]}`);
  if (/\b(zero|no|nil)\s+(active\s+)?(backlogs?|arrears?)\b/i.test(t) || /\bbacklog[- ]free\b/i.test(t))
    add('backlogs', v => v === 0, 'zero active backlogs');
  else if ((m = t.match(/\b(?:at most|maximum|max|up to|no more than)\s+(\d+)\s+(active\s+)?(backlogs?|arrears?)\b/i)))
    add('backlogs', (x=>v=>v<=x)(parseInt(m[1], 10)), `backlogs ≤ ${m[1]}`);
  else if (/\bbacklogs?\b/i.test(t) && /\b(allowed|permitted)\b/i.test(t)) { /* no constraint */ }
  if ((m = t.match(/\bgap\b[^0-9]{0,30}(?:at most|maximum|max|up to|no more than|<=|≤)?\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i)))
    add('gapYears', (x=>v=>v<=x)(parseFloat(m[1])), `education gap ≤ ${m[1]} year(s)`);
  if ((m = t.match(/\b(?:batch|graduat\w+|class) (?:of )?(20\d{2})\b/i)))
    add('batch', (x=>v=>v===x)(m[1]), `batch of ${m[1]}`);
  if (/\bno disciplinary\b/i.test(t))
    add('disciplinary', v => v === false, 'no disciplinary action');
  if (/\b(not (already )?placed|unplaced|no (existing |prior )?offer)\b/i.test(t))
    add('placed', v => v === false, 'not already placed');
  if (/\bbond\b/i.test(t) && /\b(must|required|willing|sign|agree)/i.test(t))
    add('bond', v => v === true, 'willing to sign bond');
  if (/\brelocat/i.test(t) && /\b(must|required|willing)/i.test(t))
    add('relocate', v => v === true, 'willing to relocate');
  if (/\binternship\b/i.test(t) && /\b(must|required|completed|mandatory)/i.test(t))
    add('internship', v => v === true, 'internship completed');

  // Branch / degree restrictions: "only CSE and ECE", "open to BTech students"
  const branchSeg = t.match(/\b(?:only|open to|branches?|departments?)\b[^.]{0,80}/i);
  if (branchSeg && /\b(CSE|ECE|EEE|MECHANICAL|CIVIL|COMPUTER SCIENCE|ELECTRONICS|ELECTRICAL|INFORMATION TECHNOLOGY|DATA SCIENCE|CHEMICAL)\b/i.test(branchSeg[0])) {
    const allowed = ['CSE','ECE','EEE','MECHANICAL','CIVIL','COMPUTER SCIENCE','ELECTRONICS','ELECTRICAL','INFORMATION TECHNOLOGY','DATA SCIENCE','CHEMICAL','IT','AI']
      .filter(k => new RegExp('\\b' + k.replace(/ /g, '\\s+') + '\\b').test(branchSeg[0].toUpperCase()));
    if (allowed.length) add('branch', v => allowed.some(a => v.includes(a) || a.includes(v)), `branch in {${allowed.join(', ')}}`);
  }
  const degSeg = t.match(/\b(?:only|open to)\b[^.]{0,60}/i);
  if (degSeg && /\b(B\.?TECH|M\.?TECH|BCA|MCA|B\.?SC|M\.?SC|MBA)\b/i.test(degSeg[0])) {
    const allowed = ['BTECH','MTECH','BCA','MCA','BSC','MSC','MBA','BE','ME']
      .filter(k => new RegExp('\\b' + k.split('').join('\\.?') + '\\b').test(degSeg[0].toUpperCase()));
    if (allowed.length) add('degree', v => allowed.includes(v), `degree in {${allowed.join(', ')}}`);
  }
  return reqs;
}

// ---- main -------------------------------------------------------------------
function decide(input) {
  const question = String(input.question || input.query || '');
  let docsRaw = input.documents || input.docs || input.records || [];
  if (docsRaw && !Array.isArray(docsRaw)) docsRaw = Object.entries(docsRaw).map(([id, text]) => ({ id, text }));
  const docs = docsRaw.map((d, i) => {
    const text = docText(d);
    return { id: docId(d, i), text, ...classify(text) };
  });
  const trace = [];
  if (!docs.length) return { decision: 'insufficient_info', evidence: [], explanation: 'No documents supplied.', trace };

  // Governing policy: final > plain policy > draft. Low-authority never governs.
  const policies = docs.filter(d => d.policy && !d.low);
  const finalPolicies = policies.filter(d => d.final && !d.draft);
  const plainPolicies = policies.filter(d => !d.draft && !d.final);
  const draftPolicies = policies.filter(d => d.draft);
  let policy = null, policyIsDraftOnly = false;
  if (finalPolicies.length) policy = finalPolicies[finalPolicies.length - 1];
  else if (plainPolicies.length) policy = plainPolicies[0];
  else if (draftPolicies.length) { policy = draftPolicies[0]; policyIsDraftOnly = true; }

  const reqs = requirements(policy ? policy.text : '', question);
  trace.push(policy
    ? `Governing policy: ${policy.id}${policyIsDraftOnly ? ' (draft only)' : ''}; requirements: ${reqs.map(r => r.label).join('; ') || 'none parsed'}`
    : 'No governing policy record found.');

  if (!policy || !reqs.length) {
    // Fall back: cite the most policy-like record we have.
    const cite = policy ? [policy.id] : [docs[0].id];
    return { decision: 'insufficient_info', evidence: cite.slice(0, 5),
      explanation: 'No final policy with parseable criteria, so eligibility cannot be proven.', trace };
  }
  if (policyIsDraftOnly) {
    return { decision: 'insufficient_info', evidence: [policy.id],
      explanation: 'Only a draft policy exists; a draft does not govern, so eligibility cannot be proven.', trace };
  }

  // Facts: official records only. Corrections supersede earlier records for a field.
  const factDocs = docs.filter(d => d.id !== policy.id && !d.policy);
  const proven = {};   // field -> {value, docId}
  const conflicts = {}; // field -> [docIds]
  for (const req of reqs) {
    const extract = FIELDS[req.field];
    if (!extract) continue;
    const official = [], corrected = [];
    for (const d of factDocs) {
      const v = extract(d.text);
      if (v === undefined) continue;
      if (d.low) { trace.push(`${d.id}: low-authority claim about ${req.field} ignored.`); continue; }
      (d.correction ? corrected : official).push({ value: v, docId: d.id });
    }
    const pool = corrected.length ? corrected : official;
    if (!pool.length) continue;
    const values = [...new Set(pool.map(p => JSON.stringify(p.value)))];
    if (values.length > 1) {
      conflicts[req.field] = pool.map(p => p.docId);
      trace.push(`${req.field}: conflicting official records ${conflicts[req.field].join(', ')}.`);
    } else {
      proven[req.field] = pool[0];
      trace.push(`${req.field} = ${JSON.stringify(pool[0].value)} (${pool[0].docId}${corrected.length ? ', correction' : ''}).`);
    }
  }

  // 1) Proven disqualifier => ineligible, cite policy + that one record.
  for (const req of reqs) {
    const p = proven[req.field];
    if (p && !req.test(p.value)) {
      return { decision: 'ineligible', evidence: [policy.id, p.docId],
        explanation: `Fails "${req.label}": ${req.field} is ${JSON.stringify(p.value)} per ${p.docId}.`, trace };
    }
  }
  // 2) Conflict of equal authority => insufficient, cite policy + conflicting records.
  const conflictFields = Object.keys(conflicts);
  if (conflictFields.length) {
    const f = conflictFields[0];
    const ev = [policy.id, ...conflicts[f]].filter((v, i, a) => a.indexOf(v) === i).slice(0, 5);
    return { decision: 'insufficient_info', evidence: ev,
      explanation: `Official records conflict on ${f} with equal authority and no correction resolves it.`, trace };
  }
  // 3) Missing evidence => insufficient, cite policy + what is proven.
  const missing = reqs.filter(r => !proven[r.field]);
  if (missing.length) {
    const ev = [policy.id, ...reqs.filter(r => proven[r.field]).map(r => proven[r.field].docId)]
      .filter((v, i, a) => a.indexOf(v) === i).slice(0, 5);
    return { decision: 'insufficient_info', evidence: ev,
      explanation: `Missing evidence for: ${missing.map(r => r.label).join('; ')}.`, trace };
  }
  // 4) All proven => eligible, smallest citation set.
  const ev = [policy.id, ...reqs.map(r => proven[r.field].docId)]
    .filter((v, i, a) => a.indexOf(v) === i).slice(0, 5);
  return { decision: 'eligible', evidence: ev,
    explanation: `All requirements proven: ${reqs.map(r => r.label).join('; ')}.`, trace };
}

module.exports = { decide };
