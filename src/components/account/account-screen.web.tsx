import { Link } from 'expo-router';
import Head from 'expo-router/head';

import type { ReactNode } from 'react';
import './account.css';

function Contours() {
  return (
    <svg
      viewBox="0 0 720 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="contours"
    >
      {Array.from({ length: 8 }, (_, row) => {
        const radius = 118 + row * 67;
        return (
          <g key={row} style={{ animationDelay: `${-row * 0.8}s` }}>
            {Array.from({ length: 37 }, (_, col) => {
              const angle = ((col - 18) * Math.PI) / 36;
              const x = 385 + 1.14 * radius * Math.sin(angle);
              const y = 578 - radius * Math.cos(angle);
              return <line key={col} x1={x} x2={x} y1={y} y2={y + 18} />;
            })}
          </g>
        );
      })}
    </svg>
  );
}

export default function AccountScreen({ children }: { children: ReactNode }) {
  return (
    <main className="account-page">
      <Head>
        <title>Sign in to Summit</title>
      </Head>
      <div className="account-art">
        <Contours />
        <Link href="/" className="account-back">
          ← Back
        </Link>
      </div>
      <section aria-label="Summit account" className="account-body">
        <div className="account-content">
          <div className="summit-name">
            <svg viewBox="0 0 40 32" width="35" height="28" fill="none" aria-hidden="true">
              <path d="m2 28 16-24 6 9-10 15m11 0 5-7 5 7" stroke="currentColor" strokeWidth="4" />
            </svg>
            Summit
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
