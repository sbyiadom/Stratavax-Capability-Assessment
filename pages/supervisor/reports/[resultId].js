// pages/supervisor/reports/[resultId].js - COMPLETE
// Phase 9: Added "Email Report to Candidate" button.
// UX polish: replaced native alert()/confirm() with custom modal + toast;
// added Print Report button next to Email CTA.

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../../supabase/client';
import NationalServiceReport from '../../../components/reports/NationalServiceReport';
import StratavaxReport from '../../../components/reports/StratavaxReport';
import AppLayout from '../../../components/AppLayout';
import { resolveRiskLevel } from '../../../utils/resolveRiskLevel';
import {
  calculateResultScore,
  calculateRecommendation,
  toNumber,
} from '../../../utils/scoring';

const NATIONAL_SERVICE_ASSESSMENT_ID = 'bdb9d46e-9fac-4d00-8478-1f649e7ac600';

function safeNumber(value, fallback = 0) {
  return toNumber(value, fallback);
}

function getReportDataObject(rawReportData) {
  if (!rawReportData) return {};
  if (typeof rawReportData === 'object') return rawReportData;
  if (typeof rawReportData === 'string') {
    try {
      const parsed = JSON.parse(rawReportData);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
  }
  return {};
}

function extractBehavioralMatrix(reportData) {
  if (!reportData) return null;
  const proctoring = reportData.proctoring || reportData.behavioral || {};
  if (Object.keys(proctoring).length === 0) return null;
  return {
    totalTime: proctoring.totalTime || '00:00:00',
    avgTimePerQuestion: proctoring.avgTimePerQuestion || 0,
    answerChanges: proctoring.answerChanges || 0,
    tabSwitches: proctoring.tabSwitches || 0,
    violations: proctoring.totalViolations || 0,
    copyPasteAttempts: proctoring.copyPasteAttempts || 0,
    rightClickAttempts: proctoring.rightClickAttempts || 0,
    riskLevel: proctoring.riskLevel || 'Low Risk',
    riskScore: proctoring.riskScore || 0,
    riskFactors: proctoring.riskFactors || [],
    externalUrlsVisited: proctoring.externalUrlsVisited || 0,
    flags: {
      violations: proctoring.totalViolations || 0,
      tabSwitches: proctoring.tabSwitches || 0,
      answerChanges: proctoring.answerChanges || 0
    }
  };
}

function isValidUUID(uuid) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
}

function ensureArray(value) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === false) return [];
  return [value];
}

export default function SupervisorReportView() {
  const router = useRouter();
  const { resultId, returnTo } = router.query;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [isNationalService, setIsNationalService] = useState(false);
  const [behavioralMatrix, setBehavioralMatrix] = useState(null);

  // Email State
  const [sharing, setSharing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Toast state
  const [toast, setToast] = useState(null); // { type: 'success' | 'error' | 'info', message: string }

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    if (typeof window !== 'undefined') {
      window.clearTimeout(window.__reportToastTimer);
      window.__reportToastTimer = window.setTimeout(() => {
        setToast(null);
      }, 4000);
    }
  }, []);

  useEffect(() => {
    if (!router.isReady || !resultId) return;
    if (!isValidUUID(resultId)) {
      setError('Invalid report ID format.');
      setLoading(false);
      return;
    }
    fetchReport();
  }, [router.isReady, resultId]);

  const fetchReport = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      if (!token) {
        setError('Please sign in to view this report.');
        setLoading(false);
        return;
      }

      const response = await fetch(`/api/assessment-report/${resultId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        throw new Error('Invalid response from server');
      }

      if (!response.ok || !data.success) {
        throw new Error(data?.error || 'Failed to load report');
      }

      const result = data.result || {};
      const parsedResultReportData = getReportDataObject(result.report_data);
      let report = data.report || {};

      if (parsedResultReportData && Object.keys(parsedResultReportData).length > 0) {
        report = { ...parsedResultReportData, ...report, report_data: parsedResultReportData };
      }

      const assessmentId = result?.assessment_id || data?.assessment_id || '';
      const assessmentTitle = result?.assessments?.title || report?.assessmentName || data?.assessmentTitle || '';

      const isNS = assessmentId === NATIONAL_SERVICE_ASSESSMENT_ID ||
                   assessmentTitle === 'National Service Recruitment Assessment';

      const profile = result?.candidate_profiles || {};
      const candidateInfo = {
        fullName: profile?.full_name || result?.candidate_name || data?.candidateName || 'Candidate',
        email: profile?.email || '',
        university: profile?.university || 'Not Specified',
        programme: profile?.programme || 'Not Specified',
        assessmentDate: result?.completed_at ? new Date(result?.completed_at).toLocaleDateString() : 'N/A'
      };

      const categoryScores = ensureArray(result?.category_scores || report?.category_scores || report?.categoryScores);
      const strengths = ensureArray(result?.strengths || report?.strengths);
      const weaknesses = ensureArray(result?.weaknesses || report?.weaknesses);
      const recommendations = ensureArray(result?.recommendations || report?.recommendations);
      const riskFactors = ensureArray(result?.risk_factors || report?.riskFactors);

      const scoreInfo = calculateResultScore(result);
      const displayScore = scoreInfo.percentage;

      const recommendation = isNS
        ? calculateRecommendation(displayScore, { assessmentType: 'national_service' })
        : (result?.recommendation || report?.recommendation || calculateRecommendation(displayScore, {
            assessmentType: result?.assessment_type_code || report?.assessment_type_code || '',
          }));

      const matrix = extractBehavioralMatrix(parsedResultReportData || report);

      const reportObject = {
        ...report,
        reportType: isNS ? 'national_service' : 'stratavax',
        candidateName: candidateInfo.fullName,
        candidateInfo: candidateInfo,
        category_scores: categoryScores,
        categoryScores: categoryScores,
        overallScore: displayScore,
        percentage_score: displayScore,
        score: displayScore,
        recommendation: recommendation,
        status: result?.completed_at ? 'Completed' : (result?.status || 'Pending'),
        completed_at: result?.completed_at,
        created_at: result?.created_at,
        total_questions: result?.total_questions || 0,
        answered_questions: result?.answered_questions || 0,
        behavioralMatrix: matrix,
        proctoring: parsedResultReportData?.proctoring || null,
        strengths: strengths,
        weaknesses: weaknesses,
        recommendations: recommendations,
        riskFactors: riskFactors,
        classification: result?.classification || report?.classification || scoreInfo.classification || 'Standard Profile',
        riskLevel: resolveRiskLevel(result, report, parsedResultReportData?.proctoring),
        executiveSummary: report?.executiveSummary || '',
        supervisorImplication: report?.supervisorImplication || ''
      };

      const stratavaxResult = {
        ...result,
        candidate_profiles: {
          full_name: candidateInfo.fullName,
          email: candidateInfo.email,
          university: candidateInfo.university,
          programme: candidateInfo.programme
        },
        assessments: {
          title: assessmentTitle || 'Assessment'
        },
        percentage_score: displayScore,
        classification: reportObject.classification,
        riskLevel: reportObject.riskLevel,
        categoryScores: categoryScores,
        strengths: strengths,
        weaknesses: weaknesses,
        recommendations: recommendations,
        riskFactors: riskFactors,
        executiveSummary: reportObject.executiveSummary,
        supervisorImplication: reportObject.supervisorImplication,
        total_questions: reportObject.total_questions,
        answered_questions: reportObject.answered_questions,
        completed_at: result?.completed_at,
        candidateName: candidateInfo.fullName,
        behavioralMatrix: matrix,
        competencySummary: data.competencySummary || null
      };

      setReportData({
        report: reportObject,
        result: stratavaxResult,
        candidateName: candidateInfo.fullName,
        behavioralMatrix: matrix
      });
      setIsNationalService(isNS);
      setBehavioralMatrix(matrix);
      setLoading(false);

    } catch (err) {
      console.error('[Report View] Error:', err);
      setError(err.message || 'Failed to load report');
      setLoading(false);
    }
  };

  const handleEmailReportClick = () => {
    if (!reportData?.result) return;

    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;

    if (!candidateId || !assessmentId) {
      showToast('error', "Could not find candidate or assessment ID. Cannot share report.");
      return;
    }

    setShowConfirm(true);
  };

  const confirmEmailReport = async () => {
    setShowConfirm(false);
    if (!reportData?.result) return;

    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;

    if (!candidateId || !assessmentId) {
      showToast('error', "Could not find candidate or assessment ID. Cannot share report.");
      return;
    }

    setSharing(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch('/api/supervisor/share-report', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ candidateId, assessmentId })
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      showToast('success', 'Report emailed to candidate successfully!');
    } catch (err) {
      showToast('error', 'Failed to share report: ' + err.message);
    } finally {
      setSharing(false);
    }
  };

  const handleBack = () => {
    if (returnTo) {
      router.push(returnTo);
    } else {
      router.push('/supervisor/reports');
    }
  };

  const handleRetry = () => {
    fetchReport();
  };

  if (loading) {
    return (
      <AppLayout>
        <div style={styles.loadingContainer}>
          <div style={styles.loadingSpinner}></div>
          <p>Loading report...</p>
        </div>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout>
        <div style={styles.errorContainer}>
          <div style={styles.errorIcon}>⚠️</div>
          <h2>Error Loading Report</h2>
          <p style={styles.errorMessage}>{error}</p>
          <div style={styles.errorButtonGroup}>
            <button onClick={handleBack} style={styles.errorButton}>Go Back</button>
            <button onClick={handleRetry} style={styles.retryButton}>Retry</button>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (isNationalService && reportData?.report) {
    return (
      <AppLayout>
        <div style={styles.breadcrumb}>
          <button onClick={handleBack} style={styles.breadcrumbButton}>← Back to Reports</button>
          <span style={styles.breadcrumbSeparator}>|</span>
          <span style={styles.breadcrumbText}>National Service Report</span>

          <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', alignItems: 'center' }} className="no-print">
            <button onClick={() => window.print()} style={styles.secondaryButton}>
              🖨️ Print Report
            </button>
            <button
              onClick={handleEmailReportClick}
              disabled={sharing}
              style={sharing ? styles.disabledButton : styles.emailButton}
            >
              {sharing ? 'Sending...' : '✉️ Email Report to Candidate'}
            </button>
          </div>
        </div>
        <NationalServiceReport
          report={{ ...reportData.report, proctoring: reportData.report.proctoring, behavioralMatrix: behavioralMatrix }}
          onBack={handleBack}
          behavioralMatrix={behavioralMatrix}
          loadingBehavioral={false}
        />
        {renderModals()}
      </AppLayout>
    );
  }

  if (!isNationalService && reportData?.result) {
    return (
      <AppLayout>
        <div style={styles.breadcrumb}>
          <button onClick={handleBack} style={styles.breadcrumbButton}>← Back to Reports</button>
          <span style={styles.breadcrumbSeparator}>|</span>
          <span style={styles.breadcrumbText}>Assessment Report</span>

          <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', alignItems: 'center' }} className="no-print">
            <button onClick={() => window.print()} style={styles.secondaryButton}>
              🖨️ Print Report
            </button>
            <button
              onClick={handleEmailReportClick}
              disabled={sharing}
              style={sharing ? styles.disabledButton : styles.emailButton}
            >
              {sharing ? 'Sending...' : '✉️ Email Report to Candidate'}
            </button>
          </div>
        </div>
        <StratavaxReport
          result={reportData.result}
          candidate={reportData.result.candidate_profiles || null}
          assessment={reportData.result.assessments || null}
          onBack={handleBack}
          behavioralMatrix={behavioralMatrix}
        />
        {renderModals()}
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div style={styles.fallbackContainer}>
        <button onClick={handleBack} style={styles.backButton}>← Back to Reports</button>
        <div style={styles.fallbackContent}>
          <h2>Report Not Available</h2>
          <p>Unable to determine the report type.</p>
        </div>
      </div>
    </AppLayout>
  );

  // ---- local renderer for modal + toast ----
  function renderModals() {
    return (
      <>
        {showConfirm && (
          <div style={styles.modalOverlay} onClick={() => setShowConfirm(false)} className="no-print">
            <div style={styles.modalCard} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3 style={styles.modalTitle}>Email Report to Candidate</h3>
              <p style={styles.modalBody}>
                Send this report to <strong>{reportData?.result?.candidate_profiles?.email || 'the candidate'}</strong>?
              </p>
              <div style={styles.modalActions}>
                <button onClick={() => setShowConfirm(false)} style={styles.modalCancel}>Cancel</button>
                <button onClick={confirmEmailReport} style={styles.modalConfirm}>Send Report</button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div style={{
            ...styles.toast,
            background: toast.type === 'success' ? '#dcfce7' : toast.type === 'error' ? '#fee2e2' : '#eff6ff',
            color: toast.type === 'success' ? '#166534' : toast.type === 'error' ? '#991b1b' : '#1e40af',
            borderColor: toast.type === 'success' ? '#bbf7d0' : toast.type === 'error' ? '#fecaca' : '#bfdbfe'
          }} className="no-print" role="status">
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} style={styles.toastClose}>×</button>
          </div>
        )}
      </>
    );
  }
}

const styles = {
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '400px',
    gap: '16px'
  },
  loadingSpinner: {
    width: '40px',
    height: '40px',
    border: '4px solid #e2e8f0',
    borderTop: '4px solid #1a237e',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  errorContainer: {
    maxWidth: '500px',
    margin: '40px auto',
    textAlign: 'center',
    padding: '40px',
    background: 'white',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
  },
  errorIcon: { fontSize: '48px', marginBottom: '16px' },
  errorMessage: { color: '#dc2626', marginBottom: '20px' },
  errorButtonGroup: { display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '16px' },
  errorButton: { padding: '10px 24px', background: '#1a237e', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '500' },
  retryButton: { padding: '10px 24px', background: '#e2e8f0', color: '#1a202c', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '500' },

  breadcrumb: { display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 24px', background: 'white', borderBottom: '1px solid #e2e8f0', maxWidth: '1200px', margin: '0 auto', flexWrap: 'wrap' },
  breadcrumbButton: { padding: '8px 16px', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px', color: '#1a237e', fontWeight: '500' },
  breadcrumbSeparator: { color: '#94a3b8' },
  breadcrumbText: { fontSize: '14px', color: '#475569' },

  secondaryButton: {
    padding: '8px 18px',
    background: 'white',
    color: '#1a237e',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600'
  },
  emailButton: {
    padding: '8px 20px',
    background: '#2563EB',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)'
  },
  disabledButton: {
    padding: '8px 20px',
    background: '#94a3b8',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'not-allowed',
    fontSize: '13px',
    fontWeight: '600',
  },

  fallbackContainer: { maxWidth: '1200px', margin: '0 auto', padding: '20px' },
  backButton: { padding: '8px 16px', background: 'transparent', border: '1px solid #e2e8f0', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', color: '#475569', marginBottom: '20px' },
  fallbackContent: { background: 'white', padding: '24px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },

  // Modal + Toast
  modalOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 2000, padding: '20px',
  },
  modalCard: {
    background: 'white', borderRadius: '12px', padding: '24px',
    maxWidth: '420px', width: '100%',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
  },
  modalTitle: { margin: '0 0 8px', fontSize: '17px', fontWeight: 700, color: '#0b2a4e' },
  modalBody: { margin: '0 0 18px', fontSize: '14px', color: '#475569', lineHeight: 1.6 },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '10px' },
  modalCancel: {
    padding: '8px 16px', background: 'white', color: '#475569',
    border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },
  modalConfirm: {
    padding: '8px 18px', background: '#2563EB', color: 'white',
    border: 'none', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },

  toast: {
    position: 'fixed', bottom: '24px', right: '24px',
    padding: '12px 16px', borderRadius: '10px',
    border: '1px solid', fontSize: '14px', fontWeight: 500,
    display: 'flex', alignItems: 'center', gap: '12px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.12)',
    zIndex: 2100, maxWidth: '420px',
  },
  toastClose: {
    background: 'transparent', border: 'none',
    cursor: 'pointer', fontSize: '18px', lineHeight: 1,
    color: 'inherit', opacity: 0.6, padding: '0 2px',
  },
};

if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`;
  document.head.appendChild(style);
}
