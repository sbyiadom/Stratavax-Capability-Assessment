// utils/retestReset.js
// Shared helper: perform a full candidate+assessment reset.
// Extracted from pages/api/supervisor/reset-assessment.js so the
// direct reset endpoint and the retest-approval flow use one code path.
// Caller is responsible for auth and for the retest_request row.

function nowIso() {
  return new Date().toISOString();
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function addSummary(summary, table, action, ok, message, count = null) {
  summary.push({ table, action, ok, message: message || "", count });
}

function isMissingTableOrColumnError(error) {
  const msg = error && (error.message || error.details || error.hint)
    ? String(error.message || error.details || error.hint)
    : "";
  const lower = msg.toLowerCase();
  return lower.includes("does not exist") || lower.includes("could not find") || lower.includes("schema cache");
}

async function fetchSessionIds(serviceClient, summary, userId, assessmentId) {
  try {
    const response = await serviceClient
      .from("assessment_sessions")
      .select("id")
      .eq("user_id", userId)
      .eq("assessment_id", assessmentId);

    if (response.error) {
      addSummary(summary, "assessment_sessions", "select", false, response.error.message || "Failed to fetch session IDs", null);
      return [];
    }

    const ids = safeArray(response.data).map((row) => row && row.id).filter(Boolean);
    addSummary(summary, "assessment_sessions", "select", true, "Fetched session IDs", ids.length);
    return ids;
  } catch (error) {
    addSummary(summary, "assessment_sessions", "select", false, error && error.message ? error.message : "Failed to fetch session IDs", null);
    return [];
  }
}

async function safeDelete(serviceClient, summary, tableName, filters, label, required = false) {
  try {
    let query = serviceClient.from(tableName).delete({ count: "exact" });

    for (let i = 0; i < filters.length; i += 1) {
      const filter = filters[i];
      if (!filter) continue;
      if (filter.op === "in") query = query.in(filter.column, filter.value);
      else query = query.eq(filter.column, filter.value);
    }

    const response = await query;

    if (response.error) {
      if (!required && isMissingTableOrColumnError(response.error)) {
        addSummary(summary, tableName, "delete", true, label + " (missing table/column skipped safely)", 0);
        return true;
      }

      addSummary(summary, tableName, "delete", false, label + ": " + (response.error.message || "Delete failed"), null);
      return false;
    }

    addSummary(summary, tableName, "delete", true, label, response.count === undefined ? null : response.count);
    return true;
  } catch (error) {
    if (!required && isMissingTableOrColumnError(error)) {
      addSummary(summary, tableName, "delete", true, label + " (missing table/column skipped safely)", 0);
      return true;
    }

    addSummary(summary, tableName, "delete", false, label + ": " + (error && error.message ? error.message : "Delete exception"), null);
    return false;
  }
}

async function updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, column, value) {
  try {
    const payload = {};
    payload[column] = value;

    const response = await serviceClient
      .from("candidate_assessments")
      .update(payload)
      .eq("user_id", userId)
      .eq("assessment_id", assessmentId);

    if (response.error) {
      if (isMissingTableOrColumnError(response.error)) {
        addSummary(summary, "candidate_assessments", "optional_update", true, "Optional field skipped: " + column, 0);
        return true;
      }

      addSummary(summary, "candidate_assessments", "optional_update", false, "Optional field failed: " + column + " - " + response.error.message, null);
      return false;
    }

    addSummary(summary, "candidate_assessments", "optional_update", true, "Optional field reset: " + column, null);
    return true;
  } catch (error) {
    if (isMissingTableOrColumnError(error)) {
      addSummary(summary, "candidate_assessments", "optional_update", true, "Optional field skipped: " + column, 0);
      return true;
    }

    addSummary(summary, "candidate_assessments", "optional_update", false, "Optional field exception: " + column + " - " + (error && error.message ? error.message : "Unknown"), null);
    return false;
  }
}

async function resetCandidateAssessmentRow(serviceClient, summary, userId, assessmentId) {
  const timestamp = nowIso();

  const requiredPayload = {
    status: "unblocked",
    session_id: null,
    result_id: null,
    completed_at: null,
    unblocked_at: timestamp,
    updated_at: timestamp,
    started_at: null,
    score: null
  };

  const updateResponse = await serviceClient
    .from("candidate_assessments")
    .update(requiredPayload)
    .eq("user_id", userId)
    .eq("assessment_id", assessmentId)
    .select("id,status,session_id,result_id,completed_at,unblocked_at,updated_at")
    .maybeSingle();

  if (!updateResponse.error && updateResponse.data && updateResponse.data.id) {
    addSummary(summary, "candidate_assessments", "update", true, "Assignment reset to unblocked", 1);
    return true;
  }

  if (updateResponse.error) {
    addSummary(summary, "candidate_assessments", "update", false, updateResponse.error.message || "Assignment reset update failed", null);
    return false;
  }

  const insertResponse = await serviceClient
    .from("candidate_assessments")
    .insert({
      user_id: userId,
      assessment_id: assessmentId,
      status: "unblocked",
      session_id: null,
      result_id: null,
      completed_at: null,
      unblocked_at: timestamp,
      created_at: timestamp,
      updated_at: timestamp
    })
    .select("id,status,session_id,result_id,completed_at,unblocked_at,updated_at")
    .maybeSingle();

  if (insertResponse.error) {
    addSummary(summary, "candidate_assessments", "insert", false, insertResponse.error.message || "Assignment insert failed", null);
    return false;
  }

  addSummary(summary, "candidate_assessments", "insert", true, "Assignment created as unblocked", 1);
  return true;
}

async function createAuditLog(serviceClient, summary, userId, assessmentId, performedBy, details) {
  try {
    const response = await serviceClient.from("assessment_audit_logs").insert({
      user_id: userId,
      assessment_id: assessmentId,
      action: "reset",
      performed_by: performedBy || "supervisor_or_admin",
      timestamp: nowIso(),
      details: details || "Assessment reset. Responses, results, sessions, progress, violations, behavioral metrics, timing, and personality scores cleared where available."
    });

    if (response.error) {
      if (isMissingTableOrColumnError(response.error)) {
        addSummary(summary, "assessment_audit_logs", "insert", true, "Audit table missing; skipped safely", 0);
        return true;
      }

      addSummary(summary, "assessment_audit_logs", "insert", false, response.error.message || "Audit insert failed", null);
      return false;
    }

    addSummary(summary, "assessment_audit_logs", "insert", true, "Audit log created", null);
    return true;
  } catch (error) {
    if (isMissingTableOrColumnError(error)) {
      addSummary(summary, "assessment_audit_logs", "insert", true, "Audit table missing; skipped safely", 0);
      return true;
    }

    addSummary(summary, "assessment_audit_logs", "insert", false, error && error.message ? error.message : "Audit insert exception", null);
    return false;
  }
}

/**
 * performAssessmentReset
 * Shared destructive reset. Returns { ok, summary, userId, assessmentId }.
 * Does NOT send email and does NOT write notifications — caller handles those.
 */
export async function performAssessmentReset(serviceClient, { userId, assessmentId, performedBy, auditDetails }) {
  const summary = [];
  const sessionIds = await fetchSessionIds(serviceClient, summary, userId, assessmentId);

  if (sessionIds.length > 0) {
    await safeDelete(serviceClient, summary, "answer_history", [{ column: "session_id", op: "in", value: sessionIds }], "Answer history cleared");
    await safeDelete(serviceClient, summary, "question_timing", [{ column: "session_id", op: "in", value: sessionIds }], "Question timing cleared");
    await safeDelete(serviceClient, summary, "candidate_personality_scores", [{ column: "session_id", op: "in", value: sessionIds }], "Candidate personality scores cleared");
    await safeDelete(serviceClient, summary, "assessment_results", [{ column: "session_id", op: "in", value: sessionIds }], "Assessment results cleared by session_id");
  }

  const responsesOk = await safeDelete(
    serviceClient, summary, "responses",
    [{ column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }],
    "Responses cleared", true
  );

  const resultsOk = await safeDelete(
    serviceClient, summary, "assessment_results",
    [{ column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }],
    "Assessment results cleared by user_id", true
  );

  await safeDelete(serviceClient, summary, "assessment_violations", [
    { column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }
  ], "Violations cleared");

  await safeDelete(serviceClient, summary, "assessment_progress", [
    { column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }
  ], "Progress cleared");

  await safeDelete(serviceClient, summary, "behavioral_metrics", [
    { column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }
  ], "Behavioral metrics cleared");

  await safeDelete(serviceClient, summary, "assessment_reports", [
    { column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }
  ], "Generated reports cleared");

  await safeDelete(serviceClient, summary, "assessment_classifications", [
    { column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }
  ], "Assessment classifications cleared");

  const sessionsOk = await safeDelete(
    serviceClient, summary, "assessment_sessions",
    [{ column: "user_id", value: userId }, { column: "assessment_id", value: assessmentId }],
    "Assessment sessions cleared", true
  );

  const assignmentOk = await resetCandidateAssessmentRow(serviceClient, summary, userId, assessmentId);

  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "time_extension_minutes", null);
  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "original_time_limit", null);
  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "extended_until", null);
  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "is_scheduled", false);
  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "scheduled_start", null);
  await updateOptionalCandidateField(serviceClient, summary, userId, assessmentId, "scheduled_end", null);

  await createAuditLog(serviceClient, summary, userId, assessmentId, performedBy, auditDetails);

  const ok = responsesOk && resultsOk && sessionsOk && assignmentOk;
  return { ok, summary, userId, assessmentId };
}

export default { performAssessmentReset };
