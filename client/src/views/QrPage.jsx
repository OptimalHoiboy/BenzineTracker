
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

export default function QrPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [form, setForm] = useState({ car_id: '', date: new Date().toISOString().slice(0, 10), km: '', liters: '' });
  const [msg, setMsg] = useState(null);

  const load = async () => {
    try {
      const res = await fetch(`/api/qr/${token}`);
      if (!res.ok) throw new Error((await res.json()).error || res.status);
      setData(await res.json());
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, [token]);

  if (err) return <div className="center"><p className="error">{err}</p></div>;
  if (!data) return <div className="center">Laden…</div>;

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      const body = form.km !== ''
        ? { car_id: Number(form.car_id), date: form.date, km: Number(form.km) }
        : { car_id: Number(form.car_id), date: form.date, liters: Number(form.liters) };
      const path = form.km !== '' ? 'trips' : 'fillings';
      const res = await fetch(`/api/qr/${token}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json()).error || res.status);
      const d = await res.json();
      setMsg(`Opgeslagen — saldo nu ${d.saldo_liters.toFixed(2)} L`);
      setForm({ ...form, km: '', liters: '' });
      load();
    } catch (e) { setMsg(e.message); }
  };

  return (
    <div className="app">
      <header className="top"><h1>BenzineTracker — {data.person_name}</h1></header>
      <div className="cards">
        <div className="card">
          <h3>Saldo</h3>
          <div className={`saldo ${data.saldo_liters < 0 ? 'neg' : 'pos'}`}>
            {data.saldo_liters >= 0 ? '+' : ''}{data.saldo_liters.toFixed(2)} L
          </div>
        </div>
      </div>
      <form className="entry" onSubmit={submit}>
        <label>Auto
          <select value={form.car_id} onChange={(e) => setForm({ ...form, car_id: e.target.value })} required>
            <option value="">—</option>
            {data.cars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Datum
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
        </label>
        <label>KM (rit)
          <input type="number" min="0" step="0.1" value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} placeholder="rit" />
        </label>
        <label>Liters (tank)
          <input type="number" min="0" step="0.1" value={form.liters} onChange={(e) => setForm({ ...form, liters: e.target.value })} placeholder="tank" />
        </label>
        <button>Opslaan</button>
        {msg && <div className={msg.includes('saldo') ? 'ok' : 'error'}>{msg}</div>}
      </form>
      <div className="card">
        <h3>Laatste ritten</h3>
        <table>
          <thead><tr><th>Datum</th><th>Auto</th><th>KM</th></tr></thead>
          <tbody>
            {data.trips_recent.map((t) => (
              <tr key={t.id}><td>{t.date.slice(0, 10)}</td><td>{t.car_name}</td><td>{t.km}</td></tr>
            ))}
            {data.trips_recent.length === 0 && <tr><td colSpan="3" style={{ color: 'var(--muted)' }}>Nog geen ritten.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
