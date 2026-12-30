export interface Team {
  id: string;
  name: string;
  icon: string;
  desc: string;
  ready: boolean;
}

export const TEAMS: Team[] = [
  { id: 'rf', name: 'RF', icon: '📡', desc: 'Microfonía inalámbrica e in-ears: receptores, bodypacks, frecuencias, SYNC.', ready: true },
  { id: 'foh', name: 'FOH', icon: '🎛️', desc: 'Consola de sala: ganancia, ecualización, dinámica, mezcla.', ready: false },
  { id: 'mon', name: 'Monitores', icon: '🎧', desc: 'dLive S5000, DM0 (Dante 128×128 + gigaACE), 2× DX012 en cascada y mezclas de in-ears.', ready: true },
  { id: 'stage', name: 'Stage', icon: '🎤', desc: 'Patch, cableado, cajas directas, microfoneo de instrumentos.', ready: false },
  { id: 'bump', name: 'Bump In / Out', icon: '📦', desc: 'Montaje y desmontaje: orden, checklist, cuidado del equipo.', ready: false },
];

export function Hub({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <div className="hub">
      <header className="hub-hero">
        <h1>Audio Lab</h1>
        <p>Todo lo que hacemos los domingos, en un entorno virtual para aprender y practicar sin miedo a romper nada.</p>
      </header>
      <div className="team-grid">
        {TEAMS.map((t) => (
          <button key={t.id} className={`team-card ${t.ready ? '' : 'soon'}`} disabled={!t.ready} onClick={() => onOpen(t.id)}>
            <span className="team-icon">{t.icon}</span>
            <b>{t.name}</b>
            <span>{t.desc}</span>
            <em>{t.ready ? 'Entrar →' : 'Próximamente'}</em>
          </button>
        ))}
      </div>
    </div>
  );
}
