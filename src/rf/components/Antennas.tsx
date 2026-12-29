/**
 * Dibujos de las antenas, para que el equipo las reconozca en el rack / escenario.
 *  - UA874: antena direccional ACTIVA (paleta negra con amplificador, LED y llave de ganancia). Recibe los mics.
 *  - PA805SWB: antena direccional PASIVA (paleta, sin LED ni llave). Transmite los in-ears.
 */

/** contorno de paleta direccional (log-periódica) */
const PADDLE = 'M10,8 Q50,-4 90,8 L80,92 Q50,100 20,92 Z';

function Elements() {
  // elementos internos de la log-periódica (se ven a través de la carcasa como guía)
  return (
    <g stroke="#ffffff22" strokeWidth={2}>
      {[18, 30, 42, 54, 66, 78].map((y, i) => {
        const half = 34 - i * 4;
        return <line key={y} x1={50 - half} x2={50 + half} y1={y} y2={y} />;
      })}
      <line x1={50} x2={50} y1={12} y2={90} stroke="#ffffff30" />
    </g>
  );
}

export function UA874Drawing({ powered, gain, size = 70 }: { powered?: boolean; gain?: number; size?: number }) {
  return (
    <svg className="ant-draw" width={size} height={size * 1.35} viewBox="0 0 100 135" aria-label="Antena UA874">
      <path d={PADDLE} fill="#1c1d20" stroke="#55585e" strokeWidth={2} />
      <Elements />
      <text x={50} y={47} textAnchor="middle" fontSize={11} fontWeight={700} fill="#d9d9d9">SHURE</text>
      <text x={50} y={62} textAnchor="middle" fontSize={9} fill="#9aa0a6">UA874</text>
      {/* LED de alimentación (bias) */}
      <circle cx={50} cy={80} r={4} fill={powered ? '#3d8bff' : '#30343a'} stroke="#000" />
      {powered && <circle cx={50} cy={80} r={8} fill="#3d8bff33" />}
      {/* cuello + BNC */}
      <rect x={42} y={96} width={16} height={14} fill="#2b2d31" stroke="#55585e" />
      <rect x={45} y={110} width={10} height={12} rx={2} fill="#b8bcc2" />
      <rect x={47} y={122} width={6} height={10} fill="#8d9197" />
      {gain !== undefined && (
        <text x={50} y={104} textAnchor="middle" fontSize={7.5} fill="#ffd43b">{gain > 0 ? '+' : ''}{gain} dB</text>
      )}
    </svg>
  );
}

export function PA805Drawing({ size = 70 }: { size?: number }) {
  return (
    <svg className="ant-draw" width={size} height={size * 1.35} viewBox="0 0 100 135" aria-label="Antena PA805SWB">
      <path d={PADDLE} fill="#e9e9ea" stroke="#9a9ea4" strokeWidth={2} />
      <g stroke="#00000018" strokeWidth={2}>
        {[18, 30, 42, 54, 66, 78].map((y, i) => {
          const half = 34 - i * 4;
          return <line key={y} x1={50 - half} x2={50 + half} y1={y} y2={y} />;
        })}
      </g>
      <text x={50} y={47} textAnchor="middle" fontSize={11} fontWeight={700} fill="#222">SHURE</text>
      <text x={50} y={62} textAnchor="middle" fontSize={8.5} fill="#555">PA805SWB</text>
      <rect x={42} y={96} width={16} height={14} fill="#cfd1d4" stroke="#9a9ea4" />
      <rect x={45} y={110} width={10} height={12} rx={2} fill="#b8bcc2" />
      <rect x={47} y={122} width={6} height={10} fill="#8d9197" />
    </svg>
  );
}

/** versión chica para el plano del escenario (centrada en 0,0, apunta hacia arriba) */
export function AntennaGlyph({ kind, on, x, y }: { kind: 'UA874' | 'PA805'; on?: boolean; x: number; y: number }) {
  const dark = kind === 'UA874';
  return (
    <g transform={`translate(${x - 12} ${y - 16}) scale(0.24)`}>
      <path d={PADDLE} fill={dark ? '#1c1d20' : '#e9e9ea'} stroke={dark ? (on ? '#3d8bff' : '#6b7078') : '#e3b341'} strokeWidth={6} />
      {dark && <circle cx={50} cy={78} r={9} fill={on ? '#3d8bff' : '#30343a'} />}
      <rect x={42} y={96} width={16} height={22} fill="#8d9197" />
    </g>
  );
}
