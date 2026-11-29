// pages/supervisor/manage-candidate/[userId]/index.js
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AppLayout from '../../../../components/AppLayout';
import { supabase } from '../../../../supabase/client';
import ResetAssessmentButton from '../../../../components/ResetAssessmentButton';

// (Keep your helper functions: formatDate, getStatusColor, getScoreColor)

export default function CandidateReports() {
  const router = useRouter();
  const { userId } = router.query;

  const [loading, setLoading] = useState(true);
  const [candidate, setCandidate] = useState(null);
  const [reports, setReports] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState(null);
  const [assignedSupervisors, setAssignedSupervisors] = useState([]);
  const [unblockingId, setUnblockingId] = useState(null);

  // (Keep loadData, handleUnblock, handleOpenReport exactly as they are)

  if (loading) return <AppLayout><div style={styles.loadingContainer}><div style={styles.spinner} /><p>Loading...</p></div></AppLayout>;
  if (error) return <AppLayout><div style={styles.errorContainer}><h2>Error</h2><p>{error}</p><button onClick={loadData} style={styles.errorButton}>Retry</button></div></AppLayout>;
  if (!candidate) return <AppLayout><div style={styles.errorContainer}><h2>Not Found</h2></div></AppLayout>;

  const pendingAssignments = assignments.filter(a => a.status === 'blocked');
  const activeAssignments = assignments.filter(a => a.status === 'unblocked');

  return (
    <AppLayout>
      <div style={{ padding: "24px", maxWidth: "1200px", margin: "0 auto" }}>
        
        {/* Replaced floating back button with a simple refresh action */}
        <div style={styles.header}>
          <button onClick={loadData} style={styles.refreshButton}>🔄 Refresh Data</button>
        </div>

        <div style={styles.candidateCard}>
          <div style={styles.candidateHeader}>
            <div style={styles.candidateAvatar}>
              {candidate.full_name?.charAt(0) || 'C'}
            </div>
            <div style={styles.candidateInfo}>
              <h1 style={styles.candidateName}>{candidate.full_name || 'Unknown'}</h1>
              <p style={styles.candidateEmail}>{candidate.email || 'No email'}</p>
              <div style={styles.candidateDetails}>
                <span style={styles.detailTag}>🏫 {candidate.university || 'Not Specified'}</span>
                <span style={styles.detailTag}>📚 {candidate.programme || 'Not Specified'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* (Keep your Pending Assignments, Active Assignments, and Assessment Reports sections exactly as they are) */}
        
      </div>
    </AppLayout>
  );
}

const styles = {
  // ... your existing styles ...
  header: { display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }, // Flex-end so refresh is on the right
  refreshButton: { padding: '8px 16px', background: '#e2e8f0', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', color: '#475569' },
  // ... rest of your styles ...
};
