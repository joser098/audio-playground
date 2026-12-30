import { lazy, Suspense, useEffect, useState } from 'react';
import { Hub } from './hub/Hub';
import { RFModule } from './rf/RFModule';

const MonModule = lazy(() => import('./mon/MonModule').then(({ MonModule }) => ({ default: MonModule })));

const route = () => window.location.hash.replace(/^#\/?/, '');

export function App() {
  const [page, setPage] = useState(route());
  useEffect(() => {
    const h = () => setPage(route());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  const go = (p: string) => (window.location.hash = p ? `/${p}` : '');

  return (
    <div className="app">
      <nav className="topbar">
        <button className="brand" onClick={() => go('')}>🎚️ Audio Lab</button>
        {page === 'rf' && <span className="crumb">› RF · Microfonía e in-ears inalámbricos</span>}
        {page === 'mon' && <span className="crumb">› Monitores · dLive S5000 + DM0 + 2× DX012</span>}
      </nav>
      {page === 'rf' ? (
        <RFModule />
      ) : page === 'mon' ? (
        <Suspense fallback={<div role="status">Cargando Monitores…</div>}>
          <MonModule />
        </Suspense>
      ) : (
        <Hub onOpen={go} />
      )}
    </div>
  );
}
