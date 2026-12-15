import React, { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { api } from './api.js';
import Dashboard from './views/Dashboard.jsx';
import CalendarView from './views/Calendar.jsx';
import Charts from './views/Charts.jsx';
import Admin from './views/Admin.jsx';
import QrPage from './views/QrPage.jsx';
import Login from './views/Login.jsx';

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = loading, null = unauth
  const [err, setErr] = useState(null);

  useEffect(() => {
    api.get('/api/me').then(setMe).catch((e) => {
      if (e.status === 401) setMe(null);
      else setErr(e.message);
    });
  }, []);

  return (
    <div className="app">
      <Routes>
        <Route path="/qr/:token" element={<QrPage />} />
        <Route
          path="*"
          element={
            me === undefined && !err ? (
              <div className="center"><p>Laden…</p></div>
            ) : me === null ? (
              <Login />
            ) : !me ? (
              <div className="center"><p>{err || 'Er ging iets mis bij het inloggen.'}</p></div>
            ) : (
              <>
                <header className="topbar">
                  <h1>⛽ BenzineTracker</h1>
                  <nav>
                    <NavLink to="/" end>Dashboard</NavLink>
                    <NavLink to="/kalender">Kalender</NavLink>
                    <NavLink to="/grafiek">Grafiek</NavLink>
                    {me.person?.is_admin && <NavLink to="/beheer">Beheer</NavLink>}
                  </nav>
                  <div className="who">{me.person?.name}</div>
                </header>
                <main>
                  <Routes>
                    <Route path="/" element={<Dashboard me={me} setMe={setMe} />} />
                    <Route path="/kalender" element={<CalendarView me={me} />} />
                    <Route path="/grafiek" element={<Charts me={me} />} />
                    <Route path="/beheer" element={me.person?.is_admin ? <Admin me={me} /> : <Navigate to="/" replace />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </main>
              </>
            )
          }
        />
      </Routes>
    </div>
  );
}