import React from 'react';

export default function Card({ title, children, accent, className = '' }) {
  return (
    <section className={`card ${className}`} style={accent ? { borderTopColor: accent } : undefined}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}