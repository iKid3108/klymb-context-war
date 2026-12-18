const { decide } = require('../lib/engine');

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    return res.status(200).json({
      service: 'Context War',
      usage: 'POST /api/context-war with {case_id, question, documents:[{id, text}]}',
      returns: '{case_id, decision: eligible|ineligible|insufficient_info, evidence: [1-5 document IDs], explanation}',
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const caseId = body.case_id ?? body.caseId ?? body.id ?? null;
  try {
    const r = decide(body);
    const evidence = [...new Set(r.evidence)].slice(0, 5);
    return res.status(200).json({
      case_id: caseId,
      decision: r.decision,
      evidence: evidence.length ? evidence : [],
      explanation: r.explanation,
    });
  } catch (e) {
    return res.status(200).json({ case_id: caseId, decision: 'insufficient_info', evidence: [], explanation: 'Could not parse the packet.' });
  }
};
