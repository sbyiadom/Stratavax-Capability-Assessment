// pages/api/candidate/self-assessment/questions/[assessmentId].js
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid token' });

    const { assessmentId } = req.query;
    if (!assessmentId) return res.status(400).json({ error: 'assessmentId required' });

    // 1. Load the questions
    const { data: qData, error: qErr } = await supabaseAdmin
      .from('questions')
      .select('id, question_text, section, competency, phase, question_type, self_rating_scale, evidence_weight, question_order')
      .eq('assessment_id', assessmentId)
      .eq('is_active', true)
      .eq('suitable_for_self_assessment', true);
    if (qErr) throw qErr;

    if (!qData || qData.length === 0) {
      return res.status(200).json({ success: true, questions: [] });
    }

    // 2. Load the options for these questions
    const ids = qData.map((q) => q.id);
    const { data: oData, error: oErr } = await supabaseAdmin
      .from('answers')
      .select('id, question_id, answer_text, score, display_order, is_active')
      .in('question_id', ids)
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (oErr) throw oErr;

    const byQ = new Map();
    for (const o of (oData || [])) {
      if (!byQ.has(o.question_id)) byQ.set(o.question_id, []);
      byQ.get(o.question_id).push(o);
    }

    const enriched = qData.map((q) => ({
      ...q,
      options: byQ.get(q.id) || [],
    }));

    // Sort: competency, then phase A before B, then question_order
    enriched.sort((a, b) => {
      const ca = a.competency || '';
      const cb = b.competency || '';
      if (ca !== cb) return ca.localeCompare(cb);
      if (a.phase !== b.phase) return a.phase === 'A_predict' ? -1 : 1;
      return (a.question_order || 0) - (b.question_order || 0);
    });

    return res.status(200).json({ success: true, questions: enriched });
  } catch (err) {
    console.error('[self-assessment questions] error:', err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
