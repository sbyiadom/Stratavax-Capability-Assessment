// pages/supervisor/manage-candidate/index.js
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AppLayout from '../../../components/AppLayout';
import { supabase } from '../../../supabase/client';

export default function ManageCandidateIndex() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentSupervisor, setCurrentSupervisor] = useState(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailCandidate, setEmailCandidate] = useState(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  // (Keep loadCandidates, handleSendEmail, handleView, handleDelete, getStatus, filteredCandidates)

  if (loading) return <AppLayout><div style={styles.loadingContainer}><div style={styles.spinner} /><p>Loading candidates...</p></div></AppLayout>;
  if (error) return <AppLayout><div style={styles.errorContainer}><h2>Error</h2><p>{error}</p><button onClick={loadCandidates} style={styles.retryButton}>Retry</button></div></AppLayout>;

  return (
    <AppLayout>
      <div style={{ padding: "24px", maxWidth: "1400px", margin: "0 auto" }}>
        
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Manage Candidates</h1>
            <p style={styles.subtitle}>
              {candidates.length} candidate{candidates.length !== 1 ? 's' : ''} assigned to you
            </p>
          </div>
          <button onClick={() => router.push('/supervisor/add-candidate')} style={styles.addButton}>
            + Add New Candidate
          </button>
        </div>

        <div style={styles.searchBar}>
          <input type="text" placeholder="Search by name, email, university, or program..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} style={styles.searchInput} />
          {searchTerm && <button onClick={() => setSearchTerm('')} style={styles.clearButton}>✕</button>}
          <span style={styles.searchCount}>{filteredCandidates.length} of {candidates.length}</span>
        </div>

        {filteredCandidates.length === 0 ? (
          <div style={styles.emptyState}>
             {/* ... your empty state ... */}
          </div>
        ) : (
          <div style={styles.tableContainer}>
            {/* Added overflowX: 'auto' to enable horizontal scroll on mobile */}
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.tableHeadRow}>
                    {/* ... your table headers ... */}
                  </tr>
                </thead>
                <tbody>
                  {filteredCandidates.map((candidate) => {
                    const status = getStatus(candidate);
                    return (
                      <tr key={candidate.id} style={styles.tableRow}>
                        {/* ... your table rows ... */}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* (Keep your email modal here) */}
      </div>
      <style jsx>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </AppLayout>
  );
}

const styles = {
  // ... your styles ...
  // Update tableContainer to not have padding that pushes the table
  tableContainer: { background: 'white', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', border: '1px solid #e2e8f0', overflow: 'hidden' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px', minWidth: '1150px' }, // Ensure table has a minWidth so it scrolls
  // ... rest of your styles ...
};
