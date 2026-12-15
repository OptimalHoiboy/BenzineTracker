
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Admin() {
  const [me, setMe] = useState(null);
  const [persons, setPersons] = useState([]);
  const [audit, setAudit] = useState([]);
  const [err, setErr] = useState(null);

  const load = async () => {
    try {
      const [m, p, a] = await Promise.all([
        api.get('/api/me'),
        api.get('/api/persons'),
        api.get('/api/admin/audit?limit=50'),
      ]);
      setMe(m); setPersons(p); setAudit(a);
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, []);

  if (err) return <div className="error">{err}</div>;
  if (!me) return <div className="center">Laden…</div>;
  if (!me.person.is_admin) return <div className="center">Alleen voor admins.</div>;

  const toggleAdmin = async (p) => {
    try { await api.patch(`/api/persons/${p.id}`, { is_admin: !p.is_admin }); load(); }
    catch (e) { setErr(e.message); }
  };

  const regenToken = async (p) => {
    try {
      const res = await api.post(`/api/admin/persons/${p.id}/token`);
      alert(`Nieuwe QR-link voor ${p.name}:\n${location.origin}${res.qr_url}`);
      load();
    } catch (e) { setErr(e.message); }
  };

  return (
    <div>
      <div className="card">
        <h3>Gebruikers</h3>
        <table>
          <thead><tr><th>Naam</th><th>Admin</th><th>Acties</th></tr></thead>
          <tbody>
            {persons.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.is_admin ? '✓' : '—'}</td>
                <td>
                  <button className="secondary" onClick={() => toggleAdmin(p)} style={{ marginRight: '.5rem' }}>
                    {p.is_admin ? 'Maken' : 'Admin'}
                  </button>
                  <button className="secondary" onClick={() => regenToken(p)}>QR regenereren</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: '0.75rem' }}>
        <h3>Audit log</h3>
        <table>
          <thead><tr><th>Tijd</th><th>Actor</th><th>Actie</th><th>Detail</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.at.replace('T', ' ').slice(0, 19)}</td>
                <td>{a.actor}</td>
                <td>{a.action}</td>
                <td style={{ maxWidth: '20rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: '0.75rem' }}>
        <a href="/api/admin/export?format=csv"><button className="secondary">Export CSV</button></a>{' '}
        <a href="/api/admin/export?format=json"><button className="secondary">Export JSON</button></a>
      </div>
    </div>
  );
}
