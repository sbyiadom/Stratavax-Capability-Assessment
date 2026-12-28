// pages/api/supervisor/training-assignments.js
// GET   — list training assignments (filter by candidateId, assessmentId, status)
// POST  — assign training to one candidate (or bulk: candidateIds[])
// PATCH — cancel an assignment (supervisor/admin)
//
// Auth: supervisor | admin (authorizeRequest pattern).

import { authorizeRequest } from '../../../utils/apiAuth';
import { sendEmail } from '../../../utils/email';

const RESOURCE_TYPES = ['link', 'course', 'article', 'video', 'task', 'other'];

function safeText(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

async function writeNotification(serviceClient, candidateId, assessmentId, title, message) {
  try {
    await serviceClient.from('candidate_notifications').insert({
      candidate_id: candidateId,
      assessment_id: assessmentId || null,
      type: 'training_assigned',
      title: title || 'New training assigned',
      message: message || 'Your supervisor has assigned you a new training item.',
      is_read: false,
      created_at: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[training-assignments] notification failed (non-fatal):', e?.message);
  }
}

async function sendTrainingEmail(serviceClient, candidateId, item) {
  try {
    const { data: candidate } = await serviceClient
      .from('candidate_profiles')
      .select('full_name, email')
      .eq('id', candidateId)
      .maybeSingle();
    if (!candidate?.email) return { sent: false };

    const html = `
      <!DOCTYPE html><html><body style="margin:0;padding:20px;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#1a202c;">
        <div style="max-width:550px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 8px 20px rgba(0,0,0,0.1);">
          <div style="background:linear-gradient(135deg,#0A1929 0%,#1E3A5F 100%);padding:28px 24px;text-align:center;">
            <div style="font-size:24px;font-weight:700;color:#fff;letter-spacing:2px;">STRATAVAX</div>
          </div>
          <div style="padding:28px;">
            <div style="font-size:18px;font-weight:600;margin-bottom:12px;color:#0A1929;">Hello, ${candidate.full_name}</div>
            <p>Your supervisor has assigned you a new training item:</p>
            <div style="background:#F5F7FA;border-radius:10px;padding:16px;margin:18px 0;border-left:4px solid #6366f1;">
              <div style="font-weight:600;color:#0A1929;font-size:15px;">${item.title}</div>
              ${item.description ? `<div style="font-size:13px;color:#475569;margin-top:6px;">${item.description}</div>` : ''}
              ${item.resource_url ? `<div style="margin-top:8px;font-size:13px;"><a href="${item.resource_url}" style="color:#2563EB;">Open resource</a></div>` : ''}
            </div>
            <p style="font-size:13px;color:#64748B;">Log in to the portal to view and mark it complete when done.</p>
          </div>
        </div>
      </body></html>`;

    const res = await sendEmail({
      to: candidate.email,
      toName: candidate.full_name,
      subject: `📚 New training assigned: ${item.title}`,
      html,
    });
    return { sent: Boolean(res?.success), error: res?.error };
  } catch (e) {
    console.warn('[training-assignments] email failed (non-fatal):', e?.message);
    return { sent: false, error: e?.message };
  }
}

export default async function handler(req, res) {
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const auth = await authorizeRequest(req, ['admin', 'supervisor']);
    if (auth.error) return res.status(auth.status).json({ success: false, error: auth.error });

    const { serviceClient, user } = auth;
    const actorEmail = user?.email || user?.id || 'supervisor_or_admin';
    const actorId = user?.id || null;

    // ------------------------------------------------------------
    // GET — list
    // ------------------------------------------------------------
    if (req.method === 'GET') {
      const { candidateId, assessmentId, status } = req.query || {};
      let q = serviceClient.from('training_assignments').select('*');
      if (candidateId) q = q.eq('candidate_id', candidateId);
      if (assessmentId) q = q.eq('assessment_id', assessmentId);
      if (status) q = q.eq('status', status);
      q = q.order('created_at', { ascending: false }).limit(200);
      const { data, error } = await q;
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(200).json({ success: true, assignments: data || [] });
    }

    // ------------------------------------------------------------
    // POST — assign (single or bulk)
    // ------------------------------------------------------------
    if (req.method === 'POST') {
      const body = req.body || {};
      const candidateIds = Array.isArray(body.candidateIds) && body.candidateIds.length
        ? body.candidateIds
        : (body.candidateId ? [body.candidateId] : []);
      const assessmentId = body.assessmentId || null;
      const competencyIdRaw = body.competencyId;
      const competencyId = competencyIdRaw === undefined || competencyIdRaw === null || competencyIdRaw === ''
        ? null
        : Number(competencyIdRaw);
      const title = safeText(body.title);
      const description = safeText(body.description) || null;
      const resourceUrl = safeText(body.resourceUrl) || null;
      const resourceType = RESOURCE_TYPES.includes(body.resourceType) ? body.resourceType : 'link';
      const dueDate = safeText(body.dueDate) || null;

      if (candidateIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Missing candidateId(s)' });
      }
      if (!title) {
        return res.status(400).json({ success: false, error: 'Missing title' });
      }
      if (competencyId !== null && !Number.isFinite(competencyId)) {
        return res.status(400).json({ success: false, error: 'Invalid competencyId' });
      }

      const now = new Date().toISOString();
      const rows = candidateIds.map((cid) => ({
        candidate_id: cid,
        assessment_id: assessmentId,
        competency_id: competencyId,
        title,
        description,
        resource_url: resourceUrl,
        resource_type: resourceType,
        assigned_by: actorId,
        assigned_by_email: actorEmail,
        due_date: dueDate,
        status: 'assigned',
        created_at: now,
        updated_at: now,
      }));

      const { data: inserted, error: insertError } = await serviceClient
        .from('training_assignments')
        .insert(rows)
        .select('*');

      if (insertError) {
        console.error('[training-assignments] insert error:', insertError);
        return res.status(500).json({ success: false, error: insertError.message });
      }

      // Fan-out notifications + emails (best effort)
      for (const row of inserted || []) {
        await writeNotification(
          serviceClient,
          row.candidate_id,
          row.assessment_id,
          `New training assigned: ${row.title}`,
          `Your supervisor has assigned training: ${row.title}. Mark it complete when done.`
        );
        await sendTrainingEmail(serviceClient, row.candidate_id, row);
      }

      // Audit log (best effort)
      try {
        for (const cid of candidateIds) {
          await serviceClient.from('assessment_audit_logs').insert({
            user_id: cid,
            assessment_id: assessmentId,
            action: 'training_assigned',
            performed_by: actorEmail,
            timestamp: now,
            details: `Training assigned: "${title}" (${resourceType}).`,
          });
        }
      } catch (_) { /* non-fatal */ }

      return res.status(200).json({ success: true, assignments: inserted || [] });
    }

    // ------------------------------------------------------------
    // PATCH — cancel (supervisor/admin)
    // ------------------------------------------------------------
    if (req.method === 'PATCH') {
      const { id, action } = req.body || {};
      if (!id) return res.status(400).json({ success: false, error: 'Missing id' });
      if (action !== 'cancel') return res.status(400).json({ success: false, error: 'Unsupported action' });

      const { data: existing, error: fetchError } = await serviceClient
        .from('training_assignments')
        .select('id, status')
        .eq('id', id)
        .maybeSingle();
      if (fetchError) return res.status(500).json({ success: false, error: fetchError.message });
      if (!existing) return res.status(404).json({ success: false, error: 'Assignment not found' });
      if (existing.status === 'completed') {
        return res.status(409).json({ success: false, error: 'Cannot cancel a completed assignment' });
      }

      const { data: updated, error: updateError } = await serviceClient
        .from('training_assignments')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();

      if (updateError) return res.status(500).json({ success: false, error: updateError.message });
      return res.status(200).json({ success: true, assignment: updated });
    }
  } catch (err) {
    console.error('[training-assignments] fatal:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
