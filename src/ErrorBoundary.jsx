import React from 'react';
import { versionLabel } from './version';

/* If a screen crashes, show what went wrong (and a Reload button) instead of a white page.
   A failed download of a newer app file (after an update) reloads the page once by itself. */
const isChunkError = (e) => /Loading chunk|dynamically imported module|Importing a module script failed|Failed to fetch dynamically/i.test(String(e?.message || e));
const reloadOnce = () => {
  try { if (sessionStorage.getItem('dc_reloaded')) return false; sessionStorage.setItem('dc_reloaded', '1'); } catch { /* ignore */ }
  location.reload(); return true;
};

export default class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) {
    console.error('Screen crashed:', err, info?.componentStack);
    if (isChunkError(err)) reloadOnce();
  }
  render() {
    const { err } = this.state;
    if (!err) return this.props.children;
    const text = `${err?.name || 'Error'}: ${err?.message || err}`;
    const where = (err?.stack || '').split('\n').slice(0, 4).join('\n');
    return (
      <div className="center-screen" style={{ padding: 16 }}>
        <div className="card card-body" style={{ maxWidth: 520, width: '100%' }}>
          <h3 style={{ marginTop: 0 }}>Something went wrong on this screen</h3>
          <p className="muted small">Please take a screenshot of this box and send it to the person who looks after the system. Then tap Reload.</p>
          <pre className="err-box">{text}{'\n'}{where}{'\n'}{versionLabel} · {location.hash || '#/'}</pre>
          <div className="row gap">
            <button className="btn" onClick={() => { try { sessionStorage.removeItem('dc_reloaded'); } catch { /* ignore */ } location.reload(); }}>Reload</button>
            <button className="btn ghost" onClick={() => { location.hash = '#/'; location.reload(); }}>Go to home</button>
          </div>
        </div>
      </div>
    );
  }
}

window.addEventListener('unhandledrejection', (e) => { if (isChunkError(e.reason)) reloadOnce(); });
window.addEventListener('load', () => { setTimeout(() => { try { sessionStorage.removeItem('dc_reloaded'); } catch { /* ignore */ } }, 15000); });
