// components/TrainingAssignPanel.js
// Supervisor UI to assign training to a candidate. Posts to
// /api/supervisor/training-assignments. Also lists existing assignments
// for this candidate (with cancel).

import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../supabase/client';

const RESOURCE_TYPES = [
  { value: 'link', label: 'Link' },
  { value: 'course', label: 'Course' },
  { value: 'article', label: 'Article' },
  { value: 'video', label: 'Video' },
  { value: 'task', label: 'Task' },
  { value: 'other', label: 'Other' },
];

export default function TrainingAssignPanel({ candidateId, assessmentId, onChanged }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [resourceType, setResourceType] = useState('link');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    if (!candidateId) return;
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const res = await fetch(
        `/api/supervisor/training-assignments?candidateId=${candidateId}${assessmentId ? `&assessmentId=${assessmentId}` : ''}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (data.success) setItems(data.assignments || []);
    } catch (e) {
      setError(e?.message || 'Failed to load training');
    } finally {
      setLoading(false);
    }
  }, [candidateId, assessmentId]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!title.trim()) { setError('Title is required'); return; }
    setSaving(true); setError(null); setMessage(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const res = await fetch('/api/supervisor/training-assignments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId,
          assessmentId: assessmentId || null,
          title: title.trim(),
          description: description.trim() || null,
          resourceUrl: resourceUrl.trim() || null,
          resourceType,
          dueDate: dueDate || null,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to assign');
      setMessage('Training assigned.');
      setTitle(''); setDescription(''); setResourceUrl(''); setDueDate(''); setResourceType('link');
      setShowForm(false);
      await load();
      if (onChanged) onChanged();
    } catch (e) {
      setError(e?.message || 'Failed to assign');
    } finally {
      setSaving(false);
    }
  };

  const cancelItem = async (id) => {
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const res = await fetch('/api/supervisor/training-assignments', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'cancel' }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Cancel failed');
      await load();
      if (onChanged) onChanged();
    } catch (e) {
      setError(e?.message || 'Cancel failed');
    }
  };

  return (
    <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px 18px', fontSize: '13px', color: '#1e293b' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ fontWeight: 700, color: '#0b2a4e' }}>Training assignments</div>
        <button
          type="button"
          onClick={() => setShowForm(v => !v)}
          style={{ padding: '6px 12px', background: '#2563EB', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
        >
          {showForm ? 'Close' : '+ Assign training'}
        </button>
      </div>

      {showForm && (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', marginBottom: '12px', background: '#f8fafc' }}>
          <div style={{ marginBottom: '8px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} style={{ width: '100%', padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }} placeholder="e.g. Time Management Fundamentals" />
          </div>
          <div style={{ marginBottom: '8px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Description</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} style={{ width: '100%', padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box', fontFamily: 'inherit' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Resource URL</label>
              <input value={resourceUrl} onChange={e => setResourceUrl(e.target.value)} style={{ width: '100%', padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }} placeholder="https://..." />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Type</label>
              <select value={resourceType} onChange={e => setResourceType(e.target.value)} style={{ width: '100%', padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}>
                {RESOURCE_TYPES.map(rt => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
              </select>
            </div>
          </div>
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Due date (optional)</label>
            <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
          </div>
          <button type="button" onClick={submit} disabled={saving} style={{ padding: '8px 16px', background: saving ? '#94a3b8' : '#16a34a', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? 'Assigning...' : 'Assign training'}
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ color: '#64748b', fontSize: '12px' }}>Loading assignments...</div>
      ) : items.length === 0 ? (
        <div style={{ color: '#64748b', fontSize: '12px' }}>No training assigned yet.</div>
      ) : (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map(it => (
            <li key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: '#1e293b' }}>{it.title}</div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {it.resource_type} · {it.status}
                  {it.due_date ? ` · due ${new Date(it.due_date).toLocaleDateString()}` : ''}
                </div>
                {it.resource_url && (
                  <a href={it.resource_url} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#2563EB' }}>Open resource</a>
                )}
              </div>
              {it.status !== 'completed' && it.status !== 'cancelled' && (
                <button type="button" onClick={() => cancelItem(it.id)} style={{ padding: '5px 10px', background: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' }}>
                  Cancel
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {message && <div style={{ marginTop: '8px', color: '#166534', fontSize: '12px' }}>{message}</div>}
      {error && <div style={{ marginTop: '8px', color: '#991b1b', fontSize: '12px' }}>{error}</div>}
    </div>
  );
}
