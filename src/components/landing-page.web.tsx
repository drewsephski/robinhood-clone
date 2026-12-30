import Head from 'expo-router/head';
import { useRef, useState } from 'react';

import { description, footerLinks, navigation, notice, signup, stores } from '@/constants/landing';
import '@/global.css';

function Arrow({ direction = 'out' }: { direction?: 'up' | 'down' | 'out' }) {
  const rotation = { up: -90, down: 90, out: -45 }[direction];
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12h19m-8-8 8 8-8 8"
        transform={`rotate(${rotation} 12 12)`}
        stroke="currentColor"
        strokeWidth="2.2"
      />
    </svg>
  );
}

function Wordmark() {
  return <img className="wordmark" src="/robinhood/brandmark.svg" alt="Robinhood" />;
}

function Header() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="masthead"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Wordmark />
      <a className="pill outline" href="#download" onClick={() => setOpen(false)}>
        Get the app <Arrow direction="down" />
      </a>
      <button
        ref={toggle}
        type="button"
        className="menu-toggle"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="navigation"
        onClick={() => setOpen(!open)}
      >
        <span />
        <span />
      </button>
      <nav id="navigation" data-open={open} aria-label="Main">
        {Object.entries(navigation).map(([label, href]) => (
          <a key={label} href={href}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="summit" aria-labelledby="headline">
      <picture>
        <source media="(max-aspect-ratio: 9/10)" srcSet="/robinhood/summit-portrait.jpg" />
        <img src="/robinhood/summit.jpg" alt="" fetchPriority="high" />
      </picture>
      <Header />
      <div className="intro">
        <h1 id="headline">
          Investing for
          <br />
          everyone<span>.</span>
        </h1>
        <p>{description}</p>
        <a className="pill primary" href={signup}>
          Get started <Arrow />
        </a>
      </div>
      <div className="hero-base">
        <a href="#download">
          <span className="circle">
            <Arrow direction="down" />
          </span>
          Explore the app
        </a>
        <small>Investing involves risk.</small>
      </div>
    </section>
  );
}

function Download() {
  return (
    <section id="download" aria-labelledby="download-heading">
      <div>
        <h2 id="download-heading">
          Robinhood in
          <br />
          your pocket.
        </h2>
        <div className="stores">
          {Object.entries(stores).map(([label, href]) => (
            <a key={label} className="pill" href={href}>
              {label} <Arrow />
            </a>
          ))}
        </div>
      </div>
      <div className="phone" aria-hidden="true" />
    </section>
  );
}

function Footer() {
  return (
    <footer>
      <div>
        <Wordmark />
        <nav aria-label="Footer">
          {Object.entries(footerLinks).map(([label, href]) => (
            <a key={label} href={href}>
              {label}
            </a>
          ))}
        </nav>
      </div>
      <div>
        <small>{notice}</small>
        <a href="#top">
          Back to top <Arrow direction="up" />
        </a>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className="landing">
      <Head>
        <title>Robinhood — Investing for everyone</title>
        <meta name="description" content={`${description} ${notice}`} />
        <meta name="theme-color" content="#041524" />
      </Head>
      <main id="top">
        <Hero />
        <Download />
      </main>
      <Footer />
    </div>
  );
}
