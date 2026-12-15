
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

const COLORS = ['#0f766e', '#f59e0b'];

export default function Charts() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/api/trips?limit=1000'), api.get('/api/cars')])
      .then(([trips, cars]) => setData({ trips, cars }))
      .catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="error">{err}</div>;
  if (!data) return <div className="center">Laden…</div>;

  const { trips, cars } = data;
  // group by month
  const byMonth = {};
  for (const t of trips) {
    const m = t.date.slice(0, 7);
    if (!byMonth[m]) byMonth[m] = {};
    const carName = t.car_name;
    byMonth[m][carName] = (byMonth[m][carName] || 0) + t.km / 100 * (t.l_100km_override || t.avg_l_100km);
  }
  const months = Object.keys(byMonth).sort().slice(-6);
  const maxL = Math.max(1, ...months.flatMap((m) => Object.values(byMonth[m])));

  // split ratio this month
  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthTrips = trips.filter((t) => t.date.startsWith(thisMonth));
  const perPerson = {};
  for (const t of monthTrips) perPerson[t.person_name] = (perPerson[t.person_name] || 0) + t.km / 100 * (t.l_100km_override || t.avg_l_100km);
  const total = Object.values(perPerson).reduce((a, b) => a + b, 0) || 1;

  return (
    <div>
      <div className="card">
        <h3>Verbruik per auto per maand (liter)</h3>
        {months.length === 0 && <p style={{ color: 'var(--muted)' }}>Nog geen data.</p>}
        {months.map((m) => (
          <div key={m}>
            <div style={{ fontWeight: 600, margin: '0.5rem 0 0.25rem' }}>{m}</div>
            {cars.map((c, i) => {
              const l = byMonth[m]?.[c.name] || 0;
              return (
                <div className="bar-row" key={c.id}>
                  <span style={{ width: '9rem' }}>{c.name}</span>
                  <div className={`bar ${i === 1 ? 'alt' : ''}`} style={{ width: `${(l / maxL) * 60}%` }} />
                  <span>{l.toFixed(1)} L</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="card" style={{ marginTop: '0.75rem' }}>
        <h3>Verdeling {thisMonth}</h3>
        <div className="split-bar">
          {Object.entries(perPerson).map(([name, l], i) => (
            <div key={name} style={{ width: `${(l / total) * 100}%`, background: COLORS[i % 2] }}>
              {name} {((l / total) * 100).toFixed(0)}%
            </div>
          ))}
          {Object.keys(perPerson).length === 0 && <div style={{ width: '100%', background: '#e2e8f0', color: 'var(--muted)' }}>Geen ritten deze maand</div>}
        </div>
      </div>
    </div>
  );
}
