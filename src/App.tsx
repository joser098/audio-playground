import { useEffect, useState } from 'react';
import { Hub } from './hub/Hub';
import { RFModule } from './rf/RFModule';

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
      </nav>
      {page === 'rf' ? <RFModule /> : <Hub onOpen={go} />}
    </div>
  );
}
