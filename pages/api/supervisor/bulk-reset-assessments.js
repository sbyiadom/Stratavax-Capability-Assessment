// pages/api/supervisor/bulk-reset-assessments.js
import { createClient } from "@supabase/supabase-js";

function nowIso() {
  return new Date().toISOString();
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function getServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase env vars missing");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function requireSupervisor(serviceClient, req) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return { ok: false, status: 401, error: "missing_token" };

  const token = authHeader.replace("Bearer ", "").trim();
  const { data, error } = await serviceClient.auth.getUser(token);

  if (error || !data?.user) return { ok: false, status: 401, error: "invalid_token" };

  const role = data.user.user_metadata?.role || data.user.app_metadata?.role;
  if (role !== "supervisor" && role !== "admin") return { ok: false, status: 403, error: "forbidden" };

  return { ok: true, user: data.user };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  try {
    const serviceClient = getServiceClient();
    const authCheck = await requireSupervisor(serviceClient, req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ success: false, error: authCheck.error });
    }

    const { candidateIds } = req.body || {};
    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      return res.status(400).json({ success: false, error: "candidateIds array is required" });
    }

    // 1. Run deletions in PARALLEL for maximum speed
    // (Delete all tables at once using .in() on candidateIds)
    const tables = [
      "answer_history",
      "question_timing",
      "candidate_personality_scores",
      "responses",
      "assessment_results",
      "assessment_violations",
      "assessment_progress",
      "behavioral_metrics",
      "assessment_reports",
      "assessment_classifications",
      "assessment_sessions",
      "candidate_assessments"
    ];

    const deletePromises = tables.map(table => 
      serviceClient.from(table).delete().in("user_id", candidateIds)
    );

    // 2. Execute all deletions at once
    const results = await Promise.all(deletePromises);
    
    // Check for any errors (excluding tables that don't exist)
    for (let i = 0; i < results.length; i++) {
      if (results[i].error) {
        const msg = results[i].error.message.toLowerCase();
        // Ignore missing table errors (some might be optional)
        if (!msg.includes("does not exist") && !msg.includes("could not find")) {
          console.warn(`[Bulk Reset] Warning on ${tables[i]}:`, results[i].error.message);
        }
      }
    }

    // 3. Reset candidate_assessments status to blocked for any remaining rows
    // (If the table was emptied above, this is a no-op, but safe to run)
    try {
      await serviceClient
        .from("candidate_assessments")
        .update({ status: "blocked", updated_at: nowIso() })
        .in("user_id", candidateIds);
    } catch (e) {
      // Silently ignore
    }

    return res.status(200).json({
      success: true,
      message: `Successfully reset ${candidateIds.length} candidate(s).`,
      clearedCount: candidateIds.length
    });

  } catch (error) {
    console.error("[Bulk Reset API] Error:", error);
    return res.status(500).json({ success: false, error: error.message || "Internal server error" });
  }
}
