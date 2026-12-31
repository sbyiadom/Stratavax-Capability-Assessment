// pages/candidate/results/[resultId].js
// 2026-12-31: Adds honest, non-verdict candidate-facing disclaimers.

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import AppLayout from "../../../components/AppLayout";
import { supabase } from "../../../supabase/client";
import StratavaxReport from "../../../components/reports/StratavaxReport";

export default function CandidateResultPage() {
  const router = useRouter();
  const { resultId } = router.query;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);

  useEffect(() => {
    if (!resultId) return;
    async function load() {
      try {
        setLoading(true);
        const { data: sess } = await supabase.auth.getSession();
        const token = sess?.session?.access_token;
        if (!token) { router.push("/login"); return; }

        const res = await fetch(`/api/assessment-report/${resultId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || "Failed to load report");
        setReportData(data);
      } catch (e) {
        setError(e.message || "Failed to load");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [resultId, router]);

  if (loading) return <AppLayout><div style={{ padding: "40px", textAlign: "center" }}>Loading your report...</div></AppLayout>;
  if (error) return <AppLayout><div style={{ padding: "40px", textAlign: "center", color: "red" }}>{error}</div></AppLayout>;
  if (!reportData) return null;

  const { result, report, candidate, competencySummary } = reportData;
  const candidateName = candidate?.full_name || "Candidate";

  return (
    <AppLayout>
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "24px 20px" }}>
        
        <div style={{ background: "#eff6ff", padding: "16px 20px", borderRadius: "10px", border: "1px solid #bfdbfe", marginBottom: "24px", fontSize: "14px", color: "#1e40af", lineHeight: 1.6 }}>
          <strong>About this report:</strong> This report shows where your answers sit compared with other people who took the same test. <strong>It describes one set of answers on one day. It is not a verdict on you.</strong> Higher means more questions were answered correctly than most of the comparison group.
        </div>

        <StratavaxReport
          result={{ ...result, competencySummary }}
          candidate={candidate}
          assessment={result.assessments || null}
        />

        <div style={{ marginTop: "32px", background: "#f8fafc", padding: "16px 20px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "13px", color: "#64748b", lineHeight: 1.6 }}>
          <strong>If a result does not feel like you, trust your own judgement.</strong> A short test describes you only in broad strokes, and you know yourself better than any test does. This is general information for your own reflection: not a diagnosis and not a prediction of how you will do in a job or a course.
        </div>
      </div>
    </AppLayout>
  );
}
