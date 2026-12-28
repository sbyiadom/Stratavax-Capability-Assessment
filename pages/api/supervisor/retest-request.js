// pages/api/supervisor/retest-request.js
// POST   — create a retest request (captures evidence snapshot). Non-destructive.
// GET    — list retest requests for a candidate+assessment (or by id).
// PATCH  — approve | cancel | complete a request.
//          approve executes performAssessmentReset(), sends reset email,
//          writes candidate_notifications, and marks the request 'approved'.
//
// Auth: authorizeRequest(req, ['admin','supervisor']) — same pattern as
// pages/api/supervisor/share-report.js. Both supervisor and admin may approve.

import { authorizeRequest } from '../../../utils/apiAuth';
import { sendEmail } from '../../../utils/email';
import { performAssessmentReset } from '../../../utils/retestReset';

const REASONS = ['integrity_flag', 'technical_issue', 'supervisor_discretion', 'other'];

function safeNum(v, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function buildEvidenceSnapshot(result) {
  if (!result) return {};
  const reportData = result.report_data && typeof result.report_data === 'object'
    ? result.report_data
    : {};
  const proctoring = reportData.proctoring || result.proctoring_data || {};
  const summary = proctoring.summary || proctoring || {};
  return {
    risk_level: result.risk_level || summary.riskLevel || null,
    risk_score: safeNum(result.risk_score ?? summary.riskScore, 0),
    is_valid: result.is_valid === undefined ? null : Boolean(result.is_valid),
    percentage_score: safeNum(result.percentage_score, 0),
    total_questions: safeNum(result.total_questions, 0),
    answered_questions: safeNum(result.answered_questions, 0),
    violations: safeNum(summary.totalViolations ?? result.total_violations, 0),
    tab_switches: safeNum(summary.tabSwitches ?? result.total_tab_switches, 0),
    external_urls_visited: safeNum(summary.externalUrlsVisited ?? result.total_external_urls, 0),
    answer_changes: safeNum(summary.answerChanges ?? result.answer_changes, 0),
    completed_at: result.completed_at || null,
    assessment_id: result.assessment_id || null,
    session_id: result.session_id || null,
    captured_at: new Date().toISOString(),
  };
}

async function sendRetestResetEmail(serviceClient, userId, assessmentId, performedBy) {
  try {
    const { data: candidate } = await serviceClient
      .from('candidate_profiles')
      .select('full_name, email')
      .eq('id', userId)
      .maybeSingle();
    const { data: assessment } = await serviceClient
      .from('assessments')
      .select('title')
      .eq('id', assessmentId)
      .maybeSingle();

    if (!candidate?.email || !assessment?.title) {
      return { sent: false };
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <body style="margin:0;padding:20px;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#1a202c;">
        <div style="max-width:550px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 20px rgba(0,0,0,0.1);">
          <div style="background:linear-gradient(135deg,#0A1929 0%,#1E3A5F 100%);padding:32px 24px;text-align:center;">
            <div style="font-size:28px;font-weight:700;color:white;letter-spacing:2px;margin-bottom:8px;">STRATAVAX</div>
            <div style="color:rgba(255,255,255,0.8);font-size:14px;">Talent Assessment Platform</div>
          </div>
          <div style="padding:32px;">
            <div style="font-size:20px;font-weight:600;margin-bottom:16px;color:#0A1929;">Hello, ${candidate.full_name}</div>
            <p>Your assessment has been reset and you may retake it.</p>
            <div style="background:#F5F7FA;border-radius:12px;padding:20px;margin:24px 0;border-left:4px solid #6366f1;">
              <div style="color:#0A1929;font-weight:600;font-size:16px;">${assessment.title}</div>
            </div>
            <p>Log in to the portal to begin your fresh attempt.</p>
            <div style="text-align:center;margin:24px 0;">
              <a href="https://stratavax-capability-assessment.vercel.app/login" style="display:inline-block;background:linear-gradient(135deg,#0A1929 0%,#1E3A5F 100%);color:white;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:500;">Go to Portal</a>
            </div>
            <p style="margin-top: 24px; font-size: 13px; color: #64748B; text-align: center;">
              Best regards,<br><strong>${performedBy || 'Your Supervisor'}</strong>
            </p>
          </div>
          <div style="background:#F8FAFC;padding:20px;text-align:center;font-size:12px;color:#94A3B8;border-top:1px solid #E2E8F0;">
            <p style="margin:4px 0;">© 2026 Stratavax - Talent Assessment Platform</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const result = await sendEmail({
      to: candidate.email,
      toName: candidate.full_name,
      subject: `🔄 Your Assessment Has Been Reset: ${assessment.title}`,
      html,
    });
    return { sent: Boolean(result?.success), error: result?.error };
  } catch (err) {
    console.error('[retest-request] email error:', err);
    return { sent: false, error: err?.message };
  }
}

async function writeCandidateNotification(serviceClient, userId, assessmentId, assessmentTitle) {
  try {
    await serviceClient.from('candidate_notifications').insert({
      candidate_id: userId,
      assessment_id: assessmentId,
      type: 'assessment_reset',
      title: `Assessment reset: ${assessmentTitle || 'Assessment'}`,
      message: `Your supervisor has approved a retest for ${assessmentTitle || 'your assessment'}. You can now log in and retake it.`,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    console.warn('[retest-request] notification insert failed (non-fatal):', err?.message);
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET' && req.method !== 'PATCH') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const auth = await authorizeRequest(req, ['admin', 'supervisor']);
    if (auth.error) return res.status(auth.status).json({ success: false, error: auth.error });

    const { serviceClient, user } = auth;
    const actorEmail = user?.email || user?.id || 'supervisor_or_admin';
    const actorId = user?.id || null;

    // ============================================================
    // GET — list retest requests
    // ============================================================
    if (req.method === 'GET') {
      const { id, candidateId, assessmentId } = req.query || {};
      let query = serviceClient.from('assessment_retest_requests').select('*');
      if (id) query = query.eq('id', id);
      if (candidateId) query = query.eq('candidate_id', candidateId);
      if (assessmentId) query = query.eq('assessment_id', assessmentId);
      query = query.order('created_at', { ascending: false }).limit(100);
      const { data, error } = await query;
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(200).json({ success: true, requests: data || [] });
    }

    // ============================================================
    // POST — create a retest request (non-destructive)
    // ============================================================
    if (req.method === 'POST') {
      const { candidateId, assessmentId, resultId, reason, notes } = req.body || {};

      if (!candidateId || !assessmentId) {
        return res.status(400).json({ success: false, error: 'Missing candidateId or assessmentId' });
      }

      const normalizedReason = REASONS.includes(reason) ? reason : 'other';

      // Prevent duplicate pending requests for the same candidate+assessment.
      const { data: existingPending } = await serviceClient
        .from('assessment_retest_requests')
        .select('id, status, created_at')
        .eq('candidate_id', candidateId)
        .eq('assessment_id', assessmentId)
        .eq('status', 'pending')
        .maybeSingle();

      if (existingPending) {
        return res.status(409).json({
          success: false,
          error: 'A pending retest request already exists for this candidate and assessment.',
          existingRequestId: existingPending.id
        });
      }

      // Capture evidence snapshot from the current result (if present) before anything is reset.
      let evidenceSnapshot = {};
      let resolvedResultId = resultId || null;
      let resolvedSessionId = null;

      if (resolvedResultId) {
        const { data: result } = await serviceClient
          .from('assessment_results')
          .select('id, user_id, assessment_id, session_id, percentage_score, risk_level, risk_score, is_valid, total_questions, answered_questions, total_violations, total_tab_switches, total_external_urls, answer_changes, completed_at, report_data, proctoring_data')
          .eq('id', resolvedResultId)
          .maybeSingle();
        if (result) {
          evidenceSnapshot = buildEvidenceSnapshot(result);
          resolvedSessionId = result.session_id || null;
        }
      }

      const { data: inserted, error: insertError } = await serviceClient
        .from('assessment_retest_requests')
        .insert({
          candidate_id: candidateId,
          assessment_id: assessmentId,
          result_id: resolvedResultId,
          session_id: resolvedSessionId,
          requested_by: actorId,
          requested_by_email: actorEmail,
          reason: normalizedReason,
          notes: notes || null,
          evidence_snapshot: evidenceSnapshot,
          status: 'pending',
        })
        .select('*')
        .single();

      if (insertError) {
        console.error('[retest-request] insert error:', insertError);
        return res.status(500).json({ success: false, error: insertError.message });
      }

      return res.status(200).json({ success: true, request: inserted });
    }

    // ============================================================
    // PATCH — approve | cancel | complete
    // ============================================================
    if (req.method === 'PATCH') {
      const { id, action, resolutionNotes } = req.body || {};

      if (!id || !action) {
        return res.status(400).json({ success: false, error: 'Missing id or action' });
      }
      if (!['approve', 'cancel', 'complete'].includes(action)) {
        return res.status(400).json({ success: false, error: 'Invalid action' });
      }

      const { data: requestRow, error: fetchError } = await serviceClient
        .from('assessment_retest_requests')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (fetchError) return res.status(500).json({ success: false, error: fetchError.message });
      if (!requestRow) return res.status(404).json({ success: false, error: 'Retest request not found' });

      if (action === 'cancel') {
        if (requestRow.status !== 'pending') {
          return res.status(409).json({ success: false, error: `Cannot cancel a ${requestRow.status} request.` });
        }
        const { data: updated, error } = await serviceClient
          .from('assessment_retest_requests')
          .update({
            status: 'cancelled',
            resolved_at: new Date().toISOString(),
            resolved_by: actorId,
            resolved_by_email: actorEmail,
            resolution_notes: resolutionNotes || null,
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) return res.status(500).json({ success: false, error: error.message });
        return res.status(200).json({ success: true, request: updated });
      }

      if (action === 'complete') {
        if (requestRow.status !== 'approved') {
          return res.status(409).json({ success: false, error: `Cannot complete a ${requestRow.status} request.` });
        }
        const { data: updated, error } = await serviceClient
          .from('assessment_retest_requests')
          .update({
            status: 'completed',
            resolved_at: new Date().toISOString(),
            resolved_by: actorId,
            resolved_by_email: actorEmail,
            resolution_notes: resolutionNotes || null,
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) return res.status(500).json({ success: false, error: error.message });
        return res.status(200).json({ success: true, request: updated });
      }

      // action === 'approve' — destructive reset + email + notification
      if (requestRow.status !== 'pending') {
        return res.status(409).json({ success: false, error: `Cannot approve a ${requestRow.status} request.` });
      }

      const resetResult = await performAssessmentReset(serviceClient, {
        userId: requestRow.candidate_id,
        assessmentId: requestRow.assessment_id,
        performedBy: actorEmail,
        auditDetails: `Retest approved (request ${id}). Reason: ${requestRow.reason}.`,
      });

      if (!resetResult.ok) {
        return res.status(500).json({
          success: false,
          error: 'Reset did not fully complete.',
          resetSummary: resetResult.summary,
        });
      }

      const { data: assessment } = await serviceClient
        .from('assessments')
        .select('title')
        .eq('id', requestRow.assessment_id)
        .maybeSingle();

      const emailResult = await sendRetestResetEmail(
        serviceClient,
        requestRow.candidate_id,
        requestRow.assessment_id,
        actorEmail
      );

      const notified = await writeCandidateNotification(
        serviceClient,
        requestRow.candidate_id,
        requestRow.assessment_id,
        assessment?.title
      );

      const { data: updated, error } = await serviceClient
        .from('assessment_retest_requests')
        .update({
          status: 'approved',
          resolved_at: new Date().toISOString(),
          resolved_by: actorId,
          resolved_by_email: actorEmail,
          resolution_notes: resolutionNotes || null,
        })
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return res.status(500).json({
          success: false,
          error: 'Reset completed but request status update failed: ' + error.message,
          resetSummary: resetResult.summary,
        });
      }

      return res.status(200).json({
        success: true,
        request: updated,
        resetSummary: resetResult.summary,
        emailSent: emailResult.sent,
        notificationWritten: notified,
      });
    }
  } catch (err) {
    console.error('[retest-request] fatal:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
