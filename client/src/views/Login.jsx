import React, { useEffect, useState } from 'react';

export default function Login() {
  const [persons, setPersons] = useState(null); // null = checking mode
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    fetch('/api/auth/dev/persons')
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p && Array.isArray(p)) setPersons(p);
        else window.location.href = '/api/auth/login'; // production: OIDC via Authentik
      })
      .catch(() => setErr('Geen verbinding met de server.'));
  }, []);

  const login = async (id) => {
    setBusy(id); setErr(null);
    try {
      const res = await fetch('/api/auth/dev/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ person_id: id }),
      });
      if (!res.ok) throw new Error((await res.json()).error || res.status);
      window.location.href = '/';
    } catch (e) { setErr(e.message); setBusy(null); }
  };

  if (err) return <div className="center"><p className="error">{err}</p></div>;
  if (persons === null) return <div className="center">Laden…</div>;

  return (
    <div className="center">
      <h1 style={{ color: 'var(--teal)' }}>⛽ BenzineTracker</h1>
      <p style={{ color: 'var(--muted)' }}>Wie ben je?</p>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        {persons.map((p) => (
          <button key={p.id} onClick={() => login(p.id)} disabled={busy !== null} style={{ padding: '0.75rem 1.5rem', fontSize: '1rem' }}>
            {busy === p.id ? 'Bezig…' : p.name}{p.is_admin ? ' (admin)' : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
