import { useId } from 'react';
import { BLUE, WHITE } from '../config';

const GRIPS = [196, 204, 212, 220, 228, 236];

/** The concert lightstick. Same physical stick for both colors; only the light changes. */
export function LightStick({ color = 'blue', lit = true, wrapped = false }: { color?: string; lit?: boolean; wrapped?: boolean }) {
  const c = color === 'white' ? WHITE : BLUE;
  const i = 'k' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className={'stick' + (lit ? '' : ' off')} viewBox="0 0 80 262" aria-hidden="true">
      <defs>
        <linearGradient id={i + 'h'} x1="0" x2="1"><stop offset="0" stopColor="#8794a8" /><stop offset=".3" stopColor="#f6f8fc" /><stop offset=".55" stopColor="#e2e8f1" /><stop offset="1" stopColor="#6f7b90" /></linearGradient>
        <linearGradient id={i + 'b'} x1="0" x2="1"><stop offset="0" stopColor={c} stopOpacity=".7" /><stop offset=".42" stopColor="#ffffff" /><stop offset=".62" stopColor={c === WHITE ? '#ffffff' : '#bfe4ff'} /><stop offset="1" stopColor={c} stopOpacity=".75" /></linearGradient>
        <linearGradient id={i + 't'} x1="0" x2="1"><stop offset="0" stopColor="#c9dcf2" stopOpacity=".18" /><stop offset=".45" stopColor="#ffffff" stopOpacity=".28" /><stop offset="1" stopColor="#c9dcf2" stopOpacity=".1" /></linearGradient>
        <filter id={i + 'f'} x="-1.2" y="-.4" width="3.4" height="1.8"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>
      <g className="glow"><rect x="16" y="6" width="48" height="166" rx="24" fill={c} filter={`url(#${i}f)`} opacity=".95" /></g>
      <rect x="22" y="10" width="36" height="158" rx="18" fill={`url(#${i}t)`} stroke="#dbe8f7" strokeOpacity=".35" />
      <g className="core"><rect x="22" y="10" width="36" height="158" rx="18" fill={`url(#${i}b)`} /><rect x="31" y="22" width="5" height="132" rx="2.5" fill="#fff" opacity=".75" /></g>
      <rect x="19" y="166" width="42" height="13" rx="3.5" fill={`url(#${i}h)`} />
      <rect x="19" y="171" width="42" height="1" fill="#5d6a80" opacity=".4" />
      <rect x="24" y="178" width="32" height="76" rx="10" fill={`url(#${i}h)`} />
      {GRIPS.map((y) => <rect key={y} x="27" y={y} width="26" height="1.4" rx=".7" fill="#56647c" opacity=".35" />)}
      <circle cx="40" cy="187" r="3.6" fill="#dfe6ef" stroke="#7f8ba0" strokeWidth="1" />
      {wrapped && (   /* Christmas wrapping: a red ribbon with a gold-centred bow, a snow cap and a few sparkles */
        <g className="xwrap">
          <rect x="18" y="148" width="44" height="8" rx="3" fill="#d9363e" opacity=".95" /><rect x="18" y="148" width="44" height="2" rx="1" fill="#fff" opacity=".35" />
          <path d="M40 152 L26 142 Q22 152 26 162 Z" fill="#e04b4b" /><path d="M40 152 L54 142 Q58 152 54 162 Z" fill="#e04b4b" /><circle cx="40" cy="152" r="4" fill="#ffd166" />
          <path d="M22 28 Q40 12 58 28 Q52 20 40 22 Q28 20 22 28 Z" fill="#fff" opacity=".92" />
          <g fill="#fff" opacity=".85"><circle cx="8" cy="40" r="1.6" /><circle cx="72" cy="70" r="1.3" /><circle cx="10" cy="110" r="1.2" /><circle cx="70" cy="20" r="1.5" /></g>
        </g>
      )}
    </svg>
  );
}
