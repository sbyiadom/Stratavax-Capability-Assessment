// pages/api/admin/analytics/kpis.js
// Phase 6: Recruitment KPIs for Admin Dashboard (with chart data).
// FIX: percentage_score may contain raw points (e.g. 480/500). We now
// normalize every score to 0-100 using total_score / max_score when available.

import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

async function checkAdminAccess(supabaseAdmin, userId, userMetadata) {
  let isAdmin = false;
  const { data: supervisorProfile } = await supabaseAdmin
    .from("supervisor_profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (supervisorProfile?.role === "admin" && supervisorProfile?.is_active !== false) isAdmin = true;
  if (!isAdmin && userMetadata?.role === "admin") isAdmin = true;
  return isAdmin;
}

function normalizeScore(result) {
  if (!result) return 0;
  const total = Number(result.total_score);
  const max = Number(result.max_score);
  const pct = Number(result.percentage_score);

  if (Number.isFinite(total) && Number.isFinite(max) && max > 0) {
    return Math.round((total / max) * 100);
  }
  if (Number.isFinite(pct)) {
    return Math.min(100, Math.max(0, Math.round(pct)));
  }
  return 0;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  try {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token) return res.status(401).json({ success: false, error: "Unauthorized" });

    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !userData?.user) return res.status(401).json({ success: false, error: "Invalid token" });

    const isAdmin = await checkAdminAccess(supabaseAdmin, userData.user.id, userData.user.user_metadata);
    if (!isAdmin) return res.status(403).json({ success: false, error: "Admin access required" });

    const [
      { count: totalCandidates },
      { count: totalAssessments },
      { data: results },
      { data: sharedLinks },
      { data: candidatesData }
    ] = await Promise.all([
      supabaseAdmin.from("candidate_profiles").select("*", { count: "exact", head: true }),
      supabaseAdmin.from("assessment_results").select("*", { count: "exact", head: true }),
      supabaseAdmin.from("assessment_results").select("percentage_score, total_score, max_score, recommendation, completed_at, assessment_id"),
      supabaseAdmin.from("shared_report_access").select("expires_at"),
      supabaseAdmin.from("candidate_profiles").select("created_at")
    ]);

    let totalScore = 0;
    let highestScore = 0;
    let lowestScore = null;
    let recommendedCount = 0;
    let maybeCount = 0;
    let rejectedCount = 0;

    const scoreDistribution = { "0-20": 0, "21-40": 0, "41-60": 0, "61-80": 0, "81-100": 0 };

    (results || []).forEach(r => {
      const score = normalizeScore(r);
      totalScore += score;
      if (score > highestScore) highestScore = score;
      if (lowestScore === null || score < lowestScore) lowestScore = score;

      if (score <= 20) scoreDistribution["0-20"]++;
      else if (score <= 40) scoreDistribution["21-40"]++;
      else if (score <= 60) scoreDistribution["41-60"]++;
      else if (score <= 80) scoreDistribution["61-80"]++;
      else scoreDistribution["81-100"]++;

      if (r.recommendation === "Highly Recommended" || r.recommendation === "Recommended") recommendedCount++;
      else if (r.recommendation === "Reserve Pool") maybeCount++;
      else rejectedCount++;
    });

    if (lowestScore === null) lowestScore = 0;

    const averageScore = results?.length > 0 ? (totalScore / results.length).toFixed(1) : 0;
    const recommendationRate = results?.length > 0 ? ((recommendedCount / results.length) * 100).toFixed(1) : 0;

    const chartData = Object.keys(scoreDistribution).map(key => ({ range: `${key}%`, count: scoreDistribution[key] }));

    const recommendationData = [
      { name: "Recommended", value: recommendedCount, color: "#16a34a" },
      { name: "Reserve", value: maybeCount, color: "#d97706" },
      { name: "Not Recommended", value: rejectedCount, color: "#dc2626" }
    ];

    const activeLinks = (sharedLinks || []).filter(link => new Date(link.expires_at) > new Date()).length;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const newCandidatesLast30Days = (candidatesData || []).filter(c => new Date(c.created_at) > thirtyDaysAgo).length;

    return res.status(200).json({
      success: true,
      kpis: {
        totalCandidates: totalCandidates || 0,
        newCandidatesLast30Days,
        totalAssessments: totalAssessments || 0,
        averageScore,
        highestScore,
        lowestScore,
        recommendationRate,
        activeSharedLinks: activeLinks,
        chartData,
        recommendationData,
      }
    });

  } catch (err) {
    console.error("[Analytics KPIs] Error:", err);
    return res.status(500).json({ success: false, error: "Internal server error" });
  }
}
