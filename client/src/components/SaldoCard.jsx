
import React from 'react';

export default function SaldoCard({ name, liters }) {
  const neg = liters < 0;
  return (
    <div className="card">
      <h3>{name}</h3>
      <div className={`saldo ${neg ? 'neg' : 'pos'}`}>
        {liters >= 0 ? '+' : ''}{liters.toFixed(2)} L
      </div>
    </div>
  );
}
