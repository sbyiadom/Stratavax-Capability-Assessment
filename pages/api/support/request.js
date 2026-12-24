// pages/api/support/request.js
//
// POST  → create a support request (any authenticated user)
//         body: { category, subject, message, page?, assessmentId? }
//         Routing:
//           category === 'unlock'  → candidate's supervisor (fallback: admin if none linked)
//           everything else        → admin
//
// GET   → list (role-scoped)
//         - admin       : tickets with assigned_to_role='admin'
//         - supervisor  : tickets with assigned_to_role='supervisor' AND assigned_to_id=self
//         - candidate   : their own tickets
//         query: ?status=open|resolved|all  (default 'open'), ?mine=1
//
// PATCH → resolve / reopen (admin, or the assigned supervisor only)
//         body: { id, status: 'open'|'resolved', resolutionNote? }
//         On resolve:
//           - sets status, resolution_note, resolved_at, resolved_by
//           - inserts a row into candidate_notifications (or supervisor_notifications
//             if the requester was a supervisor) so the requester's bell lights up
//           - emails the requester
//           - flips notified_requester = true

import { createClient } from '@supabase/supabase-js';
import { sendEmail } from '../../../utils/email';

const ADMIN_EMAIL = 'stratavaxadmin@gmail.com';

// Only "unlock an assessment" is routed to the supervisor.
// Password, system, assessment content, supervisor link issues, and general
// all go to the admin.
const SUPERVISOR_CATEGORIES = new Set(['unlock']);

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTicketEmail({ subject, message, user, category, page, assessmentId }) {
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br/>');
  const who = escapeHtml(user?.name || 'Unknown user');
  const email = escapeHtml(user?.email || '(no email)');
  const role = escapeHtml(user?.role || 'candidate');
  const cat = escapeHtml(category || 'general');
  const pg = escapeHtml(page || '');
  const html = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1a202c;line-height:1.55;">
      <h2 style="margin:0 0 12px;color:#0a1929;">New support request</h2>
      <table cellpadding="6" style="border-collapse:collapse;font-size:14px;">
        <tr><td style="color:#64748b;font-weight:600;">From</td><td>${who} &lt;${email}&gt; (${role})</td></tr>
        <tr><td style="color:#64748b;font-weight:600;">Category</td><td>${cat}</td></tr>
        <tr><td style="color:#64748b;font-weight:600;">Subject</td><td>${safeSubject}</td></tr>
        ${pg ? `<tr><td style="color:#64748b;font-weight:600;">Page</td><td>${pg}</td></tr>` : ''}
        ${assessmentId ? `<tr><td style="color:#64748b;font-weight:600;">Assessment</td><td>${escapeHtml(assessmentId)}</td></tr>` : ''}
      </table>
      <div style="margin:16px 0 4px;color:#64748b;font-weight:600;font-size:13px;">Message</div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;font-size:14px;">${safeMessage}</div>
      <p style="margin-top:18px;font-size:12px;color:#94a3b8;">View and resolve this request in the support inbox on the platform.</p>
    </div>
  `;
  const text = `New support request

From: ${user?.name || 'Unknown user'} <${user?.email || '(no email)'}> (${user?.role || 'candidate'})
Category: ${category || 'general'}
Subject: ${subject}
${page ? `Page: ${page}\n` : ''}${assessmentId ? `Assessment: ${assessmentId}\n` : ''}
Message:
${message}
`;
  return { html, text };
}

function buildResolvedEmail({ subject, resolutionNote, requesterName }) {
  const safeSubject = escapeHtml(subject);
  const safeNote = escapeHtml(resolutionNote || '').replace(/\n/g, '<br/>');
  const name = escapeHtml(requesterName || 'there');
  const html = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1a202c;line-height:1.55;">
      <h2 style="margin:0 0 12px;color:#0a1929;">Your support request is resolved</h2>
      <p>Hi ${name},</p>
      <p>We've resolved your request: <strong>${safeSubject}</strong>.</p>
      ${safeNote ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;font-size:14px;margin:12px 0;">${safeNote}</div>` : ''}
      <p>If you still need help, reply to this email or submit a new request.</p>
      <p style="color:#94a3b8;font-size:12px;margin-top:18px;">— Stratavax Assessment Team</p>
    </div>
  `;
  const text = `Hi ${requesterName || 'there'},

Your support request "${subject}" has been resolved.
${resolutionNote ? `\nNote from the team:\n${resolutionNote}\n` : ''}
If you still need help, reply to this email or submit a new request.

— Stratavax Assessment Team
`;
  return { html, text };
}

async function resolveSupervisorForCandidate(serviceClient, candidateId) {
  if (!candidateId) return null;
  const { data: profile } = await serviceClient
    .from('candidate_profiles')
    .select('supervisor_id')
    .eq('id', candidateId)
    .maybeSingle();
  if (!profile?.supervisor_id) return null;
  const { data: sup } = await serviceClient
    .from('supervisor_profiles')
    .select('id, full_name, email')
    .eq('id', profile.supervisor_id)
    .maybeSingle();
  return sup || null;
}

export default async function handler(req, res) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ success: false, error: 'Server configuration error' });
    }
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const token = req.headers.authorization?.replace('Bearer ', '') || null;
    let user = null;
    if (token) {
      const { data: userData } = await serviceClient.auth.getUser(token);
      if (userData?.user) {
        const u = userData.user;
        user = {
          id: u.id,
          email: u.email || null,
          name: u.user_metadata?.full_name || null,
          role: u.user_metadata?.role || 'candidate',
        };
      }
    }

    // ---------- POST: create ----------
    if (req.method === 'POST') {
      const {
        subject,
        message,
        category = 'general',
        page = '',
        assessmentId = null,
      } = req.body || {};
      if (!subject?.trim() || !message?.trim()) {
        return res.status(400).json({ success: false, error: 'Subject and message are required' });
      }
      if (subject.length > 200 || message.length > 5000) {
        return res.status(400).json({ success: false, error: 'Subject/message too long' });
      }
      if (!user) {
        return res.status(401).json({ success: false, error: 'Please sign in to submit a request' });
      }

      // Route the ticket
      const isSupervisorCategory = SUPERVISOR_CATEGORIES.has(category);
      let assignedToRole = 'admin';
      let assignedToId = null;
      let supervisor = null;

      if (isSupervisorCategory && user.role === 'candidate') {
        supervisor = await resolveSupervisorForCandidate(serviceClient, user.id);
        if (supervisor) {
          assignedToRole = 'supervisor';
          assignedToId = supervisor.id;
        }
        // If no supervisor is linked → stays routed to admin (default) so it's not lost.
      }

      const { data: inserted, error: insertError } = await serviceClient
        .from('support_requests')
        .insert({
          user_id: user.id,
          user_email: user.email,
          user_name: user.name,
          user_role: user.role,
          category,
          subject: subject.trim(),
          message: message.trim(),
          status: 'open',
          assigned_to_role: assignedToRole,
          assigned_to_id: assignedToId,
        })
        .select('id')
        .single();

      if (insertError) {
        console.error('[support] insert error:', insertError);
        return res.status(500).json({ success: false, error: 'Failed to save support request' });
      }

      // Best-effort email to whoever is handling it
      const targetEmail =
        assignedToRole === 'supervisor' && supervisor?.email
          ? supervisor.email
          : ADMIN_EMAIL;
      const targetName =
        assignedToRole === 'supervisor' && supervisor?.full_name
          ? supervisor.full_name
          : 'Stratavax Admin';

      let emailSent = false;
      let emailError = null;
      try {
        const { html, text } = buildTicketEmail({
          subject, message, user, category, page, assessmentId,
        });
        const result = await sendEmail({
          to: targetEmail,
          toName: targetName,
          subject: `[Support] ${subject}`,
          html,
          text,
        });
        if (result?.success) emailSent = true;
        else emailError = result?.error || 'Email send failed';
      } catch (e) {
        emailError = e?.message || 'Email send threw';
      }

      await serviceClient
        .from('support_requests')
        .update({ email_sent: emailSent, email_error: emailError })
        .eq('id', inserted.id);

      return res.status(200).json({
        success: true,
        id: inserted.id,
        routedTo: assignedToRole,
        emailSent,
        emailError,
      });
    }

    // ---------- GET ----------
    if (req.method === 'GET') {
      if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

      const status = String(req.query.status || 'open').toLowerCase();
      const mine = req.query.mine === '1';

      let q = serviceClient
        .from('support_requests')
        .select('id, user_id, user_email, user_name, user_role, category, subject, message, status, assigned_to_role, assigned_to_id, resolution_note, email_sent, email_error, created_at, resolved_at, resolved_by')
        .order('created_at', { ascending: false })
        .limit(200);

      if (mine) {
        q = q.eq('user_id', user.id);
      } else if (user.role === 'admin') {
        q = q.eq('assigned_to_role', 'admin');
      } else if (user.role === 'supervisor') {
        q = q.eq('assigned_to_role', 'supervisor').eq('assigned_to_id', user.id);
      } else {
        // Candidate without ?mine → their own
        q = q.eq('user_id', user.id);
      }

      if (status === 'open' || status === 'resolved') q = q.eq('status', status);

      const { data, error } = await q;
      if (error) {
        console.error('[support] list error:', error);
        return res.status(500).json({ success: false, error: 'Failed to load requests' });
      }

      // Counts (in the same scope)
      let cq = serviceClient.from('support_requests').select('status');
      if (mine) cq = cq.eq('user_id', user.id);
      else if (user.role === 'admin') cq = cq.eq('assigned_to_role', 'admin');
      else if (user.role === 'supervisor') cq = cq.eq('assigned_to_role', 'supervisor').eq('assigned_to_id', user.id);
      else cq = cq.eq('user_id', user.id);

      const { data: allRows } = await cq;
      const counts = { open: 0, resolved: 0, total: 0 };
      (allRows || []).forEach((r) => {
        counts.total += 1;
        if (r.status === 'resolved') counts.resolved += 1;
        else counts.open += 1;
      });

      return res.status(200).json({ success: true, requests: data || [], counts });
    }

    // ---------- PATCH: resolve / reopen ----------
    if (req.method === 'PATCH') {
      if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
      const { id, status, resolutionNote = '' } = req.body || {};
      if (!id || !status || !['open', 'resolved'].includes(status)) {
        return res.status(400).json({ success: false, error: 'id and status (open|resolved) required' });
      }

      const { data: ticket, error: fetchError } = await serviceClient
        .from('support_requests')
        .select('id, user_id, user_email, user_name, user_role, subject, category, assigned_to_role, assigned_to_id, status')
        .eq('id', id)
        .maybeSingle();

      if (fetchError || !ticket) {
        return res.status(404).json({ success: false, error: 'Request not found' });
      }

      const isAdmin = user.role === 'admin';
      const isAssignedSupervisor =
        user.role === 'supervisor' &&
        ticket.assigned_to_role === 'supervisor' &&
        ticket.assigned_to_id === user.id;

      if (!isAdmin && !isAssignedSupervisor) {
        return res.status(403).json({ success: false, error: 'Not allowed to update this request' });
      }

      const patch =
        status === 'resolved'
          ? {
              status,
              resolution_note: resolutionNote?.trim() || null,
              resolved_at: new Date().toISOString(),
              resolved_by: user.id,
            }
          : { status, resolution_note: null, resolved_at: null, resolved_by: null };

      const { error: updError } = await serviceClient
        .from('support_requests')
        .update(patch)
        .eq('id', id);
      if (updError) {
        console.error('[support] patch error:', updError);
        return res.status(500).json({ success: false, error: 'Failed to update request' });
      }

      // On resolve → notify the requester (bell row + email), best-effort
      let notified = false;
      let notifyError = null;
      if (status === 'resolved') {
        try {
          // 1. Bell row — route by requester's role
          if (ticket.user_role === 'candidate' && ticket.user_id) {
            await serviceClient.from('candidate_notifications').insert({
              candidate_id: ticket.user_id,
              assessment_id: null,
              type: 'support_resolved',
              title: 'Support request resolved',
              message: `Your request "${ticket.subject}" has been resolved.` +
                (resolutionNote ? ` Note: ${resolutionNote}` : ''),
            });
          } else if (ticket.user_role === 'supervisor' && ticket.user_id) {
            await serviceClient.from('supervisor_notifications').insert({
              supervisor_id: ticket.user_id,
              user_id: null,
              assessment_id: null,
              result_id: null,
              message: `Your request "${ticket.subject}" has been resolved.` +
                (resolutionNote ? ` Note: ${resolutionNote}` : ''),
              status: 'unread',
            });
          }

          // 2. Email to requester
          if (ticket.user_email) {
            const { html, text } = buildResolvedEmail({
              subject: ticket.subject,
              resolutionNote,
              requesterName: ticket.user_name,
            });
            const mailRes = await sendEmail({
              to: ticket.user_email,
              toName: ticket.user_name || undefined,
              subject: `Your support request is resolved: ${ticket.subject}`,
              html,
              text,
            });
            if (!mailRes?.success) throw new Error(mailRes?.error || 'Email send failed');
          }

          await serviceClient
            .from('support_requests')
            .update({ notified_requester: true })
            .eq('id', id);
          notified = true;
        } catch (e) {
          notifyError = e?.message || 'Notification failed';
          console.error('[support] notify error:', notifyError);
        }
      }

      return res.status(200).json({ success: true, notified, notifyError });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[support] handler error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
