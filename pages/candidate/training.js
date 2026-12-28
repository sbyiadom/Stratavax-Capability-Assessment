// pages/candidate/training.js
// Candidate view of assigned training. Uses /api/candidate/training-assignments.
// Note: AppLayout renders the CandidateSidebar — do NOT render it again here.

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import AppLayout from '../../components/AppLayout';
import { supabase } from '../../supabase/client';

const STATUS_STYLE = {
  assigned: { label: 'Assigned', bg: '#eff8ff', color: '#175cd3' },
  in_progress: { label: 'In progress', bg: '#fff7ed', color: '#c2410c' },
  completed: { label: 'Completed', bg: '#ecfdf3', color: '#027a48' },
  cancelled: { label: 'Cancelled', bg: '#f2f4f7', color: '#667085' },
};

export default function CandidateTrainingPage() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processingId, setProcessingId] = useState(null);
  const [notesById, setNotesById] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) { router.push('/login'); return; }
      const res = await fetch('/api/candidate/training-assignments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to load training');
      setItems(data.assignments || []);
    } catch (e) {
      setError(e?.message || 'Failed to load training');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const action = async (id, act) => {
    setProcessingId(id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const res = await fetch('/api/candidate/training-assignments', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: act, notes: notesById[id] || null }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Action failed');
      await load();
    } catch (e) {
      setError(e?.message || 'Action failed');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <AppLayout>
      <main style={{ padding: '24px', maxWidth: '960px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#0b2a4e', marginBottom: '8px' }}>
          Training assignments
        </h1>
        <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '24px' }}>
          Training assigned by your supervisor to help close development areas identified from your assessments.
        </p>

        {loading && <div style={{ color: '#64748b' }}>Loading...</div>}

        {error && (
          <div style={{ background: '#fee2e2', color: '#991b1b', padding: '12px', borderRadius: '8px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        {!loading && items.length === 0 && (
          <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '32px', textAlign: 'center', color: '#64748b' }}>
            You have no training assignments at the moment.
          </div>
        )}

        {items.map((it) => {
          const st = STATUS_STYLE[it.status] || STATUS_STYLE.assigned;
          const isDone = it.status === 'completed';
          const isCancelled = it.status === 'cancelled';

          return (
            <div key={it.id} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>{it.title}</div>
                  {it.description && (
                    <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px', lineHeight: 1.5 }}>
                      {it.description}
                    </div>
                  )}
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '6px' }}>
                    {it.resource_type}
                    {it.due_date ? ` · due ${new Date(it.due_date).toLocaleDateString()}` : ''}
                    {it.assigned_by_email ? ` · assigned by ${it.assigned_by_email}` : ''}
                  </div>
                  {it.resource_url && (
                    <div style={{ marginTop: '8px' }}>
                      <a
                        href={it.resource_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#2563EB', fontSize: '13px', fontWeight: 600, textDecoration: 'none' }}
                      >
                        Open resource
                      </a>
                    </div>
                  )}
                </div>
                <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '10px', fontSize: '11px', fontWeight: 700, background: st.bg, color: st.color, whiteSpace: 'nowrap' }}>
                  {st.label}
                </span>
              </div>

              {!isDone && !isCancelled && (
                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                  {it.status === 'assigned' && (
                    <button
                      type="button"
                      onClick={() => action(it.id, 'start')}
                      disabled={processingId === it.id}
                      style={{ padding: '8px 16px', background: '#2563EB', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 600, fontSize: '13px', cursor: processingId === it.id ? 'not-allowed' : 'pointer' }}
                    >
                      {processingId === it.id ? 'Starting...' : 'Start'}
                    </button>
                  )}
                  {it.status === 'in_progress' && (
                    <>
                      <textarea
                        value={notesById[it.id] || ''}
                        onChange={(e) => setNotesById(prev => ({ ...prev, [it.id]: e.target.value }))}
                        placeholder="Optional notes on what you learned..."
                        rows={2}
                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', marginBottom: '8px', fontSize: '13px', fontFamily: 'inherit', boxSizing: 'border-box' }}
                      />
                      <button
                        type="button"
                        onClick={() => action(it.id, 'complete')}
                        disabled={processingId === it.id}
                        style={{ padding: '8px 16px', background: '#16a34a', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 600, fontSize: '13px', cursor: processingId === it.id ? 'not-allowed' : 'pointer' }}
                      >
                        {processingId === it.id ? 'Completing...' : 'Mark complete'}
                      </button>
                    </>
                  )}
                </div>
              )}

              {isDone && it.completion_notes && (
                <div style={{ marginTop: '10px', fontSize: '12px', color: '#475569', background: '#f8fafc', padding: '8px 10px', borderRadius: '6px' }}>
                  <strong>Your notes:</strong> {it.completion_notes}
                </div>
              )}
            </div>
          );
        })}
      </main>
    </AppLayout>
  );
}
