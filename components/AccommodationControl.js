// components/AccommodationControl.js
// Small self-contained control to set/clear accommodation (extra time) on a
// candidate_assessment. Calls /api/supervisor/accommodation.
// Drop into any supervisor candidate/assignment view.

import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabase/client';

export default function AccommodationControl({ candidateId, assessmentId, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [savedMinutes, setSavedMinutes] = useState(0);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!candidateId || !assessmentId) return;
    (async () => {
      try {
        setLoading(true);
        const { data: sess } = await supabase.auth.getSession();
        const token = sess?.session?.access_token;
        const res = await fetch(
          `/api/supervisor/accommodation?candidateId=${candidateId}&assessmentId=${assessmentId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        if (data.success && data.accommodation) {
          const m = Number(data.accommodation.time_extension_minutes) || 0;
          setMinutes(m);
          setSavedMinutes(m);
          setStatus(data.accommodation.status || null);
        }
      } catch (e) {
        setError(e.message || 'Failed to load accommodation');
      } finally {
        setLoading(false);
      }
    })();
  }, [candidateId, assessmentId]);

  const save = async (value) => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const res = await fetch('/api/supervisor/accommodation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId, assessmentId, timeExtensionMinutes: value }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');
      setSavedMinutes(value);
      setMinutes(value);
      setMessage(value > 0 ? `Accommodation set: +${value} minutes.` : 'Accommodation cleared.');
      if (onSaved) onSaved(value);
    } catch (e) {
      setError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div style={{ fontSize: '13px', color: '#64748b' }}>Loading accommodation…</div>;
  }

  const locked = status === 'in_progress';

  return (
    <div style={{
      background: 'white', border: '1px solid #e2e8f0', borderRadius: '10px',
      padding: '14px 18px', fontSize: '13px', color: '#1e293b',
    }}>
      <div style={{ fontWeight: 700, color: '#0b2a4e', marginBottom: '8px' }}>
        Accommodation (extra time)
      </div>
      <div style={{ color: '#64748b', marginBottom: '10px' }}>
        Current: <strong>{savedMinutes > 0 ? `+${savedMinutes} minutes` : 'None'}</strong>
        {locked && <span style={{ color: '#b45309', marginLeft: '8px' }}>· Locked while attempt is in progress</span>}
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="number"
          min="0"
          max="240"
          step="5"
          value={minutes}
          onChange={(e) => setMinutes(Math.max(0, Math.min(240, Number(e.target.value) || 0)))}
          disabled={saving || locked}
          style={{
            width: '90px', padding: '7px 10px', border: '1px solid #cbd5e1',
            borderRadius: '6px', fontSize: '13px',
          }}
        />
        <span style={{ color: '#64748b' }}>minutes extra</span>
        <button
          type="button"
          onClick={() => save(minutes)}
          disabled={saving || locked || minutes === savedMinutes}
          style={{
            padding: '7px 16px', background: saving || locked ? '#94a3b8' : '#2563EB',
            color: 'white', border: 'none', borderRadius: '6px', fontWeight: 600,
            cursor: saving || locked ? 'not-allowed' : 'pointer', fontSize: '13px',
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        {savedMinutes > 0 && (
          <button
            type="button"
            onClick={() => save(0)}
            disabled={saving || locked}
            style={{
              padding: '7px 14px', background: 'white', color: '#475569',
              border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: 600,
              cursor: saving || locked ? 'not-allowed' : 'pointer', fontSize: '13px',
            }}
          >
            Clear
          </button>
        )}
      </div>
      {message && <div style={{ marginTop: '8px', color: '#166534', fontSize: '12px' }}>{message}</div>}
      {error && <div style={{ marginTop: '8px', color: '#991b1b', fontSize: '12px' }}>{error}</div>}
    </div>
  );
}
