
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

const PERSON_COLORS = { 1: '#0f766e', 2: '#f59e0b' };

function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const startDow = (first.getDay() + 6) % 7; // Monday=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function CalendarView() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [trips, setTrips] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [cars, setCars] = useState([]);
  const [err, setErr] = useState(null);

  const load = async () => {
    try {
      const [t, r, c] = await Promise.all([
        api.get('/api/trips?limit=500'),
        api.get('/api/reservations'),
        api.get('/api/cars'),
      ]);
      setTrips(t); setReservations(r); setCars(c);
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, []);

  if (err) return <div className="error">{err}</div>;

  const cells = monthGrid(year, month);
  const iso = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const todayIso = new Date().toISOString().slice(0, 10);

  const tripsOn = (d) => trips.filter((t) => t.date.startsWith(iso(d)));
  const resOn = (d) => reservations.filter((r) => r.date_start.slice(0, 10) <= iso(d) && r.date_end.slice(0, 10) >= iso(d));

  const prev = () => { if (month === 0) { setMonth(11); setYear(year - 1); } else setMonth(month - 1); };
  const next = () => { if (month === 11) { setMonth(0); setYear(year + 1); } else setMonth(month + 1); };

  const monthName = new Date(year, month, 1).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <button className="secondary" onClick={prev}>←</button>
        <strong style={{ flex: 1, textAlign: 'center' }}>{monthName}</strong>
        <button className="secondary" onClick={next}>→</button>
      </div>
      <div className="cal-grid">
        {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => (
          <div key={d} style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--muted)', padding: '0.25rem' }}>{d}</div>
        ))}
        {cells.map((d, i) => (
          <div key={i} className={`cal-cell ${d && iso(d) === todayIso ? 'today' : ''}`}>
            {d && <>
              <div className="day">{d}</div>
              {tripsOn(d).slice(0, 3).map((t) => (
                <div key={t.id} title={`${t.person_name}: ${t.km} km`}>
                  <span className="dot" style={{ background: PERSON_COLORS[t.person_id] || '#64748b' }} />
                  {t.km} km
                </div>
              ))}
              {resOn(d).slice(0, 2).map((r) => (
                <div key={r.id} title={`Reservering ${r.person_name}`}>
                  <span className="dot" style={{ background: '#7c3aed' }} />
                  {r.car_name}
                </div>
              ))}
            </>}
          </div>
        ))}
      </div>
      <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.5rem' }}>
        <span className="dot" style={{ background: '#0f766e' }} /> Kai &nbsp;
        <span className="dot" style={{ background: '#f59e0b' }} /> Zusje &nbsp;
        <span className="dot" style={{ background: '#7c3aed' }} /> reservering
      </p>
    </div>
  );
}
