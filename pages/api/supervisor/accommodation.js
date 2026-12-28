// pages/api/supervisor/accommodation.js
// GET  — read current accommodation for a candidate+assessment
// POST — set time_extension_minutes (0 clears it)
// Auth: supervisor | admin

import { authorizeRequest } from '../../../utils/apiAuth';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const auth = await authorizeRequest(req, ['admin', 'supervisor']);
    if (auth.error) return res.status(auth.status).json({ success: false, error: auth.error });

    const { serviceClient, user } = auth;
    const actorEmail = user?.email || user?.id || 'supervisor_or_admin';

    if (req.method === 'GET') {
      const { candidateId, assessmentId } = req.query || {};
      if (!candidateId || !assessmentId) {
        return res.status(400).json({ success: false, error: 'Missing candidateId or assessmentId' });
      }
      const { data, error } = await serviceClient
        .from('candidate_assessments')
        .select('user_id, assessment_id, time_extension_minutes, original_time_limit, extended_until, status, session_id')
        .eq('user_id', candidateId)
        .eq('assessment_id', assessmentId)
        .maybeSingle();
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(200).json({ success: true, accommodation: data || null });
    }

    // POST — set extension
    const { candidateId, assessmentId, timeExtensionMinutes } = req.body || {};
    if (!candidateId || !assessmentId) {
      return res.status(400).json({ success: false, error: 'Missing candidateId or assessmentId' });
    }

    const raw = Number(timeExtensionMinutes);
    const extension = Number.isFinite(raw) && raw >= 0 ? Math.min(Math.floor(raw), 240) : 0;

    // Guard: don't change accommodation mid-attempt (session in_progress).
    const { data: existing, error: existingError } = await serviceClient
      .from('candidate_assessments')
      .select('id, status, session_id')
      .eq('user_id', candidateId)
      .eq('assessment_id', assessmentId)
      .maybeSingle();

    if (existingError) return res.status(500).json({ success: false, error: existingError.message });
    if (!existing) return res.status(404).json({ success: false, error: 'Assignment not found' });
    if (existing.status === 'in_progress') {
      return res.status(409).json({
        success: false,
        error: 'Cannot change accommodation while an attempt is in progress. Reset the assessment first.'
      });
    }

    const { data: updated, error: updateError } = await serviceClient
      .from('candidate_assessments')
      .update({
        time_extension_minutes: extension,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', candidateId)
      .eq('assessment_id', assessmentId)
      .select('user_id, assessment_id, time_extension_minutes, status')
      .maybeSingle();

    if (updateError) return res.status(500).json({ success: false, error: updateError.message });

    // Audit trail (best-effort, skip if table missing)
    try {
      await serviceClient.from('assessment_audit_logs').insert({
        user_id: candidateId,
        assessment_id: assessmentId,
        action: 'accommodation_set',
        performed_by: actorEmail,
        timestamp: new Date().toISOString(),
        details: `Accommodation set: +${extension} minutes.`,
      });
    } catch (_) { /* non-fatal */ }

    return res.status(200).json({ success: true, accommodation: updated });
  } catch (err) {
    console.error('[accommodation] fatal:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
