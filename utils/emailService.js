// utils/emailService.js
// Phase 3 item 8 — outbound email helpers.
// MODIFIED:
//   - candidate-facing helpers write to candidate_notifications
//     (assessment_assigned / assessment_scheduled / supervisor_assigned)
//   - supervisor-facing helper writes to supervisor_notifications
//     (candidate_assigned)
// Both writers are best-effort: they never throw and never block the email.

const SITE_URL =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_SITE_URL
    ? process.env.NEXT_PUBLIC_SITE_URL
    : 'https://stratavax-capability-assessment.vercel.app';

// ============================================================
// Delivery gate (client-safe)
// ============================================================
function deliveryEnabled() {
  if (typeof process === 'undefined') return false;
  return process.env.NEXT_PUBLIC_EMAIL_DELIVERY_ENABLED === 'true';
}

// ============================================================
// Shared HTML shell
// ============================================================
function shell({ heading, accent, bodyHtml, ctaLabel, ctaUrl, contactRole = 'supervisor' }) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin:0;padding:20px;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;color:#1a202c;">
      <div style="max-width:550px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 20px rgba(0,0,0,0.1);">
        <div style="background:linear-gradient(135deg,#0A1929 0%,#1E3A5F 100%);padding:32px 24px;text-align:center;">
          <div style="font-size:28px;font-weight:700;color:white;letter-spacing:2px;margin-bottom:8px;">STRATAVAX</div>
          <div style="color:rgba(255,255,255,0.8);font-size:14px;">Talent Assessment Platform</div>
        </div>
        <div style="padding:32px;">
          <div style="font-size:20px;font-weight:600;margin-bottom:16px;color:#0A1929;">${heading}</div>
          ${bodyHtml}
          <div style="text-align:center;margin:24px 0;">
            <a href="${ctaUrl}" style="display:inline-block;background:linear-gradient(135deg,#0A1929 0%,#1E3A5F 100%);color:white;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:500;">${ctaLabel}</a>
          </div>
          <p style="margin-top:24px;font-size:13px;color:#64748B;text-align:center;">If you have any questions, please contact your ${contactRole}.</p>
        </div>
        <div style="background:#F8FAFC;padding:20px;text-align:center;font-size:12px;color:#94A3B8;border-top:1px solid #E2E8F0;">
          <p style="margin:4px 0;">© 2026 Stratavax - Talent Assessment Platform</p>
          <p style="margin:4px 0;">This is an automated message, please do not reply.</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

function assessmentBlock(title, accent) {
  return `
    <div style="background:#F5F7FA;border-radius:12px;padding:20px;margin:24px 0;border-left:4px solid ${accent};">
      <div style="color:#1a202c;font-weight:500;">${title}</div>
    </div>
  `;
}

function formatDateTime(dateString) {
  if (!dateString) return '';
  try {
    return new Date(dateString).toLocaleString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    });
  } catch {
    return String(dateString);
  }
}

// ============================================================
// Internal sender — accepts optional toName
// ============================================================
async function postEmail({ to, toName, subject, html, text }) {
  const enabled = deliveryEnabled();

  if (!enabled) {
    if (typeof console !== 'undefined') {
      console.log(`[emailService] DRY RUN → would send "${subject}" to ${to}`);
    }
    return { success: true, dryRun: true };
  }

  try {
    const res = await fetch(`${SITE_URL}/api/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, toName, subject, html, text })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      return { success: false, error: data.error || `HTTP ${res.status}` };
    }
    return { success: true, ...data };
  } catch (error) {
    console.error('[emailService] send error:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================
// Internal — write a row to candidate_notifications
// Best-effort: never throws, never blocks the email.
// Looks up candidate_id by email (candidate_profiles.email → id).
// ============================================================
async function insertCandidateNotification({
  candidateEmail,
  candidateId,
  assessmentId = null,
  type,
  title,
  message,
  scheduledStart = null,
  scheduledEnd = null,
}) {
  try {
    if (typeof process === 'undefined') return;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) return;

    // Lazy import so this module stays safe to import from client bundles.
    const { createClient } = await import('@supabase/supabase-js');
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let cid = candidateId || null;
    if (!cid && candidateEmail) {
      const { data: profile } = await serviceClient
        .from('candidate_profiles')
        .select('id')
        .eq('email', candidateEmail)
        .maybeSingle();
      cid = profile?.id || null;
    }
    if (!cid) {
      console.warn('[emailService] insertCandidateNotification: no candidate_id for', candidateEmail);
      return;
    }

    const { error } = await serviceClient.from('candidate_notifications').insert({
      candidate_id: cid,
      assessment_id: assessmentId,
      type,
      title,
      message,
      scheduled_start: scheduledStart,
      scheduled_end: scheduledEnd,
    });

    if (error) {
      console.warn('[emailService] candidate_notifications insert error:', error.message);
    }
  } catch (err) {
    console.warn('[emailService] insertCandidateNotification threw:', err?.message || err);
  }
}

// ============================================================
// Internal — write a row to supervisor_notifications
// Best-effort: never throws, never blocks the email.
// Looks up supervisor_id by email (supervisor_profiles.email → id).
// Table shape: supervisor_id, user_id (candidate), assessment_id,
// result_id, message, status ('unread'|'read'), created_at, read_at.
// ============================================================
async function insertSupervisorNotification({
  supervisorEmail,
  supervisorId,
  userId = null,
  assessmentId = null,
  resultId = null,
  message,
}) {
  try {
    if (typeof process === 'undefined') return;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) return;

    const { createClient } = await import('@supabase/supabase-js');
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let sid = supervisorId || null;
    if (!sid && supervisorEmail) {
      const { data: profile } = await serviceClient
        .from('supervisor_profiles')
        .select('id')
        .eq('email', supervisorEmail)
        .maybeSingle();
      sid = profile?.id || null;
    }
    if (!sid) {
      console.warn('[emailService] insertSupervisorNotification: no supervisor_id for', supervisorEmail);
      return;
    }

    const { error } = await serviceClient.from('supervisor_notifications').insert({
      supervisor_id: sid,
      user_id: userId,
      assessment_id: assessmentId,
      result_id: resultId,
      message,
      status: 'unread',
    });

    if (error) {
      console.warn('[emailService] supervisor_notifications insert error:', error.message);
    }
  } catch (err) {
    console.warn('[emailService] insertSupervisorNotification threw:', err?.message || err);
  }
}

// ============================================================
// PUBLIC — sendScheduleNotification
// ============================================================
export async function sendScheduleNotification({
  candidateEmail,
  candidateName,
  assessmentTitle,
  scheduledStart,
  scheduledEnd,
  supervisorName
}) {
  if (!candidateEmail || !assessmentTitle) {
    return { success: false, error: 'candidateEmail and assessmentTitle are required' };
  }

  const startFormatted = formatDateTime(scheduledStart);
  const endFormatted = formatDateTime(scheduledEnd);
  const portalUrl = `${SITE_URL}/login`;

  const subject = `📋 Assessment Scheduled: ${assessmentTitle}`;
  const greeting = `Hello, <span style="color:#1E3A5F;">${candidateName || 'Candidate'}</span>`;
  const intro = supervisorName
    ? `Your supervisor <strong>${supervisorName}</strong> has scheduled an assessment for you.`
    : `An assessment has been scheduled for you.`;

  const body = `
    <p>${greeting},</p>
    <p>${intro}</p>
    ${assessmentBlock(assessmentTitle, '#2196F3')}
    <div style="background:#E3F2FD;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #2196F3;">
      <div style="font-weight:600;color:#1565C0;margin-bottom:8px;">Schedule</div>
      <div style="font-size:14px;color:#0A1929;margin-bottom:4px;"><strong>Starts:</strong> ${startFormatted || 'To be confirmed'}</div>
      <div style="font-size:14px;color:#0A1929;"><strong>Ends:</strong> ${endFormatted || 'To be confirmed'}</div>
    </div>
    <div style="background:#FFF3E0;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #FF9800;">
      <div style="font-weight:600;color:#E65100;margin-bottom:8px;">Important</div>
      <ul style="margin:0;padding-left:20px;color:#E65100;font-size:13px;">
        <li>The assessment is only available during the scheduled window</li>
        <li>You can only take it once</li>
        <li>Find a quiet space with stable internet before you start</li>
      </ul>
    </div>
  `;

  const html = shell({
    heading: greeting,
    accent: '#2196F3',
    bodyHtml: body,
    ctaLabel: 'Go to Assessment Portal',
    ctaUrl: portalUrl,
    contactRole: 'supervisor'
  });

  const text = `STRATAVAX - Assessment Scheduled

Hello ${candidateName || 'Candidate'},

${intro}
${assessmentTitle}
Starts: ${startFormatted || 'To be confirmed'}
Ends: ${endFormatted || 'To be confirmed'}

Log in: ${portalUrl}

© 2026 Stratavax - Talent Assessment Platform
`;

  const result = await postEmail({ to: candidateEmail, toName: candidateName, subject, html, text });

  await insertCandidateNotification({
    candidateEmail,
    type: 'assessment_scheduled',
    title: 'Assessment scheduled',
    message: `${assessmentTitle}${startFormatted ? ` starts ${startFormatted}` : ''}${endFormatted ? ` and ends ${endFormatted}` : ''}.`,
    scheduledStart: scheduledStart || null,
    scheduledEnd: scheduledEnd || null,
  });

  return result;
}

// ============================================================
// PUBLIC — sendAssignmentNotification
// ============================================================
export async function sendAssignmentNotification({
  candidateEmail,
  candidateName,
  assessmentTitle,
  supervisorName
}) {
  if (!candidateEmail || !assessmentTitle) {
    return { success: false, error: 'candidateEmail and assessmentTitle are required' };
  }

  const portalUrl = `${SITE_URL}/login`;
  const subject = `📋 New Assessment Assigned: ${assessmentTitle}`;
  const greeting = `Hello, <span style="color:#1E3A5F;">${candidateName || 'Candidate'}</span>`;
  const intro = supervisorName
    ? `Your supervisor <strong>${supervisorName}</strong> has assigned you an assessment.`
    : `A new assessment has been assigned to you.`;

  const body = `
    <p>${greeting},</p>
    <p>${intro}</p>
    ${assessmentBlock(assessmentTitle, '#16A34A')}
    <div style="background:#E8F5E9;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #16A34A;">
      <div style="font-weight:600;color:#2E7D32;margin-bottom:8px;">Ready when you are</div>
      <p style="margin:0;font-size:14px;color:#1B5E20;">You can start this assessment whenever you're ready. It will remain available until your supervisor closes it.</p>
    </div>
    <div style="background:#FFF3E0;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #FF9800;">
      <div style="font-weight:600;color:#E65100;margin-bottom:8px;">Before you start</div>
      <ul style="margin:0;padding-left:20px;color:#E65100;font-size:13px;">
        <li>Find a quiet space with stable internet</li>
        <li>Set aside the full time required</li>
        <li>You can only take the assessment once</li>
      </ul>
    </div>
  `;

  const html = shell({
    heading: greeting,
    accent: '#16A34A',
    bodyHtml: body,
    ctaLabel: 'Go to Assessment Portal',
    ctaUrl: portalUrl,
    contactRole: 'supervisor'
  });

  const text = `STRATAVAX - New Assessment Assigned

Hello ${candidateName || 'Candidate'},

${intro}
${assessmentTitle}

Log in: ${portalUrl}

© 2026 Stratavax - Talent Assessment Platform
`;

  const result = await postEmail({ to: candidateEmail, toName: candidateName, subject, html, text });

  await insertCandidateNotification({
    candidateEmail,
    type: 'assessment_assigned',
    title: 'New assessment assigned',
    message: `${assessmentTitle} has been assigned to you.`,
  });

  return result;
}

// ============================================================
// PUBLIC — sendSupervisorAssignedToCandidateNotification
// ============================================================
export async function sendSupervisorAssignedToCandidateNotification({
  candidateEmail,
  candidateName,
  supervisorNames,
  primarySupervisorName
}) {
  if (!candidateEmail) {
    return { success: false, error: 'candidateEmail is required' };
  }
  if (!Array.isArray(supervisorNames) || supervisorNames.length === 0) {
    return { success: false, error: 'supervisorNames must be a non-empty array' };
  }

  const portalUrl = `${SITE_URL}/login`;
  const subject =
    supervisorNames.length === 1
      ? `👤 You've been assigned to ${supervisorNames[0]}`
      : `👤 You've been assigned to ${supervisorNames.length} supervisors`;

  const greeting = `Hello, <span style="color:#1E3A5F;">${candidateName || 'Candidate'}</span>`;

  const supervisorsHtml = supervisorNames
    .map(
      (name) =>
        `<li style="margin-bottom:4px;color:#0A1929;">${name}${
          primarySupervisorName && name === primarySupervisorName
            ? ' <span style="font-size:12px;color:#1565C0;">(primary)</span>'
            : ''
        }</li>`
    )
    .join('');

  const intro =
    supervisorNames.length === 1
      ? `You have been assigned to <strong>${supervisorNames[0]}</strong> on the Stratavax Talent Assessment Platform.`
      : `You have been assigned to the following supervisors on the Stratavax Talent Assessment Platform.`;

  const body = `
    <p>${greeting},</p>
    <p>${intro}</p>
    <div style="background:#F5F7FA;border-radius:12px;padding:20px;margin:24px 0;border-left:4px solid #1E3A5F;">
      <div style="font-weight:600;color:#0A1929;margin-bottom:8px;">
        ${supervisorNames.length === 1 ? 'Your supervisor' : 'Your supervisors'}
      </div>
      <ul style="margin:0;padding-left:20px;font-size:14px;">${supervisorsHtml}</ul>
    </div>
    <div style="background:#E3F2FD;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #2196F3;">
      <div style="font-weight:600;color:#1565C0;margin-bottom:8px;">What's next?</div>
      <p style="margin:0;font-size:14px;color:#0A1929;">
        Your supervisor will be in touch about assessments and next steps.
        Log in to the portal any time to view your profile and any assessments assigned to you.
      </p>
    </div>
  `;

  const html = shell({
    heading: greeting,
    accent: '#1E3A5F',
    bodyHtml: body,
    ctaLabel: 'Go to Portal',
    ctaUrl: portalUrl,
    contactRole: 'supervisor'
  });

  const text = `STRATAVAX - Supervisor Assignment

Hello ${candidateName || 'Candidate'},

${
  supervisorNames.length === 1
    ? `You have been assigned to ${supervisorNames[0]}.`
    : `You have been assigned to the following supervisors:\n- ${supervisorNames.join('\n- ')}`
}
${primarySupervisorName ? `\nPrimary supervisor: ${primarySupervisorName}` : ''}

Your supervisor will be in touch about assessments and next steps.
Log in: ${portalUrl}

© 2026 Stratavax - Talent Assessment Platform
`;

  const result = await postEmail({ to: candidateEmail, toName: candidateName, subject, html, text });

  await insertCandidateNotification({
    candidateEmail,
    type: 'supervisor_assigned',
    title: 'Supervisor assigned',
    message:
      supervisorNames.length === 1
        ? `You have been assigned to ${supervisorNames[0]}.`
        : `You have been assigned to ${supervisorNames.length} supervisors.`,
  });

  return result;
}

// ============================================================
// PUBLIC — sendCandidateAssignedToSupervisorNotification
// (goes to the supervisor; now also writes supervisor_notifications)
// ============================================================
export async function sendCandidateAssignedToSupervisorNotification({
  supervisorEmail,
  supervisorName,
  candidateName,
  candidateEmail,
  candidatePhone,
  isPrimary
}) {
  if (!supervisorEmail) {
    return { success: false, error: 'supervisorEmail is required' };
  }
  if (!candidateName) {
    return { success: false, error: 'candidateName is required' };
  }

  const portalUrl = `${SITE_URL}/supervisor`;
  const subject = `👤 New candidate assigned: ${candidateName}`;
  const greeting = `Hello, <span style="color:#1E3A5F;">${supervisorName || 'Supervisor'}</span>`;

  const contactRows = [
    candidateEmail
      ? `<div style="font-size:14px;color:#0A1929;margin-bottom:4px;"><strong>Email:</strong> ${candidateEmail}</div>`
      : '',
    candidatePhone
      ? `<div style="font-size:14px;color:#0A1929;"><strong>Phone:</strong> ${candidatePhone}</div>`
      : ''
  ].join('');

  const body = `
    <p>${greeting},</p>
    <p>
      <strong>${candidateName}</strong> has been assigned to you${
        isPrimary ? ' as your primary candidate' : ''
      } on the Stratavax Talent Assessment Platform.
    </p>
    <div style="background:#F5F7FA;border-radius:12px;padding:20px;margin:24px 0;border-left:4px solid #1E3A5F;">
      <div style="font-weight:600;color:#0A1929;margin-bottom:8px;">Candidate</div>
      <div style="font-size:14px;color:#0A1929;margin-bottom:4px;"><strong>Name:</strong> ${candidateName}</div>
      ${contactRows}
    </div>
    <div style="background:#E8F5E9;border-radius:10px;padding:16px;margin:24px 0;border-left:4px solid #16A34A;">
      <div style="font-weight:600;color:#2E7D32;margin-bottom:8px;">What's next?</div>
      <p style="margin:0;font-size:14px;color:#1B5E20;">
        Log in to your supervisor dashboard to view the candidate's profile, assign assessments, and track progress.
      </p>
    </div>
  `;

  const html = shell({
    heading: greeting,
    accent: '#1E3A5F',
    bodyHtml: body,
    ctaLabel: 'Go to Supervisor Dashboard',
    ctaUrl: portalUrl,
    contactRole: 'admin'
  });

  const text = `STRATAVAX - New Candidate Assigned

Hello ${supervisorName || 'Supervisor'},

${candidateName} has been assigned to you${isPrimary ? ' as your primary candidate' : ''}.
${candidateEmail ? `\nEmail: ${candidateEmail}` : ''}${candidatePhone ? `\nPhone: ${candidatePhone}` : ''}

Log in to your supervisor dashboard to view the candidate's profile, assign assessments, and track progress.
${portalUrl}

© 2026 Stratavax - Talent Assessment Platform
`;

  const result = await postEmail({ to: supervisorEmail, toName: supervisorName, subject, html, text });

  await insertSupervisorNotification({
    supervisorEmail,
    message: `${candidateName} has been assigned to you${isPrimary ? ' as your primary candidate' : ''}.`,
  });

  return result;
}
