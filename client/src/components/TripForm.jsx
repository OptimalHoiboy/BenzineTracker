
import React, { useState, useEffect } from 'react';

const LAST_CAR_KEY = '***';

export default function TripForm({ cars, onSaved, lastCar }) {
  const [personId, setPersonId] = useState(1);
  const [carId, setCarId] = useState(lastCar || Number(localStorage.getItem(LAST_CAR_KEY)) || cars[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [km, setKm] = useState('');
  const [override, setOverride] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => { if (carId) localStorage.setItem(LAST_CAR_KEY, String(carId)); }, [carId]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          person_id: Number(personId),
          car_id: Number(carId),
          date,
          km: Number(km),
          l_100km_override: override === '' ? null : Number(override),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || res.status);
      const data = await res.json();
      setMsg(`Rit opgeslagen — saldo nu ${data.saldo_liters.toFixed(2)} L`);
      setKm(''); setOverride('');
      onSaved?.(data);
    } catch (err) {
      setMsg(err.message);
    } finally { setBusy(false); }
  };

  return (
    <form className="entry" onSubmit={submit}>
      <label>Rit
        <select value={personId} onChange={(e) => setPersonId(e.target.value)}>
          <option value={1}>Kai</option>
          <option value={2}>Zusje</option>
        </select>
      </label>
      <label>Auto
        <select value={carId} onChange={(e) => setCarId(e.target.value)}>
          {cars.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.avg_l_100km} L/100km)</option>)}
        </select>
      </label>
      <label>Datum
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      <label>KM
        <input type="number" min="0" step="0.1" value={km} onChange={(e) => setKm(e.target.value)} placeholder="bijv. 100" required />
      </label>
      <label>Verbruik (optioneel)
        <input type="number" min="0" step="0.1" value={override} onChange={(e) => setOverride(e.target.value)} placeholder="auto gem." />
      </label>
      <button disabled={busy || !km}>{busy ? 'Bezig…' : 'Opslaan'}</button>
      {msg && <div className={msg.includes('saldo') ? 'ok' : 'error'}>{msg}</div>}
    </form>
  );
}
