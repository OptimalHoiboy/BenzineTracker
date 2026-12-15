
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import SaldoCard from '../components/SaldoCard.jsx';
import TripForm from '../components/TripForm.jsx';

export default function Dashboard() {
  const [me, setMe] = useState(null);
  const [trips, setTrips] = useState([]);
  const [fillings, setFillings] = useState([]);
  const [err, setErr] = useState(null);

  const load = async () => {
    try {
      const [m, t, f] = await Promise.all([
        api.get('/api/me'),
        api.get('/api/trips?limit=50'),
        api.get('/api/fillings?limit=50'),
      ]);
      setMe(m); setTrips(t); setFillings(f);
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, []);

  if (err) return <div className="error">{err}</div>;
  if (!me) return <div className="center">Laden…</div>;

  const saldoByPerson = {};
  // compute per-person saldo client-side from trips+fillings (server gives ours in /api/me)
  return (
    <div>
      <div className="cards">
        <SaldoCard name={me.person.name} liters={me.saldo_liters} />
        {me.cars.map((c) => (
          <div className="card" key={c.id}>
            <h3>{c.name}</h3>
            <div style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>Gemiddeld {c.avg_l_100km} L/100km</div>
          </div>
        ))}
      </div>

      <TripForm cars={me.cars} onSaved={load} />

      <div className="card">
        <h3>Laatste ritten</h3>
        <table>
          <thead><tr><th>Datum</th><th>Persoon</th><th>Auto</th><th>KM</th><th>Verbruik</th></tr></thead>
          <tbody>
            {trips.map((t) => (
              <tr key={t.id}>
                <td>{t.date.slice(0, 10)}</td>
                <td>{t.person_name}</td>
                <td>{t.car_name}</td>
                <td>{t.km}</td>
                <td>{t.l_100km_override ? t.l_100km_override + ' (override)' : t.avg_l_100km}</td>
              </tr>
            ))}
            {trips.length === 0 && <tr><td colSpan="5" style={{ color: 'var(--muted)' }}>Nog geen ritten.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: '0.75rem' }}>
        <h3>Laatste tankbeurten</h3>
        <table>
          <thead><tr><th>Datum</th><th>Persoon</th><th>Auto</th><th>Liters</th></tr></thead>
          <tbody>
            {fillings.map((f) => (
              <tr key={f.id}>
                <td>{f.date.slice(0, 10)}</td>
                <td>{f.person_name}</td>
                <td>{f.car_name}</td>
                <td>{f.liters}</td>
              </tr>
            ))}
            {fillings.length === 0 && <tr><td colSpan="4" style={{ color: 'var(--muted)' }}>Nog geen tankbeurten.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
