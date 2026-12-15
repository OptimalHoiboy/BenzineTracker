// Tiny API helper. All requests go through the Vite dev proxy (/api -> localhost:3000).

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Geen verbinding met de server. Is de backend draaiend op poort 3000?');
  }
  if (res.status === 401) {
    // Not logged in -> backend handles login redirect.
    window.location.href = '/api/auth/login';
    throw new ApiError(401, 'Niet ingelogd...');
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `Fout ${res.status}`;
    throw new ApiError(res.status, msg);
  }
  return data;
}

export const api = {
  get: (p) => request(p),
  post: (p, body) => request(p, { method: 'POST', body }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  del: (p) => request(p, { method: 'DELETE' }),
};

// ---- helpers shared across views -------------------------------------------

export function personColor(id) {
  const palette = ['#0f766e', '#b45309', '#7c3aed', '#be123c', '#1d4ed8', '#15803d'];
  let h = 0;
  const s = String(id);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

export function litersForTrip(trip, cars) {
  const car = cars.find((c) => c.id === trip.car_id);
  const cons = trip.l_100km_override != null ? trip.l_100km_override : (car ? car.avg_l_100km : 0);
  return (trip.km / 100) * cons;
}

export function saldoForPerson(personId, trips, fillings, cars) {
  let saldo = 0;
  for (const f of fillings) if (f.person_id === personId) saldo += Number(f.liters) || 0;
  for (const t of trips) if (t.person_id === personId) saldo -= litersForTrip(t, cars);
  return saldo;
}

export function fmt(n, digits = 1) {
  return (Math.round(n * 10 ** digits) / 10 ** digits).toLocaleString('nl-NL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function nlDate(dateStr) {
  // 'YYYY-MM-DD' -> 'ma 9 dec'
  const days = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const months = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${days[dt.getDay()]} ${d} ${months[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`;
}