// pages/api/support/request.js
//
// POST  → create a support request
//         body: { subject, message, category?, page? }
//         - inserts into support_requests
//         - emails the admin (stratavaxadmin@gmail.com) via utils/email.js
//         - best-effort: if email fails, the row still lands in the inbox
//
// GET   → admin inbox list (supervisor/admin only)
//         query: ?status=open|resolved|all  (default 'open')
//         returns { requests: [...], counts: { open, resolved, total } }
//
// PATCH → admin updates a request
//         body: { id, status?: 'open'|'resolved' }
//         sets resolved_at / resolved_by on resolve.

import { createClient } from '@supabase/supabase-js';
import { sendEmail } from '../../../utils/email';

const ADMIN_EMAIL = 'stratavaxadmin@gmail.com';

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildAdminEmail({ subject, message, user, category, page }) {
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
      </table>
      <div style="margin:16px 0 4px;color:#64748b;font-weight:600;font-size:13px;">Message</div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;font-size:14px;">${safeMessage}</div>
      <p style="margin-top:18px;font-size:12px;color:#94a3b8;">View and resolve in the admin inbox: /admin/support-inbox</p>
    </div>
  `;

  const text = `New support request

From: ${user?.name || 'Unknown user'} <${user?.email || '(no email)'}> (${user?.role || 'candidate'})
Category: ${category || 'general'}
Subject: ${subject}
${page ? `Page: ${page}\n` : ''}
Message:
${message}

View in the admin inbox: /admin/support-inbox
`;

  return { html, text };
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

    // ---------- POST: create a support request ----------
    if (req.method === 'POST') {
      const { subject, message, category = 'general', page = '' } = req.body || {};
      if (!subject || !subject.trim() || !message || !message.trim()) {
        return res.status(400).json({ success: false, error: 'Subject and message are required' });
      }
      if (subject.length > 200 || message.length > 5000) {
        return res.status(400).json({ success: false, error: 'Subject/message too long' });
      }

      const { data: inserted, error: insertError } = await serviceClient
        .from('support_requests')
        .insert({
          user_id: user?.id || null,
          user_email: user?.email || null,
          user_name: user?.name || null,
          user_role: user?.role || 'candidate',
          category,
          subject: subject.trim(),
          message: message.trim(),
          status: 'open',
        })
        .select('id')
        .single();

      if (insertError) {
        console.error('[support] insert error:', insertError);
        return res.status(500).json({ success: false, error: 'Failed to save support request' });
      }

      // Best-effort email to admin — never blocks the ticket from landing in the inbox.
      let emailSent = false;
      let emailError = null;
      try {
        const { html, text } = buildAdminEmail({ subject, message, user, category, page });
        const result = await sendEmail({
          to: ADMIN_EMAIL,
          toName: 'Stratavax Admin',
          subject: `[Support] ${subject}`,
          html,
          text,
        });
        if (result?.success) {
          emailSent = true;
        } else {
          emailError = result?.error || 'Email send failed';
        }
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
        emailSent,
        emailError,
      });
    }

    // ---------- GET: admin inbox ----------
    if (req.method === 'GET') {
      if (!user || (user.role !== 'admin' && user.role !== 'supervisor')) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      const status = String(req.query.status || 'open').toLowerCase();
      let q = serviceClient
        .from('support_requests')
        .select('id, user_id, user_email, user_name, user_role, category, subject, message, status, email_sent, email_error, created_at, resolved_at, resolved_by')
        .order('created_at', { ascending: false })
        .limit(200);
      if (status === 'open' || status === 'resolved') q = q.eq('status', status);

      const { data, error } = await q;
      if (error) {
        console.error('[support] list error:', error);
        return res.status(500).json({ success: false, error: 'Failed to load requests' });
      }

      // counts
      const { data: allRows } = await serviceClient
        .from('support_requests')
        .select('status');
      const counts = { open: 0, resolved: 0, total: 0 };
      (allRows || []).forEach((r) => {
        counts.total += 1;
        if (r.status === 'resolved') counts.resolved += 1;
        else counts.open += 1;
      });

      return res.status(200).json({ success: true, requests: data || [], counts });
    }

    // ---------- PATCH: admin resolve / reopen ----------
    if (req.method === 'PATCH') {
      if (!user || (user.role !== 'admin' && user.role !== 'supervisor')) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      const { id, status } = req.body || {};
      if (!id || !status || !['open', 'resolved'].includes(status)) {
        return res.status(400).json({ success: false, error: 'id and status (open|resolved) required' });
      }
      const patch = status === 'resolved'
        ? { status, resolved_at: new Date().toISOString(), resolved_by: user.id }
        : { status, resolved_at: null, resolved_by: null };
      const { error } = await serviceClient.from('support_requests').update(patch).eq('id', id);
      if (error) {
        console.error('[support] patch error:', error);
        return res.status(500).json({ success: false, error: 'Failed to update request' });
      }
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[support] handler error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
